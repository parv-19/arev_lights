/**
 * One-time migration: copy every Cloudinary asset referenced in the database
 * into MongoDB GridFS (bucket "media") and rewrite the documents to point at
 * /api/media/<id>.
 *
 *   npm run migrate:media            -> dry run (shows what would change)
 *   npm run migrate:media -- --apply -> actually migrate
 *
 * Safe to re-run: already-migrated URLs no longer contain res.cloudinary.com.
 */
import mongoose from "mongoose";
import { Readable } from "stream";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key && !process.env[key]) process.env[key] = val;
  }
}

const MONGODB_URI = process.env.MONGODB_URI;
const APPLY = process.argv.includes("--apply");
const CLOUDINARY_RE = /^https?:\/\/res\.cloudinary\.com\//i;
const SKIP_COLLECTIONS = new Set(["media.files", "media.chunks"]);

type Bucket = InstanceType<typeof mongoose.mongo.GridFSBucket>;

const migrated = new Map<string, string>(); // cloudinary url -> new media id
const failed: { collection: string; id: string; url: string; reason: string }[] = [];

// If Cloudinary refuses (e.g. locked account), recover the image from the live
// site's Next.js image-optimizer cache, preferring the largest cached size.
const FALLBACK_SITE = (process.env.MIGRATE_FALLBACK_SITE || "https://arevlights.com").replace(/\/$/, "");
const FALLBACK_WIDTHS = [3840, 2048, 1920, 1200, 1080, 828, 750, 640, 384, 256, 128, 96, 64, 48];
const FALLBACK_QUALITIES = [75, 80, 85, 90, 100, 70, 60];
const FALLBACK_ACCEPTS = ["image/avif,image/webp,image/*,*/*;q=0.8", "image/webp,image/*,*/*;q=0.8", "image/*"];

async function fetchAsset(url: string): Promise<{ buffer: Buffer; contentType: string; source: string }> {
  const direct = await fetch(url);
  if (direct.ok) {
    return {
      buffer: Buffer.from(await direct.arrayBuffer()),
      contentType: direct.headers.get("content-type") || "application/octet-stream",
      source: "cloudinary",
    };
  }

  for (const w of FALLBACK_WIDTHS) {
    for (const q of FALLBACK_QUALITIES) {
      for (const accept of FALLBACK_ACCEPTS) {
        const res = await fetch(`${FALLBACK_SITE}/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=${q}`, {
          headers: { Accept: accept },
        });
        const type = res.headers.get("content-type") || "";
        if (res.ok && type.startsWith("image/")) {
          return { buffer: Buffer.from(await res.arrayBuffer()), contentType: type, source: `site cache w=${w} q=${q}` };
        }
      }
    }
  }
  throw new Error(`Cloudinary HTTP ${direct.status}, not in site image cache either`);
}

async function copyToDb(bucket: Bucket, url: string): Promise<string> {
  const cached = migrated.get(url);
  if (cached) return cached;

  const { buffer, contentType, source } = await fetchAsset(url);
  console.log(`   ✓ ${url.split("/").slice(-2).join("/")} ← ${source} (${Math.round(buffer.length / 1024)} KB)`);
  const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() || "file");
  const folder = url.match(/\/upload\/(?:v\d+\/)?(.+)\/[^/]+$/)?.[1] || "arev-lights";

  const id = new mongoose.Types.ObjectId();
  await new Promise<void>((done, reject) => {
    const upload = bucket.openUploadStreamWithId(id, filename, {
      metadata: { contentType, folder, migratedFrom: url },
    });
    Readable.from(buffer).pipe(upload).on("error", reject).on("finish", () => done());
  });

  migrated.set(url, id.toString());
  return id.toString();
}

/**
 * Walk a document, replacing Cloudinary URLs. When a field `url` is replaced,
 * its sibling `publicId` is updated too; for `fooUrl` the sibling `fooPublicId`.
 */
async function walk(
  node: unknown,
  bucket: Bucket,
  ctx: { collection: string; id: string },
  changes: string[]
): Promise<boolean> {
  let changed = false;
  if (Array.isArray(node)) {
    for (const item of node) changed = (await walk(item, bucket, ctx, changes)) || changed;
    return changed;
  }
  if (!node || typeof node !== "object" || node instanceof Date || node instanceof mongoose.Types.ObjectId) {
    return false;
  }

  const obj = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string" && CLOUDINARY_RE.test(value)) {
      changes.push(`${key}: ${value}`);
      if (!APPLY) continue;
      try {
        const id = await copyToDb(bucket, value);
        obj[key] = `/api/media/${id}`;
        const siblingKey = key === "url" ? "publicId" : key.endsWith("Url") ? key.replace(/Url$/, "PublicId") : null;
        if (siblingKey && siblingKey in obj) obj[siblingKey] = `db:${id}`;
        changed = true;
      } catch (error) {
        failed.push({ ...ctx, url: value, reason: error instanceof Error ? error.message : String(error) });
      }
    } else if (value && typeof value === "object") {
      changed = (await walk(value, bucket, ctx, changes)) || changed;
    }
  }
  return changed;
}

async function main() {
  if (!MONGODB_URI) {
    console.error("MONGODB_URI is not set in .env.local");
    process.exit(1);
  }

  console.log(APPLY ? "\nMigrating Cloudinary assets into MongoDB...\n" : "\nDRY RUN (pass --apply to migrate)\n");
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db!;
  const bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: "media" });

  let docsChanged = 0;
  let refsFound = 0;

  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  for (const { name } of collections) {
    if (SKIP_COLLECTIONS.has(name) || name.startsWith("system.")) continue;
    const coll = db.collection(name);

    for await (const doc of coll.find({})) {
      const changes: string[] = [];
      const ctx = { collection: name, id: String(doc._id) };
      const changed = await walk(doc, bucket, ctx, changes);
      if (!changes.length) continue;

      refsFound += changes.length;
      console.log(`[${name}] ${doc._id}`);
      for (const c of changes) console.log(`   - ${c}`);

      if (APPLY && changed) {
        await coll.replaceOne({ _id: doc._id }, doc);
        docsChanged++;
      }
    }
  }

  console.log(`\nCloudinary references found: ${refsFound}`);
  if (APPLY) {
    console.log(`Files copied into MongoDB:   ${migrated.size}`);
    console.log(`Documents updated:           ${docsChanged}`);
    if (failed.length) {
      console.log(`\n${failed.length} asset(s) could not be downloaded — re-upload these from the admin panel:`);
      for (const f of failed) console.log(`   [${f.collection}] ${f.id}  ${f.url}  (${f.reason})`);
    }
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Migration failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});

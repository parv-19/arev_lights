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

async function copyToDb(bucket: Bucket, url: string): Promise<string> {
  const cached = migrated.get(url);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const contentType = res.headers.get("content-type") || "application/octet-stream";
  const buffer = Buffer.from(await res.arrayBuffer());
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

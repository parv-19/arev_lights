import mongoose from "mongoose";
import { Readable } from "stream";
import dbConnect from "@/lib/db";

/**
 * Media storage backed by MongoDB GridFS.
 *
 * Files are stored in the `media.files` / `media.chunks` collections and served
 * publicly from `/api/media/<id>`. Stored publicIds are prefixed with "db:" so
 * they can be told apart from legacy Cloudinary public_ids.
 */

export const MEDIA_BUCKET = "media";
export const DB_PUBLIC_ID_PREFIX = "db:";

export async function getMediaBucket() {
  const conn = await dbConnect();
  const db = conn.connection.db;
  if (!db) throw new Error("Database not connected");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: MEDIA_BUCKET });
}

export function mediaUrl(id: string) {
  return `/api/media/${id}`;
}

export async function saveMediaToDb(
  buffer: Buffer,
  filename: string,
  contentType: string,
  folder = "arev-lights"
): Promise<{ url: string; publicId: string }> {
  const bucket = await getMediaBucket();
  const id = new mongoose.Types.ObjectId();

  await new Promise<void>((resolve, reject) => {
    const upload = bucket.openUploadStreamWithId(id, filename || "file", {
      metadata: { contentType, folder },
    });
    Readable.from(buffer).pipe(upload).on("error", reject).on("finish", () => resolve());
  });

  return { url: mediaUrl(id.toString()), publicId: `${DB_PUBLIC_ID_PREFIX}${id.toString()}` };
}

/**
 * Delete a stored asset. Handles both DB-stored files ("db:<id>") and legacy
 * Cloudinary public_ids. Never throws — a failed cleanup must not block deleting
 * the record that referenced it (e.g. while the Cloudinary account is locked).
 */
export async function deleteMedia(
  publicId: string | undefined | null,
  resourceType: "image" | "video" | "raw" = "image"
): Promise<void> {
  if (!publicId) return;
  try {
    if (publicId.startsWith(DB_PUBLIC_ID_PREFIX)) {
      const id = publicId.slice(DB_PUBLIC_ID_PREFIX.length);
      if (!mongoose.Types.ObjectId.isValid(id)) return;
      const bucket = await getMediaBucket();
      await bucket.delete(new mongoose.Types.ObjectId(id));
      return;
    }

    if (process.env.CLOUDINARY_CLOUD_NAME) {
      const { deleteFromCloudinary } = await import("@/lib/cloudinary");
      await deleteFromCloudinary(publicId, resourceType);
    }
  } catch (error) {
    console.warn("[MEDIA_DELETE] Could not delete", publicId, error);
  }
}

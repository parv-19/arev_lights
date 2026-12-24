import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { Readable } from "stream";
import { getMediaBucket } from "@/lib/media";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: "Not found" }, { status: 404 });
    }

    const bucket = await getMediaBucket();
    const objectId = new mongoose.Types.ObjectId(id);
    const file = await bucket.find({ _id: objectId }).next();
    if (!file) {
      return NextResponse.json({ success: false, message: "Not found" }, { status: 404 });
    }

    // Files are immutable (a new upload always gets a new id), so cache hard.
    const etag = `"${id}"`;
    const headers = new Headers({
      "Content-Type": (file.metadata?.contentType as string) || "application/octet-stream",
      "Content-Length": String(file.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: etag,
    });

    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers });
    }

    const nodeStream = bucket.openDownloadStream(objectId);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new NextResponse(webStream, { status: 200, headers });
  } catch (error) {
    console.error("[MEDIA_GET]", error);
    return NextResponse.json({ success: false, message: "Failed to load media" }, { status: 500 });
  }
}

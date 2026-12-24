import { NextRequest, NextResponse } from "next/server";
import { saveMediaToDb } from "@/lib/media";
import { requireAdminSession } from "@/lib/auth";

export const runtime = "nodejs";

// Vercel rejects request bodies over 4.5 MB, so keep uploads under that.
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_TYPES = /^(image\/(jpeg|png|webp|gif|avif|svg\+xml)|application\/pdf)$/;

export async function POST(req: NextRequest) {
  try {
    const unauthorized = await requireAdminSession();
    if (unauthorized) return unauthorized;

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const folder = (formData.get("folder") as string) || "arev-lights";

    if (!file) {
      return NextResponse.json({ success: false, message: "No file provided" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.test(file.type)) {
      return NextResponse.json({ success: false, message: `Unsupported file type: ${file.type || "unknown"}` }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ success: false, message: "File is larger than 4 MB — please compress it and try again" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await saveMediaToDb(buffer, file.name, file.type, folder);

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("[UPLOAD_API]", error);
    return NextResponse.json({ success: false, message: "Upload failed" }, { status: 500 });
  }
}

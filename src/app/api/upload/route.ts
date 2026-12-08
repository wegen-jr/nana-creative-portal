import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

const UPLOAD_DIR = path.join(os.tmpdir(), "nana-portal-uploads");
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".zip",
  ".csv",
  ".xlsx",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

function sanitizeFilename(name: string): string {
  const base = path.basename(name || "deliverable.pdf").trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-");
  return cleaned || "deliverable.pdf";
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");

    if (!fileEntry || !(fileEntry instanceof File)) {
      return NextResponse.json(
        { message: "No file was provided for upload." },
        { status: 400 }
      );
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json(
        { message: "The selected file is empty." },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { message: "File exceeds the 25 MB maximum upload limit." },
        { status: 400 }
      );
    }

    const originalName = path.basename(fileEntry.name || "deliverable.pdf");
    const ext = path.extname(originalName).toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          message: `Unsupported file type "${ext}". Please upload PDF, DOCX, TXT, ZIP, XLSX, PPTX, PNG, or JPG.`,
        },
        { status: 400 }
      );
    }

    const safeName = sanitizeFilename(originalName);
    const uniqueId = crypto.randomUUID().slice(0, 8);
    const fileKey = `${Date.now()}-${uniqueId}-${safeName}`;

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const arrayBuffer = await fileEntry.arrayBuffer();
    await fs.writeFile(path.join(UPLOAD_DIR, fileKey), Buffer.from(arrayBuffer));

    const forwardedHost = req.headers.get("x-forwarded-host");
    const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
    const origin = forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : new URL(req.url).origin;

    const fileUrl = `${origin}/api/uploads/${encodeURIComponent(
      fileKey
    )}?name=${encodeURIComponent(originalName)}`;

    return NextResponse.json(
      {
        fileKey,
        fileUrl,
        originalName,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/upload] Failed to store uploaded file:", err);
    return NextResponse.json(
      { message: "Failed to upload file. Please try again." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

const UPLOAD_DIR = path.join(os.tmpdir(), "nana-portal-uploads");
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const STATELESS_QUERY_MAX_BYTES = 6 * 1024; // Safe URL query budget for /api/files/view

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".csv": "text/csv; charset=utf-8",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const ALLOWED_EXTENSIONS = new Set(Object.keys(MIME_MAP));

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
        { message: "File exceeds the 4 MB maximum upload limit." },
        { status: 400 }
      );
    }

    const originalName = path.basename(fileEntry.name || "deliverable.pdf");
    const ext = path.extname(originalName).toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          message: `Unsupported file type "${ext}". Please upload PDF, DOC, DOCX, TXT, ZIP, XLSX, PPTX, PNG, or JPG.`,
        },
        { status: 400 }
      );
    }

    const safeName = sanitizeFilename(originalName);
    const uniqueId = crypto.randomUUID().slice(0, 8);
    const fileKey = `${Date.now()}-${uniqueId}-${safeName}`;

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const forwardedHost = req.headers.get("x-forwarded-host");
    const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
    const origin = forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : new URL(req.url).origin;

    const contentType = MIME_MAP[ext] || fileEntry.type || "application/pdf";

    let fileUrl: string;
    if (buffer.length <= STATELESS_QUERY_MAX_BYTES) {
      const base64url = buffer
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      fileUrl = `${origin}/api/files/view?name=${encodeURIComponent(
        originalName
      )}&data=${base64url}`;
    } else {
      // Persist to /tmp as a secondary mirror while returning a permanent self-contained data URI
      try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
        await fs.writeFile(path.join(UPLOAD_DIR, fileKey), buffer);
      } catch {
        // Ignore read-only fs errors in constrained environments
      }
      fileUrl = `data:${contentType};base64,${buffer.toString("base64")}`;
    }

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

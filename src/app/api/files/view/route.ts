import { NextRequest, NextResponse } from "next/server";
import path from "path";

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

/**
 * Stateless inline file viewer route.
 * Decodes base64url payload from ?data=... and serves with inline Content-Disposition
 * so browsers open PDFs directly in their built-in PDF viewer.
 */
export async function GET(req: NextRequest) {
  try {
    const encoded = req.nextUrl.searchParams.get("data");
    if (!encoded) {
      return NextResponse.json(
        { message: "Missing file payload." },
        { status: 400 }
      );
    }

    const rawName = req.nextUrl.searchParams.get("name") || "deliverable.pdf";
    const safeName = path.basename(rawName).replace(/"/g, "") || "deliverable.pdf";
    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/pdf";

    const normalizedBase64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const buffer = Buffer.from(normalizedBase64, "base64");

    if (buffer.length === 0) {
      return NextResponse.json(
        { message: "Empty file payload." },
        { status: 400 }
      );
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json(
      { message: "Failed to render file." },
      { status: 400 }
    );
  }
}

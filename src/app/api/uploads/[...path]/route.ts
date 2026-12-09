import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import os from "os";

const UPLOAD_DIR = path.join(os.tmpdir(), "nana-portal-uploads");
const DEFAULT_API_URL = "https://nana-backend-2jvy.onrender.com";

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".zip": "application/zip",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function normalizeSegments(rawSegments: string[]): string[] | null {
  const result: string[] = [];
  for (const raw of rawSegments) {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }
    const parts = decoded.split("/").filter(Boolean);
    for (const part of parts) {
      if (part === "." || part === ".." || part.includes("\0") || part.includes("\\")) {
        return null;
      }
      result.push(part);
    }
  }
  return result.length > 0 ? result : null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: rawPath } = await context.params;
    const segments = normalizeSegments(Array.isArray(rawPath) ? rawPath : []);
    if (!segments) {
      return NextResponse.json(
        { message: "Invalid file path." },
        { status: 400 }
      );
    }

    const relativeKey = segments.join("/");
    const lastSegment = segments[segments.length - 1] || "deliverable.pdf";
    const requestedName = req.nextUrl.searchParams.get("name");
    const downloadName = path.basename(requestedName || lastSegment).replace(/"/g, "");
    const ext = path.extname(downloadName).toLowerCase();
    const fallbackContentType = MIME_MAP[ext] || "application/octet-stream";
    const isInline = req.nextUrl.searchParams.get("disposition") === "inline";
    const dispositionType = isInline ? "inline" : "attachment";

    // 1. Check ephemeral /tmp upload mirror (both nested path and flat basename)
    for (const candidate of [
      path.join(UPLOAD_DIR, relativeKey),
      path.join(UPLOAD_DIR, lastSegment),
    ]) {
      try {
        const buffer = await fs.readFile(candidate);
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            "Content-Type": fallbackContentType,
            "Content-Disposition": `${dispositionType}; filename="${downloadName}"`,
            "Cache-Control": "private, max-age=3600",
          },
        });
      } catch {
        // Not in local /tmp, fall through to backend proxy
      }
    }

    // 2. Proxy to Render backend storage (/uploads/... or /api/uploads/...)
    const backendBase = (
      process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_API_URL
    ).replace(/\/+$/, "");
    const encodedPath = segments.map((s) => encodeURIComponent(s)).join("/");
    const authHeader = req.headers.get("authorization");

    const candidateUrls = [
      `${backendBase}/uploads/${encodedPath}`,
      `${backendBase}/api/uploads/${encodedPath}`,
      `${backendBase}/files/${encodedPath}`,
      `${backendBase}/uploads?key=${encodeURIComponent(relativeKey)}`,
    ];

    for (const targetUrl of candidateUrls) {
      try {
        const upstream = await fetch(targetUrl, {
          headers: authHeader ? { Authorization: authHeader } : undefined,
        });
        if (!upstream.ok) continue;

        const upstreamType =
          upstream.headers.get("content-type") || fallbackContentType;
        if (upstreamType.toLowerCase().includes("application/json")) {
          continue;
        }

        const arrayBuffer = await upstream.arrayBuffer();
        return new NextResponse(arrayBuffer, {
          status: 200,
          headers: {
            "Content-Type": upstreamType,
            "Content-Disposition": `${dispositionType}; filename="${downloadName}"`,
            "Cache-Control": "private, max-age=3600",
          },
        });
      } catch {
        // Try next candidate URL
      }
    }

    return NextResponse.json(
      { message: "File not found on storage server." },
      { status: 404 }
    );
  } catch {
    return NextResponse.json(
      { message: "Failed to retrieve file." },
      { status: 500 }
    );
  }
}

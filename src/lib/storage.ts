import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { IMAGE_TYPES } from "@/lib/upload-types";

// TODO(Phase 6): swap this local-disk implementation for S3 presigned uploads
// (see the approved plan's "File storage" decision) when deploying to AWS.
// The call sites only depend on these functions' signatures, so the swap is
// contained to this file.

/** Public uploads (images): served to anyone at /uploads/<file>. */
export const PUBLIC_UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

/**
 * Paid digital products live OUTSIDE public/ so they can only be fetched
 * through the signed /api/downloads route once the order is paid.
 */
export const PRIVATE_DOWNLOAD_DIR = path.join(process.cwd(), "storage", "downloads");

/** Prefix stored in ProductVariant.downloadUrl for privately stored files. */
export const PRIVATE_PREFIX = "private:";

function safeExt(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  if (/^\.[a-z0-9]{1,10}$/.test(ext)) return ext === ".jpeg" ? ".jpg" : ext;
  return IMAGE_TYPES[file.type] ?? "";
}

async function writeTo(dir: string, file: File) {
  const filename = `${randomUUID()}${safeExt(file)}`;
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));
  return filename;
}

export async function saveUploadedFile(file: File): Promise<string> {
  return `/uploads/${await writeTo(PUBLIC_UPLOAD_DIR, file)}`;
}

/** Saves a digital product privately; returns e.g. "private:<uuid>.pdf". */
export async function saveDigitalFile(file: File): Promise<string> {
  return `${PRIVATE_PREFIX}${await writeTo(PRIVATE_DOWNLOAD_DIR, file)}`;
}

/**
 * Resolves a stored downloadUrl to a file on disk. Handles private files and
 * older digital uploads that were saved to public/uploads. Returns null for
 * external URLs or anything that would escape the storage directories.
 */
export async function resolveLocalFile(storedUrl: string): Promise<string | null> {
  const isPrivate = storedUrl.startsWith(PRIVATE_PREFIX);
  if (!isPrivate && !storedUrl.startsWith("/uploads/")) return null;
  const name = storedUrl.slice(isPrivate ? PRIVATE_PREFIX.length : "/uploads/".length);
  if (!name || name !== path.basename(name) || name.startsWith(".")) return null;
  // Statically scoped joins so the bundler doesn't trace the whole project.
  const full = isPrivate
    ? path.join(process.cwd(), "storage", "downloads", name)
    : path.join(process.cwd(), "public", "uploads", name);
  try {
    return (await stat(full)).isFile() ? full : null;
  } catch {
    return null;
  }
}

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".epub": "application/epub+zip",
  ".mobi": "application/x-mobipocket-ebook",
  ".zip": "application/zip",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function mimeFor(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME[ext === ".jpeg" ? ".jpg" : ext] ?? "application/octet-stream";
}

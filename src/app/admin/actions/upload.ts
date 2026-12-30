"use server";

import { requireAdmin } from "@/lib/require-admin";
import { saveUploadedFile } from "@/lib/storage";
import { isAllowedImage, MAX_IMAGE_BYTES } from "@/lib/upload-types";
import { prisma } from "@/lib/prisma";

export async function uploadMedia(
  formData: FormData
): Promise<{ url: string } | { error: string }> {
  await requireAdmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "No file provided" };
  }
  if (!isAllowedImage(file)) {
    return { error: "Please upload a PNG, JPG, WebP, GIF or AVIF image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Image is too large (max 10 MB)." };
  }

  const url = await saveUploadedFile(file);
  await prisma.mediaAsset.create({ data: { url } });

  return { url };
}

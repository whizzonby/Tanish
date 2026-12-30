// Shared (client + server safe) upload rules. No Node imports here.

export const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

export const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"];

/** `accept` value for image <input type="file"> fields. */
export const IMAGE_ACCEPT = [...Object.keys(IMAGE_TYPES), ...IMAGE_EXTS].join(",");

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // matches serverActions.bodySizeLimit
export const MAX_DIGITAL_BYTES = 500 * 1024 * 1024;

function extOf(name: string) {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i).toLowerCase();
}

export function isAllowedImage(file: { name: string; type: string }) {
  return file.type in IMAGE_TYPES || IMAGE_EXTS.includes(extOf(file.name));
}

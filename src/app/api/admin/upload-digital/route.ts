import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { saveDigitalFile } from "@/lib/storage";
import { MAX_DIGITAL_BYTES } from "@/lib/upload-types";

// Admin-only upload for digital products (ebooks, PDFs, audio, zips…).
// A route handler rather than a Server Action so large files aren't capped
// by serverActions.bodySizeLimit. Files are stored privately (not in public/).
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.size > MAX_DIGITAL_BYTES) {
    return NextResponse.json({ error: "File is too large (max 500 MB)" }, { status: 413 });
  }

  const url = await saveDigitalFile(file);
  return NextResponse.json({ url, name: file.name, size: file.size });
}

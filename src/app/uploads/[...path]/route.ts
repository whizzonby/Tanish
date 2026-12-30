import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { mimeFor, resolveLocalFile } from "@/lib/storage";

// `next start` only indexes public/ once at boot, so images uploaded through
// the admin after the server started would 404 until a restart. Files that
// existed at boot are still served directly by Next's static handler; this
// route catches everything uploaded since.
export async function GET(_request: Request, ctx: RouteContext<"/uploads/[...path]">) {
  const { path: segments } = await ctx.params;
  if (segments.length !== 1) return new Response("Not found", { status: 404 });

  const filePath = await resolveLocalFile(`/uploads/${segments[0]}`);
  if (!filePath) return new Response("Not found", { status: 404 });

  const { size } = await stat(filePath);
  const type = mimeFor(filePath);
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Content-Length": String(size),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (type === "image/svg+xml") headers["Content-Security-Policy"] = "sandbox";

  return new Response(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { headers });
}

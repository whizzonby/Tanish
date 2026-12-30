import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isOrderPaid, verifyDownloadToken } from "@/lib/downloads";
import { mimeFor, resolveLocalFile } from "@/lib/storage";

// Serves a purchased digital product. Requires a valid signed token (only
// shown on the order page / confirmation email) AND a paid order.
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/downloads/[orderNumber]/[itemId]">
) {
  const { orderNumber, itemId } = await ctx.params;
  const token = new URL(request.url).searchParams.get("t") ?? "";

  if (!token || !verifyDownloadToken(orderNumber, itemId, token)) {
    return new NextResponse("Invalid or expired download link.", { status: 403 });
  }

  const item = await prisma.orderItem.findUnique({
    where: { id: itemId },
    include: { order: true, variant: true },
  });

  if (!item || item.order.orderNumber !== orderNumber || !item.isDigital || !item.variant.downloadUrl) {
    return new NextResponse("Download not found.", { status: 404 });
  }
  if (!isOrderPaid(item.order.status)) {
    return new NextResponse("This download unlocks once payment for the order is confirmed.", {
      status: 402,
    });
  }

  const stored = item.variant.downloadUrl;
  if (/^https?:\/\//i.test(stored)) {
    return NextResponse.redirect(stored);
  }

  const filePath = await resolveLocalFile(stored);
  if (!filePath) {
    console.error(`[downloads] file missing for variant ${item.variantId}: ${stored}`);
    return new NextResponse("File is unavailable. Please contact us and we'll send it to you.", {
      status: 404,
    });
  }

  const { size } = await stat(filePath);
  const ext = path.extname(filePath);
  const baseName = item.nameSnapshot.replace(/[^\w\s().-]+/g, "").replace(/\s+/g, " ").trim() || "download";
  const fileName = `${baseName}${ext}`;

  const body = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
  return new NextResponse(body, {
    headers: {
      "Content-Type": mimeFor(filePath),
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="${fileName.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

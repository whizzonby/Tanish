import { createHmac, timingSafeEqual } from "node:crypto";
import type { OrderStatus } from "@prisma/client";
import { getSiteUrl } from "@/lib/site-url";

/** Order statuses where payment has been confirmed and downloads unlock. */
export const PAID_STATUSES: OrderStatus[] = ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"];

export function isOrderPaid(status: OrderStatus) {
  return PAID_STATUSES.includes(status);
}

function secret() {
  const s = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is required to sign download links");
  return s;
}

function sign(orderNumber: string, itemId: string) {
  return createHmac("sha256", secret()).update(`download:${orderNumber}:${itemId}`).digest("base64url");
}

export function verifyDownloadToken(orderNumber: string, itemId: string, token: string) {
  const expected = Buffer.from(sign(orderNumber, itemId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Path (relative) for the order confirmation page. */
export function downloadPath(orderNumber: string, itemId: string) {
  return `/api/downloads/${encodeURIComponent(orderNumber)}/${encodeURIComponent(itemId)}?t=${sign(orderNumber, itemId)}`;
}

/** Absolute URL for emails. */
export function downloadUrl(orderNumber: string, itemId: string) {
  return `${getSiteUrl()}${downloadPath(orderNumber, itemId)}`;
}

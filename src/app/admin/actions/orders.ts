"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/require-admin";
import { prisma } from "@/lib/prisma";
import { isOrderPaid } from "@/lib/downloads";
import { sendOrderConfirmation } from "@/lib/orders";
import type { OrderStatus } from "@prisma/client";

export async function updateOrderStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as OrderStatus;
  if (!id || !status) throw new Error("Missing order id or status");

  const before = await prisma.order.findUnique({
    where: { id },
    select: { status: true, items: { select: { isDigital: true } } },
  });
  await prisma.order.update({ where: { id }, data: { status } });

  // e.g. a cash-on-delivery order just marked PAID: downloads unlock now, so
  // email the customer their links.
  const becamePaid = before && !isOrderPaid(before.status) && isOrderPaid(status);
  if (becamePaid && before.items.some((i) => i.isDigital)) {
    try {
      await sendOrderConfirmation(id);
    } catch (err) {
      console.error("[orders] failed to send download email", err);
    }
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
}

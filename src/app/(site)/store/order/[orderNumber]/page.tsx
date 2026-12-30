import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/format";
import { downloadPath, isOrderPaid } from "@/lib/downloads";

export const metadata: Metadata = { title: "Order Confirmation" };

const statusMessages: Record<string, { title: string; body: string }> = {
  PAID: {
    title: "Payment received — thank you!",
    body: "Your order is confirmed. A confirmation email is on its way.",
  },
  COD_PENDING: {
    title: "Order placed — thank you!",
    body: "We'll be in touch to arrange payment on delivery or pickup.",
  },
  PENDING_PAYMENT: {
    title: "Almost there",
    body: "We're waiting to confirm your payment. This can take a moment — refresh shortly, or contact us if it doesn't update.",
  },
  CANCELLED: {
    title: "Payment didn't go through",
    body: "This order was cancelled. Please return to the store and try again, or reach out if you need help.",
  },
};

export default async function OrderConfirmationPage(
  props: PageProps<"/store/order/[orderNumber]">
) {
  const { orderNumber } = await props.params;
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: { include: { variant: true } } },
  });
  if (!order) notFound();

  const message = statusMessages[order.status] ?? statusMessages.PENDING_PAYMENT;
  // Downloads unlock only after payment is confirmed (COD orders unlock when
  // the admin marks them PAID).
  const digitalItems = order.items.filter((item) => item.isDigital && item.variant.downloadUrl);
  const canDownload = isOrderPaid(order.status);
  const downloadItems = canDownload ? digitalItems : [];
  const awaitingPaymentForDownloads =
    !canDownload && digitalItems.length > 0 && order.status !== "CANCELLED" && order.status !== "REFUNDED";

  return (
    <section className="mx-auto max-w-2xl px-6 py-20 lg:px-8">
      <div className="rounded-2xl border border-navy-800/10 bg-white p-8 shadow-sm">
        <p className="font-serif text-sm uppercase tracking-[0.25em] text-gold-600">
          Order {order.orderNumber}
        </p>
        <h1 className="mt-3 font-serif text-3xl font-semibold text-navy-950">{message.title}</h1>
        <p className="mt-3 text-navy-800/70">{message.body}</p>

        {downloadItems.length > 0 && (
          <div className="mt-8 rounded-xl bg-cream-100 p-5">
            <p className="font-serif text-sm font-semibold text-navy-950">Your downloads</p>
            <div className="mt-3 space-y-2">
              {downloadItems.map((item) => (
                <a
                  key={item.id}
                  href={downloadPath(order.orderNumber, item.id)}
                  className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-semibold text-cream-50 hover:bg-navy-800"
                >
                  Download {item.nameSnapshot}
                </a>
              ))}
            </div>
            <p className="mt-3 text-xs text-navy-800/60">
              The download links are also in your confirmation email.
            </p>
          </div>
        )}

        {awaitingPaymentForDownloads && (
          <div className="mt-8 rounded-xl bg-cream-100 p-5 text-sm text-navy-800/80">
            Your download{digitalItems.length > 1 ? "s" : ""} will be available here and emailed to you as
            soon as payment is confirmed.
          </div>
        )}

        <div className="mt-8 divide-y divide-navy-800/10 border-t border-navy-800/10">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-3 text-sm">
              <span className="text-navy-900">
                {item.nameSnapshot} × {item.quantity}
              </span>
              <span className="font-semibold text-navy-950">
                {formatPrice(item.priceSnapshot * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-between border-t border-navy-800/10 pt-4 text-base font-semibold text-navy-950">
          <span>Total</span>
          <span className="text-gold-600">{formatPrice(order.totalCents)}</span>
        </div>

        <Link
          href="/store"
          className="mt-8 inline-flex items-center rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-cream-50 hover:bg-navy-800"
        >
          Continue shopping
        </Link>
      </div>
    </section>
  );
}

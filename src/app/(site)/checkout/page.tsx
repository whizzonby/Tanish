import type { Metadata } from "next";
import { getCheckoutMethods } from "@/lib/payment-settings";
import { CheckoutForm } from "@/components/checkout-form";

export const metadata: Metadata = { title: "Checkout" };

// Payment options are edited in Admin → Payments; read them on every request
// so changes apply immediately.
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const methods = await getCheckoutMethods();

  return (
    <section className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
      <h1 className="font-serif text-3xl font-semibold text-navy-950 sm:text-4xl">Checkout</h1>
      <div className="mt-10">
        <CheckoutForm methods={methods} />
      </div>
    </section>
  );
}

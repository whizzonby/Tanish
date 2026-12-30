import {
  CheckoutPaymentIntent,
  Client,
  Environment,
  OrdersController,
  PaypalExperienceUserAction,
} from "@paypal/paypal-server-sdk";
import { getSiteUrl } from "@/lib/site-url";
import { getPaymentSettings, paypalReady, type PayPalSettings } from "@/lib/payment-settings";

// Credentials come from Admin → Payments (falling back to PAYPAL_* env vars).
export async function isPayPalConfigured() {
  return paypalReady((await getPaymentSettings()).paypal);
}

async function getClient() {
  const s = (await getPaymentSettings()).paypal;
  return new Client({
    clientCredentialsAuthCredentials: {
      oAuthClientId: s.clientId,
      oAuthClientSecret: s.clientSecret,
    },
    environment: s.mode === "live" ? Environment.Production : Environment.Sandbox,
  });
}

/** Checks credentials by requesting an OAuth token from PayPal. */
export async function testPayPalCredentials(s: Pick<PayPalSettings, "mode" | "clientId" | "clientSecret">) {
  const base = s.mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${s.clientId}:${s.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (res.ok) return { ok: true as const };
  const data = await res.json().catch(() => null);
  return { ok: false as const, error: data?.error_description || `PayPal returned ${res.status}` };
}

// Redirect-based flow (no PayPal JS SDK / buttons): create the order, send the
// customer to the returned approval link, then capture on our own return_url.
export async function createPayPalOrder(order: {
  orderNumber: string;
  totalCents: number;
}): Promise<{ approveUrl: string; paypalOrderId: string }> {
  const ordersController = new OrdersController(await getClient());

  const { result } = await ordersController.createOrder({
    body: {
      intent: CheckoutPaymentIntent.Capture,
      purchaseUnits: [
        {
          referenceId: order.orderNumber,
          customId: order.orderNumber,
          amount: {
            currencyCode: "USD",
            value: (order.totalCents / 100).toFixed(2),
          },
        },
      ],
      paymentSource: {
        paypal: {
          experienceContext: {
            returnUrl: `${getSiteUrl()}/api/payments/paypal/callback`,
            cancelUrl: `${getSiteUrl()}/checkout?cancelled=1`,
            userAction: PaypalExperienceUserAction.PayNow,
          },
        },
      },
    },
  });

  const approveLink = result.links?.find((l) => l.rel === "approve" || l.rel === "payer-action");
  if (!approveLink?.href || !result.id) {
    throw new Error("PayPal did not return an approval link");
  }

  return { approveUrl: approveLink.href, paypalOrderId: result.id };
}

export async function capturePayPalOrder(paypalOrderId: string) {
  const ordersController = new OrdersController(await getClient());
  const { result } = await ordersController.captureOrder({ id: paypalOrderId });
  return result;
}

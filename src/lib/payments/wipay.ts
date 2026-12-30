import { createHash } from "node:crypto";
import { getSiteUrl } from "@/lib/site-url";
import { getPaymentSettings, wipayReady, type WiPaySettings } from "@/lib/payment-settings";

// Integration reference: WiPay Payments API Documentation v1.0.8 (23/12/2024),
// https://wipaycaribbean.com/WiPay-API-Documentation.pdf
//
// Sandbox credentials are fixed by WiPay regardless of the merchant's real
// account: account_number "1234567890", api_key "123".
//
// Settings come from Admin → Payments (falling back to WIPAY_* env vars).
const SANDBOX_ACCOUNT_NUMBER = "1234567890";
const SANDBOX_API_KEY = "123";

async function settings(): Promise<WiPaySettings> {
  return (await getPaymentSettings()).wipay;
}

function accountNumber(s: WiPaySettings) {
  return s.environment === "sandbox" ? SANDBOX_ACCOUNT_NUMBER : s.accountNumber;
}

function apiKey(s: WiPaySettings) {
  return s.environment === "sandbox" ? SANDBOX_API_KEY : s.apiKey;
}

export async function isWiPayConfigured() {
  return wipayReady(await settings());
}

export async function createWiPayCheckout(order: {
  orderNumber: string;
  totalCents: number;
  customerEmail: string;
  customerName: string;
}): Promise<{ url: string; transactionId: string }> {
  const s = await settings();
  const country = s.countryCode.toLowerCase();

  const params = new URLSearchParams({
    account_number: accountNumber(s),
    country_code: country.toUpperCase(),
    currency: s.currency,
    environment: s.environment,
    fee_structure: s.feeStructure,
    method: "credit_card",
    order_id: order.orderNumber,
    origin: "caring-touch-reno-store",
    response_url: `${getSiteUrl()}/api/payments/wipay/callback`,
    total: (order.totalCents / 100).toFixed(2),
    name: order.customerName,
    email: order.customerEmail,
  });

  const res = await fetch(`https://${country}.wipayfinancial.com/plugins/payments/request`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: params.toString(),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.url) {
    throw new Error(data?.message || `WiPay checkout request failed (${res.status})`);
  }

  return { url: data.url, transactionId: data.transaction_id };
}

// WiPay only returns `hash` for status=success responses:
// md5(transaction_id + original_total + api_key), no separators.
export async function verifyWiPayHash({
  transactionId,
  total,
  hash,
}: {
  transactionId: string;
  total: string;
  hash: string;
}) {
  const key = apiKey(await settings());
  if (!key) return false;
  const expected = createHash("md5").update(`${transactionId}${total}${key}`).digest("hex");
  return expected === hash;
}

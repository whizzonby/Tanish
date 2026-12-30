import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

// Payment provider settings, editable in /admin/payments and stored in a
// ContentBlock (no migration needed). Secrets are encrypted at rest with a key
// derived from AUTH_SECRET. Anything not set in the admin falls back to the
// original environment variables, so existing deployments keep working.

export const PAYMENT_SETTINGS_KEY = "payment_settings";

export type PayPalSettings = {
  enabled: boolean;
  mode: "sandbox" | "live";
  clientId: string;
  clientSecret: string;
};

export type WiPaySettings = {
  enabled: boolean;
  environment: "sandbox" | "live";
  accountNumber: string;
  apiKey: string;
  countryCode: string;
  currency: string;
  feeStructure: "customer_pay" | "merchant_absorb" | "split";
};

export type CodSettings = {
  enabled: boolean;
  label: string;
  instructions: string;
};

export type PaymentSettings = {
  paypal: PayPalSettings;
  wipay: WiPaySettings;
  cod: CodSettings;
};

/** Shape stored in the DB (secrets encrypted, every field optional). */
type StoredSettings = {
  paypal?: Partial<Omit<PayPalSettings, "clientSecret">> & { clientSecretEnc?: string };
  wipay?: Partial<Omit<WiPaySettings, "apiKey">> & { apiKeyEnc?: string };
  cod?: Partial<CodSettings>;
};

// ---- encryption -------------------------------------------------------------

function key() {
  const s = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is required to store payment secrets");
  return createHash("sha256").update(`payment-settings:${s}`).digest();
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

function decryptSecret(payload: string | undefined): string {
  if (!payload) return "";
  try {
    const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    console.error("[payment-settings] could not decrypt a stored secret (AUTH_SECRET changed?)");
    return "";
  }
}

// ---- read -------------------------------------------------------------------

export async function getStoredPaymentSettings(): Promise<StoredSettings> {
  const block = await prisma.contentBlock.findUnique({ where: { key: PAYMENT_SETTINGS_KEY } });
  return ((block?.metadata as StoredSettings | null) ?? {}) as StoredSettings;
}

const env = (name: string) => process.env[name]?.trim() || "";

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const stored = await getStoredPaymentSettings();
  const p = stored.paypal ?? {};
  const w = stored.wipay ?? {};
  const c = stored.cod ?? {};

  const paypalClientId = p.clientId || env("PAYPAL_CLIENT_ID");
  const paypalSecret = decryptSecret(p.clientSecretEnc) || env("PAYPAL_CLIENT_SECRET");
  const wipayEnv = w.environment ?? (env("WIPAY_ENVIRONMENT") === "live" ? "live" : "sandbox");

  return {
    paypal: {
      // Before anything is saved in the admin, mirror the old env behaviour.
      enabled: p.enabled ?? Boolean(paypalClientId && paypalSecret),
      mode: p.mode ?? (env("PAYPAL_ENV") === "live" ? "live" : "sandbox"),
      clientId: paypalClientId,
      clientSecret: paypalSecret,
    },
    wipay: {
      enabled: w.enabled ?? true,
      environment: wipayEnv,
      accountNumber: w.accountNumber || env("WIPAY_ACCOUNT_NUMBER"),
      apiKey: decryptSecret(w.apiKeyEnc) || env("WIPAY_API_KEY"),
      countryCode: (w.countryCode || env("WIPAY_COUNTRY_CODE") || "JM").toUpperCase(),
      currency: (w.currency || env("WIPAY_CURRENCY") || "USD").toUpperCase(),
      feeStructure: (w.feeStructure ||
        env("WIPAY_FEE_STRUCTURE") ||
        "customer_pay") as WiPaySettings["feeStructure"],
    },
    cod: {
      enabled: c.enabled ?? true,
      label: c.label || "Cash on Delivery",
      instructions: c.instructions || "Pay when your order arrives or is completed.",
    },
  };
}

// ---- availability -----------------------------------------------------------

export function paypalReady(s: PayPalSettings) {
  return s.enabled && Boolean(s.clientId && s.clientSecret);
}

export function wipayReady(s: WiPaySettings) {
  return s.enabled && (s.environment === "sandbox" || Boolean(s.accountNumber && s.apiKey));
}

export type CheckoutMethods = {
  paypal: { mode: "sandbox" | "live" } | null;
  wipay: { environment: "sandbox" | "live"; currency: string } | null;
  cod: { label: string; instructions: string } | null;
};

/** What checkout may offer — safe to pass to the browser (no secrets). */
export async function getCheckoutMethods(): Promise<CheckoutMethods> {
  const s = await getPaymentSettings();
  return {
    paypal: paypalReady(s.paypal) ? { mode: s.paypal.mode } : null,
    wipay: wipayReady(s.wipay) ? { environment: s.wipay.environment, currency: s.wipay.currency } : null,
    cod: s.cod.enabled ? { label: s.cod.label, instructions: s.cod.instructions } : null,
  };
}

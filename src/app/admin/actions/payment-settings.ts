"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { prisma } from "@/lib/prisma";
import {
  PAYMENT_SETTINGS_KEY,
  encryptSecret,
  getPaymentSettings,
  getStoredPaymentSettings,
} from "@/lib/payment-settings";
import { testPayPalCredentials } from "@/lib/payments/paypal";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const on = (fd: FormData, k: string) => fd.get(k) === "on";

function fail(message: string): never {
  redirect(`/admin/payments?error=${encodeURIComponent(message)}`);
}

export async function savePaymentSettings(formData: FormData) {
  await requireAdmin();
  const prev = await getStoredPaymentSettings();

  // Secret fields: blank = keep the saved value; "remove" checkbox clears it.
  const paypalSecretInput = str(formData, "paypalClientSecret");
  const wipayKeyInput = str(formData, "wipayApiKey");

  const paypalSecretEnc = on(formData, "paypalClientSecretRemove")
    ? undefined
    : paypalSecretInput
      ? encryptSecret(paypalSecretInput)
      : prev.paypal?.clientSecretEnc;
  const wipayKeyEnc = on(formData, "wipayApiKeyRemove")
    ? undefined
    : wipayKeyInput
      ? encryptSecret(wipayKeyInput)
      : prev.wipay?.apiKeyEnc;

  const feeStructure = str(formData, "wipayFeeStructure");
  const metadata = {
    paypal: {
      enabled: on(formData, "paypalEnabled"),
      mode: str(formData, "paypalMode") === "live" ? "live" : "sandbox",
      clientId: str(formData, "paypalClientId"),
      clientSecretEnc: paypalSecretEnc,
    },
    wipay: {
      enabled: on(formData, "wipayEnabled"),
      environment: str(formData, "wipayEnvironment") === "live" ? "live" : "sandbox",
      accountNumber: str(formData, "wipayAccountNumber"),
      apiKeyEnc: wipayKeyEnc,
      countryCode: (str(formData, "wipayCountryCode") || "JM").toUpperCase().slice(0, 2),
      currency: (str(formData, "wipayCurrency") || "USD").toUpperCase(),
      feeStructure: ["customer_pay", "merchant_absorb", "split"].includes(feeStructure)
        ? feeStructure
        : "customer_pay",
    },
    cod: {
      enabled: on(formData, "codEnabled"),
      label: str(formData, "codLabel"),
      instructions: str(formData, "codInstructions"),
    },
  } as const;

  await prisma.contentBlock.upsert({
    where: { key: PAYMENT_SETTINGS_KEY },
    update: { metadata },
    create: { key: PAYMENT_SETTINGS_KEY, metadata },
  });

  // Validate after saving so nothing typed is lost, then report problems.
  const s = await getPaymentSettings();
  const problems: string[] = [];
  if (s.paypal.enabled && !(s.paypal.clientId && s.paypal.clientSecret)) {
    problems.push("PayPal is switched on but needs both a Client ID and Secret — it stays hidden at checkout until then.");
  }
  if (s.wipay.enabled && s.wipay.environment === "live" && !(s.wipay.accountNumber && s.wipay.apiKey)) {
    problems.push("WiPay live mode needs your account number and API key — it stays hidden at checkout until then.");
  }

  revalidatePath("/checkout");
  revalidatePath("/admin/payments");
  if (problems.length) fail(problems.join(" "));
  redirect("/admin/payments?saved=1");
}

export async function testPayPalConnection() {
  await requireAdmin();
  const { paypal } = await getPaymentSettings();
  if (!paypal.clientId || !paypal.clientSecret) {
    fail("Save a PayPal Client ID and Secret first, then test.");
  }
  let result: Awaited<ReturnType<typeof testPayPalCredentials>>;
  try {
    result = await testPayPalCredentials(paypal);
  } catch {
    fail("Couldn't reach PayPal — check the server's internet connection.");
  }
  if (!result.ok) {
    fail(`PayPal rejected the ${paypal.mode} credentials: ${result.error}. Check they're from the ${paypal.mode === "live" ? "Live" : "Sandbox"} tab of your PayPal app.`);
  }
  redirect(`/admin/payments?tested=${paypal.mode}`);
}

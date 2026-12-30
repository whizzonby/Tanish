import { getPaymentSettings, getStoredPaymentSettings, paypalReady, wipayReady } from "@/lib/payment-settings";
import { savePaymentSettings, testPayPalConnection } from "@/app/admin/actions/payment-settings";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const input = "w-full rounded-lg border border-navy-800/15 px-4 py-2.5 text-sm text-navy-900";
const labelCls = "mb-1.5 block text-sm font-medium text-navy-900";

function Status({ tone, children }: { tone: "live" | "test" | "off" | "warn"; children: React.ReactNode }) {
  const styles = {
    live: "bg-green-50 text-green-700",
    test: "bg-amber-50 text-amber-700",
    off: "bg-navy-800/5 text-navy-800/60",
    warn: "bg-red-50 text-red-600",
  }[tone];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles}`}>{children}</span>;
}

export default async function AdminPaymentsPage(props: PageProps<"/admin/payments">) {
  const s = await getPaymentSettings();
  const stored = await getStoredPaymentSettings();
  const { saved, error, tested } = await props.searchParams;
  const siteUrl = getSiteUrl();

  const paypalStatus = !s.paypal.enabled ? (
    <Status tone="off">Off</Status>
  ) : !paypalReady(s.paypal) ? (
    <Status tone="warn">Needs credentials</Status>
  ) : s.paypal.mode === "live" ? (
    <Status tone="live">Live — taking real payments</Status>
  ) : (
    <Status tone="test">Test mode (sandbox)</Status>
  );

  const wipayStatus = !s.wipay.enabled ? (
    <Status tone="off">Off</Status>
  ) : !wipayReady(s.wipay) ? (
    <Status tone="warn">Needs credentials</Status>
  ) : s.wipay.environment === "live" ? (
    <Status tone="live">Live — taking real payments</Status>
  ) : (
    <Status tone="test">Test mode (sandbox)</Status>
  );

  const secretHint = (dbValue: string | undefined, effective: string) =>
    dbValue ? "Saved (hidden). Leave blank to keep it." : effective ? "Set on the server (.env). Enter a value to override." : "Not set";

  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl font-semibold text-navy-950">Payments</h1>
      <p className="mt-1 text-sm text-navy-800/60">
        Choose which payment options customers see at checkout and connect your PayPal and WiPay
        accounts. Changes apply to the checkout page immediately.
      </p>

      {saved && <p className="mt-4 rounded-lg bg-green-50 px-4 py-2.5 text-sm text-green-700">Saved.</p>}
      {tested && (
        <p className="mt-4 rounded-lg bg-green-50 px-4 py-2.5 text-sm text-green-700">
          PayPal connection works ({String(tested)} credentials accepted).
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{String(error)}</p>
      )}

      <form action={savePaymentSettings} className="mt-8 space-y-8">
        {/* ---------------- PayPal ---------------- */}
        <section className="space-y-5 rounded-2xl border border-navy-800/10 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-navy-950">PayPal</h2>
            {paypalStatus}
          </div>
          <label className="flex items-center gap-2 text-sm text-navy-900">
            <input type="checkbox" name="paypalEnabled" defaultChecked={s.paypal.enabled} className="h-4 w-4" />
            Offer PayPal at checkout
          </label>

          <div>
            <label className={labelCls} htmlFor="paypalMode">Mode</label>
            <select id="paypalMode" name="paypalMode" defaultValue={s.paypal.mode} className={`${input} bg-white`}>
              <option value="sandbox">Sandbox (testing — no real money)</option>
              <option value="live">Live (real payments)</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="paypalClientId">Client ID</label>
              <input id="paypalClientId" name="paypalClientId" defaultValue={s.paypal.clientId} autoComplete="off" className={input} />
            </div>
            <div>
              <label className={labelCls} htmlFor="paypalClientSecret">Secret</label>
              <input
                id="paypalClientSecret"
                name="paypalClientSecret"
                type="password"
                autoComplete="new-password"
                placeholder={secretHint(stored.paypal?.clientSecretEnc, s.paypal.clientSecret)}
                className={input}
              />
              {stored.paypal?.clientSecretEnc && (
                <label className="mt-1.5 flex items-center gap-1.5 text-xs text-navy-800/60">
                  <input type="checkbox" name="paypalClientSecretRemove" className="h-3.5 w-3.5" />
                  Remove saved secret
                </label>
              )}
            </div>
          </div>

          <details className="rounded-lg bg-cream-100 px-4 py-3 text-sm text-navy-800/80">
            <summary className="cursor-pointer font-semibold text-navy-900">Where do I get these?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Sign in at <span className="font-medium">developer.paypal.com</span> with your PayPal Business account.</li>
              <li>Go to <span className="font-medium">Apps &amp; Credentials</span>, pick the <span className="font-medium">Sandbox</span> or <span className="font-medium">Live</span> tab to match the mode above.</li>
              <li>Create an app (or open the default one) and copy its <span className="font-medium">Client ID</span> and <span className="font-medium">Secret</span>.</li>
              <li>Save, then press <span className="font-medium">Test PayPal connection</span> below.</li>
            </ol>
            <p className="mt-2 text-xs">
              Customers return to <code className="rounded bg-white px-1">{siteUrl}/api/payments/paypal/callback</code> — this is set
              automatically, nothing to configure in PayPal.
            </p>
          </details>
        </section>

        {/* ---------------- WiPay ---------------- */}
        <section className="space-y-5 rounded-2xl border border-navy-800/10 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-navy-950">WiPay (Caribbean cards)</h2>
            {wipayStatus}
          </div>
          <label className="flex items-center gap-2 text-sm text-navy-900">
            <input type="checkbox" name="wipayEnabled" defaultChecked={s.wipay.enabled} className="h-4 w-4" />
            Offer WiPay at checkout
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="wipayEnvironment">Mode</label>
              <select id="wipayEnvironment" name="wipayEnvironment" defaultValue={s.wipay.environment} className={`${input} bg-white`}>
                <option value="sandbox">Sandbox (testing — no real money)</option>
                <option value="live">Live (real payments)</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="wipayFeeStructure">Who pays the card fee</label>
              <select id="wipayFeeStructure" name="wipayFeeStructure" defaultValue={s.wipay.feeStructure} className={`${input} bg-white`}>
                <option value="customer_pay">Customer pays</option>
                <option value="merchant_absorb">I absorb the fee</option>
                <option value="split">Split 50/50</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="wipayAccountNumber">Account number</label>
              <input id="wipayAccountNumber" name="wipayAccountNumber" defaultValue={s.wipay.accountNumber} autoComplete="off" className={input} />
            </div>
            <div>
              <label className={labelCls} htmlFor="wipayApiKey">API key</label>
              <input
                id="wipayApiKey"
                name="wipayApiKey"
                type="password"
                autoComplete="new-password"
                placeholder={secretHint(stored.wipay?.apiKeyEnc, s.wipay.apiKey)}
                className={input}
              />
              {stored.wipay?.apiKeyEnc && (
                <label className="mt-1.5 flex items-center gap-1.5 text-xs text-navy-800/60">
                  <input type="checkbox" name="wipayApiKeyRemove" className="h-3.5 w-3.5" />
                  Remove saved key
                </label>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="wipayCountryCode">Country</label>
              <select id="wipayCountryCode" name="wipayCountryCode" defaultValue={s.wipay.countryCode} className={`${input} bg-white`}>
                <option value="JM">Jamaica (JM)</option>
                <option value="TT">Trinidad &amp; Tobago (TT)</option>
                <option value="BB">Barbados (BB)</option>
                <option value="GY">Guyana (GY)</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="wipayCurrency">Charge currency</label>
              <select id="wipayCurrency" name="wipayCurrency" defaultValue={s.wipay.currency} className={`${input} bg-white`}>
                <option value="USD">USD</option>
                <option value="JMD">JMD</option>
                <option value="TTD">TTD</option>
              </select>
              <p className="mt-1 text-xs text-navy-800/50">Must match the currency your store prices are in.</p>
            </div>
          </div>

          <p className="rounded-lg bg-cream-100 px-4 py-3 text-xs text-navy-800/70">
            Sandbox mode uses WiPay&apos;s public test account, so <strong>anyone can complete a test payment
            and receive downloads for free</strong>. Switch to Live (or turn WiPay off) before taking real
            orders. Account number and API key are in your WiPay merchant dashboard under
            Developers / API.
          </p>
        </section>

        {/* ---------------- Cash on delivery ---------------- */}
        <section className="space-y-5 rounded-2xl border border-navy-800/10 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-navy-950">Pay offline (cash on delivery / bank transfer)</h2>
            {s.cod.enabled ? <Status tone="live">On</Status> : <Status tone="off">Off</Status>}
          </div>
          <label className="flex items-center gap-2 text-sm text-navy-900">
            <input type="checkbox" name="codEnabled" defaultChecked={s.cod.enabled} className="h-4 w-4" />
            Offer this option at checkout
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="codLabel">Name shown to customers</label>
              <input id="codLabel" name="codLabel" defaultValue={s.cod.label} className={input} />
            </div>
            <div>
              <label className={labelCls} htmlFor="codInstructions">Short description</label>
              <input id="codInstructions" name="codInstructions" defaultValue={s.cod.instructions} className={input} />
            </div>
          </div>
          <p className="text-xs text-navy-800/60">
            Digital downloads for these orders unlock when you set the order to <strong>Paid</strong> in
            Orders. The customer is emailed their links automatically.
          </p>
        </section>

        <button
          type="submit"
          className="rounded-full bg-navy-900 px-6 py-3 text-sm font-semibold text-cream-50 transition-colors hover:bg-navy-800"
        >
          Save payment settings
        </button>
      </form>

      <form action={testPayPalConnection} className="mt-4">
        <button
          type="submit"
          className="rounded-full border border-navy-900 px-6 py-3 text-sm font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-cream-50"
        >
          Test PayPal connection
        </button>
        <span className="ml-3 text-xs text-navy-800/50">Uses the saved settings — save first.</span>
      </form>
    </div>
  );
}

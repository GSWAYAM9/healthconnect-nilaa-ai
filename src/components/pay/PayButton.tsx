"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

type RzpOptions = Record<string, unknown> & { handler: (r: Record<string, string>) => void };
declare global { interface Window { Razorpay?: new (o: RzpOptions) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((res) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res(true);
    s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

/**
 * Pay for anything on HealthConnect. The server decides the price; this only opens Razorpay Checkout and
 * confirms the result. Shows a coupon box (and GSTIN for a tax invoice) when `extras` is on.
 */
export function PayButton({ purpose, refId, label, className = "btn-primary btn-sm", done = "", extras = false }: {
  purpose: string; refId: string | number; label: string; className?: string; done?: string; extras?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [gstin, setGstin] = useState("");

  const finish = (msg: string) => {
    setBusy(false);
    const to = done || window.location.pathname + window.location.search;
    router.push(`${to}${to.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
    router.refresh();
  };

  async function pay() {
    setBusy(true); setErr("");
    const r = await fetch("/api/pay/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ purpose, refId: String(refId), coupon, gstin }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); setErr(d.error ?? "Couldn't start the payment."); return; }
    if (d.kind === "free") return finish(d.message ?? "Done.");
    if (!(await loadCheckout()) || !window.Razorpay) { setBusy(false); setErr("Couldn't load the payment window. Check your connection and try again."); return; }
    const rzp = new window.Razorpay({
      key: d.keyId, name: d.name, description: d.description,
      ...(d.kind === "subscription" ? { subscription_id: d.subscriptionId } : { order_id: d.orderId, amount: d.amount, currency: "INR" }),
      prefill: d.prefill, theme: { color: "#0d9488" },
      modal: { ondismiss: () => setBusy(false) },
      handler: async (resp: Record<string, string>) => {
        const v = await fetch("/api/pay/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(resp) });
        const vd = await v.json().catch(() => ({}));
        if (!v.ok) { setBusy(false); setErr(vd.error ?? "We couldn't confirm the payment. If money was taken, it will be confirmed automatically within a few minutes."); return; }
        finish("Payment successful. Your receipt is in Plans & Billing.");
      },
    });
    rzp.on("payment.failed", (e) => { setBusy(false); setErr(e.error?.description ?? "The payment failed. No money was taken."); });
    rzp.open();
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      {extras && open && (
        <span className="flex flex-wrap gap-2">
          <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Coupon code" className="input w-36 py-1.5 text-sm" maxLength={40} />
          <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="GSTIN (for a tax invoice)" className="input w-52 py-1.5 text-sm" maxLength={15} />
        </span>
      )}
      <span className="inline-flex items-center gap-2">
        <button type="button" onClick={pay} disabled={busy} className={`${className} disabled:opacity-60`}>{busy ? <><Loader2 size={14} className="animate-spin" /> Please wait…</> : label}</button>
        {extras && !open && <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-ink-700 hover:underline">Coupon or GSTIN?</button>}
      </span>
      {err && <span className="max-w-xs text-xs text-rose-700">{err}</span>}
    </span>
  );
}

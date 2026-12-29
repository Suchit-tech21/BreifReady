import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api, formatINR } from "../lib/api";

const CARD = "surface-card p-5 space-y-3 text-xs text-slate-600";

function Amounts({ q, children }) {
  return (
    <div className="space-y-2">
      {q.rush > 0 && (
        <p>
          Scope {formatINR(q.subtotal)} + rush charge {formatINR(q.rush)} ({q.rush_percent}%, shorter
          timeline than usual)
        </p>
      )}
      <p className="text-sm font-bold text-navy-900">Total payable: {formatINR(q.total)}</p>
      {q.stages.map((s, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-2 space-y-1">
          <div className="flex justify-between gap-2 font-medium text-navy-900">
            <span>{s.name} ({s.percent}%)</span>
            <span>{formatINR(s.amount)}</span>
          </div>
          {q.locked && children(s, i, q.payments[i] || {})}
        </div>
      ))}
    </div>
  );
}

// Freelancer's dashboard
export function PaymentPanel({ briefId, refresh }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  async function run(call) {
    setError("");
    try {
      const res = await call();
      setSaved(res);
      setForm(res.settings);
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => {
    setForm(null);
    setAdding(false);
    run(() => api.getPayment(briefId));
  }, [briefId, refresh]);

  if (!form) return <div className={CARD}>{error || "Loading payment plan..."}</div>;
  const shown = saved.saved && saved.settings.enabled !== false;
  if (!shown && !adding) {
    return (
      <div className={CARD}>
        <h3 className="text-sm font-bold text-navy-900">Payment plan (optional)</h3>
        <p>Not shown to the client. Leave it off if payment is already settled.</p>
        <button type="button" className="btn-secondary text-xs"
          onClick={() => (saved.saved ? run(() => api.showPayment(briefId, true)) : setAdding(true))}>
          {saved.saved ? "Show to client again" : "Add payment plan"}
        </button>
        {error && <p className="text-coralbrand-700">{error}</p>}
      </div>
    );
  }
  const q = saved.quote;
  const locked = q?.locked;
  const sum = form.stages.reduce((t, s) => t + Number(s.percent || 0), 0);
  const set = (patch) => setForm({ ...form, ...patch });
  const setStage = (i, patch) =>
    set({ stages: form.stages.map((s, n) => (n === i ? { ...s, ...patch } : s)) });
  const field = (label, key, type = "text") => (
    <label className="block space-y-1">
      <span>{label}</span>
      <input type={type} value={form[key]} disabled={locked} className="input-clean py-1.5 text-xs"
        onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  );

  return (
    <div className={CARD}>
      <h3 className="text-sm font-bold text-navy-900">Payment plan</h3>
      {!saved.saved && <p>Suggested values. The client sees the plan only after you save it.</p>}
      {field("Days the client allows", "available_days", "number")}
      {field("Days this work normally needs", "normal_days", "number")}
      {Number(form.available_days) < Number(form.normal_days) / 2 && (
        <p className="text-coralbrand-700">Less than half the normal time. Check that it is achievable.</p>
      )}
      {form.stages.map((s, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input value={s.name} disabled={locked} aria-label="Stage name" className="input-clean py-1.5 text-xs"
            onChange={(e) => setStage(i, { name: e.target.value })} />
          <input type="number" value={s.percent} disabled={locked} aria-label="Percentage"
            className="input-clean py-1.5 text-xs !w-16" onChange={(e) => setStage(i, { percent: e.target.value })} />
          %
          {!locked && form.stages.length > 1 && (
            <button type="button" aria-label={`Remove ${s.name}`}
              onClick={() => set({ stages: form.stages.filter((_, n) => n !== i) })}>✕</button>
          )}
        </div>
      ))}
      {!locked && form.stages.length < 6 && (
        <button type="button" className="underline"
          onClick={() => set({ stages: [...form.stages, { name: "New stage", percent: 0 }] })}>Add stage</button>
      )}
      <p className={sum === 100 ? "" : "text-coralbrand-700"}>Percentages total {sum}% (must be 100%).</p>
      {field("Your UPI ID", "upi_id")}
      <label className="block space-y-1">
        <span>Terms shown to the client</span>
        <textarea rows={4} value={form.terms} disabled={locked} className="input-clean text-xs"
          onChange={(e) => set({ terms: e.target.value })} />
      </label>
      {error && <p className="text-coralbrand-700">{error}</p>}
      {locked ? (
        <button type="button" className="btn-secondary text-xs" onClick={() => run(() => api.unlockPayment(briefId))}>
          Unlock to change
        </button>
      ) : (
        <button type="button" className="btn-primary text-xs" onClick={() => run(() => api.savePayment(briefId, form))}>
          Save payment plan
        </button>
      )}
      {q && (
        <Amounts q={q}>
          {(s, i, p) => (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!p.received}
                onChange={(e) => run(() => api.markReceived(briefId, i, e.target.checked))} />
              Received{p.reference && ` · client's reference: ${p.reference}`}
            </label>
          )}
        </Amounts>
      )}
      <button type="button" className="block underline"
        onClick={() => (shown ? run(() => api.showPayment(briefId, false)) : setAdding(false))}>
        {shown ? "Remove from client form" : "Cancel"}
      </button>
      {locked && <p>Change requests approved from now on are not in these stages. Bill them separately.</p>}
    </div>
  );
}

// Client form. Renders nothing unless the freelancer saved a plan.
export function ClientPayment({ shareToken, optionalTotal, refresh, onRush }) {
  const [plan, setPlan] = useState(null);
  const [refs, setRefs] = useState({});
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.clientPayment(shareToken).then((r) => {
      setPlan(r.plan);
      onRush(r.plan?.rush_percent || 0);
    }).catch((e) => setError(e.message));
  }, [shareToken, refresh]);

  const link = (amount) =>
    `upi://pay?pa=${encodeURIComponent(plan.upi_id)}&pn=${encodeURIComponent(plan.payee)}&am=${amount}&cu=INR`;
  const due = plan?.locked && plan.stages.find((_, i) => !plan.payments[i]?.received);

  useEffect(() => {
    if (due) QRCode.toDataURL(link(due.amount), { width: 180 }).then(setQr);
  }, [due?.amount, plan?.upi_id]);

  if (!plan) return error ? <p className="text-xs text-coralbrand-700">{error}</p> : null;

  // Before approval the amounts follow the client's optional choices
  let q = plan;
  if (!plan.locked) {
    const subtotal = Math.round(plan.without_optional + optionalTotal);
    const rush = Math.round((subtotal * plan.rush_percent) / 100);
    const total = subtotal + rush;
    let left = total;
    const stages = plan.stages.map((s, i) => {
      const amount = i === plan.stages.length - 1 ? left : Math.round((total * s.percent) / 100);
      left -= amount;
      return { ...s, amount };
    });
    q = { ...plan, subtotal, rush, total, stages };
  }

  async function send(i) {
    setError("");
    try {
      setPlan((await api.sendReference(shareToken, i, refs[i] || "")).plan);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className={CARD}>
      <h3 className="text-sm font-bold text-navy-900">Payment schedule</h3>
      <Amounts q={q}>
        {(s, i, p) =>
          p.received ? (
            <p>Payment received ✓</p>
          ) : (
            <div className="space-y-1">
              {p.reference && <p>Reference sent. Waiting for your developer to confirm.</p>}
              <a className="underline" href={link(s.amount)}>Pay with a UPI app (on phone)</a>
              <div className="flex gap-1.5">
                <input value={refs[i] || ""} placeholder="UPI transaction reference" className="input-clean py-1.5 text-xs"
                  onChange={(e) => setRefs({ ...refs, [i]: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
                <button type="button" className="btn-secondary text-xs" onClick={() => send(i)}>Send</button>
              </div>
            </div>
          )
        }
      </Amounts>
      {due && qr && (
        <div>
          <p>Scan to pay {formatINR(due.amount)} to {plan.upi_id}</p>
          <img src={qr} alt="UPI payment QR code" />
        </div>
      )}
      {error && <p className="text-coralbrand-700">{error}</p>}
      <p>{plan.terms}</p>
      {!plan.locked && <p>Approving the scope also accepts this schedule and these terms.</p>}
    </div>
  );
}

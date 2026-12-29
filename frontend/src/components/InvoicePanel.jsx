import React, { useState } from "react";
import { api } from "../lib/api";
import { buildInvoice, invoiceLines, isBilled, pricedFeatures } from "../lib/invoice";
import { formatINR } from "../lib/api";

const KEY = "briefready-invoice-from";
const stored = () => {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
};

export default function InvoicePanel({ brief }) {
  const [from, setFrom] = useState(stored);
  const [plan, setPlan] = useState(null);
  const [stage, setStage] = useState("");
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState({});

  // Read the plan fresh, so that ticks made a moment ago are included
  async function loadPlan() {
    const res = await api.getPayment(brief.id);
    const next = res.saved && res.settings.enabled !== false ? res : null;
    setPlan(next);
    return next;
  }

  async function download() {
    setMessage("");
    if (!from.trim()) return setMessage("Enter your name or business details first.");
    try {
      const current = await loadPlan();
      const quote = current?.quote;
      const index = stage === "" || !quote?.stages[stage] ? null : Number(stage);
      const sum = invoiceLines(brief, picked).reduce((t, [, a]) => t + a, 0);
      if (!sum) return setMessage("Add a price to the brief first.");
      buildInvoice({ brief, quote, stage: index, from, picked, upiId: current?.settings.upi_id })
        .save(`Invoice-${brief.id}-${index === null ? "full" : index + 1}.pdf`);
      if (quote && Math.round(sum) !== quote.subtotal) {
        setMessage("Downloaded. Note: this total differs from your payment plan, so the stage amounts do not cover the difference. Check before sending.");
      }
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <div className="surface-card p-5 space-y-3 text-xs text-slate-600">
      <h3 className="text-sm font-bold text-navy-900">Invoice</h3>
      <textarea rows={3} value={from} className="input-clean text-xs" aria-label="Your details"
        placeholder="Your name or business, address, phone or email"
        onChange={(e) => {
          setFrom(e.target.value);
          try {
            localStorage.setItem(KEY, e.target.value);
          } catch {
            // the details are then kept only until the page closes
          }
        }} />
      {pricedFeatures(brief).length > 0 && (
        <fieldset className="space-y-1">
          <legend className="font-medium">Advanced features to bill</legend>
          {pricedFeatures(brief).map((item) => (
            <label key={item.id} className="flex items-center gap-2">
              <input type="checkbox" checked={isBilled(brief, item, picked)}
                onChange={(e) => setPicked({ ...picked, [item.id]: e.target.checked })} />
              <span className="flex-1">{item.title}</span>
              <span>{formatINR(item.extra_amount)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <select value={stage} className="input-clean text-xs" aria-label="Invoice for"
        onFocus={() => loadPlan().catch((e) => setMessage(e.message))}
        onChange={(e) => setStage(e.target.value)}>
        <option value="">Whole project</option>
        {plan?.quote?.stages.map((s, i) => (
          <option key={i} value={i}>{s.name} ({s.percent}%)</option>
        ))}
      </select>
      <button type="button" className="btn-primary text-xs" onClick={download}>Download invoice (PDF)</button>
      {message && <p className="text-coralbrand-700">{message}</p>}
    </div>
  );
}

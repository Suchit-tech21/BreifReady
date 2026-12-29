import React, { useEffect, useState } from "react";
import { api, formatINR } from "../lib/api";

const DEFAULTS = { free_rounds: 2, price: 1000, days: 15, handover: "" };
const RULES =
  "Bugs and missing agreed work are fixed free. A revision round is one list of changes to colours, text, photos or layout, sent together. New features are always paid.";

// Freelancer's settings inside Change Guard
export function RevisionSettings({ briefId, changes, onPolicy }) {
  const [policy, setPolicy] = useState(null);
  const [form, setForm] = useState(null); // null: no limit on this brief
  const [error, setError] = useState("");

  async function run(call) {
    setError("");
    try {
      const { policy: p } = await call();
      setPolicy(p);
      setForm(p);
      onPolicy(p);
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => {
    run(() => api.getRevisions(briefId));
  }, [briefId, changes]);

  const field = (label, key, type = "number", fixed = policy?.locked) => (
    <label className="space-y-1">
      <span>{label}</span>
      <input type={type} min={0} value={form[key]} disabled={fixed} className="input-clean py-1.5 text-xs"
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="surface-card p-5 space-y-3 text-xs text-slate-600">
      <h3 className="text-sm font-bold text-navy-900">Free revision limit (optional)</h3>
      {!form ? (
        <button type="button" className="btn-secondary text-xs" onClick={() => setForm(DEFAULTS)}>
          Add a limit
        </button>
      ) : (
        <>
          {policy && (
            <p className="font-semibold text-navy-900">
              {Math.min(policy.used, policy.free_rounds)} of {policy.free_rounds} free rounds used
              {policy.free_until && ` · free until ${policy.free_until}`}
            </p>
          )}
          <p>{RULES}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {field("Free revision rounds", "free_rounds")}
            {field("Price per extra round (₹)", "price")}
            {field("Free period after handover (days)", "days")}
            {field("Handover date (fill in when delivered)", "handover", "date", false)}
          </div>
          {policy?.locked && <p>The client approved these terms, so only the handover date can change.</p>}
          <div className="flex gap-3">
            <button type="button" className="btn-primary text-xs" onClick={() => run(() => api.saveRevisions(briefId, form))}>
              Save limit
            </button>
            <button type="button" className="underline"
              onClick={() => (policy ? run(() => api.removeRevisions(briefId)) : setForm(null))}>
              {policy ? "Remove limit" : "Cancel"}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-coralbrand-700">{error}</p>}
    </div>
  );
}

// Client form: the rules, and paid changes waiting for a yes or no
export function ClientRevisions({ shareToken }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.clientRevisions(shareToken).then(setData).catch((e) => setError(e.message));
  }, [shareToken]);

  const answer = (id, accept) =>
    api.answerChange(shareToken, id, accept).then(setData).catch((e) => setError(e.message));

  if (!data?.policy) return error ? <p className="text-xs text-coralbrand-700">{error}</p> : null;
  const p = data.policy;
  return (
    <div className="surface-card p-5 space-y-2 text-xs text-slate-600">
      <h3 className="text-sm font-bold text-navy-900">Changes after approval</h3>
      <p>
        {p.free_rounds} revision rounds are free for {p.days} days after handover. Each extra round costs{" "}
        {formatINR(p.price)}. {RULES}
      </p>
      <p>Free rounds used: {Math.min(p.used, p.free_rounds)} of {p.free_rounds}.</p>
      {data.changes.filter((c) => c.extra_amount > 0).map((c) => (
        <div key={c.id} className="rounded-lg border border-slate-200 p-2 flex flex-wrap items-center gap-2">
          <span className="flex-1">{c.title} · {formatINR(c.extra_amount)}</span>
          {c.status === "Pending Approval" ? (
            <>
              <button type="button" className="btn-primary text-xs" onClick={() => answer(c.id, true)}>Accept</button>
              <button type="button" className="btn-secondary text-xs" onClick={() => answer(c.id, false)}>Decline</button>
            </>
          ) : (
            <span>{c.status}</span>
          )}
        </div>
      ))}
      {error && <p className="text-coralbrand-700">{error}</p>}
    </div>
  );
}

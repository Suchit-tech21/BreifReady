import React, { useState } from "react";
import { ShieldAlert, Plus, Trash2, IndianRupee, Clock } from "lucide-react";
import { formatINR } from "../lib/api";
import { RevisionSettings } from "./Revisions";

export default function ChangeGuardTab({
  brief,
  onCreateChange,
  onUpdateChange,
  onDeleteChange,
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [extraAmount, setExtraAmount] = useState("5000");
  const [extraDays, setExtraDays] = useState("3");
  const [submitting, setSubmitting] = useState(false);
  const [policy, setPolicy] = useState(null);
  const [kind, setKind] = useState("revision");

  const changes = brief.change_requests || [];
  const protectedTotal = changes
    .filter((c) => c.status !== "Declined")
    .reduce((sum, c) => sum + Number(c.extra_amount || 0), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateChange({
        kind: policy ? kind : undefined,
        title: title.trim(),
        description: description.trim(),
        extra_amount: Math.max(0, Number(extraAmount || 0)),
        extra_days: Math.max(0, Number(extraDays || 0)),
      });
      setTitle("");
      setDescription("");
      setExtraAmount("5000");
      setExtraDays("3");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Intro Banner */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white to-coralbrand-50/40 border-coralbrand-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-coralbrand-50 text-coralbrand-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-navy-900">
              Change-Request Guard
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-xl leading-relaxed">
              When the client asks for something extra <strong>after</strong> agreeing to the brief
              (like &ldquo;also add delivery tracking&rdquo;), log it here with extra cost and time
              so it never slips in as free rework.
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-2.5 text-right shrink-0">
          <div className="text-[11px] text-slate-500">Value Protected</div>
          <div className="font-mono text-lg font-bold text-navy-900">
            {formatINR(protectedTotal)}
          </div>
        </div>
      </div>

      <RevisionSettings key={brief.id} briefId={brief.id} changes={changes.map((c) => c.status).join()} onPolicy={setPolicy} />

      {/* Log New Change Request */}
      <form onSubmit={handleSubmit} className="surface-card p-5 space-y-3">
        <h3 className="text-sm font-bold text-navy-900">
          Log a New Post-Approval Ask
        </h3>
        {policy && (
          <>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="input-clean" aria-label="Type of change">
              <option value="revision">Revision round (free up to the limit)</option>
              <option value="bug">Bug or mistake (always free)</option>
              <option value="feature">New feature (always paid)</option>
            </select>
            {kind !== "feature" && (
              <p className="text-xs text-slate-500">
                The amount is set automatically: free, or your extra round price once the limit is used.
              </p>
            )}
          </>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Add live delivery rider tracking"
            className="input-clean sm:col-span-2"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Client's message or context (optional)..."
            className="input-clean sm:col-span-2"
          />
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-white">
            <IndianRupee className="w-4 h-4 text-slate-400" />
            <input
              type="number"
              min={0}
              step={500}
              value={extraAmount}
              onChange={(e) => setExtraAmount(e.target.value)}
              className="w-full text-sm font-mono font-semibold text-navy-900 focus:outline-none"
              placeholder="Extra amount"
            />
            <span className="text-xs text-slate-400">extra</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-white">
            <Clock className="w-4 h-4 text-slate-400" />
            <input
              type="number"
              min={0}
              value={extraDays}
              onChange={(e) => setExtraDays(e.target.value)}
              className="w-full text-sm font-mono font-semibold text-navy-900 focus:outline-none"
              placeholder="Extra days"
            />
            <span className="text-xs text-slate-400">days</span>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="btn-primary">
            <Plus className="w-4 h-4" />
            Log Change Request
          </button>
        </div>
      </form>

      {/* Change Request List */}
      <div className="space-y-3">
        {changes.length === 0 ? (
          <div className="surface-card p-6 text-center text-xs text-slate-500">
            No post-approval changes logged yet. Original agreed scope is clean!
          </div>
        ) : (
          changes.map((cr) => (
            <div key={cr.id} className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-navy-900">{cr.title}</span>
                  <span className="badge-pill bg-coralbrand-50 text-coralbrand-700">
                    {cr.extra_amount > 0 ? "Paid change" : "Free change"}
                  </span>
                </div>
                {cr.description && (
                  <p className="text-xs text-slate-600">{cr.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-0.5">
                  <span className="font-mono font-semibold text-navy-900">
                    +{formatINR(cr.extra_amount)}
                  </span>
                  <span>+{cr.extra_days} day(s)</span>
                  <span>{cr.impact_note}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={cr.status}
                  onChange={(e) => onUpdateChange(cr.id, { status: e.target.value })}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold focus:outline-none ${
                    cr.status === "Approved"
                      ? "bg-tealbrand-50 border-tealbrand-100 text-tealbrand-700"
                      : cr.status === "Declined"
                      ? "bg-slate-100 border-slate-200 text-slate-600"
                      : "bg-amberbrand-50 border-amberbrand-100 text-amberbrand-700"
                  }`}
                >
                  <option value="Pending Approval">Pending Approval</option>
                  <option value="Approved">Approved</option>
                  <option value="Declined">Declined</option>
                </select>
                <button
                  type="button"
                  onClick={() => onDeleteChange(cr.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-coralbrand-600 hover:bg-coralbrand-50 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

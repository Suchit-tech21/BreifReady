import React from "react";
import { IndianRupee } from "lucide-react";
import { formatINR } from "../lib/api";

export default function PricingSummary({ brief, onBaseAmountChange }) {
  const optionalTotal = (brief.optional || []).reduce(
    (sum, item) => sum + Number(item.extra_amount || 0),
    0
  );

  const customExtrasTotal = [
    ...(brief.confirmed || []),
    ...(brief.unclear || []),
    ...(brief.missing || []),
  ].reduce(
    (sum, item) =>
      sum + (item.has_extra_amount ? Number(item.extra_amount || 0) : 0),
    0
  );

  const approvedChangesTotal = (brief.change_requests || [])
    .filter((cr) => cr.status === "Approved")
    .reduce((sum, cr) => sum + Number(cr.extra_amount || 0), 0);

  const optChoices = brief.client_response?.optional_choices || {};
  const clientPickedOptTotal = (brief.optional || []).reduce(
    (sum, item) =>
      sum + (optChoices[item.id] === "yes" ? Number(item.extra_amount || 0) : 0),
    0
  );

  const base = Number(brief.base_amount || 0);
  const currentTotal = base + customExtrasTotal + clientPickedOptTotal + approvedChangesTotal;
  const maxTotal = base + customExtrasTotal + optionalTotal + approvedChangesTotal;

  return (
    <div className="surface-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-navy-900">Estimate Summary</h3>
        <span className="text-[11px] font-mono text-slate-500">INR (₹)</span>
      </div>

      {/* Editable Base Project Quote */}
      <div className="space-y-1.5">
        <label
          htmlFor="input-base-amount"
          className="text-xs font-medium text-slate-600"
        >
          Base Project Quote (Core Scope)
        </label>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:bg-white focus-within:border-tealbrand-600 focus-within:ring-2 focus-within:ring-tealbrand-600/15 transition">
          <IndianRupee className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            id="input-base-amount"
            type="number"
            min={0}
            step={500}
            value={brief.base_amount ?? 0}
            onChange={(e) => onBaseAmountChange(Math.max(0, Number(e.target.value || 0)))}
            className="w-full bg-transparent text-sm font-mono font-bold text-navy-900 focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between text-slate-600">
          <span>Optional upgrades (all available)</span>
          <span className="font-mono font-medium text-navy-800">
            +{formatINR(optionalTotal)}
          </span>
        </div>

        {customExtrasTotal > 0 && (
          <div className="flex items-center justify-between text-slate-600">
            <span>Specific feature extra charges</span>
            <span className="font-mono font-medium text-indigobrand-700">
              +{formatINR(customExtrasTotal)}
            </span>
          </div>
        )}

        {clientPickedOptTotal > 0 && (
          <div className="flex items-center justify-between text-tealbrand-700 font-medium">
            <span>Client-selected optional add-ons</span>
            <span className="font-mono">+{formatINR(clientPickedOptTotal)}</span>
          </div>
        )}

        {approvedChangesTotal > 0 && (
          <div className="flex items-center justify-between text-amberbrand-700 font-medium">
            <span>Approved change requests</span>
            <span className="font-mono">+{formatINR(approvedChangesTotal)}</span>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-navy-900 text-white p-3.5 space-y-1">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-slate-300">
            {brief.client_response ? "Current Agreed Total" : "Base + Custom Extras"}
          </span>
          <span className="text-lg font-mono font-bold">
            {formatINR(currentTotal)}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>If client picks all optional upgrades</span>
          <span className="font-mono">{formatINR(maxTotal)}</span>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Extra amounts appear by default only on <strong>Optional</strong> features. Click{" "}
        <strong>&ldquo;+ Add extra amount&rdquo;</strong> on any other card to price a specific
        item.
      </p>
    </div>
  );
}

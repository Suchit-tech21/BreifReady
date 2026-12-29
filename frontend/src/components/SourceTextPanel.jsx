import React from "react";
import { ShieldCheck, Quote, X } from "lucide-react";

function renderHighlightedText(text, activeQuote, tone = "confirmed") {
  if (!activeQuote || !text) return text;
  const q = activeQuote.trim();
  if (!q) return text;

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "ig");
  const parts = text.split(regex);
  if (parts.length === 1) return text;

  const highlightClass =
    tone === "unclear"
      ? "bg-amber-200 text-amber-950 rounded px-1 py-0.5 font-semibold ring-2 ring-amber-400/50"
      : "bg-emerald-200 text-emerald-950 rounded px-1 py-0.5 font-semibold ring-2 ring-emerald-500/40";

  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className={highlightClass}>
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export default function SourceTextPanel({
  rawText,
  maskedItems = [],
  activeHighlight,
  onClearHighlight,
}) {
  const totalMasked = maskedItems.reduce((acc, m) => acc + (m.count || 0), 0);

  return (
    <div className="surface-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Quote className="w-4 h-4 text-navy-700" />
          <h3 className="text-sm font-bold text-navy-900">
            Client&apos;s Original Message
          </h3>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Click any quote badge below to highlight exact words
          </span>
        </div>

        <div className="flex items-center gap-2">
          {totalMasked > 0 && (
            <span className="badge-pill bg-tealbrand-50 text-tealbrand-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              {totalMasked} private {totalMasked === 1 ? "detail" : "details"} masked before AI
            </span>
          )}
          {activeHighlight?.quote && (
            <button
              type="button"
              onClick={onClearHighlight}
              className="btn-ghost text-slate-500"
            >
              <X className="w-3.5 h-3.5" />
              Clear highlight
            </button>
          )}
        </div>
      </div>

      <p className="text-sm leading-relaxed text-navy-800 bg-slate-50/90 border border-slate-200/70 rounded-xl px-4 py-3 font-sans">
        &ldquo;
        {renderHighlightedText(rawText, activeHighlight?.quote, activeHighlight?.tone)}
        &rdquo;
      </p>

      {totalMasked > 0 && (
        <p className="text-[11px] text-slate-500">
          Masked for privacy:{" "}
          {maskedItems.map((m) => `${m.count} ${m.type.toLowerCase()} → ${m.placeholder}`).join(" • ")}
        </p>
      )}
    </div>
  );
}

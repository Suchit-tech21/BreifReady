import React, { useState } from "react";
import {
  Plus,
  Trash2,
  Quote,
  IndianRupee,
  X,
  CheckCircle2,
  HelpCircle,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import FeatureOptions from "./FeatureOptions";

const TONE_META = {
  confirmed: {
    band: "bg-tealbrand-50 border-tealbrand-600",
    icon: CheckCircle2,
    heading: "Confirmed Requirements",
    subtitle: "Verified directly from the client's exact words",
    accentText: "text-tealbrand-700",
    pillBg: "bg-tealbrand-50 text-tealbrand-700",
    badge: "Confirmed",
    allowCustomExtraToggle: true,
    defaultHasExtra: false,
  },
  unclear: {
    band: "bg-amberbrand-50 border-amberbrand-600",
    icon: HelpCircle,
    heading: "Unclear Wording",
    subtitle: "Vague words that need a quick plain-language check",
    accentText: "text-amberbrand-700",
    pillBg: "bg-amberbrand-50 text-amberbrand-700",
    badge: "Unclear",
    allowCustomExtraToggle: true,
    defaultHasExtra: false,
  },
  missing: {
    band: "bg-coralbrand-50 border-coralbrand-600",
    icon: AlertTriangle,
    heading: "Missing Important Features",
    subtitle: "Essential items not mentioned yet (60–90% importance)",
    accentText: "text-coralbrand-700",
    pillBg: "bg-coralbrand-50 text-coralbrand-700",
    badge: "Missing",
    allowCustomExtraToggle: true,
    defaultHasExtra: false,
  },
  optional: {
    band: "bg-indigobrand-50 border-indigobrand-600",
    icon: Sparkles,
    heading: "Advanced / Optional Features",
    subtitle: "Value-add upgrades with editable extra amount",
    accentText: "text-indigobrand-700",
    pillBg: "bg-indigobrand-50 text-indigobrand-700",
    badge: "Optional",
    allowCustomExtraToggle: false, // ALWAYS shows extra amount by default!
    defaultHasExtra: true,
  },
};

export default function BriefSection({
  kind,
  items = [],
  onChange,
  onHighlightQuote,
  featureInfo,
  loadAbout,
  loadVideo,
}) {
  const meta = TONE_META[kind];
  const Icon = meta.icon;
  const [newTitle, setNewTitle] = useState("");
  const [newDetail, setNewDetail] = useState("");
  const [newPrice, setNewPrice] = useState("4000");
  const [adding, setAdding] = useState(false);

  function updateItem(id, patch) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function removeItem(id) {
    onChange(items.filter((item) => item.id !== id));
  }

  function handleAdd(e) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const id = `${kind}_${Date.now()}`;
    const base = { id, title: newTitle.trim() };

    if (kind === "confirmed") {
      onChange([
        ...items,
        {
          ...base,
          description: newDetail.trim() || "Added manually by freelancer.",
          source_quote: "Added manually",
          verified: true,
          has_extra_amount: false,
          extra_amount: 0,
        },
      ]);
    } else if (kind === "unclear") {
      onChange([
        ...items,
        {
          ...base,
          reason: newDetail.trim() || "Needs quick clarification with client.",
          source_quote: "",
          has_extra_amount: false,
          extra_amount: 0,
        },
      ]);
    } else if (kind === "missing") {
      onChange([
        ...items,
        {
          ...base,
          importance: 75,
          reason: newDetail.trim() || "Important addition to avoid later gaps.",
          has_extra_amount: false,
          extra_amount: 0,
        },
      ]);
    } else {
      onChange([
        ...items,
        {
          ...base,
          benefit: newDetail.trim() || "Optional enhancement for extra business value.",
          extra_amount: Math.max(0, Number(newPrice || 0)),
          has_extra_amount: true,
        },
      ]);
    }
    setNewTitle("");
    setNewDetail("");
    setNewPrice("4000");
    setAdding(false);
  }

  return (
    <section className="surface-card p-5 space-y-4">
      {/* Header */}
      <div className={`-mx-5 -mt-5 px-5 py-4 rounded-t-2xl border-b-2 flex flex-wrap items-center justify-between gap-3 ${meta.band}`}>
        <div className="flex items-start gap-2.5">
          <div className={`w-9 h-9 rounded-xl bg-white ${meta.accentText} flex items-center justify-center shrink-0 mt-0.5`}>
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className={`text-xl font-extrabold ${meta.accentText}`}>{meta.heading}</h3>
              <span className="badge-pill bg-white text-navy-900 text-sm">{items.length}</span>
            </div>
            <p className="text-xs text-slate-700 mt-0.5">{meta.subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="btn-secondary text-xs py-1.5 px-3"
        >
          <Plus className="w-3.5 h-3.5" />
          Add item
        </button>
      </div>

      {/* Item List */}
      <div className="space-y-3">
        {items.length === 0 && !adding && (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
            No items in this section.
          </div>
        )}

        {items.map((item) => {
          const detailField =
            kind === "confirmed" ? "description" : kind === "optional" ? "benefit" : "reason";
          const showExtraInput = kind === "optional" || Boolean(item.has_extra_amount);

          return (
            <div
              key={item.id}
              className="rounded-xl bg-slate-50/70 border border-slate-200/75 p-3.5 space-y-2.5 transition hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-2">
                <input
                  type="text"
                  value={item.title || ""}
                  onChange={(e) =>
                    updateItem(item.id, {
                      title: e.target.value,
                      // a renamed feature must not keep the old feature's description
                      ...(kind === "optional" && { about: "" }),
                    })
                  }
                  className="flex-1 bg-transparent font-semibold text-sm text-navy-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-600/20 rounded-lg px-2 py-1 -ml-2"
                  placeholder="Feature title"
                />

                <div className="flex items-center gap-1 shrink-0">
                  {kind === "missing" && (
                    <label className="inline-flex items-center gap-1 text-[11px] font-semibold bg-coralbrand-50 text-coralbrand-700 rounded-full px-2.5 py-0.5">
                      <span>{item.importance || 75}%</span>
                      <select
                        value={item.importance || 75}
                        onChange={(e) =>
                          updateItem(item.id, { importance: Number(e.target.value) })
                        }
                        aria-label="Importance percentage"
                        className="bg-transparent focus:outline-none cursor-pointer text-[11px]"
                      >
                        {[60, 65, 70, 75, 80, 85, 90].map((v) => (
                          <option key={v} value={v}>
                            {v}%
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {item.needs_review && (
                    <span className="badge-pill bg-amberbrand-100 text-amberbrand-700">
                      Needs review
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    title="Remove item"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-coralbrand-600 hover:bg-coralbrand-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                rows={kind === "optional" ? 2 : 1}
                value={item[detailField] || ""}
                onChange={(e) => updateItem(item.id, { [detailField]: e.target.value })}
                placeholder={
                  kind === "optional"
                    ? "Short benefit for the client..."
                    : "Plain-language explanation..."
                }
                className="w-full resize-none bg-transparent text-xs text-slate-600 leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-600/15 rounded-lg px-2 py-1 -ml-2"
              />

              {kind === "optional" && (
                <FeatureOptions
                  item={item}
                  info={featureInfo?.[item.id]}
                  loadAbout={loadAbout}
                  loadVideo={loadVideo}
                  onVideoUrl={(video_url) => updateItem(item.id, { video_url })}
                />
              )}

              {/* Bottom meta row: Source quote + Exact Extra Amount rule */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {(kind === "confirmed" || kind === "unclear") && item.source_quote && (
                    <button
                      type="button"
                      onClick={() =>
                        onHighlightQuote?.(
                          item.source_quote,
                          kind === "unclear" ? "unclear" : "confirmed"
                        )
                      }
                      className={`inline-flex items-center gap-1.5 text-[11px] font-mono rounded-lg px-2 py-1 transition ${
                        kind === "unclear"
                          ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      <Quote className="w-3 h-3" />
                      <span>&ldquo;{item.source_quote}&rdquo;</span>
                    </button>
                  )}
                </div>

                {/* PRICING RULE: Only Optional has extra_amount by default; others get "+ Add extra amount" toggle */}
                <div className="flex items-center gap-2 ml-auto">
                  {showExtraInput ? (
                    <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1 shadow-soft">
                      <IndianRupee className="w-3 h-3 text-slate-500" />
                      <span className="text-[11px] text-slate-500">Extra:</span>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={item.extra_amount ?? 0}
                        onChange={(e) =>
                          updateItem(item.id, {
                            has_extra_amount: true,
                            extra_amount: Math.max(0, Number(e.target.value || 0)),
                          })
                        }
                        aria-label={`Extra amount for ${item.title}`}
                        className="w-20 text-xs font-mono font-semibold text-navy-900 focus:outline-none text-right"
                      />
                      {meta.allowCustomExtraToggle && (
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, { has_extra_amount: false, extra_amount: 0 })
                          }
                          title="Remove extra amount"
                          className="text-slate-400 hover:text-coralbrand-600 ml-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(item.id, { has_extra_amount: true, extra_amount: item.extra_amount || 2000 })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigobrand-700 hover:bg-indigobrand-50 rounded-lg px-2 py-1 transition"
                    >
                      <Plus className="w-3 h-3" />
                      Add extra amount
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Add Form */}
      {adding && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl bg-white border border-slate-300 p-3.5 space-y-2.5 animate-soft-fade"
        >
          <input
            type="text"
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Feature name..."
            className="input-clean py-2"
          />
          <input
            type="text"
            value={newDetail}
            onChange={(e) => setNewDetail(e.target.value)}
            placeholder={
              kind === "optional"
                ? "Short business benefit for client..."
                : "Brief explanation in plain language..."
            }
            className="input-clean py-2"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {kind === "optional" ? (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Extra amount:</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-24 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs"
                />
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">
                You can add an extra amount anytime using the button on the card.
              </span>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
                Save item
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}

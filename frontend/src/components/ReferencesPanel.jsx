import React from "react";
import { Globe, ExternalLink, Check } from "lucide-react";
import { DOMAIN_OPTIONS } from "../lib/samples";

export default function ReferencesPanel({
  domain,
  suggested = [],
  selectedIds = [],
  onSelectChange,
  onDomainChange,
}) {
  const maxPick = 3;

  function toggle(refId) {
    if (selectedIds.includes(refId)) {
      onSelectChange(selectedIds.filter((id) => id !== refId));
    } else if (selectedIds.length < maxPick) {
      onSelectChange([...selectedIds, refId]);
    }
  }

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigobrand-50 text-indigobrand-600 flex items-center justify-center shrink-0 mt-0.5">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-navy-900">
              Reference Websites for Client
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Curated real sites — pick <strong>up to 3</strong> to include on the Client Form &amp; PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={domain}
            onChange={(e) => onDomainChange?.(e.target.value)}
            aria-label="Reference website domain"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-800 focus:outline-none focus:border-tealbrand-600"
          >
            {DOMAIN_OPTIONS.filter((d) => d.id !== "auto").map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <span
            className={`badge-pill ${
              selectedIds.length === maxPick
                ? "bg-indigobrand-600 text-white"
                : "bg-indigobrand-50 text-indigobrand-700"
            }`}
          >
            {selectedIds.length} / {maxPick} selected
          </span>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {suggested.map((ref) => {
          const picked = selectedIds.includes(ref.id);
          const disabled = !picked && selectedIds.length >= maxPick;
          return (
            <div
              key={ref.id}
              onClick={() => !disabled && toggle(ref.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !disabled) {
                  e.preventDefault();
                  toggle(ref.id);
                }
              }}
              className={`rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 cursor-pointer select-none ${
                picked
                  ? "bg-indigobrand-50/60 border-indigobrand-600 shadow-soft"
                  : disabled
                  ? "bg-slate-50 border-slate-200/60 opacity-55 cursor-not-allowed"
                  : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-navy-900">
                      {ref.title}
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {ref.tag}
                    </span>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                      picked
                        ? "bg-indigobrand-600 text-white"
                        : "border border-slate-300 bg-white"
                    }`}
                  >
                    {picked && <Check className="w-3 h-3" />}
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {ref.description}
                </p>
              </div>

              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigobrand-600 hover:underline w-fit"
              >
                <span>Visit website</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
}

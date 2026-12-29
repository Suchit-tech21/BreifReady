import React, { useState } from "react";
import {
  X,
  FileDown,
  Link2,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { exportBriefToPDF } from "../lib/pdfExport";

export default function ShareModal({ brief, onClose, onToggleShare }) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const clientUrl = `${window.location.origin}/client/${brief.share_token}`;
  const whatsappMessage = `Hi ${brief.client_name || "there"}! I've prepared a simple project summary for "${brief.title}" so we both agree clearly before starting.\n\nPlease tick your choices & quick answers here (no login needed):\n${clientUrl}`;

  async function copy(text, setter) {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-navy-900/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-float w-full max-w-xl p-6 space-y-5 animate-soft-fade border border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-navy-900">
              Send Brief to Client
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose either format — no login needed for your client.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Format 1: Client-Ready PDF */}
        <div className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="badge-pill bg-navy-100 text-navy-800">Format 1</span>
              <h3 className="text-sm font-bold text-navy-900">Downloadable PDF Brief</h3>
            </div>
            <p className="text-xs text-slate-600">
              Includes confirmed quotes, missing items, optional ₹ add-ons, selected{" "}
              {(brief.selected_reference_ids || []).length} reference site(s), and questions.
            </p>
          </div>
          <button
            id="btn-download-pdf"
            type="button"
            onClick={() => exportBriefToPDF(brief)}
            className="btn-primary shrink-0"
          >
            <FileDown className="w-4 h-4" />
            Download PDF
          </button>
        </div>

        {/* Format 2: Interactive Checkbox Form Link */}
        <div className="rounded-xl border border-tealbrand-100 bg-tealbrand-50/45 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="badge-pill bg-tealbrand-600 text-white">Format 2</span>
              <h3 className="text-sm font-bold text-navy-900">
                Interactive Client Form Link
              </h3>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(brief.share_active)}
                onChange={(e) => onToggleShare({ share_active: e.target.checked })}
                className="rounded accent-tealbrand-600"
              />
              Link active
            </label>
          </div>

          <p className="text-xs text-slate-600">
            Works like a super-easy Google Form — client sees your selected reference sites, ticks
            Yes/No/Later on upgrades, watches the live ₹ total, and submits straight back here.
          </p>

          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-navy-800 truncate">
              <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{clientUrl}</span>
            </div>
            <button
              id="btn-copy-client-link"
              type="button"
              onClick={() => copy(clientUrl, setCopiedLink)}
              className="btn-secondary shrink-0 py-2"
            >
              {copiedLink ? <Check className="w-4 h-4 text-tealbrand-600" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              id="link-open-client-form"
              href={clientUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-accent py-2 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Client Form View
            </a>
            <button
              type="button"
              onClick={() => copy(whatsappMessage, setCopiedMsg)}
              className="btn-secondary py-2 text-xs"
            >
              {copiedMsg ? (
                <Check className="w-3.5 h-3.5 text-tealbrand-600" />
              ) : (
                <MessageCircle className="w-3.5 h-3.5 text-tealbrand-600" />
              )}
              {copiedMsg ? "Message copied!" : "Copy WhatsApp message"}
            </button>
            <button
              type="button"
              onClick={() => onToggleShare({ regenerate: true })}
              className="btn-ghost ml-auto"
              title="Revoke old link and generate a fresh URL"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset link
            </button>
          </div>
        </div>

        {/* Round 3 roadmap teaser */}
        <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Format 3 (direct Google Forms API sync) &amp; expiring private links are planned for{" "}
            <strong className="text-slate-700">Round 3</strong>.
          </span>
        </div>
      </div>
    </div>
  );
}

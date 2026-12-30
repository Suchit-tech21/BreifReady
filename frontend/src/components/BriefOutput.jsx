import React, { useState } from "react";
import { CheckCircle2, Clock, Copy, MessageCircleQuestion, PlusCircle, Send } from "lucide-react";
import { buildBriefText, buildQuestionsText } from "../lib/briefText";

export default function BriefOutput({ brief, onSend }) {
  const [status, setStatus] = useState("");
  const text = buildBriefText(brief);
  const questions = buildQuestionsText(brief);

  const confirmed = brief.confirmed || [];
  const open = [...(brief.unclear || []), ...(brief.missing || [])].filter((i) => !i.resolved);
  const extra = open.filter((i) => (brief.missing || []).includes(i));
  const toAsk = open.filter((i) => !extra.includes(i));
  const answers = brief.client_response?.answers || {};
  const replyFor = (item) =>
    (brief.questions || [])
      .filter((q) => q.related_item_id === item.id && answers[q.id])
      .map((q) => answers[q.id])
      .join(", ");
  const ready = Math.round((100 * confirmed.length) / (confirmed.length + open.length || 1));
  const button =
    "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40";

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(`${label} copied`);
    } catch {
      setStatus("Copy failed. Select the text and copy it manually.");
    }
  }

  return (
    <div className="surface-card p-4 space-y-3">
      <h3 className="font-display text-base font-bold text-navy-900">{brief.title}</h3>

      <div>
        <p className="text-xs font-semibold text-slate-600">
          {confirmed.length} agreed, {extra.length} to add, {toAsk.length} to ask
        </p>
        <div className="mt-1 h-2 rounded-full bg-amberbrand-50 overflow-hidden">
          <div className="h-full bg-tealbrand-600" style={{ width: `${ready}%` }} />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <section className="rounded-xl bg-tealbrand-50 p-3">
          <h4 className="text-sm font-bold text-tealbrand-700">What you will build</h4>
          <ul className="mt-2 space-y-2">
            {confirmed.map((i) => (
              <li key={i.id} className="flex gap-2 text-sm text-navy-900">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-tealbrand-600" />
                <span>
                  {i.title}
                  <span className="block text-xs text-slate-500">
                    {i.source_quote ? `Client wrote “${i.source_quote}”` : "Added by you"}
                  </span>
                </span>
              </li>
            ))}
            {extra.map((i) => (
              <li key={i.id} className="flex gap-2 text-sm text-navy-900">
                <PlusCircle className="w-4 h-4 mt-0.5 shrink-0 text-indigobrand-600" />
                <span>
                  {i.title}
                  <span className="block text-xs text-indigobrand-600">
                    {replyFor(i) ? `Client replied “${replyFor(i)}” (please review)` : "Not mentioned by client, confirm first"}
                  </span>
                </span>
              </li>
            ))}
            {!confirmed.length && !extra.length && <li className="text-sm text-slate-600">Nothing here yet.</li>}
          </ul>
        </section>
        <section className="rounded-xl bg-amberbrand-50 p-3">
          <h4 className="text-sm font-bold text-amberbrand-700">Ask the client first</h4>
          <ul className="mt-2 space-y-2">
            {toAsk.map((i) => (
              <li key={i.id} className="flex gap-2 text-sm text-navy-900">
                <Clock className="w-4 h-4 mt-0.5 shrink-0 text-amberbrand-600" />
                <span>
                  {i.title}
                  {replyFor(i) && (
                    <span className="block text-xs text-slate-500">Client replied “{replyFor(i)}” (please review)</span>
                  )}
                </span>
              </li>
            ))}
            {!toAsk.length && <li className="text-sm text-slate-600">Nothing pending.</li>}
          </ul>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${button} bg-tealbrand-700`} onClick={onSend}>
          <Send className="w-4 h-4" /> Send form to client
        </button>
        <button type="button" className={`${button} bg-indigobrand-600`} disabled={!questions}
          onClick={() => copy(questions, "Questions")}>
          <MessageCircleQuestion className="w-4 h-4" /> Copy questions
        </button>
        <button type="button" className={`${button} bg-navy-900`} onClick={() => copy(text, "Brief")}>
          <Copy className="w-4 h-4" /> Copy brief
        </button>
        <span className="text-xs text-slate-500">{status}</span>
      </div>
    </div>
  );
}

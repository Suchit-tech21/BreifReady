import React, { useState } from "react";
import { MessageSquare, CheckCircle2, Plus, Trash2 } from "lucide-react";

export default function QuestionsPanel({ questions = [], onChange }) {
  const [adding, setAdding] = useState(false);
  const [qText, setQText] = useState("");
  const [qWhy, setQWhy] = useState("");
  const [qOptions, setQOptions] = useState("Yes, No, Not sure yet");

  function updateQ(id, patch) {
    onChange(questions.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function removeQ(id) {
    onChange(questions.filter((q) => q.id !== id));
  }

  function addQ(e) {
    e.preventDefault();
    if (!qText.trim()) return;
    const opts = qOptions
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    onChange([
      ...questions,
      {
        id: `q_${Date.now()}`,
        question: qText.trim(),
        why: qWhy.trim() || "Helps us build exactly what you expect.",
        type: opts.length ? "choice" : "text",
        options: opts,
        required: true,
      },
    ]);
    setQText("");
    setQWhy("");
    setQOptions("Yes, No, Not sure yet");
    setAdding(false);
  }

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-navy-100 text-navy-800 flex items-center justify-center shrink-0 mt-0.5">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-navy-900">
                Plain-Language Client Questions
              </h3>
              <span className="badge-pill bg-navy-100 text-navy-800">
                {questions.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated only for unclear or missing gaps — never asks redundant questions
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="btn-secondary text-xs py-1.5 px-3"
        >
          <Plus className="w-3.5 h-3.5" />
          Add question
        </button>
      </div>

      {questions.length === 0 ? (
        <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-100 px-4 py-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-tealbrand-600 shrink-0" />
          <div className="text-xs text-tealbrand-700 leading-relaxed">
            <strong>No extra questions needed!</strong> The client already explained their
            requirements clearly — BriefReady skipped unnecessary back-and-forth.
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {questions.length <= 2 && (
            <div className="rounded-xl bg-tealbrand-50/70 border border-tealbrand-100 px-3.5 py-2 text-xs text-tealbrand-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Smart filter active: client already explained most details clearly, so only{" "}
                <strong>{questions.length} quick question{questions.length > 1 ? "s" : ""}</strong> kept.
              </span>
            </div>
          )}

          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl bg-slate-50/70 border border-slate-200/75 p-3.5 space-y-2"
            >
              <div className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-navy-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <div className="flex-1 space-y-1.5">
                  <input
                    type="text"
                    value={q.question || ""}
                    onChange={(e) => updateQ(q.id, { question: e.target.value })}
                    className="w-full bg-transparent text-sm font-semibold text-navy-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-600/15 rounded-lg px-2 py-0.5 -ml-2"
                  />
                  <input
                    type="text"
                    value={q.why || ""}
                    onChange={(e) => updateQ(q.id, { why: e.target.value })}
                    placeholder="Why this helps..."
                    className="w-full bg-transparent text-xs text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-600/15 rounded-lg px-2 py-0.5 -ml-2"
                  />
                  {q.options?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {q.options.map((opt, i) => (
                        <span
                          key={i}
                          className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-full"
                        >
                          {opt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeQ(q.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-coralbrand-600 hover:bg-coralbrand-50 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {adding && (
        <form
          onSubmit={addQ}
          className="rounded-xl bg-white border border-slate-300 p-3.5 space-y-2.5 animate-soft-fade"
        >
          <input
            type="text"
            autoFocus
            value={qText}
            onChange={(e) => setQText(e.target.value)}
            placeholder="Write a simple question in everyday language..."
            className="input-clean py-2"
          />
          <input
            type="text"
            value={qWhy}
            onChange={(e) => setQWhy(e.target.value)}
            placeholder="Short friendly reason (optional)..."
            className="input-clean py-2"
          />
          <input
            type="text"
            value={qOptions}
            onChange={(e) => setQOptions(e.target.value)}
            placeholder="Comma-separated checkbox options (leave blank for free text)"
            className="input-clean py-2"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className="btn-ghost">
              Cancel
            </button>
            <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
              Add question
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

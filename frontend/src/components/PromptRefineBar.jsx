import React, { useState } from "react";
import { Sparkles, Send, Undo2, Loader2, Check } from "lucide-react";
import { REFINE_SUGGESTIONS } from "../lib/samples";

export default function PromptRefineBar({
  onRefine,
  onUndo,
  canUndo,
  loading,
  lastChanges = [],
  lastEngine,
}) {
  const [instruction, setInstruction] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!instruction.trim() || loading) return;
    const ok = await onRefine(instruction.trim());
    if (ok) setInstruction("");
  }

  return (
    <div className="surface-card p-4 space-y-3 border-indigobrand-100 bg-gradient-to-br from-white to-indigobrand-50/35">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigobrand-600 text-white flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-900">
              Edit Brief by Prompt
            </h3>
            <p className="text-[11px] text-slate-500">
              Edit manually below, or ask BriefReady to update anything in plain English
            </p>
          </div>
        </div>

        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            disabled={loading}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo last prompt
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          id="input-refine-prompt"
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder='e.g. "Add WhatsApp ordering as optional for ₹3,500" or "Make questions simpler"'
          className="input-clean py-2.5 flex-1"
          disabled={loading}
        />
        <button
          id="btn-refine-submit"
          type="submit"
          disabled={loading || !instruction.trim()}
          className="btn-primary shrink-0 px-4"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">Apply</span>
        </button>
      </form>

      {/* Quick prompt suggestion chips */}
      <div className="flex flex-wrap gap-1.5">
        {REFINE_SUGGESTIONS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => setInstruction(chip)}
            className="text-[11px] bg-white border border-slate-200 hover:border-indigobrand-600 hover:text-indigobrand-700 text-slate-600 rounded-full px-2.5 py-1 transition"
          >
            {chip}
          </button>
        ))}
      </div>

      {lastChanges.length > 0 && (
        <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-100 px-3.5 py-2.5 space-y-1 animate-soft-fade">
          <div className="flex items-center justify-between text-[11px] font-semibold text-tealbrand-700">
            <span className="inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Changes applied
            </span>
            {lastEngine && (
              <span className="text-[10px] font-mono opacity-80">
                {lastEngine === "gemini-live" ? "Gemini Live" : "Rule Engine"}
              </span>
            )}
          </div>
          <ul className="text-xs text-slate-700 space-y-0.5 list-disc pl-4">
            {lastChanges.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

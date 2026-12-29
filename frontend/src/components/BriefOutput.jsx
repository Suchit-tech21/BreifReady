import React, { useState } from "react";
import { downloadForm } from "../lib/offlineForm";
import { buildBriefText, buildQuestionsText } from "../lib/briefText";

export default function BriefOutput({ brief }) {
  const [status, setStatus] = useState("");
  const text = buildBriefText(brief);
  const questions = buildQuestionsText(brief);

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
      <h3 className="font-display text-sm font-bold text-navy-900">Brief &amp; Checklist</h3>
      <pre className="whitespace-pre-wrap break-words text-xs text-slate-700">{text}</pre>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary" onClick={() => copy(text, "Brief")}>
          Copy brief
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={!questions}
          onClick={() => copy(questions, "Questions")}
        >
          Copy questions for client
        </button>
        <button type="button" className="btn-secondary" onClick={() => downloadForm(brief)}>
          Download client form
        </button>
        <span className="text-xs text-slate-500">{status}</span>
      </div>
    </div>
  );
}

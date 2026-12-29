import React from "react";

// What the client asked about optional upgrades, so the freelancer can follow up.
export default function ClientQuestions({ questions = [] }) {
  if (!questions.length) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
        Questions Your Client Asked
      </h4>
      {questions.map((q) => (
        <div key={q.id} className="rounded-xl bg-indigobrand-50/60 px-4 py-2.5 text-xs space-y-1">
          <div className="font-semibold text-navy-900">
            {q.feature_title}: {q.question}
          </div>
          <p className="text-slate-600">{q.answer}</p>
          <p className="text-[11px] text-slate-400">
            {q.source === "gemini" ? "Answered by Gemini" : "Fixed answer"}
            {q.created_at ? ` · ${new Date(q.created_at).toLocaleDateString("en-IN")}` : ""}
          </p>
        </div>
      ))}
    </div>
  );
}

import React from "react";
import { BookOpen } from "lucide-react";

export default function GlossaryDrawer({ glossary = [] }) {
  if (!glossary.length) return null;
  return (
    <div className="surface-card p-5 space-y-3">
      <div className="flex items-center gap-2">
        <BookOpen className="w-4 h-4 text-tealbrand-600" />
        <h3 className="text-sm font-bold text-navy-900">Plain-Language Glossary</h3>
      </div>
      <div className="space-y-2.5">
        {glossary.map((g, idx) => (
          <div key={idx} className="text-xs border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
            <div className="font-semibold text-navy-800">{g.term}</div>
            <p className="text-slate-600 leading-relaxed mt-0.5">{g.explanation}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

import React, { useState } from "react";
import { Info, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { AboutDetails, BUTTON, useAbout, useVideo, VideoButton, VideoPlayer } from "./FeatureParts";

const QUICK_QUESTIONS = ["Why do I need this?", "Can I add it later?", "Show me an example"];

// "About Feature" and "Feature Video" under one optional upgrade on the client form.
// It sits inside the client <form>, so every button here must be type="button".
export default function FeatureHelp({ shareToken, feature, questionsLeft, onQuestionsLeft }) {
  const about = useAbout(
    () => api.featureAbout(shareToken, feature.id),
    `${feature.title}|${feature.benefit}`
  );
  const [text, setText] = useState("");
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { explanation } = feature;
  const player = useVideo(feature.video, () => api.featureVideo(shareToken, feature.id), feature.title);

  async function ask(question) {
    const clean = question.trim();
    if (clean.length < 3 || busy || questionsLeft <= 0) return;
    setBusy(true);
    setError("");
    try {
      const res = await api.askFeature(shareToken, { feature_id: feature.id, question: clean });
      setThread((prev) => [...prev, { question: clean, answer: res.answer }]);
      onQuestionsLeft(res.questions_left);
      setText("");
    } catch (err) {
      if (err.status === 429) onQuestionsLeft(0);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={about.toggle} aria-expanded={about.open} className={BUTTON}>
          <Info className="w-3.5 h-3.5" />
          About Feature
        </button>
        <VideoButton player={player} />
      </div>

      <VideoPlayer player={player} title={feature.title} />

      {about.open && (
        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-3 text-xs animate-soft-fade">
          <AboutDetails about={about} fallback={explanation} price={feature.extra_amount} />

          {thread.length > 0 && (
            <div className="space-y-2" aria-live="polite">
              {thread.map((t, i) => (
                <div key={i} className="space-y-1">
                  <p className="font-semibold text-navy-900">{t.question}</p>
                  <p className="rounded-lg bg-indigobrand-50/70 px-3 py-2 text-navy-800">{t.answer}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={busy || questionsLeft <= 0}
                onClick={() => ask(q)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-navy-800 hover:bg-slate-100 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              maxLength={200}
              disabled={questionsLeft <= 0}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault(); // do not submit the whole client form
                  ask(text);
                }
              }}
              placeholder="Or type your own question..."
              aria-label={`Your question about ${feature.title}`}
              className="input-clean py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy || questionsLeft <= 0 || text.trim().length < 3}
              onClick={() => ask(text)}
              className="btn-secondary shrink-0 py-2 text-xs"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Ask"}
            </button>
          </div>

          {error && <p className="font-medium text-coralbrand-700">{error}</p>}
          <p className="text-[11px] text-slate-400">
            {questionsLeft > 0
              ? `${questionsLeft} questions left. Your developer can see what you ask.`
              : "No questions left. Your developer can answer anything else."}
          </p>
        </div>
      )}
    </div>
  );
}

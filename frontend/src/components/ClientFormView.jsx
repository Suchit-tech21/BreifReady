import React, { useEffect, useState } from "react";
import { ClientPayment } from "./Payments";
import { ClientRevisions } from "./Revisions";
import ImageUpload from "./ImageUpload";
import FeatureHelp from "./FeatureHelp";
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Sparkles,
  BookOpen,
  AlertTriangle,
  Loader2,
  Send,
} from "lucide-react";
import { api, formatINR } from "../lib/api";

export default function ClientFormView({ shareToken }) {
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [rushPercent, setRushPercent] = useState(0);

  const [clientName, setClientName] = useState("");
  const [answers, setAnswers] = useState({});
  const [missingChoices, setMissingChoices] = useState({});
  const [optionalChoices, setOptionalChoices] = useState({});
  const [likedRefs, setLikedRefs] = useState([]);
  const [comments, setComments] = useState("");
  const [files, setFiles] = useState([]);
  const [approvedScope, setApprovedScope] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getClientForm(shareToken)
      .then((res) => {
        if (!active) return;
        const b = res.brief;
        setBrief(b);
        setClientName(b.client_response?.client_name || b.client_name || "");
        setAnswers(b.client_response?.answers || {});
        setMissingChoices(b.client_response?.missing_choices || {});
        setOptionalChoices(b.client_response?.optional_choices || {});
        setLikedRefs(b.client_response?.liked_reference_ids || []);
        setComments(b.client_response?.comments || "");
        setFiles(b.client_response?.files || []);
        setApprovedScope(Boolean(b.client_response?.approved_scope));
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [shareToken]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FA] text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin mr-2 text-tealbrand-600" />
        Loading your project brief...
      </div>
    );
  }

  if (error || !brief) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FA] p-6">
        <div className="surface-card p-8 max-w-md text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-coralbrand-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-navy-900">Link Unavailable</h1>
          <p className="text-sm text-slate-600">{error || "Could not find this brief."}</p>
        </div>
      </div>
    );
  }

  // Live ₹ Estimate updates as client ticks optional add-ons!
  const customExtrasTotal = [
    ...(brief.confirmed || []),
    ...(brief.unclear || []),
    ...(brief.missing || []),
  ].reduce((s, i) => s + (i.has_extra_amount ? Number(i.extra_amount || 0) : 0), 0);

  const selectedOptionalTotal = (brief.optional || []).reduce(
    (s, o) => s + (optionalChoices[o.id] === "yes" ? Number(o.extra_amount || 0) : 0),
    0
  );
  const scopeTotal = Number(brief.base_amount || 0) + customExtrasTotal + selectedOptionalTotal;
  const liveTotal = scopeTotal + Math.round((scopeTotal * rushPercent) / 100);

  function toggleLikedRef(id) {
    setLikedRefs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await api.submitClientForm(shareToken, {
        files,
        client_name: clientName || "Client",
        answers,
        missing_choices: missingChoices,
        optional_choices: optionalChoices,
        liked_reference_ids: likedRefs,
        comments,
        approved_scope: approvedScope,
      });
      setBrief(res.brief);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // Once sent, show only the confirmation (plus payment and revision info)
  if (brief.client_response && !brief.client_response.reopened) {
    return (
      <div className="client-form min-h-screen bg-[#F6F7FA] px-5 py-10">
        <main className="max-w-xl mx-auto space-y-5">
          <div className="surface-card p-8 text-center space-y-3 animate-soft-fade">
            <CheckCircle2 className="w-12 h-12 mx-auto text-tealbrand-600" />
            <h1 className="font-display text-2xl font-bold text-navy-900">Your choices were sent</h1>
            <p className="text-sm text-slate-600">
              Thank you. {brief.freelancer_name} can now see your answers for{" "}
              <strong>{brief.title}</strong>.
            </p>
            <p className="text-sm text-slate-600">
              Estimated total: <strong>{formatINR(liveTotal)}</strong>
            </p>
            <p className="text-xs text-slate-500">
              Need to change something? Ask {brief.freelancer_name}.
            </p>
          </div>
          <ClientRevisions shareToken={shareToken} />
          <ClientPayment
            shareToken={shareToken}
            optionalTotal={selectedOptionalTotal}
            onRush={setRushPercent}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="client-form min-h-screen bg-[#F6F7FA] pb-40">
      {/* Top Client Header */}
      <header className="bg-navy-900 text-white">
        <div className="max-w-3xl mx-auto px-5 py-7 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-tealbrand-100">
              <div className="w-6 h-6 rounded-lg bg-tealbrand-600 text-white flex items-center justify-center font-bold text-xs">
                B
              </div>
              <span>BriefReady • Simple Client Checklist</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGlossary((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {showGlossary ? "Hide help" : "Simple word guide"}
            </button>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight pt-1">
            {brief.title}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            Prepared by <strong className="text-white">{brief.freelancer_name}</strong>. No account
            needed — just tick your choices below so we build exactly what you expect!
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 -mt-4 space-y-5">
        {showGlossary && (brief.glossary || []).length > 0 && (
          <div className="surface-card p-5 space-y-3 border-tealbrand-100 animate-soft-fade">
            <h2 className="text-sm font-bold text-navy-900">
              Plain-Language Guide (No Tech Jargon!)
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {brief.glossary.map((g, i) => (
                <div key={i} className="rounded-xl bg-tealbrand-50/60 p-3 text-xs">
                  <div className="font-semibold text-tealbrand-700">{g.term}</div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{g.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. What we understood */}
          <section className="surface-card p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-navy-900">
              1. What We Understood From Your Message
            </h2>
            <div className="space-y-2">
              {(brief.confirmed || []).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-tealbrand-50/70 px-4 py-3 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-tealbrand-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-navy-900">{item.title}</div>
                      {item.description && (
                        <p className="text-xs text-slate-600 mt-0.5">{item.description}</p>
                      )}
                    </div>
                  </div>
                  {item.has_extra_amount && item.extra_amount > 0 && (
                    <span className="text-xs font-mono font-semibold text-navy-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shrink-0">
                      +{formatINR(item.extra_amount)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 2. Selected Reference Websites (up to 3) */}
          {(brief.selected_references || []).length > 0 && (
            <section className="surface-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigobrand-600" />
                <h2 className="font-display text-lg font-bold text-navy-900">
                  2. Example Websites for Inspiration
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Tap to open these examples, and tick any style you like!
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                {brief.selected_references.map((ref) => {
                  const liked = likedRefs.includes(ref.id);
                  return (
                    <div
                      key={ref.id}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition ${
                        liked
                          ? "bg-indigobrand-50 border-indigobrand-600"
                          : "bg-slate-50/70 border-slate-200"
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-sm text-navy-900">{ref.title}</div>
                        <p className="text-xs text-slate-600 mt-1">{ref.description}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigobrand-600 hover:underline"
                        >
                          View site <ExternalLink className="w-3 h-3" />
                        </a>
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-navy-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={liked}
                            onChange={() => toggleLikedRef(ref.id)}
                            className="rounded accent-indigobrand-600"
                          />
                          Like this
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Quick Simple Questions */}
          {(brief.questions || []).length > 0 && (
            <section className="surface-card p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-navy-900">
                3. Project Requirements
              </h2>
              {brief.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl bg-slate-50/75 border border-slate-200/80 p-4 space-y-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-navy-900">
                      {idx + 1}. {q.question}
                    </div>
                    {q.why && (
                      <p className="text-xs text-slate-500 mt-0.5">{q.why}</p>
                    )}
                  </div>

                  {q.options?.length > 0 ? (
                    <div className="grid sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => {
                        const selected = answers[q.id] === opt;
                        return (
                          <label
                            key={opt}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition ${
                              selected
                                ? "bg-tealbrand-50 border-tealbrand-600 text-tealbrand-700"
                                : "bg-white border-slate-200 text-navy-800 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={selected}
                              onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                              className="accent-tealbrand-600"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={answers[q.id] || ""}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      placeholder="Type your answer here..."
                      className="input-clean"
                    />
                  )}
                </div>
              ))}
            </section>
          )}

          {/* 4. Important Missing Items Checklist */}
          {(brief.missing || []).length > 0 && (
            <section className="surface-card p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-navy-900">
                4. Important Items We Recommend Including
              </h2>
              <p className="text-xs text-slate-500">
                Tell us which ones you&apos;d like included in your project.
              </p>
              <div className="space-y-2.5">
                {brief.missing.map((item) => {
                  const choice = missingChoices[item.id] || "";
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-slate-50/75 border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-navy-900">{item.title}</span>
                          <span className="text-[10px] font-semibold bg-coralbrand-50 text-coralbrand-700 px-2 py-0.5 rounded-full">
                            {item.importance}% important
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{item.reason}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {[
                          { v: "include", label: "Include" },
                          { v: "later", label: "Later" },
                          { v: "skip", label: "Skip" },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() =>
                              setMissingChoices((p) => ({ ...p, [item.id]: opt.v }))
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                              choice === opt.v
                                ? opt.v === "include"
                                  ? "bg-tealbrand-600 text-white border-tealbrand-600"
                                  : "bg-navy-900 text-white border-navy-900"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. Optional Upgrades (Live ₹ total!) */}
          {(brief.optional || []).length > 0 && (
            <section className="surface-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigobrand-600" />
                <h2 className="font-display text-lg font-bold text-navy-900">
                  5. Optional Upgrades (Pick Only What You Want)
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Completely optional — choosing &ldquo;Yes&rdquo; updates your live estimate below.
              </p>
              <div className="space-y-2.5">
                {brief.optional.map((opt) => {
                  const choice = optionalChoices[opt.id] || "later";
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                        choice === "yes"
                          ? "bg-indigobrand-50/70 border-indigobrand-600"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-navy-900">{opt.title}</span>
                            <span className="font-mono text-xs font-bold text-indigobrand-700 bg-indigobrand-50 px-2 py-0.5 rounded-full">
                              +{formatINR(opt.extra_amount)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{opt.benefit}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {["yes", "later", "no"].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                setOptionalChoices((p) => ({ ...p, [opt.id]: val }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition ${
                                choice === val
                                  ? val === "yes"
                                    ? "bg-indigobrand-600 text-white border-indigobrand-600"
                                    : "bg-navy-900 text-white border-navy-900"
                                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {val}
                            </button>
                          ))}
                        </div>
                      </div>
                      <FeatureHelp
                        shareToken={shareToken}
                        feature={opt}
                        questionsLeft={brief.feature_questions_left ?? 0}
                        onQuestionsLeft={(n) => setBrief((b) => ({ ...b, feature_questions_left: n }))}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. Name, Comments & Sign-Off */}
          <section className="surface-card p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-navy-900">
              6. Your Details, Suggestions &amp; Brand Assets
            </h2>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Your name or business name"
              className="input-clean"
            />
            <textarea
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Share any suggestions, preferences or additional requirements"
              className="input-clean"
            />
            <ImageUpload files={files} onChange={setFiles} />
            <label className="flex items-start gap-2.5 rounded-xl bg-tealbrand-50/70 border border-tealbrand-100 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={approvedScope}
                onChange={(e) => setApprovedScope(e.target.checked)}
                className="mt-0.5 rounded accent-tealbrand-600"
              />
              <span className="text-xs text-navy-800 leading-relaxed">
                <strong>I approve this brief to start planning/building.</strong> I understand that
                any new features asked later will be quoted separately as a change request.
              </span>
            </label>
          </section>

          <ClientRevisions shareToken={shareToken} />

          <ClientPayment
            shareToken={shareToken}
            optionalTotal={selectedOptionalTotal}
            onRush={setRushPercent}
          />

          {error && (
            <div className="rounded-xl bg-coralbrand-50 border border-coralbrand-100 px-4 py-3 text-xs font-medium text-coralbrand-700">
              {error}
            </div>
          )}

          {/* Sticky Live Estimate & Submit Bar */}
          <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-float">
            <div className="max-w-3xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500">
                  Live Estimate (Base {formatINR(brief.base_amount)}
                  {selectedOptionalTotal > 0 ? ` + ${formatINR(selectedOptionalTotal)} add-ons` : ""}
                  {rushPercent > 0 ? ` + ${rushPercent}% rush charge` : ""})
                </div>
                <div className="font-mono text-xl font-extrabold text-navy-900">
                  {formatINR(liveTotal)}
                </div>
              </div>
              <button
                id="btn-client-submit"
                type="submit"
                disabled={submitting}
                className="btn-accent px-6 py-3"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Send My Choices
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}

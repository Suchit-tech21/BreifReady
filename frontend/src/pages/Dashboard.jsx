import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Sparkles,
  LogOut,
  Share2,
  FileDown,
  Save,
  Trash2,
  AlertTriangle,
  Flame,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  Menu,
  X,
  ClipboardCheck,
  Inbox,
  FileText,
} from "lucide-react";
import { api, formatINR } from "../lib/api";
import { DOMAIN_OPTIONS, SAMPLE_REQUESTS } from "../lib/samples";
import { exportBriefToPDF } from "../lib/pdfExport";
import { briefToText, getDeliverables } from "../lib/brief";
import { dueLabel, isUrgent, sortByDeadline } from "../lib/deadline";
import BriefOutput from "../components/BriefOutput";
import SourceTextPanel from "../components/SourceTextPanel";
import BriefSection from "../components/BriefSection";
import QuestionsPanel from "../components/QuestionsPanel";
import ReferencesPanel from "../components/ReferencesPanel";
import PromptRefineBar from "../components/PromptRefineBar";
import { PaymentPanel } from "../components/Payments";
import InvoicePanel from "../components/InvoicePanel";
import PricingSummary from "../components/PricingSummary";
import ShareModal from "../components/ShareModal";
import ClientQuestions from "../components/ClientQuestions";
import ChangeGuardTab from "../components/ChangeGuardTab";
import GlossaryDrawer from "../components/GlossaryDrawer";

export default function Dashboard({ user, aiMode, onLogout }) {
  const [briefs, setBriefs] = useState([]);
  const [activeBrief, setActiveBrief] = useState(null);
  const [mode, setMode] = useState("new"); // "new" | "view"
  const [activeTab, setActiveTab] = useState("scope"); // "scope" | "questions" | "response" | "changes"
  const [loadingList, setLoadingList] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // New Analysis form
  const [rawText, setRawText] = useState("");
  const [clientName, setClientName] = useState("");
  const [domain, setDomain] = useState("auto");
  const [analyzing, setAnalyzing] = useState(false);

  // Editing state
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refining, setRefining] = useState(false);
  const [lastChanges, setLastChanges] = useState([]);
  const [lastRefineEngine, setLastRefineEngine] = useState("");
  const [activeHighlight, setActiveHighlight] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const [refCatalog, setRefCatalog] = useState(null);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const [deadlines, setDeadlines] = useState({});
  const [sortMode, setSortMode] = useState("deadline");

  const loadDeadlines = useCallback(() => {
    api.listDeadlines().then(setDeadlines).catch((err) => setError(err.message));
  }, []);
  useEffect(() => {
    loadDeadlines();
  }, [loadDeadlines]);

  async function saveDeadline(id, due, done = false) {
    try {
      await api.setDeadline(id, { due, done });
      loadDeadlines();
    } catch (err) {
      setError(err.message);
    }
  }

  const urgent = sortByDeadline(briefs, deadlines).filter((b) => isUrgent(deadlines[b.id]));

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  const loadBriefs = useCallback(async (selectFirst = true) => {
    setLoadingList(true);
    try {
      const [listRes, refsRes] = await Promise.all([api.listBriefs(), api.listReferences()]);
      const list = listRes.briefs || [];
      setBriefs(list);
      setRefCatalog(refsRes.references || {});
      if (selectFirst && list.length > 0) {
        setActiveBrief(list[0]);
        setMode("view");
      } else if (list.length === 0) {
        setMode("new");
      }
    } catch (err) {
      if (err.status === 401) {
        onLogout();
      } else {
        setError(err.message);
      }
    } finally {
      setLoadingList(false);
    }
  }, [onLogout]);

  useEffect(() => {
    loadBriefs(true);
  }, [loadBriefs]);

  function replaceBriefInList(updated) {
    setActiveBrief(updated);
    setBriefs((prev) => {
      const exists = prev.some((b) => b.id === updated.id);
      if (exists) return prev.map((b) => (b.id === updated.id ? updated : b));
      return [updated, ...prev];
    });
  }

  function patchLocalBrief(patch) {
    setActiveBrief((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    if (!rawText.trim()) return;
    setError("");
    setAnalyzing(true);
    try {
      const res = await api.analyzeBrief({
        raw_text: rawText.trim(),
        domain,
        client_name: clientName.trim(),
      });
      replaceBriefInList(res.brief);
      setMode("view");
      setActiveTab("scope");
      setDirty(false);
      setLastChanges([]);
      setActiveHighlight(null);
      setSidebarOpen(false);
      notify("Brief analyzed & quote-verified!");
      if (res.warning) setError(res.warning);
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSaveBrief() {
    if (!activeBrief) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.updateBrief(activeBrief.id, {
        title: activeBrief.title,
        client_name: activeBrief.client_name,
        domain: activeBrief.domain,
        summary: activeBrief.summary,
        client_note: activeBrief.client_note,
        confirmed: activeBrief.confirmed,
        unclear: activeBrief.unclear,
        missing: activeBrief.missing,
        optional: activeBrief.optional,
        questions: activeBrief.questions,
        suggested_references: activeBrief.suggested_references,
        selected_reference_ids: activeBrief.selected_reference_ids,
        base_amount: activeBrief.base_amount,
      });
      replaceBriefInList(res.brief);
      setDirty(false);
      notify("All changes saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDomainChange(newDomain) {
    if (!activeBrief || !refCatalog?.[newDomain]) return;
    const refs = refCatalog[newDomain];
    patchLocalBrief({
      domain: newDomain,
      suggested_references: refs,
      selected_reference_ids: refs.slice(0, 2).map((r) => r.id),
    });
  }

  async function handleRefine(instruction) {
    if (!activeBrief) return false;
    // Save pending manual edits first so prompt builds on latest state
    if (dirty) {
      await handleSaveBrief();
    }
    setRefining(true);
    setError("");
    try {
      const res = await api.refineBrief(activeBrief.id, instruction);
      replaceBriefInList(res.brief);
      setLastChanges(res.changes || []);
      setLastRefineEngine(res.engine || "");
      setDirty(false);
      notify("Brief updated by prompt!");
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setRefining(false);
    }
  }

  async function handleUndo() {
    if (!activeBrief) return;
    setRefining(true);
    try {
      const res = await api.undoBrief(activeBrief.id);
      replaceBriefInList(res.brief);
      setLastChanges([]);
      setDirty(false);
      notify("Reverted last prompt edit.");
    } catch (err) {
      setError(err.message);
    } finally {
      setRefining(false);
    }
  }

  async function handleDeleteBrief(briefId) {
    if (!window.confirm("Delete this project brief and cancel its shared client link?")) return;
    try {
      await api.deleteBrief(briefId);
      const next = briefs.filter((b) => b.id !== briefId);
      setBriefs(next);
      if (activeBrief?.id === briefId) {
        if (next.length > 0) {
          setActiveBrief(next[0]);
          setMode("view");
        } else {
          setActiveBrief(null);
          setMode("new");
        }
      }
      notify("Brief deleted & share link canceled.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleShare(payload) {
    if (!activeBrief) return;
    try {
      const res = await api.toggleShare(activeBrief.id, payload);
      replaceBriefInList(res.brief);
      notify(payload.regenerate ? "New client link generated." : "Share link updated.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateChange(payload) {
    if (!activeBrief) return;
    const res = await api.createChange(activeBrief.id, payload);
    replaceBriefInList(res.brief);
    notify("Change request logged.");
  }

  async function handleUpdateChange(crId, payload) {
    if (!activeBrief) return;
    const res = await api.updateChange(activeBrief.id, crId, payload);
    replaceBriefInList(res.brief);
    notify("Change request updated.");
  }

  async function handleDeleteChange(crId) {
    if (!activeBrief) return;
    const res = await api.deleteChange(activeBrief.id, crId);
    replaceBriefInList(res.brief);
    notify("Change request removed.");
  }

  const score = activeBrief?.readiness_score || 0;
  const scoreColor =
    score >= 80
      ? "bg-tealbrand-600"
      : score >= 50
      ? "bg-amberbrand-600"
      : "bg-coralbrand-600";

  return (
    <div className="min-h-screen flex bg-[#F6F7FA] text-navy-900">
      {/* Sidebar Overlay for Mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar: Brand + Brief History */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-72 bg-white border-r border-slate-200 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-navy-900 text-white flex items-center justify-center font-display font-extrabold text-sm">
              B
            </div>
            <div>
              <div className="font-display font-bold text-base leading-none text-navy-900">
                BriefReady
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {aiMode === "gemini-live" ? "Gemini AI Live" : "Rule Engine Active"}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg:hidden p-1.5 text-slate-500"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3">
          <button
            id="btn-new-brief"
            type="button"
            onClick={() => {
              setMode("new");
              setSidebarOpen(false);
              setActiveHighlight(null);
            }}
            className="btn-accent w-full py-2.5 text-xs"
          >
            <Plus className="w-4 h-4" />
            Analyze New Client Text
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5">
          <div className="px-2 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Your Briefs ({briefs.length})
          </div>
          <select
            aria-label="Sort projects"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value)}
            className="input-clean text-xs"
          >
            <option value="deadline">Sort: nearest deadline</option>
            <option value="recent">Sort: recently updated</option>
          </select>

          {loadingList ? (
            <div className="p-4 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading briefs...
            </div>
          ) : briefs.length === 0 ? (
            <div className="p-3 text-xs text-slate-500">
              No briefs yet. Paste a client request to create your first one!
            </div>
          ) : (
            (sortMode === "deadline" ? sortByDeadline(briefs, deadlines) : briefs).map((b) => {
              const selected = mode === "view" && activeBrief?.id === b.id;
              return (
                <div
                  key={b.id}
                  onClick={() => {
                    setActiveBrief(b);
                    setMode("view");
                    setActiveTab("scope");
                    setDirty(false);
                    setLastChanges([]);
                    setActiveHighlight(null);
                    setSidebarOpen(false);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setActiveBrief(b);
                      setMode("view");
                    }
                  }}
                  className={`group mb-2 rounded-xl p-3 cursor-pointer transition border-2 shadow-sm ${
                    selected
                      ? "bg-tealbrand-50 border-tealbrand-600"
                      : "bg-white border-slate-200 hover:border-slate-400"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-navy-900 line-clamp-2">
                      {b.title}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteBrief(b.id);
                      }}
                      title="Delete brief"
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-coralbrand-600 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        b.status === "Approved"
                          ? "bg-tealbrand-50 text-tealbrand-700"
                          : b.status === "Client Responded"
                          ? "bg-indigobrand-50 text-indigobrand-700"
                          : b.status === "Shared"
                          ? "bg-amberbrand-50 text-amberbrand-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {b.status}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {b.readiness_score}% ready
                    </span>
                  </div>
                  {deadlines[b.id] && (
                    <div className={`text-[10px] font-semibold mt-1 ${isUrgent(deadlines[b.id]) ? "text-coralbrand-600" : "text-slate-500"}`}>
                      {deadlines[b.id].due} · {dueLabel(deadlines[b.id])}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* User Profile Footer */}
        <div className="p-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-navy-900 truncate">
              {user?.name}
            </div>
            <div className="text-[10px] text-slate-500 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-500 hover:text-coralbrand-600 hover:bg-coralbrand-50 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Mobile Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-1.5 rounded-lg text-navy-900 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-base text-navy-900">BriefReady</span>
          <button
            type="button"
            onClick={() => setMode("new")}
            className="btn-accent py-1.5 px-3 text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-7 py-6 space-y-5">
          {urgent.length > 0 && (
            <div role="alert" className="rounded-xl border border-coralbrand-600 bg-white p-3 text-sm">
              <p className="font-bold text-coralbrand-700">Deadline alert</p>
              {urgent.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="block underline text-left"
                  onClick={() => {
                    setActiveBrief(b);
                    setMode("view");
                    setActiveTab("scope");
                    setDirty(false);
                    setLastChanges([]);
                    setActiveHighlight(null);
                  }}
                >
                  {b.title}: {dueLabel(deadlines[b.id])} ({deadlines[b.id].due})
                </button>
              ))}
            </div>
          )}
          {mode === "view" && activeBrief && (
            <div className="surface-card p-3 flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold text-navy-900">
                Project deadline{" "}
                <input
                  type="date"
                  className="input-clean"
                  value={deadlines[activeBrief.id]?.due || ""}
                  onChange={(e) => saveDeadline(activeBrief.id, e.target.value)}
                />
              </label>
              {deadlines[activeBrief.id] && (
                <>
                  <span>{dueLabel(deadlines[activeBrief.id])}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={deadlines[activeBrief.id].done}
                      onChange={(e) => saveDeadline(activeBrief.id, deadlines[activeBrief.id].due, e.target.checked)}
                    />{" "}
                    Delivered
                  </label>
                </>
              )}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-coralbrand-50 border border-coralbrand-100 px-4 py-3 text-xs font-medium text-coralbrand-700 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError("")}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* -------------------- NEW BRIEF ANALYZER SCREEN -------------------- */}
          {mode === "new" && (
            <div className="max-w-3xl mx-auto space-y-5 pt-2 animate-soft-fade">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-extrabold text-navy-900 tracking-tight">
                  Analyze a Client Request
                </h1>
                <p className="text-sm text-slate-600">
                  Paste whatever message the client sent on WhatsApp or email. BriefReady extracts
                  verified requirements, spots missing gaps, suggests editable upgrades, and drafts
                  simple client questions.
                </p>
              </div>

              {/* 1-Click Sample Presets */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Try a 1-click sample message
                </div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {SAMPLE_REQUESTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setRawText(s.text);
                        setClientName(s.clientName);
                        setDomain(s.domain);
                      }}
                      className="text-left rounded-xl bg-white border border-slate-200 hover:border-tealbrand-600 p-3 transition shadow-soft"
                    >
                      <div className="text-xs font-bold text-navy-900">{s.label}</div>
                      <div className="text-[10px] font-medium text-tealbrand-700 mt-0.5">
                        {s.badge}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAnalyze} className="surface-card p-5 sm:p-6 space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Client / Business Name
                    </label>
                    <input
                      id="input-client-name"
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g., Spice & Basil Restaurant"
                      className="input-clean"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Business Type
                    </label>
                    <select
                      id="select-domain"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className="input-clean"
                    >
                      {DOMAIN_OPTIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Client&apos;s Raw Message
                  </label>
                  <textarea
                    id="input-raw-text"
                    rows={6}
                    required
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Paste the client's WhatsApp message, email, or rough notes here..."
                    className="input-clean leading-relaxed"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Privacy protection: phone numbers and emails are automatically masked before AI
                    analysis.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    id="btn-analyze-brief"
                    type="submit"
                    disabled={analyzing || rawText.trim().length < 10}
                    className="btn-accent px-6 py-3"
                  >
                    {analyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    {analyzing ? "Analyzing & verifying quotes..." : "Analyze Client Request"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* -------------------- ACTIVE BRIEF WORKSPACE -------------------- */}
          {mode === "view" && activeBrief && (
            <div className="space-y-5 animate-soft-fade">
              {/* Top Action Header */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <input
                    type="text"
                    value={activeBrief.title || ""}
                    onChange={(e) => patchLocalBrief({ title: e.target.value })}
                    className="font-display text-2xl font-extrabold text-navy-900 bg-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-600/20 rounded-xl px-2 py-0.5 -ml-2 w-full"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="badge-pill bg-slate-200/70 text-navy-800">
                      {activeBrief.status}
                    </span>
                    <span className="badge-pill bg-white border border-slate-200 text-slate-600 font-mono">
                      {activeBrief.analysis_engine === "gemini-live"
                        ? "AI: Gemini Live"
                        : "Engine: Rule Fallback"}
                    </span>
                    {dirty && (
                      <span className="text-amberbrand-700 font-semibold">• Unsaved changes</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    id="btn-save-brief"
                    type="button"
                    onClick={handleSaveBrief}
                    disabled={saving || !dirty}
                    className={dirty ? "btn-primary" : "btn-secondary"}
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {dirty ? "Save Changes" : "Saved"}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBriefToPDF(activeBrief)}
                    className="btn-secondary"
                  >
                    <FileDown className="w-4 h-4" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(briefToText(activeBrief));
                        notify("Brief copied!");
                      } catch {
                        setError("Could not copy. Please allow clipboard access.");
                      }
                    }}
                    className="btn-secondary"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    Copy Brief
                  </button>
                  <button
                    id="btn-open-share"
                    type="button"
                    onClick={() => {
                      if (dirty) handleSaveBrief();
                      setShowShare(true);
                    }}
                    className="btn-accent"
                  >
                    <Share2 className="w-4 h-4" />
                    Send to Client
                  </button>
                </div>
              </div>

              {/* Readiness Score + Alerts Strip */}
              <div className="grid md:grid-cols-12 gap-3">
                <div className="md:col-span-5 surface-card p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-navy-900">Brief Readiness Score</span>
                    <span className="font-mono font-bold text-navy-900">{score}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${scoreColor}`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {score >= 80
                      ? "Clear and ready to start building!"
                      : "Send the client form to clarify open gaps and raise readiness."}
                  </p>
                </div>

                {activeBrief.urgency_alert || activeBrief.conflict_alert ? (
                  <div className="md:col-span-7 grid sm:grid-cols-2 gap-3">
                    {activeBrief.urgency_alert && (
                      <div className="rounded-2xl bg-coralbrand-50 border border-coralbrand-100 p-3.5 flex items-start gap-2.5">
                        <Flame className="w-4 h-4 text-coralbrand-600 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <div className="font-bold text-coralbrand-700">
                            {activeBrief.urgency_alert.title}
                          </div>
                          <p className="text-slate-700 mt-0.5 leading-snug">
                            {activeBrief.urgency_alert.message}
                          </p>
                        </div>
                      </div>
                    )}
                    {activeBrief.conflict_alert && (
                      <div className="rounded-2xl bg-amberbrand-50 border border-amberbrand-100 p-3.5 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amberbrand-600 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <div className="font-bold text-amberbrand-700">
                            {activeBrief.conflict_alert.title}
                          </div>
                          <p className="text-slate-700 mt-0.5 leading-snug">
                            {activeBrief.conflict_alert.message}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="md:col-span-7 rounded-2xl bg-tealbrand-50 border border-tealbrand-100 p-4 flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-tealbrand-600 shrink-0" />
                    <div className="text-xs text-tealbrand-700 leading-relaxed">
                      <strong>No rush or scope conflicts detected.</strong>{" "}
                      {activeBrief.summary}
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation cards */}
              <nav className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  { id: "scope", label: "Scope & price", hint: "Check what you will build", icon: FileText },
                  { id: "questions", label: "Questions", hint: "Ask the client what is unclear", icon: ClipboardCheck,
                    count: (activeBrief.questions || []).length, key: true },
                  { id: "response", label: "Client replies", hint: "See answers and approval", icon: Inbox,
                    count: (activeBrief.client_response ? 1 : 0) + (activeBrief.feature_questions?.length || 0), key: true },
                  { id: "changes", label: "Change Guard", hint: "Log and price extra requests", icon: ShieldAlert,
                    count: (activeBrief.change_requests || []).length, key: true },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`tab-${tab.id}`}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => setActiveTab(tab.id)}
                      className={`text-left rounded-xl border px-3 py-2.5 transition ${
                        active
                          ? "bg-navy-900 border-navy-900 text-white"
                          : tab.key
                          ? "bg-tealbrand-50 border-tealbrand-600 text-navy-900 hover:bg-white"
                          : "bg-white border-slate-200 text-navy-900 hover:border-slate-400"
                      }`}
                    >
                      <span className="flex items-center justify-between">
                        <Icon className="w-4 h-4" />
                        {tab.count !== undefined && <span className="text-base font-bold">{tab.count}</span>}
                      </span>
                      <span className="block mt-1 text-sm font-semibold">{tab.label}</span>
                      <span className={`block text-xs ${active ? "text-slate-200" : "text-slate-600"}`}>{tab.hint}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Prompt-to-Edit Bar (available on Scope & Questions tabs) */}
              {(activeTab === "scope" || activeTab === "questions") && (
                <PromptRefineBar
                  onRefine={handleRefine}
                  onUndo={handleUndo}
                  canUndo={activeBrief.can_undo}
                  loading={refining}
                  lastChanges={lastChanges}
                  lastEngine={lastRefineEngine}
                />
              )}

              {/* ---------------- TAB 1: SCOPE & PRICING ---------------- */}
              {activeTab === "scope" && (
                <>
                {/* Stays on screen: jump to any part of the brief */}
                <nav aria-label="Brief sections" className="sticky top-14 lg:top-0 z-10 bg-[#F6F7FA]/95 backdrop-blur py-3">
                  <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  {[["message", "Message"], ["confirmed", "Confirmed"], ["unclear", "Unclear"], ["missing", "Missing"], ["optional", "Optional"], ["price", "Price"]].map(([id, label]) => (
                    <button key={id} type="button" className="flex-1 shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy-900 active:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tealbrand-600"
                      onClick={() => document.getElementById(`part-${id}`)?.scrollIntoView({
                        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                      })}>
                      {label}
                    </button>
                  ))}
                  </div>
                </nav>

                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-8 space-y-5 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:pr-2">
                    <div id="part-message" className="scroll-mt-32 lg:scroll-mt-20"><SourceTextPanel
                      rawText={activeBrief.raw_text}
                      maskedItems={activeBrief.masked_items}
                      activeHighlight={activeHighlight}
                      onClearHighlight={() => setActiveHighlight(null)}
                    /></div>

                    <div id="part-confirmed" className="scroll-mt-32 lg:scroll-mt-20"><BriefSection
                      kind="confirmed"
                      items={activeBrief.confirmed}
                      onChange={(confirmed) => patchLocalBrief({ confirmed })}
                      onHighlightQuote={(quote, tone) =>
                        setActiveHighlight({ quote, tone })
                      }
                    /></div>
                    <div id="part-unclear" className="scroll-mt-32 lg:scroll-mt-20"><BriefSection
                      kind="unclear"
                      items={activeBrief.unclear}
                      onChange={(unclear) => patchLocalBrief({ unclear })}
                      onHighlightQuote={(quote, tone) =>
                        setActiveHighlight({ quote, tone })
                      }
                    /></div>
                    <div id="part-missing" className="scroll-mt-32 lg:scroll-mt-20"><BriefSection
                      kind="missing"
                      items={activeBrief.missing}
                      onChange={(missing) => patchLocalBrief({ missing })}
                    /></div>
                    <div className="surface-card p-4 space-y-2">
                      <h3 className="text-sm font-bold text-navy-900">Deliverables Checklist</h3>
                      {getDeliverables(activeBrief).map((item) => (
                        <label key={item.id} className="flex items-start gap-2 text-xs text-slate-700">
                          <input type="checkbox" className="mt-0.5" />
                          <span>
                            <strong>{item.title}</strong>
                            {item.description ? `: ${item.description}` : ""}
                          </span>
                        </label>
                      ))}
                    </div>
                    <div id="part-optional" className="scroll-mt-32 lg:scroll-mt-20"><BriefSection
                      kind="optional"
                      items={activeBrief.optional}
                      featureInfo={activeBrief.feature_info}
                      loadAbout={(item) =>
                        api.ownFeatureAbout(activeBrief.id, {
                          feature_id: item.id,
                          title: item.title,
                          benefit: item.benefit,
                          extra_amount: item.extra_amount,
                        })
                      }
                      loadVideo={(item) =>
                        api.ownFeatureVideo(activeBrief.id, { title: item.title, video_url: item.video_url })
                      }
                      onChange={(optional) => patchLocalBrief({ optional })}
                    /></div>
                    <BriefOutput brief={activeBrief} onSend={() => { if (dirty) handleSaveBrief(); setShowShare(true); }} />
                  </div>

                  <aside id="part-price" className="scroll-mt-32 lg:scroll-mt-20 lg:col-span-4 space-y-5 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:pr-2">
                    <PaymentPanel briefId={activeBrief.id} refresh={activeBrief.updated_at} />
                    <PricingSummary
                      brief={activeBrief}
                      onBaseAmountChange={(base_amount) =>
                        patchLocalBrief({ base_amount })
                      }
                    />
                    <GlossaryDrawer glossary={activeBrief.glossary} />
                    <div className="surface-card p-4 space-y-2">
                      <label className="text-xs font-bold text-navy-900">
                        Note for Client (appears on PDF)
                      </label>
                      <textarea
                        rows={3}
                        value={activeBrief.client_note || ""}
                        onChange={(e) => patchLocalBrief({ client_note: e.target.value })}
                        placeholder="e.g., 50% advance to start, remaining on launch."
                        className="input-clean text-xs"
                      />
                    </div>
                  </aside>
                </div>
                </>
              )}

              {/* ---------------- TAB 2: QUESTIONS & REFERENCE WEBSITES ---------------- */}
              {activeTab === "questions" && (
                <div className="space-y-5">
                  <QuestionsPanel
                    questions={activeBrief.questions}
                    onChange={(questions) => patchLocalBrief({ questions })}
                  />
                  <ReferencesPanel
                    domain={activeBrief.domain}
                    suggested={activeBrief.suggested_references}
                    selectedIds={activeBrief.selected_reference_ids}
                    onSelectChange={(selected_reference_ids) =>
                      patchLocalBrief({ selected_reference_ids })
                    }
                    onDomainChange={handleDomainChange}
                  />
                </div>
              )}

              {/* ---------------- TAB 3: CLIENT RESPONSE ---------------- */}
              {activeTab === "response" && (
                <div className="surface-card p-6 space-y-5">
                  <ClientQuestions questions={activeBrief.feature_questions} />
                  {!activeBrief.client_response ? (
                    <div className="text-center py-8 space-y-3">
                      <Inbox className="w-9 h-9 text-slate-300 mx-auto" />
                      <h3 className="font-display text-lg font-bold text-navy-900">
                        Waiting for Client Reply
                      </h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Send the interactive checkbox form link to your client. As soon as they
                        submit their answers &amp; upgrade ticks, everything appears right here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowShare(true)}
                        className="btn-accent"
                      >
                        <Share2 className="w-4 h-4" />
                        Open Share Options
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div>
                          <h3 className="font-display text-lg font-bold text-navy-900">
                            Response from {activeBrief.client_response.client_name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            Submitted on{" "}
                            {new Date(activeBrief.client_response.submitted_at).toLocaleString(
                              "en-IN"
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          disabled={activeBrief.client_response.reopened}
                          onClick={async () => {
                            try {
                              const res = await api.reopenClientForm(activeBrief.id);
                              replaceBriefInList(res.brief);
                              notify("Client can edit and send once more.");
                            } catch (err) {
                              setError(err.message);
                            }
                          }}
                        >
                          {activeBrief.client_response.reopened
                            ? "Reopened for client"
                            : "Allow client to edit again"}
                        </button>
                        <span
                          className={`badge-pill ${
                            activeBrief.client_response.approved_scope
                              ? "bg-tealbrand-600 text-white"
                              : "bg-indigobrand-50 text-indigobrand-700"
                          }`}
                        >
                          {activeBrief.client_response.approved_scope
                            ? "Scope Approved"
                            : "Needs Review"}
                        </span>
                      </div>

                      {activeBrief.client_response.files?.length > 0 && (
                        <div className="flex flex-wrap gap-3">
                          {activeBrief.client_response.files.map((f, i) => (
                            <a key={i} href={f.data} download={f.name} className="text-center text-xs underline">
                              <img src={f.data} alt={f.name} className="h-24 w-24 object-contain rounded-lg border border-slate-200" />
                              Download
                            </a>
                          ))}
                        </div>
                      )}

                      {/* Answers */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Question Answers
                        </h4>
                        {(activeBrief.questions || []).map((q) => (
                          <div
                            key={q.id}
                            className="rounded-xl bg-slate-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                          >
                            <span className="text-slate-700 font-medium">{q.question}</span>
                            <span className="font-semibold text-tealbrand-700 bg-tealbrand-50 px-2.5 py-1 rounded-lg w-fit">
                              {activeBrief.client_response.answers?.[q.id] || "No reply"}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Optional choices */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Optional Upgrades Selected
                        </h4>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {(activeBrief.optional || []).map((o) => {
                            const c =
                              activeBrief.client_response.optional_choices?.[o.id] || "later";
                            return (
                              <div
                                key={o.id}
                                className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs"
                              >
                                <span className="font-medium text-navy-900">{o.title}</span>
                                <span
                                  className={`font-mono font-semibold uppercase px-2 py-0.5 rounded-full text-[10px] ${
                                    c === "yes"
                                      ? "bg-tealbrand-50 text-tealbrand-700"
                                      : c === "no"
                                      ? "bg-slate-100 text-slate-500"
                                      : "bg-amberbrand-50 text-amberbrand-700"
                                  }`}
                                >
                                  {c} {c === "yes" ? `(+${formatINR(o.extra_amount)})` : ""}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {activeBrief.client_response.comments && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1">
                          <div className="font-bold text-navy-900">Client Comments</div>
                          <p className="text-slate-700">{activeBrief.client_response.comments}</p>
                        </div>
                      )}

                      {/* Invoice: only after the client approves */}
                      {activeBrief.client_response.approved_scope && !activeBrief.client_response.reopened ? (
                        <InvoicePanel key={activeBrief.id} brief={activeBrief} />
                      ) : (
                        <p className="text-xs text-slate-500">
                          Invoice is available after the client approves.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ---------------- TAB 4: CHANGE-REQUEST GUARD ---------------- */}
              {activeTab === "changes" && (
                <ChangeGuardTab
                  brief={activeBrief}
                  onCreateChange={handleCreateChange}
                  onUpdateChange={handleUpdateChange}
                  onDeleteChange={handleDeleteChange}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Share Modal (Format 1 PDF + Format 2 Client Interactive Form) */}
      {showShare && activeBrief && (
        <ShareModal
          brief={activeBrief}
          onClose={() => setShowShare(false)}
          onToggleShare={handleToggleShare}
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-navy-900 text-white px-4 py-2.5 text-xs font-semibold shadow-float flex items-center gap-2 animate-soft-fade">
          <CheckCircle2 className="w-4 h-4 text-tealbrand-100" />
          {toast}
        </div>
      )}
    </div>
  );
}
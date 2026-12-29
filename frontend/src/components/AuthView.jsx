import React, { useState } from "react";
import {
  CheckCircle2,
  HelpCircle,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  FileText,
  ListChecks,
  Loader2,
} from "lucide-react";
import { api } from "../lib/api";

export default function AuthView({ onAuthenticated, aiMode }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Freelancer");
  const [team, setTeam] = useState(location.hash === "#team");
  const [error, setError] = useState("");

  function pick(isTeam) {
    setTeam(isTeam);
    history.replaceState(null, "", isTeam ? "#team" : location.pathname);
  }
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res =
        mode === "register"
          ? await api.register({ name, email, password, role })
          : await api.login({ email, password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError("");
    setDemoLoading(true);
    try {
      const res = await api.demoLogin();
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7FA] flex flex-col">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-navy-900 text-white flex items-center justify-center font-display font-extrabold text-base shadow-soft">
            B
          </div>
          <div>
            <span className="font-display font-bold text-lg text-navy-900 tracking-tight">
              BriefReady
            </span>
            <span className="ml-2 text-[11px] font-medium text-slate-500 border border-slate-200 bg-white px-2 py-0.5 rounded-full">
              Round 2 Prototype
            </span>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-tealbrand-600" />
          <span>
            Engine:{" "}
            <strong className="text-navy-900">
              {aiMode === "gemini-live" ? "Gemini AI Live" : "Rule Engine Fallback"}
            </strong>
          </span>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 pb-12 pt-4 grid lg:grid-cols-12 gap-10 items-center">
        {/* Left: Value Proposition + Live Mini Preview */}
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-4">
            <h1 className="font-display text-4xl sm:text-[46px] leading-[1.12] font-extrabold text-navy-900 tracking-tight">
              Turn a vague client request into a clear, agreed brief.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Paste a messy message. BriefReady verifies confirmed requirements against the
              client&apos;s exact words, spots missing features, drafts plain-language questions, and
              creates a PDF or interactive checkbox form in under 2 minutes.
            </p>
          </div>

          {/* Crisp Visual Preview Card */}
          <div className="surface-card p-5 max-w-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex-1">
                &ldquo;Build a <span className="bg-amber-100 text-amber-800 px-1 rounded">modern</span>{" "}
                website for{" "}
                <span className="bg-emerald-100 text-emerald-800 px-1 rounded">dishes</span>,{" "}
                <span className="bg-emerald-100 text-emerald-800 px-1 rounded">orders</span> &amp;{" "}
                <span className="bg-amber-100 text-amber-800 px-1 rounded">payment</span>{" "}
                <span className="bg-red-100 text-red-800 px-1 rounded">urgently</span>.&rdquo;
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-tealbrand-50 px-3 py-2.5 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-tealbrand-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-tealbrand-700">Confirmed</div>
                  <div className="text-slate-600 mt-0.5">Dishes &amp; orders</div>
                </div>
              </div>
              <div className="rounded-xl bg-amberbrand-50 px-3 py-2.5 flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-amberbrand-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-amberbrand-700">Unclear</div>
                  <div className="text-slate-600 mt-0.5">Online or cash pay?</div>
                </div>
              </div>
              <div className="rounded-xl bg-coralbrand-50 px-3 py-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-coralbrand-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-coralbrand-700">Missing (88%)</div>
                  <div className="text-slate-600 mt-0.5">Launch date, menu</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-navy-700" />
                Client-ready PDF
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-navy-700" />
                Zero-login Checkbox Form
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigobrand-600" />
                Prompt + Manual Edits
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Team <strong className="text-slate-700">Ukdiche Modak</strong> • HackTheFuture Hackathon • Confirm before you build.
          </p>
        </section>

        {/* Right: Auth Card (Register / Login / Instant Demo) */}
        <section className="lg:col-span-5">
          <div className="surface-card p-6 sm:p-7 space-y-5 shadow-card">
            {/* Instant Judge Demo CTA */}
            <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-100 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-tealbrand-700 uppercase tracking-wide">
                  Reviewing as a judge?
                </span>
                <span className="text-[11px] font-medium text-tealbrand-700 bg-white px-2 py-0.5 rounded-full">
                  No signup
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Explore pre-loaded <strong>Vague Restaurant</strong> &amp;{" "}
                <strong>Clear Clinic</strong> briefs immediately.
              </p>
              <button
                id="btn-instant-demo"
                type="button"
                onClick={handleDemo}
                disabled={demoLoading}
                className="btn-accent w-full"
              >
                {demoLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Open Instant Demo Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-slate-200" />
              <span className="bg-white px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider absolute">
                or use your account
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Login type">
              {[false, true].map((t) => (
                <button key={String(t)} type="button" aria-pressed={team === t} onClick={() => pick(t)}
                  className={`py-2 text-sm font-semibold rounded-lg border ${team === t ? "bg-navy-900 text-white border-navy-900" : "text-slate-600 border-slate-200"}`}>
                  {t ? "Team login" : "Freelancer login"}
                </button>
              ))}
            </div>

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
              <button
                id="tab-login"
                type="button"
                onClick={() => { setMode("login"); setError(""); }}
                className={`py-2 text-sm font-semibold rounded-lg transition ${
                  mode === "login"
                    ? "bg-white text-navy-900 shadow-soft"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                Sign in
              </button>
              <button
                id="tab-register"
                type="button"
                onClick={() => { setMode("register"); setError(""); }}
                className={`py-2 text-sm font-semibold rounded-lg transition ${
                  mode === "register"
                    ? "bg-white text-navy-900 shadow-soft"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Shivangi Marmat"
                      className="input-clean"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="input-clean"
                    >
                      <option value="Freelancer">Freelancer</option>
                      <option value="Small Team">Small Team (2–10 people)</option>
                      <option value="Agency Lead">Agency Lead</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-clean"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
                  className="input-clean"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-coralbrand-50 border border-coralbrand-100 px-3.5 py-2.5 text-xs font-medium text-coralbrand-700">
                  {error}
                </div>
              )}

              <button
                id="btn-auth-submit"
                type="submit"
                disabled={loading}
                className="btn-primary w-full mt-1"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === "register" ? "Create Free Account" : "Sign in"}</span>
              </button>
            </form>

            <p className="text-[11px] text-center text-slate-500">
              Clients never need an account to view or answer your shared brief link.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

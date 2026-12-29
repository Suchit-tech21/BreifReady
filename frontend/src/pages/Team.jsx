import { useEffect, useState } from "react";
import { getStoredToken, setStoredToken } from "../lib/api";

const BASE = import.meta.env.VITE_API_URL || "/api";
const F = ["api", "request_response", "database", "auth", "acceptance", "definition_of_done"];
const box = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100";
const btn = "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700";
const card = "rounded-xl border border-slate-200 bg-white p-4 space-y-3";
const STAGES = { draft: "Clarifying", ready: "Ready", in_progress: "In progress", under_review: "Under review", completed: "Completed" };
const HINT = { name: "Team name", token: "Paste invite code", email: "Teammate’s email", title: "Feature name", details: "APIs, database fields, auth, limits", text: "Write a comment", reason: "Why was this decided?", question: "Ask about features or decisions" };

async function call(path, data, method) {
  const r = await fetch(`${BASE}/team${path}`, {
    method: method || (data ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` },
    body: data && JSON.stringify(data),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status}). Check that the backend was restarted.`);
  return j;
}

function Form({ fields, label, onSubmit }) {
  return (
    <form className={card} onSubmit={async (e) => {
      e.preventDefault();
      const f = e.target;
      if (await onSubmit(Object.fromEntries(new FormData(f)))) f.reset();
    }}>
      {fields.map((n) => n === "details"
        ? <textarea key={n} name={n} placeholder={HINT[n]} aria-label={HINT[n]} rows={3} required className={box} />
        : <input key={n} name={n} type={n === "email" ? "email" : "text"} placeholder={HINT[n]} aria-label={HINT[n]} required className={box} />)}
      <button className={btn}>{label}</button>
    </form>
  );
}

export default function Team({ user }) {
  const [teams, setTeams] = useState([]);
  const [tid, setTid] = useState(localStorage.getItem(`team-${user.id}`) || "");
  const [ws, setWs] = useState(null);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState("Dashboard");
  const [open, setOpen] = useState(null);
  const [query, setQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [answer, setAnswer] = useState("");

  const pick = (id) => { setWs(null); setOpen(null); setTid(String(id)); localStorage.setItem(`team-${user.id}`, id); };
  const load = async () => {
    const list = await call("");
    setTeams(list);
    const id = list.some((t) => String(t.id) === tid) ? tid : list[0]?.id;
    if (String(id || "") !== tid) return pick(id || "");
    setWs(id ? await call(`/${id}`) : null);
  };
  useEffect(() => { load().catch((e) => setMsg(e.message)); }, [tid]);

  const run = async (path, data, method) => {
    try {
      const j = await call(path, data, method);
      setMsg(j.token ? `Invite code (copy it now): ${j.token}` : "Saved");
      if (j.id && (path === "" || path === "/join")) pick(j.id); else await load();
      return true;
    } catch (e) { setMsg(e.message); return false; }
  };

  const name = (id) => ws.members.find((m) => m.id === id)?.name || "Former member";
  const role = teams.find((t) => String(t.id) === tid)?.role;
  const onboarding = <div className="grid gap-4 md:grid-cols-2">
    <Form fields={["name"]} label="Create team" onSubmit={(d) => run("", d)} />
    <Form fields={["token"]} label="Join with invite code" onSubmit={(d) => run("/join", d)} />
  </div>;
  const row = (h) => (
    <button key={h.id} onClick={() => { setOpen(h.id); setTab("Handoffs"); }} className={`${card} block w-full text-left hover:border-slate-400`}>
      <span className="block text-sm font-semibold">{h.task}</span>
      <span className="block text-xs text-slate-500">{name(h.from)} → {name(h.to)} · {STAGES[h.status]}</span>
      <span className="block h-1.5 rounded bg-slate-100"><span className="block h-1.5 rounded bg-teal-600" style={{ width: `${h.score}%` }} /></span>
      <span className="block text-xs text-slate-500">Readiness {h.score}/100</span>
    </button>
  );

  const detail = (h) => {
    const mine = [h.from, h.to].includes(user.id);
    const draft = h.status === "draft" && mine;
    const mover = user.id === (h.status === "under_review" ? h.from : h.to);
    const act = (body) => run(`/handoffs/${h.id}`, { rev: h.rev, ...body });
    return (
      <div className="space-y-4">
        <button className="text-sm underline" onClick={() => setOpen(null)}>Back to all handoffs</button>
        <form key={h.rev} className={card} onSubmit={(e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          act({ action: "edit", contract: d, answers: d });
        }}>
          <h2 className="font-bold">{h.task}</h2>
          <p className="text-xs text-slate-500">{name(h.from)} → {name(h.to)} · {STAGES[h.status]} · readiness {h.score}/100 · approved by {h.approvals.map(name).join(", ") || "no one"} · analysis: {h.analysis}</p>
          <p className="text-xs">Linked features: {h.sources.map((f) => f.title).join(", ") || "none"}</p>
          {h.risks.map((r) => <p key={r} className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">Possible risk (AI, unverified): {r}</p>)}
          <h3 className="text-sm font-semibold">Clarifications</h3>
          {h.questions.map((q, i) => <label key={i} className="block text-sm">{q.q}<input name={i} defaultValue={q.a} disabled={!draft} className={box} /></label>)}
          <h3 className="text-sm font-semibold">Technical contract</h3>
          {F.map((k) => <label key={k} className="block text-sm capitalize">{k.replaceAll("_", " ")}<textarea name={k} defaultValue={h.contract[k]} disabled={!draft} className={box} /></label>)}
          {draft && <div className="flex flex-wrap gap-2"><button className={btn}>Save changes</button>
            <button type="button" className={btn} onClick={() => act({ action: "approve" })}>Approve saved version</button></div>}
          {mine && mover && !["draft", "completed"].includes(h.status) && <button type="button" className={btn} onClick={() => act({ action: "advance" })}>Move to next stage</button>}
        </form>
        <div className={card}>{(h.comments || []).map((c, i) => <p key={i} className="text-sm"><b>{name(c.by)}:</b> {c.text}</p>)}</div>
        {mine && <Form fields={["text"]} label="Comment" onSubmit={(d) => act({ action: "comment", ...d })} />}
      </div>
    );
  };

  const view = () => {
    const shown = ws.handoffs.filter((h) => h.task.toLowerCase().includes(query.toLowerCase()));
    const current = ws.handoffs.find((h) => h.id === open);
    const others = ws.members.filter((m) => m.id !== user.id && m.role !== "viewer");
    if (tab === "Dashboard") return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Waiting on you", ws.handoffs.filter((h) => h.to === user.id && h.status !== "completed").length],
            ["Need clarification", ws.handoffs.filter((h) => h.status === "draft").length],
            ["Features recorded", ws.features.length], ["Members", ws.members.length]].map(([l, n]) =>
            <div key={l} className={card}><p className="text-2xl font-bold">{n}</p><p className="text-xs text-slate-500">{l}</p></div>)}
        </div>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {Object.entries(STAGES).map(([k, l]) => <section key={k} className="space-y-2"><h3 className="text-xs font-bold uppercase text-slate-500">{l}</h3>{ws.handoffs.filter((h) => h.status === k).map(row)}</section>)}
        </div>
      </div>
    );
    if (tab === "Handoffs") return current ? detail(current) : (
      <div className="space-y-3">
        {others.length ? <form className={card} onSubmit={async (e) => {
          e.preventDefault();
          const f = e.target, d = new FormData(f);
          setMsg("Analysing…");
          if (await run(`/${tid}/handoffs`, { task: d.get("task"), assignee: d.get("to"), features: d.getAll("f").map(Number) })) f.reset();
        }}>
          <h2 className="font-bold">New handoff</h2>
          <textarea name="task" required aria-label="Task instruction" placeholder="What should be built?" className={box} />
          <select name="to" aria-label="Assign to" className={box}>{others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          {ws.features.map((f) => <label key={f.id} className="block text-sm"><input type="checkbox" name="f" value={f.id} /> {f.title}</label>)}
          <button className={btn}>Analyse handoff</button>
        </form> : <p className={card}>Invite a teammate on the Members tab before creating a handoff.</p>}
        <input aria-label="Search handoffs" placeholder="Search handoffs" value={query} onChange={(e) => setQuery(e.target.value)} className={box} />
        {shown.map(row)}
        {!shown.length && <p className="text-sm text-slate-500">No handoffs to show.</p>}
      </div>
    );
    if (tab === "Tasks") {
      const rank = { high: 0, medium: 1, low: 2 };
      const list = ws.tasks.filter((t) => !mineOnly || t.assignee === user.id).sort((a, b) => rank[a.priority] - rank[b.priority]);
      const cols = { todo: "To do", in_progress: "In progress", under_review: "Under review", completed: "Completed" };
      return (
        <div className="space-y-3">
          <form className={`${card} grid gap-2 md:grid-cols-5 md:space-y-0`} onSubmit={async (e) => {
            e.preventDefault();
            const f = e.target;
            if (await run(`/${tid}/tasks`, Object.fromEntries(new FormData(f)))) f.reset();
          }}>
            <input name="title" required placeholder="Task title" aria-label="Task title" className={box} />
            <select name="assignee" aria-label="Assignee" className={box}>{ws.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <select name="priority" aria-label="Priority" defaultValue="medium" className={box}><option>high</option><option>medium</option><option>low</option></select>
            <input type="date" name="due" aria-label="Due date" className={box} />
            <button className={btn}>Add task</button>
          </form>
          <label className="text-sm"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> My tasks only</label>
          <div className="grid gap-3 md:grid-cols-4">
            {Object.entries(cols).map(([k, l]) => <section key={k} className="space-y-2"><h3 className="text-xs font-bold uppercase text-slate-500">{l}</h3>
              {list.filter((t) => t.status === k).map((t) => <div key={t.id} className={card}>
                <p className="text-sm font-semibold">{t.title}</p>
                <p className="text-xs text-slate-500">{name(t.assignee)} · {t.priority} priority{t.due && ` · due ${t.due}`}</p>
                <select aria-label="Status" className={box} value={t.status} onChange={(e) => run(`/tasks/${t.id}`, { rev: t.rev, status: e.target.value })}>
                  {Object.entries(cols).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              </div>)}
            </section>)}
          </div>
        </div>
      );
    }
    if (tab === "Assistant") return (
      <div className="space-y-3">
        <Form fields={["question"]} label="Ask" onSubmit={async (d) => {
          setAnswer("Thinking…");
          try { setAnswer((await call(`/${tid}/ask`, d)).answer); return true; }
          catch (e) { setAnswer(e.message); return false; }
        }} />
        {answer && <div className={card}><p className="whitespace-pre-wrap text-sm">{answer}</p><p className="text-xs text-slate-500">AI answer: verify before relying on it.</p></div>}
      </div>
    );
    if (tab === "Activity") return <div className={card}>{ws.activity.map((a) => <p key={a.id} className="text-sm">{a.text} <span className="text-xs text-slate-500">{new Date(a.at * 1000).toLocaleString()}</span></p>)}</div>;
    if (tab === "Knowledge") return (
      <div className="space-y-3">
        <Form fields={["title", "details"]} label="Record completed feature" onSubmit={(d) => run(`/${tid}/features`, d)} />
        {ws.features.map((f) => <article key={f.id} className={card}><h3 className="font-semibold">{f.title}</h3><p className="whitespace-pre-wrap text-sm">{f.details}</p></article>)}
        <h2 className="pt-3 font-bold">Technical decisions</h2>
        <Form fields={["title", "reason"]} label="Record decision" onSubmit={(d) => run(`/${tid}/decisions`, d)} />
        {ws.decisions.map((d) => <article key={d.id} className={card}><h3 className="font-semibold">{d.title}</h3><p className="text-sm">{d.reason}</p></article>)}
      </div>
    );
    return (
      <div className="space-y-3">
        {ws.members.map((m) => <div key={m.id} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
          <p className="text-sm"><b>{m.name}</b> · {m.role}{ws.designations[m.id] && ` · ${ws.designations[m.id]}`}</p>
          {role === "owner" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(`/${tid}/members/${m.id}`, Object.fromEntries(new FormData(e.target))); }}>
            <select name="role" aria-label="Role" defaultValue={m.role} className={box}>{(m.role === "owner" ? ["owner"] : ["manager", "member", "viewer"]).map((r) => <option key={r}>{r}</option>)}</select>
            <input name="title" required aria-label="Designation" placeholder="Designation" defaultValue={ws.designations[m.id]} className={box} />
            <button className={btn}>Save</button>
          </form>}
          {role === "owner" && m.id !== user.id && <button className="text-sm text-red-700" onClick={() => window.confirm(`Remove ${m.name}?`) && run(`/${tid}/members/${m.id}`, null, "DELETE")}>Remove</button>}
        </div>)}
        {["owner", "manager"].includes(role) && <Form fields={["email"]} label="Create invite code" onSubmit={(d) => run(`/${tid}/invites`, d)} />}
        <h2 className="pt-3 font-bold">Another team</h2>
        {onboarding}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="space-y-4 bg-slate-900 p-4 text-white md:w-60 md:shrink-0">
        <p className="text-lg font-bold">BriefReady Team</p>
        <select aria-label="Workspace" className={box} value={tid} onChange={(e) => pick(e.target.value)}>
          {!teams.length && <option value="">No workspace yet</option>}
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <nav className="flex flex-wrap gap-1 md:flex-col">
          {["Dashboard", "Tasks", "Handoffs", "Knowledge", "Assistant", "Activity", "Members"].map((t) => <button key={t} onClick={() => { setTab(t); setOpen(null); }}
            className={`rounded-lg px-3 py-2 text-left text-sm ${tab === t ? "bg-white text-slate-900" : "hover:bg-slate-800"}`}>{t}</button>)}
        </nav>
        <button className="text-sm underline" onClick={() => { history.replaceState(null, "", location.pathname); location.reload(); }}>Freelancer view</button>
        <button className="block text-sm underline" onClick={() => { setStoredToken(null); location.reload(); }}>Sign out</button>
      </aside>
      <main className="min-w-0 flex-1 space-y-4 p-4 md:p-6">
        <header><h1 className="text-xl font-bold">{ws ? tab : "Set up your team"}</h1>
          <p className="text-sm text-slate-500">Confirm before you build. Align before you integrate.</p></header>
        {msg && <button onClick={() => setMsg("")} role="status" className="block w-full select-text break-all rounded-lg border border-slate-300 bg-white p-3 text-left text-sm">{msg}</button>}
        {ws ? view() : onboarding}
      </main>
    </div>
  );
}

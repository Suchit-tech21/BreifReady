import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./lib/api";
import AuthView from "./components/AuthView";
import Team from "./pages/Team";
import ClientFormView from "./components/ClientFormView";
import Dashboard from "./pages/Dashboard";

function getClientTokenFromUrl() {
  const path = window.location.pathname || "";
  const match = path.match(/^\/client\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

export default function App() {
  const clientShareToken = getClientTokenFromUrl();
  const [user, setUser] = useState(null);
  const [aiMode, setAiMode] = useState("fallback-rules");
  const [checkingAuth, setCheckingAuth] = useState(!clientShareToken);

  useEffect(() => {
    api
      .health()
      .then((res) => setAiMode(res.ai_mode || "fallback-rules"))
      .catch(() => {});

    if (clientShareToken) return;

    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setStoredToken(""))
      .finally(() => setCheckingAuth(false));
  }, [clientShareToken]);

  if (clientShareToken) {
    return <ClientFormView shareToken={clientShareToken} />;
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FA] text-slate-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-tealbrand-600" />
        Loading BriefReady...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        aiMode={aiMode}
        onAuthenticated={(token, nextUser) => {
          setStoredToken(token);
          setUser(nextUser);
        }}
      />
    );
  }

  if (location.hash === "#team" || user.role === "Team") return <Team user={user} />;

  return (
    <Dashboard
      user={user}
      aiMode={aiMode}
      onLogout={() => {
        setStoredToken("");
        setUser(null);
      }}
    />
  );
}

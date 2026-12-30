const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const TOKEN_KEY = "briefready_jwt";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getStoredToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `Request failed (${resp.status})`);
    err.status = resp.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request("/health", { auth: false }),

  // Auth
  register: (payload) => request("/auth/register", { method: "POST", body: payload, auth: false }),
  login: (payload) => request("/auth/login", { method: "POST", body: payload, auth: false }),
  demoLogin: () => request("/auth/demo", { method: "POST", auth: false }),
  me: () => request("/auth/me"),

  // Briefs
  listBriefs: () => request("/briefs"),
  listDeadlines: () => request("/deadlines"),
  setDeadline: (id, payload) => request(`/briefs/${id}/deadline`, { method: "PUT", body: payload }),
  analyzeBrief: (payload) => request("/briefs/analyze", { method: "POST", body: payload }),
  getBrief: (id) => request(`/briefs/${id}`),
  updateBrief: (id, payload) => request(`/briefs/${id}`, { method: "PUT", body: payload }),
  deleteBrief: (id) => request(`/briefs/${id}`, { method: "DELETE" }),
  refineBrief: (id, instruction) =>
    request(`/briefs/${id}/refine`, { method: "POST", body: { instruction } }),
  undoBrief: (id) => request(`/briefs/${id}/undo`, { method: "POST" }),
  toggleShare: (id, payload) =>
    request(`/briefs/${id}/toggle-share`, { method: "POST", body: payload }),

  // Change requests
  createChange: (briefId, payload) =>
    request(`/briefs/${briefId}/changes`, { method: "POST", body: payload }),
  updateChange: (briefId, crId, payload) =>
    request(`/briefs/${briefId}/changes/${crId}`, { method: "PUT", body: payload }),
  deleteChange: (briefId, crId) =>
    request(`/briefs/${briefId}/changes/${crId}`, { method: "DELETE" }),

  reopenClientForm: (briefId) => request(`/briefs/${briefId}/reopen`, { method: "POST" }),

  // References
  listReferences: () => request("/references", { auth: false }),

  // Public zero-login Client Form
  getClientForm: (shareToken) => request(`/client/${shareToken}`, { auth: false }),
  ownFeatureAbout: (briefId, payload) =>
    request(`/briefs/${briefId}/about`, { method: "POST", body: payload }),
  getRevisions: (id) => request(`/briefs/${id}/revisions`),
  saveRevisions: (id, policy) => request(`/briefs/${id}/revisions`, { method: "PUT", body: policy }),
  removeRevisions: (id) => request(`/briefs/${id}/revisions`, { method: "DELETE" }),
  clientRevisions: (token) => request(`/client/${token}/revisions`, { auth: false }),
  answerChange: (token, id, accept) =>
    request(`/client/${token}/revisions`, { method: "POST", body: { id, accept }, auth: false }),
  getPayment: (id) => request(`/briefs/${id}/payment`),
  savePayment: (id, plan) => request(`/briefs/${id}/payment`, { method: "PUT", body: plan }),
  unlockPayment: (id) => request(`/briefs/${id}/payment`, { method: "DELETE" }),
  showPayment: (id, enabled) =>
    request(`/briefs/${id}/payment/visible`, { method: "POST", body: { enabled } }),
  markReceived: (id, stage, received) =>
    request(`/briefs/${id}/payment/received`, { method: "POST", body: { stage, received } }),
  clientPayment: (token) => request(`/client/${token}/payment`, { auth: false }),
  sendReference: (token, stage, reference) =>
    request(`/client/${token}/payment`, { method: "POST", body: { stage, reference }, auth: false }),
  ownFeatureVideo: (briefId, payload) =>
    request(`/briefs/${briefId}/video`, { method: "POST", body: payload }),
  featureVideo: (shareToken, featureId) =>
    request(`/client/${shareToken}/video`, { method: "POST", body: { feature_id: featureId }, auth: false }),
  featureAbout: (shareToken, featureId) =>
    request(`/client/${shareToken}/about`, { method: "POST", body: { feature_id: featureId }, auth: false }),
  askFeature: (shareToken, payload) =>
    request(`/client/${shareToken}/ask`, { method: "POST", body: payload, auth: false }),
  submitClientForm: (shareToken, payload) =>
    request(`/client/${shareToken}/submit`, { method: "POST", body: payload, auth: false }),
};

export function formatINR(value) {
  const num = Number(value || 0);
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

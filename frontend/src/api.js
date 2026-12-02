export const BASE = import.meta.env.VITE_API_BASE || "";

export async function api(path, opts = {}) {
  const res = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export const generateMap = (cfg) => api("/api/flood/generate", { method: "POST", body: JSON.stringify(cfg) });
export const generatePaired = (cfg) => api("/api/flood/generate-paired", { method: "POST", body: JSON.stringify(cfg) });
export const getTask = (id, reveal = false) => api(`/api/flood/tasks/${id}?reveal=${reveal}`);
export const revealGT = (id) => api(`/api/flood/tasks/${id}/ground-truth`);
export const evaluate = (task_id, model_name) => api("/api/flood/evaluate", { method: "POST", body: JSON.stringify({ task_id, model_name }) });
export const listEvals = (task_id) => api(`/api/flood/evaluations${task_id ? "?task_id=" + task_id : ""}`);
export const analytics = () => api("/api/flood/analytics");
export const models = () => api("/api/flood/models");
export const listTasks = () => api("/api/flood/tasks");

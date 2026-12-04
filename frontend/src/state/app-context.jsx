import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { listTasks, models } from "../api";

const AppContext = createContext(null);
const TASK_KEY = "atlasforge.task";

function readStoredTask() {
  try {
    const raw = window.sessionStorage.getItem(TASK_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AppProvider({ children }) {
  const [task, setTaskState] = useState(readStoredTask);
  const [paired, setPaired] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [tasksError, setTasksError] = useState("");
  const [tasksBusy, setTasksBusy] = useState(false);
  const [provider, setProvider] = useState(null);
  const [focusTaskId, setFocusTaskId] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const notify = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const setTask = useCallback((next) => {
    setTaskState(next);
    try {
      if (next) window.sessionStorage.setItem(TASK_KEY, JSON.stringify(next));
      else window.sessionStorage.removeItem(TASK_KEY);
    } catch {
      // Session storage is optional; the task still lives in memory.
    }
  }, []);

  const refreshTasks = useCallback(async () => {
    setTasksBusy(true);
    try {
      const res = await listTasks();
      setTasks(res.tasks || []);
      setTasksError("");
    } catch (e) {
      setTasksError(e?.message || String(e));
    } finally {
      setTasksBusy(false);
    }
  }, []);

  useEffect(() => {
    models()
      .then(setProvider)
      .catch(() => setProvider({ configured: false }));
    refreshTasks();
  }, [refreshTasks]);

  const value = useMemo(
    () => ({
      task,
      setTask,
      paired,
      setPaired,
      tasks,
      tasksError,
      tasksBusy,
      refreshTasks,
      provider,
      focusTaskId,
      setFocusTaskId,
      toast,
      notify,
      error,
      setError,
      busy,
      setBusy,
    }),
    [
      task,
      setTask,
      paired,
      tasks,
      tasksError,
      tasksBusy,
      refreshTasks,
      provider,
      focusTaskId,
      toast,
      notify,
      error,
      busy,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

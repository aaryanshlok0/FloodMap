import { useState, useEffect, useCallback } from "react";
import "./App.css";
import {
  generateMap,
  generatePaired,
  getTask,
  revealGT,
  evaluate,
  analytics,
  models,
  listTasks,
  BASE,
} from "./api";

const tabs = ["Generate", "Task Preview", "Evaluate", "Paired", "Analytics"];

const initialConfig = {
  difficulty: "medium",
  seed: "",
  num_houses: 6,
  num_bridges: 2,
  num_flooded: 4,
  rotation: 0,
  label_density: "normal",
  grid_rows: "",
  grid_cols: "",
};

export default function App() {
  const [tab, setTab] = useState("Generate");
  const [cfg, setCfg] = useState(initialConfig);
  const [task, setTask] = useState(null);
  const [paired, setPaired] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [provider, setProvider] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const showToast = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const run = useCallback(async (fn, successMessage = "") => {
    setBusy(true);
    setError("");
    setToast("");
    try {
      const result = await fn();
      if (successMessage) showToast(successMessage);
      return result;
    } catch (e) {
      setError(e?.message || String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  const refreshTasks = useCallback(async () => {
    try {
      const res = await listTasks();
      setTasks(res.tasks || []);
    } catch {
      // Task history is optional; keep the UI usable if it fails.
    }
  }, []);

  useEffect(() => {
    models().then(setProvider).catch(() => setProvider({ configured: false }));
    refreshTasks();
  }, [refreshTasks]);

  const configBody = () => ({
    ...cfg,
    seed: cfg.seed === "" ? undefined : Number(cfg.seed),
    grid_rows: cfg.grid_rows === "" ? undefined : Number(cfg.grid_rows),
    grid_cols: cfg.grid_cols === "" ? undefined : Number(cfg.grid_cols),
    num_houses: Number(cfg.num_houses),
    num_bridges: Number(cfg.num_bridges),
    num_flooded: Number(cfg.num_flooded),
    rotation: Number(cfg.rotation),
  });

  const onGenerate = () =>
    run(async () => {
      const res = await generateMap(configBody());
      const t = await getTask(res.task_id);
      const nextTask = { ...t, image_url: res.image_url, question: res.question };
      setTask(nextTask);
      await refreshTasks();
      return nextTask;
    }, "Map generated");

  const onPaired = () =>
    run(async () => {
      const res = await generatePaired(configBody());
      setPaired(res);
      await refreshTasks();
      return res;
    }, "Paired maps generated");

  const copyText = async (text, label = "Copied") => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label}.`);
    } catch {
      setError("Clipboard is not available in this browser.");
    }
  };

  const downloadImage = (url, filename) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  };

  const providerLabel = provider?.configured
    ? `${provider.default_model || "model ready"}`
    : "Model provider not configured";

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <h1>FloodRescue</h1>
          <p className="subtitle">
            Visual reasoning benchmark for flood-rescue logistics: maps, graph-derived ground truth, paired counterfactuals, and model evaluation.
          </p>
        </div>
        <div className="status-pill" aria-live="polite">
          <span className={`dot ${provider?.configured ? "ok" : "warn"}`} />
          <span>{providerLabel}</span>
        </div>
      </header>

      <nav className="tabs" aria-label="FloodRescue tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "tab active" : "tab"}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>

      {error && <div className="banner error" role="alert">{error}</div>}

      <main className="content" role="tabpanel">
        {tab === "Generate" && (
          <GenerateTab
            cfg={cfg}
            setCfg={setCfg}
            onGenerate={onGenerate}
            onPaired={onPaired}
            task={task}
            busy={busy}
            copyText={copyText}
            downloadImage={downloadImage}
          />
        )}
        {tab === "Task Preview" && (
          <TaskPreviewTab task={task} tasks={tasks} refreshTasks={refreshTasks} busy={busy} />
        )}
        {tab === "Evaluate" && <EvaluateTab task={task} busy={busy} />}
        {tab === "Paired" && <PairedTab paired={paired} busy={busy} />}
        {tab === "Analytics" && <AnalyticsTab busy={busy} />}
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function ZoomableImage({ src, alt }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button type="button" className="map-frame" onClick={() => setOpen(true)} aria-label={`Enlarge ${alt}`}>
        <img src={src} alt={alt} className="map-image" />
        <span className="map-hint">Click to enlarge</span>
      </button>
      {open && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
        >
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setOpen(false)}>
              Close
            </button>
            <img src={src} alt={alt} className="modal-image" />
          </div>
        </div>
      )}
    </>
  );
}

function GenerateTab({ cfg, setCfg, onGenerate, onPaired, task, busy, copyText, downloadImage }) {
  const update = (key, value) => setCfg((prev) => ({ ...prev, [key]: value }));

  return (
    <section className="card">
      <div className="generate-layout">
        <div className="settings-panel">
          <div className="panel-group">
            <h3>Map settings</h3>
            <p className="section-note">Core difficulty and topology parameters.</p>
            <div className="form-grid two">
              <label htmlFor="difficulty">
                Difficulty
                <select id="difficulty" value={cfg.difficulty} onChange={(e) => update("difficulty", e.target.value)} disabled={busy}>
                  <option value="easy">easy</option>
                  <option value="medium">medium</option>
                  <option value="hard">hard</option>
                </select>
              </label>
              <label htmlFor="seed">
                Seed
                <input id="seed" type="number" value={cfg.seed} onChange={(e) => update("seed", e.target.value)} placeholder="random if empty" disabled={busy} />
              </label>
              <label htmlFor="houses">
                Houses
                <input id="houses" type="number" min="1" value={cfg.num_houses} onChange={(e) => update("num_houses", e.target.value)} disabled={busy} />
              </label>
              <label htmlFor="bridges">
                Bridges
                <input id="bridges" type="number" min="0" value={cfg.num_bridges} onChange={(e) => update("num_bridges", e.target.value)} disabled={busy} />
              </label>
              <label htmlFor="flooded">
                Flooded roads
                <input id="flooded" type="number" min="0" value={cfg.num_flooded} onChange={(e) => update("num_flooded", e.target.value)} disabled={busy} />
              </label>
              <label htmlFor="grid-rows">
                Grid rows
                <input id="grid-rows" type="number" min="3" value={cfg.grid_rows} onChange={(e) => update("grid_rows", e.target.value)} placeholder="default by difficulty" disabled={busy} />
              </label>
              <label htmlFor="grid-cols">
                Grid columns
                <input id="grid-cols" type="number" min="3" value={cfg.grid_cols} onChange={(e) => update("grid_cols", e.target.value)} placeholder="default by difficulty" disabled={busy} />
              </label>
            </div>
          </div>

          <div className="panel-group">
            <h3>Visual settings</h3>
            <p className="section-note">Rendering and orientation options.</p>
            <div className="form-grid two">
              <label htmlFor="rotation">
                Rotation
                <select id="rotation" value={cfg.rotation} onChange={(e) => update("rotation", e.target.value)} disabled={busy}>
                  <option value={0}>0°</option>
                  <option value={90}>90°</option>
                  <option value={180}>180°</option>
                  <option value={270}>270°</option>
                </select>
              </label>
              <label htmlFor="label-density">
                Label density
                <select id="label-density" value={cfg.label_density} onChange={(e) => update("label_density", e.target.value)} disabled={busy}>
                  <option value="low">low</option>
                  <option value="normal">normal</option>
                  <option value="high">high</option>
                </select>
              </label>
            </div>
          </div>

          <div className="button-row">
            <button className="primary" onClick={onGenerate} disabled={busy}>
              {busy ? "Generating…" : "Generate Map"}
            </button>
            <button onClick={onPaired} disabled={busy}>
              {busy ? "Working…" : "Generate Paired"}
            </button>
          </div>
        </div>

        <div className="preview-panel">
          <h3>Map preview</h3>
          {task ? (
            <>
              <ZoomableImage src={BASE + task.image_url} alt={`FloodRescue map ${task.task_id}`} />
              <div className="result-meta">
                <h3>{task.task_id}</h3>
                <p><strong>Question:</strong> {task.question}</p>
                <p><strong>Difficulty:</strong> {task.difficulty}</p>
                <p><strong>Houses:</strong> {task.scene?.houses?.length ?? "—"}</p>
                <div className="button-row compact">
                  <button onClick={() => copyText(task.question, "Question copied")} disabled={busy}>Copy question</button>
                  <button onClick={() => downloadImage(BASE + task.image_url, `${task.task_id}.png`)} disabled={busy}>Download image</button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>{busy ? "Generating map…" : "No map generated yet. Configure settings and generate a map."}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function TaskPreviewTab({ task, tasks, refreshTasks, busy }) {
  const [id, setId] = useState(task?.task_id || "");
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(task || null);
  const [groundTruth, setGroundTruth] = useState(null);
  const [reveal, setReveal] = useState(false);

  const filteredTasks = tasks.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.task_id.toLowerCase().includes(q) ||
      String(t.difficulty || "").toLowerCase().includes(q)
    );
  });

  const load = async () => {
    if (!id) return;
    try {
      const t = await getTask(id);
      setLoaded(t);
      setGroundTruth(null);
      setReveal(false);
    } catch {
      setLoaded(null);
      setGroundTruth(null);
    }
  };

  const revealGroundTruth = async () => {
    if (!id) return;
    try {
      const r = await revealGT(id);
      setGroundTruth(r.ground_truth);
      setReveal(true);
    } catch {
      setGroundTruth(null);
    }
  };

  return (
    <section className="card">
      <h2>Task Preview</h2>
      <div className="task-picker">
        <input
          type="search"
          placeholder="Search tasks by ID or difficulty"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search tasks"
          disabled={busy}
        />
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Select task" disabled={busy}>
          <option value="">Select a task</option>
          {filteredTasks.map((t) => (
            <option key={t.task_id} value={t.task_id}>
              {t.task_id} — {t.difficulty}
            </option>
          ))}
        </select>
        <div className="button-row compact">
          <button className="primary" onClick={load} disabled={busy || !id}>Load selected task</button>
          <button onClick={refreshTasks} disabled={busy}>Refresh list</button>
        </div>
        <p className="muted">{filteredTasks.length} of {tasks.length} tasks shown</p>
      </div>

      {loaded ? (
        <div className="result-grid">
          <ZoomableImage src={`${BASE}/api/flood/image/${loaded.task_id}`} alt="map" />
          <div className="result-meta">
            <h3>{loaded.task_id}</h3>
            <p><strong>Difficulty:</strong> {loaded.difficulty}</p>
            <p><strong>Seed:</strong> {loaded.seed}</p>
            <p><strong>Question:</strong> {loaded.question}</p>
            <p><strong>Houses:</strong> {loaded.scene?.houses?.length ?? "—"}</p>
            <button onClick={revealGroundTruth} disabled={busy}>
              {reveal ? "Ground truth revealed" : "Reveal ground truth (dev)"}
            </button>
            {groundTruth && (
              <pre className="code-block">{JSON.stringify(groundTruth, null, 2)}</pre>
            )}
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <p>{busy ? "Loading…" : "No task loaded. Select or generate a task to preview it."}</p>
        </div>
      )}
    </section>
  );
}

function EvaluateTab({ task, busy }) {
  const [taskId, setTaskId] = useState(task?.task_id || "");
  const [modelName, setModelName] = useState("");
  const [result, setResult] = useState(null);
  const [groundTruth, setGroundTruth] = useState(null);
  const [provider, setProvider] = useState(null);

  useEffect(() => {
    models().then(setProvider).catch(() => setProvider({ configured: false }));
  }, []);

  const run = async () => {
    if (!taskId) return;
    setGroundTruth(null);
    try {
      const r = await evaluate(taskId, modelName || undefined);
      setResult(r);
      try {
        const gt = await revealGT(taskId);
        setGroundTruth(gt.ground_truth);
      } catch {
        setGroundTruth(null);
      }
    } catch (e) {
      setResult({ status: "error", error: e?.message || String(e) });
    }
  };

  const metrics = result?.metrics || {};
  const metricItems = [
    ["Exact set", metrics.exact_set_accuracy],
    ["Precision", metrics.precision],
    ["Recall", metrics.recall],
    ["F1", metrics.f1],
  ];

  const modelHouses = result?.normalized?.reachable_houses || [];
  const truthHouses = groundTruth?.reachable_houses || [];
  const correct = modelHouses.filter((h) => truthHouses.includes(h));
  const missed = truthHouses.filter((h) => !modelHouses.includes(h));
  const invalid = modelHouses.filter((h) => !truthHouses.includes(h));

  const resultLabel =
    result?.status === "error"
      ? "Error"
      : metrics.exact_set_accuracy === 1
      ? "Exact"
      : metrics.true_positives > 0
      ? "Partial"
      : "Wrong";

  return (
    <section className="card">
      <h2>Evaluation</h2>
      {provider && (
        <p className="muted">
          Provider configured: <strong>{String(provider.configured)}</strong>
          {provider.configured ? ` · default ${provider.default_model}` : ""}
        </p>
      )}

      <div className="eval-toolbar">
        <input placeholder="task id" value={taskId} onChange={(e) => setTaskId(e.target.value)} aria-label="Task id" disabled={busy} />
        <input placeholder="model (optional)" value={modelName} onChange={(e) => setModelName(e.target.value)} aria-label="Model name" disabled={busy} />
        <button className="primary" onClick={run} disabled={busy || !taskId}>
          {busy ? "Running…" : "Run Evaluation"}
        </button>
      </div>

      {result ? (
        <div className="evaluation">
          <div className="status-row">
            <span className={`badge ${result.status === "ok" ? "ok" : "warn"}`}>{result.status}</span>
            {result.latency_ms ? <span className="badge">{Math.round(result.latency_ms)} ms</span> : null}
            <span className={`badge ${resultLabel === "Exact" ? "ok" : "warn"}`}>{resultLabel}</span>
            {result.error && <span className="error-text">{result.error}</span>}
          </div>

          {result.status === "ok" && (
            <>
              <div className="metrics-grid">
                {metricItems.map(([label, value]) => (
                  <div className="metric" key={label}>
                    <span className="metric-label">{label}</span>
                    <span className="metric-value">
                      {typeof value === "number" ? value.toFixed(3) : "—"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="comparison">
                <ComparisonGroup title="✓ Correct" houses={correct} tone="correct" emptyText="None" />
                <ComparisonGroup title="− Missed" houses={missed} tone="missed" emptyText="None" />
                <ComparisonGroup title="! Invalid / Extra" houses={invalid} tone="invalid" emptyText="None" />
              </div>
            </>
          )}
          <details>
            <summary>Raw response and normalized output</summary>
            <pre className="code-block">{JSON.stringify(result, null, 2)}</pre>
          </details>
        </div>
      ) : (
        <div className="empty-state">
          <p>{busy ? "Running evaluation…" : "No evaluation yet. Enter a task ID and run an evaluation."}</p>
        </div>
      )}
    </section>
  );
}

function ComparisonGroup({ title, houses, tone, emptyText }) {
  return (
    <div className={`comparison-group ${tone}`}>
      <h4>{title}</h4>
      <div className="chip-row">
        {houses.length > 0 ? (
          houses.map((h) => <span className={`chip ${tone}`} key={`${tone}-${h}`}>{h}</span>)
        ) : (
          <span className="muted">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

function PairedTab({ paired, busy }) {
  if (!paired) {
    return (
      <section className="card">
        <h2>Paired Comparison</h2>
        <div className="empty-state">
          <p>{busy ? "Generating paired maps…" : "Generate a paired map from the Generate tab first."}</p>
        </div>
      </section>
    );
  }

  const added = (paired.ground_truth_b || []).filter((x) => !(paired.ground_truth_a || []).includes(x));
  const removed = (paired.ground_truth_a || []).filter((x) => !(paired.ground_truth_b || []).includes(x));

  return (
    <section className="card">
      <h2>Paired Comparison</h2>
      <p className="paired-change">
        Changed road: <code>{paired.changed_edge_id}</code> ({paired.original_status} → {paired.modified_status})
      </p>
      <div className="paired-grid">
        <PairedVersion title="Version A" imageUrl={paired.image_a_url} houses={paired.ground_truth_a} />
        <PairedVersion title="Version B" imageUrl={paired.image_b_url} houses={paired.ground_truth_b} />
      </div>
      <div className="diff-row">
        <span className="badge ok">Added in B: {added.length ? added.join(", ") : "none"}</span>
        <span className="badge warn">Removed in B: {removed.length ? removed.join(", ") : "none"}</span>
      </div>
    </section>
  );
}

function PairedVersion({ title, imageUrl, houses }) {
  return (
    <div className="paired-version">
      <h3>{title}</h3>
      <ZoomableImage src={BASE + imageUrl} alt={title} />
      <p><strong>Reachable houses:</strong> {(houses || []).join(", ") || "none"}</p>
    </div>
  );
}

function AnalyticsTab({ busy }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const result = await analytics();
        if (active) setData(result);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const summary = data
    ? [
        ["Tasks", data.total_tasks ?? data.tasks?.length ?? "—"],
        ["Evaluations", data.total_evaluations ?? data.evaluations?.length ?? "—"],
        ["Avg. exact accuracy", data.avg_exact_accuracy ?? "—"],
        ["Avg. F1", data.avg_f1 ?? "—"],
      ]
    : [];

  return (
    <section className="card">
      <h2>Analytics</h2>
      <div className="button-row">
        <button
          onClick={() => {
            setLoading(true);
            analytics().then(setData).finally(() => setLoading(false));
          }}
          disabled={loading || busy}
        >
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>
      {loading && <div className="empty-state"><p>Loading analytics…</p></div>}
      {!loading && summary.length > 0 && (
        <div className="metrics-grid">
          {summary.map(([label, value]) => (
            <div className="metric" key={label}>
              <span className="metric-label">{label}</span>
              <span className="metric-value">
                {typeof value === "number" ? value.toFixed(3) : value}
              </span>
            </div>
          ))}
        </div>
      )}
      {!loading && !data && (
        <div className="empty-state"><p>No analytics available yet.</p></div>
      )}
      {data && (
        <details>
          <summary>Raw analytics JSON</summary>
          <pre className="code-block">{JSON.stringify(data, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}
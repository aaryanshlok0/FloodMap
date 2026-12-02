import { useState, useEffect, useCallback } from "react";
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
  const [notice, setNotice] = useState("");

  const run = useCallback(async (fn, successMessage = "") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await fn();
      if (successMessage) setNotice(successMessage);
      return result;
    } catch (e) {
      setError(e?.message || String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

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
    }, "Map generated.");

  const onPaired = () =>
    run(async () => {
      const res = await generatePaired(configBody());
      setPaired(res);
      await refreshTasks();
      return res;
    }, "Paired maps generated.");

  const copyText = async (text, label = "Copied") => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${label}.`);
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

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <h1>FloodRescue</h1>
          <p className="subtitle">
            Visual reasoning benchmark for flood-rescue logistics: maps, graph-derived ground truth, paired counterfactuals, and model evaluation.
          </p>
        </div>
        <div className="status-pill">
          <span className={`dot ${provider?.configured ? "ok" : "warn"}`} />
          {provider?.configured
            ? `Model provider ready (${provider.default_model})`
            : "Model provider not configured"}
        </div>
      </header>

      <nav className="tabs" aria-label="FloodRescue tabs">
        {tabs.map((t) => (
          <button
            key={t}
            className={tab === t ? "tab active" : "tab"}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>

      {busy && <div className="banner info">Working…</div>}
      {error && <div className="banner error">{error}</div>}
      {notice && <div className="banner success">{notice}</div>}

      <main className="content">
        {tab === "Generate" && (
          <GenerateTab
            cfg={cfg}
            setCfg={setCfg}
            onGenerate={onGenerate}
            onPaired={onPaired}
            task={task}
            copyText={copyText}
            downloadImage={downloadImage}
          />
        )}
        {tab === "Task Preview" && (
          <TaskPreviewTab task={task} tasks={tasks} refreshTasks={refreshTasks} />
        )}
        {tab === "Evaluate" && <EvaluateTab task={task} />}
        {tab === "Paired" && <PairedTab paired={paired} />}
        {tab === "Analytics" && <AnalyticsTab />}
      </main>
    </div>
  );
}

function GenerateTab({ cfg, setCfg, onGenerate, onPaired, task, copyText, downloadImage }) {
  const update = (key, value) => setCfg((prev) => ({ ...prev, [key]: value }));

  return (
    <section className="card">
      <h2>Map Configuration</h2>
      <h3 className="section-title">Map settings</h3>
      <p className="section-note">Core difficulty and topology parameters.</p>
      <div className="form-grid">
        <label>
          Difficulty
          <select value={cfg.difficulty} onChange={(e) => update("difficulty", e.target.value)}>
            <option value="easy">easy</option>
            <option value="medium">medium</option>
            <option value="hard">hard</option>
          </select>
        </label>
        <label>
          Seed
          <input type="number" value={cfg.seed} onChange={(e) => update("seed", e.target.value)} placeholder="random if empty" />
        </label>
        <label>
          Houses
          <input type="number" min="1" value={cfg.num_houses} onChange={(e) => update("num_houses", e.target.value)} />
        </label>
        <label>
          Bridges
          <input type="number" min="0" value={cfg.num_bridges} onChange={(e) => update("num_bridges", e.target.value)} />
        </label>
        <label>
          Flooded roads
          <input type="number" min="0" value={cfg.num_flooded} onChange={(e) => update("num_flooded", e.target.value)} />
        </label>
        <label>
          Grid rows
          <input type="number" min="3" value={cfg.grid_rows} onChange={(e) => update("grid_rows", e.target.value)} placeholder="default by difficulty" />
        </label>
        <label>
          Grid columns
          <input type="number" min="3" value={cfg.grid_cols} onChange={(e) => update("grid_cols", e.target.value)} placeholder="default by difficulty" />
        </label>
      </div>

      <h3 className="section-title">Visual settings</h3>
      <p className="section-note">Rendering and orientation options.</p>
      <div className="form-grid">
        <label>
          Rotation
          <select value={cfg.rotation} onChange={(e) => update("rotation", e.target.value)}>
            <option value={0}>0°</option>
            <option value={90}>90°</option>
            <option value={180}>180°</option>
            <option value={270}>270°</option>
          </select>
        </label>
        <label>
          Label density
          <select value={cfg.label_density} onChange={(e) => update("label_density", e.target.value)}>
            <option value="low">low</option>
            <option value="normal">normal</option>
            <option value="high">high</option>
          </select>
        </label>
      </div>
      <div className="button-row">
        <button className="primary" onClick={onGenerate}>Generate Map</button>
        <button onClick={onPaired}>Generate Paired</button>
      </div>

      {task && (
        <div className="result-grid">
          <img
            src={BASE + task.image_url}
            alt={`FloodRescue map ${task.task_id}`}
            className="map-image"
          />
          <div className="result-meta">
            <h3>{task.task_id}</h3>
            <p><strong>Question:</strong> {task.question}</p>
            <p><strong>Difficulty:</strong> {task.difficulty}</p>
            <p><strong>Houses:</strong> {task.scene?.houses?.length ?? "—"}</p>
            <div className="button-row compact">
              <button onClick={() => copyText(task.question, "Question copied")}>Copy question</button>
              <button onClick={() => downloadImage(task.image_url, `${task.task_id}.png`)}>Download image</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function TaskPreviewTab({ task, tasks, refreshTasks }) {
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
    } catch (e) {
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
        />
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Select a task</option>
          {filteredTasks.map((t) => (
            <option key={t.task_id} value={t.task_id}>
              {t.task_id} — {t.difficulty}
            </option>
          ))}
        </select>
        <div className="button-row compact">
          <button className="primary" onClick={load}>Load selected task</button>
          <button onClick={refreshTasks}>Refresh list</button>
        </div>
        <p className="muted">{filteredTasks.length} of {tasks.length} tasks shown</p>
      </div>

      {loaded && (
        <div className="result-grid">
          <img src={`${BASE}/api/flood/image/${loaded.task_id}`} alt="map" className="map-image" />
          <div className="result-meta">
            <h3>{loaded.task_id}</h3>
            <p><strong>Difficulty:</strong> {loaded.difficulty}</p>
            <p><strong>Seed:</strong> {loaded.seed}</p>
            <p><strong>Question:</strong> {loaded.question}</p>
            <p><strong>Houses:</strong> {loaded.scene?.houses?.length ?? "—"}</p>
            <button onClick={revealGroundTruth}>
              {reveal ? "Ground truth revealed" : "Reveal ground truth (dev)"}
            </button>
            {groundTruth && (
              <pre className="code-block">{JSON.stringify(groundTruth, null, 2)}</pre>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function EvaluateTab({ task }) {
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

  return (
    <section className="card">
      <h2>Evaluation</h2>
      {provider && (
        <p className="muted">
          Provider configured: <strong>{String(provider.configured)}</strong>
          {provider.configured ? ` · default ${provider.default_model}` : ""}
        </p>
      )}
      <div className="inline-form">
        <input placeholder="task id" value={taskId} onChange={(e) => setTaskId(e.target.value)} />
        <input placeholder="model (optional)" value={modelName} onChange={(e) => setModelName(e.target.value)} />
        <button className="primary" onClick={run}>Run Evaluation</button>
      </div>

      {result && (
        <div className="evaluation">
          <div className="status-row">
            <span className={`badge ${result.status === "ok" ? "ok" : "warn"}`}>{result.status}</span>
            {result.latency_ms ? <span className="muted">{Math.round(result.latency_ms)} ms</span> : null}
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

              <div className="verdict-row">
                <span className={`badge ${metrics.exact_set_accuracy === 1 ? "ok" : "warn"}`}>
                  {metrics.exact_set_accuracy === 1
                    ? "Exact match"
                    : metrics.true_positives > 0
                    ? "Partial match"
                    : "Incorrect"}
                </span>
                <span className="muted">
                  Model: {result.normalized?.reachable_houses?.join(", ") || "none"}
                </span>
                {groundTruth && (
                  <span className="muted">
                    Ground truth: {groundTruth.reachable_houses.join(", ") || "none"}
                  </span>
                )}
              </div>

              {groundTruth && (
                <div className="answer-compare">
                  <div>
                    <h4>Model answer</h4>
                    <div className="chip-row">
                      {(result.normalized?.reachable_houses || []).map((h) => (
                        <span className="chip" key={`ai-${h}`}>{h}</span>
                      ))}
                      {(result.normalized?.reachable_houses || []).length === 0 && <span className="muted">none</span>}
                    </div>
                  </div>
                  <div>
                    <h4>Ground truth</h4>
                    <div className="chip-row">
                      {groundTruth.reachable_houses.map((h) => (
                        <span className="chip truth" key={`gt-${h}`}>{h}</span>
                      ))}
                      {groundTruth.reachable_houses.length === 0 && <span className="muted">none</span>}
                    </div>
                  </div>
                </div>
              )}

              {metrics.per_house && Object.keys(metrics.per_house).length > 0 && (
                <table className="house-table">
                  <thead>
                    <tr>
                      <th>House</th>
                      <th>Model says reachable</th>
                      <th>Correct?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(metrics.per_house).map(([house, ok]) => (
                      <tr key={house}>
                        <td>{house}</td>
                        <td>{result.normalized?.reachable_houses?.includes(house) ? "Yes" : "No"}</td>
                        <td>{ok ? "✅" : "❌"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
          <details>
            <summary>Raw response and normalized output</summary>
            <pre className="code-block">{JSON.stringify(result, null, 2)}</pre>
          </details>
        </div>
      )}
    </section>
  );
}

function PairedTab({ paired }) {
  if (!paired) {
    return (
      <section className="card">
        <h2>Paired Comparison</h2>
        <p className="muted">Generate a paired map from the Generate tab first.</p>
      </section>
    );
  }

  const added = (paired.ground_truth_b || []).filter((x) => !(paired.ground_truth_a || []).includes(x));
  const removed = (paired.ground_truth_a || []).filter((x) => !(paired.ground_truth_b || []).includes(x));

  return (
    <section className="card">
      <h2>Paired Comparison</h2>
      <p>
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
      <img src={BASE + imageUrl} alt={title} className="map-image" />
      <p><strong>Reachable houses:</strong> {(houses || []).join(", ") || "none"}</p>
    </div>
  );
}

function AnalyticsTab() {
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
        <button onClick={() => {
            setLoading(true);
            analytics().then(setData).finally(() => setLoading(false));
          }} disabled={loading}>{loading ? "Loading…" : "Refresh"}</button>
      </div>
      {summary.length > 0 && (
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
      {data && (
        <details>
          <summary>Raw analytics JSON</summary>
          <pre className="code-block">{JSON.stringify(data, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}

import { useMemo, useState } from "react";
import { BASE, generateMap, generatePaired, getTask, revealGT } from "../api";
import { useApp } from "../state/app-context";
import CityExplorer from "../components/city/CityExplorer";
import {
  CityOutline,
  CopyButton,
  EmptyState,
  ErrorState,
  Field,
  HouseChips,
  LoadingState,
  NextStep,
  PageHeader,
  Panel,
  QuestionText,
  Segmented,
} from "../components/ui";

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

const difficultyOptions = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const gridDefaults = { easy: "5×5", medium: "7×7", hard: "9×9" };

export default function TaskFactory({ page, onNavigate }) {
  const { task, setTask, setPaired, refreshTasks, notify, error, setError, busy, setBusy } =
    useApp();
  const [cfg, setCfg] = useState(initialConfig);
  const [truth, setTruth] = useState(null);
  const [revealed, setRevealed] = useState(false);

  const update = (key, value) => setCfg((prev) => ({ ...prev, [key]: value }));

  const body = () => ({
    ...cfg,
    seed: cfg.seed === "" ? undefined : Number(cfg.seed),
    grid_rows: cfg.grid_rows === "" ? undefined : Number(cfg.grid_rows),
    grid_cols: cfg.grid_cols === "" ? undefined : Number(cfg.grid_cols),
  });

  const run = async (fn, message) => {
    setBusy(true);
    setError("");
    try {
      const result = await fn();
      if (message) notify(message);
      return result;
    } catch (e) {
      setError(e?.message || String(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const generate = () =>
    run(async () => {
      const res = await generateMap(body());
      const loaded = await getTask(res.task_id);
      setTask({
        ...loaded,
        image_url: res.image_url || `/api/flood/image/${res.task_id}`,
        question: res.question,
      });
      setTruth(null);
      setRevealed(false);
      await refreshTasks();
      return true;
    }, "Task generated");

  const pair = async () => {
    const res = await run(async () => {
      const result = await generatePaired(body());
      setPaired(result);
      await refreshTasks();
      return result;
    }, "Counterfactual pair generated");
    if (res) onNavigate("counterfactuals");
  };

  const reveal = async () => {
    if (!task) return;
    if (revealed) {
      setRevealed(false);
      setTruth(null);
      return;
    }
    try {
      const res = await revealGT(task.task_id);
      setTruth(res.ground_truth);
      setRevealed(true);
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const facts = useMemo(() => {
    const scene = task?.scene;
    if (!scene) return [];
    const roads = scene.roads || [];
    const flooded = roads.filter((road) => road.type === "flooded" || road.status === "flooded").length;
    const bridges = roads.filter((road) => road.is_bridge).length;
    const closed = roads.filter(
      (road) => road.type === "closed_bridge" || road.status === "closed",
    ).length;
    const riverCount = scene.rivers?.length || 0;
    return [
      `${scene.houses?.length || 0} houses`,
      `${bridges} bridge spans${closed ? ` · ${closed} closed` : ""}`,
      `${flooded} flooded road segments`,
      `${riverCount} river ${riverCount === 1 ? "band" : "bands"}`,
    ];
  }, [task]);

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={generate} disabled={busy}>
            {busy ? "Generating…" : "Generate task"}
          </button>
        }
      />

      <div className="factory-grid">
        <div className="factory-settings">
        <Panel title="City settings">
          <div className="field">
            <span className="field-label">Difficulty</span>
            <Segmented
              label="Difficulty"
              options={difficultyOptions}
              value={cfg.difficulty}
              onChange={(value) => update("difficulty", value)}
              disabled={busy}
            />
            <p className="field-help">
              Sets the default grid size to {gridDefaults[cfg.difficulty]}.
            </p>
          </div>

          <Field label="Houses">
            <div className="slider-row">
              <input
                className="slider"
                type="range"
                min="1"
                max="14"
                value={cfg.num_houses}
                onChange={(e) => update("num_houses", Number(e.target.value))}
                disabled={busy}
                aria-label="Houses"
              />
              <span className="slider-value">{cfg.num_houses}</span>
            </div>
          </Field>

          <Field label="Open bridges">
            <div className="slider-row">
              <input
                className="slider"
                type="range"
                min="0"
                max="8"
                value={cfg.num_bridges}
                onChange={(e) => update("num_bridges", Number(e.target.value))}
                disabled={busy}
                aria-label="Open bridges"
              />
              <span className="slider-value">{cfg.num_bridges}</span>
            </div>
          </Field>

          <Field label="Flooded roads">
            <div className="slider-row">
              <input
                className="slider"
                type="range"
                min="0"
                max="12"
                value={cfg.num_flooded}
                onChange={(e) => update("num_flooded", Number(e.target.value))}
                disabled={busy}
                aria-label="Flooded roads"
              />
              <span className="slider-value">{cfg.num_flooded}</span>
            </div>
          </Field>

          <p className="field-help">Houses and bridges are targets; flooded roads leave the graph.</p>

          <details className="advanced">
            <summary>Advanced</summary>
            <div style={{ display: "grid", gap: 12 }}>
              <Field label="Seed" htmlFor="seed">
                <input
                  id="seed"
                  className="input"
                  type="number"
                  value={cfg.seed}
                  onChange={(e) => update("seed", e.target.value)}
                  placeholder="Random if empty"
                  disabled={busy}
                />
              </Field>
              <Field label="Grid rows" htmlFor="grid-rows">
                <input
                  id="grid-rows"
                  className="input"
                  type="number"
                  min="3"
                  value={cfg.grid_rows}
                  onChange={(e) => update("grid_rows", e.target.value)}
                  placeholder="Default by difficulty"
                  disabled={busy}
                />
              </Field>
              <Field label="Grid columns" htmlFor="grid-cols">
                <input
                  id="grid-cols"
                  className="input"
                  type="number"
                  min="3"
                  value={cfg.grid_cols}
                  onChange={(e) => update("grid_cols", e.target.value)}
                  placeholder="Default by difficulty"
                  disabled={busy}
                />
              </Field>
              <Field label="Rotation" htmlFor="rotation">
                <select
                  id="rotation"
                  className="select"
                  value={cfg.rotation}
                  onChange={(e) => update("rotation", e.target.value)}
                  disabled={busy}
                >
                  <option value={0}>0°</option>
                  <option value={90}>90°</option>
                  <option value={180}>180°</option>
                  <option value={270}>270°</option>
                </select>
              </Field>
              <Field label="Label density" htmlFor="label-density">
                <select
                  id="label-density"
                  className="select"
                  value={cfg.label_density}
                  onChange={(e) => update("label_density", e.target.value)}
                  disabled={busy}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </div>
          </details>
          <button type="button" className="btn ghost" onClick={pair} disabled={busy}>
            Generate paired maps
          </button>
        </Panel>
        </div>

        <div className="factory-stage">
        <Panel title="City explorer">
          {task ? (
            <>
              <CityExplorer
                scene={task.scene}
                taskId={task.task_id}
                imageUrl={BASE + (task.image_url || `/api/flood/image/${task.task_id}`)}
              />
              {busy ? (
                <LoadingState label="Generating a city…" />
              ) : null}
            </>
          ) : busy ? (
            <LoadingState label="Generating a city…" />
          ) : (
            <EmptyState
              title="Your city will appear here"
              visual={<CityOutline />}
              action={
                <button type="button" className="btn primary" onClick={generate}>
                  Generate a city
                </button>
              }
            />
          )}
          {error ? <ErrorState detail={error} onRetry={generate} /> : null}
        </Panel>
        </div>

        <div className="factory-side">
        <Panel title="Task and evidence">
          {task ? (
            <>
              <QuestionText question={task.question} />
              <div className="chip-row" style={{ marginTop: 10 }}>
                <span className="chip">{task.difficulty}</span>
                {task.seed !== undefined ? <span className="chip">seed {task.seed}</span> : null}
                <span className="chip warn">Verification: in development</span>
              </div>

              <div style={{ marginTop: 12 }}>
                <p className="tiny">Visible facts from the scene</p>
                <ul className="plain-list" style={{ marginTop: 6 }}>
                  {facts.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
              </div>

              <div className="button-row" style={{ marginTop: 12 }}>
                <button type="button" className="btn small" onClick={reveal} disabled={busy}>
                  {revealed ? "Hide answer" : "Reveal answer"}
                </button>
              </div>

              {truth ? (
                <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                  <HouseChips
                    title="Reachable houses"
                    houses={truth.reachable_houses || []}
                    tone="correct"
                    emptyText="No house is reachable."
                  />
                  <HouseChips
                    title="Unreachable houses"
                    houses={truth.unreachable_houses || []}
                    tone="invalid"
                    emptyText="Every house is reachable."
                  />
                </div>
              ) : null}

              <details>
                <summary>Model prompt</summary>
                <p className="muted">{task.question}</p>
                <CopyButton text={task.question} label="Copy prompt" />
              </details>
            </>
          ) : (
            <p className="muted">Generate a city to see its question.</p>
          )}
        </Panel>
        </div>
      </div>

      <NextStep step={page.next} />
    </>
  );
}

import { useEffect, useState } from "react";
import { evaluate, revealGT } from "../api";
import { useApp } from "../state/app-context";
import {
  EmptyState,
  ErrorState,
  Field,
  HouseChips,
  LoadingState,
  MetricBar,
  NextStep,
  PageHeader,
  Panel,
  useCopy,
} from "../components/ui";

export default function Arena({ page, onNavigate }) {
  const { tasks, task } = useApp();
  const [taskId, setTaskId] = useState(task?.task_id || "");
  const [model, setModel] = useState("");
  const [result, setResult] = useState(null);
  const [truth, setTruth] = useState(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState("");
  const [copied, copy] = useCopy();

  useEffect(() => {
    if (task?.task_id) setTaskId(task.task_id);
  }, [task?.task_id]);

  const run = async () => {
    if (!taskId) return;
    setRunning(true);
    setFailure("");
    setTruth(null);
    try {
      const res = await evaluate(taskId, model || undefined);
      setResult(res);
      try {
        const groundTruth = await revealGT(taskId);
        setTruth(groundTruth.ground_truth);
      } catch {
        setTruth(null);
      }
    } catch (e) {
      setFailure(e?.message || String(e));
      setResult(null);
    } finally {
      setRunning(false);
    }
  };

  const metrics = result?.metrics || {};
  const modelHouses = result?.normalized?.reachable_houses || [];
  const truthHouses = truth?.reachable_houses || [];
  const correct = modelHouses.filter((house) => truthHouses.includes(house));
  const missed = truthHouses.filter((house) => !modelHouses.includes(house));
  const invalid = modelHouses.filter((house) => !truthHouses.includes(house));

  const verdict =
    result?.status === "error"
      ? "Error"
      : result?.status === "unavailable"
        ? "Unavailable"
        : metrics.exact_set_accuracy === 1
          ? "Exact"
          : metrics.true_positives > 0
            ? "Partial"
            : "Wrong";

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={run} disabled={running || !taskId}>
            {running ? "Running…" : "Run evaluation"}
          </button>
        }
      />

      <Panel title="Choose a task and a model">
        <div className="two-col">
          <Field label="Task" htmlFor="arena-task" help="Choose a task or enter its ID.">
            <input
              id="arena-task"
              className="input"
              list="arena-task-options"
              value={taskId}
              onChange={(event) => setTaskId(event.target.value)}
              placeholder="Task ID"
              disabled={running}
            />
            <datalist id="arena-task-options">
              {tasks.slice(0, 200).map((item) => (
                <option key={item.task_id} value={item.task_id} />
              ))}
            </datalist>
          </Field>
          <Field
            label="Model"
            htmlFor="arena-model"
            help="Optional. Uses the default model when blank."
          >
            <input
              id="arena-model"
              className="input"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="default model"
              disabled={running}
            />
          </Field>
        </div>
        {task?.task_id && taskId !== task.task_id ? (
          <div className="button-row" style={{ marginTop: 10 }}>
            <button type="button" className="btn small ghost" onClick={() => setTaskId(task.task_id)}>
              Use selected task
            </button>
          </div>
        ) : null}
      </Panel>

      {failure ? <ErrorState title="Evaluation could not run" detail={failure} onRetry={run} /> : null}
      {running ? (
        <Panel title="Evaluation">
          <LoadingState label="Sending the map and question to the model…" />
        </Panel>
      ) : null}

      {!running && result ? (
        <Panel title="Result" note={`${result.model_name || "unknown model"}`}>
          <div className="chip-row">
            <span className={`badge ${result.status === "ok" ? "ok" : "warn"}`}>{result.status}</span>
            {result.latency_ms ? <span className="badge">{Math.round(result.latency_ms)} ms</span> : null}
            <span className={`badge ${verdict === "Exact" ? "ok" : "warn"}`}>{verdict}</span>
          </div>
          {result.error ? <p className="muted" style={{ marginTop: 8 }}>{result.error}</p> : null}

          {result.status === "ok" ? (
            <>
              <div className="metrics-grid" style={{ marginTop: 12 }}>
                <MetricBar label="Exact set" value={metrics.exact_set_accuracy} />
                <MetricBar label="Precision" value={metrics.precision} />
                <MetricBar label="Recall" value={metrics.recall} />
                <MetricBar label="F1" value={metrics.f1} />
              </div>
              <div className="comparison" style={{ marginTop: 12 }}>
                <HouseChips title="Correct" houses={correct} tone="correct" emptyText="None" />
                <HouseChips title="Missed" houses={missed} tone="missed" emptyText="None" />
                <HouseChips title="Invalid or extra" houses={invalid} tone="invalid" emptyText="None" />
              </div>
            </>
          ) : null}

          <div className="button-row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn small ghost"
              onClick={() => copy(JSON.stringify(result, null, 2))}
            >
              {copied ? "Copied" : "Copy raw result"}
            </button>
            <button type="button" className="btn small ghost" onClick={() => onNavigate("failures")}>
              Explore failures
            </button>
          </div>

          <details style={{ marginTop: 12 }}>
            <summary>Raw response and normalised output</summary>
            <pre className="code-block" style={{ marginTop: 8 }}>{JSON.stringify(result, null, 2)}</pre>
          </details>
        </Panel>
      ) : null}

      {!running && !result && !failure ? (
        <Panel title="Result">
          <EmptyState title="No evaluation yet">
            <p className="muted">
              Choose a task to see how the model answers.
            </p>
          </EmptyState>
        </Panel>
      ) : null}

      <NextStep step={page.next} />
    </>
  );
}

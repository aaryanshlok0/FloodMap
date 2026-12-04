import { useState } from "react";
import { ArrowDownLeft, ArrowRightLeft, ArrowUpRight } from "lucide-react";
import { BASE, generatePaired } from "../api";
import { useApp } from "../state/app-context";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MapFrame,
  NextStep,
  PageHeader,
  Panel,
  QuestionText,
  Segmented,
} from "../components/ui";

const difficultyOptions = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

export default function Counterfactuals({ page }) {
  const { paired, setPaired, refreshTasks, busy, setBusy, notify, error, setError } = useApp();
  const [difficulty, setDifficulty] = useState("medium");

  const generate = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await generatePaired({ difficulty });
      setPaired(res);
      await refreshTasks();
      notify("Counterfactual pair generated");
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const added = paired
    ? (paired.ground_truth_b || []).filter((house) => !(paired.ground_truth_a || []).includes(house))
    : [];
  const removed = paired
    ? (paired.ground_truth_a || []).filter((house) => !(paired.ground_truth_b || []).includes(house))
    : [];

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={generate} disabled={busy}>
            {busy ? "Generating…" : "Generate a pair"}
          </button>
        }
      />

      <Panel title="Pair settings">
        <div>
          <span className="field-label">Difficulty</span>
          <Segmented
            label="Difficulty"
            options={difficultyOptions}
            value={difficulty}
            onChange={setDifficulty}
            disabled={busy}
          />
          <p className="field-help">The generator chooses one road whose closure changes the answer.</p>
        </div>
      </Panel>

      {error ? <ErrorState detail={error} onRetry={generate} /> : null}

      {paired ? (
        <Panel
          title="Before and after"
          note={`Changed road ${paired.changed_edge_id} (${paired.original_status} → ${paired.modified_status})`}
        >
          <QuestionText question={paired.question} />
          <div className="two-col" style={{ marginTop: 12 }}>
            <div>
              <div className="panel-head" style={{ marginBottom: 8 }}>
                <h3>Before</h3>
                <span className="badge ok">road open</span>
              </div>
              <MapFrame src={BASE + paired.image_a_url} alt="Map before the closure" />
              <div className="chip-row" style={{ marginTop: 8 }}>
                {(paired.ground_truth_a || []).map((house) => (
                  <span key={house} className="chip ok">
                    {house}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="panel-head" style={{ marginBottom: 8 }}>
                <h3>After</h3>
                <span className="badge warn">road blocked</span>
              </div>
              <MapFrame src={BASE + paired.image_b_url} alt="Map after the closure" />
              <div className="chip-row" style={{ marginTop: 8 }}>
                {(paired.ground_truth_b || []).map((house) => (
                  <span key={house} className="chip ok">
                    {house}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="stat-row" style={{ marginTop: 14 }}>
            <div className="stat">
              <span className="stat-icon"><ArrowRightLeft size={16} aria-hidden="true" /></span>
              <span className="stat-label">Changed road</span>
              <span className="stat-value" style={{ fontSize: "1rem", wordBreak: "break-word" }}>
                {paired.changed_edge_id}
              </span>
            </div>
            <div className="stat">
              <span className="stat-icon"><ArrowDownLeft size={16} aria-hidden="true" /></span>
              <span className="stat-label">Lost access</span>
              <span className="stat-value" style={{ fontSize: "1rem" }}>
                {removed.length ? removed.join(", ") : "none"}
              </span>
            </div>
            <div className="stat">
              <span className="stat-icon"><ArrowUpRight size={16} aria-hidden="true" /></span>
              <span className="stat-label">Gained access</span>
              <span className="stat-value" style={{ fontSize: "1rem" }}>
                {added.length ? added.join(", ") : "none"}
              </span>
            </div>
          </div>
        </Panel>
      ) : busy ? (
        <Panel title="Before and after">
          <LoadingState label="Generating a pair…" />
        </Panel>
      ) : (
        <Panel title="Before and after">
          <EmptyState
            title="No pair generated yet"
            action={
              <button type="button" className="btn primary" onClick={generate}>
                Generate a pair
              </button>
            }
          >
            <p className="muted">
              Generate a pair to see the two maps.
            </p>
          </EmptyState>
        </Panel>
      )}

      <NextStep step={page.next} />
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { BASE, getTask, revealGT } from "../api";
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

const filters = [
  { value: "all", label: "All" },
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

export default function Registry({ page, onNavigate }) {
  const {
    tasks,
    tasksBusy,
    tasksError,
    refreshTasks,
    task,
    setTask,
    focusTaskId,
    setFocusTaskId,
  } = useApp();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(task || null);
  const [truth, setTruth] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [opening, setOpening] = useState("");
  const [detailError, setDetailError] = useState("");
  const detailPanel = useRef(null);
  const scrollToDetail = useRef(false);

  useEffect(() => {
    if (!scrollToDetail.current) return;
    scrollToDetail.current = false;
    detailPanel.current?.scrollIntoView({ block: "nearest" });
  }, [detail]);

  useEffect(() => {
    if (!focusTaskId) return;
    setFocusTaskId("");
    open(focusTaskId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTaskId]);

  const rows = tasks.filter((item) => {
    const matchesFilter = filter === "all" || String(item.difficulty || "") === filter;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      item.task_id.toLowerCase().includes(query) ||
      String(item.difficulty || "").toLowerCase().includes(query) ||
      String(item.question_type || "").toLowerCase().includes(query);
    return matchesFilter && matchesSearch;
  });

  const open = async (id) => {
    setOpening(id);
    setDetailError("");
    setTruth(null);
    setRevealed(false);
    try {
      const loaded = await getTask(id);
      scrollToDetail.current = true;
      setDetail(loaded);
      setTask(loaded);
    } catch (e) {
      setDetailError(e?.message || String(e));
    } finally {
      setOpening("");
    }
  };

  const toggleAnswer = async () => {
    if (!detail) return;
    if (revealed) {
      setRevealed(false);
      setTruth(null);
      return;
    }
    try {
      const res = await revealGT(detail.task_id);
      setTruth(res.ground_truth);
      setRevealed(true);
    } catch (e) {
      setDetailError(e?.message || String(e));
    }
  };

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={refreshTasks} disabled={tasksBusy}>
            {tasksBusy ? "Refreshing…" : "Refresh registry"}
          </button>
        }
      />

      <div className="registry-grid">
        <Panel title="Tasks in the registry" note={`${rows.length} of ${tasks.length} shown`}>
          <div className="two-col">
            <div className="field">
              <span className="field-label">Difficulty</span>
              <Segmented
                label="Filter by difficulty"
                options={filters}
                value={filter}
                onChange={setFilter}
                disabled={tasksBusy}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="registry-search">
                Search
              </label>
              <input
                id="registry-search"
                className="input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Task id, difficulty or question type"
              />
            </div>
          </div>

          {tasksBusy && tasks.length === 0 ? <LoadingState label="Loading registered tasks…" /> : null}
          {tasksError ? (
            <ErrorState
              title="The registry is unavailable"
              detail="Check the API connection and retry."
              onRetry={refreshTasks}
            />
          ) : null}

          {!tasksError && rows.length > 0 ? (
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Difficulty</th>
                    <th scope="col">Seed</th>
                    <th scope="col">Question</th>
                    <th scope="col">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 100).map((item) => (
                    <tr key={item.task_id} data-selected={detail?.task_id === item.task_id}>
                      <th scope="row" style={{ fontWeight: 600, color: "var(--text-strong)" }}>
                        {item.task_id}
                      </th>
                      <td>{item.difficulty}</td>
                      <td>{item.seed}</td>
                      <td>{item.question_type || "—"}</td>
                      <td>
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => open(item.task_id)}
                          disabled={tasksBusy}
                        >
                          {opening === item.task_id ? "Opening…" : "Open"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {!tasksError && !tasksBusy && rows.length === 0 ? (
            <div style={{ marginTop: 14 }}>
              <EmptyState
                title="No tasks match this filter"
                action={
                  <button type="button" className="btn" onClick={refreshTasks}>
                    Refresh registry
                  </button>
                }
              >
                <p className="muted">
                  Try another search or difficulty.
                </p>
              </EmptyState>
            </div>
          ) : null}
        </Panel>

        <div ref={detailPanel}>
          <Panel title="Selected task">
            {detailError ? <ErrorState title="Could not open the task" detail={detailError} /> : null}
            {detail ? (
              <div className="two-col">
                <div>
                  <MapFrame
                    src={`${BASE}/api/flood/image/${detail.task_id}`}
                    alt={`Map for ${detail.task_id}`}
                  />
                </div>
                <div>
                  <p className="tiny mono">{detail.task_id}</p>
                  <QuestionText question={detail.question} />
                  <div className="chip-row" style={{ marginTop: 10 }}>
                    <span className="chip">{detail.difficulty}</span>
                    {detail.seed !== undefined ? <span className="chip">seed {detail.seed}</span> : null}
                    {detail.scene?.houses?.length ? (
                      <span className="chip">{detail.scene.houses.length} houses</span>
                    ) : null}
                  </div>
                  <div className="button-row" style={{ marginTop: 12 }}>
                    <button type="button" className="btn small" onClick={toggleAnswer}>
                      {revealed ? "Hide ground truth" : "Reveal ground truth"}
                    </button>
                    <button type="button" className="btn small ghost" onClick={() => onNavigate("arena")}>
                      Evaluate this task
                    </button>
                  </div>
                  {truth ? <pre className="code-block" style={{ marginTop: 12 }}>{JSON.stringify(truth, null, 2)}</pre> : null}
                </div>
              </div>
            ) : (
              <EmptyState title="No task selected">
                <p className="muted">Open a task to see its map and question.</p>
              </EmptyState>
            )}
          </Panel>
        </div>
      </div>

      <NextStep step={page.next} />
    </>
  );
}

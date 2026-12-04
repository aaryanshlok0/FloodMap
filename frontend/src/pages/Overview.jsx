import { Suspense, lazy, useEffect, useState } from "react";
import {
  Database,
  Download,
  Factory,
  Gauge,
  Image as ImageIcon,
  Layers,
  Network,
  Route,
  ScanEye,
  ShieldCheck,
} from "lucide-react";
import { BASE, analytics, getTask } from "../api";
import { useApp } from "../state/app-context";
import {
  CityOutline,
  EmptyState,
  LoadingState,
  NextStep,
  Panel,
  StatusDot,
} from "../components/ui";

const CityScene = lazy(() => import("../components/city/CityScene"));

const pipelineSteps = [
  {
    id: "world",
    label: "Generate world",
    status: "Shipped",
    dot: "live",
    detail: "A seeded city of grid roads, a river, bridges and flooded roads.",
  },
  {
    id: "render",
    label: "Render map",
    status: "Shipped",
    dot: "live",
    detail: "The same scene drawn flat to an 800×800 PNG — the model's only input.",
  },
  {
    id: "compile",
    label: "Compile task",
    status: "Shipped",
    dot: "live",
    detail: "One question, answered on the road graph with NetworkX.",
  },
  {
    id: "verify",
    label: "Verify",
    status: "In development",
    dot: "planned",
    detail: "Recover the visible facts from the PNG and solve again.",
  },
  {
    id: "export",
    label: "Export",
    status: "In development",
    dot: "planned",
    detail: "Accepted-only JSONL and Parquet with a manifest and image hash.",
  },
  {
    id: "evaluate",
    label: "Evaluate",
    status: "Shipped",
    dot: "live",
    detail: "A vision model answers and the graph answer scores it.",
  },
];

const families = [
  {
    id: "routing",
    name: "Routing",
    icon: Route,
    status: "partial",
    statusLabel: "Partly available",
    purpose: "Can the ambulance reach a house?",
    templates: ["Can the ambulance reach a specific house?"],
    planned: ["Travel times", "Several vehicles"],
  },
  {
    id: "connectivity",
    name: "Connectivity",
    icon: Network,
    status: "live",
    statusLabel: "Available",
    purpose: "Which houses stay connected to the hospital?",
    templates: ["Which houses can the ambulance reach?"],
    planned: ["Minimum bridge counts"],
  },
  {
    id: "overlays",
    name: "Spatial overlays",
    icon: Layers,
    status: "planned",
    statusLabel: "In development",
    purpose: "Read house and label positions from the image.",
    templates: [],
    planned: ["Marker colour under a label", "Labels on roads or houses", "House names by colour"],
  },
  {
    id: "resources",
    name: "Resource feasibility",
    icon: Gauge,
    status: "planned",
    statusLabel: "In development",
    purpose: "Shelter capacity and travel budgets on the road graph.",
    templates: [],
    planned: ["Shared time budget", "Shelter coverage"],
  },
];

const stepIcons = {
  world: Factory,
  render: ImageIcon,
  compile: Network,
  verify: ShieldCheck,
  export: Download,
  evaluate: ScanEye,
};

export default function Overview({ page, onNavigate }) {
  const { tasks, task, tasksBusy, tasksError } = useApp();
  const [stats, setStats] = useState(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [heroCity, setHeroCity] = useState(null);
  const [heroFailed, setHeroFailed] = useState(false);
  const [stepId, setStepId] = useState("world");
  const [familyId, setFamilyId] = useState("routing");
  const [tour, setTour] = useState(null);

  useEffect(() => {
    let active = true;
    analytics()
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {
        if (active) setStatsFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const request = task?.scene
      ? Promise.resolve({ scene: task.scene, taskId: task.task_id })
      : tasks[0]
        ? getTask(tasks[0].task_id).then((loaded) => ({
            scene: loaded.scene,
            taskId: loaded.task_id,
          }))
        : Promise.resolve(null);

    request
      .then((city) => {
        if (!active) return;
        setHeroCity(city);
        setHeroFailed(false);
      })
      .catch(() => {
        if (active) setHeroFailed(true);
      });

    return () => {
      active = false;
    };
  }, [tasks, task]);

  const step = pipelineSteps.find((item) => item.id === stepId) || pipelineSteps[0];
  const family = families.find((item) => item.id === familyId) || families[0];
  const StepIcon = stepIcons[step.id] || Factory;

  const startTour = () => {
    setTour(0);
    setStepId(pipelineSteps[0].id);
    document.getElementById("pipeline")?.scrollIntoView({ block: "start" });
  };

  const tourNext = () => {
    const next = (tour ?? 0) + 1;
    if (next >= pipelineSteps.length) {
      setTour(null);
      return;
    }
    setTour(next);
    setStepId(pipelineSteps[next].id);
  };

  const tourBack = () => {
    if (!tour) return;
    const previous = tour - 1;
    setTour(previous);
    setStepId(pipelineSteps[previous].id);
  };

  return (
    <>
      <section className="hero-panel">
        <div className="hero-copy">
          <h1>{page.label}</h1>
          <p>{page.purpose}</p>
          <div className="hero-actions">
            <button type="button" className="btn primary" onClick={() => onNavigate("factory")}>
              Generate a city
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                document.getElementById("pipeline")?.scrollIntoView({ block: "start" })
              }
            >
              Watch how it works
            </button>
          </div>
        </div>
        <div className="hero-stage">
          {heroCity ? (
            <>
              <Suspense fallback={<LoadingState label="Loading the city…" />}>
                <CityScene
                  scene={heroCity.scene}
                  height={310}
                  autoRotate
                  interactive={false}
                  fallbackSrc={BASE + "/api/flood/image/" + heroCity.taskId}
                  caption="Model input (PNG)"
                />
              </Suspense>
              <p className="tiny">
                Task <span className="mono">{heroCity.taskId}</span>
              </p>
            </>
          ) : tasksBusy ? (
            <LoadingState label="Loading a registered city…" />
          ) : (
            <EmptyState
              title={heroFailed || tasksError ? "City preview unavailable" : "Your city will appear here"}
              visual={<CityOutline />}
            >
              <p className="muted">
                {heroFailed || tasksError
                  ? "The preview needs a connection to the API."
                  : "Generate a city to explore it."}
              </p>
            </EmptyState>
          )}
        </div>
      </section>

      <Panel
        title="How a task is made"
        actions={
          <div className="button-row">
            <span className="status-legend">
              <span><StatusDot status="live" label="Shipped" /> Shipped</span>
              <span><StatusDot status="planned" label="In development" /> In development</span>
            </span>
            <button type="button" className="btn small ghost" onClick={startTour}>
              Take the tour
            </button>
          </div>
        }
      >
        <div id="pipeline">
          <div className="flow-track">
            {pipelineSteps.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className="flow-step"
                aria-pressed={stepId === item.id}
                onClick={() => {
                  setStepId(item.id);
                  setTour(null);
                }}
              >
                <span className="flow-index" aria-hidden="true">{index + 1}</span>
                <span className="flow-body">
                  <strong>{item.label}</strong>
                  <span className="flow-status">
                    <StatusDot status={item.dot} label={item.status} />
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="flow-notes">
            <span className="flow-reject">Rejected answers → audit records (planned)</span>
            <span>Model errors → new tasks (planned)</span>
          </div>

          <div className="step-detail" style={{ marginTop: 10 }}>
            <h3>
              <StepIcon size={16} aria-hidden="true" className="step-icon" />
              {step.label}
            </h3>
            <p className="muted">{step.detail}</p>
            {tour !== null ? (
              <div className="tour-bar">
                <span>Step {tour + 1} of {pipelineSteps.length}</span>
                <div className="button-row">
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={tourBack}
                    disabled={tour === 0}
                  >
                    Back
                  </button>
                  <button type="button" className="btn small" onClick={tourNext}>
                    {tour + 1 === pipelineSteps.length ? "Finish" : "Next"}
                  </button>
                  <button type="button" className="btn small ghost" onClick={() => setTour(null)}>
                    Stop
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel title="Question families" actions={<span className="muted">Available and planned</span>}>
        <div className="family-grid">
          {families.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="family-card"
                aria-pressed={familyId === item.id}
                onClick={() => setFamilyId(item.id)}
              >
                <span className="family-head">
                  <span className="family-name">
                    <Icon size={16} aria-hidden="true" />
                    {item.name}
                  </span>
                  <StatusDot status={item.status} label={item.statusLabel} />
                </span>
              </button>
            );
          })}
        </div>

        <div className="family-detail" style={{ marginTop: 12 }}>
          <h3>{family.name}</h3>
          <p className="muted">{family.purpose}</p>
          <ul className="plain-list">
            {family.templates.map((template) => (
              <li key={template}>{template}</li>
            ))}
            {family.templates.length === 0 ? (
              <li className="muted">No template is wired for this group yet.</li>
            ) : null}
          </ul>
          {family.planned.length ? (
            <div className="chip-row">
              {family.planned.map((item) => (
                <span key={item} className="chip warn">{item}</span>
              ))}
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel title="Live from the registry" note="Totals from the API">
        <div className="stat-row">
          <div className="stat">
            <span className="stat-icon"><Database size={16} aria-hidden="true" /></span>
            <span className="stat-label">Registered tasks</span>
            <span className="stat-value">{stats ? stats.total_maps ?? 0 : "—"}</span>
          </div>
          <div className="stat">
            <span className="stat-icon"><ScanEye size={16} aria-hidden="true" /></span>
            <span className="stat-label">Stored evaluations</span>
            <span className="stat-value">{stats ? stats.total_evaluations ?? 0 : "—"}</span>
          </div>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          {statsFailed
            ? "The registry is unreachable. Start the API on port 8000, then reload."
            : stats
              ? `${tasks.length} task${tasks.length === 1 ? "" : "s"} in the current registry listing.`
              : "Loading registry numbers…"}
        </p>
      </Panel>

      <NextStep step={page.next} />
    </>
  );
}

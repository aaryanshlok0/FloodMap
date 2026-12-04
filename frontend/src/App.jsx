import { useCallback, useEffect, useState } from "react";
import "./styles/app.css";
import Shell from "./components/Shell";
import { AppProvider } from "./state/app-context";
import Overview from "./pages/Overview";
import TaskFactory from "./pages/TaskFactory";
import Counterfactuals from "./pages/Counterfactuals";
import Registry from "./pages/Registry";
import Arena from "./pages/Arena";
import Verification from "./pages/Verification";
import StressLab from "./pages/StressLab";
import Failures from "./pages/Failures";
import Exports from "./pages/Exports";
import System from "./pages/System";

const pages = [
  {
    id: "factory",
    label: "Task Factory",
    group: "Create",
    status: "live",
    statusLabel: "Live",
    purpose:
      "Build a flood-rescue map and a question about road access.",
    next: { page: "verification", label: "Review verification" },
    Component: TaskFactory,
  },
  {
    id: "counterfactuals",
    label: "Counterfactuals",
    group: "Create",
    status: "partial",
    statusLabel: "Partly available",
    purpose:
      "Compare the same task before and after a road floods.",
    next: { page: "verification", label: "Review verification" },
    Component: Counterfactuals,
  },
  {
    id: "verification",
    label: "Verification",
    group: "Check",
    status: "planned",
    statusLabel: "In development",
    purpose:
      "See how a map would be checked before acceptance.",
    next: { page: "registry", label: "Browse the dataset registry" },
    Component: Verification,
  },
  {
    id: "failures",
    label: "Failure Explorer",
    group: "Check",
    status: "planned",
    statusLabel: "In development",
    purpose:
      "Preview how model errors can be grouped.",
    next: { page: "exports", label: "Preview exports" },
    Component: Failures,
  },
  {
    id: "stress",
    label: "Stress Lab",
    group: "Check",
    status: "planned",
    statusLabel: "In development",
    purpose:
      "Preview tests that change one part of a map.",
    next: { page: "failures", label: "Explore failures" },
    Component: StressLab,
  },
  {
    id: "registry",
    label: "Dataset Registry",
    group: "Data",
    status: "live",
    statusLabel: "Live",
    purpose:
      "Browse generated maps, questions, and answers.",
    next: { page: "arena", label: "Evaluate a model on a task" },
    Component: Registry,
  },
  {
    id: "arena",
    label: "Model Arena",
    group: "Data",
    status: "live",
    statusLabel: "Live",
    purpose:
      "Test a vision model on a map and question.",
    next: { page: "failures", label: "Explore failures" },
    Component: Arena,
  },
  {
    id: "exports",
    label: "Exports",
    group: "Data",
    status: "planned",
    statusLabel: "In development",
    purpose:
      "Preview how accepted tasks would be packaged.",
    next: { page: "overview", label: "Return to the overview" },
    Component: Exports,
  },
  {
    id: "overview",
    label: "Overview",
    group: "System",
    status: "live",
    statusLabel: "Live",
    purpose:
      "Build flood-rescue maps and test how vision models reason about them.",
    next: { page: "factory", label: "Generate a city" },
    Component: Overview,
  },
  {
    id: "system",
    label: "System",
    group: "System",
    status: "partial",
    statusLabel: "Partly available",
    purpose:
      "Check API and model provider status.",
    next: { page: "overview", label: "Back to the overview" },
    Component: System,
  },
];

const pageIds = pages.map((item) => item.id);

function readHash() {
  const id = window.location.hash.replace(/^#\/?/, "");
  return pageIds.includes(id) ? id : "overview";
}

export default function App() {
  const [route, setRoute] = useState(readHash);

  const navigate = useCallback((id) => {
    if (!pageIds.includes(id)) return;
    const hash = `#/${id}`;
    if (window.location.hash === hash) {
      window.scrollTo(0, 0);
      return;
    }
    window.location.hash = hash;
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const page = pages.find((item) => item.id === route) || pages[0];
  const Current = page.Component;

  useEffect(() => {
    document.title = `${page.label} · AtlasForge`;
  }, [page.label]);

  return (
    <AppProvider>
      <Shell pages={pages} page={page}>
        <Current page={page} onNavigate={navigate} />
      </Shell>
    </AppProvider>
  );
}

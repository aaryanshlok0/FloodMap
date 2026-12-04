import { Image, ScanLine, ShieldCheck, Waypoints } from "lucide-react";
import DevelopPage from "../components/DevelopPage";

const steps = [
  [Image, "Read the PNG"],
  [ScanLine, "Recover visible facts"],
  [Waypoints, "Solve independently"],
  [ShieldCheck, "Decide acceptance"],
];

export default function Verification({ page, onNavigate }) {
  return (
    <DevelopPage
      page={page}
      onNavigate={onNavigate}
      action={{ label: "Generate a task", page: "factory" }}
      steps={steps}
      available="Today, answers come from the generated road graph."
    />
  );
}

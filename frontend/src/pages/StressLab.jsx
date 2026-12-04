import { GitCompareArrows, Image, ListChecks } from "lucide-react";
import DevelopPage from "../components/DevelopPage";

const steps = [
  [Image, "Choose a map"],
  [GitCompareArrows, "Apply a change"],
  [ListChecks, "Check the outcome"],
];

export default function StressLab({ page, onNavigate }) {
  return (
    <DevelopPage
      page={page}
      onNavigate={onNavigate}
      action={{ label: "Generate a pair", page: "counterfactuals" }}
      steps={steps}
      available="You can already compare two maps with one road flooded."
    />
  );
}

import { ClipboardList, ListFilter, Search } from "lucide-react";
import DevelopPage from "../components/DevelopPage";

const steps = [
  [ClipboardList, "Load evaluations"],
  [ListFilter, "Group failures"],
  [Search, "Inspect a mismatch"],
];

export default function Failures({ page, onNavigate }) {
  return (
    <DevelopPage
      page={page}
      onNavigate={onNavigate}
      action={{ label: "Run an evaluation", page: "arena" }}
      steps={steps}
      available="Stored evaluations already include responses, scores, and recorded errors."
    />
  );
}

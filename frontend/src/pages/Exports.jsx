import { CheckSquare, Download, FileJson } from "lucide-react";
import DevelopPage from "../components/DevelopPage";

const steps = [
  [CheckSquare, "Select accepted tasks"],
  [FileJson, "Choose a format"],
  [Download, "Review and download"],
];

export default function Exports({ page, onNavigate }) {
  return (
    <DevelopPage
      page={page}
      onNavigate={onNavigate}
      action={{ label: "Browse tasks", page: "registry" }}
      steps={steps}
      available="Individual maps are available in the registry."
    />
  );
}

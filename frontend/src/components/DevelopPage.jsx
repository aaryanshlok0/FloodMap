import { ArrowRight } from "lucide-react";
import { NextStep, PageHeader, Panel } from "./ui";

export default function DevelopPage({ page, onNavigate, action, steps, available }) {
  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={() => onNavigate(action.page)}>
            {action.label}
          </button>
        }
      />

      <Panel title="Planned workflow">
        <ol className="preview-flow">
          {steps.map(([Icon, label], index) => (
            <li key={label}>
              <div className="preview-node">
                <Icon size={25} strokeWidth={1.75} aria-hidden="true" />
                <strong>{label}</strong>
              </div>
              {index < steps.length - 1 ? <ArrowRight className="preview-arrow" size={18} aria-hidden="true" /> : null}
            </li>
          ))}
        </ol>
        <p className="preview-caption">{available}</p>
      </Panel>

      <NextStep step={page.next} />
    </>
  );
}

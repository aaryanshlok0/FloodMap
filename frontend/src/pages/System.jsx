import { useEffect, useState } from "react";
import { Database, ScanEye, Server } from "lucide-react";
import { models } from "../api";
import { ErrorState, NextStep, PageHeader, Panel, StatusDot } from "../components/ui";

function providerHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export default function System({ page }) {
  const [system, setSystem] = useState({ status: "checking" });

  async function check() {
    setSystem({ status: "checking" });
    try {
      setSystem({ status: "reachable", provider: await models() });
    } catch {
      setSystem({ status: "unreachable" });
    }
  }

  useEffect(() => {
    check();
  }, []);

  const { provider, status } = system;
  const checking = status === "checking";
  const reachable = status === "reachable";
  const services = [
    [Server, "API", checking ? "Checking" : reachable ? "Reachable" : "Unreachable", reachable ? "live" : "planned"],
    [Database, "Database", "Health check unavailable", "planned"],
    [ScanEye, "Model provider", provider ? provider.configured ? "Configured" : "Unavailable" : "Unknown", provider?.configured ? "live" : "planned"],
  ];

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <button type="button" className="btn primary" onClick={check} disabled={checking}>
            {checking ? "Checking…" : "Check API"}
          </button>
        }
      />

      <Panel title="Service status">
        <ul className="service-grid" aria-live="polite">
          {services.map(([Icon, label, text, tone]) => (
            <li className="service-tile" key={label}>
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
              <h3>{label}</h3>
              <span className="status-line"><StatusDot status={tone} />{text}</span>
            </li>
          ))}
        </ul>
        {status === "unreachable" ? <ErrorState title="The API did not respond" /> : null}
        {provider ? (
          <details className="service-details">
            <summary>Provider configuration</summary>
            <dl>
              <dt>Default model</dt>
              <dd>{provider.default_model || "Unavailable"}</dd>
              <dt>Provider host</dt>
              <dd>{providerHost(provider.base_url) || "Unavailable"}</dd>
            </dl>
          </details>
        ) : null}
      </Panel>

      <NextStep step={page.next} />
    </>
  );
}

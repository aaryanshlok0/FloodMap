import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CircleAlert, Inbox, LoaderCircle } from "lucide-react";

export function StatusDot({ status = "live", label }) {
  return (
    <span
      className={`status-dot ${status}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

export function Term({ children, tip }) {
  return (
    <span className="term" tabIndex={0} data-tip={tip}>
      {children}
      <span className="sr-only"> ({tip})</span>
    </span>
  );
}

export function PageHeader({ page, actions }) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        <div className="page-title-row">
          <h1>{page.label}</h1>
          {page.status !== "live" ? (
            <span className="status-line"><StatusDot status={page.status} />{page.statusLabel}</span>
          ) : null}
        </div>
        <p className="page-purpose">{page.purpose}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function NextStep({ step }) {
  if (!step) return null;
  return (
    <a className="next-step" href={`#/${step.page}`}>
      <div>
        <span className="next-step-label">Next step</span>
        <strong>{step.label}</strong>
      </div>
      <ArrowRight size={20} aria-hidden="true" />
    </a>
  );
}

export function Panel({ title, note, actions, children }) {
  return (
    <section className="panel">
      {title ? (
        <div className="panel-head">
          <h2>{title}</h2>
          {actions || (note ? <span className="muted">{note}</span> : null)}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function CityOutline() {
  return (
    <svg className="city-outline" viewBox="0 0 184 100" aria-hidden="true">
      <rect x="2" y="2" width="180" height="96" rx="12" fill="var(--steel-soft)" stroke="var(--steel-line)" />
      <path d="M2 57c38-21 67 24 109 11 28-9 41-36 71-29v18c-25-5-36 22-68 29C66 97 38 53 2 75z" fill="var(--steel)" />
      <path d="M29 20h126M29 40h126M29 81h126M44 13v79M92 13v79M140 13v79" fill="none" stroke="var(--steel-ink)" strokeWidth="1.6" />
      <path d="M44 48v20M92 57v30M140 50v27" stroke="var(--primary-ink)" strokeWidth="5" strokeLinecap="round" />
      <rect x="53" y="23" width="14" height="11" rx="2" fill="var(--cream)" stroke="var(--gate)" />
      <rect x="111" y="24" width="16" height="12" rx="2" fill="var(--primary)" stroke="var(--primary-ink)" />
      <circle cx="153" cy="81" r="4" fill="var(--action)" />
    </svg>
  );
}

export function EmptyState({ title = "Nothing here yet", action, visual, children }) {
  return (
    <div className="empty-state">
      {visual || <span className="state-icon"><Inbox size={20} aria-hidden="true" /></span>}
      <h3>{title}</h3>
      {children}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", detail, onRetry }) {
  return (
    <div className="error-state" role="alert">
      <span className="state-icon"><CircleAlert size={20} aria-hidden="true" /></span>
      <h3>{title}</h3>
      {detail ? <p className="muted">{detail}</p> : null}
      {onRetry ? (
        <button type="button" className="btn small" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }) {
  return (
    <div className="loading-state" role="status">
      <span className="loading-line">
        <LoaderCircle className="spinner" size={18} aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}

export function QuestionText({ question }) {
  return <p className="question-text">{question?.split(" Respond with JSON: ")[0]}</p>;
}

export function Segmented({ options, value, onChange, label, disabled }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`seg ${value === option.value ? "active" : ""}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          disabled={disabled}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, htmlFor, help, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {help ? <p className="field-help">{help}</p> : null}
    </div>
  );
}

export function useCopy() {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }, []);

  return [copied, copy];
}

export function CopyButton({ text, label = "Copy" }) {
  const [copied, copy] = useCopy();
  return (
    <button type="button" className="btn small ghost" onClick={() => copy(text)}>
      {copied ? "Copied" : label}
    </button>
  );
}

export function MapFrame({ src, alt }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button type="button" className="map-frame" onClick={() => setOpen(true)} aria-label={`Enlarge ${alt}`}>
        <img src={src} alt={alt} />
        <span className="map-hint">Click to enlarge</span>
      </button>
      {open ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
        >
          <div className="modal-content" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="btn small modal-close" onClick={() => setOpen(false)}>
              Close
            </button>
            <img src={src} alt={alt} />
          </div>
        </div>
      ) : null}
    </>
  );
}

export function MetricBar({ label, value }) {
  const numeric = typeof value === "number" ? Math.max(0, Math.min(1, value)) : null;
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <span className="metric-value">{numeric === null ? "—" : numeric.toFixed(3)}</span>
      <div className="bar" aria-hidden="true">
        <div className="bar-fill" style={{ width: `${numeric === null ? 0 : numeric * 100}%` }} />
      </div>
    </div>
  );
}

export function HouseChips({ title, houses, tone, emptyText }) {
  return (
    <div className={`comparison-group ${tone}`}>
      <h4>{title}</h4>
      <div className="chip-row">
        {houses.length > 0 ? (
          houses.map((house) => (
            <span className={`chip ${tone}`} key={`${tone}-${house}`}>
              {house}
            </span>
          ))
        ) : (
          <span className="muted">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

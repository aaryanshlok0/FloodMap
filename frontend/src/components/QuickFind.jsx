import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useApp } from "../state/app-context";

export default function QuickFind({ pages }) {
  const { tasks, setFocusTaskId } = useApp();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const taskHits = q
    ? tasks.filter((task) => String(task.task_id).toLowerCase().includes(q)).slice(0, 5)
    : [];
  const pageHits = q
    ? pages
        .filter((page) => `${page.label} ${page.purpose}`.toLowerCase().includes(q))
        .slice(0, 4)
    : [];

  const close = () => {
    setQuery("");
    setOpen(false);
  };

  const goPage = (id) => {
    inputRef.current?.blur();
    window.location.hash = `#/${id}`;
    close();
  };

  const goTask = (id) => {
    inputRef.current?.blur();
    setFocusTaskId(id);
    if (window.location.hash !== "#/registry") window.location.hash = "#/registry";
    close();
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      close();
      inputRef.current?.blur();
    }
    if (event.key === "Enter") {
      if (taskHits[0]) goTask(taskHits[0].task_id);
      else if (pageHits[0]) goPage(pageHits[0].id);
    }
  };

  return (
    <div className="quick-find" ref={wrapRef} role="search">
      <Search size={15} aria-hidden="true" className="quick-find-icon" />
      <input
        ref={inputRef}
        className="quick-find-input"
        type="search"
        value={query}
        placeholder="Find a task or page  /"
        aria-label="Find a task or page"
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {query ? (
        <button type="button" className="quick-find-clear" aria-label="Clear search" onClick={close}>
          <X size={14} aria-hidden="true" />
        </button>
      ) : null}
      {open && q ? (
        <div className="quick-results" aria-label="Search results">
          {taskHits.map((task) => (
            <button
              key={task.task_id}
              type="button"
              className="quick-hit"
              onClick={() => goTask(task.task_id)}
            >
              <span className="quick-hit-label mono">{task.task_id}</span>
              <span className="quick-hit-meta">
                {task.difficulty} · {task.question_type || "task"}
              </span>
            </button>
          ))}
          {pageHits.map((page) => (
            <button
              key={page.id}
              type="button"
              className="quick-hit"
              onClick={() => goPage(page.id)}
            >
              <span className="quick-hit-label">{page.label}</span>
              <span className="quick-hit-meta">
                {page.group} · {page.statusLabel}
              </span>
            </button>
          ))}
          {taskHits.length + pageHits.length === 0 ? (
            <p className="quick-empty">No page or task matches “{query.trim()}”.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

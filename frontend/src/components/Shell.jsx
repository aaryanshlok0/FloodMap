import { useEffect, useRef, useState } from "react";
import {
  Activity, ArrowDownToLine, Box, ChevronRight, Database, Ellipsis, FlaskConical,
  GitCompareArrows, Layers, LayoutDashboard, ListFilter, Menu, PanelLeftClose,
  PanelLeftOpen, ScanEye, ShieldCheck, X,
} from "lucide-react";
import { StatusDot } from "./ui";
import QuickFind from "./QuickFind";
import { useApp } from "../state/app-context";

const STORAGE_KEY = "atlasforge.sidebar.collapsed";
const sections = ["Create", "Check", "Data"];
const secondaryPages = ["stress", "failures", "system"];
const pageIcons = {
  overview: LayoutDashboard,
  factory: Box,
  counterfactuals: GitCompareArrows,
  verification: ShieldCheck,
  failures: ListFilter,
  stress: FlaskConical,
  registry: Database,
  arena: ScanEye,
  exports: ArrowDownToLine,
  system: Activity,
};

function Brand({ onClick }) {
  return (
    <a className="brand" href="#/overview" aria-label="AtlasForge Overview" onClick={onClick}>
      <span className="brand-mark" aria-hidden="true"><Layers size={22} /></span>
      <strong className="brand-text">AtlasForge</strong>
    </a>
  );
}

function NavigationItem({ item, current, onNavigate }) {
  const Icon = pageIcons[item.id];
  const label = item.status === "live" ? item.label : item.label + " (" + item.statusLabel + ")";
  return (
    <a
      href={"#/" + item.id}
      className="nav-link"
      aria-current={item.id === current ? "page" : undefined}
      aria-label={label}
      title={label}
      onClick={onNavigate}
    >
      <Icon className="nav-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
      <span className="nav-label">{item.label}</span>
      {item.status !== "live" ? <span className="nav-status" aria-hidden="true" /> : null}
    </a>
  );
}

function SectionNav({ pages, current, onNavigate }) {
  const overview = pages.find((item) => item.id === "overview");
  const more = pages.filter((item) => secondaryPages.includes(item.id));
  const moreActive = secondaryPages.includes(current);

  return (
    <nav className="side-nav" aria-label="Pages">
      <NavigationItem item={overview} current={current} onNavigate={onNavigate} />
      {sections.map((section) => (
        <div className="nav-group" key={section}>
          <p className="nav-group-label">{section}</p>
          {pages.filter((item) => item.group === section && !secondaryPages.includes(item.id)).map((item) => (
            <NavigationItem key={item.id} item={item} current={current} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
      <details className="nav-more" key={moreActive ? "selected" : "unselected"} open={moreActive || undefined}>
        <summary className="nav-link" aria-label="More tools" title="More tools">
          <Ellipsis className="nav-icon" size={19} aria-hidden="true" />
          <span className="nav-label">More tools</span>
          <ChevronRight className="nav-chevron" size={15} aria-hidden="true" />
        </summary>
        <div className="nav-group">
          {more.map((item) => (
            <NavigationItem key={item.id} item={item} current={current} onNavigate={onNavigate} />
          ))}
        </div>
      </details>
    </nav>
  );
}

export default function Shell({ pages, page, children }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const menu = useRef(null);
  const main = useRef(null);
  const { task, provider, toast } = useApp();

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // The sidebar still works when browser storage is unavailable.
    }
  }, [collapsed]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const closeOnDesktop = (event) => {
      if (event.matches) menu.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [page.id]);

  const closeMenu = () => menu.current?.close();
  const openMenu = () => {
    menu.current.showModal();
    setMobileOpen(true);
  };
  const skipToMain = (event) => {
    event.preventDefault();
    main.current.focus();
    main.current.scrollIntoView({ block: "start" });
  };
  const providerLabel = provider === null
    ? "Checking provider"
    : provider.configured
      ? "Provider configured"
      : "Provider unavailable";
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main" onClick={skipToMain}>Skip to content</a>

      <aside className="sidebar" aria-label="AtlasForge navigation">
        <Brand />
        <SectionNav pages={pages} current={page.id} />
        <div className="side-foot">
          <button
            type="button"
            className="side-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((value) => !value)}
          >
            <CollapseIcon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
          </button>
        </div>
      </aside>

      <dialog
        ref={menu}
        className="mobile-menu"
        id="page-menu"
        aria-label="AtlasForge navigation"
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <div className="mobile-menu-body">
          <div className="mobile-menu-head">
            <Brand onClick={closeMenu} />
            <button type="button" className="icon-btn" onClick={closeMenu} aria-label="Close menu">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <SectionNav pages={pages} current={page.id} onNavigate={closeMenu} />
        </div>
      </dialog>

      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn mobile-toggle"
            aria-label="Open menu"
            aria-controls="page-menu"
            aria-expanded={mobileOpen}
            onClick={openMenu}
          >
            <Menu size={20} aria-hidden="true" />
          </button>

          <nav className="crumbs" aria-label="Breadcrumb">
            <ol>
              {page.id !== "overview" && page.group !== page.label ? (
                <li className="crumb-section">{page.group}</li>
              ) : null}
              <li aria-current="page">
                {page.id !== "overview" ? <ChevronRight size={15} aria-hidden="true" /> : null}
                {page.label}
              </li>
            </ol>
          </nav>

          <div className="topbar-right">
            <QuickFind pages={pages} />
            {task?.task_id ? (
              <a
                className="chip-btn"
                href="#/registry"
                title={`Selected task ${task.task_id}`}
                aria-label={`Open selected task ${task.task_id} in Dataset Registry`}
              >
                <Box size={15} aria-hidden="true" />
                <span>{task.task_id}</span>
              </a>
            ) : null}
            {page.id === "arena" ? (
              <a className="conn" href="#/system">
                <StatusDot status={provider?.configured ? "live" : "planned"} />
                {providerLabel}
              </a>
            ) : null}
          </div>
        </header>

        <main id="main" className="main" tabIndex={-1} ref={main} key={page.id}>
          {children}
        </main>
      </div>

      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
  );
}

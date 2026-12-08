"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  FileText,
  FlaskConical,
  ArrowUp,
  ChevronLeft,
  Download,
  Folder,
  LogOut,
  MessageSquare,
  Mic,
  Moon,
  Network,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  PlayCircle,
  Sun,
  X,
  Activity as ActivityIcon,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { useRuntimeConfig } from "@/lib/config/use-config";
import type { Lab, RunMode, UiEvent } from "@/lib/lab/schema";
import { RequestPanel } from "./RequestPanel";
import { TimelinePanel } from "./TimelinePanel";
import { TopBar, type ConnectionState } from "./TopBar";
import { LogDrawer } from "./LogDrawer";
import { ReportDialog } from "./ReportDialog";
import { LabsDialog } from "./LabsDialog";
import { MarkdownLite } from "./MarkdownLite";
import { ActivityPanel } from "./ActivityPanel";
import { TopologyCanvas } from "../topology/TopologyCanvas";
import { artifactSrc } from "@/lib/lab/url";

const TERMINAL = new Set(["run.ok", "run.error", "run.cancelled"]);

export function Workspace() {
  const { modelLabel, modelTitle } = useRuntimeConfig();
  const [labs, setLabs] = useState<Lab[]>([]);
  const [lab, setLab] = useState<Lab | null>(null);
  const [events, setEvents] = useState<UiEvent[]>([]);
  const [streamText, setStreamText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<RunMode>("plan");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opencode, setOpencode] = useState<ConnectionState>({ status: "unknown" });
  const [packetTracer, setPacketTracer] = useState<ConnectionState>({ status: "unknown" });
  const [checking, setChecking] = useState(false);
  const [bridgeText, setBridgeText] = useState<string | undefined>(undefined);
  const [logOpen, setLogOpen] = useState(false);
  const [labsOpen, setLabsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [left, setLeft] = useState(360);
  const [right, setRight] = useState(380);
  const [contextTab, setContextTab] = useState<"activity" | "labs" | "artifacts">("activity");
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [contextCollapsed, setContextCollapsed] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const pending = useRef<UiEvent[]>([]);
  const flushTimer = useRef<number | null>(null);
  const labIdRef = useRef<string | null>(null);
  const dragging = useRef<"left" | "right" | null>(null);

  const refreshLab = useCallback(async (id: string) => {
    const response = await fetch(`/api/labs/${id}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { lab: Lab; events: UiEvent[] };
    if (labIdRef.current !== id) return;
    setLab(data.lab);
    setLabs((current) =>
      current.map((item) => (item.id === id ? data.lab : item)),
    );
    if (data.lab.status !== "running") setRunning(false);
  }, []);

  const flush = useCallback(() => {
    flushTimer.current = null;
    const batch = pending.current;
    pending.current = [];
    if (batch.length === 0) return;

    setEvents((previous) => {
      const map = new Map<number, UiEvent>();
      for (const event of previous) map.set(event.seq, event);
      for (const event of batch) map.set(event.seq, event);
      return [...map.values()].sort((a, b) => a.seq - b.seq);
    });

    if (batch.some((event) => event.type === "run.start")) {
      setRunning(true);
      setStreamText("");
    }
    const delta = batch
      .filter((event) => event.type === "text")
      .map((event) => event.text ?? "")
      .join("");
    if (delta) setStreamText((previous) => (previous + delta).slice(-4_000));
    if (batch.some((event) => event.type === "lab.update")) {
      const id = labIdRef.current;
      if (id) void refreshLab(id);
    }
    if (batch.some((event) => TERMINAL.has(event.type))) {
      setRunning(false);
      setStreamText("");
      const id = labIdRef.current;
      if (id) void refreshLab(id);
    }
  }, [refreshLab]);

  const enqueue = useCallback(
    (event: UiEvent) => {
      pending.current.push(event);
      if (flushTimer.current === null) {
        flushTimer.current = window.setTimeout(flush, 40);
      }
    },
    [flush],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [health, labsResponse] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }).then((response) => response.json()),
        fetch("/api/labs", { cache: "no-store" }).then((response) => response.json()),
      ]);
      if (cancelled) return;
      if (health?.opencode?.ok) {
        setOpencode({ status: "ok", detail: `v${health.opencode.version}` });
      } else {
        setOpencode({
          status: "error",
          detail: health?.opencode?.error ?? en.errors.opencode,
        });
      }
      const list = (labsResponse?.labs ?? []) as Lab[];
      setLabs(list);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);

  useEffect(() => {
    const id = lab?.id;
    if (!id) return;
    labIdRef.current = id;

    const source = new EventSource(`/api/labs/${id}/stream`);
    source.onmessage = (message) => {
      try {
        enqueue(JSON.parse(message.data) as UiEvent);
      } catch {
        // ignore malformed frame
      }
    };
    return () => {
      source.close();
      if (flushTimer.current !== null) {
        window.clearTimeout(flushTimer.current);
        flushTimer.current = null;
      }
    };
  }, [lab?.id, enqueue]);

  useEffect(() => {
    labIdRef.current = lab?.id ?? null;
  }, [lab?.id]);

  const openLab = useCallback(
    async (next: Lab, closeLabs = true) => {
      if (closeLabs) setLabsOpen(false);
      setLab(next);
      labIdRef.current = next.id;
      setPrompt(next.prompt);
      setMode(next.mode);
      setEvents([]); setStreamText("");
      setReport("");
      setRunning(next.status === "running");
      const response = await fetch(`/api/labs/${next.id}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { lab: Lab; events: UiEvent[] };
      if (labIdRef.current !== next.id) return;
      setLab(data.lab);
      setLabs((current) =>
        current.map((item) => (item.id === next.id ? data.lab : item)),
      );
      setEvents(data.events ?? []);
      setRunning(data.lab.status === "running");
    },
    [],
  );

  const startRun = useCallback(
    async (id: string, runMode: RunMode) => {
      const response = await fetch(`/api/labs/${id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: runMode, prompt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      if (data.lab) setLab(data.lab);
      setRunning(true);
    },
    [prompt],
  );

  const onRun = useCallback(async () => {
    if (busy || running) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await fetch("/api/labs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, mode }),
      });
      const data = await created.json();
      if (!created.ok) throw new Error(data.error ?? en.errors.invalidInput);
      const next = data.lab as Lab;
      setLabs((current) => [next, ...current]);
      setLab(next);
      labIdRef.current = next.id;
      setEvents([]); setStreamText("");
      setReport("");
      await startRun(next.id, mode);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : en.errors.generic);
    } finally {
      setBusy(false);
    }
  }, [busy, mode, prompt, running, startRun]);

  const onLogout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login");
  }, []);

  const onCancel = useCallback(async () => {
    if (!lab) return;
    await fetch(`/api/labs/${lab.id}/interrupt`, { method: "POST" }).catch(() => undefined);
    setNotice(en.request.interruptRequested);
  }, [lab]);

  const onCheck = useCallback(async () => {
    setChecking(true);
    setPacketTracer({ status: "checking" });
    try {
      const response = await fetch("/api/pt/status", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? en.errors.pt);
      if (typeof data.text === "string") setBridgeText(data.text);
      setPacketTracer(
        data.ok
          ? { status: "ok", detail: en.topbar.connected }
          : { status: "error", detail: en.topbar.disconnected },
      );
    } catch (error) {
      setPacketTracer({
        status: "error",
        detail: error instanceof Error ? error.message : en.errors.pt,
      });
    } finally {
      setChecking(false);
    }
  }, []);

  const onPktExport = useCallback(async () => {
    if (!lab) return;
    setExporting(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/labs/${lab.id}/export`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Packet Tracer export failed.");
      await refreshLab(lab.id);
      setNotice(`${en.exportPkt.successPrefix} ${data.artifact?.name ?? lab.id + ".pkt"}`);
      if (data.path) {
        window.open(`/api/labs/${lab.id}/artifacts/${encodeURIComponent(data.path)}`, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Packet Tracer export failed.");
    } finally {
      setExporting(false);
    }
  }, [lab, refreshLab]);

  const onExport = useCallback(async () => {
    if (!lab) return;
    setReportOpen(true);
    setReportLoading(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}/report`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      setReport(data.markdown);
      await refreshLab(lab.id);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : en.errors.generic);
      setReport("");
    } finally {
      setReportLoading(false);
    }
  }, [lab, refreshLab]);

  const onDemo = useCallback(async () => {
    try {
      setLabsOpen(false);
      const response = await fetch("/api/demo", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      const demo = data.lab as Lab;
      setLabs((current) => [demo, ...current]);
      await openLab(demo);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : en.errors.generic);
    }
  }, [openLab]);

  const toggleTheme = useCallback(() => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("packetpilot-theme", next);
    } catch {
      // storage unavailable
    }
  }, []);

  const beginResize = (side: "left" | "right") => (event: ReactPointerEvent) => {
    event.preventDefault();
    dragging.current = side;
    const startX = event.clientX;
    const startLeft = left;
    const startRight = right;

    const move = (moveEvent: PointerEvent) => {
      if (side === "left") {
        const delta = moveEvent.clientX - startX;
        setLeft(Math.min(520, Math.max(280, startLeft + delta)));
      } else {
        const delta = startX - moveEvent.clientX;
        setRight(Math.min(560, Math.max(300, startRight + delta)));
      }
    };
    const up = () => {
      dragging.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="studio-app" data-sidebar={leftCollapsed ? "collapsed" : "open"} data-context={contextCollapsed ? "collapsed" : "open"}>
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <span className="studio-brand-mark"><Network size={17} /></span>
          <span className="studio-brand-name">{PRODUCT_NAME}</span>
          <button type="button" className="studio-icon-btn sidebar-collapse" title={en.studio.collapseSidebar} onClick={() => setLeftCollapsed((value) => !value)}>
            <ChevronLeft size={15} />
          </button>
        </div>

        <button type="button" className="studio-new-chat" title={en.studio.newChat} onClick={() => { setLab(null); labIdRef.current = null; setPrompt(""); setEvents([]); setStreamText(""); }}>
          <Plus size={15} />
          <span>{en.studio.newChat}</span>
        </button>

        <button type="button" className="studio-nav-button" title={en.studio.search} onClick={() => setLabsOpen(true)}>
          <Search size={15} />
          <span>{en.studio.search}</span>
        </button>

        <nav className="studio-navigation" aria-label={en.studio.navigation}>
          <button type="button" className="studio-nav-item active" title={en.studio.agentStudio} onClick={() => setLab(null)}><MessageSquare size={16} /><span>{en.studio.agentStudio}</span><SlidersHorizontal size={13} /></button>
          <button type="button" className="studio-nav-item" title={en.studio.labLibrary} onClick={() => setLabsOpen(true)}><Folder size={16} /><span>{en.studio.labLibrary}</span></button>
        </nav>

        <div className="studio-recents">
          <span>{en.studio.recents}</span>
          {labs.slice(0, 5).map((item) => (
            <button type="button" key={item.id} onClick={() => void openLab(item)} title={item.title}>{item.title}</button>
          ))}
        </div>

        <div className="studio-sidebar-footer">
          <button type="button" className="studio-nav-item" title={en.studio.settings} onClick={() => window.location.assign("/app/settings")}><Settings size={16} /><span>{en.studio.settings}</span></button>
          <button type="button" className="studio-profile" onClick={onLogout} title={en.studio.logout}>
            <span className="studio-avatar">AD</span>
            <span><strong>{en.studio.administrator}</strong><small>{en.studio.localWorkspace}</small></span>
            <LogOut size={14} />
          </button>
        </div>
      </aside>

      <main className="studio-main">
        <header className="studio-topbar">
          <span className="studio-status-dot" data-state={opencode.status === "ok" ? "ok" : opencode.status === "error" ? "err" : "warn"} />
          <span>{opencode.status === "ok" ? `OpenCode ${opencode.detail}` : en.topbar.opencode}</span>
          <span className="studio-status-separator" />
          <span className="studio-status-dot" data-state={packetTracer.status === "ok" ? "ok" : packetTracer.status === "error" ? "err" : "warn"} />
          <button type="button" className="studio-status-button" onClick={onCheck} disabled={checking}>{packetTracer.status === "ok" ? en.topbar.connected : en.topbar.check}</button>
          <span className="studio-topbar-spacer" />
          <button
            type="button"
            className="studio-icon-btn"
            title={theme === "light" ? en.topbar.switchToDark : en.topbar.switchToLight}
            aria-label={theme === "light" ? en.topbar.switchToDark : en.topbar.switchToLight}
            onClick={toggleTheme}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          </button>
          <button type="button" className="studio-export-button" onClick={onPktExport} disabled={!lab || lab.demo || exporting || lab.status !== "deployed"}><Download size={14} />{exporting ? en.exportPkt.running : en.exportPkt.idle}</button>
        </header>

        <section className="studio-chat">
          {!lab ? (
            <div className="studio-empty-state">
              <h1>{en.studio.emptyTitle}</h1>
              <p>{en.studio.emptySubtitle}</p>
            </div>
          ) : (
            <div className="studio-conversation">
              <div className="studio-conversation-title">
                <div><strong>{lab.title}</strong><span>{en.labs.status[lab.status]}</span></div>
                <button type="button" onClick={onExport} disabled={!lab}><FileText size={14} />{en.report.export}</button>
              </div>
              <div className="studio-chat-feed">
                <div className="studio-user-message">{lab.prompt}</div>
                {running && streamText.trim() ? (
                  <div className="studio-assistant-message" data-live="true">
                    <MarkdownLite text={streamText.trim()} />
                  </div>
                ) : lab.summary ? (
                  <div className="studio-assistant-message">
                    {lab.demo ? en.report.recordedDemoDisclaimer : <MarkdownLite text={lab.summary} />}
                  </div>
                ) : null}
                {lab.plan ? <div className="studio-plan-preview"><TopologyCanvas plan={lab.plan} templates={en.templates} onPickTemplate={(text) => setPrompt(text)} /></div> : null}
              </div>
            </div>
          )}

          <div className="studio-composer-wrap">
            {running ? <div className="studio-run-state"><span className="studio-status-dot" data-state="warn" />{en.request.running}</div> : null}
            <form className="studio-composer" onSubmit={(event) => { event.preventDefault(); if (prompt.trim()) void onRun(); }}>
              <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={en.studio.composerPlaceholder} rows={2} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (prompt.trim()) void onRun(); } }} />
              <div className="studio-composer-actions">
                <span className="studio-mode-picker"><button type="button" data-active={mode === "plan"} onClick={() => setMode("plan")}>{en.request.planOnly}</button><button type="button" data-active={mode === "deploy"} onClick={() => setMode("deploy")}>{en.request.deploy}</button></span>
                <button type="button" className="studio-icon-btn" disabled title={en.studio.options}><SlidersHorizontal size={15} /></button>
                <button type="button" className="studio-model-button" disabled title={modelTitle}>{modelLabel}</button>
                <button type="button" className="studio-icon-btn" disabled title={en.studio.voiceUnavailable}><Mic size={15} /></button>
                <button type="submit" className="studio-send-button" disabled={!prompt.trim() || busy || running}><ArrowUp size={16} /></button>
              </div>
            </form>
            {!lab ? (
              <div className="studio-suggestions">
                {en.templates.slice(0, 5).map((template) => <button type="button" key={template.id} onClick={() => setPrompt(template.text)}>{template.name}</button>)}
              </div>
            ) : null}
          </div>
        </section>
      </main>

      <aside className="studio-context">
        <div className="studio-context-head"><strong>{en.activity.title}</strong><button type="button" className="studio-icon-btn" onClick={() => setContextCollapsed((value) => !value)}><SlidersHorizontal size={15} /></button></div>
        <div className="studio-context-tabs">
          <button type="button" data-active={contextTab === "activity"} onClick={() => setContextTab("activity")}><ActivityIcon size={14} />{en.activity.title}</button>
          <button type="button" data-active={contextTab === "labs"} onClick={() => setContextTab("labs")}><Network size={14} />{en.studio.labs}</button>
          <button type="button" data-active={contextTab === "artifacts"} onClick={() => setContextTab("artifacts")}><Download size={14} />{en.studio.artifacts}</button>
        </div>
        <div className="studio-context-body">
          {contextTab === "activity" ? (
            <ActivityPanel
              lab={lab}
              events={events}
              running={running}
              opencode={opencode}
              packetTracer={packetTracer}
              bridgeText={bridgeText}
              checking={checking}
              onCheck={onCheck}
              onExport={onExport}
              onPktExport={onPktExport}
              exporting={exporting}
              reportLoading={reportLoading}
            />
          ) : null}
          {contextTab === "labs" ? (
            labs.length ? labs.map((item) => <button type="button" className="studio-context-item studio-context-lab" key={item.id} onClick={() => void openLab(item)}><Network size={15} /><span><strong>{item.title}</strong><small>{en.labs.status[item.status]} {" · "} {item.id}</small></span></button>) : <div className="studio-context-empty"><Network size={26} /><strong>{en.studio.noLabs}</strong><span>{en.studio.noLabsHint}</span></div>
          ) : null}
          {contextTab === "artifacts" ? (
            lab?.artifacts.length ? lab.artifacts.map((artifact) => <a className="studio-context-item" key={artifact.file} href={artifactSrc(lab.id, artifact.file)} target="_blank"><FileText size={15} /><span><strong>{artifact.name}</strong><small>{Math.max(1, Math.round(artifact.bytes / 1024))} KB</small></span></a>) : <div className="studio-context-empty"><FileText size={26} /><strong>{en.studio.noArtifacts}</strong><span>{en.studio.noArtifactsHint}</span></div>
          ) : null}
        </div>
      </aside>

      <ReportDialog
        open={reportOpen}
        markdown={report}
        lab={lab}
        loading={reportLoading}
        onClose={() => setReportOpen(false)}
      />
      <LabsDialog
        open={labsOpen}
        labs={labs}
        onOpenLab={(next) => void openLab(next)}
        onDemo={onDemo}
        onClose={() => setLabsOpen(false)}
      />

      {notice ? (
        <div
          role="status"
          style={{
            position: "fixed",
            left: "50%",
            bottom: 22,
            transform: "translateX(-50%)",
            zIndex: 60,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 12px",
            border: "1px solid var(--border-strong)",
            borderRadius: 8,
            background: "var(--surface)",
            boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
            fontSize: 12,
          }}
        >
          {notice}
          <button type="button" className="icon-btn" aria-label={en.report.close} onClick={() => setNotice(null)}>
            <X size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

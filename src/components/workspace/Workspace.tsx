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
  MessageSquare,
  Moon,
  PlayCircle,
  Sun,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab, RunMode, UiEvent } from "@/lib/lab/schema";
import { RequestPanel } from "./RequestPanel";
import { TimelinePanel } from "./TimelinePanel";
import { TopBar, type ConnectionState } from "./TopBar";
import { LogDrawer } from "./LogDrawer";
import { ReportDialog } from "./ReportDialog";
import { LabsDialog } from "./LabsDialog";
import { TopologyCanvas } from "../topology/TopologyCanvas";

const TERMINAL = new Set(["run.ok", "run.error", "run.cancelled"]);

function fromLab(lab: Lab | null): ConnectionState {
  if (!lab?.checks.bridge) return { status: "unknown" };
  return lab.checks.bridge.ok
    ? { status: "ok", detail: en.topbar.connected }
    : { status: "error", detail: en.topbar.disconnected };
}

export function Workspace() {
  const [labs, setLabs] = useState<Lab[]>([]);
  const [lab, setLab] = useState<Lab | null>(null);
  const [events, setEvents] = useState<UiEvent[]>([]);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<RunMode>("plan");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opencode, setOpencode] = useState<ConnectionState>({ status: "unknown" });
  const [packetTracer, setPacketTracer] = useState<ConnectionState>({ status: "unknown" });
  const [checking, setChecking] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [labsOpen, setLabsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [left, setLeft] = useState(360);
  const [right, setRight] = useState(380);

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
    setPacketTracer(fromLab(data.lab));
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

    if (batch.some((event) => event.type === "run.start")) setRunning(true);
    if (batch.some((event) => TERMINAL.has(event.type))) {
      setRunning(false);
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
      if (list.length > 0) void openLab(list[0], false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      setEvents([]);
      setReport("");
      setRunning(next.status === "running");
      setPacketTracer(fromLab(next));
      const response = await fetch(`/api/labs/${next.id}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { lab: Lab; events: UiEvent[] };
      if (labIdRef.current !== next.id) return;
      setLab(data.lab);
      setEvents(data.events ?? []);
      setPacketTracer(fromLab(data.lab));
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
      setEvents([]);
      setReport("");
      await startRun(next.id, mode);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : en.errors.generic);
    } finally {
      setBusy(false);
    }
  }, [busy, mode, prompt, running, startRun]);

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

  const onExport = useCallback(async () => {
    if (!lab) return;
    setReportOpen(true);
    setReportLoading(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}/report`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      setReport(data.markdown);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : en.errors.generic);
      setReport("");
    } finally {
      setReportLoading(false);
    }
  }, [lab]);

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
    try {
      localStorage.setItem("packetpilot-theme", next);
    } catch {
      // storage unavailable
    }
    setLeft((value) => value);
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
    <div className="app">
      <aside className="rail">
        <div className="rail-brand" title={en.appName}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <rect x="1.5" y="1.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3" />
            <rect x="9.5" y="9.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3" />
            <path d="M6.5 4H9.5V6.5" stroke="currentColor" strokeWidth="1.3" />
            <path d="M9.5 12H6.5V9.5" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </div>
        <button type="button" className="rail-btn" data-active="true" title={en.nav.requests}>
          <MessageSquare size={16} />
        </button>
        <button
          type="button"
          className="rail-btn"
          title={en.nav.labs}
          onClick={() => setLabsOpen(true)}
        >
          <FlaskConical size={16} />
        </button>
        <button
          type="button"
          className="rail-btn"
          title={en.report.export}
          onClick={onExport}
          disabled={!lab}
        >
          <FileText size={16} />
        </button>
        <button type="button" className="rail-btn" title={en.demo.start} onClick={onDemo}>
          <PlayCircle size={16} />
        </button>
        <span className="rail-spacer" />
        <button type="button" className="rail-btn" title={en.topbar.theme} onClick={toggleTheme}>
          <Moon size={15} />
        </button>
      </aside>

      <div className="main">
        <TopBar
          lab={lab}
          opencode={opencode}
          packetTracer={packetTracer}
          checking={checking}
          onCheck={onCheck}
          onExport={onExport}
          onDemo={onDemo}
        />

        <div
          className="workspace"
          style={{ "--left": `${left}px`, "--right": `${right}px` } as React.CSSProperties}
        >
          <RequestPanel
            prompt={prompt}
            onPrompt={setPrompt}
            mode={mode}
            onMode={setMode}
            onRun={onRun}
            onCancel={onCancel}
            running={running}
            lab={lab}
            events={events}
            onPickTemplate={(text) => setPrompt(text)}
          />

          <div
            className="resize"
            role="separator"
            aria-orientation="vertical"
            onPointerDown={beginResize("left")}
            data-dragging={dragging.current === "left" ? "true" : "false"}
          />

          <TopologyCanvas
            plan={lab?.plan ?? null}
            templates={en.templates}
            onPickTemplate={(text) => setPrompt(text)}
          />

          <div
            className="resize"
            role="separator"
            aria-orientation="vertical"
            onPointerDown={beginResize("right")}
            data-dragging={dragging.current === "right" ? "true" : "false"}
          />

          <TimelinePanel lab={lab} events={events} onExport={onExport} />
        </div>

        <LogDrawer
          events={events}
          open={logOpen}
          onToggle={() => setLogOpen((value) => !value)}
        />
      </div>

      <ReportDialog
        open={reportOpen}
        markdown={report}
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
          <button type="button" className="icon-btn" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

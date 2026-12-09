"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Lab, RunMode, UiEvent } from "@/lib/lab/schema";
import { en } from "@/lib/i18n/en";
import { redirectToLoginIfUnauthorized } from "@/lib/workspace/session";
import { toast } from "@/lib/workspace/toast";
import { LabContext, type LabContextValue } from "./lab-context";

const TERMINAL = new Set(["run.ok", "run.error", "run.cancelled"]);

/**
 * Owns one lab: its saved data, its event stream and its run lifecycle.
 * Tabs only read from this context, so refresh/back/reload all show the same
 * saved state instead of local guesses.
 */
export function LabProvider({ id, children }: { id: string; children: ReactNode }) {
  const [lab, setLab] = useState<Lab | null>(null);
  const [events, setEvents] = useState<UiEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  const idRef = useRef(id);
  const pending = useRef<UiEvent[]>([]);
  const flushTimer = useRef<number | null>(null);

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setLoading(true);
    try {
      const response = await fetch(`/api/labs/${id}`, { cache: "no-store" });
      if (response.status === 404) {
        if (idRef.current !== id) return;
        setError("not-found");
        setLab(null);
        return;
      }
      if (await redirectToLoginIfUnauthorized(response)) return;
      if (!response.ok) throw new Error(en.workspace.states.loadFailed);
      const data = (await response.json()) as { lab: Lab; events: UiEvent[] };
      if (idRef.current !== id) return;
      setLab(data.lab);
      setEvents(data.events ?? []);
      setRunning(data.lab.status === "running");
      setError(null);
    } catch (cause) {
      if (idRef.current !== id) return;
      setError(cause instanceof Error ? cause.message : en.workspace.states.loadFailed);
    } finally {
      if (idRef.current === id) setLoading(false);
    }
  }, [id]);

  const refresh = useCallback(async () => {
    await load(false);
  }, [load]);

  useEffect(() => {
    idRef.current = id;
    setLab(null);
    setEvents([]);
    setError(null);
    setLoading(true);
    void load(true);
  }, [id, load]);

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
      void load(false);
    } else if (batch.some((event) => event.type === "lab.update")) {
      void load(false);
    }
  }, [load]);

  useEffect(() => {
    const source = new EventSource(`/api/labs/${id}/stream`);
    source.onmessage = (message) => {
      try {
        pending.current.push(JSON.parse(message.data) as UiEvent);
      } catch {
        return;
      }
      if (flushTimer.current === null) {
        flushTimer.current = window.setTimeout(flush, 40);
      }
    };
    return () => {
      source.close();
      if (flushTimer.current !== null) {
        window.clearTimeout(flushTimer.current);
        flushTimer.current = null;
      }
    };
  }, [id, flush]);

  const run = useCallback(
    async (mode: RunMode, prompt?: string) => {
      try {
        const response = await fetch(`/api/labs/${id}/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(prompt ? { mode, prompt } : { mode }),
        });
        if (await redirectToLoginIfUnauthorized(response)) return;
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? en.errors.generic);
        if (data.lab) setLab(data.lab as Lab);
        setRunning(true);
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : en.errors.generic, "error");
        throw cause;
      }
    },
    [id],
  );

  const cancel = useCallback(async () => {
    try {
      await fetch(`/api/labs/${id}/interrupt`, { method: "POST" });
      toast(en.request.interruptRequested);
    } catch {
      toast(en.errors.generic, "error");
    }
  }, [id]);

  const rename = useCallback(
    async (title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      try {
        const response = await fetch(`/api/labs/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: trimmed }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? en.errors.generic);
        setLab((current) => (current ? { ...current, title: trimmed } : current));
        toast(en.workspace.nav.renamed);
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : en.errors.generic, "error");
      }
    },
    [id],
  );

  const value = useMemo<LabContextValue>(
    () => ({
      lab,
      events,
      running,
      loading,
      error,
      logOpen,
      setLogOpen,
      refresh,
      run,
      cancel,
      rename,
    }),
    [lab, events, running, loading, error, logOpen, refresh, run, cancel, rename],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

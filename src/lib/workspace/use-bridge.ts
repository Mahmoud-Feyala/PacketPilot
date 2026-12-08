"use client";

import { useCallback, useEffect, useState } from "react";

export type BridgeState = "unknown" | "checking" | "ready" | "down";

/**
 * Live Packet Tracer availability, read from the same endpoint the connection
 * chip uses. A button that needs a live lab is enabled only on `ready`.
 */
export function useBridge(): { state: BridgeState; check: () => Promise<void> } {
  const [state, setState] = useState<BridgeState>("unknown");

  const check = useCallback(async () => {
    setState("checking");
    try {
      const response = await fetch("/api/pt/status", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      setState(response.ok && data?.ok ? "ready" : "down");
    } catch {
      setState("down");
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return { state, check };
}

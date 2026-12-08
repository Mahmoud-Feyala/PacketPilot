"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { toast } from "@/lib/workspace/toast";

export function ReportTab() {
  const { lab, refresh } = useLab();
  const [markdown, setMarkdown] = useState("");
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    if (!lab) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}/report`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.workspace.export.failed);
      setMarkdown(String(data.markdown ?? ""));
      await refresh();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.workspace.export.failed, "error");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!lab) return;
    void generate();
    // Generate once per lab visit; re-running would rewrite report.md on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("print") !== "1") return;
    if (!markdown) return;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [markdown]);

  const download = () => {
    if (!lab) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${lab.id}-report.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast(en.workspace.export.doneMarkdown);
  };

  return (
    <div className="ws-content">
      <div className="ws-report">
        <div className="ws-report-inner">
          <div className="ws-actions" style={{ marginTop: 0, marginBottom: 16 }}>
            <button type="button" className="ws-btn" data-size="sm" onClick={() => void generate()} disabled={busy}>
              {busy ? en.report.generating : en.report.export}
            </button>
            <button type="button" className="ws-btn" data-size="sm" onClick={() => window.print()}>
              <Printer size={13} />
              {en.report.savePdf}
            </button>
            <button type="button" className="ws-btn" data-size="sm" onClick={download} disabled={!markdown}>
              <Download size={13} />
              {en.report.download}
            </button>
          </div>

          {markdown ? (
            <pre className="ws-code" style={{ maxHeight: "none" }}>
              {markdown}
            </pre>
          ) : (
            <div className="ws-empty">
              <strong>{busy ? en.report.generating : en.workspace.states.noReport}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

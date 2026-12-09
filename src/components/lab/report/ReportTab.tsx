"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Images, Printer } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { toast } from "@/lib/workspace/toast";
import { markdownToHtml } from "@/lib/workspace/markdown";
import { printLabReport } from "@/lib/workspace/print";
import { cleanTitle } from "@/lib/lab/format";

export function ReportTab() {
  const { lab, refresh } = useLab();
  const [markdown, setMarkdown] = useState("");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const printFrame = useRef<HTMLIFrameElement | null>(null);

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

  // Generate once per lab visit; re-running would rewrite report.md on every
  // render. The ref also absorbs React StrictMode's double effect invocation
  // in dev: two concurrent POSTs race the store's atomic rename and one of
  // them fails with EPERM on Windows.
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!lab || startedFor.current === lab.id) return;
    startedFor.current = lab.id;
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab?.id]);

  // Drop the hidden print frame when leaving the tab.
  useEffect(
    () => () => {
      printFrame.current?.remove();
      printFrame.current = null;
    },
    [],
  );

  const html = useMemo(
    () =>
      lab
        ? markdownToHtml(markdown, { imageBase: `/api/labs/${lab.id}/artifacts/` })
        : "",
    [markdown, lab],
  );

  // The printed PDF takes its title from the document, not from the app shell.
  useEffect(() => {
    if (!lab) return;
    const previous = document.title;
    document.title = `${cleanTitle(lab.title)} — ${en.report.title}`;
    return () => {
      document.title = previous;
    };
  }, [lab]);

  /**
   * Print the standalone report document in a hidden frame instead of printing
   * the workspace. Browser print rules over a live app page are unreliable
   * (blank sheets, chrome on the page), and this document carries its own A4
   * styles, so the PDF is the same everywhere.
   */
  const printReport = () => {
    if (!lab || !markdown || printing) return;
    setPrinting(true);
    printFrame.current?.remove();
    printFrame.current = printLabReport(lab.id, en.report.savePdf, () => {
      // The document calls print() itself once its screenshots decode.
      window.setTimeout(() => setPrinting(false), 1200);
    });
    toast(en.report.pdfHint);
  };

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
            <button
              type="button"
              className="ws-btn"
              data-size="sm"
              disabled={!markdown || printing}
              onClick={() => printReport()}
            >
              <Printer size={13} />
              {printing ? en.report.preparingPdf : en.report.savePdf}
            </button>
            <button type="button" className="ws-btn" data-size="sm" onClick={download} disabled={!markdown}>
              <Download size={14} className="ws-export-icon" aria-hidden="true" />
              {en.report.download}
            </button>
          </div>

          <article className="ws-report-doc">
            <header className="ws-report-head">
              <span>
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
              <img src="/brand/glyph-white.svg" alt="" className="ws-report-brand-img ws-report-brand-on-dark" width={18} height={18} />
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
              <img src="/brand/glyph-black.svg" alt="" className="ws-report-brand-img ws-report-brand-on-light" width={18} height={18} />
              PacketPilot
            </span>
              <span>{lab?.id ?? ""}</span>
            </header>
            {markdown ? (
              <div
                className="ws-report-body"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <div className="ws-empty">
                <Images size={56} className="ws-empty-img" aria-hidden="true" />
                <strong>{busy ? en.report.generating : en.workspace.states.noReport}</strong>
              </div>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

/**
 * A self-contained printable report.
 *
 * The in-app Report tab and the saved PDF used to share one page: printing the
 * workspace meant relying on `@media print` rules hiding the real app, which
 * browsers get wrong (extra blank pages, chrome leaking into the sheet, dark
 * backgrounds). This builds a standalone document instead — no app CSS, no
 * sidebar, no tabs — so "Save PDF" always prints exactly one report.
 */

import { escapeHtml, markdownToHtml } from "../workspace/markdown";

export type PrintDocumentInput = {
  title: string;
  labId: string;
  markdown: string;
  imageBase: string;
  /** Printed under the title, e.g. "Generated 8 Dec 2026, 21:04". */
  generated?: string;
};

/** The same mark the sidebar uses, drawn inline so the PDF needs no assets. */
const MARK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="15" y="2" width="6" height="6" rx="1.5"/><rect x="3" y="16" width="6" height="6" rx="1.5"/><rect x="15" y="16" width="6" height="6" rx="1.5"/><path d="M18 8v4a2 2 0 0 1-2 2H8"/><path d="M8 14v2"/></svg>`;

const STYLES = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    color: #1a2330;
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.55;
    padding: 16mm 15mm 18mm;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  /* The report borrows the workspace identity, lightly: the same mark, the
     same accent, a thin rule. Nothing that competes with the content. */
  .doc-band {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12pt;
    margin-bottom: 5pt;
  }
  .doc-brand {
    display: flex;
    align-items: center;
    gap: 6pt;
  }
  .doc-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18pt;
    height: 18pt;
    border-radius: 5pt;
    background: #e6f4f5;
    color: #0b7d89;
  }
  .doc-mark svg { width: 10.5pt; height: 10.5pt; }
  .doc-name {
    color: #101826;
    font-size: 11pt;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .doc-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1pt;
    color: #6b7887;
    font-size: 7.5pt;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .doc-rule {
    height: 2pt;
    margin-bottom: 16pt;
    border-radius: 2pt;
    background: linear-gradient(90deg, #0b7d89 0%, #0fa3b1 38%, #8fd9e0 72%, #eef7f8 100%);
  }
  h1, h2, h3, h4 { color: #101826; line-height: 1.25; }
  h1 { margin: 0 0 12pt; font-size: 20pt; letter-spacing: -0.015em; }
  h2 {
    display: flex;
    align-items: center;
    gap: 5pt;
    margin: 18pt 0 7pt;
    padding-bottom: 3pt;
    border-bottom: 1px solid #e2e7ee;
    font-size: 13pt;
    page-break-after: avoid;
  }
  h2::before {
    content: "";
    width: 3pt;
    height: 0.78em;
    border-radius: 2pt;
    background: #0fa3b1;
  }
  h3 { margin: 12pt 0 5pt; font-size: 11pt; page-break-after: avoid; }
  h4 { margin: 10pt 0 4pt; font-size: 10pt; page-break-after: avoid; }
  p { margin: 0 0 8pt; }
  ul, ol { margin: 0 0 10pt; padding-left: 18pt; }
  li { margin: 0 0 2pt; }
  code {
    padding: 0.5pt 3pt;
    border-radius: 3px;
    background: #f1f4f8;
    color: #101826;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 9pt;
    overflow-wrap: anywhere;
  }
  pre {
    margin: 0 0 11pt;
    padding: 7pt 9pt;
    border: 1px solid #e0e6ee;
    border-radius: 3px;
    background: #f7f9fb;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 8.5pt;
    line-height: 1.45;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    /* Long running-configs must be allowed to split across pages; blocking the
       break pushes them whole to a new sheet and leaves a mostly empty one. */
    page-break-inside: auto;
  }
  pre code { padding: 0; background: transparent; font-size: inherit; }
  table {
    width: 100%;
    margin: 0 0 12pt;
    border-collapse: collapse;
    font-size: 8.5pt;
  }
  th, td {
    padding: 3.5pt 5pt;
    border: 1px solid #ccd5e0;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #eef7f8;
    border-color: #cfe3e6;
    color: #101826;
    font-weight: 600;
  }
  tr { page-break-inside: avoid; }
  .ws-md-table { overflow: visible; }
  blockquote {
    margin: 0 0 11pt;
    padding: 7pt 10pt;
    border-left: 3px solid #0fa3b1;
    background: #f3f9fa;
    color: #33414f;
  }
  blockquote p { margin: 0; }
  figure { margin: 0 0 12pt; page-break-inside: avoid; }
  img {
    max-width: 100%;
    max-height: 110mm;
    border: 1px solid #dfe5ec;
    border-radius: 3px;
    object-fit: contain;
  }
  hr { margin: 14pt 0; border: 0; border-top: 1px solid #e2e7ee; }
  a { color: #0b7d89; text-decoration: none; }
  @page { size: A4; margin: 14mm 13mm 16mm; }
  @media print {
    body { padding: 0; }
  }
`;

export function buildPrintDocument(input: PrintDocumentInput): string {
  const body = markdownToHtml(input.markdown, { imageBase: input.imageBase });
  const title = escapeHtml(input.title);
  const generated = input.generated ? escapeHtml(input.generated) : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLES}</style>
</head>
<body>
<header class="doc-band">
  <span class="doc-brand">
    <span class="doc-mark">${MARK}</span>
    <span class="doc-name">PacketPilot</span>
  </span>
  <span class="doc-meta">
    <span>${escapeHtml(input.labId)}</span>
    ${generated ? `<span>${generated}</span>` : ""}
  </span>
</header>
<div class="doc-rule"></div>
<main class="report-body">
${body}
</main>
<script>
  // Print only once the screenshots are decoded, otherwise the first page can
  // come out with empty image boxes.
  (function () {
    var printed = false;
    function go() {
      if (printed) return;
      printed = true;
      window.focus();
      window.print();
    }
    function ready() {
      var images = Array.prototype.slice.call(document.images);
      var pending = images.filter(function (img) { return !img.complete; });
      if (pending.length === 0) { go(); return; }
      var left = pending.length;
      pending.forEach(function (img) {
        function done() {
          left -= 1;
          if (left === 0) go();
        }
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      });
      setTimeout(go, 4000);
    }
    if (document.readyState === "complete") ready();
    else window.addEventListener("load", ready, { once: true });
  })();
</script>
</body>
</html>`;
}

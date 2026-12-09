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

/** The one-color brand lockup for paper, served from the app origin like the
 *  artifact screenshots, so the sheet carries the real wordmark. */
const LOCKUP_SRC = "/brand/lockup-mono-black.svg";

const STYLES = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    color: #18181b;
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.55;
    padding: 16mm 15mm 18mm;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  /* The report borrows the workspace identity, lightly: the mono lockup and
     a thin rule. Nothing that competes with the content. */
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
  .doc-lockup {
    width: auto;
    height: 14pt;
    max-height: none;
    border: 0;
    border-radius: 0;
    object-fit: contain;
  }
  .doc-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1pt;
    color: #71717a;
    font-size: 7.5pt;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .doc-rule {
    height: 2pt;
    margin-bottom: 16pt;
    border-radius: 2pt;
    background: linear-gradient(90deg, #09090b 0%, #27272a 38%, #a1a1aa 72%, #f4f4f5 100%);
  }
  h1, h2, h3, h4 { color: #18181b; line-height: 1.25; }
  h1 { margin: 0 0 12pt; font-size: 20pt; letter-spacing: -0.015em; }
  h2 {
    display: flex;
    align-items: center;
    gap: 5pt;
    margin: 18pt 0 7pt;
    padding-bottom: 3pt;
    border-bottom: 1px solid #e4e4e7;
    font-size: 13pt;
    page-break-after: avoid;
  }
  h2::before {
    content: "";
    width: 3pt;
    height: 0.78em;
    border-radius: 2pt;
    background: #27272a;
  }
  h3 { margin: 12pt 0 5pt; font-size: 11pt; page-break-after: avoid; }
  h4 { margin: 10pt 0 4pt; font-size: 10pt; page-break-after: avoid; }
  p { margin: 0 0 8pt; }
  ul, ol { margin: 0 0 10pt; padding-left: 18pt; }
  li { margin: 0 0 2pt; }
  code {
    padding: 0.5pt 3pt;
    border-radius: 3px;
    background: #f4f4f5;
    color: #18181b;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 9pt;
    overflow-wrap: anywhere;
  }
  pre {
    margin: 0 0 11pt;
    padding: 7pt 9pt;
    border: 1px solid #e4e4e7;
    border-radius: 3px;
    background: #fafafa;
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
    border: 1px solid #d4d4d8;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f4f4f5;
    border-color: #e4e4e7;
    color: #18181b;
    font-weight: 600;
  }
  tr { page-break-inside: avoid; }
  .ws-md-table { overflow: visible; }
  blockquote {
    margin: 0 0 11pt;
    padding: 7pt 10pt;
    border-left: 3px solid #27272a;
    background: #f4f4f5;
    color: #3f3f46;
  }
  blockquote p { margin: 0; }
  figure { margin: 0 0 12pt; page-break-inside: avoid; }
  img {
    max-width: 100%;
    max-height: 110mm;
    border: 1px solid #e4e4e7;
    border-radius: 3px;
    object-fit: contain;
  }
  hr { margin: 14pt 0; border: 0; border-top: 1px solid #e4e4e7; }
  a { color: #09090b; text-decoration: none; }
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
    <img class="doc-lockup" src="${LOCKUP_SRC}" alt="PacketPilot" />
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

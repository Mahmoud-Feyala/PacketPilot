import { describe, expect, it } from "vitest";
import { markdownToReportHtml } from "../src/lib/lab/print-report";

describe("markdownToReportHtml", () => {
  it("formats report headings, metadata, tables and tool output", () => {
    const html = markdownToReportHtml(
      [
        "# Network lab",
        "",
        "- Status: planned",
        "",
        "## Topology",
        "",
        "| Device | Address |",
        "|---|---|",
        "| R1 | `192.168.1.1/24` |",
        "",
        "```text",
        "Validation passed.",
        "```",
      ].join("\n"),
    );

    expect(html).toContain("<h1>Network lab</h1>");
    expect(html).toContain("<li>Status: planned</li>");
    expect(html).toContain("<th>Device</th>");
    expect(html).toContain("<code>192.168.1.1/24</code>");
    expect(html).toContain("<pre><code>Validation passed.</code></pre>");
  });

  it("escapes untrusted report content before producing HTML", () => {
    const html = markdownToReportHtml(
      '<img src=x onerror="alert(1)"> & `code <script>`',
    );

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(html).toContain("<code>code &lt;script&gt;</code>");
  });
});

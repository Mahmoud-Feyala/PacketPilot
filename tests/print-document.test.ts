import { describe, expect, it } from "vitest";
import { buildPrintDocument } from "../src/lib/lab/print-document";

const base = {
  title: "Two LANs — Report",
  labId: "lab_1234abcd",
  markdown: "# Two LANs\n\n- Status: verified\n\n| Device | Address |\n|---|---|\n| R1 | `192.168.1.1/24` |",
  imageBase: "/api/labs/lab_1234abcd/artifacts/",
};

describe("buildPrintDocument", () => {
  it("is a complete standalone document with the report inside", () => {
    const html = buildPrintDocument(base);

    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>Two LANs — Report</title>");
    expect(html).toContain("<h1>Two LANs</h1>");
    expect(html).toContain("<table>");
    expect(html).toContain("<code>192.168.1.1/24</code>");
  });

  it("carries its own print styles and prints itself", () => {
    const html = buildPrintDocument(base);

    expect(html).toContain("@page { size: A4;");
    expect(html).toContain("window.print()");
    // Nothing from the app shell can end up on the sheet.
    expect(html).not.toContain("ws-sidebar");
    expect(html).not.toContain("ws-tabs");
  });

  it("escapes the title instead of trusting it", () => {
    const html = buildPrintDocument({ ...base, title: `<img src=x onerror=alert(1)>` });
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
  });

  it("resolves artifact screenshots through the API path", () => {
    const html = buildPrintDocument({
      ...base,
      markdown: "## Topology\n\n![topology](./artifacts/topo.png)",
    });
    expect(html).toContain(
      'src="/api/labs/lab_1234abcd/artifacts/topo.png"',
    );
  });

  it("prints the lab id and generation time in the header", () => {
    const html = buildPrintDocument({ ...base, generated: "8 Dec 2026, 21:04" });
    expect(html).toContain("lab_1234abcd");
    expect(html).toContain("8 Dec 2026, 21:04");
  });
});

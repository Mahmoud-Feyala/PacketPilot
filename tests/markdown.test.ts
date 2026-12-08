import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  markdownToHtml,
  renderInline,
} from "../src/lib/workspace/markdown";

describe("escapeHtml", () => {
  it("escapes the five characters that matter", () => {
    expect(escapeHtml(`<img src=x onerror="alert('x')">&`)).toBe(
      "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;",
    );
  });
});

describe("renderInline", () => {
  it("renders bold, code and italics", () => {
    expect(renderInline("**Result:** `ok` and _fine_")).toBe(
      "<strong>Result:</strong> <code>ok</code> and <em>fine</em>",
    );
  });

  it("never lets user text become markup", () => {
    expect(renderInline("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
  });

  it("keeps a bold containing inline code intact", () => {
    expect(renderInline("**see `ip address` here**")).toBe(
      "<strong>see <code>ip address</code> here</strong>",
    );
  });
});

describe("markdownToHtml", () => {
  it("renders headings with the right level", () => {
    expect(markdownToHtml("# Title\n## Section\n### Step")).toBe(
      "<h1>Title</h1>\n<h2>Section</h2>\n<h3>Step</h3>",
    );
  });

  it("groups bullets and numbered items", () => {
    expect(markdownToHtml("- one\n- two")).toBe("<ul><li>one</li><li>two</li></ul>");
    expect(markdownToHtml("1. first\n2. second")).toBe(
      "<ol><li>first</li><li>second</li></ol>",
    );
  });

  it("builds a table from the header and separator rows", () => {
    const html = markdownToHtml("| A | B |\n|---|---|\n| 1 | 2 |");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>A</th>");
    expect(html).toContain("<td>2</td>");
    expect(html).toContain("ws-md-table");
  });

  it("keeps pipes inside inline code in one cell", () => {
    const html = markdownToHtml("| Cmd | Note |\n|---|---|\n| `a | b` | x |");
    expect(html).toContain("<td><code>a | b</code></td>");
  });

  it("keeps a fenced block verbatim and escaped", () => {
    const html = markdownToHtml("```text\ninterface <Gi0/0>\n```");
    expect(html).toBe("<pre><code>interface &lt;Gi0/0&gt;</code></pre>");
  });

  it("renders quotes and horizontal rules", () => {
    expect(markdownToHtml("> demo data")).toBe("<blockquote><p>demo data</p></blockquote>");
    expect(markdownToHtml("---")).toBe("<hr>");
  });

  it("rewrites artifact images to the API path", () => {
    const html = markdownToHtml("![Topology](./artifacts/topo%20one.png)", {
      imageBase: "/api/labs/lab_1/artifacts/",
    });
    expect(html).toContain('src="/api/labs/lab_1/artifacts/topo%20one.png"');
    expect(html).toContain('alt="Topology"');
  });

  it("joins wrapped paragraph lines with a line break", () => {
    expect(markdownToHtml("one line\nsecond line")).toBe("<p>one line<br>second line</p>");
  });

  it("returns nothing for an empty report", () => {
    expect(markdownToHtml("")).toBe("");
    expect(markdownToHtml(null as unknown as string)).toBe("");
  });
});

/**
 * The report is generated as markdown, but it is read as a document and printed
 * as a PDF. This converts the subset buildReport actually emits — headings,
 * paragraphs, lists, tables, quotes, images and fenced code — into HTML that is
 * safe to inject, because every piece of text is escaped first.
 */

export type MarkdownOptions = {
  /** Prefix for `./artifacts/...` image sources, usually `/api/labs/<id>/artifacts/`. */
  imageBase?: string;
};

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return (text ?? "").replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

/** Bold, inline code and italics. Text is escaped first, so no tag can be injected. */
export function renderInline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
}

function imageTag(alt: string, src: string, options: MarkdownOptions): string {
  const resolved = options.imageBase && src.startsWith("./artifacts/")
    ? `${options.imageBase}${src.slice("./artifacts/".length)}`
    : src;
  return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" loading="lazy">`;
}

/** Split a table row into cells, ignoring the pipes inside inline code. */
function rowCells(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  let inCode = false;
  for (const character of body) {
    if (character === "`") inCode = !inCode;
    if (character === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += character;
  }
  cells.push(current.trim());
  return cells;
}

export function markdownToHtml(markdown: string, options: MarkdownOptions = {}): string {
  const lines = (markdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    // Fenced code block.
    if (trimmed.startsWith("```")) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      html.push(`<pre><code>${escapeHtml(body.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      html.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      html.push("<hr>");
      index += 1;
      continue;
    }

    // Table: a header row followed by a separator row.
    if (trimmed.startsWith("|") && /^\|[\s:|-]+\|$/.test(lines[index + 1]?.trim() ?? "")) {
      const header = rowCells(trimmed);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push(rowCells(lines[index]));
        index += 1;
      }
      const head = header.map((cell) => `<th>${renderInline(cell)}</th>`).join("");
      const body = rows
        .map((row) => `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join("")}</tr>`)
        .join("");
      html.push(
        `<div class="ws-md-table"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`,
      );
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quote: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quote.push(lines[index].trim().replace(/^>\s?/, ""));
        index += 1;
      }
      html.push(`<blockquote><p>${renderInline(quote.join(" "))}</p></blockquote>`);
      continue;
    }

    // Standalone image paragraph.
    const image = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
    if (image) {
      html.push(`<figure>${imageTag(image[1], image[2], options)}</figure>`);
      index += 1;
      continue;
    }

    // Lists (bullets and numbers), each item one line — which is what the report emits.
    const bullet = /^[-*]\s+/;
    const numbered = /^\d+[.)]\s+/;
    if (bullet.test(trimmed) || numbered.test(trimmed)) {
      const ordered = numbered.test(trimmed);
      const pattern = ordered ? numbered : bullet;
      const items: string[] = [];
      while (index < lines.length) {
        const item = lines[index].trim();
        if (!pattern.test(item)) break;
        items.push(`<li>${renderInline(item.replace(pattern, ""))}</li>`);
        index += 1;
      }
      const tag = ordered ? "ol" : "ul";
      html.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

    // Paragraph: gather the wrapped lines that follow.
    const paragraph: string[] = [trimmed];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("|") ||
        next.startsWith("```") ||
        next.startsWith(">") ||
        bullet.test(next) ||
        numbered.test(next)
      ) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }
    html.push(`<p>${paragraph.map(renderInline).join("<br>")}</p>`);
  }

  return html.join("\n");
}

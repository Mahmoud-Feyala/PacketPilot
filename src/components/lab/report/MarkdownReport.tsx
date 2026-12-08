"use client";

import { Fragment, type ReactNode } from "react";
import { artifactSrc } from "@/lib/lab/url";

type Block =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "quote"; text: string }
  | { kind: "image"; alt: string; src: string }
  | { kind: "rule" };

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null = INLINE.exec(text);
  let index = 0;

  while (match) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (link) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer">
            {link[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }
    index += 1;
    cursor = match.index + token.length;
    match = INLINE.exec(text);
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function parse(markdown: string): Block[] {
  const lines = (markdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let list: string[] = [];

  const flushList = () => {
    if (list.length > 0) blocks.push({ kind: "list", items: list });
    list = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trimEnd();

    if (/^```/.test(line)) {
      flushList();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    if (!line.trim()) {
      flushList();
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushList();
      blocks.push({
        kind: "heading",
        level: heading[1].length as 1 | 2 | 3,
        text: heading[2],
      });
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      flushList();
      blocks.push({ kind: "rule" });
      continue;
    }

    const image = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line.trim());
    if (image) {
      flushList();
      blocks.push({ kind: "image", alt: image[1], src: image[2] });
      continue;
    }

    if (line.trimStart().startsWith("|")) {
      const next = lines[i + 1]?.trim() ?? "";
      if (/^\|?[\s:|-]+\|?$/.test(next) && next.includes("-")) {
        flushList();
        const header = cells(line);
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length && lines[i].trimStart().startsWith("|")) {
          rows.push(cells(lines[i]));
          i += 1;
        }
        i -= 1;
        blocks.push({ kind: "table", header, rows });
        continue;
      }
    }

    if (/^[-*]\s+/.test(line.trimStart())) {
      list.push(line.trimStart().replace(/^[-*]\s+/, ""));
      continue;
    }

    if (line.trimStart().startsWith(">")) {
      flushList();
      blocks.push({ kind: "quote", text: line.trimStart().replace(/^>\s?/, "") });
      continue;
    }

    flushList();
    blocks.push({ kind: "paragraph", text: line.trim() });
  }

  flushList();
  return blocks;
}

function imageSrc(labId: string, src: string): string {
  const match = /^\.?\/?artifacts\/(.+)$/.exec(src);
  if (match) return artifactSrc(labId, decodeURIComponent(match[1]));
  return src;
}

/**
 * The report screen renders the same markdown the export writes, so what is
 * read on screen, downloaded and printed can never disagree.
 */
export function MarkdownReport({ labId, markdown }: { labId: string; markdown: string }) {
  const blocks = parse(markdown);

  return (
    <article className="ws-report-doc">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading": {
            const Tag = (`h${block.level}` as const) as "h1" | "h2" | "h3";
            return <Tag key={index}>{inline(block.text, `h-${index}`)}</Tag>;
          }
          case "paragraph":
            return <p key={index}>{inline(block.text, `p-${index}`)}</p>;
          case "list":
            return (
              <ul key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{inline(item, `li-${index}-${itemIndex}`)}</li>
                ))}
              </ul>
            );
          case "code":
            return (
              <pre key={index} className="ws-code">
                {block.text}
              </pre>
            );
          case "table":
            return (
              <div className="ws-table-wrap" key={index}>
                <table className="ws-table">
                  <thead>
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th key={cellIndex}>{inline(cell, `th-${index}-${cellIndex}`)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{inline(cell, `td-${index}-${rowIndex}-${cellIndex}`)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "quote":
            return <blockquote key={index}>{inline(block.text, `q-${index}`)}</blockquote>;
          case "image":
            return (
              <figure key={index} className="ws-report-figure">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageSrc(labId, block.src)} alt={block.alt} />
                {block.alt ? <figcaption>{block.alt}</figcaption> : null}
              </figure>
            );
          case "rule":
            return <hr key={index} />;
          default:
            return <Fragment key={index} />;
        }
      })}
    </article>
  );
}

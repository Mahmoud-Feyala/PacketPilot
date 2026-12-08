/**
 * A small line diff shared by the configuration view and the change preview.
 *
 * It is deliberately not a character-level diff: device configurations and
 * request changes are line-oriented, and a stable per-line result is what the
 * interface can label honestly ("2 lines differ"), not a guess.
 */

export type DiffLine = {
  kind: "same" | "add" | "remove";
  text: string;
  beforeLine?: number;
  afterLine?: number;
};

export type DiffResult = {
  rows: DiffLine[];
  added: number;
  removed: number;
  identical: boolean;
};

const MAX_LINES = 600;

function toLines(text: string): string[] {
  return (text ?? "").replace(/\r\n/g, "\n").split("\n");
}

/** Trim the common head and tail so the LCS table stays small. */
function trimCommon(
  before: string[],
  after: string[],
): { prefix: number; suffix: number } {
  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < limit - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  return { prefix, suffix };
}

function lcsRows(before: string[], after: string[], beforeOffset: number, afterOffset: number): DiffLine[] {
  const n = before.length;
  const m = after.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i][j] =
        before[i] === after[j]
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const rows: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      rows.push({
        kind: "same",
        text: before[i],
        beforeLine: beforeOffset + i + 1,
        afterLine: afterOffset + j + 1,
      });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      rows.push({ kind: "remove", text: before[i], beforeLine: beforeOffset + i + 1 });
      i += 1;
    } else {
      rows.push({ kind: "add", text: after[j], afterLine: afterOffset + j + 1 });
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ kind: "remove", text: before[i], beforeLine: beforeOffset + i + 1 });
    i += 1;
  }
  while (j < m) {
    rows.push({ kind: "add", text: after[j], afterLine: afterOffset + j + 1 });
    j += 1;
  }
  return rows;
}

/**
 * Compare two texts line by line.
 *
 * A huge pair falls back to "everything after the common head/tail changed",
 * which is still true; it never claims two texts are equal when they are not.
 */
export function lineDiff(beforeText: string, afterText: string): DiffResult {
  const before = toLines(beforeText);
  const after = toLines(afterText);
  const { prefix, suffix } = trimCommon(before, after);

  const head: DiffLine[] = before
    .slice(0, prefix)
    .map((text, index) => ({
      kind: "same" as const,
      text,
      beforeLine: index + 1,
      afterLine: index + 1,
    }));

  const tail: DiffLine[] = before
    .slice(before.length - suffix)
    .map((text, index) => ({
      kind: "same" as const,
      text,
      beforeLine: before.length - suffix + index + 1,
      afterLine: after.length - suffix + index + 1,
    }));

  const beforeMiddle = before.slice(prefix, before.length - suffix);
  const afterMiddle = after.slice(prefix, after.length - suffix);

  const middle =
    beforeMiddle.length > MAX_LINES || afterMiddle.length > MAX_LINES
      ? [
          ...beforeMiddle.map((text, index): DiffLine => ({
            kind: "remove",
            text,
            beforeLine: prefix + index + 1,
          })),
          ...afterMiddle.map((text, index): DiffLine => ({
            kind: "add",
            text,
            afterLine: prefix + index + 1,
          })),
        ]
      : lcsRows(beforeMiddle, afterMiddle, prefix, prefix);

  const rows = [...head, ...middle, ...tail];
  const added = rows.filter((row) => row.kind === "add").length;
  const removed = rows.filter((row) => row.kind === "remove").length;

  return { rows, added, removed, identical: added === 0 && removed === 0 };
}

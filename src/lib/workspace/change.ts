/**
 * One request per lab.
 *
 * A change is appended under a stable heading so the original request stays
 * readable, the history survives reload, and the report can still show a
 * single canonical request.
 */

export const CHANGES_HEADING = "## Requested changes";

export type SplitRequest = {
  original: string;
  changes: string[];
};

export function splitRequest(prompt: string): SplitRequest {
  const text = (prompt ?? "").replace(/\r\n/g, "\n");
  const marker = text.indexOf(CHANGES_HEADING);
  if (marker < 0) return { original: text.trim(), changes: [] };
  const original = text.slice(0, marker).trim();
  const changes = text
    .slice(marker + CHANGES_HEADING.length)
    .split("\n")
    .map((line) => line.replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean);
  return { original, changes };
}

/** Append one instruction; never duplicates the heading or the line. */
export function appendRequestChange(prompt: string, instruction: string): string {
  const line = (instruction ?? "").replace(/\s+/g, " ").trim();
  if (!line) return prompt;
  const { original, changes } = splitRequest(prompt);
  if (changes.includes(line)) return prompt;
  const lines = [original];
  if (original) lines.push("", CHANGES_HEADING);
  else lines.push(CHANGES_HEADING);
  for (const change of [...changes, line]) lines.push(`- ${change}`);
  return lines.join("\n");
}

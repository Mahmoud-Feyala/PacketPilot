/**
 * The agent ends a run with a block of prose that mixes metrics, paths and
 * caveats. Users read that as a wall of text, so split it into the three
 * things it actually contains: a headline, key/value details, and the notes
 * that need a human decision.
 */
export type SummaryDetail = { label: string; value: string };

export type SummaryNote = { lead: string; text: string };

export type RunSummaryText = {
  headline: string;
  details: SummaryDetail[];
  notes: SummaryNote[];
  caption: string | null;
};

const BLANK: RunSummaryText = { headline: "", details: [], notes: [], caption: null };

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*(\d{1,2})[.)]\s+/;
const CAPTION = /^[A-Z][^.!?]*:$/;

/** Drop the markdown we do not render, keep the words. */
function plain(line: string): string {
  return line
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** A note keeps its bold opening sentence when the agent wrote one. */
function splitNote(line: string): SummaryNote {
  const match = /^\*\*(.+?)\*\*\s*([\s\S]*)$/.exec(line.trim());
  if (!match) return { lead: "", text: plain(line) };
  return { lead: plain(match[1]).replace(/\.$/, ""), text: plain(match[2]) };
}

function splitDetail(line: string): SummaryDetail {
  const match = /^([A-Za-z][A-Za-z0-9 /_-]{0,32}):\s*(.+)$/.exec(line);
  if (!match) return { label: "", value: line };
  const value = match[2].replace(/^["“](.*)["”]$/, "$1").trim();
  return { label: match[1].trim(), value };
}

export function parseRunSummary(text: string | null | undefined): RunSummaryText {
  if (!text) return BLANK;

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const result: RunSummaryText = { headline: "", details: [], notes: [], caption: null };
  let lastNote = -1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      lastNote = -1;
      continue;
    }

    const bullet = BULLET.test(trimmed);
    const numbered = NUMBERED.test(trimmed);

    if (bullet) {
      result.details.push(splitDetail(plain(trimmed.replace(BULLET, ""))));
      lastNote = -1;
      continue;
    }

    if (numbered) {
      result.notes.push(splitNote(trimmed.replace(NUMBERED, "")));
      lastNote = result.notes.length - 1;
      continue;
    }

    if (!result.headline) {
      result.headline = plain(trimmed);
      continue;
    }

    const line = plain(trimmed);
    if (!line) continue;

    if (CAPTION.test(line) && result.notes.length === 0) {
      result.caption = line.replace(/:$/, "");
      continue;
    }

    // Prose that wraps under the previous numbered note belongs to it.
    if (lastNote >= 0) {
      const note = result.notes[lastNote];
      result.notes[lastNote] = { ...note, text: `${note.text} ${line}`.trim() };
      continue;
    }

    result.details.push(splitDetail(line));
  }

  result.details = result.details.filter((detail) => detail.value.length > 0);
  return result;
}

export type RunSummaryMetric = { id: string; label: string; value: string };

/** Counts that come from the lab itself, so the tiles never disagree with the tabs. */
export function runMetrics(input: {
  devices: number;
  links: number;
  configurations: number;
  pings: Array<{ result: string }>;
  checks: number;
  checksPassed: number;
  labels: {
    devices: string;
    links: string;
    configurations: string;
    pings: string;
    checks: string;
  };
}): RunSummaryMetric[] {
  const passed = input.pings.filter((ping) => ping.result === "Passed").length;
  return [
    { id: "devices", label: input.labels.devices, value: String(input.devices) },
    { id: "links", label: input.labels.links, value: String(input.links) },
    {
      id: "pings",
      label: input.labels.pings,
      value: input.pings.length === 0 ? "—" : `${passed}/${input.pings.length}`,
    },
    { id: "configs", label: input.labels.configurations, value: String(input.configurations) },
    {
      id: "checks",
      label: input.labels.checks,
      value: `${input.checksPassed}/${input.checks}`,
    },
  ];
}

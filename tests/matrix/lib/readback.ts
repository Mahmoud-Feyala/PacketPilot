/**
 * Normalization of Packet Tracer read-back payloads (pt_query_topology /
 * pt_export_topology tool results) into one comparable shape. Fixtures and
 * the runner both feed this normalizer; Tier 0 tests pin its behavior on
 * synthetic payloads-shaped samples.
 */

export type ReadbackDevice = {
  name: string;
  model: string;
  ports: Record<string, string>; // port -> ipv4 cidr or ip, "" when unaddressed
};

export type ReadbackLink = {
  a: string;
  portA: string;
  b: string;
  portB: string;
  cable: string;
};

export type NormalizedReadback = {
  devices: ReadbackDevice[];
  links: ReadbackLink[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickString(rec: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function portsFrom(raw: unknown): Record<string, string> {
  const ports: Record<string, string> = {};
  const rec = asRecord(raw);
  if (!rec) return ports;
  for (const [port, value] of Object.entries(rec)) {
    if (typeof value === "string") ports[port] = value;
    else {
      const inner = asRecord(value);
      if (inner) ports[port] = pickString(inner, ["ip", "ipv4", "address", "cidr"]);
    }
  }
  return ports;
}

/** Extract the first balanced JSON object/array from a tool-result text. */
export function extractJson(text: string): unknown | null {
  if (!text) return null;
  const start = text.search(/[[{]/);
  if (start < 0) return null;
  const open = text[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

/**
 * Normalize a parsed read-back payload. Accepts the documented shapes:
 * { devices: [{name, model|type, interfaces|ports}], links: [...] } with
 * lenient field aliases; returns null when no device list can be found.
 */
export function normalizeReadback(raw: unknown): NormalizedReadback | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rawDevices = (root.devices ?? root.nodes) as unknown;
  if (!Array.isArray(rawDevices)) return null;

  const devices: ReadbackDevice[] = [];
  for (const item of rawDevices) {
    const rec = asRecord(item);
    if (!rec) continue;
    const name = pickString(rec, ["name", "hostname"]);
    if (!name) continue;
    devices.push({
      name,
      model: pickString(rec, ["model", "type", "deviceType"]),
      ports: portsFrom(rec.interfaces ?? rec.ports ?? {}),
    });
  }
  if (devices.length === 0) return null;

  const rawLinks = (root.links ?? root.connections ?? []) as unknown;
  const links: ReadbackLink[] = [];
  if (Array.isArray(rawLinks)) {
    for (const item of rawLinks) {
      const rec = asRecord(item);
      if (!rec) continue;
      const a = pickString(rec, ["device_a", "a", "from", "endpoint_a"]);
      const b = pickString(rec, ["device_b", "b", "to", "endpoint_b"]);
      if (!a || !b) continue;
      const endA = asRecord(rec.endpoints)?.a ?? rec;
      const endB = asRecord(rec.endpoints)?.b ?? rec;
      links.push({
        a,
        portA: pickString(rec, ["port_a", "portA"]) || pickString(asRecord(endA) ?? {}, ["port"]),
        b,
        portB: pickString(rec, ["port_b", "portB"]) || pickString(asRecord(endB) ?? {}, ["port"]),
        cable: pickString(rec, ["cable", "cable_type", "type"]).toLowerCase(),
      });
    }
  }
  return { devices, links };
}

export function normalizeReadbackText(text: string): NormalizedReadback | null {
  const parsed = extractJson(text);
  return parsed ? normalizeReadback(parsed) : null;
}

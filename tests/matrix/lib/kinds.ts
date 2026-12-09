/**
 * Device-kind classification and model/port ground truth for the oracle.
 *
 * Written independently from src/lib/lab/requirements.ts (which is part of
 * the system under test). The port catalog is parsed from a real
 * pt_list_devices result (fixtures/pt-list-devices.txt); the embedded
 * fallback table is used only when no catalog text is available in a run,
 * and the oracle says so in its evidence.
 */

export type DeviceKind =
  | "router"
  | "switch"
  | "server"
  | "pc"
  | "laptop"
  | "accesspoint"
  | "printer"
  | "other";

export type MinimalDevice = {
  name: string;
  model?: string;
  category?: string;
  wireless?: boolean;
  vlan?: number;
  interfaces?: Record<string, string>;
  gateway?: string;
  ap?: string;
};

const ACCESS_POINT = /access\s*point|wireless|\bap\b/i;

export function classifyKind(device: MinimalDevice): DeviceKind {
  const category = String(device.category ?? "").toLowerCase();
  const model = String(device.model ?? "").toLowerCase();
  const both = `${category} ${model}`;
  if (/printer/.test(both)) return "printer";
  if (/^ssl|firewall|\basa\b|fortigate|palo/.test(category)) return "other";
  if (ACCESS_POINT.test(category)) return "accesspoint";
  if (/router/.test(category)) return "router";
  if (/switch/.test(category)) return "switch";
  if (/laptop/.test(category)) return "laptop";
  if (/server/.test(category)) return "server";
  if (/^pc$|computer|desktop/.test(category)) return "pc";
  return "other";
}

export function countByKind(devices: MinimalDevice[]): Record<DeviceKind, number> {
  const counts: Record<DeviceKind, number> = {
    router: 0,
    switch: 0,
    server: 0,
    pc: 0,
    laptop: 0,
    accesspoint: 0,
    printer: 0,
    other: 0,
  };
  for (const device of devices) counts[classifyKind(device)] += 1;
  return counts;
}

export type CatalogEntry = { title: string; type: string; category: string; ports: string[] };

/** Parse the real pt_list_devices text format: **Name** (type: `X`, category: Y) / Ports: … */
export function parseCatalog(text: string): Map<string, CatalogEntry> {
  const catalog = new Map<string, CatalogEntry>();
  if (!text) return catalog;
  const pattern = /\*\*(.+?)\*\*\s*\(type:\s*`([^`]+)`,\s*category:\s*([^)]+)\)\s*\n\s*Ports:\s*(.+)/g;
  for (const match of text.matchAll(pattern)) {
    const [, title, type, category, portsText] = match;
    const ports = portsText
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    catalog.set(type.trim(), { title: title.trim(), type: type.trim(), category: category.trim(), ports });
  }
  return catalog;
}

const FALLBACK_PORTS: Record<string, string[]> = {
  "2911": ["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2"],
  "2901": ["GigabitEthernet0/0", "GigabitEthernet0/1"],
  "1941": ["GigabitEthernet0/0", "GigabitEthernet0/1"],
  "2811": ["FastEthernet0/0", "FastEthernet0/1"],
  "1841": ["FastEthernet0/0", "FastEthernet0/1"],
  "2960-24TT": [
    ...Array.from({ length: 24 }, (_, i) => `FastEthernet0/${i + 1}`),
    "GigabitEthernet0/1",
  ],
  "3560-24PS": [
    ...Array.from({ length: 24 }, (_, i) => `FastEthernet0/${i + 1}`),
    "GigabitEthernet0/1",
    "GigabitEthernet0/2",
  ],
};

const HOST_PORTS = ["FastEthernet0"];

/**
 * Ports for a plan device model. Returns null when the model is unknown to
 * both the run catalog and the fallback table (oracle then skips the
 * port-exists check for that device and says so).
 */
export function portsForModel(
  model: string | undefined,
  kind: DeviceKind,
  catalog: Map<string, CatalogEntry> | null,
): string[] | null {
  const wanted = String(model ?? "").trim();
  if (catalog && wanted) {
    const byType = catalog.get(wanted);
    if (byType) return byType.ports;
    for (const entry of catalog.values()) {
      if (entry.title.toLowerCase().includes(wanted.toLowerCase()) && wanted.length > 2) {
        return entry.ports;
      }
    }
  }
  if (wanted && FALLBACK_PORTS[wanted]) return FALLBACK_PORTS[wanted];
  if (kind === "pc" || kind === "server" || kind === "laptop" || kind === "printer") return HOST_PORTS;
  return null;
}

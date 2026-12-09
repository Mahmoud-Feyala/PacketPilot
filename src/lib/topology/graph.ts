import type { Edge, Node } from "@xyflow/react";
import type { DeviceNodeData } from "../../components/topology/DeviceNode";
import {
  isNetworkDevice,
  type Plan,
  type PlanDevice,
} from "../plan/schema";
import { isTrunkLink } from "./inspect";
import { intToIpv4, parseCidr } from "../plan/ip";

/** Must stay in step with `.ws-node` width in workspace.css. */
export const NODE_WIDTH = 184;
const NODE_HEIGHT = 104;
const COLUMN_GAP = 28;
const ROW_TOLERANCE = 48;
const LAYER_GAP_Y = 164;
const LAYER_GAP_X = NODE_WIDTH + 40;

export type LayoutMode = "plan" | "smart";

/** One LAN drawn as a coloured rounded rectangle behind its switch and hosts. */
export type LanZone = {
  id: string;
  /** 0-based position in the palette cycle, fixed for a given plan. */
  index: number;
  /** CIDR of the LAN, e.g. "192.168.0.0/24" (prefixed with the VLAN when set). */
  label: string;
  subnet: string;
  vlan: number;
  deviceNames: string[];
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Fill/stroke pairs cycled per LAN zone (blue, pink, violet, … like a marked-up PT canvas). */
export const LAN_ZONE_COLORS = [
  { fill: "#2563eb", stroke: "#3b82f6" },
  { fill: "#db2777", stroke: "#ec4899" },
  { fill: "#7c3aed", stroke: "#8b5cf6" },
  { fill: "#0d9488", stroke: "#14b8a6" },
  { fill: "#d97706", stroke: "#f59e0b" },
  { fill: "#16a34a", stroke: "#22c55e" },
] as const;

export type TopologyEdgeData = {
  cable: string;
  cableKey: string;
  trunk: boolean;
  kind: "access" | "uplink" | "trunk";
  portA: string;
  portB: string;
  labelText?: string;
  showLabel?: boolean;
  animateTraffic?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  seed: number;
};

const HOST_CATEGORIES = new Set(["pc", "laptop", "printer"]);

function categoryOf(device: PlanDevice): string {
  return device.category.toLowerCase();
}

/** Stroke colour per cable medium, shared by the custom edge renderer. */
export function cableStroke(cableKey: string, kind: string): string {
  if (kind === "trunk") return "var(--accent)";
  switch (cableKey) {
    case "serial":
      return "var(--warn)";
    case "fiber":
      return "var(--text-2)";
    case "cross":
      return "var(--muted)";
    case "console":
      return "var(--muted)";
    default:
      return "var(--edge)";
  }
}

// Packet Tracer coordinates are schematic and can place device cards closer
// than the cards are wide. Spread each horizontal row so cards never overlap.
function spreadRows(devices: PlanDevice[]): PlanDevice[] {
  const sorted = [...devices].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: PlanDevice[][] = [];
  for (const device of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(device.y - row[0].y) <= ROW_TOLERANCE) row.push(device);
    else rows.push([device]);
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    const minGap = NODE_WIDTH + COLUMN_GAP;
    const span = row.length > 1 ? row[row.length - 1].x - row[0].x : 0;
    if (row.length > 1 && span < (row.length - 1) * minGap) {
      const center = (row[0].x + row[row.length - 1].x) / 2;
      row.forEach((device, index) => {
        positions.set(device.name, {
          x: center + (index - (row.length - 1) / 2) * minGap,
          y: device.y,
        });
      });
    } else {
      for (const device of row) {
        positions.set(device.name, { x: device.x, y: device.y });
      }
    }
  }

  return devices.map((device) => {
    const position = positions.get(device.name);
    return position ? { ...device, ...position } : device;
  });
}

/**
 * Second pass over the Packet Tracer coordinates: rows that are vertically
 * closer than a card is tall would still overlap once cards are drawn, so
 * push the lower card of each colliding pair down until they clear.
 */
function resolveCollisions(devices: PlanDevice[]): PlanDevice[] {
  const placed = devices.map((device) => ({ ...device }));
  for (let pass = 0; pass < 24; pass += 1) {
    let moved = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = NODE_WIDTH + 12 - Math.abs(a.x - b.x);
        const overlapY = NODE_HEIGHT + 14 - Math.abs(a.y - b.y);
        if (overlapX > 0 && overlapY > 0) {
          if (a.y <= b.y) b.y += overlapY;
          else a.y += overlapY;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return placed;
}

function layerRank(device: PlanDevice): number {
  const category = categoryOf(device);
  if (device.wireless && category === "laptop") return 3;
  if (category.includes("router") || category === "gateway") return 0;
  if (category.includes("switch") || category.includes("bridge")) return 1;
  if (
    category.includes("access") ||
    category.includes("wireless") ||
    category.includes("server") ||
    category.includes("cloud")
  ) {
    return 2;
  }
  if (HOST_CATEGORIES.has(category) || category.includes("host")) return 3;
  return 1;
}

/**
 * Smart layered layout: infrastructure on top, hosts at the bottom. Within a
 * layer, devices are ordered by the barycenter of their neighbours in the
 * adjacent layers (two sweeps down, two up) so links cross as little as
 * possible whatever the original coordinates — or lack of them — were.
 */
function smartLayout(plan: Plan, devices: PlanDevice[]): PlanDevice[] {
  const names = new Set(devices.map((device) => device.name));
  const adjacency = new Map<string, string[]>();
  for (const device of devices) adjacency.set(device.name, []);
  for (const link of plan.links) {
    if (!names.has(link.device_a) || !names.has(link.device_b)) continue;
    adjacency.get(link.device_a)?.push(link.device_b);
    adjacency.get(link.device_b)?.push(link.device_a);
  }

  const layers = new Map<number, PlanDevice[]>();
  for (const device of devices) {
    const rank = layerRank(device);
    const list = layers.get(rank) ?? [];
    list.push(device);
    layers.set(rank, list);
  }
  const ranks = [...layers.keys()].sort((a, b) => a - b);
  const inputOrder = new Map(devices.map((device, index) => [device.name, index]));

  const orderOf = () => {
    const order = new Map<string, number>();
    for (const rank of ranks) {
      layers.get(rank)?.forEach((device, index) => order.set(device.name, index));
    }
    return order;
  };

  const byName = new Map(devices.map((device) => [device.name, device]));

  const sweep = (direction: 1 | -1) => {
    // A layer is ordered against the layer it faces in this direction only;
    // looking at every layer at once lets a lower swap undo an upper one.
    const sequence = direction === 1 ? ranks : [...ranks].reverse();
    for (let index = 0; index < sequence.length; index += 1) {
      const rank = sequence[index];
      const referenceRank = sequence[index - 1];
      if (referenceRank === undefined) continue;
      const list = layers.get(rank);
      if (!list || list.length < 2) continue;
      const order = orderOf();
      const barycenter = (device: PlanDevice) => {
        const neighbours = (adjacency.get(device.name) ?? []).filter(
          (name) => layerRank(byName.get(name) as PlanDevice) === referenceRank,
        );
        if (neighbours.length === 0) return Number.MAX_SAFE_INTEGER;
        return (
          neighbours.reduce((sum, name) => sum + (order.get(name) ?? 0), 0) /
          neighbours.length
        );
      };
      list.sort((a, b) => {
        const diff = barycenter(a) - barycenter(b);
        if (diff !== 0) return diff;
        return (inputOrder.get(a.name) ?? 0) - (inputOrder.get(b.name) ?? 0);
      });
    }
  };

  sweep(1);
  sweep(-1);
  sweep(1);
  sweep(-1);

  const positions = new Map<string, { x: number; y: number }>();
  ranks.forEach((rank, layerIndex) => {
    const list = layers.get(rank) ?? [];
    list.forEach((device, index) => {
      positions.set(device.name, {
        x: (index - (list.length - 1) / 2) * LAYER_GAP_X,
        y: layerIndex * LAYER_GAP_Y,
      });
    });
  });

  return devices.map((device) => {
    const position = positions.get(device.name);
    return position ? { ...device, x: position.x, y: position.y } : device;
  });
}

const END_HOST_CATEGORIES = new Set(["pc", "laptop", "server", "printer"]);

function isEndHost(device: PlanDevice): boolean {
  const category = categoryOf(device);
  return (
    END_HOST_CATEGORIES.has(category) ||
    category.includes("host") ||
    category.includes("computer")
  );
}

const ZONE_PAD_X = 34;
const ZONE_PAD_Y = 40;
/** Clear space kept between two LAN zone rectangles that share a row. */
const ZONE_GAP = 56;

type LanGroup = {
  subnet: string;
  vlan: number;
  network: number;
  hosts: Set<string>;
  members: Set<string>;
};

/**
 * Group end hosts by the subnet (and VLAN, when set) they sit on, plus the
 * access switch / access point cabled or associated to them. Routers stay
 * outside every zone: they are the shared core between LANs, like the
 * hand-drawn outlines this mirrors. A flat single-subnet plan gets no zones
 * — there is nothing to tell apart.
 */
function lanGroups(plan: Plan, laidOut: PlanDevice[]): LanGroup[] {
  const deviceByName = new Map(laidOut.map((device) => [device.name, device]));
  const groups = new Map<string, LanGroup>();
  const groupOfHost = new Map<string, LanGroup>();

  for (const device of laidOut) {
    if (!isEndHost(device)) continue;
    const parsed = Object.values(device.interfaces ?? {})
      .map(parseCidr)
      .find((item) => item !== null);
    if (!parsed) continue;
    const vlan = device.vlan > 0 ? device.vlan : 0;
    const key = `${vlan}:${parsed.network}/${parsed.prefix}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        subnet: `${intToIpv4(parsed.network)}/${parsed.prefix}`,
        vlan,
        network: parsed.network,
        hosts: new Set(),
        members: new Set(),
      };
      groups.set(key, group);
    }
    group.hosts.add(device.name);
    group.members.add(device.name);
    groupOfHost.set(device.name, group);
    if (device.ap && deviceByName.has(device.ap)) group.members.add(device.ap);
  }

  if (groups.size < 2) return [];

  const isZoneInfrastructure = (device: PlanDevice): boolean => {
    const category = categoryOf(device);
    return (
      category.includes("switch") ||
      category.includes("access") ||
      category.includes("bridge")
    );
  };
  for (const link of plan.links) {
    const a = deviceByName.get(link.device_a);
    const b = deviceByName.get(link.device_b);
    if (!a || !b) continue;
    if (groupOfHost.has(a.name) && isZoneInfrastructure(b)) {
      groupOfHost.get(a.name)?.members.add(b.name);
    }
    if (groupOfHost.has(b.name) && isZoneInfrastructure(a)) {
      groupOfHost.get(b.name)?.members.add(a.name);
    }
  }

  return [...groups.values()].sort(
    (left, right) => left.network - right.network || left.vlan - right.vlan,
  );
}

type ZoneRect = { left: number; right: number; top: number; bottom: number };

function zoneRect(
  members: Iterable<string>,
  positions: Map<string, { x: number; y: number }>,
): ZoneRect | null {
  const points = [...members]
    .map((name) => positions.get(name))
    .filter((point): point is { x: number; y: number } => point !== undefined);
  if (points.length === 0) return null;
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  return {
    left: minX - NODE_WIDTH / 2 - ZONE_PAD_X,
    right: maxX + NODE_WIDTH / 2 + ZONE_PAD_X,
    top: minY - NODE_HEIGHT / 2 - ZONE_PAD_Y,
    bottom: maxY + NODE_HEIGHT / 2 + ZONE_PAD_Y,
  };
}

/**
 * Packet Tracer coordinates can interleave two LANs (one switch row, one
 * host row), so their zone rectangles overlap and the outlines cross
 * through each other's cards. Push each later LAN's own devices right
 * until the rectangles clear each other by ZONE_GAP, keeping the LAN's
 * internal layout untouched. Devices shared between LANs stay put.
 */
function separateLanZones(plan: Plan, devices: PlanDevice[]): PlanDevice[] {
  const groups = lanGroups(plan, devices);
  if (groups.length < 2) return devices;

  const positions = new Map(
    devices.map((device) => [device.name, { x: device.x, y: device.y }]),
  );
  const membership = new Map<string, number>();
  for (const group of groups) {
    for (const name of group.members) {
      membership.set(name, (membership.get(name) ?? 0) + 1);
    }
  }

  const leftmost = (group: LanGroup): number =>
    Math.min(
      ...[...group.members].map((name) => positions.get(name)?.x ?? 0),
    );
  const ordered = [...groups].sort(
    (a, b) => leftmost(a) - leftmost(b) || a.network - b.network || a.vlan - b.vlan,
  );

  const placed: ZoneRect[] = [];
  for (const group of ordered) {
    const movable = [...group.members].filter(
      (name) => membership.get(name) === 1,
    );
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const rect = zoneRect(group.members, positions);
      if (!rect || movable.length === 0) break;
      let shift = 0;
      for (const other of placed) {
        const overlapsRow =
          rect.top < other.bottom && rect.bottom > other.top;
        if (!overlapsRow) continue;
        if (rect.left < other.right + ZONE_GAP && rect.right > other.left) {
          shift = Math.max(shift, other.right + ZONE_GAP - rect.left);
        }
      }
      if (shift <= 0) break;
      for (const name of movable) {
        const point = positions.get(name);
        if (point) point.x += shift;
      }
      const moved = zoneRect(group.members, positions);
      // A shared (immovable) member on the left edge pins the rectangle;
      // shifting again would just drift the rest rightwards forever.
      if (!moved || moved.left === rect.left) break;
    }
    const rect = zoneRect(group.members, positions);
    if (rect) placed.push(rect);
  }

  return devices.map((device) => {
    const position = positions.get(device.name);
    return position ? { ...device, x: position.x, y: position.y } : device;
  });
}

export function lanZones(plan: Plan, laidOut: PlanDevice[]): LanZone[] {
  const deviceByName = new Map(laidOut.map((device) => [device.name, device]));
  return lanGroups(plan, laidOut).flatMap((group, index): LanZone[] => {
    const members = [...group.members]
      .map((name) => deviceByName.get(name))
      .filter((device): device is PlanDevice => device !== undefined);
    if (members.length === 0) return [];
    const minX = Math.min(...members.map((device) => device.x));
    const maxX = Math.max(...members.map((device) => device.x));
    const minY = Math.min(...members.map((device) => device.y));
    const maxY = Math.max(...members.map((device) => device.y));
    return [
      {
        id: `lan-${group.vlan}-${group.subnet.replace(/[^A-Za-z0-9]/g, "-")}`,
        index,
        label: group.vlan > 0 ? `VLAN ${group.vlan} · ${group.subnet}` : group.subnet,
        subnet: group.subnet,
        vlan: group.vlan,
        deviceNames: members.map((device) => device.name).sort(),
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        width: maxX - minX + NODE_WIDTH + ZONE_PAD_X * 2,
        height: maxY - minY + NODE_HEIGHT + ZONE_PAD_Y * 2,
      },
    ];
  });
}

export function buildGraph(
  plan: Plan,
  options?: { layout?: LayoutMode },
): {
  nodes: Node<DeviceNodeData>[];
  edges: Edge<TopologyEdgeData>[];
  zones: LanZone[];
} {
  const devices = plan.devices.filter(isNetworkDevice);
  const coordinateKeys = new Set(
    devices.map((device) => `${device.x}:${device.y}`),
  );
  const hasCoordinates =
    devices.length > 0 &&
    devices.every((device) => device.x !== 0 || device.y !== 0) &&
    coordinateKeys.size === devices.length;
  const laidOut = separateLanZones(
    plan,
    options?.layout === "smart" || !hasCoordinates
      ? smartLayout(plan, devices)
      : resolveCollisions(spreadRows(devices)),
  );
  const positions = new Map(
    laidOut.map((device) => [device.name, { x: device.x, y: device.y }]),
  );
  const deviceByName = new Map(devices.map((device) => [device.name, device]));

  const degree = new Map<string, number>();
  for (const link of plan.links) {
    if (!positions.has(link.device_a) || !positions.has(link.device_b)) continue;
    degree.set(link.device_a, (degree.get(link.device_a) ?? 0) + 1);
    degree.set(link.device_b, (degree.get(link.device_b) ?? 0) + 1);
  }

  const nodes: Node<DeviceNodeData>[] = laidOut.map((device, index) => ({
    id: device.name,
    type: "device",
    position: { x: device.x, y: device.y },
    data: {
      device,
      addresses: Object.values(device.interfaces ?? {}),
      degree: degree.get(device.name) ?? 0,
      index,
    },
  }));

  const edges: Edge<TopologyEdgeData>[] = plan.links.flatMap((link, index): Edge<TopologyEdgeData>[] => {
    const source = positions.get(link.device_a);
    const target = positions.get(link.device_b);
    if (!source || !target) return [];

    const trunk = isTrunkLink(plan, link);
    const deviceA = deviceByName.get(link.device_a);
    const deviceB = deviceByName.get(link.device_b);
    const infrastructure =
      deviceA !== undefined &&
      deviceB !== undefined &&
      !HOST_CATEGORIES.has(categoryOf(deviceA)) &&
      !HOST_CATEGORIES.has(categoryOf(deviceB));
    const cableKey = trunk
      ? "trunk"
      : (link.cable || "straight").toLowerCase();
    const kind = trunk ? "trunk" : infrastructure ? "uplink" : "access";
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const sourceSide =
      Math.abs(dx) >= Math.abs(dy)
        ? dx >= 0
          ? "right"
          : "left"
        : dy >= 0
          ? "bottom"
          : "top";
    const targetSide =
      sourceSide === "right"
        ? "left"
        : sourceSide === "left"
          ? "right"
          : sourceSide === "bottom"
            ? "top"
            : "bottom";

    const labelText = infrastructure || trunk
      ? `${link.port_a} · ${link.port_b}`
      : undefined;

    return [
      {
        id: `link-${index}`,
        source: link.device_a,
        target: link.device_b,
        sourceHandle: `source-${sourceSide}`,
        targetHandle: `target-${targetSide}`,
        label: labelText,
        type: "topology",
        className: `ws-edge ws-edge-${kind}`,
        style: {
          strokeDasharray: trunk ? "5 4" : undefined,
          strokeWidth: trunk ? 1.6 : 1.2,
        },
        data: {
          cable: (link.cable || "straight").toLowerCase(),
          cableKey,
          trunk,
          kind,
          portA: link.port_a,
          portB: link.port_b,
          labelText,
          seed: index,
        },
      },
    ];
  });

  return { nodes, edges, zones: lanZones(plan, laidOut) };
}

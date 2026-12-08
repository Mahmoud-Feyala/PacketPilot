import type { Edge, Node } from "@xyflow/react";
import type { DeviceNodeData } from "../../components/topology/DeviceNode";
import {
  isNetworkDevice,
  type Plan,
  type PlanDevice,
} from "../plan/schema";

const NODE_WIDTH = 172;
const COLUMN_GAP = 28;
const ROW_TOLERANCE = 48;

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

function layoutFallback(devices: PlanDevice[]): PlanDevice[] {
  const groups: Record<string, PlanDevice[]> = {
    router: [],
    switch: [],
    server: [],
    pc: [],
    other: [],
  };
  for (const device of devices) {
    const key =
      device.category === "router" ||
      device.category === "switch" ||
      device.category === "server" ||
      device.category === "pc"
        ? device.category
        : "other";
    groups[key].push(device);
  }
  const ordered = [
    ...groups.router,
    ...groups.switch,
    ...groups.server,
    ...groups.pc,
    ...groups.other,
  ];
  const result: PlanDevice[] = [];
  let y = 60;
  for (const key of ["router", "switch", "server", "pc", "other"]) {
    const list = groups[key];
    if (list.length === 0) continue;
    for (let offset = 0; offset < list.length; offset += 4) {
      const row = list.slice(offset, offset + 4);
      const width = (row.length - 1) * 220;
      row.forEach((device, index) => {
        result.push({
          ...device,
          x: 360 - width / 2 + index * 220,
          y: y + Math.floor(offset / 4) * 140,
        });
      });
    }
    y += Math.ceil(list.length / 4) * 140;
  }
  return result.length > 0 ? result : ordered;
}

export function buildGraph(plan: Plan): {
  nodes: Node<DeviceNodeData>[];
  edges: Edge[];
} {
  const devices = plan.devices.filter(isNetworkDevice);
  const coordinateKeys = new Set(
    devices.map((device) => `${device.x}:${device.y}`),
  );
  const hasCoordinates =
    devices.every((device) => device.x !== 0 || device.y !== 0) &&
    coordinateKeys.size === devices.length;
  const laidOut = spreadRows(hasCoordinates ? devices : layoutFallback(devices));
  const positions = new Map(
    laidOut.map((device) => [device.name, { x: device.x, y: device.y }]),
  );

  const nodes: Node<DeviceNodeData>[] = laidOut.map((device) => ({
    id: device.name,
    type: "device",
    position: { x: device.x, y: device.y },
    data: {
      device,
      addresses: Object.values(device.interfaces ?? {}),
    },
  }));

  const trunkPorts = new Set(
    (
      plan.trunks as Array<{
        switch?: string;
        port?: string;
        interface?: string;
      }>
    )
      .map((trunk) => trunk.port ?? trunk.interface)
      .filter((value): value is string => Boolean(value)),
  );

  const edges: Edge[] = plan.links.flatMap((link, index): Edge[] => {
    const source = positions.get(link.device_a);
    const target = positions.get(link.device_b);
    if (!source || !target) return [];

    const trunk =
      link.cable === "trunk" ||
      trunkPorts.has(link.port_a) ||
      trunkPorts.has(link.port_b);
    const deviceA = devices.find((device) => device.name === link.device_a);
    const deviceB = devices.find((device) => device.name === link.device_b);
    const infrastructure =
      deviceA !== undefined &&
      deviceB !== undefined &&
      !["pc", "laptop", "printer"].includes(deviceA.category) &&
      !["pc", "laptop", "printer"].includes(deviceB.category);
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

    return [
      {
        id: `link-${index}`,
        source: link.device_a,
        target: link.device_b,
        sourceHandle: `source-${sourceSide}`,
        targetHandle: `target-${targetSide}`,
        label: infrastructure
          ? `${link.port_a} · ${link.port_b}`
          : trunk
            ? "trunk"
            : undefined,
        type: "smoothstep",
        style: {
          strokeDasharray: trunk ? "5 4" : undefined,
          strokeWidth: trunk ? 1.6 : 1.2,
        },
        labelBgPadding: [3, 2],
      },
    ];
  });

  return { nodes, edges };
}

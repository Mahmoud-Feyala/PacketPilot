"use client";

import { useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { Maximize2 } from "lucide-react";
import { en } from "@/lib/i18n/en";
import {
  isNetworkDevice,
  planCounts,
  type Plan,
  type PlanDevice,
} from "@/lib/plan/schema";
import { DeviceNode, type DeviceNodeData } from "./DeviceNode";

type Props = {
  plan: Plan | null;
  templates: ReadonlyArray<{ id: string; name: string; text: string }>;
  onPickTemplate: (text: string) => void;
};

const NODE_TYPES = { device: DeviceNode };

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
    const width = (list.length - 1) * 210;
    list.forEach((device, index) => {
      result.push({ ...device, x: 360 - width / 2 + index * 210, y });
    });
    y += 130;
  }
  return result.length > 0 ? result : ordered;
}

function buildGraph(plan: Plan) {
  const devices = plan.devices.filter(isNetworkDevice);
  const hasCoordinates = devices.some((device) => device.x !== 0 || device.y !== 0);
  const laidOut = hasCoordinates ? devices : layoutFallback(devices);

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
    (plan.trunks as Array<{ switch?: string; port?: string; interface?: string }>)
      .map((trunk) => trunk.port ?? trunk.interface)
      .filter((value): value is string => Boolean(value)),
  );

  const edges: Edge[] = plan.links.map((link, index) => {
    const trunk =
      link.cable === "trunk" ||
      trunkPorts.has(link.port_a) ||
      trunkPorts.has(link.port_b);
    return {
      id: `link-${index}`,
      source: link.device_a,
      target: link.device_b,
      label: `${link.port_a} · ${link.port_b}`,
      type: "smoothstep",
      style: {
        strokeDasharray: trunk ? "5 4" : undefined,
        strokeWidth: trunk ? 1.6 : 1.2,
      },
      labelBgPadding: [3, 2] as [number, number],
    };
  });

  return { nodes, edges };
}

function Inner({ plan, templates, onPickTemplate }: Props) {
  const { fitView } = useReactFlow();
  const graph = useMemo(() => (plan ? buildGraph(plan) : null), [plan]);
  const counts = plan ? planCounts(plan) : null;

  return (
    <>
      <div className="panel-head">
        <h2>{en.canvas.title}</h2>
        {counts ? (
          <span className="hint mono">
            {counts.devices} {en.canvas.devices} · {counts.links} {en.canvas.links}
            {counts.vlans > 0 ? ` · ${counts.vlans} ${en.canvas.vlans}` : ""}
          </span>
        ) : null}
        <span className="spacer" />
        {graph ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void fitView({ padding: 0.2, duration: 300 })}
          >
            <Maximize2 size={12} />
            {en.canvas.fit}
          </button>
        ) : null}
      </div>

      <div className="canvas-wrap">
        {graph ? (
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.25}
            maxZoom={1.6}
            nodeOrigin={[0.5, 0.5]}
            nodesConnectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1}
              color="var(--grid-dot)"
            />
            <MiniMap
              pannable
              zoomable
              nodeStrokeWidth={2}
              maskColor="color-mix(in srgb, var(--bg) 72%, transparent)"
              nodeColor={(node) => {
                const data = node.data as DeviceNodeData;
                if (data.device.category === "router") return "var(--accent)";
                if (data.device.category === "switch") return "var(--text-2)";
                return "var(--muted)";
              }}
            />
          </ReactFlow>
        ) : (
          <div className="canvas-empty">
            <div className="canvas-empty-inner">
              <h3>{en.canvas.emptyTitle}</h3>
              <p>{en.canvas.emptyBody}</p>
              <div className="templates" style={{ justifyContent: "center" }}>
                {templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="chip"
                    onClick={() => onPickTemplate(template.text)}
                  >
                    {template.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {graph ? (
          <div className="canvas-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ borderColor: "var(--accent)" }} />
              {en.canvas.router}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" />
              {en.canvas.switch}
            </span>
            <span className="legend-item">
              <span className="legend-line" />
              {en.canvas.access}
            </span>
            <span className="legend-item">
              <span className="legend-line" data-trunk="true" />
              {en.canvas.trunk}
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}

export function TopologyCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

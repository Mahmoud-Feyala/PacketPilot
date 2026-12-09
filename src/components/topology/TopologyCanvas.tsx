"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
} from "@xyflow/react";
import { en } from "@/lib/i18n/en";
import {
  buildGraph,
  LAN_ZONE_COLORS,
  type LanZone,
  type LayoutMode,
  type TopologyEdgeData,
} from "@/lib/topology/graph";
import { planCounts, type Plan } from "@/lib/plan/schema";
import { DeviceNode, type DeviceNodeData } from "./DeviceNode";
import { LanZoneNode } from "./LanZoneNode";

type FlowNode = Node<DeviceNodeData> | Node<LanZone>;
import { TopologyLinkEdge } from "./TopologyEdge";
import { TopologyToolbar } from "@/components/lab/topology/TopologyToolbar";

type Props = {
  plan: Plan;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  filterCable?: string | null;
};

const NODE_TYPES = { device: DeviceNode, zone: LanZoneNode };
const EDGE_TYPES = { topology: TopologyLinkEdge };

/* Grayscale category ramp for the minimap; mirrors --cat-* in globals.css. */
const CATEGORY_COLORS: Record<"dark" | "light", Record<string, string>> = {
  dark: {
    router: "#fafafa",
    switch: "#d4d4d8",
    server: "#a8a8b3",
    pc: "#8e8e98",
    laptop: "#bdbdc6",
    access_point: "#e4e4e7",
    wireless: "#e4e4e7",
    printer: "#777781",
  },
  light: {
    router: "#09090b",
    switch: "#27272a",
    server: "#44444d",
    pc: "#52525b",
    laptop: "#5c5c66",
    access_point: "#18181b",
    wireless: "#18181b",
    printer: "#71717a",
  },
};

function Stage({
  plan,
  selectedId,
  onSelect,
  showLabels,
  onToggleLabels,
  filterCable,
}: Props) {
  const { fitView, zoomIn, zoomOut, setCenter, getZoom } = useReactFlow();
  const [layout, setLayout] = useState<LayoutMode>("plan");
  const [showZones, setShowZones] = useState(true);
  const [showTraffic, setShowTraffic] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [colorMode, setColorMode] = useState<"dark" | "light">("dark");
  const wrapRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(100);
  const [fullscreen, setFullscreen] = useState(false);

  const graph = useMemo(() => buildGraph(plan, { layout }), [plan, layout]);
  const graphKey = useMemo(
    () =>
      graph.nodes
        .map((node) => `${node.id}:${node.position.x},${node.position.y}`)
        .join("|"),
    [graph],
  );

  const mergedNodes = useMemo<FlowNode[]>(() => {
    const zoneNodes: FlowNode[] = showZones
      ? graph.zones.map((zone) => ({
          id: zone.id,
          type: "zone",
          position: { x: zone.x, y: zone.y },
          data: zone,
          draggable: false,
          selectable: false,
          deletable: false,
          style: { width: zone.width, height: zone.height, zIndex: -1 },
        }))
      : [];
    return [...zoneNodes, ...graph.nodes];
  }, [graph, showZones]);

  const [nodes, setNodes] = useNodesState<FlowNode>(mergedNodes);
  const [edges, setEdges] = useEdgesState(graph.edges);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShowTraffic(false);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setColorMode(root.dataset.theme === "light" ? "light" : "dark");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  // A new plan (or a layout switch) starts from the computed positions;
  // afterwards nodes are free to drag and keep their places.
  useEffect(() => {
    setNodes(mergedNodes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphKey, showZones]);

  useEffect(() => {
    setNodes((current) =>
      current.map((node) =>
        node.type === "device" ? { ...node, selected: node.id === selectedId } : node,
      ),
    );
  }, [selectedId, setNodes]);

  const focusId = selectedId ?? hoverId;
  const neighbours = useMemo(() => {
    const set = new Set<string>();
    if (!focusId) return set;
    for (const edge of graph.edges) {
      if (edge.source === focusId) set.add(edge.target);
      if (edge.target === focusId) set.add(edge.source);
    }
    return set;
  }, [graph.edges, focusId]);
  useEffect(() => {
    setNodes((current) =>
      current.map((node) => {
        if (node.type !== "device") return node;
        const data = node.data as DeviceNodeData;
        const dimmed = Boolean(
          focusId && node.id !== focusId && !neighbours.has(node.id),
        );
        if (data.dimmed === dimmed) return node;
        return { ...node, data: { ...data, dimmed } };
      }),
    );
  }, [focusId, neighbours, setNodes]);

  useEffect(() => {
    setEdges(
      graph.edges.map((edge) => {
        const cableMismatch = Boolean(
          filterCable && edge.data?.cableKey !== filterCable,
        );
        const touchesFocus = Boolean(
          focusId && (edge.source === focusId || edge.target === focusId),
        );
        const dimmed = Boolean(
          (focusId && !touchesFocus) || cableMismatch,
        );
        const base = edge.data;
        const data: TopologyEdgeData = {
          cable: base?.cable ?? "straight",
          cableKey: base?.cableKey ?? "straight",
          trunk: base?.trunk ?? false,
          kind: base?.kind ?? "access",
          portA: base?.portA ?? "",
          portB: base?.portB ?? "",
          labelText: base?.labelText,
          seed: base?.seed ?? 0,
          showLabel: showLabels && !dimmed,
          animateTraffic: showTraffic && !dimmed,
          dimmed,
          highlighted: touchesFocus,
        };
        const next: Edge<TopologyEdgeData> = {
          ...edge,
          selected: touchesFocus && Boolean(selectedId),
          data,
        };
        return next;
      }),
    );
  }, [
    graph,
    showLabels,
    showTraffic,
    focusId,
    selectedId,
    filterCable,
    setEdges,
  ]);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const fit = useCallback(() => {
    void fitView({ padding: 0.18, duration: 350 });
  }, [fitView]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const fitNow = () => {
      void fitView({ padding: 0.18, duration: 0 });
    };
    const timers = [120, 400].map((delay) => window.setTimeout(fitNow, delay));
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(fitNow);
    });
    observer.observe(node);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) fitNow();
    });
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [graphKey, fitView]);

  useEffect(() => {
    const onChange = () =>
      setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const node = wrapRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void node.requestFullscreen?.();
    }
  }, []);

  const handleLayoutChange = useCallback(
    (next: LayoutMode) => {
      setLayout(next);
      window.setTimeout(() => void fitView({ padding: 0.18, duration: 450 }), 60);
    },
    [fitView],
  );

  const handleResetLayout = useCallback(() => {
    setNodes(mergedNodes);
    window.setTimeout(() => void fitView({ padding: 0.18, duration: 450 }), 60);
  }, [mergedNodes, fitView, setNodes]);

  const focusNode = useCallback(
    (id: string) => {
      const node = nodesRef.current.find((item) => item.id === id);
      onSelect(id);
      if (!node) return;
      const zoom = Math.max(getZoom(), 1);
      void setCenter(node.position.x, node.position.y, {
        zoom,
        duration: 450,
      });
    },
    [getZoom, onSelect, setCenter],
  );

  const counts = useMemo(() => planCounts(plan), [plan]);

  return (
    <>
      <TopologyToolbar
        onFit={fit}
        onZoomIn={() => void zoomIn({ duration: 180 })}
        onZoomOut={() => void zoomOut({ duration: 180 })}
        zoomPct={zoomPct}
        showLabels={showLabels}
        onToggleLabels={onToggleLabels}
        showTraffic={showTraffic}
        onToggleTraffic={() => setShowTraffic((value) => !value)}
        showMinimap={showMinimap}
        onToggleMinimap={() => setShowMinimap((value) => !value)}
        showZones={showZones}
        onToggleZones={
          graph.zones.length > 0
            ? () => setShowZones((value) => !value)
            : undefined
        }
        layout={layout}
        onLayoutChange={handleLayoutChange}
        onResetLayout={handleResetLayout}
        devices={graph.nodes.map((node) => ({
          id: node.id,
          name: node.id,
          category: node.data.device.category,
        }))}
        onLocate={focusNode}
        fullscreen={fullscreen}
        onToggleFullscreen={toggleFullscreen}
        disabled={graph.nodes.length === 0}
      />
      <div className="ws-topology-canvas" ref={wrapRef}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={(changes: NodeChange<FlowNode>[]) =>
            setNodes((current) => applyNodeChanges(changes, current))
          }
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.08}
          maxZoom={2.5}
          colorMode={colorMode}
          nodeOrigin={[0.5, 0.5]}
          nodesConnectable={false}
          nodesDraggable
          deleteKeyCode={null}
          elementsSelectable
          onNodeClick={(_, node) => {
            if (node.type === "device") onSelect(node.id);
          }}
          onNodeDoubleClick={(_, node) => {
            if (node.type === "device") focusNode(node.id);
          }}
          onNodeMouseEnter={(_, node) => {
            if (node.type === "device") setHoverId(node.id);
          }}
          onNodeMouseLeave={() => setHoverId(null)}
          onPaneClick={() => onSelect(null)}
          onMove={(_, viewport) => {
            const pct = Math.round(viewport.zoom * 100);
            if (pct !== zoomRef.current) {
              zoomRef.current = pct;
              setZoomPct(pct);
            }
          }}
          aria-label={en.canvas.title}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="var(--grid-dot)"
          />
          {showMinimap ? (
            <MiniMap
              className="ws-minimap"
              pannable
              zoomable
              nodeColor={(node) => {
                if (node.type === "zone") {
                  const zone = node.data as LanZone;
                  return LAN_ZONE_COLORS[zone.index % LAN_ZONE_COLORS.length].stroke;
                }
                return (
                  CATEGORY_COLORS[colorMode][
                    (node.data as DeviceNodeData | undefined)?.device?.category ??
                      ""
                  ] ??
                  (colorMode === "light" ? "#09090b" : "#f4f4f5")
                );
              }}
              maskColor={
                colorMode === "light"
                  ? "rgba(250, 250, 250, 0.72)"
                  : "rgba(9, 9, 11, 0.72)"
              }
            />
          ) : null}
          <Panel position="bottom-left" className="ws-topology-panel">
            <span className="mono-value">
              {counts.devices} {en.canvas.devices}
            </span>
            <span aria-hidden="true">·</span>
            <span className="mono-value">
              {counts.links} {en.canvas.links}
            </span>
            {counts.vlans > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="mono-value">
                  {counts.vlans} {en.canvas.vlans}
                </span>
              </>
            ) : null}
            <span className="ws-topology-panel-hint">
              {en.workspace.topology.dragHint}
            </span>
          </Panel>
        </ReactFlow>
      </div>
    </>
  );
}

export function TopologyCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Stage {...props} />
    </ReactFlowProvider>
  );
}

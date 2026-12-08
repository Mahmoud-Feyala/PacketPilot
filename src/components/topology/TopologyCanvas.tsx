"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { en } from "@/lib/i18n/en";
import { buildGraph } from "@/lib/topology/graph";
import type { Plan } from "@/lib/plan/schema";
import { DeviceNode } from "./DeviceNode";
import { TopologyToolbar } from "@/components/lab/topology/TopologyToolbar";

type Props = {
  plan: Plan;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
};

const NODE_TYPES = { device: DeviceNode };

function Stage({ plan, selectedId, onSelect, showLabels, onToggleLabels }: Props) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const graph = useMemo(() => buildGraph(plan), [plan]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const nodes = useMemo(
    () => graph.nodes.map((node) => ({ ...node, selected: node.id === selectedId })),
    [graph.nodes, selectedId],
  );

  const edges = useMemo(() => {
    if (showLabels) return graph.edges;
    return graph.edges.map((edge) => ({ ...edge, label: undefined }));
  }, [graph.edges, showLabels]);

  const fit = useCallback(() => {
    void fitView({ padding: 0.18, duration: 250 });
  }, [fitView]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const fitNow = () => {
      void fitView({ padding: 0.18, duration: 0 });
    };
    // Custom node sizes and the surrounding layout settle after the first
    // paint, so fit again once measurements and webfonts are ready.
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
  }, [graph.nodes, fitView]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === wrapRef.current);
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

  return (
    <>
      <TopologyToolbar
        onFit={fit}
        onZoomIn={() => void zoomIn({ duration: 180 })}
        onZoomOut={() => void zoomOut({ duration: 180 })}
        showLabels={showLabels}
        onToggleLabels={onToggleLabels}
        fullscreen={fullscreen}
        onToggleFullscreen={toggleFullscreen}
        disabled={graph.nodes.length === 0}
      />
      <div className="ws-topology-canvas" ref={wrapRef}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.1}
          maxZoom={1.8}
          nodeOrigin={[0.5, 0.5]}
          nodesConnectable={false}
          nodesDraggable={false}
          elementsSelectable
          onNodeClick={(_, node) => onSelect(node.id)}
          onPaneClick={() => onSelect(null)}
          aria-label={en.canvas.title}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--grid-dot)" />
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

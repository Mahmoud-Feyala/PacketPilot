"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { Maximize2 } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { buildGraph } from "@/lib/topology/graph";
import { planCounts, type Plan } from "@/lib/plan/schema";
import { DeviceNode } from "./DeviceNode";

type Props = {
  plan: Plan | null;
  templates: ReadonlyArray<{ id: string; name: string; text: string }>;
  onPickTemplate: (text: string) => void;
};

const NODE_TYPES = { device: DeviceNode };

function Inner({ plan, templates, onPickTemplate }: Props) {
  const { fitView } = useReactFlow();
  const graph = useMemo(() => (plan ? buildGraph(plan) : null), [plan]);
  const counts = plan && graph?.nodes.length
    ? { ...planCounts(plan), links: graph.edges.length }
    : null;
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || !graph?.nodes.length) return;
    const fit = () => {
      void fitView({ padding: 0.18, duration: 0 });
    };
    // Custom node sizes and surrounding layout settle after the first paint,
    // so fit again once measurements and webfonts are ready.
    const timers = [120, 400].map((delay) => window.setTimeout(fit, delay));
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(fit);
    });
    observer.observe(node);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) fit();
    });
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [graph, fitView]);

  return (
    <section className="panel topology">
      <div className="panel-head">
        <h2>{en.canvas.title}</h2>
        {counts ? (
          <span className="hint mono">
            {counts.devices} {en.canvas.devices} · {counts.links} {en.canvas.links}
            {counts.vlans > 0 ? ` · ${counts.vlans} ${en.canvas.vlans}` : ""}
          </span>
        ) : null}
        <span className="spacer" />
        {graph?.nodes.length ? (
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

      <div className="canvas-wrap" ref={wrapRef}>
        {graph?.nodes.length ? (
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.1}
            maxZoom={1.6}
            nodeOrigin={[0.5, 0.5]}
            nodesConnectable={false}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1}
              color="var(--grid-dot)"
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
      </div>

      {graph?.nodes.length ? (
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
    </section>
  );
}

export function TopologyCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

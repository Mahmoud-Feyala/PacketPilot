"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import { cableStroke, type TopologyEdgeData } from "@/lib/topology/graph";

/**
 * Curved link with an optional travelling packet. The packet is an SVG
 * `animateMotion` dot that follows the same bezier path, so it stays glued
 * to the link while nodes are dragged around.
 */
export const TopologyLinkEdge = memo(function TopologyLinkEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps & { data?: TopologyEdgeData }) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.22,
  });

  const kind = data?.kind ?? "access";
  const cableKey = data?.cableKey ?? "straight";
  const dimmed = Boolean(data?.dimmed);
  const highlighted = Boolean(selected || data?.highlighted);
  const stroke = highlighted ? "var(--accent)" : cableStroke(cableKey, kind);
  const duration = 2.8 + ((data?.seed ?? 0) % 5) * 0.35;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke,
          strokeWidth: highlighted ? 2.4 : data?.trunk ? 1.8 : 1.4,
          strokeDasharray: data?.trunk ? "6 5" : undefined,
          opacity: dimmed ? 0.14 : highlighted ? 1 : 0.85,
        }}
      />
      {data?.animateTraffic && !dimmed ? (
        <g className="ws-edge-packet" aria-hidden="true">
          <circle r="4.5" fill={stroke} opacity="0.25">
            <animateMotion dur={`${duration}s`} repeatCount="indefinite" path={path} />
          </circle>
          <circle r="2.2" fill={stroke}>
            <animateMotion dur={`${duration}s`} repeatCount="indefinite" path={path} />
          </circle>
          <circle r="4.5" fill={stroke} opacity="0.25">
            <animateMotion
              dur={`${duration}s`}
              begin={`${-duration / 2}s`}
              repeatCount="indefinite"
              path={path}
            />
          </circle>
          <circle r="2.2" fill={stroke}>
            <animateMotion
              dur={`${duration}s`}
              begin={`${-duration / 2}s`}
              repeatCount="indefinite"
              path={path}
            />
          </circle>
        </g>
      ) : null}
      {data?.showLabel && data.labelText ? (
        <EdgeLabelRenderer>
          <div
            className="ws-edge-label"
            data-dimmed={dimmed ? "true" : "false"}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {data.labelText}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});

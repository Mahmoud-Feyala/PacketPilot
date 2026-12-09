"use client";

import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { en } from "@/lib/i18n/en";
import { LAN_ZONE_COLORS, type LanZone } from "@/lib/topology/graph";

export type LanZoneNodeData = LanZone;

/** Coloured rounded rectangle drawn behind one LAN's switch and hosts. Non-interactive. */
export const LanZoneNode = memo(function LanZoneNode({
  data,
}: NodeProps & { data: LanZoneNodeData }) {
  const color = LAN_ZONE_COLORS[data.index % LAN_ZONE_COLORS.length];
  return (
    <div
      className="ws-zone"
      data-zone-index={data.index}
      style={{
        borderColor: color.stroke,
        backgroundColor: `${color.fill}26`,
      }}
      aria-hidden="true"
    >
      <span className="ws-zone-label" style={{ borderColor: color.stroke }}>
        <span className="ws-zone-label-dot" style={{ backgroundColor: color.stroke }} />
        <span>
          {en.workspace.topology.lan} {data.index + 1}
          {data.vlan > 0 ? ` · VLAN ${data.vlan}` : ""} — {data.subnet}
          <span className="ws-zone-label-count">
            {" "}
            · {data.deviceNames.length} {en.canvas.devices}
          </span>
        </span>
      </span>
    </div>
  );
});

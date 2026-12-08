"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Laptop,
  Monitor,
  Network,
  Printer,
  Router,
  Server,
  Wifi,
} from "lucide-react";
import type { PlanDevice } from "@/lib/plan/schema";

export type DeviceNodeData = {
  device: PlanDevice;
  addresses: string[];
};

const ICONS = {
  router: Router,
  switch: Network,
  pc: Monitor,
  laptop: Laptop,
  server: Server,
  access_point: Wifi,
  wireless: Wifi,
  printer: Printer,
} as const;

function iconFor(device: PlanDevice) {
  if (device.wireless) return Wifi;
  const category = device.category.toLowerCase();
  return ICONS[category as keyof typeof ICONS] ?? Network;
}

export const DeviceNode = memo(function DeviceNode({
  data,
  selected,
}: NodeProps & { data: DeviceNodeData }) {
  const device = data.device;
  const Icon = iconFor(device);
  const role = (device.role || device.category).replace(/_/g, " ");

  return (
    <div
      className="device-node"
      data-selected={selected ? "true" : "false"}
      data-category={device.category}
    >
      <Handle
        id="target-top"
        type="target"
        position={Position.Top}
        style={{ opacity: 0 }}
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        style={{ opacity: 0 }}
      />
      <Handle
        id="target-bottom"
        type="target"
        position={Position.Bottom}
        style={{ opacity: 0 }}
      />
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        style={{ opacity: 0 }}
      />
      <div className="device-node-head">
        <span className="icon">
          <Icon size={13} strokeWidth={1.8} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="device-node-name">{device.name}</div>
          <div className="device-node-model">{device.model}</div>
        </div>
      </div>
      <div className="device-node-body">
        {data.addresses.length === 0 ? (
          <span className="device-node-ip" style={{ color: "var(--muted)" }}>
            {role}
          </span>
        ) : (
          data.addresses.slice(0, 2).map((address) => (
            <span key={address} className="device-node-ip" title={address}>
              {address}
            </span>
          ))
        )}
        <div className="device-node-meta">
          {device.vlan > 0 ? (
            <span className="tag" data-accent="true">
              VLAN {device.vlan}
            </span>
          ) : null}
          {device.wireless ? <span className="tag">wireless</span> : null}
        </div>
      </div>
      <Handle
        id="source-top"
        type="source"
        position={Position.Top}
        style={{ opacity: 0 }}
      />
      <Handle
        id="source-right"
        type="source"
        position={Position.Right}
        style={{ opacity: 0 }}
      />
      <Handle
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        style={{ opacity: 0 }}
      />
      <Handle
        id="source-left"
        type="source"
        position={Position.Left}
        style={{ opacity: 0 }}
      />
    </div>
  );
});

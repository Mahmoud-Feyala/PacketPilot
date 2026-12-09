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
import { en } from "@/lib/i18n/en";
import type { PlanDevice } from "@/lib/plan/schema";

export type DeviceNodeData = {
  device: PlanDevice;
  addresses: string[];
  degree?: number;
  index?: number;
  dimmed?: boolean;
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
  const degree = data.degree ?? 0;
  const extra = data.addresses.length - 2;
  const delay = Math.min((data.index ?? 0) * 45, 540);

  return (
    <div
      className="ws-node"
      data-selected={selected ? "true" : "false"}
      data-category={device.category}
      data-dimmed={data.dimmed ? "true" : "false"}
      style={{ animationDelay: `${delay}ms` }}
    >
      <Handle id="target-top" type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle id="target-right" type="target" position={Position.Right} style={{ opacity: 0 }} />
      <Handle id="target-bottom" type="target" position={Position.Bottom} style={{ opacity: 0 }} />
      <Handle id="target-left" type="target" position={Position.Left} style={{ opacity: 0 }} />

      <div className="ws-node-head">
        <span className="ws-node-icon">
          <Icon size={13} strokeWidth={1.8} />
        </span>
        <div className="ws-node-title">
          <div className="ws-node-name">{device.name}</div>
          <div className="ws-node-model">{device.model}</div>
        </div>
        {degree > 0 ? (
          <span
            className="ws-node-degree"
            title={`${degree} ${en.workspace.topology.peers.toLowerCase()}`}
          >
            {degree}
          </span>
        ) : null}
      </div>

      <div className="ws-node-body">
        {data.addresses.length === 0 ? (
          <span className="ws-node-ip" data-muted="true">
            {role}
          </span>
        ) : (
          <>
            {data.addresses.slice(0, 2).map((address) => (
              <span key={address} className="ws-node-ip" title={address}>
                {address}
              </span>
            ))}
            {extra > 0 ? (
              <span className="ws-node-more" title={data.addresses.join(" · ")}>
                +{extra}
              </span>
            ) : null}
          </>
        )}
        <div className="ws-node-meta">
          {device.vlan > 0 ? <span className="ws-node-tag">{`VLAN ${device.vlan}`}</span> : null}
          {device.wireless ? (
            <span className="ws-node-tag">
              <Wifi size={9} />
              {en.workspace.topology.wireless}
            </span>
          ) : null}
          {data.addresses.length > 0 ? (
            <span
              className="ws-node-tag"
              title={en.workspace.topology.interfaces}
            >
              {data.addresses.length === 1
                ? `1 ${en.workspace.topology.interfaceOne}`
                : `${data.addresses.length} ${en.workspace.topology.interfaces.toLowerCase()}`}
            </span>
          ) : null}
        </div>
      </div>

      <Handle id="source-top" type="source" position={Position.Top} style={{ opacity: 0 }} />
      <Handle id="source-right" type="source" position={Position.Right} style={{ opacity: 0 }} />
      <Handle id="source-bottom" type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <Handle id="source-left" type="source" position={Position.Left} style={{ opacity: 0 }} />
    </div>
  );
});

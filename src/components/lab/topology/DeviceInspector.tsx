"use client";

import { useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Laptop,
  Monitor,
  Network,
  Printer,
  Router,
  Server,
  Wifi,
  X,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Plan, PlanDevice } from "@/lib/plan/schema";
import { shortInterface } from "@/lib/lab/format";
import { devicePeers } from "@/lib/topology/inspect";
import { toast } from "@/lib/workspace/toast";

const CABLE_LABEL = en.workspace.topology.cable;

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

function cableLabel(cable: string): string {
  return CABLE_LABEL[cable as keyof typeof CABLE_LABEL] ?? CABLE_LABEL.other;
}

function iconFor(device: PlanDevice) {
  if (device.wireless) return Wifi;
  const category = device.category.toLowerCase();
  return ICONS[category as keyof typeof ICONS] ?? Network;
}

/**
 * Everything here is read from the saved plan: the device, its interfaces and
 * the links that touch it. Nothing is inferred from the agent's prose.
 * Clicking a connection jumps the canvas selection to that device.
 */
export function DeviceInspector({
  plan,
  device,
  onClose,
  onSelectDevice,
}: {
  plan: Plan;
  device: PlanDevice;
  onClose: () => void;
  onSelectDevice?: (id: string) => void;
}) {
  const copy = en.workspace.topology;
  const peers = devicePeers(plan, device.name);
  const interfaces = Object.entries(device.interfaces ?? {});
  const Icon = iconFor(device);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyAddress = async (key: string, address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedKey(key);
      toast(copy.copied);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      toast(en.errors.generic, "error");
    }
  };

  return (
    <aside
      className="ws-inspector"
      data-category={device.category}
      aria-label={copy.inspector}
    >
      <header className="ws-inspector-head">
        <span className="ws-inspector-icon">
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <div>
          <strong>{device.name}</strong>
          <span>
            {device.model} · {(device.role || device.category).replace(/_/g, " ")}
          </span>
        </div>
        <button
          type="button"
          className="ws-icon-btn"
          aria-label={copy.close}
          title={copy.close}
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </header>

      <div className="ws-inspector-body">
        <div className="ws-inspector-stats">
          <div className="ws-inspector-stat">
            <strong>{peers.length}</strong>
            <span>{copy.peers}</span>
          </div>
          <div className="ws-inspector-stat">
            <strong>{interfaces.length}</strong>
            <span>{copy.interfaces}</span>
          </div>
          <div className="ws-inspector-stat">
            <strong>{device.vlan > 0 ? device.vlan : "—"}</strong>
            <span>{copy.vlan}</span>
          </div>
        </div>

        <dl className="ws-kv">
          {device.gateway ? (
            <>
              <dt>{copy.gateway}</dt>
              <dd className="mono-value">{device.gateway}</dd>
            </>
          ) : null}
          {device.wireless ? (
            <>
              <dt>{copy.wireless}</dt>
              <dd>{device.ap ? device.ap : "yes"}</dd>
            </>
          ) : null}
        </dl>

        <h3>{copy.interfaces}</h3>
        {interfaces.length === 0 ? (
          <p className="ws-inspector-note">{copy.noAddress}</p>
        ) : (
          <ul className="ws-inspector-list">
            {interfaces.map(([name, address]) => (
              <li key={name} className="ws-inspector-row">
                <code>{shortInterface(name)}</code>
                <span className="mono-value">{address}</span>
                <button
                  type="button"
                  className="ws-icon-btn ws-inspector-copy"
                  aria-label={`${copy.copyAddress}: ${address}`}
                  title={copy.copyAddress}
                  data-copied={copiedKey === name ? "true" : "false"}
                  onClick={() => void copyAddress(name, address)}
                >
                  {copiedKey === name ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </li>
            ))}
          </ul>
        )}

        <h3>{copy.peers}</h3>
        {peers.length === 0 ? (
          <p className="ws-inspector-note">{copy.noPeers}</p>
        ) : (
          <ul className="ws-inspector-list">
            {peers.map((peer) => (
              <li key={`${peer.name}-${peer.port}`}>
                <button
                  type="button"
                  className="ws-inspector-peer"
                  data-trunk={peer.trunk ? "true" : "false"}
                  onClick={() => onSelectDevice?.(peer.name)}
                  title={peer.name}
                >
                  <code>{shortInterface(peer.port)}</code>
                  <span>
                    {peer.name} · {shortInterface(peer.peerPort)} ·{" "}
                    {cableLabel(peer.cable)}
                    {peer.trunk ? " · trunk" : ""}
                  </span>
                  <ChevronRight size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

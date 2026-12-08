"use client";

import { X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Plan, PlanDevice } from "@/lib/plan/schema";
import { shortInterface } from "@/lib/lab/format";
import { devicePeers } from "@/lib/topology/inspect";

const CABLE_LABEL = en.workspace.topology.cable;

function cableLabel(cable: string): string {
  return CABLE_LABEL[cable as keyof typeof CABLE_LABEL] ?? CABLE_LABEL.other;
}

/**
 * Everything here is read from the saved plan: the device, its interfaces and
 * the links that touch it. Nothing is inferred from the agent's prose.
 */
export function DeviceInspector({
  plan,
  device,
  onClose,
}: {
  plan: Plan;
  device: PlanDevice;
  onClose: () => void;
}) {
  const copy = en.workspace.topology;
  const peers = devicePeers(plan, device.name);
  const interfaces = Object.entries(device.interfaces ?? {});

  return (
    <aside className="ws-inspector" aria-label={copy.inspector}>
      <header className="ws-inspector-head">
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
        <dl className="ws-kv">
          {device.vlan > 0 ? (
            <>
              <dt>{copy.vlan}</dt>
              <dd>{device.vlan}</dd>
            </>
          ) : null}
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
              <li key={name}>
                <code>{shortInterface(name)}</code>
                <span className="mono-value">{address}</span>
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
                <code>{shortInterface(peer.port)}</code>
                <span>
                  {peer.name} · {shortInterface(peer.peerPort)} · {cableLabel(peer.cable)}
                  {peer.trunk ? " · trunk" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

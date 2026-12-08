"use client";

import { useEffect, useState } from "react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { TopologyCanvas } from "@/components/topology/TopologyCanvas";
import { TopologyLegend } from "./TopologyLegend";
import { DeviceInspector } from "./DeviceInspector";

export function TopologyTab() {
  const { lab } = useLab();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);

  // A device that disappears from the plan (a new run) cannot stay selected.
  useEffect(() => {
    if (!lab?.plan || !selectedId) return;
    if (!lab.plan.devices.some((device) => device.name === selectedId)) setSelectedId(null);
  }, [lab?.plan, selectedId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!lab) return null;
  const plan = lab.plan;

  if (!plan) {
    return (
      <div className="ws-content">
        <div className="ws-empty">
          <strong>{en.workspace.states.noPlan}</strong>
          <span>{en.workspace.states.noPlanBody}</span>
        </div>
      </div>
    );
  }

  const selected = selectedId
    ? plan.devices.find((device) => device.name === selectedId) ?? null
    : null;

  return (
    <div className="ws-content ws-topology-page">
      <div className="ws-topology-stage">
        <TopologyCanvas
          plan={plan}
          selectedId={selectedId}
          onSelect={setSelectedId}
          showLabels={showLabels}
          onToggleLabels={() => setShowLabels((value) => !value)}
        />
        <div className="ws-topology-foot">
          <TopologyLegend plan={plan} />
          <span className="ws-topology-hint">{en.workspace.topology.selectHint}</span>
        </div>
      </div>
      {selected ? (
        <DeviceInspector plan={plan} device={selected} onClose={() => setSelectedId(null)} />
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { TopologyCanvas } from "@/components/topology/TopologyCanvas";
import { TopologyLegend } from "./TopologyLegend";
import { DeviceInspector } from "./DeviceInspector";
import { cableTypes } from "@/lib/topology/inspect";

export function TopologyTab() {
  const { lab } = useLab();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [filterCable, setFilterCable] = useState<string | null>(null);

  // A device that disappears from the plan (a new run) cannot stay selected.
  useEffect(() => {
    if (!lab?.plan || !selectedId) return;
    if (!lab.plan.devices.some((device) => device.name === selectedId)) setSelectedId(null);
  }, [lab?.plan, selectedId]);

  // A cable filter from a previous plan must not dim the whole new canvas.
  useEffect(() => {
    if (!lab?.plan || !filterCable) return;
    if (!cableTypes(lab.plan).includes(filterCable)) setFilterCable(null);
  }, [lab?.plan, filterCable]);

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
          filterCable={filterCable}
        />
        <div className="ws-topology-foot">
          <TopologyLegend plan={plan} active={filterCable} onToggle={setFilterCable} />
          <span className="ws-topology-hint">{en.workspace.topology.selectHint}</span>
        </div>
      </div>
      {selected ? (
        <DeviceInspector
          plan={plan}
          device={selected}
          onClose={() => setSelectedId(null)}
          onSelectDevice={setSelectedId}
        />
      ) : null}
    </div>
  );
}

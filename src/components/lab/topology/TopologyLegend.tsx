"use client";

import { en } from "@/lib/i18n/en";
import type { Plan } from "@/lib/plan/schema";
import { cableTypes } from "@/lib/topology/inspect";

const CABLE_LABEL = en.workspace.topology.cable;

function label(cable: string): string {
  return CABLE_LABEL[cable as keyof typeof CABLE_LABEL] ?? CABLE_LABEL.other;
}

/** Only the link types the saved plan actually uses. */
export function TopologyLegend({ plan }: { plan: Plan }) {
  const types = cableTypes(plan);
  if (types.length === 0) return null;

  return (
    <div className="ws-topology-legend" aria-label={en.workspace.topology.legend}>
      <span className="ws-topology-legend-title">{en.workspace.topology.legend}</span>
      {types.map((cable) => (
        <span className="ws-topology-legend-item" key={cable}>
          <span className="ws-topology-legend-line" data-trunk={cable === "trunk" ? "true" : "false"} />
          {label(cable)}
        </span>
      ))}
    </div>
  );
}

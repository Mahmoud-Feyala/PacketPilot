"use client";

import { X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Plan } from "@/lib/plan/schema";
import { cableTypes } from "@/lib/topology/inspect";

const CABLE_LABEL = en.workspace.topology.cable;

function label(cable: string): string {
  return CABLE_LABEL[cable as keyof typeof CABLE_LABEL] ?? CABLE_LABEL.other;
}

/**
 * Only the link types the saved plan actually uses. Clicking a chip dims
 * every other link on the canvas; clicking again (or Clear) restores all.
 */
export function TopologyLegend({
  plan,
  active,
  onToggle,
}: {
  plan: Plan;
  active: string | null;
  onToggle: (cable: string | null) => void;
}) {
  const types = cableTypes(plan);
  if (types.length === 0) return null;

  return (
    <div
      className="ws-topology-legend"
      aria-label={en.workspace.topology.legend}
      role="group"
    >
      <span className="ws-topology-legend-title">
        {en.workspace.topology.legend}
      </span>
      {types.map((cable) => (
        <button
          type="button"
          key={cable}
          className="ws-topology-legend-chip"
          data-cable={cable}
          data-active={active === cable ? "true" : "false"}
          aria-pressed={active === cable}
          aria-label={`${en.workspace.topology.filterByCable}: ${label(cable)}`}
          title={label(cable)}
          onClick={() => onToggle(active === cable ? null : cable)}
        >
          <span
            className="ws-topology-legend-line"
            data-trunk={cable === "trunk" ? "true" : "false"}
          />
          {label(cable)}
        </button>
      ))}
      {active ? (
        <button
          type="button"
          className="ws-topology-legend-clear"
          onClick={() => onToggle(null)}
        >
          <X size={11} />
          {en.workspace.topology.clearFilter}
        </button>
      ) : null}
    </div>
  );
}

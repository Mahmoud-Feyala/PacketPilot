"use client";

import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { TopologyCanvas } from "@/components/topology/TopologyCanvas";

export function TopologyTab() {
  const { lab } = useLab();
  if (!lab) return null;

  return (
    <div className="ws-content">
      <div className="ws-page-wide">
        <TopologyCanvas
          plan={lab.plan}
          templates={[]}
          onPickTemplate={() => undefined}
        />
      </div>
    </div>
  );
}

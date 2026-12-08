"use client";

import { Maximize, Maximize2, Minimize2, Tag, ZoomIn, ZoomOut } from "lucide-react";
import { en } from "@/lib/i18n/en";

export function TopologyToolbar({
  onFit,
  onZoomIn,
  onZoomOut,
  showLabels,
  onToggleLabels,
  fullscreen,
  onToggleFullscreen,
  disabled,
}: {
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  disabled?: boolean;
}) {
  const copy = en.workspace.topology;

  return (
    <div className="ws-topology-toolbar" role="toolbar" aria-label={en.canvas.title}>
      <button
        type="button"
        className="ws-btn"
        data-size="sm"
        onClick={onFit}
        disabled={disabled}
        title={copy.fit}
      >
        <Maximize size={13} />
        {copy.fit}
      </button>
      <span className="ws-icon-group">
        <button
          type="button"
          className="ws-icon-btn"
          onClick={onZoomOut}
          disabled={disabled}
          aria-label={copy.zoomOut}
          title={copy.zoomOut}
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          className="ws-icon-btn"
          onClick={onZoomIn}
          disabled={disabled}
          aria-label={copy.zoomIn}
          title={copy.zoomIn}
        >
          <ZoomIn size={14} />
        </button>
      </span>
      <button
        type="button"
        className="ws-btn"
        data-size="sm"
        data-active={showLabels ? "true" : "false"}
        aria-pressed={showLabels}
        onClick={onToggleLabels}
        disabled={disabled}
      >
        <Tag size={13} />
        {copy.labels}
      </button>
      <span className="ws-spacer" />
      <button
        type="button"
        className="ws-icon-btn"
        onClick={onToggleFullscreen}
        disabled={disabled}
        aria-label={fullscreen ? copy.exitFullscreen : copy.fullscreen}
        title={fullscreen ? copy.exitFullscreen : copy.fullscreen}
      >
        {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </div>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import {
  Activity,
  Layers,
  Map as MapIcon,
  Maximize,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { LayoutMode } from "@/lib/topology/graph";

export type ToolbarDevice = { id: string; name: string; category: string };

export function TopologyToolbar({
  onFit,
  onZoomIn,
  onZoomOut,
  zoomPct,
  showLabels,
  onToggleLabels,
  showTraffic,
  onToggleTraffic,
  showMinimap,
  onToggleMinimap,
  showZones,
  onToggleZones,
  layout,
  onLayoutChange,
  onResetLayout,
  devices,
  onLocate,
  fullscreen,
  onToggleFullscreen,
  disabled,
}: {
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoomPct: number;
  showLabels: boolean;
  onToggleLabels: () => void;
  showTraffic: boolean;
  onToggleTraffic: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  showZones?: boolean;
  onToggleZones?: () => void;
  layout: LayoutMode;
  onLayoutChange: (layout: LayoutMode) => void;
  onResetLayout: () => void;
  devices: ToolbarDevice[];
  onLocate: (id: string) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  disabled?: boolean;
}) {
  const copy = en.workspace.topology;
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return devices
      .filter((device) => device.name.toLowerCase().includes(needle))
      .slice(0, 6);
  }, [devices, query]);

  const locate = (id: string) => {
    onLocate(id);
    setQuery("");
    setSearchOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="ws-topology-toolbar" role="toolbar" aria-label={en.canvas.title}>
      <span className="ws-segmented ws-toolbar-layout" role="group" aria-label={copy.layoutGroup}>
        <button
          type="button"
          data-active={layout === "plan"}
          aria-pressed={layout === "plan"}
          disabled={disabled}
          onClick={() => onLayoutChange("plan")}
          title={copy.layoutPlan}
        >
          <Maximize size={12} />
          {copy.layoutPlan}
        </button>
        <button
          type="button"
          data-active={layout === "smart"}
          aria-pressed={layout === "smart"}
          disabled={disabled}
          onClick={() => onLayoutChange("smart")}
          title={copy.layoutSmart}
        >
          <Sparkles size={12} />
          {copy.layoutSmart}
        </button>
      </span>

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
        <span className="ws-toolbar-zoom mono-value" aria-label={`${copy.zoom}: ${zoomPct}%`}>
          {zoomPct}%
        </span>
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
        onClick={onFit}
        disabled={disabled}
        title={copy.fit}
      >
        <Maximize size={13} />
        {copy.fit}
      </button>
      <button
        type="button"
        className="ws-icon-btn"
        onClick={onResetLayout}
        disabled={disabled}
        aria-label={copy.resetLayout}
        title={copy.resetLayout}
      >
        <RotateCcw size={14} />
      </button>

      <span className="ws-toolbar-separator" aria-hidden="true" />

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
      <button
        type="button"
        className="ws-btn"
        data-size="sm"
        data-active={showTraffic ? "true" : "false"}
        aria-pressed={showTraffic}
        onClick={onToggleTraffic}
        disabled={disabled}
        title={copy.traffic}
      >
        <Activity size={13} />
        {copy.traffic}
      </button>
      <button
        type="button"
        className="ws-btn"
        data-size="sm"
        data-active={showMinimap ? "true" : "false"}
        aria-pressed={showMinimap}
        onClick={onToggleMinimap}
        disabled={disabled}
        title={copy.minimap}
      >
        <MapIcon size={13} />
        {copy.minimap}
      </button>
      {onToggleZones ? (
        <button
          type="button"
          className="ws-btn"
          data-size="sm"
          data-active={showZones ? "true" : "false"}
          aria-pressed={Boolean(showZones)}
          onClick={onToggleZones}
          disabled={disabled}
          title={copy.lanZones}
        >
          <Layers size={13} />
          {copy.lanZones}
        </button>
      ) : null}

      <span className="ws-spacer" />

      <div className="ws-toolbar-search">
        <Search size={13} aria-hidden="true" />
        <input
          ref={inputRef}
          value={query}
          disabled={disabled}
          aria-label={copy.searchDevice}
          placeholder={copy.searchPlaceholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setSearchOpen(true);
          }}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && matches[0]) locate(matches[0].id);
            if (event.key === "Escape") {
              setQuery("");
              setSearchOpen(false);
            }
          }}
        />
        {searchOpen && query.trim() ? (
          <ul className="ws-toolbar-results" role="listbox" aria-label={copy.searchDevice}>
            {matches.length === 0 ? (
              <li className="ws-toolbar-empty" role="option" aria-selected="false">
                {copy.noDevices}
              </li>
            ) : (
              matches.map((device) => (
                <li key={device.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    data-category={device.category}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      locate(device.id);
                    }}
                  >
                    <span className="ws-toolbar-result-name">{device.name}</span>
                    <span className="ws-toolbar-result-cat">
                      {device.category.replace(/_/g, " ")}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>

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

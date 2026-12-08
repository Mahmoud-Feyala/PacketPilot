"use client";

import { useEffect, useState } from "react";

export type RuntimeConfig = {
  product: { name: string; tagline: string };
  model: {
    providerID: string;
    modelID: string;
    name: string;
    source: "opencode-config" | "environment";
    available: boolean;
  } | null;
};

/**
 * Reads the runtime configuration from `/api/config` so the UI never hardcodes
 * a model name. Until it resolves (or if it fails) the label says so.
 */
export function useRuntimeConfig(): {
  config: RuntimeConfig | null;
  modelLabel: string;
  modelTitle: string;
} {
  const [config, setConfig] = useState<RuntimeConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/config")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data?.model !== undefined) {
          setConfig({ product: data.product, model: data.model });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const model = config?.model;
  const modelLabel = !model
    ? "Model unavailable"
    : model.available
      ? model.name
      : "Model unavailable";
  const modelTitle = !model
    ? "Reading the configured model from OpenCode"
    : model.available
      ? `${model.providerID} / ${model.modelID}`
      : "OpenCode is offline; the configured model could not be read";

  return { config, modelLabel, modelTitle };
}

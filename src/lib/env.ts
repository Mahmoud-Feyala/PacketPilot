import path from "node:path";

export const PORT = Number(process.env.PACKETPILOT_PORT ?? 3737);
export const RUN_TIMEOUT_MS = Number(
  process.env.PACKETPILOT_RUN_TIMEOUT_MS ?? 900_000,
);
export const DATA_DIR = path.join(process.cwd(), "data");
export const LABS_DIR = path.join(DATA_DIR, "labs");
export const ARTIFACTS_DIR = path.join(DATA_DIR, "artifacts");
export const DEMO_DIR = path.join(DATA_DIR, "demo");

export const AGENT_ID = "network-architect";
export const MODEL_ID = "deepseek-v4.1-flash-free";
export const MODEL_PROVIDER_ID = "opencode";
export const OPENCODE_VERSION_PREFIX = "2.";

/** The model every new lab session starts on, unless it hits a usage limit. */
export const PRIMARY_MODEL = { providerID: MODEL_PROVIDER_ID, modelID: MODEL_ID };

function nonNegativeInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

/**
 * Pinned fallback models, tried in order when the current model reports a
 * usage limit. Comma-separated `provider/modelID` entries (a bare modelID
 * belongs to `opencode`). Empty means: rely on auto-discovery below.
 */
export const FALLBACK_MODELS_RAW = process.env.PACKETPILOT_FALLBACK_MODELS ?? "";
/** Auto-discover further free models from OpenCode after the pinned ones. */
export const FALLBACK_AUTO =
  process.env.PACKETPILOT_FALLBACK_AUTO !== "0";
/** Hard cap on model switches per prompt, so a limit loop cannot spin. */
export const MAX_MODEL_FALLBACKS = nonNegativeInt(
  process.env.PACKETPILOT_MAX_MODEL_FALLBACKS,
  3,
);

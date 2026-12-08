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

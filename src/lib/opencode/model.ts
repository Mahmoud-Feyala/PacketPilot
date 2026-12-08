import { AGENT_ID, MODEL_ID, MODEL_PROVIDER_ID } from "../env";
import { getService } from "./client";

export type ResolvedModel = {
  providerID: string;
  modelID: string;
  /** Display name reported by OpenCode, or the model id when it is unknown. */
  name: string;
  /** Where the choice came from, so the UI can say "not available" honestly. */
  source: "opencode-config" | "environment";
  /** True when the OpenCode service answered; false when we fell back to env. */
  available: boolean;
};

type ModelRef = { providerID: string; modelID: string };

function parseModelValue(
  value: unknown,
): ModelRef | null {
  if (typeof value === "string" && value.trim()) {
    const [first, ...rest] = value.trim().split("/");
    if (rest.length > 0) return { providerID: first, modelID: rest.join("/") };
    return { providerID: MODEL_PROVIDER_ID, modelID: value.trim() };
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const providerID = record.providerID;
    const modelID = record.model ?? record.modelID;
    if (typeof providerID === "string" && typeof modelID === "string") {
      return { providerID, modelID };
    }
  }
  return null;
}

function envModel(): ResolvedModel {
  return {
    providerID: MODEL_PROVIDER_ID,
    modelID: MODEL_ID,
    name: MODEL_ID,
    source: "environment",
    available: false,
  };
}

/**
 * Resolve the model the workspace actually uses, from OpenCode at runtime.
 *
 * Falls back to the environment constant only to identify the *choice*; the
 * display name still comes from OpenCode when it is reachable. When it is not,
 * the caller must show "not available" rather than pretending the model is live.
 */
export async function resolveModel(): Promise<ResolvedModel> {
  let client: Awaited<ReturnType<typeof getService>>["client"];
  try {
    ({ client } = await getService());
  } catch {
    return envModel();
  }

  let chosen = envModel();
  chosen.available = true;
  chosen.source = "environment";

  try {
    const entries = await client.config.get({});
    const documents = entries.filter(
      (entry): entry is Extract<(typeof entries)[number], { type: "document" }> =>
        entry.type === "document",
    );
    const agentModel = documents
      .map((entry) => entry.info.agents?.[AGENT_ID]?.model)
      .map(parseModelValue)
      .find(Boolean);
    const globalModel = documents
      .map((entry) => parseModelValue(entry.info.model))
      .find(Boolean);
    const ref = agentModel ?? globalModel;
    if (ref) {
      chosen = {
        providerID: ref.providerID,
        modelID: ref.modelID,
        name: ref.modelID,
        source: "opencode-config",
        available: true,
      };
    }
  } catch {
    // Config API unavailable: keep the environment choice, still "available"
    // because the service itself answered earlier.
  }

  try {
    const list = await client.model.list({});
    const match = list.data.find(
      (model) =>
        model.modelID === chosen.modelID && model.providerID === chosen.providerID,
    );
    if (match?.name) chosen.name = match.name;
  } catch {
    // Display name is cosmetic; the id is still honest.
  }

  return chosen;
}

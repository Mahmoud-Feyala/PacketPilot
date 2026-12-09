import {
  FALLBACK_AUTO,
  FALLBACK_MODELS_RAW,
  MAX_MODEL_FALLBACKS,
  MODEL_PROVIDER_ID,
  PRIMARY_MODEL,
} from "../env";
import { createLabSession, getService, switchSessionModel } from "./client";

export type ModelRef = { providerID: string; modelID: string };

export function modelKey(model: ModelRef): string {
  return `${model.providerID}/${model.modelID}`;
}

export function formatModel(model: ModelRef): string {
  return modelKey(model);
}

export function sameModel(a: ModelRef, b: ModelRef): boolean {
  return modelKey(a) === modelKey(b);
}

/** Collect human-readable error text from strings, Errors, and nested API errors. */
function collectErrorText(input: unknown, depth: number, out: string[]): void {
  if (depth > 4 || out.length > 40) return;
  if (typeof input === "string") {
    out.push(input);
    return;
  }
  if (input instanceof Error) {
    out.push(input.name, input.message);
    return;
  }
  if (!input || typeof input !== "object") return;
  const record = input as Record<string, unknown>;
  for (const key of ["message", "name", "code", "error", "detail", "data", "cause"]) {
    if (key in record) collectErrorText(record[key], depth + 1, out);
  }
}

export function errorText(input: unknown): string {
  const parts: string[] = [];
  collectErrorText(input, 0, parts);
  return parts.join(" ");
}

const USAGE_LIMIT_PATTERNS: RegExp[] = [
  /free usage limit/i,
  /usage limit (reached|exceeded)/i,
  /connect a provider or subscribe/i,
  /subscribe to opencode go/i,
  /quota (exceeded|exhausted)/i,
  /insufficient (credits?|balance|funds)/i,
  // The model itself is gone (retired/deprecated server-side, or removed
  // from the catalog): switching to the next candidate is the only fix.
  // e.g. "Model tinsel-alpha-free has been deprecated. Use
  // muse-ember-1.1-free instead."
  /\bmodel\b[^.\n]*\bdeprecated\b/i,
  /\bhas been deprecated\b[^.\n]*\binstead\b/i,
  /\bmodel\b[^.\n]*\b(no longer available|no longer supported|retired)\b/i,
  /\bmodel not found\b/i,
  // The catalog still lists the model as active, but the upstream provider
  // cannot serve it right now (e.g. "Upstream request failed: Model is
  // unavailable.") — another candidate is the only way forward.
  /\bmodel\b[^.\n]*\bunavailable\b/i,
  /upstream request failed/i,
];

/**
 * True when an error means "this model cannot be used right now, try another
 * one" — a usage limit, or a model that was deprecated/removed server-side
 * after the catalog listed it — as opposed to a transient or tool failure
 * that a model switch would not fix. Accepts thrown errors, API error
 * objects, and plain message text.
 */
export function isUsageLimitError(input: unknown): boolean {
  if (input === null || input === undefined) return false;
  const text = errorText(input);
  return USAGE_LIMIT_PATTERNS.some((pattern) => pattern.test(text));
}

/** True when any message carries a usage-limit error (OpenCode `error` field). */
export function messageUsageLimit(
  messages: Array<{ error?: string }>,
): boolean {
  return messages.some(
    (message) => message.error && isUsageLimitError(message.error),
  );
}

/** Parse `provider/modelID`, or a bare modelID on the default provider. */
export function parseModelRef(value: string): ModelRef | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const slash = trimmed.indexOf("/");
  if (slash === -1) return { providerID: MODEL_PROVIDER_ID, modelID: trimmed };
  const providerID = trimmed.slice(0, slash).trim();
  const modelID = trimmed.slice(slash + 1).trim();
  if (!providerID || !modelID) return null;
  return { providerID, modelID };
}

/** Parse the pinned fallback list, de-duplicated, order preserved. */
export function parseFallbackModels(
  raw: string = FALLBACK_MODELS_RAW,
): ModelRef[] {
  const seen = new Set<string>();
  const models: ModelRef[] = [];
  for (const entry of raw.split(",")) {
    const ref = parseModelRef(entry);
    if (!ref) continue;
    const key = modelKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    models.push(ref);
  }
  return models;
}

/** A catalog entry is free when it has no cost tiers or every tier is $0. */
export function isFreeCost(cost: unknown): boolean {
  if (!Array.isArray(cost) || cost.length === 0) return true;
  return cost.every((tier) => {
    if (!tier || typeof tier !== "object") return false;
    const record = tier as { input?: unknown; output?: unknown };
    return Number(record.input ?? 0) === 0 && Number(record.output ?? 0) === 0;
  });
}

type CatalogEntry = {
  providerID?: unknown;
  modelID?: unknown;
  status?: unknown;
  enabled?: unknown;
  cost?: unknown;
  capabilities?: { tools?: unknown } | null;
};

const OPENCODE_PROVIDER = "opencode";
const OPENROUTER_PROVIDER = "openrouter";

/**
 * Priority tier for an auto-discovered fallback model:
 *   1. DeepSeek models served free by the `opencode` provider
 *   2. Any other free model on the `opencode` provider
 *   3. Free models on any other provider, except OpenRouter
 *   4. Free models on OpenRouter (only listed when that provider is
 *      connected in OpenCode — PacketPilot never calls it directly)
 *   5. OpenRouter's Free Models Router (`openrouter/free`), the last
 *      resort: OpenRouter picks a free model per request, filtered by the
 *      capabilities the request needs (e.g. tool calling)
 */
export function fallbackTier(model: ModelRef): 1 | 2 | 3 | 4 | 5 {
  const provider = model.providerID.toLowerCase();
  const modelID = model.modelID.toLowerCase();
  if (provider === OPENCODE_PROVIDER) {
    return modelID.includes("deepseek") ? 1 : 2;
  }
  if (provider === OPENROUTER_PROVIDER) {
    return modelID === "free" ? 5 : 4;
  }
  return 3;
}

/** The OpenRouter Free Models Router pseudo-model, as an OpenCode ref. */
export const OPENROUTER_FREE_ROUTER: ModelRef = {
  providerID: OPENROUTER_PROVIDER,
  modelID: "free",
};

/**
 * OpenRouter lists some paid models without cost tiers, so "no cost data"
 * must not count as free there: require explicit $0 tiers, a `:free` id,
 * or the Free Models Router (`free`) itself.
 */
function isOpenRouterFree(modelID: string, cost: unknown): boolean {
  if (modelID.toLowerCase() === "free" || /:free$/i.test(modelID)) return true;
  return Array.isArray(cost) && cost.length > 0 && isFreeCost(cost);
}

/**
 * Other usable models from the OpenCode catalog: enabled, active, free, and
 * tool-capable (the network agent cannot work without tools), ordered by
 * priority tier (see `fallbackTier`), catalog order within a tier.
 * `current` and every pinned fallback are excluded.
 */
export function pickAutoFallbacks(
  catalog: unknown[],
  current: ModelRef,
  configured: ModelRef[],
): ModelRef[] {
  const excluded = new Set<string>([
    modelKey(current),
    ...configured.map(modelKey),
  ]);
  const seen = new Set<string>();
  const eligible: ModelRef[] = [];
  let sawOpenRouter = false;

  for (const raw of catalog) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as CatalogEntry;
    if (typeof entry.providerID !== "string" || typeof entry.modelID !== "string") {
      continue;
    }
    if (entry.providerID.toLowerCase() === OPENROUTER_PROVIDER) {
      sawOpenRouter = true;
    }
    if (entry.enabled === false) continue;
    if (entry.status !== undefined && entry.status !== "active") continue;
    if (entry.capabilities && entry.capabilities.tools === false) continue;
    if (!isFreeCost(entry.cost)) continue;
    if (
      entry.providerID.toLowerCase() === OPENROUTER_PROVIDER &&
      !isOpenRouterFree(entry.modelID, entry.cost)
    ) {
      continue;
    }
    const ref: ModelRef = { providerID: entry.providerID, modelID: entry.modelID };
    const key = modelKey(ref);
    if (excluded.has(key) || seen.has(key)) continue;
    seen.add(key);
    eligible.push(ref);
  }

  // Last resort: when the OpenRouter provider is present in the catalog at
  // all, also offer its Free Models Router (`openrouter/free`) — OpenRouter
  // picks a free model per request. It sorts into tier 5, after every
  // explicit free model. Skipped when already listed, current, or pinned.
  const routerKey = modelKey(OPENROUTER_FREE_ROUTER);
  if (sawOpenRouter && !excluded.has(routerKey) && !seen.has(routerKey)) {
    seen.add(routerKey);
    eligible.push(OPENROUTER_FREE_ROUTER);
  }

  // Stable sort: priority tiers first, catalog order preserved within a tier.
  eligible.sort((a, b) => fallbackTier(a) - fallbackTier(b));
  return eligible;
}

/**
 * The ordered models to try after `current` hits a usage limit: pinned
 * fallbacks first (an explicit override), then auto-discovered free models
 * in priority-tier order (OpenCode DeepSeek → other OpenCode free → other
 * providers free → OpenRouter free → OpenRouter Free Models Router).
 * Capped at `MAX_MODEL_FALLBACKS`;
 * empty when fallback is disabled.
 */
export async function buildFallbackChain(
  current: ModelRef,
): Promise<ModelRef[]> {
  if (MAX_MODEL_FALLBACKS === 0) return [];
  const configured = parseFallbackModels().filter(
    (model) => !sameModel(model, current),
  );
  if (configured.length >= MAX_MODEL_FALLBACKS) {
    return configured.slice(0, MAX_MODEL_FALLBACKS);
  }

  const chain = [...configured];
  if (FALLBACK_AUTO) {
    try {
      const { client } = await getService();
      const list = await client.model.list({});
      const data = (list as { data?: unknown }).data;
      chain.push(
        ...pickAutoFallbacks(Array.isArray(data) ? data : [], current, configured),
      );
    } catch {
      // OpenCode unreachable: the pinned fallbacks, if any, still apply.
    }
  }
  return capFallbackChain(chain, MAX_MODEL_FALLBACKS);
}

/**
 * Cap a chain at `max` switches. The OpenRouter Free Models Router is the
 * last resort: when a long higher-priority tier would fill the cap before
 * reaching it, the final slot is reserved for the router so it stays
 * reachable in a single prompt. (With `max` 1 the caller asked for exactly
 * one switch, so the first candidate keeps priority.)
 */
export function capFallbackChain(chain: ModelRef[], max: number): ModelRef[] {
  if (max <= 0) return [];
  if (chain.length <= max) return [...chain];
  const routerIndex = chain.findIndex((model) => sameModel(model, OPENROUTER_FREE_ROUTER));
  if (max >= 2 && routerIndex >= max) {
    return [...chain.slice(0, max - 1), OPENROUTER_FREE_ROUTER];
  }
  return chain.slice(0, max);
}

export type ChainLoader = (current: ModelRef) => Promise<ModelRef[]>;

/**
 * Walks the fallback chain for one session/prompt. `next()` loads the chain
 * once, then yields each untried candidate and makes it current.
 */
export class ModelFallbackRouter {
  private chainPromise: Promise<ModelRef[]> | null = null;
  private chain: ModelRef[] = [];
  private index = 0;
  readonly tried: ModelRef[] = [];
  private currentModel: ModelRef;

  constructor(
    current: ModelRef = PRIMARY_MODEL,
    private loadChain: ChainLoader = buildFallbackChain,
  ) {
    this.currentModel = current;
  }

  get current(): ModelRef {
    return this.currentModel;
  }

  get attempts(): number {
    return this.tried.length;
  }

  async next(): Promise<ModelRef | null> {
    if (!this.chainPromise) {
      this.chainPromise = this.loadChain(this.currentModel).then(
        (chain) => {
          this.chain = chain;
          return chain;
        },
        () => {
          this.chain = [];
          return this.chain;
        },
      );
    }
    await this.chainPromise;
    const candidate = this.chain[this.index];
    if (!candidate) return null;
    this.index += 1;
    this.tried.push(candidate);
    this.currentModel = candidate;
    return candidate;
  }
}

/**
 * Switch a live session to the next fallback model. Returns the model pair
 * that was switched from/to, or null when the chain is exhausted. A failed
 * switch API call moves on to the following candidate.
 */
export async function switchToNextModel(
  sessionID: string,
  router: ModelFallbackRouter,
): Promise<{ from: ModelRef; to: ModelRef } | null> {
  const from = router.current;
  for (;;) {
    const to = await router.next();
    if (!to) return null;
    try {
      await switchSessionModel(sessionID, {
        providerID: to.providerID,
        id: to.modelID,
      });
      return { from, to };
    } catch {
      // That candidate could not be selected; try the next one.
    }
  }
}

/**
 * Create a session on the router's current model, falling back to the next
 * model when creation itself reports a usage limit.
 */
export async function createSessionTryingModels(
  input: { title: string; directory: string; agent?: string },
  router: ModelFallbackRouter,
): Promise<{ id: string; agent?: string; model: ModelRef }> {
  for (;;) {
    const model = router.current;
    try {
      const session = await createLabSession({
        ...input,
        model: { providerID: model.providerID, id: model.modelID },
      });
      return { id: session.id, agent: session.agent, model };
    } catch (error) {
      if (!isUsageLimitError(error)) throw error;
      const nextModel = await router.next();
      if (!nextModel) throw error;
    }
  }
}

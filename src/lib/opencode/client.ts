import { OpenCode } from "@opencode/client";
import { Service } from "@opencode/client/service";
import { AGENT_ID, OPENCODE_VERSION_PREFIX } from "../env";

export type OpenCodeClient = ReturnType<typeof OpenCode.make>;

export type RawEvent = {
  id?: string;
  created?: number;
  type: string;
  data?: Record<string, unknown>;
};

export type ServiceState = {
  url: string;
  version: string;
  client: OpenCodeClient;
};

let cached: { state: ServiceState; at: number } | null = null;

export async function getService(force = false): Promise<ServiceState> {
  if (!force && cached && Date.now() - cached.at < 5_000) return cached.state;

  const endpoint = await Service.discover({
    version: (version) => version.startsWith(OPENCODE_VERSION_PREFIX),
  });
  if (!endpoint) {
    throw new Error(
      "OpenCode is not running. Start the OpenCode app, then retry.",
    );
  }

  const client = OpenCode.make({
    baseUrl: endpoint.url,
    headers: Service.headers(endpoint) ?? {},
  });
  const info = await client.server.info({
    signal: AbortSignal.timeout(5_000),
  });
  const state: ServiceState = {
    url: endpoint.url,
    version: String(info.version ?? "unknown"),
    client,
  };
  cached = { state, at: Date.now() };
  return state;
}

export function clearServiceCache(): void {
  cached = null;
}

export async function createLabSession(input: {
  title: string;
  directory: string;
  agent?: string;
}): Promise<{ id: string; agent?: string }> {
  const { client } = await getService();
  const session = await client.session.create({
    title: input.title,
    agent: input.agent ?? AGENT_ID,
    location: { directory: input.directory },
  });
  return { id: session.id, agent: session.agent };
}

export async function sendPrompt(
  sessionID: string,
  text: string,
): Promise<void> {
  const { client } = await getService();
  await client.session.prompt({ sessionID, text });
}

export async function interruptSession(sessionID: string): Promise<void> {
  const { client } = await getService();
  await client.session.interrupt({ sessionID });
}

export async function listMessages(sessionID: string): Promise<
  Array<{
    id: string;
    type: string;
    parts: Array<Record<string, unknown>>;
  }>
> {
  const { client } = await getService();
  const response = await client.message.list({ sessionID });
  const data = (response as { data?: unknown }).data ?? response;
  const items = Array.isArray(data)
    ? data
    : ((data as { items?: unknown[] }).items ?? []);
  return items as Array<{
    id: string;
    type: string;
    parts: Array<Record<string, unknown>>;
  }>;
}

export function subscribeEvents(): AsyncIterable<RawEvent> {
  return {
    async *[Symbol.asyncIterator]() {
      const { client } = await getService();
      for await (const event of client.event.subscribe()) {
        yield event as unknown as RawEvent;
      }
    },
  };
}

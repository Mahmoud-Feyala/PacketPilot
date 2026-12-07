// Spike-only MCP client over Streamable HTTP.
// Usage:
//   node mcp-http.mjs                              -> tools/list
//   node mcp-http.mjs pt_bridge_status             -> tools/call
//   node mcp-http.mjs pt_plan_topology '{"routers":1}'
const url = process.env.MCP_URL || "http://127.0.0.1:39400/mcp";

let nextId = 1;
let sessionId = null;

const baseHeaders = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

function parseSse(text, id) {
  const dataLines = text
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  const messages = [];
  for (const line of dataLines) {
    try {
      messages.push(JSON.parse(line));
    } catch {
      // ignore non-JSON keepalives
    }
  }
  if (id === undefined) return messages.at(-1) ?? null;
  return messages.find((message) => message.id === id) ?? messages.at(-1) ?? null;
}

async function post(body) {
  const headers = { ...baseHeaders };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const newSession = response.headers.get("mcp-session-id");
  if (newSession) sessionId = newSession;

  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 800)}`);
  }
  if (!text.trim()) return null;
  if (contentType.includes("text/event-stream")) {
    return parseSse(text, body.id);
  }
  try {
    return JSON.parse(text);
  } catch {
    return parseSse(text, body.id);
  }
}

const init = await post({
  jsonrpc: "2.0",
  id: nextId++,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "packetpilot-spike", version: "0.1.0" },
  },
});
if (init?.error) throw new Error(JSON.stringify(init.error));

await post({ jsonrpc: "2.0", method: "notifications/initialized" });

const toolName = process.argv[2];
if (!toolName) {
  const list = await post({
    jsonrpc: "2.0",
    id: nextId++,
    method: "tools/list",
    params: {},
  });
  if (list?.error) throw new Error(JSON.stringify(list.error));
  console.log(JSON.stringify(list, null, 2));
} else {
  const rawArg = process.argv[3];
  const argSource = rawArg?.startsWith("@")
    ? await import("node:fs").then((fs) =>
        fs.readFileSync(rawArg.slice(1), "utf8").replace(/^\uFEFF/, ""),
      )
    : rawArg;
  const args = argSource ? JSON.parse(argSource) : {};
  const started = Date.now();
  const result = await post({
    jsonrpc: "2.0",
    id: nextId++,
    method: "tools/call",
    params: { name: toolName, arguments: args },
  });
  if (result?.error) throw new Error(JSON.stringify(result.error));
  console.log(
    JSON.stringify(
      { elapsed_ms: Date.now() - started, result },
      null,
      2,
    ),
  );
}

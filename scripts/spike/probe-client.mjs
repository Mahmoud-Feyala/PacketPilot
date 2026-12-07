// Probe the @opencode/client integration and capture raw event payloads.
// Usage: node scripts/spike/probe-client.mjs "prompt text"
import fs from "node:fs";
import { OpenCode } from "@opencode/client";
import { Service } from "@opencode/client/service";

const prompt = process.argv[2] ?? "Call packet-tracer_pt_bridge_status only and stop.";

const endpoint = await Service.ensure({ version: (v) => v.startsWith("2.") });
const client = OpenCode.make({
  baseUrl: endpoint.url,
  headers: Service.headers(endpoint) ?? {},
});

const info = await client.server.info();
console.log("service", JSON.stringify(info));

const session = await client.session.create({
  title: "PacketPilot client probe",
  agent: "network-architect",
  location: { directory: process.cwd() },
});
console.log("session", session.id, "agent", session.agent, "model", JSON.stringify(session.model));

const out = fs.createWriteStream("docs/evidence/client-events.jsonl", { flags: "w" });
const seen = new Map();
const t0 = Date.now();

const done = new Promise((resolve) => {
  const timer = setTimeout(() => resolve("timeout"), 180_000);
  (async () => {
    for await (const event of client.event.subscribe()) {
      if (event.type === "server.connected") continue;
      const sid = event.data?.sessionID;
      if (sid && sid !== session.id) continue;
      out.write(JSON.stringify(event) + "\n");
      seen.set(event.type, (seen.get(event.type) ?? 0) + 1);
      if (
        event.type === "session.execution.succeeded" ||
        event.type === "session.execution.failed" ||
        event.type === "session.execution.interrupted" ||
        event.type === "session.idle"
      ) {
        clearTimeout(timer);
        resolve(event.type);
        return;
      }
    }
  })().catch((error) => {
    clearTimeout(timer);
    resolve("error: " + error.message);
  });
});

await client.session.prompt({ sessionID: session.id, text: prompt });
const end = await done;
out.end();
console.log("ended:", end, "elapsed_ms:", Date.now() - t0);
console.log("events:", JSON.stringify(Object.fromEntries(seen), null, 1));

const messages = await client.message.list({ sessionID: session.id });
fs.writeFileSync("docs/evidence/client-messages.json", JSON.stringify(messages, null, 1));
console.log("messages:", Array.isArray(messages) ? messages.length : Object.keys(messages));


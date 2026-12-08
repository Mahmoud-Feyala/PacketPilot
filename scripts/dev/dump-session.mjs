// Dump a session's messages/parts so extraction code can be matched to reality.
// Usage: node scripts/dev/dump-session.mjs <sessionID>
import fs from "node:fs";
import { OpenCode } from "@opencode/client";
import { Service } from "@opencode/client/service";

const sessionID = process.argv[2];
if (!sessionID) throw new Error("sessionID required");

const endpoint = await Service.discover({
  version: (version) => version.startsWith("2."),
});
if (!endpoint) throw new Error("OpenCode service not found");

const client = OpenCode.make({
  baseUrl: endpoint.url,
  headers: Service.headers(endpoint) ?? {},
});

const response = await client.message.list({ sessionID });
fs.writeFileSync(
  "docs/evidence/session-dump.json",
  JSON.stringify(response, null, 2),
);

const data = response?.data ?? response;
const items = Array.isArray(data) ? data : (data?.items ?? []);
console.log("messages", items.length);
for (const message of items) {
  console.log("--", message.type, message.role, message.id);
  for (const part of message.parts ?? []) {
    const state = part.state ?? {};
    console.log(
      "  ",
      part.type,
      part.name ?? "",
      "status=",
      state.status,
      "keys=",
      Object.keys(part).join(","),
      "stateKeys=",
      Object.keys(state).join(","),
    );
  }
}

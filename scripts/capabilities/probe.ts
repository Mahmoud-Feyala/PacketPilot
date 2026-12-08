/**
 * Capability probe — run this on the Windows machine with Packet Tracer open.
 *
 *   npm run probe            # shows what would run (dry preview)
 *   npm run probe -- --yes   # runs the probe session and prints results
 *   npm run probe -- --yes --apply   # also writes capabilities.json
 *
 * Safety rules enforced in the prompt:
 *   - scratch devices only, named PROBE-*, deleted afterwards
 *   - one tool call at a time
 *   - no changes to existing devices or labs
 *   - a capability is only promoted to "verified" when the session contains a
 *     successful tool result for the exact tool, never on the agent's word.
 */
import fs from "node:fs";
import path from "node:path";
import { createLabSession, listMessages, sendPrompt } from "../../src/lib/opencode/client";
import { collectTools } from "../../src/lib/agent/extract";

type Status = "verified" | "unsupported" | "blocked_by_allowlist" | "unknown";
type Capability = {
  id: string;
  label: string;
  status: Status;
  tools?: string[];
  evidence?: string;
  reason?: string;
  probe?: { tool: string; instruction: string };
};

const CAPABILITIES = path.join(process.cwd(), "capabilities.json");
const args = new Set(process.argv.slice(2));
const CONFIRMED = args.has("--yes");
const APPLY = args.has("--apply");
const TIMEOUT_MS = Number(process.env.PROBE_TIMEOUT_MS ?? 600_000);

function load(): { updatedAt: string; sources: string[]; capabilities: Capability[] } {
  return JSON.parse(fs.readFileSync(CAPABILITIES, "utf8"));
}

function buildPrompt(targets: Capability[]): string {
  const tasks = targets
    .map(
      (capability, index) =>
        `${index + 1}. ${capability.label} [id: ${capability.id}]\n   ${capability.probe?.instruction}`,
    )
    .join("\n");
  return `CAPABILITY PROBE. You are testing which tools actually work. Do not design a lab and do not touch the user's existing devices.

Rules:
- Call packet-tracer_pt_bridge_status first. If it does not report CONNECTED, reply PROBE_ABORT and stop.
- Use only a scratch area. Name every test device with the prefix PROBE- and delete it with packet-tracer_pt_delete_device when the task is done.
- Never invent a model, module, port or argument. If you need a model or module name, read it with packet-tracer_pt_list_devices or packet-tracer_pt_list_modules first.
- Call one tool at a time. Do not skip a task. If a tool is denied or errors, record the exact message and continue with the next task.
- Passing "dry_run" does not count as proof unless the tool has no dry_run argument.

Tasks:
${tasks}

When finished, write one line per task in this exact form:
PROBE <id> <completed|denied|error> <one sentence with the tool result>

Do not claim success without a tool result.`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSession(prompt: string): Promise<Array<Record<string, unknown>>> {
  const session = await createLabSession({
    title: `capability probe ${new Date().toISOString().slice(0, 16)}`,
    directory: process.cwd(),
  });
  console.log(`probe session: ${session.id}`);
  await sendPrompt(session.id, prompt);

  const started = Date.now();
  let lastSignature = "";
  let stable = 0;
  let messages: Array<Record<string, unknown>> = [];

  while (Date.now() - started < TIMEOUT_MS) {
    await wait(3_000);
    messages = (await listMessages(session.id)) as Array<Record<string, unknown>>;
    const signature = JSON.stringify(
      messages.map((message) => ({
        id: message.id,
        parts: (message.parts as unknown[] | undefined)?.length ?? 0,
      })),
    );
    const assistantText = messages.some(
      (message) =>
        message.type === "assistant" &&
        (message.parts as Array<Record<string, unknown>> | undefined)?.some(
          (part) => part.type === "text" && typeof part.text === "string" && part.text.trim(),
        ),
    );
    if (assistantText && signature === lastSignature) {
      stable += 1;
      if (stable >= 3) break;
    } else {
      stable = 0;
    }
    lastSignature = signature;
  }

  return messages;
}

async function main(): Promise<void> {
  const file = load();
  const targets = file.capabilities.filter(
    (capability) => capability.probe && capability.status !== "verified",
  );

  if (targets.length === 0) {
    console.log("Nothing to probe: every capability with a probe is already verified.");
    return;
  }

  console.log(`Capabilities to probe (${targets.length}):`);
  for (const capability of targets) {
    console.log(`  - ${capability.id}: ${capability.probe?.tool}`);
  }

  if (!CONFIRMED) {
    console.log(
      "\nDry preview only. Open Packet Tracer with a scratch lab, then run:\n  npm run probe -- --yes\n" +
        "Add --apply to write the results into capabilities.json.",
    );
    return;
  }

  const messages = await runSession(buildPrompt(targets));
  const tools = collectTools(messages as never);
  const results: Array<{ capability: Capability; status: string; note: string }> = [];

  for (const capability of targets) {
    const toolName = capability.probe!.tool.replace(/^packet-tracer_/, "");
    const record = [...tools].reverse().find((tool) => tool.name.endsWith(toolName));
    if (!record) {
      results.push({
        capability,
        status: capability.status,
        note: `no tool result for ${toolName}; left unchanged`,
      });
      continue;
    }
    const text = record.text.replace(/\s+/g, " ").trim().slice(0, 240);
    if (["completed", "success", "ok"].includes(record.status.toLowerCase())) {
      capability.status = "verified";
      capability.evidence = `${toolName} returned a successful result during the probe: ${text || "(no text)"}`;
      delete capability.reason;
      results.push({ capability, status: "verified", note: text });
      continue;
    }
    if (/denied|permission|not allowed|forbidden/i.test(text)) {
      capability.status = "blocked_by_allowlist";
      capability.reason = `${toolName} is denied by the current permission configuration: ${text}`;
      results.push({ capability, status: "blocked_by_allowlist", note: text });
      continue;
    }
    capability.status = "unsupported";
    capability.reason = `${toolName} was called and failed: ${text || record.status}`;
    results.push({ capability, status: "unsupported", note: text });
  }

  console.log("\nProbe results:");
  for (const result of results) {
    console.log(`  ${result.capability.id}: ${result.status} — ${result.note}`);
  }

  if (APPLY) {
    file.updatedAt = new Date().toISOString();
    file.sources = [
      ...new Set([...file.sources, "npm run probe on Windows with Packet Tracer open"]),
    ];
    fs.writeFileSync(CAPABILITIES, `${JSON.stringify(file, null, 2)}\n`);
    console.log(`\ncapabilities.json updated. Run node scripts/capabilities/build.mjs to refresh docs/capabilities.md.`);
  } else {
    console.log("\nNot written. Re-run with --apply to save these results.");
  }
}

main().catch((error) => {
  console.error(`probe failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});

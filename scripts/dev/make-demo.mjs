// Builds the recorded demo fixture from the verified Phase 0 run.
// Reads the spike JSONL, extracts the deployed plan and real tool output,
// then writes data/demo/{lab.json,plan.json,artifacts/demo-topology.png}.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const raw = fs.readFileSync("docs/evidence/spike-one-prompt.jsonl", "utf8");
const lines = raw.split(/\r?\n/).filter(Boolean);

function balanced(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

let plan = null;
const calls = [];
for (const line of lines) {
  let event;
  try {
    event = JSON.parse(line.replace(/^\uFEFF/, ""));
  } catch {
    continue;
  }
  if (event.type !== "tool_use") continue;
  const code = String(event.part?.state?.input?.code ?? "");
  const meta = event.part?.state?.metadata?.metadata?.toolCalls ?? [];
  const names = meta.map((call) => call.tool.split(".").pop());
  calls.push({ names, code, output: String(event.part?.state?.output ?? "") });
  // Prefer the rich plan (model/category/CIDR interfaces) that the agent
  // validated and deployed; earlier plan_topology calls use a simpler shape.
  if (code.includes("const plan") && code.includes('"category"')) {
    const start = code.indexOf("const plan");
    const brace = code.indexOf("{", start);
    const json = brace === -1 ? null : balanced(code, brace);
    if (json) plan = new Function(`return (${json});`)();
  }
}

if (!plan) throw new Error("plan not found in spike log");

const find = (tool) =>
  calls.find((call) => call.names.includes(tool) && call.output.includes("result"));
const bridge = calls.find((call) => call.names.includes("pt_bridge_status"));
const validation = calls.filter((call) => call.names.includes("pt_validate_plan")).at(-1);
const deploy = calls.find((call) => call.names.includes("pt_live_deploy"));
const verify = calls.filter((call) => call.names.includes("pt_verify_connectivity")).at(-1);
const health = calls.find((call) => call.names.includes("pt_health_check"));

const textOf = (call) => {
  if (!call) return "";
  try {
    const parsed = JSON.parse(call.output);
    return String(parsed.result ?? call.output);
  } catch {
    return call.output;
  }
};

const now = Date.now();
const lab = {
  id: "lab_d00d0001",
  title: "Recorded demo — one router, one switch, two PCs",
  prompt:
    "Build a small lab with one router, one switch and two PCs, then verify that the first PC can reach the second.",
  mode: "deploy",
  status: "deployed",
  demo: true,
  createdAt: now,
  updatedAt: now,
  plan,
  checks: {
    bridge: { ok: true, text: textOf(bridge), at: now },
    validation: {
      ok: true,
      text: textOf(validation),
      at: now,
    },
    deploy: { ok: true, text: textOf(deploy), at: now },
    connectivity: { ok: true, text: textOf(verify), at: now },
    health: { ok: true, text: textOf(health), at: now },
  },
  artifacts: [],
  notes: [],
  summary:
    "Lab deployed and verified. Connectivity from PC1 to 192.168.1.11 succeeded with 0% loss, and the health check reported a healthy topology.",
  cancelRequested: false,
};

const seq = [
  ["run.start", null],
  ["tool.start", "packet-tracer_pt_bridge_status"],
  ["tool.ok", "packet-tracer_pt_bridge_status", textOf(bridge)],
  ["tool.start", "packet-tracer_pt_list_devices"],
  ["tool.ok", "packet-tracer_pt_list_devices", "Real device catalog returned."],
  ["tool.start", "packet-tracer_pt_plan_topology"],
  ["tool.ok", "packet-tracer_pt_plan_topology", "Plan JSON returned (2 PCs)."],
  ["tool.start", "packet-tracer_pt_validate_plan"],
  ["tool.ok", "packet-tracer_pt_validate_plan", textOf(validation)],
  ["tool.start", "packet-tracer_pt_live_deploy"],
  ["tool.ok", "packet-tracer_pt_live_deploy", textOf(deploy)],
  ["tool.start", "packet-tracer_pt_verify_connectivity"],
  ["tool.ok", "packet-tracer_pt_verify_connectivity", textOf(verify)],
  ["tool.start", "packet-tracer_pt_health_check"],
  ["tool.ok", "packet-tracer_pt_health_check", textOf(health)],
  ["tool.start", "packet-tracer_pt_screenshot"],
  ["tool.ok", "packet-tracer_pt_screenshot", "demo-topology.png"],
  ["run.ok", null],
];

const events = seq.map(([type, tool, text], index) => ({
  seq: index + 1,
  at: now - (seq.length - index) * 4000,
  type,
  ...(tool ? { tool } : {}),
  ...(text ? { text } : {}),
}));

const demoDir = path.join(root, "data", "demo");
fs.mkdirSync(path.join(demoDir, "artifacts"), { recursive: true });
fs.writeFileSync(path.join(demoDir, "plan.json"), JSON.stringify(plan, null, 2));
fs.writeFileSync(path.join(demoDir, "events.jsonl"), events.map((e) => JSON.stringify(e)).join("\n") + "\n");

const shot = "data/artifacts/labs_spike/spike_artifact.png";
const labWithArtifact = { ...lab };
if (fs.existsSync(shot)) {
  fs.copyFileSync(shot, path.join(demoDir, "artifacts", "demo-topology.png"));
  labWithArtifact.artifacts = [
    {
      name: "demo-topology.png",
      file: "demo-topology.png",
      bytes: fs.statSync(path.join(demoDir, "artifacts", "demo-topology.png")).size,
      at: now,
    },
  ];
}
fs.writeFileSync(path.join(demoDir, "lab.json"), JSON.stringify(labWithArtifact, null, 2));
console.log("demo fixture written:", demoDir, "devices", plan.devices.length);

import fs from "node:fs";

const raw = fs.readFileSync("docs/evidence/spike-one-prompt.jsonl", "utf8");
let index = 0;
for (const line of raw.split(/\r?\n/).filter(Boolean)) {
  let ev;
  try {
    ev = JSON.parse(line.replace(/^\uFEFF/, ""));
  } catch {
    continue;
  }
  if (ev.type !== "tool_use") continue;
  index += 1;
  const code = String(ev.part?.state?.input?.code ?? "");
  const names = (ev.part?.state?.metadata?.metadata?.toolCalls ?? []).map((c) =>
    c.tool.split(".").pop(),
  );
  console.log(
    index,
    names.join(","),
    "len",
    code.length,
    "hasCategory",
    code.includes('"category"'),
    "hasPlanLiteral",
    code.includes("const plan"),
  );
}

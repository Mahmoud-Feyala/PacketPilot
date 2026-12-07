import fs from "node:fs";

const buffer = fs.readFileSync("docs/_tools-raw.json");
const raw =
  buffer[0] === 0xff && buffer[1] === 0xfe
    ? buffer.toString("utf16le")
    : buffer.toString("utf8");
const clean = raw.replace(/^\uFEFF/, "").replace(/\0/g, "");
const parsed = JSON.parse(clean);
const tools = parsed.result?.tools ?? [];
const rows = tools.map((t) => ({
  name: t.name,
  description: (t.description || "").split("\n")[0].slice(0, 140),
  args: Object.keys(t.inputSchema?.properties ?? {}),
  required: t.inputSchema?.required ?? [],
}));
fs.writeFileSync("docs/_tools-summary.json", JSON.stringify(rows, null, 1));
console.log("count=" + rows.length);
for (const r of rows) {
  console.log(`${r.name} | req=[${r.required.join(",")}] | args=[${r.args.join(",")}]`);
}

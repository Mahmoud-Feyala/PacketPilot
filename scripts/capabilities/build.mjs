/**
 * Generates capabilities.json and docs/capabilities.md.
 *
 * The tool names come from the recorded MCP catalog (docs/evidence/tools-list.txt
 * / tools-summary.json), so a typo fails the build instead of shipping a claim
 * about a tool that does not exist. The statuses are curated from what the
 * recorded run actually proved, plus the current opencode.json allowlist.
 *
 *   node scripts/capabilities/build.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs", "evidence");
const OUT_JSON = path.join(ROOT, "capabilities.json");
const OUT_MD = path.join(ROOT, "docs", "capabilities.md");

const summary = JSON.parse(fs.readFileSync(path.join(EVIDENCE, "tools-summary.json"), "utf8"));
const catalog = new Set(
  (Array.isArray(summary) ? summary : Object.values(summary))
    .map((tool) => tool?.name)
    .filter(Boolean),
);

// Sections whose tools are allowed today. Read from opencode.json so the file
// always describes the configuration that is actually in force.
const opencode = fs.readFileSync(path.join(ROOT, "opencode.json"), "utf8");
const allowed = new Set(
  [...opencode.matchAll(/"packet-tracer_(pt_[a-z_]+)"/g)]
    .filter((match) => opencode.slice(match.index, match.index + 260).includes('"allow"'))
    .map((match) => match[1]),
);

const RAN = "lab_a549afc0 (recorded run)";
const ALLOWLIST = "opencode.json";

/** @typedef {"verified" | "unsupported" | "blocked_by_allowlist" | "unknown"} Status */

const capabilities = [
  {
    id: "plan-topology",
    label: "Plan a topology",
    group: "Planning",
    status: "verified",
    tools: ["pt_plan_topology"],
    evidence: `Generated the 11-device plan used in ${RAN}; pt_plan_topology accepts routers, pcs_per_lan, laptops_per_lan, switches_per_router, servers, access_points, has_wan, dhcp, routing, router_model, switch_model, template, floating_routes, ospf_process_id, eigrp_as, vlans, dual_stack, ipv6_base, wireless_laptops.`,
  },
  {
    id: "validate-plan",
    label: "Validate a plan",
    group: "Planning",
    status: "verified",
    tools: ["pt_validate_plan"],
    evidence: `${RAN} recorded a passing validation (check "validation" ok) before deploy.`,
  },
  {
    id: "deploy-topology",
    label: "Deploy devices and links",
    group: "Deployment",
    status: "verified",
    tools: ["pt_live_deploy", "pt_add_link"],
    evidence: `${RAN} reported 11 of 11 devices and 10 of 10 links verified by the deploy tool.`,
  },
  {
    id: "connectivity-ping",
    label: "Ping between hosts",
    group: "Verification",
    status: "verified",
    tools: ["pt_verify_connectivity"],
    evidence: `${RAN} ran PC1 -> 192.168.0.4 with 4/4 replies and 0% loss.`,
  },
  {
    id: "health-check",
    label: "Check lab health",
    group: "Verification",
    status: "verified",
    tools: ["pt_health_check"],
    evidence: `${RAN} recorded a passing health check after deploy.`,
  },
  {
    id: "cli-reads",
    label: "Read device configuration (show commands)",
    group: "Verification",
    status: "verified",
    tools: ["pt_cli"],
    evidence: `${RAN} read running configs back from R1, SW1 and SW2 with pt_cli using only "enable" and "show running-config".`,
  },
  {
    id: "cli-config",
    label: "Change device configuration through the CLI",
    group: "Configuration",
    status: "unknown",
    tools: ["pt_cli"],
    evidence: `pt_cli is allowlisted, but ${RAN} only sent "enable" and "show running-config". No configure terminal, vlan or interface command has been attempted, so this is not verified.`,
    probe: {
      tool: "pt_cli",
      instruction:
        'On a scratch lab only, run pt_cli on one switch with commands ["enable", "configure terminal", "vlan 99", "name PROBE", "end", "show vlan brief"]. Report whether the device accepted the commands.',
    },
  },
  {
    id: "screenshot",
    label: "Capture a topology screenshot",
    group: "Evidence",
    status: "verified",
    tools: ["pt_screenshot"],
    evidence: `${RAN} saved a topology PNG (19,457 bytes) that the report and workspace display.`,
  },
  {
    id: "save-project",
    label: "Save a .pkt project file",
    group: "Evidence",
    status: "verified",
    tools: ["pt_save_project"],
    evidence: `${RAN} wrote a .pkt file and its size was reported. Note: the requested directory did not exist, so the bridge saved to data/artifacts/ instead; Packet Tracer did not confirm the requested path.`,
  },
  {
    id: "printer",
    label: "Add a network printer",
    group: "Devices",
    status: "blocked_by_allowlist",
    tools: ["pt_add_device"],
    reason: `pt_add_device is not allowed in ${ALLOWLIST}; the planner has no printer argument either, so a printer cannot be requested or created.`,
    probe: {
      tool: "pt_add_device",
      instruction:
        "Find a printer model with pt_list_devices (do not guess a model name), then call pt_add_device with a scratch name such as PROBE-PRN1 on a scratch lab, and delete it afterwards with pt_delete_device.",
    },
  },
  {
    id: "wireless-clients",
    label: "Add wireless laptops and an access point",
    group: "Devices",
    status: "blocked_by_allowlist",
    tools: ["pt_add_module", "pt_wireless_ap"],
    reason: `pt_add_module (wireless NIC) and pt_wireless_ap are not allowed in ${ALLOWLIST}; ${RAN} cabled both laptops and AP1 had no clients.`,
    probe: {
      tool: "pt_add_module",
      instruction:
        "On a scratch lab, list real modules with pt_list_modules, install a wireless module on one laptop with pt_add_module using that exact module name, then configure the access point with pt_wireless_ap and remove the module with pt_remove_module.",
    },
  },
  {
    id: "vlan-trunk",
    label: "VLANs, 802.1Q trunks and inter-VLAN routing",
    group: "Switching",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_vlan"],
    reason: `pt_apply_vlan is not allowed in ${ALLOWLIST}; ${RAN} has no VLANs and one flat /24. The CLI path is recorded separately as "cli-config" and is not verified.`,
    probe: {
      tool: "pt_apply_vlan",
      instruction:
        "On a scratch lab, create two VLANs and a trunk with pt_apply_vlan (dry_run first), then read them back with pt_read_vlans.",
    },
  },
  {
    id: "server-dhcp",
    label: "DHCP service on a server",
    group: "Services",
    status: "blocked_by_allowlist",
    tools: ["pt_server_dhcp"],
    reason: `pt_server_dhcp is not allowed in ${ALLOWLIST}; ${RAN} used a router DHCP pool only and never configured the server.`,
    probe: {
      tool: "pt_server_dhcp",
      instruction:
        "On a scratch lab, configure one DHCP pool on a server with pt_server_dhcp and read the leases with pt_read_dhcp_leases.",
    },
  },
  {
    id: "server-dns",
    label: "DNS service on a server",
    group: "Services",
    status: "blocked_by_allowlist",
    tools: ["pt_server_dns"],
    reason: `pt_server_dns is not allowed in ${ALLOWLIST}; no DNS record was configured or read back in ${RAN}.`,
    probe: {
      tool: "pt_server_dns",
      instruction:
        "On a scratch lab, add one DNS record with pt_server_dns and verify it with pt_cli on a host (nslookup or a web request).",
    },
  },
  {
    id: "server-http",
    label: "HTTP service on a server",
    group: "Services",
    status: "blocked_by_allowlist",
    tools: ["pt_server_http"],
    reason: `pt_server_http is not allowed in ${ALLOWLIST}; no web page was served or fetched in ${RAN}.`,
    probe: {
      tool: "pt_server_http",
      instruction:
        "On a scratch lab, enable HTTP with pt_server_http and fetch the page from a host with pt_web_browser.",
    },
  },
  {
    id: "acl",
    label: "Access control lists",
    group: "Security",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_acl"],
    reason: `pt_apply_acl is not allowed in ${ALLOWLIST}; the read tool pt_read_acl exists but no ACL was configured or read in ${RAN}.`,
  },
  {
    id: "nat",
    label: "NAT / PAT",
    group: "Routing",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_nat"],
    reason: `pt_apply_nat is not allowed in ${ALLOWLIST}; pt_read_nat is denied as well, so NAT cannot be configured or read back.`,
  },
  {
    id: "stp",
    label: "STP / RSTP",
    group: "Switching",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_stp"],
    reason: `pt_apply_stp is not allowed in ${ALLOWLIST}; ${RAN} did not touch spanning tree.`,
  },
  {
    id: "etherchannel",
    label: "EtherChannel",
    group: "Switching",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_etherchannel"],
    reason: `pt_apply_etherchannel is not allowed in ${ALLOWLIST}; no EtherChannel was configured in ${RAN}.`,
  },
  {
    id: "port-security",
    label: "Port security",
    group: "Security",
    status: "blocked_by_allowlist",
    tools: ["pt_apply_port_security"],
    reason: `pt_apply_port_security is not allowed in ${ALLOWLIST}; no port security was configured in ${RAN}.`,
  },
  {
    id: "dhcp-snooping",
    label: "DHCP snooping",
    group: "Security",
    status: "unsupported",
    tools: [],
    reason: `The recorded MCP catalog has no DHCP-snooping tool, and ${RAN} never configured it.`,
  },
  {
    id: "wireless-security",
    label: "WPA2 / wireless security settings",
    group: "Security",
    status: "unknown",
    tools: ["pt_wireless_ap"],
    reason:
      "pt_wireless_ap accepts device, ssid, broadcast, mac_filter, allow_listed, mac_list, reset_associations and dry_run only. No WPA2 parameter is documented in the recorded schema, and it is not allowlisted, so this is unverified.",
  },
  {
    id: "routing-dynamic",
    label: "OSPF / EIGRP / RIP configuration",
    group: "Routing",
    status: "unknown",
    tools: ["pt_plan_topology"],
    evidence: `pt_plan_topology accepts routing, ospf_process_id and eigrp_as, but ${RAN} used one router and no dynamic routing was configured or observed.`,
  },
  {
    id: "static-routing",
    label: "Static routes",
    group: "Routing",
    status: "unknown",
    tools: ["pt_plan_topology"],
    evidence: `The planner accepts routing "static", but ${RAN} had a single router, so no static route was needed or verified.`,
  },
  {
    id: "ipv6",
    label: "IPv6 / dual stack",
    group: "Addressing",
    status: "unknown",
    tools: ["pt_plan_topology"],
    evidence: `The planner accepts dual_stack and ipv6_base, but no IPv6 address was deployed or read back in ${RAN}.`,
  },
];

const STATUSES = new Set(["verified", "unsupported", "blocked_by_allowlist", "unknown"]);
const problems = [];

for (const capability of capabilities) {
  if (!STATUSES.has(capability.status)) {
    problems.push(`${capability.id}: invalid status "${capability.status}"`);
  }
  for (const tool of capability.tools ?? []) {
    if (!catalog.has(tool)) problems.push(`${capability.id}: unknown tool "${tool}"`);
    if (capability.status === "verified" && !allowed.has(tool)) {
      problems.push(`${capability.id}: claims verified but ${tool} is not allowlisted`);
    }
  }
  if (capability.status === "blocked_by_allowlist") {
    const blocked = (capability.tools ?? []).some((tool) => !allowed.has(tool));
    if (!blocked) {
      problems.push(`${capability.id}: blocked_by_allowlist but every tool is allowed`);
    }
    if (!capability.reason) problems.push(`${capability.id}: missing reason`);
  }
}

const ids = new Set();
for (const capability of capabilities) {
  if (ids.has(capability.id)) problems.push(`duplicate capability id "${capability.id}"`);
  ids.add(capability.id);
}

if (problems.length > 0) {
  console.error("capabilities.json NOT written:");
  for (const problem of problems) console.error(" -", problem);
  process.exit(1);
}

// Keep the timestamp stable when nothing changed, so running the tests does not
// dirty the working tree.
const previous = fs.existsSync(OUT_JSON)
  ? JSON.parse(fs.readFileSync(OUT_JSON, "utf8"))
  : null;
const unchanged =
  previous && JSON.stringify(previous.capabilities) === JSON.stringify(capabilities);

const output = {
  updatedAt: unchanged ? previous.updatedAt : new Date().toISOString(),
  sources: [
    "docs/evidence/tools-summary.json (real MCP schemas)",
    "docs/evidence/tools-list.txt (real MCP catalog)",
    "opencode.json (allowlist in force)",
    "data/labs/lab_a549afc0 (recorded run)",
  ],
  capabilities,
};

fs.writeFileSync(OUT_JSON, `${JSON.stringify(output, null, 2)}\n`);

const byStatus = (status) => capabilities.filter((capability) => capability.status === status);
const lines = [
  "# Capability matrix",
  "",
  "Generated by `node scripts/capabilities/build.mjs` (also run by `npm test`).",
  "Every tool name is checked against `docs/evidence/tools-summary.json`, and every",
  "`verified` entry is checked against the allowlist in `opencode.json`.",
  "",
  `Updated: ${output.updatedAt}`,
  "",
  "## Verified",
  "",
  "| Capability | Tools | Evidence |",
  "| --- | --- | --- |",
  ...byStatus("verified").map(
    (capability) => `| ${capability.label} | ${(capability.tools ?? []).map((tool) => `\`${tool}\``).join(", ") || "—"} | ${capability.evidence} |`,
  ),
  "",
  "## Blocked by the allowlist",
  "",
  "These tools exist in the MCP server and are denied by `opencode.json`. They are",
  "not missing features; the agent is not permitted to call them.",
  "",
  "| Capability | Denied tool(s) | Reason |",
  "| --- | --- | --- |",
  ...byStatus("blocked_by_allowlist").map(
    (capability) => `| ${capability.label} | ${(capability.tools ?? []).map((tool) => `\`${tool}\``).join(", ")} | ${capability.reason} |`,
  ),
  "",
  "## Unsupported",
  "",
  "| Capability | Reason |",
  "| --- | --- |",
  ...byStatus("unsupported").map(
    (capability) => `| ${capability.label} | ${capability.reason} |`,
  ),
  "",
  "## Unknown (not proven either way)",
  "",
  "| Capability | Tools | Why it is not verified |",
  "| --- | --- | --- |",
  ...byStatus("unknown").map(
    (capability) =>
      `| ${capability.label} | ${(capability.tools ?? []).map((tool) => `\`${tool}\``).join(", ") || "—"} | ${capability.evidence ?? capability.reason} |`,
  ),
  "",
  "## Turning blocked into verified",
  "",
  "Run `npm run probe` on the Windows machine with Packet Tracer open and a",
  "scratch lab loaded. The probe drives the same OpenCode agent, asks it to make",
  "the real tool calls listed in `capabilities.json`, and only promotes a",
  "capability when the session contains a successful tool result for that tool.",
  "A denial keeps the entry `blocked_by_allowlist`; a tool error makes it",
  "`unsupported` with the returned message as evidence.",
  "",
];

fs.writeFileSync(OUT_MD, lines.join("\n"));
console.log(
  `capabilities.json: ${capabilities.length} entries (${byStatus("verified").length} verified, ${byStatus("blocked_by_allowlist").length} blocked, ${byStatus("unsupported").length} unsupported, ${byStatus("unknown").length} unknown)`,
);

# 00 — Discovery (Phase 0 spike)

Date: 2026-12-07
Machine: Windows (local only), Node v24.21.0, npm 11.19.0, git 2.55.0
Packet Tracer: Cisco Packet Tracer 9.0.0 (`C:\Program Files\Cisco Packet Tracer 9.0.0`)
OpenCode: v2.3.2 desktop build, background service at `http://127.0.0.1:28894`
MCP server: `packet-tracer-mcp` v0.12.0, binary `C:\Users\kage404\.local\bin\packet-tracer-mcp.exe`

All commands below were run from `D:\Tech\JavaScript\PacketPilot`.
Raw evidence is in `docs/evidence/` (tool catalog, OpenAPI, JSONL run logs).

---

## 1. MCP registration (verified)

`opencode mcp add packet-tracer -- <path>\packet-tracer-mcp.exe --stdio` wrote a project config. V2 shape confirmed (server names under `mcp.servers`, not directly under `mcp`):

```json
{
  "mcp": {
    "servers": {
      "packet-tracer": {
        "type": "local",
        "command": ["C:\\Users\\kage404\\.local\\bin\\packet-tracer-mcp.exe", "--stdio"]
      }
    }
  }
}
```

`opencode mcp list` in the project:

```text
✓ packet-tracer  connected
```

The server exposes **111 tools** (full catalog: `docs/evidence/tools-list.txt`, schemas: `docs/evidence/tools-summary.json`, raw: `docs/evidence/tools-raw.json`).

Tool families: discovery, planning, deployment, topology query, verification reads (routes/VLAN/DHCP/STP/ARP/CDP/ACL/NAT), security/ACL/NAT/VLAN/STP/QoS/voice config, servers (DHCP/DNS/HTTP/email), activities, UI automation, CLI passthrough, screenshots.

### Transport chain (verified)

```text
OpenCode -> MCP (stdio) -> HTTP bridge :54321 (or file bridge) -> PT extension "MCP Control Center" -> PT Script Engine
```

`pt_bridge_status` returned:

```text
CONNECTED over both channels:
  • HTTP (window open) — http://127.0.0.1:54321
  • file-bridge (Script Engine, keeps working if you close the window)
```

---

## 2. Permissions (verified against installed 2.3.2, not assumed)

V2 uses an ordered `permissions` array; the **last matching rule wins**; MCP tools are matched by normalized `<server>_<tool>` (`packet-tracer_pt_health_check`). Wildcards are supported.

Test: allow only 3 tools, deny the rest, then ask the model to call a denied tool.

Result (`docs/evidence/spike-permissions.jsonl`):

- `packet-tracer_pt_health_check` executed normally.
- `packet-tracer_pt_send_raw` was **not in the tool list**: the model reported “not available in my current tool set”.
- Run took 10.8 s.

This proves the allowlist is enforced by exposure, not just by prompt text.

### `codemode` (verified)

`codemode` defaults to **true**: MCP tools are called indirectly through the `execute` tool, e.g. `tools["packet-tracer"].pt_bridge_status()`. With `codemode: false`, tools are exposed directly as `packet-tracer_pt_bridge_status`, which is required for a per-tool allowlist and for clean tool names in the UI.

Decision: `codemode: false`.

---

## 3. Skills (verified)

`pt-mcp install-skill --help` exists:

```text
usage: pt-mcp install-skill [-h] [--dest DEST]
options:
  --dest DEST  skills folder of your agent (default: ~/.claude/skills).
```

OpenCode 2.3.2 discovers project skills at `.opencode/skills/<id>/SKILL.md` (also `.claude/skills`, `.agents/skills`). Install target for this project: `.opencode/skills`.

---

## 4. Model (verified)

Default model: `opencode/big-pickle` — **free** (`cost.input = 0`, `cost.output = 0`), 200k context, tools supported.

Other free models available on this account: `deepseek-v4.1-flash-free`, `flint-40b-free`, `hy4-flash-free`, `iceman-free`, `mimo-v2.6-flash-free`, `nemotron-3.5-*-free`, `seaglass-alpha-free`, `subq-savant-1.4-free`, `tidepool-alpha-free`, `tinsel-alpha-free`.

No paid model is required or assumed.

---

## 5. One-prompt lab test (the critical result)

Prompt: build 1×2911 router, 1×2960-24TT switch, 2 PCs; call bridge status → list devices → plan → validate → deploy → verify → health, quoting real output.

Measured: **89.5 s total**, 10 tool calls, **cost 0** (`docs/evidence/spike-one-prompt.jsonl`).

| # | Tool | Result |
|---|---|---|
| 1 | pt_bridge_status | CONNECTED (HTTP + file) |
| 2 | pt_list_devices | real model/port catalog |
| 3 | pt_plan_topology | returned a default 2-router plan (wrong args) |
| 4 | pt_plan_topology | still defaulted (wrong args) |
| 5 | pt_validate_plan | failed: plan passed under `plan`, tool needs `plan_json` |
| 6 | pt_validate_plan | `valid:true, error_count:0` |
| 7 | pt_live_deploy | `Commands sent: 11`, `Devices: 4/4 verified`, `Links: 3/3 verified` |
| 8 | pt_verify_connectivity | failed: used `source`/`target`, needs `from_device`/`to_ip` |
| 9 | pt_verify_connectivity | `PC1 → 192.168.1.11: CONNECTIVITY OK`, `4/4, 0% loss` |
| 10 | pt_health_check | `healthy:true`, no down links, no duplicate IPs |

### What failed and why it matters

1. **`pt_plan_topology` silently ignores unknown argument names.** The model passed `switches`, `hosts_per_switch`, `host_model`; the tool returned a default topology instead of an error. A weak model cannot detect this. The app must pass exact argument names and verify the returned plan matches the requested device counts.
2. **Non-obvious argument names** (`plan_json`, `from_device`, `to_ip`). The model recovered only because the tool returned a clear schema error. The agent prompt must state exact names for each step.
3. **Model self-corrected on schema errors** — good signal for retry design: let the tool error text flow back once, then retry.

The lab was deployed into the open PT workspace and verified. `pt_query_topology` reported `DEVICES:5|LINKS:3` because PT counts the internal `Power Distribution Device0` — the UI must filter it.

---

## 6. Artifacts and paths (verified)

`PT_MCP_WORKDIR` controls where the MCP writes screenshots/exports (default `~/PacketTracerMCP`). Without it, `output_dir` was remapped to `C:\Users\<user>\PacketTracerMCP\D__Tech_...\file.png`.

With `PT_MCP_WORKDIR=D:\Tech\JavaScript\PacketPilot\data\artifacts` in the MCP server environment, `pt_screenshot` wrote:

```json
{"path":"D:\\Tech\\JavaScript\\PacketPilot\\data\\artifacts\\labs_spike\\spike_artifact.png","format":"PNG","bytes":8975}
```

Decision: set `PT_MCP_WORKDIR` to the project. Paths returned by tools are absolute and inside the workspace.

`pt_export_topology` was **not verified**: the standalone HTTP MCP instance used for the spike exited mid-call (ECONNRESET). It is not needed for the MVP; topology for the canvas comes from the plan JSON.

---

## 7. OpenCode client and events (verified from the installed service's OpenAPI)

Package: `@opencode/client`. Latest is 2.4.5; **2.3.2 exists** and matches the running service → pin `2.3.2`.

Verified operation IDs:

| Operation | Method | Path |
|---|---|---|
| session.create | POST | `/api/session` |
| session.prompt | POST | `/api/session/{sessionID}/prompt` |
| session.interrupt | POST | `/api/session/{sessionID}/interrupt` |
| session.message.list | GET | `/api/session/{sessionID}/message` |
| event.subscribe | GET | `/api/event` |

`session.create` accepts `agent` and `model`, so the app can pin the restricted agent per session.
`session.prompt` accepts `text` only (plus files/skills), so agent/model are chosen at session creation.

Verified event types (`docs/evidence/openapi.json`):

- `session.text.delta` → `data.delta`
- `session.tool.called` → `data.id`, `data.input`
- `session.tool.success` / `session.tool.failed` → `data.content`, `data.metadata`, `data.error`
- `session.execution.started/succeeded/failed/interrupted`
- `session.permissions`, `session.idle`, `session.step.*`

These are the only event names the server/UI will handle.

`Service.ensure()` from `@opencode/client/service` discovers or starts the local background service and `Service.headers(endpoint)` builds auth headers. The service registration file is `C:\Users\kage404\.local\state\opencode\service.json` (read by the client automatically).

---

## 8. Capability matrix

| Desired capability | Real tool / mechanism | Status | Notes / fallback |
|---|---|---|---|
| Check PT connection | `pt_bridge_status` | VERIFIED | 8 ms, both channels |
| List real device models/ports | `pt_list_devices` | VERIFIED | 111-tool catalog, model data real |
| Device port details | `pt_get_device_details` | AVAILABLE | not exercised live |
| Generate topology | `pt_plan_topology` | VERIFIED | exact args required; ignores unknown keys |
| Validate topology | `pt_validate_plan` | VERIFIED | requires `plan_json` |
| Explain plan | `pt_explain_plan` | AVAILABLE | not exercised |
| One-shot plan+build | `pt_full_build` | AVAILABLE | not exercised; kept as fallback |
| Deploy live | `pt_live_deploy` | VERIFIED | 4/4 devices, 3/3 links |
| Read current topology | `pt_query_topology` | VERIFIED | includes `Power Distribution Device0`; filter |
| Connectivity test | `pt_verify_connectivity` | VERIFIED | `from_device`, `to_ip` |
| Health check | `pt_health_check` | VERIFIED | JSON: healthy, down_links, duplicate_ips |
| Routing table | `pt_read_routes` | AVAILABLE | not exercised live |
| VLAN table | `pt_read_vlans` | AVAILABLE | not exercised live |
| DHCP leases | `pt_read_dhcp_leases` | AVAILABLE | not exercised live |
| Device panel/config view | `pt_read_device_panel` | AVAILABLE | not exercised live |
| Screenshot | `pt_screenshot` | VERIFIED | needs `PT_MCP_WORKDIR` to stay in project |
| Save .pkt | `pt_save_project` | AVAILABLE | not exercised live |
| Simulate time | `pt_fast_forward` | AVAILABLE | not exercised live |
| Generate configs | `pt_generate_configs` | AVAILABLE | not exercised live |
| Cancel a run | `session.interrupt` | VERIFIED (API) | tool call already executing may finish first; UI shows "cancel requested" |
| Stream progress | `event.subscribe` | VERIFIED | live-only, no replay; buffer in the app |
| Export PDF | browser print | MANUAL | no server-side PDF dependency; Markdown is the source |
| Live canvas sync from PT | — | UNAVAILABLE | PT/MCP push no topology events; plan JSON is the source of truth; refresh via `pt_query_topology` on demand |
| Open arbitrary .pkt | `pt_open_project` | DENIED | deliberately not exposed to agent/UI |
| Raw Script Engine JS | `pt_send_raw` | DENIED | deliberately not exposed |
| Shell on host | `shell` | DENIED for agent | app server never shells out to PT |

---

## 9. Environment gotchas found

- PowerShell `>` redirection writes UTF-16; the spike scripts decode BOM/UTF-16 explicitly.
- PowerShell strips quotes when forwarding JSON strings to native commands; the spike helper accepts `@file.json` instead.
- `packet-tracer-mcp.exe --help` starts the HTTP server instead of printing help (the CLI subcommand is `install-skill`, not `--help`).
- OpenCode Desktop shares one background service; the app must use `Service.ensure()` and never own a second server.
- Project `opencode.json` is V2 (`mcp.servers`, `permissions`), not V1 (`mcp`, `permission`).

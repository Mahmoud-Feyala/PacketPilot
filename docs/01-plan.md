# 01 — Final plan (after Phase 0 evidence)

This plan replaces the earlier generic plan. Every integration point below was verified on this machine (see `docs/00-discovery.md` and `docs/evidence/`).

## 1. Scope for this build

Deliver a working local web workbench that:

1. Accepts a network request in plain English.
2. Runs a restricted OpenCode agent that calls only allowlisted `pt_*` tools.
3. Produces a validated `plan.json`.
4. Optionally deploys it to a live Packet Tracer and verifies it with real tool output.
5. Renders the topology, a step timeline, artifacts, and an exportable report.
6. Keeps working in **plan-only** mode when Packet Tracer or the bridge is unavailable.

Out of scope: multi-user auth, cloud hosting, database, Docker, paid models, direct PT access from the browser.

## 2. Verified architecture

```text
Browser (React, 127.0.0.1:3737)
  │  fetch + SSE
Next.js server (Node runtime)
  │  @opencode/client 2.3.2 + Service.ensure()
OpenCode 2.3.2 background service
  │  session.create({ agent: "network-architect" })
  │  session.prompt(...) / event.subscribe()
  │  MCP stdio
packet-tracer-mcp v0.12.0  (codemode: false, PT_MCP_WORKDIR=data/artifacts)
  │  HTTP :54321 / file bridge
Packet Tracer 9 + MCP Control Center extension
```

Rules enforced by this layout:

- The website never speaks to the bridge or to PT. Only OpenCode calls `pt_*`.
- The app sends no shell commands. The agent has `shell: deny`.
- `pt_open_project`, `pt_send_raw`, activity tools, and the rest of the 111 tools are denied by permission and therefore never enter the model's tool list.

## 3. Agent design (weak-model first)

File: `.opencode/agents/network-architect.md`

- `mode: primary`
- `model: opencode/big-pickle` (free, cost 0; verified)
- `steps: 14`
- Project permissions already deny everything except 21 `pt_*` tools; the agent adds `shell`, `edit`, `webfetch`, `websearch`, `subagent` = deny.

Allowlist (21):

```text
pt_bridge_status          pt_health_check
pt_list_devices           pt_read_routes
pt_get_device_details     pt_read_vlans
pt_plan_topology          pt_read_dhcp_leases
pt_validate_plan          pt_read_device_panel
pt_explain_plan           pt_screenshot
pt_generate_configs       pt_save_project
pt_full_build             pt_fast_forward
pt_live_deploy            pt_query_topology
pt_verify_connectivity    pt_cli
```

### Prompt protocol

One message per run, numbered steps, exact argument names, hard stop rules:

```text
MODE: plan-only | deploy
REQUEST: <user text>

1. pt_bridge_status. If it is not CONNECTED and MODE=deploy, stop and say DEPLOY_UNAVAILABLE.
2. pt_list_devices. Do not use any model or port that is not listed.
3. pt_plan_topology with only these keys: routers, pcs_per_lan, laptops_per_lan,
   switches_per_router, servers, access_points, has_wan, dhcp, routing, router_model,
   switch_model. (Unknown keys are silently ignored — do not use them.)
4. pt_validate_plan with the plan object under the key plan_json.
5. If validation fails, fix only the reported errors and validate again (max 2 attempts).
6. MODE=deploy only: pt_live_deploy with the same plan under plan_json.
7. MODE=deploy only: pt_verify_connectivity with from_device and to_ip, then pt_health_check.
8. pt_screenshot with filename "<lab-id>-topology" and output_dir "labs/<lab-id>".
9. Report only facts returned by tools. Never write "success" without the tool text.
```

Server-side guardrails:

- Parse the plan from tool output; validate with Zod; reject if device counts do not match the request (when numbers were given).
- If no valid plan was produced, send **one** corrective retry with the validation error; then fail with a readable message.
- Timeout per run: 15 min; then `session.interrupt`.
- Never merge agent prose into artifacts; artifacts come from tool output and files only.

## 4. App structure

```text
src/
  app/
    layout.tsx  page.tsx  globals.css
    api/
      health/route.ts
      pt/status/route.ts
      labs/route.ts
      labs/[id]/route.ts
      labs/[id]/run/route.ts
      labs/[id]/interrupt/route.ts
      labs/[id]/stream/route.ts
      labs/[id]/report/route.ts
      labs/[id]/artifacts/[...path]/route.ts
      demo/route.ts
  components/
    workspace/ (TopBar, RequestPanel, TopologyCanvas, TimelinePanel, ArtifactsPanel)
    ui/ (Button, Badge, Field, Sheet, Toast, EmptyState)
  lib/
    agent/ (prompt.ts, run.ts, events.ts, parse.ts, guard.ts)
    opencode/ (service.ts, session.ts)
    lab/ (store.ts, schema.ts, report.ts)
    plan/ (schema.ts, layout.ts, ip.ts)
    demo/ (seed.ts)
  test/ (plan.test.ts, ip.test.ts, patch.test.ts, events.test.ts)
```

### API

| Route | Purpose |
|---|---|
| `GET /api/health` | OpenCode service reachable? version + url (cached 10 s) |
| `POST /api/pt/status` | Real probe: creates a throwaway session, agent calls `pt_bridge_status` only, returns raw text (cached 20 s) |
| `GET/POST /api/labs` | list / create lab (`prompt`, `mode`, `title`) |
| `GET/PATCH /api/labs/:id` | read lab, rename |
| `POST /api/labs/:id/run` | start run (mode plan or deploy); 409 if already running |
| `POST /api/labs/:id/interrupt` | `session.interrupt` + mark cancel requested |
| `GET /api/labs/:id/stream` | SSE: replay stored events, then live |
| `POST /api/labs/:id/report` | build `report.md` from stored facts |
| `GET /api/labs/:id/artifacts/*` | serve PNG/MD with path containment check |
| `POST /api/demo` | seed a recorded lab (no PT needed, labelled “Recorded demo”) |

Every route validates input/output with Zod. All binds are `127.0.0.1`.

### Storage (no DB)

```text
data/
  labs/<labId>/
    lab.json          # id, title, prompt, mode, status, sessionID, timestamps
    plan.json         # validated plan (only if produced by tools)
    events.jsonl      # append-only UI events (max 5 MB, then rotate)
    report.md
    artifacts/*.png
  artifacts/labs/<labId>/   # PT_MCP_WORKDIR output root
  demo/<labId>/             # recorded demo fixture
```

Lab IDs: `lab_<8 hex>`. Path segments are validated against `^lab_[a-f0-9]{8}$`.

### Event mapping (verified names only)

| OpenCode event | UI event |
|---|---|
| `session.text.delta` | `text` (append to request stream) |
| `session.tool.called` | `tool.start` (name from payload; args) |
| `session.tool.success` | `tool.ok` (output excerpt) |
| `session.tool.failed` | `tool.error` (message) |
| `session.execution.started` | `run.start` |
| `session.execution.succeeded` | `run.ok` |
| `session.execution.failed` | `run.error` |
| `session.execution.interrupted` | `run.cancelled` |
| `session.permissions` | `permission.asked` (should never fire with this allowlist) |

Unknown event types are ignored, not guessed.

## 5. Plan extraction

`pt_plan_topology` returns a JSON document as tool text. The server:

1. Reads the tool success content for `pt_plan_topology` (live event, or `session.message.list` after the run).
2. Extracts the first balanced `{...}` JSON object.
3. Validates with `PlanSchema` (zod): devices, models, interfaces, links, VLANs, IPs.
4. Checks requested counts (`routers`, `pcs_per_lan`) against the plan.
5. Writes `plan.json`; computes canvas layout deterministically (x/y already in plan, else layered layout by role).

If extraction fails, the UI shows “The agent did not return a machine-readable plan” with the raw text — no invented topology.

## 6. UI

Design tokens (CSS variables, dark default + light):

```css
--bg: #0B0D10; --surface: #11151A; --border: #1B2027;
--text: #E6EAF0; --muted: #8A94A6;
--accent: #3B82F6; /* single restrained accent */
--ok: #22C55E; --warn: #F59E0B; --err: #EF4444;
```

- Inter for UI, `ui-monospace` for IPs/interfaces/configs, `font-variant-numeric: tabular-nums`.
- 1px borders, 6–8px radius, no gradients/glow/blur, no emoji, no sparkle icons.
- Layout: slim left rail (40px), top bar with two status pills (OpenCode, Packet Tracer), three resizable columns (Request 360px, Canvas flex, Timeline 380px), bottom log drawer.
- Empty canvas shows prompt templates: School, Small Office, VLAN, OSPF, Wireless.
- Topology: React Flow, dot grid, minimap, node border by device role, link labels = interface names, trunk dashed + VLAN badge, access solid.
- Timeline steps: Bridge → Plan → Validate → Deploy → Verify. Each step shows status, duration, and real output excerpt.
- Wording: “Requests”, “Generate plan”, “Deploy”, “Verify”, “Export report”. No “AI” label anywhere.
- Every panel has loading/success/error/empty states. Focus rings visible; status uses icon + text, never color alone.

## 7. Security

- Server binds 127.0.0.1 only; no CORS.
- No file access outside `data/`; artifact route resolves and checks the prefix.
- No secrets in the client bundle: service password/headers stay server-side.
- `.env` holds `PT_MCP_BIN` (example in `.env.example`); config file keeps the resolved path, documented as machine-local.
- Denied tools: `pt_send_raw`, `pt_open_project`, `pt_activity_*`, `shell`, `edit`, `webfetch`.
- The UI cannot pass an arbitrary tool name; the only agent entry point is `session.prompt` with a fixed template + user text.

## 8. Tests (Vitest)

- `PlanSchema` accepts the verified spike plan, rejects missing models/links.
- IP/subnet helper: CIDR parsing, gateway in subnet, duplicate IP detection.
- Patch application: rename/move/resize a device without touching other fields.
- Event mapping: real payload fixtures from `docs/evidence/spike-*.jsonl` → UI events.

## 9. Phases and exit criteria

| Phase | Exit criteria |
|---|---|
| 0 Spike | Done — MCP registered, one-prompt lab verified, docs written |
| 1 Foundation | App starts at 127.0.0.1:3737; OpenCode status; create lab; stream text/tool events; PT probe is real |
| 2 Topology | plan.json validated + rendered; screenshots shown; timeline shows bridge/plan/validate/deploy/verify; plan-only works with PT closed |
| 3 Integration | Labs list/history; interrupt; error states; permissions; report export |
| 4 Polish | Design pass with screenshots; demo lab; responsive checks |
| 5 Delivery | README, architecture, user guide, demo script, conventional commits |

This session targets Phase 1 + 2, with report/demo included if the canvas is stable.

## 10. Risks (from evidence)

| Risk | Mitigation |
|---|---|
| `pt_plan_topology` silently ignores bad args | exact keys in prompt; count check after parsing; one corrective retry |
| Weak model skips a step | numbered protocol, `steps: 14`, tool-call checklist parsed from events; missing step shown red in timeline |
| Tool args guessed wrong | state exact names (`plan_json`, `from_device`, `to_ip`) in the prompt; retry once on schema error |
| PT closed / bridge down | `pt_bridge_status` gate; plan-only mode; wizard instructions |
| Long deploy | SSE progress + interrupt; 15 min cap |
| Desktop app conflict | separate project dir, `PacketPilot` session titles, shared background service via `Service.ensure()` |
| Artifact path drift | `PT_MCP_WORKDIR` pinned to `data/artifacts`; returned path checked for containment |
| Screenshot count mismatch | filter `Power Distribution Device0` from topology summaries |

## 11. Start commands (final app)

```powershell
cd D:\Tech\JavaScript\PacketPilot
npm install
npm run dev
# open http://127.0.0.1:3737
```

Prerequisites: Packet Tracer open with Extensions → MCP BUILDER open (HTTP channel), or the file bridge active. Plan-only mode needs neither.

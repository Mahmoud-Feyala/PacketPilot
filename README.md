# PacketPilot

PacketPilot is a local workspace for Cisco Packet Tracer labs. You describe a
network in plain English; a restricted OpenCode agent designs the topology,
validates it, and — only if you ask for it — deploys it to Packet Tracer and
verifies connectivity.

The web app never talks to Packet Tracer directly. It talks to OpenCode, and
OpenCode calls the `packet-tracer` MCP tools. That keeps every claim in the UI
traceable to a real tool result.

## Requirements

- Windows with Packet Tracer installed and the `packet-tracer` MCP executable
  available (only needed for deploy mode).
- Node.js 20 or newer.
- The OpenCode desktop app running. PacketPilot attaches to its local service;
  it does not start a second server.

## Setup

```powershell
Set-Location "D:\Tech\JavaScript\PacketPilot"
Copy-Item .env.example .env
npm install
```

Edit `.env` if you want a different port or login. `PT_MCP_BIN` is documentation
only: the app never spawns the MCP process, OpenCode owns it.

### Local login

The app has a single-user login backed by an httpOnly session cookie.

- Development (`npm run dev`): `admin` / `netai123` when `APP_PASSWORD` is unset.
- Production (`npm run build && npm start`): `APP_PASSWORD` is **required**. If
  it is missing, the login route refuses to authenticate instead of falling
  back to a default password. Set `APP_USERNAME` (default `admin`) too if you
  want a different name.

The login page no longer prints the development credentials; they live here.


Register the MCP server and agent once, from this folder:

```powershell
opencode mcp add packet-tracer --stdio --command "<path to packet-tracer-mcp.exe>"
```

The repository already contains `opencode.json` (tool allowlist, headless MCP
working directory) and `.opencode/agents/network-architect.md` (the restricted
agent). Restart the OpenCode app after changing either file. `opencode.json`
uses this machine's absolute path to `packet-tracer-mcp.exe` and to the MCP
artifact directory; adjust both if the project moves.

## Run

```powershell
Set-Location "D:\Tech\JavaScript\PacketPilot"
npm run dev
```

Then open <http://127.0.0.1:3737>. The public landing page links to the
workspace; `/app` requires a local login. The demo credentials come from
`.env` (`APP_USERNAME` / `APP_PASSWORD`, default `admin` / `netai123`), and the
session cookie lives only in server memory, so a restart asks you to sign in
again.

Production build:

```powershell
npm run build
npm run start
```

## Pages

- `/` is the public landing page. Its topology graphic is illustrative and does
  not represent a live Packet Tracer session.
- `/about` explains the local OpenCode and Packet Tracer tool boundary.
- `/how-it-works` describes the plan, review, deployment, and save flow.
- `/features` walks through the step-by-step build, capabilities, and FAQs.
- `/login` signs you in; `/app` is the protected chat workspace and
  `/app/settings` shows the local integration status.

The public pages use locally bundled images so they remain available when the
browser is offline. The recorded demo is illustrative; it cannot be exported
as a live Packet Tracer project.

## Using it

1. Write a request, or pick a template.
2. Choose **Plan only** to design and validate without Packet Tracer, or
   **Deploy** to build the lab and verify it.
3. Press **Generate plan** / **Deploy** and watch the **Activity** panel on the
   right. It mirrors the run as it happens: bridge checks, device reads, plan and
   validation calls, deployments, connectivity tests, and any errors. Each row is
   a real tool result and expands to show what Packet Tracer returned. The
   **Everything / Problems** filter narrows the log, and **Copy log** copies it.
4. The topology preview is published as soon as a planning or validation tool
   returns, so devices and links appear while the run is still working. The
   response text streams into the conversation as the agent writes it.
5. **Export report** opens a structured handoff with the topology, IP/link
   inventories, per-device running configurations captured after deployment,
   and a successful ping screenshot when available. Plan-only runs clearly
   label generated configurations as references, not applied settings.
   **Save PDF** opens the browser print dialog;
   choose “Save as PDF”. The PDF is rendered locally from saved lab data and
   does not need another OpenCode request. The Markdown report is saved as
   `report.md` in the lab artifact folder and listed under **Files saved to
   disk**.
   In deploy mode, a real `.pkt` project is saved automatically only after
   deployment, connectivity, and health checks all succeed. The saved project
   is copied into the lab artifacts and served as a download; **Export .pkt**
   can request another save later.

Plan-only mode works with Packet Tracer closed and the MCP disconnected. The
bridge step will show as failed and the rest of the design still completes.

## Model fallback (usage limits)

If the current model reports a free/usage limit (for example "Free usage limit
reached. Connect a provider or subscribe to OpenCode Go to keep going"), the
run does not fail. PacketPilot switches the same lab session to another model
(`session.switchModel`, so the conversation history is kept), re-sends the
same prompt, and records the switch in the Activity log. The bridge probe and
the .pkt export use the same fallback. At most
`PACKETPILOT_MAX_MODEL_FALLBACKS` switches happen per prompt (default 3), and
a session keeps its fallback model for later runs of the same lab.

Fallback order:

1. `PACKETPILOT_FALLBACK_MODELS` — pin your own models, comma-separated
   `provider/modelID` (a bare modelID means the `opencode` provider), for
   example `PACKETPILOT_FALLBACK_MODELS=opencode/<model>,anthropic/<model>`.
2. Auto-discovery (`PACKETPILOT_FALLBACK_AUTO=1`, the default) — other
   enabled, active, free ($0) models that support tools, preferring the
   current provider. Set it to `0` to use only the pinned list.

Set `PACKETPILOT_MAX_MODEL_FALLBACKS=0` to turn automatic switching off. When
every fallback is exhausted the run fails with a message saying so, instead
of the raw provider error.

The **Demo** button replays a recorded run from `data/demo`, so you can show the
interface without Packet Tracer at all.

## Storage

Everything lives under `data/` and is git-ignored:

```
data/labs/<lab_id>/lab.json      lab state
data/labs/<lab_id>/events.jsonl  run events (the Activity stream)
data/labs/<lab_id>/plan.json     validated topology
data/labs/<lab_id>/artifacts/    screenshots, report.md, and saved .pkt project
data/demo/                       recorded demo fixture
```

Artifacts are copied only from inside
`data/artifacts/labs/<lab_id>/`. Anything else is rejected.

## Safety boundaries

- The server binds to `127.0.0.1`.
- The agent cannot run shell commands, edit files, browse the web, or use
  subagents. Its tool allowlist is the explicit `pt_*` list in `opencode.json`;
  `pt_send_raw` and `pt_open_project` are not exposed.
- The app never writes a success state without a matching tool result.
- Prompts and tool output stay local.

## Scripts

```powershell
npm run dev      # dev server on 127.0.0.1:3737
npm run build    # production build
npm run start    # production server
npm run lint     # ESLint (flat config, eslint.config.mjs)
npm run typecheck # TypeScript, no emit
npm run check    # lint + typecheck + unit tests in one pass
npm test         # unit tests (Vitest)
node scripts/dev/make-demo.mjs   # rebuild the demo fixture from docs/evidence
```

Do not run `npm run build` while `npm run dev` is running: both share the
`.next` folder, and the production build leaves the dev server serving
mismatched chunks until it is restarted.

## Layout

```
src/app             routes and API handlers
src/components      workspace panels and the topology canvas
src/lib/agent       prompt template, event mapping, run finalizer
src/lib/lab         schema, file store, report builder
src/lib/plan        plan schema and IP helpers
docs/               discovery notes, plan, raw evidence
```

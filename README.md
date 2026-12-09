<div align="center">

<img src="public/brand/mark.svg" alt="PacketPilot logo" width="120" height="120">

# PacketPilot

**Describe a network in plain English — review the plan, then deploy it to Cisco Packet Tracer.**

PacketPilot is a local workspace for Cisco Packet Tracer labs. You describe a
network in plain English; a restricted OpenCode agent designs the topology,
validates it, and — only if you ask for it — deploys it to Packet Tracer and
verifies connectivity.

The web app never talks to Packet Tracer directly. It talks to OpenCode, and
OpenCode calls the `packet-tracer` MCP tools. That keeps every claim in the UI
traceable to a real tool result.

![Next.js 15](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript)
![Node 20+](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?style=flat-square&logo=nodedotjs)
![Local-first](https://img.shields.io/badge/local--first-127.0.0.1-0fa3b1?style=flat-square)

</div>

> PacketPilot is not affiliated with Cisco. Cisco and Packet Tracer are
> trademarks of Cisco Systems, Inc.

![PacketPilot workspace — new lab screen (dark mode)](docs/evidence/screenshots/step-3e/new-lab-dark-1920.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Setup](#setup)
- [Local login](#local-login)
- [Run](#run)
- [Pages](#pages)
- [Using it](#using-it)
- [Model fallback (usage limits)](#model-fallback-usage-limits)
- [Storage](#storage)
- [Safety boundaries](#safety-boundaries)
- [Scripts](#scripts)
- [Layout](#layout)

## Features

| Feature | What it does |
| --- | --- |
| 💬 **Chat-first lab workspace** | Describe devices, links, services, or a fault in plain English — or start from a template (School, Small office, VLAN, OSPF, Wireless). Labs open as **Overview · Topology · Configuration · Tests · Report**. |
| 🗂️ **Plan only / Deploy modes** | Design and validate a topology with Packet Tracer closed, or deploy it live and verify connectivity — your choice, per run. Nothing reaches Packet Tracer before Deploy. |
| 📡 **Live Activity panel** | Mirrors the run as it happens: bridge checks, device reads, plan/validation calls, deployments, connectivity tests and errors. Expand any row to see what Packet Tracer returned; filter **Everything / Problems** or **Copy log**. |
| 🗺️ **Topology canvas** | Devices and links appear while the run works. Packet Tracer / Smart layout, zoom & fit, labels, traffic, mini-map and device search — with LAN zones kept disjoint. |
| ⚙️ **Configuration read-back** | Per-device running configurations captured after deployment and highlighted like IOS CLI (download per device or all). Plan-only runs label generated configs as references, not applied settings. |
| ✅ **Tests & validation** | Ping/connectivity and health-check results from real tool calls, summarised on the Overview (devices, links, pings, configs, checks). |
| 🔁 **Model fallback** | If the current model hits a free/usage limit, the run switches the same session to the next free model — OpenCode DeepSeek first, then other OpenCode free models, then OpenRouter free, and finally OpenRouter's Free Models Router (`openrouter/free`) as a last resort — re-sends the prompt and records the switch in Activity instead of failing. See [Model fallback](#model-fallback-usage-limits). |
| 📄 **Report export** | **Export report** builds a structured handoff (topology, IP/link inventories, configs, ping screenshot when available). Markdown is saved as `report.md`; **Save PDF** prints it locally. |
| 💾 **Real `.pkt` saving** | In deploy mode a `.pkt` project is saved automatically only after deployment, connectivity and health checks all succeed; re-export adopts/overwrites correctly. |
| 🎬 **Recorded demo** | The **Demo** button replays a recorded run from `data/demo` — no Packet Tracer needed to explore the interface. |
| 🔐 **Local login** | Single-user login with an httpOnly session cookie. Production refuses the default password (see below). |
| 🌗 **Dark & light, responsive** | Themed public pages and workspace, with locally bundled images so they work offline. |

## Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Topology</strong><br>
      <img src="docs/evidence/screenshots/step-3e/topology-dark-1920.png" alt="PacketPilot topology canvas with router, switches and PCs (dark mode)">
    </td>
    <td width="50%">
      <strong>Configuration</strong><br>
      <img src="docs/evidence/screenshots/step-3e/configuration-dark-1920.png" alt="PacketPilot configuration tab with per-device running configs (dark mode)">
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Report</strong><br>
      <img src="docs/evidence/screenshots/step-3e/report-dark-1920.png" alt="PacketPilot report for a saved lab (dark mode)">
    </td>
    <td width="50%">
      <strong>Tests & validation</strong><br>
      <img src="docs/evidence/screenshots/step-3e/tests-dark-1920.png" alt="PacketPilot tests and requirement coverage (dark mode)">
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Packet Tracer lab</strong><br>
      <img src="public/images/packet-tracer-lab.png" alt="Cisco Packet Tracer enterprise topology with a PC command prompt showing successful ping replies">
    </td>
    <td width="50%">
      <strong>MCP Control Center</strong><br>
      <img src="public/images/mcp-control-center.png" alt="MCP Control Center showing an agent connected to its Packet Tracer bridge and recent activity">
    </td>
  </tr>
</table>

## How it works

You bring the brief in plain English. PacketPilot turns it into a validated
plan you can inspect — and **nothing touches Packet Tracer until you choose
Deploy**.

| Step | You do this | PacketPilot does this | You walk away with |
| --- | --- | --- | --- |
| 💬 **1. Describe** | Write the goal in your own words, or pick a template (School · Small office · VLAN · OSPF · Wireless) | Turns your words into a structured topology — devices, links, addressing, services | A clear brief everyone can see |
| 🗂️ **2. Review** | Check the topology canvas, IP addressing and validation notes; ask for changes | Plans and validates the design with real tools; the preview appears as results come back | An approved plan — Packet Tracer still untouched |
| 🚀 **3. Pick a mode** | **Plan only** to keep designing, or **Deploy** to build it for real | Plan only: the design finishes even with the bridge down. Deploy: checks `pt_bridge_status` first, then builds the devices and links in Packet Tracer | A dry-run design, or a live lab under construction |
| ✅ **4. Verify & save** | Follow the Activity log, check the tests, then export | Reads configs back, runs ping/health checks, and saves the `.pkt` project only after the checks pass and Packet Tracer confirms the save | A tested lab plus its report, PDF and `.pkt` file |

> For example, *"A school network with 3 LANs, 2 PCs per LAN, one router with
> OSPF, DHCP on the router, and one web server on the first LAN"* (the School
> template) becomes a reviewed topology first — and only becomes a real Packet
> Tracer lab if you press **Deploy**.

Under the hood, every step keeps the same boundary — the browser only ever
talks to OpenCode, and OpenCode only calls the `pt_*` MCP tools:

```mermaid
flowchart LR
    subgraph You["You (browser)"]
        UI["PacketPilot web app<br/>127.0.0.1:3737"]
    end
    subgraph Local["Your machine"]
        OC["OpenCode<br/>restricted network agent"]
        MCP["packet-tracer MCP server"]
        PT["Cisco Packet Tracer"]
    end
    UI -->|"describe / review the plan"| OC
    OC -->|"pt_* tool calls only"| MCP
    MCP --> PT
    PT -->|"real tool results"| MCP
    MCP --> OC
    OC -->|"plan, configs, tests, screenshots"| UI
```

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
- Inside a lab: **Overview · Topology · Configuration · Tests · Report**.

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
`PACKETPILOT_MAX_MODEL_FALLBACKS` switches happen per prompt (default 6), and
a session keeps its fallback model for later runs of the same lab.

Fallback order:

1. `PACKETPILOT_FALLBACK_MODELS` — pin your own models, comma-separated
   `provider/modelID` (a bare modelID means the `opencode` provider), for
   example `PACKETPILOT_FALLBACK_MODELS=opencode/<model>,openrouter/<model>:free`.
   When set, these are tried first, in your order.
2. Auto-discovery (`PACKETPILOT_FALLBACK_AUTO=1`, the default) — enabled,
   active, free ($0), tool-capable models from the OpenCode catalog, in this
   priority order:
   1. DeepSeek models free on the `opencode` provider (the default starting
      model is `opencode/deepseek-v4.1-flash-free`),
   2. any other free model on the `opencode` provider,
   3. free models on other providers,
   4. free models on OpenRouter (only when the `openrouter` provider is
      connected in OpenCode — PacketPilot never calls OpenRouter directly;
      OpenRouter rows count as free only with explicit $0 pricing or a
      `:free` model id),
   5. OpenRouter's [Free Models Router](https://openrouter.ai/docs/guides/routing/routers/free-router)
      (`openrouter/free`) as the last resort — OpenRouter picks a free model
      per request (filtered by the capabilities the request needs, such as
      tool calling), so you never have to name one.
   Set it to `0` to use only the pinned list.

   If the higher tiers fill the switch cap before reaching it, the final
   slot is reserved for `openrouter/free`, so the last resort stays
   reachable within a single prompt.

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
npm run test:matrix  # deploy stress-test harness against Packet Tracer
npm run shots    # capture page screenshots (Playwright)
node scripts/dev/make-demo.mjs   # rebuild the demo fixture from docs/evidence
```

Do not run `npm run build` while `npm run dev` is running: both share the
`.next` folder, and the production build leaves the dev server serving
mismatched chunks until it is restarted.

## Layout

```
src/app             routes and API handlers (incl. /features)
src/components      workspace panels and the topology canvas
src/lib/agent       prompt template, event mapping, run finalizer, model fallback
src/lib/lab         schema, file store, report builder
src/lib/plan        plan schema and IP helpers
docs/               discovery notes, plan, raw evidence
public/brand/       logo assets (mark, lockups, glyphs)
public/images/      workspace screenshots and bundled page images
public/icons/       app icons (192 / 512 / maskable)
```

---

<div align="center">
  <img src="public/brand/mark.svg" alt="PacketPilot logo" width="40" height="40">
  <br>
  <sub>Local-first · No pretend results · Built for Packet Tracer labs</sub>
</div>

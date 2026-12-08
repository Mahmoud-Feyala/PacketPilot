# Fix plan — landing, workspace, report (PROMPT A)

Status: **plan only, nothing edited yet**. Waiting for approval.
Scope: Part 0 (foundation) → Part 3 report honesty/cleanup → Part 2 workspace → Part 1 landing.
Explicitly out of scope: planner redesign (PROMPT B). Here the planner stays as-is; the report and UI
only display what it already produces, plus honest gaps.

---

## 0. What I actually verified by reading the code and data

Environment facts that shape the plan:

| Fact | Evidence |
|---|---|
| `node_modules` was installed on Windows; only `rollup-win32-x64-*`, `@next/swc-win32-x64-msvc`, `lightningcss-win32-x64-msvc`, `@esbuild/win32-x64` are present | `ls node_modules/@rollup node_modules/@next` |
| Therefore `npx vitest run` **fails today on this machine** (`Cannot find module @rollup/rollup-linux-x64-gnu`) and `next build` will fail the same way | test run output |
| npm registry is reachable (`npm ping` → PONG), so a re-install fixes it | `npm ping` |
| No Playwright/Puppeteer installed, no `scripts/screenshots.ts` | `ls node_modules/.bin` |
| No `favicon.ico` / `icon.*` / open-graph image in `src/app` | `ls src/app` |
| `data/labs/` and `data/artifacts/` are gitignored, so `lab_a549afc0` exists only locally | `.gitignore` |
| `/login` is **real authentication** (credentials from env, `netai_session` httpOnly cookie, middleware redirects `/app/*`) | `src/app/api/auth/login/route.ts`, `src/lib/auth.ts`, `src/middleware.ts` |
| The agent is restricted by an explicit permission allowlist in `opencode.json` — 26 tools allowed, everything else denied | `opencode.json` |
| The MCP server really does expose `pt_add_device`, `pt_add_module`, `pt_wireless_ap`, `pt_install_modules_batch`, `pt_apply_vlan`, `pt_server_dhcp|dns|http`, `pt_host_ip_config` — **none of them are in the allowlist** | `docs/evidence/tools-list.txt` vs `opencode.json` |
| The last real lab (`lab_a549afc0`) is what the task description says: flat `192.168.0.0/24`, R1 has an unused `192.168.1.1/24` + unused `LAN_R1_1` pool, SW2 has only an uplink, AP1 has no clients, LT1/LT2 are cabled to SW1, no printer, no VLANs, one ping PC1→PC4, two `.pkt` files of different sizes | `data/labs/lab_a549afc0/{lab.json,plan.json,artifacts/report.md}` |

### Two root causes worth calling out up front

**A. "No printer / no Wi-Fi / departments not separated" is not only a planner weakness.**
The agent literally cannot call the tools that would do it: `pt_add_device` (printer), `pt_add_module`
(wireless NIC), `pt_wireless_ap`, `pt_apply_vlan` are denied by the allowlist in `opencode.json`.
The planner prompt also only accepts `routers, pcs_per_lan, laptops_per_lan, switches_per_router,
servers, access_points, has_wan, dhcp, routing, router_model, switch_model`
(`src/lib/agent/prompt.ts` step 3), so a printer cannot even be requested.
So the honest capability verdict for "printer" and "wireless clients" is `unsupported` *as currently
wired*, with the allowlist as the evidence and the exact tool that would fix it.
This matters for Part 0.3 and for PROMPT B Layer 0 — I will record it, not paper over it.

**B. Every visual inconsistency comes from three independent style sources with duplicated generations.**
`globals.css` (1924 lines) holds the app + a first marketing pass; `landing-polish.css` (2216 lines)
re-declares the same marketing selectors twice (a first pass around lines 39–760 and a second
"polish" pass from ~line 780 that changes the ambers to `#e9aa45 / #d7a957 / #f2bd6d`); and
`workspace-polish.css` (1050 lines) overrides `.studio-*`, `.device-node`, `.activity-*` again.
This is why the landing, the app and the report disagree on colour, spacing and type size —
not because of individual mistakes.

---

## 1. Plan to unblock the work (step 0)

1. `npm install` in the project (replaces the win32 binaries with linux ones). Risk: low; ~1–2 min;
   `package-lock.json` is committed so versions stay pinned.
2. `npm i -D playwright` + `npx playwright install chromium` for `scripts/screenshots.ts`.
   Risk: medium (~150 MB download, one-time). If it is unacceptable, the fallback is a manual
   screenshot pass and no automated before/after set.
3. Baseline: run `npm test`, `npm run build`, start `npm run dev` on 127.0.0.1:3737 and confirm the
   app boots with the current lab data. Record baseline screenshots.
4. Commit step 0 separately (`chore: install linux toolchain and screenshot harness`) so later diffs
   stay readable.

---

## Part 0 — Shared foundation

### 0.1 One product name + one tagline

**Root cause.** No single constant. `en.appName = "NetAI Studio"` is unused by the UI, while the name is
hardcoded in at least eight places: landing header and footer (`src/app/page.tsx` lines 30, 79, 152),
`MarketingShell` header/footer, workspace sidebar (`Workspace.tsx:381`), settings header, login card,
`ReportDialog` brand + footer (`ReportDialog.tsx:248, 460`), and the root layout `metadata`.
Taglines: `landing.kicker`, `landing.footerNote`, `marketing.footerNote`, `appTagline` — four variants.
"AI" wording lives in `layout.tsx` title/description, `studio.agentStudio`, `activity.connectedAgent`,
`login` copy ("AI network engineering studio", "AI network workspace"), `appTagline`.

**Change.** New `src/lib/config/product.ts` exporting `PRODUCT_NAME`, `PRODUCT_TAGLINE`,
`PRODUCT_DESCRIPTION`, `PRODUCT_MARK` (monogram) and a `pageTitle(page?)` helper. Rewire every string
above to consume it. `en.ts` keeps UI wording but loses any brand literal; "Agent Studio" → "Workspace",
"Connected to your agent" → "Connection status". Keep the word OpenCode wherever it names the real
component.
**Files:** `src/lib/config/product.ts` (new), `src/lib/i18n/en.ts`, `src/app/layout.tsx`,
`src/app/page.tsx`, `src/app/about/page.tsx`, `src/app/how-it-works/page.tsx`, `src/app/login/page.tsx`,
`src/app/app/settings/page.tsx`, `src/components/marketing/MarketingShell.tsx`,
`src/components/workspace/{Workspace,ActivityPanel,ReportDialog}.tsx`, `src/lib/lab/report.ts`.
**Risk.** Low mechanically, but touches ~12 files; the only real risk is missing a literal, so I will add
a test that scans source for the strings `NetAI`, `Studio` outside the constant and `\bAI\b` in UI copy.

### 0.2 One design-token set

**Root cause.** Three palettes: app tokens in `globals.css` (`--accent: #3b82f6`), landing hardcoded
ambers (`globals.css:94–103`, plus 7 hexes in `landing-polish.css` and a second generation with three
different ambers), and the report's own hardcoded tints (`ReportDialog.tsx:98–103`: `#c57916`,
`#287a68`, `#42658d`). `:focus-visible` is hardcoded amber `#f3a51e` (`globals.css:86`), so "amber
reserved for warnings" is currently impossible.
**Change.** Extend `:root` / `[data-theme=light]` with `--accent: #0fa3b1`, `--accent-hover`,
`--accent-soft`, `--accent-contrast` (a lighter teal for dark surfaces). Replace every amber used for
*action* with the accent tokens; keep amber strictly for `--warn`. Delete the second CSS generation in
`landing-polish.css` and fold the surviving rules into one ordered sheet; same for the duplicated
`.studio-*` / `.device-node` / `.activity-*` blocks. Report figure colours read the same tokens (CSS
custom properties inside the SVG, not JS hexes).
**Files:** `src/app/globals.css`, `src/app/landing-polish.css`, `src/app/workspace-polish.css`,
`src/components/workspace/ReportDialog.tsx`.
**Risk.** Medium: this is the largest diff and the easiest place to break print styles. Mitigated by
doing it before the other UI work, with before/after screenshots of landing, workspace, report,
dark + light.
**Decision needed:** this is a *visual identity change* on the marketing site (amber → teal). Confirm.

### 0.3 Capability matrix as the single source of truth

**Root cause.** Nothing exists. Landing protocol claims are a static list (`en.landing.protocols`),
the report asserts coverage nowhere, and the only "truth" about what worked is prose in `lab.summary`.
**Change.**
- `capabilities.json` at the repo root, generated by `scripts/capabilities/build.mjs` from
  `docs/evidence/tools-list.txt` + `tools-summary.json` (real schemas) **and** the recorded outcome of
  `lab_a549afc0`. Shape: `{ id, label, status: verified|unsupported|unknown, evidence, checkedAt,
  tool? }`.
- `src/lib/capabilities/index.ts` loads it (server) and exposes `supported()`, `unsupported()`,
  `byId()`; a `GET /api/capabilities` route for client components.
- Startup re-check: `src/lib/capabilities/verify.ts` runs only when the bridge reports connected,
  writes `checkedAt`/`status` back, and never flips a `verified` to `unsupported` without a tool result.
  It runs at most once per process and is skipped silently when OpenCode/PT is absent.
- Landing protocol/feature copy, About, FAQ, the planner's requirement notes and the report all read
  from this file. Only `verified` items may appear as supported; `unsupported`/`unknown` move to a
  labelled "Not yet supported" group.
**Seeded verdicts (honest, from the evidence in §0):** `clui-reads` verified; `vlan-config`,
  `acl`, `nat`, `stp`, `etherchannel`, `dhcp-service`, `dns-http` → `unsupported` *as wired* (tools exist,
  allowlisted = no) with that exact reason; `printer`, `wireless-clients` → `unsupported` (allowlist +
  no planner argument); `pkt-save` → `verified with fallback` (a file was written and its size was
  reported; PT did not confirm the requested directory); `screenshot` → `verified`.
**Files:** `capabilities.json`, `scripts/capabilities/build.mjs`, `docs/capabilities.md`,
`src/lib/capabilities/*`, `src/app/api/capabilities/route.ts`, plus consumers.
**Risk.** Medium — the mapping between tool presence and real capability is a judgement call, so every
  entry ships with `evidence`. **Limitation to accept:** on this Linux machine there is no Packet Tracer
  or Windows bridge, so I cannot re-probe live; the matrix is seeded from the real recorded run and the
  real tool schemas, and the runtime re-check stays inert until a bridge exists.

### 0.4 Shared helpers

**Root cause.** Each surface re-implements formatting incorrectly:
- title: `api/labs/route.ts` takes `prompt.split("\n")[0].slice(0,80)` → `**Prompt: Small Office Network Design**`.
- status: `lab.status` (6-value enum) is printed raw; there is no concept of "partially met".
- paths: absolute Windows paths reach the UI (`lab.summary` contains `D:/Tech/...`, activity detail shows `D:\Tech\...`).
- bytes: three different treatments (`toLocaleString() bytes`, `Math.round(bytes/1024) KB`).
- dates: `toLocaleDateString()` → `12/8/2026`.
- interfaces: full `GigabitEthernet0/0` everywhere.

**Change.** `src/lib/lab/format.ts` with `cleanTitle()`, `relativePath()`, `formatBytes()`,
`formatDate()` (ISO 8601, `YYYY-MM-DD HH:mm` + explicit `Z`-free local note), `shortInterface()`;
`src/lib/lab/status.ts` with `labStatus()` returning `verified | partial | failed` from requirements
coverage + checks (see 3.2). All UI and the report call these.
**Risk.** Low. `cleanTitle()` needs a one-time migration for stored labs (see 2.1).

### 0.5 Model name from config at runtime

**Root cause.** `MODEL_ID`/`MODEL_PROVIDER_ID` are constants in `src/lib/env.ts`; copy hardcodes
`"DeepSeek v4.1 Flash Free"` (landing model note, settings, workflow) and `"DeepSeek Flash Free"`
(composer button). `/api/health` returns only the OpenCode version.
**Change.** New `GET /api/config` that reads the effective model from the OpenCode service (client
`server.info`/config) with `env.ts` as fallback, plus a human label lookup. UI shows the full name with a
tooltip when truncated, only inside the app and in the FAQ answer "What model is configured?". The
landing loses the model line entirely.
**Files:** `src/app/api/config/route.ts` (new), `src/lib/opencode/client.ts`, `Workspace.tsx`,
`ActivityPanel.tsx`, `settings/page.tsx`, `en.ts`.
**Risk.** Low. If the service is down we must show "not available" rather than a stale hardcode —
  that is the honest behaviour and also what the FAQ will say.

### 0.6 UTF-8 everywhere

**Root cause.** Two literal double-encoded characters in `Workspace.tsx`: `Ã—` at line 558 (close
button) and `Â·` at line 513 (separator). Headers are already correct (`metadata`, `Content-Type`
helpers, artifact route includes `charset=utf-8`), so this is source hygiene, not a transport bug.
Also `docs/evidence/tools-list.txt` starts with a BOM (evidence file, left alone).
**Change.** Replace the toast close button with the lucide `X` icon (no text glyph) and the separator
with a real `·` or a styled element. Add `tests/encoding.test.ts` that walks `src/**` and
`data/demo/**` and fails on `Ã`, `Â`, `â€`, plus a unit test that asserts every `Response.json` helper
path keeps `charset=utf-8`.
**Risk.** Low.

---

## Part 1 — Landing / About / How it works

| # | Problem | Root cause (file:line) | Fix | Risk |
|---|---|---|---|---|
| 1.1 | Hero too big/tight | `landing-polish.css`: `clamp(46px,5vw,68px)`, `lh 1.01`, `ls -.052em`, `weight 650`, `max-width 660` → 4 lines | `clamp(32px, 4.4vw, 56px)`, `weight 600`, `ls -0.02em`, `lh 1.1`; verify 3 lines at 1280 via screenshot | low |
| 1.2 | Template clichés | `.preview-dots` markup (`page.tsx:78`); `hero-kicker` pill (`:66`); 5 `eyebrow` labels (`:115,124,132,146,150`); headings in `en.landing` | Delete dots; one eyebrow on the page at most; rewrite headings concretely | low |
| 1.3 | Hero diagram contradicts caption | `page.tsx:86–105` SVG + caption `previewRequest = "2 LANs · DHCP · OSPF"` vs one router/switch/two PCs | Replace with a real workspace screenshot captured by `scripts/screenshots.ts` from the demo lab, caption "Screenshot from a deployed lab"; if a drawing stays, it renders through `buildGraph` like the app canvas and is labelled Illustrative | medium (screenshot harness dependency) |
| 1.4 | Model line under CTA | `page.tsx:73` + `modelNote` | Remove | trivial |
| 1.5 | CTA / auth mismatch | Login+GetStarted → `/login`; others → `/app`; **`/login` is real** | Keep auth, keep **one** entry point: nav CTA "Open workspace" → `/login?next=/app`, and `/login` redirects to `/app` when a session exists; all CTAs point to the same place | low |
| 1.6 | Broken anchors / duplicated copy | FAQ nav → `#about` while the FAQ section is `id="about"` and "Contact" also → `#about`; `#resources` wrapper vs `#protocols`; home `steps` duplicates `workflow.steps` | Correct ids (`#faq`, `#how`, `#protocols`), home keeps a 4-step strip that links to `/how-it-works`, and the detail page gains the "what happens during a live run / what is verified / what is not" content | low |
| 1.7 | Protocol overclaim | static `en.landing.protocols` (OSPF…WPA2) | Render from `capabilities.json`; unsupported in a "Not yet supported" group | medium (depends on 0.3) |
| 1.8 | Wording ≠ behaviour | `en.landing.ptTitle/ptText` ("export the real .pkt", "confirms a save"), step 4 | "Save the project file" + "the file is written, its size is shown, and Packet Tracer's save confirmation is reported separately" | low |
| 1.9 | FAQ answers | `<details>` is already keyboard-accessible; content is inaccurate | Keep details/summary, rewrite answers, model answer from `/api/config`, add `#faq` | low |
| 1.10 | Illustrative placeholders | About `mcp-control-center.png` credit "illustrative view"; How-it-works `packet-tracer-lab.png` credit "lab preview" | Replace with captures from the script or remove; if kept, label clearly | medium |
| 1.11 | Footer legal line | missing | Add non-affiliation line + optional config-driven credit (empty default) | trivial |
| 1.12 | Meta / a11y | only root `metadata`; no OG, no favicon, no skip link; muted text contrast | Per-page `metadata`, OG tags, `src/app/icon.svg`, skip link, focus rings, `prefers-reduced-motion`, 360/768/1280/1920 checks | low |
| 1.13 | Spacing | `.hero min-height 650` + `76px` bottom, `.landing-section padding 96px` | One rhythm: 96 desktop / 64 mobile, hero dead space removed | low |

**Landing risk summary.** 1.3 and 1.10 depend on the screenshot harness; 1.7 depends on the capability
matrix. Everything else is copy and CSS.

---

## Part 2 — Workspace UI

| # | Problem | Root cause | Fix | Risk |
|---|---|---|---|---|
| 2.1 | Literal `**Prompt:**` titles, no status chip, no relative time | `api/labs/route.ts` derives title from the raw first line; sidebar renders `item.title` only (`Workspace.tsx:404–406`) | `cleanTitle()` at creation + inline rename (PATCH `/api/labs/:id`), sidebar row = title + status chip + relative time + menu (rename/duplicate/delete with confirm); one-time migration script over `data/labs/*/lab.json` | medium (data migration) |
| 2.2 | Toasts | one inline-styled `notice` string, bottom-centre, single slot, `Ã—` close (`Workspace.tsx:536–561`) | `src/components/workspace/Toasts.tsx`: fixed bottom-right stack above the composer, auto-dismiss, icon close, `aria-live`, severity; text "Exported lab_a549afc0.pkt" | low |
| 2.3 | Composer | `<textarea rows={2}>`, no auto-grow, prompt never cleared after send (`onRun` keeps state), model button disabled with short name | auto-grow with max-height + themed thin scrollbar, clear on successful send, full model name + tooltip, keep mode switch and send in one row, never overlapped | low |
| 2.4 | Scrollbars | themed rules exist only for `.scroll/.panel-body/.logbar-body` (`globals.css:983`); chat/activity/config/composer use none | one global thin themed rule for the used containers, no arrow buttons | low |
| 2.5 | Topology canvas | `DeviceNode` 12/10.5/10 px text; labels only for infrastructure links (`graph.ts:176`); handle side chosen by geometry, so edges can cut cards; `spreadRows` invents rows and can place siblings adjacently; legend always renders "Trunk" (`TopologyCanvas.tsx:136`) regardless of `plan.trunks`; React Flow attribution sits inside the canvas and collides with the legend (`workspace-polish.css:128`) | layered layout (dagre/elkjs) router→switch→host grouped by `vlan`/role when present; smoothstep on right handles, no link between hosts; short interface pills on hover/selection + "show all"; ≥12 px text, icon + bold name + model/IP; fit view on load/resize; zoom + fullscreen; persist positions in the lab record; legend from `plan.links` cable types only; attribution moved outside the plot | high (new dependency, layout + a11y) |
| 2.6 | Result as pasted text | no result card; `lab.summary` is rendered through `MarkdownLite`; header prints `en.labs.status[lab.status]` | structured `ResultCard` (status chip, counts, requirements X/Y, deviations, artifacts, next actions) built from `labStatus()` + coverage; free text follows as a message; header subtitle = chip + coverage | medium (depends 3.2) |
| 2.7 | Activity panel | `log` events always render `status:"ok"` (green) (`ActivityPanel.tsx:177–184`), so the `.pkt` warning is green; raw JSON is the only body; absolute paths leak; files list `slice(0,4)` (`:437`) vs header count; configs labelled "Applied running configuration" | map log events to severity (new `warn`/`info` types in `UiEvent`), one-line label + collapsed Details (mono, wrapped, copy), `relativePath()`, per-device row with two badges ("Reference config generated" / "Running config read back"), files from disk with one count shared with the report, single scroll area, sticky tabs, one export button | medium |
| 2.8 | Polish | 13 px body, 10–11 px secondary, duplicated `.studio-*` rules, no drawer under ~1100 px | spacing scale, ≥14 px body / ≥12 px secondary, AA contrast, focus rings, light theme check, activity panel collapses to a drawer, topology card Expand | medium |

---

## Part 3 — Report and planner (planner unchanged)

### 3.1 Content is pasted chat text
**Root cause.** `buildReport()` writes `lab.summary` (verbatim `lastAssistantText`) into "Executive
summary", and the title is the raw prompt line. Both also render in `ReportDialog` (`lab.summary` as the
cover paragraph, `lab.title` as `<h1>`).
**Change.** `buildReport()` composes a generated summary from data: status from `labStatus()`, device/
link/endpoint counts from the plan, coverage X/Y, plus two plain sentences; the original request goes
into a quote block through a sanitised markdown renderer; `cleanTitle()` for the title.
**Files:** `src/lib/lab/report.ts`, `ReportDialog.tsx`, new `src/lib/report/{summary,coverage,markdown}.ts`.
**Risk.** Low–medium (many strings, snapshot tests needed).

### 3.2 Over-claiming status
**Root cause.** `isDeploymentVerified()` only checks bridge/validation/deploy/connectivity/health
(`extract.ts:75–89`); requirements are never modelled, so `lab.status = "deployed"` and the chip is green
while printer, Wi-Fi and department separation are missing.
**Change.**
- `requirements` extraction (Layer 1 of PROMPT B) is **not** available yet, so I add a *read-only*
  parser in `src/lib/report/requirements.ts` that derives candidate requirements from the request text
  (device counts, named departments, wireless, printer, server services, "test with ping") and maps each
  to a plan element. It never modifies the plan.
- `labStatus()` = Verified (all requirements Met + all checks passed) / Partially met / Failed, used by
  the header chip and the report.
- Requirements coverage table with Met / Partially met / Not met + evidence or reason, where the reason
  comes from `capabilities.json` (e.g. "printer: no tool allowed to add a device").
- Generated "Deviations and limitations" section with stable numbering.
- Substitutions can only appear if the plan says `substitute_of`; nothing is assigned silently.
**Risk.** Medium: heuristics can mis-read a request. Every row shows the sentence it came from, and the
manual escape hatch is `requirementsOverride` in `lab.json`.

### 3.3 Shallow verification
**Root cause.** The prompt only asks for one ping PC1→PC2 (`prompt.ts` step 8) and the report prints
whatever `pt_verify_connectivity` returned.
**Change.** `src/lib/report/verify-matrix.ts` derives a ping plan from the plan (each host→gateway,
each host→server, one host per department→another department, one path per switch pair). Rows that were
never run are "Not run" with the reason (tool not allowed / no host with an address). Only executed
results can be "Passed". Console screenshots only when the capture exists; otherwise one line in
Diagnostics.
**Risk.** Low on the report side; the *executing* of extra pings is PROMPT B.

### 3.4 Configuration noise
**Root cause.** `extractConfigurations()` stores the raw CLI wrapper (`Final prompt: SW2# …`,
"GUI: could not show it…") as the running config, and the report labels it "Applied running
configuration".
**Change.** `src/lib/report/config-filter.ts`: strip the tool wrapper and GUI chatter, keep hostname /
non-default interfaces / VLANs / DHCP / routing / ACLs / `line` blocks, drop empty `!` runs; full text
in a collapsed block + attached file. Three separate labels: "Reference config generated", "Commands
sent", "Running config read back". Internal tool messages move to a Diagnostics appendix.
**Risk.** Low. `isRunningConfiguration()` already exists and is the right guard.

### 3.5 Tables and diagram
**Root cause.** Empty `VLAN` column always rendered; role string used as the IP slot for devices with no
address (`DeviceNode` and the report address fallback `ReportDialog.tsx:104`); interface names never
shortened; two identical alt texts (`en.report.topologyEvidence` used for both `alt` and `figcaption`
at `ReportDialog.tsx:362–363`).
**Change.** Hide all-empty columns; collapse rows with no data into one line ("SW1, SW2, AP1: Layer 2
devices, no IP"); `shortInterface()`; unique alts; section order Summary → Request → Requirements
coverage → Topology → Addressing → Connections → Configuration → Verification → Limitations → Evidence
→ Diagnostics (removes the duplicated "Design" kicker at `ReportDialog.tsx:291` and `:351`).
**Risk.** Low.

### 3.6 Inconsistent facts
**Root cause.** Three separate counters: `lab.artifacts.length` (3, includes `report.md`), the
"Supporting files" list (2, computed before `report.md` was written — 10059 vs the real 10097), and
two `.pkt` files on disk (69 023 in `data/artifacts/`, 69 035 in the lab folder) because the save fell
back to a different directory.
**Change.** `src/lib/report/facts.ts` computes every count, byte size and timestamp **once** from disk at
report time (single `collectFacts(lab)` object consumed by both the markdown builder and the React
report), ISO dates, one canonical artifact path per lab; a test fails if two sections disagree.
**Risk.** Low, high value.

### 3.7 Branding and paths
Covered by 0.1 / 0.4: product constant only, `relativePath()` in the report, no "AI" wording.

### 3.8 Save fallback bug
**Root cause.** `prompt.ts` step 12 passes `data/artifacts/labs/<labId>` but nothing creates it before
the agent runs; `pt_save_project` answered "does not exist" and the bridge fell back to
`data/artifacts/`. Only the export route mkdirs (`export/route.ts:57`).
**Change.** Create `data/artifacts/labs/<labId>` recursively at lab creation and again before a deploy
run; keep one canonical artifact path per lab; if a save lands elsewhere, import it, record the fallback
in Limitations, and delete/never create the duplicate.
**Risk.** Low. Existing labs keep their duplicate file; a one-off cleanup script removes the stray copy.

### 3.9 Layout and export
Print-friendly order as above; markdown and PDF share the same builder; `break-inside: avoid` on tables
and code blocks; toolbar buttons stay out of the print area.

---

## Tests I will add

`tests/format.test.ts` (title cleanup, short interface, bytes, ISO date, relative path),
`tests/status.test.ts` (verified/partial/failed boundaries), `tests/requirements.test.ts` (parsing the
Small Office request against the real `plan.json`), `tests/config-filter.test.ts`,
`tests/verify-matrix.test.ts`, `tests/facts.test.ts` (cross-section consistency),
`tests/capabilities.test.ts` (nothing advertised unless `verified`, protocol copy is derived),
`tests/encoding.test.ts` (no `Ã`/`Â`/`â€`), `tests/report.test.ts` (snapshot on `lab_a549afc0`),
`tests/topology.test.ts` (no edge between hosts, no overlapping nodes, legend only used types).
Existing 5 suites must keep passing.

## Commit plan (one per group)

1. `chore: install linux toolchain and screenshot harness`
2. `feat(config): single product identity and design tokens`
3. `feat(capabilities): generate capability matrix from real tool evidence`
4. `feat(lab): shared formatting and lab status helpers`
5. `feat(report): honest status, requirements coverage, deviations`
6. `refactor(report): filtered configs, ping matrix, single source of facts`
7. `feat(workspace): clean titles, toasts, composer, structured result`
8. `feat(topology): layered layout, readable labels, real legend`
9. `feat(landing): copy, anchors, CTAs, meta and a11y`
10. `docs: limitations and manual workarounds`

## Decisions I need from you

1. **Auth (1.5).** `/login` performs real credential auth, so I will *not* delete it. Confirm: keep one
   CTA "Open workspace" → `/login?next=/app`? (Alternative: keep both labels but point both at `/login`.)
   Also note the default credential `admin / netai123` is displayed on the login page in dev and used as
   the production fallback — I recommend forcing `APP_PASSWORD` in production. In scope or not?
2. **Accent (0.2).** Marketing goes amber → teal `#0fa3b1`. Confirm this is wanted, since it changes the
   product's look, not just the app.
3. **Capabilities (0.3).** I cannot probe Packet Tracer from this Linux machine. Accept the seeded
   matrix from the recorded run + real schemas, with runtime re-check that stays inert until a bridge
   exists? (The alternative is to mark everything `unknown`, which would empty the landing page.)
4. **Screenshots (0.1).** OK to install Playwright + Chromium (~150 MB)?
5. **Report regeneration.** `data/labs/` is gitignored, so the regenerated `lab_a549afc0` report will
   only exist locally. Do you want a committed copy under `docs/evidence/report-lab_a549afc0.md`?
6. **Scope of the duplicate `.pkt` (3.8).** Delete the stray `data/artifacts/lab_a549afc0.pkt`, or keep
   both and report the fallback only?

After approval I start at step 0, then Part 0, and I will stop after each group with tests, a regenerated
report and before/after screenshots.

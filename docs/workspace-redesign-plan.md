# Workspace redesign — plan

Status: **proposed, not implemented.** This document is the approval gate for
the workspace rebuild. Nothing in `src/` changes until it is approved.

Part 0 (identity, accent, capability matrix) and Part 3 (honest report) are
already on `master`:

- `836ba44` feat(config): one product identity, one accent, and an honest capability matrix
- `0a2682e` feat(report): report what the lab proves, not what the agent said
- `03f6fc3` chore: prepare an opt-in extended allowlist without activating it

The redesign consumes the helpers Part 3 introduced (`cleanTitle`, `labStatus`,
`COVERAGE_LABEL`, `assessLab`, `pingMatrix`, `filterConfiguration`,
`preferredConfigurations`, `canonicalProject`, `labStats`) and the Part 0
tokens. It does not re-derive any of that data.

---

## 0. Direction change (approved after step 2)

The approved direction is now **chat-first**, modelled on the reference
screenshots the user supplied. This supersedes the "overview as a summary page"
wireframe (§5.2), the "no chat" acceptance lines (§11) and the step-3 row in
§10.

- The lab opens as a **conversation**: the original request, each appended
  change, the agent's tool calls, its notes, and a composer pinned at the
  bottom. `OverviewTab` renders `ChatFeed` + `ChatComposer`; the old summary
  cards are gone from the transcript.
- The **Lab Context panel** (right side, 336 px) replaces the old always-open
  Activity panel. It holds Summary (stats, health, issues), Files and Views.
  It is **collapsible and closed by default**, toggled from the top bar, and
  remembers the choice in `localStorage["packetpilot-context"]`. Below 1024 px
  it becomes a drawer over the conversation.
- The **tab strip is hidden on the conversation** so the chat keeps the full
  height. Overview / Topology / Configuration / Tests / Report remain the five
  routes; the four secondary views keep the tab strip and are reachable from
  the context panel's "Views" tab.
- The **sidebar** follows the same language: brand, New chat, search, Recent
  labs, then a user chip with Settings and Sign out. Rail mode keeps only
  icons and a visible expand control.
- **Identity stays PacketPilot.** No reference product name, logo or upsell is
  copied.
- Follow-ups still append under `## Requested changes` and re-run through the
  existing `POST /run` (decision 2); the transcript reads that history instead
  of keeping a second copy.

---

## 1. What exists today

| File | Lines | Role | Fate |
|---|---|---|---|
| `src/components/workspace/Workspace.tsx` | 568 | Monolith: sidebar, chat feed, composer, context panel, dialogs | **Delete** |
| `src/components/workspace/TopBar.tsx` | 120 | Two status pills + duplicate export/report buttons | **Replace** |
| `src/components/workspace/ActivityPanel.tsx` | 380 | Always-open right panel: tiles, log, configs, files, exports | **Delete** |
| `src/components/workspace/LabsDialog.tsx` | 90 | Modal lab picker that duplicates the sidebar list | **Delete** |
| `src/components/workspace/ReportDialog.tsx` | 472 | Report preview modal | **Split**: body becomes `ReportView`, shell deleted |
| `src/components/workspace/LogDrawer.tsx` | 81 | Drawer component, imported but never rendered | **Rewrite** as `RunLogDrawer` |
| `src/components/workspace/RequestPanel.tsx` | 60 | Dead import | **Delete** |
| `src/components/workspace/TimelinePanel.tsx` | — | Dead import | **Delete** |
| `src/components/workspace/MarkdownLite.tsx` | 80 | Safe markdown renderer | **Keep** |
| `src/components/topology/TopologyCanvas.tsx` | 152 | Canvas embedded in chat, fit button, legend | **Rewrite** for full-width + inspector |
| `src/components/topology/DeviceNode.tsx` | 90 | Node card | **Keep**, add selected state |
| `src/app/app/page.tsx` | 5 | Renders `Workspace` | **Replace** with new-lab screen |
| `src/app/app/chat/[id]/page.tsx` | 5 | Renders `Workspace` | **Replace** with redirect |
| `src/app/workspace-polish.css` | ~340 | `.studio-*` layout overrides, light-mode overrides, canvas legend | **Delete**, rebuild as `src/app/workspace.css` |
| `src/app/globals.css` | ~1400 | Tokens + legacy `.panel/.btn/.report-*` | **Keep tokens**, move touched report rules into `workspace.css` |
| `src/app/landing-polish.css` | — | Marketing pages | **Untouched** |

Observed problems, to be removed rather than restyled:

1. The agent summary is rendered as a chat bubble; it contains raw paths and
   markdown (`lab.summary`, line 461 of `Workspace.tsx`).
2. The topology is a 360–560 px block inside the chat feed (`.studio-plan-preview`).
3. The composer is always mounted and pre-filled from `lab.prompt`.
4. The right panel is always open and holds four tiles, a raw event list,
   configurations, artifacts, and both export buttons.
5. Two export paths (`onPktExport`, `onExport`), two report entry points, two lab
   pickers (`LabsDialog`, sidebar recents).
6. Three files define overlapping selectors: `globals.css` (`.panel`,
   `.report-*`), `workspace-polish.css` (`.studio-*`, light overrides), plus
   inline styles in `Workspace.tsx`.

---

## 2. Routes

Real URLs so reload, back, deep links and tests all work.

```
/app                                  new lab screen (no lab selected)
/app/labs/[id]                        redirect → /app/labs/[id]/overview
/app/labs/[id]/[tab]                  tab shell; tab ∈ overview|topology|configuration|tests|report
/app/labs/[id]/[tab] (unknown tab)    redirect → overview
/app/chat/[id]                        redirect → /app/labs/[id]/overview  (old links)
/app/settings                         unchanged
```

- Auth is unchanged: `middleware.ts` already matches `/app/:path*`.
- Tab navigation uses `<Link>`; no client-only state decides the screen.
- `src/app/app/labs/[id]/page.tsx` and the unknown-tab case use
  `redirect()` from `next/navigation`, so there is no flash of wrong content.
- Tab metadata (id, label, icon, shortcut) lives in one module
  `src/lib/workspace/routes.ts`:

```ts
export const TABS = ["overview", "topology", "configuration", "tests", "report"] as const;
export type TabId = (typeof TABS)[number];
export function isTab(value: string): value is TabId
export function labHref(id: string, tab: TabId): string
export function activeTab(pathname: string): TabId | null   // tested
```

Tests cover: valid tab, unknown tab → `null` (page redirects), nested path,
trailing slash, `/app` itself, and an old `/app/chat/lab_x` path.

---

## 3. Component tree

```
src/app/app/layout.tsx  (server)  →  <AppShell>{children}</AppShell>
└── components/app-shell/AppShell.tsx            "use client"
    ├── Sidebar.tsx            New lab, search, Labs list, Settings, user
    │   └── LabListItem.tsx    cleanTitle, status dot, relative time, ⋯ menu
    ├── AppTopBar.tsx          title (editable), status chip, connection chip,
    │   ├── LabTitle.tsx       Export menu, theme toggle
    │   ├── StatusChip.tsx     labStatus() → Verified / Partially met / Failed / Draft / Running
    │   ├── ConnectionChip.tsx dot + label; popover = /api/health + /api/pt/status
    │   └── ExportMenu.tsx     one dropdown: .pkt, Report PDF, Report MD, Config package
    ├── CommandPalette.tsx     Ctrl+K: New lab, switch lab, tabs, Export, Run log
    ├── RunLogDrawer.tsx       bottom drawer, L, severity icons, Details, Problems, copy
    └── Toaster.tsx            single toast slot
```

```
src/app/app/page.tsx  →  NewLabScreen.tsx
                          textarea, template chips, Plan only / Deploy,
                          model label, Generate button, nothing else
```

```
src/app/app/labs/[id]/layout.tsx  →  <LabProvider id={id}>  (client)
└── components/lab/LabProvider.tsx
    • GET /api/labs/[id] (lab + events)
    • EventSource /api/labs/[id]/stream
    • POST /run, POST /interrupt
    • context: { lab, events, running, refresh, run, cancel, openLog }
    └── LabShell.tsx
        ├── LabTopBar.tsx      title + StatusChip + ConnectionChip + ExportMenu + theme
        ├── tab strip          underline tabs, 1–5 shortcuts, horizontal scroll < 768 px
        └── children (one tab per route)
```

```
components/lab/overview/OverviewTab.tsx
├── SummaryLine.tsx            "Partially met. 9 of 15 requirements met."
├── StatGrid.tsx               devices · links · requirements met · tests passed
├── IssueList.tsx              top 3 deviations + "View all" → tests tab
├── RunStepper.tsx             Connect → Plan → Validate → Deploy → Verify (+ Cancel)
├── CollapsedCard.tsx          ×2: Original request, Agent notes (MarkdownLite, relative paths)
├── ChangeBar.tsx              one line, expands on focus
│   └── ChangeDiff.tsx         added / removed / changed + Apply / Discard
└── ChangeHistory.tsx          compact applied-changes list
```

```
components/lab/topology/TopologyTab.tsx
├── TopologyToolbar.tsx        fit, zoom in/out, layout, labels, full screen
├── TopologyCanvas.tsx         full-width ReactFlow (rewritten)
├── DeviceInspector.tsx        right slide-over → bottom sheet < 768 px
└── TopologyLegend.tsx         link types actually present only
```

```
components/lab/configuration/ConfigurationTab.tsx
├── DeviceList.tsx             left column, one row per device
└── ConfigurationView.tsx      Reference | Sent | Read back, copy, download,
                               "Show full", Reference↔Read back diff
```

```
components/lab/tests/TestsTab.tsx
├── CoverageTable.tsx          from assessLab().coverage
├── PingMatrix.tsx             from pingMatrix(); "Not run" + reason
├── PlanVsDevice.tsx           live DHCP leases vs plan addresses
├── ValidationMessages.tsx     parsed from checks.validation / lab.error
└── RunTestsButton.tsx         enabled only when the bridge is connected
```

```
components/lab/report/ReportTab.tsx
├── ReportView.tsx             extracted from ReportDialog body (same sections)
├── ReportActions.tsx          copy, download .md, Save PDF, open evidence
└── EvidenceList.tsx           artifacts + canonical .pkt, formatBytes
```

```
components/lab/change/            ChangeBar dependencies
├── change-preview.ts            pure diff: added / removed / changed / affected
└── diff.ts                      line diff used by change preview and Configuration
```

`MarkdownLite`, `DeviceNode`, `ReportDialog`'s section markup,
`lib/lab/report.ts`, `lib/lab/requirements.ts`, `lib/topology/graph.ts` and
`lib/plan/ip.ts` are reused, not rewritten.

---

## 4. Data flow (no API or schema changes to existing contracts)

| Screen | Source | Helpers |
|---|---|---|
| Sidebar | `GET /api/labs` | `cleanTitle(lab.prompt)`, `labStatus(...)`, `formatDay` |
| Top bar title | `lab.title` (PATCH on blur) | — |
| Status chip | `assessLab(lab).health` | `LAB_HEALTH_LABEL` |
| Connection chip | `GET /api/health`, `GET /api/pt/status` | — |
| Overview | `lab`, `events` | `assessLab`, `stats`, `deviations` |
| Stepper | `events` timestamps + `lab.checks` | `runStages()` (new, pure) |
| Topology | `lab.plan` | `buildGraph`, `ipTable`, `shortInterface` |
| Configuration | `lab.configurations` | `preferredConfigurations`, `filterConfiguration` |
| Tests | `lab.plan`, `lab.checks` | `pingMatrix`, `assessLab` |
| Report | `lab` | `buildReport`, `assessLab` |
| Evidence | `lab.artifacts` | `canonicalProject`, `formatBytes` |

`plan.json` is never written by the UI. `lab.summary` is never displayed as
interface copy (only inside the collapsed "Agent notes" card, rendered as
markdown, with paths passed through `relativePath`).

### Change preview and Apply/Discard

No new agent call, no invented devices, no schema change:

1. `ChangeBar` takes a free-text instruction.
2. `previewChange(lab, instruction)` (pure, tested) produces:
   - `added`: the lines that would be appended under a `## Requested changes`
     heading in `lab.prompt`,
   - `removed`: prompt lines the instruction explicitly supersedes
     (`remove the printer`, `no vlans`, …), using the same sentence matcher,
   - `changed`: requirement rows whose state the instruction targets
     (word overlap with `assessLab().coverage[].text`),
   - `affected`: `{ requirements, devices }` labels only.
3. **Apply** → `POST /api/labs/[id]/run` with the new prompt and the current
   mode (the endpoint already accepts `prompt`). The run re-plans and the
   Overview, Tests and Report update from saved data.
4. **Discard** → nothing is written.
5. History is **derived**, not stored: `splitRequest(lab.prompt)` separates the
   original request from the `## Requested changes` section, so reload keeps
   the list and the report still shows one canonical request.

This diff is honest: it shows what will be asked and which requirements it
touches. It does not pretend to know future device names, and it never prints
"applied" before the run produces a plan.

### Additive endpoints required (approval item)

Rename already works (`PATCH /api/labs/[id]`). The sidebar menu also needs
**delete** and **duplicate**, which cannot be done client-side. I propose two
small store-backed routes that add behaviour without changing any existing
contract:

```
DELETE /api/labs/[id]            → rm -rf data/labs/<id> (validated id), 204
POST   /api/labs/[id]/duplicate  → copy lab dir, new id, title "… (copy)",
                                   status "draft", clear checks/events/artifacts
```

`plan.json` shape is untouched. If you would rather not add endpoints at all,
delete/duplicate drop out of step 1 and the menu keeps only Rename; say so and
I will remove them.

---

## 5. Wireframes

### 5.1 New lab (`/app`)

```
+--------------+------------------------------------------------------------+
| PacketPilot  |                                        [☀]  [Export ▾]     |
| + New lab    |                                                            |
|              |            What network should PacketPilot build?           |
| Labs         |     +------------------------------------------------+     |
|  [search]    |     |                                                |     |
|              |     |                                                |     |
|  Small o… •  |     +------------------------------------------------+     |
|  Branch…   • |     [School] [Small Office] [VLAN] [OSPF] [Wireless]      |
|              |     ( Plan only | Deploy )            deepseek-v4.1-flash  |
|              |                                          [ Generate ]      |
|              |                                                            |
| Settings     |                                                            |
|  Admin       |                                                            |
+--------------+------------------------------------------------------------+
```

Empty on arrival, empty after Generate. Mode defaults to Plan only.

### 5.2 Overview

```
+--------------+------------------------------------------------------------+
| PacketPilot  | Small Office Network Design ✎   [Partially met] (• Ready) [Export ▾] |
| + New lab    |------------------------------------------------------------|
| Labs         | Overview  Topology  Configuration  Tests  Report            |
|  [search]    |============================================================|
|  Small o… •  |  Partially met. 9 of 15 requirements met.                 |
|  Branch…   • |                                                            |
|              |  [ 11 devices ] [ 10 links ] [ 9/15 met ] [ 1/1 tests ]   |
|              |                                                            |
|              |  What needs attention                    View all →        |
|              |   ! No network printer                                     |
|              |   ! Laptops are wired, not Wi-Fi                           |
|              |   ! Departments share one subnet                           |
|              |                                                            |
|              |  Connect ✓ — Plan ✓ — Validate ✓ — Deploy ✓ — Verify ✓     |
|              |                                                            |
|              |  ▸ Original request                                        |
|              |  ▸ Agent notes                                             |
|              |                                                            |
|              |  [ Open topology ]   [ View report ]                       |
|              |                                                            |
|              |  + Request a change…                                  →    |
|              |    (expands to: + added line / ~ changed / − removed)      |
|              |    ( Apply )  ( Discard )                                  |
+--------------+------------------------------------------------------------+
```

Run in progress replaces the summary block with the large stepper, current step
text and **Cancel**. No log scrolls on this screen.

### 5.3 Topology

```
+--------------+------------------------------------------------------------+
| PacketPilot  | Small Office Network Design ✎   [Partially met] (• Ready) [Export ▾] |
| + New lab    |------------------------------------------------------------|
| Labs         | Overview  Topology  Configuration  Tests  Report            |
|  Small o… •  |============================================================|
|              | [Fit] [−] [+] [Layout] [Labels] [⛶]                        |
|              | +--------------------------------------------------------+ |
|              | |  (R1)────────(SW1)────────(PC1)                        | |
|              | |    │            │                                     | |
|              | |            (SW2)──(AP1)                                | |
|              | |  Legend: ── access   ══ trunk                           | |
|              | +--------------------------------------------------------+ |
|              |                                                            |
|              |  ╔══ Inspector ═════════╗  (only after selecting a device) |
|              |  ║ PC1  ·  PC-PT        ║                                   |
|              |  ║ Fa0  192.168.0.2/24  ║                                   |
|              |  ║ VLAN —  · GW 192.168.0.1 ║                              |
|              |  ║ Peer: SW1 Fa0/3      ║                                   |
|              |  ╚══════════════════════╝                                   |
|              |                                                            |
|              |  + Request a change…                                       |
+--------------+------------------------------------------------------------+
```

Deselect (canvas click or Esc) closes the inspector. Below 768 px it becomes a
bottom sheet.

### 5.4 Configuration

```
+--------------+------------------------------------------------------------+
|              | Overview  Topology  Configuration  Tests  Report            |
|              |============================================================|
|              | +-------------+  R1 · 2911 · core router        [Copy][⤓]  |
|              | | R1     ✓    |  ( Reference | Sent | Read back )         |
|              | | SW1    ✓    |  --------------------------------------    |
|              | | SW2    ✓    |  Building configuration...                 |
|              | | PG1    —    |  Current configuration : 1036 bytes        |
|              | | ...         |  !                                         |
|              | +-------------+  hostname R1                              |
|              |                  interface Gi0/0                          |
|              |                  [ Show full ]                           |
|              |                  Diff Reference ↔ Read back: 2 lines      |
|              |  + Request a change…                                       |
+--------------+------------------------------------------------------------+
```

Third view is labelled exactly **Reference**, **Sent**, **Read back** — never
"Applied" unless configuration commands were actually sent.

### 5.5 Tests

```
+--------------+------------------------------------------------------------+
|              | Overview  Topology  Configuration  Tests  Report            |
|              |============================================================|
|              |  [ Run tests ]  (disabled: Packet Tracer not connected)   |
|              |                                                            |
|              |  Requirement coverage                      9 / 15 met       |
|              |  Requirement              Result      Evidence            |
|              |  1 router                 Met         11/11 …             |
|              |  network printer          Not met     pt_add_device …      |
|              |  …                                                         |
|              |                                                            |
|              |  Ping matrix                                               |
|              |  From  To     Expected  Result   Evidence                  |
|              |  PC1   PC4    Reply     Not run  ping went to 192.168.0.4  |
|              |  PC1   192.168.0.4  Reply  Passed  4 of 4 replies, 0% loss |
|              |                                                            |
|              |  Plan vs device       validation messages                  |
+--------------+------------------------------------------------------------+
```

### 5.6 Report

```
+--------------+------------------------------------------------------------+
|              | Overview  Topology  Configuration  Tests  Report            |
|              |============================================================|
|              |  [Copy] [Download .md] [Save PDF]          Evidence (4)    |
|              |  +------------------------------------------------------+  |
|              |  | Small Office Network Design                          |  |
|              |  | Partially met · 9 of 15 met · 67.4 KB project        |  |
|              |  | Requirement coverage table                           |  |
|              |  | Deviations list                                      |  |
|              |  | Topology · Addressing · Links                        |  |
|              |  | Step-by-step configuration                           |  |
|              |  | Ping matrix                                          |  |
|              |  +------------------------------------------------------+  |
+--------------+------------------------------------------------------------+
```

On-screen preview is the same React tree as before; the markdown and PDF come
from `buildReport(lab)` so screen, file and print agree.

---

## 6. Connection chip

Collapsed: one dot and a label, `Ready` or `Packet Tracer not connected`; amber
only for a real problem. Click opens a popover:

```
OpenCode        v2.x        ✓
Model           deepseek-v4.1-flash-free
MCP server      packet-tracer  ✓ / ✗
HTTP bridge     connected / not connected
File bridge     available / unavailable
Packet Tracer   running / not running
[ Check connection ]
```

Sources are the existing `/api/health` and `/api/pt/status`. The chip and the
popover use the same state object, so the dot can never disagree with the text.

---

## 7. Run log drawer

```
+--------------------------------------------------------------+
| Run log   37 events            [Problems] [Copy] [Hide ×]    |
|--------------------------------------------------------------|
| 014  18:44:02  call  pt_bridge_status                ok      |
| 015  18:44:03  call  pt_plan_topology                ok      |
| 016  18:44:09  fail  pt_add_device                   denied  |
|      ▸ Details   (raw JSON / tool output, collapsed)         |
+--------------------------------------------------------------+
```

Hidden by default; opens with the **Run log** button or `L`; `Esc` closes.
Severity comes from `event.type`, not from message text.

---

## 8. Visual system

- Tokens only (Part 0): `--accent: #0fa3b1`, graphite surfaces, amber for
  warnings, never as decoration. No new palette.
- Type: body 14 px, secondary 12 px, headings 20/16 px; text column max 720 px
  on Overview/Tests/Report; canvas and tables full width.
- Spacing on a 4/8 px scale; one radius token; one border token.
- Underline tabs; focus ring `2px` accent offset `2px` on every interactive
  element; `prefers-reduced-motion` disables transitions.
- Breakpoints: ≥1024 full sidebar; 768–1023 icon rail (labels in tooltips);
  <768 tabs scroll horizontally, inspector is a bottom sheet, stat grid 2×2.
- Light and dark both derive from the same tokens.

CSS consolidation: all touched app screens live in **one** new file,
`src/app/workspace.css` (imported from `src/app/app/layout.tsx`). It absorbs the
report styles currently in `globals.css` for the touched screens. The old
`.studio-*` / `.activity-*` / `.logbar` rules are deleted, not overridden.
A tiny test (`tests/css.test.ts`) asserts that no selector in `workspace.css`
is redefined in `globals.css` or `landing-polish.css`, so the three-file
redefinition cannot come back.

---

## 9. Keyboard and accessibility

| Key | Action |
|---|---|
| `1`–`5` | Overview, Topology, Configuration, Tests, Report (when focus is not in a field) |
| `L` | Toggle run log |
| `Ctrl/⌘+K` | Command palette |
| `Esc` | Close palette / popover / drawer / inspector |
| `Tab` / `Shift+Tab` | Visible focus order; tabs use `role="tablist"` |

Every dialog has a name, every icon button has a label, every table has a
caption, and state is never conveyed by color alone (label + dot).

---

## 10. Step order, commits, tests, evidence

Each step: `npm test` + `npm run build`, run the app, capture the changed
screens at 1280 / 1920 / 390 px in dark and light, and write a short "what
changed" note. Conventional commits, one per step.

| Step | Scope | Commit | New tests |
|---|---|---|---|
| 1 | Shell: routes, sidebar, top bar, connection popover, Export menu | `feat(workspace): a lab shell with real routes and one export menu` | `routes.test.ts` (tab parsing, redirects, legacy path), `status` mapping at chip level |
| 2 | New-lab screen + run stepper + cancel | `feat(workspace): a new-lab screen and a run stepper` | `stages.test.ts` |
| 3 | Overview as a conversation: chat feed, tool cards, composer, collapsible Lab Context panel, sidebar restyle | `feat(workspace): a chat-first lab workspace with a context panel` | `change.test.ts` (append/split), `tools.test.ts` (tool-call folding, latest run) |
| 4 | Topology: full-width canvas, toolbar, labels, inspector, legend | `feat(topology): a full-width canvas with a selection-only inspector` | topology selection/labels |
| 5 | Configuration → Tests → Report tabs | `feat(workspace): configuration, tests and report as separate tabs` | `config-diff.test.ts`, ping/coverage wiring |
| 6 | Run log drawer, shortcuts, command palette | `feat(workspace): a run log drawer, shortcuts and a command palette` | shortcut guards (typing in a field) |
| 7 | Delete old components, consolidate CSS, responsive pass | `refactor(workspace): remove the chat workspace and consolidate styles` | `css.test.ts`, no-dead-import check |

Screenshot harness: extend `scripts/screenshots.ts` with a tab-aware capture
(`npm run shots -- <phase> --tabs overview,topology,... --widths 1280,1920,390`)
that logs in, opens `lab_a549afc0` by route, and captures each tab. Evidence
goes to `docs/evidence/screenshots/workspace-<step>/`.

---

## 11. Acceptance mapping

| Check from the brief | Where it is satisfied |
|---|---|
| Create → status → topology → export in ≤3 clicks | New lab → Generate → conversation status → context panel Views → Topology → Export menu |
| Conversation readable in 5 s | Request bubble, agent work card, summary bubble, composer |
| No raw paths / `**` / pasted summary by default | `cleanTitle`, `MarkdownLite`, collapsed tool cards |
| Lab Context closed by default, opens from the top bar | `ContextPanel` + `data-open`, `localStorage["packetpilot-context"]` |
| One Export menu, one status place, one Recent labs list | `ExportMenu`, `StatusChip`, `Sidebar` |
| Topology full width, inspector on selection | `TopologyTab` layout |
| Run log hidden, drawer, Details collapsed | `RunLogDrawer` |
| Changes append to the request and run through `POST /run` | `appendRequestChange` + composer |
| `lab_a549afc0` shows "Partially met" with real issues | `assessLab` → `LAB_HEALTH_LABEL` in the context panel |
| Tab routes survive reload and back | App Router file routes + `<Link>` |
| Build and tests pass, old UI gone | Steps 6–7 |

---

## 12. Decisions (approved)

1. **Delete / duplicate endpoints — approved.** `DELETE /api/labs/[id]` and
   `POST /api/labs/[id]/duplicate` are additive; existing contracts and
   `plan.json` are unchanged. The sidebar menu ships Rename, Duplicate, Delete
   with confirmation.
2. **Change mechanics — approved.** Append to the request under
   `## Requested changes`, re-run through the existing `POST /run`, derive the
   history from the prompt. No preview agent run, no new agent capability.
3. **Report surface — approved.** The Report tab is the only report surface;
   the modal dialog is removed. Export menu and tab share one renderer.
4. **Demo labs — approved.** Recorded demos appear in the same Labs list with a
   `Demo` badge and cannot export `.pkt`.

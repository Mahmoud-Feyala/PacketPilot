# PacketPilot

Local web workbench that drives Cisco Packet Tracer through OpenCode and the
`packet-tracer` MCP server.

## Ground rules

- The website never talks to Packet Tracer or the bridge directly. Only OpenCode
  calls `pt_*` tools.
- Never claim a Packet Tracer operation succeeded without a real tool result.
- Never invent device models, ports, modules, or tool names. Discover them with
  `pt_list_devices` / `pt_get_device_details`.
- Always call `pt_bridge_status` before a deploy.
- When the model reports a usage limit, fall back to another model via
  `src/lib/opencode/fallback.ts` (`session.switchModel` + re-send the prompt).
  Never fail a run for a limit while an untried fallback model remains.
- No shell commands from the agent. No `pt_send_raw`, no `pt_open_project`.
- Keep the server bound to 127.0.0.1. No file access outside `data/`.
- UI strings live in `src/lib/i18n/en.ts`. Do not inline user-facing text.

## Commands

- `npm run dev` — http://127.0.0.1:3737
- `npm test` — Vitest
- `npm run check` — ESLint + typecheck + tests
- `npm run build` — production build (never while `dev` is running; they share `.next`)

## Evidence

Phase 0 findings and the tool catalog are in `docs/00-discovery.md` and
`docs/01-plan.md`. Raw logs are in `docs/evidence/`.

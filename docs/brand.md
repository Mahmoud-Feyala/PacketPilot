# PacketPilot brand guidelines

## Name
- Written **PacketPilot** (one word, capital P twice). Never "Packet Pilot", "packetpilot", or "NetAI Studio".
- Tagline: **From network brief to Packet Tracer lab.**
- Descriptor (small print): A local workspace for Cisco Packet Tracer labs.
- Do not use "AI" in the product name or UI wording. Name OpenCode only where it is the real component.

## Logo
The mark is a **P drawn as a route**: a filled node at the start (the packet) and a hollow node where the path meets the stem (the destination). It sits in a rounded square.

| File | Use |
|---|---|
| `logo/svg/mark.svg` | App icon, sidebar, avatar, favicon |
| `logo/svg/lockup-on-dark.svg` | Dark backgrounds (app, landing) |
| `logo/svg/lockup-on-light.svg` | Light backgrounds (report, PDF, docs) |
| `logo/svg/lockup-stacked-*.svg` | Square or centered spaces (login, cover) |
| `logo/svg/glyph-*.svg` | The P without the tile, for watermarks or tight spaces |
| `logo/svg/lockup-mono-*.svg` | One-color printing, stamps, dark or light photos |
| `logo/svg/mark-dark-tile.svg` | Teal P on a graphite tile, for teal-heavy backgrounds |

Clear space: keep at least half the tile's height free on all sides.
Minimum size: mark 16 px (favicon); lockup 24 px tall.

Do not: recolor the tile, add gradients, glow, shadow, or outlines, stretch or rotate, replace the wordmark font, put the teal lockup on a teal background, or place text on the mark.

## Color
| Role | Name | Hex |
|---|---|---|
| Accent | Teal | `#0FA3B1` |
| Accent hover (dark) | Teal bright | `#12B5C4` |
| Accent text on dark | Teal light | `#22B8C6` |
| Accent text on light | Teal deep | `#0A7F8A` |
| Text on accent | Ink | `#04151A` |
| Background (dark) | Graphite | `#0B0D10` |
| Surface (dark) | Graphite 2 | `#11151A` / `#161B22` |
| Border (dark) | Line | `#1B2027` |
| Text (dark) | Mist | `#F1F4F7` |
| Muted (dark) | Steel | `#9AAABB` |
| Background (light) | White | `#FFFFFF` |
| Surface (light) | Cloud | `#F1F4F7` |
| Muted (light) | Slate | `#5B6B7B` |
| Success | Green | `#2E9E6B` |
| Warning | Amber | `#E0A526` |
| Error | Red | `#D2514B` |

Rules: one accent only. Amber is reserved for warnings and never decorates. Green and red are for status only. No gradients, glow, or glass effects.

Contrast checks (WCAG; text needs 4.5, large text and graphics need 3):
- white on teal (logo glyph): 3.05:1
- ink on teal (button text): 6.12:1
- teal-text on dark bg: 8.1:1
- teal-text on light bg: 4.76:1
- muted text on dark: 8.19:1
- muted text on light: 5.48:1
- text on dark: 17.63:1
- text on light: 19.46:1

Note: white on `#0FA3B1` is about 3.05:1, fine for the logo glyph but not for small text. Button labels on teal use the ink color `#04151A`.

## Typography
- UI and headings: **Inter** (400, 500, 600). Headings weight 600, tracking about -0.02em.
- Code, IPs, interface names, configs: **JetBrains Mono** (or Cascadia Mono / Consolas as fallback), tabular numbers.
- Scale: body 14-16 px, secondary 12-13 px, section titles 20-24 px, page titles 28-36 px.
- The wordmark in the lockups is Inter SemiBold, already converted to outlines.

## Shape and spacing
1 px borders, radius 6 / 8 / 12 px, 4 and 8 px spacing grid, minimal shadows. Dense, calm layouts.

## Voice
Plain, short, specific. Verbs on buttons (Generate plan, Deploy, Verify, Export report). No exclamation marks, no filler, no claims the tools did not confirm.

## Legal line (footer and report)
PacketPilot is not affiliated with Cisco. Cisco and Packet Tracer are trademarks of Cisco Systems, Inc.

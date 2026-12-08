/**
 * One definition of the workspace routes.
 *
 * A lab is a set of five tabs with real URLs, so reload, the back button and
 * deep links all resolve to the same screen. Nothing here reads React state.
 */

export const TABS = [
  "overview",
  "topology",
  "configuration",
  "tests",
  "report",
] as const;

export type TabId = (typeof TABS)[number];

export const DEFAULT_TAB: TabId = "overview";

export function isTab(value: string | null | undefined): value is TabId {
  return typeof value === "string" && (TABS as readonly string[]).includes(value);
}

/** Stable href for a lab tab. An unknown tab falls back to the default tab. */
export function labHref(id: string, tab: TabId = DEFAULT_TAB): string {
  return `/app/labs/${encodeURIComponent(id)}/${tab}`;
}

/**
 * Parse a pathname into a lab id and tab.
 *
 * Returns `null` when the path is not a lab path. `tab` is `null` when the path
 * names a lab but not a known tab (for example `/app/labs/lab_x` or an old
 * bookmark), which callers redirect to the default tab.
 */
export function parseLabPath(
  pathname: string,
): { id: string; tab: TabId | null } | null {
  const match = /^\/app\/labs\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname ?? "");
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  const tab = match[2] ?? null;
  return { id, tab: isTab(tab) ? tab : null };
}

/** Old chat links keep working: `/app/chat/<id>` → the lab's overview. */
export function legacyChatHref(pathname: string): string | null {
  const match = /^\/app\/chat\/([^/]+)\/?$/.exec(pathname ?? "");
  if (!match) return null;
  return labHref(decodeURIComponent(match[1]), DEFAULT_TAB);
}

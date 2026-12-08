/**
 * Keyboard shortcuts, resolved by a pure function so the guard ("not while
 * typing") is testable instead of living inside an event listener.
 */

import { TABS, type TabId } from "./routes";

export type ShortcutAction =
  | { type: "tab"; tab: TabId }
  | { type: "log" }
  | { type: "palette" };

export type ShortcutTarget = {
  tagName?: string;
  isContentEditable?: boolean;
};

export type ShortcutEvent = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
};

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT", "OPTION"]);

/** True when the focus is in a field that needs the raw key. */
export function isTypingTarget(target: ShortcutTarget | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  return EDITABLE_TAGS.has((target.tagName ?? "").toUpperCase());
}

/** Map a `1`–`5` key to a tab id, or `null`. */
export function tabForKey(key: string): TabId | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) && index >= 0 && index < TABS.length ? TABS[index] : null;
}

export function shortcutFor(
  event: ShortcutEvent,
  target: ShortcutTarget | null | undefined,
): ShortcutAction | null {
  const key = event.key ?? "";
  const modified = Boolean(event.ctrlKey || event.metaKey);
  const commandK = modified && !event.altKey && key.toLowerCase() === "k";

  // Ctrl/⌘+K works even from a field: it is the documented escape hatch.
  if (commandK) return { type: "palette" };
  if (modified || event.altKey) return null;
  if (isTypingTarget(target)) return null;

  const tab = tabForKey(key);
  if (tab) return { type: "tab", tab };
  if (key.toLowerCase() === "l") return { type: "log" };
  return null;
}

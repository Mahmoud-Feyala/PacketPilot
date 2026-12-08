/** Small cross-component events that are not worth a provider. */

export const RUNLOG_EVENT = "packetpilot:runlog";

export function requestRunLog(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(RUNLOG_EVENT));
}

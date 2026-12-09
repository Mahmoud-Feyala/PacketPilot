/**
 * One ping verdict, shared by the run extractor (new labs) and the report
 * assessment (labs saved before this rule existed).
 *
 * Packet Tracer's first ping to a host commonly loses its first packet
 * while ARP resolves — 3 of 4 replies, 25% loss — even on a healthy path.
 * Any reply at all proves the path works end to end, so a ping passes when
 * Received > 0; only zero replies fail. The counts are the evidence: the
 * tool's "PARTIAL CONNECTIVITY" label never overrides them.
 *
 * Returns null when the text carries no usable evidence, so callers can
 * fall back to whatever verdict was recorded with the check.
 */
export function pingPassed(text: string): boolean | null {
  const value = text ?? "";
  const counts = /Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+)/i.exec(value);
  if (counts) return Number(counts[2]) > 0;
  const rate = /Success rate is (\d+) percent/i.exec(value);
  if (rate) return Number(rate[1]) > 0;
  if (/Received\s*=\s*[1-9]\d*/i.test(value)) return true;
  if (/FAILED|unreachable|timed out/i.test(value)) return false;
  if (/CONNECTIVITY OK|\(0% loss\)|Reply from\s+/i.test(value)) return true;
  return null;
}

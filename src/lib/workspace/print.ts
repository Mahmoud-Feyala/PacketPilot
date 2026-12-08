/**
 * Prints a lab report by loading the standalone print document
 * (`/api/labs/<id>/report/print`) in a hidden frame.
 *
 * The frame's document carries its own A4 styles and calls `print()` itself
 * once its screenshots decode, so both report surfaces produce the same PDF
 * and neither depends on `@media print` rules over the live app page.
 */
export function printLabReport(
  labId: string,
  title: string,
  onLoad?: () => void,
): HTMLIFrameElement {
  // One print frame at a time, whichever surface asked for it.
  document
    .querySelectorAll<HTMLIFrameElement>('[data-packetpilot-print="true"]')
    .forEach((item) => item.remove());
  const frame = document.createElement("iframe");
  frame.dataset.packetpilotPrint = "true";
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("title", title);
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;";
  if (onLoad) frame.addEventListener("load", onLoad, { once: true });
  frame.src = `/api/labs/${labId}/report/print?t=${Date.now()}`;
  document.body.appendChild(frame);
  return frame;
}

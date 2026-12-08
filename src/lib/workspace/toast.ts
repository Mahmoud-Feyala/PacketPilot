"use client";

/**
 * One toast channel for the whole workspace. Components dispatch, the app frame
 * renders. Keeping it outside React state means a screen can report the result
 * of an action without threading a callback through every layer.
 */

export const TOAST_EVENT = "packetpilot:toast";

export type ToastDetail = { message: string; tone?: "info" | "error" };

export function toast(message: string, tone: ToastDetail["tone"] = "info"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ToastDetail>(TOAST_EVENT, { detail: { message, tone } }),
  );
}

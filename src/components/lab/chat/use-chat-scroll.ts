"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps the feed pinned to the newest message unless the reader scrolled up.
 * A single hook so the composer, the jump button and the feed agree.
 */
export function useChatScroll(dependencies: ReadonlyArray<unknown>) {
  const scroller = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);

  const update = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    setAtBottom(node.scrollHeight - node.scrollTop - node.clientHeight < 80);
  }, []);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.addEventListener("scroll", update, { passive: true });
    update();
    return () => node.removeEventListener("scroll", update);
  }, [update]);

  useEffect(() => {
    if (!atBottom) return;
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller-supplied values are the dependency list by design
  }, [atBottom, ...dependencies]);

  const jumpToLatest = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    setAtBottom(true);
  }, []);

  return { scroller, atBottom, jumpToLatest };
}

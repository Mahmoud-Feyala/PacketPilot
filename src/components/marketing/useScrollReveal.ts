"use client";

import { useEffect, useRef } from "react";

export function useScrollReveal<T extends HTMLElement>() {
  const rootRef = useRef<T>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const targets = root.querySelectorAll<HTMLElement>("[data-scroll-reveal]");
    root.classList.add("scroll-reveal-enabled");
    let frame: number | null = null;
    let observer: IntersectionObserver | null = null;

    const revealTarget = (target: Element) => {
      target.classList.add("is-visible");
      observer?.unobserve(target);
    };
    const revealVisible = () => {
      frame = null;
      const revealLine = window.innerHeight * 0.92;
      targets.forEach((target) => {
        if (target.getBoundingClientRect().top < revealLine) {
          revealTarget(target);
        }
      });
    };
    const scheduleReveal = () => {
      if (frame === null) {
        frame = window.requestAnimationFrame(revealVisible);
      }
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              revealTarget(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
      );
      targets.forEach((target) => observer?.observe(target));
    }

    window.addEventListener("scroll", scheduleReveal, { passive: true });
    window.addEventListener("resize", scheduleReveal);
    scheduleReveal();

    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", scheduleReveal);
      window.removeEventListener("resize", scheduleReveal);
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
      root.classList.remove("scroll-reveal-enabled");
    };
  }, []);

  return rootRef;
}

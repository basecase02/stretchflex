"use client";

import { useEffect, useRef } from "react";

/**
 * Lets the sections of a page in the new look move in as they are reached.
 * It only marks them: "wait" for a section still below the screen, then
 * "play" once it is reached (the motion itself is CSS, src/styles/look-membership.css).
 * A section already on screen is left alone. Without the page's script, or
 * with reduced motion set, every section is simply there. It draws nothing
 * and changes no words, links or buttons.
 */
export function LookMotion({ targets }: { /** A CSS selector for the sections to mark, inside the page. */ targets: string }) {
  const mark = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = mark.current?.closest(".hm-pg");
    if (!root || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>(targets));
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.motion = "play";
          watch.unobserve(entry.target);
        }
      },
      // Everything above the screen counts too, for a jump straight down the page.
      { rootMargin: "100000px 0px -14% 0px" },
    );
    for (const section of sections) {
      if (section.getBoundingClientRect().top < window.innerHeight * 0.86) continue;
      section.dataset.motion = "wait";
      watch.observe(section);
    }
    // Something inside a waiting section reached with the keyboard shows it at once.
    const show = (event: FocusEvent) => {
      const section = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-motion="wait"]');
      if (section) section.dataset.motion = "play";
    };
    root.addEventListener("focusin", show as EventListener);
    return () => {
      watch.disconnect();
      root.removeEventListener("focusin", show as EventListener);
      for (const section of sections) delete section.dataset.motion;
    };
  }, [targets]);

  return <span ref={mark} hidden />;
}

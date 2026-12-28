"use client";

import { useEffect, useRef } from "react";

/**
 * The footer opens smoothly when it is reached: this marks it "wait" and
 * then "open" (the motion is in look.css). It sits just above the footer,
 * and it is this empty line that is watched: a
 * browser never reports the footer itself while it is clipped shut. Without
 * the page's script, or with reduced motion set, the footer is simply there.
 */
export function FooterReveal() {
  const line = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const footer = document.querySelector<HTMLElement>(".footer");
    const mark = line.current;
    if (!footer || !mark || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (mark.getBoundingClientRect().top < window.innerHeight) return;
    footer.dataset.reveal = "wait";
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        footer.dataset.reveal = "open";
        watch.disconnect();
      },
      // Everything above the screen counts too, for a jump straight to the end.
      { rootMargin: "100000px 0px -12% 0px" },
    );
    watch.observe(mark);
    // A link in the footer reached with the keyboard opens it too.
    const open = () => {
      footer.dataset.reveal = "open";
    };
    footer.addEventListener("focusin", open, { once: true });
    return () => {
      watch.disconnect();
      footer.removeEventListener("focusin", open);
      delete footer.dataset.reveal;
    };
  }, []);

  return <span ref={line} aria-hidden="true" style={{ display: "block", height: 1, marginTop: -1 }} />;
}

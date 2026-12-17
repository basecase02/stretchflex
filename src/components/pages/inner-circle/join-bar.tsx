"use client";

import { useEffect, useState } from "react";
import { CIRCLE_BAR } from "@/content/inner-circle";

/**
 * Phones: a slim bar with the Join button, in view once the first screen has
 * scrolled away and gone again at the last panel. The round call and
 * offer buttons step aside for it (styles/inner-circle.css).
 */
export function JoinBar() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const pastFirst = window.scrollY > window.innerHeight * 0.8;
      // The last panel has its own Join button.
      const last = document.querySelector(".ic-final")?.getBoundingClientRect().top ?? Infinity;
      setShown(pastFirst && last > window.innerHeight * 0.75);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <aside className="ic-bar" data-shown={shown || undefined} aria-label={CIRCLE_BAR.title} aria-hidden={!shown || undefined}>
      <p>
        <span>{CIRCLE_BAR.label}</span>
        <strong className="display">{CIRCLE_BAR.title}</strong>
      </p>
      <a className="btn btn--red" href={CIRCLE_BAR.href} tabIndex={shown ? undefined : -1}>
        {CIRCLE_BAR.cta}
      </a>
    </aside>
  );
}

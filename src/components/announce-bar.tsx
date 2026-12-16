"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GOODLIFE_BAR, GOODLIFE_PATH } from "@/content/goodlife";
import { BAR_KEY, BAR_OFF } from "@/lib/announce";

/**
 * The strip above the menu: the Goodlife Health Clubs partnership, and a
 * cross to close it. Closing is remembered in the browser (BAR_KEY), so it
 * stays closed on every page and every later visit, until there is a new
 * announcement. Not shown on the partnership page itself.
 *
 * One short sentence on one line. On a very narrow phone it may wrap, so the
 * bar's real height is kept in --bar-h for the rules that leave room for it
 * (globals.css).
 */
export function AnnounceBar() {
  const path = usePathname();
  const [closed, setClosed] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const shown = !closed && path !== GOODLIFE_PATH;

  useEffect(() => {
    const el = bar.current;
    const root = document.documentElement;
    if (!shown || !el) return;
    const measure = () => {
      if (el.offsetHeight) root.style.setProperty("--bar-h", `${el.offsetHeight}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--bar-h");
    };
  }, [shown]);

  if (!shown) return null;

  const close = () => {
    try {
      localStorage.setItem(BAR_KEY, GOODLIFE_BAR.id);
    } catch {}
    document.documentElement.setAttribute(BAR_OFF, "");
    setClosed(true);
  };

  return (
    <aside className="abar" aria-label="Announcement" ref={bar}>
      <a className="abar__link" href={GOODLIFE_PATH}>
        {/* Goodlife's own mark, in its own colours. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="abar__mark" src="/images/partners/goodlife-g-hex-white.svg" alt="" width={79} height={88} />
        <span className="abar__text">
          <strong>{GOODLIFE_BAR.who}</strong> <span>{GOODLIFE_BAR.line}</span>
        </span>
      </a>
      <button type="button" className="abar__close" aria-label="Close announcement" onClick={close}>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
        </svg>
      </button>
    </aside>
  );
}

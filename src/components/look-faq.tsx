"use client";

import { useEffect, useId, useState, type ReactNode } from "react";

/**
 * Questions that open on a tap, one at a time (a plus that turns into a
 * cross), for the pages in the new look. Before the page's script runs every
 * answer is open, so the text is always there to read. Each question is an
 * H3 holding its button, the same heading the old look gives it.
 */
export function LookFaq({ items }: { items: { q: string; a: ReactNode }[] }) {
  const base = useId();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(-1);

  useEffect(() => setReady(true), []);

  return (
    <div className="lk-faq__list" data-ready={ready || undefined}>
      {items.map((item, i) => {
        const shown = !ready || open === i;
        return (
          <div className="lk-faq__item" key={item.q} data-open={shown || undefined}>
            <h3 className="lk-faq__q">
              <button type="button" aria-expanded={shown} aria-controls={`${base}-${i}`} onClick={() => setOpen(shown ? -1 : i)}>
                <span>{item.q}</span>
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M10 4v12M4 10h12" />
                </svg>
              </button>
            </h3>
            <div className="lk-faq__a" id={`${base}-${i}`} inert={!shown}>
              <div>{item.a}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

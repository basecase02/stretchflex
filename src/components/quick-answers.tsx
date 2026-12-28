"use client";

import { useEffect, useId, useState } from "react";

const PHONE = "(max-width: 639.98px)";

/**
 * The homepage's quick answers. Phones: one question under the other, each
 * opening on a tap (a plus that turns into a cross). Wider screens, and
 * before the page's script runs, show every answer open.
 */
export function QuickAnswers({ items }: { items: { q: string; a: string }[] }) {
  const base = useId();
  const [phone, setPhone] = useState(false);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <dl className="quick-faq__list">
      {items.map((item, i) => {
        const shown = !phone || open === i;
        return (
          <div className="quick-faq__item" key={item.q}>
            <dt className="display">
              {phone ? (
                <button type="button" className="quick-faq__btn" aria-expanded={shown} aria-controls={`${base}-${i}`} onClick={() => setOpen(shown ? -1 : i)}>
                  {item.q}
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M10 4v12M4 10h12" />
                  </svg>
                </button>
              ) : (
                item.q
              )}
            </dt>
            <dd id={`${base}-${i}`} data-open={shown} inert={!shown}>
              <div>
                <p>{item.a}</p>
              </div>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

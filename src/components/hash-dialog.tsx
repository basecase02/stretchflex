"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A pop-up with an address: it is open while the page's address ends in
 * #slug. So any link to #slug opens it (a card, the menu, a QR code from
 * outside), and the Back button, Escape, the cross or a click outside it
 * closes it. The browser's own <dialog> keeps the keyboard inside it.
 */
export function HashDialog({ slug, label, className, children }: { slug: string; label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Opened by a link on this page, so the page without the pop-up is one step back.
  const stepped = useRef(false);

  useEffect(() => {
    const sync = (e?: Event) => {
      const dialog = ref.current;
      if (!dialog) return;
      const wanted = window.location.hash === `#${slug}`;
      if (wanted && !dialog.open) {
        stepped.current = e?.type === "hashchange";
        dialog.showModal();
      }
      if (!wanted && dialog.open) dialog.close();
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [slug]);

  // Closed by hand: take the #slug off the address, so the same link opens it
  // again, and leave no extra step for the Back button.
  const onClose = () => {
    if (window.location.hash !== `#${slug}`) return;
    if (stepped.current) window.history.back();
    else window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };

  return (
    <dialog ref={ref} className={`hdialog ${className}`} aria-label={label} onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      <button type="button" className="hdialog__close" onClick={() => ref.current?.close()} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6 18 18M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
      {children}
    </dialog>
  );
}

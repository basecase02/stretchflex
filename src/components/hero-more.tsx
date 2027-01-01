"use client";

import { useState } from "react";

/**
 * "Read more" under a long hero introduction. Phones show its first lines so
 * the first panel fits one screen (src/styles/look-about.css); a tap shows the
 * rest. The whole text is always in the page.
 */
export function HeroMore() {
  const [open, setOpen] = useState(false);

  const toggle = (button: HTMLButtonElement) => {
    // The photo keeps the size it has, so only the words move when the text opens.
    const photo = button.closest(".hero")?.querySelector<HTMLElement>(".hero__media");
    if (photo) {
      photo.style.flex = open ? "" : "none";
      photo.style.height = open ? "" : `${photo.offsetHeight}px`;
    }
    setOpen(!open);
  };

  return (
    <button type="button" className="hero__more" aria-expanded={open} onClick={(event) => toggle(event.currentTarget)}>
      {open ? "Show less" : "Read more"}
    </button>
  );
}

"use client";

import { useEffect } from "react";
import { trackCall } from "@/lib/track";

/** Tells the ads when the phone number is tapped, wherever it is on the site. */
export function AdEvents() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('a[href^="tel:"]')) trackCall();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}

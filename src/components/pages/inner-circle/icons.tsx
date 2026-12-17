import type { ReactNode } from "react";
import type { BenefitIcon } from "@/content/inner-circle";

/** The six benefits' drawings, from the studio's file. */
const PATHS: Record<BenefitIcon, ReactNode> = {
  calendar: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4M9 15l2 2 4-4" />
    </>
  ),
  crown: (
    <>
      <path d="M3 18h18M5 18l2-9 5 4 5-4 2 9" />
      <circle cx="12" cy="6" r="1.6" />
    </>
  ),
  retreat: (
    <>
      <path d="M3 20l6-11 4 6 3-4 5 9z" />
      <circle cx="17" cy="5.5" r="2" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.3" />
      <path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M14.5 14.6c2.6-.5 5 .9 5.5 4.4" />
    </>
  ),
  page: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </>
  ),
  bottle: (
    <>
      <rect x="7" y="2.5" width="10" height="4" rx="1" />
      <path d="M6.5 6.5h11v12.5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" />
      <path d="M10 12.5h4M12 10.5v4" />
    </>
  ),
};

/** One benefit on a gold coin. */
export function Coin({ icon }: { icon: BenefitIcon }) {
  return (
    <span className="ic-coin" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {PATHS[icon]}
      </svg>
    </span>
  );
}

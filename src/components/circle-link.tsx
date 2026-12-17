import "@/styles/circle-link.css";
import { CIRCLE_PATH } from "@/content/site";

const NAME = "Inner Circle";

/**
 * Wherever a partner's offer depends on the Inner Circle, the words lead to
 * its page. `CircleText` links the first "Inner Circle" in a sentence and
 * leaves the words as they are; `CirclePill` makes a whole label the link.
 */
export function CircleText({ children }: { children: string }) {
  const at = children.indexOf(NAME);
  if (at < 0) return children;
  return (
    <>
      {children.slice(0, at)}
      <a className="circle-link" href={CIRCLE_PATH}>
        {NAME}
      </a>
      {children.slice(at + NAME.length)}
    </>
  );
}

export function CirclePill({ children }: { children: string }) {
  if (!children.includes(NAME)) return children;
  return (
    <a className="circle-pill" href={CIRCLE_PATH}>
      {children}
      <CircleArrow />
    </a>
  );
}

export function CircleArrow() {
  return (
    <svg className="circle-arrow" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 2.5L8 6l-3.5 3.5" />
    </svg>
  );
}

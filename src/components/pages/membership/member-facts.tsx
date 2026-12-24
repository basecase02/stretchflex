import "@/styles/member-facts.css";
import type { Fact } from "@/content/memberships";

/**
 * How a membership works, as a short list (factsOf in src/content/memberships.ts): the weekly
 * auto-debit, booking, the hold and cancelling. The same four lines on the Join page, under the
 * bookings tracker and on the member page. Styled in member-facts.css.
 */
export function MemberFacts({ facts, className }: { facts: Fact[]; className?: string }) {
  return (
    <ul className={`mfacts${className ? ` ${className}` : ""}`}>
      {facts.map((fact) => (
        <li key={fact.key}>
          <strong>{fact.label}</strong>
          <span>{fact.text}</span>
        </li>
      ))}
    </ul>
  );
}

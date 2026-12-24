import "@/styles/booking.css";
import "@/styles/member-account.css";
import { factsOf, MEMBER_PAGE } from "@/content/memberships";
import { MemberFacts } from "./member-facts";

/**
 * "Are you a member?", under the bookings tracker on /my-bookings: the way in to the member
 * page (its own sign-in: an email, then a code), and for everyone else how a membership works
 * and where to join. A block of its own, so the tracker above it is left exactly as it is.
 */
export function MemberDoor() {
  return (
    <section id="members" className="blk panel mdoor" aria-labelledby="mdoor-title">
      <div className="wrap booking__wrap">
        <div className="booking__frame mdoor__frame">
          <div className="mdoor__side">
            <p className="mdoor__no" aria-hidden="true">
              01
            </p>
            <h2 id="mdoor-title" className="pick__title">
              Are you a member?
            </h2>
            <p className="bf__lead">Log in with your email to see your membership, your code, your sessions left this week and all your bookings.</p>
            <a className="btn btn--caps btn--red mdoor__go" href={MEMBER_PAGE}>
              Member log in
            </a>
          </div>
          <div className="mdoor__side">
            <p className="mdoor__no" aria-hidden="true">
              02
            </p>
            <h2 className="pick__title">Not a member yet?</h2>
            <MemberFacts facts={factsOf()} />
            <a className="btn btn--caps mdoor__go" href="/membership">
              See memberships
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

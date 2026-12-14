"use client";

import { sessionPhoto } from "@/components/book-flow";
import { SESSION_GROUPS, SESSIONS } from "@/content/site";

/**
 * Every session, for visitors who reach the booking page without one picked.
 * The site lists them, not Acuity, so it knows which is being booked before
 * the scheduler opens: only sessions with stretching need a therapist.
 */
export function SessionPicker({ onPick }: { onPick: (id: string) => void }) {
  return (
    <div className="pick">
      <h2 className="pick__title">Choose your session</h2>
      {SESSION_GROUPS.map((group) => (
        <section key={group.id} className="pick__group" aria-labelledby={`pick-${group.id}`}>
          <h3 className="booking__label" id={`pick-${group.id}`}>
            {group.title}
          </h3>
          <ul className="pick__list">
            {group.sessionIds.map((id) => {
              const session = SESSIONS.find((s) => s.id === id);
              if (!session?.bookHref) return null;
              const photo = sessionPhoto(session.acuityId);
              return (
                <li key={id}>
                  <a
                    className="pick__row"
                    href={session.bookHref}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                      e.preventDefault();
                      onPick(id);
                    }}
                  >
                    {photo && <img className="pick__img" src={photo} alt="" width={120} height={80} loading="lazy" decoding="async" onError={(e) => (e.currentTarget.hidden = true)} />}
                    <span className="pick__name">
                      <strong>{session.name}</strong>
                      <span>{session.lead}</span>
                    </span>
                    <span className="pick__price">
                      {session.duration} · ${session.price}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

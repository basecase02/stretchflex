"use client";

import { useState } from "react";
import { sessionPhoto } from "@/components/book-flow";
import { SESSION_GROUPS, SESSIONS, type Session } from "@/content/site";
import { SESSION_DETAILS } from "@/content/session-details";

/** "30 minutes" → "30 min" */
const short = (duration: string) => duration.replace(/\s*minutes?$/i, " min");

/**
 * Every session, for visitors who reach the booking page without one picked.
 * The site lists them, not Acuity, so it knows which is being booked before
 * the scheduler opens: only sessions with stretching need a therapist.
 *
 * Small tiles, two to a row on a phone and three on wider screens. Tapping one
 * opens a short note under its row (what happens in the session and what it is
 * good for, from src/content/session-details.ts) with the button to book it.
 * The note comes straight after its tile in the page, and the grid's dense
 * packing lets the tiles after it fill the rest of the row, so it always sits
 * under the row of the tile it belongs to, whatever the number of columns.
 */
export function SessionPicker({ onPick }: { onPick: (id: string) => void }) {
  const [open, setOpen] = useState("");

  return (
    <div className="pick">
      <h2 className="pick__title">Choose your session</h2>
      {SESSION_GROUPS.map((group) => (
        <section key={group.id} className="pick__group" aria-labelledby={`pick-${group.id}`}>
          <h3 className="pick__group-name" id={`pick-${group.id}`}>
            {group.title}
          </h3>
          <ul className="pick__list">
            {group.sessionIds.flatMap((id) => {
              const session = SESSIONS.find((s) => s.id === id);
              if (!session?.bookHref) return [];
              const photo = sessionPhoto(session.acuityId);
              const isOpen = open === id;
              const tile = (
                <li key={id} className="pick__tile">
                  <button
                    type="button"
                    className={`pick__card${isOpen ? " is-open" : ""}`}
                    aria-expanded={isOpen}
                    aria-controls={`pick-more-${id}`}
                    onClick={() => setOpen(isOpen ? "" : id)}
                  >
                    {photo ? (
                      <img className="pick__img" src={photo} alt="" width={240} height={160} loading="lazy" decoding="async" onError={(e) => (e.currentTarget.hidden = true)} />
                    ) : (
                      <span className="pick__img pick__img--none" aria-hidden="true" />
                    )}
                    <span className="pick__name">{session.name}</span>
                    <span className="pick__price">
                      {short(session.duration)} · ${session.price}
                    </span>
                  </button>
                </li>
              );
              return isOpen ? [tile, <More key={`${id}-more`} session={session} onPick={onPick} />] : [tile];
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The note under an opened tile: what happens, what it's good for, and the button to book it. */
function More({ session, onPick }: { session: Session; onPick: (id: string) => void }) {
  const detail = SESSION_DETAILS[session.id];
  return (
    <li className="pick__more" id={`pick-more-${session.id}`}>
      <p className="pick__lead">{session.lead}</p>
      {detail && (
        <div className="pick__cols">
          <div>
            <h4 className="pick__sub">What happens</h4>
            <ol className="pick__steps">
              {detail.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <h4 className="pick__sub">Good for</h4>
            <ul className="pick__good">
              {detail.benefits.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {session.bookNote && <p className="pick__note">{session.bookNote}</p>}
      <div className="pick__actions">
        <a
          className="btn pick__book"
          href={session.bookHref}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            onPick(session.id);
          }}
        >
          Book {session.short ?? session.name} · ${session.price}
        </a>
        <a className="pick__learn" href={session.learnHref}>
          More about this session
        </a>
      </div>
    </li>
  );
}

"use client";

import { GENDER_QUESTION, GENDERS } from "@/lib/session-questions";

/**
 * Step 1 on stretch sessions: the gender question, before the times (the
 * studio's rule, 21 December 2026: women with Biljana, everyone else with Ray,
 * so each client sees only their therapist's free times). The wording is the
 * studio's own, as on Acuity's "Your therapist" form.
 *
 * Buttons, not radios, so one tap moves on and arrow keys never do; no <form>,
 * so the ad pixels on the page don't read the answer.
 */
export function TherapistStep({ onPick }: { onPick: (gender: string) => void }) {
  return (
    <div className="sq tq">
      <h2 className="sq__title">Your therapist</h2>
      <p className="sq__lead">We ask so we can match you with your therapist.</p>
      <div className="sq__q" role="group" aria-labelledby="tq-q">
        <p className="sq__label" id="tq-q">
          {GENDER_QUESTION}
        </p>
        <div className="sq__opts tq__opts">
          {GENDERS.map((g) => (
            <button key={g} type="button" className="sq__opt tq__opt" onClick={() => onPick(g)}>
              <span>{g}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

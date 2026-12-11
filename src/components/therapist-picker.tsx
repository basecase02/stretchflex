"use client";

import { useState } from "react";
import { GENDER_QUESTION, GENDERS, THERAPISTS, type TherapistId } from "@/content/site";

/**
 * The question before the scheduler: the answer decides whose calendar opens.
 *
 * The answer stays on this page. It isn't saved, put in the address or sent
 * anywhere; and because Meta's pixel reads forms and the words on buttons,
 * this is not a <form>, the answers are not buttons, and nothing in the code
 * is named after what they say.
 */
export function TherapistPicker({ onPick }: { onPick: (therapist: TherapistId) => void }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const therapist = GENDERS.find((g) => g.id === answer)?.therapist;

  return (
    <div className="match">
      <fieldset className="match__q">
        <legend className="match__title">{GENDER_QUESTION}</legend>
        <p className="match__note">We ask so we can match you with your therapist.</p>
        <div className="match__options">
          {GENDERS.map(({ id, label }) => (
            <label key={id} className="match__option">
              <input type="radio" name="match" value={id} checked={answer === id} onChange={() => setAnswer(id)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="match__result" aria-live="polite">
        {therapist ? (
          <>
            Your therapist: <strong>{THERAPISTS[therapist].name}</strong>
          </>
        ) : null}
      </p>
      <button type="button" className="btn btn--caps btn--red" disabled={!therapist} onClick={() => therapist && onPick(therapist)}>
        See available times
      </button>
    </div>
  );
}

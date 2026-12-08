"use client";

import { useState } from "react";

/** Where people feel tightest, and what their first Revive Stretch then works on. */
const AREAS = [
  ["Neck", "neck and upper shoulders", "Gentle, supported neck and upper-shoulder stretches, the areas a screen-heavy day loads up most."],
  ["Shoulders", "shoulders and chest", "Opening through the chest and shoulders, with your therapist guiding positions you can’t hold on your own."],
  ["Lower back", "lower back and hips", "Slow, supported work through the lower back and hips, always at an intensity you choose."],
  ["Hips", "hips and glutes", "Deep, guided hip and glute stretches, easing in a little further with each breath."],
  ["Hamstrings", "hamstrings and calves", "Assisted hamstring and calf stretches, often using PNF to ease a little further each round."],
  ["Everything", "what you need most", "Your therapist prioritises what you flag at check-in. For whole-body work, ask about the 45-minute Prime or 60-minute Ultimate."],
] as const;

/**
 * "Your 30 minutes": tap where you feel tightest and the middle step of the
 * session changes to match. Nothing is saved or sent. Hips is chosen first,
 * so the page reads well before anyone taps.
 */
export function AreaPicker() {
  const [picked, setPicked] = useState(3);
  const [, focus, detail] = AREAS[picked];
  return (
    <div className="io-pick">
      <div>
        <p className="io-pre io-pre--light">What’s included</p>
        <h2 className="display io-h2">
          Your 30 <span className="hand">minutes</span>
        </h2>
        <p className="io-pick__lead">Tap where you feel tightest and see what your first Revive Stretch looks like.</p>
        <div className="io-chips" role="group" aria-label="Where do you feel tight?">
          {AREAS.map(([label], i) => (
            <button key={label} type="button" className="io-chip" aria-pressed={i === picked} onClick={() => setPicked(i)}>
              {label}
            </button>
          ))}
        </div>
        <p className="io-small">You’ll tell your therapist all of this at check-in. Nothing here is saved or sent.</p>
      </div>
      <div className="io-slip" aria-live="polite">
        <div className="io-slip__head">
          <span>The Revive Stretch</span>
          <span>30 min · one-on-one</span>
        </div>
        <div className="io-step">
          <div className="io-num">1</div>
          <div>
            <small>0 to 5 min</small>
            <h3 className="display">Check in</h3>
            <p>A relaxed chat about how you spend your days, what you train and anything to work around, then a quick look at how you move.</p>
          </div>
        </div>
        <div className="io-step">
          <div className="io-num">2</div>
          <div>
            <small>5 to 27 min</small>
            <h3 className="display">
              Relax and stretch: <span className="io-focus">{focus}</span>
            </h3>
            <p>{detail} Fully clothed on a padded table. You set the intensity.</p>
          </div>
        </div>
        <div className="io-step">
          <div className="io-num">3</div>
          <div>
            <small>27 to 30 min</small>
            <h3 className="display">Leave with a plan</h3>
            <p>One or two simple stretches for your desk or warm-up, and an honest view of what would help most from here.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

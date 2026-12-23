/**
 * What a session is like, in a few lines, for the session tiles on the booking
 * page (src/components/session-picker.tsx): what happens in it, and what it is
 * good for. Every line is taken from the session's own page on this site
 * (src/content/pages/*), so the booking page never promises more than they do.
 */
export type SessionDetail = {
  /** What happens, in order: short phrases. */
  steps: string[];
  /** What it is good for: short phrases. */
  benefits: string[];
};

export const SESSION_DETAILS: Record<string, SessionDetail> = {
  // the-revive-stretch-session.ts
  "revive-stretch": {
    steps: [
      "A quick check-in on what feels tight",
      "Your therapist moves you through targeted stretches you can't reach on your own",
      "One or two simple stretches to keep it going at home",
    ],
    benefits: ["Release tension in your neck, shoulders, hips and back", "Move more freely", "Fits into a lunch break"],
  },
  // the-prime-mobility-stretch-session.ts
  "prime-mobility-stretch": {
    steps: [
      "Your therapist checks how your hips, spine and shoulders move",
      "Deeper assisted stretches with controlled movement",
      "Simple stretches to keep it going at home",
    ],
    benefits: ["A fuller range through your hips, back and shoulders", "Time to ease stubborn tightness", "A regular reset if you train hard"],
  },
  // the-ultimate-stretch.ts
  "ultimate-stretch": {
    steps: [
      "A check-in on your goals, tight spots and any injuries",
      "A guided sequence through every major muscle group",
      "Simple stretches to keep it going",
    ],
    benefits: ["Full-body flexibility", "Time to ease long-held tension", "A full hour to switch off"],
  },
  // photobiotic-assisted-stretching.ts
  "photobiotic-44": {
    steps: ["7 minutes of red and near-infrared light", "A 30-minute assisted stretch", "7 more minutes of light to finish"],
    benefits: ["Maximum effect in under an hour", "A gentle warmth, not sauna heat", "For busy professionals"],
  },
  "photobiotic-59": {
    steps: ["7 minutes of red and near-infrared light", "A 45-minute assisted stretch", "7 more minutes of light to finish"],
    benefits: ["Time to work through several areas", "A gentle warmth, not sauna heat", "Our most popular light session"],
  },
  "photobiotic-74": {
    steps: ["7 minutes of red and near-infrared light", "A 60-minute full-body assisted stretch", "7 more minutes of light to finish"],
    benefits: ["The complete experience, head to toe", "A gentle warmth, not sauna heat", "A calm finish before you head back to your day"],
  },
  // de-compression-recovery-stack.ts
  "de-compression-recovery-stack": {
    steps: [
      "Get comfortable, reclined, while your therapist fits the compression sleeves",
      "Compression and vagus nerve stimulation, with guided breathing",
      "Head back to your day",
    ],
    benefits: ["Lighter, fresher legs after training or long days", "20 minutes to properly switch off", "Pairs well with a stretch"],
  },
  // red-light-therapy-perth.ts
  "led-red-light-therapy": {
    steps: ["Relax between two light panels in a private room", "Two 7-minute light windows while you unwind", "Straight back to your day"],
    benefits: ["Nine wavelength bands, front and back at once", "A gentle warmth", "Nothing to recover from"],
  },
};

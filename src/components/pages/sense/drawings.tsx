/*
 * The small drawings on the Sense Dhara Dhevi page. All decoration: every
 * one is hidden from screen readers.
 */

/** Perth from the river: the CBD towers and the Bell Tower. */
export function PerthSkyline() {
  return (
    <svg className="sn-place" viewBox="0 0 240 132" aria-hidden="true">
      <g fill="currentColor">
        <path d="M8 120V82h20v38zM32 120V58h16v62zM52 120V30l7-6V6h3v18l8 6v90zM74 120V44l20-13v89zM98 120V66h20v54zM122 120V88h14v32z" />
        {/* The Bell Tower: two sails around a spire. */}
        <path d="M166 120c-8-22-8-44 2-64 1 22 2 43 6 64zM188 120c8-22 8-44-2-64-1 22-2 43-6 64zM175.6 120 176 22h2l.4 98z" />
        <path d="M200 120V96h12v24zM216 120v-17h16v17z" />
      </g>
      <path d="M2 127c10-5 20-5 30 0s20 5 30 0 20-5 30 0 20 5 30 0 20-5 30 0 20 5 30 0 20-5 30 0 18 4 26 1" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Chiang Mai: a Lanna temple hall with its stacked roofs, and a chedi beside it. */
export function LannaTemple() {
  return (
    <svg className="sn-place" viewBox="0 0 240 132" aria-hidden="true">
      <g fill="currentColor">
        {/* Three roofs, each sweeping up at its ends. */}
        <path d="M92 8c1.6 9 1 14 .4 18 8 13 18 22 31 28-1.8-3-2.2-6-1.2-9 2.6 6 5.8 10.600 10 13.600-5 1.400-10 1.200-15-.6H66.800c-5 1.800-10 2-15 .6 4.200-3 7.400-7.600 10-13.600 1 3 .6 6-1.200 9 13-6 23-15 31-28-.6-4-1.200-9 .4-18z" />
        <path d="M60 62h64c8 8 17 13.600 28 17-1.600-3-1.800-6-.8-9 2.800 6.400 6.200 11 10.800 14-6 1.400-12 1-18-1H40c-6 2-12 2.400-18 1 4.600-3 8-7.600 10.800-14 1 3 .8 6-.8 9 11-3.400 20-9 28-17z" />
        <path d="M38 88h108v7H38z" />
        <path d="M44 98h8v22h-8zM62 98h8v22h-8zM114 98h8v22h-8zM132 98h8v22h-8zM80 120v-14c0-7 5-12 12-12s12 5 12 12v14z" />
        {/* The chedi. */}
        <path d="M198 14c1.600 12 2.600 24 5 34 4 4 5 8 5 12 8 8 12 17 12 30h-44c0-13 4-22 12-30 0-4 1-8 5-12 2.400-10 3.400-22 5-34zM172 93h52v8h-52zM166 104h64v7h-64zM160 114h76v6h-76z" />
      </g>
      <path d="M8 127h226" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** A paper plane, halfway there. */
export function PaperPlane() {
  return (
    <svg className="sn-plane" viewBox="0 0 120 100" aria-hidden="true">
      <path d="M6 46 114 6 78 94 52 62z" fill="#fff" />
      <path d="M52 62 114 6 44 54z" fill="#c9dcec" />
      <path d="m44 54 8 8-3 25z" fill="#8fb0c9" />
      <path d="m52 62 9 11-12 14z" fill="#e6eff8" />
    </svg>
  );
}

/**
 * A pool seen from above: rings spreading off-centre, as in Sense's own mark.
 * Each pool has its own colours (styles/sense.css).
 */
export function Pool({ id }: { id: string }) {
  return (
    <svg className={`sn-pool sn-pool--${id}`} viewBox="0 0 200 200" aria-hidden="true">
      <circle className="sn-pool__water" cx="100" cy="100" r="98" />
      <g fill="none" className="sn-pool__rings">
        <path d="M44 128C28 92 58 42 106 36c44-5 66 28 52 66-13 36-48 58-76 54-18-2-31-12-38-28z" strokeWidth="5" />
        <path d="M62 120c-9-26 12-58 45-63 31-4 46 19 37 45-9 26-33 42-54 39-13-2-23-9-28-21z" strokeWidth="4" />
        <path d="M78 112c-5-16 9-34 28-37 18-2 27 11 22 26-5 16-20 25-32 23-8-1-15-5-18-12z" strokeWidth="6" />
      </g>
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { PHONE, type Session } from "@/content/site";

const PERTH = "Australia/Perth";

/** A week a member can book in, Monday to Sunday (Perth), as api/gift/membership.ts (memberView) sends it. */
export type Week = {
  from: string;
  to: string;
  name: string;
  label: string;
  /** The days the membership is on hold (nothing is booked for them); `onHold`: every day still to come is one; `resume`: the day payments, and booking, start again. */
  held?: string[];
  onHold?: boolean;
  resume?: string;
};

const noon = (day: string) => new Date(`${day}T12:00:00+08:00`);
export const dayPart = (day: string, options: Intl.DateTimeFormatOptions) => noon(day).toLocaleDateString("en-AU", { timeZone: PERTH, ...options });
/** Acuity writes times as 2026-12-15T09:00:00+0800. */
const clock = (time: string) => new Date(time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")).toLocaleTimeString("en-AU", { timeZone: PERTH, hour: "numeric", minute: "2-digit" });
/** The seven days of a week, from its Monday. */
export const daysOf = (from: string) =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
/** The week a day is in. */
export const weekOfDay = (day: string, name = "That week"): Week => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const days = daysOf(d.toISOString().slice(0, 10));
  return { from: days[0], to: days[6], name, label: `${dayPart(days[0], { weekday: "long", day: "numeric", month: "long" })} to ${dayPart(days[6], { weekday: "long", day: "numeric", month: "long" })}` };
};

/**
 * The time picker a member books with: only the days of the week (or two) open to them, Monday
 * to Sunday, each a button, and the free times of the day chosen. The days and times are read
 * the way the booking page's calendar reads them (/api/gift/book-days and book-times), so they
 * are the same ones. The server keeps the rule itself (memberBook, memberMove).
 */
export function WeekTimes({
  session, therapist, weeks, today, startDay, onTime, onFail,
}: {
  session: Session;
  /** On stretch sessions, the therapist from the gender question: only their free times are shown. */
  therapist?: string;
  weeks: Week[];
  /** Today in Perth (yyyy-mm-dd): earlier days can't be chosen. */
  today: string;
  /** The day to open on, if it is free. */
  startDay?: string;
  onTime: (time: string) => void;
  onFail: () => void;
}) {
  const who = therapist ? `&c=${encodeURIComponent(therapist)}` : "";
  const [open, setOpen] = useState<string[] | null>(null);
  const [day, setDay] = useState("");
  const [times, setTimes] = useState<string[] | null>(null);
  const timesRef = useRef<HTMLDivElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  const span = weeks.map((w) => `${w.from} ${w.to}`).join(",");

  useEffect(() => {
    let stopped = false;
    const days = weeks.flatMap((w) => daysOf(w.from).filter((d) => !w.held?.includes(d))).filter((d) => d >= today);
    const months = [...new Set(days.map((d) => d.slice(0, 7)))];
    setOpen(null);
    Promise.all(
      months.map((m) =>
        fetch(`/api/gift/book-days?s=${session.id}&m=${m}${who}`)
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error("days"))))
          .then((data: { days?: string[] }) => data.days ?? []),
      ),
    )
      .then((all) => {
        if (stopped) return;
        const free = all.flat().filter((d) => days.includes(d)).sort();
        setOpen(free);
        setDay(startDay && free.includes(startDay) ? startDay : free[0] ?? "");
      })
      .catch(() => !stopped && fail.current());
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, who, span, today]);

  useEffect(() => {
    if (!day) return setTimes(null);
    let stopped = false;
    setTimes(null);
    fetch(`/api/gift/book-times?s=${session.id}&d=${day}${who}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("times"))))
      .then((data: { times?: string[] }) => !stopped && setTimes(data.times ?? []))
      .catch(() => !stopped && (setTimes([]), fail.current()));
    return () => {
      stopped = true;
    };
  }, [day, session.id, who]);

  const pickDay = (d: string) => {
    setDay(d);
    requestAnimationFrame(() => {
      const box = timesRef.current?.getBoundingClientRect();
      if (box && box.top > window.innerHeight - 140) window.scrollBy({ top: box.top - window.innerHeight / 3, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };

  return (
    <div className="bf wk">
      <h2 className="pick__title">Choose a day and time</h2>
      {weeks.map((w) => (
        <div key={w.from} className="wk__week">
          <p className="wk__name">
            <strong>{w.name}</strong>
            <span>{w.label}</span>
          </p>
          <div className="wk__days" role="group" aria-label={`${w.name}: ${w.label}`} aria-busy={open === null}>
            {daysOf(w.from).map((d) => {
              const free = Boolean(open?.includes(d));
              return (
                <button
                  key={d}
                  type="button"
                  className={`wk__day${free ? " is-open" : ""}${d === day ? " is-on" : ""}${d === today ? " is-today" : ""}`}
                  disabled={!free}
                  aria-pressed={d === day}
                  aria-label={`${dayPart(d, { weekday: "long", day: "numeric", month: "long" })}${free ? "" : d < today ? ", past" : w.held?.includes(d) ? ", on hold" : ", no free times"}`}
                  onClick={() => pickDay(d)}
                >
                  <span>{dayPart(d, { weekday: "short" })}</span>
                  <strong>{dayPart(d, { day: "numeric" })}</strong>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="wk__times" ref={timesRef} aria-live="polite">
        {open === null ? (
          <div className="bf__wait" aria-hidden="true" />
        ) : !day ? (
          <p className="bf__lead">
            No free times left {weeks.length > 1 ? "in these weeks" : weeks[0]?.name.toLowerCase() ?? "this week"}. Call us on <a href={PHONE.href}>{PHONE.label}</a> and we’ll fit you in.
          </p>
        ) : (
          <>
            <p className="cal__date">
              {dayPart(day, { weekday: "long", day: "numeric", month: "long" })}
              <span>Perth time</span>
            </p>
            {times === null ? (
              <div className="bf__wait" aria-hidden="true" />
            ) : times.length === 0 ? (
              <p className="bf__lead">No times left on this day. Please choose another.</p>
            ) : (
              <div className="bf__times">
                {times.map((t) => (
                  <button key={t} type="button" className="bf__time" onClick={() => onTime(t)}>
                    {clock(t)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { driveTo, PARKS, walkFrom } from "@/content/parking";

type Sort = "" | "price" | "walk";

const SORTS: { key: Sort; label: string }[] = [
  { key: "", label: "Our picks" },
  { key: "price", label: "Lowest price" },
  { key: "walk", label: "Shortest walk" },
];

/**
 * The car parks: "Show first" puts the cheapest or the nearest on top. Laptops
 * show every card in full. Phones show one line per car park (name, 2-hour
 * price, walk) and open the rest on a tap; a price tapped on the map opens
 * its car park.
 */
export function ParkList() {
  const [sort, setSort] = useState<Sort>("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1);
      if (PARKS.some((p) => p.id === id)) setOpen(id);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const parks = sort ? [...PARKS].sort((a, b) => a[sort] - b[sort] || a.price - b.price) : PARKS;

  return (
    <>
      <div className="pk-sort" role="group" aria-label="Sort car parks">
        <b>Show first:</b>
        {SORTS.map(({ key, label }) => (
          <button type="button" key={label} aria-pressed={sort === key} onClick={() => setSort(key)}>
            {label}
          </button>
        ))}
      </div>
      <ul className="pk-cards">
        {parks.map((p) => {
          const shown = open === p.id;
          return (
            <li className="pk-card" id={p.id} key={p.id} data-open={shown || undefined}>
              <p className="pk-card__tag">{p.tag}</p>
              <h3 className="pk-card__name">{p.name}</h3>
              <dl className="pk-card__nums">
                <div>
                  <dt>1 hour</dt>
                  <dd>{p.hour}</dd>
                </div>
                <div>
                  <dt>2 hours</dt>
                  <dd>{p.two}</dd>
                </div>
                <div>
                  <dt>Walk</dt>
                  <dd>
                    {p.minutes}
                    <small> min</small>
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                className="pk-card__toggle"
                aria-expanded={shown}
                aria-controls={`${p.id}-more`}
                aria-label={`Details for ${p.name}`}
                onClick={() => setOpen(shown ? null : p.id)}
              >
                <span className="pk-card__plus" aria-hidden="true" />
              </button>
              <div className="pk-card__more" id={`${p.id}-more`}>
                <p>
                  <b>Where:</b> {p.where}
                </p>
                <p>
                  <b>More rates:</b> {p.rates}
                </p>
                <p>
                  <b>Good to know:</b> {p.know}
                </p>
                <div className="pk-card__go">
                  <a className="btn hm-btn" target="_blank" rel="noopener" href={driveTo(p.place)}>
                    Drive there<span className="sr-only"> to {p.name}</span>
                  </a>
                  <a className="btn hm-btn hm-btn--quiet" target="_blank" rel="noopener" href={walkFrom(p.place)}>
                    Walk to us<span className="sr-only"> from {p.name}</span>
                  </a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

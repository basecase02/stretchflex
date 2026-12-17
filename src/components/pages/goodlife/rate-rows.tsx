"use client";

import { useEffect, useState } from "react";
import { FIRST_SESSION_OFF, MEMBER_OFF, dollars, priceAfter, type RateGroup } from "@/content/goodlife";

/**
 * The rows of "See what you'll pay", one table body for each group of
 * sessions, under its name. They open with the site's own prices
 * (in the page as it is built, so search engines read them), then ask the
 * booking system for today's standard prices (Acuity, through
 * GET /api/gift/prices) and show those. Both member prices are worked out
 * here from whichever standard price is showing.
 */
export function RateRows({ groups }: { groups: RateGroup[] }) {
  const [live, setLive] = useState<Record<string, number>>({});

  useEffect(() => {
    let gone = false;
    fetch("/api/gift/prices")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!gone && data && typeof data.prices === "object" && data.prices) setLive(data.prices);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);

  return (
    <>
      {groups.map((group) => (
        <tbody key={group.id}>
          <tr className="glx-table__group">
            <th scope="rowgroup" colSpan={3}>
              {group.title}
            </th>
            {/* Carries the member column's tint past the group's name. */}
            <td className="glx-table__member" />
          </tr>
          {group.rates.map((rate) => {
            const standard = Number(live[rate.id]) > 0 ? Number(live[rate.id]) : rate.standard;
            return (
              <tr key={rate.id}>
                <th scope="row">
                  <span className="glx-table__name">{rate.name}</span>
                  <span className="glx-table__meta">
                    {rate.minutes} min
                    {rate.note ? <em>{rate.note}</em> : null}
                  </span>
                </th>
                <td data-label="Standard" className="glx-table__was">
                  <s>{dollars(standard)}</s>
                </td>
                <td data-label="First session" className="glx-table__first">
                  {dollars(priceAfter(standard, FIRST_SESSION_OFF))}
                </td>
                <td data-label="Every visit after" className="glx-table__member">
                  {dollars(priceAfter(standard, MEMBER_OFF))}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </>
  );
}

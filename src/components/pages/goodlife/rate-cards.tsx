"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { FIRST_SESSION_OFF, MEMBER_OFF, dollars, priceAfter, type RateGroup } from "@/content/goodlife";

/**
 * "See what you'll pay": one card for each group of sessions, a studio photo
 * that shows what the group is beside its sessions and their prices. They open
 * with the site's own prices (in the page as it is built, so search engines
 * read them), then ask the booking system for today's standard prices (Acuity,
 * through GET /api/gift/prices) and show those. Both member prices are worked
 * out here from whichever standard price is showing.
 */
export function RateCards({ groups }: { groups: RateGroup[] }) {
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
    <div className="glx-groups">
      {groups.map((group) => (
        <article className="glx-group" key={group.id}>
          <div className="glx-group__pic">
            <Image src={group.photo.src} alt={group.photo.alt} fill sizes="(min-width: 900px) 30vw, 100vw" style={{ objectPosition: group.photo.position }} />
            <h3 className="display glx-group__title" id={`rates-${group.id}`}>
              {group.title}
            </h3>
          </div>

          <table className="glx-table" aria-labelledby={`rates-${group.id}`}>
            <thead>
              <tr>
                <th scope="col">Session</th>
                <th scope="col">Standard</th>
                <th scope="col">
                  First session <span>{FIRST_SESSION_OFF}% off</span>
                </th>
                <th scope="col" className="glx-table__member">
                  Every visit after <span>{MEMBER_OFF}% off</span>
                </th>
              </tr>
            </thead>
            <tbody>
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
                      <span className="glx-table__lead">{rate.lead}</span>
                    </th>
                    <td className="glx-table__was" data-label="Standard">
                      <s>{dollars(standard)}</s>
                    </td>
                    <td className="glx-table__first" data-label="First session" data-off={`${FIRST_SESSION_OFF}% off`}>
                      {dollars(priceAfter(standard, FIRST_SESSION_OFF))}
                    </td>
                    <td className="glx-table__member" data-label="Every visit after" data-off={`${MEMBER_OFF}% off`}>
                      {dollars(priceAfter(standard, MEMBER_OFF))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </article>
      ))}
    </div>
  );
}

import { SessionTabs, type SessionGroupView } from "@/components/session-tabs";
import { SessionFinder } from "@/components/session-finder";
import { SESSION_PHOTOS } from "@/content/session-photos";
import { SESSION_GROUPS, SESSIONS, SESSIONS_TITLE, type Session } from "@/content/site";

/**
 * The homepage's sessions cards (photos, filters) and its finder, filled with the
 * packages overview page's own card text: its prices ("$65.00"), its session
 * labels ("30 minute session"), its lists and only its "Learn More" buttons.
 */
export function OverviewSessions({ sessions }: { sessions: (Session & { group: string })[] }) {
  const groups: SessionGroupView[] = SESSION_GROUPS.map((group) => ({
    id: group.id,
    tab: group.tab,
    title: group.title,
    sessions: sessions.filter((session) => session.group === group.id),
  }));
  return (
    <>
      <section className="sessions hm-sessions" id="packages">
        <div className="wrap">
          <h2 className="hm-title">{SESSIONS_TITLE}</h2>
          <SessionTabs groups={groups} maxPoints={3} photos={SESSION_PHOTOS} />
        </div>
      </section>
      {/* The finder books straight from SESSIONS (these cards only link to "Learn More"). */}
      <section className="hm-help">
        <div className="wrap">
          <SessionFinder
            sessions={SESSIONS.map(({ id, name, duration, price, lead, learnHref, bookHref }) => ({ id, name, duration, price, lead, learnHref, bookHref }))}
          />
        </div>
      </section>
    </>
  );
}

/** Server-only: reads everything the dashboard needs (windowed, capped) and builds the view model. */
import { buildAnalytics, candidateIds, type AnalyticsView } from "./build";
import {
  PEOPLE_LOOKUP_CAP,
  readAi,
  readAiBudget,
  readAssumptionState,
  readEvents,
  readPassCounts,
  readPayments,
  readPeople,
  readSignups,
  readUsage,
} from "./read";

export async function loadAnalytics(now: Date = new Date()): Promise<AnalyticsView> {
  const [assumptions, payments, signups, passes, events, usage, ai, aiBudget] = await Promise.all([
    readAssumptionState(),
    readPayments(now),
    readSignups(now),
    readPassCounts(now),
    readEvents(now),
    readUsage(now),
    readAi(now),
    readAiBudget(),
  ]);
  const ids =
    ai.kind === "ok"
      ? candidateIds(ai.value.rows, payments.kind === "ok" ? payments.value.rows : [], now, PEOPLE_LOOKUP_CAP)
      : [];
  const people = await readPeople(ids, now);
  return buildAnalytics({ assumptions, payments, signups, passes, events, usage, ai, people, aiBudget }, now);
}

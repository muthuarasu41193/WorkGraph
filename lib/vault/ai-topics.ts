/**
 * How a person is doing by topic, from their own activity only: points covered and missed in
 * evaluated answers, and questions they marked to revise. No topic is rated before three answers.
 */
const MIN_ANSWERS = 3;
const RECENT = 3;
const STRONG = 0.75;
const PASSING = 0.5;

export type TopicRating = "Needs practice" | "Improving" | "Strong" | "Not enough practice yet";

export type TopicResult = { topic: string; covered: number; missed: number; createdAt: string };

export type TopicStrength = {
  topic: string;
  rating: TopicRating;
  /** Evaluated answers in total. */
  answers: number;
  /** Points over the last few of them. */
  covered: number;
  points: number;
  toRevise: number;
};

const ORDER: TopicRating[] = ["Needs practice", "Improving", "Not enough practice yet", "Strong"];

const coveredOf = (rows: TopicResult[]) => rows.reduce((sum, row) => sum + row.covered, 0);
const pointsOf = (rows: TopicResult[]) => rows.reduce((sum, row) => sum + row.covered + row.missed, 0);
const share = (rows: TopicResult[]) => coveredOf(rows) / pointsOf(rows);

function rate(rows: TopicResult[]): TopicRating {
  if (rows.length < MIN_ANSWERS) return "Not enough practice yet";
  const recent = share(rows.slice(-RECENT));
  const earlier = rows.slice(0, -RECENT);
  if (recent >= STRONG) return "Strong";
  if (recent >= PASSING || (earlier.length > 0 && recent > share(earlier))) return "Improving";
  return "Needs practice";
}

export function topicStrengths(
  results: TopicResult[],
  revise: { topic: string; toRevise: number }[],
): TopicStrength[] {
  const byTopic = new Map<string, TopicResult[]>();
  for (const result of [...results].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
    if (!result.topic || result.covered + result.missed === 0) continue;
    byTopic.set(result.topic, [...(byTopic.get(result.topic) ?? []), result]);
  }
  const marked = new Map(revise.map(({ topic, toRevise }) => [topic, toRevise]));
  return [...new Set([...byTopic.keys(), ...marked.keys()])]
    .map((topic) => {
      const rows = byTopic.get(topic) ?? [];
      const recent = rows.slice(-RECENT);
      return {
        topic,
        rating: rate(rows),
        answers: rows.length,
        covered: coveredOf(recent),
        points: pointsOf(recent),
        toRevise: marked.get(topic) ?? 0,
      };
    })
    .sort((a, b) => ORDER.indexOf(a.rating) - ORDER.indexOf(b.rating) || a.topic.localeCompare(b.topic));
}

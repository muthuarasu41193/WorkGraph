"use client";

import type { PublishField, PublishProblem } from "@/lib/vault/required-fields";

const FIELD_LABELS: Record<PublishField, string> = {
  company: "Company",
  interviewDate: "Interview month",
  difficulty: "Difficulty",
  interviewMode: "How the interview was held",
  city: "City",
  role: "Job role",
  experienceYears: "Years of experience",
  result: "Outcome",
  skills: "Skills",
  processWeeks: "Weeks to result",
  rounds: "Rounds",
  summary: "Free summary",
  price: "Price",
  agreement: "Seller agreement",
};

/** What still stops the guide being published. Each line goes to its field. */
export function MissingList(props: { problems: PublishProblem[]; onJump: (problem: PublishProblem) => void }) {
  return (
    <div id="missing-list" className="border-t pt-3" aria-live="polite">
      {props.problems.length === 0 ? (
        <p className="text-sm text-muted-foreground">Everything required is filled in.</p>
      ) : (
        <>
          <p className="text-sm font-medium">Still needed to publish</p>
          <ul className="mt-1">
            {props.problems.map((problem) => (
              <li key={`${problem.field}-${problem.at ?? ""}-${problem.message}`}>
                <button
                  type="button"
                  className="min-h-11 text-left text-sm text-muted-foreground focus-visible:outline-2"
                  onClick={() => props.onJump(problem)}
                >
                  <span className="text-brand underline">{FIELD_LABELS[problem.field]}</span>: {problem.message}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

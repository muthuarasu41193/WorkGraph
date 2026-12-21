import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MAX_PLAN_DAYS,
  MAX_TASKS_PER_DAY,
  buildCountdown,
  indiaToday,
  resolveInterviewDate,
  resumeGaps,
  studyDates,
  type CountdownInput,
} from "../countdown.ts";

const TODAY = "2026-12-21";

function input(partial: Partial<CountdownInput> = {}): CountdownInput {
  return {
    today: TODAY,
    interviewDate: "2026-12-28",
    gaps: ["Kubernetes", "Kafka"],
    covered: ["Python", "SQL"],
    resumeKnown: true,
    rounds: [{ id: "r1", round: "Coding", text: "Skim what this coding usually covers." }],
    questions: [{ id: "q1", title: "Reverse a linked list", round: "Coding", label: "Practice", href: "/interview-vault/questions/q1" }],
    ...partial,
  };
}

const tasksOf = (plan: ReturnType<typeof buildCountdown>) => plan.days.flatMap((day) => day.tasks);

describe("indiaToday", () => {
  it("uses the Indian calendar day, not the server's", () => {
    assert.equal(indiaToday(new Date("2026-12-21T20:00:00Z")), "2026-12-22");
  });
});

describe("resolveInterviewDate", () => {
  const row = { status: "interview" as const, next_step: "Interview", next_step_date: "2026-12-28" };

  it("prefers a valid date from the address", () => {
    assert.deepEqual(resolveInterviewDate({ today: TODAY, requested: "2026-12-30", row }), { date: "2026-12-30", source: "chosen" });
  });

  it("uses the tracker date", () => {
    assert.deepEqual(resolveInterviewDate({ today: TODAY, row }), { date: "2026-12-28", source: "tracker" });
  });

  it("flags the automatic follow-up date", () => {
    const followUp = { status: "applied" as const, next_step: "Follow up", next_step_date: "2026-12-28" };
    assert.equal(resolveInterviewDate({ today: TODAY, row: followUp }).source, "follow_up");
  });

  it("assumes a week when the date is missing, past or nonsense", () => {
    for (const requested of ["2026-02-31", "2026-12-20", "2031-01-01", "soon", undefined]) {
      const past = { ...row, next_step_date: "2026-12-01" };
      assert.deepEqual(resolveInterviewDate({ today: TODAY, requested, row: past }), { date: "2026-12-28", source: "assumed" });
    }
  });
});

describe("resumeGaps", () => {
  it("splits wanted skills by what the resume shows", () => {
    const result = resumeGaps({
      skills: [{ name: "Python", source: "job_description" }, { name: "Kafka", source: "job_description" }, { name: "Git", source: "role_focus" }],
      resumeSkills: ["python"],
    });
    assert.deepEqual(result, { resumeKnown: true, gaps: ["Kafka"], covered: ["Python"] });
  });

  it("claims no gaps without a resume", () => {
    const result = resumeGaps({ skills: [{ name: "Python", source: "role_focus" }], resumeSkills: [] });
    assert.deepEqual(result, { resumeKnown: false, gaps: [], covered: ["Python"] });
  });
});

describe("studyDates", () => {
  it("runs from today to the day before the interview", () => {
    assert.deepEqual(studyDates(TODAY, "2026-12-24"), ["2026-12-21", "2026-12-22", "2026-12-23"]);
  });

  it("is today alone on the interview day", () => {
    assert.deepEqual(studyDates(TODAY, TODAY), [TODAY]);
  });

  it("spreads a long wait over a capped number of days, keeping both ends", () => {
    const dates = studyDates(TODAY, "2027-03-01");
    assert.equal(dates.length, MAX_PLAN_DAYS);
    assert.equal(dates[0], TODAY);
    assert.equal(dates.at(-1), "2027-02-28");
    assert.equal(new Set(dates).size, MAX_PLAN_DAYS);
  });
});

describe("buildCountdown", () => {
  it("puts resume gaps first and review last", () => {
    const plan = buildCountdown(input());
    assert.equal(plan.daysLeft, 7);
    assert.equal(plan.days.length, 7);
    assert.equal(plan.days[0].tasks[0].kind, "gap");
    assert.ok(plan.days.at(-1)!.tasks.every((task) => task.kind === "review"));
    assert.ok(tasksOf(plan).some((task) => task.href === "/interview-vault/questions/q1" && task.tag === "Practice"));
  });

  it("never leaves a day empty or overfilled", () => {
    const many = Array.from({ length: 40 }, (_, i) => `Skill ${i}`);
    for (const interviewDate of ["2026-12-21", "2026-12-22", "2026-12-23", "2027-01-20"]) {
      const plan = buildCountdown(input({ interviewDate, gaps: many, covered: many }));
      for (const day of plan.days) {
        assert.ok(day.tasks.length >= 1 && day.tasks.length <= MAX_TASKS_PER_DAY, `${interviewDate} ${day.date}`);
      }
    }
  });

  it("keeps the first gap when there is only one day", () => {
    const plan = buildCountdown(input({ interviewDate: "2026-12-22" }));
    assert.equal(plan.days.length, 1);
    assert.equal(plan.days[0].tasks[0].kind, "gap");
    assert.ok(plan.days[0].tasks.some((task) => task.kind === "review"));
  });

  it("asks about each round once and leaves the general lines out", () => {
    const rounds = ["Coding", "Coding", "General"].map((round, i) => ({ id: `r${i}`, round, text: `${round} ${i}` }));
    const texts = tasksOf(buildCountdown(input({ rounds }))).filter((task) => task.kind === "round").map((task) => task.text);
    assert.deepEqual(texts, ["Coding 0"]);
  });

  it("does not claim experience when there is no resume", () => {
    const plan = buildCountdown(input({ resumeKnown: false, gaps: [] }));
    assert.ok(tasksOf(plan).some((task) => task.text.startsWith("Revise Python")));
    assert.ok(!tasksOf(plan).some((task) => task.text.includes("your work with")));
  });

  it("gives unique task ids", () => {
    const ids = tasksOf(buildCountdown(input({ interviewDate: "2027-01-10" }))).map((task) => task.id);
    assert.equal(new Set(ids).size, ids.length);
  });
});

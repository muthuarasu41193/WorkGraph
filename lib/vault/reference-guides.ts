/**
 * Example guides written by WorkGraph. Employers are invented. They are never sold,
 * rated or counted with real guides, and every place that shows one shows the notice.
 */

export const REFERENCE_NOTICE =
  "Reference only. WorkGraph wrote this as an example. It is not a real person's interview.";

export type ReferenceRound = {
  readonly name: string;
  readonly detail: string;
  readonly questions: readonly string[];
};

export type ReferenceGuide = {
  readonly slug: string;
  readonly role: string;
  readonly level: string;
  readonly employer: string;
  readonly summary: string;
  readonly skills: readonly string[];
  readonly rounds: readonly ReferenceRound[];
  readonly prepare: readonly string[];
  readonly tip: string;
};

export const REFERENCE_GUIDES: readonly ReferenceGuide[] = [
  {
    slug: "backend-engineer",
    role: "Backend Software Engineer",
    level: "Mid-level",
    employer: "Fictional payments company",
    summary: "Three rounds centred on correctness: what happens when a request is repeated or a server dies.",
    skills: ["Coding", "System design", "Reliability"],
    rounds: [
      {
        name: "Coding",
        detail: "One problem, built up in steps over 60 minutes.",
        questions: [
          "Write a rate limiter that allows 100 requests a minute for each user.",
          "What breaks when this runs on two servers, and how would you fix it?",
        ],
      },
      {
        name: "System design",
        detail: "A whiteboard session about a money ledger.",
        questions: [
          "Design a ledger that must never lose or double-count an entry.",
          "A client retries a payment after a timeout. How do you charge only once?",
        ],
      },
      {
        name: "Team conversation",
        detail: "Past work, with follow-ups on your own decisions.",
        questions: [
          "Tell us about a production fault you caused or fixed.",
          "When did you push back on a deadline, and what happened?",
        ],
      },
    ],
    prepare: [
      "Practise idempotency keys and database transactions out loud.",
      "Draw the failure cases before the happy path is finished.",
      "Pick two incidents from your own work and know the numbers.",
    ],
    tip: "Raise failure before the interviewer does.",
  },
  {
    slug: "frontend-engineer",
    role: "Frontend Engineer",
    level: "Mid-level",
    employer: "Fictional booking company",
    summary: "A build exercise, a browser round and a design talk. Accessibility is marked, not treated as extra.",
    skills: ["JavaScript", "React", "Accessibility"],
    rounds: [
      {
        name: "Build exercise",
        detail: "A small component in your own editor, 75 minutes.",
        questions: [
          "Build a search box that suggests results as the user types.",
          "Make it work with a keyboard and a screen reader.",
        ],
      },
      {
        name: "Browser and JavaScript",
        detail: "Questions about what the browser does.",
        questions: [
          "Two responses arrive out of order. How do you show the right one?",
          "A list of 10,000 rows scrolls badly. What do you check first?",
        ],
      },
      {
        name: "Design conversation",
        detail: "How you would structure a larger feature.",
        questions: [
          "Where should the state for a three-step booking form live?",
          "What do users see while data loads, and when it fails?",
        ],
      },
    ],
    prepare: [
      "Build a combobox once from scratch, including arrow keys and Escape.",
      "Revise the event loop, rendering and request cancellation.",
      "Practise explaining a trade-off in two sentences.",
    ],
    tip: "Handle the empty, loading and error states without being asked.",
  },
  {
    slug: "data-engineer",
    role: "Data Engineer",
    level: "Mid-level",
    employer: "Fictional logistics company",
    summary: "SQL first, then a pipeline design where late and duplicate records are the real subject.",
    skills: ["SQL", "Pipelines", "Data quality"],
    rounds: [
      {
        name: "SQL",
        detail: "Live queries against two small tables.",
        questions: [
          "Find each customer's most recent order and its total.",
          "The query is slow at 500 million rows. What do you change?",
        ],
      },
      {
        name: "Pipeline design",
        detail: "Delivery events from many devices into a daily report.",
        questions: [
          "Events arrive two days late. How does yesterday's report get corrected?",
          "The same event is sent twice. Where do you remove it?",
        ],
      },
      {
        name: "Working with others",
        detail: "A conversation with an analyst who uses your tables.",
        questions: [
          "A dashboard number is wrong. Walk us through your first hour.",
          "How do you change a column that other teams read?",
        ],
      },
    ],
    prepare: [
      "Practise window functions and reading a query plan.",
      "Be able to explain partitioning with one example of your own.",
      "Decide how you would test that a pipeline's output is right.",
    ],
    tip: "Ask who reads the data and how fresh it must be before designing.",
  },
  {
    slug: "devops-engineer",
    role: "DevOps Engineer",
    level: "Senior",
    employer: "Fictional streaming company",
    summary: "Troubleshooting a broken service, then release safety and on-call habits.",
    skills: ["Linux", "Deployment", "Monitoring"],
    rounds: [
      {
        name: "Troubleshooting",
        detail: "A described outage that you investigate step by step.",
        questions: [
          "Errors rose to 5% after a release. What do you do in the first ten minutes?",
          "A server's disk is full. How do you find the cause without deleting evidence?",
        ],
      },
      {
        name: "Release design",
        detail: "How code reaches users safely.",
        questions: [
          "How would you release a database change with no downtime?",
          "What must be true before a rollout continues on its own?",
        ],
      },
      {
        name: "On-call and incidents",
        detail: "Habits more than tools.",
        questions: [
          "Which alerts should wake someone, and which should not?",
          "Describe a review you ran after an incident. What changed?",
        ],
      },
    ],
    prepare: [
      "Rehearse a rollback you have actually done.",
      "Know your way around process, disk and network commands.",
      "Have one example of removing a noisy alert and why.",
    ],
    tip: "Say you would restore service first and find the cause second.",
  },
  {
    slug: "qa-automation-engineer",
    role: "QA Automation Engineer",
    level: "Mid-level",
    employer: "Fictional health software company",
    summary: "Test thinking on a simple screen, a short coding task and a talk about flaky tests.",
    skills: ["Test design", "Automation", "API testing"],
    rounds: [
      {
        name: "Test design",
        detail: "A sign-up form, described on one page.",
        questions: [
          "What would you test first, and what would you leave for later?",
          "Which of these checks belong in automation?",
        ],
      },
      {
        name: "Coding",
        detail: "Write two automated tests against a practice service.",
        questions: [
          "Test that a duplicate email is refused.",
          "The test passes alone and fails in the suite. Why might that be?",
        ],
      },
      {
        name: "Team conversation",
        detail: "How you work with developers close to a release.",
        questions: [
          "You find a serious bug an hour before release. What do you say, and to whom?",
          "How have you cut down tests that fail at random?",
        ],
      },
    ],
    prepare: [
      "Practise boundary values and unhappy paths on a form you use.",
      "Write a few API tests that set up and clean up their own data.",
      "Prepare one story about a bug that got past you and what you changed.",
    ],
    tip: "Explain the risk behind each test, not only the steps.",
  },
];

export function getReferenceGuide(slug: string): ReferenceGuide | null {
  return REFERENCE_GUIDES.find((guide) => guide.slug === slug) ?? null;
}

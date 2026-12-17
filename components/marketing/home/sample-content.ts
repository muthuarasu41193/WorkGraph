/**
 * Sample content for the home page demos.
 * Every employer here is fictional. Nothing on the page presents these as real
 * entries, real sales or real listings.
 */

export type SampleRound = { readonly name: string; readonly detail: string }

export type SampleEntry = {
  readonly trade: string
  readonly title: string
  readonly where: string
  readonly rounds: readonly SampleRound[]
  readonly tip: string
  readonly price: string
}

export const SAMPLE_ENTRIES: readonly SampleEntry[] = [
  {
    trade: "Electrician",
    title: "Maintenance electrician at a packaging plant",
    where: "Fictional employer. Written two weeks after the interview.",
    rounds: [
      { name: "Site interview", detail: "How I isolate a panel before opening it. They wanted the order of steps." },
      { name: "Practical test", detail: "Find the fault in a motor starter circuit, 30 minutes." },
    ],
    tip: "Bring your own tester and say out loud what you are checking.",
    price: "₹299",
  },
  {
    trade: "Welder",
    title: "Pipe welder with a fabrication firm",
    where: "Fictional employer. Practical test on the first day.",
    rounds: [
      { name: "Weld test", detail: "Fixed-position pipe joint, checked by eye and then X-ray." },
      { name: "Foreman chat", detail: "Which procedures I had welded to, and for how long." },
    ],
    tip: "Ask which position and filler they test before you travel.",
    price: "₹349",
  },
  {
    trade: "Plumber",
    title: "Service plumber for a property company",
    where: "Fictional employer. Two visits.",
    rounds: [
      { name: "Phone call", detail: "Licence, own vehicle, and which hours I could cover." },
      { name: "Trial job", detail: "Replaced a leaking trap while a supervisor watched." },
    ],
    tip: "They watched how I left the floor as closely as the joint.",
    price: "₹249",
  },
  {
    trade: "Nurse",
    title: "Staff nurse on a medical ward",
    where: "Fictional hospital. One panel.",
    rounds: [
      { name: "Scenario", detail: "Four patients, one getting worse. Who first, and why." },
      { name: "Calculation test", detail: "Drug doses and drip rates, no phone allowed." },
    ],
    tip: "Say when you would escalate. They listen for it.",
    price: "₹299",
  },
  {
    trade: "Software engineer",
    title: "Backend engineer at a payments company",
    where: "Fictional employer. Three rounds.",
    rounds: [
      { name: "Coding", detail: "A rate limiter, then what breaks with two servers." },
      { name: "Design", detail: "A ledger that must never lose an entry." },
    ],
    tip: "Talk about failure before they ask about it.",
    price: "₹499",
  },
]

export type SampleRequirement = {
  readonly label: string
  /** The resume line that covers it, or null when the resume has nothing for it. */
  readonly resumeLine: string | null
}

export const SAMPLE_REQUIREMENTS: readonly SampleRequirement[] = [
  { label: "Fault finding on motor control panels", resumeLine: "Traced and fixed faults on conveyor motor panels" },
  { label: "Reading wiring schematics", resumeLine: "Worked from site schematics" },
  { label: "Planned maintenance", resumeLine: "Monthly maintenance rounds" },
  { label: "PLC basics", resumeLine: null },
  { label: "Lock-out, tag-out procedure", resumeLine: null },
]

export type LetterSegment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "claim"; readonly text: string; readonly source: string }

export const SAMPLE_LETTER: readonly (readonly LetterSegment[])[] = [
  [{ kind: "text", text: "Dear hiring manager," }],
  [
    { kind: "text", text: "I am applying for the industrial electrician role. " },
    {
      kind: "claim",
      text: "I have spent six years keeping a packaging plant running.",
      source: "Maintenance electrician, 6 years, packaging plant.",
    },
    { kind: "text", text: " " },
    {
      kind: "claim",
      text: "Much of that work was finding and fixing faults on conveyor motor panels.",
      source: "Traced and fixed faults on conveyor motor panels.",
    },
  ],
  [
    { kind: "claim", text: "I hold a current wireman's licence", source: "Licensed wireman, current." },
    { kind: "text", text: " and would welcome a practical test." },
  ],
]

export type SampleHiddenJob = { readonly title: string; readonly employer: string; readonly source: string }

export const SAMPLE_HIDDEN_JOBS: readonly SampleHiddenJob[] = [
  { title: "Backend engineer", employer: "Nebula Dynamics, remote", source: "Hacker News, 2 days ago" },
  { title: "Support specialist", employer: "Lumina Health, Chicago", source: "Reddit, 5 hours ago" },
  { title: "Developer advocate", employer: "Vortex Analytics, remote", source: "GitHub, 1 day ago" },
]

export const HOME_FAQ: readonly { readonly question: string; readonly answer: string }[] = [
  {
    question: "Do I need to be in tech to use the Vault?",
    answer:
      "No. A trade test, site interview or ward interview is as useful to the next person as a coding round.",
  },
  {
    question: "What can't I put in an entry?",
    answer:
      "Anything you agreed to keep confidential, and other people's personal details. Write about your own experience.",
  },
  {
    question: "How much will I earn?",
    answer: "It depends on your price and how many people buy. We make no earnings promise.",
  },
  {
    question: "Will the resume match get me hired?",
    answer:
      "No tool can. It shows what your resume covers and misses for one job, and the employer decides.",
  },
]

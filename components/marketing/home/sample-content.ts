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
    trade: "Software",
    title: "Backend engineer at a payments company",
    where: "Fictional employer. Three rounds.",
    rounds: [
      { name: "Coding", detail: "A rate limiter, then what breaks with two servers." },
      { name: "Design", detail: "A ledger that must never lose an entry." },
    ],
    tip: "Talk about failure before they ask about it.",
    price: "₹499",
  },
  {
    trade: "Networking",
    title: "Network engineer at a managed services firm",
    where: "Fictional employer. Two rounds.",
    rounds: [
      { name: "Technical call", detail: "How two routers become OSPF neighbours, and why they might not." },
      { name: "Lab test", detail: "A VLAN that cannot reach its gateway, 30 minutes." },
    ],
    tip: "Check the physical link and VLAN first, and say so as you go.",
    price: "₹349",
  },
  {
    trade: "AI / ML",
    title: "Machine learning engineer at a logistics company",
    where: "Fictional employer. Three rounds.",
    rounds: [
      { name: "Coding", detail: "Clean a messy delivery dataset and explain each choice." },
      { name: "System design", detail: "A document search assistant, and how to tell it is wrong." },
    ],
    tip: "Bring one model you shipped and how you measured it.",
    price: "₹499",
  },
  {
    trade: "DevOps",
    title: "DevOps engineer at a software company",
    where: "Fictional employer. Two rounds.",
    rounds: [
      { name: "Scenario", detail: "A release has broken production. What you do in the first ten minutes." },
      { name: "Hands-on", detail: "Fix a failing container build and pipeline." },
    ],
    tip: "Say how you would roll back before how you would debug.",
    price: "₹399",
  },
  {
    trade: "Security",
    title: "Security analyst at an insurance firm",
    where: "Fictional employer. One panel and a task.",
    rounds: [
      { name: "Log review", detail: "Find the suspicious sign-ins and say what you would do next." },
      { name: "Panel", detail: "A staff member clicked a phishing link. Walk us through it." },
    ],
    tip: "Say who you would tell, and when.",
    price: "₹399",
  },
]

export type SampleRequirement = {
  readonly label: string
  /** The resume line that covers it, or null when the resume has nothing for it. */
  readonly resumeLine: string | null
}

export const SAMPLE_REQUIREMENTS: readonly SampleRequirement[] = [
  { label: "Building REST APIs", resumeLine: "Built and ran REST APIs for order processing" },
  { label: "SQL database design", resumeLine: "Designed PostgreSQL tables and indexes" },
  { label: "Automated testing", resumeLine: "Wrote unit and integration tests" },
  { label: "Container deployment", resumeLine: null },
  { label: "Production monitoring", resumeLine: null },
]

export type LetterSegment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "claim"; readonly text: string; readonly source: string }

export const SAMPLE_LETTER: readonly (readonly LetterSegment[])[] = [
  [{ kind: "text", text: "Dear hiring manager," }],
  [
    { kind: "text", text: "I am applying for the backend engineer role. " },
    {
      kind: "claim",
      text: "I have spent six years building services for online orders.",
      source: "Backend developer, 6 years, online retail.",
    },
    { kind: "text", text: " " },
    {
      kind: "claim",
      text: "Much of that work was building and running the APIs behind order processing.",
      source: "Built and ran REST APIs for order processing.",
    },
  ],
  [
    { kind: "claim", text: "I hold a current cloud developer certification", source: "Certified cloud developer, current." },
    { kind: "text", text: " and would welcome a coding exercise." },
  ],
]

export const HOME_FAQ: readonly { readonly question: string; readonly answer: string }[] = [
  {
    question: "Which roles is the Vault for?",
    answer:
      "Technical ones, such as software, networking, AI, DevOps and security. A lab test or system design round is as useful to write up as a coding round.",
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

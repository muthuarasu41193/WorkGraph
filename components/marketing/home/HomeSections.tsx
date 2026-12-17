import Link from "next/link"
import { cn } from "@/lib/utils"
import { EarningsDashboardDemo } from "./EarningsDashboardDemo"
import { HOME_FAQ, SAMPLE_HIDDEN_JOBS } from "./sample-content"

export const CONTAINER = "mx-auto w-full max-w-[75rem] px-4 md:px-8"
export const SECTION_PAD = "py-[4.5rem] md:py-28"
const H2 = "font-serif text-[clamp(2rem,4.4vw,3.5rem)] font-semibold leading-[1.08] tracking-[-0.018em] text-balance"
const INTRO = "mt-5 max-w-[62ch] text-lg text-ink-muted"

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className={H2}>{children}</h2>
}

export function SectionIntro({ children, small = false }: { children: React.ReactNode; small?: boolean }) {
  return <p className={cn(INTRO, small && "text-sm")}>{children}</p>
}

const VAULT_STEPS = [
  {
    title: "Write it while it's fresh",
    body: "The company, the role, each round or practical test, and what you wish you had known.",
  },
  {
    title: "Set your price",
    body: "Readers buy one entry at a time. They don't need a Pass to buy yours.",
  },
  {
    title: "Get paid per sale",
    body: "You earn from each sale. WorkGraph keeps a fee, and the rate is not final, so we don't quote one yet.",
  },
] as const

export function VaultSection() {
  return (
    <section id="interview-vault" className="scroll-mt-24 bg-vault-surface text-vault-ink">
      <div className={cn(CONTAINER, SECTION_PAD)}>
        <h2 className={cn(H2, "text-vault-ink")}>Interview Vault</h2>
        <p className={cn(INTRO, "text-vault-ink-muted")}>
          The people who know what a hiring test really asks are the ones who just took it. The Vault pays them for
          writing it down.
        </p>
        <div id="how-it-works">
          <ol className="mt-16 grid list-none grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-3 md:gap-0">
            {VAULT_STEPS.map((step, index) => (
              <li key={step.title} className="border-t border-vault-ink/45 pr-8 pt-6 text-vault-ink">
                <span aria-hidden="true" className="mb-5 block font-serif text-6xl font-semibold leading-none text-vault-ink">
                  {index + 1}
                </span>
                <h3 className="font-serif text-[1.375rem] font-semibold leading-tight text-vault-ink">{step.title}</h3>
                <p className="mt-2 text-vault-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-16">
          <EarningsDashboardDemo />
        </div>
        <p className="mt-16 max-w-[30ch] font-serif text-vault-ink text-[clamp(1.5rem,3.2vw,2.375rem)] font-semibold leading-snug">
          Electricians, welders, plumbers, drivers, nurses, chefs, accountants, teachers, engineers. If you were
          interviewed or tested for a job, you know something.
        </p>
        <Link
          href="/interview-vault/sell"
          className="mt-8 inline-flex min-h-12 items-center rounded-control bg-vault-ink px-6 font-semibold text-vault-surface transition-colors duration-base ease-exit hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vault-ink"
        >
          Write your first entry
        </Link>
      </div>
    </section>
  )
}

export function HiddenJobsSection() {
  return (
    <section id="hidden-jobs" className={cn(CONTAINER, SECTION_PAD, "scroll-mt-24")}>
      <SectionHeading>Hiring posts the big job boards miss.</SectionHeading>
      <SectionIntro>
        Posts from Reddit, Hacker News and GitHub, gathered in one list with the source shown. Coverage is mostly
        technology roles today.
      </SectionIntro>
      <ul className="mt-12 border-t border-ink">
        {SAMPLE_HIDDEN_JOBS.map((job) => (
          <li
            key={job.title}
            className="grid grid-cols-[minmax(0,1fr)] gap-0.5 border-b border-hairline py-5 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)] md:items-baseline md:gap-6"
          >
            <b className="text-lg font-semibold">{job.title}</b>
            <span className="text-ink-muted">{job.employer}</span>
            <span className="text-ink-subtle">{job.source}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-ink-subtle">Example listings. The companies are fictional.</p>
      <Link
        href="/sources"
        className="mt-2 inline-flex min-h-11 items-center text-accent underline-offset-4 hover:underline"
      >
        Where our jobs come from
      </Link>
    </section>
  )
}

export function HomeFaq() {
  return (
    <section className={cn(CONTAINER, SECTION_PAD, "grid gap-10 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-[4.5rem]")}>
      <SectionHeading>Before you ask</SectionHeading>
      <div>
        {HOME_FAQ.map((item, index) => (
          <details key={item.question} open={index === 0} className="border-t border-hairline last:border-b">
            <summary className="flex min-h-16 cursor-pointer items-center font-semibold">{item.question}</summary>
            <p className="max-w-[62ch] pb-5 text-ink-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

import Link from "next/link"
import { cn } from "@/lib/utils"
import { EarningsDashboardDemo } from "./EarningsDashboardDemo"
import { HOME_FAQ } from "./sample-content"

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

/** `showExample` is off for sellers, who see their own numbers at the top of the page. */
export function VaultSection({ showExample = true }: { showExample?: boolean }) {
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
        {showExample ? (
          <div className="mt-16">
            <EarningsDashboardDemo />
          </div>
        ) : null}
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

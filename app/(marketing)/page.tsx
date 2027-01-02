import Link from "next/link"
import { Suspense } from "react"
import Contact from "@/components/sections/Contact"
import Testimonials from "@/components/sections/Testimonials"
import { HeroSearch } from "@/components/marketing/HeroSearch"
import { PricingTiers } from "@/components/marketing/PricingTiers"
import { CoverLetterDemo } from "@/components/marketing/home/CoverLetterDemo"
import {
  CONTAINER,
  HomeFaq,
  SECTION_PAD,
  SectionHeading,
  SectionIntro,
  VaultSection,
} from "@/components/marketing/home/HomeSections"
import { ResumeMatchDemo } from "@/components/marketing/home/ResumeMatchDemo"
import {
  SellerHomeDashboard,
  SellerHomeDashboardLoading,
  loadHomeSellerGuides,
} from "@/components/marketing/home/SellerHomeDashboard"
import { TradeRecordSheet } from "@/components/marketing/home/TradeRecordSheet"
import { buttonVariants } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { countedAtLabel } from "@/lib/credibility"
import { accountDataRights } from "@/lib/account/privacy-copy"
import { getSessionUser } from "@/lib/auth/session-server"
import { getIndexStats } from "@/lib/social-proof-server"
import { cn } from "@/lib/utils"
import type { IndexStats } from "@/lib/social-proof-server"

export const dynamic = "force-dynamic"

function Stat({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null
  return (
    <div>
      <Text as="p" role="heading">{value.toLocaleString("en-US")}</Text>
      <Text role="caption" className="text-ink-muted">{label}</Text>
    </div>
  )
}

function hasAnyCount(stats: IndexStats): boolean {
  return [stats.liveJobs, stats.postedLast24Hours].some((value) => value != null)
}

function IndexNumbers({ stats }: { stats: IndexStats }) {
  if (!hasAnyCount(stats)) return <Text role="body-small">Index counts could not be loaded.</Text>
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <Stat label="Jobs in the index" value={stats.liveJobs} />
      <Stat label="Posted in the last 24 hours" value={stats.postedLast24Hours} />
    </div>
  )
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [raw, stats, { session, sellerGuides }] = await Promise.all([
    searchParams,
    getIndexStats(),
    getSessionUser().then(async (user) => ({
      session: user,
      sellerGuides: user ? await loadHomeSellerGuides(user.id) : [],
    })),
  ])
  const isSeller = sellerGuides.length > 0
  const accountDeleted = raw.accountDeleted === "1"
  const countedAt = new Date().toISOString()

  return (
    <main id="main-content" tabIndex={-1}>
      {accountDeleted ? (
        <section className={cn(CONTAINER, "pt-6")} role="status">
          <div className="rounded-card border border-hairline bg-surface-raised p-4">
            <Text role="body">{accountDataRights().deletedBanner}</Text>
          </div>
        </section>
      ) : null}

      {session && isSeller ? (
        <Suspense fallback={<SellerHomeDashboardLoading />}>
          <SellerHomeDashboard sellerId={session.id} guides={sellerGuides} />
        </Suspense>
      ) : null}

      <section className={cn(CONTAINER, "pb-24 pt-10 md:pb-[6.5rem] md:pt-[4.5rem]")}>
        <h1 className="max-w-[17ch] font-serif text-[clamp(2.75rem,8vw,6.5rem)] font-semibold leading-[0.99] tracking-[-0.032em] text-balance">
          What you learned in that interview is worth something.
        </h1>
        <div className="mt-10 grid gap-10 md:mt-12 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
          <div>
            <p className="max-w-[34ch] text-lg text-ink-muted">
              Write down how it went. Someone walking into the same room next week can pay to read it, whether you
              build software, run networks or train AI models.
            </p>
            <div className="my-7 flex flex-wrap gap-3">
              <Link href="/interview-vault/sell" className={buttonVariants({ variant: "default", size: "premium" })}>
                Share your interview
              </Link>
              <Link href="#features" className={buttonVariants({ variant: "outline", size: "premium" })}>
                Check my resume
              </Link>
            </div>
            <p className="max-w-[40ch] border-t border-hairline pt-4 text-sm text-ink-muted">
              Earn while you&apos;re employed or between jobs. Looking for work? The resume match and cover letters are
              here too.
            </p>
          </div>
          <TradeRecordSheet />
        </div>
      </section>

      <section id="search" className="border-y border-hairline bg-surface-raised">
        <div className={cn(CONTAINER, "grid grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_16rem]")}>
          <div>
            <Text as="h2" role="title">Search the live index</Text>
            <Text role="body" className="mt-3 max-w-xl text-ink-muted">
              Results come from the jobs index. No account is required to look.
            </Text>
            <div className="mt-4">
              <HeroSearch />
            </div>
          </div>
          <aside>
            <Text as="h3" role="subheading">Index</Text>
            <div className="mt-3">
              <IndexNumbers stats={stats} />
            </div>
            {countedAtLabel(countedAt) && hasAnyCount(stats) ? (
              <Text role="caption" className="mt-2 text-ink-subtle">{countedAtLabel(countedAt)}</Text>
            ) : null}
            <Text role="caption" className="mt-3 text-ink-subtle">
              Posted means the date on the listing.
            </Text>
          </aside>
        </div>
      </section>

      <VaultSection showExample={!isSeller} />

      <section id="features" className={cn(CONTAINER, SECTION_PAD, "scroll-mt-24", "grid gap-10 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-[4.5rem]")}>
        <div>
          <SectionHeading>See what the job asks for and what your resume misses.</SectionHeading>
          <SectionIntro>
            Paste the job description. Each requirement is checked against your resume, line by line. Add only what
            is true for you.
          </SectionIntro>
          <SectionIntro small>An estimate of coverage, not a promise of an interview or an offer.</SectionIntro>
        </div>
        <ResumeMatchDemo />
      </section>

      <div id="cover-letters" className="scroll-mt-24 border-y border-hairline bg-surface-raised">
        <section className={cn(CONTAINER, SECTION_PAD, "grid gap-10 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-[4.5rem]")}>
          <div>
            <SectionHeading>A cover letter that sticks to your resume.</SectionHeading>
            <SectionIntro>
              Written from your latest resume and the job post. Numbers and company names found in neither are
              flagged before you send.
            </SectionIntro>
            <SectionIntro small>
              Select an underlined sentence to see the resume line behind it. Free accounts get a few letters each
              month.
            </SectionIntro>
          </div>
          <CoverLetterDemo />
        </section>
      </div>

      <Testimonials />

      <div id="pricing" className="scroll-mt-24 border-y border-hairline bg-surface-raised">
        <section className={cn(CONTAINER, SECTION_PAD)}>
          <SectionHeading>Start free. Pay once when you&apos;re applying hard.</SectionHeading>
          <SectionIntro>Passes do not renew.</SectionIntro>
          <div className="mt-8">
            <PricingTiers signedIn={Boolean(session)} />
          </div>
          <Link href="/pricing" className="mt-4 inline-flex min-h-11 items-center text-accent underline-offset-4 hover:underline">
            Pricing details
          </Link>
        </section>
      </div>

      <HomeFaq />

      <Contact />
    </main>
  )
}

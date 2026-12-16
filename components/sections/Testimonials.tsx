"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  filterConsentedTestimonials,
  teamMemberDisclosure,
  type TestimonialRow,
} from "@/lib/social-proof";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function buildVariants(reduced: boolean): { container: Variants; item: Variants } {
  return {
    container: {
      hidden: {},
      show: { transition: { staggerChildren: reduced ? 0 : 0.12 } },
    },
    item: {
      hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 24 },
      show: {
        opacity: 1,
        y: 0,
        transition: { duration: reduced ? 0 : 0.7, ease: EASE_OUT },
      },
    },
  };
}

function Author({ item, large = false }: { item: TestimonialRow; large?: boolean }) {
  const disclosure = teamMemberDisclosure(item.is_employee);
  const initial = item.author_name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-surface-sunken font-semibold text-accent-ink",
          large ? "size-12 text-base" : "size-10 text-sm",
        )}
        aria-hidden
      >
        {initial}
      </div>
      <div>
        <p className="font-semibold text-fg-primary">{item.author_name}</p>
        {item.author_title ? (
          <p className="mt-0.5 text-xs text-fg-tertiary">{item.author_title}</p>
        ) : null}
        {disclosure ? (
          <p className="mt-1 text-xs font-semibold text-brand">{disclosure}</p>
        ) : null}
      </div>
    </div>
  );
}

function Outcome({ value }: { value: string | null }) {
  if (!value) return null;
  return (
    <span className="inline-block rounded-full border border-hairline px-2.5 py-1 text-xs text-ink">
      Reported outcome: {value}
    </span>
  );
}

function FeaturedQuote({ item, variants }: { item: TestimonialRow; variants: Variants }) {
  return (
    <motion.figure
      variants={variants}
      className="relative flex h-full flex-col justify-between rounded-2xl border border-hairline bg-surface-raised p-8 sm:p-10"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute right-6 top-2 select-none font-serif text-[9rem] leading-none text-brand/10"
      >
        &rdquo;
      </span>
      <blockquote className="relative font-serif text-[clamp(1.4rem,2.4vw,2rem)] leading-[1.3] tracking-[-0.01em] text-fg-primary text-pretty">
        &ldquo;{item.quote}&rdquo;
      </blockquote>
      <figcaption className="relative mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-5">
        <Author item={item} large />
        <Outcome value={item.verified_outcome} />
      </figcaption>
    </motion.figure>
  );
}

function QuoteCard({
  item,
  variants,
  reduced,
}: {
  item: TestimonialRow;
  variants: Variants;
  reduced: boolean;
}) {
  return (
    <motion.figure
      variants={variants}
      whileHover={reduced ? undefined : { y: -4 }}
      transition={{ duration: 0.25, ease: EASE_OUT }}
      className="rounded-2xl border border-hairline bg-surface p-6 transition-colors hover:border-brand/30"
    >
      <blockquote className="text-md leading-relaxed text-fg-secondary">
        &ldquo;{item.quote}&rdquo;
      </blockquote>
      <figcaption className="mt-5 flex flex-col gap-3 border-t border-hairline pt-4">
        <Author item={item} />
        <Outcome value={item.verified_outcome} />
      </figcaption>
    </motion.figure>
  );
}

function TestimonialGrid({ items }: { items: TestimonialRow[] }) {
  const reduced = useReducedMotion() ?? false;
  const { container, item } = buildVariants(reduced);
  const [featured, ...rest] = items;

  return (
    <motion.div
      variants={container}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-80px" }}
      className={cn(
        "mt-14 grid gap-6",
        rest.length > 0 && "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]",
      )}
    >
      <div className={cn(rest.length === 0 && "mx-auto max-w-3xl")}>
        <FeaturedQuote item={featured} variants={item} />
      </div>
      {rest.length > 0 ? (
        <div className="flex flex-col gap-6">
          {rest.map((row) => (
            <QuoteCard key={row.id} item={row} variants={item} reduced={reduced} />
          ))}
        </div>
      ) : null}
    </motion.div>
  );
}

const FOUNDER_NOTE_PARAGRAPHS = [
  "I built WorkGraph because the most useful thing about an interview is what you learn walking out of it, and that almost always gets thrown away.",
  "If you've just been through one, you can write it down for the next person. If you're the one looking, you can read what an interview was really like, check your resume against a job line by line, and search the job index without making an account.",
  "WorkGraph is early. I'd rather tell you that than fill this space with reviews that aren't real. If it helps you, write to me in the contact section below, and with your permission your words will go here.",
] as const;

function FounderNote() {
  const reduced = useReducedMotion() ?? false;
  const { container, item } = buildVariants(reduced);

  return (
    <motion.div
      variants={container}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-80px" }}
      className="mx-auto max-w-3xl"
    >
      <motion.p
        variants={item}
        className="text-center text-xs font-bold text-brand text-role-caption"
      >
        A note from the founder
      </motion.p>
      <motion.figure
        variants={item}
        className="relative mt-6 rounded-2xl border border-hairline bg-surface-raised p-8 sm:p-12"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute right-8 top-2 select-none font-serif text-[9rem] leading-none text-brand/10"
        >
          &rdquo;
        </span>
        <div className="relative space-y-5 font-serif text-[clamp(1.15rem,1.8vw,1.4rem)] leading-[1.5] text-fg-primary text-pretty">
          {FOUNDER_NOTE_PARAGRAPHS.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <figcaption className="relative mt-8 border-t border-hairline pt-5 text-sm font-semibold text-fg-primary">
          Founder, WorkGraph
        </figcaption>
      </motion.figure>
    </motion.div>
  );
}

export default function Testimonials({ items }: { items: TestimonialRow[] }) {
  const consented = filterConsentedTestimonials(items);

  return (
    <section aria-label="Testimonials" className="bg-background py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-[1280px] px-4 md:px-6 min-[1025px]:px-8">
        {consented.length > 0 ? (
          <>
            <header className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold text-brand text-role-caption">
                From people using WorkGraph
              </p>
              <h2 className="wg-section-heading mt-4 font-heading font-bold tracking-tight text-fg-primary">
                Stories from people who consented to share
              </h2>
            </header>
            <TestimonialGrid items={consented} />
          </>
        ) : (
          <FounderNote />
        )}
      </div>
    </section>
  );
}

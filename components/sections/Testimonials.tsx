"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { TestimonialHighlight } from "@/components/ui/xevrion-testimonial-highlight";
import {
  filterConsentedTestimonials,
  toHighlightTestimonial,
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
            <TestimonialHighlight
              testimonials={consented.map(toHighlightTestimonial)}
              className="mx-auto mt-14"
            />
          </>
        ) : (
          <FounderNote />
        )}
      </div>
    </section>
  );
}

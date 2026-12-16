import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  TestimonialHighlight,
  type Testimonial,
} from "@/components/ui/xevrion-testimonial-highlight";

export const metadata: Metadata = {
  title: "Testimonial preview",
  robots: { index: false, follow: false },
};

/** Placeholder text for checking the animation on a developer's machine. Not served in production. */
const SAMPLES: Testimonial[] = [
  {
    quote:
      "This is sample text, not a real review. The marker sweeps across one phrase so you can see how a longer highlight wraps onto a second line.",
    highlight: "how a longer highlight wraps onto a second line",
    name: "Sample Person One",
    role: "Placeholder role",
  },
  {
    quote: "This is a second sample, not a real review. It is short.",
    highlight: "not a real review",
    name: "Sample Person Two",
    role: "Placeholder role",
  },
];

export default function TestimonialHighlightPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen items-center justify-center px-4 py-8">
      <TestimonialHighlight testimonials={SAMPLES} />
    </main>
  );
}

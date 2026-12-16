import { TestimonialHighlight } from "@/components/ui/xevrion-testimonial-highlight";
import { FOUNDER_NOTES } from "@/lib/founder-notes";

/** Long enough to read a note of about forty words once its highlight is drawn. */
const NOTE_INTERVAL_MS = 11_000;

export default function Testimonials() {
  return (
    <section aria-label="Notes from the founder" className="bg-background py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-[1280px] px-4 md:px-6 min-[1025px]:px-8">
        <h2 className="text-center text-xs font-bold text-brand text-role-caption">
          Notes from the founder
        </h2>
        <TestimonialHighlight
          testimonials={FOUNDER_NOTES}
          label="Notes from the founder"
          interval={NOTE_INTERVAL_MS}
          className="mx-auto mt-6"
        />
      </div>
    </section>
  );
}

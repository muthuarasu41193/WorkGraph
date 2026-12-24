import Link from "next/link";

import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";

/** Link back to the parent list, above a page title. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("inline-flex min-h-11 items-center text-role-body-small text-accent underline-offset-4 hover:underline", FOCUS_RING)}>
      {children}
    </Link>
  );
}

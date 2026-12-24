import Link from "next/link";
import { WorkGraphLogo } from "@/components/brand/WorkGraphLogo";
import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  href?: string;
};

export function Logo({ className, href = "/" }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn("group flex items-center gap-2.5", className)}
      aria-label="WorkGraph home"
    >
      <WorkGraphLogo />
    </Link>
  );
}

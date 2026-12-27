"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, ClipboardList, LayoutDashboard, MessageCircleQuestion, PlusCircle, Store } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import { WorkGraphLogo } from "@/components/brand/WorkGraphLogo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/interview-vault", label: "Marketplace", icon: Store },
  { href: "/prep-pack", label: "Free prep", icon: ClipboardList },
  { href: "/interview-vault/sell", label: "Sell Experience", icon: PlusCircle },
  { href: "/interview-vault/dashboard", label: "Dashboard", icon: LayoutDashboard },
] as const;

const QUESTIONS_LINK = { href: "/interview-vault/questions", label: "Questions", icon: MessageCircleQuestion } as const;

const PREPARATION_LINK = { href: "/interview-vault/preparation", label: "My preparation", icon: BookOpenCheck } as const;

export default function VaultNav({ showQuestions = false, showPrep = false }: { showQuestions?: boolean; showPrep?: boolean }) {
  const pathname = usePathname();
  const links = [
    NAV_LINKS[0],
    ...(showPrep ? [PREPARATION_LINK] : []),
    ...(showQuestions ? [QUESTIONS_LINK] : []),
    ...NAV_LINKS.slice(1),
  ];

  return (
    <header className="sticky top-0 z-modal border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-[var(--layout-page-max)] items-center justify-between gap-4 px-[var(--layout-gutter)]">
        <Link href="/interview-vault" className="flex items-center gap-2 shrink-0">
          <WorkGraphLogo className="h-7 w-auto" wordmarkClassName="hidden sm:inline" />
          <span className="hidden text-sm font-semibold sm:inline">Interview Vault</span>
        </Link>

        <nav className="flex items-center gap-1" aria-label="Interview Vault">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/interview-vault" && pathname.startsWith(href));
            return (
              <Button key={href} variant={active ? "secondary" : "ghost"} size="sm" asChild>
                <Link href={href} className={cn("gap-1.5", active && "font-medium")}>
                  <Icon className={iconClass()} />
                  <span className="sr-only md:not-sr-only">{label}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

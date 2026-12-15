"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export type AdminNavLink = { href: string; label: string };

function isCurrent(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ links }: { links: AdminNavLink[] }) {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Admin" className="overflow-x-auto">
      <ul className="flex min-w-max gap-1">
        {links.map((link) => {
          const current = isCurrent(pathname, link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-control px-3 text-role-body-small transition-colors",
                  current ? "bg-accent-wash font-medium text-accent" : "text-fg-secondary hover:bg-surface-hover",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export type AdminNavLink = { href: string; label: string };
export type AdminNavGroup = { title: string; links: AdminNavLink[] };

function isCurrent(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function Groups({ groups, pathname }: { groups: AdminNavGroup[]; pathname: string }) {
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-1">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="mb-1 px-3 text-role-caption font-medium text-fg-secondary">{group.title}</p>
          <ul>
            {group.links.map((link) => {
              const current = isCurrent(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-control px-3 text-role-body-small transition-colors lg:min-h-9",
                      current ? "bg-accent-wash font-medium text-accent" : "text-fg-primary hover:bg-surface-hover",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Every admin page in one vertical list: a side column on wide screens, a fold-out on small ones.
 * It scrolls with the page, so there is only ever one scroll bar and nothing is hidden sideways.
 */
export function AdminNav({ groups }: { groups: AdminNavGroup[] }) {
  const pathname = usePathname() ?? "";
  const current = groups.flatMap((g) => g.links).find((l) => isCurrent(pathname, l.href));
  return (
    <nav aria-label="Admin">
      <details key={pathname} className="lg:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-role-body-small font-medium">
          All admin pages{current ? ` · ${current.label}` : ""}
        </summary>
        <div className="pb-3 pt-2">
          <Groups groups={groups} pathname={pathname} />
        </div>
      </details>
      <div className="hidden lg:block">
        <Groups groups={groups} pathname={pathname} />
      </div>
    </nav>
  );
}

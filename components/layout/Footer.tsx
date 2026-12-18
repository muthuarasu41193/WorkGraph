"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { FOOTER_LINKS, SITE } from "@/lib/constants";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";
import { LEGAL_NAV } from "@/lib/legal";

function FooterLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-sm text-fg-tertiary transition-colors duration-base hover:text-brand"
    >
      {children}
    </Link>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly { label: string; href: string }[];
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-accent-ink">{title}</h3>
      <ul className="mt-4 space-y-3" role="list">
        {links.map((link) => (
          <li key={link.label}>
            <FooterLink href={link.href}>{link.label}</FooterLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  return (
    <footer aria-label="Site footer">
      <div className="bg-ink px-4 py-14 md:px-6 min-[1025px]:px-8">
        <div className="mx-auto max-w-[1280px]">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Logo className="[&_span]:text-accent-ink [&_svg_path:first-child]:fill-accent-ink" />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-fg-tertiary">
                Search the live job index.
              </p>
              <SocialLinks className="mt-6" />
              <p className="mt-6 text-sm text-fg-tertiary">Feedback goes to a person through the contact form.</p>
            </div>

            <FooterColumn title="Product" links={FOOTER_LINKS.product} />
            <FooterColumn title="Resources" links={FOOTER_LINKS.resources} />
            <FooterColumn title="Company" links={FOOTER_LINKS.company} />
          </div>

          <div className="mt-12 border-t border-ink-muted pt-8">
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <p className="text-sm text-fg-tertiary">
                &copy; 2025 {SITE.name}. All rights reserved.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-fg-tertiary">
                {LEGAL_NAV.map((item, index) => (
                  <span key={item.href} className="inline-flex items-center gap-4">
                    {index > 0 ? <span aria-hidden>·</span> : null}
                    <FooterLink href={item.href}>{item.label}</FooterLink>
                  </span>
                ))}
                <span className="inline-flex items-center gap-4">
                  <span aria-hidden>·</span>
                  <CookiePreferencesButton className="hover:no-underline" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

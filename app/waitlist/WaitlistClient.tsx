"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PRIVACY_EMAIL } from "@/lib/legal";
import { messages } from "@/lib/messages";

const WAITLIST_EXPECTATIONS = [
  "Search the live job index without an account.",
  "A match note appears when a profile is available to compare.",
  "We email this address when there is something to say. A date is not promised.",
] as const;

export default function WaitlistClient() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      const result = (await res.json()) as { ok: boolean; error?: string };
      if (res.ok && result.ok) setSaved(true);
      else setError(result.error ?? messages.waitlistFailed);
    } catch {
      setError(messages.waitlistFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-dvh items-center justify-center bg-background px-[var(--layout-gutter)] py-16">
      <div className="w-full max-w-md rounded-[20px] border border-border-default bg-surface p-6 shadow-lg sm:p-10">
        <div className="flex justify-center">
          <Logo className="inline-flex min-h-11" />
        </div>

        {saved ? (
          <div className="mt-8 text-center" role="status">
            <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
            <h1 className="mt-4 font-heading text-2xl font-bold text-fg-primary">
              You&apos;re on the list!
            </h1>
            <p className="mt-3 text-fg-secondary">
              Your email is saved. We will write when there is something to say. No confirmation
              email is sent.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:text-brand-700"
            >
              ← Back to home
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mt-8 text-center font-heading text-2xl font-bold text-fg-primary">
              Join the waitlist
            </h1>
            <p className="mt-2 text-center text-sm text-fg-tertiary">
              Leave your email address. A date is not promised.
            </p>

            <form onSubmit={onSubmit} className="mt-8 space-y-4">
              <div>
                <Label htmlFor="waitlist-email" className="mb-2 block text-fg-primary">
                  Email address
                </Label>
                <Input
                  id="waitlist-email"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-11 rounded-lg"
                />
              </div>

              <div className="hidden" aria-hidden>
                <label htmlFor="waitlist-website">Website</label>
                <input
                  id="waitlist-website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {error && (
                <p className="text-sm text-brand" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="relative flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-base font-semibold text-accent-ink transition-colors duration-base ease-exit hover:bg-brand-700 active:scale-[0.98] disabled:opacity-70"
              >
                <span className={loading ? "invisible" : undefined}>{messages.announceCta}</span>
                {loading ? (
                  <Loader2 className="absolute size-5 animate-spin" aria-hidden />
                ) : null}
              </button>

              <p className="text-xs text-fg-tertiary">
                We store your address to write to you about WorkGraph. To have it removed, email{" "}
                {PRIVACY_EMAIL}.{" "}
                <Link className="text-brand underline underline-offset-4" href="/legal/privacy">
                  Privacy policy
                </Link>
              </p>
            </form>

            <div className="mt-8 border-t border-border-default pt-6">
              <p className="text-sm font-semibold text-fg-primary">What to expect while waiting</p>
              <ul className="mt-3 space-y-2" role="list">
                {WAITLIST_EXPECTATIONS.map((item) => (
                  <li key={item} className="flex gap-2 text-sm text-fg-secondary">
                    <span className="text-brand" aria-hidden>
                      •
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

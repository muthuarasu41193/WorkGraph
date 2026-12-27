"use client";

import { useSyncExternalStore } from "react";

const noChange = () => () => {};

function format(iso: string, locale: string | undefined, timeZone?: string): string {
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone });
}

/** A date in the reader's locale and time zone. The server's text has a month name, so it is never ambiguous. */
export function LocalDate({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noChange,
    () => format(iso, undefined),
    () => format(iso, "en-GB", "UTC"),
  );
  return <time dateTime={iso}>{text}</time>;
}

import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Type roles are their own group, so a text colour never removes one.
const twMerge = extendTailwindMerge<"text-role">({
  extend: {
    classGroups: {
      "text-role": [
        {
          "text-role": [
            "display", "title", "heading", "h1", "h2", "subheading", "card-title",
            "body", "body-lg", "body-small", "caption", "button", "code",
          ],
        },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100)
}

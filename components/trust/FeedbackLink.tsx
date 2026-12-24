import Link from "next/link"

export function FeedbackLink() {
  return (
    <Link
      href="/#contact"
      className="mt-4 inline-flex min-h-11 items-center text-sm text-fg-tertiary underline underline-offset-4 hover:text-brand"
    >
      Send feedback to a person
    </Link>
  )
}

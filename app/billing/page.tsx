import { redirect } from "next/navigation"

/** /billing is the old name. The account page handles signed-out visitors by sending them to login. */
export default function BillingRedirectPage() {
  redirect("/account/subscription")
}

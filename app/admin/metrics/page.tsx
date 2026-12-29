import { redirect } from "next/navigation";

import { requireStaffPage } from "@/lib/access/require-staff";

/** Product metrics moved into the daily dashboard; old bookmarks still work. */
export default async function AdminMetricsPage() {
  await requireStaffPage("admin");
  redirect("/admin");
}

/**
 * Shared shell for every admin page: role badge and navigation. Staff only (support and up);
 * everyone else gets the 404 page. Each page still checks its own minimum role.
 */
import { AdminNav, type AdminNavGroup, type AdminNavLink } from "@/components/admin/AdminNav";
import { RoleBadge } from "@/components/admin/AdminBits";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaffPage("support");
  // Pages that need the admin role are only listed for people who can open them.
  const full = can(role, "read_audit");
  const link = (href: string, label: string, show = true): AdminNavLink[] => (show ? [{ href, label }] : []);

  const groups: AdminNavGroup[] = [
    { title: "Every day", links: [...link("/admin", "Dashboard"), ...link("/admin/analytics", "Detailed analytics")] },
    {
      title: "Money",
      links: [
        ...link("/admin/payments", "Payments"),
        ...link("/admin/subscriptions", "Subscriptions"),
        ...link("/admin/plans", "Plans"),
        ...link("/admin/vault-payouts", "Vault payouts", full),
        ...link("/admin/vault-refunds", "Vault refunds", full),
      ],
    },
    {
      title: "People",
      links: [
        ...link("/admin/users", "Users"),
        ...link("/admin/staff", "Staff", can(role, "manage_staff")),
        ...link("/admin/ambassadors", "Ambassadors", full),
      ],
    },
    {
      title: "Content",
      links: [
        ...link("/admin/questions", "Questions"),
        ...link("/admin/debriefs", "Debriefs", full),
        ...link("/admin/vault-reports", "Vault reports", full),
        ...link("/admin/inventory", "Job inventory", full),
      ],
    },
    {
      title: "Settings",
      links: [
        ...link("/admin/features", "Features"),
        ...link("/admin/simulator", "Simulator"),
        ...link("/admin/audit", "Audit log", full),
      ],
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-wide-max)] lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
      <aside className="border-b border-hairline bg-surface-raised px-2 py-3 lg:border-b-0 lg:border-r lg:py-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 px-3">
          <span className="text-role-body font-medium text-fg-primary">WorkGraph admin</span>
          <RoleBadge role={role} />
          {role === "support" ? <span className="text-role-caption text-fg-secondary">Read-only</span> : null}
        </div>
        <AdminNav groups={groups} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

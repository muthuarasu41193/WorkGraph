/**
 * Shared shell for every admin page: role badge and navigation. Staff only (support and up);
 * everyone else gets the 404 page. Each page still checks its own minimum role.
 */
import { PageContainer } from "@/components/ui/page-container";
import { AdminNav, type AdminNavLink } from "@/components/admin/AdminNav";
import { RoleBadge } from "@/components/admin/AdminBits";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaffPage("support");

  const links: AdminNavLink[] = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/simulator", label: "Simulator" },
    { href: "/admin/analytics", label: "Analytics" },
    { href: "/admin/payments", label: "Payments" },
    { href: "/admin/subscriptions", label: "Subscriptions" },
    { href: "/admin/plans", label: "Plans" },
    { href: "/admin/features", label: "Features" },
    { href: "/admin/questions", label: "Questions" },
  ];
  if (can(role, "read_audit")) {
    links.push(
      { href: "/admin/audit", label: "Audit log" },
      { href: "/admin/metrics", label: "Metrics" },
      { href: "/admin/inventory", label: "Inventory" },
      { href: "/admin/vault-payouts", label: "Vault payouts" },
      { href: "/admin/vault-refunds", label: "Vault refunds" },
      { href: "/admin/vault-reports", label: "Vault reports" },
      { href: "/admin/debriefs", label: "Debriefs" },
    );
  }
  if (can(role, "manage_staff")) links.push({ href: "/admin/staff", label: "Staff" });

  return (
    <div>
      <div className="border-b border-hairline bg-surface-raised">
        <PageContainer gap="none" className="flex flex-col gap-2 py-3">
            <div className="flex items-center gap-3">
              <span className="text-role-body font-medium text-fg-primary">WorkGraph admin</span>
              <RoleBadge role={role} />
              {role === "support" ? <span className="text-role-caption text-fg-secondary">Read-only</span> : null}
            </div>
            <AdminNav links={links} />
        </PageContainer>
      </div>
      {children}
    </div>
  );
}

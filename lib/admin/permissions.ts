/** Who may do what in the admin panel. Pure. Roles always come from the server. */
import type { StaffRole } from "@/lib/access/types";

export type AdminCapability = "read" | "write" | "export" | "manage_staff" | "read_audit";

const MATRIX: Record<StaffRole, readonly AdminCapability[]> = {
  founder: ["read", "write", "export", "manage_staff", "read_audit"],
  admin: ["read", "write", "export", "read_audit"],
  support: ["read"],
};

export function can(role: StaffRole | null | undefined, capability: AdminCapability): boolean {
  return role ? MATRIX[role].includes(capability) : false;
}

/** Whether `actor` may act on an account that holds `targetRole` (null = ordinary user). */
export function canActOnTarget(
  actor: { id: string; role: StaffRole },
  target: { id: string; role: StaffRole | null },
): { ok: true } | { ok: false; reason: "self" | "founder_target" | "staff_target" } {
  if (actor.id === target.id) return { ok: false, reason: "self" };
  if (target.role === "founder") return { ok: false, reason: "founder_target" };
  if (target.role !== null && actor.role !== "founder") return { ok: false, reason: "staff_target" };
  return { ok: true };
}

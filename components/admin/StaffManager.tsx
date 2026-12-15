"use client";

import { useState } from "react";

import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { useAdminAction } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { formFieldClasses } from "@/lib/form-field-styles";
import { cn } from "@/lib/utils";

export type StaffMember = { userId: string; label: string; role: "founder" | "admin" | "support" };

export function StaffManager({ members, selfId }: { members: StaffMember[]; selfId: string }) {
  const { submit, busy, feedback } = useAdminAction("/api/admin/staff");
  const [identifier, setIdentifier] = useState("");
  const [role, setRole] = useState<"admin" | "support">("support");

  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="min-h-6 text-role-body-small">
        {feedback.kind === "ok" ? <span>{feedback.message}</span> : null}
        {feedback.kind === "error" ? <span className="text-danger">{feedback.message}</span> : null}
      </div>
      <form
        aria-label="Add staff member"
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await submit({ action: "add", identifier, role }, "Staff member added.")) setIdentifier("");
        }}
      >
        <div className="flex min-w-64 flex-1 flex-col gap-1">
          <label htmlFor="st-id" className="text-role-caption text-fg-secondary">User email or id</label>
          <input id="st-id" required maxLength={254} value={identifier} onChange={(e) => setIdentifier(e.target.value)} className={formFieldClasses} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="st-role" className="text-role-caption text-fg-secondary">Role</label>
          <select id="st-role" value={role} onChange={(e) => setRole(e.target.value as "admin" | "support")} className={cn(formFieldClasses, "h-10")}>
            <option value="support">Support (read-only)</option>
            <option value="admin">Admin (can change users)</option>
          </select>
        </div>
        <Button type="submit" disabled={busy || identifier.trim().length < 3}>Add</Button>
      </form>

      <ul className="divide-y divide-hairline rounded-control border border-hairline" aria-label="Staff">
        {members.map((member) => {
          const locked = member.role === "founder" || member.userId === selfId;
          return (
            <li key={member.userId} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="break-all text-role-body text-fg-primary">
                {member.label} <span className="text-fg-secondary">({member.role}{member.userId === selfId ? ", you" : ""})</span>
              </span>
              {locked ? (
                <span className="text-role-caption text-fg-secondary">{member.role === "founder" ? "Founders are changed in SQL only" : "You cannot change your own role"}</span>
              ) : (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => submit({ action: "set_role", userId: member.userId, role: member.role === "admin" ? "support" : "admin" }, "Role changed.")}
                  >
                    Make {member.role === "admin" ? "support" : "admin"}
                  </Button>
                  <ConfirmAction
                    trigger="Remove"
                    size="sm"
                    title="Remove this staff member?"
                    description={`${member.label} loses all admin access immediately. This is recorded in the audit log.`}
                    confirmLabel="Remove"
                    disabled={busy}
                    onConfirm={async () => { await submit({ action: "remove", userId: member.userId }, "Staff member removed."); }}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

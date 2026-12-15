import { Button } from "@/components/ui/button";
import { formFieldClasses } from "@/lib/form-field-styles";
import { USER_PLAN_FILTERS, USER_SORTS, type UserListQuery } from "@/lib/admin/schemas";
import { cn } from "@/lib/utils";

const SORT_LABEL: Record<(typeof USER_SORTS)[number], string> = { newest: "Newest first", oldest: "Oldest first", name: "Name A-Z", email: "Email A-Z" };

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-36 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-role-caption text-fg-secondary">{label}</label>
      {children}
    </div>
  );
}

/** Plain GET form: filters live in the URL, so the page works without scripts and can be shared. */
export function UserFilters({ query, canExport }: { query: UserListQuery; canExport: boolean }) {
  const hidden = (key: keyof UserListQuery) => (query[key] ? <input key={key} type="hidden" name={key} value={String(query[key])} /> : null);
  return (
    <div className="mb-6 space-y-3">
      <form method="get" action="/admin/users" role="search" aria-label="Find users" className="flex flex-wrap items-end gap-3">
        <Field id="f-q" label="Search name, email or id">
          <input id="f-q" name="q" defaultValue={query.q ?? ""} maxLength={100} className={formFieldClasses} />
        </Field>
        <Field id="f-plan" label="Plan">
          <select id="f-plan" name="plan" defaultValue={query.plan ?? ""} className={cn(formFieldClasses, "h-10")}>
            <option value="">Any</option>
            {USER_PLAN_FILTERS.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </Field>
        <Field id="f-role" label="Role">
          <select id="f-role" name="role" defaultValue={query.role ?? ""} className={cn(formFieldClasses, "h-10")}>
            <option value="">Any</option>
            <option value="founder">Founder</option>
            <option value="admin">Admin</option>
            <option value="support">Support</option>
          </select>
        </Field>
        <Field id="f-status" label="Status">
          <select id="f-status" name="status" defaultValue={query.status ?? ""} className={cn(formFieldClasses, "h-10")}>
            <option value="">Any</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </Field>
        <Field id="f-since" label="Signed up since">
          <input id="f-since" type="date" name="since" defaultValue={query.since ?? ""} className={cn(formFieldClasses, "h-10")} />
        </Field>
        <Field id="f-sort" label="Sort">
          <select id="f-sort" name="sort" defaultValue={query.sort} className={cn(formFieldClasses, "h-10")}>
            {USER_SORTS.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
          </select>
        </Field>
        <Button type="submit">Apply</Button>
      </form>
      {canExport ? (
        <form method="post" action="/api/admin/users/export" aria-label="Export users" className="flex flex-wrap items-center gap-3">
          {(["q", "plan", "role", "status", "since", "sort"] as const).map(hidden)}
          <Button type="submit" variant="outline">Download CSV (up to 2,000 users)</Button>
          <span className="text-role-caption text-fg-secondary">Metadata only: id, email, name, signup date, plan state, status. The download is logged.</span>
        </form>
      ) : null}
    </div>
  );
}

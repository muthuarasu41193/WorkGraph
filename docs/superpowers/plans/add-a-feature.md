# How to add a paid feature (for example "AI Interview Coach")

Registering a feature key in the admin panel does **not** make anything in the product use it.
It adds a row to the catalog and nothing else. A developer still has to call the access check in
the feature's route. This page lists every step, in order. Skipping the code steps leaves a key
that does nothing.

Example key used below: `interview_coach`.

## 1. Add the key to the code

`lib/subscription/features.ts`: add `"interview_coach"` to `PAID_FEATURES`. TypeScript then
makes you handle it everywhere that lists features.

`lib/access/limits.ts`: add it to `LIMIT_KEY`, and add a matching built-in monthly limit to
`LIMITS` in `lib/subscription/index.ts` for free and for each paid tier. These built-in numbers are
what the site uses before the plan tables exist, and for any plan that has no saved row for the
feature. A feature with no built-in number fails closed (nobody on the free plan can use it).

## 2. Allow its usage rows (database)

`feature_usage` only accepts known feature keys. Add a migration that extends the
`feature_usage_feature_check` constraint the way `supabase/migrations/20261221120000_ai_limits_and_cost.sql`
did for `resume_parse`, and insert the `features` row in the same file. Append the migration to
`supabase/founder-panel-run-now.sql` before the founder-seeding statement. Until this runs, uses
of the new key cannot be recorded.

## 3. Register the key in the catalog

Either in the same migration (`insert into public.features ... on conflict do nothing`) or in the
admin panel at `/admin/features` ("Register a feature key"). Use a lowercase key made of letters,
numbers and underscores. The screen records who did it in the audit log. It does not change
the code or any plan.

## 4. Assign limits per plan

`/admin/features`, "Limits per plan". Set uses per month for each plan:
`-1` unlimited, `0` not included, a number for a cap. A blank cell keeps the built-in value from
step 1. People who already hold a Pass are affected by the Pass columns straight away; changes
reach every server within about half a minute.

## 5. Call the check in the route

For an AI feature, use the gate. It checks the plan, reserves one use atomically, applies the
per-user daily ceiling, and tracks cost:

```ts
const gate = await gateAiFeature(userId, "interview_coach");
if (!gate.ok) return aiLimitResponse(gate.entitlement); // 402 limit_reached with /pricing
try {
  // ... do the work, going through trackedChatCompletion for any model call ...
  await gate.commit();
} catch (error) {
  await gate.release(); // give the use back when the work fails
  throw error;
}
```

For a feature that is not AI, call `canUse(userId, "interview_coach")` from
`lib/subscription/entitlements.ts`, return the 402 `limit_reached` shape when `allowed` is false,
and record the use after success with `recordUsage(userId, "interview_coach")`.
`userId` always comes from the signed-in session, never from the request body.

## 6. Tests

- A decision test for the new key in `lib/access/__tests__` (free under and at the limit, Pass, founder, switched off).
- A route test that a user at the limit gets 402 and the work is not done.
- Run `npm run typecheck`, `npm test`, `npm run build`.

## What the admin can do afterwards, without code

- Switch the feature off for everyone (the founder is never blocked).
- Change any plan's limit for it.
- Grant or block it for one user from the user page.
- Check the result for one user and feature in `/admin/simulator`.

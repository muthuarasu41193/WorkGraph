# Design rework: shared rules

Colours and fonts come from `app/tokens.css` and `docs/ART_DIRECTION.md` (quiet tool). Do not add colour literals.

## Page layout

Every signed-in page wraps its content in `PageContainer` (`components/ui/page-container.tsx`). Never hand-write `mx-auto max-w-*` for a page.

| `width` | Max width | Use for |
|---|---|---|
| `wide` | 1680px | List plus detail, boards, tables (jobs, tracker) |
| `default` | 1120px | Dashboards and mixed content |
| `reading` | 760px | Prose, single forms, settings, errors |

- Side padding is `--layout-gutter` (16 / 24 / 32px). Do not add horizontal padding on the container.
- The top bar reads `data-page-width` and lines up with the page by itself.
- Vertical padding: `py-3 lg:py-4` on work surfaces, `py-8` on reading pages.

## Page header

Use `PageHeader` (`components/ui/page-header.tsx`): one visible `h1`, an optional one-sentence description, optional actions. Sections below use `Section` (`h2`).

When a page under `/jobs/[id]`, `/tracker`, `/notes` or `/onboarding` gets a `PageHeader`, also stop `AppShell` printing its screen-reader-only `h1` for that route, as done for `/jobs`.

## Lists

Rows divided by hairlines (`divide-y divide-hairline border-y`), not a card per item.

## Spacing

4px scale only (`--space-*`). Between sections 32px, inside a card 16 to 20px, between related lines 8px.

## Split panes

For list plus detail, give each pane `wg-split-pane` (fills the screen under the top bar from 1024px up). Keep text inside a wide pane at `max-w-4xl` or less.

## States

| State | Use |
|---|---|
| Loading | `PageSkeleton` inside `DelayedSkeleton` |
| Empty | `components/states/EmptyState` (says why, offers one action) |
| Failed to load | `components/states/ErrorState` |
| Route crash | `components/states/RouteError` |

## Every page must

- Have 44px touch targets (`min-h-11`, or `Button`, which extends its hit area on touch screens).
- Keep the visible focus ring (`FOCUS_RING`).
- Have no horizontal scroll at 375, 768, 1024 and 1440px.
- Read well in the dark theme.
- Add no motion that ignores `prefers-reduced-motion`.
- Not repeat the top-bar search when the page has its own.

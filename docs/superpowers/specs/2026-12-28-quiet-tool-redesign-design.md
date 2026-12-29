# WorkGraph redesign: "Quiet tool"

**Date:** 28 December 2026
**Status:** Approved to build. The owner chose look A and asked for no further approval stops before it goes live.
**Built against:** `origin/main` at `e5c300b`.

## Intent

The pages looked basic and AI generated. Every page should look and feel like one professional, minimal, fast product that is easy to use.

## Scope

Front end only: no change to features, data, APIs, database, pricing, access rules, menu items or page addresses. Wording stays, except a label repeated on every row of a list, which is said once.

## Approaches

| Look | Gain | Cost |
|---|---|---|
| **A. Quiet tool (chosen)** | Sharp, compact, good for lists and tools | Denser for first-time users |
| B. Editorial | Calm, good for reading | Weak for jobs and tracker |
| C. Soft panels | Friendly | Less per screen, closer to a generic look |

Way of building: restyle the shared pieces (tokens, type, shell, components), then adjust page layouts. Rebuilding page by page or moving to another component library was rejected as slower and riskier.

## The look

- Colour: white page and fields, `#fafafa` sidebar, neutral greys, emerald `#0f5c2e` only for the main action, links, focus and selection. Values live in `app/tokens.css`, mirrored in `lib/design-tokens.ts`.
- Type: Inter only. Page titles 22px in the app and up to 28px on plain `h1`, section titles 17px, body 14px, secondary 13px. Fields are 16px on phones.
- Shape: 6px controls, 8px panels, no pill filters, shadows only on overlays.
- Motion: 120ms colour changes. Reduced motion respected.
- Lists are hairline-divided rows, not a card per item.
- A page with input and results puts them side by side from 1024px. Long pasted text scrolls inside its box.

## Checks

`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, then pages viewed at 375px and desktop width. Signed-in pages need the owner's sign-in to view.

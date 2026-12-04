> Generated from GitHub `origin/main` (commit 8fcd9c9), not the local checkout.

# Theme

## Token summary (Signal Stamp)

Light: surface #f5f6f8, raised #ffffff, sunken #e8ebf0; ink #111827, muted #4b5563, subtle #606978; hairline #e5e7eb; accent (deep red) #a11f2b on white, wash #f8e8ea; highlight (gold, rare) #c48a00, wash #fff6dc; positive #1b6b43; caution #8a5a10; danger #9b2c2c.
Dark: surface #101418, raised #1a2028, sunken #0b0e12; ink #eef2f6; accent #f0a8ae; highlight #e8c45a.
Type: Newsreader (titles), Inter / Public Sans (UI and body), JetBrains Mono (code). Spacing 4/8/12/16/20/24/32/48. Radius: control 6, input/card 8. Shadows: flat by default, raised 0 1px 2px, overlay 0 12px 32px. Page max 1120px.
Rules (docs/ART_DIRECTION.md, docs/VOICE.md): no gradients as decoration, no glow, no all-caps eyebrows, no single coloured headline word, sentence case, no invented stats or testimonials.

## Raw sources

### `app/tokens.css`

```css
/* WorkGraph token definition. Color literals live in this file only.
   Signal Stamp palette: docs/ART_DIRECTION.md
   lib/design-tokens.ts mirrors the values for email, charts, and OG images. */

:root,
[data-theme="light"] {
  color-scheme: light;

  --surface: #f5f6f8;
  --surface-raised: #ffffff;
  --surface-sunken: #e8ebf0;
  /* Typography ink: primary / secondary / tertiary (min 4.5:1 on white) */
  --ink: #111827;
  --ink-muted: #4b5563;
  /* Tertiary: Tailwind gray-500 is #6b7280 on pure white; darken slightly so
     caption text still clears 4.5:1 on --surface (#f5f6f8). */
  --ink-subtle: #606978;
  /* Soft hairline — 1px borders on white / raised surfaces */
  --hairline: #e5e7eb;
  --accent: #a11f2b;
  --accent-ink: #ffffff;
  --positive: #1b6b43;
  --caution: #8a5a10;
  --danger: #9b2c2c;
  --accent-wash: #f8e8ea;
  --positive-wash: #e4f2ea;
  --caution-wash: #f8eed9;
  --danger-wash: #f8e6e3;
  --ink-wash: #e8ebf0;
  --highlight: #c48a00;
  --highlight-ink: #14181f;
  --highlight-wash: #fff6dc;
  /* Modal scrim stays dark in both themes. Opacity is applied by the utility. */
  --scrim: #14181f;

  --shadow-flat: 0 0 #0000;
  --shadow-raised: 0 1px 2px rgb(20 24 31 / 0.08);
  --shadow-overlay: 0 12px 32px rgb(20 24 31 / 0.18);

  --duration-fast: 120ms;
  --duration-base: 180ms;
  --duration-slow: 260ms;
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-exit: cubic-bezier(0.4, 0, 1, 1);

  /* Radius: buttons/tags 6 · cards/inputs 8 · avatars/pills full */
  --radius-control: 6px;
  --radius-button: 6px;
  --radius-tag: 6px;
  --radius-input: 8px;
  --radius-card: 8px;
  --radius-overlay: 8px;
  --radius-full: 999px;

  --border-hairline: 1px;
  --border-strong: 1px;

  /* 4px-based scale — only these steps in UI rhythm */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-7: 32px;
  --space-8: 48px;
  /* Legacy aliases (map onto the closed scale) */
  --space-9: 48px;
  --space-10: 48px;

  --layout-page-max: 1120px;
  --layout-page-pad: 32px;
  --layout-page-pad-mobile: 16px;
  --layout-section-gap: 32px;
  --layout-section-title-gap: 12px;
  --layout-card-pad: 20px;
  --layout-card-pad-mobile: 16px;
  --layout-card-gap: 16px;
  --layout-stack-tight: 8px;
  --layout-stack-group: 16px;

  --z-base: 0;
  --z-sticky: 10;
  --z-nav: 20;
  --z-overlay: 40;
  --z-modal: 50;
  --z-toast: 60;
  --z-tooltip: 70;

  /* Trademark marks. These are not UI colors. */
  --mark-google-blue: #4285f4;
  --mark-google-green: #34a853;
  --mark-google-yellow: #fbbc05;
  --mark-google-red: #ea4335;
  --mark-microsoft-red: #f25022;
  --mark-microsoft-blue: #00a4ef;
  --mark-microsoft-green: #7fba00;
  --mark-microsoft-yellow: #ffb900;
  --mark-slack-red: #e01e5a;
  --mark-slack-blue: #36c5f0;
  --mark-slack-green: #2eb67d;
  --mark-slack-yellow: #ecb22e;
  --mark-reddit: #ff4500;
  --mark-discord: #5865f2;
  --mark-slack-aubergine: #4a154b;
  --mark-linkedin: #0a66c2;
  --mark-github: #24292f;
  --mark-indeed: #003a9b;
  --mark-naukri: #0552f0;
  --mark-glassdoor: #00a162;
  --mark-x: #000000;
  --mark-meta: #0668e1;
  --mark-amazon: #ff9900;
  --mark-stripe: #635bff;
  --mark-netflix: #e50914;
  --mark-airbnb: #ff5a5f;
  --mark-databricks: #ff3621;
  --mark-hn: #ff6600;
  --mark-wellfound: #059669;
  --mark-remoteok: #0891b2;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;

    --surface: #101418;
    --surface-raised: #1a2028;
    --surface-sunken: #0b0e12;
    --ink: #eef2f6;
    --ink-muted: #c5cdd6;
    --ink-subtle: #9aa5b2;
    --hairline: #6b7a8a;
    --accent: #f0a8ae;
    --accent-ink: #1a1214;
    --positive: #8fcbb0;
    --caution: #e2c48a;
    --danger: #f0b2aa;
    --accent-wash: #3a2226;
    --positive-wash: #1a2e24;
    --caution-wash: #332815;
    --danger-wash: #3a2220;
    --ink-wash: #24303a;
    --highlight: #e8c45a;
    --highlight-ink: #14181f;
    --highlight-wash: #2e2810;
    --scrim: #14181f;

    --shadow-raised: 0 1px 2px rgb(0 0 0 / 0.4);
    --shadow-overlay: 0 12px 32px rgb(0 0 0 / 0.5);
  }
}

:root[data-theme="dark"],
[data-theme="dark"] {
  color-scheme: dark;

  --surface: #101418;
  --surface-raised: #1a2028;
  --surface-sunken: #0b0e12;
  --ink: #eef2f6;
  --ink-muted: #c5cdd6;
  --ink-subtle: #9aa5b2;
  --hairline: #6b7a8a;
  --accent: #f0a8ae;
  --accent-ink: #1a1214;
  --positive: #8fcbb0;
  --caution: #e2c48a;
  --danger: #f0b2aa;
  --accent-wash: #3a2226;
  --positive-wash: #1a2e24;
  --caution-wash: #332815;
  --danger-wash: #3a2220;
  --ink-wash: #24303a;
  --highlight: #e8c45a;
  --highlight-ink: #14181f;
  --highlight-wash: #2e2810;
  --scrim: #14181f;

  --shadow-raised: 0 1px 2px rgb(0 0 0 / 0.4);
  --shadow-overlay: 0 12px 32px rgb(0 0 0 / 0.5);
}

```

### `app/typography.css`

```css
/* WorkGraph typography — Inter (UI) + Newsreader (page titles / hero only) */

:root {
  --wg-font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --wg-font-heading: var(--font-display-face), ui-serif, Georgia, serif;
  --wg-font-display: var(--font-display-face), ui-serif, Georgia, serif;
  --wg-font-mono: var(--font-jetbrains), ui-monospace, "SFMono-Regular", monospace;

  /* display — page / marketing hero */
  --type-display-size: 36px;
  --type-display-leading: 44px;
  --type-display-tracking: -0.01em;
  --type-display-weight: 600;

  /* h1 — page titles */
  --type-title-size: 28px;
  --type-title-leading: 36px;
  --type-title-tracking: -0.01em;
  --type-title-weight: 600;

  /* h2 — section titles (sans) */
  --type-h2-size: 20px;
  --type-h2-leading: 28px;
  --type-h2-tracking: 0em;
  --type-h2-weight: 600;

  /* card-title — job titles, card headings */
  --type-card-title-size: 16px;
  --type-card-title-leading: 24px;
  --type-card-title-tracking: 0em;
  --type-card-title-weight: 600;

  /* body — default UI copy */
  --type-body-size: 14px;
  --type-body-leading: 20px;
  --type-body-tracking: 0em;
  --type-body-weight: 400;

  /* body-lg — intro paragraphs */
  --type-body-lg-size: 16px;
  --type-body-lg-leading: 24px;
  --type-body-lg-tracking: 0em;
  --type-body-lg-weight: 400;

  /* caption — meta, tags, helper (minimum size in the system) */
  --type-caption-size: 12px;
  --type-caption-leading: 16px;
  --type-caption-tracking: 0em;
  --type-caption-weight: 500;

  /* button */
  --type-button-size: 14px;
  --type-button-leading: 20px;
  --type-button-tracking: 0em;
  --type-button-weight: 500;

  /* code — never below caption */
  --type-code-size: 12px;
  --type-code-leading: 16px;
  --type-code-tracking: 0em;
  --type-code-weight: 500;

  /* Legacy aliases used by older utilities */
  --type-heading-size: var(--type-title-size);
  --type-heading-leading: var(--type-title-leading);
  --type-heading-tracking: var(--type-title-tracking);
  --type-heading-weight: var(--type-title-weight);
  --type-subheading-size: var(--type-h2-size);
  --type-subheading-leading: var(--type-h2-leading);
  --type-subheading-tracking: var(--type-h2-tracking);
  --type-subheading-weight: var(--type-h2-weight);
  --type-body-small-size: var(--type-body-size);
  --type-body-small-leading: var(--type-body-leading);
  --type-body-small-tracking: var(--type-body-tracking);
  --type-body-small-weight: var(--type-body-weight);

  --wg-leading-body: calc(var(--type-body-leading) / var(--type-body-size));
  --wg-leading-heading: calc(var(--type-title-leading) / var(--type-title-size));
  --wg-tracking-body: 0em;
  --wg-tracking-heading: -0.01em;

  /* Remapped scale (no step below 12px) */
  --wg-text-xs: var(--type-caption-size);
  --wg-text-sm: var(--type-body-size);
  --wg-text-base: var(--type-body-lg-size);
  --wg-text-md: var(--type-body-lg-size);
  --wg-text-lg: var(--type-h2-size);
  --wg-text-xl: var(--type-title-size);
  --wg-text-2xl: var(--type-display-size);
  --wg-text-3xl: var(--type-display-size);
}

@layer base {
  html {
    font-family: var(--wg-font-sans);
    letter-spacing: var(--wg-tracking-body);
    font-feature-settings: "kern" 1, "liga" 1;
  }

  body {
    font-weight: var(--type-body-weight);
    font-size: var(--type-body-size);
    line-height: var(--type-body-leading);
    letter-spacing: var(--type-body-tracking);
    font-variant-numeric: tabular-nums;
    color: var(--ink-muted);
  }

  h1 {
    font-family: var(--wg-font-heading);
    font-size: var(--type-title-size);
    line-height: var(--type-title-leading);
    letter-spacing: var(--type-title-tracking);
    font-weight: var(--type-title-weight);
    color: var(--ink);
  }

  h2 {
    font-family: var(--wg-font-sans);
    font-size: var(--type-h2-size);
    line-height: var(--type-h2-leading);
    letter-spacing: var(--type-h2-tracking);
    font-weight: var(--type-h2-weight);
    color: var(--ink);
  }

  h3,
  h4,
  h5,
  h6 {
    font-family: var(--wg-font-sans);
    font-size: var(--type-card-title-size);
    line-height: var(--type-card-title-leading);
    letter-spacing: var(--type-card-title-tracking);
    font-weight: var(--type-card-title-weight);
    color: var(--ink);
  }

  p,
  li,
  dd,
  dt {
    font-weight: var(--type-body-weight);
    font-size: var(--type-body-size);
    line-height: var(--type-body-leading);
    letter-spacing: var(--type-body-tracking);
    color: var(--ink-muted);
  }

  small,
  .text-muted,
  [data-slot="card-description"] {
    font-size: var(--type-caption-size);
    line-height: var(--type-caption-leading);
    font-weight: var(--type-caption-weight);
    color: var(--ink-subtle);
  }

  label {
    font-size: var(--type-body-size);
    line-height: var(--type-body-leading);
    font-weight: 500;
    color: var(--ink-muted);
  }

  strong {
    font-weight: 600;
    color: var(--ink);
  }

  code,
  kbd,
  samp,
  pre {
    font-family: var(--wg-font-mono);
  }

  [data-slot="card-title"] {
    font-family: var(--wg-font-sans);
    font-size: var(--type-card-title-size);
    line-height: var(--type-card-title-leading);
    letter-spacing: var(--type-card-title-tracking);
    font-weight: var(--type-card-title-weight);
    color: var(--ink);
  }
}

@layer utilities {
  .font-numeric,
  .tabular-nums {
    font-variant-numeric: tabular-nums;
    font-feature-settings: "tnum" 1;
  }

  .font-numeric {
    font-family: var(--wg-font-sans);
  }

  .text-role-display {
    font-family: var(--wg-font-display);
    font-size: var(--type-display-size);
    line-height: var(--type-display-leading);
    letter-spacing: var(--type-display-tracking);
    font-weight: var(--type-display-weight);
    color: var(--ink);
  }

  .text-role-title,
  .text-role-heading,
  .text-role-h1 {
    font-family: var(--wg-font-heading);
    font-size: var(--type-title-size);
    line-height: var(--type-title-leading);
    letter-spacing: var(--type-title-tracking);
    font-weight: var(--type-title-weight);
    color: var(--ink);
  }

  .text-role-subheading,
  .text-role-h2 {
    font-family: var(--wg-font-sans);
    font-size: var(--type-h2-size);
    line-height: var(--type-h2-leading);
    letter-spacing: var(--type-h2-tracking);
    font-weight: var(--type-h2-weight);
    color: var(--ink);
  }

  .text-role-card-title {
    font-family: var(--wg-font-sans);
    font-size: var(--type-card-title-size);
    line-height: var(--type-card-title-leading);
    letter-spacing: var(--type-card-title-tracking);
    font-weight: var(--type-card-title-weight);
    color: var(--ink);
  }

  .text-role-body,
  .text-role-body-small {
    font-family: var(--wg-font-sans);
    font-size: var(--type-body-size);
    line-height: var(--type-body-leading);
    letter-spacing: var(--type-body-tracking);
    font-weight: var(--type-body-weight);
  }

  .text-role-body-lg {
    font-family: var(--wg-font-sans);
    font-size: var(--type-body-lg-size);
    line-height: var(--type-body-lg-leading);
    letter-spacing: var(--type-body-lg-tracking);
    font-weight: var(--type-body-lg-weight);
  }

  .text-role-caption {
    font-family: var(--wg-font-sans);
    font-size: var(--type-caption-size);
    line-height: var(--type-caption-leading);
    letter-spacing: var(--type-caption-tracking);
    font-weight: var(--type-caption-weight);
  }

  .text-role-button {
    font-family: var(--wg-font-sans);
    font-size: var(--type-button-size);
    line-height: var(--type-button-leading);
    letter-spacing: var(--type-button-tracking);
    font-weight: var(--type-button-weight);
  }

  .text-role-code {
    font-family: var(--wg-font-mono);
    font-size: var(--type-code-size);
    line-height: var(--type-code-leading);
    letter-spacing: var(--type-code-tracking);
    font-weight: var(--type-code-weight);
  }

  .measure {
    max-width: 68ch;
  }

  .prose-rhythm :is(h1, h2, h3, h4) {
    margin-top: var(--space-5);
    margin-bottom: var(--space-3);
  }

  .prose-rhythm :is(h1, h2, h3, h4):first-child {
    margin-top: 0;
  }

  .prose-rhythm p + p {
    margin-top: var(--space-4);
  }

  .wg-text-heading {
    font-family: var(--wg-font-heading);
    font-weight: var(--type-title-weight);
    line-height: var(--type-title-leading);
    letter-spacing: var(--type-title-tracking);
    color: var(--ink);
  }

  .wg-text-heading-bold {
    font-family: var(--wg-font-heading);
    font-weight: var(--type-title-weight);
    line-height: var(--type-title-leading);
    letter-spacing: var(--type-title-tracking);
    color: var(--ink);
  }

  .wg-text-body {
    font-weight: var(--type-body-weight);
    line-height: var(--type-body-leading);
    letter-spacing: var(--type-body-tracking);
    color: var(--ink-muted);
  }

  .wg-text-secondary {
    font-weight: var(--type-body-weight);
    line-height: var(--type-body-leading);
    color: var(--ink-muted);
  }
}

.wg-hero-heading {
  font-family: var(--wg-font-display);
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  letter-spacing: var(--type-display-tracking);
  font-weight: var(--type-display-weight);
}

.wg-section-heading {
  font-family: var(--wg-font-sans);
  font-size: var(--type-h2-size);
  line-height: var(--type-h2-leading);
  letter-spacing: var(--type-h2-tracking);
  font-weight: var(--type-h2-weight);
}

html,
body {
  max-width: 100%;
}

body {
  overflow-x: clip;
}

```

### `tailwind.config.ts`

```ts
import type { Config } from "tailwindcss";

/**
 * Tailwind color map for Ledger.
 * Values live in app/tokens.css. This file exposes semantic names only.
 * Tailwind v4 also applies app/globals.css `@theme`, which clears the default palette.
 */
const token = (name: string) => `var(--${name})`;

const semanticColors = {
  transparent: "transparent",
  current: "currentcolor",
  inherit: "inherit",
  surface: token("surface"),
  "surface-raised": token("surface-raised"),
  "surface-sunken": token("surface-sunken"),
  ink: token("ink"),
  "ink-muted": token("ink-muted"),
  "ink-subtle": token("ink-subtle"),
  hairline: token("hairline"),
  accent: token("accent"),
  "accent-ink": token("accent-ink"),
  positive: token("positive"),
  caution: token("caution"),
  danger: token("danger"),
  "accent-wash": token("accent-wash"),
  "positive-wash": token("positive-wash"),
  "caution-wash": token("caution-wash"),
  "danger-wash": token("danger-wash"),
  "ink-wash": token("ink-wash"),
  highlight: token("highlight"),
  "highlight-ink": token("highlight-ink"),
  "highlight-wash": token("highlight-wash"),
  scrim: token("scrim"),
  background: token("surface"),
  foreground: token("ink"),
  "foreground-secondary": token("ink-muted"),
  "foreground-muted": token("ink-subtle"),
  card: {
    DEFAULT: token("surface-raised"),
    foreground: token("ink"),
  },
  popover: {
    DEFAULT: token("surface-raised"),
    foreground: token("ink"),
  },
  primary: {
    DEFAULT: token("accent"),
    foreground: token("accent-ink"),
  },
  secondary: {
    DEFAULT: token("surface-sunken"),
    foreground: token("ink"),
  },
  muted: {
    DEFAULT: token("surface-sunken"),
    foreground: token("ink-muted"),
  },
  destructive: token("danger"),
  border: token("hairline"),
  input: token("hairline"),
  ring: token("accent"),
  brand: {
    DEFAULT: token("accent"),
    foreground: token("accent-ink"),
    50: token("accent-wash"),
    100: token("accent-wash"),
    200: token("accent-wash"),
    300: token("accent"),
    400: token("accent"),
    500: token("accent"),
    600: token("accent"),
    700: token("accent"),
    800: token("accent"),
    900: token("accent"),
    950: token("accent"),
  },
  fg: {
    primary: token("ink"),
    secondary: token("ink-muted"),
    tertiary: token("ink-subtle"),
  },
  success: {
    DEFAULT: token("positive"),
    50: token("positive-wash"),
    100: token("positive-wash"),
    foreground: token("positive"),
  },
  warning: {
    DEFAULT: token("caution"),
    50: token("caution-wash"),
    100: token("caution-wash"),
    foreground: token("caution"),
  },
  info: {
    DEFAULT: token("accent"),
    50: token("accent-wash"),
    100: token("accent-wash"),
    foreground: token("accent"),
  },
} as const;

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
    "./utils/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    colors: semanticColors,
    extend: {
      spacing: {
        "space-1": token("space-1"),
        "space-2": token("space-2"),
        "space-3": token("space-3"),
        "space-4": token("space-4"),
        "space-5": token("space-5"),
        "space-6": token("space-6"),
        "space-7": token("space-7"),
        "space-8": token("space-8"),
        "space-9": token("space-9"),
        "space-10": token("space-10"),
      },
      borderRadius: {
        control: token("radius-control"),
        card: token("radius-card"),
        overlay: token("radius-overlay"),
        sm: token("radius-control"),
        md: token("radius-control"),
        lg: token("radius-card"),
        xl: token("radius-card"),
        "2xl": token("radius-overlay"),
        "3xl": token("radius-overlay"),
        "4xl": token("radius-overlay"),
      },
      borderWidth: {
        hairline: token("border-hairline"),
        strong: token("border-strong"),
      },
      boxShadow: {
        flat: token("shadow-flat"),
        raised: token("shadow-raised"),
        overlay: token("shadow-overlay"),
        xs: token("shadow-flat"),
        sm: token("shadow-flat"),
        DEFAULT: token("shadow-raised"),
        md: token("shadow-raised"),
        lg: token("shadow-overlay"),
        xl: token("shadow-overlay"),
        brand: token("shadow-flat"),
      },
      zIndex: {
        base: "var(--z-base)",
        sticky: "var(--z-sticky)",
        nav: "var(--z-nav)",
        overlay: "var(--z-overlay)",
        modal: "var(--z-modal)",
        toast: "var(--z-toast)",
        tooltip: "var(--z-tooltip)",
      },
      transitionDuration: {
        fast: token("duration-fast"),
        base: token("duration-base"),
        slow: token("duration-slow"),
      },
      transitionTimingFunction: {
        standard: token("ease-standard"),
        exit: token("ease-exit"),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        heading: ["var(--font-display)", "var(--font-sans)", "ui-serif", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        numeric: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;

```

### `app/globals.css`

```css
@import "tailwindcss";
@config "../tailwind.config.ts";
@import "./tokens.css";
@import "./colors.css";
@import "./typography.css";
@import "./button.css";
@import "./card.css";
@import "./forms.css";
@import "./spacing.css";
@import "./shadows.css";
@import "./motion.css";
@import "./icons.css";
@import "../components/profile/profile-theme.css";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

@custom-variant dark (&:is(.dark *));

:root {
  color-scheme: light;
  --wg-red: var(--wg-primary);
  --wg-red-hover: var(--wg-primary-hover);
  --wg-color-primary: var(--wg-primary);
  --wg-color-primary-dark: var(--wg-primary-hover);
  --wg-color-success: var(--wg-success);
  --wg-color-warning: var(--wg-warning);
  --wg-color-info: var(--wg-info);
  --wg-color-error: var(--wg-error);
  --wg-color-surface: var(--wg-surface);
  --wg-color-surface-variant: var(--wg-bg-secondary);
  --wg-color-border: var(--wg-border);
  --wg-color-text-primary: var(--wg-text-primary);
  --wg-color-text-body: var(--wg-text-secondary);
  --wg-color-text-secondary: var(--wg-text-secondary);
  --wg-color-text-tertiary: var(--wg-text-tertiary);
  --wg-secondary: var(--wg-text-secondary);
  --card: var(--wg-surface);
  --card-foreground: var(--wg-text-primary);
  --popover: var(--wg-surface);
  --popover-foreground: var(--wg-text-primary);
  --primary: var(--wg-primary);
  --primary-foreground: var(--wg-primary-foreground);
  --secondary: var(--wg-bg-secondary);
  --secondary-foreground: var(--wg-text-primary);
  --muted: var(--wg-bg-secondary);
  --muted-foreground: var(--wg-text-tertiary);
  --destructive: var(--wg-error);
  --border: var(--wg-border);
  --input: var(--wg-border);
  --ring: var(--wg-primary);
  --chart-1: var(--wg-brand-600);
  --chart-2: var(--wg-brand-400);
  --chart-3: var(--wg-info);
  --chart-4: var(--wg-success);
  --chart-5: var(--wg-slate-700);
  --radius: var(--wg-radius-lg);
  --sidebar: var(--wg-surface);
  --sidebar-foreground: var(--wg-text-primary);
  --sidebar-primary: var(--wg-primary);
  --sidebar-primary-foreground: var(--wg-primary-foreground);
  --sidebar-accent: var(--wg-surface-hover);
  --sidebar-accent-foreground: var(--wg-text-primary);
  --sidebar-border: var(--wg-border);
  --sidebar-ring: var(--wg-primary);
  --background: var(--wg-bg);
  --foreground: var(--wg-text-primary);
}

[data-theme="dark"] {
  color-scheme: dark;
  --wg-color-success: var(--wg-success);
  --wg-color-warning: var(--wg-warning);
  --wg-color-error: var(--wg-error);
  --wg-color-surface: var(--wg-surface);
  --wg-color-surface-variant: var(--wg-bg-secondary);
  --wg-color-border: var(--wg-border);
  --wg-color-text-primary: var(--wg-text-primary);
  --wg-color-text-body: var(--wg-text-secondary);
  --wg-color-text-secondary: var(--wg-text-secondary);
  --wg-color-text-tertiary: var(--wg-text-tertiary);
}

* {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
  background-color: var(--background);
  transition: background-color var(--duration-base) ease;
}

html,
body {
  transition:
    background-color var(--duration-base) ease,
    color var(--duration-base) ease,
    border-color var(--duration-base) ease;
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
    transition: none;
  }

  html,
  body {
    transition: none;
  }
}

::selection {
  background: color-mix(in srgb, var(--wg-primary) 20%, transparent);
  color: inherit;
}

::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: var(--wg-bg-secondary);
}

::-webkit-scrollbar-thumb {
  background: var(--wg-primary);
  border-radius: 999px;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--wg-primary-hover);
}

*:focus {
  outline: none;
}

*:focus-visible {
  outline: none;
  box-shadow:
    0 0 0 2px var(--background),
    0 0 0 4px var(--accent);
}

section[id] {
  scroll-margin-top: 7rem;
}

html,
body {
  margin: 0;
  padding: 0;
  padding-left: env(safe-area-inset-left);
  padding-right: env(safe-area-inset-right);
  padding-bottom: env(safe-area-inset-bottom);
  max-width: 100%;
  overflow-x: clip;
  font-family: var(--wg-font-sans);
  background: var(--background);
  color: var(--foreground);
}

@media (max-width: 767px) {
  input,
  select,
  textarea {
    font-size: 1rem;
  }

  .wg-touch-target {
    position: relative;
  }

  .wg-touch-target::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: 44px;
    height: 44px;
    transform: translate(-50%, -50%);
  }
}

.wg-label-mono {
  font-family: var(--wg-font-mono);
  font-size: var(--wg-text-xs);
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--wg-text-tertiary);
}

[dir="rtl"] .wg-dir-aware-inline {
  direction: rtl;
}

/* Auth shell: subtle motion + grid (respect reduced motion) */
@keyframes wg-auth-float-a {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(28px, -22px, 0) scale(1.06);
  }
}

@keyframes wg-auth-float-b {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(-24px, 20px, 0) scale(1.05);
  }
}

@keyframes wg-auth-float-c {
  0%,
  100% {
    transform: translate3d(0, 0, 0);
  }
  33% {
    transform: translate3d(14px, 16px, 0);
  }
  66% {
    transform: translate3d(-10px, -12px, 0);
  }
}

.wg-auth-blob-a {
  animation: wg-auth-float-a 16s ease-standard infinite;
}

.wg-auth-blob-b {
  animation: wg-auth-float-b 19s ease-standard infinite;
}

.wg-auth-blob-c {
  animation: wg-auth-float-c 22s ease-standard infinite;
}

.wg-auth-grid {
  background-image:
    linear-gradient(to right, color-mix(in srgb, var(--wg-slate-400) 35%, transparent) 1px, transparent 1px),
    linear-gradient(to bottom, color-mix(in srgb, var(--wg-slate-400) 35%, transparent) 1px, transparent 1px);
  background-size: 48px 48px;
}

.wg-auth-panel {
  background: var(--background);
  border-color: var(--border);
}

@media (prefers-reduced-motion: reduce) {
  .wg-auth-blob-a,
  .wg-auth-blob-b,
  .wg-auth-blob-c {
    animation: none;
  }
}

@keyframes wg-auth-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 12px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.wg-auth-enter {
  animation: wg-auth-enter var(--duration-slow) cubic-bezier(0.22, 1, 0.36, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  .wg-auth-enter {
    animation: none;
  }
}

/* Profile dashboard — playful micro-motion */
@keyframes wg-dash-stat-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes wg-dash-icon-float {
  0%,
  100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(0, -4px, 0);
  }
}

@keyframes wg-job-card-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 18px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.wg-dash-stat-enter {
  animation: wg-dash-stat-enter var(--duration-slow) cubic-bezier(0.22, 1, 0.36, 1) both;
}

.wg-dash-icon-float {
  animation: wg-dash-icon-float var(--duration-slow) ease-standard infinite;
}

.wg-job-card-enter {
  animation: wg-job-card-enter var(--duration-slow) cubic-bezier(0.22, 1, 0.36, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  .wg-dash-stat-enter,
  .wg-job-card-enter {
    animation: none;
  }

  .wg-dash-icon-float {
    animation: none;
  }
}

.wg-no-scrollbar {
  scrollbar-width: none;
}

.wg-no-scrollbar::-webkit-scrollbar {
  display: none;
}

@keyframes wg-modal-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.wg-modal-enter {
  animation: wg-modal-enter var(--duration-base) ease-exit both;
}

@keyframes wg-fade-up {
  from { opacity: 0; transform: translate3d(0, 10px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes hero-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
}

@keyframes hero-bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(6px); }
}

@keyframes hero-badge-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.65; }
}

.animate-\[hero-bob_6s_ease-in-out_infinite\],
.animate-\[hero-bounce_2s_ease-in-out_infinite\],
.animate-\[hero-badge-pulse_3s_ease-in-out_infinite\] {
  animation: none;
}

@keyframes wg-bookmark-bounce {
  0% { transform: scale(1); }
  40% { transform: scale(1.2); }
  100% { transform: scale(1); }
}

@keyframes wg-shake {
  0%,100% { transform: translateX(0); }
  25% { transform: translateX(-2px); }
  75% { transform: translateX(2px); }
}

@keyframes wg-chip-slide-in {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes wg-matched-pulse-30s {
  0%, 3%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--wg-success) 20%, transparent); }
  1.5% { box-shadow: 0 0 0 10px color-mix(in srgb, var(--wg-success) 0%, transparent); }
}

@keyframes wg-new-badge-pulse {
  0%,100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.03); opacity: 0.9; }
}

.wg-section-fade {
  animation: none;
}

@keyframes wg-toast-in {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.wg-toast {
  animation: wg-toast-in var(--duration-slow) ease-exit both;
}

@keyframes wg-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.wg-skeleton-in {
  animation: wg-fade-in var(--duration-base) ease both;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
    transition-duration: var(--duration-fast) !important;
    transition-property: opacity, color, background-color, border-color, outline-color, box-shadow !important;
  }
}

.wg-bookmark-bounce {
  animation: wg-bookmark-bounce var(--duration-slow) ease-exit;
}

.wg-shake {
  animation: wg-shake var(--duration-slow) ease-standard;
}

.wg-chip-enter {
  animation: wg-chip-slide-in var(--duration-base) ease both;
}

.wg-matched-live-pulse,
.wg-new-badge-pulse {
  animation: none;
}

details[data-filter-dropdown="true"] > [data-filter-menu="true"] {
  opacity: 0;
  transform: translateY(6px);
  pointer-events: none;
  transition: opacity var(--duration-base) ease, transform var(--duration-base) ease;
}

details[data-filter-dropdown="true"][open] > [data-filter-menu="true"] {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

@theme {
  --color-*: initial;
  --duration-*: initial;
  --shadow-*: initial;
  --z-index-*: initial;
}

@theme inline {
  --color-transparent: transparent;
  --color-current: currentcolor;
  --color-inherit: inherit;

  --color-surface: var(--surface);
  --color-surface-raised: var(--surface-raised);
  --color-surface-sunken: var(--surface-sunken);
  --color-ink: var(--ink);
  --color-ink-muted: var(--ink-muted);
  --color-ink-subtle: var(--ink-subtle);
  --color-hairline: var(--hairline);
  --color-accent: var(--accent);
  --color-accent-ink: var(--accent-ink);
  --color-positive: var(--positive);
  --color-caution: var(--caution);
  --color-danger: var(--danger);
  --color-accent-wash: var(--accent-wash);
  --color-positive-wash: var(--positive-wash);
  --color-caution-wash: var(--caution-wash);
  --color-danger-wash: var(--danger-wash);
  --color-ink-wash: var(--ink-wash);
  --color-highlight: var(--highlight);
  --color-highlight-ink: var(--highlight-ink);
  --color-highlight-wash: var(--highlight-wash);
  --color-scrim: var(--scrim);

  /* Aliases. Each one points at a semantic token so older class names keep working. */
  --color-background: var(--surface);
  --color-foreground: var(--ink);
  --color-foreground-secondary: var(--ink-muted);
  --color-foreground-muted: var(--ink-subtle);
  --color-card: var(--surface-raised);
  --color-card-foreground: var(--ink);
  --color-popover: var(--surface-raised);
  --color-popover-foreground: var(--ink);
  --color-primary: var(--accent);
  --color-primary-foreground: var(--accent-ink);
  --color-secondary: var(--surface-sunken);
  --color-secondary-foreground: var(--ink);
  --color-muted: var(--surface-sunken);
  --color-muted-foreground: var(--ink-muted);
  --color-accent-foreground: var(--accent-ink);
  --color-destructive: var(--danger);
  --color-border: var(--hairline);
  --color-input: var(--hairline);
  --color-ring: var(--accent);
  --color-sidebar: var(--surface-raised);
  --color-sidebar-foreground: var(--ink);
  --color-sidebar-primary: var(--accent);
  --color-sidebar-primary-foreground: var(--accent-ink);
  --color-sidebar-accent: var(--surface-sunken);
  --color-sidebar-accent-foreground: var(--ink);
  --color-sidebar-border: var(--hairline);
  --color-sidebar-ring: var(--accent);
  --color-chart-1: var(--accent);
  --color-chart-2: var(--caution);
  --color-chart-3: var(--positive);
  --color-chart-4: var(--ink-muted);
  --color-chart-5: var(--ink-subtle);

  --color-brand: var(--accent);
  --color-brand-foreground: var(--accent-ink);
  --color-brand-50: var(--accent-wash);
  --color-brand-100: var(--accent-wash);
  --color-brand-200: var(--accent-wash);
  --color-brand-300: var(--accent);
  --color-brand-400: var(--accent);
  --color-brand-500: var(--accent);
  --color-brand-600: var(--accent);
  --color-brand-700: var(--accent);
  --color-brand-800: var(--accent);
  --color-brand-900: var(--accent);
  --color-brand-950: var(--accent);

  --color-fg-primary: var(--ink);
  --color-fg-secondary: var(--ink-muted);
  --color-fg-tertiary: var(--ink-subtle);
  --color-surface-hover: var(--surface-sunken);
  --color-surface-active: var(--surface-sunken);
  --color-surface-2: var(--surface-sunken);
  --color-border-default: var(--hairline);
  --color-border-strong: var(--hairline);

  --color-success: var(--positive);
  --color-success-50: var(--positive-wash);
  --color-success-100: var(--positive-wash);
  --color-success-foreground: var(--positive);
  --color-warning: var(--caution);
  --color-warning-50: var(--caution-wash);
  --color-warning-100: var(--caution-wash);
  --color-warning-foreground: var(--caution);
  --color-info: var(--accent);
  --color-info-50: var(--accent-wash);
  --color-info-100: var(--accent-wash);
  --color-info-foreground: var(--accent);

  --color-wg-primary: var(--accent);
  --color-wg-primary-dark: var(--accent);
  --color-wg-primary-light: var(--accent);
  --color-wg-primary-hover: var(--accent);
  --color-wg-success: var(--positive);
  --color-wg-warning: var(--caution);
  --color-wg-info: var(--accent);
  --color-wg-accent-blue: var(--accent);
  --color-wg-heading: var(--ink);
  --color-wg-body: var(--ink-muted);
  --color-wg-secondary: var(--ink-muted);
  --color-wg-muted: var(--ink-subtle);
  --color-wg-border: var(--hairline);
  --color-wg-surface: var(--surface-raised);
  --color-wg-surface-secondary: var(--surface-sunken);

  --font-heading: var(--wg-font-heading);
  --font-sans: var(--wg-font-sans);
  --font-mono: var(--wg-font-mono);
  --font-numeric: var(--wg-font-mono);

  --text-xs: 12px;
  --text-xs--line-height: 16px;
  --text-sm: 14px;
  --text-sm--line-height: 20px;
  --text-base: 16px;
  --text-base--line-height: 24px;
  --text-md: 16px;
  --text-md--line-height: 24px;
  --text-lg: 20px;
  --text-lg--line-height: 28px;
  --text-xl: 28px;
  --text-xl--line-height: 36px;
  --text-2xl: 36px;
  --text-2xl--line-height: 44px;
  --text-3xl: 36px;
  --text-3xl--line-height: 44px;

  --leading-body: 20px;
  --leading-heading: 36px;
  --tracking-body: 0em;
  --tracking-heading: -0.01em;

  --max-width-landing: 1200px;
  --radius-sm: var(--radius-control);
  --radius-md: var(--radius-control);
  --radius-lg: var(--radius-card);
  --radius-xl: var(--radius-card);
  --radius-2xl: var(--radius-overlay);
  --radius-3xl: var(--radius-overlay);
  --radius-4xl: var(--radius-overlay);
  --spacing-space-1: var(--space-1);
  --spacing-space-2: var(--space-2);
  --spacing-space-3: var(--space-3);
  --spacing-space-4: var(--space-4);
  --spacing-space-5: var(--space-5);
  --spacing-space-6: var(--space-6);
  --spacing-space-7: var(--space-7);
  --spacing-space-8: var(--space-8);
  --spacing-space-9: var(--space-9);
  --spacing-space-10: var(--space-10);

  --shadow-xs: var(--shadow-flat);
  --shadow-sm: var(--shadow-flat);
  --shadow: var(--shadow-raised);
  --shadow-md: var(--shadow-raised);
  --shadow-lg: var(--shadow-overlay);
  --shadow-xl: var(--shadow-overlay);
  --shadow-2xl: var(--shadow-overlay);
  --shadow-brand: var(--shadow-flat);

  --default-transition-duration: var(--duration-base);
  --default-transition-timing-function: var(--ease-standard);
  --default-border-width: var(--border-hairline);
}

.dark {
  --background: var(--wg-bg);
  --foreground: var(--wg-text-primary);
  --card: var(--wg-surface);
  --card-foreground: var(--wg-text-primary);
  --popover: var(--wg-surface);
  --popover-foreground: var(--wg-text-primary);
  --primary: var(--wg-primary);
  --primary-foreground: var(--wg-primary-foreground);
  --secondary: var(--wg-bg-secondary);
  --secondary-foreground: var(--wg-text-primary);
  --muted: var(--wg-bg-secondary);
  --muted-foreground: var(--wg-text-tertiary);
  --destructive: var(--wg-error);
  --border: var(--wg-border);
  --input: var(--wg-border-strong);
  --ring: var(--wg-primary);
  --chart-1: var(--wg-brand-500);
  --chart-2: var(--wg-brand-400);
  --chart-3: var(--wg-info);
  --chart-4: var(--wg-success);
  --chart-5: var(--wg-slate-400);
  --sidebar: var(--wg-surface);
  --sidebar-foreground: var(--wg-text-primary);
  --sidebar-primary: var(--wg-primary);
  --sidebar-primary-foreground: var(--wg-primary-foreground);
  --sidebar-accent: var(--wg-surface-hover);
  --sidebar-accent-foreground: var(--wg-text-primary);
  --sidebar-border: var(--wg-border);
  --sidebar-ring: var(--wg-primary);
}

@layer base {
  * {
    @apply border-border;
  }
  body {
    @apply bg-background font-sans antialiased;
  }
  html {
    @apply font-sans;
  }

  a,
  button,
  [role="button"],
  input,
  select,
  textarea,
  summary,
  [data-slot="button"],
  [data-slot="checkbox"],
  [data-slot="input"] {
    transition-property: color, background-color, border-color, box-shadow, text-decoration-color, fill, stroke;
    transition-duration: var(--duration-base);
    transition-timing-function: var(--ease-standard);
  }
  a[href]:where(:not([data-slot="button"]):not([role="button"])) {
    text-underline-offset: 4px;
    transition:
      color var(--wg-duration) var(--wg-ease),
      text-decoration-color var(--wg-duration) var(--wg-ease);
  }
  a[href]:where(:not([data-slot="button"]):not([role="button"])):hover {
    text-decoration-line: underline;
    text-decoration-color: currentColor;
  }
}

@utility duration-fast {
  transition-duration: var(--duration-fast);
}
@utility duration-base {
  transition-duration: var(--duration-base);
}
@utility duration-slow {
  transition-duration: var(--duration-slow);
}
@utility ease-standard {
  transition-timing-function: var(--ease-standard);
}
@utility ease-exit {
  transition-timing-function: var(--ease-exit);
}
@utility rounded-control {
  border-radius: var(--radius-control);
}
@utility rounded-card {
  border-radius: var(--radius-card);
}
@utility rounded-overlay {
  border-radius: var(--radius-overlay);
}
@utility shadow-flat {
  box-shadow: var(--shadow-flat);
}
@utility shadow-raised {
  box-shadow: var(--shadow-raised);
}
@utility shadow-overlay {
  box-shadow: var(--shadow-overlay);
}
@utility z-base {
  z-index: var(--z-base);
}
@utility z-sticky {
  z-index: var(--z-sticky);
}
@utility z-nav {
  z-index: var(--z-nav);
}
@utility z-overlay {
  z-index: var(--z-overlay);
}
@utility z-modal {
  z-index: var(--z-modal);
}
@utility z-toast {
  z-index: var(--z-toast);
}
@utility z-tooltip {
  z-index: var(--z-tooltip);
}
@utility border-strong {
  border-width: var(--border-strong);
}
```


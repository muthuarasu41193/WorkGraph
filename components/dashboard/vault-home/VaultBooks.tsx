/** Three standing books. Colours come from the tokens so dark mode follows. */
export function VaultBooks({ className }: { className?: string }) {
  const paper = "color-mix(in srgb, var(--accent) 8%, var(--surface-raised))";
  const paperEdge = "color-mix(in srgb, var(--accent) 16%, var(--surface-sunken))";
  const spine = "color-mix(in srgb, var(--accent) 78%, var(--ink))";
  const cover = "color-mix(in srgb, var(--accent) 82%, var(--surface-raised))";

  return (
    <svg viewBox="0 0 300 210" className={className} aria-hidden focusable="false">
      <ellipse cx="150" cy="197" rx="146" ry="9" style={{ fill: "var(--ink)", opacity: 0.05 }} />
      <path d="M46 66 L58 58 L102 56 L102 196 L46 197 Z" style={{ fill: paper }} />
      <path d="M46 66 L58 58 L58 196 L46 197 Z" style={{ fill: paperEdge }} />
      <path d="M192 54 L232 48 L244 56 L246 192 L194 195 Z" style={{ fill: paper }} />
      <path d="M232 48 L244 56 L246 192 L234 193 Z" style={{ fill: paperEdge }} />
      <path d="M100 24 L116 14 L186 6 L170 18 Z" style={{ fill: paperEdge }} />
      <path d="M100 24 L128 28 L130 203 L100 197 Z" style={{ fill: spine }} />
      <path d="M128 28 L186 16 L188 195 L130 203 Z" style={{ fill: cover }} />
      <path d="M186 6 L190 8 L192 193 L188 195 L186 16 L128 28 L100 24 L170 14 Z" style={{ fill: spine }} />
      <path d="M104 58 L126 61 M104 66 L126 69" style={{ stroke: paperEdge, strokeWidth: 2, opacity: 0.5 }} />
      <path d="M150 62 L170 59 L170 87 L160 80 L150 90 Z" style={{ fill: "none", stroke: "var(--accent-ink)", strokeWidth: 2.5 }} />
    </svg>
  );
}

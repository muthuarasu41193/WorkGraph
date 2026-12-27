/** The four Interview Vault sections, shared by the signed-in and signed-out navigation. */
export type VaultSectionKey = "discover" | "preparation" | "questions" | "contribute";

export type VaultSection = { key: VaultSectionKey; href: string; label: string };

export function vaultSections({ showPrep = false, showQuestions = false } = {}): VaultSection[] {
  const all: (VaultSection & { shown: boolean })[] = [
    { key: "discover", href: "/interview-vault", label: "Discover", shown: true },
    { key: "preparation", href: "/interview-vault/preparation", label: "My preparation", shown: showPrep },
    { key: "questions", href: "/interview-vault/questions", label: "Questions", shown: showQuestions },
    { key: "contribute", href: "/interview-vault/sell", label: "Contribute", shown: true },
  ];
  return all.filter((section) => section.shown).map(({ key, href, label }) => ({ key, href, label }));
}

/** The two pages under Contribute. */
export const CONTRIBUTE_PAGES = [
  { href: "/interview-vault/sell", label: "Write a guide" },
  { href: "/interview-vault/dashboard", label: "My contributions" },
] as const;

const under = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

const SECTION_PATHS: [VaultSectionKey, string[]][] = [
  ["preparation", ["/interview-vault/preparation", "/interview-vault/saved", "/interview-vault/mock"]],
  ["questions", ["/interview-vault/questions"]],
  ["contribute", ["/interview-vault/sell", "/interview-vault/dashboard"]],
];

/** Guides, companies and everything else in the Vault belong to Discover. */
export function activeVaultSection(pathname: string): VaultSectionKey {
  return SECTION_PATHS.find(([, paths]) => paths.some((path) => under(pathname, path)))?.[0] ?? "discover";
}

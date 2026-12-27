import type { VaultLink } from "@/lib/vault/link-events";

/** Best-effort count of a followed suggestion. `keepalive` lets it outlast the navigation. */
export function trackVaultLink(link: VaultLink): void {
  void fetch("/api/vault/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ link }),
    keepalive: true,
  }).catch(() => undefined);
}

/** The sort orders of the guide list. Filtering itself is in ./browse.ts. */
export const VAULT_SORTS = ["relevance", "freshness", "newest"] as const;
export type VaultSort = (typeof VAULT_SORTS)[number];

export function isVaultSort(value: string): value is VaultSort {
  return (VAULT_SORTS as readonly string[]).includes(value);
}

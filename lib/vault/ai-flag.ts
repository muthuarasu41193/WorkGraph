/** Vault AI is on once its tables exist. Setting VAULT_AI_ENABLED=false turns it off. */
export function vaultAiSwitchedOn(env: Partial<Record<string, string | undefined>> = process.env): boolean {
  return env.VAULT_AI_ENABLED?.trim().toLowerCase() !== "false";
}

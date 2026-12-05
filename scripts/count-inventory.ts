/**
 * Count a verifier rows file: npx tsx scripts/count-inventory.ts <rows.jsonl>
 */
import { readFileSync } from "node:fs";

import { renderSummary, summarizeInventory, type InventoryRow } from "../lib/inventory/counts";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npx tsx scripts/count-inventory.ts <rows.jsonl>");
  process.exit(1);
}
const rows = readFileSync(path, "utf8")
  .split("\n")
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line) as InventoryRow);
console.log(renderSummary(summarizeInventory(rows)));

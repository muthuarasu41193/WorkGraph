import type { ResumeItem } from "./schema";

/**
 * Whether the printed page shows this item. The paper and the file check both use it,
 * so a blank item added in the editor is ignored by both.
 */
export function itemHasContent(item: ResumeItem): boolean {
  return Boolean(
    item.heading || item.subheading || item.start || item.end || item.current || item.bullets.length || item.tags.length,
  );
}

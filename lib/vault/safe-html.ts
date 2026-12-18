/**
 * Seller text is shown as HTML to other people, and a seller can write it
 * straight to the database, so it is cleaned when it is read. Only what the
 * guide editor can produce is kept. Server only.
 */
import sanitizeHtml from "sanitize-html";

import { isOffPlatformLink } from "./off-platform";

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "em", "u", "s", "code", "pre", "blockquote",
    "ul", "ol", "li", "a",
  ],
  allowedAttributes: { a: ["href", "target", "rel"], ol: ["start"] },
  allowedSchemes: ["https"],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? "";
      const keep = href.startsWith("https://") && !isOffPlatformLink(href);
      return {
        tagName,
        attribs: keep
          ? { href, target: "_blank", rel: "noopener noreferrer nofollow ugc" }
          : ({} as sanitizeHtml.Attributes),
      };
    },
  },
};

export function sanitizeGuideHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}

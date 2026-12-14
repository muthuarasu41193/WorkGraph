"""Shared helpers: HTTP retries, HTML stripping, content hashing, logging."""

from __future__ import annotations

import hashlib
import html
import logging
import re
import time
from typing import Any

import requests

from app.config import HTTP_MAX_RETRIES, HTTP_TIMEOUT_SECONDS

LOG = logging.getLogger("job_aggregator")


def configure_logging(level: int = logging.INFO) -> None:
    if not logging.root.handlers:
        logging.basicConfig(
            level=level,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
        )


def strip_html_to_text(html: str) -> str:
    """Cheap HTML tag stripper — avoids extra deps (no BeautifulSoup)."""
    if not html:
        return ""
    text = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


MAX_DESCRIPTION_CHARS = 12_000


_LIST_ITEM = re.compile(r"<li\b[^>]*>", re.I)
_BLOCK_TAG = re.compile(r"</?(?:p|div|br|h[1-6]|ul|ol|li|tr|table|section|article|header|footer|blockquote)\b[^>]*>", re.I)
# These sit inside a sentence, so they leave no space behind.
_INLINE_TAG = re.compile(r"</?(?:a|b|i|u|em|strong|span|font|sup|sub|small|mark|code)\b[^>]*>", re.I)


def clean_description(raw: str) -> str:
    """
    Capped plain text from an ATS HTML field (Greenhouse entity-escapes its HTML), with each paragraph,
    heading and list item on its own line. List items start with a bullet.
    """
    text = html.unescape(raw or "")
    text = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", text, flags=re.I)
    # Line breaks in the source are only layout; the tags say where a line ends.
    text = re.sub(r"\s+", " ", text)
    text = _BLOCK_TAG.sub("\n", _LIST_ITEM.sub("\n• ", text))
    text = html.unescape(re.sub(r"<[^>]+>", " ", _INLINE_TAG.sub("", text)))

    lines: list[str] = []
    bullet = False
    for line in text.split("\n"):
        line = " ".join(line.split())
        if line == "•":  # the item's text is in a paragraph of its own
            bullet = True
        elif line:
            lines.append(f"• {line}" if bullet and not line.startswith("•") else line)
            bullet = False
    return "\n".join(lines)[:MAX_DESCRIPTION_CHARS]


# The currencies public.jobs_pay reads back out of a posting.
_PAY_CURRENCIES = frozenset({"USD", "INR", "EUR", "GBP"})


def pay_line(minimum: Any, maximum: Any, currency: Any, *, hourly: bool = False) -> str:
    """The employer's published pay as a line of the posting, or "" when it cannot be stated exactly."""
    code = str(currency or "").upper()
    try:
        low = int(float(minimum or maximum or 0))
        high = int(float(maximum or minimum or 0))
    except (TypeError, ValueError):
        return ""
    if code not in _PAY_CURRENCIES or low <= 0 or high < low:
        return ""
    return f"Pay: {code} {low} - {high}{' per hour' if hourly else ''}"


def canonical_job_text(title: str, company: str, location: str, description: str) -> str:
    """Single string fed into embedding + hashing."""
    parts = [
        (title or "").strip(),
        (company or "").strip(),
        (location or "").strip(),
        (description or "").strip(),
    ]
    return "\n".join(parts)


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def http_get_json(
    url: str,
    *,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> Any | None:
    """
    GET JSON with exponential backoff retries.

    Returns parsed JSON or None if all retries exhausted / non-JSON response.
    """
    merged_headers = {"Accept": "application/json", "User-Agent": "WorkGraphJobAggregator/1.0"}
    if headers:
        merged_headers.update(headers)
    backoff = 1.0
    last_exc: Exception | None = None
    for attempt in range(HTTP_MAX_RETRIES):
        try:
            resp = requests.get(
                url,
                params=params,
                timeout=HTTP_TIMEOUT_SECONDS,
                headers=merged_headers,
            )
            if resp.status_code == 429 or 500 <= resp.status_code < 600:
                LOG.warning("HTTP %s for %s (attempt %s)", resp.status_code, url, attempt + 1)
                time.sleep(backoff)
                backoff = min(backoff * 2, 30)
                continue
            resp.raise_for_status()
            return resp.json()
        except Exception as exc:
            last_exc = exc
            LOG.warning("Request failed %s attempt %s: %s", url, attempt + 1, exc)
            time.sleep(backoff)
            backoff = min(backoff * 2, 30)
    LOG.error("Giving up on %s: %s", url, last_exc)
    return None

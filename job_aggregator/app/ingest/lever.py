"""
Lever public postings JSON API.

Endpoint: GET https://api.lever.co/v0/postings/{site}?mode=json
Returns a JSON array of posting objects.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.ingest.board_http import BoardUnavailable, fetch_board_json
from app.utils import LOG, MAX_DESCRIPTION_CHARS, canonical_job_text, clean_description, pay_line, sha256_hex


def _parse_ms_timestamp(ms: Any) -> datetime | None:
    try:
        n = int(ms)
        dt = datetime.fromtimestamp(n / 1000.0, tz=timezone.utc)
        return dt
    except (TypeError, ValueError, OSError):
        return None


def _pay_line(posting: dict[str, Any]) -> str:
    pay = posting.get("salaryRange")
    if not isinstance(pay, dict):
        return ""
    interval = str(pay.get("interval") or "")
    if not interval.startswith(("per-year", "per-hour")):
        return ""
    return pay_line(pay.get("min"), pay.get("max"), pay.get("currency"), hourly=interval.startswith("per-hour"))


def _build_description(posting: dict[str, Any], commitment: str) -> str:
    """Pay, commitment, opening text, each titled list and the closing text, in the order the posting shows them."""
    html_parts: list[str] = [str(posting.get("description") or "")]
    for block in posting.get("lists") or []:
        if isinstance(block, dict):
            html_parts.append(f"<h3>{block.get('text') or ''}</h3>{block.get('content') or ''}")
    html_parts.append(str(posting.get("additional") or ""))

    parts = [_pay_line(posting), commitment, *(clean_description(part) for part in html_parts)]
    return "\n".join(part for part in parts if part)[:MAX_DESCRIPTION_CHARS]


def fetch_lever_jobs(site: str) -> list[dict[str, Any]]:
    site_slug = site.strip()
    if not site_slug:
        return []

    url = f"https://api.lever.co/v0/postings/{site_slug}"
    payload = fetch_board_json(url, params={"mode": "json"})
    # Historically Lever returned a bare JSON array; some proxies wrap payloads.
    if isinstance(payload, dict) and isinstance(payload.get("data"), list):
        payload = payload["data"]
    if not isinstance(payload, list):
        raise BoardUnavailable("unexpected Lever payload")

    company_display = site_slug.replace("-", " ").title()

    normalized: list[dict[str, Any]] = []
    for posting in payload:
        if not isinstance(posting, dict):
            continue
        pid = posting.get("id")
        if not pid:
            continue

        apply_url = str(posting.get("hostedUrl") or posting.get("applyUrl") or "").strip()
        if not apply_url:
            continue

        title = str(posting.get("text") or "").strip()
        # Lever uses categories for structured meta
        categories = posting.get("categories")
        location = ""
        commitment = ""
        team = ""
        if isinstance(categories, dict):
            location = str(categories.get("location") or "").strip()
            commitment = str(categories.get("commitment") or "").strip()
            team = str(categories.get("team") or "").strip()

        if team:
            title = f"{team}: {title}" if title else team

        description = _build_description(posting, commitment)

        posted_at = _parse_ms_timestamp(posting.get("createdAt"))

        canon = canonical_job_text(title, company_display, location, description)
        normalized.append(
            {
                "external_id": f"lever:{pid}",
                "title": title or "Untitled role",
                "company": company_display,
                "location": location,
                "description": description,
                "apply_url": apply_url,
                "posted_at": posted_at,
                "source": "lever",
                "content_hash": sha256_hex(canon),
            }
        )

    LOG.info("Lever site=%s normalized_jobs=%s", site_slug, len(normalized))
    return normalized

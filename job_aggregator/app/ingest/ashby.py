"""
Ashby **public** job board JSON API (no API key).

Official docs expose listings at:
  GET https://api.ashbyhq.com/posting-api/job-board/{JOB_BOARD_SLUG}

The slug matches the hosted board path (e.g. jobs.ashbyhq.com/Ashby → slug `Ashby`).
NOTE: Slugs are case-sensitive for some tenants — preserve casing from companies.json.

Spec references `jobs[].descriptionPlain`, `applyUrl`, `jobUrl`, `publishedAt`, `isListed`.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.ingest.board_http import BoardUnavailable, fetch_board_json
from app.utils import (
    LOG,
    MAX_DESCRIPTION_CHARS,
    canonical_job_text,
    clean_description,
    pay_line,
    sha256_hex,
)


def _parse_iso8601(value: Any) -> datetime | None:
    if not value or not isinstance(value, str):
        return None
    try:
        normalized = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _pay_line(job: dict[str, Any]) -> str:
    """Base salary, only when the employer shows it on the posting. Equity and bonus are left out."""
    if not job.get("shouldDisplayCompensationOnJobPostings"):
        return ""
    compensation = job.get("compensation")
    components = compensation.get("summaryComponents") if isinstance(compensation, dict) else None
    for part in components or []:
        if not isinstance(part, dict) or part.get("compensationType") != "Salary":
            continue
        interval = part.get("interval")
        if interval in ("1 YEAR", "1 HOUR"):
            return pay_line(part.get("minValue"), part.get("maxValue"), part.get("currencyCode"), hourly=interval == "1 HOUR")
    return ""


def fetch_ashby_jobs(job_board_slug: str) -> list[dict[str, Any]]:
    """Fetch listed Ashby postings for the given job-board slug."""
    slug = job_board_slug.strip()
    if not slug:
        return []

    url = f"https://api.ashbyhq.com/posting-api/job-board/{slug}"
    payload = fetch_board_json(url, params={"includeCompensation": "true"})
    jobs_raw = payload.get("jobs") if isinstance(payload, dict) else None
    if not isinstance(jobs_raw, list):
        raise BoardUnavailable("unexpected Ashby payload")

    company_display = slug.replace("-", " ").strip()

    normalized: list[dict[str, Any]] = []
    for job in jobs_raw:
        if not isinstance(job, dict):
            continue
        # Hide internal / unlisted postings from aggregation pool.
        if job.get("isListed") is False:
            continue

        jid = job.get("id") or job.get("jobPostingId")
        apply_url = str(job.get("applyUrl") or job.get("jobUrl") or "").strip()
        if not jid or not apply_url:
            continue

        title = str(job.get("title") or "").strip()
        location = str(job.get("location") or "").strip()
        if job.get("isRemote"):
            location = f"{location} (Remote-friendly)".strip()

        # Plain text is only capped: tag stripping would eat "< 5ms ... >" in prose.
        plain = str(job.get("descriptionPlain") or "").strip()
        body = plain if plain else clean_description(str(job.get("descriptionHtml") or ""))
        description = "\n".join(part for part in (_pay_line(job), body) if part)[:MAX_DESCRIPTION_CHARS]
        posted_at = _parse_iso8601(job.get("publishedAt"))

        canon = canonical_job_text(title, company_display, location, description)
        normalized.append(
            {
                "external_id": f"ashby:{jid}",
                "title": title or "Untitled role",
                "company": company_display,
                "location": location,
                "description": description,
                "apply_url": apply_url,
                "posted_at": posted_at,
                "source": "ashby",
                "content_hash": sha256_hex(canon),
            }
        )

    LOG.info("Ashby slug=%s normalized_jobs=%s", slug, len(normalized))
    return normalized

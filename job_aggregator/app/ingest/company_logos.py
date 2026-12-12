"""
Logos and websites that the job feeds send with a posting, saved once per company in public.companies.

Nothing is looked up or guessed from a company name: a wrong logo is worse than none.
"""

from __future__ import annotations

import html
import logging
import os
import re
from typing import Any
from urllib.parse import urlsplit

import requests

LOG = logging.getLogger("job_aggregator")

_NOT_A_COMPANY_SITE = ("linkedin.com", "remotejobs.org", "remoteok.com", "jobicy.com", "arbeitnow.com", "google.com", "facebook.com")
_BATCH = 200


def company_key(name: str) -> str:
    """Same result as public.jobs_company_key(public.jobs_decode(name)) in the database."""
    return re.sub(r"[\W_]+", " ", html.unescape(name or "").lower()).strip()


def _logo(value: Any) -> str | None:
    url = str(value or "").strip()
    return url if url.startswith("https://") and len(url) <= 500 else None


def _domain(value: Any) -> str | None:
    url = str(value or "").strip()
    if not url:
        return None
    host = (urlsplit(url if "//" in url else f"https://{url}").hostname or "").lower()
    host = host.removeprefix("www.")
    if "." not in host or any(host == board or host.endswith(f".{board}") for board in _NOT_A_COMPANY_SITE):
        return None
    return host


def collect_companies(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    for row in rows:
        key = company_key(str(row.get("company") or ""))
        domain = _domain(row.get("company_website"))
        logo = _logo(row.get("company_logo_url"))
        if not key or not (domain or logo):
            continue
        entry = found.setdefault(key, {"company_key": key, "domain": None, "logo_url": None})
        entry["domain"] = entry["domain"] or domain
        entry["logo_url"] = entry["logo_url"] or logo
    return list(found.values())


def save_companies_via_rest(rows: list[dict[str, Any]], base: str, key: str) -> int:
    """Upsert through PostgREST. A failure is logged and never stops the job import."""
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=ignore-duplicates,return=minimal",
    }
    timeout = float(os.getenv("HTTP_TIMEOUT_SECONDS", "60"))
    saved = 0
    # PostgREST needs the same columns in every row of a batch, and a missing value must not erase a stored one.
    groups: dict[tuple[str, ...], list[dict[str, Any]]] = {}
    for company in collect_companies(rows):
        present = {name: value for name, value in company.items() if value}
        groups.setdefault(tuple(sorted(present)), []).append(present)
    for group in groups.values():
        for start in range(0, len(group), _BATCH):
            batch = group[start : start + _BATCH]
            try:
                response = requests.post(
                    f"{base}/rest/v1/companies",
                    params={"on_conflict": "company_key"},
                    headers=headers,
                    json=batch,
                    timeout=timeout,
                )
            except requests.RequestException as exc:
                LOG.warning("Company logos not saved: %s", type(exc).__name__)
                return saved
            if response.status_code not in (200, 201, 204):
                LOG.warning("Company logos not saved: HTTP %s %s", response.status_code, (response.text or "")[:200])
                return saved
            saved += len(batch)
    return saved


def save_companies_via_session(session: Any, rows: list[dict[str, Any]]) -> int:
    """Upsert on a direct Postgres connection, in a savepoint so a missing table leaves the import intact."""
    from sqlalchemy import text

    companies = collect_companies(rows)
    if not companies:
        return 0
    statement = text(
        "insert into public.companies (company_key, domain, logo_url) values (:company_key, :domain, :logo_url) "
        # A posting cannot replace what is already stored, so nobody can restyle another company.
        "on conflict (company_key) do nothing"
    )
    try:
        with session.begin_nested():
            session.execute(statement, companies)
    except Exception as exc:  # logos are optional
        LOG.warning("Company logos not saved: %s", type(exc).__name__)
        return 0
    return len(companies)

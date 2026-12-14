"""
Founded, headquarters, size and industry for companies, from Wikidata (free, CC0).

A company is matched only by its website domain, never by name: looking up names returned the wrong company
in testing. When two organisations claim a domain and neither is clearly the company, nothing is stored.
"""

from __future__ import annotations

import logging
import os
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Iterator

import requests

LOG = logging.getLogger("job_aggregator")

ENDPOINT = "https://query.wikidata.org/sparql"
_BATCH = 30
_MAX_PER_RUN = 150
_PAUSE_SECONDS = 5
_RECHECK_DAYS = 90
_DOMAIN = re.compile(r"^(?:[a-z0-9-]+\.)+[a-z]{2,}$")
_UNLABELLED = re.compile(r"^Q\d+$")

_QUERY = """SELECT ?item ?site ?links ?inception ?hqLabel ?countryLabel ?industryLabel ?employees ?asOf WHERE {
  VALUES ?site { %s }
  ?item wdt:P856 ?site ; wikibase:sitelinks ?links .
  ?item wdt:P31/wdt:P279* wd:Q43229 .
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P159 ?hq OPTIONAL { ?hq wdt:P17 ?country } }
  OPTIONAL { ?item wdt:P452 ?industry }
  OPTIONAL { ?item p:P1128 ?st . ?st ps:P1128 ?employees ; wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)
             OPTIONAL { ?st pq:P585 ?asOf } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""


def site_variants(domain: str) -> list[str]:
    """The ways Wikidata writes a company's official website."""
    return [f"{scheme}://{www}{domain}{slash}" for scheme in ("https", "http") for www in ("", "www.") for slash in ("", "/")]


def build_query(domains: list[str]) -> str:
    return _QUERY % " ".join(f"<{site}>" for domain in domains for site in site_variants(domain))


def _value(binding: dict[str, Any], name: str) -> str:
    text = str((binding.get(name) or {}).get("value") or "").strip()
    return "" if _UNLABELLED.match(text) else text


def _year(text: str) -> int | None:
    match = re.match(r"^(\d{4})-", text)
    year = int(match.group(1)) if match else 0
    return year if 1600 <= year <= datetime.now(timezone.utc).year else None


def _facts(rows: list[dict[str, Any]], qid: str) -> dict[str, Any]:
    founded = [year for year in (_year(_value(b, "inception")) for b in rows) if year]
    places = sorted(
        {", ".join(part for part in (_value(b, "hqLabel"), _value(b, "countryLabel")) if part) for b in rows if _value(b, "hqLabel")}
    )
    industries = sorted({re.sub(r"\s+industry$", "", _value(b, "industryLabel")) for b in rows if _value(b, "industryLabel")})
    counts: list[tuple[str, int]] = []
    for b in rows:
        try:
            number = int(float(_value(b, "employees")))
        except ValueError:
            continue
        if 0 < number < 10_000_000:
            counts.append((_value(b, "asOf"), number))
    as_of, employees = max(counts) if counts else ("", None)
    return {
        "wikidata_id": qid,
        "founded": min(founded) if founded else None,
        "headquarters": places[0] if places else None,
        "employees": employees,
        "employees_year": _year(as_of),
        "industries": industries[:3],
    }


def parse_profiles(bindings: list[dict[str, Any]], domains: list[str]) -> dict[str, dict[str, Any]]:
    """Facts for each domain that one organisation clearly owns."""
    by_site = {site: domain for domain in domains for site in site_variants(domain)}
    found: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for binding in bindings:
        domain = by_site.get(_value(binding, "site"))
        qid = str((binding.get("item") or {}).get("value") or "").rsplit("/", 1)[-1]
        if domain and qid:
            found.setdefault(domain, {}).setdefault(qid, []).append(binding)

    profiles: dict[str, dict[str, Any]] = {}
    for domain, items in found.items():
        if len(items) > 1:
            # Subsidiaries and stray entries share the website; the company is the one Wikipedia writes about.
            items = {qid: rows for qid, rows in items.items() if _value(rows[0], "links") not in ("", "0")}
        if len(items) == 1:
            qid, rows = next(iter(items.items()))
            profiles[domain] = _facts(rows, qid)
    return profiles


def lookup(
    domains: list[str], post: Callable[..., Any] = requests.post, sleep: Callable[[float], None] = time.sleep
) -> Iterator[tuple[list[str], dict[str, dict[str, Any]]]]:
    """One polite query per batch. The first refusal ends the run; those companies are asked again next time."""
    headers = {"Accept": "application/sparql-results+json", "User-Agent": os.getenv("WIKIDATA_USER_AGENT") or "WorkGraphJobImporter/1.0"}
    for start in range(0, len(domains), _BATCH):
        batch = domains[start : start + _BATCH]
        if start:
            sleep(_PAUSE_SECONDS)
        try:
            response = post(ENDPOINT, data={"query": build_query(batch)}, headers=headers, timeout=90)
            if response.status_code != 200:
                LOG.warning("Wikidata not read: HTTP %s", response.status_code)
                return
            bindings = response.json()["results"]["bindings"]
        except (requests.RequestException, ValueError, KeyError) as exc:
            LOG.warning("Wikidata not read: %s", type(exc).__name__)
            return
        yield batch, parse_profiles(bindings, batch)


_EMPTY = {"wikidata_id": None, "founded": None, "headquarters": None, "employees": None, "employees_year": None, "industries": []}


def _updates(companies: list[dict[str, Any]], **lookup_kwargs: Any) -> Iterator[list[dict[str, Any]]]:
    """The rows to write, batch by batch. An unmatched company is marked checked with no facts."""
    keys: dict[str, list[str]] = {}
    for company in companies:
        domain = str(company.get("domain") or "").lower()
        if _DOMAIN.match(domain):
            keys.setdefault(domain, []).append(company["company_key"])
    for batch, profiles in lookup(list(keys), **lookup_kwargs):
        now = datetime.now(timezone.utc).isoformat()
        yield [
            {"company_key": key, **profiles.get(domain, _EMPTY), "profile_checked_at": now}
            for domain in batch
            for key in keys[domain]
        ]


def _stale_before() -> str:
    return (datetime.now(timezone.utc) - timedelta(days=_RECHECK_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")


def enrich_companies_via_rest(base: str, key: str, **lookup_kwargs: Any) -> int:
    """Fill in companies not looked up lately. A failure is logged and never stops the job import."""
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    timeout = float(os.getenv("HTTP_TIMEOUT_SECONDS", "60"))
    endpoint = f"{base}/rest/v1/companies"
    saved = 0
    try:
        response = requests.get(
            endpoint,
            params={
                "select": "company_key,domain",
                "domain": "not.is.null",
                "or": f"(profile_checked_at.is.null,profile_checked_at.lt.{_stale_before()})",
                "order": "profile_checked_at.asc.nullsfirst",
                "limit": str(_MAX_PER_RUN),
            },
            headers=headers,
            timeout=timeout,
        )
        if response.status_code != 200:
            LOG.warning("Company profiles not read: HTTP %s (has the company_profiles migration run?)", response.status_code)
            return 0
        for rows in _updates(response.json(), **lookup_kwargs):
            written = requests.post(
                endpoint,
                params={"on_conflict": "company_key"},
                headers={**headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
                json=rows,
                timeout=timeout,
            )
            if written.status_code not in (200, 201, 204):
                LOG.warning("Company profiles not saved: HTTP %s", written.status_code)
                return saved
            saved += len(rows)
    except (requests.RequestException, ValueError) as exc:
        LOG.warning("Company profiles skipped: %s", type(exc).__name__)
    return saved


def enrich_companies_via_session(session: Any, **lookup_kwargs: Any) -> int:
    """The same on a direct Postgres connection, committing each batch so no lock waits on Wikidata."""
    from sqlalchemy import text

    saved = 0
    try:
        companies = [
            dict(row)
            for row in session.execute(
                text(
                    "select company_key, domain from public.companies where domain is not null "
                    "and (profile_checked_at is null or profile_checked_at < cast(:before as timestamptz)) "
                    "order by profile_checked_at asc nulls first limit :limit"
                ),
                {"before": _stale_before(), "limit": _MAX_PER_RUN},
            ).mappings()
        ]
        session.commit()
        statement = text(
            "update public.companies set wikidata_id = :wikidata_id, founded = :founded, headquarters = :headquarters, "
            "employees = :employees, employees_year = :employees_year, industries = :industries, "
            "profile_checked_at = cast(:profile_checked_at as timestamptz) where company_key = :company_key"
        )
        for rows in _updates(companies, **lookup_kwargs):
            session.execute(statement, rows)
            session.commit()
            saved += len(rows)
    except Exception as exc:  # profiles are optional
        session.rollback()
        LOG.warning("Company profiles skipped: %s", type(exc).__name__)
    return saved

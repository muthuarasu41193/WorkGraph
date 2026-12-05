"""
HTTP for ATS boards (Greenhouse, Lever, Ashby).

Unlike utils.http_get_json this never returns None: a board that failed must not
look like a board with no jobs.
"""

from __future__ import annotations

import time
from typing import Any

import requests

from app.config import HTTP_MAX_RETRIES, HTTP_TIMEOUT_SECONDS
from app.utils import LOG


class BoardGone(Exception):
    """The ATS says this board does not exist (404 or 410)."""


class BoardUnavailable(Exception):
    """No trustworthy answer: network error, throttling, server error or bad payload."""


def fetch_board_json(url: str, params: dict[str, Any] | None = None) -> Any:
    headers = {"Accept": "application/json", "User-Agent": "WorkGraphJobAggregator/1.0"}
    backoff = 1.0
    reason = "no attempt"
    for attempt in range(HTTP_MAX_RETRIES):
        try:
            resp = requests.get(url, params=params, timeout=HTTP_TIMEOUT_SECONDS, headers=headers)
        except requests.RequestException as exc:
            reason = type(exc).__name__
        else:
            status = resp.status_code
            if status in (404, 410):
                raise BoardGone(f"HTTP {status}")
            if status == 200:
                try:
                    return resp.json()
                except ValueError as exc:
                    raise BoardUnavailable("response was not JSON") from exc
            reason = f"HTTP {status}"
            if status != 429 and status < 500:
                raise BoardUnavailable(reason)
        LOG.warning("%s for %s (attempt %s)", reason, url, attempt + 1)
        if attempt + 1 < HTTP_MAX_RETRIES:
            time.sleep(backoff)
            backoff = min(backoff * 2, 30)
    raise BoardUnavailable(reason)

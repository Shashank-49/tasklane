"""Adapter for the randomuser.me directory API.

Demonstrates the full third-party integration path: API-key headers, timeouts,
retry/backoff, rate-limit handling, response normalisation and error mapping.
randomuser.me itself needs no key, so the key path is optional but wired up and
documented — point `EXTERNAL_API_BASE_URL`/`EXTERNAL_API_KEY` at a real provider
and nothing else changes.
"""

import logging
from datetime import UTC, datetime
from typing import Any

from pydantic import ValidationError

from app.core.config import settings
from app.core.exceptions import ExternalAPIError
from app.integrations.http_client import (
    RateLimiter,
    RetryableUpstreamError,
    TTLCache,
    request_json,
)
from app.schemas.external import ExternalUserOut, ExternalUsersResponse

logger = logging.getLogger("tasklane.integrations.randomuser")

SOURCE = "randomuser.me"
MAX_RESULTS = 50

_cache = TTLCache(settings.EXTERNAL_API_CACHE_TTL)
_limiter = RateLimiter(settings.EXTERNAL_API_RATE_LIMIT)

#: Plausible internal job titles, assigned deterministically per profile so the
#: same upstream record always maps to the same title.
_JOB_TITLES = (
    "Product Designer",
    "Frontend Engineer",
    "Backend Engineer",
    "QA Analyst",
    "Project Manager",
    "Data Analyst",
    "Support Specialist",
    "Marketing Lead",
)


def _auth_headers() -> dict[str, str]:
    """Send the API key when one is configured. Never logged."""
    if settings.EXTERNAL_API_KEY:
        return {"X-API-Key": settings.EXTERNAL_API_KEY}
    return {}


def _normalise(raw: dict[str, Any]) -> ExternalUserOut | None:
    """Flatten one deeply-nested upstream record into our stable shape.

    Returns None for records we can't use, so one bad row never fails the batch.
    """
    try:
        name = raw.get("name") or {}
        location = raw.get("location") or {}
        picture = raw.get("picture") or {}
        login = raw.get("login") or {}

        full_name = " ".join(
            part for part in (name.get("first"), name.get("last")) if part
        ).strip()
        email = raw.get("email")
        if not full_name or not email:
            return None

        external_id = str(login.get("uuid") or email)
        city, country = location.get("city"), location.get("country")
        title_index = sum(ord(char) for char in external_id[:8]) % len(_JOB_TITLES)

        return ExternalUserOut(
            external_id=external_id,
            name=full_name.title(),
            email=email,
            avatar_url=picture.get("large") or picture.get("medium"),
            location=", ".join(part for part in (city, country) if part) or None,
            phone=raw.get("phone"),
            job_title=_JOB_TITLES[title_index],
        )
    except (ValidationError, AttributeError, TypeError) as exc:
        logger.debug("Skipping unusable upstream record: %s", exc)
        return None


async def fetch_users(count: int = 8, *, seed: str | None = None) -> ExternalUsersResponse:
    """Fetch candidate team members from the external directory.

    Served from a short TTL cache when possible; on cache miss, one rate-limited,
    retrying HTTP call whose failures surface as HTTP 502 rather than a 500.
    """
    count = max(1, min(count, MAX_RESULTS))
    cache_key = f"users:{count}:{seed or ''}"

    if (cached := _cache.get(cache_key)) is not None:
        logger.debug("Serving %s from cache", cache_key)
        return ExternalUsersResponse(**{**cached, "cached": True})

    params: dict[str, Any] = {
        "results": count,
        "nat": "us,gb,in,au,ca",
        "inc": "name,email,picture,location,phone,login",
    }
    if seed:
        params["seed"] = seed

    try:
        payload = await request_json(
            "GET",
            f"{settings.EXTERNAL_API_BASE_URL}/api/",
            params=params,
            headers=_auth_headers(),
            limiter=_limiter,
        )
    except RetryableUpstreamError as exc:
        # Every retry was used up.
        logger.error("randomuser.me unreachable after retries: %s", exc)
        raise ExternalAPIError(
            "The external directory service is unavailable. Please try again in a moment."
        ) from exc

    raw_results = payload.get("results")
    if not isinstance(raw_results, list):
        raise ExternalAPIError("External directory returned an unexpected payload")

    items = [user for user in (_normalise(row) for row in raw_results) if user]
    if not items:
        raise ExternalAPIError("External directory returned no usable profiles")

    response = ExternalUsersResponse(
        items=items,
        source=SOURCE,
        cached=False,
        fetched_at=datetime.now(UTC).isoformat(),
    )
    _cache.set(cache_key, response.model_dump())
    return response


def clear_cache() -> None:
    """Exposed for tests and for the manual refresh action in the UI."""
    _cache.clear()

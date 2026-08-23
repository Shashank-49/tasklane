"""Shared outbound HTTP plumbing for third-party APIs.

Provides one pooled `httpx.AsyncClient` for the process, a small TTL cache and
a token-bucket limiter, so every integration gets timeouts, retries, caching and
rate-limit protection without reimplementing them.
"""

import asyncio
import logging
import time
from typing import Any

import httpx
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential_jitter,
)

from app.core.config import settings
from app.core.exceptions import ExternalAPIError

logger = logging.getLogger("tasklane.integrations")

_client: httpx.AsyncClient | None = None


def get_client() -> httpx.AsyncClient:
    """Lazily create the process-wide client (connection pooling matters)."""
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(
                settings.EXTERNAL_API_TIMEOUT,
                connect=settings.EXTERNAL_API_CONNECT_TIMEOUT,
            ),
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
            headers={"User-Agent": f"Tasklane/{settings.VERSION}"},
            follow_redirects=True,
        )
    return _client


async def close_client() -> None:
    """Called from the app lifespan on shutdown."""
    global _client
    if _client is not None and not _client.is_closed:
        await _client.aclose()
    _client = None


class TTLCache:
    """Tiny in-process cache so repeated UI loads don't re-hit upstream.

    Sufficient for a single-instance internal tool; swap for Redis if this ever
    runs multi-process.
    """

    def __init__(self, ttl_seconds: int) -> None:
        self.ttl = ttl_seconds
        self._store: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any) -> None:
        self._store[key] = (time.monotonic() + self.ttl, value)

    def clear(self) -> None:
        self._store.clear()


class RateLimiter:
    """Token bucket capping our own outbound call rate, so we stay well under
    the provider's published limit instead of discovering it via 429s."""

    def __init__(self, rate_per_minute: int) -> None:
        self.capacity = max(1, rate_per_minute)
        self.tokens = float(self.capacity)
        self.refill_per_second = self.capacity / 60.0
        self.updated_at = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        async with self._lock:
            now = time.monotonic()
            self.tokens = min(
                self.capacity,
                self.tokens + (now - self.updated_at) * self.refill_per_second,
            )
            self.updated_at = now
            if self.tokens < 1:
                wait_for = (1 - self.tokens) / self.refill_per_second
                logger.warning("Outbound rate limit reached; waiting %.2fs", wait_for)
                await asyncio.sleep(wait_for)
                self.tokens = 0.0
                self.updated_at = time.monotonic()
            else:
                self.tokens -= 1


class RetryableUpstreamError(Exception):
    """Transient upstream failure — worth retrying."""


@retry(
    retry=retry_if_exception_type(RetryableUpstreamError),
    stop=stop_after_attempt(settings.EXTERNAL_API_MAX_RETRIES),
    wait=wait_exponential_jitter(initial=0.5, max=4.0),
    reraise=True,
)
async def request_json(
    method: str,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    limiter: RateLimiter | None = None,
) -> dict[str, Any]:
    """Perform a JSON request with retries, rate limiting and error mapping.

    Raises `ExternalAPIError` (-> HTTP 502) for anything the caller can't fix;
    never lets an httpx exception escape as a 500.
    """
    if limiter is not None:
        await limiter.acquire()

    client = get_client()
    try:
        response = await client.request(method, url, params=params, headers=headers)
    except httpx.TimeoutException as exc:
        logger.warning("Timeout calling %s: %s", url, exc)
        raise RetryableUpstreamError(str(exc)) from exc
    except httpx.RequestError as exc:
        logger.warning("Network error calling %s: %s", url, exc)
        raise RetryableUpstreamError(str(exc)) from exc

    # 429: respect Retry-After when the provider tells us how long to back off.
    if response.status_code == 429:
        retry_after = response.headers.get("Retry-After")
        logger.warning("Rate limited by %s (Retry-After=%s)", url, retry_after)
        if retry_after and retry_after.isdigit() and int(retry_after) <= 5:
            await asyncio.sleep(int(retry_after))
            raise RetryableUpstreamError("rate limited")
        raise ExternalAPIError(
            "The external service is rate limiting us. Please try again shortly.",
            details={"retry_after": retry_after},
        )

    if response.status_code >= 500:
        raise RetryableUpstreamError(f"upstream returned {response.status_code}")

    if response.status_code >= 400:
        raise ExternalAPIError(
            f"External service rejected the request (HTTP {response.status_code})",
            details={"status": response.status_code},
        )

    try:
        return response.json()
    except ValueError as exc:
        raise ExternalAPIError("External service returned a malformed response") from exc

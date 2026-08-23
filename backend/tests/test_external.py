"""External integration tests.

Upstream is mocked with respx so these are fast and deterministic, and so the
failure paths (timeout, 429, 5xx, malformed payload) can actually be exercised.
"""

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.integrations import randomuser

UPSTREAM = "https://randomuser.me/api/"


def _profile(uuid: str = "abc-123", email: str = "jane.doe@example.com") -> dict:
    return {
        "name": {"first": "jane", "last": "doe"},
        "email": email,
        "picture": {"large": "https://example.com/jane.jpg"},
        "location": {"city": "Bristol", "country": "United Kingdom"},
        "phone": "0117 496 0000",
        "login": {"uuid": uuid},
    }


@pytest.fixture(autouse=True)
def _clear_cache():
    """The adapter caches across calls; start every test cold."""
    randomuser.clear_cache()
    yield
    randomuser.clear_cache()


@respx.mock
def test_fetch_normalises_the_nested_upstream_payload(
    client: TestClient, admin_headers
) -> None:
    respx.get(UPSTREAM).mock(
        return_value=httpx.Response(200, json={"results": [_profile()]})
    )
    response = client.get("/api/v1/external/users?count=1", headers=admin_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "randomuser.me"
    assert body["cached"] is False
    item = body["items"][0]
    assert item["name"] == "Jane Doe"  # title-cased from lowercase upstream
    assert item["location"] == "Bristol, United Kingdom"
    assert item["avatar_url"] == "https://example.com/jane.jpg"
    assert item["job_title"]  # derived deterministically


@respx.mock
def test_second_call_is_served_from_cache(client: TestClient, admin_headers) -> None:
    route = respx.get(UPSTREAM).mock(
        return_value=httpx.Response(200, json={"results": [_profile()]})
    )
    first = client.get("/api/v1/external/users?count=1", headers=admin_headers)
    second = client.get("/api/v1/external/users?count=1", headers=admin_headers)

    assert first.json()["cached"] is False
    assert second.json()["cached"] is True
    assert route.call_count == 1  # upstream hit only once


@respx.mock
def test_refresh_bypasses_the_cache(client: TestClient, admin_headers) -> None:
    route = respx.get(UPSTREAM).mock(
        return_value=httpx.Response(200, json={"results": [_profile()]})
    )
    client.get("/api/v1/external/users?count=1", headers=admin_headers)
    client.get("/api/v1/external/users?count=1&refresh=true", headers=admin_headers)
    assert route.call_count == 2


@respx.mock
def test_unusable_records_are_skipped_not_fatal(
    client: TestClient, admin_headers
) -> None:
    respx.get(UPSTREAM).mock(
        return_value=httpx.Response(
            200,
            json={"results": [{"name": {}, "email": None}, _profile()]},
        )
    )
    body = client.get("/api/v1/external/users?count=2", headers=admin_headers).json()
    assert len(body["items"]) == 1


@respx.mock
def test_server_error_is_retried_then_surfaces_as_502(
    client: TestClient, admin_headers
) -> None:
    route = respx.get(UPSTREAM).mock(return_value=httpx.Response(503))
    response = client.get("/api/v1/external/users", headers=admin_headers)

    assert response.status_code == 502
    assert response.json()["code"] == "external_api_error"
    assert route.call_count == 3  # retried up to EXTERNAL_API_MAX_RETRIES


@respx.mock
def test_transient_error_then_success_recovers(
    client: TestClient, admin_headers
) -> None:
    respx.get(UPSTREAM).mock(
        side_effect=[
            httpx.Response(500),
            httpx.Response(200, json={"results": [_profile()]}),
        ]
    )
    response = client.get("/api/v1/external/users?count=1", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["items"][0]["name"] == "Jane Doe"


@respx.mock
def test_timeout_surfaces_as_502_not_500(client: TestClient, admin_headers) -> None:
    respx.get(UPSTREAM).mock(side_effect=httpx.ConnectTimeout("timed out"))
    response = client.get("/api/v1/external/users", headers=admin_headers)
    assert response.status_code == 502
    assert "unavailable" in response.json()["detail"].lower()


@respx.mock
def test_rate_limit_with_long_retry_after_is_reported(
    client: TestClient, admin_headers
) -> None:
    respx.get(UPSTREAM).mock(
        return_value=httpx.Response(429, headers={"Retry-After": "600"})
    )
    response = client.get("/api/v1/external/users", headers=admin_headers)
    assert response.status_code == 502
    assert "rate limiting" in response.json()["detail"].lower()


@respx.mock
def test_malformed_json_is_502(client: TestClient, admin_headers) -> None:
    respx.get(UPSTREAM).mock(return_value=httpx.Response(200, text="<html>nope</html>"))
    assert client.get("/api/v1/external/users", headers=admin_headers).status_code == 502


@respx.mock
def test_unexpected_payload_shape_is_502(client: TestClient, admin_headers) -> None:
    respx.get(UPSTREAM).mock(return_value=httpx.Response(200, json={"unexpected": True}))
    assert client.get("/api/v1/external/users", headers=admin_headers).status_code == 502


@respx.mock
def test_api_key_is_sent_when_configured(
    client: TestClient, admin_headers, monkeypatch
) -> None:
    monkeypatch.setattr(randomuser.settings, "EXTERNAL_API_KEY", "secret-key")
    route = respx.get(UPSTREAM).mock(
        return_value=httpx.Response(200, json={"results": [_profile()]})
    )
    client.get("/api/v1/external/users?count=1", headers=admin_headers)
    assert route.calls.last.request.headers["X-API-Key"] == "secret-key"


@respx.mock
def test_import_creates_an_assignable_user(client: TestClient, admin_headers, db) -> None:
    response = client.post(
        "/api/v1/external/users/import",
        headers=admin_headers,
        json={
            "name": "Jane Doe",
            "email": "jane.doe@example.com",
            "avatar_url": "https://example.com/jane.jpg",
            "job_title": "Data Analyst",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "jane.doe@example.com"
    assert len(body["generated_password"]) >= 12

    task = client.post(
        "/api/v1/tasks",
        headers=admin_headers,
        json={"title": "Work for the new hire", "assigned_to": body["user"]["id"]},
    )
    assert task.status_code == 201


def test_importing_a_duplicate_email_is_409(client: TestClient, users, admin_headers) -> None:
    response = client.post(
        "/api/v1/external/users/import",
        headers=admin_headers,
        json={"name": "Clash", "email": "admin@test.dev"},
    )
    assert response.status_code == 409


def test_external_endpoints_require_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/external/users").status_code == 401

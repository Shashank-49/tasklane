from fastapi.testclient import TestClient

from tests.conftest import PASSWORD


def test_login_returns_token_and_user(client: TestClient, users) -> None:
    response = client.post(
        "/api/v1/auth/login", json={"email": "admin@test.dev", "password": PASSWORD}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["email"] == "admin@test.dev"
    assert "hashed_password" not in body["user"]


def test_login_is_case_insensitive_on_email(client: TestClient, users) -> None:
    response = client.post(
        "/api/v1/auth/login", json={"email": "ADMIN@test.dev", "password": PASSWORD}
    )
    assert response.status_code == 200


def test_login_with_wrong_password_is_401(client: TestClient, users) -> None:
    response = client.post(
        "/api/v1/auth/login", json={"email": "admin@test.dev", "password": "nope"}
    )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_login_for_unknown_email_gives_same_message(client: TestClient, users) -> None:
    """No email enumeration: unknown user and wrong password read identically."""
    unknown = client.post(
        "/api/v1/auth/login", json={"email": "ghost@test.dev", "password": PASSWORD}
    )
    wrong = client.post(
        "/api/v1/auth/login", json={"email": "admin@test.dev", "password": "nope"}
    )
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json()["detail"] == wrong.json()["detail"]


def test_me_returns_the_authenticated_user(client: TestClient, admin_headers) -> None:
    response = client.get("/api/v1/auth/me", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["role"] == "admin"


def test_protected_route_without_token_is_401(client: TestClient) -> None:
    assert client.get("/api/v1/tasks").status_code == 401


def test_protected_route_with_garbage_token_is_401(client: TestClient) -> None:
    response = client.get("/api/v1/tasks", headers={"Authorization": "Bearer nonsense"})
    assert response.status_code == 401


def test_deactivated_user_cannot_log_in(client: TestClient, users, db) -> None:
    users["member"].is_active = False
    db.commit()
    response = client.post(
        "/api/v1/auth/login", json={"email": "member@test.dev", "password": PASSWORD}
    )
    assert response.status_code == 403

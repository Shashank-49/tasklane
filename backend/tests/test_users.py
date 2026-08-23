from fastapi.testclient import TestClient


def test_list_users_is_paginated(client: TestClient, users, admin_headers) -> None:
    body = client.get("/api/v1/users?limit=2", headers=admin_headers).json()
    assert body["meta"]["total"] == 4
    assert len(body["items"]) == 2


def test_search_users_by_name_or_email(client: TestClient, users, admin_headers) -> None:
    assert client.get(
        "/api/v1/users?search=manager", headers=admin_headers
    ).json()["meta"]["total"] == 1


def test_filter_users_by_role(client: TestClient, users, admin_headers) -> None:
    body = client.get("/api/v1/users?role=member", headers=admin_headers).json()
    assert body["meta"]["total"] == 2


def test_create_user_hashes_the_password(client: TestClient, users, admin_headers, db) -> None:
    response = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={"name": "New Person", "email": "new@test.dev", "password": "Password123!"},
    )
    assert response.status_code == 201
    assert "password" not in response.json()

    from app.models import User

    created = db.query(User).filter_by(email="new@test.dev").one()
    assert created.hashed_password != "Password123!"


def test_duplicate_email_is_409(client: TestClient, users, admin_headers) -> None:
    response = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={"name": "Clash", "email": "admin@test.dev", "password": "Password123!"},
    )
    assert response.status_code == 409
    assert response.json()["code"] == "conflict"


def test_invalid_email_is_422(client: TestClient, users, admin_headers) -> None:
    response = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={"name": "Bad", "email": "not-an-email", "password": "Password123!"},
    )
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "email"


def test_member_cannot_create_users(client: TestClient, users, member_headers) -> None:
    response = client.post(
        "/api/v1/users",
        headers=member_headers,
        json={"name": "X", "email": "x@test.dev", "password": "Password123!"},
    )
    assert response.status_code == 403


def test_member_can_edit_own_profile_but_not_others(
    client: TestClient, users, member_headers
) -> None:
    own = client.put(
        f"/api/v1/users/{users['member'].id}",
        headers=member_headers,
        json={"job_title": "Senior Engineer"},
    )
    assert own.status_code == 200
    assert own.json()["job_title"] == "Senior Engineer"

    other = client.put(
        f"/api/v1/users/{users['other'].id}", headers=member_headers, json={"name": "Nope"}
    )
    assert other.status_code == 403


def test_only_admin_can_change_roles(client: TestClient, users, member_headers) -> None:
    response = client.put(
        f"/api/v1/users/{users['member'].id}", headers=member_headers, json={"role": "admin"}
    )
    assert response.status_code == 403


def test_admin_cannot_delete_themselves(client: TestClient, users, admin_headers) -> None:
    response = client.delete(f"/api/v1/users/{users['admin'].id}", headers=admin_headers)
    assert response.status_code == 403


def test_deleting_a_user_unassigns_their_tasks(
    client: TestClient, tasks, users, admin_headers, db
) -> None:
    assert client.delete(
        f"/api/v1/users/{users['member'].id}", headers=admin_headers
    ).status_code == 204

    from app.models import Task

    db.expire_all()
    remaining = db.query(Task).filter_by(id=tasks[0].id).one()
    assert remaining.assigned_to is None  # ON DELETE SET NULL, task survives

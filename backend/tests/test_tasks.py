from fastapi.testclient import TestClient


def titles(response) -> list[str]:
    return [item["title"] for item in response.json()["items"]]


# --- listing, filtering, search --------------------------------------------
def test_list_returns_paginated_envelope(client: TestClient, tasks, admin_headers) -> None:
    body = client.get("/api/v1/tasks", headers=admin_headers).json()
    assert set(body) == {"items", "meta"}
    assert body["meta"] == {
        "page": 1, "limit": 20, "total": 4,
        "total_pages": 1, "has_next": False, "has_prev": False,
    }


def test_pagination_splits_results_without_overlap(
    client: TestClient, tasks, admin_headers
) -> None:
    first = client.get("/api/v1/tasks?page=1&limit=2", headers=admin_headers).json()
    second = client.get("/api/v1/tasks?page=2&limit=2", headers=admin_headers).json()
    assert len(first["items"]) == len(second["items"]) == 2
    assert first["meta"]["has_next"] and not first["meta"]["has_prev"]
    assert second["meta"]["has_prev"] and not second["meta"]["has_next"]
    assert {t["id"] for t in first["items"]}.isdisjoint(
        t["id"] for t in second["items"]
    )


def test_filter_by_status(client: TestClient, tasks, admin_headers) -> None:
    response = client.get("/api/v1/tasks?status=pending", headers=admin_headers)
    assert titles(response) == ["Fix login redirect"]


def test_filter_accepts_multiple_statuses(client: TestClient, tasks, admin_headers) -> None:
    response = client.get(
        "/api/v1/tasks?status=pending&status=blocked", headers=admin_headers
    )
    assert response.json()["meta"]["total"] == 2


def test_filter_by_priority(client: TestClient, tasks, admin_headers) -> None:
    response = client.get("/api/v1/tasks?priority=urgent", headers=admin_headers)
    assert titles(response) == ["Fix login redirect"]


def test_search_matches_title(client: TestClient, tasks, admin_headers) -> None:
    response = client.get("/api/v1/tasks?search=shopify", headers=admin_headers)
    assert titles(response) == ["Migrate Shopify storefront"]


def test_search_matches_description(client: TestClient, tasks, admin_headers) -> None:
    response = client.get("/api/v1/tasks?search=Safari", headers=admin_headers)
    assert titles(response) == ["Fix login redirect"]


def test_search_is_case_insensitive(client: TestClient, tasks, admin_headers) -> None:
    assert client.get(
        "/api/v1/tasks?search=SHOPIFY", headers=admin_headers
    ).json()["meta"]["total"] == 1


def test_filter_by_assignee_id(client: TestClient, tasks, users, admin_headers) -> None:
    response = client.get(
        f"/api/v1/tasks?assignee={users['member'].id}", headers=admin_headers
    )
    assert response.json()["meta"]["total"] == 2


def test_filter_by_assignee_me(client: TestClient, tasks, member_headers) -> None:
    response = client.get("/api/v1/tasks?assignee=me", headers=member_headers)
    assert response.json()["meta"]["total"] == 2


def test_filter_by_unassigned(client: TestClient, tasks, admin_headers) -> None:
    response = client.get("/api/v1/tasks?assignee=unassigned", headers=admin_headers)
    assert titles(response) == ["Unassigned backlog item"]


def test_filter_overdue_excludes_completed(client: TestClient, tasks, admin_headers) -> None:
    """The completed task is also past its due date, but is not overdue."""
    response = client.get("/api/v1/tasks?overdue=true", headers=admin_headers)
    assert titles(response) == ["Fix login redirect"]


def test_combined_filters_are_intersected(client: TestClient, tasks, admin_headers) -> None:
    response = client.get(
        "/api/v1/tasks?status=in_progress&priority=high", headers=admin_headers
    )
    assert titles(response) == ["Migrate Shopify storefront"]


# --- sorting ----------------------------------------------------------------
def test_sort_by_priority_orders_urgent_first(
    client: TestClient, tasks, admin_headers
) -> None:
    response = client.get(
        "/api/v1/tasks?sort_by=priority&sort_order=desc", headers=admin_headers
    )
    priorities = [item["priority"] for item in response.json()["items"]]
    assert priorities == ["urgent", "high", "medium", "low"]


def test_sort_by_title_ascending(client: TestClient, tasks, admin_headers) -> None:
    response = client.get(
        "/api/v1/tasks?sort_by=title&sort_order=asc", headers=admin_headers
    )
    assert titles(response) == sorted(titles(response))


def test_sort_by_due_date_puts_undated_last(
    client: TestClient, tasks, admin_headers
) -> None:
    response = client.get(
        "/api/v1/tasks?sort_by=due_date&sort_order=asc", headers=admin_headers
    )
    due_dates = [item["due_date"] for item in response.json()["items"]]
    assert due_dates[-1] is None
    assert all(d is not None for d in due_dates[:-1])


# --- validation -------------------------------------------------------------
def test_limit_above_maximum_is_422(client: TestClient, admin_headers) -> None:
    response = client.get("/api/v1/tasks?limit=500", headers=admin_headers)
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "limit"


def test_page_zero_is_422(client: TestClient, admin_headers) -> None:
    assert client.get("/api/v1/tasks?page=0", headers=admin_headers).status_code == 422


def test_unknown_status_value_is_422(client: TestClient, admin_headers) -> None:
    assert client.get(
        "/api/v1/tasks?status=nonsense", headers=admin_headers
    ).status_code == 422


# --- CRUD -------------------------------------------------------------------
def test_create_task_returns_201_and_location(
    client: TestClient, users, admin_headers
) -> None:
    response = client.post(
        "/api/v1/tasks",
        headers=admin_headers,
        json={
            "title": "New task",
            "description": "Details",
            "priority": "high",
            "assigned_to": users["member"].id,
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert response.headers["location"] == f"/api/v1/tasks/{body['id']}"
    assert body["assignee"]["id"] == users["member"].id
    assert body["creator"]["email"] == "admin@test.dev"


def test_create_task_trims_and_rejects_blank_title(
    client: TestClient, admin_headers
) -> None:
    assert client.post(
        "/api/v1/tasks", headers=admin_headers, json={"title": "   "}
    ).status_code == 422


def test_create_task_with_unknown_assignee_is_400(
    client: TestClient, admin_headers
) -> None:
    response = client.post(
        "/api/v1/tasks", headers=admin_headers, json={"title": "X", "assigned_to": 9999}
    )
    assert response.status_code == 400


def test_get_missing_task_is_404(client: TestClient, admin_headers) -> None:
    response = client.get("/api/v1/tasks/9999", headers=admin_headers)
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


def test_update_returns_the_new_assignee(
    client: TestClient, tasks, users, admin_headers
) -> None:
    """Regression: the response used to echo the previously loaded assignee."""
    response = client.put(
        f"/api/v1/tasks/{tasks[0].id}",
        headers=admin_headers,
        json={"assigned_to": users["other"].id},
    )
    assert response.status_code == 200
    assert response.json()["assignee"]["id"] == users["other"].id


def test_completing_a_task_sets_completed_at(
    client: TestClient, tasks, admin_headers
) -> None:
    response = client.patch(
        f"/api/v1/tasks/{tasks[0].id}/status",
        headers=admin_headers,
        json={"status": "completed"},
    )
    assert response.json()["completed_at"] is not None


def test_reopening_a_task_clears_completed_at(
    client: TestClient, tasks, admin_headers
) -> None:
    response = client.patch(
        f"/api/v1/tasks/{tasks[2].id}/status",
        headers=admin_headers,
        json={"status": "pending"},
    )
    assert response.json()["completed_at"] is None


def test_delete_task_returns_204_then_404(
    client: TestClient, tasks, admin_headers
) -> None:
    task_id = tasks[0].id
    assert client.delete(f"/api/v1/tasks/{task_id}", headers=admin_headers).status_code == 204
    assert client.get(f"/api/v1/tasks/{task_id}", headers=admin_headers).status_code == 404


def test_member_cannot_delete_someone_elses_task(
    client: TestClient, tasks, member_headers
) -> None:
    response = client.delete(f"/api/v1/tasks/{tasks[2].id}", headers=member_headers)
    assert response.status_code == 403


# --- comments and activity ---------------------------------------------------
def test_add_comment_and_list_it(client: TestClient, tasks, member_headers) -> None:
    created = client.post(
        f"/api/v1/tasks/{tasks[0].id}/comments",
        headers=member_headers,
        json={"comment": "Looking into this now"},
    )
    assert created.status_code == 201
    assert created.json()["user"]["email"] == "member@test.dev"

    listed = client.get(f"/api/v1/tasks/{tasks[0].id}/comments", headers=member_headers)
    assert listed.json()["meta"]["total"] == 1


def test_blank_comment_is_rejected(client: TestClient, tasks, member_headers) -> None:
    response = client.post(
        f"/api/v1/tasks/{tasks[0].id}/comments", headers=member_headers, json={"comment": " "}
    )
    assert response.status_code == 422


def test_comments_on_missing_task_is_404(client: TestClient, admin_headers) -> None:
    assert client.get("/api/v1/tasks/9999/comments", headers=admin_headers).status_code == 404


def test_member_cannot_delete_another_users_comment(
    client: TestClient, comment, tasks, users, db
) -> None:
    from tests.conftest import auth_header

    headers = auth_header(client, "other@test.dev")
    assert client.delete(f"/api/v1/comments/{comment.id}", headers=headers).status_code == 403


def test_admin_can_delete_any_comment(client: TestClient, comment, admin_headers) -> None:
    assert client.delete(
        f"/api/v1/comments/{comment.id}", headers=admin_headers
    ).status_code == 204


def test_activity_records_every_field_change(
    client: TestClient, tasks, users, admin_headers
) -> None:
    task_id = tasks[0].id
    client.put(
        f"/api/v1/tasks/{task_id}",
        headers=admin_headers,
        json={"status": "blocked", "priority": "urgent", "assigned_to": users["other"].id},
    )
    entries = client.get(f"/api/v1/tasks/{task_id}/activity", headers=admin_headers).json()
    by_field = {e["field"]: e for e in entries["items"] if e["field"]}
    assert by_field["status"]["old_value"] == "in_progress"
    assert by_field["status"]["new_value"] == "blocked"
    assert by_field["priority"]["new_value"] == "urgent"
    assert by_field["assigned_to"]["new_value"] == str(users["other"].id)
    assert {e["action"] for e in entries["items"]} >= {"status_changed", "assigned", "updated"}


def test_commenting_appears_in_activity(client: TestClient, tasks, member_headers) -> None:
    client.post(
        f"/api/v1/tasks/{tasks[0].id}/comments",
        headers=member_headers,
        json={"comment": "A note for the record"},
    )
    entries = client.get(
        f"/api/v1/tasks/{tasks[0].id}/activity", headers=member_headers
    ).json()
    assert any(e["action"] == "commented" for e in entries["items"])


def test_deleting_a_task_cascades_to_comments(
    client: TestClient, comment, tasks, admin_headers, db
) -> None:
    from app.models import Comment

    client.delete(f"/api/v1/tasks/{tasks[0].id}", headers=admin_headers)
    assert db.query(Comment).filter_by(task_id=tasks[0].id).count() == 0

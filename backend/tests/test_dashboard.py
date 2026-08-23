from fastapi.testclient import TestClient


def test_dashboard_counts_match_the_fixture_set(
    client: TestClient, tasks, admin_headers
) -> None:
    body = client.get("/api/v1/dashboard", headers=admin_headers).json()

    assert body["total_tasks"] == 4
    assert body["by_status"] == {
        "pending": 1, "in_progress": 1, "completed": 1, "blocked": 1
    }
    assert body["by_priority"] == {"low": 1, "medium": 1, "high": 1, "urgent": 1}
    # Two fixtures are past due, but the completed one does not count as overdue.
    assert body["overdue"] == 1
    assert body["unassigned"] == 1
    assert body["total_users"] == 4
    assert body["completion_rate"] == 25.0


def test_my_work_is_scoped_to_the_requesting_user(
    client: TestClient, tasks, member_headers
) -> None:
    body = client.get("/api/v1/dashboard", headers=member_headers).json()
    assert body["my_work"]["total"] == 2
    assert body["my_work"]["overdue"] == 1
    assert body["my_work"]["by_status"] == {
        "pending": 1, "in_progress": 1, "completed": 0, "blocked": 0
    }
    # Team-wide numbers stay team-wide regardless of who asks.
    assert body["total_tasks"] == 4


def test_dashboard_includes_recent_tasks_and_activity(
    client: TestClient, tasks, admin_headers
) -> None:
    client.patch(
        f"/api/v1/tasks/{tasks[0].id}/status",
        headers=admin_headers,
        json={"status": "completed"},
    )
    body = client.get("/api/v1/dashboard", headers=admin_headers).json()
    assert len(body["recent_tasks"]) == 4
    assert body["recent_activity"]
    latest = body["recent_activity"][0]
    assert latest["action"] == "status_changed"
    assert latest["task_title"] == tasks[0].title


def test_dashboard_on_empty_database(client: TestClient, admin_headers) -> None:
    body = client.get("/api/v1/dashboard", headers=admin_headers).json()
    assert body["total_tasks"] == 0
    assert body["completion_rate"] == 0.0
    assert body["recent_tasks"] == []


def test_dashboard_requires_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/dashboard").status_code == 401

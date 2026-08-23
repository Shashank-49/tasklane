"""Writes the append-only audit trail.

`record_changes` diffs an old/new snapshot of a task and emits one activity row
per changed field, so every mutation path gets history for free.
"""

from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core.pagination import PageParams
from app.models.activity import TaskActivity
from app.models.enums import ActivityAction
from app.repositories.activity_repo import ActivityRepository

#: Fields worth recording; everything else (timestamps) is noise.
TRACKED_FIELDS = ("title", "description", "status", "priority", "assigned_to", "due_date")


def _stringify(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if hasattr(value, "value"):  # StrEnum
        return str(value.value)
    return str(value)


def _action_for(field: str) -> ActivityAction:
    if field == "status":
        return ActivityAction.STATUS_CHANGED
    if field == "assigned_to":
        return ActivityAction.ASSIGNED
    return ActivityAction.UPDATED


class ActivityService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = ActivityRepository(db)

    def log(
        self,
        *,
        task_id: int,
        user_id: int | None,
        action: ActivityAction,
        field: str | None = None,
        old_value: Any = None,
        new_value: Any = None,
    ) -> TaskActivity:
        return self.repo.create(
            task_id=task_id,
            user_id=user_id,
            action=action,
            field=field,
            old_value=_stringify(old_value),
            new_value=_stringify(new_value),
        )

    def record_changes(
        self,
        *,
        task_id: int,
        user_id: int | None,
        before: dict[str, Any],
        after: dict[str, Any],
    ) -> list[TaskActivity]:
        """Emit one row per tracked field that actually changed."""
        entries: list[TaskActivity] = []
        for field in TRACKED_FIELDS:
            if field not in after:
                continue
            old, new = before.get(field), after.get(field)
            if _stringify(old) == _stringify(new):
                continue
            entries.append(
                self.log(
                    task_id=task_id,
                    user_id=user_id,
                    action=_action_for(field),
                    field=field,
                    old_value=old,
                    new_value=new,
                )
            )
        return entries

    def list_for_task(
        self, task_id: int, params: PageParams
    ) -> tuple[list[TaskActivity], int]:
        return self.repo.list_for_task(task_id, params)

    def recent_feed(self, limit: int = 10) -> list[tuple[TaskActivity, str | None]]:
        return self.repo.recent_feed(limit)


def snapshot(task: Any) -> dict[str, Any]:
    """Capture the tracked fields of a task for before/after diffing."""
    return {field: getattr(task, field, None) for field in TRACKED_FIELDS}

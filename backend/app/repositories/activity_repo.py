from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.pagination import PageParams
from app.models.activity import TaskActivity
from app.models.task import Task
from app.repositories.base import BaseRepository


class ActivityRepository(BaseRepository[TaskActivity]):
    model = TaskActivity

    def list_for_task(
        self, task_id: int, params: PageParams
    ) -> tuple[list[TaskActivity], int]:
        stmt = (
            select(TaskActivity)
            .options(selectinload(TaskActivity.user))
            .where(TaskActivity.task_id == task_id)
            .order_by(TaskActivity.created_at.desc(), TaskActivity.id.desc())
        )
        return self.paginate(stmt, params)

    def recent_feed(self, limit: int = 10) -> list[tuple[TaskActivity, str | None]]:
        """Latest activity across all tasks, joined to the task title."""
        stmt = (
            select(TaskActivity, Task.title)
            .join(Task, Task.id == TaskActivity.task_id)
            .options(selectinload(TaskActivity.user))
            .order_by(TaskActivity.created_at.desc(), TaskActivity.id.desc())
            .limit(limit)
        )
        return [(row[0], row[1]) for row in self.db.execute(stmt).unique().all()]

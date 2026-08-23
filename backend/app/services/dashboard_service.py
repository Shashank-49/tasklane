"""Dashboard aggregates.

Every number comes from a COUNT/GROUP BY in the database — no task rows are
loaded to be counted in Python.
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.models.user import User
from app.repositories.task_repo import TaskRepository
from app.repositories.user_repo import UserRepository
from app.schemas.activity import ActivityFeedItem
from app.schemas.dashboard import (
    DashboardOut,
    MyWork,
    PriorityCounts,
    StatusCounts,
)
from app.services.activity_service import ActivityService
from app.services.task_service import TaskService


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tasks = TaskRepository(db)
        self.users = UserRepository(db)
        self.activity = ActivityService(db)
        self.task_service = TaskService(db)

    def build(self, *, current_user: User) -> DashboardOut:
        by_status = StatusCounts(**self.tasks.count_by_status())
        by_priority = PriorityCounts(**self.tasks.count_by_priority())
        total = self.tasks.count_total()
        week_ago = datetime.now(UTC) - timedelta(days=7)

        my_work = MyWork(
            total=self.tasks.count_total(current_user.id),
            overdue=self.tasks.count_overdue(current_user.id),
            due_today=self.tasks.count_due_today(current_user.id),
            by_status=StatusCounts(**self.tasks.count_by_status(current_user.id)),
        )

        completed = by_status.completed
        completion_rate = round(completed / total * 100, 1) if total else 0.0

        return DashboardOut(
            total_tasks=total,
            by_status=by_status,
            by_priority=by_priority,
            overdue=self.tasks.count_overdue(),
            due_today=self.tasks.count_due_today(),
            due_this_week=self.tasks.count_due_this_week(),
            unassigned=self.tasks.count_unassigned(),
            completed_this_week=self.tasks.count_completed_since(week_ago),
            completion_rate=completion_rate,
            total_users=self.users.count_active(),
            my_work=my_work,
            recent_tasks=self.task_service.recent(5),
            recent_activity=self._recent_activity(),
        )

    def _recent_activity(self, limit: int = 10) -> list[ActivityFeedItem]:
        feed: list[ActivityFeedItem] = []
        for entry, task_title in self.activity.recent_feed(limit):
            item = ActivityFeedItem.model_validate(entry)
            item.task_title = task_title
            feed.append(item)
        return feed

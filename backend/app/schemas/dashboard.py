from pydantic import BaseModel, Field

from app.schemas.activity import ActivityFeedItem
from app.schemas.task import TaskOut


class StatusCounts(BaseModel):
    pending: int = 0
    in_progress: int = 0
    completed: int = 0
    blocked: int = 0


class PriorityCounts(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0
    urgent: int = 0


class MyWork(BaseModel):
    """Everything about the tasks assigned to the requesting user."""

    total: int = 0
    overdue: int = 0
    due_today: int = 0
    by_status: StatusCounts = Field(default_factory=StatusCounts)


class DashboardOut(BaseModel):
    total_tasks: int
    by_status: StatusCounts
    by_priority: PriorityCounts
    overdue: int
    due_today: int
    due_this_week: int
    unassigned: int
    completed_this_week: int
    completion_rate: float = Field(description="Completed / total, 0-100, one decimal")
    total_users: int
    my_work: MyWork
    recent_tasks: list[TaskOut]
    recent_activity: list[ActivityFeedItem]

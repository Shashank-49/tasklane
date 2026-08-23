from datetime import datetime
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import TaskPriority, TaskStatus
from app.schemas.user import UserSummary

SortField = Literal["created_at", "updated_at", "due_date", "priority", "title", "status"]
SortOrder = Literal["asc", "desc"]


class TaskBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    status: TaskStatus = TaskStatus.PENDING
    priority: TaskPriority = TaskPriority.MEDIUM
    assigned_to: int | None = None
    due_date: datetime | None = None

    @field_validator("title")
    @classmethod
    def _strip_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Title cannot be blank")
        return stripped


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    """Every field optional — PUT here behaves as a partial update."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assigned_to: int | None = None
    due_date: datetime | None = None

    @model_validator(mode="after")
    def _at_least_one_field(self) -> "TaskUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        return self


class TaskStatusUpdate(BaseModel):
    status: TaskStatus


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None
    status: TaskStatus
    priority: TaskPriority
    due_date: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    assignee: UserSummary | None = None
    creator: UserSummary | None = None
    comment_count: int = 0

    @property
    def is_overdue(self) -> bool:  # pragma: no cover - convenience only
        return bool(
            self.due_date
            and self.status is not TaskStatus.COMPLETED
            and self.due_date < datetime.now(self.due_date.tzinfo)
        )


class TaskFilters(BaseModel):
    """Parsed `GET /tasks` query string.

    Injected with `Depends()` so filtering logic lives in one reusable place
    instead of being spelled out in the route signature.
    """

    search: str | None = None
    status: list[TaskStatus] | None = None
    priority: list[TaskPriority] | None = None
    assignee: str | None = None
    created_by: int | None = None
    due_before: datetime | None = None
    due_after: datetime | None = None
    overdue: bool | None = None
    sort_by: SortField = "created_at"
    sort_order: SortOrder = "desc"

    @classmethod
    def as_dependency(
        cls,
        search: Annotated[
            str | None, Query(max_length=200, description="Matches task title or description")
        ] = None,
        status: Annotated[
            list[TaskStatus] | None, Query(description="Repeat for multiple: ?status=pending&status=blocked")
        ] = None,
        priority: Annotated[list[TaskPriority] | None, Query()] = None,
        assignee: Annotated[
            str | None,
            Query(description="User id, or the keywords `me` / `unassigned`"),
        ] = None,
        created_by: Annotated[int | None, Query()] = None,
        due_before: Annotated[datetime | None, Query()] = None,
        due_after: Annotated[datetime | None, Query()] = None,
        overdue: Annotated[
            bool | None, Query(description="Only tasks past their due date and not completed")
        ] = None,
        sort_by: Annotated[SortField, Query()] = "created_at",
        sort_order: Annotated[SortOrder, Query()] = "desc",
    ) -> "TaskFilters":
        return cls(
            search=search.strip() if search and search.strip() else None,
            status=status or None,
            priority=priority or None,
            assignee=assignee,
            created_by=created_by,
            due_before=due_before,
            due_after=due_after,
            overdue=overdue,
            sort_by=sort_by,
            sort_order=sort_order,
        )

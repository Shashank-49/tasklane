"""Import every model so Alembic's autogenerate sees the full metadata."""

from app.db.base import Base
from app.models.activity import TaskActivity
from app.models.comment import Comment
from app.models.enums import (
    ActivityAction,
    TaskPriority,
    TaskStatus,
    UserRole,
)
from app.models.task import Task
from app.models.user import User

__all__ = [
    "ActivityAction",
    "Base",
    "Comment",
    "Task",
    "TaskActivity",
    "TaskPriority",
    "TaskStatus",
    "User",
    "UserRole",
]

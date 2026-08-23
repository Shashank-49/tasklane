"""Domain enumerations shared by models, schemas and the seed script."""

from enum import StrEnum


class TaskStatus(StrEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    BLOCKED = "blocked"


class TaskPriority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class UserRole(StrEnum):
    ADMIN = "admin"
    MANAGER = "manager"
    MEMBER = "member"


class ActivityAction(StrEnum):
    CREATED = "created"
    UPDATED = "updated"
    STATUS_CHANGED = "status_changed"
    ASSIGNED = "assigned"
    COMMENTED = "commented"
    DELETED = "deleted"


#: Sort weight so "priority" sorting is urgent -> low rather than alphabetical.
PRIORITY_ORDER: dict[str, int] = {
    TaskPriority.LOW: 1,
    TaskPriority.MEDIUM: 2,
    TaskPriority.HIGH: 3,
    TaskPriority.URGENT: 4,
}

#: Sort weight for status columns / ordering.
STATUS_ORDER: dict[str, int] = {
    TaskStatus.BLOCKED: 1,
    TaskStatus.PENDING: 2,
    TaskStatus.IN_PROGRESS: 3,
    TaskStatus.COMPLETED: 4,
}

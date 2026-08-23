"""Task business rules.

Owns: assignee validation, the `completed_at` side-effect, permission checks,
audit logging, and assembling `TaskOut` (including comment counts).
"""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.pagination import PageParams
from app.models.enums import ActivityAction, TaskStatus, UserRole
from app.models.task import Task
from app.models.user import User
from app.repositories.task_repo import TaskRepository
from app.repositories.user_repo import UserRepository
from app.schemas.task import TaskCreate, TaskFilters, TaskOut, TaskUpdate
from app.services.activity_service import ActivityService, snapshot


class TaskService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = TaskRepository(db)
        self.users = UserRepository(db)
        self.activity = ActivityService(db)

    # --- reads ------------------------------------------------------------
    def list_tasks(
        self, filters: TaskFilters, params: PageParams, *, current_user: User
    ) -> tuple[list[TaskOut], int]:
        tasks, total = self.repo.search(filters, params, current_user_id=current_user.id)
        return self._to_out(tasks), total

    def get(self, task_id: int) -> TaskOut:
        task = self.repo.get_with_relations(task_id)
        if task is None:
            raise NotFoundError("Task", task_id)
        return self._to_out([task])[0]

    def recent(self, limit: int = 5) -> list[TaskOut]:
        return self._to_out(self.repo.recent(limit))

    # --- writes -----------------------------------------------------------
    def create(self, payload: TaskCreate, *, current_user: User) -> TaskOut:
        self._validate_assignee(payload.assigned_to)

        values = payload.model_dump()
        values["created_by"] = current_user.id
        if payload.status is TaskStatus.COMPLETED:
            values["completed_at"] = datetime.now(UTC)

        task = self.repo.create(**values)
        self.activity.log(
            task_id=task.id,
            user_id=current_user.id,
            action=ActivityAction.CREATED,
            new_value=task.title,
        )
        if task.assigned_to:
            self.activity.log(
                task_id=task.id,
                user_id=current_user.id,
                action=ActivityAction.ASSIGNED,
                field="assigned_to",
                new_value=task.assigned_to,
            )
        self.db.commit()
        return self.get(task.id)

    def update(self, task_id: int, payload: TaskUpdate, *, current_user: User) -> TaskOut:
        task = self.repo.get_or_404(task_id)
        self._ensure_can_edit(task, current_user)

        values = payload.model_dump(exclude_unset=True)
        if "assigned_to" in values:
            self._validate_assignee(values["assigned_to"])

        before = snapshot(task)

        # Keep `completed_at` truthful whichever way the status moves.
        if "status" in values and values["status"] != task.status:
            if values["status"] is TaskStatus.COMPLETED:
                values["completed_at"] = datetime.now(UTC)
            elif task.status is TaskStatus.COMPLETED:
                values["completed_at"] = None

        task = self.repo.update(task, **values)
        self.activity.record_changes(
            task_id=task.id, user_id=current_user.id, before=before, after=values
        )
        self.db.commit()
        return self.get(task.id)

    def change_status(
        self, task_id: int, status: TaskStatus, *, current_user: User
    ) -> TaskOut:
        return self.update(task_id, TaskUpdate(status=status), current_user=current_user)

    def delete(self, task_id: int, *, current_user: User) -> None:
        task = self.repo.get_or_404(task_id)
        self._ensure_can_delete(task, current_user)
        self.repo.delete(task)  # comments + activities cascade
        self.db.commit()

    # --- helpers ----------------------------------------------------------
    def _to_out(self, tasks: list[Task]) -> list[TaskOut]:
        """Attach comment counts with one grouped query, never N+1."""
        counts = self.repo.comment_counts([task.id for task in tasks])
        results: list[TaskOut] = []
        for task in tasks:
            out = TaskOut.model_validate(task)
            out.comment_count = counts.get(task.id, 0)
            results.append(out)
        return results

    def _validate_assignee(self, user_id: int | None) -> None:
        if user_id is None:
            return
        user = self.users.get(user_id)
        if user is None:
            raise BadRequestError(f"No user exists with id {user_id}")
        if not user.is_active:
            raise BadRequestError(f"{user.name} is deactivated and cannot be assigned tasks")

    @staticmethod
    def _ensure_can_edit(task: Task, user: User) -> None:
        # Members may edit tasks they created or are assigned; leads may edit any.
        if user.role in (UserRole.ADMIN, UserRole.MANAGER):
            return
        if user.id in (task.created_by, task.assigned_to):
            return
        raise ForbiddenError("You can only edit tasks you created or are assigned to")

    @staticmethod
    def _ensure_can_delete(task: Task, user: User) -> None:
        if user.role in (UserRole.ADMIN, UserRole.MANAGER) or user.id == task.created_by:
            return
        raise ForbiddenError("Only the task creator, a manager or an admin can delete a task")

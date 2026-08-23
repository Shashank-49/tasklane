"""Task queries. Filtering, search, sorting and pagination all run in SQL."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, and_, case, func, or_, select
from sqlalchemy.orm import selectinload

from app.core.pagination import PageParams
from app.models.comment import Comment
from app.models.enums import PRIORITY_ORDER, STATUS_ORDER, TaskStatus
from app.models.task import Task
from app.repositories.base import BaseRepository

#: Keyword assignee filters accepted by the API.
ASSIGNEE_ME = "me"
ASSIGNEE_UNASSIGNED = "unassigned"


def _priority_rank() -> Any:
    """CASE expression so `sort_by=priority` orders urgent -> low, not alphabetically."""
    return case(PRIORITY_ORDER, value=Task.priority, else_=0)


def _status_rank() -> Any:
    return case(STATUS_ORDER, value=Task.status, else_=0)


class TaskRepository(BaseRepository[Task]):
    model = Task

    # --- helpers ----------------------------------------------------------
    @staticmethod
    def overdue_clause() -> Any:
        """A task is overdue when it is past due and not yet completed."""
        return and_(
            Task.due_date.is_not(None),
            Task.due_date < func.now(),
            Task.status != TaskStatus.COMPLETED,
        )

    def _with_relations(self, stmt: Select[Any]) -> Select[Any]:
        return stmt.options(
            selectinload(Task.assignee), selectinload(Task.creator)
        )

    def _apply_filters(
        self, stmt: Select[Any], filters: Any, current_user_id: int | None
    ) -> Select[Any]:
        if filters.search:
            pattern = f"%{filters.search}%"
            stmt = stmt.where(
                or_(Task.title.ilike(pattern), Task.description.ilike(pattern))
            )
        if filters.status:
            stmt = stmt.where(Task.status.in_(filters.status))
        if filters.priority:
            stmt = stmt.where(Task.priority.in_(filters.priority))
        if filters.assignee:
            value = filters.assignee.strip().lower()
            if value == ASSIGNEE_UNASSIGNED:
                stmt = stmt.where(Task.assigned_to.is_(None))
            elif value == ASSIGNEE_ME:
                stmt = stmt.where(Task.assigned_to == current_user_id)
            elif value.isdigit():
                stmt = stmt.where(Task.assigned_to == int(value))
        if filters.created_by is not None:
            stmt = stmt.where(Task.created_by == filters.created_by)
        if filters.due_before:
            stmt = stmt.where(Task.due_date <= filters.due_before)
        if filters.due_after:
            stmt = stmt.where(Task.due_date >= filters.due_after)
        if filters.overdue:
            stmt = stmt.where(self.overdue_clause())
        return stmt

    @staticmethod
    def _apply_sort(stmt: Select[Any], sort_by: str, sort_order: str) -> Select[Any]:
        columns = {
            "created_at": Task.created_at,
            "updated_at": Task.updated_at,
            "due_date": Task.due_date,
            "title": Task.title,
            "priority": _priority_rank(),
            "status": _status_rank(),
        }
        column = columns.get(sort_by, Task.created_at)
        ordering = column.asc() if sort_order == "asc" else column.desc()
        if sort_by == "due_date":
            # Undated tasks always sort last, whichever direction is requested.
            ordering = ordering.nulls_last()
        # Tie-break on id so pagination is stable across pages.
        return stmt.order_by(ordering, Task.id.desc())

    # --- reads ------------------------------------------------------------
    def search(
        self, filters: Any, params: PageParams, *, current_user_id: int | None = None
    ) -> tuple[list[Task], int]:
        stmt = self._with_relations(select(Task))
        stmt = self._apply_filters(stmt, filters, current_user_id)
        stmt = self._apply_sort(stmt, filters.sort_by, filters.sort_order)
        return self.paginate(stmt, params)

    def get_with_relations(self, task_id: int) -> Task | None:
        # populate_existing(): after an update the session already holds this Task
        # with its old `assignee` loaded, and SQLAlchemy will not overwrite loaded
        # attributes by default — so a re-assigned task would return the previous
        # assignee. This forces the fresh row and relationships to win.
        stmt = (
            self._with_relations(select(Task))
            .where(Task.id == task_id)
            .execution_options(populate_existing=True)
        )
        return self.db.execute(stmt).scalars().unique().first()

    def comment_counts(self, task_ids: list[int]) -> dict[int, int]:
        """One grouped query instead of N per-task counts."""
        if not task_ids:
            return {}
        stmt = (
            select(Comment.task_id, func.count(Comment.id))
            .where(Comment.task_id.in_(task_ids))
            .group_by(Comment.task_id)
        )
        return {row[0]: row[1] for row in self.db.execute(stmt).all()}

    def recent(self, limit: int = 5) -> list[Task]:
        stmt = (
            self._with_relations(select(Task))
            .order_by(Task.created_at.desc())
            .limit(limit)
        )
        return list(self.db.execute(stmt).scalars().unique().all())

    # --- aggregates for the dashboard ------------------------------------
    def count_by_status(self, assignee_id: int | None = None) -> dict[str, int]:
        stmt = select(Task.status, func.count(Task.id)).group_by(Task.status)
        if assignee_id is not None:
            stmt = stmt.where(Task.assigned_to == assignee_id)
        return {str(row[0].value if hasattr(row[0], "value") else row[0]): row[1]
                for row in self.db.execute(stmt).all()}

    def count_by_priority(self) -> dict[str, int]:
        stmt = select(Task.priority, func.count(Task.id)).group_by(Task.priority)
        return {str(row[0].value if hasattr(row[0], "value") else row[0]): row[1]
                for row in self.db.execute(stmt).all()}

    def _scalar_count(self, *conditions: Any) -> int:
        stmt = select(func.count()).select_from(Task)
        for condition in conditions:
            stmt = stmt.where(condition)
        return int(self.db.execute(stmt).scalar_one())

    def count_total(self, assignee_id: int | None = None) -> int:
        if assignee_id is None:
            return self._scalar_count()
        return self._scalar_count(Task.assigned_to == assignee_id)

    def count_overdue(self, assignee_id: int | None = None) -> int:
        conditions = [self.overdue_clause()]
        if assignee_id is not None:
            conditions.append(Task.assigned_to == assignee_id)
        return self._scalar_count(*conditions)

    def count_due_between(
        self, start: datetime, end: datetime, assignee_id: int | None = None
    ) -> int:
        conditions = [
            Task.due_date.is_not(None),
            Task.due_date >= start,
            Task.due_date < end,
            Task.status != TaskStatus.COMPLETED,
        ]
        if assignee_id is not None:
            conditions.append(Task.assigned_to == assignee_id)
        return self._scalar_count(*conditions)

    def count_due_today(self, assignee_id: int | None = None) -> int:
        today = datetime.combine(date.today(), datetime.min.time(), tzinfo=UTC)
        return self.count_due_between(today, today + timedelta(days=1), assignee_id)

    def count_due_this_week(self, assignee_id: int | None = None) -> int:
        today = datetime.combine(date.today(), datetime.min.time(), tzinfo=UTC)
        return self.count_due_between(today, today + timedelta(days=7), assignee_id)

    def count_unassigned(self) -> int:
        return self._scalar_count(Task.assigned_to.is_(None))

    def count_completed_since(self, since: datetime) -> int:
        return self._scalar_count(
            Task.status == TaskStatus.COMPLETED, Task.completed_at >= since
        )

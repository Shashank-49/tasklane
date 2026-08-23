from typing import Annotated

from fastapi import APIRouter, Depends, Response, status

from app.core.deps import CurrentUser, DbSession
from app.core.pagination import Page, PageParams
from app.schemas.activity import ActivityOut
from app.schemas.comment import CommentCreate, CommentOut
from app.schemas.task import (
    TaskCreate,
    TaskFilters,
    TaskOut,
    TaskStatusUpdate,
    TaskUpdate,
)
from app.services.activity_service import ActivityService
from app.services.comment_service import CommentService
from app.services.task_service import TaskService

router = APIRouter(prefix="/tasks", tags=["tasks"])

Params = Annotated[PageParams, Depends(PageParams.as_dependency)]
Filters = Annotated[TaskFilters, Depends(TaskFilters.as_dependency)]


@router.get(
    "",
    response_model=Page[TaskOut],
    summary="List tasks with search, filters, sorting and pagination",
    description=(
        "All filtering happens in the database. Examples:\n\n"
        "- `?status=in_progress&priority=high`\n"
        "- `?assignee=12`, `?assignee=me`, `?assignee=unassigned`\n"
        "- `?search=shopify` (matches title or description)\n"
        "- `?overdue=true`\n"
        "- `?sort_by=due_date&sort_order=asc`\n"
        "- `?page=1&limit=20`"
    ),
)
def list_tasks(
    db: DbSession, filters: Filters, params: Params, current_user: CurrentUser
) -> Page[TaskOut]:
    tasks, total = TaskService(db).list_tasks(filters, params, current_user=current_user)
    return Page[TaskOut].create(tasks, total, params)


@router.post(
    "",
    response_model=TaskOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a task",
)
def create_task(
    payload: TaskCreate, db: DbSession, current_user: CurrentUser, response: Response
) -> TaskOut:
    task = TaskService(db).create(payload, current_user=current_user)
    response.headers["Location"] = f"/api/v1/tasks/{task.id}"
    return task


@router.get("/{task_id}", response_model=TaskOut, summary="Get one task")
def get_task(task_id: int, db: DbSession, _: CurrentUser) -> TaskOut:
    return TaskService(db).get(task_id)


@router.put("/{task_id}", response_model=TaskOut, summary="Update a task")
def update_task(
    task_id: int, payload: TaskUpdate, db: DbSession, current_user: CurrentUser
) -> TaskOut:
    return TaskService(db).update(task_id, payload, current_user=current_user)


@router.patch(
    "/{task_id}/status",
    response_model=TaskOut,
    summary="Change only the status (used by the Kanban board)",
)
def change_status(
    task_id: int, payload: TaskStatusUpdate, db: DbSession, current_user: CurrentUser
) -> TaskOut:
    return TaskService(db).change_status(task_id, payload.status, current_user=current_user)


@router.delete(
    "/{task_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a task"
)
def delete_task(task_id: int, db: DbSession, current_user: CurrentUser) -> None:
    TaskService(db).delete(task_id, current_user=current_user)


# --- nested resources -------------------------------------------------------
@router.get(
    "/{task_id}/comments", response_model=Page[CommentOut], summary="List task comments"
)
def list_comments(
    task_id: int, db: DbSession, params: Params, _: CurrentUser
) -> Page[CommentOut]:
    comments, total = CommentService(db).list_for_task(task_id, params)
    return Page[CommentOut].create(
        [CommentOut.model_validate(c) for c in comments], total, params
    )


@router.post(
    "/{task_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a comment or note to a task",
)
def create_comment(
    task_id: int, payload: CommentCreate, db: DbSession, current_user: CurrentUser
) -> CommentOut:
    comment = CommentService(db).create(task_id, payload, current_user=current_user)
    return CommentOut.model_validate(comment)


@router.get(
    "/{task_id}/activity",
    response_model=Page[ActivityOut],
    summary="Audit history for a task",
)
def list_activity(
    task_id: int, db: DbSession, params: Params, _: CurrentUser
) -> Page[ActivityOut]:
    TaskService(db).get(task_id)  # 404 for an unknown task
    entries, total = ActivityService(db).list_for_task(task_id, params)
    return Page[ActivityOut].create(
        [ActivityOut.model_validate(e) for e in entries], total, params
    )

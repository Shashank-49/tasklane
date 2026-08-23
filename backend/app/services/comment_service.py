"""Comments on tasks. Adding a comment also lands in the task's activity feed."""

from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError
from app.core.pagination import PageParams
from app.models.comment import Comment
from app.models.enums import ActivityAction, UserRole
from app.models.user import User
from app.repositories.comment_repo import CommentRepository
from app.repositories.task_repo import TaskRepository
from app.schemas.comment import CommentCreate
from app.services.activity_service import ActivityService

#: Activity feed shows a preview, not the whole comment body.
_PREVIEW_LENGTH = 140


class CommentService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = CommentRepository(db)
        self.tasks = TaskRepository(db)
        self.activity = ActivityService(db)

    def list_for_task(
        self, task_id: int, params: PageParams
    ) -> tuple[list[Comment], int]:
        self.tasks.get_or_404(task_id)  # 404 on an unknown task, not an empty list
        return self.repo.list_for_task(task_id, params)

    def create(self, task_id: int, payload: CommentCreate, *, current_user: User) -> Comment:
        self.tasks.get_or_404(task_id)
        comment = self.repo.create(
            task_id=task_id, user_id=current_user.id, comment=payload.comment
        )
        preview = payload.comment[:_PREVIEW_LENGTH]
        if len(payload.comment) > _PREVIEW_LENGTH:
            preview += "…"
        self.activity.log(
            task_id=task_id,
            user_id=current_user.id,
            action=ActivityAction.COMMENTED,
            new_value=preview,
        )
        self.db.commit()
        self.db.refresh(comment)
        return comment

    def delete(self, comment_id: int, *, current_user: User) -> None:
        comment = self.repo.get_or_404(comment_id)
        if comment.user_id != current_user.id and current_user.role is not UserRole.ADMIN:
            raise ForbiddenError("You can only delete your own comments")
        self.repo.delete(comment)
        self.db.commit()

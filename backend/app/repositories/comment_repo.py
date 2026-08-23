from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.pagination import PageParams
from app.models.comment import Comment
from app.repositories.base import BaseRepository


class CommentRepository(BaseRepository[Comment]):
    model = Comment

    def list_for_task(
        self, task_id: int, params: PageParams, *, newest_first: bool = False
    ) -> tuple[list[Comment], int]:
        order = Comment.created_at.desc() if newest_first else Comment.created_at.asc()
        stmt = (
            select(Comment)
            .options(selectinload(Comment.user))
            .where(Comment.task_id == task_id)
            .order_by(order, Comment.id.asc())
        )
        return self.paginate(stmt, params)

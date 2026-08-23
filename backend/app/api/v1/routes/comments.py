from fastapi import APIRouter, status

from app.core.deps import CurrentUser, DbSession
from app.services.comment_service import CommentService

router = APIRouter(prefix="/comments", tags=["comments"])


@router.delete(
    "/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a comment (author or admin)",
)
def delete_comment(comment_id: int, db: DbSession, current_user: CurrentUser) -> None:
    CommentService(db).delete(comment_id, current_user=current_user)

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.user import UserSummary


class CommentCreate(BaseModel):
    comment: str = Field(min_length=1, max_length=5_000)

    @field_validator("comment")
    @classmethod
    def _strip(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Comment cannot be blank")
        return stripped


class CommentUpdate(CommentCreate):
    pass


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    comment: str
    created_at: datetime
    updated_at: datetime
    user: UserSummary | None = None

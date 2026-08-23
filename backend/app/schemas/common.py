"""Shared response shapes."""

from typing import Any

from pydantic import BaseModel, Field

from app.core.pagination import Page, PageMeta

__all__ = ["ErrorResponse", "FieldError", "Message", "Page", "PageMeta"]


class Message(BaseModel):
    """Generic acknowledgement body."""

    detail: str


class FieldError(BaseModel):
    field: str
    message: str


class ErrorResponse(BaseModel):
    """Every non-2xx response from this API has this shape."""

    detail: str = Field(description="Human-readable error message")
    code: str = Field(description="Stable machine-readable error code")
    errors: list[FieldError] | None = Field(
        default=None, description="Per-field validation failures, when applicable"
    )
    request_id: str | None = None

    model_config = {
        "json_schema_extra": {
            "example": {
                "detail": "Task with id 42 was not found",
                "code": "not_found",
                "errors": None,
                "request_id": "a1b2c3d4e5f6",
            }
        }
    }


class BulkResult(BaseModel):
    created: int
    skipped: int
    details: list[Any] = Field(default_factory=list)

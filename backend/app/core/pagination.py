"""Reusable pagination primitives shared by every list endpoint."""

from dataclasses import dataclass
from typing import Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel

T = TypeVar("T")

MAX_PAGE_SIZE = 100
DEFAULT_PAGE_SIZE = 20


@dataclass(frozen=True)
class PageParams:
    """Injected via `Depends(PageParams.as_dependency)` on any list route."""

    page: int
    limit: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.limit

    @classmethod
    def as_dependency(
        cls,
        page: int = Query(1, ge=1, description="1-indexed page number"),
        limit: int = Query(
            DEFAULT_PAGE_SIZE,
            ge=1,
            le=MAX_PAGE_SIZE,
            description=f"Items per page (max {MAX_PAGE_SIZE})",
        ),
    ) -> "PageParams":
        return cls(page=page, limit=limit)


class PageMeta(BaseModel):
    page: int
    limit: int
    total: int
    total_pages: int
    has_next: bool
    has_prev: bool


class Page(BaseModel, Generic[T]):
    """Uniform envelope returned by every paginated endpoint."""

    items: list[T]
    meta: PageMeta

    @classmethod
    def create(cls, items: list[T], total: int, params: PageParams) -> "Page[T]":
        total_pages = (total + params.limit - 1) // params.limit if total else 0
        return cls(
            items=items,
            meta=PageMeta(
                page=params.page,
                limit=params.limit,
                total=total,
                total_pages=total_pages,
                has_next=params.page < total_pages,
                has_prev=params.page > 1,
            ),
        )

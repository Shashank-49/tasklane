"""Generic CRUD repository.

Every concrete repository inherits this and adds only its specialised queries,
so the same paging/counting/fetching code is never rewritten. All SQLAlchemy
usage in the application lives in this package — services and routes never
build queries themselves.
"""

from typing import Any, Generic, TypeVar

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.pagination import PageParams
from app.db.base import Base

ModelType = TypeVar("ModelType", bound=Base)


class BaseRepository(Generic[ModelType]):
    model: type[ModelType]

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- reads ------------------------------------------------------------
    def get(self, obj_id: int) -> ModelType | None:
        return self.db.get(self.model, obj_id)

    def get_or_404(self, obj_id: int) -> ModelType:
        obj = self.get(obj_id)
        if obj is None:
            raise NotFoundError(self.model.__name__, obj_id)
        return obj

    def get_by(self, **filters: Any) -> ModelType | None:
        stmt = select(self.model).filter_by(**filters).limit(1)
        return self.db.execute(stmt).scalars().first()

    def exists(self, **filters: Any) -> bool:
        stmt = select(func.count()).select_from(self.model).filter_by(**filters)
        return bool(self.db.execute(stmt).scalar_one())

    def count(self, stmt: Select[Any] | None = None) -> int:
        """Count rows, optionally for an already-filtered SELECT."""
        if stmt is None:
            stmt = select(self.model)
        # Strip ORDER BY (illegal/pointless inside a COUNT subquery) before counting.
        count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
        return int(self.db.execute(count_stmt).scalar_one())

    def paginate(self, stmt: Select[Any], params: PageParams) -> tuple[list[ModelType], int]:
        """Run a filtered SELECT as one COUNT + one windowed fetch."""
        total = self.count(stmt)
        rows = (
            self.db.execute(stmt.offset(params.offset).limit(params.limit))
            .scalars()
            .unique()
            .all()
        )
        return list(rows), total

    def list_all(self) -> list[ModelType]:
        return list(self.db.execute(select(self.model)).scalars().unique().all())

    # --- writes -----------------------------------------------------------
    def create(self, **values: Any) -> ModelType:
        obj = self.model(**values)
        self.db.add(obj)
        self.db.flush()
        return obj

    def update(self, obj: ModelType, **values: Any) -> ModelType:
        for key, value in values.items():
            setattr(obj, key, value)
        self.db.add(obj)
        self.db.flush()
        return obj

    def delete(self, obj: ModelType) -> None:
        self.db.delete(obj)
        self.db.flush()

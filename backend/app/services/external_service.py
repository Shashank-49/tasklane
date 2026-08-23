"""Bridges the external directory API to our own user records."""

from sqlalchemy.orm import Session

from app.integrations.randomuser import clear_cache, fetch_users
from app.schemas.external import (
    ExternalImportResult,
    ExternalUserImport,
    ExternalUsersResponse,
)
from app.schemas.user import UserOut
from app.services.user_service import UserService


class ExternalService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserService(db)

    async def list_candidates(
        self, count: int = 8, *, seed: str | None = None, refresh: bool = False
    ) -> ExternalUsersResponse:
        if refresh:
            clear_cache()
        return await fetch_users(count, seed=seed)

    def import_user(self, payload: ExternalUserImport) -> ExternalImportResult:
        """Create a real, immediately-assignable Tasklane user from a profile."""
        user, password = self.users.create_from_external(
            name=payload.name,
            email=payload.email,
            avatar_url=payload.avatar_url,
            job_title=payload.job_title,
            role=payload.role,
        )
        return ExternalImportResult(
            user=UserOut.model_validate(user), generated_password=password
        )

"""User business rules: uniqueness, hashing, role changes, safe deletion."""

import secrets

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError
from app.core.pagination import PageParams
from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.user import UserCreate, UserUpdate


class UserService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = UserRepository(db)

    def get(self, user_id: int) -> User:
        return self.repo.get_or_404(user_id)

    def list_users(
        self,
        params: PageParams,
        *,
        search: str | None = None,
        role: UserRole | None = None,
        is_active: bool | None = None,
    ) -> tuple[list[User], int]:
        return self.repo.search(params, search=search, role=role, is_active=is_active)

    def create(self, payload: UserCreate) -> User:
        self._ensure_email_free(payload.email)
        user = self.repo.create(
            name=payload.name.strip(),
            email=payload.email.lower().strip(),
            role=payload.role,
            job_title=payload.job_title,
            avatar_url=payload.avatar_url,
            hashed_password=hash_password(payload.password),
        )
        self.db.commit()
        self.db.refresh(user)
        return user

    def create_from_external(
        self,
        *,
        name: str,
        email: str,
        avatar_url: str | None,
        job_title: str | None,
        role: UserRole,
    ) -> tuple[User, str]:
        """Import a directory profile; returns the user and its temp password."""
        self._ensure_email_free(email)
        password = secrets.token_urlsafe(12)
        user = self.repo.create(
            name=name.strip(),
            email=email.lower().strip(),
            role=role,
            job_title=job_title,
            avatar_url=avatar_url,
            hashed_password=hash_password(password),
        )
        self.db.commit()
        self.db.refresh(user)
        return user, password

    def update(self, user_id: int, payload: UserUpdate, *, actor: User) -> User:
        user = self.repo.get_or_404(user_id)

        if payload.role is not None and payload.role != user.role:
            if actor.role is not UserRole.ADMIN:
                raise ForbiddenError("Only an admin can change a user's role")
            if actor.id == user.id:
                raise ForbiddenError("You cannot change your own role")

        values = payload.model_dump(exclude_unset=True, exclude={"password"})
        if payload.email and payload.email.lower() != user.email.lower():
            self._ensure_email_free(payload.email)
            values["email"] = payload.email.lower().strip()
        if payload.password:
            values["hashed_password"] = hash_password(payload.password)

        user = self.repo.update(user, **values)
        self.db.commit()
        self.db.refresh(user)
        return user

    def delete(self, user_id: int, *, actor: User) -> None:
        user = self.repo.get_or_404(user_id)
        if user.id == actor.id:
            raise ForbiddenError("You cannot delete your own account")
        # Tasks survive: `assigned_to`/`created_by` are ON DELETE SET NULL.
        self.repo.delete(user)
        self.db.commit()

    def _ensure_email_free(self, email: str) -> None:
        if self.repo.get_by_email(email):
            raise ConflictError(f"A user with the email {email} already exists")

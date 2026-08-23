"""Shared FastAPI dependencies: database session, current user, RBAC."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.repositories.user_repo import UserRepository

# auto_error=False so a missing header raises our own 401 shape, not FastAPI's.
_bearer = HTTPBearer(auto_error=False, description="JWT from POST /auth/login")

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)] = None,
) -> User:
    if credentials is None or not credentials.credentials:
        raise UnauthorizedError("Authentication required")

    payload = decode_access_token(credentials.credentials)
    subject = payload.get("sub")
    if not subject or not str(subject).isdigit():
        raise UnauthorizedError("Malformed authentication token")

    user = UserRepository(db).get(int(subject))
    if user is None:
        raise UnauthorizedError("The account for this token no longer exists")
    if not user.is_active:
        raise ForbiddenError("This account has been deactivated")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: UserRole) -> Callable[[User], User]:
    """Route guard: `Depends(require_roles(UserRole.ADMIN))`."""

    def dependency(current_user: CurrentUser) -> User:
        if current_user.role not in roles:
            allowed = ", ".join(role.value for role in roles)
            raise ForbiddenError(f"This action requires one of these roles: {allowed}")
        return current_user

    return dependency


require_admin = require_roles(UserRole.ADMIN)
require_manager = require_roles(UserRole.ADMIN, UserRole.MANAGER)

AdminUser = Annotated[User, Depends(require_admin)]
ManagerUser = Annotated[User, Depends(require_manager)]


def get_request_id(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)

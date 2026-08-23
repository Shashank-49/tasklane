from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.security import OAuth2PasswordRequestForm

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.schemas.auth import LoginRequest, Token
from app.schemas.user import UserCreate, UserOut
from app.services.auth_service import AuthService
from app.services.user_service import UserService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token, summary="Log in with email and password")
def login(payload: LoginRequest, db: DbSession) -> Token:
    return AuthService(db).login(payload.email, payload.password)


@router.post(
    "/token",
    response_model=Token,
    summary="OAuth2 password flow (enables Authorize in /docs)",
)
def login_oauth2(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession
) -> Token:
    # `username` carries the email, per the OAuth2 password-flow spec.
    return AuthService(db).login(form_data.username, form_data.password)


@router.get("/me", response_model=UserOut, summary="The authenticated user")
def read_me(current_user: CurrentUser) -> UserOut:
    return UserOut.model_validate(current_user)


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user (admin only)",
)
def register(payload: UserCreate, db: DbSession, _: AdminUser) -> UserOut:
    return UserOut.model_validate(UserService(db).create(payload))

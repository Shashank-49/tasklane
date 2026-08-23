from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.deps import AdminUser, CurrentUser, DbSession, ManagerUser
from app.core.exceptions import ForbiddenError
from app.core.pagination import Page, PageParams
from app.models.enums import UserRole
from app.schemas.user import UserCreate, UserOut, UserUpdate
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["users"])

Params = Annotated[PageParams, Depends(PageParams.as_dependency)]


@router.get("", response_model=Page[UserOut], summary="List team members")
def list_users(
    db: DbSession,
    params: Params,
    _: CurrentUser,
    search: Annotated[str | None, Query(max_length=200)] = None,
    role: Annotated[UserRole | None, Query()] = None,
    is_active: Annotated[bool | None, Query()] = None,
) -> Page[UserOut]:
    users, total = UserService(db).list_users(
        params, search=search, role=role, is_active=is_active
    )
    return Page[UserOut].create([UserOut.model_validate(u) for u in users], total, params)


@router.post(
    "",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a team member (manager or admin)",
)
def create_user(payload: UserCreate, db: DbSession, _: ManagerUser, response: Response) -> UserOut:
    user = UserService(db).create(payload)
    response.headers["Location"] = f"/api/v1/users/{user.id}"
    return UserOut.model_validate(user)


@router.get("/{user_id}", response_model=UserOut, summary="Get one team member")
def get_user(user_id: int, db: DbSession, _: CurrentUser) -> UserOut:
    return UserOut.model_validate(UserService(db).get(user_id))


@router.put("/{user_id}", response_model=UserOut, summary="Update a team member")
def update_user(
    user_id: int, payload: UserUpdate, db: DbSession, current_user: CurrentUser
) -> UserOut:
    # Anyone may edit themselves; editing others requires manager or admin.
    if current_user.id != user_id and current_user.role not in (
        UserRole.ADMIN,
        UserRole.MANAGER,
    ):
        raise ForbiddenError("You can only edit your own profile")
    return UserOut.model_validate(UserService(db).update(user_id, payload, actor=current_user))


@router.delete(
    "/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a team member (admin only)",
)
def delete_user(user_id: int, db: DbSession, current_user: AdminUser) -> None:
    UserService(db).delete(user_id, actor=current_user)

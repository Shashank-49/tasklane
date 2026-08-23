"""External directory integration.

Kept in its own router so the third-party boundary is obvious and easy to swap.
"""

from typing import Annotated

from fastapi import APIRouter, Query, status

from app.core.deps import CurrentUser, DbSession, ManagerUser
from app.schemas.external import (
    ExternalImportResult,
    ExternalUserImport,
    ExternalUsersResponse,
)
from app.services.external_service import ExternalService

router = APIRouter(prefix="/external", tags=["external"])


@router.get(
    "/users",
    response_model=ExternalUsersResponse,
    summary="Fetch candidate team members from the external directory",
    description=(
        "Proxies randomuser.me through a timeout-bounded, retrying, rate-limited "
        "client and normalises the nested upstream payload into a flat shape. "
        "Results are cached briefly; pass `refresh=true` to bypass the cache. "
        "Upstream failures return 502, never a 500."
    ),
    responses={502: {"description": "The external service failed or timed out"}},
)
async def list_external_users(
    db: DbSession,
    _: CurrentUser,
    count: Annotated[int, Query(ge=1, le=50, description="How many profiles to fetch")] = 8,
    seed: Annotated[str | None, Query(description="Reproducible results for a given seed")] = None,
    refresh: Annotated[bool, Query(description="Bypass the local cache")] = False,
) -> ExternalUsersResponse:
    return await ExternalService(db).list_candidates(count, seed=seed, refresh=refresh)


@router.post(
    "/users/import",
    response_model=ExternalImportResult,
    status_code=status.HTTP_201_CREATED,
    summary="Import an external profile as a real team member",
    description=(
        "Creates a Tasklane user from a fetched profile so they are immediately "
        "assignable. Returns a one-time generated password."
    ),
)
def import_external_user(
    payload: ExternalUserImport, db: DbSession, _: ManagerUser
) -> ExternalImportResult:
    return ExternalService(db).import_user(payload)

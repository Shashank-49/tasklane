from fastapi import APIRouter

from app.core.deps import CurrentUser, DbSession
from app.schemas.dashboard import DashboardOut
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get(
    "",
    response_model=DashboardOut,
    summary="All dashboard statistics in one call",
    description=(
        "Team-wide counts by status and priority, overdue and due-soon numbers, "
        "the requesting user's own workload, recent tasks and recent activity. "
        "Every figure is a database aggregate."
    ),
)
def get_dashboard(db: DbSession, current_user: CurrentUser) -> DashboardOut:
    return DashboardService(db).build(current_user=current_user)

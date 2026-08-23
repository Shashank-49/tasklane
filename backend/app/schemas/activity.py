from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import ActivityAction
from app.schemas.user import UserSummary


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    action: ActivityAction
    field: str | None
    old_value: str | None
    new_value: str | None
    created_at: datetime
    user: UserSummary | None = None


class ActivityFeedItem(ActivityOut):
    """Activity row enriched with its task title, for the dashboard feed."""

    task_title: str | None = None

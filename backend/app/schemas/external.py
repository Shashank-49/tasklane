from pydantic import BaseModel, EmailStr, Field

from app.models.enums import UserRole
from app.schemas.user import UserOut


class ExternalUserOut(BaseModel):
    """A candidate profile fetched from the external directory API.

    The upstream payload is deeply nested and inconsistent; this is the flat,
    stable shape the frontend actually consumes.
    """

    external_id: str = Field(description="Stable id from the upstream provider")
    name: str
    email: EmailStr
    avatar_url: str | None = None
    location: str | None = None
    phone: str | None = None
    job_title: str | None = None


class ExternalUsersResponse(BaseModel):
    items: list[ExternalUserOut]
    source: str
    cached: bool = Field(description="True when served from the local TTL cache")
    fetched_at: str


class ExternalUserImport(BaseModel):
    """Turn a fetched profile into a real Tasklane user."""

    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    avatar_url: str | None = Field(default=None, max_length=500)
    job_title: str | None = Field(default=None, max_length=120)
    role: UserRole = UserRole.MEMBER


class ExternalImportResult(BaseModel):
    user: UserOut
    generated_password: str = Field(
        description="Temporary password for the imported user; shown once"
    )

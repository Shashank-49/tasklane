"""Application settings, loaded once from the environment / .env file."""

from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # --- App -------------------------------------------------------------
    PROJECT_NAME: str = "Tasklane API"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    DEBUG: bool = False

    # --- Database --------------------------------------------------------
    # Neon / Supabase / local Postgres all use the same URL shape.
    DATABASE_URL: str = "postgresql+psycopg://tasklane:tasklane@localhost:5432/tasklane"
    DB_ECHO: bool = False
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10
    DB_POOL_RECYCLE: int = 300  # Neon drops idle connections; recycle before it does.

    # --- Auth ------------------------------------------------------------
    JWT_SECRET: str = "change-me-in-production"
    # bcrypt work factor. 12 is the production default; the test suite drops it
    # to 4 so fixtures that create users aren't dominated by hashing time.
    BCRYPT_ROUNDS: int = 12
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24h

    # --- CORS ------------------------------------------------------------
    # NoDecode: take the raw env string and split it ourselves, so a plain
    # comma-separated CORS_ORIGINS in .env works without JSON quoting.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    # --- External API integration ----------------------------------------
    EXTERNAL_API_BASE_URL: str = "https://randomuser.me"
    EXTERNAL_API_KEY: str | None = None
    EXTERNAL_API_TIMEOUT: float = 10.0
    EXTERNAL_API_CONNECT_TIMEOUT: float = 5.0
    EXTERNAL_API_MAX_RETRIES: int = 3
    EXTERNAL_API_CACHE_TTL: int = 60  # seconds
    EXTERNAL_API_RATE_LIMIT: int = 20  # requests per minute, outbound

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        """Allow CORS_ORIGINS to be given as a comma-separated string in .env."""
        if isinstance(value, str) and not value.strip().startswith("["):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def sync_database_url(self) -> str:
        """Normalise bare `postgresql://` URLs (as copied from Neon) to the psycopg driver."""
        url = self.DATABASE_URL
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

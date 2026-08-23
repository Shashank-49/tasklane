"""Tasklane API application factory."""

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import AppError, ConflictError
from app.core.logging import RequestContextMiddleware, configure_logging
from app.integrations.http_client import close_client
from app.schemas.common import ErrorResponse, FieldError

logger = logging.getLogger("tasklane")

DESCRIPTION = """
Internal task and management API for **Tasklane**.

* **Auth** — `POST /api/v1/auth/login` returns a JWT. Send it as `Authorization: Bearer <token>`,
  or click **Authorize** above and use your email as the username.
* **Roles** — `admin` (everything), `manager` (team and task management), `member` (own work).
* **Errors** — every failure returns `{ detail, code, errors?, request_id }`.
* **Pagination** — list endpoints return `{ items, meta }` and accept `page` and `limit`.
"""


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
    configure_logging(settings.DEBUG)
    logger.info("%s v%s starting", settings.PROJECT_NAME, settings.VERSION)
    yield
    await close_client()  # release the shared outbound HTTP pool
    logger.info("Shutdown complete")


def _error_response(
    status_code: int,
    detail: str,
    code: str,
    request: Request,
    errors: list[FieldError] | None = None,
) -> JSONResponse:
    body = ErrorResponse(
        detail=detail,
        code=code,
        errors=errors,
        request_id=getattr(request.state, "request_id", None),
    )
    return JSONResponse(status_code=status_code, content=jsonable_encoder(body))


def create_app() -> FastAPI:
    configure_logging(settings.DEBUG)

    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description=DESCRIPTION,
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID", "Location"],
    )
    app.add_middleware(RequestContextMiddleware)

    # --- error handling: one consistent JSON shape for every failure ---------
    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        if exc.status_code >= 500:
            logger.error("%s: %s", exc.code, exc.message)
        return _error_response(exc.status_code, exc.message, exc.code, request)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        errors = [
            FieldError(
                # Drop the "body"/"query" prefix so the field name is usable in a form.
                field=".".join(str(part) for part in error["loc"][1:]) or str(error["loc"][0]),
                message=error["msg"],
            )
            for error in exc.errors()
        ]
        return _error_response(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "The request body or query parameters are invalid",
            "validation_error",
            request,
            errors,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        codes = {404: "not_found", 405: "method_not_allowed", 403: "forbidden"}
        return _error_response(
            exc.status_code,
            str(exc.detail),
            codes.get(exc.status_code, "http_error"),
            request,
        )

    @app.exception_handler(IntegrityError)
    async def handle_integrity_error(request: Request, exc: IntegrityError) -> JSONResponse:
        logger.warning("Database integrity error: %s", exc)
        conflict = ConflictError("This operation conflicts with existing data")
        return _error_response(
            conflict.status_code, conflict.message, conflict.code, request
        )

    @app.exception_handler(SQLAlchemyError)
    async def handle_db_error(request: Request, exc: SQLAlchemyError) -> JSONResponse:
        logger.exception("Unhandled database error", exc_info=exc)
        return _error_response(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "The database is unavailable. Please try again shortly.",
            "database_error",
            request,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error", exc_info=exc)
        return _error_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "An unexpected error occurred",
            "internal_error",
            request,
        )

    # --- routes -------------------------------------------------------------
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/health", tags=["meta"], summary="Liveness probe")
    def health() -> dict[str, str]:
        return {"status": "ok", "service": settings.PROJECT_NAME, "version": settings.VERSION}

    @app.get("/", tags=["meta"], include_in_schema=False)
    def root() -> dict[str, str]:
        return {"service": settings.PROJECT_NAME, "docs": "/docs", "health": "/health"}

    return app


app = create_app()

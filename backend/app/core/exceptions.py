"""Application error hierarchy.

Services raise these; a single handler in `main.py` turns them into consistent
JSON responses with the right HTTP status. Routes never build error responses
by hand.
"""

from typing import Any


class AppError(Exception):
    """Base class for every expected (non-bug) failure."""

    status_code: int = 400
    code: str = "bad_request"

    def __init__(self, message: str, *, details: Any = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class BadRequestError(AppError):
    status_code = 400
    code = "bad_request"


class UnauthorizedError(AppError):
    status_code = 401
    code = "unauthorized"


class ForbiddenError(AppError):
    status_code = 403
    code = "forbidden"


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"

    def __init__(self, resource: str = "Resource", identifier: Any = None) -> None:
        message = (
            f"{resource} with id {identifier} was not found"
            if identifier is not None
            else f"{resource} was not found"
        )
        super().__init__(message)


class ConflictError(AppError):
    status_code = 409
    code = "conflict"


class ExternalAPIError(AppError):
    """Upstream third-party API failed, timed out, or rate-limited us."""

    status_code = 502
    code = "external_api_error"


class RateLimitedError(AppError):
    status_code = 429
    code = "rate_limited"

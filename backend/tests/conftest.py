"""Test fixtures.

Each test runs against a real Postgres schema created and dropped per session,
so the tests exercise the same dialect (enums, ILIKE, NULLS LAST) as production.
Set TEST_DATABASE_URL to point elsewhere.
"""

import os

os.environ.setdefault("BCRYPT_ROUNDS", "4")  # must precede app.core.config import

from collections.abc import Generator  # noqa: E402
from datetime import UTC, datetime, timedelta  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import Session, sessionmaker  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Comment, Task, User  # noqa: E402
from app.models.enums import TaskPriority, TaskStatus, UserRole  # noqa: E402

TEST_DATABASE_URL = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://tasklane:tasklane@localhost:5433/tasklane_test",
)
PASSWORD = "Password123!"  # noqa: S105 - test fixture


def _ensure_test_database() -> None:
    """Create the dedicated test database if it isn't there yet."""
    admin_url = TEST_DATABASE_URL.rsplit("/", 1)[0] + "/postgres"
    db_name = TEST_DATABASE_URL.rsplit("/", 1)[1]
    engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with engine.connect() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": db_name}
        ).scalar()
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{db_name}"'))
    engine.dispose()


@pytest.fixture(scope="session")
def engine():
    _ensure_test_database()
    engine = create_engine(TEST_DATABASE_URL)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def db(engine) -> Generator[Session]:
    """A clean database for every test."""
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = TestSession()
    # Truncate rather than recreate: much faster, and resets identity columns.
    session.execute(
        text("TRUNCATE task_activities, comments, tasks, users RESTART IDENTITY CASCADE")
    )
    session.commit()
    yield session
    session.close()


@pytest.fixture
def client(db: Session) -> Generator[TestClient]:
    """TestClient wired to the test session instead of the real one."""
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# --- data fixtures ----------------------------------------------------------
@pytest.fixture
def users(db: Session) -> dict[str, User]:
    records = {
        "admin": User(
            name="Admin User", email="admin@test.dev", role=UserRole.ADMIN,
            hashed_password=hash_password(PASSWORD),
        ),
        "manager": User(
            name="Manager User", email="manager@test.dev", role=UserRole.MANAGER,
            hashed_password=hash_password(PASSWORD),
        ),
        "member": User(
            name="Member User", email="member@test.dev", role=UserRole.MEMBER,
            hashed_password=hash_password(PASSWORD),
        ),
        "other": User(
            name="Other Member", email="other@test.dev", role=UserRole.MEMBER,
            hashed_password=hash_password(PASSWORD),
        ),
    }
    db.add_all(records.values())
    db.commit()
    for user in records.values():
        db.refresh(user)
    return records


@pytest.fixture
def tasks(db: Session, users: dict[str, User]) -> list[Task]:
    now = datetime.now(UTC)
    records = [
        Task(title="Migrate Shopify storefront", description="Theme port work",
             status=TaskStatus.IN_PROGRESS, priority=TaskPriority.HIGH,
             assigned_to=users["member"].id, created_by=users["admin"].id,
             due_date=now + timedelta(days=3)),
        Task(title="Fix login redirect", description="Bug on Safari",
             status=TaskStatus.PENDING, priority=TaskPriority.URGENT,
             assigned_to=users["member"].id, created_by=users["manager"].id,
             due_date=now - timedelta(days=2)),  # overdue
        Task(title="Write documentation", description="Runbook for onboarding",
             status=TaskStatus.COMPLETED, priority=TaskPriority.LOW,
             assigned_to=users["other"].id, created_by=users["admin"].id,
             due_date=now - timedelta(days=5), completed_at=now - timedelta(days=4)),
        Task(title="Unassigned backlog item", description="Nobody owns this yet",
             status=TaskStatus.BLOCKED, priority=TaskPriority.MEDIUM,
             assigned_to=None, created_by=users["admin"].id, due_date=None),
    ]
    db.add_all(records)
    db.commit()
    for task in records:
        db.refresh(task)
    return records


def auth_header(client: TestClient, email: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client: TestClient, users: dict[str, User]) -> dict[str, str]:
    return auth_header(client, "admin@test.dev")


@pytest.fixture
def member_headers(client: TestClient, users: dict[str, User]) -> dict[str, str]:
    return auth_header(client, "member@test.dev")


@pytest.fixture
def comment(db: Session, tasks: list[Task], users: dict[str, User]) -> Comment:
    record = Comment(task_id=tasks[0].id, user_id=users["member"].id, comment="A note")
    db.add(record)
    db.commit()
    db.refresh(record)
    return record

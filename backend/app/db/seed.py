"""Seed the database with a realistic team, backlog and history.

Usage:
    python -m app.db.seed           # seed if empty
    python -m app.db.seed --reset   # wipe Tasklane tables first, then seed

Deterministic (fixed RNG seed), so every run produces the same demo data.
"""

import argparse
import random
import sys
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal, engine
from app.models import Comment, Task, TaskActivity, User
from app.models.enums import ActivityAction, TaskPriority, TaskStatus, UserRole

DEFAULT_PASSWORD = "Password123!"  # noqa: S105 - demo data, documented in the README
RNG = random.Random(20260823)

USERS: list[dict[str, str]] = [
    {
        "name": "Aditi Menon",
        "email": "aditi@tasklane.dev",
        "role": UserRole.ADMIN,
        "job_title": "Head of Operations",
    },
    {
        "name": "Marcus Bell",
        "email": "marcus@tasklane.dev",
        "role": UserRole.MANAGER,
        "job_title": "Delivery Manager",
    },
    {
        "name": "Priya Raghavan",
        "email": "priya@tasklane.dev",
        "role": UserRole.MEMBER,
        "job_title": "Frontend Engineer",
    },
    {
        "name": "Tom Okafor",
        "email": "tom@tasklane.dev",
        "role": UserRole.MEMBER,
        "job_title": "Backend Engineer",
    },
    {
        "name": "Sara Lindqvist",
        "email": "sara@tasklane.dev",
        "role": UserRole.MEMBER,
        "job_title": "Product Designer",
    },
    {
        "name": "Dev Sharma",
        "email": "dev@tasklane.dev",
        "role": UserRole.MEMBER,
        "job_title": "QA Analyst",
    },
]

# (title, description, status, priority, due-date offset in days from today)
TASKS: list[tuple[str, str, TaskStatus, TaskPriority, int | None]] = [
    ("Migrate Shopify storefront to the new theme",
     "Port the current Liquid templates onto the 2.0 theme architecture. Keep the existing "
     "checkout customisations intact and diff the rendered output before cutover.",
     TaskStatus.IN_PROGRESS, TaskPriority.HIGH, 4),
    ("Fix Shopify webhook retry loop",
     "Order-created webhooks are retrying indefinitely when our handler returns 500. Add "
     "idempotency keys and return 200 on duplicate delivery.",
     TaskStatus.BLOCKED, TaskPriority.URGENT, -2),
    ("Quarterly access review",
     "Audit every admin account across the internal tools and revoke access for anyone who "
     "has changed team this quarter.",
     TaskStatus.PENDING, TaskPriority.HIGH, 12),
    ("Redesign the invoicing dashboard",
     "The finance team cannot see overdue invoices at a glance. Rework the layout around "
     "outstanding balance and ageing buckets.",
     TaskStatus.IN_PROGRESS, TaskPriority.MEDIUM, 9),
    ("Write onboarding runbook for new engineers",
     "Cover local setup, deploy process, on-call expectations and who to ask about what.",
     TaskStatus.PENDING, TaskPriority.LOW, 21),
    ("Reduce API p95 latency below 300ms",
     "Profile the slowest endpoints. Early suspicion is the N+1 on task listing and a missing "
     "index on due_date.",
     TaskStatus.IN_PROGRESS, TaskPriority.HIGH, 6),
    ("Renew the SSL certificate for the staging domain",
     "Certificate expires shortly. Move to automated renewal so this stops being a recurring task.",
     TaskStatus.PENDING, TaskPriority.URGENT, -1),
    ("Consolidate duplicate customer records",
     "Roughly 400 accounts appear twice because of case-sensitive email matching. Merge and "
     "add a normalising constraint.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 15),
    ("Ship dark mode across the internal tools",
     "Define the semantic colour tokens once and apply them everywhere rather than per-screen "
     "overrides.",
     TaskStatus.COMPLETED, TaskPriority.LOW, -8),
    ("Set up automated database backups",
     "Nightly snapshot with a 30-day retention window, plus a documented restore drill.",
     TaskStatus.COMPLETED, TaskPriority.URGENT, -14),
    ("Draft Q3 hiring plan",
     "Headcount by team, expected start dates and the interview loop we need to staff.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 25),
    ("Investigate elevated error rate on the payments service",
     "Error rate tripled after last Thursday's deploy. Correlate with the retry change.",
     TaskStatus.BLOCKED, TaskPriority.URGENT, -3),
    ("Add rate limiting to the public API",
     "Token bucket per API key, with clear 429 responses and a Retry-After header.",
     TaskStatus.PENDING, TaskPriority.HIGH, 8),
    ("Clean up unused S3 buckets",
     "Roughly 2TB of orphaned build artefacts. Confirm nothing references them, then lifecycle them out.",
     TaskStatus.PENDING, TaskPriority.LOW, 30),
    ("Update the vendor security questionnaire",
     "Procurement needs the refreshed answers before the contract renewal meeting.",
     TaskStatus.IN_PROGRESS, TaskPriority.MEDIUM, 3),
    ("Localise the checkout flow into German",
     "Copy is translated; wire it up and check the layout survives longer strings.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 18),
    ("Fix mobile navigation overlap on iOS Safari",
     "The sticky header covers the first list row below 380px width.",
     TaskStatus.COMPLETED, TaskPriority.HIGH, -5),
    ("Document the incident response process",
     "Severity levels, who declares an incident, comms templates and the postmortem format.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 20),
    ("Archive the legacy reporting service",
     "Nothing has called it in three months. Confirm with data team, then decommission.",
     TaskStatus.BLOCKED, TaskPriority.LOW, 40),
    ("Add end-to-end tests for the task board",
     "Cover drag between columns, optimistic update and the rollback path when the API fails.",
     TaskStatus.PENDING, TaskPriority.HIGH, 11),
    ("Review and merge the design system PR",
     "Large diff. Focus on the button and input APIs since everything else builds on them.",
     TaskStatus.IN_PROGRESS, TaskPriority.MEDIUM, 2),
    ("Set up staging environment parity",
     "Staging is two Postgres majors behind production, which is hiding migration problems.",
     TaskStatus.PENDING, TaskPriority.HIGH, 14),
    ("Negotiate the CDN contract renewal",
     "Current tier is over-provisioned for actual traffic. Push for the lower commitment.",
     TaskStatus.PENDING, TaskPriority.LOW, 35),
    ("Fix the CSV export encoding for non-ASCII names",
     "Excel mangles UTF-8 without a BOM. Add one and confirm on Windows.",
     TaskStatus.COMPLETED, TaskPriority.MEDIUM, -10),
    ("Build the weekly team digest email",
     "Completed work, overdue items and what is due next week, sent Monday morning.",
     TaskStatus.PENDING, TaskPriority.LOW, 28),
    ("Audit third-party npm dependencies",
     "Twelve packages have known advisories. Triage by actual exploitability, not just severity.",
     TaskStatus.IN_PROGRESS, TaskPriority.HIGH, 5),
    ("Migrate CI from Jenkins to GitHub Actions",
     "Start with the test workflow; leave deploy on Jenkins until the runners are proven.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 45),
    ("Fix timezone handling in due-date reminders",
     "Reminders fire at UTC midnight rather than the user's local midnight.",
     TaskStatus.BLOCKED, TaskPriority.HIGH, -4),
    ("Refresh the customer-facing status page",
     "Wire it to real health checks instead of the manual toggle we update by hand.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 22),
    ("Run the disaster recovery drill",
     "Full restore from backup into an isolated environment, timed, with findings written up.",
     TaskStatus.PENDING, TaskPriority.URGENT, 7),
    ("Optimise the dashboard aggregate queries",
     "Six separate counts per page load. Collapse into grouped queries with the right indexes.",
     TaskStatus.COMPLETED, TaskPriority.MEDIUM, -6),
    ("Standardise error responses across services",
     "Three services return three different error shapes. Agree one and adopt it.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 17),
    ("Onboard the new support tooling vendor",
     "Account setup, SSO integration and a pilot with two agents before wider rollout.",
     TaskStatus.IN_PROGRESS, TaskPriority.LOW, 13),
    ("Fix flaky integration test on the comments endpoint",
     "Fails roughly one run in five, almost certainly a timestamp ordering assumption.",
     TaskStatus.PENDING, TaskPriority.MEDIUM, 10),
    ("Plan the Q4 roadmap workshop",
     "Book the day, prepare the input data and send pre-reads a week ahead.",
     TaskStatus.PENDING, TaskPriority.LOW, 33),
]

COMMENTS: list[str] = [
    "Picked this up — will have a first pass ready by tomorrow.",
    "Blocked on access to the staging credentials. Raised a request with IT.",
    "Nice catch. I've reproduced it locally, the fix is smaller than it looked.",
    "Can we split this? The second half is really a separate piece of work.",
    "Confirmed working in staging. Moving to review.",
    "Bumping the priority — this is now on the critical path for the release.",
    "Left detailed notes in the PR. Main concern is the migration ordering.",
    "Spoke to the vendor; they'll come back to us by end of week.",
    "This is done, but I want a second pair of eyes before it ships.",
    "Rolled back for now. The error rate spiked immediately after deploy.",
    "Added tests covering the edge case we hit last time.",
    "Handing this over — I'm out next week, notes are in the description.",
]


def _wipe(db: Session) -> None:
    """Delete Tasklane rows in FK-safe order. Leaves alembic_version alone."""
    for model in (TaskActivity, Comment, Task, User):
        db.execute(delete(model))
    db.commit()


def _create_users(db: Session) -> list[User]:
    users = [
        User(
            name=spec["name"],
            email=spec["email"],
            role=spec["role"],
            job_title=spec["job_title"],
            hashed_password=hash_password(DEFAULT_PASSWORD),
            is_active=True,
        )
        for spec in USERS
    ]
    db.add_all(users)
    db.commit()
    for user in users:
        db.refresh(user)
    return users


def _create_tasks(db: Session, users: list[User]) -> list[Task]:
    now = datetime.now(UTC)
    # Everyone can be assigned work, admins included, so the "Assigned to me"
    # dashboard card has data whichever seeded account you log in as.
    assignees = list(users)
    creators = [u for u in users if u.role in (UserRole.ADMIN, UserRole.MANAGER)]

    tasks: list[Task] = []
    for index, (title, description, status, priority, due_offset) in enumerate(TASKS):
        # Leave a couple of tasks unassigned so the "Unassigned" filter has data.
        assignee = None if index % 11 == 0 else RNG.choice(assignees)
        created_at = now - timedelta(days=RNG.randint(1, 60), hours=RNG.randint(0, 23))
        due_date = (
            now.replace(hour=17, minute=0, second=0, microsecond=0)
            + timedelta(days=due_offset)
            if due_offset is not None
            else None
        )
        task = Task(
            title=title,
            description=description,
            status=status,
            priority=priority,
            assigned_to=assignee.id if assignee else None,
            created_by=RNG.choice(creators).id,
            due_date=due_date,
            completed_at=(
                created_at + timedelta(days=RNG.randint(1, 5))
                if status is TaskStatus.COMPLETED
                else None
            ),
            created_at=created_at,
            updated_at=created_at + timedelta(hours=RNG.randint(1, 72)),
        )
        tasks.append(task)

    db.add_all(tasks)
    db.commit()
    for task in tasks:
        db.refresh(task)
    return tasks


def _create_comments_and_activity(
    db: Session, tasks: list[Task], users: list[User]
) -> tuple[int, int]:
    comments: list[Comment] = []
    activities: list[TaskActivity] = []

    for task in tasks:
        # Every task starts with a "created" activity.
        activities.append(
            TaskActivity(
                task_id=task.id,
                user_id=task.created_by,
                action=ActivityAction.CREATED,
                new_value=task.title,
                created_at=task.created_at,
            )
        )
        if task.assigned_to:
            activities.append(
                TaskActivity(
                    task_id=task.id,
                    user_id=task.created_by,
                    action=ActivityAction.ASSIGNED,
                    field="assigned_to",
                    new_value=str(task.assigned_to),
                    created_at=task.created_at + timedelta(minutes=5),
                )
            )
        # Anything past pending moved status at least once.
        if task.status is not TaskStatus.PENDING:
            activities.append(
                TaskActivity(
                    task_id=task.id,
                    user_id=task.assigned_to or task.created_by,
                    action=ActivityAction.STATUS_CHANGED,
                    field="status",
                    old_value=TaskStatus.PENDING.value,
                    new_value=task.status.value,
                    created_at=task.created_at + timedelta(days=1),
                )
            )

        for offset in range(RNG.randint(0, 3)):
            author = RNG.choice(users)
            posted_at = task.created_at + timedelta(days=offset + 1, hours=RNG.randint(0, 8))
            body = RNG.choice(COMMENTS)
            comments.append(
                Comment(
                    task_id=task.id,
                    user_id=author.id,
                    comment=body,
                    created_at=posted_at,
                    updated_at=posted_at,
                )
            )
            activities.append(
                TaskActivity(
                    task_id=task.id,
                    user_id=author.id,
                    action=ActivityAction.COMMENTED,
                    new_value=body[:140],
                    created_at=posted_at,
                )
            )

    db.add_all(comments)
    db.add_all(activities)
    db.commit()
    return len(comments), len(activities)


def seed(reset: bool = False) -> None:
    with SessionLocal() as db:
        if reset:
            print("Wiping existing Tasklane data…")
            _wipe(db)
        elif db.query(User).count() > 0:
            print("Database already contains users; nothing to do. Use --reset to reseed.")
            return

        users = _create_users(db)
        tasks = _create_tasks(db, users)
        comment_count, activity_count = _create_comments_and_activity(db, tasks, users)

    print(f"Seeded {len(users)} users, {len(tasks)} tasks, "
          f"{comment_count} comments, {activity_count} activity entries.")
    print(f"\nLog in with any of these (password: {DEFAULT_PASSWORD}):")
    for spec in USERS:
        print(f"  {spec['email']:<26} {spec['role']}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed the Tasklane database")
    parser.add_argument(
        "--reset", action="store_true", help="Delete existing data before seeding"
    )
    args = parser.parse_args()

    print(f"Target database: {engine.url.render_as_string(hide_password=True)}")
    seed(reset=args.reset)
    return 0


if __name__ == "__main__":
    sys.exit(main())

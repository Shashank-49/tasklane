"""Print a one-line summary of what is currently in the database.

Used by the launcher scripts so they report real row counts after seeding
rather than asserting numbers that might not be true.
"""

from sqlalchemy import func, select

from app.db.session import SessionLocal
from app.models import Comment, Task, TaskActivity, User


def main() -> int:
    with SessionLocal() as db:
        counts = {
            "people": db.execute(select(func.count()).select_from(User)).scalar_one(),
            "tasks": db.execute(select(func.count()).select_from(Task)).scalar_one(),
            "comments": db.execute(select(func.count()).select_from(Comment)).scalar_one(),
            "activity": db.execute(select(func.count()).select_from(TaskActivity)).scalar_one(),
        }
    print(
        "{people} people, {tasks} tasks, {comments} comments, "
        "{activity} activity entries".format(**counts)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

# this is the demo video link 
https://drive.google.com/file/d/16XABEn4LxbyKnERNLx5hPVZiW3BJbmo6/view?usp=drivesdk






# Tasklane — Internal Task & Management Dashboard

An internal tool for a team to create, assign, track and discuss work from a central
dashboard. React + Vite frontend, FastAPI + PostgreSQL backend, clean separation between
the two.

```
task-man/
├── fire.sh             one-command launcher — start here
├── backend/            FastAPI · SQLAlchemy 2.0 · Alembic · PostgreSQL
├── frontend/           React 19 · Vite · TanStack Router/Query · Tailwind v4
├── docker-compose.yml  local Postgres (+ optional API container)
└── README.md
```

---

## Contents

- [What it does](#what-it-does)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Running the backend](#running-the-backend)
- [Running the frontend](#running-the-frontend)
- [Tests](#tests)
- [API documentation](#api-documentation)
- [Project structure](#project-structure)
- [Reusable code](#reusable-code)
- [External API integration](#external-api-integration)
- [Assumptions and scope](#assumptions-and-scope)

---

## What it does

**Dashboard** — total, pending, in-progress, completed and overdue task counts, the
signed-in user's own workload, a priority breakdown, recently created tasks and a live
activity feed. Every stat card links through to the matching pre-filtered task list.

**Task management** — create, edit, delete, assign, prioritise, set due dates, change
status, and add comments/notes. Every field change is recorded in an append-only audit
log shown on the task's Activity tab.

**Task list** — name, assignee, priority, status, due date, created and last-updated
dates, with search, status/priority/assignee filters, an overdue toggle, sortable columns
and pagination. **All of it runs in the database** — the frontend never filters a loaded
array. Filter state lives in the URL, so a filtered view is shareable and the back button
behaves.

**Board** — a Kanban view with drag-and-drop between status columns, updating
optimistically so the card lands instantly.

**Team** — team member list with search and role filter, plus importing people from an
external staff directory (see [External API integration](#external-api-integration)).

**Included bonus features** — JWT authentication, role-based access control
(admin/manager/member), task activity history and audit log, dark mode, Kanban
drag-and-drop, Docker setup, automated tests, and OpenAPI documentation.

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite 8 | Required stack |
| Routing | TanStack Router (file-based) | Typed URL search params make backend-driven filtering natural |
| Server state | TanStack Query | Caching, optimistic updates, request de-duplication |
| Styling | Tailwind CSS v4 + CVA | Semantic design tokens; dark mode is a single token swap |
| Backend | FastAPI + Pydantic v2 | Request validation and OpenAPI docs come for free |
| ORM | SQLAlchemy 2.0 (typed) | Mature, explicit, `Mapped[]` typing |
| Migrations | Alembic | Versioned schema |
| Database | PostgreSQL 16 | Neon / Supabase / Docker all work unchanged |
| Auth | JWT (python-jose) + bcrypt | Stateless, standard |
| HTTP client | httpx + tenacity | Async, timeouts, retry with backoff |
| Tests | pytest + respx | Real Postgres; upstream API mocked |

---

## Quick start

### The easy way

```bash
./fire.sh
```

That is the whole thing. The script checks for Docker, Python and Node (installing
anything missing via Homebrew on macOS), starts Docker if it isn't running, picks free
ports, writes both `.env` files, starts PostgreSQL, installs dependencies, applies
migrations, seeds the demo data, launches both servers and opens your browser.

It is safe to re-run — every step checks before it acts, so a second run takes seconds.

| Command | What it does |
|---|---|
| `./fire.sh` | Start everything |
| `./fire.sh stop` | Stop the servers and the database |
| `./fire.sh restart` | Stop, then start again |
| `./fire.sh reset` | Wipe the database and re-seed the demo data |
| `./fire.sh status` | Show what is running |
| `./fire.sh logs` | Follow the server logs |

Press **Ctrl+C** to stop everything. Logs live in `.tasklane/logs/`.

### The manual way

Three terminals, roughly two minutes.

```bash
# 1. Database
docker compose up -d db

# 2. Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # defaults already point at the Docker database
alembic upgrade head
python -m app.db.seed
uvicorn app.main:app --reload

# 3. Frontend
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:3000> and sign in as `aditi@tasklane.dev` / `Password123!`.
API docs are at <http://localhost:8000/docs>.

> The bundled Postgres publishes on host port **5433** (not 5432) to avoid clashing with
> an existing local Postgres. Override with `DB_PORT` if you prefer another port.
> `fire.sh` handles this automatically, and moves to the next free port if 5433, 8000 or
> 3000 are taken.

---

## Environment variables

### `backend/.env`

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://tasklane:tasklane@localhost:5433/tasklane` | Postgres connection string. Bare `postgres://` and `postgresql://` URLs are normalised to the psycopg driver automatically. |
| `JWT_SECRET` | `change-me-in-production` | **Change this.** `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | Access token lifetime (24h). |
| `BCRYPT_ROUNDS` | `12` | Password hashing cost. The test suite drops this to 4. |
| `DEBUG` | `false` | Verbose logging. |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed origins. |
| `DB_ECHO` | `false` | Log every SQL statement. |
| `EXTERNAL_API_BASE_URL` | `https://randomuser.me` | External directory provider. |
| `EXTERNAL_API_KEY` | *(unset)* | Sent as `X-API-Key` when set. randomuser.me needs none; the code path exists so swapping in a provider that does require a key is a config change only. |
| `EXTERNAL_API_TIMEOUT` | `10.0` | Read timeout, seconds. |
| `EXTERNAL_API_MAX_RETRIES` | `3` | Retry attempts on 5xx/timeout. |
| `EXTERNAL_API_CACHE_TTL` | `60` | Response cache, seconds. |
| `EXTERNAL_API_RATE_LIMIT` | `20` | Max outbound calls per minute. |

### `frontend/.env`

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000/api/v1` | Backend base URL. |

---

## Database setup

### Option A — Docker (default)

```bash
docker compose up -d db     # postgres:16-alpine on host port 5433
```

### Option B — Neon or Supabase

Create a project, copy the connection string into `backend/.env`:

```bash
# Neon
DATABASE_URL=postgresql://user:pass@ep-xxx.region.aws.neon.tech/tasklane?sslmode=require
# Supabase
DATABASE_URL=postgresql://postgres:pass@db.xxx.supabase.co:5432/postgres
```

Nothing in the code is provider-specific. `pool_pre_ping` and a 5-minute
`pool_recycle` are configured so serverless Postgres closing idle connections is handled.
On a free tier the first request after idle may take a few seconds while the compute
resumes.

### Migrations and seed data

```bash
cd backend
alembic upgrade head          # create the schema
python -m app.db.seed         # 6 users, 35 tasks, comments, activity history
python -m app.db.seed --reset # wipe and reseed
```

The seed is deterministic and deliberately includes overdue, unassigned and
recently-completed tasks so every dashboard number is non-zero.

**Demo accounts** — all use password `Password123!`:

| Email | Role |
|---|---|
| `aditi@tasklane.dev` | admin |
| `marcus@tasklane.dev` | manager |
| `priya@tasklane.dev` | member |
| `tom@tasklane.dev`, `sara@tasklane.dev`, `dev@tasklane.dev` | member |

### Schema

```
users                          tasks                        comments
─────                          ─────                        ────────
id            PK               id             PK            id          PK
name                           title                        task_id     FK → tasks   CASCADE
email         UNIQUE           description                  user_id     FK → users   SET NULL
role          enum             status         enum          comment
hashed_password                priority       enum          created_at
avatar_url                     assigned_to    FK → users    updated_at
job_title                                     SET NULL
is_active                      created_by     FK → users    task_activities
created_at                                    SET NULL      ───────────────
updated_at                     due_date                     id          PK
                               completed_at                 task_id     FK → tasks   CASCADE
                               created_at                   user_id     FK → users   SET NULL
                               updated_at                   action      enum
                                                            field
                                                            old_value
                                                            new_value
                                                            created_at
```

**Relationships.** A user has many assigned tasks and many created tasks (two separate
foreign keys). A task has many comments and many activity entries, both cascading on
delete. Deleting a user nulls their task references rather than removing the work — the
tasks survive and simply become unassigned.

**Indexes.** `status`, `priority`, `assigned_to`, `due_date`, `title` and `created_at`
individually, plus composites on `(status, due_date)` and `(assigned_to, status)` for the
common filter combinations.

---

## Running the backend

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

- API — <http://localhost:8000/api/v1>
- Swagger UI — <http://localhost:8000/docs>
- ReDoc — <http://localhost:8000/redoc>
- Health — <http://localhost:8000/health>

## Running the frontend

```bash
cd frontend
npm run dev          # http://localhost:3000
npm run build        # production build
npm run lint         # eslint
npx tsc --noEmit     # typecheck
```

## Docker (everything)

```bash
docker compose --profile full up --build
```

---

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

74 tests covering authentication and RBAC, task CRUD, every filter/search/sort/pagination
branch, dashboard aggregates against a known fixture set, comments, the activity audit
trail, and the external integration's success **and** failure paths (timeout, 429, 5xx,
malformed payload, retry-then-recover).

Tests run against a real Postgres database (`tasklane_test`, created automatically) so
they exercise the same dialect behaviour as production — enum handling, `ILIKE`,
`NULLS LAST`. Override with `TEST_DATABASE_URL`.

---

## API documentation

Base URL `http://localhost:8000/api/v1`. Interactive docs at `/docs`.

All endpoints except `/auth/login` require `Authorization: Bearer <token>`.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/login` | Email + password → JWT |
| `POST` | `/auth/token` | OAuth2 password flow (powers **Authorize** in Swagger) |
| `GET` | `/auth/me` | The authenticated user |
| `POST` | `/auth/register` | Create a user — admin only |

### Tasks

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/tasks` | List with filters, search, sorting, pagination |
| `POST` | `/tasks` | Create — `201` + `Location` header |
| `GET` | `/tasks/{id}` | Single task |
| `PUT` | `/tasks/{id}` | Update (partial; send only changed fields) |
| `PATCH` | `/tasks/{id}/status` | Change status only — used by the board |
| `DELETE` | `/tasks/{id}` | Delete — `204` |
| `GET` | `/tasks/{id}/comments` | Paginated comments |
| `POST` | `/tasks/{id}/comments` | Add a comment — `201` |
| `GET` | `/tasks/{id}/activity` | Audit history |
| `DELETE` | `/comments/{id}` | Delete a comment — author or admin |

**`GET /tasks` query parameters**

| Parameter | Type | Notes |
|---|---|---|
| `search` | string | Case-insensitive match on title **or** description |
| `status` | enum, repeatable | `pending` `in_progress` `completed` `blocked` |
| `priority` | enum, repeatable | `low` `medium` `high` `urgent` |
| `assignee` | string | A user id, or `me`, or `unassigned` |
| `created_by` | int | Filter by creator |
| `due_before` / `due_after` | datetime | ISO 8601 |
| `overdue` | bool | Past due **and** not completed |
| `sort_by` | enum | `created_at` `updated_at` `due_date` `priority` `title` `status` |
| `sort_order` | enum | `asc` `desc` |
| `page` | int ≥ 1 | Default `1` |
| `limit` | int 1–100 | Default `20` |

```
GET /api/v1/tasks?status=in_progress
GET /api/v1/tasks?priority=high&priority=urgent
GET /api/v1/tasks?assignee=12
GET /api/v1/tasks?search=shopify
GET /api/v1/tasks?overdue=true&sort_by=due_date&sort_order=asc
GET /api/v1/tasks?page=1&limit=20
```

`priority` sorting is ranked urgent → low (not alphabetical), and undated tasks always
sort last. Ordering is tie-broken by id so pagination is stable.

### Users, dashboard, external

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/users` | Paginated, `?search=&role=&is_active=` |
| `POST` | `/users` | Create — manager or admin |
| `GET` | `/users/{id}` | Single user |
| `PUT` | `/users/{id}` | Update — self, or manager/admin for others |
| `DELETE` | `/users/{id}` | Delete — admin only, not yourself |
| `GET` | `/dashboard` | Every statistic in one call |
| `GET` | `/external/users` | Fetch candidates from the external directory |
| `POST` | `/external/users/import` | Import one as a real user |

### Response shapes

Paginated:

```json
{
  "items": [ ... ],
  "meta": {
    "page": 1, "limit": 20, "total": 137,
    "total_pages": 7, "has_next": true, "has_prev": false
  }
}
```

Errors — every non-2xx response, consistently:

```json
{
  "detail": "The request body or query parameters are invalid",
  "code": "validation_error",
  "errors": [{ "field": "limit", "message": "Input should be less than or equal to 100" }],
  "request_id": "66b0f2074c59"
}
```

### Status codes

| Code | When |
|---|---|
| `200` / `201` / `204` | Success / created / deleted |
| `400` | Semantically invalid (e.g. assigning to a non-existent user) |
| `401` | Missing, malformed or expired token |
| `403` | Authenticated but not permitted by role |
| `404` | Resource does not exist |
| `409` | Conflict (duplicate email) |
| `422` | Request failed schema validation — see `errors[]` |
| `502` | The external API failed or timed out |
| `503` | Database unavailable |

### Roles

| | admin | manager | member |
|---|:---:|:---:|:---:|
| View tasks, comment | ✅ | ✅ | ✅ |
| Create tasks | ✅ | ✅ | ✅ |
| Edit any task | ✅ | ✅ | own / assigned |
| Delete any task | ✅ | ✅ | own only |
| Create / edit users | ✅ | ✅ | own profile |
| Import from directory | ✅ | ✅ | ❌ |
| Change roles, delete users | ✅ | ❌ | ❌ |

Every rule is enforced server-side. The frontend hides controls to match, but the API is
the authority.

---

## Project structure

```
backend/
├── app/
│   ├── main.py                 app factory, CORS, exception handlers
│   ├── core/                   config · security · deps (RBAC) · exceptions
│   │                           · pagination · logging
│   ├── db/                     base · session · seed
│   ├── models/                 user · task · comment · activity · enums
│   ├── schemas/                Pydantic request/response contracts
│   ├── repositories/           ALL SQLAlchemy queries live here
│   ├── services/               business rules, audit logging
│   ├── integrations/           http_client (retry/cache/rate-limit) · randomuser
│   └── api/v1/routes/          auth · users · tasks · comments · dashboard · external
├── alembic/                    migrations
└── tests/                      74 tests

frontend/src/
├── components/
│   ├── ui/                     the reusable kit (see below)
│   ├── layout/                 AppShell · Sidebar · Topbar · PageHeader · ThemeToggle
│   ├── dashboard/              StatCard · PriorityBreakdown · ActivityFeed
│   ├── tasks/                  TaskCard · TaskForm · TaskFilterBar · CommentList
│   │                           · ActivityTimeline · KanbanBoard
│   └── team/                   UserForm · ImportUsersModal
├── services/                   apiClient + one module per resource
├── hooks/                      useAuth · useTasks · useUsers · useDashboard
│                               · useDebounce · useTheme · useConfirm
├── lib/                        cn · constants · format · activity · queryKeys
├── types/                      api.ts — mirrors the backend schemas
└── routes/                     login · _app (guard) · index · tasks · tasks/$taskId
                                · board · team
```

**Backend layering, enforced throughout:** routes handle HTTP only (validation, status
codes, dependency injection) → services hold business rules and write the audit log →
repositories own every database query. No SQLAlchemy query appears in a route file.

---

## Reusable code

This was a primary goal, not an afterthought.

### Frontend

`src/components/ui/` — every piece is variant-driven (CVA), forwards refs, spreads props,
and merges classes through `cn()` so callers can always override styling:

`Button` · `IconButton` · `Input` · `Textarea` · `Select` · `Modal` · `ConfirmDialog` ·
`Table` · `Pagination` · `Badge` · `StatusBadge` · `PriorityBadge` · `Avatar` ·
`AvatarGroup` · `Card` · `Tabs` · `Dropdown` · `Spinner` · `Skeleton` · `EmptyState` ·
`ErrorState` · `Toast`

Some specifics worth pointing at:

- **`Table`** is column-config driven, so the task list and the team list share one
  implementation and both get sorting, loading skeletons, empty states and responsive
  column hiding for free.
- **`lib/constants.ts`** is the single source of truth for how every status and priority
  looks and reads. The table, cards, badges, board columns, filters and detail page all
  read from it — adding a status is a one-line change.
- **`services/apiClient.ts`** is the only code in the app that calls `fetch`. It handles
  the base URL, JSON, bearer tokens, a 15-second timeout, typed `ApiError`s carrying
  per-field validation messages, and a 401 hook that clears the session.
- **Design tokens** (`--color-surface`, `--color-content`, …) are defined once in
  `styles.css`. Components never reference a raw colour, which is what makes dark mode a
  single block of token overrides.

### Backend

- **`repositories/base.py`** — a generic `BaseRepository[Model]` with
  `get / get_or_404 / list / paginate / create / update / delete / count`. Concrete
  repositories add only their specialised queries.
- **`core/pagination.py`** — `PageParams` dependency and a generic `Page[T]` envelope
  used by every list endpoint.
- **`core/deps.py`** — `get_db`, `get_current_user`, and a `require_roles(*roles)` factory
  for declarative RBAC on any route.
- **`core/exceptions.py`** — one error hierarchy, one handler, one response shape.
- **`services/activity_service.py`** — a before/after diff helper that writes the audit
  log, so every mutation path gets history without repeating itself.
- **`integrations/http_client.py`** — shared pooled client, TTL cache, token-bucket rate
  limiter and retry decorator, reusable by any future third-party integration.

---

## External API integration

`GET /api/v1/external/users` proxies the [randomuser.me](https://randomuser.me) staff
directory. In the UI it powers **Team → Import**: fetch candidate profiles, preview them,
and one click creates a real, immediately-assignable Tasklane user.

It is a working feature rather than a demo panel, and it exercises the concerns the brief
asks about:

- **API requests** — a single pooled `httpx.AsyncClient` for the process, closed on app
  shutdown.
- **Authentication / API keys** — `EXTERNAL_API_KEY` is sent as an `X-API-Key` header when
  configured, and never logged. randomuser.me needs no key, so the path is optional but
  wired up: pointing at a provider that does require one is a config change only.
- **Timeouts** — 10s read, 5s connect, explicitly configured.
- **Retries** — 3 attempts on 5xx and network/timeout errors, exponential backoff with
  jitter (tenacity).
- **Rate limits** — a local token bucket caps our own outbound rate, and a `429` response
  is handled by honouring `Retry-After` when it is short, or failing cleanly when it is not.
- **Caching** — a 60-second TTL cache, so repeated UI loads don't re-hit upstream.
  `?refresh=true` bypasses it.
- **Response processing** — the deeply nested upstream payload is normalised into a flat,
  validated `ExternalUserOut`; unusable records are skipped rather than failing the batch.
- **Error handling** — every failure maps to `502` with an actionable message and a
  request id. An upstream outage never surfaces as a `500` or a stack trace.

The failure paths are covered by tests using a mocked transport.

---

## Assumptions and scope

- **Single tenant.** No organisations or workspaces; every user sees all tasks. Role
  determines what they can *change*, not what they can see.
- **"Overdue"** means `due_date < now()` **and** `status != completed`. A completed task
  that missed its deadline is not overdue.
- **Due dates** are stored with time; the date picker sets 17:00 local as a sensible
  end-of-working-day default.
- **Auth** is a single access token with a 24-hour expiry, kept in `localStorage`. No
  refresh-token rotation, no password reset, no email delivery — out of scope, and called
  out rather than half-built. For a public deployment the token belongs in an HttpOnly
  cookie.
- **Deleting a user** does not delete their work. Task references are nulled, so tasks
  survive as unassigned.
- **Comments are not editable**, only added and deleted — matching how notes on an
  internal ticket usually behave.
- **The audit log is append-only** and records the six meaningful task fields; it does not
  track user or comment changes.
- **The external API cache and rate limiter are in-process.** Correct for a single
  instance; they would move to Redis before running multiple workers.
- **The board loads up to 100 tasks** in one request rather than paginating columns, which
  is the right trade-off at this scale and is stated in the UI when exceeded.
- **Status changes are silent on success** — the optimistic update is the feedback, since
  a toast on every Kanban drag would be noise. Failures do toast, and roll back.

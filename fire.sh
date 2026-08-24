#!/usr/bin/env bash
#
# Tasklane — one-command launcher.
#
#   ./fire.sh            start everything (installs anything missing)
#   ./fire.sh stop       stop the servers and the database
#   ./fire.sh restart    stop, then start
#   ./fire.sh reset      wipe the database and re-seed the demo data
#   ./fire.sh status     show what is running
#   ./fire.sh logs       follow the server logs
#
# Safe to run repeatedly: every step checks before it acts.

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT/.tasklane"
LOG_DIR="$RUN_DIR/logs"
mkdir -p "$LOG_DIR"

# Preferred ports. If one is taken, the next free port is used instead.
DB_PORT_PREF=5433
API_PORT_PREF=8000
WEB_PORT_PREF=3000

# ─────────────────────────────────────────────────────────── output helpers ──
if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GREEN=$'\033[32m'
  YELLOW=$'\033[33m'; BLUE=$'\033[34m'; RESET=$'\033[0m'
else
  BOLD=""; DIM=""; RED=""; GREEN=""; YELLOW=""; BLUE=""; RESET=""
fi

STEP_NO=0
step() { STEP_NO=$((STEP_NO + 1)); printf '\n%s[%d/%d]%s %s%s%s\n' "$BLUE" "$STEP_NO" "$TOTAL_STEPS" "$RESET" "$BOLD" "$1" "$RESET"; }
ok()   { printf '      %s✓%s %s\n' "$GREEN" "$RESET" "$1"; }
info() { printf '      %s·%s %s\n' "$DIM" "$RESET" "$1"; }
warn() { printf '      %s!%s %s\n' "$YELLOW" "$RESET" "$1"; }
die()  { printf '\n%s✗ %s%s\n\n' "$RED" "$1" "$RESET" >&2; exit 1; }

banner() {
  printf '\n%s' "$BOLD"
  cat <<'ART'
  ╭──────────────────────────────────────────╮
  │   Tasklane · Internal Task Dashboard     │
  ╰──────────────────────────────────────────╯
ART
  printf '%s' "$RESET"
}

have() { command -v "$1" >/dev/null 2>&1; }

# Is something listening on this TCP port?
port_busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# First free port at or after $1.
free_port() {
  local port=$1
  while port_busy "$port"; do port=$((port + 1)); done
  printf '%s' "$port"
}

# Start a long-running server in its own process group and record its PID, so
# stopping it later also stops its children (npm -> vite, uvicorn -> workers).
# macOS has no `setsid`, but bash's job-control mode gives each background job
# its own process group, which achieves the same thing.
spawn() { # spawn <name> <logfile> <command...>
  local name=$1 log=$2; shift 2
  if have setsid; then
    setsid "$@" >>"$log" 2>&1 &
  else
    set -m
    "$@" >>"$log" 2>&1 &
    set +m
  fi
  printf '%s' "$!" > "$RUN_DIR/$name.pid"
}

# Safety net: a misbehaving dev server can write logs without bound (the
# devtools console-piping loop once produced 1.5GB). Truncate anything that
# grows past the cap so a long-running session can never fill the disk.
LOG_MAX_BYTES=$((50 * 1024 * 1024))
start_log_watchdog() {
  (
    while :; do
      sleep 30
      for f in "$LOG_DIR"/api.log "$LOG_DIR"/web.log; do
        [[ -f "$f" ]] || continue
        local_size=$(wc -c < "$f" 2>/dev/null || echo 0)
        if (( local_size > LOG_MAX_BYTES )); then
          printf '[fire.sh] log exceeded %s bytes and was truncated\n' "$LOG_MAX_BYTES" > "$f"
        fi
      done
    done
  ) >/dev/null 2>&1 &
  printf '%s' "$!" > "$RUN_DIR/watchdog.pid"
}

# Poll a command until it succeeds. wait_for <seconds> <label> <command...>
wait_for() {
  local timeout=$1 label=$2; shift 2
  local waited=0
  while (( waited < timeout )); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 1; waited=$((waited + 1))
    if (( waited % 5 == 0 )); then info "still waiting for $label… (${waited}s)"; fi
  done
  return 1
}

# ────────────────────────────────────────────────────────────── prerequisites ──
OS="$(uname -s)"

install_homebrew() {
  have brew && return 0
  [[ "$OS" != "Darwin" ]] && return 1
  warn "Homebrew is not installed — it is needed to install the other tools."
  printf '      Install it now? This runs the official installer. [Y/n] '
  read -r reply </dev/tty || reply="y"
  [[ "$reply" =~ ^[Nn] ]] && return 1
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  # Make brew usable in this shell straight away.
  for prefix in /opt/homebrew /usr/local; do
    [[ -x "$prefix/bin/brew" ]] && eval "$("$prefix/bin/brew" shellenv)"
  done
  have brew
}

# ensure_tool <command> <brew-formula|--cask name> <human name> <manual url>
ensure_tool() {
  local cmd=$1 brew_args=$2 name=$3 url=$4
  if have "$cmd"; then ok "$name is installed"; return 0; fi

  warn "$name is not installed."
  if [[ "$OS" == "Darwin" ]] && install_homebrew; then
    info "installing $name with Homebrew (this can take a few minutes)…"
    # shellcheck disable=SC2086
    brew install $brew_args >>"$LOG_DIR/install.log" 2>&1 \
      || die "Could not install $name automatically. Install it manually: $url"
    ok "$name installed"
  else
    die "Please install $name first: $url"
  fi
}

ensure_docker_running() {
  if docker info >/dev/null 2>&1; then ok "Docker is running"; return 0; fi

  if [[ "$OS" == "Darwin" ]]; then
    info "starting Docker Desktop…"
    open -a Docker 2>/dev/null || die "Could not start Docker Desktop. Please open it manually, then run this script again."
    wait_for 120 "Docker to start" docker info \
      || die "Docker did not start within two minutes. Open Docker Desktop manually, then run this script again."
    ok "Docker is running"
  else
    die "Docker is installed but not running. Start it with: sudo systemctl start docker"
  fi
}

compose() {
  if docker compose version >/dev/null 2>&1; then docker compose "$@"
  else docker-compose "$@"; fi
}

# ───────────────────────────────────────────────────────────────── lifecycle ──
read_port() { [[ -f "$RUN_DIR/$1.port" ]] && cat "$RUN_DIR/$1.port" || printf '%s' "$2"; }

stop_all() {
  banner
  printf '\n%sStopping Tasklane…%s\n\n' "$BOLD" "$RESET"

  for svc in api web watchdog; do
    local pid_file="$RUN_DIR/$svc.pid"
    if [[ -f "$pid_file" ]] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
      local pid; pid=$(cat "$pid_file")
      # Kill the whole process group so child node/python processes go too,
      # then fall back to the process itself and its direct children.
      kill -TERM -"$pid" 2>/dev/null || true
      pkill -TERM -P "$pid" 2>/dev/null || true
      kill -TERM "$pid"    2>/dev/null || true
      sleep 1
      kill -KILL -"$pid" 2>/dev/null || true
      kill -KILL "$pid"  2>/dev/null || true
      printf '      %s✓%s stopped %s\n' "$GREEN" "$RESET" "$svc"
    fi
    rm -f "$pid_file"
  done

  # Catch anything started outside this script.
  pkill -f "uvicorn app.main:app" 2>/dev/null || true
  pkill -f "vite dev --port"     2>/dev/null || true

  if have docker && docker info >/dev/null 2>&1; then
    (cd "$ROOT" && compose down >/dev/null 2>&1) || true
    printf '      %s✓%s stopped the database\n' "$GREEN" "$RESET"
  fi
  printf '\n%sAll stopped.%s\n\n' "$GREEN" "$RESET"
}

show_status() {
  banner
  printf '\n%sStatus%s\n\n' "$BOLD" "$RESET"
  local api_port web_port
  api_port=$(read_port api "$API_PORT_PREF"); web_port=$(read_port web "$WEB_PORT_PREF")

  check() {
    if curl -fsS -m 3 "$2" >/dev/null 2>&1; then
      printf '      %s●%s %-10s %s\n' "$GREEN" "$RESET" "$1" "$3"
    else
      printf '      %s○%s %-10s %snot running%s\n' "$RED" "$RESET" "$1" "$DIM" "$RESET"
    fi
  }
  check "App"      "http://localhost:$web_port"             "http://localhost:$web_port"
  check "API"      "http://localhost:$api_port/health"      "http://localhost:$api_port/docs"

  if have docker && docker info >/dev/null 2>&1 && [[ -n "$(docker ps -q -f name=tasklane-db)" ]]; then
    printf '      %s●%s %-10s %s\n' "$GREEN" "$RESET" "Database" "port $(read_port db "$DB_PORT_PREF")"
  else
    printf '      %s○%s %-10s %snot running%s\n' "$RED" "$RESET" "Database" "$DIM" "$RESET"
  fi
  printf '\n'
}

# ───────────────────────────────────────────────────────────────────── start ──
start_all() {
  local do_reset=${1:-no}
  TOTAL_STEPS=8
  banner
  printf '\n%sSetting everything up. First run takes a few minutes; after that it is quick.%s\n' "$DIM" "$RESET"

  # 1 ─ prerequisites
  step "Checking the tools we need"
  ensure_tool docker "--cask docker"  "Docker"  "https://www.docker.com/products/docker-desktop/"
  ensure_tool python3 "python@3.13"   "Python"  "https://www.python.org/downloads/"
  ensure_tool node   "node"           "Node.js" "https://nodejs.org/"
  ensure_docker_running

  # 2 ─ ports
  step "Choosing ports"
  local db_port api_port web_port
  db_port=$(free_port "$DB_PORT_PREF")
  # Reuse our own already-running services rather than starting a second copy.
  if port_busy "$API_PORT_PREF" && ! curl -fsS -m 2 "http://localhost:$API_PORT_PREF/health" >/dev/null 2>&1; then
    api_port=$(free_port $((API_PORT_PREF + 1)))
  else
    api_port=$API_PORT_PREF
  fi
  web_port=$(free_port "$WEB_PORT_PREF")

  # If the database container already exists, keep the port it is published on.
  local existing_db_port
  existing_db_port=$(docker port tasklane-db 5432 2>/dev/null | head -1 | sed 's/.*://') || true
  [[ -n "${existing_db_port:-}" ]] && db_port=$existing_db_port

  printf '%s' "$db_port"  > "$RUN_DIR/db.port"
  printf '%s' "$api_port" > "$RUN_DIR/api.port"
  printf '%s' "$web_port" > "$RUN_DIR/web.port"
  ok "database :$db_port   api :$api_port   app :$web_port"
  [[ "$web_port" != "$WEB_PORT_PREF" ]] && warn "port $WEB_PORT_PREF was busy, using $web_port instead"

  # 3 ─ configuration
  step "Writing configuration"
  local db_url="postgresql+psycopg://tasklane:tasklane@localhost:$db_port/tasklane"
  local secret
  if [[ -f "$ROOT/backend/.env" ]] && grep -q '^JWT_SECRET=' "$ROOT/backend/.env"; then
    secret=$(grep '^JWT_SECRET=' "$ROOT/backend/.env" | head -1 | cut -d= -f2-)
  else
    secret=$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')
  fi
  cat > "$ROOT/backend/.env" <<ENV
DATABASE_URL=$db_url
JWT_SECRET=$secret
ACCESS_TOKEN_EXPIRE_MINUTES=1440
DEBUG=true
CORS_ORIGINS=http://localhost:$web_port,http://127.0.0.1:$web_port
ENV
  printf 'VITE_API_URL=http://localhost:%s/api/v1\n' "$api_port" > "$ROOT/frontend/.env"
  ok "backend/.env and frontend/.env written"

  # 4 ─ database
  step "Starting the database"
  (cd "$ROOT" && DB_PORT="$db_port" compose up -d db >>"$LOG_DIR/docker.log" 2>&1) \
    || die "Could not start the database. See $LOG_DIR/docker.log"
  wait_for 90 "the database" \
    docker exec tasklane-db pg_isready -U tasklane -d tasklane \
    || die "The database did not become ready. See $LOG_DIR/docker.log"
  ok "PostgreSQL ready on port $db_port"

  # 5 ─ backend dependencies
  step "Installing backend dependencies"
  local venv="$ROOT/backend/.venv"
  if [[ ! -x "$venv/bin/python" ]]; then
    info "creating the Python environment…"
    python3 -m venv "$venv" || die "Could not create the Python virtual environment."
  fi
  # Only reinstall when requirements.txt has changed since last time.
  local req_hash current_hash
  current_hash=$(shasum "$ROOT/backend/requirements.txt" | cut -d' ' -f1)
  req_hash=$([[ -f "$RUN_DIR/req.sha" ]] && cat "$RUN_DIR/req.sha" || echo "")
  if [[ "$current_hash" != "$req_hash" ]]; then
    info "installing Python packages (a minute or two the first time)…"
    "$venv/bin/python" -m pip install --quiet --upgrade pip >>"$LOG_DIR/install.log" 2>&1
    "$venv/bin/python" -m pip install --quiet -r "$ROOT/backend/requirements.txt" >>"$LOG_DIR/install.log" 2>&1 \
      || die "Installing Python packages failed. See $LOG_DIR/install.log"
    printf '%s' "$current_hash" > "$RUN_DIR/req.sha"
  fi
  ok "Python packages ready"

  # 6 ─ schema + demo data
  step "Preparing the database"
  (cd "$ROOT/backend" && "$venv/bin/alembic" upgrade head >>"$LOG_DIR/db.log" 2>&1) \
    || die "Database migration failed. See $LOG_DIR/db.log"
  ok "schema up to date"

  if [[ "$do_reset" == "reset" ]]; then
    (cd "$ROOT/backend" && "$venv/bin/python" -m app.db.seed --reset >>"$LOG_DIR/db.log" 2>&1) \
      || die "Re-seeding failed. See $LOG_DIR/db.log"
  else
    # The seed script is a no-op when data already exists.
    (cd "$ROOT/backend" && "$venv/bin/python" -m app.db.seed >>"$LOG_DIR/db.log" 2>&1) \
      || die "Seeding failed. See $LOG_DIR/db.log"
  fi

  # Report what is actually in the database, rather than asserting numbers.
  local summary
  summary=$(cd "$ROOT/backend" && "$venv/bin/python" -m app.db.report 2>/dev/null) \
    || die "Could not read the database after seeding. See $LOG_DIR/db.log"
  ok "demo data ready — $summary"

  # 7 ─ frontend dependencies
  step "Installing frontend dependencies"
  if [[ ! -d "$ROOT/frontend/node_modules" ]] \
     || [[ "$ROOT/frontend/package.json" -nt "$ROOT/frontend/node_modules" ]]; then
    info "installing npm packages (a minute or two the first time)…"
    (cd "$ROOT/frontend" && npm install --no-audit --no-fund >>"$LOG_DIR/install.log" 2>&1) \
      || die "Installing npm packages failed. See $LOG_DIR/install.log"
    touch "$ROOT/frontend/node_modules"
  fi
  ok "npm packages ready"

  # 8 ─ servers
  step "Starting the servers"
  : > "$LOG_DIR/api.log"; : > "$LOG_DIR/web.log"

  ( cd "$ROOT/backend" && spawn api "$LOG_DIR/api.log" \
      "$venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port "$api_port" )
  wait_for 60 "the API" curl -fsS -m 2 "http://localhost:$api_port/health" \
    || { tail -20 "$LOG_DIR/api.log"; die "The API did not start. See $LOG_DIR/api.log"; }
  ok "API running on port $api_port"

  # package.json already pins the default port; only override when it moved,
  # so the process list stays readable.
  if [[ "$web_port" == "$WEB_PORT_PREF" ]]; then
    ( cd "$ROOT/frontend" && spawn web "$LOG_DIR/web.log" npm run dev )
  else
    ( cd "$ROOT/frontend" && spawn web "$LOG_DIR/web.log" npm run dev -- --port "$web_port" )
  fi
  wait_for 90 "the app" curl -fsS -m 2 "http://localhost:$web_port" \
    || { tail -20 "$LOG_DIR/web.log"; die "The app did not start. See $LOG_DIR/web.log"; }
  ok "app running on port $web_port"
  start_log_watchdog

  # ── ready ──
  local url="http://localhost:$web_port"
  cat <<READY

${GREEN}${BOLD}  Tasklane is running.${RESET}

  ${BOLD}Open${RESET}          $url
  ${BOLD}Sign in${RESET}       aditi@tasklane.dev
  ${BOLD}Password${RESET}      Password123!

  ${DIM}API docs      http://localhost:$api_port/docs
  Logs          $LOG_DIR
  Reset data    ./fire.sh reset
  Stop          ./fire.sh stop${RESET}

READY

  if [[ "$OS" == "Darwin" ]]; then open "$url" 2>/dev/null || true
  elif have xdg-open;        then xdg-open "$url" >/dev/null 2>&1 || true
  fi

  printf '  %sPress Ctrl+C to stop everything.%s\n\n' "$DIM" "$RESET"
  trap 'printf "\n"; stop_all; exit 0' INT TERM
  # Stay in the foreground streaming logs, so Ctrl+C reaches the trap.
  tail -f "$LOG_DIR/api.log" "$LOG_DIR/web.log" 2>/dev/null | sed 's/^/  /' &
  wait $! 2>/dev/null || true
}

# ────────────────────────────────────────────────────────────────────── main ──
case "${1:-start}" in
  start)   start_all ;;
  reset)   start_all reset ;;
  stop)    stop_all ;;
  restart) stop_all; start_all ;;
  status)  show_status ;;
  logs)    tail -f "$LOG_DIR/api.log" "$LOG_DIR/web.log" ;;
  -h|--help|help)
    banner
    cat <<'USAGE'

  ./fire.sh            start everything
  ./fire.sh stop       stop the servers and database
  ./fire.sh restart    stop, then start again
  ./fire.sh reset      wipe and re-seed the demo data
  ./fire.sh status     show what is running
  ./fire.sh logs       follow the server logs

USAGE
    ;;
  *) die "Unknown command '$1'. Try: ./fire.sh help" ;;
esac

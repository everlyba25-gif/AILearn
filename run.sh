#!/bin/bash
#
# run.sh - Start/Stop AILearn
#
# Usage:
#   ./run.sh --start    Start Poledoc backend + Frontend
#   ./run.sh --stop     Stop all processes
#   ./run.sh --status   Show running processes
#

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Load .env
if [ -f .env ]; then
  export $(grep -v '^\s*#' .env | grep -v '^\s*$' | xargs)
fi

FRONTEND_PORT="${FRONTEND_PORT:-54323}"
POLEDOC_PORT="${POLEDOC_PORT:-9023}"
FRONTEND_PID_FILE="/tmp/ailearn-frontend.pid"
POLEDOC_PID_FILE="/tmp/ailearn-poledoc.pid"

start_poledoc() {
  echo "📄 Starting Poledoc Backend on port $POLEDOC_PORT ..."
  if [ -f "$POLEDOC_PID_FILE" ] && kill -0 "$(cat "$POLEDOC_PID_FILE")" 2>/dev/null; then
    echo "   Poledoc already running (PID $(cat "$POLEDOC_PID_FILE"))"
    return
  fi

  cd "$SCRIPT_DIR/backend"
  nohup "$SCRIPT_DIR/backend/venv/bin/uvicorn" server:app --host 0.0.0.0 --port "$POLEDOC_PORT" > /tmp/ailearn-poledoc.log 2>&1 &
  echo $! > "$POLEDOC_PID_FILE"
  cd "$SCRIPT_DIR"
  echo "   Poledoc started (PID $(cat "$POLEDOC_PID_FILE"))"
}

start_frontend() {
  echo "🌐 Starting Frontend (Next.js) on port $FRONTEND_PORT ..."
  if [ -f "$FRONTEND_PID_FILE" ] && kill -0 "$(cat "$FRONTEND_PID_FILE")" 2>/dev/null; then
    echo "   Frontend already running (PID $(cat "$FRONTEND_PID_FILE"))"
    return
  fi

  FRONTEND_PORT="$FRONTEND_PORT" npm run dev &
  echo $! > "$FRONTEND_PID_FILE"
  echo "   Frontend started (PID $(cat "$FRONTEND_PID_FILE"))"
}

stop_process() {
  local name="$1"
  local pid_file="$2"
  local port="$3"

  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    if kill -0 "$pid" 2>/dev/null; then
      echo "  Stopping $name (PID $pid)..."
      kill "$pid" 2>/dev/null || true
      # Wait up to 10s for graceful shutdown
      for _ in $(seq 1 10); do
        if ! kill -0 "$pid" 2>/dev/null; then
          break
        fi
        sleep 1
      done
      # Force kill if still alive
      if kill -0 "$pid" 2>/dev/null; then
        echo "  Force killing $name ..."
        kill -9 "$pid" 2>/dev/null || true
      fi
    else
      echo "  $name not running"
    fi
    rm -f "$pid_file"
  else
    # Try finding by port
    local found_pid
    found_pid=$(lsof -ti :"$port" 2>/dev/null || true)
    if [ -n "$found_pid" ]; then
      echo "  Stopping $name on port $port (PID $found_pid)..."
      kill "$found_pid" 2>/dev/null || true
    else
      echo "  $name not running"
    fi
  fi
}

_proc_status() {
  local name="$1" pid_file="$2" port="$3"
  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    if kill -0 "$pid" 2>/dev/null; then
      echo "  $name : RUNNING (PID $pid, port $port)"
    else
      echo "  $name : STOPPED (stale PID file)"
    fi
  else
    local found_pid
    found_pid=$(lsof -ti :"$port" 2>/dev/null || true)
    if [ -n "$found_pid" ]; then
      echo "  $name : RUNNING (PID $found_pid, port $port, no PID file)"
    else
      echo "  $name : STOPPED"
    fi
  fi
}

show_status() {
  echo "=== AILearn Status ==="
  echo ""
  _proc_status "Poledoc " "$POLEDOC_PID_FILE" "$POLEDOC_PORT"
  _proc_status "Frontend" "$FRONTEND_PID_FILE" "$FRONTEND_PORT"
}

case "${1:-}" in
  --start)
    echo "========================================="
    echo "  AILearn - Khởi động Hệ thống"
    echo "========================================="
    start_poledoc
    start_frontend
    echo ""
    echo "✅ Poledoc  : http://localhost:$POLEDOC_PORT"
    echo "✅ Frontend : http://localhost:$FRONTEND_PORT"
    echo "========================================="
    echo "📄 Showing Poledoc Backend logs (Ctrl+C to stop viewing logs)..."
    sleep 1
    tail -f /tmp/ailearn-poledoc.log
    ;;
  --stop)
    echo "========================================="
    echo "  AILearn - Dừng Hệ thống"
    echo "========================================="
    stop_process "Frontend" "$FRONTEND_PID_FILE" "$FRONTEND_PORT"
    stop_process "Poledoc"  "$POLEDOC_PID_FILE" "$POLEDOC_PORT"
    echo "✅ All processes stopped."
    echo "========================================="
    ;;
  --status)
    show_status
    ;;
  --logs)
    echo "========================================="
    echo "  Poledoc Backend Logs (Ctrl+C to exit)"
    echo "========================================="
    if [ -f "/tmp/ailearn-poledoc.log" ]; then
      tail -f /tmp/ailearn-poledoc.log
    else
      echo "No log file found at /tmp/ailearn-poledoc.log"
    fi
    ;;
  *)
    echo "Usage: $0 --start | --stop | --status | --logs"
    echo ""
    echo "  --start    Start Poledoc backend and Next.js frontend"
    echo "  --stop     Stop all processes"
    echo "  --status   Show running processes"
    echo "  --logs     View real-time backend logs"
    exit 1
    ;;
esac

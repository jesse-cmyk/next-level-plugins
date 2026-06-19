#!/usr/bin/env bash
# Next Level Pros — Sales Coach launcher.
# Usage:
#   launch.sh --setup-only        Create the data dir + seed the prompt, then exit.
#   launch.sh --open [report-id]  Ensure the server is running and open the dashboard.
#   launch.sh                     Same as --open with no specific report.

set -euo pipefail

PORT="${NLP_PORT:-4317}"

# --- resolve plugin root ---
if [[ -n "${CLAUDE_PLUGIN_ROOT:-}" ]]; then
  PLUGIN_ROOT="$CLAUDE_PLUGIN_ROOT"
else
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  PLUGIN_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
fi

DASH_DIR="$PLUGIN_ROOT/dashboard"
SERVER_JS="$PLUGIN_ROOT/server/server.js"
PROMPT_TEMPLATE="$PLUGIN_ROOT/templates/coaching-prompt.md"

DATA_DIR="${NLP_DATA_DIR:-$HOME/.nlp-sales-coach}"
REPORTS_DIR="$DATA_DIR/reports"
PROMPT_FILE="$DATA_DIR/coaching-prompt.md"
LOG_FILE="$DATA_DIR/server.log"

# --- parse args ---
MODE="open"
REPORT_ID=""
case "${1:-}" in
  --setup-only) MODE="setup" ;;
  --open) MODE="open"; REPORT_ID="${2:-}" ;;
  "") MODE="open" ;;
  *) MODE="open"; REPORT_ID="${1:-}" ;;
esac

# --- ensure data dir + seed prompt ---
mkdir -p "$REPORTS_DIR"
if [[ ! -f "$PROMPT_FILE" && -f "$PROMPT_TEMPLATE" ]]; then
  cp "$PROMPT_TEMPLATE" "$PROMPT_FILE"
  echo "Seeded coaching prompt at $PROMPT_FILE"
fi

if [[ "$MODE" == "setup" ]]; then
  echo "nlp-sales-coach ready. Data dir: $DATA_DIR"
  exit 0
fi

# --- need node for the dashboard ---
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js isn't installed, so the dashboard server can't start."
  echo "Your report is still saved in: $REPORTS_DIR"
  echo "Install Node from https://nodejs.org and run /coach-call again to see the dashboard."
  exit 0
fi

# --- is the server already up? ---
is_up() {
  curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1
}

if ! is_up; then
  echo "Starting dashboard server on port $PORT..."
  DASH_DIR="$DASH_DIR" DATA_DIR="$DATA_DIR" PORT="$PORT" \
    nohup node "$SERVER_JS" >>"$LOG_FILE" 2>&1 &
  # wait up to ~5s for it to come up
  for _ in $(seq 1 25); do
    if is_up; then break; fi
    sleep 0.2
  done
fi

if ! is_up; then
  echo "Couldn't reach the dashboard server. Check the log: $LOG_FILE"
  echo "Your report is saved in: $REPORTS_DIR"
  exit 0
fi

# --- build the URL ---
URL="http://localhost:$PORT/"
if [[ -n "$REPORT_ID" ]]; then
  URL="http://localhost:$PORT/?report=$REPORT_ID"
fi

# --- open the browser (best effort, cross-platform) ---
if command -v open >/dev/null 2>&1; then
  open "$URL" >/dev/null 2>&1 || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 || true
elif command -v powershell.exe >/dev/null 2>&1; then
  powershell.exe -NoProfile Start-Process "$URL" >/dev/null 2>&1 || true
else
  echo "Open this in your browser: $URL"
fi

echo "Dashboard: $URL"

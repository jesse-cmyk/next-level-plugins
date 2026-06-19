#!/usr/bin/env bash
# Next Level Pros — Sales Coach environment doctor.
# Checks everything the plugin needs and prints a clear, friendly report with
# OS-aware fix instructions. Always exits 0 so the setup command can read it.

OS="$(uname -s 2>/dev/null || echo unknown)"
case "$OS" in
  Darwin) OSNAME="macOS" ;;
  Linux) OSNAME="Linux" ;;
  *) OSNAME="$OS" ;;
esac

have() { command -v "$1" >/dev/null 2>&1; }

ok=0; warn=0; miss=0
line() { printf '%s\n' "$1"; }

line "Next Level Pros — Sales Coach · setup check"
line "Platform: $OSNAME"
line "-----------------------------------------"

# --- Required: Node ---
if have node; then
  line "[ok]       Node.js — $(node --version)   (runs the dashboard)"
  ok=$((ok+1))
else
  line "[REQUIRED] Node.js — MISSING   (runs the dashboard)"
  miss=$((miss+1))
fi

# --- Required for in-dashboard analysis: claude CLI ---
if have claude; then
  line "[ok]       Claude CLI — found   (powers in-dashboard analysis, no API key needed)"
  ok=$((ok+1))
else
  line "[REQUIRED] Claude CLI — MISSING   (needed to analyze from the dashboard)"
  miss=$((miss+1))
fi

# --- Optional: audio analysis (ffmpeg + whisper) ---
AUDIO_OK=1
if have ffmpeg; then
  line "[ok]       ffmpeg — found   (audio/video decoding)"
  ok=$((ok+1))
else
  line "[optional] ffmpeg — missing   (only needed to analyze audio/video)"
  AUDIO_OK=0; warn=$((warn+1))
fi
if have whisper || [ -n "$NLP_TRANSCRIBE_CMD" ]; then
  if [ -n "$NLP_TRANSCRIBE_CMD" ]; then
    line "[ok]       Transcriber — custom (NLP_TRANSCRIBE_CMD set)"
  else
    line "[ok]       Whisper — found   (transcribes recordings)"
  fi
  ok=$((ok+1))
else
  line "[optional] Whisper — missing   (only needed to analyze audio/video)"
  AUDIO_OK=0; warn=$((warn+1))
fi

line "-----------------------------------------"
line "Summary: $ok ready · $warn optional missing · $miss required missing"
line ""

# --- Fix instructions ---
if [ "$miss" -gt 0 ] || [ "$AUDIO_OK" -eq 0 ]; then
  line "How to fix:"
  if ! have node; then
    line ""
    line "• Node.js (required):"
    if [ "$OSNAME" = "macOS" ]; then
      line "    brew install node          # or download from https://nodejs.org"
    elif [ "$OSNAME" = "Linux" ]; then
      line "    sudo apt-get install -y nodejs npm    # Debian/Ubuntu"
      line "    # or use nvm: https://github.com/nvm-sh/nvm"
    else
      line "    Download from https://nodejs.org"
    fi
  fi
  if ! have claude; then
    line ""
    line "• Claude CLI (required): install Claude Code — https://docs.claude.com/claude-code"
    line "    npm install -g @anthropic-ai/claude-code"
  fi
  if [ "$AUDIO_OK" -eq 0 ]; then
    line ""
    line "• Audio analysis (optional — skip if you'll only paste text transcripts):"
    if [ "$OSNAME" = "macOS" ]; then
      line "    brew install ffmpeg"
      line "    pip install -U openai-whisper      # or: pipx install openai-whisper"
    elif [ "$OSNAME" = "Linux" ]; then
      line "    sudo apt-get install -y ffmpeg"
      line "    pip install -U openai-whisper"
    else
      line "    Install ffmpeg (https://ffmpeg.org) and: pip install -U openai-whisper"
    fi
    line "    (Or set NLP_TRANSCRIBE_CMD to your own transcriber.)"
  fi
  line ""
fi

if [ "$miss" -eq 0 ]; then
  if [ "$AUDIO_OK" -eq 1 ]; then
    line "You're fully set up — text and audio analysis are both ready."
  else
    line "You're ready for transcript/paste analysis. Add ffmpeg + Whisper later for audio."
  fi
fi

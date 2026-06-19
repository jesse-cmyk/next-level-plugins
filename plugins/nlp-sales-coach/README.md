# NLP Sales Coach

Coach sales calls and write scripts the **Next Level Pros** way — with a local dashboard for
scorecards, history, and an editable coaching prompt.

## What you get

- **`/nlp`** — the front door. Shows what the plugin can do.
- **`/coach-call`** — paste a transcript (or point at a recording), and Claude scores the call against
  the Next Level Pros framework, then opens a dashboard with the full breakdown.
- **`/write-script`** — draft a call/closing script in the NLP voice.
- A local **dashboard** (`http://localhost:4317`) with:
  - **+ New analysis** — drop a transcript or recording (or paste text) and run a coaching
    analysis **right in the dashboard**, no need to go back to Claude
  - **History** of every call you've coached
  - **Scorecard** — score per stage (rapport, discovery, value, price, objections, close)
  - **Annotated transcript** — coaching notes inline
  - **Say-this-instead** rewrites
  - **Drills & next steps**
  - **Prompt editor** — edit your coaching prompt; changes apply to your next analysis

## Analyzing from the dashboard (no Claude window needed)

Click **+ New analysis**, then either drop a file or paste a transcript:

- **Text transcript** (`.txt`, `.md`, `.vtt`, `.srt`) or pasted text — works immediately.
- **Audio/video recording** (`.mp3`, `.m4a`, `.wav`, `.mp4`, `.mov`, …) — transcribed locally first
  (see Requirements), then analyzed.

When you hit **Run analysis**, the dashboard runs Claude **headlessly** using the `claude` CLI that's
already on your machine (the same one Claude Code uses) — so there's no extra API key. It uses your
normal Claude usage. A text call takes ~30–60s; audio adds transcription time.

If the `claude` CLI isn't found, the dashboard saves what you dropped and tells you to run
`/coach-call` in Claude instead — nothing is lost.

## How it works

1. You run `/coach-call` and give it a transcript.
2. Claude analyzes it using the `sales-call-coaching` skill **plus your editable prompt**
   (`~/.nlp-sales-coach/coaching-prompt.md`).
3. The result is saved as a report in `~/.nlp-sales-coach/reports/`.
4. A small local server (pure Node, no installs) serves the dashboard and opens it in your browser.

Your data stays on your machine in `~/.nlp-sales-coach/`. Editing the prompt in the dashboard writes
back to that same file — so plugin updates never overwrite your history or your prompt.

## Requirements

- **Node.js** for the dashboard (<https://nodejs.org>). Without it, reports are still saved; you just
  won't get the live dashboard.
- **The `claude` CLI** (you already have it via Claude Code) — used for in-dashboard analysis.
- **Whisper** *(only if you want to analyze audio/video from the dashboard)*:
  ```
  brew install ffmpeg
  pip install -U openai-whisper
  ```
  Prefer a different transcriber? Set `NLP_TRANSCRIBE_CMD` to a command that takes the file path as
  `{input}` and prints the transcript to stdout. Text transcripts need none of this.

### Environment overrides

| Variable | Default | Purpose |
|---|---|---|
| `NLP_CLAUDE_MODEL` | (your default) | Model used for headless analysis, e.g. `claude-opus-4-8`. |
| `NLP_WHISPER_MODEL` | `base` | Whisper model size (`tiny`, `base`, `small`, `medium`, `large`). |
| `NLP_TRANSCRIBE_CMD` | — | Custom transcriber; `{input}` is the file path, transcript goes to stdout. |
| `NLP_PORT` | `4317` | Dashboard port. |

## Make it yours

This ships with a strong consultative default framework. To put it in your real voice:

- Edit the **coaching prompt** in the dashboard's Prompt tab (fastest), or
- Edit the framework files directly:
  - `skills/sales-call-coaching/SKILL.md` — the stages, scoring, and rubric
  - `skills/script-writing/SKILL.md` — the script philosophy and objection library

Look for `<!-- NLP: ... -->` markers — those call out exactly where to drop in your branded language.

## Audio/video calls

`/coach-call` works best with a text transcript. If you point it at an audio/video file, it needs a
transcription source available in your session; otherwise it'll ask you to paste a transcript.

## Reset / uninstall

- Your data: `~/.nlp-sales-coach/` (delete to wipe history + prompt).
- The dashboard server runs on port 4317; close the terminal/process to stop it.

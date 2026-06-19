---
description: Guided one-time setup for the Next Level Pros Sales Coach — checks your machine and gets you ready.
allowed-tools: Bash, Read
---

# Guided setup

You are walking the user through setting up the **Next Level Pros Sales Coach**, step by step. Be
warm, plain-spoken, and encouraging. This is often a non-technical user — never assume they know what
Node or a CLI is. Do the work for them where you safely can; ask permission before installing anything.

## 1. Run the environment check

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/doctor.sh"
```

Read the output. It reports four things:
- **Node.js** (required — runs the dashboard)
- **Claude CLI** (required — powers in-dashboard analysis)
- **ffmpeg + Whisper** (optional — only needed to analyze audio/video; text transcripts don't need it)

## 2. Walk them through what's there and what's missing

Summarize the result in plain English. Use a simple checklist, for example:

> Here's where you stand:
> - ✅ Node.js — ready
> - ✅ Claude — ready
> - ⬜️ Audio support (ffmpeg + Whisper) — not installed yet (optional)

For anything **required** that's missing, explain in one sentence what it's for and why they need it.
For the **optional** audio tools, tell them they can skip it and still analyze pasted/transcript calls
— they only need it to drop in raw recordings.

## 3. Offer to fix what's missing

For each missing piece, show the exact command from the doctor output. Then **ask before running
anything** — never install software without explicit confirmation. If they say yes:

- Run the install command for them, one at a time, and show progress.
- On macOS, prefer `brew`; if `brew` itself is missing, point them to <https://brew.sh> and offer the
  install one-liner, but let them run that one themselves.
- After each install, re-run `doctor.sh` to confirm it worked.

If they'd rather install it themselves, give them the copy-paste commands and tell them to run
`/nlp-setup` again when done.

Do not install Node or the Claude CLI silently — if either is missing, this is a bigger step; explain
it clearly and link the official installer.

## 4. Initialize their workspace

Once required tools are present, seed the data directory and prompt:

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/launch.sh" --setup-only
```

Tell them their data lives in `~/.nlp-sales-coach/` and stays on their machine.

## 5. Do a live test so they see it work

Offer to run a quick demo so they can see the dashboard. If they agree, open the dashboard:

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/launch.sh" --open
```

Tell them their browser should open to `http://localhost:4317`. If it doesn't, give them the link to
click. (It'll be empty until they coach their first call — that's expected.)

## 6. Show them how to use it

Close with the three ways to coach a call, kept short:

1. **In the dashboard** — click **+ New analysis**, drop a transcript or recording (or paste text),
   hit Run analysis.
2. **In Claude** — run `/coach-call` and paste a transcript or give a file path.
3. **Write a script** — run `/write-script`.

And: they can edit their coaching prompt anytime in the dashboard's **Edit coaching prompt** area;
changes apply to their next analysis.

End on a confident note: they're set up and ready to coach their first call.

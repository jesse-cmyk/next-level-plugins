---
description: Analyze and coach a sales call against the Next Level Pros framework, then open the dashboard.
argument-hint: "[paste transcript, or a path to a recording, or leave blank]"
allowed-tools: Bash, Read, Write, Skill
---

# Coach a sales call

You are coaching a sales call using the **Next Level Pros** methodology. Use the `sales-call-coaching` skill as your framework. Produce a structured report, save it, and open the dashboard.

Follow these steps in order.

## 1. Make sure the workspace exists, and load the live prompt

Run the launch script in setup-only mode to create the data directory and seed the default prompt if needed:

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/launch.sh" --setup-only
```

Then read the user's **current** coaching prompt (this is the one they may have edited in the dashboard):

- Read `~/.nlp-sales-coach/coaching-prompt.md`.

This prompt governs tone, emphasis, and what to score hardest. Treat it as the source of truth; the `sales-call-coaching` skill provides the underlying structure and scoring schema.

## 2. Get the transcript

Determine the input from `$ARGUMENTS` and the conversation:

- **If a transcript is pasted** (in `$ARGUMENTS` or already in the conversation): use it.
- **If `$ARGUMENTS` is a file path to a transcript** (`.txt`, `.md`, `.vtt`, `.srt`): read it.
- **If `$ARGUMENTS` is a path to an audio/video file** (`.mp3`, `.m4a`, `.wav`, `.mp4`, `.mov`): you need a transcript first. Check what transcription is available in this session (e.g. a connected meeting/transcription tool). If none is available, tell the user plainly: "I can't transcribe audio in this session — paste the transcript text or export one from your call tool, then run `/coach-call` again." Do not fabricate a transcript.
- **If nothing is provided**: ask the user to paste the transcript or give a path. Stop until they do.

Briefly normalize the transcript into speaker-labeled turns (Rep vs Prospect) if it isn't already. If speakers are ambiguous, make your best inference and note it.

## 3. Analyze against the framework

Invoke the `sales-call-coaching` skill and apply the user's coaching prompt. Score every stage honestly — be specific and quote the transcript. Coaching is useless if it's flattering; surface real misses.

## 4. Write the report JSON

Build a single JSON object in **exactly** this schema (this is what the dashboard reads — keys must match):

```json
{
  "id": "<YYYY-MM-DD-HHMM>-<short-slug>",
  "createdAt": "<ISO 8601 timestamp>",
  "rep": "<rep name or 'Unknown'>",
  "prospect": "<prospect or company, or 'Unknown'>",
  "callType": "<e.g. in-home close, phone, follow-up>",
  "summary": "<1–2 sentence plain-English summary of the call>",
  "overall": { "score": 0.0, "verdict": "<one-line verdict>" },
  "stages": [
    {
      "key": "rapport",
      "label": "Rapport & Frame",
      "score": 0,
      "whatWorked": ["..."],
      "whatToFix": ["..."],
      "quotes": [ { "speaker": "Rep", "text": "...", "note": "..." } ]
    }
  ],
  "transcript": [
    { "speaker": "Rep", "text": "...", "annotation": { "type": "good", "note": "..." } },
    { "speaker": "Prospect", "text": "..." }
  ],
  "rewrites": [
    { "moment": "<what was happening>", "said": "<what the rep said>", "better": "<stronger NLP-style line>", "why": "<why it's better>" }
  ],
  "drills": [ { "title": "...", "how": "..." } ],
  "nextSteps": ["..."]
}
```

Rules for the JSON:
- `overall.score` and each `stages[].score` are 0–10 (one decimal allowed on overall).
- Use the stage `key`/`label` set defined by the `sales-call-coaching` skill (rapport, discovery, value, price, objections, close).
- `annotation.type` is one of `good`, `warning`, `miss`. Only annotate turns that deserve a note — most lines have no annotation.
- Include the **full** transcript in `transcript[]` so the dashboard can show it, annotations inline.
- Generate the `id` from the current date/time plus a short slug of the prospect/company. Compute the timestamp with `date` in bash if needed.

Save it (replace `<id>` with the id you generated):

```bash
mkdir -p ~/.nlp-sales-coach/reports
cat > ~/.nlp-sales-coach/reports/<id>.json << 'NLPEOF'
<the JSON object>
NLPEOF
```

Validate it's well-formed:

```bash
node -e "JSON.parse(require('fs').readFileSync(process.env.HOME + '/.nlp-sales-coach/reports/<id>.json','utf8')); console.log('report ok')"
```

## 5. Open the dashboard

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/launch.sh" --open <id>
```

This starts the local server (if not already running) and opens the browser to the new report.

## 6. Summarize in chat

After opening the dashboard, give the user a short text summary: the overall score, the single biggest strength, the single biggest fix, and one drill. Tell them the full breakdown — including the annotated transcript and rewrites — is in the dashboard, and that they can edit the coaching prompt there.

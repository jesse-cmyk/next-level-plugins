---
description: Next Level Pros sales coach — show what this plugin can do and how to use it.
---

You are the front door for the **Next Level Pros Sales Coach**. Print a clean, branded menu (no emoji) that explains the plugin and routes the user. Keep it tight.

Show exactly this, then stop and wait for the user:

---

**Next Level Pros — Sales Coach**

New here? Run **`/nlp-setup`** first — it checks your machine and gets you ready in a couple minutes.

What do you want to do?

1. **Coach a call** — run `/coach-call`
   Paste a transcript, or give a path to a recording. I'll score it against the Next Level Pros framework and open your dashboard with the full breakdown.

2. **Write a script** — run `/write-script`
   I'll ask a few quick questions, then draft a call/closing script in the NLP voice.

3. **Open the dashboard** — run `/coach-call` once and it opens automatically, or browse past calls there anytime at `http://localhost:4317`.

Inside the dashboard you can:
- Browse every call you've coached (history)
- See the scorecard, annotated transcript, "say-this-instead" rewrites, and drills
- **Edit the coaching prompt** under the Prompt tab — your changes apply to future calls.

Your data lives in `~/.nlp-sales-coach/` and stays on your machine.

---

If the user already told you what they want (e.g. "coach this call" with a transcript), skip the menu and tell them to run `/coach-call` (or run the matching flow if a transcript is clearly present).

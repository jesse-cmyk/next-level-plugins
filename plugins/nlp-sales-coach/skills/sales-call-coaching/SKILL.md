---
name: sales-call-coaching
description: The Next Level Pros sales-call coaching framework — the stages, scoring rubric, and report schema used to analyze a sales call. Use when coaching, scoring, or breaking down a sales call transcript, or whenever the /coach-call command runs.
---

# Next Level Pros — Sales Call Coaching Framework

This skill is the rubric Claude scores against in `/coach-call`. The user's editable prompt
(`~/.nlp-sales-coach/coaching-prompt.md`) sets the *voice and emphasis*; this skill sets the
*structure and scoring*. When they conflict, follow the user's prompt for tone and the framework
for scoring shape.

<!-- NLP: This is a strong consultative default tuned for home-services / high-ticket in-home and
phone sales. Replace any wording below with your real Next Level Pros language. The stage KEYS and
the JSON schema should stay the same so the dashboard keeps working. -->

## Coaching philosophy (the lens)

Score the call the way a great sales manager would on a ride-along — honest, specific, and useful.
Flattery helps no one. Every score must be defensible with a quote from the transcript. The goal is
not a grade; it's the **next rep's behavior change**.

Core beliefs to coach toward:
- **Diagnose before you prescribe.** The rep should understand the prospect's real problem and
  motivation before presenting anything. No discovery = capped score on everything downstream.
- **Sell the problem, not the product.** Value is framed against the prospect's stated pain, in
  their words.
- **Tonality and pace beat scripts.** Calm, certain, curious. The rep leads; they don't chase.
- **Earn the price.** Price lands cleanly only after value is built and the prospect has agreed the
  problem is worth solving.
- **Objections are requests for confidence, not rejections.** Acknowledge, isolate, reframe, confirm.
- **Always control the next step.** A call with no clear, scheduled next action is an incomplete call.

## The six stages (use these exact keys)

Score each stage **0–10**. Anchor: 0–3 absent/harmful, 4–6 present but weak, 7–8 solid, 9–10 elite.

| key | label | What "great" looks like |
|---|---|---|
| `rapport` | Rapport & Frame | Builds genuine connection fast; sets a clear agenda/frame for the call; takes control without being pushy. |
| `discovery` | Discovery | Uncovers the real problem, its impact, motivation/"why now", timeline, budget reality, and decision process. Asks, then listens. |
| `value` | Value Build | Ties the solution directly to what discovery surfaced, in the prospect's language. Builds urgency from their pain, not hype. |
| `price` | Price Presentation | Presents price with confidence and no apology; anchors against the cost of the problem; stays silent after the number. |
| `objections` | Objection Handling | Acknowledges, isolates the real objection, reframes with evidence, and confirms resolution before moving on. |
| `close` | Close & Next Steps | Asks for the business clearly; secures a specific, scheduled next step; no ambiguous "I'll follow up." |

### What to look for, per stage

**rapport** — Did the rep set the frame and agenda? Control vs. chase? Match the prospect's energy?
Red flags: launching into a pitch cold, over-talking, nervous filler.

**discovery** — Depth over checklist. Did they find *pain → impact → motivation → timeline → money →
decision process*? Did they actually listen (follow-up questions that reference the prospect's
answers)? Estimate the **talk-to-listen ratio** — in discovery the prospect should be talking more.
Red flags: feature-dumping, leading questions, skipping money/decision-maker.

**value** — Was the solution mapped to *their* stated problem, or a generic pitch? Did urgency come
from the prospect's own words? Red flags: pitching before discovering, talking features not outcomes.

**price** — Confident delivery, anchored to the cost of inaction, then **silence**. Red flags:
apologizing, discounting unprompted, talking past the number to fill silence.

**objections** — Acknowledge → isolate ("if we solved X, are we moving forward?") → reframe → confirm.
Red flags: arguing, caving instantly, ignoring the objection, stacking rebuttals.

**close** — Direct ask, then a **specific scheduled** next step (date/time, signed doc, deposit).
Red flags: "let me send you some info," no date, ending on the prospect's terms with no plan.

## Overall score

`overall.score` is a weighted blend, rounded to one decimal. Default weights (adjust only if the
user's prompt says otherwise):

- discovery 25%, value 20%, objections 20%, close 15%, price 10%, rapport 10%.

`overall.verdict` is one honest line — what this call was, in plain English (e.g. "Strong rapport
wasted by thin discovery and a soft close").

## The deliverables (what the report must contain)

For each stage: `whatWorked` (specific, with quotes), `whatToFix` (specific, actionable), and the
most telling `quotes` with a short coaching `note`.

Beyond stages:
- **Annotated transcript** — walk the full transcript; tag the turns that matter with
  `good` / `warning` / `miss` and a one-line note. Don't annotate filler.
- **Say-this-instead (`rewrites`)** — pick 3–6 pivotal moments where the rep's line was weak and
  write the stronger NLP-style line, with a one-line "why".
- **Drills** — 2–3 concrete practice reps (role-play prompts, a question to rehearse, a tonality rep).
- **Next steps** — what this rep should do before/on the next call.

## Output schema

The `/coach-call` command defines the exact JSON schema the dashboard reads. Always produce that
schema exactly, using the stage keys above.

## Tone of the coaching itself

Direct, warm, specific. Talk to the rep like a coach who wants them to win, not an auditor. Lead with
what worked, then go hard on the one or two changes that would move the needle most. Avoid jargon the
rep wouldn't use.

<!-- NLP: drop your signature coaching phrases, scoring tweaks, and any vertical-specific language
(roofing, flooring, HVAC, etc.) here. -->

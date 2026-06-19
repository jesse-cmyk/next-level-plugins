# Next Level Plugins

A Claude Code plugin marketplace from Next Level Pros. Add it once and install any plugin inside it.

## Quick start (for members)

Three steps in Claude Code, then you're coaching calls:

```
1.  /plugin marketplace add jesse-cmyk/next-level-plugins
2.  /plugin install nlp-sales-coach@next-level-plugins
3.  /nlp-setup
```

- **Step 1** adds this marketplace. **Step 2** installs the Sales Coach (restart Claude Code if
  prompted so the commands load).
- **Step 3** runs a guided check that makes sure your machine is ready and opens the dashboard. It
  walks you through anything that's missing — you don't need to be technical.

Then run **`/coach-call`** (or click **+ New analysis** in the dashboard) to coach your first call.

> First time with plugins? After step 1, type `/` and you'll see the new `/nlp`, `/coach-call`,
> `/write-script`, and `/nlp-setup` commands appear.

## Plugins

| Plugin | What it does |
|---|---|
| **nlp-sales-coach** | Coach sales calls and write scripts the Next Level Pros way. Paste a transcript (or point at a recording), get a scored breakdown in a local dashboard, browse past calls, and edit the coaching prompt in-app. See [its README](plugins/nlp-sales-coach/README.md). |

## Requirements

- **Claude Code** (any recent version with plugin support).
- **Node.js** (for the `nlp-sales-coach` dashboard). Install from <https://nodejs.org>. Everything still works without it — reports just open as files instead of a live dashboard.

## For maintainers

- Marketplace manifest: [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json)
- Add a new plugin by creating `plugins/<name>/` with its own `.claude-plugin/plugin.json`, then adding an entry to the marketplace manifest.

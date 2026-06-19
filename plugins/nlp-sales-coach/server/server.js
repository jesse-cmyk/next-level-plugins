#!/usr/bin/env node
// Next Level Pros — Sales Coach dashboard server.
// Pure Node, zero npm dependencies. Serves the dashboard UI and a JSON API
// backed by the user's data directory (~/.nlp-sales-coach).
//
// In-UI analysis: POST /api/analyze runs Claude headlessly (`claude -p`) using the
// user's editable coaching prompt + the built-in framework. Audio/video uploads are
// transcribed first (Whisper by default, or $NLP_TRANSCRIBE_CMD).

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const PORT = parseInt(process.env.PORT || '4317', 10);
const PLUGIN_ROOT = path.join(__dirname, '..');
const DASH_DIR = process.env.DASH_DIR || path.join(PLUGIN_ROOT, 'dashboard');
const DATA_DIR = process.env.DATA_DIR || path.join(os.homedir(), '.nlp-sales-coach');
const REPORTS_DIR = path.join(DATA_DIR, 'reports');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const INBOX_DIR = path.join(DATA_DIR, 'inbox');
const PROMPT_FILE = path.join(DATA_DIR, 'coaching-prompt.md');
const FRAMEWORK_FILE = path.join(PLUGIN_ROOT, 'skills', 'sales-call-coaching', 'SKILL.md');

const CLAUDE_BIN = process.env.NLP_CLAUDE_BIN || 'claude';
const CLAUDE_MODEL = process.env.NLP_CLAUDE_MODEL || '';
const WHISPER_MODEL = process.env.NLP_WHISPER_MODEL || 'base';
const ANALYZE_TIMEOUT_MS = parseInt(process.env.NLP_ANALYZE_TIMEOUT_MS || '600000', 10); // 10 min

const TEXT_EXT = new Set(['.txt', '.md', '.markdown', '.vtt', '.srt', '.text', '.json']);
const AUDIO_EXT = new Set(['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg', '.opus',
  '.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// The exact report shape the dashboard reads. Keep in sync with commands/coach-call.md.
const REPORT_SCHEMA_HINT = `{
  "id": "<YYYY-MM-DD-HHMM>-<short-slug>",
  "createdAt": "<ISO 8601 timestamp>",
  "rep": "<rep name or 'Unknown'>",
  "prospect": "<prospect or company, or 'Unknown'>",
  "callType": "<e.g. in-home close, phone, follow-up>",
  "summary": "<1-2 sentence plain-English summary of the call>",
  "overall": { "score": 0.0, "verdict": "<one-line verdict>" },
  "stages": [
    { "key": "rapport",    "label": "Rapport & Frame",      "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [ { "speaker": "Rep", "text": "...", "note": "..." } ] },
    { "key": "discovery",  "label": "Discovery",            "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [] },
    { "key": "value",      "label": "Value Build",          "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [] },
    { "key": "price",      "label": "Price Presentation",   "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [] },
    { "key": "objections", "label": "Objection Handling",   "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [] },
    { "key": "close",      "label": "Close & Next Steps",   "score": 0, "whatWorked": ["..."], "whatToFix": ["..."], "quotes": [] }
  ],
  "transcript": [
    { "speaker": "Rep", "text": "...", "annotation": { "type": "good|warning|miss", "note": "..." } },
    { "speaker": "Prospect", "text": "..." }
  ],
  "rewrites": [ { "moment": "...", "said": "...", "better": "...", "why": "..." } ],
  "drills": [ { "title": "...", "how": "..." } ],
  "nextSteps": ["..."]
}`;

// ---------- small utils ----------
function ensureDirs() {
  for (const d of [REPORTS_DIR, UPLOADS_DIR, INBOX_DIR]) fs.mkdirSync(d, { recursive: true });
}

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limitBytes) {
  const cap = limitBytes || 5 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > cap) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function pad(n) { return String(n).padStart(2, '0'); }

function makeId(seed) {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const slug = String(seed || 'call').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'call';
  return `${stamp}-${slug}`;
}

function safeId(id) { return /^[A-Za-z0-9._-]+$/.test(id) ? id : null; }

function which(bin) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'command', process.platform === 'win32' ? [bin] : ['-v', bin], { encoding: 'utf8', shell: process.platform !== 'win32' });
  return r.status === 0 && (r.stdout || '').trim().length > 0;
}

function run(cmd, args, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    let stdout = '', stderr = '', done = false;
    let child;
    try {
      child = spawn(cmd, args, { cwd: o.cwd });
    } catch (e) {
      resolve({ code: -1, stdout: '', stderr: String(e && e.message || e), spawnError: true });
      return;
    }
    const timer = o.timeoutMs ? setTimeout(() => { done = true; try { child.kill('SIGKILL'); } catch {} resolve({ code: -1, stdout, stderr, timedOut: true }); }, o.timeoutMs) : null;
    child.on('error', (e) => { if (done) return; done = true; if (timer) clearTimeout(timer); resolve({ code: -1, stdout, stderr: String(e && e.message || e), spawnError: true }); });
    child.stdout && child.stdout.on('data', (d) => { stdout += d; });
    child.stderr && child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => { if (done) return; done = true; if (timer) clearTimeout(timer); resolve({ code, stdout, stderr }); });
    if (o.input != null && child.stdin) { child.stdin.write(o.input); child.stdin.end(); }
  });
}

// ---------- reports ----------
function listReports() {
  let files = [];
  try { files = fs.readdirSync(REPORTS_DIR).filter((f) => f.endsWith('.json')); } catch { return []; }
  const out = [];
  for (const f of files) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(REPORTS_DIR, f), 'utf8'));
      out.push({ id: r.id || path.basename(f, '.json'), createdAt: r.createdAt || null, rep: r.rep || 'Unknown', prospect: r.prospect || 'Unknown', callType: r.callType || '', overall: r.overall || { score: null, verdict: '' } });
    } catch { /* skip malformed */ }
  }
  out.sort((a, b) => String(b.createdAt || b.id).localeCompare(String(a.createdAt || a.id)));
  return out;
}

// ---------- transcription ----------
async function transcribe(filePath) {
  // Escape hatch: a custom command that prints the transcript to stdout.
  // Use {input} as a placeholder for the file path.
  const custom = process.env.NLP_TRANSCRIBE_CMD;
  if (custom) {
    const cmd = custom.replace(/\{input\}/g, filePath);
    const r = await run('sh', ['-c', cmd], { timeoutMs: ANALYZE_TIMEOUT_MS });
    if (r.code === 0 && r.stdout.trim()) return r.stdout.trim();
    throw new Error(`Custom transcription failed: ${(r.stderr || '').slice(0, 400)}`);
  }
  // Default: OpenAI Whisper CLI (needs ffmpeg + openai-whisper).
  if (!which('whisper')) {
    const err = new Error('NO_TRANSCRIBER');
    err.code = 'NO_TRANSCRIBER';
    throw err;
  }
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nlp-whisper-'));
  const r = await run('whisper', [filePath, '--model', WHISPER_MODEL, '--output_format', 'txt', '--output_dir', outDir], { timeoutMs: ANALYZE_TIMEOUT_MS });
  if (r.timedOut) throw new Error('Transcription timed out.');
  // whisper writes <basename>.txt to outDir
  let text = '';
  try {
    const produced = fs.readdirSync(outDir).find((f) => f.endsWith('.txt'));
    if (produced) text = fs.readFileSync(path.join(outDir, produced), 'utf8').trim();
  } catch { /* ignore */ }
  try { fs.rmSync(outDir, { recursive: true, force: true }); } catch {}
  if (!text) throw new Error(`Whisper produced no transcript. ${(r.stderr || '').slice(0, 400)}`);
  return text;
}

// ---------- analysis (headless Claude) ----------
function buildPrompt(transcript, meta) {
  let framework = '';
  try { framework = fs.readFileSync(FRAMEWORK_FILE, 'utf8'); } catch {}
  let userPrompt = '';
  try { userPrompt = fs.readFileSync(PROMPT_FILE, 'utf8'); } catch {}
  const metaLines = [];
  if (meta.rep) metaLines.push(`Rep: ${meta.rep}`);
  if (meta.prospect) metaLines.push(`Prospect/company: ${meta.prospect}`);
  if (meta.callType) metaLines.push(`Call type: ${meta.callType}`);

  return `You are a Next Level Pros sales coach. Analyze the sales call transcript below and produce a structured coaching report.

# Coaching framework (structure + scoring)
${framework}

# The user's coaching prompt (voice + emphasis — follow this for tone)
${userPrompt}

# Call metadata
${metaLines.join('\n') || '(none provided — infer rep/prospect from the transcript if possible)'}

# Transcript
"""
${transcript}
"""

# Output
Return ONLY a single JSON object, no markdown, no code fences, no commentary before or after.
Match EXACTLY this schema and key names (use the six stage keys shown):
${REPORT_SCHEMA_HINT}

Rules:
- overall.score and each stages[].score are 0-10 (one decimal allowed on overall).
- Include the FULL transcript in "transcript" as speaker-labeled turns; only add an "annotation" to turns that deserve a coaching note (type is good, warning, or miss).
- Be specific and quote the transcript. Honest coaching, not flattery.
- Output valid JSON only.`;
}

function extractJSON(text) {
  if (!text) return null;
  let t = text.trim();
  // strip code fences if present
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  // otherwise slice from first { to last }
  if (t[0] !== '{') {
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) t = t.slice(a, b + 1);
  }
  try { return JSON.parse(t); } catch { return null; }
}

async function runClaude(prompt) {
  if (!which(CLAUDE_BIN)) { const e = new Error('NO_CLAUDE'); e.code = 'NO_CLAUDE'; throw e; }
  const args = ['-p', '--output-format', 'json'];
  if (CLAUDE_MODEL) args.push('--model', CLAUDE_MODEL);
  const r = await run(CLAUDE_BIN, args, { input: prompt, timeoutMs: ANALYZE_TIMEOUT_MS });
  if (r.spawnError) { const e = new Error('NO_CLAUDE'); e.code = 'NO_CLAUDE'; throw e; }
  if (r.timedOut) throw new Error('Claude analysis timed out.');
  if (r.code !== 0) throw new Error(`Claude exited ${r.code}: ${(r.stderr || '').slice(0, 400)}`);
  // claude --output-format json returns an envelope { type, result, is_error, ... }
  let resultText = r.stdout;
  try {
    const env = JSON.parse(r.stdout);
    if (env && typeof env.result === 'string') resultText = env.result;
    if (env && env.is_error) throw new Error(`Claude reported an error: ${String(env.result || '').slice(0, 400)}`);
  } catch (e) {
    if (e && /reported an error/.test(e.message)) throw e;
    // stdout wasn't the envelope; fall through and try to parse it directly
  }
  const report = extractJSON(resultText);
  if (!report) throw new Error('Claude did not return valid JSON.');
  return report;
}

function saveToInbox(name, buf) {
  ensureDirs();
  const safe = String(name || 'transcript.txt').replace(/[^A-Za-z0-9._-]+/g, '_');
  const dest = path.join(INBOX_DIR, `${Date.now()}-${safe}`);
  fs.writeFileSync(dest, buf);
  return dest;
}

async function analyze({ transcript, filePath, sourceName, rep, prospect, callType }) {
  ensureDirs();
  // 1. resolve transcript text
  let text = (transcript || '').trim();
  let name = sourceName || prospect || 'call';
  if (!text && filePath) {
    const ext = path.extname(filePath).toLowerCase();
    name = sourceName || path.basename(filePath);
    if (TEXT_EXT.has(ext)) {
      text = fs.readFileSync(filePath, 'utf8').trim();
    } else if (AUDIO_EXT.has(ext)) {
      text = await transcribe(filePath); // may throw NO_TRANSCRIBER
    } else {
      // try as text anyway
      text = fs.readFileSync(filePath, 'utf8').trim();
    }
  }
  if (!text) throw new Error('No transcript text to analyze.');

  // 2. headless Claude
  const report = await runClaude(buildPrompt(text, { rep, prospect, callType }));

  // 3. normalize + persist
  report.id = safeId(report.id || '') || makeId(prospect || name);
  report.createdAt = report.createdAt || new Date().toISOString();
  if (rep && (!report.rep || report.rep === 'Unknown')) report.rep = rep;
  if (prospect && (!report.prospect || report.prospect === 'Unknown')) report.prospect = prospect;
  if (callType && !report.callType) report.callType = callType;

  const dest = path.join(REPORTS_DIR, `${report.id}.json`);
  fs.writeFileSync(dest, JSON.stringify(report, null, 2), 'utf8');
  return report.id;
}

// ---------- static ----------
function serveStatic(res, urlPath) {
  let rel = urlPath === '/' ? '/index.html' : urlPath;
  rel = decodeURIComponent(rel.split('?')[0]);
  const full = path.normalize(path.join(DASH_DIR, rel));
  if (!full.startsWith(path.normalize(DASH_DIR))) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

// ---------- router ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  try {
    if (p === '/api/reports' && req.method === 'GET') return sendJSON(res, 200, listReports());

    if (p.startsWith('/api/reports/') && req.method === 'GET') {
      const id = safeId(p.slice('/api/reports/'.length));
      if (!id) return sendJSON(res, 400, { error: 'bad id' });
      const file = path.join(REPORTS_DIR, `${id}.json`);
      if (!fs.existsSync(file)) return sendJSON(res, 404, { error: 'not found' });
      try { return sendJSON(res, 200, JSON.parse(fs.readFileSync(file, 'utf8'))); }
      catch { return sendJSON(res, 500, { error: 'report is not valid JSON' }); }
    }

    if (p === '/api/prompt' && req.method === 'GET') {
      let content = '';
      try { content = fs.readFileSync(PROMPT_FILE, 'utf8'); } catch { content = ''; }
      return sendJSON(res, 200, { content });
    }

    if (p === '/api/prompt' && req.method === 'PUT') {
      const raw = (await readBody(req)).toString('utf8');
      let content = raw;
      try { const parsed = JSON.parse(raw); if (parsed && typeof parsed.content === 'string') content = parsed.content; } catch {}
      ensureDirs();
      fs.writeFileSync(PROMPT_FILE, content, 'utf8');
      return sendJSON(res, 200, { ok: true, bytes: Buffer.byteLength(content) });
    }

    // capabilities — lets the UI show what's available
    if (p === '/api/capabilities' && req.method === 'GET') {
      return sendJSON(res, 200, {
        claude: which(CLAUDE_BIN),
        transcriber: !!process.env.NLP_TRANSCRIBE_CMD || which('whisper'),
      });
    }

    // upload a raw file (binary). ?name=<filename>
    if (p === '/api/upload' && req.method === 'POST') {
      ensureDirs();
      const name = (url.searchParams.get('name') || 'upload.bin').replace(/[^A-Za-z0-9._-]+/g, '_');
      const buf = await readBody(req, 600 * 1024 * 1024); // up to 600MB for audio/video
      const dest = path.join(UPLOADS_DIR, `${Date.now()}-${name}`);
      fs.writeFileSync(dest, buf);
      return sendJSON(res, 200, { filePath: dest, kind: AUDIO_EXT.has(path.extname(dest).toLowerCase()) ? 'media' : 'text' });
    }

    // run an analysis
    if (p === '/api/analyze' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req, 50 * 1024 * 1024)).toString('utf8') || '{}');
      try {
        const id = await analyze(body);
        return sendJSON(res, 200, { ok: true, id });
      } catch (e) {
        const code = e && e.code;
        // graceful fallbacks
        if (code === 'NO_CLAUDE') {
          let saved = null;
          if (body.transcript) saved = saveToInbox((body.sourceName || 'transcript') + '.txt', Buffer.from(body.transcript, 'utf8'));
          return sendJSON(res, 200, { ok: false, reason: 'no-claude', savedTo: saved,
            message: "The Claude CLI wasn't found, so the dashboard can't analyze on its own. Run /coach-call in Claude instead." });
        }
        if (code === 'NO_TRANSCRIBER') {
          return sendJSON(res, 200, { ok: false, reason: 'no-transcriber',
            message: "No transcriber found. Install Whisper (brew install ffmpeg && pip install -U openai-whisper), set NLP_TRANSCRIBE_CMD, or paste a text transcript." });
        }
        return sendJSON(res, 200, { ok: false, reason: 'error', message: String(e && e.message || e) });
      }
    }

    if (p === '/api/health' && req.method === 'GET') return sendJSON(res, 200, { ok: true, dataDir: DATA_DIR });

    if (req.method === 'GET') return serveStatic(res, p);
    res.writeHead(405); res.end('Method not allowed');
  } catch (err) {
    sendJSON(res, 500, { error: String(err && err.message ? err.message : err) });
  }
});

ensureDirs();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') { console.log(`nlp-sales-coach: server already running on port ${PORT}`); process.exit(0); }
  console.error('nlp-sales-coach server error:', err); process.exit(1);
});

// analysis requests can run for minutes (transcription + Claude); don't time them out
server.requestTimeout = 0;
server.keepAliveTimeout = 0;

server.listen(PORT, '127.0.0.1', () => {
  console.log(`nlp-sales-coach: dashboard on http://localhost:${PORT}`);
  console.log(`nlp-sales-coach: data dir ${DATA_DIR}`);
});

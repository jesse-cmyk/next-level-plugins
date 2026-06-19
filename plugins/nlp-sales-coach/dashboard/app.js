'use strict';

// ---------- state ----------
const state = {
  reports: [],
  view: 'report', // 'report' | 'prompt' | 'new'
  reportId: null,
  report: null,
  tab: 'scorecard',
  caps: { claude: true, transcriber: false },
  busy: false,
  pendingFile: null, // File object selected for upload
};

const AUDIO_RE = /\.(mp3|m4a|wav|aac|flac|ogg|opus|mp4|mov|m4v|webm|mkv|avi)$/i;

// ---------- helpers ----------
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function scoreColor(score) {
  const s = Number(score);
  if (isNaN(s)) return 'var(--text-tertiary)';
  if (s >= 8) return 'var(--good)';
  if (s >= 5) return 'var(--warning)';
  return 'var(--miss)';
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return esc(iso);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

async function api(path, opts) {
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error('request failed: ' + res.status);
  return res.json();
}

// ---------- data ----------
async function loadReports() {
  try {
    state.reports = await api('/api/reports');
  } catch {
    state.reports = [];
  }
}

async function loadReport(id) {
  state.report = await api('/api/reports/' + encodeURIComponent(id));
  state.reportId = id;
  state.view = 'report';
  state.tab = 'scorecard';
}

async function loadCaps() {
  try { state.caps = await api('/api/capabilities'); } catch { /* keep defaults */ }
}

// ---------- sidebar ----------
function renderHistory() {
  const el = document.getElementById('history');
  if (!state.reports.length) {
    el.innerHTML = '<div class="history-empty">No coached calls yet.<br>Hit <strong>+ New analysis</strong> above, or run <code>/coach-call</code> in Claude.</div>';
    return;
  }
  el.innerHTML = state.reports.map((r) => {
    const score = r.overall && r.overall.score != null ? r.overall.score : '–';
    const active = r.id === state.reportId && state.view === 'report' ? ' active' : '';
    return `
      <div class="report-item${active}" data-id="${esc(r.id)}">
        <div class="score-chip" style="background:${scoreColor(r.overall && r.overall.score)}">${esc(score)}</div>
        <div class="report-meta">
          <div class="title">${esc(r.prospect || 'Unknown')}</div>
          <div class="sub">${esc(r.callType || '')}${r.callType && r.createdAt ? ' · ' : ''}${esc(fmtDate(r.createdAt))}</div>
        </div>
      </div>`;
  }).join('');

  el.querySelectorAll('.report-item').forEach((node) => {
    node.addEventListener('click', async () => {
      await loadReport(node.dataset.id);
      render();
    });
  });

  document.getElementById('nav-prompt').classList.toggle('active', state.view === 'prompt');
}

// ---------- report tabs ----------
function renderScorecard(r) {
  const stages = Array.isArray(r.stages) ? r.stages : [];
  return stages.map((s) => {
    const worked = (s.whatWorked || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">—</li>';
    const fix = (s.whatToFix || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">—</li>';
    const quotes = (s.quotes || []).map((q) => `
      <div class="quote">
        <span class="speaker">${esc(q.speaker || '')}:</span> ${esc(q.text || '')}
        ${q.note ? `<span class="note">${esc(q.note)}</span>` : ''}
      </div>`).join('');
    const pct = Math.max(0, Math.min(100, (Number(s.score) || 0) * 10));
    return `
      <div class="card">
        <div class="stage-head">
          <span class="label">${esc(s.label || s.key || 'Stage')}</span>
          <span class="score" style="color:${scoreColor(s.score)}">${esc(s.score)}/10</span>
        </div>
        <div class="bar"><span style="width:${pct}%;background:${scoreColor(s.score)}"></span></div>
        <div class="cols">
          <div class="col"><h4>What worked</h4><ul>${worked}</ul></div>
          <div class="col"><h4>What to fix</h4><ul>${fix}</ul></div>
        </div>
        ${quotes ? `<div class="quotes">${quotes}</div>` : ''}
      </div>`;
  }).join('') || '<div class="card">No stage scores in this report.</div>';
}

function renderTranscript(r) {
  const turns = Array.isArray(r.transcript) ? r.transcript : [];
  if (!turns.length) return '<div class="card">No transcript saved for this call.</div>';
  return '<div class="card">' + turns.map((t) => {
    const isRep = /rep/i.test(t.speaker || '');
    const ann = t.annotation && t.annotation.note
      ? `<div class="annotation ${esc(t.annotation.type || 'good')}"><span class="tag">${esc(t.annotation.type || '')}</span>${esc(t.annotation.note)}</div>`
      : '';
    return `
      <div class="turn ${isRep ? 'rep' : 'prospect'}">
        <div class="speaker">${esc(t.speaker || '')}</div>
        <div class="bubble">${esc(t.text || '')}</div>
        ${ann ? '<div>' + ann + '</div>' : ''}
      </div>`;
  }).join('') + '</div>';
}

function renderRewrites(r) {
  const rw = Array.isArray(r.rewrites) ? r.rewrites : [];
  if (!rw.length) return '<div class="card">No rewrites for this call.</div>';
  return rw.map((x) => `
    <div class="card rewrite">
      ${x.moment ? `<div class="moment">${esc(x.moment)}</div>` : ''}
      <div class="said"><span class="line-label">What was said</span>${esc(x.said || '')}</div>
      <div class="better"><span class="line-label">Say this instead</span>${esc(x.better || '')}</div>
      ${x.why ? `<div class="why">${esc(x.why)}</div>` : ''}
    </div>`).join('');
}

function renderDrills(r) {
  const drills = Array.isArray(r.drills) ? r.drills : [];
  const steps = Array.isArray(r.nextSteps) ? r.nextSteps : [];
  let html = '';
  if (drills.length) {
    html += '<div class="card list-card"><h3>Drills</h3>' + drills.map((d) => `
      <div class="drill">
        <div class="title">${esc(d.title || '')}</div>
        <div class="how">${esc(d.how || '')}</div>
      </div>`).join('') + '</div>';
  }
  if (steps.length) {
    html += '<div class="card list-card"><h3>Next steps</h3><ul>' +
      steps.map((s) => `<li>${esc(s)}</li>`).join('') + '</ul></div>';
  }
  return html || '<div class="card">No drills or next steps for this call.</div>';
}

function renderReportView() {
  const r = state.report;
  if (!r) return placeholder();
  const tabs = [
    ['scorecard', 'Scorecard'],
    ['transcript', 'Transcript'],
    ['rewrites', 'Rewrites'],
    ['drills', 'Drills & next steps'],
  ];
  const overall = r.overall || {};
  let body = '';
  if (state.tab === 'scorecard') body = renderScorecard(r);
  else if (state.tab === 'transcript') body = renderTranscript(r);
  else if (state.tab === 'rewrites') body = renderRewrites(r);
  else body = renderDrills(r);

  return `
    <div class="report-header">
      <div class="who">${esc(r.prospect || 'Unknown')}</div>
      <div class="when">${esc(r.rep ? 'Rep: ' + r.rep + ' · ' : '')}${esc(r.callType || '')}${r.callType ? ' · ' : ''}${esc(fmtDate(r.createdAt))}</div>
      <div class="summary">
        <div class="overall-badge" style="background:${scoreColor(overall.score)}">
          <span class="num">${esc(overall.score != null ? overall.score : '–')}</span>
          <span class="max">/ 10</span>
        </div>
        <div>
          <div class="verdict">${esc(overall.verdict || '')}</div>
          <div class="desc">${esc(r.summary || '')}</div>
        </div>
      </div>
    </div>
    <div class="tabs">
      ${tabs.map(([k, label]) => `<button class="tab ${state.tab === k ? 'active' : ''}" data-tab="${k}">${label}</button>`).join('')}
    </div>
    <div id="tab-body">${body}</div>`;
}

function placeholder() {
  return `
    <div class="placeholder">
      <h2>No call selected</h2>
      <p>Pick a call from the left, hit <strong>+ New analysis</strong>, or run <code>/coach-call</code> in Claude.</p>
    </div>`;
}

// ---------- prompt editor ----------
async function renderPromptView() {
  let content = '';
  try { content = (await api('/api/prompt')).content || ''; } catch { content = ''; }
  return `
    <div class="prompt-editor">
      <h2>Coaching prompt</h2>
      <p class="hint">This controls the voice and emphasis of your coaching. Changes apply the next time you run <code>/coach-call</code>.</p>
      <textarea id="prompt-text" spellcheck="false">${esc(content)}</textarea>
      <div class="prompt-bar">
        <button class="btn" id="save-prompt">Save</button>
        <button class="btn secondary" id="reload-prompt">Reload</button>
        <span class="save-status" id="save-status"></span>
      </div>
    </div>`;
}

// ---------- new analysis ----------
function renderNewView() {
  const noClaude = !state.caps.claude;
  const noTranscriber = !state.caps.transcriber;
  return `
    <div class="new-analysis">
      <h2>New analysis</h2>
      <p class="hint">Drop a call transcript or recording, or paste the transcript text. Claude will coach it against your framework and prompt.</p>

      ${noClaude ? `<div class="banner warn">The Claude CLI wasn't found on this machine, so the dashboard can't analyze on its own. You can still drop a file or paste here — it'll be saved, and you run <code>/coach-call</code> in Claude to analyze it.</div>` : ''}

      <div class="dropzone" id="dropzone">
        <div class="dz-inner">
          <strong>Drop a file here</strong>
          <span>transcript (.txt, .md, .vtt, .srt) or recording (.mp3, .m4a, .wav, .mp4, .mov…)</span>
          <button class="btn secondary" id="pick-file" type="button">Choose file</button>
          <input type="file" id="file-input" hidden accept=".txt,.md,.markdown,.vtt,.srt,.text,.mp3,.m4a,.wav,.aac,.flac,.ogg,.opus,.mp4,.mov,.m4v,.webm,.mkv,.avi" />
          <div class="file-chosen" id="file-chosen"></div>
        </div>
      </div>
      ${noTranscriber ? `<div class="banner subtle">No transcriber detected, so audio/video needs setup (Whisper) — text transcripts work now. <a href="#" id="why-transcriber">Why?</a></div>` : ''}

      <div class="or">or paste a transcript</div>
      <textarea id="paste-text" class="paste" placeholder="Rep: Thanks for hopping on...\nProspect: No problem..." spellcheck="false"></textarea>

      <div class="meta-row">
        <label>Rep <input type="text" id="m-rep" placeholder="optional" /></label>
        <label>Prospect / company <input type="text" id="m-prospect" placeholder="optional" /></label>
        <label>Call type <input type="text" id="m-calltype" placeholder="e.g. in-home close" /></label>
      </div>

      <div class="prompt-bar">
        <button class="btn" id="run-analyze">Run analysis</button>
        <span class="save-status" id="analyze-status"></span>
      </div>
    </div>`;
}

function setBusy(on, msg) {
  state.busy = on;
  const btn = document.getElementById('run-analyze');
  const status = document.getElementById('analyze-status');
  if (btn) btn.disabled = on;
  if (status) { status.textContent = msg || ''; status.className = 'save-status'; }
}

function wireNew() {
  const dz = document.getElementById('dropzone');
  const input = document.getElementById('file-input');
  const chosen = document.getElementById('file-chosen');
  const status = document.getElementById('analyze-status');

  function showChosen(file) {
    state.pendingFile = file;
    chosen.textContent = file ? `Selected: ${file.name}` : '';
  }

  document.getElementById('pick-file').addEventListener('click', () => input.click());
  input.addEventListener('change', () => showChosen(input.files[0] || null));

  ['dragover', 'dragenter'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => { if (e.dataTransfer.files && e.dataTransfer.files[0]) showChosen(e.dataTransfer.files[0]); });

  const why = document.getElementById('why-transcriber');
  if (why) why.addEventListener('click', (e) => { e.preventDefault(); alert('Audio/video is transcribed locally with Whisper.\n\nInstall it once:\n  brew install ffmpeg\n  pip install -U openai-whisper\n\nOr set NLP_TRANSCRIBE_CMD to your own transcriber. Text transcripts need none of this.'); });

  document.getElementById('run-analyze').addEventListener('click', runAnalysis);
}

async function readFileText(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = reject;
    fr.readAsText(file);
  });
}

async function runAnalysis() {
  if (state.busy) return;
  const paste = (document.getElementById('paste-text').value || '').trim();
  const rep = document.getElementById('m-rep').value.trim();
  const prospect = document.getElementById('m-prospect').value.trim();
  const callType = document.getElementById('m-calltype').value.trim();
  const file = state.pendingFile;
  const status = document.getElementById('analyze-status');

  if (!file && !paste) { status.textContent = 'Add a file or paste a transcript first.'; return; }

  try {
    let payload = { rep, prospect, callType };
    if (file) {
      const isMedia = AUDIO_RE.test(file.name);
      if (isMedia) {
        setBusy(true, 'Uploading recording…');
        const up = await api('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file });
        payload.filePath = up.filePath;
        payload.sourceName = file.name;
        setBusy(true, 'Transcribing and coaching… this can take a few minutes for audio.');
      } else {
        setBusy(true, 'Reading transcript…');
        payload.transcript = await readFileText(file);
        payload.sourceName = file.name;
        setBusy(true, 'Coaching your call… this runs Claude and can take up to a minute.');
      }
    } else {
      payload.transcript = paste;
      setBusy(true, 'Coaching your call… this runs Claude and can take up to a minute.');
    }

    const res = await api('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok && res.id) {
      state.pendingFile = null;
      await loadReports();
      await loadReport(res.id);
      await render();
      return;
    }
    // graceful failures
    setBusy(false, '');
    status.textContent = res.message || 'Analysis could not complete.';
    status.className = 'save-status warn-text';
  } catch (e) {
    setBusy(false, '');
    status.textContent = 'Something went wrong: ' + (e && e.message ? e.message : e);
    status.className = 'save-status warn-text';
  }
}

// ---------- render ----------
async function render() {
  renderHistory();
  const main = document.getElementById('main');

  if (state.view === 'new') {
    main.innerHTML = renderNewView();
    wireNew();
    return;
  }

  if (state.view === 'prompt') {
    main.innerHTML = await renderPromptView();
    wirePrompt();
    return;
  }

  main.innerHTML = renderReportView();

  // wire tabs
  main.querySelectorAll('.tab').forEach((t) => {
    t.addEventListener('click', () => {
      state.tab = t.dataset.tab;
      render();
    });
  });
}

function wirePrompt() {
  const ta = document.getElementById('prompt-text');
  const status = document.getElementById('save-status');
  document.getElementById('save-prompt').addEventListener('click', async () => {
    status.textContent = 'Saving…';
    status.className = 'save-status';
    try {
      await api('/api/prompt', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: ta.value }),
      });
      status.textContent = 'Saved. Applies on your next /coach-call.';
      status.className = 'save-status ok';
    } catch {
      status.textContent = 'Could not save.';
      status.className = 'save-status';
    }
  });
  document.getElementById('reload-prompt').addEventListener('click', async () => {
    try { ta.value = (await api('/api/prompt')).content || ''; status.textContent = ''; } catch {}
  });
}

// ---------- init ----------
async function init() {
  document.getElementById('nav-prompt').addEventListener('click', async () => {
    state.view = 'prompt';
    await render();
  });
  document.getElementById('nav-new').addEventListener('click', async () => {
    state.view = 'new';
    await render();
  });

  await Promise.all([loadReports(), loadCaps()]);

  const params = new URLSearchParams(location.search);
  const wanted = params.get('report');
  const pick = wanted || (state.reports[0] && state.reports[0].id);
  if (pick) {
    try { await loadReport(pick); } catch { state.report = null; }
  }
  await render();
}

init();

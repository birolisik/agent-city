// Agent City server. No packages, only Node.js 18+. Listens on 127.0.0.1 only.
// Serves the built page (dist/) and config/, stores saves/, and relays Claude Code hook events
// (POST /api/event) to the page (GET /api/live, server-sent events).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { findClaude, runChat } from './claude-cli.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const CONFIG = path.join(ROOT, 'config');
const SAVES = path.join(ROOT, 'saves');
fs.mkdirSync(SAVES, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
};

function readSettings() {
  try { return JSON.parse(fs.readFileSync(path.join(CONFIG, 'settings.json'), 'utf8')); } catch { return {}; }
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit = 5_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Gövde çok büyük')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeName(s) { return String(s || 'kayit').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'kayit'; }

function serveFile(res, base, rel) {
  const full = path.normalize(path.join(base, rel));
  if (!full.startsWith(base + path.sep)) return send(res, 403, 'Yasak', 'text/plain; charset=utf-8');
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Bulunamadı', 'text/plain; charset=utf-8');
    const type = MIME[path.extname(full).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    fs.createReadStream(full).pipe(res);
  });
}

async function handleLLM(req, res) {
  const cfg = readSettings().llm || {};
  if (!cfg.enabled) return send(res, 200, { metin: null, neden: 'LLM kapalı' });
  try {
    const { istem } = JSON.parse(await readBody(req, 20_000));
    const headers = { 'Content-Type': 'application/json' };
    const key = cfg.apiKeyEnv ? process.env[cfg.apiKeyEnv] : null; // the key never lives in a file
    if (key) headers.Authorization = `Bearer ${key}`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs || 8000);
    const r = await fetch(cfg.endpoint, {
      method: 'POST', headers, signal: ctl.signal,
      body: JSON.stringify({
        model: cfg.model, max_tokens: 80, temperature: 0.9,
        messages: [
          { role: 'system', content: 'Bir ofis simülasyonundaki karakterin tek cümlelik, doğal, kısa Türkçe repliğini yaz. Tırnak ve açıklama ekleme.' },
          { role: 'user', content: String(istem).slice(0, 600) },
        ],
      }),
    });
    clearTimeout(timer);
    const j = await r.json();
    const metin = j?.choices?.[0]?.message?.content?.trim() || null;
    send(res, 200, { metin });
  } catch (e) {
    send(res, 200, { metin: null, neden: String(e.message || e) });
  }
}

// ---------- Claude Code → city ----------
// Only the agent name, a short task title and the kind of tool leave this function.
// Prompts, file names, file contents, commands and answers are dropped here.
const KIND = { Read: 'read', NotebookRead: 'read', Write: 'write', Edit: 'write', MultiEdit: 'write', NotebookEdit: 'write', Glob: 'search', Grep: 'search', Bash: 'run', PowerShell: 'run', WebFetch: 'web', WebSearch: 'web' };
const STALE_MS = 30 * 60_000;
const clients = new Set(); const active = new Map(); const titles = new Map(); let seen = false;
const clean = (s, n = 70) => String(s ?? '').replace(/[<>&"'`\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const emit = (ev) => { const m = `data: ${JSON.stringify(ev)}\n\n`; for (const c of clients) c.write(m); };
const pub = ({ id, agent, title }) => ({ id, agent, title });
function endAgent(id) { if (active.delete(id)) emit({ type: 'stop', id }); }

function onHook(h) {
  const sid = clean(h.session_id, 80), id = h.agent_id ? `${sid}:${clean(h.agent_id, 80)}` : null;
  seen = true;
  if (id && active.has(id)) active.get(id).at = Date.now();
  switch (h.hook_event_name) {
    case 'UserPromptSubmit': return emit({ type: 'prompt' });
    case 'PreToolUse': {
      if (h.tool_name === 'Agent' || h.tool_name === 'Task') { // the title arrives here, the start event has none
        const k = `${sid}|${clean(h.tool_input?.subagent_type || 'general-purpose')}`;
        const q = titles.get(k) || []; q.push(clean(h.tool_input?.description)); titles.set(k, q.slice(-20)); return;
      }
      return emit({ type: 'tool', id, act: KIND[h.tool_name] || 'other' });
    }
    case 'SubagentStart': {
      const agent = clean(h.agent_type); if (!id || !agent || active.has(id)) return;
      const a = { id, sid, agent, title: titles.get(`${sid}|${agent}`)?.shift() || '', at: Date.now() };
      active.set(id, a); return emit({ type: 'start', ...pub(a) });
    }
    case 'SubagentStop': return endAgent(id);
    case 'PermissionRequest': return emit({ type: 'waiting' });
    case 'Stop': if (![...active.values()].some((a) => a.sid === sid)) emit({ type: 'finish' }); return;
    case 'SessionEnd':
      for (const a of [...active.values()]) if (a.sid === sid) endAgent(a.id);
      for (const k of titles.keys()) if (k.startsWith(sid + '|')) titles.delete(k);
  }
}
setInterval(() => { for (const a of [...active.values()]) if (Date.now() - a.at > STALE_MS) endAgent(a.id); for (const c of clients) c.write(': ping\n\n'); }, 20_000).unref();

// ---------- city chat → Claude Code (off unless turned on with: node setup.mjs --chat on) ----------
// Read from disk each time, and only setup.mjs writes it: the page itself can never turn this on.
const chatOn = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'local.json'), 'utf8')).chat === true; } catch { return false; } };
let job = null, chatSession = null;
function startChat(text) {
  const bin = findClaude(); if (!bin) return 'missing';
  const j = job = runChat({ bin, root: ROOT, text, sessionId: chatSession });
  emit({ type: 'chat', state: 'start' });
  j.done.then((r) => {
    job = null; chatSession = r.ok ? r.sessionId : null;
    emit(r.ok ? { type: 'chat', state: 'done', text: r.text.slice(0, 3000) } : { type: 'chat', state: 'error', reason: j.stopped ? 'stopped' : r.reason });
  });
  return null;
}
process.on('exit', () => job?.stop());
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

// Other websites must not reach this server through the browser (DNS rebinding, cross-site POST).
const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
function trusted(req) {
  if (!LOCAL.test(req.headers.host || '')) return false;
  const o = req.headers.origin; if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname);
    if (!trusted(req)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');

    if (p === '/api/event' && req.method === 'POST') {
      if (!/^application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, '');
      try { onHook(JSON.parse(await readBody(req, 50_000_000))); } catch { /* a broken event must never disturb Claude */ }
      res.writeHead(200); return res.end(); // empty body: the hook changes nothing in Claude Code
    }
    if (p === '/api/chat' && req.method === 'GET') return send(res, 200, { on: chatOn(), busy: !!job });
    if (p === '/api/chat' && req.method === 'POST') {
      if (!req.headers.origin || !/^application\/json/i.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'forbidden' });
      if (!chatOn()) return send(res, 403, { error: 'off' });
      let b; try { b = JSON.parse(await readBody(req, 50_000)); } catch { return send(res, 400, { error: 'bad' }); }
      if (b.stop === true) { if (job) { job.stopped = true; job.stop(); } return send(res, 200, { ok: true }); }
      const text = typeof b.text === 'string' ? b.text.trim().slice(0, 4000) : '';
      if (!text) return send(res, 400, { error: 'bad' });
      if (job) return send(res, 409, { error: 'busy' });
      const error = startChat(text);
      return error ? send(res, 503, { error }) : send(res, 202, { ok: true });
    }
    if (p === '/api/live') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ type: 'snapshot', seen, active: [...active.values()].map(pub) })}\n\n`);
      clients.add(res); req.on('close', () => clients.delete(res)); return;
    }

    if (p === '/api/settings') {
      const s = readSettings();
      if (s.llm) { s.llm = { enabled: !!s.llm.enabled }; } // anahtar/adres tarayıcıya gitmez
      return send(res, 200, s);
    }
    if (p === '/api/saves' && req.method === 'GET') {
      const list = fs.readdirSync(SAVES).filter((f) => f.endsWith('.json')).map((f) => ({ ad: f.slice(0, -5), zaman: fs.statSync(path.join(SAVES, f)).mtimeMs }));
      return send(res, 200, list.sort((a, b) => b.zaman - a.zaman));
    }
    if (p === '/api/save' && req.method === 'POST') {
      const ad = safeName(url.searchParams.get('name'));
      const body = await readBody(req);
      JSON.parse(body); // geçerli JSON mu
      fs.writeFileSync(path.join(SAVES, ad + '.json'), body);
      return send(res, 200, { ok: true, ad });
    }
    if (p === '/api/load' && req.method === 'GET') {
      const f = path.join(SAVES, safeName(url.searchParams.get('name')) + '.json');
      if (!fs.existsSync(f)) return send(res, 404, { hata: 'Kayıt yok' });
      return send(res, 200, fs.readFileSync(f, 'utf8'));
    }
    if (p === '/api/llm' && req.method === 'POST') return handleLLM(req, res);

    if (p.startsWith('/config/')) return serveFile(res, CONFIG, p.slice('/config/'.length));
    return serveFile(res, DIST, p === '/' ? 'index.html' : p.slice(1));
  } catch (e) {
    send(res, 500, { hata: String(e.message || e) });
  }
});

// The port is fixed because .claude/settings.json sends the events to it. Change both together.
const port = Number(process.env.PORT) || 4747;
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  Port ${port} is in use. Agent City may already be open: http://localhost:${port}\n` : `Server error: ${e.message}`);
  process.exit(1);
});
function listen() {
  server.listen(port, '127.0.0.1', () => {
    const adres = `http://localhost:${port}`;
    console.log(`\n  Agent City  →  ${adres}\n  Now open this folder in Claude Code and give it a job. Stop with Ctrl+C.\n`);
    if (!process.argv.includes('--no-open')) {
      const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find((f) => { try { return fs.existsSync(f); } catch { return false; } });
      const cmd = process.platform === 'win32' ? (edge ? `start "" "${edge}" "${adres}"` : `start "" "${adres}"`) : process.platform === 'darwin' ? `open "${adres}"` : `xdg-open "${adres}"`;
      exec(cmd, () => {});
    }
  });
}
if (!fs.existsSync(path.join(DIST, 'index.html'))) console.warn('dist/index.html is missing. Run: npm ci --ignore-scripts && npm run build');
listen();

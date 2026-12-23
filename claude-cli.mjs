// Finds Claude Code on this computer and runs one job from the city's chat box.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

export function findClaude() {
  if (process.env.CLAUDE_BIN) return isFile(process.env.CLAUDE_BIN) ? process.env.CLAUDE_BIN : null;
  const win = process.platform === 'win32';
  const dirs = [...(process.env.PATH || '').split(path.delimiter), path.join(os.homedir(), '.local', 'bin')].filter(path.isAbsolute);
  for (const d of dirs) {
    const f = path.join(d, win ? 'claude.exe' : 'claude'); if (isFile(f)) return f;
    if (win && isFile(path.join(d, 'claude.cmd'))) { // npm install: use the real program, never a shell
      const pkg = path.join(d, 'node_modules', '@anthropic-ai', 'claude-code');
      for (const g of [path.join(pkg, 'bin', 'claude.exe'), path.join(pkg, 'cli.js')]) if (isFile(g)) return g;
    }
  }
  return null;
}
const command = (bin, args) => (/\.m?js$/.test(bin) ? [process.execPath, [bin, ...args]] : [bin, args]);

export function isLoggedIn(bin) {
  const [cmd, args] = command(bin, ['auth', 'status']);
  return spawnSync(cmd, args, { stdio: 'ignore', timeout: 20_000, windowsHide: true }).status === 0;
}

const NOTE = 'This message comes from the chat box inside Agent City. You can create and edit files only under work/ and you cannot run commands. If a job needs more, say it must be done in a normal Claude Code session. Run agents in the foreground and wait for them. Answer in plain text without Markdown, at most 4 short sentences, in the language of the message.';

// No personal settings, no MCP servers, everything that is not allowed in chat-permissions.json is denied.
export function chatArgs(root, sessionId) {
  const a = ['-p', '--output-format', 'json', '--setting-sources', 'project', '--settings', path.join(root, 'config', 'chat-permissions.json'),
    '--strict-mcp-config', '--permission-mode', 'dontAsk', '--max-turns', '60', '--append-system-prompt', NOTE];
  if (sessionId) a.push('--resume', sessionId);
  return a;
}

// The message goes in through stdin, so it can never become a command or an option.
export function runChat({ bin, root, text, sessionId, timeoutMs = 20 * 60_000 }) {
  const [cmd, args] = command(bin, chatArgs(root, sessionId));
  const child = spawn(cmd, args, { cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = '', timedOut = false;
  child.stdout.setEncoding('utf8').on('data', (c) => { if (out.length < 5_000_000) out += c; });
  child.stderr.setEncoding('utf8').on('data', (c) => { if (err.length < 20_000) err += c; });
  child.stdin.on('error', () => {}); child.stdin.end(text);
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  const done = new Promise((resolve) => {
    child.on('error', () => { clearTimeout(timer); resolve({ ok: false, reason: 'start' }); });
    child.on('close', () => {
      clearTimeout(timer);
      if (timedOut) return resolve({ ok: false, reason: 'timeout' });
      let r = null; try { r = JSON.parse(out); if (Array.isArray(r)) r = r.findLast((x) => x.type === 'result'); } catch { /* not JSON */ }
      const text = String(r?.result ?? '').trim();
      if (r && !r.is_error && text) return resolve({ ok: true, text, sessionId: r.session_id || null });
      resolve({ ok: false, reason: /authenticat|log ?in|oauth/i.test(`${text} ${err} ${r ? '' : out}`) ? 'login' : 'failed' });
    });
  });
  return { done, stop: () => child.kill() };
}

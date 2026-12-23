import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 4799, BASE = `http://127.0.0.1:${PORT}`;
// The tests run on a copy, so they never touch your own config/ or work/.
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-city-'));
for (const f of ['server.js', 'claude-cli.mjs', 'package.json', 'config']) fs.cpSync(f, path.join(DIR, f), { recursive: true });
const LOCAL = path.join(DIR, 'config', 'local.json'), FAKE = path.join(DIR, 'fake.mjs');
fs.rmSync(LOCAL, { force: true });
fs.writeFileSync(FAKE, `
let text = ''; for await (const c of process.stdin) text += c;
const out = (o) => console.log(JSON.stringify({ type: 'result', session_id: 'S-1', is_error: false, ...o }));
if (text === 'slow') setTimeout(() => out({ result: 'late' }), 8000);
else if (text === 'login') { out({ is_error: true, result: 'Failed to authenticate. Please run /login' }); process.exitCode = 1; }
else out({ result: JSON.stringify({ text, args: process.argv.slice(2) }) });
`);
let proc;
before(async () => {
  proc = spawn(process.execPath, ['server.js', '--no-open'], { cwd: DIR, env: { ...process.env, PORT: String(PORT), CLAUDE_BIN: FAKE }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
});
after(async () => { proc.kill(); await new Promise((r) => setTimeout(r, 300)); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* Windows may still hold it */ } });

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const hook = (o, headers = {}) => fetch(`${BASE}/api/event`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify({ session_id: 's1', ...o }),
});
const rawStatus = (path, headers = {}) => new Promise((ok, no) => {
  http.get({ host: '127.0.0.1', port: PORT, path, headers }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no);
});
async function listen() {
  const events = [];
  const req = http.get(`${BASE}/api/live`, (res) => {
    let buf = ''; res.setEncoding('utf8');
    res.on('data', (c) => {
      buf += c; let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const m = buf.slice(0, i); buf = buf.slice(i + 2);
        if (m.startsWith('data: ')) events.push(JSON.parse(m.slice(6)));
      }
    });
    res.on('error', () => {});
  });
  req.on('error', () => {});
  await wait();
  return { events, close: () => req.destroy() };
}

test('a job goes from start to finish, and private data never reaches the page', async () => {
  const l = await listen();
  await hook({ hook_event_name: 'UserPromptSubmit', prompt: 'SECRET prompt' });
  await hook({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'burak', description: 'Build <b>page</b>', prompt: 'SECRET task' } });
  await hook({ hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'burak' });
  const r = await hook({ hook_event_name: 'PreToolUse', agent_id: 'a1', agent_type: 'burak', tool_name: 'Write', tool_input: { file_path: '/SECRET/x', content: 'SECRET' } });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '');
  await hook({ hook_event_name: 'Stop' }); // an agent is still running, so this is not the end
  await hook({ hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'burak', last_assistant_message: 'SECRET answer' });
  await hook({ hook_event_name: 'Stop' });
  await wait(); l.close();
  assert.deepEqual(l.events.map((e) => e.type), ['snapshot', 'prompt', 'start', 'tool', 'stop', 'finish']);
  assert.equal(l.events[2].agent, 'burak');
  assert.equal(l.events[2].title, 'Build b page /b');
  assert.equal(l.events[3].act, 'write');
  assert.ok(!JSON.stringify(l.events).includes('SECRET'));
});

test('a page opened later sees the running agents', async () => {
  await hook({ hook_event_name: 'SubagentStart', agent_id: 'a2', agent_type: 'selin' });
  const l = await listen(); l.close();
  assert.deepEqual(l.events[0].active.map((a) => a.agent), ['selin']);
  await hook({ hook_event_name: 'SessionEnd' });
});

test('internal agents without a type are ignored', async () => {
  const l = await listen();
  await hook({ hook_event_name: 'SubagentStop', agent_id: 'zz', agent_type: '' });
  await wait(); l.close();
  assert.equal(l.events.length, 1);
});

test('broken input does not disturb Claude', async () => {
  const r = await fetch(`${BASE}/api/event`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(r.status, 200);
});

test('other websites are refused', async () => {
  assert.equal((await hook({ hook_event_name: 'Stop' }, { Origin: 'https://other.example' })).status, 403);
  assert.equal(await rawStatus('/', { Host: 'other.example' }), 403);
  assert.equal((await fetch(`${BASE}/api/event`, { method: 'POST', body: '{}' })).status, 415);
});

test('files outside dist and config are not served', async () => {
  for (const p of ['/config/..%2fserver.js', '/..%2fpackage.json', '/config/..%2f..%2f']) {
    assert.notEqual(await rawStatus(p), 200);
  }
});

// ---------- chat box → Claude Code ----------
const chat = (body, headers = { Origin: BASE }) => fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const turn = (on) => fs.writeFileSync(LOCAL, JSON.stringify({ chat: on }));
async function until(l, state) {
  for (let i = 0; i < 60; i++) { const e = l.events.find((x) => x.type === 'chat' && x.state === state); if (e) return e; await wait(100); }
  throw new Error(`no ${state} event`);
}

test('chat is off by default and the page cannot turn it on', async () => {
  assert.equal((await chat({ text: 'hi' })).status, 403);
  assert.equal((await chat({ chat: true, on: true })).status, 403);
  assert.deepEqual(await (await fetch(`${BASE}/api/chat`)).json(), { on: false, busy: false });
});
test('a chat message reaches Claude as text, never as an option, with locked permissions', async () => {
  turn(true); const l = await listen(); const evil = '--dangerously-skip-permissions "; & calc $(id)';
  assert.equal((await chat({ text: evil })).status, 202);
  const got = JSON.parse((await until(l, 'done')).text); l.close();
  assert.equal(got.text, evil);
  assert.ok(!got.args.some((a) => /skip-permissions|calc/.test(a)));
  assert.equal(got.args[got.args.indexOf('--permission-mode') + 1], 'dontAsk');
  assert.equal(got.args[got.args.indexOf('--setting-sources') + 1], 'project');
  const rules = JSON.parse(fs.readFileSync(got.args[got.args.indexOf('--settings') + 1], 'utf8')).permissions;
  assert.deepEqual(rules.allow, ['Agent', 'Edit(work/**)']);
  for (const t of ['Bash', 'PowerShell', 'WebFetch', 'mcp__*']) assert.ok(rules.deny.includes(t));
});
test('the next message continues the same conversation', async () => {
  const l = await listen(); await chat({ text: 'again' });
  const { args } = JSON.parse((await until(l, 'done')).text); l.close();
  assert.equal(args[args.indexOf('--resume') + 1], 'S-1');
});
test('one job at a time, and it can be stopped', async () => {
  const l = await listen();
  assert.equal((await chat({ text: 'slow' })).status, 202);
  assert.equal((await chat({ text: 'second' })).status, 409);
  assert.equal((await chat({ stop: true })).status, 200);
  assert.equal((await until(l, 'error')).reason, 'stopped'); l.close();
});
test('a missing sign-in is reported', async () => {
  const l = await listen(); await chat({ text: 'login' });
  assert.equal((await until(l, 'error')).reason, 'login'); l.close();
});
test('other websites cannot start jobs', async () => {
  assert.equal((await chat({ text: 'x' }, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await chat({ text: 'x' }, {})).status, 403);
  assert.equal((await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { Origin: BASE, 'Content-Type': 'text/plain' }, body: '{"text":"x"}' })).status, 403);
  turn(false);
});

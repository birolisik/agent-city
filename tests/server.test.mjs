import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const PORT = 4799, BASE = `http://127.0.0.1:${PORT}`;
let proc;
before(async () => {
  proc = spawn(process.execPath, ['server.js', '--no-open'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
});
after(() => proc.kill());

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

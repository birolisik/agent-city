// Checks this computer and turns the city's chat box on or off. Installs nothing.
//   node setup.mjs             check only
//   node setup.mjs --chat on   let the chat box start real jobs (off by default)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findClaude, isLoggedIn } from './claude-cli.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LOCAL = path.join(ROOT, 'config', 'local.json');
const read = () => { try { return JSON.parse(fs.readFileSync(LOCAL, 'utf8')); } catch { return {}; } };
const line = (ok, text) => console.log(`${ok ? '[ok]  ' : '[todo]'} ${text}`);

const i = process.argv.indexOf('--chat');
if (i > 0) {
  const v = process.argv[i + 1];
  if (v !== 'on' && v !== 'off') { console.error('Use: node setup.mjs --chat on|off'); process.exit(1); }
  fs.writeFileSync(LOCAL, JSON.stringify({ ...read(), chat: v === 'on' }, null, 2) + '\n');
}
const node = Number(process.versions.node.split('.')[0]) >= 18;
line(node, `Node.js ${process.versions.node}${node ? '' : ' is too old, 18 or newer is needed: https://nodejs.org'}`);
const built = fs.existsSync(path.join(ROOT, 'dist', 'index.html'));
line(built, built ? 'City files are ready' : 'dist/ is missing, download the repo again');
const chat = read().chat === true;
console.log(`       Chat box: ${chat ? 'ON, it can start real jobs that write to work/' : 'off (turn on with: node setup.mjs --chat on)'}`);
let ready = true;
if (chat) {
  const bin = findClaude(); const inn = !!bin && isLoggedIn(bin); ready = inn;
  line(!!bin, bin ? 'Claude Code command line found' : 'Claude Code command line not found: https://code.claude.com/docs/en/setup');
  if (bin) line(inn, inn ? 'Signed in to Claude Code' : 'Not signed in. Run this in your own terminal: claude auth login');
}
console.log('\nStart the city: start.bat (Windows) or node server.js, then http://localhost:4747');
process.exit(node && built && ready ? 0 : 1);

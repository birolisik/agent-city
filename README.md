# Agent City 🏙️

**English** · [Türkçe](README.tr.md)

A 3D office where your Claude Code agents come to life. Give Claude Code a job: the assistant hands it out, the right people run to their desks, and everyone else stays in the pool.

![Agent City](docs/screenshot.jpg)

## Quick start

You need [Node.js 18+](https://nodejs.org) and [Claude Code](https://code.claude.com) with your own account. There is nothing else to install.

1. Download this repo (**Code → Download ZIP**) or clone it.
2. Start the city: double-click `start.bat` on Windows, or run `node server.js`. It opens at http://localhost:4747.
3. Open the **same folder** in Claude Code, trust it when asked, and type a job. For example:

> Make a one-page website for a small coffee shop. Let the design, code and copy people work on it.

The badge at the top turns green when Claude Code sends its first event. New files go to `work/`.

No Claude Code? Click the badge, or open http://localhost:4747/?demo, to watch a simulated office.

## The team

| Department | People |
|---|---|
| Management | Alp Bey (CEO, in the pool), Elif (assistant, runs everything) |
| Software | Burak, Deniz, Ayşe, Ceren, Emre |
| Design | Selin, Kaan, Mert, İpek, Tuna |
| Marketing | Zeynep, Can, Nehir, Oğuz, Lara |

Each of the 15 workers is a real subagent in `.claude/agents/`. Edit those files to change what they do. Other agents, such as Explore, borrow a free worker's body.

## How it works

```
Claude Code ──hooks──▶ server.js (127.0.0.1:4747) ──live stream──▶ 3D city in your browser
```

- `CLAUDE.md` tells the main session to act as Elif and call only the people the job needs.
- `.claude/settings.json` sends hook events to the local server. If the city is closed, Claude Code keeps working.
- Walking, chatting, tennis and pool time are simulation. Who is working, on what, and when they finish comes from Claude Code.

## Privacy

- The server listens only on your own computer and refuses requests from other websites.
- Hook events contain your prompts and file contents, so they do reach the local server. It passes only the agent name, a short task title and the kind of tool to the page, and drops the rest. It does not save or log them.
- Browser voices may be online services, so lines that contain a task title are never sent to them. The title only appears in the speech bubble.
- Your work with Claude Code goes to Anthropic as usual, under your own account.

## Good to know

- **Usage:** every agent uses your Claude quota. A job usually calls 1 to 4 people. They run on Sonnet; change `model` in the agent files if you like.
- **Permissions:** the agents follow your normal Claude Code permission settings.
- **City chat:** the chat box inside the city is only for fun (status, break, tournament). It does not start real work; type jobs in Claude Code.
- **Language:** the city's interface is in Turkish. You can write to Claude in any language.
- **Port:** to change 4747, set `PORT` and update the URLs in `.claude/settings.json`.

## Development

```
npm ci --ignore-scripts
npm run build
npm test
```

Source is in `src/`, the built page in `dist/`, characters and dialogues in `config/`.

## License

[MIT](LICENSE). Bundled libraries: [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md). This is an independent project, not affiliated with Anthropic.

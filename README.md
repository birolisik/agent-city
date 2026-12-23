# Agent City 🏙️

**English** · [Türkçe](README.tr.md)

A 3D office where your Claude Code agents come to life. Give Claude Code a job: the assistant hands it out, the right people run to their desks, and everyone else stays in the pool.

![Agent City](docs/screenshot.jpg)

## Install with Claude Code

Paste this into Claude Code and it does the rest:

> Install this repo: https://github.com/birolisik/agent-city

It downloads the repo, checks Node.js, asks if you want the city's chat box to start real jobs, and opens the city.

<details>
<summary>Steps for Claude Code</summary>

1. If you are not inside the repo yet, clone it into a new `agent-city` folder where the user keeps projects. Without Git, download the ZIP from GitHub.
2. Check `node --version`. If Node.js is missing or older than 18, tell the user and ask before installing it. Nothing else needs installing: do not run `npm install`.
3. Ask one question: should the chat box inside the city be able to start real jobs? Explain that it is off by default, can write only to `work/`, cannot run commands, and uses the user's Claude quota.
4. Run `node setup.mjs`, or `node setup.mjs --chat on` only if the user said yes. Fix what it marks `[todo]`. Never sign in for the user: `claude auth login` is theirs to run.
5. Start the city in the background with `node server.js`. It opens http://localhost:4747. If the port is in use, the city may already be running.
6. Tell the user how to give the first job: open the `agent-city` folder as a **new** Claude Code session and trust it (agents and hooks load only there), or write in the city's chat if it is on. Mention `start.bat` or `node server.js` for next time.

</details>

## Install by hand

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

## Give jobs from the city's chat

This is off by default. To turn it on:

1. Install the [Claude Code command line](https://code.claude.com/docs/en/setup) and sign in once with `claude auth login`.
2. Run `node setup.mjs --chat on`.
3. Refresh the city and write to Alp Bey or Elif. The answer appears in the chat. Type `dur` to stop a job, and `node setup.mjs --chat off` to turn it off.

Jobs started here are more limited than a normal Claude Code session:

- They can create and edit files only under `work/`. They can read the other files in this folder.
- They cannot run commands, open web pages, or use your personal Claude Code settings and connectors. For jobs that need those, use Claude Code directly.
- One job runs at a time, for at most 20 minutes.
- Only the city's own page can start a job. The page cannot turn the feature on; only `setup.mjs` can.

## What to ask where

| City chat | Claude Code, opened in this folder |
|---|---|
| Text, logos (SVG), web pages, design, plans: anything that only writes files | Making an MP4, installing programs, running tests or other commands |

Commands are locked in the city chat on purpose: jobs there run without asking you for permission. In Claude Code your own permission settings apply, and the team still shows up in the city.

### Optional: make videos

The team can write a short animated scene as an HTML file from the city chat, for example "Prepare a 2-second HyperFrames intro in work/mini-video". To turn it into an MP4 you also need:

- [Node.js 22.19+](https://nodejs.org)
- [FFmpeg](https://ffmpeg.org/download.html)
- [HyperFrames](https://github.com/heygen-com/hyperframes), a separate open-source tool that is not part of this repo

Then open this folder in Claude Code and write:

> Render the HyperFrames video in work/mini-video to MP4.

Claude Code asks before it downloads HyperFrames. HyperFrames collects usage statistics by default; set `HYPERFRAMES_NO_TELEMETRY=1` to turn that off. You do not need any of this to use the city.

## Privacy

- The server listens only on your own computer and refuses requests from other websites.
- Hook events contain your prompts and file contents, so they do reach the local server. It passes only the agent name, a short task title and the kind of tool to the page, and drops the rest. It does not save or log them.
- If you turn on the chat, your message goes to Claude Code and the answer comes back to the page.
- Browser voices may be online services, so lines that contain a task title are never sent to them. The title only appears in the speech bubble.
- Your work with Claude Code goes to Anthropic as usual, under your own account.

## Good to know

- **Usage:** every agent uses your Claude quota. A job usually calls 1 to 4 people. They run on Sonnet; change `model` in the agent files if you like.
- **Permissions:** the agents follow your normal Claude Code permission settings.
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

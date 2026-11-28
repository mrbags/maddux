# Maddux

**Proposals with pinpoint control.**

Maddux turns messy discovery-call notes into a polished, client-ready proposal in under a minute. Then it scores its own draft and predicts the three objections your client is most likely to raise, with a suggested response for each.

Named for Greg Maddux, the pitcher famous for putting the ball exactly where he wanted it.

Live: https://maddux.phineas.cloud

## What it does

- **Intake:** client, company, industry, budget, timeline, and up to 8,000 characters of discovery notes. A "Fill demo data" link loads the Orange Moon Spa scenario.
- **Generate:** one Claude call writes a 9-section proposal (Executive Summary, Client Objectives, Project Overview, Scope of Work, Deliverables, Timeline, Pricing Recommendation, Assumptions, Next Steps) as structured JSON, streamed to the page as it's written.
- **Score and objections:** a second Claude call reads the finished proposal and returns a 0 to 100 score, strengths, weaknesses, recommendations, and 3 likely objections with explanations and suggested responses.
- **Workspace:** every section is editable inline and saves automatically. Re-score after your edits.
- **Export and share:** copy the whole proposal, download a PDF (print-styled page), or share the proposal's own link (`/p/<id>`). No accounts: anyone with the link can view and edit.
- **Never dead-ends:** if the AI can't be reached, Maddux shows a bundled sample proposal instead of an error.

## Stack

- Next.js 16 (App Router, TypeScript) and Tailwind CSS 4
- Anthropic TypeScript SDK, called only from the server (default model `claude-sonnet-5-5`, structured JSON outputs)
- SQLite via better-sqlite3 for saved proposals and rate limiting
- pm2 + nginx + Let's Encrypt on an Ubuntu 24.04 VPS

## Run it locally

Requires Node.js 22.

```bash
npm install
cp .env.example .env.local     # then add your ANTHROPIC_API_KEY
npm run dev                    # http://localhost:3000
```

No key handy? Set `MADDUX_MOCK=1` in `.env.local` and Maddux streams the bundled sample proposal instead of calling the API, so you can click through the whole flow for free.

## Configuration

All settings are environment variables (see `.env.example`). The API key only ever lives in a server-side env file, never in the repo or the browser.

| Variable | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | (none) | Your Anthropic API key. Without it, generation falls back to the sample. |
| `MADDUX_MODEL` | `claude-sonnet-5-5` | Claude model used for both calls. |
| `MADDUX_EFFORT` | `low` | `low`, `medium` or `high`. Higher is slower and more thorough. |
| `MADDUX_RATE_PER_HOUR` | `5` | Generations (and re-scores) per visitor per hour. |
| `MADDUX_DAILY_CAP` | `200` | Total generations per day across the whole site. |
| `MADDUX_DB_PATH` | `./data/maddux.db` | Where the SQLite file lives. |
| `MADDUX_SALT` | `maddux` | Random string used to hash visitor IPs for rate limiting. |
| `NEXT_PUBLIC_SITE_URL` | `https://maddux.phineas.cloud` | Used for link previews. |
| `MADDUX_MOCK` | `0` | `1` streams the sample instead of calling the API. |

## Deploy to the VPS (Ubuntu 24.04)

### 1. Point the subdomain at the server

In Hostinger hPanel, open **Domains → phineas.cloud → DNS / Nameservers** and add a record:

| Type | Name | Points to | TTL |
|---|---|---|---|
| A | `maddux` | your VPS's IPv4 address | 300 |

Your VPS IP is on the VPS overview page in hPanel. If phineas.cloud's DNS is managed somewhere else, add the same A record there.

### 2. Get an Anthropic API key

1. In the Anthropic Console, create an API key.
2. Set a monthly spending limit (Settings → Limits) so a busy demo can't run up a bill.

### 3. Run the setup script

SSH into the VPS as root and run:

```bash
curl -fsSL https://raw.githubusercontent.com/mrbags/maddux/main/deploy/setup.sh -o setup.sh
sudo bash setup.sh
```

The script:

1. Installs nginx, certbot, Node.js 22 and pm2.
2. Creates a `maddux` system user and clones this repo into `/opt/maddux`.
3. Asks for your Anthropic API key (typing is hidden) and writes it to `/opt/maddux/.env.production` with `600` permissions. The SQLite database goes in `/var/lib/maddux`.
4. Builds the app and starts it with pm2 on `127.0.0.1:3077`, set to restart on reboot.
5. Adds an nginx site for `maddux.phineas.cloud`.
6. If DNS already points at the server, gets a free HTTPS certificate from Let's Encrypt (it asks for an email for expiry notices, which you can skip).

If DNS hadn't updated yet, just run `sudo bash /opt/maddux/deploy/setup.sh` again a few minutes later to add HTTPS.

### 4. Check it

```bash
curl https://maddux.phineas.cloud/api/health
# {"ok":true,"ai":"configured","model":"claude-sonnet-5-5","database":"ok"}
```

`"ai":"missing_key"` means the key isn't set. Add it with:

```bash
sudo nano /opt/maddux/.env.production          # set ANTHROPIC_API_KEY=...
sudo -u maddux bash -c 'cd /opt/maddux && set -a && . ./.env.production && set +a && pm2 restart maddux --update-env'
```

### Updating

Push to `main`, then on the server:

```bash
sudo bash /opt/maddux/deploy/setup.sh
```

It pulls the latest code, rebuilds and reloads. Your env file and database are kept.

### Troubleshooting

- **Logs:** `sudo -u maddux pm2 logs maddux`. Failed AI calls are logged with the reason (for example a bad key or a spending limit).
- **Always getting the sample proposal:** the AI call is failing. Check `/api/health` and the logs.
- **502 from nginx:** the app isn't running. `sudo -u maddux pm2 status`, then `pm2 logs`.
- **Port 80 already in use:** another web server (Apache, Docker, a panel) is running. Stop it, or put Maddux behind it instead.

## How the AI works

- `src/lib/ai.ts` holds both prompts and JSON schemas. The proposal prompt asks Claude to synthesize rather than summarize: infer business outcomes, tie scope to them, anchor 2 or 3 pricing tiers to the stated budget, and list the assumptions it had to make.
- Output is constrained with structured outputs and validated in `src/lib/validate.ts`. If validation fails, Maddux retries once automatically.
- While the JSON streams, `src/lib/partial.ts` reads each section's text out of the incomplete JSON so the page shows real prose, not raw output.
- The score and objections come from a second call on the finished text, so they judge what was actually written.

## Project structure

```
src/app/              pages and API routes
  page.tsx            landing
  new/                intake + generating screen
  p/[id]/             saved proposal workspace
  sample/             bundled sample proposal
  api/generate        streams a new proposal (NDJSON)
  api/proposals/[id]  read and autosave edits; /score re-scores
  api/health          deploy check
src/components/       Workspace, InsightsPanel, NewProposal, Markdown, ScoreRing
src/lib/              ai, db, rate limiting, validation, sample data
deploy/setup.sh       one-shot VPS setup
```

## License

MIT

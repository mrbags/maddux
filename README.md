# Maddux

**Proposals with pinpoint control.**

Maddux turns messy discovery-call notes into a polished, client-ready proposal in under a minute. Then it scores its own draft and predicts the three objections your client is most likely to raise, with a suggested response for each. Save your business profile once and every proposal is priced from your own rates and carries your brand. Your client accepts with one click, and a private dashboard shows every deal moving from Sent to Viewed to Accepted.

Named for Greg Maddux, the pitcher famous for putting the ball exactly where he wanted it.

Live: https://maddux.phineas.cloud

## What it does

- **Intake:** client, company, industry, budget, timeline, and up to 8,000 characters of discovery notes. A "Fill demo data" link loads the Orange Moon Spa scenario.
- **Generate:** one Claude call writes a 9-section proposal (Executive Summary, Client Objectives, Project Overview, Scope of Work, Deliverables, Timeline, Pricing Recommendation, Assumptions, Next Steps) as structured JSON, streamed to the page as it's written.
- **Score and objections:** a second Claude call reads the finished proposal and returns a 0 to 100 score, strengths, weaknesses, recommendations, and 3 likely objections with explanations and suggested responses.
- **Fix it for me:** every weakness, recommendation and predicted objection has a **Fix it** button. Claude rewrites only the sections needed to handle it, saves them, re-scores the proposal, and the score animates to its new value with the change shown (for example "+7 from 84"). Changed sections are highlighted.
- **Rewrite one section:** each section has a Rewrite menu (Shorter, More formal, More persuasive, or your own instruction). The new text streams into that section only, saves, and can be undone.
- **Workspace:** every section is also editable by hand and saves automatically. Re-score after your edits.
- **Business profile:** save your business name, logo, tagline, contact details, services with rates, and pricing notes (deposits, minimums, terms) once. Every new proposal, Fix it and Rewrite is priced from your services and rates, and the client view and PDF carry your logo and name as a letterhead.
- **Client accept and tracking:** the client link ends with an Accept box. The client types their name and accepts, and the date is recorded. Each proposal moves Draft → Sent (you copied the client link) → Viewed (the client opened it) → Accepted. The editor shows where it stands and updates live, with who accepted and when. The client's typed name is only ever shown to you, never on the client page or the public API.
- **Dashboard:** one private page per workspace lists every proposal with its status, score, value (the recommended pricing tier, or the budget) and dates, plus your open pipeline, what you've won, what's waiting on the client and your win rate. With no accounts, the workspace link (`/w/<token>`) is the login: bookmark it to get back from any device.
- **Client link and edit link:** each proposal has a view-only client link (`/p/<id>`) and a private edit link (`/p/<id>/edit/<token>`). The client link shows the proposal only: no editing, no score, no objections, no discovery notes. Share offers both. No accounts: the edit link is the key, so keep it private. The browser that made a proposal remembers its edit link and shows "Open editor" on the client link.
- **Export:** copy the whole proposal or download a PDF (print-styled page).
- **Never dead-ends:** if the AI can't be reached, Maddux shows a bundled sample proposal instead of an error.

### Workspaces without accounts

- **Start one:** "Set up your workspace" on the landing page, or "Set up my profile" on the new-proposal form. You land on the profile step with a reminder to bookmark the link.
- **This browser remembers it:** new proposals made here go into the workspace automatically, and the landing page shows "My proposals".
- **Older proposals:** open one's edit link and press "Track in my dashboard", or paste its edit link under "Add it with its edit link" on the dashboard. Holding the edit link proves it's yours. If you don't have a workspace yet, "Track in my dashboard" makes one.
- **Lost the link?** `sudo bash /opt/maddux/deploy/edit-link.sh <proposal-id>` prints the workspace link for any proposal in it.
- **Views:** a view counts when the client page opens in a browser that doesn't hold the edit link, once per browser session. Link previews (Slack, iMessage) don't run scripts, so they don't count. To see a view yourself, open the client link in a private window or on your phone.

## Stack

- Next.js 16 (App Router, TypeScript) and Tailwind CSS 4
- Anthropic TypeScript SDK, called only from the server (default model `claude-sonnet-5-5`, structured JSON outputs)
- SQLite via better-sqlite3 for saved proposals, workspaces, tracking and rate limiting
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
| `MADDUX_RATE_PER_HOUR` | `5` | New proposals per visitor per hour. |
| `MADDUX_EDIT_RATE_PER_HOUR` | `20` | AI edits (re-score, Fix it, Rewrite) per visitor per hour. A Fix it counts once, including its re-score. |
| `MADDUX_DAILY_CAP` | `200` | Total AI actions per day across the whole site. |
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

It pulls the latest code, rebuilds and reloads. Your env file and database are kept, and the app updates the database's tables itself on start (for example, adding edit links to older proposals, and the workspace and tracking columns in v1.2). The changes only add tables and columns, so existing proposals and links keep working.

### Getting the edit link for an older proposal

Proposals saved before edit links existed (Nov 29) now open view-only at their old `/p/<id>` link. To get the private edit link for one:

```bash
sudo bash /opt/maddux/deploy/edit-link.sh <proposal-id>     # the part after /p/
```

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
- **Fix it** sends the proposal, the notes and the one reviewer point to Claude, which returns only the sections it changed (1 to 3) as structured JSON. The re-score that follows is told the previous score as a calibration anchor and which point was just addressed, so the number moves for the right reason rather than from run-to-run noise.
- **Rewrite** streams a single section back as JSON; the server reads the text out of the partial JSON and streams just the prose to the page.
- Edits that change a proposal need the edit token, sent in an `x-edit-token` header. The client page never receives the notes, score or objections.
- When a proposal is in a workspace with a profile, every prompt gets a `<business_profile>` block with the services, rates and pricing notes. The proposal prompt prices tiers from those rates while still fitting the client's budget (a smaller scope at budget rather than a lower rate), and the reviewer judges pricing against them. In mock mode, the bundled sample's pricing is rebuilt from your services so you can see the effect for free.

## Project structure

```
src/app/              pages and API routes
  page.tsx            landing
  new/                intake + generating screen
  p/[id]/             view-only client link
  p/[id]/edit/[token] the owner's private editor
  w/[token]           private workspace: dashboard and business profile
  sample/             bundled sample proposal
  api/generate        streams a new proposal (NDJSON)
  api/proposals/[id]  read and autosave edits; /score re-scores;
                      /fix fixes one point and re-scores; /rewrite rewrites one section;
                      /status (owner) marks sent or resets; /view and /accept (client)
  api/workspaces      makes a workspace; /me reads it and saves the profile; /me/claim adds a proposal
  api/health          deploy check
src/components/       Workspace (editor and client view), Dashboard, ProfileForm, Tracking,
                      BrandBlock, InsightsPanel, NewProposal, Markdown, ScoreRing
src/lib/              ai, db, rate limiting, validation, proposal value, sample data
deploy/setup.sh       one-shot VPS setup (safe to re-run)
deploy/edit-link.sh   prints a saved proposal's private edit link (and its workspace link)
```

## License

MIT

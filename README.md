<div align="center">

# 🧭 ATLAS RALLY

**A realtime multiplayer geography game. Flags, streets, teams, and a ticking clock.**

Up to **8 teams × 3 players = 24 players** per match. No accounts, no downloads, no cost.

</div>

---

## What it is

Two players open a website. One creates a game and reads out a six-character room
code. Friends type it in, pick a team, and the host starts the match.

**Stage 1 — Flags.** A flag appears. Everybody drops a pin on a world map showing
where they think that country is. Closer pin, more points.

**Stage 2 — Streets.** You're dropped into real street-level photography somewhere
on Earth. Look around, walk down the road, work out where you are. When the
exploration timer expires the imagery vanishes and the map appears — now guess.

Each team scores its **best** player's guess each round. Maximum 5,000 points per
round. After both stages, a podium.

---

## Table of contents

- [Running it locally](#running-it-locally)
- [Deploying it for free — full Windows walkthrough](#deploying-it-for-free)
- [Accounts you need to create](#accounts-you-need-to-create)
- [How the $0 architecture works](#how-the-0-architecture-works)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Known limitations](#known-limitations-of-the-free-infrastructure)
- [Future improvements](#recommended-future-improvements)

---

## Running it locally

You need [Node.js 20.19+](https://nodejs.org) and a free Supabase project (steps
3–6 of the deployment guide below create one — do those first, they take about
five minutes).

```bash
npm install
```

```bash
copy .env.example .env
```

Open `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Then:

```bash
npm run dev
```

The game is at **http://localhost:5173**.

To test multiplayer on one machine, open the second player in an **incognito
window** — each browser profile gets its own anonymous identity, so two normal
tabs would share a seat and behave like one player.

### All commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload at `localhost:5173` |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the Vitest suite (156 tests) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:db` | Play a whole match against a real PostgreSQL in Docker |
| `npm run typecheck` | TypeScript, no emit |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run verify` | typecheck + lint + test — run this before pushing |
| `npm run gen:seed` | Regenerate the SQL seed from the TypeScript datasets |
| `npm run seed:mapillary` | Resolve real street imagery (enables Stage 2) |
| `npm run flags` | Re-copy flag SVGs into `public/flags` (automatic on dev/build) |

---

## Deploying it for free

**Everything below costs £0/$0 and requires no credit card at any point.**

Assumes Windows, with Git installed and a GitHub account. Commands are for
PowerShell; `cd` to the project folder first.

---

### 1. Create a GitHub repository

Go to <https://github.com/new>. Name it `atlas-rally`. Leave it **empty** — no
README, no `.gitignore`, no licence (the project already has them). Click
**Create repository**.

### 2. Push the project

```bash
git init
```

```bash
git add .
```

```bash
git commit -m "Atlas Rally"
```

```bash
git branch -M main
```

Replace `YOUR-USERNAME`:

```bash
git remote add origin https://github.com/YOUR-USERNAME/atlas-rally.git
```

```bash
git push -u origin main
```

> ⚠️ `.env` is git-ignored. Confirm with `git status` that it is **not** listed
> before you push. Your keys must never enter the repository.

---

### 3. Create a Supabase project

1. Go to <https://supabase.com/dashboard> and sign in with GitHub.
2. **New project**.
3. Name: `atlas-rally`. Generate a database password and **save it somewhere** —
   you will not be shown it again (you don't need it for this app, but you'll
   want it if you ever connect directly).
4. Region: pick the one closest to where you and your friends actually are. This
   is the single biggest factor in how responsive the game feels.
5. Plan: **Free**.
6. **Create new project**, then wait ~2 minutes for it to provision.

---

### 4. Run the database migrations

**Fast path (optional).** You can skip the copy-paste entirely. Copy
`.env.local.example` to `.env.local`, put your database connection string in it
(Supabase → **Project Settings → Database → Connection string → URI**,
preferring the **Session pooler** one — the direct host is IPv6-only on the
free plan), then:

```bash
npm run db:push
```

That applies all five migrations in order and stops with a clear message if
anything fails. If it doesn't work — or you'd rather not use it — the manual
route below always works.

---

**Manual route.** In the Supabase dashboard, open **SQL Editor** (left sidebar) →
**New query**.

Run these **five files in this exact order**, one at a time. For each: open the
file from `supabase/migrations/` in a text editor, copy the whole contents,
paste into the SQL editor, and press **Run**.

| # | File | What it creates |
|---|---|---|
| 1 | `0001_schema.sql` | Tables, indexes, constraints |
| 2 | `0002_seed.sql` | 185 countries + 170 street locations |
| 3 | `0003_functions.sql` | Lobby functions, scoring, validation |
| 4 | `0004_match.sql` | The match engine and state machine |
| 5 | `0005_security.sql` | Row Level Security, grants, realtime |

You should see **Success. No rows returned** each time.

Some `NOTICE: ... does not exist, skipping` messages are normal and expected —
the migrations are written to be safely re-runnable.

> **Order matters.** Each file depends on the ones before it. If you run them out
> of order you'll get "relation does not exist" errors. Just start again from
> `0001`; re-running is safe.

---

### 5. Row Level Security is already configured

`0005_security.sql` did all of it. There is nothing to click.

To confirm, go to **Authentication → Policies**. You should see policies on
`rooms`, `teams`, `players`, `matches`, `rounds`, `guesses`, `guess_coords`,
`team_round_scores` and `match_results` — all `SELECT` only.

`countries`, `street_locations` and `round_secrets` will show **RLS enabled, no
policies**. That is correct and deliberate: those hold the answers, and no
client may read them at all.

---

### 6. Enable anonymous sign-ins, and get your keys

Players have no accounts, but the server still needs to know who is calling in
order to enforce "you cannot guess for another player". Supabase anonymous auth
provides that.

1. **Authentication → Sign In / Providers** (in newer dashboards, **Authentication
   → Providers**).
2. Find **Anonymous sign-ins** and turn it **on**. Save.

> If you skip this, everything looks fine until someone tries to create a room,
> and then every action fails. The app will tell you so explicitly.

Now collect your keys:

3. **Project Settings → API**.
4. Copy the **Project URL** → this is `VITE_SUPABASE_URL`.
5. Copy the **anon / public** key → this is `VITE_SUPABASE_ANON_KEY`.

> **On key safety:** the `anon` key is *designed* to be public and ships inside
> the JavaScript bundle. It is safe because every table has RLS enabled with zero
> write policies — the key alone can do nothing. The **`service_role` key on the
> same page is the opposite**: it bypasses all security. Never put it in `.env`,
> never put it in Cloudflare, never commit it.

---

### 7. Configure Mapillary (enables Stage 2)

Free, no credit card.

1. Sign up at <https://www.mapillary.com>.
2. Go to <https://www.mapillary.com/dashboard/developers>.
3. **Register Application**. Name it `Atlas Rally`, give it **read** scope.
4. Copy the **Access Token**. It looks like `MLY|1234567890|abcdef...`.

> ⚠️ **Use the Access Token, not the Client Token.** The dashboard shows both,
> and they are not interchangeable. The Client Token answers every imagery
> query with `{"data":[]}` and HTTP 200 — no error, no warning — which looks
> exactly like "nowhere on Earth has street coverage". The seeding script now
> runs a preflight query over central Paris and refuses to start on the wrong
> token, but it is worth knowing which one you copied.

Now resolve real imagery for the 170 curated locations. Create a file called
`.env.local` in the project root (it is git-ignored):

```
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
MAPILLARY_TOKEN=MLY|your|client-token
```

Then run:

```bash
npm run seed:mapillary
```

This queries Mapillary for each location, picks the best available image
(preferring 360° panoramas), and writes the image ID into your database.
Locations without coverage deactivate themselves automatically.

Expect it to take **10–15 minutes** and to resolve roughly **three quarters** of
the 170 seeds. Measured on a real run:

| Region | Playable | Seeded | | Region | Playable | Seeded |
|---|---|---|---|---|---|---|
| Africa | 21 | 21 | | South America | 13 | 16 |
| Europe | 33 | 58 | | Middle East | 13 | 15 |
| Asia | 20 | 29 | | Oceania | 6 | 11 |
| North America | 18 | 20 | | **Total** | **124** | **170** |

Roughly 60% of the resolved images are 360° panoramas; the rest are flat
forward-facing frames, which are harder but still playable. Every region clears
the 15-round maximum, so the region-spreading round picker keeps matches
globally varied.

**This is the only place the service-role key is ever used** — locally, once, on
your own machine. It never reaches the browser.

> **Skipping this step is fine.** Stage 1 works perfectly without it, and matches
> will simply run flags-only. The lobby tells the host when that happens rather
> than silently shortening the match. Run it later and Stage 2 lights up.

---

### 8. Configure environment variables

For local development, `.env`:

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
VITE_MAPILLARY_TOKEN=MLY|your|client-token
```

You'll enter the same three into Cloudflare in step 10.

---

### 9. Connect GitHub to Cloudflare Pages

1. Sign up free at <https://dash.cloudflare.com>.
2. **Workers & Pages** → **Create** → **Pages** tab → **Connect to Git**.
3. Authorise Cloudflare to access GitHub, and select your `atlas-rally` repo.
4. **Begin setup**.

---

### 10. Configure the build

| Setting | Value |
|---|---|
| **Project name** | `atlas-rally` *(this becomes your URL)* |
| **Production branch** | `main` |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Root directory** | *(leave empty)* |

Then expand **Environment variables (advanced)** and add three, for
**Production**:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | your Project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon / publishable key |
| `VITE_MAPILLARY_TOKEN` | your Mapillary **Access** Token |

> These must be set **before the first build**. Vite bakes them into the bundle at
> build time, so adding them afterwards requires a redeploy to take effect.

---

### 11. Deploy

Click **Save and Deploy**. The first build takes 2–3 minutes.

---

### 12. Get your free URL

Cloudflare gives you:

```
https://atlas-rally.pages.dev
```

(with your project name in place of `atlas-rally`). It's free forever, has HTTPS,
and is served from Cloudflare's global CDN.

Every `git push` to `main` redeploys automatically.

---

### 13. Test with real players

1. Open your `.pages.dev` URL on your computer.
2. **Create a game**, enter your name.
3. Note the room code.
4. On your phone (on mobile data, not wifi — a genuinely different connection),
   open the same URL, tap **Join with a code**, and enter it.
5. Both devices should now show each other in the lobby, updating live.
6. Put yourselves on different teams, then **Start match**.
7. Play through: flag rounds → results → Stage 2 → final standings.

**Things worth deliberately testing:**

- Refresh mid-round. You should land straight back in, pin intact.
- Turn off wifi for ten seconds. A "Reconnecting" banner appears; it recovers.
- Close the host's tab. After ~45 seconds another player becomes host and can
  keep the match going.
- Let a timer expire without locking. Whatever pin you'd placed still scores.

---

### 14. Optional: a custom domain

**To be clear about cost: a `.com`, `.net` or `.io` domain is not free.** You buy
it from a registrar for roughly $10–15/year. The `.pages.dev` subdomain above is
free forever and is genuinely all you need.

If you do want one later:

1. Buy a domain (Cloudflare Registrar sells at cost, with no markup).
2. In your Pages project: **Custom domains** → **Set up a custom domain**.
3. Enter it and follow the DNS instructions.
4. Cloudflare issues an SSL certificate automatically.

Nothing in the code changes.

---

## Accounts you need to create

| Service | Cost | Card required? | What for | Required? |
|---|---|---|---|---|
| [GitHub](https://github.com) | Free | No | Hosting the code | Yes |
| [Supabase](https://supabase.com) | Free tier | No | Database + realtime | Yes |
| [Cloudflare](https://dash.cloudflare.com) | Free tier | No | Hosting the site | Yes |
| [Mapillary](https://www.mapillary.com) | Free | No | Street imagery (Stage 2) | Optional |

Not used, deliberately: Google Maps, Google Street View, Mapbox, or any service
that can bill you when a limit is exceeded.

---

## How the $0 architecture works

The hard problem in a game like this is that you need an **authoritative server**
— something that owns the clock, keeps the answers secret, and refuses illegal
moves — but a server costs money to run.

**The solution: PostgreSQL *is* the server.**

Every state change goes through a `SECURITY DEFINER` database function. Clients
have **no write access to any table** — not restricted, none. A modified client
can call the functions with bad arguments, but the checks are inside the
functions, where it cannot reach them.

```
Browser (React)                    Supabase (free tier)
─────────────                      ────────────────────
   reads  ──── RLS-filtered SELECT ──▶  tables
   writes ──── RPC only ─────────────▶  SECURITY DEFINER functions
   live   ◀─── postgres_changes ─────   realtime
```

| Concern | How it's solved | Cost |
|---|---|---|
| Authoritative clock | `now()` in Postgres; clients derive countdowns from `phase_ends_at` | $0 |
| Hidden answers | `round_secrets` table with RLS on and *no policy* — unreadable by anyone | $0 |
| Anti-cheat | Caller identity from `auth.uid()`, never from a request parameter | $0 |
| Advancing rounds | Any client may call `tick_match`; it no-ops unless the deadline truly passed | $0 |
| Realtime sync | Supabase Realtime (`postgres_changes`), RLS-filtered | $0 |
| Maps | MapLibre GL + OpenFreeMap vector tiles — no key, no account | $0 |
| Street imagery | Mapillary (open, crowd-sourced) | $0 |
| Flags | `flag-icons` SVGs, bundled locally | $0 |
| Hosting | Cloudflare Pages | $0 |

Two design decisions worth calling out:

**No per-second database writes.** A phase stores `phase_started_at` and
`phase_ends_at`, and each client renders the countdown against a
[calibrated server clock](src/lib/clock.ts). Writing a timer value every second
would have burned the free tier's realtime budget for no benefit.

**The map has no labels.** Not by configuration — the
[style is built from scratch](src/lib/mapStyle.ts) with no symbol layers at all.
A stock map style prints "Jordan" across Jordan, which would turn Stage 1 into a
reading exercise.

Full detail: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Project structure

```
src/
  config/game.ts        Every tunable number in the game, in one file
  engine/               Pure game rules — state machine, guess admission
  utils/                Haversine, scoring, standings, validation
  data/                 Countries and street locations (source of truth)
  lib/                  Supabase client, server clock, map style
  services/             The complete client→server API surface
  store/                Zustand cache of server state
  hooks/                Realtime sync, countdown, guessing
  components/
    ui/                 Button, Card, Modal, ErrorBoundary...
    map/                GuessMap, ResultsMap
    game/               Flag, TimerRing, Wordmark
  features/
    home/  lobby/  match/  stage-one/  stage-two/  results/

supabase/
  migrations/           The five files you run in the SQL editor
  tests/                Full-match test against real PostgreSQL

scripts/
  generate-seed.mjs     TypeScript datasets → SQL seed
  seed-mapillary.mjs    Resolve street imagery (run once)
  copy-flags.mjs        Flag SVGs → public/flags
```

---

## Testing

```bash
npm test
```

156 tests covering Haversine distance, the scoring curve, team best-guess
aggregation, round progression, timer expiry, final rankings, room and team
constraints, duplicate-submission prevention, clock calibration, and the store.

One of them is unusual and worth knowing about: scoring exists twice — in
TypeScript for previewing, and in SQL where it actually counts.
`scoring.parity.test.ts` **parses the migration** and fails the build if the two
copies ever disagree.

```bash
npm run test:db
```

Requires Docker. Spins up PostgreSQL, applies all five migrations, and plays a
complete three-round match through the real RPCs as three separate authenticated
users with RLS active — including the security cases (non-host tries to start,
player tries to modify a locked guess, client tries to read the answer key,
someone submits after the deadline), host migration, and reconnection.

This is the test that actually verifies the game engine, because the game engine
is SQL. It found a real bug during development: `submit_guess` was accepting
guesses during Stage 2 exploration in split mode, when the map isn't on screen yet.

---

## Known limitations of the free infrastructure

**Honest list. None of these block normal play with friends.**

| Limit | Reality | Impact |
|---|---|---|
| **Supabase pauses inactive projects after 7 days** | Free-tier projects sleep with no traffic | First visit after a quiet week fails; un-pause from the dashboard in one click. Playing weekly avoids it entirely. |
| **Supabase free: 200 concurrent realtime connections** | 24 players/match ≈ 8 simultaneous matches | Fine for friends; not a public launch. |
| **Supabase free: 500 MB database** | A finished match stores ~2 KB | Effectively unreachable. |
| **Mapillary coverage is uneven** | Crowd-sourced. On a real seeding run 124 of 170 curated locations resolved (73%), ranging from 100% in Africa to 55% in Oceania | Unresolved locations deactivate themselves and never appear in a match, and a panorama that fails to load mid-round auto-rerolls to a different place. Adding more seeds is a one-file change. |
| **Stage 2 answers are technically discoverable** | The browser must receive a Mapillary image ID to display it, and that ID can be looked up via Mapillary's public API | Unavoidable for *any* client-rendered street-view game, including the commercial ones. Coordinates are never sent to the client, so casual inspection reveals nothing — but a determined cheat with devtools could. Play with people you like. |
| **Stage 1 answers are public knowledge** | Where Jordan is isn't a secret | Not a leak. Knowing geography is the game. |
| **No server-side cron** | Rounds advance because a client calls `tick_match` | If *every* player closes their tab mid-round, the match freezes until someone returns — then it catches up correctly. |
| **Cold start** | Free-tier Supabase can take ~1s to wake | Only the first request. |
| **Cloudflare Pages: 500 builds/month** | ~16 pushes a day | Not a practical constraint. |

---

## Recommended future improvements

Roughly in order of value per unit of effort:

1. **More street locations.** The single highest-impact change. Add entries to
   [`src/data/streetLocations.ts`](src/data/streetLocations.ts), run
   `npm run gen:seed`, apply the migration, re-run `npm run seed:mapillary`.
2. **A third stage.** The state machine is a table —
   [`src/engine/stateMachine.ts`](src/engine/stateMachine.ts) plus a matching
   branch in `advance_match_phase`. Landmark photos or flag-to-capital would slot
   in cleanly.
3. **Region and difficulty filters** in the lobby ("Europe only", "hard mode").
   The dataset already carries both fields; only the picker query needs a `where`.
4. **Sound.** A tick under five seconds and a chime on reveal would add a
   surprising amount of tension. Keep it muted by default.
5. **Round-by-round score chart** on the final screen — the data is all in
   `team_round_scores` already.
6. **Spectator mode.** Players without a team already pass through the whole
   match harmlessly; they just need a UI that acknowledges it.
7. **A public leaderboard** from `match_results`, which is already written and
   already readable.
8. **Proximity-based Stage 2 sourcing.** Instead of curated points, query
   Mapillary for imagery *density* and sample from well-covered regions, via a
   Supabase Edge Function so coordinates stay server-side.
9. **Reduce the Mapillary bundle.** It's 1 MB gzipped and lazy-loaded, but
   preloading it during the Stage 2 intro would hide the wait entirely.
10. **PWA install.** A manifest and service worker would make it feel native on a
    phone and survive a flaky connection better.

---

## Licence

MIT. The name, wordmark and visual identity are original to this project and
unaffiliated with any existing geography game.

Data and imagery credits, as their licences require:
**OpenStreetMap contributors** (map data, ODbL) ·
**OpenFreeMap** (tile hosting) ·
**Mapillary** contributors (street imagery) ·
**flag-icons** (flag SVGs, MIT).

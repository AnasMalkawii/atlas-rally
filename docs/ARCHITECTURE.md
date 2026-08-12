# Atlas Rally — Architecture

This document records the decisions that shaped the system and, more usefully,
*why* — including the ones that were awkward and the tradeoffs that were
accepted rather than solved.

---

## 1. The central constraint

The brief demanded two things that pull hard against each other:

- an **authoritative server** — one that owns the clock, keeps answers secret,
  and rejects illegal moves
- **$0 operating cost**, with no service that can bill on overage

The obvious architecture (Node + WebSockets) fails the second. The obvious
$0 architecture (pure client-side with a shared database) fails the first: if
the browser decides when a round ends and what a guess scored, then a modified
browser decides those things.

### The decision: PostgreSQL is the game server

Every mutation is a `SECURITY DEFINER` PostgreSQL function. Clients hold **no
write grants on any table** — not restricted grants, none at all. Row Level
Security governs reads; there is not a single `INSERT`, `UPDATE` or `DELETE`
policy anywhere in the schema.

```
Browser                              Supabase Postgres
───────                              ─────────────────
reads   ──── SELECT ─────────────▶   RLS policies filter rows
writes  ──── rpc('submit_guess') ─▶  SECURITY DEFINER function
                                      ├─ resolve caller from auth.uid()
                                      ├─ assert authority
                                      ├─ assert legal transition
                                      └─ mutate
live    ◀─── postgres_changes ─────  replication, RLS-filtered
```

A tampered client can call any exposed function with any arguments. It cannot
reach the checks inside them, and it cannot go around them, because there is no
around.

**What this bought:** genuine authority, at zero marginal cost, with no process
to keep alive.

**What it cost:** game logic in PL/pgSQL, which is less pleasant to write and
test than TypeScript, and which duplicates a little logic on the client. Both
mitigations are discussed in §7.

---

## 2. Data model

### Secrets are separated by *table*, not by column

Row Level Security is row-scoped. It cannot hide a column. So anything secret
lives in its own table with no policy at all:

| Public | Private (RLS on, **no policy** → unreadable by anyone) |
|---|---|
| `rounds` — flag code, image ID, status | `round_secrets` — the answer's coordinates |
| `guesses` — who locked, and after resolution their score | `guess_coords` — the live pin (own row only) |
| | `countries`, `street_locations` — the answer key |

`rounds` carries `answer_lat` / `answer_lng` columns that stay `NULL` until
`resolve_round()` copies the truth across. **The reveal is a write**, which
means realtime broadcasts it to everyone simultaneously and no client has to be
trusted to withhold it.

This shape is also what makes the realtime layer safe: subscriptions deliver raw
table rows, so a secret column on a broadcast table would leak to every client
regardless of what the UI did with it.

### Future rounds are hidden by RLS

All rounds are generated at kickoff so a round can never fail to start
mid-match. But generating them up front means the rows exist, and a client could
read ahead to see which flags are coming.

The policy on `rounds` therefore includes:

```sql
and rounds.ordinal <= coalesce(public.match_visible_ordinal(rounds.match_id), 0)
```

During an intro phase `round_number` is 0, so *nothing* is visible. This is
verified in the database test.

### One guess per player per round, structurally

```sql
unique (round_id, player_id)
```

Duplicate submission is not prevented by application logic that could have a
race in it. It is prevented by the database. `submit_guess` upserts against this
constraint, so a double-tap, a retry after a timeout, and two tabs racing all
converge on one row.

### Identity

Supabase **anonymous auth** gives every browser a real JWT with a stable
`user_id`, with no signup flow. That single choice solves three problems at once:

- **Anti-cheat**: the player row is resolved from `auth.uid()`, never from a
  parameter. "Submit a guess as Sara" is not expressible.
- **Reconnection**: `unique (room_id, user_id)` means rejoining reclaims the
  existing seat rather than creating a second one.
- **RLS**: policies have a subject to reason about.

`players` rows are soft-deleted via `left_at` rather than removed, so a player
who leaves keeps their guesses and their team's scores stay correct.

---

## 3. Time

**No countdown value is ever written to the database.**

A phase records `phase_started_at` and `phase_ends_at`. Clients render the
remaining time by subtracting from a *calibrated* server clock.

### Why calibrated

Browser clocks routinely disagree with a server by seconds. Rendering against
`Date.now()` would give two players in the same room visibly different timers,
and would let a device with a slow clock believe it still had time to guess
after the round had closed.

[`src/lib/clock.ts`](../src/lib/clock.ts) runs the standard NTP-style estimate:
time a round trip, assume latency is roughly symmetric, keep the sample with the
lowest round-trip time (least contaminated by jitter). The heartbeat that proves
liveness doubles as the clock sample, so this costs no extra requests.

### Who advances the round

Nothing changes in the database when a timer expires, so *somebody* has to ask.

`tick_match(match_id)` may be called by **any** player in the room and does
nothing unless `now() >= phase_ends_at`. It takes a row lock, so twenty-four
clients firing at the same deadline produce exactly one transition. It loops
until caught up, so a laptop that was asleep for two minutes lands on the
correct phase rather than the next one.

In practice the host drives it; other clients wait
[`TICK.nonHostGraceMs`](../src/config/game.ts) past the deadline before stepping
in. That keeps the normal case at one request per deadline instead of one per
player, while making a vanished host a non-event.

**Tradeoff accepted:** if every player closes their tab mid-round, the match
freezes until someone returns — and then catches up correctly. A server-side
cron would fix this; a server-side cron costs money.

### Early finish

When every connected player has locked, `submit_guess` sets
`phase_ends_at = now()`. It does not resolve the round itself. That keeps
**exactly one** resolution path through `tick_match`, rather than two paths that
could diverge.

---

## 4. State machine

Nine phases, one active at a time, with an explicit transition table:

```
LOBBY → STAGE_1_INTRO → STAGE_1_PLAYING ⇄ STAGE_1_RESULTS
                                              ↓
        STAGE_2_INTRO → STAGE_2_EXPLORING → STAGE_2_GUESSING ⇄ STAGE_2_RESULTS
                                                                    ↓
                                                             FINAL_RESULTS
```

Defined once in [`src/engine/stateMachine.ts`](../src/engine/stateMachine.ts) as
data — each phase declares its stage, legal successors, whether it is timed,
whether it accepts guesses, and whether the host may skip it.

Two consequences worth having:

- The UI is a single `switch` over the phase
  ([`MatchScreen.tsx`](../src/features/match/MatchScreen.tsx)), not a lattice of
  booleans.
- "The host cannot skip a phase where players are guessing" is a property that
  can be *tested over the whole table*, rather than a rule someone has to
  remember at each call site.

### The Stage 2 timer, and its one asymmetry

The brief asked for configurable timing, recommending exploration followed by a
short guessing window. Both modes exist:

- **`split`** (default, 30s + 15s) — imagery is **unmounted** when exploration
  ends. Not hidden behind an overlay; removed. There is no way to keep studying
  it during the guessing window.
- **`combined`** — the map is available throughout, with a brief grace period to
  lock in.

This produces the one place where the phase table is not sufficient: guessing is
legal during `STAGE_2_EXPLORING` **only** in combined mode. `canGuess()` encodes
that, and so does `submit_guess`.

> This is exactly where a real bug lived. The SQL originally allowed guessing
> during exploration unconditionally, which in split mode would have let a
> tampered client pin early and spend the whole exploration window refining it
> while everyone else was still looking at buildings. The database test caught
> it. It is the strongest argument in this codebase for testing the SQL rather
> than only the TypeScript.

---

## 5. Scoring

Isolated in [`src/utils/scoring.ts`](../src/utils/scoring.ts) and
[`src/config/game.ts`](../src/config/game.ts) so the feel of the game can be
retuned by editing constants.

```
points = MAX                                          if d ≤ perfectRadius
points = MAX · e^(−(d − perfectRadius) / scale)        otherwise
```

**Why exponential rather than linear.** A linear falloff makes every guess in
the wrong hemisphere score identically zero, which kills the tension of "how
wrong was I". Exponential decay keeps a long, readable tail — 2,000 km out still
banks ~1,300 points — which matches the brief's instruction not to be overly
punishing.

| | Perfect radius | Scale | Rationale |
|---|---|---|---|
| Stage 1 | 50 km | 1600 km | "Where is this country" is inherently coarse |
| Stage 2 | 25 km | 1400 km | Street imagery gives real clues; precision earns more |

Scores under 10 points floor to zero, so the scoreboard never shows "3 pts".

### Team aggregation

The brief specifies best-guess-wins. `aggregateTeamRound` implements `best`,
`average` and `sum` behind one call site, selected by `teamScoringMode`, so
changing the model is a config edit rather than a refactor.

One deliberate detail: in `best` and `average`, players who did not guess are
**excluded from the average** rather than counted as zero. Punishing a team
because someone's phone died is not fun.

---

## 6. Realtime

Subscriptions on `rooms`, `teams`, `players`, `matches`, `rounds`, `guesses` and
`team_round_scores`. RLS applies to the change stream exactly as it does to
`SELECT`, so a future round's flag is never broadcast.

Three mechanisms cover each other's failure modes
([`useRoomSync.ts`](../src/hooks/useRoomSync.ts)):

| Mechanism | Purpose | Covers |
|---|---|---|
| `postgres_changes` | Sub-second propagation | The normal case |
| Heartbeat (10s) | Liveness, host migration, clock samples | Detecting the gone |
| Tick (1s) | Ask the server to pass a deadline | What realtime structurally can't see |

Realtime is treated as a *hint*, never as the source of truth: a `matches` update
announcing a new round triggers a **fetch** of that round rather than trusting the
payload to be complete and in order.

### Host migration

`maybe_migrate_host` runs opportunistically inside every heartbeat, so recovery
needs no scheduler.

A host has [`PRESENCE.hostGraceSeconds`](../src/config/game.ts) (45s) of silence
before the crown moves to the longest-present connected player. Generous
deliberately: a phone locking its screen must not cost someone the room. If
everyone has gone, the room closes rather than lingering as a ghost.

---

## 7. Duplicated logic, and how it is kept honest

Scoring and the guess-admission rules genuinely exist twice — in SQL (which
enforces) and TypeScript (which previews and explains). This is a real cost of
putting the engine in the database, and pretending otherwise would be worse than
naming it.

Two mitigations:

1. **A parity test that reads the SQL.**
   [`scoring.parity.test.ts`](../src/utils/scoring.parity.test.ts) parses
   `0003_functions.sql` for a marked constants block and fails the build if the
   numbers drift from `src/config/game.ts`. It also asserts structural
   invariants: every `SECURITY DEFINER` function pins `search_path`, no write
   grant exists for client roles, and the answer tables have no policies.

2. **One named module for the shared rules.**
   [`guessRules.ts`](../src/engine/guessRules.ts) holds the admission logic in a
   single testable place, and the client uses it so the UI never offers an action
   the database is going to refuse. It is documented as *not* a security control.

The client copy is a **user-experience optimisation**. The database copy is the
rule.

---

## 8. Maps

### The style is hand-built, and that is the point

[`src/lib/mapStyle.ts`](../src/lib/mapStyle.ts) constructs a MapLibre style
directly over OpenFreeMap's vector tiles, with **no symbol layers of any kind**.

A stock style renders "Jordan" across Jordan, which turns Stage 1 into a reading
exercise. Stripping labels out of a downloaded style at runtime would work, but
it would make the game's core fairness depend on the internals of a third-party
file that can change without warning. Owning the style makes "no labels"
structural rather than incidental.

Land, water, borders and roads only — with roads appearing from zoom 6 and minor
roads from zoom 10, since at world zoom a road network is noise, while for a
precise Stage 2 pin it becomes the main reference.

`tile.openstreetmap.org` is deliberately **not** used: it is a donated community
service whose tile usage policy forbids this kind of traffic. OpenFreeMap
self-hosts planet tiles for exactly this purpose, with no key and no account.

### Flags

`flag-icons` SVGs, copied into `public/flags` at build time by
[`copy-flags.mjs`](../scripts/copy-flags.mjs) and served as individual files.

Importing the package's stylesheet instead would declare a class for every flag
in the world; Vite follows those, emitting ~1,000 SVG assets and a **486 kB**
stylesheet that every visitor downloads before seeing the home page. Since a
match shows at most fifteen flags, serving them as files cut that to **65 kB**
and the browser fetches only what it needs.

Flag *emoji* were rejected outright: they are regional-indicator pairs that
Windows deliberately does not render, so Chrome on Windows would show the letters
"JO" instead of Jordan's flag — handing the answer to every Windows player and
nobody else.

---

## 9. Street imagery

Mapillary, not Street View. Crowd-sourced and free, which means coverage is
uneven — so the design is built around that rather than assuming it away.

### Why locations are curated

~71% of the planet is ocean and most remaining land has no street photography.
Random coordinates would produce an unplayable round the overwhelming majority
of the time. [`streetLocations.ts`](../src/data/streetLocations.ts) holds 170
seed points spread across all seven regions, chosen in places with known
coverage.

### Why imagery is resolved ahead of time

`npm run seed:mapillary` runs **once, locally**, resolving a real image ID for
each seed and writing it — plus the image's *actual* coordinates, which become
the answer — into the database.

Three reasons this beats resolving at round time:

1. **Reliability.** A match never fails because a third-party search API was slow
   or rate-limited. Round generation only draws from locations with confirmed
   imagery.
2. **Secrecy.** A client-side search would have to send the answer coordinates to
   the browser to search near them.
3. **Cost.** No runtime API dependency at all.

Only rows with a resolved image are playable, so an operator who skips this step
gets a flags-only match — and the lobby says so explicitly rather than silently
shortening the match.

### Graceful failure

`reroll_street_round` swaps in a different location and restarts the exploration
clock when a client reports unusable imagery. Locations that fail three times
deactivate themselves. One dead panorama costs a few seconds, not a round.

### The limitation, stated plainly

The browser must receive a Mapillary image ID to display it, and that ID can be
resolved to coordinates through Mapillary's public API. Coordinates are never
sent to the client and nothing in the UI or network payload reveals the answer —
but a determined player with devtools could look it up.

**This is unavoidable for any client-rendered street-view game**, including the
commercial ones. It is documented rather than papered over.

---

## 10. Frontend

| Choice | Reason |
|---|---|
| **Zustand** over Redux/Context | The store is a *cache of server state*, not a reducer domain. Selectors are plain functions over a snapshot, so they test without React. |
| **Services layer** | Every server call lives in `gameService.ts` with zero game logic. If a decision ("should this be allowed?") wants to live there, it belongs in a migration. |
| **`framer-motion`** | Free, small, and the phase transitions carry real meaning — the imagery-to-map handover should feel authored, not like a glitch. |
| **Lazy chunks** | MapLibre (800 kB) and MapillaryJS (1 MB) load only when a match needs them. The landing page most visitors see stays small. |
| **Error boundaries around both map engines** | Both touch WebGL. A driver-level failure should cost a round, not the match. |

### Accessibility

Not treated as a coat of paint: focus is visible and never removed without a
replacement, the modal traps and restores focus, live regions announce timer and
score changes, all controls are keyboard-reachable, tap targets clear 44 px, and
`prefers-reduced-motion` disables animation while leaving every number intact.

One game-specific detail: the flag's accessible name is deliberately *withheld*
during a live round (`hideName`), because `alt="Flag of Jordan"` would read the
answer aloud to a screen-reader user.

---

## 11. What was deliberately not built

- **A Node backend** — would have made several things easier and broken the
  primary constraint.
- **Supabase Edge Functions** — free, and a reasonable place for Mapillary
  resolution, but they add a CLI deploy step to the setup. A local one-off script
  achieves the same result with less operator burden.
- **Per-second timer writes** — would have burned the realtime budget for nothing.
- **A cron for round advancement** — `tick_match` covers it for free; the residual
  "everyone closed their tab" case is documented.
- **Accounts** — the brief ruled them out, and anonymous auth provides everything
  they would have.
- **All individual pins on the results map** — 24 markers is confetti. Team-best
  pins tell the story.

---

## 12. Verification

| Layer | Coverage |
|---|---|
| **Unit** (Vitest, 156 tests) | Haversine vs. known distances, scoring curve, team aggregation, standings and tie-breaks, validation, clock calibration, store selectors |
| **State machine** | Every transition, exhaustive walkthroughs, invariants over the whole phase table |
| **Integration** (`matchFlow.test.ts`) | A full match through the real engine modules — deadline expiry, late submission, duplicate submission, auto-lock, 24-client tick races |
| **Parity** | Parses the SQL and fails on constant drift or a missing `search_path` pin |
| **Database** (`npm run test:db`) | A complete match against real PostgreSQL, three authenticated users, RLS active, including every anti-cheat case, host migration and reconnection |

The database test is the one that matters most, because the engine is SQL — and
it is the one that found the Stage 2 exploration bug described in §4.

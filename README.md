# Fare/time: is the cheaper flight worth your time?

A small production-style web app for one question: **should I pay more for a faster flight, or save money and spend more time?**
Built for the IE NYC *Data Visualization* course (Sessions 1 to 6), from synthetic course data up to live fares, AI, an n8n agent
and a production audit.

**Live app:** https://flight-tradeoffs.vercel.app (no sign-in needed)
**Direct pages:** [Search](https://flight-tradeoffs.vercel.app/live.html) · [Tracked trips](https://flight-tradeoffs.vercel.app/tracked.html) · [Analysis (course dashboard)](https://flight-tradeoffs.vercel.app/)

| Search | Tracked trips |
|---|---|
| ![Search](docs/screenshots/search.jpg) | ![Tracked trips](docs/screenshots/tracked.jpg) |

> A 2-page summary for readers in a hurry: [`docs/Fare-time-write-up.pdf`](docs/Fare-time-write-up.pdf).

## What you can do

* **Search** a one-way route and date with live Google Flights fares. Every option is ranked by *real cost = fare + your time*; a slider says what one hour of your time is worth.
* **Tracked trips**: five trips are checked every morning and stored in Supabase. See the best deal today, which trips fit your budget, price history, and every flight option.
  Change a trip's budget (with a reason, an audit trail and protection against two people overwriting each other), create a Trello task or a GitHub issue from what you see. (The *Email this* button is on the Analysis pages.)
* **Ask your data**: ask questions in plain English ("Is Chicago within my budget?"). The AI only knows the numbers on the page and refuses everything else.
* **Explain with AI** and **Smart alerts**: the AI explains a price move and proposes one action (email, budget, task or issue). **Nothing happens until you approve**, and every decision is logged (who, when).
* **Agent with a rule book** (n8n): an agent reads [`guide/trip-guide.md`](guide/trip-guide.md), decides if a trip record is *ready* or *needs info*, saves it in Supabase and the page reads it back.
* **Analysis** (Sessions 1 to 3): the synthetic course dataset: overview, *where* the stop pays off, *when* it pays off, every flight, and three insights with a decision table.

## How it is built

```
Browser (static HTML/CSS/JS, Vercel)
   │  never holds a secret key
   ├── /api/*  Vercel serverless functions ── SerpApi (fares) · Resend (email) · Trello · GitHub · Gemini (AI) · n8n webhooks
   └── Supabase edge functions ── SQL functions ── Postgres (RLS on, no public policies)
                                        ▲
         daily cron -> track-prices edge function -> SerpApi            n8n workflow -> save_agent_result
```

| Part | Where | Notes |
|---|---|---|
| Front end | root `*.html`, `*.js`, `*.css` | No framework, no build step. Charts are hand-made SVG with a table alternative and tooltips. |
| API routes | [`api/`](api) | Keys live only in Vercel environment variables ([`.env.example`](.env.example) lists the names). A shared guard ([`api/_guard.js`](api/_guard.js)) only answers requests from the app and rate-limits each visitor; every route validates input on the server and is idempotent where it creates something. |
| Database | [`supabase/schema.sql`](supabase/schema.sql), [`seed.sql`](supabase/seed.sql) | Every table has RLS on and **no** policies, so the public key reads and writes nothing directly. |
| Edge functions | [`supabase/functions/`](supabase/functions) | `tracker-read`, `tracker-edit`, `tracker-decisions`, `tracker-results`, `track-prices`, `agent-save`. They hold the service-role key; `agent-save` also requires a shared secret. |
| n8n agent | [`docs/N8N.md`](docs/N8N.md) | Three webhooks, decision tree with a Switch, fixed save nodes. |
| Reference file for the agent | [`guide/trip-guide.md`](guide/trip-guide.md) | Rules R1 and R2, version 2. |

### Design choices worth knowing
* **AI proposes, a person approves.** The model never writes anything; the approve button calls the real action and logs the decision.
* **Server-side everything that matters**: validation, budgets, rate of change, stale-edit detection (`revision` + previous value) and an append-only `budget_changes` log.
* **Read paths are separate from write paths**: the page saves through n8n, then reads back through a different function, so what it shows is what the database holds.
* **Course demos are tucked away** under *More tools* on the Tracked page so a visitor sees the fares first.

## Run it yourself
1. Create a Supabase project. Run [`supabase/schema.sql`](supabase/schema.sql), then [`seed.sql`](supabase/seed.sql). Deploy the six functions in `supabase/functions` and set the secrets `SERPAPI_KEY` and `AGENT_SAVE_SECRET` (same value as `N8N_WEBHOOK_SECRET`).
   (`schema.sql` was reconstructed from the live database; review it before running it on a project that already has data.)
2. Import the app into Vercel (framework: *Other*, no build command). Add the variables from [`.env.example`](.env.example).
   Point the `FEED`/`ANON` constants in `api/*.js` and the Supabase URL in the page scripts at your project (search for `csrskpnjarpvpkgdpcww`).
3. Optional: recreate the n8n workflow from [`docs/N8N.md`](docs/N8N.md) and set `N8N_WEBHOOK_URL` / `N8N_WEBHOOK_SECRET`.

## Quality and honesty
A full production-readiness audit (24 checks across data, software, AI and the agent) is in [`docs/AUDIT.md`](docs/AUDIT.md), with a scorecard,
the evidence and **ten GitHub issues** for everything that failed. The two **high** findings were then **fixed and re-tested**:
the n8n save now goes through a secret-protected edge function and the public key can no longer write ([#2](../../issues/2)), and every API route only
answers requests from the app itself and is rate-limited ([#4](../../issues/4)). The flaky AI ("busy" errors, [#6](../../issues/6)) was fixed too: the golden-set score went from 10/12 and 11/12 to 12/12 and 12/12. What is left are medium and low issues, listed openly.
The audit states one residual risk plainly: without user accounts, a script that forges the `Origin` header is limited by the rate limit but not blocked.
The Supabase *anon* key appears in the page code on purpose: it is a public key and, with RLS on and no policies, cannot read or write tables.

## Data and credits
Fares: Google Flights through [SerpApi](https://serpapi.com), one-way economy, 1 adult, USD (confirm on the airline site before booking).
Course dataset: synthetic (seed 42), 504 itineraries x 2 price checks, not real quotes. AI: Google Gemini.

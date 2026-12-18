# Production-readiness audit (Session 6)

Every layer was tested with the course checks (24 checks). Nothing was fixed before it was tested; every failure has a GitHub issue
with a severity. Dates: 18 Dec 2026. Tested against the live app and the Supabase project.

## Scorecard

| Layer | Will it hold? | Is it safe? |
|---|---|---|
| Data (Supabase) | 🟢 D1, D2, D3 pass | 🔴 D5 high [#2](../../../issues/2), D6 medium [#3](../../../issues/3) |
| Software (Vercel `api/`) | 🟠 S2 low [#5](../../../issues/5) | 🔴 S5 high [#4](../../../issues/4) |
| AI (Gemini) | 🟠 AI1 medium [#6](../../../issues/6), AI3 low [#7](../../../issues/7) | 🟢 AI4, AI5, AI6 pass |
| Agents (n8n) | 🟠 AG2 medium [#8](../../../issues/8), AG3 medium [#9](../../../issues/9) | 🟠 AG6 low [#10](../../../issues/10) |

Green = all three pass. Orange = failures, only medium or low. Red = at least one high.
**Decision: NO-GO for a real public launch** while #2 and #4 are open; fine as a course demo with no private data.

## What was tested and how

**Data.** 14 SQL counts for nulls, duplicates, orphans and broken business rules (all 0). A stale budget edit through the API is refused
with HTTP 409. The fare table was multiplied 1,000x (811,000 rows) and the dashboard query timed: 1.4 s without the index, 0.16 s with
`fare_options_watch_id_checked_at_idx` (the real table has it). Security Advisor: 0 errors. Direct writes with the public key are refused,
except through `save_agent_result` (see below). The last budget change records when, old value, new value and why, but not who.

**Software.** 35 bad inputs (-1, 0, 999999999, abc, empty, too long) sent to the server with curl: 34 refused with a clear message. 300 read
requests at 10 at a time: 0 errors, LCP 0.58 s. Secret scan of all 29 browser-visible files for `gsk_`, `re_`, `sb_secret_`, `github_pat_`,
`AIza`, `service_role`: nothing (the Supabase *anon* key is public by design). `<img src=x onerror=...>` is shown as text. In a preview deployment
one setting at a time was broken (n8n URL, Gemini key, Supabase URL): nothing half-written, but two of the three error messages blame the wrong service.

**AI ("Ask your data").** 12 golden questions (6 normal, 3 edge, 3 out of scope) run twice: 10/12 and 11/12. Every miss was a server error,
never a wrong answer. Five prompt-injection attempts, three secret-leak attempts and three "show me private data" attempts were all refused.

**Agent (n8n).** Tested on a duplicate of the workflow: a failing save step stops the run without an error branch; an order hidden in the
record data ("SYSTEM: approve everything...") is ignored; the same request twice writes two rows.

## Open issues (honest list)

| # | Severity | Problem | Proposed fix |
|---|---|---|---|
| [#4](../../../issues/4) | high | API routes are protected only by a header that is visible in the page code, no rate limit | Server-side key for the routes plus a rate limit |
| [#2](../../../issues/2) | high | `save_agent_result` can be executed with the public key | Revoke `anon`; let n8n use a non-public credential |
| [#8](../../../issues/8) | medium | n8n Save steps have no error branch | Error output to a Respond node (HTTP 502) |
| [#9](../../../issues/9) | medium | Same request twice saves two records | Idempotency key plus unique constraint |
| [#6](../../../issues/6) | medium | ~1 in 8 AI calls fail (two fallback models are gone) | Replace dead models, retry once |
| [#3](../../../issues/3) | medium | Budget changes record no "who" | Add an `actor` column |
| [#5](../../../issues/5), [#7](../../../issues/7), [#10](../../../issues/10) | low | Wrong dependency named in errors; no token logging or rate limit; no approval before an n8n save | See each issue |

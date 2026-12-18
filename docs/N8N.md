# n8n agent (Session 5)

Workflow **"Fare-time hello agent"** on n8n cloud. Three webhooks, all protected by one **Header Auth** credential
(header `X-Fare-Secret`). The browser never calls n8n: Vercel functions (`api/n8n.js`, `api/guide.js`, `api/route.js`) do,
keeping the URL and secret in environment variables.

| Webhook path | Vercel route | What it does |
|---|---|---|
| `fare-time-hello` | `api/n8n.js` | An AI chain writes a one-line greeting for a project name. Proves the connection. |
| `fare-time-guide` | `api/guide.js` | An AI agent **must read `guide/trip-guide.md`** with a read-only HTTP tool, applies rule R1/R2 to the selected trip record and answers in JSON. |
| `fare-time-route` | `api/route.js` | The decision tree below. |

## Decision tree (`fare-time-route`)

```
Route Webhook
  -> Route Agent  (Gemini + ONE tool: GET the guide file; system message: read the guide, apply the named rule, return rule id + result)
  -> Validate result  (Code node: JSON must have status ready|needs_info, rule_id, reason; needs_info also needs a question; else status "error")
  -> Route by status  (Switch node, 3 outputs)
        ready      -> Build final record -> Save final record (HTTP POST to the agent-save edge function) -+
        needs_info -> Build draft + question -> Save draft (same function)                      -+-> Respond saved
        error      -> Respond error (HTTP 422, nothing is saved)
```

* **The criterion** is rule R1 in [`guide/trip-guide.md`](../guide/trip-guide.md): a record is *ready* only if it has `route`, `travel_date`,
  `budget_usd`, `lowest_today_usd` **and** `booking_deadline`. Otherwise R2 names the first missing field and the agent asks for it.
* **Writes are fixed nodes**, not tools the model can call. The model's only tool is a read of the guide.
* The saved row is read back by the page through the `tracker-results` edge function (a separate request), also after a page refresh (`?result=<id>`).

## Credentials in n8n (values are not stored here)
1. Google Gemini (PaLM) API key: used by the three model nodes.
2. Header Auth (`X-Fare-Secret`): protects the three webhooks.
3. Supabase credential (public anon key): used by the two Save nodes only to reach the `agent-save` edge function (Supabase requires a JWT).
   The write itself is authorised by the `X-Fare-Secret` header, which the Save nodes forward from the incoming webhook request
   (`{{ $('Route Webhook').first().json.headers['x-fare-secret'] }}`), so no extra secret is stored in n8n. The edge function compares it, in constant time,
   with the Supabase secret `AGENT_SAVE_SECRET`, then calls `save_agent_result` with the service role. The public key can no longer execute that function.

## Known weaknesses found in the Session 6 audit
No error branch on the Save nodes (issue #8), a repeated request saves a second row (#9) and no approval step before writing (#10).
The save function used to accept the public key (#2): **fixed**, see above. See [AUDIT.md](AUDIT.md).

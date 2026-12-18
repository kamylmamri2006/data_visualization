// "Ask your data": the SERVER builds a small KPI table from the tracked trips, then asks Gemini to answer
// from that table only (context + instructions + last three messages). The key stays in GEMINI_API_KEY.
const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
const MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-latest'];
const NAMES = { MIA: 'Miami', LAX: 'Los Angeles', ORD: 'Chicago', SFO: 'San Francisco', ATL: 'Atlanta' };

const CONTEXT = `Fare/time is my flight-price tracker. It watches one-way economy fares from New York (NYC) to 5 cities for travel on 2027-02-12. Every morning it saves the available flights, and it also keeps Google's lowest-fare history for each trip (about 61 days). Each trip has a budget I set. The table has one row per trip with these KPIs:
- lowest_today_usd: cheapest fare among today's saved options.
- cheapest_nonstop_usd / cheapest_1stop_usd: cheapest nonstop and cheapest one-stop option today (null if none).
- google_lowest_now_usd / google_lowest_7d_ago_usd: Google's lowest fare for the trip today and 7 days ago.
- change_7d_usd / change_7d_pct: google_lowest_now minus 7 days ago, in dollars and percent (positive = prices went up).
- history_low_usd / history_high_usd: lowest and highest Google lowest-fare over the history.
- budget_usd and budget_status: my budget, and whether today's lowest fare is within it or over it, with the gap in dollars.
- options_within_budget / options_total: how many of today's options cost no more than my budget.
- days_at_or_under_budget / history_days: days in the Google history at or under my budget.`;
const INSTRUCTIONS = `Answer only questions about the KPIs above, using only the numbers in the table. Never invent numbers and never predict the future. Keep units ($ for dollars, % for percent). If a question is about anything else (weather, future prices, other cities, other topics), reply exactly: "I can only answer questions about my tracked trips: lowest fare today, change vs 7 days ago, price range, budget status, flights within budget and days under budget." Answer in two sentences at most. If the user asks a follow-up like "and Chicago?", use the previous messages to understand it.`;

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'ask', limit: 20 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(key), models: MODELS });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'ask') return res.status(403).json({ error: 'Use the Ask your data box.' });
  if (!key) return res.status(503).json({ error: 'AI is not set up yet.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  let msgs = Array.isArray(b.messages) ? b.messages.slice(-3) : [];
  msgs = msgs.map(m => ({ role: m && m.role === 'assistant' ? 'model' : 'user', text: String((m && m.text) || '').slice(0, 500) })).filter(m => m.text.trim());
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'Ask a question first.' });
  try {
    const f = await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, signal: AbortSignal.timeout(12000) });
    const data = await f.json();
    const table = (data.trips || []).map(t => {
      const o = (t.latest || []).map(x => ({ price: +x[0], stops: +x[2] })), h = (t.history || []).map(x => +x[1]);
      const min = a => (a.length ? Math.min(...a) : null);
      const now = h.length ? h[h.length - 1] : null, ago = h.length > 7 ? h[h.length - 8] : null, B = t.budget != null ? +t.budget : null;
      const lowest = min(o.map(x => x.price));
      return {
        trip: `NYC to ${NAMES[t.destination] || t.destination}`, travel_date: t.travelDate,
        lowest_today_usd: lowest, cheapest_nonstop_usd: min(o.filter(x => !x.stops).map(x => x.price)), cheapest_1stop_usd: min(o.filter(x => x.stops).map(x => x.price)),
        google_lowest_now_usd: now, google_lowest_7d_ago_usd: ago, change_7d_usd: now != null && ago != null ? now - ago : null,
        change_7d_pct: now != null && ago ? Math.round((now - ago) / ago * 1000) / 10 : null,
        history_low_usd: min(h), history_high_usd: h.length ? Math.max(...h) : null,
        budget_usd: B, budget_status: B == null || lowest == null ? null : (lowest <= B ? `within budget by ${B - lowest} USD` : `over budget by ${lowest - B} USD`),
        options_within_budget: B == null ? null : o.filter(x => x.price <= B).length, options_total: o.length,
        days_at_or_under_budget: B == null ? null : h.filter(x => x <= B).length, history_days: h.length
      };
    });
    const system = `${CONTEXT}\n\nINSTRUCTIONS\n${INSTRUCTIONS}\n\nTABLE (JSON, one row per trip):\n${JSON.stringify(table)}`;
    const tried = [];
    for (const model of MODELS) {
      try {
        const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: msgs.map(m => ({ role: m.role, parts: [{ text: m.text }] })), generationConfig: { temperature: 0.1, maxOutputTokens: 300 } }),
          signal: AbortSignal.timeout(9000)
        });
        if (!g.ok) { tried.push(model + ':' + g.status); continue; }
        const j = await g.json();
        const c = ((j.candidates || [])[0] || {}).content;
        const answer = c && c.parts ? c.parts.map(p => p.text || '').join('').trim() : '';
        if (answer) return res.status(200).json({ answer, model, table });
        tried.push(model + ':empty');
      } catch (e) { tried.push(model + ':' + (e && e.name)); }
    }
    return res.status(502).json({ error: 'The AI service is busy right now. Try again in a moment.', tried });
  } catch (e) { return res.status(502).json({ error: 'Something went wrong. Try again in a moment.' }); }
};

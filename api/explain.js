// "Explain with AI": the SERVER computes the figures for one trip, sends only those figures to Gemini,
// and returns the short explanation. The Gemini key lives only in the GEMINI_API_KEY env var.
const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
const INSTRUCTION = 'You explain dashboard figures to a business reader. Use only the figures provided and keep their units. In up to three sentences, describe what changed and suggest one possible reason, clearly labelled as a hypothesis. End with one thing the reader could check.';

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'explain', limit: 20 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(key), models: key ? await require('./_gemini').models(key) : [] });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'explain') return res.status(403).json({ error: 'Use the Explain with AI button.' });
  if (!key) return res.status(503).json({ error: 'AI is not set up yet.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const id = Number(b.tripId);
  if (!Number.isInteger(id) || id < 1 || id > 1000000) return res.status(400).json({ error: 'Unknown trip.' });
  let stage = 'feed';
  try {
    const f = await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, signal: AbortSignal.timeout(12000) });
    const data = await f.json();
    const t = (data.trips || []).find(x => x.id === id);
    if (!t) return res.status(404).json({ error: 'Trip not found.' });
    const h = t.history.map(x => +x[1]);
    if (h.length < 8) return res.status(200).json({ answer: 'Not enough price history yet to compare with 7 days ago.', figures: null });
    const now = h[h.length - 1], before = h[h.length - 8], change = now - before;
    const route = `NYC to ${t.destination}`;
    const figures = {
      trip: route, travel_date: t.travelDate, metric: "Google's lowest fare (USD, one-way)",
      now_usd: now, seven_days_ago_usd: before, change_usd: change, change_percent: Math.round(change / before * 1000) / 10,
      lowest_in_history_usd: Math.min(...h), highest_in_history_usd: Math.max(...h), history_days: h.length,
      my_budget_usd: t.budget != null ? +t.budget : null
    };
    stage = 'ai';
    const g = await require('./_gemini').generate(key,
      { systemInstruction: { parts: [{ text: INSTRUCTION }] }, contents: [{ role: 'user', parts: [{ text: 'Figures: ' + JSON.stringify(figures) }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 400 } },
      j => { const c = ((j.candidates || [])[0] || {}).content; return (c && c.parts ? c.parts.map(p => p.text || '').join('').trim() : '') || null; });
    if (g.out) return res.status(200).json({ answer: g.out, figures, model: g.model });
    return res.status(502).json({ error: g.config ? 'The AI service rejected the request (key or model problem). The owner needs to check the AI settings.' : 'The AI service is busy right now. Try again in a moment.', tried: g.tried });
  } catch (e) { return res.status(502).json({ error: 'Something went wrong. Try again in a moment.', stage, reason: String(e && e.name || e) }); }
};

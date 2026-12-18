// "Check with the guide": the SERVER builds the selected trip's record from my data and sends it to my n8n agent,
// which must read the project guide (a text file in this app) with its read tool on every run.
const crypto = require('crypto');
const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
const NAMES = { MIA: 'Miami', LAX: 'Los Angeles', ORD: 'Chicago', SFO: 'San Francisco', ATL: 'Atlanta' };

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'guide', limit: 10 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const base = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'guide') return res.status(403).json({ error: 'Use the Check with the guide button.' });
  if (!base || !secret) return res.status(503).json({ error: 'n8n is not set up yet.' });
  const url = base.replace(/[^/]+$/, 'fare-time-guide');
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const id = Number(b.tripId);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Unknown trip.' });
  const requestId = crypto.randomUUID(), t0 = Date.now();
  try {
    const f = await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, signal: AbortSignal.timeout(12000) });
    const t = ((await f.json()).trips || []).find(x => x.id === id);
    if (!t) return res.status(404).json({ error: 'Trip not found.' });
    const prices = (t.latest || []).map(x => +x[0]);
    const record = { trip_id: t.id, route: `NYC to ${NAMES[t.destination] || t.destination}`, travel_date: t.travelDate, budget_usd: t.budget != null ? +t.budget : null, lowest_today_usd: prices.length ? Math.min(...prices) : null, history_days: (t.history || []).length };
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Secret': secret }, body: JSON.stringify({ projectName: record.route, requestId, selection: record, source: 'fare-time' }), signal: AbortSignal.timeout(50000) });
    const text = await r.text();
    if (r.status === 401 || r.status === 403) return res.status(502).json({ error: 'n8n refused the secret (status ' + r.status + ').', requestId });
    if (r.status === 404) return res.status(502).json({ error: 'The guide workflow was not found in n8n (404). Is it published?', requestId });
    if (!r.ok) return res.status(502).json({ error: 'n8n returned an error (status ' + r.status + ').', requestId });
    let j = {}; try { j = JSON.parse(text); } catch (e) {}
    let out = j.output; if (typeof out === 'string') { const s = out.replace(/^```(?:json)?\s*|\s*```$/g, '').trim(); try { out = JSON.parse(s); } catch (e) { out = { raw: out }; } }
    if (!out || typeof out !== 'object') return res.status(502).json({ error: 'n8n answered without an assessment.', requestId });
    return res.status(200).json({ record, assessment: { rule_id: out.rule_id || null, result: out.result || null, evidence: out.evidence || null, missing_field: out.missing_field || null, guide_version: out.guide_version || null, raw: out.raw || null }, requestId: j.requestId || requestId, ms: Date.now() - t0 });
  } catch (e) { return res.status(502).json({ error: 'No answer from n8n. Try again in a moment.', requestId }); }
};

// "AI suggestions": the SERVER checks the rule on every dashboard load. If a trip meets it, Gemini picks ONE of my
// four actions and writes a draft. This endpoint only PROPOSES; nothing is sent or changed here.
const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
const MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-latest'];
const NAMES = { MIA: 'Miami', LAX: 'Los Angeles', ORD: 'Chicago', SFO: 'San Francisco', ATL: 'Atlanta' };
const ACTIONS = ['email', 'budget', 'task', 'issue'];
const cache = new Map();

const SYSTEM = `You help the owner of a flight-fare tracker decide what to do when a fare moves a lot. For EACH observation choose exactly ONE action from this list and write a short draft:
- "email": email the owner a short summary (draft = subject + body).
- "budget": change that trip's budget in USD (draft = reason in body, and newBudget = a whole number between 20 and 5000). Only choose this if a new budget clearly makes sense from the numbers.
- "task": create a Trello task for the owner to follow up (draft = card title + description).
- "issue": open a GitHub issue asking for a technical or data investigation (draft = title + description).
Rules: use only the numbers provided, keep their units, never invent numbers, label any cause as a hypothesis, and never say an action has already been done: the owner must approve it first. Keep each body under 600 characters.
Reply with ONLY a JSON array, one object per observation, in the same order: [{"tripId": number, "action": "email"|"budget"|"task"|"issue", "title": string, "body": string, "newBudget": number or null, "rationale": string (one sentence: why this action)}]`;

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'suggest', limit: 20 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const key = (process.env.GEMINI_API_KEY || '').trim();
  const threshold = Math.min(50, Math.max(1, Number(new URL(req.url, 'http://x').searchParams.get('threshold')) || 10));
  const rule = `A trip's lowest fare moves ${threshold}% or more compared with the average of the previous 7 days of Google's lowest fare.`;
  try {
    const f = await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, signal: AbortSignal.timeout(12000) });
    const data = await f.json();
    const hit = [];
    for (const t of data.trips || []) {
      const h = (t.history || []).map(x => +x[1]); if (h.length < 8) continue;
      const now = h[h.length - 1], prev = h.slice(-8, -1), avg = prev.reduce((a, b) => a + b, 0) / prev.length, pct = (now - avg) / avg * 100;
      if (Math.abs(pct) < threshold) continue;
      hit.push({ tripId: t.id, id: `${t.id}-${t.history[t.history.length - 1][0]}`, route: `NYC to ${NAMES[t.destination] || t.destination}`, observation: { now_usd: now, prev7_avg_usd: Math.round(avg * 10) / 10, change_pct: Math.round(pct * 10) / 10, direction: pct > 0 ? 'up' : 'down', budget_usd: t.budget != null ? +t.budget : null, revision: t.revision ?? null, as_of: t.history[t.history.length - 1][0] } });
    }
    hit.sort((a, b) => Math.abs(b.observation.change_pct) - Math.abs(a.observation.change_pct));
    const top = hit.slice(0, 3);
    const base = { rule, threshold, checkedAt: new Date().toISOString(), triggered: hit.length };
    if (!top.length) return res.status(200).json({ ...base, proposals: [], note: 'Rule not met: nothing needs attention.' });
    if (!key) return res.status(200).json({ ...base, proposals: [], note: 'AI is not set up yet.' });

    const ck = threshold + '|' + top.map(x => x.id).join(',');
    const hitCache = cache.get(ck); if (hitCache && Date.now() - hitCache.at < 600000) return res.status(200).json({ ...base, proposals: hitCache.proposals, cached: true });

    const user = 'Observations (JSON):\n' + JSON.stringify(top.map(x => ({ tripId: x.tripId, trip: x.route, ...x.observation })));
    const tried = [];
    for (const model of MODELS) {
      try {
        const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 1500, responseMimeType: 'application/json' } }),
          signal: AbortSignal.timeout(12000)
        });
        if (!g.ok) { tried.push(model + ':' + g.status); continue; }
        const j = await g.json();
        const c = ((j.candidates || [])[0] || {}).content;
        let text = c && c.parts ? c.parts.map(p => p.text || '').join('') : '';
        text = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
        const arr = JSON.parse(text);
        const proposals = [];
        for (const x of top) {
          const p = (Array.isArray(arr) ? arr : []).find(o => Number(o.tripId) === x.tripId);
          if (!p || !ACTIONS.includes(p.action)) continue;
          let nb = p.action === 'budget' ? Math.round(Number(p.newBudget)) : null;
          if (p.action === 'budget' && !(nb >= 20 && nb <= 5000 && x.observation.budget_usd != null && nb !== x.observation.budget_usd)) { p.action = 'task'; nb = null; }
          proposals.push({ id: x.id, tripId: x.tripId, route: x.route, observation: x.observation, action: p.action, draft: { title: String(p.title || '').slice(0, 150), body: String(p.body || '').slice(0, 900), newBudget: nb }, rationale: String(p.rationale || '').slice(0, 250), model });
        }
        if (!proposals.length) { tried.push(model + ':empty'); continue; }
        cache.set(ck, { at: Date.now(), proposals });
        return res.status(200).json({ ...base, proposals });
      } catch (e) { tried.push(model + ':' + (e && e.name)); }
    }
    return res.status(200).json({ ...base, proposals: [], note: 'The AI is busy right now, so no suggestion yet. Reload to try again.', tried });
  } catch (e) { return res.status(502).json({ error: 'Could not check the rule. Try again in a moment.' }); }
};

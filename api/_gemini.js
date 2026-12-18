// Shared Gemini caller (fixes GitHub issue #6: "The AI service is busy" on about 1 in 8 calls).
// Why it failed: the routes used a hard-coded list of model names, and two of them no longer exist (HTTP 404), so when
// the first model was overloaded (503) or slow there was nothing useful to fall back to.
// Now: (1) ask Google which models this key can really use and pick the fast "flash" ones, (2) try them in order,
// (3) retry the list once after a short pause, because a 503 is usually gone a second later, (4) stop early and say so
// when the key itself is rejected, instead of pretending the service is busy.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const FALLBACK = ['gemini-flash-lite-latest', 'gemini-flash-latest'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let cache = { at: 0, models: null };

async function models(key) {
  if (cache.models && Date.now() - cache.at < 30 * 60 * 1000) return cache.models;
  try {
    const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const names = ((await r.json()).models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => String(m.name).replace(/^models\//, ''))
        .filter(n => /^gemini-.*flash/.test(n) && !/(image|tts|live|audio|embedding|robotics|computer|thinking|exp|preview)/.test(n))
        // aliases that always point to the current version first, then the lighter (faster) models, then newer names
        .sort((a, b) => (/latest/.test(b) - /latest/.test(a)) || (/lite/.test(b) - /lite/.test(a)) || b.localeCompare(a));
      const list = [...new Set(names)].slice(0, 4);
      if (list.length) { cache = { at: Date.now(), models: list }; return list; }
    }
  } catch (e) { /* fall through to the safe list */ }
  return FALLBACK;
}

// accept(json, model) must return a truthy result, or a falsy value to try the next model.
// Returns { out, model, tried } on success, { out: null, tried, config } on failure (config = the key was rejected).
async function generate(key, body, accept, { timeoutMs = 9000, budgetMs = 28000 } = {}) {
  const t0 = Date.now(), tried = [], list = await models(key);
  const order = [...list, ...list];
  for (let i = 0; i < order.length; i++) {
    const left = budgetMs - (Date.now() - t0);
    if (left < 1500) break;
    if (i === list.length) await sleep(800);                      // short pause before the second pass
    const m = order[i];
    try {
      const g = await fetch(`${BASE}/models/${m}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body), signal: AbortSignal.timeout(Math.min(timeoutMs, left))
      });
      if (!g.ok) {
        tried.push(m + ':' + g.status);
        if (g.status === 401 || g.status === 403 || g.status === 400) { if (g.status !== 400 || tried.length >= list.length) return { out: null, tried, config: true }; }
        if (g.status === 404) cache = { at: 0, models: null };    // the list was stale: ask Google again next time
        continue;
      }
      const out = accept(await g.json(), m);
      if (out) return { out, model: m, tried };
      tried.push(m + ':empty');
    } catch (e) { tried.push(m + ':' + (e && e.name)); }
  }
  return { out: null, tried, config: false };
}

module.exports = { generate, models };

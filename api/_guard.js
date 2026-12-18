// Shared guard for every /api route (fixes GitHub issue #4).
// 1) Only requests that really come from the Fare/time pages are answered. A browser always tells the server where a
//    request came from (Origin / Sec-Fetch-Site / Referer); anything else (curl, scripts, other sites) gets 403.
// 2) Each visitor (IP) may call each route only a few times per minute, and the whole API only a limited number of
//    times per hour (HTTP 429), so nobody can burn the AI, email, search or GitHub quota.
// Limits are kept in memory per serverless instance: simple and free, and good enough for a public demo with no login.
const APP = ['https://flight-tradeoffs.vercel.app', 'https://flight-tradeoffs-kamyl.vercel.app'];
const hits = new Map();

const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';

function fromApp(req) {
  const origin = req.headers.origin, site = req.headers['sec-fetch-site'], ref = String(req.headers.referer || '');
  if (origin) return APP.includes(origin);
  if (site) return site === 'same-origin';
  return APP.some(o => ref.startsWith(o + '/'));          // very old browsers that send neither header
}

function hit(key, limit, windowMs, now) {
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return Math.ceil((windowMs - (now - arr[0])) / 1000); }
  arr.push(now); hits.set(key, arr); return 0;
}

// returns true when it already answered (blocked): the route must then `return`
module.exports = function guard(req, res, { name, limit = 15 } = {}) {
  if (!fromApp(req)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({ error: 'This endpoint only answers requests made from the Fare/time app.' });
    return true;
  }
  const now = Date.now(), ip = ipOf(req);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600000) hits.delete(k);
  const wait = hit(`${ip}|${name}`, limit, 60000, now) || hit(`${ip}|all`, 150, 3600000, now);
  if (wait) {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Retry-After', String(wait));
    res.status(429).json({ error: `Too many requests. Please wait ${wait} seconds and try again.` });
    return true;
  }
  return false;
};

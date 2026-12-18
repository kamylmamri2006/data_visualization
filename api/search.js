// Live one-way fare search via SerpApi (Google Flights). The API key stays server-side.
// Identical searches are cached at the edge for 6 hours to protect the free quota.
const CODES = /^[A-Z]{3}(,[A-Z]{3}){0,2}$/;

function slim(o) {
  const legs = o.flights || [];
  const first = legs[0] || {}, last = legs[legs.length - 1] || {};
  return {
    price: o.price,
    minutes: o.total_duration,
    stops: Math.max(legs.length - 1, 0),
    airlines: [...new Set(legs.map(l => l.airline).filter(Boolean))],
    logo: o.airline_logo || first.airline_logo || null,
    from: first.departure_airport && first.departure_airport.id,
    to: last.arrival_airport && last.arrival_airport.id,
    depart: first.departure_airport && first.departure_airport.time,
    arrive: last.arrival_airport && last.arrival_airport.time,
    flights: legs.map(l => l.flight_number).filter(Boolean),
    overnight: legs.some(l => l.overnight) || (o.layovers || []).some(l => l.overnight),
    delays: legs.some(l => l.often_delayed_by_over_30_min),
    layovers: (o.layovers || []).map(l => ({ id: l.id, name: l.name, minutes: l.duration, overnight: !!l.overnight }))
  };
}

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'search', limit: 10 })) return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const q = req.query || {};
  const from = String(q.from || '').toUpperCase(), to = String(q.to || '').toUpperCase(), date = String(q.date || '');
  const d = new Date(date + 'T12:00:00Z'), today = new Date(), max = new Date(Date.now() + 330 * 864e5);
  today.setUTCHours(0, 0, 0, 0);
  if (!CODES.test(from) || !CODES.test(to) || from === to) return res.status(400).json({ error: 'Use 3-letter airport codes, e.g. JFK and MIA.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(d) || d < today || d > max) return res.status(400).json({ error: 'Pick a date between today and about 11 months from now.' });
  const key = process.env.SERPAPI_KEY;
  if (!key) return res.status(503).json({ error: 'Live search is not configured yet.' });

  const u = new URL('https://serpapi.com/search.json');
  Object.entries({ engine: 'google_flights', departure_id: from, arrival_id: to, outbound_date: date, type: '2',
    adults: '1', travel_class: '1', currency: 'USD', hl: 'en', gl: 'us', api_key: key }).forEach(([k, v]) => u.searchParams.set(k, v));
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) {
      const none = /no results|hasn't returned any results/i.test(j.error || '');
      res.setHeader('Cache-Control', none ? 's-maxage=3600' : 'no-store');
      return res.status(none ? 200 : 502).json(none ? { options: [], insights: null, checkedAt: new Date().toISOString() } : { error: 'The fare service did not answer. Try again in a moment.' });
    }
    const options = [...(j.best_flights || []), ...(j.other_flights || [])].filter(o => typeof o.price === 'number' && o.total_duration).map(slim);
    const pi = j.price_insights || null;
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=3600');
    return res.status(200).json({
      query: { from, to, date }, options,
      insights: pi ? { lowest: pi.lowest_price, level: pi.price_level, typical: pi.typical_price_range || null,
        history: (pi.price_history || []).map(([t, p]) => [t, p]) } : null,
      checkedAt: new Date().toISOString(), source: 'Google Flights via SerpApi'
    });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'The fare service did not answer. Try again in a moment.' });
  }
};

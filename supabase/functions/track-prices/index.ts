// Daily fare tracker: checks each watched trip once via SerpApi (Google Flights) and stores every option.
// Runs at most once per 20h (enforced in the database), so extra calls cannot burn the SerpApi quota.
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });

function slim(o: any) {
  const legs = o.flights || [];
  const first = legs[0] || {}, last = legs[legs.length - 1] || {};
  return {
    price: o.price, minutes: o.total_duration, stops: Math.max(legs.length - 1, 0),
    airlines: [...new Set(legs.map((l: any) => l.airline).filter(Boolean))],
    from: first.departure_airport?.id, to: last.arrival_airport?.id,
    depart: first.departure_airport?.time, arrive: last.arrival_airport?.time,
    flights: legs.map((l: any) => l.flight_number).filter(Boolean),
    overnight: legs.some((l: any) => l.overnight) || (o.layovers || []).some((l: any) => l.overnight),
    delays: legs.some((l: any) => l.often_delayed_by_over_30_min),
    layovers: (o.layovers || []).map((l: any) => ({ id: l.id, name: l.name, minutes: l.duration, overnight: !!l.overnight }))
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = Deno.env.get('SERPAPI_KEY');
  if (!key) return json({ error: 'SERPAPI_KEY secret is not set' }, 503);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const { data: begin, error: e1 } = await db.rpc('tracker_begin_run');
  if (e1) return json({ error: 'begin failed' }, 500);
  if (!begin.allowed) return json({ skipped: 'already ran in the last 20 hours' });

  let searches = 0, ok = 0; const notes: string[] = [];
  for (const w of begin.watches) {
    const u = new URL('https://serpapi.com/search.json');
    Object.entries({ engine: 'google_flights', departure_id: w.origin, arrival_id: w.destination, outbound_date: w.travel_date,
      type: '2', adults: '1', travel_class: '1', currency: 'USD', hl: 'en', gl: 'us', api_key: key }).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    try {
      searches++;
      const r = await fetch(u, { signal: AbortSignal.timeout(40000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) { notes.push(`watch ${w.id}: ${String(j.error || r.status).slice(0, 80)}`); continue; }
      const options = [...(j.best_flights || []), ...(j.other_flights || [])].filter((o: any) => typeof o.price === 'number' && o.total_duration).map(slim);
      const pi = j.price_insights;
      const insights = pi ? { lowest: pi.lowest_price, level: pi.price_level, typical: pi.typical_price_range || null, history: pi.price_history || [] } : null;
      const { data: n, error } = await db.rpc('tracker_save', { p_run: begin.run_id, p_watch: w.id, p: { options, insights } });
      if (error) { notes.push(`watch ${w.id}: save failed`); continue; }
      ok++; notes.push(`watch ${w.id}: ${n} options`);
    } catch (_e) { notes.push(`watch ${w.id}: request failed`); }
  }
  await db.rpc('tracker_finish_run', { p_run: begin.run_id, p_searches: searches, p_ok: ok, p_note: notes.join('; ') });
  return json({ run_id: begin.run_id, searches, ok, notes });
});

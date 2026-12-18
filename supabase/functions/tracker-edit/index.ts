// Protected write path for ONE field: a tracked trip's budget (USD).
// The service-role key never leaves this function. The database function validates the value,
// requires a reason, rejects stale edits (revision + previous value) and logs every change.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': 'https://flight-tradeoffs.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin'
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const watchId = Number(b.watchId), rev = Number(b.expectedRevision), oldV = Number(b.expectedOld), newV = Number(b.newBudget);
  if (![watchId, rev, oldV, newV].every(Number.isFinite)) return json({ error: 'Missing or non-numeric fields' }, 400);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('tracker_set_budget', { p_watch: watchId, p_expected_revision: rev, p_expected_old: oldV, p_new: newV, p_reason: String(b.reason || ''), p_request: String(b.requestId || '') });
  if (error || !data) return json({ error: 'Save failed. Nothing was changed.' }, 502);
  const code = data.status === 'saved' || data.status === 'duplicate' ? 200 : data.status === 'conflict' ? 409 : 400;
  return json(data, code);
});

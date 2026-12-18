// Read-only: returns one saved agent result by id, or the latest few. The table is closed to the public;
// only this function (service role) reads it, and it only answers the app's origin.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': 'https://flight-tradeoffs.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin'
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { /* empty body = list */ }
  const id = b.id ? String(b.id) : null;
  if (id && !UUID.test(id)) return json({ error: 'Bad id' }, 400);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('read_agent_results', { p_id: id });
  if (error) return json({ error: 'Could not read results.' }, 502);
  if (id) return (data && data[0]) ? json({ result: data[0] }) : json({ error: 'No saved result with that id.' }, 404);
  return json({ results: data });
});

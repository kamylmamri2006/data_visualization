// Saves WHO approved or rejected an AI suggestion, WHEN, and which action (one row per proposal).
// POST {list:true} returns the latest decisions. POST {proposalId,...} records one decision.
// The service-role key never leaves this function; the database function validates and is idempotent.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': 'https://flight-tradeoffs.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin'
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const ACTIONS = ['email', 'budget', 'task', 'issue'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  if (b.list) {
    const { data, error } = await db.rpc('tracker_list_decisions');
    if (error) return json({ error: 'Could not read the log.' }, 502);
    return json({ decisions: data });
  }
  const proposalId = String(b.proposalId || ''), decidedBy = String(b.decidedBy || '').trim();
  if (!/^[A-Za-z0-9-]{8,64}$/.test(proposalId)) return json({ error: 'Bad proposal id' }, 400);
  if (!ACTIONS.includes(b.action)) return json({ error: 'Unknown action' }, 400);
  if (!['approved', 'rejected'].includes(b.decision)) return json({ error: 'Decision must be approved or rejected' }, 400);
  if (decidedBy.length < 2 || decidedBy.length > 80) return json({ error: 'Enter who is deciding (2-80 characters)' }, 400);
  const p = { proposalId, watchId: b.watchId ?? null, rule: String(b.rule || '').slice(0, 300), observation: b.observation ?? {}, action: b.action, draft: b.draft ?? {}, decision: b.decision, decidedBy, result: b.result ?? null };
  if (JSON.stringify(p).length > 20000) return json({ error: 'Too large' }, 400);
  const { data, error } = await db.rpc('tracker_record_decision', { p });
  if (error || !data) return json({ error: 'Could not save the decision.' }, 502);
  return json(data, 200);
});

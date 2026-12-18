// Protected write path for the n8n decision tree (fixes GitHub issue #2).
// n8n used to call the database function save_agent_result with the PUBLIC anon key, so anyone could write.
// Now n8n calls this function instead. It requires the shared secret header X-Fare-Secret (the same secret that
// already protects the n8n webhooks, stored here as the secret AGENT_SAVE_SECRET). The database function itself
// is no longer executable by the public key: only this function (service role) can call it.
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// constant-time comparison so the secret cannot be guessed by timing
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const secret = (Deno.env.get('AGENT_SAVE_SECRET') || '').trim();
  if (!secret) return json({ error: 'Not configured' }, 503);
  if (!same((req.headers.get('x-fare-secret') || '').trim(), secret)) return json({ error: 'Forbidden' }, 403);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const s = (v: unknown) => (v == null ? null : String(v));
  if (!['ready', 'needs_info'].includes(String(b.p_status))) return json({ error: 'status must be ready or needs_info' }, 400);
  if (!s(b.p_reason) || !s(b.p_rule_id) || !s(b.p_source_record_id)) return json({ error: 'Missing fields' }, 400);
  if (b.p_record != null && JSON.stringify(b.p_record).length > 20000) return json({ error: 'Record too large' }, 400);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('save_agent_result', {
    p_source_record_id: s(b.p_source_record_id), p_status: s(b.p_status), p_rule_id: s(b.p_rule_id), p_reason: s(b.p_reason),
    p_question: s(b.p_question), p_guide_version: s(b.p_guide_version), p_record: b.p_record ?? null
  });
  if (error || !data) return json({ error: 'Save failed. Nothing was saved.' }, 422);
  return json(data, 200);
});

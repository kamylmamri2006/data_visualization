// "Test connection": the SERVER sends a project name to my n8n workflow (header-authenticated webhook)
// and returns the greeting it wrote. The webhook URL and secret live only in Vercel environment variables.
const crypto = require('crypto');

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'n8n', limit: 10 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const url = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(url && secret), missing: [!url && 'N8N_WEBHOOK_URL', !secret && 'N8N_WEBHOOK_SECRET'].filter(Boolean) });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'n8n') return res.status(403).json({ error: 'Use the Test connection button.' });
  if (!url || !secret) return res.status(503).json({ error: 'n8n is not set up yet (missing ' + [!url && 'N8N_WEBHOOK_URL', !secret && 'N8N_WEBHOOK_SECRET'].filter(Boolean).join(', ') + ').' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const projectName = String(b.projectName || '').trim();
  if (projectName.length < 1 || projectName.length > 60) return res.status(400).json({ error: 'Project name must be 1-60 characters.' });
  const requestId = crypto.randomUUID();
  const t0 = Date.now();
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Secret': secret }, body: JSON.stringify({ projectName, requestId, source: 'fare-time' }), signal: AbortSignal.timeout(25000) });
    const text = await r.text();
    let j = {}; try { j = JSON.parse(text); } catch (e) {}
    if (r.status === 401 || r.status === 403) return res.status(502).json({ error: 'n8n refused the secret (status ' + r.status + '). Check that the header secret in Vercel matches the n8n credential.', requestId });
    if (r.status === 404) return res.status(502).json({ error: 'n8n says the webhook was not found (404). Check the production URL and that the workflow is published.', requestId });
    if (!r.ok) return res.status(502).json({ error: 'n8n returned an error (status ' + r.status + ').', requestId });
    if (!j.message) return res.status(502).json({ error: 'n8n answered but without a "message" field.', requestId });
    return res.status(200).json({ message: String(j.message).slice(0, 500), projectName: j.projectName || projectName, requestId: j.requestId || requestId, ms: Date.now() - t0 });
  } catch (e) { return res.status(502).json({ error: 'No answer from n8n. Try again in a moment.', requestId }); }
};

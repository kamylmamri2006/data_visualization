// Email action via Resend. The API key and recipient live only in Vercel env vars.
// GET  /api/email -> connection status (no email is sent, no secret is returned)
// POST /api/email -> sends ONE reviewed message to the permitted recipient
const mask = e => (e ? e.replace(/^(.)[^@]*(@.*)$/, '$1•••$2') : null);

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'email', limit: 10 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = process.env.RESEND_API_KEY;
  const to = process.env.EMAIL_TO;
  const from = process.env.EMAIL_FROM || 'Fare/time <onboarding@resend.dev>';
  const testSender = /@resend\.dev>?$/i.test(from);

  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'Resend',
      configured: Boolean(key && to),
      apiKeySet: Boolean(key),
      recipient: mask(to),
      sender: from.replace(/^.*<|>.*$/g, ''),
      senderMode: testSender ? 'Resend test sender: can only deliver to the email that owns the Resend account' : 'verified custom domain',
      missing: [!key && 'RESEND_API_KEY', !to && 'EMAIL_TO'].filter(Boolean)
    });
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'compose') return res.status(403).json({ error: 'Send from the app’s email dialog.' });
  if (!key || !to) return res.status(503).json({ error: 'Email is not configured yet.' });

  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const subject = String(b.subject || '').trim(), text = String(b.text || '').trim(), source = String(b.source || '').slice(0, 300);
  const marker = String(req.headers['x-request-marker'] || '').slice(0, 64);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(marker)) return res.status(400).json({ error: 'Missing request marker.' });
  if (!subject || subject.length > 150) return res.status(400).json({ error: 'Subject must be 1–150 characters.' });
  if (!text || text.length > 5000) return res.status(400).json({ error: 'Message must be 1–5,000 characters.' });

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'fare-time-' + marker },
      body: JSON.stringify({ from, to: [to], subject, text: text + (source ? `\n\n—\nSent from Fare/time · ${source}` : ''), tags: [{ name: 'app', value: 'fare-time' }] }),
      signal: AbortSignal.timeout(15000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'Resend refused the message.', detail: j.message || j.name || r.status, marker });
    return res.status(200).json({ id: j.id, marker, status: 'accepted by Resend', to: mask(to), sentAt: new Date().toISOString() });
  } catch (e) {
    return res.status(502).json({ error: 'No answer from Resend. Retrying with the same marker cannot send twice.', marker });
  }
};

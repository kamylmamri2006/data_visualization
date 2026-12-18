// Create ONE Trello card from the app. Key and token live only in Vercel env vars.
// GET  /api/trello -> connection status (list, board, token permissions and expiry; no secrets)
// POST /api/trello -> creates one card in the permitted list (a request marker prevents duplicates)
const API = 'https://api.trello.com/1';
const LIST = () => process.env.TRELLO_LIST_ID || '6b208f3b88f7920877313a22'; // "To investigate" on Fare/time practice

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'trello', limit: 10 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = (process.env.TRELLO_KEY || '').trim(), token = (process.env.TRELLO_TOKEN || '').trim(), list = LIST();
  const auth = `key=${encodeURIComponent(key || '')}&token=${encodeURIComponent(token || '')}`;
  const get = async path => { const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}${auth}`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('Trello ' + r.status); return r.json(); };

  if (req.method === 'GET') {
    if (!key || !token) return res.status(200).json({ configured: false, missing: [!key && 'TRELLO_KEY', !token && 'TRELLO_TOKEN'].filter(Boolean) });
    const st = async path => { try { const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}${auth}`, { signal: AbortSignal.timeout(12000) }); return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : null }; } catch (e) { return { ok: false, status: 0, json: null }; } };
    const [L, T] = await Promise.all([st(`/lists/${list}?fields=name&board=true&board_fields=name,url`), st(`/tokens/${encodeURIComponent(token)}?fields=dateExpires,permissions`)]);
    if (!L.ok) return res.status(200).json({ configured: false, error: 'Could not reach the list with these credentials.', listStatus: L.status, tokenStatus: T.status, tokenLength: token.length, keyLength: key.length });
    const perm = T.ok ? (T.json.permissions || []).map(p => p.modelType + ':' + [p.read && 'read', p.write && 'write'].filter(Boolean).join('+')) : [];
    return res.status(200).json({ configured: true, list: { id: L.json.id, name: L.json.name }, board: { name: L.json.board.name, url: L.json.board.url }, tokenExpires: T.ok ? T.json.dateExpires : null, tokenInfoStatus: T.status, tokenPermissions: perm });
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'compose') return res.status(403).json({ error: 'Create the card from the app’s task dialog.' });
  if (!key || !token) return res.status(503).json({ error: 'Trello is not configured yet.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const name = String(b.title || '').trim(), desc = String(b.description || '').trim();
  const marker = String(req.headers['x-request-marker'] || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(marker)) return res.status(400).json({ error: 'Missing request marker.' });
  if (!name || name.length > 150) return res.status(400).json({ error: 'Title must be 1–150 characters.' });
  if (!desc || desc.length > 6000) return res.status(400).json({ error: 'Description must be 1–6,000 characters.' });
  const full = `${desc}\n\n---\nRequest marker: ${marker}`;
  try {
    const existing = (await get(`/lists/${list}/cards?fields=name,desc,shortUrl,idList`)).find(c => c.desc.includes('Request marker: ' + marker));
    if (existing) return res.status(200).json({ id: existing.id, url: existing.shortUrl, duplicate: true, marker });
    const r = await fetch(`${API}/cards?${auth}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idList: list, name, desc: full, pos: 'top' }), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'Trello refused the card.', detail: r.status });
    return res.status(200).json({ id: j.id, url: j.shortUrl, idList: j.idList, marker, duplicate: false });
  } catch (e) { return res.status(502).json({ error: 'No answer from Trello. Retrying with the same marker cannot create a second card.', marker }); }
};

// Create ONE GitHub issue from the app. The fine-grained token lives only in Vercel env vars.
// GET  /api/github -> connection status (repo, issues enabled, token expiry; no secrets)
// POST /api/github -> creates one issue in the permitted repository (a request marker prevents duplicates)
const API = 'https://api.github.com';
const REPO = () => process.env.GITHUB_REPO || 'kamylmamri2006/data_visualization';

module.exports = async function handler(req, res) {
  if (require('./_guard')(req, res, { name: 'github', limit: 10 })) return;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const token = process.env.GITHUB_TOKEN, repo = REPO();
  const H = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fare-time-app' };
  const gh = (path, opt = {}) => fetch(API + path, { ...opt, headers: { ...H, ...(opt.headers || {}) }, signal: AbortSignal.timeout(12000) });

  if (req.method === 'GET') {
    if (!token) return res.status(200).json({ configured: false, missing: ['GITHUB_TOKEN'] });
    try {
      const r = await gh('/repos/' + repo);
      if (!r.ok) return res.status(200).json({ configured: false, error: 'The token cannot reach ' + repo + ' (status ' + r.status + ').' });
      const j = await r.json();
      return res.status(200).json({ configured: true, repo: j.full_name, url: j.html_url, private: j.private, hasIssues: j.has_issues, tokenExpires: r.headers.get('github-authentication-token-expiration') || null, tokenType: token.startsWith('github_pat_') ? 'fine-grained' : 'other' });
    } catch (e) { return res.status(200).json({ configured: false, error: 'Could not reach GitHub.' }); }
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (req.headers['x-fare-time'] !== 'compose') return res.status(403).json({ error: 'Create the issue from the app’s dialog.' });
  if (!token) return res.status(503).json({ error: 'GitHub is not configured yet.' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const title = String(b.title || '').trim(), body = String(b.description || '').trim();
  const marker = String(req.headers['x-request-marker'] || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(marker)) return res.status(400).json({ error: 'Missing request marker.' });
  if (!title || title.length > 200) return res.status(400).json({ error: 'Title must be 1–200 characters.' });
  if (!body || body.length > 8000) return res.status(400).json({ error: 'Description must be 1–8,000 characters.' });
  try {
    const list = await gh(`/repos/${repo}/issues?state=all&per_page=100`);
    if (list.ok) { const hit = (await list.json()).find(i => !i.pull_request && (i.body || '').includes('Request marker: ' + marker)); if (hit) return res.status(200).json({ number: hit.number, url: hit.html_url, duplicate: true, marker }); }
    const r = await gh(`/repos/${repo}/issues`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body: `${body}\n\n---\nRequest marker: ${marker}` }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'GitHub refused the issue.', detail: r.status });
    return res.status(200).json({ number: j.number, url: j.html_url, marker, duplicate: false });
  } catch (e) { return res.status(502).json({ error: 'No answer from GitHub. Retrying with the same marker cannot create a second issue.', marker }); }
};

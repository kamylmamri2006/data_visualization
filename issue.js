'use strict';
/* "Open GitHub issue": drafts a technical investigation issue from the selected trip, lets me edit it,
   shows the exact repository, then creates ONE issue through /api/github (token stays on the server). */
(() => {
  const $ = id => document.getElementById(id);
  const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  let DATA = null, job = null;

  document.head.insertAdjacentHTML('beforeend', '<style>.gh-btn{margin:0}.gh .meta{display:grid;grid-template-columns:70px 1fr;gap:6px 10px;font-size:13px;background:var(--soft);border-radius:12px;padding:10px 12px}.gh .meta span{color:var(--muted);font-weight:600}.gh textarea{min-height:300px}</style>');
  document.body.insertAdjacentHTML('beforeend', `<dialog class="bdg gh" id="gh" aria-labelledby="gh-h"><form method="dialog">
    <h2 id="gh-h">Open a GitHub issue</h2>
    <div class="meta"><span>Repo</span><b id="gh-repo">checking…</b><span>Access</span><b id="gh-acc">—</b><span>Token</span><b id="gh-tok">—</b></div>
    <label>Issue title<input id="gh-t" maxlength="200" required></label>
    <label>Issue description (edit anything)<textarea id="gh-d" maxlength="8000" required></textarea></label>
    <div class="row"><span class="st" id="gh-st" aria-live="polite"></span><button type="button" class="btn" id="gh-x">Cancel</button><button type="button" class="btn go" id="gh-go">Create issue</button></div>
  </form></dialog>`);

  async function trip() {
    if (!DATA) DATA = await (await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, cache: 'no-store' })).json();
    const sel = document.querySelector('.tp[aria-pressed="true"]');
    return { t: DATA.trips[sel ? +sel.dataset.i : 0], runs: DATA.runs, lastRun: DATA.lastRun };
  }
  function compose({ t, runs, lastRun }) {
    const d = t.daily[t.daily.length - 1] || [], ns = d[1], cx = d[2], lat = t.latest.map(x => +x[0]), low = Math.min(...lat);
    const hist = t.history.map(h => +h[1]), route = `NYC → ${t.destination}`;
    const link = location.origin + '/tracked.html?trip=' + t.id;
    return {
      title: `Review: "best for you" and nonstop-vs-stop shown from only ${runs} day${runs === 1 ? '' : 's'} of own data (${route})`,
      body: `## Observed behavior
On Tracked, trip #${t.id} (${route}, travel ${t.travelDate}) shows a "best for you" fare and a nonstop-vs-stop comparison after only **${runs} saved daily check${runs === 1 ? '' : 's'}** of my own data (last run ${lastRun}).
- Own check on ${d[0]}: nonstop ${usd(ns)}, 1-stop ${usd(cx)}${ns != null && cx != null ? ' (difference ' + usd(Math.abs(ns - cx)) + ')' : ''}
- Lowest option today: ${usd(low)} of ${lat.length} options
- Google's price history for the same trip: ${hist.length} days, ${usd(Math.min(...hist))}–${usd(Math.max(...hist))}
- Budget: ${usd(+t.budget)} (revision ${t.revision}); it was raised from $150 earlier, which fixed the "over budget" symptom for this trip but not the question below.

## Expected behavior
A recommendation or comparison built from my own checks should say how many days it rests on, or stay hidden until there is a minimum sample (for example 7 days), so one snapshot is not read as a trend.

## Evidence
- App view: ${link}
- Data: Google Flights via SerpApi, stored daily in Supabase (tracker.fare_options, tracker.price_history).
- The page text already says "${runs} day${runs === 1 ? '' : 's'} of my own data so far", but the "best for you" card and the dots chart show no sample-size warning.

## Requested investigation (no code change requested yet)
1. Is the displayed value computed only from the latest run, or from all saved runs? Confirm in the tracker-read function and the dashboard query.
2. What minimum number of daily checks would make the nonstop-vs-stop comparison meaningful for this data?
3. Should the Google history (${hist.length} days) and my own checks be labeled separately where they appear together?

## Not known
The cause is not established. This may be simply a young dataset rather than a defect. Please verify before changing anything.`
    };
  }

  async function open(btn) {
    btn.disabled = true;
    try {
      const x = await trip(); const m = compose(x);
      job = { marker: newId(), done: false };
      $('gh-t').value = m.title; $('gh-d').value = m.body; $('gh-st').textContent = '';
      $('gh-go').disabled = true; $('gh-go').textContent = 'Create issue';
      $('gh-repo').textContent = 'checking…'; $('gh-acc').textContent = '—'; $('gh-tok').textContent = '—';
      $('gh').showModal();
      try {
        const s = await (await fetch('./api/github', { cache: 'no-store' })).json();
        if (!s.configured) { $('gh-repo').textContent = 'not configured'; $('gh-st').innerHTML = `<span class="bad">${esc(s.error || 'GitHub is not set up (missing ' + (s.missing || []).join(', ') + ').')}</span>`; return; }
        $('gh-repo').textContent = s.repo; $('gh-acc').textContent = `${s.private ? 'private' : 'public'} repo · Issues ${s.hasIssues ? 'enabled' : 'DISABLED'} · ${s.tokenType} token`;
        $('gh-tok').textContent = s.tokenExpires ? 'expires ' + s.tokenExpires.slice(0, 10) : 'no expiry reported';
        $('gh-go').disabled = !s.hasIssues;
      } catch (e) { $('gh-repo').textContent = 'unreachable'; }
    } finally { btn.disabled = false; }
  }
  $('gh-x').onclick = () => { $('gh').close(); console.info('[github] cancelled, no issue created'); };
  $('gh-go').onclick = async () => {
    if (!job || job.done) return;
    $('gh-go').disabled = true; $('gh-st').textContent = 'Creating…';
    try {
      const r = await fetch('./api/github', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'compose', 'X-Request-Marker': job.marker }, body: JSON.stringify({ title: $('gh-t').value, description: $('gh-d').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Not created.');
      job.done = true; $('gh-go').textContent = 'Created';
      $('gh-st').innerHTML = `<span class="ok">Created ✓ issue #${j.number} <a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(j.url)}</a><br>Request marker ${esc(j.marker)}</span>`;
      console.info('[github] created', j);
    } catch (e) { $('gh-st').innerHTML = `<span class="bad">${esc(e.message)}</span>`; $('gh-go').disabled = false; }
  };

  /* add the button next to the other actions whenever the budget panel is (re)rendered */
  const place = () => { const acts = document.querySelector('#d-budget .acts'); if (acts && !acts.querySelector('#b-issue')) { acts.insertAdjacentHTML('beforeend', ' <button type="button" class="btn gh-btn" id="b-issue">Open GitHub issue</button>'); $('b-issue').onclick = e => open(e.currentTarget); } };
  new MutationObserver(place).observe(document.body, { childList: true, subtree: true }); place();
})();

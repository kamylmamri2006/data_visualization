'use strict';
/* "Guide check": shows the selected trip's record and what my n8n agent decided after READING the guide file. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  let TRIPS = null, busy = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .gbox{margin:0 0 16px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px 18px}
    .gbox h2{font:700 18px var(--display);margin-bottom:2px}.gbox .sub2{font-size:13px;color:var(--muted);margin-bottom:10px}
    .gbox .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){.gbox .grid{grid-template-columns:1fr}}
    .gbox .rec,.gbox .res{background:var(--soft);border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.5}
    .gbox .rec b,.gbox .res h3{display:block;font:700 11px var(--display);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
    .gbox .rec dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px}.gbox .rec dt{color:var(--muted)}.gbox .rec dd{font-weight:600}
    .gbox button{border:0;border-radius:12px;background:var(--ink);color:#fff;font:700 14px var(--display);padding:9px 16px;cursor:pointer;margin-top:10px}.gbox button:disabled{opacity:.6;cursor:wait}
    .gbox .chip{display:inline-block;font:700 12px var(--display);border-radius:99px;padding:3px 10px;background:var(--ink);color:#fff;margin-right:6px}
    .gbox .ok{background:var(--good)}.gbox .no{background:var(--bad)}.gbox .meta{font-size:12px;color:var(--muted);margin-top:6px}.gbox .bad{color:var(--bad);font-weight:600}
  </style>`);
  function mount() {
    const d = $('detail'); if (!d || $('gbox')) return;
    d.insertAdjacentHTML('beforebegin', `<section class="gbox" id="gbox" aria-label="Guide check"><h2>📘 Guide check (n8n agent)</h2>
      <p class="sub2">The agent must read my trip guide file (rules R1 and R2) on every run, then judge the selected trip's record.</p>
      <div class="grid"><div class="rec"><b>Selected record</b><div id="g-rec">Choose a trip above.</div></div><div class="res"><h3>Agent result</h3><div id="g-res">Not run yet.</div></div></div>
      <button type="button" id="g-go">Check with the guide</button></section>`);
    $('g-go').onclick = run; showRec();
    document.addEventListener('click', e => { if (e.target.closest('.tp')) setTimeout(showRec, 50); });
  }
  async function trips() { if (!TRIPS) TRIPS = (await (await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, cache: 'no-store' })).json()).trips; return TRIPS; }
  async function sel() { const t = await trips(); const s = document.querySelector('.tp[aria-pressed="true"]'); return t[s ? +s.dataset.i : 0]; }
  function recHtml(r) { return '<dl>' + Object.entries(r).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null ? '<i>missing</i>' : esc(v)}</dd>`).join('') + '</dl>'; }
  async function showRec() { try { const t = await sel(); const p = t.latest.map(x => +x[0]); $('g-rec').innerHTML = recHtml({ route: 'NYC to ' + t.destination, travel_date: t.travelDate, budget_usd: t.budget, lowest_today_usd: p.length ? Math.min(...p) : null }); } catch (e) {} }
  async function run() {
    if (busy) return; busy = true; $('g-go').disabled = true; $('g-res').textContent = 'Asking the n8n agent (it reads the guide first)…';
    try {
      const t = await sel();
      const r = await fetch('./api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'guide' }, body: JSON.stringify({ tripId: t.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The check failed.');
      $('g-rec').innerHTML = recHtml(j.record);
      const a = j.assessment, good = /complete/i.test(a.result || '') && !/incomplete/i.test(a.result || '');
      $('g-res').innerHTML = `<span class="chip">${esc(a.rule_id || '?')}</span><span class="chip ${good ? 'ok' : 'no'}">${esc(a.result || 'no result')}</span>${a.missing_field ? ` first missing field: <b>${esc(a.missing_field)}</b>` : ''}<div style="margin-top:6px">${esc(a.evidence || a.raw || '')}</div><div class="meta">guide ${esc(a.guide_version || '?')} · request id ${esc(j.requestId)} · ${j.ms} ms</div>`;
    } catch (e) { $('g-res').innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    finally { busy = false; $('g-go').disabled = false; }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
})();

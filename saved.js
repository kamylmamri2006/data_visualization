'use strict';
/* "Route and save": send the selected record through my n8n decision tree (it saves a row in Supabase),
   then READ the saved row back by id with a separate request. Results can be reopened by id after a refresh. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BASE = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/';
  const FEED = BASE + 'tracker-read';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  const HDR = { Authorization: 'Bearer ' + ANON, apikey: ANON, 'Content-Type': 'application/json' };
  const when = d => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });
  let TRIPS = null, busy = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .svbox{margin:0 0 16px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px 18px}
    .svbox h2{font:700 18px var(--display);margin-bottom:2px}.svbox .sub2{font-size:13px;color:var(--muted);margin-bottom:10px}
    .svbox .row{display:flex;gap:8px;flex-wrap:wrap;align-items:end}.svbox label{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);display:flex;flex-direction:column;gap:4px}
    .svbox input{font:14px var(--sans);border:1px solid var(--line);border-radius:10px;padding:8px 10px}
    .svbox button{border:0;border-radius:12px;background:var(--ink);color:#fff;font:700 14px var(--display);padding:0 16px;min-height:38px;cursor:pointer}.svbox button:disabled{opacity:.6;cursor:wait}.svbox button.alt{background:#fff;color:var(--ink);border:1px solid var(--line)}
    .svbox .card2{margin-top:12px;background:var(--soft);border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.5}
    .svbox .chip{display:inline-block;font:700 12px var(--display);border-radius:99px;padding:3px 10px;background:var(--ink);color:#fff;margin-right:6px}.svbox .ok{background:var(--good)}.svbox .no{background:#b86a00}
    .svbox dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin-top:6px}.svbox dt{color:var(--muted)}.svbox dd{font-weight:600;word-break:break-all}
    .svbox ul{list-style:none;margin-top:6px}.svbox li{font-size:13px;padding:4px 0;border-bottom:1px dashed var(--line)}.svbox li a{color:var(--cx);cursor:pointer;text-decoration:underline}
    .svbox .bad{color:var(--bad);font-weight:600}.svbox .meta{font-size:12px;color:var(--muted);margin-top:6px}
  </style>`);
  function mount() {
    const anchor = $('gbox') || $('detail'); if (!anchor || $('svbox')) return;
    const html = `<section class="svbox" id="svbox" aria-label="Route and save"><h2>💾 Route, save and reopen (n8n decision tree + Supabase)</h2>
      <p class="sub2">The agent reads my guide and returns <b>ready</b> or <b>needs_info</b>; n8n routes it with a Switch, saves a row in Supabase and returns its id. This page then reads that row back separately.</p>
      <div class="row"><label>Booking deadline (optional)<input id="sv-dl" type="date"></label><button type="button" id="sv-go">Route and save</button><button type="button" class="alt" id="sv-ls">Refresh saved results</button></div>
      <div id="sv-out" aria-live="polite"></div>
      <div class="card2"><b>Saved results (latest 10, read from Supabase)</b><ul id="sv-list"><li>Loading…</li></ul></div></section>`;
    if ($('gbox')) anchor.insertAdjacentHTML('afterend', html); else anchor.insertAdjacentHTML('beforebegin', html);
    $('sv-go').onclick = run; $('sv-ls').onclick = list;
    const rid = new URLSearchParams(location.search).get('result'); if (rid) openId(rid);
    list();
  }
  async function trips() { if (!TRIPS) TRIPS = (await (await fetch(FEED, { headers: HDR, cache: 'no-store', method: 'GET' })).json()).trips; return TRIPS; }
  async function sel() { const t = await trips(); const s = document.querySelector('.tp[aria-pressed="true"]'); return t[s ? +s.dataset.i : 0]; }
  async function read(id) { const r = await fetch(BASE + 'tracker-results', { method: 'POST', headers: HDR, body: JSON.stringify(id ? { id } : {}) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not read the saved result.'); return j; }
  function show(r, note) {
    const draft = r.status === 'needs_info';
    $('sv-out').innerHTML = `<div class="card2"><span class="chip ${draft ? 'no' : 'ok'}">${esc(r.status)}</span><span class="chip">${esc(r.record_kind === 'final' ? 'final record' : 'draft')}</span><span class="chip">${esc(r.rule_id)}</span>
      <div style="margin-top:6px">${esc(r.reason)}</div>${r.question ? `<div style="margin-top:6px"><b>Follow-up question:</b> ${esc(r.question)}</div>` : ''}
      <dl><dt>saved row id</dt><dd>${esc(r.id)}</dd><dt>source record</dt><dd>trip ${esc(r.source_record_id)}</dd><dt>guide version</dt><dd>${esc(r.guide_version || '?')}</dd><dt>created</dt><dd>${esc(when(r.created_at))}</dd></dl>
      <div class="meta">${esc(note || 'Read back from Supabase by id.')} Reopen any time with <b>?result=${esc(r.id)}</b></div></div>`;
  }
  async function openId(id) { try { const j = await read(id); show(j.result, 'Reopened from Supabase by id (separate read).'); } catch (e) { $('sv-out').innerHTML = `<span class="bad">${esc(e.message)}</span>`; } }
  async function list() { try { const j = await read(); $('sv-list').innerHTML = j.results.length ? j.results.map(r => `<li><span class="chip ${r.status === 'ready' ? 'ok' : 'no'}">${esc(r.status)}</span> trip ${esc(r.source_record_id)} · ${esc(when(r.created_at))} · <a data-id="${esc(r.id)}">${esc(r.id.slice(0, 8))}…</a></li>`).join('') : '<li>No saved results yet.</li>'; $('sv-list').querySelectorAll('a').forEach(a => a.onclick = () => { history.replaceState(null, '', '?result=' + a.dataset.id); openId(a.dataset.id); }); } catch (e) { $('sv-list').innerHTML = `<li class="bad">${esc(e.message)}</li>`; } }
  async function run() {
    if (busy) return; busy = true; $('sv-go').disabled = true; $('sv-out').innerHTML = '<div class="card2">Asking the n8n agent, routing and saving…</div>';
    try {
      const t = await sel();
      const r = await fetch('./api/route', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'route' }, body: JSON.stringify({ tripId: t.id, bookingDeadline: $('sv-dl').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The request failed.');
      history.replaceState(null, '', '?result=' + j.id);
      const got = await read(j.id);              // separate read of the saved row, by id
      show(got.result, `n8n saved it on the “${got.result.record_kind === 'final' ? 'ready' : 'needs_info'}” branch (${j.ms} ms, request ${j.requestId.slice(0, 8)}…). Read back from Supabase by id.`);
      list();
    } catch (e) { $('sv-out').innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    finally { busy = false; $('sv-go').disabled = false; }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
})();

'use strict';
/* "AI suggestions" card. The AI only PROPOSES; nothing runs until I press Approve.
   Approve runs my existing action (email / budget / Trello task / GitHub issue); Reject sends nothing.
   Every decision is saved (who, when, which action) in Supabase and listed in the log below the card. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  const HDR = { Authorization: 'Bearer ' + ANON, apikey: ANON, 'Content-Type': 'application/json' };
  const BASE = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/';
  const LABEL = { email: 'Email me', budget: 'Change the budget', task: 'Create a Trello task', issue: 'Open a GitHub issue' };
  const when = d => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  let proposals = [], decided = {}, busy = false;

  document.head.insertAdjacentHTML('beforeend', `<style>
    .aisug{margin:0 0 16px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px 18px}
    .aisug h2{font:700 18px var(--display);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
    .aisug .rule{font-size:13px;color:var(--muted);margin:2px 0 10px}.aisug .rule input{width:56px;font:600 13px var(--sans);border:1px solid var(--line);border-radius:8px;padding:3px 6px}
    .aisug .rule button,.aisug .row button{font:700 13px var(--display);border-radius:10px;border:1px solid var(--line);background:#fff;color:var(--ink);padding:6px 12px;cursor:pointer}
    .aisug .p{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:10px 0;background:linear-gradient(135deg,#fff7f3,#f3f6ff)}
    .aisug .what{font-size:14px;font-weight:600}.aisug .chip{display:inline-block;font:700 11px var(--display);letter-spacing:.05em;text-transform:uppercase;background:var(--ink);color:#fff;border-radius:99px;padding:3px 9px;margin:8px 0 6px}
    .aisug .why{font-size:12.5px;color:var(--muted);margin-bottom:6px}.aisug .draft{background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13px;line-height:1.45;white-space:pre-wrap}
    .aisug .draft b{display:block;margin-bottom:4px}
    .aisug .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}.aisug .row input{font:14px var(--sans);border:1px solid var(--line);border-radius:10px;padding:7px 10px;min-width:210px}
    .aisug .ok{background:var(--good)!important;color:#fff!important;border-color:var(--good)!important}.aisug .no{color:var(--bad)!important}
    .aisug .st{font-size:13px}.aisug .st.good{color:var(--good);font-weight:600}.aisug .st.bad{color:var(--bad);font-weight:600}
    .aisug .log{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}.aisug .log h3{font:700 12px var(--display);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:6px}
    .aisug .log li{font-size:13px;list-style:none;padding:4px 0;border-bottom:1px dashed var(--line)}.aisug .tag{font-weight:700}.aisug .tag.a{color:var(--good)}.aisug .tag.r{color:var(--bad)}
  </style>`);

  function mount() {
    const hero = document.querySelector('.hero'); if (!hero || $('aisug')) return;
    hero.insertAdjacentHTML('afterend', `<section class="aisug" id="aisug" aria-label="AI suggestions"><h2><span>✦ AI suggestions</span></h2>
      <p class="rule">Rule, checked every time this page loads: a trip's lowest fare moves <input id="sg-t" type="number" min="1" max="50" value="10" aria-label="Limit in percent">% or more vs the average of the previous 7 days. <button type="button" id="sg-go">Check now</button></p>
      <div id="sg-list"><p class="st">Checking the rule…</p></div>
      <div class="log"><h3>Decision log (who approved, when)</h3><ul id="sg-log"></ul></div></section>`);
    const q = new URLSearchParams(location.search).get('limit'); if (q) $('sg-t').value = q;
    $('sg-go').onclick = load;
    load();
  }
  async function logLoad() {
    try {
      const j = await (await fetch(BASE + 'tracker-decisions', { method: 'POST', headers: HDR, body: JSON.stringify({ list: true }) })).json();
      const d = j.decisions || []; decided = {}; d.forEach(x => { decided[x.proposalId] = x; });
      $('sg-log').innerHTML = d.length ? d.map(x => `<li><span class="tag ${x.decision === 'approved' ? 'a' : 'r'}">${esc(x.decision)}</span> · ${esc({ email: 'email', budget: 'budget change', task: 'Trello task', issue: 'GitHub issue' }[x.action])} · “${esc(x.title || '')}” · by <b>${esc(x.decidedBy)}</b> · ${esc(when(x.decidedAt))}${x.result && x.result.url ? ` · <a href="${esc(x.result.url)}" target="_blank" rel="noopener">link</a>` : ''}</li>`).join('') : '<li>No decisions yet.</li>';
    } catch (e) { $('sg-log').innerHTML = '<li>Could not load the log.</li>'; }
  }
  async function load() {
    const box = $('sg-list'); box.innerHTML = '<p class="st">Checking the rule…</p>';
    const th = Math.min(50, Math.max(1, Number($('sg-t').value) || 10));
    await logLoad();
    try {
      const r = await fetch('./api/suggest?threshold=' + th, { cache: 'no-store' }); const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not check.');
      proposals = j.proposals || [];
      if (!proposals.length) { box.innerHTML = `<p class="st">${esc(j.note || 'Nothing needs attention.')} (${j.triggered || 0} trip${j.triggered === 1 ? '' : 's'} met the ${th}% rule)</p>`; return; }
      box.innerHTML = proposals.map(card).join('');
      proposals.forEach(p => { if (decided[p.id]) return; $('ap-' + p.id).onclick = () => decide(p, 'approved'); $('rj-' + p.id).onclick = () => decide(p, 'rejected'); });
    } catch (e) { box.innerHTML = `<p class="st bad">${esc(e.message)}</p>`; }
  }
  function card(p) {
    const o = p.observation, d = p.draft, dec = decided[p.id];
    const what = `${esc(p.route)}: lowest fare ${usd(o.now_usd)}, ${o.direction} ${Math.abs(o.change_pct)}% vs the average of the previous 7 days (${usd(o.prev7_avg_usd)}).`;
    const body = `<div class="what">${what}</div><span class="chip">AI proposes: ${esc(LABEL[p.action])}</span><div class="why">${esc(p.rationale)}</div>
      <div class="draft"><b>${esc(d.title)}</b>${esc(d.body)}${p.action === 'budget' ? `\n\nNew budget: ${usd(d.newBudget)} (now ${usd(o.budget_usd)})` : ''}</div>`;
    if (dec) return `<div class="p" id="c-${esc(p.id)}">${body}<p class="st ${dec.decision === 'approved' ? 'good' : 'bad'}" style="margin-top:8px">${dec.decision === 'approved' ? 'Approved' : 'Rejected'} by ${esc(dec.decidedBy)} · ${esc(when(dec.decidedAt))}${dec.result && dec.result.url ? ` · <a href="${esc(dec.result.url)}" target="_blank" rel="noopener">open</a>` : ''}</p></div>`;
    return `<div class="p" id="c-${esc(p.id)}">${body}<div class="row"><input id="by-${esc(p.id)}" value="${esc(store.get('sg-by') || 'Kamyl Mamri (app owner)')}" maxlength="80" aria-label="Your name"><button type="button" class="ok" id="ap-${esc(p.id)}">Approve</button><button type="button" class="no" id="rj-${esc(p.id)}">Reject</button><span class="st" id="st-${esc(p.id)}" aria-live="polite">Nothing has been sent or changed yet.</span></div></div>`;
  }
  async function run(p) {
    const d = p.draft, h = { 'Content-Type': 'application/json', 'X-Fare-Time': 'compose', 'X-Request-Marker': p.id };
    const call = async (url, body, headers) => { const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.status === 'conflict') throw new Error(j.error || (j.status === 'conflict' ? 'The budget changed since this suggestion. Nothing was saved.' : 'The action failed.')); return j; };
    if (p.action === 'email') { const j = await call('./api/email', { subject: d.title, text: d.body, source: 'AI suggestion ' + p.id }, h); return { ok: true, id: j.id, to: j.to }; }
    if (p.action === 'task') { const j = await call('./api/trello', { title: d.title, description: d.body }, h); return { ok: true, url: j.url, id: j.id }; }
    if (p.action === 'issue') { const j = await call('./api/github', { title: d.title, description: d.body }, h); return { ok: true, url: j.url, number: j.number }; }
    const j = await call(BASE + 'tracker-edit', { watchId: p.tripId, expectedRevision: p.observation.revision, expectedOld: p.observation.budget_usd, newBudget: d.newBudget, reason: ('AI suggestion approved: ' + d.body).slice(0, 600), requestId: p.id }, HDR);
    return { ok: true, changeId: j.changeId, old: j.old, new: j.new };
  }
  async function decide(p, decision) {
    if (busy) return; busy = true;
    const by = ($('by-' + p.id).value || '').trim(), st = $('st-' + p.id);
    if (by.length < 2) { st.className = 'st bad'; st.textContent = 'Enter your name first.'; busy = false; return; }
    store.set('sg-by', by);
    $('ap-' + p.id).disabled = $('rj-' + p.id).disabled = true; st.className = 'st'; st.textContent = decision === 'approved' ? 'Running the approved action…' : 'Rejecting…';
    let result = null;
    try {
      if (decision === 'approved') result = await run(p); else result = { ok: true, note: 'Rejected: nothing was sent or changed.' };
    } catch (e) { result = { ok: false, error: e.message }; }
    try {
      await fetch(BASE + 'tracker-decisions', { method: 'POST', headers: HDR, body: JSON.stringify({ proposalId: p.id, watchId: p.tripId, rule: `lowest fare moves ${Number($('sg-t').value) || 10}% or more vs the average of the previous 7 days`, observation: p.observation, action: p.action, draft: p.draft, decision, decidedBy: by, result }) });
    } catch (e) {}
    busy = false;
    if (result.ok) console.info('[ai-suggestion]', decision, p.action, result);
    await logLoad(); $('c-' + p.id).outerHTML = card(p);
    if (!result.ok) { const c = $('c-' + p.id); c.insertAdjacentHTML('beforeend', `<p class="st bad">The action failed: ${esc(result.error)}. The decision was recorded as ${esc(decision)} with the error.</p>`); }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
})();

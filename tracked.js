'use strict';
(() => {
  const { $, usd, hm, esc, LOCAL, CITY, short, ICON, analyse, scatter, line, spark, state } = window.FV;
  // Public anon key: lets the browser call the tracker functions. Reads return fares only;
  // the single write (a trip budget) is validated, stale-checked and logged on the server.
  const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
  const EDIT = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-edit';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  const HDR = { Authorization: 'Bearer ' + ANON, apikey: ANON };
  const ms = d => Date.parse(d + 'T00:00:00Z');
  const fmtDay = d => new Date(ms(d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fmtAt = d => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  let DATA = null, sel = 0;
  const p = new URLSearchParams(location.search);
  if (p.get('tv')) $('tv').value = p.get('tv');

  document.head.insertAdjacentHTML('beforeend', `<style>
    .bud{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;margin-top:6px;padding:3px 8px;border-radius:99px}
    .bud.ok{background:#e3f6ea;color:#0b7a3f}.bud.over{background:#ffe9e1;color:#b8361a}
    .budget{display:grid;grid-template-columns:auto 1fr auto;gap:10px 16px;align-items:center;background:var(--soft);border-radius:14px;padding:12px 14px;margin:0 0 12px}
    .budget .big{font:700 26px var(--display)}.budget small{display:block;font-size:11.5px;color:var(--muted)}
    .budget ul{list-style:none;display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;color:var(--ink2)}.budget ul b{color:var(--ink)}
    .budget .why{grid-column:1/-1;font-size:12.5px;color:var(--ink2);border-top:1px solid var(--line);padding-top:8px}
    .budget .btn{margin:0}
    dialog.bdg{margin:auto;max-height:92vh;overflow:auto;border:0;border-radius:20px;padding:0;width:min(600px,94vw);box-shadow:0 30px 80px rgba(15,23,41,.35);color:var(--ink)}
    dialog.bdg::backdrop{background:rgba(15,23,41,.55)}
    .bdg form{padding:22px;display:flex;flex-direction:column;gap:12px}.bdg h2{font:700 22px var(--display)}
    .bdg .cur{font-size:13px;background:var(--soft);border-radius:12px;padding:10px 12px}
    .bdg label{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);display:flex;flex-direction:column;gap:4px}
    .bdg input,.bdg textarea{font:14px/1.45 var(--sans);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 11px;text-transform:none;letter-spacing:0;font-weight:400}
    .bdg textarea{min-height:90px}
    .bdg table{width:100%;border-collapse:collapse;font-size:13px}.bdg td,.bdg th{padding:6px;border-bottom:1px solid var(--line);text-align:left}
    .bdg th{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.bdg td.chg{font-weight:700}
    .bdg .same{font-size:12.5px;color:var(--muted)}
    .bdg .row{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap}.bdg .row .btn{margin:0}
    .bdg .go{background:var(--ink);color:#fff;border-color:var(--ink)}
    .bdg .st{font-size:13px;margin-right:auto}.bdg .ok{color:var(--good);font-weight:600}.bdg .bad{color:var(--bad);font-weight:600}
  </style>`);

  const opts = t => t.latest.map(([price, minutes, stops, airlines, depart, arrive, via]) => ({ price: +price, minutes, stops, airlines, depart, arrive, via }));

  /* what a budget means for one trip (used for display AND for the before/after prediction) */
  function budgetView(t, B) {
    const o = opts(t), lowest = o.length ? Math.min(...o.map(x => x.price)) : null;
    const within = o.filter(x => x.price <= B).length, days = t.history.filter(h => +h[1] <= B).length;
    return { B, lowest, ok: lowest != null && lowest <= B, gap: lowest == null ? null : Math.abs(B - lowest), within, total: o.length, days, totalDays: t.history.length };
  }
  const statusText = v => v.lowest == null ? 'no fares yet' : v.ok ? `within budget · ${usd(v.gap)} left` : `over budget by ${usd(v.gap)}`;

  function renderPasses(tv) {
    $('passes').innerHTML = DATA.trips.map((t, i) => {
      const o = opts(t), a = o.length ? analyse(o, tv) : null, bv = t.budget != null ? budgetView(t, +t.budget) : null;
      const call = !a ? '' : a.best.stops ? '<span class="call"><i style="background:var(--cx)"></i>Take the stop</span>' : '<span class="call"><i style="background:var(--ns)"></i>Go nonstop</span>';
      const lvl = t.level ? `<span class="lvlchip lvl-${esc(t.level)}">${esc(t.level)}</span>` : '';
      return `<button type="button" class="tp" data-i="${i}" aria-pressed="${i === sel}">
        <span class="countdown"><b class="num">${t.daysLeft}</b><span>days</span></span>
        <span class="route">${esc(short(t.origin))} ${ICON.plane} ${esc(short(t.destination))}</span>
        <span class="city">${esc(CITY[t.destination] || t.destination)} · ${fmtDay(t.travelDate)}</span>
        <span class="perf" aria-hidden="true" style="display:block"></span>
        <span class="price num" style="display:block">${a ? usd(a.best.price) : '—'}<small>best for you</small></span>
        ${bv ? `<span class="bud ${bv.ok ? 'ok' : 'over'}">Budget ${usd(bv.B)} · ${bv.ok ? 'within' : 'over by ' + usd(bv.gap)}</span>` : ''}
        <span class="spark" style="display:block">${spark(t.history.map(h => [ms(h[0]), +h[1]]))}</span>
        <span class="foot2">${lvl}${call}</span>
      </button>`;
    }).join('');
    $('passes').querySelectorAll('.tp').forEach(b => b.addEventListener('click', () => { sel = +b.dataset.i; render(); $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }

  function renderBudget(t) {
    let box = $('d-budget');
    if (!box) { $('d-stats').insertAdjacentHTML('afterend', '<div class="budget" id="d-budget" aria-live="polite"></div>'); box = $('d-budget'); }
    if (t.budget == null) { box.innerHTML = '<span>No budget set for this trip.</span> <button type="button" class="btn" id="b-task">Create Trello task</button>'; $('b-task').onclick = () => openTask(t); return; }
    const v = budgetView(t, +t.budget), lc = t.lastChange;
    box.innerHTML = `<div><small>My budget · saved in Supabase</small><span class="big num">${usd(v.B)}</span><small>revision ${t.revision} · ${t.budgetUpdatedAt ? 'updated ' + fmtAt(t.budgetUpdatedAt) : ''}</small></div>
      <ul><li>Status: <b class="${v.ok ? 'down' : 'up'}">${statusText(v)}</b> (lowest today ${usd(v.lowest)})</li><li>Flights within budget today: <b>${v.within} of ${v.total}</b></li><li>Days in Google's history at or under budget: <b>${v.days} of ${v.totalDays}</b></li></ul>
      <span class="acts"><button type="button" class="btn" id="b-edit">Change budget</button> <button type="button" class="btn" id="b-task">Create Trello task</button></span>
      ${lc ? `<p class="why">Last change #${lc.id}: ${usd(+lc.old)} → ${usd(+lc.new)} on ${fmtAt(lc.at)} (revision ${lc.fromRevision} → ${lc.toRevision}) · “${esc(lc.reason)}”</p>` : '<p class="why">Practice starting value. No change saved yet.</p>'}`;
    $('b-edit').onclick = () => openEdit(t);
    $('b-task').onclick = () => openTask(t);
  }

  function renderDetail(tv) {
    const t = DATA.trips[sel], o = opts(t), a = o.length ? analyse(o, tv) : null;
    $('d-title').textContent = `${short(t.origin)} → ${CITY[t.destination] || t.destination}`;
    $('d-sub').textContent = `${fmtDay(t.travelDate)} · ${t.daysLeft} days to go · ${o.length} options today`;
    const hist = t.history.map(h => [ms(h[0]), +h[1]]);
    const hv = hist.map(h => h[1]), weekAgo = hist.length > 7 ? hist[hist.length - 8][1] : null, now = hv[hv.length - 1];
    const ch = weekAgo != null ? now - weekAgo : null;
    $('d-stats').innerHTML = [
      ['Lowest today', a ? usd(a.cheapest.price) : '—'],
      ['Best for you', a ? `${usd(a.best.price)} · ${a.best.stops ? a.best.stops + ' stop' : 'nonstop'}` : '—'],
      ['Range seen', hv.length ? `${usd(Math.min(...hv))}–${usd(Math.max(...hv))}` : '—'],
      ['vs 7 days ago', ch == null ? '—' : `<span class="${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '▲ ' : ch < 0 ? '▼ ' : ''}${usd(Math.abs(ch))}</span>`]
    ].map(([k, v]) => `<div class="stat"><span>${k}</span><b class="num">${v}</b></div>`).join('');
    renderBudget(t);
    const dots = t.daily.flatMap(([d, ns, cx]) => [ns != null ? [ms(d), +ns, 'var(--ns)'] : null, cx != null ? [ms(d), +cx, 'var(--cx)'] : null]).filter(Boolean);
    if (hist.length > 1) line($('d-hist'), hist, { dots });
    else $('d-hist').innerHTML = '<p class="hint">No history yet.</p>';
    $('d-hist').setAttribute('aria-label', hv.length ? `Lowest fare for this trip from ${fmtDay(t.history[0][0])} to ${fmtDay(t.history[t.history.length - 1][0])}: between ${usd(Math.min(...hv))} and ${usd(Math.max(...hv))}, now ${usd(now)}.` : 'No history yet.');
    if (a) scatter($('d-scatter'), a); else $('d-scatter').innerHTML = '<p class="hint">No options saved yet.</p>';
    $('d-table').innerHTML = `<table><thead><tr><th>Date</th><th>Google lowest</th></tr></thead><tbody>${t.history.slice().reverse().map(h => `<tr><td>${fmtDay(h[0])}</td><td>${usd(+h[1])}</td></tr>`).join('')}</tbody></table>`;
  }

  /* ---------- edit dialog: review, predict, confirm ---------- */
  document.body.insertAdjacentHTML('beforeend', `<dialog class="bdg" id="bdg" aria-labelledby="bdg-h"><form method="dialog">
    <h2 id="bdg-h">Change trip budget</h2>
    <div class="cur" id="bdg-cur"></div>
    <label>New budget (USD)<input id="bdg-v" type="number" min="20" max="5000" step="1" inputmode="numeric" required></label>
    <label>Reason (required, saved with the change)<textarea id="bdg-r" maxlength="600" required></textarea></label>
    <div id="bdg-pred"></div>
    <div class="row"><span class="st" id="bdg-st" aria-live="polite"></span><button type="button" class="btn" id="bdg-x">Cancel</button><button type="button" class="btn go" id="bdg-go">Save to Supabase</button></div>
  </form></dialog>`);
  let edit = null;
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  function predict() {
    const t = edit.trip, nv = +$('bdg-v').value, a = budgetView(t, +edit.old), b = budgetView(t, nv || 0);
    const row = (k, x, y) => `<tr><td>${k}</td><td>${x}</td><td class="${x !== y ? 'chg' : ''}">${y}</td></tr>`;
    $('bdg-pred').innerHTML = !nv ? '' : `<table><thead><tr><th>Expected effect</th><th>Now (${usd(a.B)})</th><th>After (${usd(nv)})</th></tr></thead><tbody>
      ${row('Budget status', statusText(a), statusText(b))}${row('Flights within budget today', `${a.within} of ${a.total}`, `${b.within} of ${b.total}`)}${row('History days at or under budget', `${a.days} of ${a.totalDays}`, `${b.days} of ${b.totalDays}`)}
      </tbody></table><p class="same">Stays the same: fares, "best for you" pick, price history, the other ${DATA.trips.length - 1} trips.</p>`;
  }
  function openEdit(t) {
    edit = { trip: t, old: +t.budget, rev: t.revision, req: newId(), done: false };
    $('bdg-cur').innerHTML = `<b>${esc(t.label || t.destination)}</b> · trip #${t.id}<br>Current budget <b>${usd(+t.budget)}</b> · revision ${t.revision}`;
    $('bdg-v').value = ''; $('bdg-r').value = ''; $('bdg-st').textContent = ''; $('bdg-pred').innerHTML = '';
    $('bdg-go').disabled = false; $('bdg-go').textContent = 'Save to Supabase';
    $('bdg').showModal(); $('bdg-v').focus();
  }
  $('bdg-v').addEventListener('input', predict);
  $('bdg-x').onclick = () => { $('bdg').close(); console.info('[budget] cancelled, nothing saved'); };
  $('bdg-go').onclick = async () => {
    if (!edit || edit.done) return;
    const nv = +$('bdg-v').value, reason = $('bdg-r').value.trim();
    if (!(nv >= 20 && nv <= 5000)) { $('bdg-st').innerHTML = '<span class="bad">Enter a budget between $20 and $5,000.</span>'; return; }
    if (reason.length < 15) { $('bdg-st').innerHTML = '<span class="bad">Write a reason (at least 15 characters).</span>'; return; }
    $('bdg-go').disabled = true; $('bdg-st').textContent = 'Saving…';
    try {
      const r = await fetch(EDIT, { method: 'POST', headers: { ...HDR, 'Content-Type': 'application/json' },
        body: JSON.stringify({ watchId: edit.trip.id, expectedRevision: edit.rev, expectedOld: edit.old, newBudget: nv, reason, requestId: edit.req }) });
      const j = await r.json().catch(() => ({}));
      if (j.status === 'conflict') {
        $('bdg-st').innerHTML = `<span class="bad">Someone changed this budget first (now ${usd(+j.current.budget)}, revision ${j.current.revision}). Nothing was saved. Review again.</span>`;
        await load(); const t = DATA.trips.find(x => x.id === edit.trip.id); if (t) { edit.trip = t; edit.old = +t.budget; edit.rev = t.revision; edit.req = newId(); predict(); $('bdg-cur').innerHTML = `<b>${esc(t.label)}</b> · trip #${t.id}<br>Current budget <b>${usd(+t.budget)}</b> · revision ${t.revision}`; }
        $('bdg-go').disabled = false; return;
      }
      if (!r.ok) throw new Error(j.error || 'Not saved.');
      edit.done = true;
      $('bdg-st').innerHTML = `<span class="ok">Saved ✓ change #${j.changeId} · ${usd(+j.old)} → ${usd(+j.new)} · revision ${j.fromRevision ?? '?'} → ${j.revision}</span>`;
      $('bdg-go').textContent = 'Saved';
      console.info('[budget] saved', j);
      await load();
    } catch (e) { $('bdg-st').innerHTML = `<span class="bad">${esc(e.message)}</span>`; $('bdg-go').disabled = false; }
  };

  /* ---------- Trello task: review the exact card, then create it ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>.budget .acts{display:flex;gap:8px;flex-wrap:wrap}.tk .meta{display:grid;grid-template-columns:70px 1fr;gap:6px 10px;font-size:13px;background:var(--soft);border-radius:12px;padding:10px 12px}.tk .meta span{color:var(--muted);font-weight:600}.tk textarea{min-height:260px}</style>`);
  document.body.insertAdjacentHTML('beforeend', `<dialog class="bdg tk" id="tk" aria-labelledby="tk-h"><form method="dialog">
    <h2 id="tk-h">Create a Trello task</h2>
    <div class="meta"><span>Board</span><b id="tk-board">checking…</b><span>List</span><b id="tk-list">—</b><span>Token</span><b id="tk-tok">—</b></div>
    <label>Card title<input id="tk-t" maxlength="150" required></label>
    <label>Card description (edit anything)<textarea id="tk-d" maxlength="6000" required></textarea></label>
    <div class="row"><span class="st" id="tk-st" aria-live="polite"></span><button type="button" class="btn" id="tk-x">Cancel</button><button type="button" class="btn go" id="tk-go">Create card</button></div>
  </form></dialog>`);
  let task = null;
  async function openTask(t) {
    const o = opts(t), a = o.length ? analyse(o, +$('tv').value) : null, v = t.budget != null ? budgetView(t, +t.budget) : null;
    const route = `${short(t.origin)} → ${CITY[t.destination] || t.destination}`, link = location.origin + '/tracked.html?trip=' + t.id;
    const hv = t.history.map(h => +h[1]);
    task = { marker: newId(), done: false };
    $('tk-t').value = `Investigate ${route} fares (${fmtDay(t.travelDate)}): ${v ? (v.ok ? 'within' : 'over') + ' my ' + usd(v.B) + ' budget' : 'price watch'}`;
    $('tk-d').value = `FINDING (observed)\n${route}, travel ${fmtDay(t.travelDate)}, ${t.daysLeft} days to go.\n- Lowest fare today: ${a ? usd(a.cheapest.price) : 'n/a'} (${o.length} options)\n- Google's lowest fare seen in history: ${hv.length ? usd(Math.min(...hv)) + '–' + usd(Math.max(...hv)) : 'n/a'}\n${v ? `- My budget: ${usd(v.B)} (revision ${t.revision}) · status: ${statusText(v)}\n- Flights within budget today: ${v.within} of ${v.total}\n- History days at or under budget: ${v.days} of ${v.totalDays}\n` : ''}\nPOSSIBLE REASON (not proven)\nPrices on this route may move with how close the date is, but 61 days of one source can't confirm that.\n\nREQUESTED NEXT STEP\nCheck the lowest fare again in 3 days and decide: book if it is at or under budget, otherwise keep watching or adjust the budget with a written reason.\n\nWHAT A USEFUL RESPONSE LOOKS LIKE\nA comment with the new lowest fare, whether it is within budget, and the decision (book / wait / change budget).\n\nSOURCE VIEW\n${link}\nData: Google Flights via SerpApi, stored daily in Supabase.`;
    $('tk-st').textContent = ''; $('tk-go').disabled = true; $('tk-go').textContent = 'Create card';
    $('tk-board').textContent = 'checking…'; $('tk-list').textContent = '—'; $('tk-tok').textContent = '—';
    $('tk').showModal();
    try {
      const s = await (await fetch('./api/trello', { cache: 'no-store' })).json();
      if (!s.configured) { $('tk-board').textContent = 'not configured'; $('tk-st').innerHTML = `<span class="bad">Trello is not set up${s.missing ? ' (missing ' + s.missing.join(', ') + ')' : ''}.</span>`; return; }
      $('tk-board').textContent = s.board.name; $('tk-list').textContent = s.list.name;
      $('tk-tok').textContent = `${s.tokenPermissions.join(', ') || 'unknown'} · expires ${s.tokenExpires ? new Date(s.tokenExpires).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'never'}`;
      $('tk-go').disabled = false;
    } catch (e) { $('tk-board').textContent = 'unreachable'; }
  }
  $('tk-x').onclick = () => { $('tk').close(); console.info('[trello] cancelled, no card created'); };
  $('tk-go').onclick = async () => {
    if (!task || task.done) return;
    $('tk-go').disabled = true; $('tk-st').textContent = 'Creating…';
    try {
      const r = await fetch('./api/trello', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'compose', 'X-Request-Marker': task.marker }, body: JSON.stringify({ title: $('tk-t').value, description: $('tk-d').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Not created.');
      task.done = true; $('tk-go').textContent = 'Created';
      $('tk-st').innerHTML = `<span class="ok">Created ✓ <a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(j.url)}</a><br>Request marker ${esc(j.marker)}</span>`;
      console.info('[trello] created', j);
    } catch (e) { $('tk-st').innerHTML = `<span class="bad">${esc(e.message)}</span>`; $('tk-go').disabled = false; }
  };

  function render() {
    const tv = +$('tv').value;
    $('tvv').textContent = usd(tv) + '/h';
    renderPasses(tv); renderDetail(tv);
  }

  $('tv').addEventListener('input', () => { if (DATA) render(); history.replaceState(null, '', '?tv=' + $('tv').value + (sel ? '&trip=' + DATA.trips[sel].id : '')); });

  async function load() {
    const r = await fetch(LOCAL ? './mock-tracked.json' : FEED, LOCAL ? {} : { headers: HDR, cache: 'no-store' });
    const j = await r.json();
    if (!r.ok || !Array.isArray(j.trips)) throw new Error();
    DATA = j;
    const want = +p.get('trip'); if (want && !DATA.__init) { const i = j.trips.findIndex(t => t.id === want); if (i >= 0) sel = i; DATA.__init = true; }
    if (j.trips.length) render();
    return j;
  }

  (async () => {
    try {
      const j = await load();
      if (!j.trips.length) { state('empty', 'No trips tracked yet', 'Add a trip to the watchlist and it will appear here after the next morning check.'); return; }
      const last = j.lastRun ? fmtAt(j.lastRun) : 'never';
      $('sub').textContent = `${j.trips.length} trips · checked every morning · last check ${last} · ${j.runs} day${j.runs === 1 ? '' : 's'} of my own data so far`;
      state(null); render();
    } catch (e) { state('error', 'Couldn’t load tracked fares', 'The data service did not answer. Try again in a moment.'); }
  })();
})();

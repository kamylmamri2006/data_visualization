'use strict';
/* Level 3 · Flight explorer: the records behind a diagnostic selection.
   Grain = one flight option (stable ID I0001–I0504). Same filters and KPI as levels 1–2. */
(() => {
  const F = window.FVC, $ = id => document.getElementById(id);
  const usd2 = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const hm = m => { m = Math.round(m); return (m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const PAGE = 12;
  const P = new URLSearchParams(location.search);
  const L = { seg: /^[123]-[123]$/.test(P.get('seg') || '') ? P.get('seg') : '', wd: /^[0-6]$/.test(P.get('wd') || '') ? P.get('wd') : '',
    id: P.get('id') || '', q: P.get('q') || '', sort: P.get('sort') || 'day', dir: P.get('dir') === 'desc' ? 'desc' : 'asc', page: Math.max(1, +P.get('page') || 1), src: P.get('src') || '' };
  let ALL = [];

  const arrive = r => { const [h, m] = r.dep.split(':').map(Number), t = h * 60 + m + r.duration; return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + (t >= 1440 ? ' +1' : ''); };
  const label = r => `${F.ROUTES[r.route]} · ${F.AIRLINES[r.airline]}`;
  const text = r => [r.id, `jan${r.day}`, FULL[F.weekday(r.day)], F.WD[F.weekday(r.day)], F.ROUTES[r.route], F.AIRLINES[r.airline], r.stops ? '1 stop stop' : 'nonstop', r.dep].join(' ').toLowerCase();

  function syncURL(st) {
    F.sync(st, { seg: L.seg, wd: L.wd, id: L.id, q: L.q, sort: L.sort !== 'day' ? L.sort : '', dir: L.dir === 'desc' ? 'desc' : '', page: L.page > 1 ? L.page : '', src: L.src });
  }

  function render() {
    const st = F.readForm(), c = +st.check, o = 1 - c;
    syncURL(st);
    // breadcrumb back to the view the user came from, with its selection
    const back = L.src === 'when' ? ['./when.html', 'When it pays'] : L.src === 'where' ? ['./where.html', 'Where it pays'] : null;
    $('crumb').innerHTML = `<a href="./${F.query(st)}">← Overview</a>` + (back ? `<span aria-hidden="true">›</span><a href="${back[0]}${F.query(st, { seg: L.src === 'where' ? L.seg : '' })}">${back[1]}</a>` : '') + '<span aria-hidden="true">›</span><span>Flight explorer</span>';

    let rows = F.select(ALL, st);
    if (L.seg) { const [r, a] = L.seg.split('-').map(Number); rows = rows.filter(x => x.route === r && x.airline === a); }
    if (L.wd !== '') rows = rows.filter(x => F.weekday(x.day) === +L.wd);
    $('active').innerHTML = F.contextText(st, F.select(ALL, st).length);

    /* selection chips (local filters on top of the global ones) */
    const chips = [];
    if (L.seg) { const [r, a] = L.seg.split('-'); chips.push(`<span class="chip">From 2A: <b>${F.ROUTES[r]} · ${F.AIRLINES[a]}</b><button type="button" data-x="seg" aria-label="Remove route and airline selection">×</button></span>`); }
    if (L.wd !== '') chips.push(`<span class="chip">From 2B: <b>${FULL[+L.wd]}s</b><button type="button" data-x="wd" aria-label="Remove weekday selection">×</button></span>`);
    $('ctx').innerHTML = chips.length ? '<span class="ctxl">Selection</span>' + chips.join('') : '<span class="ctxl">No selection: showing every flight in the filters above. Pick a cell in 2A or a weekday in 2B to drill in.</span>';
    $('ctx').querySelectorAll('[data-x]').forEach(b => b.onclick = () => { L[b.dataset.x] = ''; L.page = 1; render(); });

    /* reconciliation: ALL matching records, not just the visible page */
    const t = F.tradeoff(rows, c);
    $('recon').innerHTML = !rows.length ? '' : `
      <div class="rc"><span>Matching flights</span><b class="num">${rows.length}</b><small>${t.ns} nonstop + ${t.cx} with a stop</small></div>
      <div class="rc"><span>Avg nonstop fare</span><b class="num">${isNaN(t.nsF) ? '—' : usd2(t.nsF)}</b><small>${usd2(t.nsSum)} ÷ ${t.ns}</small></div>
      <div class="rc"><span>Avg fare with a stop</span><b class="num">${isNaN(t.cxF) ? '—' : usd2(t.cxF)}</b><small>${usd2(t.cxSum)} ÷ ${t.cx}</small></div>
      <div class="rc"><span>Extra time</span><b class="num">${isNaN(t.extra) ? '—' : '+' + hm(t.extra)}</b><small>avg stop − avg nonstop duration</small></div>
      <div class="rc hl"><span>Saved per extra hour</span><b class="num">${isNaN(t.rate) ? 'N/A' : usd2(t.rate) + '/h'}</b><small>${isNaN(t.save) ? 'needs both kinds' : usd2(t.save) + ' ÷ ' + (t.extra / 60).toFixed(2) + ' h'} · same formula as levels 1–2</small></div>`;

    /* search, sort, page */
    const q = L.q.trim().toLowerCase();
    const words = q.replace(/\bjan(?:uary)?\s+(\d{1,2})\b/g, 'jan$1').split(/\s+/).filter(Boolean);
    const hit = (r, w) => { const toks = text(r).split(/\s+/); return /^jan\d+$/.test(w) ? toks.includes(w) : /^i\d+$/.test(w) ? toks[0].includes(w) : text(r).includes(w); };
    let list = q ? rows.filter(r => words.every(w => hit(r, w))) : rows.slice();
    const key = { day: r => r.day * 10000 + r.hour * 100 + r.stops, fare: r => r.fare[c], duration: r => r.duration, change: r => r.fare[c] - r.fare[o], id: r => +r.id.slice(1) }[L.sort] || (r => r.day);
    list.sort((a, b) => (key(a) - key(b)) * (L.dir === 'desc' ? -1 : 1));
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); if (L.page > pages) L.page = pages;
    const view = list.slice((L.page - 1) * PAGE, L.page * PAGE);
    $('count').textContent = list.length ? `Showing ${(L.page - 1) * PAGE + 1}–${(L.page - 1) * PAGE + view.length} of ${list.length}${q ? ` matching “${L.q}”` : ''} (${rows.length} in selection)` : '';
    $('q').value = L.q; $('sort').value = L.sort; $('dir').textContent = L.dir === 'asc' ? '↑ Low → high' : '↓ High → low';

    if (!rows.length) {
      $('tbl').innerHTML = ''; $('pager').innerHTML = '';
      $('tbl').innerHTML = `<caption class="empty">No flights match these filters and selection. <button type="button" class="btn" id="clr1">Clear selection and filters</button></caption>`;
      $('clr1').onclick = () => { L.seg = ''; L.wd = ''; L.q = ''; L.page = 1; F.applyToForm(F.DEF); render(); };
    } else if (!list.length) {
      const elsewhere = /^i\d{4}$/.test(q) ? ALL.find(r => r.id.toLowerCase() === q) : null;
      $('tbl').innerHTML = `<caption class="empty">${elsewhere ? `Flight ${elsewhere.id} exists, but it's outside this selection (${label(elsewhere)}, ${F.WD[F.weekday(elsewhere.day)]} Jan ${elsewhere.day}). <button type="button" class="btn" id="open2">Open ${elsewhere.id} anyway</button>` : `No flight matches “${esc(L.q)}”. Try an ID (I0001–I0504), a date like “Jan 15”, a weekday or “nonstop”.`} <button type="button" class="btn" id="clr2">Clear search</button></caption>`;
      $('pager').innerHTML = '';
      $('clr2').onclick = () => { L.q = ''; L.page = 1; render(); $('q').focus(); };
      if (elsewhere) $('open2').onclick = () => { L.id = elsewhere.id; render(); };
    } else {
      $('tbl').innerHTML = `<caption class="sr">Flights in the selection, ${L.sort} ${L.dir}</caption><thead><tr><th>ID</th><th>Travel date</th><th>Route · airline</th><th>Departs</th><th>Stops</th><th class="n">Duration</th><th class="n">Fare ${F.CHECK[c]}</th><th class="n">vs ${F.CHECK[o]}</th></tr></thead><tbody>` +
        view.map(r => { const ch = r.fare[c] - r.fare[o];
          return `<tr class="${r.id === L.id ? 'sel' : ''}"><td><button type="button" class="idb" data-id="${r.id}" aria-label="Open flight ${r.id}">${r.id}</button></td><td>${F.WD[F.weekday(r.day)]} Jan ${r.day}</td><td>${label(r)}</td><td>${r.dep}</td><td>${r.stops ? '<span class="dot" style="background:var(--cx)"></span>1 stop' : '<span class="dot" style="background:var(--ns)"></span>Nonstop'}</td><td class="n">${hm(r.duration)}</td><td class="n"><b>${usd2(r.fare[c])}</b></td><td class="n ${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '+' : ch < 0 ? '−' : '±'}${usd(Math.abs(ch))}</td></tr>`; }).join('') + '</tbody>';
      $('pager').innerHTML = pages < 2 ? '' : `<button type="button" class="btn" id="prev" ${L.page === 1 ? 'disabled' : ''}>← Previous</button><span>Page ${L.page} of ${pages}</span><button type="button" class="btn" id="next" ${L.page === pages ? 'disabled' : ''}>Next →</button>`;
      if ($('prev')) { $('prev').onclick = () => { L.page--; render(); }; $('next').onclick = () => { L.page++; render(); }; }
      $('tbl').querySelectorAll('.idb').forEach(b => b.onclick = () => { L.id = b.dataset.id; render(); if (innerWidth < 900) $('panel').scrollIntoView({ behavior: 'smooth' }); });
    }
    renderPanel(c, o, rows);
  }

  function renderPanel(c, o, rows) {
    const p = $('panel');
    if (!L.id) { p.innerHTML = '<div class="pempty"><h2>Pick a flight</h2><p>Click an ID in the table to see the full record: both price checks, layover, and the same-day alternative.</p></div>'; return; }
    const r = ALL.find(x => x.id === L.id.toUpperCase());
    if (!r) { p.innerHTML = `<div class="pempty err"><h2>Unknown flight ID</h2><p>“${esc(L.id)}” isn't in the dataset. IDs go from I0001 to I0504.</p><button type="button" class="btn" id="pclr">Close</button></div>`; $('pclr').onclick = () => { L.id = ''; render(); }; return; }
    const inSel = rows.includes(r), ch = r.fare[c] - r.fare[o];
    const alt = ALL.find(x => x.route === r.route && x.airline === r.airline && x.day === r.day && x.stops !== r.stops);
    let altTxt = '';
    if (alt) { const ns = r.stops ? alt : r, cx = r.stops ? r : alt, s = ns.fare[c] - cx.fare[c], x = cx.duration - ns.duration;
      altTxt = `<div class="alt"><span>Same day, same airline: ${alt.stops ? 'with a stop' : 'nonstop'} <button type="button" class="idb" data-id="${alt.id}">${alt.id}</button> · ${alt.dep} · ${hm(alt.duration)} · ${usd2(alt.fare[c])}</span>
        <b>${s > 0 ? `The stop saves ${usd2(s)} for +${hm(x)} = ${usd2(s / (x / 60))}/h` : 'The stop is not cheaper on this day'}</b></div>`; }
    p.innerHTML = `<header><span class="pid">${r.id}</span><h2>${F.ROUTES[r.route]}</h2><p>${F.AIRLINES[r.airline]} · ${FULL[F.weekday(r.day)]}, Jan ${r.day}, 2027</p></header>
      ${inSel ? '' : '<p class="warn">This flight is outside the current filters and selection.</p>'}
      <div class="journey"><div><b>${r.dep}</b><small>JFK</small></div><div class="line ${r.stops ? 'stop' : ''}">${r.stops ? `<i></i><span>${hm(r.layover)} layover</span>` : '<span>nonstop</span>'}</div><div><b>${arrive(r)}</b><small>${F.ROUTES[r.route].slice(-3)}</small></div></div>
      <dl class="facts"><div><dt>Duration</dt><dd>${hm(r.duration)}</dd></div><div><dt>Stops</dt><dd>${r.stops ? '1 (' + hm(r.layover) + ')' : 'none'}</dd></div>
        <div><dt>Fare at Dec 15 check</dt><dd>${usd2(r.fare[1])}</dd></div><div><dt>Fare at Dec 1 check</dt><dd>${usd2(r.fare[0])}</dd></div>
        <div><dt>Change ${F.CHECK[o]} → ${F.CHECK[c]}</dt><dd class="${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '▲ ' : ch < 0 ? '▼ ' : ''}${usd2(Math.abs(ch))}</dd></div><div><dt>Record</dt><dd>synthetic v2 · row ${+r.id.slice(1)}</dd></div></dl>
      ${altTxt}
      <button type="button" class="btn" id="pclose">Close</button>`;
    $('pclose').onclick = () => { L.id = ''; render(); };
    p.querySelectorAll('.idb').forEach(b => b.onclick = () => { L.id = b.dataset.id; render(); });
  }

  /* events */
  let tmr;
  $('q').addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { L.q = $('q').value; L.page = 1; render(); }, 200); });
  $('sort').addEventListener('change', () => { L.sort = $('sort').value; L.page = 1; render(); });
  $('dir').addEventListener('click', () => { L.dir = L.dir === 'asc' ? 'desc' : 'asc'; render(); });
  $('filters').addEventListener('change', () => { L.page = 1; render(); });
  $('reset').addEventListener('click', () => { F.applyToForm(F.DEF); L.seg = ''; L.wd = ''; L.q = ''; L.id = ''; L.page = 1; L.src = ''; render(); });
  F.applyToForm(F.readParams());

  /* loading / error / retry (?simulate=loading|error for testing) */
  const sim = P.get('simulate'), s = $('state'), c = $('content');
  function fail() { c.hidden = true; s.hidden = false; s.className = 'state err'; s.innerHTML = '<h2>We couldn’t load the flight records</h2><p>Nothing is shown rather than wrong numbers.</p><button type="button" class="btn" id="retry">Try again</button>';
    $('retry').onclick = () => { const u = new URLSearchParams(location.search); u.delete('simulate'); location.search = u.toString(); }; }
  c.hidden = true; s.hidden = false; s.className = 'state'; s.innerHTML = '<h2>Loading flight records…</h2><div class="skel"></div><div class="skel" style="max-width:300px"></div>';
  if (sim === 'loading') return;
  setTimeout(() => {
    try {
      if (sim === 'error') throw 0;
      ALL = F.parse(window.FLIGHT_DATA); if (ALL.length !== 504) throw 0;
      s.hidden = true; c.hidden = false; render();
    } catch (e) { fail(); }
  }, 150);
})();

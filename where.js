'use strict';
(() => {
  const F = window.FVC, $ = id => document.getElementById(id);
  const usd2 = n => '$' + n.toFixed(2), usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const hm = m => { m = Math.round(m); return (m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'); };
  const rate = x => isNaN(x.rate) ? 'N/A' : usd2(x.rate) + '/h';
  const tip = $('tip');
  let ALL = [], seg = new URLSearchParams(location.search).get('seg') || '';

  function color(t) { // light peach -> orange -> deep red, one hue family
    const stops = [[255, 228, 217], [255, 106, 61], [184, 54, 26]];
    const [a, b, u] = t < .5 ? [stops[0], stops[1], t / .5] : [stops[1], stops[2], (t - .5) / .5];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(',')})`;
  }

  function render() {
    const st = F.readForm(), c = +st.check;
    const rows = F.select(ALL, st);
    $('active').innerHTML = F.contextText(st, rows.length);
    if (!rows.length) {
      F.sync(st); $('content').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state';
      s.innerHTML = '<h2>No flights match these filters</h2><p>Widen the travel dates or pick another route or airline.</p><button class="btn" type="button" id="er">Reset filters</button>';
      $('er').onclick = reset; return;
    }
    $('state').hidden = true; $('content').hidden = false;

    const segs = [];
    [1, 2, 3].forEach(r => [1, 2, 3].forEach(a => {
      const g = rows.filter(x => x.route === r && x.airline === a);
      if (g.length) segs.push({ key: r + '-' + a, r, a, rows: g, ...F.tradeoff(g, c) });
    }));
    const valid = segs.filter(s => !isNaN(s.rate));
    if (!segs.find(s => s.key === seg)) seg = (valid.slice().sort((x, y) => y.rate - x.rate)[0] || segs[0]).key;
    F.sync(st, { seg });
    const lo = Math.min(...valid.map(s => s.rate)), hi = Math.max(...valid.map(s => s.rate));

    /* heatmap */
    $('heat-sub').textContent = `${F.CHECK[c]} check · n = nonstop + 1-stop flights per cell`;
    let h = '<span></span>' + [1, 2, 3].map(a => `<span class="hl col">${F.AIRLINES[a]}</span>`).join('');
    [1, 2, 3].forEach(r => {
      h += `<span class="rl">${F.ROUTES[r].replace('JFK → ', '→ ')}</span>`;
      [1, 2, 3].forEach(a => {
        const s = segs.find(x => x.r === r && x.a === a);
        if (!s) { h += `<span class="cell na" aria-label="${F.ROUTES[r]}, ${F.AIRLINES[a]}: filtered out"><span class="r">—</span><span class="n">filtered out</span></span>`; return; }
        const t = isNaN(s.rate) ? 0 : (hi > lo ? (s.rate - lo) / (hi - lo) : .5);
        h += `<button type="button" class="cell${t > .45 ? ' dark' : ''}" data-k="${s.key}" aria-pressed="${s.key === seg}" style="background:${isNaN(s.rate) ? 'var(--soft)' : color(t)}"
          aria-label="${F.ROUTES[r]}, ${F.AIRLINES[a]}: ${rate(s)}, saves ${isNaN(s.save) ? 'N/A' : usd2(s.save)} for ${isNaN(s.extra) ? 'N/A' : hm(s.extra)}, ${s.ns} nonstop and ${s.cx} one-stop flights">
          <span class="r">${rate(s)}</span><span class="s">${isNaN(s.save) ? 'needs both kinds' : usd(s.save) + ' for +' + hm(s.extra)}</span><span class="n">n = ${s.ns} + ${s.cx}</span></button>`;
      });
    });
    $('heat').innerHTML = h;

    /* ranking */
    const ranked = segs.slice().sort((x, y) => (isNaN(y.rate) ? -1 : y.rate) - (isNaN(x.rate) ? -1 : x.rate));
    $('rank').innerHTML = ranked.map(s => `<button type="button" class="ri" data-k="${s.key}" aria-pressed="${s.key === seg}">
      <span>${F.ROUTES[s.r]}<small>${F.AIRLINES[s.a]} · n = ${s.ns} + ${s.cx}</small></span>
      <span class="tr"><span style="width:${isNaN(s.rate) ? 0 : (s.rate / hi * 100).toFixed(1)}%"></span></span><b>${rate(s)}</b></button>`).join('');
    document.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { seg = b.dataset.k; render(); $('seg-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));

    /* reconciliation */
    const all = F.tradeoff(rows, c);
    const nsN = segs.reduce((s, x) => s + x.ns, 0), cxN = segs.reduce((s, x) => s + x.cx, 0);
    const nsFromSegs = segs.reduce((s, x) => s + x.nsSum, 0) / nsN, cxFromSegs = segs.reduce((s, x) => s + x.cxSum, 0) / cxN;
    const naive = F.mean(valid.map(s => s.rate));
    const same = Math.abs((nsFromSegs - cxFromSegs) - all.save) < .005;
    $('recon').innerHTML = `
      <div class="stat"><span>Overview KPI (all rows)</span><b class="num">${rate(all)}</b><small>${usd2(all.save)} saved for +${hm(all.extra)} · ${all.ns} + ${all.cx} flights</small></div>
      <div class="stat"><span>Rebuilt from segment totals</span><b class="num ${same ? 'ok' : 'bad'}">${usd2(nsFromSegs - cxFromSegs)} ${same ? '✓ matches' : '✗'}</b><small>Σ nonstop fares ÷ ${nsN} − Σ stop fares ÷ ${cxN}</small></div>
      <div class="stat"><span>Plain average of the ${valid.length} rates</span><b class="num bad">${isNaN(naive) ? 'N/A' : usd2(naive) + '/h ✗'}</b><small>Not used: averaging rates ignores segment size and extra time</small></div>`;
    const unknown = rows.filter(r => !F.ROUTES[r.route] || !F.AIRLINES[r.airline]).length;
    $('unknown').textContent = `Unknown route or airline: ${unknown} of ${rows.length} rows${unknown ? ' (shown separately)' : ' — every flight is labeled'}. Every cell has the same size here (equal nonstop and 1-stop counts), so no segment wins just by being big.`;

    /* selected segment -> records */
    const s = segs.find(x => x.key === seg);
    $('seg-title').textContent = `${F.ROUTES[s.r]} · ${F.AIRLINES[s.a]}`;
    $('seg-sub').textContent = `Selected segment · ${s.rows.length} flights`;
    $('seg-link').href = './detail.html' + F.query(st, { seg, src: 'where' });
    $('seg-link').firstChild.textContent = `Open all ${s.rows.length} flights of this group in the explorer `;
    $('seg-stats').innerHTML = [['Nonstop avg', isNaN(s.nsF) ? '—' : usd2(s.nsF)], ['1-stop avg', isNaN(s.cxF) ? '—' : usd2(s.cxF)], ['Extra time', isNaN(s.extra) ? '—' : '+' + hm(s.extra)], ['Saved / extra hour', rate(s)]]
      .map(([k, v]) => `<div class="stat"><span>${k}</span><b class="num">${v}</b></div>`).join('');
    $('seg-records').innerHTML = '<thead><tr><th>Travel date</th><th>Departs</th><th>Stops</th><th class="n">Duration</th><th class="n">Fare</th></tr></thead><tbody>' +
      s.rows.slice().sort((x, y) => x.day - y.day || x.stops - y.stops).slice(0, 10).map(r => `<tr><td>${F.WD[F.weekday(r.day)]} Jan ${r.day}</td><td>${r.dep}</td><td>${r.stops ? '1 stop · ' + hm(r.layover) + ' layover' : 'Nonstop'}</td><td class="n">${hm(r.duration)}</td><td class="n">${usd2(r.fare[c])}</td></tr>`).join('') + '</tbody>';
  }

  function reset() { F.applyToForm(F.DEF); seg = ''; render(); }

  document.querySelectorAll('.help').forEach(b => { b.title = b.dataset.help; });
  F.applyToForm(F.readParams());
  $('filters').addEventListener('change', render);
  $('reset').addEventListener('click', reset);
  try { ALL = F.parse(window.FLIGHT_DATA); if (ALL.length !== 504) throw 0; render(); }
  catch (e) { $('content').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state err'; s.innerHTML = '<h2>We couldn’t load the fare data</h2><p>Nothing is shown rather than wrong numbers.</p>'; }
})();

'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const ROUTES = { 1: 'JFK → LAX', 2: 'JFK → MIA', 3: 'JFK → ORD' };
  const AIRLINES = { 1: 'Fictional Airline 1', 2: 'Fictional Airline 2', 3: 'Fictional Airline 3' };
  const CHECK = ['Dec 1', 'Dec 15'];
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const usd2 = n => '$' + n.toFixed(2);
  const hm = m => { const s = m < 0 ? '−' : ''; m = Math.abs(Math.round(m)); return s + (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + String(m % 60).padStart(m >= 60 ? 2 : 1, '0') + 'm'; };
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
  const params = new URLSearchParams(location.search);

  /* ---------- data ---------- */
  function parse(raw) {
    return raw.split(';').map((row, i) => {
      const [head, dur, stops, lay, p0, p1] = row.split(' ');
      return {
        id: 'I' + String(i + 1).padStart(4, '0'),
        route: +head[0], airline: +head[1], day: +head.slice(2, 4), dep: head.slice(4, 6) + ':' + head.slice(6, 8),
        duration: +dur, stops: +stops, layover: +lay, fare: [+p0, +p1]
      };
    });
  }

  /* ---------- filters ---------- */
  const f = { check: 1, from: 4, to: 31, route: '', airline: '' };
  const day = v => +v.slice(8, 10);
  function readForm() {
    f.check = +document.querySelector('input[name=check]:checked').value;
    f.from = $('from').value ? day($('from').value) : 4;
    f.to = $('to').value ? day($('to').value) : 31;
    f.route = $('route').value; f.airline = $('airline').value;
  }
  function select(rows) {
    return rows.filter(r => r.day >= f.from && r.day <= f.to && (!f.route || r.route === +f.route) && (!f.airline || r.airline === +f.airline));
  }
  function activeText(n) {
    const parts = [`<b>${CHECK[f.check]}</b> price check`, `travel <b>Jan ${f.from}–${f.to}, 2027</b>`,
      `<b>${f.route ? ROUTES[f.route] : 'all routes'}</b>`, `<b>${f.airline ? AIRLINES[f.airline] : 'all airlines'}</b>`];
    return `Showing ${parts.join(' · ')} — <b>${n}</b> flight options.`;
  }

  /* ---------- KPIs ---------- */
  function kpis(rows) {
    const c = f.check, o = 1 - c;
    const fare = mean(rows.map(r => r.fare[c])), fareO = mean(rows.map(r => r.fare[o]));
    const ns = rows.filter(r => r.stops === 0), cx = rows.filter(r => r.stops > 0);
    const save = ns.length && cx.length ? mean(ns.map(r => r.fare[c])) - mean(cx.map(r => r.fare[c])) : NaN;
    const extra = ns.length && cx.length ? mean(cx.map(r => r.duration)) - mean(ns.map(r => r.duration)) : NaN;
    return { fare, fareO, save, extra, rate: extra > 0 ? save / (extra / 60) : NaN, ns: ns.length, cx: cx.length };
  }
  function renderKpis(k, n) {
    $('k-fare').textContent = usd2(k.fare);
    const diff = k.fare - k.fareO;
    $('k-fare-d').innerHTML = `${diff >= 0 ? '<span class="up">▲ ' : '<span class="down">▼ '}${usd2(Math.abs(diff))}</span> vs ${CHECK[1 - f.check]} check (${usd2(k.fareO)}) · ${n} options`;
    if (isNaN(k.save)) {
      ['k-save', 'k-time', 'k-rate'].forEach(id => { $(id).textContent = 'N/A'; });
      $('k-save-d').textContent = k.ns ? 'No 1-stop flights in this selection' : 'No nonstop flights in this selection';
      $('k-time-d').textContent = 'Needs both nonstop and 1-stop flights'; $('k-rate-d').textContent = '';
      return;
    }
    $('k-save').textContent = usd2(k.save);
    $('k-save-d').textContent = `${k.ns} nonstop vs ${k.cx} one-stop options`;
    $('k-time').textContent = '+' + hm(k.extra);
    $('k-time-d').textContent = 'extra travel time with 1 stop';
    $('k-rate').textContent = k.save > 0 ? usd2(k.rate) + '/h' : 'No saving';
    $('k-rate-d').textContent = k.save > 0 ? 'saved for each extra hour you travel' : 'The stop is not cheaper here';
  }

  /* ---------- trend chart ---------- */
  function renderTrend(rows) {
    const days = [];
    for (let d = f.from; d <= f.to; d++) {
      const r = rows.filter(x => x.day === d);
      if (r.length) days.push({ d, now: mean(r.map(x => x.fare[f.check])), old: mean(r.map(x => x.fare[1 - f.check])), n: r.length });
    }
    const narrow = innerWidth < 560, W = 640, H = narrow ? 300 : 240, L = narrow ? 84 : 46, R = 24, T = 14, B = narrow ? 40 : 28;
    const vals = days.flatMap(x => [x.now, x.old]);
    const lo = Math.floor(Math.min(...vals) / 25) * 25 - 25, hi = Math.ceil(Math.max(...vals) / 25) * 25 + 25;
    const x = d => days.length > 1 ? L + (d - days[0].d) / (days[days.length - 1].d - days[0].d) * (W - L - R) : (W + L - R) / 2;
    const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const ticks = []; for (let v = lo; v <= hi; v += (hi - lo > 200 ? 100 : 50)) ticks.push(v);
    const path = k => days.map((p, i) => (i ? 'L' : 'M') + x(p.d).toFixed(1) + ',' + y(p[k]).toFixed(1)).join('');
    const svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${ticks.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">$${v}</text>`).join('')}
      ${days.filter((p, i) => (i % (innerWidth < 560 ? 7 : 4) === 0 && i <= days.length - 3) || i === days.length - 1).map((p, i, a) => `<text x="${x(p.d)}" y="${H - 8}" text-anchor="${i === a.length - 1 && a.length > 1 ? 'end' : 'middle'}">Jan ${p.d}</text>`).join('')}
      <path d="${path('old')}" fill="none" stroke="var(--old)" stroke-width="2" stroke-dasharray="5 4"/>
      <path d="${path('now')}" fill="none" stroke="var(--ns)" stroke-width="2.5"/>
      ${days.map(p => `<circle cx="${x(p.d)}" cy="${y(p.now)}" r="3.5" fill="var(--ns)" stroke="#fff" stroke-width="1.5"/>`).join('')}
      ${days.map(p => `<rect class="hit" data-d="${p.d}" x="${x(p.d) - (W - L - R) / Math.max(days.length, 2) / 2}" y="${T}" width="${(W - L - R) / Math.max(days.length, 2)}" height="${H - T - B}" fill="transparent"/>`).join('')}
    </svg>`;
    const box = $('trend'); box.innerHTML = svg;
    const hiDay = days.reduce((a, b) => (b.now > a.now ? b : a), days[0]), loDay = days.reduce((a, b) => (b.now < a.now ? b : a), days[0]);
    box.setAttribute('aria-label', `Average fare by travel date, ${CHECK[f.check]} check. Highest Jan ${hiDay.d} at ${usd(hiDay.now)}, lowest Jan ${loDay.d} at ${usd(loDay.now)}.`);
    box.querySelectorAll('.hit').forEach(h => { const p = days.find(q => q.d === +h.dataset.d);
      tipOn(h, `<b>Jan ${p.d}, 2027</b><br>${CHECK[f.check]}: ${usd2(p.now)}<br>${CHECK[1 - f.check]}: ${usd2(p.old)}<br>${p.n} options`); });
    $('lg-now').textContent = CHECK[f.check] + ' check'; $('lg-old').textContent = CHECK[1 - f.check] + ' check';
    $('trend-table').innerHTML = `<table><thead><tr><th>Travel date</th><th>${CHECK[f.check]}</th><th>${CHECK[1 - f.check]}</th><th>Options</th></tr></thead><tbody>${days.map(p => `<tr><td>Jan ${p.d}</td><td>${usd2(p.now)}</td><td>${usd2(p.old)}</td><td>${p.n}</td></tr>`).join('')}</tbody></table>`;
    return { hiDay, loDay };
  }

  /* ---------- route comparison ---------- */
  function renderRoutes(rows) {
    const c = f.check;
    const list = [1, 2, 3].filter(r => !f.route || r === +f.route).map(r => {
      const rr = rows.filter(x => x.route === r), ns = rr.filter(x => !x.stops), cx = rr.filter(x => x.stops);
      return { r, n: rr.length, nsF: mean(ns.map(x => x.fare[c])), cxF: mean(cx.map(x => x.fare[c])), extra: mean(cx.map(x => x.duration)) - mean(ns.map(x => x.duration)) };
    }).filter(x => x.n);
    const max = Math.max(...list.flatMap(x => [x.nsF, x.cxF].filter(v => !isNaN(v))));
    $('routes').innerHTML = list.map(x => {
      const save = x.nsF - x.cxF;
      const bar = (v, col, lab) => isNaN(v) ? `<span class="b">no ${lab} flights</span>` : `<span class="b"><i style="width:${(v / max * 55).toFixed(1)}%;background:${col}"></i>${usd(v)} · ${lab}</span>`;
      const note = isNaN(save) ? '' : save > 0 ? `1 stop saves <b>${usd(save)}</b> for <b>+${hm(x.extra)}</b>` : `1 stop is not cheaper here (+${hm(x.extra)})`;
      return `<div class="rt"><span class="nm">${ROUTES[x.r]}<small>${x.n} options</small></span><span class="bars">${bar(x.nsF, 'var(--ns)', 'nonstop')}${bar(x.cxF, 'var(--cx)', '1 stop')}</span><span class="note">${note}</span></div>`;
    }).join('');
    return list;
  }

  /* ---------- tooltip & help ---------- */
  const tip = $('tip');
  function tipOn(el, html) {
    const move = e => { tip.style.left = Math.min(e.clientX + 12, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
    el.addEventListener('pointerenter', e => { tip.innerHTML = html; tip.classList.add('on'); move(e); });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', () => tip.classList.remove('on'));
  }
  document.querySelectorAll('.help').forEach(b => {
    b.setAttribute('title', b.dataset.help);
    const show = () => { const r = b.getBoundingClientRect(); tip.textContent = b.dataset.help; tip.style.left = Math.min(r.left, innerWidth - 270) + 'px'; tip.style.top = (r.bottom + 8) + 'px'; tip.classList.add('on'); };
    b.addEventListener('focus', show); b.addEventListener('mouseenter', show);
    b.addEventListener('blur', () => tip.classList.remove('on')); b.addEventListener('mouseleave', () => tip.classList.remove('on'));
  });
  addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });

  /* ---------- states ---------- */
  function showState(kind) {
    const s = $('state'), c = $('content');
    if (!kind) { s.hidden = true; c.hidden = false; return; }
    c.hidden = true; s.hidden = false; s.className = 'state' + (kind === 'error' ? ' err' : '');
    s.innerHTML = kind === 'loading' ? '<h2>Loading fares…</h2><div class="skel"></div><div class="skel" style="max-width:300px"></div>'
      : kind === 'error' ? '<h2>We couldn’t load the fare data</h2><p>Nothing is shown rather than wrong numbers. Try again in a moment.</p><button class="btn" type="button" onclick="location.href=location.pathname">Try again</button>'
      : '<h2>No flights match these filters</h2><p>Try a wider travel-date range or another route or airline. The “from” date must be on or before the “to” date.</p><button class="btn" type="button" id="empty-reset">Reset filters</button>';
    const er = $('empty-reset'); if (er) er.addEventListener('click', reset);
  }

  /* ---------- main ---------- */
  let ALL = [];
  function render() {
    readForm();
    const rows = select(ALL);
    $('active').innerHTML = activeText(rows.length);
    if (!rows.length) { showState('empty'); return; }
    showState(null);
    const k = kpis(rows); renderKpis(k, rows.length);
    const t = renderTrend(rows); const r = renderRoutes(rows);
    const best = r.filter(x => x.nsF - x.cxF > 0).sort((a, b) => (b.nsF - b.cxF) / b.extra - (a.nsF - a.cxF) / a.extra)[0];
    $('summary').textContent = `In short: with these filters the average fare is ${usd2(k.fare)}` +
      (isNaN(k.save) ? '.' : `, and taking 1 stop saves ${usd2(k.save)} on average for ${hm(k.extra)} more travel time.`) +
      (best ? ` The stop pays off most on ${ROUTES[best.r]}.` : '') + ` Highest daily average: Jan ${t.hiDay.d}; lowest: Jan ${t.loDay.d}.`;
  }
  function reset() {
    document.querySelector('input[name=check][value="1"]').checked = true;
    $('from').value = '2027-01-04'; $('to').value = '2027-01-31'; $('route').value = ''; $('airline').value = '';
    render();
  }
  $('filters').addEventListener('change', render);
  $('reset').addEventListener('click', reset);

  const sim = params.get('simulate');
  if (sim === 'loading') { showState('loading'); return; }
  showState('loading');
  setTimeout(() => {
    try {
      if (sim === 'error' || typeof window.FLIGHT_DATA !== 'string') throw new Error('data');
      ALL = parse(window.FLIGHT_DATA);
      if (ALL.length !== 504) throw new Error('shape');
      render();
    } catch (e) { showState('error'); }
  }, 150);
})();

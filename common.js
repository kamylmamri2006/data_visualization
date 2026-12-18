'use strict';
/* Shared helpers for the live and tracked pages */
window.FV = (() => {
  const $ = id => document.getElementById(id);
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const hm = m => { m = Math.round(m); const s = m < 0 ? '−' : ''; m = Math.abs(m); return s + (m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'); };
  const time = t => (t || '').slice(11, 16);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const CITY = { MIA: 'Miami', LAX: 'Los Angeles', ORD: 'Chicago', SFO: 'San Francisco', ATL: 'Atlanta', BOS: 'Boston', DEN: 'Denver', SEA: 'Seattle', LAS: 'Las Vegas', AUS: 'Austin', JFK: 'New York', LGA: 'New York', EWR: 'Newark', 'JFK,LGA,EWR': 'New York' };
  const short = code => code === 'JFK,LGA,EWR' ? 'NYC' : code.split(',')[0];
  const ICON = {
    plane: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17c3-8 6-8 9-3s6 5 9-3"/><circle cx="12" cy="14" r="2.2" fill="currentColor"/></svg>',
    direct: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h15"/><path d="m14 6 6 6-6 6"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>'
  };

  /* tooltip */
  const tip = $('tip');
  function tipOn(el, html) {
    const move = e => { tip.style.left = Math.min(e.clientX + 12, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
    el.addEventListener('pointerenter', e => { tip.innerHTML = html; tip.classList.add('on'); move(e); });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', () => tip.classList.remove('on'));
  }
  function helpButtons() {
    document.querySelectorAll('.help').forEach(b => {
      b.title = b.dataset.help;
      const show = () => { const r = b.getBoundingClientRect(); tip.textContent = b.dataset.help; tip.style.left = Math.min(r.left, innerWidth - 270) + 'px'; tip.style.top = (r.bottom + 8) + 'px'; tip.classList.add('on'); };
      b.addEventListener('focus', show); b.addEventListener('mouseenter', show);
      b.addEventListener('blur', () => tip.classList.remove('on')); b.addEventListener('mouseleave', () => tip.classList.remove('on'));
    });
    addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
  }

  /* best option for a given value of time ($/h) */
  function analyse(opts, tv) {
    const ranked = opts.map(o => ({ ...o, real: o.price + o.minutes / 60 * tv })).sort((a, b) => a.real - b.real || a.price - b.price);
    const byPrice = (a, b) => a.price - b.price || a.minutes - b.minutes;
    const ns = opts.filter(o => !o.stops).sort(byPrice)[0], cx = opts.filter(o => o.stops).sort(byPrice)[0];
    const cheapest = [...opts].sort(byPrice)[0], fastest = [...opts].sort((a, b) => a.minutes - b.minutes || a.price - b.price)[0];
    return { ranked, best: ranked[0], ns, cx, cheapest, fastest };
  }

  /* price vs time scatter */
  function scatter(box, a, opts = {}) {
    const o = a.ranked, narrow = innerWidth < 620;
    const W = 640, H = opts.h || (narrow ? 340 : 270), L = narrow ? 84 : 52, R = 18, T = 14, B = narrow ? 44 : 34;
    const xs = o.map(d => d.minutes / 60), ys = o.map(d => d.price);
    const x0 = Math.floor(Math.min(...xs)), x1 = Math.max(Math.ceil(Math.max(...xs)), x0 + 1);
    const span = Math.max(...ys) - Math.min(...ys), step = span > 800 ? 200 : span > 400 ? 100 : 50;
    const y0 = Math.max(0, Math.floor(Math.min(...ys) / step) * step - step), y1 = Math.ceil(Math.max(...ys) / step) * step + step;
    const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const yt = []; for (let v = y0; v <= y1; v += step * ((y1 - y0) / step > 6 ? 2 : 1)) yt.push(v);
    const xt = []; const xs2 = Math.max(1, Math.ceil((x1 - x0) / (narrow ? 4 : 7))); for (let v = x0; v <= x1; v += xs2) xt.push(v);
    const b = a.best;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${yt.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">$${v}</text>`).join('')}
      ${xt.map(v => `<text x="${X(v)}" y="${H - 10}" text-anchor="middle">${v}h</text>`).join('')}
      ${o.map(d => `<circle cx="${X(d.minutes / 60)}" cy="${Y(d.price)}" r="6.5" fill="${d.stops ? 'var(--cx)' : 'var(--ns)'}" stroke="#fff" stroke-width="2"/>`).join('')}
      <circle cx="${X(b.minutes / 60)}" cy="${Y(b.price)}" r="12" fill="none" stroke="var(--ink)" stroke-width="2.5"/>
      ${o.map((d, i) => `<circle class="hit" data-i="${i}" cx="${X(d.minutes / 60)}" cy="${Y(d.price)}" r="13" fill="transparent"/>`).join('')}
    </svg>`;
    box.querySelectorAll('.hit').forEach(h => { const d = o[+h.dataset.i];
      tipOn(h, `<b>${esc((d.airlines || []).join(' + '))}</b><br>${time(d.depart)} → ${time(d.arrive)} · ${hm(d.minutes)}<br>${d.stops ? d.stops + ' stop · via ' + esc((d.via || []).join(', ')) : 'Nonstop'}<br><b>${usd(d.price)}</b> · real cost ${usd(d.real)}`); });
    box.setAttribute('aria-label', `${o.length} flight options, price against travel time: ${usd(Math.min(...ys))} to ${usd(Math.max(...ys))}, ${hm(Math.min(...xs) * 60)} to ${hm(Math.max(...xs) * 60)}.`);
  }

  /* line over time; pts = [[ms, price]], dots = optional [[ms, price, color]] */
  function line(box, pts, opts = {}) {
    const narrow = innerWidth < 620, W = 640, H = opts.h || (narrow ? 340 : 270), L = narrow ? 84 : 52, R = 24, T = 14, B = narrow ? 44 : 34;
    const all = pts.map(p => p[1]).concat((opts.dots || []).map(d => d[1]));
    const t0 = Math.min(...pts.map(p => p[0]).concat((opts.dots || []).map(d => d[0]))), t1 = Math.max(...pts.map(p => p[0]).concat((opts.dots || []).map(d => d[0])));
    const span = Math.max(...all) - Math.min(...all), step = span > 300 ? 100 : span > 120 ? 50 : 25;
    const y0 = Math.max(0, Math.floor(Math.min(...all) / step) * step - step), y1 = Math.ceil(Math.max(...all) / step) * step + step;
    const X = t => L + (t - t0) / Math.max(t1 - t0, 1) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const yt = []; for (let v = y0; v <= y1; v += step * ((y1 - y0) / step > 6 ? 2 : 1)) yt.push(v);
    const fmt = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const xt = [t0, t0 + (t1 - t0) / 2, t1];
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('');
    const area = pts.length ? d + `L${X(pts[pts.length - 1][0]).toFixed(1)},${H - B}L${X(pts[0][0]).toFixed(1)},${H - B}Z` : '';
    const lo = pts.reduce((a, b) => (b[1] < a[1] ? b : a), pts[0]);
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <defs><linearGradient id="fill-${box.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ns)" stop-opacity=".22"/><stop offset="1" stop-color="var(--ns)" stop-opacity="0"/></linearGradient></defs>
      ${yt.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">$${v}</text>`).join('')}
      ${xt.map((t, i) => `<text x="${X(t)}" y="${H - 10}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${fmt(t)}</text>`).join('')}
      <path d="${area}" fill="url(#fill-${box.id})"/>
      <path d="${d}" fill="none" stroke="var(--ns)" stroke-width="2.5" stroke-linejoin="round"/>
      ${lo ? `<circle cx="${X(lo[0])}" cy="${Y(lo[1])}" r="4" fill="var(--good)" stroke="#fff" stroke-width="1.5"/><text x="${X(lo[0])}" y="${Y(lo[1]) + 18}" text-anchor="middle" style="fill:var(--good);font-weight:600">low ${usd(lo[1])}</text>` : ''}
      ${(opts.dots || []).map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="6" fill="${p[2]}" stroke="#fff" stroke-width="2"/>`).join('')}
      ${pts.length ? `<circle cx="${X(pts[pts.length - 1][0])}" cy="${Y(pts[pts.length - 1][1])}" r="5" fill="var(--ns)" stroke="#fff" stroke-width="2"/>` : ''}
      ${pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${X(p[0]) - (W - L - R) / pts.length / 2}" y="${T}" width="${(W - L - R) / pts.length}" height="${H - T - B}" fill="transparent"/>`).join('')}
    </svg>`;
    box.querySelectorAll('.hit').forEach(h => { const p = pts[+h.dataset.i]; tipOn(h, `<b>${fmt(p[0])}</b><br>Lowest fare: ${usd(p[1])}`); });
  }

  function spark(pts, color = 'var(--ns)') {
    if (!pts || pts.length < 2) return '';
    const W = 220, H = 42, ys = pts.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    const X = i => i / (pts.length - 1) * (W - 6) + 3, Y = v => H - 4 - (hi === lo ? .5 : (v - lo) / (hi - lo)) * (H - 8);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><circle cx="${X(pts.length - 1)}" cy="${Y(ys[ys.length - 1])}" r="3.5" fill="${color}"/></svg>`;
  }

  function state(kind, title, msg) {
    const s = $('state'), c = $('content');
    if (!kind) { s.hidden = true; c.hidden = false; return; }
    c.hidden = true; s.hidden = false; s.className = 'state' + (kind === 'error' ? ' err' : '');
    s.innerHTML = kind === 'loading'
      ? `<h2>${esc(title || 'Loading…')}</h2><div class="skel"></div><div class="skel" style="max-width:300px"></div>`
      : `<div class="ico">${kind === 'error' ? ICON.warn : kind === 'empty' ? ICON.empty : ICON.search}</div><h2>${esc(title)}</h2><p>${esc(msg)}</p>`;
  }

  return { $, usd, hm, time, esc, LOCAL, CITY, short, ICON, tipOn, helpButtons, analyse, scatter, line, spark, state };
})();

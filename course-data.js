'use strict';
/* Shared model for the course pages (overview + diagnostic views).
   Same parsing and KPI definitions everywhere; global filters travel in the URL. */
window.FVC = (() => {
  const ROUTES = { 1: 'JFK → LAX', 2: 'JFK → MIA', 3: 'JFK → ORD' };
  const AIRLINES = { 1: 'Airline 1', 2: 'Airline 2', 3: 'Airline 3' };
  const CHECK = ['Dec 1', 'Dec 15'];
  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DEF = { check: '1', from: '2027-01-04', to: '2027-01-31', route: '', airline: '' };
  const $ = id => document.getElementById(id);
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
  const weekday = d => (4 + d - 1) % 7; // Jan 1, 2027 is a Friday (Mon = 0)

  function parse(raw) {
    return raw.split(';').map((row, i) => {
      const [head, dur, stops, lay, p0, p1] = row.split(' ');
      return { id: 'I' + String(i + 1).padStart(4, '0'), route: +head[0], airline: +head[1], day: +head.slice(2, 4),
        dep: head.slice(4, 6) + ':' + head.slice(6, 8), hour: +head.slice(4, 6), duration: +dur, stops: +stops, layover: +lay, fare: [+p0, +p1] };
    });
  }

  /* ---- global filter state <-> URL <-> form ---- */
  function readParams() {
    const p = new URLSearchParams(location.search), st = { ...DEF };
    if (p.get('check') === '0' || p.get('check') === '1') st.check = p.get('check');
    ['from', 'to'].forEach(k => { const v = p.get(k); if (/^2027-01-(0[4-9]|[12]\d|3[01])$/.test(v || '')) st[k] = v; });
    ['route', 'airline'].forEach(k => { const v = p.get(k); if (/^[123]$/.test(v || '')) st[k] = v; });
    return st;
  }
  function applyToForm(st) {
    const r = document.querySelector(`input[name=check][value="${st.check}"]`); if (r) r.checked = true;
    $('from').value = st.from; $('to').value = st.to; $('route').value = st.route; $('airline').value = st.airline;
  }
  function readForm() {
    return { check: document.querySelector('input[name=check]:checked').value, from: $('from').value || DEF.from, to: $('to').value || DEF.to, route: $('route').value, airline: $('airline').value };
  }
  function query(st, extra = {}) {
    const q = new URLSearchParams();
    Object.entries(st).forEach(([k, v]) => { if (v !== DEF[k]) q.set(k, v); });
    Object.entries(extra).forEach(([k, v]) => { if (v != null && v !== '') q.set(k, v); });
    const s = q.toString(); return s ? '?' + s : '';
  }
  /* keep the URL and every context-carrying link in sync with the filters */
  function sync(st, extra) {
    history.replaceState(null, '', location.pathname + query(st, extra));
    document.querySelectorAll('a[data-keep]').forEach(a => { a.href = a.dataset.keep + query(st); });
  }
  function select(rows, st) {
    const f = +st.from.slice(8), t = +st.to.slice(8);
    return rows.filter(r => r.day >= f && r.day <= t && (!st.route || r.route === +st.route) && (!st.airline || r.airline === +st.airline));
  }
  function contextText(st, n) {
    return `Showing <b>${CHECK[+st.check]}</b> price check · travel <b>Jan ${+st.from.slice(8)}–${+st.to.slice(8)}, 2027</b> · <b>${st.route ? ROUTES[st.route] : 'all routes'}</b> · <b>${st.airline ? 'Fictional ' + AIRLINES[st.airline] : 'all airlines'}</b> — <b>${n}</b> flight options.`;
  }

  /* ---- the one KPI used everywhere: saving with a stop, per extra hour ---- */
  function tradeoff(rows, c) {
    const ns = rows.filter(r => !r.stops), cx = rows.filter(r => r.stops);
    const nsF = mean(ns.map(r => r.fare[c])), cxF = mean(cx.map(r => r.fare[c]));
    const save = nsF - cxF, extra = mean(cx.map(r => r.duration)) - mean(ns.map(r => r.duration));
    const ok = ns.length > 0 && cx.length > 0;
    return { ns: ns.length, cx: cx.length, nsF, cxF, save: ok ? save : NaN, extra: ok ? extra : NaN, rate: ok && extra > 0 && save > 0 ? save / (extra / 60) : NaN,
      nsSum: ns.reduce((s, r) => s + r.fare[c], 0), cxSum: cx.reduce((s, r) => s + r.fare[c], 0) };
  }

  /* Insights tab on every course page */
  const sub = document.querySelector('.subnav');
  if (sub && !sub.querySelector('a[href="./insights.html"]')) sub.insertAdjacentHTML('beforeend', '<a href="./insights.html"><b>4</b>Insights</a>');

  /* Email action on the insights and explorer pages (loaded after the page script) */
  if (/\/(insights|detail)\.html$/.test(location.pathname)) {
    const sc = document.createElement('script'); sc.src = './email.js'; sc.defer = true; document.head.appendChild(sc);
  }

  /* Overview page: restore filters from the URL before app.js runs, then keep URL + links in sync */
  if (document.body && document.body.dataset.page === 'overview' && $('filters')) {
    applyToForm(readParams());
    const keep = () => setTimeout(() => sync(readForm()), 0);
    $('filters').addEventListener('change', keep);
    $('reset').addEventListener('click', keep);
    addEventListener('click', e => { if (e.target.closest('#empty-reset')) keep(); });
    keep();
  }

  return { ROUTES, AIRLINES, CHECK, WD, DEF, mean, weekday, parse, readParams, applyToForm, readForm, query, sync, select, contextText, tradeoff };
})();

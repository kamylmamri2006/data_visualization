'use strict';
(() => {
  const { $, usd, hm, time, esc, LOCAL, ICON, helpButtons, analyse, scatter, line, state } = window.FV;
  let DATA = null;

  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const now = new Date();
  $('date').min = iso(now); $('date').max = iso(new Date(now.getTime() + 330 * 864e5)); $('date').value = iso(new Date(now.getTime() + 30 * 864e5));
  const p = new URLSearchParams(location.search);
  ['from', 'to', 'date', 'tv'].forEach(k => { if (p.get(k)) $(k).value = p.get(k); });
  helpButtons();
  state('idle', 'Where are you flying?', 'Pick a trip and press Check. Moving the time slider re-ranks flights instantly, without a new search.');

  const tvNow = () => Math.max(0, +$('tv').value || 0);
  const pick = o => `${esc(o.airlines.join(' + '))} · ${time(o.depart)}→${time(o.arrive)}`;

  function renderVerdict(a, tv) {
    const b = a.best, v = $('verdict'), isStop = !!b.stops;
    let why;
    if (isStop && a.ns) { const s = a.ns.price - b.price, x = b.minutes - a.ns.minutes; why = x > 0 ? `saves <b>${usd(s)}</b> for <b>+${hm(x)}</b> = <b>${usd(s / (x / 60))}/h</b>` : `cheaper and not slower`; }
    else if (isStop) why = 'no nonstop this day';
    else if (a.cx && a.cx.price < b.price) { const s = b.price - a.cx.price, x = a.cx.minutes - b.minutes; why = `the stop only saves <b>${usd(s / (x / 60))}/h</b>`; }
    else why = 'no stop is cheaper';
    const sides = [['Nonstop', a.ns, 'var(--ns)', !isStop], ['With a stop', a.cx, 'var(--cx)', isStop]];
    const pMax = Math.max(...sides.filter(s => s[1]).map(s => s[1].price)), mMax = Math.max(...sides.filter(s => s[1]).map(s => s[1].minutes));
    v.className = 'verdict ' + (isStop ? 'stop' : 'nonstop');
    v.innerHTML = `<span class="icon">${isStop ? ICON.stop : ICON.direct}</span>
      <div><p class="kicker">At ${usd(tv)}/h, my pick</p><h2>${isStop ? 'Take the stop' : 'Go nonstop'}</h2>
      <p class="pick"><b>${pick(b)}</b> · <b>${usd(b.price)}</b> · ${why}</p></div>
      <div class="vs">${sides.map(([name, o, col, win]) => `<div class="side${win ? ' win' : ''}">
        <span class="who"><i style="background:${col}"></i>${name}${win ? ' · picked' : ''}</span>
        ${o ? `<div class="row"><span>Price</span><span class="track"><span style="width:${(o.price / pMax * 100).toFixed(1)}%;background:${col}"></span></span><b>${usd(o.price)}</b></div>
               <div class="row"><span>Time</span><span class="track"><span style="width:${(o.minutes / mMax * 100).toFixed(1)}%;background:${col};opacity:.55"></span></span><b>${hm(o.minutes)}</b></div>`
             : '<div class="row"><span></span><span>None this day</span><b></b></div>'}
      </div>`).join('')}</div>`;
  }

  function renderKpis(a, ins) {
    const set = (id, v, d) => { $(id).innerHTML = v; $(id + '-d').textContent = d; };
    set('k-ns', a.ns ? usd(a.ns.price) : 'None', a.ns ? `${hm(a.ns.minutes)} · ${a.ns.airlines.join(' + ')}` : 'No nonstop this day');
    set('k-cx', a.cx ? usd(a.cx.price) : 'None', a.cx ? `${hm(a.cx.minutes)} · via ${a.cx.via.join(', ')}` : 'Only nonstops this day');
    if (a.ns && a.cx && a.cx.price < a.ns.price && a.cx.minutes > a.ns.minutes) {
      const s = a.ns.price - a.cx.price, x = a.cx.minutes - a.ns.minutes;
      set('k-rate', usd(s / (x / 60)) + '/h', `${usd(s)} for +${hm(x)}`);
    } else set('k-rate', 'N/A', a.ns && a.cx ? 'The stop is not cheaper' : 'Needs both kinds of flight');
    if (ins && ins.level) set('k-lvl', `<span class="lvl lvl-${esc(ins.level)}">${esc(ins.level[0].toUpperCase() + ins.level.slice(1))}</span>`, 'Google Flights rating');
    else set('k-lvl', 'N/A', 'No rating for this search');
  }

  function renderHistory(ins) {
    const h = ins && ins.history && ins.history.length > 1 ? ins.history.map(([t, v]) => [t > 1e12 ? t : t * 1000, v]) : null;
    if (!h) { $('history').innerHTML = '<p class="hint">Google has no price history for this search.</p>'; $('history-note').textContent = ''; return; }
    line($('history'), h);
    const ps = h.map(x => x[1]), lo = Math.min(...ps), hi = Math.max(...ps), last = ps[ps.length - 1];
    $('history').setAttribute('aria-label', `Lowest fare over recent weeks: ${usd(lo)} to ${usd(hi)}, now ${usd(last)}.`);
    $('history-note').textContent = `Now ${usd(last)} · seen ${usd(lo)}–${usd(hi)}`;
  }

  function renderTable(a) {
    const maxM = Math.max(...a.ranked.map(d => d.minutes));
    const tags = d => [d === a.best ? '<span class="tagx best">Best for you</span>' : '', d.price === a.cheapest.price ? '<span class="tagx">Cheapest</span>' : '',
      d.minutes === a.fastest.minutes ? '<span class="tagx">Fastest</span>' : '', d.overnight ? '<span class="tagx warn">Overnight</span>' : '', d.delays ? '<span class="tagx warn">Often late</span>' : ''].join('');
    const tl = d => { const w = (d.minutes / maxM * 100).toFixed(0), c = d.stops ? 'var(--cx)' : 'var(--ns)';
      return `<span class="timeline" style="width:${w}%" aria-hidden="true">${d.stops ? Array.from({ length: d.stops + 1 }, () => `<span class="seg-l" style="background:${c}"></span>`).join('<span class="stopdot"></span>') : `<span class="seg-l" style="background:${c}"></span>`}</span>`; };
    $('table').innerHTML = `<thead><tr><th>Flight</th><th>Journey</th><th class="n">Fare</th><th class="n">Real cost</th></tr></thead><tbody>` +
      a.ranked.map(d => `<tr${d === a.best ? ' class="best"' : ''}>
        <td><span class="when">${time(d.depart)} → ${time(d.arrive)}</span><small>${esc(d.airlines.join(' + '))} · ${esc(d.from)}→${esc(d.to)}</small><small>${tags(d)}</small></td>
        <td style="min-width:170px">${tl(d)}<small>${hm(d.minutes)} · ${d.stops ? d.stops + ' stop · ' + d.via.map(esc).join(', ') : 'nonstop'}</small></td>
        <td class="n"><span class="price">${usd(d.price)}</span></td><td class="n">${usd(d.real)}</td></tr>`).join('') + '</tbody>';
  }

  function render() {
    const tv = tvNow();
    $('tvv').textContent = usd(tv) + '/h';
    if (!DATA) return;
    if (!DATA.options.length) { state('empty', 'No flights found', 'Nothing for this route and date. Check the airport codes or try another day.'); return; }
    state(null);
    const opts = DATA.options.map(o => ({ ...o, via: (o.layovers || []).map(l => l.id) }));
    const a = analyse(opts, tv);
    renderVerdict(a, tv); renderKpis(a, DATA.insights); scatter($('scatter'), a); renderHistory(DATA.insights); renderTable(a);
    const q = DATA.query;
    $('foot').textContent = `${q.from} → ${q.to} · ${new Date(q.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${DATA.options.length} options · checked ${new Date(DATA.checkedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
  }

  async function search(e) {
    if (e) e.preventDefault();
    const clean = v => v.trim().toUpperCase().replace(/\s+/g, '');
    const from = clean($('from').value), to = clean($('to').value), date = $('date').value, re = /^[A-Z]{3}(,[A-Z]{3}){0,2}$/;
    if (!re.test(from) || !re.test(to)) { state('error', 'Check the airport codes', 'Use 3-letter codes like JFK or MIA (up to 3, separated by commas).'); return; }
    history.replaceState(null, '', '?' + new URLSearchParams({ from, to, date, tv: $('tv').value }));
    $('go').disabled = true; state('loading', 'Checking real fares…');
    try {
      const r = await fetch(LOCAL ? './mock-search.json' : './api/search?' + new URLSearchParams({ from, to, date }));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The fare service did not answer. Try again in a moment.');
      if (LOCAL) j.query = { from, to, date };
      DATA = j; render();
    } catch (err) { DATA = null; state('error', 'Couldn’t get fares', err.message); }
    finally { $('go').disabled = false; }
  }

  $('form').addEventListener('submit', search);
  $('tv').addEventListener('input', () => { render(); if (DATA) history.replaceState(null, '', '?' + new URLSearchParams({ ...DATA.query, tv: $('tv').value })); });
  $('tvv').textContent = usd(tvNow()) + '/h';
  if (p.get('from') && p.get('to') && p.get('date')) search();
})();

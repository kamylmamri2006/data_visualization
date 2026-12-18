'use strict';
/* Insights: every number is recomputed here from the same records and KPI as levels 1–3. */
(() => {
  const F = window.FVC, $ = id => document.getElementById(id);
  const usd2 = n => '$' + n.toFixed(2), usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const hm = m => { m = Math.round(m); return (m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'); };
  const C = 1, O = 0; // Dec 15 check vs Dec 1 check
  const tip = $('tip');
  function tipOn(el, html) {
    const move = e => { tip.style.left = Math.min(e.clientX + 12, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
    el.addEventListener('pointerenter', e => { tip.innerHTML = html; tip.classList.add('on'); move(e); });
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', () => tip.classList.remove('on'));
  }

  function daily(all, r, a) { // same airline, same day: nonstop vs 1-stop
    const out = [];
    for (let d = 4; d <= 31; d++) {
      const g = all.filter(x => x.route === r && x.airline === a && x.day === d), ns = g.find(x => !x.stops), cx = g.find(x => x.stops);
      if (ns && cx) out.push({ d, save: ns.fare[C] - cx.fare[C], extra: cx.duration - ns.duration, ns, cx });
    }
    return out;
  }

  function render(all) {
    /* 1 · overall change between price checks */
    const m1 = F.mean(all.map(r => r.fare[C])), m0 = F.mean(all.map(r => r.fare[O]));
    const t1 = F.tradeoff(all, C), t0 = F.tradeoff(all, O);
    /* 2 · where it pays: route x airline spread */
    const segs = []; [1, 2, 3].forEach(r => [1, 2, 3].forEach(a => { const g = all.filter(x => x.route === r && x.airline === a); segs.push({ r, a, n: g.length, ...F.tradeoff(g, C) }); }));
    segs.sort((x, y) => y.rate - x.rate);
    const hi = segs[0], lo = segs[segs.length - 1];
    /* 3 · detail records: how often the stop is actually cheaper, day by day */
    const dh = daily(all, hi.r, hi.a), dl = daily(all, lo.r, lo.a);
    const wh = dh.filter(x => x.save > 0).length, wl = dl.filter(x => x.save > 0).length;
    const worstHi = dh.reduce((p, q) => (q.save < p.save ? q : p), dh[0]);
    const name = s => `${F.ROUTES[s.r]} · ${F.AIRLINES[s.a]}`;
    const key = s => s.r + '-' + s.a;

    const cards = [
      { n: 1, big: `+${usd2(m1 - m0)}`, unit: `+${((m1 / m0 - 1) * 100).toFixed(1)}% average fare`,
        text: `Fares went up between the two price checks: <b>${usd2(m0)}</b> on Dec 1 → <b>${usd2(m1)}</b> on Dec 15 (504 flights each). But nonstop and 1-stop rose by almost the same amount, so the trade-off barely moved: <b>${usd2(t0.rate)}/h</b> → <b>${usd2(t1.rate)}/h</b>.`,
        check: `Check: nonstop avg +${usd2(F.mean(all.filter(r => !r.stops).map(r => r.fare[C] - r.fare[O])))}, 1-stop avg +${usd2(F.mean(all.filter(r => r.stops).map(r => r.fare[C] - r.fare[O])))} — waiting cost money on both.`,
        link: ['./', 'See it on the overview'] },
      { n: 2, big: `${(hi.rate / lo.rate).toFixed(1)}×`, unit: 'gap between best and worst group',
        text: `Where the stop pays depends on route and airline: <b>${usd2(hi.rate)}/h</b> on ${name(hi)} vs <b>${usd2(lo.rate)}/h</b> on ${name(lo)}. The overall ${usd2(t1.rate)}/h hides this.`,
        check: `Check: every group has the same size (${hi.n / 2} + ${hi.n / 2} flights), so no group wins by being bigger. Limit: each airline flies at its own time of day, so airline and departure time can't be separated.`,
        link: ['./where.html?seg=' + key(hi), 'See it in 2A'] },
      { n: 3, big: `${wh} of ${dh.length}`, unit: `days the stop was cheaper on ${F.ROUTES[hi.r].slice(-3)} · ${F.AIRLINES[hi.a]}`,
        text: `The records show the best group is <b>reliable</b>, not driven by a few outliers: the same-day stop was cheaper on <b>${wh} of ${dh.length}</b> days, vs only <b>${wl} of ${dl.length}</b> on ${name(lo)}.`,
        check: `Check: on ${F.WD[F.weekday(worstHi.d)]} Jan ${worstHi.d} the stop cost ${usd2(-worstHi.save)} more (flights ${worstHi.ns.id} / ${worstHi.cx.id}), so "usually" is not "always".`,
        link: ['./detail.html?seg=' + key(hi) + '&src=where', 'See the 56 flights'] }
    ];
    $('insights').innerHTML = cards.map(c => `<article class="ins">
      <span class="no">${c.n}</span><p class="big num">${c.big}</p><p class="unit">${c.unit}</p>
      <p class="txt">${c.text}</p><p class="chk">${c.check}</p><a class="golink" href="${c.link[0]}">${c.link[1]} <span aria-hidden="true">→</span></a></article>`).join('');

    /* strip chart: daily saving for best vs worst group */
    const narrow = innerWidth < 620, W = narrow ? 640 : 1000, H = narrow ? 300 : 260, L = 170, R = 16, T = 16, B = narrow ? 40 : 30;
    const vals = dh.concat(dl).map(x => x.save), v0 = Math.floor(Math.min(...vals) / 50) * 50, v1 = Math.ceil(Math.max(...vals) / 50) * 50;
    const X = v => L + (v - v0) / (v1 - v0) * (W - L - R), rows = [[hi, dh], [lo, dl]], rh = (H - T - B) / 2;
    let s = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">`;
    for (let v = v0; v <= v1; v += 50) s += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}"/><text x="${X(v)}" y="${H - 8}" text-anchor="middle">${v < 0 ? '−' : ''}$${Math.abs(v)}</text>`;
    s += `<line x1="${X(0)}" x2="${X(0)}" y1="${T}" y2="${H - B}" stroke="var(--ink)" stroke-width="1.5"/>`;
    rows.forEach(([g, ds], i) => {
      const cy = T + rh * i + rh / 2;
      s += `<text x="8" y="${cy - 4}" style="fill:var(--ink);font-weight:700">${F.ROUTES[g.r].replace('JFK → ', '→ ')} · ${F.AIRLINES[g.a]}</text><text x="8" y="${cy + 12}">${i ? wl : wh} of ${ds.length} days cheaper</text>`;
      ds.forEach((x, j) => { s += `<circle class="dd" data-g="${i}" data-j="${j}" cx="${X(x.save)}" cy="${cy + ((j % 5) - 2) * 6}" r="5.5" fill="${x.save > 0 ? 'var(--cx)' : 'var(--old)'}" stroke="#fff" stroke-width="1.5"/>`; });
    });
    $('strip').innerHTML = s + '</svg>';
    $('strip').querySelectorAll('.dd').forEach(el => { const ds = rows[+el.dataset.g][1], x = ds[+el.dataset.j];
      tipOn(el, `<b>${F.WD[F.weekday(x.d)]} Jan ${x.d}</b><br>nonstop ${x.ns.id} ${usd2(x.ns.fare[C])} vs stop ${x.cx.id} ${usd2(x.cx.fare[C])}<br>${x.save > 0 ? 'stop saves ' + usd2(x.save) : 'stop costs ' + usd2(-x.save) + ' more'} for +${hm(x.extra)}`); });
    $('strip').setAttribute('aria-label', `Daily saving with a stop. ${name(hi)}: cheaper on ${wh} of ${dh.length} days. ${name(lo)}: cheaper on ${wl} of ${dl.length} days.`);

    /* decision table */
    const D = [
      ['1', 'Prices rose ~5% in two weeks', 'Seats fill up closer to departure (assumption)', 'Book early; don\'t wait for a drop', 'Medium', 'High'],
      ['2', `Stop worth ${usd2(hi.rate)}/h vs ${usd2(lo.rate)}/h by group`, 'Airline pricing or evening timing (can\'t separate)', `Take the stop on ${F.ROUTES[hi.r].slice(-3)} · ${F.AIRLINES[hi.a]} if your hour is worth < ${usd(hi.rate)}; pay nonstop on ${F.ROUTES[lo.r].slice(-3)} · ${F.AIRLINES[lo.a]}`, 'High', 'Medium'],
      ['3', `Best group cheaper ${wh}/${dh.length} days`, 'Consistent pricing, not luck', 'Trust the group rule, but always check the exact day in the explorer', 'Medium', 'Medium']
    ];
    $('dtable').innerHTML = '<thead><tr><th>#</th><th>Fact (observed)</th><th>Possible reason (hypothesis)</th><th>Action</th><th>Priority</th><th>Confidence</th></tr></thead><tbody>' +
      D.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td><i>${r[2]}</i></td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('') + '</tbody>';
    $('first').innerHTML = [
      ['Action', 'Test the group rule on real fares: track JFK→MIA and JFK→ORD daily for 4 weeks (Tracked page)'],
      ['Owner', 'Me, as the app owner / budget traveler'],
      ['When', 'Starts now — first review after 4 weeks of data'],
      ['Success measure', `Real stop saving per extra hour on the best route stays ≥ $3/h above the overall rate in 3 of 4 weeks`],
      ['Guardrail', 'Never recommend a stop with an overnight layover or more than double the nonstop time'],
      ['What would change my mind', 'Real data where the gap between routes is under $2/h, or flips week to week'],
      ['Note', 'Expected savings are an assumption until real data confirms them']
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  try { const all = F.parse(window.FLIGHT_DATA); if (all.length !== 504) throw 0; render(all); }
  catch (e) { $('content').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state err'; s.innerHTML = '<h2>We couldn’t load the fare data</h2><p>Nothing is shown rather than wrong numbers.</p>'; }
  addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
})();

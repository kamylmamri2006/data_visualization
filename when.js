'use strict';
(() => {
  const F = window.FVC, $ = id => document.getElementById(id);
  const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const usd2 = n => '$' + n.toFixed(2);
  const hm = m => { m = Math.round(m); return (m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'); };
  const tip = $('tip');
  let ALL = [];
  function tipOn(el, html) {
    const move = e => { tip.style.left = Math.min(e.clientX + 12, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
    el.addEventListener('pointerenter', e => { tip.innerHTML = html; tip.classList.add('on'); move(e); });
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', () => tip.classList.remove('on'));
  }

  function axes(W, H, L, R, T, B, y0, y1, step, Y) {
    let s = ''; for (let v = y0; v <= y1 + .001; v += step) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">$${v}/h</text>`;
    return s;
  }

  function render() {
    const st = F.readForm(), c = +st.check, o = 1 - c;
    const rows = F.select(ALL, st);
    F.sync(st);
    $('active').innerHTML = F.contextText(st, rows.length);
    if (!rows.length) {
      $('content').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state';
      s.innerHTML = '<h2>No flights match these filters</h2><p>Widen the travel dates or pick another route or airline.</p><button class="btn" type="button" id="er">Reset filters</button>';
      $('er').onclick = reset; return;
    }
    $('state').hidden = true; $('content').hidden = false;

    const all = F.tradeoff(rows, c), allO = F.tradeoff(rows, o);
    const wds = F.WD.map((name, w) => { const g = rows.filter(r => F.weekday(r.day) === w); return { w, name, g, ...F.tradeoff(g, c), other: F.tradeoff(g, o) }; }).filter(x => x.g.length);
    const days = []; for (let d = +st.from.slice(8); d <= +st.to.slice(8); d++) { const g = rows.filter(r => r.day === d); if (g.length) days.push({ d, w: F.weekday(d), ...F.tradeoff(g, c) }); }
    const narrow = innerWidth < 620;

    /* chart 1: weekday bars + single-date dots */
    {
      const W = 640, H = narrow ? 360 : 280, L = narrow ? 92 : 58, R = 12, T = 14, B = narrow ? 64 : 44;
      const vals = wds.map(x => x.rate).concat(days.map(x => x.rate)).filter(v => !isNaN(v));
      const y1 = Math.max(5, Math.ceil(Math.max(...vals, all.rate || 0) / 5) * 5), y0 = 0, step = y1 > 20 ? 10 : 5;
      const bw = (W - L - R) / wds.length, X = i => L + bw * i + bw / 2, Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
      const best = wds.filter(x => !isNaN(x.rate)).sort((a, b) => b.rate - a.rate)[0];
      let s = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">` + axes(W, H, L, R, T, B, y0, y1, step, Y);
      wds.forEach((x, i) => {
        if (!isNaN(x.rate)) s += `<rect x="${X(i) - bw * .32}" y="${Y(x.rate)}" width="${bw * .64}" height="${Y(0) - Y(x.rate)}" rx="6" fill="var(--cx)" opacity="${x === best ? 1 : .45}"/>`;
        s += `<text x="${X(i)}" y="${H - B + 18}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${x.name}</text><text x="${X(i)}" y="${H - B + (narrow ? 44 : 32)}" text-anchor="middle">n ${x.ns}+${x.cx}</text>`;
      });
      days.forEach(d => { const i = wds.findIndex(x => x.w === d.w); if (i < 0 || isNaN(d.rate)) return;
        s += `<circle class="dt" data-d="${d.d}" cx="${X(i)}" cy="${Y(d.rate)}" r="6" fill="#fff" stroke="var(--ink)" stroke-width="2"/>`; });
      if (!isNaN(all.rate)) s += `<line x1="${L}" x2="${W - R}" y1="${Y(all.rate)}" y2="${Y(all.rate)}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - R}" y="${Y(all.rate) - 6}" text-anchor="end" style="fill:var(--ink2);font-weight:600">all days ${usd2(all.rate)}/h</text>`;
      $('wd').innerHTML = s + '</svg>';
      $('wd').querySelectorAll('.dt').forEach(el => { const d = days.find(x => x.d === +el.dataset.d);
        tipOn(el, `<b>${F.WD[d.w]} Jan ${d.d}</b><br>${usd2(d.rate)}/h · saves ${usd2(d.save)} for +${hm(d.extra)}<br>n = ${d.ns} + ${d.cx}`); });
      $('wd').setAttribute('aria-label', `Saved per extra hour by weekday. Highest ${best ? best.name + ' ' + usd2(best.rate) : 'n/a'}, all days ${isNaN(all.rate) ? 'n/a' : usd2(all.rate)}. Table below.`);
      $('wd-sub').textContent = `${F.CHECK[c]} check · ${days.length} travel dates`;
      $('wd-links').innerHTML = '<span>See the flights:</span>' + wds.map(x => `<a href="./detail.html${F.query(st, { wd: x.w, src: 'when' })}">${x.name}</a>`).join('');
      $('wd-table').innerHTML = '<table><thead><tr><th>Weekday</th><th>Dates</th><th>Saved</th><th>Extra time</th><th>$/extra h</th></tr></thead><tbody>' +
        wds.map(x => `<tr><td>${x.name}</td><td>${days.filter(d => d.w === x.w).map(d => d.d).join(', ')}</td><td>${isNaN(x.save) ? '—' : usd2(x.save)}</td><td>${isNaN(x.extra) ? '—' : hm(x.extra)}</td><td>${isNaN(x.rate) ? 'N/A' : usd2(x.rate)}</td></tr>`).join('') + '</tbody></table>';

      /* chart 2: same weekday rate at both price checks */
      const W2 = 440, H2 = narrow ? 300 : 250, B2 = narrow ? 44 : 32, bw2 = (W2 - L - R) / wds.length, X2 = i => L + bw2 * i + bw2 / 2;
      const v2 = wds.flatMap(x => [x.rate, x.other.rate]).filter(v => !isNaN(v));
      const z1 = Math.max(5, Math.ceil(Math.max(...v2) / 5) * 5), Y2 = v => T + (1 - v / z1) * (H2 - T - B2);
      let s2 = `<svg viewBox="0 0 ${W2} ${H2}" aria-hidden="true">` + axes(W2, H2, L, R, T, B2, 0, z1, z1 > 20 ? 10 : 5, Y2);
      wds.forEach((x, i) => {
        const cx = X2(i), w = bw2 * .3;
        if (!isNaN(x.rate)) s2 += `<rect x="${cx - w - 1}" y="${Y2(x.rate)}" width="${w}" height="${Y2(0) - Y2(x.rate)}" rx="4" fill="var(--ink)"/>`;
        if (!isNaN(x.other.rate)) s2 += `<rect x="${cx + 1}" y="${Y2(x.other.rate)}" width="${w}" height="${Y2(0) - Y2(x.other.rate)}" rx="4" fill="var(--old)"/>`;
        s2 += `<text x="${cx}" y="${H2 - 10}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${x.name}</text>`;
      });
      $('chk').innerHTML = s2 + '</svg>';
      $('chk').setAttribute('aria-label', `Saved per extra hour by weekday at the ${F.CHECK[c]} and ${F.CHECK[o]} checks.`);
      $('chk-a').textContent = F.CHECK[c] + ' check'; $('chk-b').textContent = F.CHECK[o] + ' check';

      /* observation vs hypothesis vs counter-evidence */
      if (best && !isNaN(all.rate)) {
        const bd = days.filter(d => d.w === best.w && !isNaN(d.rate));
        const below = bd.filter(d => d.rate < all.rate);
        const gapNow = best.rate - all.rate, gapOther = best.other.rate - allO.rate;
        $('notes').innerHTML = `
          <div class="nt obs"><h3><i></i>Observed</h3><p><b>${FULL[best.w]}</b> trips give the most for the extra time: <b>${usd2(best.rate)}/h</b> vs <b>${usd2(all.rate)}/h</b> on all days (${F.CHECK[c]} check, n = ${best.ns} + ${best.cx} flights over ${pl(bd.length, FULL[best.w])}).${best.ns + best.cx < 20 ? ' <b>Small sample</b>: treat this as noise until more dates are in range.' : ''}</p></div>
          <div class="nt hyp"><h3><i></i>Possible explanation (not proven)</h3><p>Nonstop seats on ${FULL[best.w]}s are in higher demand, so nonstops get pricier while 1-stop fares lag behind and the stop saves more. This is an <b>association</b>, not a cause.</p></div>
          <div class="nt con"><h3><i></i>Evidence against</h3><p>${bd.length < 2 ? 'Only one date in range.' : `${below.length} of ${pl(bd.length, FULL[best.w])} ${below.length === 1 ? 'is' : 'are'} <b>below</b> the all-days rate (${bd.map(d => 'Jan ' + d.d + ': ' + usd2(d.rate)).join(', ')}).`} At the ${F.CHECK[o]} check the gap is ${isNaN(gapOther) ? 'not measurable' : `<b>${gapOther >= 0 ? '+' : '−'}${usd2(Math.abs(gapOther))}/h</b> instead of <b>+${usd2(gapNow)}/h</b>`}, so the pattern is not stable.</p></div>
          <div class="nt next"><h3><i></i>Evidence needed next</h3><p>More weeks than ${pl(bd.length, FULL[best.w])}, and seat availability to test the demand idea. My real Tracked page adds a new day of fares every morning.</p></div>`;
      } else $('notes').innerHTML = '<div class="nt obs"><h3><i></i>Observed</h3><p>Not enough nonstop and 1-stop flights in this selection to compare weekdays.</p></div>';
    }

    /* confounder: departure hour vs airline */
    const hours = [...new Set(rows.map(r => r.hour))].sort((a, b) => a - b);
    $('conf').innerHTML = '<thead><tr><th>Departure time</th>' + [1, 2, 3].map(a => `<th>${F.AIRLINES[a]}</th>`).join('') + '</tr></thead><tbody>' +
      hours.map(h => '<tr><td>' + String(h).padStart(2, '0') + ':00</td>' + [1, 2, 3].map(a => { const n = rows.filter(r => r.hour === h && r.airline === a).length; return `<td>${n ? `<span class="y">${n}</span>` : '<span style="color:var(--muted)">0</span>'}</td>`; }).join('') + '</tr>').join('') + '</tbody>';
    const pure = hours.every(h => new Set(rows.filter(r => r.hour === h).map(r => r.airline)).size === 1);
    $('conf-note').textContent = pure
      ? 'Each departure time is flown by exactly one airline, so a "morning vs evening" pattern would be identical to the airline pattern in view 2A. With this data the two cannot be separated, so I do not claim a time-of-day effect.'
      : 'Departure times are shared by several airlines here, so time of day could be compared within one airline.';
  }

  function reset() { F.applyToForm(F.DEF); render(); }
  F.applyToForm(F.readParams());
  $('filters').addEventListener('change', render);
  $('reset').addEventListener('click', reset);
  addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
  try { ALL = F.parse(window.FLIGHT_DATA); if (ALL.length !== 504) throw 0; render(); }
  catch (e) { $('content').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state err'; s.innerHTML = '<h2>We couldn’t load the fare data</h2><p>Nothing is shown rather than wrong numbers.</p>'; }
})();

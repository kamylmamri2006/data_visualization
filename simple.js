'use strict';
/* Plain-language + polish layer for the Tracked and Search pages.
   It only moves existing blocks, rewords headings, adds help text and read-only summaries.
   It never removes an element, never changes an id and never calls an API. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const page = location.pathname.split('/').pop() || 'index.html';

  /* "Course" means nothing to a traveller: the tab opens the price analysis */
  document.querySelectorAll('.nav a[href="./"]').forEach(a => {
    a.childNodes.forEach(n => { if (n.nodeType === 3 && /Course/.test(n.textContent)) n.textContent = 'Analysis'; });
    a.title = 'How fares, stops and travel time trade off';
  });

  /* ---------------- Search page ---------------- */
  if (page === 'live.html') {
    const hero = document.querySelector('.hero');
    if (hero && !$('tipline')) hero.insertAdjacentHTML('afterend', '<p class="tipline" id="tipline"><b>How it works:</b> type where you leave from and where you go (airport codes like JFK or MIA), pick a date and press Check. The slider says what an hour of your time is worth: the higher it is, the more a faster flight is worth paying for.</p>');
    const form = $('form'), to = $('to');
    if (form && to && !$('quick')) {
      const PICKS = [['Miami', 'MIA'], ['Los Angeles', 'LAX'], ['Chicago', 'ORD'], ['San Francisco', 'SFO'], ['Atlanta', 'ATL'], ['Boston', 'BOS'], ['Denver', 'DEN'], ['Seattle', 'SEA']];
      form.insertAdjacentHTML('afterend', '<div class="quick" id="quick" role="group" aria-label="Quick destinations"><span>Quick pick:</span>' +
        PICKS.map(([n, c]) => `<button type="button" data-c="${c}" aria-pressed="false">${n}</button>`).join('') + '</div>');
      const q = $('quick');
      const sync = () => q.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(to.value.trim().toUpperCase() === b.dataset.c)));
      q.addEventListener('click', e => {
        const b = e.target.closest('button[data-c]'); if (!b) return;
        to.value = b.dataset.c; to.dispatchEvent(new Event('input', { bubbles: true })); to.dispatchEvent(new Event('change', { bubbles: true }));
        sync(); const go = $('go'); if (go) go.focus();   /* fills the box only: pressing Check is still your choice */
      });
      to.addEventListener('input', sync); sync();
    }
    return;
  }
  if (page !== 'tracked.html') return;

  /* ---------------- Tracked page ---------------- */
  const setText = (sel, txt) => { const el = document.querySelector(sel); if (el && el.textContent.trim() !== txt) el.textContent = txt; };

  function howto() {
    if ($('howto')) return;
    const hero = document.querySelector('.hero'); if (!hero) return;
    hero.insertAdjacentHTML('afterend', `<section class="howto" id="howto" aria-label="How to read this page">
      <h2>How to read this page</h2>
      <ul>
        <li><b>1. Pick a trip</b>Each card below is a trip I'm watching. Click one to see its price chart and today's flights.</li>
        <li><b>2. Read the big price</b>It is the best option for me today, counting both the fare and my time. Move <i>My time is worth</i> above: a higher value favours faster, nonstop flights.</li>
        <li><b>3. Check the badges</b><span class="tag ok">Budget · within</span> fits my budget, <span class="tag over">over by $</span> it does not. <span class="tag lvl">HIGH</span> <span class="tag lvl">TYPICAL</span> shows if today's fare is above or normal for this trip.</li>
      </ul>
      <p class="alerts" id="howto-alerts" hidden></p></section>`);
  }

  /* read-only summary built from the trip cards already on the page */
  function summary() {
    const passes = $('passes'); if (!passes) return;
    const cards = [...passes.querySelectorAll('.tp')]; if (!cards.length) return;
    const rows = cards.map(c => {
      const pr = c.querySelector('.price'), bud = c.querySelector('.bud');
      return { i: c.dataset.i, city: ((c.querySelector('.city') || {}).textContent || '').split('·')[0].trim(),
        price: pr && pr.firstChild ? parseFloat(String(pr.firstChild.textContent).replace(/[^0-9.]/g, '')) : NaN,
        ok: !!bud && bud.classList.contains('ok'), over: !!bud && bud.classList.contains('over'), bud: bud ? bud.textContent.trim() : '' };
    }).filter(r => isFinite(r.price));
    if (!rows.length) return;
    const within = rows.filter(r => r.ok), pool = (within.length ? within : rows).slice().sort((a, b) => a.price - b.price), best = pool[0];

    let pick = $('pick');
    if (!pick) { pick = document.createElement('section'); pick.id = 'pick'; pick.setAttribute('aria-label', "Today's pick"); passes.before(pick);
      pick.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; const card = document.querySelector('#passes .tp[data-i="' + b.dataset.i + '"]'); if (card) card.click(); }); }
    const html = '<div><p class="k">Today’s pick</p><p class="big">' + (within.length
        ? '<b>' + esc(best.city) + '</b> is the best deal: <b>$' + esc(best.price) + '</b>'
        : 'No trip is within budget today') + '</p><p class="why">' +
        (within.length ? esc(best.bud) + ' · ' + within.length + ' of ' + rows.length + ' trips fit the budget'
                       : 'Closest: ' + esc(best.city) + ' at $' + esc(best.price) + (best.bud ? ' (' + esc(best.bud) + ')' : '')) +
        '</p></div><button type="button" data-i="' + esc(best.i) + '">See ' + esc(best.city) + ' details</button>';
    if (pick.dataset.h !== html) { pick.innerHTML = html; pick.dataset.h = html; }
    const cls = 'pick' + (within.length ? '' : ' warn'); if (pick.className !== cls) pick.className = cls;

    let f = $('trip-filter');
    if (!f) { f = document.createElement('div'); f.id = 'trip-filter'; f.className = 'chips'; f.setAttribute('role', 'group'); f.setAttribute('aria-label', 'Show trips'); passes.before(f);
      f.addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (!b) return; passes.dataset.filter = b.dataset.f; summary(); }); }
    const cur = passes.dataset.filter || 'all', over = rows.filter(r => r.over).length;
    const fh = [['all', 'All', rows.length], ['ok', 'Within budget', within.length], ['over', 'Over budget', over]]
      .map(([k, n, c]) => '<button type="button" data-f="' + k + '" aria-pressed="' + (cur === k) + '">' + n + '<span>' + c + '</span></button>').join('');
    if (f.dataset.h !== fh) { f.innerHTML = fh; f.dataset.h = fh; }
  }

  function arrange() {
    const content = $('content'), detail = $('detail');
    if (!content || !detail) return;
    howto();
    summary();

    /* friendlier headings (text only) */
    setText('#ask h2', 'Ask a question about these prices');
    setText('#aisug h2 span', 'Smart alerts');
    setText('#n8nbox h2', 'Connection test (n8n)');

    /* order: cards, trip detail, ask, smart alerts, extra tools */
    const ask = $('ask'), sug = $('aisug');
    let tail = detail;
    if (ask) { if (ask.previousElementSibling !== tail) tail.after(ask); tail = ask; }
    if (sug) { if (sug.previousElementSibling !== tail) tail.after(sug); tail = sug; }

    /* the course demo tools live in one collapsed block (still in the page, still working) */
    let ex = $('extras');
    if (!ex) {
      ex = document.createElement('details'); ex.className = 'extras'; ex.id = 'extras';
      ex.innerHTML = '<summary>More tools <small>connection test, guide check, saved results (course demos)</small></summary><div class="extras-body" id="extras-body"><p class="extras-note">These panels show how the app talks to n8n, Supabase and the AI. You do not need them to follow the fares.</p></div>';
    }
    if (ex.previousElementSibling !== tail) tail.after(ex);
    const body = $('extras-body');
    ['n8nbox', 'gbox', 'svbox'].forEach(id => { const el = $(id); if (el && el.parentElement !== body) body.appendChild(el); });

    /* a pending smart alert gets a visible shortcut near the top */
    const pending = document.querySelectorAll('#aisug .p .row').length;
    const al = $('howto-alerts');
    if (al) {
      const html = pending ? '<a href="#aisug">' + pending + (pending === 1 ? ' smart alert is' : ' smart alerts are') + ' waiting for your OK ↓</a>' : '';
      if (al.innerHTML !== html) al.innerHTML = html;   /* only touch the page when something changed */
      al.hidden = !pending;
    }
  }

  let t = null;
  const run = () => { clearTimeout(t); t = setTimeout(() => { try { arrange(); } catch (e) { console.warn('[simple] layout skipped', e); } }, 120); };
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
  run();
})();

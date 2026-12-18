'use strict';
/* "Explain with AI" next to the Lowest-today number: the server computes the figures and asks the AI. */
(() => {
  const $ = id => document.getElementById(id);
  const FEED = 'https://csrskpnjarpvpkgdpcww.supabase.co/functions/v1/tracker-read';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzcnNrcG5qYXJwdnBrZ2RwY3d3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MzcxNDksImV4cCI6MjEwOTMxMzE0OX0.rciEYeGbu0qE-TfkprjTu2ZWboRH4PlT7A_wqA5Grys';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  let TRIPS = null, busy = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .ai-btn{margin-top:8px;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:99px;padding:5px 11px;font:700 12px var(--display);cursor:pointer}
    .ai-btn:hover{border-color:var(--cx);color:var(--cx)}.ai-btn:disabled{opacity:.6;cursor:wait}
    .aicard{margin:0 0 12px;background:linear-gradient(135deg,#fff7f3,#f3f6ff);border:1px solid var(--line);border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.5}
    .aicard h3{font:700 12px var(--display);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:6px;display:flex;justify-content:space-between;gap:8px}
    .aicard .fig{margin-top:8px;font-size:12px;color:var(--muted)}.aicard .bad{color:var(--bad);font-weight:600}
  </style>`);

  async function tripId() {
    if (!TRIPS) TRIPS = (await (await fetch(FEED, { headers: { Authorization: 'Bearer ' + ANON, apikey: ANON }, cache: 'no-store' })).json()).trips;
    const sel = document.querySelector('.tp[aria-pressed="true"]');
    return TRIPS[sel ? +sel.dataset.i : 0].id;
  }
  async function explain(btn) {
    if (busy) return; busy = true; btn.disabled = true;
    let card = $('ai-card');
    if (!card) { $('d-stats').insertAdjacentHTML('afterend', '<div class="aicard" id="ai-card" aria-live="polite"></div>'); card = $('ai-card'); }
    card.innerHTML = '<h3><span>AI explanation</span></h3><p>Thinking…</p>';
    try {
      const r = await fetch('./api/explain', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'explain' }, body: JSON.stringify({ tripId: await tripId() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not get an explanation.');
      const f = j.figures;
      card.innerHTML = `<h3><span>AI explanation · ${esc(f ? f.trip : '')}</span><span>${esc(j.model || '')}</span></h3><p>${esc(j.answer).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')}</p>` +
        (f ? `<p class="fig">Figures sent: now ${usd(f.now_usd)} · 7 days ago ${usd(f.seven_days_ago_usd)} · change ${f.change_usd >= 0 ? '+' : '−'}${usd(Math.abs(f.change_usd))} (${f.change_percent}%). AI text is a hypothesis, not a fact.</p>` : '');
    } catch (e) { card.innerHTML = `<h3><span>AI explanation</span></h3><p class="bad">${esc(e.message)}</p>`; }
    finally { busy = false; btn.disabled = false; }
  }
  const place = () => {
    const stat = document.querySelector('#d-stats .stat');
    if (stat && !stat.querySelector('.ai-btn')) { stat.insertAdjacentHTML('beforeend', '<button type="button" class="ai-btn" id="b-explain">✦ Explain with AI</button>'); $('b-explain').onclick = e => explain(e.currentTarget); }
  };
  new MutationObserver(place).observe(document.body, { childList: true, subtree: true }); place();
})();

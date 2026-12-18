'use strict';
/* "Ask your data": a small chat under the trip detail. The server builds the KPI table and calls the AI. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
  const history = []; let busy = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .askbox{margin-top:16px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px 18px}
    .askbox h2{font:700 18px var(--display);margin-bottom:2px}.askbox .sub2{font-size:13px;color:var(--muted);margin-bottom:10px}
    .askbox .log{display:flex;flex-direction:column;gap:8px;max-height:320px;overflow:auto;margin-bottom:10px}
    .askbox .m{max-width:88%;padding:8px 12px;border-radius:14px;font-size:14px;line-height:1.45}
    .askbox .u{align-self:flex-end;background:var(--ink);color:#fff;border-bottom-right-radius:4px}
    .askbox .a{align-self:flex-start;background:var(--soft);border-bottom-left-radius:4px}.askbox .a.bad{color:var(--bad)}
    .askbox form{display:flex;gap:8px}.askbox input{flex:1;font:14px var(--sans);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
    .askbox button{border:0;border-radius:12px;background:var(--cx);color:#fff;font:700 14px var(--display);padding:0 16px;cursor:pointer}.askbox button:disabled{opacity:.6;cursor:wait}
    .askbox .tips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.askbox .tips button{background:var(--soft);color:var(--ink);font:600 12px var(--sans);padding:5px 10px;border-radius:99px}
  </style>`);
  function mount() {
    const d = $('detail'); if (!d || $('ask')) return;
    d.insertAdjacentHTML('afterend', `<section class="askbox" id="ask" aria-label="Ask your data"><h2>✦ Ask your data</h2>
      <p class="sub2">Ask about my tracked trips: lowest fare, change vs 7 days ago, range, budget. It only knows these numbers.</p>
      <div class="tips"><button type="button" data-q="Which trip has the lowest fare today?">Lowest fare today?</button><button type="button" data-q="How did Miami's lowest fare change vs 7 days ago?">Miami vs 7 days ago</button></div>
      <div class="log" id="ask-log" aria-live="polite"></div>
      <form id="ask-f"><input id="ask-q" maxlength="300" placeholder="Ask a question…" aria-label="Your question" autocomplete="off"><button type="submit" id="ask-go">Ask</button></form></section>`);
    $('ask-f').addEventListener('submit', e => { e.preventDefault(); send($('ask-q').value); });
    $('ask').querySelectorAll('.tips button').forEach(b => b.addEventListener('click', () => send(b.dataset.q)));
  }
  function add(cls, html) { const l = $('ask-log'); l.insertAdjacentHTML('beforeend', `<div class="m ${cls}">${html}</div>`); l.scrollTop = l.scrollHeight; return l.lastElementChild; }
  async function send(q) {
    q = (q || '').trim(); if (!q || busy) return; busy = true; $('ask-go').disabled = true; $('ask-q').value = '';
    add('u', esc(q)); history.push({ role: 'user', text: q });
    const el = add('a', 'Thinking…');
    try {
      const r = await fetch('./api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'ask' }, body: JSON.stringify({ messages: history.slice(-3) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not answer.');
      el.innerHTML = fmt(j.answer); history.push({ role: 'assistant', text: j.answer });
    } catch (e) { el.classList.add('bad'); el.textContent = e.message; history.pop(); }
    finally { busy = false; $('ask-go').disabled = false; $('ask-q').focus(); }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
})();

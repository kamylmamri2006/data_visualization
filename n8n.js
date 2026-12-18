'use strict';
/* "n8n agent" card with a Test connection button: the page calls my server route, which calls n8n. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let busy = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .n8nbox{margin:0 0 16px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px 18px}
    .n8nbox h2{font:700 18px var(--display);margin-bottom:2px}.n8nbox .sub2{font-size:13px;color:var(--muted);margin-bottom:10px}
    .n8nbox form{display:flex;gap:8px;flex-wrap:wrap}.n8nbox input{flex:1;min-width:200px;font:14px var(--sans);border:1px solid var(--line);border-radius:12px;padding:9px 12px}
    .n8nbox button{border:0;border-radius:12px;background:var(--ink);color:#fff;font:700 14px var(--display);padding:0 16px;cursor:pointer;min-height:40px}.n8nbox button:disabled{opacity:.6;cursor:wait}
    .n8nbox .out{margin-top:10px;font-size:14px;line-height:1.5}.n8nbox .greet{background:var(--soft);border-radius:12px;padding:10px 12px}
    .n8nbox .meta{font-size:12px;color:var(--muted);margin-top:6px}.n8nbox .bad{color:var(--bad);font-weight:600}
  </style>`);
  function mount() {
    const anchor = $('aisug') || document.querySelector('.hero'); if (!anchor || $('n8nbox')) return;
    anchor.insertAdjacentHTML('afterend', `<section class="n8nbox" id="n8nbox" aria-label="n8n agent"><h2>⚙ n8n agent</h2>
      <p class="sub2">Sends a project name from this page to my n8n workflow, which asks the AI for a greeting and sends it back.</p>
      <form id="n8n-f"><input id="n8n-name" maxlength="60" value="Fare/time" aria-label="Project name"><button type="submit" id="n8n-go">Test connection</button></form>
      <div class="out" id="n8n-out" aria-live="polite"></div></section>`);
    $('n8n-f').addEventListener('submit', e => { e.preventDefault(); test(); });
  }
  async function test() {
    if (busy) return; busy = true; $('n8n-go').disabled = true; $('n8n-out').innerHTML = 'Contacting n8n…';
    try {
      const r = await fetch('./api/n8n', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'n8n' }, body: JSON.stringify({ projectName: $('n8n-name').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The test failed.');
      $('n8n-out').innerHTML = `<div class="greet">${esc(j.message)}</div><div class="meta">Project name sent: <b>${esc(j.projectName)}</b> · request id <b>${esc(j.requestId)}</b> · ${j.ms} ms</div>`;
    } catch (e) { $('n8n-out').innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    finally { busy = false; $('n8n-go').disabled = false; }
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
})();

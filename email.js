'use strict';
/* "Email this" action: builds an editable message from what is on screen, then sends it
   through /api/email (Resend, key on the server). Nothing is sent without pressing Send. */
(() => {
  const $ = id => document.getElementById(id);
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const page = $('insights') ? 'insights' : $('tbl') ? 'explorer' : null;
  if (!page) return;

  document.head.insertAdjacentHTML('beforeend', `<style>
    .mailbtn{position:absolute;top:22px;right:22px;z-index:2;display:inline-flex;align-items:center;gap:8px;border:0;border-radius:12px;background:var(--cx);color:#fff;font:700 14px var(--display);padding:10px 16px;cursor:pointer}
    .mailbtn:hover{background:#ff7d55}.mailbtn svg{width:18px;height:18px}
    dialog.mail{margin:auto;max-height:92vh;overflow:auto;border:0;border-radius:20px;padding:0;width:min(640px,94vw);box-shadow:0 30px 80px rgba(15,23,41,.35);color:var(--ink)}
    dialog.mail::backdrop{background:rgba(15,23,41,.55)}
    .mail form{padding:22px;display:flex;flex-direction:column;gap:12px}
    .mail h2{font:700 22px var(--display);display:flex;align-items:center;gap:10px}
    .mail .meta{display:grid;grid-template-columns:70px 1fr;gap:6px 10px;font-size:13px;background:var(--soft);border-radius:12px;padding:10px 12px}
    .mail .meta span{color:var(--muted);font-weight:600}
    .mail label{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);display:flex;flex-direction:column;gap:4px}
    .mail input,.mail textarea{font:14px/1.45 var(--sans);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 11px;background:#fff;text-transform:none;letter-spacing:0;font-weight:400}
    .mail textarea{min-height:240px;resize:vertical}
    .mail .row{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
    .mail .row .btn{margin:0}.mail .send{background:var(--ink);color:#fff;border-color:var(--ink)}
    .mail .status{font-size:13px;margin-right:auto}.mail .ok{color:var(--good);font-weight:600}.mail .bad{color:var(--bad);font-weight:600}
    @media (max-width:620px){.mailbtn{position:static;margin-top:14px}}
  </style>`);

  function compose() {
    const link = location.href;
    if (page === 'insights') {
      const cards = [...document.querySelectorAll('.ins')].map((c, i) => `${i + 1}. ${clean(c.querySelector('.big').textContent)} ${clean(c.querySelector('.unit').textContent).toLowerCase()}\n   ${clean(c.querySelector('.txt').textContent)}\n   ${clean(c.querySelector('.chk').textContent)}`);
      const first = [...document.querySelectorAll('#first div')].slice(0, 5).map(d => `- ${clean(d.querySelector('dt').textContent)}: ${clean(d.querySelector('dd').textContent)}`);
      const best = clean((document.querySelectorAll('.ins .txt')[1] || {}).textContent || '').match(/\$[\d.]+\/h on [^v]+/);
      return { subject: `Flight trade-off: is the stop worth it? 3 findings${best ? ' (best: ' + best[0].trim() + ')' : ''}`,
        text: `Hi,\n\nHere are the 3 findings from the fare-vs-time app.\nContext: ${clean($('main').querySelector('.active').textContent)}\n\n${cards.join('\n\n')}\n\nFirst step\n${first.join('\n')}\n\nOpen the evidence: ${link}\n`,
        source: 'Insights page' };
    }
    const ctx = clean($('ctx').textContent).replace(/×/g, '').replace(/^Selection\s*/, '');
    const rc = [...document.querySelectorAll('#recon .rc')].map(d => `- ${clean(d.querySelector('span').textContent)}: ${clean(d.querySelector('b').textContent)} (${clean(d.querySelector('small').textContent)})`);
    const n = clean((document.querySelector('#recon .rc b') || {}).textContent), rate = clean((document.querySelector('#recon .rc.hl b') || {}).textContent);
    const pid = document.querySelector('#panel .pid');
    const flight = pid ? `\nSelected flight ${clean(pid.textContent)}: ${clean(document.querySelector('#panel header p').textContent)} · ${[...document.querySelectorAll('#panel .facts div')].slice(0, 4).map(d => clean(d.querySelector('dt').textContent) + ' ' + clean(d.querySelector('dd').textContent)).join(' · ')}${document.querySelector('#panel .alt b') ? '\n' + clean(document.querySelector('#panel .alt b').textContent) : ''}\n` : '';
    return { subject: `${n} flights · ${ctx.startsWith('No selection') ? 'all flights' : ctx.replace(/^From \w+:\s*/, '')} · stop saves ${rate}`,
      text: `Hi,\n\nThis is what the flight explorer shows for my selection (synthetic course data).\n${clean($('active').textContent)}\nSelection: ${ctx}\n\n${rc.join('\n')}\n${flight}\nWhat I see (observed): with these filters, taking the stop saves ${rate} of travel time.\nPossible reason (not proven): pricing differs by airline and departure time, and this data can't separate the two.\n\nOpen the same view: ${link}\n`,
      source: 'Flight explorer' };
  }

  document.body.insertAdjacentHTML('beforeend', `<dialog class="mail" id="mail" aria-labelledby="mail-h"><form method="dialog" id="mail-f">
    <h2 id="mail-h"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>Email this view</h2>
    <div class="meta"><span>To</span><b id="mail-to">checking…</b><span>From</span><b id="mail-from">—</b><span>Via</span><b>Resend · key kept on the server</b></div>
    <label>Subject<input id="mail-s" maxlength="150" required></label>
    <label>Message (edit anything before sending)<textarea id="mail-t" maxlength="5000" required></textarea></label>
    <div class="row"><span class="status" id="mail-st" aria-live="polite"></span><button type="button" class="btn" id="mail-x">Cancel</button><button type="button" class="btn send" id="mail-go">Send email</button></div>
  </form></dialog>`);

  const dlg = $('mail'); let status = null, sent = false, src = '', marker = '';
  const newMarker = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  async function check() {
    try { status = await (await fetch('./api/email', { cache: 'no-store' })).json(); } catch (e) { status = null; }
    $('mail-to').textContent = status && status.recipient ? status.recipient + ' (permitted test recipient)' : 'not configured';
    $('mail-from').textContent = status ? status.sender : '—';
    $('mail-go').disabled = !(status && status.configured) || sent;
    if (status && !status.configured) $('mail-st').innerHTML = `<span class="bad">Email isn't set up yet (missing ${status.missing.join(', ')}).</span>`;
  }
  function open() {
    const m = compose(); src = m.source; sent = false; marker = newMarker(); $('mail-go').textContent = 'Send email';
    $('mail-s').value = m.subject; $('mail-t').value = m.text; $('mail-st').textContent = '';
    dlg.showModal(); check(); $('mail-s').focus();
  }
  $('mail-x').onclick = () => { dlg.close(); console.info('[email] cancelled, nothing sent'); };
  $('mail-go').onclick = async () => {
    if (sent) return;
    $('mail-go').disabled = true; $('mail-st').textContent = 'Sending…';
    try {
      const r = await fetch('./api/email', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fare-Time': 'compose', 'X-Request-Marker': marker },
        body: JSON.stringify({ subject: $('mail-s').value, text: $('mail-t').value, source: `${src} · ${location.pathname}${location.search}` }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error + (j.detail ? ' (' + j.detail + ')' : ''));
      sent = true;
      $('mail-st').innerHTML = `<span class="ok">Sent ✓ to ${j.to}<br>Message ID ${j.id}<br>Request marker ${j.marker}</span>`;
      console.info('[email] sent', j);
      $('mail-go').textContent = 'Sent';
    } catch (e) { $('mail-st').innerHTML = `<span class="bad">${e.message || 'Not sent.'}</span>`; $('mail-go').disabled = false; }
  };

  const hero = document.querySelector('.hero');
  hero.insertAdjacentHTML('beforeend', '<button type="button" class="mailbtn" id="mail-open"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>Email this</button>');
  $('mail-open').onclick = open;
})();

/* =========================================================================
   Vidyora shell — sidebar, top bar, command palette, notifications, boot.
   Loaded last, after every module has registered itself.
   ========================================================================= */
(function () {
  'use strict';
  const V = window.V;

  const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg-v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a45"/><stop offset="1" stop-color="#e2361a"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg-v)"/><path d="M9 10.5l7 12.5 7-12.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23.2" cy="8.6" r="2.3" fill="#fff"/></svg>`;

  V.setTheme = (t) => { V.state.ui.theme = t; document.documentElement.dataset.theme = t; V.save(); V.emit('theme', t); drawTop(); if (V.router.current) V.refresh(); };
  V.setLang = (l) => { V.state.ui.lang = l; V.save(); drawTop(); };
  V.setRole = (id) => { V.state.ui.role = id; V.save(); drawNav(); drawTop(); const def = V.router.current; if (def && !V.canSee(def)) V.go('dashboard'); else V.refresh(); V.toast(`Viewing as **${V.role().label}** — ${V.role().name}`, { tone: 'info' }); };
  V.openStaff = V.openStaff || ((id) => { const s = V.db.get('staff', id); V.toast(s ? `${s.name} — ${s.role}` : 'Staff record'); });
  V.openStudent = V.openStudent || (() => V.go('students'));

  /* ------------------------------------------------------------ sidebar */
  function navItems() {
    const mods = Object.values(V.modules).filter((m) => !m.hidden && V.canSee(m));
    return V.groups.map((g) => ({ g, items: V.sortBy(mods.filter((m) => m.group === g.id), (m) => m.order) })).filter((x) => x.items.length);
  }
  function drawNav() {
    const side = document.querySelector('.side');
    const cur = V.router.current ? V.router.current.id : 'dashboard';
    const closed = V.state.ui.closed || {};
    side.innerHTML = `
      <a class="brand" href="#/dashboard">${LOGO}<div><b>Vidyora</b><small>AI school operating system</small></div></a>
      <button type="button" class="side-search" data-act="palette">${V.icon('search', 16)}<span>Search or jump to…</span><kbd>Ctrl K</kbd></button>
      <nav class="nav">${navItems().map(({ g, items }) => `
        <div class="nav-g ${closed[g.id] ? 'closed' : ''}" data-g="${g.id}">
          <button type="button" class="nav-gh" data-act="grp" data-g="${g.id}">${V.esc(g.label)}${V.icon('chevron-down', 14)}</button>
          <div class="nav-items">${items.map((m) => { let b = null; try { b = m.badge ? m.badge() : null; } catch (e) { b = null; } return `<a class="nav-i ${m.id === cur ? 'on' : ''}" href="#/${m.id}" data-tip-side="${V.esc(m.title)}">${V.icon(m.icon || 'dot', 18)}<span>${V.esc(m.title)}</span>${b ? `<span class="nb ${typeof b === 'object' && b.dim ? 'dim' : ''}">${V.esc(typeof b === 'object' ? b.n : b)}</span>` : ''}</a>`; }).join('')}</div>
        </div>`).join('')}</nav>
      <div class="side-foot"><button type="button" class="side-ai" data-act="voice"><span class="orb md"></span><span class="t"><b>Talk to Vidyora</b><span>Press V · English or हिन्दी</span></span></button></div>`;
  }

  /* -------------------------------------------------------------- top bar */
  function drawTop() {
    const top = document.querySelector('.top');
    const s = V.school();
    const unread = V.db.scope('notifications', (n) => !n.read).length;
    const r = V.role();
    top.innerHTML = `
      <button type="button" class="ib nav-btn" data-act="nav" aria-label="Open menu">${V.icon('menu', 19)}</button>
      <button type="button" class="school-sw" data-act="school">
        <span class="sch-dot" style="background:${s ? s.color : 'var(--ink)'}">${s ? s.code : V.icon('layers', 16)}</span>
        <span class="t"><b>${s ? V.esc(s.name) : 'Aranya Education Society'}</b><small>${s ? `${V.esc(s.campus)}, ${V.esc(s.city)} · ${s.type}` : `Group view · ${V.schools().length} schools · ${V.fmt.num(V.db.where('students', (x) => x.status === 'Active').length)} students`}</small></span>
        ${V.icon('chevron-down', 16)}
      </button>
      <button type="button" class="top-search" data-act="palette">${V.icon('search', 17)}<span>Search students, staff, buses… or ask AI</span><kbd>/</kbd></button>
      <div class="top-r">
        <div class="lang-t" role="group" aria-label="Language"><button type="button" data-act="lang" data-v="en" class="${V.state.ui.lang === 'en' ? 'on' : ''}">EN</button><button type="button" data-act="lang" data-v="hi" class="${V.state.ui.lang === 'hi' ? 'on' : ''}">हिं</button></div>
        <button type="button" class="mic-btn" data-act="voice" data-tip="Voice command (V)">${V.icon('mic', 17)}<span>Speak</span></button>
        <button type="button" class="ask-btn" data-act="copilot">${V.icon('sparkles', 17)}<span>Ask AI</span></button>
        <button type="button" class="ib" data-act="notif" aria-label="Notifications">${V.icon('bell', 19)}${unread ? '<span class="dot"></span>' : ''}</button>
        <button type="button" class="ib" data-act="theme" aria-label="Toggle theme" data-tip="${V.state.ui.theme === 'dark' ? 'Light mode' : 'Dark mode'}">${V.icon(V.state.ui.theme === 'dark' ? 'sun' : 'moon', 19)}</button>
        <button type="button" class="me" data-act="me">${V.ui.avatar(r.name, { size: 34 })}<span class="t"><b>${V.esc(r.name)}</b><small>${V.esc(r.label)}</small></span></button>
      </div>`;
  }

  function schoolMenu(anchor) {
    const items = [{ header: 'Switch campus' }, { label: 'All schools — group view', sub: `${V.schools().length} campuses · consolidated`, icon: 'layers', on: V.isGroup(), run: () => V.setSchool('all') }, { sep: true }];
    V.schools().forEach((s) => items.push({ label: `${s.name}`, sub: `${s.campus}, ${s.city} · ${s.type}`, html: `<span class="sch-dot" style="width:26px;height:26px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;background:${s.color};flex:none">${s.code}</span>`, on: V.state.ui.school === s.id, run: () => V.setSchool(s.id) }));
    V.ui.menu(anchor, items);
  }
  function meMenu(anchor) {
    const items = [{ header: 'View the system as' }];
    V.roles.forEach((r) => items.push({ label: r.label, sub: r.name, icon: 'user', on: V.state.ui.role === r.id, run: () => V.setRole(r.id) }));
    items.push({ sep: true }, { label: 'Settings & audit log', icon: 'sliders', run: () => V.go('settings') }, { label: 'Reset demo data', icon: 'refresh', tone: 'danger', run: async () => { if (await V.ui.confirm({ title: 'Reset all demo data?', text: 'Every change you made in this prototype will be discarded and fresh dummy data generated.', yes: 'Reset', tone: 'danger' })) V.reset(); } });
    V.ui.menu(anchor, items, { alignRight: true });
  }
  function notifPanel() {
    const list = V.db.scope('notifications').slice(0, 30);
    const d = V.ui.drawer({
      title: 'Notifications', sub: `${list.filter((n) => !n.read).length} unread · live feed from all modules`,
      body: list.length ? `<div class="list" style="margin:0 -24px">${list.map((n) => `<div class="li clk" data-act="n-open" data-id="${n.id}" style="${n.read ? '' : 'background:var(--panel-2)'}"><span class="ico ${n.tone || ''}">${V.icon(n.icon || 'bell', 17)}</span><div class="t"><b>${V.esc(n.title)}</b><small>${V.esc(n.text || '')}</small><small style="margin-top:3px">${V.fmt.rel(n.at)}${n.schoolId ? ' · ' + V.esc(V.schoolOf(n.schoolId).short) : ''}</small></div>${n.read ? '' : '<span class="live-dot" style="background:var(--brand)"></span>'}</div>`).join('')}</div>` : V.ui.empty('All caught up'),
      actions: [{ label: 'Mark all read', kind: 'soft', icon: 'check', onClick: () => { V.db.scope('notifications').forEach((n) => (n.read = true)); V.save(); drawTop(); } }],
      onOpen: (api) => V.bind(api.el, { 'n-open': (el) => { const n = V.db.get('notifications', el.dataset.id); if (!n) return; n.read = true; V.save(); drawTop(); api.close(); if (n.href) V.go(n.href); } }),
    });
    return d;
  }

  /* ------------------------------------------------------ command palette */
  function palette(initial = '') {
    const wrap = document.createElement('div');
    wrap.className = 'ov';
    wrap.innerHTML = `<div class="ov-bg"></div><div class="pal"><div class="pal-in">${V.icon('search', 20)}<input placeholder="Search students, staff, modules, actions — or ask a question" value="${V.esc(initial)}"><kbd style="background:var(--panel-2);color:var(--ink-3)">Esc</kbd></div><div class="pal-r"></div></div>`;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('input'), res = wrap.querySelector('.pal-r');
    let items = [], sel = 0;
    const close = () => { wrap.remove(); document.removeEventListener('keydown', key, true); };
    const build = () => {
      const q = inp.value.trim().toLowerCase();
      const groups = [];
      const mods = Object.values(V.modules).filter((m) => !m.hidden && V.canSee(m));
      const modHits = (q ? mods.filter((m) => [m.title, ...m.aliases].some((w) => w.toLowerCase().includes(q))) : V.sortBy(mods, (m) => V.groups.findIndex((g) => g.id === m.group) * 100 + m.order).slice(0, 7))
        .map((m) => ({ title: m.title, sub: V.groups.find((g) => g.id === m.group).label, icon: m.icon, run: () => V.go(m.id) }));
      if (q) groups.push({ h: `Ask ${V.aiName()} AI`, items: [{ title: `“${inp.value.trim()}”`, sub: 'Answer from live data, or act on it', icon: 'sparkles', ai: true, run: () => V.ai.open(inp.value.trim()) }] });
      if (modHits.length) groups.push({ h: 'Modules', items: modHits });
      const quick = [];
      mods.forEach((m) => (m.quick || []).forEach((a) => { if (!q || a.label.toLowerCase().includes(q)) quick.push({ title: a.label, sub: m.title, icon: a.icon || 'plus', run: () => { V.go(m.id); setTimeout(a.run, 80); } }); }));
      if (quick.length) groups.push({ h: 'Quick actions', items: quick.slice(0, q ? 6 : 5) });
      if (q.length >= 2) {
        const st = V.db.scope('students', (s) => s.status === 'Active' && (s.name.toLowerCase().includes(q) || s.admNo.toLowerCase().includes(q) || s.father.toLowerCase().includes(q))).slice(0, 6);
        if (st.length) groups.push({ h: 'Students', items: st.map((s) => ({ title: s.name, sub: `${V.fmt.cls(s.grade, s.section)} · ${s.admNo} · ${V.schoolOf(s.schoolId).short}`, avatar: s.name, run: () => V.openStudent(s.id) })) });
        const sf = V.db.scope('staff', (s) => s.name.toLowerCase().includes(q) || s.empId.toLowerCase().includes(q)).slice(0, 5);
        if (sf.length) groups.push({ h: 'Staff', items: sf.map((s) => ({ title: s.name, sub: `${s.role}${s.subject ? ' · ' + s.subject : ''} · ${V.schoolOf(s.schoolId).short}`, avatar: s.name, run: () => V.openStaff(s.id) })) });
        mods.forEach((m) => { if (!m.search) return; let r = []; try { r = m.search(q) || []; } catch (e) { r = []; } if (r.length) groups.push({ h: m.title, items: r.slice(0, 4) }); });
      }
      items = groups.flatMap((g) => g.items); sel = 0;
      let i = 0;
      res.innerHTML = groups.length ? groups.map((g) => `<div class="pal-h">${V.esc(g.h)}</div>${g.items.map((it) => `<button type="button" class="pal-i ${i === 0 ? 'act' : ''}" data-i="${i++}">${it.avatar ? V.ui.avatar(it.avatar, { size: 32 }) : `<span class="ico" ${it.ai ? 'style="background:var(--ai-soft);color:var(--ai)"' : ''}>${V.icon(it.icon || 'dot', 16)}</span>`}<span style="min-width:0;flex:1"><b class="ellip">${V.esc(it.title)}</b><small class="ellip">${V.esc(it.sub || '')}</small></span><span class="go">↵</span></button>`).join('')}`).join('') : V.ui.empty('No matches — press Enter to ask AI', 'search');
    };
    const pick = (i) => { const it = items[i]; close(); if (it) it.run(); else if (inp.value.trim()) V.ai.open(inp.value.trim()); };
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length); V.$$('.pal-i', res).forEach((b) => b.classList.toggle('act', +b.dataset.i === sel)); const a = res.querySelector('.pal-i.act'); a && a.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
    };
    document.addEventListener('keydown', key, true);
    inp.addEventListener('input', build);
    res.addEventListener('click', (e) => { const b = e.target.closest('.pal-i'); if (b) pick(+b.dataset.i); });
    wrap.querySelector('.ov-bg').addEventListener('click', close);
    build(); setTimeout(() => inp.focus(), 20);
  }
  V.palette = palette;

  /* ------------------------------------------------------------ live sim */
  const live = (V.live = V.live || []);
  live.push(() => {
    const st = V.sortBy(V.db.where('students', (s) => s.fee.due > 0 && s.status === 'Active'), () => Math.random())[0];
    if (!st) return null;
    const amt = Math.min(st.fee.due, Math.round(st.fee.annual / 4));
    st.fee.paid += amt; st.fee.due -= amt; if (!st.fee.due) st.fee.overdueDays = 0; st.fee.lastPaid = V.iso(V.today);
    const sc = V.schoolOf(st.schoolId);
    V.db.add('payments', { schoolId: st.schoolId, studentId: st.id, name: st.name, cls: V.fmt.cls(st.grade, st.section), amount: amt, mode: 'UPI', at: V.nowAt().getTime(), head: 'Q3 instalment (Oct–Dec)', receipt: `${sc.code}/R/${String(V.today.getFullYear()).slice(2)}/${Math.floor(10000 + Math.random() * 89999)}`, channel: 'Online' });
    return { title: `${V.fmt.inr(amt)} received from ${st.father}`, text: `${st.name} (${V.fmt.cls(st.grade, st.section)}) · UPI · auto-reconciled, receipt e-mailed`, tone: 'good', icon: 'rupee', schoolId: st.schoolId, href: 'fees' };
  });
  live.push(() => {
    const r = V.sortBy(V.db.all('routes'), () => Math.random())[0];
    if (!r) return null;
    if (r.status === 'Delayed') { r.status = 'On time'; r.delayMin = 0; V.save(); return { title: `Route ${r.no} back on schedule`, text: `${r.reg} · ${V.schoolOf(r.schoolId).short} · parents updated`, tone: 'good', icon: 'bus', schoolId: r.schoolId, href: 'transport' }; }
    if (Math.random() < 0.5) { r.status = 'Delayed'; r.delayMin = 6 + Math.floor(Math.random() * 12); V.save(); return { title: `Route ${r.no} running ${r.delayMin} min late`, text: `Congestion detected near ${r.stops[Math.floor(r.stops.length / 2)].name}. Parents on the next stops notified automatically.`, tone: 'warn', icon: 'bus', schoolId: r.schoolId, href: 'transport' }; }
    return null;
  });
  function tick() {
    const fn = live[Math.floor(Math.random() * live.length)];
    let n = null; try { n = fn && fn(); } catch (e) { console.error(e); }
    if (n) { const rec = V.notify(n); drawTop(); if (V.inScope(rec) && Math.random() < 0.45) V.toast(`**${n.title}**`, { tone: n.tone === 'bad' ? 'bad' : n.tone === 'warn' ? 'warn' : 'good', action: n.href ? { label: 'View', run: () => V.go(n.href) } : null }); }
    setTimeout(tick, 32000 + Math.random() * 26000);
  }

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    const loaded = await V.load();
    if (!loaded) V.seedCore();
    Object.values(V.modules).forEach((m) => { if (m.seed) { try { m.seed(); } catch (e) { console.error('seed failed:', m.id, e); } } });
    V.save();
    document.documentElement.dataset.theme = V.state.ui.theme;

    const app = document.getElementById('app');
    app.innerHTML = `<aside class="side"></aside><div class="main"><header class="top"></header><main id="view" tabindex="-1"></main></div>`;
    const ov = document.createElement('div'); ov.id = 'overlays'; document.body.appendChild(ov);
    drawNav(); drawTop();
    V.ai.mountCopilot();

    const shellActs = {
      nav: () => document.body.classList.toggle('nav-open'),
      palette: () => palette(), voice: () => V.voice.open(), copilot: () => V.ai.toggle(), notif: () => notifPanel(),
      theme: () => V.setTheme(V.state.ui.theme === 'dark' ? 'light' : 'dark'), lang: (b) => V.setLang(b.dataset.v),
      school: (b) => schoolMenu(b), me: (b) => meMenu(b),
      grp: (b) => { const g = b.dataset.g; V.state.ui.closed = V.state.ui.closed || {}; V.state.ui.closed[g] = !V.state.ui.closed[g]; V.save(); b.closest('.nav-g').classList.toggle('closed'); },
    };
    V.bind(document.querySelector('.side'), shellActs);
    V.bind(document.querySelector('.top'), shellActs);

    window.addEventListener('hashchange', () => { document.body.classList.remove('nav-open'); V.router.render(); });
    // mobile nav drawer: tap outside the sidebar closes it
    document.addEventListener('click', (e) => { if (document.body.classList.contains('nav-open') && !e.target.closest('.side, .nav-btn')) document.body.classList.remove('nav-open'); });
    V.on('route', () => V.$$('.nav-i').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/' + V.router.current.id)));
    V.on('school', () => { drawTop(); drawNav(); });
    V.on('db', V.debounce(() => { drawNav(); }, 300));
    V.on('notify', () => drawTop());

    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); }
      else if (!typing && e.key === '/') { e.preventDefault(); palette(); }
      else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'v' && document.documentElement.dataset.voice !== 'off' && !document.querySelector('.voice,.ov')) { e.preventDefault(); V.voice.open(); }
    });

    V.router.render();
    setTimeout(tick, 18000);
    if (!loaded) setTimeout(() => V.toast('Welcome to **Vidyora** — try the **Speak** button or press **V** to talk to your school', { tone: 'ai', ms: 6500 }), 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

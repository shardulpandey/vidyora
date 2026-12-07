/* Command Center — group/school dashboard with AI brief, live KPIs and the approvals queue. */
(function () {
  'use strict';
  const V = window.V;

  /** Shared approval handler, also used by HR / hostel / fees modules. */
  V.decideApproval = (id, decision, note) => {
    const a = V.db.get('approvals', id); if (!a || a.status !== 'Pending') return null;
    V.db.update('approvals', id, { status: decision, decidedAt: V.nowAt().getTime(), decidedBy: V.role().name, note: note || '' });
    if (decision === 'Approved') {
      if (a.type === 'Leave' && a.ref) { const s = V.db.get('staff', a.ref); if (s && s.leave) { const lt = a.ltype || ((a.title || '').match(/(Casual|Earned|Medical|Sick)/) || [])[1]; const k = { Casual: 'cl', Earned: 'el', Medical: 'sl', Sick: 'sl' }[lt] || 'cl'; s.leave[k] = Math.max(0, (s.leave[k] || 0) - (a.days || 1)); V.save(); } }
      if (a.type === 'Fee concession' && a.ref) { const st = V.db.get('students', a.ref); if (st) { st.fee.annual -= a.amount; st.fee.due = Math.max(0, st.fee.due - a.amount); st.fee.concession = a.ctype || 'Hardship (25%)'; if (!st.fee.due) st.fee.overdueDays = 0; V.save(); } }
      if (a.type === 'TC request' && a.ref) { V.db.update('students', a.ref, { status: 'TC issued', tcDate: V.iso(V.today) }); }
    }
    V.log(`${decision} ${a.type.toLowerCase()}: ${a.title}`, { module: a.module, schoolId: a.schoolId });
    return a;
  };

  const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

  function render(root) {
    const role = V.role();
    const first = role.name.replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/, '').split(' ')[0];
    const pg = V.ui.page(root, {
      title: `${greet()}, <b>${V.esc(first)}</b>`,
      sub: [V.fmt.date(V.today, 'long'), `Session ${V.session}`],
      actions: [
        { label: 'Listen to brief', icon: 'volume', kind: 'soft', onClick: () => { const b = V.ai.brief(); V.voice.speak(V.state.ui.lang === 'hi' ? b.hi : b.text, V.state.ui.lang); V.toast('Reading today’s brief aloud…', { tone: 'ai' }); } },
        { label: 'Ask Vidyora', icon: 'sparkles', kind: 'primary', onClick: () => V.ai.open() },
      ],
    });

    const list = V.db.scope('students', (s) => s.status === 'Active');
    const att = V.attSummary(list);
    const staff = V.db.scope('staff');
    const staffIn = staff.filter((s) => s.today === 'P' || s.today === 'OD').length;
    const fee = V.feeSummary(list);
    const pend = V.db.scope('approvals', (a) => a.status === 'Pending');
    const risk = list.filter((s) => s.risk >= 60);
    const routes = V.db.scope('routes');
    const late = routes.filter((r) => r.status !== 'On time');
    const fm = V.kv('feeMonthly', {});
    const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const months = (fm[ids[0]] || []).map((x) => x.m);
    const monthly = months.map((_, i) => ({ c: V.sum(ids, (id) => fm[id][i].collected), e: V.sum(ids, (id) => fm[id][i].expected) }));
    const at = V.kv('attTrend', {});
    const attSeries = (at[ids[0]] || []).map((_, i) => V.avg(ids, (id) => at[id][i].v));
    const visitors = V.db.has('visitors') ? V.db.scope('visitors', (v) => v.status === 'On campus').length : null;

    pg.body.innerHTML = `
      <div class="hero">
        <section class="brief">
          <div class="row"><span class="orb md"></span><div><b style="font-size:15px;font-weight:640;color:#fff">Today’s brief</b><div style="font-size:12px;color:#8e93a0">Generated ${V.fmt.time(Date.now())} from live data · ${V.esc(V.scopeLabel())}</div></div>
            <div class="right row gap-s">${V.ui.btn('', { kind: 'soft', size: 'sm', icon: 'refresh', act: 'rebrief', tip: 'Regenerate' })}${V.ui.btn(V.state.ui.lang === 'hi' ? 'English' : 'हिन्दी', { kind: 'soft', size: 'sm', icon: 'globe', act: 'brieflang' })}</div></div>
          <div class="ai-text" id="brief-text"><div class="shimmer" style="width:92%"></div><div class="shimmer mt-s" style="width:86%"></div><div class="shimmer mt-s" style="width:70%"></div></div>
          <div class="row wrap gap-s">${V.ui.btn('Listen', { kind: 'soft', size: 'sm', icon: 'volume', act: 'speak' })}${V.ui.btn('Ask a follow-up', { kind: 'soft', size: 'sm', icon: 'message', act: 'follow' })}${V.ui.btn('Talk instead', { kind: 'brand', size: 'sm', icon: 'mic', act: 'talk' })}</div>
        </section>
        <section class="panel" style="border-radius:var(--r-xl);display:flex;flex-direction:column">
          <div class="panel-h"><div><h3 class="row gap-s"><span class="live-dot"></span> Campus right now</h3><p>${V.fmt.time(Date.now())} · refreshed every minute</p></div>${V.ui.btn('Attendance', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="attendance"' })}</div>
          <div class="panel-b" style="flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:18px">
            <div class="row" style="gap:18px">${V.chart.ring(att.rate, { size: 92, stroke: 9, label: Math.round(att.rate * 100) + '%', fs: 18 })}
              <div><div class="big-num"><b data-count="${att.p + att.l}">${V.fmt.num(att.p + att.l)}</b></div><div class="muted" style="margin-top:4px">students in school of ${V.fmt.num(att.total)} · ${att.l} late</div></div></div>
            <div class="grid g3" style="gap:10px">
              ${mini('Staff in', `${V.fmt.num(staffIn)}<small class="muted" style="font-size:13px"> / ${V.fmt.num(staff.length)}</small>`, 'users', 'hr')}
              ${mini('Buses', `${routes.length - late.length}<small class="muted" style="font-size:13px"> / ${routes.length} on time</small>`, 'bus', 'transport')}
              ${mini(visitors != null ? 'Visitors in' : 'Boarders', visitors != null ? V.fmt.num(visitors) : V.fmt.num(list.filter((s) => s.boarder).length), visitors != null ? 'door' : 'bed', visitors != null ? 'security' : 'hostel')}
            </div>
          </div>
        </section>
      </div>

      <div id="dash-ai" style="margin-bottom:16px"></div>

      ${V.ui.kpis([
        { label: 'Student attendance', value: att.rate, fmt: 'pct', sub: `${V.fmt.num(att.a)} absent`, spark: attSeries.slice(-14), href: 'attendance', icon: 'clipboard-check' },
        { label: 'Fees collected', value: fee.paid, fmt: 'inrc', sub: `${Math.round((fee.paid / (fee.annual || 1)) * 100)}% of demand`, spark: monthly.map((m) => m.c), sparkColor: 'var(--s3)', href: 'fees', icon: 'rupee' },
        { label: 'Outstanding dues', value: fee.due, fmt: 'inrc', delta: `${fee.overdue60} > 60 days`, tone: 'bad', href: 'fees/defaulters', icon: 'alert' },
        { label: 'At-risk students', value: risk.length, sub: 'AI early-warning', href: 'wellbeing', icon: 'heart' },
        { label: 'Pending approvals', value: pend.length, sub: Object.entries(V.countBy(pend, (a) => a.type)).slice(0, 2).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(' · '), icon: 'inbox' },
      ])}

      <div class="grid g-32 mt">
        ${V.ui.panel({ title: V.isGroup() ? 'Attendance by campus — last 30 school days' : 'Attendance — last 30 school days', sub: V.isGroup() ? 'Daily student attendance %, each campus' : 'Daily student attendance %', right: V.ui.btn('Details', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="attendance"' }), body: '<div class="chart" id="ch-att"></div>' })}
        ${V.ui.panel({ title: 'Needs your decision', sub: `${pend.length} pending · approve or reject inline`, right: V.ui.seg([{ id: 'all', label: 'All' }, { id: 'Leave', label: 'Leave' }, { id: 'money', label: 'Money' }], 'all', 'apv-f'), flush: true, body: '<div id="apv" style="max-height:330px;overflow-y:auto"></div>' })}
      </div>

      <div class="grid g2 mt">
        ${V.isGroup() ? V.ui.panel({ title: 'Campus scorecard', sub: 'Click a campus to drill in', flush: true, body: '<div id="score"></div>' }) : V.ui.panel({ title: 'Class-wise attendance today', sub: 'Grade averages · hover for detail', body: '<div class="chart" id="ch-cls"></div>' })}
        ${V.ui.panel({ title: 'Fee collection — session ' + V.session, sub: 'Monthly collected vs instalment due', right: V.ui.btn('Fees', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="fees"' }), body: '<div class="chart" id="ch-fee"></div>' })}
      </div>

      <div class="grid g3 mt">
        ${V.ui.panel({ title: 'Today', sub: V.fmt.date(V.today, 'day'), right: V.ui.btn('Calendar', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="calendar"' }), body: '<div id="today"></div>' })}
        ${V.ui.panel({ title: 'Early-warning watchlist', sub: 'Attendance drift · score trend · fee stress', flush: true, right: V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="wellbeing"', tip: 'Open wellbeing' }), body: '<div id="risk"></div>' })}
        ${V.ui.panel({ title: 'Activity & automations', sub: 'What people and AI did recently', flush: true, body: '<div id="feed"></div>' })}
      </div>`;

    // AI brief (typewriter)
    const b = V.ai.brief();
    const briefEl = pg.body.querySelector('#brief-text');
    setTimeout(() => V.ai.typewrite(briefEl, V.md(V.state.ui.lang === 'hi' ? b.hi : b.text)), 450);

    // Insight strip
    const lowCls = (() => { const g = V.groupBy(list, (s) => `${s.schoolId}|${s.grade}|${s.section}`); return Object.entries(g).map(([k, l]) => ({ k, l, r: V.attSummary(l).rate })).filter((x) => x.l.length > 8).sort((a, b2) => a.r - b2.r)[0]; })();
    const insights = [];
    if (lowCls) { const [sid, g, s] = lowCls.k.split('|'); insights.push({ tone: 'warn', text: `**${V.fmt.cls(g, s)}${V.isGroup() ? ' (' + V.schoolOf(sid).short + ')' : ''}** is at **${Math.round(lowCls.r * 100)}%** attendance today — ${lowCls.l.filter((x) => x.today === 'A').length} absent, 2 of them for the 3rd day running.`, action: { label: 'Alert class teacher & parents', icon: 'send', run: () => { V.log(`Absence alert for ${V.fmt.cls(g, s)} sent to class teacher and parents`, { module: 'attendance', schoolId: sid }); return `Alert sent for ${V.fmt.cls(g, s)}`; } }, secondary: { label: 'View', go: `attendance?class=${g}-${s}` } }); }
    insights.push({ tone: 'bad', text: `**${fee.overdue60} families** are 60+ days overdue (${V.fmt.inrc(V.sum(list.filter((s) => s.fee.overdueDays > 60), (s) => s.fee.due))}). Payment-propensity model suggests a **personal call** for the top 15 and WhatsApp nudges for the rest.`, action: { label: 'Queue calls + nudges', icon: 'phone', run: () => { V.log(`Queued ${Math.min(15, fee.overdue60)} calls and ${Math.max(0, fee.overdue60 - 15)} WhatsApp nudges for 60+ day dues`, { module: 'fees' }); return 'Calls queued for the accounts desk; nudges scheduled 6:30 pm'; } }, secondary: { label: 'Defaulters', go: 'fees/defaulters' } });
    const offT = staff.filter((s) => s.type === 'Teaching' && (s.today === 'Leave' || s.today === 'A'));
    if (offT.length) insights.push({ tone: 'info', text: `**${offT.length} teachers** are away today, leaving ~${offT.length * 5} periods uncovered. I’ve drafted a substitution plan using free, subject-matched teachers with the lightest load.`, action: { label: 'Approve substitution plan', icon: 'check', run: () => { V.log(`Approved AI substitution plan — ${offT.length * 5} periods covered`, { module: 'timetable' }); return `${offT.length * 5} periods covered — teachers notified on the app`; } }, secondary: { label: 'Review', go: 'timetable/substitution' } });
    if (late.length) insights.push({ tone: 'warn', text: `**${late.length} bus${late.length > 1 ? 'es' : ''}** running late (${late.slice(0, 2).map((r) => 'Route ' + r.no).join(', ')}). Re-routing via alternate roads saves ~7 min.`, action: { label: 'Apply re-route & inform parents', icon: 'route', run: () => { late.forEach((r) => { r.delayMin = Math.max(0, r.delayMin - 7); }); V.save(); V.log(`Applied AI re-route for ${late.length} delayed buses`, { module: 'transport' }); return 'Drivers re-routed, parents notified with new ETAs'; } } });
    V.ai.strip(pg.body.querySelector('#dash-ai'), insights.slice(0, 4));

    // charts
    if (V.isGroup()) {
      V.chart.line(pg.body.querySelector('#ch-att'), { labels: at[ids[0]].map((p) => V.fmt.date(p.d, 'short')), series: V.schools().map((s, i) => ({ name: s.short, values: at[s.id].map((p) => p.v), color: V.chart.color(i) })), fmt: (v) => v.toFixed(0) + '%', min: 80, max: 100, height: 250, area: false });
    } else {
      V.chart.line(pg.body.querySelector('#ch-att'), { labels: at[ids[0]].map((p) => V.fmt.date(p.d, 'short')), series: [{ name: 'Attendance', values: attSeries }], fmt: (v) => v.toFixed(0) + '%', min: 80, max: 100, height: 250 });
    }
    V.chart.bar(pg.body.querySelector('#ch-fee'), { labels: months, series: [{ name: 'Collected', values: monthly.map((m) => m.c) }, { name: 'Instalment due', values: monthly.map((m) => m.e), color: 'var(--q2)' }], fmt: 'inrc', height: 240 });
    if (!V.isGroup()) {
      const s = V.school();
      const byG = s.grades.map((g) => V.attSummary(list.filter((x) => x.grade === g)));
      V.chart.bar(pg.body.querySelector('#ch-cls'), { labels: s.grades.map((g) => (g.length > 2 ? g.slice(0, 3) : g)), series: [{ name: 'Attendance', values: byG.map((a) => +(a.rate * 100).toFixed(1)), colors: byG.map((a) => (a.rate < 0.88 ? 'var(--s8)' : 'var(--s1)')) }], fmt: (v) => Math.round(v) + '%', max: 100, height: 240 });
    } else {
      const rows = V.schools().map((s) => { const l = list.filter((x) => x.schoolId === s.id); const a = V.attSummary(l); const f = V.feeSummary(l); return { s, n: l.length, a: a.rate, f: f.paid / (f.annual || 1), due: f.due, risk: l.filter((x) => x.risk >= 60).length }; });
      pg.body.querySelector('#score').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Students</th><th>Attendance</th><th>Fees in</th><th class="r">Dues</th><th class="r">At-risk</th></tr></thead><tbody>${rows.map((r) => `<tr class="clk" data-act="sw" data-id="${r.s.id}"><td><div class="who"><span class="sch-dot" style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;background:${r.s.color}">${r.s.code}</span><div><b>${V.esc(r.s.short)}</b><small>${V.esc(r.s.type)}</small></div></div></td><td class="r num">${V.fmt.num(r.n)}</td><td><div class="row gap-s">${V.ui.progress(r.a, { tone: r.a < 0.9 ? 'warn' : 'good', w: 70 })}<span class="num">${Math.round(r.a * 100)}%</span></div></td><td><div class="row gap-s">${V.ui.progress(r.f, { w: 70 })}<span class="num">${Math.round(r.f * 100)}%</span></div></td><td class="r num">${V.fmt.inrc(r.due)}</td><td class="r">${V.ui.badge(String(r.risk), r.risk > 25 ? 'bad' : 'warn')}</td></tr>`).join('')}</tbody></table></div>`;
    }

    // approvals
    let apvFilter = 'all';
    const drawApv = () => {
      const items = V.db.scope('approvals', (a) => a.status === 'Pending' && (apvFilter === 'all' || (apvFilter === 'Leave' ? a.type === 'Leave' || a.type === 'Hostel outpass' : !!a.amount)));
      pg.body.querySelector('#apv').innerHTML = items.length ? `<div class="list">${items.map((a) => `<div class="li" data-id="${a.id}"><span class="ico ${a.type === 'Leave' ? 'info' : a.amount ? 'warn' : ''}">${V.icon({ Leave: 'calendar', 'Purchase order': 'package', 'Fee concession': 'rupee', 'TC request': 'file', 'Expense claim': 'receipt', 'Hostel outpass': 'door' }[a.type] || 'inbox', 17)}</span><div class="t"><b class="ellip">${V.esc(a.title)}</b><small class="ellip">${V.esc(a.type)}${a.amount ? ' · ' + V.fmt.inr(a.amount) : ''} · ${V.esc(a.detail || '')}</small>${V.isGroup() ? `<small>${V.esc(V.schoolOf(a.schoolId).short)} · ${V.fmt.rel(a.at)}</small>` : `<small>${V.fmt.rel(a.at)}</small>`}</div><div class="row gap-s">${V.ui.btn('', { kind: 'danger', size: 'sm', icon: 'x', act: 'rej', id: a.id, tip: 'Reject' })}${V.ui.btn('Approve', { kind: 'good', size: 'sm', icon: 'check', act: 'ok', id: a.id })}</div></div>`).join('')}</div>` : V.ui.empty('Inbox zero — nothing waiting on you', 'check-circle');
    };
    drawApv();

    // today
    const evs = V.sortBy(V.db.scope('events', (e) => e.date === V.iso(V.today)), (e) => e.time);
    const upcoming = V.sortBy(V.db.scope('events', (e) => { const d = V.daysBetween(V.today, e.date); return d > 0 && d <= 5; }), (e) => e.date + e.time).slice(0, 3);
    pg.body.querySelector('#today').innerHTML = V.ui.timeline([...evs.map((e) => ({ time: `${e.time} · ${e.venue}${V.isGroup() && e.schoolId ? ' · ' + V.schoolOf(e.schoolId).short : ''}`, title: e.title, tone: e.type === 'Exam' ? 'brand' : e.type === 'Safety' ? 'warn' : 'good' })), ...upcoming.map((e) => ({ time: `${V.fmt.date(e.date, 'day')} · ${e.time}`, title: e.title }))].slice(0, 7));

    // risk
    const topRisk = V.sortBy(risk, (s) => s.risk, -1).slice(0, 6);
    pg.body.querySelector('#risk').innerHTML = topRisk.length ? `<div class="list">${topRisk.map((s) => { const why = [s.att < 85 ? `attendance ${s.att}%` : null, s.trend < -4 ? `scores ${s.trend}` : null, s.fee.overdueDays > 60 ? 'fee stress' : null, s.score < 55 ? `avg ${s.score}%` : null].filter(Boolean).slice(0, 2).join(' · ') || 'multiple weak signals'; return `<div class="li clk" data-act="stu" data-id="${s.id}">${V.ui.avatar(s.name, { size: 34 })}<div class="t"><b class="ellip">${V.esc(s.name)}</b><small class="ellip">${V.fmt.cls(s.grade, s.section)}${V.isGroup() ? ' · ' + V.schoolOf(s.schoolId).short : ''} · ${V.esc(why)}</small></div>${V.ui.badge(String(s.risk), 'bad')}</div>`; }).join('')}</div>` : V.ui.empty('No high-risk students');

    // feed
    const feed = V.db.scope('audit').slice(0, 7);
    pg.body.querySelector('#feed').innerHTML = `<div class="list">${feed.map((a) => `<div class="li">${a.role === 'Automation' ? '<span class="ico ai">' + V.icon('sparkles', 16) + '</span>' : V.ui.avatar(a.user, { size: 34 })}<div class="t"><b class="ellip" style="font-weight:500">${V.esc(a.text)}</b><small>${V.esc(a.user)} · ${V.fmt.rel(a.at)}</small></div></div>`).join('')}</div>`;

    V.bind(root, {
      go: (b) => V.go(b.dataset.to),
      sw: (b) => V.setSchool(b.dataset.id),
      stu: (b) => V.openStudent(b.dataset.id),
      speak: () => V.voice.speak(V.state.ui.lang === 'hi' ? b.hi : b.text, V.state.ui.lang),
      follow: () => V.ai.open(),
      talk: () => V.voice.open(),
      rebrief: () => { briefEl.innerHTML = '<div class="shimmer" style="width:90%"></div><div class="shimmer mt-s" style="width:76%"></div>'; setTimeout(() => { const nb = V.ai.brief(); V.ai.typewrite(briefEl, V.md(V.state.ui.lang === 'hi' ? nb.hi : nb.text)); }, 600); },
      brieflang: () => { V.setLang(V.state.ui.lang === 'hi' ? 'en' : 'hi'); V.refresh(); },
      'apv-f': (el) => { apvFilter = el.dataset.v; V.$$('[data-act="apv-f"]', root).forEach((x) => x.classList.toggle('on', x === el)); drawApv(); },
      ok: (el) => { const a = V.decideApproval(el.dataset.id, 'Approved'); if (a) { V.toast(`Approved — ${a.title.split(' · ')[0]} notified`, { tone: 'good' }); fadeOut(el, drawApv); } },
      rej: async (el) => { const a = V.db.get('approvals', el.dataset.id); if (!(await V.ui.confirm({ title: 'Reject this request?', text: a.title, yes: 'Reject', tone: 'danger' }))) return; V.decideApproval(a.id, 'Rejected'); V.toast('Rejected — requester notified', { tone: 'warn' }); drawApv(); },
    });
  }
  function fadeOut(el, after) { const li = el.closest('.li'); if (!li) return after(); li.style.transition = 'opacity .25s, transform .25s'; li.style.opacity = '0'; li.style.transform = 'translateX(20px)'; setTimeout(after, 260); }
  function mini(label, valHtml, icon, href) {
    return `<button type="button" data-act="go" data-to="${href}" style="text-align:left;background:var(--panel-2);border-radius:14px;padding:12px 14px"><div class="row gap-s muted" style="font-size:12px">${V.icon(icon, 14)}${V.esc(label)}</div><div style="font-size:21px;font-weight:620;letter-spacing:-.02em;margin-top:4px" class="num">${valHtml}</div></button>`;
  }

  V.register({ id: 'dashboard', title: 'Command Center', group: 'overview', icon: 'grid', order: 1, aliases: ['dashboard', 'home', 'overview', 'command centre'],
    badge: () => { const n = V.db.scope('approvals', (a) => a.status === 'Pending').length; return n || null; },
    render });
})();

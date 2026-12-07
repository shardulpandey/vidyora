/* =========================================================================
   Settings — group & campuses, academic rules, roles & access, integrations,
   AI assistant, privacy (DPDP), audit log, appearance and demo data.
   Defaults live in code; only what someone changes is stored (kv "settings").
   ========================================================================= */
(function () {
  'use strict';
  const V = window.V;
  const esc = V.esc;
  const TODAY = V.today;
  const DAY = 86400000;

  /* ------------------------------------------------------------- helpers */
  const cfg = () => V.kv('settings', () => ({}));
  const part = (k, init) => { const c = cfg(); if (!c[k]) c[k] = init || {}; return c[k]; };
  const raw = () => (V.state && V.state.kv && V.state.kv.settings) || {};
  const short = (sid) => (V.schoolOf(sid) || { short: 'Group' }).short;
  const scopeSchools = () => (V.isGroup() ? V.schools() : [V.school()]);
  const gnum = (g) => (/^\d+$/.test(String(g)) ? +g : 0);
  const plural = (n, w, p) => `${V.fmt.num(n)} ${n === 1 ? w : p || w + 's'}`;
  const modTitle = (id) => { const m = V.modules[id]; return m ? String(m.title).replace(/<[^>]+>/g, '') : id.charAt(0).toUpperCase() + id.slice(1); };
  const roleShort = (r) => r.label.split(' · ')[0];
  const cls = (s) => (V.fmt.cls ? V.fmt.cls(s.grade, s.section) : `${s.grade}${s.section}`);
  const studentsIn = () => V.db.scope('students', (s) => s.status === 'Active');
  const saveFile = (name, text, type = 'application/json') => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  const csvFile = (name, rows) => saveFile(name, rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  const niceBar = (el, c) => { const n = c.labels.length; const vals = c.stacked ? Array.from({ length: n }, (_, i) => V.sum(c.series, (x) => x.values[i] || 0)) : c.series.flatMap((x) => x.values); const top = Math.max(1, Math.max(...vals) * 1.05); const ints = vals.every((v) => Number.isInteger(v)); const best = [4, 3, 5].map((t) => { const r = top / t; const p = Math.pow(10, Math.floor(Math.log10(r))); const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= r && (!ints || Number.isInteger(x))); return { t, max: step * t }; }).sort((a, b) => a.max - b.max)[0]; return V.chart.bar(el, Object.assign({ max: best.max, yTicks: best.t }, c)); };
  const findStudent = (q, pool) => { q = String(q || '').trim().toLowerCase(); if (!q) return null; return pool.find((s) => s.name.toLowerCase() === q) || pool.find((s) => s.name.toLowerCase().includes(q)) || pool.find((s) => String(s.admNo).toLowerCase() === q) || null; };
  const studentList = (m, key, pool) => { const inp = m.el.querySelector(`[name="${key}"]`); if (!inp) return; const id = 'dl-st-' + key; inp.setAttribute('list', id); const dl = document.createElement('datalist'); dl.id = id; dl.innerHTML = pool.slice(0, 1500).map((s) => `<option value="${esc(s.name)}">${esc(cls(s))} · ${esc(short(s.schoolId))}</option>`).join(''); m.el.appendChild(dl); };
  const refreshNav = () => V.emit('db', { name: 'settings' });

  V.css('settings', `
    html[data-density="compact"] .tbl td, html[data-density="compact"] .tbl th { padding-top: 7px; padding-bottom: 7px; }
    html[data-density="compact"] .li { padding-top: 8px; padding-bottom: 8px; }
    html[data-density="compact"] .panel-b { padding: 12px 16px 14px; }
    html[data-density="compact"] .kpi { padding: 13px 16px 12px; }
    html[data-density="compact"] .grid, html[data-density="compact"] .stack { gap: 12px; }
    html[data-density="compact"] .mt { margin-top: 12px; }
    html[data-motion="reduce"] *, html[data-motion="reduce"] *::before, html[data-motion="reduce"] *::after { animation-duration: .001ms !important; animation-delay: 0ms !important; transition-duration: .001ms !important; }
    html[data-voice="off"] .mic-btn, html[data-voice="off"] .side-ai, html[data-voice="off"] .voice-fill { display: none !important; }
    .st-bell { display: flex; height: 30px; gap: 2px; border-radius: 9px; overflow: hidden; min-width: 0; }
    .st-bell i { display: grid; place-items: center; font-style: normal; font-size: 11px; font-weight: 560; color: var(--ink-3); background: var(--panel-2); min-width: 0; overflow: hidden; white-space: nowrap; }
    .st-bell i.p { background: var(--brand-soft); color: var(--brand-ink); }
    .st-bell i.b { background: var(--warn-soft); color: var(--warn); }
    .st-bell i.a { background: var(--info-soft); color: var(--info); }
    .st-bt { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--ink-3); margin-top: 5px; }
    .st-bells .li { gap: 18px; }
    .st-bells .li .t { flex: 0 0 170px; }
    .st-mx td.c, .st-mx th.c { text-align: center; }
    .st-mx .toggle { display: inline-block; vertical-align: middle; }
    .st-mx tr.gh td { background: var(--panel-2); font-size: 11.5px; font-weight: 620; color: var(--ink-3); padding-top: 6px; padding-bottom: 6px; }
    .st-mx th.me { color: var(--brand); }
    .st-mx td small { display: block; color: var(--ink-3); font-size: 11.5px; }
    .st-lock { display: inline-flex; color: var(--ink-4); }
    .st-red { font-size: 13px; line-height: 1.6; padding: 12px 14px; border-radius: 12px; background: var(--panel-2); }
    .st-red mark { background: var(--ai-soft); color: var(--ink); border-radius: 5px; padding: 0 4px; }
    .st-auto .li { align-items: flex-start; } .st-auto .li .btn { margin-top: 2px; }
    .st-pv { display: flex; gap: 4px; flex-wrap: wrap; }
    .st-pv span { font-size: 11px; padding: 1px 7px; border-radius: 7px; background: var(--panel-2); color: var(--ink-4); text-decoration: line-through; }
    .st-pv span.on { background: var(--good-soft); color: var(--good); text-decoration: none; }
    .st-cur { display: flex; align-items: center; gap: 14px; }
    .st-cur b { font-size: 16px; font-weight: 620; display: block; }
    .st-ck .li { cursor: pointer; }
    .st-prev { border-radius: 14px; background: var(--panel-2); padding: 14px; }
    .st-sw { display: grid; gap: 10px; }
    .st-sw button { display: grid; grid-template-columns: 104px 1fr; align-items: center; gap: 16px; border-radius: 14px; padding: 12px; text-align: left; background: var(--panel-2); border: 2px solid transparent; transition: border-color .2s; }
    .st-sw button.on { border-color: var(--brand); }
    .st-sw button i { display: block; height: 66px; border-radius: 10px; }
    .st-sw button b { display: block; font-weight: 600; font-size: 14px; }
    .st-sw button small { display: block; font-size: 12px; color: var(--ink-3); margin-top: 2px; }
    .st-obl { margin: 4px 0 8px; }
    .st-obl .li { padding-top: 7px; padding-bottom: 7px; border: 0; }
    .st-obl .li .t b { font-weight: 500; font-size: 13px; }
    .st-obl .li small { font-size: 12px; white-space: nowrap; }
    .st-obl .ico { width: 26px; height: 26px; }
    .st-rp { display: grid; gap: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
    .st-rp small { display: block; font-size: 12px; color: var(--ink-3); margin-bottom: 7px; }
    .st-rp .st-pv span { font-size: 12px; padding: 3px 9px; border-radius: 8px; }
    .st-try { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line); display: grid; gap: 6px; }
    .st-try small { font-size: 12px; color: var(--ink-3); margin-bottom: 2px; }
    .st-try button { display: flex; align-items: center; gap: 9px; text-align: left; padding: 8px 12px; border-radius: 11px; background: var(--panel-2); color: var(--ink-2); font-size: 13px; transition: background .15s, color .15s; }
    .st-try button:hover { background: var(--ai-soft); color: var(--ink); }
    .st-try button svg { flex: none; color: var(--ink-3); }
    .st-gs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line); }
    .st-gs b { display: block; font-size: 22px; font-weight: 620; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .st-gs small { display: block; font-size: 12px; color: var(--ink-3); margin-top: 2px; }
  `);

  /* ------------------------------------------------ session, calendar, bells */
  const SESSION = { label: '2026–27', start: '2026-04-01', end: '2027-03-31' };
  const session = () => Object.assign({}, SESSION, raw().session || {});
  const HOLIDAYS = [
    ['2026-04-14', 'Ambedkar Jayanti'], ['2026-05-01', 'Buddha Purnima'], ['2026-08-15', 'Independence Day'], ['2026-08-28', 'Raksha Bandhan'], ['2026-09-04', 'Janmashtami'],
    ['2026-10-02', 'Gandhi Jayanti'], ['2026-10-20', 'Dussehra'], ['2026-11-09', 'Diwali break'], ['2026-11-10', 'Diwali break'], ['2026-11-11', 'Bhai Dooj'], ['2026-11-24', 'Guru Nanak Jayanti'],
    ['2026-12-25', 'Christmas'], ['2027-01-26', 'Republic Day'], ['2027-03-10', 'Id-ul-Fitr (subject to moon sighting)'], ['2027-03-22', 'Holi'], ['2027-03-26', 'Good Friday'],
  ];
  const holidays = (sid) => V.sortBy([...HOLIDAYS.map(([d, n]) => ({ d, n, fixed: true })), ...(raw().holidays || [])].filter((h) => !sid || !h.sid || h.sid === sid), (h) => h.d);
  const BELL = {
    dwk: { first: '07:45', assembly: 20, periods: 8, len: 40, shortAfter: 3, short: 15, lunchAfter: 5, lunch: 25, satOff: '2nd & 4th', summer: ['2026-05-16', '2026-06-30'], winter: ['2027-01-01', '2027-01-10'] },
    ggn: { first: '07:50', assembly: 20, periods: 8, len: 40, shortAfter: 3, short: 15, lunchAfter: 5, lunch: 25, satOff: '2nd & 4th', summer: ['2026-05-16', '2026-06-30'], winter: ['2027-01-01', '2027-01-10'] },
    nda: { first: '07:40', assembly: 15, periods: 8, len: 40, shortAfter: 3, short: 10, lunchAfter: 5, lunch: 30, satOff: '2nd & 4th', summer: ['2026-05-16', '2026-06-30'], winter: ['2026-12-31', '2027-01-10'] },
    ddn: { first: '08:00', assembly: 20, periods: 8, len: 45, shortAfter: 3, short: 15, lunchAfter: 5, lunch: 40, satOff: 'None', summer: ['2026-06-01', '2026-06-25'], winter: ['2026-12-19', '2027-02-14'] },
    lko: { first: '08:15', assembly: 15, periods: 6, len: 35, shortAfter: 2, short: 20, lunchAfter: 4, lunch: 30, satOff: 'All', summer: ['2026-05-16', '2026-06-30'], winter: ['2026-12-31', '2027-01-14'] },
  };
  const bellOf = (sid) => Object.assign({}, BELL[sid] || BELL.dwk, (raw().bell || {})[sid] || {});
  const toMin = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const hhmm = (m) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`; };
  const minDays = (sid) => ((V.schoolOf(sid) || { grades: [] }).grades.some((g) => gnum(g) >= 6) ? 220 : 200);
  const perWeek = (b) => (b.satOff === 'All' ? 5 : b.satOff === 'None' ? 6 : 5.5);
  const weekHrs = (sid) => { const b = bellOf(sid); return (b.periods * b.len * perWeek(b)) / 60; };
  function isWorking(sid, d, b, hol, extra) {
    const iso = V.iso(d); const dow = d.getDay();
    if (extra.has(iso)) return true;
    if (dow === 0) return false;
    if (dow === 6) { const nth = Math.ceil(d.getDate() / 7); if (b.satOff === 'All' || (b.satOff === '2nd & 4th' && (nth === 2 || nth === 4))) return false; }
    if (hol.has(iso)) return false;
    if ((iso >= b.summer[0] && iso <= b.summer[1]) || (iso >= b.winter[0] && iso <= b.winter[1])) return false;
    return true;
  }
  function workDays(sid, from, to) {
    const s = session(); const b = bellOf(sid);
    const hol = new Set(holidays(sid).map((h) => h.d)); const extra = new Set(((raw().extraDays || {})[sid]) || []);
    let n = 0; const per = {};
    for (let d = V.parseISO(from || s.start), z = V.parseISO(to || s.end); d <= z; d = V.addDays(d, 1)) {
      if (!isWorking(sid, d, b, hol, extra)) continue;
      n++; const k = V.iso(d).slice(0, 7); per[k] = (per[k] || 0) + 1;
    }
    return { n, per };
  }
  V.workingDays = (sid) => workDays(sid || V.activeSchoolId()).n;
  function bellSlots(b) {
    const out = []; let t = toMin(b.first);
    const push = (k, label, m) => { if (m > 0) out.push({ k, label, from: t, m }); t += m; };
    push('a', 'Assembly', +b.assembly);
    for (let p = 1; p <= b.periods; p++) { push('p', `P${p}`, +b.len); if (p === +b.shortAfter) push('b', 'Break', +b.short); if (p === +b.lunchAfter) push('b', 'Lunch', +b.lunch); }
    return { slots: out, end: t };
  }
  const bellHtml = (b) => { const { slots, end } = bellSlots(b); return `<div class="st-bell">${slots.map((s) => `<i class="${s.k}" style="flex:${s.m}" title="${esc(s.label)} · ${hhmm(s.from)}–${hhmm(s.from + s.m)}">${s.m >= 25 ? s.label : ''}</i>`).join('')}</div><div class="st-bt"><span>First bell ${hhmm(toMin(b.first))}</span><span>Last bell ${hhmm(end)}</span></div>`; };
  const offSaturdays = (sid, n) => { const b = bellOf(sid); const hol = new Set(holidays(sid).map((h) => h.d)); const extra = new Set(((raw().extraDays || {})[sid]) || []); const out = []; for (let d = V.addDays(TODAY, 1), z = V.parseISO(session().end); d <= z && out.length < n; d = V.addDays(d, 1)) { if (d.getDay() !== 6 || isWorking(sid, d, b, hol, extra)) continue; const iso = V.iso(d); if (hol.has(iso) || (iso >= b.winter[0] && iso <= b.winter[1]) || (iso >= b.summer[0] && iso <= b.summer[1])) continue; out.push(iso); } return out; };
  const addMakeup = (sid, dates) => { const e = part('extraDays'); e[sid] = [...new Set([...(e[sid] || []), ...dates])]; V.save(); };

  /* ------------------------------------------------------ academic rules */
  const CBSE = [['A1', 91, 100, 10], ['A2', 81, 90, 9], ['B1', 71, 80, 8], ['B2', 61, 70, 7], ['C1', 51, 60, 6], ['C2', 41, 50, 5], ['D', 33, 40, 4], ['E', 0, 32, null]];
  const gradeOf = (score) => CBSE.find(([, lo]) => score >= lo) || CBSE[CBSE.length - 1];
  const PROMO = { minAtt: 75, pass: 33, comp: 2, reexam: 2, detain58: true, grace: 0 };
  const promo = () => Object.assign({}, PROMO, raw().promo || {});
  const DOMAINS = [['phys', 'Physical development'], ['se', 'Socio-emotional development'], ['cog', 'Cognitive development'], ['lang', 'Language & literacy'], ['aes', 'Aesthetic & cultural'], ['habits', 'Positive learning habits']];
  const STAGES = [['found', 'Foundational', 'Balvatika–2'], ['prep', 'Preparatory', 'Classes 3–5'], ['mid', 'Middle', 'Classes 6–8']];
  const RATERS = [['self', 'Self-assessment'], ['peer', 'Peer feedback'], ['teacher', 'Teacher'], ['parent', 'Parent feedback']];
  const HPC_OFF = new Set(['r|self|found', 'r|peer|found', 'r|parent|mid']);
  const hpcOn = (key) => { const o = raw().hpc || {}; return key in o ? !!o[key] : !HPC_OFF.has(key); };
  const acadOpt = (k, def) => { const o = raw().acad || {}; return k in o ? !!o[k] : def; };

  /* ------------------------------------------------------ roles & access */
  const LOCKED = (roleId, modId) => modId === 'dashboard' || (modId === 'settings' && (roleId === 'chairman' || roleId === 'principal'));
  const baseAccess = (r, m) => r.groups === '*' || r.groups.includes(m.group);
  const access = (r, m) => { if (LOCKED(r.id, m.id)) return true; const o = ((raw().perms || {})[r.id]) || {}; return m.id in o ? !!o[m.id] : baseAccess(r, m); };
  const baseCanSee = V.canSee;
  V.canSee = (def) => { if (!def) return false; const r = V.role(); const o = ((raw().perms || {})[r.id]) || {}; if (!LOCKED(r.id, def.id) && def.id in o) return !!o[def.id]; return baseCanSee(def); };
  const CAPS = [['salary', 'See salaries & payslips'], ['health', 'See health & counselling notes'], ['export', 'Export personal data'], ['pay', 'Approve payments & payroll'], ['marks', 'Edit marks after publishing'], ['broadcast', 'Message every parent']];
  const CAP_DEF = { chairman: ['salary', 'export', 'pay', 'broadcast'], principal: ['salary', 'health', 'export', 'pay', 'marks', 'broadcast'], accountant: ['salary', 'export', 'pay'], teacher: [], security: [], warden: ['health'] };
  V.can = (cap, roleId) => { const id = roleId || V.role().id; const o = ((raw().caps || {})[id]) || {}; return cap in o ? !!o[cap] : (CAP_DEF[id] || []).includes(cap); };
  const navMods = () => V.groups.flatMap((g) => V.sortBy(Object.values(V.modules).filter((m) => !m.hidden && m.group === g.id), (m) => m.order));
  const grants = () => V.sum(V.roles, (r) => navMods().filter((m) => access(r, m)).length);

  /* --------------------------------------------------------- integrations */
  const INTEG = [
    { id: 'pay', name: 'Payment gateway', cat: 'Payments', icon: 'wallet', desc: 'UPI, cards and net banking for fees · T+1 settlement to the fee account' },
    { id: 'sms', name: 'SMS gateway (DLT)', cat: 'Messaging', icon: 'message', desc: 'Transactional SMS on registered DLT templates · sender ID ARANYA' },
    { id: 'wa', name: 'WhatsApp Business API', cat: 'Messaging', icon: 'send', desc: 'Utility templates for fees, attendance and transport alerts' },
    { id: 'mail', name: 'Email', cat: 'Messaging', icon: 'mail', desc: 'Transactional email · SPF, DKIM and DMARC verified on the school domain' },
    { id: 'bio', name: 'Biometric devices', cat: 'Devices', icon: 'scan', desc: 'Face and fingerprint terminals for staff attendance and payroll LOP' },
    { id: 'gps', name: 'GPS trackers', cat: 'Devices', icon: 'pin', desc: 'AIS-140 trackers on every bus · live ETA in the parent app' },
    { id: 'cctv', name: 'CCTV NVR', cat: 'Devices', icon: 'video', desc: 'Network video recorders on every campus · 30-day rolling footage' },
    { id: 'rfid', name: 'RFID gates', cat: 'Devices', icon: 'door', desc: 'ID-card readers at gates and bus doors · in/out alerts to parents' },
    { id: 'acct', name: 'Accounting export', cat: 'Finance', icon: 'file', desc: 'Daily fee and expense vouchers as XML/CSV for the society’s books' },
    { id: 'digi', name: 'DigiLocker / APAAR', cat: 'Government', icon: 'id', desc: 'APAAR IDs and digital marksheets and TCs pushed to the student’s locker' },
    { id: 'udise', name: 'UDISE+', cat: 'Government', icon: 'building', desc: 'Annual school, teacher and student data capture for the Ministry' },
  ];
  const DEVICES = { bio: { dwk: 6, ggn: 5, nda: 5, ddn: 4, lko: 3 }, rfid: { dwk: 3, ggn: 3, nda: 2, ddn: 2, lko: 2 } };
  const OFFLINE = { bio: [['ggn', 'Staff room terminal'], ['ddn', 'Hostel block B terminal']], rfid: [['ggn', 'Gate 2 reader']] };
  const integ = (id) => { const st = ((raw().integ || {})[id]) || {}; const mins = 2 + (V.hash(id + 'sync') % 55); return Object.assign({ on: id !== 'udise', lastSync: Date.now() - mins * 60000, latency: 80 + (V.hash(id) % 260) }, st); };
  const setInteg = (id, patch) => { const p = part('integ'); p[id] = Object.assign(p[id] || {}, patch); V.save(); };
  const devCount = (id, sids) => { if (id === 'gps') return V.sum(sids, (s) => (V.schoolOf(s) || {}).buses || 0); if (id === 'cctv') return V.sum(sids, (s) => Math.round(((V.schoolOf(s) || {}).acres || 5) * 3 + 26)); return V.sum(sids, (s) => (DEVICES[id] || {})[s] || 0); };
  const offlineOf = (id, sids) => (OFFLINE[id] || []).filter(([s]) => sids.includes(s) && !(integ(id).fixed));
  const DLT = [
    ['Fee reminder', 'Service implicit', 'Dear Parent, fee of Rs {#var#} for {#var#} is due on {#var#}. Pay online: {#var#} - Aranya Schools', 'Approved'],
    ['Absence alert', 'Service implicit', 'Dear Parent, {#var#} of class {#var#} is absent today. Please inform the class teacher. - Aranya Schools', 'Approved'],
    ['Bus delay', 'Service implicit', 'Bus {#var#} is running {#var#} min late. Track live: {#var#} - Aranya Schools', 'Approved'],
    ['Sign-in OTP', 'Transactional', '{#var#} is your OTP to sign in to the Aranya parent app. Do not share it with anyone. - Aranya Schools', 'Approved'],
    ['PTM invite', 'Service implicit', 'Dear Parent, PTM for class {#var#} is on {#var#} at {#var#}. Book a slot: {#var#} - Aranya Schools', 'Pending'],
    ['Results published', 'Service implicit', 'Dear Parent, {#var#} results for {#var#} are out. View them here: {#var#} - Aranya Schools', 'Pending'],
    ['Admission offer', 'Service explicit', 'Congratulations! {#var#} has been offered admission to class {#var#}. Confirm by {#var#}: {#var#}', 'Rejected'],
  ];
  const dltList = () => { const o = raw().dlt || {}; const base = DLT.map(([name, cat, text, status], i) => Object.assign({ id: '1107' + String(V.hash('dlt' + name)).padStart(10, '0').slice(0, 10) + String(1000 + i * 37).slice(0, 4) + '1', name, cat, text, status, base: true }, o[name] || {})); return [...base, ...((raw().dltNew) || [])]; };
  const integIssue = (d) => {
    const s = integ(d.id); if (!s.on) return null; const sids = scopeSchools().map((x) => x.id);
    if (d.id === 'sms') { const l = dltList(); const rej = l.filter((t) => t.status === 'Rejected').length, pend = l.filter((t) => t.status === 'Pending').length; return rej ? `${rej} DLT template rejected, ${pend} pending` : null; }
    if (d.id === 'bio' || d.id === 'rfid') { const off = offlineOf(d.id, sids); return off.length ? `${off.length} offline — ${off.map(([sid, n]) => `${short(sid)} ${n.toLowerCase()}`).join(', ')}${s.fallback ? ' · mobile punch active' : ''}${s.ticket ? ` · ticket ${s.ticket}` : ''}` : null; }
    return null;
  };
  const integIssues = () => INTEG.filter((d) => integIssue(d));

  /* ------------------------------------------------------------ AI policy */
  const AI_DEF = { name: 'Vidyora', wake: 'Hey Vidyora', voice: true, langs: ['English', 'हिन्दी'], reply: 'Match the speaker', redact: true, keepDays: 90 };
  const aiCfg = () => Object.assign({}, AI_DEF, raw().ai || {});
  const AREAS = [
    ['attendance', 'Attendance alerts', 'Absence SMS to parents after the 8:45 am cut-off', 'auto', ['attendance']],
    ['fees', 'Fee reminders', 'Reminders on day 3, 10 and 20 after the due date', 'approve', ['fees', 'accounts']],
    ['subs', 'Substitution plans', 'Covers an absent teacher’s periods from free staff', 'approve', ['timetable']],
    ['transport', 'Transport alerts', 'Delay and route-change messages to parents', 'auto', ['transport']],
    ['admissions', 'Admission follow-ups', 'Calls and WhatsApp nudges to warm enquiries', 'approve', ['admissions']],
    ['safety', 'Health & safety alerts', 'Allergy, outbreak and gate alerts to staff', 'auto', ['health', 'security', 'wellbeing']],
    ['payroll', 'Payroll & salaries', 'Anomaly checks and draft payslips', 'suggest', ['payroll', 'hr']],
    ['marks', 'Marks & report cards', 'Report-card remarks and grade checks', 'suggest', ['lms', 'exams', 'reports']],
  ];
  const MODES = [{ id: 'suggest', label: 'Suggest only' }, { id: 'approve', label: 'Act with approval' }, { id: 'auto', label: 'Automatic' }];
  const modeOf = (area) => { const o = (raw().ai || {}).autonomy || {}; return o[area] || (AREAS.find((a) => a[0] === area) || [])[3] || 'suggest'; };
  V.aiAutonomy = modeOf;
  const isAI = (a) => a.user === 'Vidyora AI' || a.role === 'Automation';
  V.aiRedact = (text) => {
    let t = String(text == null ? '' : text);
    t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\b[6-9]\d{9}\b/g, '[phone]').replace(/\bX{4} X{4} \d{4}\b|\b\d{4}[ -]\d{4}[ -]\d{4}\b/g, '[aadhaar]');
    V.db.all('students').forEach((s) => { [s.name, s.father, s.mother].forEach((n) => { if (n && n.length > 5 && t.includes(n)) t = t.split(n).join(`[${n === s.name ? 'student' : 'parent'} ${V.initials ? V.initials(n) : n[0]}]`); }); });
    return t;
  };

  /* ------------------------------------------------------- privacy (DPDP) */
  const PURPOSES = [
    ['core', 'Academic records', 'Legitimate use — needed to run the school', 1],
    ['comm', 'WhatsApp & SMS updates', 'Consent', 0.97], ['photo', 'Photos on website & social', 'Consent', 0.79], ['bio', 'Face attendance', 'Consent', 0.9],
    ['gps', 'Live bus location', 'Consent', 0.9], ['health', 'Health & counselling records', 'Consent', 0.94], ['ai', 'AI learning insights', 'Consent', 0.87],
  ];
  const OPT = PURPOSES.filter((p) => p[3] < 1);
  const consentOf = (s, p) => { const o = ((raw().consent || {})[s.id]) || {}; if (p in o) return !!o[p]; const P = PURPOSES.find((x) => x[0] === p); return P[3] >= 1 || V.seeded(V.hash(s.id + '|' + p)).next() < P[3]; };
  const vpcOf = (s) => (((raw().vpc || {})[s.id]) ? 'Verified' : s.consent !== false && V.seeded(V.hash(s.id + '|vpc')).next() < 0.955 ? 'Verified' : (raw().vpcSent ? 'Link sent' : 'Pending'));
  const updatedOf = (s) => V.iso(V.addDays(TODAY, -(V.hash(s.id + 'cu') % 240)));
  const RETAIN = [
    { id: 'enq', label: 'Admission enquiries that did not convert', keep: 12, unit: 'months', basis: 'Purpose ends once the admission cycle closes', base: 412 },
    { id: 'visit', label: 'Visitor logs and photos', keep: 12, unit: 'months', basis: 'Campus safety', base: 2860 },
    { id: 'cctv', label: 'CCTV footage', keep: 30, unit: 'days', basis: 'Overwritten on the NVR automatically', base: 0 },
    { id: 'left', label: 'Records of students who left', keep: 3, unit: 'years', basis: 'Admission register and TC are kept permanently', base: 138 },
    { id: 'staff', label: 'Ex-staff personnel files', keep: 7, unit: 'years', basis: 'Labour and tax law', base: 41 },
    { id: 'fin', label: 'Fee and financial records', keep: 8, unit: 'years', basis: 'Income-tax and GST law', base: 0 },
    { id: 'logs', label: 'Access and audit logs', keep: 1, unit: 'years', basis: 'DPDP Rules — kept at least one year', base: 0 },
    { id: 'ailog', label: 'AI conversation logs', keep: 90, unit: 'days', basis: 'Set under AI assistant', base: 1240 },
  ];
  const retainOf = (r) => { const o = ((raw().retain || {})[r.id]) || {}; const keep = r.id === 'ailog' ? aiCfg().keepDays : o.keep || r.keep; const share = V.isGroup() ? 1 : 0.2; return Object.assign({}, r, { keep, unit: o.unit || r.unit, due: o.purgedAt ? 0 : Math.round(r.base * share), purgedAt: o.purgedAt, purged: o.purged }); };
  const purge = (ids) => { const p = part('retain'); let n = 0; ids.forEach((id) => { const r = retainOf(RETAIN.find((x) => x.id === id)); if (!r.due) return; n += r.due; p[id] = Object.assign(p[id] || {}, { purgedAt: Date.now(), purged: r.due }); }); V.save(); return n; };
  const dueIn = (e) => 90 - Math.floor((TODAY - V.parseISO(e.received)) / DAY);
  const OPEN = ['Received', 'Verified', 'On hold'];

  /* ---------------------------------------------------------------- seed */
  function seed() {
    if (!V.db.has('campusOnboarding')) V.db.set('campusOnboarding', [{ id: 'cob-1', name: 'Aranya Public School', campus: 'Indirapuram', city: 'Ghaziabad', state: 'Uttar Pradesh', type: 'Day', grades: 'Nursery–8', opening: '2027-04-01', principal: 'Mrs. Rashmi Kapoor', steps: { resolution: true, noc: true, fire: true, board: true }, created: V.iso(V.addDays(TODAY, -64)) }]);
    if (!V.db.has('erasureRequests')) {
      const r = V.seeded(99301);
      const plan = [['dwk', 'Received', 3, 'Parent app', 'Withdrawn — family relocating to Pune; delete app data and photos'], ['ggn', 'Verified', 79, 'Email', 'Child left in 2025; remove photos and the parent-app account'], ['nda', 'On hold', 41, 'Letter', 'Delete every record we hold about the child'], ['ddn', 'Received', 12, 'Email', 'Withdraw consent for photos and delete the ones published'], ['lko', 'Completed', 55, 'In person', 'TC issued; close the parent-app account'], ['dwk', 'Rejected', 30, 'Email', 'Delete a disciplinary note from the record']];
      V.db.set('erasureRequests', plan.map(([sid, status, ago, channel, reason], i) => {
        const pool = V.db.where('students', (s) => s.schoolId === sid); const s = pool[r.int(0, pool.length - 1)];
        const mom = r.chance(0.4);
        return { id: `er-${i + 1}`, schoolId: sid, studentId: s.id, student: s.name, requester: mom ? s.mother : s.father, rel: mom ? 'Mother' : 'Father', channel, reason, status, received: V.iso(V.addDays(TODAY, -ago)),
          hold: status === 'On hold' ? `Fee dues of ${V.fmt.inr(18400)} outstanding; admission register entry must be kept` : null,
          note: status === 'Completed' ? 'Erased app account, photos, face template and consent-based records; kept admission register, TC and fee receipts' : status === 'Rejected' ? 'Came from an e-mail not on record — parent asked to raise it from the parent app' : null,
          closed: ['Completed', 'Rejected'].includes(status) ? V.iso(V.addDays(TODAY, -ago + r.int(6, 14))) : null };
      }));
    }
    if (!cfg().auditSeeded) { seedAudit(); cfg().auditSeeded = 1; V.save(); }
    applyLook();
  }
  function seedAudit() {
    const r = V.seeded(99401); const sch = V.schools(); const AI = { name: 'Vidyora AI', label: 'Automation' };
    const who = (i) => (i === 6 ? AI : V.roles[i]);
    const TPL = [
      ['fees', 2, 'Recorded fee payment of {amt} for {stu}'], ['fees', 6, 'Sent WhatsApp fee reminders to {n} families'], ['fees', 1, 'Approved sibling concession (10%) for {stu}'], ['fees', 2, 'Exported fee defaulters list (CSV)', 1],
      ['attendance', 3, 'Marked attendance for class {cls} — {n} present'], ['attendance', 6, 'Auto-sent absence SMS to {n} parents (8:45 am rule)'], ['hr', 1, 'Approved leave for {staff} (1 day)'], ['hr', 1, 'Initiated police verification for {k} staff'],
      ['payroll', 2, 'Imported biometric attendance for the payroll run'], ['payroll', 2, 'Downloaded salary register (CSV)', 1], ['students', 3, 'Updated contact details for {stu}'], ['students', 1, 'Issued transfer certificate to {stu}', 1],
      ['admissions', 1, 'Offered admission to {stu2} for class {grade}'], ['admissions', 6, 'Scored {k} new enquiries and assigned counsellors'], ['health', 5, 'Logged infirmary visit for {stu}'], ['security', 4, 'Issued gate pass for {stu}'],
      ['security', 4, 'Logged visitor at the main gate'], ['transport', 6, 'Sent bus delay alert to {n} parents'], ['timetable', 6, 'Generated substitution plan — {k} periods covered'], ['wellbeing', 6, 'Flagged {k} students for a counsellor check-in'],
      ['settings', 1, 'Changed role permissions: Class Teacher can now open Health', 1], ['settings', 0, 'Reviewed access for 6 roles', 1], ['settings', 2, 'Signed in from a new device (Chrome on Windows)', 1], ['settings', 4, '3 failed sign-in attempts on the Security Desk account', 1],
      ['compliance', 1, 'Uploaded fire NOC renewal'], ['accounts', 2, 'Posted {k} vouchers to the ledger'],
    ];
    const out = [];
    for (let i = 0; i < 118; i++) {
      const [mod, wi, tpl, sens] = r.pick(TPL); const sc = r.pick(sch); const w = who(wi);
      const st = V.db.where('students', (s) => s.schoolId === sc.id); const s = st[r.int(0, st.length - 1)] || { name: 'a student', grade: '6', section: 'A' };
      const sf = V.db.where('staff', (x) => x.schoolId === sc.id); const f = sf[r.int(0, sf.length - 1)] || { name: 'a staff member' };
      const text = tpl.replace('{amt}', V.fmt.inr(r.pick([12500, 18400, 24000, 38750, 41200]))).replace('{stu}', s.name).replace('{stu2}', r.pick(st).name).replace('{staff}', f.name).replace('{cls}', cls(s)).replace('{n}', r.int(18, 140)).replace('{k}', r.int(3, 14)).replace('{grade}', r.pick(['Nursery', '1', '6', '9', '11']));
      const day = V.addDays(TODAY, -(1 + Math.floor(i / 4)));
      const mins = wi === 6 ? r.int(6 * 60, 21 * 60) : r.int(7 * 60 + 30, 18 * 60 + 30);
      out.push({ id: `aud-s${i}`, at: day.getTime() + mins * 60000, text, module: mod, user: w.name, role: w.label, schoolId: mod === 'settings' && wi < 2 ? null : sc.id, sens: sens ? 1 : undefined });
    }
    [[2, 22, 14, 'Exported fee defaulters list (CSV)'], [4, 22, 52, 'Downloaded salary register (CSV)'], [6, 23, 18, 'Exported student contact list (CSV)']].forEach(([ago, h, m, text], i) => out.push({ id: `aud-n${i}`, at: V.addDays(TODAY, -ago).getTime() + (h * 60 + m) * 60000, text, module: i === 1 ? 'payroll' : i === 0 ? 'fees' : 'students', user: V.roles[2].name, role: V.roles[2].label, schoolId: 'dwk', sens: 1 }));
    const all = V.db.all('audit'); all.push(...out); all.sort((a, b) => b.at - a.at); V.save();
  }

  /* ------------------------------------------------------------ appearance */
  function applyLook() {
    const de = document.documentElement; const l = raw().look || {};
    de.dataset.density = l.density || 'comfortable'; de.dataset.motion = l.motion ? 'reduce' : 'full'; de.dataset.voice = aiCfg().voice ? 'on' : 'off';
  }
  window.addEventListener('keydown', (e) => {
    if (document.documentElement.dataset.voice !== 'off' || (e.key !== 'v' && e.key !== 'V') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    e.stopImmediatePropagation();
  }, true);
  const baseStrip = V.ai.strip;
  V.ai.strip = (el, items, o = {}) => { const n = ((raw().ai || {}).name || '').trim(); return baseStrip(el, items, n && n !== 'Vidyora' ? Object.assign({ title: `${n} AI` }, o) : o); };

  /* ----------------------------------------------------------- automations */
  const AUTO = {
    'st-health': { title: 'Integration health check', icon: 'activity', when: 'Every 15 minutes', desc: 'Pings every connected integration and raises an alert when one stops answering', last: 'today 11:45 am', run: () => { const r = healthRun(); return `${r.ok} of ${r.on} healthy${r.bad.length ? ' · ' + r.bad[0] : ''}`; } },
    'st-retention': { title: 'Retention purge', icon: 'trash', when: 'Nightly at 1:00 am', desc: 'Deletes or anonymises records once their retention period ends; keeps a purge log', last: 'today 1:00 am', run: () => { const n = purge(RETAIN.map((x) => x.id)); return n ? `Purged ${V.fmt.num(n)} records past retention` : 'Nothing past its retention period'; } },
    'st-erasure': { title: 'Erasure deadline watch', icon: 'clock', when: 'Daily at 9:00 am', desc: 'Reminds the data-protection lead about requests nearing the 90-day response window', last: 'today 9:00 am', run: () => { const due = V.db.scope('erasureRequests', (e) => OPEN.includes(e.status) && dueIn(e) <= 15); if (due.length) V.notify({ title: `${due.length} erasure request${due.length > 1 ? 's' : ''} due within 15 days`, text: due.map((e) => `${e.requester} (${short(e.schoolId)})`).join(', '), tone: 'warn', icon: 'shield', href: 'settings/privacy' }); return due.length ? `${due.length} due within 15 days — reminder sent` : 'Nothing due in the next 15 days'; } },
    'st-access': { title: 'Quarterly access review', icon: 'shield', when: 'First Monday of each quarter', desc: 'Sends the Chairman who-can-open-what, with every change since the last review', last: '5 Oct', run: () => { cfg().accessReview = Date.now(); V.save(); return `Review pack sent — ${grants()} grants across ${V.roles.length} roles`; } },
    'st-digest': { title: 'Weekly audit digest', icon: 'history', when: 'Mondays at 8:00 am', desc: 'Emails the Chairman every export, permission change and after-hours action of the week', last: 'Mon 8:00 am', run: () => { const n = auditRows().filter((a) => a.sens && a.at > Date.now() - 7 * DAY).length; return `Digest of ${n} sensitive action${n === 1 ? '' : 's'} sent to ${V.roles[0].name}`; } },
    'st-holiday': { title: 'Holiday reminders', icon: 'calendar', when: '3 days before each holiday, 6:00 pm', desc: 'Tells parents and staff about the closure and the reopening day', last: '21 Nov', run: () => { const h = holidays().find((x) => x.d >= V.iso(TODAY)); return h ? `Reminder for ${h.n} (${V.fmt.date(h.d, 'short')}) queued to ${V.fmt.num(studentsIn().length)} families` : 'No holiday left this session'; } },
    'st-days': { title: 'Working-day watch', icon: 'gauge', when: 'Every Saturday', desc: 'Recounts working days after every closure and flags a campus heading below the minimum', last: 'Sat 5 Dec', run: () => { const low = scopeSchools().filter((s) => workDays(s.id).n < minDays(s.id)); return low.length ? `${low.map((s) => s.short).join(', ')} below the minimum — principal alerted` : `All ${scopeSchools().length} campus${scopeSchools().length > 1 ? 'es' : ''} above the minimum`; } },
  };
  const autoPanel = (ids, sub) => V.ui.panel({ title: 'Automations', sub: sub || 'Rules that run on their own — run any of them now', flush: true, cls: 'st-auto', body: `<div class="list">${ids.map((id) => { const a = AUTO[id]; const last = (raw().auto || {})[id]; return `<div class="li"><span class="ico ai">${V.icon(a.icon, 16)}</span><div class="t"><b>${esc(a.title)}</b><small>${esc(a.desc)}</small><small style="margin-top:4px">${esc(a.when)} · last run ${last ? `${V.fmt.rel(last.at)} — ${esc(last.eff)}` : esc(a.last)}</small></div>${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'st-auto', id })}</div>`; }).join('')}</div>` });
  const runAuto = async (b) => { const a = AUTO[b.dataset.id]; if (!a) return; b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Running…</span>`; await V.ai.think(450, 850); const eff = a.run(); part('auto')[b.dataset.id] = { at: Date.now(), eff }; V.save(); V.log(`Ran automation “${a.title}” — ${eff}`, { module: 'settings' }); V.toast(`**${a.title}** — ${eff}`, { tone: 'ai' }); V.refresh(); };
  function healthRun() {
    const on = INTEG.filter((d) => integ(d.id).on); const bad = [];
    on.forEach((d) => { const iss = integIssue(d); if (iss) bad.push(`${d.name}: ${iss}`); setInteg(d.id, { lastTest: Date.now(), lastSync: Date.now(), latency: 70 + (V.hash(d.id + Date.now()) % 240) }); });
    return { on: on.length, ok: on.length - bad.length, bad };
  }

  /* ================================================================ RENDER */
  const TABS = [['general', 'General'], ['academics', 'Academics'], ['roles', 'Roles & access'], ['integrations', 'Integrations'], ['ai', 'AI assistant'], ['privacy', 'Privacy'], ['audit', 'Audit log'], ['appearance', 'Appearance'], ['demo', 'Demo data']];
  function render(root, ctx) {
    applyLook();
    const tab = TABS.some(([id]) => id === ctx.sub) ? ctx.sub : 'general';
    const issues = integIssues(); const openE = V.db.scope('erasureRequests', (e) => OPEN.includes(e.status));
    const PRIMARY = {
      general: [{ label: 'Add holiday', icon: 'calendar', kind: 'soft', onClick: () => holidayForm() }, { label: 'Add campus', icon: 'plus', onClick: () => campusForm() }],
      academics: [{ label: 'Edit promotion rules', icon: 'edit', onClick: () => promoForm() }],
      roles: [{ label: 'Switch role', icon: 'user', onClick: () => roleMenu() }],
      integrations: [{ label: 'Add DLT template', icon: 'plus', kind: 'soft', onClick: () => dltForm() }, { label: 'Test all', icon: 'zap', onClick: () => testAll() }],
      ai: [{ label: 'Edit assistant', icon: 'edit', onClick: () => aiForm() }],
      privacy: [{ label: 'Export family data', icon: 'download', kind: 'soft', onClick: () => exportPicker() }, { label: 'New erasure request', icon: 'plus', onClick: () => erasureForm() }],
      audit: [{ label: 'Export CSV', icon: 'download', onClick: () => exportAudit(auditRows()) }],
      appearance: [],
      demo: [{ label: 'Download snapshot', icon: 'download', kind: 'soft', onClick: () => snapshot() }, { label: 'Reset demo data', icon: 'refresh', onClick: () => resetDemo() }],
    };
    const pg = V.ui.page(root, {
      title: 'System <b>settings</b>', sub: [`${session().label} session`, `signed in as ${V.role().name} · ${roleShort(V.role())}`],
      tabs: TABS.map(([id, label]) => ({ id, label, count: id === 'integrations' ? issues.length || null : id === 'privacy' ? openE.length || null : null })),
      tab, actions: [{ label: 'Export settings', icon: 'download', kind: 'ghost', onClick: exportSettings }, ...PRIMARY[tab]],
    });
    V.bind(root, { 'st-auto': runAuto, 'st-go': (b) => V.go(b.dataset.to), 'st-sw': (b) => V.setSchool(b.dataset.id) });
    ({ general: tabGeneral, academics: tabAcademics, roles: tabRoles, integrations: tabIntegrations, ai: tabAI, privacy: tabPrivacy, audit: tabAudit, appearance: tabAppearance, demo: tabDemo }[tab])(pg, ctx, root);
  }
  function exportSettings() {
    const doc = { exportedAt: new Date().toISOString(), group: 'Aranya Education Society', session: session(), campuses: V.schools().map((s) => ({ id: s.id, name: `${s.name}, ${s.campus}`, bell: bellOf(s.id), workingDays: workDays(s.id).n })), holidays: holidays(), promotion: promo(), permissions: Object.fromEntries(V.roles.map((r) => [r.id, navMods().filter((m) => access(r, m)).map((m) => m.id)])), capabilities: Object.fromEntries(V.roles.map((r) => [r.id, CAPS.filter(([c]) => V.can(c, r.id)).map(([c]) => c)])), integrations: Object.fromEntries(INTEG.map((d) => [d.id, integ(d.id).on])), ai: Object.assign(aiCfg(), { autonomy: Object.fromEntries(AREAS.map((a) => [a[0], modeOf(a[0])])) }) };
    saveFile(`vidyora-settings-${V.iso(TODAY)}.json`, JSON.stringify(doc, null, 2));
    V.log('Exported system settings (JSON)', { module: 'settings' }); V.toast('Settings exported as JSON', { tone: 'good' });
  }

  /* -------------------------------------------------------------- general */
  function tabGeneral(pg, ctx, root) {
    const S = scopeSchools(); const sess = session();
    const stuBy = V.groupBy(V.db.scope('students', (s) => s.status === 'Active'), (s) => s.schoolId);
    const staffBy = V.groupBy(V.db.scope('staff'), (s) => s.schoolId);
    const wd = {}; const done = {}; const yday = V.iso(V.addDays(TODAY, -1));
    S.forEach((s) => { wd[s.id] = workDays(s.id); done[s.id] = workDays(s.id, sess.start, yday).n; });
    const margins = V.sortBy(S.map((s) => ({ s, n: wd[s.id].n, min: minDays(s.id), m: wd[s.id].n - minDays(s.id) })), (x) => x.m);
    const tight = margins[0];
    const onb = V.db.all('campusOnboarding'); const nextH = holidays().filter((h) => h.d >= V.iso(TODAY));
    const ob = onb.find((o) => o.status !== 'Scheduled');
    const OB_STEPS = obSteps();
    V.ai.strip(pg.ai, [
      tight ? { tone: tight.m < 0 ? 'bad' : tight.m < 8 ? 'warn' : 'info', text: tight.m < 0 ? `**${tight.s.short}** is on course for **${tight.n} working days** — ${-tight.m} short of the ${tight.min} the RTE norm sets for ${tight.min === 200 ? 'classes 1–5' : 'classes 6–8'}.` : `**${tight.s.short}** has the thinnest margin: **${tight.n} working days** against the ${tight.min} minimum. One more closure for smog or rain${tight.m < 8 ? ' takes it close to the line' : ' still leaves room'}.`, action: { label: tight.m < 0 ? `Add ${-tight.m} Saturday${-tight.m > 1 ? 's' : ''} as working days` : 'Keep 2 Saturdays in reserve', icon: 'calendar', run: () => { const k = tight.m < 0 ? -tight.m : 2; const d = offSaturdays(tight.s.id, k); if (!d.length) return 'No free Saturday left this session'; addMakeup(tight.s.id, d); V.log(`Added ${d.length} make-up Saturday${d.length > 1 ? 's' : ''} at ${tight.s.short}: ${d.map((x) => V.fmt.date(x, 'short')).join(', ')}`, { module: 'settings', schoolId: tight.s.id }); V.notify({ title: `${tight.s.short}: ${d.length} Saturday${d.length > 1 ? 's' : ''} made working days`, text: d.map((x) => V.fmt.date(x, 'day')).join(' · '), icon: 'calendar', href: 'settings/general', schoolId: tight.s.id }); setTimeout(V.refresh, 1300); return `${d.map((x) => V.fmt.date(x, 'short')).join(' and ')} are now working days at ${tight.s.short}`; } } } : null,
      ob ? { tone: 'info', text: `**${ob.campus}** campus is ${OB_STEPS.filter(([k]) => ob.steps[k]).length} of ${OB_STEPS.length} steps from opening on ${V.fmt.date(ob.opening)} — ${OB_STEPS.filter(([k]) => !ob.steps[k]).slice(0, 2).map(([, , p]) => p).join(' and ')} come next.`, action: ob.owners ? null : { label: 'Assign owners and dates', icon: 'sparkles', run: () => { const left = OB_STEPS.filter(([k]) => !ob.steps[k]); ob.owners = Object.fromEntries(left.map(([k], i) => [k, { who: [V.roles[1].name, V.roles[2].name, V.roles[0].name][i % 3], by: V.iso(V.addDays(TODAY, 21 + i * 18)) }])); V.save(); V.log(`Assigned owners and due dates for ${left.length} onboarding steps — ${ob.campus}`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `${left.length} steps assigned with dates before ${V.fmt.date(ob.opening, 'short')}`; } }, secondary: { label: 'Open checklist', run: () => openOnboarding(ob) } } : null,
      nextH[0] ? { tone: 'good', text: `Next holiday: **${nextH[0].n}** on ${V.fmt.date(nextH[0].d, 'day')}.${S.some((s) => bellOf(s.id).winter[0] <= nextH[0].d && bellOf(s.id).winter[0] > V.iso(TODAY)) ? ` ${S.filter((s) => bellOf(s.id).winter[0] <= nextH[0].d && bellOf(s.id).winter[0] > V.iso(TODAY)).map((s) => s.short).join(', ')} close${S.filter((s) => bellOf(s.id).winter[0] <= nextH[0].d && bellOf(s.id).winter[0] > V.iso(TODAY)).length > 1 ? '' : 's'} for winter earlier, on ${V.fmt.date(bellOf(S.find((s) => bellOf(s.id).winter[0] <= nextH[0].d && bellOf(s.id).winter[0] > V.iso(TODAY)).id).winter[0], 'short')}.` : ''}`, action: { label: 'Send the closure notice', icon: 'send', run: () => { const n = V.sum(S, (s) => (stuBy[s.id] || []).length); V.log(`Holiday notice for ${nextH[0].n} sent to ${n} families`, { module: 'settings' }); return `Notice for ${nextH[0].n} sent to ${V.fmt.num(n)} families on WhatsApp and SMS`; } } } : null,
    ].filter(Boolean));

    const totStu = V.sum(S, (s) => (stuBy[s.id] || []).length); const totStaff = V.sum(S, (s) => (staffBy[s.id] || []).length);
    const avgWd = Math.round(V.avg(S, (s) => wd[s.id].n)); const avgDone = Math.round(V.avg(S, (s) => done[s.id]));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: V.isGroup() ? 'Campuses' : 'Campus', value: V.isGroup() ? S.length : S[0].code, sub: V.isGroup() ? `${onb.length} more opening` : `${S[0].type} · est. ${S[0].est}`, icon: 'building' },
      { label: 'Students', value: totStu, sub: V.isGroup() ? 'across the group' : S[0].grades[0] + '–' + S[0].grades[S[0].grades.length - 1], icon: 'cap' },
      { label: 'Staff', value: totStaff, sub: `1 : ${(totStu / Math.max(1, totStaff)).toFixed(1)} staff to students`, icon: 'users' },
      { label: V.isGroup() ? 'Working days (avg)' : 'Working days', value: avgWd, sub: `${avgDone} done · ${avgWd - avgDone} to go`, icon: 'calendar', tone: tight && tight.m < 0 ? 'bad' : null },
      { label: 'Next holiday', value: nextH[0] ? V.fmt.date(nextH[0].d, 'short') : '—', sub: nextH[0] ? nextH[0].n : 'none left this session', icon: 'sun' },
    ])}
      <section class="panel mt" id="st-camp"></section>
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Working days by month', sub: V.isGroup() ? `${sess.label} · every campus` : `${sess.label} · ${S[0].short}`, body: '<div class="chart" id="st-c1"></div>' })}${V.ui.panel({ title: 'Working days this session', sub: 'Against the RTE minimum for each campus', body: '<div id="st-c2"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Bell schedule', sub: 'Assembly, periods and breaks — hover a block for exact times', flush: true, cls: 'st-bells', body: `<div class="list">${S.map((s) => { const b = bellOf(s.id); return `<div class="li"><div class="t"><b>${esc(s.short)}</b><small>${b.periods} × ${b.len} min · ${weekHrs(s.id).toFixed(1).replace('.0', '')} h a week</small><small>${b.satOff === 'All' ? '5-day week' : b.satOff === 'None' ? '6-day week' : '2nd & 4th Saturdays off'}</small></div><div style="flex:1;min-width:0">${bellHtml(b)}</div>${V.ui.btn('Edit', { kind: 'ghost', size: 'xs', icon: 'edit', act: 'st-bell', id: s.id })}</div>`; }).join('')}</div>` })}</div>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Session & holidays', sub: `${V.fmt.date(sess.start)} – ${V.fmt.date(sess.end)}`, right: V.ui.btn('Edit session', { kind: 'ghost', size: 'xs', icon: 'edit', act: 'st-sess' }), flush: true, body: `<div class="list">${nextH.slice(0, 6).map((h) => `<div class="li"><span class="ico ${h.fixed ? '' : 'info'}">${V.icon('calendar', 15)}</span><div class="t"><b>${esc(h.n)}</b><small>${V.fmt.date(h.d, 'day')}${h.sid ? ' · ' + esc(short(h.sid)) + ' only' : h.fixed ? ' · gazetted' : ' · added by school'}</small></div>${h.fixed ? `<span class="muted" style="font-size:12px">${Math.max(0, Math.round((V.parseISO(h.d) - TODAY) / DAY)) ? `in ${plural(Math.round((V.parseISO(h.d) - TODAY) / DAY), 'day')}` : 'today'}</span>` : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'trash', act: 'st-hdel', id: h.d + '|' + h.n, tip: 'Remove' })}</div>`).join('') || V.ui.empty('No holidays left this session', 'sun')}</div>` })}
        ${V.ui.panel({ title: 'New campuses', sub: 'Onboarding before a campus goes live', right: V.ui.btn('Add campus', { kind: 'soft', size: 'xs', icon: 'plus', act: 'st-camp-add' }), flush: true, body: onb.length ? `<div class="list">${onb.map((o) => { const n = OB_STEPS.filter(([k]) => o.steps[k]).length; return `<div class="li clk" data-act="st-ob" data-id="${o.id}"><span class="ico ${o.status === 'Scheduled' ? 'good' : 'warn'}">${V.icon('building', 16)}</span><div class="t"><b>${esc(o.name)}, ${esc(o.campus)}</b><small>${esc(o.city)} · ${esc(o.type)} · ${esc(o.grades)} · opens ${V.fmt.date(o.opening, 'short')}</small><div class="row gap-s" style="margin-top:6px">${V.ui.progress(n, { max: OB_STEPS.length, w: 140, tone: n === OB_STEPS.length ? 'good' : '' })}<small class="muted">${n} of ${OB_STEPS.length} steps</small></div></div>${V.ui.badge(o.status || 'Onboarding', o.status === 'Scheduled' ? 'good' : 'warn')}</div>`; }).join('')}</div>${ob ? `<div class="st-obl">${OB_STEPS.map(([k, l]) => `<div class="li clk" data-act="st-obs" data-id="${ob.id}|${k}"><span class="ico ${ob.steps[k] ? 'good' : ''}">${V.icon(ob.steps[k] ? 'check' : 'dot', 14)}</span><div class="t"><b>${esc(l)}</b></div><small class="muted">${ob.steps[k] ? 'Done' : ob.owners && ob.owners[k] ? `${esc(ob.owners[k].who)} · by ${V.fmt.date(ob.owners[k].by, 'short')}` : 'No owner yet'}</small></div>`).join('')}</div>` : ''}` : V.ui.empty('No campus in the pipeline', 'building') })}</div>
      <div class="mt">${autoPanel(['st-days', 'st-holiday'])}</div>`;

    V.ui.table(pg.body.querySelector('#st-camp'), {
      rows: S.map((s) => Object.assign({ id: s.id, nm: `${s.name}, ${s.campus}`, stu: (stuBy[s.id] || []).length, stf: (staffBy[s.id] || []).length, wd: wd[s.id].n, min: minDays(s.id) }, s)),
      search: 'Search campus, city or principal…', searchKeys: ['nm', 'short', 'city', 'principal', 'state'],
      filters: V.isGroup() ? [{ key: 'state', label: 'All states' }, { key: 'type', label: 'All types' }] : [],
      toolbarRight: V.isGroup() ? '' : V.ui.btn('Group view', { kind: 'ghost', size: 'sm', icon: 'layers', act: 'st-sw', id: 'all' }),
      columns: [
        { key: 'nm', label: 'Campus', sort: true, render: (r) => `<div class="who"><span style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:650;letter-spacing:.02em;background:${r.color};flex:none">${r.code}</span><div style="min-width:0"><b>${esc(r.short)}</b><small>${esc(r.name)} · ${esc(r.city)}</small></div></div>` },
        { key: 'type', label: 'Type', render: (r) => `<span class="nowrap">${esc(r.type)}</span><small class="muted" style="display:block;font-size:12px">${esc(r.grades[0])}–${esc(r.grades[r.grades.length - 1])}</small>` },
        { key: 'affiliation', label: 'Affiliation · UDISE+', render: (r) => `<span class="num">${esc(r.affiliation)}</span><small class="muted nowrap" style="display:block;font-size:12px"> ${esc(r.udise)}</small>` },
        { key: 'principal', label: 'Principal', sort: true, render: (r) => `<span class="nowrap">${esc(r.principal)}</span>` },
        { key: 'stu', label: 'Students', align: 'r', sort: true, render: (r) => `<span class="num">${V.fmt.num(r.stu)}</span><small class="muted nowrap" style="display:block;font-size:12px">${V.fmt.num(r.stf)} staff</small>` },
        { key: 'wd', label: 'Working days', align: 'r', sort: true, render: (r) => `<span class="num" style="color:var(--${r.wd < r.min ? 'bad' : r.wd - r.min < 8 ? 'warn' : 'ink'})">${r.wd}</span><small class="muted" style="display:block;font-size:12px">min ${r.min}</small>` },
        { key: 'x', label: '', w0: true, render: () => V.isGroup() ? V.ui.btn('Open', { kind: 'soft', size: 'xs', icon: 'arrow-right', attrs: 'data-ract="open"', tip: 'Switch to this campus' }) : V.ui.btn('Edit', { kind: 'ghost', size: 'xs', icon: 'edit', attrs: 'data-ract="edit"' }) },
      ],
      actions: { edit: (r) => campusForm(V.schoolOf(r.id)), open: (r) => V.setSchool(r.id) },
      onRow: (r) => campusForm(V.schoolOf(r.id)),
      empty: 'No campus matches',
    });
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(V.parseISO(sess.start).getFullYear(), V.parseISO(sess.start).getMonth() + i, 1); return V.iso(d).slice(0, 7); });
    const ml = months.map((m) => V.MONTHS[+m.slice(5) - 1]);
    if (V.isGroup()) V.chart.line(pg.body.querySelector('#st-c1'), { labels: ml, series: S.map((s) => ({ name: s.short, values: months.map((m) => wd[s.id].per[m] || 0), color: s.color })), height: 230, min: 0, max: 32 });
    else niceBar(pg.body.querySelector('#st-c1'), { labels: ml, series: [{ name: 'Working days', values: months.map((m) => wd[S[0].id].per[m] || 0) }], height: 230 });
    V.chart.hbar(pg.body.querySelector('#st-c2'), { items: S.map((s) => ({ label: s.short, sub: `${done[s.id]} done · min ${minDays(s.id)}`, value: wd[s.id].n, display: `${wd[s.id].n} days`, color: wd[s.id].n < minDays(s.id) ? 'var(--bad)' : wd[s.id].n - minDays(s.id) < 8 ? 'var(--warn)' : 'var(--good)' })), max: 260 });

    V.bind(root, {
      'st-bell': (b) => bellForm(b.dataset.id), 'st-sess': () => sessionForm(), 'st-camp-add': () => campusForm(), 'st-ob': (b) => openOnboarding(V.db.get('campusOnboarding', b.dataset.id)),
      'st-obs': (b) => { const [id, k] = b.dataset.id.split('|'); const o = V.db.get('campusOnboarding', id); if (!o) return; o.steps[k] = !o.steps[k]; V.save(); const l = obSteps().find((x) => x[0] === k)[1]; V.log(`${o.campus} onboarding: “${l}” ${o.steps[k] ? 'done' : 'reopened'}`, { module: 'settings' }); V.toast(`**${l}** ${o.steps[k] ? 'marked done' : 'reopened'} · ${obSteps().filter(([x]) => o.steps[x]).length} of ${obSteps().length} steps`, { tone: o.steps[k] ? 'good' : 'info' }); V.refresh(); },
      'st-hdel': (b) => { const [d, ...n] = b.dataset.id.split('|'); const name = n.join('|'); const c = cfg(); c.holidays = (c.holidays || []).filter((h) => !(h.d === d && h.n === name)); V.save(); V.log(`Removed holiday ${name} (${V.fmt.date(d)})`, { module: 'settings' }); V.toast(`**${name}** removed — working days recounted`, { tone: 'good' }); V.refresh(); },
    });
  }
  const obSteps = () => [['resolution', 'Society resolution', 'the society resolution'], ['noc', 'Land & building NOC', 'the land and building NOC'], ['fire', 'Fire & health certificates', 'fire and health certificates'], ['board', 'CBSE affiliation applied', 'the CBSE affiliation'], ['udise', 'UDISE+ code issued', 'the UDISE+ code'], ['fees', 'Fee structure approved', 'fee approval'], ['staff', 'Core staff hired', 'core hiring'], ['data', 'Data set up in Vidyora', 'data set-up']];
  function openOnboarding(o) {
    if (!o) return;
    const draw = (d) => { const S2 = obSteps(); const n = S2.filter(([k]) => o.steps[k]).length; d.body.innerHTML = `${V.ui.kv([['Campus', `${esc(o.name)}, ${esc(o.campus)}`], ['City', `${esc(o.city)}, ${esc(o.state)}`], ['Type', `${esc(o.type)} · ${esc(o.grades)}`], ['Principal', esc(o.principal || '—')], ['Opens', V.fmt.date(o.opening, 'long')], ['Progress', `${n} of ${S2.length} steps`]])}<h3 style="font-size:14px;font-weight:600;margin:20px 0 6px">Checklist</h3><div class="list st-ck" style="margin:0 -24px">${S2.map(([k, l]) => `<div class="li" data-act="ob-step" data-id="${k}"><span class="ico ${o.steps[k] ? 'good' : ''}">${V.icon(o.steps[k] ? 'check' : 'dot', 15)}</span><div class="t"><b>${esc(l)}</b><small>${o.steps[k] ? 'Done' : o.owners && o.owners[k] ? `${esc(o.owners[k].who)} · by ${V.fmt.date(o.owners[k].by, 'short')}` : 'Open'}</small></div>${V.ui.toggle(!!o.steps[k], 'ob-step', k)}</div>`).join('')}</div>`; };
    const d = V.ui.drawer({ title: `${esc(o.campus)} campus`, sub: 'Onboarding checklist', body: '', actions: [{ label: 'Close', kind: 'ghost' }, { label: o.status === 'Scheduled' ? 'Scheduled to go live' : 'Schedule go-live', icon: 'check', onClick: () => { if (obSteps().some(([k]) => !o.steps[k])) { V.toast(`Finish all ${obSteps().length} steps before scheduling go-live`, { tone: 'warn' }); return false; } o.status = 'Scheduled'; V.save(); V.log(`${o.campus} campus scheduled to go live on ${V.fmt.date(o.opening)}`, { module: 'settings' }); V.notify({ title: `${o.campus} campus scheduled to open`, text: `Goes live with the ${V.fmt.date(o.opening)} session`, icon: 'building', tone: 'good', href: 'settings/general' }); V.toast(`**${o.campus}** goes live on ${V.fmt.date(o.opening, 'short')}`, { tone: 'good' }); V.refresh(); return true; } }] });
    draw(d);
    V.bind(d.el, { 'ob-step': (el) => { const k = el.dataset.id; o.steps[k] = !o.steps[k]; V.save(); V.log(`${o.campus} onboarding: “${obSteps().find((x) => x[0] === k)[1]}” ${o.steps[k] ? 'done' : 'reopened'}`, { module: 'settings' }); draw(d); V.refresh(); } });
  }
  const STATES = ['Delhi', 'Haryana', 'Uttar Pradesh', 'Uttarakhand', 'Rajasthan', 'Punjab', 'Maharashtra', 'Karnataka', 'Madhya Pradesh', 'Gujarat'];
  function campusForm(sc) {
    if (sc) {
      return V.ui.form({
        title: `Edit ${esc(sc.short)} campus`, sub: `${esc(sc.name)}, ${esc(sc.campus)}`,
        voiceSample: `principal Mrs. Kavita Arora, affiliation number ${sc.affiliation}, campus area ${sc.acres} acres`,
        values: { name: sc.name, campus: sc.campus, city: sc.city, principal: sc.principal, affiliation: sc.affiliation, udise: sc.udise, acres: sc.acres, type: sc.type },
        fields: [
          { key: 'name', label: 'School name', required: true, aliases: ['school name', 'naam'] },
          { key: 'campus', label: 'Campus / locality', required: true, aliases: ['campus', 'locality', 'sector', 'area'] },
          { key: 'city', label: 'City', aliases: ['city', 'shahar'] },
          { key: 'type', label: 'Type', type: 'select', options: ['Day', 'Day + Boarding', 'Junior (Nursery–5)'], aliases: ['type', 'boarding', 'day school'] },
          { key: 'principal', label: 'Principal', required: true, aliases: ['principal', 'head', 'pradhanacharya'] },
          { key: 'affiliation', label: 'CBSE affiliation no.', aliases: ['affiliation', 'affiliation number', 'cbse number'] },
          { key: 'udise', label: 'UDISE+ code', aliases: ['udise', 'udise code'] },
          { key: 'acres', label: 'Campus area (acres)', type: 'number', aliases: ['acres', 'area', 'land'] },
        ],
        submitLabel: 'Save campus',
        onSubmit: (v) => { const ch = Object.keys(v).filter((k) => String(v[k]) !== String(sc[k] == null ? '' : sc[k])); V.db.update('schools', sc.id, { name: v.name, campus: v.campus, city: v.city, principal: v.principal, affiliation: v.affiliation, udise: v.udise, acres: +v.acres || sc.acres, type: v.type || sc.type }); V.log(`Updated ${sc.short} campus details${ch.length ? ': ' + ch.join(', ') : ''}`, { module: 'settings', schoolId: sc.id }); V.toast(`**${sc.short}** saved${ch.length ? ` · ${ch.length} field${ch.length > 1 ? 's' : ''} changed` : ''}`, { tone: 'good' }); V.refresh(); },
      });
    }
    return V.ui.form({
      title: 'Add a campus', sub: 'New campuses start in onboarding and go live with a new session',
      voiceSample: 'new campus Aranya Public School in Raj Nagar Extension, Ghaziabad, Uttar Pradesh, day school nursery to 8, opening 1 April 2027, principal Mrs. Shalini Verma',
      values: { name: 'Aranya Public School', type: 'Day', grades: 'Nursery–8', opening: `${new Date().getFullYear() + 1}-04-01`, state: 'Uttar Pradesh' },
      fields: [
        { key: 'name', label: 'School name', required: true, aliases: ['school name', 'naam'] },
        { key: 'campus', label: 'Campus / locality', required: true, aliases: ['campus in', 'in', 'locality', 'sector', 'area'] },
        { key: 'city', label: 'City', required: true, aliases: ['city', 'shahar'] },
        { key: 'state', label: 'State', type: 'select', options: STATES, aliases: ['state', 'rajya'] },
        { key: 'type', label: 'Type', type: 'select', options: ['Day', 'Day + Boarding', 'Junior'], aliases: ['type', 'day school', 'boarding'] },
        { key: 'grades', label: 'Classes', type: 'select', options: ['Nursery–5', 'Nursery–8', 'Nursery–12', '4–12'], aliases: ['classes', 'grades', 'nursery to', 'kaksha'] },
        { key: 'opening', label: 'Opening date', type: 'date', required: true, aliases: ['opening', 'opens', 'from', 'shuru'] },
        { key: 'principal', label: 'Principal (designate)', aliases: ['principal', 'head'] },
      ],
      submitLabel: 'Start onboarding', submitIcon: 'plus',
      onSubmit: (v) => { const rec = V.db.add('campusOnboarding', { name: v.name, campus: v.campus, city: v.city, state: v.state, type: v.type, grades: v.grades, opening: v.opening, principal: v.principal, steps: { resolution: true }, created: V.iso(TODAY) }); V.log(`Started onboarding for a new campus: ${v.name}, ${v.campus} (${v.city})`, { module: 'settings' }); V.notify({ title: `New campus in onboarding — ${v.campus}`, text: `${v.city} · opens ${V.fmt.date(v.opening)}`, icon: 'building', href: 'settings/general' }); V.toast(`**${v.campus}** added to onboarding — 1 of ${obSteps().length} steps done`, { tone: 'good', action: { label: 'Open checklist', run: () => openOnboarding(rec) } }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); else V.go('settings/general'); },
    });
  }
  function bellForm(sid) {
    const b = bellOf(sid); const s = V.schoolOf(sid);
    V.ui.form({
      title: `Bell schedule · ${esc(s.short)}`, sub: 'Changes apply from the next working day; the timetable keeps its period numbers',
      voiceSample: 'first bell 7:50, 8 periods of 40 minutes, lunch 30 minutes after period 5, second and fourth Saturday off',
      values: b,
      fields: [
        { key: 'first', label: 'First bell', type: 'time', required: true, aliases: ['first bell', 'pehli ghanti', 'starts at', 'school starts'] },
        { key: 'assembly', label: 'Assembly (min)', type: 'number', aliases: ['assembly', 'prarthana'] },
        { key: 'periods', label: 'Periods a day', type: 'number', required: true, aliases: ['periods', 'kitne period'] },
        { key: 'len', label: 'Period length (min)', type: 'number', required: true, aliases: ['minutes', 'period length', 'of'] },
        { key: 'short', label: 'Short break (min)', type: 'number', aliases: ['short break', 'recess'] },
        { key: 'shortAfter', label: 'Short break after period', type: 'number', aliases: ['break after'] },
        { key: 'lunch', label: 'Lunch (min)', type: 'number', aliases: ['lunch', 'khana'] },
        { key: 'lunchAfter', label: 'Lunch after period', type: 'number', aliases: ['lunch after', 'after period'] },
        { key: 'satOff', label: 'Saturdays', type: 'select', options: ['None', '2nd & 4th', 'All'], aliases: ['saturday', 'saturdays off', 'shanivar'] },
      ],
      submitLabel: 'Save schedule',
      onSubmit: (v) => { const n = Math.round(+v.periods), len = Math.round(+v.len); if (n < 4 || n > 10 || len < 25 || len > 60) { V.toast('Use 4–10 periods of 25–60 minutes', { tone: 'warn' }); return false; } const p = part('bell'); p[sid] = Object.assign(p[sid] || {}, { first: v.first, assembly: +v.assembly || 0, periods: n, len, short: +v.short || 0, shortAfter: +v.shortAfter || 0, lunch: +v.lunch || 0, lunchAfter: +v.lunchAfter || 0, satOff: v.satOff || b.satOff }); V.save(); const { end } = bellSlots(bellOf(sid)); V.log(`Bell schedule for ${s.short}: ${n} × ${len} min from ${v.first}, last bell ${hhmm(end)}`, { module: 'settings', schoolId: sid }); V.toast(`**${s.short}** now runs ${hhmm(toMin(v.first))} – ${hhmm(end)} · ${weekHrs(sid).toFixed(1).replace('.0', '')} h of teaching a week`, { tone: 'good' }); V.refresh(); },
    });
  }
  function sessionForm() {
    const s = session();
    V.ui.form({
      title: 'Academic session', sub: 'Working days, holidays and fee terms are counted inside these dates',
      voiceSample: 'session 2027-28 from 1 April 2027 to 31 March 2028',
      values: s,
      fields: [
        { key: 'label', label: 'Session', required: true, aliases: ['session', 'year', 'satra'] },
        { key: 'start', label: 'Starts', type: 'date', required: true, aliases: ['from', 'starts', 'start'] },
        { key: 'end', label: 'Ends', type: 'date', required: true, aliases: ['to', 'ends', 'end', 'till'] },
      ],
      submitLabel: 'Save session',
      onSubmit: (v) => { if (v.end <= v.start) { V.toast('The session has to end after it starts', { tone: 'warn' }); return false; } cfg().session = { label: v.label, start: v.start, end: v.end }; V.save(); V.log(`Academic session set to ${v.label} (${V.fmt.date(v.start)} – ${V.fmt.date(v.end)})`, { module: 'settings' }); V.toast(`Session **${v.label}** saved — working days recounted`, { tone: 'good' }); V.refresh(); },
    });
  }
  function holidayForm() {
    V.ui.form({
      title: 'Add a holiday', sub: 'Parents get a reminder 3 days before; working days are recounted at once',
      voiceSample: 'holiday on 14 January for Makar Sankranti for Lucknow',
      values: { sid: '' },
      fields: [
        { key: 'd', label: 'Date', type: 'date', required: true, aliases: ['on', 'date', 'tarikh'] },
        { key: 'n', label: 'Occasion', required: true, aliases: ['for', 'occasion', 'festival', 'tyohar'] },
        { key: 'sid', label: 'Campus', type: 'select', placeholder: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })), aliases: ['campus', 'only', 'school'] },
      ],
      submitLabel: 'Add holiday', submitIcon: 'plus',
      onSubmit: (v) => { const c = cfg(); c.holidays = c.holidays || []; c.holidays.push({ d: v.d, n: v.n, sid: v.sid || undefined }); V.save(); V.log(`Added holiday: ${v.n} on ${V.fmt.date(v.d)}${v.sid ? ` (${short(v.sid)})` : ''}`, { module: 'settings', schoolId: v.sid || null }); V.toast(`**${v.n}** added on ${V.fmt.date(v.d, 'day')}${v.sid ? ` for ${short(v.sid)}` : ' for every campus'}`, { tone: 'good' }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); },
    });
  }

  /* ------------------------------------------------------------ academics */
  function tabAcademics(pg, ctx, root) {
    const P = promo(); const st = studentsIn();
    const board = st.filter((s) => (gnum(s.grade) === 10 || gnum(s.grade) === 12) && s.att < P.minAtt);
    const c58 = st.filter((s) => (gnum(s.grade) === 5 || gnum(s.grade) === 8) && s.score < P.pass);
    const failing = st.filter((s) => gnum(s.grade) >= 3 && s.score < P.pass);
    const graded = st.filter((s) => gnum(s.grade) >= 3);
    const dist = Object.fromEntries(CBSE.map(([g]) => [g, 0])); graded.forEach((s) => { dist[gradeOf(s.score)[0]]++; });
    const alerted = raw().promoAlert; const rem = raw().remedial;
    V.ai.strip(pg.ai, [
      board.length ? { tone: 'warn', text: `**${plural(board.length, 'student')} in classes 10 and 12** ${board.length === 1 ? 'is' : 'are'} below ${P.minAtt}% attendance — CBSE needs ${P.minAtt}% to sit the board exams.${alerted ? ` Parents were alerted ${V.fmt.rel(alerted.at)}.` : board.length === 1 ? ' Full attendance till February still gets them there.' : ' Most can still recover with full attendance till February.'}`, action: alerted ? null : { label: 'Alert parents and class teachers', icon: 'send', run: () => { cfg().promoAlert = { at: Date.now(), n: board.length }; V.save(); V.log(`Board-eligibility attendance alert sent for ${board.length} students (classes 10 and 12)`, { module: 'settings' }); V.notify({ title: `${plural(board.length, 'board student')} below ${P.minAtt}% attendance`, text: 'Parents and class teachers alerted', icon: 'alert', tone: 'warn', href: 'attendance' }); setTimeout(V.refresh, 1300); return `Alerts sent to ${board.length} families and their class teachers`; } }, secondary: { label: 'Attendance', go: 'attendance' } } : { tone: 'good', text: `Every student in classes 10 and 12 is at or above ${P.minAtt}% attendance.` },
      c58.length ? { tone: 'info', text: `**${plural(c58.length, 'student')} in classes 5 and 8** ${c58.length === 1 ? 'is' : 'are'} under ${P.pass}%. Since the 2024 change to the no-detention rule they get a re-exam within ${P.reexam} months before anyone is held back.${rem ? ` Remedial classes planned ${V.fmt.rel(rem.at)}.` : ''}`, action: rem ? null : { label: 'Plan remedial classes', icon: 'sparkles', run: () => { cfg().remedial = { at: Date.now(), n: c58.length }; V.save(); V.log(`Remedial plan drafted for ${c58.length} students in classes 5 and 8 — 2 extra periods a week`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `Draft: 2 extra periods a week for ${c58.length} students, starting ${V.fmt.date(V.addDays(TODAY, 2), 'short')}`; } } } : null,
      !hpcOn('r|parent|mid') ? { tone: 'warn', text: 'Parent feedback is switched **off** in the Middle-stage Holistic Progress Card. The PARAKH card asks for the parent’s view at every stage.', action: { label: 'Switch it on', icon: 'check', run: () => { part('hpc')['r|parent|mid'] = true; V.save(); V.log('HPC: parent feedback switched on for the Middle stage', { module: 'settings' }); setTimeout(V.refresh, 1200); return 'Parent feedback added to the Middle-stage HPC from the next term'; } } } : { tone: 'good', text: `The Holistic Progress Card covers ${DOMAINS.length} domains across ${STAGES.length} stages, with self, peer, teacher and parent voices.` },
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Grading scale', value: 'CBSE 8-point', sub: 'A1–E · grade points 10–4', icon: 'award' },
      { label: 'Pass mark', value: P.pass, suffix: '%', sub: 'per subject, classes 3–12', icon: 'check-circle' },
      { label: 'Minimum attendance', value: P.minAtt, suffix: '%', sub: 'board eligibility', icon: 'clipboard-check' },
      { label: 'Board-eligibility risk', value: board.length, sub: 'classes 10 & 12', icon: 'alert', tone: board.length ? 'warn' : null },
      { label: 'Below pass mark', value: failing.length, sub: `${c58.length} in classes 5 & 8`, icon: 'trending-down' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Grade distribution', sub: `Classes 3–12 · ${V.fmt.num(graded.length)} students on current term average`, body: `<div class="chart" id="st-gd"></div><div class="st-gs">${(() => { const tot = Math.max(1, graded.length); let c = 0; const med = CBSE.find(([g]) => (c += dist[g]) >= tot / 2); const top = V.sum(CBSE.slice(0, 4), ([g]) => dist[g]); return `<div><b>${med ? med[0] : '—'}</b><small>Median grade</small></div><div><b>${Math.round(top / tot * 100)}%</b><small>At B2 or above</small></div><div><b style="color:var(--${failing.length ? 'warn' : 'good'})">${V.fmt.num(failing.length)}</b><small>Below the ${P.pass}% pass mark</small></div>`; })()}</div>` })}
        ${V.ui.panel({ title: 'CBSE grading scale', sub: 'Marks bands for school exams — board results use CBSE’s own scale', flush: true, body: `<table class="tbl"><thead><tr><th>Grade</th><th>Marks</th><th class="r">Points</th><th class="r">Students</th></tr></thead><tbody>${CBSE.map(([g, lo, hi, gp]) => `<tr><td><b style="font-weight:620">${g}</b></td><td class="num">${g === 'E' ? '32 and below' : `${lo}–${hi}`}</td><td class="r num">${gp == null ? '—' : gp}</td><td class="r num">${V.fmt.num(dist[g])}</td></tr>`).join('')}</tbody></table><div class="list"><div class="li"><div class="t"><b>Show grade points on report cards</b><small>Classes 9–12 only</small></div>${V.ui.toggle(acadOpt('gp', true), 'st-acad', 'gp')}</div><div class="li"><div class="t"><b>Descriptive reports up to class 2</b><small>No marks or grades in the foundational stage</small></div>${V.ui.toggle(acadOpt('desc', true), 'st-acad', 'desc')}</div></div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'Promotion rules', sub: 'What decides who moves up — counts are live from current marks and attendance', right: V.ui.btn('Edit rules', { kind: 'soft', size: 'xs', icon: 'edit', act: 'st-promo' }), flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Rule</th><th>Value</th><th>Applies to</th><th class="r">Affects now</th><th>Source</th></tr></thead><tbody>${[
        ['Minimum attendance', `${P.minAtt}%`, 'Classes 10 and 12 (board eligibility)', board.length, 'CBSE examination bye-laws'],
        ['Pass mark per subject', `${P.pass}%`, 'Classes 3–12', failing.length, 'CBSE · school policy'],
        ['Supplementary (compartment) subjects', `Up to ${P.comp}`, 'Classes 10 and 12', null, 'CBSE'],
        ['Re-exam before detention', `Within ${P.reexam} months`, 'Classes 5 and 8', c58.length, 'RTE amendment rules, 2024'],
        ['Hold back after a failed re-exam', P.detain58 ? 'Allowed' : 'No — promote everyone', 'Classes 5 and 8', null, 'RTE amendment rules, 2024'],
        ['Grace marks', P.grace ? `Up to ${P.grace}` : 'None', 'School exams', null, 'School policy'],
      ].map(([a, b, c, d, e]) => `<tr><td><b style="font-weight:560">${a}</b></td><td class="num">${esc(b)}</td><td class="ink2">${c}</td><td class="r num">${d == null ? '<span class="muted">—</span>' : d ? `<b style="font-weight:600;color:var(--warn)">${V.fmt.num(d)}</b>` : '0'}</td><td class="muted">${e}</td></tr>`).join('')}</tbody></table></div>` })}</div>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Holistic Progress Card — domains', sub: 'NEP 2020 · PARAKH card, by stage', flush: true, cls: 'st-mx', body: `<div class="twrap"><table class="tbl"><thead><tr><th>Domain</th>${STAGES.map(([, l, g]) => `<th class="c">${l}<small style="display:block;font-weight:400">${g}</small></th>`).join('')}</tr></thead><tbody>${DOMAINS.map(([k, l]) => `<tr><td>${l}</td>${STAGES.map(([sk]) => `<td class="c">${V.ui.toggle(hpcOn(`d|${k}|${sk}`), 'st-hpc', `d|${k}|${sk}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` })}
        ${V.ui.panel({ title: 'Holistic Progress Card — voices', sub: 'Who contributes to each stage’s card', flush: true, cls: 'st-mx', body: `<div class="twrap"><table class="tbl"><thead><tr><th>Contributor</th>${STAGES.map(([, l]) => `<th class="c">${l}</th>`).join('')}</tr></thead><tbody>${RATERS.map(([k, l]) => `<tr><td>${l}</td>${STAGES.map(([sk]) => `<td class="c">${V.ui.toggle(hpcOn(`r|${k}|${sk}`), 'st-hpc', `r|${k}|${sk}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="muted" style="font-size:12.5px;padding:12px 20px 4px">Self and peer feedback use pictures and emoji in the foundational stage; switch them on only if teachers are trained for it.</p>` })}</div>`;
    niceBar(pg.body.querySelector('#st-gd'), { labels: CBSE.map(([g]) => g), series: [{ name: 'Students', values: CBSE.map(([g]) => dist[g]) }], height: 350 });
    V.bind(root, {
      'st-promo': () => promoForm(),
      'st-acad': (el) => { const k = el.dataset.id; const p = part('acad'); p[k] = !acadOpt(k, true); V.save(); V.log(`Report-card option “${k === 'gp' ? 'grade points' : 'descriptive up to class 2'}” ${p[k] ? 'on' : 'off'}`, { module: 'settings' }); V.toast(`${k === 'gp' ? 'Grade points' : 'Descriptive reports'} ${p[k] ? 'on' : 'off'} for the next report card`, { tone: 'good' }); V.refresh(); },
      'st-hpc': (el) => { const k = el.dataset.id; const p = part('hpc'); p[k] = !hpcOn(k); V.save(); const [t, a, s] = k.split('|'); const lbl = t === 'd' ? DOMAINS.find((x) => x[0] === a)[1] : RATERS.find((x) => x[0] === a)[1]; const stg = STAGES.find((x) => x[0] === s)[1]; V.log(`HPC: ${lbl} ${p[k] ? 'added to' : 'removed from'} the ${stg} stage`, { module: 'settings' }); V.toast(`**${lbl}** ${p[k] ? 'added to' : 'removed from'} the ${stg} card`, { tone: 'good' }); V.refresh(); },
    });
  }
  function promoForm() {
    const P = promo();
    V.ui.form({
      title: 'Promotion rules', sub: 'Board rules stay fixed for classes 10 and 12; the rest is school policy',
      voiceSample: 'minimum attendance 75 percent, pass marks 33, re-exam within 2 months, grace marks 2',
      values: Object.assign({}, P, { detain58: P.detain58 }),
      fields: [
        { key: 'minAtt', label: 'Minimum attendance (%)', type: 'number', required: true, aliases: ['attendance', 'minimum attendance', 'hazri'] },
        { key: 'pass', label: 'Pass mark (%)', type: 'number', required: true, aliases: ['pass marks', 'pass mark', 'passing'] },
        { key: 'comp', label: 'Supplementary subjects allowed', type: 'number', aliases: ['compartment', 'supplementary'] },
        { key: 'reexam', label: 'Re-exam window (months)', type: 'number', aliases: ['re-exam', 'reexam', 'within'] },
        { key: 'grace', label: 'Grace marks', type: 'number', aliases: ['grace', 'grace marks'] },
        { key: 'detain58', label: 'Classes 5 and 8', type: 'checkbox', text: 'Allow holding back after a failed re-exam', aliases: ['detention', 'hold back'] },
      ],
      submitLabel: 'Save rules',
      onSubmit: (v) => { const a = +v.minAtt, p = +v.pass; if (a < 50 || a > 100 || p < 20 || p > 60) { V.toast('Attendance 50–100% and pass mark 20–60%', { tone: 'warn' }); return false; } cfg().promo = { minAtt: a, pass: p, comp: +v.comp || 0, reexam: +v.reexam || 2, grace: +v.grace || 0, detain58: !!v.detain58 }; V.save(); V.log(`Promotion rules updated: attendance ${a}%, pass ${p}%, re-exam within ${+v.reexam || 2} months`, { module: 'settings' }); V.toast('Promotion rules saved — live counts updated', { tone: 'good' }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); },
    });
  }

  /* ---------------------------------------------------------------- roles */
  function tabRoles(pg, ctx, root) {
    const me = V.role(); const mods = navMods(); const mod = (id) => mods.find((m) => m.id === id);
    const R = (id) => V.roles.find((r) => r.id === id);
    const secStu = mod('students') && access(R('security'), mod('students'));
    const accHr = mod('hr') && access(R('accountant'), mod('hr'));
    const accSet = mod('settings') && access(R('accountant'), mod('settings'));
    const rev = raw().accessReview; const revAgo = rev ? Math.floor((Date.now() - rev) / DAY) : 62;
    const setPerm = (roleId, modId, on, why) => { const p = part('perms'); p[roleId] = p[roleId] || {}; p[roleId][modId] = on; V.save(); V.log(`Changed role permissions: ${roleShort(R(roleId))} ${on ? 'can now open' : 'can no longer open'} ${modTitle(modId)}${why ? ' — ' + why : ''}`, { module: 'settings' }); refreshNav(); };
    V.ai.strip(pg.ai, [
      secStu ? { tone: 'warn', text: '**Security Desk** can open the full Students module — parent phone numbers and home addresses included. Gate passes and visitor logs only need Security.', action: { label: 'Remove Students for Security Desk', icon: 'lock', run: () => { setPerm('security', 'students', false, 'least privilege'); setTimeout(V.refresh, 1200); return 'Security Desk keeps Security and Live transport; Students is hidden'; } } } : null,
      accHr ? { tone: 'warn', text: `**Accounts Head** can open People & HR, which holds medical-fitness and police-verification papers. Payroll gives them everything they need for salaries.`, action: { label: 'Keep Payroll, remove People & HR', icon: 'lock', run: () => { setPerm('accountant', 'hr', false, 'salary work moves to Payroll'); setTimeout(V.refresh, 1200); return 'Accounts Head now sees Payroll only in People'; } } } : accSet ? { tone: 'info', text: '**Accounts Head** can open Settings — including this permission matrix and the demo reset.', action: { label: 'Remove Settings for Accounts Head', icon: 'lock', run: () => { setPerm('accountant', 'settings', false); setTimeout(V.refresh, 1200); return 'Settings is now limited to the Chairman and Principal'; } } } : null,
      { tone: revAgo > 45 ? 'warn' : 'good', text: rev ? `Access was last reviewed **${revAgo === 0 ? 'today' : revAgo + ' days ago'}** — ${grants()} module grants across ${V.roles.length} roles.` : `Access hasn’t been reviewed for **${revAgo} days**. DPDP expects children’s data to be open only to people who need it.`, action: revAgo > 0 ? { label: 'Mark reviewed today', icon: 'check', run: () => { cfg().accessReview = Date.now(); V.save(); V.log(`Access review completed — ${grants()} grants across ${V.roles.length} roles`, { module: 'settings' }); setTimeout(V.refresh, 1200); return 'Review recorded in the audit log'; } } : null },
    ].filter(Boolean));
    const sens = V.sum(V.roles, (r) => CAPS.filter(([c]) => V.can(c, r.id)).length);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Signed in as', value: roleShort(me), sub: me.name, icon: 'user' },
      { label: 'Roles', value: V.roles.length, sub: 'switch any time to preview', icon: 'users' },
      { label: 'Module grants', value: grants(), sub: `${mods.length} modules × ${V.roles.length} roles`, icon: 'layers' },
      { label: 'Sensitive permissions', value: sens, sub: 'salaries, health, exports, payments', icon: 'shield' },
      { label: 'Last access review', value: rev ? V.fmt.date(rev, 'short') : `${revAgo} days ago`, sub: 'quarterly rule', icon: 'history', tone: revAgo > 45 ? 'warn' : null },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Current role', sub: 'Switching changes the sidebar, search and AI answers to what that role may see', body: `<div class="st-cur">${V.ui.avatar(me.name, { size: 48 })}<div style="min-width:0;flex:1"><b>${esc(me.name)}</b><span class="muted">${esc(me.label)} · ${me.groups === '*' ? 'every area' : me.groups.map((g) => (V.groups.find((x) => x.id === g) || { label: g }).label).join(', ')}</span></div></div><div class="mt" style="overflow-x:auto">${V.ui.seg(V.roles.map((r) => ({ id: r.id, label: roleShort(r) })), me.id, 'st-role')}</div>${(() => { const mine = mods.filter((m) => access(me, m)); return `<div class="st-rp mt"><div><small>Opens ${mine.length} of ${mods.length} modules</small><div class="st-pv">${V.groups.filter((g) => mods.some((m) => m.group === g.id)).map((g) => { const n = mine.filter((m) => m.group === g.id).length; return `<span class="${n ? 'on' : ''}">${esc(g.label)}${n ? ` ${n}` : ''}</span>`; }).join('')}</div></div><div><small>Sensitive permissions</small><div class="st-pv">${CAPS.map(([c, l]) => `<span class="${V.can(c, me.id) ? 'on' : ''}">${esc(l)}</span>`).join('')}</div></div></div>`; })()}` })}
        ${V.ui.panel({ title: 'Modules each role can open', sub: `Out of ${mods.length}`, body: '<div id="st-rc"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Permission matrix', sub: 'Who can open which module · locked cells keep every role able to reach the dashboard', flush: true, cls: 'st-mx', body: `<div class="twrap"><table class="tbl"><thead><tr><th>Module</th>${V.roles.map((r) => `<th class="c ${r.id === me.id ? 'me' : ''}">${esc(roleShort(r))}</th>`).join('')}</tr></thead><tbody>${V.groups.map((g) => { const ms = mods.filter((m) => m.group === g.id); return ms.length ? `<tr class="gh"><td colspan="${V.roles.length + 1}">${esc(g.label)}</td></tr>${ms.map((m) => `<tr><td><b style="font-weight:540">${esc(modTitle(m.id))}</b></td>${V.roles.map((r) => `<td class="c">${LOCKED(r.id, m.id) ? `<span class="st-lock" data-tip="Always on">${V.icon('lock', 14)}</span>` : V.ui.toggle(access(r, m), 'st-perm', `${r.id}|${m.id}`)}</td>`).join('')}</tr>`).join('')}` : ''; }).join('')}</tbody></table></div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'Sensitive permissions', sub: 'Checked by modules before showing salaries, health notes or exports', flush: true, cls: 'st-mx', body: `<div class="twrap"><table class="tbl"><thead><tr><th>Permission</th>${V.roles.map((r) => `<th class="c ${r.id === me.id ? 'me' : ''}">${esc(roleShort(r))}</th>`).join('')}</tr></thead><tbody>${CAPS.map(([c, l]) => `<tr><td><b style="font-weight:540">${esc(l)}</b></td>${V.roles.map((r) => `<td class="c">${V.ui.toggle(V.can(c, r.id), 'st-cap', `${r.id}|${c}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` })}</div>
      <div class="mt">${autoPanel(['st-access'], 'Keeps access tight without anyone remembering to check')}</div>`;
    V.chart.hbar(pg.body.querySelector('#st-rc'), { items: V.roles.map((r, i) => ({ label: roleShort(r), sub: r.name, value: mods.filter((m) => access(r, m)).length, display: `${mods.filter((m) => access(r, m)).length}`, color: r.id === me.id ? 'var(--brand)' : V.chart.color(i) })), max: mods.length });
    V.bind(root, {
      'st-role': (el) => V.setRole(el.dataset.v),
      'st-perm': (el) => { const [rid, mid] = el.dataset.id.split('|'); const r = R(rid), m = mod(mid); if (!r || !m) return; const on = !access(r, m); const p = part('perms'); p[rid] = p[rid] || {}; if (on === baseAccess(r, m)) delete p[rid][mid]; else p[rid][mid] = on; V.save(); V.log(`Changed role permissions: ${roleShort(r)} ${on ? 'can now open' : 'can no longer open'} ${modTitle(mid)}`, { module: 'settings' }); refreshNav(); V.toast(`**${roleShort(r)}** ${on ? 'can now open' : 'can no longer open'} ${modTitle(mid)}`, { tone: on ? 'good' : 'warn' }); V.refresh(); },
      'st-cap': (el) => { const [rid, c] = el.dataset.id.split('|'); const on = !V.can(c, rid); const p = part('caps'); p[rid] = p[rid] || {}; if (on === (CAP_DEF[rid] || []).includes(c)) delete p[rid][c]; else p[rid][c] = on; V.save(); const l = CAPS.find((x) => x[0] === c)[1]; V.log(`Sensitive permission “${l}” ${on ? 'granted to' : 'removed from'} ${roleShort(R(rid))}`, { module: 'settings' }); if (on && ['export', 'salary', 'health'].includes(c)) V.notify({ title: `${roleShort(R(rid))} can now ${l.toLowerCase()}`, text: `Changed by ${V.role().name}`, icon: 'shield', tone: 'warn', href: 'settings/roles' }); V.toast(`**${l}** ${on ? 'granted to' : 'removed from'} ${roleShort(R(rid))}`, { tone: on ? 'warn' : 'good' }); V.refresh(); },
    });
  }
  function roleMenu() {
    const m = V.ui.modal({ title: 'Switch role', sub: 'Preview Vidyora exactly as each person sees it', size: 'sm', body: `<div class="list" style="margin:0 -24px">${V.roles.map((r) => `<div class="li clk" data-act="rm-pick" data-id="${r.id}">${V.ui.avatar(r.name, { size: 34 })}<div class="t"><b>${esc(r.label)}</b><small>${esc(r.name)}</small></div>${r.id === V.role().id ? V.ui.badge('Current', 'good') : ''}</div>`).join('')}</div>` });
    V.bind(m.el, { 'rm-pick': (el) => { m.close(); if (el.dataset.id !== V.role().id) { V.setRole(el.dataset.id); V.log(`Switched role to ${roleShort(V.role())}`, { module: 'settings' }); } } });
  }

  /* --------------------------------------------------------- integrations */
  function tabIntegrations(pg, ctx, root) {
    const sids = scopeSchools().map((s) => s.id); const dl = dltList();
    const rows = INTEG.map((d) => { const s = integ(d.id); const iss = integIssue(d); return Object.assign({ status: !s.on ? 'Not connected' : iss ? 'Needs attention' : 'Connected', iss, s }, d); });
    const stu = studentsIn().length;
    const bioOff = offlineOf('bio', sids); const rej = dl.filter((t) => t.status === 'Rejected');
    const udise = integ('udise');
    V.ai.strip(pg.ai, [
      bioOff.length && !integ('bio').fallback ? { tone: 'warn', text: `**${bioOff.length} biometric terminal${bioOff.length > 1 ? 's are' : ' is'} offline** (${bioOff.map(([s, n]) => `${short(s)} ${n.toLowerCase()}`).join(', ')}). Staff punching there will show as absent in the payroll LOP import.`, action: { label: 'Switch them to mobile punch', icon: 'phone', run: () => { setInteg('bio', { fallback: Date.now() }); V.log(`Biometric fallback: geo-fenced mobile punch enabled for ${bioOff.length} offline terminals`, { module: 'settings' }); V.notify({ title: 'Mobile punch active for offline terminals', text: bioOff.map(([s, n]) => `${short(s)} · ${n}`).join(', '), icon: 'scan', href: 'settings/integrations' }); setTimeout(V.refresh, 1300); return 'Staff at those points punch from the app inside the campus geo-fence'; } } } : null,
      rej.length ? { tone: 'bad', text: `**${rej.length} DLT template rejected** (${rej.map((t) => t.name).join(', ')}) — the operator needs the registered entity name in the body. Messages on it fall back to WhatsApp only.`, action: { label: 'Fix and resubmit with AI', icon: 'sparkles', run: () => { const o = part('dlt'); rej.forEach((t) => { o[t.name] = { text: t.text.replace(/\s*-\s*Aranya Schools$/, '') + ' - Aranya Schools', status: 'Submitted', submitted: Date.now() }; }); V.save(); V.log(`Resubmitted ${rej.length} DLT template(s) with the entity name added`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `${rej.length} template resubmitted — approval usually takes 1–3 working days`; } } } : null,
      !udise.on ? { tone: 'info', text: `**UDISE+ isn’t connected.** The 2026–27 data capture needs ${V.fmt.num(stu)} student and ${V.fmt.num(V.db.scope('staff').length)} staff records — connecting pre-fills most of the form from Vidyora.`, action: { label: 'Connect UDISE+', icon: 'workflow', run: () => { setInteg('udise', { on: true, lastSync: Date.now() }); V.log('Connected UDISE+ using the campus UDISE codes', { module: 'settings' }); setTimeout(V.refresh, 1200); return 'UDISE+ connected — first sync of school profiles done'; } } } : { tone: 'good', text: `UDISE+ is connected and last synced ${V.fmt.rel(udise.lastSync)}.` },
    ].filter(Boolean));
    const days = Array.from({ length: 7 }, (_, i) => V.addDays(TODAY, i - 6));
    const vol = (ch, d) => { const r = V.seeded(V.hash(ch + V.iso(d) + sids.join())); const f = d.getDay() === 0 ? 0.15 : d.getDay() === 6 ? 0.55 : 1; return Math.round(stu * { SMS: 0.34, WhatsApp: 0.82, Email: 0.09 }[ch] * f * r.float(0.85, 1.18)); };
    const today = ['SMS', 'WhatsApp', 'Email'].map((c) => vol(c, TODAY));
    const onN = rows.filter((r) => r.s.on).length; const devTot = devCount('bio', sids) + devCount('rfid', sids) + devCount('gps', sids) + devCount('cctv', sids); const devOff = offlineOf('bio', sids).length + offlineOf('rfid', sids).length;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Connected', value: `${onN}/${INTEG.length}`, sub: `${rows.filter((r) => r.iss).length} need attention`, icon: 'workflow', tone: rows.some((r) => r.iss) ? 'warn' : null },
      { label: 'Messages today', value: V.sum(today, (x) => x), sub: `SMS ${V.fmt.num(today[0])} · WhatsApp ${V.fmt.num(today[1])}`, icon: 'send' },
      { label: 'Delivery rate', value: '98.4%', sub: 'last 7 days, all channels', icon: 'check-circle' },
      { label: 'Devices online', value: `${devTot - devOff}/${devTot}`, sub: 'biometric, RFID, GPS, CCTV', icon: 'wifi', tone: devOff ? 'warn' : null },
      { label: 'DLT templates', value: dl.filter((t) => t.status === 'Approved').length, sub: `${dl.filter((t) => t.status !== 'Approved').length} pending or rejected`, icon: 'message' },
    ])}
      <section class="panel mt" id="st-int"></section>
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Messages by channel', sub: 'Last 7 days · fee, attendance, transport and circulars', body: '<div class="chart" id="st-ic"></div>' })}${V.ui.panel({ title: 'Devices by campus', sub: 'Online now · offline units in amber', flush: true, cls: 'st-mx', body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th>${[['bio', 'Biometric'], ['rfid', 'RFID'], ['gps', 'GPS'], ['cctv', 'CCTV']].map(([, l]) => `<th class="r">${l}</th>`).join('')}</tr></thead><tbody>${sids.map((sid) => `<tr><td><b style="font-weight:560">${esc(short(sid))}</b></td>${['bio', 'rfid', 'gps', 'cctv'].map((k) => { const n = devCount(k, [sid]); const off = integ(k).on ? offlineOf(k, [sid]).length : n; return `<td class="r num">${off ? `<span style="color:var(--warn);font-weight:600" data-tip="${off} offline">${n - off}/${n}</span>` : n || '<span class="muted">—</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'SMS templates (DLT)', sub: 'Registered with the telecom operator — SMS only goes out on an approved template', right: V.ui.btn('Add template', { kind: 'soft', size: 'xs', icon: 'plus', act: 'st-dlt-add' }), flush: true, body: '<div id="st-dlt"></div>' })}</div>
      <div class="mt">${autoPanel(['st-health'])}</div>`;
    V.ui.table(pg.body.querySelector('#st-int'), {
      rows, search: 'Search integrations…', searchKeys: ['name', 'cat', 'desc'], pageSize: 12,
      filters: [{ key: 'cat', label: 'All categories' }, { key: 'status', label: 'Any status', options: ['Connected', 'Needs attention', 'Not connected'] }],
      columns: [
        { key: 'name', label: 'Integration', sort: true, render: (r) => `<div class="who"><span class="ico" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--panel-2);flex:none">${V.icon(r.icon, 16)}</span><div><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></div></div>` },
        { key: 'status', label: 'Status', sort: true, render: (r) => `${V.ui.badge(r.status, r.status === 'Connected' ? 'good' : r.status === 'Needs attention' ? 'warn' : 'neutral')}${r.iss ? `<small class="muted" style="display:block;font-size:11.5px;margin-top:3px;max-width:220px;white-space:normal">${esc(r.iss)}</small>` : ''}` },
        { key: 'sync', label: 'Last sync', sort: (r) => (r.s.on ? r.s.lastSync : 0), render: (r) => (r.s.on ? `${V.fmt.rel(r.s.lastSync)}${r.s.lastTest ? `<small class="muted" style="display:block;font-size:11.5px">tested ${V.fmt.rel(r.s.lastTest)} · ${r.s.latency} ms</small>` : ''}` : '<span class="muted">—</span>') },
        { key: 'x', label: '', w0: true, render: (r) => `<div class="row gap-s">${V.ui.btn('Test', { kind: 'ghost', size: 'xs', icon: 'zap', attrs: 'data-ract="test"' })}${V.ui.btn('Configure', { kind: 'ghost', size: 'xs', icon: 'sliders', attrs: 'data-ract="cfg"' })}${r.s.on ? V.ui.btn('Disconnect', { kind: 'ghost', size: 'xs', attrs: 'data-ract="conn"' }) : V.ui.btn('Connect', { kind: 'soft', size: 'xs', icon: 'workflow', attrs: 'data-ract="conn"' })}</div>` },
      ],
      actions: { test: (r, el) => testOne(r, el), cfg: (r) => openInteg(r), conn: (r) => toggleConn(r) },
      onRow: (r) => openInteg(r),
    });
    niceBar(pg.body.querySelector('#st-ic'), { labels: days.map((d) => V.DAYS[d.getDay()].slice(0, 3)), stacked: true, series: [{ name: 'WhatsApp', values: days.map((d) => vol('WhatsApp', d)) }, { name: 'SMS', values: days.map((d) => vol('SMS', d)), color: 'var(--s4)' }, { name: 'Email', values: days.map((d) => vol('Email', d)), color: 'var(--s3)' }], height: 230 });
    V.ui.table(pg.body.querySelector('#st-dlt'), {
      rows: dl, search: 'Search DLT templates…', searchKeys: ['name', 'text', 'id'],
      filters: [{ key: 'status', label: 'Any status' }, { key: 'cat', label: 'All categories' }],
      columns: [
        { key: 'name', label: 'Template', sort: true, render: (t) => `<b style="font-weight:560">${esc(t.name)}</b><small class="muted num" style="display:block;font-size:11.5px">${esc(t.id)} · header ARANYA</small>` },
        { key: 'cat', label: 'Category' },
        { key: 'text', label: 'Approved text', render: (t) => `<span class="ink2" style="font-size:12.5px;white-space:normal;display:block;max-width:440px">${esc(t.text).replace(/\{#var#\}/g, '<b style="color:var(--brand);font-weight:560">{#var#}</b>')}</span>` },
        { key: 'status', label: 'Status', sort: true, render: (t) => V.ui.badge(t.status, t.status === 'Approved' ? 'good' : t.status === 'Rejected' ? 'bad' : 'warn') },
        { key: 'x', label: '', w0: true, render: (t) => (t.status === 'Approved' ? V.ui.btn('Send test', { kind: 'ghost', size: 'xs', icon: 'send', attrs: 'data-ract="send"' }) : t.status === 'Rejected' ? V.ui.btn('Resubmit', { kind: 'soft', size: 'xs', icon: 'refresh', attrs: 'data-ract="resub"' }) : V.ui.btn('Check status', { kind: 'ghost', size: 'xs', icon: 'refresh', attrs: 'data-ract="chk"' })) },
      ],
      actions: {
        send: (t) => { V.log(`Sent a test SMS on DLT template “${t.name}” to ${V.role().name}`, { module: 'settings' }); V.toast(`Test SMS for **${t.name}** sent to your registered mobile`, { tone: 'good' }); },
        resub: (t) => { const o = part('dlt'); o[t.name] = Object.assign(o[t.name] || {}, { text: t.text.replace(/\s*-\s*Aranya Schools$/, '') + ' - Aranya Schools', status: 'Submitted', submitted: Date.now() }); if (!t.base) { const n = (cfg().dltNew || []).find((x) => x.name === t.name); if (n) Object.assign(n, o[t.name]); } V.save(); V.log(`Resubmitted DLT template “${t.name}”`, { module: 'settings' }); V.toast(`**${t.name}** resubmitted with the entity name`, { tone: 'good' }); V.refresh(); },
        chk: async (t, el) => { el.classList.add('busy'); await V.ai.think(500, 900); const ok = V.hash(t.name + new Date().getHours()) % 3 !== 0; if (ok) { const o = part('dlt'); o[t.name] = Object.assign(o[t.name] || {}, { status: 'Approved' }); if (!t.base) { const n = (cfg().dltNew || []).find((x) => x.name === t.name); if (n) n.status = 'Approved'; } V.save(); V.log(`DLT template “${t.name}” approved by the operator`, { module: 'settings' }); } V.toast(ok ? `**${t.name}** is approved — live for SMS now` : `**${t.name}** is still with the operator`, { tone: ok ? 'good' : 'info' }); V.refresh(); },
      },
    });
    V.bind(root, { 'st-dlt-add': () => dltForm() });
  }
  async function testOne(r, el) {
    const s = integ(r.id); if (!s.on) { V.toast(`**${r.name}** isn’t connected`, { tone: 'warn' }); return; }
    if (el) { el.classList.add('busy'); el.innerHTML = `${V.icon('refresh', 13)}<span>Testing…</span>`; }
    await V.ai.think(500, 1000); const iss = integIssue(r); const lat = 60 + (V.hash(r.id + Date.now()) % 220);
    setInteg(r.id, { lastTest: Date.now(), latency: lat, lastSync: Date.now() });
    V.log(`Tested ${r.name}: ${iss ? 'reachable with issues — ' + iss : 'OK'} (${lat} ms)`, { module: 'settings' });
    V.toast(iss ? `**${r.name}** answers in ${lat} ms but ${iss}` : `**${r.name}** is healthy · ${lat} ms`, { tone: iss ? 'warn' : 'good' }); V.refresh();
  }
  async function testAll() {
    V.toast('Testing every connected integration…', { tone: 'ai', ms: 1400 }); await V.ai.think(900, 1400);
    const r = healthRun(); part('auto')['st-health'] = { at: Date.now(), eff: `${r.ok} of ${r.on} healthy` }; V.save();
    V.log(`Tested all integrations — ${r.ok} of ${r.on} healthy${r.bad.length ? '; ' + r.bad.join('; ') : ''}`, { module: 'settings' });
    V.toast(r.bad.length ? `${r.ok} of ${r.on} healthy · ${r.bad[0]}` : `All ${r.on} connected integrations are healthy`, { tone: r.bad.length ? 'warn' : 'good' });
    if (V.router.current && V.router.current.id === 'settings') V.refresh();
  }
  function toggleConn(r) {
    const s = integ(r.id);
    const FALL = { pay: 'Parents will only be able to pay at the fee counter.', sms: 'Absence and fee alerts will go on WhatsApp only.', wa: 'Fee reminders and alerts fall back to SMS.', mail: 'Receipts and circulars stop going by e-mail.', bio: 'Staff attendance has to be marked by hand and payroll LOP needs a manual import.', gps: 'Parents lose live bus tracking.', cctv: 'Footage stays on the recorders but leaves the dashboard.', rfid: 'Gate in/out alerts to parents stop.', acct: 'Vouchers have to be posted by hand.', digi: 'Marksheets and TCs stop reaching student lockers.', udise: 'The annual data capture has to be filled by hand.' };
    V.ui.confirm({ title: s.on ? `Disconnect ${r.name}?` : `Connect ${r.name}?`, text: s.on ? FALL[r.id] : `Vidyora will connect with the society’s registered details${r.id === 'udise' ? ' and the UDISE codes of each campus' : ''}.`, yes: s.on ? 'Disconnect' : 'Connect', tone: s.on ? 'danger' : '' }).then((ok) => {
      if (!ok) return; setInteg(r.id, { on: !s.on, lastSync: Date.now() });
      V.log(`${s.on ? 'Disconnected' : 'Connected'} ${r.name}`, { module: 'settings' });
      V.notify({ title: `${r.name} ${s.on ? 'disconnected' : 'connected'}`, text: s.on ? FALL[r.id] : 'First sync completed', icon: s.on ? 'alert' : 'workflow', tone: s.on ? 'warn' : 'good', href: 'settings/integrations' });
      V.toast(`**${r.name}** ${s.on ? 'disconnected' : 'connected'}`, { tone: s.on ? 'warn' : 'good' }); V.refresh();
    });
  }
  function openInteg(r) {
    const s = integ(r.id); const sids = scopeSchools().map((x) => x.id);
    const devRows = ['bio', 'rfid', 'gps', 'cctv'].includes(r.id) ? sids.map((sid) => { const off = offlineOf(r.id, [sid]); const n = devCount(r.id, [sid]); return `<div class="li"><span class="ico ${off.length ? 'warn' : 'good'}">${V.icon(r.icon, 15)}</span><div class="t"><b>${esc(short(sid))}</b><small>${n} ${r.id === 'gps' ? 'trackers' : r.id === 'cctv' ? 'cameras' : 'devices'}${off.length ? ' · ' + off.map(([, x]) => x).join(', ') + ' offline' : ' · all online'}</small></div>${off.length ? V.ui.btn('Restart', { kind: 'soft', size: 'xs', icon: 'refresh', act: 'in-restart', id: sid }) : ''}</div>`; }).join('') : '';
    const extra = r.id === 'sms' ? dltList().map((t) => `<div class="li"><div class="t"><b>${esc(t.name)}</b><small>${esc(t.cat)}</small></div>${V.ui.badge(t.status, t.status === 'Approved' ? 'good' : t.status === 'Rejected' ? 'bad' : 'warn')}</div>`).join('') : r.id === 'wa' ? [['Utility', 14], ['Authentication', 1], ['Marketing', 2]].map(([c, n]) => `<div class="li"><div class="t"><b>${c} templates</b><small>${c === 'Marketing' ? 'Admission open-house invites — billed at the higher marketing rate' : c === 'Utility' ? 'Fees, attendance, transport, results' : 'Parent-app sign-in'}</small></div><span class="num">${n}</span></div>`).join('') : '';
    const d = V.ui.drawer({ title: esc(r.name), sub: esc(r.desc), body: `${V.ui.kv([['Status', s.on ? (integIssue(r) ? V.ui.badge('Needs attention', 'warn') : V.ui.badge('Connected', 'good')) : V.ui.badge('Not connected', 'neutral')], ['Last sync', s.on ? V.fmt.dt(s.lastSync) : '—'], ['Last test', s.lastTest ? `${V.fmt.dt(s.lastTest)} · ${s.latency} ms` : 'Not tested this session'], ['Scope', V.isGroup() ? 'All campuses' : short(sids[0])], ['Credentials', s.on ? 'Stored in the vault · rotated 90 days ago' : '—'], ['Issue', integIssue(r) ? esc(integIssue(r)) : 'None']])}${devRows || extra ? `<h3 style="font-size:14px;font-weight:600;margin:20px 0 6px">${r.id === 'sms' ? 'DLT templates' : r.id === 'wa' ? 'Message templates' : 'By campus'}</h3><div class="list" style="margin:0 -24px">${devRows || extra}</div>` : ''}`, actions: [{ label: 'Test', kind: 'soft', icon: 'zap', onClick: () => { d.close(); testOne(r); } }, { label: 'Sync now', icon: 'refresh', onClick: () => { if (!s.on) { V.toast(`Connect ${r.name} first`, { tone: 'warn' }); return false; } setInteg(r.id, { lastSync: Date.now() }); V.log(`Manual sync: ${r.name}`, { module: 'settings' }); V.toast(`**${r.name}** synced`, { tone: 'good' }); V.refresh(); return true; } }] });
    V.bind(d.el, { 'in-restart': async (el) => { el.classList.add('busy'); await V.ai.think(700, 1200); setInteg(r.id, { fixed: Date.now() }); V.log(`Restarted offline ${r.name.toLowerCase()} at ${short(el.dataset.id)} — back online`, { module: 'settings', schoolId: el.dataset.id }); V.toast(`${r.name} at **${short(el.dataset.id)}** are back online`, { tone: 'good' }); d.close(); V.refresh(); } });
  }
  function dltForm() {
    V.ui.form({
      title: 'New DLT template', sub: 'Registered with the telecom operator before any SMS can use it — variables are written as {#var#}',
      voiceSample: 'template name exam reminder, category service implicit, text Dear Parent, exams for class {#var#} start on {#var#}',
      values: { cat: 'Service implicit' },
      fields: [
        { key: 'name', label: 'Template name', required: true, aliases: ['template name', 'name', 'naam'] },
        { key: 'cat', label: 'Category', type: 'select', options: ['Transactional', 'Service implicit', 'Service explicit', 'Promotional'], aliases: ['category', 'type'] },
        { key: 'text', label: 'Message text', type: 'textarea', required: true, rows: 3, aliases: ['text', 'message', 'sandesh'] },
      ],
      submitLabel: 'Submit for approval', submitIcon: 'send',
      onSubmit: (v) => { let text = v.text.trim(); const fixed = !/Aranya/.test(text); if (fixed) text += ' - Aranya Schools'; const c = cfg(); c.dltNew = c.dltNew || []; c.dltNew.push({ id: '1107' + String(V.hash(v.name + Date.now())).padStart(10, '0').slice(0, 10) + '00001', name: v.name, cat: v.cat || 'Service implicit', text, status: 'Submitted' }); V.save(); V.log(`Submitted DLT template “${v.name}” for operator approval`, { module: 'settings' }); V.toast(`**${v.name}** submitted${fixed ? ' — AI added the entity name the operator requires' : ''}`, { tone: 'good' }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); },
    });
  }

  /* ------------------------------------------------------------------- AI */
  const aiLog = () => {
    const a = V.db.scope('audit', isAI).map((x) => ({ id: x.id, at: x.at, text: x.text, module: x.module, schoolId: x.schoolId, outcome: 'Done', src: 'Action' }));
    const rules = Object.fromEntries(V.db.all('automations').map((r) => [r.id, r]));
    const b = V.db.scope('autoRuns').map((x) => ({ id: x.id, at: x.at, text: `${(rules[x.ruleId] || { name: 'Automation' }).name} — ${x.matched} matched`, module: ((rules[x.ruleId] || {}).area || 'automations').toLowerCase(), schoolId: x.schoolId, outcome: x.outcome === 'Success' ? 'Done' : x.outcome || 'Done', src: 'Automation' }));
    return V.sortBy([...a, ...b], (x) => -x.at);
  };
  const areaOf = (mod) => (AREAS.find((a) => a[4].includes(mod) || (mod && a[1].toLowerCase().startsWith(mod))) || [])[0];
  const TRY = ['Who is on leave at Dehradun today?', 'PF aur ESI kab jama karna hai', 'Is the SMS gateway working?', 'Payroll ka kharcha campus wise dikhao'];
  function tabAI(pg, ctx, root) {
    const A = aiCfg(); const log = aiLog(); const wk = log.filter((x) => x.at > Date.now() - 7 * DAY);
    const per = Object.fromEntries(AREAS.map(([id]) => [id, 0])); log.filter((x) => x.at > Date.now() - 30 * DAY).forEach((x) => { const a = areaOf(x.module); if (a) per[a]++; });
    const appr = AREAS.filter((a) => modeOf(a[0]) === 'approve').map((a) => ({ a, n: 18 + (V.hash('appr' + a[0]) % 27) })).sort((x, y) => y.n - x.n)[0];
    const risky = AREAS.filter((a) => ['payroll', 'marks'].includes(a[0]) && modeOf(a[0]) === 'auto');
    const hours = V.sum(V.db.all('automations'), (r) => r.hoursMonth || 0);
    const redacted = 1100 + (V.hash('red' + V.iso(TODAY).slice(0, 7)) % 600);
    const sample = studentsIn().find((s) => s.phone && s.father) || V.db.all('students')[0];
    const prompt = sample ? `Why did ${sample.name} (${cls(sample)}) drop to ${sample.score}% this term? Her father ${sample.father} (${sample.phone}, ${sample.email}) asked on WhatsApp.` : '';
    V.ai.strip(pg.ai, [
      risky.length ? { tone: 'bad', text: `**${risky.map((a) => a[1]).join(' and ')}** ${risky.length > 1 ? 'are' : 'is'} on Automatic — the AI can change money or results with nobody signing off.`, action: { label: 'Back to Suggest only', icon: 'lock', run: () => { const p = part('ai'); p.autonomy = Object.assign(p.autonomy || {}, Object.fromEntries(risky.map((a) => [a[0], 'suggest']))); V.save(); V.log(`AI autonomy reset to “Suggest only” for ${risky.map((a) => a[1]).join(', ')}`, { module: 'settings' }); setTimeout(V.refresh, 1200); return 'Salaries and marks need a person again'; } } } : appr ? { tone: 'info', text: `**${appr.a[1]}** waited for approval **${appr.n} times** in 30 days and went out unchanged every time. Automatic would save about ${Math.round(appr.n * 4 / 60)} hours a month.`, action: { label: 'Make it automatic', icon: 'zap', run: () => { const p = part('ai'); p.autonomy = Object.assign(p.autonomy || {}, { [appr.a[0]]: 'auto' }); V.save(); V.log(`AI autonomy for ${appr.a[1]} set to Automatic`, { module: 'settings' }); setTimeout(V.refresh, 1200); return `${appr.a[1]} now run on their own — every send stays in the AI log`; } } } : null,
      A.redact ? { tone: 'good', text: `Student-data redaction is on: **${V.fmt.num(redacted)} prompts** this month had names, phone numbers and Aadhaar digits masked before reaching the language model.` } : { tone: 'bad', text: '**Redaction is off** — student names and parent phone numbers leave the school inside AI prompts.', action: { label: 'Switch redaction on', icon: 'shield', run: () => { part('ai').redact = true; V.save(); V.log('AI student-data redaction switched on', { module: 'settings' }); setTimeout(V.refresh, 1200); return 'Names, phones and Aadhaar digits are masked again'; } } },
      { tone: 'info', text: `${esc(A.name)} took **${wk.length} actions** in the last 7 days, about ${Math.round(hours)} hours of work a month across automations. Every action is listed below with the rule behind it.` },
    ].filter(Boolean));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'AI actions (7 days)', value: wk.length, sub: `${wk.filter((x) => x.src === 'Automation').length} by automations`, icon: 'sparkles' },
      { label: 'Hours saved', value: Math.round(hours), suffix: ' h', sub: 'this month', icon: 'clock' },
      { label: 'Areas on automatic', value: `${AREAS.filter((a) => modeOf(a[0]) === 'auto').length}/${AREAS.length}`, sub: `${AREAS.filter((a) => modeOf(a[0]) === 'suggest').length} suggest only`, icon: 'zap' },
      { label: 'Prompts redacted', value: A.redact ? redacted : 0, sub: 'this month', icon: 'shield', tone: A.redact ? null : 'bad' },
      { label: 'Languages', value: A.langs.length, sub: A.langs.join(' · '), icon: 'globe' },
    ])}
      <div class="grid g-12 mt">${V.ui.panel({ title: 'Assistant', sub: 'How it sounds and listens', right: V.ui.btn('Edit', { kind: 'ghost', size: 'xs', icon: 'edit', act: 'st-ai-edit' }), body: `${V.ui.kv([['Name', `<b>${esc(A.name)}</b>`], ['Wake word', `“${esc(A.wake)}”`], ['Languages', A.langs.map(esc).join(', ')], ['Replies in', esc(A.reply)], ['Keep conversations', `${A.keepDays} days`]])}<div class="list" style="margin:12px -20px -8px"><div class="li"><div class="t"><b>Voice commands</b><small>Speak button, sidebar mic and the V shortcut</small></div>${V.ui.toggle(A.voice, 'st-ai-t', 'voice')}</div><div class="li"><div class="t"><b>Redact student data</b><small>Mask names, phones and IDs before any AI call</small></div>${V.ui.toggle(A.redact, 'st-ai-t', 'redact')}</div></div><div class="st-try"><small>Try saying</small>${TRY.map((q) => `<button type="button" data-act="st-try" data-v="${esc(q)}">${V.icon('mic', 13)}<span>${esc(q)}</span></button>`).join('')}</div>` })}
        ${V.ui.panel({ title: 'Autonomy by area', sub: 'What the AI may do without asking', flush: true, body: `<div class="list">${AREAS.map(([id, l, d]) => `<div class="li" data-area="${id}"><div class="t"><b>${esc(l)}</b><small>${esc(d)} · ${per[id]} actions in 30 days</small></div>${V.ui.seg(MODES, modeOf(id), 'st-mode')}</div>`).join('')}</div>` })}</div>
      <div class="grid g2 mt">${V.ui.panel({ title: 'AI actions by area', sub: 'Last 30 days', body: '<div id="st-aic"></div>' })}
        ${V.ui.panel({ title: 'What the model sees', sub: A.redact ? 'Redaction on — sample prompt from live data' : 'Redaction off — this leaves the school as written', body: sample ? `<div class="st-red"><small class="muted" style="display:block;margin-bottom:4px">Typed by a teacher</small>${esc(prompt)}</div><div class="st-red mt-s"><small class="muted" style="display:block;margin-bottom:4px">Sent to the model</small>${A.redact ? esc(V.aiRedact(prompt)).replace(/\[(student|parent|phone|email|aadhaar)([^\]]*)\]/g, '<mark>[$1$2]</mark>') : esc(prompt)}</div>` : V.ui.empty('No student to sample') })}</div>
      <div class="mt">${V.ui.panel({ title: 'AI activity log', sub: 'Every action and automation, with the rule behind it', flush: true, body: '<div id="st-ail"></div>' })}</div>`;
    V.chart.hbar(pg.body.querySelector('#st-aic'), { items: AREAS.map(([id, l], i) => ({ label: l, sub: MODES.find((m) => m.id === modeOf(id)).label, value: per[id], color: V.chart.color(i) })).sort((a, b) => b.value - a.value) });
    V.ui.table(pg.body.querySelector('#st-ail'), {
      rows: log.map((x) => Object.assign({ modLabel: modTitle(x.module), campus: x.schoolId ? short(x.schoolId) : 'Group' }, x)), pageSize: 8, search: 'Search AI activity…', searchKeys: ['text', 'modLabel'],
      filters: [{ key: 'modLabel', label: 'All modules' }, { key: 'src', label: 'Actions & automations' }, ...(V.isGroup() ? [{ key: 'campus', label: 'All campuses' }] : [])],
      columns: [
        { key: 'at', label: 'When', sort: true, render: (x) => `<span class="num">${V.fmt.dt(x.at)}</span>` },
        { key: 'text', label: 'What the AI did', render: (x) => `<span style="white-space:normal">${esc(x.text)}</span>` },
        { key: 'modLabel', label: 'Module' }, { key: 'campus', label: 'Campus' },
        { key: 'outcome', label: 'Outcome', render: (x) => V.ui.badge(x.outcome, x.outcome === 'Done' ? 'good' : x.outcome === 'Failed' ? 'bad' : 'warn') },
      ],
      initialSort: { key: 'at', dir: -1 }, empty: 'No AI activity yet',
    });
    V.bind(root, {
      'st-ai-edit': () => aiForm(),
      'st-try': (el) => { const q = el.dataset.v; V.log(`Tried a sample command in Settings: “${q}”`, { module: 'settings' }); V.toast(`Asking **${esc(aiCfg().name)}** — “${esc(q)}”`, { tone: 'info' }); V.ai.open(q); },
      'st-ai-t': (el) => { const k = el.dataset.id; const p = part('ai'); const on = !aiCfg()[k]; p[k] = on; V.save(); applyLook(); V.log(`AI ${k === 'voice' ? 'voice commands' : 'student-data redaction'} switched ${on ? 'on' : 'off'}`, { module: 'settings' }); if (k === 'redact' && !on) V.notify({ title: 'AI redaction switched off', text: `By ${V.role().name} — student names now reach the model`, icon: 'shield', tone: 'bad', href: 'settings/ai' }); V.toast(`${k === 'voice' ? 'Voice commands' : 'Redaction'} **${on ? 'on' : 'off'}**`, { tone: on ? 'good' : 'warn' }); V.refresh(); },
      'st-mode': (el) => {
        const area = el.closest('[data-area]').dataset.area; const v = el.dataset.v; const a = AREAS.find((x) => x[0] === area);
        const apply = () => { const p = part('ai'); p.autonomy = Object.assign(p.autonomy || {}, { [area]: v }); V.save(); V.log(`AI autonomy for ${a[1]} set to ${MODES.find((m) => m.id === v).label}`, { module: 'settings' }); V.toast(`**${a[1]}** → ${MODES.find((m) => m.id === v).label}`, { tone: v === 'auto' ? 'warn' : 'good' }); V.refresh(); };
        if (v === 'auto' && ['payroll', 'marks'].includes(area)) V.ui.confirm({ title: `Let the AI act on ${a[1].toLowerCase()} by itself?`, text: 'Salary and marks changes would apply without anyone signing off. Every change still lands in the audit log.', yes: 'Make it automatic', tone: 'danger' }).then((ok) => ok && apply());
        else apply();
      },
    });
  }
  function aiForm() {
    const A = aiCfg();
    V.ui.form({
      title: 'Assistant', sub: 'Name and wake word apply to everyone in the group',
      voiceSample: 'call the assistant Saarthi, wake word hey Saarthi, reply in Hindi, keep conversations 30 days',
      values: { name: A.name, wake: A.wake, langs: A.langs, reply: A.reply, keepDays: String(A.keepDays) },
      fields: [
        { key: 'name', label: 'Assistant name', required: true, aliases: ['call the assistant', 'name', 'naam'] },
        { key: 'wake', label: 'Wake word', required: true, aliases: ['wake word', 'wake'] },
        { key: 'langs', label: 'Languages', type: 'chips', options: ['English', 'हिन्दी'], aliases: ['languages', 'bhasha'] },
        { key: 'reply', label: 'Replies in', type: 'select', options: ['Match the speaker', 'English', 'Hindi'], aliases: ['reply in', 'replies in', 'jawab'] },
        { key: 'keepDays', label: 'Keep conversations', type: 'select', options: [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '180', label: '180 days' }], aliases: ['keep conversations', 'keep', 'retain'] },
      ],
      submitLabel: 'Save assistant',
      onSubmit: (v) => { if (!v.langs.length) { V.toast('Keep at least one language', { tone: 'warn' }); return false; } const p = part('ai'); Object.assign(p, { name: v.name.trim(), wake: v.wake.trim(), langs: v.langs, reply: v.reply || 'Match the speaker', keepDays: +v.keepDays || 90 }); V.save(); V.log(`AI assistant settings: name “${p.name}”, wake word “${p.wake}”, ${p.langs.join(' + ')}, keep ${p.keepDays} days`, { module: 'settings' }); V.toast(`Assistant is now **${p.name}** — say “${p.wake}”`, { tone: 'good' }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); },
    });
  }

  /* -------------------------------------------------------------- privacy */
  V.exportFamily = (studentId) => {
    const s = V.db.get('students', studentId); if (!s) return 0;
    const kids = V.db.where('students', (x) => x.phone && x.phone === s.phone); const ids = new Set(kids.map((k) => k.id));
    const records = {};
    Object.keys(V.state.db).forEach((k) => { if (k === 'students' || k === 'audit' || k === 'notifications') return; const arr = V.state.db[k]; if (!Array.isArray(arr)) return; const hit = arr.filter((r) => r && (ids.has(r.studentId) || ids.has(r.sid) || ((k === 'enquiries' || k === 'visitors') && r.phone === s.phone))); if (hit.length) records[k] = hit; });
    const doc = { exportedAt: new Date().toISOString(), dataFiduciary: 'Aranya Education Society', basis: 'Right to access information — Digital Personal Data Protection Act, 2023, section 11', parent: { father: s.father, mother: s.mother, phone: s.phone, email: s.email, address: s.address }, children: kids, consents: Object.fromEntries(kids.map((k) => [k.name, Object.fromEntries(PURPOSES.map(([p, l]) => [l, consentOf(k, p)]))])), records };
    const n = kids.length + V.sum(Object.values(records), (a) => a.length);
    saveFile(`family-data-${String(s.admNo).replace(/\W+/g, '-')}.json`, JSON.stringify(doc, null, 2));
    V.log(`Exported personal data of the ${s.name.split(' ').slice(-1)[0]} family — ${n} records (DPDP access request)`, { module: 'settings', schoolId: s.schoolId });
    return n;
  };
  function tabPrivacy(pg, ctx, root) {
    const st = studentsIn(); const ER = V.db.scope('erasureRequests'); const open = ER.filter((e) => OPEN.includes(e.status));
    const pend = st.filter((s) => vpcOf(s) !== 'Verified'); const near = open.filter((e) => dueIn(e) <= 15);
    const rets = RETAIN.map(retainOf); const dueRet = rets.filter((r) => r.due);
    const rate = (p) => (st.length ? st.filter((s) => consentOf(s, p)).length / st.length : 0);
    V.ai.strip(pg.ai, [
      pend.length ? { tone: raw().vpcSent ? 'info' : 'warn', text: `**${V.fmt.num(pend.length)} students** have no verified parental consent yet. The DPDP Act needs verifiable consent from a parent for anyone under 18.${raw().vpcSent ? ` Links went out ${V.fmt.rel(raw().vpcSent.at)}.` : ''}`, action: raw().vpcSent ? null : { label: 'Send DigiLocker consent links', icon: 'send', run: () => { cfg().vpcSent = { at: Date.now(), n: pend.length }; V.save(); V.log(`Verifiable-consent links (DigiLocker / OTP) sent to ${pend.length} parents`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `Links sent to ${V.fmt.num(pend.length)} parents by WhatsApp and SMS`; } } } : { tone: 'good', text: 'Every student in scope has verified parental consent.' },
      near.length ? { tone: 'bad', text: `**${near.length} erasure request${near.length > 1 ? 's' : ''}** must be answered within ${Math.max(0, Math.min(...near.map(dueIn)))} days — ${near.map((e) => `${e.requester} for ${e.student}`).join(', ')}.`, action: near.some((e) => e.status === 'Verified') ? { label: 'Complete with the AI split', icon: 'sparkles', run: () => { const v = near.filter((e) => e.status === 'Verified'); v.forEach((e) => completeErasure(e, true)); setTimeout(V.refresh, 1300); return `${v.length} completed — consent-based data erased; admission register, TC and fee receipts kept as the law requires`; } } : near.some((e) => e.status === 'Received' && !e.otpSent) ? { label: 'Send verification OTPs', icon: 'send', run: () => { const r = near.filter((e) => e.status === 'Received'); r.forEach((e) => V.db.update('erasureRequests', e.id, { otpSent: Date.now() })); V.log(`Identity OTPs sent for ${r.length} erasure request(s)`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `OTP sent to ${r.length} registered mobile${r.length > 1 ? 's' : ''}`; } } : null } : null,
      dueRet.length ? { tone: 'warn', text: `**${V.fmt.num(V.sum(dueRet, (r) => r.due))} records** are past their retention period — mostly ${dueRet.sort((a, b) => b.due - a.due)[0].label.toLowerCase()}.`, action: { label: 'Purge now', icon: 'trash', run: () => { const n = purge(dueRet.map((r) => r.id)); V.log(`Retention purge: ${n} records deleted or anonymised`, { module: 'settings' }); setTimeout(V.refresh, 1300); return `${V.fmt.num(n)} records purged — logged with the retention rule used`; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Verified parental consent', value: st.length ? `${Math.round(((st.length - pend.length) / st.length) * 1000) / 10}%` : '—', sub: `${V.fmt.num(pend.length)} pending`, icon: 'shield-check' },
      { label: 'Photo consent', value: `${Math.round(rate('photo') * 100)}%`, sub: 'website & social', icon: 'camera' },
      { label: 'Open erasure requests', value: open.length, sub: `${near.length} due within 15 days`, icon: 'trash', tone: near.length ? 'bad' : null },
      { label: 'Past retention', value: V.sum(rets, (r) => r.due), sub: `${dueRet.length} categories`, icon: 'history', tone: dueRet.length ? 'warn' : null },
      { label: 'Data exports (30 days)', value: V.db.scope('audit', (a) => /Exported personal data/.test(a.text) && a.at > Date.now() - 30 * DAY).length, sub: 'right-to-access requests', icon: 'download' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Consent by purpose', sub: `${V.fmt.num(st.length)} students · each purpose is asked separately`, body: '<div id="st-pc"></div>' })}
        ${V.ui.panel({ title: 'Erasure deadlines', sub: 'Open requests · 90-day response window', flush: true, body: open.length ? `<div class="list">${V.sortBy(open, dueIn).map((e) => `<div class="li"><span class="ico ${dueIn(e) <= 15 ? 'bad' : e.status === 'On hold' ? 'warn' : 'info'}">${V.icon('trash', 15)}</span><div class="t"><b>${esc(e.requester)}</b><small>${esc(e.student)} · ${esc(short(e.schoolId))} · ${esc(e.status)}</small></div><b class="num" style="font-weight:600;color:var(--${dueIn(e) <= 15 ? 'bad' : 'ink-2'})">${dueIn(e)} d</b></div>`).join('')}</div>` : V.ui.empty('No open requests', 'check-circle') })}</div>
      ${V.isGroup() ? `<div class="mt">${V.ui.panel({ title: 'Campus comparison', sub: 'Consent and requests by campus', flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Students</th><th class="r">Verified consent</th><th class="r">Photo consent</th><th class="r">AI insights consent</th><th class="r">Open requests</th></tr></thead><tbody>${V.schools().map((sc) => { const l = st.filter((s) => s.schoolId === sc.id); const r2 = (p) => (l.length ? Math.round((l.filter((s) => consentOf(s, p)).length / l.length) * 100) : 0); const v = l.length ? Math.round((l.filter((s) => vpcOf(s) === 'Verified').length / l.length) * 1000) / 10 : 0; return `<tr class="clk" data-act="st-sw" data-id="${sc.id}"><td><b style="font-weight:560">${esc(sc.short)}</b></td><td class="r num">${V.fmt.num(l.length)}</td><td class="r num">${v}%</td><td class="r num">${r2('photo')}%</td><td class="r num">${r2('ai')}%</td><td class="r num">${open.filter((e) => e.schoolId === sc.id).length || '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></div>` })}</div>` : ''}
      <div class="mt">${V.ui.panel({ title: 'Right-to-erasure requests', sub: 'Identity checked by OTP · records the law makes us keep are never erased', right: V.ui.btn('New request', { kind: 'soft', size: 'xs', icon: 'plus', act: 'st-er-new' }), flush: true, body: '<div id="st-er"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Consent records', sub: 'Per student and per purpose · struck-through chips are not consented', flush: true, body: '<div id="st-cr"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Retention periods', sub: 'How long each kind of record is kept before it is deleted or anonymised', flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Records</th><th>Kept for</th><th>Why</th><th class="r">Past period</th><th></th></tr></thead><tbody>${rets.map((r) => `<tr><td><b style="font-weight:540">${esc(r.label)}</b></td><td class="num">${r.keep} ${r.keep === 1 ? r.unit.replace(/s$/, '') : r.unit}</td><td class="muted" style="white-space:normal">${esc(r.basis)}</td><td class="r num">${r.due ? `<b style="color:var(--warn);font-weight:600">${V.fmt.num(r.due)}</b>` : r.purgedAt ? `<small class="muted">purged ${V.fmt.rel(r.purgedAt)}</small>` : '0'}</td><td class="w0"><div class="row gap-s">${r.id === 'ailog' ? '' : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'edit', act: 'st-ret-edit', id: r.id, tip: 'Change period' })}${r.due ? V.ui.btn('Purge', { kind: 'soft', size: 'xs', icon: 'trash', act: 'st-ret-purge', id: r.id }) : ''}</div></td></tr>`).join('')}</tbody></table></div>` })}</div>
      <div class="mt">${autoPanel(['st-retention', 'st-erasure'])}</div>`;
    V.chart.hbar(pg.body.querySelector('#st-pc'), { items: PURPOSES.map(([p, l, b], i) => ({ label: { comm: 'WhatsApp & SMS', photo: 'Photos online', health: 'Health records' }[p] || l, sub: b.split(' — ')[0], value: Math.round(rate(p) * 1000) / 10, display: `${Math.round(rate(p) * 1000) / 10}%`, color: p === 'core' ? 'var(--ink-4)' : V.chart.color(i) })), max: 100 });
    V.ui.table(pg.body.querySelector('#st-er'), {
      rows: ER.map((e) => Object.assign({ campus: short(e.schoolId), left: dueIn(e) }, e)), pageSize: 6, search: 'Search erasure requests…', searchKeys: ['requester', 'student', 'reason'],
      filters: [{ key: 'status', label: 'Any status', options: ['Received', 'Verified', 'On hold', 'Completed', 'Rejected'] }, ...(V.isGroup() ? [{ key: 'campus', label: 'All campuses' }] : [])],
      columns: [
        { key: 'requester', label: 'Right-to-erasure request', render: (e) => `<b style="font-weight:560">${esc(e.requester)}</b> <span class="muted">(${esc(e.rel)}) · ${esc(e.channel)}</span><small class="muted" style="display:block;font-size:12px;white-space:normal;max-width:380px">${esc(e.reason)}</small>` },
        { key: 'student', label: 'Student', render: (e) => `${esc(e.student)}<small class="muted" style="display:block;font-size:12px">${esc(e.campus)}</small>` },
        { key: 'received', label: 'Received', sort: true, render: (e) => `<span class="num">${V.fmt.date(e.received, 'short')}</span><small class="muted" style="display:block;font-size:12px">${OPEN.includes(e.status) ? `${e.left} days left` : `closed ${V.fmt.date(e.closed, 'short')}`}</small>` },
        { key: 'status', label: 'Status', sort: true, render: (e) => `${V.ui.badge(e.status, { Received: 'info', Verified: 'info', 'On hold': 'warn', Completed: 'good', Rejected: 'neutral' }[e.status])}${e.hold || e.note ? `<small class="muted" style="display:block;font-size:11.5px;margin-top:3px;white-space:normal;max-width:240px">${esc(e.hold || e.note)}</small>` : ''}` },
        { key: 'x', label: '', w0: true, render: (e) => `<div class="row gap-s">${e.status === 'Received' ? V.ui.btn('Verify identity', { kind: 'soft', size: 'xs', icon: 'shield-check', attrs: 'data-ract="verify"' }) : e.status === 'Verified' ? V.ui.btn('Complete erasure', { kind: 'soft', size: 'xs', icon: 'trash', attrs: 'data-ract="done"' }) : e.status === 'On hold' ? V.ui.btn('Release hold', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="release"' }) : e.status === 'Completed' ? V.ui.btn('Certificate', { kind: 'ghost', size: 'xs', icon: 'printer', attrs: 'data-ract="cert"' }) : ''}${OPEN.includes(e.status) ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x', attrs: 'data-ract="reject"', tip: 'Reject' }) : ''}</div>` },
      ],
      actions: {
        verify: async (e, el) => { el.classList.add('busy'); await V.ai.think(600, 1000); V.db.update('erasureRequests', e.id, { status: 'Verified', verifiedAt: Date.now() }); V.log(`Identity verified by OTP for erasure request from ${e.requester}`, { module: 'settings', schoolId: e.schoolId }); V.toast(`OTP confirmed — **${e.requester}** verified`, { tone: 'good' }); V.refresh(); },
        done: (e) => completeErasure(V.db.get('erasureRequests', e.id)),
        release: (e) => { V.db.update('erasureRequests', e.id, { status: 'Verified', hold: null }); V.log(`Hold released on erasure request from ${e.requester}`, { module: 'settings', schoolId: e.schoolId }); V.toast('Hold released — ready to complete', { tone: 'good' }); V.refresh(); },
        cert: (e) => V.ui.print(`Erasure confirmation — ${e.student}`, `<h1>Confirmation of erasure</h1><p>Aranya Education Society · ${esc(V.schoolName(e.schoolId))}</p><p>Request from <b>${esc(e.requester)}</b> (${esc(e.rel)}) received on ${V.fmt.date(e.received)} for <b>${esc(e.student)}</b>.</p><p>${esc(e.note || '')}</p><p>Completed on ${V.fmt.date(e.closed)} under section 12 of the Digital Personal Data Protection Act, 2023.</p>`),
        reject: (e) => V.ui.confirm({ title: `Reject the request from ${e.requester}?`, text: 'They are told why, and how to raise it again or complain to the Data Protection Board.', yes: 'Reject request', tone: 'danger' }).then((ok) => { if (!ok) return; V.db.update('erasureRequests', e.id, { status: 'Rejected', closed: V.iso(TODAY), note: 'Rejected after review — reason shared with the parent' }); V.log(`Rejected erasure request from ${e.requester}`, { module: 'settings', schoolId: e.schoolId }); V.toast('Request rejected — parent informed with the reason', { tone: 'info' }); V.refresh(); }),
      },
      initialSort: { key: 'received', dir: -1 }, empty: 'No erasure requests',
    });
    V.ui.table(pg.body.querySelector('#st-cr'), {
      rows: st.map((s) => ({ id: s.id, name: s.name, admNo: s.admNo, cls: cls(s), grade: s.grade, father: s.father, campus: short(s.schoolId), vpc: vpcOf(s), upd: updatedOf(s), _s: s })), pageSize: 8, search: 'Search student, parent or admission no…', searchKeys: ['name', 'father', 'admNo'],
      filters: [...(V.isGroup() ? [{ key: 'campus', label: 'All campuses' }] : []), { key: 'vpc', label: 'Any consent status', options: ['Verified', 'Pending', 'Link sent'] }, { key: 'miss', label: 'Any purpose', options: OPT.map(([p, l]) => ({ value: p, label: `Missing: ${l}` })), test: (r, v) => !consentOf(r._s, v) }],
      columns: [
        { key: 'name', label: 'Consent record', sort: true, render: (r) => `<div class="who">${V.ui.avatar(r.name, { size: 30 })}<div><b>${esc(r.name)}</b><small>${esc(r.cls)} · ${esc(r.campus)} · parent ${esc(r.father || '—')}</small></div></div>` },
        { key: 'vpc', label: 'Parental consent', sort: true, render: (r) => V.ui.badge(r.vpc, r.vpc === 'Verified' ? 'good' : r.vpc === 'Link sent' ? 'info' : 'warn') },
        { key: 'p', label: 'Purposes', render: (r) => `<div class="st-pv">${OPT.map(([p, l]) => `<span class="${consentOf(r._s, p) ? 'on' : ''}" title="${esc(l)}">${esc(l.split(' ')[0].replace('WhatsApp', 'Messages'))}</span>`).join('')}</div>` },
        { key: 'upd', label: 'Updated', sort: true, render: (r) => `<span class="num">${V.fmt.date(r.upd, 'short')}</span>` },
        { key: 'x', label: '', w0: true, render: () => `<div class="row gap-s">${V.ui.btn('Manage', { kind: 'ghost', size: 'xs', icon: 'sliders', attrs: 'data-ract="manage"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'download', attrs: 'data-ract="export"', tip: 'Export family data' })}</div>` },
      ],
      actions: { manage: (r) => openConsent(r._s), export: (r) => { const n = V.exportFamily(r.id); V.toast(`Family data exported — **${n} records** as JSON`, { tone: 'good' }); } },
      onRow: (r) => openConsent(r._s), empty: 'No consent records match',
    });
    V.bind(root, {
      'st-er-new': () => erasureForm(),
      'st-ret-purge': (el) => { const r = retainOf(RETAIN.find((x) => x.id === el.dataset.id)); V.ui.confirm({ title: `Purge ${V.fmt.num(r.due)} records?`, text: `${r.label} older than ${r.keep} ${r.unit} are deleted or anonymised. This can’t be undone; the purge itself is logged.`, yes: 'Purge records', tone: 'danger' }).then((ok) => { if (!ok) return; const n = purge([r.id]); V.log(`Retention purge: ${n} × ${r.label.toLowerCase()}`, { module: 'settings' }); V.toast(`**${V.fmt.num(n)}** ${r.label.toLowerCase()} purged`, { tone: 'good' }); V.refresh(); }); },
      'st-ret-edit': (el) => retainForm(el.dataset.id),
    });
  }
  function completeErasure(e, silent) {
    if (!e) return;
    const go = () => {
      const s = V.db.get('students', e.studentId);
      if (s) { const c = part('consent'); c[s.id] = Object.fromEntries(OPT.map(([p]) => [p, false])); }
      V.db.update('erasureRequests', e.id, { status: 'Completed', closed: V.iso(TODAY), note: 'Erased app account, photos, face template and consent-based records; kept admission register, TC and fee receipts' });
      V.log(`Completed erasure for ${e.student} (request from ${e.requester}) — consent-based data erased, statutory records kept`, { module: 'settings', schoolId: e.schoolId });
      V.notify({ title: `Erasure completed — ${e.student}`, text: `Confirmation sent to ${e.requester}`, icon: 'shield-check', tone: 'good', href: 'settings/privacy', schoolId: e.schoolId });
      if (!silent) { V.toast(`Erasure for **${e.student}** completed — confirmation sent`, { tone: 'good' }); V.refresh(); }
    };
    if (silent) return go();
    V.ui.confirm({ title: `Erase ${e.student}’s data?`, text: 'This can’t be undone.', body: `<div class="list" style="margin:0 -24px"><div class="li"><span class="ico bad">${V.icon('trash', 15)}</span><div class="t"><b>Erased</b><small>Parent-app account, photos, face template, WhatsApp opt-ins, counselling notes based on consent</small></div></div><div class="li"><span class="ico good">${V.icon('lock', 15)}</span><div class="t"><b>Kept, as the law requires</b><small>Admission register entry and TC (board rules) · fee receipts for 8 years (tax law)</small></div></div></div>`, yes: 'Erase now', tone: 'danger' }).then((ok) => ok && go());
  }
  function openConsent(s) {
    const draw = (d) => { const v = vpcOf(s); d.body.innerHTML = `${V.ui.kv([['Student', `${esc(s.name)} · ${esc(cls(s))}`], ['Campus', esc(V.schoolName(s.schoolId))], ['Parents', `${esc(s.father || '—')} · ${esc(s.mother || '—')}`], ['Contact', `${V.fmt.mask(s.phone)} · ${esc(s.email || '—')}`], ['Parental consent', V.ui.badge(v, v === 'Verified' ? 'good' : 'warn')], ['Last updated', V.fmt.date(updatedOf(s))]])}<h3 style="font-size:14px;font-weight:600;margin:20px 0 6px">Purposes</h3><div class="list" style="margin:0 -24px">${PURPOSES.map(([p, l, b]) => `<div class="li"><div class="t"><b>${esc(l)}</b><small>${esc(b)}</small></div>${p === 'core' ? `<span class="st-lock" data-tip="Needed to run the school">${V.icon('lock', 15)}</span>` : V.ui.toggle(consentOf(s, p), 'cs-t', p)}</div>`).join('')}</div>`; };
    const d = V.ui.drawer({ title: `Consent · ${esc(s.name)}`, sub: 'Withdrawing is as easy as giving — changes apply everywhere at once', body: '', actions: [{ label: 'Export family data', kind: 'soft', icon: 'download', onClick: () => { const n = V.exportFamily(s.id); V.toast(`Family data exported — **${n} records**`, { tone: 'good' }); return false; } }, ...(vpcOf(s) !== 'Verified' ? [{ label: 'Mark verified (DigiLocker)', icon: 'shield-check', onClick: () => { part('vpc')[s.id] = Date.now(); V.save(); V.log(`Verifiable parental consent recorded for ${s.name} via DigiLocker`, { module: 'settings', schoolId: s.schoolId }); V.toast(`Consent verified for **${s.name}**`, { tone: 'good' }); V.refresh(); return true; } }] : [{ label: 'Done', kind: 'primary', onClick: () => { V.refresh(); return true; } }])] });
    draw(d);
    V.bind(d.el, { 'cs-t': (el) => { const p = el.dataset.id; const c = part('consent'); c[s.id] = c[s.id] || {}; const on = !consentOf(s, p); c[s.id][p] = on; V.save(); const l = PURPOSES.find((x) => x[0] === p)[1]; V.log(`Consent ${on ? 'given' : 'withdrawn'}: ${l} — ${s.name}`, { module: 'settings', schoolId: s.schoolId }); V.toast(`${l} ${on ? 'allowed' : 'withdrawn'} for **${s.name}**`, { tone: on ? 'good' : 'info' }); draw(d); } });
  }
  function exportPicker() {
    const pool = studentsIn();
    V.ui.form({
      title: 'Export a family’s data', sub: 'Everything Vidyora holds about the family as one JSON file — for a DPDP access request',
      voiceSample: `export data for ${pool[0] ? pool[0].name : 'Aarav Sharma'}`,
      fields: [{ key: 'student', label: 'Any child in the family', required: true, aliases: ['for', 'of', 'student', 'bachcha'] }],
      submitLabel: 'Export JSON', submitIcon: 'download', onOpen: (m) => studentList(m, 'student', pool),
      onSubmit: (v) => { const s = findStudent(v.student, pool); if (!s) { V.toast(`No student called “${v.student}” in this scope`, { tone: 'warn' }); return false; } const n = V.exportFamily(s.id); V.toast(`**${s.name}**’s family — ${n} records exported`, { tone: 'good' }); },
    });
  }
  function erasureForm(pre = {}) {
    const pool = studentsIn();
    V.ui.form({
      title: 'New erasure request', sub: 'Answer within 90 days · identity is verified by OTP to the registered mobile',
      voiceSample: `erasure request from ${pool[0] ? pool[0].father : 'Rakesh Verma'} for ${pool[0] ? pool[0].name : 'Aarav Verma'}, received by email, reason family moving abroad`,
      values: Object.assign({ channel: 'Email', rel: 'Father' }, pre),
      fields: [
        { key: 'requester', label: 'Requested by', required: true, aliases: ['request from', 'from', 'requested by', 'parent'] },
        { key: 'rel', label: 'Relation', type: 'select', options: ['Father', 'Mother', 'Guardian', 'Student (18+)'], aliases: ['relation', 'rishta'] },
        { key: 'student', label: 'Student', required: true, aliases: ['for', 'student', 'child', 'bachcha'] },
        { key: 'channel', label: 'Received by', type: 'select', options: ['Parent app', 'Email', 'Letter', 'In person'], aliases: ['received by', 'by', 'via'] },
        { key: 'reason', label: 'What they asked for', type: 'textarea', rows: 2, aliases: ['reason', 'because', 'wajah'] },
      ],
      submitLabel: 'Log request', submitIcon: 'plus', onOpen: (m) => studentList(m, 'student', pool),
      onSubmit: (v) => { const s = findStudent(v.student, pool); if (!s) { V.toast(`No student called “${v.student}” in this scope`, { tone: 'warn' }); return false; } V.db.add('erasureRequests', { schoolId: s.schoolId, studentId: s.id, student: s.name, requester: v.requester, rel: v.rel || 'Father', channel: v.channel || 'Email', reason: v.reason || 'Delete personal data', status: 'Received', received: V.iso(TODAY) }); V.log(`Erasure request logged from ${v.requester} for ${s.name}`, { module: 'settings', schoolId: s.schoolId }); V.notify({ title: `Erasure request — ${s.name}`, text: `From ${v.requester} · reply by ${V.fmt.date(V.addDays(TODAY, 90), 'short')}`, icon: 'trash', tone: 'warn', href: 'settings/privacy', schoolId: s.schoolId }); V.toast(`Request logged — reply due by **${V.fmt.date(V.addDays(TODAY, 90), 'short')}**`, { tone: 'good' }); if (V.router.current && V.router.current.id === 'settings') V.refresh(); else V.go('settings/privacy'); },
    });
  }
  function retainForm(id) {
    const r = retainOf(RETAIN.find((x) => x.id === id));
    V.ui.form({
      title: `Retention · ${esc(r.label)}`, sub: esc(r.basis), voiceSample: 'keep for 24 months',
      values: { keep: r.keep, unit: r.unit },
      fields: [{ key: 'keep', label: 'Keep for', type: 'number', required: true, aliases: ['keep for', 'keep', 'rakho'] }, { key: 'unit', label: 'Unit', type: 'select', options: ['days', 'months', 'years'], aliases: ['days', 'months', 'years'] }],
      submitLabel: 'Save period',
      onSubmit: (v) => { const k = Math.round(+v.keep); if (k < 1) { V.toast('Enter a period of at least 1', { tone: 'warn' }); return false; } if (id === 'logs' && ((v.unit === 'days' && k < 365) || (v.unit === 'months' && k < 12))) { V.toast('Access logs must be kept at least one year under the DPDP Rules', { tone: 'warn' }); return false; } const p = part('retain'); p[id] = Object.assign(p[id] || {}, { keep: k, unit: v.unit }); V.save(); V.log(`Retention for ${r.label.toLowerCase()} set to ${k} ${v.unit}`, { module: 'settings' }); V.toast(`**${r.label}** kept for ${k} ${v.unit}`, { tone: 'good' }); V.refresh(); },
    });
  }

  /* ---------------------------------------------------------------- audit */
  const SENS = /export|download|permission|role|sign-in|signed in|reset|erasure|disconnect|redaction|purge|salary register/i;
  const auditRows = () => V.db.scope('audit').map((a) => ({ id: a.id, at: a.at, text: a.text, module: a.module, modLabel: modTitle(a.module || 'system'), user: a.user, role: a.role, roleLbl: String(a.role || '').split(' · ')[0], campus: a.schoolId ? short(a.schoolId) : 'Group', schoolId: a.schoolId, sens: !!a.sens || SENS.test(a.text), ai: isAI(a), late: (() => { const h = new Date(a.at).getHours(); return h >= 21 || h < 6; })() }));
  function exportAudit(rows) { csvFile(`audit-log-${V.iso(TODAY)}.csv`, [['When', 'User', 'Role', 'Module', 'Campus', 'Action'], ...rows.map((r) => [new Date(r.at).toISOString(), r.user, r.role, r.modLabel, r.campus, r.text])]); V.log(`Exported audit log (${rows.length} entries, CSV)`, { module: 'settings' }); V.toast(`Audit log exported — ${V.fmt.num(rows.length)} entries`, { tone: 'good' }); }
  function tabAudit(pg, ctx, root) {
    const rows = auditRows(); const now = Date.now();
    const d1 = rows.filter((r) => r.at > now - DAY), d7 = rows.filter((r) => r.at > now - 7 * DAY);
    const lateSens = rows.filter((r) => r.sens && r.late && r.at > now - 14 * DAY && !r.ai);
    const perm7 = d7.filter((r) => /permission|role/i.test(r.text));
    const otp = raw().exportOtp;
    const byUser = V.groupBy(lateSens, (r) => r.user); const topU = Object.entries(byUser).sort((a, b) => b[1].length - a[1].length)[0];
    V.ai.strip(pg.ai, [
      lateSens.length ? { tone: otp ? 'good' : 'warn', text: otp ? `Exports after 8 pm now need an OTP to the Principal (since ${V.fmt.rel(otp)}). **${lateSens.length}** late-night exports happened before that.` : `**${lateSens.length} data export${lateSens.length > 1 ? 's' : ''} after 9 pm** this fortnight${topU ? `, ${topU[1].length} by ${topU[0]}` : ''} — ${lateSens.slice(0, 2).map((r) => r.text.toLowerCase()).join('; ')}.`, action: otp ? null : { label: 'Require OTP for exports after 8 pm', icon: 'lock', run: () => { cfg().exportOtp = Date.now(); V.save(); V.log('Security rule: exports after 8 pm now need an OTP approved by the Principal', { module: 'settings' }); V.notify({ title: 'Late-night exports now need OTP', text: 'Applies to every role from today', icon: 'lock', href: 'settings/audit' }); setTimeout(V.refresh, 1200); return 'Rule active for every role — the next late export will ask for an OTP'; } }, secondary: topU ? { label: 'Show them', run: () => { const inp = pg.body.querySelector('#st-au input[data-t="q"]'); if (inp) { inp.value = 'export'; inp.dispatchEvent(new Event('input', { bubbles: true })); } } } : null } : null,
      { tone: 'info', text: `**${perm7.length} permission change${perm7.length === 1 ? '' : 's'}** in the last 7 days and ${d7.filter((r) => r.sens).length} sensitive actions in all. The Chairman gets these every Monday.`, secondary: { label: 'Roles & access', go: 'settings/roles' } },
      { tone: 'good', text: `${aiCfg().name} AI did **${d7.filter((r) => r.ai).length} of ${d7.length}** logged actions this week (${d7.length ? Math.round((d7.filter((r) => r.ai).length / d7.length) * 100) : 0}%) — each one names the rule that triggered it.` },
    ].filter(Boolean));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Last 24 hours', value: d1.length, sub: `${d1.filter((r) => r.ai).length} by AI`, icon: 'history' },
      { label: 'Last 7 days', value: d7.length, sub: `${new Set(d7.map((r) => r.user)).size} people and the AI`, icon: 'activity' },
      { label: 'Sensitive actions', value: d7.filter((r) => r.sens).length, sub: 'exports, roles, sign-ins · 7 days', icon: 'shield', tone: d7.some((r) => r.sens && r.late) ? 'warn' : null },
      { label: 'After hours', value: rows.filter((r) => r.late && !r.ai && r.at > now - 14 * DAY).length, sub: '9 pm – 6 am · 14 days', icon: 'moon' },
      { label: 'Entries kept', value: rows.length, sub: 'at least one year', icon: 'inbox' },
    ])}
      <section class="panel mt" id="st-au"></section>
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Activity, last 14 days', sub: 'People and AI actions per day', body: '<div class="chart" id="st-a1"></div>' })}${V.ui.panel({ title: 'When things happen', sub: 'Actions by weekday and hour · 30 days', body: '<div id="st-a2"></div><div class="st-gs" id="st-a2s"></div>' })}</div>
      <div class="mt">${autoPanel(['st-digest'])}</div>`;
    const RANGE = [['24h', 'Last 24 hours', DAY], ['7d', 'Last 7 days', 7 * DAY], ['30d', 'Last 30 days', 30 * DAY]];
    V.ui.table(pg.body.querySelector('#st-au'), {
      rows, pageSize: 12, search: 'Search actions, people…', searchKeys: ['text', 'user', 'modLabel'],
      filters: [{ key: 'range', label: 'All time', options: RANGE.map(([v, l]) => ({ value: v, label: l })), test: (r, v) => r.at > now - RANGE.find((x) => x[0] === v)[2] }, { key: 'modLabel', label: 'All modules' }, { key: 'roleLbl', label: 'All roles' }, ...(V.isGroup() ? [{ key: 'campus', label: 'All campuses' }] : []), { key: 'kind', label: 'Everything', options: ['Sensitive', 'By AI', 'By people', 'After hours'], test: (r, v) => (v === 'Sensitive' ? r.sens : v === 'By AI' ? r.ai : v === 'By people' ? !r.ai : r.late) }],
      columns: [
        { key: 'at', label: 'When', sort: true, render: (r) => `<span class="num">${V.fmt.dt(r.at)}</span>${r.late && !r.ai ? '<small style="display:block;font-size:11.5px;color:var(--warn)">after hours</small>' : ''}` },
        { key: 'user', label: 'Who', sort: true, render: (r) => `<div class="who">${r.ai ? '<span class="orb sm" style="flex:none"></span>' : V.ui.avatar(r.user || '?', { size: 28 })}<div><b>${esc(r.user || 'System')}</b><small>${esc(r.roleLbl || '')}</small></div></div>` },
        { key: 'text', label: 'Action', render: (r) => `<span style="white-space:normal">${esc(r.text)}</span>${r.sens ? ` ${V.ui.badge('Sensitive', 'warn', { dot: false })}` : ''}` },
        { key: 'modLabel', label: 'Module', sort: true }, { key: 'campus', label: 'Campus' },
      ],
      onRow: (r) => openAudit(r, rows), initialSort: { key: 'at', dir: -1 }, empty: 'No entries match',
    });
    const days = Array.from({ length: 14 }, (_, i) => V.addDays(TODAY, i - 13));
    const cnt = (d, ai) => rows.filter((r) => r.ai === ai && V.iso(r.at) === V.iso(d)).length;
    niceBar(pg.body.querySelector('#st-a1'), { labels: days.map((d) => `${d.getDate()}`), stacked: true, series: [{ name: 'People', values: days.map((d) => cnt(d, false)) }, { name: `${aiCfg().name} AI`, values: days.map((d) => cnt(d, true)), color: 'var(--s7)' }], height: 230 });
    const hrs = Array.from({ length: 18 }, (_, i) => i + 6); const wdn = [1, 2, 3, 4, 5, 6, 0];
    const m30 = rows.filter((r) => r.at > now - 30 * DAY); const grid = wdn.map((w) => hrs.map((h) => m30.filter((r) => { const d = new Date(r.at); return d.getDay() === w && d.getHours() === h; }).length));
    V.chart.heat(pg.body.querySelector('#st-a2'), { rows: wdn.map((w) => V.DAYS[w].slice(0, 3)), cols: hrs.map((h) => (h % 12 || 12) + (h < 12 ? 'a' : 'p')), value: (ri, ci) => grid[ri][ci] || null, max: Math.max(1, ...grid.flat()), colLabelEvery: 3 });
    { const hk = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`; let bi = 0, bj = 0; grid.forEach((r, i) => r.forEach((v, j) => { if (v > grid[bi][bj]) { bi = i; bj = j; } })); const dayTot = grid.map((r) => V.sum(r, (v) => v)); const di = dayTot.indexOf(Math.max(...dayTot)); const aiN = m30.filter((r) => r.ai).length;
      pg.body.querySelector('#st-a2s').innerHTML = `<div><b>${V.DAYS[wdn[bi]].slice(0, 3)} ${hk(hrs[bj])}</b><small>Busiest hour</small></div><div><b>${V.DAYS[wdn[di]].slice(0, 3)}</b><small>Busiest day</small></div><div><b>${m30.length ? Math.round(aiN / m30.length * 100) : 0}%</b><small>Done by the AI</small></div>`; }
    V.bind(root, { 'st-au-csv': () => exportAudit(rows) });
  }
  function openAudit(r, rows) {
    const near = rows.filter((x) => x.user === r.user && x.id !== r.id && Math.abs(x.at - r.at) < 3 * 3600000).slice(0, 6);
    V.ui.drawer({ title: 'Audit entry', sub: esc(r.text), body: `${V.ui.kv([['When', V.fmt.date(r.at, 'long') + ', ' + V.fmt.time(r.at)], ['Who', `${esc(r.user || 'System')} · ${esc(r.role || '')}`], ['Module', esc(r.modLabel)], ['Campus', esc(r.campus)], ['Kind', [r.ai ? 'AI action' : 'Person', r.sens ? 'sensitive' : '', r.late && !r.ai ? 'after hours' : ''].filter(Boolean).join(' · ')], ['Entry ID', `<span class="num">${esc(r.id)}</span>`], ['Integrity', 'Append-only · cannot be edited or deleted from the app']])}<h3 style="font-size:14px;font-weight:600;margin:20px 0 6px">Same person, within 3 hours</h3>${near.length ? `<div class="list" style="margin:0 -24px">${near.map((x) => `<div class="li"><div class="t"><b style="font-weight:520">${esc(x.text)}</b><small>${V.fmt.dt(x.at)} · ${esc(x.modLabel)}</small></div></div>`).join('')}</div>` : '<p class="muted">Nothing else in that window.</p>'}`, actions: [{ label: 'Close', kind: 'ghost' }] });
  }

  /* ----------------------------------------------------------- appearance */
  function tabAppearance(pg, ctx, root) {
    const l = raw().look || {}; const theme = V.state.ui.theme || 'light'; const dense = l.density === 'compact'; const h = new Date().getHours();
    V.ai.strip(pg.ai, [
      h >= 19 && theme !== 'dark' ? { tone: 'info', text: 'It’s after 7 pm — dark mode is easier on the eyes for evening work.', action: { label: 'Switch to dark', icon: 'moon', run: () => { setTimeout(() => V.setTheme('dark'), 900); return 'Dark mode on'; } } } : null,
      !dense ? { tone: 'info', text: 'Compact density fits about 14 table rows on this screen instead of 10 — handy for the fee and attendance registers.', action: { label: 'Try compact', icon: 'list', run: () => { part('look').density = 'compact'; V.save(); applyLook(); V.log('Display density set to compact', { module: 'settings' }); setTimeout(V.refresh, 900); return 'Compact density on'; } } } : { tone: 'good', text: 'Compact density is on — tables and lists show more rows per screen.' },
    ].filter(Boolean));
    const sw = (id, label, bg, fg, note) => `<button type="button" class="${theme === id ? 'on' : ''}" data-act="st-theme" data-v="${id}"><i style="background:${bg};box-shadow:inset 0 0 0 1px rgba(0,0,0,.06)"><span style="display:block;margin:12px;height:8px;width:46%;border-radius:4px;background:${fg}"></span></i><span><b>${label}</b><small>${theme === id ? 'In use · ' : ''}${note}</small></span></button>`;
    const pv = (() => { const a = studentsIn().filter((s) => s.att != null).sort((x, y) => x.att - y.att); const n = a.length; return n ? [...new Set([0, 0.04, 0.2, 0.45, 0.7, 1].map((f) => a[Math.min(n - 1, Math.floor(f * n))]))] : []; })();
    pg.body.innerHTML = `<div class="grid g-12">${V.ui.panel({ title: 'Theme', sub: 'Applies to this browser', body: `<div class="st-sw">${sw('light', 'Light', '#f4f1ec', '#f04e23', 'warm canvas for daytime')}${sw('dark', 'Dark', '#16161a', '#ff7a45', 'easier on the eyes after dark')}</div>` })}
        ${V.ui.panel({ title: 'Layout', sub: 'Density, motion and language', flush: true, body: `<div class="list"><div class="li"><div class="t"><b>Density</b><small>Row height in tables and lists</small></div>${V.ui.seg([{ id: 'comfortable', label: 'Comfortable' }, { id: 'compact', label: 'Compact' }], dense ? 'compact' : 'comfortable', 'st-dense')}</div><div class="li"><div class="t"><b>Reduce motion</b><small>Turns off counting numbers, slides and fades</small></div>${V.ui.toggle(!!l.motion, 'st-motion')}</div><div class="li"><div class="t"><b>Language</b><small>Menus and AI replies</small></div>${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिन्दी' }], V.state.ui.lang || 'en', 'st-lang')}</div><div class="li"><div class="t"><b>Sidebar groups</b><small>${Object.values(V.state.ui.closed || {}).filter(Boolean).length} collapsed</small></div><div class="row gap-s">${V.ui.btn('Expand all', { kind: 'ghost', size: 'xs', act: 'st-nav', id: 'open' })}${V.ui.btn('Collapse all', { kind: 'ghost', size: 'xs', act: 'st-nav', id: 'close' })}</div></div></div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'Preview', sub: `Live rows from the attendance register · ${dense ? 'compact' : 'comfortable'} density`, flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Student</th><th>Class</th><th class="r">Attendance</th><th>Status</th></tr></thead><tbody>${pv.map((s) => `<tr><td><div class="who">${V.ui.avatar(s.name, { size: 28 })}<div><b>${esc(s.name)}</b><small>${esc(s.admNo)}</small></div></div></td><td>${esc(cls(s))}</td><td class="r num">${s.att}%</td><td>${V.ui.badge(s.att >= 90 ? 'On track' : s.att >= 75 ? 'Watch' : 'Below 75%', s.att >= 90 ? 'good' : s.att >= 75 ? 'info' : 'warn')}</td></tr>`).join('')}</tbody></table></div>` })}</div>`;
    V.bind(root, {
      'st-theme': (el) => { if (el.dataset.v === theme) return; V.setTheme(el.dataset.v); V.log(`Theme set to ${el.dataset.v}`, { module: 'settings' }); },
      'st-dense': (el) => { part('look').density = el.dataset.v; V.save(); applyLook(); V.log(`Display density set to ${el.dataset.v}`, { module: 'settings' }); V.toast(`**${el.dataset.v === 'compact' ? 'Compact' : 'Comfortable'}** density`, { tone: 'good' }); V.refresh(); },
      'st-motion': () => { const p = part('look'); p.motion = !p.motion; V.save(); applyLook(); V.log(`Reduce motion ${p.motion ? 'on' : 'off'}`, { module: 'settings' }); V.toast(`Reduce motion **${p.motion ? 'on' : 'off'}**`, { tone: 'good' }); V.refresh(); },
      'st-lang': (el) => { V.setLang(el.dataset.v); V.log(`Language set to ${el.dataset.v === 'hi' ? 'Hindi' : 'English'}`, { module: 'settings' }); V.toast(el.dataset.v === 'hi' ? 'भाषा: **हिन्दी**' : 'Language: **English**', { tone: 'good' }); V.refresh(); },
      'st-nav': (el) => { V.state.ui.closed = el.dataset.id === 'close' ? Object.fromEntries(V.groups.map((g) => [g.id, true])) : {}; V.save(); refreshNav(); V.toast(el.dataset.id === 'close' ? 'Sidebar groups collapsed' : 'Sidebar groups expanded', { tone: 'good' }); V.refresh(); },
    });
  }

  /* ----------------------------------------------------------------- demo */
  function snapshot() { saveFile(`vidyora-demo-${V.iso(TODAY)}.json`, JSON.stringify(V.state)); V.log('Downloaded a full demo-data snapshot (JSON)', { module: 'settings' }); V.toast('Snapshot downloaded', { tone: 'good' }); }
  function resetDemo() {
    V.ui.confirm({ title: 'Reset all demo data?', text: 'Every change made in this browser — records, settings, the audit log — is replaced by a fresh copy of the demo. This can’t be undone.', body: `<p class="muted" style="font-size:13px">Tip: download a snapshot first if you want to keep this state.</p>`, yes: 'Reset demo data', tone: 'danger' }).then((ok) => { if (!ok) return; V.toast('Resetting demo data…', { tone: 'info' }); setTimeout(() => V.reset(), 400); });
  }
  function tabDemo(pg, ctx, root) {
    const db = V.state.db; const sizes = Object.keys(db).filter((k) => Array.isArray(db[k])).map((k) => ({ id: k, name: k, n: db[k].length, kb: JSON.stringify(db[k]).length / 1024, scoped: db[k].some((r) => r && r.schoolId) ? 'Per campus' : 'Group-wide' }));
    const kvKb = JSON.stringify(V.state.kv).length / 1024; const stored = (localStorage.getItem('vidyora.z') || localStorage.getItem('vidyora') || '').length / 1024;
    const aud = V.db.all('audit').length; const totalKb = V.sum(sizes, (s) => s.kb) + kvKb;
    V.ai.strip(pg.ai, [
      { tone: stored > 3500 ? 'warn' : 'info', text: `The demo keeps **${V.fmt.num(Math.round(stored))} KB** in this browser (compressed from ${Math.round(totalKb / 1024 * 10) / 10} MB) — ${stored > 3500 ? 'getting close to' : 'well inside'} the roughly 5 MB the browser allows.` },
      { tone: 'info', text: `The audit log holds **${V.fmt.num(aud)} entries**. A reset clears it along with everything else.`, action: { label: 'Download the audit log first', icon: 'download', run: () => { exportAudit(auditRows()); return 'Audit log saved as CSV'; } } },
    ]);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Collections', value: sizes.length, sub: `${Object.keys(V.state.kv).length} settings groups`, icon: 'layers' },
      { label: 'Records', value: V.sum(sizes, (s) => s.n), sub: 'across every module', icon: 'inbox' },
      { label: 'Stored size', value: Math.round(stored), suffix: ' KB', sub: 'compressed in this browser', icon: 'download' },
      { label: 'Modules loaded', value: Object.keys(V.modules).length, sub: `${V.roles.length} roles`, icon: 'grid' },
    ])}
      <div class="grid g-12 mt">${V.ui.panel({ title: 'Reset demo data', sub: 'Start again from the original demo', body: `<p class="ink2" style="font-size:13.5px;line-height:1.55;margin:0 0 14px">Clears every record, setting and audit entry saved in this browser, then reloads the fresh demo group: 5 campuses, ${V.fmt.num(V.db.all('students').length)} students and ${V.fmt.num(V.db.all('staff').length)} staff.</p><div class="row gap-s">${V.ui.btn('Reset demo data', { kind: 'danger', icon: 'refresh', act: 'st-reset' })}${V.ui.btn('Download snapshot', { kind: 'ghost', icon: 'download', act: 'st-snap' })}</div><div class="st-obl mt" style="margin-left:-20px;margin-right:-20px">${[['layers', 'Records', `${V.fmt.num(V.sum(Object.values(V.state.db), (c) => (Array.isArray(c) ? c.length : 0)))} records go back to the original demo`], ['sliders', 'Settings', 'Permissions, integrations and AI autonomy return to defaults'], ['history', 'Audit and AI logs', `${V.fmt.num(V.db.all('audit').length)} entries are cleared`], ['sun', 'Theme, language and role', 'Back to light, English and Principal']].map(([i, b, t]) => `<div class="li"><span class="ico">${V.icon(i, 14)}</span><div class="t"><b>${b}</b><small style="white-space:normal">${t}</small></div></div>`).join('')}</div>` })}${V.ui.panel({ title: 'Largest collections', sub: 'Uncompressed size in KB', body: '<div id="st-dc"></div>' })}</div>
      <section class="panel mt" id="st-dt"></section>`;
    V.chart.hbar(pg.body.querySelector('#st-dc'), { items: V.sortBy(sizes, (s) => -s.kb).slice(0, 8).map((s, i) => ({ label: s.name, sub: `${V.fmt.num(s.n)} records`, value: Math.round(s.kb), display: `${V.fmt.num(Math.round(s.kb))} KB`, color: V.chart.color(i) })) });
    V.ui.table(pg.body.querySelector('#st-dt'), {
      rows: sizes, pageSize: 10, search: 'Search collections…', searchKeys: ['name'], filters: [{ key: 'scoped', label: 'Any scope' }],
      columns: [{ key: 'name', label: 'Collection', sort: true, render: (s) => `<b style="font-weight:560" class="num">${esc(s.name)}</b>` }, { key: 'scoped', label: 'Scope' }, { key: 'n', label: 'Records', align: 'r', sort: true, render: (s) => `<span class="num">${V.fmt.num(s.n)}</span>` }, { key: 'kb', label: 'Size', align: 'r', sort: true, render: (s) => `<span class="num">${s.kb < 10 ? s.kb.toFixed(1) : V.fmt.num(s.kb)} KB</span>` }, { key: 'x', label: '', w0: true, render: () => V.ui.btn('JSON', { kind: 'ghost', size: 'xs', icon: 'download', attrs: 'data-ract="dl"' }) }],
      actions: { dl: (s) => { saveFile(`${s.name}.json`, JSON.stringify(db[s.name], null, 1)); V.log(`Downloaded collection “${s.name}” (${s.n} records)`, { module: 'settings' }); V.toast(`**${s.name}** downloaded`, { tone: 'good' }); } },
      initialSort: { key: 'kb', dir: -1 },
    });
    V.bind(root, { 'st-reset': () => resetDemo(), 'st-snap': () => snapshot() });
  }

  /* -------------------------------------------------------------- intents */
  V.ai.intent({ id: 'settings-role', priority: 69,
    match: (t) => { const m = t.match(/\b(?:switch|change|log ?in|sign ?in|login|view|open)(?: my)?(?: role| view)? (?:as|to|into)(?: the| a| an)? (chairman|chairperson|principal|accountant|accounts head|accounts|class teacher|teacher|security desk|security|warden)\b/) || t.match(/\b(chairman|principal|accountant|teacher|security|warden)\b (?:ki tarah|jaise|ke roop mein|wala view)/) || (/\brole\b.*\b(badlo|switch|change)\b|\b(badlo|switch|change)\b.*\brole\b/.test(t) && t.match(/\b(chairman|principal|accountant|teacher|security|warden)\b/)); if (!m) return null; const w = m[1]; return { id: /chair/.test(w) ? 'chairman' : /principal/.test(w) ? 'principal' : /account/.test(w) ? 'accountant' : /teacher/.test(w) ? 'teacher' : /security/.test(w) ? 'security' : 'warden' }; },
    run: (a) => { const r = V.roles.find((x) => x.id === a.id); V.setRole(r.id); V.log(`Switched role to ${roleShort(r)} (voice)`, { module: 'settings' }); return { text: `Now viewing as **${r.label}** — ${r.name}. The sidebar, search and my answers only cover what this role may open.`, hi: `अब आप **${r.label}** (${r.name}) के रूप में देख रहे हैं — साइडबार में सिर्फ़ वही दिखेगा जिसकी अनुमति है।`, actions: [{ label: 'Roles & access', icon: 'shield', go: 'settings/roles' }] }; } });
  const INT_WORDS = [['pay', /payment gateway|upi gateway/], ['sms', /\bsms\b|\bdlt\b/], ['wa', /whatsapp( business)?( api)?/], ['mail', /\bemail\b|\be-mail\b/], ['bio', /biometric|face (machine|attendance)/], ['gps', /gps|tracker/], ['cctv', /cctv|nvr|camera/], ['rfid', /rfid|gate reader/], ['acct', /accounting export/], ['digi', /digilocker|apaar/], ['udise', /udise/]];
  V.ai.intent({ id: 'settings-integration', priority: 63,
    match: (t) => { if (!/\b(status|connected|working|down|offline|online|test|check|sync|integration|integrations|chal raha|band hai)\b/.test(t)) return null; const ids = INT_WORDS.filter(([, re]) => re.test(t)).map(([id]) => id); if (!ids.length && !/\bintegrations?\b/.test(t)) return null; return { ids }; },
    run: (a) => { const L = (a.ids.length ? INTEG.filter((d) => a.ids.includes(d.id)) : INTEG); const bad = L.filter((d) => integ(d.id).on && integIssue(d)); const off = L.filter((d) => !integ(d.id).on);
      return { text: L.length === 1 ? `**${L[0].name}** is ${!integ(L[0].id).on ? '**not connected**' : integIssue(L[0]) ? `connected but ${integIssue(L[0])}` : `**healthy** — last sync ${V.fmt.rel(integ(L[0].id).lastSync)}`}.` : `**${L.length - bad.length - off.length} of ${L.length}** integrations are healthy${bad.length ? `; ${bad.map((d) => d.name).join(', ')} need${bad.length === 1 ? 's' : ''} attention` : ''}${off.length ? `; ${off.map((d) => d.name).join(', ')} not connected` : ''}.`, hi: `${L.length} में से **${L.length - bad.length - off.length}** इंटीग्रेशन ठीक चल रहे हैं${bad.length ? `, ${bad.length} पर ध्यान चाहिए` : ''}।`,
        list: L.slice(0, 7).map((d) => ({ title: d.name, sub: !integ(d.id).on ? 'Not connected' : integIssue(d) || `Healthy · synced ${V.fmt.rel(integ(d.id).lastSync)}`, icon: d.icon, tone: !integ(d.id).on ? null : integIssue(d) ? 'warn' : 'good' })),
        actions: [{ label: L.length === 1 ? `Test ${L[0].name}` : 'Test all now', icon: 'zap', run: () => (L.length === 1 ? testOne(L[0]) : testAll()) }, { label: 'Open integrations', icon: 'workflow', go: 'settings/integrations' }] }; } });
  V.ai.intent({ id: 'settings-erasure', priority: 77,
    match: (t) => { const er = /\b(erase|erasure|right to be forgotten|delete (all )?(my|our|their|his|her|the)( child'?s?)? (data|records))\b/.test(t); const ex = /\b(export|download|copy of)\b.*\b(data|records|information)\b/.test(t); if (!er && !ex) return null; const s = studentsIn().find((x) => t.includes(x.name.toLowerCase())); if (!er && !/\bfamily\b/.test(t) && !s) return null; return { exp: !er, s }; },
    run: (a) => {
      if (a.exp) { if (!a.s) return { text: 'Whose family should I export? Say a child’s full name — for example “export data for the family of Myra Chatterjee”.', hi: 'किस परिवार का डेटा निकालूँ? बच्चे का पूरा नाम बताइए।', actions: [{ label: 'Pick a student', icon: 'download', run: () => exportPicker() }] }; const n = V.exportFamily(a.s.id); return { text: `Exported everything we hold on **${a.s.name}**’s family — **${n} records** in one JSON file, ready to share with the parent.`, hi: `**${a.s.name}** के परिवार का पूरा डेटा (**${n} रिकॉर्ड**) JSON फ़ाइल में डाउनलोड हो गया।`, actions: [{ label: 'Privacy settings', icon: 'shield', go: 'settings/privacy' }] }; }
      const open = V.db.scope('erasureRequests', (e) => OPEN.includes(e.status));
      return { text: `**${open.length} erasure request${open.length === 1 ? '' : 's'}** are open${open.length ? ` — the nearest deadline is in **${Math.min(...open.map(dueIn))} days**` : ''}. Requests are answered within 90 days; statutory records (admission register, TC, fee receipts) are always kept.`, hi: `**${open.length}** डेटा मिटाने के अनुरोध खुले हैं; हर अनुरोध का जवाब 90 दिन में देना होता है।`, list: V.sortBy(open, dueIn).slice(0, 5).map((e) => ({ title: `${e.requester} — ${e.student}`, sub: `${e.status} · ${dueIn(e)} days left · ${short(e.schoolId)}`, icon: 'trash', tone: dueIn(e) <= 15 ? 'bad' : 'warn' })), actions: [{ label: 'Open privacy', icon: 'shield', go: 'settings/privacy' }, { label: 'Log a new request', icon: 'plus', run: () => erasureForm(a.s ? { student: a.s.name, requester: a.s.father } : {}) }] };
    } });
  V.ai.intent({ id: 'settings-audit', priority: 60,
    match: (t) => { if (!/\b(audit|activity log|who (changed|approved|deleted|exported|downloaded|reset|switched)|kisne)\b/.test(t)) return null; const m = Object.values(V.modules).find((x) => x.id !== 'settings' && (t.includes(x.id) || (x.aliases || []).some((al) => al.length > 3 && t.includes(al)))); return { mod: m ? m.id : null, exp: /export|download/.test(t), perm: /permission|role/.test(t) }; },
    run: (a) => { const rows = auditRows().filter((r) => (!a.mod || r.module === a.mod) && (!a.exp || /export|download/i.test(r.text)) && (!a.perm || /permission|role/i.test(r.text))).slice(0, 6);
      return { text: rows.length ? `Latest ${a.exp ? 'exports' : a.perm ? 'permission changes' : 'actions'}${a.mod ? ` in **${modTitle(a.mod)}**` : ''}: **${rows[0].user}** — “${rows[0].text}” (${V.fmt.rel(rows[0].at)}).` : 'Nothing in the audit log matches that.', hi: rows.length ? `सबसे हाल की गतिविधि: **${rows[0].user}** — ${V.fmt.rel(rows[0].at)}।` : 'ऑडिट लॉग में ऐसा कुछ नहीं मिला।', list: rows.map((r) => ({ title: r.text, sub: `${r.user} · ${V.fmt.dt(r.at)} · ${r.campus}`, icon: r.ai ? 'sparkles' : 'history', tone: r.sens ? 'warn' : null })), actions: [{ label: 'Open audit log', icon: 'history', go: 'settings/audit' }] }; } });

  /* ------------------------------------------------------------- register */
  const SECTIONS = [['dark mode', 'appearance'], ['theme', 'appearance'], ['density', 'appearance'], ['permissions', 'roles'], ['roles', 'roles'], ['access', 'roles'], ['dlt', 'integrations'], ['whatsapp', 'integrations'], ['biometric', 'integrations'], ['udise', 'integrations'], ['consent', 'privacy'], ['erasure', 'privacy'], ['retention', 'privacy'], ['dpdp', 'privacy'], ['audit', 'audit'], ['grading', 'academics'], ['hpc', 'academics'], ['promotion', 'academics'], ['holiday', 'general'], ['bell', 'general'], ['period', 'general'], ['session', 'general'], ['campus', 'general'], ['autonomy', 'ai'], ['redact', 'ai'], ['wake word', 'ai'], ['reset', 'demo']];
  V.register({
    id: 'settings', title: 'Settings', group: 'govern', order: 9, icon: 'sliders',
    aliases: ['settings', 'preferences', 'configuration', 'setup', 'admin', 'permissions', 'roles', 'integrations', 'privacy', 'dpdp', 'consent', 'audit log', 'theme', 'session', 'holidays', 'bell schedule', 'grading', 'sms gateway', 'whatsapp api', 'biometric devices', 'udise', 'digilocker', 'reset demo', 'settings badlo', 'vyavastha'],
    badge: () => { const n = integIssues().length + V.db.scope('erasureRequests', (e) => OPEN.includes(e.status) && dueIn(e) <= 15).length; return n || null; },
    seed, render,
    search: (q) => {
      const out = [];
      INTEG.filter((d) => d.name.toLowerCase().includes(q)).slice(0, 3).forEach((d) => out.push({ title: d.name, sub: `Integration · ${integ(d.id).on ? (integIssue(d) || 'healthy') : 'not connected'}`, icon: d.icon, run: () => { V.go('settings/integrations'); setTimeout(() => openInteg(Object.assign({}, d)), 150); } }));
      SECTIONS.filter(([k]) => k.includes(q) || q.includes(k)).slice(0, 2).forEach(([k, tab]) => out.push({ title: `Settings · ${TABS.find((t) => t[0] === tab)[1]}`, sub: `Where “${k}” is set`, icon: 'sliders', run: () => V.go('settings/' + tab) }));
      V.db.scope('erasureRequests', (e) => e.requester.toLowerCase().includes(q) || e.student.toLowerCase().includes(q)).slice(0, 2).forEach((e) => out.push({ title: `Erasure request — ${e.student}`, sub: `${e.requester} · ${e.status}`, icon: 'trash', run: () => V.go('settings/privacy') }));
      V.db.all('campusOnboarding').filter((o) => o.campus.toLowerCase().includes(q)).forEach((o) => out.push({ title: `${o.campus} campus`, sub: `Onboarding · opens ${V.fmt.date(o.opening, 'short')}`, icon: 'building', run: () => { V.go('settings/general'); setTimeout(() => openOnboarding(o), 150); } }));
      return out;
    },
    quick: [{ label: 'Add campus', icon: 'building', run: () => campusForm() }, { label: 'Switch role', icon: 'user', run: () => roleMenu() }, { label: 'Test all integrations', icon: 'zap', run: () => testAll() }, { label: 'Export a family’s data', icon: 'download', run: () => exportPicker() }, { label: 'Log an erasure request', icon: 'trash', run: () => erasureForm() }],
  });
})();

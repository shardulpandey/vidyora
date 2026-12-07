/* People & HR — staff directory, leave, recruitment, CPD, appraisal, child-safety compliance.
   Shared: V.openStaff(id, tab?), V.staffProfile(s), V.staffAppraisal(s), V.hrLeaves(), V.applyLeave(staff?, onDone), V.candidateForm(prefill?) */
(function () {
  'use strict';
  const V = window.V;
  const esc = V.esc;

  /* ------------------------------------------------------------ constants */
  const TODAY = { P: ['Present', 'good'], A: ['Absent', 'bad'], Leave: ['On leave', 'warn'], OD: ['On duty', 'info'] };
  const VER = { Verified: 'good', Pending: 'warn', Expired: 'bad' };
  const TEACH = ['PRT', 'TGT', 'PGT', 'NTT'];
  const CONTACT = ['Driver', 'Bus Attendant', 'Security Guard', 'Housekeeping', 'Warden', 'Mess Staff', 'Electrician', 'Nurse'];
  const MED = ['Driver', 'Bus Attendant', 'Mess Staff', 'Warden', 'Nurse', 'Housekeeping'];
  const ENT = { cl: 10, el: 30, sl: 10 };
  const TARGET = 50;
  const STAGES = [{ id: 'applied', label: 'Applied' }, { id: 'screened', label: 'Screened' }, { id: 'demo', label: 'Demo class' }, { id: 'interview', label: 'Interview' }, { id: 'offer', label: 'Offer' }, { id: 'joined', label: 'Joined' }];
  const KRAS = [['Teaching & learning', 30], ['Student outcomes', 25], ['Professional growth', 10], ['Parent & student feedback', 15], ['Co-curricular & school life', 10], ['Punctuality & conduct', 10]];
  const COURSE = {
    'Teaching & learning': 'Competency-based teaching & questioning',
    'Student outcomes': 'Assessment for learning & remedial planning',
    'Professional growth': 'Action research in the classroom',
    'Parent & student feedback': 'Parent communication & the PTM playbook',
    'Co-curricular & school life': 'Art-integrated & experiential learning',
    'Punctuality & conduct': 'Classroom routines & time management',
  };
  const LEAVE_TYPES = ['Casual', 'Earned', 'Medical', 'Duty leave', 'Compensatory off', 'Maternity'];
  const REASONS = ['Family function', 'Medical appointment', 'Personal work', 'Child unwell', 'Out-of-station travel', 'Wedding in family', 'Viral fever', 'Property registration'];
  const BANDS = { PGT: [72000, 112000], TGT: [55000, 82000], PRT: [42000, 62000], NTT: [36000, 48000], Warden: [38000, 52000], Counsellor: [52000, 72000], Coordinator: [95000, 128000] };
  const ALL_ROLES = ['Principal', 'Vice Principal', 'Coordinator', 'PGT', 'TGT', 'PRT', 'NTT', 'Special Educator', 'Counsellor', 'Accountant', 'Admin Officer', 'Nurse', 'Librarian', 'Lab Assistant', 'IT Administrator', 'Estate Manager', 'Electrician', 'Housekeeping', 'Security Guard', 'Driver', 'Bus Attendant', 'Warden', 'Mess Staff'];
  const SUBJECTS = ['English', 'Hindi', 'Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'Social Science', 'History', 'Geography', 'Economics', 'Accountancy', 'Business Studies', 'Computer Science', 'Sanskrit', 'Political Science', 'Psychology', 'Art', 'Music', 'Physical Education', 'EVS', 'French', 'Pre-primary'];

  /* -------------------------------------------------------------- helpers */
  const plain = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/i, '');
  const firstName = (n) => plain(n).split(' ')[0];
  const isTeacher = (s) => TEACH.includes(s.role);
  const yrsSince = (iso) => Math.max(0, (V.today - V.parseISO(iso)) / 3.15576e10);
  const sessFrac = () => V.clamp(V.daysBetween(V.sessionStart, V.today) / 365, 0.05, 1);
  const proRata = () => Math.round(TARGET * sessFrac());
  const short = (id) => (V.schoolOf(id) || {}).short || '';
  const ptrOf = (sid) => { const t = V.db.where('staff', (s) => isTeacher(s) && (!sid || s.schoolId === sid)).length; const n = V.db.where('students', (x) => x.status === 'Active' && (!sid || x.schoolId === sid)).length; return t ? n / t : 0; };
  const cpdState = (h) => (h >= TARGET ? ['Complete', 'good'] : h >= proRata() ? ['On track', 'info'] : h >= proRata() * 0.6 ? ['Behind', 'warn'] : ['Critical', 'bad']);
  const scopeStaff = (fn) => V.db.scope('staff', fn);
  const rolePl = (r, n) => (r === 'Housekeeping' ? 'housekeeping staff' : /staff$/i.test(r) ? r.toLowerCase() : r.toLowerCase() + (n === 1 ? '' : 's'));
  const fmtD = (iso) => V.fmt.date(iso, 'short');
  const roleLine = (s) => `${s.role}${s.subject && s.subject !== s.role ? ' · ' + s.subject : ''}`;
  const autoKv = () => V.kv('peopleAuto', {});
  /** Bar chart with round-number gridlines (core's 4-tick default lands on 12.5 / 37.5 steps). */
  const niceStep = (x) => { const p = Math.pow(10, Math.floor(Math.log10(x))); return [1, 2, 2.5, 5, 10].some((k) => Math.abs(x - k * p) < 1e-9); };
  const bar = (el, cfg) => {
    if (!cfg.max) { const n = cfg.labels.length; const vals = cfg.stacked ? Array.from({ length: n }, (_, i) => V.sum(cfg.series, (x) => x.values[i] || 0)) : cfg.series.flatMap((x) => x.values); const raw = Math.max(1, Math.max(...vals) * 1.05) / 4; const p = Math.pow(10, Math.floor(Math.log10(raw))); const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw); cfg.max = step * 4; cfg.yTicks = 4; }
    else if (!cfg.yTicks) cfg.yTicks = [4, 5, 3, 6].find((t) => niceStep(cfg.max / t)) || 4;
    return V.chart.bar(el, cfg);
  };
  V.css('hr', `
    .hr-cal{overflow-x:auto}.hr-cal table{border-collapse:separate;border-spacing:3px;width:100%;font-size:12.5px}
    .hr-cal th{font-weight:520;color:var(--ink-3);font-size:11px;text-align:center;padding:2px 0 4px;white-space:nowrap;line-height:1.25}
    .hr-cal th.td{color:var(--brand-ink);font-weight:650}.hr-cal th small{display:block;font-size:10.5px;color:var(--ink-4)}
    .hr-cal td.nm{white-space:nowrap;padding:0 12px 0 0;width:210px;max-width:210px;overflow:hidden;text-overflow:ellipsis}
    .hr-cal td.nm button{text-align:left;max-width:200px}.hr-cal td.nm b{font-weight:560;font-size:13px;display:block;overflow:hidden;text-overflow:ellipsis}.hr-cal td.nm small{display:block;color:var(--ink-3);font-size:11.5px;overflow:hidden;text-overflow:ellipsis}
    .hr-cal td.c{height:32px;min-width:26px;border-radius:7px;background:var(--panel-2)}
    .hr-cal td.c.ap{background:var(--s1)}.hr-cal td.c.pe{background:repeating-linear-gradient(135deg,var(--s4) 0 5px,color-mix(in srgb,var(--s4) 55%,transparent) 5px 10px)}
    .hr-cal td.c.ho{background:transparent;box-shadow:inset 0 0 0 1px var(--line)}.hr-cal td.c.tdc{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--brand) 55%,transparent)}
    .hr-leg{display:flex;gap:14px;font-size:12px;color:var(--ink-2);flex-wrap:wrap}.hr-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
    .hr-ws .d{width:48px;height:52px;border-radius:13px;background:var(--panel-2);display:grid;place-content:center;text-align:center;line-height:1.05;flex:none}
    .hr-ws .d b{font-size:18px;font-weight:650}.hr-ws .d small{font-size:11px;color:var(--ink-3)}
    .hr-ws .d.past{opacity:.55}
    .hr-kb .kb{grid-auto-columns:minmax(166px,1fr);gap:10px}.hr-kb .kb-col{min-height:300px;max-height:640px;overflow-y:auto;padding:0 8px 8px;scrollbar-width:thin}.hr-kb .kb-h{position:sticky;top:0;z-index:1;background:var(--panel-2);padding:12px 6px 8px;margin:0 -2px}.hr-kb .kb-c{padding:10px 11px}
    .hr-kc b{font-weight:600;font-size:13px}.hr-kc small{display:block;color:var(--ink-3);font-size:11.5px;margin-top:1px}
    .hr-kc .nx{margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:var(--ink-2)}
    .hr-sc{font-size:11px;font-weight:650;padding:2px 7px;border-radius:8px;flex:none}
    .hr-sc.good{background:var(--good-soft);color:var(--good)}.hr-sc.info{background:var(--info-soft);color:var(--info)}.hr-sc.warn{background:var(--warn-soft);color:var(--warn)}
    .hr-auto .li{align-items:flex-start}.hr-auto .li .t small{margin-top:2px}.hr-auto .li .btn{margin-top:2px}
    .hr-rings{display:flex;flex-direction:column;gap:16px}.hr-rings .row b{font-size:14px;font-weight:600}
    .hr-why .li{padding:8px 0}.hr-why .li+.li{border-top:1px solid var(--line)}
    .hr-sum{font-size:13.5px;line-height:1.65;background:var(--panel-2);border-radius:14px;padding:14px 16px;min-height:64px;color:var(--ink-2)}
    .hr-sum b{color:var(--ink);font-weight:600}
    .hr-camp td:first-child{min-width:170px}
  `);

  /* ---------------------------------------------------------- derivations */
  const PROF = new Map();
  /** Deterministic per-staff detail (not stored): experience, qualifications, documents, observations. */
  const prof = (s) => {
    if (PROF.has(s.id)) return PROF.get(s.id);
    const r = V.seeded(V.hash(s.id + '|prof'));
    const svc = yrsSince(s.joined);
    const prior = s.type === 'Teaching' ? r.int(0, 8) : r.int(0, 5);
    const exp = Math.floor(svc) + prior;
    const age = V.clamp(24 + exp + r.int(0, 6), 21, 59);
    const sub = s.subject && s.subject !== 'Pre-primary' ? s.subject : 'Education';
    const sci = /Physics|Chemistry|Biology|Mathematics|Science|Computer/.test(sub), com = /Accountancy|Business/.test(sub);
    const pg = sci ? (sub === 'Computer Science' ? 'MCA' : `M.Sc. ${sub}`) : com ? 'M.Com' : `M.A. ${sub}`;
    const ug = sci ? `B.Sc. ${sub === 'Mathematics' ? 'Mathematics' : 'Science'}` : com ? 'B.Com' : `B.A. ${sub === 'Education' ? '' : sub}`.trim();
    const yr = (back) => V.today.getFullYear() - exp - back;
    let quals;
    if (s.role === 'Principal') quals = [`Ph.D. (Education) · ${yr(-4)}`, `M.Ed. · ${yr(2)}`, `${pg} · ${yr(4)}`];
    else if (s.role === 'Vice Principal' || s.role === 'Coordinator') quals = [`M.Ed. · ${yr(1)}`, `${pg} · ${yr(3)}`, `B.Ed. · ${yr(2)}`];
    else if (s.role === 'PGT') quals = [`${pg} · ${yr(2)}`, `B.Ed. · ${yr(1)}`].concat(r.chance(0.18) ? [`M.Ed. · ${yr(-2)}`] : []).concat(r.chance(0.12) ? [`UGC-NET · ${yr(-1)}`] : []);
    else if (s.role === 'TGT') quals = [`${ug} · ${yr(3)}`, `B.Ed. · ${yr(1)}`].concat(r.chance(0.4) ? [`${pg} · ${yr(1)}`] : []);
    else if (s.role === 'PRT') quals = [`${ug || 'B.A.'} · ${yr(3)}`, r.chance(0.7) ? `B.Ed. · ${yr(1)}` : `D.El.Ed. · ${yr(1)}`];
    else if (s.role === 'NTT') quals = [`NTT diploma · ${yr(1)}`, `B.A. · ${yr(3)}`];
    else quals = [`${s.qualification} · ${yr(1)}`];
    const ctet = ['PRT', 'TGT', 'NTT'].includes(s.role) ? (r.chance(0.9) ? `CTET Paper ${s.role === 'TGT' ? 'II' : 'I'} · ${V.today.getFullYear() - r.int(1, 7)} (valid for life)` : 'Not cleared — exemption on record') : null;
    const verOn = V.iso(V.addDays(V.today, -(s.verification === 'Expired' ? r.int(1100, 1400) : r.int(60, 1000))));
    const medOn = V.iso(V.addDays(V.today, -r.int(20, 400)));
    const pocso = r.chance(s.type === 'Teaching' ? 0.86 : 0.64) ? V.iso(V.addDays(V.today, -r.int(10, 230))) : null;
    const ar = ['Sector', 'Block', 'Phase'];
    const sc = V.schoolOf(s.schoolId) || {};
    const kin = r.pick(['Spouse', 'Spouse', 'Father', 'Mother', 'Brother', 'Sister']);
    const obs = s.type === 'Teaching' ? Array.from({ length: r.int(1, 3) }, (_, i) => ({ date: V.iso(V.addDays(V.today, -r.int(8, 60) - i * 45)), by: i ? 'Vice Principal' : r.pick(['Coordinator', 'HoD', 'Principal']), score: +V.clamp(r.gauss((s.rating - 1) * 0.95 + 0.1, 0.25), 1.8, 4).toFixed(1), focus: r.pick(['Questioning & wait time', 'Use of formative checks', 'Differentiation for mixed ability', 'Board work & lesson flow', 'Student talk & group work', 'Pace and closure']) })) : [];
    const p = {
      exp, prior, svc, age, dob: V.iso(new Date(V.today.getFullYear() - age, r.int(0, 11), r.int(1, 28))), quals, ctet,
      blood: r.weighted([['B+', 32], ['O+', 30], ['A+', 21], ['AB+', 8], ['O-', 3], ['B-', 3], ['A-', 3]]),
      address: `${r.int(12, 480)}, ${r.pick(sc.areas || ['Main road'])}, ${sc.city || ''}`, kin: `${kin} · +91 9${r.digits(4)} ${r.digits(5)}`,
      pan: `XXXXX${r.digits(4)}${String.fromCharCode(65 + r.int(0, 25))}`, uan: `1010${r.digits(8)}`, acct: r.digits(4),
      verOn, verTill: V.iso(V.addDays(V.parseISO(verOn), 1095)), medOn, pocso, obs,
      periods: s.type === 'Teaching' && !['Principal', 'Vice Principal'].includes(s.role) ? r.int(26, 34) : 0,
      tenure: s.agency ? 'Outsourced' : svc < 1 ? 'Probation' : r.chance(0.08) ? 'Contract (2-year)' : 'Permanent',
      history: Array.from({ length: r.int(1, 5) }, () => { const d = V.addDays(V.sessionStart, r.int(10, Math.max(12, V.daysBetween(V.sessionStart, V.today) - 6))); const n = r.int(1, 3); return { from: V.iso(d), to: V.iso(V.addDays(d, n - 1)), days: n, type: r.weighted([['Casual', 6], ['Medical', 3], ['Earned', 2]]), status: 'Approved', reason: r.pick(REASONS) }; }).sort((a, b) => (a.from < b.from ? 1 : -1)),
    };
    PROF.set(s.id, p);
    return p;
  };
  V.staffProfile = prof;

  /** Live document status (derived + overrides stored on the staff record). */
  const docs = (s) => {
    const p = prof(s);
    const pocso = s.pocsoOn || p.pocso;
    const med = s.medOn || p.medOn; const medDue = V.iso(V.addDays(V.parseISO(med), 365)); const medLeft = V.daysBetween(V.today, medDue);
    const verLeft = V.daysBetween(V.today, p.verTill);
    return {
      ver: s.verification, verInit: s.verifInit || null, verOn: s.verification === 'Verified' ? (s.verDoneOn || p.verOn) : p.verOn, verLeft,
      pocso, pocsoOk: !!pocso, pocsoAssigned: s.pocsoAssigned || null, med, medDue, medLeft, medOk: !MED.includes(s.role) || medLeft > 30, medReq: MED.includes(s.role), contact: CONTACT.includes(s.role),
    };
  };
  const verBadge = (s) => { const d = docs(s); if (s.verification !== 'Verified' && d.verInit) return V.ui.badge(`Initiated ${fmtD(d.verInit)}`, 'info'); return V.ui.badge(s.verification, VER[s.verification]); };

  const APR = new Map();
  /** Appraisal: KRA scores, observations, value-add, parent feedback — derived from rating/CPD. */
  const apr = (s) => {
    const key = s.id + '|' + s.cpd + '|' + s.rating;
    if (APR.has(key)) return APR.get(key);
    const r = V.seeded(V.hash(s.id + '|apr'));
    const p = prof(s);
    const base = ((s.rating - 1) / 4) * 100;
    const impact = +r.gauss((s.rating - 4) * 6, 2.6).toFixed(1);
    const parent = +V.clamp(s.rating - 0.15 + r.gauss(0, 0.25), 3, 5).toFixed(1);
    const responses = r.int(18, 64);
    const obsAvg = p.obs.length ? V.avg(p.obs, (o) => o.score) : null;
    const sc = {
      'Teaching & learning': V.clamp(obsAvg != null ? (obsAvg / 4) * 100 + r.gauss(0, 3) : base + r.gauss(0, 5), 35, 99),
      'Student outcomes': V.clamp(72 + impact * 3 + r.gauss(0, 4), 35, 99),
      'Professional growth': V.clamp(Math.min(100, (s.cpd / proRata()) * 80) + r.gauss(0, 4), 20, 99),
      'Parent & student feedback': V.clamp((parent / 5) * 100 + r.gauss(0, 3), 35, 99),
      'Co-curricular & school life': V.clamp(base + r.gauss(-2, 9), 35, 99),
      'Punctuality & conduct': V.clamp(base + 6 + r.gauss(0, 6), 40, 99),
    };
    Object.keys(sc).forEach((k) => (sc[k] = Math.round(sc[k])));
    const overall = Math.round(V.sum(KRAS, ([k, w]) => sc[k] * w) / 100);
    const band = overall >= 86 ? 'Outstanding' : overall >= 76 ? 'Exceeds' : overall >= 62 ? 'Meets' : 'Needs support';
    const gap = V.sortBy(KRAS.map(([k]) => k).filter((k) => k !== 'Professional growth'), (k) => sc[k])[0];
    const statuses = ['Self-review', 'HoD review', 'Principal review', 'Closed'];
    const ov = V.kv('hrApr', {})[s.id];
    const a = { sc, overall, band, gap, impact, parent, responses, obsAvg, status: ov ? ov.status : statuses[r.weighted([[0, 15], [1, 30], [2, 30], [3, 25]])], cls: s.classTeacherOf };
    APR.set(key, a);
    return a;
  };
  V.staffAppraisal = apr;
  const bandTone = (b) => ({ Outstanding: 'good', Exceeds: 'info', Meets: 'neutral', 'Needs support': 'warn' }[b]);

  /* ------------------------------------------------------------- leave */
  const apvRange = (a) => {
    if (a.from) return [a.from, a.to || a.from];
    const m = String(a.detail || '').match(/(\d{1,2}) ([A-Za-z]{3}) → (\d{1,2}) ([A-Za-z]{3})/);
    if (!m) return null;
    const mk = (d, mo) => { const dt = new Date(V.today.getFullYear(), V.MONTHS.indexOf(mo), +d); const diff = V.daysBetween(V.today, dt); if (diff < -200) dt.setFullYear(dt.getFullYear() + 1); else if (diff > 200) dt.setFullYear(dt.getFullYear() - 1); return V.iso(dt); };
    return [mk(m[1], m[2]), mk(m[3], m[4])];
  };
  const leaveType = (a) => a.leaveType || (String(a.title).match(/· (\w+) leave/) || [])[1] || 'Casual';
  const allLeaves = () => {
    const out = [];
    V.db.scope('approvals', (a) => a.type === 'Leave' && a.status !== 'Rejected').forEach((a) => { const rg = apvRange(a); if (rg) out.push({ id: a.id, staffId: a.ref, schoolId: a.schoolId, from: rg[0], to: rg[1], days: a.days || 1, type: leaveType(a), status: a.status, reason: (String(a.detail).split(' · ')[1] || a.reason || ''), src: 'apv' }); });
    V.db.scope('leaveLog').forEach((l) => out.push(Object.assign({ src: 'log' }, l)));
    return out;
  };
  V.hrLeaves = allLeaves;
  const covers = (l, iso) => l.from <= iso && iso <= l.to;
  const periodsOn = (s, d) => V.seeded(V.hash(s.id + V.iso(d))).int(5, 7);
  const bucket = (type) => (type === 'Earned' ? 'el' : type === 'Medical' ? 'sl' : type === 'Casual' ? 'cl' : null);

  /** Approve/reject via the shared handler, then correct the balance bucket (core deducts CL for every type). */
  const decideLeave = (id, decision) => {
    const a0 = V.db.get('approvals', id); if (!a0 || a0.status !== 'Pending') return null;
    const s = V.db.get('staff', a0.ref); const before = s ? Object.assign({}, s.leave) : null;
    const a = V.decideApproval(id, decision); if (!a) return null;
    if (s && decision === 'Approved') {
      const k = bucket(leaveType(a));
      s.leave.cl = before.cl; if (k) s.leave[k] = Math.max(0, before[k] - (a.days || 1));
      const rg = apvRange(a); if (rg && covers({ from: rg[0], to: rg[1] }, V.iso(V.today))) s.today = 'Leave';
      V.save();
    }
    return a;
  };
  const recommend = (a) => {
    const s = V.db.get('staff', a.ref); const rg = apvRange(a); if (!s || !rg) return ['neutral', 'Needs a manual look'];
    const type = leaveType(a); const k = bucket(type); const bal = k ? s.leave[k] : null;
    const peers = allLeaves().filter((l) => l.id !== a.id && l.staffId !== s.id && l.from <= rg[1] && rg[0] <= l.to).map((l) => V.db.get('staff', l.staffId)).filter((x) => x && x.schoolId === s.schoolId && x.subject && x.subject === s.subject).length;
    const exam = V.db.find('events', (e) => e.type === 'Exam' && (e.schoolId === s.schoolId || !e.schoolId) && e.date >= rg[0] && e.date <= rg[1]);
    const why = String(a.detail || '').split(' · ')[1] || '';
    if (type === 'Medical' && !/fever|medical|surgery|unwell|hospital|doctor|dental|injur|health|check-?up|viral|sick|physio|\bill\b/i.test(why)) return ['warn', `“${why || 'No reason'}” isn’t a medical reason — re-file as CL/EL`];
    if (bal != null && bal < (a.days || 1)) return ['warn', `Only ${bal} ${type.toLowerCase()} day${bal === 1 ? '' : 's'} left — ${(a.days || 1) - bal} would be loss of pay`];
    if (peers >= 1 && isTeacher(s)) return ['warn', `${peers} other ${s.subject} teacher${peers > 1 ? 's' : ''} already off then — cover will be thin`];
    if (exam && isTeacher(s)) return ['warn', `Overlaps ${exam.title.split(' — ')[0]} on ${fmtD(exam.date)} — invigilation roster affected`];
    const per = isTeacher(s) ? (a.days || 1) * 6 : 0;
    return ['good', `Approve — ${bal != null ? 'balance ' + bal + ', ' : ''}${per ? per + ' periods auto-coverable' : 'no class impact'}`];
  };
  /** Worst subject cluster of teachers away in the next 7 school days (for the AI impact insight). */
  const leaveImpact = () => {
    const L = allLeaves(); let best = null;
    for (let i = 0, d = V.today; i < 8; i++, d = V.addDays(d, 1)) {
      if (d.getDay() === 0) continue;
      const iso = V.iso(d);
      const off = L.filter((l) => covers(l, iso)).map((l) => ({ l, s: V.db.get('staff', l.staffId) })).filter((x) => x.s && isTeacher(x.s) && x.s.subject);
      Object.values(V.groupBy(off, (x) => x.s.schoolId + '|' + x.s.subject)).forEach((arr) => {
        const periods = V.sum(arr, (x) => periodsOn(x.s, d)); const score = arr.length * 10 + periods;
        if (!best || score > best.score) best = { arr, periods, d, score, sid: arr[0].s.schoolId, subject: arr[0].s.subject };
      });
    }
    if (best) best.free = V.db.where('staff', (x) => x.schoolId === best.sid && x.subject === best.subject && isTeacher(x) && !best.arr.some((y) => y.s.id === x.id)).length;
    return best;
  };

  /* --------------------------------------------------------------- seed */
  function seed() {
    const schools = V.schools(); const staff = V.db.all('staff');
    if (!V.db.has('leaveLog')) {
      const r = V.seeded(77101); const out = [];
      const nextDow = (dow) => { let d = V.addDays(V.today, 1); while (d.getDay() !== dow) d = V.addDays(d, 1); return d; };
      const add = (s, from, days, type, reason) => out.push({ id: `lv-${out.length + 1}`, schoolId: s.schoolId, staffId: s.id, from: V.iso(from), to: V.iso(V.addDays(from, days - 1)), days, type, status: 'Approved', reason, by: V.schoolOf(s.schoolId).principal });
      schools.forEach((sc, si) => {
        const st = staff.filter((x) => x.schoolId === sc.id);
        const subj = si % 2 === 0 ? 'Mathematics' : 'Science';
        const cl = st.filter((x) => isTeacher(x) && x.subject === subj);
        if (sc.id === 'nda' || sc.id === 'dwk') r.sample(cl, sc.id === 'nda' ? 3 : 2).forEach((x) => add(x, sc.id === 'nda' ? nextDow(5) : nextDow(3), 1, r.pick(['Casual', 'Casual', 'Medical']), r.pick(REASONS)));
        st.filter((x) => x.today === 'Leave').forEach((x) => { const back = r.int(0, 1); add(x, V.addDays(V.today, -back), back + r.int(1, 2), r.pick(['Casual', 'Medical', 'Earned']), r.pick(REASONS)); });
        r.sample(st.filter((x) => x.today === 'P'), 4).forEach((x) => add(x, V.addDays(V.today, r.int(2, 13)), r.int(1, 3), r.pick(['Casual', 'Earned', 'Medical', 'Duty leave']), r.pick(REASONS)));
      });
      V.db.set('leaveLog', out);
    }
    if (!V.db.has('openings')) {
      const r = V.seeded(77102);
      const defs = [['dwk', 'PGT', 'Physics', 1, 'Replacement — resignation'], ['dwk', 'TGT', 'Mathematics', 1, 'New section (Class 6D)'], ['dwk', 'PRT', 'English', 1, 'Maternity cover'], ['ggn', 'PGT', 'Computer Science', 1, 'Replacement — relocation'], ['ggn', 'TGT', 'Science', 2, 'Enrolment growth'], ['ggn', 'Counsellor', '', 1, 'CBSE norm — 1 counsellor per 500'], ['nda', 'PGT', 'Physics', 1, 'New Science stream section'], ['nda', 'TGT', 'Mathematics', 1, 'Replacement — resignation'], ['ddn', 'PGT', 'Chemistry', 1, 'Replacement — retirement'], ['ddn', 'Warden', '', 1, 'New boys’ hostel wing'], ['lko', 'PRT', 'EVS', 1, 'Enrolment growth'], ['lko', 'NTT', 'Pre-primary', 2, 'New Nursery section']];
      V.db.set('openings', defs.map(([sid, role, subject, positions, reason], i) => { const mul = sid === 'lko' || sid === 'ddn' ? 0.82 : sid === 'ggn' ? 1.06 : 1; const b = BANDS[role]; return { id: `op-${i + 1}`, schoolId: sid, role, subject, post: `${role}${subject ? ' ' + subject : ''}`, positions, reason, raised: V.iso(V.addDays(V.today, -r.int(9, 58))), band: [Math.round((b[0] * mul) / 500) * 500, Math.round((b[1] * mul) / 500) * 500], status: 'Open' }; }));
    }
    if (!V.db.has('candidates')) {
      const r = V.seeded(77103); const N = V.names; const out = [];
      V.db.all('openings').forEach((op) => {
        const sc = V.schoolOf(op.schoolId); const n = r.int(3, 5);
        for (let i = 0; i < n; i++) {
          const g = r.chance(op.role === 'Warden' ? 0.4 : 0.7) ? 'F' : 'M';
          const name = `${r.pick(g === 'F' ? N.women : N.men)} ${r.pick(N.surnames)}`;
          const stage = r.weighted([['applied', 30], ['screened', 24], ['demo', 18], ['interview', 14], ['offer', 9]]);
          const si = STAGES.findIndex((x) => x.id === stage);
          const sub = op.subject || '';
          const sci = /Physics|Chemistry|Mathematics|Science|Computer/.test(sub);
          const qual = op.role === 'PGT' ? r.weighted([[`M.Sc. ${sub}, B.Ed.`, 52], [`M.Sc. ${sub}`, 14], [`M.Sc. ${sub}, B.Ed., M.Ed.`, 12], [`Ph.D. ${sub}, B.Ed.`, 7]]).replace('M.Sc. Computer Science', r.chance(0.5) ? 'MCA' : 'M.Sc. Computer Science')
            : op.role === 'TGT' ? r.weighted([[`B.Sc. ${sub}, B.Ed.`, 50], [`M.Sc. ${sub}, B.Ed.`, 30], [`B.Tech, B.Ed.`, 10], [`B.Sc. ${sub}`, 10]])
            : op.role === 'PRT' ? r.weighted([['B.A. English, B.Ed.', 40], ['B.Sc., B.Ed.', 30], ['B.A., D.El.Ed.', 20], ['B.A.', 10]])
            : op.role === 'NTT' ? r.weighted([['NTT diploma, B.A.', 60], ['Montessori diploma, B.Com', 25], ['B.A.', 15]])
            : op.role === 'Counsellor' ? r.weighted([['M.A. Psychology', 50], ['M.Sc. Clinical Psychology', 35], ['M.A. Social Work', 15]]) : r.weighted([['B.A., Dip. Child Care', 50], ['B.A.', 30], ['Ex-servicemen, B.A.', 20]]);
          const exp = r.weighted([[r.int(0, 2), 20], [r.int(3, 6), 45], [r.int(7, 14), 35]]);
          const mid = (op.band[0] + op.band[1]) / 2; const expected = Math.round((mid + r.gauss(0, 0.13) * mid + exp * 600) / 500) * 500;
          const cls = op.role === 'PGT' ? r.pick(['11A', '11B', '12A']) : op.role === 'TGT' ? r.pick(['7B', '8A', '9C']) : op.role === 'PRT' ? r.pick(['3A', '4B']) : 'UKG-A';
          const dd = (lo, hi) => V.iso(V.addDays(V.today, r.int(lo, hi)));
          out.push({
            id: `cd-${out.length + 1}`, schoolId: op.schoolId, openingId: op.id, name, gender: g, post: op.post, role: op.role, subject: sub, stage, exp, qual,
            ctet: ['PRT', 'TGT', 'NTT'].includes(op.role) ? r.chance(0.72) : r.chance(0.3), cbse: r.chance(0.62), notice: r.pick([15, 30, 30, 30, 60, 90]), expected,
            current: exp === 0 ? 'Fresh graduate' : `${r.pick(['CBSE school', 'CBSE school', 'ICSE school', 'International (IB) school', 'State-board school', 'Coaching institute'])}, ${r.pick(sc.areas)}`,
            source: r.pick(['Career page', 'Job portal', 'Employee referral', 'Campus drive', 'Walk-in', 'Teacher network']),
            phone: r.pick(['98', '99', '97', '88', '70', '81']) + r.digits(8), email: `${name.split(' ')[0].toLowerCase()}.${name.split(' ')[1].toLowerCase().replace(/[^a-z]/g, '')}${r.int(1, 99)}@example.com`,
            applied: dd(-40, -2),
            demo: si >= 2 && !(stage === 'demo' && r.chance(0.3)) ? { date: si === 2 ? dd(0, 6) : dd(-20, -3), time: r.pick(['09:40', '10:30', '11:20', '12:10']), cls, topic: sci ? r.pick(['Electromagnetic induction', 'Chemical bonding', 'Quadratic equations', 'Photosynthesis', 'Recursion in Python']) : r.pick(['Reading comprehension', 'The French Revolution', 'Story-telling with puppets', 'Our neighbourhood']), rating: si > 2 ? +r.float(3.1, 4.8).toFixed(1) : null } : null,
            interview: si >= 3 ? { date: si === 3 ? dd(0, 5) : dd(-12, -2), panel: 'Principal · Vice Principal · HoD', score: si > 3 ? +r.float(3.3, 4.7).toFixed(1) : null } : null,
            offer: si >= 4 ? { ctc: Math.min(op.band[1], expected), joining: V.iso(new Date(V.today.getFullYear() + (V.today.getMonth() === 11 ? 1 : 0), (V.today.getMonth() + 1) % 12, 4)), sent: dd(-9, -1), accepted: r.chance(0.5) } : null,
          });
        }
      });
      V.db.set('candidates', out);
    }
    if (!V.db.has('workshops')) {
      const W = [[null, 'Competency-based assessment: designing CBA items', 'Teaching & learning', 'CBSE Centre of Excellence, Delhi', 12, 'In-person', 9], [null, 'NCF-SE 2023 and the new NCERT textbooks', 'Teaching & learning', 'Group academic team', 6, 'Online', 3], [null, 'POCSO & child safeguarding (annual, mandatory)', 'Punctuality & conduct', 'Group HR & legal', 4, 'In-school', 6], [null, 'Assessment for learning & remedial planning', 'Student outcomes', 'Group academic team', 10, 'Blended', 14], [null, 'Inclusive classrooms: learning disabilities & IEPs', 'Teaching & learning', 'Special educators’ network', 8, 'In-person', 21], [null, 'AI tools for lesson planning — responsible use', 'Professional growth', 'Group IT & academics', 6, 'Online', 11], [null, 'Mental-health first aid for teachers', 'Co-curricular & school life', 'Counsellors’ network', 8, 'In-person', 28], [null, 'Parent communication & the PTM playbook', 'Parent & student feedback', 'Group academic team', 4, 'Online', 4], [null, 'Action research in the classroom', 'Professional growth', 'DIKSHA (online)', 10, 'Online', 35], ['dwk', 'Art-integrated & experiential learning', 'Co-curricular & school life', 'In-school (peer-led)', 8, 'In-school', 17], ['ddn', 'Lab safety & practical assessment (XI–XII)', 'Student outcomes', 'In-school (peer-led)', 6, 'In-school', 12], ['lko', 'Early-years phonics & play-based learning', 'Teaching & learning', 'Early-years network', 8, 'In-person', 8], [null, 'Values education & HPC assessment', 'Teaching & learning', 'CBSE Centre of Excellence, Delhi', 6, 'In-person', -12], [null, 'Cyber safety for schools', 'Punctuality & conduct', 'Group IT & academics', 3, 'Online', -20]];
      const r = V.seeded(77104);
      V.db.set('workshops', W.map(([sid, title, focus, provider, hours, mode, off], i) => ({ id: `ws-${i + 1}`, schoolId: sid, title, focus, provider, hours, mode, date: V.iso(V.addDays(V.today, off)), time: r.pick(['09:30', '10:00', '14:00', '15:30']), seats: sid ? 30 : mode === 'Online' ? 120 : 60, enrolled: off < 0 ? r.int(24, 52) : r.int(6, 28), ids: [] })));
    }
    V.kv('hrApr', {});
  }

  /* --------------------------------------------------------- AI scoring */
  const cvScore = (c) => {
    const op = V.db.get('openings', c.openingId) || { band: [0, 1e9] };
    const why = []; let sc = 34;
    why.push(['good', `Subject fit: ${c.subject || c.role} — matches the ${c.post} requisition`]); sc += 10;
    const pgOk = /M\.Sc|M\.A|M\.Com|MCA|Ph\.D/.test(c.qual), bed = /B\.Ed|D\.El\.Ed/.test(c.qual);
    if (c.role === 'PGT') { if (pgOk && bed) { sc += 18; why.push(['good', 'PG in subject + B.Ed. — meets CBSE affiliation bye-laws for PGT']); } else { sc -= 14; why.push(['bad', bed ? 'No post-graduation in subject — not eligible for PGT' : 'No B.Ed. — not eligible as PGT under CBSE bye-laws']); } }
    if (['TGT', 'PRT', 'NTT'].includes(c.role)) { if (bed || c.role === 'NTT') { sc += 8; why.push(['good', `${bed ? 'B.Ed./D.El.Ed.' : 'NTT diploma'} on record`]); } else { sc -= 10; why.push(['bad', 'No teacher-training degree']); } if (c.ctet) { sc += 12; why.push(['good', 'CTET cleared — required for Classes I–VIII']); } else { sc -= 16; why.push(['bad', 'CTET not cleared — mandatory for Classes I–VIII']); } }
    sc += Math.min(c.exp, 10) * 2.2; why.push([c.exp >= 3 ? 'good' : 'warn', c.exp ? `${c.exp} years’ teaching experience${c.exp >= 7 ? ' — can mentor juniors' : ''}` : 'Fresher — needs structured induction']);
    if (c.cbse) { sc += 7; why.push(['good', 'Has taught the CBSE curriculum']); }
    if (c.notice > 45) { sc -= 5; why.push(['warn', `${c.notice}-day notice period — joining slips past ${V.fmt.date(V.addDays(V.today, c.notice), 'short')}`]); }
    if (c.expected > op.band[1]) { sc -= 7; why.push(['warn', `Expects ${V.fmt.inr(c.expected)} — ${Math.round((c.expected / op.band[1] - 1) * 100)}% above band maximum`]); } else { sc += 4; why.push(['good', `Expected ${V.fmt.inr(c.expected)} fits the ${V.fmt.inrc(op.band[0])}–${V.fmt.inrc(op.band[1])} band`]); }
    if (c.demo && c.demo.rating) { sc += (c.demo.rating - 3.5) * 8; why.push([c.demo.rating >= 3.8 ? 'good' : 'warn', `Demo class rated ${c.demo.rating}/5`]); }
    return { score: Math.round(V.clamp(sc, 18, 97)), why };
  };
  const scTone = (n) => (n >= 78 ? 'good' : n >= 62 ? 'info' : 'warn');

  /* ------------------------------------------------------------ actions */
  function initiateVerif(list, quiet) {
    const todo = list.filter((s) => s.verification !== 'Verified' && !s.verifInit);
    todo.forEach((s) => { s.verifInit = V.iso(V.today); if (s.verification === 'Expired') s.verification = 'Pending'; });
    V.save();
    if (todo.length) {
      V.log(`Initiated police verification for ${todo.length === 1 ? todo[0].name : todo.length + ' staff'} via the state police citizen-services portal`, { module: 'hr', schoolId: todo.length === 1 ? todo[0].schoolId : undefined });
      if (todo.length > 2) V.notify({ title: `Police verification initiated for ${todo.length} staff`, text: 'Requests filed with local police; status will sync as reports come back.', tone: 'info', icon: 'shield-check', href: 'hr/compliance' });
    }
    if (!quiet) V.toast(todo.length ? `Verification initiated for **${todo.length === 1 ? todo[0].name : todo.length + ' staff'}** — ref. PV/${V.today.getFullYear()}/${String(V.hash(todo[0].id) % 90000 + 10000)}` : 'Already verified or in process — nothing to initiate', { tone: todo.length ? 'good' : 'info' });
    return todo.length;
  }
  function assignPocso(list) {
    const todo = list.filter((s) => !docs(s).pocsoOk && !s.pocsoAssigned);
    todo.forEach((s) => { s.pocsoAssigned = V.iso(V.today); }); V.save();
    if (todo.length) V.log(`Assigned POCSO & child-safeguarding e-module to ${todo.length} staff`, { module: 'hr' });
    V.toast(todo.length ? `POCSO module assigned to **${todo.length}** staff — due in 14 days, reminders on WhatsApp` : 'Everyone selected is already trained or assigned', { tone: todo.length ? 'good' : 'info' });
    return todo.length;
  }
  function bookMedical(list) {
    const todo = list.filter((s) => !docs(s).medOk);
    todo.forEach((s) => { s.medOn = V.iso(V.addDays(V.today, 3)); }); V.save();
    if (todo.length) V.log(`Booked medical fitness check for ${todo.length} staff at the campus medical camp`, { module: 'hr' });
    V.toast(todo.length ? `Medical fitness slots booked for **${todo.length}** staff on ${V.fmt.date(V.addDays(V.today, 3), 'day')}` : 'No medical checks due', { tone: todo.length ? 'good' : 'info' });
    return todo.length;
  }
  function findStaffByName(q, pool) {
    const t = String(q || '').toLowerCase().replace(/^(dr|mr|mrs|ms|col)\.?\s+/, '').trim(); if (!t) return null;
    const list = pool || V.db.scope('staff');
    return list.find((s) => plain(s.name).toLowerCase() === t) || list.find((s) => plain(s.name).toLowerCase().includes(t)) || list.find((s) => t.split(' ').every((w) => plain(s.name).toLowerCase().includes(w)));
  }
  const staffDatalist = (m, key) => {
    const inp = m.el.querySelector(`[name="${key}"]`); if (!inp) return;
    const dl = document.createElement('datalist'); dl.id = 'dl-' + key + Math.random().toString(36).slice(2, 6);
    dl.innerHTML = V.sortBy(V.db.scope('staff'), (s) => plain(s.name)).map((s) => `<option value="${esc(plain(s.name))}">${esc(roleLine(s))} · ${esc(short(s.schoolId))}</option>`).join('');
    m.el.appendChild(dl); inp.setAttribute('list', dl.id);
  };

  /** Apply-leave form (voice-enabled). Creates a Leave approval that the dashboard queue also shows. */
  V.applyLeave = (s, onDone) => {
    V.ui.form({
      title: s ? `Leave for ${s.name}` : 'Apply for leave', sub: s ? `${roleLine(s)} · ${short(s.schoolId)} · CL ${s.leave.cl} · EL ${s.leave.el} · SL ${s.leave.sl}` : 'Goes to the principal’s approval queue; AI checks balance, exam duty and cover',
      voiceSample: 'leave for Neha Gupta, casual leave from 10 December to 11 December, reason sister’s wedding in Jaipur, arrange substitute yes',
      values: { staff: s ? plain(s.name) : '', type: 'Casual', from: V.iso(V.addDays(V.today, 2)), to: V.iso(V.addDays(V.today, 2)), cover: true },
      fields: [
        { key: 'staff', label: 'Staff member', required: true, aliases: ['leave for', 'staff', 'teacher', 'employee', 'apply for'], placeholder: 'Start typing a name…' },
        { key: 'type', label: 'Leave type', type: 'select', options: LEAVE_TYPES, required: true, aliases: ['leave type', 'type'] },
        { key: 'from', label: 'From', type: 'date', required: true, aliases: ['from', 'starting', 'start date'] },
        { key: 'to', label: 'To', type: 'date', required: true, aliases: ['to', 'till', 'until', 'end date'] },
        { key: 'reason', label: 'Reason', type: 'textarea', rows: 2, aliases: ['reason', 'because', 'due to', 'wajah'] },
        { key: 'half', label: 'Half day', type: 'checkbox', text: 'Half day (first or second half)', aliases: ['half day'] },
        { key: 'cover', label: 'Class cover', type: 'checkbox', text: 'Ask AI to arrange substitutes', aliases: ['substitute', 'arrange substitute', 'cover'] },
      ],
      submitLabel: 'Submit for approval', submitIcon: 'send',
      onOpen: (m) => staffDatalist(m, 'staff'),
      onSubmit: (v) => {
        const st = s || findStaffByName(v.staff); if (!st) { V.toast(`No staff member called “${v.staff}” in ${V.scopeLabel()}`, { tone: 'warn' }); return false; }
        if (v.to < v.from) { V.toast('“To” date is before “From”', { tone: 'warn' }); return false; }
        let days = 0; for (let d = V.parseISO(v.from); d <= V.parseISO(v.to); d = V.addDays(d, 1)) if (d.getDay() !== 0) days++;
        if (v.half) days = 0.5;
        const a = V.db.add('approvals', { schoolId: st.schoolId, type: 'Leave', module: 'hr', title: `${st.name} · ${v.type} leave`, detail: `${fmtD(v.from)} → ${fmtD(v.to)} (${days} day${days === 1 ? '' : 's'}) · ${v.reason || 'Personal'}`, by: st.name, ref: st.id, days, from: v.from, to: v.to, leaveType: v.type, cover: !!v.cover, status: 'Pending', at: Date.now() });
        const [tone, rec] = recommend(a);
        V.log(`Leave request: ${st.name}, ${v.type} ${fmtD(v.from)}–${fmtD(v.to)}`, { module: 'hr', schoolId: st.schoolId });
        V.notify({ title: `Leave request — ${st.name}`, text: `${v.type}, ${fmtD(v.from)} → ${fmtD(v.to)}. AI: ${rec}.`, tone: tone === 'good' ? 'info' : 'warn', icon: 'calendar', schoolId: st.schoolId, href: 'hr/leave' });
        V.toast(`Request sent to ${V.schoolOf(st.schoolId).principal} · AI: ${rec}`, { tone: 'good', action: { label: 'Review', run: () => V.go('hr/leave') } });
        onDone ? onDone(a) : V.refresh();
      },
    });
  };

  function messageStaff(s) {
    V.ui.form({ title: `Message ${s.name}`, sub: `${roleLine(s)} · ${V.fmt.phone(s.phone)}`, voiceSample: 'channel WhatsApp message please submit the Class 9 question paper by Friday',
      fields: [{ key: 'channel', label: 'Channel', type: 'select', options: ['WhatsApp', 'SMS', 'App notification', 'E-mail'], value: 'WhatsApp', aliases: ['channel', 'via'] }, { key: 'lang', label: 'Language', type: 'select', options: ['English', 'Hindi'], value: V.state.ui.lang === 'hi' ? 'Hindi' : 'English', aliases: ['language'] }, { key: 'msg', label: 'Message', type: 'textarea', required: true, aliases: ['message', 'say', 'text', 'bolo'], placeholder: 'Type or speak the message…' }],
      submitLabel: 'Send', submitIcon: 'send',
      onSubmit: (v) => { V.log(`${v.channel} message sent to ${s.name}`, { module: 'communication', schoolId: s.schoolId }); V.toast(`${v.channel} sent to ${s.name}`, { tone: 'good' }); } });
  }

  function staffForm() {
    const sid = V.activeSchoolId();
    V.ui.form({
      title: 'Add staff member', sub: `Creates the employee record, triggers police verification and POCSO onboarding · ${V.schoolName(sid)}`,
      voiceSample: 'name Ritika Malhotra, female, role TGT, subject English, joining 4 January, phone 9811204477, salary 62000, qualification M.A. English B.Ed.',
      values: { campus: sid, type: 'Teaching', joined: V.iso(V.today) },
      fields: [
        { key: 'name', label: 'Full name', required: true, aliases: ['name', 'staff name', 'naam'] },
        { key: 'gender', label: 'Gender', type: 'select', options: [{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }], required: true, aliases: ['gender'] },
        { key: 'role', label: 'Role', type: 'select', options: ALL_ROLES.slice(1), required: true, aliases: ['role', 'designation', 'post'] },
        { key: 'subject', label: 'Subject / department', type: 'select', options: SUBJECTS.concat(['Accounts', 'Front office', 'Transport', 'Security', 'Housekeeping', 'Estate', 'Infirmary', 'Library', 'IT', 'Hostel', 'Mess']), aliases: ['subject', 'department', 'dept'] },
        { key: 'campus', label: 'Campus', type: 'select', options: V.schools().map((x) => ({ value: x.id, label: `${x.short} — ${x.campus}` })), required: true, aliases: ['campus', 'school', 'branch'] },
        { key: 'joined', label: 'Date of joining', type: 'date', required: true, aliases: ['joining', 'date of joining', 'joins on'] },
        { key: 'qual', label: 'Qualification', aliases: ['qualification', 'degree'] },
        { key: 'salary', label: 'Monthly gross (₹)', type: 'number', required: true, aliases: ['salary', 'gross', 'pay', 'ctc'] },
        { key: 'phone', label: 'Mobile', type: 'tel', required: true, aliases: ['phone', 'mobile', 'number'] },
        { key: 'email', label: 'E-mail', type: 'email', aliases: ['email', 'mail'] },
      ],
      submitLabel: 'Create employee record', submitIcon: 'user-plus',
      onSubmit: (v) => {
        const sc = V.schoolOf(v.campus); const teaching = ['Principal', 'Vice Principal', 'Coordinator', 'PGT', 'TGT', 'PRT', 'NTT', 'Special Educator'].includes(v.role);
        const seq = V.db.where('staff', (x) => x.schoolId === sc.id).length + 1;
        const nm = (/^(Dr|Mr|Mrs|Ms)\.?\s/i.test(v.name) ? '' : v.gender === 'F' ? 'Ms. ' : 'Mr. ') + v.name;
        const rec = V.db.add('staff', { id: `sf-${sc.id}-n${Date.now().toString(36)}`, schoolId: sc.id, empId: `${sc.code}-${teaching ? 'T' : 'S'}-${1000 + seq}`, name: nm, gender: v.gender, type: teaching ? 'Teaching' : 'Non-teaching', role: v.role, dept: v.subject || v.role, subject: teaching ? v.subject || null : null, classTeacherOf: null, phone: v.phone, email: v.email || `${plain(nm).toLowerCase().replace(/[^a-z]+/g, '.')}@aranya.example.com`, joined: v.joined, qualification: v.qual || '—', salary: Math.round(+v.salary || 0), today: 'P', leave: { cl: Math.max(1, Math.round(ENT.cl * (1 - sessFrac()))), el: 0, sl: Math.max(1, Math.round(ENT.sl * (1 - sessFrac()))) }, cpd: 0, verification: 'Pending', verifInit: V.iso(V.today), rating: 4.0, agency: null });
        V.log(`Created employee record for ${rec.name} (${rec.empId}), ${rec.role}`, { module: 'hr', schoolId: sc.id });
        V.toast(`**${rec.name}** added as ${rec.role} · ${rec.empId} — police verification initiated, POCSO module assigned`, { tone: 'good', action: { label: 'Open', run: () => V.openStaff(rec.id) } });
        V.refresh();
      },
    });
  }

  /* ----------------------------------------------------- staff drawer */
  V.openStaff = (id, tab = 'overview') => {
    const s = V.db.get('staff', id); if (!s) return V.toast('Staff record not found', { tone: 'warn' });
    const sc = V.schoolOf(s.schoolId); const p = prof(s);
    const tabs = [['overview', 'Profile'], ['leave', 'Leave'], ['growth', 'CPD & appraisal'], ['docs', 'Documents'], ['pay', 'Salary']];
    const reportsTo = V.db.find('staff', (x) => x.schoolId === s.schoolId && x.role === (s.role === 'Principal' ? '—' : ['Vice Principal', 'Coordinator'].includes(s.role) ? 'Principal' : s.type === 'Teaching' ? 'Coordinator' : 'Vice Principal'));
    const badges = () => { const d = docs(s); return `<div class="row wrap gap-s" style="margin-bottom:14px">${V.ui.badge(TODAY[s.today][0] + ' today', TODAY[s.today][1])}${V.ui.badge(s.type, 'neutral')}${s.classTeacherOf ? V.ui.badge('Class teacher · ' + s.classTeacherOf, 'brand') : ''}${V.ui.badge(p.tenure + (s.agency ? ' · ' + s.agency : ''), 'info')}${s.verification === 'Verified' ? V.ui.badge('Police verified', 'good') : V.ui.badge(d.verInit ? 'Verification in process' : 'Verification ' + s.verification.toLowerCase(), d.verInit ? 'info' : VER[s.verification])}${d.pocsoOk ? '' : V.ui.badge('POCSO training due', 'warn')}</div>`; };
    const d = V.ui.drawer({
      size: 'wide', head: `<div style="margin-right:6px">${V.ui.avatar(s.name, { size: 58 })}</div>`,
      title: esc(s.name), sub: `${esc(roleLine(s))} · ${esc(s.empId)} · ${esc(sc.short)}`,
      body: `<div class="sf-badges">${badges()}</div><nav class="tabs" style="margin-bottom:16px">${tabs.map(([k, l]) => `<button type="button" class="tab ${k === tab ? 'on' : ''}" data-act="sftab" data-v="${k}">${l}</button>`).join('')}</nav><div class="sf-body"></div>`,
      actions: [
        s.verification === 'Verified' || s.verifInit ? { label: 'Payslip', kind: 'ghost', icon: 'receipt', keepOpen: true, onClick: () => (V.openPayslip ? V.openPayslip(s.id) : V.go('payroll/payslips?staff=' + s.id)) } : { label: 'Initiate verification', kind: 'ghost', icon: 'shield-check', keepOpen: true, onClick: (api) => { initiateVerif([s]); api.el.querySelector('.sf-badges').innerHTML = badges(); show('docs'); V.refresh(); } },
        { label: 'Mark leave', kind: 'soft', icon: 'calendar', keepOpen: true, onClick: () => V.applyLeave(s, () => { show('leave'); V.refresh(); }) },
        { label: 'Message', kind: 'primary', icon: 'message', keepOpen: true, onClick: () => messageStaff(s) },
      ],
      onOpen: (api) => { api.el.dataset.sid = s.id; },
    });
    const body = d.el.querySelector('.sf-body');
    function show(k) {
      V.$$('.tab', d.el).forEach((t) => t.classList.toggle('on', t.dataset.v === k));
      const dc = docs(s);
      if (k === 'overview') {
        body.innerHTML = `<div class="grid g2" style="gap:26px">${V.ui.kv([['Employee ID', esc(s.empId)], ['Role', esc(s.role)], ['Department', esc(s.dept)], ['Subject', esc(s.subject || '—')], ['Class teacher of', s.classTeacherOf ? esc(s.classTeacherOf) : '—'], ['Reports to', reportsTo ? esc(reportsTo.name) + ` <span class="muted">(${esc(reportsTo.role)})</span>` : '—'], ['Date of joining', `${V.fmt.date(s.joined)} <span class="muted">(${p.svc.toFixed(1)} yrs here)</span>`], ['Total experience', `${p.exp} years${p.prior ? ` <span class="muted">(${p.prior} before ${esc(sc.short)})</span>` : ''}`], ['Qualifications', p.quals.map(esc).join('<br>')], p.ctet ? ['CTET', esc(p.ctet)] : null, p.periods ? ['Teaching load', `${p.periods} periods / week`] : null])}
          ${V.ui.kv([['Mobile', V.fmt.phone(s.phone)], ['E-mail', esc(s.email)], ['Date of birth', `${V.fmt.date(p.dob)} <span class="muted">(${p.age} yrs)</span>`], ['Blood group', p.blood], ['Address', esc(p.address)], ['Emergency contact', esc(p.kin)], ['Employment', esc(p.tenure + (s.agency ? ' via ' + s.agency : ''))], ['Today', `${TODAY[s.today][0]}`], ['Appraisal rating', `<b>${s.rating.toFixed(1)}</b> <span class="muted">/ 5</span>`]])}</div>`;
      }
      if (k === 'leave') {
        const L = allLeaves().filter((l) => l.staffId === s.id).sort((a, b) => (a.from < b.from ? -1 : 1));
        const up = L.filter((l) => l.to >= V.iso(V.today));
        body.innerHTML = `<div class="grid g3" style="gap:12px">${[['Casual (CL)', 'cl'], ['Earned (EL)', 'el'], ['Sick / medical (SL)', 'sl']].map(([l, k2]) => `<div class="panel tint" style="padding:14px 16px"><div class="muted" style="font-size:12.5px">${l}</div><div style="font-size:26px;font-weight:620;letter-spacing:-.02em" class="num">${s.leave[k2]}<small class="muted" style="font-size:13px;font-weight:450"> / ${ENT[k2]} left</small></div>${V.ui.progress(s.leave[k2] / ENT[k2], { tone: s.leave[k2] <= 1 ? 'bad' : s.leave[k2] / ENT[k2] < 0.3 ? 'warn' : 'good' })}</div>`).join('')}</div>
          <div class="row between mt"><b style="font-size:13.5px">Upcoming & current</b>${V.ui.btn('Apply leave', { kind: 'soft', size: 'sm', icon: 'plus', act: 'sf-leave' })}</div>
          ${up.length ? `<div class="list" style="margin:6px -20px 0">${up.map((l) => `<div class="li"><span class="ico ${l.status === 'Pending' ? 'warn' : 'info'}">${V.icon('calendar', 16)}</span><div class="t"><b>${esc(l.type)} · ${fmtD(l.from)}${l.to !== l.from ? ' → ' + fmtD(l.to) : ''}</b><small>${esc(l.reason || '')} · ${l.days} day${l.days === 1 ? '' : 's'}</small></div>${V.ui.badge(l.status, l.status === 'Pending' ? 'warn' : 'good')}</div>`).join('')}</div>` : '<p class="muted mt-s">Nothing scheduled.</p>'}
          <b style="font-size:13.5px;display:block;margin-top:18px">This session</b>${V.ui.timeline(p.history.map((h) => ({ time: `${fmtD(h.from)}${h.to !== h.from ? ' → ' + fmtD(h.to) : ''} · ${h.days} day${h.days > 1 ? 's' : ''}`, title: `${h.type} leave — ${h.reason}`, tone: h.type === 'Medical' ? 'warn' : 'good' })))}`;
      }
      if (k === 'growth') {
        const a = apr(s); const course = COURSE[a.gap];
        const log = (s.cpdLog || []).concat(cpdEntries(s));
        body.innerHTML = s.type !== 'Teaching' ? `<div class="row" style="gap:16px">${V.chart.ring(Math.min(1, (s.cpd || 6) / 12), { size: 76, stroke: 8, label: (s.cpd || 6) + ' h' })}<div><b>Safety & role training</b><p class="muted">The 50-hour CPD target applies to teaching staff. ${s.cpd || 6} h of mandatory safety, first-aid and child-safeguarding training logged this session.</p></div></div><div class="mt">${V.ui.kv([['Appraisal rating', `<b>${s.rating.toFixed(1)}</b> / 5`], ['Supervisor note', s.rating >= 4.4 ? 'Reliable, proactive — consider for shift lead' : s.rating >= 3.9 ? 'Meets expectations consistently' : 'Punctuality and handover need attention']])}</div>`
          : `<div class="grid g2" style="gap:22px"><div><div class="row" style="gap:16px">${V.chart.ring(Math.min(1, s.cpd / TARGET), { size: 84, stroke: 8, label: s.cpd + ' h', fs: 16, color: `var(--${cpdState(s.cpd)[1] === 'warn' ? 's4' : cpdState(s.cpd)[1] === 'info' ? 's1' : cpdState(s.cpd)[1]})` })}<div><b style="font-size:15px">${s.cpd} of ${TARGET} CPD hours</b><p class="muted">${cpdState(s.cpd)[0]} · pro-rata target today ${proRata()} h · CBSE asks for 50 h a year</p></div></div>
              <div class="list hr-why mt">${log.slice(0, 6).map((e) => `<div class="li"><span class="ico">${V.icon('book-open', 15)}</span><div class="t"><b class="ellip">${esc(e.t)}</b><small>${esc(e.p)} · ${fmtD(e.d)}</small></div><b class="num">${e.h} h</b></div>`).join('')}</div>
              <div class="panel tint mt" style="padding:14px 16px"><div class="row"><span class="orb sm"></span><b style="font-size:13px">AI recommendation</b></div><p class="ink2 mt-s" style="font-size:13px">Weakest KRA is <b>${esc(a.gap)}</b> (${a.sc[a.gap]}/100). Suggested: <b>${esc(course)}</b>.</p><div class="mt-s">${V.ui.btn('Enrol in next session', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'sf-enrol' })}</div></div></div>
            <div><div class="row between"><div><b style="font-size:15px">${a.overall}/100</b> ${V.ui.badge(a.band, bandTone(a.band))}<p class="muted" style="font-size:12.5px">Appraisal ${V.session} · ${esc(a.status)}</p></div>${V.ui.btn('Full appraisal', { kind: 'soft', size: 'sm', icon: 'arrow-up-right', act: 'sf-apr' })}</div><div id="sf-radar" class="mt-s"></div>
              ${V.ui.kv([['Lesson observations', a.obsAvg != null ? `${a.obsAvg.toFixed(1)} / 4 (${p.obs.length})` : '—'], ['Result impact', `${a.impact >= 0 ? '+' : ''}${a.impact} pts vs group`], ['Parent feedback', `${a.parent} / 5 (${a.responses} responses)`]])}</div></div>`;
        const rd = body.querySelector('#sf-radar'); if (rd) V.chart.radar(rd, { axes: ['Teaching', 'Outcomes', 'Growth', 'Feedback', 'Co-curricular', 'Conduct'], series: [{ name: firstName(s.name), values: KRAS.map(([k2]) => a.sc[k2]) }], size: 250 });
      }
      if (k === 'docs') {
        const rows = [
          ['shield-check', 'Police verification', s.verification === 'Verified' ? `Verified ${V.fmt.date(dc.verOn)} · valid till ${V.fmt.date(p.verTill)}` : dc.verInit ? `Submitted to local police ${V.fmt.date(dc.verInit)} · typical turnaround 10–21 days` : s.verification === 'Expired' ? `Expired ${V.fmt.date(p.verTill)} — renewal required (3-year cycle)` : 'Not initiated — required before unsupervised child contact', s.verification === 'Verified' ? ['Verified', 'good'] : dc.verInit ? ['In process', 'info'] : [s.verification, VER[s.verification]], s.verification === 'Verified' || dc.verInit ? null : ['Initiate', 'doc-ver']],
          dc.medReq ? ['heart-pulse', s.role === 'Driver' ? 'Medical fitness (incl. eyesight)' : 'Medical fitness (annual)', `Last ${V.fmt.date(dc.med)} · next due ${V.fmt.date(dc.medDue)}`, dc.medLeft < 0 ? ['Overdue', 'bad'] : dc.medLeft <= 30 ? ['Due soon', 'warn'] : ['Valid', 'good'], dc.medOk ? null : ['Book check', 'doc-med']] : ['heart-pulse', 'Medical fitness', `Pre-employment check ${V.fmt.date(s.joined)} · annual check not required for this role`, ['On file', 'good'], null],
          ['shield', 'POCSO & child-safeguarding training', dc.pocso ? `Completed ${V.fmt.date(dc.pocso)} · annual refresher` : dc.pocsoAssigned ? `E-module assigned ${V.fmt.date(dc.pocsoAssigned)} · due in 14 days` : 'Not completed this session', dc.pocsoOk ? ['Done', 'good'] : dc.pocsoAssigned ? ['Assigned', 'info'] : ['Due', 'warn'], dc.pocsoOk || dc.pocsoAssigned ? null : ['Assign', 'doc-pocso']],
          ['file', 'Appointment letter & code of conduct', `Signed ${V.fmt.date(s.joined)}`, ['On file', 'good'], null],
          ['id', 'Identity & address proof', 'Aadhaar (masked) · PAN ' + p.pan, ['Verified', 'good'], null],
          ['cap', 'Qualification certificates', p.quals.map((q) => q.split(' · ')[0]).join(', '), ['Verified', 'good'], null],
          ['scale', 'Self-declaration — no criminal record', 'Annual declaration under the child-protection policy', ['On file', 'good'], null],
        ];
        body.innerHTML = `<div class="list" style="margin:0 -20px">${rows.map(([ic, t, sub, b, act]) => `<div class="li"><span class="ico ${b[1] === 'good' ? 'good' : b[1] === 'info' ? 'info' : b[1] === 'bad' ? 'bad' : 'warn'}">${V.icon(ic, 16)}</span><div class="t"><b>${esc(t)}</b><small>${esc(sub)}</small></div>${V.ui.badge(b[0], b[1])}${act ? V.ui.btn(act[0], { kind: 'soft', size: 'xs', act: act[1] }) : ''}</div>`).join('')}</div>`;
      }
      if (k === 'pay') {
        const pc = V.payCalc ? V.payCalc(s.salary, { state: sc.state }) : null;
        const loans = V.db.has('staffLoans') ? V.db.where('staffLoans', (l) => l.staffId === s.id && l.status === 'Active') : [];
        body.innerHTML = `<div class="kpis" style="box-shadow:none;background:var(--panel-2)">${[['Monthly gross', V.fmt.inr(s.salary)], ['Net take-home (est.)', pc ? V.fmt.inr(pc.net) : '—'], ['Annual CTC', pc ? V.fmt.inrc(pc.ctcMonth * 12) : V.fmt.inrc(s.salary * 12.6)]].map(([l, v]) => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v" style="font-size:22px">${v}</div></div>`).join('')}</div>
          ${pc ? `<div class="grid g2 mt" style="gap:22px"><div><b style="font-size:13px">Earnings</b>${V.ui.kv([['Basic', V.fmt.inr(pc.basic)], ['Dearness allowance', V.fmt.inr(pc.da)], ['HRA', V.fmt.inr(pc.hra)], ['Transport', V.fmt.inr(pc.ta)], ['Special allowance', V.fmt.inr(pc.special)]])}</div><div><b style="font-size:13px">Deductions</b>${V.ui.kv([['Provident fund', V.fmt.inr(pc.pf)], ['ESI', pc.esi ? V.fmt.inr(pc.esi) : 'Not applicable'], ['TDS (new regime)', V.fmt.inr(pc.tds)], ['Loan / advance EMI', loans.length ? V.fmt.inr(V.sum(loans, (l) => l.emi)) : '—']])}</div></div>` : ''}
          <p class="muted mt" style="font-size:12.5px">PAN ${esc(p.pan)} · UAN ${esc(p.uan)} · salary account ••${esc(p.acct)} (IFSC verified)</p>
          <div class="row gap-s mt">${V.ui.btn('View latest payslip', { kind: 'primary', size: 'sm', icon: 'receipt', act: 'sf-slip' })}${V.ui.btn('Open payroll', { kind: 'soft', size: 'sm', icon: 'arrow-up-right', act: 'sf-payroll' })}</div>`;
      }
    }
    V.bind(d.el, {
      sftab: (b) => show(b.dataset.v),
      'sf-leave': () => V.applyLeave(s, () => { show('leave'); V.refresh(); }),
      'sf-apr': () => openAppraisal(s),
      'sf-enrol': () => { enrol(s); show('growth'); },
      'sf-slip': () => (V.openPayslip ? V.openPayslip(s.id) : V.go('payroll/payslips?staff=' + s.id)),
      'sf-payroll': () => { d.close(); V.go('payroll/payslips?staff=' + s.id); },
      'doc-ver': () => { initiateVerif([s]); d.el.querySelector('.sf-badges').innerHTML = badges(); show('docs'); V.refresh(); },
      'doc-med': () => { bookMedical([s]); show('docs'); V.refresh(); },
      'doc-pocso': () => { assignPocso([s]); d.el.querySelector('.sf-badges').innerHTML = badges(); show('docs'); V.refresh(); },
    });
    show(tab);
    return d;
  };

  const cpdEntries = (s) => {
    const r = V.seeded(V.hash(s.id + '|cpd')); const out = []; let left = s.cpd - V.sum(s.cpdLog || [], (e) => e.h);
    const cat = [['Values education & HPC assessment', 'CBSE Centre of Excellence, Delhi'], ['Cyber safety for schools', 'Group IT & academics'], ['NEP 2020 & NCF-SE orientation', 'Group academic team'], [`Subject enrichment — ${s.subject || 'pedagogy'}`, 'In-school (peer-led)'], ['Experiential learning & art integration', 'DIKSHA (online)'], ['Classroom management', 'In-school (peer-led)'], ['First aid & emergency response', 'Infirmary team'], ['Digital pedagogy', 'DIKSHA (online)']];
    let i = 0;
    while (left > 0 && i < 8) { const h = Math.min(left, r.pick([3, 4, 6, 6, 8, 12])); const [t, p] = cat[i % cat.length]; out.push({ t, p, h, d: V.iso(V.addDays(V.today, -r.int(8 + i * 18, 20 + i * 22))) }); left -= h; i++; }
    return out;
  };
  function enrol(s) {
    const a = apr(s);
    const ws = V.sortBy(V.db.where('workshops', (w) => w.date > V.iso(V.today) && (!w.schoolId || w.schoolId === s.schoolId) && w.enrolled < w.seats), (w) => (w.focus === a.gap ? 0 : 1) + w.date)[0];
    if (!ws) return V.toast('No upcoming workshop with seats — added to the next CBSE COE batch waitlist', { tone: 'warn' });
    if (ws.ids.includes(s.id)) return V.toast(`${s.name} is already enrolled in “${ws.title}”`, { tone: 'info' });
    ws.ids.push(s.id); ws.enrolled++; V.save();
    V.log(`Enrolled ${s.name} in “${ws.title}” (${ws.hours} h, ${fmtD(ws.date)})`, { module: 'hr', schoolId: s.schoolId });
    V.toast(`**${s.name}** enrolled in “${ws.title}” · ${V.fmt.date(ws.date, 'day')} · ${ws.hours} h — calendar invite sent`, { tone: 'good' });
  }
  function logHours(s, onDone) {
    V.ui.form({
      title: 'Log CPD hours', sub: s ? `${s.name} · ${s.cpd} of ${TARGET} h so far` : 'Certificates are verified by the coordinator before hours count',
      voiceSample: 'teacher Neha Gupta, course competency based assessment, provider CBSE Centre of Excellence, 6 hours, date 2 December, certificate yes',
      values: { staff: s ? plain(s.name) : '', date: V.iso(V.today), provider: 'CBSE Centre of Excellence, Delhi', cert: true },
      fields: [
        { key: 'staff', label: 'Teacher', required: true, aliases: ['teacher', 'staff', 'for'] },
        { key: 'course', label: 'Course / workshop', required: true, aliases: ['course', 'workshop', 'training', 'topic'] },
        { key: 'provider', label: 'Provider', type: 'select', options: ['CBSE Centre of Excellence, Delhi', 'Group academic team', 'In-school (peer-led)', 'DIKSHA (online)', 'University / external'], aliases: ['provider', 'by', 'conducted by'] },
        { key: 'hours', label: 'Hours', type: 'number', required: true, aliases: ['hours', 'ghante', 'duration'] },
        { key: 'date', label: 'Date', type: 'date', aliases: ['date', 'on'] },
        { key: 'cert', label: 'Certificate', type: 'checkbox', text: 'Certificate uploaded', aliases: ['certificate'] },
      ],
      submitLabel: 'Log hours', submitIcon: 'check',
      onOpen: (m) => staffDatalist(m, 'staff'),
      onSubmit: (v) => {
        const st = s || findStaffByName(v.staff, V.db.scope('staff', (x) => x.type === 'Teaching')); if (!st) { V.toast(`No teacher called “${v.staff}”`, { tone: 'warn' }); return false; }
        const h = V.clamp(Math.round(+v.hours || 0), 1, 40);
        st.cpd += h; st.cpdLog = [{ t: v.course, p: v.provider, h, d: v.date || V.iso(V.today) }].concat(st.cpdLog || []).slice(0, 6); V.save();
        V.log(`Logged ${h} CPD hours for ${st.name} — ${v.course}`, { module: 'hr', schoolId: st.schoolId });
        V.toast(`${h} h logged for **${st.name}** — now ${st.cpd} / ${TARGET}`, { tone: 'good' });
        onDone ? onDone() : V.refresh();
      },
    });
  }

  /* ------------------------------------------------------- appraisal */
  function apprText(s) {
    const a = apr(s); const p = prof(s); const sc = V.schoolOf(s.schoolId);
    const best = V.sortBy(KRAS.map(([k]) => k), (k) => -a.sc[k])[0];
    const inc = a.band === 'Outstanding' ? 12 : a.band === 'Exceeds' ? 9 : a.band === 'Meets' ? 6 : 3;
    const ws = V.db.find('workshops', (w) => w.focus === a.gap && w.date > V.iso(V.today));
    return `**${s.name}** (${roleLine(s)}, ${sc.short}) closes the ${V.session} cycle at **${a.overall}/100 — ${a.band}**. ${p.obs.length ? `Lesson observations average **${a.obsAvg.toFixed(1)}/4** across ${p.obs.length} visit${p.obs.length > 1 ? 's' : ''}; the latest focused on ${p.obs[0].focus.toLowerCase()}. ` : ''}${s.classTeacherOf || s.subject ? `Their ${s.subject || ''} classes show a **${a.impact >= 0 ? '+' : ''}${a.impact}-point value-add** against the group average for the same grades. ` : ''}Parent feedback is **${a.parent}/5** from ${a.responses} responses. Strongest area: **${best}** (${a.sc[best]}); growth area: **${a.gap}** (${a.sc[a.gap]}). CPD stands at **${s.cpd} of ${TARGET} hours**. Recommendation: **${inc}% merit increment** from April${ws ? ` and a nomination for “${ws.title}” on ${fmtD(ws.date)}` : ''}${a.band === 'Needs support' ? ', with a 90-day support plan and a mentor from the department' : ''}.`;
  }
  function openAppraisal(s) {
    const a = apr(s); const p = prof(s);
    V.ui.drawer({
      size: 'wide', head: `<div style="margin-right:6px">${V.ui.avatar(s.name, { size: 52 })}</div>`, title: `Appraisal — ${esc(s.name)}`, sub: `${esc(roleLine(s))} · ${esc(short(s.schoolId))} · cycle ${V.session} · ${esc(a.status)}`,
      body: `<div class="grid g2" style="gap:24px"><div>
          <div class="row" style="gap:16px">${V.chart.ring(a.overall / 100, { size: 84, stroke: 8, label: String(a.overall), fs: 18, color: `var(--${bandTone(a.band) === 'warn' ? 's4' : bandTone(a.band) === 'neutral' ? 's1' : bandTone(a.band) === 'info' ? 's1' : 'good'})` })}<div><b style="font-size:16px">${esc(a.band)}</b><p class="muted">Weighted across six KRAs · rating ${s.rating.toFixed(1)} / 5</p></div></div>
          <table class="tbl mt"><thead><tr><th>KRA</th><th class="r">Weight</th><th>Score</th></tr></thead><tbody>${KRAS.map(([k, w]) => `<tr><td>${esc(k)}</td><td class="r num">${w}%</td><td><div class="row gap-s">${V.ui.progress(a.sc[k] / 100, { tone: a.sc[k] < 62 ? 'warn' : a.sc[k] >= 86 ? 'good' : '', w: 90 })}<span class="num">${a.sc[k]}</span></div></td></tr>`).join('')}</tbody></table></div>
        <div><div id="apr-radar"></div>${V.ui.kv([['Result impact', `${a.impact >= 0 ? '+' : ''}${a.impact} pts value-add`], ['Parent feedback', `${a.parent} / 5 · ${a.responses} responses`], ['CPD', `${s.cpd} / ${TARGET} h`]])}</div></div>
        <b style="font-size:13.5px;display:block;margin:20px 0 8px">Lesson observations</b>${p.obs.length ? V.ui.timeline(p.obs.map((o) => ({ time: `${V.fmt.date(o.date)} · ${o.by}`, title: `${o.score} / 4 — ${o.focus}`, tone: o.score >= 3.4 ? 'good' : o.score >= 2.8 ? 'brand' : 'warn' }))) : '<p class="muted">No observations recorded.</p>'}
        <div class="row between mt"><b style="font-size:13.5px">AI-drafted appraisal summary</b>${V.ui.btn('Draft summary', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'apr-draft' })}</div>
        <div class="hr-sum mt-s" id="apr-sum">Vidyora drafts a balanced summary from observations, results, feedback and CPD. You edit and sign off.</div>`,
      actions: [{ label: 'Send for self-review', kind: 'ghost', icon: 'send', keepOpen: true, onClick: () => setApr(s, 'Self-review', 'Sent for self-review') }, { label: 'Finalise & close', kind: 'primary', icon: 'check', onClick: () => setApr(s, 'Closed', `Appraisal closed at ${a.overall}/100 (${a.band})`) }],
      onOpen: (api) => {
        V.chart.radar(api.el.querySelector('#apr-radar'), { axes: ['Teaching', 'Outcomes', 'Growth', 'Feedback', 'Co-curricular', 'Conduct'], series: [{ name: firstName(s.name), values: KRAS.map(([k]) => a.sc[k]) }], size: 250 });
        V.bind(api.el, { 'apr-draft': async (b) => { const el = api.el.querySelector('#apr-sum'); b.classList.add('busy'); el.innerHTML = '<div class="shimmer" style="width:92%"></div><div class="shimmer mt-s" style="width:80%"></div><div class="shimmer mt-s" style="width:60%"></div>'; await V.ai.think(600, 1000); await V.ai.typewrite(el, V.md(apprText(s))); b.classList.remove('busy'); V.log(`AI drafted appraisal summary for ${s.name}`, { module: 'hr', schoolId: s.schoolId }); } });
      },
    });
  }
  function setApr(s, status, msg) {
    const k = V.kv('hrApr', {}); k[s.id] = { status, at: Date.now() }; V.save(); APR.clear();
    V.log(`${msg} — ${s.name}`, { module: 'hr', schoolId: s.schoolId });
    V.toast(`${msg} — **${s.name}**`, { tone: 'good' }); V.refresh();
  }

  /* ------------------------------------------------------ recruitment */
  V.candidateForm = (pre = {}, onDone) => {
    const ops = V.db.scope('openings', (o) => o.status === 'Open');
    const op0 = pre.openingId ? V.db.get('openings', pre.openingId) : ops.find((o) => pre.post && o.post.toLowerCase() === pre.post.toLowerCase()) || null;
    V.ui.form({
      title: 'Add candidate', sub: 'AI scores the CV against the requisition and CBSE eligibility as soon as you save',
      voiceSample: 'candidate name Aditi Bansal, post PGT Physics, experience 6 years, qualification M.Sc. Physics B.Ed., CTET yes, phone 9810033221, expected salary 85000, source employee referral',
      values: { post: op0 ? op0.id : '', ctet: false, source: 'Career page', notice: 30 },
      fields: [
        { key: 'name', label: 'Candidate name', required: true, aliases: ['candidate name', 'name', 'candidate', 'naam'] },
        { key: 'post', label: 'Post / opening', type: 'select', options: ops.map((o) => ({ value: o.id, label: `${o.post} — ${short(o.schoolId)}` })), required: true, aliases: ['post', 'position', 'opening', 'for the post of'] },
        { key: 'exp', label: 'Experience (years)', type: 'number', aliases: ['experience', 'years of experience', 'exp'] },
        { key: 'qual', label: 'Qualification', required: true, aliases: ['qualification', 'degree', 'qualified'] },
        { key: 'ctet', label: 'CTET', type: 'checkbox', text: 'CTET cleared', aliases: ['ctet'] },
        { key: 'cbse', label: 'CBSE experience', type: 'checkbox', text: 'Has taught CBSE curriculum', aliases: ['cbse', 'cbse experience'] },
        { key: 'phone', label: 'Mobile', type: 'tel', required: true, aliases: ['phone', 'mobile', 'number'] },
        { key: 'email', label: 'E-mail', type: 'email', aliases: ['email', 'mail'] },
        { key: 'expected', label: 'Expected salary (₹ / month)', type: 'number', aliases: ['expected salary', 'expected', 'salary expectation'] },
        { key: 'notice', label: 'Notice period (days)', type: 'number', aliases: ['notice', 'notice period'] },
        { key: 'source', label: 'Source', type: 'select', options: ['Career page', 'Job portal', 'Employee referral', 'Campus drive', 'Walk-in', 'Teacher network'], aliases: ['source', 'came through'] },
        { key: 'current', label: 'Current employer', aliases: ['currently at', 'current school', 'working at'] },
      ],
      submitLabel: 'Add & screen with AI', submitIcon: 'sparkles',
      onOpen: (m) => { if (!op0 && pre.post) { const n = m.el.querySelector('.vf-note'); if (n) n.innerHTML = `No open requisition for <b>${esc(pre.post)}</b> in this view — pick the closest opening or raise one.`; } },
      onSubmit: (v) => {
        const op = V.db.get('openings', v.post); if (!op) return false;
        const c = V.db.add('candidates', { schoolId: op.schoolId, openingId: op.id, name: v.name, gender: '', post: op.post, role: op.role, subject: op.subject, stage: 'applied', exp: Math.round(+v.exp || 0), qual: v.qual, ctet: !!v.ctet, cbse: !!v.cbse, notice: +v.notice || 30, expected: +v.expected || Math.round((op.band[0] + op.band[1]) / 2), current: v.current || '—', source: v.source || 'Career page', phone: v.phone, email: v.email, applied: V.iso(V.today), demo: null, interview: null, offer: null });
        const cs = cvScore(c);
        if (cs.score >= 70) c.stage = 'screened'; V.save();
        V.log(`Added candidate ${c.name} for ${op.post} (${short(op.schoolId)}) — AI score ${cs.score}`, { module: 'hr', schoolId: op.schoolId });
        V.toast(`**${c.name}** added · AI score **${cs.score}**${cs.score >= 70 ? ' — auto-moved to Screened' : ' — kept in Applied for manual review'}`, { tone: 'ai', action: { label: 'Open', run: () => openCandidate(c) } });
        onDone ? onDone(c) : V.refresh();
      },
    });
  };
  function scheduleDemo(c, onDone) {
    const sc = V.schoolOf(c.schoolId); const obs = V.db.where('staff', (x) => x.schoolId === c.schoolId && ['Vice Principal', 'Coordinator'].includes(x.role));
    V.ui.form({
      title: `Schedule demo class — ${c.name}`, sub: `${c.post} · ${sc.short} · AI picked the earliest free period in a matching section`,
      voiceSample: 'demo on Tuesday at 10:30 am, class 11 A, topic electromagnetic induction, mode in class',
      values: { date: V.iso(V.addDays(V.today, 2)), time: '10:30', cls: c.role === 'PGT' ? '11A' : c.role === 'TGT' ? '8A' : '3B', topic: c.demo ? c.demo.topic : '', observer: obs[0] ? obs[0].id : '', mode: 'In class' },
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['date', 'on', 'demo on'] },
        { key: 'time', label: 'Time', type: 'time', required: true, aliases: ['time', 'at'] },
        { key: 'cls', label: 'Class / section', required: true, aliases: ['class', 'section'] },
        { key: 'topic', label: 'Topic', required: true, aliases: ['topic', 'chapter', 'on the topic'] },
        { key: 'observer', label: 'Observer', type: 'select', options: obs.map((o) => ({ value: o.id, label: `${o.name} (${o.role})` })), aliases: ['observer', 'observed by'] },
        { key: 'mode', label: 'Mode', type: 'select', options: ['In class', 'Online (recorded)'], aliases: ['mode'] },
      ],
      submitLabel: 'Schedule & notify', submitIcon: 'calendar',
      onSubmit: (v) => {
        c.demo = { date: v.date, time: v.time, cls: v.cls, topic: v.topic, rating: null }; if (STAGES.findIndex((x) => x.id === c.stage) < 2) c.stage = 'demo'; V.save();
        V.log(`Scheduled demo class for ${c.name} (${c.post}) on ${fmtD(v.date)} ${v.time}, ${v.cls}`, { module: 'hr', schoolId: c.schoolId });
        V.toast(`Demo for **${c.name}** on ${V.fmt.date(v.date, 'day')} at ${v.time} · ${v.cls} — candidate & observer notified`, { tone: 'good' });
        onDone ? onDone() : V.refresh();
      },
    });
  }
  function printOffer(c) {
    const sc = V.schoolOf(c.schoolId); const ctc = (c.offer && c.offer.ctc) || c.expected; const pc = V.payCalc ? V.payCalc(ctc, { state: sc.state }) : null;
    const join = (c.offer && c.offer.joining) || V.iso(V.addDays(V.today, 30));
    V.ui.print(`Offer letter — ${c.name}`, `<div style="display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:12px"><div><h2 style="font-size:20px">${esc(sc.name)}</h2><div style="color:#555">${esc(sc.campus)}, ${esc(sc.city)} · Affiliated to CBSE (No. ${sc.affiliation}) · A unit of Aranya Education Society</div></div><div style="text-align:right;color:#555">Ref. ${sc.code}/HR/OL/${V.today.getFullYear()}/${String(V.hash(c.id) % 900 + 100)}<br>${V.fmt.date(V.today)}</div></div>
      <p style="margin-top:22px">Dear ${esc(c.name)},</p><p style="margin-top:10px;line-height:1.7">Further to your demo class and interview, we are pleased to offer you the position of <b>${esc(c.post)}</b> at ${esc(sc.name)}, ${esc(sc.campus)}, with effect from <b>${V.fmt.date(join)}</b>. Your monthly gross salary will be <b>${V.fmt.inr(ctc)}</b>, structured as below. You will be on probation for one year.</p>
      ${pc ? `<table style="margin-top:14px"><tr><th>Component</th><th style="text-align:right">Monthly (₹)</th><th style="text-align:right">Annual (₹)</th></tr>${[['Basic', pc.basic], ['Dearness allowance', pc.da], ['House rent allowance', pc.hra], ['Transport allowance', pc.ta], ['Special allowance', pc.special], ['Gross salary', pc.gross], ['Employer PF contribution', pc.erPf], ['Gratuity (provision)', pc.gratuity], ['Cost to school', pc.ctcMonth]].map(([k, v], i) => `<tr style="${i === 5 || i === 8 ? 'font-weight:700' : ''}"><td>${k}</td><td style="text-align:right">${V.fmt.num(v)}</td><td style="text-align:right">${V.fmt.num(v * 12)}</td></tr>`).join('')}</table>` : ''}
      <p style="margin-top:16px;font-weight:600">This offer is subject to:</p><ol style="line-height:1.8;color:#333"><li>Police verification and a self-declaration of no criminal record, as required under the school’s child-protection policy and the POCSO Act.</li><li>Medical fitness certificate from a registered medical practitioner.</li><li>Verification of original certificates (${esc(c.qual)})${['TGT', 'PRT', 'NTT'].includes(c.role) ? ' and CTET score card' : ''}.</li><li>Completion of the POCSO & child-safeguarding induction module within 14 days of joining.</li><li>Relieving letter from your current employer.</li></ol>
      <p style="margin-top:14px;line-height:1.7">Please sign and return a copy of this letter within seven days to confirm acceptance.</p><div style="display:flex;justify-content:space-between;margin-top:46px"><div>${esc(sc.principal)}<br><span style="color:#666">Principal</span></div><div>Accepted by<br><span style="color:#666">${esc(c.name)} · date</span></div></div>`);
    V.log(`Generated offer letter for ${c.name} (${c.post})`, { module: 'hr', schoolId: c.schoolId });
  }
  function moveCand(c, col) {
    const prev = c.stage; c.stage = col;
    if (col === 'demo' && !c.demo) c.demo = { date: V.iso(V.addDays(V.today, 2)), time: '10:30', cls: c.role === 'PGT' ? '11A' : '8A', topic: 'Candidate’s choice', rating: null };
    if (col === 'interview' && !c.interview) c.interview = { date: V.iso(V.addDays(V.today, 3)), panel: 'Principal · Vice Principal · HoD', score: null };
    if (col === 'offer' && !c.offer) { const op = V.db.get('openings', c.openingId); c.offer = { ctc: op ? Math.min(op.band[1], c.expected) : c.expected, joining: V.iso(V.addDays(V.today, Math.max(14, c.notice))), sent: V.iso(V.today), accepted: false }; }
    V.save();
    if (col === 'joined') {
      const sc = V.schoolOf(c.schoolId); const seq = V.db.where('staff', (x) => x.schoolId === sc.id).length + 1; const teaching = TEACH.includes(c.role) || c.role === 'Counsellor';
      const nm = `${c.gender === 'M' ? 'Mr.' : 'Ms.'} ${c.name}`;
      const rec = V.db.add('staff', { id: `sf-${sc.id}-n${Date.now().toString(36)}`, schoolId: sc.id, empId: `${sc.code}-${TEACH.includes(c.role) ? 'T' : 'S'}-${1000 + seq}`, name: nm, gender: c.gender || 'F', type: TEACH.includes(c.role) ? 'Teaching' : 'Non-teaching', role: c.role, dept: c.subject || c.role, subject: TEACH.includes(c.role) ? c.subject : null, classTeacherOf: null, phone: c.phone, email: `${plain(c.name).toLowerCase().replace(/[^a-z]+/g, '.')}@aranya.example.com`, joined: V.iso(V.today), qualification: c.qual, salary: (c.offer && c.offer.ctc) || c.expected, today: 'P', leave: { cl: 2, el: 0, sl: 2 }, cpd: 0, verification: 'Pending', verifInit: V.iso(V.today), rating: 4.0, agency: null });
      const op = V.db.get('openings', c.openingId); if (op) { op.positions = Math.max(0, op.positions - 1); if (!op.positions) op.status = 'Filled'; V.save(); }
      V.log(`${c.name} joined as ${c.post} — employee ${rec.empId} created`, { module: 'hr', schoolId: sc.id });
      V.notify({ title: `${c.name} joined — ${c.post}`, text: `${sc.short} · employee record ${rec.empId} created; verification & POCSO induction started.`, tone: 'good', icon: 'user-plus', schoolId: sc.id, href: 'hr' });
      V.toast(`**${c.name}** joined — employee **${rec.empId}** created${teaching ? ', induction & POCSO module assigned' : ''}`, { tone: 'good', action: { label: 'Open', run: () => V.openStaff(rec.id) } });
    } else {
      V.log(`Moved candidate ${c.name} from ${STAGES.find((x) => x.id === prev).label} to ${STAGES.find((x) => x.id === col).label}`, { module: 'hr', schoolId: c.schoolId });
      V.toast(`${c.name} → **${STAGES.find((x) => x.id === col).label}**${col === 'offer' ? ` · offer ${V.fmt.inr(c.offer.ctc)}/month` : ''}`, { tone: 'good', action: col === 'offer' ? { label: 'Offer letter', run: () => printOffer(c) } : col === 'demo' ? { label: 'Reschedule', run: () => scheduleDemo(c) } : null });
    }
  }
  function openCandidate(c) {
    const cs = cvScore(c); const sc = V.schoolOf(c.schoolId); const si = STAGES.findIndex((x) => x.id === c.stage); const nxt = STAGES[si + 1];
    const tl = [{ time: V.fmt.date(c.applied), title: `Applied via ${c.source}`, tone: 'good' }];
    if (si >= 1) tl.push({ time: 'AI screening', title: `Score ${cs.score} — shortlisted`, tone: 'good' });
    if (c.demo) tl.push({ time: `${V.fmt.date(c.demo.date)} · ${c.demo.time}`, title: `Demo class · ${c.demo.cls} · ${c.demo.topic}${c.demo.rating ? ' — rated ' + c.demo.rating + '/5' : ''}`, tone: c.demo.rating ? 'good' : 'brand' });
    if (c.interview) tl.push({ time: V.fmt.date(c.interview.date), title: `Interview · ${c.interview.panel}${c.interview.score ? ' — ' + c.interview.score + '/5' : ''}`, tone: c.interview.score ? 'good' : 'brand' });
    if (c.offer) tl.push({ time: V.fmt.date(c.offer.sent), title: `Offer ${V.fmt.inr(c.offer.ctc)}/month · joining ${fmtD(c.offer.joining)}${c.offer.accepted ? ' — accepted' : ' — awaiting acceptance'}`, tone: c.offer.accepted ? 'good' : 'warn' });
    V.ui.drawer({
      size: 'wide', head: `<div style="margin-right:6px">${V.ui.avatar(c.name, { size: 52 })}</div>`, title: `${esc(c.name)} ${V.ui.badge(STAGES[si].label, 'brand')}`, sub: `${esc(c.post)} · ${esc(sc.short)} · applied ${V.fmt.date(c.applied)} via ${esc(c.source)}`,
      body: `<div class="grid g2" style="gap:24px"><div><div class="row" style="gap:16px">${V.chart.ring(cs.score / 100, { size: 84, stroke: 8, label: String(cs.score), fs: 18, color: `var(--${scTone(cs.score) === 'warn' ? 's4' : scTone(cs.score) === 'info' ? 's1' : 'good'})` })}<div><b style="font-size:15px">AI CV screening</b><p class="muted">Scored against the requisition, CBSE eligibility and the pay band · explainable</p></div></div>
          <div class="list hr-why mt">${cs.why.map(([t, x]) => `<div class="li"><span class="ico ${t}">${V.icon(t === 'good' ? 'check' : 'alert', 15)}</span><div class="t"><small style="color:var(--ink-2);font-size:13px">${esc(x)}</small></div></div>`).join('')}</div></div>
        <div>${V.ui.kv([['Qualification', esc(c.qual)], ['Experience', `${c.exp} years`], ['CTET', c.ctet ? 'Cleared' : ['TGT', 'PRT', 'NTT'].includes(c.role) ? 'Not cleared' : 'Not required'], ['Currently', esc(c.current)], ['Notice period', `${c.notice} days`], ['Expected', `${V.fmt.inr(c.expected)} / month`], ['Mobile', V.fmt.phone(c.phone)], ['E-mail', esc(c.email || '—')]])}
          <b style="font-size:13.5px;display:block;margin:18px 0 8px">Timeline</b>${V.ui.timeline(tl)}</div></div>`,
      actions: [
        { label: 'Reject', kind: 'danger', icon: 'x', keepOpen: true, onClick: async (api) => { if (!(await V.ui.confirm({ title: `Reject ${c.name}?`, text: 'A courteous regret e-mail goes out and the profile stays in the talent pool for 12 months (DPDP retention rule).', yes: 'Reject', tone: 'danger' }))) return; V.db.remove('candidates', c.id); V.log(`Rejected candidate ${c.name} (${c.post})`, { module: 'hr', schoolId: c.schoolId }); V.toast(`${c.name} rejected — regret e-mail sent`, { tone: 'warn' }); api.close(); V.refresh(); } },
        { label: 'Schedule demo', kind: 'soft', icon: 'calendar', keepOpen: true, onClick: (api) => scheduleDemo(c, () => { api.close(); V.refresh(); }) },
        { label: 'Offer letter', kind: 'soft', icon: 'printer', keepOpen: true, onClick: () => printOffer(c) },
        nxt ? { label: `Move to ${nxt.label}`, kind: 'primary', icon: 'arrow-right', onClick: () => { moveCand(c, nxt.id); V.refresh(); } } : { label: 'Close', kind: 'primary' },
      ],
    });
  }

  /* ---------------------------------------------------- automations */
  const AUTO = {
    'hr-ver': { title: 'Verification expiry watch', when: 'Daily · 7:00 am', icon: 'shield-check', desc: 'Opens police-verification renewals for staff whose clearance has expired or lapses within 30 days', run: () => { const n = initiateVerif(V.db.scope('staff', (s) => s.verification === 'Expired'), true); return n ? `Opened ${n} renewal request${n > 1 ? 's' : ''}` : 'No expired clearances — nothing to renew'; } },
    'hr-pocso': { title: 'POCSO refresher reminders', when: 'Mondays · 9:00 am', icon: 'shield', desc: 'Assigns the child-safeguarding e-module to anyone untrained this session and nudges on WhatsApp', run: () => { const l = V.db.scope('staff', (s) => !docs(s).pocsoOk && !s.pocsoAssigned); l.forEach((s) => (s.pocsoAssigned = V.iso(V.today))); V.save(); return l.length ? `Assigned to ${l.length} staff` : 'Everyone is trained or assigned'; } },
    'hr-med': { title: 'Medical camp booking', when: '1st of every month', icon: 'heart-pulse', desc: 'Books slots for drivers, attendants, mess and hostel staff whose fitness certificate lapses within 30 days', run: () => { const l = V.db.scope('staff', (s) => !docs(s).medOk); l.forEach((s) => (s.medOn = V.iso(V.addDays(V.today, 3)))); V.save(); return l.length ? `Booked ${l.length} check${l.length > 1 ? 's' : ''} for ${fmtD(V.addDays(V.today, 3))}` : 'No checks due'; } },
    'hr-el': { title: 'Monthly earned-leave credit', when: '1st of every month · 12:05 am', icon: 'calendar', desc: 'Credits 2.5 EL to permanent staff (30 a year), capped at the 300-day accumulation limit', run: () => { const k = autoKv(); const m = V.iso(V.today).slice(0, 7); if (k.elMonth === m) return `Already credited for ${V.MONTHS[V.today.getMonth()]} — next run 1 ${V.MONTHS[(V.today.getMonth() + 1) % 12]}`; const l = V.db.scope('staff', (s) => !s.agency); l.forEach((s) => (s.leave.el = Math.min(300, s.leave.el + 2.5))); k.elMonth = m; V.save(); return `Credited 2.5 EL to ${l.length} staff`; } },
    'hr-lop': { title: 'Unplanned absence → LOP flag', when: 'Daily · 10:00 am', icon: 'alert', desc: 'Staff absent without an approved leave are flagged for loss of pay unless the HoD regularises by 5 pm', run: () => { const l = V.db.scope('staff', (s) => s.today === 'A'); return l.length ? `Flagged ${l.length} absence${l.length > 1 ? 's' : ''}; HoDs asked to regularise` : 'No unplanned absences today'; } },
    'hr-screen': { title: 'AI CV screening', when: 'On every new application', icon: 'sparkles', desc: 'Scores CVs against the requisition and CBSE eligibility; 70+ moves straight to Screened', run: () => { const l = V.db.scope('candidates', (c) => c.stage === 'applied' && cvScore(c).score >= 70); l.forEach((c) => (c.stage = 'screened')); V.save(); return l.length ? `Moved ${l.length} candidate${l.length > 1 ? 's' : ''} to Screened` : 'No applied candidates scored 70+'; } },
    'hr-cert': { title: 'CPD certificate check', when: 'On every upload', icon: 'file', desc: 'Reads uploaded certificates, matches hours, provider and date, and queues mismatches for the coordinator', run: () => { const n = V.db.scope('staff', (s) => s.type === 'Teaching').length; const k = Math.max(3, Math.round(n / 24)); return `Verified ${k} new certificate${k > 1 ? 's' : ''} · 1 queued (hours on certificate don’t match the claim)`; } },
    'hr-wsrem': { title: 'Workshop reminders', when: '24 h before each session', icon: 'bell', desc: 'Calendar invites to nominees, a reminder the day before, and substitute requests for their periods', run: () => { const ws = V.db.scope('workshops', (w) => w.date > V.iso(V.today) && V.daysBetween(V.today, w.date) <= 7); const n = V.sum(ws, (w) => w.enrolled); return ws.length ? `Reminded ${n} nominees for ${ws.length} session${ws.length > 1 ? 's' : ''} this week` : 'No sessions in the next 7 days'; } },
    'hr-cpd': { title: 'CPD nudges', when: 'Mondays · 8:30 am', icon: 'book-open', desc: 'Teachers behind the pro-rata 50-hour target get a personalised course suggestion', run: () => { const l = V.db.scope('staff', (s) => s.type === 'Teaching' && isTeacher(s) && s.cpd < proRata()); return `Nudged ${l.length} teacher${l.length === 1 ? '' : 's'} with course suggestions`; } },
  };
  const autoPanel = (ids, sub) => V.ui.panel({ title: 'Automations', sub: sub || 'Rules Vidyora runs on its own — run any of them now', flush: true, cls: 'hr-auto', body: `<div class="list">${ids.map((id) => { const a = AUTO[id]; const last = autoKv()[id]; return `<div class="li"><span class="ico ai">${V.icon(a.icon, 16)}</span><div class="t"><b>${esc(a.title)}</b><small>${esc(a.desc)}</small><small style="margin-top:4px">${esc(a.when)} · last run ${last ? V.fmt.rel(last.at) + ' — ' + esc(last.eff) : 'today 7:00 am'}</small></div>${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'auto-run', id })}</div>`; }).join('')}</div>` });
  const runAuto = async (b) => {
    const a = AUTO[b.dataset.id]; if (!a) return;
    b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Running…</span>`;
    await V.ai.think(500, 900);
    const eff = a.run(); const k = autoKv(); k[b.dataset.id] = { at: Date.now(), eff }; V.save();
    V.log(`Ran automation “${a.title}” — ${eff}`, { module: 'hr' });
    V.toast(`**${a.title}** — ${eff}`, { tone: 'ai' }); V.refresh();
  };

  /* ================================================================ RENDER */
  function render(root, ctx) {
    const tab = ctx.sub || 'directory';
    const staff = scopeStaff();
    const teachers = staff.filter(isTeacher);
    const students = V.db.scope('students', (s) => s.status === 'Active');
    const pendLeave = V.db.scope('approvals', (a) => a.type === 'Leave' && a.status === 'Pending');
    const cands = V.db.scope('candidates');
    const ptr = teachers.length ? students.length / teachers.length : 0;
    const compIssues = staff.filter((s) => s.verification !== 'Verified' && !s.verifInit);
    const pg = V.ui.page(root, {
      title: 'People & <b>HR</b>', sub: [`${V.fmt.num(staff.length)} staff`, `${V.fmt.num(teachers.length)} teachers`, `teacher : student 1 : ${ptr.toFixed(1)}`],
      tabs: [{ id: 'directory', label: 'Directory', count: V.fmt.num(staff.length) }, { id: 'leave', label: 'Leave', count: pendLeave.length || null }, { id: 'recruitment', label: 'Recruitment', count: cands.filter((c) => c.stage !== 'joined').length }, { id: 'cpd', label: 'CPD' }, { id: 'appraisal', label: 'Appraisal' }, { id: 'compliance', label: 'Compliance', count: compIssues.length || null }],
      tab,
      actions: [{ label: 'Export', icon: 'download', kind: 'ghost', onClick: () => exportCsv(staff) }, { label: 'Apply leave', icon: 'calendar', kind: 'soft', onClick: () => V.applyLeave() }, { label: 'Add staff', icon: 'user-plus', onClick: () => staffForm() }],
    });
    const acts = { 'auto-run': runAuto, staff: (b) => V.openStaff(b.dataset.id), sw: (b) => V.setSchool(b.dataset.id), go: (b) => V.go(b.dataset.to) };
    V.bind(root, acts);
    ({ directory: tabDirectory, leave: tabLeave, recruitment: tabRecruitment, cpd: tabCpd, appraisal: tabAppraisal, compliance: tabCompliance }[tab] || tabDirectory)(pg, { staff, teachers, students, ptr, pendLeave, cands, compIssues, ctx, root });
  }

  /* ------------------------------------------------------- directory */
  function tabDirectory(pg, d) {
    const { staff, teachers, ptr, ctx } = d;
    const present = staff.filter((s) => s.today === 'P' || s.today === 'OD').length;
    const verGap = staff.filter((s) => s.verification !== 'Verified');
    const contactGap = verGap.filter((s) => CONTACT.includes(s.role) && !s.verifInit);
    const onTrack = teachers.filter((s) => s.cpd >= proRata()).length;
    const open = V.db.scope('openings', (o) => o.status === 'Open');
    const flight = teachers.filter((s) => { const r = V.seeded(V.hash(s.id + '|flight')); return s.rating >= 4.5 && yrsSince(s.joined) > 4 && r.chance(0.35); });
    const ptrs = V.schools().map((s) => ptrOf(s.id)); const worst = V.isGroup() && Math.max(...ptrs) - Math.min(...ptrs) >= 0.8 ? V.sortBy(V.schools(), (s) => -ptrOf(s.id))[0] : null;

    V.ai.strip(pg.ai, [
      contactGap.length ? { tone: 'bad', text: `**${contactGap.length} child-contact staff** (${Object.entries(V.countBy(contactGap, (s) => s.role)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n} ${rolePl(k, n)}`).join(', ')}) have police verification **${contactGap.some((s) => s.verification === 'Expired') ? 'expired or pending' : 'pending'}** and nothing filed yet. CBSE safety norms need it before unsupervised duty.`, action: { label: 'Initiate all now', icon: 'shield-check', run: () => { const n = initiateVerif(contactGap, true); return `Verification filed for ${n} staff — duty roster flags them as supervised-only until cleared`; } }, secondary: { label: 'Compliance', go: 'hr/compliance' } } : null,
      { tone: 'warn', text: `**${teachers.length - onTrack} teachers** are behind the pro-rata CPD target (${proRata()} of ${TARGET} h by today). ${teachers.filter((s) => s.cpd < 20).length} have under 20 hours with ${12 - Math.round(sessFrac() * 12)} months left.`, action: { label: 'Nominate for next workshops', icon: 'book-open', run: () => { const l = V.sortBy(teachers.filter((s) => s.cpd < proRata()), (s) => s.cpd).slice(0, 12); l.forEach((s) => { const a = apr(s); const ws = V.db.find('workshops', (w) => w.date > V.iso(V.today) && (!w.schoolId || w.schoolId === s.schoolId) && w.focus === a.gap && w.enrolled < w.seats) || V.db.find('workshops', (w) => w.date > V.iso(V.today) && !w.schoolId && w.enrolled < w.seats); if (ws && !ws.ids.includes(s.id)) { ws.ids.push(s.id); ws.enrolled++; } }); V.save(); V.log(`Nominated ${l.length} teachers behind on CPD for gap-matched workshops`, { module: 'hr' }); return `${l.length} furthest-behind teachers nominated to gap-matched workshops`; } }, secondary: { label: 'CPD', go: 'hr/cpd' } },
      flight.length ? { tone: 'info', text: `Retention model flags **${flight.length} high performers** (rating 4.5+, 4+ years, pay below band median) as moderate flight risk${flight[0] ? ` — e.g. ${flight[0].name}, ${roleLine(flight[0])}` : ''}.`, action: { label: 'Open retention review', icon: 'heart', run: () => { V.log(`Retention review opened for ${flight.length} high-performing teachers`, { module: 'hr' }); V.notify({ title: `Retention review — ${flight.length} teachers`, text: 'High performers below pay-band median. Suggested: mid-year equity adjustment or leadership roles.', tone: 'info', icon: 'heart', href: 'hr/appraisal' }); return `Retention review created for ${flight.length} teachers — principals notified`; } } } : null,
      worst ? { tone: 'warn', text: `**${worst.short}** has the leanest staffing at **1 : ${ptrOf(worst.id).toFixed(1)}** (group 1 : ${ptr.toFixed(1)}). ${open.filter((o) => o.schoolId === worst.id).length} requisitions open there.`, secondary: { label: 'Recruitment', go: 'hr/recruitment' }, action: { label: 'Fast-track its openings', icon: 'zap', run: () => { V.log(`Fast-tracked recruitment for ${worst.short} (PTR 1:${ptrOf(worst.id).toFixed(1)})`, { module: 'hr', schoolId: worst.id }); return `${worst.short} openings marked priority — job portals and referral bonus boosted`; } } } : { tone: 'good', text: `**${open.length} open requisitions** with ${d.cands.filter((c) => ['demo', 'interview', 'offer'].includes(c.stage)).length} candidates in late stages. Projected to close ${Math.max(1, open.length - 2)} before the January term.`, secondary: { label: 'Recruitment', go: 'hr/recruitment' } },
    ].filter(Boolean).slice(0, 4));

    const camp = V.schools().map((sc) => { const st = V.db.where('staff', (s) => s.schoolId === sc.id); const t = st.filter(isTeacher); return { sc, n: st.length, t: t.length, ptr: ptrOf(sc.id), pres: st.filter((s) => s.today === 'P' || s.today === 'OD').length / (st.length || 1), leave: st.filter((s) => s.today === 'Leave' || s.today === 'A').length, ver: st.filter((s) => s.verification !== 'Verified').length, cpd: V.avg(t, (s) => s.cpd), rating: V.avg(st, (s) => s.rating) }; });
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Headcount', value: staff.length, sub: `${teachers.length} teachers · ${staff.filter((s) => s.type === 'Teaching' && !isTeacher(s)).length} leaders · ${staff.filter((s) => s.type !== 'Teaching').length} support`, icon: 'users' },
      { label: 'Teacher : student', value: '1 : ' + ptr.toFixed(1), sub: 'CBSE ceiling 1 : 30', icon: 'school' },
      { label: 'Present today', value: present / (staff.length || 1), fmt: 'pct', sub: `${staff.filter((s) => s.today === 'Leave').length} on leave · ${staff.filter((s) => s.today === 'A').length} absent`, href: 'hr/leave', icon: 'clipboard-check' },
      { label: 'Verification gaps', value: verGap.length, sub: `${staff.filter((s) => s.verification === 'Expired').length} expired · ${staff.filter((s) => s.verification === 'Pending').length} pending`, href: 'hr/compliance', icon: 'shield' },
      { label: 'CPD on track', value: onTrack / (teachers.length || 1), fmt: 'pct', sub: `pro-rata ${proRata()} h of ${TARGET}`, href: 'hr/cpd', icon: 'book-open' },
      { label: 'Open positions', value: V.sum(open, (o) => o.positions), sub: `${d.cands.filter((c) => c.stage !== 'joined').length} in pipeline`, href: 'hr/recruitment', icon: 'briefcase' },
    ])}
      <div class="grid g-21 mt">${V.isGroup() ? V.ui.panel({ title: 'Headcount by campus', sub: 'Teaching and support staff', body: '<div class="chart" id="h1"></div>' }) + V.ui.panel({ title: 'Teacher : student ratio', sub: 'Students per teacher — lower is richer staffing', body: '<div id="h2"></div>' }) : V.ui.panel({ title: 'Headcount by department', sub: 'Top departments by size', body: '<div id="h1"></div>' }) + V.ui.panel({ title: 'Staff mix', sub: 'By function', body: '<div id="h2"></div>' })}</div>
      ${V.isGroup() ? `<div class="mt">${V.ui.panel({ title: 'Campus comparison', sub: 'People health across the group · click a campus to drill in', flush: true, body: `<div class="twrap hr-camp"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Staff</th><th class="r">Teachers</th><th class="r">T : S</th><th>Present today</th><th class="r">Away</th><th class="r">Verif. gaps</th><th>Avg CPD</th><th class="r">Avg rating</th></tr></thead><tbody>${camp.map((c) => `<tr class="clk" data-act="sw" data-id="${c.sc.id}"><td><div class="who"><span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;background:${c.sc.color}">${c.sc.code}</span><div><b>${esc(c.sc.short)}</b><small>${esc(c.sc.type)}</small></div></div></td><td class="r num">${c.n}</td><td class="r num">${c.t}</td><td class="r num">1 : ${c.ptr.toFixed(1)}</td><td><div class="row gap-s">${V.ui.progress(c.pres, { tone: c.pres < 0.92 ? 'warn' : 'good', w: 70 })}<span class="num">${Math.round(c.pres * 100)}%</span></div></td><td class="r num">${c.leave}</td><td class="r">${V.ui.badge(String(c.ver), c.ver > 12 ? 'bad' : c.ver ? 'warn' : 'good')}</td><td><div class="row gap-s">${V.ui.progress(c.cpd / TARGET, { w: 70 })}<span class="num">${Math.round(c.cpd)} h</span></div></td><td class="r num">${c.rating.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>` })}</div>` : ''}
      <section class="panel mt" id="dir"></section>`;
    if (V.isGroup()) {
      bar(pg.body.querySelector('#h1'), { labels: camp.map((c) => c.sc.short), stacked: true, series: [{ name: 'Teaching', values: camp.map((c) => V.db.where('staff', (s) => s.schoolId === c.sc.id && s.type === 'Teaching').length) }, { name: 'Support', values: camp.map((c) => c.n - V.db.where('staff', (s) => s.schoolId === c.sc.id && s.type === 'Teaching').length), color: 'var(--q2)' }], height: 240 });
      V.chart.hbar(pg.body.querySelector('#h2'), { items: V.sortBy(camp, (c) => c.ptr).map((c, i) => ({ label: c.sc.short, sub: `${c.t} teachers`, value: c.ptr, display: '1 : ' + c.ptr.toFixed(1), color: V.chart.color(V.schools().indexOf(c.sc)) })), max: 30 });
    } else {
      const dep = Object.entries(V.countBy(staff, (s) => (isTeacher(s) ? s.subject || s.dept : s.dept))).sort((a, b) => b[1] - a[1]).slice(0, 9);
      V.chart.hbar(pg.body.querySelector('#h1'), { items: dep.map(([k, v], i) => ({ label: k, value: v, color: i < 1 ? 'var(--s1)' : 'var(--s1)' })) });
      const fn = (s) => (s.type === 'Teaching' ? (['Principal', 'Vice Principal', 'Coordinator'].includes(s.role) ? 'Leadership' : 'Teachers') : ['Driver', 'Bus Attendant'].includes(s.role) ? 'Transport' : ['Security Guard', 'Housekeeping', 'Electrician', 'Estate Manager'].includes(s.role) ? 'Estate & security' : ['Warden', 'Mess Staff'].includes(s.role) ? 'Hostel & mess' : 'Admin & student services');
      const mix = V.countBy(staff, fn);
      V.chart.donut(pg.body.querySelector('#h2'), { items: ['Teachers', 'Leadership', 'Admin & student services', 'Transport', 'Estate & security', 'Hostel & mess'].filter((k) => mix[k]).map((k) => ({ label: k, value: mix[k] })), center: { value: V.fmt.num(staff.length), label: 'staff' }, size: 150 });
    }
    const t = V.ui.table(pg.body.querySelector('#dir'), {
      rows: staff, pageSize: 12, search: 'Search staff, ID, subject…', searchKeys: ['name', 'empId', 'subject', 'phone', 'dept', 'role'], selectable: true,
      filters: [
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []),
        { key: 'type', label: 'Type', options: ['Teaching', 'Non-teaching'] },
        { key: 'role', label: 'All roles', options: ALL_ROLES.filter((r) => staff.some((s) => s.role === r)) },
        { key: 'dept', label: 'Department', options: (rows) => [...new Set(rows.map((r) => r.dept))].sort() },
        { key: 'verification', label: 'Verification', options: ['Verified', 'Pending', 'Expired'] },
      ],
      columns: [
        { key: 'name', label: 'Staff', sort: true, render: (s) => V.ui.who(s.name, `${s.empId}${V.isGroup() ? ' · ' + short(s.schoolId) : ''}`) },
        { key: 'role', label: 'Role', sort: true, render: (s) => `<b style="font-weight:560">${esc(s.role)}</b><div class="muted" style="font-size:12px">${esc(s.subject || s.dept)}</div>` },
        { key: 'classTeacherOf', label: 'Class', render: (s) => (s.classTeacherOf ? `<span class="ink2">${esc(s.classTeacherOf)}</span>` : '<span class="muted">—</span>') },
        { key: 'joined', label: 'Service', sort: (s) => s.joined, render: (s) => `<span class="num">${yrsSince(s.joined).toFixed(1)} y</span>` },
        { key: 'leave', label: 'CL · EL · SL', sort: (s) => s.leave.cl, render: (s) => `<span class="num ${s.leave.cl <= 1 ? '' : 'ink2'}">${s.leave.cl} · ${s.leave.el} · ${s.leave.sl}</span>` },
        { key: 'cpd', label: 'CPD', sort: true, render: (s) => (s.type === 'Teaching' && isTeacher(s) ? `<div class="row gap-s">${V.ui.progress(s.cpd / TARGET, { tone: cpdState(s.cpd)[1] === 'bad' ? 'bad' : cpdState(s.cpd)[1] === 'warn' ? 'warn' : 'good', w: 50 })}<span class="num">${s.cpd}</span></div>` : '<span class="muted">—</span>') },
        { key: 'rating', label: 'Rating', sort: true, align: 'r', render: (s) => `<span class="num">${s.rating.toFixed(1)}</span>` },
        { key: 'verification', label: 'Police verif.', render: verBadge },
        { key: 'today', label: 'Today', align: 'c', render: (s) => V.ui.badge(TODAY[s.today][0], TODAY[s.today][1], { dot: false }) },
        { key: 'x', label: '', w0: true, render: () => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'message', tip: 'Message', attrs: 'data-ract="msg"' }) },
      ],
      actions: { msg: (s) => messageStaff(s) },
      onRow: (s) => V.openStaff(s.id),
      bulk: [
        { label: 'Message', icon: 'send', run: (rows) => { V.log(`Bulk message sent to ${rows.length} staff`, { module: 'communication' }); V.toast(`Message queued to ${rows.length} staff on WhatsApp + app`, { tone: 'good' }); } },
        { label: 'Initiate verification', icon: 'shield-check', run: (rows) => { initiateVerif(rows); setTimeout(V.refresh, 300); } },
        { label: 'Export', icon: 'download', run: (rows) => exportCsv(rows) },
      ],
    });
    if (ctx.query.q) t.setQuery(ctx.query.q);
    if (ctx.query.role) t.setFilter('role', ctx.query.role);
    if (ctx.query.ver) t.setFilter('verification', ctx.query.ver);
    if (ctx.query.staff) setTimeout(() => V.openStaff(ctx.query.staff), 150);
  }

  /* ----------------------------------------------------------- leave */
  function tabLeave(pg, d) {
    const { staff, pendLeave } = d;
    const away = staff.filter((s) => s.today === 'Leave' || s.today === 'A');
    const L = allLeaves();
    const upcoming = L.filter((l) => l.status === 'Approved' && l.from > V.iso(V.today) && V.daysBetween(V.today, l.from) <= 14);
    const imp = leaveImpact();
    const lowBal = staff.filter((s) => isTeacher(s) && s.leave.cl <= 1);
    const easy = pendLeave.filter((a) => recommend(a)[0] === 'good' && (a.days || 1) <= 2);
    V.ai.strip(pg.ai, [
      imp && imp.arr.length >= 2 ? { tone: 'warn', text: `**${V.fmt.date(imp.d, 'day')}**: **${imp.arr.length} ${imp.subject} teachers** off at ${short(imp.sid)}${imp.arr.some((x) => x.l.status === 'Pending') ? ` (${imp.arr.filter((x) => x.l.status === 'Pending').length} still pending)` : ''} — **${imp.periods} periods** uncovered. ${imp.free} other ${imp.subject} teachers have free periods that day.`, action: { label: 'Draft substitution plan', icon: 'sparkles', run: () => { V.log(`AI drafted substitution plan for ${fmtD(imp.d)} — ${imp.periods} ${imp.subject} periods at ${short(imp.sid)}`, { module: 'timetable', schoolId: imp.sid }); V.notify({ title: `Cover plan ready — ${V.fmt.date(imp.d, 'day')}`, text: `${imp.periods} ${imp.subject} periods at ${short(imp.sid)} assigned to ${Math.min(imp.free, imp.periods)} free teachers, lightest load first.`, tone: 'info', icon: 'calendar', schoolId: imp.sid, href: 'timetable/substitution' }); return `${imp.periods} periods covered in draft — awaiting your nod in Timetable`; } }, secondary: { label: 'Substitutions', go: 'timetable/substitution' } } : null,
      easy.length ? { tone: 'good', text: `**${easy.length} of ${pendLeave.length} pending requests** are low-impact: balance available, 2 days or less, no exam duty and cover is easy.`, action: { label: `Approve ${easy.length} low-impact`, icon: 'check', run: () => { easy.forEach((a) => decideLeave(a.id, 'Approved')); V.notify({ title: `${easy.length} leave requests approved`, text: 'Low-impact requests cleared by AI-assisted review; staff notified.', tone: 'good', icon: 'check', href: 'hr/leave' }); setTimeout(V.refresh, 1200); return `${easy.length} requests approved — staff notified on the app`; } } } : null,
      away.filter((s) => s.today === 'A').length ? { tone: 'bad', text: `**${away.filter((s) => s.today === 'A').length} staff** absent today without approved leave${away.find((s) => s.today === 'A') ? ` (incl. ${away.find((s) => s.today === 'A').name})` : ''}. They’ll be marked loss-of-pay at 5 pm unless regularised.`, action: { label: 'Ask HoDs to regularise', icon: 'send', run: () => { V.log(`Asked HoDs to regularise ${away.filter((s) => s.today === 'A').length} unplanned absences`, { module: 'hr' }); return 'HoDs notified — LOP holds until 5 pm'; } } } : null,
      lowBal.length ? { tone: 'info', text: `**${lowBal.length} teachers** have 1 or fewer casual leaves left with ${12 - Math.round(sessFrac() * 12)} months to go — likely LOP requests in Feb–Mar.`, action: { label: 'Share balance advisories', icon: 'message', run: () => { V.log(`Leave-balance advisories sent to ${lowBal.length} teachers`, { module: 'hr' }); return `Advisories sent to ${lowBal.length} teachers`; } } } : null,
    ].filter(Boolean).slice(0, 4));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'On leave today', value: staff.filter((s) => s.today === 'Leave').length, sub: `${away.filter((s) => isTeacher(s)).length} teachers away`, icon: 'calendar' },
      { label: 'Unplanned absence', value: staff.filter((s) => s.today === 'A').length, sub: 'LOP flag at 5 pm', tone: 'bad', icon: 'alert' },
      { label: 'Pending requests', value: pendLeave.length, sub: `${easy.length} low-impact`, icon: 'inbox' },
      { label: 'Approved, next 14 days', value: upcoming.length, sub: `${V.sum(upcoming, (l) => l.days)} staff-days`, icon: 'clock' },
      { label: 'Avg CL balance', value: V.avg(staff, (s) => s.leave.cl), fmt: 'dec', sub: `of ${ENT.cl} a year`, icon: 'pie' },
    ])}
      <div class="grid g-32 mt">${V.ui.panel({ title: 'Pending leave requests', sub: 'AI checks balance, exam duty and subject cover for each', flush: true, right: V.ui.btn('Apply leave', { kind: 'soft', size: 'sm', icon: 'plus', act: 'lv-new' }), body: '<div id="lv-p" style="max-height:420px;overflow-y:auto"></div>' })}
        ${V.ui.panel({ title: 'Away today', sub: `${away.length} staff · ${V.fmt.date(V.today, 'day')}`, flush: true, body: `<div style="max-height:420px;overflow-y:auto">${away.length ? `<div class="list">${away.map((s) => { const cover = isTeacher(s) ? (V.hash(s.id + V.iso(V.today)) % 4 ? ['Covered', 'good'] : ['Needs cover', 'warn']) : ['No class impact', 'neutral']; return `<div class="li clk" data-act="staff" data-id="${s.id}">${V.ui.avatar(s.name, { size: 34 })}<div class="t"><b class="ellip">${esc(s.name)}</b><small class="ellip">${esc(roleLine(s))}${V.isGroup() ? ' · ' + short(s.schoolId) : ''} · ${s.today === 'A' ? 'Unplanned' : 'On leave'}</small></div>${V.ui.badge(cover[0], cover[1])}</div>`; }).join('')}</div>` : V.ui.empty('Everyone is in today', 'check-circle')}</div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'Team leave calendar', sub: 'Next 14 days · approved and pending · Sundays and holidays shaded', right: V.ui.seg([{ id: 'all', label: 'All staff' }, { id: 'teach', label: 'Teachers' }], 'all', 'cal-f'), body: '<div class="hr-leg" style="margin-bottom:12px"><span><i style="background:var(--s1)"></i>Approved</span><span><i style="background:var(--s4)"></i>Pending</span><span><i style="box-shadow:inset 0 0 0 2px var(--brand)"></i>Today</span></div><div class="hr-cal" id="cal"></div>' })}</div>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Leave taken this session', sub: 'Staff-days by month and type', body: '<div class="chart" id="lv-c"></div>' })}${autoPanel(['hr-el', 'hr-lop'], 'Leave rules that run on their own')}</div>`;

    const drawPend = () => {
      const items = V.db.scope('approvals', (a) => a.type === 'Leave' && a.status === 'Pending');
      pg.body.querySelector('#lv-p').innerHTML = items.length ? `<div class="list">${items.map((a) => { const [tone, rec] = recommend(a); const s = V.db.get('staff', a.ref); return `<div class="li"><span class="ico ${tone === 'good' ? 'good' : 'warn'}">${V.icon('calendar', 16)}</span><div class="t"><b class="ellip">${esc(a.title)}</b><small class="ellip">${esc(a.detail)}${V.isGroup() ? ' · ' + short(a.schoolId) : ''}</small><small class="ellip" style="color:var(--${tone === 'good' ? 'good' : 'warn'})">${V.icon('sparkles', 11).replace('class="ic ', 'style="display:inline;vertical-align:-1px" class="ic ')} ${esc(rec)}</small></div><div class="row gap-s">${s ? V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'user', act: 'staff', id: s.id, tip: 'Profile' }) : ''}${V.ui.btn('', { kind: 'danger', size: 'sm', icon: 'x', act: 'lv-rej', id: a.id, tip: 'Reject' })}${V.ui.btn('Approve', { kind: 'good', size: 'sm', icon: 'check', act: 'lv-ok', id: a.id })}</div></div>`; }).join('')}</div>` : V.ui.empty('No pending leave — all caught up', 'check-circle');
    };
    drawPend();

    let calF = 'all'; let calAll = false;
    const drawCal = () => {
      const days = Array.from({ length: 14 }, (_, i) => V.addDays(V.today, i));
      const hol = new Set(V.db.scope('events', (e) => e.type === 'Holiday').map((e) => e.date));
      const work = days.filter((dd) => dd.getDay() !== 0 && !hol.has(V.iso(dd))).map(V.iso);
      const win = L.filter((l) => work.some((iso) => covers(l, iso)));
      const byStaff = V.groupBy(win, (l) => l.staffId);
      let rows = Object.keys(byStaff).map((id) => V.db.get('staff', id)).filter(Boolean).filter((s) => calF === 'all' || isTeacher(s));
      const t0 = V.iso(days[0]); const key = (s) => { const first = byStaff[s.id].map((l) => work.find((iso) => covers(l, iso) && iso > t0)).filter(Boolean).sort()[0]; return first ? '0' + first : '1'; };
      rows = V.sortBy(rows, key);
      const more = calAll ? 0 : rows.length - 18; if (!calAll) rows = rows.slice(0, 18);
      pg.body.querySelector('#cal').innerHTML = rows.length ? `<table><thead><tr><th></th>${days.map((dd, i) => `<th class="${i === 0 ? 'td' : ''}">${V.DAYS[dd.getDay()].slice(0, 2)}<small>${dd.getDate()}</small></th>`).join('')}</tr></thead><tbody>${rows.map((s) => `<tr><td class="nm"><button type="button" data-act="staff" data-id="${s.id}"><b>${esc(s.name)}</b><small>${esc(roleLine(s))}${V.isGroup() ? ' · ' + short(s.schoolId) : ''}</small></button></td>${days.map((dd, i) => { const iso = V.iso(dd); const l = byStaff[s.id].find((x) => covers(x, iso)); const off = dd.getDay() === 0 || hol.has(iso); return `<td class="c ${off ? 'ho' : l ? (l.status === 'Pending' ? 'pe' : 'ap') : ''} ${i === 0 ? 'tdc' : ''}" ${l && !off ? `data-tip="${esc(`${s.name} · ${l.type} leave · ${l.status}${l.reason ? ' · ' + l.reason : ''}`)}"` : ''}></td>`; }).join('')}</tr>`).join('')}</tbody></table>${more > 0 ? `<div class="mt-s">${V.ui.btn(`Show ${more} more`, { kind: 'ghost', size: 'sm', icon: 'chevron-down', act: 'cal-more' })}</div>` : calAll ? `<div class="mt-s">${V.ui.btn('Show fewer', { kind: 'ghost', size: 'sm', icon: 'chevron-right', act: 'cal-more' })}</div>` : ''}` : V.ui.empty('No leave in the next 14 days', 'calendar');
    };
    drawCal();

    const months = []; for (let dd = new Date(V.sessionStart); dd <= V.today; dd = new Date(dd.getFullYear(), dd.getMonth() + 1, 1)) months.push(new Date(dd));
    const seedKey = V.isGroup() ? 'all' : V.state.ui.school; const n = staff.length;
    const ser = ['Casual', 'Medical', 'Earned'].map((type, ti) => ({ name: type, values: months.map((m) => { const r = V.seeded(V.hash(seedKey + type + m.getMonth())); const season = [1, 0.7, 0.3, 0.9, 1, 1.1, 1.4, 1.3, 1.2, 1, 1.2, 0.8][m.getMonth()]; const base = [0.38, 0.16, 0.12][ti]; const isCur = m.getMonth() === V.today.getMonth(); return Math.round(n * base * season * r.float(0.85, 1.15) * (isCur ? V.today.getDate() / 30 : 1) * (m.getMonth() === 5 && ti !== 1 ? 0.2 : 1)); }) }));
    bar(pg.body.querySelector('#lv-c'), { labels: months.map((m) => V.MONTHS[m.getMonth()]), stacked: true, series: ser, height: 230 });

    V.bind(d.root, {
      'lv-new': () => V.applyLeave(),
      'lv-ok': (b) => { const a = decideLeave(b.dataset.id, 'Approved'); if (a) { V.toast(`Approved — ${a.title.split(' · ')[0]} notified${a.cover !== false ? '; substitutes requested' : ''}`, { tone: 'good' }); V.refresh(); } },
      'lv-rej': async (b) => { const a = V.db.get('approvals', b.dataset.id); if (!a || !(await V.ui.confirm({ title: 'Reject this leave request?', text: `${a.title} — ${a.detail}`, yes: 'Reject', tone: 'danger' }))) return; decideLeave(a.id, 'Rejected'); V.toast('Rejected — requester notified with reason', { tone: 'warn' }); V.refresh(); },
      'cal-more': () => { calAll = !calAll; drawCal(); },
      'cal-f': (b) => { calF = b.dataset.v; V.$$('[data-act="cal-f"]', d.root).forEach((x) => x.classList.toggle('on', x === b)); drawCal(); },
    });
  }

  /* ----------------------------------------------------- recruitment */
  function tabRecruitment(pg, d) {
    const cands = d.cands; const open = V.db.scope('openings', (o) => o.status === 'Open');
    const scored = cands.map((c) => ({ c, s: cvScore(c) }));
    const unsched = cands.filter((c) => c.stage === 'screened' || (c.stage === 'demo' && !c.demo));
    const pendingOffers = cands.filter((c) => c.stage === 'offer' && c.offer && !c.offer.accepted);
    const top = V.sortBy(scored.filter((x) => ['applied', 'screened'].includes(x.c.stage)), (x) => -x.s.score)[0];
    const wk = cands.filter((c) => c.demo && c.demo.date >= V.iso(V.today) && V.daysBetween(V.today, c.demo.date) <= 7);
    V.ai.strip(pg.ai, [
      unsched.length ? { tone: 'warn', text: `**${unsched.length} screened candidates** have no demo class booked. I found free periods in matching sections over the next 5 days that avoid pre-board invigilation.`, action: { label: 'Auto-schedule demos', icon: 'calendar', run: () => { unsched.forEach((c, i) => { c.demo = { date: V.iso(V.addDays(V.today, 1 + (i % 5) + (V.addDays(V.today, 1 + (i % 5)).getDay() === 0 ? 1 : 0))), time: ['09:40', '10:30', '11:20', '12:10'][i % 4], cls: c.role === 'PGT' ? '11A' : c.role === 'TGT' ? '8B' : '3A', topic: 'Candidate’s choice', rating: null }; c.stage = 'demo'; }); V.save(); V.log(`AI scheduled ${unsched.length} demo classes`, { module: 'hr' }); setTimeout(V.refresh, 1200); return `${unsched.length} demos scheduled — candidates and observers notified`; } } } : null,
      top ? { tone: 'good', text: `Top new profile: **${top.c.name}** for ${top.c.post} (${short(top.c.schoolId)}) — AI score **${top.s.score}**. ${top.s.why.filter((w) => w[0] === 'good').slice(1, 3).map((w) => w[1]).join('; ')}.`, action: { label: 'Fast-track to demo', icon: 'zap', run: () => { moveCand(top.c, 'demo'); setTimeout(V.refresh, 1200); return `${top.c.name} moved to Demo class`; } } } : null,
      pendingOffers.length ? { tone: 'info', text: `**${pendingOffers.length} offer${pendingOffers.length > 1 ? 's' : ''}** awaiting acceptance${pendingOffers[0] ? `, oldest ${pendingOffers[0].name} (${V.daysBetween(pendingOffers[0].offer.sent, V.today)} days)` : ''}. Candidates who don’t reply in 7 days accept elsewhere 40% of the time.`, action: { label: 'Send personal follow-ups', icon: 'send', run: () => { V.log(`Offer follow-ups sent to ${pendingOffers.length} candidates`, { module: 'hr' }); return `Principal’s follow-up note sent to ${pendingOffers.length} candidate${pendingOffers.length > 1 ? 's' : ''}`; } } } : null,
    ].filter(Boolean));

    const byStage = STAGES.map((st) => cands.filter((c) => c.stage === st.id).length);
    const offs = cands.filter((c) => c.offer); const offAcc = offs.length ? `${Math.round((offs.filter((c) => c.offer.accepted).length / offs.length) * 100)}% (${offs.filter((c) => c.offer.accepted).length} of ${offs.length})` : '—';
    const srcQ = Object.entries(V.groupBy(scored, (x) => x.c.source)).map(([k, l]) => [k, V.avg(l, (x) => x.s.score), l.length]).filter((x) => x[2] >= 3).sort((a, b) => b[1] - a[1])[0];
    const bestSrc = srcQ ? `${srcQ[0]} · avg ${Math.round(srcQ[1])}` : '—';
    const tth = Math.round(V.avg(cands.filter((c) => c.offer), (c) => V.daysBetween(c.applied, c.offer.sent)) || 24);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Open positions', value: V.sum(open, (o) => o.positions), sub: `${open.length} requisitions`, icon: 'briefcase' },
      { label: 'Active candidates', value: cands.filter((c) => c.stage !== 'joined').length, sub: `${cands.filter((c) => c.stage === 'applied').length} new`, icon: 'users' },
      { label: 'Demos next 7 days', value: wk.length, sub: `${unsched.length} unscheduled`, icon: 'calendar' },
      { label: 'Offers out', value: cands.filter((c) => c.stage === 'offer').length, sub: `${cands.filter((c) => c.offer && c.offer.accepted).length} accepted`, icon: 'file' },
      { label: 'Time to offer', value: tth, suffix: 'days', sub: 'application → offer', icon: 'clock' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Open requisitions', sub: 'Approved posts for the January term', flush: true, body: `<div style="max-height:300px;overflow-y:auto"><div class="list">${open.map((o) => { const cc = cands.filter((c) => c.openingId === o.id); const best = cc.length ? Math.max(...cc.map((c) => cvScore(c).score)) : 0; return `<div class="li"><span class="ico">${V.icon('briefcase', 16)}</span><div class="t"><b>${esc(o.post)}${o.positions > 1 ? ` <span class="muted" style="font-weight:450">× ${o.positions}</span>` : ''}</b><small>${esc(short(o.schoolId))} · ${esc(o.reason)} · open ${V.daysBetween(o.raised, V.today)} days · ${V.fmt.inrc(o.band[0])}–${V.fmt.inrc(o.band[1])}</small></div><span class="muted" style="font-size:12.5px;white-space:nowrap">${cc.length} cand.${best ? ` · best ${best}` : ''}</span>${V.ui.btn('Add', { kind: 'soft', size: 'xs', icon: 'plus', act: 'cand-add', id: o.id })}</div>`; }).join('')}</div></div>` })}
        ${V.ui.panel({ title: 'Hiring funnel', sub: 'Candidates at each stage', body: `<div id="fun"></div><div class="mt">${V.ui.kv([['Offer acceptance', offAcc], ['Avg AI score', String(Math.round(V.avg(scored, (x) => x.s.score)))], ['Best source', bestSrc]])}</div>` })}</div>
      <div class="mt">${V.ui.panel({ title: 'Pipeline', sub: 'Drag cards between stages · AI score on every card · moving to Joined creates the employee record', right: V.ui.btn('Add candidate', { kind: 'primary', size: 'sm', icon: 'user-plus', act: 'cand-add' }), body: '<div class="hr-kb" id="kb"></div>' })}</div>
      <div class="mt">${autoPanel(['hr-screen'], 'Screening runs the moment an application lands')}</div>`;
    V.chart.hbar(pg.body.querySelector('#fun'), { items: STAGES.map((st, i) => ({ label: st.label, value: byStage[i], color: `var(--q${7 - i})` })) });
    V.ui.kanban(pg.body.querySelector('#kb'), {
      columns: STAGES, items: cands, colOf: (c) => c.stage,
      card: (c) => { const s = cvScore(c).score; const yrs = c.exp ? `${c.exp} yr${c.exp > 1 ? 's' : ''}` : 'Fresher'; const nx = c.stage === 'demo' && c.demo ? `Demo ${fmtD(c.demo.date)}, ${c.demo.time}` : c.stage === 'interview' && c.interview ? `Interview ${fmtD(c.interview.date)}` : c.stage === 'offer' && c.offer ? (c.offer.accepted ? `Joins ${fmtD(c.offer.joining)}` : `${V.fmt.inrc(c.offer.ctc)} offer sent`) : c.stage === 'joined' ? 'Record created' : `${yrs} · ${c.ctet && ['TGT', 'PRT', 'NTT'].includes(c.role) ? 'CTET' : c.cbse ? 'CBSE' : c.source}`; return `<div class="hr-kc"><div class="row between" style="gap:6px;align-items:flex-start"><b class="ellip">${esc(c.name)}</b><span class="hr-sc ${scTone(s)}" data-tip="AI CV score">${s}</span></div><small class="ellip">${esc(c.post)}${V.isGroup() ? ' · ' + esc((V.schoolOf(c.schoolId) || {}).code || '') : ''}</small><div class="nx"><span class="ellip">${esc(nx)}</span>${c.stage !== 'joined' ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'arrow-right', act: 'cand-next', id: c.id, tip: 'Move to next stage' }) : ''}</div></div>`; },
      onMove: (c, col) => { moveCand(c, col); setTimeout(V.refresh, 30); },
      onOpen: (c) => openCandidate(c),
    });
    V.bind(d.root, {
      'cand-add': (b) => V.candidateForm({ openingId: b.dataset.id }),
      'cand-next': (b) => { const c = V.db.get('candidates', b.dataset.id); if (!c) return; const i = STAGES.findIndex((x) => x.id === c.stage); if (STAGES[i + 1]) { moveCand(c, STAGES[i + 1].id); V.refresh(); } },
    });
  }

  /* -------------------------------------------------------------- cpd */
  function tabCpd(pg, d) {
    const teachers = d.teachers; const pr = proRata();
    const st = (s) => cpdState(s.cpd)[0];
    const counts = V.countBy(teachers, st);
    const ws = V.sortBy(V.db.scope('workshops'), (w) => w.date);
    const upcoming = ws.filter((w) => w.date >= V.iso(V.today));
    const crit = teachers.filter((s) => st(s) === 'Critical');
    const gapCount = V.countBy(teachers, (s) => apr(s).gap);
    const topGap = Object.entries(gapCount).sort((a, b) => b[1] - a[1])[0];
    const gapWs = topGap && (upcoming.find((w) => w.focus === topGap[0] && !w.schoolId && w.enrolled < w.seats) || upcoming.find((w) => w.focus === topGap[0] && (!w.schoolId || !V.isGroup())));
    V.ai.strip(pg.ai, [
      crit.length ? { tone: 'bad', text: `**${crit.length} teachers** are under 60% of the pro-rata target (${Math.round(pr * 0.6)} h) — e.g. ${crit.slice(0, 2).map((s) => `${s.name} (${s.cpd} h)`).join(', ')}. At the current pace they finish the session at about ${Math.round(V.avg(crit, (s) => s.cpd) / sessFrac())} h.`, action: { label: 'Build catch-up plans', icon: 'sparkles', run: () => { crit.slice(0, 20).forEach((s) => { const w = V.db.find('workshops', (x) => x.date > V.iso(V.today) && (!x.schoolId || x.schoolId === s.schoolId) && x.enrolled < x.seats && !x.ids.includes(s.id)); if (w) { w.ids.push(s.id); w.enrolled++; } }); V.save(); V.log(`AI catch-up CPD plans for ${crit.length} teachers`, { module: 'hr' }); return `Catch-up plans sent to ${crit.length} teachers and their HoDs`; } } } : null,
      topGap ? { tone: 'info', text: `Most common appraisal gap: **${topGap[0]}** (${topGap[1]} teachers).${gapWs ? ` “${gapWs.title}” on ${fmtD(gapWs.date)} has ${gapWs.seats - gapWs.enrolled} seats left.` : ''}`, action: gapWs ? { label: 'Nominate best-fit teachers', icon: 'users', run: () => { const l = teachers.filter((s) => apr(s).gap === topGap[0] && !gapWs.ids.includes(s.id)).slice(0, Math.max(0, gapWs.seats - gapWs.enrolled)).slice(0, 15); l.forEach((s) => gapWs.ids.push(s.id)); gapWs.enrolled += l.length; V.save(); V.log(`Nominated ${l.length} teachers to “${gapWs.title}”`, { module: 'hr' }); setTimeout(V.refresh, 1200); return `${l.length} teachers nominated to “${gapWs.title}”`; } } : null } : null,
      { tone: 'good', text: `**${counts.Complete || 0} teachers** have already crossed 50 hours. Their peer-led sessions could cover about ${Math.round((counts.Complete || 0) * 1.5)} h of in-school CPD for others.`, action: { label: 'Invite them as facilitators', icon: 'award', run: () => { V.log(`Invited ${counts.Complete || 0} teachers to lead peer CPD sessions`, { module: 'hr' }); return 'Facilitator invitations sent'; } } },
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Average CPD', value: V.avg(teachers, (s) => s.cpd), suffix: 'h', sub: `of ${TARGET} h · pro-rata ${pr} h`, icon: 'book-open' },
      { label: 'On track or done', value: ((counts.Complete || 0) + (counts['On track'] || 0)) / (teachers.length || 1), fmt: 'pct', sub: `${(counts.Complete || 0)} completed`, icon: 'check-circle' },
      { label: 'Below 25 h', value: teachers.filter((s) => s.cpd < 25).length, sub: 'need a plan', tone: 'bad', icon: 'alert' },
      { label: 'Hours logged', value: V.sum(teachers, (s) => s.cpd), sub: `session ${V.session}`, icon: 'clock' },
      { label: 'Workshops ahead', value: upcoming.length, sub: `${V.sum(upcoming, (w) => w.seats - w.enrolled)} seats open`, icon: 'calendar' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: V.isGroup() ? 'Average CPD hours by campus' : 'Average CPD hours by subject', sub: `Target ${TARGET} h · pro-rata today ${pr} h`, body: `<div ${V.isGroup() ? 'class="chart"' : ''} id="cp1"></div>` })}${V.ui.panel({ title: 'Where teachers stand', sub: 'Against the pro-rata target', body: '<div id="cp2"></div>' })}</div>
      <section class="panel mt" id="cp-t"></section>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Workshop calendar', sub: 'Group-wide and campus sessions · AI nominates by appraisal gap', flush: true, body: `<div style="max-height:520px;overflow-y:auto"><div class="list">${ws.map((w) => { const past = w.date < V.iso(V.today); const dt = V.parseISO(w.date); return `<div class="li hr-ws"><div class="d ${past ? 'past' : ''}"><b>${dt.getDate()}</b><small>${V.MONTHS[dt.getMonth()]}</small></div><div class="t" style="min-width:0"><b class="ellip">${esc(w.title)}</b><small class="ellip">${esc(w.provider)} · ${w.hours} h · ${esc(w.mode)}${w.schoolId ? ' · ' + esc(short(w.schoolId)) : ''}</small><small>${past ? `${w.enrolled} attended` : `${w.enrolled} of ${w.seats} seats taken`}</small></div>${past ? V.ui.badge('Held', 'neutral') : V.ui.btn('Nominate', { kind: 'soft', size: 'xs', icon: 'sparkles', act: 'ws-nom', id: w.id })}</div>`; }).join('')}</div></div>` })}
        ${autoPanel(['hr-cpd', 'hr-cert', 'hr-wsrem'], 'CPD admin Vidyora handles on its own')}</div>`;
    if (V.isGroup()) bar(pg.body.querySelector('#cp1'), { labels: V.schools().map((s) => s.short), series: [{ name: 'Avg CPD hours', values: V.schools().map((s) => Math.round(V.avg(teachers.filter((x) => x.schoolId === s.id), (x) => x.cpd))), colors: V.schools().map((s) => (V.avg(teachers.filter((x) => x.schoolId === s.id), (x) => x.cpd) < pr * 0.85 ? 'var(--s4)' : 'var(--s1)')) }], fmt: (v) => Math.round(v) + ' h', max: 50, height: 230 });
    else { const bySub = Object.entries(V.groupBy(teachers, (s) => s.subject || 'Other')).map(([k, l]) => [k, V.avg(l, (s) => s.cpd), l.length]).sort((a, b) => a[1] - b[1]).slice(0, 9); V.chart.hbar(pg.body.querySelector('#cp1'), { items: bySub.map(([k, v, n]) => ({ label: k, sub: `${n} teachers`, value: v, display: Math.round(v) + ' h', color: v < pr * 0.85 ? 'var(--s4)' : 'var(--s1)' })), max: 50 }); }
    V.chart.donut(pg.body.querySelector('#cp2'), { items: [['Complete', 'var(--good)'], ['On track', 'var(--s1)'], ['Behind', 'var(--s4)'], ['Critical', 'var(--bad)']].map(([k, c]) => ({ label: k, value: counts[k] || 0, color: c })), center: { value: V.fmt.num(teachers.length), label: 'teachers' }, size: 150 });
    V.ui.table(pg.body.querySelector('#cp-t'), {
      rows: V.sortBy(teachers, (s) => s.cpd), pageSize: 10, search: 'Search teacher or subject…', searchKeys: ['name', 'subject', 'empId'],
      filters: [{ key: 'st', label: 'All statuses', options: ['Critical', 'Behind', 'On track', 'Complete'], test: (r, v) => st(r) === v }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'subject', label: 'Subject' }],
      columns: [
        { key: 'name', label: 'Teacher', sort: true, render: (s) => V.ui.who(s.name, `${roleLine(s)}${V.isGroup() ? ' · ' + short(s.schoolId) : ''}`) },
        { key: 'cpd', label: 'Hours', sort: true, render: (s) => `<div class="row gap-s">${V.ui.progress(s.cpd / TARGET, { tone: cpdState(s.cpd)[1] === 'bad' ? 'bad' : cpdState(s.cpd)[1] === 'warn' ? 'warn' : 'good', w: 64 })}<span class="num">${s.cpd}/${TARGET}</span></div>` },
        { key: 'st', label: 'Status', render: (s) => V.ui.badge(...cpdState(s.cpd)) },
        { key: 'gap', label: 'AI-recommended course', render: (s) => { const a = apr(s); return `<div style="max-width:360px"><div class="ellip" style="font-weight:520">${esc(COURSE[a.gap])}</div><div class="muted ellip" style="font-size:12px">Gap: ${esc(a.gap)} (${a.sc[a.gap]})</div></div>`; } },
        { key: 'x', label: '', w0: true, render: () => `<div class="row gap-s">${V.ui.btn('Enrol', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="enrol"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'plus', tip: 'Log hours', attrs: 'data-ract="log"' })}</div>` },
      ],
      actions: { enrol: (s) => enrol(s), log: (s) => logHours(s) },
      onRow: (s) => V.openStaff(s.id, 'growth'),
      toolbarRight: V.ui.btn('Log hours', { kind: 'soft', size: 'sm', icon: 'plus', act: 'cpd-log' }),
    });
    V.bind(d.root, {
      'cpd-log': () => logHours(null),
      'ws-nom': (b) => { const w = V.db.get('workshops', b.dataset.id); if (!w) return; const l = V.sortBy(teachers.filter((s) => !w.ids.includes(s.id) && (!w.schoolId || s.schoolId === w.schoolId) && (apr(s).gap === w.focus || s.cpd < pr)), (s) => (apr(s).gap === w.focus ? 0 : 1) * 100 + s.cpd).slice(0, Math.min(10, w.seats - w.enrolled)); if (!l.length) return V.toast('No further best-fit teachers for this session', { tone: 'info' }); l.forEach((s) => w.ids.push(s.id)); w.enrolled += l.length; V.save(); V.log(`Nominated ${l.length} teachers to “${w.title}”`, { module: 'hr' }); V.toast(`**${l.length} teachers** nominated to “${w.title}” — picked by appraisal gap and hours behind`, { tone: 'ai' }); V.refresh(); },
    });
  }

  /* -------------------------------------------------------- appraisal */
  function tabAppraisal(pg, d) {
    const teachers = d.teachers; const A = teachers.map((s) => ({ s, a: apr(s) }));
    const bands = ['Needs support', 'Meets', 'Exceeds', 'Outstanding'];
    const closed = A.filter((x) => x.a.status === 'Closed').length;
    const obsDue = A.filter((x) => !prof(x.s).obs.length || V.daysBetween(prof(x.s).obs[0].date, V.today) > 50);
    const support = A.filter((x) => x.a.band === 'Needs support');
    const byCampus = V.schools().map((sc) => ({ sc, v: V.avg(A.filter((x) => x.s.schoolId === sc.id), (x) => x.a.overall) }));
    const grpAvg = V.avg(A, (x) => x.a.overall);
    const skew = V.isGroup() ? V.sortBy(byCampus, (c) => -Math.abs(c.v - grpAvg))[0] : null;
    V.ai.strip(pg.ai, [
      { tone: 'warn', text: `**${obsDue.length} teachers** haven’t had a lesson observation in 50+ days — appraisal evidence will be thin. I can spread them across coordinators’ free periods over 3 weeks.`, action: { label: 'Schedule observations', icon: 'calendar', run: () => { V.log(`AI scheduled ${obsDue.length} lesson observations across coordinators`, { module: 'hr' }); return `${obsDue.length} observations scheduled — max 4 per observer per week`; } } },
      support.length ? { tone: 'bad', text: `**${support.length} teachers** fall in “Needs support” — e.g. ${support.slice(0, 2).map((x) => `${x.s.name} (${x.a.overall})`).join(', ')}. Weakest KRA is mostly **${Object.entries(V.countBy(support, (x) => x.a.gap)).sort((a, b) => b[1] - a[1])[0][0]}**.`, action: { label: 'Create 90-day support plans', icon: 'heart', run: () => { V.log(`90-day support plans created for ${support.length} teachers`, { module: 'hr' }); return `Support plans with mentors drafted for ${support.length} teachers`; } } } : null,
      skew && Math.abs(skew.v - grpAvg) > 1.5 ? { tone: 'info', text: `Calibration check: **${skew.sc.short}** averages **${skew.v.toFixed(1)}** vs group ${grpAvg.toFixed(1)}. Before closing the cycle, a moderation panel should review its top and bottom 10%.`, action: { label: 'Schedule moderation panel', icon: 'scale', run: () => { V.log(`Appraisal moderation panel scheduled for ${skew.sc.short}`, { module: 'hr', schoolId: skew.sc.id }); return `Moderation panel scheduled for ${skew.sc.short}`; } } } : { tone: 'good', text: `${closed} of ${A.length} appraisals closed. I can draft summaries for all ${A.filter((x) => x.a.status === 'Principal review').length} awaiting principal review so each takes a minute to sign off.`, action: { label: 'Draft all summaries', icon: 'sparkles', run: () => { V.log(`AI drafted ${A.filter((x) => x.a.status === 'Principal review').length} appraisal summaries`, { module: 'hr' }); return 'Summaries drafted — open any appraisal to review'; } } },
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Cycle progress', value: closed / (A.length || 1), fmt: 'pct', sub: `${closed} of ${A.length} closed`, icon: 'check-circle' },
      { label: 'Average score', value: grpAvg, fmt: 'dec', sub: 'weighted KRA score / 100', icon: 'target' },
      { label: 'Outstanding', value: A.filter((x) => x.a.band === 'Outstanding').length, sub: 'merit band A', tone: 'good', icon: 'award' },
      { label: 'Needs support', value: support.length, sub: '90-day plans', icon: 'heart' },
      { label: 'Parent feedback', value: V.avg(A, (x) => x.a.parent), fmt: 'dec', suffix: '/ 5', sub: `${V.fmt.num(V.sum(A, (x) => x.a.responses))} responses`, icon: 'message' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Rating distribution', sub: V.isGroup() ? 'Teachers per band, by campus' : 'Teachers per band', body: '<div class="chart" id="ap1"></div>' })}${V.ui.panel({ title: 'KRA averages', sub: 'Where the faculty is strong — and where to invest', body: '<div id="ap2"></div>' })}</div>
      <section class="panel mt" id="ap-t"></section>`;
    if (V.isGroup()) bar(pg.body.querySelector('#ap1'), { labels: bands, series: V.schools().map((sc, i) => ({ name: sc.short, values: bands.map((b) => A.filter((x) => x.s.schoolId === sc.id && x.a.band === b).length), color: V.chart.color(i) })), height: 240 });
    else bar(pg.body.querySelector('#ap1'), { labels: bands, series: [{ name: 'Teachers', values: bands.map((b) => A.filter((x) => x.a.band === b).length), colors: ['var(--s4)', 'var(--q3)', 'var(--s1)', 'var(--good)'] }], height: 240 });
    V.chart.radar(pg.body.querySelector('#ap2'), { axes: ['Teaching', 'Outcomes', 'Growth', 'Feedback', 'Co-curricular', 'Conduct'], series: [{ name: V.isGroup() ? 'Group' : V.school().short, values: KRAS.map(([k]) => V.avg(A, (x) => x.a.sc[k])) }], size: 250 });
    V.ui.table(pg.body.querySelector('#ap-t'), {
      rows: A.map((x) => Object.assign({ _a: x.a }, x.s)), pageSize: 12, search: 'Search teacher…', searchKeys: ['name', 'subject', 'empId'],
      filters: [{ key: 'band', label: 'All bands', options: bands, test: (r, v) => r._a.band === v }, { key: 'status', label: 'Cycle status', options: ['Self-review', 'HoD review', 'Principal review', 'Closed'], test: (r, v) => r._a.status === v }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'name', label: 'Teacher', sort: true, render: (s) => V.ui.who(s.name, `${roleLine(s)}${V.isGroup() ? ' · ' + short(s.schoolId) : ''}`) },
        { key: 'ov', label: 'Score', sort: (s) => s._a.overall, render: (s) => `<div class="row gap-s">${V.ui.progress(s._a.overall / 100, { tone: s._a.overall < 62 ? 'warn' : s._a.overall >= 86 ? 'good' : '', w: 56 })}<b class="num" style="font-weight:600">${s._a.overall}</b></div>` },
        { key: 'band', label: 'Band', render: (s) => V.ui.badge(s._a.band, bandTone(s._a.band)) },
        { key: 'obs', label: 'Observation', sort: (s) => s._a.obsAvg || 0, align: 'r', render: (s) => (s._a.obsAvg != null ? `<span class="num">${s._a.obsAvg.toFixed(1)}</span><span class="muted"> / 4</span>` : '<span class="muted">—</span>') },
        { key: 'imp', label: 'Result impact', sort: (s) => s._a.impact, align: 'r', render: (s) => `<span class="num" style="color:var(--${s._a.impact >= 0 ? 'good' : 'bad'})">${s._a.impact >= 0 ? '+' : '−'}${Math.abs(s._a.impact).toFixed(1)}</span>` },
        { key: 'pf', label: 'Parents', sort: (s) => s._a.parent, align: 'r', render: (s) => `<span class="num">${s._a.parent.toFixed(1)}</span>` },
        { key: 'status', label: 'Cycle', render: (s) => V.ui.badge(s._a.status, s._a.status === 'Closed' ? 'good' : s._a.status === 'Principal review' ? 'brand' : 'neutral') },
        { key: 'x', label: '', w0: true, render: () => V.ui.btn('Review', { kind: 'soft', size: 'xs', icon: 'sparkles', attrs: 'data-ract="rev"' }) },
      ],
      actions: { rev: (s) => openAppraisal(V.db.get('staff', s.id)) },
      onRow: (s) => openAppraisal(V.db.get('staff', s.id)),
    });
  }

  /* ------------------------------------------------------- compliance */
  function tabCompliance(pg, d) {
    const staff = d.staff; const D = staff.map((s) => ({ s, d: docs(s) }));
    const verified = D.filter((x) => x.s.verification === 'Verified').length;
    const pocsoOk = D.filter((x) => x.d.pocsoOk).length;
    const medReq = D.filter((x) => x.d.medReq); const medOk = medReq.filter((x) => x.d.medOk).length;
    const contactGap = D.filter((x) => x.d.contact && x.s.verification !== 'Verified' && !x.d.verInit);
    const expiring = D.filter((x) => x.s.verification === 'Verified' && x.d.verLeft >= 0 && x.d.verLeft <= 60);
    V.ai.strip(pg.ai, [
      contactGap.length ? { tone: 'bad', text: `**${contactGap.length} drivers, attendants, guards or housekeeping staff** are on child-contact duty without a valid police verification on file. Filing all now takes one click.`, action: { label: 'Initiate verification (bulk)', icon: 'shield-check', run: () => { const n = initiateVerif(contactGap.map((x) => x.s), true); setTimeout(V.refresh, 1200); return `Filed ${n} verification requests — supervisors told to pair them with verified staff`; } } } : null,
      { tone: 'warn', text: `POCSO training at **${Math.round((pocsoOk / (staff.length || 1)) * 100)}%** — ${staff.length - pocsoOk} staff untrained this session, mostly support roles. The next in-school session is ${(() => { const w = V.db.find('workshops', (x) => /POCSO/.test(x.title)); return w ? V.fmt.date(w.date, 'day') : 'not scheduled'; })()}.`, action: { label: 'Assign e-module to all', icon: 'shield', run: () => { const l = staff.filter((s) => !docs(s).pocsoOk && !s.pocsoAssigned); l.forEach((s) => (s.pocsoAssigned = V.iso(V.today))); V.save(); V.log(`Assigned POCSO e-module to ${l.length} staff`, { module: 'hr' }); setTimeout(V.refresh, 1200); return `E-module assigned to ${l.length} staff (Hindi & English) — due in 14 days`; } } },
      expiring.length ? { tone: 'info', text: `**${expiring.length} verifications** lapse in the next 60 days (3-year cycle). Renewing early avoids gaps on the transport and security rosters.`, action: { label: 'Queue renewals', icon: 'refresh', run: () => { expiring.forEach((x) => (x.s.verifInit = V.iso(V.today))); V.save(); V.log(`Queued ${expiring.length} early verification renewals`, { module: 'hr' }); return `${expiring.length} renewals queued`; } } } : null,
    ].filter(Boolean));

    const issues = D.filter((x) => (x.s.verification !== 'Verified') || !x.d.pocsoOk || !x.d.medOk);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Police verified', value: verified / (staff.length || 1), fmt: 'pct', sub: `${staff.length - verified} not verified`, icon: 'shield-check' },
      { label: 'Child-contact gaps', value: contactGap.length, sub: 'drivers · attendants · guards', tone: 'bad', icon: 'alert' },
      { label: 'Expired', value: staff.filter((s) => s.verification === 'Expired').length, sub: '3-year renewal missed', icon: 'x-circle' },
      { label: 'POCSO trained', value: pocsoOk / (staff.length || 1), fmt: 'pct', sub: `${staff.filter((s) => s.pocsoAssigned && !docs(s).pocsoOk).length} assigned, in progress`, icon: 'shield' },
      { label: 'Medical fitness valid', value: medOk / (medReq.length || 1), fmt: 'pct', sub: `${medReq.length - medOk} due · transport, mess, hostel`, icon: 'heart-pulse' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: V.isGroup() ? 'Verification gaps by campus' : 'Verification gaps by role', sub: 'Pending, expired and in-process police verifications', body: `<div ${V.isGroup() ? 'class="chart"' : ''} id="cm1"></div>` })}
        ${V.ui.panel({ title: 'Readiness', sub: 'Share of staff compliant today', body: `<div class="hr-rings">${[['Police verification', verified / (staff.length || 1), 'Before joining · renew every 3 years'], ['POCSO & safeguarding', pocsoOk / (staff.length || 1), 'Annual refresher for all staff'], ['Medical fitness', medOk / (medReq.length || 1), `Annual for ${medReq.length} transport, mess, hostel & infirmary staff`]].map(([l, v, s]) => `<div class="row" style="gap:14px">${V.chart.ring(v, { size: 62, stroke: 7, label: Math.round(v * 100) + '%', color: v >= 0.95 ? 'var(--good)' : v >= 0.85 ? 'var(--s1)' : 'var(--s4)' })}<div><b>${l}</b><p class="muted" style="font-size:12.5px">${s}</p></div></div>`).join('')}</div>` })}</div>
      <section class="panel mt" id="cm-t"></section>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Rules applied', sub: 'Child-protection and safety norms Vidyora enforces', body: V.ui.kv([['All staff', 'Police verification before unsupervised child contact; self-declaration of no criminal record'], ['Transport', 'Driver: 5+ yrs HMV licence, annual medical incl. eyesight; a woman attendant on every bus carrying girls'], ['Security & housekeeping', 'Agency staff verified by the agency and re-checked by the school; ID cards worn on duty'], ['Training', 'POCSO & child-safeguarding refresher every session; new joiners within 14 days'], ['Records', 'Verification copies retained for service + 3 years (DPDP retention schedule)']]) })}${autoPanel(['hr-ver', 'hr-pocso', 'hr-med'])}</div>`;
    if (V.isGroup()) bar(pg.body.querySelector('#cm1'), { labels: V.schools().map((s) => s.short), stacked: true, series: [['Pending', 'var(--s4)', (s) => s.verification === 'Pending' && !s.verifInit], ['Expired', 'var(--bad)', (s) => s.verification === 'Expired' && !s.verifInit], ['In process', 'var(--s1)', (s) => s.verification !== 'Verified' && s.verifInit]].map(([name, color, fn]) => ({ name, color, values: V.schools().map((sc) => staff.filter((s) => s.schoolId === sc.id && fn(s)).length) })), height: 230 });
    else { const g = V.countBy(staff.filter((s) => s.verification !== 'Verified'), (s) => s.role); V.chart.hbar(pg.body.querySelector('#cm1'), { items: Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ label: k, value: v, color: CONTACT.includes(k) ? 'var(--bad)' : 'var(--s4)', sub: CONTACT.includes(k) ? 'child contact' : '' })) }); }
    const issueRows = issues.map((x) => Object.assign({ _d: x.d }, x.s));
    V.ui.table(pg.body.querySelector('#cm-t'), {
      rows: V.sortBy(issueRows, (s) => (s._d.contact ? 0 : 1) * 10 + (s.verification === 'Expired' ? 0 : s.verification === 'Pending' ? 1 : 2)), pageSize: 10, search: 'Search staff, role, agency…', searchKeys: ['name', 'role', 'empId', 'agency'], selectable: true,
      filters: [{ key: 'iss', label: 'All issues', options: ['Police verification', 'POCSO training', 'Medical fitness'], test: (r, v) => (v === 'Police verification' ? r.verification !== 'Verified' : v === 'POCSO training' ? !r._d.pocsoOk : !r._d.medOk) }, { key: 'contact', label: 'Child contact', options: ['Yes', 'No'], test: (r, v) => (v === 'Yes') === r._d.contact }, { key: 'role', label: 'All roles' }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'name', label: 'Staff', sort: true, render: (s) => V.ui.who(s.name, `${s.empId}${V.isGroup() ? ' · ' + short(s.schoolId) : ''}`) },
        { key: 'role', label: 'Role', sort: true, render: (s) => `${esc(s.role)}${s.agency || s._d.contact ? `<div class="muted" style="font-size:12px">${s.agency ? esc(s.agency) : ''}${s.agency && s._d.contact ? ' · ' : ''}${s._d.contact ? '<span style="color:var(--bad)">child contact</span>' : ''}</div>` : ''}` },
        { key: 'verification', label: 'Police verification', render: verBadge },
        { key: 'pocso', label: 'POCSO', render: (s) => (s._d.pocsoOk ? V.ui.badge('Done', 'good') : s.pocsoAssigned ? V.ui.badge('Assigned', 'info') : V.ui.badge('Due', 'warn')) },
        { key: 'med', label: 'Medical', sort: (s) => s._d.medLeft, render: (s) => (!s._d.medReq ? '<span class="muted">—</span>' : s._d.medLeft < 0 ? V.ui.badge('Overdue', 'bad') : s._d.medLeft <= 30 ? V.ui.badge(`Due ${fmtD(s._d.medDue)}`, 'warn') : V.ui.badge('Valid', 'good')) },
        { key: 'x', label: '', w0: true, render: (s) => `<div style="display:grid;grid-template-columns:86px 30px 30px;gap:4px;align-items:center">${s.verification !== 'Verified' && !s.verifInit ? V.ui.btn('Initiate', { kind: 'soft', size: 'xs', icon: 'shield-check', attrs: 'data-ract="ver"' }) : '<span></span>'}${!s._d.pocsoOk && !s.pocsoAssigned ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'shield', tip: 'Assign POCSO module', attrs: 'data-ract="poc"' }) : '<span></span>'}${!s._d.medOk ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'heart-pulse', tip: 'Book medical', attrs: 'data-ract="med"' }) : '<span></span>'}</div>` },
      ],
      actions: { ver: (s) => { initiateVerif([V.db.get('staff', s.id)]); V.refresh(); }, poc: (s) => { assignPocso([V.db.get('staff', s.id)]); V.refresh(); }, med: (s) => { bookMedical([V.db.get('staff', s.id)]); V.refresh(); } },
      onRow: (s) => V.openStaff(s.id, 'docs'),
      bulk: [{ label: 'Initiate verification', icon: 'shield-check', run: (rows) => { initiateVerif(rows.map((r) => V.db.get('staff', r.id))); setTimeout(V.refresh, 300); } }, { label: 'Assign POCSO', icon: 'shield', run: (rows) => { assignPocso(rows.map((r) => V.db.get('staff', r.id))); setTimeout(V.refresh, 300); } }, { label: 'Book medical', icon: 'heart-pulse', run: (rows) => { bookMedical(rows.map((r) => V.db.get('staff', r.id))); setTimeout(V.refresh, 300); } }],
      empty: 'Every staff member is compliant',
    });
  }

  function exportCsv(rows) {
    const cols = ['empId', 'name', 'gender', 'type', 'role', 'dept', 'subject', 'classTeacherOf', 'phone', 'email', 'joined', 'qualification', 'cpd', 'verification', 'rating'];
    const csv = [cols.concat(['campus']).join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).concat([`"${short(r.schoolId)}"`]).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `staff-${V.iso(V.today)}.csv`; a.click();
    V.log(`Exported ${rows.length} staff records`, { module: 'hr' });
    V.toast(`Exported ${rows.length} staff records (PII — handle per DPDP policy)`, { tone: 'good' });
  }

  /* ---------------------------------------------------------- intents */
  const campusIn = (t) => V.schools().find((x) => t.includes(x.short.toLowerCase()) || t.includes(x.city.toLowerCase()) || (x.id === 'ggn' && /gurgaon/.test(t)) || (x.id === 'dwk' && /\bdelhi\b/.test(t)));
  V.ai.intent({ id: 'hr-leave-campus', priority: 76,
    match: (t) => { if (!(/\b(on leave|absent|off today|away|not in|leave pe|leave par|chhutti pe|chhutti par|gair ?hazir)\b/.test(t) && /\b(who|teachers?|staff|faculty|employees|kaun|kon|teacher log)\b/.test(t))) return null; const c = campusIn(t); return c ? { c } : null; },
    run: (a) => {
      const st = V.db.where('staff', (s) => s.schoolId === a.c.id); const iso = V.iso(V.today);
      const onL = new Set(allLeaves().filter((l) => covers(l, iso) && l.status === 'Approved').map((l) => l.staffId));
      const off = st.filter((s) => s.today === 'Leave' || s.today === 'A' || onL.has(s.id)); const t = off.filter(isTeacher);
      const unpl = off.filter((s) => s.today === 'A').length;
      return {
        text: `**${off.length} staff** are away at **${a.c.short}** today — ${off.length - unpl} on approved leave${unpl ? `, **${unpl} unplanned**` : ''}. ${t.length ? `${t.length} are teachers (${[...new Set(t.map((s) => s.subject))].slice(0, 3).join(', ')}); about ${V.sum(t, (s) => periodsOn(s, V.today))} periods need cover.` : 'No classes are affected.'}`,
        hi: `आज **${a.c.short}** में **${off.length} कर्मचारी** छुट्टी पर हैं${t.length ? `, जिनमें ${t.length} शिक्षक हैं — लगभग ${V.sum(t, (s) => periodsOn(s, V.today))} पीरियड के लिए सब्स्टीट्यूट चाहिए` : ''}।`,
        list: off.slice(0, 7).map((s) => ({ title: s.name, sub: `${roleLine(s)} · ${s.today === 'A' ? 'Unplanned absence' : 'On leave'}`, icon: 'user', tone: s.today === 'A' ? 'bad' : 'warn' })),
        actions: [{ label: 'Open leave board', icon: 'calendar', go: 'hr/leave' }, { label: `Switch to ${a.c.short}`, icon: 'layers', run: () => V.setSchool(a.c.id) }, t.length ? { label: 'Arrange substitutes', icon: 'sparkles', go: 'timetable/substitution' } : null].filter(Boolean),
      };
    } });
  V.ai.intent({ id: 'hr-cpd', priority: 75,
    match: (t) => (/\bcpd\b|\btraining hours\b|\bprofessional development\b|\bcpd hours\b/.test(t) ? true : null),
    run: (_, t) => {
      const q = t.replace(/\b(how|many|much|cpd|hours?|has|have|did|done|completed|training|professional|development|of|for|the|by|what|is|are|show|me|teacher|sir|madam|ms|mrs|mr|dr|logged|so|far|this|session|year)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const pool = V.db.scope('staff', (s) => s.type === 'Teaching');
      const toks = q.split(' ').filter((w) => w.length > 2);
      const hit = toks.length ? V.sortBy(pool.map((s) => ({ s, sc: toks.filter((w) => plain(s.name).toLowerCase().split(' ').includes(w)).length })).filter((x) => x.sc), (x) => -x.sc)[0] : null;
      if (hit) {
        const s = hit.s; const a = apr(s); const [stt] = cpdState(s.cpd);
        return { text: `**${s.name}** (${roleLine(s)}, ${short(s.schoolId)}) has logged **${s.cpd} of ${TARGET}** CPD hours this session — **${stt.toLowerCase()}** against today’s pro-rata ${proRata()} h. Weakest appraisal area is ${a.gap.toLowerCase()}; I’d suggest “${COURSE[a.gap]}”.`, hi: `**${s.name}** ने इस सत्र में **${s.cpd} / ${TARGET}** CPD घंटे पूरे किए हैं।`, actions: [{ label: 'Open profile', icon: 'user', run: () => V.openStaff(s.id, 'growth') }, { label: 'Enrol in recommended course', icon: 'sparkles', run: () => enrol(s) }] };
      }
      const T = V.db.scope('staff', isTeacher); const behind = T.filter((s) => s.cpd < proRata());
      return { text: `Teachers ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} average **${Math.round(V.avg(T, (s) => s.cpd))} of ${TARGET}** CPD hours; **${behind.length}** are behind the pro-rata target of ${proRata()} h and ${T.filter((s) => s.cpd >= TARGET).length} have finished.`, hi: `शिक्षकों के औसतन **${Math.round(V.avg(T, (s) => s.cpd))} / ${TARGET}** CPD घंटे हुए हैं; ${behind.length} पीछे हैं।`, list: V.sortBy(behind, (s) => s.cpd).slice(0, 5).map((s) => ({ title: s.name, sub: `${s.cpd} h · ${roleLine(s)} · ${short(s.schoolId)}`, icon: 'book-open', tone: 'warn' })), actions: [{ label: 'Open CPD', go: 'hr/cpd' }] };
    } });
  V.ai.intent({ id: 'hr-candidate', priority: 74,
    match: (t) => (/\b(add|new|create|register|enter|log)\b.*\b(candidate|applicant)\b|\b(candidate|applicant) for\b/.test(t) ? true : null),
    run: (_, t) => {
      const lvl = (t.match(/\b(pgt|tgt|prt|ntt)\b/) || [])[1]; const subj = SUBJECTS.find((x) => t.includes(x.toLowerCase())) || (/\bmaths?\b/.test(t) ? 'Mathematics' : /\bcomputer\b/.test(t) ? 'Computer Science' : '');
      const post = lvl ? `${lvl.toUpperCase()}${subj ? ' ' + subj : ''}` : subj;
      const ops = V.db.scope('openings', (o) => o.status === 'Open'); const op = ops.find((o) => post && o.post.toLowerCase() === post.toLowerCase()) || ops.find((o) => subj && o.subject === subj && (!lvl || o.role === lvl.toUpperCase()));
      const n = op ? V.db.where('candidates', (c) => c.openingId === op.id).length : 0;
      const open = () => V.candidateForm(op ? { openingId: op.id } : { post });
      setTimeout(() => { if (!document.querySelector('.voice')) open(); }, 700);
      return {
        text: op ? `Opening a new candidate form for **${op.post}** at **${short(op.schoolId)}** — ${op.positions} position${op.positions > 1 ? 's' : ''} open, ${n} candidate${n === 1 ? '' : 's'} already in the pipeline. Say the details and I’ll fill the fields.` : `There’s no open requisition for **${post || 'that post'}** in ${V.scopeLabel()}. I’ve opened the form so you can attach the candidate to the closest opening.`,
        hi: op ? `**${op.post}** (${short(op.schoolId)}) के लिए नया उम्मीदवार फ़ॉर्म खोल रहा हूँ।` : `**${post}** के लिए कोई खुली पोस्ट नहीं है; फ़ॉर्म खोल दिया है।`,
        actions: [{ label: 'Fill candidate form', icon: 'user-plus', run: open }, { label: 'Open pipeline', icon: 'kanban', go: 'hr/recruitment' }],
      };
    } });
  V.ai.intent({ id: 'hr-people', priority: 73,
    match: (t) => (/\b(how many (teachers|staff|employees)|headcount|teacher[- ]?(to[- ])?student ratio|student[- ]?(to[- ])?teacher ratio|pupil[- ]?teacher ratio|\bptr\b|police verification|verification (pending|status)|pocso training)\b/.test(t) ? true : null),
    run: (_, t) => {
      const st = V.db.scope('staff'); const T = st.filter(isTeacher); const n = V.db.scope('students', (s) => s.status === 'Active').length;
      if (/verification|pocso/.test(t)) {
        const gap = st.filter((s) => s.verification !== 'Verified'); const cg = gap.filter((s) => CONTACT.includes(s.role) && !s.verifInit);
        return { text: `**${st.length - gap.length} of ${st.length}** staff ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} are police-verified. **${gap.filter((s) => s.verification === 'Expired').length} expired**, ${gap.filter((s) => s.verification === 'Pending').length} pending — **${cg.length}** of them in child-contact roles with nothing filed. POCSO training is at ${Math.round((st.filter((s) => docs(s).pocsoOk).length / (st.length || 1)) * 100)}%.`, hi: `${st.length} में से **${st.length - gap.length}** कर्मचारियों का पुलिस सत्यापन पूरा है; ${cg.length} ड्राइवर/अटेंडेंट/गार्ड का बाकी है।`, actions: [{ label: 'Initiate for child-contact staff', icon: 'shield-check', run: () => initiateVerif(cg) }, { label: 'Open compliance', go: 'hr/compliance' }] };
      }
      return { text: `**${V.fmt.num(st.length)} staff** ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}: ${T.length} teachers and ${st.length - T.length} leadership & support. Teacher : student ratio is **1 : ${(n / (T.length || 1)).toFixed(1)}** (CBSE ceiling 1 : 30).${V.isGroup() ? ' By campus: ' + V.schools().map((s) => `${s.short} 1:${ptrOf(s.id).toFixed(1)}`).join(', ') + '.' : ''}`, hi: `कुल **${V.fmt.num(st.length)} कर्मचारी**, जिनमें ${T.length} शिक्षक हैं। शिक्षक-छात्र अनुपात **1 : ${Math.round(n / (T.length || 1))}** है।`, actions: [{ label: 'Open HR', go: 'hr' }] };
    } });

  V.register({
    id: 'hr', title: 'People & HR', group: 'people', icon: 'users', order: 1,
    aliases: ['hr', 'human resources', 'staff', 'teachers', 'employees', 'faculty', 'people', 'leave', 'recruitment', 'hiring', 'cpd', 'appraisal', 'police verification', 'karmchari'],
    badge: () => { const n = V.db.scope('approvals', (a) => a.type === 'Leave' && a.status === 'Pending').length; return n || null; },
    seed, render,
    search: (q) => {
      const out = [];
      V.db.scope('candidates', (c) => c.name.toLowerCase().includes(q) || c.post.toLowerCase().includes(q)).slice(0, 3).forEach((c) => out.push({ title: c.name, sub: `Candidate · ${c.post} · ${short(c.schoolId)} · ${STAGES.find((x) => x.id === c.stage).label}`, icon: 'briefcase', run: () => { V.go('hr/recruitment'); setTimeout(() => openCandidate(c), 120); } }));
      V.db.scope('workshops', (w) => w.title.toLowerCase().includes(q)).slice(0, 2).forEach((w) => out.push({ title: w.title, sub: `Workshop · ${V.fmt.date(w.date)} · ${w.hours} h`, icon: 'book-open', run: () => V.go('hr/cpd') }));
      return out;
    },
    quick: [{ label: 'Apply leave for staff', icon: 'calendar', run: () => V.applyLeave() }, { label: 'Add candidate', icon: 'user-plus', run: () => V.candidateForm() }, { label: 'Add staff member', icon: 'users', run: () => staffForm() }],
  });
})();

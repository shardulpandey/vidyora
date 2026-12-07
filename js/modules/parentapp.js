/* Vidyora — Family app: live preview of the parent, teacher and driver apps, adoption and push log. */
(function () {
  'use strict';
  const V = window.V;
  const MOD = 'parentapp';

  /* ------------------------------------------------------------ constants */
  const ADOPT = { dwk: [0.81, 0.64], ggn: [0.77, 0.6], nda: [0.71, 0.52], ddn: [0.86, 0.7], lko: [0.66, 0.47] };
  const SUBJ_HI = { Mathematics: 'गणित', English: 'अंग्रेज़ी', Hindi: 'हिंदी', Science: 'विज्ञान', 'Social Science': 'सामाजिक विज्ञान', 'Social Studies': 'सामाजिक अध्ययन', EVS: 'पर्यावरण अध्ययन', Sanskrit: 'संस्कृत', 'Computer Science': 'कंप्यूटर', Computers: 'कंप्यूटर', Physics: 'भौतिकी', Chemistry: 'रसायन विज्ञान', Biology: 'जीव विज्ञान', Accountancy: 'लेखाशास्त्र', Economics: 'अर्थशास्त्र', 'Business Studies': 'व्यवसाय अध्ययन', History: 'इतिहास', Geography: 'भूगोल', 'Political Science': 'राजनीति विज्ञान', Art: 'कला', Music: 'संगीत', 'Physical Education': 'शारीरिक शिक्षा', French: 'फ़्रेंच', German: 'जर्मन' };
  const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
  const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const DAY_S = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const PUSH_TYPES = ['Attendance', 'Bus', 'Homework', 'Fees', 'Circular', 'Message', 'Trip', 'SOS'];
  const PUSH_ICON = { Attendance: 'clipboard-check', Bus: 'bus', Homework: 'book-open', Fees: 'rupee', Circular: 'file', Message: 'message', Trip: 'route', SOS: 'siren' };
  const RULES = [
    { id: 'gate', type: 'Attendance', name: 'Gate entry alert', rule: 'When a child taps in at the gate → push “reached school at 7:42 am” to the parent', base: 0.92 },
    { id: 'absent', type: 'Attendance', name: 'Absent by 9:15 am', rule: 'When attendance marks a child absent → push + WhatsApp to both parents', base: 0.06 },
    { id: 'bus', type: 'Bus', name: 'Bus 5 minutes away', rule: 'When the bus is 5 minutes from a child’s stop → push to that stop’s parents', base: 0.55 },
    { id: 'hw', type: 'Homework', name: 'Homework posted', rule: 'When a teacher posts homework → push to the class with the due date', base: 0.3 },
    { id: 'fee', type: 'Fees', name: 'Fee due in 3 days', rule: 'Three days before an instalment is due → push with a one-tap UPI link', base: 0.18 },
    { id: 'circ', type: 'Circular', name: 'Circular not acknowledged', rule: '48 hours after a circular, if not acknowledged → push a reminder', base: 0.22 },
  ];

  /* ---------------------------------------------------------------- utils */
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const isHiText = (t) => /[ऀ-ॿ]/.test(t || '');
  const first = (n) => String(n || '').replace(/^(Mr|Mrs|Ms|Dr|Col)\.?\s+/i, '').split(' ')[0];
  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const short = (id) => (id ? V.schoolName(id, true) : 'All campuses');
  const hiDate = (d) => { d = typeof d === 'string' ? V.parseISO(d) : new Date(d); return `${HI_DAYS[d.getDay()]}, ${d.getDate()} ${HI_MONTHS[d.getMonth()]}`; };
  const hiTime = (hm) => { const [h, m] = String(hm).split(':').map(Number); const p = h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 19 ? 'शाम' : 'रात'; return `${p} ${h > 12 ? h - 12 : h}${m ? ':' + String(m).padStart(2, '0') : ''} बजे`; };
  const enTime = (hm) => { const [h, m] = String(hm).split(':').map(Number); return `${h > 12 ? h - 12 : h || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
  const subjHi = (s) => SUBJ_HI[s] || s;
  const nowHM = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const toMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const ui = () => V.kv('paUI', () => ({ role: 'parent', studentId: null, screen: 'home', tscreen: 'att', tclass: null, droute: null, tab: 'preview' }));
  const activeKids = (sids) => V.db.all('students').filter((s) => s.status === 'Active' && sids.includes(s.schoolId));

  /* --------------------------------------------------- family + adoption */
  /** Families of a campus ranked deterministically; the first `installed` have the app. */
  const famCache = {};
  function familiesOf(sid) {
    const kids = activeKids([sid]); const key = sid + ':' + kids.length;
    if (famCache[sid] && famCache[sid].key === key) return famCache[sid].list;
    const by = {}; kids.forEach((s) => { (by[s.phone] = by[s.phone] || []).push(s); });
    const list = V.sortBy(Object.entries(by).map(([phone, ch]) => ({ phone, kids: ch, h: (V.hash(phone + 'app') % 100000) / 100000, h2: (V.hash(phone + 'wk') % 1000) / 1000 })), (f) => f.h);
    const a = ADOPT[sid] || [0.7, 0.5]; const inst = Math.round(list.length * a[0]);
    list.forEach((f, i) => { f.rank = i; f.installed = i < inst; f.weekly = f.installed && f.h2 < a[1] / a[0]; f.os = f.h2 < 0.82 ? 'Android' : 'iOS'; f.lang = (V.hash(f.phone + 'lg') % 100) < 38 ? 'हिंदी' : 'English'; f.last = f.weekly ? Math.floor(f.h2 * 6 * 24) : f.installed ? 7 * 24 + Math.floor(f.h2 * 40 * 24) : null; });
    famCache[sid] = { key, list };
    return list;
  }
  const invites = () => V.kv('paInvited', () => ({ bulk: {}, phones: {} }));
  function famStatus(f, sid) { if (f.installed) return 'Installed'; const iv = invites(); return iv.phones[f.phone] || iv.bulk[sid] ? 'Invited' : 'Not installed'; }
  V.appAdoption = () => {
    const out = {};
    V.schools().forEach((sc) => { const L = familiesOf(sc.id); const iv = invites(); out[sc.id] = { families: L.length, installed: L.filter((f) => f.installed).length, weekly: L.filter((f) => f.weekly).length, invited: iv.bulk[sc.id] ? L.filter((f) => !f.installed).length : L.filter((f) => !f.installed && iv.phones[f.phone]).length }; });
    return out;
  };
  V.appInvite = (sid, n) => {
    const iv = invites(); const L = familiesOf(sid).filter((f) => !f.installed && !iv.phones[f.phone]);
    if (iv.bulk[sid]) return 0;
    if (n >= L.length) iv.bulk[sid] = Date.now(); else L.slice(0, n).forEach((f) => { iv.phones[f.phone] = Date.now(); });
    V.save(); return Math.min(n, L.length);
  };
  function adoptionOf(sids) {
    const A = V.appAdoption(); const fam = sum(sids, (id) => (A[id] || {}).families || 0);
    return { fam, inst: sum(sids, (id) => (A[id] || {}).installed || 0), weekly: sum(sids, (id) => (A[id] || {}).weekly || 0), invited: sum(sids, (id) => (A[id] || {}).invited || 0) };
  }

  /* ----------------------------------------------------------- push log */
  function push(o) {
    const rec = { schoolId: o.schoolId || null, studentId: o.studentId || null, type: o.type || 'Message', title: o.title, text: o.text || '', n: Math.max(1, o.n || 1), opened: Math.round((o.n || 1) * (o.openRate != null ? o.openRate : 0.7)), at: Date.now(), by: o.by || 'Automation', role: o.role || 'parent' };
    ['ids', 'route', 'stop', 'cls', 'to'].forEach((k) => { if (o[k] != null) rec[k] = o[k]; });
    const L = V.db.all('pushLog'); if (L.length > 260) L.splice(260);
    return V.db.add('pushLog', rec);
  }
  function seedPush() {
    const r = V.seeded(63117); const out = [];
    V.schools().forEach((sc) => {
      const kids = activeKids([sc.id]); const routes = V.db.where('routes', (x) => x.schoolId === sc.id); const fam = familiesOf(sc.id).filter((f) => f.installed).length;
      const T = [
        ['Attendance', 'Gate entry alerts', () => `${r.int(780, 1100)} children tapped in · parents notified`, () => r.int(780, Math.max(800, fam)), 0.81, [[8, 5], [8, 10], [8, 15]]],
        ['Attendance', 'Absent today', () => 'Your ward was marked absent. Tap to apply for leave.', () => r.int(22, 60), 0.88, [[9, 15], [9, 20], [9, 25]]],
        ['Bus', 'Bus 5 minutes away', () => `Route ${routes.length ? r.pick(routes).no : 3} is 5 minutes from your stop`, () => r.int(18, 44), 0.93, [[7, 5], [7, 20], [14, 35], [14, 50]]],
        ['Homework', 'Homework posted', () => `${r.pick(['Mathematics', 'English', 'Science', 'Hindi'])} homework for ${V.fmt.cls(r.pick(sc.grades.filter((g) => V.gradeIndex(g) >= 3)), 'A')} · due ${V.fmt.date(V.addDays(V.today, 2), 'short')}`, () => r.int(28, 42), 0.74, [[16, 10], [17, 40], [19, 5]]],
        ['Fees', 'Q3 fee due in 3 days', () => 'Pay in one tap with UPI on the app', () => r.int(140, 260), 0.66, [[10, 0], [18, 30]]],
        ['Circular', 'Please acknowledge the circular', () => 'Annual Sports Day — invitation and consent', () => r.int(300, 520), 0.58, [[11, 30], [19, 0]]],
      ];
      for (let i = 0; i < 12; i++) {
        const t = T[i % T.length]; const n = t[3](); const hm = r.pick(t[5]); const at = V.at(hm[0], hm[1], i < 2 ? 0 : -Math.floor(i / 2) - r.int(0, 1));
        out.push({ id: `pl-${sc.id}-${String(i + 1).padStart(2, '0')}`, schoolId: sc.id, studentId: null, type: t[0], title: t[1], text: t[2](), n, opened: Math.round(n * V.clamp(t[4] + r.float(-0.06, 0.04), 0.3, 0.98)), at: Math.min(at, V.nowAt().getTime() - 60000), by: 'Automation', role: 'parent' });
      }
      if (kids.length && routes.length) out.push({ id: `pl-${sc.id}-trip`, schoolId: sc.id, studentId: null, type: 'Trip', title: `Route ${routes[0].no} trip completed`, text: `${routes[0].students || 30} children dropped · all stops on time`, n: routes[0].students || 30, opened: Math.round((routes[0].students || 30) * 0.71), at: V.at(14, 52, -1), by: 'Driver app', role: 'driver' });
    });
    V.db.set('pushLog', V.sortBy(out, (x) => -x.at));
  }
  const RULE_AT = { gate: [7, 52, 0], absent: [9, 15, 0], bus: [7, 5, 0], hw: [16, 10, -1], fee: [10, 0, -1], circ: [11, 30, -1] };
  const rulesKv = () => V.kv('paRules', () => Object.fromEntries(RULES.map((x) => { const a = RULE_AT[x.id]; return [x.id, { on: true, last: Math.min(V.at(a[0], a[1], a[2]), V.nowAt().getTime() - 3e5), n: 0 }]; })));

  /* ------------------------------------------ student data (defensive) */
  const HW_BANK = {
    Mathematics: ['Exercise 7.2 — questions 1 to 12', 'Worksheet on fractions (both sides)', 'Practise 10 word problems from the chapter'],
    English: ['Write a 150-word paragraph on “My favourite festival”', 'Read chapter 5 and answer Q1–Q6', 'Learn the spellings list for Friday'],
    Science: ['Label the diagram of the human heart', 'Note down three examples of chemical change at home', 'Answer the back exercise of chapter 9'],
    Hindi: ['पाठ 6 के प्रश्न-उत्तर लिखिए', 'दस नए शब्दों से वाक्य बनाइए', 'कविता याद कीजिए'],
    'Social Science': ['Map work: mark the major rivers of India', 'Answer Q1–Q5 of “Resources and Development”'],
    EVS: ['Draw and colour three animals that live in water', 'Collect five different leaves and paste them'],
    default: ['Revise today’s class notes', 'Complete the worksheet shared in class'],
  };
  function homeworkOf(s) {
    let list = [];
    try { if (typeof V.homeworkFor === 'function') list = (V.homeworkFor(s) || []).map((h) => ({ id: h.id, subject: h.subject, title: h.title, due: h.due, status: h.status, src: 'lms' })); } catch (e) { list = []; }
    const mine = (V.kv('paHomework', []) || []).filter((h) => h.schoolId === s.schoolId && h.grade === s.grade && h.section === s.section).map((h) => Object.assign({ status: 'Pending', src: 'teacher' }, h));
    list = mine.concat(list);
    if (list.filter((h) => h.due >= V.iso(V.today)).length < 2) {
      const r = V.seeded(V.hash(s.schoolId + s.grade + s.section + V.iso(V.today))); const subs = V.subjectsFor(s.grade).filter((x) => HW_BANK[x] || /math|english|science|hindi/i.test(x)).slice(0, 5);
      for (let i = 0; i < 3; i++) { const sub = subs[i % Math.max(1, subs.length)] || 'English'; const bank = HW_BANK[sub] || HW_BANK.default; list.push({ id: `hwd-${s.id}-${i}`, subject: sub, title: r.pick(bank), due: V.iso(V.addDays(V.today, i === 0 ? (V.today.getDay() === 6 ? 2 : 1) : i + 1)), status: 'Pending', src: 'derived' }); }
    }
    return V.sortBy(list, (h) => h.due);
  }
  function timetableOf(s) {
    try { if (typeof V.timetableOf === 'function') { const tt = V.timetableOf(s.schoolId, s.grade, s.section); if (tt && tt.days && tt.days.length) return tt.days.map((d) => d.periods.map((p) => ({ no: p.no, start: p.start, end: p.end, subject: p.subject, teacher: p.teacherName || '', room: p.room || '' }))); } } catch (e) { /* fall back */ }
    const subs = V.subjectsFor(s.grade); const r = V.seeded(V.hash(s.schoolId + s.grade + s.section + 'tt'));
    const bell = ['07:50', '08:35', '09:20', '10:25', '11:10', '11:55', '12:40', '13:25'];
    return DAY_S.map(() => bell.map((b, i) => ({ no: i + 1, start: b, end: V.fmt.time(V.parseISO(V.iso(V.today)).setHours(+b.slice(0, 2), +b.slice(3) + 40)).replace(/ (am|pm)/, ''), subject: r.pick(subs), teacher: '', room: '' })));
  }
  function busOf(s) {
    if (!s.route) return null; const rt = V.db.get('routes', s.route); if (!rt) return null;
    const stop = rt.stops.find((x) => x.name === s.stop) || rt.stops[0];
    let eta = null; let live = null;
    try { if (typeof V.busEta === 'function') eta = V.busEta(rt.id, stop.name); } catch (e) { eta = null; }
    try { if (typeof V.busLive === 'function') live = V.busLive(rt.id); } catch (e) { live = null; }
    if (eta == null || !isFinite(eta)) { const d = toMin(stop.time) + (rt.delayMin || 0) - nowHM(); eta = d > 0 && d < 240 ? d : null; }
    const pmDep = V.gradeIndex(s.grade) >= 8 ? '14:10' : '12:40'; const drop = toMin(pmDep) + Math.max(6, toMin(rt.arrive) - toMin(stop.time));
    const phase = nowHM() < toMin(stop.time) + 5 ? 'am' : nowHM() < toMin(pmDep) ? 'school' : nowHM() < drop ? 'pm' : 'done';
    return { rt, stop, eta: eta != null ? Math.max(1, Math.round(eta)) : null, live, phase, pmDep, dropAt: `${String(Math.floor(drop / 60)).padStart(2, '0')}:${String(drop % 60).padStart(2, '0')}`, delay: rt.status !== 'On time' ? rt.delayMin || 0 : 0, status: rt.status };
  }
  function monthAtt(s) { const r = V.seeded(V.hash(s.id + 'month')); return Math.round(V.clamp(s.att + r.float(-3, 3), 55, 100)); }
  function marksOf(s) {
    try { if (typeof V.studentMarks === 'function') return V.studentMarks(s).map((m) => ({ sub: m.sub, v: m.v })); } catch (e) { /* fall back */ }
    const r = V.seeded(V.hash(s.id)); return V.subjectsFor(s.grade).slice(0, 6).map((sub) => ({ sub, v: Math.round(V.clamp(s.score + r.gauss(0, 8), 25, 100)) }));
  }
  const cbse = (v) => (V.cbseGrade ? V.cbseGrade(v) : v >= 91 ? 'A1' : v >= 81 ? 'A2' : v >= 71 ? 'B1' : v >= 61 ? 'B2' : v >= 51 ? 'C1' : v >= 41 ? 'C2' : v >= 33 ? 'D' : 'E');
  function hpcOf(s) {
    try { if (typeof V.hpcOf === 'function') return V.hpcOf(s); } catch (e) { /* fall back */ }
    const r = V.seeded(V.hash(s.id + 'hpc')); return { Cognitive: V.clamp(s.score + r.gauss(0, 6), 30, 100), 'Socio-emotional': V.clamp(72 + r.gauss(0, 10), 30, 100), Physical: V.clamp(72 + r.gauss(0, 12), 30, 100), Creativity: V.clamp(68 + r.gauss(0, 12), 30, 100) };
  }
  const classTeacher = (s) => { try { const c = V.classTeacher ? V.classTeacher(s.schoolId, s.grade, s.section) : null; return c && c.name ? c : null; } catch (e) { return null; } };
  const siblings = (s) => V.db.all('students').filter((x) => x.phone === s.phone && x.status === 'Active');
  const pendingCirculars = (s) => { const acks = V.kv('paAcks', {}); return V.db.has('circulars') ? V.sortBy(V.db.all('circulars').filter((c) => c.needAck && (c.schoolId === s.schoolId || c.schoolId == null) && !acks[c.id + '|' + s.phone] && V.daysBetween(V.parseISO(c.date), V.today) <= 21), (c) => c.date, -1) : []; };
  function pickDemo(sids) {
    const kids = activeKids(sids);
    const good = kids.filter((s) => s.route && s.fee.due > 0 && V.gradeIndex(s.grade) >= 7 && V.gradeIndex(s.grade) <= 10 && s.today !== 'A');
    const L = good.length ? good : kids; return L.length ? L[V.hash(sids.join(',')) % L.length] : null;
  }
  function currentStudent() {
    const u = ui(); const sids = scopeIds(); let s = u.studentId ? V.db.get('students', u.studentId) : null;
    if (!s || !sids.includes(s.schoolId) || s.status !== 'Active') { s = pickDemo(sids); u.studentId = s ? s.id : null; }
    return s;
  }

  /* ------------------------------------------------------- UPI payments */
  function feeHead(s) { const q = V.today.getMonth() >= 9 ? 'Q3 instalment (Oct–Dec)' : 'Q2 instalment (Jul–Sep)'; return s.fee.overdueDays > 75 ? 'Arrears + ' + q : q; }
  function payNow(s, amt, mode, ref) {
    const sc = V.schoolOf(s.schoolId); amt = Math.round(Math.min(amt, s.fee.due)); if (amt <= 0) return null;
    s.fee.paid += amt; s.fee.due = Math.max(0, s.fee.due - amt); if (!s.fee.due) s.fee.overdueDays = 0; s.fee.lastPaid = V.iso(V.today);
    const p = V.db.add('payments', { schoolId: s.schoolId, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), amount: amt, mode: 'UPI', ref, at: Date.now(), head: feeHead(s), receipt: `${sc.code}/R/${String(V.today.getFullYear()).slice(2)}/${Math.floor(10000 + Math.random() * 89999)}`, channel: 'Online', via: 'Family app' });
    V.emit('db', { name: 'students' });
    push({ schoolId: s.schoolId, studentId: s.id, type: 'Fees', title: `Payment received · ${V.fmt.inr(amt)}`, text: `Receipt ${p.receipt} for ${s.name}`, n: 1, openRate: 1, by: 'Family app' });
    V.log(`${V.fmt.inr(amt)} paid by ${first(s.father)} for ${s.name} via the Family app (UPI ${mode}) · receipt ${p.receipt}`, { module: MOD, schoolId: s.schoolId });
    V.notify({ title: `${V.fmt.inr(amt)} received in the Family app`, text: `${s.name} (${V.fmt.cls(s.grade, s.section)}) · UPI · auto-reconciled`, tone: 'good', icon: 'rupee', schoolId: s.schoolId, href: 'fees' });
    return p;
  }
  function upiSheet(host, s, after) {
    const inst = Math.round(s.fee.annual / 4); const opts = [{ id: 'inst', label: 'This instalment', v: Math.min(s.fee.due, inst) }, { id: 'full', label: 'Full outstanding', v: s.fee.due }].filter((o, i, a) => o.v > 0 && (i === 0 || o.v !== a[0].v));
    let pick = opts[0] ? opts[0].id : null; let mode = 'app';
    const sh = document.createElement('div'); sh.className = 'pa-sheet-wrap';
    const draw = () => {
      const amt = (opts.find((o) => o.id === pick) || {}).v || 0;
      sh.innerHTML = `<div class="pa-sheet-bg" data-act="pa-sh-x"></div><div class="pa-sheet"><i class="pa-grab"></i>
        <div class="pa-sh-h"><b>Pay school fee</b><small>${V.esc(s.name)} · ${V.esc(feeHead(s))}</small></div>
        <div class="pa-opts">${opts.map((o) => `<button type="button" class="pa-opt ${o.id === pick ? 'on' : ''}" data-act="pa-amt" data-v="${o.id}"><span>${o.label}</span><b>${V.fmt.inr(o.v)}</b></button>`).join('')}</div>
        <div class="pa-l">Pay with</div>
        <div class="pa-modes">${[['app', 'UPI app', 'phone2'], ['id', 'UPI ID', 'at'], ['card', 'Debit card', 'wallet']].map(([id, l, ic]) => `<button type="button" class="pa-mode ${mode === id ? 'on' : ''}" data-act="pa-mode" data-v="${id}">${V.icon(ic === 'at' ? 'mail' : ic, 16)}<span>${l}</span></button>`).join('')}</div>
        ${mode === 'id' ? `<input class="pa-in" id="pa-vpa" value="${V.esc(first(s.father).toLowerCase())}${String(s.phone).slice(-4)}@upi" aria-label="UPI ID">` : ''}
        <button type="button" class="pa-pay" data-act="pa-pay">${V.icon('lock', 15)} Pay ${V.fmt.inr(amt)}</button>
        <small class="pa-fine">Secured by the school's payment gateway · receipt is instant</small></div>`;
    };
    draw(); host.appendChild(sh); requestAnimationFrame(() => sh.classList.add('in'));
    const close = () => { sh.classList.remove('in'); setTimeout(() => sh.remove(), 220); };
    V.bind(sh, {
      'pa-sh-x': close,
      'pa-amt': (b) => { pick = b.dataset.v; draw(); },
      'pa-mode': (b) => { mode = b.dataset.v; draw(); },
      'pa-pay': async () => {
        const amt = (opts.find((o) => o.id === pick) || {}).v || 0; if (!amt) return;
        const box = sh.querySelector('.pa-sheet'); box.innerHTML = `<i class="pa-grab"></i><div class="pa-proc"><span class="pa-spin"></span><b>Waiting for UPI approval…</b><small>Approve ${V.fmt.inr(amt)} in your UPI app</small></div>`;
        await V.sleep(1300); if (!sh.isConnected) return;
        const ref = String(400000000000 + Math.floor(Math.random() * 99999999999)).slice(0, 12);
        const p = payNow(s, amt, mode === 'card' ? 'card' : 'UPI', ref);
        box.innerHTML = `<i class="pa-grab"></i><div class="pa-done"><span class="pa-tick">${V.icon('check', 26)}</span><b>${V.fmt.inr(amt)} paid</b><small>UTR ${ref} · ${V.fmt.dt(Date.now())}</small><div class="pa-rc"><span>Receipt</span><b>${V.esc(p ? p.receipt : '')}</b><span>Balance</span><b>${V.fmt.inr(s.fee.due)}</b></div><div class="pa-row2"><button type="button" class="pa-btn2" data-act="pa-rcpt">${V.icon('download', 15)} Receipt</button><button type="button" class="pa-btn" data-act="pa-sh-done">Done</button></div></div>`;
        V.bind(sh, { 'pa-rcpt': () => { if (p && typeof V.printReceipt === 'function') V.printReceipt(p); else V.toast('Receipt saved to the app', { tone: 'good' }); }, 'pa-sh-done': () => { close(); after && after(); } });
        V.toast(`**${V.fmt.inr(amt)}** received from ${(first(s.father))} · receipt ${(p ? p.receipt : '')}`, { tone: 'good' });
      },
    });
  }

  /* ---------------------------------------------------- parent screens */
  const P_NAV = [['home', 'Home', 'home'], ['tt', 'Timetable', 'calendar'], ['prog', 'Progress', 'trending-up'], ['msg', 'Messages', 'message'], ['ai', 'Assistant', 'sparkles']];
  const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
  const dueLabel = (iso) => { const d = V.daysBetween(V.today, V.parseISO(iso)); return d < 0 ? 'Overdue' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : V.fmt.date(iso, 'day').replace(/^(\w{3})\w*/, '$1'); };
  const dueLow = (iso) => { const l = dueLabel(iso); return /^(Today|Tomorrow|Overdue)$/.test(l) ? l.toLowerCase() : l; };
  function scrHome(s) {
    const b = busOf(s); const hw = homeworkOf(s).filter((h) => h.due >= V.iso(V.today)).slice(0, 3); const circ = pendingCirculars(s)[0]; const sib = siblings(s);
    const st = s.today === 'P' ? ['good', 'In school', `Tapped in at ${enTime(s.inTime || '07:44')}`] : s.today === 'L' ? ['warn', 'Late', `Reached at ${enTime(s.inTime || '08:12')}`] : ['bad', 'Absent', 'Marked absent at 9:15 am'];
    const ma = monthAtt(s);
    const busTile = !b ? `<div class="pa-tile"><small>Transport</small><b>${s.boarder ? 'Boarder' : 'Own'}</b><span>${s.boarder ? 'Hostel · ' + V.esc(V.schoolName(s.schoolId, true)) : 'No school bus'}</span></div>`
      : `<button type="button" class="pa-tile clk" data-act="pa-go" data-v="bus"><small>Bus · Route ${b.rt.no}</small><b>${b.phase === 'am' && b.eta ? b.eta + ' min' : b.phase === 'pm' ? 'On the way' : b.phase === 'school' ? 'At school' : 'Dropped'}</b><span>${b.phase === 'am' ? 'to ' + V.esc(b.stop.name) : b.phase === 'school' ? 'Leaves ' + enTime(b.pmDep) : b.phase === 'pm' ? 'Drop ~' + enTime(b.dropAt) : 'at ' + V.esc(b.stop.name)}${b.delay ? ` · <em>${b.delay} min late</em>` : ''}</span></button>`;
    return `<div class="pa-hello"><div><small>${greet()},</small><b>${V.esc(first(s.mother))}</b></div>${sib.length > 1 ? `<button type="button" class="pa-kids" data-act="pa-sib">${sib.map((k) => `<span class="${k.id === s.id ? 'on' : ''}">${V.esc(k.first)}</span>`).join('')}</button>` : ''}</div>
      <div class="pa-kid">${V.ui.avatar(s.name, { size: 42 })}<div class="t"><b>${V.esc(s.name)}</b><small>${V.esc(V.fmt.cls(s.grade, s.section))} · Roll ${s.roll} · ${V.esc(V.schoolName(s.schoolId, true))}</small></div><span class="pa-st ${st[0]}">${st[1]}</span></div>
      <p class="pa-sub">${st[2]}${s.today !== 'A' ? ' · RFID gate' : ''}</p>
      <div class="pa-tiles"><div class="pa-tile"><small>Attendance · ${V.MONTHS[V.today.getMonth()]}</small><b>${ma}%</b><span>${ma >= 90 ? 'Great going' : ma >= 75 ? 'Above the 75% rule' : 'Below the 75% rule'}</span></div>${busTile}</div>
      ${s.fee.due > 0 ? `<div class="pa-fee"><div><small>Fee due${s.fee.overdueDays ? ` · ${s.fee.overdueDays > 30 ? 'overdue' : 'due soon'}` : ''}</small><b>${V.fmt.inr(s.fee.due)}</b><span>${V.esc(feeHead(s))}</span></div><button type="button" class="pa-btn" data-act="pa-pay-open">Pay now</button></div>` : `<div class="pa-fee ok"><div><small>Fees</small><b>All paid</b><span>${s.fee.lastPaid ? 'Last paid ' + V.fmt.date(s.fee.lastPaid, 'short') : 'No dues this term'}</span></div>${V.icon('check-circle', 22)}</div>`}
      <div class="pa-sec"><b>Homework</b><button type="button" data-act="pa-nav" data-v="ai" class="pa-link">Ask about it</button></div>
      ${hw.length ? hw.map((h) => `<div class="pa-hw"><span class="pa-sj">${V.esc(h.subject.slice(0, 3))}</span><div class="t"><b>${V.esc(h.subject)}</b><small>${V.esc(h.title)}</small></div><em class="${dueLabel(h.due) === 'Tomorrow' || dueLabel(h.due) === 'Today' ? 'soon' : ''}">${dueLabel(h.due)}</em></div>`).join('') : '<p class="pa-empty">No homework due</p>'}
      ${circ ? `<div class="pa-circ"><div><small>Circular ${V.esc(circ.no.split('/').pop())} · please acknowledge</small><b>${V.esc(circ.title)}</b></div><button type="button" class="pa-btn2" data-act="pa-ack" data-id="${circ.id}">Acknowledge</button></div>` : ''}`;
  }
  function scrBus(s) {
    const b = busOf(s); if (!b) return `<p class="pa-empty">${V.esc(s.first)} does not use the school bus.</p>`;
    const stops = b.rt.stops; const my = stops.indexOf(b.stop);
    const passed = b.live && b.live.passed ? b.live.passed : stops.filter((x) => toMin(x.time) + b.delay < nowHM()).map((x) => x.name);
    const drv = b.rt.driverId ? V.db.get('staff', b.rt.driverId) : null; const att = b.rt.attendantId ? V.db.get('staff', b.rt.attendantId) : null;
    return `<button type="button" class="pa-back" data-act="pa-nav" data-v="home">${V.icon('chevron-left', 16)} Home</button>
      <div class="pa-bus-h"><b>Route ${b.rt.no}</b><span class="pa-st ${b.status === 'On time' ? 'good' : 'warn'}">${b.status === 'On time' ? 'On time' : b.delay + ' min late'}</span></div>
      <p class="pa-sub">${V.esc(b.rt.reg)} · ${V.esc(b.rt.model)} · GPS${b.rt.cctv ? ' + CCTV' : ''} live</p>
      <div class="pa-eta"><b>${b.phase === 'am' && b.eta ? b.eta : '—'}</b><span>${b.phase === 'am' && b.eta ? 'minutes to ' + V.esc(b.stop.name) : b.phase === 'school' ? 'Bus is at school · leaves ' + enTime(b.pmDep) : b.phase === 'pm' ? 'Returning · drop ~' + enTime(b.dropAt) : 'Trip complete'}</span></div>
      <div class="pa-stops">${stops.map((x, i) => `<div class="pa-stop ${passed.includes(x.name) ? 'done' : ''} ${i === my ? 'cur' : ''}"><i></i><span>${V.esc(x.name)}${i === my ? ' · your stop' : ''}</span><em>${enTime(x.time)}</em></div>`).join('')}<div class="pa-stop school"><i></i><span>${V.esc(V.schoolName(s.schoolId, true))} campus</span><em>${enTime(b.rt.arrive)}</em></div></div>
      <div class="pa-crew">${drv ? `<div><small>Driver</small><b>${V.esc(drv.name)}</b></div>` : ''}${att ? `<div><small>Attendant</small><b>${V.esc(att.name)}</b></div>` : ''}<button type="button" class="pa-btn2" data-act="pa-callbus">${V.icon('phone', 14)} Call</button></div>`;
  }
  function scrTT(s) {
    const tt = timetableOf(s); const u = ui(); const di = u.ttDay != null ? u.ttDay : V.clamp(V.today.getDay() - 1, 0, 5); const day = tt[di] || [];
    const isToday = di === V.today.getDay() - 1; const nm = nowHM();
    return `<div class="pa-title"><b>Timetable</b><small>${V.esc(V.fmt.cls(s.grade, s.section))}</small></div>
      <div class="pa-days">${DAY_S.map((d, i) => `<button type="button" class="${i === di ? 'on' : ''}" data-act="pa-day" data-v="${i}">${d}</button>`).join('')}</div>
      <div class="pa-tt">${day.map((p) => { const cur = isToday && nm >= toMin(p.start) && nm < toMin(p.end); return `<div class="pa-p ${cur ? 'now' : ''}"><em>${V.esc(p.start)}</em><div class="t"><b>${V.esc(p.subject)}</b><small>${V.esc([p.teacher, p.room].filter(Boolean).join(' · ') || 'Period ' + p.no)}</small></div>${cur ? '<span class="pa-st good">Now</span>' : ''}</div>`; }).join('') || '<p class="pa-empty">No classes</p>'}</div>`;
  }
  function scrProg(s) {
    const mk = marksOf(s); const avg = Math.round(sum(mk, (m) => m.v) / (mk.length || 1)); const h = hpcOf(s);
    return `<div class="pa-title"><b>Progress</b><small>Half-yearly · ${V.session}</small></div>
      <div class="pa-score"><div><b>${avg}%</b><small>Average · ${cbse(avg)}</small></div><div><b class="${s.trend >= 0 ? 'up' : 'dn'}">${s.trend >= 0 ? '+' : ''}${s.trend}</b><small>vs last term</small></div><div><b>${monthAtt(s)}%</b><small>Attendance</small></div></div>
      <div class="pa-sec"><b>Subjects</b></div>
      ${mk.map((m) => `<div class="pa-mk"><span>${V.esc(m.sub)}</span><div class="pa-bar"><i style="width:${m.v}%;background:${m.v >= 75 ? 'var(--good)' : m.v >= 50 ? 'var(--s4)' : 'var(--bad)'}"></i></div><b>${m.v}</b><em>${cbse(m.v)}</em></div>`).join('')}
      <div class="pa-sec"><b>Holistic progress card</b></div>
      ${Object.entries(h).slice(0, 6).map(([k, v]) => `<div class="pa-mk"><span>${V.esc(k)}</span><div class="pa-bar"><i style="width:${Math.round(v)}%;background:var(--s1)"></i></div><b>${Math.round(v)}</b><em></em></div>`).join('')}
      <button type="button" class="pa-btn2 pa-wide" data-act="pa-rc">${V.icon('download', 15)} Download report card</button>`;
  }
  function chatSeed(s) {
    const ct = classTeacher(s); const r = V.seeded(V.hash(s.id + 'chat'));
    const t = ct ? ct.name : 'Class teacher';
    return [
      { from: 't', text: r.pick([`Good evening. ${s.first} did very well in today's spelling test — 18 out of 20.`, `${s.first} took part confidently in the class debate today.`, `Please remind ${s.first} to carry the art file tomorrow.`]), at: V.at(17, 40, -3), who: t },
      { from: 'p', text: r.pick(['Thank you for letting us know!', 'Thank you, ma’am. Will do.', 'Thanks for the update.']), at: V.at(19, 5, -3) },
      { from: 't', text: `Reminder: the PTM is on Saturday. Report cards will be shared in person.`, at: V.at(15, 20, -1), who: t },
    ];
  }
  const chats = () => V.kv('paChats', {});
  function teacherReply(s, txt) {
    const t = txt.toLowerCase(); const hi = isHiText(txt) || /\b(kal|chhutti|bimar|bukhar|kripya|nahi|aayega|aayegi)\b/.test(t);
    if (/leave|absent|fever|sick|unwell|chhutti|bimar|bukhar|छुट्टी|बीमार|बुखार/.test(t)) return hi ? `नोट कर लिया है। ${s.first} की छुट्टी दर्ज कर दी है — जल्दी ठीक हो जाए। छूटा हुआ काम ऐप पर डाल दूँगी।` : `Noted — I've marked ${s.first}'s leave. Wishing a quick recovery; I'll share the missed classwork on the app.`;
    if (/homework|hw|assignment|worksheet|होमवर्क/.test(t)) return hi ? `आज का होमवर्क ऐप के “Homework” में है। कोई सवाल हो तो बताइए।` : `Today's homework is on the app under Homework. Do message me if anything is unclear.`;
    if (/marks|result|test|exam|report/.test(t)) return hi ? `ज़रूर, PTM में हम विस्तार से बात करेंगे। ${s.first} की प्रगति अच्छी है।` : `Sure — let's go through it in detail at the PTM. ${s.first} is progressing well.`;
    return hi ? `धन्यवाद, मैंने देख लिया है। स्कूल समय में जवाब दूँगी।` : `Thank you — I've seen this and will get back to you during school hours.`;
  }
  function scrMsg(s) {
    const u = ui(); const tab = u.msgTab || 'teacher'; const ct = classTeacher(s);
    const list = chatSeed(s).concat(chats()[s.id] || []);
    const circs = V.db.has('circulars') ? V.sortBy(V.db.all('circulars').filter((c) => (c.schoolId === s.schoolId || c.schoolId == null)), (c) => c.date, -1).slice(0, 6) : [];
    const acks = V.kv('paAcks', {});
    return `<div class="pa-title"><b>Messages</b></div>
      <div class="pa-seg">${[['teacher', 'Class teacher'], ['circ', 'Circulars']].map(([id, l]) => `<button type="button" class="${tab === id ? 'on' : ''}" data-act="pa-mtab" data-v="${id}">${l}</button>`).join('')}</div>
      ${tab === 'teacher' ? `<div class="pa-thread-h">${V.ui.avatar(ct ? ct.name : 'Class Teacher', { size: 30 })}<div><b>${V.esc(ct ? ct.name : 'Class teacher')}</b><small>Class teacher · ${V.esc(V.fmt.cls(s.grade, s.section))} · replies 8 am – 5 pm</small></div></div>
      <div class="pa-thread" id="pa-thread">${list.map((m) => `<div class="pa-b ${m.from === 'p' ? 'mine' : ''}">${V.esc(m.text)}<time>${V.fmt.rel(m.at)}</time></div>`).join('')}</div>
      <form class="pa-compose" data-f="msg"><input class="pa-in" placeholder="Message ${V.esc(ct ? first(ct.name) : 'the teacher')}…" aria-label="Message"><button type="submit" class="pa-send" aria-label="Send">${V.icon('send', 16)}</button></form>`
      : `<div class="pa-circs">${circs.map((c) => { const done = !!acks[c.id + '|' + s.phone]; return `<div class="pa-cl"><div class="t"><small>${V.esc(c.no.split('/').pop())} · ${V.fmt.date(c.date, 'short')}</small><b>${V.esc(c.title)}</b></div>${c.needAck ? (done ? '<span class="pa-st good">Acknowledged</span>' : `<button type="button" class="pa-btn2" data-act="pa-ack" data-id="${c.id}">Acknowledge</button>`) : ''}</div>`; }).join('') || '<p class="pa-empty">No circulars</p>'}</div>`}`;
  }

  /* ------------------------------------------------- in-app assistant */
  const aiLog = {};
  function aiAnswer(q, s) {
    const raw = String(q || ''); const n = V.ai.norm(raw); const t = (raw + ' ' + n).toLowerCase();
    const hi = isHiText(raw) || /\b(kya|kal|kahan|kitni|kitna|baaki|baki|hai|batao|mera|meri|kab|aaj|abhi|kaisa|kaise)\b/.test(raw.toLowerCase());
    const he = s.gender === 'F'; const nm = s.first;
    if (/home ?work|hw\b|assignment|होमवर्क|गृहकार्य/.test(t)) {
      const nd = V.iso(V.addDays(V.today, V.today.getDay() === 6 ? 2 : 1)); const ask = /\b(kal|tomorrow|कल)\b/.test(t) ? nd : null;
      let L = homeworkOf(s).filter((h) => (ask ? h.due === ask : h.due >= V.iso(V.today))); if (!L.length) L = homeworkOf(s).filter((h) => h.due >= V.iso(V.today)).slice(0, 2);
      if (!L.length) return { text: hi ? `${nm} के लिए अभी कोई होमवर्क बाकी नहीं है।` : `${nm} has no pending homework right now.` };
      return { text: hi ? `${ask ? 'कल' : 'आने वाले दिनों'} के लिए ${L.length} होमवर्क हैं: ${L.slice(0, 3).map((h) => `${subjHi(h.subject)} — ${h.title}`).join('; ')}।` : `${L.length} piece${L.length > 1 ? 's' : ''} of homework ${ask ? 'due tomorrow' : 'coming up'}: ${L.slice(0, 3).map((h) => `${h.subject} — ${h.title} (${dueLow(h.due)})`).join('; ')}.` };
    }
    if (/\bbus\b|बस|kahan|where|route|pick ?up|drop/.test(t)) {
      const b = busOf(s); if (!b) return { text: hi ? `${nm} स्कूल बस से नहीं आ${he ? 'ती' : 'ता'}।` : `${nm} doesn't use the school bus.` };
      if (b.phase === 'am' && b.eta) return { text: hi ? `रूट ${b.rt.no} की बस ${b.live && b.live.next ? b.live.next + ' के पास है और ' : ''}लगभग ${b.eta} मिनट में आपके स्टॉप ${b.stop.name} पहुँचेगी।${b.delay ? ` आज बस ${b.delay} मिनट देर से चल रही है।` : ''}` : `Route ${b.rt.no} is ${b.live && b.live.next ? 'near ' + b.live.next + ' and ' : ''}about ${b.eta} minutes from your stop, ${b.stop.name}.${b.delay ? ` It's running ${b.delay} minutes late today.` : ''}`, act: { label: 'Track live', act: 'pa-go', v: 'bus' } };
      if (b.phase === 'school') return { text: hi ? `बस अभी स्कूल में है। वापसी ${hiTime(b.pmDep)} निकलेगी और लगभग ${hiTime(b.dropAt)} तक ${b.stop.name} पहुँचेगी।` : `The bus is at school. It leaves at ${enTime(b.pmDep)} and should reach ${b.stop.name} around ${enTime(b.dropAt)}.`, act: { label: 'Track live', act: 'pa-go', v: 'bus' } };
      if (b.phase === 'pm') return { text: hi ? `बस वापसी के रास्ते पर है — लगभग ${hiTime(b.dropAt)} तक ${b.stop.name} पहुँचेगी।` : `The bus is on its way back — expected at ${b.stop.name} around ${enTime(b.dropAt)}.`, act: { label: 'Track live', act: 'pa-go', v: 'bus' } };
      return { text: hi ? `आज की यात्रा पूरी हो चुकी है; ${nm} को ${b.stop.name} पर उतार दिया गया।` : `Today's trip is complete; ${nm} was dropped at ${b.stop.name}.` };
    }
    if (/fee|fees|फ़ीस|फीस|शुल्क|baaki|baki|due|pay|बकाया|भुगतान/.test(t)) {
      if (s.fee.due <= 0) return { text: hi ? `${nm} की इस सत्र की पूरी फ़ीस जमा है। धन्यवाद!` : `All fees for ${nm} are paid for this session. Thank you!` };
      return { text: hi ? `${nm} की ${V.fmt.inr(s.fee.due)} फ़ीस बाकी है (${s.fee.overdueDays ? 'किस्त की तारीख़ निकल चुकी है' : 'अगली किस्त'})। आप अभी UPI से एक मिनट में भुगतान कर सकते हैं।` : `${V.fmt.inr(s.fee.due)} is due for ${nm} (${feeHead(s)}${s.fee.overdueDays ? ', past the due date' : ''}). You can pay in a minute with UPI.`, act: { label: `Pay ${V.fmt.inr(s.fee.due)}`, act: 'pa-pay-open' } };
    }
    if (/attendance|present|absent|हाज़िरी|हाजिरी|उपस्थिति|school pahunch|pahuncha|pahunchi|reach/.test(t)) {
      const ma = monthAtt(s);
      if (s.today === 'A') return { text: hi ? `${nm} आज अनुपस्थित ${he ? 'है' : 'है'}। इस महीने की उपस्थिति ${ma}% है।` : `${nm} is marked absent today. Attendance this month is ${ma}%.` };
      return { text: hi ? `${nm} आज ${hiTime(s.inTime || '07:44')} स्कूल ${he ? 'पहुँची' : 'पहुँचा'}${s.today === 'L' ? ' (देर से)' : ''}। इस महीने की उपस्थिति ${ma}% है।` : `${nm} reached school at ${enTime(s.inTime || '07:44')} today${s.today === 'L' ? ' (late)' : ''}. Attendance this month is ${ma}%.` };
    }
    if (/time ?table|period|schedule|kal kya|subjects? (tomorrow|kal)|padhai/.test(t)) {
      const tt = timetableOf(s); const nd = V.addDays(V.today, V.today.getDay() === 6 ? 2 : 1); const day = tt[V.clamp(nd.getDay() - 1, 0, 5)] || [];
      const subs = [...new Set(day.map((p) => p.subject).filter((x) => x && x !== 'Free'))];
      return { text: hi ? `${hiDate(nd)} को ${day.length} पीरियड हैं: ${subs.map(subjHi).join(', ')}।` : `${V.fmt.date(nd, 'day')}: ${day.length} periods — ${subs.join(', ')}.`, act: { label: 'Open timetable', act: 'pa-nav', v: 'tt' } };
    }
    if (/marks|result|score|grade|exam|report|अंक|परिणाम|नंबर/.test(t)) {
      const mk = V.sortBy(marksOf(s), (m) => -m.v); const avg = Math.round(sum(mk, (m) => m.v) / (mk.length || 1));
      return { text: hi ? `अर्धवार्षिक में ${nm} का औसत ${avg}% (${cbse(avg)}) है। सबसे अच्छा ${subjHi(mk[0].sub)} (${mk[0].v}) और सबसे ज़्यादा मेहनत ${subjHi(mk[mk.length - 1].sub)} (${mk[mk.length - 1].v}) में चाहिए।` : `${nm}'s half-yearly average is ${avg}% (${cbse(avg)}). Strongest: ${mk[0].sub} (${mk[0].v}); needs most work: ${mk[mk.length - 1].sub} (${mk[mk.length - 1].v}).`, act: { label: 'See progress', act: 'pa-nav', v: 'prog' } };
    }
    return { text: hi ? 'मैं होमवर्क, बस की लोकेशन, फ़ीस, उपस्थिति, टाइमटेबल और रिज़ल्ट के बारे में बता सकती हूँ। जैसे पूछें: “कल होमवर्क क्या है?”' : 'I can help with homework, the bus, fees, attendance, the timetable and results. Try: “What is tomorrow’s homework?”' };
  }
  const AI_SUG = ['kal homework kya hai?', 'bus kahan hai?', 'fees kitni baaki hai?', 'आज हाज़िरी कैसी रही?', 'Tomorrow’s timetable', 'How were the half-yearly marks?'];
  function scrAI(s) {
    const L = aiLog[s.id] || [];
    return `<div class="pa-title"><b>Assistant</b><small>English · हिंदी · Hinglish</small></div>
      <div class="pa-thread pa-ai" id="pa-ai">${L.length ? '' : `<div class="pa-b">${V.esc(`Namaste! Ask me anything about ${s.first} — in English or Hindi.`)}</div>`}${L.map((m) => `<div class="pa-b ${m.me ? 'mine' : ''}">${V.esc(m.text)}${m.act ? `<button type="button" class="pa-chip" data-act="${m.act.act}" data-v="${m.act.v || ''}">${V.esc(m.act.label)}</button>` : ''}</div>`).join('')}</div>
      <div class="pa-sugs">${AI_SUG.map((q) => `<button type="button" data-act="pa-ask" data-q="${V.esc(q)}">${V.esc(q)}</button>`).join('')}</div>
      <form class="pa-compose" data-f="ai"><button type="button" class="pa-mic" data-act="pa-mic" aria-label="Speak">${V.icon('mic', 16)}</button><input class="pa-in" placeholder="Ask in English or Hindi…" aria-label="Ask"><button type="submit" class="pa-send" aria-label="Ask">${V.icon('send', 16)}</button></form>`;
  }
  async function askAI(host, s, q) {
    q = String(q || '').trim(); if (!q) return;
    const L = (aiLog[s.id] = aiLog[s.id] || []); L.push({ me: true, text: q });
    const th = host.querySelector('#pa-ai'); if (!th) return;
    th.insertAdjacentHTML('beforeend', `<div class="pa-b mine">${V.esc(q)}</div><div class="pa-b" id="pa-typing"><span class="dots"><i></i><i></i><i></i></span></div>`); th.scrollTop = th.scrollHeight;
    const a = aiAnswer(q, s); await V.ai.think(320, 620);
    const bub = host.querySelector('#pa-typing'); if (!bub) return; bub.removeAttribute('id'); bub.innerHTML = '';
    await V.ai.typewrite(bub, V.esc(a.text));
    if (a.act) bub.insertAdjacentHTML('beforeend', `<button type="button" class="pa-chip" data-act="${a.act.act}" data-v="${a.act.v || ''}">${V.esc(a.act.label)}</button>`);
    L.push({ text: a.text, act: a.act }); th.scrollTop = th.scrollHeight;
    const c = V.kv('paAsk', () => ({})); const k = /bus|बस|kahan/.test(q.toLowerCase()) ? 'bus' : /home ?work|होमवर्क/.test(q.toLowerCase()) ? 'homework' : /fee|फ़ीस|फीस|baaki/.test(q.toLowerCase()) ? 'fees' : 'other'; c[k] = (c[k] || 0) + 1; V.save();
  }

  /* ------------------------------------------------- notifications */
  const tClassKey = (s) => `${s.schoolId}|${s.grade}|${s.section}`;
  function notifsFor(s) {
    const out = []; const L = V.db.has('pushLog') ? V.db.all('pushLog') : [];
    L.forEach((p) => {
      if (p.to === 'teacher') return;
      if (p.studentId === s.id || (p.ids && p.ids.includes(s.id)) || (p.route && p.route === s.route && (!p.stop || p.stop === s.stop)) || (p.cls && p.cls === tClassKey(s) && !p.ids)) out.push({ icon: PUSH_ICON[p.type] || 'bell', title: p.title, text: p.text, at: p.at, tone: p.type === 'SOS' ? 'bad' : '' });
    });
    if (s.today !== 'A') { const t = s.inTime || '07:44'; out.push({ icon: 'clipboard-check', title: `${s.first} reached school`, text: `Tapped in at the gate at ${enTime(t)}${s.today === 'L' ? ' · late' : ''}`, at: V.at(+t.slice(0, 2), +t.slice(3)) }); }
    else out.push({ icon: 'alert', title: `${s.first} is absent today`, text: 'Tap to tell the class teacher the reason', at: V.at(9, 15), tone: 'warn' });
    const b = busOf(s); if (b && s.today !== 'A') { const m = toMin(b.stop.time) - 5 + (b.delay || 0); out.push({ icon: 'bus', title: `Route ${b.rt.no} bus is 5 minutes away`, text: `Arriving at ${b.stop.name}`, at: V.at(Math.floor(m / 60), m % 60) }); }
    homeworkOf(s).filter((h) => h.src !== 'teacher').slice(0, 2).forEach((h, i) => out.push({ icon: 'book-open', title: `${h.subject} homework`, text: `${h.title} · due ${dueLow(h.due)}`, at: V.at(15, 20 + i * 7, -1) }));
    if (s.fee.due > 0) out.push({ icon: 'rupee', title: `Fee due · ${V.fmt.inr(s.fee.due)}`, text: 'Pay in one tap with UPI', at: V.at(10, 0, -2) });
    pendingCirculars(s).slice(0, 1).forEach((c) => out.push({ icon: 'file', title: 'Please acknowledge the circular', text: c.title, at: V.parseISO(c.date).getTime() + 11 * 36e5 }));
    return V.sortBy(out.filter((x) => x.at <= Date.now()), (x) => -x.at).slice(0, 14);
  }
  function scrNotifs(s) {
    const L = notifsFor(s);
    return `<button type="button" class="pa-back" data-act="pa-nav" data-v="home">${V.icon('chevron-left', 16)} Home</button><div class="pa-title"><b>Notifications</b><small>${L.length} recent</small></div>
      <div class="pa-nl">${L.map((n) => `<div class="pa-n ${n.tone || ''}"><span>${V.icon(n.icon, 15)}</span><div class="t"><b>${V.esc(n.title)}</b><small>${V.esc(n.text)}</small></div><em>${V.fmt.rel(n.at)}</em></div>`).join('') || '<p class="pa-empty">Nothing yet</p>'}</div>`;
  }

  /* --------------------------------------------------------- phone chrome */
  const ROLES = [{ id: 'parent', label: 'Parent app' }, { id: 'teacher', label: 'Teacher app' }, { id: 'driver', label: 'Driver app' }];
  const clk = () => { const n = new Date(); return `${n.getHours() % 12 || 12}:${String(n.getMinutes()).padStart(2, '0')}`; };
  const SIG = '<svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx="1"/><rect x="4.5" y="5" width="3" height="6" rx="1"/><rect x="9" y="2.5" width="3" height="8.5" rx="1"/><rect x="13.5" y="0" width="3" height="11" rx="1"/></svg>';
  const BAT = '<svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="15" height="8" rx="2" fill="currentColor"/><rect x="22.6" y="4" width="1.6" height="4" rx=".8" fill="currentColor" opacity=".45"/></svg>';
  const sbar = () => `<div class="pa-sb"><b>${clk()}</b><span>${SIG}${V.icon('wifi', 14)}${BAT}</span></div>`;
  function parentPhone(s) {
    if (!s) return `${sbar()}<div class="pa-body"><p class="pa-empty">No students in this campus</p></div>`;
    const u = ui(); const scr = u.screen || 'home';
    const unread = notifsFor(s).filter((n) => n.at >= V.at(0, 0)).length;
    const body = { home: scrHome, bus: scrBus, tt: scrTT, prog: scrProg, msg: scrMsg, ai: scrAI, notifs: scrNotifs }[scr] || scrHome;
    const navOn = scr === 'bus' || scr === 'notifs' ? 'home' : scr;
    return `${sbar()}<div class="pa-ah"><div class="pa-brand"><i>V</i><div><b>Vidyora</b><small>${V.esc(V.schoolName(s.schoolId, true))} · Family</small></div></div><button type="button" class="pa-bell" data-act="pa-nav" data-v="notifs" aria-label="Notifications">${V.icon('bell', 18)}${unread ? `<em>${unread > 9 ? '9+' : unread}</em>` : ''}</button></div>
      <div class="pa-body" data-scr="${scr}">${body(s)}</div>
      <nav class="pa-nav">${P_NAV.map(([id, l, ic]) => `<button type="button" class="${navOn === id ? 'on' : ''}" data-act="pa-nav" data-v="${id}">${V.icon(ic, 19)}<span>${l}</span></button>`).join('')}</nav>`;
  }

  /* ---------------------------------------------------------- teacher app */
  function teacherClass() {
    const u = ui(); const sids = scopeIds(); let k = u.tclass;
    if (k && !sids.includes(k.split('|')[0])) k = null;
    if (!k) { const s = currentStudent(); k = s ? tClassKey(s) : null; u.tclass = k; }
    if (!k) return null;
    const [sid, grade, section] = k.split('|');
    const kids = V.sortBy(V.db.all('students').filter((x) => x.status === 'Active' && x.schoolId === sid && x.grade === grade && x.section === section), (x) => x.roll);
    const ct = (() => { try { return V.classTeacher ? V.classTeacher(sid, grade, section) : null; } catch (e) { return null; } })();
    return { key: k, sid, grade, section, kids, cls: V.fmt.cls(grade, section), teacher: ct && ct.name ? ct.name : 'Class teacher' };
  }
  const attDraft = {};
  const draftOf = (c) => (attDraft[c.key] = attDraft[c.key] || Object.fromEntries(c.kids.map((x) => [x.id, x.today === 'A' || x.today === 'L' ? x.today : 'P'])));
  function attCounts(c) { const d = draftOf(c); const n = { P: 0, A: 0, L: 0 }; c.kids.forEach((x) => { n[d[x.id]] = (n[d[x.id]] || 0) + 1; }); return n; }
  function scrTeacherAtt(c) {
    const d = draftOf(c); const n = attCounts(c); const done = (V.kv('paAttDone', {}) || {})[c.key + '|' + V.iso(V.today)];
    return `<div class="pa-title"><b>Attendance</b><small>${V.esc(c.cls)} · ${V.fmt.date(V.today, 'day')}</small></div>
      <div class="pa-att-sum" id="pa-att-sum"><span class="good"><b>${n.P}</b> present</span><span class="bad"><b>${n.A}</b> absent</span><span class="warn"><b>${n.L}</b> late</span></div>
      ${done ? `<p class="pa-sub">${V.icon('check-circle', 13)} Submitted ${V.fmt.rel(done)} · parents of absentees alerted</p>` : '<p class="pa-sub">Tap A or L for exceptions — everyone else is present</p>'}
      <div class="pa-roll">${c.kids.map((x) => `<div class="pa-rl"><em>${x.roll}</em><span class="ellip">${V.esc(x.name)}</span><div class="pa-pal">${['P', 'A', 'L'].map((k) => `<button type="button" class="${d[x.id] === k ? 'on ' + k : ''}" data-act="pa-mark" data-id="${x.id}" data-v="${k}" aria-label="${k === 'P' ? 'Present' : k === 'A' ? 'Absent' : 'Late'}">${k}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="pa-stick"><button type="button" class="pa-btn pa-wide" data-act="pa-att-submit" id="pa-att-go">${done ? 'Update attendance' : `Submit · ${n.A} absent`}</button></div>`;
  }
  const hwDraft = { subject: null, text: '', due: 1, key: null };
  const dueISO = (n) => { let d = V.addDays(V.today, n); if (d.getDay() === 0) d = V.addDays(d, 1); return V.iso(d); };
  function scrTeacherHw(c) {
    const subs = V.subjectsFor(c.grade); if (hwDraft.key !== c.key) Object.assign(hwDraft, { key: c.key, subject: subs[0], text: '' }); if (!subs.includes(hwDraft.subject)) hwDraft.subject = subs[0];
    const posted = (V.kv('paHomework', []) || []).filter((h) => h.schoolId === c.sid && h.grade === c.grade && h.section === c.section).slice(0, 3);
    return `<div class="pa-title"><b>Post homework</b><small>${V.esc(c.cls)} · ${famCount(c.kids)} families</small></div>
      <div class="pa-l">Subject</div><div class="pa-chips">${subs.map((x) => `<button type="button" class="${x === hwDraft.subject ? 'on' : ''}" data-act="pa-hw-sub" data-v="${V.esc(x)}">${V.esc(x)}</button>`).join('')}</div>
      <div class="pa-l row between"><span>Homework</span><button type="button" class="pa-link" data-act="pa-hw-ai">${V.icon('sparkles', 13)} AI suggest</button></div>
      <textarea class="pa-in pa-ta" id="pa-hw-text" rows="4" placeholder="What should the class do?">${V.esc(hwDraft.text)}</textarea>
      <div class="pa-l">Due</div><div class="pa-chips">${[[1, 'Next class day'], [2, 'In 2 days'], [7, 'Next week']].map(([n, l]) => `<button type="button" class="${hwDraft.due === n ? 'on' : ''}" data-act="pa-hw-due" data-v="${n}">${l}</button>`).join('')}</div>
      <button type="button" class="pa-btn pa-wide" data-act="pa-hw-post">${V.icon('send', 15)} Post to ${famCount(c.kids)} families</button>
      ${posted.length ? `<div class="pa-sec"><b>Posted from this app</b></div>${posted.map((h) => `<div class="pa-hw"><span class="pa-sj">${V.esc(h.subject.slice(0, 3))}</span><div class="t"><b>${V.esc(h.title)}</b><small>Due ${V.fmt.date(h.due, 'short')} · ${V.fmt.rel(h.at)}</small></div></div>`).join('')}` : ''}`;
  }
  const famCount = (kids) => new Set(kids.map((x) => x.phone)).size;
  function teacherPhone() {
    const c = teacherClass(); const ts = ui().tscreen || 'att';
    if (!c) return `${sbar()}<div class="pa-body"><p class="pa-empty">No classes in scope</p></div>`;
    return `${sbar()}<div class="pa-ah"><div class="pa-brand t"><i>V</i><div><b>Vidyora Teacher</b><small>${V.esc(c.teacher)} · ${V.esc(c.cls)}</small></div></div></div>
      <div class="pa-body" data-scr="t-${ts}">${ts === 'hw' ? scrTeacherHw(c) : scrTeacherAtt(c)}</div>
      <nav class="pa-nav two">${[['att', 'Attendance', 'clipboard-check'], ['hw', 'Homework', 'book-open']].map(([id, l, ic]) => `<button type="button" class="${ts === id ? 'on' : ''}" data-act="pa-tnav" data-v="${id}">${V.icon(ic, 19)}<span>${l}</span></button>`).join('')}</nav>`;
  }
  const HW_AI = {
    Mathematics: ['Solve questions 1–10 of Exercise {ch}.2 in the notebook; show each step.', 'Make a table of 10 examples from home for the chapter on ratios.'],
    English: ['Read pages 42–45 of the reader and write the main idea of each paragraph in one line.', 'Write a 120-word diary entry about your weekend using five new words from this week.'],
    Hindi: ['पाठ {ch} पढ़कर पाँच कठिन शब्दों के अर्थ लिखिए और उनसे वाक्य बनाइए।', '“मेरा प्रिय त्योहार” पर 100 शब्दों का अनुच्छेद लिखिए।'],
    Science: ['Draw and label the diagram from today’s class; write two lines on what each part does.', 'List five materials at home that conduct electricity and five that don’t.'],
    'Social Science': ['On the outline map, mark the states we covered today with their capitals.', 'Answer the three “Think about it” questions at the end of chapter {ch}.'],
    default: ['Revise today’s class notes and write three questions you still have.', 'Complete the worksheet shared in class; bring it on the next class day.'],
  };

  const HW_PRE = ['Colour the fruit picture and say each fruit’s name aloud with a parent.', 'Practise the letters A to E — one line each in the practice book.', 'Count ten things at home and draw them in the notebook.', 'Bring one fallen leaf for tomorrow’s nature table.', 'Sing the new rhyme with a family member and record the actions.'];

  /* ----------------------------------------------------------- driver app */
  const trips = () => V.kv('paTrip', () => ({}));
  const CHECKS = ['Tyres, brakes and lights', 'First-aid kit and fire extinguisher', 'GPS, CCTV and panic button online', 'Attendant on board with the rider list'];
  const ckState = {};
  function driverRoute() {
    const u = ui(); const sids = scopeIds(); let rt = u.droute ? V.db.get('routes', u.droute) : null;
    if (!rt || !sids.includes(rt.schoolId)) { const s = currentStudent(); rt = (s && s.route && V.db.get('routes', s.route)) || V.db.all('routes').find((r) => sids.includes(r.schoolId)) || null; u.droute = rt ? rt.id : null; }
    return rt;
  }
  const ridersOf = (rt) => V.db.all('students').filter((x) => x.route === rt.id && x.status === 'Active' && x.today !== 'A');
  function driverPhone() {
    const rt = driverRoute(); if (!rt) return `${sbar()}<div class="pa-body"><p class="pa-empty">No bus routes in scope</p></div>`;
    const T = trips()[rt.id]; const drv = rt.driverId ? V.db.get('staff', rt.driverId) : null; const R = ridersOf(rt);
    const at = (i) => R.filter((x) => x.stop === rt.stops[i].name).length;
    const live = T && !T.done && !T.sos;
    let body;
    if (T && T.sos) {
      const sc = V.schoolOf(rt.schoolId);
      body = `<div class="pa-sos-on"><span class="pa-sos-ring">${V.icon('siren', 30)}</span><b>SOS sent</b><small>${V.fmt.time(T.sosAt)} · live location and the CCTV feed are shared with the school control room</small></div>
        <div class="pa-sec"><b>Alerted</b></div>
        <div class="pa-nl">${[['shield', 'Transport control room', 'Calling you back now'], ['user', sc ? sc.principal : 'Principal', 'Principal · notified'], ['users', `${T.onboard || 0} families on board`, 'Told the school is in touch with the bus'], ['phone', 'Police 112', 'Escalates if not cleared in 2 minutes']].map(([ic, a, b]) => `<div class="pa-n"><span>${V.icon(ic, 15)}</span><div class="t"><b>${V.esc(a)}</b><small>${V.esc(b)}</small></div></div>`).join('')}</div>
        <button type="button" class="pa-btn2 pa-wide" data-act="pa-sos-cancel">${V.icon('check', 15)} I'm safe — cancel SOS</button>`;
    } else if (live) {
      const mins = Math.max(1, Math.round((Date.now() - T.start) / 6e4)); const ob = sum(rt.stops.slice(0, T.idx), (x, i) => R.filter((k) => k.stop === x.name).length);
      body = `<div class="pa-trip-top"><div><small>Trip</small><b>${mins} min</b></div><div><small>On board</small><b>${ob}</b></div><div><small>Speed</small><b>${T.idx >= rt.stops.length ? 0 : 22 + ((T.idx * 7) % 15)} km/h</b></div></div>
        <div class="pa-stops drv">${rt.stops.map((x, i) => `<div class="pa-stop ${i < T.idx ? 'done' : ''} ${i === T.idx ? 'cur' : ''}"><i></i><span>${V.esc(x.name)}</span><em>${i < T.idx ? `${at(i)} picked` : `${at(i)} to pick`}</em></div>`).join('')}<div class="pa-stop school ${T.idx >= rt.stops.length ? 'cur' : ''}"><i></i><span>Campus</span><em>${enTime(rt.arrive)}</em></div></div>
        <div class="pa-row2"><button type="button" class="pa-btn2" data-act="pa-trip-next">${T.idx >= rt.stops.length ? 'Reached campus' : 'Arrived at stop'}</button><button type="button" class="pa-btn2" data-act="pa-trip-end">End trip</button></div>
        <button type="button" class="pa-sos" data-act="pa-sos" aria-label="Send SOS">${V.icon('siren', 18)} SOS</button>`;
    } else {
      const ck = (ckState[rt.id] = ckState[rt.id] || CHECKS.map(() => false)); const all = ck.every(Boolean);
      body = `<div class="pa-hello"><div><small>${greet()},</small><b>${V.esc(drv ? first(drv.name) : 'Driver')}</b></div></div>
        <div class="pa-route"><b>Route ${rt.no}</b><span>${rt.stops.length} stops · ${R.length} children today · first pickup ${enTime(rt.stops[0].time)}</span><span>${V.esc(rt.stops[0].name)} → ${V.esc(V.schoolName(rt.schoolId, true))} campus</span></div>
        <div class="pa-sec"><b>Pre-trip checks</b><small>${ck.filter(Boolean).length}/${CHECKS.length}</small></div>
        <div class="pa-checks">${CHECKS.map((c, i) => `<button type="button" class="pa-ck ${ck[i] ? 'on' : ''}" data-act="pa-ck" data-v="${i}"><i>${V.icon('check', 12)}</i><span>${c}</span></button>`).join('')}</div>
        <button type="button" class="pa-btn pa-wide ${all ? '' : 'dim'}" data-act="pa-trip-start">${V.icon('play', 15)} Start trip</button>
        ${T && T.done ? `<p class="pa-sub">Last trip ended ${V.fmt.rel(T.end)} · ${T.onboard || 0} children reached campus</p>` : ''}`;
    }
    return `${sbar()}<div class="pa-ah drv"><div class="pa-brand d"><i>V</i><div><b>Vidyora Driver</b><small>Route ${rt.no} · ${V.esc(rt.reg)}</small></div></div>${live ? '<span class="pa-livepill"><i class="live-dot"></i>Live</span>' : ''}</div><div class="pa-body" data-scr="d">${body}</div>`;
  }
  function tripStep(stage, rt) {
    const all = trips(); const T = all[rt.id]; if (!T || T.done || T.sos) return;
    const R = ridersOf(rt); const sc = V.schoolOf(rt.schoolId);
    if (T.idx < rt.stops.length) {
      const st = rt.stops[T.idx]; const nx = rt.stops[T.idx + 1]; const n = R.filter((x) => x.stop === st.name).length;
      push({ schoolId: rt.schoolId, type: 'Bus', title: `Route ${rt.no} at ${st.name}`, text: `${n} children boarding${nx ? ` · next stop ${nx.name} in about 6 min` : ' · heading to campus'}`, n: Math.max(1, n), route: rt.id, stop: st.name, by: 'Driver app', role: 'driver', openRate: 0.9 });
      T.idx++; T.onboard = sum(rt.stops.slice(0, T.idx), (x) => R.filter((k) => k.stop === x.name).length);
    } else {
      T.done = true; T.end = Date.now();
      push({ schoolId: rt.schoolId, type: 'Trip', title: `Route ${rt.no} reached campus`, text: `${T.onboard} children checked in at the gate`, n: Math.max(1, T.onboard), route: rt.id, by: 'Driver app', role: 'driver', openRate: 0.72 });
      V.log(`Route ${rt.no} (${sc ? sc.short : ''}) trip completed from the Driver app · ${T.onboard} children reached campus`, { module: MOD, schoolId: rt.schoolId });
      V.notify({ title: `Route ${rt.no} reached campus`, text: `${T.onboard} children checked in · trip ${Math.max(1, Math.round((T.end - T.start) / 6e4))} min`, tone: 'good', icon: 'bus', schoolId: rt.schoolId, href: 'parentapp' });
      V.toast(`Route **${rt.no}** reached campus · ${T.onboard} children checked in`, { tone: 'good' });
    }
    V.save(); drawPhone(stage); drawSide(stage);
  }
  function tick(stage) {
    const rt = driverRoute(); const T = rt && trips()[rt.id]; const want = ui().role === 'driver' && T && !T.done && !T.sos;
    if (!want) { if (stage._tick) { clearInterval(stage._tick); stage._tick = null; } return; }
    if (stage._tick) return;
    stage._tick = setInterval(() => {
      const r2 = driverRoute(); const T2 = r2 && trips()[r2.id];
      if (!stage.isConnected || ui().role !== 'driver' || !T2 || T2.done || T2.sos) { clearInterval(stage._tick); stage._tick = null; return; }
      tripStep(stage, r2);
    }, 3200);
  }

  /* ----------------------------------------------------------- the stage */
  function banner(stage, icon, title, text) {
    const ph = stage.querySelector('.phone'); if (!ph) return;
    ph.querySelectorAll('.pa-banner').forEach((x) => x.remove());
    const b = document.createElement('div'); b.className = 'pa-banner';
    b.innerHTML = `<span>${V.icon(icon, 15)}</span><div><b>${V.esc(title)}</b><small>${V.esc(text)}</small></div><em>now</em>`;
    ph.appendChild(b); requestAnimationFrame(() => b.classList.add('in'));
    setTimeout(() => { b.classList.remove('in'); setTimeout(() => b.remove(), 320); }, 3400);
  }
  const agoDays = (h) => { const d = Math.max(1, Math.round(h / 24)); return d === 1 ? 'yesterday' : `${d} days ago`; };
  const famOf = (s) => (s ? familiesOf(s.schoolId).find((f) => f.phone === s.phone) : null);
  const mask = (p) => String(p || '').replace(/^(\+?91[\s-]?)?(\d{2})\d{3}\s?(\d{0,1})\d*(\d{4})$/, (m, c, a, b, d) => `${a}xxx x${d}`) || '';
  function drawPhone(stage) {
    const u = ui(); const scr = stage.querySelector('.phone-scr'); if (!scr) return;
    const prev = scr.querySelector('.pa-body'); const prevKey = prev ? prev.dataset.scr : null; const prevTop = prev ? prev.scrollTop : 0;
    scr.innerHTML = u.role === 'teacher' ? teacherPhone() : u.role === 'driver' ? driverPhone() : parentPhone(currentStudent());
    const nb = scr.querySelector('.pa-body'); if (nb && nb.dataset.scr === prevKey) nb.scrollTop = prevTop;
    const th = scr.querySelector('#pa-thread, #pa-ai'); if (th) th.scrollTop = th.scrollHeight;
    stage.querySelectorAll('.pa-roles [data-act="pa-role"]').forEach((b) => b.classList.toggle('on', b.dataset.v === u.role));
    const cap = stage.querySelector('#pa-cap');
    if (cap) {
      if (u.role === 'teacher') { const c = teacherClass(); cap.textContent = c ? `${c.teacher} · ${c.cls} · ${c.kids.length} students` : ''; }
      else if (u.role === 'driver') { const rt = driverRoute(); const d = rt && rt.driverId ? V.db.get('staff', rt.driverId) : null; cap.textContent = rt ? `${d ? d.name : 'Driver'} · Route ${rt.no} · ${V.schoolName(rt.schoolId, true)}` : ''; }
      else { const s = currentStudent(); const f = famOf(s); cap.textContent = s ? (f && f.installed ? `What ${s.first}’s family sees on their ${f.os} phone` : `Preview — ${s.first}’s family isn’t on the app yet`) : ''; }
    }
    tick(stage);
  }
  function drawSide(stage) {
    const side = stage.querySelector('#pa-side'); if (!side) return;
    const u = ui(); const sids = scopeIds(); let pick = '';
    if (u.role === 'teacher') {
      const c = teacherClass(); const n = c ? attCounts(c) : null; const keys = [];
      sids.forEach((sid) => { const sc = V.schoolOf(sid); V.GRADES.forEach((g) => { [...new Set(V.db.all('students').filter((x) => x.schoolId === sid && x.grade === g && x.status === 'Active').map((x) => x.section))].sort().forEach((sec) => keys.push({ v: `${sid}|${g}|${sec}`, l: `${sids.length > 1 ? sc.short + ' · ' : ''}${V.fmt.cls(g, sec)}` })); }); });
      pick = `<label class="pa-fl">Class</label><select class="sel" id="pa-tcls">${keys.map((k) => `<option value="${V.esc(k.v)}" ${c && k.v === c.key ? 'selected' : ''}>${V.esc(k.l)}</option>`).join('')}</select>
        ${c ? `<div class="pa-facts"><div><small>Class teacher</small><b>${V.esc(c.teacher)}</b></div><div><small>Students</small><b>${c.kids.length}</b></div><div><small>Absent today</small><b>${n.A}</b></div><div><small>Families</small><b>${famCount(c.kids)}</b></div></div>` : ''}
        <p class="pa-note">Teachers mark attendance and post homework from their phone; parents get the push in seconds.</p>`;
    } else if (u.role === 'driver') {
      const rt = driverRoute(); const rts = V.db.all('routes').filter((r) => sids.includes(r.schoolId));
      const d = rt && rt.driverId ? V.db.get('staff', rt.driverId) : null; const a = rt && rt.attendantId ? V.db.get('staff', rt.attendantId) : null; const T = rt && trips()[rt.id];
      pick = `<label class="pa-fl">Route</label><select class="sel" id="pa-drt">${rts.map((r) => `<option value="${r.id}" ${rt && r.id === rt.id ? 'selected' : ''}>${V.esc(`${sids.length > 1 ? V.schoolName(r.schoolId, true) + ' · ' : ''}Route ${r.no} · ${r.stops[0].name} – ${r.stops[r.stops.length - 1].name}`)}</option>`).join('')}</select>
        ${rt ? `<div class="pa-facts"><div><small>Driver</small><b>${V.esc(d ? d.name : '—')}</b></div><div><small>Attendant</small><b>${V.esc(a ? a.name : '—')}</b></div><div><small>Children today</small><b>${ridersOf(rt).length}</b></div><div><small>Status</small><b>${T && T.sos ? '<span class="pa-red">SOS active</span>' : T && !T.done ? 'On trip' : V.esc(rt.status)}</b></div></div>` : ''}
        <p class="pa-note">Starting a trip turns on live tracking; each stop pushes an arrival alert to that stop’s parents.</p>`;
    } else {
      const s = currentStudent(); const f = famOf(s); const st = s && f ? famStatus(f, s.schoolId) : 'Not installed'; const sib = s ? siblings(s) : [];
      pick = `<div class="pa-find">${V.icon('search', 15)}<input class="inp" id="pa-q" placeholder="Find a student or parent…" autocomplete="off" aria-label="Find a family"><button type="button" class="btn btn-ghost btn-xs" data-act="pa-rand" data-tip="Another family">${V.icon('refresh', 14)}</button></div><div class="pa-res" id="pa-res"></div>
        ${s ? `<div class="pa-famc">${V.ui.who(`${s.father}`, `& ${s.mother} · ${mask(s.phone)}`)}
          <div class="pa-facts"><div><small>App</small><b>${V.ui.badge(st, st === 'Installed' ? 'good' : st === 'Invited' ? 'info' : 'neutral')}</b></div><div><small>Phone · language</small><b>${f && f.installed ? `${f.os} · ${V.esc(f.lang)}` : '—'}</b></div><div><small>Last opened</small><b>${f && f.last != null ? (f.last < 1 ? 'Just now' : f.last < 24 ? f.last + ' h ago' : agoDays(f.last)) : 'Never'}</b></div><div><small>Fee due</small><b>${s.fee.due > 0 ? V.fmt.inr(s.fee.due) : 'Nil'}</b></div></div>
          ${sib.length > 1 ? `<div class="pa-sibs">${sib.map((k) => `<button type="button" class="chip ${k.id === s.id ? 'on' : ''}" data-act="pa-pick" data-id="${k.id}">${V.esc(k.first)} · ${V.esc(V.fmt.cls(k.grade, k.section))}</button>`).join('')}</div>` : ''}
          <div class="row gap-s mt-s">${st === 'Installed' ? V.ui.btn('Resend login link', { kind: 'soft', size: 'sm', icon: 'send', act: 'pa-relink' }) : V.ui.btn(st === 'Invited' ? 'Remind to install' : 'Send install link', { kind: 'soft', size: 'sm', icon: 'send', act: 'pa-invite1' })}${V.ui.btn('Open profile', { kind: 'ghost', size: 'sm', icon: 'user', act: 'pa-prof' })}</div></div>` : ''}`;
    }
    const feed = V.sortBy(V.db.scope('pushLog'), (p) => -p.at).slice(0, 7);
    side.innerHTML = `${V.ui.panel({ title: u.role === 'teacher' ? 'Teacher' : u.role === 'driver' ? 'Bus' : 'Family', sub: u.role === 'parent' ? 'Pick any family to see their app' : u.role === 'teacher' ? 'Pick a class' : 'Pick a route', body: pick })}
      ${V.ui.panel({ title: '<span class="live-dot"></span>&nbsp; Push feed', sub: 'Every notification the apps send, as it happens', right: V.ui.btn('All pushes', { kind: 'ghost', size: 'xs', act: 'pa-allpush', icon: 'arrow-right' }), body: `<div class="pa-feed">${feed.map((p) => `<div class="pa-fi"><span class="ico ${p.type === 'SOS' ? 'bad' : p.type === 'Fees' ? 'good' : 'info'}">${V.icon(PUSH_ICON[p.type] || 'bell', 14)}</span><div class="t"><b class="ellip">${V.esc(p.title)}</b><small class="ellip">${V.isGroup() && p.schoolId ? V.esc(short(p.schoolId)) + ' · ' : ''}${V.esc(p.text)}</small></div><em>${V.fmt.num(p.n)}<small>${V.fmt.rel(p.at)}</small></em></div>`).join('') || V.ui.empty('No pushes yet', 'bell')}</div>` })}`;
  }

  /* ------------------------------------------------------ phone actions */
  function submitAtt(stage) {
    const c = teacherClass(); if (!c) return; const d = draftOf(c); const abs = []; let ch = 0; const r = V.seeded(Date.now() % 1e6);
    c.kids.forEach((x) => {
      const v = d[x.id] || 'P'; if (v === 'A') abs.push(x);
      if (x.today !== v) ch++;
      x.today = v;
      if (v === 'A') x.inTime = null;
      else if (v === 'L' && (!x.inTime || x.inTime < '08:05')) x.inTime = `08:${String(r.int(8, 26)).padStart(2, '0')}`;
      else if (v === 'P' && (!x.inTime || x.inTime >= '08:05')) x.inTime = `07:${String(r.int(38, 55)).padStart(2, '0')}`;
    });
    const done = V.kv('paAttDone', {}); done[c.key + '|' + V.iso(V.today)] = Date.now(); V.save(); V.emit('db', { name: 'students' });
    const n = attCounts(c);
    if (abs.length) {
      push({ schoolId: c.sid, type: 'Attendance', title: `Absent today · ${c.cls}`, text: `Parents of ${abs.length} absent ${abs.length > 1 ? 'children were' : 'child was'} asked for a reason`, n: famCount(abs), ids: abs.map((x) => x.id), by: c.teacher, role: 'teacher', openRate: 0.9 });
      if (typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: `Parents of ${abs.length} absentees · ${c.cls}` }, channels: ['WhatsApp', 'App push'], text: `Dear Parent, your ward is marked absent today in ${c.cls}. Please add the reason on the Vidyora app or reply to this message.`, count: famCount(abs), schoolId: c.sid, title: `Absence alert · ${c.cls}`, kind: 'Alert', quiet: true });
    }
    V.log(`Attendance for ${c.cls} (${V.schoolName(c.sid, true)}) submitted from the Teacher app — ${n.P} present, ${n.A} absent, ${n.L} late${ch ? ` · ${ch} change${ch > 1 ? 's' : ''}` : ''}`, { module: MOD, schoolId: c.sid });
    V.toast(`Attendance for **${(c.cls)}** saved${abs.length ? ` · ${abs.length} absence alert${abs.length > 1 ? 's' : ''} sent` : ''}`, { tone: 'good' });
    drawPhone(stage); drawSide(stage);
    banner(stage, 'clipboard-check', 'Attendance submitted', `${n.P} present · ${n.A} absent · ${n.L} late`);
  }
  const readHw = (stage) => { const ta = stage.querySelector('#pa-hw-text'); if (ta) hwDraft.text = ta.value; };
  async function hwSuggest(stage) {
    const c = teacherClass(); const ta = stage.querySelector('#pa-hw-text'); if (!c || !ta) return;
    const bank = V.gradeIndex(c.grade) < 3 ? HW_PRE : HW_AI[hwDraft.subject] || HW_AI.default; const r = V.seeded(Date.now() % 1e6);
    const txt = r.pick(bank).replace('{ch}', String(r.int(4, 9)));
    ta.value = ''; ta.classList.add('ai-filled'); ta.placeholder = 'Writing…'; await V.ai.think(300, 600);
    for (let i = 0; i <= txt.length; i += 3) { if (!ta.isConnected) return; ta.value = txt.slice(0, i); await V.sleep(12); }
    ta.value = txt; hwDraft.text = txt;
    V.log(`AI suggested ${hwDraft.subject} homework for ${c.cls} in the Teacher app`, { module: MOD, schoolId: c.sid });
  }
  function postHw(stage) {
    readHw(stage); const c = teacherClass(); if (!c) return;
    const text = hwDraft.text.trim(); if (!text) { V.toast('Write the homework first — or tap AI suggest', { tone: 'warn' }); return; }
    const due = dueISO(hwDraft.due); const fam = famCount(c.kids);
    const L = V.kv('paHomework', []); L.unshift({ id: V.uid('thw'), schoolId: c.sid, grade: c.grade, section: c.section, subject: hwDraft.subject, title: text, due, at: Date.now(), by: c.teacher }); if (L.length > 30) L.length = 30; V.save();
    push({ schoolId: c.sid, type: 'Homework', title: `${hwDraft.subject} homework · ${c.cls}`, text: `${text.slice(0, 80)}${text.length > 80 ? '…' : ''} · due ${V.fmt.date(due, 'short')}`, n: fam, cls: c.key, by: c.teacher, role: 'teacher', openRate: 0.76 });
    V.log(`${c.teacher} posted ${hwDraft.subject} homework to ${c.cls} from the Teacher app · due ${V.fmt.date(due, 'short')}`, { module: MOD, schoolId: c.sid });
    V.toast(`Homework posted · **${fam} families** notified`, { tone: 'good' });
    hwDraft.text = ''; drawPhone(stage); drawSide(stage);
    banner(stage, 'book-open', `${hwDraft.subject} homework posted`, `${c.cls} · due ${V.fmt.date(due, 'short')}`);
  }
  function startTrip(stage) {
    const rt = driverRoute(); if (!rt) return; const ck = ckState[rt.id] || [];
    if (!ck.every(Boolean)) { V.toast(`Tick all ${CHECKS.length} pre-trip checks first — ${CHECKS.length - ck.filter(Boolean).length} left`, { tone: 'warn' }); const el = stage.querySelector('.pa-checks'); if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } return; }
    const R = ridersOf(rt); const all = trips(); all[rt.id] = { start: Date.now(), idx: 0, done: false, onboard: 0 }; ckState[rt.id] = CHECKS.map(() => false); V.save();
    push({ schoolId: rt.schoolId, type: 'Trip', title: `Route ${rt.no} has started`, text: `Live tracking is on · first stop ${rt.stops[0].name}`, n: famCount(R), route: rt.id, by: 'Driver app', role: 'driver', openRate: 0.62 });
    V.log(`Route ${rt.no} (${V.schoolName(rt.schoolId, true)}) trip started from the Driver app · pre-trip checks confirmed`, { module: MOD, schoolId: rt.schoolId });
    V.toast(`Route **${rt.no}** is live · ${famCount(R)} families can track the bus`, { tone: 'good' });
    drawPhone(stage); drawSide(stage);
  }
  async function endTrip(stage) {
    const rt = driverRoute(); const T = rt && trips()[rt.id]; if (!T || T.done) return;
    const left = rt.stops.length - T.idx;
    if (left > 0 && !(await V.ui.confirm({ title: 'End the trip early?', text: `${left} stop${left > 1 ? 's' : ''} not reached yet — parents there will get a “bus not coming” alert.`, yes: 'End trip', tone: 'danger' }))) return;
    T.done = true; T.end = Date.now(); V.save();
    if (left > 0) push({ schoolId: rt.schoolId, type: 'Bus', title: `Route ${rt.no} won’t reach ${left} stop${left > 1 ? 's' : ''}`, text: 'Please drop your child to school today — the school has been informed', n: Math.max(1, famCount(ridersOf(rt).filter((x) => rt.stops.slice(T.idx).some((s) => s.name === x.stop)))), route: rt.id, by: 'Driver app', role: 'driver', openRate: 0.95 });
    V.log(`Route ${rt.no} trip ended from the Driver app${left ? ` with ${left} stops not reached` : ''}`, { module: MOD, schoolId: rt.schoolId });
    if (left) V.notify({ title: `Route ${rt.no} ended early`, text: `${left} stops not reached · parents alerted`, tone: 'warn', icon: 'bus', schoolId: rt.schoolId, href: 'parentapp' });
    V.toast(`Trip ended${left ? ` · ${left} stops alerted` : ''}`, { tone: left ? 'warn' : 'good' });
    drawPhone(stage); drawSide(stage);
  }
  async function sendSOS(stage) {
    const rt = driverRoute(); const T = rt && trips()[rt.id]; if (!T) return;
    const ok = await V.ui.confirm({ title: `Send SOS from Route ${rt.no}?`, text: 'The school control room, transport in-charge and principal are alerted at once with live location and the CCTV feed.', yes: 'Send SOS', tone: 'danger' });
    if (!ok) return;
    const drv = rt.driverId ? V.db.get('staff', rt.driverId) : null; const near = rt.stops[Math.max(0, T.idx - 1)].name;
    T.sos = true; T.sosAt = Date.now(); V.save();
    push({ schoolId: rt.schoolId, type: 'SOS', title: `Route ${rt.no} · the school is in touch with the bus`, text: 'We will update you in a few minutes. Your child is with the attendant.', n: Math.max(1, famCount(ridersOf(rt))), route: rt.id, by: 'Driver app', role: 'driver', openRate: 0.97 });
    V.notify({ title: `SOS · Route ${rt.no}`, text: `${drv ? drv.name : 'Driver'} pressed SOS near ${near}. ${T.onboard || 0} children on board · live location shared.`, tone: 'bad', icon: 'siren', schoolId: rt.schoolId, href: 'parentapp' });
    V.log(`SOS raised from the Driver app on Route ${rt.no} near ${near} · ${T.onboard || 0} children on board`, { module: MOD, schoolId: rt.schoolId });
    V.toast(`**SOS sent** · control room alerted for Route ${rt.no}`, { tone: 'bad' });
    drawPhone(stage); drawSide(stage); V.emit('db', { name: 'pushLog' });
  }
  function cancelSOS(stage) {
    const rt = driverRoute(); const T = rt && trips()[rt.id]; if (!T || !T.sos) return;
    T.sos = false; T.sosCleared = Date.now(); V.save();
    push({ schoolId: rt.schoolId, type: 'Bus', title: `Route ${rt.no} · all clear`, text: 'The bus is moving again. Thank you for your patience.', n: Math.max(1, famCount(ridersOf(rt))), route: rt.id, by: 'Driver app', role: 'driver', openRate: 0.9 });
    V.notify({ title: `SOS cleared · Route ${rt.no}`, text: 'Driver confirmed safe · trip resumed', tone: 'good', icon: 'check-circle', schoolId: rt.schoolId, href: 'parentapp' });
    V.log(`SOS on Route ${rt.no} cleared by the driver after ${Math.max(1, Math.round((T.sosCleared - T.sosAt) / 1000))} s`, { module: MOD, schoolId: rt.schoolId });
    V.toast('SOS cleared · trip resumed', { tone: 'good' });
    drawPhone(stage); drawSide(stage); V.emit('db', { name: 'pushLog' });
  }
  async function sendChat(stage, s, txt) {
    const all = chats(); const L = (all[s.id] = all[s.id] || []); L.push({ from: 'p', text: txt, at: Date.now() });
    const ct = classTeacher(s); const th = stage.querySelector('#pa-thread');
    if (th) { th.insertAdjacentHTML('beforeend', `<div class="pa-b mine">${V.esc(txt)}<time>just now</time></div><div class="pa-b" id="pa-ttyping"><span class="dots"><i></i><i></i><i></i></span></div>`); th.scrollTop = th.scrollHeight; }
    push({ schoolId: s.schoolId, studentId: s.id, type: 'Message', title: `Message from ${first(s.mother)} (${s.first}’s parent)`, text: txt.slice(0, 90), n: 1, by: 'Family app', role: 'parent', to: 'teacher', openRate: 1 });
    V.log(`${s.mother} messaged ${ct ? ct.name : 'the class teacher'} (${V.fmt.cls(s.grade, s.section)}) from the Family app`, { module: MOD, schoolId: s.schoolId });
    await V.ai.think(900, 1500);
    const rep = teacherReply(s, txt); L.push({ from: 't', text: rep, at: Date.now() }); if (L.length > 12) L.splice(0, L.length - 12); V.save();
    push({ schoolId: s.schoolId, studentId: s.id, type: 'Message', title: `${ct ? ct.name : 'Class teacher'} replied`, text: rep.slice(0, 90), n: 1, by: ct ? ct.name : 'Class teacher', role: 'teacher', openRate: 1 });
    const bub = stage.querySelector('#pa-ttyping'); if (!bub) return;
    bub.removeAttribute('id'); bub.innerHTML = ''; await V.ai.typewrite(bub, V.esc(rep)); bub.insertAdjacentHTML('beforeend', '<time>just now</time>');
    const t2 = stage.querySelector('#pa-thread'); if (t2) t2.scrollTop = t2.scrollHeight;
  }
  function reportCard(s) {
    const sc = V.schoolOf(s.schoolId); const mk = marksOf(s); const avg = Math.round(sum(mk, (m) => m.v) / (mk.length || 1));
    const html = `<div class="doc"><h3>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h3><p style="color:#666;margin:2px 0 16px">Half-yearly report card · Session ${V.esc(V.session)}</p>
      <p><b>${V.esc(s.name)}</b> · ${V.esc(V.fmt.cls(s.grade, s.section))} · Roll ${s.roll} · Adm. ${V.esc(s.admNo || '')}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:12px">${mk.map((m) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${V.esc(m.sub)}</td><td style="text-align:right;border-bottom:1px solid #eee">${m.v}</td><td style="text-align:right;border-bottom:1px solid #eee;width:50px">${cbse(m.v)}</td></tr>`).join('')}
      <tr><td style="padding:8px 0"><b>Average</b></td><td style="text-align:right"><b>${avg}</b></td><td style="text-align:right"><b>${cbse(avg)}</b></td></tr></table>
      <p style="margin-top:14px">Attendance this month: ${monthAtt(s)}%</p></div>`;
    V.ui.print(`Report card · ${s.name}`, html);
    V.log(`Report card for ${s.name} downloaded from the Family app`, { module: MOD, schoolId: s.schoolId });
  }
  function inviteOne(s, kind) {
    const iv = invites(); iv.phones[s.phone] = Date.now(); V.save();
    if (typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: `${s.father} · ${s.first}’s family` }, channels: ['SMS', 'WhatsApp'], text: kind === 'relink' ? `Your Vidyora app login link for ${s.first}: tap to sign in — no password needed.` : `Track ${s.first}’s attendance, bus and homework and pay fees by UPI on the Vidyora Family app. Tap to install.`, count: 1, schoolId: s.schoolId, title: kind === 'relink' ? 'App login link' : 'Family app invite', kind: 'Automation', quiet: true });
    V.log(`${kind === 'relink' ? 'Login link resent' : 'Family app install link sent'} to ${s.father} (${s.first}, ${V.fmt.cls(s.grade, s.section)})`, { module: MOD, schoolId: s.schoolId });
    V.toast(kind === 'relink' ? `Login link sent to **${s.father}** on WhatsApp and SMS` : `Install link sent to **${s.father}**`, { tone: 'good' });
  }
  function searchFamilies(stage, q) {
    const res = stage.querySelector('#pa-res'); if (!res) return; q = String(q || '').trim().toLowerCase();
    if (q.length < 2) { res.innerHTML = ''; return; }
    const L = V.db.scope('students', (x) => x.status === 'Active' && (x.name.toLowerCase().includes(q) || String(x.father).toLowerCase().includes(q) || String(x.mother).toLowerCase().includes(q) || String(x.admNo || '').toLowerCase().includes(q))).slice(0, 6);
    res.innerHTML = L.length ? L.map((x) => `<button type="button" data-act="pa-pick" data-id="${x.id}"><span>${V.esc(x.name)}</span><small>${V.esc(V.fmt.cls(x.grade, x.section))}${V.isGroup() ? ' · ' + V.esc(short(x.schoolId)) : ''}</small></button>`).join('') : `<p class="pa-note" style="margin:6px 4px">No match</p>`;
  }
  function bindStage(stage) {
    const S = () => currentStudent(); const scr = () => stage.querySelector('.phone-scr');
    const goScr = (v) => { ui().screen = v; drawPhone(stage); const nb = stage.querySelector('.pa-body'); if (nb) nb.scrollTop = 0; };
    const pickStudent = (id) => { const u = ui(); u.studentId = id; u.role = 'parent'; u.screen = 'home'; drawPhone(stage); drawSide(stage); };
    V.bind(stage, {
      'pa-role': (b) => { ui().role = b.dataset.v; drawPhone(stage); drawSide(stage); },
      'pa-nav': (b) => goScr(b.dataset.v),
      'pa-go': (b) => goScr(b.dataset.v),
      'pa-sib': () => { const s = S(); const sib = siblings(s); const i = sib.findIndex((k) => k.id === s.id); pickStudent(sib[(i + 1) % sib.length].id); },
      'pa-pay-open': () => { const s = S(); if (!s || s.fee.due <= 0) { V.toast('Nothing due — all fees are paid', { tone: 'good' }); return; } upiSheet(scr(), s, () => V.refresh()); },
      'pa-ack': (b) => {
        const s = S(); const c = V.db.get('circulars', b.dataset.id); if (!s || !c) return; const acks = V.kv('paAcks', {}); if (acks[c.id + '|' + s.phone]) return;
        acks[c.id + '|' + s.phone] = Date.now(); if (c.ack < c.total) c.ack++; V.save(); V.emit('db', { name: 'circulars' });
        V.log(`${s.father} acknowledged circular ${c.no} “${c.title}” in the Family app`, { module: MOD, schoolId: s.schoolId });
        V.toast(`Acknowledged · **${(c.no)}** is now at ${pct(c.ack, c.total)}%`, { tone: 'good' });
        drawPhone(stage); banner(stage, 'check-circle', 'Acknowledgement sent', c.title);
      },
      'pa-day': (b) => { ui().ttDay = +b.dataset.v; drawPhone(stage); },
      'pa-rc': () => reportCard(S()),
      'pa-callbus': () => { const s = S(); const b = busOf(s); V.log(`${s.father} called the Route ${b ? b.rt.no : ''} bus attendant from the Family app (masked number)`, { module: MOD, schoolId: s.schoolId }); V.toast(`Calling the Route ${b ? b.rt.no : ''} attendant on a masked number…`, { tone: 'info' }); },
      'pa-mtab': (b) => { ui().msgTab = b.dataset.v; drawPhone(stage); },
      'pa-ask': (b) => askAI(scr(), S(), b.dataset.q),
      'pa-mic': async () => { const t = await V.voice.capture({ title: 'Ask the Family app', hint: 'Ask in English or Hindi — homework, bus, fees, attendance', sample: 'kal homework kya hai?' }); if (t) askAI(scr(), S(), t); },
      'pa-tnav': (b) => { ui().tscreen = b.dataset.v; drawPhone(stage); },
      'pa-mark': (b) => {
        const c = teacherClass(); const d = draftOf(c); d[b.dataset.id] = b.dataset.v;
        b.parentElement.querySelectorAll('button').forEach((x) => { x.className = x.dataset.v === b.dataset.v ? 'on ' + x.dataset.v : ''; });
        const n = attCounts(c); const sm = stage.querySelector('#pa-att-sum'); if (sm) sm.innerHTML = `<span class="good"><b>${n.P}</b> present</span><span class="bad"><b>${n.A}</b> absent</span><span class="warn"><b>${n.L}</b> late</span>`;
        const go = stage.querySelector('#pa-att-go'); if (go && !/Update/.test(go.textContent)) go.textContent = `Submit · ${n.A} absent`;
      },
      'pa-att-submit': () => submitAtt(stage),
      'pa-hw-sub': (b) => { readHw(stage); hwDraft.subject = b.dataset.v; drawPhone(stage); },
      'pa-hw-due': (b) => { readHw(stage); hwDraft.due = +b.dataset.v; drawPhone(stage); },
      'pa-hw-ai': () => hwSuggest(stage),
      'pa-hw-post': () => postHw(stage),
      'pa-ck': (b) => { const rt = driverRoute(); const ck = (ckState[rt.id] = ckState[rt.id] || CHECKS.map(() => false)); ck[+b.dataset.v] = !ck[+b.dataset.v]; drawPhone(stage); },
      'pa-trip-start': () => startTrip(stage),
      'pa-trip-next': () => { const rt = driverRoute(); if (rt) tripStep(stage, rt); },
      'pa-trip-end': () => endTrip(stage),
      'pa-sos': () => sendSOS(stage),
      'pa-sos-cancel': () => cancelSOS(stage),
      'pa-pick': (b) => { pickStudent(b.dataset.id); const q = stage.querySelector('#pa-q'); if (q) q.value = ''; },
      'pa-rand': () => { const kids = activeKids(scopeIds()).filter((x) => x.id !== ui().studentId); if (kids.length) pickStudent(kids[Math.floor(Math.random() * kids.length)].id); },
      'pa-invite1': () => { const s = S(); if (s) { inviteOne(s, 'invite'); drawSide(stage); drawPhone(stage); } },
      'pa-relink': () => { const s = S(); if (s) inviteOne(s, 'relink'); },
      'pa-prof': () => { const s = S(); if (s && typeof V.openStudent === 'function') V.openStudent(s.id); else V.go('students'); },
      'pa-allpush': () => V.go('parentapp/pushes'),
    });
    if (stage._ev) return; stage._ev = true;
    stage.addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target; const inp = f.querySelector('input'); const v = inp ? inp.value.trim() : ''; if (!v) return; inp.value = '';
      if (f.dataset.f === 'ai') askAI(scr(), S(), v); else sendChat(stage, S(), v);
    });
    stage.addEventListener('input', (e) => { if (e.target.id === 'pa-q') searchFamilies(stage, e.target.value); else if (e.target.id === 'pa-hw-text') hwDraft.text = e.target.value; });
    stage.addEventListener('change', (e) => {
      if (e.target.id === 'pa-tcls') { ui().tclass = e.target.value; drawPhone(stage); drawSide(stage); }
      if (e.target.id === 'pa-drt') { ui().droute = e.target.value; drawPhone(stage); drawSide(stage); }
    });
  }

  /* ---------------------------------------------------------- page data */
  function trendOf(sids) {
    const A = adoptionOf(sids); const r = V.seeded(V.hash(sids.join() + 'trend'));
    return Array.from({ length: 12 }, (_, i) => {
      const f = i / 11; if (i === 11) return { inst: A.inst, wk: A.weekly };
      const inst = Math.round(A.inst * (0.76 + 0.24 * Math.pow(f, 0.85))); const wk = Math.round(A.weekly * (0.64 + 0.36 * f) * (1 + r.float(-0.035, 0.035)));
      return { inst, wk: Math.min(wk, inst) };
    });
  }
  const weekLabels = () => Array.from({ length: 12 }, (_, i) => { const d = V.addDays(V.today, -(11 - i) * 7); return `${d.getDate()} ${V.MONTHS[d.getMonth()]}`; });
  const USE = [['Attendance alerts', 0.96], ['Live bus tracking', 0.71], ['Homework', 0.64], ['Fee payment by UPI', 0.38], ['Teacher chat', 0.27], ['AI assistant', 0.22]];
  const ASKQ = [['bus', 'bus kahan hai?', 0.31], ['homework', 'kal homework kya hai?', 0.27], ['fees', 'fees kitni baaki hai?', 0.14], ['other', 'आज हाज़िरी कैसी रही?', 0.09], ['other2', 'When is the PTM?', 0.07]];
  const OPEN = { gate: 0.81, absent: 0.88, bus: 0.93, hw: 0.74, fee: 0.66, circ: 0.58 };
  function ruleReach(id, sids) {
    const kids = activeKids(sids); const A = adoptionOf(sids); const share = A.fam ? A.inst / A.fam : 0.75;
    const fam = (L) => Math.round(famCount(L) * share);
    if (id === 'gate') return fam(kids.filter((x) => x.today !== 'A'));
    if (id === 'absent') return famCount(kids.filter((x) => x.today === 'A'));
    if (id === 'bus') return fam(kids.filter((x) => x.route && x.today !== 'A'));
    if (id === 'hw') return fam(kids.filter((x) => V.gradeIndex(x.grade) >= 3));
    if (id === 'fee') return fam(kids.filter((x) => x.fee.due > 0 && !(x.fee.overdueDays > 30)));
    if (id === 'circ') { const L = V.db.has('circulars') ? V.db.all('circulars').filter((c) => sids.includes(c.schoolId) && c.needAck && V.daysBetween(V.parseISO(c.date), V.today) >= 2) : []; return Math.round(sum(L, (c) => c.total - c.ack) * share); }
    return 0;
  }
  const ruleTime = () => V.kv('paRuleTime', () => ({}));
  function runRule(id) {
    const rule = RULES.find((x) => x.id === id); const sids = scopeIds(); const R = rulesKv(); const RT = ruleTime(); let n = 0;
    const T = { gate: ['Gate entry alerts', (k) => `${k} parents told their child reached school`], absent: ['Absent today', () => 'Your ward was marked absent. Tap to add the reason.'], bus: ['Bus 5 minutes away', () => 'Your child’s bus is 5 minutes from the stop'], hw: ['Homework posted', () => 'Today’s homework is on the app'], fee: ['Fee due in 3 days', () => 'Pay in one tap with UPI on the app'], circ: ['Please acknowledge the circular', () => 'A circular is waiting for your acknowledgement'] }[id];
    sids.forEach((sid) => { const k = ruleReach(id, [sid]); if (!k) return; n += k; push({ schoolId: sid, type: rule.type, title: T[0], text: T[1](k), n: k, by: 'Automation', openRate: RT[rule.type] ? Math.min(0.95, OPEN[id] + 0.16) : OPEN[id] }); });
    R[id] = Object.assign(R[id] || {}, { last: Date.now(), n }); V.save();
    V.log(`Push automation “${rule.name}” run manually · ${V.fmt.num(n)} families notified`, { module: MOD });
    return n;
  }
  const AUD = [
    { label: 'All parents', f: () => true },
    { label: 'Nursery to UKG', f: (x) => V.gradeIndex(x.grade) < 3 },
    { label: 'Classes 1 to 5', f: (x) => { const g = V.gradeIndex(x.grade); return g >= 3 && g < 8; } },
    { label: 'Classes 6 to 8', f: (x) => { const g = V.gradeIndex(x.grade); return g >= 8 && g < 11; } },
    { label: 'Classes 9 to 12', f: (x) => V.gradeIndex(x.grade) >= 11 },
    { label: 'Families on the school bus', f: (x) => !!x.route },
    { label: 'Families with fees due', f: (x) => x.fee.due > 0 },
  ];
  function newPush(pre) {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    V.ui.form({
      title: 'Send a push notification', sub: `${sc.name}, ${sc.campus} · families without the app get it on WhatsApp instead`, size: 'md', values: pre || {},
      voiceSample: 'Push to parents of classes 6 to 8, type homework, titled science fair models, saying please bring the model on Monday',
      fields: [
        { key: 'audience', label: 'Send to', type: 'select', options: AUD.map((a) => a.label), value: 'All parents', aliases: ['to', 'send to', 'audience', 'for', 'parents of'] },
        { key: 'type', label: 'Type', type: 'select', options: ['Message', 'Circular', 'Homework', 'Fees', 'Bus', 'Attendance'], value: 'Message', aliases: ['type', 'kind', 'category'] },
        { key: 'title', label: 'Title', type: 'text', required: true, span: 2, placeholder: 'Short — shows in bold on the lock screen', aliases: ['title', 'titled', 'heading', 'subject'] },
        { key: 'text', label: 'Message', type: 'textarea', rows: 3, required: true, placeholder: 'One or two lines', aliases: ['message', 'saying', 'text', 'body'] },
      ],
      submitLabel: 'Send push', submitIcon: 'bell',
      onSubmit: (v) => {
        const a = AUD.find((x) => x.label === v.audience) || AUD[0]; const fams = familiesOf(sid).filter((f) => f.kids.some(a.f));
        const on = fams.filter((f) => f.installed).length; const off = fams.length - on;
        push({ schoolId: sid, type: v.type || 'Message', title: v.title, text: v.text, n: Math.max(1, on), by: V.role().name, role: 'school', openRate: 0.68 });
        if (off && typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: `${a.label} · not on the app · ${sc.short}` }, channels: ['WhatsApp'], text: `${v.title}\n${v.text}`, count: off, schoolId: sid, title: v.title, kind: 'Campaign', quiet: true });
        V.log(`Push “${v.title}” sent to ${on} families on the app${off ? ` (+${off} on WhatsApp)` : ''} · ${a.label}`, { module: MOD, schoolId: sid });
        V.toast(`Push sent to **${V.fmt.num(on)}** families${off ? ` · ${V.fmt.num(off)} more on WhatsApp` : ''}`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  async function inviteAll() {
    const sids = scopeIds(); const n = sum(sids, (id) => familiesOf(id).filter((f) => famStatus(f, id) === 'Not installed').length);
    if (!n) { V.toast('Every family is on the app or already invited', { tone: 'good' }); return; }
    const ok = await V.ui.confirm({ title: `Invite ${V.fmt.num(n)} families to the app?`, text: 'They get an install link on WhatsApp and SMS in English and Hindi, with one-tap sign-in — no password to remember.', yes: `Send ${V.fmt.num(n)} invites` });
    if (!ok) return;
    let k = 0; sids.forEach((id) => { k += V.appInvite(id, 1e6); });
    if (typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: `Families not on the app · ${sids.length > 1 ? 'all campuses' : short(sids[0])}` }, channels: ['WhatsApp', 'SMS'], text: 'Track attendance, the school bus and homework, and pay fees by UPI — install the Vidyora Family app. Tap the link to sign in; no password needed.', count: n, schoolId: sids.length > 1 ? null : sids[0], title: 'Family app invite', kind: 'Campaign', quiet: true });
    V.log(`Family app install link sent to ${V.fmt.num(n)} families`, { module: MOD });
    V.toast(`Install link sent to **${V.fmt.num(n)} families**`, { tone: 'good' }); V.refresh();
  }

  /* ---------------------------------------------------------------- page */
  const TABS = [{ id: 'preview', label: 'Live preview' }, { id: 'adoption', label: 'Adoption' }, { id: 'pushes', label: 'Push log' }];
  function render(root, ctx) {
    const tab = TABS.some((t) => t.id === ctx.sub) ? ctx.sub : 'preview';
    const today = V.db.scope('pushLog', (p) => p.at >= V.at(0, 0)).length;
    const pg = V.ui.page(root, {
      title: 'Family <b>app</b>', sub: ['Parent, teacher and driver apps', 'Android and iOS · English and हिंदी'],
      tabs: TABS.map((t) => Object.assign({}, t, { count: t.id === 'pushes' && today ? today : null })), tab,
      actions: [{ label: 'Send a push', icon: 'bell', kind: 'soft', onClick: () => newPush() }, { label: 'Invite families', icon: 'send', onClick: () => inviteAll() }],
    });
    ({ preview: tabPreview, adoption: tabAdoption, pushes: tabPushes })[tab](pg, ctx);
  }

  function tabPreview(pg) {
    const sids = scopeIds(); const A = adoptionOf(sids); const tr = trendOf(sids);
    const pays = V.db.scope('payments', (p) => p.at >= Date.now() - 30 * 864e5 && (p.via === 'Family app' || p.mode === 'UPI'));
    const wk = V.db.scope('pushLog', (p) => p.at >= Date.now() - 7 * 864e5); const sent = sum(wk, (p) => p.n); const op = sum(wk, (p) => p.opened);
    const ins = [];
    const notOn = []; sids.forEach((sid) => familiesOf(sid).forEach((f) => { if (famStatus(f, sid) === 'Not installed' && f.kids.some((k) => k.fee.due > 0)) notOn.push(f); }));
    if (notOn.length) ins.push({ tone: 'warn', text: `**${V.fmt.num(notOn.length)} families** with **${V.fmt.inrc(sum(notOn, (f) => sum(f.kids, (k) => k.fee.due)))}** in fee dues aren’t on the app. Families on the app pay about 9 days sooner — the install link carries a one-tap UPI button.`, action: { label: `Send install + pay link to ${V.fmt.num(notOn.length)}`, icon: 'send', run: async () => {
      const iv = invites(); notOn.forEach((f) => { iv.phones[f.phone] = Date.now(); }); V.save();
      if (typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: `Families with dues, not on the app` }, channels: ['WhatsApp', 'SMS'], text: 'Install the Vidyora Family app to see your child’s attendance, bus and homework — and clear the pending fee in one tap with UPI.', count: notOn.length, schoolId: sids.length > 1 ? null : sids[0], title: 'Install + pay link', kind: 'Campaign', quiet: true });
      V.log(`AI sent the Family app install + UPI pay link to ${notOn.length} families with dues`, { module: MOD });
      setTimeout(V.refresh, 400); return `Install + pay link sent to ${V.fmt.num(notOn.length)} families`; } } });
    const sent0 = V.kv('paDelayPush', {}); const lr = V.db.scope('routes', (r) => r.status !== 'On time' && !sent0[r.id + '|' + V.iso(V.today)])[0];
    if (lr) { const fam = famCount(V.db.all('students').filter((x) => x.route === lr.id && x.status === 'Active')); ins.push({ tone: 'bad', text: `**Route ${lr.no}**${V.isGroup() ? ` (${short(lr.schoolId)})` : ''} is ${lr.status === 'Breakdown' ? '**broken down**' : `running **${lr.delayMin || 10} min late**`}. ${fam} families are waiting at stops without an update.`, action: { label: 'Push a delay alert', icon: 'bus', run: async () => {
      sent0[lr.id + '|' + V.iso(V.today)] = Date.now(); V.save();
      push({ schoolId: lr.schoolId, type: 'Bus', title: lr.status === 'Breakdown' ? `Route ${lr.no} · replacement bus on the way` : `Route ${lr.no} is running ${lr.delayMin || 10} min late`, text: 'Track it live on the app · we’ll update you at every stop', n: Math.max(1, fam), route: lr.id, by: 'Vidyora AI', openRate: 0.94 });
      V.log(`AI pushed a delay alert for Route ${lr.no} to ${fam} families`, { module: MOD, schoolId: lr.schoolId });
      setTimeout(V.refresh, 400); return `Delay alert pushed to ${fam} families on Route ${lr.no}`; } } }); }
    const idle = sum(sids, (sid) => familiesOf(sid).filter((f) => f.installed && !f.weekly).length); const dg = V.kv('paDigest', null);
    if (idle && !(dg && dg.key === sids.join())) ins.push({ tone: 'info', text: `**${V.fmt.num(idle)} families** installed the app but haven’t opened it in over a week. A Sunday-evening digest — attendance, homework and the week ahead — brings about a third back.`, action: { label: 'Start the weekly digest', icon: 'calendar', run: async () => {
      V.kvSet('paDigest', { key: sids.join(), at: Date.now(), n: idle });
      sids.forEach((sid) => { const k = familiesOf(sid).filter((f) => f.installed && !f.weekly).length; if (k) push({ schoolId: sid, type: 'Message', title: 'Your week at school', text: 'Attendance, homework and what’s coming up next week', n: k, by: 'Vidyora AI', openRate: 0.41 }); });
      V.log(`AI started a Sunday 7 pm weekly digest for ${idle} inactive app families`, { module: MOD });
      setTimeout(V.refresh, 400); return `Weekly digest on — ${V.fmt.num(idle)} families, Sundays at 7 pm`; } } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    const u = ui();
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Families on the app', value: A.inst, icon: 'phone2', sub: `${pct(A.inst, A.fam)}% of ${V.fmt.num(A.fam)} families`, spark: tr.map((x) => x.inst) },
      { label: 'Opened it this week', value: pct(A.weekly, A.inst), suffix: '%', icon: 'activity', sub: `${V.fmt.num(A.weekly)} families`, spark: tr.map((x) => x.wk) },
      { label: 'Fees paid by UPI · 30 days', value: V.fmt.inrc(sum(pays, (p) => p.amount)), icon: 'rupee', sub: `${V.fmt.num(pays.length)} payments, auto-reconciled` },
      { label: 'Push open rate · 7 days', value: pct(op, sent), suffix: '%', icon: 'bell', sub: `${V.fmt.num(sent)} delivered` },
    ])}
      <div class="pa-grid mt" id="pa-stage">
        ${V.ui.panel({ cls: 'pa-stagep', body: `<div class="pa-roles">${V.ui.seg(ROLES, u.role, 'pa-role')}</div><div class="phone"><div class="phone-notch"></div><div class="phone-scr"></div></div><p class="pa-cap" id="pa-cap"></p>` })}
        <div class="stack" id="pa-side"></div>
      </div>
      <div class="grid g-12 mt">
        <div class="stack">${V.ui.panel({ title: 'What families use', sub: 'Share of weekly active families', body: '<div class="chart" id="pa-use"></div>' })}${V.ui.panel({ title: 'Asked the assistant', sub: 'Top questions this week', body: '<div id="pa-asks"></div>' })}</div>
        ${V.ui.panel({ title: 'Families', sub: 'Open any family’s app, or invite them', body: '<div id="pa-ft"></div>' })}
      </div>`;
    const stage = pg.body.querySelector('#pa-stage');
    bindStage(stage); drawPhone(stage); drawSide(stage);
    V.chart.hbar(pg.body.querySelector('#pa-use'), { items: USE.map(([l, f], i) => ({ label: l, value: Math.round(A.weekly * f), color: `var(--s${[1, 3, 4, 2, 7, 8][i]})`, display: `${Math.round(f * 100)}%` })) });
    const asks = V.kv('paAsk', () => ({})); const base = Math.max(40, Math.round(A.weekly * 0.22 * 1.6));
    pg.body.querySelector('#pa-asks').innerHTML = `<div class="pa-asks">${ASKQ.map(([k, q, f]) => `<button type="button" class="pa-aq" data-act="pa-try" data-q="${V.esc(q)}"><span>“${V.esc(q)}”</span><b>${V.fmt.num(Math.round(base * f) + (asks[k] || 0))}</b></button>`).join('')}</div><p class="pa-note">41% of questions are asked in Hindi or Hinglish. Tap one to try it in the app.</p>`;
    V.bind(pg.body, { 'pa-try': (b) => { const s = currentStudent(); ui().role = 'parent'; ui().screen = 'ai'; drawPhone(stage); drawSide(stage); stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => askAI(stage.querySelector('.phone-scr'), s, b.dataset.q), 350); } });

    const fmap = {}; sids.forEach((sid) => familiesOf(sid).forEach((f) => { fmap[f.phone] = { f, sid }; }));
    const rows = activeKids(sids).map((s) => { const x = fmap[s.phone]; return { id: s.id, s, name: s.name, father: s.father, mother: s.mother, admNo: s.admNo, grade: s.grade, schoolId: s.schoolId, app: x ? famStatus(x.f, x.sid) : 'Not installed', due: s.fee.due, route: s.route ? (V.db.get('routes', s.route) || {}).no : null }; });
    V.ui.table(pg.body.querySelector('#pa-ft'), {
      rows, pageSize: 8, searchKeys: ['name', 'father', 'mother', 'admNo'], search: 'Search student or parent…', initialSort: { key: 'name', dir: 1 },
      filters: [{ key: 'app', label: 'App: any', options: ['Installed', 'Invited', 'Not installed'] }, { key: 'grade', label: 'Class: all', options: V.GRADES.filter((g) => rows.some((r) => r.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) }].concat(V.isGroup() ? [{ key: 'schoolId', label: 'Campus: all', options: V.schools().map((sc) => ({ value: sc.id, label: sc.short })) }] : []),
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (r) => V.ui.who(r.name, `${V.fmt.cls(r.s.grade, r.s.section)}${r.route ? ' · Route ' + r.route : ''}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`, { size: 28 }) },
        { key: 'father', label: 'Parents', sort: true, render: (r) => `<span class="ellip" style="display:block;max-width:190px">${V.esc(r.father)}</span><small class="muted">${V.esc(r.mother)}</small>` },
        { key: 'app', label: 'App', sort: true, render: (r) => V.ui.badge(r.app, r.app === 'Installed' ? 'good' : r.app === 'Invited' ? 'info' : 'neutral') },
        { key: 'due', label: 'Fee due', sort: true, align: 'r', render: (r) => (r.due > 0 ? `<span class="num">${V.fmt.inr(r.due)}</span>` : '<span class="muted">—</span>') },
        { key: 'x', label: '', w0: true, render: (r) => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${V.ui.btn('Preview', { kind: 'soft', size: 'xs', icon: 'phone2', attrs: 'data-ract="prev"' })}${r.app === 'Installed' ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', attrs: 'data-ract="relink"', tip: 'Resend login link' }) : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'send', attrs: 'data-ract="inv"', tip: r.app === 'Invited' ? 'Remind to install' : 'Send install link' })}</div>` },
      ],
      onRow: (r) => openAs(r.id),
      actions: {
        prev: (r) => openAs(r.id),
        inv: (r, b, api) => { inviteOne(r.s, 'invite'); r.app = 'Invited'; api.refresh(); if (r.id === ui().studentId) { drawSide(stage); drawPhone(stage); } },
        relink: (r) => inviteOne(r.s, 'relink'),
      },
    });
    function openAs(id) { const uu = ui(); uu.studentId = id; uu.role = 'parent'; uu.screen = 'home'; drawPhone(stage); drawSide(stage); stage.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  /** Axis range with 4 round steps that hugs the data (e.g. 400–1,000), for trend lines that start far above zero. */
  function roundRange(vals) {
    const mn = Math.min(...vals), mx = Math.max(...vals); const pad = Math.max(1, (mx - mn) * 0.1); const mid = (mn + mx) / 2;
    for (let k = Math.floor(Math.log10(Math.max(1, mx - mn))) - 1; k < 9; k++) {
      for (const m of [1, 2, 2.5, 5]) {
        const st = m * Math.pow(10, k);
        for (const q of [st, st / 2]) { const lo = Math.max(0, Math.round((mid - 2 * st) / q) * q); if (lo <= mn - pad && lo + 4 * st >= mx + pad) return { min: lo, max: lo + 4 * st }; }
      }
    }
    return {};
  }

  function tabAdoption(pg) {
    const sids = scopeIds(); const A = adoptionOf(sids); const AA = V.appAdoption(); const tr = trendOf(sids); const iv = invites();
    const ins = [];
    if (V.isGroup()) {
      const low = V.sortBy(sids, (id) => AA[id].installed / (AA[id].families || 1))[0]; const best = V.sortBy(sids, (id) => -AA[id].installed / (AA[id].families || 1))[0];
      const left = familiesOf(low).filter((f) => famStatus(f, low) === 'Not installed').length;
      if (left) ins.push({ tone: 'warn', text: `**${short(low)}** is lowest at **${pct(AA[low].installed, AA[low].families)}%** against ${pct(AA[best].installed, AA[best].families)}% at ${short(best)} — ${V.fmt.num(left)} families haven’t installed. ${short(best)} ran a QR install desk at its PTM; the same plus a WhatsApp link usually closes half the gap.`, action: { label: `Invite ${V.fmt.num(left)} at ${short(low)}`, icon: 'send', run: async () => { const n = V.appInvite(low, 1e6); V.log(`AI invited ${n} ${short(low)} families to the Family app`, { module: MOD, schoolId: low }); setTimeout(V.refresh, 400); return `Install link sent to ${V.fmt.num(n)} families at ${short(low)}`; } } });
    } else {
      const sid = sids[0]; const F = familiesOf(sid); const gs = V.GRADES.filter((g) => F.some((f) => f.kids.some((k) => k.grade === g)));
      const byG = gs.map((g) => { const L = F.filter((f) => f.kids.some((k) => k.grade === g)); return { g, L, p: pct(L.filter((f) => f.installed).length, L.length) }; });
      const low = V.sortBy(byG, (x) => x.p)[0]; const left = low ? low.L.filter((f) => famStatus(f, sid) === 'Not installed') : [];
      if (left.length) ins.push({ tone: 'warn', text: `**${V.fmt.grade(low.g)}** families are lowest at **${low.p}%** — ${left.length} haven’t installed the app. Younger-class parents respond best to an invite from the class teacher, sent in the evening.`, action: { label: `Invite ${left.length} ${V.fmt.grade(low.g)} families`, icon: 'send', run: async () => { left.forEach((f) => { iv.phones[f.phone] = Date.now(); }); V.save(); V.log(`AI invited ${left.length} ${V.fmt.grade(low.g)} families to the Family app`, { module: MOD, schoolId: sid }); setTimeout(V.refresh, 400); return `Class-teacher invite sent to ${left.length} families`; } } });
    }
    const hiNot = []; sids.forEach((sid) => familiesOf(sid).forEach((f) => { if (f.lang === 'हिंदी' && famStatus(f, sid) === 'Not installed') hiNot.push(f); }));
    const hiShare = pct(sum(sids, (sid) => familiesOf(sid).filter((f) => f.installed && f.lang === 'हिंदी').length), A.inst);
    if (hiNot.length) ins.push({ tone: 'info', text: `**${hiShare}%** of families on the app use it in Hindi. **${V.fmt.num(hiNot.length)}** families not yet on it prefer Hindi — an invite in Hindi converts about 1.6× better than the English one.`, action: { label: 'Send Hindi invites', icon: 'send', run: async () => { hiNot.forEach((f) => { iv.phones[f.phone] = Date.now(); }); V.save(); if (typeof V.sendMessage === 'function') V.sendMessage({ audience: { label: 'Hindi-preferring families not on the app' }, channels: ['WhatsApp', 'SMS'], text: 'अपने बच्चे की हाज़िरी, स्कूल बस और होमवर्क देखें और UPI से फ़ीस भरें — Vidyora फ़ैमिली ऐप इंस्टॉल करें। लिंक पर टैप करें, पासवर्ड की ज़रूरत नहीं।', count: hiNot.length, schoolId: sids.length > 1 ? null : sids[0], title: 'फ़ैमिली ऐप आमंत्रण', kind: 'Campaign', lang: 'hi', quiet: true }); V.log(`AI sent Hindi app invites to ${hiNot.length} families`, { module: MOD }); setTimeout(V.refresh, 400); return `Hindi invite sent to ${V.fmt.num(hiNot.length)} families`; } } });
    const andr = sum(sids, (sid) => familiesOf(sid).filter((f) => f.installed && f.os === 'Android').length);
    ins.push({ tone: 'good', text: `Weekly use is up from **${pct(tr[0].wk, tr[0].inst)}%** to **${pct(A.weekly, A.inst)}%** of installed families in 12 weeks. ${pct(andr, A.inst)}% are on Android — the app is under 10 MB and keeps working on 2G.` });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'On the app', value: A.inst, icon: 'phone2', sub: `${pct(A.inst, A.fam)}% of ${V.fmt.num(A.fam)} families`, tone: 'good' },
      { label: 'Weekly active', value: A.weekly, icon: 'activity', sub: `${pct(A.weekly, A.inst)}% of installed` },
      { label: 'Invited, not installed', value: A.invited, icon: 'send', sub: 'install link sent' },
      { label: 'Not reached yet', value: Math.max(0, A.fam - A.inst - A.invited), icon: 'user', sub: 'no app, no invite', tone: 'warn' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Adoption over 12 weeks', sub: 'Families with the app, and those who opened it that week', body: '<div class="chart" id="pa-tr"></div>' })}${V.ui.panel({ title: V.isGroup() ? 'By campus' : 'By class', sub: V.isGroup() ? 'Installed and weekly active, % of families' : 'Families with the app, % by class', body: '<div class="chart" id="pa-by"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Families', sub: 'Status, device and language for every family', body: '<div id="pa-at"></div>' })}</div>`;
    V.chart.line(pg.body.querySelector('#pa-tr'), Object.assign({ labels: weekLabels(), height: 240, series: [{ name: 'On the app', values: tr.map((x) => x.inst), color: 'var(--s1)' }, { name: 'Opened that week', values: tr.map((x) => x.wk), color: 'var(--s3)' }] }, roundRange(tr.flatMap((x) => [x.inst, x.wk]))));
    if (V.isGroup()) V.chart.bar(pg.body.querySelector('#pa-by'), { labels: sids.map(short), height: 240, max: 100, fmt: (v) => v + '%', series: [{ name: 'Installed', values: sids.map((id) => pct(AA[id].installed, AA[id].families)), color: 'var(--s1)' }, { name: 'Weekly active', values: sids.map((id) => pct(AA[id].weekly, AA[id].families)), color: 'var(--s3)' }] });
    else { const F = familiesOf(sids[0]); const gs = V.GRADES.filter((g) => F.some((f) => f.kids.some((k) => k.grade === g))); V.chart.bar(pg.body.querySelector('#pa-by'), { labels: gs.map((g) => (/^\d/.test(g) ? g : g.slice(0, 3))), height: 240, max: 100, fmt: (v) => v + '%', series: [{ name: 'Installed', values: gs.map((g) => { const L = F.filter((f) => f.kids.some((k) => k.grade === g)); return pct(L.filter((f) => f.installed).length, L.length); }), color: 'var(--s1)' }] }); }

    const rows = []; sids.forEach((sid) => familiesOf(sid).forEach((f) => { const k = f.kids[0]; rows.push({ id: f.phone, sid, f, father: k.father, mother: k.mother, kidsTxt: f.kids.map((x) => x.name).join(' '), status: famStatus(f, sid), os: f.installed ? f.os : '—', lang: f.installed ? f.lang : '—', last: f.installed ? f.last : null }); }));
    V.ui.table(pg.body.querySelector('#pa-at'), {
      rows, pageSize: 10, selectable: true, searchKeys: ['father', 'mother', 'kidsTxt', 'id'], search: 'Search parent, child or phone…', initialSort: { key: 'status', dir: 1 },
      filters: [{ key: 'status', label: 'Status: all', options: ['Installed', 'Invited', 'Not installed'] }, { key: 'os', label: 'Phone: all', options: ['Android', 'iOS'] }, { key: 'lang', label: 'Language: all', options: ['English', 'हिंदी'] }].concat(V.isGroup() ? [{ key: 'sid', label: 'Campus: all', options: V.schools().map((sc) => ({ value: sc.id, label: sc.short })) }] : []),
      columns: [
        { key: 'father', label: 'Family', sort: true, render: (r) => V.ui.who(r.father, `& ${r.mother}`, { size: 28 }) },
        { key: 'kidsTxt', label: 'Children', render: (r) => `<span style="white-space:nowrap">${r.f.kids.slice(0, 2).map((k) => `${V.esc(k.first)} <span class="muted">${V.esc(V.fmt.cls(k.grade, k.section))}</span>`).join(', ')}${r.f.kids.length > 2 ? ` +${r.f.kids.length - 2}` : ''}</span>${V.isGroup() ? `<br><small class="muted">${V.esc(short(r.sid))}</small>` : ''}` },
        { key: 'status', label: 'Status', sort: (r) => (r.status === 'Installed' ? 2 : r.status === 'Invited' ? 1 : 0), render: (r) => V.ui.badge(r.status, r.status === 'Installed' ? 'good' : r.status === 'Invited' ? 'info' : 'neutral') },
        { key: 'os', label: 'Phone · language', render: (r) => (r.f.installed ? `${r.os} · ${V.esc(r.lang)}` : '<span class="muted">—</span>') },
        { key: 'last', label: 'Last opened', sort: (r) => (r.last == null ? 1e9 : r.last), render: (r) => (r.last == null ? '<span class="muted">Never</span>' : r.last < 24 ? `${Math.max(1, r.last)} h ago` : `<span class="${r.last > 7 * 24 ? 'pa-warn' : ''}">${agoDays(r.last)}</span>`) },
        { key: 'x', label: '', w0: true, render: (r) => (r.status === 'Installed' ? V.ui.btn('Resend link', { kind: 'ghost', size: 'xs', icon: 'refresh', attrs: 'data-ract="relink"' }) : V.ui.btn(r.status === 'Invited' ? 'Remind' : 'Invite', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="inv"' })) },
      ],
      onRow: (r) => { const uu = ui(); uu.studentId = r.f.kids[0].id; uu.role = 'parent'; uu.screen = 'home'; V.go('parentapp'); },
      actions: {
        inv: (r, b, api) => { inviteOne(r.f.kids[0], 'invite'); r.status = 'Invited'; api.refresh(); },
        relink: (r) => inviteOne(r.f.kids[0], 'relink'),
      },
      bulk: [{ label: 'Send install link', icon: 'send', run: (sel, api) => { const L = sel.filter((r) => r.status !== 'Installed'); if (!L.length) { V.toast('All selected families already have the app', { tone: 'info' }); return; } L.forEach((r) => { iv.phones[r.id] = Date.now(); r.status = 'Invited'; }); V.save(); V.log(`Family app install link sent to ${L.length} selected families`, { module: MOD }); V.toast(`Install link sent to **${L.length}** families`, { tone: 'good' }); api.clearSel(); } },
        { label: 'Resend login link', icon: 'refresh', run: (sel, api) => { const L = sel.filter((r) => r.status === 'Installed'); if (!L.length) { V.toast('None of the selected families have the app yet', { tone: 'info' }); return; } V.log(`App login link resent to ${L.length} families`, { module: MOD }); V.toast(`Login link resent to **${L.length}** families`, { tone: 'good' }); api.clearSel(); } }],
    });
  }

  function tabPushes(pg) {
    const sids = scopeIds(); const all = V.sortBy(V.db.scope('pushLog'), (p) => -p.at); const wk = all.filter((p) => p.at >= Date.now() - 7 * 864e5);
    const R = rulesKv(); const RT = ruleTime(); const on = RULES.filter((r) => R[r.id] && R[r.id].on).length;
    const byType = PUSH_TYPES.map((t) => { const L = wk.filter((p) => p.type === t); return { t, n: sum(L, (p) => p.n), o: sum(L, (p) => p.opened), c: L.length }; }).filter((x) => x.n > 0);
    const ins = [];
    const BRD = byType.filter((x) => x.c >= 2 && x.n >= 20 && !['SOS', 'Trip', 'Message'].includes(x.t)); const lowT = V.sortBy(BRD.filter((x) => !RT[x.t]), (x) => x.o / x.n)[0]; const hiT = V.sortBy(BRD, (x) => -x.o / x.n)[0];
    if (lowT && hiT && lowT.t !== hiT.t) ins.push({ tone: 'warn', text: `**${lowT.t}** pushes are opened only **${pct(lowT.o, lowT.n)}%** of the time, against **${pct(hiT.o, hiT.n)}%** for ${hiT.t.toLowerCase()} alerts. Parents open evening pushes far more — sending them at 7:30 pm instead lifts opens by about 15 points.`, action: { label: `Send ${lowT.t.toLowerCase()} pushes at 7:30 pm`, icon: 'clock', run: async () => { RT[lowT.t] = '19:30'; V.save(); V.log(`${lowT.t} push automations moved to 7:30 pm (AI suggestion)`, { module: MOD }); setTimeout(V.refresh, 400); return `${lowT.t} pushes now go out at 7:30 pm`; } } });
    const offR = RULES.find((r) => R[r.id] && !R[r.id].on);
    if (offR) { const k = ruleReach(offR.id, sids); ins.push({ tone: 'bad', text: `The **${offR.name}** automation is off — about **${V.fmt.num(k)} families** won’t get it today.`, action: { label: 'Turn it back on', icon: 'zap', run: async () => { R[offR.id].on = true; V.save(); V.log(`Push automation “${offR.name}” turned on (AI suggestion)`, { module: MOD }); setTimeout(V.refresh, 400); return `${offR.name} is on again`; } } }); }
    const absL = wk.filter((p) => p.type === 'Attendance' && /absent/i.test(p.title)); const unA = sum(absL, (p) => p.n - p.opened); const vf = V.kv('paVoiceFallback', null);
    if (unA >= 3 && !vf) ins.push({ tone: 'info', text: `**${V.fmt.num(unA)} parents** didn’t open an absence alert this week — for a child who wasn’t in school. An automatic voice call 30 minutes after an unopened absence push reaches 9 in 10 of them.`, action: { label: 'Turn on voice-call fallback', icon: 'phone', run: async () => { V.kvSet('paVoiceFallback', { on: true, at: Date.now() }); V.log('Voice-call fallback enabled for unopened absence alerts (30 min)', { module: MOD }); setTimeout(V.refresh, 400); return 'Voice-call fallback on for unopened absence alerts'; } } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Pushes · 7 days', value: wk.length, icon: 'bell', sub: `${all.filter((p) => p.at >= V.at(0, 0)).length} today` },
      { label: 'Families reached', value: sum(wk, (p) => p.n), icon: 'users', sub: 'deliveries, last 7 days' },
      { label: 'Opened', value: pct(sum(wk, (p) => p.opened), sum(wk, (p) => p.n)), suffix: '%', icon: 'eye', sub: 'of delivered pushes' },
      { label: 'Automations on', value: `${on} of ${RULES.length}`, icon: 'workflow', sub: vf ? 'voice-call fallback on' : 'rules that push by themselves', tone: on < RULES.length ? 'warn' : 'good' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Automations', sub: 'Rules that push to families on their own', body: `<div id="pa-rules">${RULES.map((r) => { const st = R[r.id] || { on: true }; const n = st.n || ruleReach(r.id, sids); const t = RT[r.type]; return `<div class="pa-rule ${st.on ? '' : 'off'}"><span class="ico ${r.type === 'Fees' ? 'good' : r.type === 'Bus' ? 'info' : r.type === 'Attendance' ? 'brand' : 'warn'}">${V.icon(PUSH_ICON[r.type], 16)}</span><div class="t"><b>${V.esc(r.name)}</b><p>${V.esc(r.rule)}${t ? ` · <em>sends at ${enTime(t)}</em>` : ''}</p><small>${st.on ? `Last run ${V.fmt.rel(st.last)} · ${V.fmt.num(n)} families notified · ${Math.round((t ? Math.min(0.95, OPEN[r.id] + 0.16) : OPEN[r.id]) * 100)}% opened` : 'Off — nothing is sent'}</small></div><div class="row gap-s">${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'pa-rule-run', id: r.id })}${V.ui.toggle(st.on, 'pa-rule-tg', r.id)}</div></div>`; }).join('')}</div>` })}${V.ui.panel({ title: 'Open rate by type', sub: 'Last 7 days', body: '<div class="chart" id="pa-orate"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Push log', sub: 'Every notification sent by the parent, teacher and driver apps', body: '<div id="pa-pt"></div>' })}</div>`;
    V.chart.hbar(pg.body.querySelector('#pa-orate'), { max: 100, items: V.sortBy(byType.filter((x) => x.n >= 5), (x) => -x.o / x.n).map((x) => ({ label: x.t, sub: `${V.fmt.num(x.n)} delivered`, value: pct(x.o, x.n), display: pct(x.o, x.n) + '%', color: x.o / x.n >= 0.8 ? 'var(--good)' : x.o / x.n >= 0.65 ? 'var(--s1)' : 'var(--warn)' })) });
    V.bind(pg.body, {
      'pa-rule-run': (b) => { const r = RULES.find((x) => x.id === b.dataset.id); if (!R[r.id].on) { V.toast(`Turn **${r.name}** on first`, { tone: 'warn' }); return; } const n = runRule(r.id); V.toast(`**${r.name}** ran · ${V.fmt.num(n)} families notified`, { tone: 'good' }); V.refresh(); },
      'pa-rule-tg': (b) => { const r = RULES.find((x) => x.id === b.dataset.id); R[r.id].on = !R[r.id].on; V.save(); V.log(`Push automation “${r.name}” turned ${R[r.id].on ? 'on' : 'off'}`, { module: MOD }); V.toast(`${r.name} ${R[r.id].on ? 'on' : 'off'}`, { tone: R[r.id].on ? 'good' : 'warn' }); V.refresh(); },
    });
    const by = [...new Set(all.map((p) => p.by))].sort();
    V.ui.table(pg.body.querySelector('#pa-pt'), {
      rows: all, pageSize: 10, searchKeys: ['title', 'text', 'by'], search: 'Search pushes…', initialSort: { key: 'at', dir: -1 },
      filters: [{ key: 'type', label: 'Type: all', options: PUSH_TYPES.filter((t) => all.some((p) => p.type === t)) }, { key: 'by', label: 'Sent by: all', options: by }].concat(V.isGroup() ? [{ key: 'schoolId', label: 'Campus: all', options: V.schools().map((sc) => ({ value: sc.id, label: sc.short })) }] : []),
      columns: [
        { key: 'at', label: 'When', sort: true, render: (p) => `<span style="white-space:nowrap">${V.fmt.rel(p.at)}</span><br><small class="muted" style="white-space:nowrap">${V.fmt.time(p.at)}</small>` },
        { key: 'title', label: 'Notification', sort: true, render: (p) => `<div class="pa-pn"><span class="ico ${p.type === 'SOS' ? 'bad' : p.type === 'Fees' ? 'good' : 'info'}">${V.icon(PUSH_ICON[p.type] || 'bell', 14)}</span><div style="min-width:0"><b class="ellip" style="display:block;max-width:340px">${V.esc(p.title)}</b><small class="muted ellip" style="display:block;max-width:340px">${V.esc(p.text)}</small></div></div>` },
        { key: 'by', label: 'Sent by', sort: true, render: (p) => `<span style="white-space:nowrap">${V.esc(p.by)}</span>${V.isGroup() && p.schoolId ? `<br><small class="muted">${V.esc(short(p.schoolId))}</small>` : ''}` },
        { key: 'n', label: 'Reached', sort: true, align: 'r', render: (p) => `<span class="num">${V.fmt.num(p.n)}</span>` },
        { key: 'opened', label: 'Opened', sort: (p) => p.opened / p.n, render: (p) => `<div class="row gap-s" style="min-width:130px">${V.ui.progress(p.opened / p.n, { tone: p.opened / p.n >= 0.8 ? 'good' : p.opened / p.n >= 0.6 ? '' : 'warn' })}<span class="num" style="min-width:36px;text-align:right">${pct(p.opened, p.n)}%</span></div>` },
        { key: 'x', label: '', w0: true, render: (p) => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${p.n - p.opened > 0 && p.type !== 'SOS' ? V.ui.btn('Resend', { kind: 'soft', size: 'xs', icon: 'refresh', attrs: 'data-ract="resend"', tip: 'Resend to families who haven’t opened it' }) : ''}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'eye', attrs: 'data-ract="view"', tip: 'View' })}</div>` },
      ],
      onRow: (p) => viewPush(p),
      actions: { view: (p) => viewPush(p), resend: (p) => resendPush(p) },
    });
  }
  function resendPush(p) {
    const k = p.n - p.opened; if (k <= 0) return;
    push({ schoolId: p.schoolId, type: p.type, title: p.title, text: p.text, n: k, by: 'Resent', role: p.role, openRate: 0.46, route: p.route, stop: p.stop, cls: p.cls });
    V.log(`Push “${p.title}” resent to ${k} families who hadn’t opened it`, { module: MOD, schoolId: p.schoolId });
    V.toast(`Resent to **${V.fmt.num(k)}** families who hadn’t opened it`, { tone: 'good' }); V.refresh();
  }
  function viewPush(p) {
    const sc = p.schoolId ? V.schoolOf(p.schoolId) : null;
    V.ui.modal({ title: V.esc(p.title), sub: `${p.type} · ${V.fmt.dt(p.at)} · sent by ${V.esc(p.by)}`, size: 'md',
      body: `<div class="pa-lock"><small>${V.fmt.time(p.at)}</small><div class="pa-banner in"><span>${V.icon(PUSH_ICON[p.type] || 'bell', 15)}</span><div><b>${V.esc(p.title)}</b><small style="white-space:normal">${V.esc(p.text)}</small></div><em>Vidyora</em></div></div>
        <div class="pa-facts" style="grid-template-columns:repeat(3,1fr)"><div><small>Delivered</small><b>${V.fmt.num(p.n)}</b></div><div><small>Opened</small><b>${V.fmt.num(p.opened)} · ${pct(p.opened, p.n)}%</b></div><div><small>Campus</small><b>${V.esc(sc ? sc.short : 'All campuses')}</b></div></div>`,
      actions: [{ label: 'Close', kind: 'ghost' }, p.n > p.opened && p.type !== 'SOS' ? { label: `Resend to ${V.fmt.num(p.n - p.opened)} unopened`, icon: 'refresh', onClick: () => resendPush(p) } : null].filter(Boolean) });
  }

  /* -------------------------------------------------------------- intents */
  V.ai.intent({ id: 'parentapp-adoption', priority: 72,
    match: (t) => {
      const app = /\b(family app|parent app|parents app|mobile app|school app|vidyora app|the app|app (adoption|installs?|downloads?|usage|users))\b/.test(t);
      const q = /\b(how many|adoption|installed|installs?|downloads?|using|usage|active|kitne|kitna|uptake|on the app)\b/.test(t);
      return app && q && !/\b(teacher app|driver app|preview|show me the|open the)\b/.test(t) ? {} : null;
    },
    run: () => {
      const sids = scopeIds(); const A = adoptionOf(sids); const AA = V.appAdoption();
      const rows = V.sortBy(sids.map((id) => ({ id, p: pct(AA[id].installed, AA[id].families), w: AA[id].weekly })), (x) => x.p);
      const left = sum(sids, (id) => familiesOf(id).filter((f) => famStatus(f, id) === 'Not installed').length);
      const where = V.isGroup() ? 'across the group' : 'at ' + V.school().short; const whereHi = V.isGroup() ? 'पूरे ग्रुप में' : V.school().short + ' में';
      return {
        text: `**${V.fmt.num(A.inst)} of ${V.fmt.num(A.fam)} families** (${pct(A.inst, A.fam)}%) have the Family app ${where}; **${pct(A.weekly, A.inst)}%** of them opened it this week.${V.isGroup() ? ` Lowest is ${short(rows[0].id)} at ${rows[0].p}%.` : ''}${left ? ` ${V.fmt.num(left)} families haven’t been invited yet.` : ''}`,
        hi: `${whereHi} ${V.fmt.num(A.fam)} में से ${V.fmt.num(A.inst)} परिवार (${pct(A.inst, A.fam)}%) फ़ैमिली ऐप इस्तेमाल करते हैं, और इनमें से ${pct(A.weekly, A.inst)}% ने इस हफ़्ते ऐप खोला।${V.isGroup() ? ` सबसे कम ${short(rows[0].id)} में है — ${rows[0].p}%।` : ''}${left ? ` ${V.fmt.num(left)} परिवारों को अभी तक न्योता नहीं गया है।` : ''}`,
        list: V.isGroup() ? rows.map((r) => ({ title: short(r.id), sub: `${r.p}% installed · ${V.fmt.num(r.w)} opened it this week`, icon: 'phone2', tone: r.p < 70 ? 'warn' : 'good' })) : undefined,
        actions: [{ label: 'Open adoption', icon: 'phone2', go: 'parentapp/adoption' }, left ? { label: `Invite ${V.fmt.num(left)} families`, icon: 'send', run: () => { let n = 0; sids.forEach((id) => { n += V.appInvite(id, 1e6); }); V.log(`Family app install link sent to ${n} families from the assistant`, { module: MOD }); V.toast(`Install link sent to **${V.fmt.num(n)} families**`, { tone: 'good' }); if (V.router.current && V.router.current.id === MOD) V.refresh(); } } : null].filter(Boolean),
      };
    } });
  V.ai.intent({ id: 'parentapp-preview', priority: 71,
    match: (t) => {
      const role = /\bteacher app\b/.test(t) ? 'teacher' : /\bdriver app\b/.test(t) ? 'driver' : /\b(family|parent|parents|mobile) app\b|\bapp as (a )?parent\b|\bwhat (do |does )?(the )?parents? see\b/.test(t) ? 'parent' : null;
      if (!role || !/\b(show|open|preview|see|view|demo|dikhao|kholo|what)\b/.test(t)) return null;
      return { role };
    },
    run: (a, t) => {
      const u = ui(); let s = null;
      if (a.role === 'parent') { try { const q = t.replace(/\b(show|open|preview|see|view|demo|me|the|family|parent|parents|mobile|app|as|a|for|of|what|does|do|see)\b/g, ' ').replace(/\s+/g, ' ').trim(); const h = q ? V.ai.findStudents(q) : []; s = h && h[0]; } catch (e) { s = null; } }
      u.role = a.role; u.screen = 'home'; if (s) u.studentId = s.id;
      setTimeout(() => { if (V.router.current && V.router.current.id === MOD && (!V.router.current.sub || V.router.current.sub === 'preview')) V.refresh(); else V.go('parentapp'); }, 60);
      const cur = s || currentStudent();
      if (a.role === 'teacher') return { text: 'Opening the **Teacher app** — mark attendance with one tap per exception and post homework with AI suggestions; parents get the push in seconds.', hi: '**टीचर ऐप** खोल रही हूँ — हाज़िरी एक टैप में और होमवर्क AI सुझाव के साथ; अभिभावकों को सूचना तुरंत मिलती है।' };
      if (a.role === 'driver') return { text: 'Opening the **Driver app** — pre-trip checks, live trip with a push at every stop, and an SOS button that alerts the control room.', hi: '**ड्राइवर ऐप** खोल रही हूँ — यात्रा से पहले जाँच, हर स्टॉप पर अभिभावकों को सूचना और कंट्रोल रूम के लिए SOS बटन।' };
      return { text: cur ? `Opening the **Family app** as ${cur.father}, ${cur.first}’s parent (${V.fmt.cls(cur.grade, cur.section)}) — today’s attendance, the bus, homework and fees, with a Hindi–English assistant.` : 'Opening the **Family app** preview.',
        hi: cur ? `**फ़ैमिली ऐप** ${cur.father} (${cur.first} के अभिभावक) की नज़र से खोल रही हूँ — आज की हाज़िरी, बस, होमवर्क और फ़ीस, साथ में हिंदी-अंग्रेज़ी सहायक।` : '**फ़ैमिली ऐप** का प्रीव्यू खोल रही हूँ।' };
    } });

  /* ------------------------------------------------------------- register */
  V.register({
    id: MOD, title: 'Family app', group: 'engage', order: 4, icon: 'phone2',
    aliases: ['family app', 'parent app', 'parents app', 'mobile app', 'school app', 'teacher app', 'driver app', 'app adoption', 'push notifications', 'push log', 'notifications log', 'abhibhavak app'],
    badge: () => { const T = V.state.kv.paTrip || {}; const n = Object.values(T).filter((x) => x && x.sos).length; return n || null; },
    seed() { if (!V.db.has('pushLog')) seedPush(); },
    render,
    search(q) {
      const s = String(q || '').toLowerCase().trim(); if (s.length < 3) return [];
      const kids = V.db.scope('students', (x) => x.status === 'Active' && x.name.toLowerCase().includes(s)).slice(0, 2).map((x) => ({ title: `${x.name} · Family app`, sub: `See the app as ${x.father} sees it · ${V.fmt.cls(x.grade, x.section)}`, icon: 'phone2', run: () => { const u = ui(); u.studentId = x.id; u.role = 'parent'; u.screen = 'home'; V.go('parentapp'); } }));
      const pl = V.db.scope('pushLog', (p) => p.title.toLowerCase().includes(s)).slice(0, 2).map((p) => ({ title: p.title, sub: `Push · ${p.type} · ${V.fmt.num(p.n)} families · ${V.fmt.rel(p.at)}`, icon: 'bell', run: () => { V.go('parentapp/pushes'); setTimeout(() => viewPush(p), 150); } }));
      return kids.concat(pl);
    },
    quick: [
      { label: 'Preview the parent app', icon: 'phone2', run: () => { ui().role = 'parent'; V.go('parentapp'); } },
      { label: 'Send a push', icon: 'bell', run: () => newPush() },
      { label: 'Invite families to the app', icon: 'send', run: () => inviteAll() },
      { label: 'Push log', icon: 'history', run: () => V.go('parentapp/pushes') },
    ],
  });

  V.css('parentapp', `
.pa-grid { display: grid; grid-template-columns: minmax(400px, 460px) minmax(0, 1fr); gap: 18px; align-items: start; }
@media (max-width: 1180px) { .pa-grid { grid-template-columns: minmax(0, 1fr); } }
.pa-stagep .panel-b { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 20px 16px 16px; background: var(--panel-2); border-radius: inherit; }
.pa-stagep .phone { width: 336px; height: 690px; }
.pa-roles .seg { background: var(--panel); }
.pa-cap { font-size: 12.5px; color: var(--ink-3); text-align: center; max-width: 340px; min-height: 18px; }
.phone .phone-scr { font-size: 13px; color: var(--ink); text-align: left; }
:where(.phone-scr) button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
.pa-sb { height: 46px; flex: none; display: flex; align-items: center; justify-content: space-between; padding: 4px 26px 0 32px; font-size: 13.5px; font-weight: 640; font-variant-numeric: tabular-nums; }
.pa-sb span { display: inline-flex; gap: 6px; align-items: center; }
.pa-sb svg { display: block; }
.pa-ah { flex: none; display: flex; align-items: center; justify-content: space-between; padding: 6px 16px 10px; min-height: 52px; }
.pa-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.pa-brand > i { width: 30px; height: 30px; border-radius: 9px; background: var(--brand); color: #fff; font-style: normal; font-weight: 760; display: grid; place-items: center; font-size: 15px; flex: none; }
.pa-brand.t > i { background: var(--s3); } .pa-brand.d > i { background: var(--ink); color: var(--bg); }
.pa-brand b { display: block; font-size: 14px; font-weight: 680; letter-spacing: -.01em; line-height: 1.15; }
.pa-brand small { display: block; font-size: 11px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }
.phone .pa-bell { position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--panel); display: grid; place-items: center; color: var(--ink-2); }
.pa-bell em { position: absolute; top: 2px; right: 0; min-width: 17px; height: 17px; border-radius: 9px; background: var(--brand); color: #fff; font-size: 10px; font-style: normal; font-weight: 700; display: grid; place-items: center; padding: 0 4px; box-shadow: 0 0 0 2px var(--bg); }
.pa-livepill { display: inline-flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 650; color: var(--good); background: var(--good-soft); padding: 5px 10px 5px 9px; border-radius: 999px; }
.pa-livepill .live-dot { width: 7px; height: 7px; }
.pa-body { flex: 1; min-height: 0; overflow-y: auto; padding: 2px 14px 16px; scrollbar-width: none; position: relative; }
.pa-body::-webkit-scrollbar { display: none; }
.pa-body[data-scr="ai"], .pa-body[data-scr="msg"] { display: flex; flex-direction: column; }
.pa-body[data-scr="ai"] .pa-thread, .pa-body[data-scr="msg"] .pa-thread { flex: 1; min-height: 0; max-height: none; }
.pa-nav { flex: none; display: grid; grid-template-columns: repeat(5, 1fr); padding: 6px 6px 20px; background: var(--panel); box-shadow: 0 -1px 0 var(--line); }
.pa-nav.two { grid-template-columns: 1fr 1fr; }
.phone .pa-nav button { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 0 2px; font-size: 10.5px; color: var(--ink-3); font-weight: 560; }
.phone .pa-nav button.on { color: var(--brand); }
.pa-hello { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin: 2px 2px 12px; }
.pa-hello small { display: block; color: var(--ink-3); font-size: 12px; }
.pa-hello b { display: block; font-size: 22px; font-weight: 680; letter-spacing: -.025em; line-height: 1.15; }
.phone .pa-kids { display: inline-flex; background: var(--panel); border-radius: 999px; padding: 3px; gap: 2px; }
.pa-kids span { padding: 4px 10px; border-radius: 999px; font-size: 11.5px; color: var(--ink-3); font-weight: 600; }
.pa-kids span.on { background: var(--brand); color: #fff; }
.pa-kid { display: flex; align-items: center; gap: 10px; background: var(--panel); border-radius: 18px; padding: 12px; }
.pa-kid .t { flex: 1; min-width: 0; }
.pa-kid b { display: block; font-size: 14px; font-weight: 650; }
.pa-kid small { display: block; color: var(--ink-3); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-st { font-size: 11px; font-weight: 650; padding: 4px 9px; border-radius: 999px; white-space: nowrap; flex: none; }
.pa-st.good { background: var(--good-soft); color: var(--good); } .pa-st.warn { background: var(--warn-soft); color: var(--warn); } .pa-st.bad { background: var(--bad-soft); color: var(--bad); }
.pa-sub { font-size: 11.5px; color: var(--ink-3); margin: 8px 4px 12px; display: flex; align-items: center; gap: 5px; line-height: 1.4; }
.pa-sub svg { color: var(--good); flex: none; }
.pa-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
.phone .pa-tile { background: var(--panel); border-radius: 16px; padding: 11px 12px; text-align: left; display: block; min-width: 0; }
.phone .pa-tile.clk:hover { background: var(--panel-3); }
.pa-tile small { display: block; font-size: 11px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-tile b { display: block; font-size: 20px; font-weight: 680; letter-spacing: -.02em; margin: 3px 0 1px; }
.pa-tile span { display: block; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-tile em { font-style: normal; color: var(--warn); font-weight: 600; }
.pa-fee { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--brand-soft); border-radius: 16px; padding: 12px 12px 12px 14px; }
.pa-fee > div { min-width: 0; }
.pa-fee small { display: block; font-size: 11px; color: var(--brand-ink); font-weight: 600; }
.pa-fee b { display: block; font-size: 20px; font-weight: 700; letter-spacing: -.02em; }
.pa-fee span { display: block; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-fee.ok { background: var(--good-soft); } .pa-fee.ok small, .pa-fee.ok svg { color: var(--good); }
.phone .pa-btn { background: var(--brand); color: #fff; font-weight: 650; font-size: 13px; height: 38px; padding: 0 16px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none; transition: filter .15s, transform .15s; }
.phone .pa-btn:hover { filter: brightness(1.07); } .phone .pa-btn:active { transform: scale(.98); }
.phone .pa-btn.dim { opacity: .45; }
.phone .pa-btn2 { background: var(--panel); color: var(--ink); font-weight: 620; font-size: 12.5px; height: 34px; padding: 0 12px; border-radius: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none; }
.phone .pa-btn2:hover { filter: brightness(.97); }
.phone :is(.pa-circ, .pa-crew, .pa-cl, .pa-sheet) .pa-btn2 { background: var(--panel-3); }
.pa-wide { width: 100%; margin-top: 12px; }
.phone .pa-btn.pa-wide, .phone .pa-btn2.pa-wide { display: flex; }
.pa-sec { display: flex; align-items: baseline; justify-content: space-between; margin: 16px 4px 8px; }
.pa-sec b { font-size: 13px; font-weight: 680; } .pa-sec small { color: var(--ink-3); font-size: 11px; }
.phone .pa-link { color: var(--brand); font-size: 12px; font-weight: 620; display: inline-flex; align-items: center; gap: 4px; }
.pa-hw { display: flex; align-items: center; gap: 10px; background: var(--panel); border-radius: 14px; padding: 10px 12px; margin-bottom: 6px; }
.pa-sj { width: 34px; height: 34px; border-radius: 10px; background: var(--info-soft); color: var(--info); font-size: 11px; font-weight: 700; display: grid; place-items: center; flex: none; }
.pa-hw .t { flex: 1; min-width: 0; } .pa-hw b { display: block; font-size: 12.5px; font-weight: 640; }
.pa-hw small { display: block; font-size: 11.5px; color: var(--ink-2); line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.pa-hw em { font-style: normal; font-size: 11px; color: var(--ink-3); font-weight: 600; flex: none; } .pa-hw em.soon { color: var(--warn); }
.pa-circ { display: flex; align-items: center; gap: 10px; background: var(--panel); border-radius: 16px; padding: 12px; margin-top: 12px; }
.pa-circ > div { flex: 1; min-width: 0; } .pa-circ small { display: block; font-size: 11px; color: var(--ink-3); } .pa-circ b { display: block; font-size: 12.5px; font-weight: 640; line-height: 1.35; }
.pa-empty { color: var(--ink-3); font-size: 12px; padding: 16px 4px; text-align: center; }
.phone .pa-back { display: inline-flex; align-items: center; gap: 2px; color: var(--ink-2); font-size: 12.5px; font-weight: 600; margin: 0 0 8px -4px; }
.pa-bus-h { display: flex; align-items: center; justify-content: space-between; } .pa-bus-h b { font-size: 20px; font-weight: 700; letter-spacing: -.02em; }
.pa-eta { background: var(--panel); border-radius: 18px; padding: 16px; display: flex; align-items: center; gap: 14px; margin: 2px 0 10px; }
.pa-eta b { font-size: 42px; font-weight: 300; letter-spacing: -.045em; line-height: 1; color: var(--brand); font-variant-numeric: tabular-nums; }
.pa-eta span { font-size: 12.5px; color: var(--ink-2); line-height: 1.35; }
.pa-stops { background: var(--panel); border-radius: 18px; padding: 6px 14px; }
.pa-stop { display: flex; align-items: center; gap: 11px; padding: 8px 0; position: relative; font-size: 12.5px; }
.pa-stop i { width: 10px; height: 10px; border-radius: 50%; background: var(--panel); box-shadow: inset 0 0 0 2px var(--ink-4); flex: none; position: relative; z-index: 1; }
.pa-stop:not(:last-child)::before { content: ""; position: absolute; left: 4px; top: 23px; height: calc(100% - 13px); width: 2px; background: var(--line); }
.pa-stop.done i { background: var(--good); box-shadow: none; } .pa-stop.done:not(:last-child)::before { background: var(--good); } .pa-stop.done span { color: var(--ink-3); }
.pa-stop.cur i { background: var(--brand); box-shadow: 0 0 0 4px var(--brand-soft); } .pa-stop.cur span { font-weight: 650; }
.pa-stop.school i { background: var(--ink); box-shadow: none; border-radius: 3px; }
.pa-stop span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-stop em { font-style: normal; color: var(--ink-3); font-size: 11.5px; flex: none; }
.pa-crew { display: flex; align-items: center; gap: 14px; background: var(--panel); border-radius: 16px; padding: 12px 14px; margin-top: 10px; }
.pa-crew > div { flex: 1; min-width: 0; } .pa-crew small { display: block; font-size: 11px; color: var(--ink-3); } .pa-crew b { display: block; font-size: 12.5px; font-weight: 620; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 2px 2px 12px; }
.pa-title b { font-size: 20px; font-weight: 700; letter-spacing: -.02em; } .pa-title small { font-size: 11.5px; color: var(--ink-3); white-space: nowrap; }
.pa-days { display: grid; grid-template-columns: repeat(6, 1fr); gap: 3px; background: var(--panel); border-radius: 14px; padding: 4px; margin-bottom: 10px; }
.phone .pa-days button { height: 30px; border-radius: 10px; font-size: 11.5px; font-weight: 620; color: var(--ink-3); }
.phone .pa-days button.on { background: var(--brand); color: #fff; }
.pa-p { display: flex; align-items: center; gap: 12px; padding: 9px 12px; background: var(--panel); border-radius: 14px; margin-bottom: 6px; }
.pa-p em { font-style: normal; font-size: 11.5px; color: var(--ink-3); width: 36px; flex: none; font-variant-numeric: tabular-nums; }
.pa-p .t { flex: 1; min-width: 0; } .pa-p b { display: block; font-size: 13px; font-weight: 640; } .pa-p small { display: block; font-size: 11px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-p.now { box-shadow: inset 3px 0 0 var(--brand); }
.pa-score, .pa-trip-top { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 4px; }
.pa-score > div, .pa-trip-top > div { background: var(--panel); border-radius: 14px; padding: 10px; min-width: 0; }
.pa-score b, .pa-trip-top b { display: block; font-size: 19px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; } .pa-score b.up { color: var(--good); } .pa-score b.dn { color: var(--bad); }
.pa-score small, .pa-trip-top small { display: block; font-size: 10.5px; color: var(--ink-3); }
.pa-trip-top { margin-bottom: 10px; }
.pa-mk { display: grid; grid-template-columns: 96px 1fr 24px 22px; align-items: center; gap: 8px; padding: 5px 2px; font-size: 12px; }
.pa-mk span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink-2); }
.pa-mk b { text-align: right; font-weight: 650; font-variant-numeric: tabular-nums; } .pa-mk em { font-style: normal; font-size: 10.5px; color: var(--ink-3); }
.pa-bar { height: 7px; border-radius: 4px; background: var(--panel-3); overflow: hidden; } .pa-bar i { display: block; height: 100%; border-radius: 4px; }
.pa-seg { display: grid; grid-template-columns: 1fr 1fr; background: var(--panel); border-radius: 12px; padding: 3px; margin-bottom: 10px; flex: none; }
.phone .pa-seg button { height: 30px; border-radius: 9px; font-size: 12px; font-weight: 620; color: var(--ink-3); }
.phone .pa-seg button.on { background: var(--panel-3); color: var(--ink); }
.pa-thread-h { display: flex; align-items: center; gap: 9px; margin-bottom: 6px; flex: none; }
.pa-thread-h b { display: block; font-size: 13px; font-weight: 650; } .pa-thread-h small { display: block; font-size: 10.5px; color: var(--ink-3); }
.pa-thread { display: flex; flex-direction: column; gap: 6px; max-height: 360px; overflow-y: auto; padding: 4px 0 8px; scrollbar-width: none; }
.pa-thread::-webkit-scrollbar { display: none; }
.pa-b { max-width: 86%; background: var(--panel); border-radius: 16px 16px 16px 5px; padding: 8px 11px; font-size: 12.5px; line-height: 1.45; align-self: flex-start; white-space: pre-wrap; overflow-wrap: anywhere; }
.pa-b.mine { align-self: flex-end; background: var(--brand); color: #fff; border-radius: 16px 16px 5px 16px; }
.pa-b time { display: block; font-size: 10px; opacity: .6; margin-top: 3px; }
.pa-b.mine time { text-align: right; opacity: .75; }
.pa-compose { display: flex; gap: 6px; align-items: center; padding-top: 8px; flex: none; }
.pa-in { flex: 1; min-width: 0; height: 38px; border-radius: 19px; background: var(--panel); padding: 0 14px; font-size: 12.5px; color: var(--ink); border: 0; outline: none; font-family: inherit; }
.pa-in:focus { box-shadow: 0 0 0 2px var(--brand-soft); }
.pa-ta { display: block; height: auto; border-radius: 14px; padding: 10px 12px; resize: none; width: 100%; line-height: 1.45; }
.phone .pa-send, .phone .pa-mic { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; flex: none; }
.phone .pa-send { background: var(--brand); color: #fff; } .phone .pa-mic { background: var(--panel); color: var(--ink-2); }
.pa-circs { display: flex; flex-direction: column; gap: 6px; }
.pa-cl { display: flex; align-items: center; gap: 10px; background: var(--panel); border-radius: 14px; padding: 10px 12px; }
.pa-cl .t { flex: 1; min-width: 0; } .pa-cl small { display: block; font-size: 10.5px; color: var(--ink-3); } .pa-cl b { display: block; font-size: 12.5px; font-weight: 620; line-height: 1.35; }
.phone .pa-chip { display: flex; margin-top: 8px; background: var(--brand-soft); color: var(--brand-ink); font-size: 11.5px; font-weight: 650; border-radius: 999px; padding: 5px 11px; width: fit-content; }
.pa-sugs { display: flex; gap: 6px; overflow-x: auto; padding: 6px 0 2px; scrollbar-width: none; flex: none; }
.pa-sugs::-webkit-scrollbar { display: none; }
.phone .pa-sugs button { flex: none; background: var(--panel); border-radius: 999px; padding: 6px 11px; font-size: 11.5px; color: var(--ink-2); font-weight: 560; white-space: nowrap; }
.pa-att-sum { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.pa-att-sum span { background: var(--panel); border-radius: 12px; padding: 8px 10px; font-size: 11px; color: var(--ink-3); }
.pa-att-sum b { display: block; font-size: 18px; font-weight: 700; color: var(--ink); }
.pa-att-sum .good b { color: var(--good); } .pa-att-sum .bad b { color: var(--bad); } .pa-att-sum .warn b { color: var(--warn); }
.pa-roll { background: var(--panel); border-radius: 16px; padding: 2px 10px; }
.pa-rl { display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px; }
.pa-rl + .pa-rl { box-shadow: 0 -1px 0 var(--line); }
.pa-rl em { font-style: normal; width: 20px; color: var(--ink-3); font-size: 11px; font-variant-numeric: tabular-nums; flex: none; } .pa-rl span { flex: 1; min-width: 0; }
.pa-pal { display: flex; gap: 3px; flex: none; }
.phone .pa-pal button { width: 28px; height: 26px; border-radius: 8px; font-size: 11px; font-weight: 700; color: var(--ink-3); background: var(--panel-2); transition: background .12s, color .12s; }
.phone .pa-pal button.on.P { background: var(--good-soft); color: var(--good); }
.phone .pa-pal button.on.A { background: var(--bad); color: #fff; }
.phone .pa-pal button.on.L { background: var(--warn-soft); color: var(--warn); }
.pa-stick { position: sticky; bottom: -16px; padding: 10px 0 16px; margin-bottom: -16px; background: var(--bg); }
.pa-stick .pa-wide { margin-top: 0; }
.pa-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.phone .pa-chips button { background: var(--panel); border-radius: 999px; padding: 6px 11px; font-size: 11.5px; font-weight: 580; color: var(--ink-2); }
.phone .pa-chips button.on { background: var(--ink); color: var(--bg); }
.pa-l { font-size: 11px; font-weight: 650; color: var(--ink-3); margin: 14px 2px 6px; }
.pa-route { background: var(--panel); border-radius: 16px; padding: 12px 14px; }
.pa-route b { display: block; font-size: 16px; font-weight: 700; } .pa-route span { display: block; font-size: 11.5px; color: var(--ink-2); margin-top: 2px; }
.pa-checks { display: flex; flex-direction: column; gap: 6px; }
.pa-checks.shake { animation: pa-shake .4s; }
.phone .pa-ck { display: flex; align-items: center; gap: 10px; background: var(--panel); border-radius: 12px; padding: 10px 12px; font-size: 12.5px; text-align: left; color: var(--ink-2); }
.pa-ck i { width: 20px; height: 20px; border-radius: 6px; box-shadow: inset 0 0 0 1.5px var(--ink-4); display: grid; place-items: center; color: transparent; flex: none; transition: background .15s; }
.pa-ck.on i { background: var(--good); box-shadow: none; color: #fff; } .phone .pa-ck.on { color: var(--ink); }
.pa-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 10px; }
.phone .pa-row2 > button { height: 38px; }
.phone .pa-sos { width: 100%; height: 48px; border-radius: 14px; background: var(--bad); color: #fff; font-weight: 760; font-size: 14px; letter-spacing: .06em; margin-top: 10px; display: flex; align-items: center; justify-content: center; gap: 8px; }
.pa-sos-on { text-align: center; background: var(--bad-soft); border-radius: 18px; padding: 20px 14px; }
.pa-sos-ring { width: 64px; height: 64px; border-radius: 50%; background: var(--bad); color: #fff; display: grid; place-items: center; margin: 0 auto 10px; animation: pa-pulse 1.4s infinite; }
.pa-sos-on b { display: block; font-size: 18px; font-weight: 700; color: var(--bad); } .pa-sos-on small { display: block; font-size: 11.5px; color: var(--ink-2); margin-top: 4px; line-height: 1.4; }
.pa-nl { display: flex; flex-direction: column; gap: 6px; }
.pa-n { display: flex; gap: 10px; align-items: flex-start; background: var(--panel); border-radius: 14px; padding: 10px 12px; }
.pa-n > span { width: 30px; height: 30px; border-radius: 9px; background: var(--panel-3); display: grid; place-items: center; color: var(--ink-2); flex: none; }
.pa-n.warn > span { background: var(--warn-soft); color: var(--warn); } .pa-n.bad > span { background: var(--bad-soft); color: var(--bad); }
.pa-n .t { flex: 1; min-width: 0; } .pa-n b { display: block; font-size: 12.5px; font-weight: 640; } .pa-n small { display: block; font-size: 11.5px; color: var(--ink-2); line-height: 1.35; }
.pa-n em { font-style: normal; font-size: 10.5px; color: var(--ink-3); flex: none; white-space: nowrap; }
.pa-banner { position: absolute; top: 58px; left: 22px; right: 22px; z-index: 5; display: flex; gap: 10px; align-items: center; background: var(--panel); border-radius: 18px; padding: 10px 12px; box-shadow: var(--shadow-2); transform: translateY(-14px); opacity: 0; transition: transform .35s var(--ease-out), opacity .25s; text-align: left; }
.pa-banner.in { transform: none; opacity: 1; }
.pa-banner > span { width: 30px; height: 30px; border-radius: 9px; background: var(--brand); color: #fff; display: grid; place-items: center; flex: none; }
.pa-banner > div { flex: 1; min-width: 0; } .pa-banner b { display: block; font-size: 12.5px; font-weight: 650; } .pa-banner small { display: block; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pa-banner em { font-style: normal; font-size: 10.5px; color: var(--ink-3); align-self: flex-start; }
.pa-sheet-wrap { position: absolute; inset: 0; z-index: 6; }
.pa-sheet-bg { position: absolute; inset: 0; background: rgba(0, 0, 0, .38); opacity: 0; transition: opacity .22s; }
.pa-sheet { position: absolute; left: 0; right: 0; bottom: 0; background: var(--panel); border-radius: 24px 24px 0 0; padding: 8px 16px 24px; transform: translateY(100%); transition: transform .3s var(--ease-out); }
.pa-sheet-wrap.in .pa-sheet-bg { opacity: 1; } .pa-sheet-wrap.in .pa-sheet { transform: none; }
.pa-grab { display: block; width: 38px; height: 4px; border-radius: 2px; background: var(--ink-4); margin: 2px auto 14px; }
.pa-sh-h b { display: block; font-size: 16px; font-weight: 700; } .pa-sh-h small { display: block; font-size: 11.5px; color: var(--ink-3); margin-top: 1px; }
.pa-opts { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
.phone .pa-opt { display: flex; justify-content: space-between; align-items: center; padding: 11px 12px; border-radius: 12px; background: var(--panel-2); font-size: 12.5px; color: var(--ink-2); }
.pa-opt b { color: var(--ink); font-size: 14px; } .phone .pa-opt.on { box-shadow: inset 0 0 0 2px var(--brand); background: var(--brand-soft); }
.pa-sheet .pa-l { margin-top: 14px; }
.pa-modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.phone .pa-mode { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 4px; border-radius: 12px; background: var(--panel-2); font-size: 11px; color: var(--ink-2); font-weight: 580; }
.phone .pa-mode.on { box-shadow: inset 0 0 0 2px var(--brand); color: var(--ink); }
.pa-sheet .pa-in { width: 100%; margin-top: 8px; background: var(--panel-2); }
.phone .pa-pay { width: 100%; height: 46px; border-radius: 14px; background: var(--brand); color: #fff; font-weight: 680; font-size: 14px; margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 7px; }
.pa-fine { display: block; text-align: center; font-size: 10.5px; color: var(--ink-3); margin-top: 8px; }
.pa-proc, .pa-done { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 14px 0 4px; gap: 4px; }
.pa-proc b, .pa-done > b { font-size: 17px; font-weight: 700; } .pa-proc small, .pa-done > small { font-size: 11.5px; color: var(--ink-3); }
.pa-spin { width: 42px; height: 42px; border-radius: 50%; border: 3px solid var(--panel-3); border-top-color: var(--brand); animation: pa-rot .8s linear infinite; margin-bottom: 10px; }
.pa-tick { width: 56px; height: 56px; border-radius: 50%; background: var(--good); color: #fff; display: grid; place-items: center; margin-bottom: 8px; animation: pa-pop .45s var(--ease-out); }
.pa-rc { display: grid; grid-template-columns: auto 1fr; gap: 5px 14px; background: var(--panel-2); border-radius: 12px; padding: 10px 14px; margin-top: 12px; width: 100%; font-size: 12px; text-align: left; }
.pa-rc span { color: var(--ink-3); } .pa-rc b { text-align: right; font-weight: 650; font-variant-numeric: tabular-nums; }
.pa-done .pa-row2 { width: 100%; }
.pa-find { display: flex; align-items: center; gap: 8px; background: var(--panel-2); border-radius: 12px; padding: 0 4px 0 12px; color: var(--ink-3); }
.pa-find .inp { flex: 1; min-width: 0; background: transparent; border: 0; box-shadow: none; height: 40px; padding: 0; }
.pa-res { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; } .pa-res:empty { display: none; }
.pa-res button { display: flex; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 10px; text-align: left; font-size: 13px; background: none; border: 0; cursor: pointer; color: var(--ink); }
.pa-res button:hover { background: var(--panel-2); } .pa-res small { color: var(--ink-3); white-space: nowrap; }
.pa-famc { margin-top: 16px; }
.pa-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; margin-top: 14px; }
.pa-facts small { display: block; font-size: 11.5px; color: var(--ink-3); } .pa-facts b { display: block; font-size: 13px; font-weight: 600; margin-top: 3px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-sibs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.pa-fl { display: block; font-size: 12px; font-weight: 560; color: var(--ink-3); margin-bottom: 6px; }
#pa-side .sel { width: 100%; }
.pa-note { font-size: 12px; color: var(--ink-3); margin-top: 14px; line-height: 1.5; }
.pa-red { color: var(--bad); }
.pa-warn { color: var(--warn); font-weight: 600; }
.pa-feed { display: flex; flex-direction: column; }
.pa-fi { display: flex; align-items: center; gap: 10px; padding: 9px 0; animation: pa-in .35s var(--ease-out) both; }
.pa-fi + .pa-fi { box-shadow: 0 -1px 0 var(--line); }
.pa-fi .t { flex: 1; min-width: 0; } .pa-fi b { display: block; font-size: 12.5px; font-weight: 600; } .pa-fi small { display: block; font-size: 11.5px; color: var(--ink-3); }
.pa-fi > em { font-style: normal; text-align: right; font-size: 12.5px; font-weight: 640; font-variant-numeric: tabular-nums; flex: none; }
.pa-fi > em small { font-weight: 400; font-size: 11px; }
.pa-fi .ico, .pa-rule .ico, .pa-pn .ico { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; flex: none; background: var(--panel-2); color: var(--ink-2); }
.pa-pn { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pa-asks { display: flex; flex-direction: column; }
.pa-aq { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 0; background: none; border: 0; cursor: pointer; text-align: left; font-size: 13px; color: var(--ink); }
.pa-aq + .pa-aq { box-shadow: 0 -1px 0 var(--line); }
.pa-aq:hover span { color: var(--brand); }
.pa-aq b { font-weight: 640; font-variant-numeric: tabular-nums; }
.pa-rule { display: flex; align-items: flex-start; gap: 12px; padding: 13px 0; }
.pa-rule + .pa-rule { box-shadow: 0 -1px 0 var(--line); }
.pa-rule .t { flex: 1; min-width: 0; } .pa-rule b { font-size: 13.5px; font-weight: 640; }
.pa-rule p { font-size: 12.5px; color: var(--ink-2); margin: 2px 0 4px; line-height: 1.45; } .pa-rule p em { font-style: normal; color: var(--brand-ink); font-weight: 600; }
.pa-rule small { font-size: 11.5px; color: var(--ink-3); }
.pa-rule > .row { flex: none; align-items: center; padding-top: 2px; }
.pa-rule.off .t, .pa-rule.off .ico { opacity: .5; }
.pa-lock { background: var(--panel-2); border-radius: 20px; padding: 16px 18px 20px; margin-bottom: 16px; text-align: center; }
.pa-lock > small { display: block; font-size: 26px; font-weight: 300; letter-spacing: -.03em; color: var(--ink); margin-bottom: 12px; }
.pa-lock .pa-banner { position: static; transform: none; opacity: 1; }
@keyframes pa-pulse { 0% { box-shadow: 0 0 0 0 rgba(220, 50, 40, .45); } 100% { box-shadow: 0 0 0 20px rgba(220, 50, 40, 0); } }
@keyframes pa-rot { to { transform: rotate(360deg); } }
@keyframes pa-pop { 0% { transform: scale(.4); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
@keyframes pa-shake { 0%, 100% { transform: none; } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
@keyframes pa-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
`);
})();

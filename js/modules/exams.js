/* Examinations — the CBSE exam cycle for every campus: term calendar and date sheets, AI invigilation roster and
   seating, marks entry (validation, voice fill, moderation, lock), results analytics, AI report-card remarks with a
   printable Holistic Progress Card (NEP 2020 / PARAKH), an AI question-paper generator on a seeded NCERT bank, and
   Class 10/12 LOC readiness. Marks are derived deterministically from each student's profile; only overrides persist:
   kv exMarks (edited marks), exLock (lock / unlock), exRoster (roster publish + swaps), exRemarks (remark state + edits),
   exRemedial, exMsg, exLocFix, exNudge, exAuto; collection qPapers (saved papers as parameters, never full text).
   Exposes V.examResult(termId, student, subject), V.examTerms, V.examSubjectsOf(student). */
(function () {
  'use strict';
  const V = window.V;
  const kvo = (n) => V.kv(n, {});
  const short = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/, '');
  const sname = (id) => (V.schoolOf(id) ? V.schoolOf(id).short : '');
  const firstName = (s) => s.first || String(s.name).split(' ')[0];
  const cap = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
  const T0 = V.today;
  const TODAY = V.iso(T0);
  const SY = V.sessionStart.getFullYear();
  const SESSION = `${SY}–${String(SY + 1).slice(2)}`;
  const BOARD = new Set(['10', '12']);
  const TEACH = ['PRT', 'TGT', 'PGT'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const exGrade = (g) => V.gradeIndex(g) >= 3;
  const senior = (g) => V.gradeIndex(g) >= 13;
  const pctS = (v) => (v == null || isNaN(v) ? '—' : `${Math.round(v)}%`);
  const dLabel = (d) => `${DOW[d.getDay()]} ${d.getDate()} ${V.MONTHS[d.getMonth()]}`;
  const isoLabel = (iso) => dLabel(V.parseISO(iso));
  const toneOf = (p) => (p == null ? 'neutral' : p >= 75 ? 'good' : p >= 50 ? 'info' : p >= 33 ? 'warn' : 'bad');
  const GRADES8 = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D', 'E'];
  const GCOL = { A1: 'var(--s3)', A2: 'var(--s1)', B1: 'var(--s2)', B2: 'var(--s5)', C1: 'var(--s4)', C2: 'var(--s6)', D: 'var(--s7)', E: 'var(--s8)' };

  /* ================================================================ terms & dates */
  const noSun = (d) => (d.getDay() === 0 ? V.addDays(d, 1) : d);
  const work = (from, n) => { let d = noSun(new Date(from.getFullYear(), from.getMonth(), from.getDate())); for (let k = 0; k < n; k++) d = noSun(V.addDays(d, 1)); return d; };
  const later = (a, b) => (a > b ? a : b);
  const TERMS = [
    { id: 'pt1', name: 'Periodic Test 1', short: 'PT-1', kind: 'pt', from: new Date(SY, 6, 13), who: 'all' },
    { id: 'hy', name: 'Half-Yearly Examination', short: 'Half-Yearly', kind: 'term', from: new Date(SY, 8, 14), who: 'all' },
    { id: 'pt2', name: 'Periodic Test 2', short: 'PT-2', kind: 'pt', from: new Date(SY, 10, 16), who: 'all' },
    { id: 'pb1', name: 'Pre-Board I', short: 'Pre-Board I', kind: 'board', from: V.addDays(T0, -4), who: 'board' },
    { id: 'pb2', name: 'Pre-Board II', short: 'Pre-Board II', kind: 'board', from: later(new Date(SY + 1, 0, 11), V.addDays(T0, 28)), who: 'board' },
    { id: 'annual', name: 'Annual Examination', short: 'Annual', kind: 'term', from: later(new Date(SY + 1, 1, 23), V.addDays(T0, 70)), who: 'rest' },
  ];
  const TM = Object.fromEntries(TERMS.map((t) => [t.id, t]));
  V.examTerms = TERMS;

  /* ============================================================ subjects & marks */
  const SUBJ = {
    Primary: ['English', 'Mathematics', 'Hindi', 'EVS', 'Computer'],
    Middle: ['English', 'Mathematics', 'Hindi', 'Science', 'Social Science', 'Sanskrit', 'Computer'],
    Secondary: ['English', 'Mathematics', 'Hindi', 'Science', 'Social Science', 'Information Technology'],
  };
  const STREAMS = {
    'Science (PCM)': ['English', 'Physics', 'Chemistry', 'Mathematics', 'Computer Science'],
    'Science (PCB)': ['English', 'Physics', 'Chemistry', 'Biology', 'Physical Education'],
    Commerce: ['English', 'Accountancy', 'Business Studies', 'Economics', 'Mathematics'],
    Humanities: ['English', 'History', 'Political Science', 'Economics', 'Psychology'],
  };
  // exam-day slots for Classes 11–12: no student sits two papers in one slot
  const SLOTS = [['English'], ['Physics', 'Accountancy', 'History'], ['Chemistry', 'Business Studies', 'Political Science'], ['Mathematics', 'Biology', 'Psychology'], ['Computer Science', 'Physical Education', 'Economics']];
  const PTSKIP = new Set(['Computer', 'Information Technology', 'Sanskrit']);
  const PRACT = new Set(['Physics', 'Chemistry', 'Biology', 'Computer Science', 'Physical Education', 'Psychology']);
  const slotIdx = (subj) => SLOTS.findIndex((x) => x.includes(subj));
  const examSubjects = (g) => (!exGrade(g) ? [] : senior(g) ? SLOTS.flat() : SUBJ[V.gradeBand(g)] || []);
  const subjOf = (s) => (!exGrade(s.grade) ? [] : senior(s.grade) ? STREAMS[s.stream] || STREAMS['Science (PCM)'] : SUBJ[V.gradeBand(s.grade)] || []);
  const takes = (s, subj) => subjOf(s).includes(subj);
  V.examSubjectsOf = subjOf;
  const inTerm = (t, g) => exGrade(g) && (t.who === 'all' || (t.who === 'board' ? BOARD.has(g) : !BOARD.has(g)));
  const termGrades = (t, sc) => sc.grades.filter((g) => inTerm(t, g));
  const termSubjects = (t, g) => (inTerm(t, g) ? examSubjects(g).filter((x) => t.kind !== 'pt' || !PTSKIP.has(x)) : []);
  const PB1X = { English: -4, Hindi: -2, Mathematics: 0, 'Social Science': 3, 'Information Technology': 6, Science: 8 };
  const PB1XII = [-4, 0, 8, -2, 3]; // by slot: English · Physics/Accountancy/History · Chemistry/BST/Pol Sci · Maths/Biology/Psychology · CS/PE/Economics
  const dateC = new Map();
  function paperDate(t, g, subj) {
    const k = `${t.id}|${g}|${subj}`; if (dateC.has(k)) return dateC.get(k);
    let d = null; const ts = termSubjects(t, g);
    if (ts.includes(subj)) {
      if (t.id === 'pb1') { const off = senior(g) ? PB1XII[slotIdx(subj)] : PB1X[subj]; d = off == null ? null : noSun(V.addDays(T0, off)); }
      else { const i = senior(g) ? slotIdx(subj) : ts.indexOf(subj); d = work(t.from, t.kind === 'pt' ? i : i * 2); }
    }
    dateC.set(k, d); return d;
  }
  const paperTime = (t) => (t.kind === 'pt' ? '08:00–09:30' : '09:30–12:30');
  const spanC = {};
  function span(t) {
    if (spanC[t.id]) return spanC[t.id];
    let a = null, b = null;
    V.GRADES.filter((g) => inTerm(t, g)).forEach((g) => termSubjects(t, g).forEach((x) => { const d = paperDate(t, g, x); if (!d) return; if (!a || d < a) a = d; if (!b || d > b) b = d; }));
    return (spanC[t.id] = { from: a || t.from, to: b || t.from });
  }
  function statusOf(t) { const s = span(t); if (V.iso(s.to) < TODAY) return 'done'; if (V.iso(s.from) > TODAY) return 'upcoming'; return 'live'; }
  const liveTerm = () => TERMS.find((t) => statusOf(t) === 'live') || TERMS.find((t) => statusOf(t) === 'upcoming') || TERMS[TERMS.length - 1];
  const lastDone = () => [...TERMS].reverse().find((t) => statusOf(t) === 'done' && t.who === 'all') || TM.pt2;

  function maxOf(t, g, subj) {
    if (t.kind === 'pt') return { th: 40, pr: 0, ia: 0, tot: 40 };
    if (subj === 'Information Technology') return { th: 50, pr: 50, ia: 0, tot: 100 };
    if (senior(g) && PRACT.has(subj)) return { th: 70, pr: 30, ia: 0, tot: 100 };
    return { th: 80, pr: 0, ia: 20, tot: 100 };
  }
  const SHIFT = { pt1: (s) => -s.trend * 1.2, hy: () => 0, pt2: (s) => s.trend * 1.2, pb1: (s) => s.trend * 1.6 - 4, pb2: (s) => s.trend * 2 - 2, annual: (s) => s.trend * 2 };
  const baseC = new Map();
  function base(s, subj) {
    let m = baseC.get(s.id);
    if (!m) { m = {}; (V.studentMarks ? V.studentMarks(s) : []).forEach((x) => { m[x.sub] = x.v; }); baseC.set(s.id, m); }
    if (m[subj] == null) { const r = V.seeded(V.hash(s.id + '|' + subj)); m[subj] = Math.round(V.clamp(s.score + r.gauss(0, 8), 25, 100)); }
    return m[subj];
  }
  function derived(t, s, subj) {
    const mx = maxOf(t, s.grade, subj); const r = V.seeded(V.hash(`${t.id}|${s.id}|${subj}`));
    const p = V.clamp(base(s, subj) + SHIFT[t.id](s) + r.gauss(0, 5), 6, 99);
    const part = (extra, max) => (max ? Math.round((V.clamp(p + extra + r.gauss(0, 6), 20, 100) / 100) * max) : 0);
    const pr = part(9, mx.pr), ia = part(7, mx.ia);
    const th = r.chance(0.012) ? 'AB' : V.clamp(Math.round((p / 100) * mx.tot - pr - ia), 0, mx.th);
    return { th, pr, ia };
  }
  function calc(t, g, subj, m) {
    const mx = maxOf(t, g, subj); const ab = m.th === 'AB';
    const tot = (ab ? 0 : +m.th || 0) + (+m.pr || 0) + (+m.ia || 0); const pct = (tot / mx.tot) * 100;
    return { th: m.th, pr: m.pr, ia: m.ia, ab, tot, max: mx.tot, pct, grade: ab ? 'AB' : V.cbseGrade(pct) };
  }
  const lkey = (tid, sid, g, sec, subj) => `${tid}|${sid}|${g}|${sec}|${subj}`;
  /** 'na' not examined · 'soon' paper not yet held · 'pending' held, marks not entered · 'open' entered, editable · 'locked' */
  function entry(t, sid, g, sec, subj) {
    const d = paperDate(t, g, subj); if (!d) return 'na'; if (V.iso(d) >= TODAY) return 'soon';
    const k = lkey(t.id, sid, g, sec, subj); const L = kvo('exLock')[k];
    if (L === 1) return 'locked'; if (L === 0) return 'open';
    if (statusOf(t) === 'done' || V.daysBetween(d, T0) >= 3) return 'locked';
    return V.hash(k) % 5 < 2 ? 'pending' : 'open';
  }
  const rC = new Map();
  let ver = 0;
  const bust = () => { rC.clear(); ver++; };
  function result(t, s, subj) {
    const ck = `${t.id}|${s.id}|${subj}`; if (rC.has(ck)) return rC.get(ck);
    let out = null;
    if (takes(s, subj)) {
      const st = entry(t, s.schoolId, s.grade, s.section, subj);
      if (st !== 'na' && st !== 'soon') { const o = kvo('exMarks')[ck]; const m = o || (st === 'pending' ? null : derived(t, s, subj)); if (m) out = calc(t, s.grade, subj, m); }
    }
    rC.set(ck, out); return out;
  }
  V.examResult = (tid, s, subj) => (TM[tid] ? result(TM[tid], s, subj) : null);
  function overall(t, s) { const rs = subjOf(s).map((x) => result(t, s, x)).filter((r) => r && !r.ab); return rs.length ? V.avg(rs, (r) => r.pct) : null; }
  function stats(vals) {
    const v = vals.filter((x) => x != null && !isNaN(x)).sort((a, b) => a - b); if (!v.length) return null;
    const mean = V.avg(v); const med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return { n: v.length, mean, med, sd: Math.sqrt(V.avg(v, (x) => (x - mean) ** 2)), max: v[v.length - 1], min: v[0], pass: v.filter((x) => x >= 33).length / v.length };
  }
  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const scopeStudents = () => V.db.scope('students', (s) => s.status === 'Active' && exGrade(s.grade));

  /* ================================================================ teachers */
  const ttC = new Map();
  function teacherOf(sid, g, sec, subj) {
    const k = `${sid}|${g}|${sec}`; let m = ttC.get(k);
    if (!m) {
      m = {};
      try { const tt = V.timetableOf && V.timetableOf(sid, g, sec); (tt ? tt.days : []).forEach((d) => d.periods.forEach((p) => { if (p.teacherId && !m[p.subject]) m[p.subject] = p.teacherId; })); } catch (e) { /* timetable module unavailable */ }
      ttC.set(k, m);
    }
    let id = m[subj];
    if (!id) { const pool = V.db.where('staff', (x) => x.schoolId === sid && TEACH.includes(x.role) && x.subject === subj); if (pool.length) id = pool[V.hash(k + subj) % pool.length].id; }
    return id ? V.db.get('staff', id) : null;
  }

  /* ============================================================== pending marks */
  function pendingList(ids) {
    const out = [];
    ids.forEach((sid) => {
      const sc = V.schoolOf(sid);
      TERMS.filter((t) => statusOf(t) !== 'upcoming').forEach((t) => termGrades(t, sc).forEach((g) => termSubjects(t, g).forEach((subj) => {
        const d = paperDate(t, g, subj); if (!d || V.iso(d) >= TODAY || V.daysBetween(d, T0) >= 3) return;
        'ABCDE'.slice(0, sc.sections).split('').forEach((sec) => {
          if (entry(t, sid, g, sec, subj) !== 'pending') return;
          const studs = V.studentsOf(sid, g, sec).filter((s) => takes(s, subj)); if (!studs.length) return;
          const got = studs.filter((s) => kvo('exMarks')[`${t.id}|${s.id}|${subj}`]).length;
          out.push({ t, sid, g, sec, subj, d, n: studs.length, got, teacher: teacherOf(sid, g, sec, subj) });
        });
      })));
    });
    return out;
  }

  /* ========================================================= invigilation & seats */
  const FAMX = { Science: ['Physics', 'Chemistry', 'Biology'], 'Social Science': ['History', 'Geography', 'Political Science', 'Economics'], Computer: ['Computer Science'], 'Information Technology': ['Computer Science'], Hindi: ['Sanskrit'], Sanskrit: ['Hindi'], EVS: ['Science', 'Biology'] };
  const ownSubj = (t, subs) => subs.some((x) => x === t.subject || (FAMX[x] || []).includes(t.subject));
  const daysC = new Map();
  function examDays(sid, t) {
    const k = sid + '|' + t.id; if (daysC.has(k)) return daysC.get(k);
    const sc = V.schoolOf(sid); const set = new Set();
    termGrades(t, sc).forEach((g) => termSubjects(t, g).forEach((x) => { const d = paperDate(t, g, x); if (d) set.add(V.iso(d)); }));
    const out = [...set].sort(); daysC.set(k, out); return out;
  }
  function papersOn(sid, t, iso) {
    const sc = V.schoolOf(sid); const out = [];
    termGrades(t, sc).forEach((g) => {
      const subs = termSubjects(t, g).filter((x) => { const d = paperDate(t, g, x); return d && V.iso(d) === iso; });
      if (!subs.length) return;
      const studs = V.studentsOf(sid, g).filter((s) => subs.some((x) => takes(s, x)));
      if (studs.length) out.push({ g, subs, students: V.sortBy(studs, (s) => s.section + String(s.roll).padStart(3, '0')) });
    });
    return out;
  }
  const CAP = 30, COLS = 6, ROWS = 5;
  const roomName = (i) => `Room ${100 * (1 + Math.floor(i / 8)) + (i % 8) + 1}`;
  function seating(papers, pt) {
    if (!papers.length) return [];
    if (pt) {
      const rooms = [];
      papers.forEach((p) => { const by = V.groupBy(p.students, (s) => s.section); Object.keys(by).sort().forEach((sec) => { const lab = V.fmt.cls(p.g, sec); rooms.push({ name: `${lab} classroom`, seats: by[sec].map((s, i) => ({ s, g: p.g, k: 0, col: i % COLS, row: Math.floor(i / COLS) })), groups: [lab], subs: p.subs, need: 1 }); }); });
      return rooms;
    }
    const groups = papers.length > 1 ? papers.map((p) => ({ label: `Class ${p.g}`, list: p.students.slice(), g: p.g })) : Object.entries(V.groupBy(papers[0].students, (s) => s.section)).sort().map(([sec, list]) => ({ label: V.fmt.cls(papers[0].g, sec), list: list.slice(), g: papers[0].g }));
    const total = V.sum(groups, (x) => x.list.length); const rooms = [];
    for (let r = 0; r < Math.ceil(total / CAP); r++) {
      const seats = [];
      for (let c = 0; c < COLS; c++) {
        let gi = c % groups.length; if (!groups[gi].list.length) gi = groups.findIndex((x) => x.list.length); if (gi < 0) break;
        for (let rr = 0; rr < ROWS; rr++) { if (!groups[gi].list.length) { gi = groups.findIndex((x) => x.list.length); if (gi < 0) break; } seats.push({ s: groups[gi].list.shift(), g: groups[gi].g, k: gi, col: c, row: rr }); }
      }
      rooms.push({ name: roomName(r), seats, groups: [...new Set(seats.map((x) => groups[x.k].label))], subs: [...new Set(papers.flatMap((p) => p.subs))], need: 2 });
    }
    return rooms;
  }
  function roster(sid, t, iso) {
    const papers = papersOn(sid, t, iso); const rooms = seating(papers, t.kind === 'pt');
    const subs = [...new Set(papers.flatMap((p) => p.subs))];
    const days = examDays(sid, t); const di = Math.max(0, days.indexOf(iso));
    const st = kvo('exRoster')[`${sid}|${iso}`] || {};
    const away = (x) => iso === TODAY && x.today !== 'P';
    const all = V.db.where('staff', (x) => x.schoolId === sid && TEACH.includes(x.role));
    const pool = V.sortBy(all.filter((x) => !away(x) && !ownSubj(x, subs)), (x) => V.hash(x.id + '|inv|' + (st.seed || 0)));
    const need = V.sum(rooms, (r) => r.need); let k = pool.length ? (di * need) % pool.length : 0;
    rooms.forEach((r, ri) => { r.inv = []; for (let j = 0; j < r.need && pool.length; j++) { const sw = st.sw && st.sw[`${ri}|${j}`]; r.inv.push((sw && V.db.get('staff', sw)) || pool[k++ % pool.length]); } });
    return { papers, rooms, subs, pool, need, st, own: all.filter((x) => ownSubj(x, subs)).length, away: all.filter(away).length, cands: V.sum(papers, (p) => p.students.length) };
  }
  function duties(sid, t) { const c = {}; examDays(sid, t).forEach((iso) => roster(sid, t, iso).rooms.forEach((r) => r.inv.forEach((x) => { c[x.id] = (c[x.id] || 0) + 1; }))); return c; }

  /* ===================================================================== LOC */
  const C12 = { English: '301', Physics: '042', Chemistry: '043', Mathematics: '041', Biology: '044', 'Computer Science': '083', Accountancy: '055', 'Business Studies': '054', Economics: '030', History: '027', 'Political Science': '028', Psychology: '037', 'Physical Education': '048' };
  const variant = (n) => (/aa/i.test(n) ? n.replace(/aa/i, (m) => m[0]) : /ee/.test(n) ? n.replace('ee', 'i') : n + n.slice(-1));
  const locDue = V.addDays(T0, 10);
  function locOf(s) {
    const r = V.seeded(V.hash(s.id + '|loc')); const fx = kvo('exLocFix')[s.id] || {};
    const nameBad = r.chance(0.04), codeBad = r.chance(0.04), feeBad = r.chance(0.09), photoBad = r.chance(0.04), hindiB = r.chance(0.35), basic = r.chance(0.22), sansk = r.chance(0.1), dob = r.chance(0.5);
    const subs = s.grade === '10'
      ? [['English Lang & Lit', '184'], sansk ? ['Sanskrit', '122'] : hindiB ? ['Hindi Course B', '085'] : ['Hindi Course A', '002'], basic ? ['Mathematics Basic', '241'] : ['Mathematics Standard', '041'], ['Science', '086'], ['Social Science', '087'], ['Information Technology', '402']]
      : subjOf(s).map((x) => [x === 'English' ? 'English Core' : x, C12[x]]);
    const prac = s.grade === '12' ? subs.filter(([n]) => PRACT.has(n)).length : 0;
    const fee = 1500 + Math.max(0, subs.length - 5) * 300 + prac * 150;
    const issues = [];
    if (!s.apaar) issues.push({ k: 'ap', label: 'APAAR ID missing', tone: 'bad', detail: fx.ap === 'req' ? `Consent request sent ${V.fmt.date(fx.apAt, 'short')} · awaiting parent` : s.consent ? 'Parent consent on file — can be generated through UDISE+' : 'Parent consent for APAAR not yet given' });
    if (nameBad && !fx.nm) issues.push({ k: 'nm', label: dob ? 'DOB mismatch' : 'Name mismatch', tone: 'warn', detail: dob ? `School record ${V.fmt.date(s.dob)} · APAAR ${V.fmt.date(V.addDays(V.parseISO(s.dob), 1))}` : `School record “${s.name}” · APAAR “${variant(s.name)}”` });
    if (codeBad && !fx.cd) issues.push({ k: 'cd', label: 'Subject code', tone: 'warn', detail: s.grade === '10' ? (basic ? 'Maths 241 (Basic) on LOC · Class 9 registration says 041 (Standard)' : 'Skill subject 402 (IT) missing from LOC') : subjOf(s).includes('Mathematics') ? 'Applied Maths 241 entered · Class 11 registration says Mathematics 041' : `Code for ${subs[subs.length - 1][0]} differs from Class 11 registration` });
    if (feeBad && fx.fee !== 1) issues.push({ k: 'fee', label: 'Board fee unpaid', tone: 'bad', detail: `${V.fmt.inr(fee)} due${fx.fee === 'rem' ? ' · reminder sent' : ''}` });
    if (photoBad && fx.ph !== 1) issues.push({ k: 'ph', label: 'Photo / signature', tone: 'warn', detail: fx.ph === 'req' ? 'Re-upload requested on the parent app' : 'Photo blurred; candidate signature missing' });
    return { s, subs, fee, issues, ready: !issues.length, feeDue: feeBad && fx.fee !== 1, fx };
  }
  const locStudents = () => V.db.scope('students', (s) => s.status === 'Active' && BOARD.has(s.grade));

  /* ================================================================== remarks */
  const TIPS = {
    Mathematics: 'ten minutes of daily practice with worked examples', Science: 'drawing labelled diagrams and explaining each step aloud', English: 'reading a short story each evening and writing a few lines about it',
    Hindi: 'reading a Hindi newspaper aloud and practising letter writing', 'Social Science': 'making timelines and regular map practice', Sanskrit: 'revising shabd roop and dhatu roop regularly', EVS: 'observing things at home and talking about them',
    Computer: 'more hands-on practice in the lab', 'Information Technology': 'more hands-on practice with spreadsheets and documents', Physics: 'solving numericals daily and revisiting derivations', Chemistry: 'revising reactions with a summary chart',
    Biology: 'labelled diagrams and line-by-line NCERT reading', Accountancy: 'daily practice of journal entries and ledger formats', 'Business Studies': 'case-study answers with clear headings', Economics: 'diagram-based answers and current data',
    History: 'source-based questions and timelines', 'Political Science': 'linking concepts to current events', Psychology: 'case vignettes and key-term revision', 'Computer Science': 'writing and dry-running Python programs', 'Physical Education': 'revising theory alongside practicals',
  };
  const AXS = { 'Socio-emotional': 'Social', Communication: 'Comms', Creativity: 'Creative' }; const axShort = (d) => AXS[d] || d;
  const HPCW = { Cognitive: 'thinks things through and asks thoughtful questions', 'Socio-emotional': 'is kind to classmates and works well in a team', Physical: 'is active and enthusiastic on the field', Creativity: 'brings imagination to art and projects', Communication: 'expresses ideas clearly and confidently', 'Life skills': 'is organised and dependable' };
  const HPCN = { Cognitive: 'curiosity in class discussions', 'Socio-emotional': 'confidence in sharing ideas with the group', Physical: 'regular outdoor play', Creativity: 'trying new ideas in art and projects', Communication: 'speaking up in class', 'Life skills': 'managing time and belongings' };
  const PRE_SUBJ = ['Language and literacy', 'Numeracy', 'Environmental awareness'];
  function subjAvgs(s) {
    return subjOf(s).map((x) => { const rs = ['pt1', 'hy', 'pt2'].map((id) => result(TM[id], s, x)).filter((r) => r && !r.ab); return rs.length ? { subj: x, pct: V.avg(rs, (r) => r.pct) } : null; }).filter(Boolean);
  }
  function cardOverall(s) { const a = subjAvgs(s); return a.length ? V.avg(a, (x) => x.pct) : null; }
  function aiRemark(s, v = 0) {
    const r = V.seeded(V.hash(s.id + '|remark|' + v)); const f = firstName(s);
    const he = s.gender === 'F' ? 'she' : 'he', his = s.gender === 'F' ? 'her' : 'his', He = cap(he), His = cap(his), him = s.gender === 'F' ? 'her' : 'him';
    const hpc = Object.entries(V.hpcOf(s)).sort((a, b) => b[1] - a[1]); const att = Math.round(s.att);
    const out = [];
    const av = V.sortBy(subjAvgs(s), (x) => -x.pct);
    if (!av.length) {
      out.push(r.pick([`${f} has settled happily into the class routine this term.`, `It has been a joy to watch ${f} grow in confidence this term.`]));
      out.push(`${He} ${HPCW[hpc[0][0]]}, and I would love to see more ${HPCN[hpc[hpc.length - 1][0]]}.`);
      out.push(r.pick([`${His} early reading and counting are coming along well.`, `${He} enjoys stories, songs and number games in class.`]));
    } else {
      const o = V.avg(av, (x) => x.pct); const top = av.filter((x) => x.pct >= 60).slice(0, 2); const weak = av[av.length - 1];
      const adj = o >= 85 ? 'an excellent' : o >= 70 ? 'a good' : o >= 55 ? 'a steady' : 'a challenging but promising';
      out.push(r.pick([`${f} has had ${adj} first half of the session.`, `${f} has had ${adj} term, and it has been a pleasure to teach ${him}.`]));
      if (top.length) out.push(top[0].pct >= 80 ? `${He} is at ${his} best in ${top.map((x) => x.subj).join(' and ')}, where ${his} answers show real understanding.` : `${His} most consistent work is in ${top.map((x) => x.subj).join(' and ')}.`);
      const hy = overall(TM.hy, s), p2 = overall(TM.pt2, s);
      if (hy != null && p2 != null) { const d = Math.round(p2 - hy); out.push(d >= 4 ? `${His} PT-2 result is ${d} points above the Half-Yearly — the extra effort shows.` : d <= -6 ? `${His} scores slipped by ${-d} points in PT-2; I would like us to work on this together.` : `${His} performance has stayed steady across the term.`); }
      if (weak && (av.length > 1 || weak.pct < 60)) out.push(`${weak.subj} needs more attention (${Math.round(weak.pct)}%) — ${TIPS[weak.subj] || 'regular revision'} will help.`);
      out.push(`In class, ${he} ${HPCW[hpc[0][0]]}; I would encourage more ${HPCN[hpc[hpc.length - 1][0]]}.`);
    }
    out.push(att >= 95 ? `${His} attendance of ${att}% is exemplary.` : att >= 85 ? `Attendance is regular at ${att}%.` : `Attendance is ${att}% — please help ${f} be in school every day, as missed lessons are showing in ${his} work.`);
    out.push(r.pick(['Keep it up!', `I am confident ${he} will do even better in the final term.`, 'Well done — keep going.', 'Let us aim higher next term.']));
    return out.join(' ');
  }
  const remarkOf = (s) => { const st = kvo('exRemarks')[s.id]; return st ? st.t || aiRemark(s, st.v || 0) : null; };
  const remarkState = (s) => { const st = kvo('exRemarks')[s.id]; return !st ? 'none' : st.ok ? 'approved' : st.t ? 'edited' : 'draft'; };
  const RSTATE = { none: ['Not drafted', 'neutral'], draft: ['AI draft', 'ai'], edited: ['Edited', 'info'], approved: ['Approved', 'good'] };
  const level = (v) => (v >= 80 ? 'Advanced' : v >= 55 ? 'Proficient' : 'Beginner');

  /* =========================================================== question bank
     Chapter lists follow the current (rationalised / new) NCERT books. Hand-written items exist for Science 8 & 10 and
     Mathematics 8 & 10; every chapter also carries key terms from which further items are generated.
     m: [question, options, answer index, difficulty E/A/H, competency] · a: [assertion, reason, code a–d, difficulty]
     v (2 marks) / s (3) / l (5): [question, answer, difficulty, competency] · k (case, 4): [passage, [[part, marks]…], answer] */
  const TL = (rows) => rows.map(([c, t1, d1, t2, d2]) => ({ c, t: t2 ? [[t1, d1], [t2, d2]] : [[t1, d1]] }));
  const BANK = {};
  BANK['Science|10'] = [
    { c: 'Chemical Reactions and Equations', t: [['Displacement reaction', 'a reaction in which a more reactive element displaces a less reactive element from its compound'], ['Rancidity', 'the oxidation of fats and oils in food, which changes their smell and taste']],
      m: [['Which of the following is a decomposition reaction?', ['CaCO₃ → CaO + CO₂', 'Zn + CuSO₄ → ZnSO₄ + Cu', 'NaOH + HCl → NaCl + H₂O', 'C + O₂ → CO₂'], 0, 'E'], ['An iron nail is dipped in copper sulphate solution for 20 minutes. The colour of the solution changes from', ['blue to green', 'green to blue', 'colourless to blue', 'blue to colourless'], 0, 'E', 1]],
      a: [['Respiration is an exothermic reaction.', 'During respiration, glucose combines with oxygen in our cells and releases energy.', 'a', 'A']],
      v: [['Why should a magnesium ribbon be cleaned before burning it in air?', 'To remove the layer of magnesium oxide and dirt on its surface, so that magnesium can burn readily in oxygen.', 'E']],
      s: [['Write balanced chemical equations for: (i) burning of natural gas, (ii) the reaction of zinc with dilute sulphuric acid, (iii) the decomposition of silver chloride in sunlight.', '(i) CH₄ + 2O₂ → CO₂ + 2H₂O (ii) Zn + H₂SO₄ → ZnSO₄ + H₂ (iii) 2AgCl → 2Ag + Cl₂ (in sunlight)', 'A', 0]],
      l: [['What is a redox reaction? Identify the substances oxidised and reduced in CuO + H₂ → Cu + H₂O. Explain how corrosion and rancidity affect daily life and how each can be prevented.', 'One substance gains oxygen (oxidation) while another loses oxygen (reduction). H₂ is oxidised to H₂O; CuO is reduced to Cu. Rusting weakens bridges, railings and car bodies — prevented by painting, oiling or galvanising. Rancidity spoils oily food — prevented by antioxidants, nitrogen-flushed packets, airtight containers and refrigeration.', 'H', 1]] },
    { c: 'Acids, Bases and Salts', t: [['pH scale', 'a scale from 0 to 14 that measures the hydrogen ion concentration of a solution'], ['Neutralisation', 'the reaction between an acid and a base that gives a salt and water']],
      m: [['A solution turns red litmus blue. Its pH is likely to be', ['1', '4', '5', '10'], 3, 'E'], ['Which gas is released when dilute hydrochloric acid reacts with sodium carbonate?', ['Hydrogen', 'Carbon dioxide', 'Chlorine', 'Oxygen'], 1, 'E']],
      a: [['Tooth decay starts when the pH of the mouth falls below 5.5.', 'Tooth enamel, made of calcium hydroxyapatite, is corroded by acids.', 'a', 'A']],
      v: [['Why does dry HCl gas not change the colour of dry blue litmus paper?', 'Acidic behaviour needs H⁺ (H₃O⁺) ions, which form only in the presence of water. Dry HCl does not ionise.', 'A']],
      s: [['Write the chemical formula of baking soda. Give the reaction that takes place when it is heated during cooking. Why is it used in antacids?', 'NaHCO₃. 2NaHCO₃ → Na₂CO₃ + H₂O + CO₂ (on heating). It is a mild base that neutralises excess acid in the stomach.', 'A', 1]],
      l: [['Explain the chlor-alkali process with a balanced equation. Name the three products and give two uses of each.', 'Electrolysis of brine: 2NaCl(aq) + 2H₂O(l) → 2NaOH(aq) + Cl₂(g) + H₂(g). NaOH — soaps, paper; Cl₂ — water treatment, PVC; H₂ — fuel, ammonia and margarine.', 'A', 0]],
      k: [['Riya tested three colourless solutions P, Q and R with universal indicator. P turned red, Q turned green and R turned dark blue.', [['Arrange P, Q and R in increasing order of pH.', 1], ['Which of these would you use to relieve a bee sting, and why?', 1], ['What happens when P and R are mixed in the right proportion? Name the type of reaction.', 2]], 'P < Q < R. R (a mild base), because a bee sting injects an acid. They neutralise each other to form a salt and water — a neutralisation reaction, which is exothermic.']] },
    { c: 'Metals and Non-metals', t: [['Amphoteric oxide', 'a metal oxide that reacts with both acids and bases to give salt and water'], ['Alloy', 'a homogeneous mixture of two or more metals, or of a metal and a non-metal']],
      m: [['Which metal is stored under kerosene?', ['Sodium', 'Aluminium', 'Copper', 'Iron'], 0, 'E'], ['The only non-metal that is a liquid at room temperature is', ['Bromine', 'Mercury', 'Iodine', 'Chlorine'], 0, 'E']],
      a: [['Ionic compounds have high melting points.', 'A large amount of energy is needed to overcome the strong attraction between the ions.', 'a', 'A']],
      v: [['Why does aluminium not react with water under ordinary conditions?', 'A thin, protective layer of aluminium oxide on its surface prevents further reaction.', 'A']],
      s: [['Show the formation of MgCl₂ by the transfer of electrons. (Atomic numbers: Mg = 12, Cl = 17)', 'Mg (2, 8, 2) loses two electrons to form Mg²⁺; each of two Cl atoms (2, 8, 7) gains one electron to form Cl⁻. Mg²⁺ and 2Cl⁻ are held by ionic bonds to give MgCl₂.', 'A', 0]],
      l: [['Describe how zinc is obtained from its sulphide ore. Write the equations for roasting and reduction. How is the impure metal refined electrolytically?', 'Concentrate the ore by froth flotation. Roasting: 2ZnS + 3O₂ → 2ZnO + 2SO₂. Reduction: ZnO + C → Zn + CO. Electrolytic refining: impure zinc as anode, a thin strip of pure zinc as cathode and a zinc salt solution as electrolyte; pure metal deposits on the cathode and impurities settle as anode mud.', 'H', 0]] },
    { c: 'Carbon and its Compounds', t: [['Catenation', 'the ability of carbon atoms to bond with other carbon atoms to form long chains and rings'], ['Homologous series', 'a series of compounds with the same functional group in which successive members differ by a –CH₂ unit']],
      m: [['The number of covalent bonds in a molecule of methane (CH₄) is', ['2', '4', '6', '8'], 1, 'E'], ['Which of the following will burn with a sooty flame?', ['Methane', 'Ethane', 'Naphthalene', 'Methanol'], 2, 'A']],
      a: [['Soaps do not form lather easily with hard water.', 'Soap molecules react with calcium and magnesium ions to form an insoluble scum.', 'a', 'A']],
      v: [['What is a functional group? Name the functional group present in ethanoic acid.', 'An atom or group of atoms that gives a compound its characteristic properties. Ethanoic acid has the carboxylic acid group (–COOH).', 'E']],
      s: [['Explain the formation of micelles and how soap removes oily dirt from clothes.', 'A soap molecule has an ionic (water-loving) end and a long hydrocarbon (oil-loving) tail. In water, the tails cluster around an oil drop with the ionic ends facing outward, forming a micelle; the trapped dirt is rinsed away with water.', 'A', 1]],
      l: [['What is esterification? Write the equation for the reaction of ethanol with ethanoic acid. Give one use of esters and explain saponification.', 'An acid reacts with an alcohol in the presence of an acid catalyst to form an ester. CH₃COOH + C₂H₅OH → CH₃COOC₂H₅ + H₂O (conc. H₂SO₄). Esters are used in perfumes and flavourings. Saponification: an ester heated with NaOH gives back the alcohol and the sodium salt of the acid — the reaction used to make soap.', 'A', 0]] },
    { c: 'Life Processes', t: [['Translocation', 'the transport of soluble products of photosynthesis from the leaves to other parts of a plant through the phloem'], ['Nephron', 'the basic filtration unit of the kidney']],
      m: [['The complete oxidation of glucose to carbon dioxide and water takes place in the', ['cytoplasm', 'mitochondria', 'chloroplast', 'nucleus'], 1, 'E'], ['Which blood vessel carries oxygenated blood from the lungs to the heart?', ['Pulmonary artery', 'Pulmonary vein', 'Vena cava', 'Aorta'], 1, 'A']],
      a: [['The right side of the human heart receives deoxygenated blood.', 'Keeping oxygenated and deoxygenated blood separate allows an efficient supply of oxygen to the body.', 'b', 'H']],
      v: [['Why is the rate of breathing much faster in aquatic organisms than in land animals?', 'Water holds much less dissolved oxygen than air, so aquatic organisms must breathe faster to get enough oxygen.', 'A']],
      s: [['List the three events that occur during photosynthesis. State two features of a leaf that help it carry out photosynthesis.', 'Absorption of light energy by chlorophyll; conversion of light energy to chemical energy and splitting of water into hydrogen and oxygen; reduction of carbon dioxide to carbohydrates. Features: large flat surface, many stomata and plenty of chloroplasts.', 'E', 0]],
      l: [['Draw a labelled diagram of the human alimentary canal. Describe the roles of the liver, the pancreas and the small intestine in the digestion of fats.', 'Bile from the liver emulsifies fats into small globules and makes the medium alkaline. Pancreatic lipase breaks down the emulsified fats. Intestinal juice completes the conversion of fats into fatty acids and glycerol, which are absorbed by the villi.', 'A', 0]],
      k: [['A student kept potted plant A in a dark cupboard for three days and plant B in sunlight. She boiled one leaf from each plant in alcohol and then tested them with iodine solution.', [['Why was plant A kept in the dark for three days?', 1], ['Which leaf turned blue-black, and what does this show?', 1], ['Why is the leaf boiled in alcohol before the iodine test? Name one other condition needed for photosynthesis.', 2]], 'To remove (de-starch) the stored starch. The leaf of plant B — starch was made only in sunlight, so light is needed for photosynthesis. Alcohol removes chlorophyll so the colour change is easy to see; carbon dioxide (or water, or chlorophyll) is also needed.']] },
    { c: 'Control and Coordination', t: [['Reflex action', 'a sudden, involuntary response to a stimulus, controlled by the spinal cord'], ['Phototropism', 'the movement of a plant part in response to light']],
      m: [['Which plant hormone promotes cell division?', ['Auxin', 'Gibberellin', 'Cytokinin', 'Abscisic acid'], 2, 'E'], ['The junction between two neurons is called a', ['dendrite', 'synapse', 'axon', 'nerve ending'], 1, 'E']],
      a: [['Iodised salt is recommended in our diet.', 'Iodine is needed by the thyroid gland to make the hormone thyroxin.', 'a', 'E']],
      v: [['What happens at the synapse between two neurons?', 'The impulse at the end of the axon releases chemicals that cross the gap and start a similar electrical impulse in the dendrite of the next neuron.', 'A']],
      s: [['How do auxins make a shoot bend towards light?', 'Auxin is made at the shoot tip. When light falls from one side, auxin diffuses to the shaded side, where it makes cells grow longer, so the shoot bends towards the light.', 'A', 0]],
      l: [['Draw the structure of a neuron and label its parts. Trace the path of a reflex arc when you touch a hot object. Why is a reflex action faster than a voluntary action?', 'Receptor in the skin → sensory neuron → relay neuron in the spinal cord → motor neuron → effector muscle in the arm. It is faster because the spinal cord responds directly, without waiting for the brain to process the signal.', 'A', 0]] },
    { c: 'How do Organisms Reproduce?', t: [['Regeneration', 'the ability of an organism to develop into a complete individual from a body part'], ['Pollination', 'the transfer of pollen grains from the anther to the stigma']],
      m: [['Which organism reproduces by budding?', ['Amoeba', 'Hydra', 'Plasmodium', 'Planaria'], 1, 'E'], ['The part of a flower that develops into the fruit is the', ['ovary', 'ovule', 'anther', 'sepal'], 0, 'E']],
      a: [['Variations in a species are created mainly by sexual reproduction.', 'Sexual reproduction combines DNA from two individuals.', 'a', 'A']],
      v: [['What is vegetative propagation? Name two plants grown this way.', 'Growing new plants from a root, stem or leaf of the parent plant — for example sugarcane, rose, banana or Bryophyllum.', 'E']],
      s: [['Describe binary fission in Amoeba. How is it different from multiple fission in Plasmodium?', 'In binary fission the parent cell divides into two daughter cells. In multiple fission the nucleus divides many times inside a cyst and many daughter cells are released at once.', 'A', 0]],
      l: [['Draw a labelled diagram of the longitudinal section of a flower. Describe the events from pollination to the formation of seeds and fruit.', 'Pollen lands on the stigma; a pollen tube grows through the style to the ovule; the male germ cell fuses with the female germ cell (fertilisation) to form a zygote, which grows into an embryo. The ovule becomes the seed and the ovary ripens into the fruit.', 'A', 0]] },
    { c: 'Heredity', t: [['Gene', 'a section of DNA that carries the information for one protein'], ['Dominant trait', 'a trait that is expressed even when only one copy of its gene is present']],
      m: [['In Mendel’s cross between pure tall (TT) and pure short (tt) pea plants, the F₁ plants were', ['all tall', 'all short', 'half tall and half short', 'three tall to one short'], 0, 'E'], ['A child who inherits an X chromosome from the father will be a', ['boy', 'girl', 'either a boy or a girl', 'neither'], 1, 'A', 1]],
      a: [['The sex of a child in humans is determined by the father.', 'A man carries one X and one Y chromosome, so his sperm carry either X or Y.', 'a', 'A']],
      v: [['What did Mendel’s F₂ ratio of 3 tall : 1 short tell him about the short trait?', 'The short trait was not lost in F₁; it stayed hidden (recessive) and reappeared in F₂.', 'A']],
      s: [['Explain with a cross how Mendel concluded that traits are inherited independently (round yellow × wrinkled green seeds).', 'F₁ plants all had round yellow seeds. F₂ plants showed round yellow, round green, wrinkled yellow and wrinkled green seeds in the ratio 9 : 3 : 3 : 1. New combinations appeared, so seed shape and colour were inherited independently.', 'H', 1]] },
    { c: 'Light – Reflection and Refraction', t: [['Power of a lens', 'the reciprocal of the focal length of a lens in metres, measured in dioptres'], ['Refractive index', 'the ratio of the speed of light in vacuum to its speed in a medium']],
      m: [['The mirror used by dentists to see enlarged images of teeth is a', ['plane mirror', 'convex mirror', 'concave mirror', 'convex lens'], 2, 'E'], ['A lens has a power of –2.0 D. Its focal length and type are', ['+50 cm, convex', '–50 cm, concave', '–20 cm, concave', '+20 cm, convex'], 1, 'A', 1]],
      a: [['A ray of light passing through the optical centre of a thin lens emerges without deviation.', 'Near the optical centre, the two surfaces of a thin lens are almost parallel, like a thin glass slab.', 'a', 'H']],
      v: [['Why is a convex mirror used as a rear-view mirror in vehicles?', 'It always forms an erect, diminished image and gives a much wider field of view.', 'E']],
      s: [['An object 4 cm tall is placed 15 cm in front of a concave mirror of focal length 10 cm. Find the position, nature and size of the image.', 'u = –15 cm, f = –10 cm; 1/v = 1/f – 1/u = –1/10 + 1/15 = –1/30, so v = –30 cm. m = –v/u = –2, so the image is 8 cm tall, real, inverted and magnified, 30 cm in front of the mirror.', 'H', 1]],
      l: [['State the laws of refraction of light. A convex lens of focal length 12 cm forms a real image twice the size of the object. Find the object distance and draw the ray diagram.', 'Laws: the incident ray, refracted ray and normal lie in one plane; sin i / sin r is constant for a given pair of media (Snell’s law). For a real image m = –2, so v = –2u; 1/v – 1/u = 1/f gives –3/(2u) = 1/12, so u = –18 cm and v = +36 cm.', 'H', 1]],
      k: [['Ravi noticed that a pencil partly dipped in a glass of water looks bent at the surface. He then shone a laser from air into a glass block at an angle of incidence of 45°.', [['Name the phenomenon that makes the pencil look bent.', 1], ['Does the laser ray bend towards or away from the normal inside the block? Why?', 1], ['If the refractive index of the glass is 1.5, find the speed of light in it (c = 3 × 10⁸ m/s).', 2]], 'Refraction. Towards the normal, because light slows down in the optically denser glass. v = c/n = 3 × 10⁸ / 1.5 = 2 × 10⁸ m/s.']] },
    { c: 'The Human Eye and the Colourful World', t: [['Accommodation', 'the ability of the eye lens to change its focal length to see both near and distant objects'], ['Dispersion', 'the splitting of white light into its component colours']],
      m: [['The defect of vision corrected by a concave lens is', ['hypermetropia', 'myopia', 'presbyopia', 'cataract'], 1, 'E'], ['The sky appears blue because', ['air absorbs blue light', 'tiny air molecules scatter blue light more than red light', 'red light is scattered more strongly', 'the sea reflects blue light'], 1, 'E']],
      a: [['Stars twinkle but planets do not.', 'Planets are much closer to the Earth and behave as extended sources of light.', 'a', 'A']],
      v: [['What is the near point of a normal eye? Why can’t we see objects clearly when they are closer than this?', 'About 25 cm. The ciliary muscles cannot make the eye lens any thicker, so its focal length cannot decrease further.', 'A']],
      s: [['Why does the Sun appear reddish at sunrise and sunset? Explain with a diagram.', 'Near the horizon, sunlight travels through a much thicker layer of air. Most of the blue light is scattered away, so the light that reaches our eyes is mainly red.', 'A', 0]],
      l: [['A student cannot see objects beyond 1.2 m clearly. Name the defect, give two possible causes and find the power of the lens needed. Draw a diagram of the corrected eye.', 'Myopia, caused by excessive curvature of the eye lens or elongation of the eyeball. A concave lens of f = –1.2 m is needed: P = 1/f = –0.83 D.', 'H', 1]] },
    { c: 'Electricity', t: [['Resistivity', 'the resistance of a conductor of unit length and unit area of cross-section, which depends only on its material'], ['Ohm’s law', 'the law that, at constant temperature, the current through a conductor is directly proportional to the potential difference across it']],
      m: [['The SI unit of electric current is the', ['volt', 'ampere', 'ohm', 'coulomb'], 1, 'E'], ['Two 6 Ω resistors are connected in parallel. Their equivalent resistance is', ['12 Ω', '6 Ω', '3 Ω', '1.5 Ω'], 2, 'A']],
      a: [['Tungsten is used for the filaments of electric bulbs.', 'Tungsten has a very high melting point (3380 °C).', 'a', 'E']],
      v: [['Why are household appliances connected in parallel and not in series?', 'In parallel each appliance gets the full mains voltage, draws the current it needs and can be switched on or off independently; if one fails, the others keep working.', 'E']],
      s: [['An electric iron rated 1100 W runs on 220 V mains. Find the current it draws and its resistance. How much energy does it use in 2 hours?', 'I = P/V = 1100/220 = 5 A. R = V/I = 44 Ω. Energy = 1.1 kW × 2 h = 2.2 kWh.', 'A', 1]],
      l: [['Derive the expression for the equivalent resistance of three resistors in series. Resistors of 2 Ω, 3 Ω and 6 Ω are connected to a 6 V battery (i) in series and (ii) in parallel. Find the current drawn in each case.', 'In series the same current flows through each resistor and V = V₁ + V₂ + V₃, so R = R₁ + R₂ + R₃. (i) R = 11 Ω, I = 6/11 ≈ 0.55 A. (ii) 1/R = 1/2 + 1/3 + 1/6 = 1, so R = 1 Ω and I = 6 A.', 'H', 0]],
      k: [['A household uses four 10 W LED bulbs for 5 hours a day, a 1.5 kW geyser for 1 hour a day and a 200 W refrigerator that runs for 10 hours a day. Electricity costs ₹7 per unit.', [['Calculate the daily energy consumption in kWh.', 2], ['Find the bill for a 30-day month.', 1], ['Suggest one way to bring the bill down.', 1]], 'Bulbs 0.2 kWh + geyser 1.5 kWh + refrigerator 2 kWh = 3.7 kWh a day. 3.7 × 30 = 111 units × ₹7 = ₹777. Any sensible step, e.g. a solar water heater or a timer on the geyser.']] },
    { c: 'Magnetic Effects of Electric Current', t: [['Solenoid', 'a coil of many circular turns of insulated copper wire wound closely in the shape of a cylinder'], ['Magnetic field lines', 'imaginary lines whose tangent at any point gives the direction of the magnetic field there']],
      m: [['The rule used to find the direction of the force on a current-carrying conductor in a magnetic field is', ['Fleming’s left-hand rule', 'Fleming’s right-hand rule', 'the right-hand thumb rule', 'Snell’s law'], 0, 'E'], ['Inside a long current-carrying solenoid, the magnetic field is', ['zero', 'uniform', 'weakest at the centre', 'strongest at the ends'], 1, 'A']],
      a: [['Magnetic field lines never intersect.', 'If they did, the field would have two directions at the point of intersection, which is not possible.', 'a', 'E']],
      v: [['When does a current-carrying conductor placed in a magnetic field experience the maximum force?', 'When the direction of the current is perpendicular to the direction of the magnetic field.', 'A']],
      s: [['What is the function of the earth wire? Why must metallic appliances be earthed?', 'It provides a low-resistance path to the earth for any leakage current, keeping the metal body at earth potential, so the user does not get a severe shock.', 'E', 1]],
      l: [['Draw the magnetic field lines around a current-carrying straight wire and a solenoid. How can a solenoid be used to make an electromagnet? Give two ways to increase the strength of its field.', 'Around a straight wire the lines are concentric circles; inside a solenoid they are parallel straight lines, like a bar magnet. Placing a soft iron core inside makes an electromagnet. Increase the number of turns or the current.', 'A', 0]] },
    { c: 'Our Environment', t: [['Biological magnification', 'the increase in the concentration of harmful chemicals at each successive trophic level of a food chain'], ['Trophic level', 'each step of a food chain at which energy is transferred']],
      m: [['Which of the following is biodegradable?', ['Polythene', 'Glass', 'Vegetable peels', 'Aluminium foil'], 2, 'E'], ['If 10,000 J of energy is available at the producer level, the energy available at the third trophic level is', ['1000 J', '100 J', '10 J', '1 J'], 1, 'A', 1]],
      a: [['The ozone layer is getting depleted.', 'Chlorofluorocarbons (CFCs) released into the atmosphere break down ozone molecules.', 'a', 'E']],
      v: [['Why are decomposers called nature’s cleaners?', 'They break down dead plants, animals and wastes into simple substances, cleaning the environment and returning nutrients to the soil.', 'E']],
      s: [['Why is only about 10% of energy passed on from one trophic level to the next? Why do food chains usually have only three or four steps?', 'Most energy is used by organisms for their own life processes or lost as heat. So little energy is left after four levels that a further level cannot be supported.', 'A', 1]],
      k: [['A survey of a lake found DDT at 0.02 ppm in the water, 5 ppm in zooplankton, 40 ppm in small fish and 300 ppm in fish-eating birds.', [['Name the phenomenon these data show.', 1], ['Which organism is most affected, and why?', 1], ['Suggest two steps a farming village near the lake could take to reduce the problem.', 2]], 'Biological magnification. The fish-eating birds, which are at the highest trophic level and accumulate the most DDT. Any two: switch to bio-pesticides or integrated pest management, keep a buffer strip of vegetation along the lake, avoid washing spray equipment in the lake.']] },
  ];
  BANK['Science|8'] = [
    { c: 'Crop Production and Management', t: [['Kharif crops', 'crops sown in the rainy season, from June to September'], ['Weedicide', 'a chemical used to kill unwanted plants that grow along with a crop']],
      m: [['Which of these is a rabi crop?', ['Paddy', 'Maize', 'Wheat', 'Cotton'], 2, 'E']],
      v: [['Why is the soil loosened before sowing seeds?', 'Loose soil lets roots grow deeper and breathe easily, helps earthworms and microbes, and brings nutrient-rich soil to the top.', 'E']],
      s: [['Give three differences between manure and fertilisers.', 'Manure is natural (from decomposed plant and animal waste), fertilisers are man-made chemicals. Manure adds humus and improves soil texture; fertilisers do not. Manure is less rich in specific nutrients; fertilisers are rich in N, P or K.', 'E', 0]],
      l: [['Describe the traditional and modern methods of irrigation. Why are drip and sprinkler systems preferred where water is scarce?', 'Traditional: moat (pulley), chain pump, dhekli and rahat, powered by people or cattle. Modern: sprinkler and drip systems. They deliver water exactly where it is needed and waste very little through evaporation or run-off.', 'A', 1]] },
    { c: 'Microorganisms: Friend and Foe', t: [['Pasteurisation', 'heating milk to about 70 °C for 15 to 30 seconds and then chilling it quickly to stop the growth of microbes'], ['Vaccine', 'dead or weakened microbes given to the body so that it makes antibodies against a disease']],
      m: [['Which microorganism makes bread dough rise?', ['Lactobacillus', 'Yeast', 'Rhizobium', 'Amoeba'], 1, 'E'], ['Malaria is spread by', ['the housefly', 'the female Anopheles mosquito', 'the Aedes mosquito', 'contaminated water'], 1, 'E']],
      a: [['Leguminous crops need little nitrogen fertiliser.', 'Rhizobium bacteria in their root nodules fix nitrogen from the air.', 'a', 'E']],
      v: [['Name two diseases of humans caused by viruses.', 'Any two: common cold, influenza, measles, chickenpox, polio.', 'E']],
      s: [['How are food items preserved using salt, sugar and oil? Explain with examples.', 'Salt draws out water and checks bacteria (pickled mango, salted fish). Sugar reduces moisture so bacteria cannot grow (jams, jellies). Oil keeps air away from pickles and vinegar makes them acidic.', 'E', 1]],
      k: [['Meena left a bowl of milk and a bowl of curd on the kitchen counter on a warm day. By evening the milk had turned sour and the curd had become more sour.', [['Which microorganism is responsible for curd formation?', 1], ['Why did the milk turn sour faster on a warm day?', 1], ['Suggest two ways Meena could keep milk fresh for longer.', 2]], 'Lactobacillus bacteria. Microbes multiply faster in warmth. Boil and refrigerate it, or use pasteurised milk kept in a closed container.']] },
    { c: 'Coal and Petroleum', t: [['Coke', 'a tough, porous and almost pure form of carbon obtained from coal'], ['Fossil fuels', 'fuels such as coal, petroleum and natural gas formed from the remains of living organisms over millions of years']],
      m: [['Which of these is the cleanest fuel?', ['Coal', 'Diesel', 'CNG', 'Kerosene'], 2, 'E']],
      a: [['We should use petrol and diesel only when necessary.', 'They form very slowly over millions of years, and their stock is limited.', 'a', 'E']],
      v: [['Why are fossil fuels called exhaustible natural resources?', 'They are present in limited quantity and will be used up, because they take millions of years to form.', 'E']],
      s: [['Name any three products obtained by refining petroleum and give one use of each.', 'LPG — cooking fuel; petrol — fuel for vehicles; kerosene — fuel for lamps and jet planes; diesel — heavy vehicles and generators; bitumen — road surfacing.', 'A', 0]] },
    { c: 'Combustion and Flame', t: [['Ignition temperature', 'the lowest temperature at which a substance catches fire'], ['Calorific value', 'the amount of heat produced by the complete combustion of 1 kg of a fuel']],
      m: [['Water is not used to put out a fire caused by electrical equipment because', ['water is costly', 'water conducts electricity', 'water makes the fire bigger', 'water evaporates quickly'], 1, 'E'], ['The hottest zone of a candle flame is the', ['innermost zone', 'middle zone', 'outermost zone', 'wick'], 2, 'A']],
      a: [['Water in a paper cup can be boiled over a candle without the cup catching fire.', 'The water absorbs the heat, so the paper does not reach its ignition temperature.', 'a', 'A']],
      v: [['Why is carbon dioxide the best extinguisher for fires involving electrical equipment and petrol?', 'CO₂ is heavier than oxygen, so it blankets the fire and cuts off air; it does not conduct electricity and leaves no residue.', 'A']],
      s: [['State the three conditions needed for combustion. Explain how a fire extinguisher removes one or more of them.', 'A combustible substance, a supply of air (oxygen) and heat to reach the ignition temperature. Extinguishers cut off the air supply (CO₂ or foam) and cool the fuel below its ignition temperature (water).', 'A', 1]],
      l: [['Draw a labelled diagram of a candle flame showing its zones. Which zone does a goldsmith use to melt gold and silver, and why?', 'Innermost dark zone (unburnt wax vapour), middle luminous zone (partial combustion) and outer non-luminous blue zone (complete combustion). The outermost zone, because it is the hottest.', 'A', 0]] },
    { c: 'Conservation of Plants and Animals', t: [['Endemic species', 'plants and animals found only in a particular area'], ['Biosphere reserve', 'a large protected area that conserves biodiversity along with the traditional life of the people living there']],
      m: [['Pachmarhi Biosphere Reserve is located in', ['Madhya Pradesh', 'Kerala', 'Rajasthan', 'Assam'], 0, 'E']],
      v: [['What is deforestation? State two of its consequences.', 'Clearing forests for other uses. It causes soil erosion, floods or droughts, loss of wildlife and a rise in carbon dioxide.', 'E']],
      s: [['Differentiate between a wildlife sanctuary, a national park and a biosphere reserve.', 'A sanctuary protects animals, and some human activity is allowed. A national park protects the whole ecosystem and its landscape. A biosphere reserve is a much larger area that may include parks and sanctuaries and also protects the traditional life of local people.', 'A', 0]] },
    { c: 'Reproduction in Animals', t: [['Fertilisation', 'the fusion of an egg and a sperm'], ['Metamorphosis', 'the transformation of a larva into an adult through drastic changes']],
      m: [['In which of these animals does external fertilisation take place?', ['Hen', 'Frog', 'Cow', 'Cat'], 1, 'E']],
      v: [['Why do frogs lay hundreds of eggs at a time?', 'Fertilisation is external, and many eggs are washed away or eaten, so laying many eggs improves the chance that some will survive.', 'A']],
      s: [['Explain binary fission in Amoeba with labelled diagrams.', 'The nucleus divides into two, then the body divides into two, each part receiving a nucleus — giving two daughter amoebae.', 'E', 0]] },
    { c: 'Reaching the Age of Adolescence', t: [['Puberty', 'the period during which the body becomes capable of reproduction'], ['Hormones', 'chemical substances secreted by endocrine glands directly into the blood']],
      m: [['Which hormone brings about the changes of adolescence in boys?', ['Oestrogen', 'Testosterone', 'Insulin', 'Thyroxine'], 1, 'E']],
      v: [['Why should adolescents eat a balanced diet?', 'It is a period of rapid growth and development, which needs enough proteins, minerals, vitamins and energy.', 'E']],
      s: [['How do hormones start the reproductive functions? Name the gland that controls other endocrine glands.', 'The pituitary gland releases hormones that stimulate the testes and ovaries to make testosterone and oestrogen, which bring about the changes of puberty. The pituitary controls the other glands.', 'A', 0]] },
    { c: 'Force and Pressure', t: [['Pressure', 'the force acting on a unit area of a surface'], ['Atmospheric pressure', 'the pressure exerted by the air around us']],
      m: [['The SI unit of pressure is the', ['newton', 'pascal', 'joule', 'watt'], 1, 'E'], ['Which of these is a non-contact force?', ['Muscular force', 'Friction', 'Magnetic force', 'A push with the hand'], 2, 'E']],
      a: [['School bags have broad straps.', 'A larger area reduces the pressure on the shoulders.', 'a', 'E']],
      v: [['Why does a sharp knife cut better than a blunt one?', 'A sharp edge has a very small area, so the same force produces much greater pressure.', 'E']],
      s: [['A box of mass 20 kg rests on the floor on a base of area 0.5 m². Find the pressure it exerts on the floor. (Take g = 10 m/s²)', 'Force = 20 × 10 = 200 N. Pressure = 200 / 0.5 = 400 Pa.', 'A', 1]],
      l: [['Describe activities to show that liquids exert pressure on the walls of their container and that the pressure increases with depth. Why is a dam built thicker at the bottom?', 'Water spurts out of holes in the side of a bottle; it spurts farther from lower holes. Water pressure is greatest at the bottom, so the wall must be thickest there.', 'A', 1]] },
    { c: 'Friction', t: [['Fluid friction', 'the frictional force exerted by a liquid or gas on objects moving through it'], ['Rolling friction', 'the friction when one body rolls over the surface of another']],
      m: [['Friction can be reduced by', ['making surfaces rough', 'using ball bearings', 'increasing the weight', 'sprinkling sand'], 1, 'E']],
      a: [['Aeroplanes and boats are given special streamlined shapes.', 'A streamlined shape reduces fluid friction (drag).', 'a', 'E']],
      v: [['Why do gymnasts apply a coarse powder on their hands?', 'It increases friction, giving a better grip.', 'E']],
      s: [['“Friction is a necessary evil.” Justify with two advantages and two disadvantages.', 'Advantages: lets us walk without slipping; brakes stop vehicles. Disadvantages: wears out shoe soles and machine parts; wastes energy as heat.', 'A', 1]] },
    { c: 'Sound', t: [['Frequency', 'the number of oscillations per second, measured in hertz'], ['Amplitude', 'the maximum displacement of a vibrating object from its mean position']],
      m: [['Sound cannot travel through', ['solids', 'liquids', 'gases', 'a vacuum'], 3, 'E'], ['The loudness of a sound depends on its', ['frequency', 'amplitude', 'time period', 'speed'], 1, 'A']],
      v: [['An object vibrates 40 times in 0.5 seconds. What is its frequency?', 'Frequency = 40 / 0.5 = 80 Hz.', 'A']],
      s: [['What is noise pollution? List three harmful effects and two ways to reduce it around a school.', 'Unwanted, excessive sound in the environment. Effects: lack of sleep, stress and headache, hearing damage. Planting trees along the boundary and keeping horns and loudspeakers away from the school zone.', 'E', 1]] },
    { c: 'Chemical Effects of Electric Current', t: [['Electroplating', 'depositing a thin layer of a desired metal on another metal by passing an electric current'], ['Electrolyte', 'a liquid that conducts electricity because it contains ions']],
      m: [['Which of these liquids conducts electricity well?', ['Distilled water', 'Vegetable oil', 'Lemon juice', 'Honey'], 2, 'E']],
      a: [['Iron objects are often coated with zinc.', 'Zinc protects iron from corrosion and rusting.', 'a', 'E']],
      v: [['Why is chromium plated on car parts and bath taps?', 'Chromium is shiny, does not corrode and resists scratches.', 'E']],
      s: [['Describe an experiment to show that tap water conducts electricity whereas distilled water does not.', 'Connect a battery, an LED and two probes in a circuit. Dip the probes in tap water — the LED glows. In distilled water it does not glow, because distilled water has almost no dissolved salts (ions).', 'A', 0]],
      l: [['Explain, with a labelled diagram, how you would electroplate copper on an iron key.', 'Use copper sulphate solution as the electrolyte, a copper plate as the anode (positive terminal) and the clean iron key as the cathode (negative terminal). When current passes, copper from the solution deposits on the key and the anode dissolves to replace it.', 'A', 0]] },
    { c: 'Some Natural Phenomena', t: [['Earthing', 'providing a path for electric charge to flow safely into the earth'], ['Seismograph', 'an instrument that records the seismic waves produced by an earthquake']],
      m: [['A device used to test whether an object is charged is', ['an ammeter', 'an electroscope', 'a seismograph', 'a voltmeter'], 1, 'E']],
      v: [['Why is it unsafe to shelter under a tall tree during a thunderstorm?', 'Lightning tends to strike tall objects, and the charge can pass through the tree to a person standing under it.', 'E']],
      s: [['List three precautions to take during an earthquake if you are inside a classroom.', 'Drop, take cover under a sturdy desk and hold on; stay away from windows, shelves and heavy objects; leave calmly by the marked route only after the shaking stops.', 'E', 1]] },
    { c: 'Light', t: [['Diffused reflection', 'reflection from a rough surface, in which parallel rays are scattered in different directions'], ['Lateral inversion', 'the interchange of left and right in the image formed by a plane mirror']],
      m: [['The angle of incidence on a plane mirror is 35°. The angle of reflection is', ['35°', '55°', '70°', '90°'], 0, 'E'], ['How many images are formed by two plane mirrors placed at 60° to each other?', ['3', '5', '6', '7'], 1, 'A', 1]],
      v: [['Why does the word AMBULANCE appear in mirror writing on the front of an ambulance?', 'Drivers ahead see it through their rear-view mirrors, where lateral inversion makes it read correctly.', 'A']],
      s: [['State the two laws of reflection. Show with a diagram how a periscope uses them.', 'The angle of incidence equals the angle of reflection; the incident ray, reflected ray and normal lie in the same plane. A periscope has two plane mirrors at 45°, which reflect light twice so you can see over an obstacle.', 'A', 0]] },
  ];
  BANK['Mathematics|10'] = [
    { c: 'Real Numbers', t: [['Fundamental Theorem of Arithmetic', 'the theorem that every composite number can be written as a product of primes, uniquely apart from the order of the factors'], ['Irrational number', 'a number that cannot be written as p/q, where p and q are integers and q ≠ 0']],
      m: [['The HCF of 96 and 404 is', ['4', '8', '12', '16'], 0, 'A'], ['If HCF(a, b) = 12 and a × b = 1800, then LCM(a, b) is', ['150', '180', '144', '1800'], 0, 'E']],
      a: [['√2 is an irrational number.', 'The square root of every prime number is irrational.', 'a', 'A']],
      v: [['Find the LCM and HCF of 6, 72 and 120 by prime factorisation.', '6 = 2 × 3, 72 = 2³ × 3², 120 = 2³ × 3 × 5. HCF = 2 × 3 = 6; LCM = 2³ × 3² × 5 = 360.', 'E']],
      s: [['Prove that 3 + 2√5 is irrational.', 'Suppose 3 + 2√5 = a/b with integers a, b (b ≠ 0). Then √5 = (a – 3b)/2b would be rational — a contradiction, since √5 is irrational. Hence 3 + 2√5 is irrational.', 'A', 0]] },
    { c: 'Polynomials', t: [['Zero of a polynomial', 'a value of x for which the polynomial p(x) equals 0'], ['Quadratic polynomial', 'a polynomial of degree 2']],
      m: [['The zeroes of x² – 5x + 6 are', ['2 and 3', '–2 and –3', '1 and 6', '–1 and 6'], 0, 'E'], ['If α and β are the zeroes of x² + 7x + 10, then α + β is', ['7', '–7', '10', '–10'], 1, 'E']],
      a: [['A quadratic polynomial can have at most two zeroes.', 'Its graph, a parabola, can meet the x-axis in at most two points.', 'a', 'A']],
      v: [['Find a quadratic polynomial whose zeroes have sum –3 and product 2.', 'x² – (sum)x + product = x² + 3x + 2.', 'E']],
      s: [['Find the zeroes of 6x² – 3 – 7x and verify the relationship between the zeroes and the coefficients.', '6x² – 7x – 3 = (3x + 1)(2x – 3), so the zeroes are –1/3 and 3/2. Sum = 7/6 = –(–7)/6; product = –1/2 = –3/6.', 'A', 0]] },
    { c: 'Pair of Linear Equations in Two Variables', t: [['Consistent pair', 'a pair of linear equations that has at least one solution'], ['Inconsistent pair', 'a pair of linear equations with no solution, whose graphs are parallel lines']],
      m: [['The pair x + 2y = 5 and 2x + 4y = 10 has', ['a unique solution', 'no solution', 'infinitely many solutions', 'exactly two solutions'], 2, 'E'], ['For what value of k do 2x + 3y = 7 and 4x + ky = 14 have infinitely many solutions?', ['3', '6', '9', '12'], 1, 'A']],
      v: [['Solve by substitution: x + y = 14 and x – y = 4.', 'x = 9, y = 5.', 'E']],
      s: [['The sum of a two-digit number and the number formed by reversing its digits is 66. If the digits differ by 2, find the number.', '11(a + b) = 66, so a + b = 6 and a – b = 2, giving a = 4, b = 2. The number is 42 (or 24).', 'A', 1]],
      l: [['A boat goes 30 km upstream and 44 km downstream in 10 hours. In 13 hours it can go 40 km upstream and 55 km downstream. Find the speed of the stream and of the boat in still water.', 'Let 1/(x – y) = u and 1/(x + y) = v: 30u + 44v = 10 and 40u + 55v = 13 give u = 1/5, v = 1/11. So x – y = 5 and x + y = 11: boat 8 km/h, stream 3 km/h.', 'H', 1]] },
    { c: 'Quadratic Equations', t: [['Discriminant', 'the value b² – 4ac of the quadratic equation ax² + bx + c = 0'], ['Root of a quadratic equation', 'a real number α such that aα² + bα + c = 0']],
      m: [['The discriminant of 2x² – 4x + 3 = 0 is', ['–8', '8', '16', '–16'], 0, 'E'], ['x² + 4x + k = 0 has equal roots when k is', ['2', '4', '8', '16'], 1, 'A']],
      a: [['The equation x² + x + 1 = 0 has no real roots.', 'Its discriminant is negative.', 'a', 'E']],
      v: [['Find the roots of x² – 3x – 10 = 0 by factorisation.', '(x – 5)(x + 2) = 0, so x = 5 or x = –2.', 'E']],
      s: [['The product of two consecutive positive integers is 306. Form a quadratic equation and find the integers.', 'x(x + 1) = 306 → x² + x – 306 = 0 → (x + 18)(x – 17) = 0. The integers are 17 and 18.', 'A', 1]],
      l: [['A train travels 360 km at a uniform speed. Had the speed been 5 km/h more, it would have taken 1 hour less. Find the speed of the train.', '360/x – 360/(x + 5) = 1 → x² + 5x – 1800 = 0 → (x + 45)(x – 40) = 0. Speed = 40 km/h.', 'H', 1]] },
    { c: 'Arithmetic Progressions', t: [['Common difference', 'the fixed number added to each term of an AP to get the next term'], ['General term of an AP', 'the nth term of an AP, given by aₙ = a + (n – 1)d']],
      m: [['The 10th term of the AP 2, 7, 12, … is', ['45', '47', '50', '52'], 1, 'E'], ['The sum of the first 20 odd natural numbers is', ['200', '400', '420', '441'], 1, 'A']],
      v: [['Which term of the AP 21, 18, 15, … is –81?', '–81 = 21 + (n – 1)(–3), so n = 35. It is the 35th term.', 'A']],
      s: [['₹700 is to be given as seven cash prizes. Each prize is ₹20 less than the one before it. Find the value of each prize.', 'S₇ = 7/2 [2a – 120] = 700, so a = 160. Prizes: ₹160, ₹140, ₹120, ₹100, ₹80, ₹60 and ₹40.', 'A', 1]],
      l: [['The sum of the 4th and 8th terms of an AP is 24, and the sum of the 6th and 10th terms is 44. Find the first three terms of the AP.', '2a + 10d = 24 and 2a + 14d = 44, so d = 5 and a = –13. The terms are –13, –8, –3.', 'A', 0]] },
    { c: 'Triangles', t: [['Similar triangles', 'triangles whose corresponding angles are equal and whose corresponding sides are in the same ratio'], ['Basic Proportionality Theorem', 'the theorem that a line drawn parallel to one side of a triangle divides the other two sides in the same ratio']],
      m: [['If ΔABC ~ ΔPQR, AB = 3 cm and PQ = 6 cm, the ratio of their perimeters is', ['1 : 2', '1 : 4', '2 : 1', '4 : 1'], 0, 'E'], ['In ΔABC, DE ∥ BC with AD = 2 cm, DB = 3 cm and AE = 4 cm. Then EC is', ['5 cm', '6 cm', '7 cm', '8 cm'], 1, 'A']],
      a: [['All equilateral triangles are similar.', 'Every angle of an equilateral triangle is 60°, so any two are equiangular.', 'a', 'E']],
      v: [['A vertical pole 6 m long casts a shadow 4 m long. At the same time a tower casts a shadow 28 m long. Find the height of the tower.', 'The triangles are similar: 6/4 = h/28, so h = 42 m.', 'A']],
      s: [['Prove that if a line is drawn parallel to one side of a triangle, it divides the other two sides in the same ratio.', 'Join BE and CD and draw the heights. ar(ADE)/ar(BDE) = AD/DB and ar(ADE)/ar(DEC) = AE/EC. Since ΔBDE and ΔDEC stand on the same base DE between the same parallels, their areas are equal, so AD/DB = AE/EC.', 'H', 0]] },
    { c: 'Coordinate Geometry', t: [['Distance formula', 'the formula √[(x₂ – x₁)² + (y₂ – y₁)²] for the distance between two points'], ['Section formula', 'the formula for the coordinates of the point that divides the join of two points in a given ratio']],
      m: [['The distance of the point (–6, 8) from the origin is', ['6', '8', '10', '14'], 2, 'E'], ['The mid-point of the segment joining (2, 3) and (4, 7) is', ['(3, 5)', '(6, 10)', '(1, 2)', '(3, 4)'], 0, 'E']],
      a: [['The point (0, 4) lies on the y-axis.', 'Every point on the y-axis has its x-coordinate equal to 0.', 'a', 'E']],
      v: [['Find the ratio in which the y-axis divides the segment joining (5, –6) and (–1, –4).', 'Let the ratio be k : 1. Then (–k + 5)/(k + 1) = 0, so k = 5. The ratio is 5 : 1.', 'A']],
      s: [['Show that (1, 7), (4, 2), (–1, –1) and (–4, 4) are the vertices of a square.', 'All four sides equal √34 and both diagonals equal √68, so the quadrilateral is a square.', 'A', 0]],
      l: [['Find the coordinates of the points that divide the segment joining A(–2, 2) and B(2, 8) into four equal parts.', 'The points divide AB in the ratios 1 : 3, 1 : 1 and 3 : 1: (–1, 7/2), (0, 5) and (1, 13/2).', 'H', 0]] },
    { c: 'Introduction to Trigonometry', t: [['sin θ', 'the ratio of the side opposite the angle θ to the hypotenuse of a right triangle'], ['Trigonometric identity', 'an equation in trigonometric ratios that holds for every value of the angle, such as sin²θ + cos²θ = 1']],
      m: [['The value of sin 30° + cos 60° is', ['0', '1', '√3', '1/2'], 1, 'E'], ['If tan A = 3/4, then sin A is', ['3/5', '4/5', '3/4', '5/3'], 0, 'A']],
      a: [['sin 60° cos 30° + sin 30° cos 60° = 1.', 'sin²θ + cos²θ = 1 for every angle θ.', 'b', 'H']],
      v: [['Evaluate: 2 tan 45° / (1 + tan² 45°).', '2 × 1 / (1 + 1) = 1.', 'E']],
      s: [['Prove that (1 + tan² A) / (1 + cot² A) = tan² A.', '(1 + tan² A)/(1 + cot² A) = sec² A / cosec² A = sin² A / cos² A = tan² A.', 'A', 0]] },
    { c: 'Some Applications of Trigonometry', t: [['Angle of elevation', 'the angle between the line of sight and the horizontal when the object viewed is above the eye'], ['Line of sight', 'the line from the eye of an observer to the point being viewed']],
      m: [['A tower casts a shadow equal to its own height. The angle of elevation of the Sun is', ['30°', '45°', '60°', '90°'], 1, 'E', 1]],
      s: [['From a point on the ground 30 m from the foot of a tower, the angle of elevation of its top is 30°. Find the height of the tower.', 'h = 30 tan 30° = 30/√3 = 10√3 ≈ 17.32 m.', 'A', 1]],
      l: [['From the top of a 7 m high building, the angle of elevation of the top of a cable tower is 60° and the angle of depression of its foot is 45°. Find the height of the tower.', 'The depression of 45° makes the horizontal distance 7 m. The height above the roof is 7 tan 60° = 7√3 m. Tower = 7 + 7√3 = 7(√3 + 1) ≈ 19.12 m.', 'H', 1]],
      k: [['A kite is flying 60 m above the ground. Its string is tied to a point on the ground and makes an angle of 60° with the ground.', [['Find the length of the string, assuming it is taut.', 2], ['If the angle becomes 45° at the same height, how long must the string be?', 1], ['Is the kite horizontally nearer to or farther from the tie point in the second case?', 1]], '60 / sin 60° = 40√3 ≈ 69.28 m. 60 / sin 45° = 60√2 ≈ 84.85 m. Farther: 60 m instead of 20√3 ≈ 34.64 m.']] },
    { c: 'Circles', t: [['Tangent to a circle', 'a line that meets the circle at exactly one point'], ['Point of contact', 'the common point of a tangent and the circle']],
      m: [['The number of tangents that can be drawn to a circle from a point outside it is', ['1', '2', '3', 'infinitely many'], 1, 'E'], ['The length of the tangent from a point 13 cm from the centre of a circle of radius 5 cm is', ['8 cm', '12 cm', '18 cm', '√194 cm'], 1, 'A']],
      a: [['The tangent at any point of a circle is perpendicular to the radius through the point of contact.', 'Of all points on the tangent, the point of contact is nearest to the centre, and the shortest distance from a point to a line is the perpendicular.', 'a', 'H']],
      v: [['Two concentric circles have radii 5 cm and 3 cm. Find the length of the chord of the larger circle that touches the smaller circle.', 'The radius to the point of contact bisects the chord: half-chord = √(25 – 9) = 4 cm, so the chord is 8 cm.', 'A']],
      s: [['Prove that the lengths of the tangents drawn from an external point to a circle are equal.', 'For tangents PQ and PR from P to a circle with centre O: OQ = OR (radii), OP is common and ∠OQP = ∠ORP = 90°. So ΔOQP ≅ ΔORP (RHS), giving PQ = PR.', 'A', 0]] },
    { c: 'Areas Related to Circles', t: [['Sector', 'the region enclosed by two radii and the arc between them'], ['Segment', 'the region between a chord and its arc']],
      m: [['The area of a sector of angle 90° in a circle of radius 14 cm is', ['154 cm²', '308 cm²', '616 cm²', '77 cm²'], 0, 'A']],
      s: [['The minute hand of a clock is 14 cm long. Find the area swept by it in 5 minutes.', 'In 5 minutes it turns 30°: area = (30/360) × (22/7) × 14 × 14 = 154/3 ≈ 51.33 cm².', 'A', 1]],
      k: [['A circular park of radius 21 m has a 90° sector set aside as a children’s play area; the rest is lawn.', [['Find the area of the play area.', 1], ['Find the length of the arc bounding the play area.', 1], ['Grass costs ₹50 per m². Find the cost of grassing the lawn.', 2]], 'Play area = ¼ × 22/7 × 21² = 346.5 m². Arc = ¼ × 2 × 22/7 × 21 = 33 m. Lawn = ¾ × 1386 = 1039.5 m², costing ₹51,975.']] },
    { c: 'Surface Areas and Volumes', t: [['Combination of solids', 'a solid formed by joining two or more basic solids, such as a cylinder and a hemisphere'], ['Curved surface area of a cylinder', 'the area 2πrh of the curved face of a cylinder of radius r and height h']],
      m: [['The volume of a cube is 64 cm³. Its total surface area is', ['64 cm²', '96 cm²', '128 cm²', '16 cm²'], 1, 'E']],
      s: [['A toy is a cone of radius 3.5 cm mounted on a hemisphere of the same radius. The total height of the toy is 15.5 cm. Find its total surface area.', 'Cone height = 12 cm, slant height = 12.5 cm. CSA of cone = 22/7 × 3.5 × 12.5 = 137.5 cm²; CSA of hemisphere = 2 × 22/7 × 3.5² = 77 cm². Total = 214.5 cm².', 'H', 1]],
      l: [['A gulab jamun is a cylinder with two hemispherical ends, 5 cm long with a diameter of 2.8 cm, and contains syrup up to 30% of its volume. Find the approximate amount of syrup in 45 gulab jamuns.', 'r = 1.4 cm, cylinder length = 2.2 cm. Volume = πr²h + (4/3)πr³ ≈ 13.55 + 11.50 = 25.05 cm³. 45 × 25.05 × 0.3 ≈ 338 cm³.', 'A', 1]] },
    { c: 'Statistics', t: [['Mode', 'the value of the observation that occurs most often'], ['Median', 'the middle value of the observations when they are arranged in order']],
      m: [['The empirical relationship between the mean, median and mode is', ['3 Median = Mode + 2 Mean', '2 Median = Mode + 3 Mean', 'Mode = Median + Mean', 'Median = Mode – Mean'], 0, 'A'], ['The class mark of the class 10–20 is', ['10', '15', '20', '30'], 1, 'E']],
      a: [['The modal class of a frequency distribution is the class with the highest frequency.', 'The mode is the value that occurs most often.', 'a', 'E']],
      s: [['Find the mean of the data: classes 0–10, 10–20, 20–30, 30–40, 40–50 with frequencies 5, 8, 15, 16, 6.', 'Class marks 5, 15, 25, 35, 45. Σfx = 25 + 120 + 375 + 560 + 270 = 1350 and Σf = 50, so the mean = 27.', 'A', 0]],
      l: [['The daily wages of 50 workers are: ₹500–520: 12, ₹520–540: 14, ₹540–560: 8, ₹560–580: 6, ₹580–600: 10. Find the mean daily wage.', 'Class marks 510, 530, 550, 570, 590. Σfx = 6120 + 7420 + 4400 + 3420 + 5900 = 27,260. Mean = 27,260 / 50 = ₹545.20.', 'A', 1]] },
    { c: 'Probability', t: [['Probability of an event', 'the number of favourable outcomes divided by the total number of equally likely outcomes'], ['Sure event', 'an event whose probability is 1']],
      m: [['A die is thrown once. The probability of getting a prime number is', ['1/3', '1/2', '2/3', '1/6'], 1, 'E'], ['Which of these cannot be the probability of an event?', ['2/3', '0.7', '–1.5', '15%'], 2, 'E']],
      a: [['The probability of getting a number greater than 6 on a single throw of a die is 0.', 'It is an impossible event.', 'a', 'E']],
      v: [['One card is drawn from a well-shuffled deck of 52 cards. Find the probability of getting a red king.', 'There are 2 red kings, so P = 2/52 = 1/26.', 'E']],
      s: [['Two dice are thrown together. Find the probability that the sum of the numbers is 8.', 'Favourable outcomes: (2, 6), (3, 5), (4, 4), (5, 3), (6, 2) — 5 of 36. P = 5/36.', 'A', 1]],
      k: [['At a school fair, a bag holds 5 red, 8 white and 4 green marbles of the same size. A player wins a prize if a green marble is drawn.', [['Find the probability of winning a prize.', 1], ['Find the probability that the marble drawn is not red.', 1], ['If 2 white marbles are removed before the draw, what is the probability of drawing a white marble?', 2]], 'P(green) = 4/17. P(not red) = 12/17. 6 white out of 15 marbles: P = 6/15 = 2/5.']] },
  ];
  BANK['Mathematics|8'] = [
    { c: 'Rational Numbers', t: [['Rational number', 'a number that can be written as p/q, where p and q are integers and q ≠ 0'], ['Additive inverse', 'the number which, when added to a given number, gives zero']],
      m: [['The multiplicative inverse of –7/9 is', ['7/9', '–9/7', '9/7', '–7/9'], 1, 'E']],
      v: [['Find three rational numbers between 1/4 and 1/2.', '1/4 = 4/16 and 1/2 = 8/16, so 5/16, 6/16 and 7/16.', 'E']] },
    { c: 'Linear Equations in One Variable', t: [['Linear equation', 'an equation in which the highest power of the variable is 1'], ['Transposing', 'moving a term from one side of an equation to the other with its sign changed']],
      m: [['The solution of 3x – 5 = 16 is', ['5', '6', '7', '8'], 2, 'E']],
      v: [['Solve: x/2 – 1/5 = x/3 + 1/4.', 'x/2 – x/3 = 1/4 + 1/5, so x/6 = 9/20 and x = 27/10.', 'A']],
      s: [['The ages of Hari and Harry are in the ratio 5 : 7. Four years from now the ratio will be 3 : 4. Find their present ages.', '(5x + 4)/(7x + 4) = 3/4 → 20x + 16 = 21x + 12 → x = 4. Hari is 20 and Harry is 28.', 'A', 1]] },
    { c: 'Understanding Quadrilaterals', t: [['Regular polygon', 'a polygon with all sides equal and all angles equal'], ['Sum of exterior angles', 'the total of the exterior angles of any polygon, which is always 360°']],
      m: [['Each exterior angle of a regular polygon is 45°. The number of sides is', ['6', '8', '9', '10'], 1, 'E']],
      v: [['Find each interior angle of a regular hexagon.', 'Each exterior angle = 360°/6 = 60°, so each interior angle = 120°.', 'E']],
      s: [['The angles of a quadrilateral are in the ratio 3 : 5 : 9 : 13. Find all the angles.', '30x = 360°, so x = 12°. The angles are 36°, 60°, 108° and 156°.', 'A', 0]] },
    { c: 'Data Handling', t: [['Probability', 'the chance of an event, measured as favourable outcomes divided by total outcomes'], ['Pie chart', 'a circle graph that shows how a whole is divided into parts']],
      m: [['In a pie chart, a sector representing 25% of the data has a central angle of', ['25°', '45°', '90°', '120°'], 2, 'E']],
      v: [['A bag has 4 red and 6 blue balls. What is the probability of drawing a red ball?', '4/10 = 2/5.', 'E']],
      s: [['In a survey of 360 students, the favourite sports were cricket 160, football 90, hockey 60 and others 50. Find the central angle of each sector for a pie chart.', 'Angle = (count/360) × 360°, so cricket 160°, football 90°, hockey 60° and others 50°.', 'A', 1]] },
    { c: 'Squares and Square Roots', t: [['Perfect square', 'a natural number that is the square of another natural number'], ['Pythagorean triplet', 'three natural numbers a, b and c with a² + b² = c²']],
      m: [['Which of these is not a perfect square?', ['1057', '441', '576', '784'], 0, 'E']],
      v: [['Find the square root of 1764 by prime factorisation.', '1764 = 2² × 3² × 7², so √1764 = 2 × 3 × 7 = 42.', 'E']],
      s: [['Find the smallest number by which 2028 must be multiplied to make it a perfect square, and find the square root of the product.', '2028 = 2² × 3 × 13². Multiply by 3: 6084, whose square root is 78.', 'A', 0]] },
    { c: 'Cubes and Cube Roots', t: [['Perfect cube', 'a number that is the cube of a natural number'], ['Hardy–Ramanujan number', '1729, the smallest number that is a sum of two cubes in two different ways']],
      m: [['The cube root of 3375 is', ['13', '15', '17', '25'], 1, 'E']],
      v: [['Is 243 a perfect cube? If not, find the smallest number by which it must be multiplied to make it one.', '243 = 3⁵, so it is not. Multiply by 3 to get 729 = 9³.', 'A']] },
    { c: 'Comparing Quantities', t: [['Compound interest', 'interest calculated on the amount of the previous year, so interest is earned on interest'], ['Discount', 'a reduction given on the marked price']],
      m: [['A shirt marked ₹1,200 is sold at a 15% discount. The selling price is', ['₹1,020', '₹1,050', '₹1,080', '₹180'], 0, 'E', 1]],
      v: [['A cricketer scored 42 runs, which was 30% of the team’s total. What was the team’s total?', '42 / 0.30 = 140 runs.', 'E']],
      s: [['Find the compound interest on ₹10,000 for 2 years at 10% per annum, compounded annually.', 'A = 10,000 × 1.1² = ₹12,100, so CI = ₹2,100.', 'A', 1]] },
    { c: 'Algebraic Expressions and Identities', t: [['Monomial', 'an algebraic expression with only one term'], ['Identity', 'an equality that is true for every value of its variables']],
      m: [['(a + b)² – (a – b)² equals', ['2ab', '4ab', '2a² + 2b²', '0'], 1, 'E']],
      v: [['Use an identity to find 103 × 97.', '(100 + 3)(100 – 3) = 10,000 – 9 = 9991.', 'A']],
      s: [['Simplify (2x + 3y)² – 12xy and check the result for x = 1, y = 2.', '4x² + 12xy + 9y² – 12xy = 4x² + 9y². For x = 1, y = 2: 4 + 36 = 40, and (2 + 6)² – 24 = 40.', 'A', 0]] },
    { c: 'Mensuration', t: [['Surface area', 'the total area of all the faces of a solid'], ['Volume', 'the amount of space occupied by a solid']],
      m: [['The volume of a cuboid measuring 8 cm × 5 cm × 3 cm is', ['100 cm³', '120 cm³', '150 cm³', '240 cm³'], 1, 'E']],
      s: [['A cylindrical water tank has a radius of 1.4 m and a height of 2 m. How many litres of water can it hold? (π = 22/7)', 'V = 22/7 × 1.4 × 1.4 × 2 = 12.32 m³ = 12,320 litres.', 'A', 1]],
      l: [['A room is 5 m long, 4 m wide and 3 m high. Find the cost of painting its four walls and ceiling at ₹60 per m², leaving out a door of 2 m × 1 m and two windows of 1.5 m × 1 m each.', 'Walls 2(5 + 4) × 3 = 54 m², ceiling 20 m², total 74 m². Less door 2 m² and windows 3 m² = 69 m². Cost = 69 × 60 = ₹4,140.', 'A', 1]] },
    { c: 'Exponents and Powers', t: [['Standard form', 'a number written as k × 10ⁿ, where 1 ≤ k < 10 and n is an integer'], ['Negative exponent', 'the rule a⁻ⁿ = 1/aⁿ for any non-zero a']],
      m: [['The value of 2⁻³ is', ['–8', '1/8', '–1/8', '8'], 1, 'E']],
      v: [['Write 0.000035 in standard form.', '3.5 × 10⁻⁵.', 'E']] },
    { c: 'Direct and Inverse Proportions', t: [['Direct proportion', 'a relation in which two quantities increase or decrease together in the same ratio'], ['Inverse proportion', 'a relation in which one quantity increases as the other decreases in the same ratio']],
      m: [['If 6 workers build a wall in 8 days, 12 workers will build it in', ['16 days', '4 days', '6 days', '2 days'], 1, 'E', 1]],
      s: [['A car covers 210 km in 3 hours at a uniform speed. How far will it travel in 5 hours? Which kind of proportion is this?', 'Speed = 70 km/h, so 350 km in 5 hours. Distance and time are in direct proportion.', 'E', 1]] },
    { c: 'Factorisation', t: [['Factor', 'a number or expression that divides another exactly'], ['Irreducible factor', 'a factor that cannot be written as a product of further factors']],
      m: [['The factorised form of x² – 9 is', ['(x – 3)²', '(x + 3)(x – 3)', '(x + 9)(x – 1)', 'x(x – 9)'], 1, 'E']],
      v: [['Factorise 12x² + 8x.', '4x(3x + 2).', 'E']],
      s: [['Factorise p² + 6p + 8 and verify by multiplication.', '(p + 2)(p + 4); multiplying gives p² + 4p + 2p + 8 = p² + 6p + 8.', 'E', 0]] },
    { c: 'Introduction to Graphs', t: [['Linear graph', 'a graph that is a single unbroken straight line'], ['Coordinates', 'the pair of numbers (x, y) that fixes the position of a point on a graph']],
      m: [['The point (0, 5) lies on the', ['x-axis', 'y-axis', 'origin', 'first quadrant only'], 1, 'E']],
      s: [['A car travels at 40 km/h. Make a table of the distance covered in 1, 2, 3 and 4 hours and describe the graph you would get.', '40, 80, 120 and 160 km. Plotting distance against time gives a straight line through the origin — a linear graph.', 'E', 1]] },
  ];
  BANK['Science|6'] = TL([
    ['The Wonderful World of Science', 'Scientific method', 'a way of finding out by observing, asking questions, making a guess and testing it'],
    ['Diversity in the Living World', 'Herbs', 'plants with soft, green stems that are usually short', 'Taproot', 'a main root with smaller lateral roots growing from it'],
    ['Mindful Eating: A Path to a Healthy Body', 'Balanced diet', 'a diet that contains all the nutrients in the right amounts, along with roughage and water'],
    ['Exploring Magnets', 'Magnetic poles', 'the two ends of a magnet, where its attraction is strongest'],
    ['Measurement of Length and Motion', 'Linear motion', 'the motion of an object along a straight line'],
    ['Materials Around Us', 'Transparent material', 'a material through which things can be seen clearly'],
    ['Temperature and its Measurement', 'Clinical thermometer', 'a thermometer used to measure the temperature of the human body'],
    ['A Journey through States of Water', 'Evaporation', 'the change of water into vapour at temperatures below its boiling point'],
    ['Methods of Separation in Everyday Life', 'Sedimentation', 'the settling of heavier insoluble particles at the bottom of a liquid'],
    ['Living Creatures: Exploring their Characteristics', 'Germination', 'the process by which a seed begins to grow into a young plant'],
    ['Nature’s Treasures', 'Renewable resource', 'a natural resource that is replenished naturally over time'],
    ['Beyond Earth', 'Constellation', 'a group of stars that forms a recognisable pattern in the sky'],
  ]);
  BANK['Science|7'] = TL([
    ['Nutrition in Plants', 'Autotrophic nutrition', 'the mode of nutrition in which organisms make their own food'],
    ['Nutrition in Animals', 'Villi', 'finger-like projections on the inner wall of the small intestine that increase the surface area for absorption'],
    ['Heat', 'Conduction', 'the transfer of heat from the hotter end of an object to its colder end'],
    ['Acids, Bases and Salts', 'Indicator', 'a substance that shows different colours in acidic and basic solutions'],
    ['Physical and Chemical Changes', 'Crystallisation', 'obtaining large crystals of a pure substance from its solution'],
    ['Respiration in Organisms', 'Anaerobic respiration', 'the breakdown of food in the absence of oxygen'],
    ['Transportation in Animals and Plants', 'Transpiration', 'the loss of water as vapour from the leaves of a plant'],
    ['Reproduction in Plants', 'Vegetative propagation', 'growing new plants from roots, stems or leaves'],
    ['Motion and Time', 'Speed', 'the distance covered by an object in unit time'],
    ['Electric Current and its Effects', 'Electromagnet', 'a coil of wire on an iron core that behaves like a magnet when current flows through it'],
    ['Light', 'Real image', 'an image that can be obtained on a screen'],
    ['Forests: Our Lifeline', 'Humus', 'the dark organic matter in soil formed from decaying plants and animals'],
    ['Wastewater Story', 'Sewage', 'wastewater from homes and industries that carries dissolved and suspended impurities'],
  ]);
  BANK['Science|9'] = TL([
    ['Matter in Our Surroundings', 'Sublimation', 'the change of a solid directly into vapour on heating, without becoming a liquid'],
    ['Is Matter Around Us Pure?', 'Colloid', 'a mixture whose particles are too small to see but large enough to scatter a beam of light'],
    ['Atoms and Molecules', 'Mole', 'the amount of a substance that contains 6.022 × 10²³ particles'],
    ['Structure of the Atom', 'Isotopes', 'atoms of the same element with the same atomic number but different mass numbers'],
    ['The Fundamental Unit of Life', 'Osmosis', 'the movement of water through a selectively permeable membrane from a dilute to a concentrated solution'],
    ['Tissues', 'Meristematic tissue', 'plant tissue made of actively dividing cells, found at the growing tips'],
    ['Motion', 'Acceleration', 'the rate of change of velocity with time'],
    ['Force and Laws of Motion', 'Inertia', 'the tendency of an object to resist any change in its state of rest or uniform motion'],
    ['Gravitation', 'Buoyancy', 'the upward force exerted by a fluid on an object immersed in it'],
    ['Work and Energy', 'Power', 'the rate of doing work'],
    ['Sound', 'Echo', 'a sound heard again after reflection from a distant surface'],
    ['Improvement in Food Resources', 'Intercropping', 'growing two or more crops together on the same field in a definite pattern'],
  ]);
  BANK['Mathematics|6'] = TL([
    ['Patterns in Mathematics', 'Triangular numbers', 'numbers such as 1, 3, 6 and 10 whose dots can be arranged in a triangle'],
    ['Lines and Angles', 'Reflex angle', 'an angle greater than 180° but less than 360°'],
    ['Number Play', 'Palindrome', 'a number that reads the same from left to right and from right to left'],
    ['Data Handling and Presentation', 'Pictograph', 'a display of data using pictures or symbols'],
    ['Prime Time', 'Co-prime numbers', 'two numbers whose only common factor is 1'],
    ['Perimeter and Area', 'Perimeter', 'the total length of the boundary of a closed figure'],
    ['Fractions', 'Equivalent fractions', 'fractions that represent the same part of a whole'],
    ['Playing with Constructions', 'Perpendicular bisector', 'a line that divides a segment into two equal parts at right angles'],
    ['Symmetry', 'Line of symmetry', 'a line that divides a figure into two identical mirror halves'],
    ['The Other Side of Zero', 'Integers', 'the collection of positive whole numbers, their negatives and zero'],
  ]);
  BANK['Mathematics|7'] = TL([
    ['Integers', 'Additive identity', 'zero, since adding it to any integer leaves the integer unchanged'],
    ['Fractions and Decimals', 'Reciprocal', 'the number which, multiplied by a given non-zero number, gives 1'],
    ['Data Handling', 'Arithmetic mean', 'the sum of all observations divided by the number of observations'],
    ['Simple Equations', 'Equation', 'a condition on a variable stated as the equality of two expressions'],
    ['Lines and Angles', 'Supplementary angles', 'two angles whose sum is 180°'],
    ['The Triangle and its Properties', 'Median of a triangle', 'a segment joining a vertex to the mid-point of the opposite side'],
    ['Comparing Quantities', 'Simple interest', 'interest calculated only on the original principal'],
    ['Rational Numbers', 'Standard form of a rational number', 'the form in which the denominator is positive and the numerator and denominator have no common factor other than 1'],
    ['Perimeter and Area', 'Circumference', 'the perimeter of a circle'],
    ['Algebraic Expressions', 'Like terms', 'terms that have the same algebraic factors'],
    ['Exponents and Powers', 'Exponent', 'the number of times a base is used as a factor'],
    ['Symmetry', 'Order of rotational symmetry', 'the number of times a figure fits onto itself in one complete turn'],
    ['Visualising Solid Shapes', 'Net', 'a flat pattern that can be folded to make a solid shape'],
  ]);
  BANK['Mathematics|9'] = TL([
    ['Number Systems', 'Rationalisation', 'removing the radical from the denominator of a fraction'],
    ['Polynomials', 'Remainder Theorem', 'the theorem that when p(x) is divided by (x – a), the remainder is p(a)'],
    ['Coordinate Geometry', 'Abscissa', 'the x-coordinate of a point'],
    ['Linear Equations in Two Variables', 'Solution of a linear equation', 'a pair of values of x and y that satisfies the equation'],
    ['Introduction to Euclid’s Geometry', 'Axiom', 'a basic fact accepted without proof'],
    ['Lines and Angles', 'Linear pair', 'two adjacent angles whose non-common arms form a straight line'],
    ['Triangles', 'Congruent triangles', 'triangles that are exact copies of each other in shape and size'],
    ['Quadrilaterals', 'Mid-point Theorem', 'the theorem that the segment joining the mid-points of two sides of a triangle is parallel to the third side and half of it'],
    ['Circles', 'Chord', 'a line segment joining any two points on a circle'],
    ['Heron’s Formula', 'Semi-perimeter', 'half the sum of the sides of a triangle'],
    ['Surface Areas and Volumes', 'Hemisphere', 'half of a sphere cut by a plane through its centre'],
    ['Statistics', 'Frequency', 'the number of times an observation occurs in the data'],
  ]);
  BANK['Physics|12'] = TL([
    ['Electric Charges and Fields', 'Electric flux', 'the number of electric field lines passing through a surface'],
    ['Electrostatic Potential and Capacitance', 'Capacitance', 'the ratio of the charge on a conductor to its potential'],
    ['Current Electricity', 'Drift velocity', 'the average velocity with which free electrons drift towards the positive end of a conductor'],
    ['Moving Charges and Magnetism', 'Cyclotron', 'a device that accelerates charged particles using crossed electric and magnetic fields'],
    ['Magnetism and Matter', 'Magnetic susceptibility', 'a measure of how strongly a material is magnetised in an external magnetic field'],
    ['Electromagnetic Induction', 'Lenz’s law', 'the law that an induced current flows in a direction that opposes the change producing it'],
    ['Alternating Current', 'Resonance', 'the condition in an LCR circuit when the inductive and capacitive reactances are equal'],
    ['Electromagnetic Waves', 'Displacement current', 'the current produced by a changing electric field'],
    ['Ray Optics and Optical Instruments', 'Total internal reflection', 'complete reflection of light back into a denser medium when the angle of incidence exceeds the critical angle'],
    ['Wave Optics', 'Interference', 'the redistribution of light energy when two coherent waves superpose'],
    ['Dual Nature of Radiation and Matter', 'Work function', 'the minimum energy needed to remove an electron from a metal surface'],
    ['Atoms', 'Impact parameter', 'the perpendicular distance of the initial velocity of an alpha particle from the centre of the nucleus'],
    ['Nuclei', 'Mass defect', 'the difference between the total mass of the nucleons and the actual mass of the nucleus'],
    ['Semiconductor Electronics', 'Depletion region', 'the region near a p–n junction that has lost its free charge carriers'],
  ]);
  BANK['Chemistry|12'] = TL([
    ['Solutions', 'Molality', 'the number of moles of solute per kilogram of solvent'],
    ['Electrochemistry', 'Molar conductivity', 'the conductance of the volume of solution that contains one mole of electrolyte'],
    ['Chemical Kinetics', 'Half-life', 'the time in which the concentration of a reactant falls to half its initial value'],
    ['The d- and f-Block Elements', 'Lanthanoid contraction', 'the steady decrease in atomic and ionic radii across the lanthanoid series'],
    ['Coordination Compounds', 'Ligand', 'an ion or molecule that donates a pair of electrons to the central metal atom'],
    ['Haloalkanes and Haloarenes', 'Racemic mixture', 'an equimolar mixture of two enantiomers, which is optically inactive'],
    ['Alcohols, Phenols and Ethers', 'Williamson synthesis', 'the preparation of ethers by the reaction of an alkyl halide with sodium alkoxide'],
    ['Aldehydes, Ketones and Carboxylic Acids', 'Aldol condensation', 'the reaction of aldehydes or ketones having an α-hydrogen in dilute alkali to form β-hydroxy compounds'],
    ['Amines', 'Carbylamine reaction', 'the reaction of primary amines with chloroform and alcoholic KOH that gives foul-smelling isocyanides'],
    ['Biomolecules', 'Denaturation', 'the loss of biological activity of a protein when its structure is disturbed by heat or pH'],
  ]);
  BANK['Mathematics|12'] = TL([
    ['Relations and Functions', 'Bijective function', 'a function that is both one-one and onto'],
    ['Inverse Trigonometric Functions', 'Principal value branch', 'the branch of an inverse trigonometric function chosen so that it is a function'],
    ['Matrices', 'Symmetric matrix', 'a square matrix A for which Aᵀ = A'],
    ['Determinants', 'Singular matrix', 'a square matrix whose determinant is zero'],
    ['Continuity and Differentiability', 'Continuous function', 'a function whose limit at every point of its domain equals its value there'],
    ['Application of Derivatives', 'Critical point', 'a point where the derivative of a function is zero or does not exist'],
    ['Integrals', 'Antiderivative', 'a function whose derivative is the given function'],
    ['Application of Integrals', 'Area under a curve', 'the area bounded by a curve, the x-axis and two ordinates, found by definite integration'],
    ['Differential Equations', 'Order of a differential equation', 'the order of the highest derivative in the equation'],
    ['Vector Algebra', 'Unit vector', 'a vector whose magnitude is 1'],
    ['Three Dimensional Geometry', 'Direction cosines', 'the cosines of the angles a line makes with the positive x, y and z axes'],
    ['Linear Programming', 'Feasible region', 'the common region determined by all the constraints of a linear programming problem'],
    ['Probability', 'Conditional probability', 'the probability of an event given that another event has already occurred'],
  ]);
  BANK['Biology|12'] = TL([
    ['Sexual Reproduction in Flowering Plants', 'Double fertilisation', 'the fusion of one male gamete with the egg and the other with the polar nuclei in flowering plants'],
    ['Human Reproduction', 'Spermatogenesis', 'the formation of sperms in the testes'],
    ['Reproductive Health', 'Assisted reproductive technologies', 'techniques such as IVF that help couples who cannot conceive naturally'],
    ['Principles of Inheritance and Variation', 'Codominance', 'the condition in which both alleles of a gene are fully expressed in a heterozygote'],
    ['Molecular Basis of Inheritance', 'Transcription', 'the copying of genetic information from one strand of DNA into RNA'],
    ['Evolution', 'Natural selection', 'the process by which organisms better adapted to their environment survive and reproduce more'],
    ['Human Health and Disease', 'Antibody', 'a protein made by B-lymphocytes in response to an antigen'],
    ['Microbes in Human Welfare', 'Biogas', 'a mixture of gases, mainly methane, produced by microbes acting on organic waste'],
    ['Biotechnology: Principles and Processes', 'Restriction enzyme', 'an enzyme that cuts DNA at a specific recognition sequence'],
    ['Biotechnology and its Applications', 'Bt cotton', 'genetically modified cotton that makes a protein toxic to certain insect pests'],
    ['Organisms and Populations', 'Mutualism', 'an interaction between two species in which both benefit'],
    ['Ecosystem', 'Productivity', 'the rate of biomass production per unit area over a period of time'],
    ['Biodiversity and Conservation', 'Biodiversity hotspot', 'a region with very high species richness and endemism that is under threat'],
  ]);
  const PAPER_CLASSES = ['6', '7', '8', '9', '10', '12'];
  const paperSubjects = (g) => Object.keys(BANK).filter((k) => k.split('|')[1] === g).map((k) => k.split('|')[0]);

  /* ========================================================= paper generator */
  const AR_OPTS = ['Both A and R are true, and R is the correct explanation of A.', 'Both A and R are true, but R is not the correct explanation of A.', 'A is true, but R is false.', 'A is false, but R is true.'];
  const PAT = {
    s80: { total: 80, dur: 180, secs: [{ id: 'A', m: 1, parts: [['mcq', 16], ['ar', 4]] }, { id: 'B', m: 2, parts: [['vsa', 6]] }, { id: 'C', m: 3, parts: [['sa', 7]] }, { id: 'D', m: 5, parts: [['la', 3]], or: true }, { id: 'E', m: 4, parts: [['case', 3]] }] },
    m80: { total: 80, dur: 180, secs: [{ id: 'A', m: 1, parts: [['mcq', 18], ['ar', 2]] }, { id: 'B', m: 2, parts: [['vsa', 5]] }, { id: 'C', m: 3, parts: [['sa', 6]] }, { id: 'D', m: 5, parts: [['la', 4]], or: true }, { id: 'E', m: 4, parts: [['case', 3]] }] },
    x70: { total: 70, dur: 180, secs: [{ id: 'A', m: 1, parts: [['mcq', 12], ['ar', 4]] }, { id: 'B', m: 2, parts: [['vsa', 5]] }, { id: 'C', m: 3, parts: [['sa', 7]] }, { id: 'D', m: 4, parts: [['case', 2]] }, { id: 'E', m: 5, parts: [['la', 3]], or: true }] },
    t40: { total: 40, dur: 90, secs: [{ id: 'A', m: 1, parts: [['mcq', 8], ['ar', 2]] }, { id: 'B', m: 2, parts: [['vsa', 4]] }, { id: 'C', m: 3, parts: [['sa', 3]] }, { id: 'D', m: 5, parts: [['la', 1]], or: true }, { id: 'E', m: 4, parts: [['case', 2]] }] },
  };
  const MIX = { bal: { E: 0.3, A: 0.5, H: 0.2, label: 'Balanced', sub: '30 · 50 · 20' }, easy: { E: 0.4, A: 0.45, H: 0.15, label: 'Supportive', sub: '40 · 45 · 15' }, hard: { E: 0.2, A: 0.5, H: 0.3, label: 'Stretch', sub: '20 · 50 · 30' } };
  const DIFFL = { E: 'Easy', A: 'Average', H: 'Higher-order' };
  const TYPEL = { mcq: 'multiple-choice', ar: 'Assertion–Reason', vsa: 'very short answer', sa: 'short answer', la: 'long answer', case: 'case-based (source-based)' };
  const patternOf = (P) => PAT[P.size === 'pt' ? 't40' : P.subj === 'Mathematics' ? 'm80' : P.g === '12' ? 'x70' : 's80'];
  const fullMarks = (g, subj) => (subj === 'Mathematics' ? 80 : g === '12' ? 70 : 80);
  const shuffle = (arr, r) => arr.map((x) => [r.next(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const lcT = (t) => (/[’']|Theorem|Hardy|Williamson|^Bt |^sin/.test(t) || /^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
  const poolC = new Map();
  function pools(g, subj) {
    const key = subj + '|' + g; if (poolC.has(key)) return poolC.get(key);
    const chs = BANK[key] || []; const P = { mcq: [], ar: [], vsa: [], sa: [], la: [], case: [] };
    const allT = chs.flatMap((c, ci) => c.t.map((t) => ({ t, ci }))); const sci = subj !== 'Mathematics';
    chs.forEach((c, ci) => {
      (c.m || []).forEach((x, i) => P.mcq.push({ id: `${ci}m${i}`, ch: ci, type: 'mcq', q: x[0], opts: x[1], ans: x[2], diff: x[3], comp: !!x[4] }));
      (c.a || []).forEach((x, i) => P.ar.push({ id: `${ci}a${i}`, ch: ci, type: 'ar', A: x[0], R: x[1], code: x[2], diff: x[3], comp: true }));
      (c.v || []).forEach((x, i) => P.vsa.push({ id: `${ci}v${i}`, ch: ci, type: 'vsa', q: x[0], ans: x[1], diff: x[2], comp: false }));
      (c.s || []).forEach((x, i) => P.sa.push({ id: `${ci}s${i}`, ch: ci, type: 'sa', q: x[0], ans: x[1], diff: x[2], comp: !!x[3] }));
      (c.l || []).forEach((x, i) => P.la.push({ id: `${ci}l${i}`, ch: ci, type: 'la', q: x[0], ans: x[1], diff: x[2], comp: !!x[3] }));
      (c.k || []).forEach((x, i) => P.case.push({ id: `${ci}k${i}`, ch: ci, type: 'case', q: x[0], parts: x[1], ans: x[2], diff: 'A', comp: true }));
      // items generated from the chapter's key terms (used when the hand-written bank runs short)
      const pair = c.t[1] || (chs[(ci + 1) % chs.length] || c).t[0];
      c.t.forEach(([term, def], j) => {
        const r = V.seeded(V.hash(`${key}|${ci}|${j}`)); const dis = r.sample(allT.filter((x) => x.ci !== ci), 3);
        const o1 = shuffle([term, ...dis.map((x) => x.t[0])], r); const o2 = shuffle([cap(def), ...dis.map((x) => cap(x.t[1]))], r);
        P.mcq.push({ id: `${ci}g${j}a`, ch: ci, type: 'mcq', gen: 1, q: `Which term matches this description: “${cap(def)}”?`, opts: o1, ans: o1.indexOf(term), diff: 'E', comp: false });
        P.mcq.push({ id: `${ci}g${j}b`, ch: ci, type: 'mcq', gen: 1, q: `Which of the following best describes ${lcT(term)}?`, opts: o2, ans: o2.indexOf(cap(def)), diff: 'A', comp: false });
        P.vsa.push({ id: `${ci}g${j}v`, ch: ci, type: 'vsa', gen: 1, q: sci ? `What is meant by ${lcT(term)}? Give one example.` : `What is meant by ${lcT(term)}? Illustrate it with an example.`, ans: `${cap(lcT(term))} is ${def}. Award 1 mark for the meaning and 1 for a correct example.`, diff: 'E', comp: false });
        P.sa.push(j === 0 && c.t[1]
          ? { id: `${ci}g${j}s`, ch: ci, type: 'sa', gen: 1, q: `Distinguish between ${lcT(term)} and ${lcT(c.t[1][0])}, giving one example of each.`, ans: `${cap(lcT(term))}: ${def}. ${cap(lcT(c.t[1][0]))}: ${c.t[1][1]}. One mark each, plus one for the examples.`, diff: 'A', comp: false }
          : { id: `${ci}g${j}s`, ch: ci, type: 'sa', gen: 1, q: `Explain ${lcT(term)} with ${sci ? 'a suitable example or a labelled diagram' : 'a worked example'}.`, ans: `${cap(lcT(term))} is ${def}. Award marks for a correct ${sci ? 'example or diagram' : 'worked example'} and a clear explanation.`, diff: 'A', comp: true });
      });
      const [t1, d1] = c.t[0]; const [t2, d2] = pair;
      P.ar.push({ id: `${ci}ga`, ch: ci, type: 'ar', gen: 1, A: `${cap(lcT(t1))} is ${d1}.`, R: `${cap(lcT(t2))} is ${d2}.`, code: 'b', diff: 'A', comp: true });
      P.la.push({ id: `${ci}gl`, ch: ci, type: 'la', gen: 1, q: `With reference to the chapter “${c.c}”, explain ${lcT(t1)}${c.t[1] ? ` and ${lcT(c.t[1][0])}` : ''} in detail. Support your answer with ${sci ? 'a labelled diagram or an activity' : 'a worked example'} and one real-life application.`, ans: `${cap(lcT(t1))} is ${d1}.${c.t[1] ? ` ${cap(lcT(c.t[1][0]))} is ${c.t[1][1]}.` : ''} Award 2 marks for the explanation, 2 for the ${sci ? 'diagram or activity' : 'worked example'} and 1 for the application.`, diff: 'H', comp: true });
      P.case.push({ id: `${ci}gk`, ch: ci, type: 'case', gen: 1, q: `Students of Class ${g} made a poster on “${c.c}”. One panel said: “${cap(d1)}.” Another panel was about ${lcT(t2)}.`, parts: [['Name the idea described in the first panel.', 1], [sci ? 'Give one example of it from daily life or from an activity you have done.' : 'Give one example of it from a problem you have solved.', 1], [`Explain ${lcT(t2)} and how it connects to the idea in the first panel.`, 2]], ans: `${cap(lcT(t1))}. Any correct example. ${cap(lcT(t2))} is ${d2} — 1 mark for the explanation and 1 for a sensible link.`, diff: 'A', comp: true });
    });
    poolC.set(key, P); return P;
  }
  function buildPaper(P) {
    const key = P.subj + '|' + P.g; const chs = BANK[key] || []; const all = chs.map((_, i) => i);
    const selCh = P.ch && P.ch.length ? P.ch.filter((i) => i < chs.length) : all;
    const pat = patternOf(P); const pool = pools(P.g, P.subj); const mix = MIX[P.mix] || MIX.bal; const compT = (+P.comp || 40) / 100;
    const secs = []; let no = 0; const borrowed = new Set();
    pat.secs.forEach((sd) => {
      const r = V.seeded(V.hash(`${key}|${selCh.join('.')}|${sd.id}|${P.size}|${P.mix}|${P.comp}|${(P.seeds || {})[sd.id] || 0}`));
      const used = new Set(); const chUse = {}; const dm = { E: 0, A: 0, H: 0 }; let cm = 0, tm = 0; const qs = [];
      const take = (type) => {
        const cands = pool[type].filter((x) => !used.has(x.id)); const inSel = cands.filter((x) => selCh.includes(x.ch)); const list = inSel.length ? inSel : cands;
        if (!list.length) return null;
        const tot = tm + sd.m; const need = Object.keys(dm).map((d) => [d, mix[d] * tot - dm[d]]).sort((a, b) => b[1] - a[1])[0][0]; const compNeed = cm < compT * tot;
        let best = null, bs = Infinity;
        list.forEach((x) => { const s = (x.diff === need ? 0 : 2) + (x.gen ? 1.4 : 0) + (chUse[x.ch] || 0) * 1.3 + (compNeed !== !!x.comp ? 0.9 : 0) + r.next() * 1.1; if (s < bs) { bs = s; best = x; } });
        used.add(best.id); chUse[best.ch] = (chUse[best.ch] || 0) + 1; if (!selCh.includes(best.ch)) borrowed.add(best.ch);
        return best;
      };
      sd.parts.forEach(([type, n]) => { for (let i = 0; i < n; i++) { const it = take(type); if (!it) continue; dm[it.diff] += sd.m; tm += sd.m; if (it.comp) cm += sd.m; qs.push({ no: ++no, m: sd.m, it, alt: sd.or ? take(type) : null }); } });
      secs.push(Object.assign({}, sd, { qs, dm, cm, tm }));
    });
    const total = V.sum(secs, (s) => s.tm); const diff = { E: V.sum(secs, (s) => s.dm.E), A: V.sum(secs, (s) => s.dm.A), H: V.sum(secs, (s) => s.dm.H) };
    return { pat, secs, total, dur: pat.dur, selCh, borrowed: [...borrowed], chs, diff, comp: total ? V.sum(secs, (s) => s.cm) / total : 0, nQ: no };
  }
  const ansOf = (it) => (it.type === 'mcq' ? `(${'abcd'[it.ans]}) ${it.opts[it.ans]}` : it.type === 'ar' ? `(${it.code}) ${AR_OPTS['abcd'.indexOf(it.code)]}` : it.ans);
  function secNote(s) {
    const a = s.qs[0] ? s.qs[0].no : 0, b = s.qs.length ? s.qs[s.qs.length - 1].no : 0;
    if (s.id === 'A' && s.parts.length > 1) { const nm = s.parts[0][1]; return `Questions ${a}–${b} carry 1 mark each. Questions ${a}–${a + nm - 1} are multiple-choice; ${a + nm}–${b} are Assertion–Reason.`; }
    return `Questions ${a}–${b} are ${TYPEL[s.parts[0][0]]} questions of ${s.m} marks each${s.or ? ', with an internal choice in each' : ''}.`;
  }
  function itemHtml(it) {
    const e = V.esc;
    if (it.type === 'mcq') return `<p>${e(it.q)}</p><ol class="exp-o">${it.opts.map((x, i) => `<li><i>(${'abcd'[i]})</i> ${e(x)}</li>`).join('')}</ol>`;
    if (it.type === 'ar') return `<p><b>Assertion (A):</b> ${e(it.A)}</p><p><b>Reason (R):</b> ${e(it.R)}</p><ol class="exp-o one">${AR_OPTS.map((x, i) => `<li><i>(${'abcd'[i]})</i> ${e(x)}</li>`).join('')}</ol>`;
    if (it.type === 'case') return `<p>${e(it.q)}</p><ol class="exp-parts">${it.parts.map(([p, m], i) => `<li><i>(${['i', 'ii', 'iii', 'iv'][i]})</i> ${e(p)} <span class="exp-pm">(${m})</span></li>`).join('')}</ol>`;
    return `<p>${e(it.q)}</p>`;
  }
  const keyHtml = (it) => `<div class="exp-key"><b>Answer</b> ${V.esc(ansOf(it))}</div>`;
  function paperHtml(P, X, o = {}) {
    const sc = V.schoolOf(P.sid) || V.schoolOf(V.activeSchoolId()); const sci = P.subj !== 'Mathematics';
    const orSec = X.secs.filter((s) => s.or).map((s) => s.id).join(', ');
    const instr = [`This question paper has ${X.nQ} questions in five sections, A to E. All questions are compulsory.`, ...X.secs.map((s) => `Section ${s.id}: ${secNote(s)}`), `There is no overall choice; an internal choice is provided in Section ${orSec}.`, sci ? 'Draw neat, labelled diagrams wherever required.' : 'Draw neat figures wherever required. Take π = 22/7 unless stated otherwise. Calculators are not allowed.'];
    return `<div class="exp">
      <div class="exp-h"><b>${V.esc(sc ? sc.name : 'Aranya Education Society')}</b><span>${V.esc(P.title || 'Question paper')} · ${SESSION}</span>
        <div class="exp-meta"><span>Class ${V.esc(P.g)}</span><span>${V.esc(P.subj)}</span><span>Time: ${X.dur / 60} hour${X.dur > 60 ? 's' : ''}</span><span>Maximum marks: ${X.total}</span></div></div>
      <div class="exp-i"><b>General instructions</b><ol>${instr.map((x) => `<li>${V.esc(x)}</li>`).join('')}</ol></div>
      ${X.secs.map((s) => `<section class="exp-s"><div class="exp-sh"><div><h4>Section ${s.id}</h4><p>${V.esc(secNote(s))}</p></div>${o.regen ? V.ui.btn('Regenerate', { kind: 'ghost', size: 'xs', icon: 'refresh', act: 'regen', id: s.id, tip: `New questions for Section ${s.id}` }) : ''}</div>
        ${s.qs.map((q) => `<div class="exp-q"><span class="n">${q.no}.</span><div class="b">${itemHtml(q.it)}${o.key ? keyHtml(q.it) : ''}${q.alt ? `<div class="exp-or">OR</div>${itemHtml(q.alt)}${o.key ? keyHtml(q.alt) : ''}` : ''}${o.tags ? `<div class="exp-tag">${V.esc(X.chs[q.it.ch] ? X.chs[q.it.ch].c : '')} · ${DIFFL[q.it.diff]}${q.it.comp ? ' · competency' : ''}${q.it.gen ? ' · AI-generated' : ''}</div>` : ''}</div><span class="mk">${q.m}</span></div>`).join('')}</section>`).join('')}
    </div>`;
  }
  const PAPER_CSS = `.exp{max-width:760px;margin:0 auto}.exp-h{text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px}.exp-h b{display:block;font-size:17px}.exp-h span{display:block;font-size:13px;margin-top:2px}.exp-meta{display:flex;justify-content:space-between;margin-top:10px;font-size:12px;font-weight:600}.exp-i{font-size:12px;margin-bottom:10px}.exp-i ol{margin:4px 0 0 18px;padding:0}.exp-s{margin-top:16px;break-inside:auto}.exp-sh h4{font-size:14px;text-align:center;margin:0}.exp-sh p{font-size:11.5px;text-align:center;margin:2px 0 8px;color:#444}.exp-sh .btn{display:none}.exp-q{display:grid;grid-template-columns:28px 1fr 28px;gap:6px;padding:6px 0;break-inside:avoid;font-size:13px}.exp-q p{margin:0 0 4px}.exp-q .mk{text-align:right;font-weight:600}.exp-o{list-style:none;margin:2px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:2px 16px}.exp-o.one{grid-template-columns:1fr}.exp-o i,.exp-parts i{font-style:normal;margin-right:4px}.exp-parts{list-style:none;margin:4px 0 0;padding:0}.exp-pm{color:#555}.exp-or{text-align:center;font-weight:700;margin:6px 0;font-size:12px}.exp-key{margin-top:4px;font-size:12px;color:#1a5d2a}.exp-tag{display:none}`;

  /* =================================================================== styles */
  V.css('exams', `
    .ex-pick{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.panel-h>.ex-pick{justify-content:flex-end;max-width:58%}
    .ex-pick .sel{width:auto;min-width:96px;height:36px;font-size:13px;border-radius:11px}
    .ex-terms{display:flex;flex-direction:column}
    .ex-term{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 14px;border-radius:12px;cursor:pointer;text-align:left;width:100%}
    .ex-term:hover{background:var(--panel-2)}.ex-term.on{background:var(--brand-soft)}
    .ex-term i{width:10px;height:10px;border-radius:50%;background:var(--line-2)}.ex-term.live i{background:var(--brand);box-shadow:0 0 0 4px var(--brand-soft)}.ex-term.done i{background:var(--good)}
    .ex-term b{display:block;font-size:13.5px;font-weight:600}.ex-term small{display:block;font-size:12px;color:var(--ink-3)}
    .ex-ds td,.ex-ds th{white-space:nowrap}.ex-ds tr.today td{background:var(--brand-soft)}.ex-ds tr.past td{color:var(--ink-3)}
    .ex-ds .sj{display:inline-block;font-size:12.5px;font-weight:560;padding:2px 8px;border-radius:7px;background:color-mix(in srgb,var(--c) 13%,var(--panel));box-shadow:inset 2px 0 0 var(--c);margin:1px 2px 1px 0}
    .ex-seats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;padding:4px 16px 16px}
    .ex-seat{border-radius:9px;padding:6px 8px;background:color-mix(in srgb,var(--c) 11%,var(--panel));box-shadow:inset 3px 0 0 var(--c);min-width:0}
    .ex-seat b{display:block;font-size:12px;font-weight:620}.ex-seat small{display:block;font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ex-seat.empty{background:var(--panel-2);box-shadow:none}
    .ex-board{margin:2px 16px 8px;text-align:center;font-size:11.5px;color:var(--ink-3);padding:5px;border-radius:8px;background:var(--panel-2)}
    .ex-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--ink-2);padding:0 16px 6px}.ex-leg span{display:inline-flex;align-items:center;gap:6px}.ex-leg i{width:10px;height:10px;border-radius:3px;background:var(--c)}
    .ex-mk td{vertical-align:middle}.ex-mk .ex-in{width:66px;height:32px;text-align:right;font-variant-numeric:tabular-nums;padding:0 8px}
    .ex-mk .ex-in.err{border-color:var(--bad);background:var(--bad-soft);color:var(--bad)}.ex-mk .ex-in.ab{color:var(--warn);font-weight:600}
    .ex-mk .ex-in:disabled{opacity:.75;background:var(--panel-2);cursor:not-allowed}
    .ex-mk tr.flag td{background:color-mix(in srgb,var(--warn) 6%,transparent)}
    .ex-mk .tot{font-weight:600;font-variant-numeric:tabular-nums}
    .ex-flag{font-size:12px;color:var(--ink-2);white-space:nowrap}.ex-flag.bad{color:var(--bad)}.ex-flag.ai{color:var(--ai)}
    .ex-stat{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 10px;padding:2px 0 4px}
    .ex-stat b{display:block;font-size:20px;font-weight:640;font-variant-numeric:tabular-nums;letter-spacing:-.01em}.ex-stat small{font-size:12px;color:var(--ink-3)}
    .ex-rm{font-size:13px;line-height:1.55;color:var(--ink-2);white-space:normal;max-width:520px}
    .ex-rm.clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .ex-stream{display:flex;flex-direction:column;gap:12px;max-height:56vh;overflow:auto;padding-right:4px}
    .ex-stream .li{align-items:flex-start}
    .ex-steps{display:flex;flex-direction:column;gap:10px;margin:4px 0 6px}
    .ex-step{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--ink-3);transition:color .2s}
    .ex-step i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--panel-2);flex:none}
    .ex-step.on{color:var(--ink)}.ex-step.on i{background:var(--ai-soft);color:var(--ai)}.ex-step.done{color:var(--ink-2)}.ex-step.done i{background:var(--good-soft);color:var(--good)}
    .ex-step em{font-style:normal;margin-left:auto;font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
    .ex-set{display:flex;flex-direction:column;gap:14px}
    .ex-set .r{display:flex;flex-direction:column;gap:6px}.ex-set .r>span{font-size:12px;color:var(--ink-3);font-weight:560}
    .ex-chips{display:flex;flex-wrap:wrap;gap:6px}.ex-chips .chip{height:28px;font-size:12px;padding:0 10px}.ex-chips .chip.on{background:var(--brand-soft);color:var(--brand)}.ex-chips .chip:not(.on){color:var(--ink-3)}.ex-set .seg{flex-wrap:wrap;max-width:100%}.ex-set .r>small{font-size:11.5px;color:var(--ink-3)}
    .ex-ptool{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:10px 20px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--panel-2)}.ex-ptool label{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2);cursor:pointer}.ex-ptool .sp{flex:1}
    .ex-paper{padding:6px 26px 26px}
    .ex-paper .exp{max-width:none}
    .ex-paper .exp-h{text-align:center;padding:4px 0 14px;border-bottom:1px solid var(--line);margin-bottom:14px}
    .ex-paper .exp-h b{display:block;font-size:16px;font-weight:650}.ex-paper .exp-h span{display:block;font-size:13px;color:var(--ink-2);margin-top:2px}
    .ex-paper .exp-meta{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;font-size:12.5px;font-weight:560;color:var(--ink-2)}
    .ex-paper .exp-i{font-size:12.5px;color:var(--ink-2);padding-bottom:4px}.ex-paper .exp-i b{color:var(--ink);font-weight:600}.ex-paper .exp-i ol{margin:6px 0 0 18px;padding:0;display:grid;gap:3px}
    .ex-paper .exp-s{margin-top:18px}
    .ex-paper .exp-sh{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:12px 0 8px;border-top:1px solid var(--line)}
    .ex-paper .exp-sh h4{font-size:14.5px;font-weight:650;margin:0}.ex-paper .exp-sh p{font-size:12px;color:var(--ink-3);margin:2px 0 0}
    .ex-paper .exp-q{display:grid;grid-template-columns:30px minmax(0,1fr) 30px;gap:8px;padding:9px 0;font-size:13.5px;line-height:1.5}
    .ex-paper .exp-q+.exp-q{border-top:1px dashed var(--line)}
    .ex-paper .exp-q .n{font-weight:600;color:var(--ink-2)}.ex-paper .exp-q .mk{text-align:right;color:var(--ink-3);font-weight:600;font-size:12.5px}
    .ex-paper .exp-q p{margin:0 0 4px}
    .ex-paper .exp-o{list-style:none;margin:4px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:3px 18px;color:var(--ink-2)}.ex-paper .exp-o.one{grid-template-columns:1fr}
    .ex-paper .exp-o i,.ex-paper .exp-parts i{font-style:normal;color:var(--ink-3);margin-right:4px}
    .ex-paper .exp-parts{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px;color:var(--ink-2)}.ex-paper .exp-pm{color:var(--ink-3)}
    .ex-paper .exp-or{font-size:11.5px;font-weight:650;color:var(--ink-3);margin:8px 0;display:flex;align-items:center;gap:10px}.ex-paper .exp-or:before,.ex-paper .exp-or:after{content:"";flex:1;height:1px;background:var(--line)}
    .ex-paper .exp-key{margin-top:6px;font-size:12.5px;color:var(--good);background:var(--good-soft);border-radius:8px;padding:6px 10px}.ex-paper .exp-key b{font-weight:640;margin-right:4px}
    .ex-paper .exp-tag{margin-top:4px;font-size:11.5px;color:var(--ink-3)}
    .ex-bp td,.ex-bp th{padding:6px 5px;font-size:12px}.ex-bp td:first-child,.ex-bp th:first-child{padding-left:16px}.ex-bp td:last-child,.ex-bp th:last-child{padding-right:16px}.ex-bp td.c,.ex-bp th.c{text-align:center}.ex-bp tfoot td{font-weight:620;border-top:1px solid var(--line)}
    .ex-loc .badge{margin:1px 3px 1px 0}
    .ex-chk{display:flex;flex-direction:column}.ex-fi{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--panel-2);color:var(--ink-2);flex:none}
    .ex-chk .li{align-items:center}
  `);

  /* ================================================================= helpers */
  const sel = { sid: null, term: null, date: null, room: 0, dsTerm: null, dsBand: null, mterm: null, mg: null, msec: null, msubj: null, rterm: null, rgrade: '', cg: null, csec: null, openS: null, paper: null, locg: '' };
  /* counts real navigations (capture phase runs before the router's own listener); V.refresh() does not bump it */
  let navSeq = 0; window.addEventListener('hashchange', () => { navSeq++; }, true);
  function fixSel(ctx) {
    const ids = V.schools().map((s) => s.id);
    if (!V.isGroup()) sel.sid = V.state.ui.school; else if (!ids.includes(sel.sid)) sel.sid = ids[0];
    const q = (ctx && ctx.query) || {};
    /* a deep link is applied once on arrival — later re-renders keep whatever the user picked since */
    const qk = navSeq + location.hash; if (qk === sel.lastQ) return; sel.lastQ = qk;
    if (q.class) { const [g, s] = String(q.class).split('-'); sel.mg = g; sel.msec = s; sel.cg = g; sel.csec = s; }
    if (q.subject) sel.msubj = q.subject;
    if (q.term && TM[q.term]) { sel.mterm = q.term; sel.rterm = q.term; }
    if (q.student) sel.openS = q.student;
    if (q.g || q.s) { const P = paperState(); const was = P.g + '|' + P.subj; if (q.g && PAPER_CLASSES.includes(q.g)) P.g = q.g; const subs = paperSubjects(P.g); P.subj = q.s && subs.includes(q.s) ? q.s : subs.includes(P.subj) ? P.subj : subs[0]; if (P.g + '|' + P.subj !== was) { P.ch = null; P.seeds = {}; P.title = null; } }
  }
  function campusSel() { return V.isGroup() ? `<select class="sel" data-pick="sid">${V.schools().map((s) => `<option value="${s.id}" ${s.id === sel.sid ? 'selected' : ''}>${V.esc(s.short)}</option>`).join('')}</select>` : ''; }
  const subjColor = (s) => { const i = ['English', 'Mathematics', 'Science', 'Social Science', 'Hindi', 'Chemistry', 'Information Technology', 'Sanskrit'].indexOf(s); return `var(--s${i >= 0 ? i + 1 : (V.hash(s) % 8) + 1})`; };
  const sectionsOf = (sid) => 'ABCDE'.slice(0, (V.schoolOf(sid) || { sections: 1 }).sections).split('');
  function dropped(ids) {
    const k = ids.join(',') + '|' + ver; if (dropped.k === k) return dropped.v;
    const out = [];
    V.db.all('students').forEach((s) => {
      if (s.status !== 'Active' || !ids.includes(s.schoolId) || !exGrade(s.grade)) return;
      const hy = overall(TM.hy, s), p2 = overall(TM.pt2, s); if (hy == null || p2 == null || hy <= 0) return;
      const drop = (hy - p2) / hy; if (drop <= 0.15) return;
      const per = subjOf(s).map((x) => { const a = result(TM.hy, s, x), b = result(TM.pt2, s, x); return a && b && !a.ab && !b.ab ? { x, d: a.pct - b.pct, p: b.pct } : null; }).filter(Boolean);
      const w = V.sortBy(per, (y) => -y.d)[0];
      out.push({ s, hy, p2, drop, weak: w ? w.x : subjOf(s)[0], weakP: w ? w.p : p2 });
    });
    dropped.k = k; dropped.v = V.sortBy(out, (x) => -x.drop); return dropped.v;
  }
  function nudge(list, auto) {
    const nd = kvo('exNudge'); const tch = new Set();
    list.forEach((p) => { nd[lkey(p.t.id, p.sid, p.g, p.sec, p.subj)] = Date.now(); if (p.teacher) tch.add(p.teacher.id); });
    V.save();
    if (!list.length) return 'All marks are in — nobody to remind';
    V.log(`${auto ? 'Automation: ' : ''}marks-entry reminders sent to ${tch.size} teachers for ${list.length} sections (${list[0].t.short})`, { module: 'exams' });
    V.notify({ title: `Marks reminders sent (${list.length} sections)`, text: `${tch.size} subject teachers nudged on the staff app: ${list.slice(0, 3).map((p) => `${V.fmt.cls(p.g, p.sec)} ${p.subj}`).join(', ')}${list.length > 3 ? '…' : ''}`, tone: 'info', icon: 'send', href: 'exams/marks' });
    return `${tch.size} teacher${tch.size === 1 ? '' : 's'} reminded for ${list.length} sections`;
  }
  function enrolRemedial(list) {
    const rm = kvo('exRemedial'); list.forEach((d) => { rm[d.s.id] = { at: Date.now(), subj: d.weak }; }); V.save();
    const bySubj = V.countBy(list, (d) => d.weak); const top = V.sortBy(Object.entries(bySubj), (x) => -x[1]).slice(0, 3);
    V.log(`Enrolled ${list.length} students in two-week remedial groups (${top.map(([k, v]) => `${k} ${v}`).join(', ')}) after HY → PT-2 drop`, { module: 'exams' });
    V.notify({ title: `${list.length} students moved to remedial groups`, text: `${top.map(([k, v]) => `${k}: ${v}`).join(' · ')} — subject teachers and counsellors notified.`, tone: 'info', icon: 'heart', href: 'exams/results' });
    V.refresh(); return `${list.length} students enrolled · teachers and counsellors notified`;
  }
  function msgParents(list) {
    const m = kvo('exMsg'); const todo = list.filter((d) => !m[d.s.id]); todo.forEach((d) => { m[d.s.id] = Date.now(); }); V.save();
    if (!todo.length) return 'Parents of all these students have already been messaged';
    V.log(`Result-drop message sent to ${todo.length} parents with PTM slot and remedial plan`, { module: 'exams' });
    V.refresh(); return `${todo.length} parents messaged with a PTM slot and the remedial plan`;
  }
  function publishRoster(sid, t, iso, auto) {
    const R = roster(sid, t, iso); const rs = kvo('exRoster'); const k = `${sid}|${iso}`; rs[k] = Object.assign({}, rs[k] || {}, { n: Date.now() }); V.save();
    const who = new Set(R.rooms.flatMap((r) => r.inv.map((x) => x.id)));
    V.log(`${auto ? 'Automation: ' : ''}invigilation roster published for ${sname(sid)} · ${isoLabel(iso)} · ${R.rooms.length} rooms, ${who.size} invigilators`, { module: 'exams', schoolId: sid });
    V.notify({ title: `Invigilation roster published — ${isoLabel(iso)}`, text: `${sname(sid)}: ${R.rooms.length} rooms, ${who.size} invigilators notified with room, time and seating plan. No one invigilates their own subject.`, tone: 'good', icon: 'clipboard-check', schoolId: sid, href: 'exams' });
    return `${who.size} invigilators notified for ${isoLabel(iso)}`;
  }
  function nextExam(sid, t) { const days = examDays(sid, t).filter((d) => d >= TODAY); return days[0] || null; }

  /* ================================================================ insights */
  function insights(pg) {
    const ids = scopeIds(); const items = [];
    const pend = pendingList(ids);
    if (pend.length) {
      const nT = new Set(pend.map((p) => p.teacher && p.teacher.id).filter(Boolean)).size;
      items.push({ tone: 'warn', text: `**${pend.length} section${pend.length === 1 ? ' has' : 's have'} not entered ${pend[0].t.short} marks** for papers held in the last two days (${pend.slice(0, 3).map((p) => `${V.fmt.cls(p.g, p.sec)} ${p.subj}`).join(', ')}${pend.length > 3 ? '…' : ''}). Marks lock automatically three days after each paper.`, action: { label: `Remind ${nT} teacher${nT === 1 ? '' : 's'}`, icon: 'send', run: () => nudge(pend) }, secondary: { label: 'Enter marks', go: 'exams/marks' } });
    }
    const drop = dropped(ids); const open = drop.filter((d) => !kvo('exRemedial')[d.s.id]);
    if (drop.length) {
      const top = V.sortBy(Object.entries(V.countBy(drop, (d) => d.weak)), (x) => -x[1])[0];
      items.push(open.length
        ? { tone: 'bad', text: `**${drop.length} students fell more than 15%** from the Half-Yearly to PT-2 — ${top[1]} of them in ${top[0]}. I have drafted a two-week remedial plan for each, built around their weakest subject.`, action: { label: `Enrol ${open.length} in remedial`, icon: 'heart', run: () => enrolRemedial(open) }, secondary: { label: 'See who', go: 'exams/results' } }
        : { tone: 'good', text: `All **${drop.length} students** who fell more than 15% after the Half-Yearly are now in remedial groups. ${drop.filter((d) => !kvo('exMsg')[d.s.id]).length} parents have not been told yet.`, action: { label: 'Message parents', icon: 'message', run: () => msgParents(drop) } });
    }
    const loc = locStudents().map(locOf); const bad = loc.filter((x) => !x.ready);
    if (bad.length) {
      const ap = bad.filter((x) => x.issues.some((i) => i.k === 'ap')).length; const fee = bad.filter((x) => x.feeDue).length;
      items.push({ tone: 'warn', text: `**${bad.length} of ${loc.length} Class 10 & 12 candidates are not LOC-ready** — ${ap} without an APAAR ID, ${fee} with the board fee unpaid, the rest with record mismatches. The CBSE correction window closes on ${V.fmt.date(locDue, 'short')}.`, action: { label: 'Fix with AI', icon: 'sparkles', run: () => fixAll({ quiet: true }) }, secondary: { label: 'LOC readiness', go: 'exams/boards' } });
    }
    const t = liveTerm();
    for (const sid of ids) {
      const iso = nextExam(sid, t); if (!iso) continue;
      const R = roster(sid, t, iso); if (!R.rooms.length || R.st.n) continue;
      const du = Object.values(duties(sid, t)); const mx = du.length ? Math.max(...du) : 0;
      items.push({ tone: 'info', text: `**${isoLabel(iso)} invigilation roster for ${sname(sid)} is ready** — ${R.rooms.length} rooms, ${R.need} invigilators for ${R.cands} candidates. I left out ${R.own} teachers of ${R.subs.slice(0, 3).join(', ')}${R.away ? ` and ${R.away} away today` : ''}, and spread duties evenly (at most ${mx} per teacher this exam).`, action: { label: 'Publish & notify', icon: 'send', run: () => { const m = publishRoster(sid, t, iso); V.refresh(); return m; } }, secondary: { label: 'Seating plan', go: 'exams/schedule' } });
      break;
    }
    V.ai.strip(pg.ai, items.slice(0, 4));
  }

  /* ============================================================== automations */
  const AUTO = [
    { id: 'roster', name: 'Invigilation roster for the next exam day', when: 'Daily · 16:00 while exams are on', def: [16, 0, -1], prev: () => 'Next exam day’s roster drafted — waiting for you to publish', run: () => { let n = 0; const t = liveTerm(); scopeIds().forEach((sid) => { const iso = examDays(sid, t).find((d) => d > TODAY); if (iso) { publishRoster(sid, t, iso, true); n++; } }); return n ? `Rosters published for ${n} campus${n > 1 ? 'es' : ''}` : 'No exam day ahead — nothing to publish'; } },
    { id: 'nudge', name: 'Marks-entry reminders', when: 'Daily · 15:30 · papers older than 24 hours', def: [15, 30, -1], prev: () => 'Reminders sent to subject teachers', run: () => nudge(pendingList(scopeIds()), true) },
    { id: 'drop', name: 'Result-drop alert to counsellors', when: 'When a term’s marks are locked', def: [11, 10, -18], prev: () => 'Counsellors alerted for students who fell >15%', run: () => { const d = dropped(scopeIds()); V.log(`Automation: result-drop alert sent to counsellors for ${d.length} students`, { module: 'exams' }); return `${d.length} students flagged to counsellors`; } },
    { id: 'ds', name: 'Date sheet to parents', when: '7 days before each examination', def: [9, 0, -11], prev: () => 'Pre-Board I date sheet sent to Class 10 & 12 parents', run: () => { const t = TERMS.find((x) => statusOf(x) === 'upcoming') || TM.pb2; const n = V.db.scope('students', (s) => s.status === 'Active' && inTerm(t, s.grade)).length; V.log(`Automation: ${t.name} date sheet sent to ${n} parents`, { module: 'exams' }); return `${t.name} date sheet sent to ${V.fmt.num(n)} parents (English + Hindi)`; } },
    { id: 'loc', name: 'LOC readiness sweep', when: 'Mondays · 07:30 · Classes 10 & 12', def: [7, 30, -5], prev: () => 'Readiness report sent to principals', run: () => { const L = locStudents().map(locOf); const b = L.filter((x) => !x.ready).length; V.notify({ title: `LOC sweep: ${b} candidates need action`, text: `${L.length - b} of ${L.length} Class 10 & 12 candidates are ready. Window closes ${V.fmt.date(locDue, 'short')}.`, tone: b ? 'warn' : 'good', icon: 'shield-check', href: 'exams/boards' }); return `${L.length - b}/${L.length} candidates ready · principals notified`; } },
  ];
  function autosHtml() {
    const st = kvo('exAuto');
    return `<div class="list">${AUTO.map((a) => { const r = st[a.id]; const at = r ? r.at : V.at(a.def[0], a.def[1], a.def[2]); return `<div class="li"><span class="ico ai">${V.icon('workflow', 16)}</span><div class="t"><b>${V.esc(a.name)}</b><small>${V.esc(a.when)}</small><small>Last run ${V.fmt.dt(at)} · ${V.esc(r ? r.effect : a.prev())}</small><div style="margin-top:8px">${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'auto', id: a.id })}</div></div></div>`; }).join('')}</div>`;
  }
  async function runAuto(b) {
    const a = AUTO.find((x) => x.id === b.dataset.id); if (!a) return;
    b.classList.add('busy'); await V.ai.think(500, 900);
    const eff = a.run(); kvo('exAuto')[a.id] = { at: Date.now(), effect: eff }; V.save();
    V.log(`Automation “${a.name}” run manually — ${eff}`, { module: 'exams' }); V.toast(`**${a.name}** — ${eff}`, { tone: 'ai' }); V.refresh();
  }

  /* ================================================================== render */
  function render(root, ctx) {
    const tab = ctx.sub || 'schedule';
    ttC.clear(); fixSel(ctx);
    const t = liveTerm(); const sp = span(t); const pend = pendingList(scopeIds()).length;
    const pg = V.ui.page(root, {
      title: 'Exams & <b>results</b>', sub: [`${t.name} ${statusOf(t) === 'live' ? 'in progress' : 'next'} · ${V.fmt.date(sp.from, 'short')}–${V.fmt.date(sp.to, 'short')}`, `Session ${SESSION}`],
      tabs: [{ id: 'schedule', label: 'Schedule & invigilation' }, { id: 'marks', label: 'Marks entry', count: pend || null }, { id: 'results', label: 'Results' }, { id: 'report-cards', label: 'Report cards' }, { id: 'papers', label: 'Question papers' }, { id: 'boards', label: 'Board LOC' }],
      tab,
      actions: [{ label: 'Generate paper', icon: 'file', kind: 'ghost', onClick: () => V.go('exams/papers') }, { label: 'Enter marks', icon: 'edit', onClick: () => V.go('exams/marks') }],
    });
    insights(pg);
    ({ schedule: renderSchedule, marks: renderMarks, results: renderResults, 'report-cards': renderCards, papers: renderPapers, boards: renderBoards }[tab] || renderSchedule)(pg);
    pg.body.addEventListener('change', (e) => {
      const k = e.target.dataset.pick; if (!k) return; const v = e.target.value;
      if (k === 'mcls') { const [g, s] = v.split('|'); sel.mg = g; sel.msec = s; } else if (k === 'ccls') { const [g, s] = v.split('|'); sel.cg = g; sel.csec = s; } else sel[k] = v;
      if (k === 'sid') { sel.mg = null; sel.cg = null; sel.date = null; sel.room = 0; }
      if (k === 'date' || k === 'term') sel.room = 0;
      V.refresh();
    });
  }
  const clsOpts = (sid, grades, g, sec) => grades.flatMap((gg) => sectionsOf(sid).map((x) => `<option value="${gg}|${x}" ${gg === g && x === sec ? 'selected' : ''}>${V.esc(V.fmt.cls(gg, x))}</option>`)).join('');

  /* --------------------------------------------------------------- schedule */
  function renderSchedule(pg) {
    const ids = scopeIds(); const sid = sel.sid; const sc = V.schoolOf(sid);
    const t = TM[sel.term] || liveTerm(); sel.term = t.id;
    const days = examDays(sid, t);
    if (!sel.date || !days.includes(sel.date)) sel.date = days.find((d) => d >= TODAY) || days[days.length - 1] || null;
    const lt = liveTerm(); const todays = ids.map((id) => ({ id, R: examDays(id, lt).includes(TODAY) ? roster(id, lt, TODAY) : null, pend: pendingList([id]).length }));
    const papersToday = [...new Set(todays.flatMap((x) => (x.R ? x.R.papers.flatMap((p) => p.subs.map((s) => `${s} (${p.g === '12' ? 'XII' : p.g === '10' ? 'X' : p.g})`)) : [])))];
    const ld = examDays(ids[0], lt); const di = ld.indexOf(TODAY);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Current exam', value: lt.short, sub: statusOf(lt) === 'live' ? (di >= 0 ? `day ${di + 1} of ${ld.length} · ends ${V.fmt.date(span(lt).to, 'short')}` : `ends ${V.fmt.date(span(lt).to, 'short')}`) : `starts ${V.fmt.date(span(lt).from, 'short')}` },
      { label: 'Papers today', value: papersToday.length, sub: papersToday.length ? papersToday.slice(0, 2).join(', ') + (papersToday.length > 2 ? '…' : '') : 'No paper today' },
      { label: 'Candidates today', value: V.sum(todays, (x) => (x.R ? x.R.cands : 0)), sub: `${V.sum(todays, (x) => (x.R ? x.R.rooms.length : 0))} rooms · ${paperTime(lt)}` },
      { label: 'Invigilators on duty', value: V.sum(todays, (x) => (x.R ? x.R.need : 0)), sub: todays.some((x) => x.R && !x.R.st.n) ? 'roster awaiting publish' : 'rosters published' },
      { label: 'Marks pending', value: V.sum(todays, (x) => x.pend), sub: 'sections · auto-lock after 3 days', tone: V.sum(todays, (x) => x.pend) ? 'warn' : 'good', href: 'exams/marks' },
    ])}
    ${V.isGroup() ? `<div class="mt">${V.ui.panel({ title: 'Campus comparison', sub: `${lt.name} · today and marks status`, flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th>Exam status</th><th class="r">Candidates today</th><th class="r">Rooms</th><th>Roster</th><th class="r">Marks pending</th><th class="r">LOC ready</th></tr></thead><tbody>${todays.map((x) => { const s = V.schoolOf(x.id); const L = V.db.all('students').filter((y) => y.schoolId === x.id && y.status === 'Active' && BOARD.has(y.grade)).map(locOf); const dd = examDays(x.id, lt); return `<tr><td><b style="font-weight:560">${V.esc(s.short)}</b><div class="muted" style="font-size:12px">${V.esc(s.campus || s.city || '')}</div></td><td>${dd.length ? `${dd.filter((d) => d < TODAY).length} of ${dd.length} exam days done` : '<span class="muted">No board classes</span>'}</td><td class="r num">${x.R ? x.R.cands : '—'}</td><td class="r num">${x.R ? x.R.rooms.length : '—'}</td><td>${x.R ? V.ui.badge(x.R.st.n ? 'Published' : 'Draft', x.R.st.n ? 'good' : 'warn') : '<span class="muted">—</span>'}</td><td class="r num">${x.pend}</td><td class="r">${L.length ? `<span class="num">${Math.round((L.filter((y) => y.ready).length / L.length) * 100)}%</span>` : '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></div>` })}</div>` : ''}
    <div class="grid mt" style="grid-template-columns:minmax(250px,1fr) minmax(0,2.6fr);align-items:start">
      ${V.ui.panel({ title: 'Exam calendar', sub: `Session ${SESSION} · CBSE scheme`, flush: true, body: `<div class="ex-terms">${TERMS.map((x) => { const s = span(x); const st = statusOf(x); return `<button type="button" class="ex-term ${st} ${x.id === t.id ? 'on' : ''}" data-act="term" data-id="${x.id}"><i></i><span><b>${V.esc(x.name)}</b><small>${V.fmt.date(s.from, 'short')} – ${V.fmt.date(s.to, 'short')} · ${x.who === 'board' ? 'Classes 10 & 12' : x.who === 'rest' ? 'Classes 1–9, 11' : 'Classes 1–12'}</small></span>${V.ui.badge(st === 'done' ? 'Done' : st === 'live' ? 'Live' : 'Upcoming', st === 'done' ? 'neutral' : st === 'live' ? 'brand' : 'info')}</button>`; }).join('')}</div>` })}
      <section class="panel" id="ex-ds"></section>
    </div>
    <div class="grid mt" style="grid-template-columns:minmax(0,2.2fr) minmax(280px,1fr);align-items:start">
      <section class="panel" id="ex-rs"></section>
      <div class="stack">
        ${V.ui.panel({ title: 'Candidates per exam day', sub: `${V.esc(sc.short)} · ${V.esc(t.short)}`, body: '<div id="ex-cpd"></div>' })}
        ${V.ui.panel({ title: 'Duty balance', sub: 'Invigilation duties this exam · AI rotates evenly', body: '<div id="ex-du"></div>' })}
      </div>
    </div>
    <div class="grid mt" style="grid-template-columns:minmax(0,2.2fr) minmax(280px,1fr);align-items:start">
      <section class="panel" id="ex-seat"></section>
      ${V.ui.panel({ title: 'Automations', sub: 'Exam-cell rules that run on their own', flush: true, body: autosHtml() })}
    </div>`;
    drawDatesheet(pg.body.querySelector('#ex-ds'), sid, t);
    const R = sel.date ? roster(sid, t, sel.date) : null;
    drawRoster(pg.body.querySelector('#ex-rs'), sid, t, days, R);
    drawSeats(pg.body.querySelector('#ex-seat'), sid, t, R);
    const cpd = days.map((d) => roster(sid, t, d).cands);
    if (days.length) V.chart.bar(pg.body.querySelector('#ex-cpd'), { labels: days.map((d) => isoLabel(d).replace(/ \w+$/, '')), series: [{ name: 'Candidates', values: cpd, colors: days.map((d) => (d === TODAY ? 'var(--brand)' : d < TODAY ? 'var(--s4)' : 'var(--s1)')) }], height: 190 });
    else pg.body.querySelector('#ex-cpd').innerHTML = V.ui.empty(`No ${t.short} papers at ${sc.short}`, 'calendar');
    const du = duties(sid, t); const top = V.sortBy(Object.entries(du), (x) => -x[1]).slice(0, 7);
    pg.body.querySelector('#ex-du').innerHTML = top.length ? '' : V.ui.empty('No invigilation needed for this exam', 'users');
    if (top.length) V.chart.hbar(pg.body.querySelector('#ex-du'), { items: top.map(([id, n]) => { const s = V.db.get('staff', id); return { label: s ? short(s.name) : id, sub: s ? s.subject || s.role : '', value: n, color: 'var(--s2)' }; }), fmt: (v) => `${v} dut${v === 1 ? 'y' : 'ies'}` });
    V.bind(pg.body, {
      term: (b) => { sel.term = b.dataset.id; sel.date = null; sel.room = 0; V.refresh(); },
      auto: (b) => runAuto(b),
    });
  }
  function drawDatesheet(el, sid, t) {
    const sc = V.schoolOf(sid); const grades = termGrades(t, sc);
    const bands = [...new Set(grades.map((g) => V.gradeBand(g)))];
    if (!bands.includes(sel.dsBand)) sel.dsBand = bands.includes('Secondary') ? 'Secondary' : bands[0];
    const bg = grades.filter((g) => V.gradeBand(g) === sel.dsBand);
    const dates = [...new Set(bg.flatMap((g) => termSubjects(t, g).map((x) => V.iso(paperDate(t, g, x)))))].sort();
    el.innerHTML = `<div class="panel-h"><div><h3>Date sheet — ${V.esc(t.name)}</h3><p>${V.esc(sc.short)} · ${paperTime(t)} · ${t.kind === 'pt' ? 'one paper a day' : t.id === 'pb1' ? 'board-style gaps before core papers' : 'a study day between papers'} · no student has two papers on one day</p></div><div class="ex-pick">${campusSel()}${bands.length > 1 ? V.ui.seg(bands.map((b) => ({ id: b, label: b === 'Senior Secondary' ? 'Senior' : b })), sel.dsBand, 'band') : ''}${V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'dsprint', tip: 'Print date sheet' })}</div></div>
      ${bg.length ? `<div class="twrap"><table class="tbl ex-ds"><thead><tr><th>Date</th>${bg.map((g) => `<th>${V.esc(V.fmt.grade(g))}</th>`).join('')}</tr></thead><tbody>${dates.map((d) => `<tr class="${d === TODAY ? 'today' : d < TODAY ? 'past' : ''}"><td><b style="font-weight:600">${isoLabel(d)}</b>${d === TODAY ? ' ' + V.ui.badge('Today', 'brand', { dot: false }) : ''}</td>${bg.map((g) => { const subs = termSubjects(t, g).filter((x) => V.iso(paperDate(t, g, x)) === d); return `<td>${subs.length ? subs.map((x) => `<span class="sj" style="--c:${subjColor(x)}">${V.esc(x)}</span>`).join('') : '<span class="muted">—</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="panel-b">${V.ui.empty(`${t.name} is not held for these classes at ${sc.short}`, 'calendar')}</div>`}`;
    V.bind(el, {
      band: (b) => { sel.dsBand = b.dataset.v; drawDatesheet(el, sid, t); },
      dsprint: () => {
        const rows = dates.map((d) => `<tr><td>${isoLabel(d)}</td>${bg.map((g) => `<td>${termSubjects(t, g).filter((x) => V.iso(paperDate(t, g, x)) === d).join(' / ') || '—'}</td>`).join('')}</tr>`).join('');
        V.ui.print(`${t.name} date sheet`, `<h2>${V.esc(sc.name)}</h2><p>${V.esc(t.name)} ${SESSION} · Date sheet · ${V.esc(sel.dsBand)} · ${paperTime(t)}</p><table><thead><tr><th>Date</th>${bg.map((g) => `<th>${V.fmt.grade(g)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><p style="margin-top:18px;font-size:12px">Students must report 20 minutes before the paper with their admit card. Reading time: 15 minutes.</p>`);
        V.log(`Printed ${t.name} date sheet (${sel.dsBand}) for ${sc.short}`, { module: 'exams', schoolId: sid });
      },
    });
  }
  function drawRoster(el, sid, t, days, R) {
    const sc = V.schoolOf(sid);
    const head = `<div class="panel-h"><div><h3>Invigilation roster${sel.date ? ' — ' + isoLabel(sel.date) : ''}</h3><p>${R && R.rooms.length ? `${R.rooms.length} rooms · ${R.need} invigilators · ${R.cands} candidates · excludes ${R.own} own-subject teachers${R.away ? ` and ${R.away} away today` : ''}` : 'No paper on this day'}</p></div><div class="ex-pick">${days.length ? `<select class="sel" data-pick="date">${days.map((d) => `<option value="${d}" ${d === sel.date ? 'selected' : ''}>${isoLabel(d)}${d === TODAY ? ' · today' : ''}</option>`).join('')}</select>` : ''}${R && R.rooms.length ? V.ui.btn('Regenerate', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'regen', tip: 'Re-run the AI roster with a fresh rotation' }) + (R.st.n ? V.ui.badge('Published ' + V.fmt.rel(R.st.n), 'good') : V.ui.btn('Publish & notify', { kind: 'primary', size: 'sm', icon: 'send', act: 'pub' })) : ''}</div></div><div id="ex-rt"></div>`;
    el.innerHTML = head;
    if (!R || !R.rooms.length) { el.querySelector('#ex-rt').innerHTML = `<div class="panel-b">${V.ui.empty(`No ${t.short} paper at ${sc.short} on this day`, 'calendar')}</div>`; return; }
    const du = duties(sid, t);
    V.ui.table(el.querySelector('#ex-rt'), {
      rows: R.rooms.map((r, i) => Object.assign(r, { id: 'r' + i, i })), pageSize: 8, search: 'Search room or teacher…', searchKeys: ['name', (r) => r.inv.map((x) => x.name).join(' '), (r) => r.groups.join(' ')],
      columns: [
        { key: 'name', label: 'Room', render: (r) => `<b style="font-weight:560;white-space:nowrap">${V.esc(r.name)}</b><div class="muted" style="font-size:12px">${r.seats.length} seats</div>` },
        { key: 'g', label: 'Seated', render: (r) => `<span class="ink2" style="white-space:nowrap">${V.esc(r.groups.join(' + '))}</span><div class="muted" style="font-size:12px">${V.esc(r.subs.join(', '))}</div>` },
        { key: 'inv', label: 'Invigilators', render: (r) => `<div class="row gap-s" style="flex-wrap:wrap">${r.inv.map((x, j) => `<button type="button" class="chip" data-ract="swap" data-j="${j}" title="Swap invigilator">${V.ui.avatar(x.name, { size: 20 })}<span>${V.esc(short(x.name))}</span><small class="muted">${V.esc(x.subject || x.role)} · ${du[x.id] || 0}</small></button>`).join('')}</div>` },
        { key: 'p', label: '', align: 'r', render: () => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'grid', tip: 'Show seating', attrs: 'data-ract="seat"' }) },
      ],
      actions: {
        seat: (r) => { sel.room = r.i; drawSeats(document.getElementById('ex-seat'), sid, t, R); document.getElementById('ex-seat').scrollIntoView({ behavior: 'smooth', block: 'start' }); },
        swap: (r, b) => {
          const j = +b.dataset.j; const on = new Set(R.rooms.flatMap((x) => x.inv.map((y) => y.id)));
          const alts = V.sortBy(R.pool.filter((x) => !on.has(x.id)), (x) => du[x.id] || 0).slice(0, 6);
          V.ui.menu(b, [{ header: `Replace ${short(r.inv[j].name)} — free, not teaching ${R.subs[0] || 'this subject'}` }, ...alts.map((x) => ({ label: x.name, sub: `${x.subject || x.role} · ${du[x.id] || 0} duties this exam`, icon: 'user', run: () => {
            const rs = kvo('exRoster'); const k = `${sid}|${sel.date}`; rs[k] = rs[k] || {}; rs[k].sw = rs[k].sw || {}; rs[k].sw[`${r.i}|${j}`] = x.id; V.save();
            V.log(`Invigilator swap ${isoLabel(sel.date)} ${r.name}: ${short(r.inv[j].name)} → ${short(x.name)}`, { module: 'exams', schoolId: sid });
            V.toast(`**${short(x.name)}** now invigilates ${r.name}${rs[k].n ? ' — they have been notified' : ''}`, { tone: 'good' }); V.refresh();
          } }))]);
        },
      },
    });
    V.bind(el, {
      regen: async (b) => { b.classList.add('busy'); await V.ai.think(600, 1000); const rs = kvo('exRoster'); const k = `${sid}|${sel.date}`; rs[k] = { seed: ((rs[k] && rs[k].seed) || 0) + 1 }; V.save(); const R2 = roster(sid, t, sel.date); const d2 = Object.values(duties(sid, t)); V.log(`AI regenerated the invigilation roster for ${sname(sid)} · ${isoLabel(sel.date)}`, { module: 'exams', schoolId: sid }); V.toast(`Roster regenerated — ${R2.rooms.length} rooms, ${R2.need} invigilators, 0 own-subject duties, at most ${Math.max(...d2)} per teacher`, { tone: 'ai' }); V.refresh(); },
      pub: () => { V.toast(publishRoster(sid, t, sel.date), { tone: 'good' }); V.refresh(); },
    });
  }
  function drawSeats(el, sid, t, R) {
    if (!el) return;
    if (!R || !R.rooms.length) { el.innerHTML = `<div class="panel-h"><div><h3>Seating plan</h3><p>Alternate classes in adjacent columns</p></div></div><div class="panel-b">${V.ui.empty('No paper on this day', 'grid')}</div>`; return; }
    const ri = V.clamp(+sel.room || 0, 0, R.rooms.length - 1); const r = R.rooms[ri];
    const labels = [...new Set(r.seats.map((x) => x.k))]; const cols = ['var(--s1)', 'var(--s3)', 'var(--s5)', 'var(--s2)', 'var(--s6)'];
    const grid = []; for (let row = 0; row < ROWS + (t.kind === 'pt' ? 2 : 0); row++) for (let c = 0; c < COLS; c++) { const s = r.seats.find((x) => x.col === c && x.row === row); if (s || row < ROWS) grid.push(s); }
    el.innerHTML = `<div class="panel-h"><div><h3>Seating plan — ${V.esc(r.name)}</h3><p>${t.kind === 'pt' ? 'Periodic tests are written in the home classroom' : 'AI alternates classes column by column so no two neighbours share a paper'} · ${r.seats.length} candidates</p></div><div class="ex-pick"><select class="sel" data-pick="room">${R.rooms.map((x, i) => `<option value="${i}" ${i === ri ? 'selected' : ''}>${V.esc(x.name)}</option>`).join('')}</select>${V.ui.btn('Print all rooms', { kind: 'soft', size: 'sm', icon: 'printer', act: 'seatprint' })}</div></div>
      <div class="ex-leg">${labels.map((k, i) => { const s = r.seats.find((x) => x.k === k); const lab = t.kind === 'pt' ? r.groups[0] : (R.papers.length > 1 ? `Class ${s.g}` : V.fmt.cls(s.g, s.s.section)); return `<span style="--c:${cols[i % cols.length]}"><i></i>${V.esc(lab)}</span>`; }).join('')}<span style="margin-left:auto">Invigilators: ${r.inv.map((x) => V.esc(short(x.name))).join(', ')}</span></div>
      <div class="ex-board">Board · invigilator’s desk</div>
      <div class="ex-seats">${grid.map((x) => (x ? `<div class="ex-seat" style="--c:${cols[labels.indexOf(x.k) % cols.length]}"><b>${V.esc(V.fmt.cls(x.g, x.s.section))} · ${x.s.roll}</b><small>${V.esc(x.s.name)}</small></div>` : '<div class="ex-seat empty"><small>—</small></div>')).join('')}</div>`;
    V.bind(el, {
      seatprint: () => {
        const html = R.rooms.map((rm) => { const rows = []; for (let row = 0; row < ROWS + (t.kind === 'pt' ? 2 : 0); row++) { const cells = []; for (let c = 0; c < COLS; c++) { const s = rm.seats.find((x) => x.col === c && x.row === row); cells.push(`<td>${s ? `<b>${V.fmt.cls(s.g, s.s.section)} · ${s.s.roll}</b><br>${V.esc(s.s.name)}` : ''}</td>`); } if (cells.some((c) => c !== '<td></td>')) rows.push(`<tr>${cells.join('')}</tr>`); } return `<section style="page-break-after:always"><h2>${V.esc(rm.name)}</h2><p>${V.esc(t.name)} · ${isoLabel(sel.date)} · ${paperTime(t)} · ${V.esc(rm.subs.join(', '))}<br>Invigilators: ${rm.inv.map((x) => V.esc(x.name)).join(', ')}</p><p style="text-align:center;font-size:11px;color:#666">— Board —</p><table class="seat">${rows.join('')}</table></section>`; }).join('');
        V.ui.print(`Seating plan ${isoLabel(sel.date)}`, html, '.seat td{border:1px solid #ccc;width:16.6%;height:52px;vertical-align:top;font-size:11px}');
        V.log(`Printed seating plans for ${R.rooms.length} rooms · ${isoLabel(sel.date)}`, { module: 'exams', schoolId: sid });
      },
    });
  }

  /* ------------------------------------------------------------------ marks */
  const NW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const NT = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90 };
  function wordsToNums(raw) {
    const t = String(raw || '').toLowerCase().replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d)).replace(/रोल/g, ' roll ').replace(/अनुपस्थित|गैरहाजिर|ग़ैरहाज़िर/g, ' ab ').replace(/[,.;:!?।]/g, ' ').replace(/-/g, ' ');
    const toks = t.split(/\s+/).filter(Boolean); const out = [];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (w === 'hundred' || w === 'sau') out.push('100');
      else if (NT[w] != null) { let v = NT[w]; if (NW[toks[i + 1]] != null && NW[toks[i + 1]] > 0 && NW[toks[i + 1]] < 10) { v += NW[toks[i + 1]]; i++; } out.push(String(v)); }
      else if (NW[w] != null) out.push(String(NW[w]));
      else out.push(w);
    }
    return out.join(' ');
  }
  function parseMarks(raw) {
    const t = wordsToNums(raw).replace(/\broll\s*(no|number|num)?\b/g, 'roll'); const map = {};
    const re = /roll\s*(\d{1,3})\s*(?:got|has|scored|score|marks?|ko|ke|ka|mein|is|=)?\s*(\d{1,3}(?:\.5)?|ab|absent|anupasthit|gairhazir)\b/g; let m;
    while ((m = re.exec(t))) map[+m[1]] = /^\d/.test(m[2]) ? +m[2] : 'AB';
    return map;
  }
  const prevTermOf = (t, g) => { const i = TERMS.indexOf(t); for (let k = i - 1; k >= 0; k--) if (inTerm(TERMS[k], g)) return TERMS[k]; return null; };
  function renderMarks(pg) {
    const sid = sel.sid; const sc = V.schoolOf(sid); const grades = sc.grades.filter(exGrade);
    if (!grades.length) { pg.body.innerHTML = V.ui.empty(`${sc.short} has no examined classes`, 'award'); return; }
    if (!sel.mg || !grades.includes(sel.mg)) {
      const p = pendingList([sid])[0];
      if (p) Object.assign(sel, { mterm: p.t.id, mg: p.g, msec: p.sec, msubj: p.subj });
      else Object.assign(sel, { mterm: 'pt2', mg: grades.includes('9') ? '9' : grades[grades.length - 1], msec: 'A', msubj: 'Mathematics' });
    }
    if (!sectionsOf(sid).includes(sel.msec)) sel.msec = 'A';
    const g = sel.mg, sec = sel.msec;
    const terms = TERMS.filter((x) => inTerm(x, g) && statusOf(x) !== 'upcoming');
    let t = TM[sel.mterm]; if (!terms.includes(t)) t = terms[terms.length - 1]; sel.mterm = t.id;
    const subs = termSubjects(t, g); if (!subs.includes(sel.msubj)) sel.msubj = subs.includes('Mathematics') ? 'Mathematics' : subs[0];
    const subj = sel.msubj; const cls = V.fmt.cls(g, sec); const mx = maxOf(t, g, subj); const st = entry(t, sid, g, sec, subj); const d = paperDate(t, g, subj);
    const studs = V.sortBy(V.studentsOf(sid, g, sec).filter((s) => takes(s, subj)), (s) => s.roll);
    const teacher = teacherOf(sid, g, sec, subj); const pt = prevTermOf(t, g); const lk = lkey(t.id, sid, g, sec, subj);
    const picker = `<div class="ex-pick">${campusSel()}<select class="sel" data-pick="mterm">${terms.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${V.esc(x.name)}</option>`).join('')}</select><select class="sel" data-pick="mcls">${clsOpts(sid, grades, g, sec)}</select><select class="sel" data-pick="msubj">${subs.map((x) => `<option ${x === subj ? 'selected' : ''}>${V.esc(x)}</option>`).join('')}</select></div>`;
    if (st === 'soon' || st === 'na') {
      pg.body.innerHTML = `<section class="panel"><div class="panel-h"><div><h3>${V.esc(cls)} · ${V.esc(subj)} · ${V.esc(t.short)}</h3><p>${d ? `Paper on ${dLabel(d)}, ${paperTime(t)}` : 'Not examined this term'}</p></div>${picker}</div><div class="panel-b">${V.ui.empty(d ? `Marks entry opens after the paper on ${dLabel(d)}.` : 'This subject is not examined in this term.', 'clock')}</div></section>`;
      return;
    }
    const lockedNow = st === 'locked'; const ov = kvo('exMarks');
    const valOf = (s) => ov[`${t.id}|${s.id}|${subj}`] || (st === 'pending' ? null : derived(t, s, subj));
    const res = studs.map((s) => { const m = valOf(s); return { s, m, r: m ? calc(t, g, subj, m) : null, prev: pt ? result(pt, s, subj) : null }; });
    const done = res.filter((x) => x.r); const S = stats(done.filter((x) => !x.r.ab).map((x) => x.r.pct));
    const others = sectionsOf(sid).filter((x) => x !== sec).map((x) => { const L = V.studentsOf(sid, g, x).filter((s) => takes(s, subj)).map((s) => result(t, s, subj)).filter((r) => r && !r.ab); return { x, a: L.length ? V.avg(L, (r) => r.pct) : null }; }).filter((x) => x.a != null);
    const prevAvg = pt ? stats(res.map((x) => (x.prev && !x.prev.ab ? x.prev.pct : null))) : null;
    const flagOf = (x) => { if (!x.r) return null; if (x.r.ab) return ['Absent', 'ai']; if (x.prev && !x.prev.ab && Math.abs(x.r.pct - x.prev.pct) >= 25) { const dd = Math.round(x.r.pct - x.prev.pct); return [`${dd > 0 ? '+' : ''}${dd} vs ${pt.short} — re-check`, 'ai']; } if (mx.ia && +x.m.ia >= mx.ia * 0.9 && !x.r.ab && +x.m.th < mx.th * 0.4) return ['Internal looks high', 'ai']; if (x.r.pct < 33) return ['Below pass', 'bad']; return null; };
    const flags = res.map((x) => ({ x, f: flagOf(x) })).filter((y) => y.f && y.f[1] === 'ai' && y.f[0] !== 'Absent');
    const cell = (s, k, max, v) => `<td class="r"><input class="inp ex-in ${v === 'AB' ? 'ab' : ''}" data-k="${k}" data-max="${max}" value="${v == null ? '' : V.esc(v)}" ${lockedNow ? 'disabled' : ''} inputmode="${k === 'th' ? 'text' : 'numeric'}" aria-label="${k} marks for roll ${s.roll}"></td>`;
    const othersAvg = others.length ? V.avg(others, (x) => x.a) : null;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Students', value: studs.length, sub: `${cls} · ${subj}` },
      { label: 'Entered', value: `${done.length}/${studs.length}`, sub: st === 'pending' ? 'marks pending' : lockedNow ? 'locked' : 'editable', tone: done.length < studs.length ? 'warn' : 'good' },
      { label: 'Class average', value: S ? `${S.mean.toFixed(1)}%` : '—', sub: othersAvg != null ? `other sections ${othersAvg.toFixed(1)}%` : 'only section', tone: S && othersAvg != null ? (S.mean >= othersAvg ? 'good' : 'warn') : undefined },
      { label: 'Pass rate', value: S ? S.pass : '—', fmt: S ? 'pct' : undefined, sub: 'at 33% or above' },
      { label: 'Highest', value: S ? `${Math.round(S.max)}%` : '—', sub: S ? `lowest ${Math.round(S.min)}%` : '' },
    ])}
    <div class="grid mt" style="grid-template-columns:minmax(0,2.6fr) minmax(270px,1fr);align-items:start">
      <section class="panel">
        <div class="panel-h"><div><h3>${V.esc(cls)} · ${V.esc(subj)} · ${V.esc(t.short)} ${lockedNow ? V.ui.badge('Locked', 'neutral') : st === 'pending' ? V.ui.badge('Marks pending', 'warn') : V.ui.badge('Open', 'info')} <span id="mk-dirty"></span></h3><p>Paper ${dLabel(d)} · max ${mx.th} theory${mx.pr ? ` + ${mx.pr} practical` : ''}${mx.ia ? ` + ${mx.ia} internal` : ''} · ${teacher ? V.esc(teacher.name) : 'Subject teacher'} · type AB for absent</p></div>${picker}</div>
        <div class="row gap-s" style="padding:0 16px 10px;flex-wrap:wrap">${lockedNow ? V.ui.btn('Unlock for moderation', { kind: 'soft', size: 'sm', icon: 'key', act: 'unlock' }) : `${V.ui.btn('Fill by voice', { kind: 'soft', size: 'sm', icon: 'mic', act: 'voice' })}${mx.ia || mx.pr ? V.ui.btn(`AI: fill ${mx.ia ? 'internals' : 'practicals'}`, { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'aifill' }) : ''}${V.ui.btn('Save', { kind: 'soft', size: 'sm', icon: 'check', act: 'save' })}${V.ui.btn('Lock & submit', { kind: 'primary', size: 'sm', icon: 'lock', act: 'lock' })}`}<span class="muted" style="font-size:12.5px;margin-left:auto" id="mk-sum"></span></div>
        <div class="twrap"><table class="tbl ex-mk"><thead><tr><th>Roll</th><th>Student</th><th class="r">Theory /${mx.th}</th>${mx.pr ? `<th class="r">Practical /${mx.pr}</th>` : ''}${mx.ia ? `<th class="r">Internal /${mx.ia}</th>` : ''}<th class="r">Total /${mx.tot}</th><th class="r">%</th><th>Grade</th><th>AI check</th></tr></thead>
        <tbody>${res.map((x) => { const f = flagOf(x); return `<tr data-id="${x.s.id}" data-roll="${x.s.roll}" class="${f && f[1] !== 'bad' && f[0] !== 'Absent' ? 'flag' : ''}"><td class="num">${x.s.roll}</td><td><div class="who">${V.ui.avatar(x.s.name, { size: 28 })}<div style="min-width:0"><b class="ellip">${V.esc(x.s.name)}</b><small>${pt ? `${pt.short} ${x.prev ? (x.prev.ab ? 'AB' : pctS(x.prev.pct)) : '—'}` : ''}</small></div></div></td>${cell(x.s, 'th', mx.th, x.m ? x.m.th : null)}${mx.pr ? cell(x.s, 'pr', mx.pr, x.m ? x.m.pr : null) : ''}${mx.ia ? cell(x.s, 'ia', mx.ia, x.m ? x.m.ia : null) : ''}<td class="r tot">${x.r ? x.r.tot : '—'}</td><td class="r num pc">${x.r ? (x.r.ab ? '—' : pctS(x.r.pct)) : '—'}</td><td class="gr">${x.r ? V.ui.badge(x.r.grade, x.r.ab ? 'warn' : toneOf(x.r.pct), { dot: false }) : ''}</td><td class="fl">${f ? `<span class="ex-flag ${f[1]}">${V.esc(f[0])}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
      </section>
      <div class="stack">
        ${V.ui.panel({ title: 'Moderation', sub: `${t.short} · ${subj}`, body: S ? `<div class="ex-stat"><div><b>${S.mean.toFixed(1)}</b><small>Mean %</small></div><div><b>${S.med.toFixed(1)}</b><small>Median %</small></div><div><b>${S.sd.toFixed(1)}</b><small>Std dev</small></div><div><b>${Math.round(S.pass * 100)}%</b><small>Pass</small></div><div><b>${Math.round(S.max)}</b><small>Highest %</small></div><div><b>${prevAvg ? (S.mean - prevAvg.mean >= 0 ? '+' : '') + (S.mean - prevAvg.mean).toFixed(1) : '—'}</b><small>vs ${pt ? pt.short : 'last term'}</small></div></div><div id="mk-sec" class="mt"></div>` : V.ui.empty('No marks entered yet', 'edit') })}
        ${V.ui.panel({ title: 'Grade distribution', body: '<div id="mk-dist"></div>' })}
        ${V.ui.panel({ title: 'AI checks', sub: 'Anomalies worth a second look', flush: true, body: `<div class="list">${modNotes(S, othersAvg, flags, res, mx, pt).map((n) => `<div class="li"><span class="ico ${n[1]}">${V.icon(n[2], 16)}</span><div class="t"><b>${V.esc(n[0])}</b><small>${V.esc(n[3])}</small></div></div>`).join('')}</div>` })}
      </div>
    </div>`;
    if (S && others.length) V.chart.hbar(pg.body.querySelector('#mk-sec'), { items: V.sortBy([{ x: sec, a: S.mean }, ...others], (y) => y.x).map((y) => ({ label: V.fmt.cls(g, y.x), sub: y.x === sec ? 'this section' : '', value: +y.a.toFixed(1), color: y.x === sec ? 'var(--brand)' : 'var(--s4)' })), max: 100, fmt: (v) => v + '%' });
    const dist = V.countBy(done.filter((x) => !x.r.ab), (x) => x.r.grade);
    if (!Object.values(dist).some(Boolean)) pg.body.querySelector('#mk-dist').innerHTML = V.ui.empty('Grades appear as marks are entered', 'chart'); else V.chart.bar(pg.body.querySelector('#mk-dist'), { labels: GRADES8, series: [{ name: 'Students', values: GRADES8.map((k) => dist[k] || 0), colors: GRADES8.map((k) => GCOL[k]) }], height: 170 });
    const tbody = pg.body.querySelector('.ex-mk tbody'); let dirty = false;
    const readRow = (tr) => {
      const out = { blank: true, bad: 0 }; ['th', 'pr', 'ia'].forEach((k) => {
        const inp = tr.querySelector(`[data-k="${k}"]`); if (!inp) { out[k] = 0; return; }
        const raw = inp.value.trim(); const max = +inp.dataset.max; let v = null, err = false;
        if (raw === '') v = null; else if (k === 'th' && /^(ab|a|absent)$/i.test(raw)) v = 'AB'; else if (/^\d{1,3}(\.5)?$/.test(raw)) { v = +raw; err = v > max; } else err = true;
        inp.classList.toggle('err', err); inp.classList.toggle('ab', v === 'AB'); inp.title = err ? (v != null && v > max ? `Above the maximum of ${max}` : 'Enter a number or AB') : '';
        if (err) out.bad++; if (v != null) out.blank = false; out[k] = v == null ? (k === 'th' ? null : 0) : v;
      });
      return out;
    };
    const recalc = (tr) => {
      const v = readRow(tr); const s = V.db.get('students', tr.dataset.id); const prev = pt ? result(pt, s, subj) : null;
      const r = v.th == null || v.bad ? null : calc(t, g, subj, v);
      tr.querySelector('.tot').textContent = r ? r.tot : '—'; tr.querySelector('.pc').textContent = r ? (r.ab ? '—' : pctS(r.pct)) : '—';
      tr.querySelector('.gr').innerHTML = r ? V.ui.badge(r.grade, r.ab ? 'warn' : toneOf(r.pct), { dot: false }) : '';
      const f = v.bad ? ['Check this entry', 'bad'] : r ? flagOf({ r, m: v, prev }) : null;
      tr.querySelector('.fl').innerHTML = f ? `<span class="ex-flag ${f[1]}">${V.esc(f[0])}</span>` : '';
      return { v, r };
    };
    const summary = () => { const all = [...tbody.querySelectorAll('tr')].map((tr) => recalc(tr)); const ok = all.filter((x) => x.r && !x.r.ab); const bad = all.filter((x) => x.v.bad).length; const el = pg.body.querySelector('#mk-sum'); if (el) el.innerHTML = `${all.filter((x) => x.r).length} of ${all.length} entered · avg ${ok.length ? (V.avg(ok, (x) => x.r.pct)).toFixed(1) + '%' : '—'}${bad ? ` · <b style="color:var(--bad)">${bad} to fix</b>` : ''}`; return { all, bad }; };
    summary();
    tbody.addEventListener('input', (e) => { const tr = e.target.closest('tr'); if (!tr) return; recalc(tr); if (!dirty) { dirty = true; const d2 = pg.body.querySelector('#mk-dirty'); if (d2) d2.innerHTML = V.ui.badge('Unsaved', 'warn'); } summary(); });
    const persist = (requireAll) => {
      const { all, bad } = summary(); if (bad) { V.toast(`Fix ${bad} highlighted entr${bad === 1 ? 'y' : 'ies'} first — marks above the maximum or not a number`, { tone: 'warn' }); return null; }
      const blanks = all.filter((x) => x.v.th == null).length;
      if (requireAll && blanks) { V.toast(`${blanks} student${blanks === 1 ? ' has' : 's have'} no theory marks — enter marks or AB before locking`, { tone: 'warn' }); return null; }
      let changed = 0, n = 0;
      [...tbody.querySelectorAll('tr')].forEach((tr, i) => {
        const s = V.db.get('students', tr.dataset.id); const k = `${t.id}|${s.id}|${subj}`; const v = all[i].v;
        if (v.th == null) { if (ov[k]) { delete ov[k]; changed++; } return; }
        n++; const m = { th: v.th, pr: +v.pr || 0, ia: +v.ia || 0 }; const dv = st === 'pending' ? null : derived(t, s, subj);
        if (dv && dv.th === m.th && dv.pr === m.pr && dv.ia === m.ia) { if (ov[k]) { delete ov[k]; changed++; } } else if (!ov[k] || ov[k].th !== m.th || ov[k].pr !== m.pr || ov[k].ia !== m.ia) { ov[k] = m; changed++; }
      });
      if (st === 'pending' && !blanks) kvo('exLock')[lk] = 0;
      bust(); V.save(); return { n, changed, blanks };
    };
    V.bind(pg.body, {
      save: () => { const r = persist(false); if (!r) return; V.log(`Saved ${t.short} marks for ${cls} ${subj}: ${r.n} entered, ${r.changed} changed`, { module: 'exams', schoolId: sid }); V.toast(`Saved **${cls} ${subj}** — ${r.n} entered${r.blanks ? `, ${r.blanks} still blank` : ''}`, { tone: 'good' }); V.refresh(); },
      lock: async () => {
        const r = persist(true); if (!r) return;
        const ok = await V.ui.confirm({ title: `Lock ${cls} ${subj} marks?`, text: `${r.n} students · class average ${S ? S.mean.toFixed(1) + '%' : '—'}. Locked marks go to results and report cards; only the exam cell can unlock them.`, yes: 'Lock & submit' });
        if (!ok) { V.refresh(); return; }
        kvo('exLock')[lk] = 1; bust(); V.save(); const S2 = stats(studs.map((s) => { const x = result(t, s, subj); return x && !x.ab ? x.pct : null; }));
        V.log(`Locked ${t.short} marks for ${cls} ${subj} (avg ${S2 ? S2.mean.toFixed(1) : '—'}%)`, { module: 'exams', schoolId: sid });
        V.notify({ title: `Marks locked — ${cls} ${subj}`, text: `${t.name} · ${r.n} students · average ${S2 ? S2.mean.toFixed(1) : '—'}% · pass ${S2 ? Math.round(S2.pass * 100) : '—'}%`, tone: 'good', icon: 'lock', schoolId: sid, href: `exams/marks?class=${g}-${sec}&subject=${encodeURIComponent(subj)}&term=${t.id}` });
        V.toast(`**${cls} ${subj}** locked and submitted`, { tone: 'good' }); V.refresh();
      },
      unlock: async () => { const ok = await V.ui.confirm({ title: 'Unlock for moderation?', text: `${teacher ? short(teacher.name) : 'The subject teacher'} will be able to edit ${cls} ${subj} again. The unlock is recorded in the audit log.`, yes: 'Unlock' }); if (!ok) return; kvo('exLock')[lk] = 0; bust(); V.save(); V.log(`Unlocked ${t.short} marks for ${cls} ${subj} for moderation`, { module: 'exams', schoolId: sid }); V.toast(`${cls} ${subj} unlocked for moderation`, { tone: 'warn' }); V.refresh(); },
      voice: async () => {
        const text = await V.voice.capture({ title: `Marks by voice — ${cls} ${subj}`, hint: 'Say the roll number, then the theory marks', sample: 'roll 5 forty two, roll 6 thirty eight, roll 9 absent' });
        if (!text) return; const map = parseMarks(text); const rolls = Object.keys(map); let n = 0; const miss = [];
        rolls.forEach((ro, i) => { const tr = tbody.querySelector(`tr[data-roll="${ro}"]`); if (!tr) { miss.push(ro); return; } const inp = tr.querySelector('[data-k="th"]'); setTimeout(() => { inp.value = map[ro]; inp.dispatchEvent(new Event('input', { bubbles: true })); tr.animate([{ background: 'var(--ai-soft)' }, { background: 'transparent' }], { duration: 900 }); }, i * 140); n++; });
        V.log(`Voice marks entry for ${cls} ${subj}: ${n} students`, { module: 'exams', schoolId: sid });
        V.toast(n ? `Heard ${n} mark${n === 1 ? '' : 's'}${miss.length ? ` · no roll ${miss.join(', ')} in this class` : ''} — review, then Save` : 'I heard you, but no “roll … marks” pairs — try “roll 5 forty two”', { tone: n ? 'ai' : 'warn' });
      },
      aifill: async (b) => {
        b.classList.add('busy'); await V.ai.think(500, 900); b.classList.remove('busy'); const k = mx.ia ? 'ia' : 'pr'; let n = 0;
        [...tbody.querySelectorAll('tr')].forEach((tr, i) => { const inp = tr.querySelector(`[data-k="${k}"]`); if (!inp || inp.value.trim() !== '') return; const s = V.db.get('students', tr.dataset.id); setTimeout(() => { inp.value = derived(t, s, subj)[k]; inp.dispatchEvent(new Event('input', { bubbles: true })); }, n * 60); n++; });
        V.log(`AI filled ${n} ${k === 'ia' ? 'internal-assessment' : 'practical'} marks for ${cls} ${subj} from LMS records`, { module: 'exams', schoolId: sid });
        V.toast(n ? `Filled **${n} ${k === 'ia' ? 'internal' : 'practical'} marks** from notebooks, class-work and subject enrichment in the LMS — review, then Save` : `All ${k === 'ia' ? 'internals' : 'practicals'} are already in; none look out of line with LMS submissions`, { tone: 'ai' });
      },
    });
  }
  function modNotes(S, othersAvg, flags, res, mx, pt) {
    const out = [];
    if (!S) return [['Waiting for marks', 'info', 'clock', 'Checks run as soon as marks are entered']];
    if (othersAvg != null && Math.abs(S.mean - othersAvg) >= 8) out.push([`${Math.abs(S.mean - othersAvg).toFixed(1)} points ${S.mean > othersAvg ? 'above' : 'below'} the other sections`, 'warn', 'scale', 'Moderation review suggested before results are released']);
    if (flags.length) out.push([`${flags.length} sharp change${flags.length === 1 ? '' : 's'} from ${pt ? pt.short : 'last term'}`, 'ai', 'sparkles', flags.slice(0, 3).map((y) => `Roll ${y.x.s.roll} ${y.f[0].split(' —')[0]}`).join(' · ')]);
    const ab = res.filter((x) => x.r && x.r.ab).length; if (ab) out.push([`${ab} absent`, 'info', 'user', 'Medical certificate needed within 7 days for a re-test']);
    if (S.sd < 7 && S.n > 8) out.push([`Marks are tightly bunched (SD ${S.sd.toFixed(1)})`, 'info', 'chart', 'The paper may not be separating strong and weak answers']);
    if (mx.ia) { const hi = res.filter((x) => x.r && !x.r.ab && +x.m.ia >= mx.ia * 0.9 && +x.m.th < mx.th * 0.5).length; if (hi) out.push([`${hi} internal score${hi === 1 ? '' : 's'} high against theory`, 'warn', 'alert', 'Internals at 18+ with theory below 50% — check notebooks']); }
    if (!out.length) out.push(['Nothing unusual', 'good', 'check', 'Distribution, section comparison and term-on-term changes look normal']);
    return out;
  }

  /* ---------------------------------------------------------------- results */
  function renderResults(pg) {
    const ids = scopeIds(); const avail = TERMS.filter((x) => statusOf(x) !== 'upcoming');
    let t = TM[sel.rterm]; if (!avail.includes(t)) t = lastDone(); sel.rterm = t.id;
    const allG = [...new Set(ids.flatMap((id) => V.schoolOf(id).grades))].filter((g) => inTerm(t, g)).sort((a, b) => V.gradeIndex(a) - V.gradeIndex(b));
    if (sel.rgrade && !allG.includes(sel.rgrade)) sel.rgrade = '';
    const studs = V.db.all('students').filter((s) => s.status === 'Active' && ids.includes(s.schoolId) && inTerm(t, s.grade) && (!sel.rgrade || s.grade === sel.rgrade));
    const rows = studs.map((s) => ({ s, p: overall(t, s) })).filter((x) => x.p != null);
    const subjRes = studs.flatMap((s) => subjOf(s).map((x) => result(t, s, x)).filter(Boolean));
    const S = stats(rows.map((x) => x.p)); const drop = dropped(ids).filter((d) => !sel.rgrade || d.s.grade === sel.rgrade);
    const byG = V.groupBy(rows, (x) => x.s.grade); const gd = V.countBy(subjRes, (r) => r.grade);
    /* ties at full marks are common in 40-mark tests, so break them on the Half-Yearly overall */
    const hyOf = (x) => (t.id === 'hy' ? 0 : overall(TM.hy, x.s) || 0); const rank = (L) => V.sortBy(L, (x) => -(x.p * 1000 + hyOf(x)));
    const tops = sel.rgrade ? rank(rows).slice(0, 8) : Object.keys(byG).sort((a, b) => V.gradeIndex(b) - V.gradeIndex(a)).map((g) => rank(byG[g])[0]).filter(Boolean);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Students with results', value: rows.length, sub: `${t.name}${sel.rgrade ? ' · ' + V.fmt.grade(sel.rgrade) : ''}` },
      { label: 'Average', value: S ? `${S.mean.toFixed(1)}%` : '—', sub: S ? `median ${S.med.toFixed(1)}%` : '' },
      { label: 'Pass rate', value: subjRes.length ? subjRes.filter((r) => !r.ab && r.pct >= 33).length / subjRes.filter((r) => !r.ab).length : 0, fmt: 'pct', sub: 'subject papers at 33%+' },
      { label: 'A1 grades', value: gd.A1 || 0, sub: `${subjRes.filter((r) => r.ab).length} absent papers` },
      { label: 'Fell more than 15%', value: drop.length, sub: 'Half-Yearly → PT-2', tone: drop.length ? 'bad' : 'good' },
    ])}
    <div class="grid mt" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr);align-items:start">
      <section class="panel"><div class="panel-h"><div><h3>Average by class</h3><p>${V.esc(t.name)} · overall % across subjects${V.isGroup() ? ' · all campuses' : ''}</p></div><div class="ex-pick"><select class="sel" data-pick="rterm">${avail.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${V.esc(x.name)}</option>`).join('')}</select><select class="sel" data-pick="rgrade"><option value="">All classes</option>${allG.map((g) => `<option value="${g}" ${g === sel.rgrade ? 'selected' : ''}>${V.esc(V.fmt.grade(g))}</option>`).join('')}</select></div></div><div class="panel-b"><div id="rs-bar"></div></div></section>
      ${V.ui.panel({ title: 'Grade distribution', sub: `${V.fmt.num(subjRes.length)} subject results · CBSE 8-point scale`, body: '<div id="rs-donut"></div>' })}
    </div>
    <div class="grid mt" style="grid-template-columns:minmax(280px,1fr) minmax(0,2fr);align-items:start">
      ${V.ui.panel({ title: sel.rgrade ? 'Toppers' : 'Class toppers', sub: `${V.esc(t.short)}${sel.rgrade ? ' · ' + V.fmt.grade(sel.rgrade) : ' · best in each class · ties broken on the Half-Yearly'}`, flush: true, body: `<div class="list" style="max-height:488px;overflow:auto">${tops.map((x, i) => `<div class="li clk" data-act="stu" data-id="${x.s.id}"><span class="ico ${!sel.rgrade || i < 3 ? 'good' : ''}">${!sel.rgrade ? `<b style="font-size:12px">${V.esc(V.fmt.grade(x.s.grade).replace('Class ', ''))}</b>` : i < 3 ? V.icon('trophy', 16) : `<b style="font-size:12.5px">${i + 1}</b>`}</span><div class="t"><b class="ellip">${V.esc(x.s.name)}</b><small>${V.esc(V.fmt.cls(x.s.grade, x.s.section))}${V.isGroup() ? ' · ' + sname(x.s.schoolId) : ''}${t.id !== 'hy' ? ` · Half-Yearly ${Math.round(hyOf(x))}%` : ''}</small></div><span class="num" style="font-weight:620">${x.p.toFixed(1)}%</span></div>`).join('') || V.ui.empty('No results yet', 'trophy')}</div>` })}
      <section class="panel" id="rs-drop"></section>
    </div>
    <div class="grid mt" style="grid-template-columns:${V.isGroup() ? 'minmax(0,2fr) minmax(280px,1fr)' : '1fr'};align-items:start">
      <section class="panel" id="rs-tch"></section>
      ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: `${V.esc(t.short)} · average and pass rate`, body: '<div id="rs-camp"></div>' }) : ''}
    </div>`;
    const gl = allG.filter((g) => byG[g]);
    if (gl.length) V.chart.bar(pg.body.querySelector('#rs-bar'), { labels: gl.map((g) => (V.gradeIndex(g) >= 3 ? 'Class ' + g : g)), series: [{ name: 'Average %', values: gl.map((g) => +V.avg(byG[g], (x) => x.p).toFixed(1)), colors: gl.map((g) => (BOARD.has(g) ? 'var(--s2)' : 'var(--s1)')) }], fmt: (v) => v + '%', max: 100, height: 220 });
    else pg.body.querySelector('#rs-bar').innerHTML = V.ui.empty('No marks for this selection yet', 'chart');
    V.chart.donut(pg.body.querySelector('#rs-donut'), { items: GRADES8.filter((k) => gd[k]).map((k) => ({ label: k, value: gd[k], color: GCOL[k] })), center: { value: subjRes.length ? Math.round(((gd.A1 || 0) + (gd.A2 || 0)) / subjRes.length * 100) + '%' : '—', label: 'A1 + A2' }, size: 170 });
    // dropped students
    const dh = pg.body.querySelector('#rs-drop');
    dh.innerHTML = `<div class="panel-h"><div><h3>Fell more than 15% since the Half-Yearly</h3><p>Overall % at Half-Yearly vs PT-2 · AI names the subject that fell most</p></div><div class="row gap-s">${drop.some((d) => !kvo('exRemedial')[d.s.id]) ? V.ui.btn('Enrol all in remedial', { kind: 'ai', size: 'sm', icon: 'heart', act: 'remall' }) : ''}</div></div><div id="rs-dt"></div>`;
    V.ui.table(dh.querySelector('#rs-dt'), {
      rows: drop.map((d) => Object.assign({ id: d.s.id, name: d.s.name, cls: V.fmt.cls(d.s.grade, d.s.section) }, d)), pageSize: 6, search: 'Search student…', searchKeys: ['name', 'cls', 'weak'], empty: 'Nobody fell more than 15% — good news',
      initialSort: { key: 'drop', dir: -1 },
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (r) => `<div class="who">${V.ui.avatar(r.name, { size: 28 })}<div style="min-width:0"><b class="ellip">${V.esc(r.name)}</b><small>${V.esc(r.cls)}${V.isGroup() ? ' · ' + sname(r.s.schoolId) : ''}</small></div></div>` },
        { key: 'drop', label: 'HY → PT-2', sort: true, render: (r) => `<span class="num" style="white-space:nowrap">${pctS(r.hy)} → <b style="font-weight:620">${pctS(r.p2)}</b></span> <span class="badge b-bad" style="margin-left:4px">−${Math.round(r.drop * 100)}%</span>` },
        { key: 'weak', label: 'Fell most in', sort: true, render: (r) => `<span class="ink2" style="white-space:nowrap">${V.esc(r.weak)}</span><div class="muted" style="font-size:12px">${pctS(r.weakP)} in PT-2 · att ${Math.round(r.s.att)}%</div>` },
        { key: 'st', label: 'Status', render: (r) => `${kvo('exRemedial')[r.id] ? V.ui.badge('Remedial', 'info') : V.ui.badge('No plan', 'warn')}${kvo('exMsg')[r.id] ? ' ' + V.ui.badge('Parent told', 'good') : ''}` },
        { key: 'a', label: '', align: 'r', render: (r) => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${kvo('exRemedial')[r.id] ? '' : V.ui.btn('Remedial', { kind: 'soft', size: 'xs', icon: 'heart', attrs: 'data-ract="rem"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'message', tip: 'Message parent', attrs: 'data-ract="msg"' })}</div>` },
      ],
      onRow: (r) => V.openStudent && V.openStudent(r.id),
      actions: {
        rem: (r) => { kvo('exRemedial')[r.id] = { at: Date.now(), subj: r.weak }; V.save(); V.log(`${r.name} (${r.cls}) enrolled in ${r.weak} remedial after a ${Math.round(r.drop * 100)}% drop`, { module: 'exams', schoolId: r.s.schoolId }); V.toast(`**${firstName(r.s)}** joins the ${r.weak} remedial group · subject teacher notified`, { tone: 'good' }); V.refresh(); },
        msg: (r) => { kvo('exMsg')[r.id] = Date.now(); V.save(); V.log(`Result-drop message sent to the parent of ${r.name} (${r.cls})`, { module: 'exams', schoolId: r.s.schoolId }); V.toast(`Message sent to ${r.s.father || 'the parent'} — PT-2 summary, ${r.weak} plan and a PTM slot`, { tone: 'good' }); V.refresh(); },
      },
    });
    // subject teachers
    drawTeachers(pg.body.querySelector('#rs-tch'), t);
    if (V.isGroup()) {
      const per = ids.map((id) => { const L = rows.filter((x) => x.s.schoolId === id); return { id, a: L.length ? V.avg(L, (x) => x.p) : 0 }; });
      V.chart.hbar(pg.body.querySelector('#rs-camp'), { items: per.map((x) => ({ label: sname(x.id), value: +x.a.toFixed(1), color: 'var(--s1)' })), max: 100, fmt: (v) => v + '%' });
    }
    V.bind(pg.body, { stu: (b) => V.openStudent && V.openStudent(b.dataset.id), remall: () => V.toast(enrolRemedial(drop.filter((d) => !kvo('exRemedial')[d.s.id])), { tone: 'ai' }) });
  }
  function drawTeachers(el, t) {
    const sid = sel.sid; const sc = V.schoolOf(sid); const agg = {};
    termGrades(t, sc).filter((g) => !sel.rgrade || g === sel.rgrade).forEach((g) => sectionsOf(sid).forEach((sec) => {
      const studs = V.studentsOf(sid, g, sec); if (!studs.length) return;
      termSubjects(t, g).forEach((subj) => {
        const rs = studs.filter((s) => takes(s, subj)).map((s) => result(t, s, subj)).filter((r) => r && !r.ab); if (!rs.length) return;
        const tc = teacherOf(sid, g, sec, subj); const k = (tc ? tc.id : 'none') + '|' + subj;
        const a = (agg[k] = agg[k] || { id: k, tc, subj, secs: [], vals: [] }); a.secs.push(V.fmt.cls(g, sec)); rs.forEach((r) => a.vals.push(r.pct));
      });
    }));
    const subjAvg = {}; Object.values(agg).forEach((a) => { (subjAvg[a.subj] = subjAvg[a.subj] || []).push(...a.vals); });
    const rows = Object.values(agg).map((a) => { const m = V.avg(a.vals); const sa = V.avg(subjAvg[a.subj]); return Object.assign(a, { name: a.tc ? a.tc.name : 'Unassigned', avg: m, delta: m - sa, pass: a.vals.filter((v) => v >= 33).length / a.vals.length, n: a.vals.length }); });
    el.innerHTML = `<div class="panel-h"><div><h3>Subject-teacher comparison</h3><p>${V.esc(sc.short)} · ${V.esc(t.short)} · average of each teacher’s sections against the subject average (teachers from the timetable)</p></div><div class="ex-pick">${campusSel()}</div></div><div id="rs-tt"></div>`;
    V.ui.table(el.querySelector('#rs-tt'), {
      rows, pageSize: 8, search: 'Search teacher or subject…', searchKeys: ['name', 'subj', (r) => r.secs.join(' ')], initialSort: { key: 'delta', dir: -1 }, empty: 'No results for this selection',
      filters: [{ key: 'subj', label: 'All subjects' }],
      columns: [
        { key: 'name', label: 'Teacher', sort: true, render: (r) => `<div class="who">${V.ui.avatar(r.name, { size: 28 })}<div style="min-width:0"><b class="ellip">${V.esc(r.name)}</b><small>${V.esc(r.subj)}</small></div></div>` },
        { key: 'secs', label: 'Sections', render: (r) => `<span class="ink2" style="font-size:12.5px">${V.esc(r.secs.slice(0, 4).join(', '))}${r.secs.length > 4 ? ` +${r.secs.length - 4}` : ''}</span>` },
        { key: 'n', label: 'Students', align: 'r', sort: true, render: (r) => `<span class="num">${r.n}</span>` },
        { key: 'avg', label: 'Average', align: 'r', sort: true, render: (r) => `<span class="num" style="font-weight:600">${r.avg.toFixed(1)}%</span>` },
        { key: 'delta', label: 'vs subject', align: 'r', sort: true, render: (r) => V.ui.badge(`${r.delta >= 0 ? '+' : ''}${r.delta.toFixed(1)}`, r.delta >= 3 ? 'good' : r.delta <= -3 ? 'bad' : 'neutral', { dot: false }) },
        { key: 'pass', label: 'Pass', align: 'r', sort: true, render: (r) => `<span class="num">${Math.round(r.pass * 100)}%</span>` },
      ],
      onRow: (r) => r.tc && V.openStaff && V.openStaff(r.tc.id),
    });
  }

  /* ----------------------------------------------------------- report cards */
  const ptmDate = () => { let d = V.addDays(T0, 7); while (d.getDay() !== 6) d = V.addDays(d, 1); return d; };
  function renderCards(pg) {
    const sid = sel.sid; const sc = V.schoolOf(sid);
    if (!sel.cg || !sc.grades.includes(sel.cg)) { sel.cg = sc.grades.includes('9') ? '9' : sc.grades[Math.min(5, sc.grades.length - 1)]; sel.csec = sectionsOf(sid).includes('B') ? 'B' : 'A'; }
    if (!sectionsOf(sid).includes(sel.csec)) sel.csec = 'A';
    const g = sel.cg, sec = sel.csec; const cls = V.fmt.cls(g, sec); const ct = V.classTeacher(sid, g, sec);
    const list = V.sortBy(V.studentsOf(sid, g, sec), (s) => s.roll);
    const rows = list.map((s) => { const hp = Object.entries(V.hpcOf(s)).sort((a, b) => b[1] - a[1]); return { id: s.id, s, name: s.name, roll: s.roll, o: cardOverall(s), st: remarkState(s), att: s.att, hp: hp[0][0] }; });
    const n = (k) => rows.filter((r) => r.st === k).length; const drafted = rows.length - n('none');
    const S = stats(rows.map((r) => r.o));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Students', value: rows.length, sub: `${cls} · class teacher ${ct ? short(ct.name) : '—'}` },
      { label: 'Remarks drafted', value: `${drafted}/${rows.length}`, sub: `${n('edited')} edited by teacher`, tone: drafted === rows.length ? 'good' : 'warn' },
      { label: 'Approved', value: n('approved'), sub: 'ready to print' },
      { label: 'Class overall', value: S ? `${S.mean.toFixed(1)}%` : 'HPC only', sub: S ? 'PT-1 + Half-Yearly + PT-2' : 'observation-based (pre-primary)' },
      { label: 'Parent–teacher meeting', value: V.fmt.date(ptmDate(), 'day'), sub: 'report cards go home here' },
    ])}
    <div class="grid mt" style="grid-template-columns:minmax(0,2.6fr) minmax(270px,1fr);align-items:start">
      <section class="panel" id="rc-t"></section>
      <div class="stack">
        ${V.ui.panel({ title: 'Class HPC profile', sub: 'Average across the six NEP domains', body: '<div id="rc-radar" style="display:grid;place-items:center"></div>' })}
        ${V.ui.panel({ title: 'How remarks are written', flush: true, body: `<div class="list"><div class="li"><span class="ico ai">${V.icon('sparkles', 16)}</span><div class="t"><b>In the class teacher’s voice</b><small>First person, warm, specific — never generic praise</small></div></div><div class="li"><span class="ico ai">${V.icon('chart', 16)}</span><div class="t"><b>From real evidence</b><small>Strongest and weakest subject, PT-2 vs Half-Yearly, attendance and HPC domains</small></div></div><div class="li"><span class="ico ai">${V.icon('edit', 16)}</span><div class="t"><b>Teacher stays in charge</b><small>Every remark is editable and needs approval before printing</small></div></div></div>` })}
      </div>
    </div>`;
    const host = pg.body.querySelector('#rc-t');
    host.innerHTML = `<div class="panel-h"><div><h3>${V.esc(cls)} — mid-session progress report</h3><p>Holistic Progress Card (NEP 2020 / PARAKH) · ${drafted} of ${rows.length} remarks drafted</p></div><div class="ex-pick">${campusSel()}<select class="sel" data-pick="ccls">${clsOpts(sid, sc.grades, g, sec)}</select></div></div>
      <div class="row gap-s" style="padding:0 16px 10px;flex-wrap:wrap">${V.ui.btn(`Draft ${n('none') ? n('none') + ' remarks' : 'remarks'} with AI`, { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'draft' })}${V.ui.btn('Approve drafts', { kind: 'soft', size: 'sm', icon: 'check', act: 'okall' })}${V.ui.btn('Print class set', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'printall' })}</div><div id="rc-tt"></div>`;
    V.ui.table(host.querySelector('#rc-tt'), {
      rows, pageSize: 10, search: 'Search student…', searchKeys: ['name', (r) => String(r.roll)], initialSort: { key: 'roll', dir: 1 },
      filters: [{ key: 'st', label: 'All remarks', options: [{ value: 'none', label: 'Not drafted' }, { value: 'draft', label: 'AI draft' }, { value: 'edited', label: 'Edited' }, { value: 'approved', label: 'Approved' }] }],
      columns: [
        { key: 'roll', label: 'Roll', sort: true, render: (r) => `<span class="num">${r.roll}</span>` },
        { key: 'name', label: 'Student', sort: true, render: (r) => `<div class="who">${V.ui.avatar(r.name, { size: 28 })}<div style="min-width:0"><b class="ellip">${V.esc(r.name)}</b><small>${r.o != null ? `${r.o.toFixed(1)}% · ${V.cbseGrade(r.o)}` : 'HPC'} · att ${Math.round(r.att)}%</small></div></div>` },
        { key: 'rm', label: 'Remark', render: (r) => (r.st === 'none' ? '<span class="muted">—</span>' : `<div class="ex-rm clamp">${V.esc(remarkOf(r.s))}</div>`) },
        { key: 'st', label: 'Status', sort: true, render: (r) => V.ui.badge(RSTATE[r.st][0], RSTATE[r.st][1]) },
        { key: 'a', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'eye', tip: 'Open progress card', attrs: 'data-ract="open"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', tip: 'Print HPC', attrs: 'data-ract="print"' })}</div>` },
      ],
      onRow: (r) => openCard(r.s),
      actions: { open: (r) => openCard(r.s), print: (r) => printHPC([r.s]) },
    });
    const dom = Object.keys(V.hpcOf(list[0] || { id: 'x', score: 60, risk: 0 }));
    if (list.length) V.chart.radar(pg.body.querySelector('#rc-radar'), { axes: dom.map(axShort), series: [{ name: cls, values: dom.map((d) => Math.round(V.avg(list, (s) => V.hpcOf(s)[d]))), color: 'var(--s1)' }], max: 100, size: 230 });
    V.bind(pg.body, {
      draft: () => draftAll(list, cls),
      okall: () => { const st = kvo('exRemarks'); const L = list.filter((s) => st[s.id] && !st[s.id].ok); if (!L.length) { V.toast(drafted ? 'Every drafted remark is already approved' : 'Draft remarks with AI first', { tone: 'warn' }); return; } L.forEach((s) => { st[s.id].ok = Date.now(); }); V.save(); V.log(`Approved ${L.length} report-card remarks for ${cls}`, { module: 'exams', schoolId: sid }); V.notify({ title: `${cls} remarks approved (${L.length})`, text: `Progress cards are ready to print for the PTM on ${V.fmt.date(ptmDate(), 'day')}.`, tone: 'good', icon: 'check-circle', schoolId: sid, href: `exams/report-cards?class=${g}-${sec}` }); V.toast(`${L.length} remarks approved for **${cls}**`, { tone: 'good' }); V.refresh(); },
      printall: () => { printHPC(list); V.log(`Printed ${list.length} Holistic Progress Cards for ${cls}`, { module: 'exams', schoolId: sid }); },
    });
    if (sel.openS) { const s = V.db.get('students', sel.openS); sel.openS = null; if (s) setTimeout(() => openCard(s), 60); }
  }
  async function draftAll(list, cls) {
    const todo = list.filter((s) => remarkState(s) === 'none');
    if (!todo.length) { V.toast('Every student in this class already has a remark — open one to regenerate it', { tone: 'warn' }); return; }
    let stop = false; let k = 0;
    const m = V.ui.modal({ title: `Drafting ${todo.length} remarks for ${cls}`, sub: 'In the class teacher’s voice · from marks, attendance and the HPC', size: 'lg', body: `<div class="row gap-s" style="margin-bottom:12px"><span class="orb sm"></span><span id="dr-p" class="ink2" style="font-size:13px">Starting…</span><span style="flex:1"></span><span style="width:160px" id="dr-bar">${V.ui.progress(0, { tone: 'good' })}</span></div><div class="ex-stream list" id="dr-s"></div>`, actions: [{ label: 'Stop', kind: 'ghost', keepOpen: true, onClick: () => { stop = true; } }, { label: 'Done', kind: 'primary' }], onClose: () => { stop = true; } });
    const box = m.el.querySelector('#dr-s'); const st = kvo('exRemarks');
    for (const s of todo) {
      if (stop || !document.body.contains(m.el)) break;
      const text = aiRemark(s, 0); const li = document.createElement('div'); li.className = 'li';
      li.innerHTML = `${V.ui.avatar(s.name, { size: 30 })}<div class="t"><b>${V.esc(s.name)} <span class="muted" style="font-weight:400">· roll ${s.roll}</span></b><p class="ex-rm" style="margin:2px 0 0"></p></div>`;
      box.prepend(li); const p = li.querySelector('p');
      if (k < 3) await V.ai.typewrite(p, V.esc(text)); else { p.textContent = text; await V.sleep(90); }
      st[s.id] = { g: Date.now() }; k++;
      const pe = m.el.querySelector('#dr-p'); if (pe) pe.textContent = `${k} of ${todo.length} drafted`;
      const pb = m.el.querySelector('#dr-bar'); if (pb) pb.innerHTML = V.ui.progress(k / todo.length, { tone: 'good' });
    }
    V.save();
    if (k) { V.log(`AI drafted ${k} report-card remarks for ${cls}`, { module: 'exams' }); V.toast(`**${k} remarks** drafted for ${cls} — review and approve`, { tone: 'ai' }); }
    const pe = m.el.querySelector('#dr-p'); if (pe) pe.textContent = k === todo.length ? `All ${k} remarks drafted — review them in the table, then approve` : `Stopped after ${k} remarks`;
    V.refresh();
  }
  function openCard(s) {
    const av = V.sortBy(subjAvgs(s), (x) => -x.pct); const hpc = V.hpcOf(s); const doms = Object.keys(hpc);
    const mates = V.studentsOf(s.schoolId, s.grade, s.section); const st = kvo('exRemarks')[s.id]; const text = remarkOf(s);
    const cls = V.fmt.cls(s.grade, s.section); const o = cardOverall(s);
    const body = `<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:start">
      <div><div id="cd-radar" style="display:grid;place-items:center"></div><div class="list" style="margin-top:6px">${doms.map((d) => `<div class="li" style="padding:6px 0"><div class="t"><b style="font-size:13px">${V.esc(d)}</b></div>${V.ui.badge(level(hpc[d]), hpc[d] >= 80 ? 'good' : hpc[d] >= 55 ? 'info' : 'warn', { dot: false })}</div>`).join('')}</div></div>
      <div>${av.length ? `<table class="tbl"><thead><tr><th>Subject</th><th class="r">PT-1</th><th class="r">HY</th><th class="r">PT-2</th><th>Grade</th></tr></thead><tbody>${subjOf(s).map((x) => { const r = (id) => result(TM[id], s, x); const c = (y) => (y ? (y.ab ? 'AB' : Math.round(y.pct) + '%') : '—'); const a = av.find((y) => y.subj === x); return `<tr><td>${V.esc(x)}</td><td class="r num">${c(r('pt1'))}</td><td class="r num">${c(r('hy'))}</td><td class="r num">${c(r('pt2'))}</td><td>${a ? V.ui.badge(V.cbseGrade(a.pct), toneOf(a.pct), { dot: false }) : ''}</td></tr>`; }).join('')}</tbody></table>` : V.ui.empty('Pre-primary — assessed through observation, not marks', 'smile')}
        <div class="mt"><div class="row" style="justify-content:space-between;align-items:center"><b style="font-size:13.5px">Class teacher’s remark</b>${V.ui.badge(RSTATE[remarkState(s)][0], RSTATE[remarkState(s)][1])}</div>
        <p class="ex-rm" id="cd-rm" style="margin:8px 0 10px;max-width:none">${text ? V.esc(text) : '<span class="muted">Not drafted yet.</span>'}</p>
        <div class="row gap-s" style="flex-wrap:wrap">${V.ui.btn(text ? 'Regenerate' : 'Draft with AI', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'cregen' })}${V.ui.btn('Edit', { kind: 'soft', size: 'sm', icon: 'edit', act: 'cedit' })}</div></div>
      </div></div>`;
    const api = V.ui.drawer({
      title: V.esc(s.name), sub: `${cls} · Roll ${s.roll} · ${o != null ? `${o.toFixed(1)}% overall · ` : ''}attendance ${Math.round(s.att)}%`, size: 'wide', body,
      actions: [{ label: 'Print HPC', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => printHPC([s]) }, { label: st && st.ok ? 'Approved' : 'Approve remark', icon: 'check', onClick: () => { const x = kvo('exRemarks'); if (!x[s.id]) x[s.id] = { g: Date.now() }; x[s.id].ok = Date.now(); V.save(); V.log(`Approved report-card remark for ${s.name} (${cls})`, { module: 'exams', schoolId: s.schoolId }); V.toast(`Remark approved for **${firstName(s)}**`, { tone: 'good' }); V.refresh(); } }],
      onOpen: (a) => {
        V.chart.radar(a.el.querySelector('#cd-radar'), { axes: doms.map(axShort), series: [{ name: firstName(s), values: doms.map((d) => Math.round(hpc[d])), color: 'var(--s1)' }, { name: 'Class average', values: doms.map((d) => Math.round(V.avg(mates, (m) => V.hpcOf(m)[d]))), color: 'var(--s4)' }], max: 100, size: 260 });
        V.bind(a.el, {
          cregen: async (b) => { b.classList.add('busy'); await V.ai.think(500, 900); const x = kvo('exRemarks'); const v = x[s.id] ? (x[s.id].v || 0) + 1 : 0; x[s.id] = { g: Date.now(), v }; V.save(); const el = a.el.querySelector('#cd-rm'); await V.ai.typewrite(el, V.esc(aiRemark(s, v))); b.classList.remove('busy'); V.log(`AI ${v ? 're' : ''}generated the report-card remark for ${s.name}`, { module: 'exams', schoolId: s.schoolId }); V.refresh(); },
          cedit: () => V.ui.form({
            title: `Remark for ${firstName(s)}`, sub: `${cls} · written in your voice; it prints on the progress card`, values: { t: remarkOf(s) || aiRemark(s, 0) },
            voiceSample: `remark ${firstName(s)} is curious and kind, and should practise maths for ten minutes every day`,
            fields: [{ key: 't', label: 'Remark', type: 'textarea', required: true, span: 2, aliases: ['remark', 'comment', 'tippani', 'likho', 'note'] }],
            submitLabel: 'Save remark', submitIcon: 'check',
            onSubmit: (v) => { kvo('exRemarks')[s.id] = { g: Date.now(), t: String(v.t).trim() }; V.save(); V.log(`Edited the report-card remark for ${s.name} (${cls})`, { module: 'exams', schoolId: s.schoolId }); V.toast(`Remark saved for **${firstName(s)}** — approve it when ready`, { tone: 'good' }); a.close(); V.refresh(); },
          }),
        });
      },
    });
    return api;
  }
  function printHPC(list) {
    const wd = (() => { let n = 0; for (let d = new Date(V.sessionStart); d <= T0; d = V.addDays(d, 1)) if (d.getDay() !== 0) n++; return n - 14; })();
    const lvl = (v) => ['Beginner', 'Proficient', 'Advanced'].map((l) => `<td class="c">${level(v) === l ? '●' : ''}</td>`).join('');
    const co = (v) => (v >= 75 ? 'A' : v >= 55 ? 'B' : 'C');
    const html = list.map((s) => {
      const sc = V.schoolOf(s.schoolId); const av = V.sortBy(subjAvgs(s), (x) => -x.pct); const hpc = V.hpcOf(s); const f = firstName(s); const dom = Object.entries(hpc).sort((a, b) => b[1] - a[1]);
      const c = (id, x) => { const r = result(TM[id], s, x); return r ? (r.ab ? 'AB' : r.tot) : '—'; };
      const scol = av.length ? `<table><thead><tr><th>Subject</th><th class="c">PT-1 (40)</th><th class="c">Half-Yearly (100)</th><th class="c">PT-2 (40)</th><th class="c">Overall %</th><th class="c">Grade</th></tr></thead><tbody>${subjOf(s).map((x) => { const a = av.find((y) => y.subj === x); return `<tr><td>${V.esc(x)}</td><td class="c">${c('pt1', x)}</td><td class="c">${c('hy', x)}</td><td class="c">${c('pt2', x)}</td><td class="c">${a ? Math.round(a.pct) : '—'}</td><td class="c">${a ? V.cbseGrade(a.pct) : '—'}</td></tr>`; }).join('')}</tbody></table>`
        : `<table><thead><tr><th>Learning domain</th><th class="c">Beginner</th><th class="c">Proficient</th><th class="c">Advanced</th></tr></thead><tbody>${PRE_SUBJ.map((d, i) => `<tr><td>${d}</td>${lvl([hpc.Communication, hpc.Cognitive, hpc.Creativity][i])}</tr>`).join('')}</tbody></table>`;
      return `<section class="hpc">
        <div class="hd"><div><b>${V.esc(sc.name)}</b><span>${V.esc(sc.campus || sc.city || '')} · Affiliated to CBSE${sc.affiliation ? ' · ' + V.esc(sc.affiliation) : ''}</span></div><div class="r"><b>Holistic Progress Card</b><span>${SESSION} · Mid-session report · NEP 2020 / PARAKH</span></div></div>
        <table class="id"><tr><td>Name</td><td><b>${V.esc(s.name)}</b></td><td>Class</td><td>${V.esc(V.fmt.cls(s.grade, s.section))}</td><td>Roll no.</td><td>${s.roll}</td></tr><tr><td>Admission no.</td><td>${V.esc(s.admNo || '')}</td><td>APAAR ID</td><td>${V.esc(s.apaar || '—')}</td><td>Date of birth</td><td>${V.fmt.date(s.dob)}</td></tr><tr><td>Father</td><td>${V.esc(s.father || '')}</td><td>Mother</td><td>${V.esc(s.mother || '')}</td><td>House</td><td>${V.esc(s.house || '')}</td></tr></table>
        <h3>Part A · ${av.length ? 'Scholastic areas' : 'Foundational learning'}</h3>${scol}
        <h3>Part B · Co-scholastic areas</h3><table><thead><tr><th>Area</th><th class="c">Grade</th><th>Area</th><th class="c">Grade</th></tr></thead><tbody><tr><td>Art education</td><td class="c">${co(hpc.Creativity)}</td><td>Health &amp; physical education</td><td class="c">${co(hpc.Physical)}</td></tr><tr><td>Work education</td><td class="c">${co(hpc['Life skills'])}</td><td>Discipline &amp; values</td><td class="c">${co(hpc['Socio-emotional'])}</td></tr></tbody></table>
        <h3>Part C · Holistic development</h3><table><thead><tr><th>Domain</th><th class="c">Beginner</th><th class="c">Proficient</th><th class="c">Advanced</th></tr></thead><tbody>${Object.entries(hpc).map(([d, v]) => `<tr><td>${V.esc(d)}</td>${lvl(v)}</tr>`).join('')}</tbody></table>
        <h3>Part D · Reflections</h3><p><b>Self:</b> I enjoy ${V.esc(av[0] ? av[0].subj : 'stories and games')} the most. I want to get better at ${V.esc(av.length > 1 ? av[av.length - 1].subj : 'speaking up in class')}.</p><p><b>Peer:</b> ${V.esc(f)} ${V.esc(HPCW[dom[0][0]])}.</p><p><b>Parent:</b> ______________________________________________</p>
        <h3>Class teacher’s remark</h3><p>${V.esc(remarkOf(s) || aiRemark(s, 0))}</p>
        <table class="id"><tr><td>Working days</td><td>${wd}</td><td>Days present</td><td>${Math.round((wd * s.att) / 100)}</td><td>Attendance</td><td>${Math.round(s.att)}%</td></tr></table>
        <div class="sig"><span>Class teacher</span><span>Parent / guardian</span><span>Principal</span></div>
      </section>`;
    }).join('');
    V.ui.print(list.length === 1 ? `HPC — ${list[0].name}` : `HPC — ${list.length} students`, html, `.hpc{page-break-after:always;font-size:12px}.hpc:last-child{page-break-after:auto}.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:10px}.hd b{display:block;font-size:15px}.hd span{display:block;font-size:11px;color:#555}.hd .r{text-align:right}h3{font-size:12.5px;margin:14px 0 4px}.id td{border:0;padding:3px 6px}.c{text-align:center}td,th{padding:5px 6px}.sig{display:flex;justify-content:space-between;margin-top:36px}.sig span{border-top:1px solid #999;padding-top:4px;width:28%;text-align:center;font-size:11px;color:#555}p{margin:4px 0;line-height:1.5}`);
  }

  /* --------------------------------------------------------------- papers */
  const defTitle = (P) => (P.size === 'pt' ? 'Periodic Test' : BOARD.has(P.g) ? 'Pre-Board II Examination' : 'Annual Examination');
  function paperState() {
    if (!sel.paper) sel.paper = { g: '10', subj: 'Science', ch: null, size: 'full', mix: 'bal', comp: 50, seeds: {}, key: false, tags: false, title: null, gen: 0 };
    sel.paper.sid = sel.sid || V.activeSchoolId();
    return sel.paper;
  }
  function renderPapers(pg) {
    const P = paperState(); const chs = BANK[P.subj + '|' + P.g] || []; const X = buildPaper(P); P.title = P.title || defTitle(P);
    const on = (i) => !P.ch || P.ch.includes(i); const nOn = P.ch ? P.ch.length : chs.length;
    const saved = V.sortBy(V.db.scope('qPapers'), (x) => -x.at);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Questions', value: X.nQ, sub: `${X.secs.length} sections · ${X.secs.filter((s) => s.or).length ? 'internal choice' : 'no choice'}` },
      { label: 'Marks', value: X.total, sub: `${X.dur / 60} hour${X.dur > 60 ? 's' : ''} · CBSE ${SESSION} pattern` },
      { label: 'Competency-based', value: X.comp, fmt: 'pct', sub: `target ${P.comp}%`, tone: Math.abs(X.comp * 100 - P.comp) <= 8 ? 'good' : 'warn' },
      { label: 'Chapters covered', value: `${new Set(X.secs.flatMap((s) => s.qs.map((q) => q.it.ch))).size}/${nOn}`, sub: X.borrowed.length ? `${X.borrowed.length} added to complete the pattern` : 'from the NCERT book' },
      { label: 'Saved papers', value: saved.length, sub: `${saved.filter((x) => x.status === 'In review').length} awaiting review` },
    ])}
    <div class="grid mt" style="grid-template-columns:minmax(290px,1fr) minmax(0,2.4fr);align-items:start">
      <div class="stack">
        ${V.ui.panel({ title: 'Paper settings', sub: 'Change anything — the paper rebuilds instantly', body: `<div class="ex-set">
          <div class="r"><span>Class and subject</span><div class="ex-pick"><select class="sel" data-pp="g">${PAPER_CLASSES.map((g) => `<option value="${g}" ${g === P.g ? 'selected' : ''}>Class ${g}</option>`).join('')}</select><select class="sel" data-pp="subj">${paperSubjects(P.g).map((x) => `<option ${x === P.subj ? 'selected' : ''}>${V.esc(x)}</option>`).join('')}</select></div></div>
          <div class="r"><span>Chapters · ${nOn} of ${chs.length}</span><div class="ex-chips">${chs.map((c, i) => `<button type="button" class="chip ${on(i) ? 'on' : ''}" data-act="ch" data-i="${i}" title="${V.esc(c.c)}">${i + 1}. ${V.esc(c.c.length > 24 ? c.c.slice(0, 23) + '…' : c.c)}</button>`).join('')}</div><div class="row gap-s">${V.ui.btn('All chapters', { kind: 'ghost', size: 'xs', act: 'chall' })}${V.ui.btn('Clear', { kind: 'ghost', size: 'xs', act: 'chnone' })}</div></div>
          <div class="r"><span>Paper</span>${V.ui.seg([{ id: 'full', label: `Full · ${fullMarks(P.g, P.subj)} marks` }, { id: 'pt', label: 'Unit test · 40' }], P.size, 'size')}</div>
          <div class="r"><span>Difficulty</span>${V.ui.seg(Object.entries(MIX).map(([id, m]) => ({ id, label: m.label })), P.mix, 'mix')}<small>${Math.round(MIX[P.mix].E * 100)}% easy · ${Math.round(MIX[P.mix].A * 100)}% average · ${Math.round(MIX[P.mix].H * 100)}% higher-order</small></div>
          <div class="r"><span>Competency-based questions</span>${V.ui.seg(['30', '40', '50'].map((x) => ({ id: x, label: x + '%' })), String(P.comp), 'comp')}</div>
          <div class="row gap-s" style="flex-wrap:wrap">${V.ui.btn('Generate with AI', { kind: 'ai', icon: 'sparkles', act: 'gen' })}${V.ui.btn('Describe by voice', { kind: 'soft', icon: 'mic', act: 'pvoice' })}</div>
        </div>` })}
        ${V.ui.panel({ title: 'Blueprint', sub: 'Marks by chapter and section', flush: true, body: blueprintHtml(X) })}
      </div>
      <section class="panel" id="pp-p">
        <div class="panel-h"><div><h3>${V.esc(P.title)} — Class ${V.esc(P.g)} ${V.esc(P.subj)}</h3><p>${X.nQ} questions · ${X.total} marks · ${X.dur / 60} h · difficulty ${Math.round((X.diff.E / X.total) * 100)} / ${Math.round((X.diff.A / X.total) * 100)} / ${Math.round((X.diff.H / X.total) * 100)} · competency ${Math.round(X.comp * 100)}%</p></div>${V.ui.btn('Save', { kind: 'primary', size: 'sm', icon: 'check', act: 'psave' })}</div>
        <div class="ex-ptool"><label>${V.ui.toggle(P.key, 'key')}Show answer key</label><label>${V.ui.toggle(P.tags, 'tags')}Difficulty & competency tags</label><span class="sp"></span>${V.ui.btn('Print paper', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'pprint' })}${V.ui.btn('Print marking scheme', { kind: 'ghost', size: 'sm', icon: 'clipboard-check', act: 'kprint' })}</div>
        <div class="ex-paper" id="pp-body">${paperHtml(P, X, { key: P.key, regen: true, tags: P.tags })}</div>
      </section>
    </div>
    <section class="panel mt" id="pp-saved"><div class="panel-h"><div><h3>Saved papers</h3><p>Stored as settings and seeds — the exact paper is rebuilt on demand · Draft → In review → Approved</p></div></div><div id="pp-st"></div></section>`;
    const stTone = (x) => (x === 'Approved' ? 'good' : x === 'In review' ? 'info' : 'neutral');
    V.ui.table(pg.body.querySelector('#pp-st'), {
      rows: saved, pageSize: 6, search: 'Search saved papers…', searchKeys: ['title', 'subject', 'by', (r) => 'class ' + r.grade],
      filters: [{ key: 'status', label: 'Any status', options: ['Draft', 'In review', 'Approved'] }, { key: 'grade', label: 'All classes', options: PAPER_CLASSES.map((g) => ({ value: g, label: 'Class ' + g })) }],
      columns: [
        { key: 'title', label: 'Paper', sort: true, render: (r) => `<div class="who"><span class="ex-fi">${V.icon('file', 16)}</span><div style="min-width:0"><b class="ellip">${V.esc(r.title)}</b><small>Class ${V.esc(r.grade)} · ${r.size === 'pt' ? '40 marks' : fullMarks(r.grade, r.subject) + ' marks'} · ${MIX[r.mix] ? MIX[r.mix].label.toLowerCase() : 'balanced'} · ${r.comp}% competency</small></div></div>` },
        { key: 'by', label: 'Set by', sort: true, render: (r) => `${V.esc(r.by)}${V.isGroup() ? `<div class="muted" style="font-size:12px">${sname(r.schoolId)}</div>` : ''}` },
        { key: 'at', label: 'Saved', sort: true, render: (r) => `<span class="ink2">${V.fmt.rel(r.at)}</span>` },
        { key: 'status', label: 'Status', sort: true, render: (r) => V.ui.badge(r.status, stTone(r.status)) },
        { key: 'a', label: '', align: 'r', render: (r) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Open', { kind: 'ghost', size: 'xs', icon: 'eye', attrs: 'data-ract="open"' })}${r.status !== 'Approved' ? V.ui.btn(r.status === 'Draft' ? 'Send for review' : 'Approve', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="ok"' }) : ''}</div>` },
      ],
      initialSort: { key: 'at', dir: -1 },
      onRow: (r) => openSaved(r),
      actions: { open: (r) => openSaved(r), ok: (r) => advance(r) },
      empty: 'No saved papers yet — generate one and press Save',
    });
    function openSaved(x) { Object.assign(P, { g: x.grade, subj: x.subject, size: x.size, ch: x.ch || null, mix: x.mix, comp: x.comp, seeds: Object.assign({}, x.seeds || {}), title: String(x.title).split(' — ')[0] }); V.toast(`Opened **${x.title}**`, { tone: 'info' }); V.refresh(); const top = document.querySelector('#pp-p'); if (top) top.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    function advance(x) { const next = x.status === 'Draft' ? 'In review' : 'Approved'; V.db.update('qPapers', x.id, { status: next }); V.log(`Question paper “${x.title}” → ${next}`, { module: 'exams', schoolId: x.schoolId }); if (next === 'Approved') V.notify({ title: 'Question paper approved', text: `${x.title} (Class ${x.grade}) moved to the exam-cell vault.`, tone: 'good', icon: 'file', schoolId: x.schoolId, href: 'exams/papers' }); V.toast(`**${x.title}** — ${next.toLowerCase()}`, { tone: 'good' }); V.refresh(); }
    if (P.tags) pg.body.querySelectorAll('.exp-tag').forEach((e) => { e.style.display = 'block'; });
    pg.body.querySelectorAll('[data-pp]').forEach((s) => { s.onchange = () => { const k = s.dataset.pp; P[k] = s.value; if (k === 'g') { const subs = paperSubjects(P.g); if (!subs.includes(P.subj)) P.subj = subs[0]; } P.ch = null; P.seeds = {}; P.title = null; V.refresh(); }; });
    const regenAll = async (why) => {
      const box = pg.body.querySelector('#pp-body'); const steps = ['Reading the NCERT chapter list', `Applying the CBSE ${SESSION} section pattern`, `Balancing difficulty ${MIX[P.mix].sub}`, `Targeting ${P.comp}% competency-based questions`, 'Writing the answer key'];
      box.innerHTML = `<div class="ex-steps" style="padding:18px 4px">${steps.map((s2) => `<div class="ex-step"><i>${V.icon('dot', 12)}</i><span>${s2}</span></div>`).join('')}</div>`;
      const els = box.querySelectorAll('.ex-step');
      for (let i = 0; i < els.length; i++) { els[i].classList.add('on'); await V.sleep(230 + Math.random() * 160); els[i].classList.remove('on'); els[i].classList.add('done'); els[i].querySelector('i').innerHTML = V.icon('check', 12); }
      P.gen = (P.gen || 0) + 1; P.seeds = { A: P.gen, B: P.gen, C: P.gen, D: P.gen, E: P.gen };
      V.log(`AI generated a question paper: Class ${P.g} ${P.subj}, ${P.size === 'pt' ? 40 : fullMarks(P.g, P.subj)} marks${why ? ' (' + why + ')' : ''}`, { module: 'exams' });
      V.toast(`New **Class ${P.g} ${P.subj}** paper ready — ${MIX[P.mix].label.toLowerCase()} mix, ${P.comp}% competency`, { tone: 'ai' }); V.refresh();
    };
    V.bind(pg.body, {
      ch: (b) => { const i = +b.dataset.i; let c = P.ch ? P.ch.slice() : chs.map((_, k) => k); c = c.includes(i) ? c.filter((x) => x !== i) : [...c, i].sort((a, b2) => a - b2); if (!c.length) { V.toast('Keep at least one chapter', { tone: 'warn' }); return; } P.ch = c.length === chs.length ? null : c; V.refresh(); },
      chall: () => { P.ch = null; V.refresh(); },
      chnone: () => { P.ch = [0]; V.toast('Pick the chapters for this paper — only chapter 1 is selected', { tone: 'info' }); V.refresh(); },
      size: (b) => { P.size = b.dataset.v; P.title = null; V.refresh(); },
      mix: (b) => { P.mix = b.dataset.v; V.refresh(); },
      comp: (b) => { P.comp = +b.dataset.v; V.refresh(); },
      key: () => { P.key = !P.key; V.refresh(); },
      tags: () => { P.tags = !P.tags; V.refresh(); },
      gen: () => regenAll(),
      regen: async (b) => { const id = b.dataset.id; b.classList.add('busy'); await V.ai.think(450, 800); P.seeds = Object.assign({}, P.seeds, { [id]: ((P.seeds || {})[id] || 0) + 7 }); V.log(`Regenerated Section ${id} of the Class ${P.g} ${P.subj} paper`, { module: 'exams' }); V.toast(`Section ${id} rewritten — same pattern, new questions`, { tone: 'ai' }); V.refresh(); },
      pvoice: () => paperVoice(regenAll),
      pprint: () => { V.ui.print(`${P.title} — Class ${P.g} ${P.subj}`, paperHtml(P, X, {}), PAPER_CSS); V.log(`Printed question paper: Class ${P.g} ${P.subj}`, { module: 'exams' }); },
      kprint: () => { V.ui.print(`Marking scheme — Class ${P.g} ${P.subj}`, `<p style="text-align:center;font-weight:700;margin:0 0 8px">MARKING SCHEME — CONFIDENTIAL</p>${paperHtml(P, X, { key: true })}`, PAPER_CSS); V.log(`Printed marking scheme: Class ${P.g} ${P.subj}`, { module: 'exams' }); },
      psave: () => { const rec = V.db.add('qPapers', { schoolId: sel.sid || V.activeSchoolId(), grade: P.g, subject: P.subj, size: P.size, ch: P.ch, mix: P.mix, comp: P.comp, seeds: Object.assign({}, P.seeds), title: `${P.title} — ${P.subj}`, by: V.role().name, at: Date.now(), status: 'Draft' }); V.log(`Saved question paper “${rec.title}” (Class ${P.g})`, { module: 'exams' }); V.toast(`Saved **${rec.title}** — send it for review from Saved papers`, { tone: 'good' }); V.refresh(); },
    });
  }
  function blueprintHtml(X) {
    const used = [...new Set([...X.selCh, ...X.borrowed])].sort((a, b) => a - b);
    const cell = (ci, s) => V.sum(s.qs.filter((q) => q.it.ch === ci), (q) => q.m);
    const rows = used.map((ci) => ({ ci, v: X.secs.map((s) => cell(ci, s)) })).filter((r) => V.sum(r.v) > 0);
    const pct = (k) => Math.round((X.diff[k] / X.total) * 100);
    return `<div class="twrap"><table class="tbl ex-bp"><thead><tr><th>Chapter</th>${X.secs.map((s) => `<th class="c">${s.id}</th>`).join('')}<th class="c">Total</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="ellip" style="display:block;max-width:128px" title="${V.esc(X.chs[r.ci].c)}">${r.ci + 1}. ${V.esc(X.chs[r.ci].c)}${X.borrowed.includes(r.ci) ? ' <span class="muted">(added)</span>' : ''}</span></td>${r.v.map((v) => `<td class="c num">${v || '<span class="muted">·</span>'}</td>`).join('')}<td class="c num"><b>${V.sum(r.v)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${X.secs.map((s) => `<td class="c num">${s.tm}</td>`).join('')}<td class="c num">${X.total}</td></tr></tfoot></table></div>
      <div style="padding:12px 16px 14px;display:grid;gap:8px">${['E', 'A', 'H'].map((k) => `<div class="row gap-s" style="font-size:12.5px"><span style="width:96px;color:var(--ink-2)">${DIFFL[k]}</span>${V.ui.progress(pct(k) / 100, { tone: k === 'E' ? 'good' : k === 'A' ? '' : 'warn', w: 110 })}<span class="num">${pct(k)}%</span></div>`).join('')}<div class="row gap-s" style="font-size:12.5px"><span style="width:96px;color:var(--ink-2)">Competency</span>${V.ui.progress(X.comp, { w: 110 })}<span class="num">${Math.round(X.comp * 100)}%</span></div></div>`;
  }
  function paperVoice(regenAll) {
    const P = paperState(); const subs = [...new Set(Object.keys(BANK).map((k) => k.split('|')[0]))];
    V.ui.form({
      title: 'Describe the question paper', sub: 'Say the class, subject, chapters, marks and difficulty — AI builds the paper',
      voiceSample: 'class 8 science, chapters friction and sound, unit test, balanced, 40 percent competency',
      values: { g: P.g, subj: P.subj, size: P.size, mix: P.mix, comp: String(P.comp), title: P.title || defTitle(P) },
      fields: [
        { key: 'g', label: 'Class', type: 'select', options: PAPER_CLASSES.map((g) => ({ value: g, label: 'Class ' + g })), required: true, aliases: ['class', 'kaksha', 'grade', 'std'] },
        { key: 'subj', label: 'Subject', type: 'select', options: subs, required: true, aliases: ['subject', 'vishay', 'paper of'] },
        { key: 'chapters', label: 'Chapters', placeholder: 'e.g. friction, sound — or 9, 10 — leave blank for all', span: 2, aliases: ['chapters', 'chapter', 'topics', 'adhyay', 'path'] },
        { key: 'size', label: 'Paper', type: 'select', options: [{ value: 'full', label: 'Full paper' }, { value: 'pt', label: 'Unit test (40 marks)' }], aliases: ['paper', 'test', 'marks', 'unit test', 'full'] },
        { key: 'mix', label: 'Difficulty', type: 'select', options: Object.entries(MIX).map(([v, m]) => ({ value: v, label: `${m.label} (${m.sub})` })), aliases: ['difficulty', 'level', 'mix'] },
        { key: 'comp', label: 'Competency-based', type: 'select', options: ['30', '40', '50'].map((x) => ({ value: x, label: x + '%' })), aliases: ['competency', 'competency based', 'percent'] },
        { key: 'title', label: 'Exam title', span: 2, aliases: ['title', 'exam', 'name'] },
      ],
      submitLabel: 'Build paper', submitIcon: 'sparkles',
      onSubmit: (v) => {
        const g = PAPER_CLASSES.includes(v.g) ? v.g : P.g; const subsG = paperSubjects(g);
        if (!subsG.includes(v.subj)) { V.toast(`${v.subj} isn’t in the Class ${g} bank — choose ${subsG.join(' or ')}`, { tone: 'warn' }); return false; }
        const chs = BANK[v.subj + '|' + g]; const want = String(v.chapters || '').toLowerCase().split(/,| and |\s&\s/).map((x) => x.trim()).filter(Boolean);
        const pick = want.length ? [...new Set(want.flatMap((w) => (/^\d+$/.test(w) ? [+w - 1] : chs.map((c, i) => (c.c.toLowerCase().includes(w) ? i : -1)))).filter((i) => i >= 0 && i < chs.length))].sort((a, b) => a - b) : [];
        Object.assign(P, { g, subj: v.subj, size: v.size || 'full', mix: v.mix || 'bal', comp: +v.comp || 40, ch: pick.length && pick.length < chs.length ? pick : null, title: v.title || null });
        if (want.length && !pick.length) V.toast('Couldn’t match those chapters — using the whole book', { tone: 'warn' });
        setTimeout(() => regenAll('described by voice'), 80);
      },
    });
  }

  /* ------------------------------------------------------------ board LOC */
  const apaarFor = (s) => String(V.hash(s.id + '|apaar1')).padStart(10, '0').slice(-10) + String(V.hash(s.id + '|apaar2') % 100).padStart(2, '0');
  function renderBoards(pg) {
    const L = locStudents().map(locOf);
    if (!L.length) { pg.body.innerHTML = V.ui.panel({ title: 'Board LOC readiness', body: V.ui.empty(`${V.schoolName(V.state.ui.school, true)} has no Class 10 or 12 — it is a junior campus (Nursery–5).`, 'shield-check') }); return; }
    const ready = L.filter((x) => x.ready); const iss = (k) => L.filter((x) => x.issues.some((i) => i.k === k));
    const feeDue = V.sum(L.filter((x) => x.feeDue), (x) => x.fee);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Candidates', value: L.length, sub: `${L.filter((x) => x.s.grade === '10').length} in Class 10 · ${L.filter((x) => x.s.grade === '12').length} in Class 12` },
      { label: 'LOC-ready', value: ready.length / L.length, fmt: 'pct', sub: `${L.length - ready.length} need action`, tone: ready.length === L.length ? 'good' : 'warn' },
      { label: 'APAAR missing', value: iss('ap').length, sub: 'mandatory for 2026–27 boards', tone: iss('ap').length ? 'bad' : 'good' },
      { label: 'Board fee pending', value: feeDue, fmt: 'inr', sub: `${L.filter((x) => x.feeDue).length} candidates` },
      { label: 'Record mismatches', value: iss('nm').length + iss('cd').length + iss('ph').length, sub: `window closes ${V.fmt.date(locDue, 'short')}` },
    ])}
    <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr));align-items:start">
        ${V.ui.panel({ title: 'Readiness by check', sub: 'Share of candidates passing each check', body: '<div id="loc-h"></div>' })}
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'LOC-ready candidates', body: '<div id="loc-c"></div>' }) : V.ui.panel({ title: 'Class 10 vs Class 12', body: ['10', '12'].map((g) => { const x = L.filter((y) => y.s.grade === g); const r = x.length ? x.filter((y) => y.ready).length / x.length : 0; return `<div class="row gap-s" style="margin:10px 0;font-size:13px"><span style="width:70px">Class ${g}</span>${V.ui.progress(r, { tone: r > 0.9 ? 'good' : 'warn', w: 220 })}<span class="num">${Math.round(r * 100)}%</span><span class="muted" style="margin-left:auto">${x.length} candidates</span></div>`; }).join('') })}
    </div>
    <section class="panel mt" id="loc-t"></section>`;
    const checks = [['ap', 'APAAR ID'], ['nm', 'Name & DOB match'], ['cd', 'Subject codes'], ['fee', 'Board fee paid'], ['ph', 'Photo & signature']];
    V.chart.hbar(pg.body.querySelector('#loc-h'), { items: checks.map(([k, l]) => { const ok = L.length - iss(k).length; return { label: l, sub: `${iss(k).length} to fix`, value: +((ok / L.length) * 100).toFixed(1), color: iss(k).length ? 'var(--s4)' : 'var(--s3)' }; }), max: 100, fmt: (v) => v + '%' });
    if (V.isGroup()) V.chart.hbar(pg.body.querySelector('#loc-c'), { items: V.schools().map((sc) => { const x = L.filter((y) => y.s.schoolId === sc.id); return x.length ? { label: sc.short, sub: `${x.length} candidates`, value: Math.round((x.filter((y) => y.ready).length / x.length) * 100), color: 'var(--s1)' } : null; }).filter(Boolean), max: 100, fmt: (v) => v + '%' });
    const host = pg.body.querySelector('#loc-t');
    host.innerHTML = `<div class="panel-h"><div><h3>List of Candidates (LOC)</h3><p>CBSE ${SESSION} · checks against APAAR, the admission register and Class 9/11 registration</p></div><div class="row gap-s">${V.ui.btn('Fix with AI', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'fixall' })}${V.ui.btn('Print LOC', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'locprint' })}</div></div><div id="loc-tt"></div>`;
    V.ui.table(host.querySelector('#loc-tt'), {
      rows: L.map((x) => Object.assign({ id: x.s.id, name: x.s.name, cls: V.fmt.cls(x.s.grade, x.s.section), grade: x.s.grade, ok: x.ready ? 'Ready' : 'Not ready' }, x)), pageSize: 10, search: 'Search candidate or admission no…', searchKeys: ['name', (r) => r.s.admNo, 'cls'],
      initialSort: { key: 'n', dir: -1 },
      filters: [{ key: 'grade', label: 'Class 10 & 12', options: [{ value: '10', label: 'Class 10' }, { value: '12', label: 'Class 12' }] }, { key: 'ok', label: 'All candidates', options: ['Not ready', 'Ready'] }, { key: 'iss', label: 'Any issue', options: checks.map(([k, l]) => ({ value: k, label: l })), test: (r, v) => r.issues.some((i) => i.k === v) }],
      columns: [
        { key: 'name', label: 'Candidate', sort: true, render: (r) => `<div class="who">${V.ui.avatar(r.name, { size: 28 })}<div style="min-width:0"><b class="ellip">${V.esc(r.name)}</b><small>${V.esc(r.cls)} · ${V.esc(r.s.admNo || '')}${V.isGroup() ? ' · ' + sname(r.s.schoolId) : ''}</small></div></div>` },
        { key: 'ap', label: 'APAAR', render: (r) => (r.s.apaar ? `<span class="num ink2">•••• ${V.esc(String(r.s.apaar).slice(-4))}</span>` : V.ui.badge(r.fx.ap === 'req' ? 'Consent sent' : 'Missing', r.fx.ap === 'req' ? 'info' : 'bad')) },
        { key: 'subs', label: 'Subject codes', render: (r) => `<span class="num ink2" style="font-size:12px;white-space:nowrap">${r.subs.map((x) => x[1]).join(' · ')}</span>` },
        { key: 'fee', label: 'Board fee', align: 'r', render: (r) => `<span class="num">${V.fmt.inr(r.fee)}</span><div>${r.feeDue ? V.ui.badge(r.fx.fee === 'rem' ? 'Reminded' : 'Due', 'warn', { dot: false }) : V.ui.badge('Paid', 'good', { dot: false })}</div>` },
        { key: 'n', label: 'Issues', sort: (r) => r.issues.length, render: (r) => (r.issues.length ? `<div class="ex-loc">${r.issues.map((i) => V.ui.badge(i.label, i.tone, { dot: false })).join('')}</div>` : V.ui.badge('Ready', 'good')) },
        { key: 'a', label: '', align: 'r', render: (r) => V.ui.btn(r.ready ? 'View' : 'Fix', { kind: r.ready ? 'ghost' : 'soft', size: 'xs', icon: r.ready ? 'eye' : 'wrench', attrs: 'data-ract="fix"' }) },
      ],
      onRow: (r) => openLoc(r.s),
      actions: { fix: (r) => openLoc(r.s) },
    });
    V.bind(pg.body, {
      fixall: () => fixAll(),
      locprint: () => {
        const by = V.groupBy(V.sortBy(L, (x) => x.s.schoolId + x.s.grade + x.s.section + String(x.s.roll).padStart(3, '0')), (x) => x.s.schoolId + '|' + x.s.grade);
        const html = Object.entries(by).map(([k, xs]) => { const [sid, g] = k.split('|'); const sc = V.schoolOf(sid); return `<section style="page-break-after:always"><h2>${V.esc(sc.name)}</h2><p>List of Candidates · Class ${g} · CBSE ${SESSION} · affiliation ${V.esc(sc.affiliation || '')}</p><table><thead><tr><th>#</th><th>Candidate</th><th>Adm. no.</th><th>DOB</th><th>APAAR</th><th>Subject codes</th><th>Fee</th><th>Status</th></tr></thead><tbody>${xs.map((x, i) => `<tr><td>${i + 1}</td><td>${V.esc(x.s.name)}</td><td>${V.esc(x.s.admNo || '')}</td><td>${V.fmt.date(x.s.dob)}</td><td>${V.esc(x.s.apaar || '—')}</td><td>${x.subs.map((y) => y[1]).join(', ')}</td><td>${x.feeDue ? 'Due' : 'Paid'}</td><td>${x.ready ? 'Ready' : x.issues.map((y) => y.label).join('; ')}</td></tr>`).join('')}</tbody></table></section>`; }).join('');
        V.ui.print('List of Candidates', html, 'td,th{font-size:11px;padding:5px}'); V.log(`Printed LOC for ${L.length} candidates`, { module: 'exams' });
      },
    });
  }
  function openLoc(s0) {
    const x = locOf(V.db.get('students', s0.id) || s0); const s = x.s; const cls = V.fmt.cls(s.grade, s.section);
    const row = (k, label, ok, detail, btns) => `<div class="li"><span class="ico ${ok ? 'good' : 'warn'}">${V.icon(ok ? 'check' : 'alert', 16)}</span><div class="t"><b>${V.esc(label)}</b><small>${V.esc(detail)}</small></div><div class="row gap-s">${ok ? '' : btns}</div></div>`;
    const I = (k) => x.issues.find((i) => i.k === k);
    const body = `<div class="ex-chk list">
      ${row('ap', 'APAAR ID', !I('ap'), I('ap') ? I('ap').detail : `${s.apaar} · verified with DigiLocker`, s.consent ? V.ui.btn('Generate via UDISE+', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'fap' }) : V.ui.btn(x.fx.ap === 'req' ? 'Resend consent' : 'Send consent request', { kind: 'soft', size: 'xs', icon: 'send', act: 'rap' }))}
      ${row('nm', 'Name & date of birth', !I('nm'), I('nm') ? I('nm').detail : 'Matches APAAR and the admission register', V.ui.btn('Correct to APAAR record', { kind: 'soft', size: 'xs', icon: 'check', act: 'fnm' }))}
      ${row('cd', 'Subject codes', !I('cd'), I('cd') ? I('cd').detail : x.subs.map((y) => `${y[0]} ${y[1]}`).join(' · '), V.ui.btn('Correct code', { kind: 'soft', size: 'xs', icon: 'check', act: 'fcd' }))}
      ${row('fee', 'Board fee', !I('fee'), I('fee') ? I('fee').detail : `${V.fmt.inr(x.fee)} paid`, `${V.ui.btn('Record payment', { kind: 'soft', size: 'xs', icon: 'rupee', act: 'ffee' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'send', tip: 'Send reminder', act: 'rfee' })}`)}
      ${row('ph', 'Photo & signature', !I('ph'), I('ph') ? I('ph').detail : 'Clear photo, signature on file', `${V.ui.btn('Mark received', { kind: 'soft', size: 'xs', icon: 'check', act: 'fph' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'send', tip: 'Request re-upload', act: 'rph' })}`)}
    </div><p class="muted" style="font-size:12.5px;margin-top:12px">Fee: ₹1,500 for five subjects, ₹300 for each additional subject${s.grade === '12' ? ', ₹150 per practical subject' : ''}. Window closes ${V.fmt.date(locDue, 'day')}.</p>`;
    const api = V.ui.drawer({ title: V.esc(s.name), sub: `${cls} · ${V.esc(s.admNo || '')} · ${x.ready ? 'LOC-ready' : `${x.issues.length} issue${x.issues.length === 1 ? '' : 's'}`}`, body, actions: [{ label: 'Close', kind: 'primary' }] });
    const fx = () => { const f = kvo('exLocFix'); return (f[s.id] = f[s.id] || {}); };
    const done = (msg) => { V.save(); V.log(`LOC · ${s.name} (${cls}): ${msg}`, { module: 'exams', schoolId: s.schoolId }); V.toast(`**${firstName(s)}** — ${msg}`, { tone: 'good' }); api.close(); V.refresh(); setTimeout(() => openLoc(s), 260); };
    V.bind(api.el, {
      fap: async (b) => { b.classList.add('busy'); await V.ai.think(600, 1000); V.db.update('students', s.id, { apaar: apaarFor(s) }); done('APAAR ID generated through UDISE+ and linked'); },
      rap: () => { const f = fx(); f.ap = 'req'; f.apAt = Date.now(); done('APAAR consent request sent to parents'); },
      fnm: () => { fx().nm = 1; done('record corrected to match APAAR'); },
      fcd: () => { fx().cd = 1; done('subject code corrected from registration'); },
      rfee: () => { fx().fee = 'rem'; done(`board-fee reminder sent (${V.fmt.inr(x.fee)})`); },
      fph: () => { fx().ph = 1; done('photo and signature marked received'); },
      rph: () => { fx().ph = 'req'; done('photo re-upload requested on the parent app'); },
      ffee: () => V.ui.form({
        title: `Board fee — ${s.name}`, sub: `${cls} · ${V.fmt.inr(x.fee)} due to CBSE through the school`,
        voiceSample: `amount ${x.fee} paid by UPI reference 4471 2290`, values: { amt: String(x.fee), mode: 'UPI' },
        fields: [{ key: 'amt', label: 'Amount (₹)', type: 'number', required: true, aliases: ['amount', 'rupees', 'paid', 'fee'] }, { key: 'mode', label: 'Mode', type: 'select', options: ['UPI', 'Net banking', 'Cheque', 'Cash'], aliases: ['mode', 'by', 'through', 'via'] }, { key: 'ref', label: 'Reference', placeholder: 'UTR / cheque no.', aliases: ['reference', 'ref', 'utr', 'transaction'] }],
        submitLabel: 'Record payment', submitIcon: 'rupee',
        onSubmit: (v) => { if (+v.amt < x.fee) { V.toast(`${V.fmt.inr(x.fee)} is due — ${V.fmt.inr(+v.amt)} is short`, { tone: 'warn' }); return false; } fx().fee = 1; done(`board fee ${V.fmt.inr(+v.amt)} recorded (${v.mode}${v.ref ? ' · ' + v.ref : ''})`); },
      }),
    });
  }
  /* quiet: run from the AI strip (which shows its own progress) — no modal, returns the summary for the strip toast */
  async function fixAll(o = {}) {
    const L = locStudents().map(locOf).filter((x) => !x.ready);
    if (!L.length) { if (o.quiet) return 'Every Class 10 & 12 candidate is already LOC-ready'; V.toast('Every Class 10 & 12 candidate is LOC-ready', { tone: 'good' }); return; }
    const steps = [['nm', 'Matching names and dates of birth with APAAR records'], ['cd', 'Checking subject codes against Class 9/11 registration'], ['ap', 'Generating missing APAAR IDs through UDISE+'], ['ph', 'Enhancing photos and requesting missing signatures'], ['fee', 'Sending board-fee reminders to parents']];
    const m = o.quiet ? { el: document.createElement('div') } : V.ui.modal({ title: 'Fix LOC issues with AI', sub: `${L.length} candidates need action · window closes ${V.fmt.date(locDue, 'short')}`, body: `<div class="ex-steps">${steps.map((s, i) => `<div class="ex-step" data-i="${i}"><i>${V.icon('dot', 12)}</i><span>${s[1]}</span><em></em></div>`).join('')}</div><p class="ink2" id="fx-sum" style="font-size:13px;margin-top:14px;line-height:1.5"></p>`, actions: [{ label: 'Close', kind: 'primary' }], onClose: () => V.refresh() });
    const F = kvo('exLocFix'); const res = {};
    for (let i = 0; i < steps.length; i++) {
      const el = m.el.querySelector(`.ex-step[data-i="${i}"]`); if (el) el.classList.add('on');
      if (!o.quiet) await V.sleep(480 + Math.random() * 320);
      const k = steps[i][0]; let n = 0, req = 0;
      L.forEach((x) => {
        if (!x.issues.some((y) => y.k === k)) return; const f = (F[x.s.id] = F[x.s.id] || {});
        if (k === 'nm' || k === 'cd') { f[k] = 1; n++; }
        else if (k === 'ap') { if (x.s.consent) { V.db.update('students', x.s.id, { apaar: apaarFor(x.s) }); n++; } else { f.ap = 'req'; f.apAt = Date.now(); req++; } }
        else if (k === 'ph') { if (V.hash(x.s.id + '|ph') % 10 < 7) { f.ph = 1; n++; } else { f.ph = 'req'; req++; } }
        else if (k === 'fee') { f.fee = 'rem'; n++; }
      });
      res[k] = [n, req];
      if (el) { el.classList.remove('on'); el.classList.add('done'); el.querySelector('i').innerHTML = V.icon('check', 12); el.querySelector('em').textContent = k === 'fee' ? `${n} reminded` : k === 'ap' ? `${n} generated · ${req} consents sent` : k === 'ph' ? `${n} fixed · ${req} requested` : `${n} fixed`; }
    }
    V.save();
    const after = locStudents().map(locOf); const rd = after.filter((x) => x.ready).length;
    const sum = `${res.nm[0] + res.cd[0] + res.ap[0] + res.ph[0]} issues resolved. ${rd} of ${after.length} candidates are now LOC-ready; the rest wait on parents (${res.ap[1]} APAAR consents, ${res.fee[0]} fee payments, ${res.ph[1]} photos).`;
    const se = m.el.querySelector('#fx-sum'); if (se) se.textContent = sum;
    V.log(`AI LOC fix: ${sum}`, { module: 'exams' });
    V.notify({ title: `LOC readiness now ${Math.round((rd / after.length) * 100)}%`, text: sum, tone: 'good', icon: 'shield-check', href: 'exams/boards' });
    if (o.quiet) { V.refresh(); return `LOC fixed — ${rd}/${after.length} candidates ready; ${res.ap[1] + res.fee[0] + res.ph[1]} items now wait on parents`; }
    V.toast(`LOC fixed with AI — **${rd}/${after.length}** candidates ready`, { tone: 'ai' });
  }

  /* ================================================================ intents */
  const SUBJ_RE = [[/\bsocial (science|studies)\b|\bsst\b/, 'Social Science'], [/\bpolitical science\b|\bpol ?sci\b/, 'Political Science'], [/\bcomputer science\b/, 'Computer Science'], [/\binformation technology\b/, 'Information Technology'], [/\bmaths?\b|\bmathematics\b|\bganit\b/, 'Mathematics'], [/\bscience\b|\bvigyan\b/, 'Science'], [/\benglish\b/, 'English'], [/\bhindi\b/, 'Hindi'], [/\bsanskrit\b/, 'Sanskrit'], [/\bphysics\b/, 'Physics'], [/\bchemistry\b/, 'Chemistry'], [/\bbiology\b|\bbio\b/, 'Biology'], [/\baccounts?\b|\baccountancy\b/, 'Accountancy'], [/\bbusiness studies\b|\bbst\b/, 'Business Studies'], [/\beconomics\b/, 'Economics'], [/\bhistory\b/, 'History'], [/\bpsychology\b/, 'Psychology'], [/\bcomputers?\b/, 'Computer'], [/\bevs\b/, 'EVS']];
  const parseSubj = (t) => { for (const [re, s] of SUBJ_RE) if (re.test(t)) return s; return null; };
  const parseTerm = (t, g) => { const k = /pre ?board (ii|2)\b/.test(t) ? 'pb2' : /pre ?board/.test(t) ? 'pb1' : /half ?yearly|mid ?term|term 1/.test(t) ? 'hy' : /\b(pt|periodic test|unit test) ?(1|i|one)\b/.test(t) ? 'pt1' : /\b(pt|periodic test|unit test) ?(2|ii|two)\b/.test(t) ? 'pt2' : null; const x = k ? TM[k] : lastDone(); return g && !inTerm(x, g) ? lastDone() : x; };
  /* campuses an intent should read: every campus that has the class in group view, else the selected one */
  const intentIds = (g) => (V.isGroup() ? V.schools().filter((sc) => sc.grades.includes(g)).map((sc) => sc.id) : [V.state.ui.school]);
  const whereTxt = (ids) => (V.isGroup() ? 'across the group' : 'at ' + V.schoolName(ids[0], true));
  const pctOf = (term, s, subj) => (subj ? (result(term, s, subj) || {}).pct : overall(term, s));
  const ok = (v) => v != null && !isNaN(v);
  const noClass = (g) => { if (V.isGroup()) return intentIds(g).length ? null : { text: `No campus in the group runs ${V.fmt.grade(g)}.`, hi: `समूह के किसी कैंपस में ${V.fmt.grade(g)} नहीं है।` }; const sc = V.schoolOf(V.state.ui.school); return sc.grades.includes(g) ? null : { text: `${V.schoolName(sc.id, true)} doesn’t have ${V.fmt.grade(g)} — it runs ${V.fmt.grade(sc.grades[0])} to ${V.fmt.grade(sc.grades[sc.grades.length - 1])}.`, hi: `${V.schoolName(sc.id, true)} में ${V.fmt.grade(g)} नहीं है।` }; };
  V.ai.intent({ id: 'exams-topper', priority: 79,
    match: (t) => { if (!/\b(top(ped|per|pers|s)?|first rank|rank 1|highest (marks|score)|sabse (zyada|acche) (marks|number))\b/.test(t) || /\bfee|bus|attendance\b/.test(t)) return null; const c = V.ai.parseClass(t); return c ? { c, subj: parseSubj(t), t } : null; },
    run: (a) => {
      const g = a.c.grade; const nc = noClass(g); if (nc) return nc; const ids = intentIds(g); const subj = a.subj && examSubjects(g).includes(a.subj) ? a.subj : null;
      const label = a.c.section ? V.fmt.cls(g, a.c.section) : V.fmt.grade(g); const camp = (s) => (V.isGroup() ? ` (${sname(s.schoolId)})` : '');
      const studs = ids.flatMap((sid) => V.studentsOf(sid, g, a.c.section || undefined)).filter((s) => !subj || takes(s, subj));
      const pick = (term) => studs.map((s) => ({ s, p: pctOf(term, s, subj) })).filter((x) => ok(x.p));
      let term = parseTerm(a.t, g); let sc = pick(term); let note = '';
      if (!sc.length && term.id !== lastDone().id) { note = `${term.short} marks aren’t in yet, so here is ${lastDone().short}. `; term = lastDone(); sc = pick(term); }
      if (!sc.length) return { text: `I don’t have ${term.short} marks for ${label}${subj ? ' in ' + subj : ''} ${whereTxt(ids)} yet.`, hi: `${label} के ${term.short} अंक अभी उपलब्ध नहीं हैं।` };
      const top = V.sortBy(sc, (x) => -x.p).slice(0, 5); const tied = top.filter((x) => x.p === top[0].p); const rest = top.filter((x) => x.p < top[0].p).slice(0, 2);
      const head = tied.length > 1
        ? `**${tied.slice(0, 3).map((x) => x.s.name + camp(x.s)).join('**, **')}** share the top spot in ${label}${subj ? ' ' + subj : ''} ${whereTxt(ids)} in ${term.short} with **${top[0].p.toFixed(1)}%**.`
        : `**${top[0].s.name}**${camp(top[0].s)} topped ${label}${subj ? ' in ' + subj : ''} ${whereTxt(ids)} in ${term.short} with **${top[0].p.toFixed(1)}%**.`;
      return {
        text: `${note}${head}${rest.length ? ` Next: ${rest.map((x) => `${firstName(x.s)} ${x.p.toFixed(1)}%`).join(', ')}.` : ''}`,
        hi: `${term.short} में ${label}${subj ? ' ' + subj + ' में' : ''} **${tied.map((x) => x.s.name).slice(0, 3).join(', ')}** सबसे आगे रहे — **${top[0].p.toFixed(1)}%**।`,
        list: top.map((x, i) => ({ title: `${i + 1}. ${x.s.name}`, sub: `${V.fmt.cls(x.s.grade, x.s.section)}${V.isGroup() ? ' · ' + sname(x.s.schoolId) : ''} · ${x.p.toFixed(1)}%`, icon: x.p === top[0].p ? 'trophy' : 'user', open: x.s.id })),
        actions: [{ label: 'Open results', go: 'exams/results' }],
      };
    } });
  V.ai.intent({ id: 'exams-paper', priority: 78,
    match: (t) => { if (!/\b(question paper|test paper|sample paper|exam paper|paper)\b/.test(t) || !/\b(make|create|generate|set|prepare|draft|banao|bana|build|write)\b/.test(t)) return null; const c = V.ai.parseClass(t); return { g: c ? c.grade : null, subj: parseSubj(t), pt: /\b(unit test|periodic test|40 marks|pt)\b/.test(t) }; },
    run: (a) => {
      const g = PAPER_CLASSES.includes(a.g) ? a.g : '10'; const subs = paperSubjects(g); const subj = subs.includes(a.subj) ? a.subj : subs[0];
      const P = paperState(); Object.assign(P, { g, subj, ch: null, size: a.pt ? 'pt' : 'full', seeds: {}, title: null, gen: (P.gen || 0) + 1 }); P.seeds = { A: P.gen, B: P.gen, C: P.gen, D: P.gen, E: P.gen };
      const X = buildPaper(P);
      V.log(`Voice/chat: generated a Class ${g} ${subj} question paper`, { module: 'exams' });
      return {
        text: `Done — a **Class ${g} ${subj}** paper: ${X.nQ} questions, ${X.total} marks, ${X.dur / 60} h, sections A–E with ${Math.round(X.comp * 100)}% competency-based questions and an answer key.${a.g && !PAPER_CLASSES.includes(a.g) ? ` (Class ${a.g} isn’t in the bank yet, so I used Class 10.)` : ''}`,
        hi: `कक्षा ${g} ${subj} का प्रश्न-पत्र तैयार है — ${X.nQ} प्रश्न, ${X.total} अंक।`,
        actions: [{ label: 'Open the paper', go: `exams/papers?g=${g}&s=${encodeURIComponent(subj)}` }],
        go: 'exams/papers',
      };
    } });
  V.ai.intent({ id: 'exams-average', priority: 77,
    match: (t) => { if (!/\b(average|avg|mean|ausat|class performance)\b/.test(t) || /\b(attendance|present|absent|fee|fees|bus|salary|age)\b/.test(t)) return null; const c = V.ai.parseClass(t); return c ? { c, subj: parseSubj(t), t } : null; },
    run: (a) => {
      const g = a.c.grade; const nc = noClass(g); if (nc) return nc; const ids = intentIds(g); const subj = a.subj && examSubjects(g).includes(a.subj) ? a.subj : null; const term = parseTerm(a.t, g);
      const label = a.c.section ? V.fmt.cls(g, a.c.section) : V.fmt.grade(g);
      const grp = (studs) => { const L = studs.map((s) => pctOf(term, s, subj)).filter(ok); return { n: L.length, a: L.length ? V.avg(L) : null }; };
      const per = (V.isGroup()
        ? ids.map((sid) => Object.assign({ name: sname(sid) }, grp(V.studentsOf(sid, g, a.c.section || undefined))))
        : (a.c.section ? [a.c.section] : sectionsOf(ids[0])).map((x) => Object.assign({ name: V.fmt.cls(g, x) }, grp(V.studentsOf(ids[0], g, x))))).filter((y) => y.a != null);
      if (!per.length) return { text: `No ${term.short} marks yet for ${label}${subj ? ' in ' + subj : ''} ${whereTxt(ids)}.`, hi: `${label} के ${term.short} अंक अभी उपलब्ध नहीं हैं।` };
      const all = V.sum(per, (y) => y.a * y.n) / V.sum(per, (y) => y.n); const best = V.sortBy(per, (y) => -y.a)[0];
      return {
        text: `${label}${subj ? ' ' + subj : ''} averaged **${all.toFixed(1)}%** in ${term.short} ${whereTxt(ids)}${per.length > 1 ? ` — best ${V.isGroup() ? 'campus' : 'section'} ${best.name} at ${best.a.toFixed(1)}%` : ''}.`,
        hi: `${term.short} में ${label}${subj ? ' ' + subj : ''} का औसत **${all.toFixed(1)}%** रहा।`,
        list: V.sortBy(per, (y) => -y.a).map((y) => ({ title: y.name, sub: `${y.a.toFixed(1)}% · ${y.n} students`, icon: 'chart' })),
        actions: [{ label: 'Open results', go: 'exams/results' }],
      };
    } });
  V.ai.intent({ id: 'exams-datesheet', priority: 76,
    match: (t) => (/\b(date ?sheet|exam (schedule|dates|timetable|time table)|pre ?board (schedule|dates|date sheet)|when (is|are) (the )?(exam|exams|pre ?board|half ?yearly|annual))\b/.test(t) ? { t } : null),
    run: (a) => {
      const sid = V.isGroup() ? V.schools()[0].id : V.state.ui.school; const c = V.ai.parseClass(a.t); const t = /annual|final/.test(a.t) ? TM.annual : /half/.test(a.t) ? TM.hy : /pre ?board (ii|2)/.test(a.t) ? TM.pb2 : liveTerm();
      if (c && !V.isGroup()) { const nc = noClass(c.grade); if (nc) return nc; }
      const gs = termGrades(t, V.schoolOf(sid)); const g = c && gs.includes(c.grade) ? c.grade : gs.includes('10') ? '10' : gs[gs.length - 1];
      if (!g) return { text: `${t.name} is not held at ${V.schoolName(sid, true)}.`, hi: `${t.name} इस कैंपस में नहीं होती।` };
      const days = Object.values(V.groupBy(V.sortBy(termSubjects(t, g).map((x) => ({ x, d: paperDate(t, g, x) })), (y) => y.d), (y) => V.iso(y.d))).map((ys) => ({ d: ys[0].d, xs: ys.map((y) => y.x) }));
      const st = statusOf(t);
      return {
        text: `**${t.name}** for ${V.fmt.grade(g)} (${st === 'done' ? 'held' : st === 'live' ? 'in progress' : 'upcoming'}, ${paperTime(t)}): ${days.map((y) => `${dLabel(y.d)} ${y.xs.join(' / ')}`).join(' · ')}.`,
        hi: `${V.fmt.grade(g)} की **${t.name}** डेट-शीट: ${days.map((y) => `${dLabel(y.d)} ${y.xs.join(' / ')}`).join(', ')}।`,
        list: days.map((y) => ({ title: y.xs.join(' / '), sub: `${dLabel(y.d)} · ${paperTime(t)}${V.iso(y.d) === TODAY ? ' · today' : ''}`, icon: 'calendar' })),
        actions: [{ label: 'Open date sheet', go: 'exams/schedule' }],
      };
    } });

  /* ============================================================= registration */
  V.register({
    id: 'exams', title: 'Exams & results', group: 'academics', order: 11, icon: 'award',
    aliases: ['exam', 'exams', 'examination', 'marks', 'result', 'results', 'report card', 'progress card', 'hpc', 'question paper', 'date sheet', 'pre-board', 'pre board', 'loc', 'invigilation', 'seating plan', 'pariksha', 'ank'],
    badge: () => { try { const n = locStudents().map(locOf).filter((x) => !x.ready).length; return n || null; } catch (e) { return null; } },
    seed() {
      if (V.db.has('qPapers')) return;
      const r = V.seeded(V.hash('exams|qpapers|v1'));
      const defs = [['dwk', '10', 'Science', 'full', 'Pre-Board II Examination', 'In review', 2, 50], ['ggn', '10', 'Mathematics', 'full', 'Pre-Board II Examination', 'Approved', 6, 50], ['nda', '8', 'Science', 'pt', 'Periodic Test', 'Draft', 1, 40], ['ddn', '12', 'Physics', 'full', 'Pre-Board II Examination', 'In review', 3, 40], ['dwk', '9', 'Mathematics', 'pt', 'Periodic Test', 'Approved', 9, 30]];
      V.db.set('qPapers', defs.filter((d) => V.schoolOf(d[0])).map((d, i) => {
        const subj = d[2] === 'Science' ? ['Science', 'Physics', 'Chemistry', 'Biology'] : [d[2]];
        const pool = V.db.where('staff', (x) => x.schoolId === d[0] && TEACH.includes(x.role) && subj.includes(x.subject)); const by = pool.length ? r.pick(pool) : V.db.find('staff', (x) => x.schoolId === d[0] && x.role === 'PGT');
        return { id: 'qp-' + (i + 1), schoolId: d[0], grade: d[1], subject: d[2], size: d[3], ch: null, mix: 'bal', comp: d[7], seeds: { A: i + 1, B: i + 1, C: i + 1, D: i + 1, E: i + 1 }, title: `${d[4]} — ${d[2]}`, by: by ? by.name : 'Exam cell', at: V.at(r.int(9, 17), r.int(0, 59), -d[6]), status: d[5] };
      }));
    },
    render,
    search(q) {
      const out = []; const t = V.ai.norm(q); const c = V.ai.parseClass(t);
      if (c && c.section) { out.push({ title: `Marks entry — ${V.fmt.cls(c.grade, c.section)}`, sub: 'Enter, check and lock marks', icon: 'edit', run: () => V.go(`exams/marks?class=${c.grade}-${c.section}`) }); out.push({ title: `Report cards — ${V.fmt.cls(c.grade, c.section)}`, sub: 'AI remarks and Holistic Progress Cards', icon: 'award', run: () => V.go(`exams/report-cards?class=${c.grade}-${c.section}`) }); }
      if (/paper|question/.test(t)) out.push({ title: 'Generate a question paper', sub: 'CBSE pattern · NCERT chapters · answer key', icon: 'file', run: () => V.go('exams/papers') });
      if (/loc|apaar|board/.test(t)) out.push({ title: 'Board LOC readiness', sub: 'APAAR, subject codes, board fee', icon: 'shield-check', run: () => V.go('exams/boards') });
      if (/date ?sheet|pre ?board|exam|invigil|seating/.test(t)) out.push({ title: 'Date sheet & invigilation', sub: liveTerm().name, icon: 'calendar', run: () => V.go('exams/schedule') });
      if (/result|topper|marks/.test(t)) out.push({ title: 'Results & analytics', sub: 'Toppers, drops and teacher comparison', icon: 'chart', run: () => V.go('exams/results') });
      if (q.length >= 3) V.db.scope('students', (s) => s.status === 'Active' && exGrade(s.grade) && s.name.toLowerCase().includes(String(q).toLowerCase())).slice(0, 3).forEach((s) => out.push({ title: `Progress card — ${s.name}`, sub: `${V.fmt.cls(s.grade, s.section)} · ${sname(s.schoolId)}`, icon: 'award', run: () => V.go(`exams/report-cards?class=${s.grade}-${s.section}&student=${s.id}`) }));
      return out;
    },
    quick: [{ label: 'Enter marks', icon: 'edit', run: () => V.go('exams/marks') }, { label: 'Generate question paper', icon: 'file', run: () => V.go('exams/papers') }, { label: 'Draft report-card remarks', icon: 'sparkles', run: () => V.go('exams/report-cards') }],
  });
})();

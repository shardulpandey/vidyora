/* Attendance — class registers (roll grid, AI photo headcount, voice roll call, parent alerts),
   class & trend analytics, parent leave applications and biometric staff attendance.
   Persists only overrides: kv attMarks (half-day / medical), attSubmit, attAuto, attCounsel, attCalls, attStaffReg, attNudged,
   attEligNotice, attTrend (compact per-campus trend series); collection studentLeaves (seeded parent leave applications). */
(function () {
  'use strict';
  const V = window.V;
  const ST = { P: { l: 'Present', t: 'good', c: 'var(--good)' }, A: { l: 'Absent', t: 'bad', c: 'var(--bad)' }, L: { l: 'Late', t: 'warn', c: 'var(--s4)' }, H: { l: 'Half-day', t: 'info', c: 'var(--s1)' }, M: { l: 'Medical', t: 'ai', c: 'var(--s7)' } };
  const KEYS = ['P', 'A', 'L', 'H', 'M'];
  const REASONS = ['Medical', 'Family function', 'Sports event', 'Other'];
  const BOARD = ['10', '12'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ------------------------------------------------------------ helpers */
  const kvo = (n) => V.kv(n, {});
  const statusOf = (s) => { const o = kvo('attMarks')[s.id]; if (o === 'H' && s.today === 'P') return 'H'; if (o === 'M' && s.today === 'A') return 'M'; return s.today; };
  const ckey = (sid, g, sec) => `${sid}|${g}|${sec}`;
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const nt = (t) => (t ? String(t).split(':').map((x) => x.padStart(2, '0')).join(':') : '');
  const t12 = (t) => { if (!t) return '—'; let [h, m] = String(t).split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m || 0).padStart(2, '0')} ${ap}`; };
  const scopeStudents = () => V.db.scope('students', (s) => s.status === 'Active');
  const sch = (id) => V.schoolOf(id);
  const sname = (id) => (sch(id) ? sch(id).short : '');
  const pctS = (x) => `${(x * 100).toFixed(1)}%`;
  /** Working days so far this session (Mon–Sat, minus summer vacation and gazetted holidays). */
  const WD = (() => { let n = 0; for (let d = new Date(V.sessionStart); d <= V.today; d = V.addDays(d, 1)) { const m = d.getMonth(), dd = d.getDate(); if (d.getDay() === 0 || (m === 4 && dd >= 18) || m === 5) continue; n++; } return Math.max(20, n - 9); })();
  const missed = (s) => Math.round(((100 - s.att) / 100) * WD);
  const lang = (s) => ((V.hash(s.id + 'lang') % 100) < (s.schoolId === 'lko' || s.schoolId === 'nda' ? 55 : 38) ? 'hi' : 'en');
  const streak = (s) => { if (statusOf(s) !== 'A') return 0; const h = V.hash(s.id + 'streak' + V.iso(V.today)); return (h % 100) < (s.att < 84 ? 55 : 18) ? 2 + (h >>> 8) % 3 : 1; };
  const counsel = () => kvo('attCounsel');
  const leaveToday = (s) => V.db.all('studentLeaves').find((l) => l.studentId === s.id && l.status !== 'Rejected' && l.from <= V.iso(V.today) && l.to >= V.iso(V.today));

  /** Register submission for a class today (seeded for ~84% of classes, overrides persisted). */
  const submission = (sid, g, sec) => {
    const k = ckey(sid, g, sec); const o = kvo('attSubmit')[k];
    if (o && o.d === V.iso(V.today)) return o;
    const h = V.hash(k + V.iso(V.today));
    if (h % 100 < 84) return { at: V.at(7, 54 + (h >>> 6) % 38), seeded: true };
    return null;
  };
  const summary = (list) => { const c = { P: 0, A: 0, L: 0, H: 0, M: 0 }; list.forEach((s) => { c[statusOf(s)]++; }); const n = list.length; return { c, n, present: c.P + c.L + c.H, absent: c.A + c.M, rate: n ? (c.P + c.L + c.H) / n : 0 }; };
  const classesInScope = () => (V.isGroup() ? V.schools() : [V.school()]).flatMap((sc) => V.sectionsOf(sc.id).map((x) => Object.assign({ sid: sc.id }, x)));
  const byClass = () => V.groupBy(scopeStudents(), (s) => ckey(s.schoolId, s.grade, s.section));

  function setStatus(s, st) {
    const m = kvo('attMarks');
    const late = () => { const n = new Date(); const mins = n.getHours() * 60 + n.getMinutes(); return mins > 480 && mins < 600 ? hm(mins) : hm(485 + (V.hash(s.id) % 28)); };
    if (st === 'P') { s.today = 'P'; if (!s.inTime || toMin(s.inTime) > 480) s.inTime = hm(455 + (V.hash(s.id) % 24)); delete m[s.id]; }
    else if (st === 'A') { s.today = 'A'; s.inTime = null; delete m[s.id]; }
    else if (st === 'L') { s.today = 'L'; s.inTime = s.inTime && toMin(s.inTime) > 480 ? s.inTime : late(); delete m[s.id]; }
    else if (st === 'H') { s.today = 'P'; if (!s.inTime) s.inTime = hm(455 + (V.hash(s.id) % 24)); m[s.id] = 'H'; }
    else if (st === 'M') { s.today = 'A'; s.inTime = null; m[s.id] = 'M'; }
    V.save();
  }
  function toMin(t) { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); }

  /** Parent message in the family's preferred language. */
  function parentMsg(s, st, lg) {
    const sc = sch(s.schoolId); const ct = V.classTeacher(s.schoolId, s.grade, s.section); const cls = V.fmt.cls(s.grade, s.section); const d = V.fmt.date(V.today, 'short'); const fn = s.father.split(' ')[0];
    const ctn = ct ? ct.name : 'the class teacher';
    if (lg === 'hi') {
      if (st === 'M') return `नमस्ते ${fn} जी, ${s.first} (कक्षा ${cls}) आज ${d} को मेडिकल कारण से अनुपस्थित है। जल्दी स्वस्थ होने की शुभकामनाएँ। कृपया डॉक्टर का प्रमाणपत्र पैरेंट ऐप पर अपलोड करें। — ${sc.name}, ${sc.campus}`;
      if (st === 'L') return `नमस्ते ${fn} जी, ${s.first} (कक्षा ${cls}) आज ${t12(s.inTime)} पर देर से विद्यालय ${s.gender === 'F' ? 'पहुँची' : 'पहुँचा'}। — ${sc.name}, ${sc.campus}`;
      return `नमस्ते ${fn} जी, ${s.first} (कक्षा ${cls}, रोल ${s.roll}) आज ${d} को विद्यालय में अनुपस्थित ${s.gender === 'F' ? 'रही' : 'रहा'}। यदि यह आपकी जानकारी में नहीं है, तो कृपया ${ctn} से संपर्क करें या ऐप पर कारण दर्ज करें। — ${sc.name}, ${sc.campus}`;
    }
    if (st === 'M') return `Dear ${fn} ji, ${s.first} (${cls}) is marked on medical leave today, ${d}. We wish ${s.gender === 'F' ? 'her' : 'him'} a speedy recovery — please upload the doctor's note on the parent app. — ${sc.name}, ${sc.campus}`;
    if (st === 'L') return `Dear ${fn} ji, ${s.first} (${cls}) reached school late today at ${t12(s.inTime)}. — ${sc.name}, ${sc.campus}`;
    return `Dear ${fn} ji, ${s.first} (${cls}, roll ${s.roll}) is absent from school today, ${d}. If this is unexpected, please contact ${ctn} or add the reason on the parent app. — ${sc.name}, ${sc.campus}`;
  }

  /** AI note for a student row in the register. */
  function noteOf(s) {
    const st = statusOf(s); const out = [];
    const lv = leaveToday(s);
    if (lv) out.push([`Leave ${lv.status === 'Approved' ? 'approved' : 'applied'} · ${lv.reason}`, lv.status === 'Approved' ? 'info' : 'warn']);
    const k = streak(s); if (k >= 2) out.push([`Absent ${k === 2 ? '2nd' : k === 3 ? '3rd' : k + 'th'} day running`, 'bad']);
    if (st === 'L' && s.route) { const r = V.db.get('routes', s.route); if (r && r.status !== 'On time') out.push([`Bus Route ${r.no} delayed — late excused`, 'info']); }
    if (BOARD.includes(s.grade) && s.att < 75) out.push([`Below 75% — board eligibility`, 'bad']);
    else if (s.att < 80) out.push([`Chronic · YTD ${s.att}%`, 'warn']);
    const call = kvo('attCalls')[s.id]; if (call && V.iso(call) === V.iso(Date.now())) out.push([`Parent called ${V.fmt.time(call)}`, 'good']);
    return out;
  }

  /** Voice roll call: "roll 3 and 7 absent, 12 late" / "absent 4 9, half day 11" → {roll: status}. */
  function parseRoll(raw) {
    let t = ' ' + V.ai.norm(raw) + ' ';
    t = t.replace(/half[\s-]?day|aadha din|adha din|halfday/g, ' Hd ').replace(/\b(sick|bimar|beemar|medical leave|medical|unwell)\b/g, ' Md ')
      .replace(/\b(der se aaya|der se aayi|der se|came late|late)\b/g, ' Ld ').replace(/\b(nahi aaya|nahi aayi|absent|gairhazir|chhutti par|not in class)\b/g, ' Ad ').replace(/\b(present|haazir|hazir|aaya hai)\b/g, ' Pd ');
    const W = t.trim().split(/\s+/); const STW = { Hd: 'H', Md: 'M', Ld: 'L', Ad: 'A', Pd: 'P' };
    const fs = W.findIndex((w) => STW[w]), fn = W.findIndex((w) => /^\d{1,2}$/.test(w));
    const prefix = fs >= 0 && (fn < 0 || fs < fn);
    const out = {}; let pend = [], cur = null;
    W.forEach((w) => { if (/^\d{1,2}$/.test(w)) { if (prefix && cur) out[+w] = cur; else pend.push(+w); } else if (STW[w]) { if (prefix) cur = STW[w]; else { pend.forEach((n) => { out[n] = STW[w]; }); pend = []; } } });
    const rest = /\b(everyone else|everybody else|all others|rest|baaki sab|baki sab)\b/.test(t) && /\bPd\b/.test(t);
    return { map: out, rest };
  }

  /* ------------------------------------------------------- state & seed */
  function seed() {
    if (V.db.has('studentLeaves')) return;
    const r = V.seeded(31415926);
    const NOTES = {
      Medical: ['Viral fever — paediatrician advised 3 days rest', 'Dengue recovery, platelet count being monitored', 'Tonsillitis — on antibiotics', 'Wisdom-tooth extraction', 'Sprained ankle during football practice', 'Conjunctivitis (eye flu)'],
      'Family function': ["Cousin's wedding in Jaipur", "Grandmother's 80th birthday in Lucknow", 'Griha pravesh at new house', 'Family wedding in Amritsar', "Uncle's tilak ceremony in Kanpur"],
      'Sports event': ['CBSE cluster athletics meet — Panipat', 'State-level U-14 badminton, Talkatora Stadium', 'District chess championship', 'Zonal swimming trials'],
      Other: ['Passport appointment with parent', 'Visa interview — family travel', 'Pilgrimage to Vaishno Devi', 'Shifting house this week'],
    };
    const out = [];
    V.schools().forEach((sc) => {
      const ss = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active');
      const repeat = r.pick(ss.filter((s) => s.att < 86) || ss) || ss[0];
      const picks = r.sample(ss, 8);
      const mk = (s, from, days, reason, status, extra) => {
        const to = V.addDays(from, days - 1);
        out.push(Object.assign({ id: `lv-${sc.id}-${out.length + 1}`, schoolId: sc.id, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), grade: s.grade, section: s.section, from: V.iso(from), to: V.iso(to), days, reason, note: r.pick(NOTES[reason]), doc: reason === 'Medical' ? r.chance(0.65) : reason === 'Sports event' ? r.chance(0.9) : r.chance(0.12), status, via: r.pick(['Parent app', 'Parent app', 'WhatsApp', 'E-mail']), by: s.father, appliedAt: V.at(r.int(7, 21), r.int(0, 59), Math.min(-1, V.daysBetween(V.today, from) - r.int(1, 3))) }, extra || {}));
      };
      picks.forEach((s) => {
        const off = r.int(-9, 12); const from = V.addDays(V.today, off); if (from.getDay() === 0) return;
        const reason = r.weighted([['Medical', 40], ['Family function', 30], ['Sports event', 15], ['Other', 15]]);
        mk(s, from, reason === 'Family function' ? r.int(2, 4) : r.int(1, 3), reason, off < 0 ? r.weighted([['Approved', 85], ['Rejected', 15]]) : r.weighted([['Pending', 75], ['Approved', 25]]));
      });
      // a weekend-extending pattern for one student (Mon/Fri/Sat) — the AI flags it
      let d = V.addDays(V.today, -30); while (d.getDay() !== 1) d = V.addDays(d, 1);
      mk(repeat, d, 1, 'Other', 'Approved'); mk(repeat, V.addDays(d, 11), 1, 'Medical', 'Approved', { doc: false });
      let nx = V.addDays(V.today, 2); while (nx.getDay() !== 1) nx = V.addDays(nx, 1);
      mk(repeat, nx, 1, 'Family function', 'Pending');
    });
    V.db.set('studentLeaves', out);
  }

  /* --------------------------------------------------------------- styles */
  V.css('attendance', `
    .att-reg{grid-template-columns:minmax(0,2.25fr) minmax(290px,1fr);align-items:start}
    .att-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:14px 20px 0}
    .att-bar .sel{width:auto;min-width:96px;height:36px;font-size:13px;border-radius:11px}
    .att-sum{display:flex;gap:22px;flex-wrap:wrap;padding:16px 20px 4px}
    .att-sum div{min-width:64px}.att-sum b{display:block;font-size:22px;font-weight:620;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.1}
    .att-sum span{font-size:12px;color:var(--ink-3);display:flex;align-items:center;gap:6px}.att-sum i{width:8px;height:8px;border-radius:50%;display:inline-block}
    .att-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 20px}
    .att-tools .search-box{width:220px}.att-tools .inp{height:34px;font-size:13px;border-radius:10px}
    .att-roll tbody tr{animation:none}.att-roll td{padding:7px 12px}.att-roll th{padding:9px 12px}
    .att-st{display:inline-flex;gap:2px;background:var(--panel-2);border-radius:11px;padding:3px}
    .att-st button{width:29px;height:27px;border-radius:8px;font-size:12px;font-weight:640;color:var(--ink-3);transition:background .15s,color .15s}
    .att-st button:hover{background:var(--panel-3);color:var(--ink)}
    .att-st button.on{color:#fff}.att-st button.on[data-v=P]{background:var(--good)}.att-st button.on[data-v=A]{background:var(--bad)}.att-st button.on[data-v=L]{background:#d98f00}.att-st button.on[data-v=H]{background:var(--s1)}.att-st button.on[data-v=M]{background:var(--s7)}
    .att-time{width:104px!important;height:32px!important;font-size:12.5px!important;border-radius:9px!important;padding:0 8px!important}
    .att-notes{display:flex;flex-wrap:wrap;gap:4px}.att-notes .badge{height:21px;font-size:11.5px;padding:0 8px}
    .att-roll tr.is-A td:first-child,.att-roll tr.is-M td:first-child{box-shadow:inset 3px 0 0 var(--bad)}.att-roll tr.is-L td:first-child{box-shadow:inset 3px 0 0 #f2a600}
    .att-foot{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:12px 20px 16px;border-top:1px solid var(--line);font-size:12.5px;color:var(--ink-3)}
    .att-auto .li{align-items:flex-start;padding:12px 20px}.att-auto .li .t small{line-height:1.45}
    .att-heat .heat .hc{aspect-ratio:auto;height:24px}.att-heat .heat{gap:4px}
    .att-photo{position:relative;border-radius:18px;background:var(--panel-3);padding:26px 22px 18px;overflow:hidden;display:flex;flex-direction:column;gap:12px;align-items:center}
    .att-photo .board{position:absolute;top:0;left:12%;right:12%;height:12px;border-radius:0 0 8px 8px;background:var(--ink-4);opacity:.5}
    .att-prow{display:flex;gap:18px;justify-content:center;margin-bottom:8px}
    .att-face{position:relative;display:grid;place-items:center;transition:transform .3s}
    .att-face .av{box-shadow:0 0 0 3px var(--panel-3)}
    .att-face::after{content:"";position:absolute;inset:-5px;border-radius:9px;border:2px solid transparent;transition:border-color .25s}
    .att-face.det::after{border-color:var(--ink-3)}.att-face.ok::after{border-color:var(--good)}.att-face.lo::after{border-color:#f2a600}.att-face.mis::after{border-color:var(--brand)}
    .att-face em{position:absolute;top:calc(100% + 4px);left:50%;transform:translateX(-50%);font-style:normal;font-size:10px;font-weight:600;white-space:nowrap;padding:1px 5px;border-radius:5px;background:var(--panel);color:var(--ink-2);opacity:0;transition:opacity .25s}
    .att-face.ok em,.att-face.lo em,.att-face.mis em{opacity:1}.att-face.lo em{color:var(--warn)}.att-face.mis em{color:var(--brand-ink)}
    .att-scan{position:absolute;left:0;right:0;top:0;height:2px;background:var(--brand);box-shadow:0 0 14px 2px var(--brand);animation:attScan 1.5s linear infinite;opacity:.85}
    @keyframes attScan{from{top:0}to{top:100%}}
    .att-msg{background:var(--panel-2);border-radius:14px;padding:10px 12px;font-size:12.5px;line-height:1.5;color:var(--ink-2)}
    @media (max-width:1100px){.att-reg{grid-template-columns:1fr}}
  `);

  /* ======================================================== AI insights */
  function insights(pg) {
    const list = scopeStudents();
    const groups = byClass();
    const cls = classesInScope().map((c) => { const l = groups[ckey(c.sid, c.grade, c.section)] || []; return Object.assign({ l, sm: summary(l), sub: submission(c.sid, c.grade, c.section) }, c); }).filter((c) => c.l.length);
    const pending = cls.filter((c) => !c.sub);
    const worst = V.sortBy(cls.filter((c) => c.l.length > 8), (c) => c.sm.rate)[0];
    const band = list.filter((s) => BOARD.includes(s.grade) && s.att < 80);
    const lv = V.db.scope('studentLeaves', (l) => l.status === 'Pending');
    const docMed = lv.filter((l) => l.reason === 'Medical' && l.doc);
    const items = [];
    if (worst) {
      const k3 = worst.l.filter((s) => streak(s) >= 3);
      items.push({ tone: 'warn', text: `**${V.fmt.cls(worst.grade, worst.section)}${V.isGroup() ? ' (' + sname(worst.sid) + ')' : ''}** is at **${Math.round(worst.sm.rate * 100)}%** today — ${worst.sm.absent} absent${k3.length ? `, ${k3.length} for the 3rd day running (${k3.slice(0, 2).map((s) => s.first).join(', ')})` : ''}.`, action: { label: 'Alert class teacher & parents', icon: 'send', run: () => { const ab = worst.l.filter((s) => ['A', 'M'].includes(statusOf(s))); V.log(`Absence alerts for ${V.fmt.cls(worst.grade, worst.section)} sent to class teacher and ${ab.length} parents`, { module: 'attendance', schoolId: worst.sid }); V.notify({ title: `${V.fmt.cls(worst.grade, worst.section)} attendance at ${Math.round(worst.sm.rate * 100)}%`, text: `${ab.length} parents alerted; class teacher asked to call the 3-day absentees.`, tone: 'warn', icon: 'clipboard-check', schoolId: worst.sid, href: `attendance?class=${worst.grade}-${worst.section}&school=${worst.sid}` }); return `Alerts sent — ${ab.length} parents and the class teacher of ${V.fmt.cls(worst.grade, worst.section)}`; } }, secondary: { label: 'Open register', go: `attendance/register?class=${worst.grade}-${worst.section}&school=${worst.sid}` } });
    }
    if (pending.length) items.push({ tone: 'info', text: `**${pending.length} register${pending.length > 1 ? 's are' : ' is'} still not submitted** (${pending.slice(0, 3).map((c) => V.fmt.cls(c.grade, c.section) + (V.isGroup() ? ' ' + sname(c.sid) : '')).join(', ')}${pending.length > 3 ? '…' : ''}). Parents of those absentees haven’t been alerted yet.`, action: { label: 'Nudge class teachers', icon: 'bell', run: () => { const n = kvo('attNudged'); pending.forEach((c) => { n[ckey(c.sid, c.grade, c.section)] = Date.now(); }); V.save(); V.log(`Nudged ${pending.length} class teachers to submit registers`, { module: 'attendance' }); return `${pending.length} class teachers nudged on the staff app`; } }, secondary: { label: 'View classes', go: 'attendance/classes' } });
    if (band.length) items.push({ tone: 'bad', text: `**${band.length} board-class students** (X & XII) are below 80% — ${band.filter((s) => s.att < 75).length} already under CBSE’s 75% eligibility line. Parents should hear it from us before the LOC is frozen.`, action: { label: 'Send eligibility notices', icon: 'send', run: () => { const k = kvo('attEligNotice'); band.forEach((s) => { k[s.id] = V.iso(V.today); }); V.save(); V.log(`CBSE 75% eligibility notices sent to ${band.length} parents (Classes 10 & 12)`, { module: 'attendance' }); V.notify({ title: `Eligibility notices sent to ${band.length} board-class parents`, text: 'Attendance below 80% — counselling meeting slots offered.', tone: 'info', icon: 'send', href: 'attendance/trends' }); return `Notices sent to ${band.length} parents with counselling slots`; } }, secondary: { label: 'See list', go: 'attendance/trends' } });
    if (lv.length) items.push({ tone: 'good', text: `**${lv.length} leave applications** pending — ${docMed.length} are medical with a doctor’s certificate attached and match the absence records. I can approve those and leave the rest for you.`, action: { label: `Approve ${docMed.length} documented`, icon: 'check', run: () => { docMed.forEach((l) => decide(l, 'Approved', true)); V.log(`Auto-approved ${docMed.length} documented medical leave applications`, { module: 'attendance' }); return docMed.length ? `${docMed.length} medical leaves approved — parents notified` : 'Nothing to auto-approve — all pending leaves need your judgement'; } }, secondary: { label: 'Review leave', go: 'attendance/leave' } });
    V.ai.strip(pg.ai, items.slice(0, 4));
  }

  /* ================================================================ RENDER */
  const reg = { sid: null, grade: null, sec: null, q: '', f: 'all' };
  function render(root, ctx) {
    const tab = ctx.sub || 'register';
    const list = scopeStudents();
    const pendLv = V.db.scope('studentLeaves', (l) => l.status === 'Pending').length;
    const chronic = list.filter((s) => s.att < 80).length;
    const pg = V.ui.page(root, {
      title: 'Class <b>attendance</b>', sub: [V.fmt.date(V.today, 'day'), `${WD} working days this session`],
      tabs: [{ id: 'register', label: 'Register' }, { id: 'classes', label: 'Classes', count: classesInScope().length }, { id: 'trends', label: 'Trends', count: chronic || null }, { id: 'leave', label: 'Leave applications', count: pendLv || null }, { id: 'staff', label: 'Staff biometric' }],
      tab,
      actions: [{ label: 'Leave application', icon: 'calendar', kind: 'ghost', onClick: () => leaveForm() }, { label: 'Voice roll call', icon: 'mic', kind: 'soft', onClick: () => voiceRoll(tab === 'register' ? null : () => V.go('attendance/register')) }, { label: 'Take attendance', icon: 'clipboard-check', onClick: () => V.go('attendance/register') }],
    });
    insights(pg);
    if (tab === 'register') renderRegister(pg, ctx);
    else if (tab === 'classes') renderClasses(pg);
    else if (tab === 'trends') renderTrends(pg);
    else if (tab === 'leave') renderLeave(pg);
    else if (tab === 'staff') renderStaff(pg);
    else renderRegister(pg, ctx);
  }

  /* ------------------------------------------------------------- register */
  /* deep links (?school=&class=) apply once per real navigation, so pickers changed afterwards survive V.refresh() */
  let navSeq = 0, lastQ = null; window.addEventListener('hashchange', () => { navSeq++; }, true);
  function resolveSel(ctx) {
    if (!V.isGroup()) reg.sid = V.state.ui.school;
    if (Object.keys(ctx.query || {}).length) { const fresh = navSeq + location.hash !== lastQ; lastQ = navSeq + location.hash; if (!fresh) ctx = Object.assign({}, ctx, { query: {} }); }
    if (ctx.query.school && V.schoolOf(ctx.query.school) && (V.isGroup() || ctx.query.school === V.state.ui.school)) reg.sid = ctx.query.school;
    if (!reg.sid || !V.schoolOf(reg.sid)) reg.sid = V.activeSchoolId();
    const sc = sch(reg.sid);
    if (ctx.query.class) { const p = String(ctx.query.class).split('-'); const sec = p.pop(); const g = p.join('-'); if (sc.grades.includes(g)) { reg.grade = g; reg.sec = sec; } }
    if (!reg.grade || !sc.grades.includes(reg.grade)) { reg.grade = sc.grades.includes('8') ? '8' : sc.grades[sc.grades.length - 1]; reg.sec = V.sortBy('ABCDE'.slice(0, sc.sections).split(''), (x) => -V.studentsOf(reg.sid, reg.grade, x).filter((s) => s.today !== 'P').length)[0] || 'A'; }
    if ('ABCDE'.indexOf(reg.sec) < 0 || 'ABCDE'.indexOf(reg.sec) >= sc.sections) reg.sec = 'A';
  }

  function renderRegister(pg, ctx) {
    resolveSel(ctx);
    const list = scopeStudents(); const all = summary(list);
    const cls = classesInScope(); const done = cls.filter((c) => submission(c.sid, c.grade, c.section)).length;
    const at = V.kv('attTrend', {}); const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const spark = (at[ids[0]] || []).map((_, i) => V.avg(ids, (id) => (at[id][i] || {}).v || 0)).slice(-14);
    const board = list.filter((s) => BOARD.includes(s.grade));
    const lateBus = list.filter((s) => statusOf(s) === 'L' && s.route && (V.db.get('routes', s.route) || {}).status !== 'On time').length;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Present today', value: all.rate, fmt: 'pct', sub: `${V.fmt.num(all.present)} of ${V.fmt.num(all.n)}`, spark, icon: 'clipboard-check' },
      { label: 'Absent', value: all.absent, sub: `${all.c.M} medical · ${list.filter((s) => streak(s) >= 3).length} on 3+ days`, icon: 'x-circle' },
      { label: 'Late arrivals', value: all.c.L, sub: lateBus ? `${lateBus} excused (bus delays)` : 'none bus-related', icon: 'clock' },
      { label: 'Registers submitted', value: `${done}/${cls.length}`, sub: `${cls.length - done} pending`, icon: 'check-circle', href: 'attendance/classes' },
      { label: 'Below 75% (X & XII)', value: board.filter((s) => s.att < 75).length, sub: `${board.filter((s) => s.att >= 75 && s.att < 80).length} more in the 75–80% band`, tone: 'bad', icon: 'alert', href: 'attendance/trends' },
    ])}
      <div class="grid att-reg mt">
        <section class="panel" id="att-reg"></section>
        <div class="stack">
          ${V.ui.panel({ title: 'Today in this class', sub: 'Live as you mark', body: '<div id="att-donut"></div>' })}
          ${V.ui.panel({ title: 'Last 30 school days', sub: 'Class attendance %', body: '<div class="chart" id="att-line"></div>' })}
          ${V.ui.panel({ title: 'Automations', sub: 'Runs on its own · last run & effect', flush: true, body: '<div class="att-auto" id="att-auto"></div>' })}
        </div>
      </div>`;
    drawRegister(pg);
    drawAutos(pg.body.querySelector('#att-auto'));
  }

  function drawRegister(pg) {
    const el = pg.body.querySelector('#att-reg'); const sc = sch(reg.sid);
    const list = V.studentsOf(reg.sid, reg.grade, reg.sec); const ct = V.classTeacher(reg.sid, reg.grade, reg.sec);
    const sub = submission(reg.sid, reg.grade, reg.sec); const label = V.fmt.cls(reg.grade, reg.sec);
    el.innerHTML = `<div class="panel-h"><div><h3>Register · ${V.esc(label)}</h3><p>${V.esc(sc.name)}, ${V.esc(sc.campus)} · class teacher ${V.esc(ct ? ct.name : '—')} · ${V.fmt.date(V.today, 'day')}</p></div><div class="row gap-s">${sub ? V.ui.badge(`Submitted ${V.fmt.time(sub.at)}${sub.seeded ? '' : ' · ' + (sub.sent || 0) + ' alerts'}`, 'good') : V.ui.badge('Not submitted', 'warn')}</div></div>
      <div class="att-bar">
        ${V.isGroup() ? `<select class="sel" data-pick="sid">${V.schools().map((s) => `<option value="${s.id}" ${s.id === reg.sid ? 'selected' : ''}>${V.esc(s.short)}</option>`).join('')}</select>` : ''}
        <select class="sel" data-pick="grade">${sc.grades.map((g) => `<option value="${g}" ${g === reg.grade ? 'selected' : ''}>${V.esc(V.fmt.grade(g))}</option>`).join('')}</select>
        <select class="sel" data-pick="sec">${'ABCDE'.slice(0, sc.sections).split('').map((x) => `<option value="${x}" ${x === reg.sec ? 'selected' : ''}>Section ${x}</option>`).join('')}</select>
        <span class="right"></span>
        ${V.ui.btn('All present', { kind: 'soft', size: 'sm', icon: 'check', act: 'all-p', tip: 'Mark everyone not on leave present' })}
        ${V.ui.btn('Voice roll call', { kind: 'soft', size: 'sm', icon: 'mic', act: 'voice' })}
        ${V.ui.btn('Scan photo', { kind: 'ai', size: 'sm', icon: 'scan', act: 'scan', tip: 'AI headcount from a class photo' })}
      </div>
      <div class="att-sum" id="att-sum"></div>
      <div class="att-tools"><div class="search-box">${V.icon('search', 15)}<input class="inp" type="search" placeholder="Search name or roll…" data-q value="${V.esc(reg.q)}"></div>${V.ui.seg([{ id: 'all', label: 'All' }, { id: 'abs', label: 'Absent' }, { id: 'late', label: 'Late / half-day' }, { id: 'flag', label: 'AI flagged' }], reg.f, 'rf')}</div>
      <div class="twrap"><table class="tbl att-roll"><thead><tr><th class="w0">Roll</th><th>Student</th><th class="r">YTD</th><th>Status</th><th>In-time</th><th>AI note</th><th class="w0"></th></tr></thead><tbody></tbody></table></div>
      <div class="att-foot"><span>P present · A absent · L late · H half-day · M medical. Half-day counts as present; medical is an excused absence.</span>${V.ui.btn(sub && !sub.seeded ? 'Resubmit register' : 'Submit register', { kind: 'brand', size: 'sm', icon: 'send', act: 'submit' })}</div>`;
    const drawRows = () => {
      const q = reg.q.trim().toLowerCase();
      const rows = list.filter((s) => { const st = statusOf(s); if (q && !(s.name.toLowerCase().includes(q) || String(s.roll) === q)) return false; if (reg.f === 'abs') return st === 'A' || st === 'M'; if (reg.f === 'late') return st === 'L' || st === 'H'; if (reg.f === 'flag') return noteOf(s).length > 0; return true; });
      el.querySelector('tbody').innerHTML = rows.length ? rows.map((s) => { const st = statusOf(s); const notes = noteOf(s); return `<tr class="is-${st}" data-id="${s.id}"><td class="num" style="color:var(--ink-3)">${s.roll}</td><td>${V.ui.who(s.name, `${s.admNo} · ${s.house}`, { size: 30 })}</td><td class="r num ${s.att < 80 ? '' : 'muted'}" style="${s.att < 80 ? 'color:var(--bad);font-weight:600' : ''}">${s.att}%</td>
        <td><div class="att-st">${KEYS.map((k) => `<button type="button" class="${k === st ? 'on' : ''}" data-act="st" data-id="${s.id}" data-v="${k}" data-tip="${ST[k].l}">${k}</button>`).join('')}</div></td>
        <td><input class="inp att-time" type="time" data-time="${s.id}" value="${V.esc(nt(s.inTime))}" ${st === 'A' || st === 'M' ? 'disabled' : ''}></td>
        <td><div class="att-notes">${notes.map(([t, tone]) => V.ui.badge(t, tone, { dot: false })).join('') || '<span class="muted" style="font-size:12px">—</span>'}</div></td>
        <td class="w0">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'phone', act: 'call', id: s.id, tip: `Call ${s.father}` })}</td></tr>`; }).join('') : `<tr><td colspan="7">${V.ui.empty('No students match', 'search')}</td></tr>`;
    };
    const drawSide = () => {
      const sm = summary(list);
      el.querySelector('#att-sum').innerHTML = [['Strength', sm.n, 'var(--ink-4)'], ['Present', sm.c.P, ST.P.c], ['Absent', sm.c.A, ST.A.c], ['Late', sm.c.L, ST.L.c], ['Half-day', sm.c.H, ST.H.c], ['Medical', sm.c.M, ST.M.c], ['Rate', Math.round(sm.rate * 100) + '%', 'transparent']].map(([l, v, c]) => `<div><b>${v}</b><span><i style="background:${c}"></i>${l}</span></div>`).join('');
      const dn = pg.body.querySelector('#att-donut');
      if (dn) V.chart.donut(dn, { items: KEYS.map((k) => ({ label: ST[k].l, value: sm.c[k], color: ST[k].c })), center: { value: Math.round(sm.rate * 100) + '%', label: 'in class' }, size: 132, thickness: 16 });
    };
    drawRows(); drawSide();
    // 30-day class line: school trend shifted by the class's YTD offset, today = live.
    const tr = (V.kv('attTrend', {})[reg.sid] || []); const schoolYtd = V.avg(V.studentsOf(reg.sid), (s) => s.att); const clsYtd = V.avg(list, (s) => s.att); const rr = V.seeded(V.hash(ckey(reg.sid, reg.grade, reg.sec)));
    const vals = tr.map((p, i) => (i === tr.length - 1 ? +(summary(list).rate * 100).toFixed(1) : +V.clamp(p.v + (clsYtd - schoolYtd) + rr.gauss(0, 2.4), 70, 100).toFixed(1)));
    const ln = pg.body.querySelector('#att-line'); if (ln && tr.length) V.chart.line(ln, { labels: tr.map((p) => V.fmt.date(p.d, 'short')), series: [{ name: V.fmt.cls(reg.grade, reg.sec), values: vals }], fmt: (v) => Math.round(v) + '%', min: 70, max: 100, height: 170 });

    const pick = (e) => { const p = e.target.dataset.pick; if (!p) return; reg[p] = e.target.value; if (p === 'sid') { const s2 = sch(reg.sid); if (!s2.grades.includes(reg.grade)) reg.grade = s2.grades[0]; if ('ABCDE'.indexOf(reg.sec) >= s2.sections) reg.sec = 'A'; } drawRegister(pg); };
    el.onchange = (e) => {
      if (e.target.dataset.pick) return pick(e);
      const tid = e.target.dataset.time; if (tid) { const s = V.db.get('students', tid); s.inTime = e.target.value || null; if (s.inTime && toMin(s.inTime) > 480 && s.today === 'P' && !kvo('attMarks')[s.id]) s.today = 'L'; V.save(); drawRows(); drawSide(); }
    };
    el.oninput = (e) => { if (e.target.hasAttribute('data-q')) { reg.q = e.target.value; drawRows(); } };
    V.bind(el, {
      st: (b) => { const s = V.db.get('students', b.dataset.id); setStatus(s, b.dataset.v); drawRows(); drawSide(); },
      rf: (b) => { reg.f = b.dataset.v; V.$$('[data-act="rf"]', el).forEach((x) => x.classList.toggle('on', x === b)); drawRows(); },
      'all-p': () => { list.forEach((s) => { if (!leaveToday(s) || leaveToday(s).status !== 'Approved') setStatus(s, 'P'); }); V.log(`Marked all present in ${label} (leave-approved students kept)`, { module: 'attendance', schoolId: reg.sid }); V.toast(`All of **${label}** marked present — approved leaves kept as they are`, { tone: 'good' }); drawRows(); drawSide(); },
      voice: () => voiceRoll(() => { drawRows(); drawSide(); }),
      scan: () => scanPhoto(list, label, () => { drawRows(); drawSide(); }),
      submit: () => submitRegister(list, label, () => drawRegister(pg)),
      call: (b) => { const s = V.db.get('students', b.dataset.id); kvo('attCalls')[s.id] = Date.now(); V.save(); V.log(`Called parent of ${s.name} (${label}) about attendance`, { module: 'attendance', schoolId: s.schoolId }); V.toast(`Calling **${s.father}** via masked number ${V.fmt.mask(s.phone)}…`, { tone: 'info' }); drawRows(); },
    });
  }

  function submitRegister(list, label, after) {
    const ab = list.filter((s) => ['A', 'M'].includes(statusOf(s))); const late = list.filter((s) => statusOf(s) === 'L');
    const sm = summary(list); let incLate = false;
    const rowsHtml = (arr) => arr.map((s) => { const st = statusOf(s); const lg = lang(s); return `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row between"><div class="row gap-s">${V.ui.avatar(s.name, { size: 28 })}<div><b style="font-size:13px;font-weight:580">${V.esc(s.name)}</b><div class="muted" style="font-size:12px">Roll ${s.roll} · ${V.esc(s.father)} · ${V.fmt.mask(s.phone)}</div></div></div><div class="row gap-s">${V.ui.badge(ST[st].l, ST[st].t, { dot: false })}${V.ui.badge(lg === 'hi' ? 'हिन्दी' : 'English', 'neutral', { dot: false })}</div></div><div class="att-msg mt-s">${V.esc(parentMsg(s, st, lg))}</div></div>`; }).join('');
    V.ui.modal({
      title: `Submit register — ${V.esc(label)}`, size: 'lg',
      sub: `${sm.c.P} present · ${sm.c.A} absent · ${sm.c.L} late · ${sm.c.H} half-day · ${sm.c.M} medical. Alerts go out in each family’s preferred language.`,
      body: `<div class="row between"><div class="row gap-s">${V.ui.badge('WhatsApp', 'good')}${V.ui.badge('SMS fallback', 'neutral')}${V.ui.badge('Parent app', 'info')}</div><label class="row gap-s" style="cursor:pointer;font-size:12.5px" data-act="inc-late"><span class="toggle" id="att-inc"></span>Also notify late arrivals (${late.length})</label></div>
        <div id="att-prev" class="mt">${ab.length ? rowsHtml(ab) : V.ui.empty('Full attendance — no absence alerts needed', 'check-circle')}</div>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: `Submit & send alerts`, kind: 'brand', icon: 'send', onClick: () => {
        const sent = ab.length + (incLate ? late.length : 0); const hi = ab.concat(incLate ? late : []).filter((s) => lang(s) === 'hi').length;
        const k = ckey(reg.sid, reg.grade, reg.sec); kvo('attSubmit')[k] = { d: V.iso(V.today), at: Date.now(), by: V.role().name, sent, hi }; V.save();
        V.log(`Submitted register ${label}: ${sm.present}/${sm.n} present · ${sent} parent alert(s) sent (${hi} in Hindi)`, { module: 'attendance', schoolId: reg.sid });
        if (ab.length >= 4 || ab.some((s) => streak(s) >= 3)) V.notify({ title: `${label}: ${ab.length} absent today`, text: `${ab.filter((s) => streak(s) >= 3).length} on the 3rd day or more · parents alerted automatically.`, tone: 'warn', icon: 'clipboard-check', schoolId: reg.sid, href: `attendance?class=${reg.grade}-${reg.sec}&school=${reg.sid}` });
        V.toast(`Register **${label}** submitted · ${sent} parent${sent === 1 ? '' : 's'} alerted (${hi} Hindi, ${sent - hi} English)`, { tone: 'good' });
        after();
      } }],
      onOpen: (api) => V.bind(api.el, { 'inc-late': () => { incLate = !incLate; api.el.querySelector('#att-inc').classList.toggle('on', incLate); api.el.querySelector('#att-prev').innerHTML = rowsHtml(ab.concat(incLate ? late : [])) || V.ui.empty('Nothing to send', 'check-circle'); } }),
    });
  }

  async function voiceRoll(after) {
    const label = V.fmt.cls(reg.grade || '8', reg.sec || 'B');
    const text = await V.voice.capture({ title: `Roll call — ${label}`, hint: `Say roll numbers and status for ${label}`, sample: 'roll 3 and 7 absent, 12 late, 15 half day, baaki sab present' });
    if (!text) return;
    if (!reg.sid) resolveSel({ query: {} });
    const list = V.studentsOf(reg.sid, reg.grade, reg.sec); const { map, rest } = parseRoll(text);
    const hits = list.filter((s) => map[s.roll]);
    if (!hits.length && !rest) { V.toast('I heard you, but found no roll numbers — try “roll 3 and 7 absent, 12 late”', { tone: 'warn' }); return; }
    hits.forEach((s) => setStatus(s, map[s.roll]));
    if (rest) list.filter((s) => !map[s.roll]).forEach((s) => { if (statusOf(s) !== 'P') setStatus(s, 'P'); });
    const grp = V.groupBy(hits, (s) => map[s.roll]);
    const txt = Object.entries(grp).map(([k, l]) => `${l.map((s) => s.roll).join(', ')} ${ST[k].l.toLowerCase()}`).join(' · ');
    V.log(`Voice roll call in ${label}: ${txt}${rest ? ' · rest present' : ''}`, { module: 'attendance', schoolId: reg.sid });
    V.toast(`Heard “${text}” → **${txt}**${rest ? ', everyone else present' : ''}`, { tone: 'ai' });
    if (after) after(); else V.refresh();
  }

  function scanPhoto(list, label, after) {
    const inRoom = list.filter((s) => !['A', 'M'].includes(statusOf(s)));
    const mis = V.sortBy(list.filter((s) => statusOf(s) === 'A' && s.att > 85 && !leaveToday(s)), (s) => V.hash(s.id + 'mis'))[0];
    const faces = V.sortBy(inRoom.concat(mis ? [mis] : []), (s) => V.hash(s.id + 'seat'));
    const low = V.sortBy(inRoom, (s) => V.hash(s.id + 'low' + V.iso(V.today))).slice(0, faces.length > 12 ? 2 : 1);
    const conf = (s) => (low.includes(s) ? 0.58 + (V.hash(s.id) % 14) / 100 : 0.93 + (V.hash(s.id) % 6) / 100);
    const rows = []; let i = 0; const per = [6, 7, 7, 8, 8];
    for (let r = 0; i < faces.length; r++) { const n = per[Math.min(r, per.length - 1)]; rows.push(faces.slice(i, i + n)); i += n; }
    const decided = {};
    V.ui.modal({
      title: `Photo headcount — ${V.esc(label)}`, size: 'lg',
      sub: 'Face match against consent-verified enrolment photos · processed on the device, nothing stored (DPDP)',
      body: `<div class="att-photo" id="ph"><span class="board"></span>${rows.map((row, ri) => `<div class="att-prow">${row.map((s) => `<span class="att-face" data-f="${s.id}">${V.ui.avatar(s.name, { size: 30 + ri * 4 })}<em></em></span>`).join('')}</div>`).join('')}<span class="att-scan" id="scanline"></span></div>
        <div class="row between mt"><div class="row gap-s"><span class="orb sm"></span><b style="font-size:13px" id="ph-st">Detecting faces…</b></div><span class="muted num" id="ph-n" style="font-size:12.5px"></span></div>
        <div id="ph-res" class="mt"></div>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Apply to register', kind: 'brand', icon: 'check', onClick: () => {
        let corr = 0, conf2 = 0;
        if (mis) { setStatus(mis, 'P'); corr++; }
        low.forEach((s) => { if (decided[s.id] === 'P') conf2++; if (decided[s.id] === 'A') setStatus(s, 'A'); });
        V.log(`Photo headcount ${label}: ${faces.length} faces, ${faces.length - low.length} auto-matched, ${corr} correction, ${conf2} confirmed by teacher`, { module: 'attendance', schoolId: reg.sid });
        V.toast(`Headcount applied to **${label}** — ${faces.length} in class${corr ? `, ${mis.first} corrected to present` : ''}`, { tone: 'good' });
        after();
      } }],
      onOpen: async (api) => {
        const btn = api.el.querySelector('[data-act="ma-1"]'); btn.disabled = true;
        const $ = (s) => api.el.querySelector(s); const fs = V.$$('.att-face', api.el);
        for (const f of V.sortBy(fs, (x) => V.hash(x.dataset.f))) { f.classList.add('det'); $('#ph-n').textContent = `${V.$$('.att-face.det', api.el).length} faces`; await V.sleep(28); }
        $('#ph-st').textContent = 'Matching with enrolment photos…'; await V.sleep(650);
        fs.forEach((f) => { const s = V.db.get('students', f.dataset.f); const c = conf(s); f.classList.add(s === mis ? 'mis' : low.includes(s) ? 'lo' : 'ok'); f.querySelector('em').textContent = `${Math.round(c * 100)}%`; f.dataset.tip = `${s.name} · ${Math.round(c * 100)}% match`; });
        const sl = $('#scanline'); if (sl) sl.remove();
        const notIn = list.filter((s) => ['A', 'M'].includes(statusOf(s)) && s !== mis);
        $('#ph-st').textContent = `Recognised ${faces.length - low.length} of ${faces.length} faces`;
        $('#ph-n').textContent = `${notIn.length} not in photo → kept absent`;
        $('#ph-res').innerHTML = `<div class="list" style="margin:0 -20px">${mis ? `<div class="li"><span class="ico ai">${V.icon('sparkles', 16)}</span><div class="t"><b>${V.esc(mis.name)} is in class</b><small>Marked absent, matched at ${Math.round(conf(mis) * 100)}% — will be corrected to present</small></div>${V.ui.badge('Correction', 'brand', { dot: false })}</div>` : ''}${low.map((s) => `<div class="li" data-row="${s.id}"><span class="ico warn">${V.icon('alert', 16)}</span><div class="t"><b>${V.esc(s.name)} — low confidence (${Math.round(conf(s) * 100)}%)</b><small>Partly hidden or turned away. Please confirm.</small></div><div class="row gap-s">${V.ui.btn('Not in class', { kind: 'danger', size: 'xs', act: 'lo-a', id: s.id })}${V.ui.btn('Confirm present', { kind: 'good', size: 'xs', icon: 'check', act: 'lo-p', id: s.id })}</div></div>`).join('')}</div>`;
        btn.disabled = false;
        V.bind(api.el, { 'lo-p': (b) => { decided[b.dataset.id] = 'P'; b.closest('.li').querySelector('.row').innerHTML = V.ui.badge('Confirmed present', 'good'); }, 'lo-a': (b) => { decided[b.dataset.id] = 'A'; b.closest('.li').querySelector('.row').innerHTML = V.ui.badge('Will mark absent', 'bad'); } });
      },
    });
  }

  /* ---------------------------------------------------------- automations */
  const AUTO = [
    { id: 'abs-alert', name: 'Absence alerts to parents', when: 'Daily · 08:45, after each register', def: [8, 45, 0], run: () => { const ab = scopeStudents().filter((s) => ['A', 'M'].includes(statusOf(s))); const hi = ab.filter((s) => lang(s) === 'hi').length; return `${V.fmt.num(ab.length)} parents alerted on WhatsApp + SMS (${hi} in Hindi)`; } },
    { id: 'pending', name: 'Pending-register nudge', when: 'Daily · 08:30', def: [8, 30, 0], run: () => { const p = classesInScope().filter((c) => !submission(c.sid, c.grade, c.section)); const n = kvo('attNudged'); p.forEach((c) => { n[ckey(c.sid, c.grade, c.section)] = Date.now(); }); return p.length ? `${p.length} class teachers nudged on the staff app` : 'All registers in — nobody to nudge'; } },
    { id: 'chronic', name: 'Chronic-absence watch (below 80%)', when: 'Daily · 16:00', def: [16, 0, -1], run: () => { const c = scopeStudents().filter((s) => s.att < 80); const cs = counsel(); let n = 0; c.forEach((s) => { if (!cs[s.id]) { const cn = V.db.find('staff', (x) => x.schoolId === s.schoolId && x.role === 'Counsellor'); if (cn) { cs[s.id] = { id: cn.id, at: Date.now() }; n++; } } }); return `${c.length} students on watch · ${n} newly routed to counsellors`; } },
    { id: 'board75', name: 'CBSE 75% eligibility projection', when: 'Mondays · 07:00 · Classes 10 & 12', def: [7, 0, -5], run: () => { const b = scopeStudents().filter((s) => BOARD.includes(s.grade)); const risk = b.filter((s) => s.att < 80); V.notify({ title: `Board eligibility: ${risk.length} students below 80%`, text: `${b.filter((s) => s.att < 75).length} under 75% · projection sent to principal`, tone: 'warn', icon: 'alert', href: 'attendance/trends' }); return `${risk.length} of ${b.length} board-class students at risk · report sent to principal`; } },
  ];
  function drawAutos(el) {
    if (!el) return;
    const st = kvo('attAuto');
    el.innerHTML = `<div class="list">${AUTO.map((a) => { const r = st[a.id]; const at = r ? r.at : V.at(a.def[0], a.def[1], a.def[2]); return `<div class="li"><span class="ico ai">${V.icon('workflow', 16)}</span><div class="t"><b>${V.esc(a.name)}</b><small>${V.esc(a.when)}</small><small>Last run ${V.fmt.dt(at)} · ${V.esc(r ? r.effect : previewEff(a))}</small><div style="margin-top:8px">${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'auto', id: a.id })}</div></div></div>`; }).join('')}</div>`;
    V.bind(el, { auto: async (b) => { const a = AUTO.find((x) => x.id === b.dataset.id); b.classList.add('busy'); await V.ai.think(500, 900); const eff = a.run(); kvo('attAuto')[a.id] = { at: Date.now(), effect: eff }; V.save(); V.log(`Automation “${a.name}” run manually — ${eff}`, { module: 'attendance' }); V.toast(`**${a.name}** — ${eff}`, { tone: 'ai' }); drawAutos(el); } });
  }
  function previewEff(a) {
    if (a.id === 'abs-alert') { const n = scopeStudents().filter((s) => ['A', 'M'].includes(statusOf(s))).length; return `${V.fmt.num(Math.round(n * 0.86))} parents alerted`; }
    if (a.id === 'pending') return 'class teachers nudged before 8:30';
    if (a.id === 'chronic') return `${scopeStudents().filter((s) => s.att < 80).length} on watch`;
    return 'report sent to principal';
  }

  /* -------------------------------------------------------------- classes */
  function renderClasses(pg) {
    const groups = byClass();
    const rows = classesInScope().map((c) => { const l = groups[ckey(c.sid, c.grade, c.section)] || []; const sm = summary(l); const sb = submission(c.sid, c.grade, c.section); const ct = V.classTeacher(c.sid, c.grade, c.section); return { id: ckey(c.sid, c.grade, c.section), sid: c.sid, grade: c.grade, section: c.section, label: c.label, n: l.length, rate: sm.rate, absent: sm.absent, ytd: +V.avg(l, (s) => s.att).toFixed(1), u75: l.filter((s) => s.att < 75).length, u80: l.filter((s) => s.att < 80).length, sub: sb, ct: ct ? ct.name : '—', band: V.gradeBand(c.grade) }; }).filter((r) => r.n);
    const nudged = kvo('attNudged');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Classes', value: rows.length, sub: `${V.fmt.num(V.sum(rows, (r) => r.n))} students` },
      { label: 'Average today', value: V.avg(rows, (r) => r.rate), fmt: 'pct', sub: 'class-weighted' },
      { label: 'Registers pending', value: rows.filter((r) => !r.sub).length, sub: 'after 8:30 am cut-off', tone: 'bad' },
      { label: 'Classes under 85% today', value: rows.filter((r) => r.rate < 0.85).length, sub: 'need a follow-up' },
      { label: 'Students under 80% YTD', value: V.sum(rows, (r) => r.u80), sub: `${V.sum(rows, (r) => r.u75)} under 75%` },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: V.isGroup() ? 'Today by campus and class' : 'Today by class', sub: V.isGroup() ? 'Attendance % — each cell is a grade at a campus' : 'Attendance % per section · red under 88%', body: `<div id="cl-c1" class="${V.isGroup() ? 'att-heat' : 'chart'}"></div>` })}
      ${V.ui.panel({ title: V.isGroup() ? 'Campus comparison' : 'By wing', sub: 'Today vs session-to-date', body: '<div class="chart" id="cl-c2"></div>' })}</div>
      <section class="panel mt" id="cl-t"></section>`;
    if (V.isGroup()) {
      const grades = V.GRADES; const sid = V.schools();
      V.chart.heat(pg.body.querySelector('#cl-c1'), { rows: sid.map((s) => s.short), cols: grades.map((g) => (g.length > 3 ? g.slice(0, 3) : g)), value: (ri, ci) => { const rs = rows.filter((r) => r.sid === sid[ri].id && r.grade === grades[ci]); return rs.length ? +(V.avg(rs, (r) => r.rate) * 100).toFixed(1) : null; }, min: 80, max: 100, fmt: (v) => v.toFixed(1) + '%' });
      V.chart.bar(pg.body.querySelector('#cl-c2'), { labels: sid.map((s) => s.short), series: [{ name: 'Today', values: sid.map((s) => +(summary(scopeStudents().filter((x) => x.schoolId === s.id)).rate * 100).toFixed(1)) }, { name: 'Session to date', values: sid.map((s) => +V.avg(scopeStudents().filter((x) => x.schoolId === s.id), (x) => x.att).toFixed(1)), color: 'var(--q2)' }], fmt: (v) => Math.round(v) + '%', min: 0, max: 100, height: 230 });
    } else {
      V.chart.bar(pg.body.querySelector('#cl-c1'), { labels: rows.map((r) => r.label), series: [{ name: 'Today', values: rows.map((r) => +(r.rate * 100).toFixed(1)), colors: rows.map((r) => (r.rate < 0.88 ? 'var(--s8)' : 'var(--s1)')) }], fmt: (v) => Math.round(v) + '%', max: 100, height: 230 });
      const bands = ['Pre-primary', 'Primary', 'Middle', 'Secondary', 'Senior Secondary'].filter((b) => rows.some((r) => r.band === b));
      V.chart.bar(pg.body.querySelector('#cl-c2'), { labels: bands.map((b) => b.replace('Senior Secondary', 'Senior').replace('Pre-primary', 'Pre-pri')), series: [{ name: 'Today', values: bands.map((b) => +(V.avg(rows.filter((r) => r.band === b), (r) => r.rate) * 100).toFixed(1)) }, { name: 'Session to date', values: bands.map((b) => +V.avg(rows.filter((r) => r.band === b), (r) => r.ytd).toFixed(1)), color: 'var(--q2)' }], fmt: (v) => Math.round(v) + '%', max: 100, height: 230 });
    }
    const open = (r) => V.go(`attendance/register?class=${r.grade}-${r.section}&school=${r.sid}`);
    V.ui.table(pg.body.querySelector('#cl-t'), {
      rows, pageSize: 15, search: 'Search class or class teacher…', searchKeys: ['label', 'ct'],
      filters: [...(V.isGroup() ? [{ key: 'sid', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'band', label: 'All wings', options: ['Pre-primary', 'Primary', 'Middle', 'Secondary', 'Senior Secondary'] }, { key: 'reg', label: 'Register', options: ['Submitted', 'Pending'], test: (r, v) => (v === 'Submitted' ? !!r.sub : !r.sub) }],
      columns: [
        { key: 'label', label: 'Class', sort: (r) => V.gradeIndex(r.grade) * 10 + 'ABCDE'.indexOf(r.section), render: (r) => `<b style="font-weight:600">${V.esc(r.label)}</b>${V.isGroup() ? `<div class="muted" style="font-size:12px">${V.esc(sname(r.sid))}</div>` : ''}` },
        { key: 'ct', label: 'Class teacher', render: (r) => `<span class="ink2">${V.esc(r.ct)}</span>` },
        { key: 'n', label: 'Strength', align: 'r', sort: true, render: (r) => `<span class="num">${r.n}</span>` },
        { key: 'rate', label: 'Today', sort: true, render: (r) => `<div class="row gap-s">${V.ui.progress(r.rate, { tone: r.rate < 0.85 ? 'bad' : r.rate < 0.9 ? 'warn' : 'good', w: 64 })}<span class="num">${pctS(r.rate)}</span></div>` },
        { key: 'absent', label: 'Absent', align: 'r', sort: true, render: (r) => `<span class="num">${r.absent}</span>` },
        { key: 'ytd', label: 'YTD', align: 'r', sort: true, render: (r) => `<span class="num">${r.ytd}%</span>` },
        { key: 'u80', label: '< 80%', align: 'r', sort: true, render: (r) => (r.u80 ? V.ui.badge(String(r.u80), 'warn', { dot: false }) : '<span class="muted">0</span>') },
        { key: 'u75', label: '< 75%', align: 'r', sort: true, render: (r) => (r.u75 ? V.ui.badge(String(r.u75), 'bad', { dot: false }) : '<span class="muted">0</span>') },
        { key: 'sub', label: 'Register', render: (r) => (r.sub ? V.ui.badge(`In · ${V.fmt.time(r.sub.at)}`, 'good') : nudged[r.id] && V.iso(nudged[r.id]) === V.iso(Date.now()) ? V.ui.badge(`Nudged ${V.fmt.time(nudged[r.id])}`, 'info') : V.ui.badge('Pending', 'warn')) },
        { key: 'x', label: '', align: 'r', render: (r) => `<div class="row gap-s" style="justify-content:flex-end">${r.sub ? '' : V.ui.btn('Nudge', { kind: 'ghost', size: 'xs', icon: 'bell', attrs: 'data-ract="nudge"' })}${V.ui.btn('Register', { kind: 'soft', size: 'xs', icon: 'arrow-right', attrs: 'data-ract="open"' })}</div>` },
      ],
      onRow: open,
      actions: { open, nudge: (r, el, api) => { nudged[r.id] = Date.now(); V.save(); V.log(`Nudged ${r.ct} to submit the ${r.label} register`, { module: 'attendance', schoolId: r.sid }); V.toast(`Reminder sent to **${r.ct}** for ${r.label}`, { tone: 'good' }); api.refresh(); } },
    });
  }

  /* --------------------------------------------------------------- trends */
  function dowHeat(grades) {
    const list = scopeStudents(); const byG = V.groupBy(list, (s) => s.grade);
    const eff = [-1.6, 0.2, 0.6, 0.4, -0.5, -2.4];
    return grades.map((g) => { const base = V.avg(byG[g] || [], (s) => s.att); const r = V.seeded(V.hash('dow' + g + V.state.ui.school)); const senior = V.gradeIndex(g) >= 13 ? -1.2 : 0; return DOW.map((_, d) => +V.clamp(base + eff[d] + (d === 5 ? senior : 0) + r.gauss(0, 0.6), 70, 100).toFixed(1)); });
  }
  function renderTrends(pg) {
    const at = V.kv('attTrend', {}); const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const pts = at[ids[0]] || []; const avg = pts.map((_, i) => V.avg(ids, (id) => (at[id][i] || {}).v || 0));
    const best = Math.max(...avg), worst = Math.min(...avg);
    const list = scopeStudents(); const grades = V.GRADES.filter((g) => list.some((s) => s.grade === g)); const heat = dowHeat(grades);
    const mon = V.avg(heat, (r) => r[0]), mid = V.avg(heat, (r) => (r[1] + r[2] + r[3]) / 3), sat = V.avg(heat, (r) => r[5]);
    const chronic = V.sortBy(list.filter((s) => s.att < 80), (s) => s.att);
    const pattern = (s) => ['Mondays & Saturdays', 'Days after long weekends', 'Recurring medical (asthma)', 'Mid-week, no reason given', 'Before unit tests', 'Wedding season, family travel'][V.hash(s.id + 'pat') % 6];
    pg.body.innerHTML = `${V.ui.kpis([
      { label: '30-day average', value: V.avg(avg, (v) => v).toFixed(1) + '%', spark: avg.slice(-14) },
      { label: 'Best day', value: best.toFixed(1) + '%', sub: V.fmt.date(pts[avg.indexOf(best)] && pts[avg.indexOf(best)].d, 'day') },
      { label: 'Lowest day', value: worst.toFixed(1) + '%', sub: V.fmt.date(pts[avg.indexOf(worst)] && pts[avg.indexOf(worst)].d, 'day'), tone: 'bad' },
      { label: 'Monday gap', value: `${(mon - mid).toFixed(1)} pts`, sub: 'vs Tue–Thu average' },
      { label: 'Chronic absentees', value: chronic.length, sub: `${chronic.filter((s) => counsel()[s.id]).length} with a counsellor` },
    ])}
      <div class="grid g2 mt">${V.ui.panel({ title: V.isGroup() ? 'Daily attendance by campus' : 'Daily attendance', sub: 'Last 30 school days', body: '<div class="chart" id="tr-l"></div>' })}
      ${V.ui.panel({ title: 'Day of week × class', sub: `Mondays run ${(mid - mon).toFixed(1)} pts below mid-week; Saturdays ${(mid - sat).toFixed(1)} pts lower, steepest in classes 11–12`, body: '<div class="att-heat" id="tr-h"></div>' })}</div>
      <section class="panel mt" id="tr-t"></section>`;
    if (pts.length) V.chart.line(pg.body.querySelector('#tr-l'), { labels: pts.map((p) => V.fmt.date(p.d, 'short')), series: V.isGroup() ? V.schools().map((s, i) => ({ name: s.short, values: at[s.id].map((p) => p.v), color: V.chart.color(i) })) : [{ name: 'Attendance', values: avg }], fmt: (v) => v.toFixed(0) + '%', min: 80, max: 100, height: 250, area: !V.isGroup() });
    V.chart.heat(pg.body.querySelector('#tr-h'), { rows: grades.map((g) => V.fmt.grade(g)), cols: DOW, value: (ri, ci) => heat[ri][ci], min: 84, max: 98, fmt: (v) => v.toFixed(1) + '%' });
    const host = pg.body.querySelector('#tr-t');
    host.innerHTML = `<div class="panel-h"><div><h3>Chronic absentees</h3><p>Below 80% this session · pattern detected by AI · board classes need 75% to sit CBSE exams</p></div></div><div id="tr-tt"></div>`;
    V.ui.table(host.querySelector('#tr-tt'), {
      rows: chronic, pageSize: 10, search: 'Search student or parent…', searchKeys: ['name', 'father', 'admNo'], selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'bd', label: 'All classes', options: ['Board classes (X, XII)', 'Other classes'], test: (r, v) => (v.startsWith('Board') ? BOARD.includes(r.grade) : !BOARD.includes(r.grade)) }, { key: 'cs', label: 'Counsellor', options: ['Assigned', 'Not assigned'], test: (r, v) => (v === 'Assigned' ? !!counsel()[r.id] : !counsel()[r.id]) }],
      columns: [
        { key: 'name', label: 'Student', render: (s) => V.ui.who(s.name, `${V.fmt.cls(s.grade, s.section)}${V.isGroup() ? ' · ' + sname(s.schoolId) : ''} · ${s.father}`) },
        { key: 'att', label: 'YTD', sort: true, render: (s) => `<div class="row gap-s">${V.ui.progress(s.att / 100, { tone: s.att < 75 ? 'bad' : 'warn', w: 54 })}<span class="num">${s.att}%</span></div>` },
        { key: 'm', label: 'Days missed', align: 'r', sort: (s) => missed(s), render: (s) => `<span class="num">${missed(s)}</span><span class="muted"> / ${WD}</span>` },
        { key: 'p', label: 'AI pattern', render: (s) => `<span class="ink2" style="font-size:12.5px;white-space:nowrap">${V.esc(pattern(s))}</span>` },
        { key: 'proj', label: 'Board eligibility', render: (s) => (BOARD.includes(s.grade) ? (s.att < 75 ? V.ui.badge('Below 75%', 'bad') : V.ui.badge(`Can miss ${Math.max(0, Math.floor(((s.att - 75) / 100) * WD))} more days`, 'warn')) : '<span class="muted">—</span>') },
        { key: 'c', label: 'Counsellor', render: (s) => { const c = counsel()[s.id]; const p = c ? V.db.get('staff', c.id) : null; return p ? `<span class="ink2">${V.esc(p.name)}</span>` : '<span class="muted">—</span>'; } },
        { key: 'x', label: '', align: 'r', render: (s) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'soft', size: 'xs', icon: 'phone', tip: 'Call parent', attrs: 'data-ract="call"' })}${counsel()[s.id] ? '' : V.ui.btn('Counsellor', { kind: 'ai', size: 'xs', icon: 'heart', tip: 'Assign a counsellor', attrs: 'data-ract="cs"' })}</div>` },
      ],
      onRow: (s) => V.openStudent(s.id, 'attendance'),
      actions: {
        call: (s, el, api) => { kvo('attCalls')[s.id] = Date.now(); V.save(); V.log(`Called parent of ${s.name} about chronic absence (${s.att}%)`, { module: 'attendance', schoolId: s.schoolId }); V.toast(`Calling **${s.father}** (${V.fmt.mask(s.phone)}) — talking points: ${missed(s)} days missed, ${pattern(s).toLowerCase()}`, { tone: 'info', ms: 5200 }); api.refresh(); },
        cs: (s, el, api) => assignCounsellor([s], api),
      },
      bulk: [{ label: 'Assign counsellors', icon: 'heart', run: (rs, api) => assignCounsellor(rs, api) }, { label: 'Message parents', icon: 'send', run: (rs) => { V.log(`Chronic-absence letters sent to ${rs.length} parents`, { module: 'attendance' }); V.toast(`Attendance letters sent to ${rs.length} parents (English/Hindi)`, { tone: 'good' }); } }],
    });
  }
  function assignCounsellor(rows, api) {
    let n = 0; const cs = counsel();
    rows.forEach((s) => { const pool = V.db.where('staff', (x) => x.schoolId === s.schoolId && x.role === 'Counsellor'); if (!pool.length) return; const c = V.sortBy(pool, (x) => Object.values(cs).filter((v) => v.id === x.id).length)[0]; cs[s.id] = { id: c.id, at: Date.now() }; n++; });
    V.save();
    if (!n) { V.toast('No counsellor on the rolls at this campus — refer to the group wellbeing team', { tone: 'warn' }); return; }
    const one = rows.length === 1 ? rows[0] : null;
    V.log(`Assigned counsellor to ${n} chronic absentee(s)`, { module: 'attendance', schoolId: one ? one.schoolId : undefined });
    V.notify({ title: `${n} student${n === 1 ? '' : 's'} referred to counselling`, text: one ? `${one.name} (${V.fmt.cls(one.grade, one.section)}) · attendance ${one.att}%` : 'Chronic absence below 80% — first sessions auto-scheduled this week', tone: 'info', icon: 'heart', schoolId: one ? one.schoolId : undefined, href: 'attendance/trends' });
    V.toast(one ? `**${V.db.get('staff', cs[one.id].id).name}** will meet ${one.first} this week — slot booked Thu 11:20` : `${n} students assigned to counsellors`, { tone: 'good' });
    if (api) api.refresh();
  }

  /* ---------------------------------------------------------------- leave */
  function flagsOf(l) {
    const f = []; const from = V.parseISO(l.from), to = V.parseISO(l.to);
    if (l.days <= 2 && (from.getDay() === 1 || to.getDay() === 5 || to.getDay() === 6)) f.push(['Extends a weekend', 'warn']);
    const n = V.db.all('studentLeaves').filter((x) => x.studentId === l.studentId).length; if (n >= 3) f.push([`${n} applications this term`, 'warn']);
    const st = V.db.get('students', l.studentId);
    if (st && BOARD.includes(st.grade) && V.daysBetween(V.today, l.from) >= -6 && V.daysBetween(V.today, l.from) <= 8) f.push(['Overlaps Pre-Board I', 'bad']);
    if (l.reason === 'Medical' && l.days > 2 && !l.doc) f.push(['Certificate needed (3+ days)', 'bad']);
    if (st && st.att < 80) f.push([`Chronic · ${st.att}%`, 'warn']);
    return f;
  }
  function decide(l, status, quiet) {
    l.status = status; l.decidedBy = V.role().name; l.decidedAt = Date.now();
    const s = V.db.get('students', l.studentId);
    if (status === 'Approved' && s && l.from <= V.iso(V.today) && l.to >= V.iso(V.today)) setStatus(s, l.reason === 'Medical' ? 'M' : 'A');
    V.save();
    if (!quiet) { V.log(`${status} leave for ${l.name} (${l.cls}) · ${V.fmt.date(l.from, 'short')}–${V.fmt.date(l.to, 'short')} · ${l.reason}`, { module: 'attendance', schoolId: l.schoolId }); V.toast(`${status === 'Approved' ? 'Approved' : 'Rejected'} — **${l.by}** notified on the parent app`, { tone: status === 'Approved' ? 'good' : 'warn' }); }
  }
  function renderLeave(pg) {
    const all = V.sortBy(V.db.scope('studentLeaves'), (l) => (l.status === 'Pending' ? 0 : 1) * 1e13 - l.appliedAt);
    const pend = all.filter((l) => l.status === 'Pending'); const med = all.filter((l) => l.reason === 'Medical');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Pending', value: pend.length, sub: `${pend.filter((l) => flagsOf(l).length).length} flagged by AI`, icon: 'inbox' },
      { label: 'Approved (30 days)', value: all.filter((l) => l.status === 'Approved').length, sub: `${V.sum(all.filter((l) => l.status === 'Approved'), (l) => l.days)} student-days` },
      { label: 'Medical with certificate', value: med.length ? med.filter((l) => l.doc).length / med.length : 0, fmt: 'pct', sub: `${med.length} medical leaves` },
      { label: 'Weekend extensions', value: all.filter((l) => flagsOf(l).some((f) => f[0].startsWith('Extends'))).length, sub: 'Mon / Fri / Sat single days' },
    ])}
      <div class="grid g-12 mt">${V.ui.panel({ title: 'Reasons', sub: 'All applications this month', body: '<div id="lv-d"></div>' })}${V.ui.panel({ title: 'Applications by start date', sub: 'Past fortnight and the coming fortnight', body: '<div class="chart" id="lv-b"></div>' })}</div>
      <section class="panel mt" id="lv-t"></section>`;
    const rc = V.countBy(all, (l) => l.reason);
    V.chart.donut(pg.body.querySelector('#lv-d'), { items: REASONS.map((k, i) => ({ label: k, value: rc[k] || 0, color: V.chart.color(i) })), center: { value: String(all.length), label: 'applications' }, size: 140, thickness: 18 });
    const wk = [-14, -7, 0, 7].map((o) => ({ l: o < 0 ? `${Math.abs(o)}–${Math.abs(o) - 6}d ago` : o === 0 ? 'This week' : 'Next week', n: all.filter((l) => { const d = V.daysBetween(V.today, l.from); return d >= o && d < o + 7; }) }));
    V.chart.bar(pg.body.querySelector('#lv-b'), { labels: wk.map((w) => w.l), stacked: true, series: ['Approved', 'Pending', 'Rejected'].map((st, i) => ({ name: st, values: wk.map((w) => w.n.filter((l) => l.status === st).length), color: ['var(--s3)', 'var(--s4)', 'var(--s8)'][i] })), height: 200 });
    V.ui.table(pg.body.querySelector('#lv-t'), {
      rows: all, pageSize: 10, search: 'Search student, parent or class…', searchKeys: ['name', 'by', 'cls', 'note'],
      filters: [{ key: 'status', label: 'All statuses', options: ['Pending', 'Approved', 'Rejected'] }, { key: 'reason', label: 'All reasons', options: REASONS }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'fl', label: 'AI flags', options: ['Flagged', 'Clean'], test: (r, v) => (v === 'Flagged' ? flagsOf(r).length > 0 : !flagsOf(r).length) }],
      columns: [
        { key: 'name', label: 'Student', render: (l) => V.ui.who(l.name, `${l.cls}${V.isGroup() ? ' · ' + sname(l.schoolId) : ''} · by ${l.by}`) },
        { key: 'from', label: 'Dates', sort: true, render: (l) => `<div style="white-space:nowrap"><b style="font-weight:560">${V.fmt.date(l.from, 'short')}${l.to !== l.from ? ' – ' + V.fmt.date(l.to, 'short') : ''}</b><div class="muted" style="font-size:12px">${l.days} day${l.days > 1 ? 's' : ''} · ${V.DAYS[V.parseISO(l.from).getDay()]}</div></div>` },
        { key: 'reason', label: 'Reason', render: (l) => `<div>${V.esc(l.reason)}</div><div class="muted ellip" style="font-size:12px;max-width:230px">${V.esc(l.note)}</div>` },
        { key: 'doc', label: 'Document', render: (l) => (l.doc ? V.ui.badge('Attached', 'good', { dot: false }) : '<span class="muted">—</span>') },
        { key: 'fl', label: 'AI flags', render: (l) => `<div class="att-notes">${flagsOf(l).map(([t, tn]) => V.ui.badge(t, tn, { dot: false })).join('') || '<span class="muted">—</span>'}</div>` },
        { key: 'status', label: 'Status', render: (l) => V.ui.badge(l.status, l.status === 'Approved' ? 'good' : l.status === 'Rejected' ? 'bad' : 'warn') },
        { key: 'x', label: '', align: 'r', render: (l) => (l.status === 'Pending' ? `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'danger', size: 'xs', icon: 'x', tip: 'Reject', attrs: 'data-ract="rej"' })}${V.ui.btn('Approve', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="ok"' })}</div>` : `<span class="muted" style="font-size:12px">${l.decidedBy ? 'by ' + V.esc(l.decidedBy.split(' ').slice(-1)[0]) : 'Class teacher'}</span>`) },
      ],
      onRow: (l, api) => leaveDetail(l, api),
      actions: { ok: (l, el, api) => { decide(l, 'Approved'); api.setRows(V.sortBy(V.db.scope('studentLeaves'), (x) => (x.status === 'Pending' ? 0 : 1) * 1e13 - x.appliedAt)); }, rej: (l, el, api) => { decide(l, 'Rejected'); api.refresh(); } },
    });
  }
  function leaveDetail(l, api) {
    const s = V.db.get('students', l.studentId); const fl = flagsOf(l);
    const after = s ? +(s.att - (l.days / WD) * 100).toFixed(1) : null;
    V.ui.modal({
      title: `${V.esc(l.name)} · ${V.esc(l.cls)}`, sub: `${l.reason} leave · ${V.fmt.date(l.from)} → ${V.fmt.date(l.to)} (${l.days} day${l.days > 1 ? 's' : ''}) · via ${l.via}`,
      body: `${V.ui.kv([['Applied by', V.esc(l.by)], ['Reason given', V.esc(l.note)], ['Document', l.doc ? 'Certificate / letter attached' : 'None'], ['Attendance impact', s ? `${s.att}% → ${after}% if approved` : '—'], ['Status', V.ui.badge(l.status, l.status === 'Approved' ? 'good' : l.status === 'Rejected' ? 'bad' : 'warn')]])}
        <div class="panel tint mt" style="padding:14px 16px"><div class="row gap-s"><span class="orb sm"></span><b style="font-size:13px">AI read</b></div><p class="ink2 mt-s" style="font-size:13px;line-height:1.55">${fl.length ? V.esc(`Flags: ${fl.map((f) => f[0].toLowerCase()).join('; ')}.`) + ' ' : ''}${V.esc(l.reason === 'Medical' ? (l.doc ? 'The certificate matches the dates. Recommend approve; nurse will check in on return.' : 'No certificate yet. Approve provisionally and request the doctor’s note within 3 days.') : l.reason === 'Sports event' ? 'Participation counts as on-duty for the student under CBSE norms — approve and mark OD.' : fl.length ? 'Pattern suggests discretionary absence. Approve with a note to the parent about the impact on attendance.' : 'Routine request with no concerns. Recommend approve.')}</p></div>`,
      actions: l.status === 'Pending' ? [{ label: 'Reject', kind: 'danger', icon: 'x', onClick: () => { decide(l, 'Rejected'); api && api.refresh(); } }, { label: 'Approve', kind: 'good', icon: 'check', onClick: () => { decide(l, 'Approved'); api && api.refresh(); } }] : [{ label: 'Close', kind: 'soft' }],
    });
  }
  function leaveForm() {
    const sid = reg.sid && (V.isGroup() || reg.sid === V.state.ui.school) ? reg.sid : V.activeSchoolId(); const sc = sch(sid);
    V.ui.form({
      title: 'New leave application', sub: `On behalf of a parent · ${sc.name}, ${sc.campus}`,
      voiceSample: 'student Aarav Sharma class 8 section B from 9 December to 11 December reason family function note cousin ki shaadi in Jaipur',
      fields: [
        { key: 'name', label: 'Student name', required: true, aliases: ['student', 'student name', 'bachcha', 'child'] },
        { key: 'grade', label: 'Class', type: 'select', options: sc.grades.map((g) => ({ value: g, label: V.fmt.grade(g) })), aliases: ['class', 'grade'] },
        { key: 'section', label: 'Section', type: 'select', options: 'ABCDE'.slice(0, sc.sections).split(''), aliases: ['section'] },
        { key: 'reason', label: 'Reason', type: 'select', options: REASONS, value: 'Medical', required: true, aliases: ['reason', 'because', 'for'] },
        { key: 'from', label: 'From', type: 'date', value: V.iso(V.addDays(V.today, 1)), required: true, aliases: ['from', 'starting', 'se'] },
        { key: 'to', label: 'To', type: 'date', value: V.iso(V.addDays(V.today, 1)), required: true, aliases: ['to', 'till', 'until', 'tak'] },
        { key: 'note', label: 'Details', type: 'textarea', aliases: ['note', 'details', 'description'], placeholder: 'e.g. Viral fever, doctor advised rest' },
        { key: 'doc', label: 'Document', type: 'checkbox', text: 'Certificate / letter attached', aliases: ['certificate', 'document', 'letter'] },
      ],
      submitLabel: 'Submit application', submitIcon: 'send',
      onSubmit: (v) => {
        const toks = v.name.toLowerCase().split(/\s+/).filter(Boolean);
        const pool = V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active' && (!v.grade || s.grade === v.grade) && (!v.section || s.section === v.section));
        const s = V.sortBy(pool.filter((x) => toks.every((t) => x.name.toLowerCase().includes(t))), (x) => x.roll)[0] || pool.find((x) => x.first.toLowerCase() === toks[0]);
        if (!s) { V.toast(`No student called “${v.name}” in ${v.grade ? V.fmt.cls(v.grade, v.section || '') : sc.short} — check the name or class`, { tone: 'warn' }); return false; }
        const days = Math.max(1, V.daysBetween(v.from, v.to) + 1);
        const rec = V.db.add('studentLeaves', { schoolId: sid, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), grade: s.grade, section: s.section, from: v.from, to: v.to < v.from ? v.from : v.to, days, reason: v.reason, note: v.note || '—', doc: !!v.doc, status: 'Pending', via: 'Front office', by: s.father, appliedAt: Date.now() });
        V.log(`Leave application logged for ${s.name} (${rec.cls}) · ${days} day(s) · ${v.reason}`, { module: 'attendance', schoolId: sid });
        const fl = flagsOf(rec);
        V.toast(`Leave for **${s.name}** sent to the class teacher${fl.length ? ' · AI flag: ' + fl[0][0].toLowerCase() : ''}`, { tone: fl.length ? 'warn' : 'good' });
        V.go('attendance/leave');
      },
    });
  }

  /* ---------------------------------------------------------------- staff */
  const staffIn = (s) => {
    if (s.today !== 'P') return null;
    const h = V.hash(s.id + V.iso(V.today)); const teach = s.type === 'Teaching';
    const base = teach ? 422 : 398; const late = (h % 100) < (teach ? 9 : 7) && !kvo('attStaffReg')[s.id];
    const m = late ? base + 40 + ((h >>> 7) % 22) : base + ((h >>> 7) % 32);
    return { t: hm(m), m, late };
  };
  const device = (s) => (['Driver', 'Bus Attendant'].includes(s.role) ? 'Geo-fenced app · on bus' : s.type === 'Teaching' ? 'Face ID · Main gate' : ['Security Guard', 'Housekeeping', 'Electrician'].includes(s.role) ? 'Face ID · Service gate' : 'Fingerprint · Admin block');
  const lateMarks = (s) => ((V.hash(s.id + V.today.getMonth()) >>> 3) % 4) + (staffIn(s) && staffIn(s).late ? 1 : 0);
  const detail = (s) => { const h = V.hash(s.id + 'sd'); if (s.today === 'Leave') return ['Casual leave', 'Earned leave', 'Sick leave', 'Casual leave'][h % 4]; if (s.today === 'OD') return s.type === 'Teaching' ? ['CBSE evaluation duty', 'Inter-school sports meet', 'CBSE COE workshop'][h % 3] : ['Bank & treasury work', 'Vendor site visit'][h % 2]; if (s.today === 'A') return 'No intimation — auto-called 08:05'; return ''; };
  function renderStaff(pg) {
    const staff = V.db.scope('staff'); const P = staff.filter((s) => s.today === 'P');
    const ins = P.map(staffIn).filter(Boolean); const lateN = ins.filter((x) => x.late).length;
    const tins = P.filter((s) => s.type === 'Teaching').map(staffIn);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Staff in', value: (P.length + staff.filter((s) => s.today === 'OD').length) / (staff.length || 1), fmt: 'pct', sub: `${V.fmt.num(P.length)} of ${V.fmt.num(staff.length)} on campus` },
      { label: 'On leave', value: staff.filter((s) => s.today === 'Leave').length, sub: 'approved' },
      { label: 'Absent, no intimation', value: staff.filter((s) => s.today === 'A').length, tone: 'bad', sub: 'auto-called at 08:05' },
      { label: 'On duty (outside)', value: staff.filter((s) => s.today === 'OD').length, sub: 'evaluation, meets, bank' },
      { label: 'Late today', value: lateN, sub: `teachers avg in ${hm(Math.round(V.avg(tins, (x) => x.m)))}` },
    ])}
      <div class="grid g2 mt">${V.ui.panel({ title: V.isGroup() ? 'Staff attendance by campus' : 'Check-in times', sub: V.isGroup() ? 'Teaching and support staff in today (%)' : 'Biometric punches in 10-minute windows · red after grace period', body: '<div class="chart" id="sf-c"></div>' })}
      ${V.ui.panel({ title: 'Late-mark policy', sub: 'Applied automatically from punches', body: `<div class="list" style="margin:-6px -20px">${[['Teaching staff report by 07:30', 'Grace till 07:40 · gate opens 06:45', 'clock'], ['Support staff report by 07:00', 'Grace till 07:10', 'clock'], ['3 late marks in a month = ½ day CL', `${staff.filter((s) => lateMarks(s) >= 3).length} staff at 3+ this month`, 'alert'], ['Missed punch', 'Regularise with reason — principal approves', 'edit']].map(([a, b, ic]) => `<div class="li"><span class="ico">${V.icon(ic, 16)}</span><div class="t"><b>${a}</b><small>${b}</small></div></div>`).join('')}</div>` })}</div>
      <section class="panel mt" id="sf-t"></section>`;
    if (V.isGroup()) {
      V.chart.bar(pg.body.querySelector('#sf-c'), { labels: V.schools().map((s) => s.short), series: ['Teaching', 'Non-teaching'].map((ty, i) => ({ name: ty, color: i ? 'var(--q2)' : 'var(--s1)', values: V.schools().map((s) => { const l = staff.filter((x) => x.schoolId === s.id && x.type === ty); return +((l.filter((x) => x.today === 'P' || x.today === 'OD').length / (l.length || 1)) * 100).toFixed(1); }) })), fmt: (v) => Math.round(v) + '%', max: 100, height: 230 });
    } else {
      const bins = []; for (let m = 390; m < 490; m += 10) bins.push(m);
      V.chart.bar(pg.body.querySelector('#sf-c'), { labels: bins.map((m) => hm(m)), series: [{ name: 'Punches', values: bins.map((b) => ins.filter((x) => x.m >= b && x.m < b + 10).length), colors: bins.map((b) => (b >= 460 ? 'var(--s8)' : 'var(--s1)')) }], height: 230 });
    }
    V.ui.table(pg.body.querySelector('#sf-t'), {
      rows: staff, pageSize: 12, search: 'Search name, role or employee ID…', searchKeys: ['name', 'role', 'empId', 'dept'], selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'type', label: 'All staff', options: ['Teaching', 'Non-teaching'] }, { key: 'today', label: 'Status', options: [{ value: 'P', label: 'Present' }, { value: 'Leave', label: 'On leave' }, { value: 'A', label: 'Absent' }, { value: 'OD', label: 'On duty' }] }, { key: 'lt', label: 'Late', options: ['Late today', '3+ late marks'], test: (r, v) => (v === 'Late today' ? !!(staffIn(r) && staffIn(r).late) : lateMarks(r) >= 3) }],
      columns: [
        { key: 'name', label: 'Staff', render: (s) => V.ui.who(s.name, `${s.role}${s.subject ? ' · ' + s.subject : ''}${V.isGroup() ? ' · ' + sname(s.schoolId) : ''}`) },
        { key: 'empId', label: 'Emp. ID', render: (s) => `<span class="ink2 num">${V.esc(s.empId)}</span>` },
        { key: 'today', label: 'Today', render: (s) => { const m = { P: ['Present', 'good'], Leave: ['On leave', 'info'], A: ['Absent', 'bad'], OD: ['On duty', 'neutral'] }[s.today]; return `${V.ui.badge(m[0], m[1])}${detail(s) ? `<div class="muted" style="font-size:11.5px;margin-top:3px">${V.esc(detail(s))}</div>` : ''}`; } },
        { key: 'in', label: 'Check-in', sort: (s) => (staffIn(s) ? staffIn(s).m : 9999), render: (s) => { const x = staffIn(s); return x ? `<b class="num" style="font-weight:560;${x.late ? 'color:var(--bad)' : ''}">${t12(x.t)}</b>${x.late ? ' ' + V.ui.badge('Late', 'bad', { dot: false }) : kvo('attStaffReg')[s.id] ? ' ' + V.ui.badge('Regularised', 'info', { dot: false }) : ''}<div class="muted" style="font-size:11.5px">${V.esc(device(s))}</div>` : '<span class="muted">—</span>'; } },
        { key: 'lm', label: 'Late marks (month)', align: 'r', sort: (s) => lateMarks(s), render: (s) => { const n = lateMarks(s); return n >= 3 ? V.ui.badge(`${n} · ½ CL`, 'bad', { dot: false }) : `<span class="num ${n ? '' : 'muted'}">${n}</span>`; } },
        { key: 'x', label: '', align: 'r', render: (s) => { const x = staffIn(s); return `<div class="row gap-s" style="justify-content:flex-end">${x && x.late ? V.ui.btn('Regularise', { kind: 'soft', size: 'xs', icon: 'edit', attrs: 'data-ract="reg"' }) : ''}${s.today === 'A' ? V.ui.btn('Mark CL', { kind: 'soft', size: 'xs', icon: 'calendar', attrs: 'data-ract="cl"' }) : ''}${s.today === 'P' ? V.ui.btn('On duty', { kind: 'ghost', size: 'xs', icon: 'briefcase', attrs: 'data-ract="od"' }) : ''}</div>`; } },
      ],
      onRow: (s) => V.openStaff(s.id),
      actions: {
        reg: (s, el, api) => { kvo('attStaffReg')[s.id] = Date.now(); V.save(); V.log(`Regularised late punch of ${s.name} (reason: bus breakdown on route)`, { module: 'attendance', schoolId: s.schoolId }); V.toast(`Late mark for **${s.name}** regularised`, { tone: 'good' }); api.refresh(); },
        cl: (s, el, api) => { V.db.update('staff', s.id, { today: 'Leave', leave: Object.assign({}, s.leave, { cl: Math.max(0, s.leave.cl - 1) }) }); V.log(`Marked ${s.name} on casual leave (CL balance ${s.leave.cl})`, { module: 'attendance', schoolId: s.schoolId }); V.toast(`**${s.name}** marked on CL · balance ${s.leave.cl} · substitution plan updated`, { tone: 'good', action: { label: 'Substitutes', run: () => V.go('timetable/substitution') } }); api.refresh(); },
        od: (s, el, api) => { V.db.update('staff', s.id, { today: 'OD' }); V.log(`Marked ${s.name} on official duty`, { module: 'attendance', schoolId: s.schoolId }); V.toast(`**${s.name}** marked on duty — periods freed for substitution`, { tone: 'info', action: { label: 'Substitutes', run: () => V.go('timetable/substitution') } }); api.refresh(); },
      },
      bulk: [{ label: 'Send late memo', icon: 'mail', run: (rs) => { V.log(`Late-arrival memo sent to ${rs.length} staff`, { module: 'attendance' }); V.toast(`Memo sent to ${rs.length} staff on the HR app`, { tone: 'good' }); } }],
    });
  }

  /* ============================================================ AI intents */
  const RX_BELOW = /\b(below|under|less than|beneath)\s*(75|seventy 5)\b|\b75\s*%|\bdebarred\b|\bnot eligible\b|\beligibility\b/;
  const RX_WEEK = /\b(this week|weekly|last 7 days|past week|last week|is hafte)\b/;
  const RX_CHRONIC = /\b(chronic|habitual|frequently absent|regularly absent|absentee list)\b/;
  const core = V.ai.intents.find((i) => i.id === 'attendance');
  if (core && !core._attWrapped) { const orig = core.match; core.match = (t, raw) => (RX_BELOW.test(t) || (RX_WEEK.test(t) && /\battendance\b/.test(t)) || RX_CHRONIC.test(t) ? null : orig(t, raw)); core._attWrapped = true; }

  V.ai.intent({ id: 'attendance-below75', priority: 79,
    match: (t) => (RX_BELOW.test(t) && /\b(who|which|students?|attendance|class|list|kaun|show)\b/.test(t) ? true : null),
    run: (_, t) => {
      const c = V.ai.parseClass(t); const sid = V.activeSchoolId();
      let pool = c ? V.studentsOf(sid, c.grade, c.section) : scopeStudents().filter((s) => BOARD.includes(s.grade));
      const label = c ? (c.section ? V.fmt.cls(c.grade, c.section) : V.fmt.grade(c.grade)) + ` at ${V.schoolName(sid, true)}` : `Classes 10 & 12${V.isGroup() ? ' across the group' : ''}`;
      const below = V.sortBy(pool.filter((s) => s.att < 75), (s) => s.att); const band = V.sortBy(pool.filter((s) => s.att >= 75 && s.att < 80), (s) => s.att);
      const show = below.concat(band).slice(0, 7);
      return {
        text: below.length ? `**${below.length} student${below.length > 1 ? 's' : ''}** in ${label} ${below.length > 1 ? 'are' : 'is'} below CBSE’s 75% line: ${below.slice(0, 5).map((s) => `${s.name} (${s.att}%)`).join(', ')}. Another **${band.length}** are in the 75–80% danger band.` : `Nobody in ${label} is below 75%. **${band.length}** student${band.length === 1 ? ' is' : 's are'} in the 75–80% band${band.length ? ' — ' + band.slice(0, 4).map((s) => `${s.first} ${s.att}%`).join(', ') : ''}.`,
        hi: below.length ? `${label} में **${below.length} छात्र** 75% से कम उपस्थिति पर हैं, और ${band.length} छात्र 75–80% के बीच हैं।` : `${label} में कोई भी छात्र 75% से नीचे नहीं है; ${band.length} छात्र 75–80% के बीच हैं।`,
        list: show.map((s) => ({ title: `${s.name} · ${V.fmt.cls(s.grade, s.section)}`, sub: `${s.att}% · ${missed(s)} days missed · ${s.father}`, icon: 'alert', tone: s.att < 75 ? 'bad' : 'warn', open: s.id })),
        actions: [{ label: 'Notify these parents', icon: 'send', run: () => { const k = kvo('attEligNotice'); show.forEach((s) => { k[s.id] = V.iso(V.today); }); V.save(); V.log(`Eligibility notices sent to ${show.length} parents (${label})`, { module: 'attendance' }); V.toast(`Notices sent to ${show.length} parents`, { tone: 'good' }); } }, { label: 'Open trends', go: 'attendance/trends' }],
      };
    } });

  V.ai.intent({ id: 'attendance-week', priority: 78,
    match: (t) => (RX_WEEK.test(t) && /\b(attendance|present|absent)\b/.test(t) ? true : null),
    run: (_, t) => {
      const c = V.ai.parseClass(t); const sid = V.activeSchoolId(); const ids = c ? [sid] : V.isGroup() ? V.schools().map((s) => s.id) : [sid];
      const at = V.kv('attTrend', {}); const days = (at[ids[0]] || []).slice(-6);
      const pool = c ? V.studentsOf(sid, c.grade, c.section) : scopeStudents(); const off = c ? V.avg(pool, (s) => s.att) - V.avg(V.studentsOf(sid), (s) => s.att) : 0;
      const vals = days.map((p, i) => +(V.avg(ids, (id) => (at[id][at[id].length - 6 + i] || {}).v || 0) + off).toFixed(1));
      const label = c ? `${c.section ? V.fmt.cls(c.grade, c.section) : V.fmt.grade(c.grade)} (${V.schoolName(sid, true)})` : V.isGroup() ? 'the group' : V.schoolName(sid, true);
      const lo = vals.indexOf(Math.min(...vals));
      return {
        text: `This week in **${label}**: ${days.map((p, i) => `${V.DAYS[V.parseISO(p.d).getDay()]} ${vals[i]}%`).join(' · ')}. Average **${V.avg(vals, (v) => v).toFixed(1)}%**; the dip was on ${V.fmt.date(days[lo] && days[lo].d, 'day')}.`,
        hi: `इस हफ़्ते **${label}** की औसत उपस्थिति **${V.avg(vals, (v) => v).toFixed(1)}%** रही; सबसे कम ${V.fmt.date(days[lo] && days[lo].d, 'short')} को।`,
        actions: [{ label: c && c.section ? 'Open register' : 'Open trends', go: c && c.section ? `attendance?class=${c.grade}-${c.section}` : 'attendance/trends' }],
      };
    } });

  V.ai.intent({ id: 'attendance-chronic', priority: 77,
    match: (t) => (RX_CHRONIC.test(t) ? true : null),
    run: () => {
      const l = V.sortBy(scopeStudents().filter((s) => s.att < 80), (s) => s.att); const cs = counsel();
      return {
        text: `**${l.length} chronic absentees** (below 80%) ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}; ${l.filter((s) => cs[s.id]).length} already have a counsellor. Worst: ${l.slice(0, 3).map((s) => `${s.name} ${V.fmt.cls(s.grade, s.section)} (${s.att}%)`).join(', ')}.`,
        hi: `**${l.length} छात्र** लगातार अनुपस्थित रहते हैं (80% से कम); ${l.filter((s) => cs[s.id]).length} को काउंसलर मिल चुका है।`,
        list: l.slice(0, 6).map((s) => ({ title: `${s.name} · ${V.fmt.cls(s.grade, s.section)}`, sub: `${s.att}% · ${missed(s)} days missed${cs[s.id] ? ' · counsellor assigned' : ''}`, icon: 'user', tone: s.att < 75 ? 'bad' : 'warn', open: s.id })),
        actions: [{ label: 'Assign counsellors to all', icon: 'heart', run: () => assignCounsellor(l.filter((s) => !cs[s.id])) }, { label: 'Open list', go: 'attendance/trends' }],
      };
    } });

  V.ai.intent({ id: 'attendance-leaves', priority: 62,
    match: (t) => (/\b(leave applications?|leave requests?|student leaves?)\b/.test(t) && !/\b(teachers?|staff|faculty)\b/.test(t) ? true : null),
    run: () => {
      const p = V.db.scope('studentLeaves', (l) => l.status === 'Pending');
      return { text: `**${p.length} student leave applications** are pending; ${p.filter((l) => flagsOf(l).length).length} carry an AI flag (weekend extension, exams or a missing certificate).`, hi: `छात्रों की **${p.length} छुट्टी अर्ज़ियाँ** लंबित हैं।`, list: p.slice(0, 6).map((l) => ({ title: `${l.name} · ${l.cls}`, sub: `${l.reason} · ${V.fmt.date(l.from, 'short')}–${V.fmt.date(l.to, 'short')}${flagsOf(l).length ? ' · ' + flagsOf(l)[0][0] : ''}`, icon: 'calendar', tone: flagsOf(l).length ? 'warn' : '' })), actions: [{ label: 'Review leave', go: 'attendance/leave' }] };
    } });

  /* ============================================================= register */
  V.register({
    id: 'attendance', title: 'Class attendance', group: 'students', order: 3, icon: 'clipboard-check',
    aliases: ['attendance', 'register', 'roll call', 'absentees', 'hazri', 'haziri', 'student leave', 'biometric'],
    badge: () => { const n = V.db.scope('studentLeaves', (l) => l.status === 'Pending').length; return n || null; },
    seed, render,
    search(q) {
      const out = []; const c = V.ai.parseClass(V.ai.norm(q));
      if (c && c.section) out.push({ title: `Register ${V.fmt.cls(c.grade, c.section)}`, sub: `Take or review attendance · ${V.schoolName(V.activeSchoolId(), true)}`, icon: 'clipboard-check', run: () => V.go(`attendance?class=${c.grade}-${c.section}`) });
      if (/leave/.test(q)) out.push({ title: 'Student leave applications', sub: `${V.db.scope('studentLeaves', (l) => l.status === 'Pending').length} pending`, icon: 'calendar', run: () => V.go('attendance/leave') });
      if (/chronic|absentee|75/.test(q)) out.push({ title: 'Chronic absentees & 75% eligibility', sub: 'Attendance trends', icon: 'alert', run: () => V.go('attendance/trends') });
      if (/biometric|staff|punch|late/.test(q)) out.push({ title: 'Staff biometric attendance', sub: 'Check-ins and late marks', icon: 'clock', run: () => V.go('attendance/staff') });
      return out;
    },
    quick: [{ label: 'Take attendance', icon: 'clipboard-check', run: () => V.go('attendance/register') }, { label: 'Voice roll call', icon: 'mic', run: () => voiceRoll() }],
  });
})();

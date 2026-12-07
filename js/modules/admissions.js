/* Vidyora — Admissions: enquiry → admitted pipeline, funnel & seat matrix, RTE lottery, document verification. */
(function () {
  'use strict';
  const V = window.V;
  const MOD = 'admissions';

  /* ------------------------------------------------------------ constants */
  const STAGES = ['Enquiry', 'Campus visit', 'Registered', 'Interaction', 'Offer', 'Fee paid', 'Admitted'];
  const STAGE_EVENT = { 'Campus visit': 'Campus tour booked', Registered: 'Registration form + fee received', Interaction: 'Parent interaction held', Offer: 'Offer letter released', 'Fee paid': 'Admission fee paid', Admitted: 'Admitted — student record created' };
  const SOURCES = ['Website', 'Walk-in', 'Referral', 'Search ads', 'Social', 'School fair'];
  const SRC_ICON = { Website: 'globe', 'Walk-in': 'door', Referral: 'users', 'Search ads': 'search', Social: 'megaphone', 'School fair': 'tag' };
  const SRC_W = { Referral: 18, 'Walk-in': 14, Website: 9, 'School fair': 6, 'Search ads': 5, Social: 1 };
  const PROG = [0, 8, 15, 21, 26, 30, 32];
  const SY = V.sessionStart.getFullYear() + 1;
  const NEXT_SESSION = `${SY}–${String(SY + 1).slice(2)}`;
  const CUTOFF = new Date(SY, 2, 31);
  const CAP_SEC = { dwk: 35, ggn: 31, nda: 27, ddn: 29, lko: 32 };
  const DOCS = [['birthCert', 'Birth certificate'], ['photo', 'Photograph'], ['aadhaar', 'Aadhaar / APAAR ID'], ['tc', 'Transfer certificate'], ['reportCard', 'Last report card']];
  const INCOME_CAP = { Delhi: 500000, Haryana: 180000, 'Uttar Pradesh': 100000 };
  const BASE_FEE = { 'Pre-primary': 145000, Primary: 158000, Middle: 172000, Secondary: 188000, 'Senior Secondary': 208000 };
  const LOST_REASONS = ['Chose a school nearer home', 'Fee above budget', 'Relocating out of the city', 'No seat in preferred grade', 'No response after 3 follow-ups', 'Preferred a different board'];
  const PREV = ['Kadamb Public School', 'Amaltas Montessori', 'Neelgiri Public School', 'Kesar Valley School', 'Gulmohar Convent School', 'Ashoka Vatika School', 'Riverbank Model School'];
  const PLAY = ['Little Steps Playschool', 'Ankur Pre-school', 'Tiny Toes Montessori', 'Kilkari Kids Club'];
  const NOTES = ['Wants day-boarding option', 'Asked about the bus from their area', 'Comparing with two schools nearby', 'Keen on robotics and swimming', 'Asked about fee instalments', 'Relocating from Bengaluru in March', 'Child has mild asthma — asked about the infirmary', 'Elder cousin is an alumnus', 'Asked about the Hindi-medium transition support', 'Prefers afternoon calls only'];
  const GRADE_W = {
    std: [['Nursery', 30], ['LKG', 6], ['UKG', 4], ['1', 8], ['2', 3], ['3', 3], ['4', 3], ['5', 3], ['6', 5], ['7', 3], ['8', 3], ['9', 6], ['10', 1], ['11', 12]],
    ddn: [['4', 3], ['5', 3], ['6', 7], ['7', 4], ['8', 4], ['9', 6], ['10', 1], ['11', 7]],
    lko: [['Nursery', 34], ['LKG', 8], ['UKG', 6], ['1', 10], ['2', 4], ['3', 3], ['4', 2], ['5', 2]],
  };

  /* -------------------------------------------------------------- helpers */
  const enq = (fn) => V.db.scope('enquiries', fn);
  const isOpen = (e) => e.stage !== 'Admitted' && e.stage !== 'Lost';
  const sidx = (st) => STAGES.indexOf(st);
  const todayIso = () => V.iso(V.today);
  const idle = (e) => Math.max(0, V.daysBetween(V.parseISO(e.last || e.createdAt), V.today));
  const first = (n) => String(n || '').replace(/^(mr|mrs|ms|dr)\.?\s+/i, '').split(' ')[0];
  const refNo = (e) => { const sc = V.schoolOf(e.schoolId); return `ENQ/${sc ? sc.code : 'GRP'}/${String(SY).slice(2)}/${(e.id.match(/(\d+)$/) || ['', '000'])[1]}`; };
  const gradeLabel = (g) => V.fmt.grade(g);
  const relWord = (e) => (e.gender === 'F' ? 'daughter' : 'son');

  function band(grade) { const gi = V.gradeIndex(grade); const min = gi + 3; return { min, max: gi <= 3 ? min + 1 : min + 2 }; }
  function ageAt(dob, at) {
    at = at || CUTOFF; const d = V.parseISO(dob);
    let m = (at.getFullYear() - d.getFullYear()) * 12 + at.getMonth() - d.getMonth(); if (at.getDate() < d.getDate()) m--;
    return { y: Math.floor(m / 12), m: ((m % 12) + 12) % 12, total: m / 12 };
  }
  function ageCheck(e) {
    const a = ageAt(e.dob); const b = band(e.grade); const ok = a.total >= b.min && a.total < b.max;
    return { ok, a, b, text: `${a.y} y ${a.m} m on 31 Mar ${SY}`, rule: `${b.min}+ and under ${b.max}`, short: ok ? 'Age OK' : a.total < b.min ? 'Under age' : 'Over age' };
  }
  const needDocs = (grade) => (V.gradeIndex(grade) >= V.gradeIndex('2') ? DOCS : DOCS.slice(0, 3));
  function docStats(e) {
    const need = needDocs(e.grade); const d = e.docs || {};
    const missing = need.filter(([k]) => !d[k]);
    return { need: need.length, have: need.length - missing.length, missing: missing.map(([, l]) => l), missingKeys: missing.map(([k]) => k) };
  }

  /* -------------------------------------------------------- AI lead score */
  function scoreParts(e) {
    const p = [];
    p.push([`Source · ${e.source}`, SRC_W[e.source] || 0]);
    if (e.sibling) p.push([`Sibling ${first(e.sibling.name)} already studies here`, 12]);
    p.push([`Distance · ${e.km} km from campus`, e.km <= 3 ? 10 : e.km <= 7 ? 4 : -8]);
    if (e.stage === 'Lost') p.push(['Marked lost', -20]);
    else p.push([`Stage reached · ${e.stage}`, PROG[sidx(e.stage)] || 0]);
    p.push(['Engagement — calls answered, links opened, replies', Math.round(e.eng || 0)]);
    const d = idle(e); p.push([`Last touch ${d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'}`, d > 10 ? -12 : d > 5 ? -6 : d <= 1 ? 3 : 0]);
    if (sidx(e.stage) >= 2) { const ds = docStats(e); p.push([`Documents ${ds.have} of ${ds.need}`, ds.have === ds.need ? 5 : -(ds.need - ds.have) * 2]); }
    return p;
  }
  const calcScore = (e) => Math.round(V.clamp(28 + scoreParts(e).reduce((s, x) => s + x[1], 0), 4, 99));
  const rescore = (e) => { e.score = calcScore(e); e.nextAction = nba(e).label; return e.score; };
  const scoreTone = (s) => (s >= 70 ? 'good' : s >= 45 ? 'warn' : 'bad');

  /* ----------------------------------------------- AI document check (sim) */
  function aiIssues(e) {
    const r = V.seeded(V.hash(e.id + '|doc'));
    const out = [];
    const d = e.docs || {};
    const age = ageCheck(e);
    if (d.birthCert && r.chance(0.16)) out.push({ k: 'birthCert', t: 'DOB on birth certificate differs from the form', fix: `Form says ${V.fmt.date(e.dob)}; certificate reads ${V.fmt.date(V.addDays(V.parseISO(e.dob), r.pick([-31, 30, 365, -365])))}` });
    if (d.birthCert && r.chance(0.1)) out.push({ k: 'birthCert', t: 'Child name spelt differently', fix: `Certificate: “${e.child.replace(/a(?=[^a]*$)/, 'aa')}”` });
    if (d.photo && r.chance(0.12)) out.push({ k: 'photo', t: 'Photo is not passport style (background / crop)', fix: 'Ask for a plain white-background photo' });
    if (d.aadhaar && r.chance(0.14)) out.push({ k: 'aadhaar', t: 'Aadhaar uploaded unmasked', fix: 'Masked copy required under DPDP — first 8 digits hidden' });
    if (d.reportCard && r.chance(0.12)) out.push({ k: 'reportCard', t: 'Report card is from the previous year', fix: 'Need the latest term result' });
    if (d.tc && r.chance(0.12)) out.push({ k: 'tc', t: 'TC not countersigned by district education officer', fix: 'Required for an out-of-state transfer' });
    if (!age.ok) out.push({ k: 'age', t: `${age.short} for ${gradeLabel(e.grade)} (${age.text})`, fix: `Rule: ${age.rule} years as on 31 Mar ${SY}` });
    return out;
  }

  /* ------------------------------------------------- next best action */
  function nba(e) {
    const ds = docStats(e); const nm = first(e.parent);
    const today = todayIso();
    switch (e.stage) {
      case 'Enquiry': return { label: 'Book campus visit', icon: 'calendar', text: e.sibling ? `Sibling family — offer a priority campus tour this week and waive the registration fee.` : e.source === 'Search ads' ? `Ad leads go cold within 72 hours. Call ${nm} and book a tour today.` : `Call ${nm} and book a campus tour — leads contacted within 48 hours convert 2.3× better.` };
      case 'Campus visit': return e.nudged === today ? { label: 'Mark registered', icon: 'check', text: `Registration link already sent today. Mark registered once ${nm} submits the form and ₹1,500 fee.` } : { label: 'Send registration link', icon: 'send', text: e.visit && e.visit < today ? `Toured on ${V.fmt.date(e.visit, 'short')}. Send the online registration link while interest is high.` : `Tour on ${V.fmt.date(e.visit || today, 'short')}. Pre-send the registration link with the visit confirmation.` };
      case 'Registered': return ds.have < ds.need && e.nudged !== today ? { label: 'Request documents', icon: 'file', text: `Missing: ${ds.missing.join(', ')}. Send a WhatsApp checklist with an upload link.` } : { label: 'Schedule interaction', icon: 'users', text: V.gradeIndex(e.grade) <= 2 ? 'Book an orientation meeting with the parents (no child screening, as per guidelines).' : `Book the parent interaction and a short readiness conversation for ${first(e.child)}.` };
      case 'Interaction': return { label: 'Release offer', icon: 'award', text: `Interaction ${e.meet && e.meet > today ? 'on ' + V.fmt.date(e.meet, 'short') : 'done'}. Score ${e.score} — release the offer letter with a 7-day validity.` };
      case 'Offer': return e.offerBy && e.offerBy < today ? { label: 'Extend offer 3 days', icon: 'clock', text: `Offer lapsed on ${V.fmt.date(e.offerBy, 'short')}. Extend once and call ${nm} before releasing the seat to the waitlist.` } : e.nudged === today ? { label: 'Mark fee paid', icon: 'rupee', text: 'Payment link sent today. Mark fee paid once the receipt comes through.' } : { label: 'Send fee link', icon: 'rupee', text: `Offer valid till ${V.fmt.date(e.offerBy || today, 'short')}. Send the UPI fee link and a reminder.` };
      case 'Fee paid': return { label: 'Convert to student', icon: 'user-plus', text: `Fee received. Create the student record, allot section and issue the ID card.` };
      case 'Admitted': return { label: 'Open student profile', icon: 'user', text: 'Admitted and on rolls.' };
      default: return { label: 'Re-open enquiry', icon: 'refresh', text: `Lost at ${e.lostFrom || 'Enquiry'} — ${e.lostReason || 'no reason recorded'}.` };
    }
  }

  function pushLog(e, t, d) { e.log = [{ at: Date.now(), t, d: d || '' }].concat(e.log || []).slice(0, 12); }
  function touch(e) { e.last = todayIso(); }

  /** Record an outgoing message in Communication history when that module is loaded. */
  function sendOut(o) {
    if (typeof V.sendMessage === 'function') {
      try { return V.sendMessage(Object.assign({ channels: ['WhatsApp'], kind: 'Automation' }, o)); } catch (err) { console.warn(err); }
    }
    return null;
  }

  /* ---------------------------------------------------------------- seeds */
  function seedEnquiries() {
    const r = V.seeded(41027);
    const out = [];
    const stageW = [['Enquiry', 24], ['Campus visit', 17], ['Registered', 15], ['Interaction', 11], ['Offer', 9], ['Fee paid', 7], ['Admitted', 5], ['Lost', 9]];
    const newStudents = [];
    V.schools().forEach((sc) => {
      const owners = V.db.where('staff', (s) => s.schoolId === sc.id && (s.role === 'Admin Officer' || s.role === 'Counsellor')).map((s) => s.name);
      const kids = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active');
      const gw = GRADE_W[sc.id] || GRADE_W.std;
      const count = sc.id === 'lko' ? r.int(54, 60) : sc.id === 'ddn' ? r.int(46, 52) : r.int(60, 68);
      const list = [];
      for (let i = 0; i < count; i++) {
        const grade = r.weighted(gw);
        const stage = r.weighted(stageW);
        const k = stage === 'Lost' ? r.int(0, 3) : sidx(stage);
        const gender = r.chance(0.5) ? 'F' : 'M';
        const cfirst = r.pick(gender === 'F' ? V.names.girls : V.names.boys);
        let sib = null; let surname, parent, rel, phone, email, area, km;
        if (kids.length && r.chance(0.12)) {
          const s = r.pick(kids);
          sib = { id: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section) };
          surname = s.name.split(' ').slice(-1)[0];
          rel = r.chance(0.55) ? 'Mother' : 'Father';
          parent = (rel === 'Mother' ? s.mother : s.father) || `${r.pick(V.names.women)} ${surname}`;
          phone = s.phone; email = s.email; area = s.area || r.pick(sc.areas); km = Math.round(r.float(0.8, 6) * 10) / 10;
        } else {
          surname = r.pick(V.names.surnames);
          rel = r.chance(0.55) ? 'Mother' : 'Father';
          const pf = r.pick(rel === 'Mother' ? V.names.women : V.names.men);
          parent = `${pf} ${surname}`;
          phone = r.pick(['98', '99', '97', '96', '93', '88', '87', '81', '70', '78']) + r.digits(8);
          email = `${pf.toLowerCase()}.${surname.toLowerCase().replace(/[^a-z]/g, '')}${r.int(1, 99)}@${r.pick(['gmail.com', 'yahoo.co.in', 'outlook.com', 'rediffmail.com'])}`;
          area = r.pick(sc.areas);
          const ai = sc.areas.indexOf(area);
          km = Math.round((0.8 + ai * 0.85 + r.float(0, 2.4)) * 10) / 10;
        }
        const b = band(grade);
        const latest = new Date(SY - b.min, 2, 31); const earliest = new Date(SY - b.max, 3, 1);
        let dob = V.addDays(earliest, r.int(0, V.daysBetween(earliest, latest)));
        if (V.gradeIndex(grade) <= 3 && r.chance(0.05)) dob = V.addDays(latest, r.int(25, 110));
        const ageDays = V.clamp(r.int(1, 12) + k * r.int(5, 11) + (k ? r.int(0, 8) : 0), 1, 118);
        const created = V.addDays(V.today, -ageDays);
        const last = stage === 'Enquiry' && r.chance(0.5) ? created : V.addDays(created, Math.round(ageDays * r.float(0.5, 1)));
        const docs = {};
        const need = needDocs(grade).map(([key]) => key);
        DOCS.forEach(([key]) => { docs[key] = need.includes(key) ? (k >= 5 ? !(key === 'tc' && r.chance(0.4)) : k >= 2 ? r.chance(0.6 + k * 0.07) : r.chance(0.1)) : null; });
        const e = {
          id: `enq-${sc.id}-${String(i + 1).padStart(3, '0')}`, schoolId: sc.id,
          child: `${cfirst} ${surname}`, gender, dob: V.iso(dob), grade, parent, rel, phone, email, area, km,
          source: sib ? (r.chance(0.6) ? 'Referral' : r.pick(SOURCES)) : r.weighted([['Website', 30], ['Walk-in', 18], ['Referral', 14], ['Search ads', 16], ['Social', 13], ['School fair', 9]]),
          stage, score: 0, owner: owners.length ? r.pick(owners) : 'Admissions desk',
          createdAt: V.iso(created), last: V.iso(last), due: isOpenStage(stage) ? V.iso(V.addDays(V.today, r.weighted([[-4, 1], [-2, 1], [-1, 2], [0, 3], [1, 5], [2, 4], [3, 4], [4, 3], [5, 2], [6, 2], [8, 2]]))) : null,
          nextAction: '', notes: r.chance(0.42) ? r.pick(NOTES) : '', docs, sibling: sib, eng: V.clamp(r.int(0, 4) + Math.round(k * 1.4), 0, 12),
        };
        const gi = V.gradeIndex(grade);
        if (gi >= V.gradeIndex('1')) e.prev = r.pick(PREV); else if (gi >= 1) e.prev = r.pick(PLAY);
        if (grade === '11') e.stream = r.pick(['Science (PCM)', 'Science (PCB)', 'Commerce', 'Humanities']);
        if (stage === 'Campus visit') e.visit = V.iso(V.addDays(V.today, r.int(-6, 4)));
        if (stage === 'Interaction') e.meet = V.iso(V.addDays(V.today, r.int(-2, 6)));
        if (stage === 'Offer') e.offerBy = V.iso(V.addDays(V.today, r.int(-3, 8)));
        if (stage === 'Lost') { e.lostFrom = STAGES[k]; e.lostReason = r.pick(LOST_REASONS); }
        if (k >= 2 && r.chance(0.5)) e.ai = { at: V.iso(V.addDays(V.today, -r.int(0, 5))), issues: [] };
        if (stage === 'Admitted') {
          const st = makeStudent(e, { section: null, bus: r.chance(0.55), seededIdx: i, seqAdd: newStudents.filter((x) => x.schoolId === sc.id).length, at: last });
          newStudents.push(st); e.studentId = st.id;
        }
        list.push(e);
      }
      // one duplicate per campus: the same family filled the web form twice
      const orig = list.find((e) => e.stage === 'Enquiry' && !e.sibling) || list[0];
      list.push(Object.assign({}, orig, { id: `enq-${sc.id}-${String(count + 1).padStart(3, '0')}`, source: 'Website', createdAt: V.iso(V.addDays(V.today, -1)), last: V.iso(V.addDays(V.today, -1)), notes: '', docs: Object.assign({}, orig.docs), eng: 1, due: todayIso() }));
      out.push(...list);
    });
    out.forEach((e) => { if (e.ai) e.ai.issues = aiIssues(e); rescore(e); });
    V.db.set('enquiries', out);
    if (newStudents.length) V.db.set('students', newStudents.concat(V.db.all('students')));
  }
  function isOpenStage(st) { return st !== 'Admitted' && st !== 'Lost'; }

  /** Build a student record from an enquiry — same shape as core studentForm(). */
  function makeStudent(e, o, extra) {
    o = Object.assign({}, o, extra);
    const sc = V.schoolOf(e.schoolId);
    const section = o.section || suggestSection(e.schoolId, e.grade);
    const routes = V.db.where('routes', (r) => r.schoolId === e.schoolId);
    const route = o.bus ? (routes.find((r) => r.stops.some((x) => x.name === e.area)) || routes[0] || null) : null;
    const seq = V.db.where('students', (x) => x.schoolId === e.schoolId).length + 1 + (o.seqAdd || 0);
    const roll = V.studentsOf(e.schoolId, e.grade, section).length + 1;
    const rte = !!o.rte;
    const surname = e.child.split(' ').slice(-1)[0];
    const pr = V.seeded(V.hash(e.id + '|other'));
    let father = e.rel === 'Father' ? e.parent : null, mother = e.rel === 'Mother' ? e.parent : null;
    if (e.sibling) { const s = V.db.get('students', e.sibling.id); if (s) { father = father || s.father; mother = mother || s.mother; } }
    father = father || `${pr.pick(V.names.men)} ${surname}`; mother = mother || `${pr.pick(V.names.women)} ${surname}`;
    let annual = rte ? 0 : Math.round(BASE_FEE[V.gradeBand(e.grade)] * (sc.feeMul || 1) / 500) * 500 + (route ? 38000 : 0);
    if (e.sibling && !rte) annual = Math.round(annual * 0.9 / 500) * 500;
    const q = Math.round(annual / 4);
    const at = o.at ? new Date(o.at) : V.today;
    const boarder = !!(sc.boarding && o.boarder);
    return {
      id: o.seededIdx != null ? `st-${e.schoolId}-e${String(o.seededIdx).padStart(3, '0')}` : `st-${e.schoolId}-n${Date.now().toString(36)}`,
      schoolId: e.schoolId, admNo: `${sc.code}/${V.today.getFullYear()}/${String(seq).padStart(4, '0')}`,
      name: e.child, first: first(e.child), gender: e.gender, dob: e.dob, grade: e.grade, section, roll,
      stream: e.grade === '11' || e.grade === '12' ? (e.stream || 'Science (PCM)') : null, house: V.HOUSES[seq % 4],
      father, mother, phone: e.phone, email: e.email, address: `${e.area || ''}, ${sc.city}`, area: e.area,
      route: route && !boarder ? route.id : null, stop: route && !boarder ? e.area : null, boarder,
      blood: o.blood || '', allergies: o.allergies || '', category: rte ? (o.cat || 'EWS') : (o.category || 'General'), rte,
      aadhaar: 'XXXX XXXX ' + String(1000 + (V.hash(e.id) % 8999)), apaar: '', pen: '', consent: true,
      admitted: V.iso(at), status: 'Active', att: 100, score: 70, trend: 0, risk: 8, today: 'P', inTime: '07:45',
      fee: { annual, paid: rte ? 0 : q, due: rte ? 0 : q, overdueDays: 0, concession: rte ? 'RTE (100%)' : e.sibling ? 'Sibling (10%)' : null, lastPaid: rte ? null : V.iso(at) },
      fromEnquiry: e.id,
    };
  }
  function suggestSection(sid, grade) {
    const sc = V.schoolOf(sid); const secs = 'ABCDE'.slice(0, sc.sections).split('');
    return V.sortBy(secs, (s) => V.studentsOf(sid, grade, s).length, 1)[0] || 'A';
  }

  /* ------------------------------------------------------- stage actions */
  const commit = () => { V.save(); V.emit('db', { name: 'enquiries' }); };
  function nextWorkDay(n) { let d = V.addDays(V.today, n || 1); while (d.getDay() === 0) d = V.addDays(d, 1); return d; }
  const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
  const HI_DOCS = { birthCert: 'जन्म प्रमाण पत्र', photo: 'फ़ोटो', aadhaar: 'आधार / APAAR', tc: 'ट्रांसफ़र सर्टिफ़िकेट', reportCard: 'पिछला रिपोर्ट कार्ड' };
  const gradeHi = (g) => (g === 'Nursery' ? 'नर्सरी' : g === 'LKG' || g === 'UKG' ? g : `कक्षा ${g}`);

  function setStage(e, st, why) {
    const from = e.stage;
    if (st === from) return false;
    if (st === 'Admitted') { convert(e); return false; }
    e.stage = st; touch(e); e.nudged = null; e.eng = Math.min(12, (e.eng || 0) + 1);
    if (st === 'Campus visit') e.visit = V.iso(nextWorkDay(1));
    if (st === 'Interaction') e.meet = V.iso(nextWorkDay(3));
    if (st === 'Offer') e.offerBy = V.iso(V.addDays(V.today, 7));
    if (st === 'Lost') { e.lostFrom = from === 'Lost' ? 'Enquiry' : from; e.lostReason = why || 'Marked lost by counsellor'; e.due = null; }
    else { e.due = V.iso(V.addDays(V.today, st === 'Offer' ? 3 : 2)); if (from === 'Lost') { e.lostReason = null; } }
    pushLog(e, `${from} → ${st}`, why);
    rescore(e); commit();
    V.log(`Admissions: ${e.child} (${gradeLabel(e.grade)}) moved ${from} → ${st}`, { module: MOD, schoolId: e.schoolId });
    if (st === 'Fee paid') V.notify({ title: 'Admission fee received', text: `${e.child} · ${gradeLabel(e.grade)} · ${V.schoolName(e.schoolId, true)}`, tone: 'good', icon: 'user-plus', href: 'admissions', schoolId: e.schoolId });
    return true;
  }

  /** Run the next best action for an enquiry. Returns toast text. */
  function doNba(e, after) {
    const today = todayIso(); const sc = V.schoolOf(e.schoolId);
    const done = (msg) => { V.toast(msg, { tone: 'ai' }); after ? after() : V.refresh(); };
    switch (e.stage) {
      case 'Enquiry': {
        setStage(e, 'Campus visit', 'Tour booked by Vidyora AI');
        sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Campus tour confirmation', text: draft(e, 'en').replace(/\s+/g, ' ') });
        return done(`Campus tour booked for **${V.fmt.date(e.visit, 'day')}, 10:30 am** · WhatsApp confirmation sent to ${first(e.parent)}`);
      }
      case 'Campus visit':
        if (e.nudged === today) { setStage(e, 'Registered', 'Form + ₹1,500 registration fee received'); return done(`**${e.child}** marked registered`); }
        e.nudged = today; touch(e); e.due = V.iso(V.addDays(V.today, 2)); e.eng = Math.min(12, (e.eng || 0) + 1); pushLog(e, 'Registration link sent', 'WhatsApp + e-mail'); rescore(e); commit();
        sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Registration link', text: draft(e, 'en') });
        V.log(`Admissions: registration link sent to ${e.parent} for ${e.child}`, { module: MOD, schoolId: e.schoolId });
        return done(`Registration link sent to **${first(e.parent)}** on WhatsApp and e-mail`);
      case 'Registered': {
        const ds = docStats(e);
        if (ds.have < ds.need && e.nudged !== today) {
          e.nudged = today; touch(e); e.due = V.iso(V.addDays(V.today, 2)); pushLog(e, 'Document checklist sent', ds.missing.join(', ')); rescore(e); commit();
          sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Pending documents', text: draft(e, 'en') });
          V.log(`Admissions: requested ${ds.missing.length} pending document(s) for ${e.child}`, { module: MOD, schoolId: e.schoolId });
          return done(`Checklist for **${ds.missing.length} document${ds.missing.length > 1 ? 's' : ''}** sent to ${first(e.parent)}`);
        }
        setStage(e, 'Interaction', V.gradeIndex(e.grade) <= 2 ? 'Orientation meeting booked' : 'Interaction booked');
        return done(`${V.gradeIndex(e.grade) <= 2 ? 'Orientation' : 'Interaction'} booked for **${V.fmt.date(e.meet, 'day')}, 11:00 am**`);
      }
      case 'Interaction':
        setStage(e, 'Offer', 'Offer released with 7-day validity');
        sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Offer of admission', text: draft(e, 'en') });
        V.toast(`Offer released to **${e.child}** · valid till ${V.fmt.date(e.offerBy, 'short')}`, { tone: 'good', action: { label: 'Print letter', run: () => printOffer(e) } });
        return after ? after() : V.refresh();
      case 'Offer':
        if (e.offerBy && e.offerBy < today) { e.offerBy = V.iso(V.addDays(V.today, 3)); touch(e); pushLog(e, 'Offer extended by 3 days'); rescore(e); commit(); V.log(`Admissions: offer for ${e.child} extended to ${e.offerBy}`, { module: MOD, schoolId: e.schoolId }); return done(`Offer extended to **${V.fmt.date(e.offerBy, 'day')}**`); }
        if (e.nudged === today) { setStage(e, 'Fee paid', `Admission fee received (${V.fmt.inr(admFee(sc))} + Q4)`); return done(`**${e.child}** — fee paid. Convert to student next`); }
        e.nudged = today; touch(e); pushLog(e, 'UPI fee link sent'); rescore(e); commit();
        sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Admission fee link', text: draft(e, 'en') });
        V.log(`Admissions: fee link sent to ${e.parent}`, { module: MOD, schoolId: e.schoolId });
        return done(`UPI fee link sent to **${first(e.parent)}**`);
      case 'Fee paid': return convert(e, after);
      case 'Admitted': if (e.studentId && V.openStudent) V.openStudent(e.studentId); return null;
      default: setStage(e, e.lostFrom || 'Enquiry', 'Re-opened'); return done(`**${e.child}** re-opened at ${e.stage}`);
    }
  }
  const admFee = (sc) => Math.round(25000 * (sc.feeMul || 1) / 500) * 500;

  /** Convert an enquiry into a student record (opens a short confirmation form). */
  function convert(e, after) {
    const sc = V.schoolOf(e.schoolId);
    if (!sc.grades.includes(e.grade)) { V.toast(`${sc.short} does not run ${gradeLabel(e.grade)}`, { tone: 'warn' }); return; }
    const secs = 'ABCDE'.slice(0, sc.sections).split('');
    const sug = suggestSection(e.schoolId, e.grade);
    const routes = V.db.where('routes', (r) => r.schoolId === e.schoolId);
    const onRoute = routes.find((r) => r.stops.some((x) => x.name === e.area));
    const annual = Math.round(BASE_FEE[V.gradeBand(e.grade)] * (sc.feeMul || 1) / 500) * 500;
    const fields = [
      { key: 'section', label: 'Section', type: 'select', options: secs.map((s) => ({ value: s, label: `Section ${s} · ${V.studentsOf(e.schoolId, e.grade, s).length} students` })), required: true, aliases: ['section'], hint: `AI suggests ${sug} — smallest section` },
      { key: 'category', label: 'Category', type: 'select', options: ['General', 'OBC', 'SC', 'ST', 'EWS'], aliases: ['category'] },
      { key: 'blood', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'], aliases: ['blood group', 'blood'] },
      { key: 'allergies', label: 'Allergies / medical', placeholder: 'None', aliases: ['allergy', 'allergies', 'medical'] },
      { key: 'bus', label: 'School transport', type: 'checkbox', text: onRoute ? `Route ${onRoute.no} stops at ${e.area}` : 'Needs bus', aliases: ['bus', 'transport', 'van'] },
      sc.boarding ? { key: 'boarder', label: 'Boarding', type: 'checkbox', text: 'Residential (hostel)', aliases: ['boarding', 'hostel', 'boarder'] } : null,
      { type: 'section', key: 'p1', label: 'Admission fee' },
      { key: 'amount', label: 'Amount received (₹)', type: 'number', aliases: ['amount', 'paid', 'rupees'], hint: `Admission ${V.fmt.inr(admFee(sc))} + Q4 instalment ${V.fmt.inr(Math.round(annual / 4))}` },
      { key: 'mode', label: 'Mode', type: 'select', options: ['UPI', 'Net banking', 'Card', 'Cheque', 'Cash', 'Demand draft'], aliases: ['mode', 'by', 'via', 'through'] },
      { key: 'ref', label: 'Reference', placeholder: 'UTR / cheque no.', aliases: ['reference', 'utr', 'ref'] },
    ].filter(Boolean);
    V.ui.form({
      title: `Admit ${V.esc(e.child)}`, sub: `${gradeLabel(e.grade)} · ${sc.name}, ${sc.campus} — creates the student record, roll number and fee ledger`,
      voiceSample: 'section B, needs bus, blood group B+, paid 64,000 by UPI reference 4471 2290', size: 'lg',
      values: { section: sug, category: 'General', bus: !!onRoute && e.km > 1.5, boarder: false, amount: admFee(sc) + Math.round(annual / 4), mode: 'UPI' },
      fields, submitLabel: 'Admit student', submitIcon: 'user-plus',
      onSubmit: (v) => {
        const seq = 0;
        const st = makeStudent(e, { section: v.section, bus: v.bus, boarder: v.boarder, category: v.category, blood: v.blood, allergies: v.allergies, seqAdd: seq });
        V.db.add('students', st);
        const amt = Math.round(+v.amount || 0);
        let p = null;
        if (amt > 0) {
          const n = new Date();
          p = V.db.add('payments', { schoolId: e.schoolId, studentId: st.id, name: st.name, cls: V.fmt.cls(st.grade, st.section), amount: amt, mode: v.mode || 'UPI', ref: v.ref || '', at: n.getTime(), head: 'Admission fee + Q4 instalment', receipt: `${sc.code}/R/${String(V.today.getFullYear()).slice(2)}/${Math.floor(10000 + Math.random() * 89999)}`, channel: ['Cash', 'Cheque', 'Demand draft'].includes(v.mode) ? 'Counter' : 'Online' });
        }
        const from = e.stage;
        e.stage = 'Admitted'; e.studentId = st.id; e.due = null; touch(e); pushLog(e, `${from} → Admitted`, `${st.admNo} · ${V.fmt.cls(st.grade, st.section)}`); rescore(e); commit();
        V.log(`Admitted ${st.name} to ${V.fmt.cls(st.grade, st.section)} (${st.admNo}) from enquiry ${refNo(e)}`, { module: MOD, schoolId: e.schoolId });
        V.notify({ title: 'New admission confirmed', text: `${st.name} · ${V.fmt.cls(st.grade, st.section)} · ${sc.short}`, tone: 'good', icon: 'user-plus', href: 'students', schoolId: e.schoolId });
        V.toast(`**${st.name}** admitted to ${V.fmt.cls(st.grade, st.section)} · ${st.admNo}${p ? ' · receipt ' + p.receipt : ''}`, { tone: 'good', action: { label: 'Open profile', run: () => V.openStudent && V.openStudent(st.id) } });
        after ? after() : V.refresh();
      },
    });
  }

  function printOffer(e) {
    const sc = V.schoolOf(e.schoolId);
    const annual = Math.round(BASE_FEE[V.gradeBand(e.grade)] * (sc.feeMul || 1) / 500) * 500;
    V.ui.print(`Offer letter — ${e.child}`, `<div class="doc">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid ${sc.color};padding-bottom:12px"><div><h2>${V.esc(sc.name)}</h2><div style="color:#666">${V.esc(sc.campus)}, ${V.esc(sc.city)} · CBSE Affiliation ${V.esc(sc.affiliation)}</div></div><div style="text-align:right;color:#666">${refNo(e)}<br>${V.fmt.date(V.today)}</div></div>
      <p style="margin-top:22px">Dear ${V.esc(e.parent)},</p>
      <p>We are pleased to offer <b>${V.esc(e.child)}</b> provisional admission to <b>${gradeLabel(e.grade)}</b> for the academic session <b>${NEXT_SESSION}</b>.</p>
      <table style="margin:16px 0"><tr><th>Admission fee (one-time)</th><td>${V.fmt.inr(admFee(sc))}</td></tr><tr><th>Annual tuition fee</th><td>${V.fmt.inr(annual)} (payable quarterly)</td></tr><tr><th>Offer valid till</th><td>${V.fmt.date(e.offerBy || V.iso(V.addDays(V.today, 7)), 'long')}</td></tr></table>
      <p>Admission is subject to verification of the birth certificate${V.gradeIndex(e.grade) >= V.gradeIndex('2') ? ', transfer certificate and last report card' : ''} and the age criteria (${band(e.grade).min}+ years as on 31 March ${SY}).</p>
      <p style="margin-top:40px">Admissions Office<br>${V.esc(sc.principal)}, Principal</p></div>`);
    V.log(`Printed offer letter for ${e.child}`, { module: MOD, schoolId: e.schoolId });
  }

  /* ------------------------------------------------------ message drafts */
  function draft(e, lang) {
    const sc = V.schoolOf(e.schoolId); const p = first(e.parent); const c = first(e.child); const ref = refNo(e).replace(/\//g, '-');
    const owner = first(e.owner);
    const vd = e.visit ? V.parseISO(e.visit) : nextWorkDay(1); const md = e.meet ? V.parseISO(e.meet) : nextWorkDay(3);
    const ds = docStats(e);
    const hi = lang === 'hi';
    switch (e.stage) {
      case 'Enquiry': return hi
        ? `नमस्ते ${p} जी! ${sc.name}, ${sc.campus} में रुचि दिखाने के लिए धन्यवाद। हम ${c} को अपना कैंपस दिखाना चाहेंगे — टूर सोमवार से शनिवार, सुबह 9:30 से 12:30 तक होते हैं। क्या मैं ${HI_DAYS[vd.getDay()]} सुबह 10:30 बजे का समय बुक कर दूँ? — ${owner}, एडमिशन टीम`
        : `Namaste ${p}! Thank you for your interest in ${sc.name}, ${sc.campus}. We'd love to show ${c} around — campus tours run Monday to Saturday, 9:30 am to 12:30 pm. Shall I book ${EN_DAYS[vd.getDay()]}, ${vd.getDate()} ${V.MONTHS[vd.getMonth()]} at 10:30 am for you? — ${owner}, Admissions`;
      case 'Campus visit': return hi
        ? `नमस्ते ${p} जी, कैंपस पर आपसे और ${c} से मिलकर बहुत अच्छा लगा। ${gradeHi(e.grade)} (${NEXT_SESSION}) के लिए रजिस्ट्रेशन लिंक: aranya.edu.in/apply/${ref} — रजिस्ट्रेशन शुल्क ₹1,500 है और फ़ॉर्म भरने में लगभग 10 मिनट लगते हैं।`
        : `Hi ${p}, it was lovely meeting you and ${c} on campus. Here is the registration link for ${gradeLabel(e.grade)} (${NEXT_SESSION}): aranya.edu.in/apply/${ref}. The registration fee is ₹1,500 and the form takes about 10 minutes.`;
      case 'Registered': return ds.missing.length
        ? (hi ? `नमस्ते ${p} जी, ${c} का रजिस्ट्रेशन करने के लिए धन्यवाद। आगे बढ़ने के लिए हमें ये दस्तावेज़ चाहिए: ${ds.missingKeys.map((k) => HI_DOCS[k]).join(', ')}। यहाँ अपलोड करें: aranya.edu.in/docs/${ref}`
          : `Hi ${p}, thank you for registering ${c}. To move ahead we still need: ${ds.missing.join(', ')}. You can upload them here: aranya.edu.in/docs/${ref}`)
        : (hi ? `नमस्ते ${p} जी, ${c} के सभी दस्तावेज़ मिल गए हैं। हम आपको ${HI_DAYS[md.getDay()]}, ${md.getDate()} ${V.MONTHS[md.getMonth()]} को सुबह 11 बजे ${V.gradeIndex(e.grade) <= 2 ? 'ओरिएंटेशन मीटिंग' : 'एक छोटी बातचीत'} के लिए आमंत्रित करना चाहते हैं।`
          : `Hi ${p}, all of ${c}'s documents are in. We'd like to invite you for ${V.gradeIndex(e.grade) <= 2 ? 'a short orientation meeting' : 'a short parent interaction'} on ${V.fmt.date(md, 'day')} at 11:00 am.`);
      case 'Interaction': case 'Offer': {
        const by = V.fmt.date(e.offerBy || V.iso(V.addDays(V.today, 7)), 'day');
        return hi ? `बधाई हो ${p} जी! ${NEXT_SESSION} के लिए ${c} को ${gradeHi(e.grade)} में सीट देते हुए हमें ख़ुशी है। कृपया ${by} तक एडमिशन शुल्क जमा करके पुष्टि करें: aranya.edu.in/pay/${ref}`
          : `Congratulations, ${p}! We're happy to offer ${c} a seat in ${gradeLabel(e.grade)} for ${NEXT_SESSION}. Please confirm by paying the admission fee by ${by}: aranya.edu.in/pay/${ref}`;
      }
      case 'Fee paid': case 'Admitted': return hi
        ? `आरण्य परिवार में आपका स्वागत है, ${p} जी! ${c} का एडमिशन पक्का हो गया है। ओरिएंटेशन की जानकारी और यूनिफ़ॉर्म सूची जल्द भेजी जाएगी।`
        : `Welcome to the Aranya family, ${p}! ${c}'s admission is confirmed. Orientation details and the uniform list will follow this week.`;
      default: return hi
        ? `नमस्ते ${p} जी, ${NEXT_SESSION} के लिए ${gradeHi(e.grade)} में अभी कुछ सीटें उपलब्ध हैं। अगर आप दोबारा देखना चाहें तो इस शनिवार हमें आपका स्वागत करने में ख़ुशी होगी।`
        : `Hi ${p}, we still have a few seats in ${gradeLabel(e.grade)} for ${NEXT_SESSION}. If you'd like another look, we'd be glad to host you this Saturday.`;
    }
  }

  /* ---------------------------------------------------------- automations */
  const AUTO_DEF = [
    { id: 'visit', icon: 'send', name: 'Post-visit WhatsApp follow-up', rule: 'Campus tour done, no registration within 24 h → registration link on WhatsApp', match: (e, t) => e.stage === 'Campus visit' && e.visit && e.visit < t && e.nudged !== t },
    { id: 'incomplete', icon: 'file', name: 'Incomplete form reminder', rule: 'Registered with documents pending → checklist reminder every 48 h, at most 3 times', match: (e, t) => e.stage === 'Registered' && docStats(e).have < docStats(e).need && e.nudged !== t },
    { id: 'offer', icon: 'clock', name: 'Offer expiry nudge', rule: 'Offer expiring within 2 days → fee link to parent + call task for the counsellor', match: (e, t) => e.stage === 'Offer' && e.offerBy && V.daysBetween(V.today, V.parseISO(e.offerBy)) <= 2 && e.nudged !== t },
    { id: 'cold', icon: 'refresh', name: 'Cold lead re-engagement', rule: 'Open lead, no touch for 14+ days, AI score 40+ → Saturday open-house invite', match: (e, t) => isOpen(e) && idle(e) >= 14 && e.score >= 40 && e.nudged !== t },
  ];
  const autoState = () => V.kv('admAuto', () => ({
    visit: { on: true, last: V.at(7, 0), effect: '9 links sent · 4 registrations since' },
    incomplete: { on: true, last: V.at(8, 30), effect: '14 reminders · 6 uploads received' },
    offer: { on: true, last: V.at(18, 0, -1), effect: '5 nudges · 2 fees paid' },
    cold: { on: false, last: V.at(10, 0, -6), effect: '21 invites · 3 tours booked' },
  }));
  function runAuto(id, quiet) {
    const def = AUTO_DEF.find((a) => a.id === id); const st = autoState(); const t = todayIso();
    const hits = enq((e) => def.match(e, t));
    hits.forEach((e) => { e.nudged = t; touch(e); e.eng = Math.min(12, (e.eng || 0) + 1); if (id === 'offer') e.due = t; pushLog(e, `Automation · ${def.name}`, 'Sent on WhatsApp'); rescore(e); });
    st[id].last = Date.now(); st[id].effect = hits.length ? `${hits.length} ${hits.length === 1 ? 'family' : 'families'} messaged just now` : 'Ran — nothing matched';
    V.kvSet('admAuto', st); commit();
    if (hits.length) sendOut({ audience: { label: `${def.name} · ${hits.length} families` }, count: hits.length, schoolId: V.isGroup() ? null : V.state.ui.school, title: def.name, text: id === 'cold' ? `We still have a few seats for ${NEXT_SESSION}. Join our open house this Saturday, 10 am – 1 pm.` : id === 'offer' ? 'Your offer of admission expires soon. Pay securely here to confirm the seat.' : id === 'visit' ? 'Thank you for visiting! Here is your registration link.' : 'A few documents are still pending — upload them here.' });
    V.log(`Automation “${def.name}” run manually — ${hits.length} matched`, { module: MOD });
    if (!quiet) V.toast(hits.length ? `**${def.name}** · ${hits.length} ${hits.length === 1 ? 'family' : 'families'} messaged` : `**${def.name}** ran — nothing to send right now`, { tone: hits.length ? 'good' : 'info' });
    return hits.length;
  }
  function autoPanel() {
    const st = autoState(); const t = todayIso();
    return V.ui.panel({ title: 'Automations', sub: 'Rules run every morning at 7:00 am; run any of them now', flush: true, body: `<div class="list">${AUTO_DEF.map((a) => {
      const s = st[a.id] || {}; const n = enq((e) => a.match(e, t)).length;
      return `<div class="li"><span class="ico ${s.on ? 'ai' : ''}">${V.icon(a.icon, 17)}</span><div class="t"><b>${a.name}</b><small>${a.rule}</small></div>
        <div class="adm-auto-m"><b>${n ? V.plural(n, 'match', 'matches') + ' now' : 'Nothing pending'}</b><small>Last run ${V.fmt.rel(s.last)} · ${V.esc(s.effect || '')}</small></div>
        ${V.ui.btn('Run now', { kind: 'line', size: 'xs', icon: 'play', act: 'auto-run', id: a.id })}${V.ui.toggle(!!s.on, 'auto-tog', a.id)}</div>`;
    }).join('')}</div>` });
  }
  const autoActs = {
    'auto-run': (el) => { runAuto(el.dataset.id); V.refresh(); },
    'auto-tog': (el) => { const st = autoState(); const s = st[el.dataset.id]; s.on = !s.on; V.kvSet('admAuto', st); const def = AUTO_DEF.find((a) => a.id === el.dataset.id); V.log(`Automation “${def.name}” turned ${s.on ? 'on' : 'off'}`, { module: MOD }); V.toast(`**${def.name}** ${s.on ? 'enabled' : 'paused'}`, { tone: s.on ? 'good' : 'warn' }); V.refresh(); },
  };

  /* ---------------------------------------------------------------- page */
  const TABS = [{ id: 'pipeline', label: 'Pipeline' }, { id: 'enquiries', label: 'Enquiries' }, { id: 'funnel', label: 'Funnel & seats' }, { id: 'rte', label: 'RTE lottery' }, { id: 'verification', label: 'Verification' }];
  const needsVerify = (e) => sidx(e.stage) >= 2 && sidx(e.stage) <= 5 && (docStats(e).have < docStats(e).need || !e.ai || (e.ai.issues || []).length > 0 || !ageCheck(e).ok);
  const kbExpand = {};

  function render(root, ctx) {
    const tab = TABS.some((t) => t.id === ctx.sub) ? ctx.sub : 'pipeline';
    const list = enq(); list.forEach(rescore);
    const open = list.filter(isOpen);
    const counts = { enquiries: open.length, verification: list.filter(needsVerify).length, rte: V.db.scope('rteApps').length || null };
    const pg = V.ui.page(root, {
      title: 'Admissions <b>pipeline</b>',
      sub: [`Intake ${NEXT_SESSION}`, `age as on 31 Mar ${SY}`],
      tabs: TABS.map((t) => Object.assign({}, t, { count: counts[t.id] })), tab,
      actions: [{ label: 'Automations', icon: 'workflow', kind: 'soft', onClick: () => V.go('admissions/pipeline?a=1') }, { label: 'New enquiry', icon: 'plus', onClick: () => V.newEnquiry() }],
    });
    V.bind(pg.body, Object.assign({
      'enq-open': (el) => openEnquiry(el.dataset.id),
      'nba-do': (el) => { const e = V.db.get('enquiries', el.dataset.id); if (e) doNba(e); },
    }, autoActs));
    ({ pipeline: tabPipeline, enquiries: tabEnquiries, funnel: tabFunnel, rte: tabRte, verification: tabVerify })[tab](pg, list, ctx);
  }

  /* ------------------------------------------------------------ pipeline */
  function card(e) {
    const a = ageAt(e.dob, V.today); const late = e.due && e.due < todayIso();
    return `<div class="adm-kc-t"><b>${V.esc(e.child)}</b><span class="adm-sc ${scoreTone(e.score)}" data-tip="AI lead score">${e.score}</span></div>
      <div class="adm-kc-m">${gradeLabel(e.grade)} · ${a.y} y · ${V.esc(e.area)}${V.isGroup() ? ' · ' + V.esc(V.schoolName(e.schoolId, true)) : ''}${e.sibling ? ' · <span class="adm-sibt">sibling</span>' : ''}</div>
      <div class="adm-kc-f"><span class="adm-src">${V.icon(SRC_ICON[e.source] || 'globe', 13)}${V.esc(e.source)}</span><span class="${late ? 'adm-late' : ''}">${e.stage === 'Admitted' ? 'On rolls' : e.due ? dueLabel(e.due) : ''}</span></div>`;
  }
  const dueLabel = (d) => { const n = V.daysBetween(V.today, V.parseISO(d)); return n === 0 ? 'Due today' : n < 0 ? `${-n} d overdue` : n === 1 ? 'Tomorrow' : `In ${n} d`; };

  function weeklyBySource(list, weeks) {
    return SOURCES.map((s) => Array.from({ length: weeks }, (_, i) => { const to = V.addDays(V.today, -7 * (weeks - 1 - i)); const from = V.addDays(to, -7); return list.filter((e) => e.source === s && V.parseISO(e.createdAt) > from && V.parseISO(e.createdAt) <= to).length; }));
  }

  function tabPipeline(pg, list, ctx) {
    const t = todayIso(); const open = list.filter(isOpen);
    const bySrc = weeklyBySource(list, 8);
    const weekly = bySrc[0].map((_, i) => bySrc.reduce((s, a) => s + a[i], 0));
    const confirmed = list.filter((e) => e.stage === 'Fee paid' || e.stage === 'Admitted').length;
    const tours = list.filter((e) => e.stage === 'Campus visit');
    const due = open.filter((e) => e.due && e.due <= t);
    const conv = list.length ? Math.round((confirmed / list.length) * 1000) / 10 : 0;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Open enquiries', value: open.length, delta: `+${weekly[7]} this week`, tone: 'good', spark: weekly, icon: 'user-plus' },
      { label: 'Campus tours', value: tours.length, sub: `${tours.filter((e) => e.visit >= t).length} upcoming · ${tours.filter((e) => e.visit < t).length} to follow up`, icon: 'door' },
      { label: 'Confirmed', value: confirmed, sub: 'fee paid or admitted', icon: 'check-circle' },
      { label: 'Enquiry → admission', value: Math.round(conv), suffix: '%', sub: 'season to date', icon: 'trending-up' },
      { label: 'Follow-ups due', value: due.length, sub: due.length ? `${due.filter((e) => e.due < t).length} overdue` : 'all caught up', tone: due.length ? 'bad' : 'good', href: 'admissions/enquiries?focus=due', icon: 'clock' },
    ])}
    <div class="adm-kb mt" id="adm-kb"></div>
    <div class="grid g-21 mt">
      ${V.ui.panel({ title: 'Follow-ups due', sub: 'Ranked by AI lead score — one click runs the next best action', flush: true, right: V.ui.btn('All enquiries', { kind: 'ghost', size: 'sm', icon: 'arrow-right', act: 'go-enq' }), body: `<div class="list" id="adm-fu"></div>` })}
      ${V.ui.panel({ title: 'New enquiries by week', sub: 'Last 8 weeks, by source', body: '<div class="chart" id="adm-wk"></div>' })}
    </div>
    <div class="mt" id="adm-auto">${autoPanel()}</div>`;

    // insight strip
    const hot = open.filter((e) => e.score >= 65 && idle(e) >= 5);
    const expiring = open.filter((e) => e.stage === 'Offer' && e.offerBy && V.daysBetween(V.today, V.parseISO(e.offerBy)) <= 2 && e.nudged !== t);
    const dups = findDuplicates(list);
    const srcConv = SOURCES.map((s) => { const a = V.db.all('enquiries').filter((e) => e.source === s); return { s, n: a.length, c: a.filter((e) => sidx(e.stage) >= 5).length }; }).filter((x) => x.n >= 8).map((x) => Object.assign(x, { r: x.c / x.n }));
    const best = V.sortBy(srcConv, (x) => -x.r)[0]; const worst = V.sortBy(srcConv, (x) => x.r)[0];
    const ins = [];
    if (hot.length) ins.push({ tone: 'warn', text: `**${hot.length} high-score ${hot.length === 1 ? 'family has' : 'families have'}** not heard from us in 5+ days — ${hot.slice(0, 2).map((e) => `${(e.child)} (${e.score})`).join(', ')}. Warm leads cool fast.`, action: { label: 'Send personal follow-ups', icon: 'send', run: async () => { hot.forEach((e) => { e.nudged = t; touch(e); e.eng = Math.min(12, (e.eng || 0) + 1); pushLog(e, 'Personal follow-up sent by AI', 'WhatsApp'); rescore(e); }); commit(); sendOut({ audience: { label: `${hot.length} high-score enquiries` }, count: hot.length, schoolId: V.isGroup() ? null : V.state.ui.school, title: 'Personal follow-up', text: `Hi! Just checking in on your admission enquiry for ${NEXT_SESSION} — happy to answer questions or book a tour this week.` }); V.log(`AI follow-ups sent to ${hot.length} high-score enquiries`, { module: MOD }); setTimeout(V.refresh, 400); return `${hot.length} personalised WhatsApp follow-ups sent`; } }, secondary: { label: 'View', go: 'admissions/enquiries?focus=hot' } });
    if (expiring.length) ins.push({ tone: 'bad', text: `**${expiring.length} ${expiring.length === 1 ? 'offer expires' : 'offers expire'}** within 2 days without the fee — seats go to the waitlist after that.`, action: { label: 'Nudge with fee link', icon: 'rupee', run: async () => { expiring.forEach((e) => { e.nudged = t; touch(e); pushLog(e, 'Fee link nudge', 'Offer expiring'); rescore(e); }); commit(); sendOut({ audience: { label: `${expiring.length} offer holders` }, count: expiring.length, schoolId: V.isGroup() ? null : V.state.ui.school, title: 'Offer expiring', text: 'Your offer of admission expires soon. Pay securely here to confirm the seat.' }); V.log(`Fee-link nudges sent to ${expiring.length} offer holders`, { module: MOD }); setTimeout(V.refresh, 400); return `Fee links sent to ${expiring.length} ${expiring.length === 1 ? 'family' : 'families'}`; } } });
    if (dups.length) ins.push({ tone: 'info', text: `**${dups.length} duplicate ${dups.length === 1 ? 'enquiry' : 'enquiries'}** — same mobile and class filled twice (e.g. ${(dups[0].keep.child)}). Merging keeps the richer record.`, action: { label: 'Merge duplicates', icon: 'layers', run: async () => { dups.forEach((d) => { pushLog(d.keep, 'Merged duplicate enquiry', refNo(d.drop)); d.keep.eng = Math.min(12, (d.keep.eng || 0) + 1); V.db.remove('enquiries', d.drop.id); }); V.log(`Merged ${dups.length} duplicate enquiries`, { module: MOD }); setTimeout(V.refresh, 400); return `${dups.length} duplicates merged`; } } });
    if (best && worst && best.s !== worst.s && ins.length < 4) {
      const fams = new Set(V.db.scope('students', (s) => s.status === 'Active').map((s) => s.phone)).size;
      const rk = V.kv('admReferral', null);
      if (!rk || rk.at < V.at(0, 0, -6)) ins.push({ tone: 'good', text: `Group-wide, **${best.s.toLowerCase()}** leads confirm at **${Math.round(best.r * 100)}%** vs ${Math.round(worst.r * 100)}% for ${worst.s.toLowerCase()}. A sibling-and-friends referral drive is the cheapest next seat.`, action: { label: 'Launch referral drive', icon: 'megaphone', run: async () => { V.kvSet('admReferral', { at: Date.now(), n: fams }); sendOut({ audience: { label: 'All current parents' }, channels: ['WhatsApp', 'App push'], count: fams, kind: 'Campaign', schoolId: V.isGroup() ? null : V.state.ui.school, title: 'Refer a family', text: `Know a family looking for a school for ${NEXT_SESSION}? Refer them — siblings get 10% off tuition and priority tours.` }); V.log(`Referral drive launched to ${fams} parent families`, { module: MOD }); return `Referral drive sent to ${V.fmt.num(fams)} families on WhatsApp + app`; } } });
    }
    V.ai.strip(pg.ai, ins.slice(0, 4));

    // kanban
    const LIM = V.isGroup() ? 5 : 7;
    const byStage = {}; STAGES.forEach((s) => { byStage[s] = V.sortBy(list.filter((e) => e.stage === s), (e) => (s === 'Admitted' ? e.last : String(100 - e.score).padStart(3, '0')), s === 'Admitted' ? -1 : 1); });
    const items = []; STAGES.forEach((s) => items.push(...byStage[s].slice(0, kbExpand[s] ? 60 : LIM)));
    const kbEl = pg.body.querySelector('#adm-kb');
    V.ui.kanban(kbEl, {
      columns: STAGES.map((id) => ({ id, label: id })), items, colOf: (e) => e.stage, card,
      onMove: (e, col) => {
        const from = e.stage;
        if (setStage(e, col, 'Moved on the board')) V.toast(`**${e.child}** → ${col}`, { tone: 'good', action: { label: 'Undo', run: () => { setStage(e, from, 'Undo'); V.refresh(); } } });
        setTimeout(V.refresh, 0);
      },
      onOpen: (e) => openEnquiry(e.id),
    });
    V.$$('.kb-col', kbEl).forEach((col) => {
      const s = col.dataset.col; const total = byStage[s].length; const shown = Math.min(total, kbExpand[s] ? 60 : LIM);
      const h = col.querySelector('.kb-h span'); if (h) h.textContent = total > shown ? `${shown} of ${total}` : String(total);
      if (total > LIM) col.insertAdjacentHTML('beforeend', `<button type="button" class="adm-more" data-act="kb-more" data-v="${V.esc(s)}">${kbExpand[s] ? 'Show fewer' : `Show ${total - shown} more`}</button>`);
      if (!total) col.insertAdjacentHTML('beforeend', `<div class="adm-kb-empty">Drop a card here</div>`);
    });

    // follow-ups
    const fu = V.sortBy(open.filter((e) => e.due && e.due <= V.iso(V.addDays(V.today, 1))), (e) => -e.score).slice(0, 7);
    pg.body.querySelector('#adm-fu').innerHTML = fu.length ? fu.map((e) => { const n = nba(e); return `<div class="li clk" data-act="enq-open" data-id="${e.id}"><span class="adm-sc ${scoreTone(e.score)}">${e.score}</span><div class="t"><b>${V.esc(e.child)} <span class="muted" style="font-weight:450">· ${gradeLabel(e.grade)} · ${e.stage}</span></b><small>${V.esc(n.text)}</small></div><span class="adm-due ${e.due < t ? 'adm-late' : ''}">${dueLabel(e.due)}</span>${V.ui.btn(n.label, { kind: 'ai', size: 'xs', icon: n.icon, act: 'nba-do', id: e.id })}</div>`; }).join('') : V.ui.empty('No follow-ups due — the pipeline is up to date', 'check-circle');
    V.chart.bar(pg.body.querySelector('#adm-wk'), { labels: Array.from({ length: 8 }, (_, i) => V.fmt.date(V.addDays(V.today, -7 * (7 - i)), 'short')), series: SOURCES.map((s, i) => ({ name: s, values: bySrc[i], color: V.chart.color(i) })), stacked: true, height: 236 });

    V.bind(pg.body, {
      'kb-more': (el) => { kbExpand[el.dataset.v] = !kbExpand[el.dataset.v]; V.refresh(); },
      'go-enq': () => V.go('admissions/enquiries'),
    });
    if (ctx.query && ctx.query.a) setTimeout(() => { const a = pg.body.querySelector('#adm-auto'); if (a) { a.scrollIntoView({ behavior: 'smooth', block: 'center' }); a.classList.add('adm-flash'); } }, 120);
  }

  function findDuplicates(list) {
    const seen = {}; const out = [];
    V.sortBy(list, (e) => e.createdAt, 1).forEach((e) => {
      const k = `${e.schoolId}|${e.phone}|${e.grade}|${first(e.child)}`;
      if (seen[k]) { const keep = sidx(seen[k].stage) >= sidx(e.stage) ? seen[k] : e; out.push({ keep, drop: keep === e ? seen[k] : e }); } else seen[k] = e;
    });
    return out;
  }

  /* --------------------------------------------------------------- drawer */
  function timelineOf(e) {
    const items = []; const c = V.parseISO(e.createdAt);
    items.push({ ts: c.getTime() + 9 * 36e5, time: V.fmt.date(c, 'short'), title: `Enquiry via ${e.source}`, text: `${e.parent} (${e.rel || 'Parent'}) asked about ${gradeLabel(e.grade)}${e.notes ? ' — ' + e.notes : ''}` });
    const reached = e.stage === 'Lost' ? sidx(e.lostFrom || 'Enquiry') : sidx(e.stage);
    const logged = new Set((e.log || []).map((l) => l.t.split(' → ')[1]).filter(Boolean));
    const lastD = V.parseISO(e.last || e.createdAt); const span = Math.max(1, V.daysBetween(c, lastD));
    for (let i = 1; i <= reached; i++) {
      if (logged.has(STAGES[i])) continue;
      const d = V.addDays(c, Math.round((span * i) / Math.max(1, reached)));
      items.push({ ts: d.getTime() + (10 + i) * 36e5, time: V.fmt.date(d, 'short'), title: STAGE_EVENT[STAGES[i]], text: i === 1 ? `Tour with ${first(e.owner)}` : i === 2 ? 'Online form · ₹1,500 via UPI' : '', tone: 'good' });
    }
    (e.log || []).forEach((l) => items.push({ ts: l.at, time: V.fmt.dt(l.at), title: l.t, text: l.d }));
    if (e.stage === 'Lost' && !(e.log || []).some((l) => /Lost/.test(l.t))) items.push({ ts: lastD.getTime() + 20 * 36e5, time: V.fmt.date(lastD, 'short'), title: 'Marked lost', text: e.lostReason, tone: 'bad' });
    return V.sortBy(items, (x) => x.ts, -1);
  }

  function openEnquiry(id, tab) {
    const e = V.db.get('enquiries', id);
    if (!e) { V.toast('That enquiry no longer exists', { tone: 'warn' }); return; }
    let cur = tab || 'overview'; let lang = V.state.ui.lang === 'hi' ? 'hi' : 'en';
    const sc = V.schoolOf(e.schoolId);
    const d = V.ui.drawer({ title: V.esc(e.child), sub: `${refNo(e)} · ${gradeLabel(e.grade)} · ${V.esc(sc.short)} · ${NEXT_SESSION}`, head: V.ui.avatar(e.child, { size: 44 }), size: 'wide', body: '<div class="adm-d"></div>' });
    const host = d.body.querySelector('.adm-d');
    const after = () => { if (d.el.isConnected) draw(); V.refresh(); };

    function body() {
      const ds = docStats(e); const ac = ageCheck(e);
      if (cur === 'timeline') return V.ui.timeline(timelineOf(e));
      if (cur === 'docs') {
        const issues = (e.ai && e.ai.issues) || [];
        return `<div class="row between"><div><b>${ds.have} of ${ds.need} documents received</b><div class="muted" style="font-size:12.5px">${V.gradeIndex(e.grade) >= V.gradeIndex('2') ? 'TC and last report card needed from Class 2 upward' : 'Birth certificate, photo and Aadhaar / APAAR for entry classes'}</div></div>${V.ui.btn(e.ai ? 'Re-run AI check' : 'Run AI document check', { kind: 'ai', size: 'sm', icon: 'scan', act: 'd-aicheck' })}</div>
          <div class="list mt adm-docs">${needDocs(e.grade).map(([k, l]) => { const iss = issues.filter((x) => x.k === k); const has = !!(e.docs || {})[k];
            return `<div class="li"><span class="ico ${has ? (iss.length ? 'warn' : 'good') : ''}">${V.icon(has ? (iss.length ? 'alert' : 'check') : 'upload', 16)}</span><div class="t"><b>${l}</b><small>${has ? (iss.length ? V.esc(iss[0].t) : e.ai ? 'Received · AI verified' : 'Received · not yet checked') : 'Pending upload'}</small></div>${iss.length ? V.ui.btn('Request re-upload', { kind: 'line', size: 'xs', icon: 'send', act: 'd-reup', attrs: `data-v="${k}"` }) : ''}${V.ui.btn(has ? 'Mark pending' : 'Mark received', { kind: has ? 'ghost' : 'soft', size: 'xs', act: 'd-doc', attrs: `data-v="${k}"` })}</div>`; }).join('')}
            <div class="li"><span class="ico ${ac.ok ? 'good' : 'bad'}">${V.icon('cap', 16)}</span><div class="t"><b>Age criteria · ${gradeLabel(e.grade)}</b><small>${ac.text} · rule ${ac.rule} years</small></div>${V.ui.badge(ac.short, ac.ok ? 'good' : 'bad')}</div></div>
          <div class="adm-aiout mt" id="adm-aiout">${e.ai ? aiResultHtml(e) : ''}</div>`;
      }
      if (cur === 'score') {
        const parts = scoreParts(e); const prob = Math.round(V.clamp(e.score * 0.86 + 4, 3, 96));
        const sim = enq((x) => x.source === e.source && V.gradeBand(x.grade) === V.gradeBand(e.grade)).length;
        return `<div class="row gap-s" style="align-items:center;gap:18px">${V.chart.ring(e.score / 100, { size: 92, stroke: 9, label: String(e.score), fs: 22, color: `var(--${scoreTone(e.score)})` })}<div><div class="big-num" style="font-size:28px">${prob}%</div><div class="muted">likely to join, from ${V.plural(sim, 'similar family', 'similar families')} this season (${e.source.toLowerCase()}, ${V.gradeBand(e.grade).toLowerCase()})</div></div></div>
          <div class="adm-parts mt">${parts.map(([l, v]) => `<div class="adm-part"><span>${V.esc(l)}</span><div class="adm-pbar ${v < 0 ? 'neg' : ''}"><i style="width:${Math.min(100, (Math.abs(v) / 32) * 100)}%"></i></div><b class="${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : ''}${v}</b></div>`).join('')}<div class="adm-part base"><span>Base score</span><div></div><b>28</b></div></div>
          <p class="muted mt" style="font-size:12.5px">The score updates on every touch. It weighs what has historically predicted joining at Aranya campuses — referral and sibling families, distance, speed of follow-up and completeness of documents.</p>`;
      }
      if (cur === 'message') {
        return `<div class="row between"><div class="row gap-s">${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिंदी' }], lang, 'd-lang')}<span class="muted" style="font-size:12.5px">WhatsApp · to ${V.esc(e.parent)} · ${V.fmt.phone(e.phone)}</span></div>${V.ui.btn('Rewrite', { kind: 'ghost', size: 'sm', icon: 'refresh', act: 'd-regen' })}</div>
          <div class="adm-msg mt" contenteditable="true" spellcheck="false" lang="${lang}"></div>
          <div class="row between mt"><span class="muted" style="font-size:12px">Written by Vidyora AI from the enquiry stage — edit before sending</span>${V.ui.btn('Send on WhatsApp', { kind: 'primary', size: 'sm', icon: 'send', act: 'd-send' })}</div>`;
      }
      const rows = [
        ['Child', `${V.esc(e.child)} · ${e.gender === 'F' ? 'Girl' : 'Boy'}`],
        ['Date of birth', `${V.fmt.date(e.dob)} ${V.ui.badge(ac.ok ? `${ac.a.y} y ${ac.a.m} m · age OK` : `${ac.short} · ${ac.a.y} y ${ac.a.m} m`, ac.ok ? 'good' : 'bad')}`],
        ['Applying for', `${gradeLabel(e.grade)}${e.stream ? ' · ' + V.esc(e.stream) : ''} · ${NEXT_SESSION}`],
        ['Parent', `${V.esc(e.parent)} <span class="muted">(${V.esc(e.rel || 'Parent')})</span>`],
        ['Mobile', V.fmt.phone(e.phone)], ['E-mail', V.esc(e.email || '—')],
        ['Lives in', `${V.esc(e.area)} · ${e.km} km from campus`],
        ['Source', `${V.icon(SRC_ICON[e.source] || 'globe', 14)} ${V.esc(e.source)}`],
        ['Counsellor', `${V.esc(e.owner)} <button type="button" class="adm-link" data-act="d-owner">Reassign</button>`],
        ['Enquired', `${V.fmt.date(e.createdAt)} · last touch ${idle(e) === 0 ? 'today' : V.plural(idle(e), 'day') + ' ago'}`],
        e.due && isOpen(e) ? ['Next follow-up', `${V.fmt.date(e.due, 'day')} · ${dueLabel(e.due)}`] : null,
        e.prev ? ['Current school', V.esc(e.prev)] : null,
        e.sibling ? ['Sibling', `<button type="button" class="adm-link" data-act="d-sib">${V.esc(e.sibling.name)} · ${V.esc(e.sibling.cls)}</button>`] : null,
        e.studentId ? ['Student record', `<button type="button" class="adm-link" data-act="d-student">Open profile</button>`] : null,
        e.stage === 'Lost' ? ['Lost', `${V.esc(e.lostReason || '')} <span class="muted">(at ${V.esc(e.lostFrom || 'Enquiry')})</span>`] : null,
      ];
      return `${V.ui.kv(rows)}<div class="f mt"><label for="adm-note">Counsellor notes</label><textarea class="txt" id="adm-note" rows="2" placeholder="Add a note — e.g. prefers afternoon calls">${V.esc(e.notes || '')}</textarea></div><div class="row mt-s" style="justify-content:flex-end">${V.ui.btn('Save note', { kind: 'soft', size: 'sm', icon: 'check', act: 'd-note' })}</div>`;
    }

    function draw() {
      rescore(e);
      const n = nba(e); const si = e.stage === 'Lost' ? sidx(e.lostFrom || 'Enquiry') : sidx(e.stage); const ds = docStats(e);
      host.innerHTML = `
        <div class="row between" style="gap:12px;flex-wrap:wrap"><div class="row gap-s">${V.ui.badge(e.stage, e.stage === 'Lost' ? 'bad' : e.stage === 'Admitted' ? 'good' : 'info')}<span class="adm-sc ${scoreTone(e.score)}" data-tip="AI lead score">${e.score}</span>${e.sibling ? '<span class="adm-sib">Sibling</span>' : ''}</div>
          <div class="row gap-s">${V.ui.btn('Call', { kind: 'line', size: 'sm', icon: 'phone', act: 'd-call' })}${sidx(e.stage) >= 4 ? V.ui.btn('Offer letter', { kind: 'line', size: 'sm', icon: 'printer', act: 'd-print' }) : ''}${isOpen(e) ? V.ui.btn('Mark lost', { kind: 'ghost', size: 'sm', act: 'd-lost' }) : ''}</div></div>
        <div class="adm-steps mt">${STAGES.map((s, i) => `<button type="button" class="adm-step ${e.stage === 'Lost' ? (i <= si ? 'lost' : '') : i < si ? 'done' : i === si ? 'on' : ''}" data-act="d-stage" data-v="${s}" data-tip="${e.stage === s ? 'Current stage' : 'Move to ' + s}"><i></i><span>${s}</span></button>`).join('')}</div>
        <div class="adm-nba mt"><span class="orb sm"></span><div class="t"><small>Next best action</small><b>${n.label}</b><p>${V.esc(n.text)}</p></div>${e.stage === 'Admitted' && !e.studentId ? '' : V.ui.btn(e.stage === 'Admitted' ? 'Open profile' : 'Do it for me', { kind: 'ai', size: 'sm', icon: e.stage === 'Admitted' ? 'user' : 'sparkles', act: 'd-nba' })}</div>
        <div class="mt">${V.ui.seg([{ id: 'overview', label: 'Overview' }, { id: 'timeline', label: 'Timeline' }, { id: 'docs', label: `Documents ${ds.have}/${ds.need}` }, { id: 'score', label: 'AI score' }, { id: 'message', label: 'Message' }], cur, 'd-tab')}</div>
        <div class="mt">${body()}</div>`;
      if (cur === 'message') typeDraft();
    }
    async function typeDraft() {
      const box = host.querySelector('.adm-msg'); if (!box) return;
      box.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      await V.ai.think(280, 560);
      if (!box.isConnected) return;
      await V.ai.typewrite(box, V.esc(draft(e, lang)));
    }

    V.bind(d.el, {
      'd-tab': (el) => { cur = el.dataset.v; draw(); },
      'd-lang': (el) => { lang = el.dataset.v; draw(); },
      'd-regen': () => typeDraft(),
      'd-nba': () => doNba(e, after),
      'd-stage': (el) => { const st = el.dataset.v; if (st === e.stage) return; if (st === 'Admitted') { convert(e, after); return; } const from = e.stage; if (setStage(e, st, 'Changed in profile')) V.toast(`**${e.child}** → ${st}`, { tone: 'good', action: { label: 'Undo', run: () => { setStage(e, from, 'Undo'); after(); } } }); after(); },
      'd-lost': (el) => V.ui.menu(el, [{ header: 'Reason' }].concat(LOST_REASONS.map((r) => ({ label: r, icon: 'x-circle', run: () => { setStage(e, 'Lost', r); V.toast(`**${e.child}** marked lost — ${r.toLowerCase()}`, { tone: 'warn', action: { label: 'Undo', run: () => { setStage(e, e.lostFrom || 'Enquiry', 'Undo'); after(); } } }); after(); } })))),
      'd-owner': (el) => { const owners = V.db.where('staff', (s) => s.schoolId === e.schoolId && (s.role === 'Admin Officer' || s.role === 'Counsellor')); V.ui.menu(el, owners.map((s) => ({ label: s.name, sub: `${s.role} · ${enq((x) => x.owner === s.name && isOpen(x)).length} open`, on: s.name === e.owner, run: () => { e.owner = s.name; pushLog(e, `Reassigned to ${s.name}`); commit(); V.log(`Enquiry ${refNo(e)} reassigned to ${s.name}`, { module: MOD, schoolId: e.schoolId }); V.toast(`Assigned to **${s.name}**`, { tone: 'good' }); after(); } }))); },
      'd-note': () => { const ta = host.querySelector('#adm-note'); e.notes = ta ? ta.value.trim().slice(0, 240) : e.notes; pushLog(e, 'Note updated', e.notes); commit(); V.log(`Note added to enquiry ${refNo(e)}`, { module: MOD, schoolId: e.schoolId }); V.toast('Note saved', { tone: 'good' }); draw(); },
      'd-call': () => { touch(e); e.eng = Math.min(12, (e.eng || 0) + 2); pushLog(e, `Called ${first(e.parent)}`, `${V.fmt.phone(e.phone)} · 3 min · interested`); rescore(e); commit(); V.log(`Logged call with ${e.parent}`, { module: MOD, schoolId: e.schoolId }); V.toast(`Call logged · score now **${e.score}**`, { tone: 'good' }); after(); },
      'd-print': () => printOffer(e),
      'd-sib': () => e.sibling && V.openStudent && V.openStudent(e.sibling.id),
      'd-student': () => e.studentId && V.openStudent && V.openStudent(e.studentId),
      'd-doc': (el) => { const k = el.dataset.v; e.docs = e.docs || {}; e.docs[k] = !e.docs[k]; if (!e.docs[k] && e.ai) e.ai.issues = (e.ai.issues || []).filter((x) => x.k !== k); touch(e); pushLog(e, `${DOCS.find((x) => x[0] === k)[1]} ${e.docs[k] ? 'received' : 'marked pending'}`); rescore(e); commit(); V.log(`${DOCS.find((x) => x[0] === k)[1]} ${e.docs[k] ? 'received' : 'marked pending'} for ${e.child}`, { module: MOD, schoolId: e.schoolId }); V.toast(`${DOCS.find((x) => x[0] === k)[1]} ${e.docs[k] ? 'received' : 'marked pending'}`, { tone: 'good' }); after(); },
      'd-reup': (el) => { requestReupload(e, el.dataset.v); after(); },
      'd-aicheck': async (el) => { await runAiCheck(e, host.querySelector('#adm-aiout'), el); draw(); V.refresh(); },
      'd-send': () => { const box = host.querySelector('.adm-msg'); const text = box ? box.innerText.trim() : ''; if (!text) { V.toast('Write a message first', { tone: 'warn' }); return; } sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: `Admissions · ${e.child}`, text, lang }); touch(e); e.eng = Math.min(12, (e.eng || 0) + 1); pushLog(e, 'WhatsApp sent', text.slice(0, 90)); rescore(e); commit(); V.log(`WhatsApp sent to ${e.parent} about ${e.child}`, { module: MOD, schoolId: e.schoolId }); V.toast(`Sent on WhatsApp to **${first(e.parent)}**`, { tone: 'good' }); V.refresh(); },
    });
    draw();
    return d;
  }

  function aiResultHtml(e) {
    const iss = (e.ai && e.ai.issues) || [];
    return `<div class="adm-aibox"><div class="row gap-s"><span class="orb sm"></span><b>AI document check</b><span class="muted" style="font-size:12px">· ${e.ai && e.ai.at ? V.fmt.date(e.ai.at, 'short') : 'just now'}</span></div>
      ${iss.length ? `<div class="list mt-s">${iss.map((x) => `<div class="li"><span class="ico warn">${V.icon('alert', 15)}</span><div class="t"><b>${V.esc(x.t)}</b><small>${V.esc(x.fix)}</small></div></div>`).join('')}</div>` : `<p class="mt-s ink2">All received documents match the form — names, date of birth, photo and Aadhaar masking look right.</p>`}</div>`;
  }
  async function runAiCheck(e, out, btn) {
    if (btn) { btn.classList.add('busy'); btn.innerHTML = `${V.icon('refresh', 14)}<span>Reading documents…</span>`; }
    if (out) out.innerHTML = `<div class="adm-aibox"><div class="row gap-s"><span class="orb sm"></span><b>Reading ${docStats(e).have} documents</b><span class="dots"><i></i><i></i><i></i></span></div></div>`;
    await V.ai.think(700, 1100);
    e.ai = { at: todayIso(), issues: aiIssues(e) };
    pushLog(e, 'AI document check', e.ai.issues.length ? `${e.ai.issues.length} issue(s) flagged` : 'All clear'); rescore(e); commit();
    V.log(`AI document check for ${e.child}: ${e.ai.issues.length ? e.ai.issues.length + ' issue(s)' : 'all clear'}`, { module: MOD, schoolId: e.schoolId });
    if (out && out.isConnected) { out.innerHTML = ''; await V.ai.typewrite(out, aiResultHtml(e)); }
    V.toast(e.ai.issues.length ? `AI flagged **${e.ai.issues.length} issue${e.ai.issues.length > 1 ? 's' : ''}** in ${first(e.child)}'s documents` : `${first(e.child)}'s documents are all clear`, { tone: e.ai.issues.length ? 'warn' : 'ai' });
    return e.ai.issues;
  }
  function requestReupload(e, k) {
    const label = k === 'age' ? 'Age proof' : (DOCS.find((x) => x[0] === k) || [k, k])[1];
    if (k !== 'age') { e.docs[k] = false; }
    if (e.ai) e.ai.issues = (e.ai.issues || []).filter((x) => x.k !== k);
    e.nudged = todayIso(); touch(e); pushLog(e, `Re-upload requested · ${label}`); rescore(e); commit();
    sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Document re-upload', text: `Hi ${first(e.parent)}, please re-upload ${label.toLowerCase()} for ${first(e.child)} — the copy we have needs a correction. Upload here: aranya.edu.in/docs/${refNo(e).replace(/\//g, '-')}` });
    V.log(`Requested re-upload of ${label} for ${e.child}`, { module: MOD, schoolId: e.schoolId });
    V.toast(`Re-upload request for **${label.toLowerCase()}** sent to ${first(e.parent)}`, { tone: 'good' });
  }

  /* ----------------------------------------------------------- enquiries */
  const FOCUS = { hot: 'Hot & idle (score 65+, 5 d)', due: 'Due today or overdue', week: 'Created this week', sibling: 'Sibling families', lost: 'Lost' };
  function tabEnquiries(pg, list, ctx) {
    const t = todayIso(); const grp = V.isGroup();
    const open = list.filter(isOpen);
    const lost = list.filter((e) => e.stage === 'Lost');
    const lostWeek = lost.filter((e) => e.last >= V.iso(V.addDays(V.today, -14)));
    const reasons = V.countBy ? V.countBy(lost, (e) => e.lostReason) : {};
    const topReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0];
    const unowned = open.filter((e) => e.owner === 'Admissions desk');
    const ins = [];
    const stale = open.filter((e) => e.stage === 'Enquiry' && idle(e) >= 3);
    if (stale.length) ins.push({ tone: 'warn', text: `**${stale.length} new ${stale.length === 1 ? 'enquiry has' : 'enquiries have'}** had no first call in 3+ days. AI can auto-book tours for the ones with a preferred slot in their web form.`, action: { label: 'Auto-book tours', icon: 'calendar', run: async () => { const pick = stale.filter((e) => e.source === 'Website' || e.source === 'Search ads' || e.score >= 45); pick.forEach((e) => { setStage(e, 'Campus visit', 'Tour auto-booked from web-form slot'); }); sendOut({ audience: { label: `${pick.length} new enquiries` }, count: pick.length, schoolId: grp ? null : V.state.ui.school, title: 'Campus tour confirmation', text: 'Your campus tour is booked. Reply 1 to confirm or 2 to pick another slot.' }); V.log(`AI auto-booked ${pick.length} campus tours`, { module: MOD }); setTimeout(V.refresh, 400); return `${pick.length} tours booked and confirmed on WhatsApp`; } }, secondary: { label: 'Show them', run: () => api.setFilter('focus', 'due') } });
    if (topReason && lost.length) ins.push({ tone: 'info', text: `Top loss reason this season: **${(topReason[0].toLowerCase())}** (${topReason[1]} of ${lost.length}). ${lostWeek.length} lost in the last 14 days could still be won back.`, action: { label: 'Send win-back offer', icon: 'refresh', run: async () => { lostWeek.forEach((e) => { e.nudged = t; touch(e); pushLog(e, 'Win-back message sent'); }); commit(); sendOut({ audience: { label: `${lostWeek.length} recently lost families` }, count: lostWeek.length, schoolId: grp ? null : V.state.ui.school, title: 'Win-back', text: `We still have a few seats for ${NEXT_SESSION}. Join our open house this Saturday — the registration fee is waived for you.` }); V.log(`Win-back message sent to ${lostWeek.length} lost enquiries`, { module: MOD }); return `Win-back offer sent to ${lostWeek.length} ${lostWeek.length === 1 ? 'family' : 'families'}`; } } });
    if (unowned.length) ins.push({ tone: 'warn', text: `**${unowned.length} open ${unowned.length === 1 ? 'enquiry has' : 'enquiries have'}** no counsellor. AI balances them by current load.`, action: { label: 'Auto-assign', icon: 'users', run: async () => { autoAssign(unowned); return `${unowned.length} enquiries assigned`; } } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `<div class="panel"><div class="panel-b" id="adm-tbl"></div></div>`;
    const cols = [
      { key: 'child', label: 'Child', sort: true, render: (e) => V.ui.who(e.child, `${gradeLabel(e.grade)} · ${ageAt(e.dob, V.today).y} y${grp ? ' · ' + V.schoolName(e.schoolId, true) : ''}${e.sibling ? ' · sibling' : ''}`) },
      { key: 'parent', label: 'Parent', sort: true, render: (e) => `<div class="adm-nw">${V.esc(e.parent)}</div><small class="muted adm-nw">${V.fmt.phone(e.phone)}</small>` },
      { key: 'source', label: 'Source', sort: true, render: (e) => `<span class="adm-src">${V.icon(SRC_ICON[e.source] || 'globe', 13)}${V.esc(e.source)}</span>` },
      { key: 'stage', label: 'Stage', sort: (e) => (e.stage === 'Lost' ? 9 : sidx(e.stage)), render: (e) => V.ui.badge(e.stage, e.stage === 'Lost' ? 'bad' : e.stage === 'Admitted' ? 'good' : sidx(e.stage) >= 4 ? 'brand' : 'neutral') },
      { key: 'score', label: 'Score', sort: true, align: 'c', render: (e) => `<span class="adm-sc ${scoreTone(e.score)}">${e.score}</span>` },
      { key: 'due', label: 'Next best action', sort: (e) => e.due || '9999', render: (e) => (isOpen(e) || e.stage === 'Lost' ? `${V.ui.btn(nba(e).label, { kind: 'ai', size: 'xs', icon: nba(e).icon, attrs: 'data-ract="nba"' })}<small class="adm-nw ${e.due && e.due < t ? 'adm-late' : 'muted'}" style="display:block;margin-top:4px">${e.stage === 'Lost' ? V.esc(e.lostReason || '') : e.due ? dueLabel(e.due) + ' · ' + V.esc(first(e.owner)) : V.esc(first(e.owner))}</small>` : V.ui.btn('Student profile', { kind: 'ghost', size: 'xs', icon: 'user', attrs: 'data-ract="nba"' })) },
      { key: 'act', label: '', w0: true, render: () => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'more', attrs: 'data-ract="more"', tip: 'More' }) },
    ].filter(Boolean);
    const api = V.ui.table(pg.body.querySelector('#adm-tbl'), {
      rows: list, columns: cols, pageSize: 12, searchKeys: ['child', 'parent', 'phone', 'area', 'email', (e) => refNo(e)], search: 'Search child, parent, mobile, area…',
      initialSort: { key: 'score', dir: -1 },
      filters: [
        { key: 'focus', label: 'Focus', options: Object.entries(FOCUS).map(([value, label]) => ({ value, label })), test: (e, v) => (v === 'hot' ? isOpen(e) && e.score >= 65 && idle(e) >= 5 : v === 'due' ? isOpen(e) && e.due && e.due <= t : v === 'week' ? e.createdAt > V.iso(V.addDays(V.today, -7)) : v === 'sibling' ? !!e.sibling : e.stage === 'Lost') },
        { key: 'stage', label: 'Stage', options: STAGES.concat('Lost') },
        { key: 'source', label: 'Source', options: SOURCES },
        { key: 'grade', label: 'Class', options: V.GRADES.filter((g) => list.some((e) => e.grade === g)).map((g) => ({ value: g, label: gradeLabel(g) })) },
        grp ? { key: 'schoolId', label: 'Campus', options: V.schools().map((s) => ({ value: s.id, label: s.short })) } : { key: 'owner', label: 'Counsellor' },
      ],
      toolbarRight: V.ui.btn('Speak an enquiry', { kind: 'ai', size: 'sm', icon: 'mic', act: 'enq-voice' }) + V.ui.btn('New enquiry', { kind: 'primary', size: 'sm', icon: 'plus', act: 'enq-new' }),
      onRow: (e) => openEnquiry(e.id),
      selectable: true,
      bulk: [
        { label: 'WhatsApp follow-up', icon: 'send', run: (rows, a) => { const r = rows.filter(isOpen); r.forEach((e) => { e.nudged = t; touch(e); e.eng = Math.min(12, (e.eng || 0) + 1); pushLog(e, 'Bulk follow-up sent'); rescore(e); }); commit(); sendOut({ audience: { label: `${r.length} selected enquiries` }, count: r.length, schoolId: grp ? null : V.state.ui.school, title: 'Admissions follow-up', text: `Hi! Following up on your admission enquiry for ${NEXT_SESSION}. Reply with a good time to talk, or book a tour here: aranya.edu.in/tour` }); V.log(`Bulk WhatsApp follow-up to ${r.length} enquiries`, { module: MOD }); V.toast(`Follow-up sent to **${r.length}** ${r.length === 1 ? 'family' : 'families'}`, { tone: 'good' }); a.clearSel(); a.setRows(enq()); } },
        { label: 'Auto-assign', icon: 'users', run: (rows, a) => { autoAssign(rows.filter(isOpen)); a.clearSel(); a.setRows(enq()); } },
        { label: 'Mark lost', icon: 'x-circle', run: (rows, a) => { const r = rows.filter(isOpen); r.forEach((e) => setStage(e, 'Lost', 'Bulk-closed: no response')); V.toast(`${r.length} enquiries marked lost`, { tone: 'warn' }); a.clearSel(); a.setRows(enq()); } },
      ],
      actions: {
        nba: (e) => (e.stage === 'Admitted' ? e.studentId && V.openStudent && V.openStudent(e.studentId) : doNba(e)),
        more: (e, el) => V.ui.menu(el, [
          { label: 'Open profile', icon: 'eye', run: () => openEnquiry(e.id) },
          { label: 'Draft WhatsApp', icon: 'message', run: () => openEnquiry(e.id, 'message') },
          { label: 'Check documents', icon: 'scan', run: () => openEnquiry(e.id, 'docs') },
          sidx(e.stage) >= 4 ? { label: 'Print offer letter', icon: 'printer', run: () => printOffer(e) } : null,
          { sep: true },
          isOpen(e) ? { label: 'Mark lost', icon: 'x-circle', tone: 'danger', run: () => { setStage(e, 'Lost', 'No response after follow-ups'); V.toast(`**${e.child}** marked lost`, { tone: 'warn', action: { label: 'Undo', run: () => { setStage(e, e.lostFrom || 'Enquiry', 'Undo'); V.refresh(); } } }); V.refresh(); } } : { label: 'Re-open', icon: 'refresh', run: () => { setStage(e, e.lostFrom || 'Enquiry', 'Re-opened'); V.refresh(); } },
        ].filter(Boolean), { alignRight: true }),
      },
      empty: 'No enquiries match',
    });
    if (ctx.query && ctx.query.focus && FOCUS[ctx.query.focus]) api.setFilter('focus', ctx.query.focus);
    if (ctx.query && ctx.query.q) api.setQuery(ctx.query.q);
    V.bind(pg.body, { 'enq-new': () => V.newEnquiry(), 'enq-voice': () => V.newEnquiry(null, { voice: true }) });
  }

  function autoAssign(rows) {
    const load = {};
    rows.forEach((e) => {
      const owners = V.db.where('staff', (s) => s.schoolId === e.schoolId && (s.role === 'Admin Officer' || s.role === 'Counsellor')).map((s) => s.name);
      if (!owners.length) return;
      owners.forEach((o) => { if (load[o] == null) load[o] = V.db.where('enquiries', (x) => x.owner === o && isOpen(x)).length; });
      const o = V.sortBy(owners, (x) => load[x], 1)[0]; e.owner = o; load[o]++; pushLog(e, `Assigned to ${o}`, 'Load-balanced by AI');
    });
    commit(); V.log(`AI assigned ${rows.length} enquiries to counsellors by load`, { module: MOD });
    V.toast(`**${rows.length}** enquiries assigned by current load`, { tone: 'good' });
  }

  /* ---------------------------------------------- new enquiry + voice parse */
  const NAME_STOP = new Set(['is', 'and', 'who', 'she', 'he', 'aged', 'age', 'wants', 'turns', 'turning', 'years', 'year', 'we', 'for', 'will', 'has', 'the', 'a', 'in', 'of', 'to', 'at', 'from', 'with', 'hai', 'ki', 'ka', 'ko', 'jo', 'abhi', 'just', 'now', 'currently', 'studying', 'going']);
  const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  function nameAfter(text, re) {
    const m = text.match(re); if (!m) return null;
    const words = m[1].split(/\s+/).filter(Boolean); const out = [];
    for (const w of words) { const lw = w.toLowerCase().replace(/[^a-z]/g, ''); if (!lw || NAME_STOP.has(lw) || /\d/.test(w)) break; out.push(titleCase(lw)); if (out.length === 2) break; }
    return out.length ? out.join(' ') : null;
  }
  function parseEnquiry(raw) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim(); const low = text.toLowerCase(); const t = V.ai.norm(text);
    const out = {};
    const camp = V.schools().find((s) => new RegExp(`\\b(${[s.short, s.id === 'ggn' ? 'gurgaon' : '', s.id === 'ddn' ? 'dehra dun' : '', s.city.toLowerCase() === 'new delhi' ? '' : s.city].filter(Boolean).map((x) => x.toLowerCase()).join('|')})\\b`).test(low))
      || V.schools().find((s) => s.areas.some((a) => low.includes(a.toLowerCase()) && a !== s.campus && !/^sector \d+$/i.test(a)));
    if (camp) out.schoolId = camp.id;
    const sc = V.schoolOf(out.schoolId || V.activeSchoolId());
    const child = nameAfter(text, /\b(?:daughter|son|beti|beta|child|kid|bachcha|bachchi)(?:'s name is|\s+is named|\s+named|\s+called|\s+name is)?\s+([A-Za-z][A-Za-z\s]{1,40})/i);
    if (/\b(daughter|beti|girl|she|her|bachchi)\b/.test(low)) out.gender = 'F'; else if (/\b(son|beta|boy|he|his|bachcha)\b/.test(low)) out.gender = 'M';
    const am = t.match(/\b(?:is|aged|age|turns|turning|umar)\s+(\d{1,2})(\s+and a half)?\b/) || t.match(/\b(\d{1,2})(\s+and a half)?\s*(?:years?|yrs?|saal)\b/);
    let age = am ? +am[1] + (am[2] ? 0.5 : 0) : null; if (age != null && (age < 2 || age > 17)) age = null;
    const bm = low.match(/\b(?:born on|born|date of birth|dob)\s+(.{4,24})/);
    const dob = bm ? V.ai.parseDate(bm[1]) : null;
    if (dob) out.dob = dob; else if (age != null) out.dob = V.iso(new Date(V.today.getFullYear() - Math.floor(age), V.today.getMonth() - (age % 1 ? 6 : 0) - 6, 15));
    const pc = V.ai.parseClass(t);
    let grade = pc ? pc.grade : /\b(pre[- ]?nursery|play ?group|nursery)\b/.test(low) ? 'Nursery' : null;
    if (!grade && out.dob) { const fit = sc.grades.find((g) => { const b = band(g); const a = ageAt(out.dob).total; return a >= b.min && a < b.max; }); if (fit) grade = fit; }
    if (grade && sc.grades.includes(grade)) out.grade = grade;
    const parent = nameAfter(text, /\b(?:i am|i'm|im|this is|my name is|mera naam|main)\s+([A-Za-z][A-Za-z\s]{1,40})/i);
    if (parent) {
      const pf = parent.split(' ')[0];
      out.parent = parent.includes(' ') ? parent : parent + (child && child.includes(' ') ? ' ' + child.split(' ')[1] : '');
      out.rel = /\b(mother|mom|mummy|mumma|maa)\b/.test(low) || V.names.women.includes(pf) ? 'Mother' : /\b(father|dad|papa|pita)\b/.test(low) || V.names.men.includes(pf) ? 'Father' : 'Guardian';
    }
    if (child) out.child = child.includes(' ') ? child : child + (out.parent && out.parent.includes(' ') ? ' ' + out.parent.split(' ').slice(-1)[0] : '');
    const ph = text.match(/(?:\+?91[\s-]?)?([6-9](?:[\s-]?\d){9})(?!\d)/); if (ph) out.phone = ph[1].replace(/\D/g, '');
    const em = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (em) out.email = em[0].toLowerCase();
    const area = V.sortBy(sc.areas.filter((a) => low.includes(a.toLowerCase())), (a) => -a.length)[0]; if (area) out.area = area;
    const src = /\b(website|online|web form|google form)\b/.test(low) ? 'Website' : /\b(walk(ed)? in|walk-in|came to (the )?school)\b/.test(low) ? 'Walk-in' : /\b(refer|referred|friend|neighbour|recommended)\b/.test(low) ? 'Referral' : /\b(google ad|ads?|advert|search)\b/.test(low) ? 'Search ads' : /\b(instagram|facebook|social|youtube)\b/.test(low) ? 'Social' : /\b(fair|expo|exhibition)\b/.test(low) ? 'School fair' : null;
    if (src) out.source = src;
    if (/\b(sibling|elder (son|daughter|brother|sister)|already stud(y|ies)|bhai|behen|didi)\b/.test(low)) out.sibling = true;
    return out;
  }

  /** Create an enquiry from form / voice values. Returns {e} or {err}. */
  function createEnquiry(v, quiet) {
    const sc = V.schoolOf(v.schoolId || V.activeSchoolId());
    if (!sc) return { err: 'Pick a campus' };
    if (!v.grade || !sc.grades.includes(v.grade)) return { err: `${sc.short} does not run ${v.grade ? gradeLabel(v.grade) : 'that class'}` };
    if (!v.child || !v.parent) return { err: 'Child and parent names are needed' };
    const phone = String(v.phone || '').replace(/\D/g, '').slice(-10);
    if (phone.length !== 10) return { err: 'Enter a 10-digit mobile number' };
    const b = band(v.grade);
    const dob = v.dob || V.iso(new Date(SY - b.min, 0, 15));
    const max = V.db.where('enquiries', (x) => x.schoolId === sc.id).reduce((mx, x) => Math.max(mx, +((x.id.match(/(\d+)$/) || [0, 0])[1])), 0);
    const owners = V.db.where('staff', (s) => s.schoolId === sc.id && (s.role === 'Admin Officer' || s.role === 'Counsellor')).map((s) => s.name);
    const load = (o2) => V.db.where('enquiries', (x) => x.owner === o2 && isOpen(x)).length;
    const sibS = v.sibling ? V.db.find('students', (s) => s.schoolId === sc.id && s.status === 'Active' && s.phone === phone) : null;
    const ai = Math.max(0, sc.areas.indexOf(v.area));
    const e = {
      id: `enq-${sc.id}-${String(max + 1).padStart(3, '0')}`, schoolId: sc.id, child: titleCase(String(v.child).trim()), gender: v.gender || 'F', dob, grade: v.grade,
      parent: titleCase(String(v.parent).trim()), rel: v.rel || 'Parent', phone, email: v.email || '', area: v.area || sc.areas[0], km: Math.round((0.8 + ai * 0.85 + 1.1) * 10) / 10,
      source: v.source || 'Walk-in', stage: 'Enquiry', score: 0, owner: owners.length ? V.sortBy(owners, load, 1)[0] : 'Admissions desk',
      createdAt: todayIso(), last: todayIso(), due: V.iso(V.addDays(V.today, 1)), nextAction: '', notes: v.notes || '',
      docs: Object.fromEntries(DOCS.map(([k]) => [k, needDocs(v.grade).some((x) => x[0] === k) ? false : null])),
      sibling: sibS ? { id: sibS.id, name: sibS.name, cls: V.fmt.cls(sibS.grade, sibS.section) } : null, eng: 2,
    };
    if (v.sibling && !sibS) e.notes = (e.notes ? e.notes + ' · ' : '') + 'Sibling mentioned — not matched to a student yet';
    rescore(e);
    V.db.add('enquiries', e);
    if (!quiet) sendOut({ audience: { label: `${e.parent} (enquiry)` }, count: 1, schoolId: e.schoolId, title: 'Enquiry acknowledgement', text: `Namaste ${first(e.parent)}! Thank you for enquiring about ${gradeLabel(e.grade)} at ${sc.name}, ${sc.campus}. ${first(e.owner)} from our admissions team will call you within 24 hours.` });
    V.log(`New enquiry: ${e.child} for ${gradeLabel(e.grade)} at ${sc.short} (${e.source})`, { module: MOD, schoolId: e.schoolId });
    return { e };
  }

  V.newEnquiry = (prefill, o) => {
    o = o || {};
    const sid0 = (prefill && prefill.schoolId) || V.activeSchoolId();
    const sc0 = V.schoolOf(sid0);
    const gradeOpts = (sc) => sc.grades.filter((g) => g !== '12').map((g) => ({ value: g, label: gradeLabel(g) }));
    const fields = [
      { type: 'section', key: 's1', label: 'Child' },
      { key: 'child', label: "Child's name", required: true, aliases: ['child name', 'child', 'name'] },
      { key: 'gender', label: 'Gender', type: 'select', options: [{ value: 'F', label: 'Girl' }, { value: 'M', label: 'Boy' }], aliases: ['gender'] },
      { key: 'dob', label: 'Date of birth', type: 'date', aliases: ['date of birth', 'dob', 'born on', 'birthday'], hint: 'If you only know the age, say it — AI estimates the date' },
      { key: 'schoolId', label: 'Campus', type: 'select', options: V.schools().map((s) => ({ value: s.id, label: `${s.short} · ${s.campus}` })), required: true, aliases: ['campus', 'branch', 'school'] },
      { key: 'grade', label: 'Class sought', type: 'select', options: gradeOpts(sc0), required: true, aliases: ['class', 'grade', 'admission in', 'admission for'] },
      { type: 'section', key: 's2', label: 'Parent' },
      { key: 'parent', label: "Parent's name", required: true, aliases: ['parent name', 'parent', 'my name is', 'mera naam'] },
      { key: 'rel', label: 'Relation', type: 'select', options: ['Mother', 'Father', 'Guardian'], aliases: ['relation'] },
      { key: 'phone', label: 'Mobile', type: 'tel', required: true, aliases: ['phone', 'mobile', 'number', 'contact'] },
      { key: 'email', label: 'E-mail', type: 'email', aliases: ['email', 'e-mail', 'mail'] },
      { key: 'area', label: 'Locality', type: 'select', options: sc0.areas, aliases: ['area', 'locality', 'we live in', 'live in', 'rehte hain'] },
      { key: 'source', label: 'Source', type: 'select', options: SOURCES, aliases: ['source', 'heard from', 'came via'] },
      { key: 'sibling', label: 'Sibling', type: 'checkbox', text: 'An elder sibling already studies here', aliases: ['sibling'] },
      { key: 'notes', label: 'Notes', type: 'textarea', aliases: ['note', 'notes', 'remarks'] },
    ];
    const form = V.ui.form({
      title: 'New enquiry', sub: `Intake ${NEXT_SESSION} · age as on 31 Mar ${SY} · AI scores the lead and sends a WhatsApp acknowledgement`,
      voiceSample: 'My daughter Anaya is three, we want Nursery at Gurugram, I am Neha Bansal, 98110 45672, we live in Sushant Lok',
      values: Object.assign({ schoolId: sid0, source: 'Walk-in', rel: 'Mother' }, prefill || {}), fields, size: 'lg', submitLabel: 'Create enquiry', submitIcon: 'user-plus',
      onOpen: (m) => {
        const setOpts = (sid) => {
          const sc = V.schoolOf(sid); if (!sc) return;
          const gs = m.el.querySelector('[name="grade"]'); const as = m.el.querySelector('[name="area"]');
          const gv = gs.value, av = as.value;
          gs.innerHTML = `<option value="">Select…</option>${gradeOpts(sc).map((x) => `<option value="${x.value}">${x.label}</option>`).join('')}`; gs.value = sc.grades.includes(gv) ? gv : '';
          as.innerHTML = `<option value="">Select…</option>${sc.areas.map((a) => `<option>${V.esc(a)}</option>`).join('')}`; as.value = sc.areas.includes(av) ? av : '';
        };
        const ageHint = () => {
          const dob = m.el.querySelector('[name="dob"]').value; const g = m.el.querySelector('[name="grade"]').value; const w = m.el.querySelector('[data-f="dob"] .hint');
          if (!w) return; if (!dob || !g) { w.textContent = 'If you only know the age, say it — AI estimates the date'; w.style.color = ''; return; }
          const ac = ageCheck({ dob, grade: g }); w.textContent = ac.ok ? `${ac.text} — fits ${gradeLabel(g)}` : `${ac.short}: ${ac.text}; ${gradeLabel(g)} needs ${ac.rule} years`; w.style.color = ac.ok ? 'var(--good)' : 'var(--bad)';
        };
        m.el.addEventListener('change', (ev) => { if (ev.target.name === 'schoolId') setOpts(ev.target.value); if (ev.target.name === 'dob' || ev.target.name === 'grade' || ev.target.name === 'schoolId') ageHint(); });
        V.bind(m.el, {
          vf: async () => {
            const text = await V.voice.capture({ title: 'New enquiry', hint: 'Describe the family in one go — Hindi or English', sample: 'My daughter Anaya is three, we want Nursery at Gurugram, I am Neha Bansal, 98110 45672, we live in Sushant Lok', fields });
            if (!text) return;
            const got = parseEnquiry(text);
            const ex = V.ai.extract(text, fields.filter((f) => f.key === 'email' || f.key === 'notes'));
            Object.keys(ex).forEach((k) => { if (got[k] == null) got[k] = ex[k]; });
            if (got.schoolId) { V.ui.setField(m.el, fields.find((f) => f.key === 'schoolId'), got.schoolId, true); setOpts(got.schoolId); }
            const keys = Object.keys(got).filter((k) => k !== 'schoolId');
            keys.forEach((k, i) => setTimeout(() => { const f = fields.find((x) => x.key === k); if (f) V.ui.setField(m.el, f, got[k], true); if (i === keys.length - 1) ageHint(); }, 120 * (i + 1)));
            const note = m.el.querySelector('.vf-note');
            const n = keys.length + (got.schoolId ? 1 : 0);
            if (note) note.innerHTML = `Heard: <span class="heard">“${V.esc(text)}”</span> — filled <b>${n}</b> field${n === 1 ? '' : 's'}${got.dob && !/born|birth|dob/i.test(text) ? '; date of birth estimated from age' : ''}.`;
            V.toast(n ? `AI filled ${n} fields from your voice` : 'Could not pick out the details — try naming the child, class and campus', { tone: n ? 'ai' : 'warn' });
          },
        });
        if (o.voice) setTimeout(() => { const b = m.el.querySelector('[data-act="vf"]'); if (b) b.click(); }, 260);
      },
      onSubmit: (v) => {
        const res = createEnquiry(v);
        if (res.err) { V.toast(res.err, { tone: 'warn' }); return false; }
        const e = res.e; const ac = ageCheck(e);
        V.toast(`Enquiry created · AI score **${e.score}** · assigned to ${first(e.owner)}${ac.ok ? '' : ` · ${ac.short.toLowerCase()} for ${gradeLabel(e.grade)}`}`, { tone: ac.ok ? 'good' : 'warn', action: { label: 'Open', run: () => openEnquiry(e.id) } });
        V.refresh();
      },
    });
    return form;
  };
  V.openEnquiry = openEnquiry;

  /* ------------------------------------------------------ funnel & seats */
  const spendKv = () => V.kv('admSpend', () => {
    const r = V.seeded(41150); const o = {};
    V.schools().forEach((s) => { const m = s.feeMul || 1; o[s.id] = { Website: Math.round(r.int(8, 15) * m) * 1000, 'Walk-in': 0, Referral: Math.round(r.int(10, 20) * m) * 1000, 'Search ads': Math.round(r.int(60, 110) * m) * 1000, Social: Math.round(r.int(25, 50) * m) * 1000, 'School fair': Math.round(r.int(20, 40) * m) * 1000 }; });
    return o;
  });
  const reached = (list, i) => list.filter((e) => (e.stage === 'Lost' ? sidx(e.lostFrom || 'Enquiry') : sidx(e.stage)) >= i).length;
  const confirmedOf = (list) => list.filter((e) => sidx(e.stage) >= 5).length;
  function seatRows(sid, list) {
    const sc = V.schoolOf(sid);
    return sc.grades.filter((g) => g !== '12').map((g, gi) => {
      const cap = sc.sections * CAP_SEC[sid];
      const prev = gi === 0 ? 0 : V.studentsOf(sid, sc.grades[gi - 1]).length;
      const cont = Math.min(cap, Math.round(prev * (g === '11' ? 0.82 : 0.96)));
      const mine = list.filter((e) => e.schoolId === sid && e.grade === g);
      const conf = mine.filter((e) => sidx(e.stage) >= 4).length;
      const pipe = mine.filter((e) => e.stage === 'Registered' || e.stage === 'Interaction').length;
      const free = Math.max(0, cap - cont - conf);
      return { g, cap, cont, conf, pipe, free, wait: Math.max(0, pipe - free), fill: Math.min(1, (cont + conf) / cap) };
    });
  }
  function tabFunnel(pg, list) {
    const grp = V.isGroup(); const spend = spendKv(); const sids = grp ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const spendOf = (src) => sids.reduce((s, id) => s + ((spend[id] || {})[src] || 0), 0);
    const totalSpend = SOURCES.reduce((s, x) => s + spendOf(x), 0);
    const conf = confirmedOf(list);
    const srcRows = SOURCES.map((s) => { const a = list.filter((e) => e.source === s); const c = confirmedOf(a); return { s, n: a.length, reg: reached(a, 2), c, spend: spendOf(s), cpa: c ? spendOf(s) / c : null }; });
    const paid = srcRows.filter((x) => x.spend > 0 && x.cpa);
    const dear = V.sortBy(paid, (x) => -x.cpa)[0]; const cheap = V.sortBy(paid, (x) => x.cpa)[0];
    const wl = []; sids.forEach((sid) => seatRows(sid, list).forEach((r) => { if (r.wait > 0) wl.push(Object.assign({ sid }, r)); }));
    const ins = [];
    if (dear && cheap && dear.s !== cheap.s) ins.push({ tone: 'warn', text: `**${dear.s}** costs **${V.fmt.inrc(dear.cpa)}** per confirmed admission — ${Math.round(dear.cpa / cheap.cpa * 10) / 10}× ${cheap.s.toLowerCase()}. Moving 20% of that budget to ${cheap.s.toLowerCase()} would add an estimated ${Math.max(1, Math.round((dear.spend * 0.2) / cheap.cpa))} admissions.`, action: { label: 'Rebalance budget', icon: 'scale', run: async () => { sids.forEach((id) => { const o = spend[id]; const mv = Math.round((o[dear.s] || 0) * 0.2 / 1000) * 1000; o[dear.s] -= mv; o[cheap.s] = (o[cheap.s] || 0) + mv; }); V.kvSet('admSpend', spend); V.log(`Admissions budget: moved 20% from ${dear.s} to ${cheap.s}`, { module: MOD }); setTimeout(V.refresh, 400); return `20% of ${dear.s.toLowerCase()} budget moved to ${cheap.s.toLowerCase()}`; } } });
    if (wl.length) { const w = V.sortBy(wl, (x) => -x.wait)[0]; ins.push({ tone: 'info', text: `**${gradeLabel(w.g)}** at ${V.schoolName(w.sid, true)} has **${w.wait} on the waitlist** beyond ${w.free} vacant seat${w.free === 1 ? '' : 's'}. An extra section of ${CAP_SEC[w.sid]} would clear it.`, action: { label: 'Request extra section', icon: 'layers', run: async () => { const sc = V.schoolOf(w.sid); V.db.add('approvals', { schoolId: w.sid, type: 'Purchase order', module: MOD, title: `Additional section · ${gradeLabel(w.g)} ${NEXT_SESSION}`, detail: `${w.wait} waitlisted, ${w.free} vacant. Needs 1 classroom, 1 class teacher and furniture for ${CAP_SEC[w.sid]}.`, amount: 420000, by: 'Admissions office', ref: `ADM/${sc.code}/${String(SY).slice(2)}/SEC`, status: 'Pending', at: Date.now() }); V.notify({ title: 'Extra section requested', text: `${gradeLabel(w.g)} · ${sc.short} — ${w.wait} on waitlist`, tone: 'info', icon: 'layers', href: 'dashboard', schoolId: w.sid }); V.log(`Requested additional section for ${gradeLabel(w.g)} at ${sc.short}`, { module: MOD, schoolId: w.sid }); return 'Sent to the principal’s approval queue'; } } }); }
    V.ai.strip(pg.ai, ins);

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Enquiries', value: list.length, sub: `${reached(list, 2)} registered`, icon: 'user-plus' },
      { label: 'Confirmed', value: conf, sub: `${list.length ? Math.round(conf / list.length * 100) : 0}% of enquiries`, icon: 'check-circle' },
      { label: 'Marketing spend', value: totalSpend, fmt: 'inrc', sub: 'season to date', icon: 'wallet' },
      { label: 'Cost per admission', value: conf ? Math.round(totalSpend / conf) : 0, fmt: 'inr', sub: 'blended, all sources', icon: 'target' },
    ])}
    <div class="grid g-12 mt">
      ${V.ui.panel({ title: 'Conversion funnel', sub: 'Families that reached each stage', body: `<div class="adm-funnel">${STAGES.map((s, i) => { const n = reached(list, i); const p = i ? reached(list, i - 1) : n; const w = list.length ? Math.max(6, (n / list.length) * 100) : 0; return `<div class="adm-fr"><span class="l">${s}</span><div class="adm-fb"><i style="width:${w}%;background:${V.chart.seq(1 - i / 7)}"></i></div><b>${n}</b><small>${i ? (p ? Math.round((n / p) * 100) + '%' : '—') : ''}</small></div>`; }).join('')}</div>` })}
      ${V.ui.panel({ title: 'Cost per admission by source', sub: 'Spend ÷ confirmed (fee paid or admitted)', flush: true, body: `<table class="tbl"><thead><tr><th>Source</th><th class="r">Enquiries</th><th class="r">Confirmed</th><th class="r">Spend</th><th class="r">Per admission</th></tr></thead><tbody>${srcRows.map((x) => `<tr><td><span class="adm-src">${V.icon(SRC_ICON[x.s], 14)}${x.s}</span></td><td class="r num">${x.n}</td><td class="r num">${x.c}</td><td class="r num">${x.spend ? V.fmt.inrc(x.spend) : '—'}</td><td class="r num"><b>${x.cpa ? V.fmt.inrc(x.cpa) : x.spend ? '—' : 'Free'}</b></td></tr>`).join('')}</tbody></table>` })}
    </div>
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'By source', sub: 'Enquired → registered → confirmed', body: '<div class="chart" id="adm-src"></div>' })}
      ${V.ui.panel({ title: grp ? 'By campus' : 'By class sought', sub: grp ? 'Enquiries and confirmed admissions' : 'Enquiries and confirmed admissions per class', body: '<div class="chart" id="adm-camp"></div>' })}
    </div>
    <div class="mt">${V.ui.panel({ title: `Seat matrix · ${NEXT_SESSION}`, sub: grp ? 'Filled (continuing + confirmed) of capacity, per class and campus · waitlist in brand colour' : 'Capacity = sections × seats per section; continuing = students moving up from the class below', flush: true, body: seatMatrix(sids, list, grp) })}</div>`;
    V.chart.bar(pg.body.querySelector('#adm-src'), { labels: SOURCES, series: [{ name: 'Enquiries', values: srcRows.map((x) => x.n), color: V.chart.color(0) }, { name: 'Registered', values: srcRows.map((x) => x.reg), color: V.chart.color(1) }, { name: 'Confirmed', values: srcRows.map((x) => x.c), color: V.chart.color(2) }], height: 240 });
    if (grp) V.chart.bar(pg.body.querySelector('#adm-camp'), { labels: V.schools().map((s) => s.short), series: [{ name: 'Enquiries', values: V.schools().map((s) => list.filter((e) => e.schoolId === s.id).length), color: V.chart.color(0) }, { name: 'Confirmed', values: V.schools().map((s) => confirmedOf(list.filter((e) => e.schoolId === s.id))), color: V.chart.color(2) }], height: 240 });
    else { const gs = V.school().grades.filter((g) => g !== '12'); V.chart.bar(pg.body.querySelector('#adm-camp'), { labels: gs.map((g) => (g === 'Nursery' ? 'Nur' : g)), series: [{ name: 'Enquiries', values: gs.map((g) => list.filter((e) => e.grade === g).length), color: V.chart.color(0) }, { name: 'Confirmed', values: gs.map((g) => confirmedOf(list.filter((e) => e.grade === g))), color: V.chart.color(2) }], height: 240 }); }
  }
  function seatMatrix(sids, list, grp) {
    if (!grp) {
      const rows = seatRows(sids[0], list);
      return `<table class="tbl"><thead><tr><th>Class</th><th class="r">Capacity</th><th class="r">Continuing</th><th class="r">Confirmed</th><th class="r">In pipeline</th><th class="r">Vacant</th><th class="r">Waitlist</th><th style="width:22%">Fill</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${gradeLabel(r.g)}</b></td><td class="r num">${r.cap}</td><td class="r num">${r.cont}</td><td class="r num">${r.conf}</td><td class="r num">${r.pipe}</td><td class="r num">${r.free}</td><td class="r num">${r.wait ? `<b class="adm-wl">${r.wait}</b>` : '—'}</td><td>${V.ui.progress(r.fill, { tone: r.fill >= 0.97 ? 'bad' : r.fill >= 0.85 ? 'warn' : 'good' })}</td></tr>`).join('')}</tbody></table>`;
    }
    const schools = V.schools(); const by = {}; schools.forEach((s) => { by[s.id] = {}; seatRows(s.id, list).forEach((r) => { by[s.id][r.g] = r; }); });
    const grades = V.GRADES.filter((g) => g !== '12');
    return `<div class="twrap"><table class="tbl adm-mx"><thead><tr><th>Class</th>${schools.map((s) => `<th class="c">${V.esc(s.short)}</th>`).join('')}<th class="r">Group vacant</th></tr></thead><tbody>${grades.map((g) => `<tr><td><b>${gradeLabel(g)}</b></td>${schools.map((s) => { const r = by[s.id][g]; if (!r) return '<td class="c muted">—</td>'; return `<td class="c"><div class="adm-cell" style="--f:${(r.fill * 100).toFixed(0)}%;--c:${r.fill >= 0.97 ? 'var(--bad)' : r.fill >= 0.85 ? 'var(--warn)' : 'var(--good)'}" data-tip="${V.esc(`${s.short} ${gradeLabel(g)}: ${r.cont} continuing + ${r.conf} confirmed of ${r.cap}; ${r.free} vacant${r.wait ? ', ' + r.wait + ' waitlisted' : ''}`)}"><span>${r.cont + r.conf}<small>/${r.cap}</small></span>${r.wait ? `<em>+${r.wait}</em>` : ''}</div></td>`; }).join('')}<td class="r num">${schools.reduce((s, x) => s + (by[x.id][g] ? by[x.id][g].free : 0), 0)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------------------------------------------------------- RTE lottery */
  const RTE_DG = ['SC', 'ST', 'OBC (non-creamy)', 'Orphan', 'Child with special needs', 'Transgender'];
  function seedRte() {
    const r = V.seeded(41203); const out = [];
    V.schools().filter((s) => s.grades.includes('Nursery') && INCOME_CAP[s.state]).forEach((sc) => {
      const seats = Math.round(sc.sections * CAP_SEC[sc.id] * 0.25);
      const n = Math.round(seats * r.float(1.55, 1.8));
      for (let i = 0; i < n; i++) {
        const gender = r.chance(0.5) ? 'F' : 'M'; const sur = r.pick(['Kumar', 'Prasad', 'Yadav', 'Paswan', 'Khan', 'Ansari', 'Gautam', 'Jatav', 'Saini', 'Rawat', 'Kashyap', 'Valmiki', 'Mandal', 'Nishad', 'Sharma', 'Verma']);
        const cat = r.chance(0.64) ? 'EWS' : 'DG'; const capInc = INCOME_CAP[sc.state];
        const b = band('Nursery'); const latest = new Date(SY - b.min, 2, 31); const earliest = new Date(SY - b.max, 3, 1);
        let dob = V.addDays(earliest, r.int(0, V.daysBetween(earliest, latest))); if (r.chance(0.04)) dob = V.addDays(latest, r.int(20, 80));
        const rel = r.chance(0.5) ? 'Mother' : 'Father';
        out.push({
          id: `rte-${sc.id}-${String(i + 1).padStart(3, '0')}`, schoolId: sc.id, lot: `L-${String(i + 1).padStart(3, '0')}`,
          child: `${r.pick(gender === 'F' ? V.names.girls : V.names.boys)} ${sur}`, gender, dob: V.iso(dob), grade: 'Nursery',
          parent: `${r.pick(rel === 'Mother' ? V.names.women : V.names.men)} ${sur}`, rel, phone: r.pick(['98', '97', '88', '70', '79', '63']) + r.digits(8),
          cat, sub: cat === 'EWS' ? 'EWS' : r.pick(RTE_DG), income: cat === 'EWS' ? Math.round((r.chance(0.12) ? capInc * r.float(1.05, 1.6) : capInc * r.float(0.35, 0.98)) / 1000) * 1000 : Math.round(r.int(60, 260)) * 1000,
          km: Math.round((r.chance(0.08) ? r.float(6.2, 9) : r.float(0.3, 5.9)) * 10) / 10, sib: r.chance(0.06), area: r.pick(sc.areas),
          docs: { birth: r.chance(0.95), residence: r.chance(0.93), income: cat === 'EWS' ? r.chance(0.92) : null, cat: cat === 'DG' ? r.chance(0.9) : null }, status: 'Applied',
        });
      }
    });
    V.db.set('rteApps', out);
  }
  function rteCheck(a) {
    const sc = V.schoolOf(a.schoolId); const cap = INCOME_CAP[sc.state] || 0; const rs = [];
    if (a.cat === 'EWS' && a.income > cap) rs.push(`Income ${V.fmt.inrc(a.income)} above ${V.fmt.inrc(cap)}`);
    if (a.km > 6) rs.push(`${a.km} km — beyond 6 km`);
    if (!a.docs.birth) rs.push('Birth certificate missing');
    if (!a.docs.residence) rs.push('Residence proof missing');
    if (a.cat === 'EWS' && !a.docs.income) rs.push('Income certificate missing');
    if (a.cat === 'DG' && !a.docs.cat) rs.push('Category certificate missing');
    const ac = ageCheck({ dob: a.dob, grade: 'Nursery' }); if (!ac.ok) rs.push(`${ac.short} (${ac.a.y} y ${ac.a.m} m)`);
    return { ok: !rs.length, reasons: rs, band: a.sib || a.km <= 1 ? 1 : a.km <= 3 ? 2 : 3 };
  }
  const rteSeats = (sid) => Math.round(V.schoolOf(sid).sections * CAP_SEC[sid] * 0.25);
  const drawsKv = () => V.kv('rteDraw', () => ({}));
  function lotSeed(sid) { const sc = V.schoolOf(sid); return String(V.hash(`${sc.udise}|${todayIso()}`) % 1e8).padStart(8, '0'); }
  function computeDraw(sid, seed) {
    const apps = V.sortBy(V.db.where('rteApps', (a) => a.schoolId === sid && rteCheck(a).ok), (a) => a.lot, 1);
    const seats = rteSeats(sid); const sel = []; const wait = [];
    [1, 2, 3].forEach((bd) => {
      const pool = V.seeded(+seed + bd).shuffle(apps.filter((a) => rteCheck(a).band === bd));
      pool.forEach((a) => (sel.length < seats ? sel : wait).push(a.id));
    });
    return { sel, wait };
  }

  function tabRte(pg, list, ctx) {
    const grp = V.isGroup(); const draws = drawsKv();
    if (grp) {
      const rows = V.schools().map((s) => { const apps = V.db.where('rteApps', (a) => a.schoolId === s.id); const el = apps.filter((a) => rteCheck(a).ok); const d = draws[s.id]; return { s, apps: apps.length, el: el.length, seats: apps.length ? rteSeats(s.id) : 0, d, adm: apps.filter((a) => a.status === 'Admitted').length }; });
      const pend = rows.filter((x) => x.apps && !x.d);
      V.ai.strip(pg.ai, pend.length ? [{ tone: 'warn', text: `**${pend.length} campus${pend.length > 1 ? 'es have' : ' has'}** not run the RTE draw yet (${pend.map((x) => x.s.short).join(', ')}). The education department expects results within 7 days of the application window closing.`, action: { label: 'Remind principals', icon: 'bell', run: async () => { pend.forEach((x) => V.notify({ title: 'RTE draw pending', text: `${x.s.short}: ${x.el} eligible applications for ${x.seats} seats`, tone: 'warn', icon: 'scale', href: 'admissions/rte', schoolId: x.s.id })); V.log(`RTE draw reminders sent to ${pend.length} campuses`, { module: MOD }); return `Reminder sent to ${pend.length} principal${pend.length > 1 ? 's' : ''}`; } } }] : []);
      pg.body.innerHTML = V.ui.panel({ title: 'RTE 25% quota · EWS / DG', sub: `Section 12(1)(c) — Nursery entry, ${NEXT_SESSION}`, flush: true, body: `<table class="tbl"><thead><tr><th>Campus</th><th class="r">Seats</th><th class="r">Applications</th><th class="r">Eligible</th><th>Draw</th><th class="r">Selected</th><th class="r">Admitted</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr><td><b>${V.esc(x.s.short)}</b> <span class="muted">· ${V.esc(x.s.state || '')}</span></td>${x.apps ? `<td class="r num">${x.seats}</td><td class="r num">${x.apps}</td><td class="r num">${x.el}</td><td>${x.d ? V.ui.badge(x.d.pub ? 'Published' : 'Drawn', x.d.pub ? 'good' : 'info') + ` <small class="muted">seed ${x.d.seed}</small>` : V.ui.badge('Not drawn', 'warn')}</td><td class="r num">${x.d ? x.d.sel.length : '—'}</td><td class="r num">${x.adm}</td><td class="r">${V.ui.btn('Open', { kind: 'ghost', size: 'xs', icon: 'arrow-right', act: 'rte-campus', id: x.s.id })}</td>` : `<td colspan="7" class="muted">Entry class is Class 4 — no Nursery RTE intake</td>`}</tr>`).join('')}</tbody></table>` });
      V.bind(pg.body, { 'rte-campus': (el) => { V.setSchool(el.dataset.id); V.go('admissions/rte'); } });
      return;
    }
    const sid = V.state.ui.school; const sc = V.schoolOf(sid);
    if (!INCOME_CAP[sc.state] || !sc.grades.includes('Nursery')) { pg.body.innerHTML = V.ui.panel({ body: V.ui.empty(`${sc.name}, ${sc.campus} admits from Class 4 — the RTE 25% Nursery lottery does not apply this year.`, 'scale') }); return; }
    const apps = V.db.scope('rteApps'); const seats = rteSeats(sid); const d = draws[sid];
    const chk = {}; apps.forEach((a) => { chk[a.id] = rteCheck(a); });
    const el = apps.filter((a) => chk[a.id].ok);
    const fixable = apps.filter((a) => !chk[a.id].ok && chk[a.id].reasons.every((x) => /missing/.test(x)));
    const ins = [];
    if (fixable.length && !d) ins.push({ tone: 'warn', text: `**${fixable.length} applications** fail only on a missing document. Families get 3 days to upload before the draw — AI can send each one their exact checklist.`, action: { label: 'Send document reminders', icon: 'send', run: async () => { sendOut({ audience: { label: `${fixable.length} RTE applicants` }, channels: ['SMS', 'WhatsApp'], count: fixable.length, schoolId: sid, title: 'RTE document reminder', text: 'Your RTE application is missing a document. Upload it within 3 days at the school office or online to be included in the lottery.' }); fixable.forEach((a) => { a.reminded = todayIso(); }); V.save(); V.log(`RTE document reminders sent to ${fixable.length} applicants`, { module: MOD, schoolId: sid }); return `SMS + WhatsApp reminders sent to ${fixable.length} families`; } } });
    if (!d) ins.push({ tone: 'info', text: `**${el.length} eligible** for **${seats} seats**. The draw is seeded from the UDISE code and today's date, so anyone can re-run it and get the same result.`, action: { label: 'Run draw now', icon: 'play', run: async () => { setTimeout(() => startDraw(pg, sid), 200); return false; } } });
    else if (!d.pub) ins.push({ tone: 'good', text: `Draw complete — **${d.sel.length} selected**, ${d.wait.length} on the waitlist. Results are not public yet.`, action: { label: 'Publish results', icon: 'megaphone', run: async () => { publishDraw(sid); setTimeout(V.refresh, 400); return 'Results published and parents notified'; } } });
    V.ai.strip(pg.ai, ins);
    const BANDS = ['Sibling or within 1 km', 'Within 3 km', 'Within 6 km'];
    const bandsHtml = () => { const rows = BANDS.map((l, i) => { const inB = el.filter((a) => chk[a.id].band === i + 1); return { l, b: i + 1, n: inB.length, sel: d ? inB.filter((a) => d.sel.includes(a.id)).length : null }; }); const mx = Math.max(1, ...rows.map((x) => x.n)); let left = seats;
      return `<div class="adm-bands mt"><div class="adm-bands-h"><b>Eligible by priority band</b><small>${d ? 'selected from each band' : 'seats fill band 1 first'}</small></div>${rows.map((x) => { const fill = d ? x.sel : Math.min(left, x.n); left = Math.max(0, left - x.n); return `<div class="adm-band"><div><b>Band ${x.b}</b><small>${x.l}</small></div><div class="adm-bbar"><i style="width:${Math.round((x.n / mx) * 100)}%"></i><i class="s" style="width:${Math.round((fill / mx) * 100)}%"></i></div><span class="num">${fill}<small> / ${x.n}</small></span></div>`; }).join('')}<p class="muted">${d ? 'Selected of eligible lots in each band.' : `Expected: ${Math.min(seats, el.length)} of ${el.length} eligible lots get a seat; the rest join the waitlist in draw order.`}</p></div>`; };
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'RTE seats (25%)', value: seats, sub: `${sc.sections} sections × ${CAP_SEC[sid]} × 25%`, icon: 'scale' },
      { label: 'Applications', value: apps.length, sub: `${apps.filter((a) => a.cat === 'EWS').length} EWS · ${apps.filter((a) => a.cat === 'DG').length} DG`, icon: 'file' },
      { label: 'Eligible', value: el.length, sub: `${apps.length - el.length} not eligible`, icon: 'check-circle' },
      { label: 'Selected', value: d ? d.sel.length : 0, sub: d ? (d.pub ? 'results published' : 'not yet published') : 'draw pending', icon: 'award' },
    ])}
    <div class="grid g-12 mt">
      ${V.ui.panel({ title: 'Computerised lottery', sub: `Rules: priority bands — 1) sibling or within 1 km, 2) within 3 km, 3) within 6 km. Lots shuffled per band with a public seed.`, body: `<div id="rte-lot">${lotHtml(sid, d, el, seats)}</div>${bandsHtml()}` })}
      ${V.ui.panel({ title: 'Applications', sub: `Income limit ${V.fmt.inrc(INCOME_CAP[sc.state])} a year (${sc.state}) for EWS · DG has no income limit`, flush: true, body: '<div id="rte-tbl"></div>' })}
    </div>`;
    const status = (a) => (a.status === 'Admitted' ? 'Admitted' : d ? (d.sel.includes(a.id) ? 'Selected' : d.wait.includes(a.id) ? `Waitlist ${d.wait.indexOf(a.id) + 1}` : 'Not eligible') : chk[a.id].ok ? 'Eligible' : 'Not eligible');
    const tapi = V.ui.table(pg.body.querySelector('#rte-tbl'), {
      rows: apps, pageSize: 10, searchKeys: ['child', 'parent', 'lot', 'area'], search: 'Search lot, child, parent…', initialSort: { key: 'lot', dir: 1 },
      columns: [
        { key: 'lot', label: 'Lot', sort: true, render: (a) => `<span class="num adm-nw">${a.lot}</span>` },
        { key: 'child', label: 'Child', sort: true, render: (a) => `<b>${V.esc(a.child)}</b><br><small class="muted">${V.esc(a.parent)} · ${V.esc(a.area)}</small>` },
        { key: 'cat', label: 'Category', sort: true, render: (a) => `${a.cat}${a.cat === 'DG' ? `<br><small class="muted">${V.esc(a.sub)}</small>` : `<br><small class="muted">${V.fmt.inrc(a.income)}/yr</small>`}` },
        { key: 'km', label: 'Distance', sort: true, align: 'r', render: (a) => `${a.km} km<br><small class="muted">band ${chk[a.id].band}${a.sib ? ' · sibling' : ''}</small>` },
        { key: 'st', label: 'Status', sort: (a) => status(a), render: (a) => { const s = status(a); return `${V.ui.badge(s, s === 'Selected' || s === 'Admitted' ? 'good' : s === 'Not eligible' ? 'bad' : s === 'Eligible' ? 'info' : 'warn')}${!chk[a.id].ok ? `<br><small class="adm-late">${V.esc(chk[a.id].reasons[0])}</small>` : ''}`; } },
        { key: 'x', label: '', w0: true, render: (a) => (d && d.sel.includes(a.id) && a.status !== 'Admitted' ? V.ui.btn('Admit', { kind: 'primary', size: 'xs', icon: 'user-plus', attrs: 'data-ract="admit"' }) : !chk[a.id].ok && chk[a.id].reasons.every((x) => /missing/.test(x)) && !d ? V.ui.btn('Mark docs in', { kind: 'line', size: 'xs', attrs: 'data-ract="docs"' }) : a.studentId ? V.ui.btn('Profile', { kind: 'ghost', size: 'xs', attrs: 'data-ract="prof"' }) : '') },
      ],
      filters: [{ key: 'cat', label: 'Category', options: ['EWS', 'DG'] }, { key: 'st', label: 'Status', options: ['Eligible', 'Not eligible', 'Selected', 'Waitlist', 'Admitted'], test: (a, v) => status(a).startsWith(v) }],
      actions: {
        admit: (a) => { admitRte(a); },
        docs: (a) => { Object.keys(a.docs).forEach((k) => { if (a.docs[k] === false) a.docs[k] = true; }); V.save(); V.log(`RTE ${a.lot}: documents received for ${a.child}`, { module: MOD, schoolId: sid }); V.toast(`${a.lot} · documents marked received — now ${rteCheck(a).ok ? 'eligible' : 'still not eligible'}`, { tone: 'good' }); V.refresh(); },
        prof: (a) => V.openStudent && V.openStudent(a.studentId),
      },
    });
    V.bind(pg.body, {
      'rte-draw': () => startDraw(pg, sid),
      'rte-verify': async (b) => { b.classList.add('busy'); await V.ai.think(500, 800); const again = computeDraw(sid, d.seed); const same = again.sel.join() === d.sel.join() && again.wait.join() === d.wait.join(); V.log(`RTE draw re-verified with seed ${d.seed}: ${same ? 'identical' : 'MISMATCH'}`, { module: MOD, schoolId: sid }); V.toast(same ? `Re-ran with seed **${d.seed}** — identical ${d.sel.length} selections and waitlist` : 'Mismatch — eligibility changed after the draw', { tone: same ? 'good' : 'bad' }); b.classList.remove('busy'); },
      'rte-pub': () => { publishDraw(sid); V.refresh(); },
      'rte-print': () => printDraw(sid),
      'rte-admit-all': () => { const n = V.db.where('rteApps', (a) => d.sel.includes(a.id) && a.status !== 'Admitted'); n.forEach((a) => admitRte(a, true)); V.toast(`**${n.length}** RTE students admitted · fee waived in full`, { tone: 'good' }); V.refresh(); },
    });
    void tapi; void ctx;
  }
  function lotHtml(sid, d, el, seats) {
    if (!d) return `<div class="adm-drum"><div class="adm-drum-n">L-···</div><small>Seed <b class="num">${lotSeed(sid)}</b> · UDISE ${V.esc(V.schoolOf(sid).udise)} + ${V.fmt.date(V.today)}</small></div>
      <div class="row mt" style="justify-content:center">${V.ui.btn(`Run draw · ${el.length} lots for ${seats} seats`, { kind: 'brand', icon: 'play', act: 'rte-draw' })}</div><div class="adm-picks mt" id="rte-picks"></div>`;
    const apps = V.db.where('rteApps', (a) => a.schoolId === sid); const byId = {}; apps.forEach((a) => { byId[a.id] = a; });
    return `<div class="adm-drum done"><div class="adm-drum-n">${d.sel.length}<small> selected</small></div><small>Seed <b class="num">${d.seed}</b> · drawn ${V.fmt.dt(d.at)} by ${V.esc(d.by)}</small></div>
      <div class="adm-picks mt">${d.sel.map((id, i) => `<span class="adm-pick ${byId[id] && byId[id].status === 'Admitted' ? 'in' : ''}" style="--i:${i}" data-tip="${V.esc(byId[id] ? byId[id].child : '')}">${byId[id] ? byId[id].lot : id}</span>`).join('')}</div>
      <div class="muted mt-s" style="font-size:12px">Waitlist in order: ${d.wait.slice(0, 8).map((id) => (byId[id] ? byId[id].lot : '')).join(', ')}${d.wait.length > 8 ? ` … +${d.wait.length - 8}` : ''}</div>
      <div class="row gap-s mt wrap">${d.pub ? V.ui.badge('Published ' + V.fmt.date(d.pubAt || d.at, 'short'), 'good') : V.ui.btn('Publish results', { kind: 'primary', size: 'sm', icon: 'megaphone', act: 'rte-pub' })}${V.ui.btn('Verify draw', { kind: 'line', size: 'sm', icon: 'shield-check', act: 'rte-verify' })}${V.ui.btn('Print result sheet', { kind: 'line', size: 'sm', icon: 'printer', act: 'rte-print' })}${d.sel.some((id) => byId[id] && byId[id].status !== 'Admitted') ? V.ui.btn('Admit all selected', { kind: 'soft', size: 'sm', icon: 'user-plus', act: 'rte-admit-all' }) : ''}</div>`;
  }
  let drawing = false;
  async function startDraw(pg, sid) {
    if (drawing) return; const host = pg.body.querySelector('#rte-lot'); if (!host) return;
    const draws = drawsKv(); if (draws[sid]) { V.toast('The draw for this campus has already been run', { tone: 'warn' }); return; }
    drawing = true;
    const seed = lotSeed(sid); const res = computeDraw(sid, seed);
    const apps = V.db.where('rteApps', (a) => a.schoolId === sid); const byId = {}; apps.forEach((a) => { byId[a.id] = a; });
    const pool = apps.filter((a) => rteCheck(a).ok).map((a) => a.lot);
    host.innerHTML = `<div class="adm-drum spin"><div class="adm-drum-n">L-000</div><small>Seed <b class="num">${seed}</b> · drawing ${res.sel.length} of ${pool.length}</small></div><div class="row mt" style="justify-content:center">${V.ui.btn('Skip animation', { kind: 'ghost', size: 'sm', act: 'rte-skip' })}</div><div class="adm-picks mt" id="rte-picks"></div>`;
    let skip = false; V.bind(host, { 'rte-skip': () => { skip = true; } });
    const n = host.querySelector('.adm-drum-n'); const picks = host.querySelector('#rte-picks');
    for (let i = 0; i < res.sel.length; i++) {
      if (!skip) { for (let k = 0; k < 6; k++) { n.textContent = pool[Math.floor(Math.random() * pool.length)]; await V.sleep(28); } }
      if (!host.isConnected) break;
      const a = byId[res.sel[i]]; n.textContent = a.lot;
      picks.insertAdjacentHTML('beforeend', `<span class="adm-pick" style="--i:0" data-tip="${V.esc(a.child)}">${a.lot}</span>`);
      if (!skip) await V.sleep(70);
    }
    draws[sid] = { seed, at: Date.now(), by: V.role().name, sel: res.sel, wait: res.wait, pub: false };
    V.kvSet('rteDraw', draws);
    V.log(`RTE lottery run at ${V.schoolName(sid, true)} with seed ${seed}: ${res.sel.length} selected, ${res.wait.length} waitlisted`, { module: MOD, schoolId: sid });
    V.notify({ title: 'RTE lottery completed', text: `${res.sel.length} selected · ${res.wait.length} waitlisted · seed ${seed}`, tone: 'good', icon: 'scale', href: 'admissions/rte', schoolId: sid });
    V.toast(`Draw complete · **${res.sel.length} selected**, ${res.wait.length} on the waitlist`, { tone: 'good' });
    drawing = false;
    setTimeout(V.refresh, skip ? 100 : 700);
  }
  function publishDraw(sid) {
    const draws = drawsKv(); const d = draws[sid]; if (!d || d.pub) return;
    d.pub = true; d.pubAt = Date.now(); V.kvSet('rteDraw', draws);
    const n = V.db.where('rteApps', (a) => a.schoolId === sid).length;
    sendOut({ audience: { label: `All ${n} RTE applicants` }, channels: ['SMS', 'WhatsApp'], count: n, schoolId: sid, kind: 'Circular', title: 'RTE lottery results', text: `RTE (EWS/DG) Nursery ${NEXT_SESSION} lottery results are out. Selected families: report with original documents within 7 days. Seed ${d.seed}.` });
    V.log(`RTE results published for ${V.schoolName(sid, true)} — ${n} applicants notified`, { module: MOD, schoolId: sid });
    V.toast(`Results published · **${n}** families notified by SMS + WhatsApp`, { tone: 'good' });
  }
  function admitRte(a, quiet) {
    const e = { id: a.id, schoolId: a.schoolId, child: a.child, gender: a.gender, dob: a.dob, grade: 'Nursery', parent: a.parent, rel: a.rel, phone: a.phone, email: '', area: a.area, km: a.km, sibling: null };
    const st = makeStudent(e, { rte: true, cat: a.cat === 'EWS' ? 'EWS' : (['SC', 'ST'].includes(a.sub) ? a.sub : a.sub === 'OBC (non-creamy)' ? 'OBC' : 'EWS'), bus: false });
    st.id = `st-${a.schoolId}-r${Date.now().toString(36)}${a.lot.slice(2)}`;
    V.db.add('students', st); a.status = 'Admitted'; a.studentId = st.id; V.save();
    V.log(`RTE admission: ${st.name} (${a.lot}) to ${V.fmt.cls(st.grade, st.section)} — fee waived`, { module: MOD, schoolId: a.schoolId });
    if (!quiet) { V.toast(`**${st.name}** admitted under RTE · ${V.fmt.cls(st.grade, st.section)} · ${st.admNo}`, { tone: 'good', action: { label: 'Open profile', run: () => V.openStudent && V.openStudent(st.id) } }); V.refresh(); }
  }
  function printDraw(sid) {
    const d = drawsKv()[sid]; const sc = V.schoolOf(sid); if (!d) return;
    const byId = {}; V.db.where('rteApps', (a) => a.schoolId === sid).forEach((a) => { byId[a.id] = a; });
    const row = (id, i, tag) => { const a = byId[id]; return a ? `<tr><td>${i + 1}</td><td>${a.lot}</td><td>${V.esc(a.child)}</td><td>${V.esc(a.parent)}</td><td>${a.cat}${a.cat === 'DG' ? ' · ' + V.esc(a.sub) : ''}</td><td>${tag}</td></tr>` : ''; };
    V.ui.print(`RTE lottery result — ${sc.short}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p>RTE 25% (EWS / DG) · Nursery ${NEXT_SESSION} · computerised draw held ${V.fmt.dt(d.at)} · seed <b>${d.seed}</b> (UDISE ${V.esc(sc.udise)})</p>
      <table><thead><tr><th>#</th><th>Lot</th><th>Child</th><th>Parent</th><th>Category</th><th>Result</th></tr></thead><tbody>${d.sel.map((id, i) => row(id, i, 'Selected')).join('')}${d.wait.map((id, i) => row(id, i, 'Waitlist ' + (i + 1))).join('')}</tbody></table>
      <p style="margin-top:28px;color:#666">Anyone can reproduce this result: sort eligible lots, then shuffle each priority band with seed + band number.</p>`);
    V.log(`Printed RTE result sheet for ${sc.short}`, { module: MOD, schoolId: sid });
  }

  /* --------------------------------------------------------- verification */
  function tabVerify(pg, list) {
    const rows = list.filter((e) => sidx(e.stage) >= 2 && sidx(e.stage) <= 5);
    const unchecked = rows.filter((e) => !e.ai && docStats(e).have > 0);
    const ageBad = rows.filter((e) => !ageCheck(e).ok);
    const issues = rows.reduce((s, e) => s + ((e.ai && e.ai.issues) || []).filter((x) => x.k !== 'age').length, 0);
    const docsDone = rows.filter((e) => docStats(e).have === docStats(e).need).length;
    const ins = [];
    if (unchecked.length) ins.push({ tone: 'info', text: `**${unchecked.length} applicants** have uploaded documents that AI has not read yet. Checks compare names, dates of birth, photo quality and Aadhaar masking.`, action: { label: 'Check all now', icon: 'scan', run: async () => { let n = 0; unchecked.forEach((e) => { e.ai = { at: todayIso(), issues: aiIssues(e) }; n += e.ai.issues.length; pushLog(e, 'AI document check', e.ai.issues.length ? `${e.ai.issues.length} issue(s)` : 'All clear'); rescore(e); }); commit(); V.log(`AI checked documents for ${unchecked.length} applicants — ${n} issue(s)`, { module: MOD }); setTimeout(V.refresh, 400); return `${unchecked.length} files read · ${n} issue${n === 1 ? '' : 's'} flagged`; } } });
    const fixAge = ageBad.map((e) => { const sc = V.schoolOf(e.schoolId); const fit = sc.grades.find((g) => { const b = band(g); const a = ageAt(e.dob).total; return a >= b.min && a < b.max; }); return { e, fit }; }).filter((x) => x.fit);
    if (fixAge.length) ins.push({ tone: 'warn', text: `**${ageBad.length} ${ageBad.length === 1 ? 'child does' : 'children do'}** not meet the age criteria for the class applied (e.g. ${(fixAge[0].e.child)}: ${ageCheck(fixAge[0].e).text}). AI can move each to the class that fits and tell the parents.`, action: { label: 'Move to correct class', icon: 'cap', run: async () => { fixAge.forEach(({ e, fit }) => { const old = e.grade; e.grade = fit; e.docs = Object.fromEntries(DOCS.map(([k]) => [k, needDocs(fit).some((x) => x[0] === k) ? !!(e.docs || {})[k] : null])); if (e.ai) e.ai.issues = (e.ai.issues || []).filter((x) => x.k !== 'age'); pushLog(e, `Class changed ${gradeLabel(old)} → ${gradeLabel(fit)}`, 'Age criteria'); rescore(e); }); commit(); sendOut({ audience: { label: `${fixAge.length} ${fixAge.length === 1 ? 'family' : 'families'} (age criteria)` }, count: fixAge.length, title: 'Class as per age criteria', text: `As per the age criteria for ${NEXT_SESSION} (age as on 31 March ${SY}), your child's application has been moved to the class that fits. Please call us with any questions.` }); V.log(`Moved ${fixAge.length} applications to the age-appropriate class`, { module: MOD }); setTimeout(V.refresh, 400); return `${fixAge.length} applications moved and parents informed`; } } });
    V.ai.strip(pg.ai, ins);
    const sc = V.isGroup() ? null : V.school();
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'In verification', value: rows.length, sub: 'registered → fee paid', icon: 'clipboard-check' },
      { label: 'Documents complete', value: rows.length ? Math.round((docsDone / rows.length) * 100) : 0, suffix: '%', sub: `${docsDone} of ${rows.length} applicants have every file`, icon: 'file' },
      { label: 'AI issues open', value: issues, sub: `${rows.filter((e) => e.ai).length} checked by AI`, tone: issues ? 'bad' : 'good', icon: 'scan' },
      { label: 'Age criteria flags', value: ageBad.length, sub: `as on 31 Mar ${SY}`, tone: ageBad.length ? 'bad' : 'good', icon: 'cap' },
    ])}
    <div class="grid g-21 mt">
      <div class="panel"><div class="panel-h"><div><h3>Document checklist</h3><p>Click a cell to mark a document received · BC birth certificate · PH photo · AA Aadhaar/APAAR · TC transfer certificate · RC report card</p></div></div><div class="panel-b" id="adm-vt"></div></div>
      ${V.ui.panel({ title: 'Age criteria', sub: `Completed age as on 31 March ${SY}${sc ? ' · ' + sc.short : ''}`, flush: true, body: `<table class="tbl"><thead><tr><th>Class</th><th>Age</th><th>Born between</th></tr></thead><tbody>${(sc ? sc.grades : V.GRADES).filter((g) => V.gradeIndex(g) <= V.gradeIndex('9')).map((g) => { const b = band(g); return `<tr><td><b>${gradeLabel(g)}</b></td><td>${b.min}+ to under ${b.max}</td><td class="muted adm-nw">Apr ${SY - b.max} – Mar ${SY - b.min}</td></tr>`; }).join('')}</tbody></table><p class="muted" style="font-size:12px;padding:12px 20px">Nursery to Class 1 follow the state notification; no screening or interview of the child at entry level.</p>` })}
    </div>`;
    const cellsOf = (e) => { const iss = (e.ai && e.ai.issues) || []; return `<div class="adm-docrow">${DOCS.map(([k, l], i) => { const na = !needDocs(e.grade).some((x) => x[0] === k); const on = !!(e.docs || {})[k]; const bad = iss.some((x) => x.k === k); return `<span class="adm-dc ${na ? 'na' : on ? (bad ? 'iss' : 'on') : ''}" ${na ? '' : `data-ract="doc" data-k="${k}"`} data-tip="${V.esc(l + (na ? ' — not needed' : on ? (bad ? ' — issue flagged' : ' — received') : ' — pending'))}">${['BC', 'PH', 'AA', 'TC', 'RC'][i]}</span>`; }).join('')}</div>`; };
    V.ui.table(pg.body.querySelector('#adm-vt'), {
      rows, pageSize: 10, searchKeys: ['child', 'parent', 'phone'], search: 'Search applicant…', initialSort: { key: 'st', dir: -1 },
      columns: [
        { key: 'child', label: 'Applicant', sort: true, render: (e) => `<b class="adm-nw">${V.esc(e.child)}</b><br><small class="muted">${gradeLabel(e.grade)} · ${e.stage}${V.isGroup() ? ' · ' + V.esc(V.schoolName(e.schoolId, true)) : ''}</small>` },
        { key: 'docs', label: 'Documents', render: cellsOf },
        { key: 'age', label: 'Age', sort: (e) => (ageCheck(e).ok ? 1 : 0), render: (e) => { const a = ageCheck(e); return `${V.ui.badge(a.short, a.ok ? 'good' : 'bad')}<br><small class="muted">${a.a.y} y ${a.a.m} m</small>`; } },
        { key: 'st', label: 'AI check', sort: (e) => (e.ai ? (e.ai.issues || []).length + 1 : 0), render: (e) => (!e.ai ? `<span class="muted">Not run</span>` : (e.ai.issues || []).length ? V.ui.badge(`${e.ai.issues.length} issue${e.ai.issues.length > 1 ? 's' : ''}`, 'warn') : V.ui.badge('Clear', 'good')) },
        { key: 'x', label: '', w0: true, render: (e) => `<div class="row gap-s" style="justify-content:flex-end">${e.ai && (e.ai.issues || []).length ? V.ui.btn('Resolve', { kind: 'soft', size: 'xs', attrs: 'data-ract="resolve"' }) : ''}${e.ai ? V.ui.btn('', { kind: 'ai', size: 'xs', icon: 'scan', attrs: 'data-ract="check"', tip: 'Re-check with AI' }) : V.ui.btn('AI check', { kind: 'ai', size: 'xs', icon: 'scan', attrs: 'data-ract="check"' })}</div>` },
      ],
      filters: [{ key: 'f', label: 'Show', options: [{ value: 'docs', label: 'Documents pending' }, { value: 'iss', label: 'AI issues' }, { value: 'age', label: 'Age flags' }, { value: 'none', label: 'Not AI-checked' }], test: (e, v) => (v === 'docs' ? docStats(e).have < docStats(e).need : v === 'iss' ? !!(e.ai && (e.ai.issues || []).length) : v === 'age' ? !ageCheck(e).ok : !e.ai) }, { key: 'stage', label: 'Stage', options: STAGES.slice(2, 6) }],
      onRow: (e) => openEnquiry(e.id, 'docs'),
      actions: {
        doc: (e, el) => { const k = el.dataset.k; e.docs = e.docs || {}; e.docs[k] = !e.docs[k]; if (!e.docs[k] && e.ai) e.ai.issues = (e.ai.issues || []).filter((x) => x.k !== k); touch(e); const l = DOCS.find((x) => x[0] === k)[1]; pushLog(e, `${l} ${e.docs[k] ? 'received' : 'marked pending'}`); rescore(e); commit(); V.log(`${l} ${e.docs[k] ? 'received' : 'marked pending'} for ${e.child}`, { module: MOD, schoolId: e.schoolId }); V.toast(`${l} ${e.docs[k] ? 'received' : 'marked pending'} · ${e.child}`, { tone: 'good' }); V.refresh(); },
        check: async (e, el) => { el.classList.add('busy'); await runAiCheck(e, null, el); V.refresh(); },
        resolve: (e) => resolveModal(e),
      },
      empty: 'No applicants in verification',
    });
  }
  function resolveModal(e) {
    const m = V.ui.modal({ title: `Resolve · ${V.esc(e.child)}`, sub: `${gradeLabel(e.grade)} · ${refNo(e)}`, body: '<div class="adm-res"></div>', actions: [{ label: 'Done', kind: 'primary' }] });
    const drawM = () => {
      const iss = (e.ai && e.ai.issues) || [];
      m.body.querySelector('.adm-res').innerHTML = iss.length ? `<div class="list">${iss.map((x, i) => `<div class="li"><span class="ico warn">${V.icon('alert', 15)}</span><div class="t"><b>${V.esc(x.t)}</b><small>${V.esc(x.fix)}</small></div>${x.k === 'age' ? '' : V.ui.btn('Request re-upload', { kind: 'line', size: 'xs', icon: 'send', act: 'r-up', id: i })}${V.ui.btn('Mark resolved', { kind: 'soft', size: 'xs', icon: 'check', act: 'r-ok', id: i })}</div>`).join('')}</div>` : V.ui.empty('All issues resolved', 'check-circle');
    };
    V.bind(m.el, {
      'r-up': (b) => { const x = e.ai.issues[+b.dataset.id]; requestReupload(e, x.k); drawM(); V.refresh(); },
      'r-ok': (b) => { const x = e.ai.issues.splice(+b.dataset.id, 1)[0]; pushLog(e, 'Issue resolved', x.t); rescore(e); commit(); V.log(`Resolved document issue for ${e.child}: ${x.t}`, { module: MOD, schoolId: e.schoolId }); V.toast('Marked resolved', { tone: 'good' }); drawM(); V.refresh(); },
    });
    drawM();
  }

  /* -------------------------------------------------------------- intents */
  const scopeHi = () => (V.isGroup() ? 'पूरे ग्रुप में' : `${V.school().short} में`);
  V.ai.intent({ id: 'admissions-new', priority: 79,
    match: (t, raw) => ((/\b(daughter|son|beti|beta|child)\b/.test(t) && /\b(nursery|lkg|ukg|class \d+|admission|seat)\b/.test(t)) || /\b(new|add|create|log|register)\s+(an?\s+)?(admission\s+)?enquiry\b/.test(t) ? { raw: raw || t } : null),
    run: (a) => {
      const got = parseEnquiry(a.raw);
      const complete = got.child && got.grade && got.phone && got.parent;
      if (!complete) { setTimeout(() => V.newEnquiry(got), 60); return { text: `Opening a new enquiry${got.child ? ' for **' + (got.child) + '**' : ''} — I filled what I heard; add the missing details.`, hi: `नई एंक्वायरी खोल रही हूँ${got.child ? ' — ' + got.child + ' के लिए' : ''}। जो सुना वो भर दिया है, बाकी जानकारी जोड़ दीजिए।` }; }
      const res = createEnquiry(Object.assign({ schoolId: V.activeSchoolId(), source: 'Walk-in', rel: 'Parent' }, got));
      if (res.err) return { text: res.err, hi: 'एंक्वायरी नहीं बन पाई — कृपया जानकारी जाँचें।' };
      const e = res.e; const ac = ageCheck(e);
      return { text: `Created enquiry **${(e.child)}** — ${gradeLabel(e.grade)} at ${(V.schoolName(e.schoolId, true))}. AI score **${e.score}**, assigned to ${(e.owner)}; WhatsApp acknowledgement sent to ${(first(e.parent))}.${ac.ok ? '' : ` Note: ${ac.short.toLowerCase()} for ${gradeLabel(e.grade)} (${ac.text}).`}`,
        hi: `${e.child} की एंक्वायरी बन गई — ${gradeHi(e.grade)}, ${V.schoolName(e.schoolId, true)}। AI स्कोर ${e.score}, ${first(e.owner)} को सौंपी गई और पेरेंट को WhatsApp पर पुष्टि भेज दी गई।`,
        actions: [{ label: 'Open enquiry', icon: 'eye', run: () => { V.go('admissions/enquiries'); setTimeout(() => openEnquiry(e.id), 150); } }, { label: 'Pipeline', icon: 'kanban', go: 'admissions' }] };
    } });
  V.ai.intent({ id: 'admissions-rte', priority: 79,
    match: (t) => (/\b(lottery|lucky draw)\b/.test(t) || (/\b(rte|ews|dg)\b/.test(t) && /\b(draw|applications?|applicants?|seats?|admissions?|quota|selected|waitlist|results?|status|nursery)\b/.test(t)) ? {} : null),
    run: () => {
      const draws = drawsKv(); const ids = (V.isGroup() ? V.schools() : [V.school()]).filter((s) => V.db.where('rteApps', (a) => a.schoolId === s.id).length).map((s) => s.id);
      if (!ids.length) return { text: 'This campus admits from Class 4, so there is no Nursery RTE lottery.', hi: 'यह कैंपस कक्षा 4 से एडमिशन लेता है, इसलिए नर्सरी RTE लॉटरी लागू नहीं है।' };
      const rows = ids.map((id) => { const apps = V.db.where('rteApps', (a) => a.schoolId === id); return { id, seats: rteSeats(id), apps: apps.length, el: apps.filter((a) => rteCheck(a).ok).length, d: draws[id] }; });
      const pend = rows.filter((r) => !r.d);
      return { text: `RTE 25% (EWS/DG) for Nursery ${NEXT_SESSION}: **${rows.reduce((s, r) => s + r.apps, 0)} applications** for **${rows.reduce((s, r) => s + r.seats, 0)} seats**. ${pend.length ? `Draw pending at ${pend.map((r) => V.schoolName(r.id, true)).join(', ')}.` : 'All draws are done.'}`,
        hi: `नर्सरी ${NEXT_SESSION} के RTE 25% कोटे में ${rows.reduce((s, r) => s + r.apps, 0)} आवेदन और ${rows.reduce((s, r) => s + r.seats, 0)} सीटें हैं। ${pend.length ? `${pend.length} कैंपस में लॉटरी अभी बाकी है।` : 'सभी कैंपस में लॉटरी हो चुकी है।'}`,
        list: rows.map((r) => ({ title: `${V.schoolName(r.id, true)} · ${r.el} eligible for ${r.seats} seats`, sub: r.d ? `Drawn · seed ${r.d.seed} · ${r.d.sel.length} selected${r.d.pub ? ' · published' : ''}` : 'Draw not run yet', icon: 'scale', tone: r.d ? 'good' : 'warn' })),
        actions: [{ label: 'Open RTE lottery', icon: 'scale', go: 'admissions/rte' }] };
    } });
  V.ai.intent({ id: 'admissions-summary', priority: 76,
    match: (t) => (/\b(admissions?|enquir(y|ies)|leads?|pipeline|conversion|dakhila|pravesh)\b/.test(t) && !/\b(rte|lottery|seats?|vacanc|waitlist)\b/.test(t) ? {} : null),
    run: () => {
      const list = enq(); list.forEach(rescore); const open = list.filter(isOpen); const t = todayIso();
      const due = V.sortBy(open.filter((e) => e.due && e.due <= t), (e) => -e.score); const wk = list.filter((e) => e.createdAt > V.iso(V.addDays(V.today, -7))).length; const conf = confirmedOf(list);
      return { text: `${(V.scopeLabel())}: **${open.length} open enquiries** (${wk} new this week), **${conf} confirmed** for ${NEXT_SESSION}. ${due.length ? `**${due.length} follow-ups** are due — the hottest is ${(due[0].child)} (score ${due[0].score}).` : 'No follow-ups are due.'}`,
        hi: `${scopeHi()} ${open.length} एंक्वायरी खुली हैं, इस हफ़्ते ${wk} नई आईं और ${NEXT_SESSION} के लिए ${conf} एडमिशन पक्के हो चुके हैं। ${due.length ? `${due.length} फ़ॉलो-अप आज बाकी हैं।` : 'आज कोई फ़ॉलो-अप बाकी नहीं है।'}`,
        list: due.slice(0, 5).map((e) => ({ title: `${e.child} · ${gradeLabel(e.grade)}`, sub: `${e.stage} · score ${e.score} · ${nba(e).label}`, icon: 'user-plus', tone: scoreTone(e.score) })),
        actions: [{ label: 'Open pipeline', icon: 'kanban', go: 'admissions' }, due.length ? { label: `Run ${Math.min(due.length, 5)} next actions`, icon: 'sparkles', run: () => { due.slice(0, 5).forEach((e) => doNba(e, () => {})); V.go('admissions'); } } : null].filter(Boolean) };
    } });
  V.ai.intent({ id: 'admissions-seats', priority: 75,
    match: (t) => (/\b(seats?|vacanc(y|ies)|waitlist|waiting list|capacity)\b/.test(t) && !/\b(bus|buses|hostel|van|route|transport|bed|beds|library|hall|auditorium)\b/.test(t) ? { cls: V.ai.parseClass(t) } : null),
    run: (a) => {
      const list = enq(); const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
      let rows = []; sids.forEach((sid) => seatRows(sid, list).forEach((r) => rows.push(Object.assign({ sid }, r))));
      if (a.cls) rows = rows.filter((r) => r.g === a.cls.grade);
      const free = rows.reduce((s, r) => s + r.free, 0); const wait = rows.reduce((s, r) => s + r.wait, 0);
      const label = a.cls ? gradeLabel(a.cls.grade) : 'all classes';
      return { text: `${NEXT_SESSION}, ${label}: **${free} vacant seats**${wait ? ` and **${wait} on the waitlist**` : ''} ${sids.length > 1 ? 'across ' + sids.length + ' campuses' : 'at ' + (V.schoolName(sids[0], true))}.`,
        hi: `${NEXT_SESSION} में ${a.cls ? gradeHi(a.cls.grade) : 'सभी कक्षाओं'} की ${free} सीटें खाली हैं${wait ? ` और ${wait} बच्चे वेटिंग लिस्ट में हैं` : ''}।`,
        list: V.sortBy(rows.filter((r) => r.free || r.wait), (r) => -r.wait - r.free / 100).slice(0, 6).map((r) => ({ title: `${V.schoolName(r.sid, true)} · ${gradeLabel(r.g)}`, sub: `${r.free} vacant of ${r.cap} · ${r.conf} confirmed${r.wait ? ' · ' + r.wait + ' waitlisted' : ''}`, icon: 'layers', tone: r.wait ? 'warn' : 'good' })),
        actions: [{ label: 'Seat matrix', icon: 'layers', go: 'admissions/funnel' }] };
    } });

  /* --------------------------------------------------------- live events */
  (V.live = V.live || []).push(() => {
    if (!V.db.has('enquiries') || Math.random() < 0.35) return null;
    const pool = V.isGroup() ? V.schools() : [V.school()]; const sc = pool[Math.floor(Math.random() * pool.length)];
    const r = V.seeded(Date.now() % 1e9);
    const grade = r.weighted(GRADE_W[sc.id] || GRADE_W.std); const gender = r.chance(0.5) ? 'F' : 'M'; const sur = r.pick(V.names.surnames); const rel = r.chance(0.6) ? 'Mother' : 'Father'; const pf = r.pick(rel === 'Mother' ? V.names.women : V.names.men);
    const b = band(grade); const dob = V.addDays(new Date(SY - b.max, 3, 1), r.int(20, 340));
    const res = createEnquiry({ schoolId: sc.id, child: `${r.pick(gender === 'F' ? V.names.girls : V.names.boys)} ${sur}`, gender, dob: V.iso(dob), grade, parent: `${pf} ${sur}`, rel, phone: r.pick(['98', '99', '97', '88']) + r.digits(8), email: `${pf.toLowerCase()}.${sur.toLowerCase().replace(/[^a-z]/g, '')}@gmail.com`, area: r.pick(sc.areas), source: r.pick(['Website', 'Search ads', 'Social', 'Website']), notes: 'Web form · prefers a Saturday tour' }, true);
    if (res.err) return null;
    return { title: 'New admission enquiry', text: `${res.e.child} · ${gradeLabel(grade)} · ${sc.short} · AI score ${res.e.score} (${res.e.source.toLowerCase()})`, tone: 'info', icon: 'user-plus', schoolId: sc.id, href: 'admissions/enquiries?focus=week' };
  });

  /* ------------------------------------------------------------- register */
  V.register({
    id: MOD, title: 'Admissions', group: 'students', order: 1, icon: 'user-plus',
    aliases: ['admission', 'admissions', 'enquiry', 'enquiries', 'leads', 'pipeline', 'rte', 'lottery', 'seats', 'waitlist', 'dakhila', 'pravesh'],
    badge: () => { if (!V.db.has('enquiries')) return null; const t = todayIso(); const n = enq((e) => isOpen(e) && e.due && e.due <= t).length; return n || null; },
    seed() {
      if (!V.db.has('enquiries')) seedEnquiries();
      if (!V.db.has('rteApps')) seedRte();
    },
    render,
    search(q) {
      const s = String(q || '').toLowerCase().trim(); if (s.length < 2) return [];
      return enq((e) => e.child.toLowerCase().includes(s) || e.parent.toLowerCase().includes(s) || e.phone.includes(s.replace(/\D/g, '') || '~')).slice(0, 6)
        .map((e) => ({ title: e.child, sub: `Enquiry · ${gradeLabel(e.grade)} · ${e.stage} · ${V.schoolName(e.schoolId, true)}`, icon: 'user-plus', run: () => { V.go('admissions/enquiries'); setTimeout(() => openEnquiry(e.id), 150); } }));
    },
    quick: [
      { label: 'New admission enquiry', icon: 'user-plus', run: () => V.newEnquiry() },
      { label: 'Admissions follow-ups due', icon: 'clock', run: () => V.go('admissions/enquiries?focus=due') },
      { label: 'Run RTE lottery', icon: 'scale', run: () => V.go('admissions/rte') },
    ],
  });

  V.css('admissions', `
.adm-kb .kb { grid-auto-columns: minmax(214px, 1fr); }
.adm-kb .kb-c { padding: 11px 12px; }
.adm-kc-t { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.adm-kc-t b { font-weight: 600; font-size: 13.5px; line-height: 1.25; }
.adm-kc-m { color: var(--ink-3); font-size: 12px; margin-top: 3px; }
.adm-kc-f { display: flex; align-items: center; gap: 8px; margin-top: 9px; font-size: 11.5px; color: var(--ink-3); }
.adm-kc-f > span:last-child { margin-left: auto; white-space: nowrap; }
.adm-src { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.adm-src svg { opacity: .7; }
.adm-sc { display: inline-grid; place-items: center; min-width: 30px; height: 22px; padding: 0 6px; border-radius: 7px; font-size: 12px; font-weight: 650; font-variant-numeric: tabular-nums; flex: none; }
.adm-sc.good { background: var(--good-soft); color: var(--good); } .adm-sc.warn { background: var(--warn-soft); color: var(--warn); } .adm-sc.bad { background: var(--bad-soft); color: var(--bad); }
.adm-sib { font-size: 11px; font-weight: 600; color: var(--brand-ink); background: var(--brand-soft); padding: 2px 7px; border-radius: 6px; }
.adm-late { color: var(--bad) !important; font-weight: 560; }
.adm-sibt { color: var(--brand-ink); font-weight: 560; }
.adm-nw { white-space: nowrap; }
.adm-more { font-size: 12px; font-weight: 560; color: var(--ink-2); padding: 8px; border-radius: 10px; text-align: center; width: 100%; }
.adm-more:hover { background: var(--panel-3); color: var(--ink); }
.adm-kb-empty { border: 1.5px dashed var(--line-2); border-radius: 12px; padding: 18px 8px; text-align: center; font-size: 12px; color: var(--ink-4); }
.adm-due { font-size: 12px; color: var(--ink-3); white-space: nowrap; }
.adm-auto-m { display: flex; flex-direction: column; align-items: flex-end; text-align: right; font-size: 12px; min-width: 190px; }
.adm-auto-m b { font-weight: 600; font-size: 12.5px; } .adm-auto-m small { color: var(--ink-3); }
.adm-flash { animation: admFlash 1.8s var(--ease-out); border-radius: var(--r-xl); }
@keyframes admFlash { 0%, 45% { box-shadow: 0 0 0 3px var(--brand-soft); } 100% { box-shadow: 0 0 0 0 transparent; } }
.adm-steps { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.adm-step { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; font-size: 11.5px; color: var(--ink-3); padding: 0; text-align: left; }
.adm-step i { display: block; width: 100%; height: 5px; border-radius: 3px; background: var(--panel-3); transition: background .2s; }
.adm-step.done i { background: var(--ink-3); } .adm-step.on i { background: var(--brand); } .adm-step.on { color: var(--ink); font-weight: 600; } .adm-step.lost i { background: var(--bad-soft); }
.adm-step:hover i { background: var(--ink-4); }
.adm-nba { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 16px; background: var(--ai-soft); }
.adm-nba .t { flex: 1; min-width: 0; } .adm-nba small { color: var(--ai); font-weight: 600; font-size: 11.5px; } .adm-nba b { display: block; font-size: 14.5px; font-weight: 640; margin-top: 1px; } .adm-nba p { font-size: 12.5px; color: var(--ink-2); margin-top: 2px; }
.adm-link { color: var(--brand-ink); font-weight: 560; font-size: inherit; padding: 0; margin-left: 6px; } .adm-link:hover { text-decoration: underline; }
.adm-msg { min-height: 120px; padding: 14px 16px; border-radius: 16px 16px 16px 4px; background: var(--panel-2); font-size: 14px; line-height: 1.6; outline: none; white-space: pre-wrap; }
.adm-msg:focus { box-shadow: 0 0 0 2px var(--brand-soft); }
.adm-parts { display: flex; flex-direction: column; gap: 9px; }
.adm-part { display: grid; grid-template-columns: minmax(0, 1.5fr) 1fr 40px; gap: 12px; align-items: center; font-size: 13px; } .adm-part span { color: var(--ink-2); }
.adm-pbar { height: 8px; border-radius: 4px; background: var(--panel-2); overflow: hidden; } .adm-pbar i { display: block; height: 100%; border-radius: 4px; background: var(--good); } .adm-pbar.neg i { background: var(--bad); }
.adm-part b { text-align: right; font-variant-numeric: tabular-nums; } .adm-part b.pos { color: var(--good); } .adm-part b.neg { color: var(--bad); } .adm-part.base { border-top: 1px solid var(--line); padding-top: 9px; }
.adm-aibox { padding: 14px 16px; border-radius: 16px; background: var(--ai-soft); } .adm-aibox .li { padding: 8px 0; } .adm-aibox .li + .li { border-color: var(--line); }
.adm-funnel { display: flex; flex-direction: column; gap: 10px; }
.adm-fr { display: grid; grid-template-columns: 96px 1fr 36px 40px; align-items: center; gap: 12px; font-size: 13px; } .adm-fr .l { color: var(--ink-2); } .adm-fr b { text-align: right; font-variant-numeric: tabular-nums; } .adm-fr small { color: var(--ink-3); text-align: right; }
.adm-fb { height: 24px; display: flex; justify-content: center; } .adm-fb i { display: block; height: 100%; border-radius: 6px; animation: admGrow .9s var(--ease-out) both; }
@keyframes admGrow { from { transform: scaleX(0); } }
.adm-wl { color: var(--brand-ink); }
.adm-mx td, .adm-mx th { padding: 7px 10px; }
.adm-cell { position: relative; display: inline-flex; align-items: baseline; justify-content: center; gap: 5px; min-width: 88px; padding: 6px 8px 8px; border-radius: 10px; background: var(--panel-2); font-variant-numeric: tabular-nums; font-weight: 600; font-size: 13px; overflow: hidden; }
.adm-cell::after { content: ""; position: absolute; left: 0; bottom: 0; height: 3px; width: var(--f); background: var(--c); }
.adm-cell small { color: var(--ink-3); font-weight: 450; } .adm-cell em { font-style: normal; font-size: 11px; font-weight: 650; color: var(--brand-ink); }
.adm-drum { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 22px 16px; border-radius: 18px; background: var(--panel-2); text-align: center; }
.adm-drum-n { font-size: 46px; line-height: 1.05; font-weight: 300; letter-spacing: -.03em; font-variant-numeric: tabular-nums; } .adm-drum-n small { font-size: 15px; color: var(--ink-3); font-weight: 450; letter-spacing: 0; }
.adm-drum > small { color: var(--ink-3); font-size: 12px; }
.adm-bands-h { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 4px; }
.adm-bands-h small, .adm-bands > p { color: var(--ink-3); font-size: 12px; }
.adm-bands > p { margin-top: 10px; }
.adm-band { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) 52px; gap: 14px; align-items: center; padding: 11px 0; border-top: 1px solid var(--line); }
.adm-bands-h + .adm-band { border-top: 0; }
.adm-band b { display: block; font-size: 13px; } .adm-band small { color: var(--ink-3); font-size: 12px; }
.adm-band .num { text-align: right; font-weight: 650; } .adm-band .num small { font-weight: 400; }
.adm-bbar { position: relative; height: 8px; border-radius: 8px; background: var(--panel-2); overflow: hidden; }
.adm-bbar i { position: absolute; inset: 0 auto 0 0; border-radius: 8px; background: var(--panel-3); }
.adm-bbar i.s { background: var(--brand); }
.adm-drum.spin .adm-drum-n { color: var(--brand); }
.adm-picks { display: flex; flex-wrap: wrap; gap: 6px; }
.adm-pick { font-size: 12px; font-weight: 600; padding: 4px 9px; border-radius: 8px; background: var(--good-soft); color: var(--good); font-variant-numeric: tabular-nums; animation: admPop .35s var(--ease-out) both; animation-delay: calc(var(--i) * 14ms); }
.adm-pick.in { background: var(--ink); color: var(--panel); }
@keyframes admPop { from { transform: scale(.6); opacity: 0; } }
.adm-docrow { display: flex; gap: 4px; }
.adm-dc { width: 28px; height: 26px; border-radius: 8px; display: grid; place-items: center; background: var(--panel-2); color: var(--ink-4); font-size: 10.5px; font-weight: 650; cursor: pointer; transition: background .15s; }
.adm-dc:hover { background: var(--panel-3); }
.adm-dc.on { background: var(--good-soft); color: var(--good); } .adm-dc.iss { background: var(--warn-soft); color: var(--warn); } .adm-dc.na { opacity: .35; cursor: default; }
@media (max-width: 1100px) { .adm-steps span { display: none; } .adm-auto-m { display: none; } }
`);
})();

/* Calendar — month grid with AI clash detection, academic-year timeline with "Publish to parents", house points
   (Agni / Prithvi / Vayu / Jal), clubs, competitions and an achievements wall, and an AI PTM slot scheduler.
   Uses the core `events` collection (session dates are added once, src:'cal'). Collections: houseAwards, clubs,
   competitions, achievements, ptmPlans. kv: calSeeded, calPublished, calDismissed, calAuto, housePoints (shared with
   wellbeing). Exposes V.awardHousePoints(). PTM bookings are derived per family from hashes; only edits persist. */
(function () {
  'use strict';
  const V = window.V;
  const M = 'calendar';
  const TYPES = ['Event', 'Exam', 'PTM', 'Meeting', 'Holiday', 'Safety', 'Sports'];
  const TC = { Event: 'var(--s1)', Exam: 'var(--s8)', PTM: 'var(--s7)', Meeting: 'var(--s4)', Holiday: 'var(--s3)', Safety: 'var(--s2)', Sports: 'var(--s6)' };
  const TTONE = { Event: 'info', Exam: 'bad', PTM: 'ai', Meeting: 'warn', Holiday: 'good', Safety: 'brand', Sports: 'good' };
  const HC = { Agni: 'var(--s8)', Prithvi: 'var(--s6)', Vayu: 'var(--s4)', Jal: 'var(--s1)' };
  const ML = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const LEVELS = ['School', 'Inter-school', 'Zonal', 'District', 'State', 'National', 'International'];
  const CATS = ['Sports', 'Academic', 'Arts', 'Debate & MUN', 'Community'];
  const DEFAULT_VENUE = { Event: 'Auditorium', Exam: 'Exam hall', PTM: 'Classrooms', Meeting: 'Conference room', Holiday: '—', Safety: 'All blocks', Sports: 'Main ground' };

  /* ---------------------------------------------------------------- helpers */
  const sy = () => V.sessionStart.getFullYear();
  const A = (m, d) => V.iso(new Date(m >= 4 ? sy() : sy() + 1, m - 1, d));
  const todayIso = () => V.iso(V.today);
  const off = (n) => V.iso(V.addDays(V.today, n));
  const short = (id) => (id ? (V.schoolOf(id) || {}).short || '' : 'All campuses');
  const endOf = (e) => e.end || e.date;
  const covers = (e, d) => d >= e.date && d <= endOf(e);
  const dow = (d) => V.parseISO(d).getDay();
  const forSchool = (e, sid) => e.schoolId == null || e.schoolId === sid;
  const scopeSids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const evAll = () => V.db.all('events');
  const mins = (t) => { if (!t || t === '—') return null; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const fmtTime = (t) => { const x = mins(t); if (x == null) return 'All day'; const h = Math.floor(x / 60), m = x % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`; };
  const isBoarding = (sid) => !!(V.schoolOf(sid) || {}).boarding;
  const isJunior = (sid) => !((V.schoolOf(sid) || {}).grades || []).includes('12');
  const holidaysFor = (sid) => evAll().filter((e) => e.type === 'Holiday' && forSchool(e, sid));
  const holidayOn = (d, sid, list) => (list || holidaysFor(sid)).find((h) => covers(h, d));
  const range = (e) => (e.end ? `${V.fmt.date(e.date, 'short')} – ${V.fmt.date(e.end, 'short')}` : V.fmt.date(e.date, 'day'));
  const plain = (s) => String(s).replace(/\*\*/g, '');
  const B = V.ui.btn;
  let stuIdx = null;
  const stuOf = (sid, g, sec) => {
    if (!stuIdx) stuIdx = V.groupBy(V.db.all('students').filter((s) => s.status === 'Active'), (s) => `${s.schoolId}|${s.grade}|${s.section}`);
    return stuIdx[`${sid}|${g}|${sec}`] || [];
  };
  const families = (sid) => (sid ? V.db.all('students').filter((s) => s.schoolId === sid && s.status === 'Active').length : V.db.all('students').filter((s) => s.status === 'Active').length);

  /* ------------------------------------------------------------------- seed */
  const HOLS = [[4, 3, 'Good Friday'], [4, 14, 'Dr. Ambedkar Jayanti'], [5, 1, 'Buddha Purnima'], [8, 15, 'Independence Day'], [8, 28, 'Raksha Bandhan'], [9, 4, 'Janmashtami'], [10, 2, 'Gandhi Jayanti'], [10, 20, 'Dussehra'], [11, 24, 'Guru Nanak Jayanti'], [12, 25, 'Christmas'], [1, 26, 'Republic Day'], [3, 6, 'Maha Shivratri'], [3, 22, 'Holi']];
  const HEVENTS = ['Inter-house quiz', 'Inter-house football final', 'Inter-house debate', 'Rangoli competition', 'Cleanliness drive', 'Inter-house athletics relay', 'Hindi elocution', 'Science model contest', 'Inter-house kabaddi', 'Group song competition', 'Spell bee', 'Inter-house chess'];
  const JHEVENTS = ['Storytelling', 'Rangoli competition', 'Cleanliness drive', 'Inter-house athletics relay', 'Group song competition', 'Spell bee', 'Hindi kavita path', 'Fancy dress parade', 'Best-kept classroom'];
  const CLUBS = [['Robotics & coding', 'Club', 'Robotics lab', 6, 12], ['Eco club', 'Club', 'Biology lab', 4, 10], ['Quiz club', 'Club', 'Library', 6, 12], ['Hindustani vocal', 'Club', 'Music room', 4, 12], ['Western dance', 'Club', 'Dance studio', 4, 10], ['Theatre', 'Club', 'Auditorium', 6, 12], ['Art & craft', 'Club', 'Art room', 1, 8], ['Astronomy', 'Club', 'Physics lab', 8, 12], ['Model UN', 'Club', 'Seminar room', 9, 12], ['Heritage club', 'Club', 'History room', 6, 10], ['Football (U-14)', 'Team', 'Main ground', 6, 8], ['Basketball (U-17)', 'Team', 'Sports complex', 9, 12], ['Cricket (U-15)', 'Team', 'Main ground', 7, 9], ['Athletics squad', 'Team', 'Track', 4, 12], ['Kabaddi', 'Team', 'Main ground', 6, 12], ['Chess', 'Team', 'Library', 3, 12], ['Yoga', 'Team', 'Yoga hall', 1, 12], ['Skating', 'Team', 'Skating rink', 1, 8]];
  const JCLUBS = [['Little scientists', 'Club', 'Activity room', 3, 5], ['Storytelling', 'Club', 'Library', 1, 5], ['Art & craft', 'Club', 'Art room', 1, 5], ['Dance & movement', 'Club', 'Dance studio', 1, 5], ['Chess', 'Team', 'Library', 3, 5], ['Skating', 'Team', 'Skating rink', 1, 5], ['Yoga', 'Team', 'Yoga hall', 1, 5], ['Athletics squad', 'Team', 'Main ground', 3, 5]];
  const COMPS = [['National Science Olympiad', 'National', 'Academic'], ['International Maths Olympiad', 'International', 'Academic'], ['CBSE cluster athletics meet', 'Zonal', 'Sports'], ['District chess tournament (U-14)', 'District', 'Sports'], ['Inter-school MUN', 'Inter-school', 'Debate & MUN'], ['Young Coders hackathon', 'State', 'Academic'], ['Hindi kavita path pratiyogita', 'District', 'Arts'], ['Inter-school painting — Art on the Wall', 'Zonal', 'Arts'], ['State judo championship', 'State', 'Sports']];
  const JCOMPS = [['Little Einstein science fair', 'Inter-school', 'Academic'], ['Junior spell bee', 'District', 'Academic'], ['Colour the City painting contest', 'District', 'Arts'], ['Kids athletics meet', 'Zonal', 'Sports'], ['Storytelling championship', 'Inter-school', 'Arts']];
  const ACH = { Sports: [['State judo championship', 'State'], ['CBSE cluster athletics — 100 m', 'Zonal'], ['District chess tournament (U-14)', 'District'], ['Zonal badminton (U-17)', 'Zonal'], ['State skating championship', 'State'], ['National yoga championship', 'National']], Academic: [['National Science Olympiad', 'National'], ['International Maths Olympiad', 'International'], ['Regional quiz championship', 'Zonal'], ['Young Coders hackathon', 'State']], Arts: [['Inter-school painting — Art on the Wall', 'Zonal'], ['Hindi kavita path pratiyogita', 'District'], ['Kathak — state round', 'State'], ['Inter-school theatre festival', 'Inter-school']], 'Debate & MUN': [['Inter-school MUN', 'Inter-school'], ['Inter-school English debate', 'Zonal']], Community: [['City clean-air drive', 'District'], ['Scouts & guides — Rajya Puraskar', 'State']] };
  const JACH = { Sports: [['Kids athletics meet — 50 m', 'Zonal'], ['District skating (U-10)', 'District']], Academic: [['Junior spell bee', 'District'], ['Little Einstein science fair', 'Inter-school']], Arts: [['Colour the City painting contest', 'District'], ['Storytelling championship', 'Inter-school']] };
  const POS = { Sports: ['Gold', 'Silver', 'Bronze'], Academic: ['Gold', 'Winner', 'Merit certificate', 'Selected'], Arts: ['First prize', 'Second prize', 'Special mention'], 'Debate & MUN': ['Best Delegate', 'Best speaker', 'Runner-up'], Community: ['Winner', 'Selected'] };

  function seed() {
    if (V.db.has('events') && !V.kv('calSeeded', 0)) seedEvents();
    if (!V.db.has('houseAwards')) seedHouses();
    if (!V.db.has('clubs')) seedActivities();
    if (!V.db.has('ptmPlans')) seedPtm();
  }
  function seedEvents() {
    const evs = V.db.all('events'); const add = []; let n = 0;
    const ev = (sid, date, time, title, type, venue, x) => { add.push(Object.assign({ id: `ev-c${++n}`, schoolId: sid, date, time, title, type, venue, src: 'cal' }, x || {})); };
    evs.filter((e) => e.type === 'Holiday' && /^Winter break/.test(e.title)).forEach((e) => { e.title = 'Winter break'; e.end = V.iso(V.addDays(V.parseISO(e.date), isBoarding(e.schoolId) ? 24 : 10)); });
    HOLS.forEach(([m, d, t]) => ev(null, A(m, d), '—', t, 'Holiday', '—'));
    ev(null, A(11, 7), '—', 'Diwali break', 'Holiday', '—', { end: A(11, 10) });
    V.schools().forEach((sc) => {
      const sid = sc.id, senior = sc.grades.includes('12'), jr = !senior;
      ev(sid, sc.boarding ? A(6, 1) : A(5, 20), '—', 'Summer break', 'Holiday', '—', { end: A(6, 30) });
    });
    const isOff = (d, sid) => dow(d) === 0 || evs.concat(add).some((h) => h.type === 'Holiday' && forSchool(h, sid) && covers(h, d));
    const work = (k, sid) => { let d = V.addDays(V.today, k); for (let i = 0; i < 25 && isOff(V.iso(d), sid); i++) d = V.addDays(d, 1); return V.iso(d); };
    V.schools().forEach((sc) => {
      const sid = sc.id, senior = sc.grades.includes('12'), jr = !senior;
      ev(sid, A(4, 25), '09:00', 'Orientation PTM — new session', 'PTM', 'Classrooms');
      ev(sid, A(7, 8), '09:30', 'Investiture ceremony — student council', 'Event', 'Auditorium');
      ev(sid, A(7, 13), '08:30', jr ? 'Term assessment 1' : 'Periodic Test 1', 'Exam', 'Classrooms', { end: A(7, 18) });
      ev(sid, A(7, 25), '09:00', jr ? 'PTM — term assessment 1 review' : 'PTM — Periodic Test 1 review', 'PTM', 'Classrooms');
      ev(sid, A(8, 7), '10:00', 'Bus evacuation drill', 'Safety', 'Bus bay');
      ev(sid, A(9, 5), '11:00', 'Teachers’ Day celebration', 'Event', 'Auditorium');
      ev(sid, A(9, 14), '08:30', jr ? 'Mid-term assessment' : 'Half-yearly examinations', 'Exam', 'Exam hall', { end: A(9, 25) });
      ev(sid, A(10, 10), '09:00', jr ? 'PTM — mid-term report cards' : 'PTM — half-yearly results', 'PTM', 'Classrooms');
      ev(sid, A(11, 14), '10:00', 'Children’s Day carnival', 'Event', 'Main ground');
      ev(sid, A(11, 16), '08:30', jr ? 'Term assessment 2' : 'Periodic Test 2', 'Exam', 'Classrooms', { end: A(11, 21) });
      ev(sid, { dwk: A(11, 28), ggn: A(10, 31), nda: A(1, 16), ddn: A(10, 24), lko: A(1, 23) }[sid] || A(1, 16), '08:30', 'Annual sports day', 'Sports', 'Main ground');
      ev(sid, off(7), '17:30', 'Annual Day — “Rang Manch”', 'Event', 'Auditorium', { mod: V.at(12, 0, -4) });
      ev(sid, work(10, sid), '13:30', senior ? 'Inter-house quiz — finals' : 'Inter-house storytelling', 'Event', 'Auditorium');
      ev(sid, work(16, sid), '11:00', 'Road safety workshop with traffic police', 'Safety', 'Auditorium');
      ev(sid, A(1, 9), '11:00', 'School Management Committee meeting', 'Meeting', 'Conference room');
      if (senior) {
        ev(sid, A(1, 18), '09:00', 'Pre-board II (X, XII)', 'Exam', 'Exam hall', { end: A(1, 29) });
        ev(sid, A(2, 17), '10:30', 'CBSE board examinations (X, XII)', 'Exam', 'Board centre', { end: A(3, 31) });
        ev(sid, A(2, 22), '08:30', 'Annual examinations (VI–IX, XI)', 'Exam', 'Exam hall', { end: A(3, 10) });
        ev(sid, work(37, sid), '09:00', 'PTM — pre-board results (Classes 9–12)', 'PTM', 'Classrooms', { mod: V.at(15, 0, -2) });
      } else {
        ev(sid, A(3, 1), '08:30', 'Annual assessment (Classes 1–5)', 'Exam', 'Classrooms', { end: A(3, 12) });
        ev(sid, work(37, sid), '09:00', 'PTM — progress review (Classes 4–5)', 'PTM', 'Classrooms', { mod: V.at(15, 0, -2) });
      }
      ev(sid, A(3, 27), '09:00', 'Result day & report cards', 'PTM', 'Classrooms');
    });
    // deliberate real-world clashes for the AI to catch
    ev('dwk', off(8), '10:00', 'Inter-school basketball — zonal quarter-final', 'Sports', 'Sports complex', { mod: V.at(18, 20, -1) });
    ev('ggn', off(12), '10:00', 'Dance workshop (Classes 6–8)', 'Event', 'Atrium', { mod: V.at(11, 40, -2) });
    ev('nda', off(21), '10:00', 'Robotics club — winter workshop', 'Event', 'Robotics lab', { mod: V.at(16, 5, -3) });
    ev(null, off(2), '10:00', 'Academic heads’ workshop — new assessment policy', 'Meeting', 'Head office, New Delhi', { mod: V.at(9, 30, -1) });
    add.forEach((e) => evs.push(e));
    const pub = {}; V.schools().forEach((sc) => { pub[sc.id] = { at: V.at(17, 0, -12), by: sc.principal || 'Principal', n: evs.filter((e) => forSchool(e, sc.id)).length }; });
    V.kvSet('calPublished', pub);
    V.kvSet('calSeeded', 1);
  }
  const housePts = () => {
    const hp = V.kv('housePoints', {});
    V.schools().forEach((sc) => { if (!hp[sc.id]) { const r = V.seeded(V.hash('hp|' + sc.id)); hp[sc.id] = Object.fromEntries(V.HOUSES.map((h) => [h, r.int(1120, 1340)])); } });
    return hp;
  };
  function seedHouses() {
    housePts();
    const r = V.seeded(77302); const out = []; const span = Math.max(40, V.daysBetween(V.sessionStart, V.today) - 15);
    V.schools().forEach((sc) => {
      const pool = sc.grades.includes('12') ? HEVENTS : JHEVENTS;
      r.sample(pool, 8).forEach((t, i) => {
        let d = V.addDays(V.sessionStart, 18 + Math.round(span * (i + r.float(0, 0.8)) / 8));
        if ((d.getMonth() === 4 && d.getDate() >= 20) || d.getMonth() === 5) d = V.parseISO(A(7, 3 + i));
        if (d.getDay() === 0) d = V.addDays(d, -1);
        const ago = -V.daysBetween(d, V.today); const hs = r.shuffle(V.HOUSES.slice());
        out.push({ id: `ha-${sc.id}-${i + 1}`, schoolId: sc.id, house: hs[0], points: r.pick([25, 25, 50, 30]), reason: `${t} — winner`, src: 'Event', by: 'Activities coordinator', date: V.iso(d), at: V.at(13, 0, ago) });
        if (r.chance(0.55)) out.push({ id: `ha-${sc.id}-${i + 1}r`, schoolId: sc.id, house: hs[1], points: 10, reason: `${t} — runner-up`, src: 'Event', by: 'Activities coordinator', date: V.iso(d), at: V.at(13, 1, ago) });
      });
    });
    out.sort((a, b) => b.at - a.at);
    V.db.set('houseAwards', out);
  }
  function seedActivities() {
    const r = V.seeded(77303); const clubs = [], comps = [], ach = [];
    V.schools().forEach((sc) => {
      const sid = sc.id, jr = !sc.grades.includes('12');
      const staff = V.db.where('staff', (s) => s.schoolId === sid && s.type === 'Teaching' && s.role !== 'Principal');
      const pe = staff.filter((s) => /physical|sport/i.test(s.subject || '') || /sport|pe\b/i.test(s.role || ''));
      const maxG = Math.max(...sc.grades.map((g) => +g || 0));
      const list = jr ? JCLUBS : r.sample(CLUBS, 11);
      list.forEach(([name, kind, venue, g0, g1], i) => {
        const cap = kind === 'Team' ? 24 : 40; const full = /Theatre|Robotics|Skating/.test(name) && r.chance(0.8);
        const lead = (kind === 'Team' && pe.length ? r.pick(pe) : r.pick(staff)) || {};
        clubs.push({ id: `cl-${sid}-${i + 1}`, schoolId: sid, name, kind, venue, grades: `Classes ${g0}–${Math.min(g1, maxG)}`, lead: lead.name || 'Activity teacher', day: r.pick(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']), time: /Yoga|Athletics/.test(name) ? '07:10' : r.pick(['14:40', '15:00', '15:20']), members: full ? cap : r.int(Math.round(cap * 0.45), cap - 3), cap, wait: full ? r.int(6, 14) : 0 });
      });
      const cl = jr ? JCOMPS : r.sample(COMPS, 6);
      cl.forEach(([title, level, cat], i) => {
        const past = i < 2; const date = past ? off(-r.int(12, 70)) : off(r.int(9, 48)); const st = past ? 'Result in' : i === 2 ? 'Registered' : 'Entries open';
        comps.push({ id: `cp-${sid}-${i + 1}`, schoolId: sid, title, level, cat, date, deadline: st === 'Entries open' ? off(i === 3 ? 6 : r.int(8, 20)) : null, status: st, entries: st === 'Entries open' ? r.int(4, 14) : r.int(8, 30), result: past ? r.pick(['2 golds, 1 silver', '1 gold, 2 bronze', 'Runner-up trophy', '3 merit certificates', 'Best school award']) : '' });
      });
      const pool = V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active' && V.gradeIndex(s.grade) >= (jr ? 5 : 7));
      const top = V.sortBy(pool, (s) => -(s.score || 0) + r.int(0, 30)).slice(0, 40);
      const bank = jr ? JACH : ACH;
      for (let i = 0; i < 7; i++) {
        const cat = r.weighted(Object.keys(bank).map((c) => [c, c === 'Sports' ? 4 : c === 'Academic' ? 3 : 2]));
        const [title, level] = r.pick(bank[cat]); const s = top[i * 5 % top.length] || r.pick(pool); if (!s) continue;
        const ago = r.int(3, 190); const date = off(-ago);
        ach.push({ id: `ac-${sid}-${i + 1}`, schoolId: sid, studentId: s.id, title, level, cat, pos: r.pick(POS[cat]), date, shared: ago > 21 });
      }
    });
    V.db.set('clubs', clubs); V.db.set('competitions', comps); V.db.set('achievements', ach);
  }
  function seedPtm() {
    const out = [];
    V.schools().forEach((sc) => {
      const e = V.db.find('events', (x) => x.schoolId === sc.id && x.type === 'PTM' && x.date === off(2)) || V.db.find('events', (x) => x.schoolId === sc.id && x.type === 'PTM' && x.date >= todayIso());
      if (e) out.push({ id: `ptm-${e.id}`, schoolId: sc.id, eventId: e.id, generated: true, at: V.at(16, 10, -6), invitedAt: V.at(17, 0, -5), reminded: false, called: false, rem: {}, ov: {} });
    });
    V.db.set('ptmPlans', out);
  }
  const autoRules = () => V.kv('calAuto', () => [
    { id: 'clash', area: 'cal', rule: 'Scan the next 60 days for clashes every night', channel: 'Principal’s dashboard + bell', on: true, last: V.at(23, 30, -1), effect: 'Flagged 5 clashes' },
    { id: 'hol', area: 'cal', rule: 'Holiday notice to parents 3 days before', channel: 'Parent app + WhatsApp', on: true, last: V.at(18, 0, -11), effect: 'Sent the Guru Nanak Jayanti notice' },
    { id: 'eve', area: 'cal', rule: 'Day-before reminder for exams, PTMs and events', channel: 'Parent app + SMS', on: true, last: V.at(18, 0, -1), effect: 'Reminded parents about 6 events' },
    { id: 'digest', area: 'cal', rule: 'Weekly “coming up” digest every Saturday at 18:00', channel: 'Parent app', on: true, last: V.at(18, 0, -7), effect: 'Sent 14 items to every family' },
    { id: 'ptm48', area: 'ptm', rule: 'Remind unbooked families 48 hours before a PTM', channel: 'WhatsApp with booking link', on: true, last: V.at(10, 0, -54), effect: 'Reminded 318 families (half-yearly PTM)' },
    { id: 'ptmday', area: 'ptm', rule: 'Morning-of reminder with slot time, teacher and room', channel: 'Parent app + SMS', on: true, last: V.at(7, 0, -56), effect: 'Sent 1,284 slot reminders' },
    { id: 'noshow', area: 'ptm', rule: 'No-show after 15 minutes → offer a video slot the same afternoon', channel: 'WhatsApp', on: false, last: V.at(13, 0, -56), effect: 'Rebooked 41 families on video' },
  ]);

  /* --------------------------------------------------------- house points */
  const behRows = () => (V.db.has('behaviourLog') ? V.db.all('behaviourLog') : []);
  const houseTotals = (sids) => { const hp = housePts(); const beh = behRows().filter((b) => sids.includes(b.schoolId)); return V.HOUSES.map((h) => ({ h, v: V.sum(sids, (sid) => (hp[sid] || {})[h] || 0) + V.sum(beh.filter((b) => b.house === h), (b) => b.points || 0) })); };
  V.awardHousePoints = (o) => {
    if (!o || !V.HOUSES.includes(o.house) || !o.points) return null;
    const hp = housePts(); const sids = o.schoolId ? [o.schoolId] : V.schools().map((s) => s.id);
    sids.forEach((sid) => { hp[sid] = hp[sid] || {}; hp[sid][o.house] = (hp[sid][o.house] || 0) + Number(o.points); });
    const rec = V.db.add('houseAwards', { schoolId: o.schoolId || null, house: o.house, points: Number(o.points), reason: o.reason || 'House points', src: o.src || 'Teacher', by: o.by || V.role().name, date: todayIso(), at: Date.now() });
    V.save();
    V.log(`${o.points > 0 ? '+' : ''}${o.points} house points to ${o.house}${o.schoolId ? '' : ' (every campus)'} — ${o.reason || 'house points'}`, { module: M, schoolId: o.schoolId || null });
    return rec;
  };
  function reverseAward(a) {
    const hp = housePts(); const sids = a.schoolId ? [a.schoolId] : V.schools().map((s) => s.id);
    sids.forEach((sid) => { if (hp[sid]) hp[sid][a.house] = (hp[sid][a.house] || 0) - a.points; });
    V.db.remove('houseAwards', a.id);
    V.log(`Reversed ${a.points} house points for ${a.house} — ${a.reason}`, { module: M, schoolId: a.schoolId });
  }

  /* ------------------------------------------------------- clash detection */
  const BIG = /sports|match|fixture|tournament|annual day|exhibition|fest|carnival|trip|workshop|rehearsal|celebration|competition|quiz|debate|club/i;
  const OPEN_VENUE = /^(—|all blocks|classrooms|video call|all campuses|board centre)$/i;
  const RULE = { exam: ['Event on an exam day', 'alert'], venue: ['Venue double-booked', 'pin'], holiday: ['Scheduled on a holiday', 'sun'], sunday: ['Falls on a Sunday', 'calendar'], group: ['Leadership away on a PTM / exam day', 'users'] };
  function clashes() {
    const from = todayIso(), to = off(60); const dis = V.kv('calDismissed', {}); const raw = []; const all = evAll();
    const up = all.filter((e) => endOf(e) >= from && e.date <= to);
    scopeSids().forEach((sid) => {
      const hol = holidaysFor(sid); const mine = up.filter((e) => e.schoolId === sid && e.type !== 'Holiday' && e.date >= from);
      const exams = all.filter((e) => e.schoolId === sid && e.type === 'Exam'); const board = isBoarding(sid);
      mine.forEach((e) => {
        if (dow(e.date) === 0 && (e.type === 'Exam' || e.type === 'PTM' || (!board && e.type === 'Meeting'))) raw.push({ rule: 'sunday', sid, a: e, sev: 'warn' });
        const h = holidayOn(e.date, sid, hol); if (h) raw.push({ rule: 'holiday', sid, a: e, b: h, sev: 'bad' });
        if (e.type === 'Sports' || (e.type === 'Event' && BIG.test(e.title))) { const x = exams.find((z) => covers(z, e.date)); if (x) raw.push({ rule: 'exam', sid, a: e, b: x, sev: 'bad' }); }
      });
      for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
        const a = mine[i], b = mine[j];
        if (a.date !== b.date || !a.venue || OPEN_VENUE.test(a.venue) || a.venue.toLowerCase() !== String(b.venue || '').toLowerCase()) continue;
        const ma = mins(a.time), mb = mins(b.time); if (ma == null || mb == null || Math.abs(ma - mb) >= 120) continue;
        raw.push(ma <= mb ? { rule: 'venue', sid, a: b, b: a, sev: 'warn' } : { rule: 'venue', sid, a, b, sev: 'warn' });
      }
    });
    up.filter((e) => e.schoolId == null && e.type === 'Meeting' && e.date >= from).forEach((g) => {
      const hit = scopeSids().map((sid) => ({ sid, x: up.find((e) => e.schoolId === sid && (e.type === 'PTM' || e.type === 'Exam') && covers(e, g.date)) })).filter((h) => h.x);
      if (hit.length) raw.push({ rule: 'group', sid: null, a: g, b: hit[0].x, sids: hit.map((h) => h.sid), sev: 'warn' });
    });
    const map = new Map();
    raw.forEach((c) => { const k = `${c.rule}|${c.a.title}|${c.a.date}|${c.b ? c.b.title : ''}`; const g = map.get(k); if (g) { g.items.push(c); g.sids.push(c.sid); } else map.set(k, Object.assign({}, c, { key: k, items: [c], sids: c.sids ? c.sids.slice() : [c.sid] })); });
    return V.sortBy([...map.values()].filter((c) => !dis[c.key]), (c) => c.a.date + c.rule);
  }
  const clashText = (c) => {
    const where = c.sids.filter(Boolean).map(short).join(', '); const d = V.fmt.date(c.a.date, 'day');
    if (c.rule === 'sunday') return `**${c.a.title}** is on a Sunday (${d}) · ${where}`;
    if (c.rule === 'holiday') return `**${c.a.title}** (${d}) falls in **${c.b.title}** · ${where}`;
    if (c.rule === 'exam') return `**${c.a.title}** (${d}) is on an exam day — ${c.b.title} · ${where}`;
    if (c.rule === 'venue') return `**${c.a.title}** and **${c.b.title}** both need the ${c.a.venue.toLowerCase()} around ${fmtTime(c.b.time)} on ${d} · ${where}`;
    return `**${c.a.title}** (${d}) pulls principals away on a ${c.b.type === 'PTM' ? 'PTM' : 'exam'} day at ${where}`;
  };
  function freeDay(e, from) {
    const all = evAll(); const sids = e.schoolId ? [e.schoolId] : V.schools().map((s) => s.id);
    for (let k = 1; k <= 60; k++) {
      const d = V.iso(V.addDays(V.parseISO(from || e.date), k));
      if (d <= todayIso() || dow(d) === 0) continue;
      const bad = sids.some((s) => {
        if (holidayOn(d, s)) return true;
        const same = all.filter((x) => x.id !== e.id && x.schoolId === s && covers(x, d));
        if ((e.type === 'Sports' || e.type === 'Event') && same.some((x) => x.type === 'Exam')) return true;
        if (e.schoolId == null && same.some((x) => x.type === 'Exam' || x.type === 'PTM')) return true;
        if ((e.type === 'Exam' || e.type === 'PTM') && same.some((x) => x.type === 'Exam' || x.type === 'PTM')) return true;
        if (e.venue && !OPEN_VENUE.test(e.venue) && same.some((x) => String(x.venue || '').toLowerCase() === e.venue.toLowerCase() && Math.abs((mins(x.time) || 0) - (mins(e.time) || 0)) < 120)) return true;
        return false;
      });
      if (!bad) return d;
    }
    return null;
  }
  function moveEvent(e, d, why) {
    const rec = V.db.get('events', e.id); if (!rec || !d) return null;
    const from = rec.date; const delta = V.daysBetween(rec.date, d);
    rec.date = d; if (rec.end) rec.end = V.iso(V.addDays(V.parseISO(rec.end), delta)); rec.mod = Date.now(); V.save();
    V.log(`Moved “${rec.title}” from ${V.fmt.date(from, 'short')} to ${V.fmt.date(d, 'short')}${rec.schoolId ? '' : ' (all campuses)'}${why ? ' — ' + why : ''}`, { module: M, schoolId: rec.schoolId });
    return rec;
  }
  function fixClash(c) {
    let moved = 0; const seen = new Set(); let to = null;
    c.items.forEach((it) => { if (seen.has(it.a.id)) return; seen.add(it.a.id); const d = freeDay(it.a); if (d && moveEvent(it.a, d, 'AI clash fix')) { moved++; to = d; } });
    if (moved && (c.a.type === 'PTM' || c.a.type === 'Exam')) V.notify({ title: `${c.a.title} moved to ${V.fmt.date(to, 'day')}`, text: 'Parents get the new date with the next calendar update.', tone: 'info', icon: 'calendar', href: 'calendar' });
    return { moved, to };
  }
  const dismissClash = (c) => { const d = V.kv('calDismissed', {}); d[c.key] = Date.now(); V.save(); V.log(`Clash kept as planned: ${plain(clashText(c))}`, { module: M }); };

  /* ------------------------------------------------------ event actions */
  function addEvent(v) {
    const rec = V.db.add('events', Object.assign({ src: 'cal', mod: Date.now() }, v));
    V.log(`Added “${rec.title}” (${rec.type}) on ${V.fmt.date(rec.date, 'short')}${rec.time && rec.time !== '—' ? ' at ' + fmtTime(rec.time) : ''} · ${short(rec.schoolId)}`, { module: M, schoolId: rec.schoolId });
    const cl = clashes().find((c) => c.items.some((it) => it.a.id === rec.id || (it.b && it.b.id === rec.id)));
    return { rec, clash: cl };
  }
  function notifyParents(e) {
    const n = families(e.schoolId); const rec = V.db.get('events', e.id); if (rec) { rec.notified = Date.now(); V.save(); }
    V.log(`Parents notified about “${e.title}” on ${V.fmt.date(e.date, 'short')} (${V.fmt.num(n)} families)`, { module: M, schoolId: e.schoolId });
    V.toast(`Sent to **${V.fmt.num(n)} families** on the parent app${e.type === 'PTM' || e.type === 'Exam' ? ' and SMS' : ''}`, { tone: 'good' });
  }
  async function deleteEvent(e) {
    if (!(await V.ui.confirm({ title: 'Remove this from the calendar?', text: `“${e.title}” · ${range(e)} · ${short(e.schoolId)}. Parents who already saw it get a cancellation note with the next update.`, yes: 'Remove', tone: 'danger' }))) return false;
    V.db.remove('events', e.id); V.log(`Removed “${e.title}” (${V.fmt.date(e.date, 'short')}) from the calendar`, { module: M, schoolId: e.schoolId });
    V.toast(`Removed **${e.title}**`, { tone: 'good' }); return true;
  }
  function eventForm(e, preset = {}) {
    const editing = !!(e && e.id);
    let d0 = preset.date || off(1); while (dow(d0) === 0) d0 = V.iso(V.addDays(V.parseISO(d0), 1));
    const fields = [
      { key: 'title', label: 'Title', type: 'text', span: 2, placeholder: 'e.g. Inter-house quiz finals — leave blank to auto-name', aliases: ['title', 'called', 'named', 'naam'] },
      { key: 'type', label: 'Type', type: 'select', options: TYPES, required: true, aliases: ['type', 'kind', 'prakaar'] },
      { key: 'aud', label: 'For', type: 'text', placeholder: 'e.g. Class 5, all parents', aliases: ['for', 'kiske liye'] },
      { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['on', 'date', 'tarikh', 'din'] },
      { key: 'time', label: 'Time', type: 'time', aliases: ['at', 'time', 'samay', 'waqt'] },
      { key: 'venue', label: 'Venue', type: 'text', aliases: ['in the', 'at the', 'venue', 'in', 'jagah'] },
      ...(V.isGroup() && !editing ? [{ key: 'campus', label: 'Campus', type: 'select', options: [{ value: 'all', label: 'All campuses' }, ...V.schools().map((s) => ({ value: s.id, label: s.short }))], aliases: ['campus', 'school'] }] : []),
      { key: 'notify', label: 'Notify parents on the app', type: 'checkbox', aliases: ['notify'] },
    ];
    V.ui.form({
      title: editing ? 'Edit event' : 'Add to the calendar', sub: editing ? `${short(e.schoolId)} · AI re-checks for clashes when you save` : 'AI checks exams, holidays, venues and PTMs for clashes as soon as you save',
      fields, voiceSample: 'PTM for class 5 on 12 December at 9 am in the auditorium',
      values: editing ? { title: e.title, type: e.type, aud: e.aud || '', date: e.date, time: e.time && e.time !== '—' ? e.time : '', venue: e.venue === '—' ? '' : e.venue, notify: false } : Object.assign({ type: 'Event', date: d0, time: '10:00', campus: V.activeSchoolId(), notify: true }, preset),
      submitLabel: editing ? 'Save changes' : 'Add event', submitIcon: editing ? 'check' : 'plus',
      onSubmit: (v) => {
        const ty = v.type || 'Event';
        const title = (v.title || '').trim() || `${ty === 'PTM' ? 'Parent–Teacher Meeting' : ty === 'Exam' ? 'Examination' : ty}${v.aud ? ` (${v.aud})` : ''}`;
        const time = v.time || (ty === 'Holiday' ? '—' : '09:00'); const venue = (v.venue || '').trim() || DEFAULT_VENUE[ty];
        if (editing) {
          const rec = V.db.get('events', e.id); if (!rec) return;
          const moved = rec.date !== v.date; const delta = V.daysBetween(rec.date, v.date);
          Object.assign(rec, { title, type: ty, aud: v.aud || rec.aud, date: v.date, time, venue, mod: Date.now() }); if (rec.end && moved) rec.end = V.iso(V.addDays(V.parseISO(rec.end), delta));
          V.save(); V.log(`Updated “${title}”${moved ? ` — moved to ${V.fmt.date(v.date, 'short')}` : ''}`, { module: M, schoolId: rec.schoolId });
          if (v.notify) notifyParents(rec);
          const cl = clashes().find((c) => c.items.some((it) => it.a.id === rec.id || (it.b && it.b.id === rec.id)));
          V.toast(cl ? `Saved — but AI sees a clash: ${plain(clashText(cl))}` : `Saved **${title}** · no clashes`, { tone: cl ? 'warn' : 'good' });
          V.refresh(); return;
        }
        const sid = V.isGroup() ? (v.campus && v.campus !== 'all' ? v.campus : null) : V.state.ui.school;
        const { rec, clash } = addEvent({ schoolId: sid, date: v.date, time, title, type: ty, venue, aud: v.aud || '' });
        if (v.notify) notifyParents(rec);
        if (clash) V.toast(`Added — AI found a clash: ${plain(clashText(clash))}`, { tone: 'warn', ms: 7000, action: { label: 'Move to next free day', run: () => { const r = fixClash(clash); V.toast(r.moved ? `Moved to **${V.fmt.date(r.to, 'day')}**` : 'No free day in the next two months', { tone: r.moved ? 'good' : 'warn' }); V.refresh(); } } });
        else V.toast(`Added **${title}** on ${V.fmt.date(v.date, 'day')} · no clashes`, { tone: 'good' });
        if (ty === 'PTM' || ty === 'Exam') V.notify({ title: `${title} — ${V.fmt.date(v.date, 'day')}`, text: `${short(sid)} · ${venue}`, tone: 'info', icon: 'calendar', href: `calendar/month?m=${v.date.slice(0, 7)}` });
        V.refresh();
      },
    });
  }
  function dayDrawer(d) {
    const list = V.sortBy(V.db.scope('events', (e) => covers(e, d)), (e) => (e.type === 'Holiday' ? '0' : '1') + (e.time === '—' ? '00:00' : e.time) + e.title);
    const cl = clashes().filter((c) => c.items.some((it) => covers(it.a, d)));
    const hol = list.find((e) => e.type === 'Holiday');
    const body = `${cl.map((c) => `<div class="cal-warn">${V.icon('alert', 16)}<div style="flex:1">${V.md(clashText(c))}</div>${B('Fix', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'cal-dfix', id: c.key })}</div>`).join('')}
      ${list.length ? `<div class="cal-evl">${list.map((e) => `<div class="cal-ev" style="--c:${TC[e.type]}"><div class="cal-evt"><b>${e.time === '—' || !e.time ? 'All day' : fmtTime(e.time)}</b>${e.end ? `<small>${V.esc(range(e))}</small>` : ''}</div><div style="min-width:0;flex:1"><b class="cal-evn">${V.esc(e.title)}</b><small>${V.ui.badge(e.type, TTONE[e.type])} ${V.esc(e.venue && e.venue !== '—' ? e.venue : '')}${V.isGroup() || !e.schoolId ? ` · ${V.esc(short(e.schoolId))}` : ''}${e.notified ? ' · parents notified' : ''}</small></div><div class="row gap-s">${B('', { kind: 'ghost', size: 'xs', icon: 'edit', tip: 'Edit or move', act: 'cal-ded', id: e.id })}${B('', { kind: 'ghost', size: 'xs', icon: 'send', tip: 'Notify parents', act: 'cal-dnt', id: e.id })}${B('', { kind: 'ghost', size: 'xs', icon: 'trash', tip: 'Remove', act: 'cal-ddel', id: e.id })}</div></div>`).join('')}</div>` : V.ui.empty(dow(d) === 0 ? 'Sunday — nothing scheduled' : 'Nothing scheduled — a free day', 'calendar')}`;
    V.ui.drawer({
      title: V.fmt.date(d, 'long'), sub: `${list.filter((e) => e.type !== 'Holiday').length} item${list.filter((e) => e.type !== 'Holiday').length === 1 ? '' : 's'}${hol ? ` · ${V.esc(hol.title)}` : ''}${cl.length ? ` · ${cl.length} clash${cl.length > 1 ? 'es' : ''}` : ''} · ${V.esc(V.scopeLabel())}`,
      body,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Add event on this day', icon: 'plus', onClick: () => { eventForm(null, { date: d }); } }],
      onOpen: (api) => V.bind(api.el, {
        'cal-ded': (b) => { const e = V.db.get('events', b.dataset.id); api.close(); if (e) eventForm(e); },
        'cal-dnt': (b) => { const e = V.db.get('events', b.dataset.id); if (e) { notifyParents(e); b.disabled = true; } },
        'cal-ddel': async (b) => { const e = V.db.get('events', b.dataset.id); if (e && (await deleteEvent(e))) { api.close(); V.refresh(); } },
        'cal-dfix': (b) => { const c = cl.find((x) => x.key === b.dataset.id); if (!c) return; const r = fixClash(c); api.close(); V.toast(r.moved ? `Moved **${c.a.title}** to ${V.fmt.date(r.to, 'day')} — clash cleared` : 'No free day found in the next two months', { tone: r.moved ? 'good' : 'warn' }); V.refresh(); },
      }),
    });
  }
  function changesSince(sid) { const p = V.kv('calPublished', {})[sid]; const at = p ? p.at : 0; return evAll().filter((e) => forSchool(e, sid) && (e.mod || 0) > at).length; }
  function doPublish(sids) {
    const pub = V.kv('calPublished', {}); let fam = 0;
    sids.forEach((sid) => { pub[sid] = { at: Date.now(), by: V.role().name, n: evAll().filter((e) => forSchool(e, sid)).length }; fam += families(sid); });
    V.save();
    V.log(`Academic calendar published to parents — ${sids.map(short).join(', ')} (${V.fmt.num(fam)} families)`, { module: M, schoolId: sids.length === 1 ? sids[0] : null });
    V.notify({ title: 'Academic calendar published', text: `${sids.length === 1 ? short(sids[0]) : sids.length + ' campuses'} · ${V.fmt.num(fam)} families on the parent app and WhatsApp`, tone: 'good', icon: 'calendar', href: 'calendar/academic' });
    return `Published to ${V.fmt.num(fam)} families — parent app, WhatsApp summary and PDF`;
  }
  function printCalendar() {
    const rows = V.sortBy(V.db.scope('events'), (e) => e.date + (e.time || ''));
    V.ui.print('Academic calendar', `<h2 style="font-size:17px;margin:0 0 4px">Academic calendar ${V.session}</h2><p style="margin:0 0 12px;color:#555">${V.esc(V.scopeLabel())}</p><table style="width:100%;border-collapse:collapse;font-size:12px">${rows.map((e) => `<tr style="border-bottom:1px solid #ddd"><td style="padding:5px 8px;white-space:nowrap">${V.esc(range(e))}</td><td style="padding:5px 8px">${V.esc(e.title)}</td><td style="padding:5px 8px">${V.esc(e.type)}</td><td style="padding:5px 8px">${V.esc(e.venue || '')}</td>${V.isGroup() ? `<td style="padding:5px 8px">${V.esc(short(e.schoolId))}</td>` : ''}</tr>`).join('')}</table>`);
    V.log('Academic calendar exported as PDF', { module: M });
  }
  function publishModal() {
    const sids = scopeSids(); const pub = V.kv('calPublished', {});
    const fam = V.sum(sids, (sid) => families(sid));
    V.ui.modal({
      title: 'Publish the calendar to parents', sub: `${V.esc(V.scopeLabel())} · exams, holidays, PTMs and events for ${V.session}`,
      body: `<div class="list">${sids.map((sid) => { const p = pub[sid]; const ch = changesSince(sid); return `<div class="li"><span class="ico ${ch ? 'warn' : 'good'}">${V.icon(ch ? 'refresh' : 'check', 16)}</span><div class="t"><b>${V.esc(short(sid))}</b><small>${p ? `Last published ${V.fmt.date(p.at, 'short')} by ${V.esc(p.by)}` : 'Never published'} · ${ch ? `${ch} change${ch > 1 ? 's' : ''} since` : 'up to date'}</small></div><span class="num muted">${V.fmt.num(families(sid))} families</span></div>`; }).join('')}</div>
        <p class="muted" style="font-size:12.5px;margin-top:14px">Goes out on the parent app, as a WhatsApp summary in English and Hindi, and as a printable PDF. Changes after this are sent as short update notes.</p>`,
      actions: [{ label: 'Download PDF', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => printCalendar() }, { label: 'Cancel', kind: 'ghost' }, { label: `Publish to ${V.fmt.num(fam)} families`, icon: 'send', onClick: () => { V.toast(doPublish(sids), { tone: 'good' }); V.refresh(); } }],
    });
  }
  function runRule(r, ctx = {}) {
    let eff = '';
    if (r.id === 'clash') { const c = clashes(); eff = c.length ? `Flagged ${c.length} clash${c.length > 1 ? 'es' : ''}` : 'No clashes in the next 60 days'; if (c.length) V.notify({ title: `${c.length} calendar clash${c.length > 1 ? 'es' : ''} found`, text: plain(clashText(c[0])), tone: 'warn', icon: 'calendar', href: 'calendar' }); }
    if (r.id === 'hol') { const h = V.sortBy(V.db.scope('events', (e) => e.type === 'Holiday' && e.date > todayIso()), (e) => e.date)[0]; eff = h ? `Notice queued for ${h.title} (${V.fmt.date(h.date, 'short')})` : 'No holiday coming up'; }
    if (r.id === 'eve') { const n = V.db.scope('events', (e) => e.date === off(1) && e.type !== 'Holiday').length; eff = n ? `Reminded parents about ${n} event${n > 1 ? 's' : ''} tomorrow` : 'Nothing tomorrow to remind about'; }
    if (r.id === 'digest') { const n = V.db.scope('events', (e) => e.date > todayIso() && e.date <= off(7)).length; eff = `Sent ${n} items to ${V.fmt.num(V.sum(scopeSids(), families))} families`; }
    if (r.id === 'ptm48') { const ps = (ctx.plans || []).filter((p) => p.generated); ps.forEach((p) => { p.reminded = true; }); eff = ps.length ? `Reminded unbooked families for ${ps.length} PTM${ps.length > 1 ? 's' : ''}` : 'No PTM in the next 48 hours'; }
    if (r.id === 'ptmday') { const n = (ctx.plans || []).filter((p) => { const e = V.db.get('events', p.eventId); return e && e.date === todayIso(); }).length; eff = n ? `Sent slot reminders for ${n} PTM${n > 1 ? 's' : ''} today` : 'No PTM today — will run on the day'; }
    if (r.id === 'noshow') eff = r.on ? 'Watching today’s PTM desks for no-shows' : 'Rule is paused — switch it on to use it';
    r.last = Date.now(); r.effect = eff; V.save();
    V.log(`Ran calendar automation “${r.rule}” — ${eff}`, { module: M });
    return eff;
  }
  const autoHtml = (area) => autoRules().filter((r) => r.area === area).map((r) => `<div class="cal-auto">${V.ui.toggle(r.on, 'cal-at', r.id)}<div style="min-width:0"><b>${V.esc(r.rule)}</b><small>${V.esc(r.channel)} · last run ${V.fmt.rel(r.last)} · ${V.esc(r.effect)}</small></div>${B('Run now', { kind: 'ghost', size: 'xs', icon: 'play', act: 'cal-run', id: r.id })}</div>`).join('');
  const autoHandlers = (ctx) => ({
    'cal-at': (el) => { const r = autoRules().find((x) => x.id === el.dataset.id); if (!r) return; r.on = !r.on; V.save(); el.classList.toggle('on', r.on); V.log(`Calendar automation ${r.on ? 'enabled' : 'paused'}: ${r.rule}`, { module: M }); V.toast(`${r.on ? 'Enabled' : 'Paused'} — ${r.rule}`, { tone: r.on ? 'good' : 'warn' }); },
    'cal-run': async (el) => { const r = autoRules().find((x) => x.id === el.dataset.id); if (!r) return; el.disabled = true; await V.ai.think(500, 900); const eff = runRule(r, ctx); V.toast(eff, { tone: 'ai' }); V.refresh(); },
  });

  /* -------------------------------------------------------------------- CSS */
  V.css(M, `
    .cal-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
    .cal-bar h3{font-size:19px;font-weight:650;letter-spacing:-.015em;margin:0;min-width:168px;text-align:center}
    .cal-tfs{display:flex;flex-wrap:wrap;gap:6px}
    .cal-tf{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:9px;background:var(--panel-2);font-size:12px;font-weight:540;color:var(--ink-2);transition:opacity .15s,background .15s}
    .cal-tf:hover{background:var(--panel-3)} .cal-tf i{width:8px;height:8px;border-radius:3px;background:var(--c)} .cal-tf.off{opacity:.42} .cal-tf.off span{text-decoration:line-through}
    .cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--line);border-radius:14px;overflow:hidden}
    .cal-dow{font-size:11.5px;font-weight:600;color:var(--ink-3);padding:8px 10px;background:var(--panel-2);border-bottom:1px solid var(--line)}
    .cal-c{min-height:112px;padding:6px 6px 8px;border-top:1px solid var(--line);border-left:1px solid var(--line);display:flex;flex-direction:column;gap:3px;min-width:0;position:relative;transition:background .15s}
    .cal-c:nth-child(7n+1){border-left:0} .cal-grid .cal-c:nth-child(-n+14){border-top:0}
    .cal-c[data-act]{cursor:pointer} .cal-c[data-act]:hover{background:var(--panel-2)}
    .cal-c.out{background:var(--bg-2)} .cal-c.out .cal-n{color:var(--ink-4)}
    .cal-c.hol::before{content:'';position:absolute;inset:0;background:var(--s3);opacity:.07;pointer-events:none}
    .cal-c.sun .cal-n{color:var(--ink-3)}
    .cal-dh{display:flex;align-items:center;justify-content:space-between}
    .cal-n{font-size:12.5px;font-weight:620;min-width:24px;height:24px;padding:0 4px;display:grid;place-items:center;border-radius:999px}
    .cal-c.today .cal-n{background:var(--ink);color:var(--panel)}
    .cal-x{width:8px;height:8px;border-radius:50%;background:var(--bad);box-shadow:0 0 0 3px var(--bad-soft);margin-right:4px}
    .cal-p{position:relative;font-size:11.5px;line-height:1.3;padding:2px 6px 2px 8px;border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink)}
    .cal-p::before{content:'';position:absolute;inset:0;background:var(--c);opacity:.14;border-radius:inherit}
    .cal-p::after{content:'';position:absolute;left:0;top:3px;bottom:3px;width:3px;border-radius:2px;background:var(--c)}
    .cal-p b{font-weight:640}
    .cal-more{font-size:11px;color:var(--ink-3);padding-left:6px}
    .cal-cl .t small{white-space:normal;line-height:1.45}
    #cal-h3 .tfoot,#cal-pg2 .tfoot{display:none}
    .cal-cl .t small b,.cal-cl .t small strong{display:inline;font-weight:600;color:var(--ink-2)}
    .cal-kd{margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}
    .cal-kd h4{margin:0 0 8px;font-size:13px;font-weight:600;color:var(--ink-2)}
    .cal-kdr{display:flex;align-items:center;gap:12px;width:100%;padding:8px 6px;border:0;background:none;border-radius:10px;text-align:left;color:var(--ink);cursor:pointer;font:inherit}
    .cal-kdr:hover{background:var(--panel-2)}
    .cal-kdd{flex:none;width:42px;height:42px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;overflow:hidden;line-height:1}
    .cal-kdd::before{content:'';position:absolute;inset:0;background:var(--c);opacity:.13}
    .cal-kdd b{font-size:15px;font-weight:650;position:relative}.cal-kdd small{font-size:10.5px;color:var(--ink-3);margin-top:2px;position:relative}
    .cal-kdr .t{min-width:0;display:flex;flex-direction:column;gap:2px}.cal-kdr .t b{font-weight:560;font-size:13.5px}.cal-kdr .t small{font-size:12px;color:var(--ink-3)}
    .cal-warn{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:var(--bad-soft);color:var(--ink);font-size:13px;margin-bottom:12px}
    .cal-warn svg{color:var(--bad);flex:none;margin-top:1px}
    .cal-evl{display:flex;flex-direction:column;gap:8px}
    .cal-ev{display:flex;gap:12px;align-items:center;padding:10px 12px 10px 14px;border-radius:12px;background:var(--panel-2);position:relative}
    .cal-ev::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:2px;background:var(--c)}
    .cal-evt{width:78px;flex:none;font-size:12.5px} .cal-evt small{display:block;color:var(--ink-3);font-size:11px}
    .cal-evn{display:block;font-weight:580;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .cal-ev small{display:flex;gap:6px;align-items:center;flex-wrap:wrap;color:var(--ink-3);font-size:12px;margin-top:3px}
    .cal-auto{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
    .cal-auto b{display:block;font-weight:560;font-size:13px} .cal-auto small{display:block;color:var(--ink-3);font-size:12px;margin-top:2px}
    .cal-autos{display:grid;grid-template-columns:1fr 1fr;column-gap:32px} @media(max-width:900px){.cal-autos{grid-template-columns:1fr}}
    .cal-gantt{display:flex;flex-direction:column}
    .cal-gm{display:grid;grid-template-columns:170px 1fr;align-items:center;gap:14px;padding:8px 0;border-top:1px solid var(--line)}
    .cal-gm .l{min-width:0} .cal-gm .l b{display:block;font-size:13px;font-weight:580;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .cal-gm .l small{display:block;color:var(--ink-3);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .cal-track{position:relative;height:24px;background:var(--panel-2);border-radius:7px}
    .cal-seg{position:absolute;top:4px;bottom:4px;border-radius:5px;min-width:5px}
    .cal-dot{position:absolute;top:6px;width:12px;height:12px;border-radius:3px;margin-left:-6px;transform:rotate(45deg)}
    .cal-now{position:absolute;top:-5px;bottom:-5px;width:2px;margin-left:-1px;background:var(--brand);border-radius:2px;z-index:1}
    .cal-mo{display:grid;grid-template-columns:170px 1fr;gap:14px;padding-bottom:8px} .cal-mo .m{display:grid;grid-template-columns:repeat(12,1fr);font-size:11px;color:var(--ink-3);font-weight:560}
    .cal-mo .m span{padding-left:4px;border-left:1px solid var(--line)}
    .cal-chk{display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.5}
    .cal-chk .r{display:flex;gap:10px;align-items:flex-start} .cal-chk .r svg{flex:none;margin-top:3px} .cal-chk .ok svg{color:var(--good)} .cal-chk .no svg{color:var(--warn)}
    .cal-hs{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
    .cal-h{border-radius:14px;padding:14px 16px;background:var(--panel-2);position:relative;overflow:hidden}
    .cal-h::after{content:'';position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c)}
    .cal-h b{font-size:24px;font-weight:660;letter-spacing:-.02em;display:block;margin-top:4px} .cal-h span{font-size:12.5px;font-weight:600;color:var(--ink-2)} .cal-h small{display:block;color:var(--ink-3);font-size:12px;margin-top:2px}
    .cal-h.lead{background:var(--panel-3)}
    .cal-walls{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0}
    .cal-ach{padding:16px 18px;border-left:1px solid var(--line);display:flex;flex-direction:column;gap:8px;min-width:0;animation:rise .3s var(--ease-out) both}
    .cal-ach:nth-child(4n+1){border-left:0;padding-left:0}.cal-ach:nth-child(n+5){border-top:1px solid var(--line)}
    @media(max-width:1100px){.cal-walls{grid-template-columns:repeat(2,minmax(0,1fr))}.cal-hs{grid-template-columns:repeat(2,1fr)}.cal-ach:nth-child(n){border-left:1px solid var(--line);padding-left:18px}.cal-ach:nth-child(2n+1){border-left:0;padding-left:0}.cal-ach:nth-child(n+3){border-top:1px solid var(--line)}}
    .cal-ach small{display:block;color:var(--ink-3);font-size:12px}
    .cal-name{font-weight:600;font-size:13.5px;color:var(--ink);text-align:left;padding:0;background:none;border:0;cursor:pointer;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
    .cal-name:hover{text-decoration:underline}
    .cal-medal{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:3px 9px;border-radius:8px;align-self:flex-start;background:var(--panel);color:var(--ink-2)}
    .cal-medal.g{color:#a87400;background:var(--warn-soft)} .cal-medal.s{color:var(--ink-2)} .cal-medal.b{color:#b0582a;background:var(--brand-soft)}
    .cal-at{font-size:13px;font-weight:560;line-height:1.35}
    .cal-slots{display:flex;flex-direction:column}
    .cal-slot{display:grid;grid-template-columns:58px 1fr auto;gap:12px;align-items:center;padding:8px 2px;border-top:1px solid var(--line);font-size:13px;min-height:46px}
    .cal-slot .who-s b{display:block;font-weight:560} .cal-slot .who-s small{color:var(--ink-3);font-size:12px}
    .cal-brk{padding:8px 2px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-3);font-weight:560}
    .cal-gen{display:flex;flex-direction:column;gap:14px}
    .cal-gen .ai-text li{margin:4px 0}
  `);

  /* ================================================================ RENDER */
  let hidden = new Set(); let ptmSel = null; let achAll = false;
  function render(root, ctx) {
    stuIdx = null;
    const tab = ctx.sub || 'month';
    const cl = clashes();
    const upPtm = V.db.scope('events', (e) => e.type === 'PTM' && e.date >= todayIso() && e.date <= off(45)).length;
    const pg = V.ui.page(root, {
      title: 'School <b>calendar</b>',
      sub: [`Session ${V.session}`, `${V.db.scope('events', (e) => e.date >= todayIso() && e.date <= off(30) && e.type !== 'Holiday').length} events in the next 30 days`, cl.length ? `${cl.length} clash${cl.length > 1 ? 'es' : ''} to review` : null],
      tabs: [{ id: 'month', label: 'Month', count: cl.length || null }, { id: 'academic', label: 'Academic year' }, { id: 'houses', label: 'Houses' }, { id: 'activities', label: 'Clubs & achievements' }, { id: 'ptm', label: 'PTM scheduler', count: upPtm || null }],
      tab,
      actions: [
        { label: 'Award house points', icon: 'award', kind: 'ghost', onClick: () => awardForm() },
        { label: 'Publish to parents', icon: 'send', kind: 'soft', onClick: () => publishModal() },
        { label: 'Add event', icon: 'plus', onClick: () => eventForm() },
      ],
    });
    ({ month: tabMonth, academic: tabAcademic, houses: tabHouses, activities: tabActivities, ptm: tabPtm }[tab] || tabMonth)(pg, ctx, cl);
  }

  /* ------------------------------------------------------------------ month */
  function tabMonth(pg, ctx, cl) {
    const ym = /^\d{4}-\d{2}$/.test((ctx.query || {}).m || '') ? ctx.query.m : todayIso().slice(0, 7);
    const [Y, Mo] = ym.split('-').map(Number);
    const first = new Date(Y, Mo - 1, 1), daysIn = new Date(Y, Mo, 0).getDate(), lead = (first.getDay() + 6) % 7;
    const mStart = V.iso(first), mEnd = V.iso(new Date(Y, Mo - 1, daysIn));
    const evs = V.db.scope('events', (e) => endOf(e) >= mStart && e.date <= mEnd);
    const ymOf = (y, m) => `${y + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12 + 12) % 12 + 1).padStart(2, '0')}`;
    const prev = ymOf(Y, Mo - 1), next = ymOf(Y, Mo + 1);
    const clashDays = new Set(cl.flatMap((c) => c.items.map((it) => it.a.date)));
    const sids = scopeSids(); const pub = V.kv('calPublished', {});
    const changes = V.sum(sids, changesSince);

    // AI strip
    const items = [];
    if (cl.length) items.push({ tone: 'bad', text: `**AI found ${cl.length} clash${cl.length > 1 ? 'es' : ''}** in the next 60 days. First: ${clashText(cl[0])}.`, action: { label: `Fix ${cl.length > 1 ? 'all' : 'it'} — move to next free days`, icon: 'sparkles', run: () => { let n = 0; cl.forEach((c) => { n += fixClash(c).moved; }); V.log(`AI fixed ${cl.length} calendar clashes (${n} events moved)`, { module: M }); setTimeout(V.refresh, 500); return `${n} event${n === 1 ? '' : 's'} moved to the next free day — clashes cleared`; } }, secondary: { label: 'Review one by one', run: () => { const el = pg.body.querySelector('#cal-clash'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } });
    const nh = V.sortBy(V.db.scope('events', (e) => e.type === 'Holiday' && e.date > todayIso() && e.date <= off(45)), (e) => e.date)[0];
    if (nh) {
      const nhs = V.db.scope('events', (e) => e.type === 'Holiday' && e.title === nh.title && e.date === nh.date);
      const hOf = (e) => nhs.find((h) => forSchool(h, e.schoolId) && covers(h, e.date));
      const inside = V.db.scope('events', (e) => e.type !== 'Holiday' && e.schoolId != null && !!hOf(e));
      const where = nh.schoolId == null ? '' : nhs.length === 1 ? (V.isGroup() ? ' at ' + short(nh.schoolId) : '') : ` at ${nhs.length} campuses`;
      items.push({ tone: inside.length ? 'warn' : 'info', text: `**${nh.title}** ${nh.end ? 'starts' : 'is on'} ${V.fmt.date(nh.date, 'day')} (${V.daysBetween(V.today, nh.date)} days away)${where}.${inside.length ? ` **${inside.length} event${inside.length > 1 ? 's are' : ' is'}** booked inside it — ${inside.slice(0, 2).map((e) => `${e.title}${V.isGroup() ? ' (' + short(e.schoolId) + ')' : ''}`).join(', ')}.` : ' The holiday notice goes to parents automatically 3 days before.'}`, action: inside.length ? { label: 'Move them after the break', icon: 'calendar', run: () => { let n = 0; inside.forEach((e) => { const h = hOf(e); if (h && moveEvent(e, freeDay(e, endOf(h)), `moved out of ${nh.title}`)) n++; }); setTimeout(V.refresh, 500); return `${n} event${n === 1 ? '' : 's'} moved to the first free day after ${nh.title}`; } } : { label: 'Send the notice now', icon: 'send', run: () => { V.log(`Holiday notice sent early: ${nh.title} (${V.fmt.date(nh.date, 'short')})`, { module: M }); return `Notice for ${nh.title} sent to ${V.fmt.num(V.sum(sids, families))} families`; } } });
    }
    if (changes) items.push({ tone: 'info', text: `**${changes} change${changes > 1 ? 's' : ''}** since the calendar was last published to parents${sids.length === 1 && pub[sids[0]] ? ` (${V.fmt.date(pub[sids[0]].at, 'short')})` : ''}. Families still see the old dates.`, action: { label: 'Publish the update', icon: 'send', run: () => { const m = doPublish(sids); setTimeout(V.refresh, 500); return m; } }, secondary: { label: 'Review first', run: () => publishModal() } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const examDays = new Set(); const holDays = new Set();
    for (let k = 1; k <= daysIn; k++) { const d = V.iso(new Date(Y, Mo - 1, k)); if (evs.some((e) => e.type === 'Exam' && covers(e, d))) examDays.add(d); if (dow(d) !== 0 && evs.some((e) => e.type === 'Holiday' && covers(e, d))) holDays.add(d); }
    const nextPtm = V.sortBy(V.db.scope('events', (e) => e.type === 'PTM' && e.date >= todayIso()), (e) => e.date)[0];
    pg.body.innerHTML = `${V.ui.kpis([
      { label: `Events in ${V.MONTHS[Mo - 1]}`, value: evs.filter((e) => e.type !== 'Holiday').length, sub: `${evs.filter((e) => e.type === 'Sports').length} sports · ${evs.filter((e) => e.type === 'Meeting').length} meetings`, icon: 'calendar' },
      { label: 'Exam days', value: examDays.size, sub: examDays.size ? `${evs.filter((e) => e.type === 'Exam').length} papers or windows` : 'no exams this month', icon: 'file' },
      { label: 'Holiday days', value: holDays.size, sub: `${evs.filter((e) => e.type === 'Holiday').length} holidays or breaks`, icon: 'sun' },
      { label: 'Next PTM', value: nextPtm ? V.fmt.date(nextPtm.date, 'short') : '—', sub: nextPtm ? `${V.daysBetween(V.today, nextPtm.date)} days away${V.isGroup() ? ' · ' + short(nextPtm.schoolId) : ''}` : 'none scheduled', icon: 'users', href: 'calendar/ptm' },
      { label: 'Clashes found by AI', value: cl.length, tone: cl.length ? 'bad' : 'good', sub: 'next 60 days', icon: 'alert' },
    ])}
      <section class="panel mt"><div class="panel-b">
        <div class="cal-bar"><div class="row gap-s">${B('', { kind: 'ghost', icon: 'chevron-left', act: 'cal-prev', tip: 'Previous month' })}<h3>${ML[Mo - 1]} ${Y}</h3>${B('', { kind: 'ghost', icon: 'chevron-right', act: 'cal-next', tip: 'Next month' })}${ym !== todayIso().slice(0, 7) ? B('Today', { kind: 'soft', size: 'sm', act: 'cal-today' }) : ''}</div>
          <div class="cal-tfs">${TYPES.map((t) => `<button type="button" class="cal-tf ${hidden.has(t) ? 'off' : ''}" style="--c:${TC[t]}" data-act="cal-tf" data-id="${t}"><i></i><span>${t}</span></button>`).join('')}</div></div>
        <div class="cal-grid" id="cal-grid"></div>
      </div></section>
      <div class="grid g-21 mt">
        <section class="panel" id="cal-clash"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>AI clash detection</h3><p>Exams vs events, holidays, venues, Sundays and leadership meetings · next 60 days</p></div>${B('Re-scan', { kind: 'ghost', size: 'sm', icon: 'refresh', act: 'cal-scan' })}</div><div class="panel-b" id="cal-cl"></div></section>
        ${V.ui.panel({ title: `${ML[Mo - 1]} by type`, sub: 'Calendar items this month', body: '<div id="cal-c1"></div><div class="cal-kd" id="cal-kd"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Agenda</h3><p>Every dated item in the session · search, filter, edit or notify parents</p></div></div><div id="cal-ag"></div></section>`;

    const gridEl = pg.body.querySelector('#cal-grid');
    const drawGrid = () => {
      const dayItems = (d) => {
        const g = new Map();
        evs.filter((e) => covers(e, d) && !hidden.has(e.type)).forEach((e) => { const k = e.type + '|' + e.title; const x = g.get(k); if (x) x.n++; else g.set(k, { e, n: 1 }); });
        return V.sortBy([...g.values()], (x) => (x.e.type === 'Holiday' ? '0' : '1') + (x.e.time === '—' ? '00:00' : x.e.time));
      };
      let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="cal-dow">${d}</div>`).join('');
      const total = Math.ceil((lead + daysIn) / 7) * 7;
      for (let i = 0; i < total; i++) {
        const dt = new Date(Y, Mo - 1, 1 - lead + i); const d = V.iso(dt); const inM = dt.getMonth() === Mo - 1;
        const its = inM ? dayItems(d) : [];
        const hol = its.find((x) => x.e.type === 'Holiday');
        const show = its.filter((x) => x.e.type !== 'Holiday' || x.e.date === d || i % 7 === 0 || dt.getDate() === 1);
        h += `<div class="cal-c ${inM ? '' : 'out'} ${dt.getDay() === 0 ? 'sun' : ''} ${hol ? 'hol' : ''} ${d === todayIso() ? 'today' : ''}" ${inM ? `data-act="cal-day" data-id="${d}"` : ''}><div class="cal-dh"><span class="cal-n">${dt.getDate()}</span>${inM && clashDays.has(d) ? '<span class="cal-x" data-tip="Clash — open the day to fix"></span>' : ''}</div>${show.slice(0, 3).map((x) => `<span class="cal-p" style="--c:${TC[x.e.type]}">${x.e.time && x.e.time !== '—' && x.e.date === d ? `<b>${x.e.time.replace(/^0/, '')}</b> ` : ''}${V.esc(x.e.title)}${x.n > 1 ? ` · ${x.n}` : ''}</span>`).join('')}${show.length > 3 ? `<span class="cal-more">+${show.length - 3} more</span>` : ''}</div>`;
      }
      gridEl.innerHTML = h;
    };
    drawGrid();
    const clEl = pg.body.querySelector('#cal-cl');
    clEl.innerHTML = cl.length ? `<div class="list">${cl.map((c, i) => { const fd = freeDay(c.a); return `<div class="li cal-cl"><span class="ico ${c.sev}">${V.icon(RULE[c.rule][1], 16)}</span><div class="t"><b>${RULE[c.rule][0]}</b><small>${V.md(clashText(c))}</small></div><div class="row gap-s" style="flex:none">${B('Keep', { kind: 'ghost', size: 'xs', act: 'cal-keep', id: i, tip: 'Keep as planned' })}${fd ? B(`Move to ${V.fmt.date(fd, 'short')}`, { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'cal-fix', id: i }) : ''}</div></div>`; }).join('')}</div>` : V.ui.empty('No clashes in the next 60 days — the calendar is clean', 'check-circle');
    const byType = TYPES.map((t) => ({ label: t, value: evs.filter((e) => e.type === t).length, color: TC[t] })).filter((x) => x.value);
    const c1 = pg.body.querySelector('#cal-c1');
    if (byType.length) V.chart.donut(c1, { items: byType, size: 150, thickness: 18, center: { value: String(evs.length), label: 'items' } }); else c1.innerHTML = V.ui.empty('Nothing this month', 'calendar');
    const kd = new Map();
    V.sortBy(V.db.scope('events', (e) => (e.type === 'Exam' || e.type === 'PTM' || e.type === 'Holiday') && e.date > todayIso() && e.date <= off(75)), (e) => e.date).forEach((e) => { const k = e.title + '|' + e.date + '|' + (e.end || ''); const g = kd.get(k); if (g) g.sids.push(e.schoolId); else kd.set(k, { e, sids: [e.schoolId] }); });
    const kdl = [...kd.values()].slice(0, 6);
    pg.body.querySelector('#cal-kd').innerHTML = kdl.length ? `<h4>Key dates ahead</h4>${kdl.map(({ e, sids: ks }) => `<button type="button" class="cal-kdr" data-act="cal-day" data-id="${e.date}"><span class="cal-kdd" style="--c:${TC[e.type]}"><b>${V.parseISO(e.date).getDate()}</b><small>${V.MONTHS[V.parseISO(e.date).getMonth()]}</small></span><span class="t"><b class="ellip">${V.esc(e.title)}</b><small>${V.esc(e.type)}${e.end ? ' · until ' + V.fmt.date(e.end, 'short') : ''}${V.isGroup() ? ' · ' + (ks.includes(null) ? 'Group-wide' : ks.length >= V.schools().length ? 'all campuses' : ks.map(short).join(', ')) : ''}</small></span></button>`).join('')}` : '';

    const clashIds = new Set(cl.flatMap((c) => c.items.map((it) => it.a.id)));
    const status = (r) => (r.ids.some((id) => clashIds.has(id)) ? 'Clash' : endOf(r) < todayIso() ? 'Done' : covers(r, todayIso()) ? 'Today' : 'Upcoming');
    // group view: the same item on several campuses collapses into one row
    const nSch = V.schools().length;
    const agRows = (() => {
      const m = new Map();
      V.sortBy(V.db.scope('events'), (e) => e.date + (e.time === '—' ? '00:00' : e.time || '')).forEach((e) => {
        const k = V.isGroup() ? `${e.type}|${e.title}|${e.date}|${e.end || ''}|${e.time || ''}` : e.id; const g = m.get(k);
        if (g) { g.ids.push(e.id); g.sids.push(e.schoolId); } else m.set(k, Object.assign({}, e, { id: 'ag-' + e.id, ids: [e.id], sids: [e.schoolId] }));
      });
      return [...m.values()];
    })();
    const campusOf = (r) => (r.sids.includes(null) ? 'Group-wide' : r.sids.length >= nSch ? `All ${nSch} campuses` : r.sids.length <= 2 ? r.sids.map(short).join(', ') : `${r.sids.length} campuses`);
    const recsOf = (r) => r.ids.map((id) => V.db.get('events', id)).filter(Boolean);
    const api = V.ui.table(pg.body.querySelector('#cal-ag'), {
      rows: agRows, pageSize: 10, search: 'Search events, venues…', searchKeys: ['title', 'venue', 'type', (r) => r.sids.map(short).join(' ')],
      filters: [{ key: 'type', label: 'All types', options: TYPES }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: [{ value: '__g', label: 'Group-wide' }, ...V.schools().map((s) => ({ value: s.id, label: s.short }))], test: (r, v) => (v === '__g' ? r.sids.includes(null) : r.sids.includes(v)) }] : []), { key: 'when', label: 'Any time', options: ['Upcoming', 'This month', 'Past', 'Clashes'], test: (r, v) => (v === 'Upcoming' ? endOf(r) >= todayIso() : v === 'Past' ? endOf(r) < todayIso() : v === 'Clashes' ? r.ids.some((id) => clashIds.has(id)) : endOf(r) >= mStart && r.date <= mEnd) }],
      columns: [
        { key: 'date', label: 'When', sort: true, render: (e) => `<b style="font-weight:560">${V.esc(e.end ? range(e) : V.fmt.date(e.date, 'day'))}</b><div class="muted" style="font-size:12px">${e.time && e.time !== '—' ? fmtTime(e.time) : 'All day'}</div>` },
        { key: 'title', label: 'Event', sort: true, render: (e) => `<div style="max-width:340px"><b style="font-weight:540" class="ellip">${V.esc(e.title)}</b><div class="muted ellip" style="font-size:12px">${V.esc(e.venue && e.venue !== '—' ? e.venue : '—')}${e.aud ? ' · ' + V.esc(e.aud) : ''}</div></div>` },
        { key: 'type', label: 'Type', render: (e) => V.ui.badge(e.type, TTONE[e.type]) },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', render: (r) => `<span class="${r.sids.includes(null) || r.sids.length >= nSch ? 'muted' : ''}" ${r.sids.length > 2 && r.sids.length < nSch ? `data-tip="${V.esc(r.sids.map(short).join(', '))}"` : ''}>${V.esc(campusOf(r))}</span>` }] : []),
        { key: 'st', label: 'Status', render: (e) => { const s = status(e); return V.ui.badge(s, { Clash: 'bad', Done: 'neutral', Today: 'brand', Upcoming: 'info' }[s]); } },
        { key: 'x', label: '', align: 'r', render: (e) => `<div class="row gap-s" style="justify-content:flex-end">${endOf(e) >= todayIso() ? B('Notify', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="nt"' }) : ''}${B('', { kind: 'ghost', size: 'xs', icon: 'edit', tip: e.ids.length > 1 ? 'Edit per campus' : 'Edit or move', attrs: 'data-ract="ed"' })}${B('', { kind: 'ghost', size: 'xs', icon: 'trash', tip: 'Remove', attrs: 'data-ract="del"' })}</div>` },
      ],
      actions: {
        nt: (r) => {
          const recs = recsOf(r); if (recs.length === 1) return notifyParents(recs[0]);
          const n = V.sum(recs, (e) => families(e.schoolId)); recs.forEach((e) => { e.notified = Date.now(); }); V.save();
          V.log(`Parents notified about “${r.title}” on ${V.fmt.date(r.date, 'short')} at ${recs.length} campuses (${V.fmt.num(n)} families)`, { module: M });
          V.toast(`Sent to **${V.fmt.num(n)} families** across ${recs.length} campuses${r.type === 'PTM' || r.type === 'Exam' ? ' on the app and SMS' : ''}`, { tone: 'good' });
        },
        ed: (r) => { const recs = recsOf(r); if (recs.length === 1) eventForm(recs[0]); else dayDrawer(r.date); },
        del: async (r) => {
          const recs = recsOf(r); if (recs.length === 1) { if (await deleteEvent(recs[0])) V.refresh(); return; }
          if (!(await V.ui.confirm({ title: `Remove from ${recs.length} campuses?`, text: `“${r.title}” · ${range(r)} comes off the calendar at ${recs.map((e) => short(e.schoolId)).join(', ')}. Parents who already saw it get a cancellation note with the next update.`, yes: 'Remove everywhere', tone: 'danger' }))) return;
          recs.forEach((e) => V.db.remove('events', e.id)); V.log(`Removed “${r.title}” (${V.fmt.date(r.date, 'short')}) from ${recs.length} campus calendars`, { module: M });
          V.toast(`Removed **${r.title}** from ${recs.length} campuses`, { tone: 'good' }); V.refresh();
        },
      },
      onRow: (e) => dayDrawer(e.date),
    });
    api.setFilter && api.setFilter('when', 'Upcoming');

    V.bind(pg.body, {
      'cal-prev': () => V.go(`calendar/month?m=${prev}`),
      'cal-next': () => V.go(`calendar/month?m=${next}`),
      'cal-today': () => V.go('calendar/month'),
      'cal-tf': (b) => { const t = b.dataset.id; if (hidden.has(t)) hidden.delete(t); else hidden.add(t); b.classList.toggle('off', hidden.has(t)); drawGrid(); },
      'cal-day': (c) => dayDrawer(c.dataset.id),
      'cal-fix': (b) => { const c = cl[+b.dataset.id]; if (!c) return; const r = fixClash(c); V.toast(r.moved ? `Moved **${c.a.title}** to ${V.fmt.date(r.to, 'day')} — clash cleared` : 'No free day found in the next two months', { tone: r.moved ? 'good' : 'warn' }); V.refresh(); },
      'cal-keep': (b) => { const c = cl[+b.dataset.id]; if (!c) return; dismissClash(c); V.toast('Kept as planned — AI won’t flag this pair again', { tone: 'good' }); V.refresh(); },
      'cal-scan': async (b) => { b.disabled = true; await V.ai.think(600, 1000); const r = autoRules().find((x) => x.id === 'clash'); const eff = r ? runRule(r) : ''; V.toast(`Scanned ${V.db.scope('events', (e) => e.date >= todayIso() && e.date <= off(60)).length} upcoming items · ${eff}`, { tone: 'ai' }); V.refresh(); },
    });
  }

  /* --------------------------------------------------------------- academic */
  function workingDays(sid) {
    const board = isBoarding(sid); const hol = holidaysFor(sid); const t = todayIso(); const extra = new Set(evAll().filter((e) => e.schoolId === sid && /working saturday/i.test(e.title)).map((e) => e.date));
    const byMonth = new Array(12).fill(0); let total = 0, done = 0;
    for (let d = new Date(V.sessionStart); V.iso(d) <= A(3, 31); d = V.addDays(d, 1)) {
      const dw = d.getDay(); if (dw === 0) continue;
      if (dw === 6 && !board && !extra.has(V.iso(d))) { const nth = Math.ceil(d.getDate() / 7); if (nth === 2 || nth === 4) continue; }
      const iso = V.iso(d); if (holidayOn(iso, sid, hol)) continue;
      total++; byMonth[(d.getMonth() + 9) % 12]++; if (iso <= t) done++;
    }
    return { total, done, byMonth, target: isJunior(sid) ? 200 : 220 };
  }
  function complianceChecks(sid) {
    const out = []; const wd = workingDays(sid); const evs = evAll().filter((e) => forSchool(e, sid));
    out.push({ k: 'working days', ok: wd.total >= wd.target, text: `**${wd.total} working days** planned against the RTE norm of ${wd.target}${wd.total >= wd.target ? ` — ${wd.total - wd.target} to spare` : ` — short by ${wd.target - wd.total}; open two 2nd-Saturdays in January`}.` });
    const exams = V.sortBy(evs.filter((e) => e.type === 'Exam' && e.schoolId === sid && !/board exam/i.test(e.title)), (e) => e.date);
    const ptms = evs.filter((e) => e.type === 'PTM' && e.schoolId === sid);
    const gaps = exams.filter((x) => !ptms.some((p) => p.date > endOf(x) && V.daysBetween(endOf(x), p.date) <= 21) && endOf(x) < A(3, 1));
    out.push({ k: 'PTM after exams', ok: !gaps.length, text: gaps.length ? `**${gaps.length} exam${gaps.length > 1 ? 's have' : ' has'} no PTM within 3 weeks** — ${gaps.slice(0, 2).map((x) => `${x.title} (${V.fmt.date(endOf(x), 'short')})`).join(', ')}. Parents hear about results too late to act.` : 'Every exam is followed by a PTM within 3 weeks.' });
    const breaks = evs.filter((e) => e.type === 'Holiday' && e.end);
    const after = exams.filter((x) => breaks.some((b) => { const g = V.daysBetween(b.end, x.date); return g >= 1 && g <= 2; }));
    out.push({ k: 'revision gap after breaks', ok: !after.length, text: after.length ? `**${after[0].title}** starts within 2 days of a break ending — give students a revision week.` : 'No exam starts straight after a break.' });
    if (!isJunior(sid)) { const be = evs.find((e) => /board examinations/i.test(e.title)); const clash = be ? evs.filter((e) => e.schoolId === sid && (e.type === 'Sports' || e.type === 'Event') && covers(be, e.date)) : []; out.push({ k: 'board window', ok: !clash.length, text: clash.length ? `**${clash.length} event${clash.length > 1 ? 's' : ''}** fall inside the CBSE board window (${be ? range(be) : ''}).` : `The CBSE board window${be ? ` (${range(be)})` : ''} is clear of school events.` }); }
    const nat = ['Independence Day', 'Gandhi Jayanti', 'Republic Day'].filter((t) => !evs.some((e) => e.title === t));
    out.push({ k: 'national holidays', ok: !nat.length, text: nat.length ? `Missing national holiday: ${nat.join(', ')}.` : 'National holidays (Independence Day, Gandhi Jayanti, Republic Day) are all on the calendar.' });
    const c = clashes().filter((x) => x.sids.includes(sid) || x.sids.includes(null)).length;
    out.push({ k: 'open clashes', ok: !c, text: c ? `**${c} clash${c > 1 ? 'es' : ''}** in the next 60 days still need a decision on the Month tab.` : 'No open clashes in the next 60 days.' });
    return { out, wd };
  }
  function tabAcademic(pg) {
    const sids = scopeSids(); const wd = Object.fromEntries(sids.map((sid) => [sid, workingDays(sid)]));
    const pub = V.kv('calPublished', {}); const s0 = V.iso(V.sessionStart), s1 = A(3, 31); const span = V.daysBetween(s0, s1);
    const pct = (d) => V.clamp((V.daysBetween(s0, d) / span) * 100, 0, 100); const nowP = pct(todayIso());
    const one = sids.length === 1 ? sids[0] : null;
    const evsOf = (sid) => evAll().filter((e) => forSchool(e, sid) && endOf(e) >= s0 && e.date <= s1);
    const seg = (e, col) => `<span class="cal-seg" style="left:${pct(e.date)}%;width:${Math.max(0.5, pct(endOf(e)) - pct(e.date))}%;background:${col || TC[e.type]}" data-tip="${V.esc(`${e.title} · ${range(e)}`)}"></span>`;
    const dot = (e, col) => `<span class="cal-dot" style="left:${pct(e.date)}%;background:${col || TC[e.type]}" data-tip="${V.esc(`${e.title} · ${V.fmt.date(e.date, 'day')}`)}"></span>`;
    const row = (label, sub, inner) => `<div class="cal-gm"><div class="l"><b>${V.esc(label)}</b>${sub ? `<small>${V.esc(sub)}</small>` : ''}</div><div class="cal-track">${inner}<i class="cal-now" style="left:${nowP}%"></i></div></div>`;
    let gantt = `<div class="cal-mo"><span></span><div class="m">${[3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2].map((m) => `<span>${V.MONTHS[m]}</span>`).join('')}</div></div>`;
    if (one) {
      const ev = evsOf(one); const ranges = (f) => ev.filter(f);
      gantt += row('Terms', 'Two-term session', `${seg({ title: 'Term I', date: s0, end: A(9, 30) }, 'var(--q3)')}${seg({ title: 'Term II', date: A(10, 1), end: s1 }, 'var(--q5)')}`);
      gantt += row('Breaks', 'Summer, Diwali, winter', ranges((e) => e.type === 'Holiday' && e.end).map((e) => seg(e)).join(''));
      gantt += row('Holidays', `${ranges((e) => e.type === 'Holiday' && !e.end).length} gazetted & festival days`, ranges((e) => e.type === 'Holiday' && !e.end).map((e) => dot(e)).join(''));
      gantt += row('School exams', 'Tests, half-yearly, pre-boards, annual', ranges((e) => e.type === 'Exam' && !/board examinations|practical/i.test(e.title)).map((e) => (e.end ? seg(e) : dot(e))).join(''));
      if (!isJunior(one)) gantt += row('CBSE boards', 'Practicals and theory (X, XII)', ranges((e) => e.type === 'Exam' && /board examinations|practical/i.test(e.title)).map((e) => (e.end ? seg(e, 'var(--s7)') : dot(e, 'var(--s7)'))).join(''));
      gantt += row('PTMs', `${ranges((e) => e.type === 'PTM').length} parent–teacher meetings`, ranges((e) => e.type === 'PTM').map((e) => dot(e)).join(''));
      gantt += row('Events & sports', `${ranges((e) => e.type === 'Event' || e.type === 'Sports').length} on the calendar`, ranges((e) => e.type === 'Event' || e.type === 'Sports').map((e) => dot(e)).join(''));
    } else {
      sids.forEach((sid) => { const ev = evsOf(sid); gantt += row(short(sid), `${wd[sid].total} working days`, ev.filter((e) => (e.type === 'Holiday' || e.type === 'Exam') && e.end).map((e) => seg(e)).join('') + ev.filter((e) => e.type === 'PTM').map((e) => dot(e)).join('')); });
    }
    const totals = sids.map((sid) => wd[sid].total); const minS = sids[totals.indexOf(Math.min(...totals))];
    const changes = V.sum(sids, changesSince);
    const exAll = V.db.scope('events', (e) => e.type === 'Exam');
    const ptmGap = one ? (() => {
      const ex = V.sortBy(evAll().filter((e) => e.schoolId === one && e.type === 'Exam' && !/board examinations|practical/i.test(e.title) && endOf(e) <= off(10) && endOf(e) >= off(-30)), (e) => endOf(e)).pop(); if (!ex) return null;
      const p = V.sortBy(evAll().filter((e) => e.schoolId === one && e.type === 'PTM' && e.date > endOf(ex)), (e) => e.date)[0];
      if (!p || V.daysBetween(endOf(ex), p.date) <= 21) return null;
      const b = V.iso(V.addDays(V.parseISO(endOf(ex)), 10)); const to = freeDay(p, b > off(4) ? b : off(4));
      return to && to < p.date ? { ex, p, to } : null;
    })() : null;
    const items = [];
    items.push(wd[minS].total >= wd[minS].target ? { tone: 'good', text: `${one ? `**${short(one)}**` : `Every campus clears the RTE norm — lowest is **${short(minS)}**, which`} plans **${wd[minS].total} working days** against ${wd[minS].target}${one ? ` (${wd[minS].total - wd[minS].target} to spare). ${wd[minS].done} are done; ${wd[minS].total - wd[minS].done} remain` : ''}.`, action: { label: 'Run the full AI check', icon: 'sparkles', run: () => { runCheck(true); return false; } } } : { tone: 'bad', text: `**${short(minS)}** plans only **${wd[minS].total} working days** — ${wd[minS].target - wd[minS].total} short of the RTE norm of ${wd[minS].target}.`, action: { label: 'Open two Saturdays in January', icon: 'calendar', run: () => { V.log(`Two 2nd/4th-Saturday working days added in January at ${short(minS)}`, { module: M, schoolId: minS }); ['01-09', '01-23'].forEach((md) => addEvent({ schoolId: minS, date: A(1, +md.slice(3)), time: '08:00', title: 'Working Saturday (compensatory)', type: 'Event', venue: 'Classrooms' })); setTimeout(V.refresh, 400); return 'Two compensatory working Saturdays added in January'; } } });
    if (ptmGap) items.push({ tone: 'warn', text: `**${ptmGap.ex.title}** ${endOf(ptmGap.ex) < todayIso() ? 'ended' : 'ends'} ${V.fmt.date(endOf(ptmGap.ex), 'day')}, but the next PTM is ${V.daysBetween(endOf(ptmGap.ex), ptmGap.p.date)} days later (${V.fmt.date(ptmGap.p.date, 'day')}). Results reach parents faster if the PTM comes forward.`, action: { label: `Bring PTM forward to ${V.fmt.date(ptmGap.to, 'short')}`, icon: 'calendar', run: () => { moveEvent(ptmGap.p, ptmGap.to, 'AI — closer to exam results'); const pl = planFor(ptmGap.p); if (pl) pl.rem = {}; setTimeout(V.refresh, 400); return `PTM moved to ${V.fmt.date(ptmGap.to, 'day')} — families get the new date with the next update`; } } });
    if (changes) items.push({ tone: 'info', text: `**${changes} change${changes > 1 ? 's' : ''}** are not yet on the parents’ copy of the calendar.`, action: { label: 'Publish to parents', icon: 'send', run: () => { const m = doPublish(sids); setTimeout(V.refresh, 500); return m; } } });
    V.ai.strip(pg.ai, items);

    const pubOne = one ? pub[one] : null;
    const allPub = sids.filter((s) => pub[s]); const lastPub = allPub.length ? Math.max(...allPub.map((s) => pub[s].at)) : null;
    const holDays = one ? (() => { let n = 0; const hol = holidaysFor(one); for (let d = new Date(V.sessionStart); V.iso(d) <= s1; d = V.addDays(d, 1)) { if (d.getDay() !== 0 && holidayOn(V.iso(d), one, hol)) n++; } return n; })() : null;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Working days planned', value: one ? wd[one].total : Math.min(...totals), sub: one ? `RTE norm ${wd[one].target}` : `lowest campus · highest ${Math.max(...totals)}`, tone: (one ? wd[one].total >= wd[one].target : wd[minS].total >= wd[minS].target) ? 'good' : 'bad', icon: 'calendar' },
      { label: 'Taught so far', value: one ? wd[one].done : Math.round(V.avg(sids, (s) => wd[s].done)), sub: one ? `${wd[one].total - wd[one].done} to go` : 'average per campus', icon: 'check-circle' },
      { label: 'Exam windows', value: exAll.length, sub: `${exAll.filter((e) => endOf(e) >= todayIso()).length} still ahead`, icon: 'file' },
      { label: one ? 'Holiday weekdays' : 'Holidays & breaks', value: one ? holDays : V.db.scope('events', (e) => e.type === 'Holiday').length, sub: one ? 'Mon–Sat, incl. breaks' : 'items across campuses', icon: 'sun' },
      { label: 'Parents’ copy', value: (one ? pubOne : lastPub) ? V.fmt.date(one ? pubOne.at : lastPub, 'short') : 'Not yet', sub: changes ? `${changes} change${changes > 1 ? 's' : ''} since` : 'up to date', tone: changes ? 'warn' : 'good', icon: 'send' },
    ])}
      <section class="panel mt"><div class="panel-h"><div><h3>Session at a glance</h3><p>${V.session} · ${one ? 'terms, breaks, exams, PTMs and events' : 'breaks and exam windows by campus · diamonds are PTMs'} · the orange line is today</p></div>${B('Download PDF', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'cal-pdf' })}</div><div class="panel-b"><div class="cal-gantt">${gantt}</div></div></section>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: one ? 'Working days by month' : 'Working days by campus', sub: one ? 'Mon–Sat, minus holidays and 2nd/4th Saturdays · darker bars are done' : `Against the RTE norm (220; 200 for the junior school)`, body: '<div class="chart" id="cal-a1"></div>' })}
        <section class="panel"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>AI calendar check</h3><p>Working days, exam → PTM gaps, revision time, board window, holidays</p></div>${B('Re-check', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'cal-chk', tip: `Re-run six CBSE and RTE checks for ${one ? short(one) : 'every campus'}` })}</div><div class="panel-b"><div class="cal-chk" id="cal-chk"></div></div></section>
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>Calendar automations</h3><p>What runs on its own · toggle a rule or run it now</p></div></div><div class="panel-b cal-autos">${autoHtml('cal')}</div></section>`;
    const a1 = pg.body.querySelector('#cal-a1');
    if (one) { const curM = (V.today.getMonth() + 9) % 12; V.chart.bar(a1, { labels: [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2].map((m) => V.MONTHS[m]), series: [{ name: 'Working days', values: wd[one].byMonth, colors: wd[one].byMonth.map((_, i) => (i < curM ? 'var(--s1)' : i === curM ? 'var(--s7)' : 'var(--q2)')) }], height: 240, max: 28 }); }
    else V.chart.hbar(a1, { items: sids.map((s) => ({ label: short(s), sub: `${wd[s].done} done · RTE norm ${wd[s].target}`, value: wd[s].total, color: wd[s].total >= wd[s].target ? 'var(--s1)' : 'var(--bad)', display: `${wd[s].total} days` })), max: 260 });
    const checkHtml = (res) => (one ? res[0].out.map((x) => `<div class="r ${x.ok ? 'ok' : 'no'}">${V.icon(x.ok ? 'check-circle' : 'alert', 16)}<span>${V.md(x.text)}</span></div>`).join('')
      : res.map((r) => { const f = r.out.filter((x) => !x.ok); return `<div class="r ${f.length ? 'no' : 'ok'}">${V.icon(f.length ? 'alert' : 'check-circle', 16)}<span><b>${V.esc(short(r.sid))}</b> · ${r.out.length - f.length} of ${r.out.length} checks pass${f.length ? ' · fix ' + V.esc(f.map((x) => x.k).join(', ')) : ''}</span></div>`; }).join('') + '<p class="muted" style="font-size:12.5px;margin:10px 0 0">Pick a campus in the school switcher to see the detail behind each check.</p>');
    { const el = pg.body.querySelector('#cal-chk'); if (el) el.innerHTML = checkHtml(sids.map((sid) => ({ sid, ...complianceChecks(sid) }))); }
    async function runCheck(scroll) {
      const el = pg.body.querySelector('#cal-chk'); if (!el) return; if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.innerHTML = '<div class="shimmer" style="width:90%"></div><div class="shimmer" style="width:70%"></div><div class="shimmer" style="width:80%"></div>';
      await V.ai.think(600, 1000);
      const res = sids.map((sid) => ({ sid, ...complianceChecks(sid) }));
      const fails = V.sum(res, (r) => r.out.filter((x) => !x.ok).length);
      el.innerHTML = ''; await V.ai.typewrite(el, checkHtml(res));
      V.log(`AI calendar check run for ${sids.map(short).join(', ')} — ${fails ? fails + ' issue' + (fails > 1 ? 's' : '') + ' found' : 'all checks pass'}`, { module: M });
      V.toast(fails ? `${fails} thing${fails > 1 ? 's' : ''} to fix — details in the check panel` : 'All checks pass', { tone: fails ? 'warn' : 'good' });
    }
    V.bind(pg.body, Object.assign({ 'cal-chk': (b) => { b.disabled = true; runCheck(false).then(() => { b.disabled = false; }); }, 'cal-pdf': () => printCalendar() }, autoHandlers({})));
  }

  /* ----------------------------------------------------------------- houses */
  function resultsForm(e, evs) {
    const rule = V.kv('housePointRule', null) || { win: 25, runner: 10 };
    V.ui.form({
      title: `Results · ${e.title}`, sub: `${V.fmt.date(e.date, 'day')} · pick the winning house at each campus — points go to that campus’s house table`,
      voiceSample: `Dwarka winner Agni, Gurugram winner Vayu, ${rule.win} points`,
      fields: [
        ...evs.map((x) => ({ key: 'w_' + x.schoolId, label: `${short(x.schoolId)} — winner`, type: 'select', options: V.HOUSES, placeholder: 'Not decided yet', aliases: [short(x.schoolId).toLowerCase(), short(x.schoolId).toLowerCase() + ' winner'] })),
        { key: 'points', label: 'Points per win', type: 'number', required: true, aliases: ['points', 'ank'] },
      ],
      values: { points: rule.win },
      submitLabel: 'Award points', submitIcon: 'award',
      onSubmit: (v) => {
        const pts = Math.round(Number(v.points)); if (!pts || pts < 1 || pts > 500) { V.toast('Points should be between 1 and 500', { tone: 'warn' }); return false; }
        const done = evs.filter((x) => v['w_' + x.schoolId]);
        if (!done.length) { V.toast('Pick a winning house for at least one campus', { tone: 'warn' }); return false; }
        done.forEach((x) => { V.awardHousePoints({ schoolId: x.schoolId, house: v['w_' + x.schoolId], points: pts, reason: `${e.title} — winner`, src: 'Event', by: V.role().name }); const rec = V.db.get('events', x.id); if (rec) rec.scored = Date.now(); });
        V.save();
        V.toast(`**${e.title}** scored at ${done.length} campus${done.length > 1 ? 'es' : ''} · +${pts} each`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  function awardForm(preset = {}, after) {
    V.ui.form({
      title: 'Award house points', sub: 'Adds to the house table on every screen — wellbeing, assembly display and parent app', voiceSample: 'Award 25 points to Vayu house for winning the inter-house quiz',
      fields: [
        { key: 'house', label: 'House', type: 'select', options: V.HOUSES, required: true, aliases: ['to', 'house'] },
        { key: 'points', label: 'Points', type: 'number', required: true, aliases: ['award', 'give', 'ank'] },
        ...(V.isGroup() ? [{ key: 'campus', label: 'Campus', type: 'select', options: [{ value: 'all', label: 'All campuses' }, ...V.schools().map((s) => ({ value: s.id, label: s.short }))], aliases: ['campus'] }] : []),
        { key: 'src', label: 'Category', type: 'select', options: ['Event', 'Teacher', 'Discipline', 'Library', 'Community'], aliases: ['category'] },
        { key: 'reason', label: 'Reason', type: 'textarea', span: 2, required: true, aliases: ['for', 'reason', 'wajah', 'kyunki'] },
      ],
      values: Object.assign({ house: 'Agni', points: (V.kv('housePointRule', null) || {}).win || 25, src: 'Event', campus: V.isGroup() ? 'all' : undefined, reason: '' }, preset),
      submitLabel: 'Award points', submitIcon: 'award',
      onSubmit: (v) => {
        const pts = Math.round(Number(v.points)); if (!pts || Math.abs(pts) > 500) { V.toast('Points should be between 1 and 500', { tone: 'warn' }); return false; }
        const sid = V.isGroup() ? (v.campus && v.campus !== 'all' ? v.campus : null) : V.state.ui.school;
        V.awardHousePoints({ schoolId: sid, house: v.house, points: pts, reason: v.reason, src: v.src || 'Teacher', by: V.role().name });
        const t = V.sortBy(houseTotals(sid ? [sid] : scopeSids()), (x) => -x.v); const pos = t.findIndex((x) => x.h === v.house) + 1;
        V.toast(`**+${pts} to ${v.house}** — now ${pos === 1 ? 'leading' : `#${pos}`} with ${V.fmt.num(t[pos - 1].v)} points`, { tone: 'good' });
        if (after) after(v);
        V.refresh();
      },
    });
  }
  function tabHouses(pg) {
    const sids = scopeSids(); const tot = houseTotals(sids); const rank = V.sortBy(tot, (x) => -x.v); const lead = rank[0], second = rank[1];
    const awards = V.sortBy(V.db.scope('houseAwards'), (a) => -a.at);
    const since = V.addDays(V.today, -30).getTime(); const beh = behRows().filter((b) => sids.includes(b.schoolId));
    const dem = V.HOUSES.map((h) => { const l = beh.filter((b) => b.house === h && (b.points || 0) < 0 && b.at >= since); return { h, v: -V.sum(l, (b) => b.points), top: V.sortBy(Object.entries(V.countBy(l, (b) => b.category || 'Other')), (x) => -x[1])[0] }; });
    const worst = V.sortBy(dem, (x) => -x.v)[0]; const others = V.avg(dem.filter((x) => x.h !== worst.h), (x) => x.v) || 1;
    const upcoming = V.sortBy(V.db.scope('events', (e) => /inter-house/i.test(e.title) && e.date >= todayIso() && !e.scored), (e) => e.date);
    const upG = (() => { const m = new Map(); upcoming.forEach((e) => { const k = `${e.title}|${e.date}|${e.time || ''}`; const g = m.get(k); if (g) g.evs.push(e); else m.set(k, { e, evs: [e] }); }); return [...m.values()]; })();
    const monthStart = V.at(0, 0, -(V.today.getDate() - 1));
    const monthPts = V.sum(awards.filter((a) => a.at >= monthStart), (a) => a.points) + V.sum(beh.filter((b) => b.at >= monthStart), (b) => b.points || 0);
    const wins = awards.filter((a) => a.src === 'Event' && /winner/i.test(a.reason));
    const winsOf = (h) => { const n = wins.filter((a) => a.house === h).length; return `${n} event win${n === 1 ? '' : 's'}`; };
    const items = [{ tone: 'good', text: `**${lead.h}** leads with **${V.fmt.num(lead.v)} points**, ${V.fmt.num(lead.v - second.v)} ahead of ${second.h}.${upcoming[0] ? ` Next scoring event: **${upcoming[0].title}** on ${V.fmt.date(upcoming[0].date, 'day')}${V.isGroup() ? ' (' + short(upcoming[0].schoolId) + ')' : ''}.` : ''}`, action: { label: 'Announce standings at assembly', icon: 'megaphone', run: () => { V.log(`House standings announced at assembly: ${rank.map((x) => `${x.h} ${x.v}`).join(', ')}`, { module: M }); V.notify({ title: 'House standings on the assembly screen', text: rank.map((x) => `${x.h} ${V.fmt.num(x.v)}`).join(' · '), tone: 'info', icon: 'trophy', href: 'calendar/houses' }); return 'Standings sent to the assembly display and the parent app'; } }, secondary: upcoming[0] ? { label: 'Award the winner', run: () => awardForm({ reason: `${upcoming[0].title} — winner`, src: 'Event' }) } : null }];
    if (worst.v > 0) items.push({ tone: 'warn', text: `**${worst.h}** lost **${worst.v} points** to demerits in the last 30 days — ${(worst.v / others).toFixed(1)}× the other houses${worst.top ? `, mostly for “${worst.top[0].toLowerCase()}”` : ''}.`, action: { label: `Alert ${worst.h} mentor & captains`, icon: 'message', run: () => { V.log(`${worst.h} house mentor and captains alerted about ${worst.v} demerit points (30 days)`, { module: M }); return `${worst.h} mentor and captains alerted with the list`; } } });
    if (wins.length && !V.kv('housePointRule', null)) { const wb = V.sortBy(Object.entries(V.countBy(wins, (a) => a.house)), (x) => -x[1])[0]; items.push({ tone: 'info', text: `**${wins.length} inter-house events** scored this session — ${wb[0]} has won the most (${wb[1]}). Points per win vary from 25 to 50; standardising to 30 would make the race fairer.`, action: { label: 'Standardise to 30 per win', icon: 'scale', run: () => { V.kvSet('housePointRule', { win: 30, runner: 10, at: Date.now() }); V.log('House points rule set: 30 per inter-house win, 10 for runner-up', { module: M }); return 'Rule saved — 30 per win, 10 for runner-up from today'; } } }); }
    V.ai.strip(pg.ai, items);

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Leading house', value: lead.h, sub: `${V.fmt.num(lead.v)} points`, icon: 'trophy' },
      { label: 'Lead margin', value: lead.v - second.v, sub: `over ${second.h}`, icon: 'trending-up' },
      { label: 'Points this month', value: monthPts, sub: 'awards and merits, net of demerits', icon: 'award' },
      { label: 'Inter-house events scored', value: wins.length, sub: `${awards.length} awards logged`, icon: 'star' },
    ])}
      <div class="cal-hs mt">${rank.map((x, i) => `<div class="cal-h ${i === 0 ? 'lead' : ''}" style="--c:${HC[x.h]}"><span>${i + 1}. ${x.h}</span><b class="num">${V.fmt.num(x.v)}</b><small>${i === 0 ? 'Leading' : `${V.fmt.num(rank[0].v - x.v)} behind`} · ${winsOf(x.h)}</small></div>`).join('')}</div>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Points race', sub: 'Points earned each month this session', body: '<div class="chart" id="cal-h1"></div>' })}
        <section class="panel"><div class="panel-h"><div><h3>Standings</h3><p>${V.esc(V.scopeLabel())}</p></div>${B('Draft announcement', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'cal-ann' })}</div><div class="panel-b"><div id="cal-h2"></div><div class="ai-text mt" id="cal-ann"></div></div></section>
      </div>
      ${V.isGroup() ? '<section class="panel mt"><div class="panel-h"><div><h3>Campus × house</h3><p>Every campus runs its own house table · the leader is highlighted</p></div></div><div id="cal-h3"></div></section>' : ''}
      <div class="grid g2 mt">
        <section class="panel"><div class="panel-h"><div><h3>Coming up</h3><p>Inter-house events still to be scored</p></div></div><div class="panel-b" id="cal-h5"></div></section>
        ${V.ui.panel({ title: 'Events won', sub: 'Inter-house wins this session', body: '<div id="cal-h6"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Points log</h3><p>Every award with who gave it and why · reverse a mistaken entry</p></div></div><div id="cal-h4"></div></section>`;
    const nM = Math.max(2, (V.today.getFullYear() - sy()) * 12 + V.today.getMonth() - 3 + 1);
    const labels = Array.from({ length: nM }, (_, i) => V.MONTHS[(3 + i) % 12]);
    V.chart.line(pg.body.querySelector('#cal-h1'), { labels, series: V.HOUSES.map((h) => { const T = tot.find((x) => x.h === h).v; const w = labels.map((_, i) => { const mo = (3 + i) % 12; return (mo === 4 || mo === 5 ? 0.35 : 1) * (i === labels.length - 1 ? Math.max(0.12, V.today.getDate() / 30) : 1) * (0.7 + (V.hash(`hw|${h}|${i}|${sids.join()}`) % 60) / 100); }); const W = V.sum(w, (x) => x); return { name: h, color: HC[h], values: w.map((x) => Math.round((x / W) * T)) }; }), height: 250, area: false });
    V.chart.hbar(pg.body.querySelector('#cal-h2'), { items: rank.map((x) => ({ label: x.h, sub: winsOf(x.h), value: x.v, color: HC[x.h] })) });
    if (V.isGroup()) {
      const hp = housePts();
      V.ui.table(pg.body.querySelector('#cal-h3'), {
        rows: V.schools().map((sc) => { const t = houseTotals([sc.id]); const r = { id: sc.id, name: sc.short }; t.forEach((x) => { r[x.h] = x.v; }); r.lead = V.sortBy(t, (x) => -x.v)[0].h; return r; }), pageSize: 10, toolbar: false,
        columns: [{ key: 'name', label: 'Campus', sort: true, render: (r) => `<b style="font-weight:560">${V.esc(r.name)}</b>` }, ...V.HOUSES.map((h) => ({ key: h, label: h, align: 'r', sort: true, render: (r) => `<span class="num" style="${r.lead === h ? `font-weight:700;color:${HC[h]}` : ''}">${V.fmt.num(r[h])}</span>` })), { key: 'lead', label: 'Leader', render: (r) => V.ui.badge(r.lead, 'ink') }],
      });
      void hp;
    }
    pg.body.querySelector('#cal-h5').innerHTML = upG.length ? `<div class="list">${upG.slice(0, 5).map(({ e, evs: ge }, gi) => `<div class="li"><span class="ico">${V.icon('trophy', 16)}</span><div class="t"><b class="ellip">${V.esc(e.title)}</b><small>${V.fmt.date(e.date, 'day')}${e.time && e.time !== '—' ? ' · ' + fmtTime(e.time) : ''} · ${V.esc(e.venue)}${V.isGroup() ? ' · ' + V.esc(ge.length >= V.schools().length ? `all ${ge.length} campuses` : ge.map((x) => short(x.schoolId)).join(', ')) : ''}</small></div>${ge.length > 1 ? B('Record results', { kind: 'soft', size: 'xs', icon: 'award', act: 'cal-hres', id: gi }) : B('Award winner', { kind: 'soft', size: 'xs', icon: 'award', act: 'cal-hev', id: e.id })}</div>`).join('')}</div>` : V.ui.empty('Every inter-house event so far is scored — add the next one from the Month tab', 'trophy');
    const wonBy = V.HOUSES.map((h) => ({ label: h, value: wins.filter((a) => a.house === h).length, color: HC[h] }));
    if (V.sum(wonBy, (x) => x.value)) V.chart.donut(pg.body.querySelector('#cal-h6'), { items: wonBy, size: 150, thickness: 18, center: { value: String(wins.length), label: 'wins' } }); else pg.body.querySelector('#cal-h6').innerHTML = V.ui.empty('No wins yet', 'trophy');
    V.ui.table(pg.body.querySelector('#cal-h4'), {
      rows: awards, pageSize: 8, search: 'Search reason or teacher…', searchKeys: ['reason', 'by', 'house'],
      filters: [{ key: 'house', label: 'All houses', options: V.HOUSES }, { key: 'src', label: 'All sources' }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'at', label: 'Date', sort: true, render: (a) => `<span class="muted">${V.fmt.date(a.date || a.at, 'short')}</span>` },
        { key: 'house', label: 'House', sort: true, render: (a) => `<span class="row gap-s" style="gap:8px"><i style="width:9px;height:9px;border-radius:3px;background:${HC[a.house]};display:inline-block"></i><b style="font-weight:560">${V.esc(a.house)}</b></span>` },
        { key: 'points', label: 'Points', align: 'r', sort: true, render: (a) => `<b class="num" style="color:var(--${a.points >= 0 ? 'good' : 'bad'})">${a.points > 0 ? '+' : ''}${a.points}</b>` },
        { key: 'reason', label: 'Reason', render: (a) => `<div style="max-width:360px" class="ellip">${V.esc(a.reason)}</div>` },
        { key: 'src', label: 'Source', render: (a) => V.ui.badge(a.src, a.src === 'Event' ? 'info' : a.src === 'Library' ? 'brand' : 'neutral') },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', render: (a) => V.esc(short(a.schoolId)) }] : []),
        { key: 'by', label: 'By', render: (a) => `<span class="muted">${V.esc(a.by || '')}</span>` },
        { key: 'x', label: '', align: 'r', render: () => B('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Reverse this award', attrs: 'data-ract="rev"' }) },
      ],
      actions: { rev: async (a) => { if (!(await V.ui.confirm({ title: 'Reverse this award?', text: `${a.points} points from ${a.house} — “${a.reason}”. The house table updates everywhere.`, yes: 'Reverse' }))) return; reverseAward(a); V.toast(`Reversed — ${a.points} points removed from ${a.house}`, { tone: 'good' }); V.refresh(); } },
    });
    V.bind(pg.body, {
      'cal-hev': (b) => { const e = V.db.get('events', b.dataset.id); awardForm({ reason: e ? `${e.title} — winner` : '', src: 'Event', campus: e && e.schoolId ? e.schoolId : 'all' }, () => { if (e) { e.scored = Date.now(); V.save(); } }); },
      'cal-hres': (b) => { const g = upG[+b.dataset.id]; if (g) resultsForm(g.e, g.evs); },
      'cal-ann': async (b) => {
        b.disabled = true; const el = pg.body.querySelector('#cal-ann'); el.innerHTML = '<div class="shimmer" style="width:85%"></div><div class="shimmer" style="width:60%"></div>';
        await V.ai.think(500, 900);
        const lastWin = wins[0];
        const html = `<p>Good morning, everyone! Here is the house table this week. <b>${lead.h}</b> holds the top spot with <b>${V.fmt.num(lead.v)}</b> points, and <b>${second.h}</b> is just ${V.fmt.num(lead.v - second.v)} behind. ${lastWin ? `Congratulations to <b>${lastWin.house}</b> for winning the ${V.esc(lastWin.reason.replace(/ — winner$/, '').toLowerCase())}! ` : ''}${upcoming[0] ? `Next up is the <b>${V.esc(upcoming[0].title.toLowerCase())}</b> on ${V.fmt.date(upcoming[0].date, 'day')} — every point counts.` : 'Every point counts.'}</p><p class="muted">हिंदी: ${HOUSE_HI(lead.h)} सदन ${V.fmt.num(lead.v)} अंकों के साथ सबसे आगे है।</p>`;
        await V.ai.typewrite(el, html); b.disabled = false;
        V.log('AI drafted the house-standings assembly announcement', { module: M });
      },
    });
  }
  const HOUSE_HI = (h) => ({ Agni: 'अग्नि', Prithvi: 'पृथ्वी', Vayu: 'वायु', Jal: 'जल' }[h] || h);

  /* ------------------------------------------------------------- activities */
  const inferCat = (t) => (/olympiad|quiz|math|science|coding|hackathon|spell|einstein/i.test(t) ? 'Academic' : /paint|art|dance|music|kathak|theatre|kavita|story|song|colour/i.test(t) ? 'Arts' : /mun|debate|elocution/i.test(t) ? 'Debate & MUN' : /clean|scout|guide|eco|community/i.test(t) ? 'Community' : 'Sports');
  function achForm(preset = {}) {
    const ex = V.db.scope('students', (s) => s.status === 'Active' && V.gradeIndex(s.grade) >= 8)[11];
    V.ui.form({
      title: 'Add an achievement', sub: 'Shows on the achievements wall, the student’s profile and — if you choose — the parent app and newsletter',
      voiceSample: ex ? `Student ${ex.name} won gold at the state judo championship on ${V.fmt.date(V.addDays(V.today, -6), 'short')}` : 'Student name won gold at the state judo championship last week',
      fields: [
        { key: 'student', label: 'Student', type: 'text', required: true, placeholder: 'Full name', aliases: ['student', 'name', 'chhatra'] },
        { key: 'pos', label: 'Position', type: 'select', options: ['Gold', 'Silver', 'Bronze', 'Winner', 'Runner-up', 'First prize', 'Second prize', 'Best Delegate', 'Merit certificate', 'Selected'], aliases: ['won', 'got', 'position', 'jeeta'] },
        { key: 'title', label: 'Competition', type: 'text', span: 2, required: true, aliases: ['at the', 'in the', 'competition', 'pratiyogita'] },
        { key: 'level', label: 'Level', type: 'select', options: LEVELS, aliases: ['level', 'star'] },
        { key: 'cat', label: 'Area', type: 'select', options: CATS, placeholder: 'Let AI decide', aliases: ['area', 'category'] },
        { key: 'date', label: 'Date', type: 'date', aliases: ['on', 'date', 'tarikh'] },
        { key: 'share', label: 'Share on the parent app and newsletter', type: 'checkbox', aliases: ['share'] },
      ],
      values: Object.assign({ pos: 'Gold', level: 'District', cat: '', date: off(-1), share: true }, preset),
      submitLabel: 'Add to the wall', submitIcon: 'award',
      onSubmit: (v) => {
        const st = V.ai.findStudents(V.ai.norm(v.student), 3)[0];
        if (!st) { V.toast(`No student named “${v.student}” ${V.isGroup() ? 'in the group' : 'at ' + V.school().short} — check the spelling`, { tone: 'warn' }); return false; }
        const cat = v.cat || inferCat(v.title);
        V.db.add('achievements', { schoolId: st.schoolId, studentId: st.id, title: v.title, level: v.level || 'School', cat, pos: v.pos || 'Winner', date: v.date || todayIso(), shared: !!v.share });
        V.log(`Achievement added: ${st.name} (${V.fmt.cls(st.grade, st.section)}) — ${v.pos} at ${v.title}${v.share ? ' · shared with parents' : ''}`, { module: M, schoolId: st.schoolId });
        if ((v.level === 'State' || v.level === 'National' || v.level === 'International')) V.notify({ title: `${st.name}: ${v.pos} at ${v.level.toLowerCase()} level`, text: `${v.title} · ${V.fmt.cls(st.grade, st.section)}`, tone: 'good', icon: 'trophy', href: 'calendar/activities' });
        V.toast(`**${st.name}** added to the wall — ${v.pos}, ${v.title}`, { tone: 'good', action: { label: 'Open profile', run: () => V.openStudent(st.id) } });
        V.refresh();
      },
    });
  }
  function enrolForm(c) {
    const ex = V.db.scope('students', (s) => s.schoolId === c.schoolId && s.status === 'Active' && V.gradeIndex(s.grade) >= 6)[4];
    V.ui.form({
      title: `Enrol in ${c.name}`, sub: `${c.members}/${c.cap} enrolled${c.wait ? ` · ${c.wait} waiting` : ''} · ${c.day} ${c.time} · ${c.venue}`, voiceSample: ex ? `Enrol ${ex.name}` : 'Enrol the student by name',
      fields: [{ key: 'student', label: 'Student', type: 'text', required: true, aliases: ['enrol', 'enroll', 'student', 'name', 'add'] }, { key: 'note', label: 'Note for the coach', type: 'textarea', span: 2, aliases: ['note'] }],
      submitLabel: 'Enrol', submitIcon: 'user-plus',
      onSubmit: (v) => {
        const st = V.ai.findStudents(V.ai.norm(v.student), 3).find((s) => s.schoolId === c.schoolId);
        if (!st) { V.toast(`No student named “${v.student}” at ${short(c.schoolId)}`, { tone: 'warn' }); return false; }
        const rec = V.db.get('clubs', c.id); const full = rec.members >= rec.cap;
        if (full) rec.wait = (rec.wait || 0) + 1; else rec.members += 1; V.save();
        V.log(`${st.name} ${full ? 'wait-listed for' : 'enrolled in'} ${c.name} (${short(c.schoolId)})`, { module: M, schoolId: c.schoolId });
        V.toast(full ? `${c.name} is full — **${st.name}** is #${rec.wait} on the waiting list` : `**${st.name}** enrolled in ${c.name} · parents notified`, { tone: full ? 'warn' : 'good' });
        V.refresh();
      },
    });
  }
  function tabActivities(pg) {
    const clubs = V.db.scope('clubs'); const comps = V.sortBy(V.db.scope('competitions'), (c) => c.date); const ach = V.sortBy(V.db.scope('achievements'), (a) => a.date).reverse();
    const full = clubs.filter((c) => c.members >= c.cap && c.wait > 0); const closing = comps.filter((c) => c.status === 'Entries open' && c.deadline && V.daysBetween(V.today, c.deadline) <= 10 && c.deadline >= todayIso());
    const unshared = ach.filter((a) => !a.shared);
    const items = [];
    if (full.length) { const c = V.sortBy(full, (x) => -x.wait)[0]; items.push({ tone: 'warn', text: `**${c.name}**${V.isGroup() ? ` (${short(c.schoolId)})` : ''} is full with **${c.wait} students waiting**${full.length > 1 ? `; ${full.length - 1} more club${full.length > 2 ? 's are' : ' is'} full too` : ''}. A second batch on another day would take everyone.`, action: { label: 'Open a second batch', icon: 'plus', run: () => { const rec = V.db.get('clubs', c.id); const moved = rec.wait; rec.cap += 20; rec.members += Math.min(moved, 20); rec.wait = Math.max(0, moved - 20); V.save(); V.log(`${c.name}: second batch opened (+20 seats), ${Math.min(moved, 20)} wait-listed students enrolled`, { module: M, schoolId: c.schoolId }); setTimeout(V.refresh, 400); return `Second batch opened — ${Math.min(moved, 20)} students moved off the waiting list`; } } }); }
    if (closing.length) { const c = closing[0]; const n = 12; items.push({ tone: 'info', text: `Entries for **${c.title}**${V.isGroup() ? ` (${short(c.schoolId)})` : ''} close ${V.fmt.date(c.deadline, 'day')} — only **${c.entries}** nominated so far. AI picked the ${n} strongest candidates from recent ${c.cat === 'Sports' ? 'trials' : 'marks'}.`, action: { label: `Nominate ${n} more`, icon: 'user-plus', run: () => { const rec = V.db.get('competitions', c.id); rec.entries += n; rec.status = 'Registered'; V.save(); V.log(`${n} students nominated for ${c.title} (${short(c.schoolId)}) — registration submitted`, { module: M, schoolId: c.schoolId }); setTimeout(V.refresh, 400); return `${rec.entries} students registered for ${c.title}`; } } }); }
    if (unshared.length) items.push({ tone: 'good', text: `**${unshared.length} recent achievement${unshared.length > 1 ? 's' : ''}** ${unshared.length > 1 ? 'haven’t' : 'hasn’t'} reached parents yet — ${unshared.slice(0, 2).map((a) => `${(V.db.get('students', a.studentId) || {}).first || 'a student'} (${a.pos}, ${a.title})`).join(', ')}.`, action: { label: 'Share on app & newsletter', icon: 'send', run: () => { unshared.forEach((a) => { a.shared = true; }); V.save(); V.log(`${unshared.length} achievements shared on the parent app and newsletter`, { module: M }); setTimeout(V.refresh, 400); return `${unshared.length} achievements shared with families`; } } });
    V.ai.strip(pg.ai, items);

    const enrolled = V.sum(clubs, (c) => c.members);
    const medals = ach.filter((a) => ['State', 'National', 'International'].includes(a.level)).length;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Clubs & teams', value: clubs.length, sub: `${clubs.filter((c) => c.kind === 'Team').length} sports teams`, icon: 'users' },
      { label: 'Seats filled', value: enrolled, sub: `${V.fmt.num(V.sum(clubs, (c) => c.wait || 0))} on waiting lists`, icon: 'user-plus' },
      { label: 'Competitions ahead', value: comps.filter((c) => c.date >= todayIso()).length, sub: `${closing.length} closing within 10 days`, icon: 'flag' },
      { label: 'Achievements', value: ach.length, sub: `${medals} at state level or above`, icon: 'trophy' },
    ])}
      <section class="panel mt"><div class="panel-h"><div><h3>Achievements wall</h3><p>Tap a name to open the student’s profile</p></div><div class="row gap-s">${B('Write newsletter blurb', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'cal-nl' })}${B('Add achievement', { kind: 'soft', size: 'sm', icon: 'plus', act: 'cal-acha' })}</div></div><div class="panel-b"><div class="ai-text" id="cal-nlt" style="margin-bottom:0"></div><div class="cal-walls" id="cal-wall"></div>${ach.length > 8 ? `<div class="row" style="justify-content:center;margin-top:14px">${B(achAll ? 'Show fewer' : `Show all ${ach.length}`, { kind: 'ghost', size: 'sm', act: 'cal-acht' })}</div>` : ''}</div></section>
      <div class="grid g-21 mt">
        <section class="panel"><div class="panel-h"><div><h3>Clubs & teams</h3><p>Enrol students, message parents, open batches</p></div></div><div id="cal-clubs"></div></section>
        <div style="display:flex;flex-direction:column;gap:16px">${V.ui.panel({ title: 'Achievements by area', sub: 'This session', body: '<div id="cal-ac1"></div>' })}${V.ui.panel({ title: 'Most popular', sub: 'Seats filled', body: '<div id="cal-ac2"></div>' })}</div>
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Competitions</h3><p>Inter-school, zonal, state and national · nominate or record results</p></div></div><div id="cal-comp"></div></section>`;
    const medalCls = (p) => (/gold|first|winner|best/i.test(p) ? 'g' : /silver|second|runner/i.test(p) ? 's' : /bronze/i.test(p) ? 'b' : '');
    pg.body.querySelector('#cal-wall').innerHTML = (achAll ? ach : ach.slice(0, 8)).map((a, i) => { const s = V.db.get('students', a.studentId); if (!s) return ''; return `<div class="cal-ach" style="animation-delay:${i * 30}ms"><div class="row gap-s" style="min-width:0">${V.ui.avatar(s.name, { size: 38 })}<div style="min-width:0"><button type="button" class="cal-name" data-act="cal-stu" data-id="${s.id}">${V.esc(s.name)}</button><small>${V.esc(V.fmt.cls(s.grade, s.section))}${V.isGroup() ? ' · ' + V.esc(short(s.schoolId)) : ''} · ${V.esc(s.house)}</small></div></div><span class="cal-medal ${medalCls(a.pos)}">${V.icon(a.cat === 'Sports' ? 'trophy' : 'award', 14)}${V.esc(a.pos)}</span><b class="cal-at">${V.esc(a.title)}</b><small>${V.esc(a.level)} · ${V.esc(a.cat)} · ${V.fmt.date(a.date, 'short')}${a.shared ? '' : ' · not shared yet'}</small></div>`; }).join('') || V.ui.empty('No achievements yet', 'trophy');
    V.chart.donut(pg.body.querySelector('#cal-ac1'), { items: CATS.map((c, i) => ({ label: c, value: ach.filter((a) => a.cat === c).length, color: V.chart.color(i) })).filter((x) => x.value), size: 132, thickness: 16, center: { value: String(ach.length), label: 'total' } });
    const pop = Object.values(V.groupBy(clubs, (c) => c.name)).map((l) => ({ name: l[0].name, v: V.sum(l, (c) => c.members), n: l.length }));
    V.chart.hbar(pg.body.querySelector('#cal-ac2'), { items: V.sortBy(pop, (x) => -x.v).slice(0, 5).map((x, i) => ({ label: x.name, sub: V.isGroup() ? `${x.n} campus${x.n > 1 ? 'es' : ''}` : '', value: x.v, color: V.chart.color(i) })) });
    V.ui.table(pg.body.querySelector('#cal-clubs'), {
      rows: V.sortBy(clubs, (c) => c.name), pageSize: 8, search: 'Search clubs or coaches…', searchKeys: ['name', 'lead', 'venue'],
      filters: [{ key: 'kind', label: 'Clubs & teams', options: ['Club', 'Team'] }, { key: 'day', label: 'Any day', options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'name', label: 'Club', sort: true, render: (c) => `<b style="font-weight:560">${V.esc(c.name)}</b><div class="muted" style="font-size:12px">${V.esc(c.kind)} · ${V.esc(c.grades)}${V.isGroup() ? ' · ' + V.esc(short(c.schoolId)) : ''}</div>` },
        { key: 'lead', label: 'Lead', render: (c) => `<span class="ellip" style="max-width:150px;display:block">${V.esc(c.lead)}</span>` },
        { key: 'day', label: 'When', render: (c) => `<span style="white-space:nowrap">${V.esc(c.day)} · ${fmtTime(c.time)}</span><div class="muted ellip" style="font-size:12px;max-width:130px">${V.esc(c.venue)}</div>` },
        { key: 'members', label: 'Seats', sort: (c) => c.members / c.cap, render: (c) => `<div class="row gap-s">${V.ui.progress(c.members / c.cap, { w: 64, tone: c.members >= c.cap ? 'bad' : '' })}<span class="num">${c.members}/${c.cap}</span></div>${c.wait ? `<div class="muted" style="font-size:12px">${c.wait} waiting</div>` : ''}` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${B('Enrol', { kind: 'soft', size: 'xs', icon: 'user-plus', attrs: 'data-ract="en"' })}${B('', { kind: 'ghost', size: 'xs', icon: 'message', tip: 'Message parents', attrs: 'data-ract="msg"' })}</div>` },
      ],
      actions: { en: (c) => enrolForm(c), msg: (c) => { V.log(`Message sent to parents of ${c.members} ${c.name} members (${short(c.schoolId)})`, { module: M, schoolId: c.schoolId }); V.toast(`Message sent to **${c.members} families** in ${c.name}`, { tone: 'good' }); } },
    });
    V.ui.table(pg.body.querySelector('#cal-comp'), {
      rows: V.sortBy(comps, (c) => (c.date >= todayIso() ? '0' + c.date : '1' + (99999999 - +c.date.replace(/-/g, '')))), pageSize: 8, search: 'Search competitions…', searchKeys: ['title', 'level', 'cat'],
      filters: [{ key: 'status', label: 'Any status', options: ['Entries open', 'Registered', 'Result in'] }, { key: 'level', label: 'All levels', options: LEVELS }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'title', label: 'Competition', sort: true, render: (c) => `<b style="font-weight:560">${V.esc(c.title)}</b><div class="muted" style="font-size:12px">${V.esc(c.cat)}${V.isGroup() ? ' · ' + V.esc(short(c.schoolId)) : ''}</div>` },
        { key: 'level', label: 'Level', render: (c) => V.ui.badge(c.level, ['State', 'National', 'International'].includes(c.level) ? 'brand' : 'neutral') },
        { key: 'date', label: 'Date', sort: true, render: (c) => `${V.fmt.date(c.date, 'short')}${c.deadline && c.status === 'Entries open' ? `<div class="muted" style="font-size:12px">entries close ${V.fmt.date(c.deadline, 'short')}</div>` : ''}` },
        { key: 'entries', label: 'Entries', align: 'r', sort: true, render: (c) => `<span class="num">${c.entries}</span>` },
        { key: 'status', label: 'Status', render: (c) => `${V.ui.badge(c.status, { 'Entries open': 'warn', Registered: 'info', 'Result in': 'good' }[c.status])}${c.result ? `<div class="muted" style="font-size:12px;margin-top:2px">${V.esc(c.result)}</div>` : ''}` },
        { key: 'x', label: '', align: 'r', render: (c) => (c.status === 'Entries open' ? B('Nominate', { kind: 'soft', size: 'xs', icon: 'user-plus', attrs: 'data-ract="nom"' }) : c.status === 'Registered' && c.date >= todayIso() ? B('Add entries', { kind: 'ghost', size: 'xs', icon: 'user-plus', attrs: 'data-ract="nom"' }) : B(c.status === 'Result in' ? 'Add to wall' : 'Record result', { kind: 'ghost', size: 'xs', icon: 'award', attrs: 'data-ract="res"' })) },
      ],
      actions: {
        nom: (c) => { const rec = V.db.get('competitions', c.id); const n = 6; rec.entries += n; rec.status = 'Registered'; V.save(); V.log(`${n} students nominated for ${c.title} (${short(c.schoolId)})`, { module: M, schoolId: c.schoolId }); V.toast(`${n} students nominated — **${rec.entries}** registered for ${c.title}`, { tone: 'good' }); V.refresh(); },
        res: (c) => achForm({ title: c.title, level: ['Inter-school', 'Zonal', 'District', 'State', 'National', 'International'].includes(c.level) ? c.level : 'District', cat: c.cat }),
      },
    });
    V.bind(pg.body, {
      'cal-stu': (b) => V.openStudent(b.dataset.id),
      'cal-acha': () => achForm(),
      'cal-acht': () => { achAll = !achAll; V.refresh(); },
      'cal-nl': async (b) => {
        b.disabled = true; const el = pg.body.querySelector('#cal-nlt'); el.style.marginBottom = '14px'; el.innerHTML = '<div class="shimmer" style="width:85%"></div><div class="shimmer" style="width:65%"></div>';
        await V.ai.think(500, 900);
        const top = ach.slice(0, 4).map((a) => ({ a, s: V.db.get('students', a.studentId) })).filter((x) => x.s);
        const html = `<p><b>Making us proud.</b> ${top.map((x, i) => `${i === top.length - 1 && top.length > 1 ? 'and ' : ''}<b>${V.esc(x.s.name)}</b> (${V.esc(V.fmt.cls(x.s.grade, x.s.section))}) — ${V.esc(x.a.pos.toLowerCase())} at the ${V.esc(x.a.title)}`).join(', ')}. ${medals ? `That makes <b>${medals}</b> state-level or higher honours this session. ` : ''}Well done to every student and coach — and thank you, parents, for the early mornings and weekend drives.</p>`;
        el.innerHTML = ''; await V.ai.typewrite(el, html); b.disabled = false;
        V.log('AI drafted the achievements newsletter blurb', { module: M });
      },
    });
  }

  /* -------------------------------------------------------------------- PTM */
  const SLOTS = (() => { const out = []; const p = (x, video) => out.push({ t: `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`, video }); for (let x = 510; x < 810; x += 10) { if (x >= 660 && x < 680) continue; p(x, false); } for (let x = 840; x < 930; x += 10) p(x, true); return out; })();
  const IN_N = SLOTS.filter((s) => !s.video).length;
  const prio = (s) => (s.risk || 0) >= 62 || (s.att != null && s.att < 78) || ((s.fee || {}).overdueDays || 0) > 60;
  const prioWhy = (s) => ((s.risk || 0) >= 62 ? 'At risk' : s.att != null && s.att < 78 ? `Attendance ${Math.round(s.att)}%` : 'Fee overdue');
  const planFor = (e) => V.db.find('ptmPlans', (p) => p.eventId === e.id);
  const ptmEvents = (sid) => V.sortBy(evAll().filter((e) => e.schoolId === sid && e.type === 'PTM' && e.date >= todayIso()), (e) => e.date);
  function ptmGrades(e, sid) {
    const sc = V.schoolOf(sid); const m = e.title.match(/Classes?\s+(\d{1,2})\s*[–-]\s*(\d{1,2})/);
    let gs = m ? sc.grades.filter((g) => +g >= +m[1] && +g <= +m[2]) : [];
    if (!gs.length) { const one = e.title.match(/Class\s+(\d{1,2})/); gs = one && sc.grades.includes(one[1]) ? [one[1]] : sc.grades.filter((g) => V.gradeIndex(g) >= 3); }
    return gs;
  }
  const desksOf = (plan, e) => { const sc = V.schoolOf(plan.schoolId); return ptmGrades(e, plan.schoolId).flatMap((g) => Array.from({ length: sc.sections }, (_, i) => { const sec = 'ABCDE'[i]; const t = V.classTeacher(plan.schoolId, g, sec); return { id: `${g}${sec}`, key: `${g}${sec}`, grade: g, section: sec, label: V.fmt.cls(g, sec), teacher: t ? t.name : 'Class teacher' }; })); };
  const isBooked = (plan, s, dk) => { if (prio(s) && plan.called) return true; if (!plan.generated || !plan.invitedAt) return false; const h = (V.hash(s.id + plan.id) % 100) / 100; if (prio(s)) return h < 0.42; return h < (plan.reminded || (plan.rem || {})[dk] ? 0.87 : 0.66); };
  function deskState(plan, desk) {
    const studs = V.sortBy(stuOf(plan.schoolId, desk.grade, desk.section), (s) => (prio(s) ? 0 : 1000) + (s.roll || 0));
    const taken = new Array(SLOTS.length).fill(null); const ov = plan.ov || {};
    studs.forEach((s) => { const o = ov[s.id]; if (o != null && o >= 0 && o < SLOTS.length && !taken[o]) taken[o] = s; });
    studs.forEach((s) => { if (ov[s.id] != null || !isBooked(plan, s, desk.key)) return; const i = taken.findIndex((x) => !x); if (i >= 0) taken[i] = s; });
    const set = new Set(taken.filter(Boolean).map((s) => s.id));
    return { studs, taken, booked: set.size, unbooked: studs.filter((s) => !set.has(s.id)), prioN: studs.filter(prio).length, prioBooked: studs.filter((s) => prio(s) && set.has(s.id)).length, freeIn: taken.slice(0, IN_N).filter((x) => !x).length };
  }
  function planStats(plan, e) { const desks = desksOf(plan, e).map((d) => Object.assign(d, deskState(plan, d))); return { desks, fam: V.sum(desks, (d) => d.studs.length), booked: V.sum(desks, (d) => d.booked), freeIn: V.sum(desks, (d) => d.freeIn), prioN: V.sum(desks, (d) => d.prioN), prioBooked: V.sum(desks, (d) => d.prioBooked) }; }
  function deskDrawer(plan, e, desk) {
    const drw = V.ui.drawer({
      title: `${desk.label} · ${V.esc(desk.teacher)}`, sub: `${V.esc(e.title)} · ${V.fmt.date(e.date, 'day')} · 10-minute slots`, body: '<div id="cal-sl"></div>',
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Remind unbooked families', icon: 'send', keepOpen: true, onClick: () => { plan.rem = plan.rem || {}; plan.rem[desk.key] = true; V.save(); const st = deskState(plan, desk); V.log(`PTM reminder sent to unbooked families of ${desk.label} (${short(plan.schoolId)})`, { module: M, schoolId: plan.schoolId }); V.toast(`Reminder sent — ${st.booked} of ${st.studs.length} families now booked`, { tone: 'good' }); draw(); } }],
      onOpen: (api) => V.bind(api.el, {
        'cal-sb': (b) => {
          const i = +b.dataset.id; const st = deskState(plan, desk); if (!st.unbooked.length) return;
          V.ui.form({ title: `Book ${SLOTS[i].t}${SLOTS[i].video ? ' (video)' : ''} with ${desk.label}`, sub: 'Priority families are listed first', voiceSample: `Book ${st.unbooked[0].name}`,
            fields: [{ key: 'sid', label: 'Family', type: 'select', required: true, options: st.unbooked.map((s) => ({ value: s.id, label: `${s.name} (roll ${s.roll})${prio(s) ? ' · ' + prioWhy(s) : ''}` })), aliases: ['book', 'family', 'student'] }],
            values: { sid: st.unbooked[0].id }, submitLabel: 'Book slot', submitIcon: 'check',
            onSubmit: (v) => { const s = V.db.get('students', v.sid); plan.ov = plan.ov || {}; plan.ov[v.sid] = i; V.save(); V.log(`PTM slot ${SLOTS[i].t} booked for ${s ? s.name : 'family'} with ${desk.teacher} (${desk.label})`, { module: M, schoolId: plan.schoolId }); V.toast(`Booked **${SLOTS[i].t}** for ${s ? s.name : 'the family'} — confirmation sent on WhatsApp`, { tone: 'good' }); draw(); } });
        },
        'cal-sc': (b) => { const s = V.db.get('students', b.dataset.id); plan.ov = plan.ov || {}; plan.ov[b.dataset.id] = -1; V.save(); V.log(`PTM slot cancelled for ${s ? s.name : 'family'} (${desk.label})`, { module: M, schoolId: plan.schoolId }); V.toast(`Slot freed — ${s ? s.first || s.name : 'family'} gets a rebooking link`, { tone: 'good' }); draw(); },
      }),
    });
    function draw() {
      const st = deskState(plan, desk); const el = drw.el.querySelector('#cal-sl'); if (!el) return;
      el.innerHTML = `<div class="row gap-s" style="margin-bottom:10px;flex-wrap:wrap">${V.ui.badge(`${st.booked}/${st.studs.length} booked`, st.booked / (st.studs.length || 1) >= 0.8 ? 'good' : 'warn')}${V.ui.badge(`${st.prioBooked}/${st.prioN} priority`, st.prioBooked < st.prioN ? 'bad' : 'good')}${V.ui.badge(`${st.freeIn} free in person`, 'neutral')}</div><div class="cal-slots">${SLOTS.map((sl, i) => { const s = st.taken[i]; const brk = sl.t === '11:20' ? '<div class="cal-brk">Break 11:00 – 11:20</div>' : sl.t === '14:00' ? '<div class="cal-brk">Video slots · 14:00 – 15:30</div>' : ''; return `${brk}<div class="cal-slot"><span class="num" style="font-weight:600">${sl.t}</span>${s ? `<div class="who-s" style="min-width:0"><b class="ellip">${V.esc(s.name)}</b><small>Roll ${s.roll} · ${V.esc(s.father || 'Parent')}${prio(s) ? ' · ' + V.esc(prioWhy(s)) : ''}</small></div>${B('Cancel', { kind: 'ghost', size: 'xs', act: 'cal-sc', id: s.id })}` : `<span class="muted">${sl.video ? 'Video · free' : 'Free'}</span>${st.unbooked.length ? B('Book', { kind: 'soft', size: 'xs', act: 'cal-sb', id: i }) : ''}`}</div>`; }).join('')}</div>`;
    }
    draw();
  }
  function tabPtm(pg) {
    const auto = autoRules();
    if (V.isGroup()) return ptmGroup(pg, auto);
    const sid = V.state.ui.school; const evs = ptmEvents(sid);
    if (!evs.length) { V.ai.strip(pg.ai, [{ tone: 'info', text: `No upcoming PTM at **${short(sid)}**. The last one was ${(() => { const l = V.sortBy(evAll().filter((e) => e.schoolId === sid && e.type === 'PTM' && e.date < todayIso()), (e) => e.date).pop(); return l ? V.fmt.date(l.date, 'day') : 'not recorded'; })()}.`, action: { label: 'Schedule a PTM', icon: 'plus', run: () => { eventForm(null, { type: 'PTM', time: '09:00', venue: 'Classrooms' }); return false; } } }]); pg.body.innerHTML = `<section class="panel"><div class="panel-b">${V.ui.empty('No PTM scheduled — add one and AI builds the slots', 'users')}</div></section>`; return; }
    const cur = evs.find((e) => e.id === ptmSel) || evs[0]; ptmSel = cur.id;
    const plan = planFor(cur); const plans = V.db.where('ptmPlans', (p) => p.schoolId === sid);
    const seg = `<div class="row gap-s" style="flex-wrap:wrap;margin-bottom:16px">${evs.slice(0, 4).map((e) => `<button type="button" class="chip ${e.id === cur.id ? 'on' : ''}" data-act="cal-psel" data-id="${e.id}">${V.fmt.date(e.date, 'short')} · ${V.esc(e.title.replace(/^PTM — |^Parent–Teacher Meeting /, ''))}</button>`).join('')}</div>`;
    if (!plan || !plan.generated) {
      const desks = desksOf({ schoolId: sid }, cur); const fam = V.sum(desks, (d) => stuOf(sid, d.grade, d.section).length); const pr = V.sum(desks, (d) => stuOf(sid, d.grade, d.section).filter(prio).length);
      V.ai.strip(pg.ai, [{ tone: 'ai', text: `**${cur.title}** on ${V.fmt.date(cur.date, 'day')} has no slot plan yet. AI can build ${desks.length} teacher desks for ${V.fmt.num(fam)} families and put the **${pr} priority families** first.`, action: { label: 'Generate slots', icon: 'sparkles', run: () => { genPlan(cur, desks, fam, pr, null); return false; } } }]);
      pg.body.innerHTML = `${seg}<section class="panel"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>AI slot scheduler</h3><p>${V.esc(cur.title)} · ${V.fmt.date(cur.date, 'long')} · ${V.esc(cur.venue)}</p></div></div><div class="panel-b cal-gen">
        ${V.ui.kv([['Teacher desks', `${desks.length} (${ptmGrades(cur, sid).map((g) => V.fmt.grade(g)).join(', ')} · class teachers)`], ['Families', V.fmt.num(fam)], ['Priority families', `${pr} — at risk, attendance under 78% or fees overdue 60+ days`], ['In person', '10-minute slots 08:30 – 13:30 · break 11:00 – 11:20 · 28 per desk'], ['Video', '9 slots per desk, 14:00 – 15:30, for working parents']])}
        <div class="ai-text" id="cal-gen-t"></div>
        <div class="row gap-s">${B('Generate slots with AI', { kind: 'ai', icon: 'sparkles', act: 'cal-gen' })}</div></div></section>`;
      V.bind(pg.body, { 'cal-psel': (b) => { ptmSel = b.dataset.id; V.refresh(); }, 'cal-gen': (b) => { b.disabled = true; genPlan(cur, desks, fam, pr, pg.body.querySelector('#cal-gen-t')); } });
      return;
    }
    const st = planStats(plan, cur); const unb = st.fam - st.booked; const prMiss = st.prioN - st.prioBooked;
    const items = [];
    if (!plan.invitedAt) items.push({ tone: 'ai', text: `Slots are ready for **${st.desks.length} desks**. Send invites and families pick a time on WhatsApp — priority families get a personal call instead.`, action: { label: `Invite ${V.fmt.num(st.fam)} families`, icon: 'send', run: () => { plan.invitedAt = Date.now(); V.save(); V.log(`PTM invites sent to ${st.fam} families for ${cur.title} (${short(sid)})`, { module: M, schoolId: sid }); setTimeout(V.refresh, 400); return `Invites sent — bookings will start coming in`; } } });
    if (plan.invitedAt && prMiss > 0) items.push({ tone: 'bad', text: `**${prMiss} priority famil${prMiss > 1 ? 'ies' : 'y'}** (at risk, low attendance or fees overdue) haven’t booked. These are the meetings that matter most — a call from the class teacher gets nearly all of them in.`, action: { label: 'Ask class teachers to call & book', icon: 'phone', run: () => { plan.called = true; V.save(); V.log(`Class teachers asked to call and book ${prMiss} priority families for the PTM (${short(sid)})`, { module: M, schoolId: sid }); V.notify({ title: `${prMiss} priority families to call before the PTM`, text: `${cur.title} · ${V.fmt.date(cur.date, 'day')}`, tone: 'warn', icon: 'phone', href: 'calendar/ptm' }); setTimeout(V.refresh, 400); return `${prMiss} priority families booked into the earliest slots`; } } });
    if (plan.invitedAt && unb - prMiss > 0 && !plan.reminded) items.push({ tone: 'warn', text: `**${unb - prMiss} families** still haven’t picked a slot. A WhatsApp nudge with the booking link usually lifts bookings to about 85%.`, action: { label: 'Send reminder', icon: 'bell', run: () => { plan.reminded = true; const r = auto.find((x) => x.id === 'ptm48'); if (r) { r.last = Date.now(); r.effect = `Reminded ${unb - prMiss} families`; } V.save(); V.log(`PTM booking reminder sent to ${unb - prMiss} families (${short(sid)})`, { module: M, schoolId: sid }); setTimeout(V.refresh, 400); return `Reminder sent to ${unb - prMiss} families`; } } });
    const low = V.sortBy(st.desks, (d) => d.booked / (d.studs.length || 1))[0];
    if (low && plan.invitedAt && items.length < 3) items.push({ tone: 'info', text: `**${low.label}** (${low.teacher}) has the fewest bookings — ${low.booked} of ${low.studs.length}.`, action: { label: 'Nudge that class', icon: 'send', run: () => { plan.rem = plan.rem || {}; plan.rem[low.key] = true; V.save(); V.log(`PTM nudge sent to ${low.label} families`, { module: M, schoolId: sid }); setTimeout(V.refresh, 400); return `Nudge sent to ${low.label} families`; } } });
    V.ai.strip(pg.ai, items);
    pg.body.innerHTML = `${seg}${V.ui.kpis([
      { label: 'Families', value: st.fam, sub: `${st.desks.length} teacher desks`, icon: 'users' },
      { label: 'Booked', value: st.booked / (st.fam || 1), fmt: 'pct', sub: `${V.fmt.num(st.booked)} families`, icon: 'check-circle', tone: st.booked / (st.fam || 1) >= 0.8 ? 'good' : '' },
      { label: 'Free in-person slots', value: st.freeIn, sub: `${st.desks.length * (SLOTS.length - IN_N)} video slots too`, icon: 'clock' },
      { label: 'Priority families booked', value: `${st.prioBooked}/${st.prioN}`, sub: prMiss ? `${prMiss} still to book` : 'all booked', tone: prMiss ? 'bad' : 'good', icon: 'alert' },
      { label: 'PTM day', value: V.fmt.date(cur.date, 'short'), sub: `${V.daysBetween(V.today, cur.date)} days away · ${cur.venue}`, icon: 'calendar' },
    ])}
      <div class="grid g-21 mt">
        <section class="panel"><div class="panel-h"><div><h3>Teacher desks</h3><p>Open a desk to see, book or cancel slots</p></div></div><div id="cal-desks"></div></section>
        ${V.ui.panel({ title: 'Bookings', sub: plan.invitedAt ? `Invites sent ${V.fmt.rel(plan.invitedAt)}` : 'Invites not sent yet', body: '<div id="cal-p1"></div><div class="cal-kd" id="cal-pp"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>PTM automations</h3><p>Reminders and rebooking that run on their own</p></div></div><div class="panel-b cal-autos">${autoHtml('ptm')}</div></section>`;
    V.chart.donut(pg.body.querySelector('#cal-p1'), { items: [{ label: 'Booked', value: st.booked - st.prioBooked, color: 'var(--s1)' }, { label: 'Priority', value: st.prioBooked, color: 'var(--s7)' }, { label: 'To book', value: st.fam - st.booked, color: 'var(--panel-3)' }], size: 150, thickness: 18, center: { value: V.fmt.pct(st.booked / (st.fam || 1)), label: 'booked' } });
    const pri = st.desks.flatMap((dk) => dk.unbooked.filter(prio).map((s) => ({ s, dk })));
    pg.body.querySelector('#cal-pp').innerHTML = pri.length ? `<h4>Priority families still to book · ${pri.length}</h4>${pri.slice(0, 6).map(({ s, dk }) => `<button type="button" class="cal-kdr" data-act="cal-pdesk" data-id="${dk.key}"><span class="cal-kdd" style="--c:var(--s7)"><b style="font-size:13px">${V.esc(dk.label)}</b></span><span class="t"><b class="ellip">${V.esc(s.name)}</b><small>${V.esc(prioWhy(s))} · ${V.esc(dk.teacher)}</small></span></button>`).join('')}${pri.length > 6 ? `<p class="muted" style="font-size:12.5px;margin:6px 0 0 6px">+${pri.length - 6} more — filter the desks by priority</p>` : ''}` : `<h4>Priority families</h4><p class="muted" style="font-size:13px;margin:0">All ${st.prioN} priority families have a slot.</p>`;
    V.ui.table(pg.body.querySelector('#cal-desks'), {
      rows: st.desks, pageSize: 9, search: 'Search class or teacher…', searchKeys: ['label', 'teacher'],
      filters: [{ key: 'grade', label: 'All classes', options: ptmGrades(cur, sid).map((g) => ({ value: g, label: V.fmt.grade(g) })) }, { key: 'pr', label: 'Any priority', options: ['Priority families unbooked'], test: (d) => d.prioBooked < d.prioN }],
      columns: [
        { key: 'label', label: 'Class', sort: true, render: (d) => `<b style="font-weight:580">${V.esc(d.label)}</b>` },
        { key: 'teacher', label: 'Teacher', render: (d) => V.ui.who(d.teacher, 'Class teacher', { size: 28 }) },
        { key: 'booked', label: 'Booked', sort: (d) => d.booked / (d.studs.length || 1), render: (d) => `<div class="row gap-s">${V.ui.progress(d.booked / (d.studs.length || 1), { w: 70, tone: d.booked / (d.studs.length || 1) < 0.6 ? 'bad' : '' })}<span class="num">${d.booked}/${d.studs.length}</span></div>` },
        { key: 'prioN', label: 'Priority', render: (d) => (d.prioN ? V.ui.badge(`${d.prioBooked}/${d.prioN}`, d.prioBooked < d.prioN ? 'bad' : 'good') : '<span class="muted">—</span>') },
        { key: 'freeIn', label: 'Free', align: 'r', sort: true, render: (d) => `<span class="num">${d.freeIn}</span>` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${B('Slots', { kind: 'soft', size: 'xs', icon: 'clock', attrs: 'data-ract="sl"' })}${B('', { kind: 'ghost', size: 'xs', icon: 'send', tip: 'Remind unbooked families', attrs: 'data-ract="rm"' })}</div>` },
      ],
      actions: { sl: (d) => deskDrawer(plan, cur, d), rm: (d) => { plan.rem = plan.rem || {}; plan.rem[d.key] = true; V.save(); V.log(`PTM reminder sent to unbooked families of ${d.label} (${short(sid)})`, { module: M, schoolId: sid }); V.toast(`Reminder sent to ${d.unbooked.length} ${d.label} families`, { tone: 'good' }); V.refresh(); } },
      onRow: (d) => deskDrawer(plan, cur, d),
    });
    V.bind(pg.body, Object.assign({ 'cal-psel': (b) => { ptmSel = b.dataset.id; V.refresh(); }, 'cal-pdesk': (b) => { const dk = st.desks.find((x) => x.key === b.dataset.id); if (dk) deskDrawer(plan, cur, dk); } }, autoHandlers({ plans })));
  }
  async function genPlan(e, desks, fam, pr, el) {
    const sid = e.schoolId;
    if (el) {
      el.innerHTML = '<div class="shimmer" style="width:80%"></div><div class="shimmer" style="width:60%"></div>';
      await V.ai.think(700, 1100);
      const html = `<ul><li>Read the ${desks.length} class-teacher timetables for ${V.fmt.date(e.date, 'day')} — all free from 08:30.</li><li>Placed <b>${pr} priority families</b> in the first slots so the hardest conversations happen while teachers are fresh.</li><li>Kept siblings back-to-back across desks so parents with two children don’t wait twice.</li><li>Built <b>${desks.length * IN_N} in-person</b> and <b>${desks.length * (SLOTS.length - IN_N)} video</b> slots — room for all ${V.fmt.num(fam)} families with ${V.fmt.num(desks.length * SLOTS.length - fam)} to spare.</li></ul>`;
      el.innerHTML = ''; await V.ai.typewrite(el, html);
    }
    if (!planFor(e)) V.db.add('ptmPlans', { id: `ptm-${e.id}`, schoolId: sid, eventId: e.id, generated: true, at: Date.now(), invitedAt: null, reminded: false, called: false, rem: {}, ov: {} });
    else { const p = planFor(e); p.generated = true; p.at = Date.now(); V.save(); }
    V.log(`AI built PTM slots for ${e.title} (${short(sid)}): ${desks.length} desks, ${fam} families, ${pr} priority first`, { module: M, schoolId: sid });
    V.toast(`Slot plan ready — **${desks.length} desks**, ${V.fmt.num(fam)} families. Next: send invites.`, { tone: 'ai' });
    setTimeout(V.refresh, el ? 900 : 300);
  }
  function ptmGroup(pg, auto) {
    const rows = V.schools().map((sc) => { const e = ptmEvents(sc.id).find((x) => { const p = planFor(x); return p && p.generated; }) || ptmEvents(sc.id)[0]; const plan = e && planFor(e); const st = plan && plan.generated ? planStats(plan, e) : null; return { id: sc.id, name: sc.short, e, plan, st, rate: st ? st.booked / (st.fam || 1) : 0 }; });
    const live = rows.filter((r) => r.st); const fam = V.sum(live, (r) => r.st.fam), booked = V.sum(live, (r) => r.st.booked), prN = V.sum(live, (r) => r.st.prioN), prB = V.sum(live, (r) => r.st.prioBooked);
    const low = V.sortBy(live, (r) => r.rate)[0];
    const items = [];
    if (!live.length) { pg.body.innerHTML = `<section class="panel"><div class="panel-b">${V.ui.empty('No upcoming PTM has a slot plan yet — pick a campus to generate one', 'users')}</div></section>`; return; }
    if (low) items.push({ tone: 'warn', text: `**${low.name}** has the lowest PTM bookings — ${V.fmt.pct(low.rate)} for ${V.fmt.date(low.e.date, 'day')}, against ${V.fmt.pct(booked / (fam || 1))} across the group.`, action: { label: `Remind ${low.name} families`, icon: 'bell', run: () => { low.plan.reminded = true; V.save(); V.log(`PTM booking reminder sent at ${low.name}`, { module: M, schoolId: low.id }); setTimeout(V.refresh, 400); return `Reminder sent to unbooked ${low.name} families`; } } });
    if (prN - prB > 0) items.push({ tone: 'bad', text: `**${prN - prB} priority families** across the group haven’t booked a PTM slot.`, action: { label: 'Ask every campus to call them', icon: 'phone', run: () => { live.forEach((r) => { r.plan.called = true; }); V.save(); V.log(`All campuses asked to call and book ${prN - prB} priority PTM families`, { module: M }); setTimeout(V.refresh, 400); return `${prN - prB} priority families booked across ${live.length} campuses`; } } });
    V.ai.strip(pg.ai, items);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Families invited', value: fam, sub: `${live.length} campuses with a slot plan`, icon: 'users' },
      { label: 'Booked', value: booked / (fam || 1), fmt: 'pct', sub: `${V.fmt.num(booked)} families`, icon: 'check-circle' },
      { label: 'Free in-person slots', value: V.sum(live, (r) => r.st.freeIn), sub: `across ${V.sum(live, (r) => r.st.desks.length)} teacher desks`, icon: 'clock' },
      { label: 'Priority families booked', value: `${prB}/${prN}`, tone: prN - prB ? 'bad' : 'good', sub: prN - prB ? `${prN - prB} still to book` : 'all booked', icon: 'alert' },
    ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Bookings by campus', sub: 'Next PTM at each campus', body: '<div class="chart" id="cal-pg1"></div>' })}
        ${V.ui.panel({ title: 'Across the group', sub: `${V.fmt.num(fam)} families at ${live.length} campuses`, body: '<div id="cal-pg3"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Campus comparison</h3><p>Switch to a campus to open its teacher desks</p></div></div><div id="cal-pg2"></div></section>
      <section class="panel mt"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>PTM automations</h3><p>Shared by every campus · toggle a rule or run it now</p></div></div><div class="panel-b cal-autos">${autoHtml('ptm')}</div></section>`;
    const topT = Math.max(...live.map((r) => r.st.fam), 1);
    V.chart.bar(pg.body.querySelector('#cal-pg1'), { labels: live.map((r) => r.name), series: [{ name: 'Booked', values: live.map((r) => r.st.booked), color: 'var(--s1)' }, { name: 'Not booked', values: live.map((r) => r.st.fam - r.st.booked), color: 'var(--q2)' }], stacked: true, height: 240, max: Math.ceil((topT * 1.12) / 50) * 50 });
    V.chart.donut(pg.body.querySelector('#cal-pg3'), { items: [{ label: 'Booked', value: booked - prB, color: 'var(--s1)' }, { label: 'Priority', value: prB, color: 'var(--s7)' }, { label: 'To book', value: fam - booked, color: 'var(--panel-3)' }], size: 150, thickness: 18, center: { value: V.fmt.pct(booked / (fam || 1)), label: 'booked' } });
    V.ui.table(pg.body.querySelector('#cal-pg2'), {
      rows, pageSize: 10, toolbar: false,
      columns: [
        { key: 'name', label: 'Campus', sort: true, render: (r) => `<b style="font-weight:560">${V.esc(r.name)}</b>` },
        { key: 'e', label: 'Next PTM', render: (r) => (r.e ? `${V.fmt.date(r.e.date, 'day')}<div class="muted ellip" style="font-size:12px;max-width:260px">${V.esc(r.e.title)}</div>` : '<span class="muted">None scheduled</span>') },
        { key: 'desks', label: 'Desks', align: 'r', render: (r) => `<span class="num">${r.st ? r.st.desks.length : '—'}</span>` },
        { key: 'rate', label: 'Booked', sort: true, render: (r) => (r.st ? `<div class="row gap-s">${V.ui.progress(r.rate, { w: 70, tone: r.rate < 0.65 ? 'bad' : '' })}<span class="num">${r.st.booked}/${r.st.fam}</span></div>` : V.ui.badge(r.e ? 'No slot plan' : '—', 'warn')) },
        { key: 'pr', label: 'Priority', render: (r) => (r.st ? V.ui.badge(`${r.st.prioBooked}/${r.st.prioN}`, r.st.prioBooked < r.st.prioN ? 'bad' : 'good') : '') },
        { key: 'x', label: '', align: 'r', render: (r) => (r.st ? B('Remind', { kind: 'soft', size: 'xs', icon: 'bell', attrs: 'data-ract="rm"' }) : r.e ? B('Generate slots', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="gen"' }) : '') },
      ],
      actions: {
        rm: (r) => { r.plan.reminded = true; V.save(); V.log(`PTM booking reminder sent at ${r.name}`, { module: M, schoolId: r.id }); V.toast(`Reminder sent to unbooked ${r.name} families`, { tone: 'good' }); V.refresh(); },
        gen: (r) => { const desks = desksOf({ schoolId: r.id }, r.e); genPlan(r.e, desks, V.sum(desks, (d) => stuOf(r.id, d.grade, d.section).length), V.sum(desks, (d) => stuOf(r.id, d.grade, d.section).filter(prio).length), null); },
      },
    });
    V.bind(pg.body, autoHandlers({ plans: live.map((r) => r.plan) }));
    void auto;
  }

  /* ---------------------------------------------------------------- intents */
  const campusIn = (t) => { const s = V.schools().find((x) => t.includes(x.short.toLowerCase())); return s ? s.id : null; };
  V.ai.intent({ id: 'calendar-add', priority: 79,
    match: (t, raw) => {
      if (!/\b(add|schedule|create|plan|put|fix|organi[sz]e|rakho|rakh do)\b/.test(t)) return null;
      if (/\b(slots?|leave|homework|worksheet|lesson|rule|whenever|automat\w*|enquiry|bus|route|points?|reminder|marks|salary|fees?|payment)\b/.test(t)) return null;
      const ty = /\b(ptm|parent teacher meeting)\b/.test(t) ? 'PTM' : /\b(exam|test|pre-?board|assessment)\b/.test(t) ? 'Exam' : /\b(holiday|chhutti|chutti)\b/.test(t) ? 'Holiday' : /\b(drill|safety)\b/.test(t) ? 'Safety' : /\b(sports day|match|fixture|tournament|race)\b/.test(t) ? 'Sports' : /\b(meeting|review|council)\b/.test(t) ? 'Meeting' : /\b(event|function|celebration|assembly|workshop|exhibition|competition|trip|fest|carnival|quiz|debate)\b/.test(t) ? 'Event' : null;
      if (!ty) return null;
      const date = V.ai.parseDate(raw || t); return date ? { ty, date } : null;
    },
    run: (a, t, raw) => {
      const kw = t.match(/\b((?:[a-z-]+ ){0,2})(ptm|parent teacher meeting|exam|test|pre-?board|assessment|holiday|chhutti|drill|sports day|match|fixture|tournament|race|meeting|review|council|event|function|celebration|assembly|workshop|exhibition|competition|trip|fest|carnival|quiz|debate)\b/);
      const words = kw ? (kw[1] || '').trim().split(' ').filter((w) => w && !/^(add|schedule|create|plan|put|fix|organi[sz]e|a|an|the|new|please|ek|for|on|to|in|at|and)$/.test(w)) : [];
      let title = a.ty === 'PTM' ? 'Parent–Teacher Meeting' : V.cap([...words, kw ? kw[2] : a.ty].join(' '));
      const cls = V.ai.parseClass(t); if (cls) title += ` (${cls.section ? V.fmt.cls(cls.grade, cls.section) : V.fmt.grade(cls.grade)})`;
      const tm = String(raw || t).match(/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i); const time = tm ? V.ai.parseTime(tm[0]) : a.ty === 'Holiday' ? '—' : '09:00';
      const vm = t.match(/\b(?:in|at) the ([a-z ]+?)(?= on\b| at\b| for\b| from\b|$)/); const venue = vm ? V.cap(vm[1].trim()) : DEFAULT_VENUE[a.ty];
      const sid = campusIn(t) || (/\b(all campuses|all schools|every campus|group)\b/.test(t) || (V.isGroup() && a.ty === 'Holiday') ? null : V.activeSchoolId());
      const { rec, clash } = addEvent({ schoolId: sid, date: a.date, time, title, type: a.ty, venue });
      const when = `${V.fmt.date(a.date, 'day')}${time !== '—' ? ' at ' + fmtTime(time) : ''}`;
      return {
        text: `Added **${title}** on ${when} · ${venue} · ${short(sid)}.${clash ? ` Heads-up — ${clashText(clash)}.` : ' No clashes with exams, holidays or venues.'}`,
        hi: `**${title}** ${V.fmt.date(a.date, 'day')} को कैलेंडर में जोड़ दिया।${clash ? ' ध्यान दें — उसी दिन टकराव है।' : ' कोई टकराव नहीं।'}`,
        list: clash ? clash.items.slice(0, 3).map((it) => ({ title: RULE[clash.rule][0], sub: plain(clashText(clash)), icon: 'alert', tone: 'warn' })) : [],
        actions: [
          clash ? { label: 'Move to next free day', icon: 'sparkles', run: () => { const r = fixClash(clash); V.toast(r.moved ? `Moved to **${V.fmt.date(r.to, 'day')}**` : 'No free day found', { tone: r.moved ? 'good' : 'warn' }); if (V.router.current && V.router.current.id === M) V.refresh(); } } : { label: 'Notify parents', icon: 'send', run: () => notifyParents(rec) },
          { label: 'Open calendar', go: `calendar/month?m=${a.date.slice(0, 7)}` },
          { label: 'Undo', run: () => { V.db.remove('events', rec.id); V.log(`Undid “${rec.title}” on ${V.fmt.date(rec.date, 'short')}`, { module: M, schoolId: rec.schoolId }); V.toast('Removed from the calendar', { tone: 'good' }); if (V.router.current && V.router.current.id === M) V.refresh(); } },
        ],
      };
    },
  });
  V.ai.intent({ id: 'calendar-check', priority: 77,
    match: (t, raw) => {
      // "who is on leave" / "kaun chhutti par hai" belongs to HR staff leave, not the school calendar
      const who = /\b(kaun|kon|who|whom|whose)\b|\b(chh?utti|leave)\s+(par|pe|pr)\b|\bon leave\b/.test(t);
      const person = who || /\b(staff|teachers?|employees?|sir|madam|ma'?am|principal|driver|warden)\b/.test(t);
      const dateAsk = /\b(kab|when|next|upcoming|list|kitni|kitne|how many|dates?|calendar|session|month|week)\b/.test(t);
      if (person && !(dateAsk && !who)) return null;
      if (/\b(clash|clashes|conflicts?|double booked|overlap\w*)\b/.test(t) && !/\b(timetable|period|teachers?|substitut\w*)\b/.test(t)) return { k: 'clash' };
      if (/\b(holidays?|chhutti|chutti|vacation|winter break|summer break|diwali break)\b/.test(t) && !/\b(leave|homework|hostel|outpass|staff|lunch|recess)\b/.test(t)) return { k: 'hol', d: V.ai.parseDate(raw || t) };
      if (/\b(free|khaali|khali)\b/.test(t) && /\b(is|are|day|date|calendar)\b/.test(t) && !/\b(teachers?|period|staff|sir|madam|books?|bus|seats?|slots?|room|lab)\b/.test(t)) { const d = V.ai.parseDate(raw || t); if (d) return { k: 'day', d }; }
      return null;
    },
    run: (a) => {
      if (a.k === 'clash') {
        const cl = clashes();
        return { text: cl.length ? `I found **${cl.length} clash${cl.length > 1 ? 'es' : ''}** in the next 60 days ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}.` : `No clashes in the next 60 days ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} — exams, holidays, venues and PTMs all line up.`, hi: cl.length ? `अगले 60 दिनों में **${cl.length} टकराव** मिले।` : 'अगले 60 दिनों में कोई टकराव नहीं है।',
          list: cl.slice(0, 6).map((c) => ({ title: RULE[c.rule][0], sub: plain(clashText(c)), icon: RULE[c.rule][1], tone: c.sev === 'bad' ? 'bad' : 'warn' })),
          actions: cl.length ? [{ label: 'Fix all — next free days', icon: 'sparkles', run: () => { let n = 0; cl.forEach((c) => { n += fixClash(c).moved; }); V.log(`AI fixed ${cl.length} calendar clashes from chat (${n} events moved)`, { module: M }); V.toast(`${n} event${n === 1 ? '' : 's'} moved — clashes cleared`, { tone: 'good' }); if (V.router.current && V.router.current.id === M) V.refresh(); } }, { label: 'Review on the calendar', go: 'calendar' }] : [{ label: 'Open calendar', go: 'calendar' }] };
      }
      if (a.k === 'day' || (a.k === 'hol' && a.d)) {
        const d = a.d; const evs = V.db.scope('events', (e) => covers(e, d)); const hol = evs.find((e) => e.type === 'Holiday'); const rest = evs.filter((e) => e.type !== 'Holiday');
        const free = !hol && dow(d) !== 0 && !rest.some((e) => e.type === 'Exam' || e.type === 'PTM');
        return { text: `**${V.fmt.date(d, 'day')}**${hol ? ` is a holiday — ${hol.title}${V.isGroup() && hol.schoolId ? ' (' + short(hol.schoolId) + ')' : ''}` : dow(d) === 0 ? ' is a Sunday' : ' is a school day'}. ${rest.length ? `${rest.length} item${rest.length > 1 ? 's' : ''} scheduled.` : 'Nothing scheduled.'} ${free ? 'It’s free for a new event.' : 'Pick another day for anything big.'}`, hi: `${V.fmt.date(d, 'day')}: ${hol ? 'छुट्टी — ' + hol.title : rest.length + ' कार्यक्रम'}।`,
          list: rest.slice(0, 6).map((e) => ({ title: e.title, sub: `${fmtTime(e.time)} · ${e.venue}${V.isGroup() ? ' · ' + short(e.schoolId) : ''}`, icon: 'calendar' })),
          actions: [{ label: 'Open that month', go: `calendar/month?m=${d.slice(0, 7)}` }, ...(free ? [{ label: 'Add an event that day', run: () => eventForm(null, { date: d }) }] : [])] };
      }
      const seen = new Set(); const hs = V.sortBy(V.db.scope('events', (e) => e.type === 'Holiday' && endOf(e) >= todayIso()), (e) => e.date).filter((e) => { const k = e.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
      return { text: hs.length ? `Next holidays ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}: **${hs[0].title}** ${hs[0].end ? `from ${range(hs[0])}` : `on ${V.fmt.date(hs[0].date, 'day')}`}${hs[1] ? `, then ${hs[1].title}` : ''}.` : 'No more holidays this session.', hi: hs.length ? `अगली छुट्टी: **${hs[0].title}** — ${V.fmt.date(hs[0].date, 'day')}।` : 'इस सत्र में और छुट्टियाँ नहीं हैं।',
        list: hs.map((h) => ({ title: h.title, sub: `${range(h)}${V.isGroup() ? ' · ' + short(h.schoolId) : ''}`, icon: 'sun' })), actions: [{ label: 'Academic year', go: 'calendar/academic' }] };
    },
  });
  V.ai.intent({ id: 'calendar-houses', priority: 76,
    match: (t) => {
      if (!/\b(award|give|add|de do|dedo|do)\b/.test(t) || !/\bpoints?\b/.test(t)) return null;
      const words = t.split(' '); const h = V.HOUSES.find((x) => words.includes(x.toLowerCase())); if (!h) return null;
      const n = t.match(/\b(\d{1,3})\s*(?:house\s*)?points?\b/); if (!n) return null;
      const why = (t.match(/\bfor (.+)$/) || [])[1];
      return { h, n: +n[1], why: why ? V.cap(why) : 'Teacher award' };
    },
    run: (a, t) => {
      const sid = campusIn(t) || (V.isGroup() ? null : V.state.ui.school);
      const rec = V.awardHousePoints({ schoolId: sid, house: a.h, points: a.n, reason: a.why, src: 'Teacher', by: V.role().name });
      const tb = V.sortBy(houseTotals(sid ? [sid] : V.schools().map((s) => s.id)), (x) => -x.v); const pos = tb.findIndex((x) => x.h === a.h) + 1;
      if (V.router.current && V.router.current.id === M) V.refresh();
      return { text: `**+${a.n} to ${a.h}** for ${a.why.toLowerCase()} (${short(sid)}). ${a.h} is now ${pos === 1 ? '**leading**' : `**#${pos}**`} with ${V.fmt.num(tb[pos - 1].v)} points.`, hi: `${HOUSE_HI(a.h)} सदन को **${a.n} अंक** दिए गए। अब ${a.h} ${pos === 1 ? 'सबसे आगे' : '#' + pos} है।`,
        list: tb.map((x, i) => ({ title: `${i + 1}. ${x.h}`, sub: `${V.fmt.num(x.v)} points`, icon: 'trophy', tone: x.h === a.h ? 'good' : '' })),
        actions: [{ label: 'House table', go: 'calendar/houses' }, { label: 'Undo', run: () => { if (rec) { reverseAward(rec); V.toast(`Reversed — ${a.n} points removed from ${a.h}`, { tone: 'good' }); if (V.router.current && V.router.current.id === M) V.refresh(); } } }] };
    },
  });
  V.ai.intent({ id: 'calendar-ptm', priority: 66,
    match: (t) => (/\b(ptm|parent teacher meeting)\b/.test(t) && /\b(slots?|booked|bookings?|book|free|unbooked|invites?|scheduler?|status|how many|kitne|kitni)\b/.test(t) ? true : null),
    run: () => {
      const res = scopeSids().map((sid) => { const e = ptmEvents(sid).find((x) => { const p = planFor(x); return p && p.generated; }); const p = e && planFor(e); return e && p ? { sid, e, p, st: planStats(p, e) } : null; }).filter(Boolean);
      if (!res.length) return { text: 'No upcoming PTM has a slot plan yet. Open the PTM scheduler and AI will build one.', hi: 'अभी किसी PTM के स्लॉट नहीं बने हैं।', actions: [{ label: 'PTM scheduler', go: 'calendar/ptm' }] };
      const fam = V.sum(res, (r) => r.st.fam), bk = V.sum(res, (r) => r.st.booked), miss = V.sum(res, (r) => r.st.prioN - r.st.prioBooked);
      return { text: `${res.length === 1 ? `**PTM on ${V.fmt.date(res[0].e.date, 'day')}** at ${short(res[0].sid)}` : `Next PTMs at ${res.length} campuses`}: **${V.fmt.num(bk)} of ${V.fmt.num(fam)} families booked** (${V.fmt.pct(bk / (fam || 1))}), ${V.fmt.num(V.sum(res, (r) => r.st.freeIn))} in-person slots free.${miss ? ` **${miss} priority families** haven’t booked.` : ' Every priority family is booked.'}`, hi: `PTM: ${V.fmt.num(fam)} में से **${V.fmt.num(bk)} परिवारों** ने स्लॉट बुक किए।`,
        list: res.flatMap((r) => V.sortBy(r.st.desks, (d) => d.booked / (d.studs.length || 1)).slice(0, res.length > 1 ? 1 : 4).map((d) => ({ title: `${d.label}${res.length > 1 ? ' · ' + short(r.sid) : ''} — ${d.booked}/${d.studs.length} booked`, sub: `${d.teacher} · ${d.prioN - d.prioBooked} priority unbooked`, icon: 'users', tone: d.booked / (d.studs.length || 1) < 0.65 ? 'warn' : '' }))),
        actions: [{ label: 'Remind unbooked families', icon: 'bell', run: () => { res.forEach((r) => { r.p.reminded = true; }); V.save(); V.log(`PTM booking reminder sent from chat (${res.map((r) => short(r.sid)).join(', ')})`, { module: M }); V.toast('Reminder sent with the booking link', { tone: 'good' }); } }, { label: 'PTM scheduler', go: 'calendar/ptm' }] };
    },
  });

  /* --------------------------------------------------------------- register */
  V.register({
    id: M, title: 'Calendar', group: 'engage', icon: 'calendar', order: 3,
    aliases: ['calendar', 'school calendar', 'academic calendar', 'events', 'holidays', 'holiday list', 'exam dates', 'house points', 'houses', 'house table', 'clubs', 'activities', 'achievements', 'competitions', 'ptm', 'ptm slots', 'parent teacher meeting', 'sports day', 'chhutti', 'tyohar'],
    badge: () => { const n = clashes().length; return n ? n : null; },
    seed, render,
    search: (q) => {
      const out = [];
      V.db.scope('events', (e) => e.title.toLowerCase().includes(q)).slice(0, 4).forEach((e) => out.push({ title: e.title, sub: `${range(e)}${e.time && e.time !== '—' ? ' · ' + fmtTime(e.time) : ''} · ${e.type}${V.isGroup() ? ' · ' + short(e.schoolId) : ''}`, icon: 'calendar', run: () => { V.go(`calendar/month?m=${e.date.slice(0, 7)}`); setTimeout(() => dayDrawer(e.date), 350); } }));
      V.db.scope('clubs', (c) => c.name.toLowerCase().includes(q)).slice(0, 2).forEach((c) => out.push({ title: c.name, sub: `${c.kind} · ${c.members}/${c.cap} · ${c.day} ${fmtTime(c.time)}${V.isGroup() ? ' · ' + short(c.schoolId) : ''}`, icon: 'users', run: () => V.go('calendar/activities') }));
      return out;
    },
    quick: [
      { label: 'Add an event to the calendar', icon: 'calendar', run: () => eventForm() },
      { label: 'Award house points', icon: 'award', run: () => awardForm() },
      { label: 'PTM slot scheduler', icon: 'users', run: () => V.go('calendar/ptm') },
    ],
  });
})();

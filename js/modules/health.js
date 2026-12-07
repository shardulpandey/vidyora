/* Health & infirmary — today's infirmary visits with vitals and outcomes, student health records
   (growth, screening, immunisation, allergies, care plans), the annual check-up campaign, medicine stock,
   and AI alerts (outbreak clusters by class / bus / hostel house, air-quality & heat advisories,
   anaphylaxis list for the canteen).
   Per-student records are derived deterministically (V.seeded(V.hash(id))); only edits and visits persist.
   Exposes V.healthOf(s), V.openHealthRecord(id), V.logInfirmaryVisit(prefill), V.health. */
(function () {
  'use strict';
  const V = window.V;
  const care = V.care;

  /* ================================================================== constants */
  const SYN = { fever: 'fever', gi: 'stomach upset', eye: 'red, watery eyes', resp: 'cough and cold' };
  // [complaint, syndrome, weight, treatments]
  const COMPLAINTS = [
    ['Headache', 'head', 20, ['Rest 20 min, water and a light snack', 'Paracetamol 500 mg (consent on file), rest 30 min']],
    ['Fever', 'fever', 15, ['Paracetamol (weight-based dose), tepid sponging', 'Paracetamol syrup, fluids, observation']],
    ['Stomach ache', 'gi', 12, ['ORS, rest 30 min', 'Antacid syrup 10 ml, rest']],
    ['Nausea / vomiting', 'gi', 6, ['ORS in small sips, observation', 'Ondansetron 4 mg as per protocol, ORS']],
    ['Minor injury', 'injury', 14, ['Wound cleaned, antiseptic, adhesive dressing', 'Cold compress, antiseptic cream']],
    ['Sprain', 'injury', 5, ['Ice pack 15 min, crepe bandage', 'Rest, ice, crepe bandage · excused from PE']],
    ['Cold & cough', 'resp', 9, ['Steam inhalation, warm water', 'Cetirizine 10 mg (consent on file), warm fluids']],
    ['Dizziness', 'other', 5, ['Glucose water, lying down 20 min', 'ORS, BP check, rest']],
    ['Eye irritation', 'eye', 3, ['Saline eye wash, kept apart from class', 'Lubricating eye drops, parent advised']],
    ['Menstrual cramps', 'other', 4, ['Hot water bag, rest 30 min', 'Mefenamic acid as per parent consent, rest']],
    ['Nosebleed', 'other', 3, ['Pinched nose, leaned forward 10 min', 'Cold compress, observation']],
    ['Toothache', 'other', 2, ['Clove oil, parent advised to see a dentist', 'Warm saline rinse']],
    ['Allergic rash', 'other', 2, ['Calamine lotion, cetirizine 10 mg (consent on file)', 'Cold compress, antihistamine']],
    ['Breathlessness / wheeze', 'resp', 0, ['Salbutamol inhaler, 2 puffs via spacer · observed 30 min']],
  ];
  const OUTCOMES = ['Back to class', 'Rest (sick bay)', 'Sent home', 'Hospital'];
  const OUT_TONE = { 'Back to class': 'good', 'Rest (sick bay)': 'info', 'Sent home': 'warn', Hospital: 'bad' };
  const OUT_COL = { 'Back to class': 'var(--s3)', 'Rest (sick bay)': 'var(--s1)', 'Sent home': 'var(--s4)', Hospital: 'var(--s8)' };
  const HOSPITAL = { dwk: 'Arogyam Hospital, Sector 10 Dwarka', ggn: 'Sanjeevani Multispeciality, Sector 44', nda: 'Shushrut Children’s Hospital, Sector 61', ddn: 'Doon Valley Care Hospital, Rajpur Road', lko: 'Gomti Care Hospital, Gomti Nagar' };
  const ALLERGENS = [['Peanuts', /\b(peanuts?|groundnuts?|nuts?|moongphali|mungfali)\b/], ['Dust', /\bdust\b/], ['Lactose', /\b(lactose|milk|dairy)\b/], ['Penicillin', /\bpenicillin\b/], ['Asthma', /\basthma\w*\b/]];
  const MEDS = [
    // name, form, schedule, unit, unit cost ₹, reorder level, monthly use per 1,000 students
    ['Paracetamol 500 mg', 'Tablet', 'OTC', 'tablets', 1.2, 200, 150], ['Paracetamol 250 mg/5 ml', 'Syrup', 'OTC', 'bottles', 38, 10, 8],
    ['Ibuprofen 400 mg', 'Tablet', 'OTC', 'tablets', 2.1, 60, 30], ['Cetirizine 10 mg', 'Tablet', 'OTC', 'tablets', 1.6, 60, 34],
    ['Oral rehydration salts', 'Sachet', 'OTC', 'sachets', 21, 60, 66], ['Magaldrate + simethicone', 'Syrup', 'OTC', 'bottles', 96, 6, 5],
    ['Ondansetron 4 mg', 'Tablet', 'Rx', 'tablets', 4.5, 30, 12], ['Dicyclomine 10 mg', 'Tablet', 'Rx', 'tablets', 3.2, 30, 10],
    ['Mefenamic acid 250 mg', 'Tablet', 'Rx', 'tablets', 2.8, 40, 18], ['Salbutamol 100 mcg inhaler', 'Inhaler', 'Emergency', 'inhalers', 145, 4, 1],
    ['Adrenaline auto-injector 0.3 mg', 'Injection', 'Emergency', 'pens', 3200, 2, 0], ['Glucose powder', 'Powder', 'OTC', 'packs', 55, 8, 6],
    ['Povidone-iodine 5% solution', 'Solution', 'OTC', 'bottles', 82, 6, 4], ['Silver sulfadiazine 1% cream', 'Cream', 'Rx', 'tubes', 64, 5, 2],
    ['Diclofenac 1% gel', 'Gel', 'OTC', 'tubes', 78, 6, 5], ['Calamine lotion', 'Lotion', 'OTC', 'bottles', 68, 5, 3],
    ['Lubricating eye drops', 'Drops', 'OTC', 'vials', 112, 6, 3], ['Saline nasal drops', 'Drops', 'OTC', 'vials', 45, 6, 3],
    ['Crepe bandage 10 cm', 'Dressing', 'Consumable', 'rolls', 48, 20, 14], ['Sterile gauze swabs', 'Dressing', 'Consumable', 'packs', 30, 30, 24],
    ['Adhesive bandages', 'Dressing', 'Consumable', 'strips', 1.5, 300, 250], ['Instant cold packs', 'Dressing', 'Consumable', 'packs', 42, 20, 15],
  ];
  const FORMS = ['Tablet', 'Syrup', 'Sachet', 'Inhaler', 'Injection', 'Cream', 'Gel', 'Lotion', 'Drops', 'Solution', 'Powder', 'Dressing'];
  const VISION = ['6/6 both eyes', '6/9 — mild', '6/12 — refer', '6/18 or worse — refer', 'Spectacles, corrected 6/6'];
  const DENTAL = ['Healthy', 'Caries (1–2 teeth)', 'Needs scaling', 'Orthodontic care'];
  const HEARING = ['Normal', 'Mild loss — refer', 'Uses hearing aid'];
  const AQI_BAND = (a) => (a > 400 ? ['Severe', 'bad'] : a > 300 ? ['Very poor', 'bad'] : a > 200 ? ['Poor', 'warn'] : a > 100 ? ['Moderate', 'warn'] : ['Satisfactory', 'good']);
  const CANTEEN_NUT = ['Dosa with groundnut chutney', 'Poha with roasted peanuts', 'Peanut chikki (snack counter)', 'Sabudana khichdi with peanuts', 'Kadhi-chawal', 'Veg pulao', 'Rajma-chawal'];

  /* ================================================================== helpers */
  const days14 = (() => { const out = []; for (let d = 0; out.length < 14 && d < 20; d++) { const x = V.addDays(V.today, -d); if (x.getDay() !== 0) out.push(-d); } return out; })();
  const dayIso = (ts) => V.iso(new Date(ts));
  const isToday = (v) => dayIso(v.at) === V.iso(V.today);
  const ageOf = (s) => { const d = V.parseISO(s.dob); let a = V.today.getFullYear() - d.getFullYear(); if (V.today < new Date(V.today.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
  const stu = (id) => V.db.get('students', id);
  const nurseName = (id) => (V.db.get('staff', id) || {}).name || 'School nurse';
  const canSee = () => care.can('health');
  /** Hostel house for a Dehradun boarder (same mapping hostel.js uses). */
  care.hostelHouse = care.hostelHouse || ((s) => { if (!s || !s.boarder) return null; const gi = +s.grade; const b = gi <= 7 ? 0 : gi <= 10 ? 1 : 2; return (s.gender === 'F' ? ['Gangotri', 'Yamuna', 'Alaknanda'] : ['Kedar', 'Nanda', 'Trishul'])[b]; });
  const houseOf = (s) => (V.hostel && V.hostel.houseOf ? V.hostel.houseOf(s) : care.hostelHouse(s));
  const fmtT = (t) => (t == null || t === '' ? '—' : `${(+t).toFixed(1)}°F`);
  const sentLike = (o) => o === 'Sent home' || o === 'Hospital';

  /* ================================================================== seed */
  function pickComplaint(r, s) {
    const fem = s.gender === 'F' && V.gradeIndex(s.grade) >= 8;
    return r.weighted(COMPLAINTS.map((c) => [c, c[0] === 'Menstrual cramps' ? (fem ? 7 : 0) : c[0].startsWith('Breath') ? (s.allergies === 'Asthma' ? 30 : 0) : c[2]]));
  }
  function mkVisit(r, s, dOff, nurses, f = {}) {
    const c = f.c ? COMPLAINTS.find((x) => x[0] === f.c) : pickComplaint(r, s);
    const sym = c[1];
    const temp = f.temp || (sym === 'fever' ? +r.float(99.9, 102.2).toFixed(1) : +r.float(97.6, 98.9).toFixed(1));
    const pulse = Math.round((sym === 'fever' ? 102 : 84) + r.gauss(0, 7) - Math.max(0, V.gradeIndex(s.grade) - 8) * 1.3);
    const spo2 = c[0].startsWith('Breath') ? r.int(93, 95) : r.int(97, 99);
    let outcome = f.outcome;
    if (!outcome) {
      if (sym === 'fever') outcome = s.boarder ? 'Rest (sick bay)' : r.weighted([['Sent home', 64], ['Rest (sick bay)', 36]]);
      else outcome = r.weighted([['Back to class', 70], ['Rest (sick bay)', 20], ['Sent home', 8], ['Hospital', sym === 'injury' ? 6 : 0.4]]);
      if (outcome === 'Sent home' && s.boarder) outcome = 'Rest (sick bay)';
    }
    const late = s.boarder && r.chance(0.3);
    const at = f.at || V.at(late ? r.int(16, 20) : r.int(8, 14), r.int(0, 59), dOff);
    const v = { schoolId: s.schoolId, studentId: s.id, at, complaint: c[0], sym, temp, pulse, spo2, treatment: r.pick(c[3]) + (outcome === 'Hospital' ? ' · referred for X-ray' : ''), outcome, parent: outcome !== 'Back to class' ? r.chance(dOff === 0 ? 0.7 : 0.96) : r.chance(0.2), nurseId: nurses.length ? r.pick(nurses).id : null };
    if (outcome === 'Rest (sick bay)') v.outAt = f.stay || (dOff === 0 && r.chance(0.45)) ? null : at + r.int(30, s.boarder ? 900 : 200) * 60e3;
    return v;
  }
  function seedVisits() {
    const r = V.seeded(41201); const out = [];
    const push = (v) => { v.id = `iv-${out.length + 1}`; out.push(v); };
    const nursesOf = (sid) => V.db.where('staff', (x) => x.schoolId === sid && x.role === 'Nurse');
    V.schools().forEach((sc) => {
      const st = V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active');
      const risky = st.filter((x) => x.risk >= 55); const nurses = nursesOf(sc.id);
      const per = Math.max(3, Math.round(st.length / 170)) + (sc.boarding ? 2 : 0);
      days14.forEach((dOff) => {
        const sat = V.addDays(V.today, dOff).getDay() === 6;
        const n = Math.max(2, r.int(per - 2, per + 2) - (sat ? 2 : 0));
        for (let i = 0; i < n; i++) push(mkVisit(r, risky.length && r.chance(0.25) ? r.pick(risky) : r.pick(st), dOff, nurses));
      });
    });
    // planted, realistic clusters the alerts tab should pick up
    const pick = (sid, fn, n) => r.sample(V.db.where('students', (x) => x.schoolId === sid && x.status === 'Active' && fn(x)), n);
    pick('nda', (x) => x.grade === '3' && x.section === 'B', 4).forEach((s, i) => push(mkVisit(r, s, days14[[0, 1, 1, 2][i]], nursesOf('nda'), { c: 'Fever', temp: +r.float(100.6, 101.8).toFixed(1), outcome: 'Sent home', at: V.at(9 + i, 10 + i * 7, days14[[0, 1, 1, 2][i]]) })));
    const routes = V.db.where('routes', (x) => x.schoolId === 'ggn');
    const rt = routes.find((x) => new Set(V.db.where('students', (s) => s.route === x.id).map((s) => s.grade)).size >= 4) || routes[0];
    if (rt) { const used = new Set(); V.db.where('students', (s) => s.route === rt.id && s.status === 'Active').filter((s) => !used.has(s.grade) && used.add(s.grade)).slice(0, 3).forEach((s, i) => push(mkVisit(r, s, days14[i], nursesOf('ggn'), { c: 'Eye irritation', outcome: 'Sent home', at: V.at(8, 40 + i * 6, days14[i]) }))); }
    pick('ddn', (x) => x.boarder && x.gender === 'F' && +x.grade <= 7, 3).forEach((s, i) => push(mkVisit(r, s, days14[[0, 1, 1][i]], nursesOf('ddn'), { c: i === 1 ? 'Stomach ache' : 'Nausea / vomiting', outcome: 'Rest (sick bay)', stay: i === 0, at: V.at(i ? 21 : 6, 30 + i * 9, days14[[0, 1, 1][i]]) })));
    pick('ddn', (x) => x.boarder && !(x.gender === 'F' && +x.grade <= 7), 2).forEach((s, i) => push(mkVisit(r, s, 0, nursesOf('ddn'), { c: 'Fever', temp: +r.float(100.4, 101.2).toFixed(1), outcome: 'Rest (sick bay)', stay: true, at: V.at(7 + i * 3, 15, 0) })));
    out.sort((a, b) => b.at - a.at);
    V.db.set('infirmaryVisits', out);
  }
  function seedMeds() {
    const r = V.seeded(41202); const out = [];
    V.schools().forEach((sc) => {
      const n = V.db.where('students', (x) => x.schoolId === sc.id).length; const k = Math.max(0.45, n / 1000);
      const idx = r.sample(MEDS.map((_, i) => i).filter((i) => i !== 10), 6);
      MEDS.forEach((m, i) => {
        const [name, form, sched, unit, cost, reorder, use] = m;
        const ro = Math.max(2, Math.round(reorder * (sched === 'Emergency' ? 1 : k)));
        let stock = Math.round(ro * r.float(1.4, 3.4));
        let exp = r.int(120, 720);
        if (i === idx[0] || i === idx[1] || i === idx[2]) stock = Math.max(0, Math.round(ro * r.float(0.25, 0.85)));
        if (i === idx[3] || i === idx[4]) exp = r.int(9, 27);
        if (i === idx[5]) exp = -r.int(3, 14);
        if (i === 10) stock = sc.id === 'lko' ? 2 : 3 + (sc.boarding ? 2 : 0);
        const ab = name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
        out.push({ id: `md-${sc.id}-${i + 1}`, schoolId: sc.id, name, form, sched, unit, cost, reorder: ro, stock, used30: Math.round(use * k * r.float(0.8, 1.2)) + (sched === 'Emergency' ? 0 : 1), batch: `${ab}${r.int(24, 26)}${String(r.int(1, 12)).padStart(2, '0')}${r.digits(3)}`, expiry: V.iso(V.addDays(V.today, exp)) });
      });
    });
    V.db.set('medicines', out);
  }
  function seed() {
    if (!V.db.has('infirmaryVisits')) seedVisits();
    if (!V.db.has('medicines')) seedMeds();
  }

  /* ================================================================== per-student health record (derived) */
  const memo = new Map();
  V.healthOf = (s) => {
    if (typeof s === 'string') s = stu(s);
    if (!s) return null;
    const ed = (V.state.kv.healthEdits || {})[s.id] || {};
    const sig = `${s.allergies}|${ed.at || 0}`;
    const hit = memo.get(s.id); if (hit && hit.sig === sig) return hit;
    const r = V.seeded(V.hash(s.id + '|health'));
    const age = ageOf(s); const male = s.gender === 'M';
    const hMed = age < 12 ? 76 + 6.2 * age : male ? Math.min(176, 150 + (age - 12) * 5.6) : Math.min(160, 151 + (age - 12) * 2.2);
    const height = ed.height || Math.round(hMed + r.gauss(0, hMed * 0.035));
    const bmiSeed = 15.2 + Math.max(0, age - 7) * 0.46 + r.gauss(0, 1.7) + (r.chance(0.1) ? r.float(3, 6) : 0);
    const weight = ed.weight || +(bmiSeed * (height / 100) ** 2).toFixed(1);
    const bmi = +(weight / (height / 100) ** 2).toFixed(1);
    const lo = 13.6 + Math.max(0, age - 7) * 0.33, hi = 18.2 + Math.max(0, age - 7) * 0.62, ob = 21 + Math.max(0, age - 7) * 0.75;
    const bmiCat = bmi < lo ? 'Thinness' : bmi > ob ? 'Obesity' : bmi > hi ? 'Overweight' : 'Healthy';
    const myopia = age >= 10 ? 0.2 : 0.09;
    const vision = ed.vision || (r.chance(myopia) ? r.weighted([[VISION[1], 45], [VISION[2], 25], [VISION[3], 8], [VISION[4], 22]]) : VISION[0]);
    const dental = ed.dental || r.weighted([[DENTAL[0], 62], [DENTAL[1], age < 10 ? 30 : 20], [DENTAL[2], age >= 12 ? 10 : 3], [DENTAL[3], age >= 11 ? 7 : 1]]);
    const hearing = ed.hearing || r.weighted([[HEARING[0], 98], [HEARING[1], 1.6], [HEARING[2], 0.4]]);
    const imm = [['BCG', 'birth'], ['Hepatitis B (3 doses)', '0–6 months'], ['OPV / IPV', '6 wk–5 yrs'], ['DTP + boosters', '6 wk–5 yrs'], ['MMR (2 doses)', '9–15 months'], ['Typhoid conjugate', '9 months+'], ['Chickenpox (2 doses)', '15 months+']].map(([n, w]) => ({ n, w, st: 'Done' }));
    if (age >= 10) imm.push({ n: 'Td booster', w: '10 years', st: age <= 11 && r.chance(0.32) ? 'Due' : 'Done' });
    if (age >= 16) imm.push({ n: 'Td booster', w: '16 years', st: r.chance(0.4) ? 'Due' : 'Done' });
    if (!male && age >= 9 && age <= 14) imm.push({ n: 'HPV (optional)', w: '9–14 years', st: r.chance(0.45) ? 'Done' : 'Offered' });
    if (r.chance(0.03)) imm[4].st = 'Record missing';
    const immDue = imm.filter((x) => x.st === 'Due' || x.st === 'Record missing');
    const conds = [];
    const allergy = ed.allergies != null ? ed.allergies : s.allergies;
    if (allergy === 'Asthma') conds.push({ n: 'Asthma', plan: 'Reliever inhaler (salbutamol) in the bag and a spare in the infirmary. Warm up before PE; stay indoors on high-AQI days. If wheezy: 2–4 puffs via spacer, sit upright, call the nurse; if no relief in 10 minutes, call the parent and an ambulance.', tone: 'warn', reviewed: r.chance(0.7) });
    if (allergy === 'Peanuts') conds.push({ n: 'Peanut allergy — anaphylaxis risk', plan: 'No peanuts or groundnut oil. Canteen and mess are informed; adrenaline auto-injector (0.3 mg) kept in the infirmary and with the class teacher on trips. If lips or face swell, breathing is noisy or the child feels faint: give adrenaline in the outer thigh, call an ambulance, then the parent.', tone: 'bad', reviewed: r.chance(0.8) });
    if (r.chance(0.003)) conds.push({ n: 'Type 1 diabetes', plan: 'Insulin pump; CGM alerts on the parent phone. Snacks allowed in class. If low (<70 mg/dL): 15 g glucose, recheck in 15 minutes.', tone: 'warn', reviewed: true });
    if (r.chance(0.004)) conds.push({ n: 'Epilepsy (controlled)', plan: 'On regular medication at home. If a seizure happens: time it, keep the child safe on their side, nothing in the mouth; rescue medication if longer than 5 minutes.', tone: 'warn', reviewed: true });
    if (age >= 11 && r.chance(0.012)) conds.push({ n: 'Migraine', plan: 'Quiet dark room, water, paracetamol per parent consent. Usually back to class within an hour.', tone: 'info', reviewed: true });
    if (ed.condition) conds.push({ n: ed.condition, plan: ed.plan || 'Care plan to be written by the nurse with the parent.', tone: 'info', reviewed: false });
    const flags = [];
    if (bmiCat !== 'Healthy') flags.push(['BMI', bmiCat]);
    if (/refer/.test(vision)) flags.push(['Vision', vision.split(' — ')[0]]);
    if (/Caries|scaling/.test(dental)) flags.push(['Dental', dental]);
    if (hearing !== 'Normal' && hearing !== 'Uses hearing aid') flags.push(['Hearing', 'Refer']);
    if (immDue.length) flags.push(['Immunisation', immDue.map((x) => x.n).join(', ')]);
    const docF = r.pick(['Anil', 'Rekha', 'Sameer', 'Nandini', 'Pradeep', 'Shalini', 'Vivek', 'Meera']);
    const h = { sig, age, height, weight, bmi, bmiCat, vision, dental, hearing, imm, immDue, conds, flags, allergy, doctor: `Dr. ${docF} ${r.pick(V.names.surnames)}`, docPhone: '98' + r.digits(8), hospital: HOSPITAL[s.schoolId], motherPhone: (r.chance(0.5) ? '99' : '98') + r.digits(8), contactVerified: r.chance(0.88), lastCheck: null };
    memo.set(s.id, h);
    return h;
  };
  /** Is the annual check-up done for this student? (class-level campaign progress + overrides) */
  const ckPct = (sid, g, sec) => { const gi = V.gradeIndex(g); const v = 108 - gi * 5 + ((V.hash(`ck|${sid}|${g}|${sec}`) % 31) - 15); return V.hash(`ck0|${sid}|${g}|${sec}`) % 9 === 0 ? 0 : V.clamp(v, 0, 100); };
  const ckDone = (s) => { const k = `${s.schoolId}|${s.grade}|${s.section}`; const ov = V.kv('checkupDone', {}); return !!ov[k] || V.hash(s.id + 'ck') % 100 < ckPct(s.schoolId, s.grade, s.section); };

  /* ================================================================== analytics */
  function clusters(sids) {
    const since = V.addDays(V.today, -6).getTime();
    const vis = care.peek('infirmaryVisits').filter((v) => v.at >= since && SYN[v.sym] && (!sids || sids.includes(v.schoolId)));
    const groups = {};
    vis.forEach((v) => {
      const s = stu(v.studentId); if (!s) return;
      const keys = [[`cls|${v.schoolId}|${s.grade}|${s.section}|${v.sym}`, 'class', `Class ${care.cls(s)}`]];
      if (s.route && !s.boarder) { const rt = V.db.get('routes', s.route); if (rt) keys.push([`route|${s.route}|${v.sym}`, 'route', `Bus route ${rt.no}`]); }
      const hs = houseOf(s); if (hs) keys.push([`house|${v.schoolId}|${hs}|${v.sym}`, 'house', `${hs} House`]);
      keys.forEach(([k, kind, label]) => { const g = (groups[k] = groups[k] || { key: k, kind, label, sym: v.sym, sid: v.schoolId, visits: [], ids: new Set() }); g.visits.push(v); g.ids.add(v.studentId); });
    });
    const out = Object.values(groups).filter((g) => g.ids.size >= 3 && g.visits.some((v) => v.at >= V.addDays(V.today, -2).getTime()));
    const seen = new Set(); const res = [];
    V.sortBy(out, (g) => (g.kind === 'class' ? 0 : g.kind === 'house' ? 1 : 2)).forEach((g) => { const sig = [...g.ids].sort().join(','); if (seen.has(sig)) return; seen.add(sig); g.n = g.ids.size; g.first = Math.min(...g.visits.map((v) => v.at)); g.last = Math.max(...g.visits.map((v) => v.at)); res.push(g); });
    return V.sortBy(res, (g) => -g.last);
  }
  const ackOf = () => V.kv('healthAck', {});
  const ACT = { class: 'Alert parents & nurse', route: 'Clean bus & alert parents', house: 'Check mess & watch sick bay' };
  function clusterAdvice(g) {
    const sc = V.schoolOf(g.sid).short; const days = Math.max(1, V.daysBetween(new Date(g.first), new Date(g.last)) + 1);
    const lead = `**${g.n} students** in ${g.label} (${sc}) with ${SYN[g.sym]} in ${days} day${days > 1 ? 's' : ''}.`;
    if (g.kind === 'route' && g.sym === 'eye') return `${lead} Same bus, different classes — likely spreading on the commute. Wipe down handrails and seats tonight, and ask parents to keep children with red eyes home until the discharge clears (usually 3–5 days).`;
    if (g.kind === 'route' && g.sym === 'gi') return `${lead} Same bus, different classes — worth asking whether they shared water or snacks on the ride. Remind those parents about clean, filled water bottles and keep ORS on the bus this week.`;
    if (g.kind === 'route') return `${lead} Same bus, different classes — wipe down handrails and seats tonight, keep the windows open on the ride and ask parents to keep a feverish child home until 24 hours fever-free.`;
    if (g.kind === 'house') return `${lead} All boarders in one house — check whether they ate the same meal, test the house water cooler, keep ORS ready and watch the sick bay overnight.`;
    if (g.sym === 'fever') return `${lead} Ask ${g.label.replace('Class ', '')} parents to keep a feverish child home until 24 hours fever-free, add two hand-washing breaks, and have the nurse do an 11 am temperature check tomorrow.`;
    return `${lead} Inform the class parents, add hand-washing breaks and ask the nurse to check the class tomorrow morning.`;
  }
  function actOnCluster(g) {
    const ack = ackOf(); const sc = V.schoolOf(g.sid);
    ack[g.key] = { at: Date.now(), what: ACT[g.kind] };
    V.save();
    V.log(`Outbreak response — ${g.label} (${sc.short}): ${ACT[g.kind].toLowerCase()}; ${g.n} cases`, { module: 'health', schoolId: g.sid });
    V.notify({ title: `Health alert handled · ${g.label}`, text: `${sc.short} · ${SYN[g.sym]} · ${ACT[g.kind]}`, tone: 'info', icon: 'stethoscope', schoolId: g.sid, href: 'health/alerts' });
    return g.kind === 'route' ? `Bus cleaning scheduled tonight · ${g.n} families and route parents informed` : g.kind === 'house' ? 'Mess & water checks requested · sick-bay watch started' : `Advisory sent to ${g.label.replace('Class ', '')} parents (EN + HI) · nurse check booked`;
  }
  function weatherOf(sid) {
    const r = V.seeded(V.hash(`wx|${sid}|${V.iso(V.today)}`)); const m = V.today.getMonth();
    const base = { dwk: [330, 8, 22], ggn: [305, 8, 23], nda: [345, 9, 22], ddn: [128, 5, 19], lko: [248, 9, 24] }[sid] || [180, 10, 24];
    const winter = m >= 10 || m <= 1; const summer = m >= 3 && m <= 5;
    return { aqi: Math.round(base[0] * (winter ? 1 : 0.45) + r.int(-25, 25)), min: base[1] + (summer ? 18 : winter ? 0 : 10) + r.int(-1, 1), max: base[2] + (summer ? 19 : winter ? 0 : 9) + r.int(-1, 1), season: summer ? 'heat' : winter ? 'aqi' : 'mild' };
  }
  const asthmatics = (sid) => V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active' && s.allergies === 'Asthma');
  const freqVisitors = (vis) => Object.entries(V.countBy(vis, (v) => v.studentId)).filter(([, n]) => n >= 3).map(([id, n]) => ({ s: stu(id), n, vis: vis.filter((v) => v.studentId === id) })).filter((x) => x.s);
  function medState(m) {
    const exp = V.daysBetween(V.today, m.expiry);
    return { exp, expired: exp < 0, expiring: exp >= 0 && exp <= 30, low: m.stock <= m.reorder, cover: m.used30 ? Math.round((m.stock / m.used30) * 30) : 999 };
  }
  function syncOrders() {
    V.db.all('medicines').forEach((m) => {
      if (!m.onOrder || !m.onOrder.approvalId) return;
      const a = V.db.get('approvals', m.onOrder.approvalId); if (!a) return;
      if (a.status === 'Approved') { m.stock += m.onOrder.qty; m.onOrder = null; V.save(); }
      else if (a.status === 'Rejected') { m.onOrder = null; V.save(); }
    });
  }
  function reorder(list) {
    const bySchool = V.groupBy(list.filter((m) => !m.onOrder), (m) => m.schoolId);
    let auto = 0, po = 0, total = 0;
    Object.entries(bySchool).forEach(([sid, ms]) => {
      const lines = ms.map((m) => { const qty = Math.max(m.reorder, m.reorder * 3 - m.stock); return { m, qty, amt: Math.round(qty * m.cost) }; });
      const amt = V.sum(lines, (l) => l.amt); total += amt;
      if (amt < 5000) {
        lines.forEach((l) => { l.m.stock += l.qty; l.m.onOrder = null; l.m.restocked = Date.now(); });
        auto += lines.length;
        V.log(`Infirmary restock auto-approved (under ₹5,000): ${lines.map((l) => `${l.m.name} ×${l.qty}`).join(', ')} — ${V.fmt.inr(amt)}`, { module: 'health', schoolId: sid });
      } else {
        const a = V.db.add('approvals', { schoolId: sid, type: 'Purchase order', module: 'health', title: `Infirmary restock · ${lines.length} item${lines.length > 1 ? 's' : ''}`, detail: lines.map((l) => `${l.m.name} ×${l.qty}`).join(' · '), amount: amt, by: V.role().name, status: 'Pending', at: Date.now() });
        lines.forEach((l) => { l.m.onOrder = { qty: l.qty, at: Date.now(), approvalId: a.id }; });
        po += lines.length;
        V.log(`Purchase order raised for infirmary restock — ${lines.length} items, ${V.fmt.inr(amt)} (sent for approval)`, { module: 'health', schoolId: sid });
      }
    });
    V.save();
    return { auto, po, total };
  }

  /* ================================================================== CSS */
  V.css('health', `
    .hl-vit{display:flex;gap:10px;font-size:12.5px;color:var(--ink-2);white-space:nowrap;font-variant-numeric:tabular-nums}
    .hl-vit b{font-weight:600;color:var(--ink)} .hl-vit .hot{color:var(--bad)}
    .hl-sec{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:2px 0 6px}
    .hl-sec>div{background:var(--panel-2);border-radius:12px;padding:10px 12px}
    .hl-sec small{display:block;color:var(--ink-3);font-size:11.5px;margin-bottom:2px}
    .hl-sec b{font-size:17px;font-weight:620;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
    .hl-sec em{font-style:normal;font-size:12px;color:var(--ink-3);margin-left:4px}
    .hl-plan{background:var(--panel-2);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.55;color:var(--ink-2)}
    .hl-plan+.hl-plan{margin-top:8px} .hl-plan b{color:var(--ink);font-weight:600;display:flex;align-items:center;gap:8px;margin-bottom:4px}
    .hl-imm{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 18px;font-size:13px}
    .hl-imm div{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)}
    .hl-imm small{color:var(--ink-3)}
    .hl-wx{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0}
    .hl-wx>div{padding:2px 18px;display:flex;flex-direction:column;gap:4px;position:relative}.hl-wx>div:first-child{padding-left:0}.hl-wx>div+div::before{content:'';position:absolute;left:0;top:4px;bottom:4px;width:1px;background:var(--line)}
    .hl-wx b{font-size:26px;font-weight:620;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.1}
    .hl-wx small{color:var(--ink-3);font-size:12px}
    .hl-wx .t{font-size:13px;font-weight:600}
    .hl-clu .li{align-items:flex-start}
    .hl-clu .t small{white-space:normal;line-height:1.5}
    .hl-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .hl-two .care-box{min-height:120px}
    @media (max-width:760px){.hl-sec{grid-template-columns:repeat(2,1fr)}.hl-two,.hl-imm{grid-template-columns:1fr}}
  `);

  /* ================================================================== forms */
  const pool = () => V.db.scope('students', (x) => x.status === 'Active');
  function visitParse(text) {
    const t = V.ai.norm(text); const low = text.toLowerCase(); const o = {};
    const st = care.resolve(text, pool())[0]; if (st) o.student = `${st.name} ${care.cls(st)}`;
    const cm = [[/headache|head ache|sir ?dard|sar ?dard|migraine/, 'Headache'], [/vomit|ulti|nause|throwing up/, 'Nausea / vomiting'], [/stomach|pet ?dard|tummy|loose motion|diarrh/, 'Stomach ache'], [/wheez|asthma|breath|saans/, 'Breathlessness / wheeze'], [/sprain|twist|moch/, 'Sprain'], [/injur|chot|fell|fall|cut|scrape|bruise|knee/, 'Minor injury'], [/cough|cold|khansi|zukam|sneez|runny/, 'Cold & cough'], [/eye|aankh|conjunct/, 'Eye irritation'], [/dizz|chakkar|faint/, 'Dizziness'], [/cramp|period/, 'Menstrual cramps'], [/nose ?bleed|nosebleed|nakseer/, 'Nosebleed'], [/tooth|daant/, 'Toothache'], [/rash|itch|khujli|hives/, 'Allergic rash'], [/fever|bukhar|temperature/, 'Fever']];
    const c = cm.find(([re]) => re.test(low)); if (c) o.complaint = c[1];
    const nums = (t.match(/\b\d{2,3}(?:\.\d)?\b/g) || []).map(Number);
    const tf = nums.find((n) => n >= 95 && n <= 106.5); const tc = nums.find((n) => n >= 35 && n <= 42);
    if (tf) o.temp = tf; else if (tc && /(°c|celsius|degree)/.test(low)) o.temp = +(tc * 9 / 5 + 32).toFixed(1);
    const p = low.match(/pulse\s*(?:is|of|rate)?\s*(\d{2,3})/); if (p) o.pulse = +p[1];
    const sp = low.match(/(?:spo2|sp o2|oxygen|saturation|sats?)\s*(?:is|of|at)?\s*(\d{2,3})/) || low.match(/\b(9\d|100)\s*%/); if (sp) o.spo2 = +sp[1];
    const g = text.match(/\bgiven\s+([^,.;]+)/i) || text.match(/\b(?:gave|treated with)\s+([^,.;]+)/i); if (g) { const x = g[1].trim(); o.treatment = /^rest$/i.test(x) ? 'Rest 20 min in the infirmary' : x.charAt(0).toUpperCase() + x.slice(1); }
    o.outcome = /hospital|referred|x-?ray|ambulance/.test(low) ? 'Hospital' : /sent home|send home|go home|ghar bhej|picked up|pick up/.test(low) ? 'Sent home' : /back to class|sent back|class me|returned to class/.test(low) ? 'Back to class' : /\brest\b|sick ?bay|lie down|lying down|aaram/.test(low) ? 'Rest (sick bay)' : null;
    if (/parents? (informed|called|notified|told)|called (his|her|the)? ?(mother|father|mom|dad|parent)|informed (the )?parent|mummy ko call|papa ko call/.test(low)) o.parent = true;
    return o;
  }
  function openVisitForm(pre = {}) {
    const P = pool(); const sid = V.activeSchoolId();
    const smp = pre.student || V.sortBy(P.filter((x) => x.schoolId === sid && ['5', '4', '6'].includes(x.grade)), (x) => x.name)[3] || P[0];
    const nowT = V.fmt.time(Date.now()).replace(/ (am|pm)$/, ''); const n = new Date();
    care.form({
      title: 'Log an infirmary visit', sub: 'Vitals, treatment and outcome · parents are informed automatically when a child goes home',
      voiceSample: `${smp.first} ${care.cls(smp)} came with headache, 99.1 fever, given rest`,
      fields: [
        { key: 'student', label: 'Student', required: true, span: 2, value: pre.student ? `${pre.student.name} ${care.cls(pre.student)}` : '', placeholder: 'Name and class, e.g. Riya Sharma 5A', aliases: ['student', 'name'] },
        { key: 'complaint', label: 'Complaint', type: 'select', required: true, options: COMPLAINTS.map((c) => c[0]), value: pre.complaint || '', aliases: ['complaint', 'came with', 'problem', 'takleef'] },
        { key: 'time', label: 'Time', type: 'time', value: `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`, aliases: ['time', 'at'] },
        { key: 'temp', label: 'Temperature (°F)', type: 'number', step: 0.1, placeholder: '98.4', aliases: ['temperature', 'temp', 'bukhar'] },
        { key: 'pulse', label: 'Pulse (/min)', type: 'number', placeholder: '84', aliases: ['pulse', 'heart rate'] },
        { key: 'spo2', label: 'SpO₂ (%)', type: 'number', placeholder: '98', aliases: ['spo2', 'oxygen', 'saturation'] },
        { key: 'outcome', label: 'Outcome', type: 'select', required: true, options: OUTCOMES, value: 'Back to class', aliases: ['outcome'] },
        { key: 'treatment', label: 'Treatment given', span: 2, placeholder: 'e.g. Paracetamol 500 mg, rest 30 min', aliases: ['treatment', 'given', 'gave'] },
        { key: 'parent', label: 'Parents', type: 'checkbox', value: false, text: 'Parent informed (SMS + call log)', span: 2 },
      ],
      submitLabel: 'Save visit', submitIcon: 'stethoscope',
      onSubmit: (v) => {
        const s = care.resolve(v.student, P)[0];
        if (!s) { V.toast(`Couldn’t find “${v.student}” — add the class, e.g. “Riya Sharma 5A”`, { tone: 'warn' }); return false; }
        const c = COMPLAINTS.find((x) => x[0] === v.complaint) || COMPLAINTS[0];
        const [hh, mm] = String(v.time || nowT).split(':').map(Number);
        const at = V.at(hh || n.getHours(), mm || 0, 0);
        const autoParent = sentLike(v.outcome) && !v.parent;
        const rec = V.db.add('infirmaryVisits', { schoolId: s.schoolId, studentId: s.id, at, complaint: c[0], sym: c[1], temp: v.temp === '' ? null : +v.temp, pulse: v.pulse === '' ? null : +v.pulse, spo2: v.spo2 === '' ? null : +v.spo2, treatment: v.treatment || c[3][0], outcome: v.outcome, parent: !!v.parent || autoParent, nurseId: (V.db.find('staff', (x) => x.schoolId === s.schoolId && x.role === 'Nurse') || {}).id || null, outAt: v.outcome === 'Rest (sick bay)' ? null : undefined });
        V.log(`Infirmary visit — ${s.name} (${care.cls(s)}): ${c[0].toLowerCase()}, ${v.outcome.toLowerCase()}`, { module: 'health', schoolId: s.schoolId });
        if (v.outcome === 'Hospital') V.notify({ title: `${s.name} referred to hospital`, text: `${care.cls(s)} · ${c[0]} · ${HOSPITAL[s.schoolId]}`, tone: 'bad', icon: 'stethoscope', schoolId: s.schoolId, href: 'health' });
        const g = clusters([s.schoolId]).find((x) => x.ids.has(s.id) && !ackOf()[x.key]);
        if (g) V.toast(`Saved. This is case ${g.n} of ${SYN[g.sym]} in ${g.label} this week — an outbreak alert is open`, { tone: 'ai', action: { label: 'Review', run: () => V.go('health/alerts') } });
        else V.toast(`Visit saved for **${s.name}**${rec.parent ? ` · ${s.father.split(' ')[0]} informed by SMS` : ''}`, { tone: 'good' });
        V.refresh();
      },
    }, visitParse);
  }
  V.logInfirmaryVisit = (pre) => openVisitForm(pre);

  function editRecord(s, done) {
    const h = V.healthOf(s);
    care.form({
      title: `Update health record — ${s.name}`, sub: `${care.cls(s)} · measured today · only the nurse and principal see screening results`,
      voiceSample: 'height 142 centimetre, weight 36 kg, vision 6/9, dental caries, allergic to dust',
      fields: [
        { key: 'height', label: 'Height (cm)', type: 'number', value: h.height, aliases: ['height', 'lambai'] },
        { key: 'weight', label: 'Weight (kg)', type: 'number', step: 0.1, value: h.weight, aliases: ['weight', 'wajan', 'vajan'] },
        { key: 'vision', label: 'Vision', type: 'select', options: VISION, value: h.vision, aliases: ['vision', 'eyesight'] },
        { key: 'dental', label: 'Dental', type: 'select', options: DENTAL, value: h.dental, aliases: ['dental', 'teeth'] },
        { key: 'hearing', label: 'Hearing', type: 'select', options: HEARING, value: h.hearing, aliases: ['hearing'] },
        { key: 'allergies', label: 'Allergy', type: 'select', options: ['None', 'Peanuts', 'Dust', 'Lactose', 'Penicillin', 'Asthma'], value: h.allergy || 'None', aliases: ['allergy', 'allergic to'] },
        { key: 'condition', label: 'Other condition (optional)', placeholder: 'e.g. Mild scoliosis — physio twice a week', span: 2, aliases: ['condition'] },
      ],
      submitLabel: 'Save record', submitIcon: 'check',
      onSubmit: (v) => {
        const all = V.kv('healthEdits', {}); const al = v.allergies === 'None' ? '' : v.allergies;
        all[s.id] = Object.assign(all[s.id] || {}, { height: +v.height || null, weight: +v.weight || null, vision: v.vision, dental: v.dental, hearing: v.hearing, allergies: al, condition: v.condition || (all[s.id] || {}).condition || '', at: Date.now() });
        if (al !== s.allergies) V.db.update('students', s.id, { allergies: al });
        V.save(); memo.delete(s.id);
        V.log(`Health record updated for ${s.name} (${care.cls(s)})`, { module: 'health', schoolId: s.schoolId });
        V.toast(`Record updated — BMI ${V.healthOf(s).bmi} (${V.healthOf(s).bmiCat.toLowerCase()})`, { tone: 'good' });
        if (done) done(); V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const o = {};
      const hm = t.match(/height\s*(?:is|of)?\s*(\d{2,3}(?:\.\d)?)/) || t.match(/(\d{3})\s*(?:cm|centimet)/); if (hm) o.height = +hm[1];
      const wm = t.match(/weight\s*(?:is|of)?\s*(\d{1,3}(?:\.\d)?)/) || t.match(/(\d{2,3}(?:\.\d)?)\s*(?:kg|kilo)/); if (wm) o.weight = +wm[1];
      const vm = t.match(/6\s*\/\s*(6|9|12|18)/); if (vm) o.vision = { 6: VISION[0], 9: VISION[1], 12: VISION[2], 18: VISION[3] }[vm[1]]; if (/spectacle|glasses|chashma/.test(t)) o.vision = VISION[4];
      if (/caries|cavit|decay/.test(t)) o.dental = DENTAL[1]; else if (/scaling|tartar|plaque/.test(t)) o.dental = DENTAL[2]; else if (/braces|ortho/.test(t)) o.dental = DENTAL[3]; else if (/teeth (are )?(fine|healthy|ok)/.test(t)) o.dental = DENTAL[0];
      if (/hearing aid/.test(t)) o.hearing = HEARING[2]; else if (/hearing (loss|weak|low)/.test(t)) o.hearing = HEARING[1];
      const al = ALLERGENS.find(([, re]) => re.test(t)); if (al && /allerg|asthma/.test(t)) o.allergies = al[0]; if (/no allerg/.test(t)) o.allergies = 'None';
      return o;
    });
  }

  /* ================================================================== record drawer */
  V.openHealthRecord = (id) => {
    const s = stu(id); if (!s) return V.toast('Student not found', { tone: 'warn' });
    const full = canSee();
    if (full) V.log(`Viewed health record of ${s.name}`, { module: 'health', schoolId: s.schoolId });
    let api0 = null;
    const draw = () => {
      if (!api0) return;
      const h = V.healthOf(s); const b = api0.el.querySelector('.hl-rec');
      const vis = V.sortBy(V.db.where('infirmaryVisits', (v) => v.studentId === s.id), (v) => -v.at);
      const restricted = care.note('Growth, screening and infirmary history are visible to the nurse, the principal and (for boarders) the warden. Allergies and emergency steps are shown to every adult for safety.', 'lock');
      b.innerHTML = `
        ${full ? '' : restricted}
        <div class="row wrap gap-s" style="margin-bottom:14px">${V.ui.badge(`Blood ${s.blood}`, 'neutral', { dot: false })}${h.allergy ? V.ui.badge(h.allergy === 'Asthma' ? 'Asthma' : `${h.allergy} allergy`, h.allergy === 'Peanuts' ? 'bad' : 'warn') : V.ui.badge('No known allergies', 'good')}${full ? h.flags.map(([k, v]) => V.ui.badge(`${k}: ${v}`, 'warn', { dot: false })).join('') : ''}${ckDone(s) ? V.ui.badge('Annual check-up done', 'good') : V.ui.badge('Check-up pending', 'neutral')}</div>
        ${h.conds.length ? `<h4 class="care-h">Care plans</h4>${h.conds.map((c) => `<div class="hl-plan"><b>${V.icon(c.tone === 'bad' ? 'alert' : 'heart-pulse', 15)}${V.esc(c.n)}${c.reviewed ? '' : ' ' + V.ui.badge('Review due', 'warn', { dot: false })}</b>${V.esc(c.plan)}</div>`).join('')}` : ''}
        <h4 class="care-h">Growth & screening</h4>
        ${full ? `<div class="hl-sec"><div><small>Height</small><b>${h.height}</b><em>cm</em></div><div><small>Weight</small><b>${h.weight}</b><em>kg</em></div><div><small>BMI · age ${h.age}</small><b>${h.bmi}</b><em>${h.bmiCat}</em></div><div><small>Vision</small><b style="font-size:14px">${V.esc(h.vision)}</b></div></div>
        ${V.ui.kv([['Dental', V.esc(h.dental)], ['Hearing', V.esc(h.hearing)], ['Annual check-up', ckDone(s) ? `Done · ${V.fmt.date(V.addDays(V.today, -((V.hash(s.id) % 40) + 3)), 'short')}` : 'Scheduled with the class']])}` : `<p class="muted" style="font-size:13px">${care.lock()}</p>`}
        ${full ? `<h4 class="care-h">Immunisation</h4><div class="hl-imm">${h.imm.map((x) => `<div><span>${V.esc(x.n)} <small>· ${V.esc(x.w)}</small></span>${V.ui.badge(x.st, x.st === 'Done' ? 'good' : x.st === 'Offered' ? 'neutral' : 'warn', { dot: false })}</div>`).join('')}</div>` : ''}
        <h4 class="care-h">Emergency contacts</h4>
        ${V.ui.kv([['Father', `${V.esc(s.father)} · ${V.fmt.phone(s.phone)}`], ['Mother', `${V.esc(s.mother)} · ${V.fmt.phone(h.motherPhone)}`], ['Family doctor', `${V.esc(h.doctor)} · ${V.fmt.phone(h.docPhone)}`], ['Partner hospital', V.esc(h.hospital)], ['Contacts verified', h.contactVerified ? 'This term' : V.ui.badge('Not verified in 12+ months', 'warn')]])}
        ${full ? `<h4 class="care-h">Infirmary visits · ${vis.length}</h4>${vis.length ? V.ui.timeline(vis.slice(0, 6).map((v) => ({ time: V.fmt.dt(v.at), title: `${v.complaint} — ${v.outcome.toLowerCase()}`, text: `${v.treatment}${v.temp ? ' · ' + fmtT(v.temp) : ''}`, tone: OUT_TONE[v.outcome] }))) : '<p class="muted" style="font-size:13px">No visits this term.</p>'}
        <h4 class="care-h"><span class="orb sm"></span>Note for parents<span class="right">${V.ui.btn('Draft', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'hl-pnote' })}</span></h4><div class="care-box" id="hl-pn"><span class="muted">A short, friendly summary of this term’s check-up — what is fine, what to follow up, and where.</span></div>` : ''}`;
    };
    api0 = V.ui.drawer({
      size: 'wide', head: V.ui.avatar(s.name, { size: 52 }), title: V.esc(s.name),
      sub: `${care.cls(s)} · ${V.esc(V.schoolOf(s.schoolId).short)}${s.boarder ? ` · boarder, ${houseOf(s)} House` : ''} · health record`,
      body: '<div class="hl-rec"></div>',
      actions: [
        { label: 'Print health card', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => printCard([s]) },
        ...(full ? [{ label: 'Update record', kind: 'soft', icon: 'edit', keepOpen: true, onClick: () => editRecord(s, draw) }] : []),
        { label: 'Log a visit', kind: 'primary', icon: 'stethoscope', keepOpen: true, onClick: () => openVisitForm({ student: s }) },
      ],
      onOpen: (api) => {
        api0 = api;
        V.bind(api.el, {
          'hl-pnote': async () => {
            const el = api.el.querySelector('#hl-pn'); el.innerHTML = care.shimmer; await V.ai.think(500, 900);
            const h = V.healthOf(s); const fine = []; const follow = [];
            (h.bmiCat === 'Healthy' ? fine : follow).push(h.bmiCat === 'Healthy' ? 'growth is on track' : `BMI is in the ${h.bmiCat.toLowerCase()} range — we suggest a check with ${h.doctor}`);
            (/refer/.test(h.vision) ? follow : fine).push(/refer/.test(h.vision) ? `vision is ${h.vision.split(' — ')[0]} — please book an eye test` : 'eyesight is fine');
            (/Caries|scaling/.test(h.dental) ? follow : fine).push(/Caries|scaling/.test(h.dental) ? `a dentist visit for ${h.dental.toLowerCase()}` : 'teeth are healthy');
            h.immDue.forEach((x) => follow.push(`${x.n} (${x.w}) is due`));
            V.ai.typewrite(el, V.md(`Dear ${s.father.split(' ')[0]} ji, ${s.first}’s annual check-up is done. **Good news:** ${fine.join(', ') || 'nothing of concern'}. ${follow.length ? `**To follow up:** ${follow.join('; ')}.` : 'No follow-up needed.'} The nurse is available on the parent app if you have questions. — School infirmary`));
            V.log(`Drafted check-up note for parents of ${s.name}`, { module: 'health', schoolId: s.schoolId });
          },
        });
        draw();
      },
    });
  };
  function printCard(list) {
    V.ui.print(list.length > 1 ? 'Allergy cards — canteen' : `Health card — ${list[0].name}`, `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:16px">${list.map((s) => { const h = V.healthOf(s); return `<div style="border:2px solid ${h.allergy === 'Peanuts' ? '#c0392b' : '#ccc'};border-radius:12px;padding:16px;break-inside:avoid"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:17px">${V.esc(s.name)}</b><span>${care.cls(s)} · ${V.esc(V.schoolOf(s.schoolId).short)}</span></div><p style="margin:8px 0 4px;font-size:15px;color:${h.allergy === 'Peanuts' ? '#c0392b' : '#111'}"><b>${h.allergy ? (h.allergy === 'Asthma' ? 'ASTHMA' : `ALLERGY: ${V.esc(h.allergy.toUpperCase())}`) : 'No known allergies'}</b></p><p style="margin:0 0 8px;color:#444">Blood group ${s.blood}${h.conds.length ? ' · ' + h.conds.map((c) => V.esc(c.n)).join(', ') : ''}</p>${h.conds[0] ? `<p style="font-size:12px;line-height:1.5;margin:0 0 8px">${V.esc(h.conds[0].plan)}</p>` : ''}<p style="font-size:12px;color:#555;margin:0">Parent: ${V.esc(s.father)} · ${V.fmt.phone(s.phone)} · Nurse: ext. 204</p></div>`; }).join('')}</div>`);
    V.log(`Printed ${list.length} health/allergy card${list.length > 1 ? 's' : ''}`, { module: 'health' });
  }

  /* ================================================================== render */
  function render(root, ctx) {
    syncOrders();
    const tab = ctx.sub || 'infirmary';
    const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const vis14 = V.db.scope('infirmaryVisits');
    const today = vis14.filter(isToday);
    const cl = clusters(sids); const ack = ackOf();
    const openCl = cl.filter((g) => !ack[g.key]);
    const meds = V.db.scope('medicines');
    const medAlerts = meds.filter((m) => { const x = medState(m); return x.expired || (x.low && !m.onOrder); }).length;
    const pg = V.ui.page(root, {
      title: 'Health & <b>infirmary</b>',
      sub: [`${today.length} visit${today.length === 1 ? '' : 's'} today`, openCl.length ? `${openCl.length} open health alert${openCl.length > 1 ? 's' : ''}` : 'no open alerts'],
      tabs: [
        { id: 'infirmary', label: 'Infirmary', count: today.length || null },
        { id: 'records', label: 'Health records' },
        { id: 'checkups', label: 'Check-ups' },
        { id: 'medicines', label: 'Medicines', count: medAlerts || null },
        { id: 'alerts', label: 'AI alerts', count: openCl.length || null },
      ],
      tab,
      actions: [
        { label: 'Allergy list', icon: 'alert', kind: 'ghost', onClick: () => V.go('health/alerts') },
        { label: 'Log visit', icon: 'stethoscope', onClick: () => openVisitForm() },
      ],
    });
    const D = { root, sids, vis14, today, cl, openCl, ack, meds };
    ({ records: tabRecords, checkups: tabCheckups, medicines: tabMeds, alerts: tabAlerts }[tab] || tabInfirmary)(pg, D);
  }

  /* ------------------------------------------------------------------ infirmary */
  function tabInfirmary(pg, D) {
    const { vis14, today, openCl, sids } = D;
    const full = canSee();
    const noParent = today.filter((v) => v.outcome !== 'Back to class' && !v.parent);
    const freq = freqVisitors(vis14);
    const counselled = new Set(care.peek('counselSessions').filter((c) => c.status === 'Scheduled' && c.studentId).map((c) => c.studentId));
    const freqOpen = freq.filter((x) => !counselled.has(x.s.id));
    const sick = today.filter((v) => v.outcome === 'Rest (sick bay)' && !v.outAt);
    const wx = sids.map((sid) => ({ sid, ...weatherOf(sid) })).filter((w) => w.aqi > 300 && !(D.ack[`aqi|${w.sid}|${V.iso(V.today)}`]));
    const items = [];
    if (openCl.length) { const g = openCl[0]; items.push({ tone: 'bad', text: clusterAdvice(g), action: { label: ACT[g.kind], icon: 'shield-check', run: () => { const r = actOnCluster(g); setTimeout(V.refresh, 900); return r; } }, secondary: { label: openCl.length > 1 ? `All ${openCl.length} alerts` : 'Open alerts', go: 'health/alerts' } }); }
    if (noParent.length) items.push({ tone: 'warn', text: `**${noParent.length} child${noParent.length > 1 ? 'ren were' : ' was'}** sent to rest, home or hospital today without a parent being informed yet. I can call and SMS both parents with the nurse’s note.`, action: { label: `Inform ${noParent.length} parent${noParent.length > 1 ? 's' : ''}`, icon: 'phone', run: () => { noParent.forEach((v) => { v.parent = true; }); V.save(); V.log(`Informed ${noParent.length} parents of today’s infirmary outcomes (SMS + call log)`, { module: 'health' }); setTimeout(V.refresh, 900); return `${noParent.length} parents informed — SMS in English or Hindi as per their preference`; } } });
    if (freqOpen.length) items.push({ tone: 'info', text: `**${freqOpen.length} student${freqOpen.length > 1 ? 's' : ''}** came in three or more times in two weeks, mostly headaches and stomach aches — sometimes a sign of stress. I can share a gentle note with the counsellor (no medical detail).`, action: { label: 'Share with counsellor', icon: 'heart', run: () => { let n = 0; freqOpen.forEach((x, i) => { const c = V.db.find('staff', (y) => y.schoolId === x.s.schoolId && y.role === 'Counsellor'); if (!c) return; V.db.add('counselSessions', { schoolId: x.s.schoolId, studentId: x.s.id, counsellorId: c.id, date: V.iso(care.workday(V.addDays(V.today, 1 + (i % 3)))), time: ['10:10', '11:20', '12:05'][i % 3], topic: 'General check-in', mode: 'In person', referral: 'School nurse', level: 'Standard', status: 'Scheduled', followUp: null, at: Date.now() }); n++; }); V.log(`Shared ${n} frequent-visitor notes with counsellors (check-ins booked)`, { module: 'health' }); setTimeout(V.refresh, 900); return `${n} gentle check-ins booked with counsellors`; } } });
    if (wx.length) { const w = wx[0]; const n = asthmatics(w.sid).length; items.push({ tone: 'warn', text: `Air quality at **${V.schoolOf(w.sid).short}** is **${w.aqi} (${AQI_BAND(w.aqi)[0].toLowerCase()})** this morning. ${n} students have asthma on record — outdoor PE and assembly are better moved indoors today.`, action: { label: 'Move PE indoors', icon: 'home', run: () => { D.ack[`aqi|${w.sid}|${V.iso(V.today)}`] = { at: Date.now() }; V.save(); V.log(`Outdoor PE and assembly moved indoors (AQI ${w.aqi})`, { module: 'health', schoolId: w.sid }); V.notify({ title: `PE moved indoors · ${V.schoolOf(w.sid).short}`, text: `AQI ${w.aqi} · PE teachers and class teachers informed`, tone: 'info', icon: 'activity', schoolId: w.sid, href: 'health/alerts' }); setTimeout(V.refresh, 900); return `PE teachers informed · ${n} asthmatic students’ parents sent a mask reminder`; } } }); }
    V.ai.strip(pg.ai, items.slice(0, 3));

    const sentHome = today.filter((v) => v.outcome === 'Sent home').length;
    const school = V.db.scope('students', (s) => s.status === 'Active').length;
    const perDay = vis14.length / days14.length;
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Visits today', value: today.length, sub: `${(perDay).toFixed(1)} a day on average`, icon: 'stethoscope' },
        { label: 'Back to class', value: today.length ? today.filter((v) => v.outcome === 'Back to class').length / today.length : 1, fmt: 'pct', sub: 'of today’s visits', icon: 'check-circle' },
        { label: 'Sent home', value: sentHome, sub: `${today.filter((v) => v.outcome === 'Hospital').length} referred to hospital`, icon: 'home' },
        { label: 'In sick bay now', value: sick.length, sub: sids.includes('ddn') ? 'incl. boarders' : 'resting', icon: 'bed' },
        { label: 'Parents informed', value: today.filter((v) => v.outcome !== 'Back to class').length ? today.filter((v) => v.outcome !== 'Back to class' && v.parent).length / today.filter((v) => v.outcome !== 'Back to class').length : 1, fmt: 'pct', sub: 'when not back to class', icon: 'phone' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Visits by day', sub: `Last ${days14.length} school days, by outcome`, body: '<div class="chart" id="hl-days"></div>' })}
        ${V.ui.panel({ title: V.isGroup() ? 'Visits per 100 students' : 'Top complaints', sub: V.isGroup() ? `Last ${days14.length} school days, by campus` : `Last ${days14.length} school days`, body: '<div id="hl-cmp"></div>' })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Sick bay now', sub: `${sick.length} resting · discharge when well`, flush: true, body: sick.length ? `<div class="list">${sick.map((v) => { const s = stu(v.studentId); return s ? `<div class="li">${V.ui.who(s.name, `${care.cls(s)}${s.boarder ? ' · ' + houseOf(s) : ''}${care.campus(s.schoolId)} · since ${V.fmt.time(v.at)}`)}<span class="right"></span>${full ? `<span class="muted" style="font-size:12px;white-space:nowrap">${V.esc(v.complaint)}</span>` : ''}${V.ui.btn('Discharge', { kind: 'soft', size: 'xs', icon: 'check', act: 'hl-dis', id: v.id })}</div>` : ''; }).join('')}</div>` : V.ui.empty('Nobody in the sick bay', 'bed') })}
        ${V.ui.panel({ title: 'Frequent visitors', sub: '3+ visits in two weeks', flush: true, body: freq.length ? `<div class="list">${freq.slice(0, 6).map((x) => `<div class="li">${full ? V.ui.who(x.s.name, `${care.cls(x.s)}${care.campus(x.s.schoolId)} · ${[...new Set(x.vis.map((v) => v.complaint.toLowerCase()))].slice(0, 2).join(', ')}`) : care.mask(x.s)}<span class="right"></span>${V.ui.badge(`${x.n} visits`, 'warn', { dot: false })}${counselled.has(x.s.id) ? V.ui.badge('Counsellor', 'good') : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'heart', tip: 'Gentle note to the counsellor', act: 'hl-ref', id: x.s.id })}</div>`).join('')}</div>` : V.ui.empty('No frequent visitors', 'smile') })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Infirmary log', sub: full ? 'Tap a row for the full health record' : 'Complaints are visible to the nurse and principal only', flush: true, right: V.ui.btn('Log visit', { kind: 'soft', size: 'sm', icon: 'plus', act: 'hl-new' }), body: '<div id="hl-log"></div>' })}</div>
      <div class="mt">${V.ui.panel({ title: 'Automations', flush: true, body: '<div id="hl-auto"></div>' })}</div>
      </div>`;

    const labs = days14.slice().reverse();
    V.chart.bar(pg.body.querySelector('#hl-days'), { labels: labs.map((o) => { const d = V.addDays(V.today, o); return `${V.DAYS[d.getDay()].slice(0, 2)} ${d.getDate()}`; }), series: OUTCOMES.map((o) => ({ name: o, color: OUT_COL[o], values: labs.map((d) => vis14.filter((v) => v.outcome === o && dayIso(v.at) === V.iso(V.addDays(V.today, d))).length) })), stacked: true, height: 236, ...care.axis(Math.max(...labs.map((d) => vis14.filter((v) => dayIso(v.at) === V.iso(V.addDays(V.today, d))).length))) });
    if (V.isGroup()) V.chart.hbar(pg.body.querySelector('#hl-cmp'), { items: V.schools().map((sc, i) => { const n = vis14.filter((v) => v.schoolId === sc.id).length; const k = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active').length; return { label: sc.short, sub: `${n} visits · ${vis14.filter((v) => v.schoolId === sc.id && v.outcome === 'Sent home').length} sent home`, value: (n / (k || 1)) * 100, display: ((n / (k || 1)) * 100).toFixed(1), color: V.chart.color(i) }; }) });
    else { const cc = V.sortBy(Object.entries(V.countBy(vis14, (v) => v.complaint)), (x) => -x[1]).slice(0, 7); V.chart.hbar(pg.body.querySelector('#hl-cmp'), { items: cc.map(([k, v]) => ({ label: k, value: v, color: ['Fever', 'Eye irritation', 'Nausea / vomiting'].includes(k) ? 'var(--s8)' : 'var(--s1)' })) }); }

    const tbl = V.ui.table(pg.body.querySelector('#hl-log'), {
      rows: V.sortBy(vis14, (v) => -v.at), pageSize: 9, search: 'Search student or class…', searchKeys: [(v) => { const s = stu(v.studentId); return s ? `${s.name} ${care.cls(s)}` : ''; }, ...(full ? ['complaint'] : [])],
      filters: [
        { key: 'per', label: 'Any day', options: [{ value: '1', label: 'Today' }, { value: '7', label: 'Last 7 days' }], test: (v, x) => (x === '1' ? isToday(v) : v.at >= V.addDays(V.today, -6).getTime()) },
        { key: 'outcome', label: 'Any outcome', options: OUTCOMES },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []),
      ],
      columns: [
        { key: 'at', label: 'Time', sort: true, render: (v) => `<b style="font-weight:560;white-space:nowrap">${V.fmt.time(v.at)}</b><div class="muted" style="font-size:12px;white-space:nowrap">${isToday(v) ? 'Today' : V.fmt.date(v.at, 'short')}</div>` },
        { key: 'st', label: 'Student', render: (v) => { const s = stu(v.studentId); return s ? V.ui.who(s.name, `${care.cls(s)}${s.boarder ? ' · boarder' : ''}${care.campus(s.schoolId)}`) : '—'; } },
        { key: 'complaint', label: 'Complaint', render: (v) => (full ? `<b style="font-weight:540">${V.esc(v.complaint)}</b><div class="muted" style="font-size:12px;max-width:300px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${V.esc(v.treatment)}">${V.esc(v.treatment)}</div>` : care.lock()) },
        { key: 'vit', label: 'Vitals', render: (v) => (full ? `<div class="hl-vit"><span><b class="${v.temp >= 100.4 ? 'hot' : ''}">${fmtT(v.temp)}</b></span><span>${v.pulse ? v.pulse + ' bpm' : '—'}</span><span>${v.spo2 ? 'SpO₂ ' + v.spo2 + '%' : ''}</span></div>` : '<span class="muted">—</span>') },
        { key: 'outcome', label: 'Outcome', render: (v) => V.ui.badge(v.outcome === 'Rest (sick bay)' && v.outAt ? 'Rested, back' : v.outcome, OUT_TONE[v.outcome]) },
        { key: 'parent', label: 'Parent', render: (v) => (v.parent ? `<span class="row gap-s ink2" style="font-size:12.5px">${V.icon('check', 14)}Informed</span>` : v.outcome === 'Back to class' ? '<span class="muted" style="font-size:12.5px">Not needed</span>' : V.ui.btn('Inform', { kind: 'soft', size: 'xs', icon: 'phone', attrs: 'data-ract="inform"' })) },
        { key: 'x', label: '', align: 'r', w0: true, render: (v) => `<div class="row gap-s" style="justify-content:flex-end">${sentLike(v.outcome) && isToday(v) ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'qr', tip: 'Print gate pass', attrs: 'data-ract="gate"' }) : ''}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'more', tip: 'Change outcome', attrs: 'data-ract="out"' })}</div>` },
      ],
      actions: {
        inform: (v, el, api) => { const s = stu(v.studentId); v.parent = true; V.save(); V.log(`Parent informed of infirmary visit — ${s ? s.name : ''}`, { module: 'health', schoolId: v.schoolId }); V.toast(`Called ${s ? s.father : 'parent'} · SMS sent with the nurse’s note`, { tone: 'good' }); api.refresh(); },
        gate: (v) => { const s = stu(v.studentId); if (!s) return; V.ui.print(`Gate pass — ${s.name}`, `<div style="max-width:420px;border:1px solid #ccc;border-radius:12px;padding:20px"><b style="font-size:13px;color:#666">${V.esc(V.schoolOf(s.schoolId).name)}, ${V.esc(V.schoolOf(s.schoolId).campus)} · Infirmary gate pass</b><h2 style="margin:10px 0 2px">${V.esc(s.name)}</h2><p style="margin:0 0 12px">${care.cls(s)} · ${V.esc(s.admNo)}</p><div style="display:flex;gap:16px;align-items:center">${V.ui.qr('gate-' + v.id, 110)}<div style="font-size:13px;line-height:1.7">Out: ${V.fmt.dt(v.at)}<br>Reason: ${v.outcome === 'Hospital' ? 'Hospital referral' : 'Unwell — sent home'}<br>Collected by: ${V.esc(s.father)} / authorised adult<br>Nurse: ${V.esc(nurseName(v.nurseId))}</div></div></div>`); V.log(`Printed infirmary gate pass for ${s.name}`, { module: 'health', schoolId: v.schoolId }); },
        out: (v, el, api) => V.ui.menu(el, [{ header: 'Change outcome' }, ...OUTCOMES.map((o) => ({ label: o, icon: o === 'Hospital' ? 'alert' : o === 'Sent home' ? 'home' : o === 'Back to class' ? 'check' : 'bed', on: v.outcome === o, run: () => { v.outcome = o; v.outAt = o === 'Rest (sick bay)' ? null : v.outAt; if (sentLike(o)) v.parent = true; V.save(); const s = stu(v.studentId); V.log(`Infirmary outcome changed to “${o}” — ${s ? s.name : ''}`, { module: 'health', schoolId: v.schoolId }); V.toast(`Outcome → ${o}${sentLike(o) ? ' · parent informed' : ''}`, { tone: 'good' }); api.refresh(); } }))]),
      },
      onRow: (v) => V.openHealthRecord(v.studentId),
      empty: 'No visits for this filter',
    });
    tbl.setFilter('per', today.length ? '1' : '7');
    V.bind(D.root, {
      'hl-new': () => openVisitForm(),
      'hl-dis': (el) => { const v = V.db.get('infirmaryVisits', el.dataset.id); if (!v) return; v.outAt = Date.now(); V.save(); const s = stu(v.studentId); V.log(`Discharged from sick bay — ${s ? s.name : ''}`, { module: 'health', schoolId: v.schoolId }); V.toast(`${s ? s.first : 'Student'} discharged — ${s && s.boarder ? 'warden' : 'class teacher'} informed`, { tone: 'good' }); V.refresh(); },
      'hl-ref': (el) => { const s = stu(el.dataset.id); if (!s) return; const c = V.db.find('staff', (y) => y.schoolId === s.schoolId && y.role === 'Counsellor'); if (!c) return V.toast('No counsellor on this campus', { tone: 'warn' }); V.db.add('counselSessions', { schoolId: s.schoolId, studentId: s.id, counsellorId: c.id, date: V.iso(care.workday(V.addDays(V.today, 1))), time: '11:20', topic: 'General check-in', mode: 'In person', referral: 'School nurse', level: 'Standard', status: 'Scheduled', followUp: null, at: Date.now() }); V.log('Frequent-visitor note shared with the counsellor (no medical detail)', { module: 'health', schoolId: s.schoolId }); V.toast(`Gentle check-in booked with ${c.name} tomorrow, 11:20`, { tone: 'good' }); V.refresh(); },
    });
    care.autos(pg.body.querySelector('#hl-auto'), 'health', [
      { id: 'hl-sms', name: 'Parent SMS on sent home / hospital', rule: 'Outcome set → SMS + call log to both parents, in their language', icon: 'phone', ago: 42, last: `${today.filter((v) => sentLike(v.outcome)).length} parents informed today`, refresh: true, run: () => { const k = today.filter((v) => v.outcome !== 'Back to class' && !v.parent); k.forEach((v) => { v.parent = true; }); V.save(); return k.length ? `${k.length} pending parents informed` : 'nothing pending — every parent already informed'; } },
      { id: 'hl-scan', name: 'Outbreak watch', rule: 'Every 2 hours · 3+ similar cases in a class, bus or hostel house within 5 days', icon: 'activity', ago: 74, last: `${D.cl.length} cluster${D.cl.length === 1 ? '' : 's'} found`, run: () => { const c = clusters(sids); const n = c.filter((g) => !ackOf()[g.key]).length; if (n) V.notify({ title: `${n} possible outbreak${n > 1 ? 's' : ''}`, text: c.slice(0, 2).map((g) => `${g.label} · ${SYN[g.sym]}`).join(' · '), tone: 'warn', icon: 'activity', href: 'health/alerts' }); return `${c.length} cluster${c.length === 1 ? '' : 's'} (${n} open) · nurses notified`; } },
      { id: 'hl-exp', name: 'Medicine expiry & stock check', rule: 'Mondays 7 am · expiring in 30 days or below reorder level', icon: 'package', ago: 5 * 24 * 60, last: `${D.meds.filter((m) => medState(m).expiring || medState(m).expired).length} batches flagged`, run: () => { const e = D.meds.filter((m) => medState(m).expiring || medState(m).expired).length; const l = D.meds.filter((m) => medState(m).low).length; return `${e} batches expiring/expired · ${l} items below reorder level`; } },
    ]);
  }

  /* ------------------------------------------------------------------ records */
  function tabRecords(pg, D) {
    const full = canSee();
    const P = pool();
    const H = (s) => V.healthOf(s);
    const allergic = P.filter((s) => s.allergies);
    const chronic = P.filter((s) => H(s).conds.length);
    const immDue = P.filter((s) => H(s).immDue.length);
    const unverified = P.filter((s) => !H(s).contactVerified);
    const plansDue = chronic.filter((s) => H(s).conds.some((c) => !c.reviewed));
    const done = V.kv('healthAck', {});
    V.ai.strip(pg.ai, [
      immDue.length && !done['imm|' + V.state.ui.school] ? { tone: 'info', text: `**${immDue.length} students** have a vaccine due — mostly the Td booster at 10 and 16 years. I can send each family a reminder with the nearest government centre (free under UIP) and a link to upload the card.`, action: { label: 'Send reminders', icon: 'send', run: () => { done['imm|' + V.state.ui.school] = { at: Date.now() }; V.save(); V.log(`Immunisation reminders sent to ${immDue.length} families`, { module: 'health' }); setTimeout(V.refresh, 900); return `${immDue.length} reminders sent (EN + HI)`; } } } : null,
      plansDue.length ? { tone: 'warn', text: `**${plansDue.length} care plans** (asthma, anaphylaxis and others) haven’t been reviewed with parents in the last 12 months. I’ve drafted each plan from the record — parents can sign on the app.`, action: { label: 'Send for signature', icon: 'file', run: () => { plansDue.forEach((s) => { const e = V.kv('healthEdits', {}); e[s.id] = Object.assign(e[s.id] || {}, { plansSent: Date.now() }); }); V.save(); V.log(`Sent ${plansDue.length} care plans to parents for review & e-signature`, { module: 'health' }); return `${plansDue.length} care plans sent — signatures tracked here`; } } } : null,
      unverified.length && !done['ver|' + V.state.ui.school] ? { tone: 'info', text: `${unverified.length} families haven’t confirmed their emergency numbers in over a year. A one-tap verification link usually gets 80% done in two days.`, action: { label: 'Send verification links', icon: 'phone', run: () => { done['ver|' + V.state.ui.school] = { at: Date.now() }; V.save(); V.log(`Emergency-contact verification sent to ${unverified.length} families`, { module: 'health' }); setTimeout(V.refresh, 900); return `${unverified.length} links sent`; } } } : null,
    ].filter(Boolean));
    const cats = ['Thinness', 'Healthy', 'Overweight', 'Obesity'];
    const ckd = P.filter((s) => ckDone(s));
    pg.body.innerHTML = `
      ${full ? '' : care.note('You can see blood group, allergies and emergency steps for every student — growth, screening and conditions stay with the nurse and principal.', 'lock')}
      ${V.ui.kpis([
        { label: 'Health records', value: P.length, sub: `${Math.round((ckd.length / (P.length || 1)) * 100)}% checked this year`, icon: 'file' },
        { label: 'Allergies on record', value: allergic.length, sub: `${allergic.filter((s) => s.allergies === 'Peanuts').length} anaphylaxis risk`, icon: 'alert' },
        { label: 'Care plans', value: chronic.length, sub: `${plansDue.length} due for review`, icon: 'heart-pulse' },
        { label: 'Immunisation up to date', value: P.length ? 1 - immDue.length / P.length : 1, fmt: 'pct', sub: `${immDue.length} due`, icon: 'shield-check' },
        { label: 'Contacts verified', value: P.length ? 1 - unverified.length / P.length : 1, fmt: 'pct', sub: 'within 12 months', icon: 'phone' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Students', sub: full ? 'Tap a row to open the record' : 'Allergies and blood group', flush: true, body: '<div id="hl-rt"></div>' })}
        <div class="stack">
          ${V.ui.panel({ title: 'Allergies', sub: 'On record', body: '<div id="hl-al"></div>' })}
          ${V.ui.panel({ title: 'BMI (checked students)', sub: full ? 'Age-adjusted bands' : 'Restricted', body: full ? '<div class="chart" id="hl-bmi"></div>' : `<p class="muted">${care.lock()}</p>` })}
        </div>
      </div>`;
    const rows = V.sortBy(P, (s) => V.gradeIndex(s.grade) * 1e4 + s.section.charCodeAt(0) * 100 + s.roll);
    V.ui.table(pg.body.querySelector('#hl-rt'), {
      rows, pageSize: 12, search: 'Search student or class…', searchKeys: ['name', (s) => care.cls(s), 'admNo'],
      filters: [
        { key: 'att', label: 'Everyone', options: [{ value: 'allergy', label: 'Has an allergy' }, ...(full ? [{ value: 'cond', label: 'Care plan' }, { value: 'bmi', label: 'BMI outside range' }, { value: 'vision', label: 'Vision referral' }, { value: 'imm', label: 'Vaccine due' }] : [])], test: (s, v) => (v === 'allergy' ? !!s.allergies : v === 'cond' ? H(s).conds.length > 0 : v === 'bmi' ? H(s).bmiCat !== 'Healthy' && ckDone(s) : v === 'vision' ? /refer/.test(H(s).vision) && ckDone(s) : H(s).immDue.length > 0) },
        { key: 'grade', label: 'All classes', options: V.GRADES.filter((g) => rows.some((s) => s.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []),
      ],
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (s) => V.ui.who(s.name, `${care.cls(s)} · ${s.admNo}${care.campus(s.schoolId)}`) },
        { key: 'blood', label: 'Blood', render: (s) => `<b style="font-weight:600">${s.blood}</b>` },
        { key: 'allergies', label: 'Allergy', render: (s) => (s.allergies ? care.chip(s.allergies === 'Asthma' ? 'Asthma' : s.allergies, s.allergies === 'Peanuts' ? 'bad' : 'warn') : '<span class="muted">None</span>') },
        { key: 'bmi', label: 'BMI', render: (s) => { if (!full) return care.lock(); const h = H(s); return ckDone(s) ? `<span class="num">${h.bmi}</span> ${h.bmiCat !== 'Healthy' ? V.ui.badge(h.bmiCat, h.bmiCat === 'Thinness' ? 'info' : 'warn', { dot: false }) : ''}` : '<span class="muted">Pending</span>'; } },
        { key: 'flags', label: 'Follow-up', render: (s) => { if (!full) return care.lock(); const h = H(s); const f = h.flags.filter(([k]) => ckDone(s) || k === 'Immunisation'); return f.length ? `<div class="care-chips">${f.slice(0, 2).map(([k]) => care.chip(k, 'warn')).join('')}${f.length > 2 ? care.chip('+' + (f.length - 2)) : ''}</div>` : '<span class="muted">—</span>'; } },
      ],
      onRow: (s) => V.openHealthRecord(s.id),
      empty: 'No students match',
    });
    const ac = V.countBy(allergic, (s) => s.allergies);
    V.chart.donut(pg.body.querySelector('#hl-al'), { items: ['Peanuts', 'Dust', 'Lactose', 'Asthma', 'Penicillin'].map((k, i) => ({ label: k, value: ac[k] || 0, color: ['var(--s8)', 'var(--s4)', 'var(--s1)', 'var(--s7)', 'var(--s5)'][i] })), size: 124, thickness: 16, center: { value: String(allergic.length), label: 'students' } });
    if (full) { const ck = ckd; V.chart.bar(pg.body.querySelector('#hl-bmi'), { labels: cats, series: [{ name: 'Students', values: cats.map((c) => ck.filter((s) => H(s).bmiCat === c).length), colors: ['var(--s1)', 'var(--s3)', 'var(--s4)', 'var(--s8)'] }], height: 190, ...care.axis(Math.max(...cats.map((c) => ck.filter((s) => H(s).bmiCat === c).length))) }); }
  }

  /* ------------------------------------------------------------------ check-ups */
  function tabCheckups(pg, D) {
    const full = canSee();
    const plan = V.kv('checkupPlan', {}); const doneOv = V.kv('checkupDone', {});
    const secs = D.sids.flatMap((sid) => V.sectionsOf(sid).map((x) => ({ sid, grade: x.grade, section: x.section, key: `${sid}|${x.grade}|${x.section}` })));
    const rows = secs.map((x) => {
      const st = V.studentsOf(x.sid, x.grade, x.section).filter((s) => s.status === 'Active');
      const dn = st.filter(ckDone);
      const fl = { vision: 0, bmi: 0, dental: 0, imm: 0 };
      dn.forEach((s) => { const h = V.healthOf(s); if (/refer/.test(h.vision)) fl.vision++; if (h.bmiCat !== 'Healthy') fl.bmi++; if (/Caries|scaling/.test(h.dental)) fl.dental++; if (h.immDue.length) fl.imm++; });
      return { id: x.key, ...x, cls: V.fmt.cls(x.grade, x.section), n: st.length, done: dn.length, pct: st.length ? dn.length / st.length : 0, fl, flagged: fl.vision + fl.bmi + fl.dental, plan: plan[x.key] || null, complete: !!doneOv[x.key] };
    });
    const tot = V.sum(rows, (r) => r.n), dn = V.sum(rows, (r) => r.done);
    const pending = rows.filter((r) => r.pct < 1 && !r.plan);
    const vis = V.sum(rows, (r) => r.fl.vision), bmi = V.sum(rows, (r) => r.fl.bmi), den = V.sum(rows, (r) => r.fl.dental);
    const acted = V.kv('healthAck', {});
    V.ai.strip(pg.ai, [
      pending.length ? { tone: 'info', text: `**${pending.length} sections** still have students to check. The visiting doctor can cover about **4 sections a day** — I can slot them over the next ${Math.ceil(pending.length / 4)} school days, avoiding pre-board mornings.`, action: { label: 'Auto-schedule', icon: 'calendar', run: () => { let d = 1; pending.forEach((r, i) => { if (i && i % 4 === 0) d++; let day = care.workday(V.addDays(V.today, d)); plan[r.key] = V.iso(day); }); V.save(); V.log(`Scheduled check-ups for ${pending.length} sections`, { module: 'health' }); setTimeout(V.refresh, 900); return `${pending.length} sections scheduled · class teachers notified`; } } } : null,
      vis && !acted['vis|' + D.sids.join()] ? { tone: 'warn', text: `**${vis} students** screened at 6/12 or worse. Children rarely say they can’t see the board — I can print referral letters for an eye test and move them to front rows meanwhile.`, action: { label: 'Referral letters + seating', icon: 'eye', run: () => { acted['vis|' + D.sids.join()] = { at: Date.now() }; V.save(); V.log(`Vision referral letters generated for ${vis} students; class teachers asked to seat them in front`, { module: 'health' }); setTimeout(V.refresh, 900); return `${vis} letters ready on the parent app · seating note sent`; } } } : null,
      bmi && !acted['bmi|' + D.sids.join()] ? { tone: 'info', text: `${bmi} checked students are outside the healthy BMI range for their age. A whole-class approach works better than singling anyone out — a 10-minute active break and a fruit-first tiffin week.`, action: { label: 'Start the 6-week plan', icon: 'activity', run: () => { acted['bmi|' + D.sids.join()] = { at: Date.now() }; V.save(); V.log('Started a 6-week whole-class active-break and fruit-first tiffin plan', { module: 'health' }); return 'Plan shared with class teachers and the PE department'; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Campaign progress', value: tot ? dn / tot : 0, fmt: 'pct', sub: `${V.fmt.num(dn)} of ${V.fmt.num(tot)} students`, icon: 'clipboard-check' },
        { label: 'Sections complete', value: rows.filter((r) => r.pct >= 1).length, sub: `of ${rows.length}`, icon: 'check-circle' },
        { label: 'Vision referrals', value: vis, sub: '6/12 or worse · eye test', icon: 'eye' },
        { label: 'BMI outside range', value: bmi, sub: dn ? `${((bmi / dn) * 100).toFixed(0)}% of checked · age-adjusted` : 'age-adjusted', icon: 'scale' },
        { label: 'Dental follow-up', value: den, sub: 'caries or gum care', icon: 'smile' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Annual check-up 2026–27', sub: V.isGroup() ? 'Progress by campus' : 'Progress by class · doctor, nurse and dental camp', body: '<div class="chart" id="hl-ckc"></div>' })}
        ${V.ui.panel({ title: 'What the check-ups found', sub: 'Students needing follow-up', body: '<div id="hl-ckf"></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Sections', sub: 'Schedule the doctor’s visit, or mark a section complete', flush: true, body: '<div id="hl-ckt"></div>' })}</div>`;
    if (V.isGroup()) V.chart.hbar(pg.body.querySelector('#hl-ckc'), { items: V.schools().map((sc, i) => { const rs = rows.filter((r) => r.sid === sc.id); const a = V.sum(rs, (r) => r.done), b = V.sum(rs, (r) => r.n); return { label: sc.short, sub: `${V.fmt.num(a)} of ${V.fmt.num(b)}`, value: b ? (a / b) * 100 : 0, display: `${Math.round((a / (b || 1)) * 100)}%`, color: V.chart.color(i) }; }), max: 100 });
    else { const gr = V.school().grades; V.chart.bar(pg.body.querySelector('#hl-ckc'), { labels: gr.map((g) => (/^\d/.test(g) ? g : g.slice(0, 3))), series: [{ name: 'Checked', color: 'var(--s3)', values: gr.map((g) => V.sum(rows.filter((r) => r.grade === g), (r) => r.done)) }, { name: 'Pending', color: 'var(--panel-3)', values: gr.map((g) => V.sum(rows.filter((r) => r.grade === g), (r) => r.n - r.done)) }], stacked: true, height: 236 }); }
    V.chart.hbar(pg.body.querySelector('#hl-ckf'), { items: [['Dental', den, 'var(--s4)'], ['BMI outside range', bmi, 'var(--s5)'], ['Vision referral', vis, 'var(--s1)'], ['Vaccine due', V.sum(rows, (r) => r.fl.imm), 'var(--s7)']].map(([l, v, c]) => ({ label: l, value: v, color: c, display: `${v} · ${((v / (dn || 1)) * 100).toFixed(1)}%` })) });
    V.ui.table(pg.body.querySelector('#hl-ckt'), {
      rows: V.sortBy(rows, (r) => r.pct), pageSize: 10, search: 'Search class…', searchKeys: ['cls'],
      filters: [{ key: 'st', label: 'All sections', options: ['Not started', 'In progress', 'Complete'], test: (r, v) => (v === 'Complete' ? r.pct >= 1 : v === 'Not started' ? r.done === 0 : r.done > 0 && r.pct < 1) }, ...(V.isGroup() ? [{ key: 'sid', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'cls', label: 'Class', sort: (r) => V.gradeIndex(r.grade) * 10 + r.section.charCodeAt(0), render: (r) => `<b style="font-weight:600">${r.cls}</b>${V.isGroup() ? `<div class="muted" style="font-size:12px">${V.schoolOf(r.sid).short}</div>` : ''}` },
        { key: 'pct', label: 'Progress', sort: true, render: (r) => `<div class="row gap-s">${V.ui.progress(r.pct, { w: 90, tone: r.pct >= 1 ? 'good' : r.pct > 0.5 ? '' : 'warn' })}<span class="num muted" style="font-size:12.5px">${r.done}/${r.n}</span></div>` },
        { key: 'fl', label: 'Flags', render: (r) => (full ? (r.flagged || r.fl.imm ? `<div class="care-chips">${[['Vision', r.fl.vision], ['BMI', r.fl.bmi], ['Dental', r.fl.dental], ['Vaccine', r.fl.imm]].filter((x) => x[1]).map(([k, n]) => care.chip(`${k} ${n}`, k === 'Vision' ? 'info' : 'warn')).join('')}</div>` : '<span class="muted">None</span>') : care.lock()) },
        { key: 'plan', label: 'Doctor’s visit', render: (r) => (r.pct >= 1 ? V.ui.badge('Complete', 'good') : r.plan ? V.ui.badge(V.fmt.date(r.plan, 'day'), 'info', { dot: false }) : '<span class="muted">Not scheduled</span>') },
        { key: 'x', label: '', align: 'r', w0: true, render: (r) => (r.pct >= 1 ? (r.flagged ? V.ui.btn('Notify parents', { kind: 'ghost', size: 'xs', icon: 'send', attrs: 'data-ract="notify"' }) : '') : `<div class="row gap-s" style="justify-content:flex-end">${r.plan ? '' : V.ui.btn('Schedule', { kind: 'soft', size: 'xs', icon: 'calendar', attrs: 'data-ract="sched"' })}${V.ui.btn('Mark done', { kind: 'ghost', size: 'xs', icon: 'check', attrs: 'data-ract="done"' })}</div>`) },
      ],
      actions: {
        sched: (r) => { const d = care.workday(V.addDays(V.today, 1 + (V.hash(r.key) % 5))); plan[r.key] = V.iso(d); V.save(); V.log(`Check-up scheduled for ${r.cls} on ${V.fmt.date(d, 'day')}`, { module: 'health', schoolId: r.sid }); V.toast(`${r.cls} booked for ${V.fmt.date(d, 'day')} — class teacher and parents told`, { tone: 'good' }); V.refresh(); },
        done: (r) => { doneOv[r.key] = Date.now(); V.save(); V.log(`Check-up marked complete for ${r.cls}`, { module: 'health', schoolId: r.sid }); V.toast(`${r.cls} marked complete — results added to each record`, { tone: 'good' }); V.refresh(); },
        notify: (r) => { V.log(`Check-up follow-up notes sent to ${r.flagged} families in ${r.cls}`, { module: 'health', schoolId: r.sid }); V.toast(`${r.flagged} families sent a private follow-up note`, { tone: 'good' }); },
      },
      empty: 'No sections match',
    });
  }

  /* ------------------------------------------------------------------ medicines */
  function tabMeds(pg, D) {
    const meds = D.meds;
    const S = new Map(meds.map((m) => [m.id, medState(m)]));
    const low = meds.filter((m) => S.get(m.id).low && !m.onOrder);
    const expiring = meds.filter((m) => S.get(m.id).expiring);
    const expired = meds.filter((m) => S.get(m.id).expired);
    const value = V.sum(meds, (m) => m.stock * m.cost);
    const fev = (a, b) => D.vis14.filter((v) => v.sym === 'fever' && v.at >= V.addDays(V.today, -a).getTime() && v.at < V.addDays(V.today, -b).getTime()).length;
    const f1 = fev(6, -1), f0 = fev(13, 6);
    V.ai.strip(pg.ai, [
      low.length ? { tone: 'warn', text: `**${low.length} item${low.length > 1 ? 's are' : ' is'}** at or below reorder level (${low.slice(0, 3).map((m) => m.name.split(' ')[0]).join(', ')}${low.length > 3 ? '…' : ''}). Orders under ₹5,000 go through automatically; larger ones go to the principal for approval.`, action: { label: 'Reorder now', icon: 'package', run: () => { const r = reorder(low); setTimeout(V.refresh, 900); return `${r.auto} restocked automatically · ${r.po} on a purchase order (${V.fmt.inr(r.total)})`; } } } : null,
      expired.length ? { tone: 'bad', text: `**${expired.length} batch${expired.length > 1 ? 'es have' : ' has'} expired** (${expired.map((m) => m.name).slice(0, 2).join(', ')}). Move them to quarantine and log the disposal — inspectors check this register.`, action: { label: 'Quarantine & log', icon: 'trash', run: () => { expired.forEach((m) => { m.disposed = { qty: m.stock, at: Date.now() }; m.stock = 0; m.expiry = V.iso(V.addDays(V.today, 540)); m.batch = m.batch.slice(0, 5) + 'N' + m.batch.slice(6); }); V.save(); V.log(`Quarantined and logged disposal of ${expired.length} expired batch(es)`, { module: 'health' }); setTimeout(V.refresh, 900); return `${expired.length} batch(es) quarantined · disposal register updated · fresh stock on order`; } } } : null,
      f1 > f0 * 1.2 && f1 >= 4 ? { tone: 'info', text: `Fever visits are up **${Math.round(((f1 - f0) / (f0 || 1)) * 100)}%** this week (${f1} vs ${f0}). At this rate paracetamol stock covers about ${Math.max(4, Math.round(V.avg(meds.filter((m) => m.name.startsWith('Paracetamol 500')), (m) => S.get(m.id).cover)))} days — worth a buffer before the weekend.`, action: { label: 'Add a 2-week buffer', icon: 'plus', run: () => { const p = meds.filter((m) => m.name.startsWith('Paracetamol')); p.forEach((m) => { m.stock += Math.round(m.used30 / 2); }); V.save(); V.log('Added a two-week paracetamol buffer (fever trend)', { module: 'health' }); setTimeout(V.refresh, 900); return 'Buffer added — auto-approved under ₹5,000'; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Batches in stock', value: meds.filter((m) => m.stock > 0).length, sub: `${new Set(meds.map((m) => m.name)).size} medicines${V.isGroup() ? ` · ${D.sids.length} campuses` : ''}`, icon: 'package' },
        { label: 'Below reorder level', value: meds.filter((m) => S.get(m.id).low).length, sub: `${meds.filter((m) => m.onOrder).length} on order`, icon: 'alert' },
        { label: 'Expiring · 30 days', value: expiring.length, sub: `${expired.length} expired`, icon: 'clock' },
        { label: 'Stock value', value: value, fmt: 'inrc', sub: 'at purchase price', icon: 'rupee' },
        { label: 'Emergency kits', value: meds.filter((m) => m.sched === 'Emergency' && m.stock > 0).length, sub: 'auto-injectors & inhalers', icon: 'siren' },
      ])}
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Days of cover', sub: 'Lowest first, at the current rate of use', body: '<div id="hl-cov"></div>' })}
        ${V.ui.panel({ title: 'Expiring soon', sub: `${expired.length} expired · ${expiring.length} within 30 days`, flush: true, body: expiring.length + expired.length ? `<div class="list">${V.sortBy([...expired, ...expiring], (m) => m.expiry).slice(0, 7).map((m) => `<div class="li"><span class="ico ${S.get(m.id).expired ? 'bad' : 'warn'}">${V.icon('clock', 15)}</span><div class="t"><b>${V.esc(m.name)}</b><small>Batch ${V.esc(m.batch)} · ${m.stock} ${m.unit}${care.campus(m.schoolId)}</small></div>${V.ui.badge(S.get(m.id).expired ? 'Expired' : `${S.get(m.id).exp} days`, S.get(m.id).expired ? 'bad' : 'warn', { dot: false })}</div>`).join('')}</div>${expired.length + expiring.length > 7 ? `<div class="care-mini" style="padding:12px 20px 16px">+${expired.length + expiring.length - 7} more — filter the register by status</div>` : ''}` : V.ui.empty('Nothing expiring in 30 days', 'check-circle') })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Stock register', sub: 'Batch-wise · generic names', flush: true, right: V.ui.btn('Add stock', { kind: 'soft', size: 'sm', icon: 'plus', act: 'hl-addmed' }), body: '<div id="hl-mt"></div>' })}</div>
      </div>`;
    const tbl = V.ui.table(pg.body.querySelector('#hl-mt'), {
      rows: V.sortBy(meds, (m) => { const x = S.get(m.id); return (x.expired ? 0 : x.low ? 1 : x.expiring ? 2 : 3) * 1000 + Math.min(999, x.cover); }), pageSize: 11, search: 'Search medicine or batch…', searchKeys: ['name', 'batch'], selectable: true,
      filters: [{ key: 'sched', label: 'All types', options: ['OTC', 'Rx', 'Emergency', 'Consumable'] }, { key: 'st', label: 'Any status', options: ['Below reorder', 'Expiring', 'Expired', 'On order'], test: (m, v) => { const x = S.get(m.id); return v === 'Below reorder' ? x.low : v === 'Expiring' ? x.expiring : v === 'Expired' ? x.expired : !!m.onOrder; } }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'name', label: 'Medicine', sort: true, render: (m) => `<b style="font-weight:560">${V.esc(m.name)}</b><div class="muted" style="font-size:12px">${m.form} · ${m.sched}${care.campus(m.schoolId)}</div>` },
        { key: 'batch', label: 'Batch · expiry', render: (m) => { const x = S.get(m.id); return `<span class="ink2">${V.esc(m.batch)}</span><div style="font-size:12px;${x.expired ? 'color:var(--bad)' : x.expiring ? 'color:var(--warn)' : ''}" class="${x.expired || x.expiring ? '' : 'muted'}">${V.fmt.date(m.expiry)}</div>`; } },
        { key: 'stock', label: 'Stock', sort: (m) => m.stock / (m.reorder || 1), render: (m) => `<div class="row gap-s">${V.ui.progress(Math.min(1, m.stock / (m.reorder * 3)), { w: 64, tone: m.stock <= m.reorder ? 'bad' : m.stock <= m.reorder * 1.5 ? 'warn' : 'good' })}<span class="num" style="font-size:12.5px">${m.stock} <span class="muted">${m.unit}</span></span></div>` },
        { key: 'used30', label: 'Used · 30 d', sort: true, align: 'r', render: (m) => `<span class="num">${m.used30}</span>` },
        { key: 'st', label: 'Status', render: (m) => { const x = S.get(m.id); return m.onOrder ? V.ui.badge('On order', 'info') : x.expired ? V.ui.badge('Expired', 'bad') : x.low ? V.ui.badge('Reorder', 'warn') : x.expiring ? V.ui.badge('Expiring', 'warn') : V.ui.badge('OK', 'good'); } },
        { key: 'x', label: '', align: 'r', w0: true, render: (m) => (S.get(m.id).expired ? V.ui.btn('Dispose', { kind: 'ghost', size: 'xs', icon: 'trash', attrs: 'data-ract="dispose"' }) : m.onOrder ? '' : V.ui.btn('Reorder', { kind: 'soft', size: 'xs', icon: 'package', attrs: 'data-ract="reorder"' })) },
      ],
      actions: {
        reorder: (m) => { const r = reorder([m]); V.toast(r.auto ? `**${m.name}** restocked — auto-approved (under ₹5,000)` : `Purchase order raised for **${m.name}** — waiting for approval`, { tone: 'good' }); V.refresh(); },
        dispose: async (m) => { if (!(await V.ui.confirm({ title: `Dispose of ${m.name}?`, text: `Batch ${m.batch} · ${m.stock} ${m.unit} — moved to quarantine and logged in the disposal register.`, yes: 'Dispose' }))) return; m.disposed = { qty: m.stock, at: Date.now() }; m.stock = 0; m.expiry = V.iso(V.addDays(V.today, 540)); V.save(); V.log(`Disposed of expired ${m.name} (batch ${m.batch})`, { module: 'health', schoolId: m.schoolId }); V.toast('Disposed and logged — add fresh stock when it arrives', { tone: 'good' }); V.refresh(); },
      },
      bulk: [{ label: 'Reorder selected', icon: 'package', run: (rs) => { const r = reorder(rs); V.toast(`${r.auto} restocked · ${r.po} on a purchase order`, { tone: 'good' }); V.refresh(); } }],
      empty: 'No medicines match',
    });
    if (!V.isGroup() && low.length) tbl.setFilter('st', '');
    V.chart.hbar(pg.body.querySelector('#hl-cov'), { items: V.sortBy(meds.filter((m) => m.used30 > 1 && !S.get(m.id).expired), (m) => S.get(m.id).cover).slice(0, 7).map((m) => { const c = S.get(m.id).cover; return { label: m.name.replace(/ \d.*$/, ''), sub: V.isGroup() ? V.schoolOf(m.schoolId).short : `${m.stock} ${m.unit}`, value: Math.min(c, 120), display: `${c} days`, color: c < 21 ? 'var(--s8)' : c < 45 ? 'var(--s4)' : 'var(--s3)' }; }), max: 120 });
    V.bind(D.root, { 'hl-addmed': () => medForm() });
  }
  function medForm() {
    const sid = V.activeSchoolId();
    care.form({
      title: 'Add medicine stock', sub: `${V.schoolOf(sid).short} infirmary · batch and expiry are required by the inspection register`,
      voiceSample: 'Cetirizine 10 mg tablets, batch CTZ2611, expiry June 2027, 300 tablets, reorder at 100, 2 rupees each',
      fields: [
        { key: 'name', label: 'Medicine (generic name)', required: true, span: 2, placeholder: 'e.g. Paracetamol 500 mg', aliases: ['medicine', 'name'] },
        { key: 'form', label: 'Form', type: 'select', options: FORMS, value: 'Tablet', aliases: ['form'] },
        { key: 'sched', label: 'Type', type: 'select', options: ['OTC', 'Rx', 'Emergency', 'Consumable'], value: 'OTC' },
        { key: 'batch', label: 'Batch no.', required: true, aliases: ['batch'] },
        { key: 'expiry', label: 'Expiry', type: 'date', required: true, aliases: ['expiry', 'expires'] },
        { key: 'stock', label: 'Quantity', type: 'number', required: true, aliases: ['quantity', 'qty'] },
        { key: 'reorder', label: 'Reorder level', type: 'number', value: 20, aliases: ['reorder', 'reorder at'] },
        { key: 'cost', label: 'Unit cost (₹)', type: 'number', step: 0.1, aliases: ['cost', 'rate', 'each'] },
      ],
      submitLabel: 'Add to register', submitIcon: 'package',
      onSubmit: (v) => {
        const ex = V.db.find('medicines', (m) => m.schoolId === sid && m.name.toLowerCase() === v.name.toLowerCase());
        if (ex) { ex.stock += +v.stock; ex.batch = v.batch; ex.expiry = v.expiry; ex.onOrder = null; if (v.cost) ex.cost = +v.cost; V.save(); }
        else V.db.add('medicines', { schoolId: sid, name: v.name, form: v.form, sched: v.sched, unit: v.form === 'Tablet' ? 'tablets' : 'units', cost: +v.cost || 1, reorder: +v.reorder || 10, stock: +v.stock, used30: 0, batch: v.batch, expiry: v.expiry });
        V.log(`Stock added — ${v.name} ×${v.stock} (batch ${v.batch}, exp ${V.fmt.date(v.expiry)})`, { module: 'health', schoolId: sid });
        V.toast(`${ex ? 'Restocked' : 'Added'} **${v.name}** · ${v.stock} units`, { tone: 'good' }); V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const o = {};
      const nm = text.split(',')[0].replace(/\b(tablets?|syrup|cream|gel|drops|inhaler|sachets?)\b/i, '').trim(); if (nm && !/^(add|batch)/i.test(nm)) o.name = nm.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bMg\b/g, 'mg').replace(/\bMl\b/g, 'ml');
      const fm = FORMS.find((f) => t.includes(f.toLowerCase())); if (fm) o.form = fm;
      const b = text.match(/batch\s*(?:no\.?|number)?\s*([a-z0-9-]{4,})/i); if (b) o.batch = b[1].toUpperCase();
      const e = t.match(/expir\w*\s*(?:on|in)?\s*([a-z]{3,9})\s+(\d{4})/); if (e) { const mi = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(e[1].slice(0, 3)); if (mi >= 0) o.expiry = V.iso(new Date(+e[2], mi + 1, 0)); }
      const q = t.match(/(\d+)\s*(tablets?|strips?|bottles?|units?|sachets?|tubes?|pcs|pieces|vials?|packs?|rolls?|pens?|inhalers?)/); if (q) o.stock = +q[1];
      const ro = t.match(/reorder\s*(?:at|level)?\s*(\d+)/); if (ro) o.reorder = +ro[1];
      const c = t.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|₹)\s*(?:each|per)?/) || t.match(/₹\s*(\d+(?:\.\d+)?)/); if (c) o.cost = +c[1];
      if (/emergency|auto.?injector|adrenaline/.test(t)) o.sched = 'Emergency'; else if (/prescription|\brx\b/.test(t)) o.sched = 'Rx';
      return o;
    });
  }

  /* ------------------------------------------------------------------ AI alerts */
  function advisory(wx) {
    const worst = V.sortBy(wx, (w) => -w.aqi)[0]; const bad = worst.aqi > 300; const at = V.schoolOf(worst.sid).short;
    return {
      en: V.md(bad ? `Dear parents, air quality around ${at} is **very poor today (AQI ${worst.aqi})**. Outdoor PE and assembly have moved indoors. If your child has asthma, please send their inhaler and a well-fitting mask; keep windows closed in the early morning. Mornings are cold (${worst.min}°C) — a warm layer helps.` : `Dear parents, mornings are cold this week (${worst.min}°C). Please send a warm layer and a water bottle. Air quality is ${AQI_BAND(worst.aqi)[0].toLowerCase()} (AQI ${worst.aqi}); outdoor activities continue as usual.`),
      hi: bad ? `प्रिय अभिभावक, आज ${at} में हवा की गुणवत्ता <b>बहुत खराब (AQI ${worst.aqi})</b> है। आउटडोर पीई और प्रार्थना सभा अंदर होंगी। अगर बच्चे को अस्थमा है तो इनहेलर और अच्छा मास्क ज़रूर भेजें। सुबह ठंड है (${worst.min}°C) — गर्म कपड़े पहनाएँ।` : `प्रिय अभिभावक, इस हफ़्ते सुबह ठंड है (${worst.min}°C)। कृपया गर्म कपड़े और पानी की बोतल भेजें। हवा की गुणवत्ता ${AQI_BAND(worst.aqi)[0] === 'Moderate' ? 'मध्यम' : 'ठीक'} है।`,
    };
  }
  const advSend = () => `${V.ui.btn('Send to parents', { kind: 'primary', size: 'sm', icon: 'send', act: 'hl-adv-send' })}<span class="muted" style="font-size:12.5px">Each family gets their preferred language</span>`;
  function tabAlerts(pg, D) {
    const full = canSee();
    const { cl, ack, sids } = D;
    const wx = sids.map((sid) => ({ sid, ...weatherOf(sid) }));
    const nut = V.db.scope('students', (s) => s.status === 'Active' && s.allergies === 'Peanuts');
    const checks = V.kv('anaChecks', {});
    const menu = CANTEEN_NUT[V.today.getDay() % CANTEEN_NUT.length];
    const nutMenu = /nut|groundnut|chikki/i.test(menu);
    const nutAck = ack['nut|' + V.iso(V.today) + '|' + sids.join()];
    const open = cl.filter((g) => !ack[g.key]);
    V.ai.strip(pg.ai, [
      ...open.slice(0, 2).map((g) => ({ tone: 'bad', text: clusterAdvice(g), action: { label: ACT[g.kind], icon: 'shield-check', run: () => { const r = actOnCluster(g); setTimeout(V.refresh, 900); return r; } } })),
      nutMenu && nut.length && !nutAck ? { tone: 'warn', text: `Today’s canteen menu has **${menu.toLowerCase()}**, and **${nut.length} students** ${V.isGroup() ? 'across campuses ' : ''}have a peanut allergy. I can ask the canteen to keep a separate peanut-free batch and alert those class teachers.`, action: { label: 'Peanut-free batch', icon: 'utensils', run: () => { ack['nut|' + V.iso(V.today) + '|' + sids.join()] = { at: Date.now() }; V.save(); V.log(`Canteen asked for a peanut-free batch (${menu}); ${nut.length} class teachers alerted`, { module: 'health' }); setTimeout(V.refresh, 900); return `Canteen confirmed · ${nut.length} class teachers alerted`; } } } : null,
    ].filter(Boolean).slice(0, 3));
    const wxSeason = wx[0] ? wx[0].season : 'aqi';
    const adv0 = advisory(wx);
    pg.body.innerHTML = `
      ${V.ui.panel({ title: 'Possible outbreaks', sub: '3+ students with similar symptoms in the same class, bus or hostel house within 5 days', flush: true, body: cl.length ? `<div class="list hl-clu">${cl.map((g) => `<div class="li"><span class="ico ${ack[g.key] ? 'good' : 'bad'}">${V.icon(g.kind === 'route' ? 'bus' : g.kind === 'house' ? 'bed' : 'users', 16)}</span><div class="t"><b>${V.esc(g.label)} · ${V.esc(V.schoolOf(g.sid).short)} — ${g.n} cases of ${SYN[g.sym]}</b><small>${V.md(clusterAdvice(g).replace(/^\*\*.+?\*\*[^.]*\.\s*/, ''))}</small><small class="mt-s">${full ? [...g.ids].map((id) => (stu(id) || {}).name).filter(Boolean).join(', ') : `${g.n} students · names restricted`} · first ${V.fmt.dt(g.first)}, latest ${V.fmt.dt(g.last)}</small></div>${ack[g.key] ? V.ui.badge(`${ack[g.key].what} · ${V.fmt.rel(ack[g.key].at)}`, 'good') : V.ui.btn(ACT[g.kind].split(' & ')[0], { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'hl-clu', id: g.key })}</div>`).join('')}</div>` : V.ui.empty('No clusters in the last 5 days', 'check-circle') })}
      ${wx.length === 1 ? `<div class="grid g2 mt">
        ${V.ui.panel({ title: wxSeason === 'heat' ? 'Heat advisory' : 'Air quality & weather', sub: `This morning, ${V.fmt.date(V.today, 'day')} · outdoor PE moves indoors when AQI is above 300 or the heat index above 40°C`, body: `<div class="hl-wx">${wx.map((w) => { const [band, tone] = AQI_BAND(w.aqi); const done = ack[`aqi|${w.sid}|${V.iso(V.today)}`]; return `<div><span class="t">${V.esc(V.schoolOf(w.sid).short)}</span><b style="color:var(--${tone === 'warn' ? 'warn' : tone})">${w.aqi}</b><small>AQI · ${band} · ${w.min}–${w.max}°C</small><small>${asthmatics(w.sid).length} students with asthma</small><div class="mt-s">${w.aqi > 300 ? (done ? V.ui.badge('PE moved indoors', 'good') : V.ui.btn('Move PE indoors', { kind: 'soft', size: 'xs', icon: 'home', act: 'hl-aqi', id: w.sid })) : V.ui.badge('Outdoor PE OK', 'good')}</div></div>`; }).join('')}</div>` })}
        ${V.ui.panel({ title: 'Heat-wave protocol', sub: 'Switches on automatically from April when the forecast crosses 40°C', right: V.ui.btn('Preview', { kind: 'ghost', size: 'sm', icon: 'sun', act: 'hl-heat' }), body: '<div id="hl-heatb"><ol class="care-steps"><li><b>Timings</b> — assembly indoors; no outdoor PE 10:30 am – 3:30 pm.</li><li><b>Water bells</b> every 40 minutes; ORS in every classroom.</li><li><b>Buses</b> pre-cooled; no child waits in the sun at stops.</li><li><b>Watch list</b> — children with asthma, heart conditions or recent fever.</li></ol></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Parent advisory', sub: 'Drafted from today’s readings · English and Hindi', right: V.ui.btn('Redraft', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'hl-adv' }), body: `<div class="hl-two"><div class="care-box" id="hl-adv-en">${adv0.en}</div><div class="care-box" id="hl-adv-hi">${adv0.hi}</div></div><div class="row gap-s mt-s" id="hl-adv-a">${advSend()}</div>` })}</div>` : `<div class="mt">${V.ui.panel({ title: wxSeason === 'heat' ? 'Heat advisory' : 'Air quality & weather', sub: `This morning, ${V.fmt.date(V.today, 'day')} · outdoor PE moves indoors when AQI is above 300 or the heat index above 40°C`, body: `<div class="hl-wx">${wx.map((w) => { const [band, tone] = AQI_BAND(w.aqi); const done = ack[`aqi|${w.sid}|${V.iso(V.today)}`]; return `<div><span class="t">${V.esc(V.schoolOf(w.sid).short)}</span><b style="color:var(--${tone === 'warn' ? 'warn' : tone})">${w.aqi}</b><small>AQI · ${band} · ${w.min}–${w.max}°C</small><small>${asthmatics(w.sid).length} students with asthma</small><div class="mt-s">${w.aqi > 300 ? (done ? V.ui.badge('PE moved indoors', 'good') : V.ui.btn('Move PE indoors', { kind: 'soft', size: 'xs', icon: 'home', act: 'hl-aqi', id: w.sid })) : V.ui.badge('Outdoor PE OK', 'good')}</div></div>`; }).join('')}</div>` })}</div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Parent advisory', sub: 'Drafted from today’s readings · English and Hindi', right: V.ui.btn('Redraft', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'hl-adv' }), body: `<div class="hl-two"><div class="care-box" id="hl-adv-en">${adv0.en}</div><div class="care-box" id="hl-adv-hi">${adv0.hi}</div></div><div class="row gap-s mt-s" id="hl-adv-a">${advSend()}</div>` })}
        ${V.ui.panel({ title: 'Heat-wave protocol', sub: 'Switches on automatically from April when the forecast crosses 40°C', right: V.ui.btn('Preview', { kind: 'ghost', size: 'sm', icon: 'sun', act: 'hl-heat' }), body: '<div id="hl-heatb"><ol class="care-steps"><li><b>Timings</b> — assembly indoors; no outdoor PE 10:30 am – 3:30 pm.</li><li><b>Water bells</b> every 40 minutes; ORS in every classroom.</li><li><b>Buses</b> pre-cooled; no child waits in the sun at stops.</li><li><b>Watch list</b> — children with asthma, heart conditions or recent fever.</li></ol></div>' })}
      </div>`}
      <div class="mt">${V.ui.panel({ title: 'Anaphylaxis risk — canteen & mess list', sub: `Students with a peanut allergy · today’s canteen: ${V.esc(menu)}`, flush: true, right: `${V.ui.btn('Print canteen cards', { kind: 'soft', size: 'sm', icon: 'printer', act: 'hl-cards' })}`, body: '<div id="hl-ana"></div>' })}</div>`;
    V.ui.table(pg.body.querySelector('#hl-ana'), {
      rows: V.sortBy(nut, (s) => V.gradeIndex(s.grade) * 10 + s.section.charCodeAt(0)), pageSize: 8, search: 'Search student or class…', searchKeys: ['name', (s) => care.cls(s)],
      filters: V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [],
      columns: [
        { key: 'name', label: 'Student', render: (s) => V.ui.who(s.name, `${care.cls(s)}${s.boarder ? ' · boarder' : ''}${care.campus(s.schoolId)}`) },
        { key: 'a', label: 'Allergy', render: () => care.chip('Peanuts · anaphylaxis', 'bad') },
        { key: 'kit', label: 'Auto-injector', render: (s) => `<span class="ink2">Infirmary${s.boarder ? ' + house warden' : ' + class teacher on trips'}</span>` },
        { key: 'ct', label: 'Class teacher', render: (s) => `<span class="ink2">${V.esc((V.classTeacher(s.schoolId, s.grade, s.section) || {}).name || '—')}</span>` },
        { key: 'chk', label: 'Kit checked', render: (s) => (checks[s.id] ? `<span class="row gap-s ink2" style="font-size:12.5px">${V.icon('check', 14)}${V.fmt.rel(checks[s.id])}</span>` : V.ui.btn('Confirm check', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="chk"' })) },
      ],
      actions: { chk: (s, el, api) => { checks[s.id] = Date.now(); V.save(); V.log(`Adrenaline auto-injector checked (in date) for ${s.name}`, { module: 'health', schoolId: s.schoolId }); V.toast(`Kit checked for **${s.name}** — in date, next check in 30 days`, { tone: 'good' }); api.refresh(); } },
      onRow: (s) => V.openHealthRecord(s.id),
      empty: 'No students with a peanut allergy in this scope',
    });
    V.bind(D.root, {
      'hl-clu': (el) => { const g = cl.find((x) => x.key === el.dataset.id); if (!g) return; const r = actOnCluster(g); V.toast(r, { tone: 'ai' }); V.refresh(); },
      'hl-aqi': (el) => { const w = wx.find((x) => x.sid === el.dataset.id); ack[`aqi|${w.sid}|${V.iso(V.today)}`] = { at: Date.now() }; V.save(); V.log(`Outdoor PE and assembly moved indoors (AQI ${w.aqi})`, { module: 'health', schoolId: w.sid }); V.toast(`PE moved indoors at ${V.schoolOf(w.sid).short} — teachers informed`, { tone: 'good' }); V.refresh(); },
      'hl-cards': () => { if (!nut.length) return V.toast('No peanut-allergy students in this scope', { tone: 'warn' }); printCard(nut); },
      'hl-heat': async () => { const el = pg.body.querySelector('#hl-heatb'); el.innerHTML = care.shimmer; await V.ai.think(500, 900); V.ai.typewrite(el, '<ol class="care-steps"><li><b>Trigger</b> — forecast of 40°C+ or a heat index above 41°C for the next day; the protocol turns on at 6 pm and parents get a note.</li><li><b>School day</b> — assembly indoors, outdoor PE paused 10:30 am – 3:30 pm, water bells every 40 minutes, ORS in every classroom.</li><li><b>Transport</b> — buses pre-cooled 15 minutes before departure; stops shaded or moved; attendants carry water.</li><li><b>Watch list</b> — nurse checks children with asthma, heart conditions or a fever in the last week at 11 am.</li><li><b>Parents (EN + हिन्दी)</b> — “Please send a full water bottle, a cap and light cotton clothes. / कृपया पानी की भरी बोतल, टोपी और हल्के सूती कपड़े भेजें।”</li></ol>'); V.log('Previewed the heat-wave protocol', { module: 'health' }); },
      'hl-adv': async () => {
        const en = pg.body.querySelector('#hl-adv-en'), hi = pg.body.querySelector('#hl-adv-hi'); en.innerHTML = hi.innerHTML = care.shimmer;
        await V.ai.think(600, 1000);
        const d = advisory(wx);
        await V.ai.typewrite(en, d.en);
        await V.ai.typewrite(hi, d.hi);
        pg.body.querySelector('#hl-adv-a').innerHTML = advSend();
        V.log('Parent advisory redrafted from today’s readings (EN + HI)', { module: 'health' });
      },
      'hl-adv-send': () => { const n = V.db.scope('students', (s) => s.status === 'Active').length; V.log(`Weather & air-quality advisory sent to ${n} families (EN + HI)`, { module: 'health' }); V.notify({ title: 'Parent advisory sent', text: `Air quality & cold · ${V.fmt.num(n)} families`, tone: 'good', icon: 'send', href: 'health/alerts' }); V.toast(`Advisory sent to ${V.fmt.num(n)} families`, { tone: 'good' }); pg.body.querySelector('#hl-adv-a').innerHTML = V.ui.badge('Sent just now', 'good'); },
    });
  }

  /* ================================================================== intents */
  const scopeName = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  V.ai.intent({ id: 'health-allergy', priority: 79,
    match: (t) => (/\b(allerg\w*|anaphyla\w*|epi ?pen|auto.?injector)\b|एलर्जी/.test(t) ? true : null),
    run: (_, t) => {
      const al = ALLERGENS.find(([, re]) => re.test(t)); const c = V.ai.parseClass(t);
      let list = V.db.scope('students', (s) => s.status === 'Active' && (al ? s.allergies === al[0] : !!s.allergies) && (!c || (s.grade === c.grade && (!c.section || s.section === c.section))));
      list = V.sortBy(list, (s) => V.gradeIndex(s.grade) * 10 + s.section.charCodeAt(0));
      const what = al ? (al[0] === 'Asthma' ? 'asthma' : `a ${al[0].toLowerCase()} allergy`) : 'an allergy';
      const where = c ? ` in ${c.section ? V.fmt.cls(c.grade, c.section) : V.fmt.grade(c.grade)}` : '';
      return {
        text: list.length ? `**${list.length} student${list.length > 1 ? 's' : ''}**${where} ${scopeName()} have ${what}.${al && al[0] === 'Peanuts' ? ' Each has an adrenaline auto-injector in the infirmary; the canteen has their photo cards.' : ''}` : `No students${where} ${scopeName()} have ${what} on record.`,
        hi: `${where ? where.replace(' in ', '') + ' में ' : ''}**${list.length} छात्र** — ${al ? ({ Peanuts: 'मूंगफली', Dust: 'धूल', Lactose: 'दूध (लैक्टोज़)', Penicillin: 'पेनिसिलिन', Asthma: 'अस्थमा' }[al[0]]) : ''} एलर्जी दर्ज है।`,
        list: list.slice(0, 8).map((s) => ({ title: s.name, sub: `${care.cls(s)} · ${s.allergies}${care.campus(s.schoolId)} · blood ${s.blood}`, icon: 'alert', tone: s.allergies === 'Peanuts' ? 'bad' : 'warn', open: s.id })),
        actions: [{ label: 'Print canteen cards', icon: 'printer', run: () => list.length ? printCard(list.slice(0, 24)) : V.toast('Nobody to print', { tone: 'warn' }) }, { label: 'Open anaphylaxis list', go: 'health/alerts' }],
      };
    } });
  V.ai.intent({ id: 'health-visits', priority: 77,
    match: (t) => (/\b(infirmary|sick ?bay|nurse|medical room|dispensary|sick (students|children|kids)|who (is|are|was|were|went|visited) .*(unwell|sick|infirmary|nurse))\b|डिस्पेंसरी|बीमार/.test(t) ? true : null),
    run: () => {
      const tv = V.sortBy(V.db.scope('infirmaryVisits').filter(isToday), (v) => -v.at); const full = canSee();
      const by = V.countBy(tv, (v) => v.outcome);
      return {
        text: `**${tv.length} infirmary visit${tv.length === 1 ? '' : 's'}** today ${scopeName()} — ${by['Back to class'] || 0} back to class, ${by['Rest (sick bay)'] || 0} resting, ${by['Sent home'] || 0} sent home${by.Hospital ? `, ${by.Hospital} referred to hospital` : ''}.${full ? '' : ' Complaints are restricted for your role.'}`,
        hi: `आज **${tv.length} बच्चे** डिस्पेंसरी गए — ${by['Sent home'] || 0} घर भेजे गए।`,
        list: tv.slice(0, 8).map((v) => { const s = stu(v.studentId); return { title: s ? `${s.name} · ${care.cls(s)}` : 'Student', sub: `${V.fmt.time(v.at)} · ${full ? v.complaint + ' · ' : ''}${v.outcome}`, icon: 'stethoscope', tone: OUT_TONE[v.outcome], open: v.studentId }; }),
        actions: [{ label: 'Open infirmary', go: 'health' }, { label: 'Log a visit', icon: 'plus', run: () => openVisitForm() }],
      };
    } });
  V.ai.intent({ id: 'health-outbreak', priority: 76,
    match: (t) => (/\b(outbreak|cluster|epidemic|spreading|conjunctivitis|pink eye|viral fever|fever cases|stomach bug|food poisoning)\b/.test(t) ? true : null),
    run: () => {
      const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]; const c = clusters(sids); const ack = ackOf();
      return {
        text: c.length ? `I see **${c.length} possible cluster${c.length > 1 ? 's' : ''}** ${scopeName()} in the last 5 days: ${c.map((g) => `${g.label} (${V.schoolOf(g.sid).short}) — ${g.n} × ${SYN[g.sym]}${ack[g.key] ? ', handled' : ''}`).join('; ')}.` : `No clusters ${scopeName()} in the last 5 days — visits look like the usual mix.`,
        hi: c.length ? `पिछले 5 दिनों में **${c.length} संभावित प्रकोप** दिखे — ${c.map((g) => g.label).join(', ')}।` : 'पिछले 5 दिनों में कोई प्रकोप नहीं दिखा।',
        list: c.slice(0, 5).map((g) => ({ title: `${g.label} · ${V.schoolOf(g.sid).short}`, sub: `${g.n} students · ${SYN[g.sym]}${ack[g.key] ? ' · handled' : ''}`, icon: 'activity', tone: ack[g.key] ? 'good' : 'bad' })),
        actions: [{ label: 'Open AI alerts', go: 'health/alerts' }, ...(c.some((g) => !ack[g.key]) ? [{ label: 'Act on all', icon: 'shield-check', run: () => { const n = c.filter((g) => !ack[g.key]).map(actOnCluster).length; V.toast(`${n} outbreak response${n > 1 ? 's' : ''} started`, { tone: 'good' }); } }] : [])],
      };
    } });
  V.ai.intent({ id: 'health-medicine', priority: 58,
    match: (t) => (/\b(medicines?|medicine stock|first.?aid (kit|stock)|expir(ed|ing) (medicines?|stock|drugs?|batch\w*)|paracetamol|inhalers?)\b|दवा|दवाई/.test(t) ? true : null),
    run: () => {
      syncOrders(); const meds = V.db.scope('medicines'); const S = meds.map((m) => [m, medState(m)]);
      const low = S.filter(([m, x]) => x.low && !m.onOrder), exp = S.filter(([, x]) => x.expired || x.expiring);
      return {
        text: `Infirmary stock ${scopeName()}: **${low.length} item${low.length === 1 ? '' : 's'}** at or below reorder level and **${exp.length} batch${exp.length === 1 ? '' : 'es'}** expiring within 30 days (or already expired).`,
        hi: `**${low.length} दवाइयाँ** री-ऑर्डर स्तर पर हैं और **${exp.length} बैच** 30 दिनों में एक्सपायर हो रहे हैं।`,
        list: [...low, ...exp].slice(0, 7).map(([m, x]) => ({ title: m.name, sub: `${m.stock} ${m.unit} · ${x.expired ? 'expired' : x.expiring ? `expires in ${x.exp} days` : 'below reorder level'}${care.campus(m.schoolId)}`, icon: 'package', tone: x.expired ? 'bad' : 'warn' })),
        actions: [{ label: 'Open medicines', go: 'health/medicines' }, ...(low.length ? [{ label: 'Reorder low items', icon: 'package', run: () => { const r = reorder(low.map((x) => x[0])); V.toast(`${r.auto} restocked · ${r.po} on a purchase order`, { tone: 'good' }); } }] : [])],
      };
    } });

  /* ================================================================== register */
  (V.live = V.live || []).push(() => {
    if (Math.random() < 0.55) return null;
    const sc = V.sortBy(V.schools(), () => Math.random())[0];
    if (V.db.where('infirmaryVisits', (v) => v.schoolId === sc.id && isToday(v)).length > 16) return null;
    const st = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active' && s.today !== 'A');
    const s = st[Math.floor(Math.random() * st.length)]; if (!s) return null;
    const r = V.seeded(Date.now() % 1e9);
    const v = mkVisit(r, s, 0, V.db.where('staff', (x) => x.schoolId === sc.id && x.role === 'Nurse'), { at: V.nowAt().getTime() });
    V.db.add('infirmaryVisits', v);
    return { title: `Infirmary: ${s.name} (${care.cls(s)})`, text: `${canSee() ? v.complaint + ' · ' : ''}${v.outcome}${v.parent ? ' · parent informed' : ''}`, tone: OUT_TONE[v.outcome] === 'good' ? 'info' : OUT_TONE[v.outcome], icon: 'stethoscope', schoolId: s.schoolId, href: 'health' };
  });
  V.health = { clusters, weatherOf, medState, sickBay: (sid) => V.db.where('infirmaryVisits', (v) => v.schoolId === sid && v.outcome === 'Rest (sick bay)' && !v.outAt && isToday(v)), visitsOf: (id) => V.db.where('infirmaryVisits', (v) => v.studentId === id), houseOf };
  V.register({
    id: 'health', title: 'Health', group: 'students', icon: 'stethoscope', order: 5,
    aliases: ['health', 'infirmary', 'sick bay', 'nurse', 'medical', 'medicines', 'allergies', 'allergy', 'check-up', 'checkup', 'immunisation', 'vaccination', 'outbreak', 'bmi'],
    badge: () => { const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]; const ack = ackOf(); const n = clusters(sids).filter((g) => !ack[g.key]).length + V.db.scope('medicines').filter((m) => { const x = medState(m); return x.expired || (x.low && !m.onOrder); }).length; return n || null; },
    seed, render,
    search: (q) => {
      const out = V.db.scope('medicines', (m) => m.name.toLowerCase().includes(q)).slice(0, 3).map((m) => ({ title: m.name, sub: `Medicine · ${m.stock} ${m.unit} · batch ${m.batch}${care.campus(m.schoolId)}`, icon: 'package', run: () => V.go('health/medicines') }));
      const al = ALLERGENS.find(([k, re]) => re.test(q) || k.toLowerCase().startsWith(q));
      if (al && q.length >= 3) out.push({ title: `${al[0] === 'Asthma' ? 'Asthma' : al[0] + ' allergy'} — students`, sub: `Health · ${V.db.scope('students', (s) => s.allergies === al[0]).length} on record`, icon: 'alert', run: () => V.ai.open(`students allergic to ${al[0].toLowerCase()}`) });
      V.db.scope('infirmaryVisits').filter(isToday).forEach((v) => { const s = stu(v.studentId); if (s && out.length < 6 && s.name.toLowerCase().includes(q)) out.push({ title: s.name, sub: `Infirmary today · ${V.fmt.time(v.at)} · ${v.outcome}`, icon: 'stethoscope', run: () => V.openHealthRecord(s.id) }); });
      return out;
    },
    quick: [
      { label: 'Log infirmary visit', icon: 'stethoscope', run: () => openVisitForm() },
      { label: 'Medicine stock', icon: 'package', run: () => V.go('health/medicines') },
      { label: 'Anaphylaxis list for the canteen', icon: 'alert', run: () => V.go('health/alerts') },
    ],
  });
})();

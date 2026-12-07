/* Compliance radar — CBSE Mandatory Public Disclosure (Affiliation Bye-Laws 2018, Appendix IX), UDISE+ & APAAR,
   DPDP Act 2023 / DPDP Rules 2025, campus & transport safety, POCSO / POSH committees and a document vault.
   Exposes V.complianceScore(schoolId) → {score, parts} and V.complianceDocs(schoolId?) → documents with live status. */
(function () {
  'use strict';
  const V = window.V;
  /** Demo clock: V.today with the current time of day, so new records agree with seeded data and V.fmt.rel. */
  const nowMs = () => V.nowAt().getTime();
  const M = 'compliance';
  const B = (l, o) => V.ui.btn(l, o);
  V.icons.link = V.icons.link || '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>';

  /* ------------------------------------------------------------ catalogue */
  const SEC = { A: 'A · General information', B: 'B · Documents & information', C: 'C · Results & academics', D: 'D · Staff (teaching)', E: 'E · School infrastructure', SAF: 'Safety & estate', CHS: 'Child safety & POSH', LEG: 'Statutory & finance', DP: 'Data protection' };
  const AREA = { A: 'CBSE', B: 'CBSE', C: 'CBSE', D: 'CBSE', E: 'CBSE', SAF: 'Safety', CHS: 'Child safety', LEG: 'Statutory', DP: 'DPDP' };
  const FIRE = { Delhi: 'Delhi Fire Service', Haryana: 'Haryana Fire & Emergency Services', 'Uttar Pradesh': 'UP Fire & Emergency Services', Uttarakhand: 'Uttarakhand Fire & Emergency Services' };
  const PHONE = { dwk: '011-4567 2100', ggn: '0124-456 7300', nda: '0120-456 1900', ddn: '0135-273 4400', lko: '0522-490 2200' };
  const CAT = [
    { key: 'A1', sec: 'A', kind: 'data', name: 'Name, affiliation no. & school code', owner: 'Admin Officer' },
    { key: 'A2', sec: 'A', kind: 'data', name: 'Complete address with PIN code', owner: 'Admin Officer' },
    { key: 'A3', sec: 'A', kind: 'data', name: 'Principal — name & qualification', owner: 'Admin Officer' },
    { key: 'A4', sec: 'A', kind: 'data', name: 'School e-mail & contact numbers', owner: 'Admin Officer' },
    { key: 'B1', sec: 'B', kind: 'doc', short: 'Affiliation letter', name: 'Affiliation / upgradation letter & latest extension', auth: () => 'Central Board of Secondary Education', owner: 'Principal', yrs: 5 },
    { key: 'B2', sec: 'B', kind: 'doc', short: 'Society registration', name: 'Society / trust registration & renewal certificate', auth: (s) => `Registrar of Societies, ${s.state}`, owner: 'Accountant', yrs: 5 },
    { key: 'B3', sec: 'B', kind: 'doc', short: 'State NOC', name: 'No Objection Certificate from the State Government', auth: (s) => `Department of Education, ${s.state}`, owner: 'Principal', yrs: 0 },
    { key: 'B4', sec: 'B', kind: 'doc', short: 'RTE recognition', name: 'Recognition certificate under the RTE Act, 2009', auth: (s) => `District education office, ${s.city}`, owner: 'Principal', yrs: 3 },
    { key: 'B5', sec: 'B', kind: 'doc', short: 'Building safety', name: 'Building safety certificate (National Building Code)', auth: () => 'Empanelled structural engineer', owner: 'Estate Manager', yrs: 3 },
    { key: 'B6', sec: 'B', kind: 'doc', short: 'Fire NOC', name: 'Fire safety certificate (Fire NOC)', auth: (s) => FIRE[s.state] || 'State Fire Service', owner: 'Estate Manager', yrs: 3 },
    { key: 'B7', sec: 'B', kind: 'doc', short: 'DEO certificate', name: 'DEO certificate / self-certification', auth: (s) => `District Education Officer, ${s.city}`, owner: 'Principal', yrs: 0 },
    { key: 'B8', sec: 'B', kind: 'doc', short: 'Water and sanitation', name: 'Water, health & sanitation certificates', auth: () => 'Municipal health officer · NABL lab', owner: 'Estate Manager', yrs: 1 },
    { key: 'C1', sec: 'C', kind: 'data', name: 'Fee structure of the school', owner: 'Accountant' },
    { key: 'C2', sec: 'C', kind: 'data', name: 'Annual academic calendar', owner: 'Vice Principal' },
    { key: 'C3', sec: 'C', kind: 'data', name: 'School Management Committee (SMC)', owner: 'Principal' },
    { key: 'C4', sec: 'C', kind: 'data', name: 'Parent Teacher Association (PTA) members', owner: 'Vice Principal' },
    { key: 'C5', sec: 'C', kind: 'data', name: 'Board results — last three years', owner: 'Vice Principal' },
    { key: 'D1', sec: 'D', kind: 'data', name: 'Principal', owner: 'Admin Officer' },
    { key: 'D2', sec: 'D', kind: 'data', name: 'Total teachers (PGT / TGT / PRT)', owner: 'Admin Officer' },
    { key: 'D3', sec: 'D', kind: 'data', name: 'Teacher–section ratio', owner: 'Vice Principal' },
    { key: 'D4', sec: 'D', kind: 'data', name: 'Special educator', owner: 'Admin Officer' },
    { key: 'D5', sec: 'D', kind: 'data', name: 'Counsellor & wellness teacher', owner: 'Admin Officer' },
    { key: 'E1', sec: 'E', kind: 'data', name: 'Total campus area', owner: 'Estate Manager' },
    { key: 'E2', sec: 'E', kind: 'data', name: 'Classrooms — number & size', owner: 'Estate Manager' },
    { key: 'E3', sec: 'E', kind: 'data', name: 'Laboratories incl. computer labs', owner: 'Estate Manager' },
    { key: 'E4', sec: 'E', kind: 'data', name: 'Internet facility', owner: 'IT Administrator' },
    { key: 'E5', sec: 'E', kind: 'data', name: 'Girls’ toilets', owner: 'Estate Manager' },
    { key: 'E6', sec: 'E', kind: 'data', name: 'Boys’ toilets', owner: 'Estate Manager' },
    { key: 'E7', sec: 'E', kind: 'data', name: 'YouTube video of the inspection', owner: 'IT Administrator' },
    { key: 'S1', sec: 'SAF', kind: 'doc', short: 'Electrical audit', name: 'Electrical safety audit', auth: (s) => `Electrical Inspectorate, ${s.state}`, owner: 'Estate Manager', yrs: 1 },
    { key: 'S2', sec: 'SAF', kind: 'doc', short: 'Lift licence', name: 'Lift inspection licence', auth: (s) => `Lift Inspector, ${s.state}`, owner: 'Estate Manager', yrs: 1, only: ['dwk', 'ggn', 'ddn'] },
    { key: 'S3', sec: 'SAF', kind: 'doc', short: 'Extinguisher refill', name: 'Fire extinguisher refill & hydrant test', auth: () => 'Agnirakshak Fire Services (AMC)', owner: 'Estate Manager', yrs: 1 },
    { key: 'S4', sec: 'SAF', kind: 'doc', short: 'FSSAI', name: 'FSSAI registration — canteen / mess', auth: () => 'Food Safety & Standards Authority of India', owner: 'Admin Officer', yrs: 1 },
    { key: 'S5', sec: 'SAF', kind: 'doc', short: 'Insurance', name: 'Public liability & property insurance', auth: () => 'Abhay General Insurance', owner: 'Accountant', yrs: 1 },
    { key: 'S6', sec: 'SAF', kind: 'doc', short: 'Hostel audit', name: 'Hostel safety & mess hygiene audit', auth: () => 'Third-party safety auditor', owner: 'Estate Manager', yrs: 1, only: ['ddn'] },
    { key: 'P1', sec: 'CHS', kind: 'doc', short: 'POCSO order', name: 'POCSO committee constitution order', auth: () => 'School management', owner: 'Principal', yrs: 1 },
    { key: 'P2', sec: 'CHS', kind: 'doc', short: 'POSH order', name: 'Internal Committee (POSH Act) constitution order', auth: () => 'School management', owner: 'Principal', yrs: 1 },
    { key: 'P3', sec: 'CHS', kind: 'doc', short: 'Child protection policy', name: 'Child protection policy (approved by management)', auth: () => 'Aranya Education Society', owner: 'Principal', yrs: 2 },
    { key: 'L1', sec: 'LEG', kind: 'doc', short: 'EPF and ESIC', name: 'EPF & ESIC registration', auth: () => 'EPFO / ESIC', owner: 'Accountant', yrs: 0 },
    { key: 'L2', sec: 'LEG', kind: 'doc', short: 'Annual return', name: 'Society annual return & audited accounts', auth: (s) => `Registrar of Societies, ${s.state}`, owner: 'Accountant', yrs: 1 },
    { key: 'R1', sec: 'DP', kind: 'doc', short: 'Privacy notice', name: 'DPDP privacy notice to parents', auth: () => 'Data Protection Officer', owner: 'Principal', yrs: 1 },
  ];
  CAT.forEach((c) => { c.mpd = 'ABCDE'.includes(c.sec) && c.sec.length === 1; });
  const CATMAP = Object.fromEntries(CAT.map((c) => [c.key, c]));
  const MPD_KEYS = CAT.filter((c) => c.mpd).map((c) => c.key);
  const CCTV_AREAS = ['Classrooms', 'Corridors & staircases', 'Labs & library', 'Gates, entry & exit', 'Playground & periphery', 'Auditorium, canteen & halls', 'Offices & staff rooms', 'Hostel common areas'];
  const PARTS = [['cbse', 'CBSE public disclosure', 25, 'Disclosure (MPD)'], ['safety', 'Fire, building & CCTV', 22, 'Fire & CCTV'], ['transport', 'Transport safety', 15, 'Transport'], ['ids', 'UDISE+, APAAR & consent', 15, 'APAAR & consent'], ['people', 'Staff vetting, CPD & committees', 13, 'Staff & committees'], ['dpdp', 'DPDP readiness', 10, 'DPDP']];
  const W = { Valid: 1, Published: 1, Expiring: 0.75, Outdated: 0.5, Expired: 0, Missing: 0 };
  const TONE = { Valid: 'good', Published: 'good', Expiring: 'warn', Outdated: 'warn', Expired: 'bad', Missing: 'bad' };
  const DOT = { good: 'var(--good)', warn: 'var(--s4)', bad: 'var(--bad)' };
  const DPDP_DEADLINE = '2027-05-13'; // ~18 months after the DPDP Rules were notified (Nov 2025)
  const PURPOSES = [
    ['adm', 'Admission & enrolment', 'Child & parent identity, DOB, address, previous school, category', 'Verifiable parental consent', 'Admission register — permanent', 'CBSE, UDISE+ (APAAR)'],
    ['acad', 'Teaching, assessment & report cards', 'Marks, attendance, HPC observations', 'Verifiable parental consent', 'Duration of study + 5 years', 'CBSE (board classes)'],
    ['fee', 'Fee billing & receipts', 'Parent contact, fee ledger, payment references', 'Verifiable parental consent', '8 years (accounts)', 'Payment gateway'],
    ['trans', 'Transport & live bus tracking', 'Pick-up stop, GPS trip logs, bus CCTV', 'Consent · child safety', 'GPS 90 days · bus video 30 days', 'Telematics provider'],
    ['cctv', 'Campus CCTV (CBSE safety circular)', 'Audio-visual footage of common areas', 'Child safety obligation', 'At least 15 days (policy: 30)', 'None — on-premise NVR'],
    ['health', 'Infirmary & health records', 'Allergies, blood group, visits, medication', 'Verifiable parental consent', 'Leaving + 3 years', 'Empanelled hospital (emergencies)'],
    ['comm', 'Parent communication & app', 'Phone, e-mail, app activity', 'Verifiable parental consent', 'Leaving + 1 year', 'Messaging gateway'],
    ['wb', 'Counselling & wellbeing', 'Counsellor notes, wellbeing check-ins', 'Verifiable parental consent', 'Leaving + 3 years, restricted', 'None'],
    ['alumni', 'Certificates & alumni', 'Name, year, TC, marks statements', 'Consent at leaving', 'Certificates — permanent', 'DigiLocker (APAAR)'],
    ['logs', 'Security & access logs', 'System access and audit logs', 'Reasonable security safeguards', '1 year', 'Hosting provider'],
  ];
  const PLAYBOOK = [
    ['T + 0', 'Detect & contain', 'Isolate the affected system, revoke compromised access, preserve logs and evidence.', 'IT Administrator'],
    ['T + 1 h', 'Assess the impact', 'DPO and principal classify the data involved, number of children affected and likely harm.', 'Data Protection Officer'],
    ['Without delay', 'Intimate the Board & parents', 'Inform the Data Protection Board of India and every affected parent in plain language, with steps they can take.', 'Data Protection Officer'],
    ['Within 72 h', 'Detailed report to the Board', 'Facts, cause, mitigation taken, persons responsible and safeguards to prevent recurrence.', 'Data Protection Officer'],
    ['T + 7 days', 'Review & harden', 'Root-cause review, fixes deployed, risk register updated, management committee briefed.', 'Principal'],
  ];

  /* -------------------------------------------------------------- helpers */
  const sids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const S = (id) => V.schoolOf(id);
  const dleft = (iso) => (iso ? V.daysBetween(V.today, iso) : null);
  const staffOf = (sid, role) => V.db.all('staff').filter((x) => x.schoolId === sid && (!role || x.role === role));
  const ownerOf = (sid, role) => { const s = staffOf(sid, role)[0]; return s ? s.name : role; };
  const activeOf = (sid) => V.db.all('students').filter((x) => x.schoolId === sid && x.status === 'Active');
  const prof = (sid) => V.db.get('compProfiles', 'cp-' + sid);
  const pc = (x) => Math.round(x * 100) + '%';
  const leftTxt = (n) => (n == null ? 'No expiry' : n < 0 ? `Lapsed ${-n} d ago` : n === 0 ? 'Expires today' : `${n} d left`);
  const leftBadge = (n) => (n == null ? V.ui.badge('No expiry', 'neutral') : V.ui.badge(leftTxt(n), n < 0 ? 'bad' : n <= 30 ? 'warn' : n <= 90 ? 'info' : 'good'));
  const authOf = (c, sid) => (c.auth ? c.auth(S(sid)) : 'Internal');
  const cpdTarget = () => Math.round(50 * V.clamp(V.daysBetween(V.sessionStart, V.today) / 365, 0.05, 1));
  const campusName = (sid) => (S(sid) ? S(sid).short : 'Group');
  const fmtScore = (v) => `${Math.round(v)}`;

  function stOf(d) {
    const c = CATMAP[d.key];
    if (d.st) return d.st;
    if (c.kind === 'data') return 'Published';
    if (!d.file) return 'Missing';
    const n = dleft(d.expires);
    return n == null ? 'Valid' : n < 0 ? 'Expired' : n <= 60 ? 'Expiring' : 'Valid';
  }
  function decorate(d) {
    const c = CATMAP[d.key]; const status = stOf(d);
    return { id: d.id, d, c, schoolId: d.schoolId, key: d.key, name: c.name, short: c.short || c.name, sec: c.sec, area: AREA[c.sec], kind: c.kind, status, left: c.kind === 'doc' ? dleft(d.expires) : null, ownerRole: c.owner, owner: ownerOf(d.schoolId, c.owner), auth: d.auth || authOf(c, d.schoolId) };
  }
  const docsIn = (ids) => { const set = new Set(ids); return V.db.all('compItems').filter((d) => set.has(d.schoolId) && CATMAP[d.key]).map(decorate); };
  V.complianceDocs = (sid) => docsIn(sid ? [sid] : V.schools().map((s) => s.id));

  function apaarStats(list) { const elig = list.filter((s) => V.gradeIndex(s.grade) >= 3); const miss = elig.filter((s) => !s.apaar); return { elig: elig.length, miss: miss.length, board: miss.filter((s) => V.gradeIndex(s.grade) >= 11).length, rate: elig.length ? 1 - miss.length / elig.length : 1, list: miss }; }
  function consentStats(list) { const miss = list.filter((s) => !s.consent); return { total: list.length, miss: miss.length, req: miss.filter((s) => s.consentReq).length, rate: list.length ? 1 - miss.length / list.length : 1, list: miss }; }
  function cctvOf(sid) {
    const p = prof(sid); if (!p) return { cov: 1, cams: 0, need: 0, audio: 1, days: 30, offline: 0, areas: [] };
    const cams = V.sum(p.cctv.areas, (a) => a[0]); const need = V.sum(p.cctv.areas, (a) => a[1]);
    return { cov: need ? cams / need : 1, cams, need, audio: cams ? p.cctv.audio / cams : 1, audioN: p.cctv.audio, days: p.cctv.days, offline: p.cctv.offline, areas: p.cctv.areas };
  }
  function routeChecks(rt) {
    const att = V.db.get('staff', rt.attendantId);
    const ok = (iso) => !!iso && dleft(iso) >= 0;
    return { fitness: ok(rt.fitness), permit: ok(rt.permit), insurance: ok(rt.insurance), puc: ok(rt.puc), gps: !!rt.gps, cctv: !!rt.cctv, gov: rt.gov != null ? !!rt.gov : V.hash(rt.id + 'gov') % 9 !== 0, att: !!(att && att.gender === 'F') };
  }
  const CHECK_LABEL = { fitness: 'Fitness', permit: 'Permit', insurance: 'Insurance', puc: 'PUC', gps: 'GPS', cctv: 'CCTV', gov: 'Speed governor', att: 'Female attendant' };
  const procSigned = () => { const p = V.db.all('dpdpProcessors'); return p.length ? p.filter((x) => x.dpa === 'Signed').length / p.length : 1; };
  const fresh = (iso) => !!iso && V.daysBetween(iso, V.today) <= 365;

  function scoreOf(sid) {
    const items = V.db.all('compItems').filter((d) => d.schoolId === sid);
    const w = (keys) => { const l = items.filter((d) => keys.includes(d.key)); return l.length ? V.avg(l, (d) => W[stOf(d)]) : 1; };
    const p = prof(sid) || { train: { pocso: 0.8 } };
    const cc = cctvOf(sid);
    const rts = V.db.all('routes').filter((x) => x.schoolId === sid);
    const list = activeOf(sid); const ap = apaarStats(list), cs = consentStats(list);
    const st = staffOf(sid); const teach = st.filter((x) => x.type === 'Teaching');
    const parts = {
      cbse: w(MPD_KEYS),
      safety: V.avg([w(['B5', 'B6', 'S1', 'S3']), cc.cov, cc.days >= 15 ? 1 : 0.25, cc.audio, p.train.pocso]),
      transport: rts.length ? V.avg(rts, (rt) => { const v = Object.values(routeChecks(rt)); return v.filter(Boolean).length / v.length; }) : 1,
      ids: (ap.rate + cs.rate) / 2,
      people: V.avg([st.filter((x) => x.verification === 'Verified').length / (st.length || 1), teach.filter((x) => x.cpd >= cpdTarget()).length / (teach.length || 1), w(['P1', 'P2', 'P3'])]),
      dpdp: V.avg([cs.rate, procSigned(), w(['R1'])]),
    };
    const score = Math.round(V.sum(PARTS, ([k, , wt]) => parts[k] * wt));
    return { score, parts, prev: score - ((V.hash(sid + 'cmpd') % 7) - 2) };
  }
  V.complianceScore = (sid) => scoreOf(sid);

  function dataVal(key, sid) {
    const s = S(sid), p = prof(sid) || {}, st = staffOf(sid);
    const n = (role) => st.filter((x) => x.role === role).length;
    const teach = st.filter((x) => ['PGT', 'TGT', 'PRT', 'NTT'].includes(x.role)).length;
    const secs = s.grades.length * s.sections;
    switch (key) {
      case 'A1': return `${s.name}, ${s.campus} · Aff. ${s.affiliation} · School code ${p.code}`;
      case 'A2': return `${s.campus}, ${s.city}, ${s.state} – ${p.pin}`;
      case 'A3': { const pr = st.find((x) => x.role === 'Principal'); return pr ? `${pr.name} · ${pr.qualification}` : s.principal; }
      case 'A4': return `office.${s.code.toLowerCase()}@aranya.example.com · ${PHONE[sid] || ''}`;
      case 'C1': { const f = activeOf(sid).filter((x) => !x.route && !x.boarder && !x.fee.concession && x.fee.annual > 0).map((x) => x.fee.annual); return f.length ? `${V.fmt.inrc(Math.min(...f))} – ${V.fmt.inrc(Math.max(...f))} a year · session ${V.session}` : '—'; }
      case 'C2': return `Session ${V.session} · ${V.db.all('events').filter((e) => e.schoolId === sid || !e.schoolId).length} dated events`;
      case 'C3': return '11 members · chaired by the society nominee';
      case 'C4': return `${12 + (V.hash(sid) % 5)} members · elected ${V.fmt.date(new Date(V.sessionStart.getFullYear(), 6, 20))}`;
      case 'C5': return p.res && p.res.x ? `X: ${p.res.x.join(' / ')}% · XII: ${p.res.xii.join(' / ')}%` : 'Not applicable — no board classes';
      case 'D1': return s.principal;
      case 'D2': return `${n('PGT')} PGT · ${n('TGT')} TGT · ${n('PRT')} PRT${n('NTT') ? ` · ${n('NTT')} NTT` : ''}`;
      case 'D3': return `${(teach / secs).toFixed(2)} per section (norm 1.5)`;
      case 'D4': { const x = st.find((y) => y.role === 'Special Educator'); return x ? `${x.name} · ${x.qualification}` : 'Not appointed'; }
      case 'D5': return st.filter((y) => y.role === 'Counsellor').map((y) => y.name).join(', ') || 'Not appointed';
      case 'E1': return `${V.fmt.num(s.acres * 4046.86)} sq m (${s.acres} acres)`;
      case 'E2': return `${secs} classrooms · average 52 sq m`;
      case 'E3': return s.grades.includes('12') ? 'Physics, Chemistry, Biology, Maths + 2 computer labs' : 'Computer lab + STEM activity lab';
      case 'E4': return sid === 'lko' ? 'Yes — 300 Mbps fibre' : 'Yes — 1 Gbps leased line';
      case 'E5': return `${p.toilets ? p.toilets[0] : '—'} toilet blocks`;
      case 'E6': return `${p.toilets ? p.toilets[1] : '—'} toilet blocks`;
      case 'E7': return p.aff && p.aff.video ? `youtu.be/aranya-${sid}-inspection` : 'Not uploaded';
      default: return '—';
    }
  }

  /* ----------------------------------------------------------------- seed */
  const TP = {
    dwk: { code: '25418', pin: '110075', aff: ['Regular', 'Senior Secondary', 2], insp: 812, video: 1, ud: [100, 100, 94, 0], short: [0, 2, 0, 0, 3, 1, 0, 0], audio: 0.86, days: 30, off: 3, train: [0.91, 0.74, 0.83], pocso: 164, icc: 150, res: [[99.1, 99.4, 99.6], [97.2, 97.9, 98.4]], ext: 186, wardens: 26, toilets: [18, 16] },
    ggn: { code: '40562', pin: '122003', aff: ['Regular', 'Senior Secondary', 0], insp: 1490, video: 1, ud: [100, 92, 81, 0], short: [2, 4, 1, 0, 5, 2, 1, 0], audio: 0.78, days: 21, off: 1, train: [0.84, 0.61, 0.77], pocso: 339, icc: 205, res: [[98.4, 98.9, 99.3], [95.8, 96.6, 97.4]], ext: 164, wardens: 22, toilets: [15, 14] },
    nda: { code: '81307', pin: '201309', aff: ['Regular', 'Senior Secondary', 1], insp: 1120, video: 1, ud: [96, 88, 74, 0], short: [3, 6, 2, 1, 4, 2, 2, 0], audio: 0.71, days: 15, off: 5, train: [0.76, 0.58, 0.69], pocso: 120, icc: 96, res: [[97.9, 98.6, 99.0], [94.9, 95.7, 96.9]], ext: 148, wardens: 19, toilets: [13, 12] },
    ddn: { code: '76104', pin: '248001', aff: ['Regular', 'Senior Secondary', 3], insp: 420, video: 1, ud: [100, 100, 100, 1], short: [0, 1, 0, 0, 6, 0, 0, 2], audio: 0.9, days: 30, off: 0, train: [0.95, 0.88, 0.92], pocso: 60, icc: 60, res: [[99.4, 99.7, 100], [98.1, 98.8, 99.2]], ext: 232, wardens: 30, toilets: [16, 17] },
    lko: { code: '62291', pin: '226010', aff: ['Provisional', 'Primary (Classes I–V)', 1], insp: 640, video: 0, ud: [88, 70, 62, 0], short: [1, 2, 0, 1, 2, 1, 0, 0], audio: 0.64, days: 12, off: 2, train: [0.69, 0.55, 0.6], pocso: 250, icc: 400, res: null, ext: 72, wardens: 9, toilets: [8, 7] },
  };
  function seed() {
    const ago = (n) => V.iso(V.addDays(V.today, -n));
    if (!V.db.has('compProfiles')) {
      V.db.set('compProfiles', V.schools().map((s) => {
        const t = TP[s.id] || TP.dwk; const secs = s.grades.length * s.sections; const senior = s.grades.length > 8;
        const req = [secs, Math.round(secs * 0.45) + 8, senior ? 14 : 5, 6 + (s.boarding ? 4 : 0), s.boarding ? 26 : 12, senior ? 12 : 6, 10, s.boarding ? 18 : 0];
        const areas = req.map((q, i) => [Math.max(0, q - (t.short[i] || 0)), q]);
        const cams = V.sum(areas, (a) => a[0]);
        return {
          id: 'cp-' + s.id, schoolId: s.id, code: t.code, pin: t.pin, toilets: t.toilets, res: t.res ? { x: t.res[0], xii: t.res[1] } : null,
          aff: { type: t.aff[0], level: t.aff[1], validTo: `${V.sessionStart.getFullYear() + 1 + t.aff[2]}-03-31`, inspected: ago(t.insp), video: !!t.video },
          udise: { prof: t.ud[0], teach: t.ud[1], stud: t.ud[2], cert: !!t.ud[3], at: ago(3 + (V.hash(s.id) % 9)) },
          cctv: { areas, audio: Math.round(cams * t.audio), days: t.days, offline: t.off, audit: ago(30 + (V.hash(s.id + 'cc') % 120)) },
          fire: { ext: t.ext, drill: ago(38 + (V.hash(s.id + 'dr') % 40)), wardens: t.wardens },
          pocso: { on: ago(t.pocso), meet: ago(Math.min(t.pocso, 20 + (V.hash(s.id + 'pm') % 70))) },
          icc: { on: ago(t.icc), meet: ago(Math.min(t.icc, 35 + (V.hash(s.id + 'im') % 90))) },
          train: { pocso: t.train[0], aid: t.train[1], fire: t.train[2] },
        };
      }));
    }
    if (!V.db.has('compItems')) {
      const r = V.seeded(7310201);
      const SPECIAL = { 'ggn|B8': -12, 'nda|B6': 21, 'dwk|B5': 47, 'ddn|S6': 9, 'dwk|S1': -18, 'ddn|B2': 55, 'lko|B4': 38, 'ggn|S5': 17, 'nda|S3': 29 };
      const MISSING = { 'nda|S4': 1, 'lko|R1': 1 };
      const STD = { 'nda|C1': 'Outdated', 'ggn|C3': 'Outdated', 'lko|E7': 'Missing', 'ddn|D5': 'Outdated' };
      const items = [];
      V.schools().forEach((s) => {
        const p = prof(s.id);
        CAT.forEach((c) => {
          if (c.only && !c.only.includes(s.id)) return;
          const k = `${s.id}|${c.key}`;
          const rec = { id: `ci-${s.id}-${c.key}`, schoolId: s.id, key: c.key, upd: V.iso(V.addDays(V.today, -r.int(8, 160))) };
          if (c.kind === 'doc') {
            let exp = null, issued;
            if (c.key === 'B1') exp = V.parseISO(p.aff.validTo);
            else if (c.key === 'P1' || c.key === 'P2') exp = V.addDays(V.parseISO(c.key === 'P1' ? p.pocso.on : p.icc.on), 365);
            else if (c.yrs) exp = V.addDays(V.today, SPECIAL[k] != null ? SPECIAL[k] : r.int(75, 1000));
            issued = exp ? V.addDays(exp, -c.yrs * 365 + 1) : V.addDays(V.today, -r.int(900, 5200));
            const y = issued.getFullYear();
            rec.ref = { B1: `CBSE/AFF/${s.affiliation}/${y}`, B2: `ROS/${s.code}/S-${r.int(1000, 9999)}/${y}`, B3: `EDU/NOC/${r.int(100, 999)}/${y}`, B4: `RTE/REC/${s.code}/${r.int(10, 99)}`, B5: `BSC/NBC-2016/${r.int(1000, 9999)}`, B6: `FSC/${y}/${r.int(1000, 9999)}`, S4: `FSSAI ${r.digits(14)}` }[c.key] || `${c.key}/${s.code}/${y}/${r.int(100, 999)}`;
            rec.issued = V.iso(issued); rec.expires = exp ? V.iso(exp) : null;
            if (MISSING[k]) { rec.ref = null; rec.issued = null; rec.expires = null; }
            else rec.file = { n: `${c.short.toLowerCase().replace(/[^a-z]+/g, '-')}-${s.code.toLowerCase()}-${y}.pdf`, kb: r.int(180, 2600), at: issued.getTime() + r.int(2, 20) * 864e5, by: ownerOf(s.id, c.owner) };
          }
          if (STD[k]) rec.st = STD[k];
          items.push(rec);
        });
      });
      V.db.set('compItems', items);
    }
    if (!V.db.has('dpdpProcessors')) {
      V.db.set('dpdpProcessors', [
        ['pr1', 'Nimbus Vault Cloud', 'Application hosting & encrypted backups', 'All ERP data (encrypted at rest)', 'Mumbai & Hyderabad', 'Signed', 120],
        ['pr2', 'Sandesh Messaging', 'SMS, WhatsApp & IVR gateway', 'Parent name, mobile, message text', 'India', 'Signed', 200],
        ['pr3', 'Tijori Payments', 'Fee payment gateway', 'Parent name, mobile, amount, payment token', 'India', 'Signed', 90],
        ['pr4', 'Pathik Telematics', 'Bus GPS & panic alerts', 'Bus location, stop, boarding events', 'India', 'Sent', null],
        ['pr5', 'Drishti Video Cloud', 'Bus camera cloud backup', 'Bus video footage', 'India', 'Not started', null],
        ['pr6', 'Arogya Clinic Partners', 'Infirmary e-records & tele-consult', 'Health visits, allergies, medication', 'India', 'Signed', 300],
        ['pr7', 'Pathshala Grid LMS', 'Homework & assessment platform', 'Student name, class, scores', 'India', 'Sent', null],
      ].map(([id, name, svc, data, loc, dpa, aud]) => ({ id, name, svc, data, loc, dpa, audit: aud ? ago(aud) : null })));
    }
    if (!V.db.has('compTasks')) {
      const T = [
        ['ggn', 'doc|B8', 'Renew water, health & sanitation certificates', 'Safety', 'Estate Manager', -3, 'High'],
        ['ddn', 'doc|S6', 'Complete hostel safety & mess hygiene audit', 'Safety', 'Estate Manager', 5, 'High'],
        ['nda', 'doc|B6', 'File Fire NOC renewal with UP Fire & Emergency Services', 'Safety', 'Estate Manager', 7, 'High'],
        ['lko', 'cctv|days', 'Raise CCTV footage retention to at least 15 days', 'Safety', 'IT Administrator', 2, 'High'],
        ['nda', 'data|C1', `Publish the ${V.session} fee structure on the MPD page`, 'CBSE', 'Accountant', 4, 'Medium'],
        ['lko', 'udise|stud', 'Complete the UDISE+ Student module', 'UDISE+', 'Admin Officer', 10, 'Medium'],
        ['dwk', 'cpd|teach', 'Plan CPD for teachers below the pro-rata 50-hour target', 'People', 'Vice Principal', 14, 'Medium'],
        ['dwk', 'doc|S2x', 'Upload revised fire evacuation plan', 'Safety', 'Estate Manager', -9, 'Medium', 'Done'],
        ['ggn', 'data|C2x', 'Publish the revised academic calendar', 'CBSE', 'Vice Principal', -15, 'Low', 'Done'],
        ['ddn', 'cctv|aud', 'Annual CCTV health audit', 'Safety', 'IT Administrator', -20, 'Medium', 'Done'],
      ];
      V.db.set('compTasks', T.map(([sid, key, title, area, role, due, pri, status], i) => ({ id: `ct-seed-${i + 1}`, schoolId: sid, key, title, area, role, owner: ownerOf(sid, role), due: V.iso(V.addDays(V.today, due)), pri, status: status || 'Open', src: 'AI scan', at: V.at(9, 10, -6), doneAt: status ? V.at(16, 0, due + 2) : null })));
    }
  }

  /* --------------------------------------------------------- AI scan */
  function findings(ids) {
    const out = []; const add = (o) => out.push(o);
    const due = (n) => V.iso(V.addDays(V.today, n));
    ids.forEach((sid) => {
      const p = prof(sid); const s = S(sid);
      docsIn([sid]).forEach((d) => {
        if (d.kind === 'doc' && (d.status === 'Expired' || d.status === 'Missing')) add({ sid, key: `doc|${d.key}`, title: `${d.status === 'Missing' ? 'Upload' : 'Renew'} ${d.short} — ${d.status === 'Missing' ? 'not on file' : 'lapsed ' + -d.left + ' days ago'}`, area: d.area, role: d.ownerRole, due: due(7), pri: 'High' });
        else if (d.kind === 'doc' && d.status === 'Expiring') add({ sid, key: `doc|${d.key}`, title: `Start renewal of ${d.short} (expires ${V.fmt.date(d.d.expires)})`, area: d.area, role: d.ownerRole, due: V.iso(V.addDays(V.parseISO(d.d.expires), -14)) < V.iso(V.today) ? due(3) : V.iso(V.addDays(V.parseISO(d.d.expires), -14)), pri: d.left <= 30 ? 'High' : 'Medium' });
        else if (d.kind === 'data' && d.status !== 'Published') add({ sid, key: `data|${d.key}`, title: `Update “${d.name}” on the public disclosure page`, area: 'CBSE', role: d.ownerRole, due: due(5), pri: 'Medium' });
      });
      const list = activeOf(sid); const ap = apaarStats(list), cs = consentStats(list);
      if (ap.board) add({ sid, key: 'apaar|board', title: `Generate APAAR IDs for ${ap.board} students in classes 9–12`, area: 'UDISE+', role: 'Admin Officer', due: due(10), pri: 'High' });
      if (ap.miss - ap.board > 20) add({ sid, key: 'apaar|rest', title: `Generate APAAR IDs for ${ap.miss - ap.board} students in classes 1–8`, area: 'UDISE+', role: 'Admin Officer', due: due(30), pri: 'Medium' });
      if (cs.rate < 0.95) add({ sid, key: 'dpdp|consent', title: `Collect verifiable parental consent from ${cs.miss} families`, area: 'DPDP', role: 'Principal', due: due(21), pri: cs.rate < 0.85 ? 'High' : 'Medium' });
      const cc = cctvOf(sid);
      if (cc.days < 15) add({ sid, key: 'cctv|days', title: `Raise CCTV footage retention from ${cc.days} to at least 15 days`, area: 'Safety', role: 'IT Administrator', due: due(2), pri: 'High' });
      if (cc.need - cc.cams > 0) add({ sid, key: 'cctv|cov', title: `Install ${cc.need - cc.cams} cameras to close CCTV coverage gaps`, area: 'Safety', role: 'Estate Manager', due: due(30), pri: 'Medium' });
      if (cc.offline) add({ sid, key: 'cctv|off', title: `Restore ${cc.offline} offline camera${cc.offline > 1 ? 's' : ''}`, area: 'Safety', role: 'IT Administrator', due: due(2), pri: 'Medium' });
      V.db.all('routes').filter((rt) => rt.schoolId === sid).forEach((rt) => { const c = routeChecks(rt); const bad = Object.keys(c).filter((k) => !c[k]); if (bad.length) add({ sid, key: `route|${rt.id}`, title: `Route ${rt.no} (${rt.reg}): ${bad.map((k) => CHECK_LABEL[k]).join(', ')} not compliant`, area: 'Transport', role: 'Estate Manager', due: due(bad.some((k) => ['fitness', 'insurance', 'permit'].includes(k)) ? 3 : 10), pri: bad.some((k) => ['fitness', 'insurance', 'permit', 'att'].includes(k)) ? 'High' : 'Medium' }); });
      const st = staffOf(sid); const ver = st.filter((x) => x.verification !== 'Verified');
      if (ver.length) add({ sid, key: 'staff|verify', title: `Complete police verification for ${ver.length} staff (${ver.filter((x) => x.verification === 'Expired').length} expired)`, area: 'Child safety', role: 'Admin Officer', due: due(14), pri: 'High' });
      const behind = st.filter((x) => x.type === 'Teaching' && x.cpd < cpdTarget());
      if (behind.length) add({ sid, key: 'cpd|teach', title: `Plan CPD for ${behind.length} teachers below the pro-rata ${cpdTarget()}-hour mark`, area: 'People', role: 'Vice Principal', due: due(14), pri: 'Medium' });
      if (p && p.train.pocso < 0.9) add({ sid, key: 'train|pocso', title: `Child-safety (POCSO) refresher for ${Math.round((1 - p.train.pocso) * st.length)} untrained staff`, area: 'Child safety', role: 'Counsellor', due: due(21), pri: 'Medium' });
      if (p && !fresh(p.icc.on)) add({ sid, key: 'icc|recon', title: 'Reconstitute the Internal Committee (POSH) — term lapsed', area: 'Child safety', role: 'Principal', due: due(7), pri: 'High' });
      if (p && (p.udise.prof < 100 || p.udise.teach < 100 || p.udise.stud < 100)) add({ sid, key: 'udise|mods', title: `Complete UDISE+ data capture (${Math.round((p.udise.prof + p.udise.teach + p.udise.stud) / 3)}% done)`, area: 'UDISE+', role: 'Admin Officer', due: due(12), pri: 'Medium' });
      if (s && p && dleft(p.aff.validTo) < 400) add({ sid, key: 'aff|ext', title: `Prepare affiliation extension file (valid till ${V.fmt.date(p.aff.validTo)})`, area: 'CBSE', role: 'Principal', due: due(30), pri: 'High' });
    });
    return out;
  }
  function addTasks(found, src = 'AI scan') {
    const open = new Set(V.db.all('compTasks').filter((t) => t.status === 'Open').map((t) => `${t.schoolId}|${t.key}`));
    const added = [];
    found.forEach((f) => {
      if (open.has(`${f.sid}|${f.key}`)) return;
      open.add(`${f.sid}|${f.key}`);
      added.push(V.db.add('compTasks', { schoolId: f.sid, key: f.key, title: f.title, area: f.area, role: f.role, owner: ownerOf(f.sid, f.role), due: f.due, pri: f.pri, status: 'Open', src, at: nowMs(), doneAt: null }));
    });
    return added;
  }
  function closeLinked(sid, keyPrefix) {
    let n = 0;
    V.db.all('compTasks').forEach((t) => { if (t.status === 'Open' && t.schoolId === sid && t.key.startsWith(keyPrefix)) { t.status = 'Done'; t.doneAt = nowMs(); n++; } });
    if (n) V.save();
    return n;
  }
  async function runScan() {
    const ids = sids();
    const docs = docsIn(ids); const studs = V.sum(ids, (id) => activeOf(id).length); const rts = V.db.all('routes').filter((r) => ids.includes(r.schoolId)).length; const st = V.sum(ids, (id) => staffOf(id).length);
    const m = V.ui.modal({ title: 'AI compliance scan', sub: `${V.scopeLabel()} · checks run against live records, not self-declarations`, size: 'lg', body: '<div class="list cmp-steps"></div><div class="ai-text mt" id="cmp-sum"></div><div id="cmp-new" class="mt"></div>', actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Open task list', kind: 'primary', icon: 'arrow-right', onClick: () => V.go('compliance') }] });
    const box = m.el.querySelector('.cmp-steps');
    const steps = [[`Reading ${docs.length} documents & disclosure items`, 'file'], [`Checking ${V.fmt.num(studs)} student records for APAAR & consent`, 'id'], [`Checking ${rts} buses against transport safety norms`, 'bus'], [`Checking ${V.fmt.num(st)} staff for police verification & CPD`, 'users'], ['Checking CCTV coverage, retention & committees', 'video']];
    for (const [t, ic] of steps) {
      box.insertAdjacentHTML('beforeend', `<div class="li" style="padding:9px 2px"><span class="ico ai">${V.icon(ic, 16)}</span><div class="t"><b style="font-weight:500">${V.esc(t)}</b></div><span class="muted">${V.icon('refresh', 15, 'cmp-spin')}</span></div>`);
      await V.ai.think(260, 480);
      const last = box.lastElementChild.lastElementChild; last.innerHTML = `<span style="color:var(--good)">${V.icon('check', 16)}</span>`;
    }
    const found = findings(ids); const added = addTasks(found);
    const hi = added.filter((t) => t.pri === 'High').length;
    V.log(`AI compliance scan: ${found.length} findings, ${added.length} new tasks (${hi} high)`, { module: M });
    if (hi) V.notify({ title: `Compliance scan raised ${hi} high-priority task${hi > 1 ? 's' : ''}`, text: added.filter((t) => t.pri === 'High').slice(0, 2).map((t) => t.title).join(' · '), tone: 'warn', icon: 'scale', href: 'compliance', schoolId: V.isGroup() ? null : V.state.ui.school });
    V.refresh();
    const sum = m.el.querySelector('#cmp-sum');
    if (!sum) return;
    await V.ai.typewrite(sum, V.md(`Found **${found.length} issues** across ${ids.length > 1 ? ids.length + ' campuses' : S(ids[0]).short}. **${added.length} new task${added.length === 1 ? '' : 's'}** created with owners and due dates${found.length - added.length ? `; ${found.length - added.length} were already being tracked` : ''}. ${hi ? `**${hi} are high priority** — mostly lapsed certificates and transport documents.` : 'Nothing critical outstanding.'}`));
    const nb = m.el.querySelector('#cmp-new');
    if (nb) nb.innerHTML = added.length ? `<div class="list" style="margin:0 -24px">${added.slice(0, 8).map((t) => `<div class="li"><span class="ico ${t.pri === 'High' ? 'bad' : 'warn'}">${V.icon('alert', 15)}</span><div class="t"><b>${V.esc(t.title)}</b><small>${V.esc(campusName(t.schoolId))} · ${V.esc(t.owner)} · due ${V.fmt.date(t.due)}</small></div>${V.ui.badge(t.pri, t.pri === 'High' ? 'bad' : 'warn')}</div>`).join('')}</div>${added.length > 8 ? `<p class="muted mt-s">+${added.length - 8} more in the task list</p>` : ''}` : '';
  }

  /* ----------------------------------------------------------- forms */
  function uploadForm(doc) {
    const sid = doc ? doc.schoolId : V.activeSchoolId(); const s = S(sid);
    const opts = V.db.all('compItems').filter((d) => d.schoolId === sid && CATMAP[d.key] && CATMAP[d.key].kind === 'doc').map((d) => ({ value: d.key, label: CATMAP[d.key].short }));
    const fields = [
      { key: 'key', label: 'Document', type: 'select', options: opts, required: true, aliases: ['document', 'certificate for', 'upload'] },
      { key: 'ref', label: 'Certificate / reference no.', required: true, aliases: ['number', 'certificate number', 'reference', 'ref no'] },
      { key: 'auth', label: 'Issuing authority', span: 2, aliases: ['issued by', 'authority', 'issuer'] },
      { key: 'issued', label: 'Issued on', type: 'date', required: true, aliases: ['issued on', 'issue date', 'dated'] },
      { key: 'expires', label: 'Valid till', type: 'date', hint: 'Leave blank if it does not expire', aliases: ['valid till', 'valid until', 'expires on', 'expiry', 'validity'] },
      { key: 'note', label: 'Note for the vault', type: 'textarea', rows: 2, aliases: ['note', 'remarks'] },
    ];
    let file = null;
    V.ui.form({
      title: doc ? `Upload — ${CATMAP[doc.key].short}` : 'Upload a certificate', sub: `${s.name}, ${s.campus} · stored in the compliance vault and linked to the public disclosure page`,
      voiceSample: 'document Fire NOC, number FSC 2026 4471, issued by Delhi Fire Service, issued on 2 December 2026, valid till 1 December 2029',
      values: doc ? { key: doc.key, ref: doc.d.ref || '', auth: doc.auth, issued: doc.d.issued || '', expires: doc.d.expires || '' } : {},
      fields, submitLabel: 'Save to vault', submitIcon: 'upload',
      onOpen: (m) => {
        m.el.querySelector('.fgrid').insertAdjacentHTML('beforebegin', `<div class="cmp-drop"><input type="file" accept=".pdf,.jpg,.jpeg,.png" hidden><span class="ico">${V.icon('file', 18)}</span><div class="t"><b class="cmp-fn">Attach the scanned certificate</b><small>PDF or photo — AI reads the issuer, number and validity for you</small></div>${B('Choose file', { kind: 'soft', size: 'sm', icon: 'upload', act: 'cmp-file' })}${B('Read with AI', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'cmp-read' })}</div>`);
        const inp = m.el.querySelector('.cmp-drop input');
        const read = async () => {
          const key = m.el.querySelector('[name="key"]').value || (doc && doc.key) || opts[0].value; const c = CATMAP[key];
          const fn = m.el.querySelector('.cmp-fn'); fn.textContent = `Reading ${file ? file.name : c.short.toLowerCase() + '.pdf'}…`;
          await V.ai.think(700, 1100);
          const iss = V.today, y = iss.getFullYear();
          const vals = { key, ref: `${{ B6: 'FSC', B5: 'BSC', B8: 'WHS', S1: 'EIA', S4: 'FSSAI' }[key] || key}/${y}/${1000 + (V.hash(key + sid + y) % 8999)}`, auth: authOf(c, sid), issued: V.iso(iss), expires: c.yrs ? V.iso(V.addDays(iss, c.yrs * 365 - 1)) : '' };
          fields.forEach((f, i) => { if (vals[f.key] != null) setTimeout(() => V.ui.setField(m.el, f, vals[f.key], true), i * 110); });
          fn.textContent = `${file ? file.name : c.short + ' (sample scan)'} · read by AI · 4 fields, 97% confidence`;
          V.toast('AI read the certificate — check the dates before saving', { tone: 'ai' });
        };
        V.bind(m.el, { 'cmp-file': () => inp.click(), 'cmp-read': read });
        inp.addEventListener('change', () => { file = inp.files[0] || null; if (file) read(); });
      },
      onSubmit: (v) => {
        const rec = V.db.find('compItems', (d) => d.schoolId === sid && d.key === v.key); if (!rec) return false;
        const c = CATMAP[v.key];
        Object.assign(rec, { ref: v.ref, issued: v.issued, expires: v.expires || null, auth: v.auth || null, note: v.note || '', upd: V.iso(V.today), st: null, file: { n: file ? file.name : `${c.short.toLowerCase().replace(/[^a-z]+/g, '-')}-${S(sid).code.toLowerCase()}-${V.today.getFullYear()}.pdf`, kb: file ? Math.max(1, Math.round(file.size / 1024)) : 640, at: nowMs(), by: V.role().name } });
        V.save();
        const n = closeLinked(sid, `doc|${v.key}`);
        V.log(`Uploaded ${c.short} (${v.ref}) for ${S(sid).short}${v.expires ? ', valid till ' + V.fmt.date(v.expires) : ''}`, { module: M, schoolId: sid });
        V.toast(`**${c.short}** saved to the vault${n ? ` · ${n} linked task closed` : ''}`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  function taskForm() {
    const fields = [
      { key: 'title', label: 'What needs doing', required: true, span: 2, aliases: ['task', 'title', 'what'] },
      ...(V.isGroup() ? [{ key: 'sid', label: 'Campus', type: 'select', options: V.schools().map((s) => ({ value: s.id, label: s.short })), required: true, aliases: ['campus', 'school', 'at'] }] : []),
      { key: 'area', label: 'Area', type: 'select', options: ['CBSE', 'Safety', 'Transport', 'UDISE+', 'DPDP', 'Child safety', 'People', 'Statutory'], required: true, aliases: ['area', 'category'] },
      { key: 'role', label: 'Owner', type: 'select', options: ['Principal', 'Vice Principal', 'Admin Officer', 'Accountant', 'Estate Manager', 'IT Administrator', 'Counsellor'], required: true, aliases: ['owner', 'assign to', 'assigned to'] },
      { key: 'due', label: 'Due by', type: 'date', required: true, value: V.iso(V.addDays(V.today, 7)), aliases: ['due', 'by', 'deadline'] },
      { key: 'pri', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'], value: 'Medium', aliases: ['priority'] },
    ];
    V.ui.form({ title: 'New compliance task', sub: 'Tracked with the AI-generated tasks; the owner gets an app notification', fields, voiceSample: 'task get the lift licence renewed, area safety, owner estate manager, due 20 December, priority high', submitLabel: 'Create task', submitIcon: 'plus',
      onSubmit: (v) => { const sid = v.sid || V.activeSchoolId(); const t = V.db.add('compTasks', { schoolId: sid, key: 'manual|' + Date.now().toString(36), title: v.title, area: v.area, role: v.role, owner: ownerOf(sid, v.role), due: v.due, pri: v.pri || 'Medium', status: 'Open', src: 'Manual', at: nowMs(), doneAt: null }); V.log(`Compliance task created: ${t.title} → ${t.owner}`, { module: M, schoolId: sid }); V.toast(`Task assigned to **${t.owner}**`, { tone: 'good' }); V.refresh(); } });
  }
  function trainingForm(sid) {
    sid = sid || V.activeSchoolId();
    V.ui.form({ title: 'Schedule safety training', sub: `${S(sid).name}, ${S(sid).campus} · added to the school calendar`, voiceSample: 'training POCSO refresher on 12 December at 2 pm for non-teaching staff, trainer school counsellor',
      fields: [
        { key: 'kind', label: 'Training', type: 'select', options: ['POCSO refresher', 'First aid & CPR', 'Fire warden drill', 'Bus attendant safety', 'Cyber safety for staff'], value: 'POCSO refresher', required: true, aliases: ['training', 'session', 'course'] },
        { key: 'aud', label: 'Audience', type: 'select', options: ['All staff', 'Teaching staff', 'Non-teaching staff', 'Drivers & attendants', 'Untrained staff only'], value: 'Untrained staff only', aliases: ['for', 'audience'] },
        { key: 'date', label: 'Date', type: 'date', required: true, value: V.iso(V.addDays(V.today, 6)), aliases: ['on', 'date'] },
        { key: 'time', label: 'Time', type: 'time', value: '14:00', aliases: ['at', 'time'] },
        { key: 'trainer', label: 'Trainer', span: 2, value: ownerOf(sid, 'Counsellor'), aliases: ['trainer', 'by'] },
      ], submitLabel: 'Schedule', submitIcon: 'calendar',
      onSubmit: (v) => { V.db.add('events', { schoolId: sid, date: v.date, time: v.time || '14:00', title: `${v.kind} — ${v.aud.toLowerCase()}`, type: 'Safety', venue: 'Conference room' }); addTasks([{ sid, key: 'train|' + v.kind.split(' ')[0].toLowerCase(), title: `Run ${v.kind} (${V.fmt.date(v.date)})`, area: 'Child safety', role: 'Counsellor', due: v.date, pri: 'Medium' }], 'Manual'); V.log(`Scheduled ${v.kind} for ${v.aud.toLowerCase()} on ${V.fmt.date(v.date)}`, { module: M, schoolId: sid }); V.toast(`**${v.kind}** scheduled for ${V.fmt.date(v.date, 'day')} · invites sent`, { tone: 'good' }); V.refresh(); } });
  }
  function meetingForm(sid, which) {
    const p = prof(sid);
    V.ui.form({ title: `Record ${which === 'icc' ? 'Internal Committee' : 'POCSO committee'} meeting`, sub: `${S(sid).short} · minutes are stored confidentially`, voiceSample: 'meeting held on 4 December, 6 members present, minutes reviewed two concerns and approved the child safety audit',
      fields: [{ key: 'date', label: 'Held on', type: 'date', value: V.iso(V.today), required: true, aliases: ['held on', 'date', 'on'] }, { key: 'n', label: 'Members present', type: 'number', value: 5, aliases: ['members present', 'present', 'members'] }, { key: 'min', label: 'Summary of minutes', type: 'textarea', required: true, aliases: ['minutes', 'summary', 'discussed'] }],
      submitLabel: 'Save minutes', onSubmit: (v) => { p[which].meet = v.date; V.save(); V.log(`${which === 'icc' ? 'Internal Committee' : 'POCSO committee'} meeting recorded (${v.n} present)`, { module: M, schoolId: sid }); V.toast('Minutes saved · next meeting reminder set for 90 days', { tone: 'good' }); V.refresh(); } });
  }
  function processorForm() {
    V.ui.form({ title: 'Add a data processor', sub: 'Every vendor that touches student or parent data needs a processing agreement', voiceSample: 'vendor Vidhya Canteen Pay, service cashless canteen wallet, data student name and wallet balance, location India, agreement sent',
      fields: [{ key: 'name', label: 'Vendor', required: true, aliases: ['vendor', 'processor', 'company'] }, { key: 'svc', label: 'Service', required: true, aliases: ['service', 'for'] }, { key: 'data', label: 'Personal data shared', span: 2, required: true, aliases: ['data', 'shares'] }, { key: 'loc', label: 'Data location', value: 'India', aliases: ['location', 'stored in'] }, { key: 'dpa', label: 'Agreement', type: 'select', options: ['Not started', 'Sent', 'Signed'], value: 'Sent', aliases: ['agreement', 'dpa'] }],
      submitLabel: 'Add processor', onSubmit: (v) => { V.db.add('dpdpProcessors', { name: v.name, svc: v.svc, data: v.data, loc: v.loc || 'India', dpa: v.dpa || 'Not started', audit: null }); V.log(`Data processor added: ${v.name} (${v.svc})`, { module: M, schoolId: null }); V.toast(`**${v.name}** added to the processors register`, { tone: 'good' }); V.refresh(); } });
  }

  async function extensionDraft(sid) {
    const s = S(sid), p = prof(sid), st = staffOf(sid); const list = activeOf(sid); const sc = scoreOf(sid);
    const teach = st.filter((x) => ['PGT', 'TGT', 'PRT', 'NTT'].includes(x.role)).length; const secs = s.grades.length * s.sections;
    const m = V.ui.modal({ title: 'Affiliation extension — draft covering letter', sub: `${s.name}, ${s.campus} · Aff. ${s.affiliation} · drafted from live data`, size: 'lg', body: '<div class="cmp-letter" id="cmp-let"></div>',
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Print', kind: 'soft', icon: 'printer', keepOpen: true, onClick: () => V.ui.print('Affiliation extension', `<div style="white-space:pre-wrap;line-height:1.7;font-size:13.5px">${V.esc(txt)}</div>`) }, { label: 'Add to task list', icon: 'check', onClick: () => { addTasks([{ sid, key: 'aff|ext', title: `Submit affiliation extension application (valid till ${V.fmt.date(p.aff.validTo)})`, area: 'CBSE', role: 'Principal', due: V.iso(V.addDays(V.today, 21)), pri: 'High' }], 'AI draft'); V.log(`Affiliation extension draft prepared for ${s.short}`, { module: M, schoolId: sid }); V.toast('Draft saved · task created for the principal', { tone: 'good' }); V.refresh(); } }] });
    const txt = `To\nThe Secretary, Central Board of Secondary Education\n\nSubject: Application for extension of affiliation — ${s.name}, ${s.campus} (Affiliation No. ${s.affiliation}, School Code ${p.code})\n\nRespected Sir/Madam,\n\nThe school's affiliation (${p.aff.type}, ${p.aff.level}) is valid till ${V.fmt.date(p.aff.validTo)}. We request extension of affiliation and submit the following position as on ${V.fmt.date(V.today)}:\n\n• Enrolment: ${V.fmt.num(list.length)} students in ${secs} sections; ${list.filter((x) => x.rte).length} admitted under RTE Section 12(1)(c).\n• Teachers: ${teach} (teacher–section ratio ${(teach / secs).toFixed(2)}); ${st.filter((x) => x.verification === 'Verified').length} of ${st.length} staff police-verified.\n• Safety: Fire NOC ${stOf(V.db.find('compItems', (d) => d.schoolId === sid && d.key === 'B6')).toLowerCase()}, building safety certificate ${stOf(V.db.find('compItems', (d) => d.schoolId === sid && d.key === 'B5')).toLowerCase()}; ${cctvOf(sid).cams} CCTV cameras with ${cctvOf(sid).days}-day retention.\n• Mandatory Public Disclosure (Appendix IX): ${Math.round(sc.parts.cbse * 100)}% complete on the school website.\n\nSelf-attested copies of the documents listed in Appendix IX are enclosed. We undertake to abide by the Affiliation Bye-Laws, 2018.\n\nYours faithfully,\n${s.principal}\nPrincipal`;
    await V.ai.think(400, 700);
    const el = m.el.querySelector('#cmp-let'); if (el) await V.ai.typewrite(el, V.esc(txt));
  }

  function exportCsv(name, cols, rows) {
    const csv = [cols.map((c) => c[0]).join(','), ...rows.map((r) => cols.map((c) => `"${String(c[1](r) ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `${name}-${V.iso(V.today)}.csv`; a.click();
  }

  /* ------------------------------------------------------------ insights */
  function insights(tab) {
    const ids = sids(); const docs = docsIn(ids); const out = [];
    const lapsed = docs.filter((d) => d.kind === 'doc' && (d.status === 'Expired' || d.status === 'Missing'));
    const outdated = docs.filter((d) => d.kind === 'data' && d.status !== 'Published');
    const list = V.db.scope('students', (s) => s.status === 'Active'); const ap = apaarStats(list), cs = consentStats(list);
    const lowRet = ids.filter((id) => cctvOf(id).days < 15);
    const affSoon = ids.map((id) => ({ id, p: prof(id) })).filter((x) => x.p && dleft(x.p.aff.validTo) < 400);
    const badRoutes = V.db.scope('routes').filter((rt) => Object.values(routeChecks(rt)).some((v) => !v));
    const procs = V.db.all('dpdpProcessors').filter((p) => p.dpa !== 'Signed');
    const consentable = ap.list.filter((s) => s.consent);
    const ins = {
      lapsed: lapsed.length && { tone: 'bad', text: `**${lapsed.length} certificate${lapsed.length > 1 ? 's are' : ' is'} lapsed or missing**${V.isGroup() ? '' : ''} — ${lapsed.slice(0, 3).map((d) => `${d.short}${V.isGroup() ? ' (' + campusName(d.schoolId) + ')' : ''}`).join(', ')}. ${(() => { const n = lapsed.filter((d) => d.c.mpd).length; return n ? `An inspection today would flag ${n} disclosure gap${n > 1 ? 's' : ''}.` : 'None are on the public disclosure list, but owners should renew before an audit.'; })()}`, action: { label: 'Create renewal tasks', icon: 'check', run: () => { const a = addTasks(lapsed.map((d) => ({ sid: d.schoolId, key: `doc|${d.key}`, title: `${d.status === 'Missing' ? 'Upload' : 'Renew'} ${d.short}`, area: d.area, role: d.ownerRole, due: V.iso(V.addDays(V.today, 7)), pri: 'High' }))); V.log(`Created ${a.length} renewal tasks for lapsed certificates`, { module: M }); V.notify({ title: `${a.length} renewal tasks assigned`, text: 'Owners notified on the staff app with the document checklist.', tone: 'warn', icon: 'scale', href: 'compliance/documents' }); setTimeout(V.refresh, 900); return `${a.length || 'No'} new renewal task${a.length === 1 ? '' : 's'} — owners notified`; } }, secondary: { label: 'Vault', go: 'compliance/documents' } },
      retention: lowRet.length && { tone: 'bad', text: `**${lowRet.map((id) => campusName(id)).join(', ')}** keep only **${cctvOf(lowRet[0]).days} days** of CCTV footage. The CBSE circular requires at least 15 days; the NVR has headroom for 30.`, action: { label: 'Set retention to 30 days', icon: 'video', run: () => { lowRet.forEach((id) => { prof(id).cctv.days = 30; closeLinked(id, 'cctv|days'); }); V.save(); V.log(`CCTV retention raised to 30 days at ${lowRet.map(campusName).join(', ')}`, { module: M }); setTimeout(V.refresh, 900); return 'NVR retention set to 30 days — verified on the recorder'; } } },
      apaar: ap.board && { tone: 'warn', text: `**${ap.board} students in classes 9–12** have no APAAR ID. **${consentable.filter((s) => V.gradeIndex(s.grade) >= 11).length}** already have parental consent, so they can be generated through UDISE+ right now.`, action: { label: 'Generate for consented', icon: 'id', run: () => { const n = genApaar(consentable.filter((s) => V.gradeIndex(s.grade) >= 11)); setTimeout(V.refresh, 900); return `${n} APAAR IDs generated via UDISE+ · ${ap.board - n} still need consent`; } }, secondary: { label: 'Fix list', go: 'students/ids' } },
      aff: affSoon.length && { tone: 'info', text: `**${affSoon.map((x) => campusName(x.id)).join(', ')}** affiliation is valid till **${V.fmt.date(affSoon[0].p.aff.validTo)}** (${dleft(affSoon[0].p.aff.validTo)} days). I can draft the extension application from live enrolment, staff and safety data.`, action: { label: 'Start extension file', icon: 'check', run: () => { const x = affSoon[0]; const n = addTasks([{ sid: x.id, key: 'aff|ext', title: `Prepare affiliation extension file (valid till ${V.fmt.date(x.p.aff.validTo)})`, area: 'CBSE', role: 'Principal', due: V.iso(V.addDays(V.today, 30)), pri: 'High' }], 'AI'); V.log(`Affiliation extension file started for ${campusName(x.id)}`, { module: M, schoolId: x.id }); setTimeout(V.refresh, 900); return n.length ? `Extension task assigned to ${n[0].owner} · Appendix IX checklist attached` : 'Extension file already in progress'; } }, secondary: { label: 'Draft letter', run: () => extensionDraft(affSoon[0].id) } },
      outdated: outdated.length && { tone: 'warn', text: `**${outdated.length} disclosure item${outdated.length > 1 ? 's are' : ' is'} out of date** on the public MPD page — ${outdated.slice(0, 2).map((d) => `${d.name}${V.isGroup() ? ' (' + campusName(d.schoolId) + ')' : ''}`).join('; ')}. Vidyora already holds the current values.`, action: { label: 'Auto-fill & republish', icon: 'sparkles', run: () => { outdated.filter((d) => d.status === 'Outdated').forEach((d) => { d.d.st = null; d.d.upd = V.iso(V.today); closeLinked(d.schoolId, `data|${d.key}`); }); V.save(); V.log(`Auto-filled ${outdated.length} MPD items from live data and republished`, { module: M }); setTimeout(V.refresh, 900); return `${outdated.filter((d) => d.status === 'Outdated').length} items refreshed · MPD page republished`; } } },
      routes: badRoutes.length && { tone: 'warn', text: `**${badRoutes.length} bus${badRoutes.length > 1 ? 'es' : ''}** fail at least one transport norm — e.g. Route ${badRoutes[0].no}${V.isGroup() ? ' (' + campusName(badRoutes[0].schoolId) + ')' : ''}: ${Object.entries(routeChecks(badRoutes[0])).filter(([, v]) => !v).map(([k]) => CHECK_LABEL[k]).join(', ')}.`, action: { label: 'Raise fix tasks', icon: 'bus', run: () => { const a = addTasks(findings(ids).filter((f) => f.key.startsWith('route|'))); V.log(`Raised ${a.length} transport compliance tasks`, { module: M }); setTimeout(V.refresh, 900); return `${a.length} tasks raised for the estate & transport desk`; } }, secondary: { label: 'Safety', go: 'compliance/safety' } },
      consent: cs.miss && { tone: 'info', text: `**${V.fmt.num(cs.miss)} families** (${pc(1 - cs.rate)}) haven’t given verifiable parental consent. The DPDP Rules apply from about May 2027 — **${dleft(DPDP_DEADLINE)} days** to close the gap.`, action: { label: 'Send consent requests', icon: 'send', run: () => { const n = sendConsent(cs.list); setTimeout(V.refresh, 900); return `${n} consent requests sent (DigiLocker link + OTP)`; } } },
      dpa: procs.length && { tone: 'warn', text: `**${procs.length} data processors** handle student data without a signed processing agreement — ${procs.map((p) => p.name).slice(0, 2).join(', ')}.`, action: { label: 'Send agreements', icon: 'send', run: () => { procs.forEach((p) => { if (p.dpa === 'Not started') p.dpa = 'Sent'; }); V.save(); V.log(`Processing agreements sent to ${procs.length} vendors`, { module: M, schoolId: null }); setTimeout(V.refresh, 900); return `Agreements sent to ${procs.length} vendors for e-signature`; } } },
    };
    const order = { overview: ['lapsed', 'retention', 'apaar', 'aff'], cbse: ['aff', 'outdated', 'lapsed'], udise: ['apaar', 'consent'], dpdp: ['consent', 'dpa', 'retention'], safety: ['retention', 'routes', 'lapsed'], documents: ['lapsed', 'outdated', 'aff'] }[tab] || ['lapsed', 'apaar'];
    order.forEach((k) => { if (ins[k]) out.push(ins[k]); });
    if (out.length < 2) ['routes', 'consent', 'outdated', 'dpa'].forEach((k) => { if (out.length < 3 && ins[k] && !out.includes(ins[k])) out.push(ins[k]); });
    return out.slice(0, 4);
  }
  function genApaar(list) {
    let n = 0;
    list.forEach((s) => { if (!s.apaar && s.consent) { s.apaar = String(100000000000 + (V.hash(s.id + 'apaar') % 899999999999)); n++; } });
    V.save(); V.log(`Generated ${n} APAAR IDs via UDISE+ for consented students`, { module: M });
    return n;
  }
  function sendConsent(list) {
    const d = V.iso(V.today); let n = 0;
    list.forEach((s) => { if (!s.consent && !s.consentReq) { s.consentReq = d; n++; } });
    V.save(); V.log(`DPDP consent requests sent to ${n} families`, { module: M });
    if (n) V.notify({ title: `${n} parental consent requests sent`, text: 'Verifiable consent via DigiLocker + OTP. Responses sync automatically.', tone: 'info', icon: 'shield-check', href: 'compliance/dpdp' });
    return n;
  }

  /* -------------------------------------------------------------- render */
  function render(root, ctx) {
    const tab = ctx.sub || 'overview';
    V.css(M, CSS);
    const open = V.db.scope('compTasks', (t) => t.status === 'Open');
    const docs = docsIn(sids());
    const pg = V.ui.page(root, {
      title: 'Compliance <b>radar</b>',
      sub: [`${docs.filter((d) => d.kind === 'doc').length} certificates · ${MPD_KEYS.length} disclosure items per campus`, `${open.length} open tasks`],
      tabs: [{ id: 'overview', label: 'Overview' }, { id: 'cbse', label: 'CBSE & MPD' }, { id: 'udise', label: 'UDISE+ & APAAR' }, { id: 'dpdp', label: 'DPDP' }, { id: 'safety', label: 'Safety' }, { id: 'documents', label: 'Documents', count: docs.filter((d) => d.status === 'Expired' || d.status === 'Missing').length || null }],
      tab,
      actions: [{ label: 'Upload certificate', icon: 'upload', kind: 'soft', onClick: () => uploadForm() }, { label: 'Run compliance scan', icon: 'sparkles', kind: 'brand', onClick: () => runScan() }],
    });
    V.ai.strip(pg.ai, insights(tab));
    ({ overview: tOverview, cbse: tCbse, udise: tUdise, dpdp: tDpdp, safety: tSafety, documents: tDocs }[tab] || tOverview)(pg, ctx);
  }

  function tOverview(pg) {
    const ids = sids();
    const sc = ids.map((id) => Object.assign({ id, s: S(id) }, scoreOf(id)));
    const avg = Math.round(V.avg(sc, (x) => x.score)); const prev = Math.round(V.avg(sc, (x) => x.prev));
    const docs = docsIn(ids);
    const soon = docs.filter((d) => d.kind === 'doc' && d.left != null && d.left >= 0 && d.left <= 30);
    const lapsed = docs.filter((d) => d.kind === 'doc' && (d.status === 'Expired' || d.status === 'Missing'));
    const tasks = V.db.scope('compTasks');
    const open = tasks.filter((t) => t.status === 'Open');
    const list = V.db.scope('students', (s) => s.status === 'Active'); const ap = apaarStats(list), cs = consentStats(list);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Readiness score', value: avg, suffix: '/ 100', delta: `${avg - prev >= 0 ? '+' : ''}${avg - prev} vs last month`, tone: avg >= prev ? 'good' : 'bad', icon: 'scale' },
      { label: 'Open tasks', value: open.length, sub: `${open.filter((t) => t.pri === 'High').length} high · ${open.filter((t) => dleft(t.due) < 0).length} overdue`, icon: 'clipboard-check' },
      { label: 'Expiring ≤ 30 days', value: soon.length, sub: soon[0] ? `next: ${soon.sort((a, b) => a.left - b.left)[0].short}` : 'nothing due', href: 'compliance/documents', icon: 'clock' },
      { label: 'Lapsed or missing', value: lapsed.length, sub: 'certificates', tone: 'bad', href: 'compliance/documents', icon: 'alert' },
      { label: 'APAAR coverage', value: ap.rate, fmt: 'pct', sub: `${V.fmt.num(ap.miss)} pending`, href: 'compliance/udise', icon: 'id' },
      { label: 'Parental consent', value: cs.rate, fmt: 'pct', sub: `${V.fmt.num(cs.miss)} families left`, href: 'compliance/dpdp', icon: 'shield-check' },
    ])}
    <div class="grid g-32 mt">
      ${V.ui.panel({ title: V.isGroup() ? 'Readiness by campus' : 'Inspection readiness', sub: V.isGroup() ? 'Weighted score from live records · click a campus to drill in' : 'Weighted score from live records, not self-assessment', right: B('How it’s scored', { kind: 'ghost', size: 'sm', icon: 'info', act: 'how' }), body: `<div id="cmp-rings"></div><div class="cmp-sub-h">Where points are lost<span>score · points lost of 100</span></div><div id="cmp-parts"></div>` })}
      ${V.ui.panel({ title: 'Upcoming expiries', sub: 'Lapsed items first, then the next 90 days', flush: true, body: '<div id="cmp-exp"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Tasks & open gaps', sub: 'From AI scans and manual entries · owners are notified on the staff app', right: B('New task', { kind: 'soft', size: 'sm', icon: 'plus', act: 'newtask' }) + B('Run scan', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'scan' }), flush: true, body: '<div id="cmp-tt"></div>' })}`;
    // rings
    const rings = pg.body.querySelector('#cmp-rings');
    const weakest = (x) => PARTS.map(([k, l, w, sh]) => ({ l, sh, lost: (1 - x.parts[k]) * w })).sort((a, b) => b.lost - a.lost)[0];
    if (V.isGroup()) rings.innerHTML = `<div class="cmp-rings" style="grid-template-columns:repeat(${sc.length},1fr)">${V.sortBy(sc, (x) => x.score, -1).map((x) => `<div class="cmp-ring clk" data-act="sw" data-id="${x.id}">${V.chart.ring(x.score / 100, { size: 84, stroke: 8, label: String(x.score), fs: 19, color: x.score >= 90 ? 'var(--good)' : x.score >= 80 ? 'var(--s4)' : 'var(--bad)' })}<div><b>${V.esc(x.s.short)}</b><small>${x.score === x.prev ? 'No change' : (x.score > x.prev ? '+' : '−') + Math.abs(x.score - x.prev)} vs last month</small><small class="cmp-weak">Weakest: ${V.esc(weakest(x).sh)}</small></div></div>`).join('')}</div>`;
    else { const x = sc[0]; rings.innerHTML = `<div class="cmp-hero">${V.chart.ring(x.score / 100, { size: 116, stroke: 11, label: String(x.score), fs: 28, color: x.score >= 90 ? 'var(--good)' : x.score >= 80 ? 'var(--s4)' : 'var(--bad)' })}<div><div class="big-num" style="font-size:34px"><b>${x.score}</b><span class="muted" style="font-size:18px;font-weight:450"> / 100</span></div><p class="muted mt-s">${x.score >= 90 ? 'Inspection-ready.' : `${Math.max(1, Math.ceil((90 - x.score) / 3))} fixes away from inspection-ready (90+).`} ${x.score === x.prev ? 'Unchanged from' : x.score > x.prev ? `Up ${x.score - x.prev} points from` : `Down ${x.prev - x.score} points from`} last month.</p><p class="ink2 mt-s" style="font-size:13px">Biggest drag: <b>${V.esc(weakest(x).l)}</b> (−${weakest(x).lost.toFixed(1)} pts)</p></div></div>`; }
    const parts = PARTS.map(([k, l, w, sh]) => { const v = V.avg(sc, (x) => x.parts[k]); return { label: sh, value: v * 100, lost: (1 - v) * w }; });
    V.chart.hbar(pg.body.querySelector('#cmp-parts'), { items: V.sortBy(parts, (p) => p.lost, -1).map((p) => ({ label: p.label, value: p.value, display: `${Math.round(p.value)}% · −${p.lost.toFixed(1)}`, color: p.value >= 90 ? 'var(--good)' : p.value >= 75 ? 'var(--s4)' : 'var(--bad)' })), max: 100 });
    // tasks
    const pri = { High: 0, Medium: 1, Low: 2 };
    const t = V.ui.table(pg.body.querySelector('#cmp-tt'), {
      rows: V.sortBy(tasks, (x) => (x.status === 'Open' ? 0 : 10) + pri[x.pri] + (dleft(x.due) < 0 ? -1 : 0)), pageSize: 8, searchKeys: ['title', 'owner', 'area'], search: 'Search tasks, owners…',
      filters: [{ key: 'status', label: 'Any status', options: ['Open', 'Done'] }, { key: 'pri', label: 'Priority', options: ['High', 'Medium', 'Low'] }, { key: 'area', label: 'Area', options: (rows) => [...new Set(rows.map((r) => r.area))].sort() }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'title', label: 'Task', render: (x) => `<b style="font-weight:540;${x.status === 'Done' ? 'text-decoration:line-through;color:var(--ink-3)' : ''}">${V.esc(x.title)}</b><div class="muted" style="font-size:12px">${V.esc(x.area)}${V.isGroup() ? ' · ' + V.esc(campusName(x.schoolId)) : ''} · ${V.esc(x.src)}</div>` },
        { key: 'owner', label: 'Owner', render: (x) => V.ui.who(x.owner, x.role) },
        { key: 'due', label: 'Due', sort: true, render: (x) => x.status === 'Done' ? `<span class="muted">Closed ${V.fmt.date(x.doneAt, 'short')}</span>` : `<div>${V.fmt.date(x.due, 'short')}</div>${dleft(x.due) < 0 ? V.ui.badge(`${-dleft(x.due)} d overdue`, 'bad') : dleft(x.due) <= 3 ? V.ui.badge(dleft(x.due) ? `in ${dleft(x.due)} d` : 'today', 'warn') : ''}` },
        { key: 'pri', label: 'Priority', render: (x) => V.ui.badge(x.pri, x.pri === 'High' ? 'bad' : x.pri === 'Medium' ? 'warn' : 'neutral') },
        { key: 'x', label: '', align: 'r', render: (x) => x.status === 'Open' ? `<div class="row gap-s" style="justify-content:flex-end">${B('', { kind: 'ghost', size: 'xs', icon: 'bell', tip: 'Nudge owner', attrs: 'data-ract="nudge"' })}${B('Close', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="close"' })}</div>` : B('Reopen', { kind: 'ghost', size: 'xs', attrs: 'data-ract="reopen"' }) },
      ],
      actions: {
        close: (x) => { x.status = 'Done'; x.doneAt = nowMs(); V.save(); V.log(`Closed compliance task: ${x.title}`, { module: M, schoolId: x.schoolId }); V.toast(`Closed — **${x.title}**`, { tone: 'good' }); V.refresh(); },
        reopen: (x) => { x.status = 'Open'; x.doneAt = null; V.save(); V.log(`Reopened compliance task: ${x.title}`, { module: M, schoolId: x.schoolId }); V.toast('Task reopened', { tone: 'warn' }); V.refresh(); },
        nudge: (x) => { V.log(`Nudged ${x.owner} on: ${x.title}`, { module: M, schoolId: x.schoolId }); V.toast(`Reminder sent to **${x.owner}** on the staff app`, { tone: 'good' }); },
      },
      bulk: [{ label: 'Close', icon: 'check', run: (rows) => { rows.forEach((x) => { x.status = 'Done'; x.doneAt = nowMs(); }); V.save(); V.log(`Closed ${rows.length} compliance tasks`, { module: M }); V.toast(`${rows.length} tasks closed`, { tone: 'good' }); V.refresh(); } }, { label: 'Nudge owners', icon: 'bell', run: (rows) => { V.log(`Nudged owners of ${rows.length} tasks`, { module: M }); V.toast(`${rows.length} reminders sent`, { tone: 'good' }); } }],
      selectable: true, empty: 'No tasks — run a scan to check',
    });
    t.setFilter('status', 'Open');
    // expiries
    const exp = V.sortBy(docs.filter((d) => d.kind === 'doc' && (d.status === 'Expired' || d.status === 'Missing' || (d.left != null && d.left <= 90))), (d) => (d.status === 'Missing' ? -9999 : d.left));
    pg.body.querySelector('#cmp-exp').innerHTML = exp.length ? `<div class="list">${exp.slice(0, 9).map((d) => `<div class="li"><span class="ico ${TONE[d.status] === 'good' ? 'info' : TONE[d.status]}">${V.icon(d.status === 'Missing' ? 'upload' : 'file', 16)}</span><div class="t"><b class="ellip">${V.esc(d.short)}</b><small class="ellip">${V.isGroup() ? V.esc(campusName(d.schoolId)) + ' · ' : ''}${d.status === 'Missing' ? 'Not on file' : V.fmt.date(d.d.expires)} · ${V.esc(d.owner)}</small></div>${d.status === 'Missing' ? V.ui.badge('Missing', 'bad') : leftBadge(d.left)}${B('', { kind: 'ghost', size: 'xs', icon: 'upload', act: 'renew', id: d.id, tip: 'Upload renewal' })}</div>`).join('')}</div>` : V.ui.empty('Nothing expires in the next 90 days', 'check-circle');
    bindCommon(pg.body);
  }

  function tCbse(pg) {
    const ids = sids(); const docs = docsIn(ids).filter((d) => d.c.mpd);
    const st = V.db.scope('staff', (x) => x.type === 'Teaching'); const tgt = cpdTarget();
    const behind = st.filter((x) => x.cpd < tgt);
    const affRows = ids.map((id) => ({ id, s: S(id), p: prof(id), mpd: V.avg(docs.filter((d) => d.schoolId === id), (d) => W[d.status]) }));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'MPD completeness', value: V.avg(docs, (d) => W[d.status]), fmt: 'pct', sub: `${docs.filter((d) => W[d.status] === 1).length} of ${docs.length} items current`, icon: 'globe' },
      { label: 'Needs attention', value: docs.filter((d) => W[d.status] < 1).length, sub: 'lapsed, expiring or outdated', tone: 'bad', icon: 'alert' },
      { label: 'Affiliation renewals ≤ 12 months', value: affRows.filter((x) => dleft(x.p.aff.validTo) < 365).length, sub: affRows.filter((x) => dleft(x.p.aff.validTo) < 365).map((x) => x.s.short).join(', ') || 'none', icon: 'award' },
      { label: 'Teacher CPD (avg hours)', value: V.avg(st, (x) => x.cpd), suffix: '/ 50', sub: `${behind.length} below pro-rata ${tgt} h`, icon: 'cap' },
    ])}
    <div class="grid ${V.isGroup() ? '' : 'g-21'} mt">
      ${V.ui.panel({ title: 'Affiliation status', sub: 'CBSE Affiliation Bye-Laws 2018 · extension files are prepared 12 months ahead', flush: true, body: '<div id="cmp-aff"></div>' })}
      ${V.isGroup() ? '' : V.ui.panel({ title: 'Teacher CPD — CBSE 50-hour annual requirement', sub: `Pro-rata target today: ${tgt} hours`, right: B('Nudge & book workshop', { kind: 'ai', size: 'sm', icon: 'send', act: 'cpd' }), body: '<div id="cmp-cpd"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Mandatory Public Disclosure — Appendix IX', sub: V.isGroup() ? 'Status of every disclosure item across campuses · hover a dot for detail' : 'What the school website shows today · values are pulled live from Vidyora', right: (V.isGroup() ? '' : B('Auto-fill from Vidyora', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'autofill' })) + B('Publish MPD page', { kind: 'soft', size: 'sm', icon: 'globe', act: 'publish' }), flush: true, body: '<div id="cmp-mpd"></div>' })}
    ${V.isGroup() ? V.ui.panel({ cls: 'mt', title: 'Teacher CPD — CBSE 50-hour annual requirement', sub: `Hours logged this session · pro-rata target today ${tgt} h`, right: B('Nudge & book workshop', { kind: 'ai', size: 'sm', icon: 'send', act: 'cpd' }), body: '<div class="chart" id="cmp-cpd"></div>' }) : ''}`;
    pg.body.querySelector('#cmp-aff').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr>${V.isGroup() ? '<th>Campus</th>' : ''}<th>Affiliation no.</th><th>Type</th><th>Valid till</th><th>Last inspection</th><th>MPD</th><th></th></tr></thead><tbody>${affRows.map((x) => `<tr>${V.isGroup() ? `<td><div class="who"><span class="cmp-sq" style="background:${x.s.color}">${x.s.code}</span><div><b>${V.esc(x.s.short)}</b><small>${V.esc(x.p.aff.level)}</small></div></div></td>` : ''}<td class="num"><b style="font-weight:560">${x.s.affiliation}</b><div class="muted" style="font-size:12px">School code ${x.p.code}${V.isGroup() ? '' : ' · ' + V.esc(x.p.aff.level)}</div></td><td>${V.ui.badge(x.p.aff.type, x.p.aff.type === 'Regular' ? 'good' : 'info')}</td><td>${V.fmt.date(x.p.aff.validTo)}<div>${leftBadge(dleft(x.p.aff.validTo))}</div></td><td>${V.fmt.date(x.p.aff.inspected)}</td><td><div class="row gap-s">${V.ui.progress(x.mpd, { w: 64, tone: x.mpd >= 0.95 ? 'good' : 'warn' })}<span class="num">${pc(x.mpd)}</span></div></td><td class="r">${B('Draft extension', { kind: dleft(x.p.aff.validTo) < 400 ? 'ai' : 'ghost', size: 'xs', icon: 'file', act: 'ext', id: x.id })}</td></tr>`).join('')}</tbody></table></div>`;
    // CPD
    const cpdEl = pg.body.querySelector('#cmp-cpd');
    const buckets = [['0–12 h', 0, 12], ['13–25 h', 13, 25], ['26–37 h', 26, 37], ['38–49 h', 38, 49], ['50 h +', 50, 999]];
    if (V.isGroup()) V.chart.bar(cpdEl, { labels: V.schools().map((s) => s.short), series: buckets.map(([l, a, b], i) => ({ name: l, values: V.schools().map((s) => st.filter((x) => x.schoolId === s.id && x.cpd >= a && x.cpd <= b).length), color: ['var(--q2)', 'var(--q3)', 'var(--q4)', 'var(--q5)', 'var(--q7)'][i] })), stacked: true, height: 230 });
    else V.chart.hbar(cpdEl, { items: buckets.map(([l, a, b], i) => ({ label: l, value: st.filter((x) => x.cpd >= a && x.cpd <= b).length, color: ['var(--q2)', 'var(--q3)', 'var(--q4)', 'var(--q5)', 'var(--q7)'][i], display: `${st.filter((x) => x.cpd >= a && x.cpd <= b).length} teachers` })) });
    // MPD
    const mpdEl = pg.body.querySelector('#cmp-mpd');
    if (V.isGroup()) {
      const by = {}; docs.forEach((d) => { by[d.schoolId + '|' + d.key] = d; });
      mpdEl.innerHTML = `<div class="twrap"><table class="tbl cmp-mx"><thead><tr><th>Item</th>${V.schools().map((s) => `<th class="c">${V.esc(s.short)}</th>`).join('')}</tr></thead><tbody>${['A', 'B', 'C', 'D', 'E'].map((sec) => `<tr class="sec"><td colspan="${V.schools().length + 1}">${SEC[sec]}</td></tr>${CAT.filter((c) => c.sec === sec).map((c) => `<tr><td>${V.esc(c.name)}</td>${V.schools().map((s) => { const d = by[s.id + '|' + c.key]; return `<td class="c">${d ? `<span class="cmp-dot" style="background:${DOT[TONE[d.status]]}" data-tip="${V.esc(`${s.short}: ${d.status}${d.kind === 'doc' && d.d.expires ? ' · till ' + V.fmt.date(d.d.expires) : ''}`)}"></span>` : '—'}</td>`; }).join('')}</tr>`).join('')}`).join('')}</tbody></table></div><div class="cmp-legend" style="padding:12px 16px"><span><span class="cmp-dot" style="background:var(--good)"></span> Current</span><span><span class="cmp-dot" style="background:var(--s4)"></span> Expiring / outdated</span><span><span class="cmp-dot" style="background:var(--bad)"></span> Lapsed / missing</span></div>`;
    } else {
      const sid = ids[0];
      V.ui.table(mpdEl, {
        rows: docs, pageSize: 40, toolbar: false,
        columns: [
          { key: 'sec', label: 'Section', render: (d) => `<span class="muted" style="font-size:12px">${V.esc(SEC[d.sec].split(' · ')[1])}</span>` },
          { key: 'name', label: 'Item', render: (d) => `<b style="font-weight:540">${V.esc(d.name)}</b><div class="muted ellip" style="font-size:12px;max-width:420px">${d.kind === 'doc' ? `${V.esc(d.d.ref || 'No reference')} · ${V.esc(d.auth)}` : V.esc(dataVal(d.key, sid))}</div>` },
          { key: 'status', label: 'Status', render: (d) => V.ui.badge(d.status, TONE[d.status]) },
          { key: 'left', label: 'Validity', render: (d) => (d.kind === 'doc' ? (d.status === 'Missing' ? '—' : leftBadge(d.left)) : `<span class="muted">Updated ${V.fmt.date(d.d.upd, 'short')}</span>`) },
          { key: 'x', label: '', align: 'r', render: (d) => (d.kind === 'doc' ? B(d.status === 'Valid' ? 'Replace' : 'Upload', { kind: d.status === 'Valid' ? 'ghost' : 'soft', size: 'xs', icon: 'upload', attrs: 'data-ract="up"' }) : B(d.status === 'Published' ? 'Refresh' : 'Auto-fill', { kind: d.status === 'Published' ? 'ghost' : 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="fill"' })) },
        ],
        actions: { up: (d) => uploadForm(d), fill: (d) => { d.d.st = null; d.d.upd = V.iso(V.today); V.save(); closeLinked(d.schoolId, `data|${d.key}`); V.log(`MPD “${d.name}” refreshed from live data`, { module: M, schoolId: d.schoolId }); V.toast(`**${d.name}** updated: ${dataVal(d.key, d.schoolId)}`, { tone: 'ai' }); V.refresh(); } },
      });
    }
    bindCommon(pg.body);
  }

  function tUdise(pg) {
    const ids = sids(); const list = V.db.scope('students', (s) => s.status === 'Active'); const ap = apaarStats(list); const cs = consentStats(list);
    const ud = ids.map((id) => ({ id, s: S(id), u: prof(id).udise }));
    const done = V.avg(ud, (x) => (x.u.prof + x.u.teach + x.u.stud) / 300);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'UDISE+ data capture', value: done, fmt: 'pct', sub: `${ud.filter((x) => x.u.cert).length} of ${ud.length} certified by head of school`, icon: 'clipboard-check' },
      { label: 'APAAR coverage', value: ap.rate, fmt: 'pct', sub: `${V.fmt.num(ap.elig - ap.miss)} of ${V.fmt.num(ap.elig)} (Class 1+)`, icon: 'id' },
      { label: 'APAAR pending', value: ap.miss, sub: `${ap.board} in board classes 9–12`, tone: 'bad', icon: 'alert' },
      { label: 'Ready to generate', value: ap.list.filter((s) => s.consent).length, sub: 'consent on file', icon: 'check-circle' },
      { label: 'PEN mapped', value: list.filter((s) => s.pen).length / (list.length || 1), fmt: 'pct', sub: 'Permanent Education Number', icon: 'link' },
    ])}
    ${V.ui.panel({ cls: 'mt', title: `UDISE+ data capture — ${V.session}`, sub: 'School profile & facilities, Teacher and Student modules · auto-fill pulls from HR, estate and SIS records', flush: true, body: '<div id="cmp-ud"></div>' })}
    <div class="grid g-32 mt">
      ${V.ui.panel({ title: V.isGroup() ? 'APAAR status by campus' : 'APAAR status by class', sub: 'One Nation One Student ID, generated through UDISE+ · students in Class 1 and above', body: '<div class="chart" id="cmp-apc"></div>' })}
      ${V.ui.panel({ title: 'Where IDs are pending', sub: 'Classes with the most students without APAAR', right: B('Open fix list', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'go', attrs: 'data-to="students/ids"' }), body: '<div id="cmp-apm"></div>' })}
    </div>`;
    pg.body.querySelector('#cmp-ud').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th>Profile & facilities</th><th>Teacher module</th><th>Student module</th><th>Certification</th><th></th></tr></thead><tbody>${ud.map((x) => { const pr = (v) => `<div class="row gap-s">${V.ui.progress(v / 100, { w: 80, tone: v >= 100 ? 'good' : v >= 85 ? 'warn' : 'bad' })}<span class="num">${v}%</span></div>`; const all = x.u.prof >= 100 && x.u.teach >= 100 && x.u.stud >= 100; return `<tr><td><b style="font-weight:560">${V.esc(x.s.short)}</b><div class="muted" style="font-size:12px">UDISE ${x.s.udise} · synced ${V.fmt.date(x.u.at, 'short')}</div></td><td>${pr(x.u.prof)}</td><td>${pr(x.u.teach)}</td><td>${pr(x.u.stud)}</td><td>${x.u.cert ? V.ui.badge('Certified', 'good') : all ? V.ui.badge('Ready to certify', 'info') : V.ui.badge('In progress', 'warn')}</td><td class="r"><div class="row gap-s" style="justify-content:flex-end">${all ? '' : B('Auto-fill', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'udfill', id: x.id })}${!x.u.cert && all ? B('Certify', { kind: 'good', size: 'xs', icon: 'check', act: 'udcert', id: x.id }) : ''}${B('', { kind: 'ghost', size: 'xs', icon: 'download', act: 'udcsv', id: x.id, tip: 'Export enrolment (CSV)' })}</div></td></tr>`; }).join('')}</tbody></table></div>`;
    const el = pg.body.querySelector('#cmp-apc');
    const grp = V.isGroup() ? V.schools().map((s) => [s.short, list.filter((x) => x.schoolId === s.id)]) : S(ids[0]).grades.filter((g) => V.gradeIndex(g) >= 3).map((g) => [g, list.filter((x) => x.grade === g)]);
    const st3 = grp.map(([, l]) => { const e = l.filter((x) => V.gradeIndex(x.grade) >= 3); return [e.filter((x) => x.apaar).length, e.filter((x) => !x.apaar && x.consent).length, e.filter((x) => !x.apaar && !x.consent).length]; });
    V.chart.bar(el, { labels: grp.map((g) => g[0]), series: [{ name: 'APAAR generated', values: st3.map((x) => x[0]), color: 'var(--good)' }, { name: 'Ready — consent on file', values: st3.map((x) => x[1]), color: 'var(--s1)' }, { name: 'Needs parental consent', values: st3.map((x) => x[2]), color: 'var(--s8)' }], stacked: true, height: 300 });
    const byCls = Object.entries(V.groupBy(ap.list, (s) => `${s.schoolId}|${s.grade}|${s.section}`)).map(([k, l]) => { const [sid, g, sec] = k.split('|'); const c = l.filter((x) => x.consent).length; return { label: `${V.fmt.cls(g, sec)}${V.isGroup() ? ' · ' + campusName(sid) : ''}`, value: l.length, sub: `${c} ready · ${l.length - c} need consent`, color: V.gradeIndex(g) >= 11 ? 'var(--s8)' : 'var(--s1)' }; });
    V.chart.hbar(pg.body.querySelector('#cmp-apm'), { items: V.sortBy(byCls, (x) => x.value, -1).slice(0, 7) });
    pg.body.querySelector('#cmp-apm').insertAdjacentHTML('beforeend', `<div class="row mt" style="justify-content:space-between;gap:12px"><span class="muted" style="font-size:12px">${ap.board ? `${ap.board} pending in board classes (red)` : 'Board classes fully covered'}</span>${B(`Generate ${ap.list.filter((s) => s.consent).length} via UDISE+`, { kind: 'brand', size: 'sm', icon: 'id', act: 'gen' })}</div>`);
    bindCommon(pg.body);
  }

  function tDpdp(pg) {
    const ids = sids(); const list = V.db.scope('students', (s) => s.status === 'Active'); const cs = consentStats(list);
    const procs = V.db.all('dpdpProcessors'); const kv = V.kv('dpdpState', { reviewed: {}, drill: null });
    const notice = docsIn(ids).filter((d) => d.key === 'R1');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Verifiable parental consent', value: cs.rate, fmt: 'pct', sub: `${V.fmt.num(list.length - cs.miss)} of ${V.fmt.num(list.length)} children`, icon: 'shield-check' },
      { label: 'Requests awaiting parents', value: cs.req, sub: `${V.fmt.num(cs.miss - cs.req)} not yet asked`, icon: 'send' },
      { label: 'Processors with agreement', value: procs.filter((p) => p.dpa === 'Signed').length, suffix: `/ ${procs.length}`, sub: 'data processing agreements', icon: 'briefcase' },
      { label: 'Privacy notice', value: `${notice.filter((d) => d.status === 'Valid' || d.status === 'Expiring').length}/${notice.length}`, sub: 'campuses published', icon: 'file' },
      { label: 'Days to compliance', value: Math.max(0, dleft(DPDP_DEADLINE)), sub: 'DPDP Rules apply ~May 2027', icon: 'clock' },
    ])}
    <div class="grid g-32 mt">
      ${V.ui.panel({ title: V.isGroup() ? 'Consent coverage by campus' : 'Consent coverage by class', sub: 'DPDP Act 2023 §9 — verifiable consent of a parent before processing a child’s data', right: B('Sync responses', { kind: 'soft', size: 'sm', icon: 'refresh', act: 'sync' }) + B('Send requests', { kind: 'brand', size: 'sm', icon: 'send', act: 'consent' }), body: '<div class="chart" id="cmp-cc"></div>' })}
      ${V.ui.panel({ title: 'Consent funnel', sub: 'Requests go out as a DigiLocker link with OTP verification', body: '<div id="cmp-fun"></div><div class="cmp-sub-h">How parents verified<span>this session</span></div><div id="cmp-how"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Purposes register', sub: 'Why we process children’s data, on what basis, for how long and with whom · no tracking, behavioural monitoring or targeted ads aimed at children', flush: true, body: '<div id="cmp-pur"></div>' })}
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'Data processors', sub: 'Vendors processing personal data on our behalf', right: B('Add processor', { kind: 'soft', size: 'sm', icon: 'plus', act: 'addproc' }), flush: true, body: '<div id="cmp-proc"></div>' })}
      ${V.ui.panel({ title: 'Breach-response playbook', sub: kv.drill ? `Last tabletop drill ${V.fmt.date(kv.drill)}` : 'No drill run this session', right: B('Run tabletop drill', { kind: 'ai', size: 'sm', icon: 'play', act: 'drill' }), body: V.ui.timeline(PLAYBOOK.map(([t, title, text, who], i) => ({ time: `${t} · ${who}`, title, text, tone: i === 2 || i === 3 ? 'bad' : '' }))) })}
    </div>`;
    const el = pg.body.querySelector('#cmp-cc');
    const groups = V.isGroup() ? V.schools().map((s) => [s.short, list.filter((x) => x.schoolId === s.id)]) : S(ids[0]).grades.map((g) => [g.length > 3 ? g.slice(0, 3) : g, list.filter((x) => x.grade === g)]);
    V.chart.bar(el, { labels: groups.map((g) => g[0]), series: [{ name: 'Consent verified', values: groups.map((g) => g[1].filter((x) => x.consent).length), color: 'var(--good)' }, { name: 'Requested', values: groups.map((g) => g[1].filter((x) => !x.consent && x.consentReq).length), color: 'var(--s4)' }, { name: 'Not asked', values: groups.map((g) => g[1].filter((x) => !x.consent && !x.consentReq).length), color: 'var(--s8)' }], stacked: true, height: 290 });
    const ver = list.length - cs.miss; const ch = [['DigiLocker', 0.58], ['Parent app OTP', 0.31], ['Paper form at front office', 0.11]];
    V.chart.hbar(pg.body.querySelector('#cmp-how'), { items: ch.map(([l, f], i) => ({ label: l, value: Math.round(ver * f), display: V.fmt.num(Math.round(ver * f)), color: ['var(--s1)', 'var(--s7)', 'var(--q3)'][i] })) });
    pg.body.querySelector('#cmp-how').insertAdjacentHTML('beforeend', `<p class="muted mt" style="font-size:12px">${3 + (V.hash(V.state.ui.school) % 5)} withdrawals processed within 48 hours · consent can be withdrawn as easily as it was given</p>`);
    V.chart.donut(pg.body.querySelector('#cmp-fun'), { items: [{ label: 'Verified', value: list.length - cs.miss, color: 'var(--good)' }, { label: 'Requested', value: cs.req, color: 'var(--s4)' }, { label: 'Not asked', value: cs.miss - cs.req, color: 'var(--s8)' }], center: { value: pc(cs.rate), label: 'verified' }, size: 150 });
    V.ui.table(pg.body.querySelector('#cmp-pur'), {
      rows: PURPOSES.map(([id, p, data, basis, ret, share]) => ({ id, p, data, basis, ret, share })), toolbar: false, pageSize: 12,
      columns: [{ key: 'p', label: 'Purpose', render: (x) => `<b style="font-weight:560">${V.esc(x.p)}</b><div class="muted" style="font-size:12px">${V.esc(x.data)}</div>` }, { key: 'basis', label: 'Basis', render: (x) => `<span class="ink2">${V.esc(x.basis)}</span>` }, { key: 'ret', label: 'Retention', render: (x) => V.esc(x.ret) }, { key: 'share', label: 'Shared with', render: (x) => `<span class="ink2">${V.esc(x.share)}</span>` }, { key: 'rv', label: 'Reviewed', render: (x) => (kv.reviewed[x.id] ? V.ui.badge(V.fmt.date(kv.reviewed[x.id], 'short'), 'good') : B('Mark reviewed', { kind: 'ghost', size: 'xs', icon: 'check', attrs: 'data-ract="rev"' })) }],
      actions: { rev: (x) => { kv.reviewed[x.id] = V.iso(V.today); V.kvSet('dpdpState', kv); V.log(`DPDP purpose reviewed: ${x.p}`, { module: M, schoolId: null }); V.toast(`**${x.p}** marked reviewed`, { tone: 'good' }); V.refresh(); } },
    });
    V.ui.table(pg.body.querySelector('#cmp-proc'), {
      rows: procs, toolbar: false, pageSize: 10,
      columns: [{ key: 'name', label: 'Vendor', render: (x) => `<b style="font-weight:560">${V.esc(x.name)}</b><div class="muted" style="font-size:12px">${V.esc(x.svc)} · ${V.esc(x.loc)}</div>` }, { key: 'dpa', label: 'Agreement', render: (x) => V.ui.badge(x.dpa, x.dpa === 'Signed' ? 'good' : x.dpa === 'Sent' ? 'warn' : 'bad') }, { key: 'x', label: '', align: 'r', render: (x) => (x.dpa === 'Not started' ? B('Send', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="send"' }) : x.dpa === 'Sent' ? B('Mark signed', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="sign"' }) : `<span class="muted" style="font-size:12px">${x.audit ? 'Audited ' + V.fmt.date(x.audit, 'short') : 'Signed'}</span>`) }],
      actions: { send: (x) => { x.dpa = 'Sent'; V.save(); V.log(`Processing agreement sent to ${x.name}`, { module: M, schoolId: null }); V.toast(`Agreement sent to **${x.name}** for e-signature`, { tone: 'good' }); V.refresh(); }, sign: (x) => { x.dpa = 'Signed'; x.audit = V.iso(V.today); V.save(); V.log(`Processing agreement signed by ${x.name}`, { module: M, schoolId: null }); V.toast(`**${x.name}** agreement countersigned & filed`, { tone: 'good' }); V.refresh(); } },
    });
    bindCommon(pg.body, { list, cs });
  }

  function tSafety(pg) {
    const ids = sids(); const rts = V.db.scope('routes');
    const rows = ids.map((id) => { const docs = docsIn([id]); const by = (k) => docs.find((d) => d.key === k); const p = prof(id); const st = staffOf(id); return { id, s: S(id), p, fire: by('B6'), bld: by('B5'), cc: cctvOf(id), tr: V.avg(V.db.all('routes').filter((r) => r.schoolId === id), (rt) => { const v = Object.values(routeChecks(rt)); return v.filter(Boolean).length / v.length; }), ver: st.filter((x) => x.verification === 'Verified').length / (st.length || 1), st }; });
    const allCams = V.sum(rows, (x) => x.cc.cams), allNeed = V.sum(rows, (x) => x.cc.need);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Fire NOC valid', value: `${rows.filter((x) => x.fire && W[x.fire.status] > 0.5).length}/${rows.length}`, sub: rows.filter((x) => x.fire && x.fire.status === 'Expiring').map((x) => `${x.s.short} expiring`).join(', ') || 'all current', icon: 'flame' },
      { label: 'CCTV coverage', value: allCams / (allNeed || 1), fmt: 'pct', sub: `${allNeed - allCams} cameras short of mandate`, icon: 'video' },
      { label: 'Buses fully compliant', value: rts.filter((rt) => Object.values(routeChecks(rt)).every(Boolean)).length, suffix: `/ ${rts.length}`, sub: 'all 8 checks passed', icon: 'bus' },
      { label: 'Child-safety training', value: V.avg(rows, (x) => x.p.train.pocso), fmt: 'pct', sub: 'staff trained on POCSO', icon: 'heart' },
      { label: 'Police verification', value: V.sum(rows, (x) => x.ver * x.st.length) / (V.sum(rows, (x) => x.st.length) || 1), fmt: 'pct', sub: `${V.sum(rows, (x) => x.st.filter((y) => y.verification !== 'Verified').length)} staff pending`, icon: 'shield' },
    ])}
    ${V.isGroup() ? V.ui.panel({ cls: 'mt', title: 'Campus safety comparison', sub: 'Click a campus to see its detail', flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th>Fire NOC</th><th>Building safety</th><th>CCTV coverage</th><th>Footage kept</th><th>Bus norms</th><th>Committees</th><th>POCSO training</th><th>Police verified</th></tr></thead><tbody>${rows.map((x) => `<tr class="clk" data-act="sw" data-id="${x.id}"><td><div class="who"><span class="cmp-sq" style="background:${x.s.color}">${x.s.code}</span><b>${V.esc(x.s.short)}</b></div></td><td>${V.ui.badge(x.fire.status === 'Valid' ? 'Valid' : leftTxt(x.fire.left), TONE[x.fire.status])}</td><td>${V.ui.badge(x.bld.status === 'Valid' ? 'Valid' : leftTxt(x.bld.left), TONE[x.bld.status])}</td><td><div class="row gap-s">${V.ui.progress(x.cc.cov, { w: 56, tone: x.cc.cov >= 0.98 ? 'good' : 'warn' })}<span class="num">${pc(x.cc.cov)}</span></div></td><td>${V.ui.badge(x.cc.days + ' days', x.cc.days >= 15 ? 'good' : 'bad')}</td><td class="num">${pc(x.tr)}</td><td>${fresh(x.p.pocso.on) && fresh(x.p.icc.on) ? V.ui.badge('Constituted', 'good') : V.ui.badge(fresh(x.p.pocso.on) ? 'POSH IC lapsed' : 'POCSO lapsed', 'bad')}</td><td class="num">${pc(x.p.train.pocso)}</td><td class="num">${pc(x.ver)}</td></tr>`).join('')}</tbody></table></div>` }) : ''}
    <div class="grid ${V.isGroup() ? 'g2' : 'g3'} mt">
      ${V.isGroup() ? V.ui.panel({ title: 'CCTV coverage vs the CBSE mandate', sub: 'Audio-visual cameras in all areas except washrooms · footage kept ≥ 15 days', body: '<div class="chart" id="cmp-cv"></div>' }) + V.ui.panel({ title: 'Transport norms met', sub: `Share of ${rts.length} buses meeting each requirement`, body: '<div id="cmp-tn"></div>' }) : ''}
      ${V.isGroup() ? '' : safetySchool(rows[0])}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Transport safety register', sub: 'Every bus checked against GPS, CCTV, speed governor, female attendant and valid papers', flush: true, body: '<div id="cmp-rt"></div>' })}`;
    if (V.isGroup()) {
      V.chart.bar(pg.body.querySelector('#cmp-cv'), { labels: rows.map((x) => x.s.short), series: [{ name: 'Cameras installed', values: rows.map((x) => x.cc.cams) }, { name: 'Required by mandate', values: rows.map((x) => x.cc.need), color: 'var(--q2)' }], height: 230 });
      const keys = Object.keys(CHECK_LABEL);
      V.chart.hbar(pg.body.querySelector('#cmp-tn'), { items: keys.map((k) => { const v = rts.filter((rt) => routeChecks(rt)[k]).length / (rts.length || 1); return { label: CHECK_LABEL[k], value: v * 100, display: `${rts.filter((rt) => routeChecks(rt)[k]).length}/${rts.length}`, color: v >= 0.99 ? 'var(--good)' : v >= 0.9 ? 'var(--s4)' : 'var(--bad)' }; }), max: 100 });
    } else {
      const x = rows[0];
      V.chart.hbar(pg.body.querySelector('#cmp-areas'), { items: x.cc.areas.map((a, i) => ({ label: CCTV_AREAS[i], value: a[1] ? (a[0] / a[1]) * 100 : 100, display: a[1] ? `${a[0]}/${a[1]}` : 'n/a', color: a[0] >= a[1] ? 'var(--good)' : 'var(--s4)' })).filter((it) => it.display !== 'n/a'), max: 100 });
    }
    V.ui.table(pg.body.querySelector('#cmp-rt'), {
      rows: rts, pageSize: 10, searchKeys: ['reg', 'name'], search: 'Search route, registration…',
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'ok', label: 'Any status', options: ['Compliant', 'Has gaps'], test: (rt, v) => Object.values(routeChecks(rt)).every(Boolean) === (v === 'Compliant') }],
      columns: [
        { key: 'no', label: 'Bus', sort: true, render: (rt) => `<b style="font-weight:560">Route ${rt.no}</b><div class="muted" style="font-size:12px">${V.esc(rt.reg)}${V.isGroup() ? ' · ' + V.esc(campusName(rt.schoolId)) : ''}</div>` },
        { key: 'chk', label: 'GPS · CCTV · Governor · Attendant', render: (rt) => { const c = routeChecks(rt); return `<div class="cmp-checks">${['gps', 'cctv', 'gov', 'att'].map((k) => `<span class="cmp-ck ${c[k] ? '' : 'x'}" data-tip="${CHECK_LABEL[k]}: ${c[k] ? 'OK' : 'missing'}">${V.icon(c[k] ? 'check' : 'x', 13)}</span>`).join('')}</div>`; } },
        { key: 'fitness', label: 'Fitness', render: (rt) => leftBadge(dleft(rt.fitness)) },
        { key: 'insurance', label: 'Insurance', render: (rt) => leftBadge(dleft(rt.insurance)) },
        { key: 'puc', label: 'PUC', render: (rt) => leftBadge(dleft(rt.puc)) },
        { key: 'permit', label: 'Permit', render: (rt) => leftBadge(dleft(rt.permit)) },
        { key: 'x', label: '', align: 'r', render: (rt) => (Object.values(routeChecks(rt)).every(Boolean) ? V.ui.badge('Compliant', 'good') : B('Fix', { kind: 'soft', size: 'xs', icon: 'wrench', attrs: 'data-ract="fix"' })) },
      ],
      actions: { fix: (rt) => fixRoute(rt) },
    });
    bindCommon(pg.body);
  }
  function safetySchool(x) {
    const sid = x.id; const p = x.p; const members = (roles) => roles.map((r) => staffOf(sid, r)[0]).filter(Boolean);
    const pocso = [...members(['Principal', 'Counsellor', 'Nurse']), ...staffOf(sid).filter((s) => s.gender === 'F' && ['Coordinator', 'PGT', 'TGT', 'PRT'].includes(s.role)).slice(0, 1)];
    const icc = [...staffOf(sid).filter((s) => s.gender === 'F' && ['Vice Principal', 'Coordinator', 'PGT'].includes(s.role)).slice(0, 1), ...members(['Counsellor', 'Admin Officer'])];
    const ext = ['Adv. Meera Khurana (external member)', 'Ms. Radhika Saigal, Sahyog Trust (external member)'][V.hash(sid) % 2];
    return `${V.ui.panel({ title: 'Fire & building', sub: `${p.fire.ext} extinguishers · ${p.fire.wardens} fire wardens`, body: `${V.ui.kv([['Fire NOC', `${V.ui.badge(x.fire.status, TONE[x.fire.status])} <span class="muted">${x.fire.d.expires ? V.fmt.date(x.fire.d.expires) : ''}</span>`], ['Building safety', `${V.ui.badge(x.bld.status, TONE[x.bld.status])} <span class="muted">${x.bld.d.expires ? V.fmt.date(x.bld.d.expires) : ''}</span>`], ['Last evacuation drill', V.fmt.date(p.fire.drill)], ['Extinguisher refill', (() => { const d = docsIn([sid]).find((y) => y.key === 'S3'); return d ? leftBadge(d.left) : '—'; })()], ['Fire training', pc(p.train.fire) + ' of staff']])}<div class="row gap-s mt">${B('Upload Fire NOC', { kind: 'soft', size: 'sm', icon: 'upload', act: 'renew', id: x.fire.id })}${B('Log drill today', { kind: 'ghost', size: 'sm', icon: 'flame', act: 'drillfire', id: sid })}</div>` })}
      ${V.ui.panel({ title: 'CCTV vs the CBSE mandate', sub: `${x.cc.cams} of ${x.cc.need} required cameras · washrooms & toilets excluded`, body: `<div class="row" style="gap:16px;margin-bottom:14px">${V.chart.ring(x.cc.cov, { size: 72, stroke: 8, label: pc(x.cc.cov), fs: 14 })}<div style="font-size:13px">${V.ui.badge(`${x.cc.days}-day retention`, x.cc.days >= 15 ? 'good' : 'bad')} ${V.ui.badge(`${pc(x.cc.audio)} with audio`, x.cc.audio >= 0.95 ? 'good' : 'warn')}<div class="muted mt-s">${x.cc.offline} offline · audited ${V.fmt.date(p.cctv.audit, 'short')}</div></div></div><div id="cmp-areas"></div>` })}
      ${V.ui.panel({ title: 'Child-safety committees', sub: 'POCSO committee · Internal Committee under the POSH Act', body: `<div style="font-size:13px"><div class="row between"><b>POCSO committee</b>${fresh(p.pocso.on) ? V.ui.badge('Constituted ' + V.fmt.date(p.pocso.on, 'short'), 'good') : V.ui.badge('Term lapsed', 'bad')}</div><div class="muted mt-s">${pocso.map((s) => V.esc(s.name.replace(/^(Dr|Mr|Mrs|Ms)\.\s/, '')) + ' (' + V.esc(s.role) + ')').join(' · ')}</div><div class="muted" style="font-size:12px;margin-top:4px">Last meeting ${V.fmt.date(p.pocso.meet)}</div>
        <div class="row between" style="margin-top:14px"><b>Internal Committee (POSH)</b>${fresh(p.icc.on) ? V.ui.badge('Constituted ' + V.fmt.date(p.icc.on, 'short'), 'good') : V.ui.badge('Term lapsed', 'bad')}</div><div class="muted mt-s">${icc.map((s) => V.esc(s.name.replace(/^(Dr|Mr|Mrs|Ms)\.\s/, '')) + ' (' + V.esc(s.role) + ')').join(' · ')} · ${V.esc(ext)}</div><div class="muted" style="font-size:12px;margin-top:4px">Last meeting ${V.fmt.date(p.icc.meet)}</div></div>
        <div class="row gap-s mt">${B('Record meeting', { kind: 'soft', size: 'sm', icon: 'edit', act: 'meet', id: 'pocso' })}${fresh(p.icc.on) ? B('IC meeting', { kind: 'ghost', size: 'sm', icon: 'edit', act: 'meet', id: 'icc' }) : B('Reconstitute IC', { kind: 'brand', size: 'sm', icon: 'refresh', act: 'recon' })}</div>` })}
      ${V.ui.panel({ title: 'Staff training', sub: 'Share of all staff trained this session', body: `${[['Child safety (POCSO)', p.train.pocso], ['First aid & CPR', p.train.aid], ['Fire safety', p.train.fire]].map(([l, v]) => `<div style="margin-bottom:12px"><div class="row between" style="font-size:13px;margin-bottom:6px"><span class="ink2">${l}</span><b class="num">${pc(v)}</b></div>${V.ui.progress(v, { tone: v >= 0.9 ? 'good' : v >= 0.75 ? 'warn' : 'bad', h: 8 })}</div>`).join('')}${B('Schedule refresher', { kind: 'ai', size: 'sm', icon: 'calendar', act: 'train' })}` })}
      ${V.ui.panel({ title: 'Police verification', sub: 'Mandatory before any staff member works with children', body: `<div id="cmp-ver"></div>${(() => { const pend = x.st.filter((s) => s.verification !== 'Verified'); return pend.length ? `<div class="list mt" style="margin:12px -20px 0">${pend.slice(0, 4).map((s) => `<div class="li" style="padding:8px 20px">${V.ui.avatar(s.name, { size: 28 })}<div class="t"><b style="font-size:13px">${V.esc(s.name)}</b><small>${V.esc(s.role)}</small></div>${V.ui.badge(s.verification, s.verification === 'Expired' ? 'bad' : 'warn')}</div>`).join('')}</div><div class="row mt">${B(`Initiate ${pend.length} verifications`, { kind: 'brand', size: 'sm', icon: 'shield', act: 'verify' })}</div>` : ''; })()}` })}
      ${V.ui.panel({ title: 'Mandate checklist', sub: 'CBSE July 2025 CCTV circular & child-safety norms', body: `<div class="list" style="margin:-6px -20px">${[['Cameras in all areas except washrooms/toilets', x.cc.cov >= 0.999], ['Audio-visual recording', x.cc.audio >= 0.95], ['Footage kept at least 15 days', x.cc.days >= 15], ['POCSO committee constituted', fresh(p.pocso.on)], ['Internal Committee (POSH) constituted', fresh(p.icc.on)], ['Every bus has a female attendant', V.db.all('routes').filter((r) => r.schoolId === sid).every((r) => routeChecks(r).att)]].map(([l, ok]) => `<div class="li" style="padding:9px 20px"><span class="cmp-ck ${ok ? '' : 'x'}">${V.icon(ok ? 'check' : 'x', 13)}</span><div class="t"><b style="font-weight:500;font-size:13px">${l}</b></div></div>`).join('')}</div>` })}`;
  }
  function fixRoute(rt) {
    const c = routeChecks(rt); const bad = Object.keys(c).filter((k) => !c[k]);
    V.ui.confirm({ title: `Fix Route ${rt.no} (${rt.reg})`, text: `Gaps: ${bad.map((k) => CHECK_LABEL[k]).join(', ')}. Papers will be marked renewed with the uploaded receipts; equipment gaps become estate tasks.`, yes: 'Apply fixes' }).then((ok) => {
      if (!ok) return;
      const yr = V.iso(V.addDays(V.today, 365));
      ['fitness', 'permit', 'insurance'].forEach((k) => { if (!c[k]) rt[k] = yr; }); if (!c.puc) rt.puc = V.iso(V.addDays(V.today, 180));
      const equip = bad.filter((k) => ['gps', 'cctv', 'gov', 'att'].includes(k));
      if (equip.length) addTasks([{ sid: rt.schoolId, key: `route|${rt.id}`, title: `Route ${rt.no}: fit ${equip.map((k) => CHECK_LABEL[k].toLowerCase()).join(', ')}`, area: 'Transport', role: 'Estate Manager', due: V.iso(V.addDays(V.today, 7)), pri: 'High' }], 'Manual');
      else closeLinked(rt.schoolId, `route|${rt.id}`);
      V.save(); V.log(`Route ${rt.no} (${rt.reg}) compliance fixed: ${bad.map((k) => CHECK_LABEL[k]).join(', ')}`, { module: M, schoolId: rt.schoolId });
      V.toast(`Route ${rt.no}: ${bad.length - equip.length} papers renewed${equip.length ? ` · ${equip.length} equipment task raised` : ''}`, { tone: 'good' }); V.refresh();
    });
  }

  function tDocs(pg, ctx) {
    const ids = sids(); const docs = docsIn(ids).filter((d) => d.kind === 'doc');
    const months = Array.from({ length: 12 }, (_, i) => new Date(V.today.getFullYear(), V.today.getMonth() + i, 1));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Certificates in vault', value: docs.length, sub: `${ids.length} campus${ids.length > 1 ? 'es' : ''}`, icon: 'file' },
      { label: 'Valid', value: docs.filter((d) => d.status === 'Valid').length, sub: 'more than 60 days left', icon: 'check-circle' },
      { label: 'Expiring ≤ 60 days', value: docs.filter((d) => d.status === 'Expiring').length, sub: 'reminders on', icon: 'clock' },
      { label: 'Lapsed', value: docs.filter((d) => d.status === 'Expired').length, tone: 'bad', sub: 'renew now', icon: 'alert' },
      { label: 'Missing', value: docs.filter((d) => d.status === 'Missing').length, sub: 'never uploaded', icon: 'upload' },
    ])}
    ${V.ui.panel({ cls: 'mt', title: 'Expiry calendar — next 12 months', sub: 'Reminders go to the owner at 60, 30 and 7 days, then escalate to the principal', body: '<div class="chart" id="cmp-cal"></div>' })}
    ${V.ui.panel({ cls: 'mt', title: 'Document vault', sub: 'Every certificate with its issuer, number and validity · hover a file for the uploader', flush: true, body: '<div id="cmp-vault"></div>' })}`;
    const calV = months.map((m) => docs.filter((d) => d.d.expires && V.parseISO(d.d.expires).getMonth() === m.getMonth() && V.parseISO(d.d.expires).getFullYear() === m.getFullYear()).length);
    V.chart.bar(pg.body.querySelector('#cmp-cal'), { labels: months.map((m) => V.MONTHS[m.getMonth()]), series: [{ name: 'Expiring', values: calV, colors: months.map((_, i) => (i === 0 ? 'var(--s8)' : i < 2 ? 'var(--s4)' : 'var(--s1)')) }], height: 190, max: Math.max(4, Math.ceil(Math.max(...calV) / 4) * 4) });
    const t = V.ui.table(pg.body.querySelector('#cmp-vault'), {
      rows: V.sortBy(docs, (d) => (d.status === 'Missing' ? -1e5 : d.status === 'Expired' ? -5e4 + d.left : d.left == null ? 1e5 : d.left)), pageSize: 12, searchKeys: ['name', 'short', (d) => d.d.ref, 'auth', 'owner'], search: 'Search certificate, number, issuer…', selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'area', label: 'All categories', options: ['CBSE', 'Safety', 'Child safety', 'Statutory', 'DPDP'] }, { key: 'status', label: 'Any status', options: ['Valid', 'Expiring', 'Expired', 'Missing'] }],
      columns: [
        { key: 'name', label: 'Document', render: (d) => `<b style="font-weight:540">${V.esc(d.short)}</b>${d.c.mpd ? ' <span class="badge" style="height:18px;font-size:10.5px;padding:0 6px;margin-left:4px">MPD</span>' : ''}<div class="muted" style="font-size:12px">${d.d.file ? `<span class="row gap-s" style="display:inline-flex" data-tip="${V.esc(d.d.file.n)} · uploaded by ${V.esc(d.d.file.by)} on ${V.fmt.date(d.d.file.at)}">${V.icon('file', 12)}PDF · ${d.d.file.kb} KB</span>` : 'No file on record'}</div>` },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', render: (d) => V.esc(campusName(d.schoolId)) }] : []),
        { key: 'auth', label: 'Issuer & number', render: (d) => `<div class="ellip" style="max-width:250px">${V.esc(d.auth)}</div><div class="muted num" style="font-size:12px">${V.esc(d.d.ref || '—')}</div>` },
        { key: 'left', label: 'Valid till', sort: (d) => (d.left == null ? 99999 : d.left), render: (d) => (d.status === 'Missing' ? V.ui.badge('Missing', 'bad') : `<div>${d.d.expires ? V.fmt.date(d.d.expires) : 'No expiry'}</div>${d.d.expires ? leftBadge(d.left) : ''}`) },
        { key: 'owner', label: 'Owner', render: (d) => V.ui.who(d.owner, d.ownerRole) },
        { key: 'x', label: '', align: 'r', render: (d) => `<div class="row gap-s" style="justify-content:flex-end">${d.status !== 'Valid' ? B('', { kind: 'ghost', size: 'xs', icon: 'bell', tip: 'Remind owner', attrs: 'data-ract="rem"' }) : ''}${B(d.status === 'Valid' ? 'Replace' : 'Upload', { kind: d.status === 'Valid' ? 'ghost' : 'soft', size: 'xs', icon: 'upload', attrs: 'data-ract="up"' })}</div>` },
      ],
      actions: { up: (d) => uploadForm(d), rem: (d) => { V.log(`Expiry reminder sent to ${d.owner} for ${d.short}`, { module: M, schoolId: d.schoolId }); V.toast(`Reminder sent to **${d.owner}** — ${d.short} ${d.status === 'Missing' ? 'is missing' : leftTxt(d.left).toLowerCase()}`, { tone: 'good' }); } },
      bulk: [{ label: 'Send reminders', icon: 'bell', run: (rows) => { V.log(`Expiry reminders sent for ${rows.length} documents`, { module: M }); V.toast(`${rows.length} reminders sent to document owners`, { tone: 'good' }); } }, { label: 'Export', icon: 'download', run: (rows) => { exportCsv('compliance-vault', [['Campus', (d) => campusName(d.schoolId)], ['Document', (d) => d.name], ['Issuer', (d) => d.auth], ['Reference', (d) => d.d.ref], ['Issued', (d) => d.d.issued], ['Valid till', (d) => d.d.expires || ''], ['Status', (d) => d.status], ['Owner', (d) => d.owner]], rows); V.toast(`Exported ${rows.length} documents`, { tone: 'good' }); } }],
      toolbarRight: B('Export register', { kind: 'ghost', size: 'sm', icon: 'download', act: 'exp' }),
    });
    if (ctx.query.status) t.setFilter('status', ctx.query.status);
    if (ctx.query.q) t.setQuery(ctx.query.q);
    bindCommon(pg.body, { docs });
  }

  /* ------------------------------------------------------- shared binds */
  function bindCommon(el, o = {}) {
    V.bind(el, {
      sw: (b) => V.setSchool(b.dataset.id),
      go: (b) => V.go(b.dataset.to),
      scan: () => runScan(),
      newtask: () => taskForm(),
      renew: (b) => { const d = V.db.get('compItems', b.dataset.id); if (d) uploadForm(decorate(d)); },
      how: () => V.ui.modal({ title: 'How the readiness score works', sub: 'Recomputed on every visit from live records — not self-assessment', size: 'lg', body: `<table class="tbl"><thead><tr><th>Area</th><th class="r">Weight</th><th>What is checked</th></tr></thead><tbody>${PARTS.map(([k, l, w]) => `<tr><td><b style="font-weight:560">${l}</b></td><td class="r num">${w}</td><td class="ink2" style="font-size:13px">${{ cbse: 'Every Appendix IX item: certificates current, data items up to date on the website', safety: 'Fire NOC, building safety, electrical audit, extinguishers; CCTV coverage, audio, ≥15-day retention; POCSO training', transport: 'Each bus: fitness, permit, insurance, PUC, GPS, CCTV, speed governor, female attendant', ids: 'APAAR ID for Class 1+ and verifiable parental consent', people: 'Police verification, CPD on track for 50 hours, POCSO / POSH committees and child-protection policy', dpdp: 'Consent coverage, processor agreements, privacy notice' }[k]}</td></tr>`).join('')}</tbody></table>`, actions: [{ label: 'Got it', kind: 'primary' }] }),
      ext: (b) => { extensionDraft(b.dataset.id); },
      publish: () => { const n = docsIn(sids()).filter((d) => d.c.mpd).length; V.log(`Mandatory Public Disclosure page published (${n} items)`, { module: M }); V.toast(`MPD page published — ${n} items live at /mandatory-public-disclosure`, { tone: 'good' }); },
      autofill: async (b) => { b.classList.add('busy'); await V.ai.think(500, 900); const l = docsIn(sids()).filter((d) => d.kind === 'data'); l.forEach((d) => { d.d.st = null; d.d.upd = V.iso(V.today); closeLinked(d.schoolId, `data|${d.key}`); }); V.save(); V.log(`Auto-filled ${l.length} MPD data items from live records`, { module: M }); V.toast(`${l.length} disclosure items refreshed from HR, SIS and estate data`, { tone: 'ai' }); V.refresh(); },
      cpd: () => { const tgt = cpdTarget(); const l = V.db.scope('staff', (x) => x.type === 'Teaching' && x.cpd < tgt); V.db.add('events', { schoolId: V.activeSchoolId(), date: V.iso(V.addDays(V.today, 8)), time: '13:30', title: `CPD workshop — assessment for learning (5 h, ${l.length} invited)`, type: 'Meeting', venue: 'Auditorium' }); V.log(`CPD nudge sent to ${l.length} teachers; 5-hour workshop scheduled`, { module: M }); V.notify({ title: `${l.length} teachers behind on CPD`, text: `Nudged and invited to a 5-hour workshop on ${V.fmt.date(V.addDays(V.today, 8), 'day')}.`, tone: 'info', icon: 'cap', href: 'compliance/cbse' }); V.toast(`${l.length} teachers nudged · workshop added to the calendar`, { tone: 'good' }); },
      gen: () => { const l = V.db.scope('students', (s) => s.status === 'Active' && !s.apaar && s.consent && V.gradeIndex(s.grade) >= 3); const n = genApaar(l); V.toast(`**${n} APAAR IDs** generated via UDISE+ and pushed to DigiLocker`, { tone: 'good' }); V.refresh(); },
      udfill: async (b) => { const p = prof(b.dataset.id); b.classList.add('busy'); await V.ai.think(600, 1000); p.udise.prof = 100; p.udise.teach = 100; p.udise.stud = Math.max(p.udise.stud, Math.min(100, Math.round(apaarStats(activeOf(b.dataset.id)).rate * 100) + 4)); p.udise.at = V.iso(V.today); V.save(); V.log(`UDISE+ modules auto-filled from Vidyora for ${campusName(b.dataset.id)}`, { module: M, schoolId: b.dataset.id }); V.toast(`UDISE+ for **${campusName(b.dataset.id)}**: profile & teacher modules complete${p.udise.stud < 100 ? ` · student module ${p.udise.stud}% (APAAR gaps remain)` : ''}`, { tone: 'ai' }); if (p.udise.stud < 100) { p.udise.stud = Math.min(100, p.udise.stud + 6); V.save(); } V.refresh(); },
      udcert: (b) => { const p = prof(b.dataset.id); p.udise.cert = true; V.save(); closeLinked(b.dataset.id, 'udise|'); V.log(`UDISE+ data certified by head of school — ${campusName(b.dataset.id)}`, { module: M, schoolId: b.dataset.id }); V.notify({ title: `UDISE+ certified — ${campusName(b.dataset.id)}`, text: 'Submitted for block-level verification.', tone: 'good', icon: 'check', href: 'compliance/udise', schoolId: b.dataset.id }); V.toast('Certified and submitted for block verification', { tone: 'good' }); V.refresh(); },
      udcsv: (b) => { const sid = b.dataset.id; const l = activeOf(sid); const rows = S(sid).grades.map((g) => { const x = l.filter((s) => s.grade === g); return { g, b: x.filter((s) => s.gender === 'M').length, gi: x.filter((s) => s.gender === 'F').length, sc: x.filter((s) => s.category === 'SC').length, st: x.filter((s) => s.category === 'ST').length, obc: x.filter((s) => s.category === 'OBC').length, ews: x.filter((s) => s.rte).length, ap: x.filter((s) => s.apaar).length }; }); exportCsv(`udise-enrolment-${sid}`, [['Class', (r) => r.g], ['Boys', (r) => r.b], ['Girls', (r) => r.gi], ['SC', (r) => r.sc], ['ST', (r) => r.st], ['OBC', (r) => r.obc], ['RTE 12(1)(c)', (r) => r.ews], ['APAAR generated', (r) => r.ap]], rows); V.log(`Exported UDISE+ enrolment for ${campusName(sid)}`, { module: M, schoolId: sid }); V.toast(`UDISE+ enrolment (${rows.length} classes) exported`, { tone: 'good' }); },
      consent: () => { const n = sendConsent(o.cs ? o.cs.list : consentStats(V.db.scope('students', (s) => s.status === 'Active')).list); V.toast(n ? `**${n} consent requests** sent — DigiLocker link + OTP` : 'Every family has already been asked', { tone: n ? 'good' : 'info' }); V.refresh(); },
      sync: async (b) => { b.classList.add('busy'); await V.ai.think(500, 900); const l = V.db.scope('students', (s) => s.status === 'Active' && !s.consent && s.consentReq); let n = 0; l.forEach((s) => { if (V.hash(s.id + 'resp' + V.iso(V.today)) % 100 < 58) { s.consent = true; n++; } }); V.save(); V.log(`Synced consent responses: ${n} verified`, { module: M }); V.toast(n ? `**${n} parents** verified consent · ${l.length - n} still pending` : 'No new responses yet — send requests first', { tone: n ? 'good' : 'info' }); V.refresh(); },
      addproc: () => processorForm(),
      drill: async () => { const kv = V.kv('dpdpState', { reviewed: {}, drill: null }); kv.drill = V.iso(V.today); V.kvSet('dpdpState', kv); V.log('DPDP breach tabletop drill run — 5 steps walked through', { module: M, schoolId: null }); V.notify({ title: 'Breach-response drill completed', text: 'Board intimation and parent notice templates verified; 72-hour report owner confirmed.', tone: 'good', icon: 'shield-check', href: 'compliance/dpdp' }); V.toast('Tabletop drill logged · templates and contacts verified', { tone: 'good' }); V.refresh(); },
      meet: (b) => meetingForm(V.state.ui.school, b.dataset.id),
      recon: () => { const sid = V.state.ui.school; const p = prof(sid); p.icc.on = V.iso(V.today); p.icc.meet = V.iso(V.today); const d = V.db.find('compItems', (x) => x.schoolId === sid && x.key === 'P2'); if (d) { d.issued = V.iso(V.today); d.expires = V.iso(V.addDays(V.today, 365)); d.file = { n: `posh-ic-order-${S(sid).code.toLowerCase()}-${V.today.getFullYear()}.pdf`, kb: 220, at: nowMs(), by: V.role().name }; } closeLinked(sid, 'icc|'); closeLinked(sid, 'doc|P2'); V.save(); V.log('Internal Committee (POSH) reconstituted with external member', { module: M, schoolId: sid }); V.toast('Internal Committee reconstituted · order filed in the vault', { tone: 'good' }); V.refresh(); },
      train: () => trainingForm(V.state.ui.school),
      drillfire: (b) => { const p = prof(b.dataset.id); p.fire.drill = V.iso(V.today); V.save(); V.log('Fire evacuation drill logged (all blocks cleared)', { module: M, schoolId: b.dataset.id }); V.toast('Drill logged — evacuation time 3 min 40 s', { tone: 'good' }); V.refresh(); },
      verify: () => { const sid = V.state.ui.school; const l = staffOf(sid).filter((s) => s.verification !== 'Verified'); l.forEach((s) => { s.verification = 'Pending'; }); V.save(); addTasks([{ sid, key: 'staff|verify', title: `Follow up police verification for ${l.length} staff`, area: 'Child safety', role: 'Admin Officer', due: V.iso(V.addDays(V.today, 14)), pri: 'High' }], 'Manual'); V.log(`Police verification initiated for ${l.length} staff`, { module: M, schoolId: sid }); V.toast(`${l.length} verification requests filed with the local police portal`, { tone: 'good' }); V.refresh(); },
      exp: () => { const d = o.docs || docsIn(sids()); exportCsv('compliance-register', [['Campus', (x) => campusName(x.schoolId)], ['Document', (x) => x.name], ['Issuer', (x) => x.auth], ['Reference', (x) => x.d.ref], ['Issued', (x) => x.d.issued], ['Valid till', (x) => x.d.expires || ''], ['Status', (x) => x.status], ['Owner', (x) => x.owner]], d); V.log(`Exported compliance register (${d.length} rows)`, { module: M }); V.toast(`Register exported — ${d.length} documents`, { tone: 'good' }); },
    });
  }

  const CSS = `
  .cmp-rings{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
  @media (max-width:760px){.cmp-rings{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))!important}}
  .cmp-ring{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:8px 10px 6px;border-radius:16px;position:relative;transition:background .2s}
  .cmp-ring.clk{cursor:pointer}.cmp-ring.clk:hover{background:var(--panel-2)}
  .cmp-ring+.cmp-ring::before{content:"";position:absolute;left:0;top:18px;bottom:18px;width:1px;background:var(--line)}
  .cmp-ring b{display:block;font-size:14px;font-weight:600}.cmp-ring small{display:block;font-size:12px;color:var(--ink-3)}
  .cmp-weak{margin-top:3px;font-size:11.5px!important;color:var(--ink-2)!important;line-height:1.3}
  .cmp-sub-h{display:flex;align-items:baseline;justify-content:space-between;margin:22px 0 12px;padding-top:18px;border-top:1px solid var(--line);font-size:13.5px;font-weight:560}
  .cmp-sub-h span{font-size:12px;font-weight:450;color:var(--ink-3)}
  .cmp-hero{display:flex;align-items:center;gap:28px}
  .cmp-dot{width:10px;height:10px;border-radius:50%;display:inline-block;vertical-align:middle}
  .cmp-mx tr.sec td{background:var(--panel-2);font-size:12px;font-weight:600;color:var(--ink-2);padding:7px 14px}
  .cmp-mx td{padding:6px 14px;font-size:13px}
  .cmp-legend{display:flex;gap:16px;font-size:12px;color:var(--ink-2)}.cmp-legend>span{display:inline-flex;align-items:center;gap:6px}
  .cmp-drop{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;background:var(--panel-2);margin-bottom:16px}
  .cmp-drop .ico{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:var(--panel);color:var(--ink-2);flex:none}
  .cmp-drop .t{flex:1;min-width:0}.cmp-drop .t b{display:block;font-size:13px;font-weight:560}.cmp-drop .t small{display:block;font-size:12px;color:var(--ink-3)}
  .cmp-letter{font-size:13.5px;line-height:1.7;color:var(--ink-2);background:var(--panel-2);border-radius:14px;padding:18px 20px;white-space:pre-wrap;min-height:200px}
  .cmp-checks{display:flex;gap:4px}
  .cmp-ck{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:var(--good-soft);color:var(--good);flex:none}
  .cmp-ck.x{background:var(--bad-soft);color:var(--bad)}
  .cmp-sq{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;flex:none}
  .cmp-spin{animation:spin 1s linear infinite}`;

  /* -------------------------------------------------------------- intents */
  V.ai.intent({ id: 'compliance-expiry', priority: 77,
    match: (t) => (/\b(expir\w*|renewals?|lapsed|lapsing)\b/.test(t) && /\b(month|week|soon|due|upcoming|certificates?|noc|documents?|licen[cs]e|what|which)\b/.test(t) ? true : null),
    run: (_, t) => {
      const wk = /\bweek\b/.test(t); const lim = wk ? 7 : /\bquarter|90\b/.test(t) ? 90 : 31;
      const docs = docsIn(sids()).filter((d) => d.kind === 'doc');
      const lapsed = docs.filter((d) => d.status === 'Expired' || d.status === 'Missing');
      const soon = V.sortBy(docs.filter((d) => d.left != null && d.left >= 0 && d.left <= lim), (d) => d.left);
      return {
        text: soon.length ? `**${soon.length} certificate${soon.length > 1 ? 's' : ''}** expire${soon.length > 1 ? '' : 's'} in the next ${lim} days ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}${lapsed.length ? `, and **${lapsed.length}** are already lapsed or missing` : ''}. Owners get reminders at 60, 30 and 7 days.` : `Nothing expires in the next ${lim} days.${lapsed.length ? ` But **${lapsed.length}** are already lapsed or missing.` : ''}`,
        hi: `अगले ${lim} दिनों में **${soon.length} प्रमाणपत्र** समाप्त हो रहे हैं${lapsed.length ? `, और **${lapsed.length}** पहले ही समाप्त या गायब हैं` : ''}।`,
        list: [...soon, ...lapsed].slice(0, 6).map((d) => ({ title: `${d.short}${V.isGroup() ? ' · ' + campusName(d.schoolId) : ''}`, sub: `${d.status === 'Missing' ? 'Not on file' : leftTxt(d.left) + ' · ' + V.fmt.date(d.d.expires)} · ${d.owner}`, icon: 'file', tone: TONE[d.status] })),
        actions: [{ label: 'Create renewal tasks', icon: 'check', run: () => { const a = addTasks([...soon, ...lapsed].map((d) => ({ sid: d.schoolId, key: `doc|${d.key}`, title: `${d.status === 'Missing' ? 'Upload' : 'Renew'} ${d.short}`, area: d.area, role: d.ownerRole, due: V.iso(V.addDays(V.today, Math.max(1, Math.min(14, (d.left || 7) - 3)))), pri: d.left != null && d.left > 14 ? 'Medium' : 'High' })), 'Voice'); V.log(`Voice: created ${a.length} renewal tasks`, { module: M }); V.toast(`${a.length} renewal tasks assigned`, { tone: 'good' }); } }, { label: 'Open vault', go: 'compliance/documents' }],
      };
    } });
  V.ai.intent({ id: 'compliance-apaar', priority: 76,
    match: (t) => (/\b(apaar|one nation one student|udise)\b/.test(t) ? true : null),
    run: () => {
      const list = V.db.scope('students', (s) => s.status === 'Active'); const ap = apaarStats(list);
      const per = V.isGroup() ? V.schools().map((s) => ({ s, a: apaarStats(list.filter((x) => x.schoolId === s.id)) })) : [];
      return {
        text: `APAAR coverage is **${pc(ap.rate)}** ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} — **${V.fmt.num(ap.miss)}** students (Class 1+) still need an ID, **${ap.board}** of them in board classes 9–12. ${ap.list.filter((s) => s.consent).length} have parental consent and can be generated now.${per.length ? ' Lowest: ' + V.sortBy(per, (x) => x.a.rate)[0].s.short + ' at ' + pc(V.sortBy(per, (x) => x.a.rate)[0].a.rate) + '.' : ''}`,
        hi: `APAAR कवरेज **${pc(ap.rate)}** है — **${V.fmt.num(ap.miss)}** छात्रों की ID बाकी है, जिनमें **${ap.board}** कक्षा 9–12 में हैं।`,
        list: per.map((x) => ({ title: x.s.short, sub: `${pc(x.a.rate)} · ${x.a.miss} pending · ${x.a.board} in 9–12`, icon: 'id', tone: x.a.rate >= 0.95 ? 'good' : x.a.rate >= 0.85 ? 'warn' : 'bad' })),
        actions: [{ label: 'Generate for consented', icon: 'id', run: () => { const n = genApaar(ap.list.filter((s) => s.consent)); V.toast(`${n} APAAR IDs generated via UDISE+`, { tone: 'good' }); } }, { label: 'Open fix list', go: 'students/ids' }, { label: 'UDISE+ tab', go: 'compliance/udise' }],
      };
    } });
  V.ai.intent({ id: 'compliance-dpdp', priority: 75,
    match: (t) => (/\b(dpdp|data protection|privacy|parental consent|consent status|consent coverage)\b/.test(t) ? true : null),
    run: () => {
      const list = V.db.scope('students', (s) => s.status === 'Active'); const cs = consentStats(list); const procs = V.db.all('dpdpProcessors');
      return {
        text: `Verifiable parental consent covers **${pc(cs.rate)}** of children ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}: **${V.fmt.num(cs.miss)} families** pending (${cs.req} already asked). ${procs.filter((p) => p.dpa !== 'Signed').length} of ${procs.length} processors lack a signed agreement. About **${dleft(DPDP_DEADLINE)} days** remain before the DPDP Rules' main obligations apply (~May 2027).`,
        hi: `**${pc(cs.rate)}** बच्चों के लिए अभिभावक की सत्यापित सहमति है; **${V.fmt.num(cs.miss)} परिवार** बाकी हैं। DPDP नियम लागू होने में लगभग **${dleft(DPDP_DEADLINE)} दिन** बचे हैं।`,
        actions: [{ label: 'Send consent requests', icon: 'send', run: () => { const n = sendConsent(cs.list); V.toast(`${n} consent requests sent`, { tone: 'good' }); } }, { label: 'Open DPDP', go: 'compliance/dpdp' }],
      };
    } });
  V.ai.intent({ id: 'compliance-score', priority: 73,
    match: (t) => (/\b(compliance|inspection ready|audit ready|readiness|mandatory public disclosure|mpd|fire noc|cctv compliance)\b/.test(t) ? true : null),
    run: () => {
      const sc = sids().map((id) => Object.assign({ s: S(id) }, scoreOf(id)));
      const open = V.db.scope('compTasks', (x) => x.status === 'Open');
      const w = V.sortBy(sc, (x) => x.score)[0];
      return {
        text: V.isGroup() ? `Group compliance readiness is **${Math.round(V.avg(sc, (x) => x.score))}/100**. ${w.s.short} is lowest at **${w.score}**; ${V.sortBy(sc, (x) => x.score, -1)[0].s.short} leads at ${V.sortBy(sc, (x) => x.score, -1)[0].score}. **${open.length} tasks** are open (${open.filter((x) => x.pri === 'High').length} high priority).` : `${w.s.short} scores **${w.score}/100** on inspection readiness, with **${open.length} open tasks** (${open.filter((x) => x.pri === 'High').length} high).`,
        hi: `अनुपालन तैयारी स्कोर **${Math.round(V.avg(sc, (x) => x.score))}/100** है; **${open.length} कार्य** खुले हैं।`,
        list: V.sortBy(sc, (x) => x.score).map((x) => ({ title: `${x.s.short} · ${x.score}/100`, sub: PARTS.map(([k, l]) => `${l.split(' ')[0]} ${pc(x.parts[k])}`).slice(0, 4).join(' · '), icon: 'scale', tone: x.score >= 90 ? 'good' : x.score >= 75 ? 'warn' : 'bad' })),
        actions: [{ label: 'Run compliance scan', icon: 'sparkles', run: () => { V.go('compliance'); setTimeout(runScan, 300); } }, { label: 'Open compliance', go: 'compliance' }],
      };
    } });

  V.register({
    id: M, title: 'Compliance radar', group: 'govern', order: 1, icon: 'scale',
    aliases: ['compliance', 'cbse', 'mpd', 'mandatory disclosure', 'udise', 'apaar', 'dpdp', 'fire noc', 'certificates', 'affiliation', 'pocso', 'audit', 'inspection'],
    badge: () => { const n = V.db.scope('compTasks', (t) => t.status === 'Open').length; return n || null; },
    seed, render,
    search: (q) => {
      const out = [];
      docsIn(sids()).filter((d) => d.name.toLowerCase().includes(q) || d.short.toLowerCase().includes(q) || String(d.d.ref || '').toLowerCase().includes(q)).slice(0, 4).forEach((d) => out.push({ title: `${d.short}${V.isGroup() ? ' · ' + campusName(d.schoolId) : ''}`, sub: `${d.status}${d.d.expires ? ' · till ' + V.fmt.date(d.d.expires) : ''}`, icon: 'file', run: () => V.go(`compliance/documents?q=${encodeURIComponent(d.short)}`) }));
      V.db.scope('compTasks', (t) => t.status === 'Open' && t.title.toLowerCase().includes(q)).slice(0, 3).forEach((t) => out.push({ title: t.title, sub: `Task · ${t.owner} · due ${V.fmt.date(t.due, 'short')}`, icon: 'clipboard-check', run: () => V.go('compliance') }));
      return out;
    },
    quick: [{ label: 'Run compliance scan', icon: 'sparkles', run: () => runScan() }, { label: 'Upload certificate', icon: 'upload', run: () => uploadForm() }],
  });
})();

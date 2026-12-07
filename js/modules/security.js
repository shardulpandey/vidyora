/* Security & gate — visitor register with voice check-in, AI watchlist screening and QR badges, guardian pickup
   with OTP, a VMS-style CCTV wall with AI detections and CBSE compliance, incidents (child protection restricted),
   drills with a live console and SOS rehearsal, guard roster and patrols. */
(function () {
  'use strict';
  const V = window.V;
  const ID = 'security';
  // records live on the demo clock (V.nowAt = demo day + real time) so V.fmt.rel, V.at and 'today' agree on a Sunday too
  const NOW = () => { const n = Date.now(); return n - Math.round((n - V.nowAt().getTime()) / 864e5) * 864e5; };
  const SEED_V = 5;

  /* ------------------------------------------------------------ constants */
  const PURPOSES = ['Parent meeting', 'Vendor', 'Interview', 'Delivery', 'Official', 'Contractor'];
  const LIMIT = { 'Parent meeting': 45, Vendor: 60, Interview: 120, Delivery: 20, Official: 120, Contractor: 480 };
  const P_ICON = { 'Parent meeting': 'users', Vendor: 'briefcase', Interview: 'id', Delivery: 'package', Official: 'shield-check', Contractor: 'wrench' };
  const ID_TYPES = ['Aadhaar', 'Driving licence', 'PAN card', 'Voter ID', 'Passport', 'Company ID'];
  const MALE = ['Ramesh', 'Suresh', 'Anil', 'Vikram', 'Rajesh', 'Manoj', 'Sanjay', 'Deepak', 'Amit', 'Rohit', 'Naveen', 'Pradeep', 'Harish', 'Kuldeep', 'Imran', 'Joseph', 'Gurpreet', 'Mohan'];
  const FEMALE = ['Sunita', 'Pooja', 'Neha', 'Kavita', 'Anjali', 'Ritu', 'Meena', 'Shalini', 'Farah', 'Geeta', 'Preeti', 'Nisha'];
  const SUR = ['Gupta', 'Sharma', 'Verma', 'Singh', 'Yadav', 'Chauhan', 'Mehta', 'Bansal', 'Rawat', 'Negi', 'Khan', 'Thomas', 'Mishra', 'Tiwari', 'Saxena', 'Arora'];
  const VENDORS = ['Fresh Harvest Caterers', 'BrightSpark Electricals', 'Nimbus Stationers', 'Neerja RO Care', 'GreenLeaf Horticulture', 'Inkwell Printers', 'Thandak HVAC Services', 'PestShield Services'];
  const COURIERS = ['Blue Line Courier', 'Swift Parcel Co', 'QuickCart Grocery', 'Metro Book Distributors'];
  const OFFICIALS = ['Fire department inspection', 'Board observer visit', 'Municipal health inspection', 'Police beat officer', 'Electricity board meter check'];
  const CONTRACTS = ['Civil work · Block C washrooms', 'Painting · auditorium', 'Solar panel maintenance', 'Lift AMC visit', 'Playground resurfacing'];
  const JOBS = ['PGT Physics', 'TGT English', 'Primary teacher', 'Accounts executive', 'School counsellor', 'Lab assistant'];
  const INC_TYPES = ['Minor injury', 'Fight / scuffle', 'Bullying', 'Theft', 'Property damage', 'Trespass attempt', 'Medical emergency', 'Lost item', 'Child protection'];
  const SEV = ['Low', 'Medium', 'High', 'Critical'];
  const SEV_TONE = { Low: 'neutral', Medium: 'warn', High: 'bad', Critical: 'bad' };
  const LOCS = ['Main gate', 'Bus bay', 'Canteen', 'Playground', 'Block A corridor', 'Block B stairwell', 'Library', 'Science lab', 'Sports complex', 'Auditorium', 'Outside washroom block'];
  const DRILLS = ['Fire', 'Earthquake', 'Lockdown', 'Evacuation'];
  const D_ICON = { Fire: 'flame', Earthquake: 'activity', Lockdown: 'lock', Evacuation: 'door' };
  // how a resolved detection usually turns out, per type
  const DET_NOTE = {
    'Crowding at gate': ['Parents waiting for dismissal — guard managed the queue', 'Second lane opened; cleared in 6 min'],
    'Unattended bag': ['Bag belonged to a Class 9 student — returned', 'Sports kit left after practice — sent to lost and found'],
    Loitering: ['Delivery rider waiting for OTP — moved along', 'Parent waiting early — shown to the visitor lounge'],
    'Perimeter breach': ['Stray dog near fence — no breach', 'Branch on the fence line — trimmed by the gardener'],
    Smoke: ['Steam from canteen kitchen — not smoke', 'Burner practical under teacher supervision — not a fire'],
  };
  const DET = {
    'Unattended bag': { icon: 'package', tone: 'warn', cats: [1, 5] }, 'Crowding at gate': { icon: 'users', tone: 'warn', cats: [3] },
    'Perimeter breach': { icon: 'shield', tone: 'bad', cats: [4] }, Loitering: { icon: 'eye', tone: 'warn', cats: [3, 4] }, Smoke: { icon: 'flame', tone: 'bad', cats: [5, 2] },
  };
  const CCTV_AREAS = ['Classrooms', 'Corridors & staircases', 'Labs & library', 'Gates, entry & exit', 'Playground & periphery', 'Auditorium, canteen & halls', 'Offices & staff rooms', 'Hostel common areas'];
  const ZONES = ['Classrooms', 'Corridors', 'Labs', 'Gates', 'Grounds', 'Halls', 'Offices', 'Hostel'];
  const SCENE = ['class', 'corridor', 'lab', 'gate', 'ground', 'hall', 'office', 'hall'];
  const AP = ['A · Front lawn', 'B · Basketball court', 'C · Football ground', 'D · Junior wing court'];
  const CHECKPOINTS = ['Main gate', 'Gate 2 · bus bay', 'Block A stairwell', 'Block B stairwell', 'Science labs', 'Playground north fence', 'Playground south fence', 'Water tank & pump room', 'DG set room', 'Parking'];
  const SHIFTS = [['Morning', '06:00–14:00'], ['Evening', '14:00–22:00'], ['Night', '22:00–06:00']];
  const POSTS = ['Main gate', 'Gate 2 · bus bay', 'Reception', 'Perimeter patrol', 'CCTV control room', 'Hostel gate', 'Night rounds'];

  /* -------------------------------------------------------------- helpers */
  const mins = (ms) => Math.max(0, Math.round(ms / 60000));
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`);
  const onCampus = (v) => v.status === 'On campus';
  const stay = (v) => mins((v.outAt || NOW()) - v.inAt);
  const overBy = (v) => (onCampus(v) ? stay(v) - (LIMIT[v.purpose] || 60) : -1);
  const isToday = (ts) => ts >= V.at(0, 0);
  const short = (sid) => (V.schoolOf(sid) || {}).short || '';
  const where = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  const plain = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+/, '');
  const stf = (id) => (id ? V.db.get('staff', id) : null);
  const later = () => setTimeout(() => { if (V.router.current && V.router.current.id === ID) V.refresh(); }, 1100);
  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const maskPhone = (p) => V.fmt.mask(p);
  const role = () => V.role().id;
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const canSeeRestricted = () => ['principal', 'chairman'].includes(role());

  /* ----------------------------------------------------------------- seed */
  function mkName(r, g) { return `${r.pick(g === 'F' ? FEMALE : MALE)} ${r.pick(SUR)}`; }
  function mkVisitors(sc) {
    const r = V.seeded(V.hash('sec-vis-' + sc.id + V.iso(V.today)));
    const N = { dwk: 30, ggn: 26, nda: 24, ddn: 14, lko: 20 }[sc.id] || 20;
    const kids = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active');
    const teachers = V.db.where('staff', (s) => s.schoolId === sc.id && s.type === 'Teaching');
    const est = V.db.find('staff', (s) => s.schoolId === sc.id && s.role === 'Estate Manager');
    const acc = V.db.find('staff', (s) => s.schoolId === sc.id && /Account/i.test(s.role));
    const now = NOW(); const out = []; const end = Math.min(now, V.at(16, 30)); const span = Math.max(30, Math.round((end - V.at(8, 0)) / 60000));
    for (let i = 0; i < N; i++) {
      const p = r.weighted([['Parent meeting', 38], ['Delivery', 18], ['Vendor', 14], ['Contractor', 11], ['Interview', 10], ['Official', 7]]);
      let name, meet, studentId = null, company = null;
      if (p === 'Parent meeting' && kids.length) { const k = r.pick(kids); name = r.chance(0.55) ? k.father : k.mother; const t = r.pick(teachers); meet = `${t ? t.name : 'Class teacher'} · ${V.fmt.cls(k.grade, k.section)}`; studentId = k.id; }
      else if (p === 'Delivery') { company = r.pick(COURIERS); name = mkName(r, 'M'); meet = 'Reception'; }
      else if (p === 'Vendor') { company = r.pick(VENDORS); name = mkName(r, r.chance(0.8) ? 'M' : 'F'); meet = acc ? acc.name : 'Accounts office'; }
      else if (p === 'Contractor') { company = r.pick(CONTRACTS); name = mkName(r, 'M'); meet = est ? est.name : 'Estate manager'; }
      else if (p === 'Interview') { company = r.pick(JOBS); name = mkName(r, r.chance(0.6) ? 'F' : 'M'); meet = sc.principal; }
      else { company = r.pick(OFFICIALS); name = mkName(r, 'M'); meet = sc.principal; }
      // the gate opens to visitors 08:00-16:30; after hours everyone has been checked out
      const ago = r.int(6, Math.min(420, span)); const inAt = end - ago * 60000;
      const len = Math.min(Math.max(4, Math.round(r.gauss(LIMIT[p] * 0.62, LIMIT[p] * 0.22))), Math.max(4, Math.round((V.at(18, 0) - inAt) / 60000)));
      const gone = inAt + len * 60000 < now;
      out.push({
        id: `vis-${sc.id}-${i + 1}`, schoolId: sc.id, name, phone: r.pick(['98', '99', '97', '88', '70', '81']) + r.digits(8), purpose: p, meet, studentId, company,
        idType: r.weighted([['Aadhaar', 62], ['Driving licence', 18], ['Company ID', 10], ['Voter ID', 6], ['PAN card', 4]]), idNo: '•••• •••• ' + r.digits(4),
        badge: `${sc.code}-V${101 + i}`, inAt, outAt: gone ? inAt + len * 60000 : null, status: gone ? 'Checked out' : 'On campus',
        preApproved: r.chance(p === 'Parent meeting' ? 0.5 : 0.2), vehicle: r.chance(0.35) ? `${sc.reg.slice(0, 2)} ${r.int(1, 14)} ${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))} ${r.digits(4)}` : null,
      });
    }
    // two visitors past their purpose limit, so the overstay rule has something real to act on
    out.filter((v) => onCampus(v) && v.purpose !== 'Contractor').slice(0, sc.id === 'dwk' || sc.id === 'ggn' ? 2 : 1).forEach((v, k) => { v.inAt = now - (LIMIT[v.purpose] + 9 + k * 17) * 60000; });
    return out;
  }
  function seed() {
    const day = V.iso(V.today);
    if (!V.db.has('visitors') || V.kv('secDay', null) !== day || V.kv('secSeedV', 0) !== SEED_V) {
      V.db.set('visitors', V.schools().flatMap(mkVisitors));
      V.db.set('gatePasses', V.schools().flatMap((sc) => {
        const r = V.seeded(V.hash('sec-gp-' + sc.id + day)); const kids = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active' && s.today === 'P');
        return Array.from({ length: r.int(2, 5) }, (_, i) => { const k = r.pick(kids); const rel = r.weighted([['Father', 45], ['Mother', 40], ['Grandparent', 10], ['Authorised driver', 5]]); return { id: `gp-${sc.id}-${i + 1}`, schoolId: sc.id, studentId: k.id, reason: r.pick(['Medical appointment', 'Family function', 'Unwell — sent home from infirmary', 'Inter-school competition', 'Dental appointment']), relation: rel, guardian: rel === 'Father' ? k.father : rel === 'Mother' ? k.mother : mkName(r, 'M'), at: Math.min(NOW() - r.int(4, 30) * 60000, V.at(r.int(9, 12), r.pick([5, 15, 25, 35, 45, 55]))), method: r.pick(['OTP', 'OTP', 'QR card']), by: 'Gate desk', status: 'Left campus' }; });
      }));
      V.db.set('cctvEvents', V.schools().flatMap((sc) => {
        const r = V.seeded(V.hash('sec-cc-' + sc.id + day)); const cams = camsOf(sc.id).filter((c) => c.online);
        return Array.from({ length: r.int(3, 5) }, (_, i) => {
          const type = r.weighted([['Crowding at gate', 30], ['Unattended bag', 22], ['Loitering', 22], ['Perimeter breach', 14], ['Smoke', 12]]);
          const pool = cams.filter((c) => DET[type].cats.includes(c.cat)); const cam = pool.length ? r.pick(pool) : r.pick(cams);
          const st = i < (sc.id === 'ggn' ? 2 : 1) ? 'New' : r.pick(['Acknowledged', 'Resolved', 'Resolved']);
          return { id: `cce-${sc.id}-${i + 1}`, schoolId: sc.id, type, cam: cam.id, camName: cam.name, area: cam.area, at: Math.min(NOW() - r.int(4, 40) * 60000, type === 'Crowding at gate' ? V.at(r.pick([7, 14]), r.int(14, 44)) : V.at(r.int(9, 15), r.int(0, 59))), conf: +(r.float(0.78, 0.97)).toFixed(2), status: st, note: st === 'Resolved' ? r.pick(DET_NOTE[type]) : '' };
        });
      }));
      V.kvSet('secDay', day);
    }
    if (!V.db.has('visitorInvites')) {
      V.db.set('visitorInvites', V.schools().flatMap((sc) => {
        const r = V.seeded(V.hash('sec-inv-' + sc.id)); const kids = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active');
        return Array.from({ length: r.int(3, 5) }, (_, i) => { const k = r.pick(kids); const h = r.int(9, 13); return { id: `inv-${sc.id}-${i + 1}`, schoolId: sc.id, name: r.chance(0.5) ? k.father : k.mother, phone: k.phone, purpose: 'Parent meeting', meet: `Class teacher · ${V.fmt.cls(k.grade, k.section)}`, date: V.iso(V.addDays(V.today, i < 2 ? 0 : 1)), window: `${h}:00–${h + 1}:00`, code: 'INV-' + r.digits(4), status: 'Sent', by: 'Class teacher' }; });
      }));
    }
    if (!V.db.has('watchlist')) {
      V.db.set('watchlist', [
        { id: 'wl-1', schoolId: 'dwk', name: 'Rakesh Malhotra', reason: 'Court custody order — not authorised to meet or collect a Class 4 student', level: 'Deny entry', addedOn: V.iso(V.addDays(V.today, -64)), by: 'Principal', attempts: 1, lastSeen: null },
        { id: 'wl-2', schoolId: null, name: 'Sonu Pal', reason: 'Former contractor staff — theft complaint filed, police FIR on record', level: 'Deny entry', addedOn: V.iso(V.addDays(V.today, -120)), by: 'Group security head', attempts: 0, lastSeen: null },
        { id: 'wl-3', schoolId: 'ggn', name: 'Bunty Chauhan', reason: 'Barred after misconduct with staff at sports day', level: 'Deny entry', addedOn: V.iso(V.addDays(V.today, -41)), by: 'Principal', attempts: 0, lastSeen: null },
        { id: 'wl-4', schoolId: 'ggn', name: 'Unidentified man, grey hoodie', reason: 'Seen photographing children at Gate 2 twice this week — face template from CCTV', level: 'Alert security', addedOn: V.iso(V.addDays(V.today, -2)), by: 'Vidyora AI (CCTV)', attempts: 2, lastSeen: NOW() - 26 * 3600e3 },
        { id: 'wl-5', schoolId: null, name: 'Manoj Tiwari', reason: 'Vendor blacklisted — fake invoices', level: 'Alert security', addedOn: V.iso(V.addDays(V.today, -210)), by: 'Accounts head', attempts: 0, lastSeen: null },
      ]);
    }
    const fresh = V.kv('secSeedV', 0) !== SEED_V;
    if (!V.db.has('incidents') || fresh) {
      const SEVBY = { 'Minor injury': [['Low', 70], ['Medium', 30]], 'Fight / scuffle': [['Medium', 70], ['High', 30]], 'Lost item': [['Low', 100]], 'Property damage': [['Low', 60], ['Medium', 40]], Bullying: [['Medium', 70], ['High', 30]], 'Medical emergency': [['Medium', 55], ['High', 40], ['Critical', 5]], Theft: [['Medium', 80], ['High', 20]], 'Trespass attempt': [['Medium', 50], ['High', 50]], 'Child protection': [['High', 100]] };
      V.db.set('incidents', V.schools().flatMap((sc) => {
        const r = V.seeded(V.hash('sec-inc2-' + sc.id)); const kids = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active');
        const byG = V.groupBy(kids, (k) => k.grade); const grades = Object.keys(byG).filter((g) => V.gradeIndex(g) >= 4);
        const staff = V.db.where('staff', (s) => s.schoolId === sc.id && (s.type === 'Teaching' || s.role === 'Security Guard'));
        const n = { dwk: 13, ggn: 11, nda: 10, ddn: 8, lko: 6 }[sc.id] || 8;
        const repeat = r.pick(grades.length ? grades : Object.keys(byG));
        const fixed = ['Fight / scuffle', 'Bullying', ...(sc.id === 'dwk' || sc.id === 'nda' || sc.id === 'ddn' ? ['Child protection'] : [])];
        let pair = null;
        const list = Array.from({ length: n }, (_, i) => {
          const type = fixed[i] || r.weighted([['Minor injury', 30], ['Fight / scuffle', 12], ['Lost item', 14], ['Property damage', 11], ['Bullying', 6], ['Medical emergency', 9], ['Theft', 8], ['Trespass attempt', 6]]);
          const ago = i < 2 ? r.int(3, 26) : r.int(0, 62); const sev = r.weighted(SEVBY[type]);
          const loc = type === 'Fight / scuffle' && r.chance(0.6) ? 'Canteen' : type === 'Trespass attempt' ? r.pick(['Main gate', 'Playground']) : type === 'Lost item' ? r.pick(['Library', 'Sports complex', 'Bus bay', 'Canteen']) : r.pick(LOCS);
          const conflict = type === 'Fight / scuffle' || type === 'Bullying';
          const g = conflict ? (i < 2 || r.chance(0.5) ? repeat : r.pick(grades.length ? grades : Object.keys(byG))) : r.pick(Object.keys(byG));
          let ppl = type === 'Trespass attempt' ? [] : r.sample(byG[g] || kids, conflict ? 2 : 1).map((k) => k.id);
          if (conflict && i < 2) { if (pair) ppl = [pair, ppl.find((x) => x !== pair) || ppl[0]]; else pair = ppl[0]; }
          const st = ago > 7 ? (r.chance(0.92) ? 'Closed' : 'Under investigation') : r.pick(['Open', 'Under investigation', 'Closed']);
          return { id: `inc-${sc.id}-${i + 1}`, schoolId: sc.id, type, location: loc, severity: sev, people: ppl, peopleText: type === 'Trespass attempt' ? 'Unknown adult (outsider)' : undefined, actions: ACT[type] || 'Logged; parents informed.', status: st, at: V.at(r.int(8, 14), r.int(0, 59), -ago), by: (r.pick(staff) || {}).name || 'Duty teacher', restricted: type === 'Child protection', voice: false };
        });
        V.sortBy(list, (x) => x.at).forEach((x, q) => { x.no = `INC-${sc.code}-${String(201 + q).padStart(4, '0')}`; });
        return list;
      }));
    }
    if (!V.db.has('drills') || fresh) {
      const LNOTES = { 0: ['All doors locked and lights off inside 60 s', 'Code word reached every class over the PA', 'Gate staff sealed both gates in 40 s'], 1: ['One child was in the washroom; buddy system worked', 'One class door would not lock — carpenter ticket raised'], 2: ['Two students were on the playground; PT teacher sheltered them in the sports room', 'Two corridor doors left open — wardens re-briefed'] };
      const NOTES = { 0: ['PA audible in all blocks', 'Wardens wore vests; headcount sheet complete', 'Block C stair 2 congested for ~40 s', 'Junior wing slower — Nursery helpers short by 2'], 1: ['One student found in the library, joined late', 'One child was in the washroom; buddy system worked'], 2: ['Two students found in the library, joined late', 'Two Class 9 students reached the wrong assembly point'] };
      V.db.set('drills', V.schools().flatMap((sc) => {
        const r = V.seeded(V.hash('sec-dr2-' + sc.id)); const total = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active').length;
        const off = V.hash(sc.id) % 9; const cnt = r.int(5, 7);
        return Array.from({ length: cnt }, (_, i) => {
          const type = ['Fire', 'Earthquake', 'Lockdown', 'Evacuation', 'Fire', 'Lockdown', 'Fire'][i]; const lock = type === 'Lockdown';
          const secs = Math.round(lock ? 118 - i * 9 + r.int(-6, 6) : 262 - i * 17 + r.int(-8, 8) + (type === 'Earthquake' ? 40 : 0));
          const present = Math.round(total * r.float(0.9, 0.95)); const miss = r.weighted([[0, 55], [1, 30], [2, 15]]);
          return { id: `dr-${sc.id}-${i + 1}`, schoolId: sc.id, type, at: V.at(r.int(9, 12), r.pick([0, 15, 30, 45]), -(236 - i * 34 - off * 2 + r.int(-3, 3) + (sc.id === 'ggn' || sc.id === 'nda' ? 30 : 0))), secs, total: present, accounted: present, late: miss, score: V.clamp(Math.round(100 - secs / (lock ? 6 : 11) - miss * 3 + r.int(-2, 2)), 62, 98), notes: r.pick((lock ? LNOTES : NOTES)[miss]), by: sc.principal };
        });
      }));
    }
    if (fresh) V.kvSet('secSeedV', SEED_V);
  }
  const ACT = {
    'Minor injury': 'First aid at infirmary; parent informed by app.', 'Fight / scuffle': 'Separated by duty teacher; counsellor session booked; parents called in.', Bullying: 'Anti-bullying committee notified; both families met the counsellor.',
    Theft: 'Bags checked with consent; item recovered from lost & found.', 'Property damage': 'Estate ticket raised; cost recovery note to parents.', 'Trespass attempt': 'Person turned back at gate; CCTV clip saved; beat officer informed.',
    'Medical emergency': 'Nurse attended; ambulance on standby; parent escorted child to hospital.', 'Lost item': 'Logged in lost & found; announcement made.', 'Child protection': 'Referred to the designated child-protection officer; POCSO protocol followed.',
  };

  /* ----------------------------------------------------------------- CCTV */
  const CAM_NAMES = {
    1: ['Block A · ground floor corridor', 'Block A · first floor corridor', 'Block B · ground floor corridor', 'Block B · first floor corridor', 'Block A stairwell', 'Block B stairwell', 'Block C · corridor', 'Junior wing corridor', 'Block C stairwell', 'Block A · second floor corridor'],
    2: ['Physics lab', 'Chemistry lab', 'Biology lab', 'Computer lab 1', 'Computer lab 2', 'Library · reading hall', 'Library · stacks', 'Robotics lab', 'Maths lab', 'Composite science lab'],
    3: ['Main gate · inbound', 'Main gate · outbound', 'Gate 2 · bus bay', 'Reception lobby', 'Visitor waiting area', 'Service gate', 'Pick-up lane', 'Bus bay north'],
    4: ['Playground north', 'Playground south', 'Perimeter wall east', 'Perimeter wall west', 'Basketball court', 'Parking lot', 'Perimeter wall north', 'Sports complex entrance', 'Garden', 'Perimeter wall south'],
    5: ['Canteen', 'Auditorium', 'Multipurpose hall', 'Activity room', 'Music room', 'Dance studio', 'Canteen servery', 'Assembly area'],
    6: ['Admin office', 'Accounts counter', 'Principal office lobby', 'Staff room', 'Exam cell', 'Infirmary', 'Record room'],
    7: ['Hostel A common room', 'Hostel B common room', 'Dining hall', 'Hostel A corridor', 'Hostel B corridor', 'Study hall'],
  };
  function cctvProfile(sid) {
    const p = V.db.has('compProfiles') ? V.db.get('compProfiles', 'cp-' + sid) : null;
    if (p && p.cctv) return { src: p, areas: p.cctv.areas, audio: p.cctv.audio, days: p.cctv.days, offline: p.cctv.offline };
    const st = V.kv('secCctv', () => ({}));
    if (!st[sid]) {
      const sc = V.schoolOf(sid) || { grades: V.GRADES, sections: 2 }; const r = V.seeded(V.hash('sec-cctv-' + sid)); const secs = sc.grades.length * sc.sections;
      const req = [secs, Math.round(secs * 0.45) + 8, sc.grades.length > 8 ? 14 : 5, 6, 12, 6, 10, sc.boarding ? 18 : 0];
      const areas = req.map((q) => [Math.max(0, q - r.int(0, 2)), q]);
      st[sid] = { areas, audio: Math.round(V.sum(areas, (a) => a[0]) * 0.8), days: sid === 'lko' ? 12 : 21, offline: r.int(0, 3) };
    }
    return Object.assign({ src: null }, st[sid]);
  }
  const CAMS = {};
  function camsOf(sid) {
    const p = cctvProfile(sid); const key = JSON.stringify(p.areas) + p.offline;
    if (CAMS[sid] && CAMS[sid].key === key) return CAMS[sid].list;
    const sc = V.schoolOf(sid) || { grades: V.GRADES, sections: 2, code: 'X' }; const list = [];
    const cls = []; sc.grades.forEach((g) => { for (let k = 0; k < sc.sections; k++) cls.push(`Classroom ${V.fmt.cls(g, 'ABCDE'[k])}`); });
    p.areas.forEach(([n], cat) => { for (let k = 0; k < n; k++) { const pool = cat === 0 ? cls : CAM_NAMES[cat] || []; const nm = pool[k] || `${(pool[k % (pool.length || 1)] || ZONES[cat])} ${Math.floor(k / (pool.length || 1)) + 1}`; list.push({ id: `${sid}-cam-${cat}-${k + 1}`, sid, cat, zone: ZONES[cat], area: CCTV_AREAS[cat], name: nm, scene: cat === 4 && /Perimeter|Garden|Parking/.test(nm) ? 'perimeter' : SCENE[cat], online: true, no: list.length + 1 }); } });
    const off = V.seeded(V.hash('sec-off-' + sid)).sample(list.filter((c) => c.cat !== 3), Math.min(p.offline, list.length));
    off.forEach((c) => { c.online = false; c.since = NOW() - (2 + (V.hash(c.id) % 30)) * 3600e3; });
    CAMS[sid] = { key, list };
    return list;
  }
  function setCctv(sid, patch) {
    const p = cctvProfile(sid);
    if (p.src) Object.assign(p.src.cctv, patch); else Object.assign(V.kv('secCctv', {})[sid], patch);
    V.save(); delete CAMS[sid];
  }

  /* --------------------------------------------------------- guardians */
  function guardiansOf(s) {
    const r = V.seeded(V.hash('sec-gd-' + s.id)); const extra = (V.kv('secGuardians', {}) || {})[s.id] || [];
    const g = [
      { id: s.id + '-f', name: s.father, relation: 'Father', phone: s.phone, photo: true, idOk: true },
      { id: s.id + '-m', name: s.mother, relation: 'Mother', phone: s.phone.slice(0, 2) + String(V.hash(s.id + 'm')).slice(0, 8).padEnd(8, '4'), photo: true, idOk: true },
    ];
    if (r.chance(0.45)) g.push({ id: s.id + '-x', name: `${r.pick(MALE)} ${s.name.split(' ').slice(-1)[0]}`, relation: r.pick(['Grandfather', 'Uncle', 'Authorised driver']), phone: '9' + r.digits(9), photo: r.chance(0.7), idOk: true });
    return g.concat(extra);
  }

  /* ------------------------------------------------------------ actions */
  function checkOut(v, quiet) {
    v.status = 'Checked out'; v.outAt = NOW(); V.db.update('visitors', v.id, {});
    V.log(`Checked out visitor ${v.name} (${v.badge}) after ${dur(stay(v))}`, { module: ID, schoolId: v.schoolId });
    if (!quiet) V.toast(`**${v.name}** checked out · ${dur(stay(v))} on campus · badge ${v.badge} returned`, { tone: 'good' });
  }
  function badgeHtml(v) {
    const sc = V.schoolOf(v.schoolId) || {}; const till = new Date(v.inAt + (LIMIT[v.purpose] || 60) * 60000);
    return `<div class="sec-badge"><div class="sb-h"><b>${V.esc(sc.name || '')}</b><span>${V.esc(sc.campus || '')}</span></div><div class="sb-t">VISITOR</div>
      <div class="sb-b"><div class="sb-ph">${V.esc(V.initials(v.name))}</div><div><b class="sb-n">${V.esc(v.name)}</b><div>${V.esc(v.purpose)}${v.company ? ' · ' + V.esc(v.company) : ''}</div><div>To meet: ${V.esc(v.meet || '—')}</div><div>In ${V.fmt.time(v.inAt)} · valid till ${V.fmt.time(till)}</div></div></div>
      <div class="sb-f"><div>${V.ui.qr(v.badge + '|' + v.id, 92)}</div><div><b>${V.esc(v.badge)}</b><small>Wear visibly · escorted beyond reception · return at exit</small></div></div></div>`;
  }
  const BADGE_CSS = '.sec-badge{width:300px;border:2px solid #111;border-radius:14px;padding:14px;font-size:12px}.sb-h b{display:block;font-size:13px}.sb-h span{color:#555}.sb-t{margin:10px 0;padding:6px;text-align:center;background:#111;color:#fff;font-weight:700;letter-spacing:.2em;border-radius:6px}.sb-b{display:flex;gap:10px}.sb-ph{width:64px;height:76px;border-radius:8px;background:#eee;display:grid;place-items:center;font-size:20px;font-weight:700;color:#555}.sb-n{font-size:15px}.sb-f{display:flex;gap:10px;align-items:center;margin-top:10px}.sb-f small{display:block;color:#555}';
  const printBadge = (v) => { V.ui.print(`Visitor badge ${v.badge}`, badgeHtml(v), BADGE_CSS); V.log(`Printed visitor badge ${v.badge} for ${v.name}`, { module: ID, schoolId: v.schoolId }); };
  function watchHit(name, sid) {
    const toks = String(name || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    return V.db.all('watchlist').find((w) => (!w.schoolId || w.schoolId === sid) && !/unidentified/i.test(w.name) && w.name.toLowerCase().split(/\s+/).filter((x) => toks.includes(x)).length >= 2) || null;
  }
  function resolveHost(meet, sid) {
    const staff = V.ai.findStaff(String(meet || '').toLowerCase().replace(/[^a-z ]/g, ' ')).filter((s) => s.schoolId === sid);
    return staff[0] || null;
  }

  function checkInForm(pre = {}) {
    const sid = pre.schoolId || V.activeSchoolId();
    V.ui.form({
      title: 'Check in a visitor', sub: `${short(sid)} gate · Vidyora screens every visitor against the watchlist before printing a badge`,
      voiceSample: 'visitor Ramesh Gupta, phone 98100 12345, meeting Mrs Kapoor for 6B, purpose parent meeting, ID Aadhaar',
      values: Object.assign({ purpose: 'Parent meeting', idType: 'Aadhaar' }, pre),
      fields: [
        { key: 'name', label: 'Name', required: true, aliases: ['visitor', 'naam', 'visitor name'] },
        { key: 'phone', label: 'Phone', type: 'tel', required: true, aliases: ['mobile', 'number', 'phone number'] },
        { key: 'purpose', label: 'Purpose', type: 'select', options: PURPOSES, required: true, aliases: ['reason', 'kaam', 'purpose of visit'] },
        { key: 'meet', label: 'To meet', required: true, aliases: ['meet', 'meeting', 'host', 'milna', 'to see'], hint: 'Staff name and class, e.g. “Mrs Kapoor, 6B”' },
        { key: 'idType', label: 'ID type', type: 'select', options: ID_TYPES, aliases: ['id', 'id proof', 'pehchan'] },
        { key: 'idNo', label: 'ID last 4 digits', placeholder: 'Only the last 4 are stored', aliases: ['last four', 'id number', 'last 4'] },
        { key: 'company', label: 'Company / from', aliases: ['company', 'from', 'organisation'] },
        { key: 'vehicle', label: 'Vehicle number', aliases: ['vehicle', 'car', 'gaadi number'] },
      ],
      submitLabel: 'Screen & check in', submitIcon: 'shield-check',
      onSubmit: (v) => { screen(Object.assign({}, v, { schoolId: sid, invite: pre.invite })); },
    });
  }
  async function screen(v) {
    const sid = v.schoolId; const host = resolveHost(v.meet, sid); const hit = watchHit(v.name, sid);
    const inv = v.invite ? V.db.get('visitorInvites', v.invite) : V.db.find('visitorInvites', (i) => i.schoolId === sid && i.status === 'Sent' && i.date === V.iso(V.today) && (i.phone === v.phone || i.name.toLowerCase() === String(v.name).toLowerCase()));
    const steps = [
      ['ID captured', v.idNo ? `${v.idType} ending ${String(v.idNo).slice(-4)} · only last 4 digits stored (DPDP)` : `${v.idType} sighted · number not stored`, 'good'],
      ['Watchlist screening', hit ? `Match: ${hit.name} — ${hit.reason}` : 'No match on the group watchlist or police circulars', hit ? 'bad' : 'good'],
      ['Host check', host ? `${host.name} is ${host.today === 'P' ? 'on campus today' : 'not in today — reception will redirect'}` : 'Host not matched to a staff record — reception will confirm', host && host.today === 'P' ? 'good' : 'warn'],
      ['Pre-approval', inv ? `Invite ${inv.code} found · ${inv.window}` : 'Walk-in — host will be asked to confirm on the app', inv ? 'good' : 'info'],
      ['Time limit', `${v.purpose}: ${LIMIT[v.purpose]} min before an overstay alert`, 'info'],
    ];
    const md = V.ui.modal({ title: 'Screening visitor', sub: `${V.esc(v.name)} · ${V.esc(v.purpose)}`, size: 'lg', body: `<div class="sec-scr">${steps.map((s, i) => `<div class="sec-step" data-i="${i}"><span class="ss-i">${V.icon('refresh', 14)}</span><div><b>${s[0]}</b><small>Checking…</small></div></div>`).join('')}</div><div class="sec-scr-out mt"></div>` });
    for (let i = 0; i < steps.length; i++) {
      await V.ai.think(260, 520); if (!md.el.isConnected) return;
      const el = md.el.querySelector(`.sec-step[data-i="${i}"]`); el.className = 'sec-step ' + steps[i][2];
      el.innerHTML = `<span class="ss-i">${V.icon(steps[i][2] === 'good' ? 'check' : steps[i][2] === 'bad' ? 'x' : steps[i][2] === 'warn' ? 'alert' : 'info', 14)}</span><div><b>${steps[i][0]}</b><small>${V.esc(steps[i][1])}</small></div>`;
      if (hit && i === 1) break;
    }
    const out = md.el.querySelector('.sec-scr-out');
    if (hit) {
      hit.attempts = (hit.attempts || 0) + 1; hit.lastSeen = NOW(); V.save();
      V.log(`Watchlist match at gate: ${v.name} (${hit.level}) — entry held`, { module: ID, schoolId: sid });
      V.notify({ title: `Watchlist match at ${short(sid)} gate`, text: `${v.name}: ${hit.reason}. Entry held at the gate.`, tone: 'bad', icon: 'shield', schoolId: sid, href: 'security' });
      out.innerHTML = `<div class="sec-deny"><b>${V.icon('alert', 16)} Do not admit</b><p>${V.esc(hit.reason)}. Keep the person at the gate, stay courteous, and wait for the duty officer.</p><div class="row wrap gap-s">${V.ui.btn('Deny entry & alert principal', { kind: 'danger', icon: 'lock', act: 'sd-deny' })}${V.ui.btn('Override with reason', { kind: 'ghost', act: 'sd-over' })}</div></div>`;
      V.bind(md.el, {
        'sd-deny': () => { V.log(`Entry denied to ${v.name} at ${short(sid)} gate; principal alerted`, { module: ID, schoolId: sid }); V.toast(`Entry denied · principal and duty officer alerted`, { tone: 'bad' }); md.close(); V.refresh(); },
        'sd-over': () => { md.close(); admit(v, host, inv, 'Override: watchlist match accepted by principal'); },
      });
      return;
    }
    admit(v, host, inv, null, md);
  }
  function admit(v, host, inv, override, md) {
    v.meet = String(v.meet || '').replace(/\s+for\s+(class\s+)?/i, ' · ').replace(/\b(Mrs|Mr|Ms|Dr)\b(?!\.)/g, '$1.');
    const sid = v.schoolId; const sc = V.schoolOf(sid) || { code: 'X' };
    const n = V.db.where('visitors', (x) => x.schoolId === sid).length;
    const rec = V.db.add('visitors', { schoolId: sid, name: v.name, phone: String(v.phone || '').replace(/\D/g, '').slice(-10), purpose: v.purpose, meet: host ? `${host.name}${/\d[A-E]\b/i.test(v.meet) ? ' · ' + (String(v.meet).match(/\b\d{1,2}\s*[A-E]\b/i) || [''])[0].replace(/\s/g, '').toUpperCase() : ''}` : v.meet, studentId: null, company: v.company || null, idType: v.idType || 'Aadhaar', idNo: v.idNo ? '•••• •••• ' + String(v.idNo).replace(/\D/g, '').slice(-4) : '—', badge: `${sc.code}-V${101 + n}`, inAt: NOW(), outAt: null, status: 'On campus', preApproved: !!inv, vehicle: v.vehicle || null, override: override || undefined });
    if (inv) { inv.status = 'Used'; V.save(); }
    V.log(`Visitor ${rec.name} checked in (${rec.purpose}, badge ${rec.badge})${override ? ' — ' + override : ''}`, { module: ID, schoolId: sid });
    if (host && host.today === 'P') V.toast(`${host.name} notified on the staff app — ${rec.name} is at reception`, { tone: 'ai' });
    const body = `<div class="sec-ok"><div class="row gap-s" style="color:var(--good);font-weight:600">${V.icon('check-circle', 18)} Cleared · badge ${V.esc(rec.badge)}</div>${badgeHtml(rec)}</div>`;
    if (md && md.el.isConnected) {
      md.el.querySelector('.sec-scr-out').innerHTML = `${body}<div class="row gap-s mt">${V.ui.btn('Print badge', { kind: 'primary', icon: 'printer', act: 'sd-print' })}${V.ui.btn('Done', { kind: 'ghost', act: 'sd-done' })}</div>`;
      V.bind(md.el, { 'sd-print': () => printBadge(rec), 'sd-done': () => md.close() });
    } else V.ui.modal({ title: 'Visitor checked in', sub: rec.name, body, actions: [{ label: 'Done', kind: 'ghost' }, { label: 'Print badge', icon: 'printer', onClick: () => printBadge(rec) }] });
    if (V.router.current && V.router.current.id === ID) setTimeout(V.refresh, 300);
    return rec;
  }
  function inviteForm() {
    const sid = V.activeSchoolId();
    V.ui.form({
      title: 'Send a pre-approved invite', sub: 'The visitor gets a QR code by SMS; scanning it at the gate skips the queue',
      voiceSample: 'invite Neha Arora, phone 98111 22334, meeting Ms Iyer for 7C, tomorrow at 11 am',
      values: { date: V.iso(V.addDays(V.today, 1)), time: '11:00', purpose: 'Parent meeting' },
      fields: [
        { key: 'name', label: 'Visitor name', required: true, aliases: ['invite', 'visitor', 'naam'] },
        { key: 'phone', label: 'Mobile', type: 'tel', required: true, aliases: ['phone', 'mobile', 'number'] },
        { key: 'purpose', label: 'Purpose', type: 'select', options: PURPOSES, aliases: ['purpose', 'reason'] },
        { key: 'meet', label: 'To meet', required: true, aliases: ['meeting', 'meet', 'host', 'milna'] },
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['date', 'on', 'din'] },
        { key: 'time', label: 'Arrival from', type: 'time', aliases: ['at', 'time', 'baje'] },
      ],
      submitLabel: 'Send invite', submitIcon: 'qr',
      onSubmit: (v) => {
        const h = +(String(v.time || '11:00').split(':')[0]); const code = 'INV-' + String(1000 + (V.hash(v.name + v.date) % 9000));
        V.db.add('visitorInvites', { schoolId: sid, name: v.name, phone: v.phone, purpose: v.purpose || 'Parent meeting', meet: v.meet, date: v.date, window: `${h}:00–${h + 1}:00`, code, status: 'Sent', by: V.role().name });
        V.log(`Pre-approved invite ${code} sent to ${v.name} for ${V.fmt.date(v.date)}`, { module: ID, schoolId: sid });
        V.toast(`Invite **${code}** sent to ${v.name} by SMS with a gate QR`, { tone: 'good' }); V.refresh();
      },
    });
  }

  /* ---------------------------------------------------- automations panel */
  function autoPanel(host, kvName, defs) {
    const st = V.kv(kvName, () => ({}));
    defs.forEach((d, i) => { if (!st[d.id]) st[d.id] = { on: true, last: NOW() - (i * 7 + 3) * 60e3, runs: 0 }; });
    const draw = () => { host.innerHTML = `<div class="list">${defs.map((d) => { const s = st[d.id]; return `<div class="li cx-auto${s.on ? '' : ' off'}"><span class="ico ${s.on ? 'ai' : ''}">${V.icon(d.icon || 'workflow', 16)}</span><div class="t"><b>${V.esc(d.name)}</b><small>${V.esc(d.rule)}</small><small class="cx-am">${s.on ? `Last run ${V.fmt.rel(s.last)} · ${V.esc(d.effect())}` : 'Paused — nothing will run until resumed'}</small></div>${V.ui.toggle(s.on, 'cx-tog', d.id)}${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'cx-run', id: d.id })}</div>`; }).join('')}</div>`; };
    draw();
    V.bind(host, {
      'cx-tog': (el) => { const d = defs.find((x) => x.id === el.dataset.id); const s = st[d.id]; s.on = !s.on; V.save(); V.log(`${s.on ? 'Resumed' : 'Paused'} automation “${d.name}”`, { module: ID }); V.toast(`${d.name} — ${s.on ? 'resumed' : 'paused'}`, { tone: s.on ? 'good' : 'warn' }); draw(); },
      'cx-run': async (el) => { const d = defs.find((x) => x.id === el.dataset.id); el.classList.add('busy'); await V.ai.think(450, 850); const msg = d.run(); const s = st[d.id]; s.last = NOW(); s.runs = (s.runs || 0) + 1; V.save(); V.log(`Automation “${d.name}” ran — ${V.ai.plain(msg)}`, { module: ID }); V.toast(msg, { tone: 'ai' }); if (host.isConnected) draw(); },
    });
  }

  /* ============================================================== RENDER */
  let wallZone = 'Priority', wallLayout = 3, wallPage = 0, wallCycle = false, wallSid = null, lastStart = null, incRevealed = new Set(), pickSel = null;

  function render(root, ctx) {
    seed();
    const tab = ['gate', 'pickup', 'cctv', 'incidents', 'drills', 'guards'].includes(ctx.sub) ? ctx.sub : 'gate';
    const vis = V.db.scope('visitors', (v) => isToday(v.inAt));
    const inNow = vis.filter(onCampus); const overs = inNow.filter((v) => overBy(v) > 0);
    const newDet = V.db.scope('cctvEvents', (e) => e.status === 'New');
    const openInc = V.db.scope('incidents', (i) => i.status !== 'Closed');
    const pg = V.ui.page(root, {
      title: 'Security & <b>gate</b>',
      sub: [`${inNow.length} visitors on campus`, `${V.db.scope('staff', (s) => s.role === 'Security Guard' && s.today === 'P').length} guards on duty`],
      tabs: [{ id: 'gate', label: 'Gate & visitors', count: overs.length || null }, { id: 'pickup', label: 'Pickup & gate passes' }, { id: 'cctv', label: 'CCTV', count: newDet.length || null }, { id: 'incidents', label: 'Incidents', count: openInc.length || null }, { id: 'drills', label: 'Drills & SOS' }, { id: 'guards', label: 'Guards & patrols' }],
      tab,
      actions: [
        { label: 'Report incident', icon: 'alert', kind: 'soft', onClick: () => incidentForm() },
        { label: 'Start a drill', icon: 'siren', kind: 'soft', onClick: () => drillPicker() },
        { label: 'Check in visitor', icon: 'user-plus', onClick: () => checkInForm() },
      ],
    });
    if (tab === 'gate') renderGate(root, pg, ctx, vis);
    if (tab === 'pickup') renderPickup(root, pg, ctx);
    if (tab === 'cctv') renderCctv(root, pg, ctx);
    if (tab === 'incidents') renderIncidents(root, pg, ctx);
    if (tab === 'drills') renderDrills(root, pg, ctx);
    if (tab === 'guards') renderGuards(root, pg, ctx);
  }

  /* ---------------------------------------------------------------- gate */
  function renderGate(root, pg, ctx, vis) {
    const inNow = vis.filter(onCampus); const overs = V.sortBy(inNow.filter((v) => overBy(v) > 0), (v) => overBy(v), -1);
    const invites = V.sortBy(V.db.scope('visitorInvites', (i) => i.date >= V.iso(V.today)), (i) => i.date + i.window);
    const hits = V.db.all('watchlist').filter((w) => (!w.schoolId || V.isGroup() || w.schoolId === V.state.ui.school));
    const recent = hits.filter((w) => w.lastSeen && NOW() - w.lastSeen < 3 * 86400e3);
    const avgStay = V.avg(vis.filter((v) => !onCampus(v)), stay);
    const parents = vis.filter((v) => v.purpose === 'Parent meeting');
    const ins = [];
    if (overs.length) ins.push({ tone: 'warn', text: `**${overs.length} visitor${overs.length > 1 ? 's have' : ' has'} overstayed** — ${overs.slice(0, 2).map((v) => `**${v.name}** (${v.purpose.toLowerCase()}, ${dur(stay(v))} vs ${LIMIT[v.purpose]} min allowed${V.isGroup() ? ', ' + short(v.schoolId) : ''})`).join('; ')}. I can ping the hosts and send the nearest guard to escort them out.`, action: { label: 'Ping hosts & send escort', icon: 'send', run: () => { overs.forEach((v) => { v.escort = NOW(); }); V.save(); V.log(`Overstay escort requested for ${overs.length} visitor(s); hosts pinged`, { module: ID }); later(); return `${overs.length} host${overs.length > 1 ? 's' : ''} pinged · guard escort on the way`; } }, secondary: { label: 'Check all out', run: () => { overs.forEach((v) => checkOut(v, true)); V.toast(`${overs.length} visitors checked out`, { tone: 'good' }); V.refresh(); } } });
    const wl = recent.find((w) => /Unidentified/i.test(w.name)) || recent[0];
    if (wl) ins.push({ tone: 'bad', text: `**Watchlist:** ${String(wl.name)} — ${String(wl.reason)}. Seen ${V.fmt.rel(wl.lastSeen)}${wl.schoolId ? ' at ' + short(wl.schoolId) : ''}. Pushing the face template to every gate camera and briefing guards at dismissal is the usual step.`, action: { label: 'Brief guards & arm gate cameras', icon: 'shield', run: () => { wl.armed = NOW(); V.save(); V.log(`Watchlist alert for “${wl.name}” pushed to gate cameras and guard app`, { module: ID, schoolId: wl.schoolId }); V.notify({ title: 'Gate cameras armed for a watchlist face', text: `${wl.name} — guards briefed before dismissal.`, tone: 'warn', icon: 'shield', schoolId: wl.schoolId, href: 'security/cctv' }); return 'Face template armed on gate cameras · guards briefed'; } } });
    const nowM = new Date().getHours() * 60 + new Date().getMinutes();
    const peak = nowM < 11 * 60 ? '11:30–12:30' : nowM < 14 * 60 + 30 ? '13:45–14:30' : `07:30–08:10 ${V.today.getDay() === 6 ? 'on Monday' : 'tomorrow'}`;
    const why = nowM < 11 * 60 ? 'junior dismissal' : nowM < 14 * 60 + 30 ? 'dismissal pickups' : 'morning arrivals';
    // after the gate closes, close the day: everything checked out, one register to send
    if (!inNow.length && nowM >= 16 * 60 + 30 && vis.length) {
      const longest = V.sortBy(vis, (v) => -stay(v))[0];
      ins.push({ tone: 'good', text: `**Gate register closed clean** — all **${vis.length}** of today's visitors were checked out${V.isGroup() ? ' across the group' : ''}. Longest visit: ${String(longest.name)} (${longest.purpose.toLowerCase()}, ${dur(stay(longest))}). I can send the day's register to the principal's inbox.`, action: { label: 'Send day register', icon: 'send', run: () => { V.kvSet('secRegSent', { at: NOW(), n: vis.length }); V.log(`Day's visitor register (${vis.length} entries) sent to the principal`, { module: ID }); V.notify({ title: "Today's visitor register", text: `${vis.length} visits, all checked out. Longest: ${longest.name}.`, tone: 'info', icon: 'door', href: 'security' }); return `Register of ${vis.length} visits sent to the principal`; } } });
    }
    ins.push({ tone: 'info', text: `**${Math.round((parents.length / (vis.length || 1)) * 100)}%** of today's visitors are parents; ${parents.filter((v) => v.preApproved).length} came on a QR invite and cleared the gate in under 30 s. Predicted next rush: **${peak}** (${why}) — I'll open the second visitor lane.`, action: { label: 'Open second lane at the rush', icon: 'door', run: () => { V.kvSet('secLane2', { at: NOW(), window: peak }); V.log(`Second visitor lane scheduled for ${peak}`, { module: ID }); return `Second lane scheduled for ${peak} · guard rostered`; } } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'On campus now', value: inNow.length, sub: `${overs.length} overstaying`, icon: 'users' },
        { label: 'Checked in today', value: vis.length, sub: `${vis.filter((v) => !onCampus(v)).length} checked out`, icon: 'log-in' },
        { label: 'Average stay', value: Math.round(avgStay || 0), suffix: 'min', sub: 'completed visits today', icon: 'clock' },
        { label: 'Pre-approved', value: vis.filter((v) => v.preApproved).length / (vis.length || 1), fmt: 'pct', sub: 'arrived on a QR invite', icon: 'qr' },
        { label: 'Watchlist', value: hits.length, sub: `${recent.length} sighting${recent.length === 1 ? '' : 's'} in 3 days`, icon: 'shield' },
      ])}
      <section class="panel mt" id="sec-reg"></section>
      <div class="grid g3 mt">
        ${V.ui.panel({ title: 'Overstay alerts', sub: 'Past the time allowed, and the next few to cross it', flush: true, body: `<div class="list sec-scroll">${overs.map((v) => `<div class="li"><span class="ico warn">${V.icon('clock', 16)}</span><div class="t"><b class="ellip">${V.esc(v.name)}</b><small class="ellip">${V.esc(v.purpose)} · ${overBy(v)} min over${V.isGroup() ? ' · ' + short(v.schoolId) : ''}${v.escort ? ' · escort sent' : ''}</small></div>${V.ui.btn('Check out', { kind: 'soft', size: 'xs', act: 'sg-out', id: v.id })}</div>`).join('') || `<div class="li"><span class="ico good">${V.icon('check', 16)}</span><div class="t"><b>No overstays</b><small>Every visitor is inside their time window</small></div></div>`}${V.sortBy(inNow.filter((v) => overBy(v) > -15 && overBy(v) <= 0), (v) => -overBy(v)).slice(0, 4).map((v) => `<div class="li"><span class="ico info">${V.icon('history', 16)}</span><div class="t"><b class="ellip">${V.esc(v.name)}</b><small class="ellip">${V.esc(v.purpose)} · limit in ${-overBy(v) || 1} min${V.isGroup() ? ' · ' + short(v.schoolId) : ''}</small></div>${V.ui.badge('Approaching', 'info', { dot: false })}</div>`).join('')}</div>` })}
        ${V.ui.panel({ title: 'Pre-approved invites', sub: `${invites.filter((i) => i.status === 'Sent').length} awaiting arrival`, right: V.ui.btn('Invite', { kind: 'soft', size: 'xs', icon: 'plus', act: 'sg-inv' }), flush: true, body: `<div class="list sec-scroll">${invites.slice(0, 8).map((i) => `<div class="li"><span class="ico ${i.status === 'Used' ? 'good' : 'info'}">${V.icon('qr', 16)}</span><div class="t"><b class="ellip">${V.esc(i.name)}</b><small class="ellip">${i.date === V.iso(V.today) ? 'Today' : V.fmt.date(i.date, 'day')} ${V.esc(i.window)} · ${V.esc(i.code)}${V.isGroup() ? ' · ' + short(i.schoolId) : ''}</small></div>${i.status === 'Used' ? V.ui.badge('Arrived', 'good', { dot: false }) : i.date === V.iso(V.today) ? V.ui.btn('Scan', { kind: 'soft', size: 'xs', icon: 'scan', act: 'sg-scan', id: i.id }) : V.ui.badge('Sent', 'info', { dot: false })}</div>`).join('') || V.ui.empty('No invites', 'qr')}</div>` })}
        ${V.ui.panel({ title: 'Watchlist', sub: 'Screened automatically at every check-in', flush: true, body: `<div class="list sec-scroll">${hits.map((w) => `<div class="li"><span class="ico ${w.level === 'Deny entry' ? 'bad' : 'warn'}">${V.icon('shield', 16)}</span><div class="t"><b class="ellip">${V.esc(w.name)}</b><small class="sec-2l">${V.esc(w.reason)}</small><small>${w.schoolId ? V.esc(short(w.schoolId)) : 'All campuses'}${w.attempts ? ` · ${w.attempts} attempt${w.attempts > 1 ? 's' : ''}${w.lastSeen ? ', last ' + V.fmt.rel(w.lastSeen) : ''}` : ''}</small></div>${V.ui.badge(w.level === 'Deny entry' ? 'Deny' : 'Alert', w.level === 'Deny entry' ? 'bad' : 'warn', { dot: false })}</div>`).join('')}</div>` })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Arrivals by hour', sub: 'Visitors checked in today, by purpose', body: '<div class="chart" id="sg-c1"></div>' })}
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'Today at each gate', flush: true, body: '<div id="sg-cmp"></div>' }) : V.ui.panel({ title: 'Why people visit', sub: 'Today, by purpose', body: '<div id="sg-c2"></div>' })}
      </div>
      ${V.ui.panel({ title: 'Automations at the gate', sub: 'Rules Vidyora runs on its own — pause, resume or run any of them now', flush: true, cls: 'mt', body: '<div id="sg-auto"></div>' })}`;

    const hrs = []; for (let h = 7; h <= Math.min(18, Math.max(15, Math.floor(nowM / 60))); h++) hrs.push(h);
    const groups = [['Parents', (p) => p === 'Parent meeting'], ['Deliveries & vendors', (p) => p === 'Delivery' || p === 'Vendor'], ['Others', (p) => !['Parent meeting', 'Delivery', 'Vendor'].includes(p)]];
    V.chart.bar(pg.body.querySelector('#sg-c1'), { labels: hrs.map((h) => `${h > 12 ? h - 12 : h}${h >= 12 ? 'pm' : 'am'}`), series: groups.map(([n, f], i) => ({ name: n, values: hrs.map((h) => vis.filter((v) => new Date(v.inAt).getHours() === h && f(v.purpose)).length), color: V.chart.color(i) })), stacked: true, height: 220, yTicks: 5 });
    if (!V.isGroup()) V.chart.donut(pg.body.querySelector('#sg-c2'), { items: PURPOSES.map((p, i) => ({ label: p, value: vis.filter((v) => v.purpose === p).length, color: V.chart.color(i) })).filter((x) => x.value), center: { value: String(vis.length), label: 'visitors today' } });
    if (V.isGroup()) {
      const all = V.db.all('visitors').filter((v) => isToday(v.inAt));
      pg.body.querySelector('#sg-cmp').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Today</th><th class="r">On campus</th><th class="r">Overstays</th><th class="r">Avg stay</th><th class="r">Pre-approved</th></tr></thead><tbody>${V.schools().map((s) => { const l = all.filter((v) => v.schoolId === s.id); return `<tr><td><div class="who"><span class="cx-code" style="background:${s.color}">${s.code}</span><b>${V.esc(s.short)}</b></div></td><td class="r num">${l.length}</td><td class="r num">${l.filter(onCampus).length}</td><td class="r">${l.filter((v) => overBy(v) > 0).length ? V.ui.badge(String(l.filter((v) => overBy(v) > 0).length), 'warn') : '<span class="muted">0</span>'}</td><td class="r num">${Math.round(V.avg(l.filter((v) => !onCampus(v)), stay) || 0)} min</td><td class="r num">${Math.round((l.filter((v) => v.preApproved).length / (l.length || 1)) * 100)}%</td></tr>`; }).join('')}</tbody></table></div>`;
    }

    V.ui.table(pg.body.querySelector('#sec-reg'), {
      rows: V.sortBy(vis, (v) => (onCampus(v) ? 1e13 : 0) + v.inAt, -1), pageSize: 9, search: 'Search name, company, host, badge…', searchKeys: ['name', 'company', 'meet', 'badge', 'phone', 'vehicle'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'status', label: 'Any status', options: ['On campus', 'Checked out'] }, { key: 'purpose', label: 'Any purpose', options: PURPOSES }],
      columns: [
        { key: 'name', label: 'Visitor', sort: true, render: (v) => `<div class="who">${V.ui.avatar(v.name, { size: 32 })}<div style="min-width:0"><b>${V.esc(v.name)}</b><small>${V.esc(v.company || maskPhone(v.phone))}${v.preApproved ? ' · QR invite' : ''}</small></div></div>` },
        { key: 'purpose', label: 'Purpose', render: (v) => `<span class="sec-pur">${V.icon(P_ICON[v.purpose] || 'user', 14)}${V.esc(v.purpose)}</span>` },
        { key: 'meet', label: 'To meet', render: (v) => `<span class="ellip" style="display:block;max-width:190px">${V.esc(v.meet || '—')}</span>` },
        { key: 'inAt', label: 'In', sort: true, render: (v) => `<span class="num nowrap">${V.fmt.time(v.inAt)}</span><div class="muted nowrap" style="font-size:12px">${onCampus(v) ? (overBy(v) > 0 ? `<span style="color:var(--warn)">${dur(stay(v))} · ${overBy(v)} min over</span>` : dur(stay(v)) + ' so far') : 'out ' + V.fmt.time(v.outAt)}</div>` },
        { key: 'badge', label: 'Badge', render: (v) => `<span class="num ink2">${V.esc(v.badge)}</span>` },
        { key: 'status', label: 'Status', render: (v) => V.ui.badge(v.status, onCampus(v) ? (overBy(v) > 0 ? 'warn' : 'good') : 'neutral') },
        { key: 'x', label: '', align: 'r', render: (v) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', tip: 'Print badge', attrs: 'data-ract="badge"' })}${onCampus(v) ? V.ui.btn('Check out', { kind: 'soft', size: 'xs', icon: 'log-out', attrs: 'data-ract="out"' }) : ''}</div>` },
      ],
      actions: { out: (v) => { checkOut(v); V.refresh(); }, badge: (v) => printBadge(v) },
      onRow: (v) => visitorDrawer(v),
      bulk: [{ label: 'Check out', icon: 'log-out', run: (rows) => { const l = rows.filter(onCampus); l.forEach((v) => checkOut(v, true)); V.toast(`${l.length} visitors checked out`, { tone: 'good' }); V.refresh(); } }],
    });

    autoPanel(pg.body.querySelector('#sg-auto'), 'secAuto', [
      { id: 'watch', icon: 'shield', name: 'Watchlist screening', rule: 'Every check-in → name, phone and face matched against the group watchlist and police circulars; a hit holds the gate and alerts the principal', effect: () => `${vis.length} screened today · ${recent.length} hit${recent.length === 1 ? '' : 's'} this week`, run: () => `${inNow.length} visitors on campus re-screened — no new matches` },
      { id: 'overstay', icon: 'clock', name: 'Overstay alert', rule: 'Visitor past the purpose limit (parents 45 min, deliveries 20 min…) → ping host, then guard escort after 15 min', effect: () => `${overs.length} active`, run: () => { overs.forEach((v) => { v.escort = NOW(); }); V.save(); return overs.length ? `${overs.length} host${overs.length > 1 ? 's' : ''} pinged about overstays` : 'No overstays right now'; } },
      { id: 'host', icon: 'bell', name: 'Host notification', rule: 'Check-in → staff-app push to the host with the visitor photo; host confirms or declines the walk-in', effect: () => `${vis.filter((v) => !v.preApproved).length} walk-ins confirmed by hosts`, run: () => 'Pending walk-in confirmations re-sent to hosts' },
      { id: 'invite', icon: 'qr', name: 'Invite reminder', rule: '2 hours before an invite window → SMS with the QR and parking instructions', effect: () => `${invites.filter((i) => i.status === 'Sent').length} invites queued`, run: () => `${invites.filter((i) => i.status === 'Sent' && i.date === V.iso(V.today)).length} reminders sent for today` },
    ]);
    V.bind(root, {
      'sg-out': (el) => { const v = V.db.get('visitors', el.dataset.id); if (v) { checkOut(v); V.refresh(); } },
      'sg-inv': () => inviteForm(),
      'sg-scan': (el) => { const i = V.db.get('visitorInvites', el.dataset.id); if (!i) return; V.log(`Scanned invite QR ${i.code} at gate`, { module: ID, schoolId: i.schoolId }); screen({ schoolId: i.schoolId, name: i.name, phone: i.phone, purpose: i.purpose, meet: i.meet, idType: 'Aadhaar', invite: i.id }); },
    });
  }
  function visitorDrawer(v) {
    const k = v.studentId ? V.db.get('students', v.studentId) : null;
    V.ui.drawer({
      head: V.ui.avatar(v.name, { size: 50 }), title: V.esc(v.name), sub: `${V.esc(v.purpose)} · ${V.esc(v.badge)} · ${V.esc(short(v.schoolId))}`,
      body: `${V.ui.kv([['Status', V.ui.badge(v.status, onCampus(v) ? (overBy(v) > 0 ? 'warn' : 'good') : 'neutral')], ['Phone', maskPhone(v.phone)], ['To meet', V.esc(v.meet || '—')], ['Company / from', V.esc(v.company || '—')], ['ID', `${V.esc(v.idType)} ${V.esc(v.idNo || '')}`], ['Vehicle', V.esc(v.vehicle || '—')], ['In', V.fmt.dt(v.inAt)], ['Out', v.outAt ? V.fmt.dt(v.outAt) : '—'], ['Time on campus', `${dur(stay(v))} (limit ${LIMIT[v.purpose]} min)`], ['Pre-approved', v.preApproved ? 'Yes — QR invite' : 'Walk-in'], k ? ['Child', `${V.esc(k.name)} · ${V.fmt.cls(k.grade, k.section)}`] : null, v.override ? ['Override', V.esc(v.override)] : null])}
        <div class="mt">${badgeHtml(v)}</div>`,
      actions: [{ label: 'Print badge', kind: 'soft', icon: 'printer', keepOpen: true, onClick: () => printBadge(v) }, ...(onCampus(v) ? [{ label: 'Check out', icon: 'log-out', onClick: () => { checkOut(v); V.refresh(); } }] : [])],
    });
  }

  /* -------------------------------------------------------------- pickup */
  function otpFlow(s, g) {
    let otp = String(1000 + Math.floor(Math.random() * 9000)); let tries = 0;
    const md = V.ui.modal({
      title: 'Verify pickup', sub: `${V.esc(s.name)} · ${V.fmt.cls(s.grade, s.section)} → ${V.esc(g.name)} (${V.esc(g.relation)})`, size: 'lg',
      body: `<div class="sec-otp"><div><div class="sec-gcard">${V.ui.avatar(g.name, { size: 56, sq: true })}<div><b>${V.esc(g.name)}</b><small>${V.esc(g.relation)} · ${maskPhone(g.phone)}</small><div class="row gap-s mt-s">${g.photo ? V.ui.badge('Photo on file', 'good', { dot: false }) : V.ui.badge('No photo', 'warn', { dot: false })}${V.ui.badge('ID verified', 'good', { dot: false })}</div></div></div>
        <ol class="sec-otp-steps"><li data-s="1" class="on">Send a one-time code to the parent's registered mobile</li><li data-s="2">Guardian reads the code out at the gate</li><li data-s="3">AI matches the guardian's face to the photo on file</li></ol>
        <div class="row gap-s wrap"><input class="inp" id="sec-otp-in" inputmode="numeric" maxlength="4" placeholder="4-digit code" style="width:150px;font-size:18px;letter-spacing:.3em;text-align:center">${V.ui.btn('Send code', { kind: 'soft', icon: 'send', act: 'so-send' })}${V.ui.btn('Verify & release', { kind: 'primary', icon: 'shield-check', act: 'so-ver' })}</div><p class="muted sec-otp-msg" style="font-size:12.5px;margin-top:8px">The code goes to ${maskPhone(s.phone)} — not to the person at the gate.</p></div>
        <div class="sec-phone"><small>Parent's phone (simulated)</small><div class="sec-sms" id="sec-sms"><span class="muted">No message yet</span></div></div></div>`,
    });
    const msg = md.el.querySelector('.sec-otp-msg'); const step = (n) => V.$$('.sec-otp-steps li', md.el).forEach((li) => li.classList.toggle('on', +li.dataset.s <= n));
    V.bind(md.el, {
      'so-send': (el) => { otp = String(1000 + Math.floor(Math.random() * 9000)); md.el.querySelector('#sec-sms').innerHTML = `<b>Aranya Schools</b><p>${V.esc(g.name)} is collecting ${V.esc(s.first)} at the gate. Share code <b>${otp}</b> only if you sent them. Valid 5 min.</p><small>${V.fmt.time(NOW())}</small>`; el.querySelector('span').textContent = 'Resend'; step(2); msg.textContent = 'Code sent by SMS and parent app. Ask the guardian to read it out.'; V.log(`Pickup OTP sent to parent of ${s.name} for ${g.name}`, { module: ID, schoolId: s.schoolId }); },
      'so-ver': async (el) => {
        const val = md.el.querySelector('#sec-otp-in').value.trim();
        if (val !== otp) { tries++; msg.innerHTML = `<span style="color:var(--bad)">Code does not match (${tries} of 3).</span>${tries >= 3 ? ' Pickup blocked — duty officer alerted.' : ''}`; if (tries >= 3) { V.log(`Pickup blocked for ${s.name}: 3 wrong OTPs by ${g.name}`, { module: ID, schoolId: s.schoolId }); V.notify({ title: `Pickup blocked at ${short(s.schoolId)} gate`, text: `${g.name} gave 3 wrong codes for ${s.name}.`, tone: 'bad', icon: 'lock', schoolId: s.schoolId, href: 'security/pickup' }); } return; }
        el.classList.add('busy'); step(3); msg.textContent = 'Matching face to the photo on file…'; await V.ai.think(700, 1100); if (!md.el.isConnected) return;
        const score = g.photo ? 91 + (V.hash(g.id) % 8) : null;
        const nd = new Date(); V.kv('secPickFix', () => ({}))[s.id] = { st: 'Picked up', at: nd.getHours() * 60 + nd.getMinutes(), rel: g.relation, how: score ? 'OTP + face' : 'OTP', ts: NOW() };
        V.db.add('gatePasses', { schoolId: s.schoolId, studentId: s.id, reason: 'Pickup', relation: g.relation, guardian: g.name, at: NOW(), method: 'OTP' + (score ? ' + face' : ''), by: V.role().name, status: 'Left campus' });
        V.log(`${s.name} released to ${g.name} (${g.relation}) after OTP${score ? ` and ${score}% face match` : ''}`, { module: ID, schoolId: s.schoolId });
        V.toast(`**${s.first}** released to ${g.name} · parent notified`, { tone: 'good' }); md.close(); V.refresh();
      },
    });
  }
  function gatePassForm(pre = {}) {
    V.ui.form({
      title: 'Issue early-leave gate pass', sub: 'Vidyora finds the student, checks the guardian list and sends the parent an OTP',
      voiceSample: 'gate pass for Aarav Sharma 6B, leaving at 11:30 with father, reason dental appointment',
      values: Object.assign({ relation: 'Father', reason: 'Medical appointment', time: V.fmt.time(NOW()).replace(/ (am|pm)/, '') }, pre),
      fields: [
        { key: 'student', label: 'Student', required: true, aliases: ['gate pass for', 'student', 'bachcha', 'for'], hint: 'Name and class, e.g. “Aarav Sharma 6B”' },
        { key: 'relation', label: 'Leaving with', type: 'select', options: ['Father', 'Mother', 'Grandparent', 'Authorised driver', 'Other'], aliases: ['with', 'leaving with', 'ke saath'] },
        { key: 'reason', label: 'Reason', type: 'select', options: ['Medical appointment', 'Family function', 'Unwell — sent home from infirmary', 'Inter-school competition', 'Dental appointment', 'Other'], aliases: ['reason', 'because', 'kyun'] },
        { key: 'time', label: 'Leaving at', type: 'time', aliases: ['leaving at', 'at', 'time', 'baje'] },
        { key: 'note', label: 'Note', type: 'textarea', rows: 2, aliases: ['note', 'remarks'] },
      ],
      submitLabel: 'Find student & verify', submitIcon: 'shield-check',
      onSubmit: (v) => {
        const t = String(v.student).toLowerCase(); const cls = V.ai.parseClass(t);
        let hits = V.ai.findStudents(t.replace(/\b\d{1,2}\s*[a-e]\b/g, ' '), 8); if (cls) hits = hits.filter((s) => s.grade === cls.grade && (!cls.section || s.section === cls.section)).concat(hits).filter((s, i, a) => a.indexOf(s) === i);
        const s = hits[0]; if (!s) { V.toast('No student matched — try first name, surname and class', { tone: 'warn' }); return false; }
        const g = guardiansOf(s).find((x) => x.relation === v.relation || (v.relation === 'Grandparent' && /Grand/.test(x.relation))) || guardiansOf(s)[0];
        V.log(`Early-leave pass started for ${s.name} (${v.reason}) with ${g.name}`, { module: ID, schoolId: s.schoolId });
        setTimeout(() => otpFlow(s, g), 250);
      },
    });
  }
  function guardianForm(s) {
    V.ui.form({
      title: `Add authorised guardian · ${V.esc(s.first)}`, sub: 'Parents can also add guardians in the app; both parents get a confirmation',
      voiceSample: 'name Harpreet Kaur, relation aunt, phone 98765 43210, valid till 31 March',
      values: { relation: 'Aunt' },
      fields: [
        { key: 'name', label: 'Name', required: true, aliases: ['naam', 'guardian'] },
        { key: 'relation', label: 'Relation', type: 'select', options: ['Grandfather', 'Grandmother', 'Uncle', 'Aunt', 'Authorised driver', 'Neighbour'], aliases: ['relation', 'rishta'] },
        { key: 'phone', label: 'Phone', type: 'tel', required: true, aliases: ['mobile', 'number'] },
        { key: 'till', label: 'Valid till', type: 'date', aliases: ['valid till', 'until', 'tak'] },
      ],
      submitLabel: 'Add guardian', submitIcon: 'user-plus',
      onSubmit: (v) => {
        const st = V.kv('secGuardians', () => ({})); (st[s.id] = st[s.id] || []).push({ id: s.id + '-g' + NOW().toString(36), name: v.name, relation: v.relation, phone: v.phone, photo: false, idOk: false, till: v.till || null, added: NOW() }); V.save();
        V.log(`Authorised guardian ${v.name} (${v.relation}) added for ${s.name}`, { module: ID, schoolId: s.schoolId });
        V.toast(`${v.name} added · photo and ID to be captured at first pickup`, { tone: 'good' }); V.refresh();
      },
    });
  }
  function renderPickup(root, pg, ctx) {
    const ids = new Set(scopeIds());
    const walkers = V.db.where('students', (s) => ids.has(s.schoolId) && s.status === 'Active' && !s.route && s.today !== 'A' && !s.boarder);
    const passes = V.sortBy(V.db.scope('gatePasses', (p) => isToday(p.at)), (p) => p.at, -1);
    const now = new Date(); const nowM = now.getHours() * 60 + now.getMinutes();
    const split = dismissAt;
    const fixes = V.kv('secPickFix', () => ({})); Object.keys(fixes).forEach((k) => { if (!isToday(fixes[k].ts)) delete fixes[k]; });
    const pick = (s) => {
      if (fixes[s.id] && isToday(fixes[s.id].ts)) return fixes[s.id];
      const r = V.seeded(V.hash(s.id + V.iso(V.today) + 'pk')); const at = split(s) + 2 + (r.chance(0.06) ? r.int(20, 36) : Math.round(20 * Math.pow(r.next(), 2))); // most parents arrive in the first ten minutes, a thin tail up to ~35
      if (nowM < split(s)) return { st: 'In class' };
      const late = r.chance(0.004) && nowM > split(s) + 40 && nowM < split(s) + 150;
      if (nowM < at || late) return { st: 'Waiting', since: split(s), late: late || nowM - split(s) > 40 };
      const rel = r.weighted([['Mother', 46], ['Father', 34], ['Grandparent', 12], ['Authorised driver', 8]]);
      return { st: 'Picked up', at, rel, how: r.weighted([['QR card', 70], ['OTP', 24], ['Face match', 6]]) };
    };
    const ORD = { Waiting: 0, 'In class': 1, 'Picked up': 2 };
    const rows = V.sortBy(walkers.map((s) => ({ id: s.id, s, p: pick(s) })), (x) => ORD[x.p.st] * 1e5 + (x.p.late ? 0 : 1e4) - (x.p.at || 0));
    const waiting = rows.filter((x) => x.p.st === 'Waiting'), done = rows.filter((x) => x.p.st === 'Picked up');
    const noPhoto = walkers.filter((s) => guardiansOf(s).some((g) => !g.photo)).length;
    const lates = waiting.filter((x) => x.p.late);
    if (!pickSel || !V.db.get('students', pickSel) || !ids.has(V.db.get('students', pickSel).schoolId)) pickSel = ((waiting[0] || {}).s || V.sortBy(walkers, (s) => -V.gradeIndex(s.grade))[0] || {}).id || null;
    const callParents = (list) => { list.forEach((x) => { fixes[x.s.id] = Object.assign({}, x.p, { called: NOW(), ts: NOW() }); }); V.save(); V.log(`Late-pickup call placed to ${list.length} parent(s); children moved to reception`, { module: ID }); };
    V.ai.strip(pg.ai, [
      lates.length ? { tone: 'bad', text: `**${lates.length} child${lates.length > 1 ? 'ren are' : ' is'} still waiting** 40+ minutes after dismissal — ${lates.slice(0, 3).map((x) => `**${String(x.s.name)}** (${V.fmt.cls(x.s.grade, x.s.section)}${V.isGroup() ? ', ' + short(x.s.schoolId) : ''})`).join(', ')}. Policy: call the parent, then move the child to reception with a staff member.`, action: { label: 'Call parents & move to reception', icon: 'phone', run: () => { callParents(lates); later(); return `${lates.length} parent${lates.length > 1 ? 's' : ''} called · children with the reception staff`; } } } : null,
      noPhoto ? { tone: 'warn', text: `**${noPhoto} children** have an authorised guardian with **no photo on file** — those pickups fall back to OTP only. Parents can upload from the app in a minute.`, action: { label: 'Request photos from parents', icon: 'camera', run: () => { V.kvSet('secPhotoReq', { at: NOW(), n: noPhoto }); V.log(`Guardian photo requests sent to ${noPhoto} families`, { module: ID }); return `Requests sent to ${noPhoto} families via the parent app`; } } } : null,
      lates.length ? null : { tone: 'info', text: `**${done.length}** day-scholar pickups verified today, **${waiting.length}** waiting now. ${done.filter((x) => x.p.how === 'QR card').length} used the QR card (≈6 s each); OTP takes ≈40 s. Moving the junior wing's dismissal 10 minutes earlier would flatten the gate queue.`, action: { label: 'Propose staggered dismissal', icon: 'clock', run: () => { V.kvSet('secStagger', { at: NOW() }); V.log('Staggered junior dismissal proposed to principal (−10 min)', { module: ID }); V.notify({ title: 'Staggered dismissal proposal', text: 'Junior wing dismissal 10 min earlier to cut the gate queue at pickup.', tone: 'info', icon: 'clock', href: 'security/pickup' }); return 'Proposal sent to the principal for approval'; } } },
      passes.length ? { tone: 'good', text: `**${passes.length} gate pass${passes.length > 1 ? 'es' : ''}** today — ${passes.filter((p) => /OTP/.test(p.method)).length} cleared by OTP to the parent's registered mobile, ${passes.filter((p) => !/OTP/.test(p.method)).length} by QR pickup card. No release without a verified guardian this term.` } : null,
    ].filter(Boolean).slice(0, 3));
    const sel = pickSel ? V.db.get('students', pickSel) : null;
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Day-scholar pickups', value: walkers.length, sub: 'not on a school bus', icon: 'users' },
        { label: 'Picked up', value: done.length, sub: `${waiting.length} waiting now`, icon: 'check-circle' },
        { label: 'Verified by QR card', value: done.length ? done.filter((x) => x.p.how === 'QR card').length / done.length : 0, fmt: 'pct', sub: 'rest by OTP or face', icon: 'qr' },
        { label: 'Early-leave passes', value: passes.filter((p) => p.reason !== 'Pickup').length, sub: 'today, OTP-verified', icon: 'door' },
        { label: 'Guardians without photo', value: noPhoto, sub: 'OTP-only pickups', icon: 'camera' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Guardian lookup', sub: 'Who may collect this child — verify before release', body: `<div class="row gap-s wrap"><div class="search-box grow" style="max-width:360px">${V.icon('search', 16)}<input class="inp" id="sp-q" type="search" placeholder="Type a student's name or class, e.g. 3B"></div><div id="sp-res" class="sec-res"></div></div><div id="sp-card" class="mt">${sel ? guardianCard(sel) : ''}</div>` })}
        ${V.ui.panel({ title: 'Gate passes today', sub: 'Early leave and verified pickups', right: V.ui.btn('Issue pass', { kind: 'soft', size: 'xs', icon: 'plus', act: 'sp-pass' }), flush: true, body: `<div class="list sec-scroll" style="max-height:420px">${passes.slice(0, 14).map((p) => { const s = V.db.get('students', p.studentId) || { name: '—', grade: '', section: '' }; return `<div class="li">${V.ui.avatar(s.name, { size: 30 })}<div class="t"><b class="ellip">${V.esc(s.name)} · ${V.fmt.cls(s.grade, s.section)}</b><small class="ellip">${V.fmt.time(p.at)} · ${V.esc(p.reason)} · with ${V.esc(p.guardian)} (${V.esc(p.relation)})</small></div>${V.ui.badge(p.method, 'good', { dot: false })}</div>`; }).join('') || V.ui.empty('No passes yet today', 'door')}</div>` })}
      </div>
      <section class="panel mt" id="sp-tbl"></section>`;
    const res = pg.body.querySelector('#sp-res'); const q = pg.body.querySelector('#sp-q');
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase(); if (t.length < 2) { res.innerHTML = ''; return; }
      const cls = V.ai.parseClass(t); const pool = V.db.where('students', (s) => ids.has(s.schoolId) && s.status === 'Active');
      const hits = (cls ? pool.filter((s) => s.grade === cls.grade && (!cls.section || s.section === cls.section)) : pool.filter((s) => s.name.toLowerCase().includes(t))).slice(0, 6);
      res.innerHTML = hits.map((s) => `<button type="button" class="chip" data-act="sp-pick" data-id="${s.id}">${V.esc(s.name)} · ${V.fmt.cls(s.grade, s.section)}${V.isGroup() ? ' · ' + V.esc(short(s.schoolId)) : ''}</button>`).join('') || '<span class="muted" style="font-size:12.5px">No match</span>';
    });
    V.ui.table(pg.body.querySelector('#sp-tbl'), {
      rows: rows, pageSize: 10, search: 'Search student…', searchKeys: [(x) => x.s.name, (x) => V.fmt.cls(x.s.grade, x.s.section)],
      filters: [...(V.isGroup() ? [{ key: 'sch', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })), test: (x, v) => x.s.schoolId === v }] : []), { key: 'st', label: 'Any status', options: ['In class', 'Waiting', 'Picked up'], test: (x, v) => x.p.st === v }],
      columns: [
        { key: 'name', label: 'Student', sort: (x) => x.s.name, render: (x) => V.ui.who(x.s.name, `${V.fmt.cls(x.s.grade, x.s.section)}${V.isGroup() ? ' · ' + short(x.s.schoolId) : ''}`) },
        { key: 'dis', label: 'Dismissal', render: (x) => `<span class="num">${String(Math.floor(split(x.s) / 60)).padStart(2, '0')}:${String(split(x.s) % 60).padStart(2, '0')}</span>` },
        { key: 'g', label: 'Guardians on file', render: (x) => `<div class="sec-gs">${guardiansOf(x.s).map((g) => `<span data-tip="${V.esc(g.relation + ' · ' + g.name + (g.photo ? '' : ' · no photo'))}">${V.ui.avatar(g.name, { size: 24 })}</span>`).join('')}</div>` },
        { key: 'st', label: 'Status', sort: (x) => x.p.st, render: (x) => (x.p.st === 'Picked up' ? `${V.ui.badge('Picked up', 'good', { dot: false })} <span class="muted nowrap" style="font-size:12px">${hhmm(x.p.at)} · ${V.esc(x.p.rel)} · ${V.esc(x.p.how)}</span>` : x.p.st === 'Waiting' ? (x.p.late ? `${V.ui.badge('Late pickup', 'bad', { dot: false })} <span class="muted nowrap" style="font-size:12px">waiting ${dur(nowM - x.p.since)} since ${hhmm(x.p.since)}${x.p.called ? ' · parent called · at reception' : ''}</span>` : V.ui.badge('Waiting at pickup lane', 'warn', { dot: false })) : V.ui.badge('In class', 'neutral', { dot: false })) },
        { key: 'x', label: '', align: 'r', render: (x) => (x.p.st !== 'Picked up' ? `<div class="row gap-s" style="justify-content:flex-end">${x.p.late && !x.p.called ? V.ui.btn('Call parent', { kind: 'ghost', size: 'xs', icon: 'phone', attrs: 'data-ract="call"' }) : ''}${V.ui.btn('Verify pickup', { kind: 'soft', size: 'xs', icon: 'shield-check', attrs: 'data-ract="ver"' })}</div>` : '') },
      ],
      actions: {
        call: (x) => { callParents([x]); V.toast(`Calling ${String(x.s.father)} · ${maskPhone(x.s.phone)} — ${x.s.first} moved to reception`, { tone: 'good' }); V.refresh(); }, ver: (x) => { pickSel = x.s.id; const c = pg.body.querySelector('#sp-card'); c.innerHTML = guardianCard(x.s); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
      onRow: (x) => { pickSel = x.s.id; pg.body.querySelector('#sp-card').innerHTML = guardianCard(x.s); },
    });
    V.bind(root, {
      'sp-pick': (el) => { pickSel = el.dataset.id; const s = V.db.get('students', pickSel); pg.body.querySelector('#sp-card').innerHTML = guardianCard(s); res.innerHTML = ''; q.value = ''; },
      'sp-ver': (el) => { const s = V.db.get('students', pickSel); const g = s && guardiansOf(s).find((x) => x.id === el.dataset.id); if (g) otpFlow(s, g); },
      'sp-add': () => { const s = V.db.get('students', pickSel); if (s) guardianForm(s); },
      'sp-pass': () => gatePassForm(),
      'sp-passfor': () => { const s = V.db.get('students', pickSel); if (s) gatePassForm({ student: `${s.name} ${V.fmt.cls(s.grade, s.section)}` }); },
    });
  }
  // junior wing leaves at 12:40, seniors at 14:10; each campus runs its own bell
  const DISMISS_OFF = { ggn: 10, nda: -10, ddn: 20, lko: -15 };
  function dismissAt(s) { return (V.gradeIndex(s.grade) < 6 ? 12 * 60 + 40 : 14 * 60 + 10) + (DISMISS_OFF[s.schoolId] || 0); }
  function pickHistory(s, gs) {
    const out = []; let d = V.addDays(V.today, -1);
    while (out.length < 5) { const day = d.getDay(); if (day !== 0 && day !== 6) { const r = V.seeded(V.hash(s.id + V.iso(d) + 'pk')); const at = dismissAt(s) + r.int(2, 28); const g = r.chance(0.82) ? gs[r.int(0, Math.min(1, gs.length - 1))] : gs[gs.length - 1]; out.push({ d: new Date(d), at, g, how: g.photo && r.chance(0.75) ? 'QR card' : 'OTP' }); } d = V.addDays(d, -1); }
    return out;
  }
  function guardianCard(s) {
    const gs = guardiansOf(s); const hist = s.route || s.boarder ? [] : pickHistory(s, gs);
    return `<div class="sec-gc-h">${V.ui.who(s.name, `${V.fmt.cls(s.grade, s.section)} · ${s.admNo}${s.route ? ' · bus rider' : ' · day scholar'}`)}<div class="row gap-s">${V.ui.btn('Early-leave pass', { kind: 'soft', size: 'xs', icon: 'door', act: 'sp-passfor' })}${V.ui.btn('Add guardian', { kind: 'ghost', size: 'xs', icon: 'user-plus', act: 'sp-add' })}</div></div>
      <div class="sec-glist">${gs.map((g) => `<div class="sec-g"><div class="sec-ph${g.photo ? '' : ' none'}">${g.photo ? V.esc(V.initials(g.name)) : V.icon('camera', 18)}</div><div class="grow"><b>${V.esc(g.name)}</b><small>${V.esc(g.relation)} · ${maskPhone(g.phone)}${g.till ? ' · till ' + V.fmt.date(g.till, 'short') : ''}</small><div class="row gap-s" style="margin-top:4px">${g.photo ? V.ui.badge('Photo', 'good', { dot: false }) : V.ui.badge('No photo', 'warn', { dot: false })}${g.idOk ? V.ui.badge('ID', 'good', { dot: false }) : V.ui.badge('ID pending', 'warn', { dot: false })}</div></div>${V.ui.btn('Verify', { kind: 'primary', size: 'xs', icon: 'shield-check', act: 'sp-ver', id: g.id })}</div>`).join('')}</div>${hist.length ? `<div class="sec-hist mt"><small class="sec-lbl">Last 5 pickups</small>${hist.map((h) => `<div class="sec-hr"><span class="num">${V.fmt.date(h.d, 'short')}</span><span class="num">${hhmm(h.at)}</span><span class="ellip">${V.esc(h.g.name)} · ${V.esc(h.g.relation)}</span>${V.ui.badge(h.how, 'neutral', { dot: false })}</div>`).join('')}</div>` : ''}`;
  }

  /* ---------------------------------------------------------------- CCTV */
  function vmsColors(el) { const cs = getComputedStyle(el); const g = (k) => cs.getPropertyValue(k).trim(); return { bg: g('--vms-bg'), floor: g('--vms-floor'), line: g('--vms-line'), fig: g('--vms-fig'), fig2: g('--vms-fig2'), alert: g('--vms-alert'), grass: g('--vms-grass'), smoke: g('--vms-smoke') }; }
  const md1 = (x) => ((x % 1) + 1) % 1;
  function drawScene(cx, w, h, cam, t, C, det) {
    const sd = V.hash(cam.id); const ph = (sd % 1000) / 1000;
    cx.fillStyle = C.bg; cx.fillRect(0, 0, w, h);
    cx.strokeStyle = C.line; cx.lineWidth = 1;
    const person = (x, y, s, col) => { s = Math.max(1, s); cx.fillStyle = col || C.fig; cx.beginPath(); cx.arc(x, y - s * 1.75, s * 0.42, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(x - s * 0.5, y); cx.lineTo(x - s * 0.42, y - s * 1.25); cx.quadraticCurveTo(x, y - s * 1.5, x + s * 0.42, y - s * 1.25); cx.lineTo(x + s * 0.5, y); cx.fill(); };
    const line = (a, b, c, d) => { cx.beginPath(); cx.moveTo(a, b); cx.lineTo(c, d); cx.stroke(); };
    const skyline = (base) => { let x = -((sd >> 3) % 30); let k = 0; while (x < w) { const bw = w * (0.14 + ((sd >> k) % 7) * 0.025), bh = h * (0.12 + ((sd >> (k + 2)) % 5) * 0.045); cx.fillStyle = C.floor; cx.fillRect(x, base - bh, bw - 3, bh); cx.fillStyle = C.line; for (let wy = base - bh + 5; wy < base - 6; wy += 9) for (let wx = x + 5; wx < x + bw - 9; wx += 10) if (((wx * 7 + wy * 3 + sd) >> 2) % 3) cx.fillRect(wx, wy, 4, 4); x += bw; k++; } };
    let box = null;
    if (cam.scene === 'corridor' || cam.scene === 'hostel') {
      const vx = w * (0.46 + ph * 0.08), vy = h * 0.4;
      cx.fillStyle = C.floor; cx.beginPath(); cx.moveTo(0, h); cx.lineTo(vx - w * 0.07, vy + h * 0.05); cx.lineTo(vx + w * 0.07, vy + h * 0.05); cx.lineTo(w, h); cx.fill();
      line(0, 0, vx - w * 0.07, vy - h * 0.06); line(w, 0, vx + w * 0.07, vy - h * 0.06); line(vx - w * 0.07, vy - h * 0.06, vx - w * 0.07, vy + h * 0.05); line(vx + w * 0.07, vy - h * 0.06, vx + w * 0.07, vy + h * 0.05);
      for (let k = 1; k <= 3; k++) { const z = k / 4; const xl = vx - (vx) * (1 - z) - w * 0.07 * z, yl = vy + (h - vy) * (1 - z); cx.strokeRect(xl * 0.5 + 4, yl - h * 0.32 * (1 - z * 0.7), w * 0.05 * (1.4 - z), h * 0.3 * (1 - z * 0.7)); }
      for (let k = 0; k < 3; k++) { const z = md1((t / 9000) * (k % 2 ? 1 : -1) + ph + k * 0.33); const s = 3 + 16 * z; person(vx + (k - 1) * w * 0.22 * z, vy + (h - vy) * z, s); }
      if (det === 'Unattended bag') { const bx = w * 0.62, by = h * 0.86; cx.fillStyle = C.fig2; cx.fillRect(bx, by - 12, 18, 12); box = [bx - 8, by - 22, 34, 28]; }
    } else if (cam.scene === 'class' || cam.scene === 'lab') {
      cx.fillStyle = C.floor; cx.fillRect(0, h * 0.35, w, h * 0.65); cx.fillStyle = C.line; cx.fillRect(w * 0.25, h * 0.08, w * 0.5, h * 0.18);
      for (let rI = 0; rI < 3; rI++) { const y = h * (0.52 + rI * 0.17), s = 5 + rI * 2.4, cols = cam.scene === 'lab' ? 3 : 5; for (let c = 0; c < cols; c++) { const x = w * ((c + 0.5) / cols); cx.fillStyle = C.line; cx.fillRect(x - s * 2, y, s * 4, s * 0.7); if ((sd >> (rI * 5 + c)) % 7 !== 0) person(x, y + Math.sin(t / 700 + c + rI) * 0.6, s * 0.75, C.fig); } }
      if (t % 20000 < 9000) person(w * (0.3 + 0.1 * Math.sin(t / 3000)), h * 0.48, 8, C.fig2);
    } else if (cam.scene === 'gate') {
      skyline(h * 0.5); cx.fillStyle = C.floor; cx.fillRect(0, h * 0.5, w, h * 0.5); line(0, h * 0.5, w, h * 0.5);
      cx.setLineDash([12, 10]); line(0, h * 0.88, w, h * 0.88); cx.setLineDash([]);
      cx.fillStyle = C.line; cx.fillRect(w * 0.82, h * 0.3, w * 0.1, h * 0.2); cx.fillStyle = C.fig2; cx.fillRect(w * 0.84, h * 0.34, w * 0.03, h * 0.05);
      cx.fillStyle = C.line; cx.fillRect(w * 0.18, h * 0.18, 7, h * 0.34); cx.fillRect(w * 0.78, h * 0.18, 7, h * 0.34); for (let k = 0; k < 9; k++) cx.fillRect(w * 0.18 + k * w * 0.012, h * 0.22, 2, h * 0.3);
      const crowd = det === 'Crowding at gate' ? 11 : 4;
      for (let k = 0; k < crowd; k++) { const sp = 0.018 + ((sd >> k) % 5) * 0.004; const x = md1(((t / 1000) * sp * w * (k % 2 ? 1 : -1) + ph * w + k * w * 0.23) / (w + 30)) * (w + 30) - 15; const y = h * (0.66 + (k % 3) * 0.1); person(det === 'Crowding at gate' ? w * (0.38 + (k % 6) * 0.05) + Math.sin(t / 800 + k) * 2 : x, y, 9 + (k % 3) * 2); }
      if ((t / 1000 + ph * 30) % 30 < 6) { const x = (((t / 1000 + ph * 30) % 30) / 6) * (w + 80) - 60; cx.fillStyle = C.fig2; cx.fillRect(x, h * 0.78, 60, 18); }
      if (det === 'Crowding at gate') box = [w * 0.32, h * 0.42, w * 0.38, h * 0.52];
      if (det === 'Loitering') { const x = w * 0.86 + Math.sin(t / 1500) * 6; person(x, h * 0.72, 11, C.fig2); box = [x - 14, h * 0.72 - 30, 28, 34]; }
    } else if (cam.scene === 'ground') {
      skyline(h * 0.34); cx.fillStyle = C.grass; cx.fillRect(0, h * 0.34, w, h * 0.66); line(w * 0.1, h * 0.92, w * 0.3, h * 0.36); line(w * 0.9, h * 0.92, w * 0.7, h * 0.36);
      cx.strokeRect(w * 0.44, h * 0.38, w * 0.12, h * 0.1);
      for (let k = 0; k < 7; k++) { const x = w * (0.15 + 0.7 * ((Math.sin(t / (1700 + k * 230) + k * 1.7 + ph * 6) + 1) / 2)); const y = h * (0.5 + 0.4 * ((k * 37) % 10) / 10); person(x, y, 5 + (y / h) * 5); }
      if (det === 'Loitering') { person(w * 0.92, h * 0.6, 8, C.fig2); box = [w * 0.92 - 12, h * 0.6 - 24, 24, 28]; }
    } else if (cam.scene === 'perimeter') {
      cx.fillStyle = C.grass; cx.fillRect(0, h * 0.4, w, h * 0.6);
      cx.fillStyle = C.line; cx.beginPath(); cx.moveTo(0, h * 0.62); cx.lineTo(w, h * 0.38); cx.lineTo(w, h * 0.3); cx.lineTo(0, h * 0.52); cx.fill();
      for (let k = 0; k < 6; k++) { cx.fillStyle = C.floor; cx.beginPath(); cx.arc(w * (0.1 + k * 0.17), h * (0.25 - (k % 2) * 0.05), 16 + (k % 3) * 5, 0, 7); cx.fill(); }
      if (det === 'Perimeter breach') { const x = w * 0.58, y = h * 0.47 + Math.sin(t / 400) * 3; person(x, y, 10, C.fig2); box = [x - 16, y - 28, 32, 36]; }
      else if ((t / 1000 + ph * 40) % 40 < 7) { const x = (((t / 1000 + ph * 40) % 40) / 7) * w; person(x, h * 0.85, 9); }
    } else if (cam.scene === 'hall') {
      cx.fillStyle = C.floor; cx.fillRect(0, h * 0.3, w, h * 0.7);
      for (let rI = 0; rI < 3; rI++) { const y = h * (0.5 + rI * 0.16); cx.fillStyle = C.line; cx.fillRect(w * 0.1, y, w * 0.8, 6 + rI * 2); for (let c = 0; c < 7; c++) if ((sd >> (c + rI)) % 3) person(w * (0.14 + c * 0.12), y - 1 + Math.sin(t / 900 + c) * 0.5, 4 + rI * 1.6); }
      for (let k = 0; k < 2; k++) { const x = md1(((t / 1000) * 0.03 * (k ? -1 : 1) + ph + k * 0.5)) * w; person(x, h * 0.95, 11); }
      if (det === 'Smoke') { for (let k = 0; k < 6; k++) { const a = ((t / 1600 + k / 6) % 1); cx.globalAlpha = 0.5 * (1 - a); cx.fillStyle = C.smoke; cx.beginPath(); cx.arc(w * 0.8 + k * 3, h * (0.55 - a * 0.45), 10 + a * 22, 0, 7); cx.fill(); } cx.globalAlpha = 1; box = [w * 0.66, h * 0.08, w * 0.3, h * 0.55]; }
      if (det === 'Unattended bag') { cx.fillStyle = C.fig2; cx.fillRect(w * 0.2, h * 0.9 - 12, 18, 12); box = [w * 0.2 - 8, h * 0.9 - 22, 34, 28]; }
    } else {
      cx.fillStyle = C.floor; cx.fillRect(0, h * 0.45, w, h * 0.55); cx.fillStyle = C.line; cx.fillRect(w * 0.15, h * 0.58, w * 0.4, 10); cx.fillRect(w * 0.28, h * 0.42, w * 0.12, h * 0.14);
      person(w * 0.34, h * 0.74 + Math.sin(t / 1200) * 0.5, 11);
      if (t % 26000 < 12000) person(w * (0.6 + 0.25 * Math.sin(t / 4000 + ph)), h * 0.9, 13, C.fig2);
    }
    if (det && !box) {
      if (det === 'Smoke') { for (let k = 0; k < 6; k++) { const a2 = (t / 1600 + k / 6) % 1; cx.globalAlpha = 0.5 * (1 - a2); cx.fillStyle = C.smoke; cx.beginPath(); cx.arc(w * 0.74 + k * 3, h * (0.6 - a2 * 0.45), 9 + a2 * 22, 0, 7); cx.fill(); } cx.globalAlpha = 1; box = [w * 0.6, h * 0.1, w * 0.3, h * 0.6]; }
      else if (det === 'Unattended bag') { const bx = w * 0.7, by = h * 0.9; cx.fillStyle = C.fig2; cx.fillRect(bx, by - 12, 18, 12); box = [bx - 8, by - 22, 34, 28]; }
      else if (det === 'Perimeter breach' || det === 'Loitering') { const x = w * 0.82 + Math.sin(t / 1500) * 5, y = h * 0.7; person(x, y, 11, C.fig2); box = [x - 15, y - 30, 30, 36]; }
      else if (det === 'Crowding at gate') { for (let k = 0; k < 9; k++) person(w * (0.34 + (k % 5) * 0.06) + Math.sin(t / 700 + k) * 2, h * (0.7 + Math.floor(k / 5) * 0.12), 9); box = [w * 0.28, h * 0.4, w * 0.4, h * 0.55]; }
    }
    for (let y = 0; y < h; y += 3) { cx.fillStyle = 'rgba(0,0,0,.08)'; cx.fillRect(0, y, w, 1); }
    for (let k = 0; k < 26; k++) { cx.fillStyle = k % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.18)'; cx.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    if (box) { cx.strokeStyle = C.alert; cx.lineWidth = 2; cx.setLineDash([5, 3]); cx.strokeRect(box[0], box[1], box[2], box[3]); cx.setLineDash([]); }
  }
  function camTile(c, det, big) {
    return `<div class="sec-tile${c.online ? '' : ' off'}${det ? ' det' : ''}" data-act="${big ? '' : 'sc-open'}" data-id="${c.id}"><canvas width="${big ? 960 : 320}" height="${big ? 540 : 180}" data-cam="${c.id}"></canvas>
      <div class="sec-ov tl"><b>${V.esc(c.name)}</b><small>${V.esc(c.area)} · CAM ${String(c.no).padStart(3, '0')}</small></div>
      <div class="sec-ov tr">${c.online ? `<i class="rec"></i><span data-ts>${new Date().toLocaleTimeString('en-GB')}</span>` : '<span>Signal lost</span>'}</div>
      ${det ? `<div class="sec-ov bl det">${V.icon(DET[det.type].icon, 12)}${V.esc(det.type)} · ${Math.round(det.conf * 100)}%</div>` : ''}
      ${c.online ? '' : `<div class="sec-nosig">${V.icon('wifi', 22)}<span>Offline ${Math.max(1, Math.round((NOW() - c.since) / 3600e3))} h · ticket raised</span></div>`}</div>`;
  }
  function runCanvases(host, cams, dets) {
    const C = vmsColors(host); const list = V.$$('canvas[data-cam]', host).map((cv) => ({ cv, cx: cv.getContext('2d'), cam: cams.find((c) => c.id === cv.dataset.cam) })).filter((x) => x.cam);
    let last = 0, lastTs = 0;
    const loop = (t) => {
      if (!host.isConnected) return;
      if (t - last > 110) { last = t; const now = NOW(); list.forEach((x) => { if (!x.cam.online) { const { width: w, height: h } = x.cv; x.cx.fillStyle = C.bg; x.cx.fillRect(0, 0, w, h); for (let k = 0; k < 160; k++) { x.cx.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; x.cx.fillRect(Math.random() * w, Math.random() * h, 3, 2); } return; } const d = dets[x.cam.id]; drawScene(x.cx, x.cv.width, x.cv.height, x.cam, now, C, d ? d.type : null); }); }
      if (t - lastTs > 1000) { lastTs = t; const s = new Date().toLocaleTimeString('en-GB'); V.$$('[data-ts]', host).forEach((e) => { e.textContent = s; }); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  function camModal(c, det) {
    const md = V.ui.modal({ title: V.esc(c.name), sub: `${V.esc(c.area)} · CAM ${String(c.no).padStart(3, '0')} · ${V.esc(short(c.sid))} · audio + video · 1080p`, size: 'xl',
      body: `<div class="sec-wall big">${camTile(c, det, true)}</div>${det ? `<div class="sec-detbar mt"><span class="ico ${DET[det.type].tone}">${V.icon(DET[det.type].icon, 16)}</span><div class="grow"><b>${V.esc(det.type)} · ${Math.round(det.conf * 100)}% confidence</b><small>${V.fmt.time(det.at)} · ${V.esc(det.status)}</small></div>${V.ui.btn('Acknowledge', { kind: 'soft', size: 'sm', act: 'cm-ack' })}${V.ui.btn('Dispatch guard', { kind: 'primary', size: 'sm', icon: 'send', act: 'cm-disp' })}</div>` : ''}`,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Save 2-min clip', icon: 'download', onClick: () => { V.log(`Saved 2-minute clip from ${c.name}`, { module: ID, schoolId: c.sid }); V.toast('Clip saved to the evidence vault · retained 90 days', { tone: 'good' }); } }] });
    runCanvases(md.el.querySelector('.sec-wall'), [c], det ? { [c.id]: det } : {});
    if (det) V.bind(md.el, { 'cm-ack': () => { ackDet(det, 'Acknowledged'); md.close(); V.refresh(); }, 'cm-disp': (el) => dispatchMenu(el, det, () => { md.close(); V.refresh(); }) });
  }
  function ackDet(e, st, guard) {
    e.status = st; if (guard) e.guard = guard; e.handledAt = NOW(); V.db.update('cctvEvents', e.id, {});
    V.log(`CCTV detection “${e.type}” at ${e.camName} ${st.toLowerCase()}${guard ? ' — ' + guard : ''}`, { module: ID, schoolId: e.schoolId });
    V.toast(st === 'Guard dispatched' ? `**${guard}** dispatched to ${e.camName}` : `${e.type} at ${e.camName} — ${st.toLowerCase()}`, { tone: st === 'Guard dispatched' ? 'good' : 'info' });
  }
  function dispatchMenu(el, e, done) {
    const gs = V.db.where('staff', (s) => s.schoolId === e.schoolId && s.role === 'Security Guard' && s.today === 'P');
    V.ui.menu(el, [{ header: 'Nearest guards on duty' }, ...gs.slice(0, 5).map((g, i) => ({ label: g.name, sub: `${POSTS[i % POSTS.length]} · ~${2 + i} min away`, icon: 'user', run: () => { ackDet(e, 'Guard dispatched', g.name); if (DET[e.type].tone === 'bad') V.notify({ title: `${e.type} · ${short(e.schoolId)}`, text: `${g.name} dispatched to ${e.camName}.`, tone: 'bad', icon: 'video', schoolId: e.schoolId, href: 'security/cctv' }); done && done(); } }))]);
  }
  function renderCctv(root, pg, ctx) {
    const ids = scopeIds(); if (!wallSid || !ids.includes(wallSid)) wallSid = V.isGroup() ? V.activeSchoolId() : ids[0];
    const prof = (sid) => { const p = cctvProfile(sid); const cams = V.sum(p.areas, (a) => a[0]), need = V.sum(p.areas, (a) => a[1]); return { p, cams, need, cov: need ? cams / need : 1, audio: cams ? p.audio / cams : 1 }; };
    const all = ids.map((sid) => ({ sid, ...prof(sid), list: camsOf(sid) }));
    const camsAll = all.flatMap((x) => x.list); const offline = camsAll.filter((c) => !c.online);
    const evts = V.sortBy(V.db.scope('cctvEvents'), (e) => (e.status === 'New' ? 1e13 : 0) + e.at, -1);
    const fresh = evts.filter((e) => e.status === 'New');
    const lowRet = all.filter((x) => x.p.days < 15);
    const gaps = all.filter((x) => x.need > x.cams);
    const ins = [];
    if (fresh.length) { const e = fresh[0]; ins.push({ tone: DET[e.type].tone, text: `**${e.type}** picked up by the ${String(e.camName)} camera${V.isGroup() ? ' (' + short(e.schoolId) + ')' : ''} · ${Math.round(e.conf * 100)}% confidence, ${V.fmt.rel(e.at)}. ${fresh.length > 1 ? `${fresh.length - 1} more detection${fresh.length > 2 ? 's' : ''} waiting.` : ''}`, action: { label: 'Dispatch nearest guard', icon: 'send', run: () => { const g = V.db.find('staff', (s) => s.schoolId === e.schoolId && s.role === 'Security Guard' && s.today === 'P'); ackDet(e, 'Guard dispatched', g ? g.name : 'Duty guard'); later(); return `${g ? g.name : 'Duty guard'} dispatched to ${e.camName}`; } }, secondary: { label: 'View camera', run: () => { const c = camsOf(e.schoolId).find((x) => x.id === e.cam); if (c) camModal(c, e); } } }); }
    if (lowRet.length) ins.push({ tone: 'bad', text: `**${lowRet.map((x) => short(x.sid)).join(', ')}** keep only **${lowRet[0].p.days} days** of footage. The CBSE safety circular asks for at least 15 days; the NVR has room for 30 if motion-only recording is switched on at night.`, action: { label: 'Set retention to 30 days', icon: 'history', run: () => { lowRet.forEach((x) => setCctv(x.sid, { days: 30 })); V.log(`CCTV retention raised to 30 days at ${lowRet.map((x) => short(x.sid)).join(', ')}`, { module: ID }); later(); return `Retention now 30 days at ${lowRet.length} campus${lowRet.length > 1 ? 'es' : ''}`; } } });
    if (offline.length) ins.push({ tone: 'warn', text: `**${offline.length} camera${offline.length > 1 ? 's are' : ' is'} offline** — ${offline.slice(0, 3).map((c) => String(c.name)).join(', ')}${offline.length > 3 ? '…' : ''}. Pattern matches a PoE switch dropping after power cuts; a remote port reset usually restores them.`, action: { label: 'Reset PoE ports remotely', icon: 'refresh', run: () => { const by = V.groupBy(offline, (c) => c.sid); Object.keys(by).forEach((sid) => setCctv(sid, { offline: 0 })); V.log(`Remote PoE reset restored ${offline.length} CCTV cameras`, { module: ID }); later(); return `${offline.length} cameras back online`; } } });
    else if (gaps.length) ins.push({ tone: 'info', text: `${gaps.length} campus${gaps.length > 1 ? 'es are' : ' is'} short of the CBSE coverage mandate by **${V.sum(gaps, (x) => x.need - x.cams)} cameras** (all areas except washrooms). I can raise an estate ticket with the exact locations.`, action: { label: 'Raise installation ticket', icon: 'wrench', run: () => raiseCamTicket(gaps) } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    const cur = all.find((x) => x.sid === wallSid) || all[0];
    const dets = {}; evts.filter((e) => e.status === 'New' && e.schoolId === cur.sid).forEach((e) => { dets[e.cam] = e; });
    const zones = ['Priority', ...ZONES.filter((z, i) => cur.list.some((c) => c.cat === i))];
    if (!zones.includes(wallZone)) wallZone = 'Priority';
    const pri = (c) => (dets[c.id] ? 0 : !c.online ? 1 : [3, 4, 1, 5, 2, 6, 0, 7].indexOf(c.cat) + 2);
    const pool = wallZone === 'Priority' ? V.sortBy(cur.list, (c) => pri(c) * 1000 + c.no) : cur.list.filter((c) => c.zone === wallZone);
    const per = wallLayout * wallLayout; const pages = Math.max(1, Math.ceil(pool.length / per)); if (wallPage >= pages) wallPage = 0;
    const shown = pool.slice(wallPage * per, wallPage * per + per);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Cameras online', value: camsAll.length - offline.length, suffix: `/ ${camsAll.length}`, sub: `${offline.length} offline`, icon: 'video' },
        { label: 'Coverage vs mandate', value: V.sum(all, (x) => x.cams) / (V.sum(all, (x) => x.need) || 1), fmt: 'pct', sub: 'all areas except washrooms', icon: 'target' },
        { label: 'Footage retention', value: Math.min(...all.map((x) => x.p.days)), suffix: 'days min', sub: 'CBSE: at least 15', icon: 'history' },
        { label: 'Audio + video', value: V.sum(all, (x) => x.p.audio) / (V.sum(all, (x) => x.cams) || 1), fmt: 'pct', sub: 'cameras recording audio', icon: 'volume' },
        { label: 'AI detections today', value: evts.filter((e) => isToday(e.at)).length, sub: `${fresh.length} need action`, icon: 'eye' },
      ])}
      <div class="grid g-21 mt">
        <section class="panel sec-wallp">
          <div class="sec-wbar">${V.isGroup() ? V.ui.seg(V.schools().map((s) => ({ id: s.id, label: s.short })), cur.sid, 'sc-sid') : `<b class="sec-wt">${V.esc(V.school().short)} · ${cur.list.length} cameras</b>`}<div class="grow"></div>${V.ui.seg([{ id: '2', label: '2×2' }, { id: '3', label: '3×3' }, { id: '4', label: '4×4' }], String(wallLayout), 'sc-lay')}<span class="row gap-s sec-cyc">${V.ui.toggle(wallCycle, 'sc-cyc')}<small>Cycle</small></span></div>
          <div class="sec-zones">${zones.map((z) => `<button type="button" class="chip${z === wallZone ? ' on' : ''}" data-act="sc-zone" data-v="${z}">${z}${z === 'Priority' && Object.keys(dets).length ? ` <b>${Object.keys(dets).length}</b>` : ''}</button>`).join('')}</div>
          <div class="sec-wall" style="--n:${wallLayout}">${shown.map((c) => camTile(c, dets[c.id])).join('')}</div>
          <div class="sec-wfoot"><span>${pool.length} cameras · page ${wallPage + 1} of ${pages}</span><div class="row gap-s">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'chevron-left', act: 'sc-prev', tip: 'Previous page' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'chevron-right', act: 'sc-next', tip: 'Next page' })}</div></div>
        </section>
        ${V.ui.panel({ title: 'AI detections', sub: 'Unattended bags, crowding, perimeter, loitering, smoke', flush: true, cls: 'sec-detp', body: `<div class="list sec-scroll sec-detl">${evts.slice(0, 16).map((e) => `<div class="li sec-det${e.status === 'New' ? ' new' : ''}"><span class="ico ${e.status === 'New' ? DET[e.type].tone : 'neutral'}">${V.icon(DET[e.type].icon, 16)}</span><div class="t"><b class="ellip">${V.esc(e.type)} · ${V.esc(e.camName)}</b><small class="ellip">${V.fmt.time(e.at)} · ${Math.round(e.conf * 100)}%${V.isGroup() ? ' · ' + short(e.schoolId) : ''} · ${V.esc(e.status)}${e.guard ? ' · ' + V.esc(e.guard) : ''}${e.note ? ' · ' + V.esc(e.note) : ''}</small>${e.status === 'New' ? `<div class="row gap-s" style="margin-top:6px">${V.ui.btn('View', { kind: 'ghost', size: 'xs', icon: 'eye', act: 'sc-view', id: e.id })}${V.ui.btn('Acknowledge', { kind: 'ghost', size: 'xs', act: 'sc-ack', id: e.id })}${V.ui.btn('Dispatch guard', { kind: 'soft', size: 'xs', icon: 'send', act: 'sc-disp', id: e.id })}</div>` : e.status !== 'Resolved' ? `<div class="row gap-s" style="margin-top:6px">${V.ui.btn('Mark resolved', { kind: 'ghost', size: 'xs', icon: 'check', act: 'sc-res', id: e.id })}</div>` : ''}</div></div>`).join('') || V.ui.empty('No detections today', 'eye')}</div>` })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'CBSE CCTV compliance', sub: `${V.esc(short(cur.sid))} · audio-visual cameras in all areas except washrooms and toilets`, body: `<div class="sec-cmp">${CCTV_AREAS.map((a, i) => { const [have, need] = cur.p.areas[i] || [0, 0]; if (!need) return ''; return `<div class="sec-cr"><span>${a}</span>${V.ui.progress(have, { max: need, tone: have >= need ? 'good' : 'warn', w: 120 })}<b class="num">${have}/${need}</b></div>`; }).join('')}</div>
          <div class="row wrap gap-s mt">${V.ui.badge(`Retention ${cur.p.days} days`, cur.p.days >= 15 ? 'good' : 'bad')}${V.ui.badge(`Audio on ${Math.round(cur.audio * 100)}%`, cur.audio >= 0.8 ? 'good' : 'warn')}${V.ui.badge(`${cur.list.filter((c) => !c.online).length} offline`, cur.list.some((c) => !c.online) ? 'warn' : 'good')}${V.ui.badge('Washrooms excluded', 'neutral')}</div>
          <div class="row wrap gap-s mt">${cur.p.days < 30 ? V.ui.btn('Set retention to 30 days', { kind: 'soft', size: 'sm', icon: 'history', act: 'sc-ret' }) : ''}${cur.need > cur.cams ? V.ui.btn(`Raise ticket for ${cur.need - cur.cams} cameras`, { kind: 'soft', size: 'sm', icon: 'wrench', act: 'sc-gap' }) : ''}${cur.p.audio < cur.cams ? V.ui.btn('Enable audio on all', { kind: 'ghost', size: 'sm', icon: 'volume', act: 'sc-aud' }) : ''}</div>` })}
        ${V.ui.panel({ title: V.isGroup() ? 'Coverage by campus' : 'Detections by type', sub: V.isGroup() ? 'Cameras installed vs required' : 'Last 24 hours', body: '<div id="sc-c1"></div>' })}
      </div>`;
    if (V.isGroup()) V.chart.hbar(pg.body.querySelector('#sc-c1'), { items: all.map((x) => ({ label: short(x.sid), sub: `${x.cams} of ${x.need} cameras · ${x.p.days} days`, value: Math.round(x.cov * 100), display: Math.round(x.cov * 100) + '%', color: x.cov >= 1 ? 'var(--good)' : x.cov > 0.9 ? 'var(--s1)' : 'var(--s4)' })), max: 100 });
    else V.chart.donut(pg.body.querySelector('#sc-c1'), { items: Object.keys(DET).map((k, i) => ({ label: k, value: evts.filter((e) => e.type === k).length, color: V.chart.color(i) })).filter((x) => x.value), center: { value: String(evts.length), label: 'detections' } });
    runCanvases(pg.body.querySelector('.sec-wall'), cur.list, dets);
    if (wallCycle) { const wall = pg.body.querySelector('.sec-wall'); const iv = setInterval(() => { if (!wall.isConnected) { clearInterval(iv); return; } wallPage = (wallPage + 1) % pages; V.refresh(); }, 9000); }
    const evt = (el) => V.db.get('cctvEvents', el.dataset.id);
    V.bind(root, {
      'sc-sid': (el) => { wallSid = el.dataset.v; wallPage = 0; V.refresh(); },
      'sc-lay': (el) => { wallLayout = +el.dataset.v; wallPage = 0; V.refresh(); },
      'sc-cyc': () => { wallCycle = !wallCycle; V.log(`CCTV wall auto-cycle ${wallCycle ? 'on' : 'off'}`, { module: ID }); V.toast(`Auto-cycle ${wallCycle ? 'on — next page every 9 s' : 'off'}`, { tone: 'info' }); V.refresh(); },
      'sc-zone': (el) => { wallZone = el.dataset.v; wallPage = 0; V.refresh(); },
      'sc-prev': () => { wallPage = (wallPage - 1 + pages) % pages; V.refresh(); },
      'sc-next': () => { wallPage = (wallPage + 1) % pages; V.refresh(); },
      'sc-open': (el) => { const c = cur.list.find((x) => x.id === el.dataset.id); if (c) camModal(c, dets[c.id]); },
      'sc-view': (el) => { const e = evt(el); if (!e) return; const c = camsOf(e.schoolId).find((x) => x.id === e.cam); if (c) camModal(c, e); },
      'sc-ack': (el) => { const e = evt(el); if (e) { ackDet(e, 'Acknowledged'); V.refresh(); } },
      'sc-res': (el) => { const e = evt(el); if (e) { ackDet(e, 'Resolved'); V.refresh(); } },
      'sc-disp': (el) => { const e = evt(el); if (e) dispatchMenu(el, e, () => V.refresh()); },
      'sc-ret': () => { setCctv(cur.sid, { days: 30 }); V.log(`CCTV retention set to 30 days at ${short(cur.sid)}`, { module: ID, schoolId: cur.sid }); V.toast(`Retention at ${short(cur.sid)} now 30 days`, { tone: 'good' }); V.refresh(); },
      'sc-aud': () => { setCctv(cur.sid, { audio: cur.cams }); V.log(`Audio recording enabled on all ${cur.cams} cameras at ${short(cur.sid)}`, { module: ID, schoolId: cur.sid }); V.toast('Audio enabled on every camera', { tone: 'good' }); V.refresh(); },
      'sc-gap': () => { V.toast(raiseCamTicket([cur]), { tone: 'good' }); V.refresh(); },
    });
  }
  function raiseCamTicket(list) {
    let n = 0;
    list.forEach((x) => {
      const short_ = x.p.areas.map((a, i) => [CCTV_AREAS[i], a[1] - a[0]]).filter((a) => a[1] > 0);
      const cnt = V.sum(short_, (a) => a[1]); n += cnt;
      if (V.db.has('tickets')) V.db.add('tickets', { schoolId: x.sid, no: `${(V.schoolOf(x.sid) || {}).code}-T-${2000 + (V.hash(x.sid + NOW()) % 7000)}`, title: `Install ${cnt} CCTV cameras (CBSE coverage)`, category: 'IT', location: short_.map((a) => `${a[0]} ×${a[1]}`).join(', '), block: 'Campus', priority: 'P2', raisedBy: 'Vidyora AI · Security', assignee: null, at: NOW(), slaHrs: 72, status: 'Open', source: 'AI' });
    });
    V.log(`Raised CCTV installation ticket(s) for ${n} cameras to close CBSE coverage gaps`, { module: ID });
    return `Estate ticket raised for ${n} cameras with exact locations`;
  }

  /* ----------------------------------------------------------- incidents */
  function incidentForm(pre = {}) {
    const sid = V.activeSchoolId();
    V.ui.form({
      title: 'Report an incident', sub: 'Speak it as it happened — Vidyora fills the form, sets severity and routes child-protection cases privately',
      voiceSample: 'incident fight near the canteen, severity medium, two class 9 boys, separated by PT teacher, parents informed',
      values: Object.assign({ severity: 'Medium', location: 'Canteen' }, pre),
      fields: [
        { key: 'type', label: 'Type', type: 'select', options: INC_TYPES, required: true, aliases: ['incident', 'type', 'kya hua'] },
        { key: 'location', label: 'Location', type: 'select', options: LOCS, required: true, aliases: ['near', 'at', 'location', 'kahan'] },
        { key: 'severity', label: 'Severity', type: 'select', options: SEV, aliases: ['severity', 'level', 'priority'] },
        { key: 'people', label: 'People involved', aliases: ['people', 'students', 'involved', 'kaun'] },
        { key: 'actions', label: 'Action taken', type: 'textarea', rows: 2, aliases: ['action', 'separated', 'handled', 'action taken'] },
        { key: 'desc', label: 'What happened', type: 'textarea', rows: 3, aliases: ['details', 'description', 'what happened'] },
      ],
      submitLabel: 'File report', submitIcon: 'check',
      onOpen: (m) => {
        const ty = m.el.querySelector('[name="type"]'), sv = m.el.querySelector('[name="severity"]');
        ty.addEventListener('change', () => { const auto = { 'Child protection': 'High', 'Medical emergency': 'High', 'Trespass attempt': 'High', 'Lost item': 'Low', 'Minor injury': 'Low' }[ty.value]; if (auto) { sv.value = auto; sv.classList.remove('ai-filled'); void sv.offsetWidth; sv.classList.add('ai-filled'); } });
      },
      onSubmit: (v) => {
        const sc = V.schoolOf(sid) || { code: 'X' }; const n = V.db.where('incidents', (i) => i.schoolId === sid).length;
        let sev = v.severity || 'Medium'; if (/blood|unconscious|fracture|weapon|knife/i.test(v.desc + ' ' + v.actions) && SEV.indexOf(sev) < 2) sev = 'High';
        const cls = V.ai.parseClass(String(v.people || '').toLowerCase());
        const rec = V.db.add('incidents', { schoolId: sid, no: `INC-${sc.code}-${String(241 + n).padStart(4, '0')}`, type: v.type, location: v.location, severity: sev, people: [], peopleText: v.people || '', actions: v.actions || 'Logged.', desc: v.desc || '', status: 'Open', at: NOW(), by: V.role().name, restricted: v.type === 'Child protection', cls: cls ? cls.grade : null });
        V.log(`Incident ${rec.no} filed: ${rec.restricted ? 'restricted case' : rec.type + ' at ' + rec.location} (${sev})`, { module: ID, schoolId: sid });
        if (SEV.indexOf(sev) >= 2 || rec.restricted) V.notify({ title: rec.restricted ? `Restricted case ${rec.no} filed` : `${sev} incident · ${rec.type}`, text: rec.restricted ? 'Routed to the designated child-protection officer only.' : `${rec.location} · ${short(sid)}`, tone: 'bad', icon: 'alert', schoolId: sid, href: 'security/incidents' });
        V.toast(rec.restricted ? `**${rec.no}** filed as a restricted case · only the child-protection officer and principal can see details` : `**${rec.no}** filed · ${sev} severity${sev !== v.severity ? ' (raised by AI from the description)' : ''}`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  const peopleOf = (i) => (i.people && i.people.length ? i.people.map((id) => { const s = V.db.get('students', id); return s ? `${s.name} (${V.fmt.cls(s.grade, s.section)})` : ''; }).filter(Boolean).join(', ') : i.peopleText || '—');
  function incDrawer(i) {
    const open = !i.restricted || incRevealed.has(i.id);
    V.ui.drawer({
      title: `${V.esc(i.no)} · ${open ? V.esc(i.type) : 'Restricted case'}`, sub: `${V.esc(i.location)} · ${V.fmt.dt(i.at)} · ${V.esc(short(i.schoolId))}`,
      body: open ? `${V.ui.kv([['Severity', V.ui.badge(i.severity, SEV_TONE[i.severity])], ['Status', V.ui.badge(i.status, i.status === 'Closed' ? 'good' : 'warn')], ['People involved', V.esc(peopleOf(i))], ['Action taken', V.esc(i.actions)], ['Reported by', V.esc(i.by)], i.desc ? ['Description', V.esc(i.desc)] : null])}${i.restricted ? `<p class="muted mt" style="font-size:12.5px">${V.icon('lock', 13)} Access to this case is logged. Details are visible only to the principal and the designated child-protection officer.</p>` : ''}`
        : `<div class="sec-lock">${V.icon('lock', 26)}<b>Restricted child-protection case</b><p>Names and details are hidden. ${canSeeRestricted() ? 'Revealing is recorded in the audit log with your name.' : `Your role (${V.esc(V.role().label)}) cannot open this case.`}</p>${canSeeRestricted() ? V.ui.btn('Reveal (access logged)', { kind: 'danger', icon: 'eye', act: 'si-rev' }) : ''}</div>`,
      actions: i.status !== 'Closed' && open ? [{ label: i.status === 'Open' ? 'Start investigation' : 'Close case', icon: i.status === 'Open' ? 'search' : 'check', onClick: () => { const nx = i.status === 'Open' ? 'Under investigation' : 'Closed'; V.db.update('incidents', i.id, { status: nx, closedAt: nx === 'Closed' ? NOW() : undefined }); V.log(`Incident ${i.no} → ${nx}`, { module: ID, schoolId: i.schoolId }); V.toast(`${i.no} — ${nx.toLowerCase()}`, { tone: 'good' }); V.refresh(); } }] : [],
      onOpen: (d) => V.bind(d.el, { 'si-rev': () => { incRevealed.add(i.id); V.log(`Restricted case ${i.no} opened by ${V.role().name}`, { module: ID, schoolId: i.schoolId }); d.close(); incDrawer(i); } }),
    });
  }
  function renderIncidents(root, pg, ctx) {
    const inc = V.sortBy(V.db.scope('incidents'), (i) => i.at, -1);
    const d30 = inc.filter((i) => NOW() - i.at < 30 * 86400e3);
    const openI = inc.filter((i) => i.status !== 'Closed');
    const closed = inc.filter((i) => i.status === 'Closed');
    const restricted = inc.filter((i) => i.restricted);
    const byLoc = V.countBy(d30.filter((i) => !i.restricted), (i) => i.location); const hot = Object.entries(byLoc).sort((a, b) => b[1] - a[1])[0];
    const fights = d30.filter((i) => i.type === 'Fight / scuffle' || i.type === 'Bullying');
    const gOf = (i) => { const k = (i.people || []).map((id) => V.db.get('students', id)).find(Boolean); return k ? k.grade : null; };
    const fightG = Object.entries(V.countBy(fights.filter(gOf), gOf)).sort((a, b) => b[1] - a[1]).find((x) => x[1] >= 2) || null;
    const pc = {}; inc.filter((i) => !i.restricted).forEach((i) => (i.people || []).forEach((id) => { pc[id] = (pc[id] || 0) + 1; })); const repeatK = Object.keys(pc).filter((k) => pc[k] > 1);
    V.ai.strip(pg.ai, [
      hot && hot[1] >= 2 ? { tone: 'warn', text: `**${hot[0]}** is the hotspot — **${hot[1]} incidents** in 30 days${hot[0] === 'Canteen' ? ', clustered in the lunch break' : ''}. A second duty teacher there during peak minutes usually halves this.`, action: { label: `Add ${hot[0].toLowerCase()} to the duty roster`, icon: 'users', run: () => { V.kvSet('secDutyAdd', { loc: hot[0], at: NOW() }); V.log(`Duty teacher added at ${hot[0]} for peak minutes`, { module: ID }); return `${hot[0]} added to the duty roster from tomorrow`; } } } : null,
      fightG ? { tone: 'info', text: `**Class ${String(fightG[0])}** appears in **${fightG[1]} of ${fights.length}** fight or bullying reports in the last 30 days. A counsellor circle with that class before it escalates is the usual step; I can book it for Friday's activity period.`, action: { label: 'Book counsellor circle', icon: 'heart', run: () => { V.kvSet('secCircle', { grade: fightG[0], at: NOW() }); V.log(`Counsellor circle booked for Class ${fightG[0]} after ${fightG[1]} conflict incidents`, { module: ID }); return `Counsellor circle booked for Class ${fightG[0]} · Friday activity period`; } } } : null,
      restricted.length ? { tone: 'neutral', text: `**${restricted.length} child-protection case${restricted.length > 1 ? 's are' : ' is'} restricted** — names are masked for everyone except the principal and the designated officer, and every view is logged.` } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Open cases', value: openI.length, sub: `${openI.filter((i) => SEV.indexOf(i.severity) >= 2).length} high or critical`, icon: 'alert' },
        { label: 'Last 30 days', value: d30.length, sub: `${d30.filter((i) => i.type === 'Minor injury').length} minor injuries`, icon: 'calendar' },
        { label: 'Avg time to close', value: Math.round(V.avg(closed, (i) => 1 + (V.hash(i.id) % 5)) * 10) / 10 || 0, fmt: 'dec', suffix: 'days', sub: `${closed.length} closed`, icon: 'clock' },
        { label: 'Restricted cases', value: restricted.length, sub: 'child protection', icon: 'lock' },
        { label: 'Repeat students', value: repeatK.length, sub: 'in 2 or more incidents', icon: 'users' },
      ])}
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Incidents by type', sub: 'Last 60 days', body: '<div id="si-c1"></div>' })}
        ${V.ui.panel({ title: 'Incidents by week', sub: 'Stacked by severity', body: '<div class="chart" id="si-c2"></div>' })}
      </div>
      <section class="panel mt" id="si-tbl"></section>`;
    const byT = V.countBy(inc, (i) => i.type);
    V.chart.hbar(pg.body.querySelector('#si-c1'), { items: Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([k, n], i) => ({ label: k, value: n, color: k === 'Child protection' ? 'var(--bad)' : V.chart.color(i) })) });
    const wk = Array.from({ length: 9 }, (_, i) => 8 - i);
    V.chart.bar(pg.body.querySelector('#si-c2'), { labels: wk.map((w) => V.fmt.date(V.addDays(V.today, -w * 7), 'short')), series: ['Low', 'Medium', 'High'].map((sv, si) => ({ name: sv === 'High' ? 'High / critical' : sv, color: ['var(--s1)', 'var(--s4)', 'var(--s8)'][si], values: wk.map((w) => inc.filter((i) => { const d = (NOW() - i.at) / 86400e3; return d >= w * 7 && d < (w + 1) * 7 && (sv === 'High' ? SEV.indexOf(i.severity) >= 2 : i.severity === sv); }).length) })), stacked: true, height: 220, yTicks: 5 });
    V.ui.table(pg.body.querySelector('#si-tbl'), {
      rows: inc, pageSize: 10, search: 'Search number, type, location…', searchKeys: ['no', (i) => (i.restricted ? 'restricted' : i.type), 'location', (i) => (i.restricted ? '' : peopleOf(i))],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'status', label: 'Any status', options: ['Open', 'Under investigation', 'Closed'] }, { key: 'severity', label: 'Any severity', options: SEV }, { key: 'type', label: 'Any type', options: INC_TYPES }],
      columns: [
        { key: 'no', label: 'Case', sort: (i) => i.at, render: (i) => `<b style="font-weight:560" class="num">${V.esc(i.no)}</b><div class="muted" style="font-size:12px">${V.fmt.dt(i.at)}${V.isGroup() ? ' · ' + short(i.schoolId) : ''}</div>` },
        { key: 'type', label: 'Type', render: (i) => (i.restricted && !incRevealed.has(i.id) ? `<span class="sec-rst">${V.icon('lock', 13)}Restricted</span>` : V.esc(i.type)) },
        { key: 'location', label: 'Location', render: (i) => V.esc(i.location) },
        { key: 'severity', label: 'Severity', sort: (i) => SEV.indexOf(i.severity), render: (i) => V.ui.badge(i.severity, SEV_TONE[i.severity]) },
        { key: 'people', label: 'People', render: (i) => (i.restricted && !incRevealed.has(i.id) ? '<span class="muted">•••• ••••</span>' : `<span class="ellip" style="display:block;max-width:230px">${V.esc(peopleOf(i))}</span>`) },
        { key: 'status', label: 'Status', render: (i) => V.ui.badge(i.status, i.status === 'Closed' ? 'good' : i.status === 'Open' ? 'warn' : 'info', { dot: false }) },
        { key: 'x', label: '', align: 'r', render: (i) => (i.status !== 'Closed' && (!i.restricted || incRevealed.has(i.id)) ? V.ui.btn(i.status === 'Open' ? 'Investigate' : 'Close', { kind: 'soft', size: 'xs', attrs: 'data-ract="adv"' }) : '') },
      ],
      actions: { adv: (i) => { const nx = i.status === 'Open' ? 'Under investigation' : 'Closed'; V.db.update('incidents', i.id, { status: nx }); V.log(`Incident ${i.no} → ${nx}`, { module: ID, schoolId: i.schoolId }); V.toast(`${i.no} — ${nx.toLowerCase()}`, { tone: 'good' }); V.refresh(); } },
      onRow: (i) => incDrawer(i),
    });
  }

  /* -------------------------------------------------------------- drills */
  function drillPicker() {
    const sid = V.activeSchoolId();
    V.ui.modal({ title: 'Start a drill', sub: `${V.esc(short(sid))} · alarms sound, the console tracks headcount live`, size: 'sm',
      body: `<div class="list">${DRILLS.map((d) => `<button type="button" class="li clk sec-dp" data-act="dp-go" data-v="${d}" style="width:100%;text-align:left"><span class="ico ${d === 'Lockdown' ? 'bad' : 'warn'}">${V.icon(D_ICON[d], 16)}</span><div class="t"><b>${d} drill</b><small>${{ Fire: 'Evacuate to assembly points · target under 3 min', Earthquake: 'Drop, cover, hold for 60 s, then evacuate', Lockdown: 'Lock rooms, lights off, away from doors · target under 90 s', Evacuation: 'Full evacuation with roll call by class' }[d]}</small></div></button>`).join('')}</div>`,
      onOpen: (m) => V.bind(m.el, { 'dp-go': (el) => { m.close(); drillConsole(el.dataset.v, sid); } }) });
  }
  function drillConsole(type, sid) {
    const kids = V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active' && s.today !== 'A');
    const r = V.seeded((NOW() % 1e6) + 7); const lock = type === 'Lockdown'; const SPEED = 8;
    const by = V.groupBy(kids, (s) => V.fmt.cls(s.grade, s.section));
    const classes = Object.keys(by).map((k) => { const g = V.gradeIndex(by[k][0].grade); return { cls: k, n: by[k].length, g, ap: lock ? null : Math.min(3, Math.floor(((14 - g) / 15) * 4)), t: (lock ? 25 : 70) + r.gauss(lock ? 40 : 95, lock ? 14 : 26) + (g < 3 ? 30 : 0) + (type === 'Earthquake' ? 60 : 0), miss: 0 }; });
    V.sortBy(classes, () => r.float(0, 1)).slice(0, lock ? 1 : 2).forEach((c) => { c.miss = 1; c.found = c.t + r.int(35, 80); c.where = r.pick(['in the washroom', 'at the infirmary', 'in the library', 'helping in the staff room']); });
    const total = kids.length; let sim = 0, done = false, ended = false; const log = [{ t: 0, txt: lock ? 'Lockdown announced on PA · gates shut' : `${type} alarm raised · PA announcement in English and Hindi` }];
    const md = V.ui.modal({ title: `${type} drill · ${V.esc(short(sid))}`, sub: lock ? 'Rooms report “secured” from the teacher app' : 'Class teachers mark headcount at the assembly point on the app', size: 'xl',
      body: `<div class="sec-dc"><div class="sec-dc-top"><div><small>Elapsed</small><b class="sec-clock" id="dc-clock">0:00</b></div><div><small>${lock ? 'Rooms secured' : 'Accounted for'}</small><b id="dc-acc">0</b><span class="muted" id="dc-tot"> of ${lock ? classes.length : total}</span></div><div><small>Status</small><b id="dc-st" class="sec-dst warn">${lock ? 'Locking down' : 'Evacuating'}</b></div><div class="grow"></div>${V.ui.btn('End drill & save', { kind: 'primary', icon: 'check', act: 'dc-end' })}</div>
        <div class="sec-dc-grid"><div>${lock ? '' : `<div class="sec-aps" id="dc-aps">${AP.map((a, i) => `<div class="sec-ap"><b>${a}</b><div class="prog"><i style="width:0%" data-ap="${i}"></i></div><small data-apn="${i}">0 of ${V.sum(classes.filter((c) => c.ap === i), (c) => c.n)}</small></div>`).join('')}</div>`}<div class="sec-cls" id="dc-cls">${classes.map((c, i) => `<span class="sec-cl" data-ci="${i}">${V.esc(c.cls)}</span>`).join('')}</div><div id="dc-miss" class="mt-s"></div></div><div class="sec-dlog" id="dc-log"></div></div><div id="dc-ai" class="mt"></div></div>`,
      actions: [{ label: 'Abort drill', kind: 'ghost', onClick: () => { ended = true; V.log(`${type} drill aborted at ${short(sid)} after ${fmtS(sim)}`, { module: ID, schoolId: sid }); } }] });
    const q = (s) => md.el.querySelector(s);
    const fmtS = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const push = (txt) => { log.unshift({ t: sim, txt }); q('#dc-log').innerHTML = log.slice(0, 14).map((l) => `<div><em class="num">${fmtS(l.t)}</em>${V.esc(l.txt)}</div>`).join(''); };
    push(log.pop().txt);
    const tick = () => {
      if (!md.el.isConnected || ended) { clearInterval(iv); return; }
      if (!done) sim += 0.25 * SPEED;
      let acc = 0; const apN = [0, 0, 0, 0];
      classes.forEach((c, i) => {
        const arrived = sim >= c.t; const el = md.el.querySelector(`[data-ci="${i}"]`);
        if (arrived && !c.logged) { c.logged = true; if (c.miss) push(`${c.cls}: ${c.n - 1} of ${c.n} — 1 child unaccounted`); }
        const found = c.miss && c.foundOk; if (c.miss && arrived && !found && sim >= c.found && !c.autoFound) { c.autoFound = true; c.foundOk = true; push(`${c.cls}: missing child found ${c.where}`); }
        const n = arrived ? c.n - (c.miss && !c.foundOk ? 1 : 0) : 0; acc += lock ? (arrived ? 1 : 0) : n; if (!lock && c.ap != null) apN[c.ap] += n;
        el.className = 'sec-cl' + (arrived ? (c.miss && !c.foundOk ? ' miss' : ' ok') : '');
      });
      q('#dc-clock').textContent = fmtS(sim); q('#dc-acc').textContent = V.fmt.num(acc);
      if (!lock) AP.forEach((_, i) => { const tot = V.sum(classes.filter((c) => c.ap === i), (c) => c.n) || 1; q(`[data-ap="${i}"]`).style.width = Math.min(100, (apN[i] / tot) * 100) + '%'; q(`[data-apn="${i}"]`).textContent = `${apN[i]} of ${tot}`; });
      const open = classes.filter((c) => c.miss && !c.foundOk && sim >= c.t);
      q('#dc-miss').innerHTML = open.map((c) => `<div class="sec-mi">${V.icon('alert', 14)}<span><b>${V.esc(c.cls)}</b> — 1 child not at the assembly point</span>${V.ui.btn('Mark found', { kind: 'soft', size: 'xs', act: 'dc-found', id: c.cls })}</div>`).join('');
      if (!done && classes.every((c) => sim >= c.t && (!c.miss || c.foundOk))) { done = true; q('#dc-st').textContent = 'All clear'; q('#dc-st').className = 'sec-dst good'; push(lock ? 'All rooms secured — stand by for all clear' : `Everyone accounted for in ${fmtS(sim)}`); }
    };
    const iv = setInterval(tick, 250);
    V.bind(md.el, {
      'dc-found': (el) => { const c = classes.find((x) => x.cls === el.dataset.id); if (c) { c.foundOk = true; push(`${c.cls}: missing child located by teacher`); } },
      'dc-end': async (el) => {
        if (ended) return; ended = true; clearInterval(iv);
        const secs = Math.round(sim); const late = classes.filter((c) => c.miss).length; const prev = V.sortBy(V.db.where('drills', (d) => d.schoolId === sid && d.type === type), (d) => d.at, -1)[0];
        const slow = V.sortBy(classes, (c) => -c.t).slice(0, 2).map((c) => c.cls);
        const score = V.clamp(Math.round(96 - secs / 12 - late * 3), 50, 99);
        const rec = V.db.add('drills', { schoolId: sid, type, at: NOW(), secs, total: lock ? classes.length : total, accounted: lock ? classes.filter((c) => sim >= c.t).length : total - classes.filter((c) => c.miss && !c.foundOk).length, late, score, notes: `Slowest: ${slow.join(', ')}`, by: V.role().name });
        V.log(`${type} drill completed at ${short(sid)} in ${fmtS(secs)} (score ${score})`, { module: ID, schoolId: sid });
        V.notify({ title: `${type} drill done · ${short(sid)}`, text: `${fmtS(secs)} · score ${score}/100 · ${late} child${late === 1 ? '' : 'ren'} reached late.`, tone: score >= 80 ? 'good' : 'warn', icon: D_ICON[type], schoolId: sid, href: 'security/drills' });
        el.classList.add('busy'); await V.ai.think(500, 900); if (!md.el.isConnected) return; el.remove();
        const target = lock ? 90 : 180; const delta = prev ? secs - prev.secs : null;
        await V.ai.typewrite(q('#dc-ai'), `<div class="sec-debrief"><b>${V.icon('sparkles', 14)} AI debrief</b><p>${lock ? 'All rooms secured' : 'Evacuation complete'} in <b>${fmtS(secs)}</b> — ${secs <= target ? `inside the ${fmtS(target)} target` : `${secs - target} s over the ${fmtS(target)} target`}${delta != null ? `, ${Math.abs(delta)} s ${delta <= 0 ? 'faster' : 'slower'} than the last ${type.toLowerCase()} drill` : ''}. Slowest: <b>${V.esc(slow.join(' and '))}</b>${slow.some((c) => /^(Nursery|LKG|UKG)/.test(c)) ? ' (pre-primary — add one more helper per section)' : ' (stairwell congestion likely — stagger release by floor)'}. ${late ? `${late} child${late > 1 ? 'ren were' : ' was'} not with the class at first count; all found.` : 'Every child was with the class at first count.'} Score <b>${score}/100</b>.</p></div>`);
        void rec;
      },
    });
  }
  function sos(sid) {
    V.ui.confirm({ title: 'Run an SOS rehearsal?', text: `This rehearses the panic-button chain at ${short(sid)}. Nothing leaves the building: no police call, no parent SMS.`, yes: 'Start rehearsal', tone: 'danger' }).then(async (ok) => {
      if (!ok) return;
      const guards = V.db.where('staff', (s) => s.schoolId === sid && s.role === 'Security Guard' && s.today === 'P').length;
      const staff = V.db.where('staff', (s) => s.schoolId === sid && s.today === 'P').length;
      const steps = [['siren', 'Panic button pressed at Main gate'], ['volume', 'PA: lockdown announcement in English and Hindi'], ['send', `Staff app push → ${staff} staff · rooms start reporting “secured”`], ['shield', `${guards} guards alerted · nearest two moving to Main gate`], ['phone', 'Principal and chairman: call + SMS'], ['radio', 'Police 112: call simulated — not dialled in a rehearsal'], ['message', 'Parent holding message drafted — not sent until the principal approves']];
      const md = V.ui.modal({ title: 'SOS rehearsal', sub: `${V.esc(short(sid))} · simulated alert chain`, size: 'lg', body: `<div class="sec-sos">${steps.map((s, i) => `<div class="sec-sstep" data-i="${i}"><span class="ico bad">${V.icon(s[0], 15)}</span><div><b>${V.esc(s[1])}</b><small>waiting…</small></div></div>`).join('')}</div>`, actions: [{ label: 'Stand down', kind: 'primary', icon: 'check', onClick: () => { V.log(`SOS rehearsal stood down at ${short(sid)}`, { module: ID, schoolId: sid }); V.toast('Stood down · rehearsal report saved', { tone: 'good' }); } }] });
      const t0 = NOW();
      for (let i = 0; i < steps.length; i++) { await V.sleep(520); if (!md.el.isConnected) return; const el = md.el.querySelector(`.sec-sstep[data-i="${i}"]`); el.classList.add('on'); el.querySelector('small').textContent = `+${((NOW() - t0) / 1000).toFixed(1)} s`; }
      V.log(`SOS rehearsal run at ${short(sid)} — full chain in ${((NOW() - t0) / 1000).toFixed(1)} s`, { module: ID, schoolId: sid });
      V.notify({ title: `SOS rehearsal · ${short(sid)}`, text: `Alert chain completed in ${((NOW() - t0) / 1000).toFixed(1)} s. No external calls placed.`, tone: 'warn', icon: 'siren', schoolId: sid, href: 'security/drills' });
    });
  }
  function renderDrills(root, pg, ctx) {
    // seconds read best on a one-minute grid: 0, 60, 120 … just above the slowest drill
    const minuteAxis = (list) => { const hi = Math.max(180, Math.max(0, ...list.map((d) => d.secs)) * 1.05); const step = hi > 360 ? 120 : 60; const top = Math.ceil(hi / step) * step; return { max: top, yTicks: top / step }; };
    const sid = ctx.query.sid && V.schoolOf(ctx.query.sid) ? ctx.query.sid : V.activeSchoolId();
    const startKey = ctx.query.start ? ctx.query.start + '|' + sid : null;
    if (startKey && startKey !== lastStart) { lastStart = startKey; const t = DRILLS.find((d) => d.toLowerCase() === String(ctx.query.start).toLowerCase()) || 'Fire'; setTimeout(() => drillConsole(t, sid), 200); }
    const dr = V.sortBy(V.db.scope('drills'), (d) => d.at, -1);
    const fire = dr.filter((d) => d.type === 'Fire' || d.type === 'Evacuation');
    const lastFire = fire[0];
    const ids = scopeIds(); const overdue = ids.filter((id) => { const l = dr.find((d) => d.schoolId === id && (d.type === 'Fire' || d.type === 'Evacuation')); return !l || NOW() - l.at > 90 * 86400e3; });
    const noLock = ids.filter((id) => !dr.some((d) => d.schoolId === id && d.type === 'Lockdown' && NOW() - d.at < 180 * 86400e3));
    V.ai.strip(pg.ai, [
      overdue.length ? { tone: 'warn', text: `**${overdue.map(short).join(', ')}** ${overdue.length > 1 ? 'are' : 'is'} past the 90-day gap for an evacuation drill. Thursday 10:40 is the lowest-disruption slot (no exams, no PT periods).`, action: { label: 'Schedule for Thursday 10:40', icon: 'calendar', run: () => { V.kvSet('secDrillPlan', { ids: overdue, at: NOW() }); V.log(`Evacuation drill scheduled Thursday 10:40 at ${overdue.map(short).join(', ')}`, { module: ID }); return `Drill scheduled · class teachers notified a day before`; } } } : null,
      noLock.length ? { tone: 'info', text: `No lockdown drill in six months at **${noLock.map(short).join(', ')}**. Lockdown is the drill schools practise least and need most.`, action: { label: 'Run a lockdown drill now', icon: 'lock', run: () => { drillConsole('Lockdown', noLock.includes(sid) ? sid : noLock[0]); return false; } } } : null,
      lastFire ? (() => { const per = ids.map((id) => V.sortBy(fire.filter((d) => d.schoolId === id), (d) => d.at)).filter((l) => l.length > 1); const a0 = Math.round(V.avg(per, (l) => l[0].secs) || 0), a1 = Math.round(V.avg(per, (l) => l[l.length - 1].secs) || 0); const m = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; return { tone: a1 <= a0 ? 'good' : 'warn', text: `Evacuation time ${V.isGroup() ? 'across campuses' : 'here'} went from **${m(a0)}** at the first drill of the year to **${m(a1)}** at the latest${a1 <= 180 ? ' — inside the 3:00 target' : ` — still ${a1 - 180} s over the 3:00 target`}. Last note: ${String(lastFire.notes)}.` }; })() : null,
      (() => {
        if (V.isGroup() || !lastFire || overdue.length) return null;
        const due = V.addDays(new Date(lastFire.at), 90);
        return { tone: 'info', text: `Next evacuation drill is due by **${V.fmt.date(due)}**, 90 days after the last one on ${V.fmt.date(lastFire.at, 'short')}. A Thursday morning slot avoids exams and PT periods.`, action: { label: 'Pencil it in', icon: 'calendar', run: () => { V.kvSet('secDrillPlan', { at: NOW(), due: V.iso(due), sid }); V.log(`Evacuation drill pencilled in before ${V.fmt.date(due)}`, { module: ID, schoolId: sid }); V.notify({ title: 'Evacuation drill pencilled in', text: `Due by ${V.fmt.date(due)} · class teachers get a day's notice.`, tone: 'info', icon: 'calendar', schoolId: sid, href: 'security/drills' }); return `Pencilled in before ${V.fmt.date(due, 'short')} · teachers notified a day before`; } } };
      })(),
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Drills this year', value: dr.filter((d) => NOW() - d.at < 365 * 86400e3).length, sub: `${dr.filter((d) => d.type === 'Lockdown').length} lockdown`, icon: 'siren' },
        { label: 'Last evacuation', value: lastFire ? Math.round((NOW() - lastFire.at) / 86400e3) : 0, suffix: 'days ago', sub: lastFire ? V.fmt.date(lastFire.at) : '—', icon: 'calendar' },
        { label: 'Best evacuation', value: fire.length ? Math.min(...fire.map((d) => d.secs)) : 0, suffix: 'sec', sub: 'target under 180', icon: 'clock' },
        { label: 'Average score', value: Math.round(V.avg(dr, (d) => d.score) || 0), suffix: '/ 100', sub: 'time, headcount, stragglers', icon: 'award' },
        { label: 'Overdue campuses', value: overdue.length, sub: '90-day evacuation gap', icon: 'alert' },
      ])}
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'Run a drill', sub: `${V.isGroup() ? `Group view runs it at ${V.esc(short(sid))} · pick a campus to change` : V.esc(short(sid))} · live timer and headcount by class`, body: `<div class="sec-drs">${DRILLS.map((d) => `<button type="button" class="sec-drb" data-act="sd-run" data-v="${d}"><span class="ico ${d === 'Lockdown' ? 'bad' : 'warn'}">${V.icon(D_ICON[d], 18)}</span><b>${d}</b><small>${{ Fire: 'Target < 3:00', Earthquake: 'Drop · cover · hold', Lockdown: 'Target < 1:30', Evacuation: 'Roll call by class' }[d]}</small></button>`).join('')}</div><div class="sec-sosb mt"><span class="ico bad">${V.icon('siren', 18)}</span><div><b>SOS / panic rehearsal</b><small>Walks the full alert chain — PA, staff app, guards, principal — without calling anyone outside the school.</small></div>${V.ui.btn('Rehearse SOS', { kind: 'danger', size: 'sm', icon: 'siren', act: 'sd-sos' })}</div>` })}
        ${V.isGroup() ? V.ui.panel({ title: 'Evacuation time by campus', sub: 'Seconds to full headcount · previous vs latest fire or evacuation drill · amber is over the 180 s target', body: '<div class="chart" id="sd-c1"></div>' }) : V.ui.panel({ title: 'Time per drill', sub: 'Seconds to full headcount · lockdown is time to all rooms secured (target 90)', body: '<div class="chart" id="sd-c1"></div>' })}
      </div>
      <section class="panel mt" id="sd-tbl"></section>`;
    if (V.isGroup()) {
      const ev = (id) => V.sortBy(dr.filter((d) => d.schoolId === id && (d.type === 'Fire' || d.type === 'Evacuation')), (d) => d.at, -1);
      V.chart.bar(pg.body.querySelector('#sd-c1'), { labels: ids.map(short), series: [{ name: 'Previous', values: ids.map((id) => (ev(id)[1] || {}).secs || 0), color: 'var(--line-2)' }, { name: 'Latest', color: 'var(--s1)', values: ids.map((id) => (ev(id)[0] || {}).secs || 0), colors: ids.map((id) => ((ev(id)[0] || {}).secs > 180 ? 'var(--s4)' : 'var(--s1)')) }], height: 380, ...minuteAxis(dr) });
    } else {
      const ch = V.sortBy(dr, (d) => d.at).slice(-12);
      V.chart.bar(pg.body.querySelector('#sd-c1'), { labels: ch.map((d) => V.fmt.date(d.at, 'short')), series: [{ name: 'Fire, earthquake, evacuation', values: ch.map((d) => (d.type === 'Lockdown' ? 0 : d.secs)), color: 'var(--s1)' }, { name: 'Lockdown', values: ch.map((d) => (d.type === 'Lockdown' ? d.secs : 0)), color: 'var(--s5)' }], stacked: true, height: 380, ...minuteAxis(dr) });
    }
    V.ui.table(pg.body.querySelector('#sd-tbl'), {
      rows: dr, pageSize: 8, search: 'Search type or notes…', searchKeys: ['type', 'notes'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'type', label: 'Any drill', options: DRILLS }],
      columns: [
        { key: 'at', label: 'Date', sort: true, render: (d) => `<b style="font-weight:560">${V.fmt.date(d.at)}</b><div class="muted" style="font-size:12px">${V.fmt.time(d.at)}${V.isGroup() ? ' · ' + short(d.schoolId) : ''}</div>` },
        { key: 'type', label: 'Drill', render: (d) => `<span class="sec-pur">${V.icon(D_ICON[d.type], 14)}${V.esc(d.type)}</span>` },
        { key: 'secs', label: 'Time', align: 'r', sort: true, render: (d) => `<span class="num" style="${d.secs > (d.type === 'Lockdown' ? 90 : 180) ? 'color:var(--warn)' : ''}">${Math.floor(d.secs / 60)}:${String(d.secs % 60).padStart(2, '0')}</span>` },
        { key: 'accounted', label: 'Headcount', align: 'r', render: (d) => `<span class="num">${V.fmt.num(d.accounted)} / ${V.fmt.num(d.total)}</span>` },
        { key: 'late', label: 'Stragglers', align: 'r', render: (d) => (d.late ? V.ui.badge(String(d.late), 'warn') : '<span class="muted">0</span>') },
        { key: 'score', label: 'Score', align: 'r', sort: true, render: (d) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.progress(d.score, { max: 100, w: 50, tone: d.score >= 80 ? 'good' : 'warn' })}<span class="num">${d.score}</span></div>` },
        { key: 'notes', label: 'Notes', render: (d) => `<span class="ellip muted" style="display:block;max-width:260px">${V.esc(d.notes)}</span>` },
      ],
    });
    V.bind(root, { 'sd-run': (el) => drillConsole(el.dataset.v, sid), 'sd-sos': () => sos(sid) });
  }

  /* -------------------------------------------------------------- guards */
  const postsOf = (sid) => POSTS.filter((p) => p !== 'Hostel gate' || (V.schoolOf(sid) || {}).boarding);
  function rosterOf(sid) {
    const gs = V.db.where('staff', (s) => s.schoolId === sid && s.role === 'Security Guard');
    const swaps = (V.kv('secPosts', {}) || {});
    return gs.map((g, i) => { const sh = SHIFTS[i % 3 === 2 && gs.length > 6 ? 2 : i % 2]; const posts = postsOf(sid); const post = swaps[g.id] || posts[i % posts.length]; return { id: g.id, g, shift: sh[0], hours: sh[1], post }; });
  }
  function patrol(sid) {
    const sc = V.schoolOf(sid) || {}; const fix = (V.kv('secPatrol', {}) || {})[sid] || {};
    const cps = CHECKPOINTS.concat(sc.boarding ? ['Hostel entrance', 'Hostel back gate'] : []);
    const bucket = Math.floor(NOW() / 1800e3);
    return cps.map((c, i) => { const ago = fix[c] && NOW() - fix[c] < 3600e3 ? mins(NOW() - fix[c]) : V.hash(sid + c + bucket) % 74; return { id: `${sid}-cp-${i}`, sid, name: c, ago, due: ago > 60 }; });
  }
  function renderGuards(root, pg, ctx) {
    const ids = scopeIds();
    const ros = ids.flatMap(rosterOf); const onDuty = ros.filter((x) => x.g.today === 'P');
    const cps = ids.flatMap(patrol); const due = cps.filter((c) => c.due);
    const unver = ros.filter((x) => x.g.verification !== 'Verified');
    const nowH = new Date().getHours(); const curShift = nowH >= 6 && nowH < 14 ? 'Morning' : nowH >= 14 && nowH < 22 ? 'Evening' : 'Night';
    const absent = ros.filter((x) => x.g.today !== 'P' && x.shift === curShift);
    V.ai.strip(pg.ai, [
      due.length ? { tone: 'warn', text: `**${due.length} patrol checkpoint${due.length > 1 ? 's' : ''}** missed the hourly QR scan — ${due.slice(0, 3).map((c) => `${String(c.name)}${V.isGroup() ? ' (' + short(c.sid) + ')' : ''} ${c.ago} min ago`).join(', ')}. The perimeter guard's route skips the far fence when gate traffic peaks.`, action: { label: 'Ping patrol guard', icon: 'send', run: () => { const st = V.kv('secPatrol', () => ({})); due.forEach((c) => { (st[c.sid] = st[c.sid] || {})[c.name] = NOW() - 2 * 60000; }); V.save(); V.log(`Patrol guard pinged; ${due.length} overdue checkpoints scanned`, { module: ID }); later(); return `${due.length} checkpoints scanned within 4 min of the ping`; } } } : { tone: 'good', text: 'Every patrol checkpoint was scanned in the last hour.' },
      absent.length ? { tone: 'warn', text: `**${absent.length} guard${absent.length > 1 ? 's' : ''}** on the ${curShift.toLowerCase()} shift ${absent.length > 1 ? 'are' : 'is'} absent (${absent.map((x) => String(x.g.name)).join(', ')}). The agency can send a relief within 45 minutes under the contract.`, action: { label: 'Request relief from agency', icon: 'phone', run: () => { V.kvSet('secRelief', { n: absent.length, at: NOW() }); V.log(`Relief guard requested from agency for ${absent.length} absence(s)`, { module: ID }); return `Relief requested · ETA 45 min`; } } } : null,
      unver.length ? { tone: 'bad', text: `**${unver.length} guard${unver.length > 1 ? 's' : ''}** without a current police verification (${unver.slice(0, 2).map((x) => String(x.g.name)).join(', ')}). The agency contract requires verification before deployment.`, action: { label: 'Escalate to agency', icon: 'alert', run: () => { const ch = V.kv('secVerChase', () => ({})); unver.forEach((x) => { ch[x.g.id] = NOW(); }); V.save(); V.log(`Police verification escalated to agency for ${unver.length} guard(s)`, { module: ID }); later(); return `Escalated · agency to submit within 7 days`; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Guards on roster', value: ros.length, sub: 'Sentinel Facility Services', icon: 'shield' },
        { label: 'On duty today', value: onDuty.length, sub: `${absent.length} absent this shift`, icon: 'user' },
        { label: 'Patrol compliance', value: 1 - due.length / (cps.length || 1), fmt: 'pct', sub: 'checkpoints scanned in the hour', icon: 'qr' },
        { label: 'Police verified', value: (ros.length - unver.length) / (ros.length || 1), fmt: 'pct', sub: `${unver.length} pending`, icon: 'shield-check' },
        { label: 'Current shift', value: curShift, sub: SHIFTS.find((s) => s[0] === curShift)[1], icon: 'clock' },
      ])}
      <section class="panel mt" id="gu-tbl"></section>
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'Patrol checkpoints', sub: `${due.length} overdue · scanned hourly`, flush: true, body: `<div class="list sec-scroll" style="max-height:330px">${V.sortBy(cps, (c) => -c.ago).map((c) => `<div class="li"><span class="ico ${c.due ? 'warn' : 'good'}">${V.icon('qr', 15)}</span><div class="t"><b class="ellip">${V.esc(c.name)}</b><small>Last scan ${c.ago} min ago${V.isGroup() ? ' · ' + short(c.sid) : ''}</small></div>${c.due ? V.ui.btn('Log scan', { kind: 'soft', size: 'xs', icon: 'scan', act: 'gu-scan', id: c.sid + '|' + c.name }) : V.ui.badge('On time', 'good', { dot: false })}</div>`).join('')}</div>` })}
        ${V.ui.panel({ title: 'Patrol scans today', sub: 'Checkpoint scans per hour · missed means the tag was not scanned within the hour', body: '<div class="chart" id="gu-c1"></div>' })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Agency & contract', sub: 'Manned guarding is outsourced; the school keeps the roster and the checks', body: V.ui.kv([['Agency', 'Sentinel Facility Services'], ['PSARA licence', `Valid till ${V.fmt.date(V.addDays(V.today, 212))}`], ['Guards supplied', `${ros.length} across ${ids.length} campus${ids.length > 1 ? 'es' : ''} · ${Math.round(ros.length * 0.4)} ex-servicemen`], ['Relief SLA', 'Replacement within 45 minutes of an absence'], ['Monthly billing', V.fmt.inr(ros.length * 23500)], ['Last audit', `${V.fmt.date(V.addDays(V.today, -38))} · 2 observations, both closed`]]) })}
        ${V.ui.panel({ title: 'Police verification', sub: 'Every guard must be verified before deployment', flush: true, body: `<div class="list sec-scroll">${unver.map((x) => { const ch = (V.kv('secVerChase', {}) || {})[x.g.id]; return `<div class="li">${V.ui.avatar(x.g.name, { size: 32 })}<div class="t"><b class="ellip">${V.esc(x.g.name)}</b><small>${V.esc(x.post)}${V.isGroup() ? ' · ' + short(x.g.schoolId) : ''}${ch ? ' · chased ' + V.fmt.rel(ch) : ''}</small></div>${V.ui.badge(x.g.verification, x.g.verification === 'Expired' ? 'bad' : 'warn', { dot: false })}${ch ? '' : V.ui.btn('Chase', { kind: 'soft', size: 'xs', act: 'gu-chase', id: x.g.id })}</div>`; }).join('') || `<div class="li"><span class="ico good">${V.icon('check', 16)}</span><div class="t"><b>All guards verified</b><small>No pending police verification</small></div></div>`}</div>` })}
      </div>`;
    const hrs = Array.from({ length: Math.max(1, nowH + 1) }, (_, h) => h);
    const onT = hrs.map((h) => Math.round(cps.length * (0.86 + ((V.hash(ids.join() + h) % 14) / 100))));
    V.chart.bar(pg.body.querySelector('#gu-c1'), { labels: hrs.map((h) => String(h).padStart(2, '0')), series: [{ name: 'Scanned on time', values: onT, color: 'var(--s1)' }, { name: 'Missed', values: onT.map((v) => cps.length - v), color: 'var(--s4)' }], stacked: true, height: 260 });
    V.ui.table(pg.body.querySelector('#gu-tbl'), {
      rows: ros, pageSize: 10, search: 'Search guard or post…', searchKeys: [(x) => x.g.name, 'post', 'shift'],
      filters: [...(V.isGroup() ? [{ key: 'sch', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })), test: (x, v) => x.g.schoolId === v }] : []), { key: 'shift', label: 'All shifts', options: SHIFTS.map((s) => s[0]) }],
      columns: [
        { key: 'name', label: 'Guard', sort: (x) => x.g.name, render: (x) => V.ui.who(x.g.name, `${x.g.empId}${V.isGroup() ? ' · ' + short(x.g.schoolId) : ''}`) },
        { key: 'shift', label: 'Shift', render: (x) => `${V.esc(x.shift)}<div class="muted num nowrap" style="font-size:12px">${x.hours}</div>` },
        { key: 'post', label: 'Post', render: (x) => `<span class="nowrap">${V.esc(x.post)}</span>` },
        { key: 'duty', label: 'Today', render: (x) => { const t = x.g.today; const [l, tone] = t === 'P' ? (x.shift === curShift ? ['On post', 'good'] : ['Off shift', 'neutral']) : t === 'Leave' ? ['On leave', 'warn'] : t === 'OD' ? ['Court duty', 'info'] : x.shift === curShift ? ['Absent', 'bad'] : ['Absent · relief booked', 'warn']; return V.ui.badge(l, tone, { dot: false }); } },
        { key: 'ver', label: 'Police', render: (x) => V.ui.badge(x.g.verification, x.g.verification === 'Verified' ? 'good' : 'warn') },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'phone', tip: 'Call', attrs: 'data-ract="call"' })}${V.ui.btn('Move post', { kind: 'soft', size: 'xs', attrs: 'data-ract="move"' })}</div>` },
      ],
      actions: {
        call: (x) => { V.log(`Called guard ${x.g.name}`, { module: ID, schoolId: x.g.schoolId }); V.toast(`Calling **${x.g.name}** on the guard radio…`, { tone: 'good' }); },
        move: (x, el) => V.ui.menu(el, [{ header: `Move ${plain(x.g.name)} to` }, ...postsOf(x.g.schoolId).filter((p) => p !== x.post).map((p) => ({ label: p, icon: 'pin', run: () => { V.kv('secPosts', () => ({}))[x.g.id] = p; V.save(); V.log(`${x.g.name} moved from ${x.post} to ${p}`, { module: ID, schoolId: x.g.schoolId }); V.toast(`${plain(x.g.name)} moved to ${p}`, { tone: 'good' }); V.refresh(); } }))]),
      },
      onRow: (x) => V.openStaff(x.g.id),
    });
    V.bind(root, { 'gu-chase': (el) => { const g = V.db.get('staff', el.dataset.id); V.kv('secVerChase', () => ({}))[el.dataset.id] = NOW(); V.save(); V.log(`Police verification chased with agency for ${g ? g.name : 'guard'}`, { module: ID, schoolId: g && g.schoolId }); V.toast(`Agency asked to submit ${g ? plain(g.name) : 'the guard'}'s verification within 7 days`, { tone: 'good' }); V.refresh(); }, 'gu-scan': (el) => { const [sid, name] = el.dataset.id.split('|'); const st = V.kv('secPatrol', () => ({})); (st[sid] = st[sid] || {})[name] = NOW(); V.save(); V.log(`Patrol QR scan logged at ${name} (${short(sid)})`, { module: ID, schoolId: sid }); V.toast(`Scan logged at ${name}`, { tone: 'good' }); V.refresh(); } });
  }

  /* ------------------------------------------------------------ intents */
  V.ai.intent({
    id: 'security-visitors', priority: 76,
    match: (t) => (((/\b(visitors?|guests?|visiting)\b/.test(t) && /\b(how many|count|on campus|inside|in campus|right now|currently|kitne|list|who|abhi)\b/.test(t)) || /\b(who is|who's|whos|anyone|kaun)\b.*\b(on campus|inside|in campus|at the gate|andar)\b/.test(t)) && !/\b(check ?out|sign ?out|students?|staff|teachers?|absent|present)\b/.test(t) ? true : null),
    run: () => {
      const l = V.sortBy(V.db.scope('visitors', (v) => onCampus(v) && isToday(v.inAt)), (v) => v.inAt);
      const o = l.filter((v) => overBy(v) > 0);
      if (!l.length) { const d = V.db.scope('visitors', (v) => isToday(v.inAt)); return { text: `**No visitors** on campus ${where()} right now${d.length ? ` — all ${d.length} of today's visits were checked out, the last at ${V.fmt.time(Math.max(...d.map((v) => v.outAt || v.inAt)))}` : ''}.`, hi: `अभी कैंपस में कोई आगंतुक नहीं है${d.length ? `; आज के सभी ${d.length} आगंतुक चेक-आउट हो चुके हैं` : ''}।`, actions: [{ label: 'Open gate register', icon: 'door', go: 'security' }] }; }
      return {
        text: `**${l.length} visitor${l.length === 1 ? '' : 's'}** on campus ${where()} right now${l.length ? ` — ${Object.entries(V.countBy(l, (v) => v.purpose)).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ')}` : ''}.${o.length ? ` **${o.length}** overstaying: ${o.map((v) => `${v.name} (${dur(stay(v))})`).join(', ')}.` : ' Nobody is past their time limit.'}`,
        hi: `अभी कैंपस में **${l.length} आगंतुक** हैं${o.length ? `; ${o.length} तय समय से ज़्यादा रुके हैं` : ''}।`,
        list: l.slice(0, 6).map((v) => ({ title: v.name, sub: `${v.purpose} · in ${V.fmt.time(v.inAt)} · ${v.meet || ''}${V.isGroup() ? ' · ' + short(v.schoolId) : ''}`, icon: P_ICON[v.purpose] || 'user', tone: overBy(v) > 0 ? 'warn' : 'neutral' })),
        actions: [...(o.length ? [{ label: `Check out ${o.length} overstay${o.length > 1 ? 's' : ''}`, icon: 'log-out', run: () => { o.forEach((v) => checkOut(v, true)); V.toast(`${o.length} visitors checked out`, { tone: 'good' }); if (V.router.current && V.router.current.id === ID) V.refresh(); } }] : []), { label: 'Open gate register', icon: 'door', go: 'security' }],
      };
    },
  });
  V.ai.intent({
    id: 'security-checkout', priority: 77,
    match: (t) => {
      if (!/\b(check ?out|sign ?out|checkout|exit karo|bahar)\b/.test(t)) return null;
      const toks = t.split(/\s+/).filter((w) => w.length > 2);
      let best = null, sc = 0;
      V.db.scope('visitors', onCampus).forEach((v) => { const n = v.name.toLowerCase().split(' '); const s = n.filter((w) => toks.includes(w)).length; if (s > sc) { sc = s; best = v; } });
      if (best && sc >= 1) return { id: best.id };
      // already gone today: say so instead of falling through to "I couldn't map that"
      V.db.scope('visitors', (v) => !onCampus(v) && isToday(v.inAt)).forEach((v) => { const n = v.name.toLowerCase().split(' '); const s = n.filter((w) => toks.includes(w)).length; if (s >= 2 && s > sc) { sc = s; best = v; } });
      return best ? { id: best.id, gone: true } : null;
    },
    run: (a) => {
      const v = V.db.get('visitors', a.id); if (!v) return { text: 'That visitor is no longer on campus.', hi: 'यह आगंतुक अब कैंपस में नहीं है।' };
      if (a.gone || !onCampus(v)) return { text: `**${String(v.name)}** already left${V.isGroup() ? ' ' + short(v.schoolId) : ''} at **${V.fmt.time(v.outAt || v.inAt)}** (badge ${String(v.badge)} returned), so there is nothing to check out.`, hi: `**${v.name}** ${V.fmt.time(v.outAt || v.inAt)} बजे जा चुके हैं।`, actions: [{ label: 'Open gate register', icon: 'door', go: 'security' }] };
      checkOut(v, true); if (V.router.current && V.router.current.id === ID) V.refresh();
      return { text: `Checked out **${v.name}** (${v.purpose.toLowerCase()}, badge ${v.badge}) after **${dur(stay(v))}**${V.isGroup() ? ' at ' + short(v.schoolId) : ''}. Badge marked returned; ${v.meet ? 'host informed.' : ''}`, hi: `**${v.name}** को चेक-आउट कर दिया गया — ${dur(stay(v))} कैंपस में रहे।`, actions: [{ label: 'Open gate register', icon: 'door', go: 'security' }] };
    },
  });
  V.ai.intent({
    id: 'security-drill', priority: 78,
    match: (t) => { if (!/\bdrill\b/.test(t) || !/\b(start|trigger|run|begin|conduct|initiate|shuru|karo|kar do)\b/.test(t)) return null; const m = t.match(/\b(fire|earthquake|lockdown|evacuation)\b/); const sc = V.schools().find((x) => t.includes(x.short.toLowerCase()) || t.includes(x.city.toLowerCase())); return { type: m ? m[1] : 'fire', sid: sc ? sc.id : V.activeSchoolId() }; },
    run: (a) => { const sc = V.schoolOf(a.sid) || {}; const art = /^[aeiou]/.test(a.type) ? 'an' : 'a'; return { text: `Starting ${art} **${a.type} drill** at **${sc.short}** — opening the drill console with a live timer and class-by-class headcount. Alarms and the PA go out to every block.`, hi: `${sc.short} में **${({ fire: 'फायर', earthquake: 'भूकंप', lockdown: 'लॉकडाउन', evacuation: 'निकासी' })[a.type]} ड्रिल** शुरू की जा रही है — ड्रिल कंसोल खुल रहा है।`, go: `security/drills?start=${a.type}&sid=${a.sid}` }; },
  });

  /* --------------------------------------------------------- live events */
  (V.live = V.live || []).push(() => {
    const sc = V.schools()[Math.floor(Math.random() * V.schools().length)]; if (!sc) return null;
    const x = Math.random(); const hr = new Date().getHours(); const open = hr >= 7 && hr < 18;
    if (x < 0.5 && open) {
      const p = Math.random() < 0.5 ? 'Delivery' : 'Vendor'; const r = V.seeded(NOW() % 1e6);
      const v = V.db.add('visitors', { schoolId: sc.id, name: mkName(r, 'M'), phone: '98' + r.digits(8), purpose: p, meet: p === 'Delivery' ? 'Reception' : 'Accounts office', studentId: null, company: p === 'Delivery' ? r.pick(COURIERS) : r.pick(VENDORS), idType: 'Aadhaar', idNo: '•••• •••• ' + r.digits(4), badge: `${sc.code}-V${101 + V.db.where('visitors', (y) => y.schoolId === sc.id).length}`, inAt: NOW(), outAt: null, status: 'On campus', preApproved: false, vehicle: null });
      const mine = V.db.where('visitors', (y) => y.schoolId === sc.id && !onCampus(y)); if (mine.length > 40) V.db.remove('visitors', V.sortBy(mine, (y) => y.inAt)[0].id);
      return { title: `${p} at ${sc.short} gate`, text: `${v.name} · ${v.company} · screened, no watchlist match · badge ${v.badge}`, tone: 'info', icon: 'door', schoolId: sc.id, href: 'security' };
    }
    const cams = camsOf(sc.id).filter((c) => c.online); const type = !open ? (Math.random() < 0.5 ? 'Perimeter breach' : 'Loitering') : Math.random() < 0.5 ? 'Crowding at gate' : Math.random() < 0.6 ? 'Unattended bag' : 'Loitering';
    const pool = cams.filter((c) => DET[type].cats.includes(c.cat)); const cam = pool[Math.floor(Math.random() * pool.length)] || cams[0]; if (!cam) return null;
    V.db.add('cctvEvents', { schoolId: sc.id, type, cam: cam.id, camName: cam.name, area: cam.area, at: NOW(), conf: +(0.8 + Math.random() * 0.17).toFixed(2), status: 'New', note: '' });
    const old = V.db.where('cctvEvents', (e) => e.schoolId === sc.id && e.status === 'Resolved'); if (old.length > 8) V.db.remove('cctvEvents', V.sortBy(old, (e) => e.at)[0].id);
    return { title: `CCTV: ${type.toLowerCase()} · ${sc.short}`, text: `${cam.name} · AI confidence ${Math.round((0.8 + Math.random() * 0.15) * 100)}% — tap to view and dispatch a guard`, tone: 'warn', icon: 'video', schoolId: sc.id, href: 'security/cctv' };
  });

  /* ---------------------------------------------------------------- CSS */
  V.css('campus-kit', `
    .cx-tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border-radius:7px;font-size:11px;font-weight:600;background:var(--panel-2);color:var(--ink-3)}
    .cx-tag.on{background:var(--good-soft);color:var(--good)} .cx-tag.off{background:var(--bad-soft);color:var(--bad);text-decoration:line-through}
    .cx-code{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:700;flex:none}
    .cx-auto .t small.cx-am{color:var(--ink-2);margin-top:2px} .cx-auto.off{opacity:.62}
  `);
  V.css('security', `
    .sec-scroll{max-height:300px;overflow-y:auto}
    .sec-drb .ico,.sec-sosb .ico,.sec-detbar .ico,.sec-sstep .ico{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none}
    .sec-pur{display:inline-flex;align-items:center;gap:6px;color:var(--ink-2);white-space:nowrap}
    .sec-scr{display:flex;flex-direction:column;gap:8px}
    .sec-step{display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border-radius:12px;background:var(--panel-2)}
    .sec-step b{display:block;font-size:13.5px;font-weight:600} .sec-step small{color:var(--ink-3);font-size:12.5px}
    .sec-step .ss-i{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--panel-3);color:var(--ink-3);flex:none}
    .sec-step:not(.good):not(.bad):not(.warn):not(.info) .ss-i .ic{animation:spin 1s linear infinite}
    .sec-step.good .ss-i{background:var(--good-soft);color:var(--good)} .sec-step.bad .ss-i{background:var(--bad-soft);color:var(--bad)} .sec-step.warn .ss-i{background:var(--warn-soft);color:var(--warn)} .sec-step.info .ss-i{background:var(--info-soft);color:var(--info)}
    .sec-deny{padding:14px 16px;border-radius:14px;background:var(--bad-soft);color:var(--ink)} .sec-deny b{display:flex;gap:6px;align-items:center;color:var(--bad);font-size:14px} .sec-deny p{margin:6px 0 10px;font-size:13px}
    .sec-ok{display:flex;flex-direction:column;gap:12px}
    .sec-badge{width:300px;border:1.5px solid var(--line-2);border-radius:14px;padding:14px;font-size:12px;background:var(--panel);color:var(--ink-2)}
    .sec-badge .sb-h b{display:block;font-size:13px;color:var(--ink)} .sec-badge .sb-t{margin:10px 0;padding:6px;text-align:center;background:var(--ink);color:var(--panel);font-weight:700;letter-spacing:.2em;border-radius:6px}
    .sec-badge .sb-b{display:flex;gap:10px} .sec-badge .sb-ph{width:64px;height:76px;border-radius:8px;background:var(--panel-3);display:grid;place-items:center;font-size:20px;font-weight:700;color:var(--ink-3);flex:none}
    .sec-badge .sb-n{font-size:15px;color:var(--ink)} .sec-badge .sb-f{display:flex;gap:10px;align-items:center;margin-top:10px} .sec-badge .sb-f small{display:block;color:var(--ink-3)}
    .sec-res{display:flex;flex-wrap:wrap;gap:6px}
    .sec-gc-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .sec-glist{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:12px}
    .sec-g{display:flex;gap:12px;align-items:center;padding:12px;border-radius:14px;background:var(--panel-2)}
    .sec-g b{display:block;font-size:13.5px;font-weight:600} .sec-g small{color:var(--ink-3);font-size:12px}
    .sec-ph{width:52px;height:60px;border-radius:10px;background:var(--panel-3);display:grid;place-items:center;font-weight:700;color:var(--ink-2);flex:none}
    .sec-ph.none{color:var(--ink-4);border:1.5px dashed var(--line-2);background:transparent}
    .sec-gs{display:flex;gap:4px}
    .sec-otp{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:18px}
    .sec-gcard{display:flex;gap:12px;align-items:center} .sec-gcard b{display:block;font-size:15px} .sec-gcard small{color:var(--ink-3)}
    .sec-otp-steps{margin:14px 0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-3)} .sec-otp-steps li.on{color:var(--ink)}
    .sec-phone{border-radius:24px;border:6px solid var(--panel-3);padding:14px 12px;min-height:220px;background:var(--panel-2)} .sec-phone > small{display:block;text-align:center;color:var(--ink-3);margin-bottom:10px}
    .sec-sms{background:var(--panel);border-radius:14px;padding:10px 12px;font-size:12.5px} .sec-sms p{margin:4px 0} .sec-sms small{color:var(--ink-3)}
    .sec-wallp{--vms-bg:#0f1318;--vms-floor:#1b222b;--vms-line:#2e3744;--vms-fig:#97a3b5;--vms-fig2:#c3ccd9;--vms-alert:#ff5b4f;--vms-grass:#141b17;--vms-smoke:#c9ced6;--vms-ink:#e7ebf0;--vms-ink2:#94a0b2;--vms-panel:#0a0c10;background:var(--vms-panel);color:var(--vms-ink);overflow:hidden}
    .sec-wall.big{--vms-bg:#0f1318;--vms-floor:#1b222b;--vms-line:#2e3744;--vms-fig:#97a3b5;--vms-fig2:#c3ccd9;--vms-alert:#ff5b4f;--vms-grass:#141b17;--vms-smoke:#c9ced6;--vms-ink:#e7ebf0;--vms-ink2:#94a0b2;border-radius:14px;overflow:hidden}
    .sec-wbar{display:flex;align-items:center;gap:10px;padding:12px 14px 8px;flex-wrap:wrap}
    .sec-wbar .seg{background:rgba(255,255,255,.06)} .sec-wbar .seg button{color:var(--vms-ink2)} .sec-wbar .seg button.on{background:rgba(255,255,255,.14);color:var(--vms-ink)}
    .sec-wt{font-size:14px;font-weight:620} .sec-cyc small{color:var(--vms-ink2);font-size:12px}
    .sec-zones{display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 10px} .sec-zones .chip{background:rgba(255,255,255,.06);color:var(--vms-ink2);border-color:transparent} .sec-zones .chip.on{background:rgba(255,255,255,.16);color:var(--vms-ink)} .sec-zones .chip b{color:var(--vms-alert);margin-left:4px}
    .sec-wall{display:grid;grid-template-columns:repeat(var(--n,3),minmax(0,1fr));gap:3px;padding:0 3px}
    .sec-tile{position:relative;aspect-ratio:16/9;overflow:hidden;cursor:pointer;background:var(--vms-bg);border-radius:4px}
    .sec-tile canvas{display:block;width:100%;height:100%}
    .sec-tile.det{box-shadow:inset 0 0 0 2px var(--vms-alert)}
    .sec-ov{position:absolute;z-index:1;font-size:11px;color:var(--vms-ink);display:flex;align-items:center;gap:5px;pointer-events:none;text-shadow:0 1px 2px rgba(0,0,0,.7)}
    .sec-ov.tl{left:8px;top:6px;flex-direction:column;align-items:flex-start;gap:0} .sec-ov.tl b{font-weight:600;font-size:11.5px} .sec-ov.tl small{color:var(--vms-ink2);font-size:10px}
    .sec-ov.tr{right:8px;top:7px;font-variant-numeric:tabular-nums} .sec-ov .rec{width:7px;height:7px;border-radius:50%;background:var(--vms-alert);animation:pulse 1.6s infinite}
    .sec-ov.bl{left:8px;bottom:7px} .sec-ov.det{background:var(--vms-alert);color:#fff;padding:2px 7px;border-radius:6px;font-weight:600;text-shadow:none}
    .sec-nosig{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--vms-ink2);font-size:11.5px}
    .sec-wfoot{display:flex;align-items:center;justify-content:space-between;padding:8px 14px 12px;font-size:12px;color:var(--vms-ink2)} .sec-wfoot .btn{color:var(--vms-ink)}
    .sec-wall.big .sec-tile{border-radius:0} .sec-wall.big .sec-ov{font-size:13px} .sec-wall.big .sec-ov.tl b{font-size:14px}
    .sec-detbar{display:flex;align-items:center;gap:12px;padding:12px;border-radius:14px;background:var(--panel-2)} .sec-detbar b{display:block;font-size:13.5px} .sec-detbar small{color:var(--ink-3)}
    .sec-det.new{background:color-mix(in srgb,var(--bad-soft) 45%,transparent);box-shadow:inset 3px 0 0 var(--bad)}
    .sec-cmp{display:flex;flex-direction:column;gap:9px} .sec-cr{display:grid;grid-template-columns:minmax(0,1fr) 120px 52px;gap:12px;align-items:center;font-size:13px} .sec-cr b{text-align:right;font-weight:600}
    .sec-rst{display:inline-flex;align-items:center;gap:5px;color:var(--bad);font-weight:560}
    .sec-lock{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:30px 16px;color:var(--ink-3)} .sec-lock b{color:var(--ink);font-size:15px} .sec-lock p{max-width:340px;font-size:13px;margin:0 0 8px}
    .sec-drs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .sec-drb{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px;border-radius:14px;background:var(--panel-2);text-align:left;transition:background .15s,transform .15s}
    .sec-drb:hover{background:var(--panel-3);transform:translateY(-1px)} .sec-drb b{font-size:14px;font-weight:620} .sec-drb small{color:var(--ink-3);font-size:12px}
    .sec-sosb{display:flex;flex-wrap:wrap;align-items:center;gap:12px 14px;padding:14px 16px;border-radius:14px;background:var(--panel-2)} .sec-sosb > div{flex:1 1 200px;min-width:0} .sec-sosb > .btn{margin-left:50px} .sec-sosb b{display:block;font-size:14px} .sec-sosb small{display:block;color:var(--ink-3);font-size:12.5px;margin-top:2px}
    .sec-detp{display:flex;flex-direction:column} .sec-detp .panel-b{flex:1 1 auto;contain:size;overflow-y:auto;min-height:380px} .sec-detl{max-height:none}
    .sec-2l{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .sec-hist{border-top:1px solid var(--line);padding-top:12px} .sec-lbl{display:block;color:var(--ink-3);font-size:12px;font-weight:560;margin-bottom:6px}
    .sec-hr{display:grid;grid-template-columns:64px 52px minmax(0,1fr) auto;gap:10px;align-items:center;font-size:13px;padding:5px 0;color:var(--ink-2)} .sec-hr + .sec-hr{border-top:1px dashed var(--line)}
    .sec-dc-top{display:flex;align-items:flex-end;gap:28px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--line)}
    .sec-dc-top small{display:block;color:var(--ink-3);font-size:12px} .sec-dc-top b{font-size:26px;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .sec-clock{font-size:40px!important} .sec-dst.warn{color:var(--warn)} .sec-dst.good{color:var(--good)}
    .sec-dc-grid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:18px;margin-top:14px}
    .sec-aps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px} .sec-ap{padding:10px;border-radius:12px;background:var(--panel-2)} .sec-ap b{display:block;font-size:12.5px;font-weight:600;margin-bottom:8px} .sec-ap small{display:block;margin-top:6px;color:var(--ink-3);font-size:12px;font-variant-numeric:tabular-nums}
    .sec-cls{display:flex;flex-wrap:wrap;gap:5px} .sec-cl{padding:3px 8px;border-radius:7px;font-size:11.5px;font-weight:600;background:var(--panel-2);color:var(--ink-3);transition:background .3s,color .3s}
    .sec-cl.ok{background:var(--good-soft);color:var(--good)} .sec-cl.miss{background:var(--bad-soft);color:var(--bad)}
    .sec-mi{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:var(--bad-soft);color:var(--bad);font-size:13px;margin-top:6px} .sec-mi span{flex:1;color:var(--ink)}
    .sec-dlog{max-height:340px;overflow-y:auto;font-size:12.5px;display:flex;flex-direction:column;gap:6px} .sec-dlog div{display:flex;gap:8px;color:var(--ink-2)} .sec-dlog em{font-style:normal;color:var(--ink-3);min-width:34px}
    .sec-debrief{padding:14px 16px;border-radius:14px;background:var(--ai-soft)} .sec-debrief b{display:inline-flex;gap:6px;align-items:center} .sec-debrief p{margin:6px 0 0;font-size:13.5px;line-height:1.55}
    .sec-sos{display:flex;flex-direction:column;gap:8px} .sec-sstep{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--panel-2);opacity:.45;transition:opacity .3s}
    .sec-sstep.on{opacity:1} .sec-sstep b{display:block;font-size:13.5px;font-weight:580} .sec-sstep small{color:var(--ink-3);font-size:12px}
    @media (max-width:1100px){.sec-otp,.sec-dc-grid{grid-template-columns:1fr}.sec-aps{grid-template-columns:1fr 1fr}}
  `);

  V.register({
    id: ID, title: 'Security & gate', group: 'campus', order: 2, icon: 'shield',
    aliases: ['security', 'gate', 'visitors', 'visitor', 'cctv', 'camera', 'incidents', 'drill', 'fire drill', 'guards', 'pickup', 'gate pass'],
    badge: () => { const now = NOW(); let n = 0; V.db.scope('visitors', (v) => v.status === 'On campus').forEach((v) => { if ((now - v.inAt) / 60000 > (LIMIT[v.purpose] || 60)) n++; }); n += V.db.scope('cctvEvents', (e) => e.status === 'New').length; return n || null; },
    seed, render,
    search: (q) => {
      const ql = q.toLowerCase();
      const vs = V.db.scope('visitors', (v) => isToday(v.inAt) && (v.name.toLowerCase().includes(ql) || (v.company || '').toLowerCase().includes(ql) || v.badge.toLowerCase().includes(ql))).slice(0, 3).map((v) => ({ title: v.name, sub: `Visitor · ${v.purpose} · ${v.status}${V.isGroup() ? ' · ' + short(v.schoolId) : ''}`, icon: 'door', run: () => { V.go('security'); setTimeout(() => visitorDrawer(v), 300); } }));
      const is = V.db.scope('incidents', (i) => i.no.toLowerCase().includes(ql) || (!i.restricted && i.type.toLowerCase().includes(ql))).slice(0, 2).map((i) => ({ title: i.no, sub: `${i.restricted ? 'Restricted case' : i.type} · ${i.status}`, icon: 'alert', run: () => { V.go('security/incidents'); setTimeout(() => incDrawer(i), 300); } }));
      return vs.concat(is);
    },
    quick: [
      { label: 'Check in a visitor', icon: 'user-plus', run: () => checkInForm() },
      { label: 'Issue a gate pass', icon: 'door', run: () => gatePassForm() },
      { label: 'Report an incident', icon: 'alert', run: () => incidentForm() },
      { label: 'Start a fire drill', icon: 'siren', run: () => V.go('security/drills?start=fire') },
    ],
  });
})();

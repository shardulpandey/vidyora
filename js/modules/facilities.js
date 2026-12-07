/* Facilities & estate — helpdesk with AI triage (categorise, assign, de-duplicate) on a Kanban, plant assets and
   statutory certificates (read from compliance), utilities with anomaly detection, housekeeping rounds by QR,
   and room / ground / bus bookings with a clash check. Premises are modelled as blocks → floors → rooms. */
(function () {
  'use strict';
  const V = window.V;
  const ID = 'facilities';
  // records live on the demo clock (V.nowAt = demo day + real time) so V.fmt.rel, V.at and 'today' agree on a Sunday too
  const NOW = () => { const n = Date.now(); return n - Math.round((n - V.nowAt().getTime()) / 864e5) * 864e5; };
  const SEED_V = 4;

  /* ------------------------------------------------------------ constants */
  const CATS = ['Electrical', 'Plumbing', 'Carpentry', 'AC', 'IT', 'Civil', 'Housekeeping'];
  const CAT_ICON = { Electrical: 'zap', Plumbing: 'droplet', Carpentry: 'wrench', AC: 'thermo', IT: 'cpu', Civil: 'building', Housekeeping: 'leaf' };
  const KW = [
    ['AC', /\b(ac|a c|air ?con\w*|cooling|split|compressor)\b/],
    ['IT', /\b(projector|smart ?board|wi ?fi|wifi|internet|network|computer|laptop|printer|cctv|camera|speaker|mic|pa system)\b/],
    ['Housekeeping', /\b(dirty|clean\w*|smell\w*|stink\w*|garbage|dustbin|bins?|soap|tissue|cobwebs?|spill\w*|mop\w*|ganda|kachra|sweep\w*)\b/],
    ['Plumbing', /\b(tap|taps|leak\w*|water|flush|pipe|drain|chok\w*|blocked|cistern|nal|paani|overflow\w*|cooler|geyser|basin|urinal)\b/],
    ['Electrical', /\b(fan|fans|light|lights|tube ?light|bulb|switch\w*|socket|plug|power|mcb|trip\w*|wiring|wire|spark\w*|short circuit|bijli|pankha|inverter|ups)\b/],
    ['Carpentry', /\b(desk|desks|bench\w*|chair\w*|door|window|cupboard|almirah|hinge|lock|handle|shelf|drawer|table|notice ?board)\b/],
    ['Civil', /\b(crack\w*|plaster|seepage|ceiling|tiles?|paint\w*|wall|roof|damp\w*|floor)\b/],
  ];
  const PRI = ['P1', 'P2', 'P3', 'P4'];
  const SLA = { P1: 4, P2: 8, P3: 24, P4: 72 };
  const PRI_LABEL = { P1: 'P1 · Safety risk', P2: 'P2 · Class affected', P3: 'P3 · Routine', P4: 'P4 · Cosmetic' };
  const PRI_TONE = { P1: 'bad', P2: 'warn', P3: 'info', P4: 'neutral' };
  const STAGES = ['Open', 'Assigned', 'In progress', 'On hold', 'Resolved'];
  const TPL = {
    Electrical: [['Ceiling fan not working', 'P2'], ['Tube light flickering', 'P3'], ['Switchboard sparking', 'P1'], ['MCB keeps tripping', 'P2'], ['Corridor lights not working', 'P3'], ['Socket loose near teacher desk', 'P3']],
    Plumbing: [['Tap leaking', 'P3'], ['Flush not working', 'P2'], ['No water in the taps', 'P2'], ['Drain choked', 'P2'], ['Water cooler leaking', 'P3'], ['Pipe burst near overhead tank', 'P1']],
    Carpentry: [['Desk hinge broken', 'P3'], ['Door lock jammed', 'P3'], ['Bench wobbling', 'P4'], ['Cupboard shutter loose', 'P4'], ['Window latch broken', 'P3']],
    AC: [['AC not cooling', 'P2'], ['AC dripping water', 'P3'], ['AC making loud noise', 'P3']],
    IT: [['Smart board not responding', 'P2'], ['Wi-Fi down on the floor', 'P2'], ['Printer jammed', 'P3'], ['Projector shows no display', 'P2'], ['Computer not booting', 'P3']],
    Civil: [['Seepage on ceiling', 'P3'], ['Cracked floor tile', 'P3'], ['Plaster falling from wall', 'P2'], ['Paint peeling in corridor', 'P4']],
    Housekeeping: [['Washroom not cleaned since morning', 'P2'], ['Dustbin overflowing', 'P3'], ['Soap dispensers empty', 'P3'], ['Cobwebs in corridor', 'P4'], ['Spill in canteen', 'P2']],
  };
  const LOC_KIND = { Electrical: 'room', Carpentry: 'room', AC: 'lab', IT: 'room', Civil: 'any', Plumbing: 'wash', Housekeeping: 'wash' };
  const VENDOR = { Plumbing: 'Jaldhara Plumbing Works', Carpentry: 'Shilpkar Furniture Works', AC: 'Thandak HVAC Services' };
  const TECH_FIRST = ['Ramesh', 'Sunil', 'Pappu', 'Rajkumar', 'Harish', 'Mukesh', 'Satish', 'Dinesh'];
  const FLOORS = ['Ground floor', '1st floor', '2nd floor', '3rd floor'];
  const CERT_KEYS = [['B6', 'Fire NOC', 'flame'], ['S2', 'Lift licence', 'layers'], ['B5', 'Building stability', 'building'], ['B8', 'Water test', 'droplet'], ['S1', 'Electrical safety audit', 'zap'], ['S3', 'Extinguisher refill', 'shield']];
  const NAMED = [
    [/\blibrary\b/, 'Library', 'A', 1], [/\bauditorium\b/, 'Auditorium', 'ADM', 0], [/\bcanteen|cafeteria\b/, 'Canteen', 'ADM', 0], [/\bstaff ?room\b/, 'Staff room', 'ADM', 1],
    [/\bprincipal\w*\s*(office|room|cabin)\b/, "Principal's office", 'ADM', 0], [/\b(admin|accounts|reception)\b/, 'Admin office', 'ADM', 0], [/\bcomputer lab\b/, 'Computer lab 1', 'A', 2],
    [/\bphysics lab\b/, 'Physics lab', 'A', 2], [/\bchemistry lab\b/, 'Chemistry lab', 'A', 2], [/\bbiology lab\b/, 'Biology lab', 'A', 2], [/\b(sports|gym|basketball|court)\b/, 'Sports complex', 'S', 0],
    [/\binfirmary|sick ?bay\b/, 'Infirmary', 'ADM', 0], [/\bmusic room\b/, 'Music room', 'ADM', 1], [/\bhostel\b/, 'Hostel common room', 'H', 0], [/\bcorridor\b/, 'Corridor', null, 1],
  ];

  /* -------------------------------------------------------------- helpers */
  const short = (sid) => (V.schoolOf(sid) || {}).short || '';
  const code = (sid) => (V.schoolOf(sid) || {}).code || 'X';
  const where = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const plain = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+/, '');
  const hrs = (ms) => ms / 3600e3;
  const catLow = (c) => (/^(IT|AC)$/.test(c) ? c : String(c).toLowerCase());
  const nextOpen = (iso) => (V.parseISO(iso).getDay() === 0 ? V.iso(V.addDays(V.parseISO(iso), 1)) : iso);
  const dur = (ms) => { const m = Math.round(Math.abs(ms) / 60000); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${Math.round(m / 1440)} days`; };
  const later = () => setTimeout(() => { if (V.router.current && V.router.current.id === ID) V.refresh(); }, 1100);
  const daysTo = (iso) => (iso ? V.daysBetween(V.today, V.parseISO(iso)) : null);
  const expBadge = (left) => (left == null ? V.ui.badge('Missing', 'bad', { dot: false }) : left < 0 ? V.ui.badge(`Expired ${-left} d ago`, 'bad', { dot: false }) : left <= 30 ? V.ui.badge(`${left} days left`, 'bad', { dot: false }) : left <= 60 ? V.ui.badge(`${left} days left`, 'warn', { dot: false }) : V.ui.badge(`${left} days left`, 'good', { dot: false }));
  const kids = {}; const studentsOf = (sid) => kids[sid] || (kids[sid] = V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active').length) || 1;
  const dueAt = (t) => t.at + (t.slaHrs || SLA[t.priority]) * 3600e3;
  const isOpen = (t) => t.status !== 'Resolved';
  const breached = (t) => isOpen(t) && NOW() > dueAt(t);
  const slaMet = (t) => !isOpen(t) && t.resolvedAt <= dueAt(t);
  const durS = (ms) => { const m = Math.round(Math.abs(ms) / 60000); return m < 180 ? dur(ms) : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };
  const slaTxt = (t) => { if (!isOpen(t)) return `Fixed in ${durS(t.resolvedAt - t.at)}${slaMet(t) ? '' : ' · SLA missed'}`; const l = dueAt(t) - NOW(); return l >= 0 ? `${durS(l)} left` : `${durS(l)} over SLA`; };
  const slaTone = (t) => (!isOpen(t) ? (slaMet(t) ? 'good' : 'warn') : breached(t) ? 'bad' : dueAt(t) - NOW() < 2 * 3600e3 ? 'warn' : 'neutral');

  /* ------------------------------------------------------------- premises */
  const BL = {};
  function blocksOf(sid) {
    if (BL[sid]) return BL[sid];
    const sc = V.schoolOf(sid) || { grades: V.GRADES, sections: 2 };
    let b;
    if (sid === 'lko') b = [{ id: 'A', name: 'Block A · Primary', grades: ['1', '2', '3', '4', '5'] }, { id: 'B', name: 'Block B · Pre-primary', grades: ['Nursery', 'LKG', 'UKG'] }, { id: 'ADM', name: 'Admin & activity block', grades: [] }];
    else if (sc.boarding) b = [{ id: 'A', name: 'Block A · Senior', grades: ['9', '10', '11', '12'] }, { id: 'B', name: 'Block B · Middle', grades: ['4', '5', '6', '7', '8'] }, { id: 'ADM', name: 'Admin & auditorium', grades: [] }, { id: 'H', name: 'Hostels', grades: [] }, { id: 'S', name: 'Sports complex', grades: [] }];
    else b = [{ id: 'A', name: 'Block A · Senior', grades: ['9', '10', '11', '12'] }, { id: 'B', name: 'Block B · Middle', grades: ['6', '7', '8'] }, { id: 'C', name: 'Block C · Junior', grades: ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5'] }, { id: 'ADM', name: 'Admin & auditorium', grades: [] }, { id: 'S', name: 'Sports complex', grades: [] }];
    b.forEach((x) => { x.sections = sc.sections; });
    return (BL[sid] = b);
  }
  const blockName = (sid, id) => ((blocksOf(sid).find((b) => b.id === id) || {}).name || (id ? `Block ${id}` : 'Campus')).split(' · ')[0];
  function roomOfClass(sid, grade, section) {
    const b = blocksOf(sid).find((x) => x.grades.includes(grade)) || blocksOf(sid)[0];
    const gi = Math.max(0, b.grades.indexOf(grade)); const floor = Math.min(3, Math.floor((gi * 4) / Math.max(1, b.grades.length)));
    const sec = 'ABCDE'.indexOf(section || 'A');
    return { label: `Class ${V.fmt.cls(grade, section || 'A')}`, block: b.id, floor, room: `${b.id}-${floor}${String(gi * (b.sections || 2) + sec + 1).padStart(2, '0')}` };
  }
  function locOf(text, sid) {
    const raw = String(text || ''); const t = V.ai.norm(raw);
    const blockM = t.match(/\bblock\s*([a-d])\b/); const floorM = t.match(/\b(ground|first|second|third|1st|2nd|3rd|1|2|3)\s*floor\b/);
    const fl = floorM ? { ground: 0, first: 1, '1st': 1, 1: 1, second: 2, '2nd': 2, 2: 2, third: 3, '3rd': 3, 3: 3 }[floorM[1]] : null;
    const wash = t.match(/\b(boys|girls|staff)?\s*(washroom|toilet|bathroom|loo)s?\b/);
    if (wash) { const bl = blockM ? blockM[1].toUpperCase() : 'A'; const f = fl != null ? fl : 0; return { label: `${wash[1] ? wash[1][0].toUpperCase() + wash[1].slice(1) + "' " : ''}washroom · ${blockName(sid, bl)}, ${FLOORS[f].toLowerCase()}`, block: bl, floor: f }; }
    for (const [re, label, bl, f] of NAMED) if (re.test(t)) { const b = blockM ? blockM[1].toUpperCase() : bl || 'A'; return { label: label === 'Corridor' ? `Corridor · ${blockName(sid, b)}, ${FLOORS[fl != null ? fl : f].toLowerCase()}` : label, block: b, floor: fl != null ? fl : f }; }
    const c = V.ai.parseClass(t);
    if (c && c.section) { const r = roomOfClass(sid, c.grade, c.section); return { label: `${r.label} · ${blockName(sid, r.block)}, ${FLOORS[r.floor].toLowerCase()}`, block: r.block, floor: r.floor, room: r.room }; }
    if (blockM) return { label: `${blockName(sid, blockM[1].toUpperCase())}${fl != null ? ', ' + FLOORS[fl].toLowerCase() : ''}`, block: blockM[1].toUpperCase(), floor: fl != null ? fl : 0 };
    const s = raw.trim(); return { label: s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Campus', block: null, floor: null };
  }
  function categorise(text) { const t = ' ' + V.ai.norm(text) + ' '; for (const [c, re] of KW) if (re.test(t)) return { cat: c, word: (t.match(re) || [])[0] }; return { cat: 'Civil', word: null }; }
  function prioritise(text, cat) {
    const t = V.ai.norm(text);
    if (/\b(spark\w*|short circuit|smoke|burning|exposed wire|live wire|shock|fire|stuck in (the )?lift|lift stuck|flood\w*|water ?logging|gas|collapse\w*|fallen|injur\w*|burst)\b/.test(t)) return { p: 'P1', why: 'safety risk' };
    if (/\b(paint\w*|cobwebs?|scratch\w*|cosmetic|stain\w*|graffiti|wobbl\w*)\b/.test(t)) return { p: 'P4', why: 'cosmetic, no disruption' };
    if (/\b(class|classroom|lab|exam|washroom|toilet|no water|not working|band|down|not cooling|urgent|jaldi)\b/.test(t) || cat === 'IT') return { p: 'P2', why: 'teaching or a washroom is affected' };
    return { p: 'P3', why: 'routine repair' };
  }
  function techs(sid) {
    const st = V.db.where('staff', (s) => s.schoolId === sid && ['Electrician', 'IT Administrator', 'Estate Manager', 'Housekeeping'].includes(s.role));
    const out = [];
    st.filter((s) => s.role === 'Electrician').forEach((s) => out.push({ name: s.name, staffId: s.id, cats: ['Electrical'], role: 'Electrician' }));
    st.filter((s) => s.role === 'IT Administrator').forEach((s) => out.push({ name: s.name, staffId: s.id, cats: ['IT'], role: 'IT administrator' }));
    st.filter((s) => s.role === 'Estate Manager').forEach((s) => out.push({ name: s.name, staffId: s.id, cats: ['Civil'], role: 'Estate manager' }));
    st.filter((s) => s.role === 'Housekeeping').slice(0, 2).forEach((s, i) => out.push({ name: s.name, staffId: s.id, cats: ['Housekeeping'], role: i ? 'Housekeeping' : 'Housekeeping supervisor' }));
    Object.keys(VENDOR).forEach((c, i) => out.push({ name: `${TECH_FIRST[(V.hash(sid + c) + i) % TECH_FIRST.length]} · ${VENDOR[c]}`, staffId: null, cats: [c], role: `${c === 'AC' ? 'AC technician' : c === 'Plumbing' ? 'Plumber' : 'Carpenter'} (AMC)` }));
    return out;
  }
  const loadOf = (sid, name) => V.db.where('tickets', (t) => t.schoolId === sid && t.assignee === name && isOpen(t)).length;
  function bestTech(sid, cat) { const l = techs(sid).filter((x) => x.cats.includes(cat)); if (!l.length) return null; return V.sortBy(l, (x) => loadOf(sid, x.name))[0]; }

  /* ----------------------------------------------------------------- seed */
  function seedTickets(sc) {
    const r = V.seeded(V.hash('fac-tk-' + sc.id)); const now = NOW();
    const n = { dwk: 24, ggn: 22, nda: 20, ddn: 18, lko: 12 }[sc.id] || 16;
    const teachers = V.db.where('staff', (s) => s.schoolId === sc.id && s.type === 'Teaching');
    const bl = blocksOf(sc.id).filter((b) => b.grades.length);
    const pickLoc = (kind) => {
      const b = r.pick(bl);
      if (kind === 'wash') { const f = r.int(0, 2); const g = r.pick(['Boys', 'Girls']); return { label: `${g}' washroom · ${blockName(sc.id, b.id)}, ${FLOORS[f].toLowerCase()}`, block: b.id, floor: f }; }
      if (kind === 'lab' && r.chance(0.5)) { const l = r.pick(['Computer lab 1', 'Physics lab', 'Chemistry lab', 'Library', 'Staff room']); return { label: l, block: l === 'Staff room' ? 'ADM' : 'A', floor: 2 }; }
      const g = r.pick(b.grades); const room = roomOfClass(sc.id, g, 'ABCDE'[r.int(0, (sc.sections || 2) - 1)]);
      return { label: `${room.label} · ${blockName(sc.id, room.block)}, ${FLOORS[room.floor].toLowerCase()}`, block: room.block, floor: room.floor, room: room.room };
    };
    const placeFor = (title) => {
      const b = r.pick(bl); const f = r.int(0, 2); const where = `${blockName(sc.id, b.id)}, ${FLOORS[f].toLowerCase()}`;
      if (/canteen/i.test(title)) return { label: 'Canteen · Admin block', block: 'ADM', floor: 0 };
      if (/corridor/i.test(title)) return { label: `Corridor · ${where}`, block: b.id, floor: f };
      if (/water cooler/i.test(title)) return { label: `Water cooler · ${where}`, block: b.id, floor: f };
      if (/overhead tank/i.test(title)) return { label: `Overhead tank · ${blockName(sc.id, b.id)} roof`, block: b.id, floor: 3 };
      return null;
    };
    const list = [];
    const mk = (cat, tpl, loc, ago, st, extra = {}) => {
      const pri = tpl[1]; const at = now - ago * 3600e3; const tech = bestTechSeed(cat);
      const rec = { id: `tk-${sc.id}-${list.length + 1}`, sd: 1, schoolId: sc.id, title: tpl[0], category: cat, location: loc.label, block: loc.block, floor: loc.floor, priority: pri, raisedBy: r.chance(0.7) && teachers.length ? r.pick(teachers).name : r.pick(['Student council (QR)', 'Housekeeping supervisor', 'Front office', 'Vidyora AI (sensor)']), source: r.weighted([['App', 46], ['QR', 22], ['Voice', 18], ['Helpdesk', 10], ['AI', 4]]), assignee: st === 'Open' ? null : tech && tech.name, at, slaHrs: SLA[pri], status: st };
      if (st === 'Resolved') { const fix = SLA[pri] * (r.chance(0.8) ? r.float(0.15, 0.95) : r.float(1.05, 1.5)) * 3600e3; rec.resolvedAt = Math.min(now - 600e3, at + fix); rec.note = r.pick(['Replaced faulty part', 'Fixed on first visit', 'Vendor visit, part replaced', 'Tightened and tested', 'Cleaned and re-checked']); }
      list.push(Object.assign(rec, extra)); return rec;
    };
    const techLoad = {};
    const bestTechSeed = (cat) => { const l = techs(sc.id).filter((x) => x.cats.includes(cat)); if (!l.length) return null; const t = V.sortBy(l, (x) => techLoad[x.name] || 0)[0]; techLoad[t.name] = (techLoad[t.name] || 0) + 1; return t; };
    // scripted cases so the AI has something true to say
    if (sc.id === 'dwk') {
      const room = roomOfClass('dwk', '7', 'B'); const loc = { label: `${room.label} · ${blockName('dwk', room.block)}, ${FLOORS[room.floor].toLowerCase()}`, block: room.block, floor: room.floor, room: room.room };
      mk('Electrical', ['Ceiling fan not working', 'P2'], loc, 5.2, 'Assigned', { raisedBy: 'Mrs. Neha Kapoor', source: 'Voice' });
      mk('Electrical', ['Fan very slow and making noise', 'P2'], loc, 2.1, 'Open', { raisedBy: 'Student council (QR)', source: 'QR' });
    }
    if (sc.id === 'ggn') {
      [[220, 'Resolved'], [170, 'Resolved'], [96, 'Resolved'], [30, 'In progress'], [6, 'Open']].forEach(([ago, st], i) => mk('Plumbing', [['Flush not working', 'P2'], ['Tap leaking', 'P3'], ['Flush not working', 'P2'], ['Urinal overflowing', 'P2'], ['Flush not working', 'P2']][i], { label: `${i % 2 ? 'Girls' : 'Boys'}' washroom · Block C, ${FLOORS[i % 3].toLowerCase()}`, block: 'C', floor: i % 3 }, ago, st));
    }
    if (sc.id === 'nda') mk('Electrical', ['Switchboard sparking', 'P1'], { label: 'Physics lab', block: 'A', floor: 2 }, 5.5, 'In progress');
    while (list.length < n) {
      const cat = r.weighted([['Electrical', 26], ['Plumbing', 20], ['Carpentry', 14], ['IT', 14], ['Housekeeping', 12], ['AC', 8], ['Civil', 6]]);
      const tpl = r.pick(TPL[cat]); const res = r.chance(0.7);
      const ago = res ? r.float(6, 330) : SLA[tpl[1]] * (r.chance(0.12) ? r.float(1.05, 1.5) : r.float(0.06, 0.9));
      const st = res ? 'Resolved' : r.weighted([['Open', 30], ['Assigned', 30], ['In progress', 30], ['On hold', 10]]);
      mk(cat, tpl, placeFor(tpl[0]) || pickLoc(LOC_KIND[cat]), ago, st, st === 'On hold' ? { hold: r.pick(['Waiting for spare part', 'Vendor visit booked for tomorrow', 'Needs principal approval for cost']) } : {});
    }
    V.sortBy(list, (x) => x.at).forEach((x, i) => { x.no = `${sc.code}-T-${1001 + i}`; });
    return list;
  }
  function seedPlant(sc) {
    const r = V.seeded(V.hash('fac-pl-' + sc.id)); const out = []; const sid = sc.id;
    const add = (type, name, location, vendor, cycle, extra = {}) => {
      const last = V.addDays(V.today, -r.int(8, Math.max(10, cycle - 8)));
      out.push(Object.assign({ id: `pa-${sid}-${out.length + 1}`, schoolId: sid, type, name, location, vendor, cycle, amcTill: V.iso(V.addDays(V.today, r.int(70, 330))), lastService: V.iso(last), nextService: V.iso(V.addDays(last, cycle)), health: r.int(78, 97) }, extra));
    };
    if (['dwk', 'ggn', 'ddn'].includes(sid)) { add('Lift', 'Passenger lift · 13 persons', 'Block A', 'Unnati Elevator Services', 30); if (sid !== 'ddn') add('Lift', 'Service lift · kitchen', 'Admin block', 'Unnati Elevator Services', 30); }
    add('DG set', sc.boarding ? 'DG set 250 kVA' : `DG set ${sid === 'lko' ? 62 : 125} kVA`, 'Utility yard', 'Shakti Genset Services', 90, { meter: `${r.int(380, 980)} run hours` });
    if (sid !== 'lko') add('Transformer', `${sc.boarding ? 750 : 500} kVA transformer`, 'Sub-station', 'Gridline Power Services', 180);
    add('RO plant', 'RO plant 250 LPH', 'Water point · main block', 'Neerja RO Care', 60); if (sid !== 'lko') add('RO plant', 'RO plant 250 LPH', 'Water point · junior block', 'Neerja RO Care', 60);
    blocksOf(sid).forEach((b) => add('Fire extinguishers', `ABC & CO₂ extinguishers · ${blockName(sid, b.id)}`, b.name, 'Agnirakshak Fire Services', 365, { units: r.int(8, 26) }));
    add('Fire hydrant', 'Hydrant ring main & pump', 'Campus', 'Agnirakshak Fire Services', 90);
    add('Fire alarm panel', 'Addressable fire alarm panel', 'Security room', 'Agnirakshak Fire Services', 90);
    add('AC', `Split ACs · labs & offices`, 'All blocks', 'Thandak HVAC Services', 90, { units: { dwk: 46, ggn: 52, nda: 38, ddn: 34, lko: 18 }[sid] || 30 });
    add('Solar', `Rooftop solar ${{ dwk: 120, ggn: 100, nda: 80, ddn: 150, lko: 40 }[sid] || 60} kWp`, 'Block A roof', 'Suryodaya Solar', 90);
    if (sid !== 'lko') add('STP', `Sewage treatment plant ${sc.boarding ? 80 : 50} KLD`, 'Utility yard', 'Nirmal Enviro Systems', 30);
    // scripted states
    const set = (type, patch) => { const a = out.find((x) => x.type === type); if (a) Object.assign(a, patch); };
    if (sid === 'nda') set('DG set', { lastService: V.iso(V.addDays(V.today, -99)), nextService: V.iso(V.addDays(V.today, -9)), health: 71 });
    if (sid === 'dwk') set('RO plant', { lastService: V.iso(V.addDays(V.today, -55)), nextService: V.iso(V.addDays(V.today, 5)) });
    if (sid === 'ggn') set('Lift', { amcTill: V.iso(V.addDays(V.today, 24)) });
    if (sid === 'ddn') set('DG set', { health: 64, note: 'Coolant temperature high on last two runs' });
    return out;
  }
  function seedBookings(sc) {
    const r = V.seeded(V.hash('fac-bk-' + sc.id)); const out = []; const mon = monday(0); const today = V.iso(V.today);
    const teachers = V.db.where('staff', (s) => s.schoolId === sc.id && s.type === 'Teaching');
    const g = () => r.pick(sc.grades || ['6', '7', '8', '9']);
    const PURP = {
      hall: () => r.pick(['Annual day rehearsal', `Class ${r.pick(['8', '9', '10'])} debate`, 'Parent orientation', 'Inter-house quiz', 'Guest talk · careers', 'Assembly rehearsal', 'Yoga session', 'Dance practice', 'PTM briefing', 'Music practice']),
      lab: (n) => (/computer/i.test(n) ? r.pick([`Class ${g()} IT practical`, 'Coding club', 'Online olympiad', 'Typing practice']) : r.pick([`Class ${r.pick(['11', '12'])} practical`, `Class ${r.pick(['9', '10'])} practical`, 'Science club', 'Olympiad practice'])),
      room: () => r.pick(['Department meeting', 'Vendor meeting', 'Interview panel', 'PTM briefing', 'Board review', 'Counselling session']),
      ground: () => r.pick(['Inter-house match', 'Team practice', 'House trials', 'Sports day practice', 'Inter-school fixture']),
      bus: () => r.pick(['Field trip · science centre', 'Inter-school match travel', 'Heritage walk', 'Nature trail · Class 5', 'Museum visit', 'Sports meet travel']),
    };
    const P = { hall: 0.5, lab: 0.6, room: 0.4, ground: 0.5, bus: 0.2 };
    resourcesOf(sc.id).forEach((rs) => {
      for (let dOff = 0; dOff < 13; dOff++) {
        const d = V.addDays(mon, dOff); if (d.getDay() === 0) continue;
        const slots = rs.kind === 'lab' && r.chance(0.35) ? 2 : 1;
        for (let k = 0; k < slots; k++) {
          if (!r.chance(P[rs.kind] * (d.getDay() === 6 ? 0.45 : 1))) continue;
          const len = rs.kind === 'bus' ? r.pick([180, 240, 300]) : rs.kind === 'lab' ? r.pick([45, 90]) : r.pick([60, 90, 120]);
          const from = (k ? 12 * 60 : 8 * 60) + r.int(0, rs.kind === 'bus' ? 4 : 7) * 30; const to = Math.min(17 * 60, from + len);
          if (out.some((b) => b.resource === rs.name && b.date === V.iso(d) && b.from < to && from < b.to)) continue;
          const pend = rs.approval && V.iso(d) >= today && r.chance(0.28);
          out.push({ id: `bk-${sc.id}-${out.length + 1}`, schoolId: sc.id, resource: rs.name, date: V.iso(d), from, to, by: (r.pick(teachers) || {}).name || 'Activity coordinator', purpose: PURP[rs.kind](rs.name), attendees: rs.kind === 'bus' ? r.int(30, rs.cap) : r.int(Math.min(15, rs.cap), rs.cap), status: pend ? 'Pending' : 'Confirmed' });
        }
      }
    });
    return out;
  }
  function seed() {
    const fresh = V.kv('facSeedV', 0) !== SEED_V;
    if (!V.db.has('tickets') || fresh) { V.db.set('tickets', V.schools().flatMap(seedTickets)); V.kvSet('facT0', NOW()); }
    if (!V.db.has('plantAssets') || fresh) V.db.set('plantAssets', V.schools().flatMap(seedPlant));
    if (!V.db.has('roomBookings') || fresh || !V.db.all('roomBookings').some((b) => b.date >= V.iso(monday(0)))) V.db.set('roomBookings', V.schools().flatMap(seedBookings));
    if (fresh) V.kvSet('facSeedV', SEED_V);
    // seeded tickets slide forward with the clock so the board never turns into a wall of week-old breaches
    const gap = NOW() - V.kv('facT0', NOW());
    if (gap > 6 * 3600e3) { V.db.all('tickets').forEach((t) => { if (t.sd) { t.at += gap; if (t.resolvedAt) t.resolvedAt += gap; } }); V.kvSet('facT0', NOW()); }
  }

  /* -------------------------------------------------------------- tickets */
  function nextNo(sid) { const l = V.db.where('tickets', (t) => t.schoolId === sid); const max = Math.max(1000, ...l.map((t) => +String(t.no).split('-').pop() || 0)); return `${code(sid)}-T-${max + 1}`; }
  function findDup(sid, cat, loc) {
    const low = (x) => String(x || '').toLowerCase(); const key = (x) => low(x).replace(/\s·.*$/, '');
    return V.sortBy(V.db.where('tickets', (t) => t.schoolId === sid && isOpen(t) && t.category === cat && NOW() - t.at < 72 * 3600e3 && (low(t.location) === low(loc.label) || (loc.room && key(t.location) === key(loc.label)))), (t) => t.at)[0] || null;
  }
  function createTicket(sid, o) {
    const tech = o.assignee === undefined ? bestTech(sid, o.category) : null;
    const rec = V.db.add('tickets', { schoolId: sid, no: nextNo(sid), title: o.title, category: o.category, location: o.loc.label, block: o.loc.block, floor: o.loc.floor, priority: o.priority, raisedBy: o.raisedBy || V.role().name, source: o.source || 'Helpdesk', assignee: o.assignee !== undefined ? o.assignee : tech ? tech.name : null, at: NOW(), slaHrs: SLA[o.priority], status: (o.assignee !== undefined ? o.assignee : tech) ? 'Assigned' : 'Open', note: o.note || '' });
    V.log(`Ticket ${rec.no} raised: ${rec.title} at ${rec.location} (${rec.category}, ${rec.priority}${rec.assignee ? ', assigned to ' + rec.assignee : ''})`, { module: ID, schoolId: sid });
    if (rec.priority === 'P1') V.notify({ title: `P1 ticket · ${short(sid)}`, text: `${rec.title} — ${rec.location}. ${rec.assignee ? rec.assignee + ' assigned, ' : ''}SLA 4 h.`, tone: 'bad', icon: 'alert', schoolId: sid, href: 'facilities' });
    return rec;
  }
  function mergeInto(dup, reporter, title) {
    delete dup.sd; dup.merged = (dup.merged || []).concat([{ by: reporter || V.role().name, title, at: NOW() }]);
    const bump = PRI.indexOf(dup.priority) > 0 && dup.merged.length >= 2; if (bump) { dup.priority = PRI[PRI.indexOf(dup.priority) - 1]; dup.slaHrs = SLA[dup.priority]; }
    V.db.update('tickets', dup.id, {});
    V.log(`Duplicate report merged into ${dup.no} (${dup.merged.length + 1} reports)${bump ? ' — priority raised to ' + dup.priority : ''}`, { module: ID, schoolId: dup.schoolId });
    return bump;
  }
  function setStatus(t, st, extra = {}) {
    const prev = t.status; delete t.sd; Object.assign(t, extra, { status: st }); if (st === 'Resolved') t.resolvedAt = NOW(); if (st !== 'Resolved') delete t.resolvedAt;
    V.db.update('tickets', t.id, {});
    V.log(`Ticket ${t.no}: ${prev} → ${st}${extra.assignee ? ' (' + extra.assignee + ')' : ''}${extra.note ? ' — ' + extra.note : ''}`, { module: ID, schoolId: t.schoolId });
  }
  function assignMenu(el, t, done) {
    const l = techs(t.schoolId); const fit = l.filter((x) => x.cats.includes(t.category)); const rest = l.filter((x) => !x.cats.includes(t.category));
    V.ui.menu(el, [{ header: `Assign ${t.no}` }, ...fit.map((x) => ({ label: x.name, sub: `${x.role} · ${loadOf(t.schoolId, x.name)} open`, icon: 'user', run: () => { setStatus(t, t.status === 'Open' ? 'Assigned' : t.status, { assignee: x.name }); V.toast(`${t.no} assigned to **${plain(x.name)}**`, { tone: 'good' }); done && done(); } })), { sep: true }, ...rest.slice(0, 4).map((x) => ({ label: x.name, sub: x.role, icon: 'user', run: () => { setStatus(t, t.status === 'Open' ? 'Assigned' : t.status, { assignee: x.name }); V.toast(`${t.no} assigned to **${plain(x.name)}**`, { tone: 'good' }); done && done(); } }))]);
  }
  function resolveForm(t) {
    V.ui.form({
      title: `Resolve ${t.no}`, sub: `${V.esc(t.title)} · ${V.esc(t.location)}`,
      voiceSample: 'work done replaced the fan capacitor and regulator, tested okay, parts cost 450 rupees',
      values: { note: '', cost: '' },
      fields: [
        { key: 'note', label: 'What was done', type: 'textarea', rows: 2, required: true, aliases: ['work done', 'kya kiya', 'kaam'] },
        { key: 'cost', label: 'Parts cost (₹)', type: 'number', aliases: ['cost', 'kharcha'] },
      ],
      submitLabel: 'Mark resolved', submitIcon: 'check',
      onSubmit: (v) => { setStatus(t, 'Resolved', { note: v.note, cost: +v.cost || 0 }); V.toast(`**${t.no}** resolved in ${dur(t.resolvedAt - t.at)}${slaMet(t) ? ' · inside SLA' : ' · SLA missed'} — ${String(t.raisedBy)} notified`, { tone: 'good' }); V.refresh(); },
    });
  }
  function ticketDrawer(t) {
    const steps = [{ t: t.at, title: `Raised by ${t.raisedBy}`, sub: `${t.source}${t.merged ? ` · ${t.merged.length} duplicate report${t.merged.length > 1 ? 's' : ''} merged` : ''}` }];
    if (t.assignee) steps.push({ t: t.at + 9 * 60e3, title: `Assigned to ${t.assignee}`, sub: 'Auto-assigned by category and workload' });
    if (['In progress', 'On hold', 'Resolved'].includes(t.status)) steps.push({ t: t.at + 40 * 60e3, title: 'Work started', sub: t.hold ? `On hold — ${t.hold}` : '' });
    if (t.resolvedAt) steps.push({ t: t.resolvedAt, title: 'Resolved', sub: t.note || '' });
    const acts = [];
    if (isOpen(t)) {
      acts.push({ label: 'Assign', kind: 'ghost', icon: 'user', keepOpen: true, onClick: (api, el) => assignMenu(el, t, () => { api.close(); V.refresh(); }) });
      if (t.status !== 'In progress') acts.push({ label: 'Start work', kind: 'soft', icon: 'play', onClick: () => { setStatus(t, 'In progress', t.assignee ? {} : { assignee: (bestTech(t.schoolId, t.category) || {}).name || null }); V.toast(`${t.no} in progress`, { tone: 'good' }); V.refresh(); } });
      if (t.status !== 'On hold') acts.push({ label: 'Hold', kind: 'ghost', icon: 'clock', onClick: () => { setStatus(t, 'On hold', { hold: 'Waiting for spare part' }); V.toast(`${t.no} on hold — SLA clock noted`, { tone: 'warn' }); V.refresh(); } });
      acts.push({ label: 'Resolve', icon: 'check', onClick: () => setTimeout(() => resolveForm(t), 60) });
    } else acts.push({ label: 'Reopen', kind: 'soft', icon: 'refresh', onClick: () => { setStatus(t, 'Open', { assignee: t.assignee }); V.toast(`${t.no} reopened`, { tone: 'warn' }); V.refresh(); } });
    V.ui.drawer({
      head: `<span class="ico ${PRI_TONE[t.priority]} fc-hico">${V.icon(CAT_ICON[t.category] || 'wrench', 20)}</span>`, title: `${V.esc(t.no)} · ${V.esc(t.title)}`, sub: `${V.esc(t.location)} · ${V.esc(short(t.schoolId))}`,
      body: `${V.ui.kv([['Status', V.ui.badge(t.status, t.status === 'Resolved' ? 'good' : t.status === 'On hold' ? 'warn' : 'info', { dot: false })], ['Priority', `${V.ui.badge(t.priority, PRI_TONE[t.priority], { dot: false })} ${PRI_LABEL[t.priority].split(' · ')[1]} · SLA ${t.slaHrs} h`], ['SLA', `<span class="fc-sla ${slaTone(t)}">${slaTxt(t)}</span>`], ['Category', V.esc(t.category)], ['Assignee', V.esc(t.assignee || 'Unassigned')], ['Block / floor', t.block ? `${V.esc(blockName(t.schoolId, t.block))}${t.floor != null ? ' · ' + FLOORS[t.floor] : ''}` : '—'], t.cost ? ['Parts cost', V.fmt.inr(t.cost)] : null])}
        ${t.merged ? `<div class="mt"><small class="fc-lbl">Duplicate reports merged</small>${t.merged.map((m) => `<div class="fc-mr">${V.icon('copy', 13)}<span>${V.esc(m.title)} — ${V.esc(m.by)}, ${V.fmt.rel(m.at)}</span></div>`).join('')}</div>` : ''}
        <div class="mt">${V.ui.timeline(steps.map((s) => ({ time: V.fmt.dt(s.t), title: s.title, text: s.sub || '' })))}</div>`,
      actions: acts,
    });
  }
  async function triage(sid, v) {
    const text = `${v.issue || ''} ${v.location || ''}`;
    const cg = v.category && v.category !== 'Let AI decide' ? { cat: v.category, word: null, manual: true } : categorise(text);
    const pr = v.priority && v.priority !== 'Let AI decide' ? { p: v.priority, why: 'set by you', manual: true } : prioritise(text, cg.cat);
    const loc = locOf(v.location || v.issue, sid);
    const dup = findDup(sid, cg.cat, loc);
    const tech = bestTech(sid, cg.cat);
    const title = String(v.issue || 'Repair request').replace(/\s+since\s+.*$/i, '').replace(/\s+(in|at|near)\s+(class\s+)?\d{1,2}\s*[a-e]\b.*$/i, '').replace(/[\s,.]+$/, '').replace(/^\w/, (c) => c.toUpperCase());
    const steps = [
      ['Category', `${cg.cat}${cg.manual ? ' (chosen)' : cg.word ? ` — matched “${cg.word.trim()}”` : ' — best guess'}`, CAT_ICON[cg.cat]],
      ['Location', `${loc.label}${loc.room ? ` · room ${loc.room}` : ''}`, 'pin'],
      ['Priority', `${PRI_LABEL[pr.p]} — ${pr.why} · SLA ${SLA[pr.p]} h`, 'alert'],
      ['Duplicate check', dup ? `Matches ${dup.no} “${dup.title}”, raised ${V.fmt.rel(dup.at)} by ${dup.raisedBy}` : 'No open ticket for the same fault and place', 'copy'],
      ['Assign', tech ? `${tech.name} · ${tech.role} · ${loadOf(sid, tech.name)} open job${loadOf(sid, tech.name) === 1 ? '' : 's'}` : 'No technician for this category — estate manager will pick it up', 'user'],
    ];
    const md = V.ui.modal({ title: 'Vidyora is triaging the request', sub: `${V.esc(title)} · ${V.esc(short(sid))}`, size: 'lg', body: `<div class="fc-tri">${steps.map((s, i) => `<div class="fc-ts" data-i="${i}"><span class="ico">${V.icon(s[2], 15)}</span><div><b>${s[0]}</b><small>Working…</small></div></div>`).join('')}</div><div class="fc-tri-out mt"></div>` });
    for (let i = 0; i < steps.length; i++) {
      await V.ai.think(220, 420); if (!md.el.isConnected) return;
      const el = md.el.querySelector(`.fc-ts[data-i="${i}"]`); el.classList.add('on', i === 3 && dup ? 'warn' : 'good'); el.querySelector('small').textContent = steps[i][1];
    }
    const out = md.el.querySelector('.fc-tri-out');
    const make = () => { const rec = createTicket(sid, { title, category: cg.cat, priority: pr.p, loc, raisedBy: v.raisedBy || V.role().name, source: v.source || 'Voice' }); md.close(); V.toast(`**${rec.no}** raised · ${rec.assignee ? plain(rec.assignee) + ' assigned · ' : ''}SLA ${rec.slaHrs} h`, { tone: 'good' }); if (V.router.current && V.router.current.id === ID) V.refresh(); };
    if (dup) {
      out.innerHTML = `<div class="fc-dup"><b>${V.icon('copy', 15)} Looks like the same fault</b><p>${V.esc(dup.no)} is already ${dup.status.toLowerCase()}${dup.assignee ? ' with ' + V.esc(dup.assignee) : ''}. Merging adds this report to it${PRI.indexOf(dup.priority) > 0 && (dup.merged || []).length >= 1 ? ' and raises its priority' : ''} instead of sending a second technician.</p><div class="row gap-s">${V.ui.btn(`Merge into ${dup.no}`, { kind: 'primary', icon: 'copy', act: 'ft-merge' })}${V.ui.btn('Raise separately', { kind: 'ghost', act: 'ft-new' })}</div></div>`;
      V.bind(md.el, { 'ft-merge': () => { const bump = mergeInto(dup, v.raisedBy || V.role().name, title); md.close(); V.toast(`Merged into **${dup.no}**${bump ? ` · priority raised to ${dup.priority}` : ''} · reporter will get updates`, { tone: 'good' }); if (V.router.current && V.router.current.id === ID) V.refresh(); }, 'ft-new': make });
    } else { out.innerHTML = `<div class="row gap-s">${V.ui.btn('Raise ticket', { kind: 'primary', icon: 'check', act: 'ft-new' })}${V.ui.btn('Cancel', { kind: 'ghost', act: 'ft-x' })}</div>`; V.bind(md.el, { 'ft-new': make, 'ft-x': () => md.close() }); }
  }
  function raiseForm(pre = {}) {
    const sid = pre.schoolId || V.activeSchoolId();
    V.ui.form({
      title: 'Raise a maintenance ticket', sub: `${V.esc(short(sid))} · say it the way you would tell the estate office — Vidyora sorts category, priority and technician`,
      voiceSample: 'problem fan not working since morning, very slow and noisy, where class 7B, raised by Mrs Kapoor',
      values: Object.assign({ category: 'Let AI decide', priority: 'Let AI decide', raisedBy: V.role().name }, pre),
      fields: [
        { key: 'issue', label: 'Problem', type: 'textarea', rows: 2, required: true, aliases: ['issue', 'kharabi', 'dikkat'], placeholder: 'e.g. Fan not working, tap leaking, projector shows no display' },
        { key: 'location', label: 'Where', aliases: ['location', 'kahan', 'place'], placeholder: 'Class 7B · Block C girls washroom, 1st floor · Library' },
        { key: 'category', label: 'Category', type: 'select', options: ['Let AI decide', ...CATS], aliases: ['category', 'type'] },
        { key: 'priority', label: 'Priority', type: 'select', options: ['Let AI decide', ...PRI], aliases: ['priority'] },
        { key: 'raisedBy', label: 'Raised by', aliases: ['reported by', 'complaint by'] },
      ],
      submitLabel: 'Triage & raise', submitIcon: 'sparkles',
      onSubmit: (v) => { setTimeout(() => triage(sid, Object.assign({ source: 'Voice' }, v)), 80); },
    });
  }

  /* --------------------------------------------------------- certificates */
  function certsOf(sid) {
    const docs = typeof V.complianceDocs === 'function' ? V.complianceDocs(sid) : [];
    return CERT_KEYS.map(([k, label, icon]) => { const d = docs.find((x) => x.key === k); if (!d) return null; return { id: d.id, rec: d.d, key: k, label, icon, auth: d.auth || '', left: d.d.expires ? daysTo(d.d.expires) : null, sid, ref: d.d.ref, filed: (V.kv('facRenew', {}) || {})[d.id] }; }).filter(Boolean);
  }
  function renewPack(c) {
    const drills = V.db.has('drills') ? V.db.where('drills', (d) => d.schoolId === c.sid && NOW() - d.at < 365 * 864e5).length : 0;
    const plant = V.db.where('plantAssets', (a) => a.schoolId === c.sid);
    const ext = plant.filter((a) => a.type === 'Fire extinguishers'); const hyd = plant.find((a) => a.type === 'Fire hydrant');
    const lift = plant.filter((a) => a.type === 'Lift');
    const items = {
      B6: [[`Fire drill records · ${drills} this year`, drills >= 2], [`Extinguisher service · ${ext.length} blocks`, ext.every((a) => daysTo(a.nextService) >= 0)], ['Hydrant pressure test', hyd && daysTo(hyd.nextService) >= 0], ['Electrical safety audit', (certsOf(c.sid).find((x) => x.key === 'S1') || {}).left >= 0], ['Approved building plan', true]],
      S2: [[`Lift service logs · ${lift.length} lifts`, lift.every((a) => daysTo(a.nextService) >= 0)], ['AMC contract copy', lift.every((a) => daysTo(a.amcTill) > 0)], ['Load test certificate', true]],
      B5: [['Structural engineer site visit', false], ['Building plan & occupancy certificate', true]],
      B8: [['Water samples from 4 RO points to NABL lab', false], ['Tank cleaning record', true]],
      S1: [['Earthing & ELCB test readings', true], ['Single-line diagram', true], ['DG changeover test', plant.some((a) => a.type === 'DG set' && daysTo(a.nextService) >= 0)]],
      S3: [[`Refill & pressure test · ${V.sum(ext, (a) => a.units || 0)} extinguishers`, false], ['Hydrant flow test', true]],
    }[c.key] || [];
    V.ui.modal({
      title: `${c.label} · renewal pack`, sub: `${V.esc(short(c.sid))} · ${V.esc(c.auth)}`, size: 'lg',
      body: `<p class="muted" style="margin:0 0 10px;font-size:13px">Vidyora gathered what the authority will ask for from records already in the system.</p><div class="list">${items.map(([t, ok]) => `<div class="li"><span class="ico ${ok ? 'good' : 'warn'}">${V.icon(ok ? 'check' : 'clock', 15)}</span><div class="t"><b>${V.esc(t)}</b><small>${ok ? 'Attached from records' : 'To be arranged — task created for the estate manager'}</small></div></div>`).join('')}</div>`,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'File renewal application', icon: 'send', onClick: () => { V.kv('facRenew', () => ({}))[c.id] = NOW(); V.save(); V.log(`${c.label} renewal filed for ${short(c.sid)} with ${items.filter((x) => x[1]).length}/${items.length} documents attached`, { module: ID, schoolId: c.sid }); V.toast(`${c.label} renewal filed · inspection usually within 15 days`, { tone: 'good' }); V.refresh(); } }],
    });
  }
  function renewForm(c) {
    V.ui.form({
      title: `Record renewed ${c.label}`, sub: `${V.esc(short(c.sid))} · updates the compliance register too`,
      voiceSample: `renewed ${c.label.toLowerCase()}, certificate number FSC 2026 5521, valid till 30 November 2029`,
      values: { expires: V.iso(V.addDays(V.today, c.key === 'B6' || c.key === 'B5' ? 1095 : 365)) },
      fields: [
        { key: 'ref', label: 'Certificate number', required: true, aliases: ['certificate number', 'number', 'ref'] },
        { key: 'expires', label: 'Valid till', type: 'date', required: true, aliases: ['valid until', 'expires on', 'expiry'] },
      ],
      submitLabel: 'Save certificate', submitIcon: 'check',
      onSubmit: (v) => {
        V.db.update('compItems', c.rec.id, { ref: v.ref, issued: V.iso(V.today), expires: v.expires, upd: V.iso(V.today), file: { n: `${c.label.toLowerCase().replace(/[^a-z]+/g, '-')}-${code(c.sid).toLowerCase()}-${V.today.getFullYear()}.pdf`, kb: 640, at: NOW(), by: V.role().name } });
        const st = V.kv('facRenew', {}); if (st) delete st[c.id]; V.save();
        V.log(`${c.label} renewed for ${short(c.sid)} — ${v.ref}, valid till ${V.fmt.date(v.expires)}`, { module: ID, schoolId: c.sid });
        V.toast(`${c.label} saved · valid till ${V.fmt.date(v.expires)} · compliance updated`, { tone: 'good' }); V.refresh();
      },
    });
  }

  /* ----------------------------------------------------------- utilities */
  const UBASE = { dwk: 2600, ggn: 2350, nda: 1980, ddn: 2900, lko: 880 };
  const WFAC = { dwk: 1, ggn: 1.14, nda: 0.9, ddn: 1, lko: 0.8 }; // lawns and a pool push Gurugram up; the junior campus uses least
  const SOLAR = { dwk: 120, ggn: 100, nda: 80, ddn: 150, lko: 40 };
  const TARIFF = 9.2;
  function util(sid, off) {
    const sc = V.schoolOf(sid) || {}; const d = V.addDays(V.today, off); const dow = d.getDay();
    const r = V.seeded(V.hash('fac-u-' + sid + V.iso(d)));
    const occ = dow === 0 ? (sc.boarding ? 0.6 : 0.16) : dow === 6 ? (sc.boarding ? 0.75 : 0.45) : 1;
    const tips = V.kv('facTips', {}) || {}; const cut = 1 - 0.04 * Object.keys(tips).filter((k) => k.startsWith(sid)).length;
    const kwh = Math.round((UBASE[sid] || 1500) * occ * r.float(0.9, 1.08) * cut);
    const solar = Math.round((SOLAR[sid] || 50) * r.float(2.6, 4.4) * (r.chance(0.15) ? 0.45 : 1));
    const water = Math.round(((sc.boarding ? 92 : 26) * (WFAC[sid] || 1) * studentsOf(sid) * (occ < 1 ? occ + 0.1 : 1) * r.float(0.9, 1.1)) / 100) / 10;
    const diesel = r.chance(0.3) ? r.int(18, 70) : 0;
    const part = off === 0 ? Math.min(1, Math.max(0.05, (new Date().getHours() - 6) / 12)) : 1;
    return { d, kwh: Math.round(kwh * part), solar: Math.round(Math.min(solar, kwh) * part), water: Math.round(water * part * 10) / 10, diesel: off === 0 ? 0 : diesel };
  }
  const ANOM = {
    dwk: { id: 'dwk-night-flow', icon: 'droplet', title: 'Night water flow in Block C — likely a leak', detail: '1,850 L flowed between 1 am and 4 am with the building empty. Normal night flow is under 120 L. The pattern is steady, not bursty — that points to a running cistern or a leaking underground line, not a tap left open.', cat: 'Plumbing', pri: 'P2', loc: 'Block C washrooms, ground floor', save: 16500, chart: 'water' },
    ggn: { id: 'ggn-ac-night', icon: 'thermo', title: 'ACs in Computer lab 2 running after 7 pm', detail: 'Six split ACs drew power until 10:40 pm on four of the last seven days — about 210 kWh wasted a week.', cat: 'AC', pri: 'P3', loc: 'Computer lab 2', save: 7700, auto: 'Auto-off schedule at 5 pm', chart: 'power' },
    nda: { id: 'nda-dg-run', icon: 'zap', title: 'DG set ran 3.2 h on Tuesday — grid was out only 1.1 h', detail: 'The changeover panel did not switch back to grid after supply returned. 38 litres of diesel (≈ ₹3,600) burnt for nothing.', cat: 'Electrical', pri: 'P2', loc: 'Utility yard · DG set', save: 9800, chart: 'diesel' },
    ddn: { id: 'ddn-geyser', icon: 'flame', title: 'Hostel B geysers on through the afternoon', detail: 'Hostel B water heaters drew load from 11 am to 4 pm while boarders were in class. A timer on the feeder saves about 1,400 kWh a month.', cat: 'Electrical', pri: 'P3', loc: 'Hostel B', save: 12900, auto: 'Geyser timer 5–8 am, 6–9 pm', chart: 'power' },
    lko: { id: 'lko-pf', icon: 'activity', title: 'Power factor dropped to 0.86', detail: 'The capacitor bank looks faulty. The utility adds a penalty below 0.9 — about ₹2,100 on the last bill.', cat: 'Electrical', pri: 'P3', loc: 'Main LT panel', save: 2100, chart: 'power' },
  };
  const TIPS = [
    { id: 'ac', icon: 'thermo', title: 'AC set-point 24 °C by default, auto-off at 3:30 pm', save: 0.05 },
    { id: 'corr', icon: 'sun', title: 'Daylight sensors on corridor lights', save: 0.018 },
    { id: 'pump', icon: 'activity', title: 'Stagger the two water pumps to avoid the 8 am demand peak', save: 0.011 },
    { id: 'ro', icon: 'droplet', title: 'Run RO backwash on solar hours (11 am – 2 pm)', save: 0.006 },
  ];

  function todayBox(sid) {
    const t = util(sid, 0); const now = new Date(); const sc = V.schoolOf(sid) || {};
    const dgOn = V.hash(sid + now.getHours()) % 9 === 0;
    return `<div class="fu-today"><small class="fc-lbl">Today so far · ${V.fmt.time(now)}</small>${V.ui.kv([['Power', `${V.fmt.num(t.kwh)} kWh · ${Math.round((t.solar / (t.kwh || 1)) * 100)}% solar`], ['Solar now', now.getHours() >= 7 && now.getHours() < 18 ? `${Math.round((SOLAR[sid] || 50) * (0.35 + 0.5 * Math.sin(((now.getHours() - 6) / 12) * Math.PI)))} kW of ${SOLAR[sid] || 50} kWp` : 'Night — not generating'], ['Water', `${t.water} kL · tank ${60 + (V.hash(sid + V.iso(V.today)) % 30)}% full`], ['Supply', dgOn ? '<span style="color:var(--warn)">On DG — grid outage</span>' : 'On grid · DG on standby'], ['Meters reporting', `${sc.boarding ? 18 : sid === 'lko' ? 8 : 14} of ${sc.boarding ? 18 : sid === 'lko' ? 8 : 14} · last reading 2 min ago`]])}</div>`;
  }

  /* --------------------------------------------------------- housekeeping */
  const HK_ITEMS = { Washroom: ['Floor mopped', 'Soap refilled', 'Hand towels', 'Bins emptied', 'Taps & flush checked'], Corridor: ['Swept', 'Bins emptied', 'Water point wiped'], Classrooms: ['Swept', 'Desks wiped', 'Board cleaned'], Canteen: ['Tables wiped', 'Floor mopped', 'Waste segregated'] };
  const HK_FREQ = { Washroom: 120, Corridor: 180, Classrooms: 240, Canteen: 90 };
  function areasOf(sid) {
    const out = [];
    blocksOf(sid).forEach((b) => {
      if (b.grades.length) {
        const floors = Math.min(3, Math.max(1, Math.ceil(b.grades.length / 2)));
        for (let f = 0; f < floors; f++) { out.push({ id: `${sid}-${b.id}-${f}-g`, block: b.id, kind: 'Washroom', name: `Girls' washroom · ${FLOORS[f].toLowerCase()}` }); out.push({ id: `${sid}-${b.id}-${f}-b`, block: b.id, kind: 'Washroom', name: `Boys' washroom · ${FLOORS[f].toLowerCase()}` }); }
        out.push({ id: `${sid}-${b.id}-cor`, block: b.id, kind: 'Corridor', name: 'Corridors & stairs' }); out.push({ id: `${sid}-${b.id}-cls`, block: b.id, kind: 'Classrooms', name: 'Classrooms' });
      } else if (b.id === 'ADM') { out.push({ id: `${sid}-ADM-can`, block: 'ADM', kind: 'Canteen', name: 'Canteen' }); out.push({ id: `${sid}-ADM-w`, block: 'ADM', kind: 'Washroom', name: 'Staff washrooms' }); }
      else if (b.id === 'H') { ['Hostel A', 'Hostel B'].forEach((h, i) => out.push({ id: `${sid}-H-${i}`, block: 'H', kind: 'Washroom', name: `${h} washrooms` })); }
    });
    // rounds run 07:00-17:30; after that the board shows the state at close of day instead of ageing all night
    const CLOSE = 17 * 60 + 30; const realM = new Date().getHours() * 60 + new Date().getMinutes(); const closed = realM > CLOSE; const nowM = Math.min(realM, CLOSE);
    const fix = V.kv('facHk', {}) || {}; const bucket = Math.floor(Math.min(NOW(), V.at(17, 30)) / 1800e3);
    out.forEach((a) => {
      const f = HK_FREQ[a.kind]; const h = V.hash(a.id + bucket);
      a.freq = f; a.ago = fix[a.id] && NOW() - fix[a.id] < f * 60e3 * 1.5 ? Math.round((NOW() - fix[a.id]) / 60e3) : Math.min(nowM - 7 * 60 > 0 ? nowM - 7 * 60 : f, 8 + (h % Math.round(f * 1.14)));
      if (sid === 'dwk' && a.id === 'dwk-C-0-g' && !fix[a.id]) a.ago = Math.max(a.ago, f + 75);
      a.due = a.ago > f; a.complaints = sid === 'dwk' && a.id === 'dwk-C-0-g' && !fix[a.id] ? 3 : h % 23 === 0 ? 1 : 0;
      a.rounds = Math.max(1, Math.floor((nowM - 7 * 60) / f)); a.missed = a.due ? Math.ceil((a.ago - f) / f) : 0;
      a.closed = closed && !(fix[a.id] && NOW() - fix[a.id] < f * 60e3 * 1.5); a.lastAt = nowM - a.ago;
    });
    return out;
  }
  const agoTxt = (m) => (m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''} ago`);
  const scoreOf = (areas) => V.clamp(Math.round(100 - (areas.filter((a) => a.due).length / (areas.length || 1)) * 40 - V.sum(areas, (a) => a.complaints) * 4 - (V.hash(areas.map((a) => a.id).join()) % 6)), 52, 99);

  /* ------------------------------------------------------------- bookings */
  function resourcesOf(sid) {
    if (sid === 'lko') return [{ name: 'Activity hall', kind: 'hall', cap: 150 }, { name: 'Computer lab', kind: 'lab', cap: 30 }, { name: 'Play area', kind: 'ground', cap: 120 }, { name: 'School bus 1', kind: 'bus', cap: 40 }];
    const l = [{ name: 'Auditorium', kind: 'hall', cap: 600, approval: true }, { name: 'Multipurpose hall', kind: 'hall', cap: 200 }, { name: 'Conference room', kind: 'room', cap: 20 }, { name: 'Physics lab', kind: 'lab', cap: 40 }, { name: 'Chemistry lab', kind: 'lab', cap: 40 }, { name: 'Computer lab 1', kind: 'lab', cap: 40 }, { name: 'Basketball court', kind: 'ground', cap: 60 }, { name: 'Football ground', kind: 'ground', cap: 300 }, { name: 'School bus 1', kind: 'bus', cap: 48, approval: true }, { name: 'School bus 2', kind: 'bus', cap: 48, approval: true }];
    return l;
  }
  const monday = (wk) => { const now = new Date(); const roll = V.today.getDay() === 6 && (now.getDay() === 0 || now.getHours() >= 14); const d = V.addDays(V.today, -((V.today.getDay() + 6) % 7) + (roll ? 7 : 0)); return V.addDays(d, wk * 7); };
  const tm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const toM = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const clashOf = (sid, res, date, from, to, skip) => V.db.where('roomBookings', (b) => b.schoolId === sid && b.resource === res && b.date === date && b.status !== 'Cancelled' && b.id !== skip && b.from < to && from < b.to);
  function freeSlot(sid, res, date, len, after) {
    for (let s = Math.max(8 * 60, after); s + len <= 17 * 60; s += 30) if (!clashOf(sid, res, date, s, s + len).length) return s;
    return null;
  }
  function bookingForm(pre = {}) {
    const sid = pre.schoolId || V.activeSchoolId(); const res = resourcesOf(sid);
    V.ui.form({
      title: 'Book a room, ground or bus', sub: `${V.esc(short(sid))} · Vidyora checks for clashes and suggests the nearest free slot`,
      voiceSample: `book the ${res[0].name.toLowerCase()} on Friday from 10 am to 12 for class 9 debate, about ${Math.min(200, res[0].cap)} students`,
      values: Object.assign({ resource: res[0].name, date: nextOpen(V.iso(V.addDays(new Date(), 1))), from: '10:00', to: '11:00' }, pre),
      fields: [
        { key: 'resource', label: 'Room or resource', type: 'select', options: res.map((r) => r.name), required: true, aliases: ['book', 'reserve', 'venue'] },
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['on', 'date', 'din'] },
        { key: 'from', label: 'From', type: 'time', required: true, aliases: ['from', 'starting', 'se'] },
        { key: 'to', label: 'To', type: 'time', required: true, aliases: ['to', 'till', 'until', 'tak'] },
        { key: 'purpose', label: 'Purpose', required: true, aliases: ['for', 'purpose', 'event'] },
        { key: 'attendees', label: 'People', type: 'number', aliases: ['about', 'attendees', 'strength', 'headcount'] },
      ],
      submitLabel: 'Check & book', submitIcon: 'calendar',
      onSubmit: (v) => { const r = tryBook(sid, v); if (r === false) return false; },
    });
  }
  function tryBook(sid, v, quiet) {
    if (V.parseISO(v.date).getDay() === 0) { V.toast('Campus is closed on Sundays — pick a weekday or Saturday', { tone: 'warn' }); return false; }
    const from = toM(v.from), to = toM(v.to); if (to <= from) { V.toast('End time must be after the start time', { tone: 'warn' }); return false; }
    const rs = resourcesOf(sid).find((x) => x.name === v.resource) || resourcesOf(sid)[0];
    const cl = clashOf(sid, rs.name, v.date, from, to);
    if (cl.length) {
      const len = to - from; const same = freeSlot(sid, rs.name, v.date, len, from);
      const alt = resourcesOf(sid).filter((x) => x.kind === rs.kind && x.name !== rs.name && x.cap >= (+v.attendees || 0) && !clashOf(sid, x.name, v.date, from, to).length)[0];
      setTimeout(() => {
        const md = V.ui.modal({
          title: 'That slot is taken', sub: `${V.esc(rs.name)} · ${V.fmt.date(v.date, 'day')} ${tm(from)}–${tm(to)}`, size: 'lg',
          body: `<div class="fc-dup"><b>${V.icon('alert', 15)} Clash with ${V.esc(cl[0].purpose)}</b><p>${tm(cl[0].from)}–${tm(cl[0].to)} · booked by ${V.esc(cl[0].by)} (${V.esc(cl[0].status.toLowerCase())})</p></div>
            <div class="list mt">${same != null ? `<button type="button" class="li clk fc-opt" data-act="fb-same"><span class="ico ai">${V.icon('clock', 15)}</span><div class="t"><b>Same room, ${tm(same)}–${tm(same + len)}</b><small>Nearest free slot on the same day</small></div>${V.icon('chevron-right', 16)}</button>` : ''}${alt ? `<button type="button" class="li clk fc-opt" data-act="fb-alt"><span class="ico ai">${V.icon('door', 15)}</span><div class="t"><b>${V.esc(alt.name)}, same time</b><small>Free · seats ${alt.cap}</small></div>${V.icon('chevron-right', 16)}</button>` : ''}${same == null && !alt ? '<div class="li"><div class="t"><b>No free alternative that day</b><small>Try another date</small></div></div>' : ''}</div>`,
          onOpen: (m) => V.bind(m.el, { 'fb-same': () => { m.close(); tryBook(sid, Object.assign({}, v, { from: tm(same), to: tm(same + len) })); }, 'fb-alt': () => { m.close(); tryBook(sid, Object.assign({}, v, { resource: alt.name })); } }),
        });
        void md;
      }, 120);
      V.log(`Booking clash avoided: ${rs.name} ${v.date} ${tm(from)}–${tm(to)} overlaps “${cl[0].purpose}”`, { module: ID, schoolId: sid });
      const st = V.kv('facClash', () => ({ n: 5 })); st.n = (st.n || 0) + 1; V.save();
      return quiet ? null : undefined;
    }
    const approve = rs.approval && !['principal', 'chairman'].includes(V.role().id);
    const rec = V.db.add('roomBookings', { schoolId: sid, resource: rs.name, date: v.date, from, to, by: V.role().name, purpose: v.purpose || 'Booking', attendees: +v.attendees || null, status: approve ? 'Pending' : 'Confirmed' });
    V.log(`${rs.name} booked for ${V.fmt.date(v.date)} ${tm(from)}–${tm(to)} — ${rec.purpose}${approve ? ' (pending approval)' : ''}`, { module: ID, schoolId: sid });
    if (!quiet) V.toast(`**${rs.name}** booked · ${V.fmt.date(v.date, 'day')} ${tm(from)}–${tm(to)}${approve ? ' · sent to the principal for approval' : ''}`, { tone: 'good' });
    if (V.router.current && V.router.current.id === ID) setTimeout(V.refresh, 200);
    return rec;
  }

  /* ---------------------------------------------------- automations panel */
  function autoPanel(host, defs) {
    const st = V.kv('facAuto', () => ({}));
    defs.forEach((d, i) => { if (!st[d.id]) st[d.id] = { on: true, last: NOW() - (i * 11 + 4) * 60e3, runs: 0 }; });
    const draw = () => { host.innerHTML = `<div class="list">${defs.map((d) => { const s = st[d.id]; return `<div class="li cx-auto${s.on ? '' : ' off'}"><span class="ico ${s.on ? 'ai' : ''}">${V.icon(d.icon || 'workflow', 16)}</span><div class="t"><b>${V.esc(d.name)}</b><small>${V.esc(d.rule)}</small><small class="cx-am">${s.on ? `Last run ${V.fmt.rel(s.last)} · ${V.esc(d.effect())}` : 'Paused — nothing will run until resumed'}</small></div>${V.ui.toggle(s.on, 'cx-tog', d.id)}${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'cx-run', id: d.id })}</div>`; }).join('')}</div>`; };
    draw();
    V.bind(host, {
      'cx-tog': (el) => { const d = defs.find((x) => x.id === el.dataset.id); const s = st[d.id]; s.on = !s.on; V.save(); V.log(`${s.on ? 'Resumed' : 'Paused'} automation “${d.name}”`, { module: ID }); V.toast(`${d.name} — ${s.on ? 'resumed' : 'paused'}`, { tone: s.on ? 'good' : 'warn' }); draw(); },
      'cx-run': async (el) => { const d = defs.find((x) => x.id === el.dataset.id); el.classList.add('busy'); await V.ai.think(450, 850); const msg = d.run(); const s = st[d.id]; s.last = NOW(); s.runs = (s.runs || 0) + 1; V.save(); V.log(`Automation “${d.name}” ran — ${V.ai.plain(msg)}`, { module: ID }); V.toast(msg, { tone: 'ai' }); if (host.isConnected) draw(); if (d.refresh) later(); },
    });
  }

  /* ============================================================== RENDER */
  let hdView = 'kanban', bkWeek = 0, bkSid = null, utSid = null;
  function render(root, ctx) {
    seed();
    const tab = ['helpdesk', 'assets', 'utilities', 'housekeeping', 'bookings'].includes(ctx.sub) ? ctx.sub : 'helpdesk';
    const tk = V.db.scope('tickets'); const open = tk.filter(isOpen); const br = open.filter(breached);
    const plant = V.db.scope('plantAssets'); const svcDue = plant.filter((a) => daysTo(a.nextService) < 0);
    const pend = V.db.scope('roomBookings', (b) => b.status === 'Pending' && b.date >= V.iso(V.today));
    const pg = V.ui.page(root, {
      title: 'Facilities & <b>estate</b>',
      sub: [`${open.length} open tickets`, `${br.length} past SLA`, `${plant.length} plant assets`],
      tabs: [{ id: 'helpdesk', label: 'Helpdesk', count: br.length || null }, { id: 'assets', label: 'Assets & certificates', count: svcDue.length || null }, { id: 'utilities', label: 'Utilities' }, { id: 'housekeeping', label: 'Housekeeping' }, { id: 'bookings', label: 'Bookings', count: pend.length || null }],
      tab,
      actions: [
        { label: 'Book a room', icon: 'calendar', kind: 'soft', onClick: () => bookingForm() },
        { label: 'Raise ticket', icon: 'plus', onClick: () => raiseForm() },
      ],
    });
    ({ helpdesk: renderHelpdesk, assets: renderAssets, utilities: renderUtilities, housekeeping: renderHk, bookings: renderBookings })[tab](root, pg, ctx);
  }

  /* ------------------------------------------------------------ helpdesk */
  function card(t) {
    return `<div class="fc-c"><div class="row between"><span class="num ink2 fc-no">${V.esc(t.no)}</span>${V.ui.badge(t.priority, PRI_TONE[t.priority], { dot: false })}</div>
      <b>${V.esc(t.title)}</b><small class="ellip">${V.icon(CAT_ICON[t.category] || 'wrench', 12)} ${V.esc(t.location)}</small>${t.merged ? `<small class="fc-merged">${V.icon('copy', 12)} +${t.merged.length} duplicate report${t.merged.length > 1 ? 's' : ''}</small>` : ''}${t.hold && t.status === 'On hold' ? `<small class="fc-merged">${V.esc(t.hold)}</small>` : ''}
      <div class="row between fc-cf"><span class="fc-sla ${slaTone(t)}" data-due="${t.id}">${V.icon('clock', 12)}${slaTxt(t)}</span>${t.assignee ? `<span data-tip="${V.esc(t.assignee)}">${V.ui.avatar(t.assignee.split(' · ')[0], { size: 24 })}</span>` : V.ui.btn('Assign', { kind: 'soft', size: 'xs', act: 'fh-assign', id: t.id })}</div></div>`;
  }
  function renderHelpdesk(root, pg, ctx) {
    const tk = V.db.scope('tickets'); const open = tk.filter(isOpen); const res = tk.filter((t) => !isOpen(t));
    const br = open.filter(breached); const soon = open.filter((t) => !breached(t) && dueAt(t) - NOW() < 2 * 3600e3);
    const res7 = res.filter((t) => NOW() - t.resolvedAt < 7 * 864e5);
    const mttr = V.avg(res7, (t) => hrs(t.resolvedAt - t.at)) || 0;
    const met = res7.length ? res7.filter(slaMet).length / res7.length : 1;
    // duplicate pairs among open tickets
    const dups = []; open.forEach((a) => { if (a.merged || dups.some((p) => p.includes(a))) return; const b = open.find((x) => x !== a && x.schoolId === a.schoolId && x.category === a.category && x.location === a.location && !x.merged); if (b) dups.push(V.sortBy([a, b], (x) => x.at)); });
    // recurring fault cluster (same block + category, 4+ in 14 days)
    const cl = Object.entries(V.groupBy(tk.filter((t) => NOW() - t.at < 14 * 864e5 && t.block), (t) => `${t.schoolId}|${t.block}|${t.category}`)).filter(([, l]) => l.length >= 4).sort((a, b) => b[1].length - a[1].length)[0];
    const ins = [];
    if (dups.length) { const [a, b] = dups[0]; ins.push({ tone: 'warn', text: `**${b.no}** looks like a duplicate of **${a.no}** — both are ${catLow(a.category)} faults at **${String(a.location.split(' · ')[0])}**${V.isGroup() ? ' (' + short(a.schoolId) + ')' : ''}, raised ${dur(b.at - a.at)} apart by different people. Merging keeps one technician on it and tells both reporters.`, action: { label: `Merge into ${a.no}`, icon: 'copy', run: () => { mergeInto(a, b.raisedBy, b.title); V.db.remove('tickets', b.id); later(); return `${b.no} merged into ${a.no} · ${b.raisedBy} will get updates`; } } }); }
    if (br.length || soon.length) { const l = V.sortBy(br.concat(soon), (t) => dueAt(t)); const t = l[0]; const free = bestTech(t.schoolId, t.category); ins.push({ tone: br.length ? 'bad' : 'warn', text: `**${br.length} ticket${br.length === 1 ? '' : 's'} past SLA**${soon.length ? ` and ${soon.length} due within 2 hours` : ''}. Most urgent: **${t.no}** ${String(t.title.toLowerCase())} at ${String(t.location.split(' · ')[0])} (${t.priority}, ${slaTxt(t)}).${free && free.name !== t.assignee ? ` ${String(plain(free.name))} has the lightest queue right now.` : ''}`, action: { label: free && free.name !== t.assignee ? `Reassign to ${plain(free.name).split(' ')[0]}` : 'Escalate to estate manager', icon: 'send', run: () => { if (free && free.name !== t.assignee) { setStatus(t, 'In progress', { assignee: free.name }); later(); return `${t.no} reassigned to ${plain(free.name)} and started`; } setStatus(t, t.status, { escalated: NOW() }); V.notify({ title: `SLA breach · ${t.no}`, text: `${t.title} — ${t.location}. Escalated to the estate manager.`, tone: 'bad', icon: 'wrench', schoolId: t.schoolId, href: 'facilities' }); return `${t.no} escalated · principal notified`; } } }); }
    if (cl) { const [k, l] = cl; const [sid, bl, cat] = k.split('|'); ins.push({ tone: 'info', text: `**${l.length} ${catLow(cat)} tickets in ${blockName(sid, bl)}${V.isGroup() ? ' (' + short(sid) + ')' : ''}** in 14 days — ${Object.entries(V.countBy(l, (t) => t.title)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${c}× ${n.toLowerCase()}`).join(', ')}. Repeated fixes on the same fittings usually mean a bad batch; one planned job is cheaper than five call-outs.`, action: { label: 'Raise one planned repair job', icon: 'wrench', run: () => { const rec = createTicket(sid, { title: `Planned overhaul · ${catLow(cat)} fittings in ${blockName(sid, bl)}`, category: cat, priority: 'P3', loc: { label: `${blockName(sid, bl)} · all floors`, block: bl, floor: null }, raisedBy: 'Vidyora AI (pattern)', source: 'AI' }); later(); return `${rec.no} raised as a planned job for the estate team`; } } }); }
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Open tickets', value: open.length, sub: `${open.filter((t) => t.priority === 'P1' || t.priority === 'P2').length} are P1 or P2`, icon: 'inbox' },
        { label: 'Past SLA', value: br.length, sub: `${soon.length} due within 2 h`, icon: 'alert' },
        { label: 'Avg time to fix', value: Math.round(mttr * 10) / 10, fmt: 'dec', suffix: 'h', sub: 'resolved in the last 7 days', icon: 'clock' },
        { label: 'SLA met', value: met, fmt: 'pct', sub: `${res7.length} closed this week`, icon: 'check-circle' },
        { label: 'Raised by voice or QR', value: tk.filter((t) => t.source === 'Voice' || t.source === 'QR').length / (tk.length || 1), fmt: 'pct', sub: 'no forms, no phone calls', icon: 'mic' },
      ])}
      <section class="panel mt fc-board"><div class="panel-h"><div><h3>Ticket board</h3><p>Drag a card to move it · the SLA clock updates live</p></div><div class="row gap-s">${V.ui.seg([{ id: 'kanban', label: 'Board' }, { id: 'list', label: 'List' }], hdView, 'fh-view')}</div></div><div class="panel-b" id="fh-main"></div></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Opened vs fixed', sub: 'Last 14 days', body: '<div class="chart" id="fh-c1"></div>' })}
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'Helpdesk performance this week', flush: true, body: '<div id="fh-cmp"></div>' }) : V.ui.panel({ title: 'Technician load', sub: 'Open jobs per person · auto-assignment picks the lightest queue', flush: true, body: '<div id="fh-tech"></div>' })}
      </div>
      ${V.ui.panel({ title: 'Automations', sub: 'What runs without anyone chasing it', flush: true, cls: 'mt', body: '<div id="fh-auto"></div>' })}`;

    const main = pg.body.querySelector('#fh-main');
    if (hdView === 'kanban') {
      const recentRes = V.sortBy(res.filter((t) => NOW() - t.resolvedAt < 48 * 3600e3), (t) => -t.resolvedAt);
      const cols = STAGES.map((s) => ({ id: s, label: s === 'Resolved' ? 'Resolved · 48 h' : s }));
      const pri = (t) => PRI.indexOf(t.priority) * 1e13 + dueAt(t);
      const items = [];
      STAGES.forEach((s) => { const l = s === 'Resolved' ? recentRes : V.sortBy(open.filter((t) => t.status === s), pri); items.push(...l.slice(0, 6)); cols.find((c) => c.id === s).more = Math.max(0, l.length - 6); });
      cols.forEach((c) => { const m = c.more; if (m) c.sub = () => `+${m} more`; });
      V.ui.kanban(main, { columns: cols, items, colOf: (t) => t.status, card, onMove: (t, col) => { if (col === 'Resolved') { resolveForm(t); return; } setStatus(t, col, col !== 'Open' && !t.assignee ? { assignee: (bestTech(t.schoolId, t.category) || {}).name || null } : {}); V.toast(`${t.no} → ${col}`, { tone: 'good' }); V.refresh(); }, onOpen: ticketDrawer });
    } else {
      main.classList.add('flush');
      V.ui.table(main, {
        rows: V.sortBy(tk, (t) => (isOpen(t) ? 1e14 - dueAt(t) : t.resolvedAt - 1e14), -1), pageSize: 10, search: 'Search number, problem, place, person…', searchKeys: ['no', 'title', 'location', 'assignee', 'raisedBy'],
        filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'status', label: 'Any status', options: STAGES }, { key: 'category', label: 'Any category', options: CATS }, { key: 'priority', label: 'Any priority', options: PRI }],
        columns: [
          { key: 'no', label: 'Ticket', sort: (t) => t.at, render: (t) => `<b style="font-weight:560" class="num nowrap">${V.esc(t.no)}</b><div class="muted nowrap" style="font-size:12px">${V.fmt.rel(t.at)} · ${V.esc(t.source)}</div>` },
          { key: 'title', label: 'Problem', render: (t) => `<div class="fc-pb"><span class="ico">${V.icon(CAT_ICON[t.category], 14)}</span><div style="min-width:0"><b class="ellip">${V.esc(t.title)}</b><small class="ellip">${V.esc(t.location)}${V.isGroup() ? ' · ' + short(t.schoolId) : ''}</small></div></div>` },
          { key: 'priority', label: 'Priority', sort: (t) => PRI.indexOf(t.priority), render: (t) => V.ui.badge(t.priority, PRI_TONE[t.priority], { dot: false }) },
          { key: 'assignee', label: 'Assignee', render: (t) => (t.assignee ? `<span class="ellip" style="display:block;max-width:180px">${V.esc(t.assignee)}</span>` : '<span class="muted">Unassigned</span>') },
          { key: 'sla', label: 'SLA', sort: (t) => (isOpen(t) ? dueAt(t) - NOW() : 1e12), render: (t) => `<span class="fc-sla ${slaTone(t)} nowrap" data-due="${t.id}">${slaTxt(t)}</span>` },
          { key: 'status', label: 'Status', render: (t) => V.ui.badge(t.status, t.status === 'Resolved' ? 'good' : t.status === 'On hold' ? 'warn' : 'info', { dot: false }) },
          { key: 'x', label: '', align: 'r', render: (t) => (isOpen(t) ? `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'user', tip: 'Assign', attrs: 'data-ract="asg"' })}${V.ui.btn('Resolve', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="res"' })}</div>` : '') },
        ],
        actions: { asg: (t, el) => assignMenu(el, t, () => V.refresh()), res: (t) => resolveForm(t) },
        selectable: true, bulk: [{ label: 'Assign by AI', icon: 'sparkles', run: (rows) => { const l = rows.filter((t) => isOpen(t) && !t.assignee); l.forEach((t) => { const x = bestTech(t.schoolId, t.category); if (x) setStatus(t, 'Assigned', { assignee: x.name }); }); V.toast(`${l.length} tickets assigned by category and workload`, { tone: 'good' }); V.refresh(); } }],
        onRow: ticketDrawer,
      });
    }
    // live SLA clocks
    const iv = setInterval(() => { if (!main.isConnected) { clearInterval(iv); return; } V.$$('[data-due]', main).forEach((el) => { const t = V.db.get('tickets', el.dataset.due); if (t) { el.className = `fc-sla ${slaTone(t)}${el.classList.contains('nowrap') ? ' nowrap' : ''}`; el.lastChild.textContent = slaTxt(t); } }); }, 20000);

    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const days = Array.from({ length: 14 }, (_, i) => V.addDays(d0, i - 13));
    // the last two days come from live tickets; older days are derived from the archive so the store stays small
    const BASE = { dwk: 4.2, ggn: 3.8, nda: 3.3, ddn: 3.1, lko: 1.9 }; const ids = scopeIds();
    const hist = (d, k) => V.sum(ids, (sid) => Math.round((BASE[sid] || 3) * (d.getDay() === 0 ? 0.15 : d.getDay() === 6 ? 0.55 : 1) * V.seeded(V.hash(`fac-h-${sid}-${V.iso(d)}-${k}`)).float(0.6, 1.4)));
    V.chart.bar(pg.body.querySelector('#fh-c1'), { labels: days.map((d) => V.fmt.date(d, 'short')), series: [{ name: 'Opened', values: days.map((d, i) => (i >= 12 ? tk.filter((t) => V.iso(new Date(t.at)) === V.iso(d)).length : hist(d, 'o'))), color: 'var(--s4)' }, { name: 'Fixed', values: days.map((d, i) => (i >= 12 ? res.filter((t) => V.iso(new Date(t.resolvedAt)) === V.iso(d)).length : hist(d, 'f'))), color: 'var(--s1)' }], height: 230, yTicks: 4 });
    if (V.isGroup()) {
      const all = V.db.all('tickets');
      pg.body.querySelector('#fh-cmp').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Open</th><th class="r">Past SLA</th><th class="r">Avg fix</th><th class="r">SLA met</th><th class="r">Per 100 students</th></tr></thead><tbody>${V.schools().map((s) => { const l = all.filter((t) => t.schoolId === s.id); const o = l.filter(isOpen); const r7 = l.filter((t) => !isOpen(t) && NOW() - t.resolvedAt < 7 * 864e5); const m = r7.length ? r7.filter(slaMet).length / r7.length : 1; return `<tr><td><div class="who"><span class="cx-code" style="background:${s.color}">${s.code}</span><b>${V.esc(s.short)}</b></div></td><td class="r num">${o.length}</td><td class="r">${o.filter(breached).length ? V.ui.badge(String(o.filter(breached).length), 'bad') : '<span class="muted">0</span>'}</td><td class="r num">${(Math.round((V.avg(r7, (t) => hrs(t.resolvedAt - t.at)) || 0) * 10) / 10).toFixed(1)} h</td><td class="r num" style="color:${m < 0.8 ? 'var(--warn)' : 'inherit'}">${Math.round(m * 100)}%</td><td class="r num">${(l.length / (studentsOf(s.id) / 100)).toFixed(1)}</td></tr>`; }).join('')}</tbody></table></div>`;
    } else {
      const sid = V.state.ui.school;
      pg.body.querySelector('#fh-tech').innerHTML = `<div class="list">${techs(sid).map((x) => { const n = loadOf(sid, x.name); const done = res7.filter((t) => t.assignee === x.name).length; return `<div class="li">${V.ui.avatar(x.name.split(' · ')[0], { size: 32 })}<div class="t"><b class="ellip">${V.esc(x.name)}</b><small>${V.esc(x.role)} · ${done} fixed this week</small></div>${V.ui.progress(n, { max: 6, w: 70, tone: n >= 4 ? 'bad' : n >= 2 ? 'warn' : 'good' })}<span class="num fc-load">${n}</span></div>`; }).join('')}</div>`;
    }
    autoPanel(pg.body.querySelector('#fh-auto'), [
      { id: 'triage', icon: 'sparkles', name: 'AI triage', rule: 'Every new ticket → category from the words used, priority from the risk, technician with the lightest queue', effect: () => `${tk.filter((t) => NOW() - t.at < 864e5).length} triaged in 24 h`, run: () => { const l = open.filter((t) => !t.assignee); l.forEach((t) => { const x = bestTech(t.schoolId, t.category); if (x) setStatus(t, 'Assigned', { assignee: x.name }); }); return l.length ? `${l.length} unassigned ticket${l.length > 1 ? 's' : ''} assigned` : 'Every open ticket already has an owner'; }, refresh: true },
      { id: 'sla', icon: 'alert', name: 'SLA escalation', rule: 'Ticket past SLA → estate manager; P1 past SLA or 2× SLA → principal', effect: () => `${br.length} escalated now`, run: () => { br.forEach((t) => { t.escalated = NOW(); }); V.save(); if (br.some((t) => t.priority === 'P1')) V.notify({ title: 'P1 ticket past SLA', text: br.filter((t) => t.priority === 'P1').map((t) => `${t.no} ${t.title}`).join('; '), tone: 'bad', icon: 'alert', href: 'facilities' }); return br.length ? `${br.length} breached ticket${br.length > 1 ? 's' : ''} escalated` : 'Nothing past SLA'; } },
      { id: 'dup', icon: 'copy', name: 'Duplicate merge', rule: 'Same fault, same place, within 72 h → merged into one ticket; three reports raise the priority', effect: () => `${V.sum(tk, (t) => (t.merged || []).length)} reports merged`, run: () => (dups.length ? `${dups.length} likely duplicate${dups.length > 1 ? 's' : ''} flagged for review` : 'No duplicates among open tickets') },
      { id: 'ppm', icon: 'calendar', name: 'Preventive maintenance', rule: 'Plant asset service due in 7 days → planned ticket to the AMC vendor', effect: () => `${V.db.scope('plantAssets', (a) => daysTo(a.nextService) <= 7).length} assets due`, run: () => { const due = V.db.scope('plantAssets', (a) => daysTo(a.nextService) <= 7 && !a.ppm); due.forEach((a) => { a.ppm = createTicket(a.schoolId, { title: `Scheduled service · ${a.name}`, category: a.type === 'AC' ? 'AC' : a.type === 'RO plant' || a.type === 'STP' ? 'Plumbing' : 'Electrical', priority: 'P3', loc: { label: a.location, block: null, floor: null }, raisedBy: 'Vidyora AI (schedule)', source: 'AI', assignee: a.vendor }).no; }); V.save(); return due.length ? `${due.length} service ticket${due.length > 1 ? 's' : ''} raised for AMC vendors` : 'No new services due this week'; }, refresh: true },
    ]);
    V.bind(root, {
      'fh-view': (el) => { hdView = el.dataset.v; V.refresh(); },
      'fh-assign': (el) => { const t = V.db.get('tickets', el.dataset.id); if (t) assignMenu(el, t, () => V.refresh()); },
    });
  }

  /* -------------------------------------------------------------- assets */
  function serviceForm(a) {
    V.ui.form({
      title: `Log service · ${V.esc(a.name)}`, sub: `${V.esc(a.location)} · ${V.esc(short(a.schoolId))} · ${V.esc(a.vendor)}`,
      voiceSample: `serviced by ${a.vendor}, work done ${({ 'DG set': 'oil, coolant and filters changed, load test passed', Lift: 'ropes and brakes checked, door sensor cleaned', 'RO plant': 'membrane flushed and pre-filters replaced', AC: 'filters cleaned and gas topped up in four units' })[a.type] || 'full service as per checklist, all readings normal'}, next service ${V.fmt.date(V.addDays(V.today, a.cycle))}`,
      values: { by: a.vendor, next: V.iso(V.addDays(V.today, a.cycle)) },
      fields: [
        { key: 'by', label: 'Serviced by', aliases: ['technician', 'vendor'] },
        { key: 'work', label: 'Work done', type: 'textarea', rows: 2, required: true, aliases: ['kaam', 'checklist'] },
        { key: 'next', label: 'Next service', type: 'date', aliases: ['next due', 'agli service'] },
      ],
      submitLabel: 'Save service record', submitIcon: 'check',
      onSubmit: (v) => {
        V.db.update('plantAssets', a.id, { lastService: V.iso(V.today), nextService: v.next || V.iso(V.addDays(V.today, a.cycle)), health: Math.max(a.health, 92), lastWork: v.work, ppm: null });
        V.log(`Service logged for ${a.name} (${short(a.schoolId)}): ${v.work}`, { module: ID, schoolId: a.schoolId });
        V.toast(`${a.name} serviced · next due ${V.fmt.date(v.next || V.addDays(V.today, a.cycle))}`, { tone: 'good' }); V.refresh();
      },
    });
  }
  const assetIcon = (t) => ({ Lift: 'layers', 'DG set': 'zap', Transformer: 'activity', 'RO plant': 'droplet', 'Fire extinguishers': 'shield', 'Fire hydrant': 'flame', 'Fire alarm panel': 'siren', AC: 'thermo', Solar: 'sun', STP: 'refresh' })[t] || 'wrench';
  const assetState = (a) => { const n = daysTo(a.nextService); return a.health < 60 ? ['Needs attention', 'bad'] : n < 0 ? [`Overdue ${-n} d`, 'bad'] : n <= 14 ? [`Due in ${n} d`, 'warn'] : ['OK', 'good']; };
  function renderAssets(root, pg, ctx) {
    const ids = scopeIds(); const plant = V.db.scope('plantAssets');
    const certs = ids.flatMap(certsOf); const certBad = certs.filter((c) => c.left == null || c.left <= 60);
    const over = plant.filter((a) => daysTo(a.nextService) < 0); const due = plant.filter((a) => { const n = daysTo(a.nextService); return n >= 0 && n <= 14; });
    const amc = plant.filter((a) => daysTo(a.amcTill) <= 45);
    const weak = plant.filter((a) => a.health < 75);
    const noc = V.sortBy(certs.filter((c) => c.key === 'B6' && c.left != null && c.left <= 60 && !c.filed), (c) => c.left)[0];
    const ins = [];
    if (noc) ins.push({ tone: 'bad', text: `**${short(noc.sid)} Fire NOC expires in ${noc.left} days** (${V.fmt.date(noc.rec.expires)}). Renewal needs drill records, extinguisher and hydrant service proof and the electrical audit — I've checked which of these are already on file.`, action: { label: 'Open renewal pack', icon: 'file', run: () => { renewPack(noc); return false; } } });
    const o = over[0]; if (o) ins.push({ tone: 'warn', text: `**${String(o.name)}** at ${short(o.schoolId)} is **${-daysTo(o.nextService)} days past its service**${o.meter ? ` (${o.meter})` : ''}. A missed DG service is the usual reason it fails on the day the grid goes.`, action: { label: 'Raise service ticket', icon: 'wrench', run: () => { const rec = createTicket(o.schoolId, { title: `Overdue service · ${o.name}`, category: 'Electrical', priority: 'P2', loc: { label: o.location, block: null, floor: null }, raisedBy: 'Vidyora AI (schedule)', source: 'AI', assignee: o.vendor }); o.ppm = rec.no; V.save(); later(); return `${rec.no} raised for ${o.vendor}`; } } });
    const w = weak.find((a) => a.note) || weak[0]; if (w) ins.push({ tone: 'info', text: `**${String(w.name)}** (${short(w.schoolId)}) health is down to **${w.health}%**${w.note ? ` — ${String(w.note.toLowerCase())}` : ''}. Worth a vendor inspection before the next exam week.`, action: { label: 'Book inspection', icon: 'calendar', run: () => { const rec = createTicket(w.schoolId, { title: `Inspection · ${w.name}`, category: 'Electrical', priority: 'P3', loc: { label: w.location, block: null, floor: null }, raisedBy: 'Vidyora AI (health)', source: 'AI', assignee: w.vendor }); later(); return `${rec.no} · ${w.vendor} asked to inspect`; } } });
    else if (amc.length) ins.push({ tone: 'info', text: `${amc.length} AMC${amc.length > 1 ? 's' : ''} end within 45 days — ${amc.slice(0, 2).map((a) => `${String(a.name)} (${short(a.schoolId)})`).join(', ')}.` });
    V.ai.strip(pg.ai, ins.slice(0, 3));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Plant assets', value: plant.length, sub: `${V.sum(plant.filter((a) => a.type === 'Fire extinguishers'), (a) => a.units || 0)} extinguishers in ${plant.filter((a) => a.type === 'Fire extinguishers').length} blocks`, icon: 'layers' },
        { label: 'Service overdue', value: over.length, sub: `${due.length} due in 14 days`, icon: 'wrench' },
        { label: 'AMC ending in 45 days', value: amc.length, sub: 'renewal quotes needed', icon: 'file' },
        { label: 'Certificates at risk', value: certBad.length, sub: 'expired, missing or < 60 days', icon: 'award' },
        { label: 'Average health', value: Math.round(V.avg(plant, (a) => a.health) || 0) / 100, fmt: 'pct', sub: 'from service logs and meters', icon: 'heart-pulse' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Statutory certificates', sub: V.isGroup() ? 'Fire, lift, building, water, electrical — every campus' : 'Shared with the compliance register', flush: true, body: '<div id="fa-cert"></div>' })}
        ${V.ui.panel({ title: 'Service calendar', sub: 'Next 8 weeks · overdue in red', body: '<div class="chart" id="fa-c1"></div>' })}
      </div>
      <section class="panel mt" id="fa-tbl"></section>`;
    const cHost = pg.body.querySelector('#fa-cert');
    if (V.isGroup()) {
      cHost.innerHTML = `<div class="twrap"><table class="tbl fc-cm"><thead><tr><th>Certificate</th>${ids.map((s) => `<th class="c">${V.esc(code(s))}</th>`).join('')}</tr></thead><tbody>${CERT_KEYS.map(([k, label]) => `<tr><td><b style="font-weight:560">${label}</b></td>${ids.map((s) => { const c = certsOf(s).find((x) => x.key === k); if (!c) return '<td class="c muted">—</td>'; const tone = c.left == null || c.left < 0 ? 'bad' : c.left <= 60 ? 'warn' : 'good'; return `<td class="c"><button type="button" class="fc-cell ${tone}" data-act="fa-cert" data-id="${c.id}" data-tip="${V.esc(`${label} · ${short(s)} · ${c.left == null ? 'missing' : c.left < 0 ? 'expired' : c.left + ' days left'}`)}">${c.left == null ? '—' : c.left < 0 ? 'Exp' : c.left > 365 ? Math.round(c.left / 365) + 'y' : c.left + 'd'}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    } else {
      cHost.innerHTML = `<div class="list">${V.sortBy(certs, (c) => (c.left == null ? -1e4 : c.left)).map((c) => `<div class="li"><span class="ico ${c.left == null || c.left < 0 ? 'bad' : c.left <= 60 ? 'warn' : 'good'}">${V.icon(c.icon, 16)}</span><div class="t"><b>${c.label}</b><small class="ellip">${c.ref ? V.esc(c.ref) + ' · ' : ''}${V.esc(c.auth)}${c.filed ? ' · renewal filed ' + V.fmt.rel(c.filed) : ''}</small></div>${expBadge(c.left)}${c.left == null || c.left <= 60 ? (c.filed ? V.ui.btn('Mark renewed', { kind: 'soft', size: 'xs', act: 'fa-renewed', id: c.id }) : V.ui.btn('Renew', { kind: 'soft', size: 'xs', act: 'fa-cert', id: c.id })) : ''}</div>`).join('') || V.ui.empty('Certificates load from the compliance register', 'award')}</div>`;
    }
    const wk = Array.from({ length: 8 }, (_, i) => i); const svcN = [over.length, ...wk.slice(1).map((i) => plant.filter((a) => { const n = daysTo(a.nextService); return n >= (i - 1) * 7 && n < i * 7; }).length)];
    V.chart.bar(pg.body.querySelector('#fa-c1'), { labels: ['Overdue', 'This week', ...wk.slice(2).map((i) => V.fmt.date(V.addDays(V.today, (i - 1) * 7), 'short'))], series: [{ name: 'Services', values: svcN, colors: ['var(--bad)', ...wk.slice(1).map(() => 'var(--s1)')] }], height: 250, ...((top) => (top <= 6 ? { max: top, yTicks: top } : { max: Math.ceil(top / 4) * 4, yTicks: 4 }))(Math.max(4, Math.ceil(Math.max(...svcN) * 1.15))) });
    V.ui.table(pg.body.querySelector('#fa-tbl'), {
      rows: V.sortBy(plant, (a) => daysTo(a.nextService)), pageSize: 10, search: 'Search asset, place, vendor…', searchKeys: ['name', 'location', 'vendor', 'type'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'type', label: 'Any type', options: [...new Set(plant.map((a) => a.type))] }, { key: 'st', label: 'Any state', options: ['Overdue', 'Due soon', 'OK'], test: (a, v) => { const n = daysTo(a.nextService); return v === 'Overdue' ? n < 0 : v === 'Due soon' ? n >= 0 && n <= 14 : n > 14; } }],
      columns: [
        { key: 'name', label: 'Asset', sort: true, render: (a) => `<div class="fc-pb"><span class="ico">${V.icon(assetIcon(a.type), 14)}</span><div style="min-width:0"><b class="ellip">${V.esc(a.name)}</b><small class="ellip">${V.esc(a.location)}${V.isGroup() ? ' · ' + short(a.schoolId) : ''}${a.units ? ' · ' + a.units + ' units' : ''}</small></div></div>` },
        { key: 'vendor', label: 'AMC', render: (a) => `<span class="ellip" style="display:block;max-width:190px">${V.esc(a.vendor)}</span><div class="muted nowrap" style="font-size:12px${daysTo(a.amcTill) <= 45 ? ';color:var(--warn)' : ''}">till ${V.fmt.date(a.amcTill, 'short')}</div>` },
        { key: 'lastService', label: 'Last service', sort: true, render: (a) => `<span class="nowrap">${V.fmt.date(a.lastService, 'short')}</span>` },
        { key: 'nextService', label: 'Next', sort: true, render: (a) => `<span class="nowrap">${V.fmt.date(a.nextService, 'short')}</span>` },
        { key: 'health', label: 'Health', sort: true, render: (a) => `<div class="row gap-s">${V.ui.progress(a.health, { max: 100, w: 60, tone: a.health >= 80 ? 'good' : a.health >= 65 ? 'warn' : 'bad' })}<span class="num">${a.health}%</span></div>` },
        { key: 'st', label: 'State', render: (a) => { const [l, t] = assetState(a); return V.ui.badge(l, t, { dot: false }) + (a.ppm ? `<div class="muted" style="font-size:12px">${V.esc(a.ppm)}</div>` : ''); } },
        { key: 'x', label: '', align: 'r', render: () => V.ui.btn('Log service', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="svc"' }) },
      ],
      actions: { svc: (a) => serviceForm(a) },
      onRow: (a) => V.ui.drawer({ head: `<span class="ico fc-hico">${V.icon(assetIcon(a.type), 20)}</span>`, title: V.esc(a.name), sub: `${V.esc(a.location)} · ${V.esc(short(a.schoolId))}`, body: V.ui.kv([['Type', V.esc(a.type)], ['AMC vendor', V.esc(a.vendor)], ['AMC valid till', V.fmt.date(a.amcTill)], ['Service cycle', `Every ${a.cycle} days`], ['Last service', V.fmt.date(a.lastService) + (a.lastWork ? ' · ' + V.esc(a.lastWork) : '')], ['Next service', V.fmt.date(a.nextService)], ['Health', `${a.health}%${a.note ? ' · ' + V.esc(a.note) : ''}`], a.meter ? ['Meter', V.esc(a.meter)] : null, a.units ? ['Units', String(a.units)] : null]), actions: [{ label: 'Raise ticket', kind: 'soft', icon: 'wrench', onClick: () => setTimeout(() => raiseForm({ schoolId: a.schoolId, issue: `${a.name} — `, location: a.location }), 60) }, { label: 'Log service', icon: 'check', onClick: () => setTimeout(() => serviceForm(a), 60) }] }),
    });
    const certById = (id) => certs.find((c) => c.id === id);
    V.bind(root, {
      'fa-cert': (el) => { const c = certById(el.dataset.id); if (!c) return; if (c.left != null && c.left > 60) { V.toast(`${c.label} · ${short(c.sid)} valid till ${V.fmt.date(c.rec.expires)} (${c.ref || 'no ref'})`, { tone: 'info' }); return; } renewPack(c); },
      'fa-renewed': (el) => { const c = certById(el.dataset.id); if (c) renewForm(c); },
    });
  }

  /* ----------------------------------------------------------- utilities */
  function renderUtilities(root, pg, ctx) {
    const ids = scopeIds(); if (!utSid || !ids.includes(utSid)) utSid = V.isGroup() ? 'dwk' : ids[0];
    const N = 30; const days = Array.from({ length: N }, (_, i) => i - N + 1);
    const series = ids.map((sid) => ({ sid, d: days.map((o) => util(sid, o)) }));
    const sumDay = (i, k) => V.sum(series, (s) => s.d[i][k]);
    const yest = N - 2; const m = days.map((_, i) => i);
    const kwhM = V.sum(m, (i) => sumDay(i, 'kwh')), solarM = V.sum(m, (i) => sumDay(i, 'solar')), waterM = V.sum(m, (i) => sumDay(i, 'water')), dieselM = V.sum(m, (i) => sumDay(i, 'diesel'));
    const cost = (kwhM - solarM) * TARIFF + dieselM * 94 + waterM * 48;
    const anState = V.kv('facAnom', {}) || {};
    const anoms = ids.map((s) => ANOM[s]).filter((a) => a && !(anState[a.id] && anState[a.id].done));
    const tipSt = V.kv('facTips', {}) || {};
    const cur = series.find((s) => s.sid === utSid) || series[0];
    const tipsLeft = TIPS.filter((t) => !tipSt[`${cur.sid}-${t.id}`]);
    const ins = anoms.slice(0, 2).map((a) => { const sid = ids.find((s) => ANOM[s] === a); return { tone: a.pri === 'P2' ? 'warn' : 'info', text: `**${String(a.title)}**${V.isGroup() ? ' (' + short(sid) + ')' : ''}. ${String(a.detail)}`, action: a.auto ? { label: a.auto, icon: 'clock', run: () => { anState[a.id] = { done: true, at: NOW(), how: 'auto' }; V.kvSet('facAnom', anState); V.log(`Utility anomaly handled by schedule: ${a.title} → ${a.auto}`, { module: ID, schoolId: sid }); later(); return `${a.auto} — saving about ${V.fmt.inr(a.save)} a month`; } } : { label: 'Raise ticket', icon: 'wrench', run: () => { const rec = createTicket(sid, { title: a.title.split(' — ')[0], category: a.cat, priority: a.pri, loc: { label: a.loc, block: (a.loc.match(/Block ([A-D])/) || [])[1] || null, floor: 0 }, raisedBy: 'Vidyora AI (meters)', source: 'AI' }); anState[a.id] = { done: true, at: NOW(), ticket: rec.no }; V.kvSet('facAnom', anState); later(); return `${rec.no} raised · ${rec.assignee ? plain(rec.assignee) + ' assigned' : 'estate team notified'}`; } }, secondary: { label: 'Dismiss', run: () => { anState[a.id] = { done: true, at: NOW(), how: 'dismissed' }; V.kvSet('facAnom', anState); V.log(`Utility anomaly dismissed: ${a.title}`, { module: ID, schoolId: sid }); V.refresh(); } } }; });
    const solarShare = solarM / (kwhM || 1);
    if (ins.length < 3) ins.push({ tone: 'good', text: `Solar covered **${Math.round(solarShare * 100)}%** of power this month — ${V.fmt.inr(Math.round(solarM * TARIFF / 100) * 100)} not paid to the grid.${tipsLeft.length ? ` ${tipsLeft.length} more saving${tipsLeft.length > 1 ? 's are' : ' is'} available below.` : ''}` });
    V.ai.strip(pg.ai, ins);
    const today = series.map((s) => s.d[N - 1]);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Power yesterday', value: sumDay(yest, 'kwh'), suffix: 'kWh', sub: `${Math.round((sumDay(yest, 'solar') / (sumDay(yest, 'kwh') || 1)) * 100)}% from solar`, icon: 'zap' },
        { label: 'Solar this month', value: solarShare, fmt: 'pct', sub: `${V.fmt.num(solarM)} kWh generated`, icon: 'sun' },
        { label: 'Water yesterday', value: Math.round(sumDay(yest, 'water')), suffix: 'kL', sub: `${Math.round((sumDay(yest, 'water') * 1000) / V.sum(ids, studentsOf))} L per student`, icon: 'droplet' },
        { label: 'Diesel this month', value: dieselM, suffix: 'L', sub: `${Math.round(dieselM / 17)} DG run hours`, icon: 'flame' },
        { label: 'Utility cost, 30 days', value: cost, fmt: 'inrc', sub: `${V.fmt.inr(Math.round(cost / V.sum(ids, studentsOf)))} per student · power, diesel, water`, icon: 'rupee' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Power: grid vs solar', sub: 'kWh per day · last 30 days', body: '<div class="chart" id="fu-c1"></div>' })}
        ${V.ui.panel({ title: 'Anomalies', sub: 'Meters compared with the campus’s own normal', flush: true, body: `<div class="list">${ids.map((s) => ANOM[s]).filter(Boolean).map((a) => { const sid = ids.find((s) => ANOM[s] === a); const st = anState[a.id]; return `<div class="li"><span class="ico ${st ? 'good' : a.pri === 'P2' ? 'warn' : 'info'}">${V.icon(st ? 'check' : a.icon, 16)}</span><div class="t"><b class="fc-2l">${V.esc(a.title)}</b><small>${V.isGroup() ? short(sid) + ' · ' : ''}${st ? (st.ticket ? `Ticket ${st.ticket}` : st.how === 'auto' ? 'Fixed by schedule' : 'Dismissed') + ' · ' + V.fmt.rel(st.at) : `≈ ${V.fmt.inr(a.save)} a month at stake`}</small></div>${st ? '' : V.ui.btn(a.auto ? 'Fix' : 'Raise ticket', { kind: 'soft', size: 'xs', act: 'fu-anom', id: sid })}</div>`; }).join('')}</div>${V.isGroup() ? '' : todayBox(cur.sid)}` })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Water', sub: 'Kilolitres per day', body: '<div class="chart" id="fu-c2"></div>' })}
        ${ANOM[cur.sid] && ANOM[cur.sid].chart === 'water' ? V.ui.panel({ title: `Last night's water flow · ${V.esc(short(cur.sid))} Block C`, sub: 'Litres per hour — the building was empty from 7 pm to 6 am', body: '<div class="chart" id="fu-c3"></div>' }) : V.ui.panel({ title: 'Diesel', sub: 'Litres per day — DG runs during grid cuts', body: '<div class="chart" id="fu-c3"></div>' })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Savings Vidyora found', sub: V.isGroup() ? `${V.esc(short(cur.sid))} shown · pick a campus to see its own` : `${V.esc(short(cur.sid))} · each a schedule or a setting, not a purchase`, flush: true, body: `<div class="list">${TIPS.map((t) => { const on = tipSt[`${cur.sid}-${t.id}`]; const amt = Math.round(V.sum(cur.d, (d) => d.kwh) * t.save * TARIFF / 100) * 100; return `<div class="li"><span class="ico ${on ? 'good' : 'ai'}">${V.icon(on ? 'check' : t.icon, 16)}</span><div class="t"><b class="fc-2l">${V.esc(t.title)}</b><small>${on ? 'Applied ' + V.fmt.rel(on) + ' · saving tracked on the meter' : `≈ ${V.fmt.inr(amt)} a month`}</small></div>${on ? '' : V.ui.btn('Apply', { kind: 'soft', size: 'xs', act: 'fu-tip', id: t.id })}</div>`; }).join('')}</div>` })}
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'Last 30 days, normalised per student', flush: true, body: '<div id="fu-cmp"></div>' }) : V.ui.panel({ title: 'Automations', sub: 'Meter rules that run on their own', flush: true, body: '<div id="fu-auto"></div>' })}
      </div>
      ${V.isGroup() ? V.ui.panel({ title: 'Automations', sub: 'Meter rules that run on their own', flush: true, cls: 'mt', body: '<div id="fu-auto"></div>' }) : ''}`;
    const lab = days.map((o) => V.fmt.date(V.addDays(V.today, o), 'short'));
    V.chart.bar(pg.body.querySelector('#fu-c1'), { labels: lab, series: [{ name: 'Grid', values: m.map((i) => sumDay(i, 'kwh') - sumDay(i, 'solar')), color: 'var(--s1)' }, { name: 'Solar', values: m.map((i) => sumDay(i, 'solar')), color: 'var(--s4)' }], stacked: true, height: V.isGroup() ? 380 : 260, max: Math.ceil(Math.max(...m.map((i) => sumDay(i, 'kwh'))) * 1.12 / 1000) * 1000, yTicks: 4 });
    V.chart.line(pg.body.querySelector('#fu-c2'), { labels: lab.slice(1), series: [{ name: 'Water kL', values: m.slice(1).map((i) => Math.round(sumDay(i, 'water'))), color: 'var(--s3)' }], height: 220, area: true });
    if (ANOM[cur.sid] && ANOM[cur.sid].chart === 'water') {
      const hh = Array.from({ length: 24 }, (_, h) => (h + 18) % 24); const done = anState[ANOM[cur.sid].id] && anState[ANOM[cur.sid].id].ticket;
      V.chart.bar(pg.body.querySelector('#fu-c3'), { labels: hh.map((h) => String(h).padStart(2, '0')), series: [{ name: 'Litres', values: hh.map((h) => (h >= 1 && h < 4 && !done ? 590 + (V.hash('nf' + h) % 70) : h >= 19 || h < 6 ? 25 + (V.hash('nf' + h) % 30) : 900 + (V.hash('nf' + h) % 900))), colors: hh.map((h) => (h >= 1 && h < 4 && !done ? 'var(--bad)' : 'var(--s3)')) }], height: 220, yTicks: 4 });
    } else V.chart.bar(pg.body.querySelector('#fu-c3'), { labels: lab, series: [{ name: 'Diesel L', values: m.map((i) => sumDay(i, 'diesel')), color: 'var(--s5)' }], height: 220, yTicks: 4 });
    if (V.isGroup()) {
      pg.body.querySelector('#fu-cmp').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">kWh / student</th><th class="r">Solar</th><th class="r">Water L / student / day</th><th class="r">Diesel L</th></tr></thead><tbody>${series.map((s) => { const k = V.sum(s.d, (d) => d.kwh), so = V.sum(s.d, (d) => d.solar), w = V.sum(s.d, (d) => d.water), di = V.sum(s.d, (d) => d.diesel); const sc = V.schoolOf(s.sid); return `<tr><td><div class="who"><span class="cx-code" style="background:${sc.color}">${sc.code}</span><b>${V.esc(sc.short)}</b></div></td><td class="r num">${(k / studentsOf(s.sid)).toFixed(1)}</td><td class="r num">${Math.round((so / k) * 100)}%</td><td class="r num">${Math.round((w * 1000) / studentsOf(s.sid) / N)}</td><td class="r num">${di}</td></tr>`; }).join('')}</tbody></table></div>`;
    }
    autoPanel(pg.body.querySelector('#fu-auto'), [
      { id: 'night', icon: 'droplet', name: 'Night-flow watch', rule: 'Water flow above 150 L/h between 11 pm and 5 am → leak alert and a P2 plumbing ticket', effect: () => `${anoms.filter((a) => a.chart === 'water').length} active alert${anoms.filter((a) => a.chart === 'water').length === 1 ? '' : 's'}`, run: () => (anoms.some((a) => a.chart === 'water') ? 'Night flow still above normal — alert re-sent to the estate manager' : 'Night flow normal on every campus') },
      { id: 'acoff', icon: 'thermo', name: 'AC auto-off', rule: 'Rooms with no timetable period after 3:30 pm → ACs switched off through the smart breaker', effect: () => `${ids.length * 18} ACs on schedule`, run: () => `${ids.length * 3} ACs left running were switched off` },
      { id: 'dg', icon: 'zap', name: 'DG changeover audit', rule: 'DG running more than 10 min after grid returns → alert and diesel cost logged', effect: () => `${dieselM} L logged this month`, run: () => 'Changeover checked on every DG — all back on grid' },
    ]);
    V.bind(root, {
      'fu-anom': (el) => { const a = ANOM[el.dataset.id]; if (!a) return; const sid = el.dataset.id; if (a.auto) { anState[a.id] = { done: true, at: NOW(), how: 'auto' }; V.kvSet('facAnom', anState); V.log(`Utility anomaly handled by schedule: ${a.title} → ${a.auto}`, { module: ID, schoolId: sid }); V.toast(`${a.auto} · saving about ${V.fmt.inr(a.save)} a month`, { tone: 'good' }); V.refresh(); return; } const rec = createTicket(sid, { title: a.title.split(' — ')[0], category: a.cat, priority: a.pri, loc: { label: a.loc, block: (a.loc.match(/Block ([A-D])/) || [])[1] || null, floor: 0 }, raisedBy: 'Vidyora AI (meters)', source: 'AI' }); anState[a.id] = { done: true, at: NOW(), ticket: rec.no }; V.kvSet('facAnom', anState); V.toast(`**${rec.no}** raised · ${rec.assignee ? plain(rec.assignee) + ' assigned' : 'estate team notified'}`, { tone: 'good' }); V.refresh(); },
      'fu-tip': (el) => { const t = TIPS.find((x) => x.id === el.dataset.id); if (!t) return; V.kv('facTips', () => ({}))[`${cur.sid}-${t.id}`] = NOW(); V.save(); V.log(`Energy saving applied at ${short(cur.sid)}: ${t.title}`, { module: ID, schoolId: cur.sid }); V.toast(`Applied at ${short(cur.sid)} · the meter will show the saving from tomorrow`, { tone: 'good' }); V.refresh(); },
    });
  }

  /* -------------------------------------------------------- housekeeping */
  function renderHk(root, pg, ctx) {
    const ids = scopeIds(); const all = ids.map((sid) => ({ sid, areas: areasOf(sid) }));
    const flat = all.flatMap((x) => x.areas.map((a) => Object.assign(a, { sid: x.sid })));
    const due = V.sortBy(flat.filter((a) => a.due), (a) => -(a.ago - a.freq)); const comp = V.sum(flat, (a) => a.complaints);
    const hkStaff = V.db.where('staff', (s) => ids.includes(s.schoolId) && s.role === 'Housekeeping');
    const blocks = all.flatMap((x) => blocksOf(x.sid).map((b) => ({ sid: x.sid, b, areas: x.areas.filter((a) => a.block === b.id) })).filter((y) => y.areas.length));
    blocks.forEach((y) => { y.score = scoreOf(y.areas); });
    const worst = V.sortBy(blocks, (y) => y.score)[0];
    const hot = flat.filter((a) => a.complaints >= 2)[0];
    const fix = (list) => { const st = V.kv('facHk', () => ({})); list.forEach((a) => { st[a.id] = NOW() - 4 * 60e3; }); V.save(); };
    V.ai.strip(pg.ai, [
      hot ? { tone: 'bad', text: `**${String(hot.name)}, ${blockName(hot.sid, hot.block)}**${V.isGroup() ? ' (' + short(hot.sid) + ')' : ''} missed ${hot.missed || 1} round${hot.missed > 1 ? 's' : ''} and got **${hot.complaints} student complaints** by QR (“no soap”, “not cleaned”). Sending the supervisor now and adding an extra round before lunch usually clears it.`, action: { label: 'Send supervisor & add round', icon: 'send', run: () => { fix([hot]); V.log(`Housekeeping supervisor sent to ${hot.name}, ${blockName(hot.sid, hot.block)}; extra round added before lunch`, { module: ID, schoolId: hot.sid }); later(); return 'Supervisor on the way · extra 12:15 round added'; } } } : null,
      due.length ? { tone: 'warn', text: `**${due.length} area${due.length > 1 ? 's' : ''} overdue** for a cleaning round — ${due.slice(0, 3).map((a) => `${String(a.name.toLowerCase())} (${blockName(a.sid, a.block)}, ${a.ago - a.freq} min late)`).join(', ')}.`, action: { label: 'Ping housekeeping team', icon: 'bell', run: () => { fix(due); V.log(`Housekeeping pinged for ${due.length} overdue area(s); rounds logged`, { module: ID }); later(); return `${due.length} rounds completed within 10 minutes of the ping`; } } } : { tone: 'good', text: 'Every washroom and corridor was cleaned on schedule today.' },
      worst ? { tone: 'info', text: `Lowest hygiene score: **${blockName(worst.sid, worst.b.id)}${V.isGroup() ? ' · ' + short(worst.sid) : ''}** at **${worst.score}**. Scores blend on-time QR scans, missed rounds and student feedback; anything under 80 is flagged to the principal on Fridays.` } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Hygiene score', value: Math.round(V.avg(blocks, (y) => y.score) || 0), suffix: '/ 100', sub: `${blocks.length} blocks`, icon: 'leaf' },
        { label: 'Rounds on time', value: 1 - due.length / (flat.length || 1), fmt: 'pct', sub: 'QR scanned within schedule', icon: 'qr' },
        { label: 'Overdue now', value: due.length, sub: 'areas past their round', icon: 'clock' },
        { label: 'Student feedback', value: comp, sub: 'complaints via QR today', icon: 'message' },
        { label: 'Housekeeping staff', value: hkStaff.filter((s) => s.today === 'P').length, suffix: `/ ${hkStaff.length}`, sub: 'present today', icon: 'users' },
      ])}
      <div class="grid g-21 mt">
        <section class="panel" id="fk-blocks"><div class="panel-h"><div><h3>${V.isGroup() ? 'Blocks that need attention' : 'Blocks and rounds'}</h3><p>${V.isGroup() ? 'Lowest-scoring blocks across the group, worst areas first' : 'Washrooms every 2 h, corridors every 3 h, classrooms twice a day'} · tap an area for its checklist</p></div></div><div class="panel-b"><div class="fk-grid">${(V.isGroup() ? V.sortBy(blocks, (y) => y.score).slice(0, 8) : blocks).map((y) => { const show = V.isGroup() ? V.sortBy(y.areas, (a) => -(a.complaints * 1e3 + (a.ago - a.freq))).slice(0, 3) : y.areas; return `<div class="fk-b"><div class="fk-bh">${V.chart.ring(y.score / 100, { size: 46, stroke: 5, color: y.score >= 85 ? 'var(--good)' : y.score >= 75 ? 'var(--warn)' : 'var(--bad)' })}<div><b>${V.esc(blockName(y.sid, y.b.id))}${V.isGroup() ? ' · ' + V.esc(short(y.sid)) : ''}</b><small>Score ${y.score} · ${y.areas.filter((a) => a.due).length ? y.areas.filter((a) => a.due).length + ' overdue' : 'all on time'}</small></div></div>${show.map((a) => `<button type="button" class="fk-a${a.due ? ' due' : ''}" data-act="fk-area" data-id="${a.id}"><span>${V.esc(a.name)}</span><em>${a.closed ? `last round ${tm(a.lastAt)}` : agoTxt(a.ago)}${a.complaints ? ` · ${a.complaints} complaint${a.complaints > 1 ? 's' : ''}` : ''}</em></button>`).join('')}${show.length < y.areas.length ? `<small class="fk-more">${y.areas.length - show.length} more areas · ${y.areas.filter((a) => !a.due).length} on schedule</small>` : ''}</div>`; }).join('')}</div></div></section>
        ${V.ui.panel({ title: 'Overdue rounds', sub: 'Log the scan when the cleaner confirms', flush: true, body: `<div class="list">${due.slice(0, 9).map((a) => `<div class="li"><span class="ico warn">${V.icon('clock', 15)}</span><div class="t"><b class="ellip">${V.esc(a.name)}</b><small>${blockName(a.sid, a.block)}${V.isGroup() ? ' · ' + short(a.sid) : ''} · ${agoTxt(a.ago - a.freq).replace(' ago', '')} late</small></div>${V.ui.btn('Log scan', { kind: 'soft', size: 'xs', icon: 'scan', act: 'fk-scan', id: a.id })}</div>`).join('') || `<div class="li"><span class="ico good">${V.icon('check', 16)}</span><div class="t"><b>Nothing overdue</b><small>All rounds on time</small></div></div>`}</div>` })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Washroom rounds today', sub: 'Staggered 2-hour rounds · solid = scanned on time, faded = missed, empty = no round due', body: '<div id="fk-heat"></div>' })}
        ${V.ui.panel({ title: V.isGroup() ? 'Hygiene by campus' : 'Hygiene by block', sub: 'Score out of 100', body: '<div id="fk-c2"></div>' })}
      </div>
      ${V.ui.panel({ title: 'Automations', sub: 'Housekeeping rules', flush: true, cls: 'mt', body: '<div id="fk-auto"></div>' })}`;
    const wash = flat.filter((a) => a.kind === 'Washroom').slice(0, 10); const hours = Array.from({ length: 11 }, (_, i) => 7 + i); const nowH = new Date().getHours() < 8 || new Date().getDay() === 0 ? 17 : new Date().getHours();
    V.chart.heat(pg.body.querySelector('#fk-heat'), { rows: wash.map((a) => `${blockName(a.sid, a.block).replace('Block ', '')} · ${a.name.split(' · ')[0].replace("' washroom", '').replace(' washrooms', '')}${a.name.includes('floor') ? ' ' + a.name.split(' · ')[1].split(' ')[0] : ''}`), cols: hours.map((h) => String(h)), value: (ri, ci) => { const a = wash[ri]; const h = hours[ci]; if (h > nowH || (h + (V.hash(a.id) % 2)) % 2) return null; const lastSlot = h + 2 > nowH; return (lastSlot && a.due) || (!lastSlot && V.hash(a.id + h) % 11 === 0) ? 0 : 1; }, min: 0, max: 1, fmt: (v) => (v ? 'round done on time' : 'round missed') });
    const byC = V.isGroup() ? ids.map((sid) => ({ label: short(sid), value: Math.round(V.avg(blocks.filter((y) => y.sid === sid), (y) => y.score)) })) : blocks.map((y) => ({ label: blockName(y.sid, y.b.id), value: y.score }));
    V.chart.hbar(pg.body.querySelector('#fk-c2'), { items: byC.map((x) => ({ label: x.label, value: x.value, display: String(x.value), color: x.value >= 85 ? 'var(--good)' : x.value >= 75 ? 'var(--s1)' : 'var(--s4)' })), max: 100 });
    autoPanel(pg.body.querySelector('#fk-auto'), [
      { id: 'hkmiss', icon: 'clock', name: 'Missed-round alert', rule: 'No QR scan 20 min after a round is due → push to the cleaner, then the supervisor at 40 min', effect: () => `${due.length} open`, run: () => { fix(due); return due.length ? `${due.length} overdue area${due.length > 1 ? 's' : ''} scanned after the ping` : 'Every round on time'; }, refresh: true },
      { id: 'hkfeed', icon: 'message', name: 'Student feedback routing', rule: 'Two QR complaints on one washroom in an hour → supervisor visit and a housekeeping ticket', effect: () => `${comp} complaint${comp === 1 ? '' : 's'} today`, run: () => (hot ? `Supervisor sent to ${hot.name}` : 'No washroom crossed the complaint threshold') },
    ]);
    const byId = (id) => flat.find((a) => a.id === id);
    V.bind(root, {
      'fk-scan': (el) => { const a = byId(el.dataset.id); if (!a) return; fix([a]); V.log(`Cleaning round logged: ${a.name}, ${blockName(a.sid, a.block)} (${short(a.sid)})`, { module: ID, schoolId: a.sid }); V.toast(`Round logged · ${a.name}`, { tone: 'good' }); V.refresh(); },
      'fk-area': (el) => {
        const a = byId(el.dataset.id); if (!a) return; const cleaners = hkStaff.filter((s) => s.schoolId === a.sid); const who = cleaners.length ? cleaners[V.hash(a.id) % cleaners.length].name : 'Housekeeping';
        const items = HK_ITEMS[a.kind] || []; const last = NOW() - a.ago * 60e3;
        V.ui.drawer({ title: `${V.esc(a.name)}`, sub: `${V.esc(blockName(a.sid, a.block))} · ${V.esc(short(a.sid))} · every ${a.freq / 60} h`, body: `${V.ui.kv([['Last round', `${V.fmt.time(last)} · ${a.ago} min ago`], ['Cleaner', V.esc(who)], ['Next due', a.due ? `<span style="color:var(--warn)">${a.ago - a.freq} min late</span>` : `in ${a.freq - a.ago} min`], ['Rounds today', String(a.rounds)], ['Student feedback', a.complaints ? `${a.complaints} complaint${a.complaints > 1 ? 's' : ''} by QR` : 'None']])}<div class="mt"><small class="fc-lbl">Checklist at the last round</small>${items.map((it, i) => { const ok = !(a.complaints && i === 1); return `<div class="fc-mr">${V.icon(ok ? 'check-circle' : 'x-circle', 14)}<span>${it}</span><em>${ok ? V.fmt.time(last + i * 60e3) : 'Not ticked'}</em></div>`; }).join('')}</div>`, actions: [{ label: 'Raise ticket', kind: 'soft', icon: 'wrench', onClick: () => setTimeout(() => raiseForm({ schoolId: a.sid, issue: a.kind === 'Washroom' ? 'Washroom needs deep cleaning' : 'Area needs cleaning', location: `${a.name.split(' · ')[0]} ${blockName(a.sid, a.block)} ${a.name.split(' · ')[1] || ''}`, category: 'Housekeeping' }), 60) }, { label: 'Log scan now', icon: 'scan', onClick: () => { fix([a]); V.log(`Cleaning round logged: ${a.name}, ${blockName(a.sid, a.block)}`, { module: ID, schoolId: a.sid }); V.toast(`Round logged · ${a.name}`, { tone: 'good' }); V.refresh(); } }] });
      },
    });
  }

  /* ------------------------------------------------------------ bookings */
  function renderBookings(root, pg, ctx) {
    const ids = scopeIds(); if (!bkSid || !ids.includes(bkSid)) bkSid = V.isGroup() ? V.activeSchoolId() : ids[0];
    const sid = bkSid; const res = resourcesOf(sid); const mon = monday(bkWeek); const wdays = Array.from({ length: 6 }, (_, i) => V.addDays(mon, i));
    const bk = V.db.where('roomBookings', (b) => b.schoolId === sid && b.status !== 'Cancelled');
    const wk = bk.filter((b) => b.date >= V.iso(wdays[0]) && b.date <= V.iso(wdays[5]));
    const pend = V.sortBy(V.db.scope('roomBookings', (b) => b.status === 'Pending' && b.date >= V.iso(V.today)), (b) => b.date + b.from);
    const useOf = (name) => V.sum(wk.filter((b) => b.resource === name), (b) => b.to - b.from) / (6 * 9 * 60);
    const aud = res.find((r) => r.kind === 'hall'); const clashN = V.kv('facClash', () => ({ n: 5 })).n || 0;
    const idle = V.sortBy(res.filter((r) => r.kind === 'lab'), useOf)[0];
    V.ai.strip(pg.ai, [
      pend.length ? { tone: 'warn', text: `**${pend.length} booking${pend.length > 1 ? 's' : ''} waiting for approval** — ${pend.slice(0, 2).map((b) => `${String(b.resource)} on ${V.fmt.date(b.date, 'day')} for ${String(b.purpose.toLowerCase())}${V.isGroup() ? ' (' + short(b.schoolId) + ')' : ''}`).join('; ')}. No clashes with any of them.`, action: { label: `Approve ${pend.length > 1 ? 'all ' + pend.length : 'it'}`, icon: 'check', run: () => { pend.forEach((b) => V.db.update('roomBookings', b.id, { status: 'Confirmed' })); V.log(`${pend.length} booking(s) approved`, { module: ID }); later(); return `${pend.length} booking${pend.length > 1 ? 's' : ''} confirmed · requesters notified`; } } } : null,
      { tone: 'info', text: `${aud ? `**${String(aud.name)}** is booked ${Math.round(useOf(aud.name) * 100)}% of school hours this week. ` : ''}${idle ? `**${String(idle.name)}** sits idle ${100 - Math.round(useOf(idle.name) * 100)}% of the time — good for remedial or club slots.` : ''} The clash check has stopped **${clashN} double booking${clashN === 1 ? '' : 's'}** so far.` },
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Bookings this week', value: wk.length, sub: `${short(sid)} · ${res.length} rooms and resources`, icon: 'calendar' },
        { label: aud ? `${aud.name} use` : 'Hall use', value: aud ? useOf(aud.name) : 0, fmt: 'pct', sub: 'of school hours this week', icon: 'building' },
        { label: 'Pending approval', value: pend.length, sub: 'auditorium and buses need the principal', icon: 'clock' },
        { label: 'Clashes avoided', value: clashN, sub: 'double bookings stopped', icon: 'shield-check' },
        { label: 'Bus trips', value: wk.filter((b) => /bus/i.test(b.resource)).length, sub: 'booked this week', icon: 'bus' },
      ])}
      <section class="panel mt"><div class="panel-h"><div><h3>Rooms, grounds and buses${V.isGroup() ? ' · ' + V.esc(short(sid)) : ''}</h3><p>Click a free slot to book it · click a booking to approve, move or cancel it</p></div><div class="row gap-s wrap">${V.isGroup() ? V.ui.seg(V.schools().map((s) => ({ id: s.id, label: s.code })), sid, 'fb-sid') : ''}${V.ui.seg([0, 1].map((i) => ({ id: String(i), label: `Week of ${V.fmt.date(monday(i), 'short')}` })), String(bkWeek), 'fb-week')}</div></div>
        <div class="panel-b flush"><div class="fb-cal" style="--d:6"><div class="fb-hd"></div>${wdays.map((d) => `<div class="fb-hd${V.iso(d) === V.iso(V.today) ? ' today' : ''}"><b>${V.DAYS[d.getDay()]}</b><small>${V.fmt.date(d, 'short')}</small></div>`).join('')}
        ${res.map((r) => `<div class="fb-rs"><b>${V.esc(r.name)}</b><small>${r.kind === 'bus' ? r.cap + ' seats' : 'up to ' + r.cap}${r.approval ? ' · approval' : ''}</small></div>${wdays.map((d) => { const l = V.sortBy(bk.filter((b) => b.resource === r.name && b.date === V.iso(d)), (b) => b.from); const past = V.iso(d) < V.iso(V.today); return `<div class="fb-cell${past ? ' past' : ''}" ${past ? '' : `data-act="fb-new" data-id="${V.esc(r.name)}|${V.iso(d)}"`}>${l.map((b) => `<button type="button" class="fb-bk ${b.status === 'Pending' ? 'pend' : ''}" data-act="fb-open" data-id="${b.id}"><em>${tm(b.from)}–${tm(b.to)}</em><span>${V.esc(b.purpose)}</span></button>`).join('')}</div>`; }).join('')}`).join('')}</div></div></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Utilisation this week', sub: 'Share of school hours (8 am – 5 pm) booked', body: '<div id="fb-c1"></div>' })}
        ${V.ui.panel({ title: 'Waiting for approval', sub: 'Auditorium and bus bookings', flush: true, body: `<div class="list">${pend.slice(0, 6).map((b) => `<div class="li"><span class="ico warn">${V.icon(/bus/i.test(b.resource) ? 'bus' : 'building', 15)}</span><div class="t"><b class="ellip">${V.esc(b.resource)} · ${V.esc(b.purpose)}</b><small>${V.fmt.date(b.date, 'day')} ${tm(b.from)}–${tm(b.to)} · ${V.esc(b.by)}${V.isGroup() ? ' · ' + short(b.schoolId) : ''}</small></div>${V.ui.btn('Approve', { kind: 'soft', size: 'xs', act: 'fb-ok', id: b.id })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x', act: 'fb-no', id: b.id, tip: 'Decline' })}</div>`).join('') || `<div class="li"><span class="ico good">${V.icon('check', 16)}</span><div class="t"><b>Nothing waiting</b><small>All bookings confirmed</small></div></div>`}</div>` })}
      </div>`;
    V.chart.hbar(pg.body.querySelector('#fb-c1'), { items: V.sortBy(res, (r) => -useOf(r.name)).map((r) => ({ label: r.name, value: Math.round(useOf(r.name) * 100), display: Math.round(useOf(r.name) * 100) + '%', color: useOf(r.name) > 0.6 ? 'var(--s4)' : 'var(--s1)' })), max: 100 });
    const decide = (b, ok) => { V.db.update('roomBookings', b.id, { status: ok ? 'Confirmed' : 'Cancelled' }); V.log(`Booking ${ok ? 'approved' : 'declined'}: ${b.resource} ${b.date} ${tm(b.from)}–${tm(b.to)} (${b.purpose})`, { module: ID, schoolId: b.schoolId }); V.toast(`${b.resource} · ${b.purpose} — ${ok ? 'confirmed' : 'declined'}; ${b.by} notified`, { tone: ok ? 'good' : 'warn' }); V.refresh(); };
    V.bind(root, {
      'fb-sid': (el) => { bkSid = el.dataset.v; V.refresh(); },
      'fb-week': (el) => { bkWeek = +el.dataset.v; V.refresh(); },
      'fb-new': (el, e) => { if (e && e.target.closest('.fb-bk')) return; const [r, d] = el.dataset.id.split('|'); bookingForm({ schoolId: sid, resource: r, date: d }); },
      'fb-open': (el) => {
        const b = V.db.get('roomBookings', el.dataset.id); if (!b) return;
        V.ui.drawer({ title: `${V.esc(b.resource)} · ${V.esc(b.purpose)}`, sub: `${V.fmt.date(b.date, 'day')} · ${tm(b.from)}–${tm(b.to)} · ${V.esc(short(b.schoolId))}`, body: V.ui.kv([['Status', V.ui.badge(b.status, b.status === 'Confirmed' ? 'good' : 'warn', { dot: false })], ['Booked by', V.esc(b.by)], ['People', b.attendees ? String(b.attendees) : '—'], ['Duration', `${(b.to - b.from) / 60} h`]]), actions: [{ label: 'Cancel booking', kind: 'ghost', icon: 'x', onClick: () => { V.ui.confirm({ title: 'Cancel this booking?', text: `${b.resource} on ${V.fmt.date(b.date, 'day')} for ${b.purpose}. ${b.by} will be told.`, yes: 'Cancel booking', tone: 'danger' }).then((ok) => { if (ok) decide(b, false); }); } }, ...(b.status === 'Pending' ? [{ label: 'Approve', icon: 'check', onClick: () => decide(b, true) }] : [])] });
      },
      'fb-ok': (el) => { const b = V.db.get('roomBookings', el.dataset.id); if (b) decide(b, true); },
      'fb-no': (el) => { const b = V.db.get('roomBookings', el.dataset.id); if (b) decide(b, false); },
    });
  }

  /* ------------------------------------------------------------ intents */
  const FAULT = /\b(not working|isn ?t working|doesn ?t work|stopped working|broken|break|leak\w*|kharab|band (hai|pada|ho gaya)|chal nahi|nahi chal|no water|tripp\w*|spark\w*|chok\w*|jammed|stuck|not cooling|flicker\w*|overflow\w*|fused|dead|down)\b/;
  V.ai.intent({
    id: 'facilities-raise', priority: 72,
    match: (t) => { if (!FAULT.test(t) || /\b(bus|driver|route|van|server|app|website|portal|payroll|fees?|paper|exam|question|marks|data|attendance|result)\b/.test(t)) return null; const c = categorise(t); return c.word ? { cat: c.cat } : null; },
    run: (a, t, raw) => {
      const sid = V.activeSchoolId(); const pr = prioritise(t, a.cat); const loc = locOf(raw, sid);
      const title = String(raw).replace(/\s+(in|at|near)\s+.*$/i, '').replace(/^(the|a|an)\s+/i, '').trim().replace(/^\w/, (c) => c.toUpperCase()) || 'Repair request';
      const dup = findDup(sid, a.cat, loc);
      if (dup) { const bump = mergeInto(dup, V.role().name, title); if (V.router.current && V.router.current.id === ID) V.refresh(); return { text: `That's already logged as **${dup.no}** (${dup.title.toLowerCase()}, ${dup.status.toLowerCase()}${dup.assignee ? ' with ' + plain(dup.assignee) : ''}). I've added your report to it${bump ? ` and raised it to **${dup.priority}**` : ''} instead of opening a duplicate.`, hi: `यह पहले से **${dup.no}** के रूप में दर्ज है — आपकी शिकायत उसी में जोड़ दी गई है।`, actions: [{ label: 'Open ticket board', icon: 'kanban', go: 'facilities' }] }; }
      const rec = createTicket(sid, { title, category: a.cat, priority: pr.p, loc, raisedBy: V.role().name, source: 'Voice' });
      if (V.router.current && V.router.current.id === ID) V.refresh();
      return { text: `Raised **${rec.no}** — ${catLow(rec.category)}, **${rec.priority}** (${pr.why}) at ${String(rec.location)}. ${rec.assignee ? `Assigned to **${plain(rec.assignee)}**` : 'The estate team will pick it up'}; fix due within **${rec.slaHrs} h**. You'll get a notification when it's done.`, hi: `टिकट **${rec.no}** बन गया — ${rec.assignee ? plain(rec.assignee) + ' को सौंपा गया' : 'एस्टेट टीम को भेजा गया'}, ${rec.slaHrs} घंटे में ठीक होगा।`, actions: [{ label: 'Open ticket board', icon: 'kanban', go: 'facilities' }] };
    },
  });
  V.ai.intent({
    id: 'facilities-tickets', priority: 71,
    match: (t) => (/\b(tickets?|maintenance|helpdesk|repairs?|estate (team|office))\b/.test(t) && /\b(open|pending|how many|status|overdue|breach\w*|kitne|show|list|sla|stuck|late)\b/.test(t) ? true : null),
    run: () => {
      const o = V.sortBy(V.db.scope('tickets', isOpen), (t) => PRI.indexOf(t.priority) * 1e13 + dueAt(t)); const br = o.filter(breached);
      return {
        text: `**${o.length} open maintenance ticket${o.length === 1 ? '' : 's'}** ${where()} — ${PRI.map((p) => `${o.filter((t) => t.priority === p).length} ${p}`).join(', ')}. ${br.length ? `**${br.length} past SLA**, most urgent ${br[0].no} ${br[0].title.toLowerCase()} (${slaTxt(br[0])}).` : 'Nothing is past SLA.'}`,
        hi: `${o.length} रखरखाव टिकट खुले हैं${br.length ? `, ${br.length} समय-सीमा से बाहर` : ''}।`,
        list: o.slice(0, 6).map((t) => ({ title: `${t.no} · ${t.title}`, sub: `${t.location}${V.isGroup() ? ' · ' + short(t.schoolId) : ''} · ${slaTxt(t)}`, icon: CAT_ICON[t.category], tone: breached(t) ? 'bad' : PRI_TONE[t.priority] })),
        actions: [{ label: 'Open ticket board', icon: 'kanban', go: 'facilities' }],
      };
    },
  });
  V.ai.intent({
    id: 'facilities-book', priority: 73,
    match: (t) => { if (!/\b(book|reserve)\b/.test(t)) return null; const sid = V.activeSchoolId(); const rs = resourcesOf(sid).find((r) => t.includes(r.name.toLowerCase()) || t.includes(r.name.toLowerCase().replace(/ \d$/, ''))) || (/\b(hall)\b/.test(t) ? resourcesOf(sid).find((r) => r.kind === 'hall') : /\blab\b/.test(t) ? resourcesOf(sid).find((r) => r.kind === 'lab') : /\bbus\b/.test(t) ? resourcesOf(sid).find((r) => r.kind === 'bus') : /\b(ground|court)\b/.test(t) ? resourcesOf(sid).find((r) => r.kind === 'ground') : null); return rs ? { res: rs.name, sid } : null; },
    run: (a, t, raw) => {
      const asked = V.ai.parseDate(t) || V.iso(V.addDays(new Date(), 1)); const date = nextOpen(asked); const shifted = date !== asked ? ' Sunday is closed, so I used Monday.' : '';
      const low = ' ' + String(raw).toLowerCase() + ' ';
      const tw = low.match(/\b(?:from|at|se)\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)(?:\s*(?:to|till|until|-|–|tak)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?))?/) || low.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:to|till|until|-|–|tak)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)(?![\d/])/);
      let from = tw ? V.ai.parseTime(tw[1]) : null; let to = tw && tw[2] ? V.ai.parseTime(tw[2]) : null;
      if (from && /pm/.test(tw[2] || '') && !/am|pm/.test(tw[1]) && toM(from) < 12 * 60 && toM(from) + 12 * 60 < toM(to)) from = tm(toM(from) + 12 * 60);
      from = from || '10:00'; if (!to || toM(to) <= toM(from)) to = tm(toM(from) + 60);
      const pm = low.match(/\bfor\s+(?:the\s+|a\s+|an\s+)?(.+?)(?:,|\.|\s+(?:on|from|at|about|with|tomorrow|today|kal)\b|\s*$)/); const purpose = pm && !/^\d/.test(pm[1]) ? pm[1].trim().replace(/^\w/, (c) => c.toUpperCase()) : 'Booking';
      const cl = clashOf(a.sid, a.res, date, toM(from), toM(to));
      if (cl.length) {
        const len = toM(to) - toM(from); const s = freeSlot(a.sid, a.res, date, len, toM(from));
        return { text: `${shifted ? 'Sunday is closed, so I checked Monday. ' : ''}**${a.res}** is taken on ${V.fmt.date(date, 'day')} ${tm(cl[0].from)}–${tm(cl[0].to)} for ${String(cl[0].purpose.toLowerCase())} (${String(cl[0].by)}).${s != null ? ` The nearest free slot that day is **${tm(s)}–${tm(s + len)}**.` : ' It is full that day.'}`, hi: `${a.res} उस समय बुक है${s != null ? ` — ${tm(s)} पर खाली है` : ''}।`, actions: [...(s != null ? [{ label: `Book ${tm(s)}–${tm(s + len)}`, icon: 'check', run: () => { tryBook(a.sid, { resource: a.res, date, from: tm(s), to: tm(s + len), purpose }); } }] : []), { label: 'Open calendar', icon: 'calendar', go: 'facilities/bookings' }] };
      }
      const rec = tryBook(a.sid, { resource: a.res, date, from, to, purpose }, true);
      return { text: `Booked **${a.res}** for ${V.fmt.date(date, 'day')}, **${from}–${to}** — ${String(purpose)}. ${rec && rec.status === 'Pending' ? 'It needs the principal’s approval; I’ve sent it.' : 'No clashes; it’s confirmed.'}${shifted}`, hi: `${a.res} ${V.fmt.date(date, 'day')} को ${from}–${to} के लिए बुक हो गया।`, actions: [{ label: 'Open calendar', icon: 'calendar', go: 'facilities/bookings' }] };
    },
  });
  V.ai.intent({
    id: 'facilities-energy', priority: 70,
    match: (t) => (/\b(electricity|power|energy|solar|water|diesel|kwh|units|bijli|paani|utility|utilities)\b/.test(t) && /\b(usage|consumption|consumed|bill|today|yesterday|how much|kitna|kitni|saving\w*|leak\w*|used|month)\b/.test(t) && !FAULT.test(t) ? true : null),
    run: () => {
      const ids = scopeIds(); const y = ids.map((s) => util(s, -1)); const k = V.sum(y, (d) => d.kwh), so = V.sum(y, (d) => d.solar), w = V.sum(y, (d) => d.water);
      const an = ids.map((s) => ANOM[s]).filter((a) => a && !((V.kv('facAnom', {}) || {})[a.id]));
      return { text: `Yesterday ${where()}: **${V.fmt.num(k)} kWh** of power (${Math.round((so / (k || 1)) * 100)}% solar) and **${Math.round(w)} kL** of water.${an.length ? ` One thing to look at: **${an[0].title.charAt(0).toLowerCase() + an[0].title.slice(1)}**.` : ' No meter anomalies.'}`, hi: `कल ${V.fmt.num(k)} kWh बिजली (${Math.round((so / (k || 1)) * 100)}% सोलर) और ${Math.round(w)} kL पानी खर्च हुआ।`, actions: [{ label: 'Open utilities', icon: 'zap', go: 'facilities/utilities' }] };
    },
  });

  /* --------------------------------------------------------- live events */
  (V.live = V.live || []).push(() => {
    const sc = V.schools()[Math.floor(Math.random() * V.schools().length)]; if (!sc) return null;
    const cat = ['Electrical', 'Plumbing', 'IT', 'Housekeeping', 'Carpentry'][Math.floor(Math.random() * 5)];
    const tpl = TPL[cat][Math.floor(Math.random() * TPL[cat].length)]; if (tpl[1] === 'P1') return null;
    const b = blocksOf(sc.id).filter((x) => x.grades.length); const bl = b[Math.floor(Math.random() * b.length)]; if (!bl) return null;
    const g = bl.grades[Math.floor(Math.random() * bl.grades.length)]; const room = roomOfClass(sc.id, g, 'A');
    const loc = LOC_KIND[cat] === 'wash' ? { label: `Boys' washroom · ${blockName(sc.id, bl.id)}, ground floor`, block: bl.id, floor: 0 } : { label: `${room.label} · ${blockName(sc.id, room.block)}, ${FLOORS[room.floor].toLowerCase()}`, block: room.block, floor: room.floor, room: room.room };
    if (findDup(sc.id, cat, loc)) return null;
    const rec = createTicket(sc.id, { title: tpl[0], category: cat, priority: tpl[1], loc, raisedBy: 'Student council (QR)', source: 'QR' });
    const old = V.db.where('tickets', (t) => t.schoolId === sc.id && !isOpen(t)); if (old.length > 26) V.db.remove('tickets', V.sortBy(old, (t) => t.at)[0].id);
    return { title: `New ticket · ${sc.short}`, text: `${rec.no} ${rec.title} — ${rec.location}. AI set ${rec.priority}${rec.assignee ? ', assigned ' + plain(rec.assignee) : ''}.`, tone: 'info', icon: CAT_ICON[cat], schoolId: sc.id, href: 'facilities' };
  });

  /* ---------------------------------------------------------------- CSS */
  V.css('campus-kit', `
    .cx-tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border-radius:7px;font-size:11px;font-weight:600;background:var(--panel-2);color:var(--ink-3)}
    .cx-tag.on{background:var(--good-soft);color:var(--good)} .cx-tag.off{background:var(--bad-soft);color:var(--bad);text-decoration:line-through}
    .cx-code{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:700;flex:none}
    .cx-auto .t small.cx-am{color:var(--ink-2);margin-top:2px} .cx-auto.off{opacity:.62}
  `);
  V.css('facilities', `
    .fc-board .panel-b{padding-top:4px} .fc-board .kb{grid-auto-columns:minmax(196px,1fr)} .fc-board .kb-c{padding:11px}
    .fc-c{display:flex;flex-direction:column;gap:5px} .fc-c > b{font-size:13.5px;font-weight:600;line-height:1.3} .fc-c > small{color:var(--ink-3);font-size:12px;display:flex;gap:5px;align-items:center}
    .fc-no{font-size:11.5px} .fc-merged{color:var(--ink-2)!important} .fc-cf{margin-top:4px;align-items:center}
    .fc-sla{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:560;color:var(--ink-3);font-variant-numeric:tabular-nums}
    .fc-sla.bad{color:var(--bad)} .fc-sla.warn{color:var(--warn)} .fc-sla.good{color:var(--good)}
    .fc-pb{display:flex;gap:10px;align-items:center;min-width:0;max-width:340px} .fc-pb b{display:block;font-weight:560} .fc-pb small{display:block;color:var(--ink-3);font-size:12px}
    .fc-pb .ico,.fc-hico{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:var(--panel-2);color:var(--ink-2);flex:none}
    .fc-hico{width:46px;height:46px;border-radius:14px}
    .fc-load{min-width:18px;text-align:right;font-weight:600}
    .fc-lbl{display:block;color:var(--ink-3);font-size:12px;font-weight:560;margin-bottom:6px}
    .fc-mr{display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 0;color:var(--ink-2)} .fc-mr span{flex:1} .fc-mr em{font-style:normal;color:var(--ink-3);font-size:12px;font-variant-numeric:tabular-nums} .fc-mr + .fc-mr{border-top:1px dashed var(--line)}
    .fc-tri{display:flex;flex-direction:column;gap:8px}
    .fc-ts{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--panel-2);opacity:.55;transition:opacity .25s}
    .fc-ts.on{opacity:1} .fc-ts .ico{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:var(--panel-3);color:var(--ink-3);flex:none}
    .fc-ts.good .ico{background:var(--good-soft);color:var(--good)} .fc-ts.warn .ico{background:var(--warn-soft);color:var(--warn)}
    .fc-ts b{display:block;font-size:13.5px;font-weight:600} .fc-ts small{color:var(--ink-3);font-size:12.5px}
    .fc-dup{padding:14px 16px;border-radius:14px;background:var(--warn-soft)} .fc-dup b{display:flex;gap:6px;align-items:center;font-size:14px} .fc-dup p{margin:6px 0 10px;font-size:13px;color:var(--ink-2)}
    .fc-opt{width:100%;text-align:left}
    .fc-2l{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal!important}
    .fc-cm td,.fc-cm th{padding-top:8px;padding-bottom:8px} .fc-cm .c{text-align:center}
    .fc-cell{min-width:46px;height:28px;padding:0 8px;border-radius:8px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;background:var(--panel-2);color:var(--ink-2)}
    .fc-cell.good{background:var(--good-soft);color:var(--good)} .fc-cell.warn{background:var(--warn-soft);color:var(--warn)} .fc-cell.bad{background:var(--bad-soft);color:var(--bad)}
    .fu-today{padding:14px 18px 16px;border-top:1px solid var(--line)} .fk-more{color:var(--ink-3);font-size:12px;padding:2px 2px 0} .fk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px 22px}
    .fk-b{display:flex;flex-direction:column;gap:4px} .fk-bh{display:flex;gap:10px;align-items:center;margin-bottom:6px} .fk-bh b{display:block;font-size:13.5px;font-weight:620} .fk-bh small{color:var(--ink-3);font-size:12px}
    .fk-a{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:7px 10px;border-radius:9px;background:var(--panel-2);font-size:12.5px;text-align:left;transition:background .15s}
    .fk-a:hover{background:var(--panel-3)} .fk-a span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .fk-a em{font-style:normal;color:var(--ink-3);font-size:11.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
    .fk-a.due{background:var(--warn-soft)} .fk-a.due em{color:var(--warn)}
    .fb-cal{display:grid;grid-template-columns:180px repeat(var(--d),minmax(0,1fr));border-top:1px solid var(--line)}
    .fb-hd{padding:10px 10px 8px;border-bottom:1px solid var(--line);font-size:12.5px} .fb-hd b{display:block;font-weight:600} .fb-hd small{color:var(--ink-3)} .fb-hd.today b{color:var(--brand)}
    .fb-rs{padding:10px 14px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;justify-content:center} .fb-rs b{font-size:13px;font-weight:600} .fb-rs small{color:var(--ink-3);font-size:11.5px}
    .fb-cell{border-bottom:1px solid var(--line);border-left:1px solid var(--line);padding:5px;min-height:54px;display:flex;flex-direction:column;gap:4px;cursor:pointer;transition:background .15s}
    .fb-cell:hover{background:var(--panel-2)} .fb-cell.past{cursor:default;background:repeating-linear-gradient(135deg,transparent 0 6px,var(--panel-2) 6px 7px)} .fb-cell.past:hover{background:repeating-linear-gradient(135deg,transparent 0 6px,var(--panel-2) 6px 7px)}
    .fb-bk{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:5px 7px;border-radius:8px;background:var(--info-soft);color:var(--ink);font-size:11.5px;text-align:left;width:100%}
    .fb-bk em{font-style:normal;font-weight:600;color:var(--info);font-variant-numeric:tabular-nums} .fb-bk span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
    .fb-bk.pend{background:var(--warn-soft)} .fb-bk.pend em{color:var(--warn)}
    @media (max-width:1100px){.fb-cal{grid-template-columns:130px repeat(var(--d),minmax(90px,1fr));overflow-x:auto}}
  `);

  V.register({
    id: ID, title: 'Facilities & estate', group: 'campus', order: 3, icon: 'wrench',
    aliases: ['facilities', 'estate', 'maintenance', 'helpdesk', 'tickets', 'repairs', 'assets', 'amc', 'utilities', 'electricity', 'water', 'housekeeping', 'bookings', 'auditorium booking'],
    badge: () => { const l = V.db.scope('tickets', (t) => isOpen(t) && (t.priority === 'P1' || t.priority === 'P2' || breached(t))); return l.length || null; },
    seed, render,
    search: (q) => {
      const ql = q.toLowerCase();
      const ts = V.db.scope('tickets', (t) => t.no.toLowerCase().includes(ql) || t.title.toLowerCase().includes(ql) || t.location.toLowerCase().includes(ql)).slice(0, 3).map((t) => ({ title: `${t.no} · ${t.title}`, sub: `Ticket · ${t.status} · ${t.location}`, icon: CAT_ICON[t.category], run: () => { V.go('facilities'); setTimeout(() => ticketDrawer(t), 300); } }));
      const as = V.db.scope('plantAssets', (a) => a.name.toLowerCase().includes(ql) || a.type.toLowerCase().includes(ql)).slice(0, 2).map((a) => ({ title: a.name, sub: `Plant asset · ${short(a.schoolId)} · next service ${V.fmt.date(a.nextService, 'short')}`, icon: assetIcon(a.type), go: 'facilities/assets' }));
      return ts.concat(as);
    },
    quick: [
      { label: 'Raise a maintenance ticket', icon: 'wrench', run: () => raiseForm() },
      { label: 'Book a room or bus', icon: 'calendar', run: () => bookingForm() },
      { label: 'Open the ticket board', icon: 'kanban', run: () => V.go('facilities') },
    ],
  });
})();

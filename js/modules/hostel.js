/* Hostel & boarding — the Dehradun residential campus: six houses and their rooms, roll calls,
   outpasses (linked to the approvals queue), the mess with an AI menu planner, boarder wallets,
   and visits & parent calls. Builds on V.care (wellbeing.js) and V.health (health.js).
   Exposes V.hostel and V.openBoarder(id). */
(function () {
  'use strict';
  const V = window.V;
  const care = V.care;
  // health.js normally defines this; keep hostel working if it is missing
  care.hostelHouse = care.hostelHouse || ((s) => { if (!s || !s.boarder) return null; const b = +s.grade <= 7 ? 0 : +s.grade <= 10 ? 1 : 2; return (s.gender === 'F' ? ['Gangotri', 'Yamuna', 'Alaknanda'] : ['Kedar', 'Nanda', 'Trishul'])[b]; });

  /* ================================================================== constants */
  const HOUSES = [
    { house: 'Kedar', code: 'KED', gender: 'M', band: 0 }, { house: 'Nanda', code: 'NAN', gender: 'M', band: 1 }, { house: 'Trishul', code: 'TRI', gender: 'M', band: 2 },
    { house: 'Gangotri', code: 'GAN', gender: 'F', band: 0 }, { house: 'Yamuna', code: 'YAM', gender: 'F', band: 1 }, { house: 'Alaknanda', code: 'ALK', gender: 'F', band: 2 },
  ];
  const BANDS = [{ label: 'Classes 4–7', beds: 8, kind: 'Dorm', spare: 1, per: 4 }, { label: 'Classes 8–10', beds: 4, kind: 'Four-bed', spare: 2, per: 8 }, { label: 'Classes 11–12', beds: 2, kind: 'Twin', spare: 3, per: 10 }];
  const HCOL = { Kedar: 'var(--s1)', Nanda: 'var(--s2)', Trishul: 'var(--s3)', Gangotri: 'var(--s4)', Yamuna: 'var(--s5)', Alaknanda: 'var(--s6)' };
  const SLOTS = [{ id: 'am', label: 'Morning', h: 6, m: 15 }, { id: 'ev', label: 'Evening study', h: 19, m: 30 }, { id: 'nt', label: 'Lights out', h: 21, m: 30 }];
  const SLOT = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
  const OP_KINDS = ['Day outing', 'Weekend', 'Medical', 'Family function', 'Vacation'];
  const OP_TONE = { Pending: 'warn', Approved: 'ai', Out: 'info', Returned: 'good', Rejected: 'line' };
  const RELS = ['Father', 'Mother', 'Local guardian', 'Grandparent', 'School escort'];
  const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MEALS = [{ id: 'b', label: 'Breakfast', at: '7:30 am', h: 7.5 }, { id: 'l', label: 'Lunch', at: '1:15 pm', h: 13.25 }, { id: 's', label: 'Snacks', at: '5:00 pm', h: 17 }, { id: 'd', label: 'Dinner', at: '8:30 pm', h: 20.5 }];
  const DISH = Object.fromEntries([
    ['aloo-paratha', 'Aloo paratha & curd', 'b', 'North Indian', 24, 4.6, 6, 'Lactose'], ['poha', 'Poha with sprouts', 'b', 'Everyday', 14, 3.9, 9, ''],
    ['idli', 'Idli, sambar & chutney', 'b', 'South Indian', 18, 4.1, 8, ''], ['chilla', 'Besan chilla & mint chutney', 'b', 'Everyday', 15, 3.8, 11, ''],
    ['upma', 'Vegetable upma & banana', 'b', 'South Indian', 15, 3.4, 16, ''], ['mandua-roti', 'Mandua roti & aloo sabzi', 'b', 'Pahadi', 17, 3.9, 10, ''],
    ['dalia', 'Dalia & milk', 'b', 'Everyday', 12, 3.3, 17, 'Lactose'], ['egg-toast', 'Boiled eggs & toast (paneer for veg)', 'b', 'Everyday', 22, 4.2, 7, ''],
    ['puri-bhaji', 'Puri bhaji & suji halwa', 'b', 'North Indian', 23, 4.7, 4, ''], ['dosa', 'Masala dosa & sambar', 'b', 'South Indian', 22, 4.5, 6, ''],
    ['rajma', 'Rajma chawal & salad', 'l', 'North Indian', 28, 4.7, 5, ''], ['dal-tadka', 'Dal tadka, rice, mix veg & roti', 'l', 'Everyday', 26, 3.9, 10, ''],
    ['chole', 'Chole, jeera rice & roti', 'l', 'North Indian', 27, 4.4, 7, ''], ['kadhi', 'Kadhi pakora & rice', 'l', 'North Indian', 22, 4.0, 9, 'Lactose'],
    ['gahat', 'Gahat dal, bhaat & mooli thechwani', 'l', 'Pahadi', 24, 4.3, 7, ''], ['kafuli', 'Kafuli & mandua roti', 'l', 'Pahadi', 25, 3.9, 11, ''],
    ['gutke', 'Aloo ke gutke, dal & roti', 'l', 'Pahadi', 21, 4.2, 8, ''], ['pulao', 'Veg pulao & boondi raita', 'l', 'Everyday', 24, 4.1, 8, 'Lactose'],
    ['churkani', 'Bhatt ki churkani & rice', 'l', 'Pahadi', 23, 4.0, 9, ''], ['chainsoo', 'Chainsoo, rice & roti', 'l', 'Pahadi', 22, 3.8, 10, ''],
    ['sprouts', 'Sprouts chaat', 's', 'Everyday', 9, 3.6, 14, ''], ['banana-milk', 'Banana & milk', 's', 'Everyday', 11, 3.8, 9, 'Lactose'],
    ['sandwich', 'Veg sandwich', 's', 'Everyday', 13, 4.3, 5, ''], ['samosa', 'Samosa & chutney', 's', 'North Indian', 10, 4.8, 3, ''],
    ['chikki', 'Peanut chikki & milk', 's', 'Everyday', 10, 4.2, 4, 'Peanuts'], ['til-chikki', 'Til chikki & milk', 's', 'Everyday', 10, 4.0, 6, 'Sesame'],
    ['fruit-chaat', 'Fruit chaat', 's', 'Everyday', 14, 4.0, 7, ''], ['arsa', 'Arsa & tea (Garhwali sweet)', 's', 'Pahadi', 12, 4.1, 6, ''],
    ['dal-makhani', 'Dal makhani, roti & salad', 'd', 'North Indian', 27, 4.4, 6, 'Lactose'], ['egg-curry', 'Egg curry (paneer bhurji for veg) & roti', 'd', 'Everyday', 30, 4.3, 7, 'Lactose'],
    ['chicken', 'Chicken curry (soya chaap for veg) & rice', 'd', 'North Indian', 38, 4.6, 5, ''], ['biryani', 'Veg biryani & raita', 'd', 'Everyday', 28, 4.5, 5, 'Lactose'],
    ['lauki', 'Lauki chana dal & roti', 'd', 'Everyday', 19, 2.9, 34, ''], ['khichdi', 'Khichdi, kadhi & papad', 'd', 'Everyday', 18, 3.6, 13, 'Lactose'],
    ['jhangora', 'Mix veg, dal, roti & jhangora kheer', 'd', 'Pahadi', 26, 4.2, 8, 'Lactose'], ['palak-paneer', 'Palak paneer, dal & roti', 'd', 'North Indian', 30, 4.1, 9, 'Lactose'],
    ['aloo-tamatar', 'Aloo tamatar, Kumaoni raita & roti', 'd', 'Pahadi', 21, 4.0, 9, 'Lactose'],
  ].map(([id, name, meal, kind, cost, rating, waste, al]) => [id, { id, name, meal, kind, cost, rating, waste, al }]));
  const MENU0 = {
    Mon: { b: 'aloo-paratha', l: 'rajma', s: 'sprouts', d: 'dal-makhani' }, Tue: { b: 'idli', l: 'gahat', s: 'chikki', d: 'egg-curry' },
    Wed: { b: 'poha', l: 'chole', s: 'fruit-chaat', d: 'jhangora' }, Thu: { b: 'chilla', l: 'kadhi', s: 'banana-milk', d: 'lauki' },
    Fri: { b: 'upma', l: 'gutke', s: 'sandwich', d: 'biryani' }, Sat: { b: 'dosa', l: 'dal-tadka', s: 'samosa', d: 'aloo-tamatar' },
    Sun: { b: 'puri-bhaji', l: 'kafuli', s: 'arsa', d: 'chicken' },
  };
  const BUDGET = 95; // ₹ per head per day, food cost
  const WK = { T: ['Tuck shop', 'var(--s4)'], L: ['Laundry', 'var(--s1)'], S: ['Stationery', 'var(--s3)'], H: ['Haircut', 'var(--s6)'], O: ['Town outing', 'var(--s5)'], U: ['Top-up', 'var(--good)'] };
  const FOUND = ['at the athletics track with the inter-house relay squad — the coach confirms', 'in the library annexe, revising for the pre-boards with two classmates', 'in the music room, practising for Annual Day', 'in the infirmary with a headache — the nurse had not logged the visit yet'];
  const FEEDBACK = [
    ['Rajma chawal', 'More rajma on Mondays please, it finishes by the second sitting.', '9B · Nanda'],
    ['Lauki chana dal', 'Most of my table leaves the lauki. Could it be paneer or gahat instead?', '8A · Yamuna'],
    ['Kafuli & mandua roti', 'Tastes like home. The juniors find the mandua roti dry — maybe with ghee?', '11C · Alaknanda'],
    ['Vegetable upma', 'Upma is cold by the time the second sitting starts.', '6B · Kedar'],
  ];

  /* ================================================================== helpers */
  const hsid = () => { const s = V.schools().find((x) => x.boarding); return s ? s.id : 'ddn'; };
  const hasBoarding = () => V.isGroup() || !!(V.school() && V.school().boarding);
  const boarders = () => V.db.where('students', (s) => s.schoolId === hsid() && s.boarder && s.status === 'Active');
  const stu = (id) => V.db.get('students', id);
  const houseOf = (s) => care.hostelHouse(s);
  const H = (name) => HOUSES.find((h) => h.house === name);
  const BAND = (name) => BANDS[H(name).band];
  const canNotes = () => care.can('health');
  const isNew = (s) => { const m = String(s.admNo || '').match(/\/(\d{4})\//); return !!m && +m[1] >= V.today.getFullYear() - 1; };
  const todayIso = () => V.iso(V.today);
  const dayKey = (d) => V.DAYS[new Date(d).getDay()];
  const tAt = (iso, hhmm) => { const d = V.parseISO(iso); const [h, m] = String(hhmm || '10:00').split(':').map(Number); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
  const B0 = new Map();
  const bal0 = (id) => { if (B0.has(id)) return B0.get(id); const s = stu(id); const g = s ? +s.grade || 8 : 8; const v = (g <= 7 ? 100 : g <= 10 ? 250 : 400) + (Math.abs(V.hash(id + '|w')) % 200) * 10; if (s) B0.set(id, v); return v; };
  const staffName = (id) => (V.db.get('staff', id) || {}).name || '—';
  const NOW = () => V.nowAt().getTime();
  const short = (n) => n.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/, '');
  const firstName = (n) => short(n).split(' ')[0];

  V.css('hostel', `
    .hs-maprow{display:grid;grid-template-columns:170px 1fr;gap:16px;align-items:start;padding:14px 0}
    .hs-maprow+.hs-maprow{border-top:1px solid var(--line)}
    .hs-maph b{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:620}
    .hs-maph small{display:block;color:var(--ink-3);font-size:12px;margin-top:2px}
    .hs-sw{width:10px;height:10px;border-radius:3px;flex:none}
    .hs-map{display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:6px}
    .hs-room{display:flex;flex-direction:column;gap:6px;align-items:flex-start;padding:8px 9px;border-radius:10px;background:var(--panel-2);text-align:left;transition:background .15s,transform .15s;min-width:0}
    .hs-room:hover{background:var(--panel-3);transform:translateY(-1px)}
    .hs-room b{font-size:12px;font-weight:620;font-variant-numeric:tabular-nums;line-height:1}
    .hs-room.iss{background:var(--warn-soft)} .hs-room.iss b{color:var(--warn)}
    .hs-room.empty b{color:var(--ink-3)}
    .hs-beds{display:flex;flex-wrap:wrap;gap:3px}
    .hs-beds i{width:6px;height:6px;border-radius:2px;background:var(--line-2)}
    .hs-beds i.on{background:var(--ink-2)}
    .hs-roll{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:6px}
    .hs-tile{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:12px;background:var(--panel-2);text-align:left;min-width:0;transition:background .15s}
    .hs-tile:hover{background:var(--panel-3)}
    .hs-tile .t{min-width:0;flex:1} .hs-tile b{display:block;font-size:12.5px;font-weight:560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .hs-tile small{display:block;font-size:11.5px;color:var(--ink-3)}
    .hs-tile .st{font-size:11px;font-weight:640;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;background:var(--good-soft);color:var(--good);flex:none}
    .hs-tile.A{background:var(--bad-soft)} .hs-tile.A .st{background:var(--bad);color:#fff}
    .hs-tile.O .st{background:var(--info-soft);color:var(--info)} .hs-tile.S .st{background:var(--warn-soft);color:var(--warn)}
    .hs-tile.O,.hs-tile.S{cursor:default;opacity:.8}
    .hs-meal{display:grid;grid-template-columns:92px 1fr auto;gap:14px;align-items:center;padding:12px 20px}
    .hs-meal+.hs-meal{border-top:1px solid var(--line)}
    .hs-meal time{font-size:12px;color:var(--ink-3)} .hs-meal b{font-size:14px;font-weight:580} .hs-meal small{display:block;font-size:12px;color:var(--ink-3)}
    .hs-meal.now{background:var(--brand-soft)} .hs-meal.now time{color:var(--brand-ink);font-weight:620}
    .hs-week td.today{background:var(--panel-2)} .hs-week td b{font-weight:560;font-size:13px} .hs-week td small{display:block;font-size:11.5px;color:var(--ink-3)}
    .hs-week td.chg b{color:var(--ai, var(--brand-ink))}
    .hs-cmp{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:6px 18px;align-items:center;font-size:13px}
    .hs-cmp .h{font-size:12px;color:var(--ink-3);font-weight:560}
    .hs-cmp .v{display:flex;align-items:center;gap:10px} .hs-cmp .v b{width:54px;font-variant-numeric:tabular-nums;font-weight:600}
    .hs-cmp .v .prog{flex:1;display:block;padding:0;gap:0} /* core .brand (sidebar logo) also matches .prog.brand */
    .hs-plan .li{padding:10px 0!important}
    .hs-nofoot .tfoot{display:none}
  `);

  /* ================================================================== seed */
  function seed() {
    if (V.db.has('hostelBlocks')) return;
    const sid = hsid(); const r = V.seeded(51301);
    const bs = boarders();
    if (!V.schoolOf(sid) || !V.schoolOf(sid).boarding) { V.db.set('hostelBlocks', []); V.db.set('outpasses', []); V.db.set('hostelVisits', []); V.db.set('hostelCalls', []); return; }
    const wardens = V.db.where('staff', (x) => x.schoolId === sid && x.role === 'Warden');
    const used = new Set();
    const blocks = HOUSES.map((h) => {
      const B = BANDS[h.band];
      const n = bs.filter((s) => houseOf(s) === h.house).length;
      const count = Math.ceil(n / B.beds) + B.spare;
      const rooms = Array.from({ length: count }, (_, i) => ({ code: `${h.code}-${Math.floor(i / B.per) + 1}${String((i % B.per) + 1).padStart(2, '0')}`, floor: Math.floor(i / B.per) + 1, beds: B.beds }));
      const pool = [...wardens.filter((w) => (h.gender === 'F' ? w.gender === 'F' : w.gender !== 'F')), ...wardens];
      const w = pool.find((x) => !used.has(x.id)); if (w) used.add(w.id);
      return { id: 'hb-' + h.code.toLowerCase(), schoolId: sid, house: h.house, code: h.code, gender: h.gender, band: B.label, beds: B.beds, kind: B.kind, rooms, warden: w ? w.id : null, issues: [] };
    });
    const room = (code, i) => blocks.find((b) => b.code === code).rooms[Math.min(i, blocks.find((b) => b.code === code).rooms.length - 1)].code;
    blocks.find((b) => b.code === 'KED').issues.push({ id: 'iss-1', room: room('KED', 5), what: 'Geyser not heating — mornings are 4°C', type: 'Geyser', pri: 'High', status: 'Open', at: V.at(7, 40, -3) });
    blocks.find((b) => b.code === 'YAM').issues.push({ id: 'iss-2', room: room('YAM', 3), what: 'Washroom tap leaking', type: 'Plumbing', pri: 'Normal', status: 'Open', at: V.at(18, 10, -4) });
    blocks.find((b) => b.code === 'TRI').issues.push({ id: 'iss-3', room: room('TRI', 11), what: 'Study-lamp socket sparks when switched on', type: 'Electrical', pri: 'High', status: 'Open', at: V.at(21, 5, -1) });
    blocks.find((b) => b.code === 'NAN').issues.push({ id: 'iss-4', room: room('NAN', 2), what: 'Cupboard hinge broken', type: 'Furniture', pri: 'Normal', status: 'Fixed', at: V.at(9, 0, -9), fixedAt: V.at(16, 0, -7) });
    V.db.set('hostelBlocks', blocks);

    // one Alaknanda girl moved into a spare twin room during the October washroom repair (consolidation insight)
    const alk = V.sortBy(bs.filter((s) => houseOf(s) === 'Alaknanda'), (s) => s.name);
    const alkB = blocks.find((b) => b.code === 'ALK');
    const moves = {};
    if (alk.length > 4) moves[alk[2].id] = { room: alkB.rooms[alkB.rooms.length - 1].code, why: 'repair', at: V.at(11, 0, -41) };
    V.kvSet('hostelMoves', moves);

    // roll calls: this morning one Trishul boy marked absent, not on a pass, not in the sick bay
    const sickIds = new Set(care.peek('infirmaryVisits').filter((v) => v.outcome === 'Rest (sick bay)' && !v.outAt).map((v) => v.studentId));
    const tri = bs.filter((s) => houseOf(s) === 'Trishul' && !sickIds.has(s.id));
    const miss = tri[r.int(0, Math.max(0, tri.length - 1))];
    const triW = blocks.find((b) => b.code === 'TRI').warden;
    V.kvSet('hostelRoll', miss ? { [`${todayIso()}|am|Trishul`]: { at: V.at(6, 19), by: staffName(triW), abs: [miss.id], found: {} } } : {});
    V.kvSet('hostelRollLog', [
      [-4, 'Kedar', 'nt', 9, 'Asleep in a friend’s dorm after the movie night'], [-9, 'Nanda', 'ev', 14, 'Library annexe, lost track of time'], [-13, 'Alaknanda', 'ev', 6, 'Music room practice'],
      [-18, 'Trishul', 'nt', 22, 'Common room, watching the cricket final'], [-23, 'Gangotri', 'am', 8, 'Infirmary, visit not logged'], [-27, 'Nanda', 'nt', 11, 'Senior’s room for maths help'],
      [-31, 'Kedar', 'ev', 5, 'Art room, finishing a project'], [-36, 'Trishul', 'am', 17, 'Early run on the track'], [-44, 'Yamuna', 'ev', 7, 'Counsellor’s room'],
    ].map(([d, house, slot, mins, where]) => ({ d: V.iso(V.addDays(V.today, d)), house, slot, mins, where })));

    // outpasses — three pending ones mirror the approvals queue
    const ops = []; let n = 0;
    const mk = (o) => ops.push(Object.assign({ id: `op-${++n}`, schoolId: sid, otp: true, at: o.from - r.int(20, 70) * 3600e3 }, o));
    const taken = new Set([miss && miss.id]);
    V.db.where('approvals', (a) => a.type === 'Hostel outpass' && a.schoolId === sid).forEach((a) => {
      const s = stu(a.ref); if (!s) return; taken.add(s.id);
      mk({ studentId: s.id, kind: 'Weekend', from: V.at(10, 0, 5), to: V.at(18, 0, 6), rel: 'Father', guardian: s.father, reason: 'Family visit in town', status: a.status === 'Approved' ? 'Approved' : a.status === 'Rejected' ? 'Rejected' : 'Pending', approvalId: a.id, at: a.at });
    });
    const free = r.shuffle(bs.filter((s) => !taken.has(s.id) && !sickIds.has(s.id)));
    let k = 0; const nx = () => free[k++];
    [['Day outing', 10, 0, 18, 0, 'Father', 'Lunch with family in town'], ['Day outing', 10, 30, 18, 0, 'Mother', 'Cousin’s birthday at home in Dehradun']].forEach(([kind, h1, m1, h2, m2, rel, reason]) => { const s = nx(); mk({ studentId: s.id, kind, from: V.at(h1, m1), to: V.at(h2, m2), rel, guardian: rel === 'Father' ? s.father : s.mother, reason, status: 'Out', outAt: V.at(h1, m1 + r.int(3, 20)) }); });
    { const nurse = V.db.find('staff', (x) => x.schoolId === sid && x.role === 'Nurse'); let s = nx(); const ln = (n) => String(n || '').split(' ').pop(); if (nurse && ln(s.name) === ln(nurse.name)) s = nx(); mk({ studentId: s.id, kind: 'Medical', from: V.at(10, 30), to: V.at(13, 30), rel: 'School escort', guardian: nurse ? `${nurse.name} (nurse escort)` : 'Nurse escort', reason: 'Dental appointment, clinic on Rajpur Road', status: 'Out', outAt: V.at(10, 34) }); }
    const lateKid = nx();
    for (let w = 1; w <= 6; w++) {
      const cnt = r.int(2, 4);
      for (let j = 0; j < cnt; j++) {
        const s = (w === 2 || w === 5) && j === 0 ? lateKid : nx(); const kind = r.pick(['Weekend', 'Weekend', 'Day outing', 'Family function']);
        const from = kind === 'Day outing' ? V.at(10, 0, -7 * w) : V.at(10, 0, -7 * w); const to = kind === 'Day outing' ? V.at(18, 0, -7 * w) : V.at(18, 0, -7 * w + 1);
        const late = s === lateKid || (w === 3 && j === 1);
        const rel = r.pick(['Father', 'Mother']);
        mk({ studentId: s.id, kind, from, to, rel, guardian: rel === 'Father' ? s.father : s.mother, reason: kind === 'Family function' ? 'Cousin’s wedding' : 'Home for the weekend', status: 'Returned', outAt: from + r.int(2, 40) * 60e3, inAt: late ? to + r.int(38, 95) * 60e3 : to - r.int(15, 120) * 60e3, late });
      }
    }
    { const s = nx(); mk({ studentId: s.id, kind: 'Day outing', from: V.at(11, 0, -1), to: V.at(19, 0, -1), rel: 'Local guardian', guardian: 'A friend’s parent (not on the guardian list)', reason: 'Mall visit with a friend’s family', status: 'Rejected', otp: false, note: 'Collector not on the authorised list' }); }
    V.db.set('outpasses', ops);

    // visits: tomorrow is visiting Sunday; four past Sundays
    const visits = []; let vn = 0;
    const vpool = r.shuffle(bs.slice());
    const sun = (w) => V.iso(V.addDays(V.today, 1 - 7 * w));
    for (let w = 0; w <= 4; w++) {
      const cnt = w === 0 ? 24 : r.int(22, 30);
      for (let j = 0; j < cnt; j++) {
        const s = vpool[(w * 31 + j) % vpool.length]; const rel = r.weighted([['Father', 4], ['Mother', 4], ['Both parents', 5], ['Grandparents', 1], ['Local guardian', 1]]);
        const who = rel === 'Father' ? s.father : rel === 'Mother' ? s.mother : rel === 'Both parents' ? `${s.father} & ${s.mother.replace(/^Mrs\.\s*/, 'Mrs. ')}` : rel === 'Grandparents' ? `${s.name.split(' ').slice(-1)[0]} grandparents` : `${r.pick(['Mr.', 'Mrs.'])} ${r.pick(V.names.surnames)} (local guardian)`;
        visits.push({ id: `hv-${++vn}`, schoolId: sid, studentId: s.id, visitor: who, rel, date: sun(w), slot: r.pick(['10:00–12:00', '10:00–12:00', '15:00–17:00']), idType: r.pick(['Aadhaar', 'Aadhaar', 'Driving licence', 'Passport']), status: w === 0 ? 'Booked' : r.chance(0.9) ? 'Done' : 'No-show', ok: w === 0 ? r.chance(0.7) : true });
      }
    }
    V.db.set('hostelVisits', visits);

    // weekly parent calls, last 7 days
    const calls = []; let cn = 0;
    const NOTES = ['Quiet on the call; asked twice when the next outpass is.', 'Misses a younger sister — settled after talking about the house trek.', 'Says the nights feel long since the weather turned cold.', 'Wants to call home more than once a week.', 'Worried about a grandparent who is unwell.'];
    const newbies = bs.filter(isNew); const homesick = [...r.sample(newbies, Math.min(3, newbies.length)), ...r.sample(bs.filter((s) => !isNew(s)), 2)];
    r.sample(bs, Math.min(112, bs.length)).forEach((s) => {
      const hs = homesick.includes(s);
      calls.push({ id: `hc-${++cn}`, schoolId: sid, studentId: s.id, at: V.at(r.pick([18, 18, 19, 20]), r.pick([0, 10, 20, 30, 40]), -r.int(0, 6)), with: r.weighted([['Mother', 5], ['Father', 3], ['Both parents', 2]]), mins: r.int(6, 15), mood: hs ? 'Homesick' : r.weighted([['Happy', 64], ['Okay', 36]]), status: 'Done' });
    });
    homesick.forEach((s, i) => { const c = calls.find((x) => x.studentId === s.id); if (c) c.note = NOTES[i % NOTES.length]; else calls.push({ id: `hc-${++cn}`, schoolId: sid, studentId: s.id, at: V.at(19, 10, -r.int(0, 5)), with: 'Mother', mins: 9, mood: 'Homesick', note: NOTES[i % NOTES.length], status: 'Done' }); });
    calls.forEach((c) => { if (c.at > NOW()) c.at -= 864e5; }); // evening calls today have not happened yet
    V.db.set('hostelCalls', calls);

    // wallets: transactions this week (balances = opening + transactions)
    const tx = []; let tn = 0;
    const add = (s, dOff, h, m, k, a) => { let t = V.at(h, m, -dOff); if (t > NOW()) t -= 864e5; tx.push({ i: `w${++tn}`, s: s.id, t, k, a }); };
    const spender = bs.find((s) => houseOf(s) === 'Nanda' && !homesick.includes(s) && bal0(s.id) >= 1300 && bal0(s.id) <= 1700) || bs.find((s) => houseOf(s) === 'Nanda' && !homesick.includes(s));
    r.sample(bs.filter((s) => s !== spender), Math.min(150, bs.length - 1)).forEach((s) => {
      const c = r.int(1, 3);
      for (let j = 0; j < c; j++) {
        const k = r.weighted([['T', 55], ['L', 12], ['S', 15], ['H', 5], ['O', 6], ['U', 7]]);
        const a = k === 'T' ? -r.int(2, 12) * 10 : k === 'L' ? -r.int(6, 15) * 10 : k === 'S' ? -r.int(3, 25) * 10 : k === 'H' ? -80 : k === 'O' ? -r.int(20, 60) * 10 : r.pick([500, 1000, 1000, 2000]);
        add(s, r.int(0, 6), r.pick([11, 13, 16, 17, 18]), r.pick([5, 20, 35, 50]), k, a);
      }
    });
    if (spender) [[2, 160], [2, 120], [2, 140], [1, 150], [1, 130], [1, 170], [0, 140], [0, 110], [0, 120]].forEach(([d, a], i) => add(spender, d, 13 + (i % 3) * 2, 10 + i * 3, 'T', -a));
    // a cashless card never goes below zero: a parent top-up early in the week covers anyone who would have
    const net = new Map(); tx.forEach((t) => net.set(t.s, (net.get(t.s) || 0) + t.a));
    net.forEach((a, id) => { const b = bal0(id) + a; if (b < 0) { const s = stu(id); add(s, 6, 9, 15, 'U', Math.ceil((-b + 150) / 500) * 500); } });
    V.kvSet('walletTx', tx);
    V.kvSet('walletRules', { daily: 150, low: 300, lim: {}, reminded: null, spender: spender ? spender.id : null });

    // mess
    V.kvSet('messMenu', JSON.parse(JSON.stringify(MENU0)));
    const waste = [];
    for (let d = 13; d >= 0; d--) {
      const day = V.addDays(V.today, -d); const m = MENU0[dayKey(day)];
      const row = { date: V.iso(day) };
      MEALS.forEach((x) => { const portion = x.id === 's' ? 0.12 : x.id === 'b' ? 0.22 : 0.38; row[x.id] = +(bs.length * 0.93 * portion * (DISH[m[x.id]].waste / 100) * r.float(0.85, 1.15)).toFixed(1); });
      if (d === 0) { row.s = null; row.d = null; }
      waste.push(row);
    }
    V.kvSet('messWaste', waste);
  }

  /* ================================================================== allocation */
  let memo = null;
  function alloc() {
    const moves = V.kv('hostelMoves', {}); const bs = boarders(); const blocks = V.db.all('hostelBlocks');
    const key = `${bs.length}|${JSON.stringify(moves)}|${blocks.map((b) => b.rooms.length).join(',')}`;
    if (memo && memo.key === key) return memo;
    const byS = new Map(), byR = new Map(), roomInfo = new Map();
    blocks.forEach((b) => b.rooms.forEach((rm) => { byR.set(rm.code, []); roomInfo.set(rm.code, Object.assign({ house: b.house, block: b }, rm)); }));
    blocks.forEach((b) => {
      const list = bs.filter((s) => houseOf(s) === b.house).sort((x, y) => V.gradeIndex(x.grade) - V.gradeIndex(y.grade) || x.section.localeCompare(y.section) || x.name.localeCompare(y.name));
      const fill = b.rooms.slice(0, b.rooms.length - BANDS[H(b.house).band].spare);
      let ri = 0;
      list.forEach((s) => {
        while (ri < fill.length && byR.get(fill[ri].code).length >= b.beds) ri++;
        const rm = fill[ri] || b.rooms[b.rooms.length - 1];
        byR.get(rm.code).push(s); byS.set(s.id, rm.code);
      });
    });
    Object.entries(moves).forEach(([id, mv]) => {
      const to = mv && mv.room; const from = byS.get(id); const info = roomInfo.get(to); const s = stu(id);
      if (!s || !info || !from || from === to || byR.get(to).length >= info.beds || info.house !== houseOf(s)) return;
      byR.set(from, byR.get(from).filter((x) => x.id !== id)); byR.get(to).push(s); byS.set(id, to);
    });
    memo = { key, byS, byR, roomInfo };
    return memo;
  }
  const roomOf = (id) => alloc().byS.get(id) || null;

  /* ================================================================== state readers */
  function syncOut() {
    let ch = false;
    V.db.all('outpasses').forEach((o) => {
      if (!o.approvalId || o.status !== 'Pending') return;
      const a = V.db.get('approvals', o.approvalId); if (!a || a.status === 'Pending') return;
      o.status = a.status === 'Approved' ? 'Approved' : 'Rejected'; o.decidedAt = a.decidedAt || Date.now(); o.decidedBy = a.decidedBy || V.role().name; ch = true;
    });
    if (ch) V.save();
  }
  function data() {
    syncOut();
    const sid = hsid(); const bs = boarders(); const A = alloc();
    const ops = V.db.all('outpasses');
    const outNow = ops.filter((o) => o.status === 'Out');
    const outIds = new Set(outNow.map((o) => o.studentId));
    const sick = (V.health && V.health.sickBay ? V.health.sickBay(sid) : []).filter((v) => (stu(v.studentId) || {}).boarder);
    const sickIds = new Set(sick.map((v) => v.studentId));
    const now = V.nowAt().getTime();
    return { sid, bs, A, ops, outNow, outIds, sick, sickIds, now, blocks: V.db.all('hostelBlocks') };
  }
  /** Stored roll call, or an implied clean one once the slot has passed. */
  function rollOf(iso, slot, house) {
    const R = V.kv('hostelRoll', {}); const e = R[`${iso}|${slot}|${house}`]; if (e) return e;
    const sl = SLOT[slot]; const due = tAt(iso, `${sl.h}:${sl.m}`);
    if (iso < todayIso() || slot === 'am' || V.nowAt().getTime() >= due + 20 * 60e3) return { at: due + (V.hash(iso + slot + house) % 9) * 60e3, by: 'House warden', abs: [], found: {}, implied: true };
    return null;
  }
  function unaccounted(D) {
    const R = V.kv('hostelRoll', {}); const out = [];
    Object.entries(R).forEach(([k, e]) => {
      const [d, slot, house] = k.split('|'); if (d !== todayIso()) return;
      (e.abs || []).forEach((id) => { if ((e.found && e.found[id]) || D.outIds.has(id) || D.sickIds.has(id)) return; const s = stu(id); if (s) out.push({ s, key: k, slot, house, at: e.at }); });
    });
    return out;
  }
  const overdue = (D) => D.outNow.filter((o) => D.now > o.to && !o.called);
  const balFn = () => { const m = new Map(); V.kv('walletTx', []).forEach((t) => m.set(t.s, (m.get(t.s) || 0) + t.a)); return (id) => bal0(id) + (m.get(id) || 0); };
  const homesickOpen = () => V.db.all('hostelCalls').filter((c) => c.mood === 'Homesick' && !c.linked && c.status === 'Done');

  /* ================================================================== actions */
  function locate(u) {
    const R = V.kv('hostelRoll', {}); const e = R[u.key]; if (!e) return '';
    const where = FOUND[Math.abs(V.hash(u.s.id)) % FOUND.length];
    e.found = e.found || {}; e.found[u.s.id] = { at: NOW(), where }; V.save();
    V.log(`Roll call resolved — ${u.s.name} (${care.cls(u.s)}, ${u.house}) found ${where}`, { module: 'hostel', schoolId: u.s.schoolId });
    V.notify({ title: `${u.s.first || firstName(u.s.name)} located · ${u.house} House`, text: `Found ${where}. Roll call corrected.`, tone: 'good', icon: 'check-circle', schoolId: u.s.schoolId, href: 'hostel/rollcall' });
    return `${u.s.name} found ${where} — roll call corrected`;
  }
  function callGuardian(o) {
    const s = stu(o.studentId); o.called = Date.now(); V.save();
    V.log(`Overdue return — called ${o.guardian} for ${s ? s.name : 'boarder'} (due ${V.fmt.time(o.to)})`, { module: 'hostel', schoolId: o.schoolId });
    V.notify({ title: `Overdue return · ${s ? s.name : ''}`, text: `${o.guardian} called · expected back in 25 min · warden informed`, tone: 'warn', icon: 'phone', schoolId: o.schoolId, href: 'hostel/outpass' });
    return `${o.guardian} called — on the way, about 25 minutes`;
  }
  function decideOp(o, decision) {
    if (o.approvalId) V.decideApproval(o.approvalId, decision);
    else V.log(`${decision} hostel outpass — ${(stu(o.studentId) || {}).name || ''}`, { module: 'hostel', schoolId: o.schoolId });
    o.status = decision === 'Approved' ? 'Approved' : 'Rejected'; o.decidedAt = Date.now(); o.decidedBy = V.role().name; V.save();
  }
  function gatePass(o) {
    const s = stu(o.studentId); if (!s) return; const sc = V.schoolOf(o.schoolId);
    V.ui.print(`Gate pass — ${s.name}`, `<div style="max-width:440px;border:1px solid #ccc;border-radius:12px;padding:20px;font-family:inherit"><b style="font-size:12px;color:#666">${V.esc(sc.name)}, ${V.esc(sc.campus)} · Hostel gate pass</b><h2 style="margin:10px 0 2px">${V.esc(s.name)}</h2><p style="margin:0 0 12px">${care.cls(s)} · ${V.esc(houseOf(s))} House · Room ${V.esc(roomOf(s.id) || '—')}</p><div style="display:flex;gap:16px;align-items:center">${V.ui.qr('outpass-' + o.id, 112)}<div style="font-size:13px;line-height:1.7">${V.esc(o.kind)} outpass<br>Out: ${V.fmt.dt(o.from)}<br>Back by: ${V.fmt.dt(o.to)}<br>With: ${V.esc(o.guardian)} (${V.esc(o.rel)})<br>Approved by: ${V.esc(o.decidedBy || 'Principal')}</div></div><p style="font-size:11px;color:#777;margin-top:12px">Security scans this code at the gate on the way out and back in.</p></div>`);
    V.log(`Printed hostel gate pass for ${s.name}`, { module: 'hostel', schoolId: o.schoolId });
  }
  function bookCheckins(list) {
    let n = 0;
    list.forEach((c, i) => {
      const s = stu(c.studentId); if (!s) return; c.linked = Date.now();
      const cs = V.db.where('staff', (y) => y.schoolId === s.schoolId && y.role === 'Counsellor'); const co = cs[i % (cs.length || 1)];
      if (co) { V.db.add('counselSessions', { schoolId: s.schoolId, studentId: s.id, counsellorId: co.id, date: V.iso(care.workday(V.addDays(V.today, 1 + (i % 2)))), time: ['16:30', '17:00', '17:30'][i % 3], topic: isNew(s) ? 'Adjustment (new boarder)' : 'General check-in', mode: 'In person', referral: 'Warden', level: 'Standard', status: 'Scheduled', followUp: null, at: Date.now() }); n++; }
    });
    V.save(); V.log(`Booked ${n} counsellor check-ins for boarders who sounded homesick (warden referral)`, { module: 'hostel' });
    return n;
  }

  /* ================================================================== forms */
  const bPool = () => boarders();
  const pickStudent = (txt) => care.resolve(txt, bPool())[0] || null;
  function outpassForm(pre = {}) {
    const bs = bPool(); if (!bs.length) return V.toast('No boarders on the rolls', { tone: 'warn' });
    const sample = pre.student || bs[Math.abs(V.hash('op-sample')) % bs.length];
    const sat = V.addDays(V.today, ((6 - V.today.getDay() + 7) % 7) || 7);
    care.form({
      title: 'New outpass', sub: 'Sent to the approvals queue · parent OTP confirms the request',
      voiceSample: `Weekend outpass for ${sample.name} ${care.cls(sample)} from Saturday 10 am till Sunday 6 pm with his father`,
      fields: [
        { key: 'student', label: 'Boarder', required: true, span: 2, value: pre.student ? `${pre.student.name} ${care.cls(pre.student)}` : '', placeholder: 'Name and class, e.g. Kabir Rawat 9B', aliases: ['boarder', 'student', 'naam'] },
        { key: 'kind', label: 'Type', type: 'select', options: OP_KINDS, value: pre.kind || 'Weekend', aliases: ['type', 'outpass', 'chutti'] },
        { key: 'rel', label: 'Collected by', type: 'select', options: RELS, value: 'Father', aliases: ['with', 'collected by', 'ke saath'] },
        { key: 'fromDate', label: 'Out on', type: 'date', required: true, value: V.iso(sat), aliases: ['from', 'out on', 'se'] },
        { key: 'fromTime', label: 'Out at', type: 'time', required: true, value: '10:00' },
        { key: 'toDate', label: 'Back by', type: 'date', required: true, value: V.iso(V.addDays(sat, 1)), aliases: ['till', 'until', 'back by', 'tak'] },
        { key: 'toTime', label: 'Back at', type: 'time', required: true, value: '18:00' },
        { key: 'reason', label: 'Reason', type: 'textarea', rows: 2, placeholder: 'e.g. Family visit in town', aliases: ['reason', 'because', 'kyunki'] },
        { key: 'otp', label: 'Parent confirmation', type: 'checkbox', value: true, text: 'Parent OTP verified on the app' },
      ],
      submitLabel: 'Send for approval', submitIcon: 'send',
      onSubmit: (v) => {
        const s = pickStudent(v.student); if (!s) { V.toast('Could not find that boarder — try name and class', { tone: 'warn' }); return false; }
        const from = tAt(v.fromDate, v.fromTime), to = tAt(v.toDate, v.toTime);
        if (to <= from) { V.toast('“Back by” has to be after “Out on”', { tone: 'warn' }); return false; }
        const guardian = v.rel === 'Father' ? s.father : v.rel === 'Mother' ? s.mother : v.rel === 'School escort' ? 'School escort' : `${v.rel} on file`;
        const a = V.db.add('approvals', { schoolId: s.schoolId, type: 'Hostel outpass', module: 'hostel', title: `${s.name} · ${care.cls(s)} · ${v.kind} outpass`, detail: `With ${guardian} (${v.rel.toLowerCase()}) · ${V.fmt.dt(from)} → ${V.fmt.dt(to)}${v.otp ? ' · parent OTP verified' : ''}`, by: guardian, ref: s.id, status: 'Pending', at: Date.now() });
        const o = V.db.add('outpasses', { schoolId: s.schoolId, studentId: s.id, kind: v.kind, from, to, rel: v.rel, guardian, reason: v.reason || '', otp: !!v.otp, status: 'Pending', approvalId: a.id, at: Date.now() });
        V.log(`Outpass requested — ${s.name}, ${v.kind.toLowerCase()} (${V.fmt.dt(from)} → ${V.fmt.dt(to)})`, { module: 'hostel', schoolId: s.schoolId });
        if (v.kind === 'Day outing' && v.otp && ['warden', 'principal'].includes(V.role().id)) { decideOp(o, 'Approved'); V.toast(`Day outing approved for **${s.name}** — gate pass ready`, { tone: 'good' }); }
        else V.toast(`Outpass for **${s.name}** sent for approval`, { tone: 'good' });
        V.refresh();
      },
    }, (t) => {
      const low = V.ai.norm(t); const out = {};
      const s = pickStudent(t); if (s) out.student = `${s.name} ${care.cls(s)}`;
      out.kind = /weekend/.test(low) ? 'Weekend' : /medical|doctor|dentist|hospital/.test(low) ? 'Medical' : /wedding|function|shaadi/.test(low) ? 'Family function' : /vacation|holiday|break/.test(low) ? 'Vacation' : /outing|lunch|market|day out/.test(low) ? 'Day outing' : null;
      const fm = low.match(/\bfrom (.+?)(?= to | till | until | tak |$)/); const tm = low.match(/\b(?:to|till|until|tak) (.+?)(?= with | for | because |$)/);
      if (fm) { out.fromDate = V.ai.parseDate(fm[1]); out.fromTime = V.ai.parseTime(fm[1]); }
      if (tm) { out.toDate = V.ai.parseDate(tm[1]); out.toTime = V.ai.parseTime(tm[1]); }
      const g = low.match(/\bwith (?:his |her )?(father|dad|papa|mother|mom|mum|mummy|uncle|aunt|local guardian|grand\w+)/);
      if (g) out.rel = /father|dad|papa/.test(g[1]) ? 'Father' : /mother|mom|mum|mummy/.test(g[1]) ? 'Mother' : /grand/.test(g[1]) ? 'Grandparent' : 'Local guardian';
      return out;
    });
  }
  function topupForm(pre) {
    const bs = bPool(); if (!bs.length) return;
    const sample = pre || bs[Math.abs(V.hash('w-sample')) % bs.length];
    care.form({
      title: 'Top up a wallet', sub: 'Pocket money for the tuck shop, laundry and outings',
      voiceSample: `Top up 1000 rupees for ${sample.name} ${care.cls(sample)} by parent UPI`,
      fields: [
        { key: 'student', label: 'Boarder', required: true, span: 2, value: pre ? `${pre.name} ${care.cls(pre)}` : '', placeholder: 'Name and class', aliases: ['boarder', 'student', 'for'] },
        { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 50, step: 50, value: 1000, aliases: ['amount', 'rupees', 'rs', 'paise'] },
        { key: 'mode', label: 'Paid by', type: 'select', options: ['Parent UPI', 'Cash at accounts', 'From fee account'], value: 'Parent UPI', aliases: ['by', 'via', 'mode'] },
        { key: 'note', label: 'Note', placeholder: 'Optional', aliases: ['note'] },
      ],
      submitLabel: 'Add to wallet', submitIcon: 'wallet',
      onSubmit: (v) => {
        const s = pickStudent(v.student); if (!s) { V.toast('Could not find that boarder', { tone: 'warn' }); return false; }
        const a = Math.round(+v.amount || 0); if (a < 50) { V.toast('Minimum top-up is ₹50', { tone: 'warn' }); return false; }
        V.kv('walletTx', []).push({ i: V.uid('w'), s: s.id, t: NOW(), k: 'U', a, m: v.mode }); V.save();
        V.log(`Wallet top-up ${V.fmt.inr(a)} for ${s.name} (${v.mode})`, { module: 'hostel', schoolId: s.schoolId });
        V.toast(`${V.fmt.inr(a)} added — **${s.first || firstName(s.name)}’s** balance is ${V.fmt.inr(balFn()(s.id))}`, { tone: 'good' }); V.refresh();
      },
    }, (t) => { const out = {}; const s = pickStudent(t); if (s) out.student = `${s.name} ${care.cls(s)}`; const a = V.ai.parseAmount(t.replace(/\b\d{1,2}\s*[a-e]\b/i, '')); if (a) out.amount = a; const low = t.toLowerCase(); out.mode = /cash/.test(low) ? 'Cash at accounts' : /fee/.test(low) ? 'From fee account' : /upi|gpay|phonepe|paytm/.test(low) ? 'Parent UPI' : null; return out; });
  }
  function visitForm(pre) {
    const bs = bPool(); if (!bs.length) return;
    const sample = pre || bs[Math.abs(V.hash('v-sample')) % bs.length];
    const sun = V.addDays(V.today, ((7 - V.today.getDay()) % 7) || 7);
    care.form({
      title: 'Book a visit', sub: 'Visiting Sundays · 10–12 and 3–5 · visitors must be on the guardian list',
      voiceSample: `Book a visit for ${sample.name} ${care.cls(sample)} this Sunday morning, her mother is coming`,
      fields: [
        { key: 'student', label: 'Boarder', required: true, span: 2, value: pre ? `${pre.name} ${care.cls(pre)}` : '', placeholder: 'Name and class', aliases: ['boarder', 'student', 'for'] },
        { key: 'rel', label: 'Visitor', type: 'select', options: ['Father', 'Mother', 'Both parents', 'Grandparents', 'Local guardian'], value: 'Both parents', aliases: ['visitor', 'coming', 'aa rahe'] },
        { key: 'date', label: 'Sunday', type: 'date', required: true, value: V.iso(sun), aliases: ['on', 'date'] },
        { key: 'slot', label: 'Slot', type: 'select', options: ['10:00–12:00', '15:00–17:00'], value: '10:00–12:00', aliases: ['slot', 'time'] },
        { key: 'idType', label: 'Photo ID at the gate', type: 'select', options: ['Aadhaar', 'Driving licence', 'Passport', 'Voter ID'], value: 'Aadhaar', aliases: ['id'] },
      ],
      submitLabel: 'Book visit', submitIcon: 'calendar',
      onSubmit: (v) => {
        const s = pickStudent(v.student); if (!s) { V.toast('Could not find that boarder', { tone: 'warn' }); return false; }
        const who = v.rel === 'Father' ? s.father : v.rel === 'Mother' ? s.mother : v.rel === 'Both parents' ? `${s.father} & ${s.mother}` : v.rel === 'Grandparents' ? `${s.name.split(' ').slice(-1)[0]} grandparents` : 'Local guardian on file';
        V.db.add('hostelVisits', { schoolId: s.schoolId, studentId: s.id, visitor: who, rel: v.rel, date: v.date, slot: v.slot, idType: v.idType, status: 'Booked', ok: true });
        V.log(`Visit booked — ${who} for ${s.name}, ${V.fmt.date(v.date, 'day')} ${v.slot}`, { module: 'hostel', schoolId: s.schoolId });
        V.toast(`Visit booked for **${V.fmt.date(v.date, 'day')}, ${v.slot}** — gate list updated`, { tone: 'good' }); V.refresh();
      },
    }, (t) => { const low = t.toLowerCase(); const out = {}; const s = pickStudent(t); if (s) out.student = `${s.name} ${care.cls(s)}`; out.slot = /morning|subah|10/.test(low) ? '10:00–12:00' : /evening|afternoon|shaam|3 ?pm/.test(low) ? '15:00–17:00' : null; out.rel = /both|parents/.test(low) ? 'Both parents' : /mother|mom|mummy|maa/.test(low) ? 'Mother' : /father|dad|papa/.test(low) ? 'Father' : /grand|dadi|nani|dada|nana/.test(low) ? 'Grandparents' : /guardian/.test(low) ? 'Local guardian' : null; out.date = V.ai.parseDate(low); return out; });
  }
  function issueForm(room) {
    const codes = V.db.all('hostelBlocks').flatMap((b) => b.rooms.map((r) => r.code));
    care.form({
      title: 'Report a room issue', sub: 'Goes to the estate team · high priority is attended within 4 hours',
      voiceSample: 'Geyser not working in KED-106, urgent',
      fields: [
        { key: 'room', label: 'Room', type: 'select', required: true, options: codes, value: room || '', aliases: ['room', 'kamra'] },
        { key: 'type', label: 'Type', type: 'select', options: ['Geyser', 'Plumbing', 'Electrical', 'Furniture', 'Pest control', 'Other'], value: 'Other', aliases: ['type'] },
        { key: 'what', label: 'What is wrong', type: 'textarea', rows: 2, required: true, placeholder: 'e.g. Tap leaking in the washroom', aliases: ['issue', 'problem', 'kharab'] },
        { key: 'pri', label: 'Priority', type: 'select', options: ['Normal', 'High'], value: 'Normal', aliases: ['priority', 'urgent'] },
      ],
      submitLabel: 'Raise work order', submitIcon: 'wrench',
      onSubmit: (v) => {
        const b = V.db.all('hostelBlocks').find((x) => x.rooms.some((r) => r.code === v.room)); if (!b) return false;
        b.issues.push({ id: V.uid('iss'), room: v.room, what: v.what, type: v.type, pri: v.pri, status: 'Open', at: Date.now() }); V.save();
        V.log(`Room issue reported — ${v.room}: ${v.what}`, { module: 'hostel', schoolId: b.schoolId });
        V.toast(`Work order raised for **${v.room}**`, { tone: 'good' }); V.refresh();
      },
    }, (t) => { const low = t.toLowerCase(); const out = {}; const m = low.match(/\b([a-z]{3})\s*-?\s*(\d{3})\b/); if (m && codes.includes(`${m[1].toUpperCase()}-${m[2]}`)) out.room = `${m[1].toUpperCase()}-${m[2]}`; out.type = /geyser|hot water/.test(low) ? 'Geyser' : /tap|leak|flush|drain|pipe/.test(low) ? 'Plumbing' : /light|fan|socket|switch|bulb/.test(low) ? 'Electrical' : /bed|cupboard|chair|table|hinge/.test(low) ? 'Furniture' : /rat|cockroach|pest|bug/.test(low) ? 'Pest control' : null; out.pri = /urgent|jaldi|asap|spark|danger/.test(low) ? 'High' : null; out.what = t.replace(/\b[a-z]{3}\s*-?\s*\d{3}\b/i, '').replace(/,?\s*urgent\.?/i, '').trim(); return out; });
  }

  /* ================================================================== drawers */
  V.openBoarder = (id) => {
    const s = stu(id); if (!s) return;
    const D = data(); const room = roomOf(s.id); const info = room ? D.A.roomInfo.get(room) : null;
    const mates = room ? D.A.byR.get(room).filter((x) => x.id !== s.id) : [];
    const block = D.blocks.find((b) => b.house === houseOf(s));
    const ops = V.sortBy(D.ops.filter((o) => o.studentId === s.id), (o) => -o.from).slice(0, 5);
    const calls = V.sortBy(V.db.all('hostelCalls').filter((c) => c.studentId === s.id), (c) => -c.at).slice(0, 3);
    const where = D.outIds.has(s.id) ? 'Out on a pass' : D.sickIds.has(s.id) ? 'In the sick bay' : 'In house';
    const bal = balFn()(s.id);
    V.ui.drawer({
      title: V.esc(s.name), sub: `${care.cls(s)} · ${houseOf(s)} House · Room ${room || '—'}`, head: V.ui.avatar(s.name, { size: 44 }),
      body: `${V.ui.kv([['Right now', V.ui.badge(where, where === 'In house' ? 'good' : where === 'Out on a pass' ? 'info' : 'warn')], ['Room', `${room || '—'}${info ? ` · ${info.block.kind.toLowerCase()} · floor ${info.floor}` : ''}`], ['Room-mates', mates.length ? mates.map((m) => V.esc(m.name)).join(', ') : 'None'], ['House warden', V.esc(block ? staffName(block.warden) : '—')], ['Wallet', `<b class="num">${V.fmt.inr(bal)}</b>${bal < 300 ? ' ' + V.ui.badge('Low', 'warn', { dot: false }) : ''}`], ['Allergies', s.allergies ? V.ui.badge(s.allergies, s.allergies === 'Peanuts' ? 'bad' : 'warn', { dot: false }) : 'None on record'], ['Guardians', `${V.esc(s.father)} · ${V.esc(s.mother)}<br><span class="muted">${V.fmt.mask(s.phone)}</span>`]])}
        <div class="care-h">Outpasses</div>${ops.length ? V.ui.timeline(ops.map((o) => ({ time: `${V.fmt.dt(o.from)} → ${V.fmt.time(o.to)}`, title: `${o.kind} · ${o.status}${o.late ? ' · back late' : ''}`, text: `With ${o.guardian}`, tone: o.late ? 'bad' : o.status === 'Returned' ? 'good' : '' }))) : '<p class="muted" style="font-size:13px">No outpasses this term.</p>'}
        <div class="care-h">Calls home</div>${calls.length ? calls.map((c) => `<div class="row gap-s" style="font-size:13px;padding:4px 0">${V.ui.badge(c.mood, c.mood === 'Homesick' ? 'warn' : c.mood === 'Happy' ? 'good' : 'info', { dot: false })}<span class="ink2">${V.fmt.dt(c.at)} · ${V.esc(c.with)} · ${c.mins} min</span></div>${c.note ? `<p class="muted" style="font-size:12.5px;margin:2px 0 6px">${canNotes() ? V.esc(c.note) : care.lock('Note restricted', 'Call notes are visible to the warden and the principal')}</p>` : ''}`).join('') : '<p class="muted" style="font-size:13px">No calls logged this week.</p>'}`,
      actions: [
        { label: 'Top up', kind: 'soft', icon: 'wallet', onClick: () => topupForm(s) },
        { label: 'Move room', kind: 'soft', icon: 'bed', keepOpen: true, onClick: (api, el) => moveMenu(el, s, () => { api.close(); V.openBoarder(s.id); }) },
        { label: 'Issue outpass', icon: 'log-out', onClick: () => outpassForm({ student: s }) },
      ],
    });
  };
  function moveMenu(el, s, done) {
    const A = alloc(); const cur = roomOf(s.id); const house = houseOf(s);
    const vac = [...A.roomInfo.values()].filter((r) => r.house === house && r.code !== cur && A.byR.get(r.code).length < r.beds);
    V.ui.menu(el, [{ header: `Move within ${house} House` }, ...(vac.length ? vac.slice(0, 10).map((r) => ({ label: `${r.code} · ${A.byR.get(r.code).length}/${r.beds} beds`, icon: 'bed', run: () => {
      const mv = V.kv('hostelMoves', {}); mv[s.id] = { room: r.code, why: 'warden', at: Date.now() }; V.save();
      V.log(`Room change — ${s.name} moved ${cur} → ${r.code}`, { module: 'hostel', schoolId: s.schoolId });
      V.toast(`**${s.first || firstName(s.name)}** moved to ${r.code} — house register and laundry tags updated`, { tone: 'good' }); V.refresh(); if (done) done();
    } })) : [{ label: 'No vacant beds in this house', icon: 'x', run: () => {} }])]);
  }
  function openRoom(code) {
    const D = data(); const info = D.A.roomInfo.get(code); if (!info) return;
    const occ = D.A.byR.get(code); const iss = info.block.issues.filter((i) => i.room === code && i.status !== 'Fixed');
    V.ui.drawer({
      title: `Room ${V.esc(code)}`, sub: `${info.house} House · ${info.block.kind.toLowerCase()} · floor ${info.floor} · ${occ.length}/${info.beds} beds`,
      body: `${iss.length ? iss.map((i) => care.note(`<b>${V.esc(i.what)}</b> · reported ${V.fmt.rel(i.at)} · ${V.esc(i.status)}`, 'wrench')).join('') : ''}<div class="list">${occ.length ? occ.map((x) => `<div class="li">${V.ui.who(x.name, `${care.cls(x)}${x.allergies ? ' · ' + x.allergies : ''}`)}<span class="right"></span>${V.ui.btn('Move', { kind: 'soft', size: 'xs', icon: 'bed', act: 'hs-rm-move', id: x.id })}</div>`).join('') : V.ui.empty('Empty room', 'bed')}</div>`,
      actions: [{ label: 'Report issue', kind: 'soft', icon: 'wrench', onClick: () => issueForm(code) }, { label: 'Done', kind: 'primary' }],
      onOpen: (api) => V.bind(api.el, { 'hs-rm-move': (b) => { const x = stu(b.dataset.id); if (x) moveMenu(b, x, () => api.close()); } }),
    });
  }
  function openOutpass(o) {
    const s = stu(o.studentId); if (!s) return;
    const tl = [{ time: V.fmt.dt(o.at), title: 'Requested', text: `${o.kind} · with ${o.guardian}${o.otp ? ' · parent OTP verified' : ''}` }];
    if (o.decidedAt || ['Approved', 'Out', 'Returned', 'Rejected'].includes(o.status)) tl.push({ time: V.fmt.dt(o.decidedAt || o.at + 3 * 3600e3), title: o.status === 'Rejected' ? 'Rejected' : 'Approved', text: o.note || `by ${o.decidedBy || 'Principal'}`, tone: o.status === 'Rejected' ? 'bad' : 'good' });
    if (o.outAt) tl.push({ time: V.fmt.dt(o.outAt), title: 'Left through the gate', text: 'Gate pass scanned', tone: 'good' });
    if (o.inAt) tl.push({ time: V.fmt.dt(o.inAt), title: o.late ? 'Back late' : 'Back on time', text: o.late ? `${Math.round((o.inAt - o.to) / 60e3)} min after the agreed time` : 'Signed in by the warden', tone: o.late ? 'bad' : 'good' });
    V.ui.drawer({ title: V.esc(s.name), sub: `${care.cls(s)} · ${houseOf(s)} House · ${o.kind} outpass`, head: V.ui.avatar(s.name, { size: 44 }),
      body: `${V.ui.kv([['Out', V.fmt.dt(o.from)], ['Back by', V.fmt.dt(o.to)], ['With', `${V.esc(o.guardian)} (${V.esc(o.rel)})`], ['Reason', V.esc(o.reason || '—')], ['Status', V.ui.badge(o.status, OP_TONE[o.status])]])}<div class="care-h">Timeline</div>${V.ui.timeline(tl)}`,
      actions: [{ label: 'Boarder profile', kind: 'soft', icon: 'user', onClick: () => V.openBoarder(s.id) }, ...(['Approved', 'Out'].includes(o.status) ? [{ label: 'Print gate pass', icon: 'qr', onClick: () => gatePass(o) }] : [])] });
  }

  /* ================================================================== render */
  function render(root, ctx) {
    if (!hasBoarding()) return dayView(root);
    const D = data();
    const tab = ['rooms', 'rollcall', 'outpass', 'mess', 'wallet', 'visits'].includes(ctx.sub) ? ctx.sub : 'overview';
    const un = unaccounted(D); const pend = D.ops.filter((o) => o.status === 'Pending');
    const pg = V.ui.page(root, {
      title: 'Hostel & <b>boarding</b>',
      sub: [V.isGroup() ? 'Dehradun is the only residential campus' : `${D.blocks.length} houses`, `${V.fmt.num(D.bs.length)} boarders`, un.length ? `${un.length} unaccounted` : `${D.outNow.length} out on a pass`],
      tabs: [
        { id: 'overview', label: 'Overview' }, { id: 'rooms', label: 'Rooms' }, { id: 'rollcall', label: 'Roll call', count: un.length || null },
        { id: 'outpass', label: 'Outpasses', count: pend.length || null }, { id: 'mess', label: 'Mess' }, { id: 'wallet', label: 'Wallet' }, { id: 'visits', label: 'Visits & calls' },
      ],
      tab,
      actions: [
        { label: 'Roll call', icon: 'clipboard-check', kind: 'ghost', onClick: () => V.go('hostel/rollcall') },
        { label: 'Top up', icon: 'wallet', kind: 'soft', onClick: () => topupForm() },
        { label: 'New outpass', icon: 'log-out', onClick: () => outpassForm() },
      ],
    });
    Object.assign(D, { root, un, pend });
    ({ rooms: tabRooms, rollcall: tabRoll, outpass: tabOutpass, mess: tabMess, wallet: tabWallet, visits: tabVisits }[tab] || tabOverview)(pg, D);
  }
  function dayView(root) {
    const sc = V.school(); const h = V.schoolOf(hsid()); const n = boarders().length;
    V.ui.page(root, { title: 'Hostel & <b>boarding</b>', sub: ['Day school · no boarders'] });
    root.querySelector('.pg-body').innerHTML = V.ui.panel({ body: `<div class="care-empty">${V.icon('bed', 34)}<h3>${V.esc(sc.short)} is a <b>day school</b></h3><p>There are no boarders on this campus. ${h ? `Aranya’s residential campus is <b>${V.esc(h.short)}</b> — ${V.fmt.num(n)} boarders in six houses, with roll calls, outpasses, the mess and wallets all run from here.` : ''}</p>${h ? V.ui.btn(`Open ${h.short}`, { kind: 'primary', icon: 'arrow-right', act: 'hs-open' }) : ''}</div>` });
    V.bind(root, { 'hs-open': () => { V.setSchool(hsid()); V.go('hostel'); } });
  }

  function leaving(D) {
    const up = V.sortBy(D.ops.filter((o) => (o.status === 'Pending' || o.status === 'Approved') && o.from > NOW()), (o) => o.from);
    if (!up.length) return '';
    return `<div class="care-h" style="margin-top:20px">Leaving next</div><div class="list">${up.slice(0, 3).map((o) => { const s = stu(o.studentId); return s ? `<div class="li clk" data-act="hs-outrow" data-id="${o.id}" style="padding:9px 0">${V.ui.who(s.name, `${o.kind} · ${V.fmt.date(o.from, 'short')}, ${V.fmt.time(o.from)}`)}<span class="right">${V.ui.badge(o.status, OP_TONE[o.status])}</span></div>` : ''; }).join('')}</div>`;
  }
  /* ------------------------------------------------------------------ overview */
  function outList(D, od) {
    const out = V.sortBy(D.ops.filter((o) => o.status === 'Out'), (o) => o.to);
    if (!out.length) return '';
    return `<div class="care-h" style="margin-top:20px">Out right now</div><div class="list">${out.slice(0, 4).map((o) => { const s = stu(o.studentId); const late = od.includes(o); return s ? `<div class="li clk" data-act="hs-outrow" data-id="${o.id}" style="padding:9px 0">${V.ui.who(s.name, `${o.kind} · back by ${V.fmt.time(o.to)}`)}<span class="right">${late ? V.ui.badge('Overdue', 'bad') : V.ui.badge('Out', OP_TONE.Out)}</span></div>` : ''; }).join('')}</div>`;
  }
  function tabOverview(pg, D) {
    const { bs, A, un } = D;
    const od = overdue(D); const hs = homesickOpen(); const bal = balFn(); const rules = V.kv('walletRules', {});
    const low = bs.filter((s) => bal(s.id) < (rules.low || 300));
    const items = [];
    if (un.length) { const u = un[0]; items.push({ tone: 'bad', text: `**${u.s.name}** (${care.cls(u.s)}, ${u.house}) was marked absent at the ${SLOT[u.slot].label.toLowerCase()} roll call and is not on an outpass or in the sick bay. I can check the gate log and the activity rosters, and ask the house captain.`, action: { label: 'Locate now', icon: 'search', run: () => { const r = locate(u); setTimeout(V.refresh, 900); return r; } } }); }
    if (od.length) { const o = od[0]; const s = stu(o.studentId); items.push({ tone: 'warn', text: `**${s ? s.name : 'A boarder'}** was due back at ${V.fmt.time(o.to)} from a ${o.kind.toLowerCase()} and has not signed in. I can call ${o.guardian} and keep the warden posted.`, action: { label: o.rel === 'School escort' ? 'Call escort' : 'Call guardian', icon: 'phone', run: () => { const r = callGuardian(o); setTimeout(V.refresh, 900); return r; } } }); }
    if (hs.length) { const nw = hs.filter((c) => { const s = stu(c.studentId); return s && isNew(s); }).length; items.push({ tone: 'info', text: `**${hs.length} boarders** sounded homesick on calls home this week${nw ? ` — ${nw} of them are new boarders` : ''}. A short counsellor check-in in the first fortnight of winter usually helps.`, action: { label: 'Book check-ins', icon: 'heart', run: () => { const n = bookCheckins(hs); setTimeout(V.refresh, 900); return `${n} check-ins booked · warden and counsellors informed`; } } }); }
    if (low.length && rules.reminded !== todayIso() && items.length < 4) items.push({ tone: 'info', text: `**${low.length} wallets** are below ${V.fmt.inr(rules.low || 300)}. A gentle top-up reminder to those parents before Sunday avoids an empty tuck-shop week.`, action: { label: 'Send reminders', icon: 'send', run: () => { rules.reminded = todayIso(); V.save(); V.log(`Wallet top-up reminders sent to ${low.length} families`, { module: 'hostel' }); setTimeout(V.refresh, 900); return `${low.length} reminders sent on the parent app`; } } });
    V.ai.strip(pg.ai, items.slice(0, 4));

    const beds = D.blocks.reduce((n, b) => n + b.rooms.reduce((m, r) => m + r.beds, 0), 0);
    const inHouse = bs.length - D.outIds.size - D.sickIds.size - un.length;
    pg.body.innerHTML = `
      ${V.isGroup() ? care.note(`Only <b>Dehradun</b> is residential — everything here is its six houses. The other four campuses are day schools.`, 'bed', V.ui.btn('Open Dehradun', { kind: 'soft', size: 'sm', icon: 'arrow-right', act: 'hs-open' })) : ''}
      ${V.ui.kpis([
        { label: 'Boarders', value: bs.length, sub: `${bs.filter((s) => s.gender === 'F').length} girls · ${bs.filter((s) => s.gender !== 'F').length} boys`, icon: 'users' },
        { label: 'In house now', value: inHouse, sub: un.length ? `${un.length} unaccounted` : 'all accounted for', icon: 'home', tone: un.length ? 'bad' : null },
        { label: 'Out on a pass', value: D.outIds.size, sub: od.length ? `${od.length} overdue` : `${D.ops.filter((o) => o.status === 'Approved').length} approved, not out yet`, icon: 'log-out' },
        { label: 'In the sick bay', value: D.sickIds.size, sub: 'resting today', icon: 'stethoscope', href: 'health' },
        { label: 'Bed occupancy', value: beds ? bs.length / beds : 0, fmt: 'pct', sub: `${beds - bs.length} beds free`, icon: 'bed', href: 'hostel/rooms' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Houses', sub: 'Tap a house to open its roll call', flush: true, body: '<div id="hs-houses" class="hs-nofoot"></div>' })}
        ${V.ui.panel({ title: 'Where boarders are', sub: 'Right now', body: `<div id="hs-where"></div>${outList(D, od)}` })}
      </div>
      <div class="grid g2 mt">
        ${V.isGroup() ? `<div class="stack">${V.ui.panel({ title: 'Boarders vs day scholars', sub: `${V.schoolOf(D.sid).short} · this term`, body: cmpHtml(D) })}${V.ui.panel({ title: 'Across the group', sub: 'Students by campus · boarders in Dehradun only', body: '<div class="chart" id="hs-grp"></div>' })}</div>` : V.ui.panel({ title: 'The hostel day', sub: `${V.fmt.date(V.today, 'day')} · weekend timetable`, body: dayTimeline() })}
        <div class="stack">
          ${V.ui.panel({ title: 'Sick bay', sub: `${D.sick.length} boarder${D.sick.length === 1 ? '' : 's'} resting · from the infirmary`, flush: true, right: V.ui.btn('Infirmary', { kind: 'ghost', size: 'sm', icon: 'arrow-right', act: 'hs-health' }), body: D.sick.length ? `<div class="list">${D.sick.map((v) => { const s = stu(v.studentId); return s ? `<div class="li clk" data-act="hs-boarder" data-id="${s.id}">${V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)} · room ${roomOf(s.id) || '—'} · since ${V.fmt.time(v.at)}`)}<span class="right"></span>${care.can('health') ? `<span class="muted" style="font-size:12px">${V.esc(v.complaint)}</span>` : care.lock()}</div>` : ''; }).join('')}</div>` : V.ui.empty('Nobody in the sick bay', 'bed') })}
          ${V.ui.panel({ title: 'Automations', flush: true, body: '<div id="hs-auto"></div>' })}
        </div>
      </div>`;

    const rows = HOUSES.map((h) => {
      const b = D.blocks.find((x) => x.house === h.house); const list = bs.filter((s) => houseOf(s) === h.house);
      const cap = b ? b.rooms.reduce((n, r) => n + r.beds, 0) : 0;
      const last = [...SLOTS].reverse().map((sl) => [sl, rollOf(todayIso(), sl.id, h.house)]).find(([, e]) => e);
      const miss = un.filter((u) => u.house === h.house).length;
      return { id: h.house, h, b, n: list.length, cap, out: list.filter((s) => D.outIds.has(s.id)).length, sick: list.filter((s) => D.sickIds.has(s.id)).length, last, miss };
    });
    V.ui.table(pg.body.querySelector('#hs-houses'), {
      rows, toolbar: false, pageSize: 6,
      columns: [
        { key: 'h', label: 'House', render: (x) => `<div class="row gap-s"><span class="hs-sw" style="background:${HCOL[x.id]}"></span><div><b style="font-weight:600">${x.id}</b><div class="muted" style="font-size:12px">${x.h.gender === 'F' ? 'Girls' : 'Boys'} · ${BANDS[x.h.band].label}</div></div></div>` },
        { key: 'w', label: 'Warden', render: (x) => `<span class="ink2">${V.esc(x.b ? staffName(x.b.warden) : '—')}</span>` },
        { key: 'occ', label: 'Beds', render: (x) => `<div class="row gap-s" style="min-width:120px">${V.ui.progress(x.n, { max: x.cap || 1, w: 70, tone: x.n / (x.cap || 1) > 0.95 ? 'warn' : '' })}<span class="num muted" style="font-size:12px">${x.n}/${x.cap}</span></div>` },
        { key: 'out', label: 'Out', align: 'r', render: (x) => `<span class="num ink2">${x.out || '—'}</span>` },
        { key: 'roll', label: 'Last roll call', render: (x) => (x.miss ? V.ui.badge(`${x.miss} unaccounted`, 'bad') : x.last ? `<span class="row gap-s ink2" style="font-size:12.5px;white-space:nowrap">${V.icon('check', 14)}${x.last[0].label} · ${V.fmt.time(x.last[1].at)}</span>` : '<span class="muted">—</span>') },
      ],
      onRow: (x) => { UI.house = x.id; V.go('hostel/rollcall'); },
    });
    V.chart.donut(pg.body.querySelector('#hs-where'), { items: [{ label: 'In house', value: inHouse, color: 'var(--s3)' }, { label: 'On a pass', value: D.outIds.size, color: 'var(--s1)' }, { label: 'Sick bay', value: D.sickIds.size, color: 'var(--s4)' }, ...(un.length ? [{ label: 'Unaccounted', value: un.length, color: 'var(--s8)' }] : [])], center: { value: V.fmt.num(inHouse), label: 'in house' }, size: 128, thickness: 16 });
    const grpEl = pg.body.querySelector('#hs-grp');
    if (grpEl) { const sc = V.schools(); const act = V.db.where('students', (s) => s.status === 'Active'); const cnt = (id, b) => act.filter((s) => s.schoolId === id && !!s.boarder === b).length; const day = sc.map((x) => cnt(x.id, false)), brd = sc.map((x) => cnt(x.id, true)); V.chart.bar(grpEl, { labels: sc.map((x) => x.short || x.campus || x.id), series: [{ name: 'Day scholars', values: day, color: 'var(--s1)' }, { name: 'Boarders', values: brd, color: 'var(--brand)' }], stacked: true, height: 200, ...care.axis(Math.max(...sc.map((x, i) => day[i] + brd[i]))) }); }
    V.bind(D.root, { 'hs-open': () => { V.setSchool(D.sid); V.go('hostel'); }, 'hs-health': () => V.go('health'), 'hs-boarder': (el) => V.openBoarder(el.dataset.id), 'hs-outrow': (el) => { const o = V.db.get('outpasses', el.dataset.id); if (o) openOutpass(o); } });
    care.autos(pg.body.querySelector('#hs-auto'), 'hostel', [
      { id: 'hs-roll-remind', name: 'Roll-call reminders', rule: 'Ten minutes before 6:15 am, 7:30 pm and 9:30 pm · each house warden gets a nudge', icon: 'clipboard-check', ago: 95, last: 'Six wardens reminded for evening study', run: () => `${D.blocks.length} wardens reminded · next roll call ${nextSlot().label.toLowerCase()} at ${nextSlot().at}` },
      { id: 'hs-late', name: 'Late-return escalation', rule: '20 min past “back by” · call the guardian, then alert the warden and principal', icon: 'phone', ago: 34, last: od.length ? `${od.length} overdue · guardian call queued` : 'Nobody overdue', refresh: true, run: () => { const o2 = overdue(data()); o2.forEach(callGuardian); return o2.length ? `${o2.length} guardian${o2.length > 1 ? 's' : ''} called` : 'nobody overdue — nothing to do'; } },
      { id: 'hs-wallet', name: 'Low-wallet reminder', rule: 'Fridays 6 pm · wallets under ₹300 get a parent reminder', icon: 'wallet', ago: 26 * 60, last: `${low.length} families reminded`, run: () => { rules.reminded = todayIso(); V.save(); return `${low.length} reminders sent`; } },
      { id: 'hs-menu', name: 'Publish next week’s menu', rule: 'Sundays 6 pm · menu and allergy notes to parents and the mess', icon: 'utensils', ago: 6 * 24 * 60, last: 'Menu published to 400+ families', run: () => `Menu published to ${V.fmt.num(bs.length)} families · allergy trays flagged to the mess` },
    ]);
  }
  function nextSlot() { const now = V.nowAt(); const t = now.getHours() + now.getMinutes() / 60; const s = SLOTS.find((x) => x.h + x.m / 60 > t) || SLOTS[0]; return { label: s.label, at: V.fmt.time(V.at(s.h, s.m)) }; }
  function dayTimeline() {
    const t = V.nowAt(); const h = t.getHours() + t.getMinutes() / 60;
    const steps = [[6, 0, 'Wake-up'], [6, 15, 'Morning roll call', 'Each house warden counts in'], [7, 30, 'Breakfast'], [9, 0, 'Saturday clubs & hobby classes'], [13, 15, 'Lunch'], [14, 30, 'Rest hour · outpasses leave'], [16, 0, 'Games'], [17, 0, 'Snacks'], [19, 30, 'Evening study & roll call'], [20, 30, 'Dinner'], [21, 30, 'Lights out & roll call']];
    const nextI = steps.findIndex(([a, b]) => a + b / 60 > h);
    return V.ui.timeline(steps.map(([a, b, title, text], i) => ({ time: `${V.fmt.time(V.at(a, b))}${i === nextI ? ' · next' : ''}`, title, text: text || '', tone: a + b / 60 <= h ? 'good' : i === nextI ? 'warn' : '' })));
  }
  function cmpNote(rows) {
    const [att, , inf, , ew] = rows; const out = [];
    out.push(Math.abs(att[1] - att[2]) < 0.6 ? 'Attendance is level' : att[1] > att[2] ? 'Boarders attend a little more' : 'Day scholars attend a little more');
    out.push(inf[1] > inf[2] * 1.15 ? 'boarders see the nurse more — expected with 24-hour care' : 'infirmary use is similar');
    const tail = ew[1] > ew[2] + 0.4 ? 'More boarders sit on the early-warning list — worth a look before winter break.' : 'Fewer boarders are on the early-warning list than day scholars.';
    return `${out.join('; ')}. ${tail}`;
  }
  function cmpHtml(D) {
    const day = V.db.where('students', (s) => s.schoolId === D.sid && s.status === 'Active' && !s.boarder);
    const bs = D.bs; const vis = care.peek('infirmaryVisits').filter((v) => v.schoolId === D.sid);
    const per100 = (list, fn) => (list.length ? (fn(new Set(list.map((s) => s.id))) / list.length) * 100 : 0);
    const cs = care.peek('counselSessions').filter((c) => c.schoolId === D.sid);
    const rows = [
      ['Attendance', V.avg(bs, (s) => s.att), V.avg(day, (s) => s.att), (v) => `${v.toFixed(1)}%`, 100],
      ['Average score', V.avg(bs, (s) => s.score), V.avg(day, (s) => s.score), (v) => `${v.toFixed(0)}%`, 100],
      ['Infirmary visits / 100', per100(bs, (ids) => vis.filter((v) => ids.has(v.studentId)).length), per100(day, (ids) => vis.filter((v) => ids.has(v.studentId)).length), (v) => v.toFixed(1), null],
      ['Counselling / 100', per100(bs, (ids) => cs.filter((c) => ids.has(c.studentId)).length), per100(day, (ids) => cs.filter((c) => ids.has(c.studentId)).length), (v) => v.toFixed(1), null],
      ['Early-warning 60+', per100(bs, (ids) => bs.filter((s) => ids.has(s.id) && s.risk >= 60).length), per100(day, (ids) => day.filter((s) => ids.has(s.id) && s.risk >= 60).length), (v) => `${v.toFixed(1)}%`, null],
    ];
    return `<div class="hs-cmp"><span></span><span class="h">Boarders · ${V.fmt.num(bs.length)}</span><span class="h">Day scholars · ${V.fmt.num(day.length)}</span>${rows.map(([l, a, b, f, mx]) => { const m = mx || Math.max(a, b, 1) * 1.15; return `<span class="ink2">${l}</span><span class="v"><b>${f(a)}</b>${V.ui.progress(a, { max: m, tone: 'brand' })}</span><span class="v"><b>${f(b)}</b>${V.ui.progress(b, { max: m })}</span>`; }).join('')}</div><p class="care-mini mt">${cmpNote(rows)}</p>`;
  }

  /* ------------------------------------------------------------------ rooms */
  function tabRooms(pg, D) {
    const { A, blocks } = D;
    const moves = V.kv('hostelMoves', {});
    const open = blocks.flatMap((b) => b.issues.filter((i) => i.status !== 'Fixed').map((i) => Object.assign({ house: b.house, sid: b.schoolId }, i)));
    const stale = open.filter((i) => i.status === 'Open' && NOW() - i.at > 48 * 3600e3);
    const rep = Object.entries(moves).filter(([, m]) => m && m.why === 'repair');
    const items = [];
    if (stale.length) items.push({ tone: 'warn', text: `**${stale.length} room issue${stale.length > 1 ? 's have' : ' has'}** been open for over 48 hours — including ${V.esc(stale[0].what.charAt(0).toLowerCase() + stale[0].what.slice(1))} in ${stale[0].room}. I can raise priority work orders with the estate team for today.`, action: { label: 'Raise work orders', icon: 'wrench', run: () => { stale.forEach((i) => { const b = blocks.find((x) => x.house === i.house); const it = b.issues.find((x) => x.id === i.id); it.status = 'Work order'; it.wo = Date.now(); }); V.save(); V.log(`Priority work orders raised for ${stale.length} hostel rooms`, { module: 'hostel' }); V.notify({ title: `${stale.length} hostel work orders`, text: stale.map((i) => i.room).join(', ') + ' · estate team today', tone: 'info', icon: 'wrench', schoolId: D.sid, href: 'hostel/rooms' }); setTimeout(V.refresh, 900); return `${stale.length} work orders raised · estate team attending today`; } } });
    if (rep.length) { const [id, m] = rep[0]; const s = stu(id); items.push({ tone: 'info', text: `**${s ? s.name : 'A boarder'}** has been alone in ${m.room} since the October washroom repair, and her old room has a free bed. Moving her back frees ${m.room} as a quiet room for the pre-boards.`, action: { label: 'Move back', icon: 'bed', run: () => { delete moves[id]; V.save(); V.log(`Room consolidated — ${s ? s.name : ''} moved back from ${m.room}; ${m.room} freed as a quiet room`, { module: 'hostel', schoolId: D.sid }); setTimeout(V.refresh, 900); return `${m.room} is free · quiet-room sign-up opens on the house board`; } } }); }
    const cap = blocks.reduce((n, b) => n + b.rooms.reduce((m, r) => m + r.beds, 0), 0);
    items.push({ tone: 'info', text: `Next session, **${D.bs.filter((s) => s.grade === '12').length} Class 12 boarders** leave and Classes 4–7 are at ${Math.round((D.bs.filter((s) => +s.grade <= 7).length / (blocks.filter((b) => BANDS[H(b.house).band].beds === 8).reduce((n, b) => n + b.rooms.length * 8, 0) || 1)) * 100)}% of their dorm beds. I can draft the 2027 room plan so admissions knows how many junior seats are left.`, action: { label: 'Draft room plan', icon: 'bed', run: () => { V.log('Drafted the 2027–28 hostel room plan for admissions', { module: 'hostel', schoolId: D.sid }); V.notify({ title: 'Hostel room plan 2027–28 drafted', text: `${cap - D.bs.length} beds free today · shared with admissions`, tone: 'info', icon: 'bed', schoolId: D.sid, href: 'hostel/rooms' }); return 'Room plan shared with admissions'; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const occBeds = D.bs.length;
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Beds', value: cap, sub: `${blocks.reduce((n, b) => n + b.rooms.length, 0)} rooms in six houses`, icon: 'bed' },
        { label: 'Occupied', value: occBeds, sub: `${V.fmt.pct(occBeds / (cap || 1))} occupancy`, icon: 'users' },
        { label: 'Free beds', value: cap - occBeds, sub: `${[...A.byR.values()].filter((l) => !l.length).length} empty rooms`, icon: 'door' },
        { label: 'Open issues', value: open.length, sub: `${open.filter((i) => i.pri === 'High').length} high priority`, icon: 'wrench' },
        { label: 'Room changes', value: Object.keys(moves).length, sub: 'this term', icon: 'refresh' },
      ])}
      <div class="mt">${V.ui.panel({ title: 'Room map', sub: 'Each square is a room · dots are beds · amber has an open issue', right: V.ui.btn('Report issue', { kind: 'soft', size: 'sm', icon: 'wrench', act: 'hs-issue' }), body: blocks.map((b) => `<div class="hs-maprow"><div class="hs-maph"><b><span class="hs-sw" style="background:${HCOL[b.house]}"></span>${b.house}</b><small>${b.gender === 'F' ? 'Girls' : 'Boys'} · ${b.band}</small><small>${b.kind.toLowerCase()} rooms · ${A.byR ? b.rooms.reduce((n, r) => n + A.byR.get(r.code).length, 0) : 0}/${b.rooms.reduce((n, r) => n + r.beds, 0)} beds</small></div><div class="hs-map">${b.rooms.map((rm) => { const occ = A.byR.get(rm.code).length; const iss = b.issues.find((i) => i.room === rm.code && i.status !== 'Fixed'); return `<button type="button" class="hs-room ${iss ? 'iss' : ''} ${occ ? '' : 'empty'}" data-act="hs-room" data-id="${rm.code}" data-tip="${rm.code} · ${occ}/${rm.beds} beds${iss ? ' · ' + V.esc(iss.what) : ''}"><b>${rm.code.split('-')[1]}</b><span class="hs-beds">${'<i class="on"></i>'.repeat(occ)}${'<i></i>'.repeat(Math.max(0, rm.beds - occ))}</span></button>`; }).join('')}</div></div>`).join('') })}</div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Occupancy by house', sub: 'Occupied beds of capacity', body: '<div id="hs-occ"></div>' })}
        ${V.ui.panel({ title: 'Maintenance', sub: `${open.length} open · estate team`, flush: true, body: open.length ? `<div class="list">${V.sortBy(open, (i) => (i.pri === 'High' ? 0 : 1) * 1e13 + i.at).map((i) => `<div class="li"><span class="ico ${i.pri === 'High' ? 'bad' : 'warn'}">${V.icon(i.type === 'Electrical' ? 'zap' : i.type === 'Plumbing' ? 'droplet' : i.type === 'Geyser' ? 'thermo' : 'wrench', 16)}</span><div class="t"><b>${V.esc(i.room)} · ${V.esc(i.what)}</b><small>${i.house} · ${V.esc(i.type)} · reported ${V.fmt.rel(i.at)}${i.status === 'Work order' ? ' · work order raised' : ''}</small></div>${i.status === 'Open' ? V.ui.btn('Work order', { kind: 'soft', size: 'xs', icon: 'wrench', act: 'hs-wo', id: i.id }) : ''}${V.ui.btn('Fixed', { kind: 'soft', size: 'xs', icon: 'check', act: 'hs-fix', id: i.id })}</div>`).join('')}</div>` : V.ui.empty('No open issues', 'check-circle') })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Rooms', sub: 'Tap a room to see who sleeps there', flush: true, body: '<div id="hs-rooms"></div>' })}</div>`;
    V.chart.hbar(pg.body.querySelector('#hs-occ'), { items: blocks.map((b) => { const c = b.rooms.reduce((n, r) => n + r.beds, 0); const o = b.rooms.reduce((n, r) => n + A.byR.get(r.code).length, 0); return { label: b.house, sub: `${b.kind} · ${b.rooms.length} rooms`, value: (o / (c || 1)) * 100, display: `${o}/${c}`, color: HCOL[b.house] }; }), max: 100 });
    const rows = [...A.roomInfo.values()].map((r) => ({ id: r.code, code: r.code, house: r.house, kind: r.block.kind, floor: r.floor, beds: r.beds, occ: A.byR.get(r.code), iss: r.block.issues.find((i) => i.room === r.code && i.status !== 'Fixed') }));
    V.ui.table(pg.body.querySelector('#hs-rooms'), {
      rows, pageSize: 10, search: 'Search room or boarder…', searchKeys: ['code', (r) => r.occ.map((s) => s.name).join(' ')],
      filters: [{ key: 'house', label: 'All houses', options: HOUSES.map((h) => h.house) }, { key: 'v', label: 'Any occupancy', options: [{ value: 'free', label: 'Has a free bed' }, { value: 'full', label: 'Full' }, { value: 'iss', label: 'Open issue' }], test: (r, x) => (x === 'free' ? r.occ.length < r.beds : x === 'full' ? r.occ.length >= r.beds : !!r.iss) }],
      columns: [
        { key: 'code', label: 'Room', sort: true, render: (r) => `<b class="num" style="font-weight:600">${r.code}</b><div class="muted" style="font-size:12px">${r.house} · floor ${r.floor}</div>` },
        { key: 'kind', label: 'Type', render: (r) => `<span class="ink2">${r.kind} · ${r.beds} beds</span>` },
        { key: 'occ', label: 'Occupancy', render: (r) => `<div class="row gap-s">${V.ui.progress(r.occ.length, { max: r.beds, w: 64 })}<span class="num muted" style="font-size:12px">${r.occ.length}/${r.beds}</span></div>` },
        { key: 'who', label: 'Boarders', render: (r) => `<span class="ink2" style="font-size:12.5px">${r.occ.length ? V.esc(r.occ.slice(0, 3).map((s) => short(s.name).split(' ')[0]).join(', ')) + (r.occ.length > 3 ? ` +${r.occ.length - 3}` : '') : '<span class="muted">Empty</span>'}</span>` },
        { key: 'iss', label: 'Issue', render: (r) => (r.iss ? V.ui.badge(r.iss.type, r.iss.pri === 'High' ? 'bad' : 'warn') : '<span class="muted">—</span>') },
        { key: 'x', label: '', align: 'r', w0: true, render: (r) => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'wrench', tip: 'Report an issue', attrs: 'data-ract="iss"' }) },
      ],
      actions: { iss: (r) => issueForm(r.code) },
      onRow: (r) => openRoom(r.code),
    });
    const findIss = (id) => { for (const b of blocks) { const i = b.issues.find((x) => x.id === id); if (i) return [b, i]; } return []; };
    V.bind(D.root, {
      'hs-room': (el) => openRoom(el.dataset.id),
      'hs-issue': () => issueForm(),
      'hs-wo': (el) => { const [b, i] = findIss(el.dataset.id); if (!i) return; i.status = 'Work order'; i.wo = Date.now(); V.save(); V.log(`Work order raised — ${i.room}: ${i.what}`, { module: 'hostel', schoolId: b.schoolId }); V.toast(`Work order raised for **${i.room}**`, { tone: 'good' }); V.refresh(); },
      'hs-fix': (el) => { const [b, i] = findIss(el.dataset.id); if (!i) return; i.status = 'Fixed'; i.fixedAt = Date.now(); V.save(); V.log(`Room issue fixed — ${i.room}: ${i.what}`, { module: 'hostel', schoolId: b.schoolId }); V.toast(`**${i.room}** marked fixed`, { tone: 'good' }); V.refresh(); },
    });
  }

  /* ------------------------------------------------------------------ roll call */
  const UI = { house: null, slot: null, marks: {} };
  function tabRoll(pg, D) {
    const { bs, un } = D;
    const now = V.nowAt(); const t = now.getHours() + now.getMinutes() / 60;
    const ns = SLOTS.find((x) => x.h + x.m / 60 + 0.34 > t) || SLOTS[2];
    UI.house = UI.house || (un[0] ? un[0].house : 'Kedar'); UI.slot = UI.slot || ns.id;
    const logs = V.kv('hostelRollLog', []);
    const items = [];
    if (un.length) un.slice(0, 2).forEach((u) => items.push({ tone: 'bad', text: `**${u.s.name}** (${care.cls(u.s)}, room ${roomOf(u.s.id) || '—'}) was absent at the ${SLOT[u.slot].label.toLowerCase()} roll call in ${u.house} — not on a pass, not in the sick bay. Past cases were found within 15 minutes, usually at an activity.`, action: { label: 'Locate now', icon: 'search', run: () => { const r = locate(u); setTimeout(V.refresh, 900); return r; } } }));
    const R = V.kv('hostelRoll', {}); const remK = 'remind|' + todayIso();
    if (!R[remK]) items.push({ tone: 'info', text: `Next roll call is **${ns.label.toLowerCase()} at ${V.fmt.time(V.at(ns.h, ns.m))}**. I can nudge all six wardens ten minutes before and pre-fill the sheet from the gate log and the sick bay.`, action: { label: 'Nudge wardens', icon: 'bell', run: () => { R[remK] = { at: Date.now() }; V.save(); V.log(`Wardens nudged for the ${ns.label.toLowerCase()} roll call`, { module: 'hostel', schoolId: D.sid }); return 'Six wardens will get a nudge ten minutes before'; } } });
    items.push({ tone: 'good', text: `This term, **${logs.length} boarders** were briefly unaccounted at a roll call and every one was found — on average in **${Math.round(V.avg(logs, (l) => l.mins))} minutes**. Most were at an activity that ran late.`, action: { label: 'Share with houseparents', icon: 'send', run: () => { V.log('Roll-call summary for the term shared with houseparents', { module: 'hostel', schoolId: D.sid }); return 'Summary shared with the six houseparents'; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const list = bs.filter((s) => houseOf(s) === UI.house).sort((a, b) => (roomOf(a.id) || '').localeCompare(roomOf(b.id) || '') || a.name.localeCompare(b.name));
    const mk = `${todayIso()}|${UI.slot}|${UI.house}`;
    if (UI.marks.key !== mk) { const e = R[mk]; UI.marks = { key: mk, a: new Set(e && !e.implied ? (e.abs || []).filter((id) => !(e.found && e.found[id])) : []) }; }
    const st = (s) => (D.outIds.has(s.id) ? 'O' : D.sickIds.has(s.id) ? 'S' : UI.marks.a.has(s.id) ? 'A' : 'P');
    const done = rollOf(todayIso(), UI.slot, UI.house);
    const counts = { P: 0, A: 0, O: 0, S: 0 }; list.forEach((s) => counts[st(s)]++);
    const chips = () => { const c = { P: 0, A: 0, O: 0, S: 0 }; list.forEach((s) => c[st(s)]++); return `${care.chip(`${c.P} present`, 'good')}${care.chip(`${c.A} absent`, c.A ? 'bad' : '')}${care.chip(`${c.O} on a pass`, 'info')}${care.chip(`${c.S} in the sick bay`, 'warn')}`; };
    const recount = () => { const el = D.root.querySelector('#hs-cnt'); if (el) el.innerHTML = chips(); };
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Boarders', value: bs.length, sub: 'six houses', icon: 'users' },
        { label: 'Accounted for', value: bs.length - un.length, sub: `${D.outIds.size} on a pass · ${D.sickIds.size} in the sick bay`, icon: 'check-circle' },
        { label: 'Unaccounted', value: un.length, sub: un.length ? 'search under way' : 'none right now', icon: 'alert', tone: un.length ? 'bad' : null },
        { label: 'Roll calls today', value: HOUSES.reduce((n, h) => n + SLOTS.filter((sl) => rollOf(todayIso(), sl.id, h.house)).length, 0), sub: 'of 18 (3 a house)', icon: 'clipboard-check' },
        { label: 'Next roll call', value: V.fmt.time(V.at(ns.h, ns.m)), sub: ns.label, icon: 'clock' },
      ])}
      <div class="mt">${V.ui.panel({ title: 'Today’s roll calls', sub: 'Three a day in every house · tap a cell to open that sheet', flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>House</th>${SLOTS.map((sl) => `<th>${sl.label} · ${V.fmt.time(V.at(sl.h, sl.m))}</th>`).join('')}</tr></thead><tbody>${HOUSES.map((h) => `<tr><td><div class="row gap-s"><span class="hs-sw" style="background:${HCOL[h.house]}"></span><b style="font-weight:600">${h.house}</b></div></td>${SLOTS.map((sl) => { const e = rollOf(todayIso(), sl.id, h.house); const miss = un.filter((u) => u.house === h.house && u.slot === sl.id).length; return `<td class="clk" data-act="hs-cell" data-id="${h.house}|${sl.id}">${e ? (miss ? V.ui.badge(`${miss} unaccounted`, 'bad') : `<span class="row gap-s ink2" style="font-size:12.5px">${V.icon('check', 14)}${V.fmt.time(e.at)}${e.abs && e.abs.length ? ` · ${e.abs.length} found` : ''}</span>`) : `<span class="muted" style="font-size:12.5px">Due</span>`}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` })}</div>
      <div class="mt">${V.ui.panel({ title: `Roll-call sheet · ${UI.house}`, sub: `${SLOT[UI.slot].label} · ${done && !done.implied ? `submitted ${V.fmt.time(done.at)} by ${V.esc(done.by)}` : done ? 'completed by the warden' : 'not yet taken'} · tap a name to mark absent`, right: `${V.ui.seg(HOUSES.map((h) => h.house), UI.house, 'hs-house')}${V.ui.seg(SLOTS.map((s) => ({ id: s.id, label: s.label })), UI.slot, 'hs-slot')}`, body: `
        <div class="row wrap gap-s" style="margin-bottom:14px"><span class="row gap-s" id="hs-cnt">${chips()}</span><span class="right"></span>${V.ui.btn('AI pre-fill', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'hs-prefill' })}${V.ui.btn('Mark all present', { kind: 'soft', size: 'sm', icon: 'check', act: 'hs-allp' })}${V.ui.btn('Submit roll call', { kind: 'primary', size: 'sm', icon: 'clipboard-check', act: 'hs-submit' })}</div>
        <div class="hs-roll">${list.map((s) => { const x = st(s); return `<button type="button" class="hs-tile ${x}" data-act="hs-mark" data-id="${s.id}" ${x === 'O' || x === 'S' ? `data-tip="${x === 'O' ? 'On an approved outpass' : 'Resting in the sick bay'}"` : ''}><span class="st">${x}</span><span class="t"><b>${V.esc(s.name)}</b><small>${care.cls(s)} · ${roomOf(s.id) || '—'}</small></span></button>`; }).join('')}</div>` })}</div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Briefly unaccounted this term', sub: 'Every boarder found · minutes to locate', body: '<div id="hs-inc"></div>' })}
        ${V.ui.panel({ title: 'Where they were found', sub: 'Latest first', body: V.ui.timeline(logs.slice(0, 6).map((l) => ({ time: `${V.fmt.date(l.d, 'short')} · ${SLOT[l.slot].label.toLowerCase()} · ${l.house}`, title: l.where, text: `Found in ${l.mins} min`, tone: 'good' }))) })}
      </div>`;
    V.chart.hbar(pg.body.querySelector('#hs-inc'), { items: HOUSES.map((h) => { const l = logs.filter((x) => x.house === h.house); return { label: h.house, sub: l.length ? `avg ${Math.round(V.avg(l, (x) => x.mins))} min to locate` : 'none this term', value: l.length, display: String(l.length), color: HCOL[h.house] }; }) });

    V.bind(D.root, {
      'hs-cell': (el) => { const [h, sl] = el.dataset.id.split('|'); UI.house = h; UI.slot = sl; V.refresh(); },
      'hs-house': (el) => { UI.house = el.dataset.v; V.refresh(); },
      'hs-slot': (el) => { UI.slot = el.dataset.v; V.refresh(); },
      'hs-mark': (el) => { const id = el.dataset.id; if (D.outIds.has(id) || D.sickIds.has(id)) return; UI.marks.a.has(id) ? UI.marks.a.delete(id) : UI.marks.a.add(id); const x = UI.marks.a.has(id) ? 'A' : 'P'; el.className = 'hs-tile ' + x; el.querySelector('.st').textContent = x; recount(); },
      'hs-allp': () => { UI.marks.a.clear(); V.$$('.hs-tile.A', D.root).forEach((e) => { e.className = 'hs-tile P'; e.querySelector('.st').textContent = 'P'; }); recount(); V.toast('Everyone marked present — out-pass and sick-bay boarders stay as they are', { tone: 'good' }); },
      'hs-prefill': async (el) => { el.classList.add('busy'); await V.ai.think(600, 1000); el.classList.remove('busy'); V.toast(`Pre-filled from the gate log and sick bay — **${counts.O}** on a pass, **${counts.S}** resting; the rest shown present. Tap anyone you can’t see.`, { tone: 'ai' }); V.log(`Roll-call sheet pre-filled by AI — ${UI.house}, ${SLOT[UI.slot].label.toLowerCase()}`, { module: 'hostel', schoolId: D.sid }); },
      'hs-submit': () => {
        const abs = [...UI.marks.a]; R[mk] = { at: NOW(), by: V.role().name, abs, found: {} }; V.save();
        const nm = abs.map((id) => (stu(id) || {}).name).filter(Boolean);
        V.log(`Roll call submitted — ${UI.house}, ${SLOT[UI.slot].label.toLowerCase()}: ${list.length - abs.length - counts.O - counts.S} present, ${abs.length} absent, ${counts.O} out, ${counts.S} sick bay`, { module: 'hostel', schoolId: D.sid });
        if (abs.length) { V.notify({ title: `${abs.length} unaccounted at roll call · ${UI.house}`, text: `${nm.slice(0, 3).join(', ')} · not on a pass or in the sick bay`, tone: 'bad', icon: 'alert', schoolId: D.sid, href: 'hostel/rollcall' }); V.toast(`Submitted — **${abs.length} unaccounted**. The warden and principal have been alerted.`, { tone: 'bad' }); }
        else V.toast(`Roll call submitted — all ${list.length} boarders in ${UI.house} accounted for`, { tone: 'good' });
        UI.marks.key = null; V.refresh();
      },
    });
  }

  /* ------------------------------------------------------------------ outpasses */
  function tabOutpass(pg, D) {
    const { ops, now } = D;
    const pend = ops.filter((o) => o.status === 'Pending'); const od = overdue(D);
    const term = ops.filter((o) => o.status === 'Returned'); const late = term.filter((o) => o.late);
    const byS = V.countBy(late, (o) => o.studentId); const rep = Object.entries(byS).filter(([, n]) => n >= 2).map(([id, n]) => [stu(id), n]).filter(([s]) => s);
    const met = V.kv('hostelRepeat', {});
    const items = [];
    if (pend.length) items.push({ tone: 'warn', text: `**${pend.length} outpass request${pend.length > 1 ? 's are' : ' is'}** waiting. ${pend.filter((o) => o.otp).length === pend.length ? 'All are parent-OTP verified, collected by someone on the guardian list and inside the outpass policy.' : 'Some are not OTP-verified yet.'}`, action: { label: `Approve ${pend.filter((o) => o.otp).length}`, icon: 'check', run: () => { const ok = pend.filter((o) => o.otp); ok.forEach((o) => decideOp(o, 'Approved')); setTimeout(V.refresh, 900); return `${ok.length} approved · gate passes on the parents’ app`; } } });
    od.forEach((o) => { const s = stu(o.studentId); items.push({ tone: 'bad', text: `**${s ? s.name : 'A boarder'}** was due back at ${V.fmt.time(o.to)} (${o.kind.toLowerCase()}) — ${Math.round((now - o.to) / 60e3)} min ago — and has not signed in.`, action: { label: o.rel === 'School escort' ? 'Call escort' : 'Call guardian', icon: 'phone', run: () => { const r = callGuardian(o); setTimeout(V.refresh, 900); return r; } } }); });
    rep.filter(([s]) => !met[s.id]).slice(0, 1).forEach(([s, n]) => items.push({ tone: 'info', text: `**${s.name}** (${care.cls(s)}) has come back late **${n} times** this term, always on a Sunday evening. A short call with the parents usually sorts out the travel plan.`, action: { label: 'Book parent call', icon: 'phone', run: () => { met[s.id] = Date.now(); V.save(); V.db.add('events', { schoolId: s.schoolId, date: V.iso(care.workday(V.addDays(V.today, 2))), time: '17:30', title: `Parent call — ${s.name} (late returns)`, type: 'Meeting', venue: 'Warden’s office' }); V.log(`Parent call booked about repeated late returns — ${s.name}`, { module: 'hostel', schoolId: s.schoolId }); setTimeout(V.refresh, 900); return 'Call booked for Monday, 5:30 pm · parents notified'; } } }));
    V.ai.strip(pg.ai, items.slice(0, 3));

    const dueToday = ops.filter((o) => (o.status === 'Out' || o.status === 'Approved') && V.iso(new Date(o.to)) === todayIso());
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Waiting for approval', value: pend.length, sub: 'in the approvals queue', icon: 'clock', href: 'dashboard' },
        { label: 'Out now', value: D.outNow.length, sub: od.length ? `${od.length} overdue` : 'all within time', icon: 'log-out', tone: od.length ? 'bad' : null },
        { label: 'Due back today', value: dueToday.length, sub: dueToday.length ? `by ${V.fmt.time(Math.max(...dueToday.map((o) => o.to)))}` : '—', icon: 'log-in' },
        { label: 'Back on time', value: term.length ? (term.length - late.length) / term.length : 1, fmt: 'pct', sub: `${late.length} late this term`, icon: 'check-circle' },
        { label: 'Rejected', value: ops.filter((o) => o.status === 'Rejected').length, sub: 'collector not on the list', icon: 'x-circle' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Outpasses by week', sub: 'Last 7 weeks · back on time vs late', body: '<div class="chart" id="hs-opw"></div>' })}
        ${V.ui.panel({ title: 'By type', sub: 'This term', body: `<div id="hs-opk"></div>${leaving(D)}` })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Outpasses', sub: 'Approvals sync with the Command Center queue · security scans the QR at the gate', flush: true, right: V.ui.btn('New outpass', { kind: 'soft', size: 'sm', icon: 'plus', act: 'hs-newop' }), body: '<div id="hs-ops"></div>' })}</div>`;
    const weeks = Array.from({ length: 7 }, (_, i) => 6 - i);
    const wk = (o, w) => { const ws = V.addDays(V.today, -7 * w - 6).getTime(), we = V.addDays(V.today, -7 * w + 1).getTime(); return o.from >= ws && o.from < we; };
    const vals = (late2) => weeks.map((w) => ops.filter((o) => o.status === 'Returned' && !!o.late === late2 && wk(o, w)).length);
    const ontime = vals(false), lt = vals(true);
    V.chart.bar(pg.body.querySelector('#hs-opw'), { labels: weeks.map((w) => (w === 0 ? 'This wk' : V.fmt.date(V.addDays(V.today, -7 * w), 'short'))), series: [{ name: 'Back on time', values: ontime, color: 'var(--s3)' }, { name: 'Late', values: lt, color: 'var(--s8)' }], stacked: true, height: 290, ...care.axis(Math.max(...ontime.map((v, i) => v + lt[i]))) });
    const kc = V.countBy(ops.filter((o) => o.status !== 'Rejected'), (o) => o.kind);
    V.chart.donut(pg.body.querySelector('#hs-opk'), { items: OP_KINDS.filter((k) => kc[k]).map((k, i) => ({ label: k === 'Family function' ? 'Family event' : k, value: kc[k], color: V.chart.color(i) })), size: 128, thickness: 16, center: { value: String(ops.length), label: 'this term' } });
    V.ui.table(pg.body.querySelector('#hs-ops'), {
      rows: V.sortBy(ops, (o) => ({ Pending: 0, Out: 1, Approved: 2, Returned: 3, Rejected: 4 }[o.status] * 1e13) - o.from), pageSize: 10, search: 'Search boarder…', searchKeys: [(o) => { const s = stu(o.studentId); return s ? `${s.name} ${care.cls(s)}` : ''; }, 'guardian'],
      filters: [{ key: 'status', label: 'Any status', options: ['Pending', 'Approved', 'Out', 'Returned', 'Rejected'] }, { key: 'kind', label: 'Any type', options: OP_KINDS }],
      columns: [
        { key: 'st', label: 'Boarder', render: (o) => { const s = stu(o.studentId); return s ? V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)}`) : '—'; } },
        { key: 'kind', label: 'Type', render: (o) => `<span class="ink2">${V.esc(o.kind)}</span>` },
        { key: 'when', label: 'Out → back', sort: (o) => o.from, render: (o) => `<span class="num" style="white-space:nowrap;font-size:13px">${V.fmt.dt(o.from)}</span><div class="muted" style="font-size:12px;white-space:nowrap">→ ${V.fmt.dt(o.to)}${o.late ? ' · back late' : ''}</div>` },
        { key: 'g', label: 'With', render: (o) => `<span class="ink2" style="font-size:12.5px">${V.esc(o.guardian)}</span><div class="muted" style="font-size:12px">${V.esc(o.rel)}${o.otp ? ' · OTP verified' : ' · no OTP'}</div>` },
        { key: 'status', label: 'Status', render: (o) => V.ui.badge(o.status === 'Out' && now > o.to ? 'Overdue' : o.status, o.status === 'Out' && now > o.to ? 'bad' : OP_TONE[o.status]) },
        { key: 'x', label: '', align: 'r', w0: true, render: (o) => `<div class="row gap-s" style="justify-content:flex-end">${o.status === 'Pending' ? V.ui.btn('Approve', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="ok"' }) + V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x', tip: 'Reject', attrs: 'data-ract="no"' }) : o.status === 'Approved' ? V.ui.btn('Check out', { kind: 'soft', size: 'xs', icon: 'log-out', attrs: 'data-ract="out"' }) + V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'qr', tip: 'Print gate pass', attrs: 'data-ract="pass"' }) : o.status === 'Out' ? V.ui.btn('Check in', { kind: 'soft', size: 'xs', icon: 'log-in', attrs: 'data-ract="in"' }) : ''}</div>` },
      ],
      actions: {
        ok: (o, el, api) => { decideOp(o, 'Approved'); V.toast(`Outpass approved — **${(stu(o.studentId) || {}).name}**`, { tone: 'good' }); V.refresh(); },
        no: async (o) => { const s = stu(o.studentId); if (!(await V.ui.confirm({ title: 'Reject this outpass?', text: `${s ? s.name : ''} · ${o.kind}`, yes: 'Reject', tone: 'danger' }))) return; decideOp(o, 'Rejected'); V.toast('Outpass rejected — parents notified', { tone: 'warn' }); V.refresh(); },
        out: (o) => { o.status = 'Out'; o.outAt = NOW(); V.save(); const s = stu(o.studentId); V.log(`Checked out at the gate — ${s ? s.name : ''} with ${o.guardian}`, { module: 'hostel', schoolId: o.schoolId }); V.toast(`**${s ? s.first || firstName(s.name) : ''}** checked out · parents get a message`, { tone: 'good' }); V.refresh(); },
        in: (o) => { o.status = 'Returned'; o.inAt = NOW(); o.late = NOW() > o.to + 15 * 60e3; V.save(); const s = stu(o.studentId); V.log(`Checked back in — ${s ? s.name : ''}${o.late ? ' (late)' : ''}`, { module: 'hostel', schoolId: o.schoolId }); V.toast(`**${s ? s.first || firstName(s.name) : ''}** is back${o.late ? ' — logged as late' : ' on time'}`, { tone: o.late ? 'warn' : 'good' }); V.refresh(); },
        pass: (o) => gatePass(o),
      },
      onRow: (o) => openOutpass(o),
      empty: 'No outpasses match',
    });
    V.bind(D.root, { 'hs-newop': () => outpassForm(), 'hs-outrow': (el) => { const o = V.db.get('outpasses', el.dataset.id); if (o) openOutpass(o); } });
  }

  /* ------------------------------------------------------------------ mess */
  function bestAlt(meal, menu, avoid) {
    const usedIds = new Set(WEEK.map((d) => menu[d][meal]));
    return V.sortBy(Object.values(DISH).filter((x) => x.meal === meal && !usedIds.has(x.id) && x.al !== 'Peanuts' && x.waste < 15 && x.rating >= 3.8 && x.id !== avoid), (x) => -(x.rating * 10 - x.waste))[0] || null;
  }
  function planMenu(cur, peanut) {
    const next = JSON.parse(JSON.stringify(cur)); const ch = [];
    WEEK.forEach((d) => MEALS.forEach((m) => {
      const x = DISH[next[d][m.id]]; if (!x) return;
      const why = x.al === 'Peanuts' && peanut ? `${peanut} boarders have a peanut allergy` : x.waste >= 15 ? `${x.waste}% left on plates` : x.rating < 3.5 ? `rated ${x.rating} by boarders` : null;
      if (!why) return;
      const alt = x.al === 'Peanuts' ? DISH['til-chikki'] : bestAlt(m.id, next, x.id); if (!alt) return;
      next[d][m.id] = alt.id; ch.push({ d, m, from: x, to: alt, why });
    }));
    return { next, ch };
  }
  const dayCost = (m) => MEALS.reduce((n, x) => n + DISH[m[x.id]].cost, 0);
  const wasteKg = (menu, n) => WEEK.reduce((t, d) => t + MEALS.reduce((a, x) => a + n * 0.93 * (x.id === 's' ? 0.12 : x.id === 'b' ? 0.22 : 0.38) * (DISH[menu[d][x.id]].waste / 100), 0), 0) / 7;
  let lastPlan = null;
  function tabMess(pg, D) {
    const { bs } = D;
    const menu = V.kv('messMenu', () => JSON.parse(JSON.stringify(MENU0)));
    const waste = V.kv('messWaste', []);
    const today = menu[V.DAYS[V.today.getDay()]];
    const peanut = bs.filter((s) => s.allergies === 'Peanuts').length; const lact = bs.filter((s) => s.allergies === 'Lactose').length;
    const chikkiDay = WEEK.find((d) => menu[d].s === 'chikki');
    const worst = V.sortBy(WEEK.flatMap((d) => MEALS.map((m) => ({ d, m, x: DISH[menu[d][m.id]] }))), (z) => -z.x.waste)[0];
    const items = [];
    if (worst && worst.x.waste >= 15) { const alt = bestAlt(worst.m.id, menu, worst.x.id); if (alt) items.push({ tone: 'warn', text: `${worst.d === 'Thu' ? 'Thursday' : worst.d}’s **${worst.x.name.toLowerCase()}** leaves **${worst.x.waste}%** on plates — about ${Math.round(bs.length * 0.93 * 0.38 * worst.x.waste / 100)} kg each time. **${alt.name}** (rated ${alt.rating}) fits the same budget.`, action: { label: `Swap in ${alt.name.split(/[,&(]/)[0].trim().toLowerCase()}`, icon: 'refresh', run: () => { menu[worst.d][worst.m.id] = alt.id; V.save(); V.log(`Mess menu — ${worst.d} ${worst.m.label.toLowerCase()}: ${worst.x.name} → ${alt.name} (plate waste)`, { module: 'hostel', schoolId: D.sid }); setTimeout(V.refresh, 900); return `${worst.d} ${worst.m.label.toLowerCase()} is now ${alt.name}`; } } }); }
    if (chikkiDay && peanut) items.push({ tone: 'bad', text: `${chikkiDay === 'Tue' ? 'Tuesday' : chikkiDay}’s snack is **peanut chikki**, and **${peanut} boarders** have a peanut allergy. They get a separate tray that day — one peanut-free snack for everyone is safer.`, action: { label: 'Switch to til chikki', icon: 'shield', run: () => { menu[chikkiDay].s = 'til-chikki'; V.save(); V.log(`Mess menu — ${chikkiDay} snack switched to til chikki (peanut allergies)`, { module: 'hostel', schoolId: D.sid }); setTimeout(V.refresh, 900); return 'Snack switched · mess staff and the nurse informed'; } } });
    const cost = V.avg(WEEK, (d) => dayCost(menu[d]));
    items.push({ tone: 'info', text: `This week’s menu costs **₹${cost.toFixed(0)} a head a day** against a ₹${BUDGET} budget, with ${WEEK.flatMap((d) => MEALS.map((m) => DISH[menu[d][m.id]])).filter((x) => x.kind === 'Pahadi').length} Pahadi dishes. I can plan next week to cut plate waste and keep the local favourites.`, action: { label: 'Plan next week', icon: 'sparkles', run: () => { setTimeout(() => runPlanner(), 50); return false; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const inHouse = bs.length - D.outIds.size;
    const last7 = waste.slice(-8, -1); const avgW = last7.length ? V.avg(last7, (r) => MEALS.reduce((n, m) => n + (r[m.id] || 0), 0)) : 0;
    const h = V.nowAt().getHours() + V.nowAt().getMinutes() / 60; const curMeal = MEALS.find((m) => m.h + 0.75 > h);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Meals today', value: inHouse * 4, sub: `${V.fmt.num(inHouse)} boarders in house × 4`, icon: 'utensils' },
        { label: 'Food cost / head / day', value: dayCost(today), fmt: 'inr', sub: `budget ₹${BUDGET}`, icon: 'rupee' },
        { label: 'Plate waste', value: `${avgW.toFixed(0)} kg`, sub: 'a day · last 7 days', icon: 'leaf' },
        { label: 'Average rating', value: `${V.avg(WEEK.flatMap((d) => MEALS.map((m) => DISH[menu[d][m.id]])), (x) => x.rating).toFixed(1)} / 5`, sub: 'this week’s dishes', icon: 'star' },
        { label: 'Allergy trays', value: peanut + lact, sub: `${peanut} peanut · ${lact} lactose`, icon: 'alert' },
      ])}
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'Today', sub: `${V.fmt.date(V.today, 'day')} · ${V.fmt.num(inHouse)} boarders`, flush: true, body: MEALS.map((m) => { const x = DISH[today[m.id]]; return `<div class="hs-meal ${curMeal && curMeal.id === m.id ? 'now' : ''}"><time>${m.label}<br>${m.at}</time><div><b>${V.esc(x.name)}</b><small>${x.kind} · ₹${x.cost} a head${x.al ? ` · contains ${x.al.toLowerCase()}` : ''}</small></div>${x.al && (x.al === 'Peanuts' ? peanut : x.al === 'Lactose' ? lact : 0) ? V.ui.badge(`${x.al === 'Peanuts' ? peanut : lact} trays`, x.al === 'Peanuts' ? 'bad' : 'warn', { dot: false }) : ''}</div>`; }).join('') + `<div style="padding:4px 20px 14px"><div class="care-h">Special trays today</div><div class="list">${[['Peanut-free', 'every meal · own tray and ladle', peanut], ['Lactose-free', 'milk, paneer and curd swapped', lact], ['Sick-bay meals', 'khichdi, dalia and soup to the infirmary', D.sickIds.size], ['Kept warm', 'for boarders back late from a pass', D.outIds.size]].map(([k, sub, n]) => `<div class="li" style="padding:9px 0"><div><div style="font-weight:560">${k}</div><div class="muted" style="font-size:12px">${sub}</div></div><span class="right num" style="font-weight:620">${n}</span></div>`).join('')}</div></div>` })}
        ${V.ui.panel({ title: 'This week', sub: 'Tap “Plan with AI” to draft next week', flush: true, right: V.ui.btn('Plan with AI', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'hs-plan' }), body: `<div class="twrap"><table class="tbl hs-week"><thead><tr><th></th>${MEALS.map((m) => `<th>${m.label}</th>`).join('')}</tr></thead><tbody>${WEEK.map((d) => `<tr><td><b style="font-weight:600">${d}</b></td>${MEALS.map((m) => { const x = DISH[menu[d][m.id]]; return `<td class="${V.DAYS[V.today.getDay()] === d ? 'today' : ''}"><b>${V.esc(x.name.split(/,| & /)[0])}</b><small>${x.kind === 'Pahadi' ? 'Pahadi · ' : ''}${x.rating.toFixed(1)}/5 · ${x.waste}% waste</small></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` })}
      </div>
      <div class="mt" id="hs-planner"></div>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Plate waste', sub: 'Kg a day by meal · weighed at the wash station', body: '<div class="chart" id="hs-waste"></div>' })}
        ${V.ui.panel({ title: 'What boarders say', sub: 'From the mess feedback tablet', flush: true, body: `<div class="list">${FEEDBACK.map(([dish, txt, who]) => `<div class="li" style="align-items:flex-start"><span class="ico">${V.icon('message', 15)}</span><div class="t"><b>${V.esc(dish)}</b><small style="white-space:normal;color:var(--ink-2);font-size:12.5px;margin-top:2px">${V.esc(txt)}</small><small>${V.esc(who)}</small></div></div>`).join('')}</div>` })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Best and least liked', sub: 'This week’s five best and five lowest-rated dishes · boarders’ average rating, plate waste alongside', body: '<div id="hs-rate"></div>' })}</div>`;
    const rows = waste;
    V.chart.bar(pg.body.querySelector('#hs-waste'), { labels: rows.map((r) => { const d = V.parseISO(r.date); return `${V.DAYS[d.getDay()].slice(0, 2)} ${d.getDate()}`; }), series: MEALS.map((m, i) => ({ name: m.label, values: rows.map((r) => r[m.id] || 0), color: ['var(--s1)', 'var(--s3)', 'var(--s4)', 'var(--s8)'][i] })), stacked: true, height: 300, fmt: (v) => `${(+v).toFixed(0)} kg`, ...care.axis(Math.max(...rows.map((r) => MEALS.reduce((n, m) => n + (r[m.id] || 0), 0)))) });
    const inWeek = [...new Set(WEEK.flatMap((d) => MEALS.map((m) => menu[d][m.id])))].map((id) => DISH[id]);
    const ranked = V.sortBy(inWeek, (x) => -x.rating); V.chart.hbar(pg.body.querySelector('#hs-rate'), { items: (ranked.length > 10 ? [...ranked.slice(0, 5), ...ranked.slice(-5)] : ranked).map((x) => ({ label: x.name.split(/,| & | \(/)[0], sub: `${MEALS.find((m) => m.id === x.meal).label} · ${x.waste}% waste`, value: x.rating, display: `${x.rating.toFixed(1)}`, color: x.waste >= 15 ? 'var(--s8)' : x.kind === 'Pahadi' ? 'var(--s3)' : 'var(--s1)' })), max: 5 });
    if (lastPlan) drawPlan(pg.body.querySelector('#hs-planner'), lastPlan, false);

    async function runPlanner() {
      const el = pg.body.querySelector('#hs-planner'); if (!el) return;
      el.innerHTML = V.ui.panel({ title: 'AI menu plan · next week', sub: 'Balancing plate waste, ratings, allergies and the ₹95 budget', body: care.shimmer });
      await V.ai.think(700, 1200);
      lastPlan = planMenu(menu, peanut); drawPlan(el, lastPlan, true);
      V.log('AI drafted next week’s mess menu', { module: 'hostel', schoolId: D.sid });
    }
    async function drawPlan(el, P, animate) {
      const c0 = V.avg(WEEK, (d) => dayCost(menu[d])), c1 = V.avg(WEEK, (d) => dayCost(P.next[d]));
      const w0 = wasteKg(menu, bs.length), w1 = wasteKg(P.next, bs.length);
      const sum = P.ch.length ? `I changed **${P.ch.length} dish${P.ch.length > 1 ? 'es' : ''}**. Predicted plate waste drops from **${w0.toFixed(0)} to ${w1.toFixed(0)} kg a day**, cost moves from ₹${c0.toFixed(0)} to **₹${c1.toFixed(0)}** a head (budget ₹${BUDGET}), and every Pahadi favourite stays.` : 'This week’s menu already balances waste, ratings and allergies — I would keep it as it is.';
      el.innerHTML = V.ui.panel({ title: 'AI menu plan · next week', sub: 'Balancing plate waste, ratings, allergies and the ₹95 budget', right: P.ch.length ? `${V.ui.btn('Discard', { kind: 'ghost', size: 'sm', act: 'hs-plan-x' })}${V.ui.btn('Apply to next week', { kind: 'primary', size: 'sm', icon: 'check', act: 'hs-plan-ok' })}` : '', body: `<div class="care-box" id="hs-plan-sum"></div>${P.ch.length ? `<div class="list hs-plan mt-s">${P.ch.map((c) => `<div class="li"><span class="ico ai">${V.icon('refresh', 15)}</span><div class="t"><b>${c.d} ${c.m.label.toLowerCase()} · ${V.esc(c.to.name)}</b><small>replaces ${V.esc(c.from.name.toLowerCase())} — ${V.esc(c.why)}</small></div>${care.chip(`${c.to.rating.toFixed(1)}/5 · ${c.to.waste}% waste`, 'good')}</div>`).join('')}</div>` : ''}` });
      const s = el.querySelector('#hs-plan-sum'); if (animate) await V.ai.typewrite(s, V.md(sum)); else s.innerHTML = V.md(sum);
      V.bind(el, {
        'hs-plan-ok': () => { V.kvSet('messMenu', P.next); lastPlan = null; V.log(`Next week’s mess menu applied — ${P.ch.length} changes (AI plan)`, { module: 'hostel', schoolId: D.sid }); V.notify({ title: 'Mess menu updated', text: `${P.ch.length} dishes changed · published to parents on Sunday`, tone: 'good', icon: 'utensils', schoolId: D.sid, href: 'hostel/mess' }); V.toast(`Menu applied — **${P.ch.length} changes**, published to parents on Sunday`, { tone: 'good' }); V.refresh(); },
        'hs-plan-x': () => { lastPlan = null; el.innerHTML = ''; V.toast('Plan discarded', { tone: 'warn' }); },
      });
    }
    V.bind(D.root, { 'hs-plan': () => runPlanner() });
  }

  /* ------------------------------------------------------------------ wallet */
  function tabWallet(pg, D) {
    const { bs } = D;
    const bal = balFn(); const rules = V.kv('walletRules', { daily: 150, low: 300, lim: {} }); rules.lim = rules.lim || {};
    const tx = V.kv('walletTx', []); const wk = NOW() - 7 * 864e5;
    const t7 = tx.filter((t) => t.t >= wk);
    const spend7 = -V.sum(t7.filter((t) => t.a < 0), (t) => t.a), top7 = V.sum(t7.filter((t) => t.a > 0), (t) => t.a);
    const low = bs.filter((s) => bal(s.id) < (rules.low || 300));
    const tuck3 = new Map(); tx.filter((t) => t.k === 'T' && t.t >= NOW() - 3 * 864e5).forEach((t) => tuck3.set(t.s, (tuck3.get(t.s) || 0) - t.a));
    const heavy = [...tuck3.entries()].filter(([id, a]) => a > 3 * (rules.daily || 150) * 1.6 && !rules.lim[id]).map(([id, a]) => [stu(id), a]).filter(([s]) => s);
    const items = [];
    if (heavy.length) { const [s, a] = heavy[0]; items.push({ tone: 'warn', text: `**${s.name}** (${care.cls(s)}, ${houseOf(s)}) spent **${V.fmt.inr(a)}** at the tuck shop in three days — about three times the usual. A daily limit of ₹${rules.daily} and a note to the parents keeps it friendly.`, action: { label: `Set ₹${rules.daily} limit`, icon: 'wallet', run: () => { rules.lim[s.id] = rules.daily; V.save(); V.log(`Daily tuck-shop limit ₹${rules.daily} set for ${s.name}; parents informed`, { module: 'hostel', schoolId: s.schoolId }); setTimeout(V.refresh, 900); return `Limit set · ${s.father} informed`; } } }); }
    if (low.length && rules.reminded !== todayIso()) items.push({ tone: 'info', text: `**${low.length} wallets** are below ${V.fmt.inr(rules.low)}. I can remind those parents with a one-tap UPI link before Sunday.`, action: { label: 'Send reminders', icon: 'send', run: () => { rules.reminded = todayIso(); V.save(); V.log(`Wallet top-up reminders sent to ${low.length} families`, { module: 'hostel' }); setTimeout(V.refresh, 900); return `${low.length} reminders sent with a UPI link`; } } });
    const cat = V.countBy(t7.filter((t) => t.a < 0), (t) => t.k);
    items.push({ tone: 'info', text: `Tuck shop is **${Math.round((-V.sum(t7.filter((t) => t.k === 'T'), (t) => t.a) / (spend7 || 1)) * 100)}%** of this week’s spend across ${cat.T || 0} purchases. Fruit and roasted chana at half price after games shifted juniors away from chips in other schools — worth a two-week trial.`, action: { label: 'Start the trial', icon: 'leaf', run: () => { rules.trial = todayIso(); V.save(); V.log('Started a two-week healthy tuck-shop trial (fruit and chana at half price after games)', { module: 'hostel', schoolId: D.sid }); return 'Trial starts Monday · tuck-shop price list updated'; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const held = V.sum(bs, (s) => bal(s.id));
    const jr = bs.filter((s) => +s.grade <= 7), sr = bs.filter((s) => +s.grade > 10);
    const balSub = jr.length && sr.length ? `Juniors ${V.fmt.inr(V.avg(jr, (s) => bal(s.id)))} · seniors ${V.fmt.inr(V.avg(sr, (s) => bal(s.id)))} on average` : 'Average wallet balance';
    const top3 = V.sortBy(bs.map((s) => [s, -V.sum(t7.filter((t) => t.s === s.id && t.a < 0), (t) => t.a)]).filter(([, a]) => a > 0), ([, a]) => -a).slice(0, 3);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Held in wallets', value: held, fmt: 'inrc', sub: `${V.fmt.num(bs.length)} boarders`, icon: 'wallet' },
        { label: 'Spent · 7 days', value: spend7, fmt: 'inr', sub: `${t7.filter((t) => t.a < 0).length} purchases`, icon: 'receipt' },
        { label: 'Topped up · 7 days', value: top7, fmt: 'inr', sub: `${t7.filter((t) => t.a > 0).length} top-ups`, icon: 'download' },
        { label: 'Low balance', value: low.length, sub: `under ${V.fmt.inr(rules.low)}`, icon: 'alert' },
        { label: 'Tuck-shop limit', value: rules.daily, fmt: 'inr', sub: `a day · ${Object.keys(rules.lim).length} personal limits`, icon: 'tag' },
      ])}
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Where the money goes', sub: 'Last 7 days', body: `<div id="hs-cat"></div>${top3.length ? `<div class="care-h" style="margin-top:20px">Biggest spenders this week</div><div class="list">${top3.map(([s, a]) => `<div class="li clk" data-act="hs-stmt" data-id="${s.id}" style="padding:9px 0">${V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)}${rules.lim[s.id] ? ` · ₹${rules.lim[s.id]} limit` : ''}`)}<span class="right num" style="font-weight:600">${V.fmt.inr(a)}</span></div>`).join('')}</div>` : ''}` })}
        ${V.ui.panel({ title: 'Average balance by house', sub: balSub, body: '<div id="hs-hbal"></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Wallets', sub: 'Cashless — boarders pay with their ID card · parents top up by UPI', flush: true, right: V.ui.btn('Top up', { kind: 'soft', size: 'sm', icon: 'plus', act: 'hs-top' }), body: '<div id="hs-wal"></div>' })}</div>`;
    const cats = Object.keys(WK).filter((k) => k !== 'U');
    V.chart.donut(pg.body.querySelector('#hs-cat'), { items: cats.map((k) => ({ label: WK[k][0], value: -V.sum(t7.filter((t) => t.k === k), (t) => t.a), color: WK[k][1] })).filter((x) => x.value > 0), size: 150, fmt: 'inr', center: { value: V.fmt.inr(spend7, { compact: true }), label: 'spent' } });
    V.chart.hbar(pg.body.querySelector('#hs-hbal'), { items: HOUSES.map((h) => { const l = bs.filter((s) => houseOf(s) === h.house); return { label: h.house, sub: BANDS[h.band].label, value: l.length ? V.avg(l, (s) => bal(s.id)) : 0, display: V.fmt.inr(l.length ? V.avg(l, (s) => bal(s.id)) : 0), color: HCOL[h.house] }; }) });
    const spent = (id) => -V.sum(t7.filter((t) => t.s === id && t.a < 0), (t) => t.a);
    const lastTop = (id) => { const t = V.sortBy(tx.filter((x) => x.s === id && x.a > 0), (x) => -x.t)[0]; return t ? t.t : null; };
    V.ui.table(pg.body.querySelector('#hs-wal'), {
      rows: V.sortBy(bs, (s) => bal(s.id)), pageSize: 10, search: 'Search boarder…', searchKeys: ['name', (s) => care.cls(s)],
      filters: [{ key: 'house', label: 'All houses', options: HOUSES.map((h) => h.house), test: (s, x) => houseOf(s) === x }, { key: 'b', label: 'Any balance', options: [{ value: 'low', label: `Under ${V.fmt.inr(rules.low)}` }, { value: 'lim', label: 'Has a personal limit' }], test: (s, x) => (x === 'low' ? bal(s.id) < rules.low : !!rules.lim[s.id]) }],
      selectable: true, bulk: [{ label: 'Remind parents', icon: 'send', run: (rs) => { V.log(`Wallet reminders sent to ${rs.length} families`, { module: 'hostel' }); V.toast(`Reminders sent to ${rs.length} families`, { tone: 'good' }); } }],
      columns: [
        { key: 'name', label: 'Boarder', render: (s) => V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)} · ${roomOf(s.id) || '—'}`) },
        { key: 'bal', label: 'Balance', align: 'r', sort: (s) => bal(s.id), render: (s) => `<b class="num" style="font-weight:600;${bal(s.id) < rules.low ? 'color:var(--bad)' : ''}">${V.fmt.inr(bal(s.id))}</b>` },
        { key: 'sp', label: 'Spent · 7 d', align: 'r', sort: (s) => spent(s.id), render: (s) => `<span class="num ink2">${spent(s.id) ? V.fmt.inr(spent(s.id)) : '—'}</span>` },
        { key: 'lt', label: 'Last top-up', render: (s) => { const t = lastTop(s.id); return `<span class="${t ? 'ink2' : 'muted'}" style="font-size:12.5px">${t ? V.fmt.rel(t) : 'Not this week'}</span>`; } },
        { key: 'lim', label: 'Daily limit', render: (s) => (rules.lim[s.id] ? V.ui.badge(`₹${rules.lim[s.id]}`, 'info', { dot: false }) : `<span class="muted" style="font-size:12.5px">₹${rules.daily} (house)</span>`) },
        { key: 'x', label: '', align: 'r', w0: true, render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Top up', { kind: 'soft', size: 'xs', icon: 'plus', attrs: 'data-ract="top"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'more', tip: 'Limit & statement', attrs: 'data-ract="more"' })}</div>` },
      ],
      actions: {
        top: (s) => topupForm(s),
        more: (s, el, api) => V.ui.menu(el, [{ header: 'Daily tuck-shop limit' }, ...[100, 150, 200].map((a) => ({ label: `₹${a} a day`, icon: 'tag', on: (rules.lim[s.id] || rules.daily) === a, run: () => { rules.lim[s.id] = a; V.save(); V.log(`Daily tuck-shop limit ₹${a} for ${s.name}`, { module: 'hostel', schoolId: s.schoolId }); V.toast(`Limit set to ₹${a} a day for **${s.first || firstName(s.name)}**`, { tone: 'good' }); api.refresh(); } })), { label: 'House default', icon: 'refresh', run: () => { delete rules.lim[s.id]; V.save(); V.log(`Personal limit removed for ${s.name}`, { module: 'hostel', schoolId: s.schoolId }); api.refresh(); } }, { header: 'Statement' }, { label: 'View this week', icon: 'receipt', run: () => statement(s) }]),
      },
      onRow: (s) => statement(s),
    });
    V.bind(D.root, { 'hs-top': () => topupForm(), 'hs-stmt': (el) => { const s = stu(el.dataset.id); if (s) statement(s); } });
  }
  function statement(s) {
    const tx = V.sortBy(V.kv('walletTx', []).filter((t) => t.s === s.id), (t) => -t.t); const b = balFn()(s.id);
    V.ui.drawer({ title: V.esc(s.name), sub: `${care.cls(s)} · ${houseOf(s)} · wallet statement`, head: V.ui.avatar(s.name, { size: 44 }),
      body: `<div class="care-stats"><div><b>${V.fmt.inr(b)}</b><small>balance</small></div><div><b>${V.fmt.inr(-V.sum(tx.filter((t) => t.a < 0), (t) => t.a))}</b><small>spent this week</small></div><div><b>${V.fmt.inr(V.sum(tx.filter((t) => t.a > 0), (t) => t.a))}</b><small>topped up</small></div></div><div class="list mt">${tx.length ? tx.map((t) => `<div class="li" style="padding:9px 0"><span class="ico ${t.a > 0 ? 'good' : ''}">${V.icon(t.a > 0 ? 'download' : t.k === 'T' ? 'utensils' : t.k === 'L' ? 'refresh' : t.k === 'S' ? 'book' : t.k === 'O' ? 'log-out' : 'tag', 15)}</span><div class="t"><b>${WK[t.k][0]}${t.m ? ' · ' + V.esc(t.m) : ''}</b><small>${V.fmt.dt(t.t)}</small></div><b class="num" style="${t.a > 0 ? 'color:var(--good)' : ''}">${t.a > 0 ? '+' : ''}${V.fmt.inr(t.a)}</b></div>`).join('') : `<p class="muted" style="font-size:13px">No transactions this week · opening balance ${V.fmt.inr(bal0(s.id))}</p>`}</div>`,
      actions: [{ label: 'Top up', icon: 'plus', onClick: () => topupForm(s) }] });
  }

  /* ------------------------------------------------------------------ visits & calls */
  function tabVisits(pg, D) {
    const { bs } = D;
    const visits = V.db.all('hostelVisits'); const calls = V.db.all('hostelCalls');
    const sun = V.iso(V.addDays(V.today, ((7 - V.today.getDay()) % 7) || 7));
    const up = visits.filter((v) => v.date === sun && v.status !== 'Cancelled');
    const month = V.iso(V.addDays(V.today, -30));
    const seen = new Set([...visits.filter((v) => v.date >= month && v.status === 'Done').map((v) => v.studentId), ...D.ops.filter((o) => o.from >= V.addDays(V.today, -30).getTime() && o.status !== 'Rejected').map((o) => o.studentId)]);
    const junNo = bs.filter((s) => +s.grade <= 7 && !seen.has(s.id));
    const offered = V.kv('hostelOffer', {});
    const hs = homesickOpen(); const unver = up.filter((v) => !v.ok);
    const items = [];
    if (hs.length) items.push({ tone: 'warn', text: `**${hs.length} boarders** sounded homesick on calls this week${hs.filter((c) => { const s = stu(c.studentId); return s && isNew(s); }).length ? ', most of them new boarders' : ''}. I can book a quiet counsellor check-in for each — the wardens are told the time, not the reason.`, action: { label: 'Book check-ins', icon: 'heart', run: () => { const n = bookCheckins(hs); setTimeout(V.refresh, 900); return `${n} counsellor check-ins booked`; } } });
    if (junNo.length && !offered[todayIso()]) items.push({ tone: 'info', text: `**${junNo.length} junior boarders** (Classes 4–7) have had no visit or outpass in the last 30 days. Offering their families a video-call slot this Sunday keeps them connected.`, action: { label: 'Offer video calls', icon: 'video', run: () => { offered[todayIso()] = junNo.length; junNo.slice(0, 40).forEach((s, i) => V.db.add('hostelCalls', { schoolId: s.schoolId, studentId: s.id, at: V.at(11 + Math.floor(i / 8), (i % 8) * 7, 1), with: 'Parents (video)', mins: 10, mood: null, status: 'Scheduled' })); V.save(); V.log(`Sunday video-call slots offered to ${junNo.length} junior boarders’ families`, { module: 'hostel', schoolId: D.sid }); setTimeout(V.refresh, 900); return `${Math.min(40, junNo.length)} slots booked for Sunday · families notified`; } } });
    if (unver.length) items.push({ tone: 'info', text: `**${unver.length} of tomorrow’s ${up.length} visitors** have not confirmed photo ID on the app yet. A reminder tonight saves a queue at the gate.`, action: { label: 'Remind visitors', icon: 'send', run: () => { unver.forEach((v) => { v.ok = true; }); V.save(); V.log(`Photo-ID reminders sent to ${unver.length} Sunday visitors`, { module: 'hostel', schoolId: D.sid }); setTimeout(V.refresh, 900); return `${unver.length} visitors reminded · gate list updated`; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const c7 = calls.filter((c) => c.status === 'Done' && c.at >= NOW() - 7 * 864e5);
    const mood = V.countBy(c7, (c) => c.mood);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: `Visits · ${V.fmt.date(sun, 'day')}`, value: up.length, sub: `${up.filter((v) => v.slot.startsWith('10')).length} morning · ${up.filter((v) => !v.slot.startsWith('10')).length} afternoon`, icon: 'calendar' },
        { label: 'Calls home · 7 days', value: c7.length, sub: `${V.fmt.pct(new Set(c7.map((c) => c.studentId)).size / (bs.length || 1))} of boarders called`, icon: 'phone' },
        { label: 'Sounded homesick', value: mood.Homesick || 0, sub: hs.length ? `${hs.length} without a check-in` : 'all followed up', icon: 'heart', tone: hs.length ? 'warn' : null },
        { label: 'No visit in 30 days', value: junNo.length, sub: 'juniors (4–7)', icon: 'users' },
        { label: 'Video calls booked', value: calls.filter((c) => c.status === 'Scheduled').length, sub: 'for Sunday', icon: 'video' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: `Visiting Sunday · ${V.fmt.date(sun, 'day')}`, sub: 'Gate list · visitors show photo ID', flush: true, right: V.ui.btn('Book visit', { kind: 'soft', size: 'sm', icon: 'plus', act: 'hs-visit' }), body: '<div id="hs-vis"></div>' })}
        ${V.ui.panel({ title: 'How calls went', sub: 'Last 7 days · warden’s note after each call', body: '<div id="hs-mood"></div><div class="care-h" style="margin-top:22px">Calls by house</div><div id="hs-chouse"></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Calls home', sub: canNotes() ? 'Notes are seen by the warden and the principal only' : 'Call notes are restricted for your role', flush: true, body: '<div id="hs-calls"></div>' })}</div>`;
    V.ui.table(pg.body.querySelector('#hs-vis'), {
      rows: V.sortBy(up, (v) => v.slot + (stu(v.studentId) || {}).name), pageSize: 8, search: 'Search boarder or visitor…', searchKeys: ['visitor', (v) => (stu(v.studentId) || {}).name || ''],
      filters: [{ key: 'slot', label: 'Both slots', options: ['10:00–12:00', '15:00–17:00'] }],
      columns: [
        { key: 'st', label: 'Boarder', render: (v) => { const s = stu(v.studentId); return s ? V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)}`) : '—'; } },
        { key: 'visitor', label: 'Visitor', render: (v) => `<span class="ink2" style="font-size:12.5px">${V.esc(v.visitor)}</span><div class="muted" style="font-size:12px">${V.esc(v.rel)}</div>` },
        { key: 'slot', label: 'Slot', render: (v) => `<span class="num ink2" style="white-space:nowrap">${v.slot}</span>` },
        { key: 'id', label: 'Photo ID', render: (v) => (v.ok ? `<span class="row gap-s ink2" style="font-size:12.5px;white-space:nowrap">${V.icon('check', 14)}${V.esc(v.idType)}</span>` : V.ui.badge('Not confirmed', 'warn')) },
        { key: 'x', label: '', align: 'r', w0: true, render: () => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'more', tip: 'Reschedule or cancel', attrs: 'data-ract="m"' }) },
      ],
      actions: { m: (v, el) => V.ui.menu(el, [{ label: v.slot.startsWith('10') ? 'Move to 3–5 pm' : 'Move to 10–12', icon: 'clock', run: () => { v.slot = v.slot.startsWith('10') ? '15:00–17:00' : '10:00–12:00'; V.save(); V.log(`Visit moved to ${v.slot} — ${(stu(v.studentId) || {}).name}`, { module: 'hostel', schoolId: v.schoolId }); V.toast(`Moved to ${v.slot} — visitor notified`, { tone: 'good' }); V.refresh(); } }, { label: 'Cancel visit', icon: 'x', run: () => { v.status = 'Cancelled'; V.save(); V.log(`Visit cancelled — ${(stu(v.studentId) || {}).name}`, { module: 'hostel', schoolId: v.schoolId }); V.toast('Visit cancelled — visitor notified', { tone: 'warn' }); V.refresh(); } }]) },
      onRow: (v) => V.openBoarder(v.studentId),
      empty: 'No visits booked',
    });
    V.chart.donut(pg.body.querySelector('#hs-mood'), { items: [['Happy', 'var(--s3)'], ['Okay', 'var(--s1)'], ['Homesick', 'var(--s4)']].map(([k, c]) => ({ label: k, value: mood[k] || 0, color: c })), size: 128, thickness: 16, center: { value: String(c7.length), label: 'calls' } });
    V.chart.hbar(pg.body.querySelector('#hs-chouse'), { items: HOUSES.map((h) => { const l = c7.filter((c) => houseOf(stu(c.studentId) || {}) === h.house); const hm = l.filter((c) => c.mood === 'Homesick').length; return { label: h.house, sub: hm ? `${hm} homesick` : 'all settled', value: l.length, color: HCOL[h.house] }; }) });
    V.ui.table(pg.body.querySelector('#hs-calls'), {
      rows: V.sortBy(calls, (c) => (c.status === 'Scheduled' ? -1e15 : 0) + (c.mood === 'Homesick' && !c.linked ? -1e14 : 0) - c.at), pageSize: 8, search: 'Search boarder…', searchKeys: [(c) => (stu(c.studentId) || {}).name || ''],
      filters: [{ key: 'mood', label: 'Any mood', options: ['Happy', 'Okay', 'Homesick'] }, { key: 'status', label: 'Any status', options: ['Done', 'Scheduled'] }],
      columns: [
        { key: 'st', label: 'Boarder', render: (c) => { const s = stu(c.studentId); return s ? V.ui.who(s.name, `${care.cls(s)} · ${houseOf(s)}${isNew(s) ? ' · new boarder' : ''}`) : '—'; } },
        { key: 'at', label: 'When', sort: true, render: (c) => `<span class="ink2" style="white-space:nowrap;font-size:12.5px">${V.fmt.dt(c.at)}</span><div class="muted" style="font-size:12px">${V.esc(c.with)}${c.status === 'Done' ? ` · ${c.mins} min` : ''}</div>` },
        { key: 'mood', label: 'Mood', render: (c) => (c.status === 'Scheduled' ? V.ui.badge('Scheduled', 'info') : V.ui.badge(c.mood, c.mood === 'Homesick' ? 'warn' : c.mood === 'Happy' ? 'good' : 'line')) },
        { key: 'note', label: 'Warden’s note', render: (c) => (c.note ? (canNotes() ? `<span class="ink2" style="font-size:12.5px;white-space:normal;display:block;max-width:340px">${V.esc(c.note)}</span>` : care.lock('Restricted', 'Call notes are visible to the warden and the principal')) : '<span class="muted">—</span>') },
        { key: 'x', label: '', align: 'r', w0: true, render: (c) => (c.mood === 'Homesick' ? (c.linked ? V.ui.badge('Counsellor booked', 'good') : V.ui.btn('Counsellor', { kind: 'soft', size: 'xs', icon: 'heart', attrs: 'data-ract="co"' })) : '') },
      ],
      actions: { co: (c) => { const s = stu(c.studentId); if (!s) return; c.linked = Date.now(); V.save(); V.scheduleCounselling ? V.scheduleCounselling({ student: s, referral: 'Warden', topic: isNew(s) ? 'Adjustment (new boarder)' : 'General check-in' }) : bookCheckins([c]); V.log(`Homesick call linked to counselling — ${s.name}`, { module: 'hostel', schoolId: s.schoolId }); } },
      onRow: (c) => V.openBoarder(c.studentId),
    });
    V.bind(D.root, { 'hs-visit': () => visitForm() });
  }

  /* ================================================================== intents */
  const hiNum = (n) => V.fmt.num(n);
  V.ai.intent({ id: 'hostel-rollcall', priority: 76,
    match: (t) => (/\b(roll ?call|head ?count|night roll|lights out|boarders? (count|in|out|missing|unaccounted)|hostel (roll|count|headcount)|unaccounted)\b|गिनती|हाज़िरी हॉस्टल/.test(t) ? true : null),
    run: () => {
      if (!hasBoarding()) return { text: `${V.school().short} is a day school — roll calls run at the Dehradun hostel.`, hi: `${V.school().short} डे स्कूल है — हॉस्टल देहरादून में है।`, actions: [{ label: 'Open Dehradun hostel', icon: 'bed', run: () => { V.setSchool(hsid()); V.go('hostel/rollcall'); } }] };
      const D = data(); const un = unaccounted(D);
      return {
        text: `**${hiNum(D.bs.length - un.length)} of ${hiNum(D.bs.length)} boarders** are accounted for — ${D.outIds.size} on a pass, ${D.sickIds.size} in the sick bay${un.length ? `, and **${un.length} unaccounted**: ${un.map((u) => `${u.s.name} (${u.house}, ${SLOT[u.slot].label.toLowerCase()} roll call)`).join(', ')}` : ', nobody unaccounted'}.`,
        hi: `**${hiNum(D.bs.length)} में से ${hiNum(D.bs.length - un.length)} बच्चे** हाज़िर/ज्ञात हैं — ${D.outIds.size} आउटपास पर, ${D.sickIds.size} सिक बे में${un.length ? `, **${un.length} का पता नहीं**` : ''}।`,
        list: [...un.map((u) => ({ title: u.s.name, sub: `${care.cls(u.s)} · ${u.house} · room ${roomOf(u.s.id) || '—'} · absent at ${SLOT[u.slot].label.toLowerCase()}`, icon: 'alert', tone: 'bad', open: u.s.id })), ...HOUSES.map((h) => { const e = [...SLOTS].reverse().map((sl) => [sl, rollOf(todayIso(), sl.id, h.house)]).find(([, x]) => x); return { title: `${h.house} House`, sub: e ? `${e[0].label} roll call · ${V.fmt.time(e[1].at)}` : 'No roll call yet', icon: 'clipboard-check', tone: un.some((u) => u.house === h.house) ? 'bad' : 'good' }; })].slice(0, 8),
        actions: [...(un.length ? [{ label: 'Locate now', icon: 'search', run: () => { const r = un.map(locate); V.toast(r[0], { tone: 'ai' }); } }] : []), { label: 'Open roll call', go: 'hostel/rollcall' }],
      };
    } });
  V.ai.intent({ id: 'hostel-outpass', priority: 75,
    match: (t) => (/\b(out ?pass(es)?|gate ?pass|leave pass|home leave|weekend leave|exeat)\b|आउटपास|छुट्टी पास/.test(t) ? true : null),
    run: (_, t) => {
      if (!hasBoarding()) return { text: 'Outpasses are for boarders — the hostel is at Dehradun.', hi: 'आउटपास हॉस्टल (देहरादून) के लिए हैं।', actions: [{ label: 'Open Dehradun hostel', icon: 'bed', run: () => { V.setSchool(hsid()); V.go('hostel/outpass'); } }] };
      const D = data(); const s = /\b(for|issue|new|create|give|request|book|banao|chahiye)\b/.test(t) ? pickStudent(t) : null;
      if (s) { setTimeout(() => outpassForm({ student: s, kind: /weekend/.test(t) ? 'Weekend' : /medical|doctor/.test(t) ? 'Medical' : /day|outing/.test(t) ? 'Day outing' : undefined }), 200); return { text: `Opening an outpass for **${s.name}** (${care.cls(s)}, ${houseOf(s)}). Check the dates and send it for approval.`, hi: `**${s.name}** के लिए आउटपास फ़ॉर्म खोल रहा हूँ।`, actions: [{ label: 'Boarder profile', icon: 'user', run: () => V.openBoarder(s.id) }] }; }
      const pend = D.ops.filter((o) => o.status === 'Pending'); const od = overdue(D);
      return {
        text: `**${pend.length} outpass${pend.length === 1 ? '' : 'es'}** waiting for approval, **${D.outNow.length} boarder${D.outNow.length === 1 ? '' : 's'}** out right now${od.length ? ` (**${od.length} overdue**)` : ''}.`,
        hi: `**${pend.length} आउटपास** मंज़ूरी के इंतज़ार में, **${D.outNow.length} बच्चे** अभी बाहर हैं।`,
        list: [...pend, ...D.outNow].slice(0, 8).map((o) => { const x = stu(o.studentId); return { title: x ? `${x.name} · ${care.cls(x)}` : 'Boarder', sub: `${o.kind} · ${o.status === 'Out' ? `back by ${V.fmt.time(o.to)}` : `${V.fmt.dt(o.from)} → ${V.fmt.dt(o.to)}`} · ${o.guardian}`, icon: o.status === 'Out' ? 'log-out' : 'clock', tone: o.status === 'Out' && D.now > o.to ? 'bad' : o.status === 'Out' ? 'info' : 'warn', open: o.studentId }; }),
        actions: [...(pend.some((o) => o.otp) ? [{ label: `Approve ${pend.filter((o) => o.otp).length} verified`, icon: 'check', run: () => { const ok = pend.filter((o) => o.otp); ok.forEach((o) => decideOp(o, 'Approved')); V.toast(`${ok.length} outpasses approved`, { tone: 'good' }); V.refresh(); } }] : []), { label: 'New outpass', icon: 'plus', run: () => outpassForm() }, { label: 'Open outpasses', go: 'hostel/outpass' }],
      };
    } });
  V.ai.intent({ id: 'hostel-mess', priority: 73,
    match: (t) => (/\b(mess|menu|dinner|lunch|breakfast|what'?s for (dinner|lunch|breakfast|snacks?)|khana|khane|nashta)\b|खाना|खाने|नाश्ता|मेस/.test(t) && !/\b(fee|fees|bus|route)\b/.test(t) ? true : null),
    run: (_, t) => {
      const menu = V.kv('messMenu', () => JSON.parse(JSON.stringify(MENU0)));
      const off = /\btomorrow|kal\b/.test(t) ? 1 : 0; const d = V.addDays(V.today, off); const m = menu[V.DAYS[d.getDay()]];
      const only = MEALS.find((x) => new RegExp('\\b' + x.label.toLowerCase()).test(t) || (x.id === 'b' && /nashta|नाश्ता/.test(t)));
      const list = (only ? [only] : MEALS).map((x) => ({ title: `${x.label} · ${x.at}`, sub: `${DISH[m[x.id]].name}${DISH[m[x.id]].al ? ` · contains ${DISH[m[x.id]].al.toLowerCase()}` : ''}`, icon: 'utensils', tone: DISH[m[x.id]].al === 'Peanuts' ? 'bad' : 'info' }));
      return {
        text: `${off ? 'Tomorrow' : 'Today'} at the Dehradun mess${only ? ` — **${only.label.toLowerCase()}** is **${DISH[m[only.id]].name}**` : `: **${DISH[m.b].name}** for breakfast, **${DISH[m.l].name}** for lunch, **${DISH[m.s].name}** at snacks and **${DISH[m.d].name}** for dinner`}.`,
        hi: `${off ? 'कल' : 'आज'} मेस में: नाश्ता **${DISH[m.b].name}**, दोपहर **${DISH[m.l].name}**, रात **${DISH[m.d].name}**।`,
        list, actions: [{ label: 'Open mess', go: 'hostel/mess' }],
      };
    } });
  V.ai.intent({ id: 'hostel-wallet', priority: 57,
    match: (t) => (/\b(wallet|pocket money|tuck ?shop|top ?up|topup|kharchi)\b|जेब ख़र्च|वॉलेट/.test(t) ? true : null),
    run: (_, t) => {
      if (!hasBoarding()) return { text: 'Wallets are for boarders at the Dehradun hostel.', hi: 'वॉलेट देहरादून हॉस्टल के बच्चों के लिए है।', actions: [{ label: 'Open Dehradun hostel', icon: 'bed', run: () => { V.setSchool(hsid()); V.go('hostel/wallet'); } }] };
      const bal = balFn(); const s = pickStudent(t); const rules = V.kv('walletRules', { low: 300 });
      if (s && /\btop ?up|add|daal|bhej/.test(t)) { setTimeout(() => topupForm(s), 200); return { text: `**${s.name}** has **${V.fmt.inr(bal(s.id))}** in the wallet. Opening a top-up.`, hi: `**${s.name}** के वॉलेट में **${V.fmt.inr(bal(s.id))}** हैं।` }; }
      if (s) return { text: `**${s.name}** (${care.cls(s)}, ${houseOf(s)}) has **${V.fmt.inr(bal(s.id))}** in the wallet.`, hi: `**${s.name}** के वॉलेट में **${V.fmt.inr(bal(s.id))}** हैं।`, actions: [{ label: 'Top up', icon: 'plus', run: () => topupForm(s) }, { label: 'Statement', icon: 'receipt', run: () => statement(s) }] };
      const low = V.sortBy(boarders().filter((x) => bal(x.id) < rules.low), (x) => bal(x.id));
      return { text: `**${low.length} boarders** have under ${V.fmt.inr(rules.low)} in their wallets.`, hi: `**${low.length} बच्चों** के वॉलेट में ${V.fmt.inr(rules.low)} से कम है।`, list: low.slice(0, 8).map((x) => ({ title: x.name, sub: `${care.cls(x)} · ${houseOf(x)} · ${V.fmt.inr(bal(x.id))}`, icon: 'wallet', tone: 'warn', open: x.id })), actions: [{ label: 'Open wallets', go: 'hostel/wallet' }, { label: 'Top up', icon: 'plus', run: () => topupForm() }] };
    } });

  /* ================================================================== register */
  (V.live = V.live || []).push(() => {
    if (Math.random() < 0.5 || !V.db.has('outpasses')) return null;
    const bs = boarders(); if (!bs.length) return null;
    const s = bs[Math.floor(Math.random() * bs.length)]; const a = [500, 1000, 1000, 2000][Math.floor(Math.random() * 4)];
    V.kv('walletTx', []).push({ i: V.uid('w'), s: s.id, t: NOW(), k: 'U', a, m: 'Parent UPI' }); V.save();
    return { title: `${V.fmt.inr(a)} wallet top-up · ${s.name}`, text: `${care.cls(s)} · ${houseOf(s)} House · from ${s.father} by UPI`, tone: 'good', icon: 'wallet', schoolId: s.schoolId, href: 'hostel/wallet' };
  });
  V.hostel = { houseOf, roomOf, sid: hsid, unaccounted: () => unaccounted(data()) };

  V.register({
    id: 'hostel', title: 'Hostel', group: 'residential', icon: 'bed', order: 1,
    aliases: ['hostel', 'boarding', 'boarders', 'dorm', 'dormitory', 'house', 'roll call', 'outpass', 'gate pass', 'mess', 'menu', 'wallet', 'pocket money', 'visits', 'warden', 'हॉस्टल'],
    badge: () => { if (!hasBoarding() || !V.db.has('hostelBlocks')) return null; const D = data(); const n = unaccounted(D).length + D.ops.filter((o) => o.status === 'Pending').length + overdue(D).length; return n || null; },
    seed, render,
    search: (q) => {
      if (!hasBoarding()) return [];
      const out = [];
      const m = q.match(/^([a-z]{3})\s*-?\s*(\d{3})$/i);
      if (m) { const code = `${m[1].toUpperCase()}-${m[2]}`; if (alloc().roomInfo.has(code)) out.push({ title: `Room ${code}`, sub: `Hostel · ${alloc().roomInfo.get(code).house} House · ${alloc().byR.get(code).length}/${alloc().roomInfo.get(code).beds} beds`, icon: 'bed', run: () => { V.go('hostel/rooms'); setTimeout(() => openRoom(code), 300); } }); }
      if (q.length >= 3) boarders().filter((s) => s.name.toLowerCase().includes(q)).slice(0, 4).forEach((s) => out.push({ title: s.name, sub: `Boarder · ${care.cls(s)} · ${houseOf(s)} · ${roomOf(s.id) || ''}`, icon: 'bed', run: () => V.openBoarder(s.id) }));
      return out;
    },
    quick: [
      { label: 'New outpass', icon: 'log-out', run: () => outpassForm() },
      { label: 'Take roll call', icon: 'clipboard-check', run: () => V.go('hostel/rollcall') },
      { label: 'Top up a wallet', icon: 'wallet', run: () => topupForm() },
      { label: 'Today’s mess menu', icon: 'utensils', run: () => V.go('hostel/mess') },
    ],
  });
})();

/* Inventory & purchase — store stock with issue/receive, indents → RFQs → POs → GRN,
   fixed-asset register with WDV depreciation and AMC/warranty tracking, vendor scorecards,
   and the uniform & book-kit shop for parents. Uses V.fin helpers from fees.js. */
(function () {
  'use strict';
  const V = window.V;
  const F = V.fin;
  if (!V.icons['chevron-up']) V.icons['chevron-up'] = '<path d="m18 15-6-6-6 6"/>';

  V.css('inv', `
    .inv-q { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .inv-q > div { background: var(--panel-2); border-radius: 16px; padding: 14px 16px; position: relative; }
    .inv-q > div.win { background: var(--brand-soft); box-shadow: inset 0 0 0 1.5px var(--brand); }
    .inv-q b { display: block; font-size: 14px; font-weight: 620; }
    .inv-q .p { font-size: 22px; font-weight: 650; letter-spacing: -.02em; margin: 6px 0 2px; font-variant-numeric: tabular-nums; }
    .inv-q small { display: block; font-size: 12.5px; color: var(--ink-2); line-height: 1.55; }
    .inv-q .badge { position: absolute; top: 12px; right: 12px; }
    .inv-rfq + .inv-rfq { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--line); }
    .inv-sz { width: 100%; border-collapse: separate; border-spacing: 4px; }
    .inv-sz th { font-size: 11.5px; color: var(--ink-3); font-weight: 560; text-align: center; padding: 2px; }
    .inv-sz th:first-child { text-align: left; }
    .inv-sz td { text-align: center; font-size: 12.5px; font-weight: 600; border-radius: 9px; padding: 8px 2px; background: var(--panel-2); font-variant-numeric: tabular-nums; }
    .inv-sz td:first-child { text-align: left; background: none; font-weight: 560; font-size: 13px; padding-left: 0; white-space: nowrap; }
    .inv-sz td.lo { background: var(--warn-soft); color: var(--warn); }
    .inv-sz td.out { background: var(--bad-soft); color: var(--bad); }
    .inv-stars { color: var(--warn); letter-spacing: 1px; font-size: 13px; }
    .inv-stars i { color: var(--ink-4); font-style: normal; }
  `);

  /* =============================================================== constants */
  const CATS = ['Stationery', 'Uniforms', 'Books', 'Lab chemicals & glassware', 'Sports', 'Housekeeping', 'IT consumables', 'Medical'];
  const LOC = { Stationery: 'Main store · Rack A', Uniforms: 'Main store · Rack D', Books: 'Library store', 'Lab chemicals & glassware': 'Chemistry lab store', Sports: 'Sports room', Housekeeping: 'Housekeeping store', 'IT consumables': 'ICT lab cupboard', Medical: 'Infirmary' };
  // [name, category, unit, stock per 1,000 students, reorder per 1,000, rate ₹, vendor id, shelf life (days) or 0]
  const ITEMS = [
    ['A4 copier paper (75 gsm)', 'Stationery', 'ream', 130, 70, 265, 'v01', 0], ['Answer booklets (32 pages)', 'Stationery', 'pcs', 2600, 1600, 6.5, 'v01', 0], ['Whiteboard markers (box of 10)', 'Stationery', 'box', 60, 40, 180, 'v01', 0],
    ['Dustless chalk (box)', 'Stationery', 'box', 80, 50, 45, 'v01', 0], ['Attendance registers', 'Stationery', 'pcs', 40, 25, 95, 'v01', 0], ['Chart paper', 'Stationery', 'sheet', 300, 200, 8, 'v01', 0],
    ['Support-staff uniforms (set)', 'Uniforms', 'set', 24, 15, 1450, 'v08', 0], ['House T-shirts (spare)', 'Uniforms', 'pcs', 60, 40, 260, 'v08', 0],
    ['Library books — new titles', 'Books', 'pcs', 140, 60, 310, 'v05', 0], ['Teacher copies — textbooks', 'Books', 'pcs', 45, 30, 240, 'v05', 0],
    ['Hydrochloric acid (2.5 L)', 'Lab chemicals & glassware', 'bottle', 14, 8, 420, 'v02', 540], ['Sodium hydroxide pellets (500 g)', 'Lab chemicals & glassware', 'jar', 10, 6, 310, 'v02', 720], ['Beakers 250 ml (borosilicate)', 'Lab chemicals & glassware', 'pcs', 60, 40, 85, 'v02', 0],
    ['Test tubes (box of 100)', 'Lab chemicals & glassware', 'box', 6, 4, 650, 'v02', 0], ['Litmus paper (pack)', 'Lab chemicals & glassware', 'pack', 20, 12, 35, 'v02', 365], ['Microscope slides (box)', 'Lab chemicals & glassware', 'box', 15, 10, 120, 'v02', 0],
    ['Football (size 5)', 'Sports', 'pcs', 18, 12, 950, 'v04', 0], ['Cricket balls (leather)', 'Sports', 'pcs', 24, 18, 480, 'v04', 0], ['Badminton shuttles (tube)', 'Sports', 'tube', 30, 20, 780, 'v04', 0], ['Basketball (size 7)', 'Sports', 'pcs', 10, 6, 1450, 'v04', 0],
    ['Floor cleaner (5 L)', 'Housekeeping', 'can', 40, 25, 520, 'v09', 0], ['Hand wash (5 L)', 'Housekeeping', 'can', 30, 20, 610, 'v09', 0], ['Garbage bags (large)', 'Housekeeping', 'roll', 80, 50, 140, 'v09', 0], ['Toilet rolls', 'Housekeeping', 'roll', 300, 200, 28, 'v09', 0], ['Phenyl (5 L)', 'Housekeeping', 'can', 20, 15, 230, 'v09', 0],
    ['Toner cartridge (laser)', 'IT consumables', 'pcs', 14, 10, 2850, 'v13', 0], ['USB keyboards', 'IT consumables', 'pcs', 12, 8, 450, 'v13', 0], ['USB mouse', 'IT consumables', 'pcs', 15, 10, 280, 'v13', 0], ['HDMI cable (3 m)', 'IT consumables', 'pcs', 10, 6, 350, 'v13', 0], ['Projector lamp', 'IT consumables', 'pcs', 4, 3, 6200, 'v13', 0],
    ['Paracetamol 500 mg (strip)', 'Medical', 'strip', 80, 50, 18, 'v10', 420], ['ORS sachets', 'Medical', 'pcs', 150, 100, 22, 'v10', 540], ['Antiseptic liquid (500 ml)', 'Medical', 'bottle', 12, 8, 190, 'v10', 600], ['Bandage rolls', 'Medical', 'pcs', 60, 40, 25, 'v10', 0], ['First-aid kit refill', 'Medical', 'kit', 10, 6, 850, 'v10', 480],
  ];
  // [name, category, WDV rate, cost range, count per campus, locations, AMC vendor]
  const ASSETS = [
    ['Interactive smart board 75"', 'Smart classroom', 0.15, [145000, 185000], 6, ['Class 6A', 'Class 7B', 'Class 8C', 'Class 9A', 'Class 10B', 'Class 11A', 'Class 3A', 'Class 4B'], 'v03'],
    ['Laser projector (5,000 lm)', 'AV', 0.15, [68000, 92000], 2, ['Auditorium', 'AV room', 'Conference room'], 'v03'],
    ['Desktop computer (i5, 16 GB)', 'Computers', 0.4, [52000, 64000], 5, ['ICT lab 1', 'ICT lab 2', 'Accounts office', 'Admissions desk'], 'v13'],
    ['Staff laptop', 'Computers', 0.4, [58000, 72000], 2, ['Staff room', 'Principal’s office'], 'v13'],
    ['Split AC 1.5 T (inverter)', 'Air-conditioning', 0.15, [42000, 52000], 4, ['Principal’s office', 'Library', 'Server room', 'Staff room', 'Infirmary'], 'v12'],
    ['RO plant 250 LPH', 'Water', 0.15, [85000, 120000], 1, ['Water point — main block', 'Water point — junior block'], 'v11'],
    ['DG set 125 kVA', 'Power', 0.15, [1250000, 1650000], 1, ['Utility yard'], 'v07'],
    ['CCTV — NVR + 32 cameras', 'Security', 0.15, [380000, 460000], 1, ['Security room'], 'v06'],
    ['Multifunction photocopier (A3)', 'Office equipment', 0.15, [165000, 210000], 1, ['Exam cell'], 'v13'],
  ];
  const UNIFORM = [['Summer uniform kit', [22, 24, 26, 28, 30, 32, 34, 36, 38, 40], 1650], ['Winter uniform kit', [22, 24, 26, 28, 30, 32, 34, 36, 38, 40], 2850], ['Sports kit (house tee + track)', [22, 24, 26, 28, 30, 32, 34, 36, 38, 40], 1250], ['School shoes', [11, 12, 13, 1, 2, 3, 4, 5, 6, 7, 8, 9], 1350]];
  const PO_STAGES = ['Draft', 'Pending approval', 'Approved', 'Sent', 'Partially received', 'Received'];
  const DOFP = 25000;
  const vendors = () => V.db.all('vendors');
  const vOf = (id) => vendors().find((v) => v.id === id) || { id, name: 'Vendor', cat: '', terms: '30 days', msme: false, rating: 4, onTime: 0.9 };
  const vByName = (n) => vendors().find((v) => v.name.toLowerCase() === String(n || '').toLowerCase().trim()) || vendors().find((v) => String(n || '').toLowerCase().includes(v.name.toLowerCase().split(' ')[0]));
  const yy = () => String(V.today.getFullYear()).slice(2);
  const wdv = (a) => { const yrs = Math.max(0, V.daysBetween(a.bought, V.today) / 365); return Math.round(a.cost * Math.pow(1 - a.rate, yrs)); };
  const daysTo = (iso) => (iso ? V.daysBetween(V.today, iso) : null);
  const low = (i) => i.stock <= i.reorder;
  const stars = (r) => `<span class="inv-stars">${'★'.repeat(Math.round(r))}<i>${'★'.repeat(5 - Math.round(r))}</i></span>`;

  /* ================================================================== seed */
  function seed() {
    if (V.db.has('items')) return;
    const NOW = V.nowAt().getTime();
    const r = V.seeded(55231);
    const items = [], assets = [], pos = [], indents = [], rfqs = [], orders = [];
    const shop = {};
    const vend = F.VENDORS.map(([id, name, cat, city, terms, msme]) => ({ id, schoolId: null, name, cat, city, terms, msme, rating: +(r.float(3.6, 4.9)).toFixed(1), onTime: +(r.float(0.81, 0.98)).toFixed(2), ytd: Math.round(r.int(60, 1400) * 1000), quality: +(r.float(0.86, 0.995)).toFixed(3), gstin: `${r.pick(['07', '06', '09', '05'])}AA${r.pick(['C', 'F', 'P'])}${r.digits(4)}X1Z${r.digits(1)}`, phone: '9' + r.digits(9), since: 2014 + r.int(0, 10) }));
    Object.assign(vend.find((v) => v.id === 'v09'), { onTime: 0.71, rating: 3.2 }); Object.assign(vend.find((v) => v.id === 'v17'), { onTime: 0.77, rating: 3.6 });
    [['v21', 'Vigyan Scientific Co.', 'Lab chemicals & glassware', 'Delhi', '30 days', true], ['v22', 'Labline Glassworks', 'Lab chemicals & glassware', 'Ambala', '30 days', true], ['v23', 'Sur Sangam Sound & Light', 'Events', 'Gurugram', 'Advance 50%', true], ['v24', 'Stagecraft Events', 'Events', 'New Delhi', 'Advance 50%', false], ['v25', 'SmartClass Displays', 'IT & AV', 'Noida', '30 days', false], ['v26', 'Doon Furnishing House', 'Furniture & furnishings', 'Dehradun', '30 days', true], ['v27', 'Comfort Sleep Industries', 'Furniture & furnishings', 'Haridwar', '45 days', true], ['v28', 'Awadh Sports Emporium', 'Sports', 'Lucknow', '15 days', true], ['v29', 'Trophy Point', 'Sports', 'Lucknow', 'On completion', true], ['v30', 'Himgiri Furniture Works', 'Furniture & furnishings', 'Dehradun', '30 days', false], ['v31', 'Spotless Facility Management', 'Housekeeping', 'Noida', 'Monthly', true]].forEach(([id, name, cat, city, terms, msme]) => vend.push({ id, schoolId: null, name, cat, city, terms, msme, rating: +(r.float(3.6, 4.7)).toFixed(1), onTime: +(r.float(0.8, 0.97)).toFixed(2), ytd: Math.round(r.int(0, 300) * 1000), quality: +(r.float(0.9, 0.99)).toFixed(3), gstin: `${r.pick(['07', '06', '09', '05'])}AA${r.pick(['C', 'F', 'P'])}${r.digits(4)}X1Z${r.digits(1)}`, phone: '9' + r.digits(9), since: 2016 + r.int(0, 9) }));
    V.db.set('vendors', vend);
    const stu = V.db.all('students');
    V.schools().forEach((sc) => {
      const sid = sc.id; const n = stu.filter((s) => s.schoolId === sid && s.status === 'Active').length; const k = Math.max(0.35, n / 1000);
      let seq = 0;
      ITEMS.forEach(([name, cat, unit, st, ro, rate, vid, life]) => {
        if (sid === 'lko' && (cat === 'Lab chemicals & glassware' || /Cricket|Basketball/.test(name))) return;
        seq++;
        const reorder = Math.max(2, Math.round(ro * k)); const isLow = r.chance(0.1);
        const stock = isLow ? Math.max(0, Math.round(reorder * r.float(0.2, 0.95))) : Math.round(reorder * r.float(1.15, 2.2));
        const it = { id: `itm-${sid}-${seq}`, schoolId: sid, code: `${sc.code}-${cat.slice(0, 2).toUpperCase()}-${String(100 + seq)}`, name, cat, unit, stock, reorder, loc: LOC[cat], last: V.iso(V.addDays(V.today, -r.int(1, r.chance(0.08) ? 170 : 40))), rate, vid };
        if (life) it.exp = V.iso(V.addDays(V.today, r.chance(0.18) ? r.int(-10, 55) : r.int(70, life)));
        items.push(it);
      });
      // assets
      let tag = 0;
      ASSETS.forEach(([name, cat, rate, [lo, hi], cnt, locs, vid]) => {
        const c = sid === 'lko' && cnt > 2 ? Math.ceil(cnt / 2) : cnt;
        for (let i = 0; i < c; i++) {
          tag++;
          const age = r.float(0.3, cat === 'Computers' ? 7.5 : 8.5); const bought = V.addDays(V.today, -Math.round(age * 365));
          const warranty = V.iso(V.addDays(bought, (cat === 'Computers' ? 3 : r.pick([1, 2, 3])) * 365));
          const hasAmc = ['Air-conditioning', 'Water', 'Power', 'Security', 'Smart classroom'].includes(cat) && V.daysBetween(warranty, V.today) > 0;
          const amc = hasAmc ? V.iso(V.addDays(V.today, r.chance(0.3) ? r.int(-25, 58) : r.int(70, 330))) : null;
          const cond = r.weighted([['Good', age < 3 ? 85 : 60], ['Fair', age < 3 ? 12 : 25], ['Needs repair', age > 5 ? 12 : 4], ['Out of order', age > 6 ? 5 : 1]]);
          assets.push({ id: `ast-${sid}-${tag}`, schoolId: sid, tag: `${sc.code}/FA/${String(1000 + tag)}`, name, cat, loc: locs[i % locs.length], bought: V.iso(bought), cost: Math.round(r.int(lo, hi) / 100) * 100, rate, warranty, amc, amcV: hasAmc ? vid : null, amcFee: hasAmc ? Math.round((cat === 'Power' ? r.int(42, 60) : cat === 'Security' ? r.int(28, 40) : r.int(4, 12)) * 1000) : 0, cond });
        }
      });
      // indents
      const deps = ['Science dept.', 'Sports dept.', 'Primary wing', 'Exam cell', 'ICT lab', 'Infirmary', 'Library', 'Estate office'];
      const ind = [['Football (size 5)', 30, 'Sports dept.', 'High'], ['A4 copier paper (75 gsm)', 80, 'Exam cell', 'High'], ['Beakers 250 ml (borosilicate)', 40, 'Science dept.', 'Normal'], ['Library books — new titles', 120, 'Library', 'Normal'], ['USB keyboards', 10, 'ICT lab', 'Normal'], ['ORS sachets', 200, 'Infirmary', 'Low']];
      r.sample(ind.filter(([n2]) => sid !== 'lko' || !/Beakers/.test(n2)), r.int(3, 5)).forEach(([item, qty, dept, prio], i) => indents.push({ id: `ind-${sid}-${i}`, schoolId: sid, no: `${sc.code}/IND/${yy()}/${String(140 + i + r.int(0, 30))}`, item, qty: Math.round(qty * Math.max(0.5, k)), dept, by: r.pick(V.db.all('staff').filter((x) => x.schoolId === sid && x.type === 'Teaching')).name, prio, need: V.iso(V.addDays(V.today, r.int(5, 40))), at: NOW - r.int(1, 12) * 864e5, st: r.weighted([['Open', 70], ['RFQ sent', 30]]) }));
      // RFQ with three quotes
      const RQ = { dwk: ['Chemistry lab — 20 burettes, 40 pipettes, 12 retort stands', 72, 'lot', 46000, [['v02', 1, 8, 6], ['v21', 0.95, 7, 6], ['v22', 1.07, 5, 12]]], ggn: ['Annual-day sound & lighting rental', 1, 'event', 88000, [['v17', 1, 4, 0], ['v23', 0.92, 3, 0], ['v24', 1.12, 3, 0]]], nda: ['Smart-board replacement — 2 units, 75"', 2, 'units', 336000, [['v03', 1, 10, 36], ['v25', 0.94, 15, 12], ['v13', 1.03, 6, 36]]], ddn: ['Hostel mattresses & pillows — 60 sets', 60, 'sets', 252000, [['v26', 1, 9, 24], ['v27', 0.9, 14, 12], ['v30', 1.05, 7, 36]]], lko: ['Sports day kit — 60 medals & 6 trophies', 66, 'pcs', 38000, [['v04', 1, 7, 0], ['v28', 0.93, 5, 0], ['v29', 0.97, 12, 0]]] }[sid];
      if (RQ) rfqs.push({ id: `rfq-${sid}`, schoolId: sid, no: `${sc.code}/RFQ/${yy()}/0${r.int(20, 60)}`, title: RQ[0], qty: RQ[1], unit: RQ[2], need: V.iso(V.addDays(V.today, r.int(12, 30))), st: 'Open', q: RQ[4].map(([vid, m, days, w]) => ({ vid, price: Math.round(RQ[3] * m * r.float(0.98, 1.02) / 100) * 100, days: days + r.int(0, 2), warranty: w, gst: 18 })) });
      // POs (incl. the ones already waiting in the principal's approval queue)
      let pn = 300 + r.int(0, 80);
      const mk = (o) => { pn++; const p = Object.assign({ id: `po-${sid}-${pn}`, schoolId: sid, no: `${sc.code}/PO/${yy()}/${pn}`, at: NOW - r.int(1, 30) * 864e5 }, o); pos.push(p); return p; };
      V.db.all('approvals').filter((a) => a.schoolId === sid && a.type === 'Purchase order').forEach((a) => {
        const byT = [[/chemistry|lab/i, 'v02'], [/smart|board|projector/i, 'v03'], [/sport|football|athletic/i, 'v04'], [/library|titles|book/i, 'v05'], [/cctv|camera/i, 'v06'], [/genset|diesel|dg /i, 'v07']].find(([re]) => re.test(a.title)); const vn = ((a.detail || '').match(/Vendor:\s*([^·]+)/) || [])[1]; const v = (byT && vend.find((x) => x.id === byT[1])) || vend.find((x) => x.name === (vn || '').trim()) || vend[2]; a.detail = (a.detail || '').replace(/Vendor:\s*[^·]+/, `Vendor: ${v.name} `);
        const p = mk({ vid: v.id, lines: [{ n: a.title, q: 1, rate: a.amount }], amt: a.amount, st: a.status === 'Pending' ? 'Pending approval' : a.status === 'Approved' ? 'Approved' : 'Rejected', apv: a.id, due: V.iso(V.addDays(V.today, r.int(7, 20))), at: a.at });
        a.ref = p.id;
      });
      const its = items.filter((x) => x.schoolId === sid);
      [['Sent', -r.int(2, 6)], ['Sent', r.int(2, 8)], ['Partially received', r.int(1, 5)], ['Received', -r.int(6, 20)], ['Received', -r.int(15, 40)], ['Approved', r.int(6, 14)]].forEach(([st, dd]) => {
        const pick = r.sample(its, r.int(1, 3)); const v = vOf(pick[0].vid) || vend[0];
        const lines = pick.filter((x) => x.vid === pick[0].vid).map((x) => ({ n: x.name, q: Math.max(2, Math.round(x.reorder * r.float(0.8, 1.6))), rate: x.rate, item: x.id }));
        const amt = Math.round(V.sum(lines, (l) => l.q * l.rate));
        const p = mk({ vid: vend.find((x) => x.id === pick[0].vid).id, lines, amt, st, due: V.iso(V.addDays(V.today, dd)), at: NOW - (Math.abs(dd) + r.int(4, 12)) * 864e5 });
        if (st === 'Received') p.grn = { at: NOW + dd * 864e5, by: 'Store keeper', ok: r.chance(0.85), note: r.chance(0.15) ? '2 items short — debit note raised' : '' };
        if (st === 'Partially received') p.grn = { at: NOW - 864e5, by: 'Store keeper', ok: true, note: `${Math.ceil(lines[0].q / 2)} of ${lines[0].q} ${lines[0].n.toLowerCase()} received` };
      });
      // shop
      const sizeW = [3, 5, 7, 8, 9, 9, 8, 6, 4, 3];
      shop[sid] = { u: UNIFORM.map(([, sizes], ui) => sizes.map((_, si) => { const w = (sizeW[si] || 4) * k * (ui === 1 ? 0.6 : 1); return r.chance(ui === 1 && si >= 4 && si <= 6 ? 0.55 : 0.07) ? r.int(0, 1) : Math.round(w * r.float(0.8, 2.2)); })), k: Object.fromEntries(sc.grades.map((g) => [g, Math.round(stu.filter((s) => s.schoolId === sid && s.grade === g).length * r.float(0.02, 0.18))])) };
      // recent orders
      r.sample(stu.filter((s) => s.schoolId === sid && s.status === 'Active'), 9).forEach((s, i) => {
        const kit = r.chance(0.3); const ui = r.weighted([[0, 3], [1, 5], [2, 2], [3, 2]]); const zs = UNIFORM[ui][1]; const size = zs[V.clamp(Math.round(V.gradeIndex(s.grade) / 14 * (zs.length - 1)) + r.int(-1, 1), 0, zs.length - 1)];
        const lines = kit ? [{ n: `Book kit — ${V.fmt.grade(s.grade)}`, size: '', q: 1, price: kitPrice(s.grade, sc) }] : [{ n: UNIFORM[ui][0], size: String(size), q: r.int(1, 2), price: uPrice(ui, sc) }];
        orders.push({ id: `so-${sid}-${i}`, schoolId: sid, no: `${sc.code}/SHOP/${yy()}/${String(2200 + i * 7 + r.int(0, 6))}`, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), lines, amt: V.sum(lines, (l) => l.q * l.price), mode: r.weighted([['UPI', 60], ['Card', 20], ['Cash', 12], ['Fee account', 8]]), at: NOW - r.int(0, 9) * 864e5 - r.int(1, 8) * 3600e3, st: r.weighted([['Delivered', 60], ['Ready for pickup', 25], ['Back-ordered', 15]]) });
      });
    });
    V.db.set('items', items); V.db.set('assets', assets); V.db.set('pos', V.sortBy(pos, (p) => -p.at)); V.db.set('indents', indents); V.db.set('rfqs', rfqs); V.db.set('shopOrders', V.sortBy(orders, (o) => -o.at));
    V.kvSet('shopStock', shop);
    V.save();
  }
  function uPrice(ui, sc) { return Math.round(UNIFORM[ui][2] * ((sc || {}).feeMul > 0.8 ? 1 : 0.85) / 10) * 10; }
  function kitPrice(g, sc) { const gi = V.gradeIndex(g); return Math.round((1800 + gi * 420) * ((sc || {}).feeMul > 0.8 ? 1 : 0.85) / 50) * 50; }

  /* ============================================================ shared flows */
  const refreshInv = () => { if (V.router.current && V.router.current.id === 'inventory') V.refresh(); };
  const nextPO = (sid) => { const sc = V.schoolOf(sid); const n = V.db.all('pos').filter((p) => p.schoolId === sid).length + 401; return `${sc.code}/PO/${yy()}/${n}`; };
  /** Raise a PO; above the ₹25,000 delegation it goes to the principal's approval queue. */
  function raisePO({ sid, vid, lines, note, src }) {
    const amt = Math.round(V.sum(lines, (l) => l.q * l.rate)); const v = vOf(vid);
    const p = V.db.add('pos', { schoolId: sid, no: nextPO(sid), vid, lines, amt, st: amt <= DOFP ? 'Approved' : 'Pending approval', due: V.iso(V.addDays(V.today, v.id === 'v05' ? 14 : 7)), at: Date.now(), note: note || '' });
    if (amt > DOFP) { const a = V.db.add('approvals', { schoolId: sid, type: 'Purchase order', module: 'inventory', title: lines.length === 1 ? `${lines[0].n} × ${lines[0].q}` : `${lines[0].n} + ${lines.length - 1} more`, detail: `Vendor: ${v.name} · ${src || 'AI-drafted from reorder levels'}`, amount: amt, by: V.role().name, ref: p.id, status: 'Pending', at: Date.now() }); p.apv = a.id; V.save(); }
    V.log(`PO ${p.no} raised on ${v.name} for ${V.fmt.inr(amt)} — ${amt <= DOFP ? 'auto-approved within ₹25,000 delegation' : 'sent for principal approval'}`, { module: 'inventory', schoolId: sid });
    return p;
  }
  function draftLowPOs(list) {
    const groups = V.groupBy(list, (i) => i.schoolId + '|' + i.vid); const out = [];
    Object.values(groups).forEach((g) => { const already = V.db.all('pos').some((p) => p.schoolId === g[0].schoolId && ['Draft', 'Pending approval', 'Approved', 'Sent', 'Partially received'].includes(p.st) && p.lines.some((l) => g.some((i) => i.id === l.item))); if (already) return; out.push(raisePO({ sid: g[0].schoolId, vid: g[0].vid, lines: g.map((i) => ({ n: i.name, q: Math.max(i.reorder * 2 - i.stock, i.reorder), rate: i.rate, item: i.id })), src: 'AI-drafted: stock below reorder level' })); });
    if (out.length) V.notify({ title: `${out.length} purchase orders drafted`, text: `${out.filter((p) => p.st === 'Pending approval').length} need your approval · ${V.fmt.inrc(V.sum(out, (p) => p.amt))}`, tone: 'info', icon: 'package', href: 'inventory/purchase' });
    return out;
  }
  const syncPOs = () => { let ch = false; V.db.all('pos').forEach((p) => { if (!p.apv || p.st !== 'Pending approval') return; const a = V.db.get('approvals', p.apv); if (a && a.status !== 'Pending') { p.st = a.status === 'Approved' ? 'Approved' : 'Rejected'; ch = true; } }); if (ch) V.save(); };
  const move = (it, q, txt) => { it.mv = [{ at: Date.now(), q, t: txt }].concat(it.mv || []).slice(0, 8); };

  function issueForm(it) {
    const pool = it ? [it] : V.db.scope('items');
    V.ui.form({
      title: it ? `Issue — ${it.name}` : 'Issue stock', sub: it ? `${it.stock} ${it.unit} in ${it.loc}` : 'Department issue from the store', voiceSample: it ? 'issue 12 to primary wing for exam printing' : 'item A4 copier paper, issue 12 reams to primary wing for exam printing',
      values: { dept: 'Primary wing', item: it ? it.id : '' },
      fields: [
        ...(it ? [] : [{ key: 'item', label: 'Item', type: 'select', options: pool.map((x) => ({ value: x.id, label: `${x.name}${F.tag(x.schoolId)}` })), required: true, aliases: ['item'] }]),
        { key: 'qty', label: `Quantity${it ? ' (' + it.unit + ')' : ''}`, type: 'number', required: true, aliases: ['issue', 'quantity', 'qty'] },
        { key: 'dept', label: 'Issued to', type: 'select', options: ['Primary wing', 'Middle wing', 'Senior wing', 'Science dept.', 'Sports dept.', 'Exam cell', 'ICT lab', 'Library', 'Infirmary', 'Housekeeping', 'Hostel', 'Admin office'], aliases: ['to', 'department', 'for wing'] },
        { key: 'purpose', label: 'Purpose', type: 'textarea', aliases: ['for', 'purpose'] },
      ],
      submitLabel: 'Issue', submitIcon: 'check',
      onSubmit: (v) => {
        const x = it || V.db.get('items', v.item); const q = Math.round(+v.qty || 0);
        if (!x || q <= 0) { V.toast('Enter a quantity', { tone: 'warn' }); return false; }
        if (q > x.stock) { V.toast(`Only ${x.stock} ${x.unit} in stock`, { tone: 'warn' }); return false; }
        x.stock -= q; x.last = V.iso(V.today); move(x, -q, `Issued to ${v.dept}${v.purpose ? ' — ' + v.purpose : ''}`); V.save();
        V.log(`Issued ${q} ${x.unit} of ${x.name} to ${v.dept}`, { module: 'inventory', schoolId: x.schoolId });
        const below = low(x);
        V.toast(`Issued **${q} ${x.unit}** to ${v.dept}${below ? ` — now below reorder level (${x.reorder})` : ''}`, below ? { tone: 'warn', action: { label: 'Draft PO', run: () => { draftLowPOs([x]); refreshInv(); } } } : { tone: 'good' });
        refreshInv();
      },
    });
  }
  function receiveForm(it) {
    const v0 = vOf(it.vid);
    V.ui.form({
      title: `Receive — ${it.name}`, sub: `${it.stock} ${it.unit} in stock · usual vendor ${v0.name}`, voiceSample: `received 40 from ${v0.name}, invoice NS 2318, rate ${it.rate}`,
      values: { vendor: v0.name, rate: it.rate },
      fields: [
        { key: 'qty', label: `Quantity (${it.unit})`, type: 'number', required: true, aliases: ['received', 'quantity', 'qty'] },
        { key: 'vendor', label: 'Vendor', type: 'select', options: vendors().map((x) => x.name), required: true, aliases: ['from', 'vendor', 'supplier'] },
        { key: 'invoice', label: 'Invoice no.', aliases: ['invoice', 'bill'] },
        { key: 'rate', label: 'Rate (₹ per unit)', type: 'number', aliases: ['rate', 'price', 'at'] },
      ],
      submitLabel: 'Receive into stock', submitIcon: 'check',
      onSubmit: (v) => {
        const q = Math.round(+v.qty || 0); if (q <= 0) { V.toast('Enter a quantity', { tone: 'warn' }); return false; }
        it.stock += q; if (+v.rate) it.rate = +v.rate; move(it, q, `Received from ${v.vendor}${v.invoice ? ' · inv ' + v.invoice : ''}`); V.save();
        V.log(`Received ${q} ${it.unit} of ${it.name} from ${v.vendor}${v.invoice ? ` (invoice ${v.invoice})` : ''}`, { module: 'inventory', schoolId: it.schoolId });
        V.toast(`**${q} ${it.unit}** received — stock now ${it.stock}`, { tone: 'good' }); refreshInv();
      },
    });
  }
  function itemDrawer(it) {
    const hist = (it.mv || []).concat([0, 1, 2, 3, 4].map((k) => { const u = F.u(it.id + k); const out = u < 0.7; const q = Math.max(1, Math.round(it.reorder * (out ? 0.12 + u * 0.2 : 0.8 + u))); return { at: V.parseISO(it.last).getTime() - k * (6 + Math.round(u * 9)) * 864e5, q: out ? -q : q, t: out ? `Issued to ${['Primary wing', 'Exam cell', 'Senior wing', 'Science dept.', 'Admin office'][k]}` : `Received from ${vOf(it.vid).name}` }; })).slice(0, 9);
    const burn = Math.max(0.2, V.sum(hist.filter((h) => h.q < 0), (h) => -h.q) / 40);
    V.ui.drawer({
      title: V.esc(it.name), sub: `${it.code} · ${V.esc(it.loc)}${F.tag(it.schoolId)}`,
      body: `${V.ui.kv([['In stock', `<b>${it.stock} ${it.unit}</b> · ${V.fmt.inr(it.stock * it.rate)}`], ['Reorder level', `${it.reorder} ${it.unit}`], ['Usual vendor', `${V.esc(vOf(it.vid).name)} · ${vOf(it.vid).terms}`], ['Last rate', V.fmt.inr(it.rate)], ['AI days of cover', `${Math.round(it.stock / burn)} days at ~${burn.toFixed(1)} ${it.unit}/day`], it.exp ? ['Expiry (earliest batch)', `${V.fmt.date(it.exp)} ${daysTo(it.exp) < 60 ? V.ui.badge(daysTo(it.exp) < 0 ? 'Expired' : `${daysTo(it.exp)} days`, daysTo(it.exp) < 0 ? 'bad' : 'warn') : ''}`] : null])}
        <div class="fin-h4">Movement history</div>${V.ui.timeline(hist.map((h) => ({ time: V.fmt.dt(h.at), title: `${h.q > 0 ? '+' : '−'}${Math.abs(h.q)} ${it.unit}`, text: h.t, tone: h.q > 0 ? 'good' : '' })))}`,
      actions: [{ label: 'Receive', kind: 'soft', icon: 'download', onClick: () => receiveForm(it) }, { label: 'Issue', icon: 'upload', onClick: () => issueForm(it) }],
    });
  }

  /* ================================================================ render */
  function render(root, ctx) {
    const TABS = ['stock', 'purchase', 'assets', 'vendors', 'shop'];
    const tab = TABS.includes(ctx.sub) ? ctx.sub : 'stock';
    syncPOs();
    const items = V.db.scope('items');
    const pend = V.db.scope('pos', (p) => p.st === 'Pending approval');
    const pg = V.ui.page(root, {
      title: 'Stores & <b>purchase</b>', sub: [`${V.fmt.num(items.length)} stock items`, `${V.db.scope('assets').length} fixed assets`, `${vendors().length} vendors`],
      tabs: [{ id: 'stock', label: 'Stock', count: items.filter(low).length || null }, { id: 'purchase', label: 'Purchase', count: pend.length || null }, { id: 'assets', label: 'Assets' }, { id: 'vendors', label: 'Vendors' }, { id: 'shop', label: 'Uniform & book shop' }],
      tab,
      actions: [{ label: 'New indent', icon: 'plus', kind: 'ghost', onClick: indentForm }, { label: 'Issue stock', icon: 'upload', onClick: () => issueForm() }],
    });
    ({ stock, purchase, assets, vendors: vendorsTab, shop })[tab]({ pg, items, pend, query: ctx.query || {} });
  }

  /* ------------------------------------------------------------------ stock */
  function stock({ pg, items, query }) {
    const lows = items.filter(low); const val = V.sum(items, (i) => i.stock * i.rate);
    const exp = items.filter((i) => i.exp && daysTo(i.exp) <= 60);
    const slow = items.filter((i) => V.daysBetween(i.last, V.today) > 90);
    const byCat = V.groupBy(items, (i) => i.cat);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Stock value', value: val, fmt: 'inrc', sub: `${V.fmt.num(items.length)} items across ${Object.keys(byCat).length} categories`, icon: 'package' },
        { label: 'Below reorder level', value: lows.length, sub: `${V.fmt.inr(V.sum(lows, (i) => Math.max(i.reorder * 2 - i.stock, i.reorder) * i.rate))} to restock`, tone: lows.length ? 'bad' : 'good', href: 'inventory?st=low', icon: 'alert' },
        { label: 'Expiring in 60 days', value: exp.length, sub: 'lab chemicals & medicines', tone: exp.length ? 'bad' : 'good', href: 'inventory?st=exp', icon: 'clock' },
        { label: 'Slow-moving', value: slow.length, sub: 'no issue in 90+ days', icon: 'history' },
      ])}
      <div id="is-ai" class="mt"></div>
      <div class="grid g-21 mt" style="align-items:start">
        <section class="panel fin-nw" id="is-t"></section>
        <div class="stack">${V.ui.panel({ title: 'Stock value by category', sub: 'At last purchase rate', body: '<div id="is-c"></div>' })}
        ${V.ui.panel({ title: 'Expiry watch', sub: 'First-expiry-first-out · next 60 days', flush: true, body: `<div class="list fin-scroll" style="max-height:300px">${V.sortBy(exp, (i) => i.exp).map((i) => { const d = daysTo(i.exp); return `<div class="li"><span class="ico ${d < 0 ? 'bad' : 'warn'}">${V.icon(i.cat === 'Medical' ? 'heart' : 'flask', 15)}</span><div class="t"><b class="ellip">${V.esc(i.name)}</b><small class="ellip">${i.stock} ${i.unit} · ${d < 0 ? 'expired ' + V.fmt.date(i.exp, 'short') : 'expires ' + V.fmt.date(i.exp, 'short')}${F.tag(i.schoolId)}</small></div>${V.ui.btn(d < 0 ? 'Quarantine' : 'Issue first', { kind: d < 0 ? 'soft' : 'ghost', size: 'xs', act: d < 0 ? 'is-qt' : 'is-ff', id: i.id })}</div>`; }).join('') || V.ui.empty('Nothing expiring in 60 days', 'check-circle')}</div>` })}</div>
      </div>
      ${V.ui.panel({ cls: 'mt', title: 'Store automations', sub: 'Runs on schedule — toggle or run any rule now', flush: true, body: '<div id="is-au"></div>' })}`;
    const ins = [];
    if (lows.length) ins.push({ tone: 'warn', text: `**${V.plural(lows.length, 'item')}** ${lows.length === 1 ? 'is' : 'are'} at or below reorder level${V.isGroup() ? ` across ${new Set(lows.map((i) => i.schoolId)).size} campuses` : ''}. I can draft one PO per vendor for 2× reorder quantity — orders up to ₹25,000 are auto-approved, the rest go to you.`, action: { label: 'Draft POs', icon: 'file', run: () => { const out = draftLowPOs(lows); setTimeout(refreshInv, 1200); return out.length ? `${out.length} POs drafted · ${out.filter((p) => p.st === 'Approved').length} auto-approved, ${out.filter((p) => p.st === 'Pending approval').length} waiting for you` : 'POs already exist for these items'; } }, secondary: { label: 'Show them', run: () => { const t = pg.body.querySelector('#is-t')._api; if (t) t.setFilter('st', 'Below reorder'); } } });
    if (exp.length) ins.push({ tone: 'bad', text: `**${V.plural(exp.length, 'batch', 'batches')}** of ${[...new Set(exp.map((i) => i.cat === 'Medical' ? 'medicines' : 'lab chemicals'))].join(' and ')} expire within 60 days${exp.some((i) => daysTo(i.exp) < 0) ? ' — some already have' : ''}. Issue them first (FEFO) and quarantine the expired ones for disposal.`, action: { label: 'Apply FEFO & quarantine', icon: 'shield-check', run: () => { const gone = exp.filter((i) => daysTo(i.exp) < 0); gone.forEach((i) => { move(i, -Math.min(i.stock, Math.ceil(i.stock * 0.3)), 'Quarantined — expired batch'); i.stock -= Math.min(i.stock, Math.ceil(i.stock * 0.3)); i.exp = V.iso(V.addDays(V.today, 200)); }); V.save(); V.log(`FEFO flag set on ${exp.length} batches; ${gone.length} expired batches quarantined`, { module: 'inventory' }); setTimeout(refreshInv, 1200); return `${exp.length} batches flagged for first issue · ${gone.length} quarantined`; } } });
    if (slow.length && V.isGroup()) { const it = slow[0]; const other = V.schools().find((sc) => sc.id !== it.schoolId && items.some((x) => x.schoolId === sc.id && x.name === it.name && low(x))); if (other) ins.push({ tone: 'info', text: `**${it.name}** hasn’t moved at ${V.schoolOf(it.schoolId).short} for ${V.daysBetween(it.last, V.today)} days (${it.stock} ${it.unit}), while **${other.short}** is below reorder. An inter-campus transfer saves a purchase.`, action: { label: 'Transfer stock', icon: 'refresh', run: () => { const to = items.find((x) => x.schoolId === other.id && x.name === it.name); const q = Math.min(it.stock - it.reorder, to.reorder * 2 - to.stock); if (q <= 0) return 'Nothing spare to transfer'; it.stock -= q; to.stock += q; move(it, -q, `Transferred to ${other.short}`); move(to, q, `Transferred from ${V.schoolOf(it.schoolId).short}`); V.save(); V.log(`Inter-campus transfer: ${q} ${it.unit} ${it.name} ${V.schoolOf(it.schoolId).short} → ${other.short}`, { module: 'inventory' }); setTimeout(refreshInv, 1200); return `${q} ${it.unit} moved to ${other.short}`; } } }); }
    if (!ins.length) ins.push({ tone: 'good', text: 'Every item is above its reorder level and nothing is close to expiry.' });
    V.ai.strip(pg.body.querySelector('#is-ai'), ins.slice(0, 3));
    V.chart.hbar(pg.body.querySelector('#is-c'), { fmt: 'inrc', items: V.sortBy(Object.keys(byCat), (c) => -V.sum(byCat[c], (i) => i.stock * i.rate)).map((c, k) => ({ label: c, sub: `${byCat[c].length} items · ${byCat[c].filter(low).length} low`, value: V.sum(byCat[c], (i) => i.stock * i.rate), color: V.chart.color(k) })) });
    const t = V.ui.table(pg.body.querySelector('#is-t'), {
      rows: V.sortBy(items, (i) => (low(i) ? 0 : 1) * 1e6 + i.stock / (i.reorder || 1)), pageSize: 12, search: 'Search item, code, store…', searchKeys: ['name', 'code', 'loc'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'cat', label: 'All categories', options: CATS }, { key: 'st', label: 'Any status', options: ['Below reorder', 'Expiring', 'Slow-moving', 'OK'], test: (i, v) => (v === 'Below reorder' ? low(i) : v === 'Expiring' ? i.exp && daysTo(i.exp) <= 60 : v === 'Slow-moving' ? V.daysBetween(i.last, V.today) > 90 : !low(i)) }],
      columns: [
        { key: 'name', label: 'Item', sort: true, render: (i) => `<div class="ellip" style="max-width:230px;font-weight:560">${V.esc(i.name)}</div><div class="fin-sub">${i.code}${F.tag(i.schoolId)}</div>` },
        { key: 'stock', label: 'Stock', sort: (i) => i.stock / (i.reorder || 1), render: (i) => `<div class="row gap-s">${V.ui.progress(Math.min(1, i.stock / (i.reorder * 2 || 1)), { tone: low(i) ? 'bad' : i.stock < i.reorder * 1.3 ? 'warn' : 'good', w: 56 })}<b class="num">${i.stock}</b><span class="fin-sub">${i.unit}</span></div><div class="fin-sub">reorder at ${i.reorder}${i.exp && daysTo(i.exp) <= 60 ? ` · <span style="color:var(--bad)">${daysTo(i.exp) < 0 ? 'expired' : 'exp. ' + V.fmt.date(i.exp, 'short')}</span>` : ''}</div>` },
        { key: 'last', label: 'Store · last issue', sort: true, render: (i) => `<span class="ink2">${V.esc(i.loc)}</span><div class="fin-sub">issued ${V.fmt.date(i.last, 'short')}${V.daysBetween(i.last, V.today) > 90 ? ' · slow-moving' : ''}</div>` },
        { key: 'x', label: '', w0: true, render: () => `<div class="row gap-s">${V.ui.btn('Issue', { kind: 'soft', size: 'xs', icon: 'upload', attrs: 'data-ract="iss"' })}${V.ui.btn('Receive', { kind: 'ghost', size: 'xs', icon: 'download', attrs: 'data-ract="rcv"' })}</div>` },
      ],
      actions: { iss: (i) => issueForm(i), rcv: (i) => receiveForm(i) },
      onRow: (i) => itemDrawer(i),
    });
    pg.body.querySelector('#is-t')._api = t;
    V.bind(pg.body, {
      'is-qt': (b) => { const i = V.db.get('items', b.dataset.id); const q = i.stock; move(i, -q, 'Quarantined — expired batch, sent for disposal'); i.stock = 0; i.exp = V.iso(V.addDays(V.today, 300)); V.save(); V.log(`Quarantined ${q} ${i.unit} of expired ${i.name} for disposal`, { module: 'inventory', schoolId: i.schoolId }); V.toast(`**${q} ${i.unit}** of ${i.name} quarantined — disposal note sent to the ${i.cat === 'Medical' ? 'infirmary' : 'lab'} in-charge`, { tone: 'good', action: low(i) ? { label: 'Draft PO', run: () => { draftLowPOs([i]); refreshInv(); } } : null }); refreshInv(); },
      'is-ff': (b) => { const i = V.db.get('items', b.dataset.id); i.fefo = 1; V.save(); V.log(`FEFO flag set on ${i.name} (expires ${V.fmt.date(i.exp)})`, { module: 'inventory', schoolId: i.schoolId }); V.toast(`**${i.name}** will be issued first until ${V.fmt.date(i.exp, 'short')}`, { tone: 'good' }); },
    });
    F.auto(pg.body.querySelector('#is-au'), 'invAuto', [
      { id: 'po', name: 'Auto-draft POs at reorder level', when: 'Daily, 6 am · one PO per usual vendor, 2× reorder quantity', last: V.at(6, 0), eff: 'no new items crossed reorder overnight', icon: 'file', run: () => { const out = draftLowPOs(V.db.scope('items', low)); setTimeout(refreshInv, 900); return out.length ? `${out.length} POs drafted · ${V.fmt.inrc(V.sum(out, (p) => p.amt))}` : 'every low item already has an open PO'; } },
      { id: 'amc', name: 'AMC & warranty alerts', when: 'Weekly, Monday · 60 / 30 / 7 days before expiry to the estate office', last: Date.now() - 5 * 864e5, eff: 'estate office alerted for expiring AMCs', icon: 'calendar', run: () => { const n = V.db.scope('assets', (a) => a.amc && daysTo(a.amc) <= 60).length; if (n) V.notify({ title: `${n} AMCs end within 60 days`, text: 'Renew from Inventory › Assets', tone: 'warn', icon: 'calendar', href: 'inventory/assets' }); return `${n} AMCs flagged to the estate office`; } },
      { id: 'fefo', name: 'FEFO expiry watch', when: 'Daily, 7 am · lab chemicals and medicines expiring in 60 days', last: V.at(7, 0), eff: 'lab and infirmary in-charges notified', icon: 'clock', run: () => `${V.db.scope('items', (i) => i.exp && daysTo(i.exp) <= 60).length} batches flagged for first issue` },
      { id: 'val', name: 'Month-end stock valuation', when: 'Last day of month · weighted-average rate, posted to accounts', last: new Date(V.today.getFullYear(), V.today.getMonth(), 0, 21).getTime(), eff: 'November valuation sent to accounts', icon: 'layers', run: () => `Stock valued at ${V.fmt.inrc(V.sum(V.db.scope('items'), (i) => i.stock * i.rate))} — sent to accounts` },
    ], 'inventory');
    if (query.st === 'low') t.setFilter('st', 'Below reorder');
    if (query.st === 'exp') t.setFilter('st', 'Expiring');
  }

  /* --------------------------------------------------------------- purchase */
  function indentForm() {
    V.ui.form({
      title: 'New indent', sub: 'A department’s request to the store — becomes an RFQ or PO', voiceSample: 'item football, quantity 30, department sports, priority high, needed by 15 January',
      values: { prio: 'Normal', need: V.iso(V.addDays(V.today, 14)) },
      fields: [
        { key: 'item', label: 'Item', required: true, aliases: ['item'] },
        { key: 'qty', label: 'Quantity', type: 'number', required: true, aliases: ['quantity', 'qty'] },
        { key: 'dept', label: 'Department', type: 'select', options: ['Science dept.', 'Sports dept.', 'Primary wing', 'Exam cell', 'ICT lab', 'Infirmary', 'Library', 'Estate office', 'Hostel'], aliases: ['department', 'dept'] },
        { key: 'prio', label: 'Priority', type: 'select', options: ['High', 'Normal', 'Low'], aliases: ['priority'] },
        { key: 'need', label: 'Needed by', type: 'date', aliases: ['needed by', 'by'] },
      ],
      submitLabel: 'Raise indent', submitIcon: 'send',
      onSubmit: (v) => { const sid = V.activeSchoolId(); const sc = V.schoolOf(sid); const d = V.db.add('indents', { schoolId: sid, no: `${sc.code}/IND/${yy()}/${200 + V.db.all('indents').length}`, item: v.item, qty: Math.round(+v.qty || 1), dept: v.dept || 'Estate office', by: V.role().name, prio: v.prio, need: v.need, at: Date.now(), st: 'Open' }); V.log(`Indent ${d.no} raised: ${d.qty} × ${d.item} for ${d.dept}`, { module: 'inventory', schoolId: sid }); V.toast(`Indent **${d.no}** raised`, { tone: 'good' }); refreshInv(); },
    });
  }
  const qScore = (q, qs) => { const minP = Math.min(...qs.map((x) => x.price)); const minD = Math.min(...qs.map((x) => x.days)); const v = vOf(q.vid); return Math.round((minP / q.price) * 50 + (minD / q.days) * 20 + (v.rating / 5) * 20 + Math.min(1, q.warranty / 12) * 10); };
  function poDrawer(p) {
    const v = vOf(p.vid); const sc = V.schoolOf(p.schoolId);
    V.ui.drawer({
      title: `Purchase order ${V.esc(p.no)}`, sub: `${V.esc(v.name)} · ${V.esc(sc.short)} · raised ${V.fmt.date(p.at, 'short')}`,
      body: `${V.ui.kv([['Status', V.ui.badge(p.st, p.st === 'Received' ? 'good' : p.st === 'Pending approval' ? 'warn' : p.st === 'Rejected' ? 'bad' : 'info')], ['Vendor', `${V.esc(v.name)} · ${V.esc(v.city || '')} · ${v.terms}${v.msme ? ' · MSME' : ''}`], ['Expected delivery', V.fmt.date(p.due, 'day')], ['Amount', `<b>${V.fmt.inr(p.amt)}</b> + GST`], p.grn ? ['GRN', `${V.fmt.dt(p.grn.at)} · ${V.esc(p.grn.by)}${p.grn.note ? ' · ' + V.esc(p.grn.note) : ''}`] : null, p.note ? ['Note', V.esc(p.note)] : null])}
        <div class="twrap mt"><table class="tbl"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${p.lines.map((l) => `<tr><td>${V.esc(l.n)}</td><td class="r num">${l.q}</td><td class="r num">${V.fmt.inr(l.rate)}</td><td class="r num">${V.fmt.inr(Math.round(l.q * l.rate))}</td></tr>`).join('')}</tbody></table></div>`,
      actions: [{ label: 'Print PO', kind: 'soft', icon: 'printer', keepOpen: true, onClick: () => V.ui.print(`PO ${p.no}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p>Purchase order ${V.esc(p.no)} · ${V.fmt.date(p.at)}</p><p><b>To:</b> ${V.esc(v.name)}, ${V.esc(v.city || '')} · GSTIN ${V.esc(v.gstin || '')}</p><table><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${p.lines.map((l) => `<tr><td>${V.esc(l.n)}</td><td>${l.q}</td><td>${V.fmt.inr(l.rate)}</td><td>${V.fmt.inr(Math.round(l.q * l.rate))}</td></tr>`).join('')}<tr><td colspan="3"><b>Total (excl. GST)</b></td><td><b>${V.fmt.inr(p.amt)}</b></td></tr></table><p>Delivery by ${V.fmt.date(p.due)} · Payment terms: ${V.esc(v.terms)}</p><p style="margin-top:40px">Authorised signatory</p>`) }, ...poActs(p).map((a) => ({ label: a.label, icon: a.icon, onClick: a.run }))],
    });
  }
  function poActs(p) {
    if (p.st === 'Pending approval') return [{ label: 'Approve', icon: 'check', run: () => { if (p.apv) V.decideApproval(p.apv, 'Approved'); p.st = 'Approved'; V.save(); if (!p.apv) V.log(`Approved PO ${p.no}`, { module: 'inventory', schoolId: p.schoolId }); V.toast(`PO **${p.no}** approved`, { tone: 'good' }); refreshInv(); } }];
    if (p.st === 'Approved' || p.st === 'Draft') return [{ label: 'Send to vendor', icon: 'send', run: () => { p.st = 'Sent'; p.sent = Date.now(); V.save(); V.log(`PO ${p.no} e-mailed to ${vOf(p.vid).name}`, { module: 'inventory', schoolId: p.schoolId }); V.toast(`PO sent to **${vOf(p.vid).name}**`, { tone: 'good' }); refreshInv(); } }];
    if (p.st === 'Sent' || p.st === 'Partially received') return [{ label: 'Record GRN', icon: 'check', run: () => grnForm(p) }];
    return [];
  }
  function grnForm(p) {
    V.ui.form({
      title: `Goods received — ${p.no}`, sub: `${vOf(p.vid).name} · ${p.lines.map((l) => `${l.q} × ${l.n}`).join(', ')}`, voiceSample: 'received all, quality OK, note delivered by Ramesh, invoice 4471',
      values: { all: 'All items received', ok: true },
      fields: [{ key: 'all', label: 'Quantity', type: 'select', options: ['All items received', 'Part delivery'], aliases: ['received', 'quantity'] }, { key: 'ok', label: 'Quality checked and accepted', type: 'checkbox', aliases: ['quality'] }, { key: 'invoice', label: 'Vendor invoice no.', aliases: ['invoice', 'bill'] }, { key: 'note', label: 'Note', type: 'textarea', aliases: ['note', 'notes'] }],
      submitLabel: 'Record GRN', submitIcon: 'check',
      onSubmit: (v) => {
        const part = /Part/.test(v.all);
        p.lines.forEach((l) => { const it = l.item && V.db.get('items', l.item); if (!it) return; const q = part ? Math.ceil(l.q / 2) : l.q; it.stock += q; move(it, q, `GRN ${p.no}`); });
        p.st = part ? 'Partially received' : 'Received'; p.grn = { at: Date.now(), by: V.role().name, ok: !!v.ok, note: [v.invoice ? `inv ${v.invoice}` : '', v.note || ''].filter(Boolean).join(' · ') }; V.save();
        V.log(`GRN recorded for ${p.no} (${part ? 'part delivery' : 'complete'})${v.ok ? '' : ' — quality issue noted'}`, { module: 'inventory', schoolId: p.schoolId });
        V.toast(`GRN recorded — stock updated${part ? ', balance still due' : ''}`, { tone: 'good' }); refreshInv();
      },
    });
  }
  let rfqAll = false;
  function purchase({ pg, pend }) {
    const pos = V.db.scope('pos'); const ind = V.db.scope('indents', (i) => i.st === 'Open' || i.st === 'RFQ sent'); const rfqs = V.db.scope('rfqs', (q) => q.st === 'Open');
    const late = pos.filter((p) => p.st === 'Sent' && daysTo(p.due) < 0);
    const fy = pos.filter((p) => ['Received', 'Partially received', 'Sent', 'Approved'].includes(p.st));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Open indents', value: ind.length, sub: `${ind.filter((i) => i.prio === 'High').length} high priority`, icon: 'inbox' },
        { label: 'Awaiting your approval', value: V.sum(pend, (p) => p.amt), fmt: 'inrc', sub: `${V.plural(pend.length, 'PO')} above ₹25,000`, tone: pend.length ? 'bad' : 'good', icon: 'check-circle' },
        { label: 'In transit', value: pos.filter((p) => p.st === 'Sent' || p.st === 'Partially received').length, sub: `${late.length} overdue`, tone: late.length ? 'bad' : 'good', icon: 'bus' },
        { label: 'Committed spend', value: V.sum(fy, (p) => p.amt), fmt: 'inrc', sub: 'approved, sent & received POs', icon: 'wallet' },
      ])}
      <div id="ip-ai" class="mt"></div>
      ${rfqs.length ? V.ui.panel({ cls: 'mt', title: 'Quotation comparison', sub: 'Three quotes per RFQ · AI weighs price 50%, delivery 20%, vendor rating 20%, warranty 10%', body: '<div id="ip-q"></div>' }) : ''}
      <div class="grid g-21 mt" style="align-items:start">
        <section class="panel fin-nw" id="ip-t"></section>
        ${V.ui.panel({ title: 'Indents', sub: 'Department requests', right: V.ui.btn('New', { kind: 'soft', size: 'sm', icon: 'plus', act: 'ip-new' }), flush: true, body: `<div class="list fin-scroll" style="max-height:640px">${ind.map((i) => `<div class="li"><span class="ico ${i.prio === 'High' ? 'bad' : i.prio === 'Normal' ? 'info' : ''}">${V.icon('clipboard-check', 15)}</span><div class="t"><b class="ellip">${i.qty} × ${V.esc(i.item)}</b><small class="ellip">${V.esc(i.dept)} · need by ${V.fmt.date(i.need, 'short')}${F.tag(i.schoolId)} · ${i.st}</small></div>${V.ui.btn('Raise PO', { kind: 'soft', size: 'xs', icon: 'file', act: 'ip-po', id: i.id })}</div>`).join('') || V.ui.empty('No open indents', 'check-circle')}</div>` })}
      </div>`;
    const ins = [];
    if (pend.length) ins.push({ tone: 'warn', text: `**${V.plural(pend.length, 'purchase order')}** worth **${V.fmt.inrc(V.sum(pend, (p) => p.amt))}** wait for you. ${pend.filter((p) => p.apv && /quotes compared|AI-drafted/.test((V.db.get('approvals', p.apv) || {}).detail || '')).length || pend.length} have three quotes or come from reorder levels and are within the annual budget head.`, action: { label: 'Approve the in-budget ones', icon: 'check', run: () => { const ok = pend.filter((p) => p.amt <= 200000); ok.forEach((p) => { if (p.apv) V.decideApproval(p.apv, 'Approved'); p.st = 'Approved'; }); V.save(); setTimeout(refreshInv, 1200); return `${ok.length} POs approved${pend.length - ok.length ? ` · ${pend.length - ok.length} above ₹2 lakh left for the purchase committee` : ''}`; } } });
    if (late.length) ins.push({ tone: 'bad', text: `**${V.plural(late.length, 'PO')}** ${late.length === 1 ? 'is' : 'are'} past the delivery date — ${late.map((p) => vOf(p.vid).name).slice(0, 2).join(', ')}. A reminder with the PO attached usually lands delivery within 2 days.`, action: { label: 'Chase vendors', icon: 'send', run: () => { late.forEach((p) => { p.chased = Date.now(); }); V.save(); V.log(`Delivery reminders sent for ${late.length} overdue POs`, { module: 'inventory' }); return `${late.length} vendors reminded by e-mail and WhatsApp`; } } });
    const lows = V.db.scope('items', low).filter((i) => !pos.some((p) => ['Pending approval', 'Approved', 'Sent', 'Partially received'].includes(p.st) && p.lines.some((l) => l.item === i.id)));
    if (lows.length) ins.push({ tone: 'info', text: `**${V.plural(lows.length, 'item')}** below reorder have no PO yet. I’ll group them by usual vendor and price them at the last purchase rate.`, action: { label: 'Draft POs', icon: 'file', run: () => { const out = draftLowPOs(lows); setTimeout(refreshInv, 1200); return `${out.length} POs drafted`; } } });
    V.ai.strip(pg.body.querySelector('#ip-ai'), ins.length ? ins.slice(0, 3) : [{ tone: 'good', text: 'Purchasing is clear — no approvals waiting, nothing overdue.' }]);
    // RFQs
    const qEl = pg.body.querySelector('#ip-q');
    const showR = rfqAll ? rfqs : rfqs.slice(0, 2);
    if (qEl) qEl.innerHTML = showR.map((q) => { const sc = q.q.map((x) => qScore(x, q.q)); const wi = sc.indexOf(Math.max(...sc)); const cheap = q.q.reduce((a, b, i) => (b.price < q.q[a].price ? i : a), 0); return `<div class="inv-rfq"><div class="row between" style="margin-bottom:10px"><div><b style="font-size:14px">${V.esc(q.title)}</b><div class="fin-sub">${V.esc(q.no)}${F.tag(q.schoolId)} · needed by ${V.fmt.date(q.need, 'short')}</div></div>${V.ui.btn(`Award to ${vOf(q.q[wi].vid).name}`, { kind: 'primary', size: 'sm', icon: 'check', act: 'ip-aw', id: q.id, attrs: `data-w="${wi}"` })}</div><div class="inv-q">${q.q.map((x, i) => { const v = vOf(x.vid); return `<div class="${i === wi ? 'win' : ''}">${i === wi ? V.ui.badge('AI pick · ' + sc[i], 'brand', { dot: false }) : V.ui.badge('Score ' + sc[i], 'neutral', { dot: false })}<b>${V.esc(v.name)}</b><div class="p">${V.fmt.inr(x.price)}</div><small>${x.days} days delivery${x.warranty ? ` · ${x.warranty}-month warranty` : ''}</small><small>${stars(v.rating)} ${v.rating.toFixed(1)} · ${Math.round(v.onTime * 100)}% on time${v.msme ? ' · MSME' : ''}</small></div>`; }).join('')}</div><p class="fin-sub mt-s">${wi === cheap ? `${vOf(q.q[wi].vid).name} is both the lowest quote and the best overall.` : `${vOf(q.q[wi].vid).name} costs ${V.fmt.inr(q.q[wi].price - q.q[cheap].price)} more than the lowest quote but delivers ${q.q[cheap].days - q.q[wi].days > 0 ? V.plural(q.q[cheap].days - q.q[wi].days, 'day') + ' sooner' : 'on time more often'} with a better track record.`}</p></div>`; }).join('') + (rfqs.length > 2 ? `<div class="row" style="justify-content:center;margin-top:14px">${V.ui.btn(rfqAll ? 'Show fewer' : `Show ${rfqs.length - 2} more RFQs`, { kind: 'ghost', size: 'sm', icon: rfqAll ? 'chevron-up' : 'chevron-down', act: 'ip-rall' })}</div>` : '');
    V.ui.table(pg.body.querySelector('#ip-t'), {
      rows: pos, pageSize: 10, search: 'Search PO no., vendor, item…', searchKeys: ['no', 'vname', 'items'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'st', label: 'Any status', options: PO_STAGES.concat('Rejected') }],
      columns: [
        { key: 'no', label: 'PO', sort: (p) => p.at, render: (p) => `<b style="font-weight:560">${V.esc(p.no)}</b><div class="fin-sub">${V.fmt.date(p.at, 'short')}${F.tag(p.schoolId)}</div>` },
        { key: 'vid', label: 'Vendor & items', render: (p) => `<div class="ellip" style="max-width:220px;font-weight:540">${V.esc(vOf(p.vid).name)}</div><div class="fin-sub ellip" style="max-width:220px">${V.esc(p.lines.map((l) => l.n).join(', '))}</div>` },
        { key: 'amt', label: 'Amount', align: 'r', sort: true, render: (p) => `<b class="num">${V.fmt.inr(p.amt)}</b>` },
        { key: 'st', label: 'Status', render: (p) => `${V.ui.badge(p.st, p.st === 'Received' ? 'good' : p.st === 'Pending approval' ? 'warn' : p.st === 'Rejected' ? 'bad' : 'info')}<div class="fin-sub">${p.st === 'Sent' ? (daysTo(p.due) < 0 ? `<span style="color:var(--bad)">${-daysTo(p.due)} days late</span>` : `due ${V.fmt.date(p.due, 'short')}`) : p.grn ? 'GRN ' + V.fmt.date(p.grn.at, 'short') : ''}</div>` },
        { key: 'x', label: '', w0: true, render: (p) => { const a = poActs(p)[0]; return a ? V.ui.btn(a.label, { kind: 'soft', size: 'xs', icon: a.icon, attrs: 'data-ract="go"' }) : ''; } },
      ],
      actions: { go: (p) => { const a = poActs(p)[0]; if (a) a.run(); } },
      onRow: (p) => poDrawer(p),
    });
    V.bind(pg.body, {
      'ip-new': indentForm,
      'ip-rall': () => { rfqAll = !rfqAll; refreshInv(); },
      'ip-po': (b) => { const i = V.db.get('indents', b.dataset.id); const it = V.db.all('items').find((x) => x.schoolId === i.schoolId && x.name.toLowerCase() === i.item.toLowerCase()); const vid = it ? it.vid : (vendors().find((v) => new RegExp(i.dept.split(' ')[0], 'i').test(v.cat)) || vendors()[0]).id; const p = raisePO({ sid: i.schoolId, vid, lines: [{ n: i.item, q: i.qty, rate: it ? it.rate : 500, item: it ? it.id : null }], src: `From indent ${i.no}` }); i.st = 'PO raised'; i.po = p.id; V.save(); V.toast(`PO **${p.no}** raised on ${vOf(vid).name} — ${p.st === 'Approved' ? 'auto-approved' : 'sent for your approval'}`, { tone: 'good' }); refreshInv(); },
      'ip-aw': (b) => { const q = V.db.get('rfqs', b.dataset.id); const x = q.q[+b.dataset.w]; const p = raisePO({ sid: q.schoolId, vid: x.vid, lines: [{ n: q.title, q: 1, rate: x.price }], src: '3 quotes compared — AI recommendation' }); q.st = 'Awarded'; q.win = x.vid; V.save(); V.toast(`Awarded to **${vOf(x.vid).name}** — PO ${p.no} ${p.st === 'Approved' ? 'approved' : 'sent for approval'}`, { tone: 'good' }); refreshInv(); },
    });
  }

  /* ----------------------------------------------------------------- assets */
  function amcForm(a) {
    const v0 = vOf(a.amcV || 'v12');
    V.ui.form({
      title: `Renew AMC — ${a.name}`, sub: `${a.tag} · ${a.loc}${a.amc ? ` · current AMC ${daysTo(a.amc) < 0 ? 'lapsed' : 'ends'} ${V.fmt.date(a.amc, 'short')}` : ''}`, voiceSample: `renew AMC with ${v0.name} till 31 March 2028 for 48,000`,
      values: { vendor: v0.name, till: V.iso(V.addDays(V.parseISO(a.amc && daysTo(a.amc) > 0 ? a.amc : V.iso(V.today)), 365)), fee: Math.round((a.amcFee || 8000) * 1.06 / 100) * 100 },
      fields: [{ key: 'vendor', label: 'AMC vendor', type: 'select', options: vendors().map((x) => x.name), required: true, aliases: ['with', 'vendor'] }, { key: 'till', label: 'Valid till', type: 'date', required: true, aliases: ['till', 'until', 'up to'] }, { key: 'fee', label: 'Annual fee (₹)', type: 'number', required: true, aliases: ['for', 'fee', 'amount'] }, { key: 'scope', label: 'Scope', type: 'select', options: ['Comprehensive (parts + labour)', 'Non-comprehensive (labour only)'], aliases: ['scope', 'type'] }],
      submitLabel: 'Renew', submitIcon: 'check',
      onSubmit: (v) => { const vv = vByName(v.vendor) || v0; a.amc = v.till; a.amcV = vv.id; a.amcFee = Math.round(+v.fee || 0); V.save(); V.log(`AMC renewed for ${a.name} (${a.tag}) with ${vv.name} till ${V.fmt.date(v.till)} — ${V.fmt.inr(a.amcFee)}`, { module: 'inventory', schoolId: a.schoolId }); V.toast(`AMC renewed till **${V.fmt.date(v.till, 'short')}**`, { tone: 'good' }); refreshInv(); },
    });
  }
  function assetDrawer(a) {
    const yrs = []; const y0 = V.parseISO(a.bought).getFullYear(); let val = a.cost;
    for (let y = y0; y <= V.today.getFullYear() + 2 && yrs.length < 10; y++) { yrs.push({ y, v: Math.round(val) }); val *= 1 - a.rate; }
    V.ui.drawer({
      title: V.esc(a.name), sub: `${a.tag} · ${V.esc(a.loc)}${F.tag(a.schoolId)}`,
      body: `${V.ui.kv([['Purchased', `${V.fmt.date(a.bought)} · ${V.fmt.inr(a.cost)}`], ['Written-down value', `<b>${V.fmt.inr(wdv(a))}</b> · WDV @ ${Math.round(a.rate * 100)}% a year`], ['Warranty', `${V.fmt.date(a.warranty)} ${daysTo(a.warranty) < 0 ? V.ui.badge('Expired', 'neutral') : V.ui.badge('Active', 'good')}`], ['AMC', a.amc ? `${V.esc(vOf(a.amcV).name)} · till ${V.fmt.date(a.amc)} · ${V.fmt.inr(a.amcFee)}/yr` : 'None'], ['Condition', V.ui.badge(a.cond, a.cond === 'Good' ? 'good' : a.cond === 'Fair' ? 'info' : 'bad')]])}<div class="fin-h4">Depreciation schedule (WDV)</div><div class="chart" data-dep></div>`,
      actions: [{ label: 'Report a fault', kind: 'soft', icon: 'wrench', onClick: () => { a.cond = 'Needs repair'; V.save(); V.log(`Fault reported on ${a.name} (${a.tag})`, { module: 'inventory', schoolId: a.schoolId }); V.toast(`Fault logged — ${a.amc && daysTo(a.amc) > 0 ? `AMC ticket raised with ${vOf(a.amcV).name}` : 'estate office notified'}`, { tone: 'warn' }); refreshInv(); } }, { label: a.amcV || a.amc ? 'Renew AMC' : 'Add AMC', icon: 'refresh', onClick: () => amcForm(a) }],
      onOpen: (api) => V.chart.bar(api.el.querySelector('[data-dep]'), { labels: yrs.map((x) => String(x.y)), fmt: 'inrc', height: 180, series: [{ name: 'Opening WDV', values: yrs.map((x) => x.v), colors: yrs.map((x) => (x.y > V.today.getFullYear() ? 'var(--q2)' : 'var(--s1)')) }] }),
    });
  }
  function assets({ pg }) {
    const all = V.db.scope('assets');
    const exp = all.filter((a) => a.amc && daysTo(a.amc) <= 60);
    const wexp = all.filter((a) => !a.amc && daysTo(a.warranty) >= 0 && daysTo(a.warranty) <= 60);
    const bad = all.filter((a) => a.cond === 'Needs repair' || a.cond === 'Out of order');
    const old = all.filter((a) => a.cat === 'Computers' && V.daysBetween(a.bought, V.today) > 5 * 365);
    const byCat = V.groupBy(all, (a) => a.cat);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Gross block', value: V.sum(all, (a) => a.cost), fmt: 'inrc', sub: `${all.length} tagged assets`, icon: 'layers' },
        { label: 'Written-down value', value: V.sum(all, (a) => wdv(a)), fmt: 'inrc', sub: 'WDV method, Income-tax rates', icon: 'trending-down' },
        { label: 'AMC / warranty ending', value: exp.length + wexp.length, sub: 'within 60 days or lapsed', tone: exp.length ? 'bad' : 'good', icon: 'calendar' },
        { label: 'Needs repair', value: bad.length, sub: `${bad.filter((a) => a.cond === 'Out of order').length} out of order`, tone: bad.length ? 'bad' : 'good', icon: 'wrench' },
      ])}
      <div id="ia-ai" class="mt"></div>
      <div class="grid g2 mt" style="align-items:start">
        ${V.ui.panel({ title: 'Value by asset class', sub: 'Bar = cost · written-down value below each class', body: '<div id="ia-c"></div>' })}
        ${V.ui.panel({ title: 'AMC renewal calendar', sub: 'Next 90 days and lapsed contracts', flush: true, body: `<div class="list fin-scroll" style="max-height:420px">${V.sortBy(all.filter((a) => a.amc && daysTo(a.amc) <= 90), (a) => a.amc).map((a) => { const d = daysTo(a.amc); return `<div class="li"><span class="ico ${d < 0 ? 'bad' : d <= 30 ? 'warn' : 'info'}">${V.icon('calendar', 15)}</span><div class="t"><b class="ellip">${V.esc(a.name)}</b><small class="ellip">${V.esc(vOf(a.amcV).name)} · ${V.fmt.inr(a.amcFee)}/yr · ${V.esc(a.loc)}${F.tag(a.schoolId)}</small></div>${V.ui.badge(d < 0 ? `Lapsed ${-d}d` : d === 0 ? 'Today' : `${d} days`, d < 0 ? 'bad' : d <= 30 ? 'warn' : 'neutral', { dot: false })}${V.ui.btn('Renew', { kind: 'soft', size: 'xs', act: 'ia-amc', id: a.id })}</div>`; }).join('') || V.ui.empty('No AMC due in 90 days', 'check-circle')}</div>` })}
      </div>
      <section class="panel mt fin-nw" id="ia-t"></section>`;
    const ins = [];
    if (exp.length) ins.push({ tone: 'warn', text: `**${V.plural(exp.length, 'AMC')}** ${exp.some((a) => daysTo(a.amc) < 0) ? 'have lapsed or ' : ''}end within 60 days — ${[...new Set(exp.map((a) => a.cat))].join(', ').toLowerCase()} — worth **${V.fmt.inr(V.sum(exp, (a) => a.amcFee))}** a year. Renewing before expiry keeps the 6% loyalty rate and avoids a re-inspection charge.`, action: { label: 'Renew all with current vendors', icon: 'refresh', run: () => { exp.forEach((a) => { a.amc = V.iso(V.addDays(V.parseISO(daysTo(a.amc) > 0 ? a.amc : V.iso(V.today)), 365)); a.amcFee = Math.round(a.amcFee * 1.06 / 100) * 100; }); V.save(); V.log(`Renewed ${exp.length} AMCs for one year`, { module: 'inventory' }); setTimeout(refreshInv, 1200); return `${exp.length} AMCs renewed for 12 months · ${V.fmt.inr(V.sum(exp, (a) => a.amcFee))}`; } } });
    if (bad.length) ins.push({ tone: 'bad', text: `**${V.plural(bad.length, 'asset')}** need repair — ${bad.filter((a) => a.amc && daysTo(a.amc) > 0).length} are under AMC (free visit), ${bad.filter((a) => daysTo(a.warranty) >= 0).length} under warranty.`, action: { label: 'Raise service tickets', icon: 'wrench', run: () => { const n = bad.filter((a) => (a.amc && daysTo(a.amc) > 0) || daysTo(a.warranty) >= 0).length; V.log(`Service tickets raised for ${bad.length} assets (${n} under AMC/warranty)`, { module: 'inventory' }); return `${bad.length} tickets raised — ${n} at no cost`; } } });
    if (old.length) ins.push({ tone: 'info', text: `**${V.plural(old.length, 'computer')}** are over 5 years old with a WDV of just ${V.fmt.inrc(V.sum(old, (a) => wdv(a)))}. Replacing them in next year’s budget costs about **${V.fmt.inrc(old.length * 60000)}**.`, action: { label: 'Add to budget proposal', icon: 'file', run: () => { V.log(`Added ${old.length} computer replacements to next year’s capital budget`, { module: 'inventory' }); return 'Added to the capital budget draft'; } } });
    V.ai.strip(pg.body.querySelector('#ia-ai'), ins.slice(0, 3));
    V.chart.hbar(pg.body.querySelector('#ia-c'), { fmt: 'inrc', items: V.sortBy(Object.keys(byCat), (c) => -V.sum(byCat[c], (a) => a.cost)).map((c, k) => ({ label: c, sub: `${byCat[c].length} · WDV ${V.fmt.inrc(V.sum(byCat[c], (a) => wdv(a)))}`, value: V.sum(byCat[c], (a) => a.cost), color: V.chart.color(k) })) });
    V.ui.table(pg.body.querySelector('#ia-t'), {
      rows: V.sortBy(all, (a) => (a.amc ? daysTo(a.amc) : 999)), pageSize: 12, search: 'Search tag, asset, room…', searchKeys: ['tag', 'name', 'loc'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'cat', label: 'All classes', options: Object.keys(byCat) }, { key: 'cond', label: 'Any condition', options: ['Good', 'Fair', 'Needs repair', 'Out of order'] }],
      columns: [
        { key: 'name', label: 'Asset', sort: true, render: (a) => `<div class="ellip" style="max-width:220px;font-weight:560">${V.esc(a.name)}</div><div class="fin-sub">${a.tag} · ${V.esc(a.loc)}${F.tag(a.schoolId)}</div>` },
        { key: 'bought', label: 'Purchased', sort: true, render: (a) => `<span class="ink2">${V.fmt.date(a.bought)}</span><div class="fin-sub">${V.fmt.inr(a.cost)}</div>` },
        { key: 'wdv', label: 'Written-down value', align: 'r', sort: wdv, render: (a) => `<b class="num">${V.fmt.inr(wdv(a))}</b><div class="fin-sub">WDV @ ${Math.round(a.rate * 100)}% a year</div>` },
        { key: 'amc', label: 'Warranty / AMC', sort: (a) => (a.amc ? daysTo(a.amc) : daysTo(a.warranty)), render: (a) => { const d = a.amc ? daysTo(a.amc) : daysTo(a.warranty); const what = a.amc ? 'AMC' : 'Warranty'; return d < 0 && !a.amc ? '<span class="muted">Out of warranty</span>' : `<span style="color:var(--${d < 0 ? 'bad' : d <= 60 ? 'warn' : 'ink-2'})">${what} ${d < 0 ? 'lapsed' : 'to'} ${V.fmt.date(a.amc || a.warranty, 'short')}</span>${a.amc ? `<div class="fin-sub">${V.esc(vOf(a.amcV).name)}</div>` : ''}`; } },
        { key: 'cond', label: 'Condition', render: (a) => V.ui.badge(a.cond, a.cond === 'Good' ? 'good' : a.cond === 'Fair' ? 'info' : 'bad') },
        { key: 'x', label: '', w0: true, render: (a) => (a.amc ? V.ui.btn('Renew AMC', { kind: a.amc && daysTo(a.amc) <= 60 ? 'soft' : 'ghost', size: 'xs', icon: 'refresh', attrs: 'data-ract="amc"' }) : '') },
      ],
      actions: { amc: (a) => amcForm(a) },
      onRow: (a) => assetDrawer(a),
    });
    V.bind(pg.body, { 'ia-amc': (b) => amcForm(V.db.get('assets', b.dataset.id)) });
  }

  /* ---------------------------------------------------------------- vendors */
  function vendorForm() {
    V.ui.form({
      title: 'Add vendor', sub: 'PAN, GSTIN and bank details are verified before the first payment', voiceSample: 'vendor Bharat Lab Suppliers, category lab chemicals, city Noida, phone 9876543210, terms 30 days',
      values: { terms: '30 days' },
      fields: [{ key: 'name', label: 'Vendor name', required: true, aliases: ['vendor', 'name'] }, { key: 'cat', label: 'Category', type: 'select', options: [...new Set(vendors().map((v) => v.cat))].concat('Other'), aliases: ['category'] }, { key: 'city', label: 'City', aliases: ['city'] }, { key: 'phone', label: 'Phone', type: 'tel', aliases: ['phone', 'mobile'] }, { key: 'terms', label: 'Payment terms', type: 'select', options: ['Advance 50%', '15 days', '30 days', '45 days', 'Monthly', 'On completion'], aliases: ['terms'] }, { key: 'msme', label: 'Registered MSME (Udyam)', type: 'checkbox', aliases: ['msme', 'udyam'] }],
      submitLabel: 'Add vendor', submitIcon: 'check',
      onSubmit: (v) => { const id = 'v' + (vendors().length + 1) + V.hash(v.name).toString(36).slice(0, 3); V.db.add('vendors', { id, schoolId: null, name: v.name, cat: v.cat || 'Other', city: v.city || '', terms: v.terms, msme: !!v.msme, rating: 4, onTime: 0.9, quality: 0.95, gstin: 'Pending verification', phone: v.phone || '', since: V.today.getFullYear(), isNew: 1 }); V.log(`Vendor added: ${v.name} (${v.cat || 'Other'})`, { module: 'inventory', schoolId: null }); V.toast(`**${v.name}** added — KYC check queued`, { tone: 'good' }); refreshInv(); },
    });
  }
  function vendorsTab({ pg }) {
    const vs = vendors(); const pos = V.db.scope('pos');
    const spend = (v) => (V.isGroup() ? v.ytd || 0 : Math.round((v.ytd || 0) / 5)) + V.sum(pos.filter((p) => p.vid === v.id && ['Received', 'Partially received', 'Sent', 'Approved'].includes(p.st)), (p) => p.amt);
    const msmeDue = pos.filter((p) => vOf(p.vid).msme && p.st === 'Received' && p.grn && V.daysBetween(p.grn.at, V.today) >= 30 && !p.paid);
    const weak = vs.filter((v) => v.onTime < 0.8 || v.rating < 3.5);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Active vendors', value: vs.length, sub: `${vs.filter((v) => v.msme).length} MSME (Udyam)`, icon: 'briefcase' },
        { label: 'Average on-time delivery', value: V.avg(vs, (v) => v.onTime), fmt: 'pct', sub: 'last 12 months', icon: 'clock' },
        { label: 'MSME bills nearing 45 days', value: V.sum(msmeDue, (p) => p.amt), fmt: 'inr', sub: `${V.plural(msmeDue.length, 'bill')} · Sec 43B(h)`, tone: msmeDue.length ? 'bad' : 'good', icon: 'scale' },
        { label: 'Below par', value: weak.length, sub: 'on-time < 80% or rating < 3.5', icon: 'thumb' },
      ])}
      <div id="iv-ai" class="mt"></div>
      <section class="panel mt fin-nw" id="iv-t"></section>`;
    const ins = [];
    if (msmeDue.length) ins.push({ tone: 'bad', text: `**${V.plural(msmeDue.length, 'bill')}** from MSME vendors (${V.fmt.inr(V.sum(msmeDue, (p) => p.amt))}) cross 45 days soon. Under Sec 43B(h), unpaid MSME dues past 45 days are disallowed as expense — and the vendor can claim compound interest.`, action: { label: 'Schedule payments this week', icon: 'calendar', run: () => { msmeDue.forEach((p) => { p.paid = Date.now(); }); V.save(); V.log(`Scheduled ${msmeDue.length} MSME vendor payments within 45 days`, { module: 'inventory' }); setTimeout(refreshInv, 1200); return `${msmeDue.length} payments scheduled for Friday’s run`; } } });
    if (weak.length) { const w = V.sortBy(weak, (v) => v.onTime)[0]; const alts = V.sortBy(vs.filter((x) => x.id !== w.id && (x.cat === w.cat || (w.cat === 'Housekeeping' && /Facility/.test(x.name)))), (x) => -x.onTime).slice(0, 2); ins.push({ tone: 'warn', text: `**${w.name}** delivered on time only **${Math.round(w.onTime * 100)}%** of the time (rating ${w.rating.toFixed(1)}).${alts.length ? ` ${alts.map((x) => `${x.name} (${Math.round(x.onTime * 100)}%)`).join(' and ')} can quote for the same work` : ''} — worth a re-tender before the contract renews.`, action: { label: 'Start re-tender', icon: 'refresh', run: () => { const sid = V.activeSchoolId(); const base = Math.round((w.ytd || 300000) / 5 / 1000) * 1000 || 120000; V.db.add('rfqs', { schoolId: sid, no: `${V.schoolOf(sid).code}/RFQ/${yy()}/0${70 + V.db.all('rfqs').length}`, title: `${w.cat} — annual contract (re-tender)`, qty: 1, unit: 'contract', need: V.iso(V.addDays(V.today, 30)), st: 'Open', q: [w].concat(alts).map((x, k) => ({ vid: x.id, price: Math.round(base * [1, 0.97, 1.04][k] / 100) * 100, days: [7, 5, 6][k], warranty: 0, gst: 18 })) }); V.log(`Re-tender started for ${w.cat} (${w.name})`, { module: 'inventory', schoolId: sid }); return `RFQ issued to ${1 + alts.length} vendors — compare on the Purchase tab`; } }, secondary: { label: 'Purchase', go: 'inventory/purchase' } }); }
    V.ai.strip(pg.body.querySelector('#iv-ai'), ins.length ? ins : [{ tone: 'good', text: 'All vendors are within SLA and no MSME bill is near the 45-day limit.' }]);
    V.ui.table(pg.body.querySelector('#iv-t'), {
      rows: V.sortBy(vs, (v) => -spend(v)), pageSize: 12, search: 'Search vendor, category, city…', searchKeys: ['name', 'cat', 'city'],
      filters: [{ key: 'cat', label: 'All categories', options: [...new Set(vs.map((v) => v.cat))].sort() }, { key: 'msme', label: 'MSME & others', options: ['MSME', 'Non-MSME'], test: (v, x) => (x === 'MSME' ? v.msme : !v.msme) }],
      toolbarRight: V.ui.btn('Add vendor', { kind: 'soft', size: 'sm', icon: 'plus', act: 'iv-add' }),
      columns: [
        { key: 'name', label: 'Vendor', sort: true, render: (v) => V.ui.who(v.name, `${v.cat} · ${v.city}`) },
        { key: 'rating', label: 'Rating', sort: true, render: (v) => `${stars(v.rating)} <span class="num ink2">${v.rating.toFixed(1)}</span>` },
        { key: 'onTime', label: 'On time', sort: true, render: (v) => `<div class="row gap-s">${V.ui.progress(v.onTime, { tone: v.onTime < 0.8 ? 'bad' : v.onTime < 0.9 ? 'warn' : 'good', w: 56 })}<span class="num">${Math.round(v.onTime * 100)}%</span></div>` },
        { key: 'quality', label: 'Accepted at GRN', sort: true, render: (v) => `<span class="num">${(v.quality * 100).toFixed(1)}%</span>` },
        { key: 'terms', label: 'Terms', render: (v) => `<span class="ink2">${V.esc(v.terms)}</span>${v.msme ? ' ' + V.ui.badge('MSME', 'info', { dot: false }) : ''}` },
        { key: 'spend', label: 'POs this FY', align: 'r', sort: spend, render: (v) => `<b class="num">${V.fmt.inrc(spend(v))}</b>` },
      ],
      onRow: (v) => vendorDrawer(v, spend(v)),
    });
    V.bind(pg.body, { 'iv-add': vendorForm });
  }
  function vendorDrawer(v, sp) {
    const pos = V.sortBy(V.db.scope('pos', (p) => p.vid === v.id), (p) => -p.at);
    V.ui.drawer({
      title: V.esc(v.name), sub: `${V.esc(v.cat)} · ${V.esc(v.city)} · vendor since ${v.since}`,
      body: `${V.ui.kv([['GSTIN', V.esc(v.gstin)], ['Phone', V.fmt.phone(v.phone)], ['Terms', `${V.esc(v.terms)}${v.msme ? ' · MSME — pay within 45 days' : ''}`], ['Rating', `${stars(v.rating)} ${v.rating}`], ['On-time delivery', `${Math.round(v.onTime * 100)}%`], ['Accepted at GRN', `${(v.quality * 100).toFixed(1)}%`], ['POs this FY', V.fmt.inr(sp)]])}<div class="row gap-s mt-l" style="margin-bottom:8px"><span class="orb sm"></span><b style="font-size:13.5px">AI scorecard</b></div><div class="fin-doc" data-sc></div><div class="fin-h4">Recent POs</div><div class="list">${pos.slice(0, 5).map((p) => `<div class="li"><span class="ico">${V.icon('file', 15)}</span><div class="t"><b>${V.esc(p.no)}</b><small>${V.fmt.date(p.at, 'short')} · ${V.esc(p.st)}</small></div><b class="num">${V.fmt.inr(p.amt)}</b></div>`).join('') || V.ui.empty('No POs yet', 'file')}</div>`,
      actions: [{ label: 'Raise RFQ', kind: 'soft', icon: 'send', onClick: () => { V.log(`RFQ requested from ${v.name}`, { module: 'inventory' }); V.toast(`RFQ e-mailed to **${v.name}**`, { tone: 'good' }); } }],
      onOpen: (api) => F.write(api.el.querySelector('[data-sc]'), v.onTime < 0.8 ? `**Watch list.** Late on ${Math.round((1 - v.onTime) * 100)}% of deliveries, mostly month-end. Prices are competitive, so keep them on rate-contract items but add a **₹500/day late-delivery clause** and dual-source anything time-critical.` : v.rating >= 4.4 ? `**Preferred vendor.** Consistently on time (${Math.round(v.onTime * 100)}%) with ${(v.quality * 100).toFixed(1)}% acceptance at GRN. Good candidate for a **12-month rate contract** — typically 4–6% cheaper than spot POs.` : `**Reliable.** On time ${Math.round(v.onTime * 100)}% with acceptable quality. Ask for a quote refresh before the next large order — their last rates are ~3% above the lowest bid seen this year.`),
    });
  }

  /* ------------------------------------------------------------------- shop */
  function saleForm() {
    const sids = F.sids();
    V.ui.form({
      title: 'Shop sale', sub: 'Uniforms and book kits — paid now or added to the fee account', voiceSample: 'student Ananya Gupta, item winter uniform kit, size 32, mode UPI',
      values: { item: 'Summer uniform kit', size: 'Auto — AI picks by class', qty: 1, mode: 'UPI' },
      fields: [
        { key: 'student', label: 'Student (name or admission no.)', required: true, aliases: ['student', 'for'] },
        { key: 'item', label: 'Item', type: 'select', options: UNIFORM.map((u) => u[0]).concat('Book kit (student’s class)'), required: true, aliases: ['item'] },
        { key: 'size', label: 'Size', type: 'select', options: ['Auto — AI picks by class'].concat([...new Set(UNIFORM.flatMap((u) => u[1].map(String)))]), aliases: ['size'] },
        { key: 'qty', label: 'Quantity', type: 'number', aliases: ['quantity', 'qty'] },
        { key: 'mode', label: 'Payment', type: 'select', options: ['UPI', 'Card', 'Cash', 'Fee account'], aliases: ['mode', 'payment', 'by', 'via'] },
      ],
      submitLabel: 'Complete sale', submitIcon: 'check',
      onSubmit: (v) => {
        const q0 = v.student.toLowerCase().trim(); const pool = V.db.all('students').filter((s) => sids.includes(s.schoolId) && s.status === 'Active');
        const s = pool.find((x) => x.admNo.toLowerCase() === q0) || pool.find((x) => x.name.toLowerCase() === q0) || V.ai.findStudents(V.ai.norm(v.student), 1).find((x) => sids.includes(x.schoolId));
        if (!s) { V.toast(`Couldn’t find “${v.student}”`, { tone: 'warn' }); return false; }
        const sc = V.schoolOf(s.schoolId); const S = V.kv('shopStock', {})[s.schoolId]; const q = Math.max(1, Math.round(+v.qty || 1));
        let line, back = false;
        if (/Book kit/.test(v.item)) { line = { n: `Book kit — ${V.fmt.grade(s.grade)}`, size: '', q, price: kitPrice(s.grade, sc) }; if ((S.k[s.grade] || 0) >= q) S.k[s.grade] -= q; else back = true; }
        else { const ui = UNIFORM.findIndex((u) => u[0] === v.item); const zs = UNIFORM[ui][1]; const auto = !v.size || /^Auto/.test(v.size); const si = auto ? V.clamp(Math.round(V.gradeIndex(s.grade) / 14 * (zs.length - 1)), 0, zs.length - 1) : zs.map(String).indexOf(String(v.size)); if (auto) v.size = String(zs[si]); if (si < 0) { V.toast('Pick a size for this item', { tone: 'warn' }); return false; } line = { n: v.item, size: String(v.size), q, price: uPrice(ui, sc) }; if (S.u[ui][si] >= q) S.u[ui][si] -= q; else back = true; }
        const o = V.db.add('shopOrders', { schoolId: s.schoolId, no: `${sc.code}/SHOP/${yy()}/${2300 + V.db.all('shopOrders').length}`, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), lines: [line], amt: line.q * line.price, mode: v.mode, at: Date.now(), st: back ? 'Back-ordered' : 'Delivered' });
        if (v.mode === 'Fee account') { s.fee.due += o.amt; s.fee.annual += o.amt; }
        V.save(); V.log(`Shop sale ${o.no}: ${line.q} × ${line.n}${line.size ? ' (size ' + line.size + ')' : ''} to ${s.name} — ${V.fmt.inr(o.amt)} by ${v.mode}${back ? ' (back-ordered)' : ''}`, { module: 'inventory', schoolId: s.schoolId });
        V.toast(back ? `Out of stock — order **${o.no}** back-ordered; parent will get an SMS when it arrives` : `Sale complete — **${V.fmt.inr(o.amt)}** · receipt sent to ${s.father}`, { tone: back ? 'warn' : 'good' }); refreshInv();
      },
    });
  }
  let shopSchool = null;
  function shop({ pg }) {
    const sid = V.isGroup() ? (shopSchool && V.schoolOf(shopSchool) ? shopSchool : 'dwk') : V.state.ui.school; const sc = V.schoolOf(sid);
    const SS = V.kv('shopStock', {}); const S = SS[sid];
    const ords = V.db.scope('shopOrders');
    const month = ords.filter((o) => V.iso(o.at).slice(0, 7) === V.iso(V.today).slice(0, 7) || V.daysBetween(o.at, V.today) <= 30);
    const outs = []; UNIFORM.forEach(([n, sizes], ui) => sizes.forEach((sz, si) => { if (S.u[ui][si] === 0) outs.push({ n, sz, ui, si }); }));
    const allOuts = F.sids().reduce((t, id) => t + UNIFORM.reduce((a, _, ui) => a + SS[id].u[ui].filter((x) => x === 0).length, 0), 0);
    const back = ords.filter((o) => o.st === 'Back-ordered');
    pg.body.innerHTML = `
      ${V.isGroup() ? `<div class="row between" style="margin-bottom:14px"><div class="row gap-s"><span class="fin-sub">Shop</span>${V.ui.seg(V.schools().map((x) => ({ id: x.id, label: x.short })), sid, 'ish-sch')}</div><span class="fin-sub">Each campus runs its own counter</span></div>` : ''}
      ${V.ui.kpis([
        { label: 'Sales · last 30 days', value: V.sum(month, (o) => o.amt), fmt: 'inr', sub: `${month.length} orders${V.isGroup() ? ' · all campuses' : ''}`, icon: 'tag' },
        { label: 'Size stock-outs', value: V.isGroup() ? allOuts : outs.length, sub: V.isGroup() ? `${outs.length} at ${sc.short}` : 'uniform sizes at zero', tone: outs.length ? 'bad' : 'good', icon: 'alert' },
        { label: 'Back-orders', value: back.length, sub: 'parents waiting for stock', icon: 'clock' },
        { label: 'Book kits in stock', value: V.sum(Object.values(S.k), (x) => x), sub: `${sc.short} · ${Object.keys(S.k).length} classes`, icon: 'book' },
      ])}
      <div id="ish-ai" class="mt"></div>
      <div class="grid g-21 mt" style="align-items:start">
        ${V.ui.panel({ title: `Uniform sizes — ${V.esc(sc.short)}`, sub: 'Pieces in stock by size · red = out, amber = 3 or fewer', right: V.ui.btn('New sale', { kind: 'primary', size: 'sm', icon: 'plus', act: 'ish-sale' }), body: `<div class="twrap"><table class="inv-sz"><thead><tr><th>Item</th>${UNIFORM[0][1].map((z) => `<th>${z}</th>`).join('')}</tr></thead><tbody>${UNIFORM.map(([n, sizes], ui) => `<tr><td>${V.esc(n)}</td>${sizes.slice(0, 10).map((z, si) => { const c = S.u[ui][si]; return `<td class="${c === 0 ? 'out' : c <= 3 ? 'lo' : ''}" title="Size ${z}">${c}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="fin-sub mt-s">Shoes use UK sizes 11–13 (kids) and 1–9.</p>` })}
        ${V.ui.panel({ title: 'Book kits by class', sub: `${V.esc(sc.short)} · kit price incl. notebooks`, flush: true, body: `<div class="list fin-scroll" style="max-height:248px">${sc.grades.filter((g) => g in S.k).map((g) => [g, S.k[g]]).map(([g, n]) => `<div class="li"><span class="ico ${n === 0 ? 'bad' : n < 5 ? 'warn' : 'info'}">${V.icon('book', 15)}</span><div class="t"><b>${V.fmt.grade(g)}</b><small>${V.fmt.inr(kitPrice(g, sc))} per kit</small></div>${V.ui.badge(n ? `${n} in stock` : 'Out of stock', n === 0 ? 'bad' : n < 5 ? 'warn' : 'neutral', { dot: false })}</div>`).join('')}</div>` })}
      </div>
      <section class="panel mt fin-nw" id="ish-t"></section>`;
    const ins = [];
    if (outs.length) ins.push({ tone: 'bad', text: `**${V.plural(outs.length, 'size')}** ${outs.length === 1 ? 'is' : 'are'} out at ${sc.short} — mostly **${V.sortBy(Object.entries(V.countBy(outs, (o) => o.n)), (e) => -e[1])[0][0].toLowerCase()}** in the middle sizes, just as winter uniforms peak. Last year’s sales say ~${outs.length * 9} pieces will be asked for in the next 3 weeks.`, action: { label: 'Draft PO to Raghav Uniform House', icon: 'file', run: () => { const p = raisePO({ sid, vid: 'v08', lines: outs.map((o) => ({ n: `${o.n} — size ${o.sz}`, q: 12, rate: Math.round(UNIFORM[o.ui][2] * 0.62) })), src: 'AI-drafted: size stock-outs in the shop' }); setTimeout(refreshInv, 1200); return `PO ${p.no} drafted for ${outs.length * 12} pieces — ${p.st === 'Approved' ? 'auto-approved' : 'sent for approval'}`; } } });
    if (back.length) ins.push({ tone: 'info', text: `**${V.plural(back.length, 'parent')}** ${back.length === 1 ? 'is' : 'are'} waiting on back-orders. I’ll SMS each of them the moment the GRN is recorded, with a pickup slot.`, action: { label: 'Send status update now', icon: 'message', run: () => { V.log(`Back-order status SMS sent to ${back.length} parents`, { module: 'inventory' }); return `${back.length} parents updated — expected in 5–7 days`; } } });
    const nextG = Object.keys(S.k).filter((g) => S.k[g] < 5).length;
    ins.push({ tone: 'good', text: `Pre-orders for **next session’s book kits** open in February. Based on promotions and this year’s sell-through, ${sc.short} needs about **${V.fmt.num(Math.round(V.db.all('students').filter((s) => s.schoolId === sid && s.status === 'Active').length * 0.83))} kits**${nextG ? ` — ${nextG} classes are already nearly out` : ''}.`, action: { label: 'Open pre-orders for parents', icon: 'send', run: () => { V.log(`Book-kit pre-order link sent to parents at ${sc.short}`, { module: 'inventory', schoolId: sid }); return 'Pre-order link sent on the parent app'; } } });
    V.ai.strip(pg.body.querySelector('#ish-ai'), ins.slice(0, 3));
    V.ui.table(pg.body.querySelector('#ish-t'), {
      rows: ords, pageSize: 8, search: 'Search order, student…', searchKeys: ['no', 'name'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'st', label: 'Any status', options: ['Delivered', 'Ready for pickup', 'Back-ordered'] }, { key: 'mode', label: 'Any payment', options: ['UPI', 'Card', 'Cash', 'Fee account'] }],
      columns: [
        { key: 'no', label: 'Order', sort: (o) => o.at, render: (o) => `<b style="font-weight:560">${V.esc(o.no)}</b><div class="fin-sub">${V.fmt.dt(o.at)}</div>` },
        { key: 'name', label: 'Student', sort: true, render: (o) => V.ui.who(o.name, `${o.cls}${F.tag(o.schoolId)}`) },
        { key: 'lines', label: 'Items', render: (o) => `<span class="ink2">${o.lines.map((l) => `${l.q} × ${V.esc(l.n)}${l.size ? ' · ' + l.size : ''}`).join(', ')}</span>` },
        { key: 'amt', label: 'Amount', align: 'r', sort: true, render: (o) => `<b class="num">${V.fmt.inr(o.amt)}</b><div class="fin-sub">${V.esc(o.mode)}</div>` },
        { key: 'st', label: 'Status', render: (o) => V.ui.badge(o.st, o.st === 'Delivered' ? 'good' : o.st === 'Back-ordered' ? 'warn' : 'info') },
        { key: 'x', label: '', w0: true, render: (o) => (o.st === 'Delivered' ? '' : V.ui.btn(o.st === 'Back-ordered' ? 'Stock arrived' : 'Hand over', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="adv"' })) },
      ],
      actions: { adv: (o) => { o.st = o.st === 'Back-ordered' ? 'Ready for pickup' : 'Delivered'; V.save(); V.log(`Shop order ${o.no} → ${o.st}`, { module: 'inventory', schoolId: o.schoolId }); V.toast(o.st === 'Delivered' ? `Order ${o.no} handed over` : `Parent of ${o.name} notified — ready for pickup`, { tone: 'good' }); refreshInv(); } },
    });
    V.bind(pg.body, { 'ish-sale': saleForm, 'ish-sch': (el) => { shopSchool = el.dataset.v; refreshInv(); } });
  }

  /* ================================================================ intents */
  const scopeTxt = () => (V.isGroup() ? 'across campuses' : `at ${V.school().short}`);
  V.ai.intent({
    id: 'inventory-low', priority: 77,
    match: (t) => (/\b(low stock|below reorder|reorder level|running (out|low)|out of stock|stock ?outs?|need to reorder)\b/.test(t) ? true : null),
    run: () => {
      const l = V.db.scope('items', low);
      return { text: l.length ? `**${V.plural(l.length, 'item')}** ${scopeTxt()} are at or below reorder level — ${l.slice(0, 4).map((i) => `${i.name.toLowerCase()}: ${V.fmt.num(i.stock)} ${i.unit}`).join('; ')}${l.length > 4 ? '…' : ''}.` : `Nothing is below reorder level ${scopeTxt()}.`, hi: l.length ? `${scopeTxt()} **${l.length} सामान** रीऑर्डर लेवल से नीचे हैं।` : 'कोई भी सामान रीऑर्डर लेवल से नीचे नहीं है।', list: l.slice(0, 6).map((i) => ({ title: i.name, sub: `${i.stock} ${i.unit} · reorder ${i.reorder}${F.tag(i.schoolId)}`, icon: 'package', tone: 'warn' })), actions: l.length ? [{ label: 'Draft POs', icon: 'file', run: () => { const out = draftLowPOs(l); V.toast(`${out.length} POs drafted`, { tone: 'good' }); refreshInv(); } }, { label: 'Open stock', go: 'inventory?st=low' }] : [] };
    },
  });
  V.ai.intent({
    id: 'inventory-po', priority: 75,
    match: (t) => (/\b(purchase orders?|pos|indents?|quotations?|rfqs?|three quotes)\b/.test(t) || /\bpo\b/.test(t) ? true : null),
    run: () => {
      syncPOs(); const p = V.db.scope('pos', (x) => x.st === 'Pending approval'); const tr = V.db.scope('pos', (x) => x.st === 'Sent');
      return { text: `**${V.plural(p.length, 'PO')}** ${scopeTxt()} wait for approval (${V.fmt.inrc(V.sum(p, (x) => x.amt))}); ${tr.length} are with vendors, ${tr.filter((x) => daysTo(x.due) < 0).length} overdue. ${V.db.scope('rfqs', (q) => q.st === 'Open').length} quotation comparisons are ready for a decision.`, hi: `**${p.length} परचेज़ ऑर्डर** मंज़ूरी के लिए लंबित हैं (${V.fmt.inrc(V.sum(p, (x) => x.amt))})।`, list: p.slice(0, 5).map((x) => ({ title: `${x.no} · ${vOf(x.vid).name}`, sub: `${V.fmt.inr(x.amt)} · ${x.lines[0].n}`, icon: 'file', tone: 'warn' })), actions: [{ label: 'Open purchase', go: 'inventory/purchase' }] };
    },
  });
  V.ai.intent({
    id: 'inventory-assets', priority: 78,
    match: (t) => (/\b(amcs?|warrant(y|ies)|asset register|fixed assets?|wdv|written down value)\b/.test(t) ? true : null),
    run: () => {
      const all = V.db.scope('assets'); const exp = all.filter((a) => a.amc && daysTo(a.amc) <= 60);
      return { text: `${scopeTxt()[0].toUpperCase() + scopeTxt().slice(1)}: **${all.length} assets**, cost ${V.fmt.inrc(V.sum(all, (a) => a.cost))}, written-down value **${V.fmt.inrc(V.sum(all, (a) => wdv(a)))}**. **${V.plural(exp.length, 'AMC')}** end within 60 days or have lapsed.`, hi: `${all.length} संपत्तियाँ, WDV ${V.fmt.inrc(V.sum(all, (a) => wdv(a)))}। **${exp.length} AMC** 60 दिनों में खत्म हो रहे हैं।`, list: V.sortBy(exp, (a) => a.amc).slice(0, 5).map((a) => ({ title: `${a.name} · ${a.loc}`, sub: `AMC ${daysTo(a.amc) < 0 ? 'lapsed' : 'ends'} ${V.fmt.date(a.amc, 'short')} · ${vOf(a.amcV).name}${F.tag(a.schoolId)}`, icon: 'calendar', tone: daysTo(a.amc) < 0 ? 'bad' : 'warn' })), actions: [{ label: 'Open assets', go: 'inventory/assets' }] };
    },
  });
  V.ai.intent({
    id: 'inventory-stock', priority: 73,
    match: (t) => { if (!/\b(stock|in store|how many|kitne|kitni|left|available|inventory)\b/.test(t)) return null; const words = t.split(/\s+/).filter((w) => w.length > 3 && !/stock|store|many|left|available|inventory|kitne|kitni|have|there/.test(w)); const hit = V.db.scope('items').filter((i) => words.some((w) => i.name.toLowerCase().includes(w.replace(/s$/, '')))); return hit.length ? { hit } : null; },
    run: (a) => {
      const by = V.groupBy(a.hit, (i) => i.name); const name = Object.keys(by)[0]; const l = by[name]; const tot = V.sum(l, (i) => i.stock);
      return { text: `**${tot} ${l[0].unit}** of ${name.toLowerCase()} ${scopeTxt()}${l.length > 1 ? ` — ${l.map((i) => `${V.schoolOf(i.schoolId).short} ${i.stock}`).join(', ')}` : ` in ${l[0].loc}`}. ${l.some(low) ? `**Below reorder** at ${l.filter(low).map((i) => V.schoolOf(i.schoolId).short).join(', ')}.` : 'Above reorder level.'}`, hi: `${name} — कुल **${tot} ${l[0].unit}** स्टॉक में हैं।`, actions: [{ label: 'Issue', icon: 'upload', run: () => issueForm(l[0]) }, { label: 'Open stock', go: 'inventory' }] };
    },
  });

  /** Shared helpers for other modules and Automation studio. */
  V.inv = { raisePO, draftLowPOs, syncPOs, wdv, low, issueForm, receiveForm, indentForm, saleForm, amcForm, vendorOf: vOf, DOFP };

  /* ================================================================ register */
  V.register({
    id: 'inventory', title: 'Inventory & purchase', group: 'finance', icon: 'package', order: 3,
    aliases: ['inventory', 'store', 'stores', 'stock', 'purchase', 'purchase orders', 'indent', 'assets', 'amc', 'vendors', 'uniform shop', 'book kits'],
    badge: () => { syncPOs(); return V.db.scope('pos', (p) => p.st === 'Pending approval').length + V.db.scope('indents', (i) => i.st === 'Open' && i.prio === 'High').length || null; },
    seed, render,
    search: (q) => V.db.scope('items', (i) => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q)).slice(0, 3).map((i) => ({ title: i.name, sub: `${i.stock} ${i.unit} · ${i.loc}${F.tag(i.schoolId)}`, icon: 'package', run: () => { V.go('inventory'); setTimeout(() => itemDrawer(i), 120); } })).concat(V.db.scope('pos', (p) => p.no.toLowerCase().includes(q)).slice(0, 2).map((p) => ({ title: `PO ${p.no}`, sub: `${vOf(p.vid).name} · ${V.fmt.inr(p.amt)} · ${p.st}`, icon: 'file', run: () => { V.go('inventory/purchase'); setTimeout(() => poDrawer(p), 120); } }))),
    quick: [
      { label: 'Issue stock', icon: 'upload', run: () => issueForm() },
      { label: 'Draft POs for low stock', icon: 'file', run: () => { const out = draftLowPOs(V.db.scope('items', low)); V.toast(out.length ? `${out.length} POs drafted` : 'POs already exist for every low item', { tone: 'good' }); V.go('inventory/purchase'); } },
      { label: 'Uniform shop sale', icon: 'tag', run: () => saleForm() },
    ],
  });
})();

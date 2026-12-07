/* Payroll — monthly run (stepper), payslips, pay structure, statutory (PF/ESI/TDS), staff loans.
   Shared: V.payCalc(gross, opts), V.openPayslip(staffId, monthKey?), V.payrollMonth() */
(function () {
  'use strict';
  const V = window.V;
  const esc = V.esc;

  /* ------------------------------------------------------------ constants */
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const PF_CEIL = 15000, ESI_CEIL = 21000, STD_DED = 75000;
  const STEPS = [['Attendance & LOP', 'Biometric import'], ['AI anomaly check', 'Joiners, exits, spikes'], ['Review', 'Variance vs last month'], ['Approve', 'Principal sign-off'], ['Bank transfer', 'Salary file + payslips']];
  /** Professional tax by state (monthly, on earned gross). null = not levied. */
  const PT = {
    Delhi: null, Haryana: null, 'Uttar Pradesh': null, Uttarakhand: null,
    Maharashtra: (g) => (g > 10000 ? 200 : g > 7500 ? 175 : 0), Karnataka: (g) => (g >= 25000 ? 200 : 0),
    'West Bengal': (g) => (g > 40000 ? 200 : g > 25000 ? 150 : g > 15000 ? 130 : g > 10000 ? 110 : 0), 'Madhya Pradesh': (g) => (g > 41666 ? 208 : g > 25000 ? 125 : 0),
  };
  const BAND = { Principal: [210000, 240000], 'Vice Principal': [140000, 165000], Coordinator: [95000, 128000], PGT: [72000, 112000], TGT: [55000, 82000], PRT: [42000, 62000], NTT: [36000, 48000], 'Special Educator': [45000, 58000], Counsellor: [52000, 72000], Accountant: [42000, 65000], 'IT Administrator': [45000, 60000], 'Estate Manager': [50000, 65000], Warden: [38000, 52000], Librarian: [35000, 48000], 'Admin Officer': [30000, 42000], Nurse: [30000, 40000], 'Lab Assistant': [22000, 30000], Driver: [22000, 28500], Electrician: [20000, 26000], 'Mess Staff': [15000, 21000], 'Bus Attendant': [14500, 17500] };
  const MUL = { lko: 0.82, ddn: 0.82, ggn: 1.06 };
  const INC = { Outstanding: 12, Exceeds: 9, Meets: 6, 'Needs support': 3 };
  const LOANS = { 'Salary advance': { max: 2, tenure: [3, 6], rate: 0 }, 'Festival advance': { tenure: [10, 10], rate: 0 }, 'Medical advance': { tenure: [6, 12], rate: 0 }, 'Child education loan': { tenure: [12, 24], rate: 6 } };

  /* -------------------------------------------------------------- months */
  const mkOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const mDate = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m - 1, 1); };
  const addM = (mk, n) => { const d = mDate(mk); return mkOf(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
  const daysIn = (mk) => { const d = mDate(mk); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
  const mName = (mk, short) => { const d = mDate(mk); return `${(short ? V.MONTHS : FULL)[d.getMonth()]} ${d.getFullYear()}`; };
  const mEnd = (mk) => V.iso(new Date(mDate(mk).getFullYear(), mDate(mk).getMonth() + 1, 0));
  /** Salaries for a month are processed in the first week of the next one. */
  const MK = mkOf(V.today.getDate() <= 10 ? new Date(V.today.getFullYear(), V.today.getMonth() - 1, 1) : new Date(V.today.getFullYear(), V.today.getMonth(), 1));
  const payDate = (mk) => { const d = mDate(mk); return new Date(d.getFullYear(), d.getMonth() + 1, 7); };
  const dueOn = (mk, day) => { const d = mDate(mk); return new Date(d.getFullYear(), d.getMonth() + 1, day); };
  const daysLeft = (d) => V.daysBetween(V.today, d);
  const leftTxt = (d) => { const n = daysLeft(d); return n < 0 ? `${-n} day${n === -1 ? '' : 's'} overdue` : n === 0 ? 'due today' : `in ${n} day${n === 1 ? '' : 's'}`; };
  V.payrollMonth = () => MK;

  /* ---------------------------------------------------------- calculator */
  const taxNew = (inc) => {
    const slabs = [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]];
    let t = 0, prev = 0;
    for (const [cap, r] of slabs) { if (inc > prev) t += (Math.min(inc, cap) - prev) * r; prev = cap; }
    t = inc <= 1200000 ? 0 : Math.min(t, inc - 1200000); // s.87A rebate + marginal relief
    return Math.round(t * 1.04);
  };
  /**
   * Monthly pay for a fixed gross. o: { state, days, paid, daRev, arrears, bonus, loan, extras:[{label, amt}] }.
   * Structure: basic 40% · DA 25% of basic (29% after the July revision) · HRA 20% · transport ₹1,600 · special balance.
   */
  V.payCalc = (gross, o = {}) => {
    const D = o.days || 30; const paid = o.paid == null ? D : V.clamp(o.paid, 0, D); const f = paid / D;
    const basicF = Math.round(gross * 0.4); const daRate = o.daRev ? 0.29 : 0.25;
    const grossF = o.daRev ? gross + Math.round(basicF * 0.04) : gross;
    const daF = Math.round(basicF * daRate); const hraF = Math.round(gross * 0.2); const taF = gross >= 20000 ? 1600 : 800;
    const spF = Math.max(0, grossF - basicF - daF - hraF - taF);
    const k = (x) => Math.round(x * f);
    const basic = k(basicF), da = k(daF), hra = k(hraF), ta = k(taF), special = k(spF);
    const extras = o.extras || [];
    const arrears = Math.round(o.arrears || 0), bonus = Math.round(o.bonus || 0);
    const xe = V.sum(extras.filter((x) => x.amt > 0), (x) => x.amt), xd = -V.sum(extras.filter((x) => x.amt < 0), (x) => x.amt);
    const earned = basic + da + hra + ta + special + arrears + bonus + xe;
    const pfWage = Math.min(basic + da, PF_CEIL); const pf = Math.round(pfWage * 0.12);
    const esiOn = grossF <= ESI_CEIL || !!o.esiCont; const esi = esiOn ? Math.ceil(earned * 0.0075) : 0;
    const ptF = PT[o.state]; const pt = ptF ? ptF(earned) : 0;
    const taxable = Math.max(0, grossF * 12 + arrears + bonus - STD_DED); const annualTax = taxNew(taxable); const tds = Math.round(annualTax / 12);
    const loan = Math.round(o.loan || 0);
    const ded = pf + esi + pt + tds + loan + xd;
    const erPf = Math.round(pfWage * 0.13), erEsi = esiOn ? Math.ceil(earned * 0.0325) : 0, gratuity = Math.round((basicF + daF) * 0.0481);
    return { gross: grossF, earned, basic, da, hra, ta, special, arrears, bonus, extras, lopAmt: grossF - (basic + da + hra + ta + special), pfWage, pf, esi, esiOn, pt, ptNA: !ptF, tds, annualTax, taxable, loan, ded, net: earned - ded, erPf, erEsi, gratuity, ctcMonth: grossF + Math.round(Math.min(basicF + daF, PF_CEIL) * 0.13) + (esiOn ? Math.ceil(grossF * 0.0325) : 0) + gratuity, paid, days: D, daRate };
  };

  const words = (n) => {
    n = Math.round(n); if (!n) return 'Zero';
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
    const three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + two(x % 100) : '') : two(x));
    const p = []; const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1000); n %= 1000;
    if (cr) p.push(three(cr) + ' Crore'); if (lk) p.push(two(lk) + ' Lakh'); if (th) p.push(two(th) + ' Thousand'); if (n) p.push(three(n));
    return p.join(' ');
  };

  /* ------------------------------------------------------------- helpers */
  const plain = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/i, '');
  const sch = (id) => V.schoolOf(id) || {};
  const short = (id) => sch(id).short || '';
  const inr = (n) => V.fmt.inr(n), inrc = (n) => V.fmt.inrc(n);
  const roleLine = (s) => `${s.role}${s.subject && s.subject !== s.role ? ' · ' + s.subject : ''}`;
  const onRolls = (s, mk = MK) => !s.agency && s.joined <= mEnd(mk);
  const sids = () => { const all = V.schools().map((s) => s.id); return V.isGroup() || !all.includes(V.state.ui.school) ? all : [V.state.ui.school]; };
  const runKv = () => { const k = V.kv('payrollRun', {}); if (!k[MK]) { k[MK] = { c: {}, filed: {}, sent: {}, arrears: null, esiFlag: null }; } V.schools().forEach((sc, i) => { if (!k[MK].c[sc.id]) k[MK].c[sc.id] = { step: { dwk: 1, ggn: 2, nda: 0, ddn: 3, lko: 4 }[sc.id] ?? (i % 3), res: {}, lop: {}, held: [] }; }); return k[MK]; };
  const reg = (sc) => { const r = V.seeded(V.hash(sc.id + '|reg')); const pre = { Delhi: 'DLCPM', Haryana: 'GNGGN', 'Uttar Pradesh': 'UPNOI', Uttarakhand: 'UKDDN' }[sc.state] || 'DLCPM'; const tan = { Delhi: 'DELA', Haryana: 'RTKA', 'Uttar Pradesh': sc.id === 'lko' ? 'LKNA' : 'MRTA', Uttarakhand: 'DHRA' }[sc.state] || 'DELA'; return { pf: `${pre}${r.digits(7)}000`, esi: `${r.digits(2)}000${r.digits(6)}000${r.digits(3)}`, tan: `${tan}${r.digits(5)}${String.fromCharCode(65 + r.int(0, 25))}` }; };
  const lopOf = (s, mk) => { const r = V.seeded(V.hash(s.id + mk + '|lop')); let d = r.chance(0.07) ? r.int(1, 2) : 0; if (r.chance(0.014)) d = r.int(3, 5); return d; };
  const acct = (s) => (V.staffProfile ? V.staffProfile(s).acct : String(V.hash(s.id) % 9000 + 1000));
  const staffDatalist = (m, key, pool) => {
    const inp = m.el.querySelector(`[name="${key}"]`); if (!inp) return;
    const dl = document.createElement('datalist'); dl.id = 'pdl-' + Math.random().toString(36).slice(2, 7);
    dl.innerHTML = V.sortBy(pool || V.db.scope('staff', (s) => !s.agency), (s) => plain(s.name)).map((s) => `<option value="${esc(plain(s.name))}">${esc(roleLine(s))} · ${esc(short(s.schoolId))}</option>`).join('');
    m.el.appendChild(dl); inp.setAttribute('list', dl.id);
  };
  const findStaff = (q, pool) => {
    const t = String(q || '').toLowerCase().replace(/^(dr|mr|mrs|ms)\.?\s+/, '').trim(); if (!t) return null;
    const list = pool || V.db.scope('staff', (s) => !s.agency);
    return list.find((s) => plain(s.name).toLowerCase() === t) || list.find((s) => plain(s.name).toLowerCase().includes(t)) || list.find((s) => t.split(' ').every((w) => plain(s.name).toLowerCase().includes(w)));
  };
  const nameIn = (t, pool) => {
    const toks = t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !/^(the|for|and|salary|slip|payslip|pay|net|show|give|advance|loan|of|ka|ki|ke|rupees|months?|emi|emis|take|home|ctc|what|how|much|is|this|month|last|sanction|grant|new|request|with|to|from)$/.test(w));
    if (!toks.length) return null;
    const hit = V.sortBy((pool || V.db.scope('staff', (s) => !s.agency)).map((s) => ({ s, n: toks.filter((w) => plain(s.name).toLowerCase().split(' ').includes(w)).length })).filter((x) => x.n), (x) => -x.n)[0];
    return hit ? hit.s : null;
  };
  const niceBar = (el, cfg) => { const n = cfg.labels.length; const vals = cfg.stacked ? Array.from({ length: n }, (_, i) => V.sum(cfg.series, (x) => x.values[i] || 0)) : cfg.series.flatMap((x) => x.values); const top = Math.max(1, Math.max(...vals) * 1.05); const ints = vals.every((v) => Number.isInteger(v)); const best = [4, 3, 5].map((t) => { const raw = top / t; const p = Math.pow(10, Math.floor(Math.log10(raw))); const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw && (!ints || Number.isInteger(x))); return { t, max: step * t }; }).sort((a, b) => a.max - b.max)[0]; return V.chart.bar(el, Object.assign({ max: best.max, yTicks: best.t }, cfg)); };

  V.css('payroll', `
  .pr-cr { position: relative; display: inline-block; width: 64px; height: 6px; border-radius: 6px; background: var(--panel-3); flex: none; }
  .pr-cr::before { content: ''; position: absolute; left: 33.3%; width: 33.3%; top: 0; bottom: 0; background: var(--good-soft); border-radius: 2px; }
  .pr-cr::after { content: ''; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 1.5px; background: var(--ink-4); }
  .pr-cr i { position: absolute; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--good); box-shadow: 0 0 0 2px var(--panel); z-index: 1; }
  .pr-cr i.warn { background: var(--warn); } .pr-cr i.bad { background: var(--bad); }
    .pr-steps{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
    .pr-st{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:var(--panel-2);color:var(--ink-3);min-width:0}
    .pr-st i{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:650;font-size:12px;background:var(--panel);box-shadow:inset 0 0 0 1.5px var(--line);flex:none;color:var(--ink-3)}
    .pr-st b{display:block;font-weight:600;font-size:13px;color:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pr-st small{display:block;font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pr-st.done{color:var(--ink-2)}.pr-st.done i{background:var(--good);color:#fff;box-shadow:none}
    .pr-st.cur{background:var(--brand-soft);color:var(--ink)}.pr-st.cur i{background:var(--brand);color:#fff;box-shadow:none}
    .pr-body{margin-top:18px}
    .pr-mini{display:inline-flex;gap:4px;vertical-align:middle}.pr-mini i{width:16px;height:6px;border-radius:3px;background:var(--line)}.pr-mini i.d{background:var(--good)}.pr-mini i.c{background:var(--brand)}
    .pr-stat{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .pr-stat>div{background:var(--panel-2);border-radius:14px;padding:12px 14px}.pr-stat small{display:block;color:var(--ink-3);font-size:12px}.pr-stat b{font-size:19px;font-weight:620;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .pr-an .li{align-items:flex-start}.pr-an .li .t small{margin-top:2px}.pr-an .ai-s{display:flex;gap:6px;align-items:flex-start;margin-top:6px;font-size:12.5px;color:var(--ink-2)}
    .pr-an .acts{display:flex;gap:6px;flex:none;align-items:center}
    .pr-sum{font-size:13.5px;line-height:1.65;background:var(--panel-2);border-radius:14px;padding:14px 16px;color:var(--ink-2);min-height:58px}.pr-sum b{color:var(--ink);font-weight:600}
    .pr-slip{background:var(--panel-2);border-radius:16px;padding:20px 22px;font-size:13px}
    .pr-slip h4{font-size:14px;font-weight:620;margin-bottom:6px}
    .pr-slip table{width:100%;border-collapse:collapse}.pr-slip td{padding:6px 0;border-bottom:1px solid var(--line)}.pr-slip td.r{text-align:right;font-variant-numeric:tabular-nums}
    .pr-slip tr.t td{font-weight:620;border-bottom:0;padding-top:9px}
    .pr-net{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
    .pr-net b{font-size:24px;font-weight:650;letter-spacing:-.02em}
    .pr-auto .li{align-items:flex-start}.pr-auto .li .t small{margin-top:2px}
  `);

  /* --------------------------------------------------------------- seed */
  function seed() {
    if (!V.db.has('payChanges')) {
      const r = V.seeded(88201); const out = []; const k = runKv();
      const add = (o) => out.push(Object.assign({ id: `pc-${out.length + 1}` }, o));
      V.schools().forEach((sc) => {
        const st = V.db.where('staff', (s) => s.schoolId === sc.id && !s.agency && s.role !== 'Principal');
        const live = k.c[sc.id].step <= 1;
        const t = r.pick(st.filter((s) => s.role === 'TGT'));
        if (t) { const up = Math.round((t.salary * r.float(1.22, 1.3)) / 100) * 100; add({ schoolId: sc.id, staffId: t.id, kind: 'revision', from: live ? t.salary : Math.round(t.salary / 1.25 / 100) * 100, to: live ? up : t.salary, reason: `Re-designated TGT → PGT ${t.subject || ''}`.trim(), effective: `${MK}-01`, status: live ? 'Pending' : 'Accepted' }); }
        const b = r.pick(st.filter((s) => s.type === 'Non-teaching'));
        if (b) add({ schoolId: sc.id, staffId: b.id, kind: 'bank', at: V.iso(V.addDays(V.today, -r.int(1, 3))), from: r.digits(4), to: r.digits(4), via: 'Employee self-service app', status: live ? 'Pending' : 'Accepted' });
        const e = r.pick(st.filter((s) => ['PRT', 'TGT', 'PGT'].includes(s.role) && s !== t));
        if (e) add({ schoolId: sc.id, staffId: e.id, kind: 'exit', lwd: `${MK}-${String(r.int(14, 28)).padStart(2, '0')}`, reason: r.pick(['Resignation — relocating with family', 'Resignation — moving to a coaching institute', 'Resignation — pursuing an M.Ed.', 'Resignation — personal reasons']), notice: r.pick([30, 60]), served: r.pick([20, 30, 45]), status: live ? 'Pending' : 'Accepted' });
        if (sc.id === 'dwk') { const x = r.pick(st.filter((s) => s.role === 'PRT' && s !== t && s !== e)); if (x) add({ schoolId: sc.id, staffId: x.id, kind: 'revision', from: x.salary, to: x.salary * 10, reason: 'Annual increment (manual entry)', effective: `${MK}-01`, status: 'Pending', typo: true }); }
      });
      V.db.set('payChanges', out);
    }
    if (!V.db.has('staffLoans')) {
      const r = V.seeded(88202); const out = [];
      V.schools().forEach((sc, si) => {
        const st = V.db.where('staff', (s) => s.schoolId === sc.id && !s.agency);
        const pickd = r.sample(st, r.int(5, 8));
        // one request per campus; Gurugram's breaks the 2-month cap and Dehradun's comes from a recent joiner, so the AI check has something to catch
        const fresh = st.find((s) => { const y = s.joined ? (V.today - V.parseISO(s.joined)) / 3.15576e10 : 9; return y > 0.15 && y < 1 && !pickd.includes(s); });
        if (si === 3 && fresh) pickd[0] = fresh;
        pickd.forEach((s, i) => {
          const req = i === 0;
          const type = req && si === 1 ? 'Salary advance' : r.weighted([['Salary advance', 40], ['Festival advance', 25], ['Medical advance', 20], ['Child education loan', 15]]);
          const L = LOANS[type]; const tenure = req && si === 1 ? 6 : r.int(L.tenure[0], L.tenure[1]);
          const amount = req && si === 1 ? Math.round((s.salary * 2.6) / 1000) * 1000 : type === 'Salary advance' ? Math.round((s.salary * r.float(0.5, 1.5)) / 1000) * 1000 : type === 'Festival advance' ? r.pick([10000, 15000, 20000, 25000]) : type === 'Medical advance' ? r.pick([20000, 30000, 40000, 60000]) : r.pick([50000, 75000, 100000, 150000]);
          const emi = Math.round((amount * (1 + (L.rate / 100) * (tenure / 12))) / tenure / 10) * 10;
          const paid = req ? 0 : r.int(1, tenure - 1);
          out.push({ id: `ln-${out.length + 1}`, schoolId: sc.id, staffId: s.id, type, amount, tenure, emi, rate: L.rate, paid, start: req ? addM(MK, 1) : addM(MK, -paid + 1), status: req ? 'Requested' : 'Active', reason: r.pick({ 'Salary advance': ['House rent deposit', 'Two-wheeler repair', 'Family emergency', 'Shifting house'], 'Festival advance': ['Diwali', 'Eid', 'Durga Puja', 'Wedding in family'], 'Medical advance': ['Mother’s cataract surgery', 'Hospitalisation — dengue', 'Child’s dental treatment', 'Physiotherapy'], 'Child education loan': ['Son’s engineering admission', 'Daughter’s nursing course fees', 'Coaching fees for NEET', 'College hostel fees'] }[type]), requested: V.iso(V.addDays(V.today, -r.int(1, 6))) });
        });
      });
      V.db.set('staffLoans', out);
    }
  }

  /* --------------------------------------------------------- lines & runs */
  const changesFor = (sid) => V.db.where('payChanges', (c) => c.schoolId === sid);
  /** One payroll line per on-roll staff member for month mk. */
  function lines(mk = MK, sidList = sids()) {
    const run = runKv(); const out = [];
    const arrearsOn = run.arrears === MK;
    sidList.forEach((sid) => {
      const sc = sch(sid); const rc = run.c[sid]; const ch = changesFor(sid);
      const exitOf = {}; ch.filter((c) => c.kind === 'exit').forEach((c) => (exitOf[c.staffId] = c));
      V.db.where('staff', (s) => s.schoolId === sid && onRolls(s, mk)).forEach((s) => {
        const D = daysIn(mk); let worked = D;
        const jd = V.parseISO(s.joined); if (mkOf(jd) === mk) worked = D - jd.getDate() + 1;
        const ex = exitOf[s.id]; const exitHere = ex && ex.lwd.slice(0, 7) === mk;
        if (ex && ex.lwd.slice(0, 7) < mk) return;
        if (exitHere) worked = Math.min(worked, +ex.lwd.slice(8));
        let lop = mk === MK && rc.lop[s.id] != null ? rc.lop[s.id] : lopOf(s, mk);
        if (mk === MK && s.today === 'A' && rc.lop[s.id] == null) lop += 0; // today's absence lands in next month
        const extras = [];
        if (exitHere) {
          const el = s.leave ? Math.min(30, s.leave.el) : 0; const per = Math.round((s.salary * 0.5) / 26);
          if (el) extras.push({ label: `Leave encashment (${el} EL)`, amt: el * per });
          const short = Math.max(0, ex.notice - ex.served); if (short && ex.status !== 'Waived') extras.push({ label: `Notice shortfall (${short} days)`, amt: -Math.round((s.salary / 30) * short) });
        }
        const loans = V.db.where('staffLoans', (l) => l.staffId === s.id && l.status === 'Active' && l.paid < l.tenure);
        const da = s.type !== 'Teaching' || true;
        const bonusEl = mk.endsWith('-10') && s.salary <= ESI_CEIL ? Math.round(Math.min(s.salary * 0.5, 7000) * 0.0833 * 12) : 0;
        const pc = V.payCalc(s.salary, { state: sc.state, days: D, paid: Math.max(0, worked - lop), daRev: da && arrearsOn && mk === MK, arrears: arrearsOn && mk === MK ? Math.round(s.salary * 0.4 * 0.04 * 4) : 0, bonus: bonusEl, loan: mk === MK ? V.sum(loans, (l) => l.emi) : 0, extras, esiCont: arrearsOn && s.salary <= ESI_CEIL });
        out.push({ s, sid, pc, lop, worked, D, exit: exitHere ? ex : null, joiner: mkOf(jd) === mk, held: mk === MK && rc.held.includes(s.id), loans });
      });
    });
    return out;
  }
  const totals = (L) => { const t = { n: L.length, gross: 0, earned: 0, ded: 0, net: 0, pf: 0, erPf: 0, esi: 0, erEsi: 0, tds: 0, pt: 0, loan: 0, gratuity: 0, lop: 0, held: 0, heldAmt: 0 }; L.forEach((l) => { const p = l.pc; t.gross += p.gross; t.earned += p.earned; t.ded += p.ded; t.net += p.net; t.pf += p.pf; t.erPf += p.erPf; t.esi += p.esi; t.erEsi += p.erEsi; t.tds += p.tds; t.pt += p.pt; t.loan += p.loan; t.gratuity += p.gratuity; t.lop += l.lop; if (l.held) { t.held++; t.heldAmt += p.net; } }); t.employer = t.erPf + t.erEsi + t.gratuity; t.cost = t.earned + t.employer; return t; };

  /* ----------------------------------------------------------- anomalies */
  function anomalies(sidList = sids()) {
    const run = runKv(); const out = [];
    sidList.forEach((sid) => {
      const rc = run.c[sid]; if (rc.step < 1) return;
      const past = rc.step > 1;
      changesFor(sid).forEach((c) => {
        const s = V.db.get('staff', c.staffId); if (!s) return;
        const key = c.id; const res = rc.res[key] || (past || c.status !== 'Pending' ? c.status.toLowerCase() : null);
        if (c.kind === 'revision') {
          const pct = Math.round((c.to / c.from - 1) * 100); if (pct <= 20) return;
          if (c.typo) { const fix = Math.round((c.from * 1.08) / 100) * 100; out.push({ key, sid, s, c, tone: 'bad', icon: 'alert', title: `${s.name}: ${inr(c.from)} → ${inr(c.to)} (+${pct}%)`, detail: `${c.reason} · ${roleLine(s)} · ${short(sid)}`, ai: `Almost certainly an extra zero — the ${s.role} band tops out at ${inr(bandOf(s.role)[1] * (MUL[sid] || 1))}. Suggest ${inr(fix)} (+8% merit).`, res, acts: [['Apply AI fix', 'fix', 'ai'], ['Hold', 'hold', 'ghost']], fix }); }
          else out.push({ key, sid, s, c, tone: 'warn', icon: 'trending-up', title: `${s.name}: +${pct}% revision`, detail: `${inr(c.from)} → ${inr(c.to)} · ${c.reason} · ${short(sid)}`, ai: `Within the PGT band (${inrc(bandOf('PGT')[0] * (MUL[sid] || 1))}–${inrc(bandOf('PGT')[1] * (MUL[sid] || 1))}); re-designation letter on file. Safe to accept.`, res, acts: [['Accept', 'accept', 'soft'], ['Hold', 'hold', 'ghost']] });
        }
        if (c.kind === 'bank') out.push({ key, sid, s, c, tone: 'bad', icon: 'lock', title: `${s.name}: bank account changed ${V.daysBetween(c.at, V.today)} day${V.daysBetween(c.at, V.today) === 1 ? '' : 's'} before payroll`, detail: `••${c.from} → ••${c.to} via ${c.via} · ${roleLine(s)} · ${short(sid)}`, ai: 'Changes this close to a run are the most common payroll-fraud pattern. Confirm by call-back on the number on file before release.', res, acts: [['Verified by call-back', 'accept', 'soft'], ['Hold salary', 'hold', 'ghost']] });
        if (c.kind === 'exit') { const el = Math.min(30, s.leave.el); const sh = Math.max(0, c.notice - c.served); out.push({ key, sid, s, c, tone: 'warn', icon: 'log-out', title: `${s.name}: exit, last day ${V.fmt.date(c.lwd, 'short')}`, detail: `${c.reason} · pay ${+c.lwd.slice(8)} of ${daysIn(MK)} days · ${el} EL to encash${sh ? ` · ${sh}-day notice shortfall` : ''}`, ai: `Full & final settlement computed; gratuity ${V.parseISO(s.joined) < new Date(V.today.getFullYear() - 5, V.today.getMonth(), 1) ? 'payable (5+ years)' : 'not due (under 5 years)'}. ${sh ? 'Shortfall recovered unless the principal waives it.' : 'Notice fully served.'}`, res, acts: [['Include F&F', 'accept', 'soft'], ...(sh ? [['Waive shortfall', 'waive', 'ghost']] : []), ['Hold F&F', 'hold', 'ghost']] }); }
      });
      V.db.where('staff', (s) => s.schoolId === sid && onRolls(s)).forEach((s) => {
        const lop = rc.lop[s.id] != null ? rc.lop[s.id] : lopOf(s, MK);
        if (lopOf(s, MK) >= 3) { const key = 'lop-' + s.id; out.push({ key, sid, s, tone: 'warn', icon: 'clock', title: `${s.name}: ${lopOf(s, MK)} days loss of pay`, detail: `No biometric punches and no leave applied · ${roleLine(s)} · ${short(sid)} · usual LOP is 0`, ai: `${s.type === 'Teaching' ? 'Two of these days overlap the Class 8 field trip — likely on duty, not absent.' : 'Supervisor note says “on night shift at hostel gate” — punches may be on the hostel device.'} Confirm before deducting ${inr(Math.round((s.salary / 30) * lop))}.`, res: rc.res[key] || (past ? 'accepted' : null), acts: [['Confirm LOP', 'accept', 'soft'], ['Mark on duty', 'od', 'ghost']] }); }
        if (s.joined.slice(0, 7) === MK) { const key = 'join-' + s.id; out.push({ key, sid, s, tone: 'info', icon: 'user-plus', title: `${s.name}: new joiner, pro-rated`, detail: `Joined ${V.fmt.date(s.joined, 'short')} · ${daysIn(MK) - V.parseISO(s.joined).getDate() + 1} of ${daysIn(MK)} days · ${roleLine(s)} · ${short(sid)}`, ai: 'UAN linked; bank details verified with a cancelled cheque. First salary goes with this run.', res: rc.res[key] || (past ? 'accepted' : null), acts: [['Accept', 'accept', 'soft']] }); }
      });
    });
    return out;
  }
  function resolve(a, how) {
    const run = runKv(); const rc = run.c[a.sid]; const s = a.s;
    rc.res[a.key] = how === 'od' ? 'fixed' : how === 'waive' ? 'accepted' : how;
    let msg = '';
    if (a.c && a.c.kind === 'revision') { if (how === 'accept') { s.salary = a.c.to; a.c.status = 'Accepted'; msg = `Revision accepted — ${s.name} now ${inr(a.c.to)}`; } if (how === 'fix') { s.salary = a.fix; a.c.status = 'Corrected'; a.c.to = a.fix; msg = `Corrected ${s.name} to ${inr(a.fix)} — the extra zero is gone`; } }
    if (a.c && a.c.kind === 'bank' && how === 'accept') { a.c.status = 'Accepted'; msg = `Bank change for ${s.name} verified by call-back`; }
    if (a.c && a.c.kind === 'exit') { if (how === 'waive') { a.c.status = 'Waived'; msg = `Notice shortfall waived for ${s.name}; F&F included`; } else if (how === 'accept') { a.c.status = 'Accepted'; msg = `F&F for ${s.name} included in this run`; } }
    if (how === 'od') { rc.lop[s.id] = 0; msg = `${s.name} marked on duty — LOP reversed`; }
    if (how === 'accept' && !msg) msg = a.key.startsWith('lop') ? `LOP confirmed for ${s.name}` : `Accepted — ${s.name}`;
    if (how === 'hold') { if (!rc.held.includes(s.id)) rc.held.push(s.id); if (a.c) a.c.status = 'Held'; msg = `${s.name}’s salary held — excluded from the bank file`; }
    V.save();
    V.log(`Payroll ${mName(MK)}: ${msg}`, { module: 'payroll', schoolId: a.sid });
    return msg;
  }

  /* ------------------------------------------------------------ payslip */
  const slipHtml = (l, mk, forPrint) => {
    const s = l.s, p = l.pc, sc = sch(s.schoolId); const prof = V.staffProfile ? V.staffProfile(s) : { pan: 'XXXXX0000X', uan: '—', acct: acct(s) }; const rg = reg(sc);
    const earn = [['Basic', p.basic], ['Dearness allowance', p.da], ['House rent allowance', p.hra], ['Transport allowance', p.ta], ['Special allowance', p.special]].concat(p.arrears ? [['DA arrears (Jul–Oct)', p.arrears]] : []).concat(p.bonus ? [['Statutory bonus', p.bonus]] : []).concat(p.extras.filter((x) => x.amt > 0).map((x) => [x.label, x.amt]));
    const ded = [['Provident fund (12%)', p.pf], ['ESI (0.75%)', p.esi], ['Professional tax', p.pt], ['Income tax (TDS)', p.tds]].concat(p.loan ? [['Loan / advance EMI', p.loan]] : []).concat(p.extras.filter((x) => x.amt < 0).map((x) => [x.label, -x.amt])).filter(([k, v]) => v || /Provident|TDS/.test(k));
    const n = Math.max(earn.length, ded.length);
    const row = (i) => `<tr><td>${earn[i] ? esc(earn[i][0]) : ''}</td><td class="r" style="padding-right:22px">${earn[i] ? V.fmt.num(earn[i][1]) : ''}</td><td>${ded[i] ? esc(ded[i][0]) : ''}</td><td class="r">${ded[i] ? V.fmt.num(ded[i][1]) : ''}</td></tr>`;
    const info = [['Employee', `${esc(s.name)} · ${esc(s.empId)}`], ['Designation', esc(roleLine(s))], ['Date of joining', V.fmt.date(s.joined)], ['PAN · UAN', `${esc(prof.pan)} · ${esc(prof.uan)}`], ['Bank', `Salary account ••${esc(prof.acct)}`], ['Days paid', `${p.paid} of ${p.days}${l.lop ? ` (${l.lop} LOP)` : ''}`]];
    const head = forPrint ? `<div style="display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:14px"><div><h2 style="font-size:18px">${esc(sc.name)}, ${esc(sc.campus)}</h2><div style="color:#555">${esc(sc.city)} · A unit of Aranya Education Society · PF ${rg.pf} · TAN ${rg.tan}</div></div><div style="text-align:right"><b>Payslip</b><br>${mName(mk)}</div></div>` : '';
    return `${head}<div class="${forPrint ? '' : 'pr-slip'}">${forPrint ? '' : `<div class="row between" style="margin-bottom:10px"><div><h4>Payslip · ${mName(mk)}</h4><div class="muted" style="font-size:12px">${esc(sc.name)}, ${esc(sc.campus)} · PF ${rg.pf}</div></div>${l.held ? V.ui.badge('On hold', 'warn') : V.ui.badge(mk === MK ? 'Draft' : 'Paid', mk === MK ? 'brand' : 'good')}</div>`}
      <table style="margin-bottom:12px">${info.map(([k, v], i) => (i % 2 ? '' : `<tr><td style="color:${forPrint ? '#666' : 'var(--ink-3)'};width:17%">${k}</td><td style="width:33%">${v}</td><td style="color:${forPrint ? '#666' : 'var(--ink-3)'};width:17%">${info[i + 1][0]}</td><td>${info[i + 1][1]}</td></tr>`)).join('')}</table>
      <table><thead><tr><th style="text-align:left">Earnings</th><th style="text-align:right;padding-right:22px">₹</th><th style="text-align:left">Deductions</th><th style="text-align:right">₹</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => row(i)).join('')}<tr class="t"><td>Total earnings</td><td class="r" style="padding-right:22px">${V.fmt.num(p.earned)}</td><td>Total deductions</td><td class="r">${V.fmt.num(p.ded)}</td></tr></tbody></table>
      <div class="pr-net"><div><div class="${forPrint ? '' : 'muted'}" style="font-size:12px">Net pay</div><div style="font-size:12px">Rupees ${words(p.net)} only</div></div><b>${inr(p.net)}</b></div>
      <p style="font-size:11.5px;margin-top:12px;color:${forPrint ? '#666' : 'var(--ink-3)'}">Employer contributions (not part of net pay): PF ${inr(p.erPf)} · ${p.esiOn ? `ESI ${inr(p.erEsi)} · ` : ''}gratuity provision ${inr(p.gratuity)}. Tax under the new regime: projected ${inr(p.annualTax)} for the year on ${inr(p.taxable)} taxable (after ₹75,000 standard deduction).${p.ptNA ? ` Professional tax is not levied in ${esc(sc.state)}.` : ''}</p></div>`;
  };
  const lineFor = (id, mk) => { const s = V.db.get('staff', id); if (!s) return null; return lines(mk, [s.schoolId]).find((l) => l.s.id === id) || null; };
  const explain = (id, mk) => {
    const cur = lineFor(id, mk), prev = lineFor(id, addM(mk, -1)); if (!cur) return 'No payroll line for this month.';
    const s = cur.s; const d = cur.pc.net - (prev ? prev.pc.net : 0);
    const why = [];
    if (prev && cur.lop !== prev.lop) why.push(`loss of pay went from ${prev.lop} to **${cur.lop} day${cur.lop === 1 ? '' : 's'}** (${inr(Math.abs(cur.pc.lopAmt - prev.pc.lopAmt))})`);
    if (cur.pc.arrears) why.push(`**DA arrears** of ${inr(cur.pc.arrears)} for July–October and the DA rate moved to 29% of basic`);
    if (prev && cur.pc.bonus !== prev.pc.bonus) why.push(prev.pc.bonus ? `last month included the **statutory bonus** (${inr(prev.pc.bonus)})` : `this month includes the statutory bonus (${inr(cur.pc.bonus)})`);
    if (prev && cur.pc.loan !== prev.pc.loan) why.push(`loan recovery changed to **${inr(cur.pc.loan)}**`);
    if (cur.exit) why.push(`this is the **final settlement** — ${cur.pc.extras.map((x) => `${x.label.toLowerCase()} ${inr(Math.abs(x.amt))}`).join(', ')}`);
    if (prev && Math.abs(cur.pc.tds - prev.pc.tds) > 10) why.push(`monthly TDS moved to ${inr(cur.pc.tds)}`);
    return `${plain(s.name).split(' ')[0]}’s net pay for ${mName(mk)} is **${inr(cur.pc.net)}**${prev ? `, ${d >= 0 ? 'up' : 'down'} **${inr(Math.abs(d))}** on ${mName(addM(mk, -1), true)}` : ''}. ${why.length ? 'The difference: ' + why.join('; ') + '.' : 'No component changed — the difference is rounding only.'} PF stays at ${inr(cur.pc.pf)} because it is calculated on basic + DA${cur.pc.pfWage >= PF_CEIL ? ', capped at the ₹15,000 wage ceiling' : ''}.`;
  };
  const explainHi = (id, mk) => { const cur = lineFor(id, mk); const prev = lineFor(id, addM(mk, -1)); if (!cur) return ''; return `${mName(mk)} की कुल वेतन राशि **${inr(cur.pc.net)}** है${prev ? `, जो पिछले महीने से **${inr(Math.abs(cur.pc.net - prev.pc.net))}** ${cur.pc.net >= prev.pc.net ? 'अधिक' : 'कम'} है` : ''}। ${cur.lop ? `इस महीने ${cur.lop} दिन का वेतन कटा (LOP)। ` : ''}PF ${inr(cur.pc.pf)} और TDS ${inr(cur.pc.tds)} काटा गया है।`; };

  V.openPayslip = (id, mk = MK) => {
    const s = V.db.get('staff', id); if (!s) return V.toast('Staff record not found', { tone: 'warn' });
    if (s.agency) return V.toast(`${s.name} is paid by ${s.agency} — no school payslip`, { tone: 'info' });
    const months = Array.from({ length: 6 }, (_, i) => addM(MK, -i)).filter((m) => s.joined <= mEnd(m));
    let cur = months.includes(mk) ? mk : MK;
    const d = V.ui.drawer({
      size: 'wide', head: `<div style="margin-right:6px">${V.ui.avatar(s.name, { size: 52 })}</div>`, title: `Payslip — ${esc(s.name)}`, sub: `${esc(roleLine(s))} · ${esc(s.empId)} · ${esc(short(s.schoolId))}`,
      body: `<div class="row between wrap gap-s" style="margin-bottom:14px">${V.ui.seg(months.map((m) => ({ id: m, label: mName(m, true) })), cur, 'ps-m')}<div class="row gap-s">${V.ui.btn('Why did it change?', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'ps-why' })}${V.ui.btn('हिंदी में', { kind: 'ghost', size: 'sm', icon: 'globe', act: 'ps-hi' })}</div></div><div class="pr-sum" id="ps-ai" style="display:none;margin-bottom:14px"></div><div id="ps-body"></div>`,
      actions: [{ label: 'Profile', kind: 'ghost', icon: 'user', keepOpen: true, onClick: () => V.openStaff(s.id, 'pay') }, { label: 'Send on WhatsApp', kind: 'soft', icon: 'send', keepOpen: true, onClick: () => { V.log(`Payslip ${mName(cur)} sent to ${s.name} on WhatsApp`, { module: 'payroll', schoolId: s.schoolId }); V.toast(`Payslip for ${mName(cur, true)} sent to ${s.name} (password: DOB, DDMMYYYY)`, { tone: 'good' }); } }, { label: 'Print', kind: 'primary', icon: 'printer', keepOpen: true, onClick: () => { const l = lineFor(s.id, cur); if (l) { V.ui.print(`Payslip ${mName(cur)} — ${s.name}`, slipHtml(l, cur, true)); V.log(`Printed payslip ${mName(cur)} for ${s.name}`, { module: 'payroll', schoolId: s.schoolId }); } } }],
    });
    const draw = () => { const l = lineFor(s.id, cur); d.el.querySelector('#ps-body').innerHTML = l ? slipHtml(l, cur) : V.ui.empty(`${s.name} was not on rolls in ${mName(cur)}`, 'receipt'); };
    const ai = async (txt) => { const el = d.el.querySelector('#ps-ai'); el.style.display = ''; el.innerHTML = '<div class="shimmer" style="width:90%"></div><div class="shimmer mt-s" style="width:70%"></div>'; await V.ai.think(500, 900); await V.ai.typewrite(el, V.md(txt)); };
    V.bind(d.el, {
      'ps-m': (b) => { cur = b.dataset.v; V.$$('[data-act="ps-m"]', d.el).forEach((x) => x.classList.toggle('on', x === b)); d.el.querySelector('#ps-ai').style.display = 'none'; draw(); },
      'ps-why': () => { ai(explain(s.id, cur)); V.log(`AI explained ${mName(cur)} payslip for ${s.name}`, { module: 'payroll', schoolId: s.schoolId }); },
      'ps-hi': () => ai(explainHi(s.id, cur)),
    });
    draw();
    return d;
  };

  /* -------------------------------------------------------------- forms */
  function loanForm(pre = {}) {
    const pool = V.db.scope('staff', (s) => !s.agency);
    V.ui.form({
      title: 'New salary advance or loan', sub: 'Interest-free advances up to 2 months’ gross; EMIs are recovered through payroll automatically',
      voiceSample: 'salary advance for Rakesh Kumar, amount 30000, 6 months, reason daughter’s college admission',
      values: Object.assign({ type: 'Salary advance', tenure: 6, start: addM(MK, 1), recover: true }, pre),
      fields: [
        { key: 'staff', label: 'Staff member', required: true, aliases: ['for', 'staff', 'employee', 'teacher', 'advance for', 'loan for'], placeholder: 'Start typing a name…' },
        { key: 'type', label: 'Type', type: 'select', options: Object.keys(LOANS), required: true, aliases: ['type', 'kind'] },
        { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['amount', 'rupees', 'of', 'raqam', 'paise'] },
        { key: 'tenure', label: 'Instalments (months)', type: 'number', min: 1, max: 24, required: true, aliases: ['months', 'emis', 'instalments', 'installments', 'kist', 'mahine'] },
        { key: 'start', label: 'Recovery starts', type: 'select', options: [0, 1, 2].map((i) => ({ value: addM(MK, i + 1), label: `${mName(addM(MK, i + 1))} payroll` })), aliases: ['starting', 'recovery from', 'start'] },
        { key: 'reason', label: 'Reason', type: 'textarea', rows: 2, aliases: ['reason', 'because', 'for the', 'wajah'] },
        { key: 'recover', label: 'Recovery', type: 'checkbox', text: 'Deduct EMI from salary', aliases: ['deduct', 'recover'] },
      ],
      submitLabel: 'Sanction', submitIcon: 'check',
      onOpen: (m) => staffDatalist(m, 'staff', pool),
      onSubmit: (v) => {
        const s = findStaff(v.staff, pool); if (!s) { V.toast(`No on-roll staff called “${v.staff}” in ${V.scopeLabel()}`, { tone: 'warn' }); return false; }
        const amount = Math.round(+v.amount || 0); const tenure = V.clamp(Math.round(+v.tenure || 1), 1, 24); const L = LOANS[v.type] || LOANS['Salary advance'];
        if (v.type === 'Salary advance' && amount > s.salary * 2) { V.toast(`Advance capped at 2 months’ gross (${inr(s.salary * 2)}) — try a child education or medical loan`, { tone: 'warn' }); return false; }
        const emi = Math.round((amount * (1 + (L.rate / 100) * (tenure / 12))) / tenure / 10) * 10;
        const net = V.payCalc(s.salary, { state: sch(s.schoolId).state }).net; const exist = V.sum(V.db.where('staffLoans', (l) => l.staffId === s.id && l.status === 'Active'), (l) => l.emi);
        const ln = V.db.add('staffLoans', { schoolId: s.schoolId, staffId: s.id, type: v.type, amount, tenure, emi, rate: L.rate, paid: 0, start: v.start, status: 'Active', reason: v.reason || '—', requested: V.iso(V.today), approvedBy: V.role().name });
        V.log(`Sanctioned ${v.type.toLowerCase()} of ${inr(amount)} to ${s.name} — ${tenure} × ${inr(emi)}`, { module: 'payroll', schoolId: s.schoolId });
        V.toast(`${inr(amount)} sanctioned to **${s.name}** · EMI ${inr(emi)} from ${mName(v.start, true)}${(exist + emi) / net > 0.4 ? ' · AI: total EMIs now exceed 40% of net pay' : ''}`, { tone: (exist + emi) / net > 0.4 ? 'warn' : 'good' });
        V.refresh(); return ln;
      },
    });
  }
  function reviseForm(pre = {}) {
    const pool = V.db.scope('staff', (s) => !s.agency);
    V.ui.form({
      title: 'Revise salary', sub: 'Revisions over 20% are flagged for a second look in the next payroll run',
      voiceSample: 'revise salary of Neha Gupta to 72000 from 1 January, reason promotion to PGT',
      values: Object.assign({ effective: `${addM(MK, 1)}-01`, reason: 'Annual increment' }, pre),
      fields: [
        { key: 'staff', label: 'Staff member', required: true, aliases: ['salary of', 'for', 'staff', 'teacher', 'employee'] },
        { key: 'gross', label: 'New monthly gross (₹)', type: 'number', required: true, aliases: ['to', 'new salary', 'gross', 'naya salary', 'tankhwah'] },
        { key: 'effective', label: 'Effective from', type: 'date', required: true, aliases: ['from', 'effective', 'w.e.f.', 'with effect from'] },
        { key: 'reason', label: 'Reason', type: 'select', options: ['Annual increment', 'Promotion', 'Re-designation', 'Market adjustment', 'Correction'], aliases: ['reason', 'because'] },
        { key: 'note', label: 'Note for the file', type: 'textarea', rows: 2, aliases: ['note', 'remarks'] },
      ],
      submitLabel: 'Save revision', submitIcon: 'check',
      onOpen: (m) => staffDatalist(m, 'staff', pool),
      onSubmit: (v) => {
        const s = findStaff(v.staff, pool); if (!s) { V.toast(`No on-roll staff called “${v.staff}”`, { tone: 'warn' }); return false; }
        const to = Math.round(+v.gross || 0); if (to < 5000) { V.toast('Enter the new monthly gross in rupees', { tone: 'warn' }); return false; }
        const from = s.salary; const pct = Math.round((to / from - 1) * 100); const big = Math.abs(pct) > 20;
        V.db.add('payChanges', { schoolId: s.schoolId, staffId: s.id, kind: 'revision', from, to, reason: `${v.reason}${v.note ? ' — ' + v.note : ''}`, effective: v.effective, status: big ? 'Pending' : 'Accepted' });
        if (!big) s.salary = to; V.save();
        V.log(`Salary revision for ${s.name}: ${inr(from)} → ${inr(to)} (${pct >= 0 ? '+' : ''}${pct}%) w.e.f. ${V.fmt.date(v.effective)}`, { module: 'payroll', schoolId: s.schoolId });
        V.toast(big ? `${pct >= 0 ? '+' : ''}${pct}% for **${s.name}** queued for the anomaly check before it applies` : `**${s.name}** revised to ${inr(to)} (${pct >= 0 ? '+' : ''}${pct}%) from ${V.fmt.date(v.effective, 'short')}`, { tone: big ? 'warn' : 'good' });
        V.refresh();
      },
    });
  }

  function reviseBand(role) {
    const cur = bandOf(role); const pool = V.db.where('staff', (s) => s.role === role && !s.agency);
    V.ui.form({
      title: `Revise ${role} pay band`, sub: `Base band before the campus factor · ${pool.length} staff on this role`,
      voiceSample: `revise the ${role} band to ${Math.round(cur[0] * 1.05 / 1000)} thousand to ${Math.round(cur[1] * 1.05 / 1000)} thousand from 1 April`,
      values: { min: cur[0], max: cur[1], effective: `${new Date().getFullYear() + 1}-04-01`, reason: 'Annual scale revision' },
      fields: [
        { key: 'min', label: 'Band minimum (₹ / month)', type: 'number', required: true, aliases: ['minimum', 'min', 'from', 'starting', 'kam se kam'] },
        { key: 'max', label: 'Band maximum (₹ / month)', type: 'number', required: true, aliases: ['maximum', 'max', 'to', 'up to', 'zyada se zyada'] },
        { key: 'effective', label: 'Effective from', type: 'date', required: true, aliases: ['effective', 'w.e.f.', 'with effect from', 'starting'] },
        { key: 'reason', label: 'Reason', type: 'select', options: ['Annual scale revision', 'Market benchmark', 'Board resolution', 'Correction'], aliases: ['reason', 'because'] },
      ],
      submitLabel: 'Save band', submitIcon: 'check',
      onSubmit: (v) => {
        const mn = Math.round(+v.min || 0); const mx = Math.round(+v.max || 0);
        if (mn < 5000 || mx <= mn) { V.toast('The maximum has to be above the minimum', { tone: 'warn' }); return false; }
        const k = autoKv(); k.band = k.band || {}; k.band[role] = [mn, mx]; V.save();
        const below = pool.filter((s) => s.salary < mn * (MUL[s.schoolId] || 1));
        V.log(`${role} pay band revised: ${inrc(cur[0])}–${inrc(cur[1])} → ${inrc(mn)}–${inrc(mx)} w.e.f. ${V.fmt.date(v.effective)} (${v.reason})`, { module: 'payroll' });
        if (below.length) V.notify({ title: `${below.length} ${role}${below.length > 1 ? 's' : ''} below the new band`, text: `After the ${role} band revision, ${below.length} staff sit under the minimum`, href: 'payroll/structure', tone: 'warn', icon: 'scale' });
        V.toast(`**${role}** band is now ${inrc(mn)}–${inrc(mx)}${below.length ? ` · ${below.length} staff below the new minimum` : ''}`, { tone: below.length ? 'warn' : 'good', action: below.length ? { label: 'Revise them', run: () => reviseForm({ staff: below[0].name, gross: Math.round(mn * (MUL[below[0].schoolId] || 1) / 100) * 100, reason: 'Market adjustment' }) } : null });
        V.refresh();
      },
    });
  }

  /* -------------------------------------------------------- automations */
  const autoKv = () => V.kv('payrollAuto', {});
  const bandOf = (role) => ((autoKv().band || {})[role]) || BAND[role];
  const AUTO = {
    'pay-att': { title: 'Attendance sync', when: 'Daily · 8:00 pm', icon: 'clock', desc: 'Pulls punches from the biometric devices, applies the 3-lates = half-day rule and drafts LOP', run: () => { const n = lines().length; return `Synced ${n} staff · ${V.sum(lines(), (l) => (l.lop ? 1 : 0))} with LOP drafted`; } },
    'pay-anom': { title: 'Anomaly scan', when: 'On every import', icon: 'sparkles', desc: 'Flags joiners, exits, LOP spikes, revisions over 20% and last-minute bank changes', run: () => { const a = anomalies().filter((x) => !x.res); return a.length ? `${a.length} item${a.length > 1 ? 's' : ''} need a decision` : 'Nothing unusual this month'; } },
    'pay-stat': { title: 'Statutory reminders', when: '3 days before each due date', icon: 'bell', desc: 'Reminds accounts about TDS (7th), PF ECR and ESI (15th) and quarterly 24Q with the amount ready', run: () => { const d = dueOn(MK, 7); return `TDS for ${mName(MK, true)} ${leftTxt(d)} — reminder sent to ${V.roles[2].name}`; } },
    'pay-slip': { title: 'Payslip distribution', when: 'After the bank file', icon: 'send', desc: 'Password-protected PDFs on WhatsApp and e-mail; Hindi summary for support staff', run: () => { const run = runKv(); const done = sids().filter((x) => run.c[x].step >= 5); return done.length ? `Payslips sent for ${done.map(short).join(', ')}` : 'Waits for the bank file — no campus has reached it yet'; } },
    'pay-emi': { title: 'EMI recovery', when: 'Every payroll run', icon: 'wallet', desc: 'Deducts active advance and loan EMIs; stops a loan automatically once it is repaid', run: () => { const l = V.db.scope('staffLoans', (x) => x.status === 'Active'); return `${l.length} EMIs (${inr(V.sum(l, (x) => x.emi))}) scheduled for ${mName(MK, true)}`; } },
  };
  const autoPanel = (ids, sub) => V.ui.panel({ title: 'Automations', sub: sub || 'Rules that run without anyone pressing a button', flush: true, cls: 'pr-auto', body: `<div class="list">${ids.map((id) => { const a = AUTO[id]; const last = autoKv()[id]; return `<div class="li"><span class="ico ai">${V.icon(a.icon, 16)}</span><div class="t"><b>${esc(a.title)}</b><small>${esc(a.desc)}</small><small style="margin-top:4px">${esc(a.when)} · last run ${last ? V.fmt.rel(last.at) + ' — ' + esc(last.eff) : 'yesterday 8:00 pm'}</small></div>${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'pay-auto', id })}</div>`; }).join('')}</div>` });
  const runAuto = async (b) => { const a = AUTO[b.dataset.id]; if (!a) return; b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Running…</span>`; await V.ai.think(500, 900); const eff = a.run(); autoKv()[b.dataset.id] = { at: Date.now(), eff }; V.save(); V.log(`Ran automation “${a.title}” — ${eff}`, { module: 'payroll' }); V.toast(`**${a.title}** — ${eff}`, { tone: 'ai' }); V.refresh(); };

  /* ================================================================ RENDER */
  function render(root, ctx) {
    const tab = ctx.sub || 'run';
    const run = runKv(); const S = sids();
    const pendLoans = V.db.scope('staffLoans', (l) => l.status === 'Requested');
    const open = anomalies().filter((a) => !a.res);
    const minStep = Math.min(...S.map((x) => run.c[x].step));
    const pg = V.ui.page(root, {
      title: '<b>Payroll</b>', sub: [`${mName(MK)} run`, `pay date ${V.fmt.date(payDate(MK), 'day')}`, minStep >= 5 ? 'paid' : `step ${minStep + 1} of 5`],
      tabs: [{ id: 'run', label: 'Monthly run', count: open.length || null }, { id: 'payslips', label: 'Payslips' }, { id: 'structure', label: 'Pay structure' }, { id: 'statutory', label: 'Statutory' }, { id: 'loans', label: 'Loans & advances', count: pendLoans.length || null }],
      tab,
      actions: [{ label: 'Revise salary', icon: 'edit', kind: 'ghost', onClick: () => reviseForm() }, { label: 'New advance', icon: 'wallet', kind: 'soft', onClick: () => loanForm() }, { label: minStep >= 4 ? 'Bank file' : 'Continue run', icon: minStep >= 4 ? 'download' : 'play', onClick: () => (tab === 'run' ? document.querySelector('#pr-step') && document.querySelector('#pr-step').scrollIntoView({ behavior: 'smooth', block: 'center' }) : V.go('payroll/run')) }],
    });
    V.bind(root, { 'pay-auto': runAuto, slip: (b) => V.openPayslip(b.dataset.id), sw: (b) => V.setSchool(b.dataset.id) });
    ({ run: tabRun, payslips: tabSlips, structure: tabStructure, statutory: tabStatutory, loans: tabLoans }[tab] || tabRun)(pg, { root, ctx, run, S, open, pendLoans });
  }

  /* ---------------------------------------------------------------- run */
  function tabRun(pg, d) {
    const { run, S } = d;
    const L = lines(); const T = totals(L); const prevL = lines(addM(MK, -1)); const P = totals(prevL);
    const agency = V.db.scope('staff', (s) => !!s.agency);
    const A = anomalies(); const open = A.filter((a) => !a.res);
    const minStep = Math.min(...S.map((x) => run.c[x].step)); const atMin = S.filter((x) => run.c[x].step === minStep);
    const tdsDue = dueOn(MK, 7); const tdsFiled = S.every((x) => run.filed[`tds|${x}|${MK}`]);
    const esiX = L.filter((l) => l.s.salary <= ESI_CEIL && l.s.salary + Math.round(l.s.salary * 0.4 * 0.04) > ESI_CEIL);
    const dNet = T.net - P.net;

    V.ai.strip(pg.ai, [
      open.length ? { tone: open.some((a) => a.tone === 'bad') ? 'bad' : 'warn', text: `**${open.length} payroll item${open.length > 1 ? 's' : ''}** need a decision${open.find((a) => a.c && a.c.typo) ? ` — including a salary keyed as **${inr(open.find((a) => a.c && a.c.typo).c.to)}** for a ${open.find((a) => a.c && a.c.typo).s.role}` : ''}. I have a recommendation for each.`, action: { label: 'Apply AI recommendations', icon: 'sparkles', run: () => { let n = 0; open.forEach((a) => { const how = a.c && a.c.typo ? 'fix' : a.c && a.c.kind === 'bank' ? 'hold' : a.key.startsWith('lop') && a.s.type === 'Teaching' ? 'od' : 'accept'; resolve(a, how); n++; }); V.notify({ title: `Payroll anomalies resolved — ${mName(MK, true)}`, text: `${n} items resolved with AI recommendations; bank-change salaries held until call-back.`, tone: 'info', icon: 'sparkles', href: 'payroll' }); setTimeout(V.refresh, 1200); return `${n} resolved — typo corrected, bank changes held for call-back, joiners and exits accepted`; } } } : null,
      !tdsFiled && daysLeft(tdsDue) <= 5 ? { tone: daysLeft(tdsDue) <= 2 ? 'warn' : 'info', text: `TDS of **${inr(T.tds)}** for ${mName(MK, true)} is due **${leftTxt(tdsDue)}** (${V.fmt.date(tdsDue, 'day')}). Late deposit attracts 1.5% interest a month.`, action: { label: 'Generate challan', icon: 'receipt', run: () => { S.forEach((x) => (run.filed[`tds|${x}|${MK}`] = { at: Date.now(), ref: `CIN ${V.today.getFullYear()}${String(V.hash(x + MK) % 1e8).padStart(8, '0')}` })); V.save(); V.log(`TDS challan generated for ${mName(MK)} — ${inr(T.tds)}`, { module: 'payroll' }); setTimeout(V.refresh, 1200); return `Challan for ${inr(T.tds)} generated — pay via net banking; CIN saved to Statutory`; } }, secondary: { label: 'Statutory', go: 'payroll/statutory' } } : null,
      { tone: Math.abs(dNet / (P.net || 1)) > 0.03 ? 'warn' : 'good', text: `Net payable is **${inrc(T.net)}**, ${dNet >= 0 ? 'up' : 'down'} **${inrc(Math.abs(dNet))}** (${V.fmt.pct(Math.abs(dNet) / (P.net || 1), 1)}) on ${mName(addM(MK, -1), true)}. ${P.earned > T.earned ? 'October carried the statutory bonus; ' : ''}${T.lop > P.lop ? `LOP is up to ${T.lop} days; ` : `LOP ${T.lop} days; `}${run.arrears === MK ? 'DA arrears are included.' : 'DA arrears are not yet included.'}`, action: { label: 'Draft note for the Society', icon: 'file', run: () => { V.log(`Drafted payroll variance note for ${mName(MK)} (${inrc(dNet)})`, { module: 'payroll' }); V.notify({ title: `Variance note — ${mName(MK, true)} payroll`, text: `Net ${inrc(T.net)} (${dNet >= 0 ? '+' : '−'}${inrc(Math.abs(dNet))}). Drivers: LOP, arrears, joiners/exits.`, tone: 'info', icon: 'file', href: 'payroll' }); return 'Variance note drafted and attached to the approval pack'; } } },
      esiX.length && run.esiFlag !== MK ? { tone: 'info', text: `**${esiX.length} staff** on ESI cross ₹21,000 once the July DA revision lands. ESI continues until the contribution period ends in March — then they drop out and need group health cover.`, action: { label: 'Flag for April review', icon: 'bell', run: () => { run.esiFlag = MK; V.save(); V.log(`Flagged ${esiX.length} staff for ESI exit and group-health enrolment in April`, { module: 'payroll' }); return `${esiX.length} staff flagged — reminder set for 1 April`; } } } : null,
    ].filter(Boolean).slice(0, 4));

    const stepCls = (i) => (i < minStep ? 'done' : i === minStep ? 'cur' : '');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Net payable', value: T.net, fmt: 'inrc', sub: `${T.n} staff${T.held ? ` · ${T.held} held` : ''}`, icon: 'wallet' },
      { label: 'Gross earnings', value: T.earned, fmt: 'inrc', sub: `${T.lop} LOP days · ${inrc(V.sum(L, (l) => l.pc.lopAmt))} cut`, icon: 'rupee' },
      { label: 'Deductions', value: T.ded, fmt: 'inrc', sub: `PF ${inrc(T.pf)} · TDS ${inrc(T.tds)}`, icon: 'minus' },
      { label: 'Employer PF / ESI', value: T.erPf + T.erEsi, fmt: 'inrc', sub: `+ gratuity ${inrc(T.gratuity)}`, icon: 'building' },
      { label: 'Cost to school', value: T.cost, fmt: 'inrc', delta: V.fmt.pct((T.cost - P.cost) / (P.cost || 1), 1).replace(/^/, T.cost >= P.cost ? '+' : '−').replace('−-', '−'), tone: T.cost > P.cost ? 'warn' : 'neutral', sub: `vs ${mName(addM(MK, -1), true)}`, icon: 'pie' },
    ])}
      <section class="panel mt" id="pr-step"><div class="panel-h"><div><h3>${mName(MK)} payroll${V.isGroup() ? ' · all campuses' : ''}</h3><p>Pay date ${V.fmt.date(payDate(MK), 'day')} (${leftTxt(payDate(MK))}) · prepared by ${esc(V.roles[2].name)}, Accounts${V.isGroup() && atMin.length < S.length ? ` · ${atMin.map(short).join(', ')} at step ${minStep + 1}` : ''}</p></div><div class="row gap-s">${minStep >= 5 ? V.ui.badge('Paid', 'good') : V.ui.badge(`Step ${minStep + 1} · ${STEPS[minStep][0]}`, 'brand')}</div></div>
        <div class="panel-b"><div class="pr-steps">${STEPS.map(([t, sub], i) => `<div class="pr-st ${stepCls(i)}"><i>${i < minStep ? V.icon('check', 13) : i + 1}</i><div style="min-width:0"><b>${t}</b><small>${sub}</small></div></div>`).join('')}</div><div class="pr-body" id="pr-sb"></div></div></section>
      ${V.isGroup() ? `<div class="mt">${V.ui.panel({ title: 'Campus comparison', sub: `${mName(MK)} · click a campus to run its payroll on its own`, flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th>Progress</th><th class="r">On payroll</th><th class="r">Gross</th><th class="r">Deductions</th><th class="r">Net pay</th><th class="r">Cost / staff</th><th class="r">Open items</th></tr></thead><tbody>${V.schools().map((sc) => { const l = L.filter((x) => x.sid === sc.id); const t = totals(l); const st = run.c[sc.id].step; return `<tr class="clk" data-act="sw" data-id="${sc.id}"><td><div class="who"><span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;background:${sc.color}">${sc.code}</span><div><b>${esc(sc.short)}</b><small>${esc(sc.state)}</small></div></div></td><td><span class="pr-mini">${STEPS.map((_, i) => `<i class="${i < st ? 'd' : i === st ? 'c' : ''}"></i>`).join('')}</span> <span class="muted" style="font-size:12px;margin-left:6px">${st >= 5 ? 'Paid' : STEPS[st][0]}</span></td><td class="r num">${t.n}</td><td class="r num">${inrc(t.earned)}</td><td class="r num">${inrc(t.ded)}</td><td class="r num"><b style="font-weight:600">${inrc(t.net)}</b></td><td class="r num">${inrc(t.cost / (t.n || 1))}</td><td class="r">${(() => { const n = A.filter((a) => a.sid === sc.id && !a.res).length; return n ? V.ui.badge(String(n), 'warn') : '<span class="muted">—</span>'; })()}</td></tr>`; }).join('')}</tbody></table></div>` })}</div>` : ''}
      <div class="grid g-32 mt">${V.ui.panel({ title: 'Payroll cost, last 8 months', sub: 'Net pay, staff deductions and employer contributions', body: '<div class="chart" id="pr-c1"></div>' })}${V.ui.panel({ title: 'Where the money goes', sub: `${mName(MK)} cost to school`, body: '<div id="pr-c2"></div>' })}</div>
      <section class="panel mt" id="pr-reg"></section>
      <div class="mt">${autoPanel(['pay-att', 'pay-anom', 'pay-emi', 'pay-slip'])}</div>`;

    drawStep(pg.body.querySelector('#pr-sb'), { L, T, P, A, open, minStep, atMin, agency });

    const months = Array.from({ length: 8 }, (_, i) => addM(MK, i - 7));
    const trend = months.map((m, i) => { if (m === MK) return T; const r = V.seeded(V.hash(m + (V.isGroup() ? 'g' : V.state.ui.school))); const f = (1 - 0.0032 * (7 - i)) * r.float(0.993, 1.006); const bonus = m.endsWith('-10') ? V.sum(L, (l) => (l.s.salary <= ESI_CEIL ? Math.round(Math.min(l.s.salary * 0.5, 7000) * 0.0833 * 12) : 0)) : 0; return { net: T.net * f + bonus * 0.98 - (run.arrears === MK ? V.sum(L, (l) => l.pc.arrears) : 0) * f, ded: T.ded * f, employer: T.employer * f }; });
    niceBar(pg.body.querySelector('#pr-c1'), { labels: months.map((m) => mName(m, true).slice(0, 3)), stacked: true, series: [{ name: 'Net pay', values: trend.map((x) => Math.round(x.net)) }, { name: 'Staff deductions', values: trend.map((x) => Math.round(x.ded)), color: 'var(--s4)' }, { name: 'Employer PF/ESI/gratuity', values: trend.map((x) => Math.round(x.employer)), color: 'var(--s3)' }], fmt: (v) => inrc(v), height: 240 });
    V.chart.donut(pg.body.querySelector('#pr-c2'), { items: [['Net pay', T.net - 0], ['PF', T.pf + T.erPf], ['TDS', T.tds], ['ESI', T.esi + T.erEsi], ['Gratuity', T.gratuity], ['Loan EMIs', T.loan]].filter((x) => x[1] > 0).map(([label, value]) => ({ label, value })), center: { value: inrc(T.cost), label: 'cost' }, size: 150, fmt: (v) => inrc(v) });

    V.ui.table(pg.body.querySelector('#pr-reg'), {
      rows: L.map((l) => Object.assign({ id: l.s.id, name: l.s.name, empId: l.s.empId, dept: l.s.dept, role: l.s.role, type: l.s.type, schoolId: l.sid, _l: l })), pageSize: 10, search: 'Search staff, ID, department…', searchKeys: ['name', 'empId', 'dept', 'role'], selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'type', label: 'Type', options: ['Teaching', 'Non-teaching'] }, { key: 'dept', label: 'Department' }, { key: 'flag', label: 'All lines', options: ['LOP', 'Held', 'Joiner / exit', 'Loan EMI', 'TDS'], test: (r, v) => (v === 'LOP' ? r._l.lop > 0 : v === 'Held' ? r._l.held : v === 'Joiner / exit' ? r._l.joiner || !!r._l.exit : v === 'Loan EMI' ? r._l.pc.loan > 0 : r._l.pc.tds > 0) }],
      columns: [
        { key: 'name', label: 'Staff', sort: true, render: (r) => V.ui.who(r.name, `${r.empId} · ${r.role}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`) },
        { key: 'days', label: 'Days', align: 'r', sort: (r) => r._l.pc.paid, render: (r) => `<span class="num">${r._l.pc.paid}/${r._l.D}</span>${r._l.lop ? `<div style="font-size:11.5px;color:var(--warn)">${r._l.lop} LOP</div>` : ''}` },
        { key: 'earned', label: 'Earned', align: 'r', sort: (r) => r._l.pc.earned, render: (r) => `<span class="num">${inr(r._l.pc.earned)}</span>` },
        { key: 'pf', label: 'PF', align: 'r', render: (r) => `<span class="num ink2">${V.fmt.num(r._l.pc.pf)}</span>` },
        { key: 'tds', label: 'TDS', align: 'r', sort: (r) => r._l.pc.tds, render: (r) => `<span class="num ink2">${r._l.pc.tds ? V.fmt.num(r._l.pc.tds) : '—'}</span>` },
        { key: 'oth', label: 'Other', align: 'r', render: (r) => { const o = r._l.pc.esi + r._l.pc.pt + r._l.pc.loan - V.sum(r._l.pc.extras.filter((x) => x.amt < 0), (x) => x.amt); return `<span class="num ink2">${o ? V.fmt.num(o) : '—'}</span>`; } },
        { key: 'net', label: 'Net pay', align: 'r', sort: (r) => r._l.pc.net, render: (r) => `<b class="num" style="font-weight:600">${inr(r._l.pc.net)}</b>` },
        { key: 'st', label: 'Status', render: (r) => (r._l.held ? V.ui.badge('Held', 'warn') : r._l.exit ? V.ui.badge('F&F', 'info') : r._l.joiner ? V.ui.badge('Joiner', 'brand') : V.ui.badge('Ready', 'good')) },
        { key: 'x', label: '', w0: true, render: (r) => `<div class="row gap-s">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'receipt', tip: 'Payslip', attrs: 'data-ract="slip"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: r._l.held ? 'play' : 'lock', tip: r._l.held ? 'Release salary' : 'Hold salary', attrs: 'data-ract="hold"' })}</div>` },
      ],
      actions: { slip: (r) => V.openPayslip(r.id), hold: (r) => toggleHold(r._l) },
      onRow: (r) => V.openPayslip(r.id),
      bulk: [{ label: 'Hold salary', icon: 'lock', run: (rows) => { rows.forEach((r) => { if (!r._l.held) toggleHold(r._l, true); }); V.toast(`${rows.length} salaries held`, { tone: 'warn' }); V.refresh(); } }, { label: 'Export register', icon: 'download', run: (rows) => exportRegister(rows.map((r) => r._l)) }],
      toolbarRight: V.ui.btn('Export register', { kind: 'ghost', size: 'sm', icon: 'download', act: 'reg-x' }),
      initialSort: { key: 'net', dir: -1 },
    });
    V.bind(d.root, { 'reg-x': () => exportRegister(L) });
  }
  function toggleHold(l, quiet) {
    const rc = runKv().c[l.sid]; const i = rc.held.indexOf(l.s.id);
    if (i >= 0) rc.held.splice(i, 1); else rc.held.push(l.s.id);
    V.save(); V.log(`${i >= 0 ? 'Released' : 'Held'} ${mName(MK)} salary of ${l.s.name}`, { module: 'payroll', schoolId: l.sid });
    if (!quiet) { V.toast(`${l.s.name}: salary ${i >= 0 ? 'released' : 'held — excluded from the bank file'}`, { tone: i >= 0 ? 'good' : 'warn' }); V.refresh(); }
  }
  function exportRegister(L) {
    const cols = ['Emp ID', 'Name', 'Campus', 'Role', 'Days paid', 'LOP', 'Basic', 'DA', 'HRA', 'Transport', 'Special', 'Arrears', 'Earned', 'PF', 'ESI', 'PT', 'TDS', 'Loan', 'Deductions', 'Net', 'Employer PF', 'Employer ESI', 'Status'];
    const rows = L.map((l) => { const p = l.pc; return [l.s.empId, l.s.name, short(l.sid), l.s.role, p.paid, l.lop, p.basic, p.da, p.hra, p.ta, p.special, p.arrears, p.earned, p.pf, p.esi, p.pt, p.tds, p.loan, p.ded, p.net, p.erPf, p.erEsi, l.held ? 'Held' : 'Ready']; });
    download(`salary-register-${MK}.csv`, [cols, ...rows]);
    V.log(`Exported ${mName(MK)} salary register (${L.length} lines)`, { module: 'payroll' }); V.toast(`Salary register exported — ${L.length} lines`, { tone: 'good' });
  }
  const download = (name, rows) => { const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name; a.click(); };

  function drawStep(el, ctx) {
    const { L, T, P, minStep, atMin, agency } = ctx; const run = runKv();
    const who = atMin.map(short).join(', ');
    const advance = (to, msg) => { atMin.forEach((x) => (run.c[x].step = Math.max(run.c[x].step, to))); V.save(); V.log(`Payroll ${mName(MK)} — ${msg}${V.isGroup() ? ` (${who})` : ''}`, { module: 'payroll', schoolId: V.isGroup() ? undefined : atMin[0] }); };
    const stat = (items) => `<div class="pr-stat">${items.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
    const bindStep = (map) => V.bind(el, map);
    if (minStep === 0) {
      const lopStaff = L.filter((l) => atMin.includes(l.sid) && l.lop);
      el.innerHTML = `${stat([['Staff on rolls', V.fmt.num(L.filter((l) => atMin.includes(l.sid)).length)], ['Biometric devices', `${atMin.length * 4} online`], ['LOP days drafted', V.fmt.num(V.sum(lopStaff, (l) => l.lop))], ['Agency staff (billed by vendor)', V.fmt.num(agency.filter((s) => atMin.includes(s.schoolId)).length)]])}
        <div class="row between mt"><p class="muted" style="font-size:13px;max-width:640px">Punches for 1–${daysIn(MK)} ${V.MONTHS[mDate(MK).getMonth()]} are pulled from the gate and staff-room devices. Three late marks make a half day; approved leave and on-duty entries are netted off before LOP is drafted.</p>${V.ui.btn(`Import attendance${V.isGroup() ? ` · ${who}` : ''}`, { kind: 'primary', icon: 'download', act: 'st-imp' })}</div>`;
      bindStep({ 'st-imp': async (b) => { b.classList.add('busy'); await V.ai.think(700, 1100); advance(1, `attendance imported, ${V.sum(lopStaff, (l) => l.lop)} LOP days drafted`); V.toast(`Attendance imported for ${who} — ${lopStaff.length} staff with LOP; AI anomaly check ran`, { tone: 'good' }); V.refresh(); } });
    }
    if (minStep === 1) {
      const A = ctx.A.filter((a) => atMin.includes(a.sid)); const open = A.filter((a) => !a.res);
      el.innerHTML = `<div class="row between" style="margin-bottom:6px"><b style="font-size:13.5px">${open.length ? `${open.length} of ${A.length} items need a decision` : `All ${A.length} items resolved`}</b>${open.length ? V.ui.btn('Apply all AI recommendations', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'an-all' }) : ''}</div>
        <div class="list pr-an" style="margin:0 -20px">${A.map((a) => `<div class="li"><span class="ico ${a.res ? 'good' : a.tone === 'bad' ? 'bad' : a.tone === 'info' ? 'info' : 'warn'}">${V.icon(a.res ? 'check' : a.icon, 16)}</span><div class="t" style="min-width:0"><b>${esc(a.title)}</b><small>${esc(a.detail)}</small>${a.res ? '' : `<div class="ai-s"><span class="orb sm" style="flex:none;margin-top:2px"></span><span>${esc(a.ai)}</span></div>`}</div><div class="acts">${a.res ? V.ui.badge(V.cap(a.res === 'fixed' ? 'corrected' : a.res), a.res === 'held' ? 'warn' : 'good') : a.acts.map(([lab, how, kind]) => V.ui.btn(lab, { kind, size: 'xs', act: 'an-do', id: a.key, attrs: `data-how="${how}"` })).join('')}</div></div>`).join('') || `<div class="li">${V.ui.empty('Nothing unusual this month', 'check-circle')}</div>`}</div>
        <div class="row between mt"><p class="muted" style="font-size:12.5px">Checks: new joiners, exits & F&F, LOP spikes (3+ days), revisions above 20%, bank changes within 7 days of the run.</p>${V.ui.btn('Continue to review', { kind: open.length ? 'soft' : 'primary', icon: 'arrow-right', act: 'an-next' })}</div>`;
      bindStep({
        'an-do': (b) => { const a = A.find((x) => x.key === b.dataset.id); if (!a) return; const msg = resolve(a, b.dataset.how); V.toast(msg, { tone: b.dataset.how === 'hold' ? 'warn' : 'good' }); V.refresh(); },
        'an-all': () => { open.forEach((a) => resolve(a, a.c && a.c.typo ? 'fix' : a.c && a.c.kind === 'bank' ? 'hold' : a.key.startsWith('lop') && a.s.type === 'Teaching' ? 'od' : 'accept')); V.toast(`${open.length} items resolved with AI recommendations`, { tone: 'ai' }); V.refresh(); },
        'an-next': async () => { if (open.length && !(await V.ui.confirm({ title: `${open.length} items still open`, text: 'Their salaries will be held and left out of the bank file until someone decides. Continue?', yes: 'Hold & continue' }))) return; open.forEach((a) => resolve(a, 'hold')); advance(2, 'anomaly check complete'); V.toast('Anomaly check complete — on to review', { tone: 'good' }); V.refresh(); },
      });
    }
    if (minStep === 2) {
      const LL = L.filter((l) => atMin.includes(l.sid)); const t = totals(LL); const p = totals(lines(addM(MK, -1), atMin));
      const byDept = Object.entries(V.groupBy(LL, (l) => (l.s.type === 'Teaching' ? (['Principal', 'Vice Principal', 'Coordinator'].includes(l.s.role) ? 'Leadership' : 'Teachers') : ['Driver', 'Bus Attendant'].includes(l.s.role) ? 'Transport' : ['Warden', 'Mess Staff'].includes(l.s.role) ? 'Hostel & mess' : 'Admin & support'))).map(([k, l]) => [k, totals(l)]).sort((a, b) => b[1].net - a[1].net);
      el.innerHTML = `${stat([['Net this month', inr(t.net)], [`Net ${mName(addM(MK, -1), true)}`, inr(p.net)], ['Change', `${t.net >= p.net ? '+' : '−'}${inr(Math.abs(t.net - p.net))}`], ['Held salaries', t.held ? `${t.held} · ${inrc(t.heldAmt)}` : 'None']])}
        <div class="grid g2 mt" style="gap:18px"><div><table class="tbl"><thead><tr><th>Group</th><th class="r">Staff</th><th class="r">Earned</th><th class="r">Net</th></tr></thead><tbody>${byDept.map(([k, x]) => `<tr><td>${esc(k)}</td><td class="r num">${x.n}</td><td class="r num">${inrc(x.earned)}</td><td class="r num">${inrc(x.net)}</td></tr>`).join('')}</tbody></table></div>
        <div><div class="row between"><b style="font-size:13.5px">AI variance summary</b>${V.ui.btn('Summarise changes', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'rv-ai' })}</div><div class="pr-sum mt-s" id="rv-sum">Vidyora explains every rupee of difference against last month so the approver doesn’t have to.</div></div></div>
        <div class="row between mt"><p class="muted" style="font-size:12.5px">Review is recorded against your name in the audit log.</p>${V.ui.btn('Mark reviewed', { kind: 'primary', icon: 'check', act: 'rv-ok' })}</div>`;
      bindStep({
        'rv-ai': async (b) => { const box = el.querySelector('#rv-sum'); b.classList.add('busy'); box.innerHTML = '<div class="shimmer" style="width:92%"></div><div class="shimmer mt-s" style="width:76%"></div>'; await V.ai.think(600, 1000); const lopD = t.lop - p.lop; const joiners = LL.filter((l) => l.joiner).length; const exits = LL.filter((l) => l.exit).length; const arr = V.sum(LL, (l) => l.pc.arrears); const bonusPrev = V.sum(lines(addM(MK, -1), atMin), (l) => l.pc.bonus); await V.ai.typewrite(box, V.md(`Net pay is **${inr(t.net)}** against **${inr(p.net)}** in ${mName(addM(MK, -1), true)} — ${t.net >= p.net ? 'up' : 'down'} **${inr(Math.abs(t.net - p.net))}**. ${bonusPrev ? `October included **${inr(bonusPrev)}** of statutory bonus that does not repeat. ` : ''}${arr ? `DA arrears add **${inr(arr)}** this month. ` : ''}LOP ${lopD >= 0 ? 'rose' : 'fell'} by **${Math.abs(lopD)} days** (${t.lop} in all)${exits ? `; **${exits} exit${exits > 1 ? 's' : ''}** are settled with leave encashment` : ''}${joiners ? `; ${joiners} joiner${joiners > 1 ? 's are' : ' is'} pro-rated` : ''}. Loan recovery is **${inr(t.loan)}**. ${t.held ? `**${t.held} salar${t.held > 1 ? 'ies' : 'y'}** (${inr(t.heldAmt)}) stay on hold.` : 'Nothing is on hold.'} No line moved more than 20% without an approved reason.`)); b.classList.remove('busy'); V.log(`AI variance summary for ${mName(MK)} payroll`, { module: 'payroll' }); },
        'rv-ok': () => { advance(3, 'reviewed'); V.toast(`Reviewed — ${who} sent for approval`, { tone: 'good' }); V.notify({ title: `Payroll ready for approval — ${mName(MK, true)}`, text: `${who}: net ${inrc(t.net)} for ${t.n} staff.`, tone: 'info', icon: 'wallet', href: 'payroll' }); V.refresh(); },
      });
    }
    if (minStep === 3) {
      const LL = L.filter((l) => atMin.includes(l.sid)); const t = totals(LL); const canApprove = ['principal', 'chairman'].includes(V.role().id);
      const apv = V.db.find('approvals', (a) => a.type === 'Payroll' && a.ref === `${MK}|${atMin.join(',')}`);
      if (apv && apv.status === 'Approved') { advance(4, `approved by ${apv.decidedBy}`); setTimeout(V.refresh, 30); return; }
      el.innerHTML = `${stat([['Net to transfer', inr(t.net - t.heldAmt)], ['Staff paid', `${t.n - t.held} of ${t.n}`], ['Statutory to remit', inrc(t.pf + t.erPf + t.esi + t.erEsi + t.tds)], ['Approver', canApprove ? V.role().name : V.roles[1].name]])}
        <div class="row between mt"><p class="muted" style="font-size:13px;max-width:620px">${canApprove ? `You’re approving as ${esc(V.roleLabel())}. Approval locks the register; changes after this need a supplementary run.` : apv ? `Sent to ${esc(V.roles[1].name)} ${V.fmt.rel(apv.at)} — it’s in her approval queue on the Command Center.` : `Your role (${esc(V.role().label)}) prepares payroll; the principal or chairman approves it.`}</p>${canApprove ? V.ui.btn(`Approve ${inrc(t.net - t.heldAmt)}`, { kind: 'primary', icon: 'check', act: 'ap-ok' }) : apv ? V.ui.badge('Awaiting approval', 'warn') : V.ui.btn('Send for approval', { kind: 'primary', icon: 'send', act: 'ap-send' })}</div>`;
      bindStep({
        'ap-ok': async () => { if (!(await V.ui.confirm({ title: `Approve ${mName(MK)} payroll?`, text: `${inr(t.net - t.heldAmt)} to ${t.n - t.held} staff${V.isGroup() ? ` across ${who}` : ''}. The register locks after approval.`, yes: 'Approve' }))) return; advance(4, `approved ${inr(t.net - t.heldAmt)}`); V.notify({ title: `Payroll approved — ${mName(MK, true)}`, text: `${inrc(t.net - t.heldAmt)} for ${t.n - t.held} staff. Bank file can be generated.`, tone: 'good', icon: 'check', href: 'payroll' }); V.toast('Payroll approved — generate the bank file next', { tone: 'good' }); V.refresh(); },
        'ap-send': () => { V.db.add('approvals', { schoolId: atMin.length === 1 ? atMin[0] : null, type: 'Payroll', module: 'payroll', title: `${mName(MK)} payroll · ${who}`, detail: `${inr(t.net - t.heldAmt)} net for ${t.n - t.held} staff · ${t.held} held`, by: V.role().name, ref: `${MK}|${atMin.join(',')}`, amount: t.net - t.heldAmt, status: 'Pending', at: Date.now() }); V.log(`Sent ${mName(MK)} payroll for approval (${who})`, { module: 'payroll' }); V.notify({ title: `Approve payroll — ${mName(MK, true)}`, text: `${who}: ${inrc(t.net - t.heldAmt)} for ${t.n - t.held} staff.`, tone: 'warn', icon: 'wallet', href: 'dashboard' }); V.toast(`Sent to ${V.roles[1].name} for approval`, { tone: 'good' }); V.refresh(); },
      });
    }
    if (minStep === 4) {
      const LL = L.filter((l) => atMin.includes(l.sid) && !l.held); const t = totals(LL);
      el.innerHTML = `${stat([['Transfers', V.fmt.num(LL.length)], ['Amount', inr(t.net)], ['Debit account', 'Salary a/c ••4471'], ['Value date', V.fmt.date(payDate(MK), 'day')]])}
        <div class="row between mt"><p class="muted" style="font-size:13px;max-width:620px">The file follows the bank’s bulk-upload format (NEFT within bank, RTGS above ₹2 lakh). Payslips go out on WhatsApp and e-mail as soon as the bank confirms.</p>${V.ui.btn('Generate bank file', { kind: 'primary', icon: 'download', act: 'bk-file' })}</div>`;
      bindStep({ 'bk-file': () => { download(`salary-transfer-${MK}${V.isGroup() ? '' : '-' + atMin[0]}.csv`, [['Sr', 'Employee ID', 'Beneficiary', 'Account (masked)', 'Amount', 'Mode', 'Narration'], ...LL.map((l, i) => [i + 1, l.s.empId, plain(l.s.name), `XXXXXXXX${acct(l.s)}`, l.pc.net, l.pc.net > 200000 ? 'RTGS' : 'NEFT', `SALARY ${mName(MK, true).toUpperCase()}`])]); atMin.forEach((x) => (run.sent[x] = Date.now())); advance(5, `bank file generated — ${LL.length} transfers, ${inr(t.net)}`); V.notify({ title: `Salaries released — ${mName(MK, true)}`, text: `${LL.length} transfers · ${inrc(t.net)}. Payslips are going out on WhatsApp.`, tone: 'good', icon: 'wallet', href: 'payroll/payslips' }); V.toast(`Bank file ready — ${LL.length} transfers · ${inrc(t.net)} · payslips queued`, { tone: 'good' }); V.refresh(); } });
    }
    if (minStep >= 5) {
      el.innerHTML = `<div class="row between"><div class="row" style="gap:14px"><span class="ico good" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center">${V.icon('check-circle', 20)}</span><div><b>${mName(MK)} payroll closed</b><p class="muted" style="font-size:13px">Salaries credited with value date ${V.fmt.date(payDate(MK), 'day')} · payslips sent · statutory filings tracked in the Statutory tab</p></div></div><div class="row gap-s">${V.ui.btn('Payslips', { kind: 'soft', size: 'sm', icon: 'receipt', act: 'go-slips' })}${V.ui.btn('Statutory', { kind: 'soft', size: 'sm', icon: 'shield', act: 'go-stat' })}</div></div>`;
      bindStep({ 'go-slips': () => V.go('payroll/payslips'), 'go-stat': () => V.go('payroll/statutory') });
    }
  }

  /* ------------------------------------------------------------ payslips */
  function tabSlips(pg, d) {
    const months = Array.from({ length: 6 }, (_, i) => addM(MK, -i));
    const mk = months.includes(d.ctx.query.m) ? d.ctx.query.m : MK;
    const L = lines(mk); const T = totals(L); const prev = lines(addM(mk, -1)); const pm = new Map(prev.map((l) => [l.s.id, l]));
    const run = runKv(); const isCur = mk === MK; const sentCampus = isCur ? d.S.filter((x) => run.c[x].step >= 5) : d.S;
    const drops = L.filter((l) => { const p = pm.get(l.s.id); return p && (p.pc.net - l.pc.net) / p.pc.net > 0.05; });
    const lopDrops = drops.filter((l) => l.lop > (pm.get(l.s.id) || {}).lop);
    const explained = (V.kv('payrollAuto', {}).explained || {})[mk];
    V.ai.strip(pg.ai, [
      drops.length && !explained ? { tone: 'warn', text: `**${drops.length} staff** see net pay fall more than 5% vs ${mName(addM(mk, -1), true)}${lopDrops.length ? ` — ${lopDrops.length} because of LOP` : ''}${mk.endsWith('-11') ? ', most because October carried the bonus' : ''}. These usually turn into calls to accounts.`, action: { label: 'Attach a one-line explanation', icon: 'sparkles', run: () => { const k = V.kv('payrollAuto', {}); k.explained = k.explained || {}; k.explained[mk] = Date.now(); V.save(); V.log(`AI explanations attached to ${drops.length} payslips for ${mName(mk)}`, { module: 'payroll' }); return `${drops.length} payslips now carry a personal “why it changed” note in English and Hindi`; } } } : null,
      { tone: 'info', text: `**${L.filter((l) => l.pc.tds).length} staff** pay TDS under the new regime this month (${inrc(T.tds)}). ${L.filter((l) => l.pc.taxable > 1200000 && l.pc.taxable < 1300000).length ? `${L.filter((l) => l.pc.taxable > 1200000 && l.pc.taxable < 1300000).length} sit just above ₹12 lakh and benefit from marginal relief.` : 'Everyone else is covered by the ₹12 lakh rebate.'}`, action: { label: 'Send tax projections', icon: 'send', run: () => { V.log(`Sent annual tax projections to ${L.filter((l) => l.pc.tds).length} staff`, { module: 'payroll' }); return 'Projected annual tax sent with each payslip'; } } },
      isCur && sentCampus.length < d.S.length ? { tone: 'good', text: `Payslips for ${mName(mk)} go out automatically once each campus generates its bank file — ${sentCampus.length ? sentCampus.map(short).join(', ') + ' done' : 'none yet'}.`, secondary: { label: 'Monthly run', go: 'payroll/run' } } : null,
    ].filter(Boolean));

    const bands = [[0, 20000, '< 20K'], [20000, 40000, '20–40K'], [40000, 60000, '40–60K'], [60000, 80000, '60–80K'], [80000, 100000, '80K–1L'], [100000, 1e9, '1L +']];
    pg.body.innerHTML = `<div class="row between" style="margin-bottom:14px">${V.ui.seg(months.map((m) => ({ id: m, label: mName(m, true) })), mk, 'sl-m')}<span class="muted" style="font-size:12.5px">${isCur ? 'Draft until the bank file is generated' : `Paid ${V.fmt.date(payDate(mk), 'day')}`}</span></div>
      ${V.ui.kpis([
        { label: 'Payslips', value: L.length, sub: mName(mk), icon: 'receipt' },
        { label: 'Sent', value: isCur ? V.sum(L, (l) => (sentCampus.includes(l.sid) ? 1 : 0)) : L.length, sub: 'WhatsApp + e-mail', icon: 'send' },
        { label: 'Average net pay', value: T.net / (L.length || 1), fmt: 'inr', sub: `median ${inr(V.sortBy(L, (l) => l.pc.net)[Math.floor(L.length / 2)]?.pc.net || 0)}`, icon: 'wallet' },
        { label: 'With LOP', value: L.filter((l) => l.lop).length, sub: `${T.lop} days in all`, icon: 'clock' },
        { label: 'Net fell 5%+', value: drops.length, sub: explained ? 'explanations attached' : 'likely queries', icon: 'message' },
      ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Net pay distribution', sub: `Staff by monthly take-home · ${mName(mk)}`, body: '<div class="chart" id="sl-c1"></div>' })}${V.ui.panel({ title: 'By function', sub: 'Average net pay', body: '<div id="sl-c2"></div>' })}</div>
      <section class="panel mt" id="sl-t"></section>`;
    niceBar(pg.body.querySelector('#sl-c1'), { labels: bands.map((b) => b[2]), series: [{ name: 'Staff', values: bands.map(([lo, hi]) => L.filter((l) => l.pc.net >= lo && l.pc.net < hi).length) }], height: 220 });
    const fn = (s) => (s.type === 'Teaching' ? (['Principal', 'Vice Principal', 'Coordinator'].includes(s.role) ? 'Leadership' : s.role) : ['Driver', 'Bus Attendant'].includes(s.role) ? 'Transport' : 'Admin & support');
    V.chart.hbar(pg.body.querySelector('#sl-c2'), { items: Object.entries(V.groupBy(L, (l) => fn(l.s))).map(([k, l]) => ({ label: k, sub: `${l.length} staff`, value: V.avg(l, (x) => x.pc.net), display: inrc(V.avg(l, (x) => x.pc.net)) })).sort((a, b) => b.value - a.value), fmt: inrc });
    V.ui.table(pg.body.querySelector('#sl-t'), {
      rows: L.map((l) => ({ id: l.s.id, name: l.s.name, empId: l.s.empId, dept: l.s.dept, type: l.s.type, schoolId: l.sid, _l: l, _p: pm.get(l.s.id) })), pageSize: 12, search: 'Search staff or ID…', searchKeys: ['name', 'empId', 'dept'], selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'type', label: 'Type', options: ['Teaching', 'Non-teaching'] }, { key: 'chg', label: 'Any change', options: ['Fell 5%+', 'Rose 5%+', 'Has LOP'], test: (r, v) => { const p = r._p; if (v === 'Has LOP') return r._l.lop > 0; if (!p) return false; const c = (r._l.pc.net - p.pc.net) / p.pc.net; return v === 'Fell 5%+' ? c < -0.05 : c > 0.05; } }],
      columns: [
        { key: 'name', label: 'Staff', sort: true, render: (r) => V.ui.who(r.name, `${r.empId}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`) },
        { key: 'dept', label: 'Department', sort: true },
        { key: 'days', label: 'Paid days', align: 'r', render: (r) => `<span class="num">${r._l.pc.paid}/${r._l.D}</span>` },
        { key: 'earned', label: 'Earned', align: 'r', sort: (r) => r._l.pc.earned, render: (r) => `<span class="num">${inr(r._l.pc.earned)}</span>` },
        { key: 'ded', label: 'Deductions', align: 'r', sort: (r) => r._l.pc.ded, render: (r) => `<span class="num ink2">${inr(r._l.pc.ded)}</span>` },
        { key: 'net', label: 'Net pay', align: 'r', sort: (r) => r._l.pc.net, render: (r) => `<b class="num" style="font-weight:600">${inr(r._l.pc.net)}</b>` },
        { key: 'chg', label: `vs ${mName(addM(mk, -1), true).slice(0, 3)}`, align: 'r', sort: (r) => (r._p ? r._l.pc.net - r._p.pc.net : 0), render: (r) => { if (!r._p) return '<span class="muted">new</span>'; const c = r._l.pc.net - r._p.pc.net; return Math.abs(c) < 5 ? '<span class="muted">—</span>' : `<span class="num" style="color:var(--${c > 0 ? 'good' : 'bad'})">${c > 0 ? '+' : '−'}${V.fmt.num(Math.abs(c))}</span>`; } },
        { key: 'st', label: 'Status', render: (r) => (r._l.held ? V.ui.badge('Held', 'warn') : !isCur || sentCampus.includes(r.schoolId) ? V.ui.badge('Sent', 'good') : V.ui.badge('Draft', 'neutral')) },
        { key: 'x', label: '', w0: true, render: () => `<div class="row gap-s">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', tip: 'Print', attrs: 'data-ract="print"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'send', tip: 'Send', attrs: 'data-ract="send"' })}</div>` },
      ],
      actions: { print: (r) => { V.ui.print(`Payslip ${mName(mk)} — ${r.name}`, slipHtml(r._l, mk, true)); V.log(`Printed payslip ${mName(mk)} for ${r.name}`, { module: 'payroll', schoolId: r.schoolId }); }, send: (r) => { V.log(`Payslip ${mName(mk)} sent to ${r.name}`, { module: 'payroll', schoolId: r.schoolId }); V.toast(`Payslip sent to ${r.name} on WhatsApp and e-mail`, { tone: 'good' }); } },
      onRow: (r) => V.openPayslip(r.id, mk),
      bulk: [{ label: 'Send payslips', icon: 'send', run: (rows) => { V.log(`Sent ${mName(mk)} payslips to ${rows.length} staff`, { module: 'payroll' }); V.toast(`${rows.length} payslips sent — password is date of birth (DDMMYYYY)`, { tone: 'good' }); } }, { label: 'Print', icon: 'printer', run: (rows) => { V.ui.print(`Payslips ${mName(mk)}`, rows.slice(0, 40).map((r) => slipHtml(r._l, mk, true)).join('<div style="page-break-after:always;height:24px"></div>')); V.log(`Printed ${Math.min(40, rows.length)} payslips for ${mName(mk)}`, { module: 'payroll' }); } }],
    });
    if (d.ctx.query.staff) setTimeout(() => V.openPayslip(d.ctx.query.staff, mk), 150);
    V.bind(d.root, { 'sl-m': (b) => V.go(`payroll/payslips?m=${b.dataset.v}`) });
  }

  /* ----------------------------------------------------------- structure */
  function tabStructure(pg, d) {
    const staff = V.db.scope('staff', (s) => !s.agency);
    const run = runKv(); const arrOn = run.arrears === MK;
    const apr = (s) => (V.staffAppraisal && s.type === 'Teaching' ? V.staffAppraisal(s).band : s.rating >= 4.5 ? 'Outstanding' : s.rating >= 4.1 ? 'Exceeds' : s.rating >= 3.6 ? 'Meets' : 'Needs support');
    const roles = Object.keys(BAND).filter((r) => staff.some((s) => s.role === r));
    const rows = roles.map((role) => { const l = staff.filter((s) => s.role === role); const comp = l.map((s) => s.salary / (((bandOf(role)[0] + bandOf(role)[1]) / 2) * (MUL[s.schoolId] || 1))); const sal = V.sortBy(l, (s) => s.salary).map((s) => s.salary); return { id: role, role, band: bandOf(role), n: l.length, min: sal[0], med: sal[Math.floor(sal.length / 2)], max: sal[sal.length - 1], compa: V.avg(comp, (x) => x), low: l.filter((s, i) => comp[i] < 0.9).length, type: l[0].type }; });
    const incCost = (mode) => V.sum(staff, (s) => s.salary * (mode === 'flat' ? 0.08 : mode === 'cap' ? Math.min(0.07, INC[apr(s)] / 100) : (s.type === 'Teaching' ? INC[apr(s)] : 7) / 100)) * 12;
    const arrTotal = V.sum(staff, (s) => Math.round(s.salary * 0.4 * 0.04 * 4));
    const lowComp = rows.filter((r) => r.compa < 0.95 && r.n >= 3);
    const topBand = staff.filter((s) => bandOf(s.role) && s.salary >= bandOf(s.role)[1] * (MUL[s.schoolId] || 1) * 0.98);
    let mode = 'policy';
    V.ai.strip(pg.ai, [
      !arrOn ? { tone: 'warn', text: `The Society approved a **4-point DA revision** (25% → 29% of basic) from 1 July. Arrears for July–October come to **${inrc(arrTotal)}** across ${staff.length} staff, and ${mName(MK, true)} pay rises ${inrc(V.sum(staff, (s) => Math.round(s.salary * 0.4 * 0.04)))}.`, action: { label: `Include in ${mName(MK, true)} payroll`, icon: 'check', run: () => { run.arrears = MK; V.save(); V.log(`DA revision arrears (${inrc(arrTotal)}) included in ${mName(MK)} payroll`, { module: 'payroll' }); V.notify({ title: 'DA arrears added to payroll', text: `${inrc(arrTotal)} for July–October across ${staff.length} staff.`, tone: 'info', icon: 'rupee', href: 'payroll' }); setTimeout(V.refresh, 1200); return `Arrears of ${inrc(arrTotal)} added — the run re-calculates PF and TDS`; } } } : { tone: 'good', text: `DA arrears of **${inrc(arrTotal)}** are included in the ${mName(MK, true)} run.` },
      lowComp.length ? { tone: 'info', text: `${lowComp.slice(0, 2).map((r) => `**${r.role}s** sit at ${Math.round(r.compa * 100)}% of band midpoint`).join(' and ')} — ${V.sum(lowComp, (r) => r.low)} people below 90%. That’s where resignations have come from this year.`, action: { label: 'Model a market adjustment', icon: 'sparkles', run: () => { const c = V.sum(staff.filter((s) => lowComp.some((r) => r.role === s.role)), (s) => Math.max(0, ((bandOf(s.role)[0] + bandOf(s.role)[1]) / 2) * (MUL[s.schoolId] || 1) * 0.92 - s.salary)) * 12; V.log(`Modelled market adjustment for ${lowComp.map((r) => r.role).join(', ')} — ${inrc(c)} a year`, { module: 'payroll' }); return `Lifting everyone to 92% of midpoint costs ${inrc(c)} a year — saved as a scenario`; } } } : null,
      topBand.length ? { tone: 'info', text: `**${topBand.length} staff** are at the top of their band — a % increment pushes them over. Policy pays them a one-time lump sum instead.`, action: { label: 'Apply lump-sum rule', icon: 'check', run: () => { V.log(`Lump-sum increment rule applied to ${topBand.length} staff at band maximum`, { module: 'payroll' }); return `${topBand.length} staff will get a one-time payment in April instead of a % increment`; } } } : null,
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Monthly gross (on rolls)', value: V.sum(staff, (s) => s.salary), fmt: 'inrc', sub: `${staff.length} staff`, icon: 'rupee' },
      { label: 'Median teacher gross', value: (() => { const t = V.sortBy(staff.filter((s) => ['PRT', 'TGT', 'PGT', 'NTT'].includes(s.role)), (s) => s.salary); return t.length ? t[Math.floor(t.length / 2)].salary : 0; })(), fmt: 'inr', sub: 'PRT · TGT · PGT · NTT', icon: 'cap' },
      { label: 'Avg compa-ratio', value: V.avg(rows, (r) => r.compa) * 100, fmt: 'num', suffix: '%', sub: 'pay ÷ band midpoint', icon: 'scale' },
      { label: 'DA rate', value: arrOn ? '29%' : '25%', sub: arrOn ? 'revised from 1 Jul' : 'revision to 29% pending', icon: 'trending-up' },
      { label: 'Increment budget 27–28', value: incCost('policy'), fmt: 'inrc', sub: 'merit policy, annualised', icon: 'target' },
    ])}
      <div class="grid g-21 mt"><section class="panel" id="ps-t"></section>
        <div class="stack">${V.ui.panel({ title: 'Salary components', sub: 'Applied to every on-roll employee', body: V.ui.kv([['Basic', '40% of gross'], ['Dearness allowance', `${arrOn ? '29' : '25'}% of basic`], ['HRA', '20% of gross'], ['Transport', '₹1,600 (₹800 below ₹20,000 gross)'], ['Special allowance', 'Balance of gross'], ['PF', '12% of basic + DA, wage ceiling ₹15,000'], ['ESI', '0.75% staff · 3.25% school, gross ≤ ₹21,000'], ['Gratuity', '4.81% of basic + DA (provision)']]) })}
          ${V.ui.panel({ title: 'Campus pay factors', sub: 'Band × campus cost-of-living factor', body: V.ui.kv(V.schools().map((s) => [s.short, `${Math.round((MUL[s.id] || 1) * 100)}% · ${esc(s.state)}`])) })}</div></div>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Increment policy, 2027–28', sub: 'Linked to the appraisal band in People & HR', right: V.ui.seg([{ id: 'policy', label: 'Merit policy' }, { id: 'flat', label: 'Flat 8%' }, { id: 'cap', label: 'Capped at 7%' }], mode, 'inc-m'), body: '<div id="inc-b"></div>' })}
        ${V.ui.panel({ title: 'DA revision arrears', sub: 'Society resolution, 18 Nov · w.e.f. 1 Jul', body: `${V.ui.kv([['Revision', 'DA 25% → 29% of basic'], ['Months in arrears', 'July – October (4)'], ['Staff covered', `${staff.length} on rolls (agency staff excluded)`], ['Arrears payable', `<b>${inr(arrTotal)}</b>`], ['Monthly impact from ' + mName(MK, true), inr(V.sum(staff, (s) => Math.round(s.salary * 0.4 * 0.04)))], ['Status', arrOn ? V.ui.badge(`In ${mName(MK, true)} run`, 'good') : V.ui.badge('Not yet paid', 'warn')]])}<div class="row gap-s mt">${arrOn ? V.ui.btn('Remove from this run', { kind: 'ghost', size: 'sm', icon: 'x', act: 'arr-off' }) : V.ui.btn(`Include in ${mName(MK, true)} payroll`, { kind: 'primary', size: 'sm', icon: 'check', act: 'arr-on' })}${V.ui.btn('Arrears statement', { kind: 'soft', size: 'sm', icon: 'download', act: 'arr-x' })}</div>` })}</div>`;

    V.ui.table(pg.body.querySelector('#ps-t'), {
      rows, pageSize: 12, search: 'Search role…', searchKeys: ['role'], filters: [{ key: 'type', label: 'Type', options: ['Teaching', 'Non-teaching'] }],
      columns: [
        { key: 'role', label: 'Role', sort: true, render: (r) => `<b style="font-weight:560">${esc(r.role)}</b><div class="muted" style="font-size:12px">${r.n} staff</div>` },
        { key: 'band', label: 'Band (base)', render: (r) => `<span class="num">${inrc(r.band[0])} – ${inrc(r.band[1])}</span>` },
        { key: 'med', label: 'Median', align: 'r', sort: true, render: (r) => `<span class="num">${inr(r.med)}</span>` },
        { key: 'range', label: 'Actual range', align: 'r', render: (r) => `<span class="num ink2">${inrc(r.min)} – ${inrc(r.max)}</span>` },
        { key: 'compa', label: 'Compa-ratio', sort: true, render: (r) => `<div class="row gap-s" title="Shaded zone is 90%–110% of band midpoint; the line marks 100%"><span class="pr-cr"><i class="${r.compa < 0.92 ? 'warn' : r.compa > 1.08 ? 'bad' : ''}" style="left:${V.clamp((r.compa - 0.7) / 0.6, 0, 1) * 100}%"></i></span><span class="num">${Math.round(r.compa * 100)}%</span></div>` },
        { key: 'x', label: '', w0: true, render: () => V.ui.btn('Revise band', { kind: 'ghost', size: 'xs', icon: 'edit', attrs: 'data-ract="rev"' }) },
      ],
      actions: { rev: (r) => reviseBand(r.role) },
      onRow: (r) => V.go('hr?role=' + encodeURIComponent(r.role)),
      initialSort: { key: 'med', dir: -1 },
    });
    const drawInc = () => {
      const bands = ['Outstanding', 'Exceeds', 'Meets', 'Needs support'];
      const t = staff.filter((s) => s.type === 'Teaching'); const nt = staff.filter((s) => s.type !== 'Teaching');
      const pctOf = (s) => (mode === 'flat' ? 8 : mode === 'cap' ? Math.min(7, s.type === 'Teaching' ? INC[apr(s)] : 7) : s.type === 'Teaching' ? INC[apr(s)] : 7);
      pg.body.querySelector('#inc-b').innerHTML = `<table class="tbl"><thead><tr><th>Appraisal band</th><th class="r">Staff</th><th class="r">Increment</th><th class="r">Annual cost</th></tr></thead><tbody>${bands.map((b) => { const l = t.filter((s) => apr(s) === b); return `<tr><td>${V.ui.badge(b, { Outstanding: 'good', Exceeds: 'info', Meets: 'neutral', 'Needs support': 'warn' }[b])}</td><td class="r num">${l.length}</td><td class="r num">${mode === 'flat' ? 8 : mode === 'cap' ? Math.min(7, INC[b]) : INC[b]}%</td><td class="r num">${inrc(V.sum(l, (s) => (s.salary * pctOf(s)) / 100) * 12)}</td></tr>`; }).join('')}<tr><td>Non-teaching staff</td><td class="r num">${nt.length}</td><td class="r num">${mode === 'flat' ? 8 : 7}%</td><td class="r num">${inrc(V.sum(nt, (s) => (s.salary * pctOf(s)) / 100) * 12)}</td></tr><tr><td><b>Total</b></td><td class="r num"><b>${staff.length}</b></td><td></td><td class="r num"><b>${inrc(incCost(mode))}</b></td></tr></tbody></table><p class="muted mt-s" style="font-size:12.5px">${mode === 'policy' ? `Outstanding gets ${INC.Outstanding}%, four times the ${INC['Needs support']}% for Needs support — the strongest retention signal for the money.` : mode === 'flat' ? `Costs ${inrc(incCost('flat') - incCost('policy'))} more than merit and gives “Needs support” the same as “Outstanding”.` : `Saves ${inrc(incCost('policy') - incCost('cap'))} but flattens rewards for the best teachers.`}</p>`;
    };
    drawInc();
    V.bind(d.root, {
      'inc-m': (b) => { mode = b.dataset.v; V.$$('[data-act="inc-m"]', d.root).forEach((x) => x.classList.toggle('on', x === b)); drawInc(); V.log(`Viewed increment scenario: ${b.textContent.trim()}`, { module: 'payroll' }); },
      'arr-on': () => { run.arrears = MK; V.save(); V.log(`DA revision arrears (${inrc(arrTotal)}) included in ${mName(MK)} payroll`, { module: 'payroll' }); V.toast(`Arrears of ${inrc(arrTotal)} added to the ${mName(MK, true)} run`, { tone: 'good' }); V.refresh(); },
      'arr-off': () => { run.arrears = null; V.save(); V.log(`DA arrears removed from ${mName(MK)} payroll`, { module: 'payroll' }); V.toast('Arrears removed from this run', { tone: 'warn' }); V.refresh(); },
      'arr-x': () => { download(`da-arrears-jul-oct.csv`, [['Emp ID', 'Name', 'Campus', 'Basic', 'DA diff / month', 'Months', 'Arrears'], ...staff.map((s) => { const b = Math.round(s.salary * 0.4); return [s.empId, s.name, short(s.schoolId), b, Math.round(b * 0.04), 4, Math.round(b * 0.04 * 4)]; })]); V.log('Exported DA arrears statement', { module: 'payroll' }); V.toast(`Arrears statement exported — ${staff.length} staff`, { tone: 'good' }); },
    });
  }

  /* ----------------------------------------------------------- statutory */
  function tabStatutory(pg, d) {
    const run = runKv(); const S = d.S;
    const items = [];
    const prevMk = addM(MK, -1);
    S.forEach((sid) => {
      const sc = sch(sid); const L = lines(MK, [sid]); const t = totals(L); const tp = totals(lines(prevMk, [sid])); const rg = reg(sc);
      const fy = mDate(MK).getMonth() >= 3 ? mDate(MK).getFullYear() : mDate(MK).getFullYear() - 1;
      const f = (k) => run.filed[`${k}|${sid}|${MK}`];
      const add = (o) => items.push(Object.assign({ id: `${o.k}|${sid}|${o.period}`, schoolId: sid, reg: o.kind === 'PF' ? rg.pf : o.kind === 'ESI' ? rg.esi : rg.tan }, o));
      add({ k: 'tds', kind: 'TDS', title: `TDS deposit (challan 281) · ${mName(MK, true)}`, period: MK, due: dueOn(MK, 7), amount: t.tds, done: f('tds') });
      add({ k: 'pf', kind: 'PF', title: `PF ECR & challan · ${mName(MK, true)}`, period: MK, due: dueOn(MK, 15), amount: t.pf + t.erPf, done: f('pf'), detail: `${L.length} members · staff ${inrc(t.pf)} + school ${inrc(t.erPf)}` });
      add({ k: 'esi', kind: 'ESI', title: `ESI contribution · ${mName(MK, true)}`, period: MK, due: dueOn(MK, 15), amount: t.esi + t.erEsi, done: f('esi'), detail: `${L.filter((l) => l.pc.esiOn).length} insured staff` });
      add({ k: 'tds', kind: 'TDS', title: `TDS deposit · ${mName(prevMk, true)}`, period: prevMk, due: dueOn(prevMk, 7), amount: tp.tds, done: { at: dueOn(prevMk, 5).getTime(), ref: `CIN ${String(V.hash(sid + prevMk) % 1e10).padStart(10, '0')}` } });
      add({ k: 'pf', kind: 'PF', title: `PF ECR & challan · ${mName(prevMk, true)}`, period: prevMk, due: dueOn(prevMk, 15), amount: tp.pf + tp.erPf, done: { at: dueOn(prevMk, 12).getTime(), ref: `TRRN ${String(V.hash(sid + 'pf' + prevMk) % 1e12).padStart(12, '0')}` } });
      add({ k: 'esi', kind: 'ESI', title: `ESI contribution · ${mName(prevMk, true)}`, period: prevMk, due: dueOn(prevMk, 15), amount: tp.esi + tp.erEsi, done: { at: dueOn(prevMk, 13).getTime(), ref: `Challan ${String(V.hash(sid + 'esi' + prevMk) % 1e9).padStart(9, '0')}` } });
      add({ k: '24q', kind: 'TDS', title: `Form 24Q · Q3 (Oct–Dec ${fy})`, period: `${fy}-Q3`, due: new Date(fy + 1, 0, 31), amount: t.tds * 3, done: run.filed[`24q|${sid}|${fy}-Q3`], detail: 'Quarterly salary TDS return' });
      add({ k: '24q', kind: 'TDS', title: `Form 24Q · Q2 (Jul–Sep ${fy})`, period: `${fy}-Q2`, due: new Date(fy, 9, 31), amount: tp.tds * 3, done: { at: new Date(fy, 9, 27).getTime(), ref: `Token ${String(V.hash(sid + 'q2') % 1e15).padStart(15, '0')}` } });
      add({ k: 'f16', kind: 'TDS', title: `Form 16 · FY ${fy - 1}–${String(fy).slice(2)}`, period: `${fy - 1}-F16`, due: new Date(fy, 5, 15), amount: null, done: { at: new Date(fy, 5, 11).getTime(), ref: `${L.filter((l) => l.pc.tds).length} certificates issued` }, detail: 'Part A from TRACES, Part B from payroll' });
    });
    const pending = items.filter((x) => !x.done);
    const soon = V.sortBy(pending, (x) => x.due.getTime())[0];
    const agency = V.db.scope('staff', (s) => !!s.agency); const vendors = Object.entries(V.groupBy(agency, (s) => s.agency));
    const vk = V.kv('payrollAuto', {}); vk.vendor = vk.vendor || {};
    V.ai.strip(pg.ai, [
      soon ? { tone: daysLeft(soon.due) <= 3 ? 'warn' : 'info', text: `Next due: **${soon.title.split(' · ')[0]}** of **${inr(V.sum(pending.filter((x) => x.k === soon.k && x.period === soon.period), (x) => x.amount || 0))}** ${leftTxt(soon.due)} (${V.fmt.date(soon.due, 'day')})${V.isGroup() ? ` across ${S.length} campuses` : ''}. Amounts are taken straight from the ${mName(MK, true)} register.`, action: { label: 'Generate and mark paid', icon: 'check', run: () => { pending.filter((x) => x.k === soon.k && x.period === soon.period).forEach((x) => (run.filed[`${x.k}|${x.schoolId}|${x.period}`] = { at: Date.now(), ref: refFor(x) })); V.save(); V.log(`${soon.title} generated and marked paid`, { module: 'payroll' }); setTimeout(V.refresh, 1200); return `${soon.title.split(' · ')[0]} done — reference numbers saved`; } } } : { tone: 'good', text: 'Every statutory payment for this cycle is filed.' },
      vendors.length ? { tone: 'warn', text: `As principal employer the school is liable if contractors skip PF/ESI. **${vendors.filter(([v]) => !vk.vendor[v]).length} of ${vendors.length} vendors** (${agency.length} agency staff) haven’t shared ${mName(prevMk, true)} challan copies.`, action: { label: 'Request challan copies', icon: 'send', run: () => { vendors.forEach(([v]) => (vk.vendor[v] = Date.now())); V.save(); V.log(`Requested ${mName(prevMk)} PF/ESI challan copies from ${vendors.map(([v]) => v).join(', ')}`, { module: 'payroll' }); return `Requests sent to ${vendors.map(([v]) => v).join(' and ')} — next invoice held until received`; } } } : null,
      { tone: 'info', text: `Professional tax is not levied in Delhi, Haryana, Uttar Pradesh or Uttarakhand, so no PT applies to any Aranya campus. If a campus opens in a PT state, rates are already configured.` },
    ].filter(Boolean));

    const sixM = Array.from({ length: 6 }, (_, i) => addM(MK, i - 5));
    const Lc = lines(MK); const Tc = totals(Lc);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Due this cycle', value: V.sum(pending.filter((x) => x.period === MK), (x) => x.amount || 0), fmt: 'inrc', sub: `${pending.filter((x) => x.period === MK).length} payments`, icon: 'receipt' },
      { label: 'PF (staff + school)', value: Tc.pf + Tc.erPf, fmt: 'inrc', sub: `due ${V.fmt.date(dueOn(MK, 15), 'short')}`, icon: 'shield' },
      { label: 'ESI', value: Tc.esi + Tc.erEsi, fmt: 'inrc', sub: `${Lc.filter((l) => l.pc.esiOn).length} insured`, icon: 'heart-pulse' },
      { label: 'TDS', value: Tc.tds, fmt: 'inrc', sub: `due ${V.fmt.date(dueOn(MK, 7), 'short')} · ${leftTxt(dueOn(MK, 7))}`, icon: 'scale' },
      { label: 'Filed on time', value: 1, fmt: 'pct', sub: 'last 12 months', icon: 'check-circle' },
    ])}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Statutory outflow, last 6 months', sub: 'PF (both shares), ESI and TDS', body: '<div class="chart" id="stc"></div>' })}${V.ui.panel({ title: V.isGroup() ? 'Registrations' : 'Registrations', sub: V.isGroup() ? 'One establishment per campus' : esc(sch(S[0]).name), flush: true, body: `<div class="list">${S.map((sid) => { const r = reg(sch(sid)); return `<div class="li"><span class="ico">${V.icon('building', 15)}</span><div class="t"><b>${esc(short(sid))}</b><small class="num">PF ${r.pf} · TAN ${r.tan}</small><small class="num">ESI ${r.esi}</small></div></div>`; }).join('')}</div>` })}</div>
      <section class="panel mt" id="st-t"></section>
      <div class="grid g2 mt">${V.ui.panel({ title: 'Contract labour', sub: 'Agency staff are paid by vendors; the school checks their compliance', flush: true, body: `<div class="list">${vendors.map(([v, l]) => `<div class="li"><span class="ico ${vk.vendor[v] ? 'info' : 'warn'}">${V.icon('briefcase', 15)}</span><div class="t"><b>${esc(v)}</b><small>${l.length} staff · ${[...new Set(l.map((s) => s.role))].join(', ')} · invoice ≈ ${inrc(V.sum(l, (s) => s.salary) * 1.12)} + GST</small></div>${vk.vendor[v] ? V.ui.badge('Requested', 'info') : V.ui.badge(`${mName(prevMk, true).slice(0, 3)} challan missing`, 'warn')}</div>`).join('') || `<div class="li">${V.ui.empty('No agency staff in this view', 'briefcase')}</div>`}</div>` })}${autoPanel(['pay-stat'], 'Nothing slips past a due date')}</div>`;
    niceBar(pg.body.querySelector('#stc'), { labels: sixM.map((m) => mName(m, true).slice(0, 3)), stacked: true, series: (() => { const f = sixM.map((m, i) => (m === MK ? 1 : (1 - 0.003 * (5 - i)) * V.seeded(V.hash(m + 'st')).float(0.99, 1.01))); return [{ name: 'PF', values: f.map((x) => Math.round((Tc.pf + Tc.erPf) * x)) }, { name: 'ESI', values: f.map((x) => Math.round((Tc.esi + Tc.erEsi) * x)), color: 'var(--s4)' }, { name: 'TDS', values: f.map((x, i) => Math.round(Tc.tds * x * (sixM[i].endsWith('-03') ? 1.6 : 1))), color: 'var(--s3)' }]; })(), fmt: inrc, height: 230 });
    V.ui.table(pg.body.querySelector('#st-t'), {
      rows: V.sortBy(items, (x) => (x.done ? 1 : 0) * 1e13 + x.due.getTime()), pageSize: 10, search: 'Search filing…', searchKeys: ['title', 'reg'],
      filters: [{ key: 'kind', label: 'All types', options: ['PF', 'ESI', 'TDS'] }, { key: 'st', label: 'All statuses', options: ['Due', 'Filed'], test: (r, v) => (v === 'Due' ? !r.done : !!r.done) }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'title', label: 'Filing', render: (r) => `<b style="font-weight:560">${esc(r.title)}</b><div class="muted" style="font-size:12px">${V.isGroup() ? esc(short(r.schoolId)) + ' · ' : ''}${esc(r.detail || r.reg)}</div>` },
        { key: 'kind', label: 'Type', render: (r) => V.ui.badge(r.kind, 'neutral') },
        { key: 'due', label: 'Due', sort: (r) => r.due.getTime(), render: (r) => `${V.fmt.date(r.due, 'short')}<div class="muted" style="font-size:12px">${r.done ? '' : leftTxt(r.due)}</div>` },
        { key: 'amount', label: 'Amount', align: 'r', sort: (r) => r.amount || 0, render: (r) => (r.amount == null ? '<span class="muted">—</span>' : `<span class="num">${inr(r.amount)}</span>`) },
        { key: 'st', label: 'Status', render: (r) => (r.done ? `${V.ui.badge('Filed', 'good')}<div class="muted" style="font-size:11.5px;margin-top:3px">${V.fmt.date(r.done.at, 'short')} · ${esc(r.done.ref)}</div>` : V.ui.badge(daysLeft(r.due) < 0 ? 'Overdue' : daysLeft(r.due) <= 3 ? 'Due soon' : 'Upcoming', daysLeft(r.due) < 0 ? 'bad' : daysLeft(r.due) <= 3 ? 'warn' : 'neutral')) },
        { key: 'x', label: '', w0: true, render: (r) => (r.done ? V.ui.btn('Receipt', { kind: 'ghost', size: 'xs', icon: 'download', attrs: 'data-ract="rcpt"' }) : V.ui.btn(r.k === 'pf' ? 'Generate ECR' : r.k === '24q' ? 'Prepare return' : 'Generate challan', { kind: 'soft', size: 'xs', icon: 'file', attrs: 'data-ract="gen"' })) },
      ],
      actions: {
        gen: (r) => { if (r.k === 'pf') { const L = lines(MK, [r.schoolId]); download(`ECR-${sch(r.schoolId).code}-${MK}.txt`, L.map((l) => [prof(l.s).uan, plain(l.s.name).toUpperCase(), l.pc.earned, l.pc.pfWage, l.pc.pfWage, l.pc.pfWage, l.pc.pf, Math.round(l.pc.pfWage * 0.0833), Math.round(l.pc.pfWage * 0.0367), l.D - l.pc.paid, 0])); } run.filed[`${r.k}|${r.schoolId}|${r.period}`] = { at: Date.now(), ref: refFor(r) }; V.save(); V.log(`${r.title} (${short(r.schoolId)}) ${r.k === '24q' ? 'prepared for upload' : 'generated and paid'} — ${r.amount != null ? inr(r.amount) : ''}`, { module: 'payroll', schoolId: r.schoolId }); V.toast(`${r.title.split(' · ')[0]} for ${short(r.schoolId)} — ${r.k === 'pf' ? 'ECR file downloaded, ' : ''}reference saved`, { tone: 'good' }); V.refresh(); },
        rcpt: (r) => { V.log(`Downloaded receipt for ${r.title} (${short(r.schoolId)})`, { module: 'payroll', schoolId: r.schoolId }); download(`receipt-${r.k}-${r.schoolId}-${r.period}.csv`, [['Filing', 'Campus', 'Amount', 'Paid on', 'Reference'], [r.title, short(r.schoolId), r.amount ?? '', V.fmt.date(r.done.at), r.done.ref]]); V.toast('Receipt downloaded', { tone: 'good' }); },
      },
    });
  }
  const prof = (s) => (V.staffProfile ? V.staffProfile(s) : { uan: '—' });
  const refFor = (x) => (x.k === 'pf' ? `TRRN ${String(V.hash(x.id + Date.now()) % 1e12).padStart(12, '0')}` : x.k === 'esi' ? `Challan ${String(V.hash(x.id) % 1e9).padStart(9, '0')}` : x.k === '24q' ? `Token ${String(V.hash(x.id) % 1e15).padStart(15, '0')}` : `CIN ${V.today.getFullYear()}${String(V.hash(x.id) % 1e8).padStart(8, '0')}`);

  /* --------------------------------------------------------------- loans */
  function tabLoans(pg, d) {
    const all = V.db.scope('staffLoans'); const active = all.filter((l) => l.status === 'Active'); const req = all.filter((l) => l.status === 'Requested');
    const out = (l) => Math.max(0, l.emi * (l.tenure - l.paid));
    const net = (s) => V.payCalc(s.salary, { state: sch(s.schoolId).state }).net;
    const burden = (s, extra = 0) => (V.sum(active.filter((x) => x.staffId === s.id), (x) => x.emi) + extra) / (net(s) || 1);
    const heavy = [...new Set(active.map((l) => l.staffId))].map((id) => V.db.get('staff', id)).filter((s) => s && burden(s) > 0.3);
    const ending = active.filter((l) => l.tenure - l.paid === 1);
    const repeat = [...new Set(all.map((l) => l.staffId))].filter((id) => all.filter((l) => l.staffId === id).length > 1).map((id) => V.db.get('staff', id)).filter(Boolean);
    const decide = (l, ok) => { const s = V.db.get('staff', l.staffId); l.status = ok ? 'Active' : 'Rejected'; if (ok) { l.approvedBy = V.role().name; l.start = addM(MK, 1); } V.save(); V.log(`${ok ? 'Approved' : 'Rejected'} ${l.type.toLowerCase()} of ${inr(l.amount)} for ${s ? s.name : 'staff'}`, { module: 'payroll', schoolId: l.schoolId }); return s; };
    const recOf = (l) => { const s = V.db.get('staff', l.staffId); if (!s) return ['neutral', '']; const b = burden(s, l.emi); const tenure = yrs(s); if (l.type === 'Salary advance' && l.amount > s.salary * 2) return ['bad', 'Above the 2-month cap']; if (b > 0.4) return ['warn', `EMIs would take ${Math.round(b * 100)}% of net pay`]; if (tenure < 1) return ['warn', 'Under 1 year of service — needs a guarantor']; return ['good', `Approve — EMI is ${Math.round((l.emi / (net(s) || 1)) * 100)}% of net, ${tenure.toFixed(0)} yrs service`]; };
    const yrs = (s) => (V.today - V.parseISO(s.joined)) / 3.15576e10;
    V.ai.strip(pg.ai, [
      req.length ? { tone: 'info', text: `**${req.length} request${req.length > 1 ? 's' : ''}** waiting — ${req.filter((l) => recOf(l)[0] === 'good').length} pass every rule (within cap, EMI under 40% of net, 1+ year service).`, action: req.filter((l) => recOf(l)[0] === 'good').length ? { label: `Approve ${req.filter((l) => recOf(l)[0] === 'good').length} that pass`, icon: 'check', run: () => { const ok = req.filter((l) => recOf(l)[0] === 'good'); ok.forEach((l) => decide(l, true)); setTimeout(V.refresh, 1200); return `${ok.length} approved — EMIs start with the ${mName(addM(MK, 1), true)} payroll`; } } : null } : null,
      heavy.length ? { tone: 'warn', text: `**${heavy.length} staff** already repay more than 30% of take-home${heavy[0] ? ` — e.g. ${heavy[0].name} at ${Math.round(burden(heavy[0]) * 100)}%` : ''}. A further advance would push them past the 40% ceiling.`, action: { label: 'Offer counselling session', icon: 'heart', run: () => { V.log(`Financial-wellbeing session offered to ${heavy.length} staff with high EMI burden`, { module: 'payroll' }); return `Confidential session with the bank’s financial counsellor offered to ${heavy.length} staff`; } } } : null,
      ending.length ? { tone: 'good', text: `**${ending.length} loan${ending.length > 1 ? 's' : ''}** close with the ${mName(MK, true)} EMI — ${inr(V.sum(ending, (l) => l.emi))} of monthly deductions stop automatically.`, action: { label: 'Send closure letters', icon: 'file', run: () => { V.log(`Loan closure letters queued for ${ending.length} staff`, { module: 'payroll' }); return `No-dues letters queued for ${ending.length} staff`; } } } : null,
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Outstanding', value: V.sum(active, out), fmt: 'inrc', sub: `${active.length} active`, icon: 'wallet' },
      { label: 'Monthly recovery', value: V.sum(active, (l) => l.emi), fmt: 'inr', sub: `via ${mName(MK, true)} payroll`, icon: 'refresh' },
      { label: 'Requests', value: req.length, sub: 'awaiting approval', icon: 'inbox' },
      { label: 'Disbursed this session', value: V.sum(all.filter((l) => l.status !== 'Requested' && l.status !== 'Rejected'), (l) => l.amount), fmt: 'inrc', sub: `${repeat.length} repeat borrowers`, icon: 'rupee' },
    ])}
      <div class="grid g-32 mt">${V.ui.panel({ title: 'Requests', sub: 'AI checks cap, EMI burden and length of service', flush: true, right: V.ui.btn('New advance', { kind: 'soft', size: 'sm', icon: 'plus', act: 'ln-new' }), body: req.length ? `<div class="list">${req.map((l) => { const s = V.db.get('staff', l.staffId); const [tone, rec] = recOf(l); return `<div class="li"><span class="ico ${tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : 'warn'}">${V.icon('wallet', 16)}</span><div class="t" style="min-width:0"><b class="ellip">${esc(s ? s.name : '—')} · ${esc(l.type)} ${inr(l.amount)}</b><small class="ellip">${esc(l.reason)} · ${l.tenure} × ${inr(l.emi)}${V.isGroup() ? ' · ' + short(l.schoolId) : ''} · asked ${V.fmt.date(l.requested, 'short')}</small><small class="ellip" style="color:var(--${tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : 'warn'})">${esc(rec)}</small></div><div class="row gap-s">${V.ui.btn('', { kind: 'danger', size: 'sm', icon: 'x', act: 'ln-rej', id: l.id, tip: 'Reject' })}${V.ui.btn('Approve', { kind: 'good', size: 'sm', icon: 'check', act: 'ln-ok', id: l.id })}</div></div>`; }).join('')}</div>` : V.ui.empty('No pending requests', 'check-circle') })}
        ${V.ui.panel({ title: 'By type', sub: 'Outstanding balance and the policy behind it', body: `<div id="ln-c"></div><div class="mt">${V.ui.kv([['Salary advance', 'Up to 2 months’ gross · 3–6 EMIs · interest-free'], ['Festival advance', '10 EMIs · interest-free'], ['Medical advance', '6–12 EMIs · interest-free'], ['Education loan', '12–24 EMIs · 6% a year'], ['EMI ceiling', '40% of net pay; under 1 year needs a guarantor']])}</div>` })}</div>
      <section class="panel mt" id="ln-t"></section>
      <div class="mt">${autoPanel(['pay-emi'], 'Recovery runs inside every payroll')}</div>`;
    V.chart.donut(pg.body.querySelector('#ln-c'), { items: Object.keys(LOANS).map((k) => ({ label: k.replace('Child education loan', 'Education loan'), value: V.sum(active.filter((l) => l.type === k), out) })).filter((x) => x.value), center: { value: inrc(V.sum(active, out)), label: 'outstanding' }, size: 140, fmt: inrc });
    V.ui.table(pg.body.querySelector('#ln-t'), {
      rows: all.filter((l) => l.status !== 'Requested').map((l) => Object.assign({ _s: V.db.get('staff', l.staffId) || { name: '—', empId: '' } }, l)), pageSize: 10, search: 'Search staff, type, reason…', searchKeys: ['type', 'reason'],
      filters: [{ key: 'type', label: 'All types', options: Object.keys(LOANS) }, { key: 'status', label: 'All statuses', options: ['Active', 'Closed', 'Rejected'] }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'name', label: 'Staff', sort: (r) => r._s.name, render: (r) => V.ui.who(r._s.name, `${r._s.empId}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`) },
        { key: 'type', label: 'Type', sort: true, render: (r) => `${esc(r.type)}<div class="muted" style="font-size:12px">${esc(r.reason)}</div>` },
        { key: 'amount', label: 'Amount', align: 'r', sort: true, render: (r) => `<span class="num">${inr(r.amount)}</span>${r.rate ? `<div class="muted" style="font-size:11.5px">${r.rate}% p.a.</div>` : ''}` },
        { key: 'emi', label: 'EMI', align: 'r', sort: true, render: (r) => `<span class="num">${inr(r.emi)}</span>` },
        { key: 'prog', label: 'Repaid', sort: (r) => r.paid / r.tenure, render: (r) => `<div class="row gap-s">${V.ui.progress(r.paid / r.tenure, { w: 70, tone: r.status === 'Closed' ? 'good' : '' })}<span class="num">${r.paid}/${r.tenure}</span></div>` },
        { key: 'bal', label: 'Balance', align: 'r', sort: (r) => out(r), render: (r) => `<span class="num">${r.status === 'Active' ? inr(out(r)) : '—'}</span>` },
        { key: 'status', label: 'Status', render: (r) => V.ui.badge(r.status, r.status === 'Active' ? 'info' : r.status === 'Closed' ? 'good' : 'neutral') },
        { key: 'x', label: '', w0: true, render: (r) => (r.status === 'Active' ? `<div class="row gap-s">${V.ui.btn('Foreclose', { kind: 'ghost', size: 'xs', attrs: 'data-ract="close"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Reschedule', attrs: 'data-ract="resch"' })}</div>` : '') },
      ],
      actions: {
        close: async (r) => { const l = V.db.get('staffLoans', r.id); if (!l || !(await V.ui.confirm({ title: `Foreclose ${r._s.name}’s ${l.type.toLowerCase()}?`, text: `Balance ${inr(out(l))} will be recovered in full from the ${mName(MK, true)} salary.`, yes: 'Foreclose' }))) return; l.paid = l.tenure; l.status = 'Closed'; V.save(); V.log(`Foreclosed ${l.type.toLowerCase()} for ${r._s.name} — ${inr(out(r))} recovered`, { module: 'payroll', schoolId: l.schoolId }); V.toast(`Foreclosed — no-dues letter issued to ${r._s.name}`, { tone: 'good' }); V.refresh(); },
        resch: (r) => { const l = V.db.get('staffLoans', r.id); if (!l) return; const left = l.tenure - l.paid; const bal = out(l); l.tenure = l.paid + left * 2; l.emi = Math.round(bal / (left * 2) / 10) * 10; V.save(); V.log(`Rescheduled ${l.type.toLowerCase()} for ${r._s.name}: ${left * 2} × ${inr(l.emi)}`, { module: 'payroll', schoolId: l.schoolId }); V.toast(`Rescheduled — EMI now ${inr(l.emi)} for ${left * 2} months`, { tone: 'good' }); V.refresh(); },
      },
      onRow: (r) => r._s.id && V.openStaff(r._s.id, 'pay'),
      empty: 'No loans or advances',
    });
    V.bind(d.root, {
      'ln-new': () => loanForm(),
      'ln-ok': (b) => { const l = V.db.get('staffLoans', b.dataset.id); if (!l) return; const s = decide(l, true); V.toast(`Approved — ${inr(l.amount)} to ${s ? s.name : 'staff'} via NEFT today; EMI ${inr(l.emi)} from ${mName(l.start, true)}`, { tone: 'good' }); V.refresh(); },
      'ln-rej': async (b) => { const l = V.db.get('staffLoans', b.dataset.id); if (!l || !(await V.ui.confirm({ title: 'Reject this request?', text: `${l.type} of ${inr(l.amount)} — the employee is told the reason privately.`, yes: 'Reject', tone: 'danger' }))) return; const s = decide(l, false); V.toast(`Rejected — ${s ? s.name : 'staff'} notified`, { tone: 'warn' }); V.refresh(); },
    });
  }

  /* -------------------------------------------------------------- intents */
  V.ai.intent({ id: 'payroll-statutory', priority: 79,
    match: (t) => (/\b(pf|epf|esi|esic|tds|24q|form ?16|ecr|challan|statutory|provident fund)\b/.test(t) ? true : null),
    run: () => {
      const L = lines(); const T = totals(L); const run = runKv(); const S = sids();
      const tdsF = S.every((x) => run.filed[`tds|${x}|${MK}`]); const pfF = S.every((x) => run.filed[`pf|${x}|${MK}`]); const esiF = S.every((x) => run.filed[`esi|${x}|${MK}`]);
      return {
        text: `For ${mName(MK)} ${V.isGroup() ? 'across the group' : 'at ' + V.school().short}: **TDS ${inr(T.tds)}** ${tdsF ? 'paid' : `due ${V.fmt.date(dueOn(MK, 7), 'short')} (${leftTxt(dueOn(MK, 7))})`}; **PF ${inr(T.pf + T.erPf)}** (staff + school) ${pfF ? 'paid' : `due ${V.fmt.date(dueOn(MK, 15), 'short')}`}; **ESI ${inr(T.esi + T.erEsi)}** ${esiF ? 'paid' : `due ${V.fmt.date(dueOn(MK, 15), 'short')}`}. Form 24Q for Q3 is due 31 Jan. Professional tax doesn’t apply in our states.`,
        hi: `${mName(MK)} के लिए TDS **${inr(T.tds)}** (${V.fmt.date(dueOn(MK, 7), 'short')} तक), PF **${inr(T.pf + T.erPf)}** और ESI **${inr(T.esi + T.erEsi)}** (${V.fmt.date(dueOn(MK, 15), 'short')} तक) जमा करना है।`,
        actions: [{ label: 'Open statutory', icon: 'shield', go: 'payroll/statutory' }, !tdsF ? { label: 'Generate TDS challan', icon: 'receipt', run: () => { S.forEach((x) => (run.filed[`tds|${x}|${MK}`] = { at: Date.now(), ref: `CIN ${V.today.getFullYear()}${String(V.hash(x + MK) % 1e8).padStart(8, '0')}` })); V.save(); V.log(`TDS challan generated for ${mName(MK)} — ${inr(T.tds)}`, { module: 'payroll' }); V.toast(`TDS challan for ${inr(T.tds)} generated`, { tone: 'good' }); } } : null].filter(Boolean),
      };
    } });
  V.ai.intent({ id: 'payroll-advance', priority: 79,
    match: (t) => (/\b(salary advance|advance|staff loans?|loans?|emi)\b/.test(t) && !/\bbus\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const pool = V.db.scope('staff', (s) => !s.agency); const s = nameIn(raw || t, pool);
      const give = /\b(give|grant|sanction|new|add|approve|request|create|de do|dedo|chahiye)\b/.test(t);
      if (give) {
        const amt = V.ai.parseAmount ? V.ai.parseAmount(raw || t) : null; const mon = (t.match(/(\d+)\s*(months?|emis?|instal+ments?|mahine)/) || [])[1];
        const type = /festival|diwali|eid/.test(t) ? 'Festival advance' : /medical|hospital|surgery/.test(t) ? 'Medical advance' : /education|fees|college|school fees/.test(t) ? 'Child education loan' : 'Salary advance';
        const pre = { staff: s ? plain(s.name) : '', amount: amt || '', tenure: mon ? +mon : 6, type };
        setTimeout(() => { if (!document.querySelector('.voice')) loanForm(pre); }, 700);
        const capOk = !s || !amt || type !== 'Salary advance' || amt <= s.salary * 2;
        return { text: `Opening a **${type.toLowerCase()}**${s ? ` for **${s.name}**` : ''}${amt ? ` of **${inr(amt)}**` : ''}${mon ? ` over ${mon} months` : ''}. ${s ? `Their net pay is ${inr(V.payCalc(s.salary, { state: sch(s.schoolId).state }).net)}; ` : ''}${capOk ? 'it fits the policy.' : `that’s above the 2-month cap of ${inr(s.salary * 2)}.`}`, hi: `${s ? s.name + ' के लिए ' : ''}${amt ? inr(amt) + ' का ' : ''}एडवांस फ़ॉर्म खोल रहा हूँ।`, actions: [{ label: 'Open the form', icon: 'wallet', run: () => loanForm(pre) }, { label: 'Loans & advances', go: 'payroll/loans' }] };
      }
      const all = V.db.scope('staffLoans', (l) => l.status === 'Active' && (!s || l.staffId === s.id)); const req = V.db.scope('staffLoans', (l) => l.status === 'Requested');
      const out = V.sum(all, (l) => l.emi * (l.tenure - l.paid));
      return { text: s ? (all.length ? `**${s.name}** has ${all.length} active ${all.length > 1 ? 'loans' : 'loan'}: ${all.map((l) => `${l.type.toLowerCase()} ${inr(l.amount)}, ${l.tenure - l.paid} EMIs of ${inr(l.emi)} left`).join('; ')}.` : `**${s.name}** has no active loan or advance.`) : `**${all.length} active** loans and advances, **${inr(out)}** outstanding, recovering **${inr(V.sum(all, (l) => l.emi))}** a month. ${req.length} request${req.length === 1 ? '' : 's'} waiting for approval.`, hi: `${all.length} सक्रिय लोन/एडवांस, कुल बकाया **${inr(out)}**।`, actions: [{ label: 'Loans & advances', icon: 'wallet', go: 'payroll/loans' }] };
    } });
  V.ai.intent({ id: 'payroll-payslip', priority: 76,
    match: (t) => (/\b(payslip|pay slip|salary slip|salary of|take[- ]?home|net pay|net salary|ctc of|tankhwah)\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const s = nameIn(raw || t);
      if (!s) return { text: `Whose payslip? Say a name, e.g. “payslip of Neha Sethi”. ${mName(MK)} payslips are ${Math.min(...sids().map((x) => runKv().c[x].step)) >= 5 ? 'out' : 'in draft until the bank file'}.`, hi: 'किसकी सैलरी स्लिप चाहिए? नाम बताइए।', actions: [{ label: 'All payslips', icon: 'receipt', go: 'payroll/payslips' }] };
      const l = lineFor(s.id, MK); if (!l) return { text: `${s.name} is ${s.agency ? `paid by ${s.agency}, not school payroll` : 'not on this month’s payroll'}.` };
      return { text: `**${s.name}** (${roleLine(s)}, ${short(s.schoolId)}) — ${mName(MK)}: gross **${inr(l.pc.earned)}**, deductions ${inr(l.pc.ded)} (PF ${inr(l.pc.pf)}${l.pc.tds ? `, TDS ${inr(l.pc.tds)}` : ''}${l.pc.loan ? `, EMI ${inr(l.pc.loan)}` : ''}), **net ${inr(l.pc.net)}**.${l.lop ? ` ${l.lop} day${l.lop > 1 ? 's' : ''} LOP.` : ''} Annual CTC ${inrc(l.pc.ctcMonth * 12)}.`, hi: `**${s.name}** की ${mName(MK)} की नेट सैलरी **${inr(l.pc.net)}** है।`, actions: [{ label: 'Open payslip', icon: 'receipt', run: () => V.openPayslip(s.id) }, { label: 'Why did it change?', icon: 'sparkles', run: () => { const dd = V.openPayslip(s.id); setTimeout(() => { const b = dd && dd.el.querySelector('[data-act="ps-why"]'); if (b) b.click(); }, 200); } }] };
    } });
  V.ai.intent({ id: 'payroll-cost', priority: 71,
    match: (t) => (/\b(payroll|salary bill|wage bill|salary cost|staff cost|salaries|total salary)\b/.test(t) ? true : null),
    run: () => {
      const L = lines(); const T = totals(L); const P = totals(lines(addM(MK, -1))); const run = runKv(); const S = sids(); const st = Math.min(...S.map((x) => run.c[x].step)); const open = anomalies().filter((a) => !a.res).length;
      return { text: `${mName(MK)} payroll ${V.isGroup() ? 'for the group' : 'at ' + V.school().short}: **${inrc(T.net)} net** to ${T.n} staff, gross ${inrc(T.earned)}, cost to school **${inrc(T.cost)}** (${T.cost >= P.cost ? '+' : '−'}${V.fmt.pct(Math.abs(T.cost - P.cost) / (P.cost || 1), 1)} on ${mName(addM(MK, -1), true)}). ${st >= 5 ? 'Salaries are paid.' : `The run is at **${STEPS[st][0].toLowerCase()}**${open ? ` with ${open} item${open > 1 ? 's' : ''} to decide` : ''}; pay date ${V.fmt.date(payDate(MK), 'day')}.`}`, hi: `${mName(MK)} का कुल नेट वेतन **${inrc(T.net)}** (${T.n} कर्मचारी), स्कूल की कुल लागत **${inrc(T.cost)}**।`, actions: [{ label: 'Open payroll run', icon: 'wallet', go: 'payroll' }] };
    } });

  V.register({
    id: 'payroll', title: 'Payroll', group: 'people', icon: 'rupee', order: 2,
    aliases: ['payroll', 'salary', 'salaries', 'payslip', 'pay slip', 'pf', 'esi', 'tds', 'loans', 'advance', 'tankhwah', 'vetan'],
    badge: () => { const n = anomalies().filter((a) => !a.res).length + V.db.scope('staffLoans', (l) => l.status === 'Requested').length; return n || null; },
    seed, render,
    search: (q) => {
      const out = [];
      if (/payslip|salary|pay/.test(q)) { const name = q.replace(/payslip|salary|slip|of|pay/g, '').trim(); if (name.length > 2) V.db.scope('staff', (s) => !s.agency && s.name.toLowerCase().includes(name)).slice(0, 3).forEach((s) => out.push({ title: `Payslip — ${s.name}`, sub: `${mName(MK)} · ${roleLine(s)} · ${short(s.schoolId)}`, icon: 'receipt', run: () => V.openPayslip(s.id) })); }
      if ('statutory pf esi tds challan'.includes(q) || /^(pf|esi|tds)/.test(q)) out.push({ title: 'Statutory dues', sub: `TDS due ${V.fmt.date(dueOn(MK, 7), 'short')} · PF & ESI ${V.fmt.date(dueOn(MK, 15), 'short')}`, icon: 'shield', run: () => V.go('payroll/statutory') });
      V.db.scope('staffLoans', (l) => l.status === 'Requested' && (V.db.get('staff', l.staffId) || { name: '' }).name.toLowerCase().includes(q)).slice(0, 2).forEach((l) => out.push({ title: `${l.type} request — ${V.db.get('staff', l.staffId).name}`, sub: `${inr(l.amount)} · ${l.tenure} EMIs`, icon: 'wallet', run: () => V.go('payroll/loans') }));
      return out;
    },
    quick: [{ label: 'Continue payroll run', icon: 'play', run: () => V.go('payroll') }, { label: 'New salary advance', icon: 'wallet', run: () => loanForm() }, { label: 'Revise a salary', icon: 'edit', run: () => reviseForm() }],
  });
})();

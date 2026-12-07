/* Accounts — society books for a non-profit (Income & Expenditure), vouchers & ledgers,
   expenses vs budget, bank reconciliation, statutory (TDS / GST / 80G / audit trail)
   and AI anomaly detection. Uses V.fin helpers from fees.js. */
(function () {
  'use strict';
  const V = window.V;
  const F = V.fin;
  if (!V.icons['arrow-down-left']) V.icons['arrow-down-left'] = '<path d="M17 7 7 17M17 17H7V7"/>';

  V.css('acc', `
    .acc-fc { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 22px; align-items: start; }
    .acc-bal .li { padding: 11px 0; }
    .acc-bal .li b.num { font-size: 15px; }
    .acc-flag { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--line); }
    .acc-flag:last-child { border-bottom: 0; }
    .acc-flag .t b { display: block; font-weight: 600; font-size: 14px; }
    .acc-flag .t p { color: var(--ink-2); font-size: 13px; margin-top: 2px; line-height: 1.5; }
    .acc-flag .t small { display: block; color: var(--ink-3); font-size: 12px; margin-top: 4px; }
    .acc-flag.done { opacity: .62; }
    .acc-ev { margin: 0; padding: 0; list-style: none; }
    .acc-ev li { font-size: 13px; color: var(--ink-2); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; gap: 8px; }
    .acc-ev li:last-child { border-bottom: 0; }
    .acc-ev li .ic { color: var(--ink-3); flex: none; margin-top: 2px; }
    .acc-xml { background: var(--panel-2); border-radius: 14px; padding: 14px 16px; font: 12px/1.55 ui-monospace, Menlo, Consolas, monospace; color: var(--ink-2); max-height: 340px; overflow: auto; white-space: pre; }
    @media (max-width: 1100px) { .acc-fc { grid-template-columns: 1fr; } }
  `);

  /* =============================================================== constants */
  const CATS = ['Salaries & benefits', 'Utilities', 'Repairs & maintenance', 'Transport fuel', 'Events & activities', 'IT & software', 'Consumables & mess', 'Depreciation & other'];
  const LEDGERS = {
    income: ['Fee income', 'Admission fee', 'Interest income', 'Hall hire & other income', 'Donations — corpus', 'Donations — general'],
    expense: ['Salaries & benefits', 'Utilities', 'Repairs & maintenance', 'Transport fuel', 'Events & activities', 'IT & software', 'Consumables', 'Mess provisions', 'Security & housekeeping', 'Professional fees', 'Bank charges', 'Depreciation', 'Insurance'],
    balance: ['Bank — fee collection', 'Bank — salary', 'Fixed deposits', 'Cash in hand', 'TDS payable', 'Sundry creditors', 'Suspense'],
  };
  const ALL_LEDGERS = [...LEDGERS.expense, ...LEDGERS.income, ...LEDGERS.balance];
  const CAT_OF = { 'Salaries & benefits': 0, Utilities: 1, 'Repairs & maintenance': 2, 'Transport fuel': 3, 'Events & activities': 4, 'IT & software': 5, Consumables: 6, 'Mess provisions': 6, 'Security & housekeeping': 7, 'Professional fees': 7, 'Bank charges': 7, Depreciation: 7, Insurance: 7 };
  const VT = { Payment: 'PV', Receipt: 'RV', Journal: 'JV', Contra: 'CV' };
  const MODES = ['NEFT', 'RTGS', 'UPI', 'Cheque', 'Cash', 'Journal'];
  const CLASSIFY = [
    [/wiring|electric(al)? work|repair|plumb|paint|carpent|civil|leak|seepage|ac service|amc/i, 'Repairs & maintenance'],
    [/diesel|fuel|petrol|cng/i, 'Transport fuel'],
    [/electricity|power bill|water bill|water charges|discom/i, 'Utilities'],
    [/ration|vegetable|provision|mess|milk|grocer/i, 'Mess provisions'],
    [/stationer|paper|ream|chalk|marker|clean(ing)? material|consumable|toner|cartridge/i, 'Consumables'],
    [/software|licen[cs]e|laptop|internet|broadband|server|website|cloud|it support/i, 'IT & software'],
    [/event|annual day|tent|sound|decorat|stage|prize|trophy|sports day/i, 'Events & activities'],
    [/security|guard|housekeep|sanitation/i, 'Security & housekeeping'],
    [/audit|legal|consult|professional|advocate|chartered/i, 'Professional fees'],
    [/salary|wages|stipend/i, 'Salaries & benefits'],
    [/insurance|premium/i, 'Insurance'],
    [/bank charge|sms charge|commission/i, 'Bank charges'],
  ];
  const classify = (t) => (CLASSIFY.find(([re]) => re.test(t || '')) || [null, 'Repairs & maintenance'])[1];
  const CONTRACT = ['Repairs & maintenance', 'Events & activities', 'Security & housekeeping', 'Mess provisions', 'Transport fuel'];
  /** TDS rule of thumb for the prototype: 194C contractors (2%, 1% individuals) ≥ ₹30,000 per bill; 194J professional 10% / technical 2% ≥ ₹50,000. */
  const tdsFor = (ledger, amount, party) => {
    if (ledger === 'Professional fees' && amount >= 50000) return { s: '194J', r: 10, a: Math.round(amount * 0.1) };
    if (ledger === 'IT & software' && amount >= 50000) return { s: '194J', r: 2, a: Math.round(amount * 0.02) };
    if (CONTRACT.includes(ledger) && ledger !== 'Transport fuel' && ledger !== 'Mess provisions' && amount >= 30000) { const ind = !/pvt|ltd|services|systems|house|traders|solutions|electricals|india/i.test(party || ''); return { s: '194C', r: ind ? 1 : 2, a: Math.round(amount * (ind ? 0.01 : 0.02)) }; }
    return null;
  };
  const sy = V.sessionStart.getFullYear();
  const FY = `${sy}–${String((sy + 1) % 100).padStart(2, '0')}`;
  const MONTHS_FY = (() => { const out = []; for (let d = new Date(V.sessionStart); d <= V.today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) out.push(new Date(d)); return out; })();
  const daysIn = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const vendor = (name) => F.VENDORS.find((v) => v[1] === name);

  /* ============================================== I&E model (computed, not stored) */
  const modelCache = new Map();
  function model(sid) {
    const key = sid + V.iso(V.today);
    if (modelCache.has(key)) return modelCache.get(key);
    const sc = V.schoolOf(sid);
    const st = V.db.all('students').filter((s) => s.schoolId === sid && s.status === 'Active');
    const fee = V.sum(st, (s) => s.fee.annual) / 12;
    const nAdm = st.filter((s) => s.admitted >= V.iso(V.sessionStart)).length || Math.round(st.length * 0.08);
    const staffM = V.sum(V.db.all('staff').filter((x) => x.schoolId === sid), (x) => x.salary) * 1.27;
    const routes = V.db.all('routes').filter((r) => r.schoolId === sid);
    const fuelM = V.sum(routes, (r) => (2600 / (r.kmpl || 5.5)) * 92);
    const boarders = st.filter((s) => s.boarder).length;
    const out = MONTHS_FY.map((d, i) => {
      const mo = d.getMonth(); const u = (k) => F.u(sid + k + mo);
      const cur = mo === V.today.getMonth() && d.getFullYear() === V.today.getFullYear();
      const frac = cur ? V.today.getDate() / daysIn(d) : 1;
      const summer = [4, 5, 6, 7, 8].includes(mo); const vac = mo === 5 ? 0.12 : mo === 4 ? 0.62 : 1;
      const inc = (fee * (1 + (u('i') - 0.5) * 0.02) + (mo === 3 ? nAdm * 28000 * (sc.feeMul || 1) : mo === 4 ? nAdm * 3000 : 0) + fee * (0.018 + u('o') * 0.012)) * frac;
      const cat = [
        staffM * (mo >= 6 ? 1.03 : 1) * frac,
        fee * 0.06 * (summer ? 1.32 : sid === 'ddn' && (mo === 11 || mo === 0) ? 1.2 : 0.86) * (0.95 + u('u') * 0.1) * frac,
        fee * 0.05 * (mo === 5 ? 2.6 : mo === 4 ? 1.4 : 0.85 + u('m') * 0.3) * frac,
        fuelM * vac * (0.96 + u('f') * 0.08) * frac,
        fee * 0.016 * (mo === 7 ? 1.8 : mo === 10 ? 2.1 : mo === 11 ? 2.4 : mo === 5 ? 0.2 : 0.7) * frac,
        fee * 0.026 * (mo === 3 ? 3.2 : 0.75 + u('t') * 0.3) * frac,
        (fee * 0.03 * (0.9 + u('c') * 0.2) + boarders * 62000 / 12 * 0.82 * (mo === 5 ? 0.1 : 1)) * frac,
        fee * 0.2 * frac,
      ];
      return { d, m: V.MONTHS[mo], cur, frac, inc: Math.round(inc), cat: cat.map(Math.round), exp: Math.round(V.sum(cat, (x) => x)) };
    });
    modelCache.set(key, out);
    return out;
  }
  const modelOf = (ids) => { const ms = ids.map(model); return ms[0].map((row, i) => ({ m: row.m, d: row.d, cur: row.cur, frac: row.frac, inc: V.sum(ms, (x) => x[i].inc), exp: V.sum(ms, (x) => x[i].exp), cat: CATS.map((_, k) => V.sum(ms, (x) => x[i].cat[k])) })); };
  const budgetOf = (sid) => { const m = model(sid); const full = m.filter((x) => !x.cur); const per = CATS.map((_, k) => V.avg(full, (x) => x.cat[k]) * 12); const BM = [1.0, 0.93, 1.06, 0.97, 0.8, 1.09, 1.02, 1.03]; const CM = 0.97 + F.u(sid + 'bm') * 0.07; return per.map((v, k) => Math.round(v * BM[k] * CM * (1 + (F.u(sid + 'bud' + k) - 0.5) * 0.06) / 1000) * 1000); };
  const elapsed = () => { const m = MONTHS_FY.length - 1; return m + V.today.getDate() / daysIn(V.today); };

  /* ============================================================ balances */
  const bal = () => V.kv('acctBal', () => {
    const o = {};
    V.schools().forEach((sc) => { const m = model(sc.id); const inc = m[0] ? V.avg(m.filter((x) => !x.cur), (x) => x.inc) : 1e6; const sal = m[0].cat[0]; o[sc.id] = { col: Math.round(inc * (0.9 + F.u(sc.id + 'b1') * 0.5) / 100) * 100, sal: Math.round(sal * (0.18 + F.u(sc.id + 'b2') * 0.15) / 100) * 100, fd: Math.round(inc * (1.6 + F.u(sc.id + 'b3') * 2.4) / 100000) * 100000, cash: 12000 + Math.round(F.u(sc.id + 'b4') * 28) * 1000 }; });
    return o;
  });

  /* ============================================================= forecast */
  function forecast(ids) {
    const weeks = [];
    const start = V.addDays(V.today, 1);
    const B = bal();
    let e = V.sum(ids, (id) => B[id].col + B[id].sal); let dn = e;
    const st = V.db.all('students').filter((s) => ids.includes(s.schoolId) && s.status === 'Active');
    const q4 = V.sum(st, (s) => s.fee.annual) / 4; const due = V.sum(st, (s) => s.fee.due);
    const ms = ids.map(model); const lastFull = (k) => V.sum(ms, (m) => { const f = m.filter((x) => !x.cur); return f[f.length - 1].cat[k]; });
    const salM = lastFull(0); const opsM = [1, 2, 3, 4, 5, 6].reduce((t, k) => t + lastFull(k), 0) + lastFull(7) * 0.4;
    const adm = V.sum(ids, (id) => (V.schoolOf(id).feeMul || 1) * 28000 * Math.round(st.filter((s) => s.schoolId === id).length * 0.09));
    for (let w = 0; w < 13; w++) {
      const a = V.addDays(start, w * 7); const b = V.addDays(a, 6);
      const has = (day) => { for (let d = new Date(a); d <= b; d = V.addDays(d, 1)) if (d.getDate() === day) return true; return false; };
      const inJan = (lo, hi) => { for (let d = new Date(a); d <= b; d = V.addDays(d, 1)) if (d.getMonth() === 0 && d.getDate() >= lo && d.getDate() <= hi) return true; return false; };
      const q4w = (a.getMonth() === 11 && b.getMonth() === 0) || (a.getMonth() === 11 && a.getDate() >= 26) ? 0.1 : inJan(3, 9) ? 0.42 : inJan(10, 16) ? 0.2 : inJan(17, 23) ? 0.08 : inJan(24, 31) ? 0.05 : a.getMonth() === 1 ? 0.03 : 0.015;
      const admW = a.getMonth() === 1 || a.getMonth() === 2 ? adm / 8 : 0;
      const inflow = q4 * q4w + due * Math.max(0.01, 0.05 - w * 0.003) + admW;
      const out = (has(1) ? salM : 0) + (has(7) ? salM * 0.06 : 0) + opsM / 4.33;
      e += inflow - out; dn += inflow * 0.8 - out * 1.03;
      weeks.push({ a, label: V.fmt.date(a, 'short').replace(/\s\d{4}$/, ''), e: Math.round(e), d: Math.round(dn), inflow, out });
    }
    return { weeks, salM, opsM, start: V.sum(ids, (id) => B[id].col + B[id].sal) };
  }

  /* ================================================================= seed */
  function seed() {
    if (V.db.has('vouchers')) return;
    const r = V.seeded(81427);
    const vouchers = []; const lines = []; const dons = []; const flags = [];
    const yy = String(V.today.getFullYear()).slice(2);
    const DONORS = r.shuffle(['Kavita Bansal', 'Rajiv Mehrotra', 'Alumni Association 2004 batch', 'Sushma Arora', 'Harpreet Gill', 'Naresh Agarwal', 'Parent-Teacher Association', 'Dr. Anil Kapoor', 'Meera Joshi', 'Vikram Sethi', 'Rotary Club (local chapter)', 'Pooja Khanna', 'Sanjeev Malhotra', 'Anita Rawat', 'Alumni Association 2011 batch', 'Gurpreet Sandhu', 'Lions Club (city chapter)', 'Rekha Srivastava', 'Deepak Tiwari', 'Nidhi Chawla', 'Col. (Retd.) R. S. Negi', 'Farhan Siddiqui', 'Mohit Bhasin', 'Shalini Pant', 'Ashok Dixit', 'Old Students’ Trust', 'Ritu Khurana', 'Ajay Saxena', 'Neelam Bisht', 'Vandana Goel', 'Prakash Jha', 'Tanvi Kohli', 'Rohit Mittal', 'Sunaina Kaul', 'Hemant Arora', 'Manju Pandey']);
    let donI = 0;
    V.schools().forEach((sc) => {
      const sid = sc.id; const m = model(sid); const lastM = m.filter((x) => !x.cur).pop();
      const seq = { PV: 400 + r.int(0, 300), RV: 200 + r.int(0, 150), JV: 80 + r.int(0, 60), CV: 40 + r.int(0, 30) };
      const add = (o) => { const k = VT[o.type]; seq[k]++; const v = Object.assign({ id: `vch-${sid}-${seq[k]}${k}`, schoolId: sid, no: `${sc.code}/${k}/${yy}/${String(seq[k]).padStart(4, '0')}`, by: r.pick(['Vikas Jain', 'Accounts desk', 'Accounts desk']), st: 'Posted' }, o); if (o.type === 'Payment' && o.tds === undefined) { const t = tdsFor(v.ledger, v.amount, v.party); if (t) v.tds = t; } if (!v.tds) delete v.tds; vouchers.push(v); return v; };
      const day = (lo, hi) => { let d = V.addDays(V.today, -r.int(lo, hi)); if (d.getDay() === 0) d = V.addDays(d, -1); return V.iso(d); };
      const fuelV = sid === 'ddn' ? 'Doon Valley Fuels' : 'Highway Fuel Point';
      const elec = Math.round(lastM.cat[1] * 0.78 / 10) * 10;
      // routine payments
      add({ type: 'Payment', date: day(3, 6), ledger: 'Utilities', party: 'Electricity distribution board', narration: `Electricity bill for November — main meter (CA ••${r.digits(4)})`, amount: elec, mode: 'NEFT', ref: `EB-${r.digits(7)}`, tds: false });
      add({ type: 'Payment', date: day(8, 12), ledger: 'Utilities', party: 'Municipal water supply', narration: 'Water & sewerage charges, Oct–Nov', amount: Math.round(lastM.cat[1] * 0.12 / 10) * 10, mode: 'NEFT', ref: `WS-${r.digits(6)}`, tds: false });
      [2, 9, 16, 23, 30].forEach((d0) => add({ type: 'Payment', date: day(d0, d0 + 2), ledger: 'Transport fuel', party: fuelV, narration: `Diesel for buses — week ${V.fmt.date(V.addDays(V.today, -d0), 'short')}`, amount: Math.round(lastM.cat[3] / 4.33 * (0.92 + r.float(0, 0.16)) / 10) * 10, mode: 'NEFT', ref: `INV ${r.digits(5)}` }));
      add({ type: 'Payment', date: day(4, 6), ledger: 'Security & housekeeping', party: 'CleanCampus Pvt Ltd', narration: 'Housekeeping services, November', amount: Math.round(lastM.inc * 0.011 / 100) * 100, mode: 'NEFT', ref: `CC/${yy}/${r.digits(4)}` });
      add({ type: 'Payment', date: day(4, 6), ledger: 'Security & housekeeping', party: 'Sentinel Facility Services', narration: 'Security guards, November', amount: Math.round(lastM.inc * 0.009 / 100) * 100, mode: 'NEFT', ref: `SFS-${r.digits(4)}` });
      add({ type: 'Payment', date: day(10, 20), ledger: 'Consumables', party: 'Navyug Stationers', narration: 'Exam stationery — answer sheets, A4 reams, markers', amount: r.int(14, 38) * 1000 + r.int(0, 9) * 10, mode: 'NEFT', ref: `NS/${r.int(2200, 2400)}` });
      add({ type: 'Payment', date: day(6, 18), ledger: 'Repairs & maintenance', party: 'CoolAir HVAC Services', narration: 'Quarterly AMC — split ACs and server-room precision unit', amount: r.int(36, 64) * 1000, mode: 'NEFT', ref: `CA-AMC-${r.digits(4)}` });
      add({ type: 'Payment', date: day(12, 25), ledger: 'Repairs & maintenance', party: 'Sharma Electricals', narration: 'Rewiring of junior block corridor and DB replacement', amount: r.int(22, 58) * 1000, mode: r.pick(['NEFT', 'Cheque']), ref: `SE/${r.digits(3)}` });
      add({ type: 'Payment', date: day(14, 30), ledger: 'IT & software', party: 'Digital Bridge IT', narration: 'Toner cartridges and 4 replacement keyboards for the ICT lab', amount: r.int(9, 26) * 1000, mode: 'NEFT', ref: `DB-${r.digits(5)}` });
      add({ type: 'Payment', date: day(20, 35), ledger: 'Professional fees', party: 'Mehra & Associates, Chartered Accountants', narration: 'Internal audit fee — Q2', amount: r.int(55, 90) * 1000, mode: 'NEFT', ref: `MA/${yy}/${r.digits(3)}` });
      if (sid === 'ddn') [3, 10, 17, 24].forEach((d0) => add({ type: 'Payment', date: day(d0, d0 + 1), ledger: 'Mess provisions', party: 'Shree Ganesh Provisions', narration: 'Mess rations — rice, atta, dal, vegetables, milk', amount: Math.round(lastM.cat[6] / 4.6 / 10) * 10, mode: 'NEFT', ref: `SGP-${r.digits(4)}` }));
      add({ type: 'Payment', date: day(1, 4), ledger: 'Events & activities', party: 'Shiv Shakti Tent House', narration: 'Annual day — stage, lights and sound (advance)', amount: r.int(60, 110) * 1000, mode: 'NEFT', ref: `SSTH-${r.digits(3)}`, tds: sid === 'nda' ? false : undefined });
      // receipts
      [1, 8, 15, 22, 29].forEach((d0) => add({ type: 'Receipt', date: day(d0, d0), ledger: 'Fee income', party: 'Payment gateway settlement', narration: `Online fee collections settled T+1 (batch ${r.digits(6)})`, amount: Math.round(lastM.inc * (0.05 + r.float(0, 0.06)) / 10) * 10, mode: 'NEFT', ref: `PGS${r.digits(8)}` }));
      add({ type: 'Receipt', date: day(5, 20), ledger: 'Hall hire & other income', party: r.pick(['Shiksha Coaching Classes', 'City Chess Association', 'Weekend Robotics Club']), narration: 'Auditorium hire — 4 weekends (incl. GST 18%)', amount: r.int(4, 9) * 11800, mode: 'UPI', ref: `HH-${r.digits(4)}`, gst: true });
      add({ type: 'Receipt', date: day(2, 8), ledger: 'Interest income', party: 'Bank — fixed deposit', narration: `Interest on FD ••${r.digits(4)} (91 days)`, amount: r.int(28, 120) * 1000 + r.int(0, 999), mode: 'NEFT', ref: `FDINT${r.digits(6)}` });
      // journals & contra
      add({ type: 'Journal', date: V.iso(new Date(V.today.getFullYear(), V.today.getMonth(), 1)), ledger: 'Depreciation', party: '—', narration: 'Depreciation for November (WDV) — buildings, furniture, IT, vehicles', amount: Math.round(lastM.cat[7] * 0.32 / 100) * 100, mode: 'Journal', ref: 'AUTO-DEP' });
      add({ type: 'Journal', date: V.iso(new Date(V.today.getFullYear(), V.today.getMonth(), 1)), ledger: 'Salaries & benefits', party: 'Staff payroll', narration: 'Salary for November — gross incl. employer PF & gratuity provision', amount: Math.round(lastM.cat[0] / 100) * 100, mode: 'Journal', ref: 'PAYROLL-NOV' });
      add({ type: 'Contra', date: day(1, 3), ledger: 'Bank — fee collection', party: 'Cash in hand', narration: `Counter cash deposited to Bank A/c ••${F.acct(sid, 'col')}`, amount: r.int(60, 180) * 1000, mode: 'Cash', ref: `SLIP ${r.int(20000, 29999)}` });
      // --- anomalies (each grounded in vouchers) ---
      if (sid === 'dwk') {
        const ref = `NS/${r.int(2280, 2299)}`;
        const a = add({ type: 'Payment', date: day(9, 9), ledger: 'Consumables', party: 'Navyug Stationers', narration: 'Exam stationery — answer booklets', amount: 18640, mode: 'NEFT', ref });
        const b = add({ type: 'Payment', date: day(2, 2), ledger: 'Consumables', party: 'Navyug Stationers', narration: 'Answer booklets — exam stationery', amount: 18640, mode: 'NEFT', ref, by: 'Accounts desk' });
        flags.push({ id: 'af-dwk-1', sid, kind: 'Duplicate invoice', title: `Invoice ${ref} paid twice — Navyug Stationers`, text: `Two payment vouchers of ₹18,640 carry the same invoice number, seven days apart, entered by different users.`, amt: 18640, risk: 91, v: b.id, ev: [`${a.no} · ${V.fmt.date(a.date, 'short')} · ₹18,640 · ${ref}`, `${b.no} · ${V.fmt.date(b.date, 'short')} · ₹18,640 · ${ref}`, 'Same vendor GSTIN, same amount, narration words reordered', 'Second entry made by a different user from the counter terminal'] });
        [9900, 9900, 9900].forEach((amt, i) => add({ type: 'Payment', date: day(4 + i, 4 + i), ledger: 'Events & activities', party: 'Shiv Shakti Tent House', narration: `Annual day — chairs & shamiana, part ${i + 1}`, amount: amt, mode: 'Cash', ref: `SSTH-C${i + 1}`, tds: false }));
        flags.push({ id: 'af-dwk-2', sid, kind: 'Round-sum cash', title: 'Three cash payments of ₹9,900 to one vendor in three days', text: 'Splitting keeps each payment under the ₹10,000 cash limit (Sec 40A(3)) and below the accountant’s ₹10,000 approval threshold.', amt: 29700, risk: 84, v: null, ev: ['3 × ₹9,900 cash · Shiv Shakti Tent House · consecutive days', 'Same vendor received ₹60,000+ by NEFT for the same event', 'No quotation on file for the cash portion', 'Payments above ₹10,000 in cash to one party in a day are disallowed'] });
      }
      if (sid === 'ggn') {
        const v = add({ type: 'Payment', date: V.iso(V.today), ledger: 'Repairs & maintenance', party: 'CoolAir HVAC Services', narration: 'Chiller overhaul — senior block (bank details updated)', amount: 284000, mode: 'RTGS', ref: 'CA-OVH-118', st: 'Pending release' });
        flags.push({ id: 'af-ggn-1', sid, kind: 'Vendor bank change', title: 'CoolAir HVAC Services changed bank account 2 days before a ₹2,84,000 payment', text: 'The beneficiary account was changed by e-mail request, and the first payment to the new account is the largest this vendor has received.', amt: 284000, risk: 95, v: v.id, ev: ['Bank details changed 3 Dec via e-mail from a look-alike domain', 'New account at a different bank and city than the vendor’s GST address', 'Payment is 4.6× this vendor’s average invoice', 'No call-back verification logged'] });
        const rt = V.sortBy(V.db.all('routes').filter((x) => x.schoolId === sid), (x) => x.kmpl)[0];
        flags.push({ id: 'af-ggn-2', sid, kind: 'Unusual diesel spend', title: `Diesel per km on ${rt ? 'Route ' + rt.no + ' (' + rt.reg + ')' : 'one route'} is 31% above the fleet average`, text: 'GPS distance is flat month-on-month but fuel bills rose. Typical causes: pilferage, idling with AC on, or an injector fault.', amt: 21400, risk: 68, v: null, ev: [`Fleet average ${(6.1).toFixed(1)} km/l · this bus ${(rt ? rt.kmpl : 4.8).toFixed(1)} km/l`, 'GPS: 2,540 km in November (Oct: 2,560 km)', 'Fuel bills: ₹68,900 (Oct: ₹52,300)', 'Two fills on the same day, 14 Nov'] });
      }
      if (sid === 'nda') {
        const ss = vouchers.find((x) => x.schoolId === sid && x.party === 'Shiv Shakti Tent House' && x.mode === 'NEFT');
        flags.push({ id: 'af-nda-1', sid, kind: 'TDS not deducted', title: `${V.fmt.inr(ss.amount)} paid to Shiv Shakti Tent House without TDS u/s 194C`, text: 'A contract payment above ₹30,000 went out without deduction. Interest at 1% a month and disallowance of 30% of the expense apply until it is fixed.', amt: Math.round(ss.amount * 0.02), risk: 72, v: ss.id, ev: [`${ss.no} · ${V.fmt.inr(ss.amount)} · ${ss.narration}`, 'Vendor PAN on file is of a firm → 2% applies', 'No lower-deduction certificate on file'] });
        const v = add({ type: 'Payment', date: day(6, 6), ledger: 'Events & activities', party: 'Ms. Ritu Saxena (coordinator)', narration: 'Reimbursement — inter-school fest travel (claim EC-114)', amount: 14600, mode: 'NEFT', ref: 'EC-114' });
        add({ type: 'Payment', date: day(1, 1), ledger: 'Events & activities', party: 'Ms. Ritu Saxena (coordinator)', narration: 'Reimbursement — fest travel bills (claim EC-121)', amount: 14600, mode: 'NEFT', ref: 'EC-121' });
        flags.push({ id: 'af-nda-2', sid, kind: 'Duplicate claim', title: 'Same travel bills claimed twice — ₹14,600', text: 'Claims EC-114 and EC-121 attach the same three cab invoices (identical invoice numbers and timestamps).', amt: 14600, risk: 80, v: v.id, ev: ['EC-114 approved 29 Nov · EC-121 approved 4 Dec', 'Invoice images match (perceptual hash 98% similar)', 'Both reimbursed to the same bank account'] });
      }
      if (sid === 'ddn') {
        const v = vouchers.filter((x) => x.schoolId === sid && x.party === 'Shree Ganesh Provisions')[0];
        flags.push({ id: 'af-ddn-1', sid, kind: 'Rate above contract', title: 'Mess provisions billed 12% above the contracted rate card', text: 'Rice, atta and dal on the last four bills are priced above the rates agreed in April; the difference adds up to about ₹38,000 this term.', amt: 38200, risk: 64, v: v && v.id, ev: ['Atta ₹41/kg billed vs ₹36/kg contracted', 'Toor dal ₹168/kg billed vs ₹149/kg', 'Quantities consistent with 312 boarders — no over-supply'] });
        [9800, 9700].forEach((amt, i) => add({ type: 'Payment', date: day(5 + i * 3, 5 + i * 3), ledger: 'Repairs & maintenance', party: 'Local plumber (cash)', narration: 'Hostel washroom repairs', amount: amt, mode: 'Cash', ref: `CASH-${i + 1}`, tds: false }));
        flags.push({ id: 'af-ddn-2', sid, kind: 'Round-sum cash', title: 'Cash repairs just under ₹10,000 with no bills', text: 'Two near-round cash payments to an unnamed plumber without a vendor record, invoice or work order.', amt: 19500, risk: 58, v: null, ev: ['₹9,800 and ₹9,700 in cash, 3 days apart', 'No vendor master entry, PAN or GSTIN', 'No hostel maintenance ticket matches these dates'] });
      }
      if (sid === 'lko') {
        const v = add({ type: 'Payment', date: V.iso(V.addDays(V.today, -(V.today.getDay() + 1) % 7 - 6)), ledger: 'IT & software', party: 'EduTech Solutions', narration: 'Smart-class content licence — renewal', amount: 72000, mode: 'NEFT', ref: 'ETS-LIC-7731' });
        flags.push({ id: 'af-lko-1', sid, kind: 'Segregation of duties', title: '₹72,000 voucher created and approved by the same user on a Sunday', text: 'The maker–checker rule was bypassed: one login created, approved and released the payment outside working hours.', amt: 72000, risk: 76, v: v.id, ev: ['Created 11:42 pm, approved 11:44 pm, released 11:47 pm', 'Same user and device for all three steps', 'Licence renewal not due until March per the contract'] });
      }
      // --- bank statement lines (fee collection account) ---
      const mine = vouchers.filter((x) => x.schoolId === sid && V.daysBetween(x.date, V.today) <= 12 && !['Journal', 'Cash', 'Cheque'].includes(x.mode) && x.st === 'Posted');
      mine.slice(0, 9).forEach((x) => { const net = x.amount - (x.tds ? x.tds.a : 0); lines.push({ id: `bl-${x.id}`, schoolId: sid, date: x.date, desc: `${x.type === 'Receipt' ? 'NEFT CR' : x.mode === 'Cheque' ? 'CHQ PAID' : x.mode + ' DR'} ${x.party.toUpperCase().replace(/[^A-Z ]/g, '').slice(0, 22)} ${x.ref || ''}`.trim(), amt: x.type === 'Receipt' ? net : -net, st: 'Matched', conf: 100, v: x.id }); });
      const pc = V.db.all('payments').filter((p) => p.schoolId === sid && p.clr === 'Cleared' && V.daysBetween(p.at, V.today) <= 12).slice(0, 2);
      pc.forEach((p, i) => lines.push({ id: `bl-chq-${p.id}`, schoolId: sid, date: V.iso(V.addDays(p.at, 2)), desc: `CLG CR CHQ ${p.chq}`, amt: p.amount, st: i === 0 ? 'Suggested' : 'Matched', conf: i === 0 ? 92 : 100, why: i === 0 ? `Cheque ${p.chq} · ${p.name} · amount and cheque no. match, date 2 days later` : '', p: p.id }));
      const cc = vouchers.find((x) => x.schoolId === sid && x.party === 'CleanCampus Pvt Ltd');
      if (cc) lines.push({ id: `bl-sug-${sid}`, schoolId: sid, date: V.iso(V.addDays(V.parseISO(cc.date), 1)), desc: 'NEFT DR CLEANCAMPUS PVT', amt: -(cc.amount - (cc.tds ? cc.tds.a : 0) - 500), st: 'Suggested', conf: 78, why: `${cc.no} · ₹500 short — likely a debit note for a missed shift`, v: cc.id });
      lines.push({ id: `bl-int-${sid}`, schoolId: sid, date: V.iso(V.addDays(V.today, -r.int(1, 4))), desc: 'INT.PD SB A/C QTR', amt: r.int(8000, 24000), st: 'Unmatched', conf: 0, kind: 'interest' });
      lines.push({ id: `bl-chg-${sid}`, schoolId: sid, date: V.iso(V.addDays(V.today, -r.int(2, 6))), desc: 'SMS ALERT CHGS + GST', amt: -r.pick([354, 472, 590]), st: 'Unmatched', conf: 0, kind: 'charges' });
      if (r.chance(0.7)) lines.push({ id: `bl-unk-${sid}`, schoolId: sid, date: V.iso(V.addDays(V.today, -r.int(1, 5))), desc: `NEFT CR ${r.pick(['RAKESH K', 'S GUPTA', 'MANOJ ENTERPRISES', 'A VERMA'])} N${r.digits(9)}`, amt: r.pick([25000, 39500, 41250, 18000]), st: 'Unmatched', conf: 0, kind: 'unknown' });
      // --- donations ---
      DONORS.slice(donI, donI += r.int(5, 7)).forEach((d, i) => {
        const amt = r.pick([5100, 11000, 21000, 25000, 51000, 100000, 150000, 250000]); const mode = r.weighted([['Cheque', 40], ['NEFT', 35], ['UPI', 18], ['Cash', 7]]);
        dons.push({ id: `don-${sid}-${i}`, schoolId: sid, donor: d, pan: /Association|Club/.test(d) ? 'AAAT' + r.digits(4) + 'X' : 'XXXXX' + r.digits(4) + 'X', amount: mode === 'Cash' ? r.pick([1500, 2000, 5000]) : amt, mode, date: V.iso(V.addDays(V.today, -r.int(3, 220))), purpose: r.pick(['Library corpus', 'Scholarship fund', 'Smart classrooms', 'General', 'Sports complex']), r80: mode === 'Cash' && amt > 2000 ? 'Not eligible' : r.chance(0.72) ? 'Issued' : 'Pending' });
      });
    });
    // extra expense claims for the approval queue
    const apv = V.db.all('approvals');
    V.schools().forEach((sc, i) => {
      const st = V.db.all('staff').filter((x) => x.schoolId === sc.id && x.type === 'Teaching');
      [['Robotics competition — travel & registration', 'Train tickets for 6 students + 2 teachers, registration ₹4,000', 18600], ['Science exhibition materials', 'Bills from 3 shops · within the activity budget head', 7450]].slice(0, i % 2 ? 0 : 1).forEach(([t, d, a], j) => {
        const who = r.pick(st);
        apv.push({ id: `apv-ec-${sc.id}-${j}`, schoolId: sc.id, type: 'Expense claim', module: 'accounts', title: `${who.name} · ${t}`, detail: d, amount: a + r.int(0, 30) * 10, by: who.name, ref: null, status: 'Pending', at: Date.now() - r.int(2, 50) * 3600e3 });
      });
    });
    const aud = V.db.all('audit'); const H = 3600e3; const now = Date.now();
    [[2, 'Payment-gateway settlement posted as receipt vouchers — 5 campuses', 'accounts'], [7, 'Bank feed auto-match: 45 statement lines matched, 19 queued for review', 'accounts'], [9, 'Anomaly scan: 9 open flags (2 new — vendor bank change, duplicate claim)', 'accounts'], [26, 'TDS u/s 194C computed on 23 contractor payments', 'accounts'], [30, 'Auto-reconciled 412 online fee payments by UTR', 'fees'], [52, 'Late fee levied per rule on 24 accounts crossing T+15', 'fees'], [100, 'Depreciation journal for November posted (WDV)', 'accounts'], [118, 'Cheque clearance watch: 5 cheques flagged after 4 working days', 'fees']].forEach(([h, text, module]) => aud.push({ at: now - h * H, text, module, user: 'Vidyora AI', role: 'Automation', schoolId: null }));
    [[5, 'Payment approved — CleanCampus Pvt Ltd, November housekeeping bill', 'accounts', 'dwk'], [29, 'Fee structure reviewed for session 2027–28 — no changes saved', 'fees', null], [75, 'Bank reconciliation for November signed off — Gurugram', 'accounts', 'ggn']].forEach(([h, text, module, sid]) => aud.push({ at: now - h * H, text, module, user: 'Mr. Vikas Jain', role: 'Accounts Head', schoolId: sid }));
    aud.sort((a, b) => b.at - a.at);
    V.db.set('vouchers', vouchers.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)));
    V.db.set('bankLines', lines);
    V.db.set('donations', dons);
    V.kvSet('acctFlags', flags.map((f) => Object.assign({ st: 'Open' }, f)));
    bal();
    V.save();
  }

  /* ============================================================ helpers */
  const flags = () => V.kv('acctFlags', []);
  const flagsIn = () => flags().filter((f) => F.sids().includes(f.sid));
  const refreshAcc = () => { modelCache.clear(); if (V.router.current && V.router.current.id === 'accounts') V.refresh(); };
  const sumBal = (ids, k) => V.sum(ids, (id) => (bal()[id] || {})[k] || 0);
  const vType = (v) => ({ Payment: 'bad', Receipt: 'good', Journal: 'neutral', Contra: 'info' }[v.type]);
  const amtCell = (v) => `<b class="num" style="color:var(--${v.type === 'Receipt' ? 'good' : 'ink'})">${v.type === 'Receipt' ? '+' : v.type === 'Payment' ? '−' : ''}${V.fmt.inr(v.amount)}</b>`;

  function voucherForm(pre = {}) {
    const sids = V.schools().map((s) => s.id);
    V.ui.form({
      title: pre.title || 'New voucher', sub: 'Say it the way you would tell the accountant — ledger, TDS and cost centre are worked out for you',
      voiceSample: 'paid 42,000 to Sharma Electricals for wiring repair by NEFT',
      values: Object.assign({ type: 'Payment', date: V.iso(V.today), mode: 'NEFT', campus: V.activeSchoolId() }, pre.values || {}),
      fields: [
        { key: 'type', label: 'Voucher type', type: 'select', options: ['Payment', 'Receipt', 'Journal', 'Contra'], required: true, aliases: ['voucher', 'type'] },
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['dated', 'date'] },
        { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['paid', 'received', 'amount', 'rupees'] },
        { key: 'party', label: 'Party', required: true, aliases: ['to', 'from', 'payee', 'vendor', 'party'], placeholder: 'Vendor, donor or staff member' },
        { key: 'narration', label: 'Narration', type: 'textarea', span: 2, required: true, aliases: ['for', 'towards', 'being', 'narration'] },
        { key: 'mode', label: 'Mode', type: 'select', options: MODES, aliases: ['by', 'via', 'through', 'mode'] },
        { key: 'ledger', label: 'Ledger head', type: 'select', options: ['Auto-classify (AI)', ...ALL_LEDGERS], aliases: ['ledger', 'head', 'account'], hint: 'Leave on auto — the AI reads the narration' },
        { key: 'campus', label: 'Cost centre (campus)', type: 'select', options: sids.map((id) => ({ value: id, label: V.schoolOf(id).short })), aliases: ['campus', 'cost centre', 'branch'] },
        { key: 'ref', label: 'Invoice / reference no.', aliases: ['invoice', 'bill', 'reference'] },
      ],
      submitLabel: 'Post voucher', submitIcon: 'check',
      onSubmit: (v) => { const r = postVoucher(v); if (!r) return false; V.toast(`Posted **${r.no}** · ${r.ledger} · ${V.fmt.inr(r.amount)}${r.tds ? ` · TDS ${r.tds.s} ${V.fmt.inr(r.tds.a)} deducted` : ''}`, { tone: 'good' }); refreshAcc(); },
    });
  }
  function postVoucher(v) {
    const amount = Math.round(+v.amount || 0); if (amount <= 0) { V.toast('Enter an amount', { tone: 'warn' }); return null; }
    const sid = V.isGroup() ? (v.campus || V.activeSchoolId()) : V.state.ui.school; const sc = V.schoolOf(sid);
    const ledger = !v.ledger || /Auto/.test(v.ledger) ? (v.type === 'Receipt' ? (/donat/i.test(v.narration) ? 'Donations — general' : /hire/i.test(v.narration) ? 'Hall hire & other income' : /interest/i.test(v.narration) ? 'Interest income' : 'Fee income') : classify(`${v.narration} ${v.party}`)) : v.ledger;
    const k = VT[v.type] || 'PV'; const n = V.db.all('vouchers').filter((x) => x.schoolId === sid && x.no.includes(`/${k}/`)).length + 500;
    const rec = { schoolId: sid, no: `${sc.code}/${k}/${String(V.today.getFullYear()).slice(2)}/${String(n).padStart(4, '0')}`, type: v.type, date: v.date || V.iso(V.today), ledger, party: v.party || '—', narration: v.narration || '', amount, mode: v.mode || 'NEFT', ref: v.ref || '', by: V.role().name, st: 'Posted' };
    if (v.type === 'Payment') { const t = tdsFor(ledger, amount, rec.party); if (t) rec.tds = t; }
    const out = V.db.add('vouchers', rec);
    if (v.type === 'Payment' && bal()[sid]) { bal()[sid].col -= amount - (rec.tds ? rec.tds.a : 0); V.save(); }
    if (v.type === 'Receipt' && bal()[sid]) { bal()[sid].col += amount; V.save(); }
    V.log(`Voucher ${rec.no} posted: ${v.type} ${V.fmt.inr(amount)} ${v.type === 'Receipt' ? 'from' : 'to'} ${rec.party} — ${ledger}${rec.tds ? ` (TDS ${rec.tds.s} ${V.fmt.inr(rec.tds.a)})` : ''}`, { module: 'accounts', schoolId: sid });
    return out;
  }
  function voucherDrawer(v) {
    if (!v) return;
    const fl = flags().find((f) => f.v === v.id);
    V.ui.drawer({
      title: `${v.type} voucher ${V.esc(v.no)}`, sub: `${V.fmt.date(v.date, 'day')} · ${V.esc(V.schoolOf(v.schoolId).short)} cost centre`,
      body: `${fl ? `<div class="fin-doc" style="margin-bottom:16px">${F.check(null, `**AI flag — ${fl.kind}.** ${fl.text}`)}</div>` : ''}${V.ui.kv([['Party', V.esc(v.party)], ['Ledger head', V.esc(v.ledger)], ['Narration', V.esc(v.narration)], ['Amount', `<b>${V.fmt.inr(v.amount)}</b>`], ['TDS', v.tds ? `${v.tds.s} @ ${v.tds.r}% · ${V.fmt.inr(v.tds.a)} · net paid ${V.fmt.inr(v.amount - v.tds.a)}` : v.type === 'Payment' ? 'Not applicable' : '—'], ['GST', v.gst ? `Output GST 18% · ${V.fmt.inr(Math.round(v.amount * 18 / 118))} (taxable hall hire)` : '—'], ['Mode & reference', `${V.esc(v.mode)}${v.ref ? ' · ' + V.esc(v.ref) : ''}`], ['Entered by', V.esc(v.by)], ['Status', V.ui.badge(v.st, v.st === 'Posted' ? 'good' : 'warn')]])}`,
      actions: [{ label: 'Print voucher', kind: 'soft', icon: 'printer', keepOpen: true, onClick: () => printVoucher(v) }, ...(v.st === 'On hold' ? [{ label: 'Release payment', icon: 'check', onClick: () => { v.st = 'Posted'; V.save(); V.log(`Released held voucher ${v.no}`, { module: 'accounts', schoolId: v.schoolId }); V.toast(`${v.no} released`, { tone: 'good' }); refreshAcc(); } }] : v.type === 'Payment' ? [{ label: 'Hold payment', kind: 'danger', icon: 'lock', onClick: () => { v.st = 'On hold'; V.save(); V.log(`Payment on voucher ${v.no} put on hold`, { module: 'accounts', schoolId: v.schoolId }); V.toast(`${v.no} on hold`, { tone: 'warn' }); refreshAcc(); } }] : [])],
    });
  }
  function printVoucher(v) {
    const sc = V.schoolOf(v.schoolId);
    V.ui.print(`Voucher ${v.no}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p>Aranya Education Society · ${v.type} voucher</p><table><tr><th>Voucher no.</th><td>${V.esc(v.no)}</td><th>Date</th><td>${V.fmt.date(v.date)}</td></tr><tr><th>Party</th><td colspan="3">${V.esc(v.party)}</td></tr><tr><th>Ledger</th><td colspan="3">${V.esc(v.ledger)} · cost centre ${V.esc(sc.short)}</td></tr><tr><th>Being</th><td colspan="3">${V.esc(v.narration)}</td></tr><tr><th>Amount</th><td>${V.fmt.inr(v.amount)}</td><th>TDS</th><td>${v.tds ? `${v.tds.s} · ${V.fmt.inr(v.tds.a)}` : '—'}</td></tr><tr><th>Mode</th><td>${V.esc(v.mode)}</td><th>Ref.</th><td>${V.esc(v.ref || '—')}</td></tr></table><p style="margin-top:48px;display:flex;justify-content:space-between"><span>Prepared by</span><span>Checked by</span><span>Authorised signatory</span></p>`);
  }
  function xmlExport() {
    const vs = V.db.scope('vouchers').slice(0, 60);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE>\n  <HEADER><COMPANY>Aranya Education Society</COMPANY><PERIOD>${V.iso(V.sessionStart)} to ${V.iso(V.today)}</PERIOD></HEADER>\n  <BODY>\n${vs.map((v) => `    <VOUCHER TYPE="${v.type}" NUMBER="${V.esc(v.no)}" DATE="${v.date.replace(/-/g, '')}">\n      <PARTY>${V.esc(v.party)}</PARTY>\n      <LEDGER>${V.esc(v.ledger)}</LEDGER>\n      <COSTCENTRE>${V.esc(V.schoolOf(v.schoolId).short)}</COSTCENTRE>\n      <AMOUNT>${v.type === 'Receipt' ? '' : '-'}${v.amount.toFixed(2)}</AMOUNT>${v.tds ? `\n      <TDS SECTION="${v.tds.s}" RATE="${v.tds.r}">${v.tds.a.toFixed(2)}</TDS>` : ''}\n      <NARRATION>${V.esc(v.narration)}</NARRATION>\n    </VOUCHER>`).join('\n')}\n  </BODY>\n</ENVELOPE>`;
    V.ui.modal({
      title: 'Accounting export (XML)', sub: `${vs.length} vouchers · ${V.scopeLabel()} · ready to import into the accounting package`, size: 'lg',
      body: `<div class="acc-xml">${V.esc(xml)}</div><p class="fin-sub mt">Ledger masters and cost centres are created on import if missing. Every export is written to the audit trail.</p>`,
      actions: [{ label: 'Copy', kind: 'soft', icon: 'copy', keepOpen: true, onClick: () => { try { navigator.clipboard.writeText(xml).catch(() => {}); } catch (e) { /* ignore */ } V.toast('XML copied', { tone: 'good' }); } },
        { label: 'Download .xml', icon: 'download', onClick: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' })); a.download = `aranya-vouchers-${V.iso(V.today)}.xml`; document.body.appendChild(a); a.click(); a.remove(); V.log(`Accounting export (XML) downloaded — ${vs.length} vouchers`, { module: 'accounts' }); V.toast('Export downloaded', { tone: 'good' }); } }],
    });
    V.log(`Accounting export (XML) generated — ${vs.length} vouchers`, { module: 'accounts' });
  }

  /* ================================================================ render */
  function render(root, ctx) {
    const TABS = ['overview', 'vouchers', 'expenses', 'bank-recon', 'statutory', 'anomalies'];
    const tab = TABS.includes(ctx.sub) ? ctx.sub : 'overview';
    modelCache.clear();
    const open = flagsIn().filter((f) => f.st === 'Open' || f.st === 'Investigating');
    const claims = V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Expense claim');
    const unm = V.db.scope('bankLines', (l) => l.st !== 'Matched');
    const pg = V.ui.page(root, {
      title: 'Society <b>accounts</b>', sub: [`Aranya Education Society · non-profit`, `FY ${FY}`, 'Income & Expenditure basis'],
      tabs: [{ id: 'overview', label: 'Overview' }, { id: 'vouchers', label: 'Vouchers' }, { id: 'expenses', label: 'Expenses', count: claims.length || null }, { id: 'bank-recon', label: 'Bank reconciliation', count: unm.length || null }, { id: 'statutory', label: 'Statutory' }, { id: 'anomalies', label: 'Anomalies', count: open.length || null }],
      tab,
      actions: [{ label: 'Accounting export (XML)', icon: 'download', kind: 'ghost', onClick: xmlExport }, { label: 'New voucher', icon: 'plus', onClick: () => voucherForm() }],
    });
    ({ overview, vouchers, expenses, 'bank-recon': recon, statutory, anomalies })[tab]({ pg, open, claims, query: ctx.query || {} });
  }

  /* --------------------------------------------------------------- overview */
  function overview({ pg, open }) {
    const ids = F.sids(); const M = modelOf(ids);
    const inc = V.sum(M, (x) => x.inc), exp = V.sum(M, (x) => x.exp), sur = inc - exp;
    const bank = sumBal(ids, 'col') + sumBal(ids, 'sal'); const fd = sumBal(ids, 'fd');
    const fc = forecast(ids); const low = V.sortBy(fc.weeks, (w) => w.d)[0];
    const runway = (bank + fd) / ((fc.salM + fc.opsM) || 1);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Income · FY to date', value: inc, fmt: 'inrc', sub: 'incl. admissions & interest', spark: M.slice(0, -1).map((x) => x.inc), icon: 'trending-up' },
        { label: 'Expenditure · FY to date', value: exp, fmt: 'inrc', sub: `${Math.round(V.sum(M, (x) => x.cat[0]) / (exp || 1) * 100)}% on salaries`, spark: M.slice(0, -1).map((x) => x.exp), sparkColor: 'var(--s2)', icon: 'trending-down' },
        { label: 'Surplus', value: sur, fmt: 'inrc', sub: `${(sur / (inc || 1) * 100).toFixed(1)}% of income · reinvested`, tone: sur >= 0 ? 'good' : 'bad', icon: 'scale' },
        { label: 'Bank & fixed deposits', value: bank + fd, fmt: 'inrc', sub: `${V.fmt.inrc(fd)} in FDs`, href: 'accounts/bank-recon', icon: 'building' },
        { label: 'Cash runway', value: runway.toFixed(1) + ' months', sub: 'at current monthly outgo', icon: 'gauge' },
      ])}
      <div id="ao-ai" class="mt"></div>
      <div class="grid g-32 mt">
        ${V.ui.panel({ title: 'Income & Expenditure', sub: `Monthly · FY ${FY} · ${V.MONTHS[V.today.getMonth()]} to date`, body: '<div class="chart" id="ao-ie"></div>' })}
        ${V.ui.panel({ title: 'Cash & bank', sub: V.isGroup() ? 'By campus · fee-collection, salary & FD accounts' : 'Accounts of this campus', flush: V.isGroup(), body: '<div id="ao-b"></div>' })}
      </div>
      ${V.ui.panel({ cls: 'mt', title: '90-day cash-flow forecast', sub: 'Expected vs downside (Q4 collections 20% slower) · salaries on the 1st, TDS on the 7th, Q4 fees from 10 Jan', right: `${V.ui.btn('Explain', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'ao-ex' })}`, body: `<div class="acc-fc"><div class="chart" id="ao-fc"></div><div class="fin-doc" id="ao-nar"></div></div>` })}
      ${V.ui.panel({ cls: 'mt', title: 'Accounting automations', sub: 'Runs on schedule — toggle or run any rule now', flush: true, body: '<div id="ao-au"></div>' })}`;

    // AI strip
    const ins = [];
    const idle = Math.max(0, Math.round((low.e - fc.salM * 1.5) / 100000) * 100000);
    if (idle >= 500000) ins.push({ tone: 'good', text: `Even at its lowest point (week of **${low.label}**) the forecast keeps **${V.fmt.inrc(low.e)}** in current accounts — **${V.fmt.inrc(idle)}** more than 1.5 months of salaries. A 91-day FD at 6.9% would earn about **${V.fmt.inrc(idle * 0.069 * 91 / 365)}**.`, action: { label: `Book FD sweep of ${V.fmt.inrc(idle)}`, icon: 'building', run: () => { const B = bal(); let left = idle; ids.forEach((id) => { const share = Math.min(left, Math.max(0, Math.round((B[id].col - fc.salM / ids.length) / 100000) * 100000)); if (share <= 0) return; B[id].col -= share; B[id].fd += share; left -= share; V.db.add('vouchers', { schoolId: id, no: `${V.schoolOf(id).code}/CV/${String(V.today.getFullYear()).slice(2)}/${String(900 + V.db.all('vouchers').length % 99).padStart(4, '0')}`, type: 'Contra', date: V.iso(V.today), ledger: 'Fixed deposits', party: 'Bank — fixed deposit', narration: `Sweep to 91-day FD @ 6.9% from Bank A/c ••${F.acct(id, 'col')}`, amount: share, mode: 'NEFT', ref: 'FD-SWEEP', by: V.role().name, st: 'Posted' }); }); V.save(); V.log(`Booked FD sweep of ${V.fmt.inrc(idle - left)} (91 days @ 6.9%)`, { module: 'accounts' }); setTimeout(refreshAcc, 1200); return `${V.fmt.inrc(idle - left)} moved to a 91-day FD — contra voucher posted`; } } });
    else ins.push({ tone: 'warn', text: `In the downside case the balance dips to **${V.fmt.inrc(low.d)}** in the week of **${low.label}** — under 1.5 months of salaries. Pull forward Q4 nudges or keep the FD maturing on ${V.fmt.date(V.addDays(V.today, 24), 'short')} liquid.`, action: { label: 'Keep the FD liquid', icon: 'lock', run: () => { V.log('Instructed bank not to auto-renew the FD maturing this month', { module: 'accounts' }); return 'FD set to credit the current account on maturity'; } } });
    if (V.isGroup()) {
      const marg = V.schools().map((sc) => { const m = model(sc.id); const i = V.sum(m, (x) => x.inc), e = V.sum(m, (x) => x.exp); return { sc, mg: (i - e) / (i || 1), d: i - e }; }).sort((a, b) => a.mg - b.mg)[0];
      ins.push({ tone: marg.mg < 0.03 ? 'bad' : 'info', text: `**${marg.sc.short}** has the thinnest margin: **${(marg.mg * 100).toFixed(1)}%** (${V.fmt.inrc(marg.d)} ${marg.d >= 0 ? 'surplus' : 'deficit'} FY to date). Salaries are ${Math.round(V.sum(model(marg.sc.id), (x) => x.cat[0]) / (V.sum(model(marg.sc.id), (x) => x.inc) || 1) * 100)}% of its income against ~55% elsewhere.`, action: { label: 'Draft a cost review for the board', icon: 'file', run: () => { V.notify({ title: `${marg.sc.short} cost review drafted`, text: 'Staffing ratio, transport routes and fee band options for the board pack', tone: 'info', icon: 'scale', href: 'accounts/expenses' }); V.log(`Drafted cost review for ${marg.sc.short} (margin ${(marg.mg * 100).toFixed(1)}%)`, { module: 'accounts' }); return 'Cost review added to the board pack'; } }, secondary: { label: 'Budget vs actual', go: 'accounts/expenses' } });
    }
    const hi = open.filter((f) => f.risk >= 80);
    if (hi.length) ins.push({ tone: 'bad', text: `**${V.plural(hi.length, 'high-risk anomaly', 'high-risk anomalies')}** need${hi.length === 1 ? 's' : ''} a decision — ${hi.map((f) => f.kind.toLowerCase()).join(', ')} · **${V.fmt.inrc(V.sum(hi, (f) => f.amt))}** at stake.`, action: { label: 'Review anomalies', icon: 'alert', run: () => { V.go('accounts/anomalies'); return false; } } });
    V.ai.strip(pg.body.querySelector('#ao-ai'), ins.slice(0, 3));

    V.chart.bar(pg.body.querySelector('#ao-ie'), { labels: M.map((x) => x.m + (x.cur ? '*' : '')), fmt: 'inrc', height: 250, series: [{ name: 'Income', values: M.map((x) => x.inc) }, { name: 'Expenditure', values: M.map((x) => x.exp), color: 'var(--s2)' }] });
    const B = bal();
    if (V.isGroup()) pg.body.querySelector('#ao-b').innerHTML = `<div class="twrap"><table class="tbl fin-nw"><thead><tr><th>Campus</th><th class="r">Fee a/c</th><th class="r">Salary a/c</th><th class="r">FDs</th><th class="r">Cash</th></tr></thead><tbody>${V.schools().map((sc) => `<tr class="clk" data-act="ao-sw" data-id="${sc.id}"><td><b style="font-weight:560">${V.esc(sc.short)}</b></td><td class="r num">${V.fmt.inrc(B[sc.id].col)}</td><td class="r num">${V.fmt.inrc(B[sc.id].sal)}</td><td class="r num">${V.fmt.inrc(B[sc.id].fd)}</td><td class="r num">${V.fmt.inrc(B[sc.id].cash)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="r num"><b>${V.fmt.inrc(sumBal(ids, 'col'))}</b></td><td class="r num"><b>${V.fmt.inrc(sumBal(ids, 'sal'))}</b></td><td class="r num"><b>${V.fmt.inrc(fd)}</b></td><td class="r num"><b>${V.fmt.inrc(sumBal(ids, 'cash'))}</b></td></tr></tbody></table></div>`;
    else { const b = B[ids[0]]; const sid = ids[0]; pg.body.querySelector('#ao-b').innerHTML = `<div class="list acc-bal">${[['building', `Bank A/c ••${F.acct(sid, 'col')}`, 'Fee collection · current account', b.col], ['users', `Bank A/c ••${F.acct(sid, 'sal')}`, 'Salary disbursement', b.sal], ['lock', 'Fixed deposits', '91–365 day, auto-renew', b.fd], ['wallet', 'Cash in hand', 'Counter + petty cash', b.cash]].map(([ic, t, s, v]) => `<div class="li"><span class="ico info">${V.icon(ic, 16)}</span><div class="t"><b>${t}</b><small>${s}</small></div><b class="num">${V.fmt.inr(v)}</b></div>`).join('')}</div>`; }
    V.chart.line(pg.body.querySelector('#ao-fc'), { labels: fc.weeks.map((w) => w.label), fmt: 'inrc', height: 240, area: true, series: [{ name: 'Expected', values: fc.weeks.map((w) => w.e), color: 'var(--s1)' }, { name: 'Downside (P10)', values: fc.weeks.map((w) => w.d), color: 'var(--s8)' }] });
    const narrate = () => { const pk = V.sortBy(fc.weeks, (w) => -w.e)[0]; F.write(pg.body.querySelector('#ao-nar'), `Starting from **${V.fmt.inrc(fc.start)}** in current accounts, the balance falls through December as **${V.fmt.inrc(fc.salM)}** of salaries go out on the 1st, then recovers sharply once the Q4 instalment lands — **peak ${V.fmt.inrc(pk.e)}** in the week of ${pk.label}.\nThe tightest week is **${low.label}**: ${V.fmt.inrc(low.e)} expected, **${V.fmt.inrc(low.d)}** if collections run 20% slower. ${low.d > fc.salM ? 'Salaries stay covered in both cases.' : 'In the downside case the 1 Jan salary run would need the FD maturing that week.'}`); };
    narrate();
    F.auto(pg.body.querySelector('#ao-au'), 'acctAuto', [
      { id: 'feed', name: 'Bank feed & auto-match', when: 'Nightly, 2 am · statement lines matched to vouchers and receipts', last: Date.now() - 7 * 3600e3, eff: `${V.db.scope('bankLines', (l) => l.st === 'Matched').length} lines matched, ${V.db.scope('bankLines', (l) => l.st !== 'Matched').length} queued`, icon: 'refresh', run: () => { const l = V.db.scope('bankLines', (x) => x.st === 'Suggested' && x.conf >= 90); l.forEach((x) => { x.st = 'Matched'; }); V.save(); return `${l.length} high-confidence suggestions auto-matched`; } },
      { id: 'pg', name: 'Payment-gateway settlement posting', when: 'Daily, 9 am · one receipt voucher per settlement batch', last: Date.now() - 3 * 3600e3, eff: 'yesterday’s batch posted', icon: 'zap', run: () => 'Yesterday’s settlement batch posted as a receipt voucher' },
      { id: 'tds', name: 'TDS auto-computation', when: 'On every payment voucher · 194C / 194J thresholds applied', last: Date.now() - 50 * 60e3, eff: 'applied on the last payment', icon: 'scale', run: () => { const n = V.db.scope('vouchers', (v) => v.tds).length; return `${n} vouchers carry TDS · no misses since the last scan`; } },
      { id: 'dep', name: 'Monthly depreciation journal', when: '1st of every month · WDV rates per asset block', last: new Date(V.today.getFullYear(), V.today.getMonth(), 1, 6).getTime(), eff: 'November JV posted', icon: 'layers', run: () => 'Depreciation for the month already posted — nothing to do' },
      { id: 'scan', name: 'Anomaly scan', when: 'Nightly, 1 am · duplicates, round sums, vendor changes, fuel, maker–checker', last: Date.now() - 8 * 3600e3, eff: `${flagsIn().filter((f) => f.st === 'Open').length} open flags`, icon: 'search', run: () => scan() },
      { id: 'bud', name: 'Budget overrun alerts', when: 'Weekly, Monday · heads above 90% of the pro-rata budget', last: Date.now() - 5 * 864e5, eff: 'principals alerted for 2 heads', icon: 'bell', run: () => 'Overrun alert sent for Events & activities and Utilities' },
    ], 'accounts');
    V.bind(pg.body, { 'ao-sw': (el) => V.setSchool(el.dataset.id), 'ao-ex': narrate });
  }

  /* --------------------------------------------------------------- vouchers */
  function vouchers({ pg, query }) {
    const all = V.db.scope('vouchers');
    const mtd = all.filter((v) => v.date.slice(0, 7) === V.iso(V.today).slice(0, 7));
    const byL = V.groupBy(all, (v) => v.ledger);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Payments · last 45 days', value: V.sum(all.filter((v) => v.type === 'Payment'), (v) => v.amount), fmt: 'inrc', sub: `${all.filter((v) => v.type === 'Payment').length} vouchers`, icon: 'arrow-up-right' },
        { label: 'Receipts · last 45 days', value: V.sum(all.filter((v) => v.type === 'Receipt'), (v) => v.amount), fmt: 'inrc', sub: `${all.filter((v) => v.type === 'Receipt').length} vouchers`, icon: 'arrow-down-left' },
        { label: 'Posted this month', value: mtd.length, sub: `${mtd.filter((v) => v.by === 'Vidyora AI' || /AUTO|PGS|FD-SWEEP/.test(v.ref || '')).length} by automation`, icon: 'file' },
        { label: 'On hold', value: all.filter((v) => v.st !== 'Posted').length, sub: 'payments awaiting release', tone: all.some((v) => v.st !== 'Posted') ? 'bad' : 'good', icon: 'lock' },
      ])}
      <div id="av-ai" class="mt"></div>
      <div class="grid g-21 mt" style="align-items:start">
        <section class="panel fin-nw" id="av-t"></section>
        ${V.ui.panel({ title: 'Ledgers', sub: 'Last 45 days · click for the ledger view', flush: true, body: `<div class="list">${V.sortBy(Object.keys(byL), (k) => -V.sum(byL[k], (v) => v.amount)).slice(0, 14).map((k) => `<div class="li clk" data-act="av-led" data-id="${V.esc(k)}"><span class="ico ${LEDGERS.income.includes(k) ? 'good' : LEDGERS.balance.includes(k) ? 'info' : ''}">${V.icon(LEDGERS.income.includes(k) ? 'trending-up' : LEDGERS.balance.includes(k) ? 'building' : 'receipt', 15)}</span><div class="t"><b>${V.esc(k)}</b><small>${V.plural(byL[k].length, 'entry', 'entries')}</small></div><b class="num">${V.fmt.inrc(V.sum(byL[k], (v) => v.amount))}</b></div>`).join('')}</div>` })}
      </div>`;
    const miss = all.filter((v) => v.type === 'Payment' && !v.tds && tdsFor(v.ledger, v.amount, v.party));
    const ins = [{ tone: 'ai', text: `Say a voucher out loud — “**paid 42,000 to Sharma Electricals for wiring repair by NEFT**” — and I fill the form: ledger *Repairs & maintenance*, TDS **194C ₹840**, cost centre from the active campus.`, secondary: { label: 'Try it', run: () => voucherForm() } }];
    if (miss.length) ins.unshift({ tone: 'warn', text: `**${V.plural(miss.length, 'payment')}** crossed a TDS threshold without deduction (${V.fmt.inr(V.sum(miss, (v) => tdsFor(v.ledger, v.amount, v.party).a))}). Booking a recovery journal now avoids 1% a month interest.`, action: { label: 'Book TDS recovery journals', icon: 'scale', run: () => { miss.forEach((v) => { v.tds = tdsFor(v.ledger, v.amount, v.party); v.tds.late = 1; }); V.save(); V.log(`Booked TDS recovery journals on ${miss.length} payments`, { module: 'accounts' }); setTimeout(refreshAcc, 1200); return `${miss.length} journals booked — deduct from the vendors’ next bills`; } } });
    V.ai.strip(pg.body.querySelector('#av-ai'), ins);
    const t = V.ui.table(pg.body.querySelector('#av-t'), {
      rows: all, pageSize: 12, search: 'Search voucher no., party, narration, ref…', searchKeys: ['no', 'party', 'narration', 'ref', 'ledger'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'type', label: 'All types', options: Object.keys(VT) }, { key: 'ledger', label: 'All ledgers', options: Object.keys(byL).sort() }, { key: 'mode', label: 'Any mode', options: MODES }],
      columns: [
        { key: 'no', label: 'Voucher', sort: (v) => v.date + v.no, render: (v) => `<b style="font-weight:560">${V.esc(v.no)}</b><div class="fin-sub">${V.fmt.date(v.date, 'short')}${F.tag(v.schoolId)}</div>` },
        { key: 'party', label: 'Party & narration', render: (v) => `<div class="ellip" style="max-width:210px;font-weight:540">${V.esc(v.party)}</div><div class="fin-sub ellip" style="max-width:210px">${V.esc(v.narration)}</div>` },
        { key: 'ledger', label: 'Ledger', render: (v) => `<span class="ink2">${V.esc(v.ledger)}</span>${v.tds ? `<div class="fin-sub">TDS ${v.tds.s} · ${V.fmt.inr(v.tds.a)}</div>` : ''}` },
        { key: 'type', label: 'Type', render: (v) => V.ui.badge(v.type, vType(v)) },
        { key: 'amount', label: 'Amount', align: 'r', sort: true, render: amtCell },
        { key: 'st', label: '', render: (v) => (v.st !== 'Posted' ? V.ui.badge(v.st, 'warn') : flags().some((f) => f.v === v.id && f.st !== 'Cleared') ? V.ui.badge('Flagged', 'bad') : '') },
      ],
      onRow: (v) => voucherDrawer(v),
    });
    if (query.ledger) t.setFilter('ledger', query.ledger);
    V.bind(pg.body, { 'av-led': (el) => ledgerDrawer(el.dataset.id) });
  }
  function ledgerDrawer(name) {
    const rows = V.sortBy(V.db.scope('vouchers', (v) => v.ledger === name), (v) => v.date);
    const isInc = LEDGERS.income.includes(name); let run = 0;
    V.ui.drawer({
      title: `Ledger — ${V.esc(name)}`, sub: `${V.scopeLabel()} · last 45 days · ${isInc ? 'credit' : 'debit'} balance`, size: 'lg',
      body: `<div class="twrap"><table class="tbl fin-nw"><thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th class="r">${isInc ? 'Credit' : 'Debit'}</th><th class="r">Balance</th></tr></thead><tbody>${rows.map((v) => { run += v.amount; return `<tr><td>${V.fmt.date(v.date, 'short')}</td><td>${V.esc(v.no)}</td><td><div class="ellip" style="max-width:260px">${V.esc(v.party)} — ${V.esc(v.narration)}</div></td><td class="r num">${V.fmt.inr(v.amount)}</td><td class="r num"><b>${V.fmt.inr(run)}</b></td></tr>`; }).join('') || `<tr><td colspan="5">${V.ui.empty('No entries', 'file')}</td></tr>`}</tbody></table></div>`,
      actions: [{ label: 'Print ledger', icon: 'printer', keepOpen: true, onClick: () => { let r2 = 0; V.ui.print(`Ledger ${name}`, `<h2>Ledger — ${V.esc(name)}</h2><p>Aranya Education Society · ${V.esc(V.scopeLabel())}</p><table><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th style="text-align:right">Amount</th><th style="text-align:right">Balance</th></tr>${rows.map((v) => { r2 += v.amount; return `<tr><td>${V.fmt.date(v.date, 'short')}</td><td>${V.esc(v.no)}</td><td>${V.esc(v.party)} — ${V.esc(v.narration)}</td><td style="text-align:right">${V.fmt.inr(v.amount)}</td><td style="text-align:right">${V.fmt.inr(r2)}</td></tr>`; }).join('')}</table>`); } }],
    });
  }

  /* --------------------------------------------------------------- expenses */
  function claimForm() {
    V.ui.form({
      title: 'New expense claim', sub: 'Routed to the principal · bills are checked by AI against the budget head', voiceSample: 'claim 6,400 for science exhibition materials, budget head events, note bills from three shops',
      values: { head: 'Events & activities' },
      fields: [{ key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['claim', 'amount', 'rupees'] }, { key: 'title', label: 'Purpose', required: true, aliases: ['for', 'purpose'] }, { key: 'head', label: 'Budget head', type: 'select', options: LEDGERS.expense.filter((x) => !/Salar|Depre|Bank/.test(x)), aliases: ['budget head', 'head'] }, { key: 'note', label: 'Notes', type: 'textarea', aliases: ['note', 'notes', 'remarks'] }],
      submitLabel: 'Submit claim', submitIcon: 'send',
      onSubmit: (v) => { const a = V.db.add('approvals', { schoolId: V.activeSchoolId(), type: 'Expense claim', module: 'accounts', title: `${V.role().name} · ${v.title}`, detail: `${v.head}${v.note ? ' · ' + v.note : ''}`, amount: Math.round(+v.amount || 0), by: V.role().name, ref: null, status: 'Pending', at: Date.now() }); V.log(`Expense claim submitted: ${a.title} (${V.fmt.inr(a.amount)})`, { module: 'accounts', schoolId: a.schoolId }); V.notify({ title: 'Expense claim for approval', text: `${a.title} · ${V.fmt.inr(a.amount)}`, tone: 'info', icon: 'receipt', href: 'accounts/expenses', schoolId: a.schoolId }); V.toast('Claim sent for approval', { tone: 'good' }); refreshAcc(); },
    });
  }
  function expenses({ pg }) {
    const ids = F.sids(); const M = modelOf(ids);
    const ytd = CATS.map((_, k) => V.sum(M, (x) => x.cat[k])); const tot = V.sum(ytd, (x) => x);
    const bud = CATS.map((_, k) => V.sum(ids, (id) => budgetOf(id)[k])); const pr = elapsed() / 12;
    const over = CATS.map((c, k) => ({ c, k, a: ytd[k], b: bud[k] * pr, v: ytd[k] / (bud[k] * pr || 1) })).sort((a, b) => b.v - a.v);
    const fuelM = V.sum(ids, (id) => model(id).filter((x) => !x.cur).pop().cat[3]);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Expenditure · FY to date', value: tot, fmt: 'inrc', sub: `${Math.round(tot / (V.sum(bud, (x) => x) * pr || 1) * 100)}% of pro-rata budget`, icon: 'receipt' },
        { label: 'Annual budget', value: V.sum(bud, (x) => x), fmt: 'inrc', sub: `${Math.round(pr * 100)}% of the year elapsed`, icon: 'target' },
        { label: 'Salaries share', value: ytd[0] / (tot || 1), fmt: 'pct', sub: 'of total expenditure', icon: 'users' },
        { label: 'Most over budget', value: over[0].v, fmt: 'pct', sub: over[0].c, tone: over[0].v > 1.05 ? 'bad' : 'good', icon: 'alert' },
      ])}
      <div id="ae-ai" class="mt"></div>
      <div class="grid g-32 mt">
        ${V.ui.panel({ title: 'Spend by month', sub: 'Stacked by category', body: '<div class="chart" id="ae-m"></div>' })}
        ${V.ui.panel({ title: 'Where the money goes', sub: `FY ${FY} to date`, body: '<div id="ae-d"></div>' })}
      </div>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Budget vs actual', sub: `Pro-rata to ${V.fmt.date(V.today, 'short')} · red above 105%`, flush: true, body: '<div id="ae-b"></div>' })}
        ${V.ui.panel({ title: 'Expense claims', sub: 'Waiting for your approval', right: V.ui.btn('New claim', { kind: 'soft', size: 'sm', icon: 'plus', act: 'ae-new' }), flush: true, body: '<div class="fin-scroll" style="max-height:470px" id="ae-c"></div>' })}
      </div>`;
    const rt = V.sortBy(V.db.all('routes').filter((x) => ids.includes(x.schoolId)), (x) => x.kmpl)[0];
    const ins = [];
    if (over[0].v > 1.05) ins.push({ tone: 'warn', text: `**${over[0].c}** is at **${Math.round(over[0].v * 100)}%** of its pro-rata budget (${V.fmt.inrc(over[0].a - over[0].b)} over). ${over[0].k === 4 ? 'Annual-day advances landed early — most of it is timing, not overspend.' : over[0].k === 1 ? 'Summer AC load explains most of it; winter months should bring it back.' : 'Worth a look before the next board meeting.'}`, action: { label: 'Alert the budget owners', icon: 'bell', run: () => { V.notify({ title: `${over[0].c} above budget`, text: `${Math.round(over[0].v * 100)}% of pro-rata · ${V.fmt.inrc(over[0].a - over[0].b)} over`, tone: 'warn', icon: 'alert', href: 'accounts/expenses' }); V.log(`Budget overrun alert sent: ${over[0].c}`, { module: 'accounts' }); return 'Budget owners alerted'; } } });
    if (rt) ins.push({ tone: 'info', text: `Fuel is **${V.fmt.inrc(fuelM)}** a month. **Route ${rt.no}** (${rt.reg}) runs at **${rt.kmpl} km/l** against a fleet average of ${(V.avg(V.db.all('routes').filter((x) => ids.includes(x.schoolId)), (x) => x.kmpl)).toFixed(1)} — an injector service typically recovers 8–10%.`, action: { label: 'Raise a service ticket', icon: 'wrench', run: () => { V.log(`Service ticket raised for Route ${rt.no} (${rt.reg}) — low mileage`, { module: 'accounts', schoolId: rt.schoolId }); return `Workshop slot requested for ${rt.reg}`; } }, secondary: { label: 'Anomalies', go: 'accounts/anomalies' } });
    V.ai.strip(pg.body.querySelector('#ae-ai'), ins);
    V.chart.bar(pg.body.querySelector('#ae-m'), { labels: M.map((x) => x.m + (x.cur ? '*' : '')), stacked: true, fmt: 'inrc', height: 260, series: CATS.map((c, k) => ({ name: c, values: M.map((x) => x.cat[k]), color: V.chart.color(k) })) });
    V.chart.donut(pg.body.querySelector('#ae-d'), { items: CATS.map((c, k) => ({ label: c.replace(' & benefits', '').replace(' & maintenance', ''), value: ytd[k] })), fmt: 'inrc', size: 150, thickness: 18, center: { value: V.fmt.inrc(tot), label: 'spent' } });
    const rows = V.isGroup() ? V.schools().map((sc) => { const m = model(sc.id); const a = V.sum(m, (x) => x.exp); const b = V.sum(budgetOf(sc.id), (x) => x) * pr; return { l: sc.short, a, b, id: sc.id }; }) : CATS.map((c, k) => ({ l: c, a: ytd[k], b: bud[k] * pr }));
    pg.body.querySelector('#ae-b').innerHTML = `<div class="twrap"><table class="tbl fin-nw"><thead><tr><th>${V.isGroup() ? 'Campus' : 'Head'}</th><th class="r">Budget to date</th><th class="r">Actual</th><th>Used</th><th class="r">Variance</th></tr></thead><tbody>${rows.map((x) => { const u = x.a / (x.b || 1); return `<tr ${x.id ? `class="clk" data-act="ae-sw" data-id="${x.id}"` : ''}><td><b style="font-weight:560">${V.esc(x.l)}</b></td><td class="r num">${V.fmt.inrc(x.b)}</td><td class="r num">${V.fmt.inrc(x.a)}</td><td><div class="row gap-s">${V.ui.progress(Math.min(u, 1.2), { max: 1.2, tone: u > 1.05 ? 'bad' : u > 0.97 ? 'warn' : 'good', w: 80 })}<span class="num">${Math.round(u * 100)}%</span></div></td><td class="r num" style="color:var(--${x.a > x.b ? 'bad' : 'good'})">${x.a > x.b ? '+' : '−'}${V.fmt.inrc(Math.abs(x.a - x.b))}</td></tr>`; }).join('')}</tbody></table></div>`;
    const drawC = () => {
      const items = V.db.scope('approvals', (a) => a.type === 'Expense claim' && a.status === 'Pending');
      const done = V.sortBy(V.db.scope('approvals', (a) => a.type === 'Expense claim' && a.status !== 'Pending'), (a) => -(a.decidedAt || 0)).slice(0, 3);
      pg.body.querySelector('#ae-c').innerHTML = `${items.length ? `<div class="list">${items.map((a) => `<div class="li"><span class="ico warn">${V.icon('receipt', 16)}</span><div class="t"><b class="ellip">${V.esc(a.title)}</b><small class="ellip">${V.fmt.inr(a.amount)} · ${V.esc(a.detail || '')}${F.tag(a.schoolId)}</small></div><div class="row gap-s">${V.ui.btn('', { kind: 'danger', size: 'xs', icon: 'x', act: 'ae-rej', id: a.id, tip: 'Reject' })}${V.ui.btn('Approve', { kind: 'good', size: 'xs', icon: 'check', act: 'ae-ok', id: a.id })}</div></div>`).join('')}</div>` : V.ui.empty('No claims waiting', 'check-circle')}${done.length ? `<div class="fin-h4" style="padding:0 20px">Recently decided</div><div class="list">${done.map((a) => `<div class="li"><span class="ico ${a.status === 'Approved' ? 'good' : 'bad'}">${V.icon(a.status === 'Approved' ? 'check' : 'x', 15)}</span><div class="t"><b class="ellip">${V.esc(a.title)}</b><small>${a.status} · ${V.fmt.inr(a.amount)}</small></div></div>`).join('')}</div>` : ''}`;
    };
    drawC();
    V.bind(pg.body, {
      'ae-new': claimForm, 'ae-sw': (el) => V.setSchool(el.dataset.id),
      'ae-ok': (b) => { const a = V.decideApproval(b.dataset.id, 'Approved'); if (!a) return; postVoucher({ type: 'Payment', amount: a.amount, party: a.by || 'Staff', narration: `Reimbursement — ${a.title.split(' · ').slice(1).join(' · ')}`, mode: 'NEFT', ledger: 'Events & activities', campus: a.schoolId, date: V.iso(V.today) }); V.toast(`Approved — reimbursement voucher for **${V.fmt.inr(a.amount)}** posted`, { tone: 'good' }); refreshAcc(); },
      'ae-rej': async (b) => { const a = V.db.get('approvals', b.dataset.id); if (!(await V.ui.confirm({ title: 'Reject this claim?', text: a.title, yes: 'Reject', tone: 'danger' }))) return; V.decideApproval(a.id, 'Rejected'); V.toast('Claim rejected — the claimant is notified', { tone: 'warn' }); drawC(); },
    });
  }

  /* ------------------------------------------------------------- bank recon */
  let rcSchool = null;
  function recon({ pg }) {
    const sid = V.isGroup() ? (rcSchool && V.schoolOf(rcSchool) ? rcSchool : 'dwk') : V.state.ui.school; const sc = V.schoolOf(sid);
    const L = V.sortBy(V.db.all('bankLines').filter((l) => l.schoolId === sid), (l) => l.date, -1);
    const B = bal()[sid];
    const issued = V.db.all('vouchers').filter((v) => v.schoolId === sid && v.type === 'Payment' && v.mode === 'Cheque' && V.daysBetween(v.date, V.today) <= 8);
    const dep = V.db.all('payments').filter((p) => p.schoolId === sid && p.clr === 'Pending' && !p.st);
    const uc = L.filter((l) => l.st === 'Unmatched' && l.amt > 0), ud = L.filter((l) => l.st === 'Unmatched' && l.amt < 0);
    const sIss = V.sum(issued, (v) => v.amount), sDep = V.sum(dep, (p) => p.amount), sUc = V.sum(uc, (l) => l.amt), sUd = -V.sum(ud, (l) => l.amt);
    const books = B.col - sIss + sDep - sUc + sUd;
    const matched = L.filter((l) => l.st === 'Matched').length; const sug = L.filter((l) => l.st === 'Suggested');
    pg.body.innerHTML = `
      ${V.isGroup() ? `<div class="row between" style="margin-bottom:14px"><div class="row gap-s"><span class="fin-sub">Account</span>${V.ui.seg(V.schools().map((x) => ({ id: x.id, label: x.short })), sid, 'ar-sch')}</div><span class="fin-sub">Each campus banks separately</span></div>` : ''}
      ${V.ui.kpis([
        { label: 'Balance as per bank', value: B.col, fmt: 'inr', sub: `Bank A/c ••${F.acct(sid, 'col')} · ${sc.short}`, icon: 'building' },
        { label: 'Balance as per books', value: Math.round(books), fmt: 'inr', sub: 'fee collection ledger', icon: 'file' },
        { label: 'Auto-matched', value: matched / (L.length || 1), fmt: 'pct', sub: `${matched} of ${L.length} statement lines`, icon: 'zap' },
        { label: 'Needs review', value: L.length - matched, sub: `${sug.length} AI suggestions · ${uc.length + ud.length} unmatched`, tone: L.length - matched ? 'bad' : 'good', icon: 'inbox' },
      ])}
      <div id="ar-ai" class="mt"></div>
      <div class="grid g-21 mt" style="align-items:start">
        ${V.ui.panel({ title: 'Statement lines', sub: `Last 12 days · AI matches lines to vouchers, receipts and cheques`, right: V.ui.btn('Run AI auto-match', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'ar-run' }), flush: true, body: `<div class="list" id="ar-l"></div>` })}
        ${V.ui.panel({ title: 'Bank reconciliation statement', sub: `As on ${V.fmt.date(V.today)}`, right: V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'ar-print', tip: 'Print BRS' }), body: `<div id="ar-brs"></div>` })}
      </div>`;
    const brs = [['Balance as per books', books, 't0'], ['Add: cheques issued, not yet presented', sIss, `${issued.length}`], ['Less: cheques deposited, not yet cleared', -sDep, `${dep.length}`], ['Add: credits in bank, not in books', sUc, `${uc.length}`], ['Less: debits in bank, not in books', -sUd, `${ud.length}`]];
    pg.body.querySelector('#ar-brs').innerHTML = `${brs.map(([l, v, n], i) => `<div class="fin-sum ${i === 0 ? '' : ''}"><span>${l}${i ? ` <span class="fin-sub">(${n})</span>` : ''}</span><b>${i ? (v < 0 ? '− ' : '+ ') : ''}${V.fmt.inr(Math.abs(Math.round(v)))}</b></div>`).join('')}<div class="fin-sum t"><span>Balance as per bank statement</span><b>${V.fmt.inr(B.col)}</b></div><p class="fin-sub mt">${uc.length + ud.length ? `${uc.length + ud.length} bank-only items will clear once their vouchers are posted.` : 'All bank-only items are booked.'}</p>`;
    const draw = () => {
      pg.body.querySelector('#ar-l').innerHTML = V.sortBy(L, (l) => (l.st === 'Matched' ? 2 : l.st === 'Suggested' ? 0 : 1)).map((l) => {
        const v = l.v && V.db.get('vouchers', l.v); const p = l.p && V.db.get('payments', l.p);
        const right = l.st === 'Matched' ? V.ui.badge('Matched', 'good') : l.st === 'Suggested' ? `${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x', act: 'ar-no', id: l.id, tip: 'Not a match' })}${V.ui.btn(`Accept · ${l.conf}%`, { kind: 'ai', size: 'xs', icon: 'check', act: 'ar-ok', id: l.id })}` : V.ui.btn(l.kind === 'unknown' ? 'Find payer' : 'Create voucher', { kind: 'soft', size: 'xs', icon: l.kind === 'unknown' ? 'search' : 'plus', act: 'ar-mk', id: l.id });
        return `<div class="li"><span class="ico ${l.st === 'Matched' ? 'good' : l.st === 'Suggested' ? 'ai' : 'warn'}">${V.icon(l.amt > 0 ? 'arrow-down-left' : 'arrow-up-right', 15)}</span><div class="t"><b class="ellip">${V.esc(l.desc)}</b><small class="ellip">${V.fmt.date(l.date, 'short')} · ${l.st === 'Matched' ? (v ? `→ ${V.esc(v.no)} · ${V.esc(v.party)}` : p ? `→ ${V.esc(p.receipt)} · ${V.esc(p.name)}` : 'matched') : l.st === 'Suggested' ? `AI: ${V.esc(l.why || '')}` : l.kind === 'interest' ? 'No voucher yet — looks like quarterly savings interest' : l.kind === 'charges' ? 'No voucher yet — bank charges' : 'Unknown remitter — no matching invoice or fee receipt'}</small></div><b class="num" style="color:var(--${l.amt > 0 ? 'good' : 'ink'});margin-right:10px">${l.amt > 0 ? '+' : '−'}${V.fmt.inr(Math.abs(l.amt))}</b><div class="row gap-s">${right}</div></div>`;
      }).join('');
    };
    draw();
    V.ai.strip(pg.body.querySelector('#ar-ai'), [
      sug.length ? { tone: 'ai', text: `**${V.plural(sug.length, 'suggestion')}** ready: ${sug.map((l) => `${V.fmt.inr(Math.abs(l.amt))} at ${l.conf}%`).join(', ')}. Lines at 90%+ can be accepted in one go; the rest need a glance.`, action: { label: 'Accept 90%+ matches', icon: 'check', run: () => { const k = sug.filter((l) => l.conf >= 90); k.forEach((l) => { l.st = 'Matched'; }); V.save(); V.log(`Accepted ${k.length} high-confidence bank matches (${sc.short})`, { module: 'accounts', schoolId: sid }); setTimeout(refreshAcc, 1200); return k.length ? `${k.length} lines matched` : 'No suggestions at 90% or above'; } } } : { tone: 'good', text: 'No pending AI suggestions — every statement line is either matched or needs a new voucher.' },
      uc.concat(ud).length ? { tone: 'info', text: `**${uc.length + ud.length} bank-only items** (${V.fmt.inr(sUc)} in, ${V.fmt.inr(sUd)} out). I can draft the vouchers — interest to *Interest income*, charges to *Bank charges* — and park the unknown credit in *Suspense* until the payer is found.`, action: { label: 'Draft all vouchers', icon: 'plus', run: () => { uc.concat(ud).forEach((l) => bookLine(l, sid, true)); V.save(); setTimeout(refreshAcc, 1200); return `${uc.length + ud.length} vouchers posted — BRS now balances`; } } } : null,
    ].filter(Boolean));
    V.bind(pg.body, {
      'ar-sch': (el) => { rcSchool = el.dataset.v; refreshAcc(); },
      'ar-run': async (b) => { if (b.classList.contains('busy')) return; b.classList.add('busy'); await V.ai.think(600, 1000); const k = L.filter((l) => l.st === 'Suggested' && l.conf >= 90); k.forEach((l) => { l.st = 'Matched'; }); V.save(); V.log(`AI auto-match run on ${sc.short} statement: ${k.length} matched`, { module: 'accounts', schoolId: sid }); V.toast(k.length ? `Auto-matched **${k.length}** line${k.length > 1 ? 's' : ''} · ${L.filter((l) => l.st !== 'Matched').length} left for review` : 'Nothing new to match — remaining lines need a decision', { tone: 'ai' }); b.classList.remove('busy'); refreshAcc(); },
      'ar-ok': (b) => { const l = V.db.get('bankLines', b.dataset.id); l.st = 'Matched'; V.save(); V.log(`Bank line matched: ${l.desc} (${V.fmt.inr(Math.abs(l.amt))})`, { module: 'accounts', schoolId: sid }); V.toast('Matched', { tone: 'good' }); refreshAcc(); },
      'ar-no': (b) => { const l = V.db.get('bankLines', b.dataset.id); l.st = 'Unmatched'; l.kind = l.amt > 0 ? 'unknown' : 'charges'; V.save(); V.log(`Rejected AI match for ${l.desc}`, { module: 'accounts', schoolId: sid }); V.toast('Suggestion rejected — line moved to the unmatched queue', { tone: 'info' }); refreshAcc(); },
      'ar-mk': (b) => { const l = V.db.get('bankLines', b.dataset.id); if (l.kind === 'unknown') { findPayer(l, sid); return; } bookLine(l, sid); V.save(); refreshAcc(); },
      'ar-print': () => V.ui.print(`BRS ${sc.short}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p>Bank reconciliation statement · Bank A/c ••${F.acct(sid, 'col')} · as on ${V.fmt.date(V.today)}</p><table>${brs.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right">${V.fmt.inr(Math.round(v))}</td></tr>`).join('')}<tr><td><b>Balance as per bank statement</b></td><td style="text-align:right"><b>${V.fmt.inr(B.col)}</b></td></tr></table>`),
    });
  }
  function bookLine(l, sid, quiet) {
    const map = { interest: ['Receipt', 'Interest income', 'Bank', 'Quarterly interest on savings account'], charges: ['Payment', 'Bank charges', 'Bank', 'SMS alert charges incl. GST'], unknown: ['Receipt', 'Suspense', 'Unknown remitter', `Unidentified credit — ${l.desc}`] };
    const [type, ledger, party, narration] = map[l.kind] || map.unknown;
    const v = postVoucher({ type, amount: Math.abs(l.amt), party, narration, mode: 'NEFT', ledger, campus: sid, date: l.date });
    if (v) { l.st = 'Matched'; l.v = v.id; if (!quiet) V.toast(`Posted **${v.no}** to ${ledger} — line matched`, { tone: 'good' }); }
  }
  function findPayer(l, sid) {
    const pool = V.db.all('students').filter((s) => s.schoolId === sid && s.fee.due > 0);
    const cands = V.sortBy(pool, (s) => Math.abs(s.fee.due - l.amt)).slice(0, 3);
    V.ui.modal({
      title: 'Who sent this?', sub: `${l.desc} · ${V.fmt.inr(l.amt)} on ${V.fmt.date(l.date, 'short')}`, size: 'sm',
      body: `<div class="fin-sub" style="margin-bottom:8px">AI candidates — outstanding fees closest to this amount, ranked by remitter-name similarity</div><div class="list">${cands.map((s, i) => `<div class="li clk" data-act="fp-pick" data-id="${s.id}"><span class="ico ${i === 0 ? 'ai' : ''}">${V.icon('user', 15)}</span><div class="t"><b>${V.esc(s.father)} — parent of ${V.esc(s.name)}</b><small>${V.fmt.cls(s.grade, s.section)} · ${V.fmt.inr(s.fee.due)} due · ${i === 0 ? '87% match' : i === 1 ? '54% match' : '31% match'}</small></div></div>`).join('')}</div>`,
      actions: [{ label: 'Park in Suspense', kind: 'ghost', onClick: () => { bookLine(l, sid); V.save(); refreshAcc(); } }],
      onOpen: (api) => V.bind(api.el, { 'fp-pick': (el) => { const s = V.db.get('students', el.dataset.id); const amt = Math.min(l.amt, s.fee.due); s.fee.paid += amt; s.fee.due -= amt; if (!s.fee.due) s.fee.overdueDays = 0; const sc = V.schoolOf(sid); V.db.add('payments', { schoolId: sid, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), amount: amt, mode: 'Net banking', at: V.parseISO(l.date).getTime() + 11 * 3600e3, head: 'Q3 instalment (Oct–Dec)', receipt: `${sc.code}/R/${String(V.today.getFullYear()).slice(2)}/${10000 + (V.hash(l.id) % 89999)}`, channel: 'Online' }); l.st = 'Matched'; l.p = null; l.why = ''; V.save(); V.log(`Unknown NEFT credit ${V.fmt.inr(l.amt)} identified as fee from ${s.father} (${s.name}) — receipt issued`, { module: 'accounts', schoolId: sid }); api.close(); V.toast(`Receipt issued to **${s.father}** — line matched`, { tone: 'good' }); refreshAcc(); } }),
    });
  }

  /* -------------------------------------------------------------- statutory */
  function donationForm() {
    V.ui.form({
      title: 'Record a donation', sub: '80G receipt and Form 10BD entry are generated automatically', voiceSample: 'donor Kavita Bansal, amount 51,000, mode cheque, purpose library corpus, PAN ABCPB1234K',
      values: { mode: 'Cheque', purpose: 'General' },
      fields: [{ key: 'donor', label: 'Donor', required: true, aliases: ['donor', 'from'] }, { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['amount', 'rupees'] }, { key: 'mode', label: 'Mode', type: 'select', options: ['Cheque', 'NEFT', 'UPI', 'Cash'], aliases: ['mode', 'by', 'via'] }, { key: 'purpose', label: 'Purpose', type: 'select', options: ['Library corpus', 'Scholarship fund', 'Smart classrooms', 'Sports complex', 'General'], aliases: ['purpose', 'towards', 'for'] }, { key: 'pan', label: 'Donor PAN', aliases: ['pan'], hint: 'Required for 80G — masked after saving' }],
      submitLabel: 'Record', submitIcon: 'check',
      onSubmit: (v) => { const amt = Math.round(+v.amount || 0); if (!amt) { V.toast('Enter the amount', { tone: 'warn' }); return false; } const sid = V.activeSchoolId(); const pan = String(v.pan || '').toUpperCase().replace(/\s/g, ''); const ok = !(v.mode === 'Cash' && amt > 2000) && /^[A-Z]{5}\d{4}[A-Z]$/.test(pan); const d = V.db.add('donations', { schoolId: sid, donor: v.donor, pan: pan ? 'XXXXX' + pan.slice(5) : '—', amount: amt, mode: v.mode, date: V.iso(V.today), purpose: v.purpose, r80: ok ? 'Pending' : 'Not eligible' }); postVoucher({ type: 'Receipt', amount: amt, party: v.donor, narration: `Donation — ${v.purpose}`, mode: v.mode === 'Cash' ? 'Cash' : v.mode === 'Cheque' ? 'Cheque' : 'NEFT', ledger: /corpus/i.test(v.purpose) ? 'Donations — corpus' : 'Donations — general', campus: sid, date: V.iso(V.today) }); V.toast(ok ? `Donation recorded — **80G receipt** ready to issue` : `Recorded — ${v.mode === 'Cash' && amt > 2000 ? 'cash above ₹2,000 is not eligible for 80G' : 'add a valid PAN to issue 80G'}`, { tone: ok ? 'good' : 'warn' }); refreshAcc(); return d; },
    });
  }
  function statutory({ pg }) {
    const ids = F.sids(); const vs = V.db.scope('vouchers');
    const tds = vs.filter((v) => v.tds); const sal = V.sum(ids, (id) => model(id).filter((x) => !x.cur).pop().cat[0]) / 1.18;
    const sec = [['192', 'Salaries', Math.round(sal * 0.058), V.db.all('staff').filter((x) => ids.includes(x.schoolId)).length], ['194C', 'Contractors', V.sum(tds.filter((v) => v.tds.s === '194C'), (v) => v.tds.a), tds.filter((v) => v.tds.s === '194C').length], ['194J', 'Professional & technical', V.sum(tds.filter((v) => v.tds.s === '194J'), (v) => v.tds.a), tds.filter((v) => v.tds.s === '194J').length]];
    const st = V.kv('acctStat', {}); const paid = st.challan && V.iso(st.challan).slice(0, 7) === V.iso(V.today).slice(0, 7);
    const hall = vs.filter((v) => v.gst); const outGst = V.sum(hall, (v) => Math.round(v.amount * 18 / 118));
    const inGst = V.sum(vs.filter((v) => v.type === 'Payment' && !/Salar|Utilities|Professional|Transport fuel|Bank/.test(v.ledger)), (v) => Math.round(v.amount * 18 / 118));
    const turnTax = V.sum(hall, (v) => v.amount) / (V.sum(vs.filter((v) => v.type === 'Receipt'), (v) => v.amount) || 1);
    const itc = Math.round(inGst * turnTax);
    const dons = V.db.scope('donations');
    const audit = V.db.scope('audit', (a) => ['fees', 'accounts', 'inventory'].includes(a.module)).slice(0, 40);
    const nextDue = (d) => { const x = new Date(V.today.getFullYear(), V.today.getMonth() + (V.today.getDate() > d ? 1 : 0), d); return x; };
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: `TDS deducted in ${V.MONTHS[(V.today.getMonth() + 11) % 12]}`, value: V.sum(sec, (x) => x[2]), fmt: 'inr', sub: paid ? 'challan 281 generated' : `deposit by ${V.fmt.date(nextDue(7), 'short')}`, tone: paid ? 'good' : 'bad', icon: 'scale' },
        { label: 'Q3 TDS returns (24Q / 26Q)', value: V.fmt.date(new Date(V.today.getFullYear() + (V.today.getMonth() === 11 ? 1 : 0), 0, 31), 'short'), sub: `${V.daysBetween(V.today, new Date(V.today.getFullYear() + (V.today.getMonth() === 11 ? 1 : 0), 0, 31))} days left`, icon: 'calendar' },
        { label: 'GST on hall hire (output)', value: outGst, fmt: 'inr', sub: `GSTR-3B by ${V.fmt.date(nextDue(20), 'short')}`, icon: 'receipt' },
        { label: '80G receipts pending', value: dons.filter((d) => d.r80 === 'Pending').length, sub: `${V.fmt.inrc(V.sum(dons, (d) => d.amount))} donations this FY`, icon: 'heart' },
      ])}
      <div id="as-ai" class="mt"></div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'TDS register', sub: 'Deducted this month · deposited with challan 281 by the 7th', right: V.ui.btn(paid ? 'Challan generated' : 'Generate challan 281', { kind: paid ? 'ghost' : 'primary', size: 'sm', icon: paid ? 'check' : 'file', act: 'as-ch' }), flush: true, body: `<div class="twrap"><table class="tbl fin-nw"><thead><tr><th>Section</th><th>Nature</th><th class="r">Deductees</th><th class="r">TDS</th></tr></thead><tbody>${sec.map(([s, n, a, c]) => `<tr><td><b style="font-weight:560">${s}</b></td><td class="ink2">${n}</td><td class="r num">${c}</td><td class="r num"><b>${V.fmt.inr(a)}</b></td></tr>`).join('')}</tbody></table></div>${tds.length ? `<div class="fin-h4" style="padding:0 20px">Recent deductions</div><div class="list">${tds.slice(0, 5).map((v) => `<div class="li clk" data-act="as-v" data-id="${v.id}"><span class="ico">${V.icon('scale', 15)}</span><div class="t"><b class="ellip">${V.esc(v.party)}</b><small>${v.tds.s} @ ${v.tds.r}% on ${V.fmt.inr(v.amount)} · ${V.fmt.date(v.date, 'short')}${v.tds.late ? ' · recovery journal' : ''}</small></div><b class="num">${V.fmt.inr(v.tds.a)}</b></div>`).join('')}</div>` : ''}` })}
        ${V.ui.panel({ title: 'GST', sub: 'Education services are exempt — input tax credit is blocked except for the taxable share (hall hire), reversed under Rule 42', body: V.ui.kv([['GST paid on purchases', `${V.fmt.inr(inGst)} <span class="fin-sub">· booked as cost</span>`], ['Taxable turnover share', `${(turnTax * 100).toFixed(2)}% <span class="fin-sub">· auditorium hire</span>`], ['Eligible ITC (proportional)', V.fmt.inr(itc)], ['Output GST on hall hire', V.fmt.inr(outGst)], ['Net payable this month', `<b>${V.fmt.inr(Math.max(0, outGst - itc))}</b>`], ['GSTR-3B due', V.fmt.date(nextDue(20))]]) })}
      </div>
      ${V.ui.panel({ cls: 'mt', title: 'Donations & 80G', sub: 'Section 80G receipts · annual statement in Form 10BD by 31 May · donors download Form 10BE', right: V.ui.btn('Record donation', { kind: 'soft', size: 'sm', icon: 'plus', act: 'as-don' }), flush: true, body: '<div id="as-d"></div>' })}
      ${V.ui.panel({ cls: 'mt', title: 'Audit trail', sub: 'Every finance action — who, when, what · read-only, cannot be edited or deleted', flush: true, body: `<div class="list fin-scroll" style="max-height:420px">${audit.map((a) => `<div class="li"><span class="ico ${a.role === 'Automation' ? 'ai' : ''}">${V.icon(a.role === 'Automation' ? 'sparkles' : 'user', 15)}</span><div class="t"><b class="ellip">${V.esc(a.text)}</b><small>${V.esc(a.user)} · ${V.esc(a.role)} · ${V.fmt.dt(a.at)}${a.schoolId ? ' · ' + V.esc(V.schoolOf(a.schoolId).short) : ''} · ${V.esc(a.module)}</small></div></div>`).join('') || V.ui.empty('No finance actions yet', 'history')}</div>` })}`;
    const pend = dons.filter((d) => d.r80 === 'Pending');
    V.ai.strip(pg.body.querySelector('#as-ai'), [
      paid ? { tone: 'good', text: `The ${V.MONTHS[(V.today.getMonth() + 11) % 12]} TDS challan is generated. Next: **Q3 returns** — I have pre-filled 24Q and 26Q from ${V.plural(tds.length + sec[0][3], 'deduction')}; PANs validated, no short deductions.`, action: { label: 'Validate returns', icon: 'check', run: () => { V.log('Validated Q3 TDS returns (24Q/26Q) — no errors', { module: 'accounts' }); return 'FVU validation passed — ready to file'; } } } : { tone: 'warn', text: `**${V.fmt.inr(V.sum(sec, (x) => x[2]))}** of TDS is due by **${V.fmt.date(nextDue(7), 'short')}**. Late deposit costs 1.5% a month — I have the challan 281 ready with section-wise splits.`, action: { label: 'Generate challan', icon: 'file', run: () => { genChallan(sec); setTimeout(refreshAcc, 1200); return 'Challan 281 generated — pay from the salary account'; } } },
      pend.length ? { tone: 'info', text: `**${V.plural(pend.length, 'donor')}** (${V.fmt.inrc(V.sum(pend, (d) => d.amount))}) are still waiting for their 80G receipt. Donors who get it within a week give again 2× as often.`, action: { label: 'Issue all 80G receipts', icon: 'send', run: () => { pend.forEach((d) => { d.r80 = 'Issued'; }); V.save(); V.log(`Issued ${pend.length} 80G receipts by e-mail`, { module: 'accounts' }); setTimeout(refreshAcc, 1200); return `${pend.length} receipts e-mailed to donors`; } } } : null,
    ].filter(Boolean));
    V.ui.table(pg.body.querySelector('#as-d'), {
      rows: V.sortBy(dons, (d) => d.date, -1), pageSize: 8, search: 'Search donor…', searchKeys: ['donor', 'purpose'],
      filters: [{ key: 'r80', label: '80G status', options: ['Issued', 'Pending', 'Not eligible'] }, { key: 'mode', label: 'Any mode', options: ['Cheque', 'NEFT', 'UPI', 'Cash'] }],
      columns: [
        { key: 'donor', label: 'Donor', sort: true, render: (d) => V.ui.who(d.donor, `PAN ${d.pan}${F.tag(d.schoolId)}`) },
        { key: 'purpose', label: 'Purpose', render: (d) => `<span class="ink2">${V.esc(d.purpose)}</span>` },
        { key: 'date', label: 'Date', sort: true, render: (d) => V.fmt.date(d.date, 'short') },
        { key: 'mode', label: 'Mode' },
        { key: 'amount', label: 'Amount', align: 'r', sort: true, render: (d) => `<b class="num">${V.fmt.inr(d.amount)}</b>` },
        { key: 'r80', label: '80G', render: (d) => V.ui.badge(d.r80, d.r80 === 'Issued' ? 'good' : d.r80 === 'Pending' ? 'warn' : 'neutral') },
        { key: 'x', label: '', w0: true, render: (d) => (d.r80 === 'Not eligible' ? '' : V.ui.btn(d.r80 === 'Issued' ? 'Reprint' : 'Issue 80G', { kind: d.r80 === 'Issued' ? 'ghost' : 'soft', size: 'xs', icon: 'printer', attrs: 'data-ract="r80"' })) },
      ],
      actions: { r80: (d) => { const first = d.r80 !== 'Issued'; d.r80 = 'Issued'; V.save(); print80G(d); if (first) { V.log(`80G receipt issued to ${d.donor} for ${V.fmt.inr(d.amount)}`, { module: 'accounts', schoolId: d.schoolId }); V.toast(`80G receipt issued to **${d.donor}**`, { tone: 'good' }); refreshAcc(); } } },
    });
    V.bind(pg.body, { 'as-ch': () => { if (paid) return V.toast('This month’s challan is already generated', { tone: 'info' }); genChallan(sec); V.toast('Challan 281 generated — pay from the salary account before the 7th', { tone: 'good' }); refreshAcc(); }, 'as-don': donationForm, 'as-v': (el) => voucherDrawer(V.db.get('vouchers', el.dataset.id)) });
  }
  function genChallan(sec) { const st = V.kv('acctStat', {}); st.challan = Date.now(); V.save(); V.log(`Challan 281 generated for ${V.MONTHS[(V.today.getMonth() + 11) % 12]} TDS — ${sec.map(([s, , a]) => `${s} ${V.fmt.inr(a)}`).join(', ')}`, { module: 'accounts' }); }
  function print80G(d) {
    const sc = V.schoolOf(d.schoolId);
    V.ui.print(`80G receipt ${d.donor}`, `<h2>Aranya Education Society</h2><p>${V.esc(sc.name)}, ${V.esc(sc.campus)}, ${V.esc(sc.city)} · Registered u/s 12A · approved u/s 80G(5)</p><h3>Donation receipt</h3><table><tr><th>Receipt no.</th><td>80G/${String(V.today.getFullYear()).slice(2)}/${String(V.hash(d.id) % 9000 + 1000)}</td></tr><tr><th>Donor</th><td>${V.esc(d.donor)}</td></tr><tr><th>PAN</th><td>${V.esc(d.pan)}</td></tr><tr><th>Amount</th><td>${V.fmt.inr(d.amount)}</td></tr><tr><th>Mode</th><td>${V.esc(d.mode)}</td></tr><tr><th>Date</th><td>${V.fmt.date(d.date)}</td></tr><tr><th>Purpose</th><td>${V.esc(d.purpose)}</td></tr></table><p>Donations to the Society are eligible for deduction under Section 80G of the Income-tax Act, 1961. The donor can download Form 10BE once the Society files Form 10BD.</p><p style="margin-top:40px">Authorised signatory</p>`);
  }

  /* -------------------------------------------------------------- anomalies */
  function scan() {
    const L = flags(); const have = new Set(L.map((f) => f.id)); let added = 0;
    F.sids().forEach((sid) => {
      const vs = V.db.all('vouchers').filter((v) => v.schoolId === sid && v.type === 'Payment');
      const late = vs.filter((v) => v.amount >= 100000 && !L.some((f) => f.v === v.id)).sort((a, b) => b.amount - a.amount)[0];
      if (late && !have.has(`af-${sid}-scan`)) { L.push({ id: `af-${sid}-scan`, sid, kind: 'Approval limit', title: `${V.fmt.inr(late.amount)} to ${late.party} released with a single approval`, text: 'Payments above ₹1,00,000 need the principal and the treasurer to approve; only one approval is recorded.', amt: late.amount, risk: 61, v: late.id, st: 'Open', ev: [`${late.no} · ${V.fmt.date(late.date, 'short')}`, 'Approved by: Accounts head only', 'Delegation of financial powers: ₹1 lakh+ needs two signatories'] }); added++; }
    });
    V.save();
    return added ? `${added} new flag${added > 1 ? 's' : ''} raised` : 'No new anomalies — existing flags still open';
  }
  function investigate(f) {
    const v = f.v && V.db.get('vouchers', f.v); const sc = V.schoolOf(f.sid);
    V.ui.drawer({
      title: V.esc(f.kind), sub: `${V.esc(sc.short)} · risk score ${f.risk} · ${V.fmt.inr(f.amt)} at stake`, size: 'lg',
      head: `<div style="margin-right:6px">${V.chart.ring(f.risk / 100, { size: 56, stroke: 6, label: String(f.risk), fs: 14, color: f.risk >= 80 ? 'var(--bad)' : 'var(--s4)' })}</div>`,
      body: `<h3 style="font-size:16px;font-weight:620;margin-bottom:6px">${V.esc(f.title)}</h3><p class="ink2" style="font-size:13.5px">${V.esc(f.text)}</p><div class="fin-h4">Evidence</div><ul class="acc-ev">${f.ev.map((e) => `<li>${V.icon('dot', 14)}<span>${V.esc(e)}</span></li>`).join('')}</ul>${v ? `<div class="fin-h4">Linked voucher</div><div class="list"><div class="li clk" data-act="an-v"><span class="ico">${V.icon('file', 15)}</span><div class="t"><b>${V.esc(v.no)} · ${V.esc(v.party)}</b><small>${V.fmt.inr(v.amount)} · ${V.esc(v.narration)} · ${V.esc(v.st)}</small></div></div></div>` : ''}<div class="row gap-s mt-l" style="margin-bottom:8px"><span class="orb sm"></span><b style="font-size:13.5px">AI read-out & next steps</b></div><div class="fin-doc" data-an></div>`,
      actions: [{ label: 'Assign to internal auditor', kind: 'soft', icon: 'user', onClick: () => { f.st = 'Investigating'; f.who = 'Mehra & Associates (internal audit)'; V.save(); V.log(`Anomaly assigned to internal auditor: ${f.title}`, { module: 'accounts', schoolId: f.sid }); V.toast('Assigned to the internal auditor with the evidence pack', { tone: 'good' }); refreshAcc(); } },
        ...(f.kind === 'Vendor bank change' ? [{ label: 'Call-back verification', kind: 'soft', icon: 'phone', onClick: () => { f.ev.push(`Call-back placed ${V.fmt.dt(Date.now())} to the number on the original vendor master`); V.save(); V.log(`Vendor call-back verification initiated: ${f.title}`, { module: 'accounts', schoolId: f.sid }); V.toast('Call-back logged — payment stays on hold until confirmed', { tone: 'warn' }); } }] : []),
        { label: f.st === 'On hold' ? 'Already on hold' : 'Hold payment', kind: 'danger', icon: 'lock', onClick: () => hold(f) }],
      onOpen: (api) => {
        const txt = { 'Duplicate invoice': `The second voucher is almost certainly a **re-entry of the same bill**. Recover it by adjusting against Navyug Stationers’ next invoice, then switch on **hard-stop duplicate checks** (vendor + invoice no. + amount).`, 'Round-sum cash': `This pattern — several cash payments just under ₹10,000 — is the classic way to stay below a control. Ask the vendor for a single tax invoice and pay by NEFT; **disallowance under Sec 40A(3)** applies to cash above ₹10,000 per day per party.`, 'Vendor bank change': `Bank-detail changes requested by e-mail are the most common route for **payment-diversion fraud**. Hold the RTGS, verify by calling the number on the original vendor master (not the e-mail), and require a cancelled cheque on letterhead.`, 'Unusual diesel spend': `Mileage fell while distance stayed flat, so this is consumption, not route length. Check the **fuel-card log against GPS stops** for the two same-day fills; if the bus checks out, book an injector service.`, 'TDS not deducted': `Deduct the missed amount from the vendor’s next bill and deposit it with **interest at 1% a month**. The 30% expense disallowance reverses once the TDS is paid before the return is filed.`, 'Duplicate claim': `Recover ₹14,600 through payroll and **block claims that reuse an invoice image**. Coordinators should submit through the app so the duplicate check runs before approval.`, 'Rate above contract': `Ask the supplier for a credit note for the difference and **lock the rate card in the PO** so bills above it fail automatically at GRN.`, 'Segregation of duties': `The same login created, approved and released this payment. Reverse the release if the licence is not yet due, and **enforce maker–checker** so the approver cannot be the creator.`, 'Approval limit': `Get the treasurer’s approval recorded retrospectively and add a **two-signatory rule** for payments above ₹1 lakh in the bank mandate.` }[f.kind] || 'Review the evidence and record the outcome.';
        F.write(api.el.querySelector('[data-an]'), txt);
        V.bind(api.el, { 'an-v': () => voucherDrawer(v) });
      },
    });
  }
  function hold(f) {
    if (f.st === 'On hold') return;
    f.st = 'On hold'; const v = f.v && V.db.get('vouchers', f.v); if (v) v.st = 'On hold'; V.save();
    V.log(`Payment held on anomaly: ${f.title}`, { module: 'accounts', schoolId: f.sid });
    V.notify({ title: `Payment held — ${f.kind}`, text: f.title, tone: 'bad', icon: 'lock', href: 'accounts/anomalies', schoolId: f.sid });
    V.toast(`Payment held${v ? ` — ${v.no}` : ''}`, { tone: 'warn' }); refreshAcc();
  }
  function anomalies({ pg, open }) {
    const all = V.sortBy(flagsIn(), (f) => (f.st === 'Cleared' ? 1e3 : 0) - f.risk);
    const held = all.filter((f) => f.st === 'On hold');
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Open flags', value: open.length, sub: `${open.filter((f) => f.risk >= 80).length} high risk`, tone: open.length ? 'bad' : 'good', icon: 'alert' },
        { label: 'Amount at stake', value: V.sum(open.concat(held), (f) => f.amt), fmt: 'inr', sub: 'open + on hold', icon: 'rupee' },
        { label: 'Payments on hold', value: held.length, sub: V.fmt.inr(V.sum(held, (f) => f.amt)), icon: 'lock' },
        { label: 'Cleared', value: all.filter((f) => f.st === 'Cleared').length, sub: 'marked OK with a note', icon: 'check-circle' },
      ])}
      <div id="an-ai" class="mt"></div>
      ${V.ui.panel({ cls: 'mt', title: 'Flags', sub: 'Scored by the anomaly model across every voucher, bank line and vendor change · nightly scan at 1 am', right: V.ui.btn('Run anomaly scan', { kind: 'ai', size: 'sm', icon: 'search', act: 'an-scan' }), flush: true, body: `<div>${all.map((f) => `<div class="acc-flag ${f.st === 'Cleared' ? 'done' : ''}">${V.chart.ring(f.risk / 100, { size: 52, stroke: 5, label: String(f.risk), fs: 13, color: f.risk >= 80 ? 'var(--bad)' : f.risk >= 65 ? 'var(--s4)' : 'var(--s1)' })}<div class="t"><div class="row gap-s">${V.ui.badge(f.kind, f.risk >= 80 ? 'bad' : 'warn')}${f.st !== 'Open' ? V.ui.badge(f.st, f.st === 'Cleared' ? 'good' : f.st === 'On hold' ? 'bad' : 'info') : ''}<span class="fin-sub">${V.esc(V.schoolOf(f.sid).short)} · ${V.fmt.inr(f.amt)}</span></div><b class="mt-s">${V.esc(f.title)}</b><p>${V.esc(f.text)}</p>${f.note ? `<small>Note: ${V.esc(f.note)}</small>` : f.who ? `<small>With ${V.esc(f.who)}</small>` : ''}</div><div class="row gap-s">${V.ui.btn('Investigate', { kind: 'ai', size: 'xs', icon: 'search', act: 'an-inv', id: f.id })}${f.st === 'Cleared' ? '' : `${V.ui.btn('Mark OK', { kind: 'soft', size: 'xs', icon: 'check', act: 'an-ok', id: f.id })}${f.st === 'On hold' ? '' : V.ui.btn('Hold payment', { kind: 'danger', size: 'xs', icon: 'lock', act: 'an-hold', id: f.id })}`}</div></div>`).join('') || V.ui.empty('No anomalies — the books look clean', 'shield-check')}</div>` })}`;
    const hi = open.filter((f) => f.risk >= 80 && f.st !== 'On hold');
    V.ai.strip(pg.body.querySelector('#an-ai'), [
      hi.length ? { tone: 'bad', text: `**${V.plural(hi.length, 'flag')}** score 80+ (${hi.map((f) => f.kind.toLowerCase()).join(', ')}). Holding the linked payments costs nothing while you check — releasing a fraudulent one is hard to undo.`, action: { label: 'Hold all high-risk payments', icon: 'lock', run: () => { hi.forEach((f) => { f.st = 'On hold'; const v = f.v && V.db.get('vouchers', f.v); if (v) v.st = 'On hold'; }); V.save(); V.notify({ title: `${hi.length} payments held`, text: hi.map((f) => f.kind).join(', '), tone: 'bad', icon: 'lock', href: 'accounts/anomalies' }); V.log(`Held ${hi.length} high-risk payments pending investigation`, { module: 'accounts' }); setTimeout(refreshAcc, 1200); return `${hi.length} payments held — vendors not yet notified`; } } } : { tone: 'good', text: 'No high-risk flag is waiting — open items are low value or already on hold.' },
      { tone: 'info', text: `Most flags this term trace back to **two control gaps**: no duplicate-invoice hard stop and no maker–checker on weekend releases. Switching both on would have prevented ${Math.max(2, all.filter((f) => /Duplicate|Segregation/.test(f.kind)).length)} of ${all.length}.`, action: { label: 'Turn on both controls', icon: 'shield-check', run: () => { V.kvSet('acctControls', { dup: 1, mc: 1, at: Date.now() }); V.log('Enabled duplicate-invoice hard stop and maker–checker on payment release', { module: 'accounts' }); return 'Both controls are now enforced on every campus'; } } },
    ]);
    V.bind(pg.body, {
      'an-scan': async (b) => { if (b.classList.contains('busy')) return; b.classList.add('busy'); await V.ai.think(800, 1300); const r = scan(); F.autoLog(`Anomaly scan (manual): ${r}`, 'accounts'); V.toast(`Scan complete — ${r}`, { tone: 'ai' }); b.classList.remove('busy'); refreshAcc(); },
      'an-inv': (b) => investigate(flags().find((f) => f.id === b.dataset.id)),
      'an-hold': (b) => hold(flags().find((f) => f.id === b.dataset.id)),
      'an-ok': (b) => { const f = flags().find((x) => x.id === b.dataset.id); V.ui.form({ title: 'Mark as OK', sub: f.title, voiceSample: 'reason verified with vendor, note credit note received for the duplicate', fields: [{ key: 'reason', label: 'Reason', type: 'select', options: ['Verified with vendor', 'Timing difference', 'Approved exception', 'False positive'], required: true, aliases: ['reason'] }, { key: 'note', label: 'Note for the audit trail', type: 'textarea', required: true, aliases: ['note', 'notes'] }], submitLabel: 'Mark OK', onSubmit: (v) => { f.st = 'Cleared'; f.note = `${v.reason} — ${v.note}`; const vv = f.v && V.db.get('vouchers', f.v); if (vv && vv.st === 'On hold') vv.st = 'Posted'; V.save(); V.log(`Anomaly cleared (${v.reason}): ${f.title}`, { module: 'accounts', schoolId: f.sid }); V.toast('Flag cleared — note saved to the audit trail', { tone: 'good' }); refreshAcc(); } }); },
    });
  }

  /* ================================================================ intents */
  const scopeTxt = () => (V.isGroup() ? 'across the society' : `at ${V.school().short}`);
  const FEEW = /\b(fee|fees|dues|defaulters?|tuition|instalment)\b/;
  V.ai.intent({
    id: 'accounts-balance', priority: 77,
    match: (t) => (/\b(bank|cash) (balance|position)|\bbalances?\b|how much (money|cash)|\bliquidity\b|\bfixed deposits?\b|\bfds?\b|\brunway\b|\b(kitna|kitne) (paisa|paise|cash)\b|\bbank (mein|me) kitna\b/.test(t) && !FEEW.test(t) ? true : null),
    run: () => {
      const ids = F.sids(); const B = bal(); const cur = sumBal(ids, 'col') + sumBal(ids, 'sal'); const fd = sumBal(ids, 'fd'); const fc = forecast(ids); const low = V.sortBy(fc.weeks, (w) => w.d)[0];
      return { text: `${V.isGroup() ? 'The society' : V.school().short} holds **${V.fmt.inrc(cur)}** in current accounts and **${V.fmt.inrc(fd)}** in fixed deposits, plus ${V.fmt.inrc(sumBal(ids, 'cash'))} cash. The 90-day low is **${V.fmt.inrc(low.e)}** in the week of ${low.label} (${V.fmt.inrc(low.d)} in the downside case).`, hi: `${V.isGroup() ? 'सोसाइटी' : V.school().short} के चालू खातों में **${V.fmt.inrc(cur)}** और FD में **${V.fmt.inrc(fd)}** हैं। अगले 90 दिनों में सबसे कम बैलेंस ${V.fmt.inrc(low.e)} (${low.label}) रहेगा।`, list: V.isGroup() ? V.schools().map((sc) => ({ title: sc.short, sub: `Current ${V.fmt.inrc(B[sc.id].col + B[sc.id].sal)} · FD ${V.fmt.inrc(B[sc.id].fd)}`, icon: 'building', tone: 'info' })) : [], actions: [{ label: 'Open accounts', go: 'accounts' }] };
    },
  });
  V.ai.intent({
    id: 'accounts-voucher', priority: 77,
    match: (t) => (/\b(paid|pay|received|got|spent|gave)\b/.test(t) && /\b(to|from)\b/.test(t) && /\d/.test(t) && !FEEW.test(t) && !/\b(students?|parents?)\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const src = String(raw || t);
      const amt = V.ai.parseAmount(src); if (!amt) return { text: 'How much was it? Say it like “paid **42,000** to Sharma Electricals for wiring repair by NEFT”.', hi: 'राशि बताइए — जैसे “Sharma Electricals को 42,000 NEFT से दिए”।' };
      const type = /\b(received|got)\b/i.test(src) ? 'Receipt' : 'Payment';
      const party = ((src.match(/\b(?:to|from)\s+(.+?)(?=\s+(?:for|towards|by|via|through|on)\b|[,.]|$)/i) || [])[1] || 'Unnamed party').trim().replace(/\b\w/g, (c) => c.toUpperCase());
      const narration = ((src.match(/\b(?:for|towards)\s+(.+?)(?=\s+(?:by|via|through)\b|[,.]|$)/i) || [])[1] || 'As per bill').trim();
      const mode = (MODES.find((m) => new RegExp('\\b' + m + '\\b', 'i').test(src)) || (/\bcash\b/i.test(src) ? 'Cash' : 'NEFT'));
      const ledger = type === 'Receipt' ? (/donat/i.test(src) ? 'Donations — general' : 'Hall hire & other income') : classify(`${narration} ${party}`);
      const tds = type === 'Payment' ? tdsFor(ledger, amt, party) : null;
      const draft = { type, amount: amt, party, narration: narration.charAt(0).toUpperCase() + narration.slice(1), mode, ledger, campus: V.activeSchoolId(), date: V.iso(V.today) };
      return {
        text: `Drafted a **${type.toLowerCase()} voucher**: ${V.fmt.inr(amt)} ${type === 'Receipt' ? 'from' : 'to'} **${party}** — ${draft.narration}, by ${mode}. Ledger **${ledger}**${tds ? `, TDS **${tds.s} @ ${tds.r}% = ${V.fmt.inr(tds.a)}** (net ${V.fmt.inr(amt - tds.a)})` : ''}, cost centre ${V.schoolOf(draft.campus).short}.`,
        hi: `${V.fmt.inr(amt)} का ${type === 'Receipt' ? 'रसीद' : 'भुगतान'} वाउचर तैयार है — ${party}, लेजर ${ledger}${tds ? `, TDS ${V.fmt.inr(tds.a)}` : ''}। पोस्ट करने के लिए बटन दबाइए।`,
        actions: [{ label: 'Post voucher', icon: 'check', run: () => { const v = postVoucher(draft); if (v) { V.toast(`Posted **${v.no}**`, { tone: 'good' }); refreshAcc(); } } }, { label: 'Edit before posting', icon: 'edit', run: () => voucherForm({ values: draft }) }],
      };
    },
  });
  V.ai.intent({
    id: 'accounts-anomaly', priority: 76,
    match: (t) => (/\b(anomal\w*|suspicious|fraud\w*|red flags?|duplicate (invoice|bill|payment|claim)s?|irregular\w*)\b/.test(t) ? true : null),
    run: () => {
      const o = flagsIn().filter((f) => f.st === 'Open' || f.st === 'Investigating');
      return { text: o.length ? `**${V.plural(o.length, 'open flag')}** ${scopeTxt()} — ${V.fmt.inr(V.sum(o, (f) => f.amt))} at stake. Highest risk: **${V.sortBy(o, (f) => -f.risk)[0].title}**.` : `No open anomalies ${scopeTxt()}.`, hi: o.length ? `${scopeTxt()} **${o.length} संदिग्ध लेन-देन** हैं — कुल ${V.fmt.inr(V.sum(o, (f) => f.amt))}।` : 'कोई संदिग्ध लेन-देन नहीं है।', list: V.sortBy(o, (f) => -f.risk).slice(0, 5).map((f) => ({ title: f.title, sub: `${f.kind} · risk ${f.risk} · ${V.schoolOf(f.sid).short}`, icon: 'alert', tone: f.risk >= 80 ? 'bad' : 'warn' })), actions: [{ label: 'Open anomalies', go: 'accounts/anomalies' }] };
    },
  });
  V.ai.intent({
    id: 'accounts-ie', priority: 75,
    match: (t) => (/\bincome (and|&|vs|versus) expenditure\b|\bi ?& ?e\b|\bsurplus\b|\bdeficit\b|\b(expenses?|expenditure|spending|spend)\b.*\b(this|last) (month|year)\b|\bbudget (vs|versus) actual\b|\bover budget\b/.test(t) && !/\bclaims?\b/.test(t) ? true : null),
    run: () => {
      const M = modelOf(F.sids()); const inc = V.sum(M, (x) => x.inc), exp = V.sum(M, (x) => x.exp); const last = M.filter((x) => !x.cur).pop();
      const top = CATS.map((c, k) => [c, last.cat[k]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return { text: `FY ${FY} to date ${scopeTxt()}: income **${V.fmt.inrc(inc)}**, expenditure **${V.fmt.inrc(exp)}**, ${inc >= exp ? 'surplus' : 'deficit'} **${V.fmt.inrc(Math.abs(inc - exp))}** (${((inc - exp) / (inc || 1) * 100).toFixed(1)}%). Last month the biggest heads were ${top.map(([c, v]) => `${c.toLowerCase()} ${V.fmt.inrc(v)}`).join(', ')}.`, hi: `इस वित्त वर्ष में आय **${V.fmt.inrc(inc)}**, व्यय **${V.fmt.inrc(exp)}** — ${inc >= exp ? 'अधिशेष' : 'घाटा'} ${V.fmt.inrc(Math.abs(inc - exp))}।`, actions: [{ label: 'Open expenses', go: 'accounts/expenses' }] };
    },
  });

  /* ================================================================ register */
  V.register({
    id: 'accounts', title: 'Accounts', group: 'finance', icon: 'receipt', order: 2,
    aliases: ['accounts', 'accounting', 'vouchers', 'ledger', 'bank reconciliation', 'brs', 'tds', 'gst', '80g', 'income and expenditure', 'anomalies', 'expenses'],
    badge: () => (V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Expense claim').length + flagsIn().filter((f) => f.st === 'Open').length) || null,
    seed, render,
    search: (q) => V.db.scope('vouchers', (v) => v.no.toLowerCase().includes(q) || v.party.toLowerCase().includes(q)).slice(0, 4).map((v) => ({ title: `${v.no} · ${v.party}`, sub: `${v.type} · ${V.fmt.inr(v.amount)} · ${V.fmt.date(v.date, 'short')}`, icon: 'file', run: () => { V.go('accounts/vouchers'); setTimeout(() => voucherDrawer(v), 120); } })),
    quick: [
      { label: 'New voucher', icon: 'plus', run: () => voucherForm() },
      { label: 'Run anomaly scan', icon: 'search', run: () => { const r = scan(); F.autoLog(`Anomaly scan (quick action): ${r}`, 'accounts'); V.toast(`Anomaly scan — ${r}`, { tone: 'ai' }); V.go('accounts/anomalies'); } },
      { label: 'Bank reconciliation', icon: 'building', run: () => V.go('accounts/bank-recon') },
    ],
  });
})();

/* Fees & collections — collection overview, AI dunning for defaulters, receipts / cash book /
   reconciliation, editable fee structure with a hike simulator, concessions & the RTE quota,
   and the reminder-cadence automations.
   Also defines V.fin — small shared finance helpers used by accounts.js and inventory.js. */
(function () {
  'use strict';
  const V = window.V;

  /* ======================================================= shared finance helpers */
  const F = (V.fin = V.fin || {});
  F.u = (key) => (V.hash(key) % 100000) / 100000;
  F.isToday = (ts) => { const d = V.iso(ts); return d === V.iso(V.today) || d === V.iso(new Date()); };
  F.sids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  F.tag = (sid) => (V.isGroup() && sid && V.schoolOf(sid) ? ' · ' + V.schoolOf(sid).short : '');
  F.autoLog = (text, module, schoolId) => V.db.add('audit', { at: Date.now(), text, module, user: 'Vidyora AI', role: 'Automation', schoolId: schoolId !== undefined ? schoolId : (V.isGroup() ? null : V.state.ui.school) });
  F.shimmer = '<div class="shimmer" style="width:92%"></div><div class="shimmer mt-s" style="width:80%"></div><div class="shimmer mt-s" style="width:62%"></div>';
  /** Simulated generation: shimmer → think → typewrite (markdown **bold**, \n → <br>). */
  F.write = async (el, md, o = {}) => { if (!el) return; el.innerHTML = F.shimmer; await V.ai.think(o.min || 600, o.max || 1050); await V.ai.typewrite(el, o.html ? md : V.md(md).replace(/\n/g, '<br>')); };
  F.check = (ok, text) => `<div class="fin-check ${ok === true ? 'ok' : ok === false ? 'no' : 'q'}">${V.icon(ok === true ? 'check-circle' : ok === false ? 'x-circle' : 'alert', 15)}<span>${V.md(text)}</span></div>`;
  F.pctTxt = (x, d = 0) => (x * 100).toFixed(d) + '%';
  /** Bank-style masked numbers, e.g. "Bank A/c ••4471". */
  F.acct = (sid, kind) => String(1000 + (V.hash(sid + kind) % 8999));
  /** Automation rules panel: defs [{id, name, when, eff, last, icon, run:async()→effect text}] persisted in kv[key]. */
  F.auto = (el, key, defs, module) => {
    const st = V.kv(key, () => ({}));
    const draw = () => {
      el.innerHTML = `<div class="list">${defs.map((d) => { const s = st[d.id] || {}; const on = s.on !== false; return `<div class="li fin-au ${on ? '' : 'off'}"><span class="ico ${on ? 'ai' : ''}">${V.icon(d.icon || 'workflow', 16)}</span><div class="t"><b>${V.esc(d.name)}</b><small>${V.esc(d.when)}</small><small class="fin-au-eff">${on ? `Last run ${V.esc(V.fmt.rel(s.last || d.last))} · ${V.esc(s.eff || d.eff)}` : 'Paused — will not run until switched back on'}</small></div><div class="row gap-s">${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'fau-run', id: d.id })}${V.ui.toggle(on, 'fau-tg', d.id)}</div></div>`; }).join('')}</div>`;
    };
    draw();
    V.bind(el, {
      'fau-tg': (t) => { const id = t.dataset.id; const d = defs.find((x) => x.id === id); const on = !((st[id] || {}).on !== false); st[id] = Object.assign(st[id] || {}, { on }); V.save(); V.log(`${on ? 'Resumed' : 'Paused'} automation “${d.name}”`, { module }); V.toast(`**${d.name}** ${on ? 'switched on' : 'paused'}`, { tone: on ? 'good' : 'warn' }); draw(); },
      'fau-run': async (b) => {
        const d = defs.find((x) => x.id === b.dataset.id); if (!d || b.classList.contains('busy')) return;
        b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Running…</span>`;
        await V.ai.think(500, 900);
        let eff = ''; try { eff = await d.run(); } catch (e) { console.error(e); eff = 'failed — see audit log'; }
        st[d.id] = Object.assign(st[d.id] || {}, { last: Date.now(), eff }); V.save();
        F.autoLog(`${d.name} (manual run): ${eff}`, module);
        V.toast(`**${d.name}** — ${eff}`, { tone: 'ai' });
        draw();
      },
    });
  };
  /** Vendor master shared by accounts & inventory (all fictional). [id, name, category, city, terms, msme] */
  F.VENDORS = [
    ['v01', 'Navyug Stationers', 'Stationery', 'New Delhi', '30 days', true], ['v02', 'Scientific Traders', 'Lab chemicals & glassware', 'Noida', '30 days', true],
    ['v03', 'EduTech Solutions', 'Smart classrooms & IT', 'Gurugram', '45 days', false], ['v04', 'Sportsline India', 'Sports', 'New Delhi', '30 days', true],
    ['v05', 'BookWorld Distributors', 'Books', 'New Delhi', 'Advance 50%', false], ['v06', 'SecureVision Systems', 'CCTV & security systems', 'Gurugram', '45 days', false],
    ['v07', 'PowerGen Services', 'Generators & electrical', 'Noida', '30 days', true], ['v08', 'Raghav Uniform House', 'Uniforms', 'Ludhiana', 'Advance 30%', true],
    ['v09', 'CleanCampus Pvt Ltd', 'Housekeeping', 'New Delhi', 'Monthly', false], ['v10', 'MediCare Surgicals', 'Medical', 'Lucknow', '30 days', true],
    ['v11', 'Aqua Pure RO Systems', 'RO & water', 'Dehradun', '30 days', true], ['v12', 'CoolAir HVAC Services', 'Air-conditioning', 'Gurugram', '30 days', true],
    ['v13', 'Digital Bridge IT', 'IT consumables', 'Noida', '30 days', true], ['v14', 'Doon Valley Fuels', 'Diesel', 'Dehradun', '15 days', false],
    ['v15', 'Sharma Electricals', 'Electrical works', 'New Delhi', '15 days', true], ['v16', 'Shree Ganesh Provisions', 'Mess provisions', 'Dehradun', '15 days', true],
    ['v17', 'Shiv Shakti Tent House', 'Events', 'New Delhi', 'On completion', true], ['v18', 'Sentinel Facility Services', 'Security', 'New Delhi', 'Monthly', false],
    ['v19', 'Gomti Book Agency', 'Books', 'Lucknow', 'Advance 50%', true], ['v20', 'Highway Fuel Point', 'Diesel', 'Gurugram', '15 days', false],
  ];

  V.css('fin', `
    .fin-au.off .t b, .fin-au.off .t small { opacity: .55; }
    .fin-au-eff { margin-top: 2px; color: var(--ink-2) !important; }
    .fin-doc { background: var(--panel-2); border-radius: 16px; padding: 16px 18px; font-size: 14px; line-height: 1.7; color: var(--ink-2); min-height: 80px; }
    .fin-doc b { color: var(--ink); font-weight: 600; }
    .fin-check { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; color: var(--ink-2); padding: 3px 0; line-height: 1.45; }
    .fin-check .ic { margin-top: 1px; }
    .fin-check b { color: var(--ink); font-weight: 600; }
    .fin-check.ok .ic { color: var(--good); } .fin-check.no .ic { color: var(--bad); } .fin-check.q .ic { color: var(--warn); }
    .fin-sum { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 13.5px; }
    .fin-sum span { color: var(--ink-2); } .fin-sum b { font-weight: 560; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fin-sum.t { border-bottom: 0; border-top: 1.5px solid var(--line-2); margin-top: 2px; } .fin-sum.t b, .fin-sum.t span { font-weight: 650; color: var(--ink); }
    .fin-sub { font-size: 12px; color: var(--ink-3); }
    .fin-h4 { font-size: 13px; font-weight: 620; margin: 18px 0 6px; display: flex; align-items: center; gap: 8px; }
    .fin-range { width: 100%; accent-color: var(--brand); height: 28px; }
    .fin-scroll { max-height: 360px; overflow-y: auto; }
    .fin-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .fin-x { font-size: 12px; color: var(--ink-3); margin-top: 3px; }
    .fin-x b { color: var(--ink-2); font-weight: 560; }
    .fin-nw td { white-space: nowrap; }
    .fin-mini { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .fin-mini > div { background: var(--panel-2); border-radius: 14px; padding: 10px 12px; }
    .fin-mini small { display: block; font-size: 12px; color: var(--ink-3); }
    .fin-mini b { display: block; font-size: 16px; font-weight: 620; letter-spacing: -.01em; margin-top: 2px; font-variant-numeric: tabular-nums; }
  `);
  V.css('fees', `
    .fees-msg { background: var(--panel-2); border-radius: 16px; padding: 14px 16px; }
    .fees-msg-h { font-size: 12px; color: var(--ink-3); margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
    .fees-bub { background: var(--panel); border-radius: 4px 14px 14px 14px; padding: 12px 14px; font-size: 13.5px; line-height: 1.6; color: var(--ink-2); box-shadow: var(--shadow-1); }
    .fees-bub b { color: var(--ink); font-weight: 600; }
    .fees-opt { display: grid; grid-template-columns: 120px 1fr; gap: 10px 14px; align-items: center; margin-bottom: 14px; font-size: 13px; }
    .fees-opt > span { color: var(--ink-3); }
    .fees-cad { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); position: relative; padding-top: 4px; }
    .fees-cad::before { content: ""; position: absolute; left: 10%; right: 10%; top: 22px; height: 2px; background: var(--line-2); }
    .fees-step { position: relative; text-align: center; padding: 0 10px; }
    .fees-step .n { width: 38px; height: 38px; border-radius: 50%; margin: 0 auto 10px; display: grid; place-items: center; background: var(--panel); box-shadow: inset 0 0 0 2px var(--ink-4); font-size: 11.5px; font-weight: 650; position: relative; color: var(--ink-2); }
    .fees-step.hot .n { box-shadow: inset 0 0 0 2px var(--brand); color: var(--brand-ink); }
    .fees-step b { display: block; font-size: 13.5px; font-weight: 600; }
    .fees-step small { display: block; font-size: 12px; color: var(--ink-3); line-height: 1.4; margin-top: 2px; }
    .fees-step .c { font-size: 24px; font-weight: 620; letter-spacing: -.02em; margin-top: 10px; font-variant-numeric: tabular-nums; }
    .fees-edit td { padding: 7px 12px; }
    .fees-edit td small { display: block; color: var(--ink-3); font-size: 12px; }
    .fees-edit .inp { height: 34px; text-align: right; font-variant-numeric: tabular-nums; max-width: 118px; margin-left: auto; display: block; }
    .fees-edit .inp.dirty { border-color: var(--brand); background: var(--brand-soft); }
    .fees-edit tr.tot td { font-weight: 640; background: var(--panel-2); }
    .fees-edit tr.tot td:first-child { border-radius: 12px 0 0 12px; } .fees-edit tr.tot td:last-child { border-radius: 0 12px 12px 0; }
    .fees-res { margin: 10px -24px 0; max-height: 380px; overflow-y: auto; }
    .fees-res .li { padding: 10px 24px; }
    .fees-apv .li { align-items: flex-start; }
    .fees-apv .aichk { margin-top: 8px; background: var(--panel-2); border-radius: 12px; padding: 10px 12px; }
    .fees-apv .aichk:empty { display: none; }
    .fees-hk { display: grid; grid-template-columns: minmax(0, 1.2fr) auto auto; gap: 18px; align-items: end; }
    .fees-hk label { font-size: 12.5px; color: var(--ink-2); font-weight: 540; display: flex; justify-content: space-between; }
    .fees-hk label b { font-size: 20px; font-weight: 650; color: var(--ink); letter-spacing: -.02em; }
    @media (max-width: 900px) { .fees-cad { grid-template-columns: 1fr 1fr; gap: 18px; } .fees-cad::before { display: none; } .fees-hk { grid-template-columns: 1fr; } }
  `);

  /* =============================================================== constants */
  const CHN = ['WhatsApp', 'SMS', 'E-mail', 'IVR call'];
  const BUCKETS = [['0–30 days', 'warn'], ['31–60 days', 'warn'], ['61–90 days', 'bad'], ['90+ days', 'bad']];
  const bucketOf = (od) => (od <= 30 ? 0 : od <= 60 ? 1 : od <= 90 ? 2 : 3);
  const BANDS = ['Pre-primary', 'Primary', 'Middle', 'Secondary', 'Senior Secondary'];
  const BAND_L = ['Pre-primary', 'Primary', 'Middle', 'Secondary', 'Sr. secondary'];
  const BAND_S = ['Nursery–UKG', 'Classes 1–5', 'Classes 6–8', 'Classes 9–10', 'Classes 11–12'];
  const HEADS = [
    { k: 'admission', label: 'Admission fee', note: 'One-time, at entry', freq: 'One-time', rec: false },
    { k: 'caution', label: 'Caution money', note: 'Refundable on leaving', freq: 'Refundable', rec: false },
    { k: 'annual', label: 'Annual charges', note: 'Spread across 4 instalments', freq: 'Annual', rec: true },
    { k: 'tuition', label: 'Tuition fee', note: 'Per quarter', freq: 'Quarterly', rec: true, q: true },
    { k: 'development', label: 'Development fee', note: 'Earmarked for capital works', freq: 'Annual', rec: true },
    { k: 'lab', label: 'Lab fee', note: 'Science & language labs', freq: 'Annual', rec: true },
    { k: 'computer', label: 'Computer fee', note: 'ICT lab & licences', freq: 'Annual', rec: true },
    { k: 'activity', label: 'Activity fee', note: 'Clubs, sports, excursions', freq: 'Annual', rec: true },
  ];
  const BASE = { admission: [25000, 25000, 30000, 30000, 35000], caution: [10000, 10000, 10000, 15000, 15000], annual: [13500, 14500, 15000, 16000, 17000], tuition: [28750, 31250, 33750, 36750, 40500], development: [11500, 12500, 13500, 14700, 16200], lab: [0, 0, 2400, 4200, 7200], computer: [1800, 2400, 2700, 2900, 3000], activity: [3200, 3600, 3400, 3200, 2600] };
  const SLABS = ['0–3 km', '3–6 km', '6–10 km', '10–15 km', '15+ km'];
  const SLAB_BASE = [8500, 9500, 10500, 11500, 12000];
  const RULES0 = { grace: 15, perDay: 50, cap: 1500, sib2: 10, sib3: 15, staffT: 50, staffNT: 25, rte: 25, bounce: 500 };
  const CTYPES = ['Sibling', 'Staff ward', 'Merit scholarship', 'Single girl child', 'Defence ward', 'Hardship', 'EWS / RTE (DG)'];
  const sy = V.sessionStart.getFullYear();

  /* ================================================================== state */
  const dun = () => V.kv('feeDun', {});
  const dOf = (s) => dun()[s.id] || {};
  const setD = (s, patch, save = true) => { const m = dun(); m[s.id] = Object.assign(m[s.id] || {}, patch); if (save) V.save(); return m[s.id]; };
  const rules = () => V.kv('feeRules', () => Object.assign({}, RULES0));
  const lateFor = (od, R = rules()) => Math.min(R.cap * (od > 120 ? 2 : 1), Math.max(0, od - R.grace) * R.perDay);
  const buildStructure = () => {
    const o = {};
    V.schools().forEach((sc) => {
      const m = sc.feeMul || 1; const rnd = (v) => Math.round((v * m) / 50) * 50;
      o[sc.id] = { h: Object.fromEntries(HEADS.map((h) => [h.k, BASE[h.k].map(rnd)])), t: SLAB_BASE.map((v) => Math.round((v * (m > 0.8 ? 1 : 0.7)) / 50) * 50) };
      if (sc.boarding) o[sc.id].hs = { boarding: 240000, mess: 62000, laundry: 9000, deposit: 9000 };
    });
    return o;
  };
  const structure = () => V.kv('feeStructure', buildStructure);
  const bandsOf = (sc) => BANDS.map((b, i) => i).filter((i) => sc.grades.some((g) => V.gradeBand(g) === BANDS[i]));
  const recurring = (sid, bi) => { const h = structure()[sid].h; return h.tuition[bi] * 4 + h.annual[bi] + h.development[bi] + h.lab[bi] + h.computer[bi] + h.activity[bi]; };
  const cashBook = (sid) => { const k = V.kv('feeCash', {}); if (k.d !== V.iso(V.today)) { Object.keys(k).forEach((x) => delete k[x]); k.d = V.iso(V.today); } if (!k[sid]) k[sid] = { open: 6000 + Math.round(F.u(sid + k.d) * 22) * 1000, dep: [] }; return k[sid]; };

  /* ---------------------------------------------- AI scores (deterministic) */
  const score = (s) => {
    const d = dOf(s); const ratio = s.fee.annual ? s.fee.paid / s.fee.annual : 1;
    let v = 74 - Math.max(0, s.fee.overdueDays - 10) * 0.3 + ratio * 28 - (d.n || 0) * 3.5 - s.risk * 0.12 + (F.u(s.id + 'ps') - 0.5) * 22;
    if (d.p) v += V.daysBetween(V.today, d.p) >= 0 ? 10 : -14;
    return Math.round(V.clamp(v, 4, 97));
  };
  const scoreLab = (v) => (v >= 70 ? ['Likely', 'good'] : v >= 40 ? ['Uncertain', 'warn'] : ['Unlikely', 'bad']);
  const bestCh = (s) => { const u = F.u(s.id + 'ch'); return { c: u < 0.56 ? 'WhatsApp' : u < 0.76 ? 'Voice call' : u < 0.9 ? 'SMS' : 'E-mail', w: ['7–9 pm', '8–9 am', '1–2 pm', 'Sat 10 am–12', 'Sun 11 am–1 pm'][Math.floor(F.u(s.id + 'tw') * 5)] }; };
  const since = (s) => V.addDays(V.today, -s.fee.overdueDays);
  F.payLink = (s) => 'pay.aranya.example.com/f/' + V.hash(s.id + 'pl').toString(36).toUpperCase().slice(0, 6);
  const isBroken = (s) => { const d = dOf(s); return d.p && V.daysBetween(V.today, d.p) < 0; };
  const cls = (s) => V.fmt.cls(s.grade, s.section);
  const ctypeOf = (c) => { const m = /^(.*?)\s*\((\d+)%\)/.exec(c || ''); return m ? { type: m[1].trim(), pct: +m[2] } : { type: c || '', pct: 0 }; };
  const bandIdx = (g) => BANDS.indexOf(V.gradeBand(g));
  const forgone = (s) => { const c = ctypeOf(s.fee.concession); return c.pct >= 100 ? recurring(s.schoolId, bandIdx(s.grade)) : Math.round((s.fee.annual * c.pct) / (100 - c.pct || 1)); };

  /* ==================================================================== seed */
  function seed() {
    if (V.db.has('feeLog')) return;
    const r = V.seeded(73019);
    const now = Date.now(); const R = rules(); structure();
    const students = V.db.all('students');
    // 1. realistic ageing spread (instalment extensions, part payments, late Q2 payers)
    students.forEach((s) => {
      if (s.status !== 'Active' || !(s.fee.due > 0)) return;
      const old = s.fee.annual > 0 && s.fee.due > s.fee.annual * 0.3;
      s.fee.overdueDays = old ? (r.chance(0.4) ? r.int(63, 90) : r.int(104, 150)) : (r.chance(0.27) ? r.int(6, 30) : r.int(34, 60));
    });
    // 2. extra concession types (merit, single girl child, defence) applied to fee demand
    const grant = (s, label, frac) => { const red = Math.round((s.fee.annual * frac) / 100) * 100; s.fee.annual -= red; s.fee.due = Math.max(0, s.fee.due - Math.round(red * 0.75)); if (!s.fee.due) s.fee.overdueDays = 0; s.fee.concession = label; };
    const free = (s) => s.status === 'Active' && !s.fee.concession && s.fee.annual > 0;
    V.schools().forEach((sc) => V.sortBy(students.filter((s) => free(s) && s.schoolId === sc.id && V.gradeIndex(s.grade) >= 11 && s.score >= 90), (s) => s.score, -1).slice(0, 4).forEach((s) => grant(s, 'Merit scholarship (25%)', 0.18)));
    students.forEach((s) => { if (!free(s)) return; if (s.gender === 'F' && r.chance(0.012)) grant(s, 'Single girl child (15%)', 0.11); else if (r.chance(0.011)) grant(s, 'Defence ward (20%)', 0.144); });
    // 3. dunning state: reminders, late fee (T+15 rule), promises to pay
    const map = {};
    students.forEach((s) => {
      if (s.status !== 'Active' || !(s.fee.due > 0)) return;
      const od = s.fee.overdueDays; const d = {};
      if (r.chance(od > 30 ? 0.93 : od > 7 ? 0.7 : 0.25)) { d.r = now - r.int(1, Math.min(18, od)) * 864e5 - r.int(1, 9) * 36e5; d.c = r.weighted([[0, 56], [1, 21], [2, 13], [3, 10]]); d.n = Math.min(6, 1 + Math.floor(od / 16) + r.int(0, 1)); }
      if (od > 30) { const lf = lateFor(od, R); if (r.chance(0.08)) d.w = lf; else { d.l = lf; s.fee.due += lf; } }
      if (r.chance(0.11)) { d.p = V.iso(V.addDays(V.today, r.int(-6, 12))); d.pa = Math.min(s.fee.due, Math.round(s.fee.annual / 400) * 100); }
      if (Object.keys(d).length) map[s.id] = d;
    });
    V.kvSet('feeDun', map);
    // 4. receipts: cheque clearing, online exceptions, a few bounced cheques
    const pays = V.db.all('payments');
    pays.forEach((p) => {
      const age = V.daysBetween(p.at, V.today);
      if (p.mode === 'Cheque' || p.mode === 'Demand draft') { p.chq = r.digits(6); p.bk = r.digits(4); p.clr = age <= 2 || (age < 12 && r.chance(0.06)) ? 'Pending' : 'Cleared'; }
      else if (p.channel === 'Online' && age <= 12 && r.chance(0.035)) { p.rc = 'Exception'; p.rx = r.pick(['UTR not in gateway settlement file', 'Amount ₹500 higher than invoice', 'Paid twice within 4 minutes', 'Settlement credited to wrong campus account']); }
    });
    r.sample(pays.filter((p) => p.clr === 'Cleared' && V.daysBetween(p.at, V.today) < 25), 3).forEach((p) => {
      p.clr = 'Bounced'; p.st = 'Bounced'; p.rx = r.pick(['Funds insufficient', 'Signature differs', 'Payment stopped by drawer']);
      const s = V.db.get('students', p.studentId); if (!s) return;
      s.fee.paid -= p.amount; s.fee.due += p.amount + R.bounce; s.fee.overdueDays = Math.max(s.fee.overdueDays, V.daysBetween(p.at, V.today) + 2);
      const d = map[s.id] = map[s.id] || {}; d.l = (d.l || 0) + R.bounce;
    });
    // counter receipts (cash, cheques, DDs) over the last few working days
    const yy = String(V.today.getFullYear()).slice(2);
    V.schools().forEach((sc) => {
      const pool = r.shuffle(students.filter((s) => s.schoolId === sc.id && s.status === 'Active' && s.fee.due > 0 && s.fee.annual > 0));
      [[0, 'Cash'], [0, 'Demand draft'], [0, 'Cheque'], [0, 'Cash'], [-1, 'Cheque'], [-1, 'Cash'], [-2, 'Demand draft'], [-2, 'Cheque'], [-4, 'Cheque']].forEach(([off, mode], i) => {
        const s = pool[i]; if (!s) return;
        const amt = Math.min(s.fee.due, Math.round(s.fee.annual / 400) * 100 || s.fee.due);
        s.fee.paid += amt; s.fee.due -= amt; if (!s.fee.due) { s.fee.overdueDays = 0; delete map[s.id]; } s.fee.lastPaid = V.iso(V.addDays(V.today, off));
        const p = { id: `pay-c-${s.id}`, schoolId: sc.id, studentId: s.id, name: s.name, cls: cls(s), amount: amt, mode, at: V.at(9 + Math.floor(i / 2), r.int(0, 55), off), head: 'Q3 instalment (Oct–Dec)', receipt: `${sc.code}/R/${yy}/${r.int(10000, 99999)}`, channel: 'Counter' };
        if (mode !== 'Cash') { p.chq = r.digits(6); p.bk = r.digits(4); p.clr = 'Pending'; }
        pays.push(p);
      });
    });
    pays.sort((a, b) => b.at - a.at);
    // 5. concession requests waiting for the principal
    const apv = V.db.all('approvals');
    V.schools().forEach((sc) => {
      const pool = students.filter((s) => s.schoolId === sc.id && free(s));
      r.sample(pool, 1).forEach((s, j) => {
        const opts = [['Sibling', 10, `Younger sibling admitted to ${V.fmt.grade(V.GRADES[Math.max(0, V.gradeIndex(s.grade) - r.int(2, 5))])} this session`, ['Sibling admission no.']], ['Defence ward', 20, 'Father serving with the Army, posted to a field area', ['Service certificate']], ['Hardship', 25, 'Family business shut after a fire; income certificate attached', ['Income certificate', 'Affidavit']]];
        if (s.gender === 'F') opts.push(['Single girl child', 15, 'Only child of the parents; affidavit on stamp paper', ['Affidavit', 'Birth certificate']]);
        if (s.score >= 88 && V.gradeIndex(s.grade) >= 11) opts.push(['Merit scholarship', 25, `Scored ${s.score}% in the last term — eligible under the merit policy`, ['Marksheet']]);
        const [type, pct, why, docs] = r.pick(opts);
        apv.push({ id: `apv-fee-${sc.id}-${j}`, schoolId: sc.id, type: 'Fee concession', module: 'fees', title: `${s.name} · ${cls(s)} · ${pct}% ${type.toLowerCase()} concession`, detail: `${why}. ${s.fee.due ? `Outstanding ${V.fmt.inr(s.fee.due)}.` : 'No dues outstanding.'}`, amount: Math.round((s.fee.annual * pct * 0.72) / 10000) * 100, by: 'Accounts desk', ref: s.id, ctype: `${type} (${pct}%)`, docs, status: 'Pending', at: now - r.int(2, 70) * 3600e3 });
      });
    });
    // 6. dunning campaign history (group-level automations + manual campaigns)
    const day = (iso, h) => { const d = V.parseISO(iso); d.setHours(h, 30); return d.getTime(); };
    const qd = (m) => `${V.today.getMonth() >= 9 ? V.today.getFullYear() : V.today.getFullYear() - 1}-${m}`;
    V.db.set('feeLog', [
      { id: 'fl1', at: now - 2 * 864e5, schoolId: 'ggn', kind: 'Manual campaign', text: 'Class 9–10 dues — WhatsApp with payment link', n: 38, amt: 1730000, ch: 'WhatsApp' },
      { id: 'fl2', at: now - 5 * 864e5, schoolId: null, kind: 'Escalation', text: '90+ day families escalated to principals with call lists', n: 64, amt: 6120000, ch: 'IVR call' },
      { id: 'fl3', at: day(qd('11-09'), 18), schoolId: null, kind: 'T+30 escalation', text: 'IVR call + principal call list for Q3 defaulters', n: 412, amt: 21400000, ch: 'IVR call' },
      { id: 'fl4', at: day(qd('10-25'), 19), schoolId: null, kind: 'T+15 late fee', text: 'Late fee levied per rule and families informed', n: 655, amt: 982500, ch: 'SMS' },
      { id: 'fl5', at: day(qd('10-17'), 19), schoolId: null, kind: 'T+7 follow-up', text: 'WhatsApp follow-up with one-tap payment link', n: 1046, amt: 41800000, ch: 'WhatsApp' },
      { id: 'fl6', at: day(qd('10-10'), 9), schoolId: null, kind: 'Due-date reminder', text: 'Q3 due today — SMS + parent-app push', n: 2210, amt: 0, ch: 'SMS' },
      { id: 'fl7', at: day(qd('10-03'), 19), schoolId: null, kind: 'Pre-due nudge', text: 'Q3 instalment due in 7 days — WhatsApp + e-mail', n: 3964, amt: 0, ch: 'WhatsApp' },
    ]);
    V.save();
  }

  /* ============================================================ shared flows */
  const refreshFees = () => { if (V.router.current && V.router.current.id === 'fees') V.refresh(); };
  function openCollect() {
    const pool = V.db.scope('students', (s) => s.status === 'Active' && s.fee.annual > 0);
    V.ui.modal({
      title: 'Collect fee', sub: 'Find the student — name, admission no., parent or phone', size: 'lg',
      body: `<div class="search-box">${V.icon('search', 16)}<input class="inp" data-q placeholder="e.g. Aarav, DWK/2024/0112, 98…"></div><div class="fees-res list"></div>`,
      onOpen: (api) => {
        const inp = api.el.querySelector('[data-q]'); const box = api.el.querySelector('.fees-res');
        const draw = () => {
          const q = inp.value.trim().toLowerCase();
          const hits = q ? pool.filter((s) => s.name.toLowerCase().includes(q) || s.admNo.toLowerCase().includes(q) || s.father.toLowerCase().includes(q) || s.phone.includes(q)).slice(0, 8) : V.sortBy(pool.filter((s) => s.fee.due > 0), (s) => -s.fee.due).slice(0, 6);
          box.innerHTML = (q ? '' : '<div class="fin-sub" style="padding:0 24px 6px">Largest dues — or start typing</div>') + (hits.length ? hits.map((s) => `<div class="li clk" data-act="pick" data-id="${s.id}">${V.ui.avatar(s.name, { size: 34 })}<div class="t"><b>${V.esc(s.name)}</b><small>${cls(s)} · ${V.esc(s.admNo)}${F.tag(s.schoolId)} · ${V.esc(s.father)}</small></div>${s.fee.due ? V.ui.badge(V.fmt.inr(s.fee.due) + ' due', s.fee.overdueDays > 60 ? 'bad' : 'warn') : V.ui.badge('Paid up', 'good')}</div>`).join('') : V.ui.empty('No student matches that', 'search'));
        };
        inp.addEventListener('input', draw); draw();
        setTimeout(() => inp.focus(), 60);
        V.bind(api.el, { pick: (el) => { api.close(); V.collectFee(el.dataset.id, () => refreshFees()); } });
      },
    });
  }

  function message(s, ch, lang, firm) {
    const sc = V.schoolOf(s.schoolId); const d = dOf(s); const f = s.father.split(' ')[0];
    const amt = V.fmt.inr(s.fee.due); const sn = V.fmt.date(since(s), 'short'); const link = F.payLink(s);
    const by = V.fmt.date(V.addDays(V.today, 5), 'short');
    if (lang === 'hi') {
      if (ch === 'SMS') return `${sc.code}: ${s.first} (${cls(s)}) की फीस ${amt} ${sn} से बकाया है। भुगतान: ${link} -ARANYA`;
      if (ch === 'IVR call') return `नमस्ते, यह ${sc.name}, ${sc.campus} से एक स्वचालित कॉल है। ${s.first}, कक्षा ${cls(s)}, की **${amt}** फीस ${sn} से बकाया है। भुगतान लिंक पाने के लिए 1 दबाएँ, अकाउंट्स ऑफ़िस से बात करने के लिए 2 दबाएँ।`;
      return `आदरणीय ${f} जी, ${sc.name}, ${sc.campus} की ओर से नमस्ते। ${s.first} (कक्षा ${cls(s)}) की फीस **${amt}**${d.l ? ` (लेट फीस ${V.fmt.inr(d.l)} सहित)` : ''} ${sn} से बकाया है। आप एक क्लिक में भुगतान कर सकते हैं: ${link} (UPI, कार्ड, नेट बैंकिंग)।${firm ? ` कृपया **${by}** तक भुगतान करें या किस्तों के लिए हमसे बात करें।` : ' यदि भुगतान हो चुका है तो कृपया इसे अनदेखा करें।'} — अकाउंट्स ऑफ़िस, ${sc.short}`;
    }
    if (ch === 'SMS') return `${sc.code}: Fee of ${amt} for ${s.first} (${cls(s)}) is pending since ${sn}. Pay: ${link} -ARANYA`;
    if (ch === 'IVR call') return `Namaste, this is an automated call from ${sc.name}, ${sc.campus}. The fee of **${amt}** for ${s.first}, class ${cls(s)}, is pending since ${sn}. Press 1 to receive a payment link on WhatsApp, or 2 to speak to the accounts office.`;
    const head = ch === 'E-mail' ? `Subject: Fee reminder — ${s.first}, ${cls(s)}\n\n` : '';
    return `${head}Dear ${f} ji, ${firm ? `this is a reminder that` : `a gentle reminder from ${sc.name}, ${sc.campus} —`} the fee of **${amt}** for ${s.first} (${cls(s)})${d.l ? `, including a late fee of ${V.fmt.inr(d.l)},` : ''} has been pending since ${sn}. You can pay in one tap here: ${link} (UPI, cards, net banking).${firm ? ` Please clear it by **${by}** to avoid further late fee, or reply to set up an instalment plan.` : ' If you have already paid, please ignore this message.'} — Accounts Office, ${sc.short}`;
  }

  function composer(rows, o = {}) {
    const R = rules();
    const TARGETS = [['all', 'All with dues'], ['31', '31+ days'], ['61', '61+ days'], ['90', '90+ days'], ['low', 'Unlikely to pay'], ['ptp', 'Broken promises']];
    const st = { ch: ['WhatsApp', 'SMS'], lang: V.state.ui.lang === 'hi' ? 'hi' : 'en', tone: true, t: o.target || 'all', i: 0 };
    const pick = () => (o.fixed ? rows : st.t === 'all' ? rows : st.t === 'low' ? rows.filter((s) => score(s) < 40) : st.t === 'ptp' ? rows.filter(isBroken) : rows.filter((s) => s.fee.overdueDays >= +st.t));
    V.ui.modal({
      title: 'Send fee reminders', size: 'lg', sub: o.fixed ? `${V.plural(rows.length, 'family', 'families')} selected` : 'Personalised per family — amount, child, due date and a one-tap payment link',
      body: `<div class="fees-opt">${o.fixed ? '' : `<span>Recipients</span><div class="fin-chips" data-g="t">${TARGETS.map(([k, l]) => `<button type="button" class="chip ${k === st.t ? 'on' : ''}" data-act="cm-t" data-v="${k}">${l}</button>`).join('')}</div>`}
          <span>Channels</span><div class="fin-chips">${CHN.map((c) => `<button type="button" class="chip ${st.ch.includes(c) ? 'on' : ''}" data-act="cm-ch" data-v="${c}">${c}</button>`).join('')}</div>
          <span>Language</span><div>${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिन्दी' }], st.lang, 'cm-lang')}</div>
          <span>AI tone</span><label class="row" style="cursor:pointer" data-act="cm-tone">${V.ui.toggle(st.tone, 'cm-tone')}<span class="ink2">Firmer wording for families unlikely to pay or 60+ days overdue</span></label></div>
        <div class="fees-msg"><div class="fees-msg-h" data-pv-h></div><div class="fees-bub" data-pv></div><div class="row between mt-s"><span class="fin-sub" data-pv-n></span>${V.ui.btn('Next family', { kind: 'ghost', size: 'xs', icon: 'chevron-right', act: 'cm-next' })}</div></div>
        <p class="fin-sub mt">Sends at 7:30 pm (best open-rate window) · SMS uses the DLT-registered template · replies route to the accounts desk · each send is written to the audit log.</p>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Send reminders', icon: 'send', onClick: () => send() }],
      onOpen: (api) => {
        const draw = () => {
          const list = pick(); const s = list[st.i % (list.length || 1)];
          const ch = st.ch[0] || 'WhatsApp';
          api.el.querySelector('[data-pv-h]').innerHTML = s ? `${V.icon(ch === 'IVR call' ? 'phone' : ch === 'E-mail' ? 'mail' : 'message', 14)} ${V.esc(ch)} preview · to ${V.esc(s.father)} (${V.fmt.mask(s.phone)})${F.tag(s.schoolId)}` : '';
          api.el.querySelector('[data-pv]').innerHTML = s ? V.md(message(s, ch, st.lang, st.tone && (score(s) < 40 || s.fee.overdueDays > 60))).replace(/\n/g, '<br>') : '<span class="muted">No families match this audience.</span>';
          api.el.querySelector('[data-pv-n]').textContent = `${V.plural(list.length, 'family', 'families')} · ${V.fmt.inrc(V.sum(list, (x) => x.fee.due))} outstanding${list.length ? ` · showing ${(st.i % list.length) + 1} of ${list.length}` : ''}`;
        };
        V.bind(api.el, {
          'cm-t': (b) => { st.t = b.dataset.v; st.i = 0; V.$$('[data-act="cm-t"]', api.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); },
          'cm-ch': (b) => { const c = b.dataset.v; st.ch = st.ch.includes(c) ? st.ch.filter((x) => x !== c) : st.ch.concat(c); b.classList.toggle('on', st.ch.includes(c)); draw(); },
          'cm-lang': (b) => { st.lang = b.dataset.v; V.$$('[data-act="cm-lang"]', api.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); },
          'cm-tone': () => { st.tone = !st.tone; api.el.querySelector('.toggle[data-act="cm-tone"]').classList.toggle('on', st.tone); draw(); },
          'cm-next': () => { st.i++; draw(); },
        });
        draw();
      },
    });
    function send() {
      const list = pick();
      if (!list.length) { V.toast('No families in this audience', { tone: 'warn' }); return false; }
      if (!st.ch.length) { V.toast('Pick at least one channel', { tone: 'warn' }); return false; }
      const m = dun(); const t = Date.now();
      list.forEach((s) => { const d = m[s.id] = m[s.id] || {}; d.r = t; d.c = CHN.indexOf(st.ch[0]); d.n = (d.n || 0) + 1; });
      const amt = V.sum(list, (s) => s.fee.due); const sids = [...new Set(list.map((s) => s.schoolId))];
      V.db.add('feeLog', { at: t, schoolId: sids.length === 1 ? sids[0] : null, kind: 'Manual campaign', text: `${st.ch.join(' + ')} reminder (${st.lang === 'hi' ? 'Hindi' : 'English'}${st.tone ? ', AI tone' : ''})`, n: list.length, amt, ch: st.ch[0] });
      V.log(`Fee reminders (${st.ch.join(' + ')}) sent to ${list.length} families — ${V.fmt.inrc(amt)} outstanding`, { module: 'fees', schoolId: sids.length === 1 ? sids[0] : null });
      V.notify({ title: `Fee reminders sent to ${list.length} families`, text: `${st.ch.join(' + ')} · ${V.fmt.inrc(amt)} outstanding · personalised with amount and payment link`, tone: 'good', icon: 'send', href: 'fees/defaulters', schoolId: sids.length === 1 ? sids[0] : undefined });
      V.toast(`Reminders queued for **${V.plural(list.length, 'family', 'families')}** via ${st.ch.join(' + ')}`, { tone: 'good' });
      refreshFees();
    }
  }

  function payLinkModal(s) {
    const link = F.payLink(s);
    V.ui.modal({
      title: 'One-tap payment link', sub: `${s.name} · ${cls(s)}${F.tag(s.schoolId)} · valid for 72 hours`, size: 'sm',
      body: `<div class="row" style="gap:18px;align-items:center">${V.ui.qr(link, 112)}<div style="min-width:0"><div class="big-num" style="font-size:32px"><b>${V.fmt.inr(s.fee.due)}</b></div><div class="fin-sub mt-s">UPI · cards · net banking · card EMI</div><div class="fin-x" style="word-break:break-all">https://${V.esc(link)}</div></div></div><p class="fin-sub mt">The payment gateway settles T+1 and the receipt is auto-reconciled by UTR — no manual entry at the counter.</p>`,
      actions: [{ label: 'Copy link', kind: 'soft', icon: 'copy', keepOpen: true, onClick: () => { try { navigator.clipboard.writeText('https://' + link).catch(() => {}); } catch (e) { /* ignore */ } V.toast('Payment link copied', { tone: 'good' }); } },
        { label: 'Send on WhatsApp', icon: 'send', onClick: () => { const d = dOf(s); setD(s, { k: Date.now(), r: Date.now(), c: 0, n: (d.n || 0) + 1 }); V.log(`Payment link for ${V.fmt.inr(s.fee.due)} sent to ${s.father} (${s.name})`, { module: 'fees', schoolId: s.schoolId }); V.toast(`Link sent to **${s.father}** on WhatsApp`, { tone: 'good' }); refreshFees(); } }],
    });
  }

  function outcomeForm(s, preset) {
    const d = dOf(s);
    V.ui.form({
      title: preset ? 'Promise to pay' : 'Log call outcome', sub: `${s.father} · parent of ${s.name} (${cls(s)}) · ${V.fmt.inr(s.fee.due)} due`,
      voiceSample: 'outcome promised to pay, promised 45000 by 15 December via UPI, note father will pay after salary credit',
      values: { outcome: preset || 'Promised to pay', amount: d.pa || Math.min(s.fee.due, Math.round(s.fee.annual / 400) * 100), date: d.p || V.iso(V.addDays(V.today, 7)), via: 'UPI' },
      fields: [
        { key: 'outcome', label: 'Outcome', type: 'select', options: ['Promised to pay', 'Requested instalment plan', 'Already paid — verify', 'Not reachable', 'Disputes the amount', 'Hardship — send concession form'], required: true, aliases: ['outcome', 'result'] },
        { key: 'amount', label: 'Amount promised (₹)', type: 'number', aliases: ['promised', 'amount', 'rupees'] },
        { key: 'date', label: 'Promised date', type: 'date', aliases: ['by', 'date', 'on'] },
        { key: 'via', label: 'Will pay via', type: 'select', options: ['UPI', 'Net banking', 'Card', 'Cheque', 'Cash at counter'], aliases: ['via', 'through', 'mode'] },
        { key: 'note', label: 'Notes', type: 'textarea', aliases: ['note', 'notes', 'remarks', 'says'], placeholder: 'What did the parent say?' },
      ],
      submitLabel: 'Save outcome', submitIcon: 'check',
      onSubmit: (v) => {
        const patch = { r: Date.now(), c: 3, n: (d.n || 0) + 1, q: 0 };
        if (/Promised|instalment/.test(v.outcome)) { patch.p = v.date || V.iso(V.addDays(V.today, 7)); patch.pa = +v.amount || s.fee.due; }
        setD(s, patch);
        V.log(`Fee call with ${s.father} (${s.name}): ${v.outcome}${patch.p ? ` — ${V.fmt.inr(patch.pa)} by ${V.fmt.date(patch.p, 'short')}` : ''}`, { module: 'fees', schoolId: s.schoolId });
        if (/Hardship/.test(v.outcome)) V.toast(`Concession form sent to **${s.father}** — it will land in Concessions for review`, { tone: 'good' });
        else V.toast(patch.p ? `Promise logged: **${V.fmt.inr(patch.pa)}** by ${V.fmt.date(patch.p, 'short')} — reminder auto-scheduled a day before` : `Outcome saved for ${s.father}`, { tone: 'good' });
        refreshFees();
      },
    });
  }

  function waiveForm(s) {
    const d = dOf(s);
    V.ui.form({
      title: 'Waive late fee', sub: `${s.name} · ${cls(s)} · late fee on account ${V.fmt.inr(d.l || 0)}`, voiceSample: 'waive 1500, reason payment gateway failure, note parent shared the failed UTR screenshot',
      values: { amount: d.l || 0, reason: 'First delay this session' },
      fields: [{ key: 'amount', label: 'Amount to waive (₹)', type: 'number', required: true, aliases: ['waive', 'amount'] }, { key: 'reason', label: 'Reason', type: 'select', options: ['First delay this session', 'Payment gateway failure', 'Medical emergency', 'Hardship', 'Principal discretion'], required: true, aliases: ['reason', 'because'] }, { key: 'note', label: 'Note', type: 'textarea', aliases: ['note', 'details'] }],
      submitLabel: 'Waive', submitIcon: 'check',
      onSubmit: (v) => {
        const amt = Math.min(+v.amount || 0, d.l || 0); if (amt <= 0) { V.toast('Nothing to waive', { tone: 'warn' }); return false; }
        s.fee.due = Math.max(0, s.fee.due - amt); setD(s, { l: (d.l || 0) - amt, w: (d.w || 0) + amt });
        V.log(`Waived late fee ${V.fmt.inr(amt)} for ${s.name} — ${v.reason}`, { module: 'fees', schoolId: s.schoolId });
        V.toast(`Late fee of **${V.fmt.inr(amt)}** waived for ${s.name}`, { tone: 'good' }); refreshFees();
      },
    });
  }
  function applyLate(rows) {
    const R = rules(); const m = dun(); let n = 0, amt = 0;
    rows.forEach((s) => { const d = m[s.id] = m[s.id] || {}; if (d.l || d.w) return; const lf = lateFor(s.fee.overdueDays, R); if (!lf) return; d.l = lf; s.fee.due += lf; n++; amt += lf; });
    V.save(); return { n, amt };
  }

  function callScript(s) {
    let lang = V.state.ui.lang === 'hi' ? 'hi' : 'en';
    const d = dOf(s); const sc = V.schoolOf(s.schoolId); const v = score(s); const [lab, tone] = scoreLab(v); const b = bestCh(s);
    const ratio = s.fee.annual ? s.fee.paid / s.fee.annual : 1;
    const factors = [
      [ratio >= 0.5, `Paid **${Math.round(ratio * 4)} of 4** instalments this session`],
      [s.fee.overdueDays <= 45, `Outstanding since **${V.fmt.date(since(s))}** (${s.fee.overdueDays} days)`],
      [!(d.n > 2), d.n ? `**${d.n} reminders** so far, last via ${CHN[d.c || 0]} ${V.fmt.rel(d.r)}` : 'No reminder sent yet'],
      [d.p ? !isBroken(s) : null, d.p ? `Promise to pay ${V.fmt.inr(d.pa)} by ${V.fmt.date(d.p, 'short')}${isBroken(s) ? ' — **missed**' : ''}` : 'No promise to pay on record'],
      [s.risk < 60, `Child’s early-warning score **${s.risk}** · attendance ${s.att}%`],
    ];
    const gen = (el) => {
      const f = s.father.split(' ')[0]; const amt = V.fmt.inr(s.fee.due); const sn = V.fmt.date(since(s)); const thirds = Math.round(s.fee.due / 300) * 100;
      const txt = lang === 'hi'
        ? `**शुरुआत** — “नमस्ते ${f} जी, मैं ${sc.name}, ${sc.campus} के अकाउंट्स ऑफ़िस से बात कर रहा/रही हूँ। क्या आपके पास दो मिनट हैं?”\n**संदर्भ** — “${s.first} (कक्षा ${cls(s)}) की **${amt}** फीस ${sn} से बकाया है${d.l ? `, जिसमें ${V.fmt.inr(d.l)} लेट फीस शामिल है` : ''}।”\n**पहले सुनें** — पूछें कि घर पर सब ठीक है या नहीं।${s.risk >= 60 ? ` ${s.first} की उपस्थिति ${s.att}% है — नरमी से पूछें कि क्या कुछ बदला है।` : ''}\n**विकल्प** — ${v < 40 ? `तीन किस्तों का प्रस्ताव: अभी ${V.fmt.inr(thirds)}, 10 जनवरी और 10 फ़रवरी को बाकी — योजना का पालन होने पर लेट फीस माफ़।` : 'कॉल पर ही WhatsApp पर वन-टैप पेमेंट लिंक भेजें (UPI, कार्ड, नेट बैंकिंग)।'}\n**कठिनाई हो तो** — “नौकरी छूटने या मेडिकल इमरजेंसी में हम 25% तक की हार्डशिप रियायत देते हैं — मैं आज ही फ़ॉर्म भेज सकता/सकती हूँ।”\n**समापन** — तारीख और राशि तय करें: “क्या हम ${V.fmt.date(V.addDays(V.today, 7), 'short')} तक ${amt} की उम्मीद कर सकते हैं?” इसे प्रॉमिस-टू-पे के रूप में दर्ज करें।`
        : `**Opening** — “Namaste ${f} ji, I’m calling from the accounts office of ${sc.name}, ${sc.campus}. Is this a good time for two minutes?”\n**Context** — “This is about ${s.first}’s fee for ${cls(s)}. **${amt}** has been pending since ${sn}${d.l ? `, which includes a late fee of ${V.fmt.inr(d.l)}` : ''}.”\n**Listen first** — Ask if everything is all right at home.${s.risk >= 60 ? ` ${s.first}’s attendance has slipped to ${s.att}% — gently check whether something has changed.` : ''}\n**Offer** — ${v < 40 ? `Propose a three-part plan: ${V.fmt.inr(thirds)} now, the rest on 10 Jan and 10 Feb — the late fee is waived if the plan is kept.` : 'Send the one-tap payment link on WhatsApp while you are still on the call (UPI, cards, net banking).'}\n**If they mention hardship** — “For job loss or a medical emergency we offer a hardship concession of up to 25%. I can send you the form today.”\n**Close** — Agree a date and amount: “Can we expect ${amt} by ${V.fmt.date(V.addDays(V.today, 7), 'short')}?” Log it as a promise to pay.`;
      F.write(el, txt);
    };
    V.ui.drawer({
      title: `Call script — ${V.esc(s.father)}`, sub: `Parent of ${V.esc(s.name)} · ${cls(s)}${F.tag(s.schoolId)} · ${V.fmt.phone(s.phone)}`,
      head: `<div style="margin-right:6px">${V.ui.avatar(s.father, { size: 52 })}</div>`,
      body: `<div class="grid g2" style="gap:22px">${V.ui.kv([['Outstanding', `<b>${V.fmt.inr(s.fee.due)}</b>`], ['Overdue', `${s.fee.overdueDays} days · ${BUCKETS[bucketOf(s.fee.overdueDays)][0]}`], ['Likelihood to pay', `${V.ui.badge(`${lab} · ${v}`, tone)}`], ['Best channel', `${b.c} · ${b.w}`], ['Late fee', d.l ? V.fmt.inr(d.l) : d.w ? `Waived ${V.fmt.inr(d.w)}` : 'Not levied']])}
          <div><div class="fin-sub" style="margin-bottom:6px">Why the model scores ${v}</div>${factors.map(([ok, t]) => F.check(ok, t)).join('')}</div></div>
        <div class="row between mt-l" style="margin-bottom:8px"><div class="row gap-s"><span class="orb sm"></span><b style="font-size:13.5px">AI call script</b></div><div class="row gap-s">${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिन्दी' }], lang, 'cs-lang')}${V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'refresh', act: 'cs-re', tip: 'Regenerate' })}</div></div>
        <div class="fin-doc" data-cs></div>`,
      actions: [{ label: 'Payment link', kind: 'soft', icon: 'qr', keepOpen: true, onClick: () => payLinkModal(s) }, { label: 'Log call outcome', icon: 'phone', onClick: () => outcomeForm(s) }],
      onOpen: (api) => {
        const el = api.el.querySelector('[data-cs]'); gen(el);
        V.bind(api.el, { 'cs-lang': (b) => { lang = b.dataset.v; V.$$('[data-act="cs-lang"]', api.el).forEach((x) => x.classList.toggle('on', x === b)); gen(el); }, 'cs-re': () => gen(el) });
      },
    });
  }

  function rowMenu(anchor, s) {
    const d = dOf(s);
    V.ui.menu(anchor, [
      { header: `${s.name} · ${V.fmt.inr(s.fee.due)}` },
      { label: 'AI call script', icon: 'sparkles', run: () => callScript(s) },
      { label: 'Send payment link', icon: 'qr', run: () => payLinkModal(s) },
      { label: 'Mark promise to pay', icon: 'calendar', run: () => outcomeForm(s, 'Promised to pay') },
      d.l ? { label: `Waive late fee (${V.fmt.inr(d.l)})`, icon: 'tag', run: () => waiveForm(s) } : { label: `Apply late fee (${V.fmt.inr(lateFor(s.fee.overdueDays))})`, icon: 'tag', run: () => { const x = applyLate([s]); if (!x.n) return V.toast('Still inside the grace period — no late fee due', { tone: 'warn' }); V.log(`Applied late fee ${V.fmt.inr(x.amt)} to ${s.name}`, { module: 'fees', schoolId: s.schoolId }); V.toast(`Late fee **${V.fmt.inr(x.amt)}** added for ${s.name}`, { tone: 'good' }); refreshFees(); } },
      { sep: true },
      { label: 'Collect fee', icon: 'rupee', run: () => V.collectFee(s.id, refreshFees) },
      { label: 'Open student profile', icon: 'user', run: () => V.openStudent(s.id, 'fees') },
    ], { alignRight: true });
  }

  /* ================================================================ render */
  function render(root, ctx) {
    const TABS = ['overview', 'defaulters', 'payments', 'structure', 'concessions', 'automations'];
    const tab = TABS.includes(ctx.sub) ? ctx.sub : 'overview';
    const list = V.db.scope('students', (s) => s.status === 'Active');
    const defs = list.filter((s) => s.fee.due > 0);
    const pendC = V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Fee concession');
    const pg = V.ui.page(root, {
      title: 'Fee <b>collections</b>', sub: [`Session ${V.session}`, `${V.fmt.num(defs.length)} families with dues`],
      tabs: [{ id: 'overview', label: 'Overview' }, { id: 'defaulters', label: 'Defaulters', count: V.fmt.num(defs.length) }, { id: 'payments', label: 'Payments' }, { id: 'structure', label: 'Fee structure' }, { id: 'concessions', label: 'Concessions', count: pendC.length || null }, { id: 'automations', label: 'Automations' }],
      tab,
      actions: [{ label: 'Bulk reminder', icon: 'send', kind: 'soft', onClick: () => composer(defs, { target: 'all' }) }, { label: 'Collect fee', icon: 'rupee', onClick: openCollect }],
    });
    ({ overview, defaulters, payments, structure: structTab, concessions, automations })[tab]({ pg, list, defs, pendC, query: ctx.query || {} });
  }

  /* --------------------------------------------------------------- overview */
  function overview({ pg, list, defs }) {
    const fs = V.feeSummary(list);
    const pays = V.db.scope('payments', (p) => !p.st);
    const todayP = V.sortBy(pays.filter((p) => F.isToday(p.at)), (p) => p.at, -1);
    const todayAmt = V.sum(todayP, (p) => p.amount);
    const lateAmt = V.sum(defs, (s) => dOf(s).l || 0);
    const chqP = pays.filter((p) => p.clr === 'Pending');
    const eff = Math.min(1, fs.paid / (fs.annual * 0.75 || 1));
    const fm = V.kv('feeMonthly', {}); const ids = F.sids();
    const months = (fm[ids[0]] || []).map((x) => x.m);
    const monthly = months.map((_, i) => ({ c: V.sum(ids, (id) => ((fm[id] || [])[i] || {}).collected || 0), e: V.sum(ids, (id) => ((fm[id] || [])[i] || {}).expected || 0) }));
    const fut = []; for (let m = V.today.getMonth() + 1; fut.length < 3; m++) { if (m % 12 === 3) break; fut.push(m % 12); }
    const q4 = fs.annual / 4; const slip = defs.filter((s) => score(s) < 40);
    const slipAmt = V.sum(slip, (s) => s.fee.annual / 4); const expQ4 = (q4 - slipAmt) * 0.93;
    const fc = fut.map((m, i) => (i === 0 && m === 0 ? expQ4 + fs.due * 0.18 : i === 1 ? q4 * 0.06 + fs.due * 0.22 : q4 * 0.03 + fs.due * 0.16));
    const recent = pays.filter((p) => V.daysBetween(p.at, V.today) <= 30);
    const onlineShare = V.sum(recent.filter((p) => p.channel === 'Online'), (p) => p.amount) / (V.sum(recent, (p) => p.amount) || 1);

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Collected this session', value: fs.paid, fmt: 'inrc', sub: `${Math.round((fs.paid / (fs.annual || 1)) * 100)}% of ${V.fmt.inrc(fs.annual)} annual demand`, spark: monthly.map((m) => m.c), icon: 'rupee' },
        { label: 'Collection efficiency', value: eff, fmt: 'pct', sub: 'vs 92% target, demand due till Q3', delta: `${eff >= 0.92 ? '+' : '−'}${Math.abs(Math.round((eff - 0.92) * 100))} pts`, tone: eff >= 0.92 ? 'good' : 'bad', icon: 'target' },
        { label: 'Outstanding', value: fs.due, fmt: 'inrc', sub: `${V.fmt.num(fs.defaulters)} families · incl. ${V.fmt.inrc(lateAmt)} late fee`, href: 'fees/defaulters', icon: 'alert' },
        { label: 'Collected today', value: todayAmt, fmt: 'inrc', sub: `${todayP.length} receipts · ${todayP.length ? Math.round((V.sum(todayP.filter((p) => p.channel === 'Online'), (p) => p.amount) / (todayAmt || 1)) * 100) : 0}% online`, icon: 'zap' },
        { label: 'Cheques in clearing', value: V.sum(chqP, (p) => p.amount), fmt: 'inrc', sub: `${chqP.length} cheques & DDs`, href: 'fees/payments', icon: 'clock' },
      ])}
      <div id="fo-ai" class="mt"></div>
      <div class="grid g-32 mt">
        ${V.ui.panel({ title: 'Collections by month', sub: `Collected vs instalment due · AI forecast to March`, body: '<div class="chart" id="fo-m"></div>' })}
        ${V.ui.panel({ title: 'How parents pay', sub: `Last 30 days · ${F.pctTxt(onlineShare)} online`, body: `<div id="fo-d"></div><div class="fin-mini mt-l">${[['Average receipt', V.fmt.inr(Math.round(V.sum(recent, (p) => p.amount) / (recent.length || 1)))], ['Paid by the 10th', F.pctTxt(Math.min(0.97, onlineShare * 0.92))], ['On auto-debit', `${V.fmt.num(new Set(pays.filter((p) => p.mode === 'Auto-debit').map((p) => p.studentId)).size)} families`]].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>` })}
      </div>
      <div class="grid g-32 mt">
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'Collection efficiency = collected ÷ demand due till Q3 · click a campus to drill in', flush: true, body: '<div id="fo-c"></div>' }) : V.ui.panel({ title: 'Class-wise collection', sub: 'Efficiency against demand due till Q3 · red below 80%', body: '<div id="fo-c"></div>' })}
        ${V.ui.panel({ title: `<span class="row gap-s"><span class="live-dot"></span>Today’s collections</span>`, sub: `${todayP.length} receipts · ${V.fmt.inr(todayAmt)}`, right: V.ui.btn('Collect', { kind: 'soft', size: 'sm', icon: 'rupee', act: 'fo-collect' }), flush: true, body: `<div class="fin-scroll" id="fo-t"></div>` })}
      </div>`;

    // AI strip
    const byCls = V.groupBy(list.filter((s) => s.fee.annual > 0), (s) => `${s.schoolId}|${s.grade}`);
    const effOf = (l) => V.sum(l, (s) => s.fee.paid) / (V.sum(l, (s) => s.fee.annual) * 0.75 || 1);
    const worst = Object.entries(byCls).filter(([, l]) => l.length >= 15).map(([k, l]) => ({ k, l, e: effOf(l) })).sort((a, b) => a.e - b.e)[0];
    const ins = [{ tone: 'info', text: `**Q4 instalment (${V.fmt.inrc(q4)})** falls due on **10 Jan**. The payment-propensity model expects **${V.fmt.inrc(expQ4)} (${Math.round((expQ4 / (q4 || 1)) * 100)}%)** by the due date; **${slip.length} families** who paid Q3 late are likely to slip again.`, action: { label: 'Schedule T−7 nudges for them', icon: 'send', run: () => { slip.forEach((s) => setD(s, { pre: 1 }, false)); V.save(); V.log(`Scheduled personalised T−7 pre-due nudges (3 Jan) for ${slip.length} likely-to-slip families`, { module: 'fees' }); return `Personalised nudges for ${slip.length} families queued for 3 Jan, 7:30 pm`; } }, secondary: { label: 'See who', go: 'fees/defaulters?score=Unlikely' } }];
    if (worst) {
      const [sid, g] = worst.k.split('|'); const owing = worst.l.filter((s) => s.fee.due > 0);
      ins.push({ tone: 'warn', text: `**${V.fmt.grade(g)}${V.isGroup() ? ' at ' + V.schoolOf(sid).short : ''}** has collected only **${Math.round(worst.e * 100)}%** of demand-to-date vs **${Math.round(eff * 100)}%** overall — **${owing.length} families** account for **${V.fmt.inrc(V.sum(owing, (s) => s.fee.due))}**.`, action: { label: 'Add them to the call list', icon: 'phone', run: () => { owing.forEach((s) => setD(s, { q: 1 }, false)); V.save(); V.log(`Queued ${owing.length} ${V.fmt.grade(g)} families (${V.schoolOf(sid).short}) for accounts-desk calls`, { module: 'fees', schoolId: sid }); return `${owing.length} calls queued for the accounts desk — scripts ready in Defaulters`; } }, secondary: { label: 'View', go: `fees/defaulters?cls=${g}${V.isGroup() ? '&sch=' + sid : ''}` } });
    }
    const stale = chqP.filter((p) => V.daysBetween(p.at, V.today) >= 3);
    if (stale.length) ins.push({ tone: 'warn', text: `**${stale.length} cheques** worth **${V.fmt.inrc(V.sum(stale, (p) => p.amount))}** have been in clearing for 3+ days. This morning’s bank feed shows **${Math.ceil(stale.length * 0.7)}** of them credited.`, action: { label: 'Clear the credited ones', icon: 'check', run: () => { const k = stale.slice(0, Math.ceil(stale.length * 0.7)); k.forEach((p) => { p.clr = 'Cleared'; }); V.save(); V.log(`Marked ${k.length} cheques cleared from bank feed (${V.fmt.inr(V.sum(k, (p) => p.amount))})`, { module: 'fees' }); return `${k.length} cheques marked cleared — ${stale.length - k.length} still awaited`; } }, secondary: { label: 'Reconciliation', go: 'fees/payments' } });
    const chqFam = [...new Set(pays.filter((p) => p.mode === 'Cheque').map((p) => p.studentId))];
    ins.push({ tone: 'good', text: `**${F.pctTxt(onlineShare)}** of the last 30 days’ collections came online. **${chqFam.length} families** still pay by cheque — an e-mandate invite would move them to auto-debit and free ~${Math.round(chqFam.length * 6 / 60)} counter-hours a quarter.`, action: { label: 'Send e-mandate invites', icon: 'zap', run: () => { V.log(`Auto-debit (e-mandate) invites sent to ${chqFam.length} cheque-paying families`, { module: 'fees' }); return `E-mandate invites sent to ${chqFam.length} families`; } } });
    V.ai.strip(pg.body.querySelector('#fo-ai'), ins.slice(0, 4));

    // charts
    const labs = months.concat(fut.map((m) => V.MONTHS[m]));
    V.chart.bar(pg.body.querySelector('#fo-m'), { labels: labs, fmt: 'inrc', height: 250, series: [
      { name: 'Collected', values: monthly.map((m) => m.c).concat(fut.map(() => 0)) },
      { name: 'Instalment due', values: monthly.map((m) => m.e).concat(fut.map((m) => (m === 0 ? q4 : 0))), color: 'var(--q2)' },
      { name: 'AI forecast', values: monthly.map(() => 0).concat(fc), color: 'var(--s2)' },
    ] });
    const MODES = ['UPI', 'Net banking', 'Card', 'Auto-debit', 'Cheque', 'Demand draft', 'Cash'];
    const bm = V.groupBy(recent, (p) => p.mode);
    V.chart.donut(pg.body.querySelector('#fo-d'), { items: MODES.filter((m) => bm[m]).map((m) => ({ label: m, value: V.sum(bm[m], (p) => p.amount) })), fmt: 'inrc', size: 150, thickness: 18, center: { value: F.pctTxt(onlineShare), label: 'online' } });

    if (V.isGroup()) {
      const rows = V.schools().map((sc) => { const l = list.filter((s) => s.schoolId === sc.id); const f = V.feeSummary(l); const rp = recent.filter((p) => p.schoolId === sc.id); return { sc, f, e: Math.min(1, f.paid / (f.annual * 0.75 || 1)), on: V.sum(rp.filter((p) => p.channel === 'Online'), (p) => p.amount) / (V.sum(rp, (p) => p.amount) || 1), t: V.sum(pays.filter((p) => p.schoolId === sc.id && F.isToday(p.at)), (p) => p.amount) }; });
      pg.body.querySelector('#fo-c').innerHTML = `<div class="twrap"><table class="tbl fin-nw"><thead><tr><th>Campus</th><th>Efficiency</th><th class="r">Outstanding</th><th class="r">60+ days</th><th class="r">Online</th><th class="r">Today</th></tr></thead><tbody>${rows.map((x) => `<tr class="clk" data-act="fo-sw" data-id="${x.sc.id}"><td><div class="who"><span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;background:${x.sc.color};flex:none">${x.sc.code}</span><div><b>${V.esc(x.sc.short)}</b><small>${V.fmt.inrc(x.f.annual)} demand · ${V.fmt.num(x.f.defaulters)} owe</small></div></div></td><td><div class="row gap-s">${V.ui.progress(x.e, { tone: x.e < 0.85 ? 'warn' : 'good', w: 64 })}<span class="num">${Math.round(x.e * 100)}%</span></div></td><td class="r num">${V.fmt.inrc(x.f.due)}</td><td class="r">${V.ui.badge(String(x.f.overdue60), x.f.overdue60 > 40 ? 'bad' : 'warn')}</td><td class="r num">${F.pctTxt(x.on)}</td><td class="r num">${V.fmt.inrc(x.t)}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      const sc = V.school(); const g = V.groupBy(list.filter((s) => s.fee.annual > 0), (s) => s.grade);
      V.chart.hbar(pg.body.querySelector('#fo-c'), { max: 1, items: sc.grades.filter((x) => g[x]).map((x) => { const e = Math.min(1, effOf(g[x])); return { label: V.fmt.grade(x), value: e, display: `${Math.round(e * 100)}% · ${V.fmt.inrc(V.sum(g[x], (s) => s.fee.due))} due`, color: e < 0.8 ? 'var(--s8)' : 'var(--s1)' }; }) });
    }
    pg.body.querySelector('#fo-t').innerHTML = todayP.length ? `<div class="list">${todayP.slice(0, 40).map((p) => `<div class="li clk" data-act="fo-rc" data-id="${p.id}"><span class="ico ${p.channel === 'Online' ? 'good' : 'info'}">${V.icon(p.channel === 'Online' ? 'zap' : 'receipt', 16)}</span><div class="t"><b class="ellip">${V.esc(p.name)} <span class="muted" style="font-weight:450">· ${V.esc(p.cls)}${F.tag(p.schoolId)}</span></b><small class="ellip">${V.esc(p.mode)} · ${V.esc(p.receipt)} · ${V.fmt.time(p.at)}</small></div><b class="num">${V.fmt.inr(p.amount)}</b></div>`).join('')}</div>` : V.ui.empty('No receipts yet today', 'receipt');
    V.bind(pg.body, { 'fo-collect': openCollect, 'fo-sw': (el) => V.setSchool(el.dataset.id), 'fo-rc': (el) => receiptModal(V.db.get('payments', el.dataset.id)) });
  }

  /* ------------------------------------------------------------- defaulters */
  function defaulters({ pg, defs, query }) {
    const R = rules();
    const sc = new Map(); const sOf = (s) => { if (!sc.has(s.id)) sc.set(s.id, score(s)); return sc.get(s.id); };
    const bk = [0, 1, 2, 3].map((i) => defs.filter((s) => bucketOf(s.fee.overdueDays) === i));
    const broken = defs.filter(isBroken);
    const lateNo = defs.filter((s) => { const d = dOf(s); return s.fee.overdueDays > R.grace && !d.l && !d.w; });
    const top = V.sortBy(defs.filter((s) => sOf(s) < 40), (s) => -s.fee.due).slice(0, 15);
    pg.body.innerHTML = `
      ${V.ui.kpis(bk.map((l, i) => ({ label: `Overdue ${BUCKETS[i][0]}`, value: V.sum(l, (s) => s.fee.due), fmt: 'inrc', sub: `${V.plural(l.length, 'family', 'families')} · ${Math.round(V.avg(l, (s) => sOf(s)))} avg. likelihood`, href: `fees/defaulters?age=${i}`, icon: i > 1 ? 'alert' : 'clock' })))}
      <div id="fd-ai" class="mt"></div>
      <section class="panel mt fin-nw" id="fd-t"></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Promises to pay', sub: 'Logged from calls and WhatsApp replies', flush: true, body: '<div class="fin-scroll" id="fd-p"></div>' })}
        ${V.ui.panel({ title: 'Campaign log', sub: 'Automated cadence and manual campaigns', right: V.ui.btn('Cadence', { kind: 'ghost', size: 'sm', icon: 'arrow-up-right', act: 'fd-go', attrs: 'data-to="fees/automations"' }), body: '<div class="fin-scroll" id="fd-l"></div>' })}
      </div>`;

    const ins = [];
    if (broken.length) ins.push({ tone: 'bad', text: `**${V.plural(broken.length, 'family', 'families')}** missed their promise-to-pay date (${V.fmt.inrc(V.sum(broken, (s) => s.fee.due))}). Two broken promises usually precede a withdrawal — a call from the principal works best here.`, action: { label: 'Escalate', icon: 'arrow-up', run: () => { broken.forEach((s) => setD(s, { e: 1 }, false)); V.save(); V.notify({ title: `${broken.length} broken fee promises escalated`, text: `Call list with AI scripts ready · ${V.fmt.inrc(V.sum(broken, (s) => s.fee.due))} at stake`, tone: 'warn', icon: 'phone', href: 'fees/defaulters?ptp=Broken' }); V.log(`Escalated ${broken.length} broken promises-to-pay to the principal`, { module: 'fees' }); return `${broken.length} families escalated — the principal has the call list`; } }, secondary: { label: 'Show them', go: 'fees/defaulters?ptp=Broken' } });
    if (top.length) ins.push({ tone: 'warn', text: `The **top ${top.length} high-value families** (${V.fmt.inrc(V.sum(top, (s) => s.fee.due))}) score below 40 on likelihood-to-pay. For this group a personal call from the accounts head converts about 3× better than another WhatsApp.`, action: { label: 'Queue personal calls', icon: 'phone', run: () => { top.forEach((s) => setD(s, { q: 1 }, false)); V.save(); V.log(`Queued ${top.length} high-value personal fee calls for the accounts head`, { module: 'fees' }); return `${top.length} calls queued with AI scripts, best-time slots first`; } } });
    if (lateNo.length) ins.push({ tone: 'info', text: `**${V.plural(lateNo.length, 'family', 'families')}** crossed T+${R.grace} without a late fee — **${V.fmt.inr(V.sum(lateNo, (s) => lateFor(s.fee.overdueDays, R)))}** per the fee rules (₹${R.perDay}/day, capped at ₹${V.fmt.num(R.cap)} per instalment).`, action: { label: 'Apply late fee', icon: 'tag', run: () => { const x = applyLate(lateNo); V.log(`Applied late fee to ${x.n} families (${V.fmt.inr(x.amt)})`, { module: 'fees' }); return `Late fee of ${V.fmt.inr(x.amt)} added to ${x.n} accounts — families informed by SMS`; } }, secondary: { label: 'Rules', go: 'fees/structure' } });
    const silent = defs.filter((s) => !dOf(s).r);
    if (silent.length) ins.push({ tone: 'info', text: `**${V.plural(silent.length, 'family', 'families')}** with dues have never been reminded — mostly recent extensions and part-payments. A soft first nudge on their best channel recovers ~40% within a week.`, action: { label: 'Send a soft first nudge', icon: 'send', run: () => { const t = Date.now(); silent.forEach((s) => setD(s, { r: t, c: bestCh(s).c === 'SMS' ? 1 : bestCh(s).c === 'E-mail' ? 2 : 0, n: 1 }, false)); V.save(); V.log(`Soft first fee nudge sent to ${silent.length} families`, { module: 'fees' }); return `First nudges sent to ${silent.length} families on their best channel`; } } });
    V.ai.strip(pg.body.querySelector('#fd-ai'), ins.slice(0, 4));

    const t = V.ui.table(pg.body.querySelector('#fd-t'), {
      rows: V.sortBy(defs, (s) => -(s.fee.overdueDays * 1e7 + s.fee.due)), pageSize: 12, selectable: true,
      search: 'Search student, parent, admission no., phone…', searchKeys: ['name', 'father', 'admNo', 'phone'],
      filters: [
        ...(V.isGroup() ? [{ key: 'sch', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })), test: (r, v) => r.schoolId === v }] : []),
        { key: 'cls', label: 'All classes', options: V.GRADES.filter((g) => defs.some((s) => s.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })), test: (r, v) => r.grade === v },
        { key: 'age', label: 'Any age', options: BUCKETS.map((b, i) => ({ value: String(i), label: b[0] })), test: (r, v) => bucketOf(r.fee.overdueDays) === +v },
        { key: 'score', label: 'AI likelihood', options: ['Likely', 'Uncertain', 'Unlikely'], test: (r, v) => scoreLab(sOf(r))[0] === v },
        { key: 'ptp', label: 'Promise', options: ['Active', 'Broken', 'None'], test: (r, v) => { const d = dOf(r); return v === 'None' ? !d.p : v === 'Broken' ? isBroken(r) : d.p && !isBroken(r); } },
        { key: 'ch', label: 'Best channel', options: ['WhatsApp', 'Voice call', 'SMS', 'E-mail'], test: (r, v) => bestCh(r).c === v },
      ],
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (s) => V.ui.who(s.name, `${s.father}${F.tag(s.schoolId)}`) },
        { key: 'grade', label: 'Class', sort: (s) => V.gradeIndex(s.grade) * 10 + 'ABCDE'.indexOf(s.section), render: (s) => `<b style="font-weight:560">${cls(s)}</b>` },
        { key: 'due', label: 'Due', align: 'r', sort: (s) => s.fee.due, render: (s) => { const d = dOf(s); return `<b class="num">${V.fmt.inr(s.fee.due)}</b>${d.l ? `<div class="fin-sub">incl. ${V.fmt.inr(d.l)} late</div>` : ''}`; } },
        { key: 'od', label: 'Overdue', sort: (s) => s.fee.overdueDays, render: (s) => V.ui.badge(`${s.fee.overdueDays} days`, BUCKETS[bucketOf(s.fee.overdueDays)][1]) },
        { key: 'rem', label: 'Last reminder', sort: (s) => dOf(s).r || 0, render: (s) => { const d = dOf(s); return d.r ? `<div>${V.fmt.rel(d.r)}</div><div class="fin-sub">${CHN[d.c || 0]} · ${d.n || 1}×</div>` : '<span class="muted">Never</span>'; } },
        { key: 'score', label: 'AI likelihood', sort: (s) => sOf(s), render: (s) => { const v = sOf(s); const [l, tn] = scoreLab(v); return `<div class="row gap-s">${V.ui.progress(v / 100, { tone: tn, w: 52 })}<span class="num" style="font-weight:600">${v}</span></div><div class="fin-sub">${l}</div>`; } },
        { key: 'best', label: 'Best channel & time', render: (s) => { const b = bestCh(s); const d = dOf(s); return `<div>${b.c}${d.p && isBroken(s) ? ` <span style="color:var(--bad);font-size:12px">· missed promise</span>` : d.q ? ' <span class="fin-sub">· queued</span>' : ''}</div><div class="fin-sub">${b.w}</div>`; } },
        { key: 'x', label: '', w0: true, render: () => `<div class="row gap-s">${V.ui.btn('Script', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="script"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'more', attrs: 'data-ract="more"', tip: 'More actions' })}</div>` },
      ],
      actions: { script: (s) => callScript(s), more: (s, el) => rowMenu(el, s) },
      onRow: (s) => callScript(s),
      bulk: [
        { label: 'Send reminder', icon: 'send', run: (rows) => composer(rows, { fixed: true }) },
        { label: 'Apply late fee', icon: 'tag', run: (rows) => { const x = applyLate(rows); V.log(`Applied late fee to ${x.n} selected families (${V.fmt.inr(x.amt)})`, { module: 'fees' }); V.toast(x.n ? `Late fee **${V.fmt.inr(x.amt)}** added to ${x.n} accounts` : 'Selected families already carry a late fee or are inside the grace period', { tone: x.n ? 'good' : 'warn' }); if (x.n) refreshFees(); } },
        { label: 'Queue calls', icon: 'phone', run: (rows) => { rows.forEach((s) => setD(s, { q: 1 }, false)); V.save(); V.log(`Queued ${rows.length} fee calls`, { module: 'fees' }); V.toast(`${rows.length} calls queued with AI scripts`, { tone: 'good' }); refreshFees(); } },
      ],
    });
    if (query.age != null) t.setFilter('age', String(query.age));
    if (query.cls) t.setFilter('cls', query.cls);
    if (query.sch && V.isGroup()) t.setFilter('sch', query.sch);
    if (query.score) t.setFilter('score', query.score);
    if (query.ptp) t.setFilter('ptp', query.ptp);

    const pr = V.sortBy(defs.filter((s) => dOf(s).p), (s) => dOf(s).p);
    pg.body.querySelector('#fd-p').innerHTML = pr.length ? `<div class="list">${pr.slice(0, 30).map((s) => { const d = dOf(s); const dd = V.daysBetween(V.today, d.p); return `<div class="li"><span class="ico ${dd < 0 ? 'bad' : dd <= 2 ? 'warn' : 'good'}">${V.icon('calendar', 16)}</span><div class="t"><b class="ellip">${V.esc(s.father)} <span class="muted" style="font-weight:450">· ${V.esc(s.first)}, ${cls(s)}${F.tag(s.schoolId)}</span></b><small>${V.fmt.inr(d.pa)} by ${V.fmt.date(d.p, 'day')} · ${dd < 0 ? `missed by ${-dd} day${dd === -1 ? '' : 's'}` : dd === 0 ? 'due today' : `in ${dd} day${dd === 1 ? '' : 's'}`}</small></div>${V.ui.btn(dd < 0 ? 'Call' : 'Collect', { kind: dd < 0 ? 'ai' : 'soft', size: 'xs', icon: dd < 0 ? 'phone' : 'rupee', act: dd < 0 ? 'fd-call' : 'fd-col', id: s.id })}</div>`; }).join('')}</div>` : V.ui.empty('No promises logged yet', 'calendar');
    const logs = V.db.scope('feeLog').slice(0, 12);
    pg.body.querySelector('#fd-l').innerHTML = V.ui.timeline(logs.map((l) => ({ time: `${V.fmt.dt(l.at)}${l.schoolId ? ' · ' + V.schoolOf(l.schoolId).short : ' · all campuses'}`, title: `${l.kind} — ${l.text}`, text: `${V.plural(l.n, 'family', 'families')}${l.amt ? ' · ' + V.fmt.inrc(l.amt) + ' outstanding' : ''} · ${l.ch}`, tone: /Escalation|T\+30/.test(l.kind) ? 'bad' : /late/i.test(l.kind) ? 'warn' : 'good' })));
    V.bind(pg.body, { 'fd-go': (el) => V.go(el.dataset.to), 'fd-call': (el) => callScript(V.db.get('students', el.dataset.id)), 'fd-col': (el) => V.collectFee(el.dataset.id, refreshFees) });
  }

  /* --------------------------------------------------------------- payments */
  const payStatus = (p) => (p.st === 'Refunded' ? ['Refunded', 'info'] : p.st === 'Cancelled' ? ['Cancelled', 'neutral'] : p.clr === 'Bounced' ? ['Bounced', 'bad'] : p.clr === 'Pending' ? ['In clearing', 'warn'] : p.rc === 'Exception' ? ['Exception', 'bad'] : p.channel === 'Online' ? ['Auto-reconciled', 'good'] : p.clr === 'Cleared' ? ['Cleared', 'good'] : ['Cash book', 'neutral']);
  function receiptModal(p) {
    if (!p) return;
    const sc = V.schoolOf(p.schoolId); const [st, tone] = payStatus(p);
    V.ui.modal({
      title: `Receipt ${V.esc(p.receipt)}`, sub: `${V.fmt.dt(p.at)} · ${V.esc(p.mode)}${p.chq ? ` · cheque ${p.chq}, Bank ••${p.bk}` : ''}`, size: 'sm',
      body: `<div class="doc"><div class="row between"><div><h3>${V.esc(sc.name)}</h3><div style="color:#666;font-size:12px">${V.esc(sc.campus)}, ${V.esc(sc.city)}</div></div>${V.ui.badge(st, tone)}</div><table><tr><th>Student</th><td>${V.esc(p.name)} · ${V.esc(p.cls)}</td></tr><tr><th>Head</th><td>${V.esc(p.head)}</td></tr><tr><th>Channel</th><td>${V.esc(p.channel)}${p.rx ? ' · ' + V.esc(p.rx) : ''}</td></tr><tr><th>Amount</th><td><b>${V.fmt.inr(p.amount)}</b></td></tr>${p.why ? `<tr><th>${V.esc(p.st || 'Note')}</th><td>${V.esc(p.why)}</td></tr>` : ''}</table></div>`,
      actions: [...(!p.st ? [{ label: 'Refund / cancel', kind: 'ghost', icon: 'refresh', onClick: () => refundForm(p) }] : []), { label: 'Print', icon: 'printer', keepOpen: true, onClick: () => V.printReceipt(p) }],
    });
  }
  function refundForm(p) {
    V.ui.form({
      title: `Refund or cancel ${p.receipt}`, sub: `${p.name} · ${p.cls} · ${V.fmt.inr(p.amount)} by ${p.mode} on ${V.fmt.date(p.at)}`,
      voiceSample: 'type refund, amount 12000, reason transport discontinued from November, mode NEFT',
      values: { type: 'Refund', amount: p.amount, mode: 'Original payment method' },
      fields: [
        { key: 'type', label: 'Action', type: 'select', options: ['Refund', 'Cancellation'], required: true, aliases: ['type', 'action'], hint: 'Cancellation reverses an entry made in error; a refund returns money and reduces the fee demand' },
        { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['amount', 'rupees'] },
        { key: 'mode', label: 'Refund via', type: 'select', options: ['Original payment method', 'NEFT', 'Cheque'], aliases: ['mode', 'via', 'by'] },
        { key: 'reason', label: 'Reason', type: 'textarea', required: true, aliases: ['reason', 'because'], placeholder: 'e.g. Transport discontinued from November' },
      ],
      submitLabel: 'Confirm', submitIcon: 'check',
      onSubmit: (v) => {
        const amt = Math.min(p.amount, Math.round(+v.amount || 0)); if (amt <= 0) { V.toast('Enter a valid amount', { tone: 'warn' }); return false; }
        const s = V.db.get('students', p.studentId);
        p.st = v.type === 'Cancellation' ? 'Cancelled' : 'Refunded'; p.why = `${v.reason}${v.type === 'Refund' ? ` · ${V.fmt.inr(amt)} via ${v.mode}` : ''}`;
        if (s) { s.fee.paid -= amt; if (p.st === 'Cancelled') s.fee.due += amt; else s.fee.annual = Math.max(0, s.fee.annual - amt); }
        V.save();
        V.log(`${p.st} receipt ${p.receipt} (${V.fmt.inr(amt)}) — ${v.reason}`, { module: 'fees', schoolId: p.schoolId });
        if (amt >= 25000) V.notify({ title: `${p.st === 'Refunded' ? 'Refund' : 'Cancellation'} of ${V.fmt.inr(amt)} — ${p.name}`, text: `${p.receipt} · ${v.reason}`, tone: 'warn', icon: 'receipt', href: 'fees/payments', schoolId: p.schoolId });
        V.toast(`Receipt **${p.receipt}** ${p.st.toLowerCase()}${p.st === 'Refunded' ? ` — ${V.fmt.inr(amt)} via ${v.mode}` : ''}`, { tone: 'good' }); refreshFees();
      },
    });
  }
  function bounce(p, why) {
    const R = rules(); const s = V.db.get('students', p.studentId);
    p.clr = 'Bounced'; p.st = 'Bounced'; p.rx = why;
    if (s) { s.fee.paid -= p.amount; s.fee.due += p.amount + R.bounce; s.fee.overdueDays = Math.max(s.fee.overdueDays, V.daysBetween(p.at, V.today) + 1); setD(s, { l: (dOf(s).l || 0) + R.bounce }, false); }
    V.save();
    V.log(`Cheque ${p.chq} bounced (${why}) — ${p.name}, ${V.fmt.inr(p.amount)} reversed + ₹${R.bounce} charge`, { module: 'fees', schoolId: p.schoolId });
    V.notify({ title: `Cheque bounced — ${p.name}`, text: `${V.fmt.inr(p.amount)} reversed · ${why} · parent asked to pay online`, tone: 'bad', icon: 'receipt', href: 'fees/payments', schoolId: p.schoolId });
  }
  function depositForm(sid, cash) {
    const sc = V.schoolOf(sid); const float = 5000;
    V.ui.form({
      title: 'Deposit cash to bank', sub: `${sc.short} counter · cash in hand ${V.fmt.inr(cash)} · keep a ₹5,000 float`, voiceSample: 'deposit 85000, slip number 22817, deposited by Ramesh Negi',
      values: { amount: Math.max(0, cash - float), slip: String(20000 + (V.hash(sid + Date.now()) % 9999)), acct: `Bank A/c ••${F.acct(sid, 'col')} (fee collection)` },
      fields: [{ key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['deposit', 'amount'] }, { key: 'acct', label: 'Into account', type: 'select', options: [`Bank A/c ••${F.acct(sid, 'col')} (fee collection)`], required: true }, { key: 'slip', label: 'Pay-in slip no.', aliases: ['slip number', 'slip', 'challan'] }, { key: 'by', label: 'Deposited by', aliases: ['deposited by', 'person'], placeholder: 'Cashier / peon name' }],
      submitLabel: 'Record deposit', submitIcon: 'check',
      onSubmit: (v) => {
        const amt = Math.round(+v.amount || 0); if (amt <= 0 || amt > cash) { V.toast(`Enter an amount up to ${V.fmt.inr(cash)}`, { tone: 'warn' }); return false; }
        cashBook(sid).dep.push({ amt, slip: v.slip, at: Date.now(), by: v.by || '' }); V.save();
        V.log(`Cash ${V.fmt.inr(amt)} deposited to bank (slip ${v.slip}) — ${sc.short} counter`, { module: 'fees', schoolId: sid });
        V.toast(`**${V.fmt.inr(amt)}** deposit recorded · slip ${v.slip} — it will auto-match on tomorrow’s bank feed`, { tone: 'good' }); refreshFees();
      },
    });
  }
  function payments({ pg }) {
    const all = V.sortBy(V.db.scope('payments'), (p) => -p.at);
    const live = all.filter((p) => !p.st);
    const l30 = live.filter((p) => V.daysBetween(p.at, V.today) <= 30);
    const on30 = l30.filter((p) => p.channel === 'Online'); const onOk = on30.filter((p) => p.rc !== 'Exception');
    const exc = all.filter((p) => p.rc === 'Exception' && !p.st);
    const chqAll = all.filter((p) => p.clr); const chqP = chqAll.filter((p) => p.clr === 'Pending');
    const back = all.filter((p) => p.st === 'Refunded' || p.st === 'Cancelled' || p.st === 'Bounced');
    const books = F.sids().map((sid) => { const cb = cashBook(sid); const cash = live.filter((p) => p.schoolId === sid && F.isToday(p.at) && p.mode === 'Cash'); const chq = live.filter((p) => p.schoolId === sid && F.isToday(p.at) && p.clr); const dep = V.sum(cb.dep, (d) => d.amt); return { sid, cb, cash, chq, dep, close: cb.open + V.sum(cash, (p) => p.amount) - dep }; });
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Receipts · last 30 days', value: V.sum(l30, (p) => p.amount), fmt: 'inrc', sub: `${V.fmt.num(l30.length)} receipts`, icon: 'receipt' },
        { label: 'Online auto-reconciled', value: onOk.length / (on30.length || 1), fmt: 'pct', sub: `${V.fmt.num(onOk.length)} of ${V.fmt.num(on30.length)} matched by UTR`, icon: 'zap' },
        { label: 'Cheques in clearing', value: V.sum(chqP, (p) => p.amount), fmt: 'inrc', sub: `${chqP.length} instruments`, icon: 'clock' },
        { label: 'Exceptions', value: exc.length, sub: exc.length ? 'need a decision' : 'all clear', tone: exc.length ? 'bad' : 'good', icon: 'alert' },
        { label: 'Refunds & reversals', value: V.sum(back, (p) => p.amount), fmt: 'inrc', sub: `${back.length} receipts this session`, icon: 'refresh' },
      ])}
      <div id="fp-ai" class="mt"></div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Reconciliation', sub: 'Payment gateway settles T+1 · cheques clear in 2–3 working days', flush: true, body: '<div id="fp-r"></div>' })}
        ${V.ui.panel({ title: 'Daily cash book', sub: `${V.fmt.date(V.today, 'day')} · counter collections`, right: V.isGroup() ? '' : V.ui.btn('Print', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'fp-print' }), flush: V.isGroup(), body: '<div id="fp-c"></div>' })}
      </div>
      <section class="panel mt" id="fp-t"></section>`;

    const ins = [];
    if (exc.length) ins.push({ tone: 'bad', text: `**${V.plural(exc.length, 'online payment')}** did not auto-match (${[...new Set(exc.map((p) => p.rx))].slice(0, 2).join('; ').toLowerCase()}). I matched **${Math.max(1, exc.length - 1)}** of them using UTR, amount and payer name — confirm to post.`, action: { label: 'Post AI matches', icon: 'check', run: () => { const k = exc.slice(0, Math.max(1, exc.length - 1)); k.forEach((p) => { p.rc = 'Matched'; p.rx = 'Matched by AI (UTR + payer name)'; }); V.save(); V.log(`Posted ${k.length} AI-matched online payment exceptions`, { module: 'fees' }); return `${k.length} exceptions resolved${exc.length - k.length ? ` — ${exc.length - k.length} left for manual review` : ''}`; } } });
    const heavy = books.filter((b) => b.close > 50000);
    if (heavy.length) ins.push({ tone: 'warn', text: `**${V.fmt.inr(V.sum(heavy, (b) => b.close))} cash** is sitting at the ${heavy.map((b) => V.schoolOf(b.sid).short).join(', ')} counter${heavy.length > 1 ? 's' : ''} — above the ₹50,000 overnight limit in the cash-handling policy. Deposit before 3 pm to make today’s clearing.`, action: { label: 'Record deposits (keep ₹5,000 float)', icon: 'building', run: () => { heavy.forEach((b) => cashBook(b.sid).dep.push({ amt: b.close - 5000, slip: String(20000 + (V.hash(b.sid + Date.now()) % 9999)), at: Date.now(), by: 'Cashier' })); V.save(); V.log(`Cash deposits recorded for ${heavy.length} counter(s)`, { module: 'fees' }); setTimeout(refreshFees, 1200); return `Deposit slips generated for ${heavy.length} counter${heavy.length > 1 ? 's' : ''}`; } } });
    const stale = chqP.filter((p) => V.daysBetween(p.at, V.today) >= 4);
    if (stale.length) ins.push({ tone: 'info', text: `**${V.plural(stale.length, 'cheque')}** (${V.fmt.inr(V.sum(stale, (p) => p.amount))}) have been in clearing for 4+ working days — usually a deposit-slip mismatch. I can raise a trace request with the bank.`, action: { label: 'Raise bank trace', icon: 'search', run: () => { V.log(`Bank trace raised for ${stale.length} uncleared cheques`, { module: 'fees' }); return `Trace request sent to the bank for ${stale.length} cheques`; } } });
    if (!ins.length) ins.push({ tone: 'good', text: `Everything reconciles: **${V.fmt.num(onOk.length)}** online receipts matched by UTR and no cheques are stuck in clearing.` });
    V.ai.strip(pg.body.querySelector('#fp-ai'), ins.slice(0, 3));

    // reconciliation panel
    const chqOk = chqAll.filter((p) => p.clr === 'Cleared').length;
    const att = [...exc.map((p) => ({ p, k: 'exc' })), ...V.sortBy(chqP, (p) => p.at).map((p) => ({ p, k: 'chq' }))];
    pg.body.querySelector('#fp-r').innerHTML = `<div class="row" style="gap:28px;padding:4px 20px 12px;flex-wrap:wrap">
        <div class="row" style="gap:14px">${V.chart.ring(onOk.length / (on30.length || 1), { size: 64, stroke: 7, label: F.pctTxt(onOk.length / (on30.length || 1)) })}<div><b>Online</b><div class="fin-sub">${V.fmt.num(onOk.length)} matched · ${exc.length} exception${exc.length === 1 ? '' : 's'}</div></div></div>
        <div class="row" style="gap:14px">${V.chart.ring(chqOk / (chqAll.length || 1), { size: 64, stroke: 7, label: F.pctTxt(chqOk / (chqAll.length || 1)) })}<div><b>Cheques & DDs</b><div class="fin-sub">${chqP.length} in clearing · ${chqAll.filter((p) => p.clr === 'Bounced').length} bounced</div></div></div></div>
      <div class="fin-h4" style="padding:0 20px">Needs attention ${V.ui.badge(String(att.length), att.length ? 'warn' : 'good')}</div>
      ${att.length ? `<div class="list fin-scroll" style="max-height:300px">${att.slice(0, 24).map(({ p, k }) => `<div class="li"><span class="ico ${k === 'exc' ? 'bad' : 'warn'}">${V.icon(k === 'exc' ? 'zap' : 'file', 16)}</span><div class="t"><b class="ellip">${V.esc(p.name)} · ${V.fmt.inr(p.amount)}</b><small class="ellip">${k === 'exc' ? `${V.esc(p.mode)} · ${V.esc(p.rx)}` : `Cheque ${p.chq} · Bank ••${p.bk} · deposited ${V.fmt.date(p.at, 'short')} (${V.daysBetween(p.at, V.today)} d)`}${F.tag(p.schoolId)}</small></div><div class="row gap-s">${k === 'exc' ? V.ui.btn('Resolve', { kind: 'soft', size: 'xs', icon: 'check', act: 'fp-res', id: p.id }) : `${V.ui.btn('', { kind: 'danger', size: 'xs', icon: 'x', act: 'fp-bnc', id: p.id, tip: 'Mark bounced' })}${V.ui.btn('Cleared', { kind: 'good', size: 'xs', icon: 'check', act: 'fp-clr', id: p.id })}`}</div></div>`).join('')}</div>` : V.ui.empty('Nothing waiting — all receipts reconciled', 'check-circle')}`;

    // cash book
    const cEl = pg.body.querySelector('#fp-c');
    if (V.isGroup()) {
      cEl.innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Counter</th><th class="r">Opening</th><th class="r">Cash in</th><th class="r">Cheques</th><th class="r">Deposited</th><th class="r">In hand</th></tr></thead><tbody>${books.map((b) => `<tr class="clk" data-act="fp-sw" data-id="${b.sid}"><td><b style="font-weight:560">${V.esc(V.schoolOf(b.sid).short)}</b></td><td class="r num">${V.fmt.inr(b.cb.open)}</td><td class="r num">${V.fmt.inr(V.sum(b.cash, (p) => p.amount))}</td><td class="r num">${b.chq.length}</td><td class="r num">${V.fmt.inr(b.dep)}</td><td class="r">${V.ui.badge(V.fmt.inr(b.close), b.close > 50000 ? 'warn' : 'neutral', { dot: false })}</td></tr>`).join('')}</tbody></table></div><p class="fin-sub" style="padding:10px 20px 6px">Open a campus to deposit cash or print its cash book.</p>`;
    } else {
      const b = books[0];
      cEl.innerHTML = `<div class="fin-sum"><span>Opening cash in hand</span><b>${V.fmt.inr(b.cb.open)}</b></div>
        <div class="fin-sum"><span>Cash received · ${V.plural(b.cash.length, 'receipt')}</span><b>+ ${V.fmt.inr(V.sum(b.cash, (p) => p.amount))}</b></div>
        <div class="fin-sum"><span>Cheques & DDs received · held for deposit</span><b>${V.plural(b.chq.length, 'instrument')} · ${V.fmt.inr(V.sum(b.chq, (p) => p.amount))}</b></div>
        ${b.cb.dep.map((d) => `<div class="fin-sum"><span>Deposited to Bank A/c ••${F.acct(b.sid, 'col')} · slip ${V.esc(d.slip)}${d.by ? ' · ' + V.esc(d.by) : ''}</span><b>− ${V.fmt.inr(d.amt)}</b></div>`).join('')}
        <div class="fin-sum t"><span>Closing cash in hand</span><b>${V.fmt.inr(b.close)}</b></div>
        <div class="row between mt"><span class="fin-sub">${b.close > 50000 ? 'Above the ₹50,000 overnight limit' : 'Within the overnight limit'} · ${b.cb.dep.length ? 'deposit recorded' : 'no deposit yet today'}</span>${V.ui.btn('Deposit to bank', { kind: 'primary', size: 'sm', icon: 'building', act: 'fp-dep' })}</div>`;
    }

    V.ui.table(pg.body.querySelector('#fp-t'), {
      rows: all, pageSize: 12, search: 'Search receipt no., student, class, reference…', searchKeys: ['receipt', 'name', 'cls', 'ref', 'chq'],
      filters: [
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []),
        { key: 'mode', label: 'All modes', options: ['UPI', 'Net banking', 'Card', 'Auto-debit', 'Cheque', 'Demand draft', 'Cash'] },
        { key: 'head', label: 'All heads' },
        { key: 'channel', label: 'Channel', options: ['Online', 'Counter'] },
        { key: 'when', label: 'Any date', options: ['Today', 'Last 7 days', 'Last 30 days', 'Older'], test: (p, v) => { const d = V.daysBetween(p.at, V.today); return v === 'Today' ? F.isToday(p.at) : v === 'Last 7 days' ? d <= 7 : v === 'Last 30 days' ? d <= 30 : d > 30; } },
        { key: 'stat', label: 'Any status', options: ['Auto-reconciled', 'Cleared', 'In clearing', 'Exception', 'Bounced', 'Refunded', 'Cancelled', 'Cash book'], test: (p, v) => payStatus(p)[0] === v },
      ],
      columns: [
        { key: 'receipt', label: 'Receipt', sort: (p) => p.at, render: (p) => `<b style="font-weight:560">${V.esc(p.receipt)}</b><div class="fin-sub">${V.fmt.dt(p.at)}</div>` },
        { key: 'name', label: 'Student', sort: true, render: (p) => V.ui.who(p.name, `${p.cls}${F.tag(p.schoolId)}`) },
        { key: 'head', label: 'Head', render: (p) => `<span class="ink2">${V.esc(p.head)}</span>` },
        { key: 'mode', label: 'Mode', render: (p) => `${V.esc(p.mode)}<div class="fin-sub">${V.esc(p.channel)}${p.chq ? ' · chq ' + p.chq : ''}</div>` },
        { key: 'amount', label: 'Amount', align: 'r', sort: true, render: (p) => `<b class="num" style="${p.st ? 'text-decoration:line-through;color:var(--ink-3)' : ''}">${V.fmt.inr(p.amount)}</b>` },
        { key: 'st', label: 'Status', render: (p) => { const [l, tn] = payStatus(p); return V.ui.badge(l, tn); } },
        { key: 'x', label: '', w0: true, render: (p) => `<div class="row gap-s">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', attrs: 'data-ract="print"', tip: 'Reprint' })}${p.st ? '' : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', attrs: 'data-ract="refund"', tip: 'Refund or cancel' })}</div>` },
      ],
      actions: { print: (p) => V.printReceipt(p), refund: (p) => refundForm(p) },
      onRow: (p) => receiptModal(p),
    });
    V.bind(pg.body, {
      'fp-res': (el) => { const p = V.db.get('payments', el.dataset.id); p.rc = 'Matched'; p.rx = 'Resolved manually'; V.save(); V.log(`Resolved online payment exception ${p.receipt}`, { module: 'fees', schoolId: p.schoolId }); V.toast(`${p.receipt} matched and posted`, { tone: 'good' }); refreshFees(); },
      'fp-clr': (el) => { const p = V.db.get('payments', el.dataset.id); p.clr = 'Cleared'; V.save(); V.log(`Cheque ${p.chq} cleared — ${p.name} (${V.fmt.inr(p.amount)})`, { module: 'fees', schoolId: p.schoolId }); V.toast(`Cheque **${p.chq}** cleared`, { tone: 'good' }); refreshFees(); },
      'fp-bnc': async (el) => { const p = V.db.get('payments', el.dataset.id); if (!(await V.ui.confirm({ title: `Mark cheque ${p.chq} as bounced?`, text: `${V.fmt.inr(p.amount)} from ${p.name} will be reversed and a ₹${rules().bounce} bounce charge added. The parent is asked to pay online.`, yes: 'Mark bounced', tone: 'danger' }))) return; bounce(p, 'Returned by bank'); V.toast(`Cheque ${p.chq} reversed — parent notified`, { tone: 'warn' }); refreshFees(); },
      'fp-sw': (el) => V.setSchool(el.dataset.id),
      'fp-dep': () => depositForm(books[0].sid, books[0].close),
      'fp-print': () => { const b = books[0]; const sc = V.schoolOf(b.sid); V.ui.print(`Cash book ${V.iso(V.today)}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p>Daily cash book · ${V.fmt.date(V.today, 'long')}</p><table><tr><th>Particulars</th><th style="text-align:right">Amount</th></tr><tr><td>Opening cash in hand</td><td style="text-align:right">${V.fmt.inr(b.cb.open)}</td></tr>${b.cash.map((p) => `<tr><td>${V.esc(p.receipt)} · ${V.esc(p.name)}</td><td style="text-align:right">${V.fmt.inr(p.amount)}</td></tr>`).join('')}${b.cb.dep.map((d) => `<tr><td>Deposited to bank · slip ${V.esc(d.slip)}</td><td style="text-align:right">− ${V.fmt.inr(d.amt)}</td></tr>`).join('')}<tr><td><b>Closing cash in hand</b></td><td style="text-align:right"><b>${V.fmt.inr(b.close)}</b></td></tr></table><p style="margin-top:40px;display:flex;justify-content:space-between"><span>Cashier</span><span>Accountant</span><span>Principal</span></p>`); },
    });
  }

  /* -------------------------------------------------------------- structure */
  let stSchool = null, hike = 8, hikeScope = 'tuition';
  function structTab({ pg, list }) {
    const sid = V.isGroup() ? (stSchool && V.schoolOf(stSchool) ? stSchool : 'dwk') : V.state.ui.school;
    const sc = V.schoolOf(sid); const S = structure()[sid]; const R = rules(); const bands = bandsOf(sc);
    const stu = list.filter((s) => s.schoolId === sid && s.fee.annual > 0);
    const qRate = [1, 2, 3, 4].map((k) => stu.filter((s) => s.fee.paid >= (s.fee.annual / 4) * k * 0.98).length / (stu.length || 1));
    pg.body.innerHTML = `
      ${V.isGroup() ? `<div class="row between" style="margin-bottom:14px"><div class="row gap-s"><span class="fin-sub">Editing campus</span>${V.ui.seg(V.schools().map((x) => ({ id: x.id, label: x.short })), sid, 'fs-sch')}</div><span class="fin-sub">Each campus has its own SMC-approved structure</span></div>` : ''}
      <div id="fs-ai"></div>
      ${V.ui.panel({ title: `Fee heads — ${V.esc(sc.short)} · session ${V.session}`, sub: 'Per child, in ₹ · edit any cell, totals update live · changes apply to new invoices and are written to the audit log', right: `${V.ui.btn('Discard', { kind: 'ghost', size: 'sm', act: 'fs-discard' })}${V.ui.btn('Save structure', { kind: 'primary', size: 'sm', icon: 'check', act: 'fs-save' })}`, flush: true, body: `<div class="twrap"><table class="tbl fees-edit"><thead><tr><th>Fee head</th><th>Billing</th>${bands.map((bi) => `<th class="r">${BAND_L[bi]}<div class="fin-sub" style="font-weight:450">${BAND_S[bi]}</div></th>`).join('')}</tr></thead><tbody>
          ${HEADS.map((h) => `<tr><td><b style="font-weight:560">${h.label}</b><small>${h.note}</small></td><td>${V.ui.badge(h.freq, h.rec ? (h.q ? 'brand' : 'neutral') : 'info', { dot: false })}</td>${bands.map((bi) => `<td class="r"><input class="inp" type="number" min="0" step="50" data-h="${h.k}" data-b="${bi}" value="${S.h[h.k][bi]}"></td>`).join('')}</tr>`).join('')}
          <tr class="tot"><td>Annual recurring per child<small style="font-weight:450">Tuition × 4 + all annual heads</small></td><td></td>${bands.map((bi) => `<td class="r num" data-tot="${bi}">${V.fmt.inr(recurring(sid, bi))}</td>`).join('')}</tr>
        </tbody></table></div>` })}
      <div class="grid g3 mt">
        ${V.ui.panel({ title: 'Transport slabs', sub: 'Per quarter, by one-way distance from campus', right: V.ui.btn('Save', { kind: 'soft', size: 'sm', icon: 'check', act: 'fs-tsave' }), flush: true, body: `<table class="tbl fees-edit"><tbody>${SLABS.map((l, i) => `<tr><td><b style="font-weight:560">${l}</b><small>${V.fmt.inr(S.t[i] * 4)} a year</small></td><td class="r"><input class="inp" type="number" min="0" step="50" data-t="${i}" value="${S.t[i]}"></td></tr>`).join('')}</tbody></table>${S.hs ? `<div class="fin-h4" style="padding:0 20px">Boarding (Dehradun) · per year</div><table class="tbl fees-edit"><tbody>${[['boarding', 'Boarding & lodging'], ['mess', 'Mess'], ['laundry', 'Laundry & dhobi'], ['deposit', 'Pocket-money deposit (adjustable)']].map(([k, l]) => `<tr><td><b style="font-weight:560">${l}</b></td><td class="r"><input class="inp" type="number" min="0" step="500" data-hs="${k}" value="${S.hs[k]}"></td></tr>`).join('')}</tbody></table>` : ''}` })}
          ${V.ui.panel({ title: 'Instalment schedule', sub: 'Each instalment is ¼ of the annual fee + that quarter’s transport · due on the 10th', body: V.ui.timeline([['Q1', 'Apr–Jun', '10 Apr'], ['Q2', 'Jul–Sep', '10 Jul'], ['Q3', 'Oct–Dec', '10 Oct'], ['Q4', 'Jan–Mar', '10 Jan']].map(([q, m, d], i) => ({ time: `Due ${d} · ${m}`, title: `${q} instalment — ${Math.round(qRate[i] * 100)}% of families paid`, text: i === 3 ? 'Invoices auto-generate on 26 Dec · T−7 nudge on 3 Jan' : i === 2 ? `${V.fmt.num(stu.filter((s) => s.fee.due > 0).length)} families still owe — see Defaulters` : 'Closed', tone: i === 3 ? '' : qRate[i] > 0.95 ? 'good' : 'warn' }))) })}
          ${V.ui.panel({ title: 'Fee rules', sub: 'Applied automatically by the reminder cadence', right: V.ui.btn('Edit rules', { kind: 'soft', size: 'sm', icon: 'edit', act: 'fs-rules' }), body: V.ui.kv([['Late fee', `₹${R.perDay}/day after a ${R.grace}-day grace · capped at ₹${V.fmt.num(R.cap)} per instalment`], ['Sibling', `${R.sib2}% for the 2nd child · ${R.sib3}% for the 3rd onwards`], ['Staff ward', `${R.staffT}% (teaching) · ${R.staffNT}% (non-teaching)`], ['EWS / DG', `${R.rte}% of entry-level seats under RTE · fee nil, reimbursed by the state`], ['Cheque bounce', `₹${R.bounce} charge · next payment online only`]]) })}
      </div>
      ${V.ui.panel({ cls: 'mt', title: 'Simulate a fee hike for next session', sub: 'AI model: revenue uplift, expected withdrawals (price elasticity by campus) and state fee-regulation checks', body: `<div class="fees-hk"><div><label>Proposed hike <b data-hk-v>${hike}%</b></label><input type="range" class="fin-range" min="0" max="15" step="0.5" value="${hike}" data-hk></div><div>${V.ui.seg([{ id: 'tuition', label: 'Tuition only' }, { id: 'all', label: 'All recurring heads' }], hikeScope, 'fs-hs')}</div><div>${V.ui.btn('Run AI impact', { kind: 'ai', icon: 'sparkles', act: 'fs-run' })}</div></div><div id="fs-out" class="mt"></div>` })}`;

    const strip = [];
    const sim = simulate(hike, hikeScope); const best = V.sortBy(sim.curve, (p) => -p.net)[0];
    strip.push({ tone: 'info', text: `A **${best.h}%** ${hikeScope === 'tuition' ? 'tuition' : 'fee'} hike maximises next year’s net revenue at **${V.fmt.inrc(best.net)}** after expected withdrawals; above **10.4%** the Noida and Lucknow campuses would cross the UP ceiling of CPI + 5%.`, action: { label: `Simulate ${best.h}%`, icon: 'sparkles', run: () => { hike = best.h; refreshFees(); setTimeout(() => { const b = document.querySelector('[data-act="fs-run"]'); if (b) b.click(); }, 300); return `Simulation loaded at ${best.h}%`; } } });
    const lateTot = V.sum(V.db.scope('students', (s) => s.status === 'Active'), (s) => dOf(s).l || 0); const waivers = Object.values(dun()).filter((d) => d.w).length;
    strip.push({ tone: 'warn', text: `The per-day late fee has **${V.fmt.inrc(lateTot)}** on account but triggered **${waivers} waivers**. A flat ₹500 after ${R.grace} days is easier for parents to understand and cuts waiver requests in similar schools by about half.`, action: { label: 'Send rule change to SMC', icon: 'send', run: () => { V.notify({ title: 'Late-fee rule change proposed', text: `Flat ₹500 after ${R.grace} days, replacing ₹${R.perDay}/day — for SMC approval`, tone: 'info', icon: 'scale', href: 'fees/structure' }); V.log('Proposed flat ₹500 late-fee rule to the SMC', { module: 'fees' }); return 'Proposal sent to the SMC for the next meeting'; } } });
    V.ai.strip(pg.body.querySelector('#fs-ai'), strip);

    // live totals
    const tbl = pg.body.querySelector('.fees-edit');
    tbl.addEventListener('input', (e) => {
      const inp = e.target.closest('input[data-h]'); if (!inp) return;
      inp.classList.toggle('dirty', +inp.value !== S.h[inp.dataset.h][+inp.dataset.b]);
      const bi = +inp.dataset.b; const val = (k) => +(tbl.querySelector(`input[data-h="${k}"][data-b="${bi}"]`).value || 0);
      tbl.querySelector(`[data-tot="${bi}"]`).textContent = V.fmt.inr(val('tuition') * 4 + val('annual') + val('development') + val('lab') + val('computer') + val('activity'));
    });
    const range = pg.body.querySelector('[data-hk]');
    range.addEventListener('input', () => { hike = +range.value; pg.body.querySelector('[data-hk-v]').textContent = hike + '%'; });
    V.bind(pg.body, {
      'fs-sch': (el) => { stSchool = el.dataset.v; refreshFees(); },
      'fs-discard': () => { refreshFees(); V.toast('Unsaved changes discarded', { tone: 'info' }); },
      'fs-save': () => {
        const ch = [];
        V.$$('input[data-h]', tbl).forEach((i) => { const k = i.dataset.h, b = +i.dataset.b, v = Math.max(0, Math.round(+i.value || 0)); if (v !== S.h[k][b]) { ch.push(`${HEADS.find((h) => h.k === k).label} (${BAND_L[b]}) ${V.fmt.inr(S.h[k][b])} → ${V.fmt.inr(v)}`); S.h[k][b] = v; } });
        if (!ch.length) return V.toast('No changes to save', { tone: 'info' });
        V.save(); V.log(`Fee structure updated at ${sc.short}: ${ch.join('; ')}`, { module: 'fees', schoolId: sid });
        V.toast(`Saved **${V.plural(ch.length, 'change')}** to the ${sc.short} fee structure — applies to new invoices`, { tone: 'good' }); refreshFees();
      },
      'fs-tsave': () => {
        const ch = [];
        V.$$('input[data-t]', pg.body).forEach((i) => { const k = +i.dataset.t, v = Math.max(0, Math.round(+i.value || 0)); if (v !== S.t[k]) { ch.push(`${SLABS[k]} ${V.fmt.inr(S.t[k])} → ${V.fmt.inr(v)}`); S.t[k] = v; } });
        V.$$('input[data-hs]', pg.body).forEach((i) => { const k = i.dataset.hs, v = Math.max(0, Math.round(+i.value || 0)); if (v !== S.hs[k]) { ch.push(`Boarding ${k} ${V.fmt.inr(S.hs[k])} → ${V.fmt.inr(v)}`); S.hs[k] = v; } });
        if (!ch.length) return V.toast('No changes to save', { tone: 'info' });
        V.save(); V.log(`Transport/boarding fees updated at ${sc.short}: ${ch.join('; ')}`, { module: 'fees', schoolId: sid }); V.toast(`Saved ${V.plural(ch.length, 'change')}`, { tone: 'good' }); refreshFees();
      },
      'fs-rules': () => rulesForm(),
      'fs-hs': (el) => { hikeScope = el.dataset.v; V.$$('[data-act="fs-hs"]', pg.body).forEach((x) => x.classList.toggle('on', x === el)); },
      'fs-run': async (b) => {
        if (b.classList.contains('busy')) return;
        b.classList.add('busy'); const out = pg.body.querySelector('#fs-out'); out.innerHTML = F.shimmer;
        await V.ai.think(700, 1100); b.classList.remove('busy');
        const r = simulate(hike, hikeScope); const over = r.rows.filter((x) => x.flag && x.flag.tone === 'bad');
        out.innerHTML = `${V.ui.kpis([{ label: 'Gross uplift', value: r.gross, fmt: 'inrc', sub: `${hike}% on ${hikeScope === 'tuition' ? 'tuition' : 'all recurring heads'}` }, { label: 'Expected extra withdrawals', value: r.lost, sub: `${(r.lost / (r.n || 1) * 100).toFixed(1)}% of fee-paying students` }, { label: 'Net revenue impact', value: r.net, fmt: 'inrc', tone: r.net > 0 ? 'good' : 'bad', delta: r.net > 0 ? 'positive' : 'negative' }, { label: 'Regulatory flags', value: over.length, sub: over.length ? over.map((x) => x.sc.short).join(', ') : 'none' }])}
          <div class="grid g-32 mt"><div><div class="fin-sub" style="margin-bottom:8px">Net impact across hike levels — the peak is where uplift stops outrunning attrition</div><div class="chart" id="fs-ch"></div></div><div><div class="row gap-s" style="margin-bottom:8px"><span class="orb sm"></span><b style="font-size:13px">AI read-out</b></div><div class="fin-doc" id="fs-nar"></div></div></div>
          <div class="twrap mt"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Uplift</th><th class="r">Withdrawals</th><th class="r">Net</th><th>Regulation</th></tr></thead><tbody>${r.rows.map((x) => `<tr><td><b style="font-weight:560">${V.esc(x.sc.short)}</b></td><td class="r num">${V.fmt.inrc(x.gross)}</td><td class="r num">${x.lost}</td><td class="r num" style="color:var(--${x.net >= 0 ? 'good' : 'bad'})">${V.fmt.inrc(x.net)}</td><td>${V.ui.badge(x.flag.text, x.flag.tone)}</td></tr>`).join('')}</tbody></table></div>
          <div class="row mt" style="justify-content:flex-end">${V.ui.btn('Save as board proposal', { kind: 'primary', size: 'sm', icon: 'send', act: 'fs-prop' })}</div>`;
        V.chart.line(out.querySelector('#fs-ch'), { labels: r.curve.map((p) => p.h + '%'), fmt: 'inrc', height: 230, series: [{ name: 'Gross uplift', values: r.curve.map((p) => p.gross), color: 'var(--s1)' }, { name: 'Net after withdrawals', values: r.curve.map((p) => p.net), color: 'var(--s2)' }] });
        const pk = V.sortBy(r.curve, (p) => -p.net)[0]; const sens = V.sortBy(r.rows, (x) => -x.lost)[0];
        F.write(out.querySelector('#fs-nar'), `A **${hike}%** hike adds **${V.fmt.inrc(r.gross)}** gross, but the model expects about **${r.lost} additional withdrawals**, mostly at **${sens.sc.short}** where parents are most price-sensitive — net **${V.fmt.inrc(r.net)}**.\nNet revenue peaks near **${pk.h}%** (${V.fmt.inrc(pk.net)}).${over.length ? ` ${over.map((x) => x.sc.short).join(' and ')} would cross the state ceiling — keep them at or below 10.4%.` : ''} Dwarka needs prior Directorate of Education approval for any increase; Gurugram must file its fee statement (Form VI) before the session.`);
        V.log(`Ran fee-hike simulation: ${hike}% (${hikeScope}) — net ${V.fmt.inrc(r.net)}`, { module: 'fees' });
      },
      'fs-prop': () => { const r = simulate(hike, hikeScope); V.kvSet('feeProposal', { h: hike, s: hikeScope, at: Date.now(), net: r.net }); V.notify({ title: `Fee proposal ${hike}% for ${sy + 1}–${String((sy + 2) % 100).padStart(2, '0')}`, text: `Net impact ${V.fmt.inrc(r.net)} · ${r.lost} expected withdrawals · for the board meeting`, tone: 'info', icon: 'scale', href: 'fees/structure' }); V.log(`Saved ${hike}% fee-hike proposal for the board`, { module: 'fees' }); V.toast('Proposal saved to the board pack and principals notified', { tone: 'good' }); },
    });
  }
  function simulate(h, scope) {
    const SENS = { dwk: 0.9, ggn: 0.6, nda: 1.25, ddn: 0.8, lko: 1.5 };
    const act = V.db.all('students').filter((s) => s.status === 'Active' && s.fee.annual > 0);
    const calc = (hh, sc) => {
      const l = act.filter((s) => s.schoolId === sc.id);
      const base = V.sum(l, (s) => { const bi = bandIdx(s.grade); const rec = Math.min(s.fee.annual, recurring(sc.id, bi)); return scope === 'tuition' ? (rec * structure()[sc.id].h.tuition[bi] * 4) / recurring(sc.id, bi) : rec; });
      const e = Math.max(0, hh - 4); const churn = (SENS[sc.id] || 1) * (0.0009 * e * e + 0.0012 * e);
      const lost = Math.round(l.length * churn); const avg = V.avg(l, (s) => s.fee.annual);
      const gross = base * hh / 100; const net = gross - lost * avg * (1 + hh / 100);
      const ceiling = sc.state === 'Uttar Pradesh' ? 10.4 : null;
      const flag = ceiling && hh > ceiling ? { text: 'Above UP cap (CPI + 5%)', tone: 'bad' } : sc.id === 'dwk' ? { text: 'DoE prior approval', tone: 'warn' } : sc.state === 'Haryana' ? { text: 'Form VI filing', tone: 'info' } : ceiling ? { text: 'Within UP cap', tone: 'good' } : { text: 'No state cap', tone: 'neutral' };
      return { sc, gross, lost, net, n: l.length, flag };
    };
    const rows = V.schools().map((sc) => calc(h, sc));
    const curve = []; for (let x = 0; x <= 15; x += 1) { const rr = V.schools().map((sc) => calc(x, sc)); curve.push({ h: x, gross: V.sum(rr, (y) => y.gross), net: V.sum(rr, (y) => y.net) }); }
    return { rows, curve, gross: V.sum(rows, (x) => x.gross), lost: V.sum(rows, (x) => x.lost), net: V.sum(rows, (x) => x.net), n: V.sum(rows, (x) => x.n) };
  }
  function rulesForm() {
    const R = rules();
    V.ui.form({
      title: 'Fee rules', sub: 'Used by the reminder cadence, late-fee automation and concession checks', voiceSample: 'grace 15 days, per day 50, cap 1500, second child 10 percent, staff teaching 50',
      values: R,
      fields: [
        { type: 'section', key: 's1', label: 'Late fee' },
        { key: 'grace', label: 'Grace period (days)', type: 'number', required: true, aliases: ['grace'] }, { key: 'perDay', label: 'Late fee per day (₹)', type: 'number', required: true, aliases: ['per day', 'daily'] },
        { key: 'cap', label: 'Cap per instalment (₹)', type: 'number', required: true, aliases: ['cap', 'maximum'] }, { key: 'bounce', label: 'Cheque bounce charge (₹)', type: 'number', aliases: ['bounce'] },
        { type: 'section', key: 's2', label: 'Concessions' },
        { key: 'sib2', label: 'Sibling — 2nd child (%)', type: 'number', aliases: ['second child', 'sibling'] }, { key: 'sib3', label: 'Sibling — 3rd child onwards (%)', type: 'number', aliases: ['third child'] },
        { key: 'staffT', label: 'Staff ward — teaching (%)', type: 'number', aliases: ['staff teaching', 'teaching'] }, { key: 'staffNT', label: 'Staff ward — non-teaching (%)', type: 'number', aliases: ['non teaching'] },
      ],
      submitLabel: 'Save rules',
      onSubmit: (v) => { const before = JSON.stringify(R); ['grace', 'perDay', 'cap', 'bounce', 'sib2', 'sib3', 'staffT', 'staffNT'].forEach((k) => { if (v[k] !== '' && !isNaN(+v[k])) R[k] = Math.max(0, +v[k]); }); V.save(); if (JSON.stringify(R) !== before) V.log(`Fee rules updated — late fee ₹${R.perDay}/day after ${R.grace} days (cap ₹${R.cap}), sibling ${R.sib2}%/${R.sib3}%`, { module: 'fees' }); V.toast('Fee rules saved — the cadence uses them from the next run', { tone: 'good' }); refreshFees(); },
    });
  }

  /* ------------------------------------------------------------ concessions */
  const basisOf = (s) => {
    const t = ctypeOf(s.fee.concession).type; const u = F.u(s.id + 'cb');
    if (/RTE/.test(t)) return 'State lottery allotment · EWS certificate';
    if (/Staff/.test(t)) return `Parent on staff · ${u < 0.6 ? 'teaching' : 'non-teaching'}`;
    if (/Sibling/.test(t)) return `Sibling in ${V.fmt.grade(V.GRADES[Math.max(3, Math.min(14, V.gradeIndex(s.grade) + (u < 0.5 ? -2 : 3)))])}`;
    if (/Merit/.test(t)) return `Term average ${s.score}% · renewal at 85%`;
    if (/girl/.test(t)) return 'Affidavit + birth certificate';
    if (/Defence/.test(t)) return 'Service certificate (unit attested)';
    return 'Income certificate + supporting letter';
  };
  const validTill = (s) => { const t = ctypeOf(s.fee.concession).type; return /RTE/.test(t) ? 'Till Class 8' : /Staff/.test(t) ? 'While parent is on staff' : /Sibling/.test(t) ? 'While both enrolled' : `31 Mar ${sy + 1}`; };
  function aiCheck(a) {
    const s = V.db.get('students', a.ref); if (!s) return F.check(null, 'Student record not found — verify manually');
    const t = ctypeOf(a.ctype || 'Hardship (25%)'); const docs = a.docs || ['Income certificate'];
    const docOk = F.u(a.id + 'doc') > 0.22;
    const items = [
      F.check(docOk, docOk ? `${docs.join(' and ')} verified${/Income/.test(docs.join()) ? ' via DigiLocker' : ''}` : `${docs[0]} uploaded but **unreadable** — ask the parent to re-upload`),
      F.check(!s.fee.concession, s.fee.concession ? `Already on **${s.fee.concession}** — policy allows one concession per child` : 'No other concession on record'),
      F.check(t.pct <= 25 || /RTE/.test(t.type), `${t.pct}% is ${t.pct <= 25 ? 'within' : 'above'} the policy cap for ${t.type.toLowerCase()}`),
      F.check(s.fee.overdueDays <= 60 ? true : null, s.fee.due ? `Outstanding ${V.fmt.inr(s.fee.due)} (${s.fee.overdueDays} days) — ${s.fee.overdueDays > 60 ? 'approve with an instalment plan' : 'normal'}` : 'No dues outstanding'),
      F.check(s.att >= 80, `Attendance ${s.att}% · term average ${s.score}%`),
    ];
    const rec = docOk && !s.fee.concession && t.pct <= 25;
    return `${items.join('')}<div class="row gap-s mt-s"><span class="orb sm"></span><b style="font-size:13px">Recommendation:</b>${V.ui.badge(rec ? 'Approve' : 'Hold — needs document', rec ? 'good' : 'warn')}<span class="fin-sub">${rec ? `forgoes about ${V.fmt.inr(a.amount)} this session` : 'reply sent to parent automatically on hold'}</span></div>`;
  }
  const decide = (a, d) => { const r = V.decideApproval(a.id, d); if (r && d === 'Approved' && r.ctype && r.ref) { const s = V.db.get('students', r.ref); if (s) { s.fee.concession = r.ctype; V.save(); } } return r; };
  function concessionForm() {
    V.ui.form({
      title: 'New concession request', sub: 'Goes to the principal’s approval queue with an AI eligibility pre-check', voiceSample: 'student Ishaan Kapoor, type sibling, concession 10 percent, reason younger sister joined class 2',
      values: { type: 'Sibling', pct: rules().sib2 },
      fields: [
        { key: 'student', label: 'Student (name or admission no.)', required: true, aliases: ['student', 'for'] },
        { key: 'type', label: 'Type', type: 'select', options: CTYPES.filter((x) => !/RTE/.test(x)), required: true, aliases: ['type', 'category'] },
        { key: 'pct', label: 'Concession %', type: 'number', required: true, aliases: ['concession', 'percent', 'percentage'] },
        { key: 'docs', label: 'Documents received', type: 'chips', options: ['Income certificate', 'Job-loss letter', 'Medical records', 'Service certificate', 'Affidavit', 'Birth certificate', 'Marksheet', 'Sibling admission no.'], aliases: ['documents', 'docs'] },
        { key: 'reason', label: 'Reason', type: 'textarea', required: true, aliases: ['reason', 'because', 'grounds'] },
      ],
      submitLabel: 'Send for approval', submitIcon: 'send',
      onSubmit: (v) => {
        const q = v.student.toLowerCase().trim();
        const pool = V.db.scope('students', (s) => s.status === 'Active');
        const s = pool.find((x) => x.admNo.toLowerCase() === q) || pool.find((x) => x.name.toLowerCase() === q) || V.ai.findStudents(V.ai.norm(v.student), 1)[0];
        if (!s) { V.toast(`Couldn’t find “${v.student}” — try the admission number`, { tone: 'warn' }); return false; }
        const pct = V.clamp(+v.pct || 0, 1, 100);
        const a = V.db.add('approvals', { schoolId: s.schoolId, type: 'Fee concession', module: 'fees', title: `${s.name} · ${cls(s)} · ${pct}% ${v.type.toLowerCase()} concession`, detail: `${v.reason}. Outstanding ${V.fmt.inr(s.fee.due)}.`, amount: Math.round((s.fee.annual * pct * 0.72) / 10000) * 100, by: V.role().name, ref: s.id, ctype: `${v.type} (${pct}%)`, docs: v.docs && v.docs.length ? v.docs : ['Application letter'], status: 'Pending', at: Date.now() });
        V.log(`Concession request raised: ${a.title}`, { module: 'fees', schoolId: s.schoolId });
        V.notify({ title: 'Concession request for approval', text: a.title, tone: 'info', icon: 'rupee', href: 'fees/concessions', schoolId: s.schoolId });
        V.toast(`Request for **${s.name}** sent to the principal`, { tone: 'good' }); refreshFees();
      },
    });
  }
  function concessions({ pg, list, pendC }) {
    const reg = list.filter((s) => s.fee.concession);
    const val = V.sum(reg, forgone);
    const byType = V.groupBy(reg, (s) => ctypeOf(s.fee.concession).type);
    const rte = list.filter((s) => s.rte);
    const quota = V.schools().filter((sc) => F.sids().includes(sc.id)).map((sc) => { const entry = sc.grades[0]; const seats = list.filter((s) => s.schoolId === sc.id && s.grade === entry).length; const q = Math.round(seats * 0.25); const adm = list.filter((s) => s.schoolId === sc.id && s.grade === entry && s.rte).length; const allot = Math.min(q, adm + 1 + Math.floor(F.u(sc.id + 'rte') * 3)); const all = rte.filter((s) => s.schoolId === sc.id).length; return { sc, entry, seats, q, adm, allot, all, claim: all * 23800, got: Math.round(all * 23800 * (0.35 + F.u(sc.id + 'rcv') * 0.4)) }; });
    const gap = V.sum(quota, (x) => Math.max(0, x.q - x.adm));
    const pass = pendC.filter((a) => { const s = V.db.get('students', a.ref); return s && !s.fee.concession && F.u(a.id + 'doc') > 0.22 && ctypeOf(a.ctype || 'Hardship (25%)').pct <= 25; });
    const merit = reg.filter((s) => /Merit/.test(s.fee.concession) && s.score < 85);
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Concessions this session', value: val, fmt: 'inrc', sub: `${V.fmt.num(reg.length)} students · ${F.pctTxt(val / (V.sum(list, (s) => s.fee.annual) + val || 1), 1)} of gross demand`, icon: 'heart' },
        { label: 'EWS / DG (RTE) students', value: rte.length, sub: `${gap} entry-level seats unfilled`, icon: 'shield-check' },
        { label: 'Staff wards', value: (byType['Staff ward'] || []).length, sub: 'teaching + non-teaching', icon: 'users' },
        { label: 'Pending requests', value: pendC.length, sub: `${pass.length} pass the AI pre-check`, tone: 'bad', icon: 'inbox' },
      ])}
      <div id="fc-ai" class="mt"></div>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Requests waiting for you', sub: 'Run the AI eligibility check, then approve or reject', right: V.ui.btn('New request', { kind: 'soft', size: 'sm', icon: 'plus', act: 'fc-new' }), flush: true, body: '<div class="fees-apv fin-scroll" style="max-height:640px" id="fc-a"></div>' })}
        <div class="stack">
          ${V.ui.panel({ title: 'Concession mix', sub: 'Fee forgone this session, by type', body: '<div id="fc-d"></div>' })}
          ${V.ui.panel({ title: 'Policy', sub: 'Caps the AI pre-check applies', body: V.ui.kv([['Sibling', `${rules().sib2}% · ${rules().sib3}% from the 3rd child`], ['Staff ward', `${rules().staffT}% teaching · ${rules().staffNT}% non-teaching`], ['Merit', '25% · renewed at 85% term average'], ['Single girl child', '15% · affidavit'], ['Defence ward', '20% · service certificate'], ['Hardship', 'Up to 25% · reviewed yearly'], ['EWS / DG', '100% · reimbursed by the state']]) })}
        </div>
      </div>
      ${V.ui.panel({ cls: 'mt', title: 'RTE 25% quota — entry level', sub: 'Seats are allotted by the state’s online lottery; unreported seats go back for the next round', flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th>Entry class</th><th class="r">Seats</th><th class="r">25% quota</th><th class="r">Allotted</th><th>Admitted</th><th class="r">All RTE students</th><th class="r">State reimbursement</th></tr></thead><tbody>${quota.map((x) => `<tr><td><b style="font-weight:560">${V.esc(x.sc.short)}</b></td><td>${V.fmt.grade(x.entry)}</td><td class="r num">${x.seats}</td><td class="r num">${x.q}</td><td class="r num">${x.allot}</td><td><div class="row gap-s">${V.ui.progress(x.adm / (x.q || 1), { tone: x.adm >= x.q ? 'good' : 'warn', w: 70 })}<span class="num">${x.adm} / ${x.q}</span></div></td><td class="r num">${x.all}</td><td class="r"><span class="num">${V.fmt.inrc(x.got)}</span><div class="fin-sub">of ${V.fmt.inrc(x.claim)} claimed</div></td></tr>`).join('')}</tbody></table></div>` })}
      <section class="panel mt" id="fc-t"></section>`;

    const ins = [];
    if (pass.length) ins.push({ tone: 'good', text: `**${pass.length} of ${pendC.length}** pending requests pass every policy check (documents verified, within cap, no other concession). Together they forgo **${V.fmt.inr(V.sum(pass, (a) => a.amount))}** this session.`, action: { label: `Approve the ${pass.length} that pass`, icon: 'check', run: () => { pass.forEach((a) => decide(a, 'Approved')); setTimeout(refreshFees, 1200); return `${pass.length} concessions approved — parents notified, invoices revised`; } } });
    if (gap) ins.push({ tone: 'warn', text: `**${gap} RTE seats** at entry level are unfilled across ${quota.filter((x) => x.q > x.adm).length} campus${quota.filter((x) => x.q > x.adm).length === 1 ? '' : 'es'}. Report them on the state portal before the next lottery round to stay compliant.`, action: { label: 'Report unfilled seats', icon: 'send', run: () => { V.log(`Reported ${gap} unfilled RTE entry-level seats to the state portal`, { module: 'fees' }); V.notify({ title: `${gap} unfilled RTE seats reported`, text: 'Submitted for the next lottery round', tone: 'good', icon: 'shield-check', href: 'fees/concessions' }); return `${gap} seats reported — acknowledgement saved to Compliance`; } } });
    if (merit.length) ins.push({ tone: 'info', text: `**${V.plural(merit.length, 'merit scholar')}** ${merit.length === 1 ? 'is' : 'are'} below the 85% renewal threshold this term — a counsellor check-in before the March review avoids an abrupt withdrawal of the scholarship.`, action: { label: 'Notify class teachers', icon: 'send', run: () => { V.log(`Merit-renewal watch sent to class teachers for ${merit.length} scholars`, { module: 'fees' }); return `Class teachers of ${merit.length} scholars notified`; } } });
    V.ai.strip(pg.body.querySelector('#fc-ai'), ins.slice(0, 3));

    const drawA = () => {
      const items = V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Fee concession');
      pg.body.querySelector('#fc-a').innerHTML = items.length ? `<div class="list">${items.map((a) => `<div class="li" data-id="${a.id}"><span class="ico warn">${V.icon('rupee', 16)}</span><div class="t"><b>${V.esc(a.title)}</b><small>${V.esc(a.detail || '')}</small><small>${V.esc(a.by)} · ${V.fmt.rel(a.at)}${F.tag(a.schoolId)} · forgoes ~${V.fmt.inr(a.amount)}</small><div class="aichk" data-chk="${a.id}"></div></div><div class="row gap-s">${V.ui.btn('AI check', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'fc-chk', id: a.id })}${V.ui.btn('', { kind: 'danger', size: 'xs', icon: 'x', act: 'fc-rej', id: a.id, tip: 'Reject' })}${V.ui.btn('Approve', { kind: 'good', size: 'xs', icon: 'check', act: 'fc-ok', id: a.id })}</div></div>`).join('')}</div>` : V.ui.empty('No concession requests waiting', 'check-circle');
    };
    drawA();
    const T = Object.keys(byType);
    V.chart.hbar(pg.body.querySelector('#fc-d'), { items: V.sortBy(T, (k) => -V.sum(byType[k], forgone)).map((k, i) => ({ label: k, sub: V.plural(byType[k].length, 'student'), value: V.sum(byType[k], forgone), display: V.fmt.inrc(V.sum(byType[k], forgone)), color: V.chart.color(i) })) });
    V.ui.table(pg.body.querySelector('#fc-t'), {
      rows: V.sortBy(reg, (s) => -forgone(s)), pageSize: 10, search: 'Search concession register…', searchKeys: ['name', 'admNo', 'father'],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((x) => ({ value: x.id, label: x.short })) }] : []), { key: 'ct', label: 'All types', options: T, test: (r, v) => ctypeOf(r.fee.concession).type === v }],
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (s) => V.ui.who(s.name, `${s.admNo}${F.tag(s.schoolId)}`) },
        { key: 'grade', label: 'Class', render: (s) => cls(s) },
        { key: 'ct', label: 'Type', render: (s) => { const c = ctypeOf(s.fee.concession); return V.ui.badge(c.type, /RTE/.test(c.type) ? 'info' : /Merit/.test(c.type) ? 'good' : /Hardship/.test(c.type) ? 'warn' : 'neutral'); } },
        { key: 'v', label: 'Concession', align: 'r', sort: forgone, render: (s) => `<b class="num">${V.fmt.inr(forgone(s))}</b><div class="fin-sub">${ctypeOf(s.fee.concession).pct}% · per year</div>` },
        { key: 'b', label: 'Basis', render: (s) => `<span class="ink2">${V.esc(basisOf(s))}</span>` },
        { key: 'vt', label: 'Valid till', render: (s) => `<span class="ink2">${validTill(s)}</span>` },
        { key: 'x', label: '', w0: true, render: () => V.ui.btn('Re-verify', { kind: 'ghost', size: 'xs', icon: 'sparkles', attrs: 'data-ract="rv"' }) },
      ],
      actions: { rv: async (s, el) => { el.classList.add('busy'); await V.ai.think(500, 900); el.classList.remove('busy'); const ok = !/Merit/.test(s.fee.concession) || s.score >= 85; V.log(`AI re-verified ${s.fee.concession} for ${s.name}: ${ok ? 'eligible' : 'below renewal threshold'}`, { module: 'fees', schoolId: s.schoolId }); V.toast(ok ? `**${s.name}** — still eligible (${basisOf(s)})` : `**${s.name}** — term average ${s.score}% is below the 85% renewal threshold`, { tone: ok ? 'good' : 'warn' }); } },
      onRow: (s) => V.openStudent(s.id, 'fees'),
    });
    V.bind(pg.body, {
      'fc-new': concessionForm,
      'fc-chk': async (b) => { const a = V.db.get('approvals', b.dataset.id); const box = pg.body.querySelector(`[data-chk="${a.id}"]`); box.innerHTML = F.shimmer; await V.ai.think(600, 1000); box.innerHTML = aiCheck(a); V.log(`AI eligibility check on concession request: ${a.title}`, { module: 'fees', schoolId: a.schoolId }); },
      'fc-ok': (b) => { const a = decide(V.db.get('approvals', b.dataset.id), 'Approved'); if (a) { V.toast(`Approved — ${a.title.split(' · ')[0]}’s invoice revised, parent notified`, { tone: 'good' }); refreshFees(); } },
      'fc-rej': async (b) => { const a = V.db.get('approvals', b.dataset.id); if (!(await V.ui.confirm({ title: 'Reject this concession request?', text: a.title, yes: 'Reject', tone: 'danger' }))) return; decide(a, 'Rejected'); V.toast('Rejected — the parent receives a polite note with the reason', { tone: 'warn' }); drawA(); },
    });
  }

  /* ------------------------------------------------------------ automations */
  function automations({ pg, list, defs }) {
    const R = rules();
    const upcoming = list.filter((s) => s.fee.annual > 0 && s.fee.paid < s.fee.annual);
    const st = [
      ['T−7', 'Pre-due nudge', 'WhatsApp + e-mail', upcoming.length, 'families with Q4 due 10 Jan'],
      ['Due', 'Due-date reminder', 'SMS + app push', upcoming.length, 'on the 10th, 9 am'],
      ['T+7', 'Follow-up with link', 'WhatsApp', defs.filter((s) => s.fee.overdueDays >= 7 && s.fee.overdueDays < 15).length, 'currently at this stage'],
      [`T+${R.grace}`, 'Late fee + notice', 'SMS + e-mail', defs.filter((s) => s.fee.overdueDays >= R.grace && s.fee.overdueDays < 30).length, `₹${R.perDay}/day, cap ₹${V.fmt.num(R.cap)}`],
      ['T+30', 'Escalate to principal', 'IVR call + call list', defs.filter((s) => s.fee.overdueDays >= 30).length, 'currently at this stage'],
    ];
    pg.body.innerHTML = `
      <div id="fa-ai"></div>
      ${V.ui.panel({ title: 'Reminder cadence', sub: 'Runs automatically for every instalment · families leave the cadence the moment they pay', body: `<div class="fees-cad">${st.map(([n, t, ch, c, sub], i) => `<div class="fees-step ${i >= 2 && c ? 'hot' : ''}"><div class="n">${n}</div><b>${t}</b><small>${ch}</small><div class="c">${V.fmt.num(c)}</div><small>${sub}</small></div>`).join('')}</div>` })}
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Collection rules', sub: 'Toggle, or run any rule now — every run is logged', flush: true, body: '<div id="fa-1"></div>' })}
        ${V.ui.panel({ title: 'Reconciliation & cash', sub: 'Keeps receipts, bank and books in step', flush: true, body: '<div id="fa-2"></div>' })}
      </div>`;
    const lastQ = (m, d, h) => { const y = V.today.getMonth() >= m - 1 ? V.today.getFullYear() : V.today.getFullYear() - 1; return new Date(y, m - 1, d, h, 30).getTime(); };
    V.ai.strip(pg.body.querySelector('#fa-ai'), [
      { tone: 'good', text: `The T+7 WhatsApp follow-up converts **41%** of reminded families within 72 hours, against **18%** for SMS-only. **${defs.filter((s) => dOf(s).c === 1).length} families** were last reached by SMS only.`, action: { label: 'Switch them to WhatsApp', icon: 'message', run: () => { const l = defs.filter((s) => dOf(s).c === 1); l.forEach((s) => setD(s, { c: 0 }, false)); V.save(); V.log(`Moved ${l.length} families from SMS-only to WhatsApp reminders`, { module: 'fees' }); return `${l.length} families moved to WhatsApp for the next run`; } } },
      { tone: 'info', text: `Auto-reconciliation matched **${V.fmt.num(V.db.scope('payments', (p) => p.channel === 'Online' && F.isToday(p.at)).length)}** online payments today by UTR — no counter staff touched them.` },
    ]);
    const run1 = (lo, hi, c) => () => { const l = defs.filter((s) => s.fee.overdueDays >= lo && s.fee.overdueDays < hi); const t = Date.now(); l.forEach((s) => { const d = dOf(s); setD(s, { r: t, c, n: (d.n || 0) + 1 }, false); }); V.save(); return `${V.plural(l.length, 'family', 'families')} reminded · ${V.fmt.inrc(V.sum(l, (s) => s.fee.due))} outstanding`; };
    F.auto(pg.body.querySelector('#fa-1'), 'feeAuto', [
      { id: 'pre', name: 'Pre-due nudge (T−7)', when: 'Next run 3 Jan, 7:30 pm · WhatsApp + e-mail with amount and link', last: lastQ(10, 3, 19), eff: '3,964 families nudged · 71% paid by the due date', icon: 'send', run: () => `${V.plural(upcoming.length, 'family', 'families')} scheduled for 3 Jan` },
      { id: 'due', name: 'Due-date reminder', when: '10th of Apr, Jul, Oct, Jan · 9 am · SMS + parent-app push', last: lastQ(10, 10, 9), eff: '2,210 families reminded', icon: 'bell', run: () => `Due-day SMS queued for ${V.plural(upcoming.length, 'family', 'families')}` },
      { id: 't7', name: 'Follow-up with payment link (T+7)', when: 'Daily, 7:30 pm · WhatsApp', last: lastQ(10, 17, 19), eff: '1,046 families · 41% paid in 72 h', icon: 'message', run: run1(7, R.grace, 0) },
      { id: 't15', name: `Late fee (T+${R.grace})`, when: `Daily, 6 am · ₹${R.perDay}/day, cap ₹${V.fmt.num(R.cap)} per instalment`, last: lastQ(10, 25, 6), eff: '655 families · ₹9.8 L levied', icon: 'tag', run: () => { const x = applyLate(defs.filter((s) => s.fee.overdueDays > R.grace)); return x.n ? `Late fee ${V.fmt.inr(x.amt)} added to ${x.n} accounts` : 'No new accounts crossed the grace period'; } },
      { id: 't30', name: 'Escalate to principal (T+30)', when: 'Weekly, Monday 8 am · IVR call + principal call list', last: lastQ(11, 9, 8), eff: '412 families escalated', icon: 'arrow-up', run: () => { const l = defs.filter((s) => s.fee.overdueDays >= 30 && score(s) < 40); V.notify({ title: `${l.length} families on this week’s principal call list`, text: `${V.fmt.inrc(V.sum(l, (s) => s.fee.due))} outstanding · AI scripts attached`, tone: 'warn', icon: 'phone', href: 'fees/defaulters?score=Unlikely' }); return `${l.length} families escalated with call scripts`; } },
    ], 'fees');
    F.auto(pg.body.querySelector('#fa-2'), 'feeAuto', [
      { id: 'recon', name: 'Auto-reconcile online payments', when: 'Every 15 minutes · matches gateway settlements to receipts by UTR', last: Date.now() - 6 * 60e3, eff: 'all receipts matched, 0 new exceptions', icon: 'zap', run: () => { const l = V.db.scope('payments', (p) => p.channel === 'Online' && F.isToday(p.at)); return `${l.length} online payments (${V.fmt.inrc(V.sum(l, (p) => p.amount))}) matched by UTR`; } },
      { id: 'chq', name: 'Cheque clearance watch', when: 'Daily, 11 am · flags cheques not credited in 3 working days', last: Date.now() - 4 * 3600e3, eff: 'no stuck cheques', icon: 'clock', run: () => { const l = V.db.scope('payments', (p) => p.clr === 'Pending' && V.daysBetween(p.at, V.today) >= 3); return l.length ? `${V.plural(l.length, 'cheque')} flagged for follow-up` : 'No cheques stuck in clearing'; } },
      { id: 'cash', name: 'Cash book close & deposit reminder', when: 'Daily, 2:30 pm · alerts if counter cash exceeds ₹50,000', last: Date.now() - 22 * 3600e3, eff: 'all counters deposited', icon: 'building', run: () => { const l = F.sids().filter((sid) => cashBook(sid).open > 50000 && !cashBook(sid).dep.length); return l.length ? `${l.length} counter${l.length > 1 ? 's' : ''} asked to deposit before 3 pm` : 'All counters within limit'; } },
      { id: 'rcpt', name: 'Receipt delivery', when: 'Instantly on payment · WhatsApp + e-mail PDF with QR verification', last: Date.now() - 9 * 60e3, eff: 'delivered within 40 s on average', icon: 'receipt', run: () => 'Re-sent today’s receipts that bounced on e-mail (0 pending)' },
    ], 'fees');
  }

  /* ================================================================ intents */
  const scopeTxt = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  const pendingOf = (t) => { const c = V.ai.parseClass(t); let l = V.db.scope('students', (s) => s.status === 'Active' && s.fee.due > 0); if (c) l = l.filter((s) => s.grade === c.grade && (!c.section || s.section === c.section)); const m = t.match(/(\d+)\s*\+?\s*(?:days?|din)/); if (m) l = l.filter((s) => s.fee.overdueDays >= +m[1]); return { c, l, days: m ? +m[1] : null }; };
  V.ai.intent({
    id: 'fees-remind', priority: 79,
    match: (t, raw) => ((/\b(send|remind|nudge|message)\b/.test(t) || /भेज/.test(raw || '')) && (/\b(reminders?|remind|nudge)\b/.test(t) || /रिमाइंडर|याद/.test(raw || '')) && /\b(fee|fees|dues|defaulters?|pending|overdue)\b/.test(t) ? true : null),
    run: (_, t) => {
      const { c, l, days } = pendingOf(t);
      const ch = /\bsms\b/.test(t) ? 'SMS' : /\b(email|e-mail|mail)\b/.test(t) ? 'E-mail' : /\b(ivr|call)\b/.test(t) ? 'IVR call' : 'WhatsApp';
      const label = `${c ? (c.section ? V.fmt.cls(c.grade, c.section) : V.fmt.grade(c.grade)) + ' ' : ''}defaulters${days ? ` (${days}+ days)` : ''}`;
      if (!l.length) return { text: `No ${label} ${scopeTxt()} — everyone in that group is paid up.`, hi: `${label} में कोई बकाया नहीं है।` };
      const tm = Date.now(); l.forEach((s) => { const d = dOf(s); setD(s, { r: tm, c: CHN.indexOf(ch), n: (d.n || 0) + 1 }, false); }); V.save();
      const amt = V.sum(l, (s) => s.fee.due);
      V.db.add('feeLog', { at: tm, schoolId: V.isGroup() ? null : V.state.ui.school, kind: 'Voice campaign', text: `${ch} reminder to ${label}`, n: l.length, amt, ch });
      V.log(`Voice: ${ch} fee reminders sent to ${l.length} ${label}`, { module: 'fees' });
      return {
        text: `Sent **${ch}** reminders to **${V.plural(l.length, 'family', 'families')}** — ${label} ${scopeTxt()}, **${V.fmt.inrc(amt)}** outstanding. Each message carries the family’s exact amount and a one-tap payment link; replies route to the accounts desk.`,
        hi: `${c ? 'कक्षा ' + (c.section ? V.fmt.cls(c.grade, c.section) : c.grade) + ' के ' : ''}**${l.length} परिवारों** को ${ch} पर फीस रिमाइंडर भेज दिए — कुल **${V.fmt.inrc(amt)}** बकाया। हर संदेश में राशि और पेमेंट लिंक है।`,
        list: V.sortBy(l, (s) => -s.fee.due).slice(0, 5).map((s) => ({ title: `${s.name} · ${cls(s)}`, sub: `${V.fmt.inr(s.fee.due)} · ${s.fee.overdueDays} days${F.tag(s.schoolId)}`, icon: 'send', tone: s.fee.overdueDays > 60 ? 'bad' : 'warn', open: s.id })),
        actions: [{ label: 'Open defaulters', go: `fees/defaulters${c ? '?cls=' + c.grade : ''}` }],
      };
    },
  });
  V.ai.intent({
    id: 'fees-today', priority: 79,
    match: (t, raw) => (/\btoday\b/.test(t) && (/\b(collect|collected|collection|collections|received|came in|receipts?)\b/.test(t) || (/\bfee|fees\b/.test(t) && /आई|जमा|मिली|आया/.test(raw || '')) || /\b(upi|cash|cheques?|card|net ?banking)\b/.test(t) && /\b(how much|kitna|kitni|total)\b/.test(t)) ? true : null),
    run: (_, t) => {
      const ps = V.db.scope('payments', (p) => !p.st && F.isToday(p.at)); const tot = V.sum(ps, (p) => p.amount);
      const MODES = [['UPI', /\bupi\b/], ['Net banking', /\bnet ?banking\b/], ['Card', /\bcards?\b/], ['Cheque', /\bcheques?\b/], ['Cash', /\bcash\b/], ['Auto-debit', /\bauto ?debit\b/]];
      const asked = MODES.find(([, re]) => re.test(t));
      const by = V.groupBy(ps, (p) => p.mode); const brk = V.sortBy(Object.entries(by), ([, l]) => -V.sum(l, (p) => p.amount)).map(([m, l]) => `${m} ${V.fmt.inrc(V.sum(l, (p) => p.amount))} (${l.length})`).join(', ');
      if (asked) {
        const l = by[asked[0]] || []; const a = V.sum(l, (p) => p.amount);
        return { text: `**${V.fmt.inr(a)}** came in today by **${asked[0]}** ${scopeTxt()} across ${V.plural(l.length, 'payment')} — ${tot ? Math.round((a / tot) * 100) : 0}% of today’s ${V.fmt.inrc(tot)}. ${ps.length > l.length ? `Other modes: ${brk}.` : ''}`, hi: `आज ${asked[0]} से **${V.fmt.inr(a)}** फीस आई (${l.length} भुगतान) — आज के कुल ${V.fmt.inrc(tot)} का ${tot ? Math.round((a / tot) * 100) : 0}%।`, list: V.sortBy(l, (p) => -p.at).slice(0, 5).map((p) => ({ title: `${p.name} · ${p.cls}`, sub: `${V.fmt.inr(p.amount)} · ${V.fmt.time(p.at)} · ${p.receipt}`, icon: 'rupee', tone: 'good' })), actions: [{ label: 'Open payments', go: 'fees/payments' }] };
      }
      return { text: `**${V.fmt.inr(tot)}** collected today ${scopeTxt()} from ${V.plural(ps.length, 'receipt')}${brk ? ` — ${brk}` : ''}.`, hi: `आज कुल **${V.fmt.inr(tot)}** फीस जमा हुई (${ps.length} रसीदें)।`, actions: [{ label: 'Open fees', go: 'fees' }] };
    },
  });
  V.ai.intent({
    id: 'fees-latefee', priority: 79,
    match: (t) => (/\blate (fee|fees|fine|charges?)\b/.test(t) && /\b(apply|levy|charge|add|impose|waive|remove|cancel)\b/.test(t) ? true : null),
    run: (_, t) => {
      if (/\b(waive|remove|cancel)\b/.test(t)) {
        const s = V.ai.findStudents(t.replace(/\b(waive|remove|cancel|late|fee|fees|fine|for|of|the)\b/g, ' ').replace(/\s+/g, ' '), 1)[0];
        if (!s) return { text: 'Whose late fee should I waive? Say it like “waive late fee for **Aarav Sharma**”.', hi: 'किसकी लेट फीस माफ़ करनी है? छात्र का नाम बताइए।' };
        const d = dOf(s); if (!d.l) return { text: `**${s.name}** has no late fee on account.`, hi: `${s.name} पर कोई लेट फीस नहीं है।` };
        const amt = d.l; s.fee.due = Math.max(0, s.fee.due - amt); setD(s, { l: 0, w: (d.w || 0) + amt });
        V.log(`Voice: waived late fee ${V.fmt.inr(amt)} for ${s.name}`, { module: 'fees', schoolId: s.schoolId });
        return { text: `Waived **${V.fmt.inr(amt)}** late fee for **${s.name}** (${cls(s)}). Outstanding is now ${V.fmt.inr(s.fee.due)}.`, hi: `**${s.name}** की **${V.fmt.inr(amt)}** लेट फीस माफ़ कर दी।`, actions: [{ label: 'Open profile', open: s.id }] };
      }
      const { l, days, c } = pendingOf(t); const R = rules(); const th = days || R.grace + 1;
      const tgt = l.filter((s) => s.fee.overdueDays >= th && !dOf(s).l && !dOf(s).w);
      if (!tgt.length) return { text: `Everyone ${days ? `${days}+ days overdue` : 'past the grace period'} ${scopeTxt()} already carries a late fee (or had it waived).`, hi: 'सभी पर लेट फीस पहले से लगी है।' };
      const x = applyLate(tgt);
      V.log(`Voice: applied late fee to ${x.n} families ${days ? days + '+ days overdue' : ''} (${V.fmt.inr(x.amt)})`, { module: 'fees' });
      return { text: `Applied late fee to **${V.plural(x.n, 'family', 'families')}** ${c ? 'in ' + V.fmt.grade(c.grade) + ' ' : ''}${days ? `${days}+ days overdue ` : ''}${scopeTxt()} — **${V.fmt.inr(x.amt)}** in total (₹${R.perDay}/day after ${R.grace} days, capped at ₹${V.fmt.num(R.cap)} per instalment). Families get an SMS with the revised amount.`, hi: `**${x.n} परिवारों** पर कुल **${V.fmt.inr(x.amt)}** लेट फीस लगा दी गई और उन्हें SMS भेज दिया गया।`, actions: [{ label: 'Open defaulters', go: 'fees/defaulters' }] };
    },
  });
  V.ai.intent({
    id: 'fees-concessions', priority: 79,
    match: (t) => (/\b(concessions?|scholarships?|rte|ews|free seats?|freeships?)\b/.test(t) ? true : null),
    run: () => {
      const list = V.db.scope('students', (s) => s.status === 'Active'); const reg = list.filter((s) => s.fee.concession);
      const pend = V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Fee concession');
      const by = V.countBy(reg, (s) => ctypeOf(s.fee.concession).type);
      return { text: `**${V.fmt.num(reg.length)} students** ${scopeTxt()} have a concession worth **${V.fmt.inrc(V.sum(reg, forgone))}** this session — ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k.toLowerCase()} ${n}`).join(', ')}. **${pend.length} requests** are waiting for approval.`, hi: `**${V.fmt.num(reg.length)} छात्रों** को फीस में रियायत मिली है (कुल ${V.fmt.inrc(V.sum(reg, forgone))})। **${pend.length} आवेदन** मंज़ूरी के लिए लंबित हैं।`, list: pend.slice(0, 5).map((a) => ({ title: a.title, sub: `${a.detail || ''}`.slice(0, 80), icon: 'rupee', tone: 'warn' })), actions: [{ label: 'Review requests', go: 'fees/concessions' }] };
    },
  });

  /* ================================================================ register */
  V.register({
    id: 'fees', title: 'Fees & collections', group: 'finance', icon: 'wallet', order: 1,
    aliases: ['fee', 'fees', 'dues', 'collections', 'defaulters', 'receipts', 'concessions', 'fee structure'],
    badge: () => V.db.scope('approvals', (a) => a.status === 'Pending' && a.type === 'Fee concession').length || null,
    seed, render,
    search: (q) => V.db.scope('payments', (p) => p.receipt.toLowerCase().includes(q)).slice(0, 4).map((p) => ({ title: `Receipt ${p.receipt}`, sub: `${p.name} · ${V.fmt.inr(p.amount)} · ${V.fmt.date(p.at, 'short')}`, icon: 'receipt', run: () => { V.go('fees/payments'); setTimeout(() => receiptModal(p), 120); } })),
    quick: [
      { label: 'Collect fee', icon: 'rupee', run: openCollect },
      { label: 'Send fee reminders', icon: 'send', run: () => composer(V.db.scope('students', (s) => s.status === 'Active' && s.fee.due > 0), { target: 'all' }) },
      { label: 'New concession request', icon: 'heart', run: concessionForm },
    ],
  });
})();

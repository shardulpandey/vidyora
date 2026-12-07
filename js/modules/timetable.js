/* Timetable — deterministic school-wide weekly timetables with teacher and room clash avoidance,
   teacher load, AI substitution, an animated constraint-based generator and room / lab utilisation.
   Exposes V.timetableOf(schoolId, grade, section), V.teacherWeek(staffId), V.classSubjects(grade, section).
   Persists only kv: ttCfg (published config per campus), ttOverrides (cell edits), ttReassign (load rebalancing),
   ttSubs (today's substitutions), ttBookings (room bookings), ttHiring (requisitions), ttAuto (manual automation runs). Everything else is derived on the fly. */
(function () {
  'use strict';
  const V = window.V;
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const TEACH = ['PRT', 'TGT', 'PGT', 'NTT'];
  const NONACAD = new Set(['Library', 'Clubs', 'Life skills', 'Guidance', 'Circle time', 'Free play']);
  const CORE = new Set(['Mathematics', 'Science', 'Physics', 'Chemistry', 'Accountancy', 'English', 'Numeracy', 'Biology']);
  const GEN = ['English', 'Hindi', 'Mathematics', 'EVS'];
  const FAM = {
    Science: ['Science', 'Physics', 'Chemistry', 'Biology'], 'Social Science': ['Social Science', 'History', 'Geography', 'Political Science', 'Economics'],
    Computer: ['Computer Science'], 'Information Technology': ['Computer Science'], 'Computer Science': ['Computer Science'],
    Sanskrit: ['Sanskrit', 'Hindi'], Hindi: ['Hindi', 'Sanskrit'], English: ['English', 'French'], Mathematics: ['Mathematics'],
    Numeracy: ['Pre-primary', 'Mathematics'], EVS: ['EVS', 'Science', 'Pre-primary'], Art: ['Art'], 'Art & Craft': ['Art', 'Pre-primary'],
    Music: ['Music'], 'Music & Movement': ['Music', 'Physical Education', 'Pre-primary'], 'Physical Education': ['Physical Education'],
    Economics: ['Economics', 'Business Studies'], Accountancy: ['Accountancy', 'Business Studies'], 'Business Studies': ['Business Studies', 'Accountancy', 'Economics'],
    History: ['History', 'Social Science', 'Political Science'], 'Political Science': ['Political Science', 'History', 'Social Science'], Psychology: ['Psychology'],
    Physics: ['Physics'], Chemistry: ['Chemistry'], Biology: ['Biology'],
  };
  const ROLEW = { 'Pre-primary': { NTT: 3, PRT: 1 }, Primary: { PRT: 3, TGT: 1, NTT: 0.4 }, Middle: { TGT: 3, PGT: 1.2, PRT: 0.6 }, Secondary: { TGT: 3, PGT: 2 }, 'Senior Secondary': { PGT: 3, TGT: 1 } };
  const PLAN = {
    pre: [['English', 7], ['Hindi', 5], ['Numeracy', 7], ['EVS', 4], ['Art & Craft', 4], ['Music & Movement', 4], ['Circle time', 3], ['Free play', 2]],
    primary: [['English', 8], ['Hindi', 7], ['Mathematics', 9], ['EVS', 7], ['Computer', 3], ['Art', 3], ['Music', 2], ['Physical Education', 4], ['Library', 2], ['Life skills', 1], ['Clubs', 2]],
    middle: [['English', 7], ['Hindi', 6], ['Mathematics', 8], ['Science', 7], ['Social Science', 7], ['Sanskrit', 4], ['Computer', 2], ['Art', 2], ['Physical Education', 3], ['Library', 1], ['Clubs', 1]],
    secondary: [['English', 7], ['Hindi', 6], ['Mathematics', 8], ['Science', 9], ['Social Science', 8], ['Information Technology', 3], ['Physical Education', 3], ['Library', 1], ['Art', 1], ['Life skills', 1], ['Clubs', 1]],
    sci: [['English', 6], ['Physics', 9], ['Chemistry', 9], ['Mathematics', 8], ['Biology', 7], ['Computer Science', 4], ['Physical Education', 3], ['Library', 1], ['Guidance', 1]],
    com: [['English', 6], ['Accountancy', 9], ['Business Studies', 8], ['Economics', 8], ['Mathematics', 7], ['Physical Education', 4], ['Computer Science', 3], ['Library', 1], ['Guidance', 2]],
    hum: [['English', 6], ['History', 8], ['Political Science', 8], ['Economics', 7], ['Psychology', 7], ['Physical Education', 5], ['Library', 2], ['Guidance', 2], ['Clubs', 3]],
  };
  const STREAM = { A: ['sci', 'Science'], B: ['com', 'Commerce'], C: ['hum', 'Humanities'] };
  const LABS = { Physics: 'Physics Lab', Chemistry: 'Chemistry Lab', Biology: 'Biology Lab', 'Computer Science': 'Computer Lab', 'Information Technology': 'Computer Lab', Science: 'Composite Science Lab' };
  const ROOMT = { Computer: ['Computer Lab'], 'Information Technology': ['Computer Lab'], 'Computer Science': ['Computer Lab'], Art: ['Art Room'], 'Art & Craft': ['Art Room'], Music: ['Music Room'], 'Music & Movement': ['Music Room', 'Activity Room', 'Play Area'], 'Physical Education': ['Sports Field', 'Indoor Sports Hall'], Library: ['Library'], Clubs: ['Activity Room'], 'Free play': ['Play Area', 'Activity Room'] };
  const VIRT = { 'Physical Education': 'sports', 'Music & Movement': 'coach', Music: 'visit', Art: 'visit', 'Art & Craft': 'visit' };
  const COLOR = { English: 2, Hindi: 5, Sanskrit: 5, Mathematics: 1, Numeracy: 1, Science: 3, Physics: 3, Chemistry: 6, Biology: 6, EVS: 3, 'Social Science': 4, History: 4, 'Political Science': 4, Economics: 4, Accountancy: 1, 'Business Studies': 4, Psychology: 5, Computer: 7, 'Information Technology': 7, 'Computer Science': 7, 'Physical Education': 6, Art: 8, 'Art & Craft': 8, Music: 8, 'Music & Movement': 8 };
  const col = (s) => (COLOR[s] ? `var(--s${COLOR[s]})` : 'var(--ink-4)');
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const t12 = (t) => { let [h, m] = String(t).split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; };
  const sname = (id) => (V.schoolOf(id) ? V.schoolOf(id).short : '');
  const short = (n) => String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/, '');
  const kvo = (n) => V.kv(n, {});
  const todayIdx = () => V.today.getDay() - 1; // V.today is never a Sunday
  const NOBODY = { guest: 'Guest faculty', library: 'Library staff', coach: 'Activity coach', sports: 'Sports coach', visit: 'Visiting instructor' };
  const nobody = (c) => (c && NOBODY[c.cover]) || 'Class teacher';
  const tName = (c) => (c && c.t && V.db.get('staff', c.t) ? short(V.db.get('staff', c.t).name) : nobody(c));

  /* -------------------------------------------------------------- planning */
  const planKey = (g, sec) => { const i = V.gradeIndex(g); return i < 3 ? 'pre' : i < 8 ? 'primary' : i < 11 ? 'middle' : i < 13 ? 'secondary' : (STREAM[sec] || STREAM.A)[0]; };
  /** Academic (examinable) subjects of a class — stream-aware for 11–12. */
  V.classSubjects = (g, sec) => PLAN[planKey(g, sec)].map((x) => x[0]).filter((s) => !NONACAD.has(s) && !['Art', 'Music', 'Physical Education', 'Art & Craft', 'Music & Movement'].includes(s) || (V.gradeIndex(g) >= 11 && s === 'Physical Education' && planKey(g, sec) === 'hum'));
  V.streamOf = (g, sec) => (V.gradeIndex(g) >= 13 ? (STREAM[sec] || STREAM.A)[1] : null);
  function fit(plan, total) {
    const p = plan.map((x) => x.slice()); let sum = V.sum(p, (x) => x[1]);
    const cut = ['Clubs', 'Life skills', 'Guidance', 'Library', 'Free play', 'Circle time', 'Art', 'Music', 'Physical Education', 'Hindi', 'English'];
    const add = ['Mathematics', 'English', 'Science', 'Physics', 'Accountancy', 'History', 'Numeracy', 'Clubs', 'Library'];
    for (let k = 0; sum > total && k < 60; k++) { const row = cut.map((c) => p.find((x) => x[0] === c && x[1] > 0)).find(Boolean) || V.sortBy(p, (x) => x[1], -1)[0]; row[1]--; sum--; }
    for (let k = 0; sum < total && k < 60; k++) { const row = add.map((c) => p.find((x) => x[0] === c)).find(Boolean) || p[0]; row[1]++; sum++; }
    return p.filter((x) => x[1] > 0);
  }
  function bell(n) {
    const out = [{ k: 'asm', label: 'Assembly', start: '07:45', end: '08:00' }]; let t = 480;
    for (let p = 1; p <= n; p++) { out.push({ no: p, start: hm(t), end: hm(t + 40) }); t += 40; if (p === 3 && n > 3) { out.push({ k: 'brk', label: 'Short break', start: hm(t), end: hm(t + 15) }); t += 15; } if (p === 6 && n > 6) { out.push({ k: 'lun', label: 'Lunch', start: hm(t), end: hm(t + 30) }); t += 30; } }
    if (n === 6) out.push({ k: 'dsp', label: 'Dispersal', start: hm(t), end: hm(t + 15) });
    return out;
  }
  function roomsOf(sc) {
    const senior = sc.grades.includes('12'), big = ['dwk', 'ggn', 'nda'].includes(sc.id), pre = sc.grades.includes('Nursery');
    return [...(senior ? [['Physics Lab', 1, 'Lab', 30], ['Chemistry Lab', 1, 'Lab', 30], ['Biology Lab', 1, 'Lab', 30]] : []), ...(sc.grades.includes('9') ? [['Composite Science Lab', big ? 2 : 1, 'Lab', 32]] : []),
      ['Computer Lab', big ? 3 : sc.id === 'lko' ? 1 : 2, 'Lab', 40], ['Art Room', big ? 3 : sc.id === 'lko' ? 2 : 1, 'Activity', 36], ['Music Room', 1, 'Activity', 36], ['Library', big ? 2 : 1, 'Shared', 60], ['Activity Room', pre ? 2 : 1, 'Activity', 40], ...(pre ? [['Play Area', 3, 'Outdoor', 60]] : []), ['Sports Field', 4, 'Outdoor', 160], ['Indoor Sports Hall', sc.boarding ? 2 : 1, 'Indoor', 80]];
  }
  const inst = (nm, c, k) => (c > 1 ? (nm === 'Sports Field' ? `${nm} · Zone ${'ABCD'[k - 1]}` : `${nm} ${k}`) : nm);
  function homeRoom(sec) { const i = V.gradeIndex(sec.grade); const band = i < 3 ? ['K', i] : i < 8 ? ['A', i - 3] : i < 11 ? ['B', i - 8] : i < 13 ? ['C', i - 11] : ['D', i - 13]; return `${band[0]}-${1 + Math.floor(band[1] / 2)}${String((band[1] % 2) * 3 + 'ABCDE'.indexOf(sec.section) + 1).padStart(2, '0')}`; }
  const cfgOf = (sid) => Object.assign({ v: 1, seed: 1, periods: 8, maxConsec: 4, maxDay: 6, labDouble: true, gamesLast: true, assembly: 'Daily · 15 min', publishedAt: null, score: null }, kvo('ttCfg')[sid] || {});

  /* ----------------------------------------------------------------- engine */
  const cache = {};
  function school(sid) { const c = cfgOf(sid); const k = JSON.stringify(c) + JSON.stringify(kvo('ttOverrides')[sid] || {}) + JSON.stringify(kvo('ttReassign')[sid] || {}); if (!cache[sid] || cache[sid].k !== k) cache[sid] = Object.assign(build(sid, c), { k }); return cache[sid]; }
  function build(sid, cfg) {
    const sc = V.schoolOf(sid); const r = V.seeded(V.hash(`tt|${sid}|${cfg.seed}`));
    const N = cfg.periods, S = 6 * N;
    const staff = V.db.where('staff', (s) => s.schoolId === sid && (TEACH.includes(s.role) || s.role === 'Counsellor'));
    const teachers = staff.filter((s) => TEACH.includes(s.role));
    const support = V.db.where('staff', (s) => s.schoolId === sid && ['Librarian', 'Counsellor', 'Special Educator'].includes(s.role));
    const load = {}, busy = {}, dayCnt = {};
    const Bz = (id) => busy[id] || (busy[id] = new Int16Array(S).fill(-1));
    const DC = (id) => dayCnt[id] || (dayCnt[id] = new Uint8Array(6));
    const re = kvo('ttReassign')[sid] || {};
    const stats = { hard: 0, soft: 0, rejected: 0, cover: 0, guest: 0, placed: 0, doubles: 0, roomClash: 0, reassigned: 0, repaired: 0, clashes: 0, gap: {}, ovBy: {}, virt: 0 };
    const secs = V.sectionsOf(sid).map((x, i) => { const n = V.gradeIndex(x.grade) < 3 ? Math.min(6, N) : N; return Object.assign({ i, n, key: `${x.grade}|${x.section}`, plan: fit(PLAN[planKey(x.grade, x.section)], n * 6) }, x); });
    const order = secs.slice().sort((a, b) => V.gradeIndex(b.grade) - V.gradeIndex(a.grade) || a.i - b.i);
    const assign = {}, covers = {};
    const CAP = Math.min(32, cfg.maxDay * 6 - 4);
    const room = (t, cnt, extra = 0) => (load[t.id] || 0) + cnt <= CAP + extra;
    function pick(subj, band, cnt, ct) {
      const fam = FAM[subj] || [subj]; const rw = ROLEW[band] || {}; let best = null, bs = -1e9, fb = null, fs = -1e9;
      staff.forEach((t) => {
        let w = rw[t.role] || 0, m = t.subject === subj ? 2 : fam.includes(t.subject) ? 1 : 0;
        if (t.role === 'Counsellor') { if (subj !== 'Psychology') return; w = 2; m = 2; }
        if (band === 'Primary' && t.role === 'PRT' && GEN.includes(subj) && GEN.includes(t.subject)) m = Math.max(m, 1);
        if (band === 'Pre-primary' && t.role === 'NTT') m = Math.max(m, ['Music & Movement', 'Art & Craft'].includes(subj) ? 0.6 : 1.6);
        if (!w || !room(t, cnt)) return;
        const L = load[t.id] || 0;
        if (m) { const s = w * 10 + m * 12 - L * 0.6 + (ct && ct.id === t.id ? 5 : 0) + r.next(); if (s > bs) { bs = s; best = t; } }
        else if (t.role !== 'Counsellor' && w >= 1) { const s = w * 10 - L * 1.2 + r.next(); if (s > fs) { fs = s; fb = t; } }
      });
      if (best) return { t: best };
      if (VIRT[subj]) { stats.virt += cnt; return { t: null, cover: VIRT[subj] }; }
      if (fb) { stats.cover++; return { t: fb, cover: 'oos' }; }
      stats.guest += cnt; stats.gap[subj] = (stats.gap[subj] || 0) + cnt; return { t: null, cover: 'guest' };
    }
    const AUX = { Library: ['Librarian'], Guidance: ['Counsellor'], 'Life skills': ['Counsellor', 'Special Educator'] };
    order.forEach((sec) => {
      const ct = V.classTeacher(sid, sec.grade, sec.section); const band = V.gradeBand(sec.grade); const rw = ROLEW[band] || {};
      sec.plan.forEach(([subj, cnt]) => {
        let t = null; const forced = re[`${sec.key}|${subj}`]; const k = `${sec.i}|${subj}`;
        if (forced && staff.concat(support).some((x) => x.id === forced)) { t = staff.concat(support).find((x) => x.id === forced); stats.reassigned++; }
        else if (NONACAD.has(subj)) {
          t = V.sortBy(support.filter((x) => (AUX[subj] || []).includes(x.role) && room(x, cnt)), (x) => load[x.id] || 0)[0] || null;
          if (!t && subj === 'Clubs') covers[k] = 'coach';
          else if (!t && ct && room(ct, cnt)) t = ct;
          else if (!t) { t = V.sortBy(teachers.filter((x) => rw[x.role] >= 3 && room(x, cnt)), (x) => load[x.id] || 0)[0] || null; if (!t) covers[k] = subj === 'Library' ? 'library' : 'coach'; }
        } else { const p = pick(subj, band, cnt, ct); t = p.t; if (p.cover) covers[k] = p.cover; }
        if (t) { load[t.id] = (load[t.id] || 0) + cnt; assign[k] = t.id; }
      });
    });
    // placement
    const inv = roomsOf(sc); const invBy = {}; inv.forEach((x) => { invBy[x[0]] = x; });
    const rdem = {}; const RD = (ty) => rdem[ty] || (rdem[ty] = new Uint8Array(S));
    const roomTypeOf = (s, dbl) => (dbl && LABS[s] && invBy[LABS[s]] ? [LABS[s]] : (ROOMT[s] || []).filter((x) => invBy[x]));
    const freeType = (rts, slot) => rts.find((x) => RD(x)[slot] < invBy[x][1]);
    const grid = secs.map(() => new Array(S).fill(null));
    const runOK = (b, slot, add, max) => { const d = Math.floor(slot / N), p = slot % N; let k = add; for (let q = p - 1; q >= 0 && b[d * N + q] >= 0; q--) k++; for (let q = p + add; q < N && b[d * N + q] >= 0; q++) k++; return k <= max; };
    order.forEach((sec) => {
      const g = grid[sec.i]; const n = sec.n; const band = V.gradeBand(sec.grade); const SD = {}; const sd = (s) => SD[s] || (SD[s] = new Uint8Array(6));
      const toks = [];
      sec.plan.forEach(([subj, cnt]) => {
        const t = assign[`${sec.i}|${subj}`] || null; let c = cnt;
        let nd = cfg.labDouble && LABS[subj] && invBy[LABS[subj]] ? (band === 'Senior Secondary' && ['Physics', 'Chemistry', 'Biology'].includes(subj) ? 2 : 1) : 0;
        while (nd > 0 && c >= 3) { toks.push({ s: subj, t, d: true }); c -= 2; nd--; }
        for (let k = 0; k < c; k++) toks.push({ s: subj, t });
      });
      toks.sort((a, b) => (b.d ? 1 : 0) - (a.d ? 1 : 0) || (load[b.t] || 0) - (load[a.t] || 0));
      const place = (tk) => {
        const tb = tk.t ? Bz(tk.t) : null; const tdc = tk.t ? DC(tk.t) : null; const span = tk.d ? 2 : 1; const rts = roomTypeOf(tk.s, tk.d);
        const scan = (lvl) => {
          let best = -1, bs = -1e9;
          for (let d = 0; d < 6; d++) {
            for (let p = 0; p <= n - span; p++) {
              const slot = d * N + p;
              if (g[slot] || (tk.d && (g[slot + 1] || p === 2 || p === 5))) continue;
              if (tb && lvl < 2 && (tb[slot] >= 0 || (tk.d && tb[slot + 1] >= 0))) { stats.rejected++; continue; }
              if (tb && lvl < 1 && (tdc[d] + span > cfg.maxDay || !runOK(tb, slot, span, cfg.maxConsec))) continue;
              const k = sd(tk.s)[d]; if (lvl < 1 && k >= (tk.d ? 1 : 2)) continue;
              let s = (k === 0 ? 6 : k === 1 ? 1 : -8) + r.next() * 0.6;
              if (p > 0 && g[slot - 1] && g[slot - 1].s === tk.s) s -= 3;
              if (tk.s === 'Physical Education' && cfg.gamesLast) s += p === n - 1 ? 6 : p >= n - 2 ? 3 : -2;
              if (CORE.has(tk.s) && p < 4) s += 2;
              if (NONACAD.has(tk.s)) s += p >= 4 ? 2 : -1;
              if (rts.length && (!freeType(rts, slot) || (tk.d && !freeType(rts, slot + 1)))) { if (lvl < 1) continue; s -= 7; }
              if (s > bs) { bs = s; best = slot; }
            }
          }
          return best;
        };
        let slot = scan(0); if (slot < 0) { slot = scan(1); if (slot >= 0) stats.soft++; }
        if (slot < 0) { slot = scan(2); if (slot >= 0) stats.hard++; }
        if (slot < 0) { if (tk.d) { place({ s: tk.s, t: tk.t }); place({ s: tk.s, t: tk.t }); } return; }
        for (let q = 0; q < span; q++) {
          const cell = { s: tk.s, t: tk.t, dbl: !!tk.d, cover: covers[`${sec.i}|${tk.s}`] || null };
          if (tb) { if (tb[slot + q] >= 0) cell.clash = true; else tb[slot + q] = sec.i; }
          g[slot + q] = cell; stats.placed++;
          if (rts.length) { const ty = freeType(rts, slot + q) || rts[0]; RD(ty)[slot + q]++; cell.rt = ty; }
        }
        if (tdc) tdc[Math.floor(slot / N)] += span; sd(tk.s)[Math.floor(slot / N)]++; if (tk.d) stats.doubles++;
      };
      toks.forEach(place);
    });
    // repair: swap a clashing period with another period of the same class where both teachers are free
    secs.forEach((sec) => {
      const g = grid[sec.i];
      for (let a = 0; a < S; a++) {
        const c = g[a]; if (!c || !c.clash || c.dbl) continue;
        for (let b = 0; b < S; b++) {
          const o = g[b]; if (b === a || !o || o.dbl || o.clash || o.s === c.s) continue;
          if (busy[c.t] && busy[c.t][b] >= 0) continue;
          if (o.t && busy[o.t] && busy[o.t][a] >= 0) continue;
          if (o.t) { busy[o.t][b] = -1; busy[o.t][a] = sec.i; }
          busy[c.t][b] = sec.i; delete c.clash; g[a] = o; g[b] = c; stats.repaired++; break;
        }
      }
    });
    // repair 2: hand a still-clashing period to a free colleague from the same department
    secs.forEach((sec) => grid[sec.i].forEach((c, a) => {
      if (!c || !c.clash) return; const fam = FAM[c.s] || [c.s];
      const ld = (x) => Array.from(busy[x.id] || []).filter((v) => v >= 0).length; const freeAt = (x) => x.id !== c.t && (!busy[x.id] || busy[x.id][a] < 0) && ld(x) < CAP + 2;
      const rw = ROLEW[V.gradeBand(sec.grade)] || {};
      let alt = V.sortBy(staff.filter((x) => freeAt(x) && (x.subject === c.s || fam.includes(x.subject))), ld)[0];
      if (!alt) { alt = V.sortBy(teachers.filter((x) => freeAt(x) && rw[x.role] >= 1), ld)[0]; if (alt) c.cover = 'oos'; }
      if (!alt) return; c.t = alt.id; delete c.clash; Bz(alt.id)[a] = sec.i; stats.repaired++;
    }));
    stats.clashes = V.sum(secs, (sec) => grid[sec.i].filter((c) => c && c.clash).length);
    // rooms
    const roomUse = {}; inv.forEach(([nm, c]) => { for (let k = 1; k <= c; k++) roomUse[inst(nm, c, k)] = { type: nm, kind: inv.find((x) => x[0] === nm)[2], cap: inv.find((x) => x[0] === nm)[3], use: new Uint8Array(S), by: {} }; });
    for (let slot = 0; slot < S; slot++) {
      const dem = {};
      secs.forEach((sec) => {
        const c = grid[sec.i][slot]; if (!c) return; const rts = roomTypeOf(c.s, c.dbl);
        for (const ty of c.rt ? [c.rt, ...rts.filter((x) => x !== c.rt)] : rts) { const cnt = invBy[ty][1]; const k = (dem[ty] || 0) + 1; if (k <= cnt) { dem[ty] = k; c.room = inst(ty, cnt, k); const ru = roomUse[c.room]; ru.use[slot]++; ru.by[c.s] = (ru.by[c.s] || 0) + 1; return; } }
        c.room = homeRoom(sec); if (rts.length) { stats.roomClash++; stats.ovBy[rts[0]] = (stats.ovBy[rts[0]] || 0) + 1; c.roomNote = `${rts[0]} full — held in class`; }
      });
    }
    // manual overrides
    const ov = kvo('ttOverrides')[sid] || {};
    Object.entries(ov).forEach(([k, o]) => {
      const [gr, se, sl] = k.split('|'); const slot = +sl; const sec = secs.find((x) => x.grade === gr && x.section === se); if (!sec || slot >= S) return;
      const old = grid[sec.i][slot]; if (old && old.t && busy[old.t] && busy[old.t][slot] === sec.i) busy[old.t][slot] = -1;
      const cell = { s: o.s, t: o.t || null, room: o.room || (old && old.room) || homeRoom(sec), ov: true };
      if (o.t) { const b = Bz(o.t); if (b[slot] >= 0 && b[slot] !== sec.i) cell.clash = true; else b[slot] = sec.i; }
      grid[sec.i][slot] = cell;
    });
    const loads = {}; Object.keys(busy).forEach((id) => { loads[id] = busy[id].reduce((a, x) => a + (x >= 0 ? 1 : 0), 0); });
    // soft-constraint score
    let pen = 0;
    Object.keys(busy).forEach((id) => { const b = busy[id]; for (let d = 0; d < 6; d++) { let c = 0, run = 0, mx = 0; for (let p = 0; p < N; p++) { if (b[d * N + p] >= 0) { c++; run++; mx = Math.max(mx, run); } else run = 0; } if (c > cfg.maxDay) pen += 1.2 * (c - cfg.maxDay); if (mx > cfg.maxConsec) pen += 0.8; } });
    secs.forEach((sec) => { for (let d = 0; d < 6; d++) { const cnt = {}; for (let p = 0; p < sec.n; p++) { const c = grid[sec.i][d * N + p]; if (c) { cnt[c.s] = (cnt[c.s] || 0) + 1; if (cfg.gamesLast && c.s === 'Physical Education' && p < sec.n - 2) pen += 0.15; } } Object.values(cnt).forEach((v) => { if (v > 2) pen += 0.5; }); } });
    pen += stats.roomClash * 0.25 + stats.clashes * 3 + stats.soft * 0.05;
    const score = +V.clamp(100 - (pen / Math.max(1, secs.length)) * 6.5, 62, 99.4).toFixed(1);
    return { sid, cfg, N, S, secs, grid, busy, loads, assign, roomUse, stats, score, inv };
  }

  /* -------------------------------------------------------------- public API */
  V.timetableOf = (sid, grade, section) => {
    const B = school(sid); const sec = B.secs.find((x) => x.grade === String(grade) && x.section === section); if (!sec) return { schoolId: sid, days: [] };
    const bl = bell(sec.n);
    return { schoolId: sid, grade: String(grade), section, bell: bl, homeRoom: homeRoom(sec), days: DAYS.map((day, d) => ({ day, periods: bl.filter((b) => b.no).map((b) => { const c = B.grid[sec.i][d * B.N + b.no - 1]; return { no: b.no, start: b.start, end: b.end, subject: c ? c.s : 'Free', teacherId: c ? c.t : null, teacherName: tName(c), room: c ? c.room : homeRoom(sec), lab: !!(c && c.dbl), clash: !!(c && c.clash), override: !!(c && c.ov), guest: !!(c && c.cover === 'guest'), outOfSubject: !!(c && c.cover === 'oos') }; }) })) };
  };
  V.teacherWeek = (id) => {
    const t = V.db.get('staff', id); if (!t) return { staffId: id, days: [], load: 0, free: 0 };
    const B = school(t.schoolId); const b = B.busy[id]; const bl = bell(B.N); const per = bl.filter((x) => x.no);
    const days = DAYS.map((day, d) => ({ day, periods: per.map((x) => { const slot = d * B.N + x.no - 1; const si = b ? b[slot] : -1; if (si < 0) return null; const sec = B.secs[si]; const c = B.grid[si][slot]; return { no: x.no, start: x.start, end: x.end, subject: c ? c.s : '', grade: sec.grade, section: sec.section, cls: V.fmt.cls(sec.grade, sec.section), room: c ? c.room : homeRoom(sec), lab: !!(c && c.dbl) }; }) }));
    let maxRun = 0; days.forEach((d) => { let run = 0; d.periods.forEach((p) => { run = p ? run + 1 : 0; maxRun = Math.max(maxRun, run); }); });
    const load = V.sum(days, (d) => d.periods.filter(Boolean).length);
    return { staffId: id, schoolId: t.schoolId, bell: bl, days, load, free: 6 * B.N - load, maxRun, perDay: days.map((d) => d.periods.filter(Boolean).length), classes: [...new Set(days.flatMap((d) => d.periods.filter(Boolean).map((p) => p.cls)))] };
  };

  /** Quality summary of a campus timetable (used by the generator and by other modules' dashboards). */
  V.timetableHealth = (sid) => {
    const B = school(sid); const ld = Object.values(B.loads); const q = quality(B);
    return { schoolId: sid, version: B.cfg.v, score: B.score, clashes: B.stats.clashes, roomOverflows: B.stats.roomClash, overflowBy: B.stats.ovBy, outOfSubject: B.stats.cover, guestPeriods: B.stats.guest, gap: B.stats.gap, labDoubles: B.stats.doubles, teachers: ld.length, avgLoad: +V.avg(ld, (x) => x).toFixed(1), maxLoad: Math.max(0, ...ld), over32: ld.filter((x) => x > 32).length, checks: q };
  };
  function quality(B) {
    const N = B.N; let dayOver = 0, runOver = 0, triple = 0, pe = 0, peLate = 0;
    Object.values(B.busy).forEach((b) => { for (let d = 0; d < 6; d++) { let c = 0, run = 0, mx = 0; for (let p = 0; p < N; p++) { if (b[d * N + p] >= 0) { c++; run++; mx = Math.max(mx, run); } else run = 0; } if (c > B.cfg.maxDay) dayOver++; if (mx > B.cfg.maxConsec) runOver++; } });
    B.secs.forEach((sec) => { for (let d = 0; d < 6; d++) { const cnt = {}; for (let p = 0; p < sec.n; p++) { const c = B.grid[sec.i][d * N + p]; if (!c) continue; cnt[c.s] = (cnt[c.s] || 0) + 1; if (c.s === 'Physical Education') { pe++; if (p >= sec.n - 2) peLate++; } } Object.values(cnt).forEach((v) => { if (v > 2) triple++; }); } });
    return [
      { k: 'Teacher double-booked', v: B.stats.clashes, hard: true, ok: B.stats.clashes === 0, sub: `${B.stats.repaired} resolved by swaps` },
      { k: 'Periods with guest faculty', v: B.stats.guest, ok: B.stats.guest === 0, sub: 'no free specialist on staff' },
      { k: `Teacher over ${B.cfg.maxDay} periods a day`, v: dayOver, ok: dayOver === 0, sub: 'teacher-days' },
      { k: `More than ${B.cfg.maxConsec} periods in a row`, v: runOver, ok: runOver === 0, sub: 'teacher-days' },
      { k: 'Same subject 3+ times a day', v: triple, ok: triple === 0, sub: 'class-days' },
      { k: 'Lab double periods placed', v: B.stats.doubles, ok: true, sub: 'Physics, Chemistry, Biology, CS, Science' },
      { k: 'PE in the last two periods', v: pe ? Math.round((peLate / pe) * 100) + '%' : '—', ok: !B.cfg.gamesLast || peLate / Math.max(1, pe) >= 0.4, sub: `${peLate} of ${pe} PE periods` },
      { k: 'Lab or room full → held in class', v: B.stats.roomClash, ok: B.stats.roomClash < 10, sub: 'room overflows' },
      { k: 'Taught outside specialisation', v: B.stats.cover, ok: B.stats.cover < 6, sub: 'class–subject pairs (staffing gap)' },
    ];
  }

  /* ------------------------------------------------------------ substitution */
  const subsState = () => { const s = V.kv('ttSubs', { d: V.iso(V.today), a: {}, n: {} }); if (s.d !== V.iso(V.today)) { s.d = V.iso(V.today); s.a = {}; s.n = {}; V.save(); } return s; };
  const awayToday = (sid) => V.db.where('staff', (s) => s.schoolId === sid && TEACH.includes(s.role) && ['Leave', 'A', 'OD'].includes(s.today));
  const monthSubs = (t) => (V.hash(t.id + 'subs' + V.today.getMonth()) % 6) + Object.values(subsState().a).filter((x) => x === t.id).length;
  function subsPlan(sid) {
    const B = school(sid); const d = todayIdx(); const st = subsState(); const bl = bell(B.N).filter((x) => x.no);
    const away = awayToday(sid); const present = V.db.where('staff', (s) => s.schoolId === sid && TEACH.includes(s.role) && s.today === 'P');
    const rows = [];
    away.forEach((t) => { const b = B.busy[t.id]; if (!b) return; for (let p = 0; p < B.N; p++) { const slot = d * B.N + p; const si = b[slot]; if (si < 0) continue; const sec = B.secs[si]; const c = B.grid[si][slot]; rows.push({ id: `${t.id}|${p}`, sid, absent: t, p, slot, sec, cls: V.fmt.cls(sec.grade, sec.section), subj: c.s, room: c.room, time: `${bl[p].start}–${bl[p].end}` }); } });
    rows.sort((a, b) => a.p - b.p || V.gradeIndex(b.sec.grade) - V.gradeIndex(a.sec.grade));
    const taken = {}; Object.entries(st.a).forEach(([k, v]) => { const p = k.split('|')[1]; taken[`${v}|${p}`] = true; });
    const todayLoad = (id) => { const b = B.busy[id]; let c = 0; if (b) for (let p = 0; p < B.N; p++) if (b[d * B.N + p] >= 0) c++; return c + Object.values(st.a).filter((x) => x === id).length; };
    const cands = (row) => present.map((c) => {
      const mine = st.a[row.id] === c.id; const b = B.busy[c.id]; if (b && b[row.slot] >= 0) return null; if (taken[`${c.id}|${row.p}`] && !mine) return null;
      const tl = todayLoad(c.id); if (tl >= cfgOf(sid).maxDay + 1 && !mine) return null;
      const fam = FAM[row.subj] || [row.subj]; const why = [`Free in P${row.p + 1}`]; let sc = 0;
      if (c.subject === row.subj) { sc += 40; why.push(`Teaches ${row.subj}`); } else if (fam.includes(c.subject)) { sc += 25; why.push(`${c.subject} · same department`); }
      const teachesCls = b && Array.from(b).some((x) => x === row.sec.i); if (teachesCls) { sc += 15; why.push(`Already teaches ${row.cls}`); }
      const rw = (ROLEW[V.gradeBand(row.sec.grade)] || {})[c.role] || 0; sc += rw * 3; if (!teachesCls && rw >= 3) why.push(`${c.role} for this wing`);
      const ms = monthSubs(c); sc -= ms * 6 + tl * 3; if (why.length < 2) why.push(`${c.subject || c.role}`); why.push(`${ms} sub${ms === 1 ? '' : 's'} this month`, `${tl} periods today`);
      return { t: c, sc, why };
    }).filter(Boolean).sort((a, b) => b.sc - a.sc);
    rows.forEach((row) => {
      const all = cands(row); row.alts = all.slice(0, 5);
      if (st.a[row.id]) { row.sub = V.db.get('staff', st.a[row.id]); row.assigned = true; const m = all.find((x) => x.t.id === st.a[row.id]); row.why = m ? m.why : ['', 'Assigned by you']; }
      else if (all[0]) { row.sub = all[0].t; row.why = all[0].why; taken[`${all[0].t.id}|${row.p}`] = true; }
      row.notified = !!st.n[row.id];
    });
    return rows;
  }
  const allSubsRows = () => (V.isGroup() ? V.schools() : [V.school()]).flatMap((s) => subsPlan(s.id));
  function assignRows(rows) { const st = subsState(); let n = 0; rows.forEach((r) => { if (r.sub && !st.a[r.id]) { st.a[r.id] = r.sub.id; n++; } }); V.save(); return n; }

  /* ----------------------------------------------------------------- styles */
  V.css('timetable', `
    .tt-pick{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .tt-pick .sel{width:auto;min-width:96px;height:36px;font-size:13px;border-radius:11px}
    .tt-wrap{overflow-x:auto;padding:4px 14px 16px}
    .tt-grid{width:100%;border-collapse:separate;border-spacing:5px;table-layout:fixed;min-width:820px}
    .tt-grid.sm{min-width:660px}.tt-grid.sm td.tt-t{width:60px}.tt-grid.sm .tt-c{padding:6px 7px 6px 9px}.tt-grid.sm .tt-c b{font-size:12px}
    .tt-grid th{font-size:12px;font-weight:600;color:var(--ink-2);text-align:left;padding:2px 8px}
    .tt-grid th.today{color:var(--brand-ink)}
    .tt-grid td{vertical-align:top;padding:0}
    .tt-grid td.tt-t{width:78px;font-size:11.5px;color:var(--ink-3);padding:7px 4px 0 6px;line-height:1.25}
    .tt-grid td.tt-t b{display:block;color:var(--ink);font-size:12.5px;font-weight:600}
    .tt-c{position:relative;display:block;width:100%;text-align:left;border-radius:10px;padding:7px 9px 7px 11px;min-height:60px;background:color-mix(in srgb,var(--c) 10%,var(--panel));box-shadow:inset 3px 0 0 var(--c);cursor:pointer;transition:background .15s}
    .tt-c:hover{background:color-mix(in srgb,var(--c) 17%,var(--panel))}
    .tt-c b{display:block;font-size:12.5px;font-weight:620;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tt-c .tn{display:block;font-size:11.5px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-align:left}
    .tt-c .tn:hover{color:var(--brand-ink);text-decoration:underline}
    .tt-c small{display:block;font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tt-c .tag{position:absolute;top:6px;right:6px;font-size:10px;font-weight:640;padding:0 5px;border-radius:5px;background:var(--panel);color:var(--ink-3)}
    .tt-c.empty{background:var(--panel-2);box-shadow:none;cursor:default}
    .tt-c.clash{box-shadow:inset 3px 0 0 var(--bad),0 0 0 1.5px var(--bad)}
    .tt-c.sub{box-shadow:inset 3px 0 0 var(--brand),0 0 0 1.5px color-mix(in srgb,var(--brand) 55%,transparent)}
    .tt-brk td.bk div{background:var(--panel-2);border-radius:8px;font-size:11.5px;color:var(--ink-3);padding:4px 10px;text-align:center}
    .tt-heat .heat .hc{aspect-ratio:auto;height:26px}.tt-heat .heat{gap:4px}.tt-heat .heat .hl{max-width:170px;overflow:hidden;text-overflow:ellipsis}
    .tt-con{display:flex;flex-direction:column;gap:14px}
    .tt-con .r{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .tt-con .r b{font-size:13px;font-weight:560}.tt-con .r small{display:block;font-size:11.5px;color:var(--ink-3)}
    .tt-steps{display:flex;flex-direction:column;gap:10px;margin-top:14px}
    .tt-step{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--ink-3);transition:color .2s}
    .tt-step i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--panel-2);flex:none}
    .tt-step.on{color:var(--ink)}.tt-step.on i{background:var(--ai-soft);color:var(--ai)}.tt-step.done{color:var(--ink-2)}.tt-step.done i{background:var(--good-soft);color:var(--good)}
    .tt-step em{margin-left:auto;font-style:normal;font-variant-numeric:tabular-nums;color:var(--ink-3);font-size:12px}
    .tt-meter{height:8px;border-radius:6px;background:var(--panel-3);overflow:hidden}.tt-meter i{display:block;height:100%;width:0;background:var(--brand);border-radius:inherit;transition:width .35s var(--ease-out)}
    .tt-q{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:0 22px;padding:10px 20px 2px}.tt-q>div{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--line);color:var(--ink-2)}
    .tt-why{font-size:12px;color:var(--ink-3);line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}
  `);

  /* ----------------------------------------------------------- grid builder */
  function gridHtml(bl, days, cellFn, o = {}) {
    const td = todayIdx();
    return `<div class="tt-wrap"><table class="tt-grid${o.compact ? ' sm' : ''}"><thead><tr><th style="width:${o.compact ? 60 : 78}px"></th>${days.map((d, i) => `<th class="${i === td && o.markToday !== false ? 'today' : ''}">${o.compact ? DAYS[i] : DAYL[i]}${i === td && o.markToday !== false ? ' · today' : ''}</th>`).join('')}</tr></thead><tbody>
      ${bl.map((b) => (b.no ? `<tr><td class="tt-t"><b>P${b.no}</b>${t12(b.start)}</td>${days.map((d, di) => `<td>${cellFn(d.periods[b.no - 1], di, b.no - 1)}</td>`).join('')}</tr>` : `<tr class="tt-brk"><td class="tt-t">${t12(b.start)}</td><td class="bk" colspan="${days.length}"><div>${V.esc(b.label)} · ${t12(b.start)}–${t12(b.end)}</div></td></tr>`)).join('')}
    </tbody></table></div>`;
  }
  const subOverlay = (sid) => { if (todayIdx() < 0) return {}; const out = {}; subsPlan(sid).forEach((r) => { if (r.assigned) out[`${r.sec.grade}|${r.sec.section}|${r.p}`] = r.sub; }); return out; };

  /* ================================================================= RENDER */
  const sel = { sid: null, grade: null, sec: null, teacher: null, roomSid: null };
  /* deep links (?class=&teacher=) apply once per real navigation, so pickers changed afterwards survive V.refresh() */
  let navSeq = 0, lastQ = null; window.addEventListener('hashchange', () => { navSeq++; }, true);
  function fixSel(ctx) {
    if (ctx && ctx.query && Object.keys(ctx.query).length) { const fresh = navSeq + location.hash !== lastQ; lastQ = navSeq + location.hash; if (!fresh) ctx = null; }
    if (!V.isGroup()) sel.sid = V.state.ui.school; if (!sel.sid || !V.schoolOf(sel.sid)) sel.sid = V.activeSchoolId();
    const sc = V.schoolOf(sel.sid);
    if (ctx && ctx.query.class) { const p = String(ctx.query.class).split('-'); const s = p.pop(); const g = p.join('-'); if (sc.grades.includes(g)) { sel.grade = g; sel.sec = s; } }
    if (!sel.grade || !sc.grades.includes(sel.grade)) { sel.grade = sc.grades.includes('8') ? '8' : sc.grades[sc.grades.length - 1]; sel.sec = 'B'; }
    if ('ABCDE'.indexOf(sel.sec) < 0 || 'ABCDE'.indexOf(sel.sec) >= sc.sections) sel.sec = 'A';
    if (ctx && ctx.query.teacher) sel.teacher = ctx.query.teacher;
    const t = sel.teacher && V.db.get('staff', sel.teacher); if (!t || t.schoolId !== sel.sid) { const B = school(sel.sid); sel.teacher = (V.sortBy(Object.entries(B.loads), (x) => -x[1])[0] || [])[0] || null; }
  }
  const campusSel = () => (V.isGroup() ? `<select class="sel" data-pick="sid">${V.schools().map((s) => `<option value="${s.id}" ${s.id === sel.sid ? 'selected' : ''}>${V.esc(s.short)}</option>`).join('')}</select>` : '');

  function freePair(B, room) {
    const ru = B.roomUse[room]; const bk = (kvo('ttBookings')[`${B.sid}|${room}`] || []).map((x) => x.slot);
    for (let d = 5; d >= 0; d--) for (let p = B.N - 2; p >= 0; p--) { const a = d * B.N + p; if (!ru.use[a] && !ru.use[a + 1] && !bk.includes(a) && !bk.includes(a + 1)) return [a, a + 1]; }
    return null;
  }
  const slotLabel = (B, a) => `${DAYS[Math.floor(a / B.N)]} P${(a % B.N) + 1}`;
  function insights(pg) {
    const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const rows = allSubsRows(); const open = rows.filter((r) => !r.assigned); const away = ids.flatMap((id) => awayToday(id));
    const over = []; ids.forEach((id) => { const B = school(id); Object.entries(B.loads).forEach(([tid, l]) => { const t = V.db.get('staff', tid); if (t && TEACH.includes(t.role) && l > 32) over.push({ t, l, B }); }); });
    const items = [];
    if (open.length) items.push({ tone: 'warn', text: `**${away.length} teacher${away.length === 1 ? ' is' : 's are'} away today**, leaving **${open.length} periods** uncovered. I’ve matched each to a free teacher — same subject first, then lowest substitution load this month.`, action: { label: 'Assign all suggestions', icon: 'check', run: () => { const n = assignRows(open); V.log(`Assigned ${n} AI-suggested substitutions`, { module: 'timetable' }); V.refresh(); return `${n} periods covered — notify substitutes from the Substitution tab`; } }, secondary: { label: 'Review', go: 'timetable/substitution' } });
    else if (rows.length) items.push({ tone: 'good', text: `All **${rows.length} periods** of today’s absent teachers are covered. ${rows.filter((r) => !r.notified).length} substitutes still need the app notification.`, action: { label: 'Notify substitutes', icon: 'send', run: () => notifySubs(rows) } });
    const hire = kvo('ttHiring');
    const gaps = ids.map((id) => ({ id, B: school(id) })).filter((x) => x.B.stats.guest > 0 && !hire[x.id]);
    if (gaps.length) {
      const g = V.sortBy(gaps, (x) => -x.B.stats.guest)[0]; const top = V.sortBy(Object.entries(g.B.stats.gap), (x) => -x[1]).slice(0, 3); const n = Math.max(1, Math.ceil(g.B.stats.guest / 28));
      items.push({ tone: 'warn', text: `**${sname(g.id)} is short of ${n} teacher${n > 1 ? 's' : ''}.** ${g.B.stats.guest} periods a week have no free specialist (${top.map(([k, v]) => `${k} ${v}`).join(', ')}) and run with guest faculty; ${g.B.stats.cover} class–subject pairs are taught outside specialisation.`, action: { label: 'Raise requisition', icon: 'user-plus', run: () => raiseHiring(g.id, g.B, n, top) }, secondary: { label: 'Teacher loads', go: 'timetable/teacher' } });
    }
    if (over.length) { const o = V.sortBy(over, (x) => -x.l)[0]; items.push({ tone: 'info', text: `**${over.length} teacher${over.length > 1 ? 's carry' : ' carries'} more than 32 periods a week** (norm 30–32). ${short(o.t.name)} teaches ${o.l}. I can hand one class to a colleague in the same subject with spare load.`, action: { label: 'Rebalance load', icon: 'scale', run: () => rebalance(over) }, secondary: { label: 'Teacher loads', go: 'timetable/teacher' } }); }
    const B0 = school(ids[0]); const labs = Object.entries(B0.roomUse).filter(([, r]) => r.kind === 'Lab'); const lo = V.sortBy(labs, ([, r]) => r.use.reduce((a, x) => a + x, 0))[0];
    const pair = lo && freePair(B0, lo[0]);
    if (lo && pair) { const u = lo[1].use.reduce((a, x) => a + x, 0); items.push({ tone: 'info', text: `**${lo[0]}** at ${sname(ids[0])} is used only **${u} of ${B0.S} periods** (${Math.round((u / B0.S) * 100)}%). ${slotLabel(B0, pair[0])}–P${(pair[1] % B0.N) + 1} is free — a good slot for an Olympiad or ATL tinkering club.`, action: { label: 'Book Olympiad slot', icon: 'calendar', run: () => { const bk = kvo('ttBookings'); const k = `${ids[0]}|${lo[0]}`; bk[k] = bk[k] || []; pair.forEach((s2) => bk[k].push({ slot: s2, purpose: 'Olympiad prep club', by: 'Vidyora AI' })); V.save(); V.log(`Booked ${lo[0]} (${slotLabel(B0, pair[0])}–P${(pair[1] % B0.N) + 1}) for Olympiad prep club`, { module: 'timetable', schoolId: ids[0] }); return `${lo[0]} booked for ${slotLabel(B0, pair[0])}–P${(pair[1] % B0.N) + 1}`; } }, secondary: { label: 'Rooms', go: 'timetable/rooms' } }); }
    V.ai.strip(pg.ai, items.slice(0, 4));
  }
  function raiseHiring(sid, B, n, top) {
    const h = kvo('ttHiring'); h[sid] = { at: Date.now(), n, subjects: top.map((x) => x[0]) }; V.save();
    const sc = V.schoolOf(sid);
    V.log(`Teacher requisition raised for ${sc.short}: ${n} post${n > 1 ? 's' : ''} (${top.map((x) => x[0]).join(', ')}) · ${B.stats.guest} periods/week on guest faculty`, { module: 'timetable', schoolId: sid });
    V.notify({ title: `Requisition: ${n} teacher${n > 1 ? 's' : ''} for ${sc.short}`, text: `${top.map((x) => x[0]).join(', ')} — ${B.stats.guest} periods a week are running with guest faculty. Sent to HR for approval.`, tone: 'warn', icon: 'user-plus', schoolId: sid, href: 'timetable/teacher' });
    V.refresh();
    return `Requisition for ${n} teacher${n > 1 ? 's' : ''} sent to HR`;
  }
  function rebalance(over) {
    let moved = 0; const notes = [];
    over.forEach(({ t, B }) => {
      const blocks = Object.entries(B.assign).filter(([, id]) => id === t.id).map(([k]) => { const [i, subj] = k.split('|'); return { sec: B.secs[+i], subj }; }).filter((x) => !NONACAD.has(x.subj));
      for (const bk of V.sortBy(blocks, (x) => V.gradeIndex(x.sec.grade))) {
        const fam = FAM[bk.subj] || [bk.subj];
        const mate = V.sortBy(V.db.where('staff', (x) => x.schoolId === t.schoolId && x.id !== t.id && x.role === t.role && (x.subject === bk.subj || fam.includes(x.subject)) && (B.loads[x.id] || 0) < 26), (x) => B.loads[x.id] || 0)[0];
        if (!mate) continue;
        const re = kvo('ttReassign'); re[t.schoolId] = re[t.schoolId] || {}; re[t.schoolId][`${bk.sec.key}|${bk.subj}`] = mate.id; moved++;
        notes.push(`${V.fmt.cls(bk.sec.grade, bk.sec.section)} ${bk.subj}: ${short(t.name)} → ${short(mate.name)}`); break;
      }
    });
    V.save();
    if (!moved) return 'No colleague in the same subject has spare load — consider a guest faculty slot';
    V.log(`Rebalanced teacher load: ${notes.join('; ')}`, { module: 'timetable' });
    V.notify({ title: `Teacher load rebalanced (${moved} change${moved > 1 ? 's' : ''})`, text: notes.slice(0, 2).join(' · '), tone: 'info', icon: 'scale', href: 'timetable/teacher' });
    V.refresh(); return `${moved} class${moved > 1 ? 'es' : ''} handed over · ${notes[0]}`;
  }
  function notifySubs(rows) {
    const st = subsState(); const list = rows.filter((r) => r.assigned && !st.n[r.id]); list.forEach((r) => { st.n[r.id] = Date.now(); }); V.save();
    const who = new Set(list.map((r) => r.sub.id));
    V.log(`Substitution notices sent to ${who.size} teachers (${list.length} periods)`, { module: 'timetable' });
    if (list.length) V.notify({ title: `${list.length} substitution periods arranged`, text: `${who.size} teachers notified on the staff app with class, room and lesson plan link.`, tone: 'good', icon: 'grid', href: 'timetable/substitution' });
    return list.length ? `${who.size} teachers notified for ${list.length} periods` : 'Everyone assigned has already been notified';
  }

  function render(root, ctx) {
    const tab = ctx.sub || 'class';
    fixSel(ctx);
    const rows = allSubsRows(); const open = rows.filter((r) => !r.assigned).length;
    const cfg = cfgOf(sel.sid);
    const pg = V.ui.page(root, {
      title: 'Smart <b>timetable</b>', sub: [`Timetable v${cfg.v}${cfg.publishedAt ? ' · published ' + V.fmt.date(cfg.publishedAt, 'short') : ' · session baseline'}`, `${DAYL[todayIdx()]} schedule live`],
      tabs: [{ id: 'class', label: 'Class timetable' }, { id: 'teacher', label: 'Teacher load' }, { id: 'substitution', label: 'Substitution', count: open || null }, { id: 'generator', label: 'AI generator' }, { id: 'rooms', label: 'Rooms & labs' }],
      tab,
      actions: [{ label: 'Print', icon: 'printer', kind: 'ghost', onClick: () => printClass() }, { label: 'Arrange substitutes', icon: 'sparkles', onClick: () => V.go('timetable/substitution') }],
    });
    insights(pg);
    if (tab === 'class') renderClass(pg);
    else if (tab === 'teacher') renderTeacher(pg);
    else if (tab === 'substitution') renderSubs(pg);
    else if (tab === 'generator') renderGen(pg);
    else if (tab === 'rooms') renderRooms(pg);
    else renderClass(pg);
    pg.body.addEventListener('change', (e) => { const k = e.target.dataset.pick; if (!k) return; sel[k] = e.target.value; if (k === 'sid') { sel.teacher = null; fixSel(); } else if (k === 'grade') { const sc = V.schoolOf(sel.sid); if ('ABCDE'.indexOf(sel.sec) >= sc.sections) sel.sec = 'A'; } V.refresh(); });
  }

  /* ------------------------------------------------------------ class view */
  function renderClass(pg) {
    const sc = V.schoolOf(sel.sid); const tt = V.timetableOf(sel.sid, sel.grade, sel.sec); const B = school(sel.sid);
    const label = V.fmt.cls(sel.grade, sel.sec); const ct = V.classTeacher(sel.sid, sel.grade, sel.sec);
    const cells = tt.days.flatMap((d) => d.periods); const subj = V.countBy(cells.filter((c) => c.subject !== 'Free'), (c) => c.subject);
    const tids = [...new Set(cells.map((c) => c.teacherId).filter(Boolean))];
    const subs = subOverlay(sel.sid); const td = todayIdx();
    const stream = V.streamOf(sel.grade, sel.sec);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Periods a week', value: cells.length, sub: `${tt.days.length} days × ${tt.days[0] ? tt.days[0].periods.length : 0} periods` },
      { label: 'Subjects', value: Object.keys(subj).length, sub: stream ? stream + ' stream' : V.gradeBand(sel.grade) },
      { label: 'Teachers', value: tids.length, sub: `class teacher ${ct ? short(ct.name) : '—'}` },
      { label: 'Lab & activity periods', value: cells.filter((c) => /Lab|Room|Field|Hall|Library/.test(c.room)).length, sub: `${cells.filter((c) => c.lab).length / 2} lab doubles` },
      { label: 'Clashes', value: cells.filter((c) => c.clash).length, sub: cells.filter((c) => c.override).length ? `${cells.filter((c) => c.override).length} manual edits` : 'clash-free', tone: cells.some((c) => c.clash) ? 'bad' : 'good' },
    ])}
      <div class="grid g-32 mt" style="grid-template-columns:minmax(0,3.2fr) minmax(260px,1fr);align-items:start">
        <section class="panel"><div class="panel-h"><div><h3>${V.esc(label)} · week</h3><p>${V.esc(sc.short)} · home room ${V.esc(tt.homeRoom || '')} · tap a period to edit it</p></div><div class="tt-pick">${campusSel()}<select class="sel" data-pick="grade">${sc.grades.map((g) => `<option value="${g}" ${g === sel.grade ? 'selected' : ''}>${V.esc(V.fmt.grade(g))}</option>`).join('')}</select><select class="sel" data-pick="sec">${'ABCDE'.slice(0, sc.sections).split('').map((x) => `<option value="${x}" ${x === sel.sec ? 'selected' : ''}>Section ${x}</option>`).join('')}</select></div></div>
          ${gridHtml(tt.bell, tt.days, (c, di, p) => { if (!c) return ''; const t = c.teacherId ? V.db.get('staff', c.teacherId) : null; const sb = di === td ? subs[`${sel.grade}|${sel.sec}|${p}`] : null; return `<div class="tt-c ${c.clash ? 'clash' : ''} ${sb ? 'sub' : ''}" style="--c:${col(c.subject)}" data-act="cell" data-d="${di}" data-p="${p}">${c.lab ? '<span class="tag">LAB</span>' : c.override ? '<span class="tag">EDIT</span>' : ''}<b>${V.esc(c.subject)}</b>${sb ? `<button type="button" class="tn" data-act="staff" data-id="${sb.id}">Sub: ${V.esc(short(sb.name))}</button>` : t ? `<button type="button" class="tn" data-act="staff" data-id="${t.id}">${V.esc(short(t.name))}</button>` : `<span class="tn"${c.guest ? ' style="color:var(--warn)"' : ''}>${V.esc(c.teacherName)}</span>`}<small>${V.esc(c.room)}${c.clash ? ' · clash' : ''}</small></div>`; })}
        </section>
        <div class="stack">
          ${V.ui.panel({ title: 'Periods per subject', sub: 'Weekly allocation (CBSE scheme)', body: '<div id="tt-sd"></div>' })}
          ${V.ui.panel({ title: 'Teachers of this class', flush: true, body: `<div class="list">${V.sortBy(tids.map((id) => V.db.get('staff', id)).filter(Boolean), (t) => -(B.loads[t.id] || 0)).map((t) => { const ss = [...new Set(cells.filter((c) => c.teacherId === t.id).map((c) => c.subject))].join(', '); const l = B.loads[t.id] || 0; return `<div class="li clk" data-act="staff" data-id="${t.id}">${V.ui.avatar(t.name, { size: 32 })}<div class="t"><b class="ellip">${V.esc(t.name)}</b><small class="ellip">${V.esc(ss)} · ${t.role}</small></div>${V.ui.badge(`${l}/wk`, l > 32 ? 'warn' : l < 20 ? 'info' : 'neutral', { dot: false })}</div>`; }).join('')}</div>` })}
        </div>
      </div>`;
    V.chart.hbar(pg.body.querySelector('#tt-sd'), { items: V.sortBy(Object.entries(subj), (x) => -x[1]).map(([k, v]) => ({ label: k, value: v, color: col(k) })), fmt: (v) => v + ' / wk' });
    V.bind(pg.body, {
      staff: (b) => V.openStaff(b.dataset.id),
      cell: (b) => editCell(sel.sid, sel.grade, sel.sec, +b.dataset.d, +b.dataset.p),
    });
  }
  function editCell(sid, grade, section, d, p) {
    const B = school(sid); const sec = B.secs.find((x) => x.grade === grade && x.section === section); const slot = d * B.N + p; const c = B.grid[sec.i][slot] || {};
    const subjects = fit(PLAN[planKey(grade, section)], sec.n * 6).map((x) => x[0]);
    const staff = V.sortBy(V.db.where('staff', (x) => x.schoolId === sid && TEACH.includes(x.role)), (x) => x.name);
    const free = (id) => { const b = B.busy[id]; return !b || b[slot] < 0 || b[slot] === sec.i; };
    V.ui.form({
      title: `Edit ${V.fmt.cls(grade, section)} · ${DAYL[d]} P${p + 1}`, sub: `Currently ${c.s || 'free'}${c.t ? ' with ' + (V.db.get('staff', c.t) || {}).name : ''} · ${c.room || homeRoom(sec)}. Teachers marked “busy” are teaching elsewhere then.`,
      voiceSample: 'subject Mathematics teacher Mrs Sharma room Composite Science Lab 1',
      values: { s: c.s, t: c.t, room: c.room },
      fields: [
        { key: 's', label: 'Subject', type: 'select', options: subjects, required: true, aliases: ['subject', 'paper', 'vishay'] },
        { key: 't', label: 'Teacher', type: 'select', options: staff.map((x) => ({ value: x.id, label: `${short(x.name)} · ${x.subject || x.role}${free(x.id) ? '' : ' (busy)'}` })), aliases: ['teacher', 'sir', 'madam', 'by'] },
        { key: 'room', label: 'Room', type: 'select', options: [homeRoom(sec), ...Object.keys(B.roomUse)], aliases: ['room', 'lab', 'in'] },
        { key: 'why', label: 'Reason (for the audit log)', placeholder: 'e.g. Swap with Science for practical week', span: 2, aliases: ['reason', 'because'] },
      ],
      submitLabel: 'Save period',
      onSubmit: (v) => {
        if (v.t && !free(v.t)) { const t = V.db.get('staff', v.t); V.toast(`${short(t.name)} is teaching another class in ${DAYS[d]} P${p + 1} — pick someone free`, { tone: 'warn' }); return false; }
        const ov = kvo('ttOverrides'); ov[sid] = ov[sid] || {}; ov[sid][`${grade}|${section}|${slot}`] = { s: v.s, t: v.t || null, room: v.room || null };
        V.save();
        V.log(`Timetable edit ${V.fmt.cls(grade, section)} ${DAYS[d]} P${p + 1}: ${c.s || 'Free'} → ${v.s}${v.why ? ' (' + v.why + ')' : ''}`, { module: 'timetable', schoolId: sid });
        V.toast(`${V.fmt.cls(grade, section)} ${DAYS[d]} P${p + 1} is now **${v.s}** — teacher and parents’ app updated`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  function printClass() {
    const tt = V.timetableOf(sel.sid, sel.grade, sel.sec); const sc = V.schoolOf(sel.sid); const ct = V.classTeacher(sel.sid, sel.grade, sel.sec);
    V.ui.print(`Timetable ${V.fmt.cls(sel.grade, sel.sec)}`, `<h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p style="color:#555;margin:4px 0 16px">Class ${V.esc(V.fmt.cls(sel.grade, sel.sec))} · Session ${V.session} · Class teacher ${V.esc(ct ? ct.name : '')} · Room ${V.esc(tt.homeRoom)}</p>
      <table style="font-size:11.5px"><tr><th>Period</th>${DAYS.map((d) => `<th>${d}</th>`).join('')}</tr>${tt.bell.map((b) => (b.no ? `<tr><td><b>P${b.no}</b><br>${b.start}–${b.end}</td>${tt.days.map((d) => { const c = d.periods[b.no - 1]; const t = c.teacherId ? V.db.get('staff', c.teacherId) : null; return `<td><b>${V.esc(c.subject)}</b><br><span style="color:#666">${V.esc(t ? short(t.name) : '')}</span><br><span style="color:#999">${V.esc(c.room)}</span></td>`; }).join('')}</tr>` : `<tr><td colspan="7" style="text-align:center;color:#777;background:#f6f6f6">${V.esc(b.label)} · ${b.start}–${b.end}</td></tr>`)).join('')}</table>`);
    V.log(`Printed timetable for ${V.fmt.cls(sel.grade, sel.sec)}`, { module: 'timetable', schoolId: sel.sid });
  }

  /* ---------------------------------------------------------- teacher view */
  function renderTeacher(pg) {
    const B = school(sel.sid); const sc = V.schoolOf(sel.sid);
    const teachers = V.db.where('staff', (x) => x.schoolId === sel.sid && TEACH.includes(x.role));
    const t = V.db.get('staff', sel.teacher) || teachers[0]; const w = V.teacherWeek(t.id);
    const rows = teachers.map((x) => ({ id: x.id, x, name: x.name, role: x.role, subject: x.subject || '—', load: B.loads[x.id] || 0, subs: monthSubs(x), classes: new Set(Array.from(B.busy[x.id] || []).filter((v) => v >= 0)).size }));
    const loads = rows.map((r) => r.load);
    const bins = [['< 22', (l) => l < 22], ['22–25', (l) => l >= 22 && l <= 25], ['26–29', (l) => l >= 26 && l <= 29], ['30–32 (norm)', (l) => l >= 30 && l <= 32], ['33–34', (l) => l >= 33 && l <= 34], ['35+', (l) => l >= 35]];
    pg.body.innerHTML = `${V.ui.kpis([
      { label: `${short(t.name)} · periods a week`, value: w.load, sub: w.load > 32 ? `${w.load - 32} above the 30–32 norm` : w.load < 24 ? `${30 - w.load} periods of spare capacity` : 'within the 30–32 norm', tone: w.load > 32 ? 'warn' : 'good' },
      { label: 'Free periods', value: w.free, sub: `${Math.max(...w.perDay)} max in a day` },
      { label: 'Longest run', value: w.maxRun, sub: 'consecutive periods' },
      { label: 'Classes taught', value: w.classes.length, sub: w.classes.slice(0, 4).join(', ') },
      { label: 'Substitutions (month)', value: monthSubs(t), sub: `school avg ${V.avg(rows, (r) => r.subs).toFixed(1)}` },
    ])}
      <div class="grid mt" style="grid-template-columns:minmax(0,3.2fr) minmax(260px,1fr);align-items:start">
        <section class="panel"><div class="panel-h"><div><h3>${V.esc(t.name)}</h3><p>${t.role}${t.subject ? ' · ' + V.esc(t.subject) : ''} · ${V.esc(sc.short)} · ${t.classTeacherOf ? 'class teacher ' + V.esc(t.classTeacherOf) : 'no class teachership'}</p></div><div class="tt-pick">${campusSel()}<select class="sel" data-pick="teacher" style="max-width:260px">${V.sortBy(teachers, (x) => x.name).map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${V.esc(short(x.name))} · ${V.esc(x.subject || x.role)}</option>`).join('')}</select>${V.ui.btn('Profile', { kind: 'soft', size: 'sm', icon: 'user', act: 'staff', id: t.id })}</div></div>
          ${gridHtml(w.bell, w.days, (c) => (c ? `<div class="tt-c" style="--c:${col(c.subject)}" data-act="cls" data-g="${c.grade}" data-s="${c.section}">${c.lab ? '<span class="tag">LAB</span>' : ''}<b>${V.esc(c.cls)}</b><span class="tn">${V.esc(c.subject)}</span><small>${V.esc(c.room)}</small></div>` : '<div class="tt-c empty"><small>Free</small></div>'))}
        </section>
        <div class="stack">${V.ui.panel({ title: 'Load across the staff room', sub: `${teachers.length} teachers · norm 30–32`, body: '<div class="chart" id="tl-h"></div>' })}
        ${V.ui.panel({ title: 'Daily spread', sub: 'Periods per day', body: '<div id="tl-d"></div>' })}</div>
      </div>
      <section class="panel mt" id="tl-t"></section>`;
    V.chart.bar(pg.body.querySelector('#tl-h'), { labels: bins.map((b) => b[0]), series: [{ name: 'Teachers', values: bins.map((b) => loads.filter(b[1]).length), colors: bins.map((b, i) => (i === 5 ? 'var(--s8)' : i === 3 ? 'var(--s3)' : 'var(--s1)')) }], height: 190 });
    V.chart.hbar(pg.body.querySelector('#tl-d'), { items: w.days.map((d, i) => ({ label: DAYL[i], value: w.perDay[i], color: w.perDay[i] > cfgOf(sel.sid).maxDay ? 'var(--s8)' : 'var(--s1)' })), max: B.N, fmt: (v) => `${v} / ${B.N}` });
    V.ui.table(pg.body.querySelector('#tl-t'), {
      rows, pageSize: 10, search: 'Search teacher or subject…', searchKeys: ['name', 'subject', 'role'], initialSort: { key: 'load', dir: -1 },
      filters: [{ key: 'role', label: 'All levels', options: ['PGT', 'TGT', 'PRT', 'NTT'] }, { key: 'band', label: 'Load', options: ['Over 32', 'Norm 26–32', 'Under 22'], test: (r, v) => (v === 'Over 32' ? r.load > 32 : v === 'Under 22' ? r.load < 22 : r.load >= 26 && r.load <= 32) }],
      columns: [
        { key: 'name', label: 'Teacher', sort: true, render: (r) => V.ui.who(r.name, `${r.role} · ${r.subject}`) },
        { key: 'load', label: 'Periods / week', sort: true, render: (r) => `<div class="row gap-s">${V.ui.progress(r.load / 36, { tone: r.load > 32 ? 'warn' : r.load < 20 ? 'info' : 'good', w: 70 })}<span class="num">${r.load}</span></div>` },
        { key: 'free', label: 'Free', align: 'r', sort: (r) => 48 - r.load, render: (r) => `<span class="num">${B.S - r.load}</span>` },
        { key: 'classes', label: 'Classes', align: 'r', sort: true, render: (r) => `<span class="num">${r.classes}</span>` },
        { key: 'subs', label: 'Subs this month', align: 'r', sort: true, render: (r) => `<span class="num">${r.subs}</span>` },
        { key: 'x', label: '', align: 'r', render: () => V.ui.btn('Open week', { kind: 'soft', size: 'xs', icon: 'grid', attrs: 'data-ract="wk"' }) },
      ],
      onRow: (r) => V.openStaff(r.id),
      actions: { wk: (r) => { sel.teacher = r.id; V.refresh(); } },
    });
    V.bind(pg.body, { staff: (b) => V.openStaff(b.dataset.id), cls: (b) => { sel.grade = b.dataset.g; sel.sec = b.dataset.s; V.go('timetable/class'); } });
  }

  /* -------------------------------------------------------- substitution */
  function renderSubs(pg) {
    const rows = allSubsRows(); const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const away = ids.flatMap((id) => awayToday(id)); const st = subsState();
    const assigned = rows.filter((r) => r.assigned); const subsBy = V.countBy(assigned, (r) => r.sub.id);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Teachers away', value: away.length, sub: `${away.filter((t) => t.today === 'Leave').length} leave · ${away.filter((t) => t.today === 'A').length} absent · ${away.filter((t) => t.today === 'OD').length} on duty` },
      { label: 'Periods to cover', value: rows.length, sub: `${DAYL[todayIdx()]}, ${V.fmt.date(V.today, 'short')}` },
      { label: 'Covered', value: rows.length ? assigned.length / rows.length : 1, fmt: 'pct', sub: `${rows.length - assigned.length} awaiting your nod`, tone: assigned.length === rows.length ? 'good' : 'bad' },
      { label: 'Substitutes notified', value: rows.filter((r) => r.notified).length, sub: `${new Set(assigned.map((r) => r.sub.id)).size} teachers involved` },
    ])}
      <div class="grid mt" style="grid-template-columns:minmax(0,3fr) minmax(260px,1fr);align-items:start">
        <div class="stack"><section class="panel" id="sb-t"></section>
          ${V.ui.panel({ title: 'Automations', sub: 'Rules that run without anyone asking', flush: true, body: '<div id="sb-auto"></div>' })}</div>
        <div class="stack">
          ${V.ui.panel({ title: 'Away today', sub: `${away.length} teacher${away.length === 1 ? '' : 's'}`, flush: true, body: `<div class="list" style="max-height:440px;overflow:auto">${away.length ? away.map((t) => { const n = rows.filter((r) => r.absent.id === t.id); return `<div class="li clk" data-act="staff" data-id="${t.id}">${V.ui.avatar(t.name, { size: 32 })}<div class="t"><b class="ellip">${V.esc(t.name)}</b><small class="ellip">${V.esc(t.subject || t.role)} · ${n.length} period${n.length === 1 ? '' : 's'}${V.isGroup() ? ' · ' + sname(t.schoolId) : ''}</small></div>${V.ui.badge(t.today === 'Leave' ? 'Leave' : t.today === 'A' ? 'Absent' : 'On duty', t.today === 'A' ? 'bad' : t.today === 'OD' ? 'neutral' : 'info', { dot: false })}</div>`; }).join('') : V.ui.empty('Full staff today', 'check-circle')}</div>` })}
          ${V.ui.panel({ title: 'Fairness check', sub: 'Most substitutions this month · AI avoids these first', body: '<div id="sb-f"></div>' })}
        </div>
      </div>`;
    drawAutos(pg.body.querySelector('#sb-auto'));
    const pool = ids.flatMap((id) => V.db.where('staff', (x) => x.schoolId === id && TEACH.includes(x.role))); const fair = V.sortBy(pool, (t) => -(monthSubs(t) * 10 + (subsBy[t.id] ? 1 : 0))).slice(0, 8);
    pg.body.querySelector('#sb-f').innerHTML = fair.length ? '' : V.ui.empty('Assign substitutes to see the spread', 'scale');
    if (fair.length) V.chart.hbar(pg.body.querySelector('#sb-f'), { items: fair.map((t) => ({ label: short(t.name), sub: subsBy[t.id] ? `+${subsBy[t.id]} today` : '', value: monthSubs(t), color: monthSubs(t) >= 6 ? 'var(--s8)' : 'var(--s3)' })), fmt: (v) => v + ' subs' });
    const host = pg.body.querySelector('#sb-t');
    host.innerHTML = `<div class="panel-h"><div><h3>Arrangement for ${DAYL[todayIdx()]}</h3><p>AI suggestion = free that period · same subject or department first · lowest substitution load this month</p></div><div class="row gap-s">${V.ui.btn('Print sheet', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'print' })}${V.ui.btn('Notify substitutes', { kind: 'soft', size: 'sm', icon: 'send', act: 'notify' })}${V.ui.btn('Assign all suggestions', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'all' })}</div></div><div id="sb-tt"></div>`;
    V.ui.table(host.querySelector('#sb-tt'), {
      rows, pageSize: 12, search: 'Search class, subject or teacher…', searchKeys: ['cls', 'subj', (r) => r.absent.name, (r) => (r.sub ? r.sub.name : '')], empty: 'No periods to cover today',
      filters: [...(V.isGroup() ? [{ key: 'sid', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'stt', label: 'All', options: ['Suggested', 'Assigned', 'Notified', 'No one free'], test: (r, v) => (v === 'Suggested' ? !r.assigned && !!r.sub : v === 'Assigned' ? r.assigned && !r.notified : v === 'Notified' ? r.notified : !r.sub) }],
      columns: [
        { key: 'p', label: 'Period', sort: true, render: (r) => `<div style="white-space:nowrap"><b style="font-weight:600">P${r.p + 1}</b><div class="muted" style="font-size:12px">${t12(r.time.split('–')[0])}</div></div>` },
        { key: 'cls', label: 'Class', render: (r) => `<div style="white-space:nowrap"><b style="font-weight:560">${V.esc(r.cls)}</b> <span class="ink2">${V.esc(r.subj)}</span><div class="muted" style="font-size:12px">${V.esc(r.room)}${V.isGroup() ? ' · ' + sname(r.sid) : ''}</div></div>` },
        { key: 'ab', label: 'Away', render: (r) => `<div style="white-space:nowrap"><span class="ink2">${V.esc(short(r.absent.name))}</span><div class="muted" style="font-size:12px">${r.absent.today === 'Leave' ? 'On leave' : r.absent.today === 'A' ? 'Absent' : 'On duty'}</div></div>` },
        { key: 'sub', label: 'Substitute', render: (r) => (r.sub ? `<div class="who">${V.ui.avatar(r.sub.name, { size: 28 })}<div style="min-width:0"><b>${V.esc(short(r.sub.name))}</b><div class="tt-why">${V.esc((r.why || []).slice(1, 3).join(' · '))}</div></div></div>` : '<span class="muted">No one free — merge with parallel section</span>') },
        { key: 'st', label: 'Status', render: (r) => (r.notified ? V.ui.badge('Notified', 'good') : r.assigned ? V.ui.badge('Assigned', 'info') : r.sub ? V.ui.badge('AI suggestion', 'ai') : V.ui.badge('Uncovered', 'bad')) },
        { key: 'x', label: '', align: 'r', render: (r) => `<div class="row gap-s" style="justify-content:flex-end">${r.alts && r.alts.length ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Pick another free teacher', attrs: 'data-ract="chg"' }) : ''}${r.sub && !r.assigned ? V.ui.btn('Assign', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="ok"' }) : ''}</div>` },
      ],
      onRow: (r) => r.sub && V.openStaff(r.sub.id),
      actions: {
        ok: (r) => { subsState().a[r.id] = r.sub.id; V.save(); V.log(`Substitute ${r.sub.name} assigned to ${r.cls} ${r.subj} (P${r.p + 1}) for ${r.absent.name}`, { module: 'timetable', schoolId: r.sid }); V.toast(`**${short(r.sub.name)}** takes ${r.cls} ${r.subj} in P${r.p + 1}`, { tone: 'good' }); V.refresh(); },
        chg: (r, el) => V.ui.menu(el, [{ header: `Free in P${r.p + 1} · best first` }, ...r.alts.map((a) => ({ label: short(a.t.name), sub: a.why.slice(1, 3).join(' · '), icon: 'user', on: r.sub && r.sub.id === a.t.id, run: () => { subsState().a[r.id] = a.t.id; delete subsState().n[r.id]; V.save(); V.log(`Substitute changed for ${r.cls} P${r.p + 1}: ${a.t.name}`, { module: 'timetable', schoolId: r.sid }); V.toast(`${r.cls} P${r.p + 1} → **${short(a.t.name)}**`, { tone: 'good' }); V.refresh(); } }))], { alignRight: true }),
      },
    });
    V.bind(pg.body, {
      staff: (b) => V.openStaff(b.dataset.id),
      all: () => { const n = assignRows(rows.filter((r) => !r.assigned)); V.log(`Assigned all ${n} AI-suggested substitutions`, { module: 'timetable' }); V.toast(n ? `${n} periods covered with AI suggestions` : 'Everything is already assigned', { tone: n ? 'good' : 'info' }); V.refresh(); },
      notify: () => { const msg = notifySubs(allSubsRows()); V.toast(msg, { tone: 'good' }); V.refresh(); },
      print: () => printSheet(allSubsRows()),
    });
    void st;
  }
  /* automations — kv ttAuto holds only {id: {at, effect}} of manual runs; scheduled runs are derived */
  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const loadCheck = () => { let over = 0, under = 0, n = 0; scopeIds().forEach((id) => { const B = school(id); V.db.where('staff', (x) => x.schoolId === id && TEACH.includes(x.role) && x.role !== 'NTT').forEach((t) => { const l = B.loads[t.id] || 0; n++; if (l > 32) over++; else if (l < 22) under++; }); }); return { over, under, n }; };
  const labDigest = () => { const L = scopeIds().flatMap((id) => { const B = school(id); return Object.entries(B.roomUse).filter(([, r]) => r.kind === 'Lab').map(([nm, r]) => ({ id, nm, u: r.use.reduce((a, x) => a + x, 0), S: B.S })); }); if (!L.length) return null; const lo = V.sortBy(L, (x) => x.u / x.S)[0]; return { pct: Math.round((V.sum(L, (x) => x.u) / V.sum(L, (x) => x.S)) * 100), lo, n: L.length }; };
  const TT_AUTO = [
    { id: 'arr', name: 'Match substitutes', when: 'School days · 07:15, once staff attendance closes · you confirm', def: [7, 15, 0],
      prev: () => { const r = allSubsRows(); return `${r.filter((x) => x.sub).length} of ${r.length} periods matched · ${r.filter((x) => x.assigned).length} confirmed so far`; },
      run: () => { const n = assignRows(allSubsRows().filter((x) => !x.assigned)); return n ? `${n} period${n === 1 ? '' : 's'} covered with AI matches` : 'every period already covered'; } },
    { id: 'ntf', name: 'Notify substitutes', when: 'School days · 07:30 · staff app and SMS', def: [7, 30, 0],
      prev: () => { const r = allSubsRows(); const n = r.filter((x) => x.notified).length; return n ? `${n} substitutes notified` : 'nothing confirmed yet — sends as soon as you confirm'; },
      run: () => notifySubs(allSubsRows()) },
    { id: 'load', name: 'Weekly load check', when: 'Mondays · 08:00 · report to the Vice Principal', def: [8, 0, -5],
      prev: () => { const c = loadCheck(); return `${c.over} above 32 periods · ${c.under} below 22`; },
      run: () => { const c = loadCheck(); V.notify({ title: 'Weekly teacher-load report', text: `${c.n} teachers checked — ${c.over} above the 32-period norm, ${c.under} below 22. Rebalancing suggestions are on Teacher load.`, tone: c.over ? 'warn' : 'info', icon: 'scale', href: 'timetable/teacher' }); return `${c.n} teachers checked · ${c.over} above 32 · ${c.under} below 22 · report sent`; } },
    { id: 'lab', name: 'Lab utilisation digest', when: 'Fridays · 15:00 · to heads of department', def: [15, 0, -1],
      prev: () => { const d = labDigest(); return d ? `labs in use ${d.pct}% of periods · lowest ${d.lo.nm}` : 'no labs on this campus'; },
      run: () => { const d = labDigest(); return d ? `${d.n} labs in use ${d.pct}% of periods · ${d.lo.nm} (${sname(d.lo.id)}) lowest at ${Math.round((d.lo.u / d.lo.S) * 100)}% — digest sent to HoDs` : 'no labs on this campus'; } },
  ];
  function drawAutos(el) {
    if (!el) return; const st = kvo('ttAuto');
    el.innerHTML = `<div class="list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">${TT_AUTO.map((a) => { const r = st[a.id]; const at = r ? r.at : V.at(a.def[0], a.def[1], a.def[2]); return `<div class="li"><span class="ico ai">${V.icon('workflow', 16)}</span><div class="t"><b>${V.esc(a.name)}</b><small>${V.esc(a.when)}</small><small>Last run ${V.fmt.dt(at)} · ${V.esc(r ? r.effect : a.prev())}</small><div style="margin-top:8px">${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'auto', id: a.id })}</div></div></div>`; }).join('')}</div>`;
    V.bind(el, { auto: async (b) => { const a = TT_AUTO.find((x) => x.id === b.dataset.id); if (!a) return; b.classList.add('busy'); await V.ai.think(500, 900); const eff = a.run(); kvo('ttAuto')[a.id] = { at: Date.now(), effect: eff }; V.save(); V.log(`Automation “${a.name}” run manually — ${eff}`, { module: 'timetable' }); V.toast(`**${a.name}** — ${eff}`, { tone: 'ai' }); V.refresh(); } });
  }
  function printSheet(rows) {
    const by = V.groupBy(rows, (r) => r.sid);
    V.ui.print('Substitution arrangement', Object.entries(by).map(([sid, rs]) => { const sc = V.schoolOf(sid); return `<div style="page-break-after:always"><h2>${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p style="color:#555;margin:4px 0 14px">Arrangement (substitution) register · ${V.fmt.date(V.today, 'long')}</p><table><tr><th>Period</th><th>Class</th><th>Subject</th><th>Room</th><th>Teacher away</th><th>Substitute</th><th>Signature</th></tr>${rs.map((r) => `<tr><td>P${r.p + 1} · ${r.time}</td><td>${V.esc(r.cls)}</td><td>${V.esc(r.subj)}</td><td>${V.esc(r.room)}</td><td>${V.esc(r.absent.name)}</td><td><b>${V.esc(r.sub ? r.sub.name : '— merge —')}</b>${r.assigned ? '' : ' (suggested)'}</td><td style="width:110px"></td></tr>`).join('')}</table><p style="margin-top:30px;display:flex;justify-content:space-between"><span>Timetable in-charge</span><span>Vice Principal</span></p></div>`; }).join('') || '<p>No substitutions needed today.</p>');
    V.log(`Printed substitution arrangement sheet (${rows.length} periods)`, { module: 'timetable' });
  }

  /* ------------------------------------------------------------- generator */
  const gen = { sid: null, draft: null, res: null, running: false, cls: null };
  function renderGen(pg) {
    if (gen.sid !== sel.sid || !gen.draft) { gen.sid = sel.sid; const c = cfgOf(sel.sid); gen.draft = { periods: c.periods, maxConsec: c.maxConsec, maxDay: c.maxDay, labDouble: c.labDouble, gamesLast: c.gamesLast, assembly: c.assembly }; gen.res = null; }
    const cur = school(sel.sid); const cfg = cfgOf(sel.sid); const sc = V.schoolOf(sel.sid); const D = gen.draft;
    const segRow = (k, label, hint, opts) => `<div class="r"><div><b>${label}</b><small>${hint}</small></div>${V.ui.seg(opts.map((o) => ({ id: String(o), label: String(o) })), String(D[k]), 'g-' + k)}</div>`;
    const tgl = (k, label, hint) => `<div class="r"><div><b>${label}</b><small>${hint}</small></div>${V.ui.toggle(D[k], 'g-t', k)}</div>`;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Live timetable', value: `v${cfg.v}`, sub: cfg.publishedAt ? `published ${V.fmt.dt(cfg.publishedAt)}` : 'session baseline' },
      { label: 'Soft-constraint score', value: cur.score.toFixed(1), sub: 'out of 100' },
      { label: 'Teacher clashes', value: cur.stats.clashes, sub: 'hard constraint', tone: cur.stats.clashes ? 'bad' : 'good' },
      { label: 'Sections × slots', value: cur.secs.length * cur.S, sub: `${cur.secs.length} sections · ${Object.keys(cur.loads).length} teachers` },
      { label: 'Room overflows', value: cur.stats.roomClash, sub: 'held in class instead of lab' },
    ])}
      <div class="grid mt" style="grid-template-columns:minmax(300px,1fr) minmax(0,2fr);align-items:start">
        ${V.ui.panel({ title: 'Constraints', sub: `${V.esc(sc.name)}, ${V.esc(sc.campus)}`, right: campusSel() ? `<div class="tt-pick">${campusSel()}</div>` : '', body: `<div class="tt-con">
          ${segRow('periods', 'Periods per day', 'Bell schedule adapts', [7, 8, 9])}
          ${segRow('maxConsec', 'Max consecutive', 'Per teacher, in a row', [3, 4, 5])}
          ${segRow('maxDay', 'Teacher max per day', 'Hard cap', [5, 6, 7])}
          ${tgl('labDouble', 'Lab double periods', 'Physics, Chemistry, Biology, CS, Science (IX–X)')}
          ${tgl('gamesLast', 'Games in the last periods', 'PE pushed to P7–P8')}
          <div class="r"><div><b>Assembly</b><small>Before P1</small></div>${V.ui.seg(['Daily · 15 min', 'Mon & Fri · 25 min'], D.assembly, 'g-asm')}</div>
          <div class="row gap-s" style="margin-top:6px">${V.ui.btn('Generate with AI', { kind: 'brand', icon: 'sparkles', act: 'g-run' })}${V.ui.btn('Reset', { kind: 'ghost', size: 'sm', act: 'g-reset' })}</div></div>` })}
        <section class="panel" id="g-out"></section>
      </div>`;
    const out = pg.body.querySelector('#g-out');
    const drawIdle = () => {
      const q = quality(cur);
      out.innerHTML = `<div class="panel-h"><div><h3>Live timetable health · v${cfg.v}</h3><p>${cur.secs.length} sections × ${cur.S} slots · ${Object.keys(cur.loads).length} staff. Change the constraints and generate — the live timetable stays until you publish.</p></div>${V.ui.badge(`Score ${cur.score}`, cur.score >= 85 ? 'good' : cur.score >= 72 ? 'warn' : 'bad', { dot: false })}</div>
        <div class="list">${q.map((c) => `<div class="li"><span style="color:var(--${c.ok ? 'good' : 'warn'});display:flex">${V.icon(c.ok ? 'check-circle' : 'alert', 17)}</span><div class="t"><b>${V.esc(c.k)}${c.hard ? ' <span class="muted" style="font-weight:400">· hard</span>' : ''}</b><small>${V.esc(c.sub)}</small></div><b class="num" style="font-size:15px;font-weight:620">${c.v}</b></div>`).join('')}</div>`;
    };
    const drawRes = () => {
      const R = gen.res; const secs = R.secs; if (!gen.cls || !secs.some((s) => s.key === gen.cls)) gen.cls = (secs.find((s) => s.grade === '10') || secs[secs.length - 1]).key;
      const sec = secs.find((s) => s.key === gen.cls); const bl = bell(sec.n); const days = DAYS.map((d, di) => ({ periods: bl.filter((b) => b.no).map((b) => R.grid[sec.i][di * R.N + b.no - 1]) }));
      const ld = Object.values(R.loads); const delta = +(R.score - cur.score).toFixed(1); const lq = quality(cur), rq = quality(R);
      out.innerHTML = `<div class="panel-h"><div><h3>Preview · v${cfg.v + 1}</h3><p>Score ${R.score} (${delta >= 0 ? '+' : ''}${delta} vs live) · ${R.stats.clashes} teacher clashes · ${R.stats.roomClash} room overflows · ${R.stats.doubles} lab doubles placed</p></div><div class="row gap-s"><select class="sel" data-gcls style="width:auto;height:34px;font-size:13px">${secs.map((s) => `<option value="${s.key}" ${s.key === gen.cls ? 'selected' : ''}>${V.esc(V.fmt.cls(s.grade, s.section))}</option>`).join('')}</select>${V.ui.btn('Publish', { kind: 'primary', size: 'sm', icon: 'check', act: 'g-pub' })}</div></div>
        <div style="display:flex;gap:24px;flex-wrap:wrap;padding:14px 20px 0">${[['Teacher load', `${Math.min(...ld)}–${Math.max(...ld)} periods`], ['Average', `${V.avg(ld, (x) => x).toFixed(1)} / week`], ['Guest-faculty periods', `${R.stats.guest}`], ['Checks run', V.fmt.num(R.stats.rejected + R.stats.placed * 48)]].map(([k, v]) => `<div><div class="muted" style="font-size:12px">${k}</div><b style="font-size:16px;font-weight:620" class="num">${v}</b></div>`).join('')}</div>
        <div class="tt-q">${rq.map((c, i) => { const lv = lq[i].v; return `<div><span>${V.esc(c.k)}</span><span class="num"><span class="muted">${lv} → </span><b style="color:var(--${c.ok ? 'good' : 'warn'})">${c.v}</b></span></div>`; }).join('')}</div>
        ${gridHtml(bl, days, (c) => (c ? `<div class="tt-c ${c.clash ? 'clash' : ''}" style="--c:${col(c.s)};min-height:50px;cursor:default">${c.dbl ? '<span class="tag">LAB</span>' : ''}<b>${V.esc(c.s)}</b><span class="tn">${V.esc(tName(c))}</span></div>` : ''), { markToday: false, compact: true })}`;
    };
    if (gen.res && gen.sid === sel.sid) drawRes(); else drawIdle();
    const segs = (k) => (b) => { D[k] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; V.$$(`[data-act="g-${k}"]`, pg.body).forEach((x) => x.classList.toggle('on', x === b)); };
    out.onchange = (e) => { if (e.target.hasAttribute('data-gcls')) { gen.cls = e.target.value; drawRes(); } };
    V.bind(pg.body, {
      'g-periods': segs('periods'), 'g-maxConsec': segs('maxConsec'), 'g-maxDay': segs('maxDay'),
      'g-asm': (b) => { D.assembly = b.dataset.v; V.$$('[data-act="g-asm"]', pg.body).forEach((x) => x.classList.toggle('on', x === b)); },
      'g-t': (b) => { D[b.dataset.id] = !D[b.dataset.id]; b.classList.toggle('on', D[b.dataset.id]); },
      'g-reset': () => { gen.draft = null; gen.res = null; V.refresh(); },
      'g-run': async (b) => {
        if (gen.running) return; gen.running = true; b.classList.add('busy');
        const draft = Object.assign({}, cfg, D, { seed: cfg.seed + 1 });
        const t0 = performance.now(); const R = build(sel.sid, draft); const ms = Math.max(1, Math.round(performance.now() - t0));
        const steps = [['Building demand matrix', `${R.secs.length} sections × ${R.S} slots`], ['Matching teachers by subject & level', `${Object.keys(R.assign).length} class–subject pairs`], ['Placing lab double periods', `${R.stats.doubles} doubles`], ['Resolving teacher clashes', `${V.fmt.num(R.stats.rejected)} conflicts avoided`], ['Balancing daily load & runs', `${R.stats.soft} relaxed`], ['Allocating rooms & labs', `${R.stats.roomClash} overflows`], ['Scoring soft constraints', `${R.score} / 100`]];
        out.innerHTML = `<div class="panel-h"><div><h3>Solving…</h3><p>Constraint search on ${V.esc(sc.short)} · computed in ${ms} ms, replayed for review</p></div></div><div class="panel-b"><div class="tt-meter"><i id="g-m"></i></div><div class="tt-steps">${steps.map(([s], i) => `<div class="tt-step" data-s="${i}"><i>${V.icon('dot', 12)}</i><span>${s}</span><em></em></div>`).join('')}</div><div class="row between mt"><span class="muted" style="font-size:12.5px">Conflicts resolved</span><b class="num" id="g-c" style="font-size:20px;font-weight:620">0</b></div></div>`;
        for (let i = 0; i < steps.length; i++) {
          const el = out.querySelector(`[data-s="${i}"]`); if (!el) break; el.classList.add('on');
          const m = out.querySelector('#g-m'); if (m) m.style.width = `${((i + 1) / steps.length) * 100}%`;
          const c = out.querySelector('#g-c'); if (c) c.textContent = V.fmt.num(Math.round((R.stats.rejected * (i + 1)) / steps.length));
          await V.sleep(380 + (i === 3 ? 520 : 0));
          el.classList.remove('on'); el.classList.add('done'); el.querySelector('i').innerHTML = V.icon('check', 12); el.querySelector('em').textContent = steps[i][1];
        }
        await V.sleep(250); gen.res = R; gen.draftCfg = draft; gen.running = false; b.classList.remove('busy');
        V.log(`AI timetable generated for ${sc.short} — score ${R.score}, ${R.stats.clashes} clashes (not yet published)`, { module: 'timetable', schoolId: sel.sid });
        drawRes();
      },
      'g-pub': async () => {
        if (!gen.res) return;
        if (!(await V.ui.confirm({ title: `Publish timetable v${cfg.v + 1} for ${sc.short}?`, text: 'Teachers, students and parents see it from Monday. Manual edits and load swaps on the old version are cleared; today’s substitutions are kept.', yes: 'Publish' }))) return;
        const c = kvo('ttCfg'); c[sel.sid] = Object.assign({}, gen.draftCfg, { v: cfg.v + 1, publishedAt: Date.now(), score: gen.res.score });
        const ov = kvo('ttOverrides'); delete ov[sel.sid]; const re = kvo('ttReassign'); delete re[sel.sid]; V.save();
        V.log(`Published timetable v${cfg.v + 1} for ${sc.short} (score ${gen.res.score})`, { module: 'timetable', schoolId: sel.sid });
        V.notify({ title: `Timetable v${cfg.v + 1} published · ${sc.short}`, text: `Effective Monday · score ${gen.res.score} · ${gen.res.stats.clashes} clashes · teachers and parents notified on the app`, tone: 'good', icon: 'grid', schoolId: sel.sid, href: 'timetable/class' });
        V.toast(`Timetable **v${cfg.v + 1}** is live for ${sc.short} — everyone notified`, { tone: 'good' });
        gen.res = null; gen.draft = null; V.go('timetable/class');
      },
    });
  }

  /* ----------------------------------------------------------------- rooms */
  function renderRooms(pg) {
    const B = school(sel.sid); const sc = V.schoolOf(sel.sid); const bk = kvo('ttBookings');
    const rooms = Object.entries(B.roomUse).map(([name, r]) => { const extra = (bk[`${sel.sid}|${name}`] || []).length; const used = r.use.reduce((a, x) => a + x, 0) + extra; const perP = Array.from({ length: B.N }, (_, p) => { let c = 0; for (let d = 0; d < 6; d++) c += r.use[d * B.N + p] ? 1 : 0; return c; }); const top = V.sortBy(Object.entries(r.by), (x) => -x[1])[0]; return { id: name, name, type: r.type, kind: r.kind, cap: r.cap, used, util: used / B.S, perP, top: top ? top[0] : '—', extra }; });
    const labs = rooms.filter((r) => r.kind === 'Lab'); const peakP = Array.from({ length: B.N }, (_, p) => V.sum(rooms, (r) => r.perP[p]));
    const note = (r) => (r.util < 0.35 ? `Under-used — free ${B.S - r.used} periods; offer for clubs or remedial` : r.util > 0.85 ? 'Near capacity — avoid new bookings' : r.kind === 'Outdoor' ? 'Zones rotate across wings' : 'Healthy');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Rooms & labs tracked', value: rooms.length, sub: `${labs.length} labs · ${V.esc(sc.short)}` },
      { label: 'Lab utilisation', value: V.avg(labs, (r) => r.util), fmt: 'pct', sub: 'of available periods' },
      { label: 'Busiest period', value: `P${peakP.indexOf(Math.max(...peakP)) + 1}`, sub: `${Math.max(...peakP)} room-days in use` },
      { label: 'Idle lab periods', value: V.sum(labs, (r) => B.S - r.used), sub: 'per week, bookable' },
      { label: 'Overflows', value: B.stats.roomClash, sub: 'lab full → held in class', tone: B.stats.roomClash ? 'bad' : 'good' },
    ])}
      ${V.isGroup() ? `<div class="grid g2 mt">${V.ui.panel({ title: 'Lab utilisation by campus', sub: 'Share of lab periods in use', body: '<div class="chart" id="rm-g"></div>' })}${V.ui.panel({ title: 'Overflow by campus', sub: 'Periods moved to classrooms because the lab was full', body: '<div class="chart" id="rm-o"></div>' })}</div>` : ''}
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Room × period heat', sub: `Days a week each room is used in that period · ${V.esc(sc.short)}`, right: campusSel() ? `<div class="tt-pick">${campusSel()}</div>` : '', body: '<div class="tt-heat" id="rm-h"></div>' })}
      ${V.ui.panel({ title: 'Utilisation', sub: 'Periods used of the week', body: '<div id="rm-b"></div>' })}</div>
      <section class="panel mt" id="rm-t"></section>`;
    if (V.isGroup()) {
      const per = V.schools().map((s) => { const b2 = school(s.id); const lb = Object.values(b2.roomUse).filter((r) => r.kind === 'Lab'); return { s, u: V.avg(lb, (r) => r.use.reduce((a, x) => a + x, 0) / b2.S) * 100, o: b2.stats.roomClash }; });
      V.chart.bar(pg.body.querySelector('#rm-g'), { labels: per.map((x) => x.s.short), series: [{ name: 'Lab utilisation', values: per.map((x) => +x.u.toFixed(1)) }], fmt: (v) => Math.round(v) + '%', max: 100, height: 200 });
      V.chart.bar(pg.body.querySelector('#rm-o'), { labels: per.map((x) => x.s.short), series: [{ name: 'Overflow periods', values: per.map((x) => x.o), color: 'var(--s4)' }], height: 200 });
    }
    V.chart.heat(pg.body.querySelector('#rm-h'), { rows: rooms.map((r) => r.name), cols: Array.from({ length: B.N }, (_, p) => `P${p + 1}`), value: (ri, ci) => rooms[ri].perP[ci], max: 6, fmt: (v) => `${v} of 6 days` });
    V.chart.hbar(pg.body.querySelector('#rm-b'), { items: V.sortBy(rooms, (r) => -r.util).map((r) => ({ label: r.name, value: Math.round(r.util * 100), color: r.util > 0.85 ? 'var(--s8)' : r.util < 0.35 ? 'var(--s4)' : 'var(--s1)' })), max: 100, fmt: (v) => v + '%' });
    V.ui.table(pg.body.querySelector('#rm-t'), {
      rows: rooms, pageSize: 12, search: 'Search room…', searchKeys: ['name', 'type', 'top'], initialSort: { key: 'util', dir: -1 },
      filters: [{ key: 'kind', label: 'All types', options: ['Lab', 'Activity', 'Shared', 'Outdoor', 'Indoor'] }],
      columns: [
        { key: 'name', label: 'Room', sort: true, render: (r) => `<b style="font-weight:560">${V.esc(r.name)}</b><div class="muted" style="font-size:12px">${r.kind} · seats ${r.cap}</div>` },
        { key: 'util', label: 'Utilisation', sort: true, render: (r) => `<div class="row gap-s">${V.ui.progress(r.util, { tone: r.util > 0.85 ? 'bad' : r.util < 0.35 ? 'warn' : 'good', w: 80 })}<span class="num">${Math.round(r.util * 100)}%</span></div>` },
        { key: 'used', label: 'Periods / week', align: 'r', sort: true, render: (r) => `<span class="num">${r.used}</span><span class="muted"> / ${B.S}</span>${r.extra ? `<div class="muted" style="font-size:11.5px">${r.extra} booked</div>` : ''}` },
        { key: 'top', label: 'Main use', render: (r) => `<span class="ink2">${V.esc(r.top)}</span>` },
        { key: 'n', label: 'AI note', render: (r) => `<span class="ink2" style="font-size:12.5px">${V.esc(note(r))}</span>` },
        { key: 'x', label: '', align: 'r', render: () => V.ui.btn('Book', { kind: 'soft', size: 'xs', icon: 'calendar', attrs: 'data-ract="book"' }) },
      ],
      actions: { book: (r) => bookRoom(r, B) },
    });
  }
  function bookRoom(r, B) {
    const per = bell(B.N).filter((b) => b.no);
    const freeSlots = []; for (let d = 0; d < 6; d++) per.forEach((b) => { const slot = d * B.N + b.no - 1; if (!B.roomUse[r.name].use[slot]) freeSlots.push({ slot, label: `${DAYS[d]} P${b.no} · ${t12(b.start)}` }); });
    V.ui.form({
      title: `Book ${r.name}`, sub: `${freeSlots.length} free periods this week · bookings show on the room heat`,
      voiceSample: 'slot Saturday P7 purpose Olympiad prep club for class 9',
      fields: [{ key: 'slot', label: 'Free slot', type: 'select', options: freeSlots.map((x) => ({ value: String(x.slot), label: x.label })), required: true, aliases: ['slot', 'period', 'time', 'on'] }, { key: 'purpose', label: 'Purpose', required: true, placeholder: 'e.g. ATL tinkering club, remedial maths', aliases: ['purpose', 'for', 'activity'] }, { key: 'by', label: 'Booked by', value: V.role().name, aliases: ['by', 'teacher'] }],
      submitLabel: 'Book', submitIcon: 'calendar',
      onSubmit: (v) => { const bk = kvo('ttBookings'); const k = `${sel.sid}|${r.name}`; (bk[k] = bk[k] || []).push({ slot: +v.slot, purpose: v.purpose, by: v.by }); V.save(); const lab = freeSlots.find((x) => x.slot === +v.slot); V.log(`Booked ${r.name} — ${lab ? lab.label : ''} for ${v.purpose}`, { module: 'timetable', schoolId: sel.sid }); V.toast(`**${r.name}** booked · ${lab ? lab.label : ''} · ${v.purpose}`, { tone: 'good' }); V.refresh(); },
    });
  }

  /* ============================================================ AI intents */
  const nowPeriod = (N) => { const n = new Date(); const m = n.getHours() * 60 + n.getMinutes(); const bl = bell(N).filter((b) => b.no); const cur = bl.find((b) => { const [h, mm] = b.start.split(':').map(Number); const s = h * 60 + mm; return m >= s && m < s + 40; }); return cur ? cur.no - 1 : null; };
  V.ai.intent({ id: 'timetable-subs', priority: 76,
    match: (t) => (/\b(substitut\w*|arrangement|proxy|cover(ing)? (the )?(classes|periods)|uncovered periods)\b/.test(t) ? true : null),
    run: () => {
      const rows = allSubsRows(); const open = rows.filter((r) => !r.assigned);
      return {
        text: rows.length ? `**${rows.length} periods** need cover today; **${open.length}** still unassigned. Top suggestions: ${open.slice(0, 3).map((r) => `${r.cls} P${r.p + 1} ${r.subj} → ${r.sub ? short(r.sub.name) : 'merge'}`).join('; ')}.` : 'No teacher is away today — nothing to cover.',
        hi: `आज **${rows.length} पीरियड** के लिए सब्स्टीट्यूट चाहिए; ${open.length} अभी बाकी हैं।`,
        list: open.slice(0, 5).map((r) => ({ title: `P${r.p + 1} · ${r.cls} ${r.subj}`, sub: `${short(r.absent.name)} away → ${r.sub ? short(r.sub.name) + ' (' + (r.why || []).slice(1, 3).join(', ') + ')' : 'no one free'}`, icon: 'grid', tone: r.sub ? '' : 'bad' })),
        actions: [{ label: 'Assign all suggestions', icon: 'check', run: () => { const n = assignRows(open); V.log(`Voice: assigned ${n} AI substitutions`, { module: 'timetable' }); V.toast(`${n} periods covered`, { tone: 'good' }); if (V.router.current && V.router.current.id === 'timetable') V.refresh(); } }, { label: 'Open substitution', go: 'timetable/substitution' }],
      };
    } });
  V.ai.intent({ id: 'timetable-free', priority: 74,
    match: (t) => { if (!/\bfree\b/.test(t) || !/\b(teachers?|who|staff|period|periods|sir|madam)\b/.test(t)) return null; const m = t.match(/\b(?:period|p)\s*(\d)\b/) || t.match(/\b(\d)(?:st|nd|rd|th)? period\b/); return { p: m ? +m[1] - 1 : null }; },
    run: (a) => {
      const sid = V.activeSchoolId(); const B = school(sid); const d = todayIdx(); let p = a.p; let note = '';
      if (p == null) { p = nowPeriod(B.N); if (p == null) { p = 0; note = ' (school day is over — showing P1)'; } }
      p = V.clamp(p, 0, B.N - 1);
      const free = V.db.where('staff', (s) => s.schoolId === sid && TEACH.includes(s.role) && s.today === 'P' && (!B.busy[s.id] || B.busy[s.id][d * B.N + p] < 0));
      return {
        text: `**${free.length} teachers** are free in **P${p + 1}** today at ${V.schoolName(sid, true)}${note}: ${free.slice(0, 6).map((s) => `${short(s.name)} (${s.subject || s.role})`).join(', ')}${free.length > 6 ? '…' : ''}.`,
        hi: `आज **P${p + 1}** में **${free.length} शिक्षक** खाली हैं।`,
        list: V.sortBy(free, (s) => monthSubs(s)).slice(0, 6).map((s) => ({ title: s.name, sub: `${s.role} · ${s.subject || '—'} · ${monthSubs(s)} subs this month`, icon: 'user' })),
        actions: [{ label: 'Open substitution', go: 'timetable/substitution' }],
      };
    } });
  V.ai.intent({ id: 'timetable-class', priority: 75,
    match: (t) => { if (!/\b(time ?table|schedule|periods?|routine)\b/.test(t)) return null; const c = V.ai.parseClass(t); if (!c || !c.section) return null; const dm = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|tomorrow|today)\b/); return { c, day: dm ? dm[1] : 'today' }; },
    run: (a) => {
      const sid = V.activeSchoolId(); const tt = V.timetableOf(sid, a.c.grade, a.c.section); if (!tt.days.length) return { text: `I couldn’t find ${V.fmt.cls(a.c.grade, a.c.section)} at ${V.schoolName(sid, true)}.` };
      let d = a.day === 'today' ? todayIdx() : a.day === 'tomorrow' ? (todayIdx() + 1) % 6 : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(a.day);
      if (d < 0) d = 0; const ps = tt.days[d].periods; const label = V.fmt.cls(a.c.grade, a.c.section);
      return {
        text: `**${label}** on ${DAYL[d]}: ${ps.map((p) => `P${p.no} ${p.subject}`).join(' · ')}.`,
        hi: `${DAYL[d]} को **${label}** के पीरियड: ${ps.map((p) => `P${p.no} ${p.subject}`).join(', ')}।`,
        list: ps.slice(0, 8).map((p) => ({ title: `P${p.no} · ${p.subject}`, sub: `${t12(p.start)} · ${p.teacherName} · ${p.room}`, icon: 'clock' })),
        actions: [{ label: 'Open timetable', go: `timetable/class?class=${a.c.grade}-${a.c.section}` }],
      };
    } });
  V.ai.intent({ id: 'timetable-teacher', priority: 58,
    match: (t) => { if (!/\b(time ?table|schedule|periods|load|routine)\b/.test(t)) return null; const hits = V.ai.findStaff(t.replace(/\b(time ?table|schedule|periods|load|routine|of|show|what|is|the|today|for|teacher|ka|ki)\b/g, ' ').replace(/\s+/g, ' ')); const s = hits.find((x) => TEACH.includes(x.role)); return s ? { s } : null; },
    run: (a) => {
      const w = V.teacherWeek(a.s.id); const d = todayIdx(); const ps = w.days[d].periods.filter(Boolean);
      return {
        text: `**${a.s.name}** teaches **${w.load} periods a week** (norm 30–32), ${w.free} free. Today: ${ps.length ? ps.map((p) => `P${p.no} ${p.cls} ${p.subject}`).join(' · ') : 'no classes'}.`,
        hi: `**${a.s.name}** हफ़्ते में **${w.load} पीरियड** पढ़ाते हैं; आज ${ps.length} पीरियड हैं।`,
        actions: [{ label: 'Open their week', go: `timetable/teacher?teacher=${a.s.id}` }],
      };
    } });

  V.register({
    id: 'timetable', title: 'Timetable', group: 'academics', order: 10, icon: 'grid',
    aliases: ['timetable', 'time table', 'schedule', 'periods', 'substitution', 'arrangement', 'proxy', 'routine'],
    badge: () => { try { const n = allSubsRows().filter((r) => !r.assigned).length; return n || null; } catch (e) { return null; } },
    render,
    search(q) {
      const out = []; const c = V.ai.parseClass(V.ai.norm(q));
      if (c && c.section) out.push({ title: `Timetable ${V.fmt.cls(c.grade, c.section)}`, sub: `Week view · ${V.schoolName(V.activeSchoolId(), true)}`, icon: 'grid', run: () => V.go(`timetable/class?class=${c.grade}-${c.section}`) });
      if (/subst|proxy|arrange/.test(q)) out.push({ title: 'Today’s substitutions', sub: 'AI-matched cover for absent teachers', icon: 'sparkles', run: () => V.go('timetable/substitution') });
      if (q.length >= 3) V.db.scope('staff', (s) => TEACH.includes(s.role) && s.name.toLowerCase().includes(q)).slice(0, 3).forEach((s) => out.push({ title: `${short(s.name)} — week & load`, sub: `${s.subject || s.role} · ${sname(s.schoolId)}`, icon: 'grid', run: () => V.go(`timetable/teacher?teacher=${s.id}`) }));
      return out;
    },
    quick: [{ label: 'Arrange substitutes', icon: 'sparkles', run: () => V.go('timetable/substitution') }, { label: 'Generate timetable with AI', icon: 'cpu', run: () => V.go('timetable/generator') }],
  });
})();

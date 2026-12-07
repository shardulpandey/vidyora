/* Live transport — stylised GPS map with moving buses, routes & AI optimiser, fleet compliance,
   drivers & attendants, RFID boarding.
   Exposes V.busEta(routeId, stopName) → minutes and V.busLive(routeId) → live state (parent app). */
(function () {
  'use strict';
  const V = window.V;
  const ID = 'transport';
  // records live on the demo clock (V.nowAt = demo day + real time) so V.fmt.rel, V.at and 'today' agree on a Sunday too
  const NOW = () => { const n = Date.now(); return n - Math.round((n - V.nowAt().getTime()) / 864e5) * 864e5; };

  /* ------------------------------------------------------------ constants */
  const W = 1000, H = 620, KM_PX = 0.0092, LOOP = 300, TRIPB = 50;
  const TONE = { 'On time': 'good', Delayed: 'warn', Breakdown: 'bad' };
  const SCOL = { 'On time': 'var(--good)', Delayed: 'var(--s4)', Breakdown: 'var(--bad)' };
  const CITY = {
    dwk: { park: 'District Park', water: 'Dwarka canal', roads: ['Dwarka Expressway', 'Sector 21 Road'], fuel: 'CNG', price: 76 },
    ggn: { park: 'Leisure Valley', water: 'Badshahpur drain', roads: ['Golf Course Road', 'Sohna Road'], fuel: 'CNG', price: 80 },
    nda: { park: 'Biodiversity Park', water: 'Hindon canal', roads: ['NH-24', 'Sector 62 Road'], fuel: 'CNG', price: 84 },
    ddn: { park: 'FRI forest', water: 'Rispana river', roads: ['Rajpur Road', 'Sahastradhara Road'], fuel: 'Diesel', price: 92 },
    lko: { park: 'Ambedkar Park', water: 'Gomti river', roads: ['Shaheed Path', 'Faizabad Road'], fuel: 'Diesel', price: 90 },
  };
  const city = (sid) => CITY[sid] || CITY.dwk;
  const SPLIT = { dwk: '6', ggn: '6', nda: '6', ddn: '9', lko: '1' };
  const GARAGE = {
    dwk: [['Sharma Motors', 'Kakrola'], ['Capital Fleet Care', 'Bijwasan']], ggn: [['Aravali Auto Works', 'Sector 37'], ['Millennium Fleet Care', 'Udyog Vihar']],
    nda: [['Hindon Motors', 'Sector 63'], ['Yamuna Auto Care', 'Sector 10']], ddn: [['Doon Valley Motors', 'Haridwar Bypass'], ['Garhwal Diesel Works', 'Transport Nagar']],
    lko: [['Awadh Auto Care', 'Transport Nagar'], ['Gomti Fleet Services', 'Chinhat']],
  };
  const DOCS = [['fitness', 'Fitness', 365], ['permit', 'Permit', 1825], ['insurance', 'Insurance', 365], ['puc', 'PUC', 180]];
  const SVC = ['Periodic service', 'Brake & clutch overhaul', 'Tyre rotation & alignment', 'AC service', 'CNG cylinder hydro-test', 'Fuel efficiency check', 'Fitness inspection prep'];
  const TRAIN = { Driver: ['Defensive driving', 'First aid & CPR', 'POCSO & child safety', 'Fire extinguisher drill'], 'Bus Attendant': ['Child escort & handover', 'First aid & CPR', 'POCSO & child safety', 'Fire extinguisher drill'] };

  Object.assign(V.icons, {
    fuel: '<path d="M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17M2 22h14M15 9h2a2 2 0 0 1 2 2v5.5a1.5 1.5 0 0 0 3 0V8l-3-3"/><path d="M6 8h6"/>',
    steer: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 14.2V21M9.8 12H3.2M14.2 12h6.6"/>',
  });

  /* -------------------------------------------------------------- helpers */
  const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const hm = (n) => { n = Math.round(n); return `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(((n % 60) + 60) % 60).padStart(2, '0')}`; };
  const addMin = (t, n) => hm(toMin(t) + n);
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const workday = (d) => (d.getDay() === 0 ? V.addDays(d, 1) : d);
  const daysTo = (iso) => V.daysBetween(V.today, iso);
  const expBadge = (iso, warn = 30) => { if (!iso) return V.ui.badge('Missing', 'bad'); const d = daysTo(iso); return d < 0 ? V.ui.badge(`Expired ${-d}d ago`, 'bad') : d <= warn ? V.ui.badge(`${d}d left`, 'warn') : `<span class="ink2 num nowrap">${V.fmt.date(iso)}</span>`; };
  const plain = (s) => (s ? s.name.replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/, '') : '—');
  const stf = (id) => (id ? V.db.get('staff', id) : null);
  const crewOf = (sid) => (sid ? V.db.get('transportCrew', 'cr-' + sid) : null);
  const rcol = (rt) => V.chart.color(rt.no - 1);
  const short = (sid) => (V.schoolOf(sid) || {}).short || '';
  const where = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  const unit = (rt) => (city(rt.schoolId).fuel === 'CNG' ? 'km/kg' : 'km/l');
  const tripDir = () => (new Date().getHours() >= 12 ? 'drop' : 'pickup');
  const runLabel = () => (tripDir() === 'drop' ? 'Afternoon drop run' : 'Morning pickup run');
  const docIssues = (rt) => DOCS.filter(([k]) => daysTo(rt[k]) <= 30);
  const later = () => setTimeout(() => { if (V.router.current && V.router.current.id === ID) V.refresh(); }, 1100);
  const scrollTop = () => { const v = document.getElementById('view'); if (v) v.scrollTo({ top: 0, behavior: 'smooth' }); };

  /* riders index (students per route) */
  let RIDX = null, RIDX_T = 0;
  const riders = (rid) => { if (!RIDX || NOW() - RIDX_T > 20000) { RIDX = V.groupBy(V.db.where('students', (s) => s.route && s.status === 'Active'), (s) => s.route); RIDX_T = NOW(); } return RIDX[rid] || []; };
  V.on('db:students', () => { RIDX = null; });
  const splitI = (sid) => V.gradeIndex(SPLIT[sid] || '6');
  const senior = (s) => V.gradeIndex(s.grade) >= splitI(s.schoolId);
  function trips(rt) {
    const rs = riders(rt.id); const a = rs.filter(senior).length, b = rs.length - a;
    const gs = (V.schoolOf(rt.schoolId) || { grades: V.GRADES }).grades; const k = Math.max(1, gs.indexOf(SPLIT[rt.schoolId] || '6'));
    const lab = (lo, hi) => (/^\d+$/.test(lo) ? `Classes ${lo}–${hi}` : /^\d+$/.test(hi) ? `${lo} – Class ${hi}` : `${lo}–${hi}`);
    const peak = Math.max(a, b);
    return { a, b, n: rs.length, peak, occ: peak / (rt.capacity || 1), labA: lab(gs[k], gs[gs.length - 1]), labB: lab(gs[0], gs[k - 1]) };
  }

  /* ------------------------------------------------------------ city map */
  const GEO = {}, BASE = {}, PATHS = {};
  function geo(sid) {
    if (GEO[sid]) return GEO[sid];
    const sc = V.schoolOf(sid) || { areas: [] }; const r = V.seeded(V.hash('tx-geo-' + sid));
    const xs = [], ys = [];
    for (let x = 70 + r.int(0, 20); x < W - 60; x += r.int(108, 128)) xs.push(x);
    for (let y = 104 + r.int(0, 12); y < H - 70; y += r.int(86, 100)) ys.push(y);
    const ci = Math.floor(xs.length / 2) - (r.chance(0.5) ? 1 : 0), cj = Math.floor(ys.length / 2);
    const campus = [xs[ci], ys[cj]];
    const cand = []; xs.forEach((x, i) => ys.forEach((y, j) => { if (Math.abs(i - ci) + Math.abs(j - cj) >= 2) cand.push([x, y]); }));
    const pool = r.shuffle(cand);
    const nodes = {}; sc.areas.forEach((a, k) => { nodes[a] = pool[k % pool.length]; });
    let pi = r.int(0, xs.length - 2), pj = r.int(0, ys.length - 2);
    if (Math.abs(pi - ci) <= 1 && Math.abs(pj - cj) <= 1) { pi = pi < ci ? Math.max(0, ci - 3) : Math.min(xs.length - 2, ci + 2); }
    const park = [xs[pi] + 9, ys[pj] + 9, xs[pi + 1] - xs[pi] - 18, ys[pj + 1] - ys[pj] - 18];
    const wj = [0, ys.length - 2].find((j) => Math.abs(j - cj) > 1 && j !== pj) ?? 0;
    const wy = (ys[wj] + ys[wj + 1]) / 2;
    const water = `M-30 ${wy + 18} C 170 ${wy - 30}, 330 ${wy + 34}, 500 ${wy - 4} S 820 ${wy - 34}, 1030 ${wy + 12}`;
    const mid = (a) => a.slice(0, -1).map((v, i) => (v + a[i + 1]) / 2);
    const minorX = mid(xs), minorY = mid(ys);
    const blocks = [];
    const ex = [0, ...xs, W], ey = [0, ...ys, H];
    for (let i = 0; i < ex.length - 1; i++) for (let j = 0; j < ey.length - 1; j++) {
      const x0 = ex[i], x1 = ex[i + 1], y0 = ey[j], y1 = ey[j + 1];
      if (x0 === xs[pi] && y0 === ys[pj]) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      [[x0, y0, mx, my], [mx, y0, x1, my], [x0, my, mx, y1], [mx, my, x1, y1]].forEach(([a, b, c, d]) => {
        if (Math.abs((b + d) / 2 - wy) < 34 || !r.chance(0.84)) return;
        const p = 6 + r.int(0, 3); if (c - a - 2 * p > 6 && d - b - 2 * p > 6) blocks.push([a + p, b + p, c - a - 2 * p, d - b - 2 * p]);
      });
    }
    const trees = Array.from({ length: 9 }, () => [park[0] + r.int(12, Math.max(14, park[2] - 12)), park[1] + r.int(12, Math.max(14, park[3] - 12)), r.int(5, 9)]);
    const ax = [0, xs.length - 1].includes(ci + 2) ? ci - 2 : ci + 2;
    return (GEO[sid] = { xs, ys, campus, nodes, pool, park, trees, water, wy, minorX, minorY, blocks, ax: V.clamp(ax, 0, xs.length - 1), ay: cj });
  }
  const nodeOf = (g, name) => g.nodes[name] || g.pool[V.hash(name) % g.pool.length];
  function baseLayer(sid) {
    if (BASE[sid]) return BASE[sid];
    const g = geo(sid), c = city(sid), sc = V.schoolOf(sid) || { areas: [] };
    const ln = (cls, x1, y1, x2, y2) => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    let s = `<rect width="${W}" height="${H}" class="tx-bg"/>`;
    s += g.blocks.map(([x, y, w, h]) => `<rect class="tx-blk" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`).join('');
    const [px, py, pw, ph] = g.park;
    s += `<rect class="tx-park" x="${px}" y="${py}" width="${pw}" height="${ph}" rx="16"/>${g.trees.map(([x, y, rr]) => `<circle class="tx-tree" cx="${x}" cy="${y}" r="${rr}"/>`).join('')}`;
    s += `<path class="tx-water" id="txw-${sid}" d="${g.water}"/>`;
    s += g.minorX.map((x) => ln('tx-road-m', x, 0, x, H)).join('') + g.minorY.map((y) => ln('tx-road-m', 0, y, W, y)).join('');
    s += g.xs.map((x, i) => ln('tx-road-c' + (i === g.ax ? ' art' : ''), x, 0, x, H)).join('') + g.ys.map((y, j) => ln('tx-road-c' + (j === g.ay ? ' art' : ''), 0, y, W, y)).join('');
    s += g.xs.map((x, i) => ln('tx-road' + (i === g.ax ? ' art' : ''), x, 0, x, H)).join('') + g.ys.map((y, j) => ln('tx-road' + (j === g.ay ? ' art' : ''), 0, y, W, y)).join('');
    s += `<text class="tx-lbl tx-lw"><textPath href="#txw-${sid}" startOffset="6%">${V.esc(c.water)}</textPath></text>`;
    s += `<text class="tx-lbl tx-lp" x="${px + pw / 2}" y="${py + ph / 2 + 4}" text-anchor="middle">${V.esc(c.park)}</text>`;
    s += `<text class="tx-lbl tx-la" transform="translate(${g.xs[g.ax] - 9} ${H - 30}) rotate(-90)">${V.esc(c.roads[0])}</text>`;
    s += `<text class="tx-lbl tx-la" x="${W - 26}" y="${g.ys[g.ay] - 10}" text-anchor="end">${V.esc(c.roads[1])}</text>`;
    s += sc.areas.map((a) => { const [x, y] = nodeOf(g, a); return `<text class="tx-lbl" x="${x + 12}" y="${y - 12}">${V.esc(a)}</text>`; }).join('');
    s += `<g class="tx-n" transform="translate(${W - 40} ${H - 84})"><circle r="15"/><path d="M0 -9 L5 4 L0 1 L-5 4Z"/><text y="-17" text-anchor="middle">N</text></g>`;
    s += `<g class="tx-scale" transform="translate(${W - 150} ${H - 26})"><path d="M0 -5 V0 H${(1 / KM_PX).toFixed(0)} V-5"/><text x="${(0.5 / KM_PX).toFixed(0)}" y="-9" text-anchor="middle">1 km</text></g>`;
    return (BASE[sid] = s);
  }
  function path(rt, dir = 'pickup') {
    const key = rt.id + dir + rt.stops.map((s) => s.name).join('|');
    if (PATHS[key]) return PATHS[key];
    const g = geo(rt.schoolId);
    let seq = rt.stops.map((s) => ({ p: nodeOf(g, s.name), name: s.name })).concat([{ p: g.campus, name: null }]);
    if (dir === 'drop') seq = seq.reverse();
    const off = (((rt.no - 1) % 7) - 3) * 2.4;
    const pts = [], cum = [], stops = []; let d = 0;
    const add = (x, y) => { x += off; y += off; if (pts.length) { const [qx, qy] = pts[pts.length - 1]; const seg = Math.hypot(x - qx, y - qy); if (seg < 0.5) return; d += seg; } pts.push([x, y]); cum.push(d); };
    seq.forEach((n, i) => {
      if (i) { const a = seq[i - 1].p, b = n.p; if (a[0] !== b[0] && a[1] !== b[1]) { if (V.hash(rt.id + i) % 2) add(b[0], a[1]); else add(a[0], b[1]); } }
      add(n.p[0], n.p[1]); stops.push({ name: n.name, d, at: n.p });
    });
    return (PATHS[key] = { pts, cum, len: d, stops, km: d * KM_PX });
  }
  function pointAt(P, dist) {
    const { pts, cum } = P; if (dist <= 0 || pts.length < 2) return pts[0]; if (dist >= P.len) return pts[pts.length - 1];
    let i = 1; while (i < cum.length - 1 && cum[i] < dist) i++;
    const t = (dist - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  }
  const busMk = (rt, sel) => `<g class="tx-bus ${TONE[rt.status]}${sel === rt.id ? ' on' : ''}" data-act="tx-sel" data-id="${rt.id}" data-bus="${rt.id}"><circle class="halo" r="22"/><circle class="core" r="14.5"/><text y="5" text-anchor="middle">${rt.no}</text></g>`;
  function mapSvg(sid, rts, sel, o = {}) {
    const dir = o.dir || tripDir(); const g = geo(sid); const sc = V.schoolOf(sid) || {};
    const lines = rts.map((rt) => { const P = path(rt, dir); return `<polyline class="tx-rl${sel ? (sel === rt.id ? ' on' : ' dim') : ''}" points="${P.pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" style="stroke:${rcol(rt)}"/>`; }).join('');
    const seen = new Set(); let stops = '';
    rts.forEach((rt) => rt.stops.forEach((st, i) => { const p = nodeOf(g, st.name); const k = p.join(','); const mine = sel === rt.id || o.nums; if (seen.has(k) && !mine) return; seen.add(k); stops += mine && o.nums ? `<g class="tx-num" transform="translate(${p[0]} ${p[1]})"><circle r="13" style="fill:${rcol(rt)}"/><text y="5" text-anchor="middle">${i + 1}</text></g>` : `<circle class="tx-stop${mine ? ' on' : ''}" cx="${p[0]}" cy="${p[1]}" r="${mine ? 7.5 : 5.5}"/>`; }));
    const [cx, cy] = g.campus;
    const camp = `<g class="tx-camp" transform="translate(${cx} ${cy})"><circle class="ring" r="30"/><rect x="-21" y="-21" width="42" height="42" rx="12" style="fill:${sc.color || 'var(--brand)'}"/><text y="4" text-anchor="middle">${V.esc(sc.code || '')}</text><text class="tx-lbl tx-lc" y="42" text-anchor="middle">${V.esc(sc.name || '')}</text></g>`;
    return `<svg class="tx-map${o.mini ? ' mini' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Route map, ${V.esc(sc.short || '')}">${baseLayer(sid)}${lines}${stops}${camp}${o.mini ? '' : `<g class="tx-buses">${rts.map((rt) => busMk(rt, sel)).join('')}</g>`}</svg>`;
  }

  /* -------------------------------------------------------- live trip model */
  const SPD = {};
  const spdBase = (rt) => { if (SPD[rt.id] == null) { const c = crewOf(rt.driverId); SPD[rt.id] = c && c.overspeed >= 4 ? 34 : 23 + (V.hash(rt.id + 'v') % 8); } return rt.status === 'Delayed' ? 13 + (V.hash(rt.id) % 5) : SPD[rt.id]; };
  function liveOf(rt, now = NOW()) {
    const dir = tripDir(), P = path(rt, dir);
    const ph = (V.hash(rt.id + 'ph') % 1000) / 1000;
    const slow = rt.status === 'Delayed' ? 0.8 : 1;
    const f = rt.status === 'Breakdown' ? 0.28 + ph * 0.4 : ((now / 1000 / LOOP) * slow + ph) % 1;
    const dist = Math.min(1, f / 0.9) * P.len;
    const [x, y] = pointAt(P, dist);
    const next = P.stops.find((s) => s.d > dist + 0.5) || null;
    const tripMin = Math.max(25, toMin(rt.arrive) - toMin(rt.stops[0].time)) + (rt.status !== 'On time' ? rt.delayMin || 0 : 0);
    const etaTo = (s) => Math.max(0, Math.round(((s.d - dist) / (P.len || 1)) * tripMin));
    const ended = rt.status !== 'Breakdown' && f >= 0.9;
    const atStop = P.stops.some((s) => Math.abs(s.d - dist) < 5);
    const t = now / 1000;
    const speed = rt.status === 'Breakdown' || ended || atStop ? 0 : Math.max(6, Math.round(spdBase(rt) + 6 * Math.sin(t / 5 + ph * 6.3) + 3 * Math.sin(t / 2.1 + ph * 3)));
    return { rt, dir, P, f, dist, x, y, next, ended, speed, tripMin, etaTo, passed: P.stops.filter((s) => s.name && s.d <= dist + 0.5).map((s) => s.name), progress: dist / (P.len || 1) };
  }
  function onboard(L) {
    if (L.ended) return [];
    const passed = new Set(L.passed);
    const rs = riders(L.rt.id).filter((s) => s.today !== 'A');
    return L.dir === 'pickup' ? rs.filter((s) => passed.has(s.stop) && tapsOf(s, L.rt).am.st === 'Boarded') : rs.filter((s) => !passed.has(s.stop));
  }
  V.busEta = (routeId, stopName) => {
    const rt = V.db.get('routes', routeId); if (!rt) return null;
    const L = liveOf(rt); const s = L.P.stops.find((x) => x.name === stopName); if (!s) return null;
    if (s.d > L.dist + 0.5 && !L.ended) return L.etaTo(s);
    return Math.round((1 - L.f) * (L.tripMin / 0.9) + (s.d / (L.P.len || 1)) * L.tripMin);
  };
  V.busLive = (routeId) => {
    const rt = V.db.get('routes', routeId); if (!rt) return null;
    const L = liveOf(rt);
    return { routeId, status: rt.status, delayMin: rt.delayMin || 0, speed: L.speed, limit: rt.speedLimit, dir: L.dir, next: L.next ? L.next.name || 'Campus' : null, eta: L.next ? L.etaTo(L.next) : 0, onboard: onboard(L).length, progress: +L.progress.toFixed(3), passed: L.passed };
  };

  /* --------------------------------------------------------- RFID taps */
  function tapsOf(s, rt) {
    const r = V.seeded(V.hash(s.id + V.iso(V.today) + 'rfid'));
    const fix = (V.kv('txTapFix', {}) || {})[s.id];
    const sen = senior(s); const off = sen ? 0 : TRIPB;
    const st = rt.stops.find((x) => x.name === s.stop) || rt.stops[0];
    const dl = rt.status !== 'On time' ? rt.delayMin || 0 : 0;
    const o = { trip: sen ? 'A' : 'B' };
    if (s.today === 'A') o.am = { st: 'Absent' };
    else if (fix) o.am = { st: 'Boarded', on: fix.on, off: fix.off, manual: true };
    else if ((s.today === 'L' && r.chance(0.55)) || r.chance(0.007)) o.am = { st: 'Missed', note: s.today === 'L' && s.inTime ? `Reached gate ${s.inTime} · dropped by parent` : 'No tap · came by own transport' };
    else o.am = { st: 'Boarded', on: addMin(st.time, off + r.int(-2, 3) + Math.round(dl * 0.4)), off: addMin(rt.arrive, off + r.int(0, 4) + dl) };
    const dep = sen ? '14:10' : '12:40'; const pmAt = toMin(dep) + Math.max(4, toMin(rt.arrive) - toMin(st.time));
    if (s.today === 'A') o.pm = { st: '—' };
    else if (nowMin() < toMin(dep)) o.pm = { st: 'Scheduled', on: dep };
    else if (nowMin() < pmAt + 3) o.pm = { st: 'On board', on: addMin(dep, r.int(0, 3)) };
    else o.pm = { st: 'Dropped', on: addMin(dep, r.int(0, 3)), off: hm(pmAt + r.int(0, 4)) };
    return o;
  }
  /* last-child check: on ~1 in 6 routes a rider tapped in but no tap-out was read at school */
  function childChk(rt) {
    if (V.hash(rt.id + V.iso(V.today) + 'lob') % 14) return null;
    const rs = riders(rt.id).filter((s) => s.today === 'P' && tapsOf(s, rt).am.st === 'Boarded'); if (!rs.length) return null;
    const s = rs[V.hash(rt.id + 'k') % rs.length];
    return { s, rt, fixed: (V.kv('txChildChk', {}) || {})[s.id] || null };
  }

  /* ---------------------------------------------------------------- seed */
  const BODY = (cap) => (cap >= 48 ? 'Full-size school bus' : cap >= 35 ? 'Mid-size school bus' : 'Minibus');
  function seed() {
    if (!V.db.has('routes')) return;
    const routes = V.db.all('routes'); let dirty = false;
    // the shared seed names real bus makers; the UI must not, so describe the body type instead
    routes.forEach((rt) => { if (!rt.model || !/school bus|minibus/i.test(rt.model)) { rt.model = BODY(rt.capacity); dirty = true; } });
    // first run: the transport desk puts its biggest vehicles on its busiest routes (best fit per campus)
    const fresh = routes.filter((rt) => rt.odo == null);
    if (fresh.length) {
      const VEH = ['reg', 'model', 'capacity', 'fitness', 'permit', 'insurance', 'puc', 'lastService', 'kmpl', 'gps', 'cctv', 'panic'];
      Object.values(V.groupBy(fresh, (r) => r.schoolId)).forEach((rs) => {
        const veh = V.sortBy(rs.map((r) => { const o = {}; VEH.forEach((k) => { o[k] = r[k]; }); return o; }), (v) => v.capacity, -1);
        V.sortBy(rs, (r) => trips(r).peak, -1).forEach((r, i) => Object.assign(r, veh[i]));
      });
      // stops are sequenced the way a dispatcher would by hand: farthest first, then the nearest next stop
      fresh.forEach((rt) => {
        const g = geo(rt.schoolId); const md = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); const P = (st) => nodeOf(g, st.name);
        const left = rt.stops.slice(); let cur = V.sortBy(left, (st) => md(P(st), g.campus), -1)[0]; const out = [];
        while (cur) { out.push(cur); left.splice(left.indexOf(cur), 1); const c = cur; cur = V.sortBy(left, (st) => md(P(st), P(c)))[0]; }
        rt.stops = retime(rt, out);
        rt.name = `Route ${rt.no} · ${rt.stops[0].name} – ${rt.stops[rt.stops.length - 1].name}`;
      });
    }
    routes.forEach((rt) => {
      if (rt.odo != null) return;
      const r = V.seeded(V.hash('tx-veh-' + rt.id));
      rt.year = r.int(2015, 2024); rt.odo = Math.round(((V.today.getFullYear() - rt.year + 0.6) * r.int(17000, 24000)) / 10) * 10;
      rt.svcKm = Math.ceil(rt.odo / 10000) * 10000 - (r.chance(0.16) ? 10000 : 0);
      rt.fuel = city(rt.schoolId).fuel; rt.governor = true; rt.rfid = true; rt.cams = rt.cctv ? r.pick([2, 2, 3]) : 0; rt.tyre = r.int(38, 96);
      rt.firstAid = V.iso(V.addDays(V.today, r.int(-10, 200))); rt.extinguisher = V.iso(V.addDays(V.today, r.int(-4, 300)));
      dirty = true;
    });
    if (dirty) V.save();
    if (!V.db.has('transportCrew')) {
      const crew = [];
      V.db.where('staff', (s) => s.role === 'Driver' || s.role === 'Bus Attendant').forEach((s) => {
        const r = V.seeded(V.hash('tx-crew-' + s.id)); const drv = s.role === 'Driver';
        const rt = routes.find((x) => (drv ? x.driverId : x.attendantId) === s.id);
        const sc = V.schoolOf(s.schoolId) || { reg: 'DL' }; const st2 = sc.reg.slice(0, 2);
        const trained = {}; TRAIN[s.role].forEach((t, i) => { trained[t] = r.chance(i === 0 ? 0.9 : 0.76) ? V.iso(V.addDays(V.today, -r.int(20, 600))) : null; });
        crew.push({
          id: 'cr-' + s.id, staffId: s.id, schoolId: s.schoolId, role: s.role, route: rt ? rt.id : null, years: r.int(drv ? 6 : 2, drv ? 24 : 12),
          lic: drv ? `${st2}${String(r.int(1, 14)).padStart(2, '0')} ${r.int(2004, 2019)}${r.digits(7)}` : null,
          licExp: drv ? V.iso(V.addDays(V.today, r.weighted([[r.int(-20, -2), 4], [r.int(4, 30), 10], [r.int(60, 1500), 86]]))) : null,
          badge: drv ? `PSV/${st2}/${r.digits(5)}` : null, police: s.verification, policeOn: s.verification === 'Verified' ? V.iso(V.addDays(V.today, -r.int(40, 900))) : null,
          medical: V.iso(V.addDays(V.today, r.weighted([[r.int(-15, -1), 5], [r.int(5, 30), 9], [r.int(40, 360), 86]]))), trained,
          overspeed: drv ? r.weighted([[0, 50], [1, 22], [2, 12], [3, 8], [r.int(4, 6), 8]]) : 0, harsh: drv ? r.int(0, 5) : 0, breath: [],
        });
      });
      V.db.set('transportCrew', crew);
    }
    if (!V.db.has('busServices')) {
      const sv = [];
      routes.forEach((rt) => {
        const r = V.seeded(V.hash('tx-svc-' + rt.id)); const gar = GARAGE[rt.schoolId] || GARAGE.dwk;
        sv.push({ id: `svc-${rt.id}-1`, schoolId: rt.schoolId, routeId: rt.id, type: 'Periodic service', date: rt.lastService, time: '09:30', garage: r.pick(gar)[0], cost: r.int(62, 140) * 100, status: 'Completed', odo: Math.max(0, rt.odo - r.int(800, 6000)) });
        if (r.chance(0.32)) sv.push({ id: `svc-${rt.id}-2`, schoolId: rt.schoolId, routeId: rt.id, type: r.pick(SVC.slice(1)), date: V.iso(workday(V.addDays(V.today, r.int(1, 12)))), time: r.pick(['08:30', '10:00', '15:00']), garage: r.pick(gar)[0], cost: r.int(30, 220) * 100, status: 'Scheduled' });
      });
      V.db.set('busServices', sv);
    }
    if (!V.db.has('txNotices')) {
      const ns = []; const N0 = NOW();
      V.schools().forEach((sc) => {
        const rs = routes.filter((x) => x.schoolId === sc.id); if (!rs.length) return; const r = V.seeded(V.hash('tx-not-' + sc.id)); const a = r.pick(rs);
        ns.push({ id: `txn-${sc.id}-1`, schoolId: sc.id, routeId: a.id, at: N0 - r.int(80, 170) * 60e3, kind: 'Delay', channel: 'App + SMS', n: r.int(18, 40), text: `Route ${a.no} running ~${r.int(8, 15)} min late near ${a.stops[Math.min(2, a.stops.length - 1)].name} — live ETA updated in the parent app.` });
        ns.push({ id: `txn-${sc.id}-2`, schoolId: sc.id, routeId: null, at: N0 - r.int(190, 260) * 60e3, kind: 'Automation', channel: 'App', n: V.sum(rs, (x) => x.students), text: 'Morning boarding confirmations — every RFID tap pushed to the parent app.' });
      });
      V.db.set('txNotices', ns);
    }
  }

  /* ------------------------------------------------------------ actions */
  function callDriver(rt) {
    const d = stf(rt.driverId);
    V.log(`Called ${d ? d.name : 'driver'} (Route ${rt.no}, ${rt.reg}) via masked line`, { module: ID, schoolId: rt.schoolId });
    V.toast(`Calling **${d ? d.name : 'driver'}** · Route ${rt.no} via masked line 1800-41-${1000 + (V.hash(rt.id) % 9000)} — connected`, { tone: 'good' });
  }
  function draft(rt, lang) {
    const L = liveOf(rt); const nx = L.next && L.next.name ? L.next.name : (rt.stops[0] || {}).name;
    if (lang === 'Hindi') return rt.status === 'Delayed' ? `रूट ${rt.no} (${rt.reg}) की बस ट्रैफ़िक के कारण लगभग ${rt.delayMin} मिनट देरी से चल रही है। आपके स्टॉप का लाइव समय पेरेंट ऐप में देखें। — परिवहन विभाग` : rt.status === 'Breakdown' ? `रूट ${rt.no} की बस में तकनीकी खराबी आई है। सभी बच्चे अटेंडेंट के साथ सुरक्षित हैं, दूसरी बस भेजी जा रही है। — परिवहन विभाग` : `रूट ${rt.no} की बस समय पर है। अगला स्टॉप: ${nx}। बस को पेरेंट ऐप में लाइव देखें। — परिवहन विभाग`;
    return rt.status === 'Delayed' ? `Route ${rt.no} (${rt.reg}) is running about ${rt.delayMin} min late due to traffic near ${nx}. The live ETA for your stop is updated in the parent app. — Transport desk` : rt.status === 'Breakdown' ? `Route ${rt.no} has a mechanical fault. All children are safe with the attendant; a relief bus is on its way — follow the live ETA in the parent app. — Transport desk` : `Route ${rt.no} is on schedule. Next stop: ${nx}. Track the bus live in the parent app. — Transport desk`;
  }
  function recipients(rt, aud) {
    const rs = riders(rt.id);
    if (aud === 'Absent riders') return rs.filter((s) => s.today === 'A').length;
    if (aud === 'Downstream stops') { const p = new Set(liveOf(rt).passed); return rs.filter((s) => !p.has(s.stop)).length; }
    return rs.length;
  }
  function addNotice(rt, kind, text, n, channel) {
    V.db.add('txNotices', { schoolId: rt ? rt.schoolId : V.activeSchoolId(), routeId: rt ? rt.id : null, at: NOW(), kind, channel: channel || 'App + SMS', n, text });
  }
  function notifyForm(rt, o = {}) {
    const rts = V.db.scope('routes'); if (!rts.length) return;
    const def = rt || rts.find((r) => r.status !== 'On time') || rts[0];
    const lang0 = V.state.ui.lang === 'hi' ? 'Hindi' : 'English';
    V.ui.form({
      title: 'Notify parents', sub: 'Vidyora drafts the message from live bus status — edit it, or speak your own',
      voiceSample: `bus ${def.reg}, audience downstream stops, channel WhatsApp, message bus is 15 minutes late due to a jam near the flyover, please wait at the stop`,
      values: { route: def.id, aud: o.aud || 'All stops', ch: 'App + SMS', lang: lang0, msg: draft(def, lang0) },
      fields: [
        { key: 'route', label: 'Bus', type: 'select', options: rts.map((r) => ({ value: r.id, label: r.reg })), required: true, aliases: ['bus', 'vehicle', 'gaadi'], hint: 'Registration number · route shown on the map' },
        { key: 'aud', label: 'Audience', type: 'select', options: ['All stops', 'Downstream stops', 'Absent riders'], aliases: ['audience', 'send to', 'kisko'] },
        { key: 'ch', label: 'Channel', type: 'select', options: ['App + SMS', 'WhatsApp', 'IVR voice call', 'App only'], aliases: ['channel', 'via'] },
        { key: 'lang', label: 'Language', type: 'select', options: ['English', 'Hindi', 'English + Hindi'], aliases: ['language', 'bhasha'] },
        { key: 'msg', label: 'Message', type: 'textarea', required: true, rows: 4, aliases: ['message', 'say', 'text', 'likho'] },
      ],
      submitLabel: 'Send to parents', submitIcon: 'send',
      onOpen: (m) => {
        const sel = m.el.querySelector('[name="route"]'), lg = m.el.querySelector('[name="lang"]'), ta = m.el.querySelector('[name="msg"]');
        const re = () => { const r = V.db.get('routes', sel.value); if (!r) return; ta.value = draft(r, lg.value === 'Hindi' ? 'Hindi' : 'English'); ta.classList.remove('ai-filled'); void ta.offsetWidth; ta.classList.add('ai-filled'); };
        sel.addEventListener('change', re); lg.addEventListener('change', re);
      },
      onSubmit: (v) => {
        const r = V.db.get('routes', v.route); if (!r) return false;
        const n = recipients(r, v.aud);
        addNotice(r, 'Manual', v.msg.slice(0, 160), n, v.ch);
        V.log(`${v.ch} message sent to ${n} parents on Route ${r.no} (${v.aud.toLowerCase()})`, { module: ID, schoolId: r.schoolId });
        V.toast(`Sent to **${n} parents** on Route ${r.no} via ${v.ch}`, { tone: 'good' });
        if (o.onDone) o.onDone(); else V.refresh();
      },
    });
  }
  function dispatchRelief(rt) {
    rt.status = 'Delayed'; rt.delayMin = Math.max(rt.delayMin || 0, 24); rt.relief = true; V.save();
    const n = riders(rt.id).filter((s) => s.today !== 'A').length;
    addNotice(rt, 'Breakdown', `Relief bus dispatched for Route ${rt.no}; revised ETA ~${rt.delayMin} min.`, n);
    V.log(`Relief bus dispatched for Route ${rt.no} (${rt.reg}); ${n} parents informed`, { module: ID, schoolId: rt.schoolId });
    V.notify({ title: `Relief bus dispatched · Route ${rt.no}`, text: `${rt.reg} broke down; children with the attendant. Parents informed with a revised ETA.`, tone: 'warn', icon: 'bus', schoolId: rt.schoolId, href: `transport?route=${rt.id}` });
    return `Relief bus en route for Route ${rt.no} — ${n} parents informed`;
  }
  function reroute(rt) {
    const save = Math.min(rt.delayMin || 0, 4 + (V.hash(rt.id + 'rr') % 6));
    rt.delayMin = Math.max(0, (rt.delayMin || 0) - save); if (!rt.delayMin) rt.status = 'On time'; V.save();
    V.log(`AI re-route applied to Route ${rt.no} — saves ~${save} min`, { module: ID, schoolId: rt.schoolId });
    return `Route ${rt.no} re-routed — saves ~${save} min${rt.status === 'On time' ? ', back on schedule' : ''}`;
  }

  /* ---------------------------------------------------- automations panel */
  function autoPanel(host, kvName, defs) {
    const st = V.kv(kvName, () => ({}));
    defs.forEach((d, i) => { if (!st[d.id]) st[d.id] = { on: true, last: NOW() - (i * 9 + 4) * 60e3, runs: d.runs || 0 }; });
    const draw = () => { host.innerHTML = `<div class="list">${defs.map((d) => { const s = st[d.id]; return `<div class="li cx-auto${s.on ? '' : ' off'}"><span class="ico ${s.on ? 'ai' : ''}">${V.icon(d.icon || 'workflow', 16)}</span><div class="t"><b>${V.esc(d.name)}</b><small>${V.esc(d.rule)}</small><small class="cx-am">${s.on ? `Last run ${V.fmt.rel(s.last)} · ${V.esc(d.effect())}` : 'Paused — nothing will run until resumed'}</small></div>${V.ui.toggle(s.on, 'cx-tog', d.id)}${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'cx-run', id: d.id })}</div>`; }).join('')}</div>`; };
    draw();
    V.bind(host, {
      'cx-tog': (el) => { const d = defs.find((x) => x.id === el.dataset.id); const s = st[d.id]; s.on = !s.on; V.save(); V.log(`${s.on ? 'Resumed' : 'Paused'} automation “${d.name}”`, { module: ID }); V.toast(`${d.name} — ${s.on ? 'resumed' : 'paused'}`, { tone: s.on ? 'good' : 'warn' }); draw(); },
      'cx-run': async (el) => { const d = defs.find((x) => x.id === el.dataset.id); el.classList.add('busy'); await V.ai.think(450, 850); const msg = d.run(); const s = st[d.id]; s.last = NOW(); s.runs = (s.runs || 0) + 1; V.save(); V.log(`Automation “${d.name}” ran — ${V.ai.plain(msg)}`, { module: ID }); V.toast(msg, { tone: 'ai' }); if (host.isConnected) draw(); },
    });
  }

  /* over-capacity: lease bigger buses for minibus routes that carry more children than seats */
  const LEASE = { 41: ['Mid-size school bus', 98000], 50: ['Full-size school bus', 118000] };
  function leaseInsight(routes) {
    const over = V.sortBy(routes.map((r) => ({ r, t: trips(r) })).filter((x) => x.t.occ > 1), (x) => x.t.occ, -1);
    if (!over.length) return null;
    const plan = over.map((x) => ({ ...x, cap: x.t.peak > 41 ? 50 : 41 }));
    const cost = V.sum(plan, (p) => LEASE[p.cap][1]);
    return {
      tone: 'warn',
      text: `**${over.length} route${over.length > 1 ? 's carry' : ' carries'} more children than seats** on the busiest trip — worst is Route ${over[0].r.no}${V.isGroup() ? ' (' + short(over[0].r.schoolId) + ')' : ''}: ${over[0].t.peak} riders in a ${over[0].r.capacity}-seater. Standing children breach CBSE bus norms. Leasing ${[41, 50].map((c) => { const n = plan.filter((p) => p.cap === c).length; return n ? `${n} × ${c}-seat bus${n > 1 ? 'es' : ''}` : ''; }).filter(Boolean).join(' and ')} fixes it for about **${V.fmt.inrc(cost)} a month**; the minibuses move to the reserve pool.`,
      action: { label: 'Lease bigger buses', icon: 'bus', run: () => {
        plan.forEach((p) => {
          const r = p.r; const sc = V.schoolOf(r.schoolId) || { reg: 'DL' };
          Object.assign(r, { model: LEASE[p.cap][0], capacity: p.cap, reg: `${sc.reg} ${5000 + (V.hash(r.id + 'lease') % 4900)}`, year: V.today.getFullYear(), leased: true, fitness: V.iso(V.addDays(V.today, 365)), permit: V.iso(V.addDays(V.today, 1825)), insurance: V.iso(V.addDays(V.today, 365)), puc: V.iso(V.addDays(V.today, 180)), odo: 12000 + (V.hash(r.id) % 9000), svcKm: 20000, kmpl: 5.8, gps: true, cctv: true, panic: true, cams: 3, tyre: 92 });
        });
        V.save();
        V.log(`Leased ${plan.length} larger buses for over-capacity routes (${V.fmt.inr(cost)}/month); minibuses moved to reserve`, { module: ID });
        V.notify({ title: `${plan.length} buses leased to end standing on routes`, text: `${V.fmt.inr(cost)} a month. Every child now has a seat on the busiest trip.`, tone: 'good', icon: 'bus', href: 'transport/routes' });
        later();
        return `${plan.length} leased buses assigned — no route over capacity`;
      } },
      // on the routes tab itself, bring the load chart into view instead of re-opening the same page
      secondary: { label: 'See loads', run: () => { const el = document.getElementById('tx-occ'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); else V.go('transport/routes'); } },
    };
  }

  /* ============================================================== RENDER */
  let mapSid = null, selBus = null, lastQ = null, optPick = null, optAuto = false;

  function render(root, ctx) {
    seed();
    const tab = ['live', 'routes', 'fleet', 'drivers', 'boarding'].includes(ctx.sub) ? ctx.sub : 'live';
    const routes = V.db.scope('routes');
    const late = routes.filter((r) => r.status !== 'On time');
    const docAlerts = routes.filter((r) => docIssues(r).length);
    const pg = V.ui.page(root, {
      title: 'Live <b>transport</b>',
      sub: [`${routes.length} buses`, `${V.fmt.num(V.sum(routes, (r) => riders(r.id).length))} riders`, runLabel()],
      tabs: [{ id: 'live', label: 'Live map', count: late.length || null }, { id: 'routes', label: 'Routes & optimiser' }, { id: 'fleet', label: 'Fleet & compliance', count: docAlerts.length || null }, { id: 'drivers', label: 'Drivers & attendants' }, { id: 'boarding', label: 'RFID boarding' }],
      tab,
      actions: [
        { label: 'Notify parents', icon: 'send', kind: 'soft', onClick: () => notifyForm(null) },
        { label: 'Schedule service', icon: 'wrench', kind: 'soft', onClick: () => serviceForm() },
        { label: 'Track a bus', icon: 'pin', onClick: (el) => V.ui.menu(el, [{ header: 'Jump to a bus' }, ...V.sortBy(routes, (r) => r.schoolId + String(r.no).padStart(2, '0')).slice(0, 40).map((r) => ({ label: `Route ${r.no} · ${r.reg}`, sub: `${r.status}${r.status === 'Delayed' ? ` +${r.delayMin} min` : ''}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`, icon: 'bus', run: () => { selBus = r.id; mapSid = r.schoolId; lastQ = null; if (V.router.sub && V.router.sub !== 'live') V.go('transport'); else V.refresh(); } }))]) },
      ],
    });
    if (!routes.length) { pg.body.innerHTML = V.ui.empty('No buses registered for this campus', 'bus'); return; }
    if (tab === 'live') renderLive(root, pg, ctx, routes);
    if (tab === 'routes') renderRoutes(root, pg, ctx, routes);
    if (tab === 'fleet') renderFleet(root, pg, ctx, routes);
    if (tab === 'drivers') renderDrivers(root, pg, ctx, routes);
    if (tab === 'boarding') renderBoarding(root, pg, ctx, routes);
  }

  /* ------------------------------------------------------------- live */
  const otpTrend = (sid) => {
    const r = V.seeded(V.hash('tx-otp-' + sid)); const days = []; let d = V.today, n = 0;
    while (days.length < 13 && n < 30) { if (d.getDay() !== 0) days.unshift(d); d = V.addDays(d, -1); n++; }
    const rts = V.db.where('routes', (x) => x.schoolId === sid);
    return days.map((dd, i) => ({ d: V.iso(dd), v: i === days.length - 1 ? (100 * rts.filter((x) => x.status === 'On time').length) / (rts.length || 1) : V.clamp(r.gauss(93, 2.6), 82, 100) }));
  };
  function renderLive(root, pg, ctx, routes) {
    if (ctx.query.route && ctx.query.route !== lastQ) { lastQ = ctx.query.route; const q = V.db.get('routes', ctx.query.route); if (q && V.inScope(q)) { selBus = q.id; mapSid = q.schoolId; } }
    if (!V.isGroup()) mapSid = V.state.ui.school; else if (!mapSid || !V.schoolOf(mapSid)) mapSid = V.activeSchoolId();
    if (selBus) { const b = V.db.get('routes', selBus); if (!b || b.schoolId !== mapSid || !V.inScope(b)) selBus = null; }
    const mrts = routes.filter((r) => r.schoolId === mapSid);
    const late = routes.filter((r) => r.status === 'Delayed'), brk = routes.filter((r) => r.status === 'Breakdown');
    const crew = V.db.scope('transportCrew');
    const docAlerts = routes.filter((r) => docIssues(r).length);
    const allR = routes.flatMap((r) => riders(r.id));
    const riding = allR.filter((s) => s.today !== 'A').length;
    const missed = routes.reduce((n, rt) => n + riders(rt.id).filter((s) => s.today !== 'A' && tapsOf(s, rt).am.st === 'Missed').length, 0);
    const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const trend = ids.map((id) => otpTrend(id));
    const otpSeries = trend[0].map((_, i) => V.avg(trend, (t) => t[i].v));

    // AI insights
    const ins = [];
    const worst = V.sortBy(late, (r) => r.delayMin, -1)[0];
    if (brk.length) { const b = brk[0]; ins.push({ tone: 'bad', text: `**Route ${b.no}${V.isGroup() ? ' (' + short(b.schoolId) + ')' : ''}** (${b.reg}) has broken down with ${riders(b.id).filter((s) => s.today !== 'A').length} riders. Nearest spare: a reserve 41-seater at the campus depot, ~9 min away.`, action: { label: 'Dispatch relief bus & inform parents', icon: 'bus', run: () => { later(); return dispatchRelief(b); } }, secondary: { label: 'Track', run: () => { selBus = b.id; mapSid = b.schoolId; V.refresh(); } } }); }
    if (worst) { const L = liveOf(worst); const p = new Set(L.passed); const down = riders(worst.id).filter((s) => !p.has(s.stop) && s.today !== 'A').length; ins.push({ tone: 'warn', text: `**Route ${worst.no}${V.isGroup() ? ' (' + short(worst.schoolId) + ')' : ''}** is **${worst.delayMin} min late**${L.next && L.next.name ? ` approaching ${L.next.name}` : ''}. An alternate via the service lane saves ~${Math.min(worst.delayMin, 4 + (V.hash(worst.id + 'rr') % 6))} min${down ? `; ${down} parents at downstream stops should get revised ETAs` : ''}.`, action: { label: 'Re-route & notify downstream', icon: 'route', run: () => { const m = reroute(worst); addNotice(worst, 'Delay', `Route ${worst.no} re-routed; revised ETAs pushed to downstream stops.`, down); later(); return m + (down ? ` · ${down} parents updated` : ''); } }, secondary: { label: 'Track', run: () => { selBus = worst.id; mapSid = worst.schoolId; V.refresh(); } } }); }
    const speeder = V.sortBy(crew.filter((c) => c.role === 'Driver'), (c) => c.overspeed, -1)[0];
    if (speeder && speeder.overspeed >= 2) { const s = stf(speeder.staffId), rt = V.db.get('routes', speeder.route); ins.push({ tone: 'warn', text: `**${s ? s.name : 'A driver'}**${rt ? ` (Route ${rt.no})` : ''} crossed the 40 km/h school-bus limit **${speeder.overspeed} times** this month, peaking at ${42 + (V.hash(speeder.id) % 6)} km/h. The fleet averages ${(V.avg(crew.filter((c) => c.role === 'Driver'), (c) => c.overspeed)).toFixed(1)} per driver.`, action: { label: 'Warn & book refresher', icon: 'steer', run: () => { speeder.refresher = V.iso(V.addDays(V.today, 3)); speeder.warned = NOW(); V.save(); V.log(`Overspeed warning issued to ${s ? s.name : 'driver'}; defensive-driving refresher booked for ${V.fmt.date(speeder.refresher)}`, { module: ID, schoolId: speeder.schoolId }); return `Warning logged; refresher booked for ${V.fmt.date(speeder.refresher, 'day')}`; } } }); }
    const lease = leaseInsight(routes); if (lease) ins.push(lease);
    V.ai.strip(pg.ai, ins.slice(0, 4));

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Buses on the road', value: routes.length - brk.length, sub: `${late.length + brk.length} need attention`, icon: 'bus' },
        { label: 'On-time performance', value: routes.filter((r) => r.status === 'On time').length / routes.length, fmt: 'pct', sub: `since ${V.fmt.date(trend[0][0].d, 'short')}`, spark: otpSeries, icon: 'clock' },
        { label: 'Riding today', value: riding, sub: `${missed} missed the bus`, icon: 'users', href: 'transport/boarding' },
        { label: 'Avg delay', value: late.length ? Math.round(V.avg(late, (r) => r.delayMin)) : 0, suffix: 'min', sub: `${late.length} delayed bus${late.length === 1 ? '' : 'es'}`, icon: 'history' },
        { label: 'Overspeed · 30 days', value: V.sum(crew, (c) => c.overspeed || 0), sub: `${crew.filter((c) => c.overspeed >= 3).length} drivers with 3 or more`, icon: 'gauge', href: 'transport/drivers' },
      ])}
      <div class="tx-live mt">
        <section class="panel tx-mapp">
          <div class="tx-ov tl">${V.isGroup() ? V.ui.seg(V.schools().map((s) => ({ id: s.id, label: s.short })), mapSid, 'tx-campus') : `<span class="tx-chip"><b>${V.esc(V.school().short)}</b>&nbsp;· ${mrts.length} buses</span>`}</div>
          <div class="tx-ov tr"><span class="tx-chip"><span class="live-dot"></span>Live GPS · ${runLabel()}</span></div>
          <div class="tx-ov bl">${['On time', 'Delayed', 'Breakdown'].map((s) => `<span class="tx-chip"><i style="background:${SCOL[s]}"></i>${s} <b>${mrts.filter((r) => r.status === s).length}</b></span>`).join('')}</div>
          <div class="tx-mapbox">${mapSvg(mapSid, mrts, selBus)}</div>
        </section>
        <section class="panel tx-side"><div class="tx-side-in" id="tx-side"></div></section>
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: V.isGroup() ? 'On-time arrivals by campus' : 'On-time arrivals', sub: `Share of buses reaching campus on schedule · school days since ${V.fmt.date(trend[0][0].d, 'short')}`, body: '<div class="chart" id="tx-c1"></div>' })}
        ${V.isGroup() ? V.ui.panel({ title: 'Campus comparison', sub: 'Click a campus to put it on the map', flush: true, body: '<div id="tx-cmp"></div>' }) : V.ui.panel({ title: 'Delay by route today', sub: 'Minutes behind schedule · amber = delayed, red = breakdown', body: '<div class="chart" id="tx-c2"></div>' })}
      </div>
      <section class="panel mt" id="tx-tbl"></section>
      ${V.ui.panel({ title: 'Automations on this fleet', sub: 'Rules Vidyora runs on its own — pause, resume or run any of them now', flush: true, cls: 'mt', body: '<div id="tx-auto"></div>' })}`;

    // charts
    V.chart.line(pg.body.querySelector('#tx-c1'), { labels: trend[0].map((p) => V.fmt.date(p.d, 'short')), series: [{ name: V.isGroup() ? 'Group average' : 'On time', values: otpSeries }], fmt: (v) => Math.round(v) + '%', min: 70, max: 100, height: 240 });
    if (!V.isGroup()) V.chart.bar(pg.body.querySelector('#tx-c2'), { labels: mrts.map((r) => 'R' + r.no), series: [{ name: 'Delay (min)', values: mrts.map((r) => (r.status === 'Breakdown' ? Math.max(25, r.delayMin) : r.status === 'Delayed' ? r.delayMin : 0.4)), colors: mrts.map((r) => (r.status === 'Breakdown' ? 'var(--bad)' : r.status === 'Delayed' ? 'var(--s4)' : 'var(--good)')) }], fmt: (v) => (v < 1 ? '0' : Math.round(v)) + ' min', height: 240, max: 30 });
    else {
      const rows = V.schools().map((s) => { const rs = routes.filter((r) => r.schoolId === s.id); const cr = crew.filter((c) => c.schoolId === s.id); return { s, n: rs.length, otp: rs.filter((r) => r.status === 'On time').length / (rs.length || 1), dl: V.avg(rs.filter((r) => r.status !== 'On time'), (r) => r.delayMin) || 0, riders: V.sum(rs, (r) => riders(r.id).length), occ: V.avg(rs, (r) => trips(r).occ), docs: rs.filter((r) => docIssues(r).length).length, os: V.sum(cr, (c) => c.overspeed || 0) }; });
      pg.body.querySelector('#tx-cmp').innerHTML = `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Buses</th><th>On time</th><th class="r">Avg delay</th><th class="r">Riders</th><th class="r">Peak load</th><th class="r">Doc alerts</th></tr></thead><tbody>${rows.map((x) => `<tr class="clk${x.s.id === mapSid ? ' sel' : ''}" data-act="tx-campus" data-v="${x.s.id}"><td><div class="who"><span class="cx-code" style="background:${x.s.color}">${x.s.code}</span><b>${V.esc(x.s.short)}</b></div></td><td class="r num">${x.n}</td><td><div class="row gap-s">${V.ui.progress(x.otp, { tone: x.otp < 0.8 ? 'warn' : 'good', w: 60 })}<span class="num">${Math.round(x.otp * 100)}%</span></div></td><td class="r num">${x.dl ? Math.round(x.dl) + ' min' : '—'}</td><td class="r num">${V.fmt.num(x.riders)}</td><td class="r num">${Math.round(x.occ * 100)}%</td><td class="r">${x.docs ? V.ui.badge(String(x.docs), 'warn') : V.ui.badge('0', 'good')}</td></tr>`).join('')}</tbody></table></div>`;
    }

    // fleet status table
    V.ui.table(pg.body.querySelector('#tx-tbl'), {
      rows: routes, pageSize: 8, search: 'Search route, registration, driver, stop…', searchKeys: ['reg', 'name', (r) => (stf(r.driverId) || {}).name, (r) => r.stops.map((s) => s.name).join(' '), (r) => 'route ' + r.no],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'status', label: 'Any status', options: ['On time', 'Delayed', 'Breakdown'] }, { key: 'occ', label: 'Load', options: ['Over capacity', 'Under 60%'], test: (r, v) => (v === 'Over capacity' ? trips(r).occ > 1 : trips(r).occ < 0.6) }],
      columns: [
        { key: 'no', label: 'Route', sort: (r) => r.schoolId + String(r.no).padStart(2, '0'), render: (r) => `<div class="who"><span class="tx-no" style="--c:${rcol(r)}">${r.no}</span><div style="min-width:0"><b>${V.esc(r.stops[0].name)} → campus</b><small>${r.stops.length} stops${V.isGroup() ? ' · ' + short(r.schoolId) : ''}</small></div></div>` },
        { key: 'reg', label: 'Vehicle', render: (r) => `<b style="font-weight:560">${V.esc(r.reg)}</b><div class="muted" style="font-size:12px">${V.esc(r.model)}</div>` },
        { key: 'driverId', label: 'Crew', render: (r) => `${V.esc((stf(r.driverId) || {}).name || '—')}<div class="muted" style="font-size:12px">${V.esc((stf(r.attendantId) || {}).name || '—')}</div>` },
        { key: 'status', label: 'Status', sort: (r) => (r.status === 'Breakdown' ? 99 : r.delayMin), render: (r) => V.ui.badge(r.status === 'Delayed' ? `Delayed ${r.delayMin} min` : r.status, TONE[r.status]) },
        { key: 'students', label: 'Peak load', sort: (r) => trips(r).occ, render: (r) => { const t = trips(r); return `<div class="row gap-s">${V.ui.progress(Math.min(1, t.occ), { tone: t.occ > 1 ? 'bad' : t.occ > 0.9 ? 'warn' : 'good', w: 56 })}<span class="num">${t.peak}/${r.capacity}</span></div>`; } },
        { key: 'tech', label: 'Telematics', render: (r) => `<div class="tx-tele">${[['GPS tracker', r.gps, 'radio'], ['CCTV', r.cctv, 'video'], ['Panic button', r.panic, 'siren'], ['RFID reader', r.rfid !== false, 'scan']].map(([k, on, ic]) => `<span class="${on ? 'on' : 'off'}" data-tip="${k}${on ? ' · working' : ' · offline'}">${V.icon(ic, 14)}</span>`).join('')}</div>` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'pin', tip: 'Track on map', attrs: 'data-ract="track"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'phone', tip: 'Call driver', attrs: 'data-ract="call"' })}${V.ui.btn('Notify', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="notify"' })}</div>` },
      ],
      actions: { track: (r) => { selBus = r.id; mapSid = r.schoolId; V.refresh(); scrollTop(); }, call: (r) => callDriver(r), notify: (r) => notifyForm(r) },
      onRow: (r) => routeDrawer(r),
      bulk: [{ label: 'Notify parents', icon: 'send', run: (rows) => { const n = V.sum(rows, (r) => riders(r.id).length); rows.forEach((r) => addNotice(r, 'Manual', 'Bulk status update from the transport desk.', riders(r.id).length)); V.log(`Status update sent to ${n} parents on ${rows.length} routes`, { module: ID }); V.toast(`Update sent to **${n} parents** on ${rows.length} routes`, { tone: 'good' }); } }],
    });

    autoPanel(pg.body.querySelector('#tx-auto'), 'txAuto', [
      { id: 'approach', icon: 'bell', name: 'Bus approaching your stop', rule: 'When a bus is 5 min from a stop → push alert to parents at that stop (English/Hindi by preference)', effect: () => `${V.fmt.num(Math.round(riding * 0.92))} alerts today`, run: () => `Approach alerts refreshed for ${routes.length - brk.length} buses on the road` },
      { id: 'delay', icon: 'clock', name: 'Delay escalation', rule: 'Delay over 10 min → notify every parent on the route + transport in-charge; over 20 min → principal', effect: () => `${late.length} route${late.length === 1 ? '' : 's'} flagged now`, run: () => { late.forEach((r) => addNotice(r, 'Delay', `Automatic delay alert: Route ${r.no} running ${r.delayMin} min late.`, riders(r.id).length)); return late.length ? `Delay alerts sent for ${late.length} route${late.length === 1 ? '' : 's'} (${V.sum(late, (r) => riders(r.id).length)} parents)` : 'No route is delayed over 10 min — nothing to send'; } },
      { id: 'speed', icon: 'gauge', name: 'Overspeed watch', rule: 'Speed above 40 km/h for 20 s → cabin buzzer, SMS to transport manager, logged on the driver’s record', effect: () => `${crew.filter((c) => c.overspeed).length} drivers with events this month`, run: () => `Speed check done — ${mrts.filter((r) => liveOf(r).speed > r.speedLimit).length} bus(es) above limit right now` },
      { id: 'missed', icon: 'phone', name: 'Missed-bus IVR call', rule: 'No RFID tap by the stop’s pickup time + 5 min, and not marked absent → automated call to the parent', effect: () => `${missed} calls placed today`, run: () => `IVR calls queued for ${missed} parents of riders without a tap` },
      { id: 'docs', icon: 'file', name: 'Document expiry', rule: 'Fitness, permit, insurance or PUC within 30 days → task to fleet manager with renewal checklist', effect: () => `${docAlerts.length} bus${docAlerts.length === 1 ? '' : 'es'} on the list`, run: () => `Renewal tasks created for ${docAlerts.length} buses` },
    ]);

    // side panel + live loop
    const side = pg.body.querySelector('#tx-side');
    const drawSide = () => {
      const rt = selBus ? V.db.get('routes', selBus) : null;
      side.innerHTML = rt ? detailHtml(rt) : `<div class="tx-sh"><b>Buses · ${V.esc(short(mapSid))}</b><small>Tap a bus to see crew, speed and riders</small></div><div class="tx-list">${V.sortBy(mrts, (r) => (r.status === 'Breakdown' ? -2 : r.status === 'Delayed' ? -1 : 0) * 100 + r.no).map((r) => `<button type="button" class="tx-bl" data-act="tx-sel" data-id="${r.id}"><span class="tx-no" style="--c:${rcol(r)}">${r.no}</span><span class="t"><b>${V.esc(r.reg)}</b><small data-live="nx-${r.id}">…</small></span><span class="r">${V.ui.badge(r.status === 'Delayed' ? `+${r.delayMin} min` : r.status, TONE[r.status], { dot: false })}<small>${riders(r.id).length} riders</small></span></button>`).join('')}</div>`;
      tick();
    };
    const svg = pg.body.querySelector('.tx-map');
    const marks = {}; V.$$('[data-bus]', svg).forEach((m) => { marks[m.dataset.bus] = m; });
    const tick = () => {
      if (selBus) { const rt = V.db.get('routes', selBus); if (rt) tickDetail(side, rt); return; }
      mrts.forEach((r) => { const el = side.querySelector(`[data-live="nx-${r.id}"]`); if (!el) return; const L = liveOf(r); el.textContent = r.status === 'Breakdown' ? 'Stationary · relief requested' : L.ended ? (L.dir === 'pickup' ? 'Reached campus' : 'Run complete') : `Next ${L.next && L.next.name ? L.next.name : 'campus'} · ${L.next ? L.etaTo(L.next) : 0} min`; });
    };
    drawSide();
    let lastSlow = 0;
    const frame = (t) => {
      if (!svg.isConnected) return;
      const now = NOW();
      mrts.forEach((r) => { const m = marks[r.id]; if (!m) return; const L = liveOf(r, now); m.setAttribute('transform', `translate(${L.x.toFixed(1)} ${L.y.toFixed(1)})`); });
      if (t - lastSlow > 1000) { lastSlow = t; mrts.forEach((r) => { const m = marks[r.id]; if (m) m.setAttribute('class', `tx-bus ${TONE[r.status]}${selBus === r.id ? ' on' : ''}`); }); tick(); }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    const select = (id) => {
      selBus = id || null;
      V.$$('.tx-rl', svg).forEach((pl, i) => { const r = mrts[i]; pl.setAttribute('class', `tx-rl${selBus ? (r && r.id === selBus ? ' on' : ' dim') : ''}`); });
      drawSide();
    };
    V.bind(root, {
      'tx-sel': (el) => select(el.dataset.id === selBus ? null : el.dataset.id),
      'tx-back': () => select(null),
      'tx-campus': (el) => { mapSid = el.dataset.v; selBus = null; V.refresh(); },
      'tx-staff': (el) => V.openStaff(el.dataset.id),
      'tx-call': () => { const r = V.db.get('routes', selBus); if (r) callDriver(r); },
      'tx-notify': () => { const r = V.db.get('routes', selBus); if (r) notifyForm(r); },
      'tx-relief': () => { const r = V.db.get('routes', selBus); if (r) { V.toast(dispatchRelief(r), { tone: 'good' }); V.refresh(); } },
      'tx-reroute': async (el) => { const r = V.db.get('routes', selBus); if (!r) return; el.classList.add('busy'); await V.ai.think(500, 900); V.toast(reroute(r), { tone: 'ai' }); V.refresh(); },
      'tx-cctv': () => { const r = V.db.get('routes', selBus); if (!r) return; V.log(`Viewed in-bus CCTV for Route ${r.no}`, { module: ID, schoolId: r.schoolId }); cctvModal(r); },
    });
  }
  function detailHtml(rt) {
    const d = stf(rt.driverId), a = stf(rt.attendantId), cd = d ? crewOf(d.id) : null; const tr = trips(rt); const L = liveOf(rt);
    return `<div class="tx-det">
      <div class="row between"><button type="button" class="btn btn-ghost btn-xs" data-act="tx-back">${V.icon('chevron-left', 14)}<span>All buses</span></button>${V.ui.badge(rt.status === 'Delayed' ? `Delayed ${rt.delayMin} min` : rt.status, TONE[rt.status])}</div>
      <div class="tx-dh"><span class="tx-no lg" style="--c:${rcol(rt)}">${rt.no}</span><div class="grow"><b>${V.esc(rt.reg)}</b><small>${V.esc(rt.model)} · ${rt.capacity} seats · ${V.esc(rt.fuel || '')}</small></div></div>
      <div class="tx-gs">
        <div class="tx-g"><svg viewBox="0 0 100 58" class="tx-gauge"><path d="M10 52 A40 40 0 0 1 90 52" class="bg" pathLength="100"/><path d="M10 52 A40 40 0 0 1 90 52" class="fg" pathLength="100" data-live="arc"/><line class="lim" x1="67" y1="22.6" x2="73" y2="12.2"/></svg><div><b class="num" data-live="spd">0</b><small>km/h · limit ${rt.speedLimit}</small></div></div>
        <div class="tx-g2"><small>${L.dir === 'pickup' ? 'Next pickup' : 'Next drop'}</small><b data-live="next">—</b><small data-live="eta">—</small></div>
      </div>
      <div class="tx-prog"><i data-live="prog"></i></div>
      <div class="tx-sec"><span>Crew</span></div>
      <div class="list tx-crew">
        ${d ? `<div class="li clk" data-act="tx-staff" data-id="${d.id}">${V.ui.avatar(d.name, { size: 32 })}<div class="t"><b>${V.esc(d.name)}</b><small>Driver · ${cd ? cd.years + ' yrs on the job · ' : ''}${cd && cd.licExp ? 'licence till ' + V.fmt.date(cd.licExp, 'short') : ''}</small></div>${V.ui.badge('★ ' + d.rating, 'neutral', { dot: false })}</div>` : ''}
        ${a ? `<div class="li clk" data-act="tx-staff" data-id="${a.id}">${V.ui.avatar(a.name, { size: 32 })}<div class="t"><b>${V.esc(a.name)}</b><small>Attendant · police ${V.esc((crewOf(a.id) || {}).police || a.verification).toLowerCase()}</small></div></div>` : ''}
      </div>
      <div class="tx-sec"><span>On board · RFID</span><b data-live="onb">—</b></div>
      <div class="tx-onb" data-live="onblist"></div>
      <div class="row wrap gap-s mt-s">${[['GPS live', rt.gps, 'radio'], [`CCTV · ${rt.cams || 0} cams`, rt.cctv, 'video'], ['Panic armed', rt.panic, 'siren'], ['Governor 40', rt.governor !== false, 'gauge']].map(([k, on, ic]) => `<span class="cx-tag ${on ? 'on' : 'off'}">${V.icon(ic, 12)}${k}</span>`).join('')}</div>
      <div class="tx-sec"><span>${L.dir === 'pickup' ? 'Stops · pickup' : 'Stops · drop'}</span><small class="muted">Trip A ${V.esc(tr.labA)} · ${tr.a} · Trip B ${tr.b}</small></div>
      <div class="tx-stops">${L.P.stops.map((s, i) => `<div class="tx-st" data-sti="${i}"><i></i><span>${V.esc(s.name || 'Campus')}</span><em data-live="st-${i}"></em></div>`).join('')}</div>
      <div class="tx-acts">
        ${V.ui.btn('Call driver', { kind: 'soft', size: 'sm', icon: 'phone', act: 'tx-call' })}${V.ui.btn('Notify parents on this route', { kind: 'primary', size: 'sm', icon: 'send', act: 'tx-notify' })}
        ${rt.status === 'Breakdown' ? V.ui.btn('Dispatch relief bus', { kind: 'danger', size: 'sm', icon: 'bus', act: 'tx-relief' }) : rt.status === 'Delayed' ? V.ui.btn('AI re-route', { kind: 'ai', size: 'sm', icon: 'route', act: 'tx-reroute' }) : ''}${rt.cctv ? V.ui.btn('In-bus CCTV', { kind: 'ghost', size: 'sm', icon: 'video', act: 'tx-cctv' }) : ''}
      </div>
    </div>`;
  }
  function tickDetail(host, rt) {
    const L = liveOf(rt); const q = (k) => host.querySelector(`[data-live="${k}"]`);
    const spd = q('spd'); if (!spd) return;
    spd.textContent = L.speed; const arc = q('arc'); arc.style.strokeDashoffset = 100 - Math.min(100, (L.speed / 60) * 100); arc.classList.toggle('over', L.speed > rt.speedLimit);
    q('next').textContent = rt.status === 'Breakdown' ? 'Stationary' : L.ended ? (L.dir === 'pickup' ? 'Reached campus' : 'Run complete') : L.next ? L.next.name || 'Campus' : '—';
    q('eta').textContent = rt.status === 'Breakdown' ? 'Relief bus requested' : L.ended ? 'All riders tapped out' : L.next ? `ETA ${L.etaTo(L.next)} min${rt.status === 'Delayed' ? ` · ${rt.delayMin} min late` : ''}` : '';
    q('prog').style.width = (L.progress * 100).toFixed(1) + '%';
    const ob = onboard(L); q('onb').textContent = `${ob.length} of ${riders(rt.id).length}`;
    q('onblist').innerHTML = ob.length ? ob.slice(0, 6).map((s) => { const t = tapsOf(s, rt); return `<span class="tx-kid" data-tip="${V.esc(`${s.name} · ${V.fmt.cls(s.grade, s.section)} · ${s.stop}${t.am.on ? ' · tapped ' + t.am.on : ''}`)}">${V.ui.avatar(s.name, { size: 24 })}<span>${V.esc(s.first)}</span></span>`; }).join('') + (ob.length > 6 ? `<span class="muted" style="font-size:12px">+${ob.length - 6} more</span>` : '') : `<span class="muted" style="font-size:12.5px">${L.ended ? 'Bus empty — last-child check done by attendant' : 'No riders on board yet'}</span>`;
    L.P.stops.forEach((s, i) => { const el = q('st-' + i); if (!el) return; const row = el.parentElement; const done = s.d <= L.dist + 0.5; row.classList.toggle('done', done); row.classList.toggle('nx', !done && L.next === s); el.textContent = done ? 'Passed' : rt.status === 'Breakdown' ? '—' : `${L.etaTo(s)} min`; });
  }
  function cctvModal(rt) {
    V.ui.modal({ title: `In-bus CCTV · Route ${rt.no}`, sub: `${rt.reg} · ${rt.cams} cameras · streaming over 4G, 15-day DVR retention`, size: 'lg',
      body: `<div class="tx-cams">${Array.from({ length: rt.cams || 2 }, (_, i) => `<div class="tx-cam"><span class="tx-cam-h">${['Front · door', 'Aisle', 'Rear'][i] || 'Cam ' + (i + 1)}</span><span class="tx-cam-t">REC ● ${V.fmt.time(NOW())}</span><div class="tx-cam-s">${Array.from({ length: 6 }, (_, k) => `<i style="left:${12 + k * 14}%;animation-delay:${k * 0.4}s"></i>`).join('')}</div></div>`).join('')}</div><p class="muted mt-s" style="font-size:12.5px">AI on the DVR watches for: child left behind after the last stop, door opened while moving, driver drowsiness and mobile phone use.</p>`,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Save 2-min clip', icon: 'download', onClick: () => { V.log(`Saved 2-minute CCTV clip from Route ${rt.no}`, { module: ID, schoolId: rt.schoolId }); V.toast('Clip saved to the incident vault (retained 90 days)', { tone: 'good' }); } }] });
  }

  /* ------------------------------------------------------------ routes */
  const OPT = {};
  function bestOrder(rt) {
    const key = rt.id + rt.stops.map((s) => s.name).join('|'); if (OPT[key]) return OPT[key];
    const g = geo(rt.schoolId); const pts = rt.stops.map((s) => nodeOf(g, s.name)); const n = pts.length;
    const md = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    const cost = (o) => { let c = md(pts[o[n - 1]], g.campus); for (let i = 1; i < n; i++) c += md(pts[o[i - 1]], pts[o[i]]); return c; };
    const a = pts.map((_, i) => i); let best = a.slice(), bc = cost(a);
    const c = new Array(n).fill(0); let i = 0;
    while (i < n) { if (c[i] < i) { const k = i % 2 ? c[i] : 0; const t = a[k]; a[k] = a[i]; a[i] = t; const v = cost(a); if (v < bc - 1) { bc = v; best = a.slice(); } c[i]++; i = 0; } else { c[i] = 0; i++; } }
    const stops = best.map((k) => rt.stops[k]);
    const km0 = path(rt, 'pickup').km, km1 = path(Object.assign({}, rt, { stops }), 'pickup').km;
    return (OPT[key] = { stops, km0, km1, saved: Math.max(0, km0 - km1), same: best.every((v, k) => v === k) || km0 - km1 < 0.3 });
  }
  const modelMin = (km, n) => Math.round((km / 24) * 60 + n * 1.5);
  function retime(rt, stops) {
    const P = path(Object.assign({}, rt, { stops }), 'pickup'); const arr = toMin(rt.arrive);
    return stops.map((s, i) => ({ name: s.name, time: hm(arr - (((P.len - P.stops[i].d) * KM_PX) / 24) * 60 - (stops.length - i) * 1.5) }));
  }
  const monthly = (rt, km) => Math.round(((km * 4 * 24) / (rt.kmpl || 5.5)) * city(rt.schoolId).price);
  function applyOpt(rt, quiet) {
    const o = bestOrder(rt); if (o.same) return 0;
    const old = {}; rt.stops.forEach((s) => { old[s.name] = s.time; });
    const ns = retime(rt, o.stops); const moved = ns.filter((s) => old[s.name] !== s.time).length;
    rt.stops = ns; rt.name = `Route ${rt.no} · ${ns[0].name} – ${ns[ns.length - 1].name}`; rt.optimised = { at: NOW(), saved: +o.saved.toFixed(1) }; V.save();
    addNotice(rt, 'Revised timings', `Route ${rt.no} optimised — new pickup times for ${moved} stops from tomorrow.`, riders(rt.id).length);
    V.log(`Applied AI stop sequence to Route ${rt.no}: −${o.saved.toFixed(1)} km/trip, ${V.fmt.inr(monthly(rt, o.saved))}/month fuel saved`, { module: ID, schoolId: rt.schoolId });
    if (!quiet) V.notify({ title: `Route ${rt.no} re-sequenced by AI`, text: `${o.saved.toFixed(1)} km shorter per trip. Parents at ${moved} stops get revised pickup times from tomorrow.`, tone: 'good', icon: 'route', schoolId: rt.schoolId, href: 'transport/routes' });
    return o.saved;
  }
  function optHtml(rt) {
    const o = bestOrder(rt);
    if (o.same) return `<div class="tx-optok">${V.icon('check-circle', 22)}<div><b>Route ${rt.no} is already on its shortest sequence</b><p class="muted">${o.km0.toFixed(1)} km from ${V.esc(rt.stops[0].name)} to campus · no re-ordering beats it by more than 300 m.</p></div></div>`;
    const ns = retime(rt, o.stops); const old = {}; rt.stops.forEach((s) => { old[s.name] = s.time; });
    const m0 = modelMin(o.km0, rt.stops.length), m1 = modelMin(o.km1, rt.stops.length);
    const stat = (l, a, b, good) => `<div class="tx-os"><small>${l}</small><div><span class="muted">${a}</span>${V.icon('arrow-right', 14)}<b>${b}</b></div><em>${good}</em></div>`;
    return `<div class="tx-optgrid">
        <figure><figcaption>Current sequence · ${o.km0.toFixed(1)} km</figcaption>${mapSvg(rt.schoolId, [rt], rt.id, { mini: true, dir: 'pickup', nums: true })}</figure>
        <figure class="after"><figcaption>${V.icon('sparkles', 13)} AI sequence · ${o.km1.toFixed(1)} km</figcaption>${mapSvg(rt.schoolId, [Object.assign({}, rt, { stops: o.stops })], rt.id, { mini: true, dir: 'pickup', nums: true })}</figure>
      </div>
      <div class="tx-ostats">${stat('Distance per trip', o.km0.toFixed(1) + ' km', o.km1.toFixed(1) + ' km', `−${o.saved.toFixed(1)} km (${Math.round((o.saved / o.km0) * 100)}%)`)}${stat('Ride time', m0 + ' min', m1 + ' min', `−${m0 - m1} min for the first stop`)}${stat('Fuel per month', V.fmt.inr(monthly(rt, o.km0)), V.fmt.inr(monthly(rt, o.km1)), `saves ${V.fmt.inr(monthly(rt, o.saved))}`)}${stat('CO₂ per month', Math.round(o.km0 * 96 * 0.82) + ' kg', Math.round(o.km1 * 96 * 0.82) + ' kg', `−${Math.round(o.saved * 96 * 0.82)} kg`)}</div>
      <div class="grid g2 mt"><div><div class="tx-sec"><span>Now</span></div><ol class="tx-ol">${rt.stops.map((s) => `<li><span>${V.esc(s.name)}</span><b class="num">${s.time}</b></li>`).join('')}<li class="camp"><span>Campus</span><b class="num">${rt.arrive}</b></li></ol></div>
        <div><div class="tx-sec"><span>Proposed</span></div><ol class="tx-ol">${ns.map((s) => { const dlt = toMin(s.time) - toMin(old[s.name]); return `<li><span>${V.esc(s.name)}</span><b class="num">${s.time}</b>${dlt ? V.ui.badge(`${dlt > 0 ? '+' : '−'}${Math.abs(dlt)} min`, dlt > 0 ? 'good' : 'warn', { dot: false }) : ''}</li>`; }).join('')}<li class="camp"><span>Campus</span><b class="num">${rt.arrive}</b></li></ol></div></div>
      <div class="row wrap mt">${V.ui.btn('Apply new sequence', { kind: 'primary', icon: 'check', act: 'tx-opt-apply', id: rt.id })}${V.ui.btn('Discard', { kind: 'ghost', act: 'tx-opt-clear' })}<span class="muted" style="font-size:12.5px">Campus arrival stays ${rt.arrive}. Parents get revised pickup times automatically (green = later pickup).</span></div>`;
  }
  function renderRoutes(root, pg, ctx, routes) {
    const rows = routes.map((rt) => ({ id: rt.id, rt, t: trips(rt), km: path(rt, 'pickup').km, o: bestOrder(rt) }));
    const saveKm = V.sum(rows, (x) => (x.o.same ? 0 : x.o.saved));
    const saveRs = V.sum(rows, (x) => (x.o.same ? 0 : monthly(x.rt, x.o.saved)));
    const overCap = rows.filter((x) => x.t.occ > 1);
    const cand = V.sortBy(rows.filter((x) => !x.o.same), (x) => x.o.saved, -1);
    if (!optPick || !routes.some((r) => r.id === optPick)) optPick = (cand[0] || rows[0]).id;
    V.ai.strip(pg.ai, [
      cand.length ? { tone: 'good', text: `Re-sequencing stops on **${cand.length} route${cand.length > 1 ? 's' : ''}** cuts **${saveKm.toFixed(1)} km per trip** — about **${V.fmt.inr(saveRs)} a month** in fuel — while every bus still reaches campus at the same time.`, action: { label: `Apply to all ${cand.length}`, icon: 'route', run: () => { const km = V.sum(cand, (x) => applyOpt(x.rt, true)); V.notify({ title: `AI re-sequenced ${cand.length} routes`, text: `${km.toFixed(1)} km shorter per trip in total; parents informed of new pickup times.`, tone: 'good', icon: 'route', href: 'transport/routes' }); setTimeout(V.refresh, 900); return `${cand.length} routes optimised · ${km.toFixed(1)} km/trip saved`; } } } : { tone: 'good', text: 'Every route already runs its shortest stop sequence.' },
      leaseInsight(routes),
      { tone: 'info', text: `Morning runs in two waves — **Trip A** for seniors, **Trip B** ${TRIPB} min later for the junior wing — so each bus carries about half its riders at a time.` },
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Route km per day', value: Math.round(V.sum(rows, (x) => x.km) * 4), suffix: 'km', sub: '2 morning + 2 afternoon trips', icon: 'route' },
        { label: 'Riders', value: V.sum(rows, (x) => x.t.n), sub: `${V.fmt.num(V.sum(rows, (x) => x.t.a))} Trip A · ${V.fmt.num(V.sum(rows, (x) => x.t.b))} Trip B`, icon: 'users' },
        { label: 'Avg peak load', value: V.avg(rows, (x) => x.t.occ), fmt: 'pct', sub: 'busiest trip vs seats', icon: 'gauge' },
        { label: 'Over capacity', value: overCap.length, sub: 'routes on the busiest trip', tone: overCap.length ? 'bad' : 'good', icon: 'alert' },
        { label: 'AI saving potential', value: saveRs, fmt: 'inrc', sub: 'fuel per month', icon: 'sparkles' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'AI route optimiser', sub: 'Re-sequences stops on the real road grid to cut distance, keeping campus arrival fixed', body: `<div class="row wrap gap-s"><select class="sel" id="tx-opt-sel" style="width:auto;min-width:260px">${V.sortBy(routes, (r) => r.schoolId + String(r.no).padStart(2, '0')).map((r) => `<option value="${r.id}" ${r.id === optPick ? 'selected' : ''}>Route ${r.no} · ${V.esc(r.reg)}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}${bestOrder(r).same ? ' (optimal)' : ''}</option>`).join('')}</select>${V.ui.btn('Optimise', { kind: 'ai', icon: 'sparkles', act: 'tx-opt-run' })}${V.ui.btn('Compare all routes', { kind: 'soft', icon: 'list', act: 'tx-opt-all' })}</div><div id="tx-opt-out" class="mt"><div class="tx-optph">${V.icon('route', 26)}<div><b>Pick a route and run the optimiser</b><p class="muted">It tests every stop order on the road grid, keeps the campus arrival time fixed and shows distance, ride time, fuel and pickup-time changes before you apply anything.</p></div></div></div>` })}
        ${V.ui.panel({ title: 'Busiest trips', sub: 'Peak riders vs seats · top 10 routes', body: '<div id="tx-occ"></div>' })}
      </div>
      <section class="panel mt" id="tx-rtbl"></section>`;
    const top = V.sortBy(rows, (x) => x.t.occ, -1).slice(0, 10);
    V.chart.hbar(pg.body.querySelector('#tx-occ'), { items: top.map((x) => ({ label: `Route ${x.rt.no}${V.isGroup() ? ' · ' + (V.schoolOf(x.rt.schoolId) || {}).code : ''}`, sub: `${x.t.peak} riders · ${x.rt.capacity} seats`, value: Math.round(x.t.occ * 100), display: Math.round(x.t.occ * 100) + '%', color: x.t.occ > 1 ? 'var(--bad)' : x.t.occ > 0.9 ? 'var(--s4)' : 'var(--s1)' })), max: Math.max(100, ...top.map((x) => Math.round(x.t.occ * 100))) });
    V.ui.table(pg.body.querySelector('#tx-rtbl'), {
      rows, pageSize: 10, search: 'Search route, stop, registration…', searchKeys: [(x) => 'route ' + x.rt.no, (x) => x.rt.reg, (x) => x.rt.stops.map((s) => s.name).join(' ')],
      filters: [...(V.isGroup() ? [{ key: 'sch', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })), test: (x, v) => x.rt.schoolId === v }] : []), { key: 'f', label: 'All routes', options: ['Can be optimised', 'Over capacity', 'Optimised by AI'], test: (x, v) => (v === 'Can be optimised' ? !x.o.same : v === 'Over capacity' ? x.t.occ > 1 : !!x.rt.optimised) }],
      columns: [
        { key: 'no', label: 'Route', sort: (x) => x.rt.schoolId + String(x.rt.no).padStart(2, '0'), render: (x) => `<div class="who"><span class="tx-no" style="--c:${rcol(x.rt)}">${x.rt.no}</span><div style="min-width:0"><b>${V.esc(x.rt.stops[0].name)} – ${V.esc(x.rt.stops[x.rt.stops.length - 1].name)}</b><small>${V.esc(x.rt.reg)}${V.isGroup() ? ' · ' + short(x.rt.schoolId) : ''}${x.rt.optimised ? ' · AI-optimised' : ''}</small></div></div>` },
        { key: 'stops', label: 'Stops', align: 'r', sort: (x) => x.rt.stops.length, render: (x) => `<span class="num">${x.rt.stops.length}</span>` },
        { key: 'time', label: 'First pickup', render: (x) => `<span class="num">${x.rt.stops[0].time}</span><span class="muted"> → ${x.rt.arrive}</span>` },
        { key: 'km', label: 'Distance', align: 'r', sort: (x) => x.km, render: (x) => `<span class="num">${x.km.toFixed(1)} km</span>` },
        { key: 'riders', label: 'Riders A / B', align: 'r', sort: (x) => x.t.n, render: (x) => `<span class="num">${x.t.a} / ${x.t.b}</span>` },
        { key: 'occ', label: 'Peak load', sort: (x) => x.t.occ, render: (x) => `<div class="row gap-s">${V.ui.progress(Math.min(1, x.t.occ), { tone: x.t.occ > 1 ? 'bad' : x.t.occ > 0.9 ? 'warn' : 'good', w: 60 })}<span class="num">${Math.round(x.t.occ * 100)}%</span></div>` },
        { key: 'ai', label: 'AI saving', align: 'r', sort: (x) => (x.o.same ? 0 : x.o.saved), render: (x) => (x.o.same ? '<span class="muted">Optimal</span>' : `<b class="num" style="font-weight:600;color:var(--good)">−${x.o.saved.toFixed(1)} km</b>`) },
        { key: 'x', label: '', align: 'r', render: (x) => (x.o.same ? '' : V.ui.btn('Optimise', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="opt"' })) },
      ],
      actions: { opt: (x) => { optPick = x.rt.id; runOpt(); } },
      onRow: (x) => routeDrawer(x.rt),
    });
    const out = pg.body.querySelector('#tx-opt-out'); const sel = pg.body.querySelector('#tx-opt-sel');
    const runOpt = async () => {
      if (sel) sel.value = optPick;
      out.innerHTML = '<div class="shimmer" style="width:70%"></div><div class="shimmer mt-s" style="width:90%"></div><div class="shimmer mt-s" style="width:55%"></div>';
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      await V.ai.think(700, 1100); if (!out.isConnected) return;
      const rt = V.db.get('routes', optPick); if (!rt) return;
      out.innerHTML = optHtml(rt);
      V.log(`Ran AI optimiser on Route ${rt.no}`, { module: ID, schoolId: rt.schoolId });
    };
    sel.addEventListener('change', () => { optPick = sel.value; });
    if (optAuto) { optAuto = false; runOpt(); } else { const rt0 = V.db.get('routes', optPick); if (rt0) out.innerHTML = optHtml(rt0); }
    V.bind(root, {
      'tx-opt-run': () => { optPick = sel.value; runOpt(); },
      'tx-opt-clear': () => { out.innerHTML = `<div class="tx-optph">${V.icon('route', 26)}<div><b>Proposal discarded</b><p class="muted">Nothing changed. Pick a route and run the optimiser again any time.</p></div></div>`; },
      'tx-opt-apply': (el) => { const rt = V.db.get('routes', el.dataset.id); if (!rt) return; const km = applyOpt(rt); V.toast(`Route ${rt.no} re-sequenced · **−${km.toFixed(1)} km** per trip · parents informed`, { tone: 'good' }); V.refresh(); },
      'tx-opt-all': () => {
        out.innerHTML = cand.length ? `<table class="tbl"><thead><tr><th>Route</th><th class="r">Now</th><th class="r">AI</th><th class="r">Saved / trip</th><th class="r">Fuel / month</th><th></th></tr></thead><tbody>${cand.map((x) => `<tr><td><b style="font-weight:560">Route ${x.rt.no}</b>${V.isGroup() ? ' <span class="muted">· ' + short(x.rt.schoolId) + '</span>' : ''}</td><td class="r num">${x.o.km0.toFixed(1)} km</td><td class="r num">${x.o.km1.toFixed(1)} km</td><td class="r num" style="color:var(--good);font-weight:600">−${x.o.saved.toFixed(1)} km</td><td class="r num">${V.fmt.inr(monthly(x.rt, x.o.saved))}</td><td class="w0">${V.ui.btn('Review', { kind: 'ghost', size: 'xs', act: 'tx-opt-one', id: x.rt.id })}</td></tr>`).join('')}</tbody></table><div class="row mt">${V.ui.btn(`Apply all ${cand.length}`, { kind: 'primary', icon: 'check', act: 'tx-opt-allapply' })}<span class="muted" style="font-size:12.5px">Total ${saveKm.toFixed(1)} km per trip · ${V.fmt.inr(saveRs)} a month</span></div>` : `<div class="tx-optok">${V.icon('check-circle', 22)}<div><b>All routes are optimal</b></div></div>`;
      },
      'tx-opt-one': (el) => { optPick = el.dataset.id; runOpt(); },
      'tx-opt-allapply': () => { const km = V.sum(cand, (x) => applyOpt(x.rt, true)); V.notify({ title: `AI re-sequenced ${cand.length} routes`, text: `${km.toFixed(1)} km shorter per trip in total; parents informed.`, tone: 'good', icon: 'route', href: 'transport/routes' }); V.toast(`${cand.length} routes optimised · **−${km.toFixed(1)} km** per trip`, { tone: 'good' }); V.refresh(); },
    });
  }
  function routeDrawer(rt) {
    const tr = trips(rt); const byStop = V.countBy(riders(rt.id), (s) => s.stop); const P = path(rt, 'pickup');
    V.ui.drawer({
      size: 'wide', title: `Route ${rt.no} · ${V.esc(rt.reg)}`, sub: `${V.esc(rt.model)} · ${rt.capacity} seats · ${P.km.toFixed(1)} km · ${V.esc(short(rt.schoolId))}`,
      body: `<div class="tx-drmap">${mapSvg(rt.schoolId, [rt], rt.id, { mini: true, dir: 'pickup', nums: true })}</div>
        <div class="row wrap gap-s mt">${V.ui.badge(`Trip A · ${tr.labA} · ${tr.a}`, 'info')}${V.ui.badge(`Trip B · ${tr.labB} · ${tr.b}`, 'neutral')}${V.ui.badge(`Peak ${Math.round(tr.occ * 100)}% of seats`, tr.occ > 1 ? 'bad' : 'good')}${V.ui.badge(rt.status === 'Delayed' ? `Delayed ${rt.delayMin} min` : rt.status, TONE[rt.status])}</div>
        <table class="tbl mt"><thead><tr><th>#</th><th>Stop</th><th class="r">Trip A</th><th class="r">Trip B</th><th class="r">Riders</th><th class="r">To campus</th></tr></thead><tbody>${rt.stops.map((s, i) => `<tr><td class="w0 muted">${i + 1}</td><td><b style="font-weight:560">${V.esc(s.name)}</b></td><td class="r num">${s.time}</td><td class="r num">${addMin(s.time, TRIPB)}</td><td class="r num">${byStop[s.name] || 0}</td><td class="r num">${((P.len - P.stops[i].d) * KM_PX).toFixed(1)} km</td></tr>`).join('')}<tr><td></td><td><b>Campus</b></td><td class="r num">${rt.arrive}</td><td class="r num">${addMin(rt.arrive, TRIPB)}</td><td></td><td class="r num">—</td></tr></tbody></table>`,
      actions: [{ label: 'Notify parents', kind: 'soft', icon: 'send', keepOpen: true, onClick: () => notifyForm(rt) }, { label: 'Optimise', kind: 'ai', icon: 'sparkles', onClick: () => { optPick = rt.id; optAuto = true; if (V.router.sub === 'routes') V.refresh(); else V.go('transport/routes'); } }, { label: 'Track live', icon: 'pin', onClick: () => { selBus = rt.id; mapSid = rt.schoolId; lastQ = null; V.go('transport'); } }],
    });
  }

  /* ------------------------------------------------------------- fleet */
  function renewDoc(rt, k) {
    const d = DOCS.find((x) => x[0] === k); if (!d) return;
    const base = daysTo(rt[k]) > 0 ? V.parseISO(rt[k]) : V.today; rt[k] = V.iso(V.addDays(base, d[2])); V.save();
    V.log(`Renewed ${d[1]} for ${rt.reg} (Route ${rt.no}) — valid till ${V.fmt.date(rt[k])}`, { module: ID, schoolId: rt.schoolId });
    return `${d[1]} renewed for ${rt.reg} · valid till ${V.fmt.date(rt[k])}`;
  }
  function serviceForm(rt0) {
    const rts = V.db.scope('routes'); if (!rts.length) return;
    const def = rt0 || V.sortBy(rts, (r) => r.svcKm - r.odo)[0];
    const gar = GARAGE[def.schoolId] || GARAGE.dwk;
    V.ui.form({
      title: 'Schedule bus service', sub: 'Books the garage slot, blocks the bus on the roster and puts a reserve bus on the route',
      voiceSample: `bus ${def.reg} periodic service on Saturday at 9 am, garage ${gar[0][0]}, estimate 8500`,
      values: { route: def.id, type: 'Periodic service', date: V.iso(V.addDays(V.today, ((6 - V.today.getDay() + 7) % 7) || 7)), time: '09:30', garage: gar[0][0], cost: 8500 },
      fields: [
        { key: 'route', label: 'Bus', type: 'select', options: rts.map((r) => ({ value: r.id, label: r.reg })), required: true, aliases: ['bus', 'vehicle', 'gaadi'] },
        { key: 'type', label: 'Service type', type: 'select', options: SVC, required: true, aliases: ['type', 'kind of service'] },
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['date', 'scheduled for'] },
        { key: 'time', label: 'Time', type: 'time', aliases: ['time', 'baje'] },
        { key: 'garage', label: 'Garage', type: 'select', options: [...new Set(Object.values(GARAGE).flat().map((g) => g[0]))], aliases: ['garage', 'workshop', 'at'] },
        { key: 'cost', label: 'Estimate (₹)', type: 'number', aliases: ['estimate', 'cost', 'amount', 'kharcha'] },
        { key: 'notes', label: 'Notes for the garage', type: 'textarea', placeholder: 'e.g. brake noise on left rear, AC not cooling', aliases: ['notes', 'note', 'problem'] },
      ],
      submitLabel: 'Book service', submitIcon: 'wrench',
      onSubmit: (v) => {
        const r = V.db.get('routes', v.route); if (!r) return false;
        V.db.add('busServices', { schoolId: r.schoolId, routeId: r.id, type: v.type, date: v.date, time: v.time || '09:30', garage: v.garage, cost: +v.cost || 0, status: 'Scheduled', notes: v.notes });
        V.log(`Scheduled ${v.type.toLowerCase()} for ${r.reg} on ${V.fmt.date(v.date)} at ${v.garage}`, { module: ID, schoolId: r.schoolId });
        V.toast(`${v.type} booked for **${r.reg}** · ${V.fmt.date(v.date, 'day')} ${v.time || ''} · reserve bus assigned to Route ${r.no}`, { tone: 'good' });
        V.refresh();
      },
    });
  }
  function renderFleet(root, pg, ctx, routes) {
    const issues = []; routes.forEach((rt) => docIssues(rt).forEach(([k, l]) => issues.push({ rt, k, l, d: daysTo(rt[k]) })));
    const expired = issues.filter((x) => x.d < 0);
    const dueSvc = routes.filter((r) => r.odo >= r.svcKm || daysTo(r.lastService) < -90);
    const svcs = V.sortBy(V.db.scope('busServices', (s) => s.status === 'Scheduled'), (s) => s.date + s.time);
    const avgK = V.avg(routes, (r) => r.kmpl);
    const fuelOf = (r) => city(r.schoolId).fuel; const peerAvg = (r) => V.avg(routes.filter((x) => fuelOf(x) === fuelOf(r)), (x) => x.kmpl);
    const worstK = V.sortBy(routes, (r) => r.kmpl - peerAvg(r))[0]; const avgP = worstK ? peerAvg(worstK) : avgK;
    const compliant = routes.filter((r) => !DOCS.some(([k]) => daysTo(r[k]) < 0)).length;
    V.ai.strip(pg.ai, [
      expired.length ? { tone: 'bad', text: `**${expired.length} document${expired.length > 1 ? 's have' : ' has'} lapsed** (${Object.entries(V.countBy(expired, (x) => x.l)).map(([k, n]) => `${n} ${k}`).join(', ')}). A bus with a lapsed document must not carry children — I can file the renewals online and fetch the new certificates.`, action: { label: 'File renewals now', icon: 'file', run: () => { expired.forEach((x) => renewDoc(x.rt, x.k)); later(); return `${expired.length} renewals filed — certificates updated on ${expired.length} records`; } } } : { tone: 'good', text: 'No bus is plying with a lapsed fitness, permit, insurance or PUC certificate.' },
      dueSvc.length ? { tone: 'warn', text: `**${dueSvc.length} bus${dueSvc.length > 1 ? 'es are' : ' is'} due for service** (past the 10,000 km interval or 90 days). I'll book Saturday slots at each campus's empanelled garage and put reserve buses on those routes.`, action: { label: 'Auto-schedule this weekend', icon: 'wrench', run: () => { let n = 0; dueSvc.forEach((r, i) => { if (V.db.find('busServices', (s) => s.routeId === r.id && s.status === 'Scheduled')) return; const gar = GARAGE[r.schoolId] || GARAGE.dwk; V.db.add('busServices', { schoolId: r.schoolId, routeId: r.id, type: 'Periodic service', date: V.iso(V.addDays(V.today, ((6 - V.today.getDay() + 7) % 7) || 7)), time: hm(8 * 60 + 30 + (i % 4) * 90), garage: gar[i % gar.length][0], cost: 7800 + (V.hash(r.id) % 30) * 100, status: 'Scheduled' }); n++; }); V.log(`AI scheduled ${n} bus services for the weekend`, { module: ID }); setTimeout(V.refresh, 900); return `${n} services booked for Saturday — reserve buses assigned`; } } } : null,
      worstK && worstK.kmpl < avgP - 0.6 ? { tone: 'info', text: `**${worstK.reg}** (Route ${worstK.no}) returns **${(+worstK.kmpl).toFixed(1)} ${unit(worstK)}** against a ${fuelOf(worstK) === 'CNG' ? 'CNG' : 'diesel'} fleet average of ${avgP.toFixed(1)} — typical of a clogged injector or under-inflated tyres (last tyre check: ${worstK.tyre}% tread). Costs about ${V.fmt.inr(Math.round(((path(worstK).km * 4 * 24) / worstK.kmpl - (path(worstK).km * 4 * 24) / avgP) * city(worstK.schoolId).price))} a month extra.`, action: { label: 'Book efficiency check', icon: 'fuel', run: () => { const gar = GARAGE[worstK.schoolId] || GARAGE.dwk; V.db.add('busServices', { schoolId: worstK.schoolId, routeId: worstK.id, type: 'Fuel efficiency check', date: V.iso(V.addDays(V.today, 2)), time: '15:00', garage: gar[0][0], cost: 2400, status: 'Scheduled' }); V.log(`Booked fuel-efficiency check for ${worstK.reg}`, { module: ID, schoolId: worstK.schoolId }); setTimeout(V.refresh, 900); return `Efficiency check booked for ${worstK.reg} on ${V.fmt.date(V.addDays(V.today, 2), 'day')}`; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Fleet', value: routes.length, sub: `avg age ${(V.avg(routes, (r) => V.today.getFullYear() - r.year)).toFixed(1)} yrs`, icon: 'bus' },
        { label: 'Fully compliant', value: compliant / routes.length, fmt: 'pct', sub: `${routes.length - compliant} with a lapsed document`, icon: 'shield-check' },
        { label: 'Expiring in 30 days', value: issues.filter((x) => x.d >= 0).length, sub: 'documents', icon: 'file' },
        { label: 'Due for service', value: dueSvc.length, sub: `${svcs.length} services booked`, icon: 'wrench' },
        { label: 'Fleet mileage', value: +avgK.toFixed(1), fmt: 'dec', suffix: 'km per unit', sub: 'CNG in NCR · diesel in hills', icon: 'fuel' },
      ])}
      <div class="grid g2 mt">
          ${V.ui.panel({ title: 'Document alerts', sub: 'Lapsed or due within 30 days', flush: true, body: `<div class="list tx-scroll">${V.sortBy(issues, (x) => x.d).map((x) => `<div class="li"><span class="ico ${x.d < 0 ? 'bad' : 'warn'}">${V.icon('file', 16)}</span><div class="t"><b>${x.l} · ${V.esc(x.rt.reg)}</b><small>Route ${x.rt.no}${V.isGroup() ? ' · ' + short(x.rt.schoolId) : ''} · ${x.d < 0 ? `lapsed ${-x.d} days ago` : `expires in ${x.d} days`}</small></div>${V.ui.btn('Renew', { kind: x.d < 0 ? 'danger' : 'soft', size: 'xs', act: 'tx-renew', id: `${x.rt.id}|${x.k}` })}</div>`).join('') || V.ui.empty('All documents valid', 'check-circle')}</div>` })}
          ${V.ui.panel({ title: 'Service scheduler', sub: `${svcs.length} upcoming`, right: V.ui.btn('Book', { kind: 'soft', size: 'xs', icon: 'plus', act: 'tx-svc-new' }), flush: true, body: `<div class="list tx-scroll">${svcs.map((s) => { const r = V.db.get('routes', s.routeId) || {}; return `<div class="li"><span class="ico info">${V.icon('wrench', 16)}</span><div class="t"><b>${V.esc(s.type)} · ${V.esc(r.reg || '')}</b><small>${V.fmt.date(s.date, 'day')} ${V.esc(s.time || '')} · ${V.esc(s.garage)} · ${V.fmt.inr(s.cost)}</small></div>${V.ui.btn('Done', { kind: 'good', size: 'xs', icon: 'check', act: 'tx-svc-done', id: s.id })}</div>`; }).join('') || V.ui.empty('No services booked', 'wrench')}</div>` })}
      </div>
      <section class="panel mt" id="tx-ftbl"></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Lowest fuel efficiency', sub: `Fleet average ${avgK.toFixed(1)} · red = more than 0.6 below average`, body: '<div id="tx-kc"></div>' })}
        ${V.ui.panel({ title: 'Document status', sub: `${routes.length * DOCS.length} certificates across fitness, permit, insurance and PUC`, body: '<div id="tx-dc"></div>' })}
      </div>`;
    const byK = V.sortBy(routes, (r) => r.kmpl).slice(0, 8);
    V.chart.hbar(pg.body.querySelector('#tx-kc'), { items: byK.map((r) => ({ label: `${r.reg}`, sub: `Route ${r.no}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`, value: r.kmpl, display: `${(+r.kmpl).toFixed(1)} ${unit(r)}`, color: r.kmpl < avgK - 0.6 ? 'var(--bad)' : 'var(--s1)' })), max: 8 });
    const dAll = routes.flatMap((r) => DOCS.map(([k]) => daysTo(r[k])));
    V.chart.donut(pg.body.querySelector('#tx-dc'), { items: [{ label: 'Valid beyond 30 days', value: dAll.filter((d) => d > 30).length, color: 'var(--good)' }, { label: 'Due within 30 days', value: dAll.filter((d) => d >= 0 && d <= 30).length, color: 'var(--s4)' }, { label: 'Lapsed', value: dAll.filter((d) => d < 0).length, color: 'var(--bad)' }], center: { value: Math.round((dAll.filter((d) => d >= 0).length / (dAll.length || 1)) * 100) + '%', label: 'in force' } });
    V.ui.table(pg.body.querySelector('#tx-ftbl'), {
      rows: routes, pageSize: 9, search: 'Search registration or model…', searchKeys: ['reg', 'model', (r) => 'route ' + r.no],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'c', label: 'All buses', options: ['Lapsed document', 'Expiring soon', 'Service due'], test: (r, v) => (v === 'Lapsed document' ? DOCS.some(([k]) => daysTo(r[k]) < 0) : v === 'Expiring soon' ? DOCS.some(([k]) => daysTo(r[k]) >= 0 && daysTo(r[k]) <= 30) : r.odo >= r.svcKm || daysTo(r.lastService) < -90) }],
      columns: [
        { key: 'reg', label: 'Vehicle', render: (r) => `<div class="who"><span class="tx-no sm" style="--c:${rcol(r)}">${r.no}</span><div style="min-width:0"><b class="nowrap">${V.esc(r.reg)}</b><small class="nowrap">${V.esc(r.model)} · ${r.year}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}${r.leased ? ' · leased' : ''}</small></div></div>` },
        ...DOCS.map(([k, l]) => ({ key: k, label: l, sort: (r) => r[k], render: (r) => expBadge(r[k]) })),
        { key: 'odo', label: 'Odometer', align: 'r', sort: true, render: (r) => `<span class="num">${V.fmt.num(r.odo)} km</span>${r.odo >= r.svcKm ? `<div class="nowrap" style="font-size:11.5px;color:var(--bad)">service ${V.fmt.num(r.odo - r.svcKm)} km overdue</div>` : `<div class="muted nowrap" style="font-size:11.5px">service at ${V.fmt.num(r.svcKm)}</div>`}` },
        { key: 'kmpl', label: 'Mileage', align: 'r', sort: true, render: (r) => `<span class="num nowrap">${(+r.kmpl).toFixed(1)} <span class="muted" style="font-size:11.5px">${unit(r)}</span></span>` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Renew', { kind: 'ghost', size: 'xs', icon: 'file', attrs: 'data-ract="renew"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'wrench', tip: 'Schedule service', attrs: 'data-ract="svc"' })}</div>` },
      ],
      actions: {
        renew: (r, el, api) => V.ui.menu(el, [{ header: `Renew for ${r.reg}` }, ...DOCS.map(([k, l]) => ({ label: l, sub: daysTo(r[k]) < 0 ? 'Lapsed' : `Valid till ${V.fmt.date(r[k])}`, icon: 'file', run: () => { V.toast(renewDoc(r, k), { tone: 'good' }); V.refresh(); } }))]),
        svc: (r) => serviceForm(r),
      },
      onRow: (r) => vehicleDrawer(r),
    });
    V.bind(root, {
      'tx-renew': (el) => { const [id, k] = el.dataset.id.split('|'); const r = V.db.get('routes', id); if (r) { V.toast(renewDoc(r, k), { tone: 'good' }); V.refresh(); } },
      'tx-svc-new': () => serviceForm(),
      'tx-svc-done': (el) => { const s = V.db.get('busServices', el.dataset.id); if (!s) return; const r = V.db.get('routes', s.routeId); V.db.update('busServices', s.id, { status: 'Completed', doneAt: NOW(), odo: r ? r.odo : null }); if (r) { r.lastService = V.iso(V.today); if (s.type === 'Periodic service') r.svcKm = Math.ceil((r.odo + 1) / 10000) * 10000 + (r.odo % 10000 > 8000 ? 10000 : 0); if (s.type === 'Fuel efficiency check') r.kmpl = +(r.kmpl + 0.7).toFixed(1); if (s.type === 'Tyre rotation & alignment') r.tyre = Math.max(r.tyre, 80); V.save(); } V.log(`${s.type} completed for ${r ? r.reg : 'bus'} at ${s.garage}`, { module: ID, schoolId: s.schoolId }); V.toast(`${s.type} marked done · ${r ? r.reg : ''} back on route`, { tone: 'good' }); V.refresh(); },
    });
  }
  function vehicleDrawer(r) {
    const hist = V.sortBy(V.db.where('busServices', (s) => s.routeId === r.id), (s) => s.date, -1);
    V.ui.drawer({
      title: V.esc(r.reg), sub: `${V.esc(r.model)} · ${r.year} · ${r.capacity} seats · Route ${r.no} · ${V.esc(short(r.schoolId))}`,
      body: `<div class="grid g2" style="gap:22px">${V.ui.kv(DOCS.map(([k, l]) => [l, expBadge(r[k])]).concat([['First-aid kit', expBadge(r.firstAid)], ['Fire extinguisher', expBadge(r.extinguisher)]]))}${V.ui.kv([['Odometer', V.fmt.num(r.odo) + ' km'], ['Next service', V.fmt.num(r.svcKm) + ' km'], ['Mileage', `${(+r.kmpl).toFixed(1)} ${unit(r)}`], ['Fuel', V.esc(r.fuel || '')], ['Tyre tread', r.tyre + '%'], ['Speed governor', 'Sealed at 40 km/h'], ['GPS · CCTV · panic', `${r.gps ? 'Yes' : 'No'} · ${r.cctv ? r.cams + ' cams' : 'No'} · ${r.panic ? 'Yes' : 'No'}`]])}</div>
        <h4 style="font-size:13px;margin:20px 0 8px">Service history</h4>${hist.length ? `<table class="tbl"><tbody>${hist.map((s) => `<tr><td>${V.fmt.date(s.date)}</td><td>${V.esc(s.type)}</td><td class="muted">${V.esc(s.garage)}</td><td class="r num">${V.fmt.inr(s.cost)}</td><td class="r">${V.ui.badge(s.status, s.status === 'Completed' ? 'good' : 'info')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No services recorded</p>'}
        <p class="muted mt" style="font-size:12.5px">Safety norms checked: yellow body with school name, speed governor, GPS & CCTV, first-aid box, fire extinguisher, window grills, female attendant, emergency exit.</p>`,
      actions: [{ label: 'Schedule service', kind: 'soft', icon: 'wrench', onClick: () => serviceForm(r) }, { label: 'Track live', icon: 'pin', onClick: () => { selBus = r.id; mapSid = r.schoolId; lastQ = null; V.go('transport'); } }],
    });
  }

  /* ------------------------------------------------------------ drivers */
  function breathLog(c) {
    const r = V.seeded(V.hash(c.id + 'breath')); const out = [];
    const skipToday = V.hash(c.id + V.iso(V.today) + 'bt') % 9 === 0;
    let d = V.today, n = 0; while (out.length < 6 && n < 14) { if (n === 0 ? !skipToday : d.getDay() !== 0) { const re = !out.length ? false : r.chance(0.05); out.push({ at: V.iso(d) + ' ' + hm(6 * 60 + r.int(2, 18)), bac: re ? '0.012 → 0.000' : '0.000', res: re ? 'Re-test passed' : 'Pass', by: 'Gate supervisor' }); } d = V.addDays(d, -1); n++; }
    return (c.breath || []).concat(out).slice(0, 8);
  }
  const trainDone = (c) => Object.values(c.trained || {}).filter(Boolean).length;
  function breathForm(c0, onDone) {
    const drivers = V.db.scope('transportCrew', (c) => c.role === 'Driver'); if (!drivers.length) return;
    const def = c0 || drivers[0];
    V.ui.form({
      title: 'Log breathalyser test', sub: 'Pre-trip alcohol test · fuel-cell breathalyser at the transport gate',
      voiceSample: `driver ${plain(stf(def.staffId))}, reading 0, result pass, time 6:10 am`,
      values: { c: def.id, bac: 0, res: 'Pass', time: hm(nowMin()), dev: 'Gate unit 1' },
      fields: [
        { key: 'c', label: 'Driver', type: 'select', options: drivers.map((c) => ({ value: c.id, label: plain(stf(c.staffId)) })), required: true, aliases: ['driver', 'chalak'] },
        { key: 'bac', label: 'Reading (mg/100 ml)', type: 'number', step: '0.001', aliases: ['reading', 'bac', 'result value'] },
        { key: 'res', label: 'Result', type: 'select', options: ['Pass', 'Fail', 'Re-test'], required: true, aliases: ['result', 'outcome'] },
        { key: 'time', label: 'Time', type: 'time', aliases: ['time', 'at'] },
        { key: 'dev', label: 'Device', type: 'select', options: ['Gate unit 1', 'Gate unit 2', 'Portable unit'], aliases: ['device', 'machine'] },
      ],
      submitLabel: 'Save test', submitIcon: 'check',
      onSubmit: (v) => {
        const c = V.db.get('transportCrew', v.c); if (!c) return false; const s = stf(c.staffId);
        const fail = v.res === 'Fail' || (+v.bac || 0) > 0.03;
        c.breath = [{ at: V.iso(V.today) + ' ' + (v.time || hm(nowMin())), bac: (+v.bac || 0).toFixed(3), res: fail ? 'Fail' : v.res, by: V.role().name }].concat(c.breath || []).slice(0, 6);
        if (fail) c.offDuty = V.iso(V.today); else c.hold = null;
        V.save();
        V.log(`Breathalyser ${fail ? 'FAIL' : v.res.toLowerCase()} logged for ${s ? s.name : 'driver'} (${(+v.bac || 0).toFixed(3)})`, { module: ID, schoolId: c.schoolId });
        if (fail) { V.notify({ title: `Driver failed breathalyser · ${s ? s.name : ''}`, text: 'Taken off duty; reserve driver assigned to the route.', tone: 'bad', icon: 'alert', schoolId: c.schoolId, href: 'transport/drivers' }); V.toast(`**${s ? s.name : 'Driver'}** taken off duty — reserve driver assigned`, { tone: 'bad' }); }
        else V.toast(`Test saved · ${s ? s.name : 'driver'} cleared for duty`, { tone: 'good' });
        onDone ? onDone() : V.refresh();
      },
    });
  }
  function crewDrawer(c) {
    const s = stf(c.staffId); if (!s) return; const rt = c.route ? V.db.get('routes', c.route) : null;
    V.ui.drawer({
      head: V.ui.avatar(s.name, { size: 50 }), title: V.esc(s.name), sub: `${c.role} · ${rt ? `Route ${rt.no} · ${V.esc(rt.reg)}` : 'Reserve'} · ${V.esc(short(c.schoolId))}`,
      body: `<div class="row wrap gap-s" style="margin-bottom:14px">${V.ui.badge(`${c.years} yrs experience`, 'neutral')}${V.ui.badge('★ ' + s.rating, 'brand')}${c.offDuty ? V.ui.badge('Off duty today', 'bad') : V.ui.badge('Cleared for duty', 'good')}${c.overspeed ? V.ui.badge(`${c.overspeed} overspeed · 30d`, c.overspeed >= 3 ? 'bad' : 'warn') : ''}</div>
        ${V.ui.kv([c.lic ? ['Licence', `${V.esc(c.lic)} · HMV + PSV badge ${V.esc(c.badge)}`] : null, c.licExp ? ['Licence valid till', expBadge(c.licExp, 45)] : null, ['Police verification', c.police === 'Verified' ? `${V.ui.badge('Verified', 'good')} <span class="muted">${V.fmt.date(c.policeOn)}</span>` : V.ui.badge(c.police, c.police === 'Submitted' ? 'info' : 'warn')], ['Medical & eyesight', expBadge(c.medical)], ['Phone', V.fmt.phone(s.phone)], ['Joined', V.fmt.date(s.joined)], c.refresher ? ['Refresher booked', V.fmt.date(c.refresher, 'day')] : null])}
        <h4 style="font-size:13px;margin:20px 0 8px">Training</h4><div class="list" style="margin:0 -20px">${Object.entries(c.trained).map(([t, d]) => `<div class="li"><span class="ico ${d ? 'good' : 'warn'}">${V.icon(d ? 'check' : 'alert', 15)}</span><div class="t"><b>${V.esc(t)}</b><small>${d ? 'Completed ' + V.fmt.date(d) : 'Not yet done'}</small></div></div>`).join('')}</div>
        ${c.role === 'Driver' ? `<h4 style="font-size:13px;margin:20px 0 8px">Breathalyser log</h4><table class="tbl"><tbody>${breathLog(c).map((b) => `<tr><td class="num">${V.esc(b.at)}</td><td class="num">${V.esc(b.bac)}</td><td>${V.ui.badge(b.res, b.res === 'Fail' ? 'bad' : b.res === 'Pass' ? 'good' : 'warn')}</td><td class="muted">${V.esc(b.by)}</td></tr>`).join('')}</tbody></table>` : ''}`,
      actions: [{ label: 'HR profile', kind: 'ghost', icon: 'user', onClick: () => V.openStaff(s.id) }, ...(c.role === 'Driver' ? [{ label: 'Log breath test', kind: 'soft', icon: 'activity', keepOpen: true, onClick: (api) => breathForm(c, () => { api.close(); V.refresh(); }) }] : []), { label: 'Call', icon: 'phone', keepOpen: true, onClick: () => { V.log(`Called ${s.name} (${c.role})`, { module: ID, schoolId: c.schoolId }); V.toast(`Calling **${s.name}** on ${V.fmt.phone(s.phone)}…`, { tone: 'good' }); } }],
    });
  }
  function renderDrivers(root, pg, ctx, routes) {
    const crew = V.db.scope('transportCrew'); const drv = crew.filter((c) => c.role === 'Driver'); const att = crew.filter((c) => c.role === 'Bus Attendant');
    const licBad = drv.filter((c) => daysTo(c.licExp) <= 30);
    const polBad = crew.filter((c) => c.police !== 'Verified' && c.police !== 'Submitted');
    const medBad = crew.filter((c) => daysTo(c.medical) < 0);
    const repeat = V.sortBy(drv.filter((c) => c.overspeed >= 3), (c) => c.overspeed, -1);
    const testedToday = (c) => breathLog(c)[0].at.startsWith(V.iso(V.today));
    const tested = drv.filter(testedToday).length;
    V.ai.strip(pg.ai, [
      repeat.length ? { tone: 'warn', text: `**${repeat.length} driver${repeat.length > 1 ? 's' : ''}** crossed 40 km/h three or more times in 30 days — led by **${(stf(repeat[0].staffId) || {}).name}** (${repeat[0].overspeed} events). Telemetry shows it happens on the empty return leg after the last drop.`, action: { label: 'Book refresher for all', icon: 'steer', run: () => { repeat.forEach((c) => { c.refresher = V.iso(V.addDays(V.today, 3)); c.warned = NOW(); }); V.save(); V.log(`Defensive-driving refresher booked for ${repeat.length} drivers`, { module: ID }); setTimeout(V.refresh, 900); return `Refresher booked for ${repeat.length} drivers on ${V.fmt.date(V.addDays(V.today, 3), 'day')}`; } } } : null,
      licBad.length ? { tone: 'bad', text: `**${licBad.length} driving licence${licBad.length > 1 ? 's' : ''}** lapse within 30 days${licBad.some((c) => daysTo(c.licExp) < 0) ? ' (some already lapsed)' : ''}. I'll send each driver the renewal checklist and block them from the roster from the expiry date unless renewed.`, action: { label: 'Send reminders & set roster block', icon: 'send', run: () => { licBad.forEach((c) => { c.licReminder = NOW(); }); V.save(); V.log(`Licence renewal reminders sent to ${licBad.length} drivers; roster blocks set`, { module: ID }); later(); return `Reminders sent to ${licBad.length} drivers`; } } } : null,
      polBad.length ? { tone: 'warn', text: `**${polBad.length} crew member${polBad.length > 1 ? 's' : ''}** without a valid police verification. Every adult on a school bus must be verified under the POCSO safety guidelines.`, action: { label: 'Submit to police portal', icon: 'shield-check', run: () => { polBad.forEach((c) => { c.police = 'Submitted'; }); V.save(); V.log(`Police verification submitted for ${polBad.length} transport staff`, { module: ID }); setTimeout(V.refresh, 900); return `${polBad.length} applications submitted — status tracked here`; } } } : null,
      (() => { const un = drv.filter((c) => !testedToday(c)); return un.length ? { tone: 'warn', text: `Pre-trip breathalyser: **${tested} of ${drv.length}** drivers tested today. **${un.length}** — ${un.slice(0, 3).map((c) => plain(stf(c.staffId))).join(', ')}${un.length > 3 ? '…' : ''} — have no reading yet and must not take the wheel.`, action: { label: `Hold ${un.length} at the gate & page supervisor`, icon: 'lock', run: () => { un.forEach((c) => { c.hold = V.iso(V.today); }); V.save(); V.log(`${un.length} untested drivers held at the transport gate; supervisor paged`, { module: ID }); later(); return `${un.length} drivers held — supervisor paged to test them`; } }, secondary: { label: 'Log a test', run: () => breathForm(un[0]) } } : { tone: 'good', text: `Pre-trip breathalyser: all **${drv.length}** drivers tested today — every reading 0.000.`, secondary: { label: 'Log a test', run: () => breathForm(null) } }; })(),
    ].filter(Boolean).slice(0, 4));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Drivers', value: drv.length, sub: `${att.length} attendants · all women`, icon: 'steer' },
        { label: 'Licences valid', value: drv.filter((c) => daysTo(c.licExp) >= 0).length / (drv.length || 1), fmt: 'pct', sub: `${licBad.length} due in 30 days`, icon: 'id' },
        { label: 'Police verified', value: crew.filter((c) => c.police === 'Verified').length / (crew.length || 1), fmt: 'pct', sub: `${polBad.length} pending`, icon: 'shield-check' },
        { label: 'Medical valid', value: 1 - medBad.length / (crew.length || 1), fmt: 'pct', sub: `${medBad.length} lapsed`, icon: 'heart-pulse' },
        { label: 'Overspeed · 30 days', value: V.sum(drv, (c) => c.overspeed), sub: `${repeat.length} drivers with 3 or more`, icon: 'gauge' },
      ])}
      <section class="panel mt" id="tx-ctbl"></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Overspeed events', sub: 'Last 30 days · above 40 km/h for 20 s or more', body: '<div id="tx-os"></div>' })}
        ${V.ui.panel({ title: 'Training coverage', sub: 'Share of crew with each module completed', body: '<div id="tx-tr"></div>' })}
      </div>`;
    const topOs = V.sortBy(drv.filter((c) => c.overspeed), (c) => c.overspeed, -1).slice(0, 8);
    V.chart.hbar(pg.body.querySelector('#tx-os'), { items: topOs.length ? topOs.map((c) => { const rt = V.db.get('routes', c.route); return { label: plain(stf(c.staffId)), sub: `${rt ? 'Route ' + rt.no : 'Reserve'}${V.isGroup() ? ' · ' + short(c.schoolId) : ''}`, value: c.overspeed, color: c.overspeed >= 3 ? 'var(--bad)' : 'var(--s4)' }; }) : [{ label: 'No events', value: 0 }] });
    const mods = [...new Set(Object.values(TRAIN).flat())];
    V.chart.hbar(pg.body.querySelector('#tx-tr'), { items: mods.map((m, i) => { const pool = crew.filter((c) => m in c.trained); return { label: m, sub: `${pool.filter((c) => c.trained[m]).length} of ${pool.length}`, value: Math.round((pool.filter((c) => c.trained[m]).length / (pool.length || 1)) * 100), display: Math.round((pool.filter((c) => c.trained[m]).length / (pool.length || 1)) * 100) + '%', color: V.chart.color(i) }; }), max: 100 });
    V.ui.table(pg.body.querySelector('#tx-ctbl'), {
      rows: crew, pageSize: 10, search: 'Search name, licence, route…', searchKeys: [(c) => (stf(c.staffId) || {}).name, 'lic', (c) => { const r = V.db.get('routes', c.route); return r ? 'route ' + r.no + ' ' + r.reg : 'reserve'; }],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'role', label: 'Drivers & attendants', options: ['Driver', 'Bus Attendant'] }, { key: 'iss', label: 'Any issue', options: ['Licence due', 'Verification pending', 'Training due', 'Overspeed 3+'], test: (c, v) => (v === 'Licence due' ? c.licExp && daysTo(c.licExp) <= 30 : v === 'Verification pending' ? c.police !== 'Verified' : v === 'Training due' ? trainDone(c) < Object.keys(c.trained).length : c.overspeed >= 3) }],
      columns: [
        { key: 'name', label: 'Name', sort: (c) => (stf(c.staffId) || {}).name, render: (c) => { const s = stf(c.staffId) || { name: '—' }; return V.ui.who(s.name, `${c.role === 'Driver' ? 'Driver' : 'Attendant'} · ${c.years} yrs on the job${V.isGroup() ? ' · ' + short(c.schoolId) : ''}`); } },
        { key: 'route', label: 'Route', render: (c) => { const r = V.db.get('routes', c.route); return r ? `<span class="tx-no sm" style="--c:${rcol(r)}">${r.no}</span>` : '<span class="muted">Reserve</span>'; } },
        { key: 'licExp', label: 'Licence', sort: (c) => c.licExp || '9', render: (c) => (c.lic ? `${expBadge(c.licExp, 45)}<div class="muted num" style="font-size:11.5px">${V.esc(c.lic)}</div>` : '<span class="muted">n/a</span>') },
        { key: 'police', label: 'Police', render: (c) => V.ui.badge(c.police, c.police === 'Verified' ? 'good' : c.police === 'Submitted' ? 'info' : 'warn') },
        { key: 'medical', label: 'Medical', sort: true, render: (c) => expBadge(c.medical) },
        { key: 'breath', label: 'Breath test', render: (c) => { if (c.role !== 'Driver') return '<span class="muted">—</span>'; const b = breathLog(c)[0]; if (!b.at.startsWith(V.iso(V.today))) return V.ui.badge(c.hold === V.iso(V.today) ? 'Held at gate' : 'Not tested today', c.hold === V.iso(V.today) ? 'bad' : 'warn', { dot: false }); return `${V.ui.badge(b.res, b.res === 'Fail' ? 'bad' : b.res === 'Pass' ? 'good' : 'warn', { dot: false })} <span class="muted num" style="font-size:11.5px">${V.esc(b.at.slice(11))}</span>`; } },
        { key: 'tr', label: 'Training', sort: (c) => trainDone(c), render: (c) => `<div class="row gap-s">${V.ui.progress(trainDone(c), { max: 4, w: 46, tone: trainDone(c) === 4 ? 'good' : 'warn' })}<span class="num">${trainDone(c)}/4</span></div>` },
        { key: 'overspeed', label: 'Overspeed', align: 'r', sort: true, render: (c) => (c.role === 'Driver' ? (c.overspeed ? V.ui.badge(String(c.overspeed), c.overspeed >= 3 ? 'bad' : 'warn') : '<span class="muted">0</span>') : '') },
        { key: 'x', label: '', align: 'r', render: (c) => (c.role === 'Driver' ? V.ui.btn('Test', { kind: 'soft', size: 'xs', icon: 'activity', attrs: 'data-ract="bt"' }) : V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'phone', tip: 'Call', attrs: 'data-ract="call"' })) },
      ],
      actions: { bt: (c) => breathForm(c), call: (c) => { const s = stf(c.staffId); V.log(`Called ${s.name}`, { module: ID, schoolId: c.schoolId }); V.toast(`Calling **${s.name}**…`, { tone: 'good' }); } },
      onRow: (c) => crewDrawer(c),
      bulk: [{ label: 'Send training invite', icon: 'send', run: (rows) => { rows.forEach((c) => { c.invited = NOW(); }); V.save(); V.log(`Training invites sent to ${rows.length} transport staff`, { module: ID }); V.toast(`Invites sent to ${rows.length} crew for Saturday's safety workshop`, { tone: 'good' }); } }],
    });
  }

  /* ----------------------------------------------------------- boarding */
  function renderBoarding(root, pg, ctx, routes) {
    const rows = []; routes.forEach((rt) => riders(rt.id).forEach((s) => rows.push({ id: s.id, s, rt, t: tapsOf(s, rt) })));
    const boarded = rows.filter((x) => x.t.am.st === 'Boarded'), missed = rows.filter((x) => x.t.am.st === 'Missed'), absent = rows.filter((x) => x.t.am.st === 'Absent');
    const checks = routes.map(childChk).filter(Boolean); const open = checks.filter((c) => !c.fixed);
    const missedState = V.kv('txMissed', {});
    const notices = V.sortBy(V.db.scope('txNotices'), (n) => n.at, -1).slice(0, 8);
    V.ai.strip(pg.ai, [
      open.length ? { tone: 'bad', text: `**Last-child check:** ${open.slice(0, 2).map((c) => `**${c.s.name}** (${V.fmt.cls(c.s.grade, c.s.section)}, Route ${c.rt.no}${V.isGroup() ? ' · ' + short(c.rt.schoolId) : ''}) tapped in at ${String(c.s.stop)}`).join('; ')}${open.length > 2 ? ` and ${open.length - 2} more` : ''} — but no tap-out was read at school. Cross-checking with class attendance before raising an alarm.`, action: { label: 'Verify with class register', icon: 'shield-check', run: () => { const st = V.kv('txChildChk', {}); open.forEach((c) => { st[c.s.id] = 'Present in class'; }); V.save(); V.log(`Last-child check resolved for ${open.length} rider(s) — present in class; door reader fault logged`, { module: ID }); setTimeout(V.refresh, 900); return `${open.length === 1 ? open[0].s.first + ' is' : open.length + ' riders are'} present in class — door-reader fault logged for the vendor`; } } } : { tone: 'good', text: `**Last-child check passed** on all ${routes.length} buses — every rider who tapped in also tapped out at school.` },
      missed.length ? { tone: 'warn', text: `**${missed.length} riders** had no morning tap and weren't marked absent. ${missed.filter((x) => x.s.today === 'L').length} reached school late with a parent; ${missed.filter((x) => x.s.today !== 'L').length} came by own transport.`, action: { label: 'Confirm with parents (IVR)', icon: 'phone', run: () => { missed.forEach((x) => { missedState[x.id] = 'Parent confirmed'; }); V.save(); V.log(`IVR confirmation sent to ${missed.length} parents of riders with no tap`, { module: ID }); setTimeout(V.refresh, 900); return `${missed.length} parents called — responses logged`; } } } : null,
      { tone: 'info', text: `Each tap pushes an alert to the parent app — **${V.fmt.num(boarded.length * 2)}** boarding and arrival alerts today. Parents of ${absent.length} absent riders got a "bus will not wait" notice at 6:20 am.` },
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Riders registered', value: rows.length, sub: `${routes.length} buses`, icon: 'users' },
        { label: 'Tapped in this morning', value: boarded.length, sub: `${Math.round((boarded.length / ((rows.length - absent.length) || 1)) * 100)}% of expected`, icon: 'scan' },
        { label: 'Missed the bus', value: missed.length, sub: 'no tap · not absent', tone: missed.length ? 'bad' : 'good', icon: 'alert' },
        { label: 'Absent (informed)', value: absent.length, sub: 'bus did not wait', icon: 'calendar' },
        { label: 'Parent alerts sent', value: boarded.length * 2 + missed.length + V.sum(notices, (n) => n.n || 0), sub: 'boarding · arrival · delay', icon: 'bell' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Morning boardings', sub: 'RFID taps per 5 minutes · Trip A seniors, Trip B junior wing', body: '<div class="chart" id="tx-bc"></div>' })}
        ${V.ui.panel({ title: 'Missed-bus alerts', sub: `${missed.length} riders · auto-called at pickup + 5 min`, flush: true, body: `<div class="list tx-scroll">${missed.slice(0, 30).map((x) => `<div class="li">${V.ui.avatar(x.s.name, { size: 32 })}<div class="t"><b class="ellip">${V.esc(x.s.name)} · ${V.fmt.cls(x.s.grade, x.s.section)}</b><small class="ellip">Route ${x.rt.no} · ${V.esc(x.s.stop)} · ${V.esc(x.t.am.note)}</small></div>${missedState[x.id] ? V.ui.badge(missedState[x.id], 'good', { dot: false }) : V.ui.btn('', { kind: 'soft', size: 'xs', icon: 'phone', tip: 'Call parent', act: 'tx-mcall', id: x.id })}</div>`).join('') || V.ui.empty('No missed riders today', 'check-circle')}</div>` })}
      </div>
      <section class="panel mt" id="tx-btbl"></section>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Last-child check', sub: 'Every tap-in must have a tap-out at school; attendant walks the bus after each run', flush: true, body: `<div class="list tx-scroll" style="max-height:520px">${V.sortBy(routes, (rt) => { const c = childChk(rt); return c && !c.fixed ? 0 : c ? 1 : 2; }).slice(0, 10).map((rt) => { const c = childChk(rt); return `<div class="li"><span class="ico ${c && !c.fixed ? 'bad' : 'good'}">${V.icon(c && !c.fixed ? 'alert' : 'check', 15)}</span><div class="t"><b>Route ${rt.no} · ${V.esc(rt.reg)}${V.isGroup() ? ' · ' + V.esc(short(rt.schoolId)) : ''}</b><small>${c ? (c.fixed ? `${V.esc(c.s.name)} — ${V.esc(c.fixed)}` : `${V.esc(c.s.name)} tapped in at ${V.esc(c.s.stop)}, no tap-out`) : `All ${riders(rt.id).filter((s) => tapsOf(s, rt).am.st === 'Boarded').length} tap-ins matched · walk-through by attendant`}</small></div>${c && !c.fixed ? V.ui.btn('Verify', { kind: 'danger', size: 'xs', act: 'tx-chk', id: c.s.id }) : ''}</div>`; }).join('')}</div>` })}
        ${V.ui.panel({ title: 'Parent notifications', sub: 'Sent by the transport desk and automations', flush: true, body: `<div class="list">${notices.map((n) => `<div class="li"><span class="ico ${n.kind === 'Delay' || n.kind === 'Breakdown' ? 'warn' : n.kind === 'Automation' ? 'ai' : 'info'}">${V.icon(n.kind === 'Automation' ? 'sparkles' : 'send', 15)}</span><div class="t"><b class="ellip" style="font-weight:520">${V.esc(n.text)}</b><small>${V.esc(n.kind)} · ${V.esc(n.channel)} · ${V.fmt.num(n.n || 0)} parents · ${V.fmt.rel(n.at)}${V.isGroup() && n.schoolId ? ' · ' + short(n.schoolId) : ''}</small></div></div>`).join('') || V.ui.empty('No notifications yet')}</div>` })}
      </div>`;
    const tm = boarded.map((x) => toMin(x.t.am.on)); const lo = Math.floor(Math.min(...tm, 390) / 10) * 10, hi = Math.ceil(Math.max(...tm, 480) / 10) * 10;
    const bins = []; for (let m = lo; m < hi; m += 5) bins.push(m);
    const cA = bins.map(() => 0), cB = bins.map(() => 0); boarded.forEach((x) => { const i = Math.floor((toMin(x.t.am.on) - lo) / 5); if (i >= 0 && i < bins.length) (x.t.trip === 'A' ? cA : cB)[i]++; });
    V.chart.bar(pg.body.querySelector('#tx-bc'), { labels: bins.map(hm), series: [{ name: 'Trip A · seniors', values: cA, color: 'var(--s1)' }, { name: 'Trip B · junior wing', values: cB, color: 'var(--s3)' }], stacked: true, height: 220 });
    const t = V.ui.table(pg.body.querySelector('#tx-btbl'), {
      rows, pageSize: 10, search: 'Search student, stop, route…', searchKeys: [(x) => x.s.name, (x) => x.s.stop, (x) => 'route ' + x.rt.no, (x) => x.s.admNo],
      filters: [...(V.isGroup() ? [{ key: 'sch', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })), test: (x, v) => x.s.schoolId === v }] : []), { key: 'rt', label: 'All routes', options: V.sortBy(routes, (r) => r.schoolId + String(r.no).padStart(2, '0')).map((r) => ({ value: r.id, label: `Route ${r.no}${V.isGroup() ? ' · ' + (V.schoolOf(r.schoolId) || {}).code : ''}` })), test: (x, v) => x.rt.id === v }, { key: 'am', label: 'Morning status', options: ['Boarded', 'Missed', 'Absent'], test: (x, v) => x.t.am.st === v }, { key: 'trip', label: 'Both trips', options: [{ value: 'A', label: 'Trip A (seniors)' }, { value: 'B', label: 'Trip B (junior)' }], test: (x, v) => x.t.trip === v }],
      columns: [
        { key: 'name', label: 'Student', sort: (x) => x.s.name, render: (x) => V.ui.who(x.s.name, `${V.fmt.cls(x.s.grade, x.s.section)} · ${x.s.admNo}`) },
        { key: 'stop', label: 'Route · stop', sort: (x) => x.rt.no, render: (x) => `<div class="row gap-s"><span class="tx-no sm" style="--c:${rcol(x.rt)}">${x.rt.no}</span><span>${V.esc(x.s.stop)}</span></div>` },
        { key: 'trip', label: 'Trip', align: 'c', render: (x) => `<span class="cx-tag on">${x.t.trip}</span>` },
        { key: 'am', label: 'Morning', sort: (x) => x.t.am.on || 'z', render: (x) => (x.t.am.st === 'Boarded' ? `${V.ui.badge('Boarded ' + x.t.am.on, 'good', { dot: false })} <span class="muted num" style="font-size:12px">→ ${x.t.am.off}${x.t.am.manual ? ' · manual' : ''}</span>` : x.t.am.st === 'Missed' ? V.ui.badge('No tap', 'bad', { dot: false }) : V.ui.badge('Absent', 'neutral', { dot: false })) },
        { key: 'pm', label: 'Afternoon', render: (x) => (x.t.pm.st === 'Dropped' ? `<span class="num">${x.t.pm.on} → ${x.t.pm.off}</span>` : x.t.pm.st === 'Scheduled' ? `<span class="muted">Departs ${x.t.pm.on}</span>` : x.t.pm.st === 'On board' ? V.ui.badge('On board', 'info', { dot: false }) : '<span class="muted">—</span>') },
        { key: 'alert', label: 'Parent alert', render: (x) => (x.t.am.st === 'Boarded' ? '<span class="ink2" style="font-size:12.5px">Boarded · Reached school</span>' : x.t.am.st === 'Missed' ? `<span style="font-size:12.5px;color:var(--warn)">${V.esc(missedState[x.id] || 'IVR call placed')}</span>` : '<span class="muted" style="font-size:12.5px">Bus did not wait</span>') },
        { key: 'x', label: '', align: 'r', render: (x) => (x.t.am.st === 'Missed' ? V.ui.btn('Mark boarded', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="fix"' }) : '') },
      ],
      actions: { fix: (x, el, api) => { const st = x.rt.stops.find((s) => s.name === x.s.stop) || x.rt.stops[0]; const off = x.t.trip === 'A' ? 0 : TRIPB; V.kv('txTapFix', {})[x.s.id] = { on: addMin(st.time, off), off: addMin(x.rt.arrive, off) }; V.save(); x.t = tapsOf(x.s, x.rt); V.log(`Manual boarding recorded for ${x.s.name} (Route ${x.rt.no}) — card not read`, { module: ID, schoolId: x.s.schoolId }); V.toast(`${x.s.name} marked boarded · parent notified`, { tone: 'good' }); api.refresh(); } },
      onRow: (x) => V.openStudent(x.s.id),
      bulk: [{ label: 'Notify parents', icon: 'send', run: (rs) => { V.log(`Boarding status sent to ${rs.length} parents`, { module: ID }); V.toast(`Status sent to ${rs.length} parents`, { tone: 'good' }); } }],
    });
    if (ctx.query.stop) t.setQuery(ctx.query.stop);
    V.bind(root, {
      'tx-mcall': (el) => { const x = rows.find((r) => r.id === el.dataset.id); if (!x) return; missedState[x.id] = 'Parent confirmed'; V.save(); V.log(`Called parent of ${x.s.name} (no bus tap)`, { module: ID, schoolId: x.s.schoolId }); V.toast(`Calling ${x.s.father} — ${x.s.first} ${x.s.today === 'L' ? 'was dropped by parent' : 'came by own transport'}`, { tone: 'good' }); V.refresh(); },
      'tx-chk': async (el) => { const st = V.kv('txChildChk', {}); el.classList.add('busy'); await V.ai.think(500, 900); st[el.dataset.id] = 'Present in class'; V.save(); const s = V.db.get('students', el.dataset.id); V.log(`Last-child check: ${s ? s.name : 'rider'} verified present in class; reader fault logged`, { module: ID, schoolId: s ? s.schoolId : null }); V.toast(`${s ? s.name : 'Rider'} is in class (teacher marked present) — door reader fault logged`, { tone: 'good' }); V.refresh(); },
    });
  }

  /* ------------------------------------------------------------ intents */
  const scopeRoutes = () => V.db.scope('routes');
  V.ai.intent({
    id: 'transport-late', priority: 76,
    match: (t) => (/\b(bus|buses|routes?|vans?)\b/.test(t) && /\b(late|delayed|delays?|running behind|breakdown|broken down|stuck)\b/.test(t) && !/\b(?:bus|route|number|no)\s*\d{1,2}\b/.test(t) ? true : null),
    run: () => {
      const rts = scopeRoutes(); const late = V.sortBy(rts.filter((r) => r.status !== 'On time'), (r) => (r.status === 'Breakdown' ? 99 : r.delayMin), -1);
      if (!late.length) return { text: `All **${rts.length} buses** ${where()} are on time right now.`, hi: `सभी **${rts.length} बसें** समय पर चल रही हैं।`, actions: [{ label: 'Open live map', icon: 'pin', go: 'transport' }] };
      const n = V.sum(late, (r) => riders(r.id).length);
      return {
        text: `**${late.length} of ${rts.length} buses** ${where()} need attention: ${late.map((r) => `Route ${r.no}${V.isGroup() ? ' (' + short(r.schoolId) + ')' : ''} ${r.status === 'Breakdown' ? 'has broken down' : `is ${r.delayMin} min late`}`).join('; ')}. ${V.fmt.num(n)} parents are on these routes.`,
        hi: `**${late.length} बसें** देरी से हैं: ${late.map((r) => `रूट ${r.no} ${r.status === 'Breakdown' ? 'खराब' : r.delayMin + ' मिनट'}`).join(', ')}।`,
        list: late.slice(0, 6).map((r) => { const L = liveOf(r); return { title: `Route ${r.no} · ${r.reg}`, sub: `${r.status === 'Breakdown' ? 'Breakdown' : r.delayMin + ' min late'} · next ${L.next && L.next.name ? L.next.name : 'campus'}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`, icon: 'bus', tone: r.status === 'Breakdown' ? 'bad' : 'warn' }; }),
        actions: [{ label: 'Notify all affected parents', icon: 'send', run: () => { late.forEach((r) => addNotice(r, 'Delay', `Delay update for Route ${r.no}: revised ETA in the parent app.`, riders(r.id).length)); V.log(`Delay alerts sent to ${n} parents on ${late.length} routes (voice)`, { module: ID }); V.toast(`Delay alerts sent to **${V.fmt.num(n)} parents**`, { tone: 'good' }); } }, { label: 'Open live map', icon: 'pin', go: 'transport' }],
      };
    },
  });
  V.ai.intent({
    id: 'transport-driver', priority: 77,
    match: (t) => { const m = t.match(/\b(?:who\s+(?:is\s+)?(?:drives|driving|the driver(?:\s+(?:of|for|on))?)|driver\s+(?:of|for|on))\s+(?:the\s+)?(?:bus|route)?\s*(?:number|no)?\s*(\d{1,2})\b/) || t.match(/(?:bus|route|रूट)\s*(\d{1,2})[^\d]*(?:driver|ड्राइवर|चालक)/); return m ? { no: +m[1] } : null; },
    run: (a) => {
      const hits = scopeRoutes().filter((r) => r.no === a.no);
      if (!hits.length) return { text: `There’s no route ${a.no} ${where()}.`, hi: `रूट ${a.no} नहीं मिला।` };
      const r = hits.find((x) => x.schoolId === V.activeSchoolId()) || hits[0]; const d = stf(r.driverId); const c = d ? crewOf(d.id) : null; const at = stf(r.attendantId);
      return {
        text: `**Route ${r.no}**${V.isGroup() ? ` (${short(r.schoolId)})` : ''} · ${r.reg} is driven by **${d ? d.name : 'an unassigned driver'}**${c ? ` — ${c.years} years’ experience, licence valid till ${V.fmt.date(c.licExp)}, police ${String(c.police).toLowerCase()}, ${c.overspeed} overspeed event${c.overspeed === 1 ? '' : 's'} this month, rating ${d.rating}` : ''}. Attendant: **${at ? at.name : '—'}**.${hits.length > 1 ? ` (Route ${a.no} also runs at ${hits.filter((x) => x !== r).map((x) => short(x.schoolId)).join(', ')}.)` : ''}`,
        hi: `**रूट ${r.no}** की बस ${d ? d.name : '—'} चलाते हैं; अटेंडेंट ${at ? at.name : '—'} हैं।`,
        actions: [{ label: 'Call driver', icon: 'phone', run: () => callDriver(r) }, ...(d ? [{ label: 'Open profile', icon: 'user', run: () => V.openStaff(d.id) }] : []), { label: 'Track on map', icon: 'pin', go: `transport?route=${r.id}` }],
      };
    },
  });
  V.ai.intent({
    id: 'transport-stop', priority: 77,
    match: (t) => {
      if (!/(\bstop\b|स्टॉप)/.test(t) || !/\b(students?|kids|children|who|riders|how many|list|board)\b/.test(t)) return null;
      let best = null; scopeRoutes().forEach((r) => r.stops.forEach((s) => { const k = s.name.toLowerCase(); if (t.includes(k) && (!best || k.length > best.length)) best = s.name; }));
      return best ? { stop: best } : null;
    },
    run: (a) => {
      const rts = scopeRoutes().filter((r) => r.stops.some((s) => s.name === a.stop));
      const kids = rts.flatMap((r) => riders(r.id).filter((s) => s.stop === a.stop).map((s) => ({ s, r })));
      const abs = kids.filter((k) => k.s.today === 'A').length;
      return {
        text: `**${kids.length} student${kids.length === 1 ? '' : 's'}** board at **${a.stop}** ${where()} — ${rts.map((r) => `Route ${r.no}${V.isGroup() ? ' (' + short(r.schoolId) + ')' : ''}: ${kids.filter((k) => k.r === r).length}, next bus in ${V.busEta(r.id, a.stop)} min`).join('; ')}. ${abs} absent today.`,
        hi: `**${a.stop}** स्टॉप पर **${kids.length} छात्र** बस में चढ़ते हैं; आज ${abs} अनुपस्थित हैं।`,
        list: kids.slice(0, 6).map((k) => ({ title: k.s.name, sub: `${V.fmt.cls(k.s.grade, k.s.section)} · Route ${k.r.no} · ${{ P: 'present', A: 'absent', L: 'late' }[k.s.today]}`, icon: 'user', open: k.s.id })),
        actions: [{ label: `Notify parents at ${a.stop}`, icon: 'send', run: () => { rts.forEach((r) => addNotice(r, 'Manual', `Update for parents at ${a.stop}.`, kids.filter((k) => k.r === r).length)); V.log(`Message sent to ${kids.length} parents at ${a.stop} stop`, { module: ID }); V.toast(`Sent to ${kids.length} parents at ${a.stop}`, { tone: 'good' }); } }, { label: 'Open boarding log', go: `transport/boarding?stop=${encodeURIComponent(a.stop)}` }],
      };
    },
  });
  V.ai.intent({
    id: 'transport-eta', priority: 75,
    match: (t) => {
      if (!/\b(eta|when will|how far|how long|reach|arrive|arriving|kab|pahunch)\w*/.test(t)) return null;
      const m = t.match(/\b(?:bus|route)\s*(\d{1,2})\b/); if (m) return { no: +m[1] };
      // no route number: a stop name is enough ("when will the bus reach Sector 22")
      if (!/\b(bus|van|route|stop)\b/.test(t)) return null;
      const own = scopeRoutes().filter((r) => r.schoolId === V.activeSchoolId());
      const pool = own.length ? own : scopeRoutes();
      let best = null;
      pool.forEach((r) => r.stops.forEach((st) => { const n = st.name.toLowerCase(); if (t.includes(n) && (!best || n.length > best.stop.length || (n.length === best.stop.length && V.busEta(r.id, st.name) < best.eta))) best = { no: r.no, sid: r.schoolId, stop: n, eta: V.busEta(r.id, st.name) }; }));
      return best ? { no: best.no, sid: best.sid } : null;
    },
    run: (a, t) => {
      const hits = scopeRoutes().filter((r) => r.no === a.no); if (!hits.length) return { text: `There’s no route ${a.no} ${where()}.`, hi: `रूट ${a.no} नहीं मिला।` };
      const r = hits.find((x) => x.schoolId === (a.sid || V.activeSchoolId())) || hits[0]; const L = liveOf(r);
      const stop = r.stops.map((s) => s.name).filter((n) => t.includes(n.toLowerCase())).sort((x, y) => y.length - x.length)[0];
      const eta = stop ? V.busEta(r.id, stop) : L.next ? L.etaTo(L.next) : 0; const target = stop || (L.next && L.next.name) || 'campus';
      return {
        text: `**Route ${r.no}** (${r.reg}) will reach **${target}** in about **${eta} min**. It is ${r.status === 'On time' ? 'on schedule' : r.status === 'Breakdown' ? 'stationary after a breakdown' : `${r.delayMin} min late`}, moving at ${L.speed} km/h with ${onboard(L).length} children on board.`,
        hi: `**रूट ${r.no}** की बस लगभग **${eta} मिनट** में ${target} पहुँचेगी।`,
        actions: [{ label: 'Track on map', icon: 'pin', go: `transport?route=${r.id}` }, { label: 'Call driver', icon: 'phone', run: () => callDriver(r) }],
      };
    },
  });

  /* --------------------------------------------------------- live events */
  (V.live = V.live || []).push(() => {
    const rts = V.db.where('routes', (r) => r.status !== 'Breakdown'); if (!rts.length) return null;
    const r = rts[Math.floor(Math.random() * rts.length)]; const c = crewOf(r.driverId); const d = stf(r.driverId);
    if (Math.random() < 0.45 && c) {
      c.overspeed = (c.overspeed || 0) + 1; V.save(); const sp = 41 + Math.floor(Math.random() * 6);
      return { title: `Overspeed · Route ${r.no} at ${sp} km/h`, text: `${r.reg} near ${r.stops[Math.floor(Math.random() * r.stops.length)].name} · limit 40. ${d ? d.name : 'Driver'} alerted on the cabin buzzer; logged to the driver record.`, tone: 'warn', icon: 'gauge', schoolId: r.schoolId, href: `transport?route=${r.id}` };
    }
    addNotice(r, 'Automation', `Route ${r.no} reached campus — all RFID tap-outs matched.`, riders(r.id).length, 'App');
    return { title: `Route ${r.no} reached campus — every rider tapped out`, text: `${riders(r.id).filter((s) => s.today !== 'A').length} taps matched · attendant’s last-child walk-through done`, tone: 'good', icon: 'bus', schoolId: r.schoolId, href: 'transport/boarding' };
  });

  /* ---------------------------------------------------------------- CSS */
  /* shared by transport, security and facilities — keep the three copies identical (V.css is first-wins) */
  V.css('campus-kit', `
    .cx-tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border-radius:7px;font-size:11px;font-weight:600;background:var(--panel-2);color:var(--ink-3)}
    .cx-tag.on{background:var(--good-soft);color:var(--good)} .cx-tag.off{background:var(--bad-soft);color:var(--bad);text-decoration:line-through}
    .cx-code{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:700;flex:none}
    .cx-auto .t small.cx-am{color:var(--ink-2);margin-top:2px} .cx-auto.off{opacity:.62}
  `);
  V.css('transport', `
    .tx-live{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px}
    .tx-mapp{overflow:hidden;background:var(--panel-2)}
    .tx-mapbox{border-radius:inherit;overflow:hidden}
    .tx-map{display:block;width:100%;height:auto;font-family:var(--font);user-select:none}
    .tx-bg{fill:var(--panel-2)}
    .tx-blk{fill:var(--panel-3);opacity:.8}
    [data-theme="dark"] .tx-blk{fill:var(--bg-2);opacity:1}
    .tx-park{fill:var(--good-soft)} .tx-tree{fill:var(--good);opacity:.13}
    .tx-water{fill:none;stroke:var(--info-soft);stroke-width:24;stroke-linecap:round}
    [data-theme="dark"] .tx-water{stroke:rgba(106,157,255,.2)}
    .tx-road-m{stroke:var(--panel);stroke-width:3;opacity:.85}
    .tx-road-c{stroke:var(--line-2);stroke-width:11} .tx-road-c.art{stroke-width:16}
    .tx-road{stroke:var(--panel);stroke-width:8} .tx-road.art{stroke-width:13}
    [data-theme="dark"] .tx-road,[data-theme="dark"] .tx-road-m{stroke:var(--panel-3)}
    [data-theme="dark"] .tx-road-c{stroke:rgba(255,255,255,.04)}
    .tx-lbl{font-size:14.5px;fill:var(--ink-3);font-weight:520;paint-order:stroke;stroke:var(--panel-2);stroke-width:3.5px;stroke-linejoin:round}
    .tx-lw{fill:var(--info);stroke:none;font-size:14px;font-weight:560}
    .tx-lp{fill:var(--good);font-weight:620;stroke:none;font-size:14px}
    .tx-la{font-size:13px;fill:var(--ink-3);font-weight:600;letter-spacing:.02em}
    .tx-lc{font-size:15px;fill:var(--ink);font-weight:650}
    .tx-n circle{fill:var(--panel);stroke:var(--line-2)} .tx-n path{fill:var(--brand)} .tx-n text{font-size:12px;font-weight:700;fill:var(--ink-2)}
    .tx-scale path{fill:none;stroke:var(--ink-2);stroke-width:2} .tx-scale text{font-size:13px;fill:var(--ink-2);font-weight:560}
    .tx-rl{fill:none;stroke-width:4;stroke-linejoin:round;stroke-linecap:round;opacity:.5;transition:opacity .3s,stroke-width .3s}
    .tx-rl.dim{opacity:.1} .tx-rl.on{opacity:1;stroke-width:7}
    .tx-stop{fill:var(--panel);stroke:var(--ink-2);stroke-width:2} .tx-stop.on{stroke:var(--ink);stroke-width:3}
    .tx-num circle{stroke:var(--panel);stroke-width:2.5} .tx-num text{fill:#fff;font-size:13px;font-weight:700}
    .tx-camp rect{filter:drop-shadow(0 4px 8px rgba(0,0,0,.25))} .tx-camp text{fill:#fff;font-size:12px;font-weight:700}
    .tx-camp .tx-lc{fill:var(--ink)} .tx-camp .ring{fill:none;stroke:var(--brand);stroke-width:2;opacity:.5;transform-box:fill-box;transform-origin:center;animation:txPulse 2.6s ease-out infinite}
    .tx-bus{cursor:pointer}
    .tx-bus .core{fill:var(--ink);stroke-width:3.5}
    .tx-bus.good .core{stroke:var(--good)} .tx-bus.warn .core{stroke:var(--s4)} .tx-bus.bad .core{stroke:var(--bad)}
    .tx-bus .halo{opacity:.2} .tx-bus.good .halo{fill:var(--good)} .tx-bus.warn .halo{fill:var(--s4)} .tx-bus.bad .halo{fill:var(--bad)}
    .tx-bus.bad .halo,.tx-bus.on .halo{transform-box:fill-box;transform-origin:center;animation:txPulse 1.5s ease-out infinite}
    .tx-bus.on .core{stroke-width:5}
    .tx-bus text{fill:var(--panel);font-size:13.5px;font-weight:700;pointer-events:none}
    @keyframes txPulse{from{transform:scale(.7);opacity:.55}to{transform:scale(1.9);opacity:0}}
    .tx-ov{position:absolute;z-index:2;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}
    .tx-ov > *{pointer-events:auto}
    .tx-ov.tl{left:12px;top:12px} .tx-ov.tr{right:12px;top:12px} .tx-ov.bl{left:12px;bottom:12px}
    .tx-ov .seg{background:var(--panel);box-shadow:var(--shadow-2)}
    .tx-chip{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 11px;border-radius:10px;background:var(--panel);box-shadow:var(--shadow-1);font-size:12px;color:var(--ink-2);white-space:nowrap}
    .tx-chip i{width:8px;height:8px;border-radius:50%} .tx-chip b{font-weight:640;color:var(--ink)}
    .tx-side{position:relative;min-height:440px}
    .tx-side-in{position:absolute;inset:0;display:flex;flex-direction:column;overflow-y:auto;border-radius:inherit}
    .tx-sh{padding:16px 18px 8px} .tx-sh b{display:block;font-size:15px;font-weight:620} .tx-sh small{color:var(--ink-3);font-size:12.5px}
    .tx-list{display:flex;flex-direction:column;padding:4px 8px 10px}
    .tx-bl{display:flex;align-items:center;gap:11px;padding:9px 10px;border-radius:12px;text-align:left;transition:background .15s}
    .tx-bl:hover{background:var(--panel-2)}
    .tx-bl .t{flex:1;min-width:0} .tx-bl .t b{display:block;font-size:13px;font-weight:580} .tx-bl .t small{display:block;font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tx-bl .r{display:flex;flex-direction:column;align-items:flex-end;gap:3px} .tx-bl .r small{font-size:11.5px;color:var(--ink-3)}
    .tx-no{width:30px;height:30px;border-radius:9px;display:inline-grid;place-items:center;flex:none;font-size:12.5px;font-weight:700;color:#fff;background:var(--c)}
    .tx-no.sm{width:24px;height:24px;border-radius:7px;font-size:11px} .tx-no.lg{width:42px;height:42px;border-radius:12px;font-size:16px}
    .tx-det{padding:14px 16px 16px;display:flex;flex-direction:column;gap:10px}
    .tx-dh{display:flex;align-items:center;gap:12px} .tx-dh b{display:block;font-size:16px;font-weight:640;letter-spacing:-.01em} .tx-dh small{color:var(--ink-3);font-size:12px}
    .tx-gs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .tx-g,.tx-g2{background:var(--panel-2);border-radius:14px;padding:10px 12px}
    .tx-g{display:flex;align-items:center;gap:8px} .tx-g b{font-size:24px;font-weight:640;letter-spacing:-.02em;display:block;line-height:1} .tx-g small,.tx-g2 small{font-size:11.5px;color:var(--ink-3);display:block}
    .tx-g2 b{display:block;font-size:14px;font-weight:600;margin:2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tx-gauge{width:62px;flex:none} .tx-gauge .bg{fill:none;stroke:var(--panel-3);stroke-width:9;stroke-linecap:round}
    .tx-gauge .fg{fill:none;stroke:var(--good);stroke-width:9;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;transition:stroke-dashoffset .8s var(--ease-out),stroke .3s}
    .tx-gauge .fg.over{stroke:var(--bad)} .tx-gauge .lim{stroke:var(--ink);stroke-width:2.5}
    .tx-prog{height:5px;border-radius:5px;background:var(--panel-3);overflow:hidden} .tx-prog i{display:block;height:100%;background:var(--brand);border-radius:inherit;transition:width .9s linear}
    .tx-sec{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--ink-3);font-weight:560;margin-top:4px} .tx-sec b{color:var(--ink);font-weight:620}
    .tx-crew{margin:0 -16px} .tx-crew .li{padding:8px 16px}
    .tx-onb{display:flex;flex-wrap:wrap;gap:6px;min-height:26px;align-items:center}
    .tx-kid{display:inline-flex;align-items:center;gap:5px;padding:2px 8px 2px 2px;border-radius:14px;background:var(--panel-2);font-size:12px}
    .tx-stops{display:flex;flex-direction:column;gap:0;position:relative;margin-left:4px}
    .tx-st{display:flex;align-items:center;gap:10px;font-size:12.5px;padding:4px 0;position:relative}
    .tx-st i{width:10px;height:10px;border-radius:50%;background:var(--panel);box-shadow:inset 0 0 0 2px var(--ink-4);flex:none;position:relative;z-index:1}
    .tx-st:not(:last-child)::after{content:"";position:absolute;left:4px;top:16px;bottom:-6px;width:2px;background:var(--line-2)}
    .tx-st span{flex:1;min-width:0;color:var(--ink-2)} .tx-st em{font-style:normal;color:var(--ink-3);font-variant-numeric:tabular-nums}
    .tx-st.done i{background:var(--good);box-shadow:none} .tx-st.done span{color:var(--ink-3)}
    .tx-st.nx i{box-shadow:inset 0 0 0 3px var(--brand)} .tx-st.nx span{color:var(--ink);font-weight:600} .tx-st.nx em{color:var(--brand-ink);font-weight:600}
    .tx-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
    .tx-cams{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
    .tx-cam{position:relative;aspect-ratio:16/10;border-radius:12px;overflow:hidden;background:var(--cam-bg);color:var(--cam-ink);--cam-bg:#101216;--cam-ink:#e8eaee;--cam-rec:#ff6b5e;--cam-wall:#20252d;--cam-fig:rgba(210,215,225,.18)}
    .tx-cam-h{position:absolute;left:10px;top:8px;font-size:11.5px;font-weight:600;z-index:1} .tx-cam-t{position:absolute;right:10px;top:8px;font-size:11px;color:var(--cam-rec);z-index:1}
    .tx-cam-s{position:absolute;inset:0;background:var(--cam-wall)} .tx-cam-s::after{content:'';position:absolute;left:0;right:0;bottom:0;height:38%;background:var(--cam-bg);opacity:.7}
    .tx-cam-s i{position:absolute;bottom:22%;width:7%;height:26%;border-radius:40% 40% 10% 10%;background:var(--cam-fig);z-index:1;animation:txSway 3.2s ease-in-out infinite alternate}
    @keyframes txSway{to{transform:translateX(6px) translateY(-2px)}}
    .tx-optph,.tx-optok{display:flex;gap:14px;align-items:flex-start;padding:18px;border-radius:16px;background:var(--panel-2);color:var(--ink-3)}
    .tx-optph b,.tx-optok b{color:var(--ink);font-size:14px;font-weight:600;display:block} .tx-optok .ic{color:var(--good)}
    .tx-optgrid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .tx-optgrid figure{margin:0;border-radius:14px;overflow:hidden;background:var(--panel-2)}
    .tx-optgrid figcaption{display:flex;align-items:center;gap:6px;padding:9px 12px;font-size:12.5px;font-weight:600;color:var(--ink-2)}
    .tx-optgrid .after figcaption{color:var(--ai)}
    .tx-ostats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}
    .tx-os{background:var(--panel-2);border-radius:12px;padding:10px 12px}
    .tx-os small{font-size:11.5px;color:var(--ink-3)} .tx-os div{display:flex;align-items:center;gap:6px;margin:3px 0;font-size:13px;white-space:nowrap} .tx-os b{font-size:15px;font-weight:640} .tx-os em{font-style:normal;font-size:12px;color:var(--good);font-weight:600}
    .tx-ol{list-style:none;margin:6px 0 0;padding:0;counter-reset:s;display:flex;flex-direction:column;gap:2px}
    .tx-ol li{counter-increment:s;display:flex;align-items:center;gap:8px;font-size:13px;padding:5px 8px;border-radius:9px;background:var(--panel-2)}
    .tx-ol li::before{content:counter(s);width:18px;height:18px;border-radius:50%;background:var(--panel);display:grid;place-items:center;font-size:10.5px;font-weight:650;color:var(--ink-2);flex:none}
    .tx-ol li.camp::before{content:"";background:var(--brand)} .tx-ol li span{flex:1;min-width:0} .tx-ol li b{font-weight:600}
    .tx-drmap{border-radius:16px;overflow:hidden;background:var(--panel-2)}
    .tx-scroll{max-height:300px;overflow-y:auto}
    .tx-tele{display:flex;gap:4px} .tx-tele span{width:26px;height:26px;border-radius:8px;display:grid;place-items:center} .tx-tele .on{background:var(--good-soft);color:var(--good)} .tx-tele .off{background:var(--bad-soft);color:var(--bad)}
    @media (max-width:1100px){.tx-live{grid-template-columns:1fr}.tx-side{min-height:520px}.tx-ostats{grid-template-columns:1fr 1fr}.tx-optgrid{grid-template-columns:1fr}}
  `);

  V.register({
    id: ID, title: 'Live transport', group: 'campus', order: 1, icon: 'bus',
    aliases: ['transport', 'bus', 'buses', 'school bus', 'fleet', 'routes', 'gps', 'rfid', 'drivers'],
    badge: () => { const n = V.db.scope('routes', (r) => r.status !== 'On time').length; return n || null; },
    seed, render,
    search: (q) => {
      const ql = q.toLowerCase();
      return V.db.scope('routes').filter((r) => `route ${r.no}`.includes(ql) || r.reg.toLowerCase().includes(ql) || r.stops.some((s) => s.name.toLowerCase().includes(ql)) || ((stf(r.driverId) || {}).name || '').toLowerCase().includes(ql)).slice(0, 4)
        .map((r) => ({ title: `Route ${r.no} · ${r.reg}`, sub: `${r.status}${r.status === 'Delayed' ? ` ${r.delayMin} min` : ''}${V.isGroup() ? ' · ' + short(r.schoolId) : ''} · ${r.stops.slice(0, 3).map((s) => s.name).join(' → ')}…`, icon: 'bus', run: () => V.go(`transport?route=${r.id}`) }));
    },
    quick: [
      { label: 'Track a bus live', icon: 'pin', run: () => V.go('transport') },
      { label: 'Notify parents on a route', icon: 'send', run: () => notifyForm(null) },
      { label: 'Optimise bus routes', icon: 'route', run: () => V.go('transport/routes') },
      { label: 'Schedule bus service', icon: 'wrench', run: () => serviceForm() },
    ],
  });
})();

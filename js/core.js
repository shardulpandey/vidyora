/* =========================================================================
   Vidyora core — utilities, store, router, UI kit, charts.
   Classic script (works from file://). Everything hangs off window.V.
   ========================================================================= */
(function () {
  'use strict';
  const V = (window.V = window.V || {});
  V.DATA_VERSION = 3;

  /* ---------------------------------------------------------------- basics */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  V.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  /** Escape, then allow **bold** — for AI copy. */
  V.md = (s) => V.esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  V.$ = (sel, root = document) => root.querySelector(sel);
  V.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  V.uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9);
  V.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  V.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  V.sum = (arr, fn) => arr.reduce((a, x) => a + (fn ? fn(x) : x), 0);
  V.avg = (arr, fn) => (arr.length ? V.sum(arr, fn) / arr.length : 0);
  V.groupBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); (m[k] = m[k] || []).push(x); return m; }, {});
  V.countBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {});
  V.sortBy = (arr, fn, dir = 1) => arr.slice().sort((a, b) => { const x = fn(a), y = fn(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
  V.cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
  V.initials = (name) => String(name || '?').replace(/^(Dr|Mr|Mrs|Ms|Col|Capt)\.?\s+(\(Retd\.\)\s+)?/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  V.hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  V.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  V.plural = (n, one, many) => `${V.fmt.num(n)} ${n === 1 ? one : many || one + 's'}`;

  /* ----------------------------------------------------------- seeded rng */
  V.seeded = (seed) => {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = {
      next,
      float: (lo, hi) => lo + next() * (hi - lo),
      int: (lo, hi) => Math.floor(lo + next() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      chance: (p) => next() < p,
      gauss: (mean, sd) => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
      shuffle: (arr) => { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; },
      sample: (arr, n) => r.shuffle(arr).slice(0, n),
      weighted: (pairs) => { const tot = pairs.reduce((s, p) => s + p[1], 0); let x = next() * tot; for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[pairs.length - 1][0]; },
      digits: (n) => Array.from({ length: n }, () => Math.floor(next() * 10)).join(''),
    };
    return r;
  };

  /* ---------------------------------------------------------------- dates */
  const _now = new Date();
  const _today = new Date(_now.getFullYear(), _now.getMonth(), _now.getDate());
  if (_today.getDay() === 0) _today.setDate(_today.getDate() - 1); // Sunday → last working day (Sat)
  V.today = _today;
  // When the demo day is shifted (Sunday → Saturday), shift Date.now() by the same amount so every
  // module's "now" (relative times, stamps, "today" filters) agrees with V.today. Wall-clock time is unchanged.
  const _shift = _today.getTime() - new Date(_now.getFullYear(), _now.getMonth(), _now.getDate()).getTime();
  if (_shift) { const realNow = Date.now.bind(Date); Date.now = () => realNow() + _shift; }
  V.addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  V.iso = (d) => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  V.parseISO = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  V.daysBetween = (a, b) => Math.round((V.parseISO(V.iso(b)) - V.parseISO(V.iso(a))) / 864e5);
  /** A Date on the demo day carrying the real current clock time. */
  V.nowAt = () => { const n = new Date(); const d = new Date(V.today); d.setHours(n.getHours(), n.getMinutes(), n.getSeconds()); return d; };
  /** Timestamp (ms) on the demo day — use instead of Date.now() for anything stored or shown. */
  V.now = () => V.nowAt().getTime();
  /** Next day that is not a Sunday. */
  V.nextWorkingDay = (d = V.today) => { let x = V.addDays(d, 1); while (x.getDay() === 0) x = V.addDays(x, 1); return x; };
  V.at = (hh, mm = 0, dayOffset = 0) => { const d = V.addDays(V.today, dayOffset); d.setHours(hh, mm, 0, 0); return d.getTime(); };
  const sy = V.today.getMonth() >= 3 ? V.today.getFullYear() : V.today.getFullYear() - 1;
  V.sessionStart = new Date(sy, 3, 1);
  V.session = `${sy}–${String((sy + 1) % 100).padStart(2, '0')}`;
  V.MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  V.DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ----------------------------------------------------------- formatting */
  const NF = new Intl.NumberFormat('en-IN');
  const trim0 = (s) => s.replace(/\.?0+$/, '');
  V.fmt = {
    num: (n) => NF.format(Math.round(n || 0)),
    dec: (n, d = 1) => (n || 0).toFixed(d),
    inr: (n, o = {}) => {
      n = Math.round(n || 0);
      const a = Math.abs(n);
      if (o.compact) {
        if (a >= 1e7) return '₹' + trim0((n / 1e7).toFixed(2)) + ' Cr';
        if (a >= 1e5) return '₹' + trim0((n / 1e5).toFixed(a >= 1e6 ? 1 : 2)) + ' L';
        if (a >= 1e3) return '₹' + trim0((n / 1e3).toFixed(1)) + 'K';
      }
      return (n < 0 ? '−₹' : '₹') + NF.format(a);
    },
    inrc: (n) => V.fmt.inr(n, { compact: true }),
    pct: (x, d = 0) => (x == null || isNaN(x) ? '—' : (x * 100).toFixed(d) + '%'),
    pctv: (v, d = 0) => (v == null || isNaN(v) ? '—' : Number(v).toFixed(d) + '%'),
    date: (d, style) => {
      if (!d) return '—';
      d = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? V.parseISO(d) : new Date(d);
      if (style === 'short') return `${d.getDate()} ${V.MONTHS[d.getMonth()]}`;
      if (style === 'day') return `${V.DAYS[d.getDay()]}, ${d.getDate()} ${V.MONTHS[d.getMonth()]}`;
      if (style === 'long') return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      return `${d.getDate()} ${V.MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    },
    time: (d) => { d = new Date(d); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${m} ${ap}`; },
    dt: (d) => `${V.fmt.date(d, 'short')}, ${V.fmt.time(d)}`,
    rel: (d) => {
      const t = new Date(d).getTime(); const diff = (V.nowAt().getTime() - t) / 1000;
      if (diff < 45) return 'just now';
      if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
      if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
      if (diff < 172800) return 'yesterday';
      return V.fmt.date(t, 'short');
    },
    phone: (p) => (p ? String(p).replace(/^(\d{5})(\d{5})$/, '+91 $1 $2') : '—'),
    mask: (p) => (p ? String(p).replace(/^(\d{2})\d{6}(\d{2})$/, '$1••••••$2') : '—'),
    grade: (g) => (g === 'Nursery' || g === 'LKG' || g === 'UKG' ? g : `Class ${g}`),
    cls: (g, s) => (g === 'Nursery' || g === 'LKG' || g === 'UKG' ? `${g}-${s}` : `${g}${s}`),
  };
  V.fmtBy = (kind) => (typeof kind === 'function' ? kind : V.fmt[kind] || V.fmt.num);

  /* --------------------------------------------------------------- events */
  const handlers = {};
  V.on = (evt, fn) => { (handlers[evt] = handlers[evt] || []).push(fn); return () => V.off(evt, fn); };
  V.off = (evt, fn) => { handlers[evt] = (handlers[evt] || []).filter((f) => f !== fn); };
  V.emit = (evt, data) => (handlers[evt] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });

  /* ---------------------------------------------------------------- store */
  // State is persisted gzip-compressed (CompressionStream) so ~5 MB of JSON fits in localStorage.
  const KEY = 'vidyora.state', ZKEY = 'vidyora.z';
  const canZip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (b64) => { const s = atob(b64); const u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8; };
  const gzip = async (str) => toB64(new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
  const gunzip = async (b64) => new Response(new Blob([fromB64(b64)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  V.state = { meta: { v: V.DATA_VERSION }, ui: { school: 'all', role: 'principal', theme: 'light', lang: 'en', closed: {} }, db: {}, kv: {} };
  /** Async: resolves true when a saved state of the current data version was restored. */
  V.load = async () => {
    try {
      let raw = null;
      const z = localStorage.getItem(ZKEY);
      if (z && canZip) raw = await gunzip(z);
      else raw = localStorage.getItem(KEY);
      const s = JSON.parse(raw || 'null');
      if (s && s.meta && s.meta.v === V.DATA_VERSION) { V.state = s; return true; }
    } catch (e) { console.warn('Saved state unreadable — reseeding', e); }
    return false;
  };
  let warned = false, saving = false, again = false;
  const persist = async () => {
    if (saving) { again = true; return; }
    saving = true;
    try {
      const json = JSON.stringify(V.state);
      if (canZip) { const z = await gzip(json); localStorage.removeItem(KEY); localStorage.setItem(ZKEY, z); }
      else localStorage.setItem(KEY, json);
    } catch (e) { if (!warned) { warned = true; V.toast('Browser storage is full — changes stay for this session only', { tone: 'warn' }); } }
    saving = false;
    if (again) { again = false; persist(); }
  };
  V.save = V.debounce(persist, 500);
  V.reset = () => { localStorage.removeItem(KEY); localStorage.removeItem(ZKEY); location.hash = ''; location.reload(); };

  V.db = {
    has: (n) => Array.isArray(V.state.db[n]),
    all: (n) => V.state.db[n] || [],
    set: (n, arr) => { V.state.db[n] = arr; V.save(); return arr; },
    get: (n, id) => V.db.all(n).find((r) => r.id === id),
    find: (n, fn) => V.db.all(n).find(fn),
    where: (n, fn) => V.db.all(n).filter(fn),
    /** Records visible under the current school switcher (records without schoolId are group-wide). */
    scope: (n, fn) => V.db.all(n).filter((r) => V.inScope(r) && (!fn || fn(r))),
    add: (n, rec, o = {}) => {
      if (!rec.id) rec.id = V.uid(n.slice(0, 3));
      const arr = V.state.db[n] || (V.state.db[n] = []);
      if (o.end) arr.push(rec); else arr.unshift(rec);
      V.save(); V.emit('db:' + n, { op: 'add', rec }); V.emit('db', { name: n });
      return rec;
    },
    update: (n, id, patch) => {
      const r = V.db.get(n, id); if (!r) return null;
      Object.assign(r, typeof patch === 'function' ? patch(r) : patch);
      V.save(); V.emit('db:' + n, { op: 'update', rec: r }); V.emit('db', { name: n });
      return r;
    },
    remove: (n, id) => {
      const arr = V.db.all(n); const i = arr.findIndex((r) => r.id === id); if (i < 0) return null;
      const [r] = arr.splice(i, 1); V.save(); V.emit('db:' + n, { op: 'remove', rec: r }); V.emit('db', { name: n });
      return r;
    },
  };
  /** Key-value store for aggregates / settings. */
  V.kv = (name, init) => {
    if (!(name in V.state.kv)) V.state.kv[name] = typeof init === 'function' ? init() : init;
    return V.state.kv[name];
  };
  V.kvSet = (name, val) => { V.state.kv[name] = val; V.save(); return val; };

  /* ------------------------------------------------------ schools & scope */
  V.schools = () => V.db.all('schools');
  V.isGroup = () => V.state.ui.school === 'all';
  V.school = () => (V.isGroup() ? null : V.db.get('schools', V.state.ui.school));
  V.schoolOf = (id) => V.db.get('schools', id);
  V.inScope = (r) => V.isGroup() || !r || r.schoolId == null || r.schoolId === V.state.ui.school;
  V.schoolName = (id, short) => { const s = V.schoolOf(id); if (!s) return 'All schools'; return short ? `${s.short}` : `${s.name}, ${s.campus}`; };
  V.scopeLabel = () => (V.isGroup() ? `Group view · ${V.schools().length} schools` : `${V.school().name}, ${V.school().campus}`);
  /** Default school for creating records while in group view. */
  V.activeSchoolId = () => (V.isGroup() ? V.schools()[0].id : V.state.ui.school);
  V.setSchool = (id) => { V.state.ui.school = id; V.save(); V.emit('school', id); V.router.render({ keepScroll: false }); };

  /* --------------------------------------------------------------- roles */
  V.roles = [
    { id: 'chairman', label: 'Group Chairman', name: 'Mrs. Anjali Mehra', groups: '*' },
    { id: 'principal', label: 'Principal', name: 'Dr. Sunita Rao', groups: '*' },
    { id: 'accountant', label: 'Accounts Head', name: 'Mr. Vikas Jain', groups: ['overview', 'finance', 'people', 'engage', 'govern'] },
    { id: 'teacher', label: 'Class Teacher · 8B', name: 'Ms. Priya Nair', groups: ['overview', 'students', 'academics', 'engage'] },
    { id: 'security', label: 'Security Desk', name: 'Mr. Harpal Singh', groups: ['overview', 'campus', 'students'] },
    { id: 'warden', label: 'Hostel Warden', name: 'Mrs. Kavita Negi', groups: ['overview', 'residential', 'students', 'campus'] },
  ];
  V.role = () => V.roles.find((r) => r.id === V.state.ui.role) || V.roles[1];
  V.roleLabel = () => `${V.role().name} (${V.role().label})`;
  V.canSee = (def) => { const g = V.role().groups; return g === '*' || g.includes(def.group); };

  /* ---------------------------------------------- activity & notifications */
  V.log = (text, o = {}) => V.db.add('audit', { at: V.nowAt().getTime(), text, module: o.module || (V.router.current && V.router.current.id) || 'system', user: V.role().name, role: V.role().label, schoolId: o.schoolId !== undefined ? o.schoolId : (V.isGroup() ? null : V.state.ui.school) });
  V.notify = (n) => { const rec = V.db.add('notifications', Object.assign({ at: V.nowAt().getTime(), read: false, tone: 'info', icon: 'bell' }, n)); V.emit('notify', rec); return rec; };

  /* ---------------------------------------------------------------- icons */
  const P = {
    grid: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    'clipboard-check': '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    'book-open': '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    cap: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3M16 18v3"/><path d="M7.5 14.5h.01M16.5 14.5h.01"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    'shield-check': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v3"/><path d="M3 5v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 12h-4a2 2 0 0 0 0 4h4z"/>',
    receipt: '<path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2l-3 2-3-2-2 2-2-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    rupee: '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15v3M11 10v8M15 12v6M19 6v12"/>',
    'trending-up': '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    'trending-down': '<path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4M5 17v4M7 19H3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'arrow-right': '<path d="M5 12h14M13 5l7 7-7 7"/>',
    'arrow-up-right': '<path d="M7 17 17 7M7 7h10v10"/>',
    'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
    'arrow-down': '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    'heart-pulse': '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/><path d="M3.2 12h4.3l1.5-3 2 6 1.5-3h4.3"/>',
    stethoscope: '<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>',
    bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
    library: '<path d="m16 6 4 14M12 6v14M8 8v12M4 4v16"/>',
    package: '<path d="M16.5 9.4 7.5 4.2M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7z"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    id: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2.5"/><path d="M14 10h5M14 14h4M4.5 16.5c.6-1.4 1.9-2.2 3.5-2.2s2.9.8 3.5 2.2"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.2.6 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 12.9 17 22l-5-3-5 3 1.5-9.1"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    frown: '<circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2M9 9h.01M15 9h.01"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    school: '<path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17M4 6l8-4 8 4M6 5v17"/><circle cx="12" cy="9" r="2"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.4 1.2 1.4 2.3 2.5 2.8z"/>',
    siren: '<path d="M7 18v-6a5 5 0 0 1 10 0v6M5 21h14v-3H5zM21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.9 4.9l.7.7M12 12v6"/>',
    qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="10" r="3"/><path d="M7 17c1-2 3-3 5-3s4 1 5 3"/>',
    workflow: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M6 9v3a3 3 0 0 0 3 3h6"/>',
    scale: '<path d="M12 3v18M7 21h10M3 7h18M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
    phone2: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    flask: '<path d="M9 3h6M10 3v6L4 20a1 1 0 0 0 .9 1.5h14.2A1 1 0 0 0 20 20l-6-11V3"/><path d="M7 15h10"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><path d="M7 7h.01"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    radio: '<path d="M4.9 19.1a10 10 0 0 1 0-14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M19.1 4.9a10 10 0 0 1 0 14.2"/><circle cx="12" cy="12" r="2"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    thermo: '<path d="M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0z"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    thumb: '<path d="M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.4 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z"/>',
    pie: '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    kanban: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7v7M12 7v4M16 7v9"/>',
    play: '<path d="m6 3 14 9-14 9z"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    gauge: '<path d="m12 14 4-4M3.3 19a10 10 0 1 1 17.4 0"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    door: '<path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01"/><path d="M13 4.6v16.1a.3.3 0 0 1-.4.3L5 19V5.6a1 1 0 0 1 .8-1l5.5-1.5a1.3 1.3 0 0 1 1.7 1.3z"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
    brain: '<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M12 5v13"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    wifi: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 20 0M12 20h.01"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
  };
  V.icons = P;
  V.icon = (n, s = 18, cls = '') => `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.dot}</svg>`;

  /* --------------------------------------------------------------- router */
  V.modules = {};
  V.groups = [
    { id: 'overview', label: 'Overview' },
    { id: 'students', label: 'Students' },
    { id: 'academics', label: 'Academics' },
    { id: 'residential', label: 'Residential' },
    { id: 'people', label: 'People' },
    { id: 'finance', label: 'Finance' },
    { id: 'campus', label: 'Campus & Safety' },
    { id: 'engage', label: 'Engagement' },
    { id: 'govern', label: 'Governance' },
  ];
  /**
   * Register a module.
   * def: { id, title, group, icon, order, aliases:[], badge:()=>n|null, seed:()=>void,
   *        render:(root, ctx)=>void, search:(q)=>[{title,sub,icon,run}], quick:[{label,icon,run}] }
   */
  V.register = (def) => { def.title = String(def.title || def.id).replace(/<[^>]*>/g, ''); def.order = def.order == null ? 50 : def.order; def.aliases = def.aliases || []; V.modules[def.id] = def; return def; };
  V.go = (path) => { const h = '#/' + String(path).replace(/^#?\/?/, ''); if (location.hash === h) V.router.render({ keepScroll: true }); else location.hash = h; };

  V.router = {
    current: null, sub: '', query: {},
    parse() {
      const raw = location.hash.replace(/^#\/?/, '');
      const [path, qs] = raw.split('?');
      const parts = (path || '').split('/').filter(Boolean).map(decodeURIComponent);
      const query = {};
      (qs || '').split('&').filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); query[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
      return { id: parts[0] || 'dashboard', sub: parts[1] || '', parts, query };
    },
    render(o = {}) {
      const r = this.parse();
      const def = V.modules[r.id] || V.modules.dashboard;
      const view = document.getElementById('view');
      if (!view || !def) return;
      const changed = !this.current || this.current.id !== def.id || (this.sub || '') !== (r.sub || '');
      const prevScroll = view.scrollTop;
      this.current = def; this.sub = r.sub; this.query = r.query;
      V.tip.hide();
      const page = document.createElement('div');
      page.className = 'page';
      page.dataset.module = def.id;
      view.replaceChildren(page);
      try { def.render(page, { sub: r.sub, parts: r.parts, query: r.query }); }
      catch (e) {
        console.error(e);
        page.innerHTML = `<div class="panel mt-l"><div class="panel-b"><h3>Something went wrong in ${V.esc(def.title)}</h3><p class="muted mt-s">${V.esc(e.message)}</p></div></div>`;
      }
      if (changed || o.keepScroll === false) view.scrollTop = 0; else view.scrollTop = prevScroll;
      document.title = `${def.title} · Vidyora`;
      V.anim.count(page);
      V.emit('route', def);
    },
  };
  /** Re-render the current page, keeping scroll position. */
  V.refresh = () => V.router.render({ keepScroll: true });

  /* ---------------------------------------------------------------- tooltip */
  V.tip = {
    el: null,
    show(html, x, y) {
      if (!this.el) { this.el = document.createElement('div'); this.el.className = 'vtip'; document.body.appendChild(this.el); }
      this.el.innerHTML = html; this.el.classList.add('on');
      const r = this.el.getBoundingClientRect();
      let L = x + 14, T = y + 14;
      if (L + r.width > innerWidth - 8) L = x - r.width - 14;
      if (T + r.height > innerHeight - 8) T = y - r.height - 14;
      this.el.style.left = L + 'px'; this.el.style.top = T + 'px';
    },
    hide() { if (this.el) this.el.classList.remove('on'); },
  };
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) { const r = t.getBoundingClientRect(); V.tip.show(V.esc(t.dataset.tip), r.left + r.width / 2 - 10, r.bottom - 6); }
  });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) V.tip.hide(); });

  /* -------------------------------------------------------------- anim */
  V.anim = {
    count(root) {
      V.$$('[data-count]', root).forEach((el) => {
        const to = parseFloat(el.dataset.count); const f = V.fmtBy(el.dataset.fmt || 'num'); const dur = 900; const t0 = performance.now();
        if (isNaN(to)) return;
        const step = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 3); el.textContent = f(to * e); if (p < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    },
  };

  /** Inject module-specific CSS once: V.css('transport', '.map{…}') */
  V.css = (id, text) => { const ex = document.getElementById('css-' + id); if (ex) { if (ex.textContent !== text) ex.textContent = text; return; } const s = document.createElement('style'); s.id = 'css-' + id; s.textContent = text; document.head.appendChild(s); };

  /* ================================================================ UI KIT */
  const ui = (V.ui = {});

  /** Delegated click handlers: elements with data-act="name" call handlers[name](el, event). Safe to call repeatedly. */
  V.bind = (root, handlersMap) => {
    root._acts = Object.assign(root._acts || {}, handlersMap);
    if (root._bound) return root;
    root._bound = true;
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act]');
      if (!t || !root.contains(t)) return;
      const fn = root._acts[t.dataset.act];
      if (fn) { e.preventDefault(); fn(t, e); }
    });
    // <select data-change="name"> / <input data-input="name"> call the same handler map with (el, event)
    ['change', 'input'].forEach((type) => root.addEventListener(type, (e) => {
      const t = e.target.closest(`[data-${type}]`); if (!t || !root.contains(t)) return;
      const fn = root._acts[t.dataset[type]]; if (fn) fn(t, e);
    }));
    return root;
  };

  ui.btn = (label, o = {}) => `<button type="button" class="btn btn-${o.kind || 'soft'} ${o.size ? 'btn-' + o.size : ''} ${!label ? 'btn-icon' : ''} ${o.cls || ''}" ${o.act ? `data-act="${o.act}"` : ''} ${o.id != null && o.id !== '' ? `data-id="${V.esc(o.id)}"` : ''} ${o.tip ? `data-tip="${V.esc(o.tip)}"` : ''} ${o.attrs || ''}>${o.icon ? V.icon(o.icon, o.size === 'xs' ? 14 : 16) : ''}${label ? `<span>${V.esc(label)}</span>` : ''}</button>`;
  ui.badge = (text, tone = 'neutral', o = {}) => `<span class="badge b-${tone}">${o.dot === false ? '' : '<i></i>'}${V.esc(text)}</span>`;
  ui.avatar = (name, o = {}) => `<span class="av ${o.sq ? 'sq' : ''}" style="--h:${V.hash(name) % 360};--sz:${o.size || 32}px">${V.esc(V.initials(name))}</span>`;
  ui.who = (name, sub, o = {}) => `<div class="who">${ui.avatar(name, o)}<div style="min-width:0"><b>${V.esc(name)}</b>${sub ? `<small>${o.rawSub ? sub : V.esc(sub)}</small>` : ''}</div></div>`;
  ui.progress = (v, o = {}) => { const max = o.max || 1; const p = V.clamp((v / max) * 100, 0, 100); return `<div class="prog ${o.tone || ''}" style="${o.h ? `height:${o.h}px` : ''}${o.w ? `;width:${o.w}px` : ''}"><i style="width:${p}%"></i></div>`; };
  ui.empty = (text, icon = 'inbox') => `<div class="empty">${V.icon(icon, 28)}<div>${V.esc(text)}</div></div>`;
  ui.kv = (rows) => `<dl class="kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${V.esc(k)}</dt><dd>${v == null || v === '' ? '—' : v}</dd>`).join('')}</dl>`;
  ui.seg = (opts, value, act = 'seg') => `<div class="seg">${opts.map((o) => { const id = o.id ?? o; const label = o.label ?? o; return `<button type="button" class="${id === value ? 'on' : ''}" data-act="${act}" data-v="${V.esc(id)}">${V.esc(label)}</button>`; }).join('')}</div>`;
  ui.timeline = (items) => `<div class="tl">${items.map((i) => `<div class="tl-i ${i.tone ? 't-' + i.tone : ''}"><time>${V.esc(i.time || '')}</time><b>${V.esc(i.title)}</b>${i.text ? `<p>${i.html ? i.text : V.esc(i.text)}</p>` : ''}</div>`).join('')}</div>`;
  ui.delta = (txt, tone = 'neutral') => { const t = String(txt).trim(); const dir = /^[-−–↓]/.test(t) ? 'down' : /^[+↑]/.test(t) ? 'up' : tone === 'good' ? 'up' : tone === 'bad' ? 'down' : ''; return `<span class="delta ${tone}">${dir ? V.icon('arrow-' + dir, 12) : ''}${V.esc(txt)}</span>`; };
  ui.toggle = (on, act, id) => `<span class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="${act}" ${id ? `data-id="${V.esc(id)}"` : ''}></span>`;
  ui.dot = (tone) => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--${tone === 'warn' ? 's4' : tone})"></span>`;

  /** Panel (borderless surface). */
  ui.panel = (o) => `<section class="panel ${o.cls || ''}" ${o.id ? `id="${o.id}"` : ''}>${o.title || o.right ? `<div class="panel-h"><div>${o.title ? `<h3>${o.title}</h3>` : ''}${o.sub ? `<p>${o.sub}</p>` : ''}</div>${o.right ? `<div class="row gap-s">${o.right}</div>` : ''}</div>` : ''}<div class="panel-b ${o.flush ? 'flush' : ''}">${o.body || ''}</div></section>`;

  /** KPI ribbon. items: {label, value, fmt, suffix, sub, delta, tone, spark, href, icon} */
  ui.kpis = (items) => `<div class="kpis">${items.map((k) => `
    <div class="kpi${k.tone && !k.delta ? ` t-${k.tone}` : ''}" ${k.href ? `data-href="${k.href}" role="link" tabindex="0"` : ''}>
      <div class="kpi-l">${k.icon ? V.icon(k.icon, 14) : ''}${V.esc(k.label)}</div>
      <div class="kpi-v">${typeof k.value === 'number' ? (typeof k.fmt === 'function' ? `<span>${k.fmt(k.value)}</span>` : `<span data-count="${k.value}" data-fmt="${k.fmt || 'num'}">${V.fmtBy(k.fmt || 'num')(k.value)}</span>`) : V.esc(k.value)}${k.suffix ? `<small>${V.esc(k.suffix)}</small>` : ''}</div>
      <div class="kpi-f"><span class="kpi-s">${k.delta ? ui.delta(k.delta, k.tone) + ' ' : ''}${k.sub ? V.esc(k.sub) : ''}</span>${k.spark ? V.chart.spark(k.spark, { color: k.sparkColor }) : ''}</div>
    </div>`).join('')}</div>`;
  document.addEventListener('click', (e) => { const k = e.target.closest('.kpi[data-href]'); if (k) V.go(k.dataset.href); });

  /**
   * Standard module page. Returns { head, ai, body, root }.
   * cfg: { title (html allowed, use <b> for weight contrast), sub, actions:[{label, icon, kind, onClick}], tabs:[{id,label,count}], tab, onTab }
   */
  ui.page = (root, cfg) => {
    const mod = V.router.current ? V.router.current.id : '';
    const acts = (cfg.actions || []).map((a, i) => ui.btn(a.label, { kind: a.kind || (i === (cfg.actions.length - 1) ? 'primary' : 'soft'), icon: a.icon, act: 'pa-' + i, tip: a.tip })).join('');
    const subParts = [].concat(cfg.sub || []).filter(Boolean);
    root.innerHTML = `
      <header class="ph"><div class="ph-l"><h1 class="ph-t">${cfg.title}</h1><p class="ph-s">${[V.esc(V.scopeLabel()), ...subParts.map(V.esc)].join('<span class="sep"></span>')}</p></div><div class="ph-a">${acts}</div></header>
      ${cfg.tabs ? `<nav class="tabs">${cfg.tabs.map((t) => `<button type="button" class="tab ${t.id === cfg.tab ? 'on' : ''}" data-act="tab" data-v="${t.id}">${V.esc(t.label)}${t.count != null ? `<span class="tab-n">${V.esc(t.count)}</span>` : ''}</button>`).join('')}</nav>` : ''}
      <div class="ai-slot"></div>
      <div class="pg-body"></div>`;
    const handlersMap = { tab: (el) => (cfg.onTab ? cfg.onTab(el.dataset.v) : V.go(`${mod}/${el.dataset.v}`)) };
    (cfg.actions || []).forEach((a, i) => { handlersMap['pa-' + i] = (el, e) => a.onClick && a.onClick(el, e); });
    V.bind(root.querySelector('.ph'), handlersMap);
    if (cfg.tabs) V.bind(root.querySelector('.tabs'), handlersMap);
    return { root, head: root.querySelector('.ph'), ai: root.querySelector('.ai-slot'), body: root.querySelector('.pg-body') };
  };

  /* ------------------------------------------------------------- overlays */
  const overlayRoot = () => document.getElementById('overlays') || document.body;
  let escStack = [];
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && escStack.length) { e.preventDefault(); escStack[escStack.length - 1](); } });

  function makeOverlay(kind, cfg) {
    const wrap = document.createElement('div');
    wrap.className = 'ov' + (kind === 'drawer' ? ' drawer' : '');
    const size = cfg.size ? ' ' + cfg.size : '';
    const acts = cfg.actions || [];
    wrap.innerHTML = `<div class="ov-bg"></div>
      <div class="${kind === 'drawer' ? 'drw' : 'modal'}${size}" role="dialog" aria-modal="true">
        <div class="m-h">${cfg.head || ''}<div style="min-width:0;flex:1">${cfg.title ? `<h2>${cfg.title}</h2>` : ''}${cfg.sub ? `<p>${cfg.sub}</p>` : ''}</div><button type="button" class="m-x" data-act="close" aria-label="Close">${V.icon('x', 18)}</button></div>
        <div class="m-b"></div>
        ${acts.length || cfg.footLeft ? `<div class="m-f"><div class="left">${cfg.footLeft || ''}</div>${acts.map((a, i) => ui.btn(a.label, { kind: a.kind || (i === acts.length - 1 ? 'primary' : 'soft'), icon: a.icon, act: 'ma-' + i })).join('')}</div>` : ''}
      </div>`;
    const body = wrap.querySelector('.m-b');
    if (cfg.body instanceof Node) body.appendChild(cfg.body); else body.innerHTML = cfg.body || '';
    overlayRoot().appendChild(wrap);
    let closed = false;
    const api = {
      el: wrap, body,
      close() {
        if (closed) return; closed = true; escStack = escStack.filter((f) => f !== api.close);
        wrap.style.transition = 'opacity .2s'; wrap.style.opacity = '0'; setTimeout(() => wrap.remove(), 200);
        cfg.onClose && cfg.onClose();
      },
    };
    escStack.push(api.close);
    wrap.querySelector('.ov-bg').addEventListener('click', api.close);
    const hm = { close: api.close };
    acts.forEach((a, i) => { hm['ma-' + i] = (el) => { const r = a.onClick ? a.onClick(api, el) : null; if (r !== false && !a.keepOpen) api.close(); }; });
    V.bind(wrap, hm);
    if (cfg.onOpen) cfg.onOpen(api);
    V.anim.count(wrap);
    return api;
  }
  /** ui.modal({title, sub, body, size:'sm'|'lg'|'xl', actions:[{label, kind, icon, onClick(api)→false keeps open, keepOpen}], onOpen(api)}) */
  ui.modal = (cfg) => makeOverlay('modal', cfg);
  /** ui.drawer({title, sub, head, body, size:'wide', actions, onOpen}) */
  ui.drawer = (cfg) => makeOverlay('drawer', cfg);
  ui.confirm = (o) => new Promise((res) => {
    let done = false;
    ui.modal({ title: o.title || 'Are you sure?', sub: o.text, size: 'sm', body: o.body || '', onClose: () => { if (!done) res(false); },
      actions: [{ label: o.no || 'Cancel', kind: 'ghost', onClick: () => { done = true; res(false); } }, { label: o.yes || 'Confirm', kind: o.tone === 'danger' ? 'danger' : 'primary', onClick: () => { done = true; res(true); } }] });
  });

  /** Toasts */
  ui.toast = (text, o = {}) => {
    let host = document.querySelector('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; document.body.appendChild(host); }
    const t = document.createElement('div');
    const icon = { good: 'check', bad: 'x', warn: 'alert', ai: 'sparkles' }[o.tone] || 'info';
    t.className = 'toast ' + (o.tone || '');
    t.innerHTML = `<span class="tic">${V.icon(icon, 13)}</span><span>${o.html ? text : V.md(text)}</span>${o.action ? `<button type="button">${V.esc(o.action.label)}</button>` : ''}`;
    if (o.action) t.querySelector('button').onclick = () => { o.action.run(); kill(); };
    host.appendChild(t);
    const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
    setTimeout(kill, o.ms || 3600);
    return t;
  };
  V.toast = ui.toast;

  /** Popover menu anchored to an element. items: [{label, sub, icon, run, tone, on, sep, header}] */
  ui.menu = (anchor, items, o = {}) => {
    document.querySelectorAll('.menu').forEach((m) => m.remove());
    const m = document.createElement('div'); m.className = 'menu';
    m.innerHTML = items.map((it, i) => it.sep ? '<div class="menu-sep"></div>' : it.header ? `<div class="menu-h">${V.esc(it.header)}</div>` :
      `<button type="button" class="menu-i ${it.tone === 'danger' ? 'danger' : ''}" data-i="${i}">${it.icon ? V.icon(it.icon, 16) : ''}${it.html || ''}<span style="flex:1;min-width:0">${V.esc(it.label)}${it.sub ? `<small>${V.esc(it.sub)}</small>` : ''}</span>${it.on ? `<span class="ck">${V.icon('check', 15)}</span>` : ''}</button>`).join('');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(); const mr = m.getBoundingClientRect();
    let L = o.alignRight ? r.right - mr.width : r.left; if (L + mr.width > innerWidth - 8) L = innerWidth - mr.width - 8; if (L < 8) L = 8;
    let T = r.bottom + 6; if (T + mr.height > innerHeight - 8) T = Math.max(8, r.top - mr.height - 6);
    m.style.left = L + 'px'; m.style.top = T + 'px';
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const it = items[+b.dataset.i]; m.remove(); it.run && it.run(); });
    setTimeout(() => { const off = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }; document.addEventListener('mousedown', off); }, 0);
    return m;
  };

  /** Print a document (receipt, TC, ID card, report card) via a hidden iframe. */
  ui.print = (title, html, css = '') => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open();
    d.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${V.esc(title)}</title><style>body{font-family:"Mona Sans",Inter,system-ui,sans-serif;color:#111;margin:32px;font-size:13px}h1,h2,h3{margin:0}table{width:100%;border-collapse:collapse}td,th{padding:8px 6px;border-bottom:1px solid #ddd;text-align:left}th{color:#666;font-size:12px}.doc{box-shadow:none!important;padding:0!important}${css}</style></head><body>${html}</body></html>`);
    d.close();
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { /* ignore */ } setTimeout(() => f.remove(), 1500); }, 250);
  };

  /** Decorative QR-style code (deterministic from text). */
  ui.qr = (text, size = 96) => {
    const n = 21, c = size / n, h = V.seeded(V.hash(text)); let cells = '';
    const finder = (x, y) => `<rect x="${x * c}" y="${y * c}" width="${7 * c}" height="${7 * c}" fill="#111"/><rect x="${(x + 1) * c}" y="${(y + 1) * c}" width="${5 * c}" height="${5 * c}" fill="#fff"/><rect x="${(x + 2) * c}" y="${(y + 2) * c}" width="${3 * c}" height="${3 * c}" fill="#111"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const inF = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!inF && h.chance(0.48)) cells += `<rect x="${x * c}" y="${y * c}" width="${c}" height="${c}"/>`;
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="background:#fff;border-radius:6px"><g fill="#111">${cells}</g>${finder(0, 0)}${finder(14, 0)}${finder(0, 14)}</svg>`;
  };

  /* ---------------------------------------------------------------- table */
  /**
   * ui.table(el, cfg) — searchable, filterable, sortable, paginated table.
   * cfg: { columns:[{key,label,render(row),sort:true|fn,align:'r'|'c',w0}], rows, searchKeys:[..], search:'placeholder',
   *        filters:[{key,label,options:[..]|fn(rows),test(row,val)}], pageSize, onRow(row), actions:{name:fn(row)},
   *        selectable, bulk:[{label,icon,run(rows)}], toolbar:'html', empty:'text', initialSort:{key,dir} }
   * Row-level buttons: put data-ract="name" in cell html → cfg.actions[name](row).
   */
  ui.table = (el, cfg) => {
    const st = { q: '', f: {}, sort: cfg.initialSort || null, page: 0, sel: new Set(), rows: cfg.rows || [] };
    const ps = cfg.pageSize || 10;
    const keyOf = (r) => r.id;
    const filterOpts = (f) => (typeof f.options === 'function' ? f.options(st.rows) : f.options || [...new Set(st.rows.map((r) => r[f.key]).filter((v) => v != null && v !== ''))].sort());
    el.innerHTML = `
      ${cfg.toolbar === false ? '' : `<div class="tbar">
        ${cfg.searchKeys ? `<div class="search-box">${V.icon('search', 16)}<input class="inp" type="search" placeholder="${V.esc(cfg.search || 'Search…')}" data-t="q"></div>` : ''}
        ${(cfg.filters || []).map((f, i) => `<select class="sel" data-t="f" data-i="${i}"><option value="">${V.esc(f.label)}</option>${filterOpts(f).map((o) => `<option value="${V.esc(o.value ?? o)}">${V.esc(o.label ?? o)}</option>`).join('')}</select>`).join('')}
        <div class="bulk-slot"></div>
        <div class="right row gap-s">${cfg.toolbarRight || ''}</div>
      </div>`}
      <div class="twrap"><table class="tbl"><thead></thead><tbody></tbody></table></div>
      <div class="tfoot"></div>`;
    const thead = el.querySelector('thead'), tbody = el.querySelector('tbody'), foot = el.querySelector('.tfoot'), bulkSlot = el.querySelector('.bulk-slot');
    const filtered = () => {
      let rows = st.rows;
      if (st.q && cfg.searchKeys) { const q = st.q.toLowerCase(); rows = rows.filter((r) => cfg.searchKeys.some((k) => String(typeof k === 'function' ? k(r) : r[k] ?? '').toLowerCase().includes(q))); }
      (cfg.filters || []).forEach((f, i) => { const v = st.f[i]; if (v) rows = rows.filter((r) => (f.test ? f.test(r, v) : String(r[f.key]) === v)); });
      if (st.sort) {
        const col = cfg.columns.find((c) => c.key === st.sort.key);
        const fn = col && typeof col.sort === 'function' ? col.sort : (r) => r[st.sort.key];
        rows = V.sortBy(rows, (r) => { const v = fn(r); return typeof v === 'string' ? v.toLowerCase() : v ?? -Infinity; }, st.sort.dir);
      }
      return rows;
    };
    const drawHead = () => {
      thead.innerHTML = `<tr>${cfg.selectable ? '<th class="w0"><span class="chk" data-t="all"></span></th>' : ''}${cfg.columns.map((c) => `<th class="${c.align || ''} ${c.w0 ? 'w0' : ''} ${c.sort ? 'sortable' : ''}" ${c.sort ? `data-sort="${c.key}"` : ''}>${V.esc(c.label || '')}${st.sort && st.sort.key === c.key ? `<span class="sa">${st.sort.dir > 0 ? '▲' : '▼'}</span>` : ''}</th>`).join('')}</tr>`;
    };
    const draw = () => {
      const rows = filtered();
      const pages = Math.max(1, Math.ceil(rows.length / ps));
      if (st.page >= pages) st.page = pages - 1;
      const slice = rows.slice(st.page * ps, st.page * ps + ps);
      tbody.innerHTML = slice.length ? slice.map((r, i) => `<tr data-k="${V.esc(keyOf(r))}" class="${cfg.onRow ? 'clk' : ''} ${st.sel.has(keyOf(r)) ? 'sel' : ''}" style="animation-delay:${Math.min(i, 12) * 18}ms">${cfg.selectable ? `<td class="w0"><span class="chk ${st.sel.has(keyOf(r)) ? 'on' : ''}" data-t="one"></span></td>` : ''}${cfg.columns.map((c) => `<td class="${c.align || ''} ${c.w0 ? 'w0' : ''}">${c.render ? c.render(r) : V.esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cfg.columns.length + (cfg.selectable ? 1 : 0)}">${ui.empty(cfg.empty || 'Nothing to show', 'search')}</td></tr>`;
      const from = rows.length ? st.page * ps + 1 : 0, to = Math.min(rows.length, (st.page + 1) * ps);
      const pg = [];
      for (let i = 0; i < pages; i++) { if (i === 0 || i === pages - 1 || Math.abs(i - st.page) <= 1) pg.push(i); else if (pg[pg.length - 1] !== '…') pg.push('…'); }
      foot.innerHTML = `<span>${V.fmt.num(from)}–${V.fmt.num(to)} of ${V.fmt.num(rows.length)}${rows.length !== st.rows.length ? ` <span class="muted">(filtered from ${V.fmt.num(st.rows.length)})</span>` : ''}</span>
        <div class="pager"><button type="button" data-pg="${st.page - 1}" ${st.page === 0 ? 'disabled' : ''}>${V.icon('chevron-left', 14)}</button>${pg.map((p) => p === '…' ? '<span class="muted">…</span>' : `<button type="button" data-pg="${p}" class="${p === st.page ? 'on' : ''}">${p + 1}</button>`).join('')}<button type="button" data-pg="${st.page + 1}" ${st.page >= pages - 1 ? 'disabled' : ''}>${V.icon('chevron-right', 14)}</button></div>`;
      if (pages === 1) { const pgr = foot.querySelector('.pager'); if (pgr) pgr.remove(); }
      if (cfg.footer === false) foot.style.display = 'none';
      if (bulkSlot) {
        bulkSlot.innerHTML = st.sel.size && cfg.bulk ? `<div class="bulk">${st.sel.size} selected ${cfg.bulk.map((b, i) => `<button type="button" class="btn" data-bulk="${i}">${b.icon ? V.icon(b.icon, 13) : ''}${V.esc(b.label)}</button>`).join('')}<button type="button" class="btn" data-bulk="clear">${V.icon('x', 13)}</button></div>` : '';
      }
      const all = thead.querySelector('[data-t="all"]'); if (all) all.classList.toggle('on', slice.length > 0 && slice.every((r) => st.sel.has(keyOf(r))));
    };
    el.addEventListener('input', (e) => { if (e.target.dataset.t === 'q') { st.q = e.target.value; st.page = 0; draw(); } });
    el.addEventListener('change', (e) => { if (e.target.dataset.t === 'f') { st.f[e.target.dataset.i] = e.target.value; st.page = 0; draw(); } });
    el.addEventListener('click', (e) => {
      const t = e.target;
      const pg = t.closest('[data-pg]'); if (pg) { st.page = +pg.dataset.pg; draw(); return; }
      const so = t.closest('[data-sort]'); if (so) { const k = so.dataset.sort; st.sort = st.sort && st.sort.key === k ? { key: k, dir: -st.sort.dir } : { key: k, dir: 1 }; drawHead(); draw(); return; }
      const bk = t.closest('[data-bulk]'); if (bk) { if (bk.dataset.bulk === 'clear') st.sel.clear(); else { const rows = st.rows.filter((r) => st.sel.has(keyOf(r))); cfg.bulk[+bk.dataset.bulk].run(rows, api); } draw(); return; }
      const chkAll = t.closest('[data-t="all"]'); if (chkAll) { const rows = filtered().slice(st.page * ps, st.page * ps + ps); const on = !rows.every((r) => st.sel.has(keyOf(r))); rows.forEach((r) => (on ? st.sel.add(keyOf(r)) : st.sel.delete(keyOf(r)))); draw(); return; }
      const tr = t.closest('tr[data-k]'); if (!tr) return;
      const row = st.rows.find((r) => String(keyOf(r)) === tr.dataset.k); if (!row) return;
      if (t.closest('[data-t="one"]')) { st.sel.has(keyOf(row)) ? st.sel.delete(keyOf(row)) : st.sel.add(keyOf(row)); draw(); return; }
      const ra = t.closest('[data-ract]'); if (ra) { e.stopPropagation(); cfg.actions && cfg.actions[ra.dataset.ract] && cfg.actions[ra.dataset.ract](row, ra, api); return; }
      if (t.closest('a,button,select,input,.toggle')) return;
      cfg.onRow && cfg.onRow(row, api);
    });
    const api = {
      setRows(rows) { st.rows = rows; draw(); }, refresh() { draw(); },
      selected() { return st.rows.filter((r) => st.sel.has(keyOf(r))); }, clearSel() { st.sel.clear(); draw(); },
      setQuery(q) { st.q = q; const i = el.querySelector('[data-t="q"]'); if (i) i.value = q; st.page = 0; draw(); },
      setFilter(key, val) { const i = (cfg.filters || []).findIndex((f) => f.key === key); if (i < 0) return; st.f[i] = val; const s = el.querySelector(`select[data-i="${i}"]`); if (s) s.value = val; st.page = 0; draw(); },
    };
    drawHead(); draw();
    return api;
  };

  /* ----------------------------------------------------------------- forms */
  /**
   * ui.form({ title, sub, size, fields:[{key,label,type,options,required,placeholder,span,hint,value,aliases:[]}],
   *          values, submitLabel, voice:true|false, voiceSample:'example sentence', onSubmit(values, api)→false keeps open })
   * types: text, tel, email, number, date, time, select, textarea, checkbox, chips, section(label only)
   */
  ui.fieldHtml = (f, v) => {
    const id = 'f-' + f.key;
    const val = v ?? f.value ?? (f.type === 'chips' ? [] : '');
    const req = f.required ? ' <em>*</em>' : '';
    let ctl;
    if (f.type === 'section') return `<div class="f span2" style="margin-top:6px"><b style="font-size:13px">${V.esc(f.label)}</b></div>`;
    if (f.type === 'select') ctl = `<select class="sel" id="${id}" name="${f.key}"><option value="">${V.esc(f.placeholder || 'Select…')}</option>${(f.options || []).map((o) => { const ov = o.value ?? o, ol = o.label ?? o; return `<option value="${V.esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${V.esc(ol)}</option>`; }).join('')}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea class="txt" id="${id}" name="${f.key}" placeholder="${V.esc(f.placeholder || '')}" rows="${f.rows || 3}">${V.esc(val)}</textarea>`;
    else if (f.type === 'checkbox') ctl = `<label class="row" style="height:40px;cursor:pointer"><span class="toggle ${val ? 'on' : ''}" data-key="${f.key}"></span><span class="ink2">${V.esc(f.text || '')}</span></label>`;
    else if (f.type === 'chips') ctl = `<div class="f-chips" data-key="${f.key}">${(f.options || []).map((o) => `<button type="button" class="chip ${val.includes(o) ? 'on' : ''}" data-chip="${V.esc(o)}">${V.esc(o)}</button>`).join('')}</div>`;
    else ctl = `<input class="inp" id="${id}" name="${f.key}" type="${f.type || 'text'}" value="${V.esc(val)}" placeholder="${V.esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''}>`;
    return `<div class="f ${f.span === 2 || f.type === 'textarea' || f.type === 'chips' ? 'span2' : ''}" data-f="${f.key}"><label for="${id}">${V.esc(f.label)}${req}</label>${ctl}${f.hint ? `<span class="hint">${V.esc(f.hint)}</span>` : ''}</div>`;
  };
  ui.readForm = (root, fields) => {
    const out = {};
    fields.forEach((f) => {
      if (f.type === 'section') return;
      if (f.type === 'checkbox') out[f.key] = !!root.querySelector(`.toggle[data-key="${f.key}"].on`);
      else if (f.type === 'chips') out[f.key] = V.$$(`[data-key="${f.key}"] .chip.on`, root).map((c) => c.dataset.chip);
      else { const e = root.querySelector(`[name="${f.key}"]`); out[f.key] = e ? (f.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value.trim()) : ''; }
    });
    return out;
  };
  ui.setField = (root, f, value, flash) => {
    const wrap = root.querySelector(`[data-f="${f.key}"]`); if (!wrap) return;
    if (f.type === 'checkbox') wrap.querySelector('.toggle').classList.toggle('on', !!value);
    else if (f.type === 'chips') V.$$('.chip', wrap).forEach((c) => c.classList.toggle('on', [].concat(value).includes(c.dataset.chip)));
    else { const e = wrap.querySelector(`[name="${f.key}"]`); if (e) e.value = value; }
    if (flash) { const e = wrap.querySelector('.inp,.sel,.txt,.toggle,.f-chips'); if (e) { e.classList.remove('ai-filled'); void e.offsetWidth; e.classList.add('ai-filled'); } }
  };
  ui.form = (cfg) => {
    const fields = cfg.fields;
    const voiceOn = cfg.voice !== false;
    const body = `${voiceOn ? `<div class="voice-fill"><span class="orb md"></span><div class="t"><b>Fill this by voice</b><span class="vf-note">Speak naturally — Vidyora AI maps what you say to the right fields.${cfg.voiceSample ? ` Try: “${V.esc(cfg.voiceSample)}”` : ''}</span></div>${ui.btn('Speak', { kind: 'brand', size: 'sm', icon: 'mic', act: 'vf' })}</div>` : ''}
      <form class="fgrid" autocomplete="off" onsubmit="return false">${fields.map((f) => ui.fieldHtml(f, cfg.values && cfg.values[f.key])).join('')}</form>`;
    const api = ui.modal({
      title: cfg.title, sub: cfg.sub, size: cfg.size || (fields.length > 6 ? 'lg' : ''), body,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: cfg.submitLabel || 'Save', kind: 'primary', icon: cfg.submitIcon || 'check', keepOpen: true, onClick: (m) => submit(m) }],
      onOpen: (m) => {
        m.el.addEventListener('click', (e) => {
          const tg = e.target.closest('.toggle[data-key]'); if (tg) tg.classList.toggle('on');
          const ch = e.target.closest('[data-chip]'); if (ch) ch.classList.toggle('on');
        });
        V.bind(m.el, {
          vf: async () => {
            const text = await V.voice.capture({ title: cfg.title, hint: 'Say the details in one go', sample: cfg.voiceSample, fields });
            if (!text) return;
            const filled = V.ai.extract(text, fields);
            const keys = Object.keys(filled);
            keys.forEach((k, i) => setTimeout(() => ui.setField(m.el, fields.find((f) => f.key === k), filled[k], true), i * 120));
            const note = m.el.querySelector('.vf-note');
            if (note) note.innerHTML = `Heard: <span class="heard">“${V.esc(text)}”</span> — filled <b>${keys.length}</b> field${keys.length === 1 ? '' : 's'}.`;
            V.toast(keys.length ? `AI filled ${keys.length} field${keys.length === 1 ? '' : 's'} from your voice` : 'Could not match any fields — try naming them, e.g. “phone 98…”', { tone: keys.length ? 'ai' : 'warn' });
          },
        });
        const first = m.el.querySelector('.inp,.sel'); if (first && !cfg.noFocus) setTimeout(() => first.focus(), 60);
        cfg.onOpen && cfg.onOpen(m);
      },
    });
    function submit(m) {
      const vals = ui.readForm(m.el, fields);
      let ok = true;
      fields.forEach((f) => {
        const w = m.el.querySelector(`[data-f="${f.key}"]`); if (!w) return;
        const bad = f.required && (vals[f.key] === '' || vals[f.key] == null || (Array.isArray(vals[f.key]) && !vals[f.key].length));
        w.classList.toggle('err', bad); if (bad) ok = false;
      });
      if (!ok) { V.toast('Please fill the required fields', { tone: 'warn' }); return false; }
      const r = cfg.onSubmit ? cfg.onSubmit(vals, m) : null;
      if (r !== false) m.close();
      return false;
    }
    return api;
  };

  /* ---------------------------------------------------------------- kanban */
  /** ui.kanban(el, { columns:[{id,label}], items, colOf(item), card(item)→html, onMove(item, colId), onOpen(item) }) */
  ui.kanban = (el, cfg) => {
    const open = new Set();
    const draw = () => {
      el.innerHTML = `<div class="kb">${cfg.columns.map((c) => { const its = cfg.items.filter((i) => cfg.colOf(i) === c.id); const shown = cfg.limit && !open.has(String(c.id)) ? its.slice(0, cfg.limit) : its; return `<div class="kb-col" data-col="${c.id}"><div class="kb-h">${V.esc(c.label)} <span>${its.length}${c.sub ? ' · ' + V.esc(c.sub(its)) : ''}</span></div>${shown.map((i) => `<div class="kb-c" draggable="true" data-k="${V.esc(i.id)}">${cfg.card(i)}</div>`).join('')}${its.length > shown.length ? `<button type="button" class="kb-more" data-more="${V.esc(c.id)}">+${its.length - shown.length} more</button>` : ''}</div>`; }).join('')}</div>`;
    };
    let dragId = null;
    el.addEventListener('dragstart', (e) => { const c = e.target.closest('.kb-c'); if (!c) return; dragId = c.dataset.k; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
    el.addEventListener('dragend', (e) => { const c = e.target.closest('.kb-c'); if (c) c.classList.remove('drag'); V.$$('.kb-col', el).forEach((x) => x.classList.remove('over')); });
    el.addEventListener('dragover', (e) => { const col = e.target.closest('.kb-col'); if (!col) return; e.preventDefault(); V.$$('.kb-col', el).forEach((x) => x.classList.toggle('over', x === col)); });
    el.addEventListener('drop', (e) => { const col = e.target.closest('.kb-col'); if (!col || !dragId) return; e.preventDefault(); const it = cfg.items.find((i) => String(i.id) === dragId); if (it && cfg.colOf(it) !== col.dataset.col) { cfg.onMove(it, col.dataset.col); } dragId = null; draw(); });
    el.addEventListener('click', (e) => { const m = e.target.closest('.kb-more'); if (m) { open.add(m.dataset.more); draw(); } });
    el.addEventListener('click', (e) => { if (e.target.closest('[data-act],button')) return; const c = e.target.closest('.kb-c'); if (!c || !cfg.onOpen) return; const it = cfg.items.find((i) => String(i.id) === c.dataset.k); if (it) cfg.onOpen(it); });
    draw();
    return { redraw(items) { if (items) cfg.items = items; draw(); } };
  };

  /* ================================================================ CHARTS
     Categorical colours = validated palette (CSS vars --s1..--s8, themed).
     Every plotted chart ships hover tooltips; ≥2 series get a legend. */
  const C = (V.chart = {});
  C.color = (i) => `var(--s${(i % 8) + 1})`;
  C.seq = (t) => `var(--q${V.clamp(Math.round(t * 6) + 1, 1, 7)})`;
  /** Axis scale for a zero-based value axis: the tightest [max, ticks] whose step is a round number
   *  (0/10/20/30, never 0/8/15/23/30). Tries 4, 5 and 3 ticks unless a tick count is forced. */
  const niceScale = (m, force) => {
    let best = null;
    (force ? [force] : [4, 5, 3]).forEach((t) => {
      const raw = (m > 0 ? m : 1) / t; const p = Math.pow(10, Math.floor(Math.log10(raw)));
      const steps = (force ? [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] : [1, 2, 2.5, 5, 10]).map((k) => +(k * p).toPrecision(12)).filter((st) => m < t || Number.isInteger(st) || st > 10);
      const step = steps.find((st) => st * t >= m - 1e-9) || 10 * p; const max = +(step * t).toPrecision(12);
      if (!best || max < best[0] - 1e-9) best = [max, t];
    });
    return best;
  };
  const niceMax = (m, t) => niceScale(m, t)[0];
  const legend = (series) => (series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || C.color(i)}"></i>${V.esc(s.name)}</span>`).join('')}</div>` : '');
  const tipRows = (title, rows, fmt) => `<div class="tt">${V.esc(title)}</div>${rows.map((r) => `<div class="tr"><span><i style="background:${r.color}"></i>${V.esc(r.name)}</span><b>${fmt(r.value)}</b></div>`).join('')}`;
  const widthOf = (el, fb = 600) => Math.max(200, el.clientWidth || (el.parentElement && el.parentElement.clientWidth) || fb);
  const roundTop = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); if (h <= 0) return ''; return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

  function observe(el, drawFn) {
    el.classList.add('chart');
    drawFn();
    if (!window.ResizeObserver) return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(V.debounce(() => { if (!el.isConnected) { ro.disconnect(); return; } if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; drawFn(true); } }, 120));
    ro.observe(el);
  }

  /** Vertical bars. cfg: { labels, series:[{name, values, color}], height, fmt, stacked, max, yTicks } */
  C.bar = (el, cfg) => {
    const fmt = V.fmtBy(cfg.fmt || 'num');
    observe(el, (re) => {
      const series = cfg.series, n = cfg.labels.length, H = cfg.height || 220, W = widthOf(el);
      const padL = 44, padR = 8, padT = 8, padB = 26, iw = W - padL - padR, ih = H - padT - padB;
      const totals = cfg.labels.map((_, i) => (cfg.stacked ? V.sum(series, (s) => s.values[i] || 0) : Math.max(...series.map((s) => s.values[i] || 0))));
      const sc = cfg.max ? [cfg.max, cfg.yTicks || 4] : niceScale(Math.max(...totals, 0) * 1.05, cfg.yTicks); const max = sc[0], ticks = sc[1];
      const band = iw / n, gw = Math.min(band * 0.62, cfg.stacked || series.length === 1 ? 34 : 48);
      const bw = cfg.stacked ? gw : (gw - (series.length - 1) * 2) / series.length;
      let g = '';
      for (let t = 0; t <= ticks; t++) { const y = padT + ih - (ih * t) / ticks; g += `<line class="${t === 0 ? 'bl' : 'gl'}" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/><text class="ax" x="${padL - 8}" y="${y + 4}" text-anchor="end">${fmt((max * t) / ticks)}</text>`; }
      const every = Math.ceil(n / Math.floor(iw / 46));
      let bars = '', hits = '';
      cfg.labels.forEach((lab, i) => {
        const x0 = padL + band * i + (band - gw) / 2;
        if (i % every === 0) g += `<text class="ax" x="${padL + band * i + band / 2}" y="${H - 6}" text-anchor="middle">${V.esc(lab)}</text>`;
        let acc = 0;
        series.forEach((s, si) => {
          const v = s.values[i] || 0; const h = (v / max) * ih;
          const col = (s.colors && s.colors[i]) || s.color || C.color(si);
          if (cfg.stacked) { const y = padT + ih - acc - h; const isTop = si === series.length - 1 || series.slice(si + 1).every((q) => !(q.values[i] > 0)); bars += isTop ? `<path class="bar" d="${roundTop(x0, y, bw, h, 4)}" fill="${col}" style="animation-delay:${re ? 0 : i * 25}ms"/>` : `<rect class="bar" x="${x0}" y="${y + 1}" width="${bw}" height="${Math.max(0, h - 2)}" fill="${col}" style="animation-delay:${re ? 0 : i * 25}ms"/>`; acc += h; }
          else { const x = x0 + si * (bw + 2); bars += `<path class="bar" d="${roundTop(x, padT + ih - h, bw, h, 4)}" fill="${col}" style="animation-delay:${re ? 0 : i * 25}ms"/>`; }
        });
        hits += `<rect class="hit" fill="transparent" data-i="${i}" x="${padL + band * i}" y="${padT}" width="${band}" height="${ih}"/>`;
      });
      el.innerHTML = `${legend(series)}<svg width="${W}" height="${H}">${g}${bars}${hits}</svg>`;
      el.querySelector('svg').addEventListener('mousemove', (e) => {
        const h = e.target.closest('.hit'); if (!h) return V.tip.hide();
        const i = +h.dataset.i;
        V.tip.show(tipRows(cfg.labels[i], series.map((s, si) => ({ name: s.name, value: s.values[i] || 0, color: (s.colors && s.colors[i]) || s.color || C.color(si) })), fmt), e.clientX, e.clientY);
      });
      el.querySelector('svg').addEventListener('mouseleave', () => V.tip.hide());
    });
  };

  /** Line / area. cfg: { labels, series:[{name, values, color}], height, fmt, area, min, max } */
  C.line = (el, cfg) => {
    const fmt = V.fmtBy(cfg.fmt || 'num');
    observe(el, () => {
      const series = cfg.series, n = cfg.labels.length, H = cfg.height || 220, W = widthOf(el);
      const padL = 46, padR = 12, padT = 10, padB = 26, iw = W - padL - padR, ih = H - padT - padB;
      const all = series.flatMap((s) => s.values.filter((v) => v != null));
      let lo = cfg.min != null ? cfg.min : Math.min(0, ...all); const sc = niceScale(Math.max(...all) * 1.05, lo === 0 && !cfg.tight ? 0 : 4); let hi = cfg.max != null ? cfg.max : sc[0];
      if (cfg.min == null && cfg.tight) { const mn = Math.min(...all); lo = Math.floor(mn - (hi - mn) * 0.3); }
      const X = (i) => padL + (n === 1 ? iw / 2 : (iw * i) / (n - 1)), Y = (v) => padT + ih - ((v - lo) / (hi - lo || 1)) * ih;
      let g = ''; const ticks = cfg.max == null && lo === 0 && !cfg.tight ? sc[1] : 4;
      for (let t = 0; t <= ticks; t++) { const v = lo + ((hi - lo) * t) / ticks; const y = Y(v); g += `<line class="${t === 0 ? 'bl' : 'gl'}" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/><text class="ax" x="${padL - 8}" y="${y + 4}" text-anchor="end">${fmt(v)}</text>`; }
      const every = Math.ceil(n / Math.floor(iw / 52));
      cfg.labels.forEach((l, i) => { if (i === n - 1 || (i % every === 0 && n - 1 - i >= Math.max(1, every * 0.6))) g += `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${V.esc(l)}</text>`; });
      const gid = 'lg' + Math.random().toString(36).slice(2, 7);
      let paths = '', defs = '';
      series.forEach((s, si) => {
        const col = s.color || C.color(si);
        const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean);
        const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
        if ((cfg.area || series.length === 1) && cfg.area !== false) {
          defs += `<linearGradient id="${gid}${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`;
          paths += `<path class="area" d="${d}L${pts[pts.length - 1][0]},${padT + ih}L${pts[0][0]},${padT + ih}Z" fill="url(#${gid}${si})"/>`;
        }
        paths += `<path class="ln" pathLength="1" d="${d}" stroke="${col}" style="animation-delay:${si * 120}ms"/>`;
        const last = pts[pts.length - 1]; if (last) paths += `<circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${col}" stroke="var(--panel)" stroke-width="2"/>`;
      });
      const marks = series.map((s, si) => `<circle class="mk" data-s="${si}" r="4.5" fill="${s.color || C.color(si)}" stroke="var(--panel)" stroke-width="2"/>`).join('');
      el.innerHTML = `${legend(series)}<svg width="${W}" height="${H}"><defs>${defs}</defs>${g}${paths}<line class="xh" y1="${padT}" y2="${padT + ih}"/>${marks}<rect class="hit" x="${padL}" y="${padT}" width="${iw}" height="${ih}"/></svg>`;
      const svg = el.querySelector('svg'), xh = svg.querySelector('.xh'), mks = V.$$('.mk', svg);
      svg.addEventListener('mousemove', (e) => {
        const r = svg.getBoundingClientRect(); const x = e.clientX - r.left;
        const i = V.clamp(Math.round(((x - padL) / iw) * (n - 1)), 0, n - 1);
        xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.style.opacity = 1;
        mks.forEach((m) => { const v = series[+m.dataset.s].values[i]; if (v == null) { m.style.opacity = 0; return; } m.setAttribute('cx', X(i)); m.setAttribute('cy', Y(v)); m.style.opacity = 1; });
        V.tip.show(tipRows(cfg.labels[i], series.map((s, si) => ({ name: s.name, value: s.values[i], color: s.color || C.color(si) })).filter((x2) => x2.value != null), fmt), e.clientX, e.clientY);
      });
      svg.addEventListener('mouseleave', () => { xh.style.opacity = 0; mks.forEach((m) => (m.style.opacity = 0)); V.tip.hide(); });
    });
  };

  /** Donut with legend. cfg: { items:[{label, value, color}], size, thickness, center:{value,label}, fmt, legend } */
  C.donut = (el, cfg) => {
    const fmt = V.fmtBy(cfg.fmt || 'num');
    const S = cfg.size || 168, T = cfg.thickness || 20, R = S / 2 - 2, r = R - T, cx = S / 2;
    const tot = V.sum(cfg.items, (i) => i.value) || 1;
    let a0 = -Math.PI / 2, arcs = '';
    const gap = cfg.items.length > 1 ? 0.025 : 0;
    cfg.items.forEach((it, i) => {
      const frac = it.value / tot; if (frac <= 0) return;
      const a1 = a0 + frac * Math.PI * 2; const s = a0 + gap / 2, e = Math.max(s + 0.001, a1 - gap / 2);
      const large = e - s > Math.PI ? 1 : 0; const col = it.color || C.color(i);
      const p = (ang, rad) => [cx + rad * Math.cos(ang), cx + rad * Math.sin(ang)];
      const [x1, y1] = p(s, R), [x2, y2] = p(e, R), [x3, y3] = p(e, r), [x4, y4] = p(s, r);
      arcs += `<path class="arc" data-i="${i}" d="M${x1},${y1}A${R},${R} 0 ${large} 1 ${x2},${y2}L${x3},${y3}A${r},${r} 0 ${large} 0 ${x4},${y4}Z" fill="${col}" style="animation-delay:${i * 80}ms"/>`;
      a0 = a1;
    });
    const center = cfg.center ? `<text x="${cx}" y="${cx - 2}" text-anchor="middle" style="font-size:${S > 150 ? 24 : 18}px;font-weight:640;fill:var(--ink);font-family:var(--font)">${V.esc(cfg.center.value)}</text><text x="${cx}" y="${cx + 17}" text-anchor="middle" class="ax">${V.esc(cfg.center.label || '')}</text>` : '';
    el.innerHTML = `<div class="donut-wrap"><svg width="${S}" height="${S}" style="flex:none">${arcs}${center}</svg>${cfg.legend === false ? '' : `<div class="donut-leg">${cfg.items.map((it, i) => `<div class="r"><i style="background:${it.color || C.color(i)}"></i><span>${V.esc(it.label)}</span><b>${fmt(it.value)}</b><em>${Math.round((it.value / tot) * 100)}%</em></div>`).join('')}</div>`}</div>`;
    const svg = el.querySelector('svg');
    svg.addEventListener('mousemove', (e) => { const a = e.target.closest('.arc'); V.$$('.arc', svg).forEach((x) => (x.style.opacity = a && x !== a ? 0.35 : 1)); if (!a) return V.tip.hide(); const it = cfg.items[+a.dataset.i]; V.tip.show(tipRows(it.label, [{ name: `${Math.round((it.value / tot) * 100)}% of total`, value: it.value, color: it.color || C.color(+a.dataset.i) }], fmt), e.clientX, e.clientY); });
    svg.addEventListener('mouseleave', () => { V.$$('.arc', svg).forEach((x) => (x.style.opacity = 1)); V.tip.hide(); });
  };

  /** Sparkline svg string. */
  C.spark = (vals, o = {}) => {
    if (!vals || vals.length < 2) return '';
    const w = o.w || 84, h = o.h || 26, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * (w - 4) + 2, h - 3 - ((v - mn) / rg) * (h - 6)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
    const col = o.color || 'var(--s1)';
    return `<svg width="${w}" height="${h}" style="flex:none;overflow:visible"><path d="${d}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.6" fill="${col}"/></svg>`;
  };

  /** Progress ring svg string. */
  C.ring = (frac, o = {}) => {
    const s = o.size || 56, st = o.stroke || 6, r = (s - st) / 2, c = 2 * Math.PI * r, f = V.clamp(frac, 0, 1);
    const col = o.color || (f >= 0.9 ? 'var(--good)' : f >= 0.75 ? 'var(--s4)' : 'var(--bad)');
    return `<svg width="${s}" height="${s}" style="flex:none;transform:rotate(-90deg)"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="var(--panel-3)" stroke-width="${st}"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${st}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" style="transition:stroke-dashoffset 1s var(--ease-out)"/>${o.label != null ? `<text x="${s / 2}" y="${s / 2 + 4}" text-anchor="middle" transform="rotate(90 ${s / 2} ${s / 2})" style="font-size:${o.fs || 12}px;font-weight:640;fill:var(--ink);font-family:var(--font)">${V.esc(o.label)}</text>` : ''}</svg>`;
  };

  /** Horizontal bars (HTML). cfg: { items:[{label, sub, value, color, display}], fmt, max } */
  C.hbar = (el, cfg) => {
    const fmt = V.fmtBy(cfg.fmt || 'num'); const max = cfg.max || Math.max(...cfg.items.map((i) => i.value), 1);
    el.innerHTML = `<div class="hbars">${cfg.items.map((it, i) => `<div class="hb" data-tip="${V.esc(it.label + ': ' + (it.display || fmt(it.value)))}"><div class="l">${V.esc(it.label)}${it.sub ? `<small>${V.esc(it.sub)}</small>` : ''}</div><div class="tr"><i style="width:${(it.value / max) * 100}%;background:${it.color || 'var(--s1)'};animation-delay:${i * 60}ms"></i></div><div class="v">${it.display || fmt(it.value)}</div></div>`).join('')}</div>`;
  };

  /** Heat grid. cfg: { rows:[labels], cols:[labels], value(ri,ci)→number|null, max, fmt, colLabelEvery } */
  C.heat = (el, cfg) => {
    const fmt = V.fmtBy(cfg.fmt || 'num'); const max = cfg.max || 1, min = cfg.min || 0;
    const every = cfg.colLabelEvery || 1;
    let h = `<div class="heat" style="grid-template-columns:minmax(64px,auto) repeat(${cfg.cols.length},minmax(10px,1fr))"><span></span>${cfg.cols.map((c, i) => `<span class="hl" style="justify-content:center;font-size:10px">${i % every === 0 ? V.esc(c) : ''}</span>`).join('')}`;
    cfg.rows.forEach((r, ri) => {
      h += `<span class="hl">${V.esc(r)}</span>`;
      cfg.cols.forEach((c, ci) => { const v = cfg.value(ri, ci); h += v == null ? `<span class="hc" style="background:var(--panel-2)"></span>` : `<span class="hc" style="background:${C.seq((v - min) / (max - min || 1))}" data-tip="${V.esc(`${r} · ${c}: ${fmt(v)}`)}"></span>`; });
    });
    el.innerHTML = h + '</div>';
  };

  /** Radar. cfg: { axes:[labels], series:[{name, values}], max, size } */
  C.radar = (el, cfg) => {
    const n = cfg.axes.length, max = cfg.max || 100;
    observe(el, () => {
      // Size to the container: the radius is the largest that still leaves room for the longest side label.
      const W = widthOf(el, (cfg.size || 260) + 150); const lw = Math.max(...cfg.axes.map((a) => String(a).length)) * 6.6;
      const R = Math.max(48, Math.min((cfg.size || 260) / 2 - 24, W / 2 - 18 - lw));
      const cx = W / 2, cy = R + 26, H = 2 * R + 52;
      const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R * (v / max), cy + Math.sin(a) * R * (v / max)]; };
      let g = '';
      [0.25, 0.5, 0.75, 1].forEach((f) => { g += `<polygon points="${cfg.axes.map((_, i) => pt(i, max * f).join(',')).join(' ')}" fill="none" class="gl"/>`; });
      cfg.axes.forEach((a, i) => { const [x, y] = pt(i, max); const [lx, ly] = pt(i, max * (R + 12) / R); const side = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end'; g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="gl"/><text class="ax" x="${lx}" y="${ly + (ly < cy - R * 0.5 ? -2 : ly > cy + R * 0.5 ? 10 : 4)}" text-anchor="${side}">${V.esc(a)}</text>`; });
      const polys = cfg.series.map((s, si) => { const col = s.color || C.color(si); return `<polygon points="${s.values.map((v, i) => pt(i, v).join(',')).join(' ')}" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="2" stroke-linejoin="round" style="animation:fadeIn .8s ${si * 150}ms both"/>${s.values.map((v, i) => { const [x, y] = pt(i, v); return `<circle cx="${x}" cy="${y}" r="4" fill="${col}" stroke="var(--panel)" stroke-width="2" data-tip="${V.esc(`${s.name} · ${cfg.axes[i]}: ${Math.round(v)}`)}"/>`; }).join('')}`; }).join('');
      el.innerHTML = `${legend(cfg.series)}<svg width="${W}" height="${H}" style="display:block">${g}${polys}</svg>`;
    });
  };
})();

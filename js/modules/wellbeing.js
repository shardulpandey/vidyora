/* Student wellbeing — AI early-warning system, confidential counselling, behaviour & house points,
   inclusion (SEN / IEP), safeguarding (restricted) and the weekly pulse check-in.
   Exposes V.openRisk(id), V.scheduleCounselling(opts), V.recordBehaviour(opts) and V.care — a small
   shared kit (role masking, student resolver, voice-form helper, automations panel) that health.js
   and hostel.js (loaded after this file) build on. */
(function () {
  'use strict';
  const V = window.V;

  /* ================================================================== V.care — shared kit */
  const care = (V.care = V.care || {});
  care.PRIV = { counsel: ['principal'], safeguard: ['principal'], health: ['principal', 'warden'], sen: ['principal'] };
  care.can = (kind) => (care.PRIV[kind] || ['principal']).includes(V.role().id);
  care.lock = (label, tip) => `<span class="care-lock" data-tip="${V.esc(tip || 'Visible only to the principal and the assigned counsellor')}">${V.icon('lock', 12)}${V.esc(label || 'Restricted')}</span>`;
  care.cls = (s) => V.fmt.cls(s.grade, s.section);
  care.campus = (sid) => (V.isGroup() && sid && V.schoolOf(sid) ? ' · ' + V.schoolOf(sid).short : '');
  care.mask = (s, sub) => `<div class="who"><span class="av care-av" style="--sz:32px">${V.icon('lock', 14)}</span><div style="min-width:0"><b>Student ${V.esc(V.initials(s.name).split('').join('.'))}.</b><small>${V.esc(sub || care.cls(s))} · identity protected</small></div></div>`;
  care.weekStart = () => V.addDays(V.today, -((V.today.getDay() + 6) % 7));
  care.workday = (d) => (d.getDay() === 0 ? V.addDays(d, 1) : d);
  care.chip = (label, tone, icon) => `<span class="care-chip ${tone || ''}">${icon ? V.icon(icon, 11) : ''}${V.esc(label)}</span>`;
  care.note = (html, icon, right) => `<div class="care-note">${V.icon(icon || 'lock', 18)}<div class="grow">${html}</div>${right || ''}</div>`;
  /** Read another module's collection without creating it (seed order safety). */
  care.peek = (n) => V.state.db[n] || [];
  /** Nice y-axis for V.chart.bar: round max + whole-number ticks (≤ 6) */
  care.axis = (peak) => { const p = Math.max(1, peak * 1.06); const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((x) => Math.ceil(p / x) <= 5) || 10000; const max = Math.ceil(p / step) * step; return { max, yTicks: max / step }; };
  care.shimmer = '<div class="shimmer" style="width:92%"></div><div class="shimmer mt-s" style="width:78%"></div><div class="shimmer mt-s" style="width:60%"></div>';

  const STOP = new Set('came come with for to the and is has had have given give class section student students session schedule book of in at by from on mr mrs ms dr sir madam maam ji please today tomorrow yesterday merit demerit points point new iep plan visit outpass top up rupees rs absent present except all room bed house shift move counselling counsellor parent meeting fever headache rest home sent'.split(' '));
  /** Resolve a spoken/typed "Riya 5A" / "Kabir Mehta" to students (best first). */
  care.resolve = (text, pool) => {
    const t = V.ai.norm(text || '');
    if (!t) return [];
    pool = pool || V.db.scope('students', (s) => s.status === 'Active');
    const c = V.ai.parseClass(t);
    const list = c ? pool.filter((s) => s.grade === c.grade && (!c.section || s.section === c.section)) : pool;
    const rest = c ? (' ' + t + ' ').replace(' ' + c.raw.trim() + ' ', ' ') : t;
    const toks = rest.split(' ').filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
    if (!toks.length) return [];
    const out = [];
    list.forEach((s) => {
      const nm = s.name.toLowerCase().replace(/[^a-z ]/g, '').split(' ');
      let sc = 0; toks.forEach((w) => { if (nm[0] === w) sc += 2; else if (nm.slice(1).includes(w)) sc += 1.2; });
      if (sc >= 2 || (sc > 1 && c && c.section)) out.push([s, sc]);
    });
    return out.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  };

  /** V.ui.form + a smarter "Fill by voice": core extraction, then a module parser for unlabelled speech. */
  care.form = (cfg, parse) => V.ui.form(Object.assign({}, cfg, {
    onOpen: (m) => {
      if (parse) {
        V.bind(m.el, {
          vf: async () => {
            const text = await V.voice.capture({ title: cfg.title, hint: 'Say the details in one go', sample: cfg.voiceSample, fields: cfg.fields });
            if (!text) return;
            let base = {}; try { base = V.ai.extract(text, cfg.fields) || {}; } catch (e) { base = {}; }
            let extra = {}; try { extra = parse(text, base) || {}; } catch (e) { console.error(e); }
            Object.keys(extra).forEach((k) => { if (extra[k] != null && extra[k] !== '') base[k] = extra[k]; });
            const keys = Object.keys(base).filter((k) => base[k] != null && base[k] !== '' && cfg.fields.some((f) => f.key === k && f.type !== 'section'));
            keys.forEach((k, i) => setTimeout(() => V.ui.setField(m.el, cfg.fields.find((f) => f.key === k), base[k], true), i * 110));
            const note = m.el.querySelector('.vf-note');
            if (note) note.innerHTML = `Heard: <span class="heard">“${V.esc(text)}”</span> — filled <b>${keys.length}</b> field${keys.length === 1 ? '' : 's'}.`;
            V.toast(keys.length ? `AI filled ${keys.length} field${keys.length === 1 ? '' : 's'} from your voice` : 'Could not match any fields — try naming them, e.g. “class 6B”', { tone: keys.length ? 'ai' : 'warn' });
          },
        });
      }
      if (cfg.onOpen) cfg.onOpen(m);
    },
  }));

  /** Automations panel: rules [{id, name, rule, icon, ago (min), last, run()→effect string, refresh}] */
  care.autos = (el, mod, rules) => {
    const st = V.kv('careAuto', {});
    const draw = () => {
      el.innerHTML = `<div class="list">${rules.map((r) => { const s = st[r.id] || {}; const on = s.on !== false; return `<div class="li care-auto ${on ? '' : 'off'}"><span class="ico ai">${V.icon(r.icon || 'workflow', 16)}</span><div class="t"><b>${V.esc(r.name)}</b><small>${V.esc(r.rule)}</small><small class="care-auto-l">${on ? `Last run ${V.fmt.rel(s.at || Date.now() - (r.ago || 60) * 60e3)} · ${V.esc(s.effect || r.last)}` : 'Paused — runs only when triggered manually'}</small></div><div class="row gap-s">${V.ui.toggle(on, 'care-auto-t', r.id)}${V.ui.btn('Run now', { kind: 'soft', size: 'xs', icon: 'play', act: 'care-auto-r', id: r.id })}</div></div>`; }).join('')}</div>`;
    };
    draw();
    V.bind(el, {
      'care-auto-t': (b) => { const r = rules.find((x) => x.id === b.dataset.id); if (!r) return; const s = (st[r.id] = st[r.id] || {}); s.on = s.on === false; V.save(); V.log(`${s.on ? 'Resumed' : 'Paused'} automation “${r.name}”`, { module: mod }); V.toast(`${s.on ? 'Resumed' : 'Paused'} **${r.name}**`, { tone: s.on ? 'good' : 'warn' }); draw(); },
      'care-auto-r': async (b) => {
        const r = rules.find((x) => x.id === b.dataset.id); if (!r) return;
        b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Running…</span>`;
        await V.ai.think(500, 900);
        let eff; try { eff = await r.run(); } catch (e) { console.error(e); eff = 'run failed — logged for IT'; }
        st[r.id] = Object.assign(st[r.id] || {}, { at: Date.now(), effect: eff });
        V.save(); V.log(`Automation “${r.name}” run manually — ${eff}`, { module: mod });
        V.toast(`**${r.name}** — ${eff}`, { tone: 'ai' });
        if (r.refresh) V.refresh(); else draw();
      },
    });
  };

  V.css('care', `
    .care-lock{display:inline-flex;align-items:center;gap:5px;height:23px;padding:0 9px;border-radius:20px;background:var(--panel-3);color:var(--ink-3);font-size:12px;font-weight:540;white-space:nowrap}
    .care-av{background:var(--panel-3)!important;color:var(--ink-3)!important}
    .care-note{display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:var(--r-lg);background:var(--panel);box-shadow:var(--shadow-1);font-size:13px;color:var(--ink-2);margin-bottom:16px}
    .care-note>.ic{color:var(--ink-3)} .care-note b{color:var(--ink);font-weight:600}
    .care-chips{display:flex;flex-wrap:wrap;gap:4px;max-width:340px}
    .care-chip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:7px;font-size:11.5px;font-weight:560;background:var(--panel-3);color:var(--ink-2);white-space:nowrap}
    .care-chip.bad{background:var(--bad-soft);color:var(--bad)} .care-chip.warn{background:var(--warn-soft);color:var(--warn)} .care-chip.info{background:var(--info-soft);color:var(--info)} .care-chip.good{background:var(--good-soft);color:var(--good)} .care-chip.brand{background:var(--brand-soft);color:var(--brand-ink)}
    .care-auto.off .t{opacity:.5}
    .care-auto .care-auto-l{margin-top:2px}
    .care-box{background:var(--panel-2);border-radius:14px;padding:14px 16px;font-size:13.5px;line-height:1.6;color:var(--ink-2);min-height:64px}
    .care-box b{color:var(--ink);font-weight:600}
    .care-h{font-size:13px;font-weight:620;margin:22px 0 10px;display:flex;align-items:center;gap:8px}
    .care-h:first-child{margin-top:0}
    .donut-wrap text.ax{font-size:11px;fill:var(--ink-3);font-family:var(--font)} /* donut centre label is only styled inside .chart */
    .care-steps{margin:0;padding:0 0 0 18px;font-size:13.5px;line-height:1.6;color:var(--ink-2)}
    .care-steps li{margin-bottom:7px} .care-steps b{color:var(--ink);font-weight:600}
    .care-empty{padding:72px 24px 64px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px}
    .care-empty>.ic{color:var(--ink-3)}
    .care-empty h3{font-size:26px;font-weight:300;letter-spacing:-.025em} .care-empty h3 b{font-weight:640}
    .care-empty p{color:var(--ink-3);max-width:540px;font-size:14px}
    .care-stats{display:flex;gap:40px;margin:8px 0 6px}
    .care-stats div{text-align:center} .care-stats b{display:block;font-size:24px;font-weight:620;letter-spacing:-.02em;font-variant-numeric:tabular-nums} .care-stats small{color:var(--ink-3);font-size:12px}
    .care-mini{font-size:12px;color:var(--ink-3)}
    .care-heat .heat .hc{aspect-ratio:auto;height:28px}
    .wb-rank{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:12.5px;font-weight:640;flex:none}
    .care-li{padding:9px 4px!important}
    .wb-band{display:flex;height:10px;border-radius:6px;overflow:hidden;gap:2px;margin:6px 0 4px}
    .wb-band i{display:block;height:100%}
    .wb-qr{display:flex;gap:18px;align-items:center}
    .wb-qr svg{flex:none;box-shadow:0 0 0 1px var(--line)}
    .wb-goal{display:grid;grid-template-columns:1fr 120px auto;gap:12px;align-items:center;padding:8px 0;font-size:13px}
    .wb-goal+.wb-goal{border-top:1px solid var(--line)}
  `);

  /* ================================================================== constants */
  const TOPICS = ['General check-in', 'Exam anxiety', 'Academic stress', 'Peer relationships', 'Family changes', 'Self-esteem', 'Screen time & sleep', 'Adjustment (new boarder)', 'Grief & loss', 'Career guidance', 'Anger & frustration'];
  const NOTES = {
    'General check-in': 'A relaxed check-in. Says things are mostly fine; a little tired after sports week. No follow-up needed beyond the usual.',
    'Exam anxiety': 'Talked through pre-board worries and practised box breathing. Agreed a realistic revision timetable with two rest evenings. Feels lighter; will check in after the Physics paper.',
    'Academic stress': 'Feeling behind in Mathematics and anxious about marks. Linked to the zero-period support group; we will review together in two weeks.',
    'Peer relationships': 'Shared that lunch breaks have felt lonely since the seating change. Explored two friendship options; class teacher to arrange group work discreetly.',
    'Family changes': 'Talked about changes at home. Coping well and wants some space; a parent call was offered, not pressed.',
    'Self-esteem': 'Confidence dipped after the debate try-outs. Built a strengths list together; encouraged to join the house quiz team.',
    'Screen time & sleep': 'Late-night gaming has cut sleep to about five hours. Agreed a phone-free hour before bed, with parent support.',
    'Adjustment (new boarder)': 'Missing home in the evenings, settling in otherwise. Paired with a house buddy; warden will include in the Sunday trek.',
    'Grief & loss': 'Lost a grandparent last month. A gentle session; would like to talk again next week. Teachers asked to be flexible with deadlines.',
    'Career guidance': 'Torn between Science (PCM) and Commerce. Shared the aptitude-test link; parents to join the next session.',
    'Anger & frustration': 'Two flare-ups this week in games period. Worked on a pause-and-breathe plan; PE teacher is in the loop.',
  };
  const REFS = ['Self-referral', 'Class teacher', 'Parent', 'Early-warning model', 'Warden', 'Pulse check-in'];
  const MODES = ['In person', 'Parent call', 'Group circle', 'Video'];
  const STATUS_TONE = { Unassigned: 'neutral', Assigned: 'info', 'Plan active': 'brand', 'Parent meeting': 'warn', Improving: 'good', Closed: 'neutral' };
  const MERIT_CATS = ['Kindness', 'Leadership', 'Academic effort', 'Sports & games', 'Community service', 'Creativity'];
  const DEMERIT_CATS = ['Late to class', 'Uniform', 'Homework not done', 'Disruption in class', 'Mobile phone', 'Unkind words'];
  const HOUSE_COL = { Agni: 'var(--s8)', Prithvi: 'var(--s6)', Vayu: 'var(--s4)', Jal: 'var(--s1)' };
  const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const NEEDS = {
    'Dyslexia (SLD)': { acc: ['Extra time (20 min/hr)', 'Reader in exams', 'Third-language exemption', 'Oral assessment option'], goals: ['Read a grade-level passage at 80 wpm with 90% accuracy', 'Plan written answers with a graphic organiser', 'Spell 40 high-frequency words correctly'] },
    ADHD: { acc: ['Front-row seating', 'Movement breaks', 'Chunked worksheets', 'Extra time (20 min/hr)'], goals: ['Complete a 15-minute task with one prompt', 'Use the homework planner 4 days out of 5', 'Ask for a movement break appropriately'] },
    'Autism (Level 1)': { acc: ['Visual timetable', 'Quiet room access', 'Advance notice of changes', 'Separate exam room'], goals: ['Join a structured group activity twice a week', 'Manage transitions with the visual timetable', 'Start a conversation with a peer at lunch'] },
    'Dyscalculia (SLD)': { acc: ['Calculator allowed', 'Formula sheet', 'Extra time (20 min/hr)'], goals: ['Recall number facts to 100 with 85% accuracy', 'Solve two-step word problems with a bar model', 'Use a calculator to check working'] },
    'Hearing impairment': { acc: ['FM system', 'Front-row seating', 'Written instructions', 'Captioned videos'], goals: ['Use the FM system in every class', 'Confirm instructions with a peer buddy', 'Weekly speech-reading practice'] },
    'Low vision': { acc: ['Large print (18 pt)', 'Enlarged question paper', 'Extra time (20 min/hr)', 'Magnifier'], goals: ['Use the magnifier app independently', 'Move safely around the new science lab', 'Read board notes from a shared screen'] },
    'Speech & language delay': { acc: ['Extra response time', 'Visual supports', 'Alternative to oral presentation'], goals: ['Use 5–6 word sentences in class discussion', 'Follow two-step instructions', 'Attend weekly speech therapy'] },
  };
  const ALL_ACC = [...new Set(Object.values(NEEDS).flatMap((n) => n.acc))];
  const CASE_T = [['Bullying — verbal', 'Anti-Bullying Committee', 'Medium'], ['Bullying — online', 'Anti-Bullying Committee', 'Medium'], ['Exclusion / isolation', 'Anti-Bullying Committee', 'Low'], ['Peer conflict', 'Anti-Bullying Committee', 'Low'], ['Child protection concern', 'Child Protection Committee', 'High'], ['Online safety concern', 'Child Protection Committee', 'Medium']];
  const CHANNELS = ['Anonymous QR / app', 'Class teacher', 'Parent', 'Student self-report', 'Counsellor', 'Warden'];
  const STAGES = ['New', 'Under review', 'Action plan', 'Closed'];
  const SEV_TONE = { High: 'bad', Medium: 'warn', Low: 'neutral' };
  const PULSE_DROPS = { 'dwk|7|A': 0.78, 'ggn|10|C': 0.7, 'ddn|9|B': 0.86, 'nda|6|B': 0.62, 'lko|3|A': 0.55 };
  const PULSE_THEMES = ['Comments mention homework piling up before the unit tests', 'Several mention a falling-out after the class trip', 'Comments mention the new seating plan', 'Several mention feeling tired after sports week'];

  /* ================================================================== seed */
  const counsellorsOf = (sid) => V.db.where('staff', (x) => x.schoolId === sid && x.role === 'Counsellor');
  function seed() {
    if (!V.db.has('counselSessions')) seedCounsel();
    if (!V.db.has('ewsCases')) seedCases();
    if (!V.db.has('behaviourLog')) seedBehaviour();
    if (!V.db.has('iepPlans')) seedIep();
    if (!V.db.has('safeguardCases')) seedSafe();
  }
  function seedCounsel() {
    const r = V.seeded(31071); const out = [];
    V.schools().forEach((sc) => {
      const cs = counsellorsOf(sc.id); if (!cs.length) return;
      const st = V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active' && V.gradeIndex(x.grade) >= 4);
      const risky = V.sortBy(st.filter((x) => x.risk >= 45), (x) => -x.risk).slice(0, 30);
      [...r.sample(risky, 9), ...r.sample(st, 6)].forEach((s, i) => {
        const dOff = i < 3 ? 0 : r.int(-21, 6);
        const date = care.workday(V.addDays(V.today, dOff));
        const off = V.daysBetween(V.today, date);
        const topic = s.boarder && r.chance(0.4) ? 'Adjustment (new boarder)' : V.gradeIndex(s.grade) >= 13 && r.chance(0.5) ? r.pick(['Exam anxiety', 'Career guidance']) : r.pick(TOPICS.slice(1).filter((t) => t !== 'Adjustment (new boarder)'));
        const time = i < 3 ? ['09:25', '11:20', '13:30'][i] : r.pick(['08:40', '09:25', '10:10', '11:20', '12:05', '13:30', '14:15']);
        const status = off < 0 ? (r.chance(0.9) ? 'Completed' : 'No-show') : off === 0 && time < '11:00' ? 'Completed' : 'Scheduled';
        out.push({ id: `cs-${sc.id}-${i + 1}`, schoolId: sc.id, studentId: s.id, counsellorId: r.pick(cs).id, date: V.iso(date), time, topic, mode: r.weighted([['In person', 76], ['Parent call', 15], ['Video', 9]]), referral: s.risk >= 60 ? r.pick(['Early-warning model', 'Class teacher']) : r.pick(REFS), level: r.chance(0.2) ? 'High' : 'Standard', status, followUp: status === 'Completed' && r.chance(0.6) ? V.iso(care.workday(V.addDays(date, r.int(7, 14)))) : null, at: V.at(9, 0, Math.min(0, off) - 2) });
      });
    });
    V.db.set('counselSessions', out);
  }
  function seedCases() {
    const r = V.seeded(31072); const out = [];
    V.schools().forEach((sc) => {
      const cs = counsellorsOf(sc.id);
      const high = V.sortBy(V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active' && x.risk >= 60 && V.gradeIndex(x.grade) >= 3), (x) => -x.risk);
      high.forEach((s, i) => {
        if (!r.chance(0.48)) return;
        const ct = V.classTeacher(s.schoolId, s.grade, s.section);
        const useC = cs.length && (r.chance(0.7) || !ct); const owner = useC ? cs[i % cs.length] : ct; if (!owner) return;
        const status = r.weighted([['Assigned', 34], ['Plan active', 34], ['Parent meeting', 14], ['Improving', 18]]);
        const at = V.at(10, 0, -r.int(4, 40));
        out.push({ id: `ews-${s.id}`, schoolId: sc.id, studentId: s.id, owner: owner.id, ownerName: owner.name, ownerRole: useC ? 'Counsellor' : 'Mentor', status, at, planAt: status !== 'Assigned' ? at + r.int(1, 4) * 864e5 : null, meeting: status === 'Parent meeting' ? { date: V.iso(care.workday(V.addDays(V.today, r.int(1, 6)))), time: r.pick(['14:30', '15:00', '15:30']), mode: r.pick(['In person', 'Video call']), who: 'Class teacher + counsellor', lang: r.pick(['English', 'Hindi']) } : null });
      });
    });
    V.db.set('ewsCases', out);
  }
  function seedBehaviour() {
    const r = V.seeded(31073); const out = [];
    const hp = {};
    const add = (sc, s, kind, cat, pts, dOff, by) => { const at = V.at(r.int(8, 14), r.int(0, 59), dOff); const d = new Date(at); if (d.getDay() === 0) return; out.push({ id: `bh-${sc.id}-${out.length + 1}`, schoolId: sc.id, studentId: s.id, cls: care.cls(s), house: s.house, at, kind, category: cat, points: kind === 'Merit' ? pts : -pts, by }); };
    V.schools().forEach((sc) => {
      hp[sc.id] = Object.fromEntries(V.HOUSES.map((h) => [h, r.int(1120, 1340)]));
      const st = V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active' && V.gradeIndex(x.grade) >= 3);
      const teach = V.db.where('staff', (x) => x.schoolId === sc.id && ['PRT', 'TGT', 'PGT'].includes(x.role));
      for (let i = 0; i < 52; i++) add(sc, r.pick(st), 'Merit', r.pick(MERIT_CATS), r.int(2, 5), -r.int(0, 29), r.pick(teach).name);
      for (let i = 0; i < 10; i++) add(sc, r.pick(st), 'Demerit', r.weighted(DEMERIT_CATS.map((c, k) => [c, [5, 2, 4, 2, 2, 1][k]])), r.int(1, 2), -r.int(0, 29), r.pick(teach).name);
      r.sample(st.filter((x) => x.risk >= 50), 5).forEach((s) => { for (let k = 0; k < 2 + (r.chance(0.4) ? 1 : 0); k++) add(sc, s, 'Demerit', r.pick(['Homework not done', 'Disruption in class', 'Late to class']), r.int(1, 2), -r.int(1, 25), r.pick(teach).name); });
      const star = r.sample(st.filter((x) => x.score > 80), 3); star.forEach((s) => { add(sc, s, 'Merit', 'Leadership', 5, -r.int(1, 12), r.pick(teach).name); add(sc, s, 'Merit', r.pick(MERIT_CATS), 4, -r.int(1, 20), r.pick(teach).name); });
      if (sc.id === 'dwk') { const c = st.filter((x) => x.grade === '9' && x.section === 'B'); [0, 1, 2].forEach((w) => r.sample(c, 2).forEach((s) => { const off = -(((V.today.getDay() + 6) % 7) + 7 * w); const at = V.at(8, r.int(5, 25), off); out.push({ id: `bh-dwk-late-${out.length}`, schoolId: 'dwk', studentId: s.id, cls: care.cls(s), house: s.house, at, kind: 'Demerit', category: 'Late to class', points: -1, by: 'Gate duty teacher' }); })); }
      if (sc.id === 'ggn') { const c = st.filter((x) => x.grade === '7' && x.section === 'A'); r.sample(c, 3).forEach((s, k) => add(sc, s, 'Demerit', 'Unkind words', 2, -(2 + k * 4), r.pick(teach).name)); }
    });
    out.sort((a, b) => b.at - a.at);
    V.db.set('behaviourLog', out);
    V.kvSet('housePoints', hp);
  }
  function seedIep() {
    const r = V.seeded(31074); const out = [];
    V.schools().forEach((sc) => {
      const st = V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active' && V.gradeIndex(x.grade) >= 3);
      const ed = V.db.find('staff', (x) => x.schoolId === sc.id && x.role === 'Special Educator');
      r.sample(st, sc.id === 'lko' ? 5 : sc.boarding ? 6 : 8).forEach((s, i) => {
        const need = r.weighted([['Dyslexia (SLD)', 30], ['ADHD', 22], ['Autism (Level 1)', 12], ['Dyscalculia (SLD)', 12], ['Hearing impairment', 7], ['Low vision', 6], ['Speech & language delay', 11]]);
        const n = NEEDS[need]; const board = ['10', '12'].includes(s.grade);
        out.push({ id: `iep-${sc.id}-${i + 1}`, schoolId: sc.id, studentId: s.id, need, acc: r.sample(n.acc, Math.min(n.acc.length, r.int(2, 4))), educatorId: ed ? ed.id : null, goals: n.goals.map((g) => ({ g, p: r.int(2, 9) * 10 })), review: V.iso(care.workday(V.addDays(V.today, r.int(-6, 45)))), started: V.iso(V.addDays(V.today, -r.int(60, 400))), udid: /impairment|vision|Autism/.test(need) ? r.pick(['Verified', 'Applied']) : 'Not required', cbse: board ? r.pick(['Approved', 'Pending', 'Not requested']) : null, shared: r.chance(0.6) });
      });
    });
    V.db.set('iepPlans', out);
  }
  function seedSafe() {
    const r = V.seeded(31075); const out = [];
    V.schools().forEach((sc) => {
      const st = V.db.where('students', (x) => x.schoolId === sc.id && x.status === 'Active' && V.gradeIndex(x.grade) >= 3);
      const cs = counsellorsOf(sc.id);
      const n = sc.id === 'lko' ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const [type, committee, sev] = i === 0 && sc.id === 'nda' ? CASE_T[4] : r.pick(CASE_T.filter((x) => x[2] !== 'High'));
        const stage = i === 0 && (sc.id === 'nda' || sc.id === 'ggn') ? 'New' : r.pick(['Under review', 'Action plan', 'Action plan', 'Closed']);
        const opened = V.at(r.int(9, 15), 0, -(stage === 'New' ? 1 : r.int(4, 40)));
        const channel = i === 0 ? 'Anonymous QR / app' : r.pick(CHANNELS);
        const tl = [{ at: opened, text: `Report received via ${channel.toLowerCase()}` }];
        if (stage !== 'New') tl.push({ at: opened + r.int(3, 20) * 3600e3, text: 'Committee lead assigned; separate, calm conversations held with the students involved' });
        if (stage === 'Action plan' || stage === 'Closed') tl.push({ at: opened + r.int(2, 5) * 864e5, text: 'Parents informed; restorative meeting agreed and support plan in place' });
        if (stage === 'Closed') tl.push({ at: opened + r.int(18, 30) * 864e5, text: 'Closed — no further incidents over three weeks; follow-up check-in done' });
        out.push({ id: `sg-${sc.id}-${i + 1}`, schoolId: sc.id, ref: `${committee.startsWith('Child') ? 'CP' : 'AB'}-${sc.code}-${String(V.today.getFullYear()).slice(2)}-${String((n - i) * 4 + r.int(1, 3)).padStart(3, '0')}`, type, committee, severity: sev, stage, channel, lead: cs.length ? cs[i % cs.length].name : sc.principal, involved: r.sample(st, type === 'Peer conflict' ? 2 : 1).map((x) => x.id), opened, firstAction: stage === 'New' ? null : tl[1].at, where: r.pick(['Bus bay', 'Washroom corridor, Block B', 'Class WhatsApp group', 'Playground', 'Canteen']), tl });
      }
    });
    V.db.set('safeguardCases', out);
  }

  /* ================================================================== derived signals */
  function maps() {
    const since = V.addDays(V.today, -30).getTime();
    const beh = new Map();
    V.db.all('behaviourLog').forEach((b) => { if (b.at < since) return; const x = beh.get(b.studentId) || { m: 0, d: 0 }; if (b.kind === 'Merit') x.m++; else x.d++; beh.set(b.studentId, x); });
    const hv = new Map();
    care.peek('infirmaryVisits').forEach((v) => { if (v.at >= since) hv.set(v.studentId, (hv.get(v.studentId) || 0) + 1); });
    const cs = new Set(V.db.all('counselSessions').filter((c) => c.studentId && (c.status === 'Scheduled' || (c.followUp && c.followUp >= V.iso(V.today)))).map((c) => c.studentId));
    const cases = new Map(V.db.all('ewsCases').filter((c) => c.status !== 'Closed').map((c) => [c.studentId, c]));
    return { beh, hv, cs, cases };
  }
  function factorsOf(s, M) {
    const f = [];
    if (s.att < 90) f.push({ k: 'att', label: 'Attendance drop', tone: s.att < 85 ? 'bad' : 'warn', w: (93 - s.att) * 3.2, detail: `${s.att}% attendance this session` });
    if (s.trend <= -3) f.push({ k: 'marks', label: 'Marks decline', tone: s.trend <= -7 ? 'bad' : 'warn', w: -s.trend * 2.2, detail: `${s.trend} points since Term 1` });
    if (s.score < 60) f.push({ k: 'level', label: 'Low scores', tone: s.score < 48 ? 'bad' : 'warn', w: (62 - s.score) * 1.4, detail: `${s.score}% average` });
    if (s.fee.overdueDays > 60) f.push({ k: 'fee', label: 'Fee stress', tone: 'warn', w: 8, detail: `an instalment ${s.fee.overdueDays} days overdue` });
    const b = M.beh.get(s.id); if (b && b.d >= 2) f.push({ k: 'beh', label: 'Behaviour', tone: b.d >= 3 ? 'bad' : 'warn', w: b.d * 3, detail: `${b.d} demerits in 30 days` });
    const h = M.hv.get(s.id) || 0; if (h >= 2) f.push({ k: 'health', label: 'Health visits', tone: 'warn', w: h * 2.5, detail: `${h} infirmary visits in 30 days` });
    if (M.cs.has(s.id)) f.push({ k: 'counsel', label: 'Counsellor flag', tone: 'info', w: 3, detail: 'an open counselling follow-up' });
    return V.sortBy(f, (x) => x.w, -1);
  }
  const FACTORS = [['att', 'Attendance drop'], ['marks', 'Marks decline'], ['level', 'Low scores'], ['fee', 'Fee stress'], ['beh', 'Behaviour'], ['health', 'Health visits'], ['counsel', 'Counsellor flag']];
  const FIRST_STEP = { att: 'a same-day call to the parent on the next absence', marks: 'a short chat with the subject teacher about what changed this term', level: 'a place in the zero-period support group', fee: 'a private conversation with accounts about an instalment plan', beh: 'a restorative conversation rather than another demerit', health: 'a nurse review of the repeated complaints', counsel: 'continuing the counsellor follow-up already in place' };
  const chipsOf = (fs, n = 2) => (fs.length ? `<div class="care-chips">${fs.slice(0, n).map((x) => (x.k === 'counsel' && !care.can('counsel') ? care.chip('Pastoral flag', '', 'lock') : care.chip(x.label, x.tone))).join('')}${fs.length > n ? care.chip('+' + (fs.length - n)) : ''}</div>` : '<span class="muted" style="font-size:12.5px">Several small signals</span>');
  const isNewHigh = (s) => s.risk >= 60 && V.hash(s.id + 'wk') % 7 === 0;
  const load = (id) => V.db.all('ewsCases').filter((c) => c.owner === id && c.status !== 'Closed').length;
  function autoOwner(s) {
    const cs = counsellorsOf(s.schoolId).filter((c) => load(c.id) < 18);
    if (cs.length) return { staff: V.sortBy(cs, (x) => load(x.id))[0], role: 'Counsellor' };
    const ct = V.classTeacher(s.schoolId, s.grade, s.section);
    return ct ? { staff: ct, role: 'Mentor' } : null;
  }
  function assign(s, staff, role) {
    const c = V.db.find('ewsCases', (x) => x.studentId === s.id && x.status !== 'Closed');
    if (c) V.db.update('ewsCases', c.id, { owner: staff.id, ownerName: staff.name, ownerRole: role, status: c.status === 'Unassigned' ? 'Assigned' : c.status });
    else V.db.add('ewsCases', { schoolId: s.schoolId, studentId: s.id, owner: staff.id, ownerName: staff.name, ownerRole: role, status: 'Assigned', at: Date.now() });
    V.log(`Early-warning case for ${s.name} (${care.cls(s)}) assigned to ${staff.name} as ${role.toLowerCase()}`, { module: 'wellbeing', schoolId: s.schoolId });
  }
  function assignMenu(anchor, s, done) {
    const cs = counsellorsOf(s.schoolId); const ct = V.classTeacher(s.schoolId, s.grade, s.section);
    const finish = (st) => { V.toast(`**${s.name}** assigned to ${st.name} — it’s on their app today`, { tone: 'good' }); if (done) done(); };
    const items = [{ header: `Assign ${s.first}’s case to` }, ...cs.map((c) => ({ label: c.name, sub: `Counsellor · ${load(c.id)} open cases`, icon: 'heart', run: () => { assign(s, c, 'Counsellor'); finish(c); } }))];
    if (ct) items.push({ label: ct.name, sub: `Class teacher of ${care.cls(s)} · as mentor`, icon: 'user', run: () => { assign(s, ct, 'Mentor'); finish(ct); } });
    items.push({ sep: true }, { label: 'Auto-assign — lightest caseload', icon: 'sparkles', run: () => { const o = autoOwner(s); if (o) { assign(s, o.staff, o.role); finish(o.staff); } } });
    V.ui.menu(anchor, items);
  }
  const openCase = (s) => {
    let c = V.db.find('ewsCases', (x) => x.studentId === s.id && x.status !== 'Closed');
    if (!c) { const o = autoOwner(s); c = V.db.add('ewsCases', { schoolId: s.schoolId, studentId: s.id, owner: o ? o.staff.id : null, ownerName: o ? o.staff.name : 'Counsellor', ownerRole: o ? o.role : 'Counsellor', status: 'Assigned', at: Date.now() }); }
    return c;
  };

  /* ================================================================== plan & explanation */
  function whyText(s, fs, prot, rank, n) {
    const top = fs.filter((f) => f.k !== 'counsel').slice(0, 2);
    const drivers = top.length ? top.map((f) => `**${f.label.toLowerCase()}** (${f.detail})`).join(' and ') : '**several small signals together** — none of them would trigger an alert on its own';
    const first = fs[0] ? FIRST_STEP[fs[0].k] : 'a quiet check-in by the class teacher this week';
    const pr = s.gender === 'F' ? 'her' : 'him';
    return `${s.first}’s score of **${s.risk}** is driven mainly by ${drivers}. ${prot.length ? `Working in ${s.first}’s favour: ${prot.join(', ')}. ` : ''}${s.first} is ${rank === 1 ? 'the highest' : `number ${rank}`} of ${n} in ${care.cls(s)} on this measure. The model only shows where to look — please confirm with the people who know ${pr} best before acting. A good first step: **${first}**.`;
  }
  function planSteps(s, M) {
    const keys = new Set(factorsOf(s, M).map((f) => f.k));
    const ct = V.classTeacher(s.schoolId, s.grade, s.section);
    const c = M.cases.get(s.id); const o = autoOwner(s);
    const owner = c ? c.ownerName : o ? o.staff.name : 'The counsellor';
    const weak = V.sortBy(V.studentMarks(s), (x) => x.v)[0];
    const slot = `${V.fmt.date(care.workday(V.addDays(V.today, 2)), 'day')}, 11:20`;
    const steps = [`<b>This week</b> — ${V.esc(owner)} meets ${V.esc(s.first)} for a 20-minute check-in (${slot}). Listen first; the only agenda is “how is school feeling?”`];
    if (keys.has('att')) steps.push(`<b>Attendance</b> — ${ct ? V.esc(ct.name) : 'The class teacher'} calls home the same morning on any absence, with a short Friday review. Target: 90%+ over the next four weeks.`);
    if (keys.has('marks') || keys.has('level')) steps.push(`<b>Learning</b> — zero-period support in ${V.esc(weak.sub)} (now ${weak.v}%), three 35-minute sessions a week, with a short check-in quiz each fortnight.`);
    if (keys.has('beh')) steps.push('<b>Behaviour</b> — a restorative conversation instead of further demerits; a two-week goal card signed by one teacher each day.');
    if (keys.has('health')) steps.push('<b>Health</b> — the school nurse reviews the repeated visits and shares any pattern with the family.');
    if (keys.has('fee')) steps.push(`<b>Family support</b> — accounts offers an instalment plan privately; it is never raised in front of ${V.esc(s.first)}.`);
    steps.push(`<b>Peer support</b> — a buddy from ${care.cls(s)} for group work and lunch over the next month.`);
    steps.push(`<b>Review</b> — ${V.fmt.date(care.workday(V.addDays(V.today, 21)), 'day')}: attendance, the next unit test, and how ${V.esc(s.first)} says things are going.`);
    return steps;
  }
  const planHtml = (s, M) => `<ol class="care-steps">${planSteps(s, M).map((x) => `<li>${x}</li>`).join('')}</ol>`;

  /* ================================================================== risk drawer */
  V.openRisk = (id) => {
    const s = V.db.get('students', id); if (!s) return V.toast('Student not found', { tone: 'warn' });
    const peers = V.studentsOf(s.schoolId, s.grade, s.section);
    const rank = peers.filter((x) => x.risk > s.risk).length + 1;
    let body = null;
    const draw = () => {
      if (!body || !body.isConnected) return;
      const M = maps(); const c = M.cases.get(s.id); const fs = factorsOf(s, M);
      const contrib = [['Attendance', Math.max(0, (93 - s.att) * 3.2)], ['Academic level', Math.max(0, 62 - s.score) * 1.4], ['Score trend', Math.max(0, -s.trend) * 2.2], ['Fee stress', s.fee.overdueDays > 60 ? 8 : 0]];
      contrib.push(['Other signals', Math.max(0, s.risk - V.sum(contrib, (x) => x[1]))]);
      const prot = []; if (s.att >= 93) prot.push(`attendance of ${s.att}%`); if (s.score >= 75) prot.push(`a ${s.score}% average`); if (s.trend > 2) prot.push(`scores rising (+${s.trend})`);
      const b = M.beh.get(s.id); const h = M.hv.get(s.id) || 0;
      const sess = V.db.where('counselSessions', (x) => x.studentId === s.id);
      const ctx = [
        ['clipboard-check', 'Attendance', `${s.att}% · about ${Math.round((100 - s.att) * 1.9)} school days missed`, s.att < 85 ? 'bad' : s.att < 90 ? 'warn' : 'good'],
        ['chart', 'Scores', `${s.score}% average · ${s.trend >= 0 ? '+' : ''}${s.trend} vs Term 1`, s.trend <= -5 || s.score < 50 ? 'bad' : s.trend < 0 ? 'warn' : 'good'],
        ['award', 'Behaviour · 30 days', b ? `${b.m} merit${b.m === 1 ? '' : 's'} · ${b.d} demerit${b.d === 1 ? '' : 's'}` : 'No entries', b && b.d >= 2 ? 'warn' : 'good'],
        ['stethoscope', 'Infirmary · 30 days', h ? `${h} visit${h > 1 ? 's' : ''}` : 'No visits', h >= 2 ? 'warn' : 'good'],
        ['heart', 'Counselling', care.can('counsel') ? (sess.length ? `${sess.length} session${sess.length > 1 ? 's' : ''} · last ${V.fmt.date(V.sortBy(sess, (x) => x.date, -1)[0].date, 'short')}` : 'No sessions yet') : care.lock(), sess.length ? 'info' : 'good'],
        ['rupee', 'Family & fees', s.fee.overdueDays > 60 ? 'Instalment overdue — handled privately by accounts' : 'No concerns', s.fee.overdueDays > 60 ? 'warn' : 'good'],
      ];
      const tl = [{ time: V.fmt.date(V.addDays(V.today, -((V.hash(s.id) % 20) + 6)), 'short'), title: `Flagged by the early-warning model (score crossed ${s.risk >= 60 ? 60 : 35})`, tone: 'warn' }];
      if (c) { tl.push({ time: V.fmt.dt(c.at), title: `Assigned to ${c.ownerName} (${c.ownerRole.toLowerCase()})`, tone: 'good' }); if (c.planAt) tl.push({ time: V.fmt.dt(c.planAt), title: 'Intervention plan adopted', tone: 'good' }); if (c.meeting) tl.push({ time: `${V.fmt.date(c.meeting.date, 'day')} · ${c.meeting.time}`, title: `Parent meeting — ${c.meeting.mode.toLowerCase()} (${c.meeting.lang})`, tone: 'warn' }); }
      sess.forEach((x) => tl.push({ time: `${V.fmt.date(x.date, 'short')} · ${x.time}`, title: care.can('counsel') ? `Counselling — ${x.topic} (${x.status.toLowerCase()})` : `Counselling session (${x.status.toLowerCase()})` }));
      body.innerHTML = `
        <div class="row" style="gap:18px">${V.chart.ring(s.risk / 100, { size: 84, stroke: 8, label: String(s.risk), fs: 18, color: `var(--${V.riskTone(s.risk) === 'warn' ? 's4' : V.riskTone(s.risk)})` })}<div class="grow"><b style="font-size:16px;font-weight:620">${V.riskLabel(s.risk)} risk</b><p class="muted">Number ${rank} of ${peers.length} in ${care.cls(s)} · ${c ? `owner ${V.esc(c.ownerName)} (${c.ownerRole.toLowerCase()})` : 'no owner yet'}</p><div class="row gap-s mt-s">${V.ui.badge(c ? c.status : 'Unassigned', STATUS_TONE[c ? c.status : 'Unassigned'])}${c && c.meeting ? V.ui.badge(`Parent meeting ${V.fmt.date(c.meeting.date, 'short')} · ${c.meeting.time}`, 'warn') : ''}</div></div></div>
        <h4 class="care-h">Why ${V.esc(s.first)} is flagged</h4>
        <div class="grid g2" style="gap:22px;align-items:start"><div><div id="wb-contrib"></div><p class="care-mini mt-s">Points each signal adds to the score of ${s.risk}</p></div><div class="care-box" id="wb-why">${care.shimmer}</div></div>
        <h4 class="care-h">Context the team should know</h4>
        <div class="list">${ctx.map(([ic, k, v, t]) => `<div class="li care-li"><span class="ico ${t}">${V.icon(ic, 15)}</span><div class="t"><b>${k}</b><small>${v}</small></div></div>`).join('')}</div>
        <h4 class="care-h"><span class="orb sm"></span>Intervention plan<span class="right">${V.ui.btn(c && c.planAt ? 'Regenerate' : 'Generate plan', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'wb-plan' })}</span></h4>
        <div id="wb-planbox">${c && c.planAt ? planHtml(s, M) : '<p class="muted" style="font-size:13px">Generate a plan from the signals above — owners, dates and a review point are filled in for you.</p>'}</div>
        <div id="wb-pacts" class="row gap-s mt-s">${c && c.planAt ? `${V.ui.badge(`Plan active since ${V.fmt.date(c.planAt, 'short')}`, 'brand')}${V.ui.btn('Share with parent', { kind: 'soft', size: 'xs', icon: 'send', act: 'wb-share' })}` : ''}</div>
        <h4 class="care-h">Case timeline</h4>${V.ui.timeline(tl)}`;
      V.chart.hbar(body.querySelector('#wb-contrib'), { items: contrib.map(([l, v]) => ({ label: l, value: Math.round(v), color: l === 'Other signals' ? 'var(--ink-4)' : v >= 15 ? 'var(--s8)' : 'var(--s4)' })), max: Math.max(30, ...contrib.map((x) => x[1])), fmt: (v) => '+' + Math.round(v) });
      const why = body.querySelector('#wb-why');
      setTimeout(async () => { await V.ai.think(300, 600); if (why.isConnected) V.ai.typewrite(why, V.md(whyText(s, fs, prot, rank, peers.length))); }, 40);
    };
    V.ui.drawer({
      size: 'wide', head: V.ui.avatar(s.name, { size: 52 }),
      title: V.esc(s.name), sub: `${care.cls(s)} · ${V.esc(V.schoolOf(s.schoolId).short)} · ${s.house} House · early-warning case`,
      body: '<div class="wb-d"></div>',
      actions: [
        { label: 'Full profile', kind: 'ghost', icon: 'user', onClick: () => V.openStudent(s.id, 'ai') },
        { label: 'Counselling', kind: 'soft', icon: 'calendar', keepOpen: true, onClick: () => V.scheduleCounselling({ student: s, referral: 'Early-warning model', onDone: draw }) },
        { label: 'Parent meeting', kind: 'soft', icon: 'users', keepOpen: true, onClick: () => parentMeeting(s, draw) },
        { label: 'Assign owner', kind: 'primary', icon: 'user-plus', keepOpen: true, onClick: (api, el) => assignMenu(el, s, () => { draw(); V.refresh(); }) },
      ],
      onOpen: (api) => {
        body = api.el.querySelector('.wb-d');
        V.bind(api.el, {
          'wb-plan': async () => {
            const box = api.el.querySelector('#wb-planbox'); box.innerHTML = care.shimmer;
            await V.ai.think(600, 1000);
            await V.ai.typewrite(box, planHtml(s, maps()));
            api.el.querySelector('#wb-pacts').innerHTML = `${V.ui.btn('Adopt plan', { kind: 'primary', size: 'sm', icon: 'check', act: 'wb-adopt' })}${V.ui.btn('Share with parent', { kind: 'soft', size: 'sm', icon: 'send', act: 'wb-share' })}`;
          },
          'wb-adopt': () => {
            const c = openCase(s); V.db.update('ewsCases', c.id, { status: 'Plan active', planAt: Date.now() });
            V.log(`Intervention plan adopted for ${s.name} (${care.cls(s)})`, { module: 'wellbeing', schoolId: s.schoolId });
            V.notify({ title: `Support plan active — ${s.name}`, text: `${care.cls(s)} · owner ${c.ownerName} · review in 3 weeks`, tone: 'info', icon: 'heart', schoolId: s.schoolId, href: 'wellbeing' });
            V.toast(`Plan adopted — **${c.ownerName}** and the class teacher have their tasks`, { tone: 'good' }); draw(); V.refresh();
          },
          'wb-share': () => { V.log(`Shared a summary of ${s.name}’s support plan with ${s.father} (WhatsApp, English + Hindi)`, { module: 'wellbeing', schoolId: s.schoolId }); V.toast(`Plan summary sent to **${s.father}** — warm tone, no scores shared`, { tone: 'good' }); },
        });
        draw();
      },
    });
  };

  function parentMeeting(s, done) {
    care.form({
      title: `Parent meeting — ${s.name}`, sub: `${care.cls(s)} · ${s.father} · ${V.fmt.phone(s.phone)}`,
      voiceSample: 'Thursday at 3:30 pm, in person, with class teacher and counsellor, in Hindi',
      fields: [
        { key: 'date', label: 'Date', type: 'date', value: V.iso(care.workday(V.addDays(V.today, 3))), required: true, aliases: ['date', 'on'] },
        { key: 'time', label: 'Time', type: 'time', value: '15:30', required: true, aliases: ['time', 'at'] },
        { key: 'mode', label: 'Mode', type: 'select', options: ['In person', 'Video call', 'Phone call'], value: 'In person', aliases: ['mode', 'via'] },
        { key: 'who', label: 'From school', type: 'select', options: ['Class teacher + counsellor', 'Counsellor only', 'Principal + counsellor', 'Class teacher only'], value: 'Class teacher + counsellor' },
        { key: 'lang', label: 'Language', type: 'select', options: ['English', 'Hindi'], value: V.state.ui.lang === 'hi' ? 'Hindi' : 'English', aliases: ['language'] },
        { key: 'agenda', label: 'Agenda shared with the parent', type: 'textarea', value: `How ${s.first} is finding school this term, and how we can support together at home and in class.`, aliases: ['agenda'] },
      ],
      submitLabel: 'Send invite', submitIcon: 'send',
      onSubmit: (v) => {
        const c = openCase(s);
        V.db.update('ewsCases', c.id, { meeting: { date: v.date, time: v.time, mode: v.mode, who: v.who, lang: v.lang }, status: 'Parent meeting' });
        V.log(`Parent meeting set with ${s.father} for ${s.name} — ${V.fmt.date(v.date, 'day')} ${v.time} (${v.mode})`, { module: 'wellbeing', schoolId: s.schoolId });
        V.notify({ title: `Parent meeting booked — ${s.name}`, text: `${V.fmt.date(v.date, 'day')}, ${v.time} · ${v.mode} · ${v.who}`, tone: 'info', icon: 'calendar', schoolId: s.schoolId, href: 'wellbeing' });
        V.toast(`Invite sent to **${s.father}** on WhatsApp (${v.lang}) — ${V.fmt.date(v.date, 'day')}, ${v.time}`, { tone: 'good' });
        if (done) done(); V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const o = {};
      const d = V.ai.parseDate(t); if (d) o.date = d;
      const tm = t.match(/\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/); if (tm) o.time = V.ai.parseTime(tm[0]);
      o.mode = /video|online|zoom/.test(t) ? 'Video call' : /phone|call/.test(t) ? 'Phone call' : /person|school|campus/.test(t) ? 'In person' : null;
      o.who = /principal/.test(t) ? 'Principal + counsellor' : /teacher/.test(t) && /counsell?or/.test(t) ? 'Class teacher + counsellor' : /counsell?or/.test(t) ? 'Counsellor only' : /teacher/.test(t) ? 'Class teacher only' : null;
      o.lang = /hindi|हिन्दी|हिंदी/.test(t) ? 'Hindi' : /english/.test(t) ? 'English' : null;
      return o;
    });
  }

  /* ================================================================== forms */
  const scopePool = () => V.db.scope('students', (x) => x.status === 'Active');
  const lightest = (sid) => V.sortBy(counsellorsOf(sid), (x) => V.db.all('counselSessions').filter((c) => c.counsellorId === x.id && c.status === 'Scheduled').length)[0];
  function topicFrom(t) {
    const m = [[/exam|board|pre-?board|test/, 'Exam anxiety'], [/friend|lonely|alone|peer|left out/, 'Peer relationships'], [/home|family|parents? (are )?(fighting|separat)/, 'Family changes'], [/career|stream|college/, 'Career guidance'], [/sleep|phone|screen|gaming|mobile/, 'Screen time & sleep'], [/homesick|hostel|boarder|miss(es|ing)? home/, 'Adjustment (new boarder)'], [/marks|studies|syllabus|maths|behind/, 'Academic stress'], [/confiden|self.?esteem/, 'Self-esteem'], [/anger|angry|temper/, 'Anger & frustration'], [/grief|passed away|loss|death/, 'Grief & loss'], [/check.?in|general/, 'General check-in']];
    const hit = m.find(([re]) => re.test(t)); return hit ? hit[1] : null;
  }
  V.scheduleCounselling = (o = {}) => {
    const pool = scopePool();
    const sid = o.student ? o.student.schoolId : V.activeSchoolId();
    const cs = V.db.scope('staff', (x) => x.role === 'Counsellor');
    if (!cs.length) return V.toast('No counsellor is on the rolls for this campus yet', { tone: 'warn' });
    const def = lightest(sid) || cs[0];
    const sample = o.student || V.sortBy(pool.filter((x) => x.schoolId === sid && V.gradeIndex(x.grade) >= 7), (x) => -x.risk)[2] || pool[0];
    const cFirst = def.name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/, '').split(' ')[0];
    care.form({
      title: 'Schedule a counselling session', sub: 'Confidential — the concern is shared only with the counsellor and the principal',
      voiceSample: `Schedule ${sample.name} ${care.cls(sample)} with ${cFirst} tomorrow at 11:20 am for exam anxiety, referred by class teacher`,
      fields: [
        { key: 'student', label: 'Student', required: true, span: 2, value: o.student ? `${o.student.name} ${care.cls(o.student)}` : '', placeholder: 'Name and class, e.g. Diya Kapoor 7B', aliases: ['student'] },
        { key: 'counsellor', label: 'Counsellor', type: 'select', required: true, options: cs.map((c) => ({ value: c.id, label: `${c.name}${V.isGroup() ? ' · ' + V.schoolOf(c.schoolId).short : ''}` })), value: def.id },
        { key: 'topic', label: 'Concern', type: 'select', options: TOPICS, value: o.topic || '', placeholder: 'Not specified', aliases: ['concern', 'topic'] },
        { key: 'date', label: 'Date', type: 'date', required: true, value: V.iso(care.workday(V.addDays(V.today, 1))), aliases: ['date', 'on'] },
        { key: 'time', label: 'Time', type: 'time', required: true, value: '11:20', aliases: ['time', 'at'] },
        { key: 'mode', label: 'Mode', type: 'select', options: MODES, value: o.mode || 'In person', aliases: ['mode'] },
        { key: 'referral', label: 'Referred by', type: 'select', options: REFS, value: o.referral || 'Class teacher', aliases: ['referred by', 'referral'] },
        { key: 'level', label: 'Confidentiality', type: 'select', options: ['Standard', 'High'], value: 'Standard', hint: 'High: hidden from the class teacher as well' },
        { key: 'notify', label: 'Invites', type: 'checkbox', value: true, text: 'Invite the counsellor · class teacher is told the time only' },
      ],
      submitLabel: 'Book session', submitIcon: 'calendar',
      onSubmit: (v) => {
        const st = care.resolve(v.student, pool)[0];
        if (!st) { V.toast(`Couldn’t find “${v.student}” — add the class, e.g. “Diya Kapoor 7B”`, { tone: 'warn' }); return false; }
        let c = V.db.get('staff', v.counsellor); if (!c || c.schoolId !== st.schoolId) c = lightest(st.schoolId) || c;
        const rec = V.db.add('counselSessions', { schoolId: st.schoolId, studentId: st.id, counsellorId: c ? c.id : null, date: v.date, time: v.time, topic: v.topic || 'General check-in', mode: v.mode, referral: v.referral, level: v.level, status: 'Scheduled', followUp: null, at: Date.now() });
        V.log(`Counselling session booked for ${st.name} (${care.cls(st)}) with ${c ? c.name : 'counsellor'} — ${V.fmt.date(v.date, 'day')} ${v.time}`, { module: 'wellbeing', schoolId: st.schoolId });
        V.toast(`Session booked — **${c ? c.name : 'Counsellor'}**, ${V.fmt.date(v.date, 'day')} at ${v.time}${v.notify ? ' · invites sent' : ''}`, { tone: 'good' });
        if (o.onDone) o.onDone(rec); V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const out = {};
      const st = care.resolve(text.split(/\bwith\b/i)[0], pool)[0] || care.resolve(text, pool)[0]; if (st) out.student = `${st.name} ${care.cls(st)}`;
      const seg = (t.split(/\bwith\b/)[1] || '').split(/\b(for|tomorrow|today|on|at)\b/)[0];
      const cn = seg && cs.find((c) => c.name.toLowerCase().replace(/^(dr|mr|mrs|ms)\.?\s+/, '').split(' ').some((w) => w.length > 2 && new RegExp('\\b' + w + '\\b').test(seg))); if (cn) out.counsellor = cn.id;
      out.topic = topicFrom(t);
      out.referral = /class teacher|teacher/.test(t) ? 'Class teacher' : /parent|mother|father/.test(t) ? 'Parent' : /self/.test(t) ? 'Self-referral' : /warden/.test(t) ? 'Warden' : /early warning|model/.test(t) ? 'Early-warning model' : null;
      out.mode = /group|circle/.test(t) ? 'Group circle' : /video|online/.test(t) ? 'Video' : /call|phone/.test(t) ? 'Parent call' : null;
      const d = V.ai.parseDate(t); if (d) out.date = d;
      const tm = t.match(/\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/); if (tm) out.time = V.ai.parseTime(tm[0]);
      return out;
    });
  };

  V.recordBehaviour = (o = {}) => {
    const pool = scopePool(); const sid = V.activeSchoolId();
    const sample = o.student || pool.find((x) => x.schoolId === sid && x.grade === '6') || pool[0];
    care.form({
      title: 'Record a merit or demerit', sub: 'Points go to the student’s house · parents see merits on the app',
      voiceSample: `merit 5 points to ${sample.name} ${care.cls(sample)} for helping a classmate`,
      fields: [
        { key: 'kind', label: 'Type', type: 'select', options: ['Merit', 'Demerit'], value: o.kind || 'Merit', required: true },
        { key: 'points', label: 'Points', type: 'number', value: 3, min: 1, max: 10, required: true },
        { key: 'student', label: 'Student', required: true, span: 2, value: o.student ? `${o.student.name} ${care.cls(o.student)}` : '', placeholder: 'Name and class, e.g. Kabir Mehta 6A', aliases: ['student'] },
        { key: 'category', label: 'Category', type: 'select', options: [...MERIT_CATS, ...DEMERIT_CATS], required: true, aliases: ['category'] },
        { key: 'note', label: 'Note', placeholder: 'What happened, in a line', aliases: ['note', 'because'] },
        { key: 'notify', label: 'Parents', type: 'checkbox', value: true, text: 'Share on the parent app', span: 2 },
      ],
      submitLabel: 'Record', submitIcon: 'award',
      onSubmit: (v) => {
        const st = care.resolve(v.student, pool)[0];
        if (!st) { V.toast(`Couldn’t find “${v.student}” — add the class, e.g. “Kabir Mehta 6A”`, { tone: 'warn' }); return false; }
        const pts = V.clamp(Math.abs(Math.round(+v.points || 1)), 1, 10);
        const kind = DEMERIT_CATS.includes(v.category) ? 'Demerit' : MERIT_CATS.includes(v.category) ? 'Merit' : v.kind;
        V.db.add('behaviourLog', { schoolId: st.schoolId, studentId: st.id, cls: care.cls(st), house: st.house, at: Date.now(), kind, category: v.category, points: kind === 'Merit' ? pts : -pts, by: V.role().name, note: v.note || '' });
        V.log(`${kind} (${kind === 'Merit' ? '+' : '−'}${pts}) for ${st.name}, ${care.cls(st)} — ${v.category}`, { module: 'wellbeing', schoolId: st.schoolId });
        const d30 = V.db.where('behaviourLog', (b) => b.studentId === st.id && b.kind === 'Demerit' && b.at > V.addDays(V.today, -30).getTime()).length;
        if (kind === 'Demerit' && d30 >= 3) V.toast(`${st.first} now has **${d30} demerits** this month — a restorative conversation may help more than another demerit`, { tone: 'ai', action: { label: 'Open case', run: () => V.openRisk(st.id) } });
        else V.toast(`${kind === 'Merit' ? '+' : '−'}${pts} for **${st.name}** · ${st.house} House${v.notify && kind === 'Merit' ? ' · shared with parents' : ''}`, { tone: kind === 'Merit' ? 'good' : 'warn' });
        V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const out = {};
      out.kind = /demerit|warning|late|uniform|phone|rude|unkind|disrupt/.test(t) ? 'Demerit' : /merit|appreciat|well done|shabash/.test(t) ? 'Merit' : null;
      const p = t.match(/(\d{1,2})\s*(?:points?|pts)/); if (p) out.points = +p[1];
      const st = care.resolve(text, pool)[0]; if (st) out.student = `${st.name} ${care.cls(st)}`;
      const cm = [[/help|kind|shar/, 'Kindness'], [/lead|captain|monitor/, 'Leadership'], [/effort|improv|hard work|homework done/, 'Academic effort'], [/sport|match|race|game|tournament/, 'Sports & games'], [/clean|plant|community|volunteer/, 'Community service'], [/art|creative|poem|model/, 'Creativity'], [/late/, 'Late to class'], [/uniform|shoes|tie/, 'Uniform'], [/homework/, 'Homework not done'], [/phone|mobile/, 'Mobile phone'], [/disrupt|talking|noise/, 'Disruption in class'], [/rude|unkind|abus|bull/, 'Unkind words']];
      const c = cm.find(([re]) => re.test(t)); if (c) out.category = c[1];
      const n = text.match(/\b(?:for|because)\s+(.+)$/i); if (n) out.note = n[1].trim().replace(/^./, (x) => x.toUpperCase());
      return out;
    });
  };

  function anonForm() {
    const sid = V.activeSchoolId();
    care.form({
      title: 'Report a concern — anonymously', sub: 'No name is recorded. Only the counsellor and the principal read reports.',
      voiceSample: 'Bullying online in a WhatsApp group this week, some students in class 7 are sending mean messages to one girl',
      fields: [
        { key: 'what', label: 'What is happening?', type: 'select', required: true, options: ['Bullying — verbal', 'Bullying — online', 'Exclusion / isolation', 'Someone is unsafe', 'Something else'], aliases: ['what'] },
        { key: 'where', label: 'Where?', type: 'select', options: ['Classroom', 'Bus / bus bay', 'Washrooms', 'Playground', 'Online / WhatsApp group', 'Hostel', 'Canteen'], aliases: ['where'] },
        { key: 'when', label: 'When?', type: 'select', options: ['Today', 'This week', 'Earlier this term'], value: 'This week', aliases: ['when'] },
        { key: 'campus', label: 'Campus', type: 'select', options: V.schools().map((s) => ({ value: s.id, label: s.short })), value: sid },
        { key: 'details', label: 'Tell us what you saw', type: 'textarea', required: true, placeholder: 'You don’t need to name anyone', aliases: ['details'] },
        { key: 'contact', label: 'Follow-up', type: 'checkbox', value: false, text: 'I’m okay for the counsellor to contact me through the app (optional)', span: 2 },
      ],
      submitLabel: 'Send report', submitIcon: 'shield',
      onSubmit: (v) => {
        const sc = V.schoolOf(v.campus || sid);
        const type = { 'Someone is unsafe': 'Child protection concern', 'Something else': 'Peer conflict' }[v.what] || v.what;
        const committee = type.startsWith('Child') ? 'Child Protection Committee' : 'Anti-Bullying Committee';
        const n = V.db.where('safeguardCases', (c) => c.schoolId === sc.id).length + 14;
        const ref = `${committee.startsWith('Child') ? 'CP' : 'AB'}-${sc.code}-${String(V.today.getFullYear()).slice(2)}-${String(n).padStart(3, '0')}`;
        const cs = counsellorsOf(sc.id);
        V.db.add('safeguardCases', { schoolId: sc.id, ref, type, committee, severity: type.startsWith('Child') ? 'High' : v.what === 'Exclusion / isolation' ? 'Low' : 'Medium', stage: 'New', channel: 'Anonymous QR / app', lead: cs.length ? cs[0].name : sc.principal, involved: [], opened: Date.now(), firstAction: null, where: v.where || 'Not stated', detail: v.details, contact: !!v.contact, tl: [{ at: Date.now(), text: `Anonymous report received — ${v.where || 'location not stated'}, ${String(v.when || '').toLowerCase()}` }] });
        V.log(`Anonymous ${type.toLowerCase()} report received (${ref})`, { module: 'wellbeing', schoolId: sc.id });
        V.notify({ title: `New anonymous report · ${ref}`, text: `${type} · ${v.where || 'location not stated'} — committee lead notified`, tone: type.startsWith('Child') ? 'bad' : 'warn', icon: 'shield', schoolId: sc.id, href: 'wellbeing/safeguarding' });
        V.toast(`Report received — reference **${ref}**. Thank you for speaking up.`, { tone: 'good' });
        V.refresh();
      },
    }, (text) => {
      const t = text.toLowerCase(); const o = {};
      o.what = /unsafe|hurt|touch|scared|danger/.test(t) ? 'Someone is unsafe' : /online|whatsapp|instagram|message|group chat/.test(t) ? 'Bullying — online' : /left out|alone|ignore|exclud/.test(t) ? 'Exclusion / isolation' : /bully|tease|mean|names|rude/.test(t) ? 'Bullying — verbal' : null;
      o.where = /whatsapp|online|instagram|chat/.test(t) ? 'Online / WhatsApp group' : /bus/.test(t) ? 'Bus / bus bay' : /washroom|toilet/.test(t) ? 'Washrooms' : /playground|ground/.test(t) ? 'Playground' : /hostel|dorm/.test(t) ? 'Hostel' : /canteen|mess/.test(t) ? 'Canteen' : /class/.test(t) ? 'Classroom' : null;
      o.when = /today|aaj/.test(t) ? 'Today' : /week/.test(t) ? 'This week' : /earlier|last month|term/.test(t) ? 'Earlier this term' : null;
      o.details = text.charAt(0).toUpperCase() + text.slice(1);
      return o;
    });
  }

  /* ================================================================== render */
  function render(root, ctx) {
    const tab = ctx.sub || 'early-warning';
    const list = scopePool().filter((s) => V.gradeIndex(s.grade) >= 3);
    const M = maps();
    const high = list.filter((s) => s.risk >= 60);
    const unassigned = high.filter((s) => !M.cases.has(s.id));
    const todaySess = V.db.scope('counselSessions', (c) => c.date === V.iso(V.today));
    const openSafe = V.db.scope('safeguardCases', (c) => c.stage !== 'Closed');
    const pulse = pulseData();
    const pg = V.ui.page(root, {
      title: 'Student <b>wellbeing</b>',
      sub: [`${V.fmt.num(high.length)} high-risk`, `${todaySess.length} counselling session${todaySess.length === 1 ? '' : 's'} today`],
      tabs: [
        { id: 'early-warning', label: 'Early warning', count: unassigned.length || null },
        { id: 'counselling', label: 'Counselling', count: todaySess.length || null },
        { id: 'behaviour', label: 'Behaviour & houses' },
        { id: 'inclusion', label: 'Inclusion (SEN)', count: V.db.scope('iepPlans').length },
        { id: 'safeguarding', label: 'Safeguarding', count: openSafe.length || null },
        { id: 'pulse', label: 'Pulse check-in', count: pulse.flags.length || null },
      ],
      tab,
      actions: [
        { label: 'Report anonymously', icon: 'shield', kind: 'ghost', onClick: () => anonForm() },
        { label: 'Record merit', icon: 'award', kind: 'soft', onClick: () => V.recordBehaviour() },
        { label: 'Schedule session', icon: 'calendar', onClick: () => V.scheduleCounselling() },
      ],
    });
    const fn = { counselling: tabCounsel, behaviour: tabBehaviour, inclusion: tabInclusion, safeguarding: tabSafe, pulse: tabPulse }[tab] || tabEws;
    fn(pg, { list, M, high, unassigned, pulse, ctx, root });
  }

  /* ------------------------------------------------------------------ early warning */
  function tabEws(pg, D) {
    const { list, M, high, unassigned, pulse } = D;
    const watch = list.filter((s) => s.risk >= 35);
    const cases = V.db.scope('ewsCases', (c) => c.status !== 'Closed');
    const newHigh = high.filter(isNewHigh);
    const meetings = cases.filter((c) => c.meeting && V.daysBetween(V.today, c.meeting.date) >= 0 && V.daysBetween(V.today, c.meeting.date) <= 7);
    const improving = cases.filter((c) => c.status === 'Improving');
    const statusOf = (s) => (M.cases.get(s.id) || {}).status || 'Unassigned';
    let tbl = null;
    const cn = V.db.scope('staff', (x) => x.role === 'Counsellor').length;
    const items = [];
    if (unassigned.length) items.push({ tone: 'bad', text: `**${unassigned.length} high-risk students** have no owner yet. I can spread them across ${cn} counsellors by current caseload, and use class teachers as mentors wherever a counsellor already has 18 open cases.`, action: { label: 'Auto-assign by caseload', icon: 'user-plus', run: () => { let a = 0, b = 0; unassigned.forEach((s) => { const o = autoOwner(s); if (!o) return; assign(s, o.staff, o.role); if (o.role === 'Counsellor') a++; else b++; }); V.notify({ title: `${a + b} early-warning cases assigned`, text: `${a} to counsellors, ${b} to class-teacher mentors`, tone: 'good', icon: 'heart', href: 'wellbeing' }); setTimeout(V.refresh, 900); return `Assigned ${a + b} cases — ${a} to counsellors, ${b} to class-teacher mentors`; } }, secondary: { label: 'Show them', run: () => tbl && tbl.setFilter('st', 'Unassigned') } });
    if (newHigh.length) { const att = newHigh.filter((s) => s.att < 88).length; items.push({ tone: 'warn', text: `**${newHigh.length} students** crossed into high risk this week, ${att} of them mainly on attendance. Families usually respond best to an early, low-key conversation rather than a formal letter.`, action: { label: 'Invite their parents', icon: 'send', run: () => { newHigh.forEach((s, i) => { const c = openCase(s); V.db.update('ewsCases', c.id, { status: 'Parent meeting', meeting: { date: V.iso(care.workday(V.addDays(V.today, 2 + (i % 4)))), time: ['14:30', '15:00', '15:30'][i % 3], mode: 'In person', who: 'Class teacher + counsellor', lang: i % 2 ? 'Hindi' : 'English' } }); }); V.log(`Parent meeting invites sent for ${newHigh.length} newly high-risk students`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${newHigh.length} invites sent on WhatsApp, slots spread over the next four days`; } } }); }
    if (pulse.flags.length) items.push({ tone: 'info', text: `Pulse check-ins dropped sharply in **${pulse.flags.length} class${pulse.flags.length > 1 ? 'es' : ''}** this week (largest: ${pulse.flags[0].label}, ${pulse.flags[0].prev.toFixed(1)} → ${pulse.flags[0].now.toFixed(1)}). Mood dips tend to show up in attendance two to three weeks later.`, action: { label: 'Book circle time', icon: 'users', run: () => `${bookCircles(pulse.flags)} circle-time sessions booked with counsellors` }, secondary: { label: 'Open pulse', go: 'wellbeing/pulse' } });
    if (improving.length) items.push({ tone: 'good', text: `**${improving.length} ${improving.length === 1 ? 'student has' : 'students have'}** improved steadily since ${improving.length === 1 ? 'their plan' : 'their plans'} began. ${improving.length === 1 ? 'They have' : `${Math.ceil(improving.length / 2)} have`} been stable for three weeks or more and could be closed with a final check-in.`, action: { label: 'Close stable cases', icon: 'check', run: () => { const k = improving.slice(0, Math.ceil(improving.length / 2)); k.forEach((c) => V.db.update('ewsCases', c.id, { status: 'Closed', closedAt: Date.now() })); V.log(`Closed ${k.length} stable early-warning cases after review`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${k.length} cases closed — owners asked for one final check-in`; } } });
    V.ai.strip(pg.ai, items.slice(0, 4));

    const owned = high.filter((s) => M.cases.has(s.id)).length;
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'High risk', value: high.length, sub: `${newHigh.length} new this week`, icon: 'alert' },
        { label: 'On watch', value: watch.length - high.length, sub: 'score 35–59', icon: 'eye' },
        { label: 'High-risk with an owner', value: high.length ? owned / high.length : 1, fmt: 'pct', sub: `${unassigned.length} unassigned`, icon: 'user' },
        { label: 'Plans active', value: cases.filter((c) => c.status === 'Plan active').length, sub: `${improving.length} improving`, icon: 'target' },
        { label: 'Parent meetings · 7 days', value: meetings.length, sub: 'booked', icon: 'calendar' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Risk distribution', sub: 'Students by early-warning score · green low, amber watch, red high', body: '<div class="chart" id="wb-dist"></div>' })}
        ${V.ui.panel({ title: V.isGroup() ? 'High risk by campus' : 'High risk by class', sub: V.isGroup() ? 'Share of each campus’s students scoring 60+' : 'Students scoring 60+, per class', body: '<div id="wb-cmp"></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Students to watch', sub: 'Score 35+ · top factors from attendance, marks, fees, behaviour, infirmary and counselling signals', flush: true, body: '<div id="wb-t"></div>' })}</div>
      <div class="grid g-32 mt">
        ${V.ui.panel({ title: 'Automations', sub: 'What runs on its own — and you can trigger now', flush: true, body: '<div id="wb-auto"></div>' })}
        ${V.ui.panel({ title: 'How the score works', sub: 'Transparent, reviewed each term', body: `<ol class="care-steps"><li><b>Attendance</b> below 93% adds weight fastest — it is the earliest signal.</li><li><b>Academic level</b> under 62% and a <b>falling trend</b> since Term 1.</li><li><b>Fee stress</b> past 60 days adds a small amount — handled privately.</li><li>Behaviour, infirmary and counselling signals are shown as <b>context</b> for the team, not as scores.</li><li>No decision is automatic: every case has a named adult who checks first.</li></ol>` })}
      </div>`;

    const bins = Array.from({ length: 10 }, (_, i) => list.filter((s) => Math.min(9, Math.floor(s.risk / 10)) === i).length);
    V.chart.bar(pg.body.querySelector('#wb-dist'), { labels: bins.map((_, i) => (i === 9 ? '90+' : `${i * 10}–${i * 10 + 9}`)), series: [{ name: 'Students', values: bins, colors: bins.map((_, i) => (i >= 6 ? 'var(--s8)' : i >= 4 ? (i === 4 ? 'var(--s4)' : 'var(--s4)') : 'var(--s3)')) }], height: 230 });
    if (V.isGroup()) {
      V.chart.hbar(pg.body.querySelector('#wb-cmp'), { items: V.schools().map((sc, i) => { const l = list.filter((s) => s.schoolId === sc.id); const h = l.filter((s) => s.risk >= 60).length; return { label: sc.short, sub: `${h} of ${V.fmt.num(l.length)}`, value: l.length ? (h / l.length) * 100 : 0, display: `${((h / (l.length || 1)) * 100).toFixed(1)}%`, color: V.chart.color(i) }; }) });
    } else {
      const gr = V.school().grades;
      V.chart.hbar(pg.body.querySelector('#wb-cmp'), { items: gr.map((g) => { const l = list.filter((s) => s.grade === g); const h = l.filter((s) => s.risk >= 60).length; return { label: V.fmt.grade(g), value: h, display: `${h} · ${((h / (l.length || 1)) * 100).toFixed(0)}%`, color: h / (l.length || 1) > 0.06 ? 'var(--s8)' : 'var(--s1)' }; }).filter((x) => x.value > 0) });
    }
    const rows = V.sortBy(watch, (s) => -s.risk);
    tbl = V.ui.table(pg.body.querySelector('#wb-t'), {
      rows, pageSize: 10, search: 'Search student, class…', searchKeys: ['name', (s) => care.cls(s)], selectable: true,
      filters: [
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []),
        { key: 'band', label: 'Band', options: ['High', 'Watch'], test: (r, v) => V.riskLabel(r.risk) === v },
        { key: 'factor', label: 'Factor', options: FACTORS.map(([k, l]) => ({ value: k, label: l })), test: (r, v) => factorsOf(r, M).some((f) => f.k === v) },
        { key: 'st', label: 'Status', options: Object.keys(STATUS_TONE).filter((x) => x !== 'Closed'), test: (r, v) => statusOf(r) === v },
        { key: 'grade', label: 'Class', options: V.GRADES.filter((g) => rows.some((s) => s.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) },
      ],
      columns: [
        { key: 'name', label: 'Student', sort: true, render: (s) => V.ui.who(s.name, `${care.cls(s)} · ${s.house}${care.campus(s.schoolId)}`) },
        { key: 'risk', label: 'Score', sort: true, render: (s) => `<div class="row gap-s">${V.ui.badge(String(s.risk), V.riskTone(s.risk), { dot: false })}${V.ui.progress(s.risk / 100, { tone: V.riskTone(s.risk), w: 52 })}</div>` },
        { key: 'f', label: 'Top factors', render: (s) => chipsOf(factorsOf(s, M)) },
        { key: 'owner', label: 'Owner', render: (s) => { const c = M.cases.get(s.id); return c ? `<div style="line-height:1.3"><b style="font-weight:540">${V.esc(c.ownerName)}</b><div class="muted" style="font-size:12px">${c.ownerRole}</div></div>` : V.ui.btn('Assign', { kind: 'soft', size: 'xs', icon: 'user-plus', attrs: 'data-ract="assign"' }); } },
        { key: 'status', label: 'Status', sort: (s) => statusOf(s), render: (s) => V.ui.badge(statusOf(s), STATUS_TONE[statusOf(s)]) },
        { key: 'x', label: '', align: 'r', w0: true, render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Why?', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="why"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'calendar', tip: 'Parent meeting', attrs: 'data-ract="meet"' })}</div>` },
      ],
      actions: {
        why: (s) => V.openRisk(s.id),
        assign: (s, el, api) => assignMenu(el, s, () => { const c = V.db.find('ewsCases', (x) => x.studentId === s.id && x.status !== 'Closed'); if (c) M.cases.set(s.id, c); api.refresh(); }),
        meet: (s) => parentMeeting(s),
      },
      onRow: (s) => V.openRisk(s.id),
      bulk: [
        { label: 'Auto-assign', icon: 'user-plus', run: (rs) => { let n = 0; rs.forEach((s) => { if (M.cases.has(s.id)) return; const o = autoOwner(s); if (o) { assign(s, o.staff, o.role); n++; } }); V.toast(`${n} case${n === 1 ? '' : 's'} assigned by caseload`, { tone: 'good' }); V.refresh(); } },
        { label: 'Invite parents', icon: 'send', run: (rs) => { V.log(`Parent conversation invites sent for ${rs.length} students`, { module: 'wellbeing' }); V.toast(`Invites queued to ${rs.length} families (WhatsApp, their preferred language)`, { tone: 'good' }); } },
        { label: 'Export', icon: 'download', run: (rs) => exportCsv(rs, M) },
      ],
      empty: 'No students above the watch threshold',
    });
    care.autos(pg.body.querySelector('#wb-auto'), 'wellbeing', [
      { id: 'wb-rescore', name: 'Nightly early-warning rescoring', rule: 'Every night 11:30 pm · attendance, marks, fees and context signals', icon: 'refresh', ago: 9 * 60, last: `${V.fmt.num(list.length)} students rescored · ${newHigh.length} moved into high`, run: () => { V.log(`Early-warning rescoring run — ${list.length} students`, { module: 'wellbeing' }); return `${V.fmt.num(list.length)} students rescored · ${newHigh.length} new high-risk · owners notified`; } },
      { id: 'wb-autoassign', name: 'Auto-assign when score ≥ 70', rule: 'Lightest counsellor caseload first; class teacher as mentor when full', icon: 'user-plus', ago: 9 * 60 - 5, last: '3 cases assigned', refresh: true, run: () => { const k = unassigned.filter((s) => s.risk >= 70); k.forEach((s) => { const o = autoOwner(s); if (o) assign(s, o.staff, o.role); }); return k.length ? `${k.length} cases assigned` : 'nothing to assign — every 70+ case has an owner'; } },
      { id: 'wb-chronic', name: 'Chronic-absence alert', rule: 'Attendance under 80% → counsellor + class teacher, once a week', icon: 'clipboard-check', ago: 3 * 24 * 60, last: `${list.filter((s) => s.att < 80).length} students flagged`, run: () => { const n = list.filter((s) => s.att < 80).length; V.notify({ title: `${n} students below 80% attendance`, text: 'Counsellors and class teachers notified for a check-in this week', tone: 'warn', icon: 'heart', href: 'wellbeing' }); return `${n} students flagged · counsellors notified`; } },
    ]);
  }
  function exportCsv(rows, M) {
    const csv = ['Admission no,Name,Class,Campus,Score,Band,Top factors,Status', ...rows.map((s) => [s.admNo, s.name, care.cls(s), V.schoolOf(s.schoolId).short, s.risk, V.riskLabel(s.risk), factorsOf(s, M).slice(0, 3).map((f) => f.label).join(' / '), (M.cases.get(s.id) || {}).status || 'Unassigned'].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `early-warning-${V.iso(V.today)}.csv`; a.click();
    V.log(`Exported early-warning list (${rows.length} students)`, { module: 'wellbeing' });
    V.toast(`Exported ${rows.length} students`, { tone: 'good' });
  }

  /* ------------------------------------------------------------------ counselling */
  function tabCounsel(pg, D) {
    const can = care.can('counsel');
    const all = V.db.scope('counselSessions');
    const today = V.iso(V.today); const ws = V.iso(care.weekStart()); const we = V.iso(V.addDays(care.weekStart(), 6));
    const week = all.filter((c) => c.date >= ws && c.date <= we);
    const todays = V.sortBy(all.filter((c) => c.date === today), (c) => c.time);
    const fu = all.filter((c) => c.followUp && c.followUp <= V.iso(V.addDays(V.today, 7)) && c.followUp >= today);
    const supported = new Set(all.filter((c) => c.status === 'Completed' && c.studentId).map((c) => c.studentId)).size;
    const cs = V.db.scope('staff', (x) => x.role === 'Counsellor');
    const noShow = all.filter((c) => c.status === 'No-show');
    const refUnseen = D.high.filter((s) => s.att < 85 && !all.some((c) => c.studentId === s.id)).slice(0, 12);
    V.ai.strip(pg.ai, [
      fu.length ? { tone: 'info', text: `**${fu.length} follow-ups** fall due in the next 7 days. I can slot them into each counsellor’s free periods without clashing with pre-board invigilation.`, action: { label: 'Book follow-ups', icon: 'calendar', run: () => { fu.forEach((c, i) => { V.db.add('counselSessions', { schoolId: c.schoolId, studentId: c.studentId, counsellorId: c.counsellorId, date: c.followUp, time: ['09:25', '11:20', '12:05', '13:30'][i % 4], topic: c.topic, mode: 'In person', referral: c.referral, level: c.level, status: 'Scheduled', followUp: null, at: Date.now() }); c.followUp = null; }); V.save(); V.log(`Booked ${fu.length} counselling follow-ups`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${fu.length} follow-ups booked — invites sent to counsellors`; } } } : null,
      refUnseen.length ? { tone: 'warn', text: `**${refUnseen.length} high-risk students** with attendance under 85% have not met a counsellor this term. A first, informal check-in usually works better than a formal referral.`, action: { label: 'Offer check-ins', icon: 'heart', run: () => { refUnseen.forEach((s, i) => { const c = lightest(s.schoolId); V.db.add('counselSessions', { schoolId: s.schoolId, studentId: s.id, counsellorId: c ? c.id : null, date: V.iso(care.workday(V.addDays(V.today, 1 + (i % 3)))), time: ['10:10', '11:20', '12:05', '13:30'][i % 4], topic: 'General check-in', mode: 'In person', referral: 'Early-warning model', level: 'Standard', status: 'Scheduled', followUp: null, at: Date.now() }); }); V.log(`Offered ${refUnseen.length} informal counsellor check-ins (early-warning)`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${refUnseen.length} check-ins booked over the next three days`; } } } : null,
      noShow.length ? { tone: 'info', text: `${noShow.length} session${noShow.length > 1 ? 's were' : ' was'} missed this month. A gentle nudge through the class teacher (not a call home) keeps it low-pressure.`, action: { label: 'Send gentle nudges', icon: 'send', run: () => { V.log(`Sent ${noShow.length} gentle reschedule nudges via class teachers`, { module: 'wellbeing' }); return `${noShow.length} nudges sent via class teachers`; } } } : null,
    ].filter(Boolean));

    pg.body.innerHTML = `
      ${care.note(`Counselling records are confidential. Notes are visible only to the counsellor and the principal, and every view is written to the audit log. You are viewing as <b>${V.esc(V.role().label)}</b>${can ? '.' : ' — names and concerns are hidden.'}`, 'lock')}
      ${V.ui.kpis([
        { label: 'Sessions this week', value: week.length, sub: `${week.filter((c) => c.status === 'Completed').length} completed`, icon: 'calendar' },
        { label: 'Today', value: todays.length, sub: `${todays.filter((c) => c.status === 'Scheduled').length} still to come`, icon: 'clock' },
        { label: 'Follow-ups · 7 days', value: fu.length, sub: 'due', icon: 'refresh' },
        { label: 'Students supported', value: supported, sub: 'this term', icon: 'heart' },
        { label: 'Counsellors', value: cs.length, sub: `1 per ${V.fmt.num(D.list.length / (cs.length || 1))} students`, icon: 'users' },
      ])}
      <div class="grid g3 mt">
        ${V.ui.panel({ title: 'Today', sub: `${V.fmt.date(V.today, 'day')} · ${todays.length} session${todays.length === 1 ? '' : 's'}`, body: todays.length ? V.ui.timeline(todays.slice(0, 6).map((c) => { const s = c.studentId && V.db.get('students', c.studentId); const co = V.db.get('staff', c.counsellorId); return { time: `${c.time} · ${co ? co.name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/, '') : 'Counsellor'}${care.campus(c.schoolId)}`, title: c.group ? `Group circle · ${c.group}` : can && s ? `${s.name} (${care.cls(s)}) — ${c.topic}` : `Student ${s ? V.initials(s.name) : ''} · ${c.mode}`, tone: c.status === 'Completed' ? 'good' : '' }; })) + (todays.length > 6 ? `<p class="care-mini">+${todays.length - 6} more in the sessions list below</p>` : '') : V.ui.empty('No sessions today', 'calendar') })}
        ${V.ui.panel({ title: 'Caseload', sub: 'Open early-warning cases · sessions this week', body: '<div id="wb-load"></div>' })}
        ${V.ui.panel({ title: 'Concerns this term', sub: 'Aggregate only — no names', body: '<div id="wb-topics"></div>' })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Sessions', sub: 'Upcoming first, then the last three weeks', flush: true, right: V.ui.btn('Schedule', { kind: 'soft', size: 'sm', icon: 'plus', act: 'wb-sched' }), body: '<div id="wb-cs"></div>' })}</div>
      </div>`;
    const order = (c) => (c.date >= today && c.status === 'Scheduled' ? '0' + c.date + c.time : '1' + (99999999 - +c.date.replace(/-/g, '')) + c.time);
    const rows = V.sortBy(all.filter((c) => c.date >= V.iso(V.addDays(V.today, -21))), order);
    V.ui.table(pg.body.querySelector('#wb-cs'), {
      rows, pageSize: 10, searchKeys: can ? [(c) => { const s = c.studentId && V.db.get('students', c.studentId); return s ? s.name + ' ' + care.cls(s) : c.group || ''; }, (c) => (V.db.get('staff', c.counsellorId) || {}).name || ''] : [(c) => (V.db.get('staff', c.counsellorId) || {}).name || ''], search: can ? 'Search student or counsellor…' : 'Search counsellor…',
      filters: [{ key: 'status', label: 'Any status', options: ['Scheduled', 'Completed', 'No-show'] }, { key: 'mode', label: 'Any mode', options: MODES }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'date', label: 'When', render: (c) => `<b style="font-weight:560">${V.fmt.date(c.date, 'day')}</b><div class="muted" style="font-size:12px">${c.time} · ${V.esc(c.mode)}</div>` },
        { key: 'st', label: 'Student', render: (c) => { if (c.group) return V.ui.who(`Group ${c.group}`, `Circle time${care.campus(c.schoolId)}`); const s = V.db.get('students', c.studentId); if (!s) return '—'; return can && c.level !== 'High' || V.role().id === 'principal' ? V.ui.who(s.name, `${care.cls(s)}${care.campus(s.schoolId)}`) : care.mask(s); } },
        { key: 'co', label: 'Counsellor', render: (c) => `<span class="ink2">${V.esc((V.db.get('staff', c.counsellorId) || {}).name || '—')}</span>` },
        { key: 'topic', label: 'Concern', render: (c) => (can ? `<b style="font-weight:540">${V.esc(c.topic)}</b>${c.level === 'High' ? ' ' + V.ui.badge('High confidentiality', 'bad', { dot: false }) : ''}<div class="muted" style="font-size:12px">Referred by ${V.esc(c.referral.charAt(0).toLowerCase() + c.referral.slice(1))}</div>` : care.lock()) },
        { key: 'status', label: 'Status', render: (c) => V.ui.badge(c.status, c.status === 'Completed' ? 'good' : c.status === 'No-show' ? 'warn' : 'info') },
        { key: 'x', label: '', align: 'r', w0: true, render: (c) => (c.status === 'Scheduled' ? `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Complete', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="done"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'clock', tip: 'Reschedule +1 day', attrs: 'data-ract="move"' })}</div>` : V.ui.btn('Note', { kind: 'ghost', size: 'xs', icon: can ? 'file' : 'lock', attrs: 'data-ract="note"' })) },
      ],
      actions: {
        done: (c) => completeForm(c),
        move: (c, el, api) => { const d = care.workday(V.addDays(V.parseISO(c.date), 1)); V.db.update('counselSessions', c.id, { date: V.iso(d) }); V.log('Counselling session rescheduled (details sealed)', { module: 'wellbeing', schoolId: c.schoolId }); V.toast(`Moved to ${V.fmt.date(d, 'day')} at ${c.time} — invite updated`, { tone: 'good' }); api.refresh(); },
        note: (c) => openSession(c),
      },
      onRow: (c) => openSession(c),
      empty: 'No sessions in this period',
    });
    V.bind(D.root, { 'wb-sched': () => V.scheduleCounselling() });
    V.chart.hbar(pg.body.querySelector('#wb-load'), { items: cs.map((c, i) => { const n = V.db.all('ewsCases').filter((x) => x.owner === c.id && x.status !== 'Closed').length; const w = week.filter((x) => x.counsellorId === c.id).length; return { label: c.name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/, ''), sub: V.isGroup() ? `${V.schoolOf(c.schoolId).short} · ${n} case${n === 1 ? '' : 's'}` : `${n} case${n === 1 ? '' : 's'} · ${w} this week`, value: n + w, display: String(n + w), color: n > 16 ? 'var(--s8)' : V.chart.color(i % 8) }; }) });
    const tc = V.countBy(all.filter((c) => !c.group), (c) => c.topic);
    const tcs = V.sortBy(Object.entries(tc), (x) => -x[1]).slice(0, 7); const tTot = V.sum(Object.values(tc));
    V.chart.hbar(pg.body.querySelector('#wb-topics'), { items: tcs.map(([k, v], i) => ({ label: k, value: v, display: `${v} · ${Math.round((v / (tTot || 1)) * 100)}%`, color: V.chart.color(i) })) });
  }
  function completeForm(c) {
    const s = c.studentId && V.db.get('students', c.studentId);
    care.form({
      title: 'Complete session', sub: `${care.can('counsel') && s ? s.name + ' · ' : ''}${V.fmt.date(c.date, 'day')} ${c.time} · notes are sealed after saving`,
      voiceSample: 'calm session, talked about exam worries and sleep, agreed a revision plan, follow up next Friday',
      fields: [
        { key: 'note', label: 'Session note', type: 'textarea', required: true, value: '', placeholder: 'Calm, factual, non-judgemental — what was discussed and agreed', aliases: ['note', 'notes'] },
        { key: 'followUp', label: 'Follow-up', type: 'date', value: V.iso(care.workday(V.addDays(V.today, 7))), aliases: ['follow up', 'follow-up', 'next'] },
        { key: 'flag', label: 'Early warning', type: 'checkbox', value: false, text: 'Add a pastoral flag to the early-warning case' },
      ],
      submitLabel: 'Save & seal', submitIcon: 'lock',
      onSubmit: (v) => { V.db.update('counselSessions', c.id, { status: 'Completed', note: v.note, followUp: v.followUp || null }); if (v.flag && s) openCase(s); V.log('Counselling session completed (note sealed)', { module: 'wellbeing', schoolId: c.schoolId }); V.toast('Session completed — note sealed and encrypted', { tone: 'good' }); V.refresh(); },
    }, (text) => { const o = { note: text.charAt(0).toUpperCase() + text.slice(1) }; const m = text.match(/follow[- ]?up\s+(.+)$/i); if (m) { const d = V.ai.parseDate(m[1]); if (d) o.followUp = d; } return o; });
  }
  function openSession(c) {
    if (!care.can('counsel')) { V.log('Restricted counselling record — view blocked for role', { module: 'wellbeing', schoolId: c.schoolId }); return V.toast('Restricted — counselling notes are visible only to the counsellor and the principal. This attempt was logged.', { tone: 'warn' }); }
    const s = c.studentId && V.db.get('students', c.studentId); const co = V.db.get('staff', c.counsellorId);
    const hist = s ? V.sortBy(V.db.where('counselSessions', (x) => x.studentId === s.id), (x) => x.date) : [];
    V.log(`Viewed counselling record${s ? ' of ' + s.name : ''}`, { module: 'wellbeing', schoolId: c.schoolId });
    V.ui.drawer({
      title: c.group ? `Circle time · ${V.esc(c.group)}` : V.esc(s ? s.name : 'Session'), sub: `${s ? care.cls(s) + ' · ' : ''}${V.fmt.date(c.date, 'day')} ${c.time} · ${co ? V.esc(co.name) : ''}`,
      head: s ? V.ui.avatar(s.name, { size: 48 }) : '',
      body: `${care.note('Confidential record · your view has been logged', 'lock')}${V.ui.kv([['Concern', V.esc(c.topic)], ['Mode', V.esc(c.mode)], ['Referred by', V.esc(c.referral)], ['Confidentiality', c.level === 'High' ? V.ui.badge('High', 'bad') : 'Standard'], ['Status', V.ui.badge(c.status, c.status === 'Completed' ? 'good' : 'info')], ['Follow-up', c.followUp ? V.fmt.date(c.followUp, 'day') : '—']])}
        <h4 class="care-h">Session note</h4><div class="care-box">${c.status === 'Completed' ? V.esc(c.note || NOTES[c.topic] || NOTES['General check-in']) : '<span class="muted">Not held yet.</span>'}</div>
        ${hist.length > 1 ? `<h4 class="care-h"><span class="orb sm"></span>Across ${hist.length} sessions<span class="right">${V.ui.btn('Summarise', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'wb-sum' })}</span></h4><div class="care-box" id="wb-sumbox"><span class="muted">A short, factual summary for the next session — never shared outside the counselling team.</span></div>` : ''}`,
      actions: [{ label: 'Book follow-up', kind: 'soft', icon: 'calendar', onClick: () => s && V.scheduleCounselling({ student: s, topic: c.topic, referral: c.referral }) }, ...(c.status === 'Scheduled' ? [{ label: 'Complete', kind: 'primary', icon: 'check', onClick: () => completeForm(c) }] : [])],
      onOpen: (api) => V.bind(api.el, { 'wb-sum': async () => { const el = api.el.querySelector('#wb-sumbox'); el.innerHTML = care.shimmer; await V.ai.think(500, 900); const topics = [...new Set(hist.map((x) => x.topic))]; V.ai.typewrite(el, V.md(`**${hist.length} sessions** since ${V.fmt.date(hist[0].date, 'short')} — themes: **${topics.join(', ').toLowerCase()}**. ${s.first} has attended ${hist.filter((x) => x.status === 'Completed').length} of them and engages more in the morning slots. Attendance is ${s.att}% (${s.trend >= 0 ? 'scores steady' : 'scores dipping slightly'}). Next time: revisit the plan from the last session and ask what has helped most.`)); } }),
    });
  }
  function bookCircles(flags) {
    let n = 0;
    flags.forEach((f) => {
      const acts = V.kv('pulseActs', {}); if (acts[f.key]) return;
      const c = lightest(f.sid); const id = V.uid('cou');
      V.db.add('counselSessions', { id, schoolId: f.sid, studentId: null, group: f.cls, counsellorId: c ? c.id : null, date: V.iso(care.workday(V.addDays(V.today, 1 + (n % 3)))), time: '12:05', topic: 'General check-in', mode: 'Group circle', referral: 'Pulse check-in', level: 'Standard', status: 'Scheduled', followUp: null, at: Date.now() });
      acts[f.key] = { at: Date.now(), what: 'Circle time booked' }; n++;
    });
    V.save(); V.log(`Booked ${n} circle-time sessions after pulse dips`, { module: 'wellbeing' }); setTimeout(V.refresh, 900);
    return n;
  }

  /* ------------------------------------------------------------------ behaviour */
  function patterns(rows) {
    const out = []; const since21 = V.addDays(V.today, -21).getTime();
    const late = rows.filter((b) => b.category === 'Late to class');
    Object.entries(V.groupBy(late, (b) => `${b.schoolId}|${b.cls}|${new Date(b.at).getDay()}`)).forEach(([k, l]) => {
      if (l.length < 3) return; const [sid, cls, wd] = k.split('|');
      out.push({ id: 'late|' + k, sid, tone: 'warn', icon: 'clock', title: `${cls}${care.campus(sid)} — lateness clusters on ${DAYN[wd]}s`, text: `${l.length} late-to-class demerits on ${DAYN[wd]}s across ${new Set(l.map((x) => x.studentId)).size} students in the last month, all in the first period.`, action: 'Check bus timing & tell parents' });
    });
    Object.entries(V.groupBy(rows.filter((b) => b.category === 'Unkind words' && b.at > since21), (b) => `${b.schoolId}|${b.cls}`)).forEach(([k, l]) => {
      const n = new Set(l.map((x) => x.studentId)).size; if (l.length < 2 || n < 2) return; const [sid, cls] = k.split('|');
      out.push({ id: 'unkind|' + k, sid, tone: 'bad', icon: 'shield', title: `${cls}${care.campus(sid)} — repeated unkind-words reports`, text: `${l.length} reports involving ${n} students in three weeks. This can be early peer conflict — worth a quiet look by the anti-bullying committee.`, action: 'Refer to anti-bullying committee' });
    });
    const pts = {}; rows.filter((b) => b.kind === 'Merit').forEach((b) => { pts[b.studentId] = (pts[b.studentId] || 0) + b.points; });
    const top = V.sortBy(Object.entries(pts).filter(([, p]) => p >= 8), (x) => -x[1]).slice(0, 3).map(([id, p]) => ({ s: V.db.get('students', id), p })).filter((x) => x.s);
    if (top.length) out.push({ id: 'honour|' + top.map((x) => x.s.id).join(','), sid: top[0].s.schoolId, tone: 'good', icon: 'award', title: 'Consistent merit earners this month', text: `${top.map((x) => `${x.s.name} (${care.cls(x.s)}, +${x.p})`).join(', ')} — steady effort across subjects and games.`, action: 'Add to Principal’s Honour Roll' });
    return out;
  }
  function runPattern(p) {
    const done = V.kv('wbPatternDone', {});
    if (p.id.startsWith('unkind')) {
      const [, sid, cls] = p.id.split('|'); const sc = V.schoolOf(sid); const cs = counsellorsOf(sid);
      const inv = [...new Set(V.db.where('behaviourLog', (b) => b.schoolId === sid && b.cls === cls && b.category === 'Unkind words').map((b) => b.studentId))];
      const ref = `AB-${sc.code}-${String(V.today.getFullYear()).slice(2)}-${String(V.db.where('safeguardCases', (c) => c.schoolId === sid).length + 21).padStart(3, '0')}`;
      V.db.add('safeguardCases', { schoolId: sid, ref, type: 'Peer conflict', committee: 'Anti-Bullying Committee', severity: 'Low', stage: 'New', channel: 'Behaviour pattern (AI)', lead: cs.length ? cs[0].name : sc.principal, involved: inv, opened: Date.now(), firstAction: null, where: `Class ${cls}`, tl: [{ at: Date.now(), text: `Referred from a behaviour pattern — ${inv.length} students, unkind-words reports` }] });
      V.notify({ title: `Peer-conflict review opened · ${ref}`, text: `${cls} · referred to the anti-bullying committee`, tone: 'warn', icon: 'shield', schoolId: sid, href: 'wellbeing/safeguarding' });
      V.log(`Referred unkind-words pattern in ${cls} to the anti-bullying committee (${ref})`, { module: 'wellbeing', schoolId: sid });
      done[p.id] = { at: Date.now(), what: `Referred · ${ref}` };
    } else if (p.id.startsWith('late')) {
      V.log(`Lateness pattern (${p.title}) — transport desk asked to check bus arrival; parents informed`, { module: 'wellbeing', schoolId: p.sid });
      done[p.id] = { at: Date.now(), what: 'Transport desk & parents informed' };
    } else {
      V.log(`Added to the Principal’s Honour Roll: ${p.text.split(' — ')[0]}`, { module: 'wellbeing', schoolId: p.sid });
      V.notify({ title: 'Principal’s Honour Roll updated', text: p.text.split(' — ')[0], tone: 'good', icon: 'award', schoolId: p.sid, href: 'wellbeing/behaviour' });
      done[p.id] = { at: Date.now(), what: 'Added to Honour Roll · parents told' };
    }
    V.save();
    return done[p.id].what;
  }
  function tabBehaviour(pg, D) {
    const since = V.addDays(V.today, -30).getTime();
    const rows = V.db.scope('behaviourLog');
    const m30 = rows.filter((b) => b.at >= since);
    const merits = m30.filter((b) => b.kind === 'Merit'), dem = m30.filter((b) => b.kind === 'Demerit');
    const hp = V.kv('housePoints', {});
    const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const house = V.HOUSES.map((h) => ({ h, v: V.sum(sids, (sid) => ((hp[sid] || {})[h] || 0)) + V.sum(rows.filter((b) => b.house === h), (b) => b.points) }));
    const lead = V.sortBy(house, (x) => -x.v)[0];
    const d3 = Object.entries(V.countBy(dem, (b) => b.studentId)).filter(([, n]) => n >= 3).length;
    const pats = patterns(rows); const done = V.kv('wbPatternDone', {});
    const open = pats.filter((p) => !done[p.id]);
    V.ai.strip(pg.ai, open.slice(0, 3).map((p) => ({ tone: p.tone, text: `**${p.title}.** ${p.text}`, action: { label: p.action, icon: p.icon, run: () => { const w = runPattern(p); setTimeout(V.refresh, 900); return w; } } })));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Merits · 30 days', value: merits.length, sub: `+${V.sum(merits, (b) => b.points)} points`, icon: 'award' },
        { label: 'Demerits · 30 days', value: dem.length, sub: `${V.sum(dem, (b) => b.points)} points`, icon: 'alert' },
        { label: 'Merit : demerit', value: `${(merits.length / (dem.length || 1)).toFixed(1)} : 1`, sub: 'target 4 : 1', icon: 'scale' },
        { label: 'Leading house', value: lead.h, sub: `${V.fmt.num(lead.v)} points`, icon: 'trophy' },
        { label: '3+ demerits', value: d3, sub: 'students this month', icon: 'user' },
      ])}
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'House standings', sub: V.isGroup() ? 'All campuses combined · term to date' : 'Term to date', body: '<div id="wb-house"></div>' })}
        ${V.ui.panel({ title: 'Patterns the AI found', sub: 'From the last 30 days of merits and demerits', flush: true, body: pats.length ? `<div class="list">${pats.map((p) => `<div class="li"><span class="ico ${p.tone}">${V.icon(p.icon, 16)}</span><div class="t"><b>${V.esc(p.title)}</b><small style="white-space:normal">${V.esc(p.text)}</small></div>${done[p.id] ? V.ui.badge(done[p.id].what, 'good') : V.ui.btn(p.action, { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'wb-pat', id: p.id })}</div>`).join('')}</div>` : V.ui.empty('No patterns worth flagging this month', 'check-circle') })}
      </div>
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Merit & demerit log', sub: 'Last 30 days', flush: true, right: V.ui.btn('Record', { kind: 'soft', size: 'sm', icon: 'plus', act: 'wb-beh' }), body: '<div id="wb-bl"></div>' })}
        ${V.ui.panel({ title: V.isGroup() ? 'Merits vs demerits by campus' : 'When demerits happen', sub: V.isGroup() ? 'Last 30 days' : 'Category × weekday, last 30 days', body: '<div class="chart care-heat" id="wb-heat"></div><h4 class="care-h" style="margin-top:22px">Most common reasons</h4><div id="wb-cats"></div>' })}
      </div>`;
    const hs = V.sortBy(house, (x) => -x.v); const h30 = (h) => V.sum(m30.filter((b) => b.house === h), (b) => b.points);
    pg.body.querySelector('#wb-house').innerHTML = `<div class="list">${hs.map((x, i) => `<div class="li care-li"><span class="wb-rank" style="background:${HOUSE_COL[x.h]}">${i + 1}</span><div class="t"><b>${x.h}</b><small>${h30(x.h) >= 0 ? '+' : ''}${h30(x.h)} in the last 30 days</small></div><b class="num" style="font-size:18px;font-weight:620">${V.fmt.num(x.v)}</b>${i ? `<span class="muted num" style="font-size:12px;width:52px;text-align:right">−${V.fmt.num(hs[0].v - x.v)}</span>` : '<span style="width:52px;text-align:right">' + V.ui.badge('Lead', 'good', { dot: false }) + '</span>'}</div>`).join('')}</div>`;
    const cc = V.sortBy(Object.entries(V.countBy(m30, (b) => b.kind + '|' + b.category)), (x) => -x[1]).slice(0, 5);
    V.chart.hbar(pg.body.querySelector('#wb-cats'), { items: cc.map(([k, v]) => { const [kind, cat] = k.split('|'); return { label: cat, sub: kind, value: v, color: kind === 'Merit' ? 'var(--s3)' : 'var(--s8)' }; }) });
    if (V.isGroup()) { const mv = V.schools().map((s) => merits.filter((b) => b.schoolId === s.id).length), dv = V.schools().map((s) => dem.filter((b) => b.schoolId === s.id).length); const mx = Math.ceil(Math.max(...mv, ...dv, 5) / 10) * 10 + (Math.max(...mv, ...dv) % 10 > 6 ? 10 : 0); V.chart.bar(pg.body.querySelector('#wb-heat'), { labels: V.schools().map((s) => s.short), series: [{ name: 'Merits', values: mv, color: 'var(--s3)' }, { name: 'Demerits', values: dv, color: 'var(--s8)' }], height: 220, max: mx, yTicks: Math.min(6, mx / 10) || 4 }); }
    else { const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; const cnt = (c, d) => dem.filter((b) => b.category === c && new Date(b.at).getDay() === d + 1).length; V.chart.heat(pg.body.querySelector('#wb-heat'), { rows: DEMERIT_CATS, cols: wd, value: (ri, ci) => cnt(DEMERIT_CATS[ri], ci), max: Math.max(2, ...DEMERIT_CATS.flatMap((c) => wd.map((_, i) => cnt(c, i)))), fmt: (v) => `${v} demerit${v === 1 ? '' : 's'}` }); }
    V.ui.table(pg.body.querySelector('#wb-bl'), {
      rows: m30, pageSize: 9, searchKeys: [(b) => (V.db.get('students', b.studentId) || {}).name || '', 'cls', 'category', 'by'], search: 'Search student, class, category…',
      filters: [{ key: 'kind', label: 'Merits & demerits', options: ['Merit', 'Demerit'] }, { key: 'house', label: 'House', options: V.HOUSES }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'at', label: 'When', sort: true, render: (b) => `<b style="font-weight:560;white-space:nowrap">${V.fmt.date(b.at, 'short')}</b><div class="muted" style="font-size:12px;white-space:nowrap">${V.fmt.time(b.at)}</div>` },
        { key: 'st', label: 'Student', render: (b) => { const s = V.db.get('students', b.studentId); return s ? V.ui.who(s.name, `${b.cls} · ${b.house}${care.campus(b.schoolId)}`) : '—'; } },
        { key: 'kind', label: 'Points', sort: (b) => b.points, render: (b) => V.ui.badge(`${b.points > 0 ? '+' : '−'}${Math.abs(b.points)} ${b.kind.toLowerCase()}`, b.kind === 'Merit' ? 'good' : 'bad', { dot: false }) },
        { key: 'category', label: 'Category', render: (b) => `<span class="ink2">${V.esc(b.category)}</span>` },
        { key: 'by', label: 'By', render: (b) => `<span class="muted" style="white-space:nowrap">${V.esc(b.by)}</span>` },
        { key: 'x', label: '', align: 'r', w0: true, render: () => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Reverse (appeal upheld)', attrs: 'data-ract="rev"' }) },
      ],
      actions: { rev: async (b) => { if (!(await V.ui.confirm({ title: 'Reverse this entry?', text: `${b.kind} · ${b.category} — the house points will be adjusted and the reason logged.`, yes: 'Reverse' }))) return; V.db.remove('behaviourLog', b.id); V.log(`Reversed ${b.kind.toLowerCase()} (${b.category}) for ${(V.db.get('students', b.studentId) || {}).name || 'student'} — appeal upheld`, { module: 'wellbeing', schoolId: b.schoolId }); V.toast('Entry reversed · house points adjusted', { tone: 'good' }); V.refresh(); } },
      onRow: (b) => V.openRisk(b.studentId),
      empty: 'No entries in this period',
    });
    V.bind(D.root, { 'wb-beh': () => V.recordBehaviour(), 'wb-pat': (el) => { const p = pats.find((x) => x.id === el.dataset.id); if (!p) return; const w = runPattern(p); V.toast(`Done — ${w}`, { tone: 'ai' }); V.refresh(); } });
  }

  /* ------------------------------------------------------------------ inclusion */
  function tabInclusion(pg, D) {
    const lvl = V.role().id === 'principal' ? 'full' : ['teacher', 'warden'].includes(V.role().id) ? 'partial' : 'none';
    const plans = V.db.scope('iepPlans');
    const due = plans.filter((p) => V.daysBetween(V.today, p.review) <= 14);
    const cbseP = plans.filter((p) => p.cbse === 'Pending' || p.cbse === 'Not requested');
    const unshared = plans.filter((p) => !p.shared);
    const avg = (p) => Math.round(V.avg(p.goals, (g) => g.p));
    V.ai.strip(pg.ai, [
      due.length ? { tone: 'warn', text: `**${due.length} IEP reviews** are due within two weeks${due.some((p) => V.daysBetween(V.today, p.review) < 0) ? `, ${due.filter((p) => V.daysBetween(V.today, p.review) < 0).length} already overdue` : ''}. I can book 30-minute review slots with the special educator, class teacher and parents.`, action: { label: 'Book review meetings', icon: 'calendar', run: () => { due.forEach((p, i) => { p.review = V.iso(care.workday(V.addDays(V.today, 3 + (i % 6)))); p.booked = true; }); V.save(); V.log(`Booked ${due.length} IEP review meetings`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${due.length} review meetings booked — parents invited`; } } } : null,
      cbseP.length ? { tone: 'info', text: `**${cbseP.length} board-class learners** (Class 10/12) still need CBSE exam accommodations filed — extra time, a reader or scribe need the certificate attached before the LOC deadline.`, action: { label: 'Draft CBSE requests', icon: 'file', run: () => { cbseP.forEach((p) => { p.cbse = 'Pending'; p.cbseDraft = Date.now(); }); V.save(); V.log(`Drafted ${cbseP.length} CBSE exam-accommodation requests`, { module: 'wellbeing' }); V.notify({ title: `${cbseP.length} CBSE accommodation requests drafted`, text: 'Ready for principal signature and upload', tone: 'info', icon: 'file', href: 'wellbeing/inclusion' }); setTimeout(V.refresh, 900); return `${cbseP.length} requests drafted — awaiting signature`; } } } : null,
      unshared.length ? { tone: 'info', text: `${unshared.length} plans haven’t been shared with subject teachers yet. I can send each teacher just the accommodations — never the diagnosis.`, action: { label: 'Share accommodation sheets', icon: 'send', run: () => { unshared.forEach((p) => { p.shared = true; }); V.save(); V.log(`Shared accommodation sheets for ${unshared.length} learners with their teachers`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${unshared.length} sheets shared with subject teachers`; } } } : null,
    ].filter(Boolean));
    const who = (s) => (lvl === 'none' ? care.mask(s) : V.ui.who(s.name, `${care.cls(s)}${care.campus(s.schoolId)}`));
    const needTxt = (p) => (lvl === 'full' ? `<span class="ink2">${V.esc(p.need)}</span>` : care.lock('Learning support', 'The diagnosis is visible to the principal and the special educator'));
    pg.body.innerHTML = `
      ${lvl !== 'full' ? care.note(lvl === 'partial' ? 'You can see each learner’s <b>accommodations and goals</b> so you can teach to them. Diagnoses stay with the special educator and the principal.' : 'Inclusion records are restricted for this role — you see counts only.', 'lock') : ''}
      ${V.ui.kpis([
        { label: 'Learners with IEPs', value: plans.length, sub: `${(plans.length / (D.list.length || 1) * 100).toFixed(1)}% of students`, icon: 'users' },
        { label: 'Reviews · 14 days', value: due.length, sub: `${due.filter((p) => V.daysBetween(V.today, p.review) < 0).length} overdue`, icon: 'calendar' },
        { label: 'Avg goal progress', value: V.avg(plans, avg) / 100, fmt: 'pct', sub: 'across all IEP goals', icon: 'target' },
        { label: 'CBSE accommodations', value: plans.filter((p) => p.cbse === 'Approved').length, sub: `${cbseP.length} to file`, icon: 'file' },
        { label: 'Special educators', value: V.db.scope('staff', (x) => x.role === 'Special Educator').length, sub: `${(plans.length / (V.db.scope('staff', (x) => x.role === 'Special Educator').length || 1)).toFixed(0)} learners each`, icon: 'user' },
      ])}
      <div class="grid g2 mt">
          ${V.ui.panel({ title: 'Needs profile', sub: lvl === 'full' ? 'Primary need' : 'Aggregate only', body: lvl === 'full' ? '<div id="wb-needs"></div>' : `<div class="big-num"><b>${plans.length}</b></div><p class="muted mt-s">learners supported · ${new Set(plans.map((p) => p.need)).size} kinds of need</p>` })}
          ${V.ui.panel({ title: 'Upcoming reviews', sub: 'Special educator, class teacher and parents', body: V.ui.timeline(V.sortBy(plans, (p) => p.review).slice(0, 5).map((p) => { const s = V.db.get('students', p.studentId); return { time: `${V.fmt.date(p.review, 'day')}${V.daysBetween(V.today, p.review) < 0 ? ' · overdue' : ''}${p.booked ? ' · booked' : ''}`, title: lvl === 'none' || !s ? 'Learner review' : `${s.name} · ${care.cls(s)}${care.campus(s.schoolId)}`, tone: V.daysBetween(V.today, p.review) < 0 ? 'bad' : V.daysBetween(V.today, p.review) <= 14 ? 'warn' : '' }; })) })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Individual education plans', sub: 'NEP 2020 & RPwD Act 2016 · reviewed termly', flush: true, right: lvl === 'full' ? V.ui.btn('New IEP', { kind: 'soft', size: 'sm', icon: 'plus', act: 'wb-iep' }) : '', body: '<div id="wb-iept"></div>' })}</div>`;
    V.ui.table(pg.body.querySelector('#wb-iept'), {
      rows: V.sortBy(plans, (p) => p.review), pageSize: 10, searchKeys: lvl === 'none' ? null : [(p) => (V.db.get('students', p.studentId) || {}).name || ''], search: 'Search learner…', toolbar: lvl === 'none' ? false : undefined,
      columns: [
        { key: 'st', label: 'Learner', render: (p) => { const s = V.db.get('students', p.studentId); return s ? who(s) : '—'; } },
        { key: 'need', label: 'Need', render: needTxt },
        { key: 'acc', label: 'Accommodations', render: (p) => (lvl === 'none' ? `<span class="muted">${p.acc.length} in place</span>` : `<div class="care-chips">${p.acc.slice(0, 2).map((a) => care.chip(a)).join('')}${p.acc.length > 2 ? care.chip('+' + (p.acc.length - 2)) : ''}</div>`) },
        { key: 'goal', label: 'Goals', sort: avg, render: (p) => `<div class="row gap-s">${V.ui.progress(avg(p) / 100, { w: 64, tone: avg(p) >= 60 ? 'good' : avg(p) >= 40 ? 'warn' : 'bad' })}<span class="num">${avg(p)}%</span></div>` },
        { key: 'review', label: 'Review', sort: true, render: (p) => { const d = V.daysBetween(V.today, p.review); return `${V.fmt.date(p.review, 'short')} ${d < 0 ? V.ui.badge('Overdue', 'bad', { dot: false }) : d <= 14 ? V.ui.badge(p.booked ? 'Booked' : 'Soon', p.booked ? 'good' : 'warn', { dot: false }) : ''}`; } },
        { key: 'cbse', label: 'CBSE', render: (p) => (p.cbse ? V.ui.badge(p.cbse, p.cbse === 'Approved' ? 'good' : p.cbse === 'Pending' ? 'warn' : 'neutral') : '<span class="muted">—</span>') },
      ],
      onRow: (p) => (lvl === 'none' ? V.toast('Restricted — inclusion records are visible to teaching and pastoral roles', { tone: 'warn' }) : openIep(p, lvl)),
      empty: 'No IEPs in this scope',
    });
    if (lvl === 'full') { const nc = V.countBy(plans, (p) => p.need); V.chart.donut(pg.body.querySelector('#wb-needs'), { items: V.sortBy(Object.entries(nc), (x) => -x[1]).map(([k, v]) => ({ label: k, value: v })), size: 128, thickness: 16 }); }
    V.bind(D.root, { 'wb-iep': () => iepForm() });
  }
  function openIep(p, lvl) {
    const s = V.db.get('students', p.studentId); if (!s) return;
    const ed = V.db.get('staff', p.educatorId);
    let api0 = null;
    const draw = () => {
      const b = api0.el.querySelector('.wb-iep');
      b.innerHTML = `<div class="row wrap gap-s" style="margin-bottom:14px">${lvl === 'full' ? V.ui.badge(p.need, 'brand') : care.lock('Learning support')}${V.ui.badge(`UDID: ${p.udid}`, p.udid === 'Verified' ? 'good' : p.udid === 'Applied' ? 'warn' : 'neutral')}${p.cbse ? V.ui.badge(`CBSE: ${p.cbse}`, p.cbse === 'Approved' ? 'good' : 'warn') : ''}${V.ui.badge(p.shared ? 'Shared with teachers' : 'Not shared yet', p.shared ? 'good' : 'neutral')}</div>
        ${V.ui.kv([['Special educator', ed ? V.esc(ed.name) : '—'], ['Plan started', V.fmt.date(p.started)], ['Next review', V.fmt.date(p.review, 'day')], ['Class teacher', V.esc((V.classTeacher(s.schoolId, s.grade, s.section) || {}).name || '—')]])}
        <h4 class="care-h">Goals this term</h4>${p.goals.map((g, i) => `<div class="wb-goal"><span>${V.esc(g.g)}</span>${V.ui.progress(g.p / 100, { tone: g.p >= 60 ? 'good' : g.p >= 40 ? 'warn' : 'bad' })}<span class="row gap-s"><span class="num" style="width:36px;text-align:right">${g.p}%</span>${V.ui.btn('+10', { kind: 'soft', size: 'xs', act: 'wb-gp', attrs: `data-i="${i}"` })}</span></div>`).join('')}
        <h4 class="care-h">Accommodations</h4><div class="care-chips" style="max-width:none">${p.acc.map((a) => care.chip(a, 'info')).join('')}</div>
        <h4 class="care-h"><span class="orb sm"></span>Next-term goals<span class="right">${V.ui.btn('Suggest', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'wb-gsug' })}</span></h4><div class="care-box" id="wb-gbox"><span class="muted">Suggestions build on the goals above and the latest progress notes.</span></div>`;
    };
    api0 = V.ui.drawer({
      size: 'wide', head: V.ui.avatar(s.name, { size: 50 }), title: V.esc(s.name), sub: `${care.cls(s)} · ${V.esc(V.schoolOf(s.schoolId).short)} · individual education plan`, body: '<div class="wb-iep"></div>',
      actions: [
        ...(['10', '12'].includes(s.grade) && lvl === 'full' ? [{ label: 'CBSE letter', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => { V.ui.print('CBSE accommodation request', `<h2>${V.esc(V.schoolOf(s.schoolId).name)}, ${V.esc(V.schoolOf(s.schoolId).campus)}</h2><p style="color:#555">CBSE Affiliation ${V.schoolOf(s.schoolId).affiliation}</p><h3 style="margin:22px 0 10px">Request for exam accommodations — Class ${s.grade}</h3><table><tr><th>Candidate</th><td>${V.esc(s.name)} (${V.esc(s.admNo)})</td></tr><tr><th>Disability (RPwD Act 2016)</th><td>${V.esc(p.need)}</td></tr><tr><th>UDID / certificate</th><td>${V.esc(p.udid)}</td></tr><tr><th>Accommodations sought</th><td>${p.acc.map(V.esc).join('; ')}</td></tr></table><p style="margin-top:18px">Certified that the above candidate has been supported through an individual education plan since ${V.fmt.date(p.started)}. Medical certificate enclosed.</p><p style="margin-top:50px;display:flex;justify-content:space-between"><span>Special educator</span><span>Principal</span></p>`); p.cbse = p.cbse === 'Approved' ? 'Approved' : 'Pending'; V.save(); V.log(`Printed CBSE accommodation request for ${s.name}`, { module: 'wellbeing', schoolId: s.schoolId }); } }] : []),
        { label: p.shared ? 'Re-share with teachers' : 'Share with teachers', kind: 'soft', icon: 'send', keepOpen: true, onClick: () => { p.shared = true; V.save(); V.log(`Shared accommodations for ${s.name} with subject teachers (diagnosis withheld)`, { module: 'wellbeing', schoolId: s.schoolId }); V.toast('Accommodation sheet sent to every subject teacher — no diagnosis included', { tone: 'good' }); draw(); V.refresh(); } },
        { label: 'Book review', kind: 'primary', icon: 'calendar', keepOpen: true, onClick: () => { p.review = V.iso(care.workday(V.addDays(V.today, 5))); p.booked = true; V.save(); V.log(`IEP review booked for ${s.name}`, { module: 'wellbeing', schoolId: s.schoolId }); V.toast(`Review booked for ${V.fmt.date(p.review, 'day')} — parents and educator invited`, { tone: 'good' }); draw(); V.refresh(); } },
      ],
      onOpen: (api) => {
        api0 = api;
        V.bind(api.el, {
          'wb-gp': (el) => { const g = p.goals[+el.dataset.i]; g.p = Math.min(100, g.p + 10); V.save(); V.log(`IEP progress logged for ${s.name}: “${g.g}” → ${g.p}%`, { module: 'wellbeing', schoolId: s.schoolId }); V.toast(`Progress logged — ${g.p}%`, { tone: 'good' }); draw(); },
          'wb-gsug': async () => { const el = api.el.querySelector('#wb-gbox'); el.innerHTML = care.shimmer; await V.ai.think(600, 1000); const best = V.sortBy(p.goals, (g) => -g.p)[0], weak = V.sortBy(p.goals, (g) => g.p)[0]; V.ai.typewrite(el, `<ol class="care-steps"><li><b>Build on success</b> — “${V.esc(best.g)}” is at ${best.p}%; raise the bar slightly and fade the prompts.</li><li><b>Smaller steps</b> — split “${V.esc(weak.g)}” (${weak.p}%) into two weekly targets with a visual tracker ${V.esc(s.first)} fills in.</li><li><b>Independence</b> — practise one accommodation without adult help, e.g. asking for ${V.esc(p.acc[0].toLowerCase())} directly.</li><li><b>Home link</b> — one 10-minute routine parents can repeat, shared in ${s.boarder ? 'the Sunday call' : 'the diary'}.</li></ol>`); },
        });
        draw();
      },
    });
  }
  function iepForm() {
    const pool = scopePool(); const sid = V.activeSchoolId();
    const sample = pool.find((x) => x.schoolId === sid && x.grade === '6') || pool[0];
    const eds = V.db.scope('staff', (x) => x.role === 'Special Educator');
    care.form({
      title: 'New individual education plan', sub: 'The diagnosis stays with the special educator and principal',
      voiceSample: `New IEP for ${sample.name} ${care.cls(sample)}, dyslexia, extra time and reader in exams, review on 15 January`,
      fields: [
        { key: 'student', label: 'Learner', required: true, span: 2, placeholder: 'Name and class', aliases: ['learner', 'student'] },
        { key: 'need', label: 'Primary need', type: 'select', options: Object.keys(NEEDS), required: true, aliases: ['need'] },
        { key: 'educator', label: 'Special educator', type: 'select', options: eds.map((e) => ({ value: e.id, label: `${e.name}${care.campus(e.schoolId)}` })), value: eds[0] ? eds[0].id : '' },
        { key: 'acc', label: 'Accommodations', type: 'chips', options: ALL_ACC },
        { key: 'review', label: 'First review', type: 'date', value: V.iso(care.workday(V.addDays(V.today, 42))), aliases: ['review', 'review on'] },
        { key: 'udid', label: 'UDID card', type: 'select', options: ['Not required', 'Applied', 'Verified'], value: 'Not required' },
      ],
      submitLabel: 'Create plan', submitIcon: 'check',
      onSubmit: (v) => {
        const st = care.resolve(v.student, pool)[0]; if (!st) { V.toast(`Couldn’t find “${v.student}” — add the class`, { tone: 'warn' }); return false; }
        const n = NEEDS[v.need];
        V.db.add('iepPlans', { schoolId: st.schoolId, studentId: st.id, need: v.need, acc: v.acc && v.acc.length ? v.acc : n.acc.slice(0, 2), educatorId: v.educator, goals: n.goals.map((g) => ({ g, p: 0 })), review: v.review, started: V.iso(V.today), udid: v.udid, cbse: ['10', '12'].includes(st.grade) ? 'Not requested' : null, shared: false });
        V.log(`IEP created for ${st.name} (${care.cls(st)})`, { module: 'wellbeing', schoolId: st.schoolId });
        V.toast(`IEP created for **${st.name}** — goals pre-filled from the need profile`, { tone: 'good' }); V.refresh();
      },
    }, (text) => { const t = text.toLowerCase(); const o = {}; const st = care.resolve(text, pool)[0]; if (st) o.student = `${st.name} ${care.cls(st)}`; const nd = [[/dyslex/, 'Dyslexia (SLD)'], [/adhd|attention/, 'ADHD'], [/autis/, 'Autism (Level 1)'], [/dyscalc/, 'Dyscalculia (SLD)'], [/hearing|deaf/, 'Hearing impairment'], [/vision|sight/, 'Low vision'], [/speech|language/, 'Speech & language delay']].find(([re]) => re.test(t)); if (nd) o.need = nd[1]; const ac = ALL_ACC.filter((a) => t.includes(a.toLowerCase().split(' (')[0]) || (a.startsWith('Reader') && /reader/.test(t)) || (a.startsWith('Extra time') && /extra time/.test(t))); if (ac.length) o.acc = ac; const m = t.match(/review (?:on )?(.+)$/); if (m) { const d = V.ai.parseDate(m[1]); if (d) o.review = d; } return o; });
  }

  /* ------------------------------------------------------------------ safeguarding */
  function committee(sid) {
    const sc = V.schoolOf(sid); const r = V.seeded(V.hash('cmt' + sid));
    const cs = counsellorsOf(sid);
    let t = V.db.where('staff', (x) => x.schoolId === sid && ['PGT', 'TGT'].includes(x.role));
    if (!t.length) t = V.db.where('staff', (x) => x.schoolId === sid && x.type === 'Teaching' && !['Principal', 'Vice Principal'].includes(x.role));
    const tf = t.filter((x) => x.gender === 'F'); const tw = tf.length ? tf : t;
    const nm = (x) => (x ? x.name : '—');
    const nurse = V.db.find('staff', (x) => x.schoolId === sid && x.role === 'Nurse');
    const nextAbc = care.workday(V.addDays(V.today, 2 + (V.hash(sid) % 6))); const nextCpc = care.workday(V.addDays(V.today, 9 + (V.hash(sid) % 9)));
    return {
      abc: { next: nextAbc, members: [[sc.principal, 'Chair'], [cs[0] ? cs[0].name : '—', 'Counsellor · convenor'], [nm(r.pick(t)), 'Senior teacher'], [nm(r.pick(t)), 'Teacher'], [`Mrs. ${r.pick(V.names.women)} ${r.pick(V.names.surnames)}`, 'Parent representative'], [`${r.pick(V.names.girls)} ${r.pick(V.names.surnames)}`, 'Student council']] },
      cpc: { next: nextCpc, members: [[sc.principal, 'Chair'], [cs[cs.length - 1] ? cs[cs.length - 1].name : '—', 'Designated safeguarding lead'], [nurse ? nurse.name : '—', 'School nurse'], [nm(r.pick(tw)), 'Senior woman teacher'], [`Adv. ${r.pick(V.names.women)} ${r.pick(V.names.surnames)}`, 'Legal adviser (pro bono)']] },
    };
  }
  function tabSafe(pg, D) {
    const can = care.can('safeguard');
    const cases = V.sortBy(V.db.scope('safeguardCases'), (c) => (c.stage === 'Closed' ? 1e15 : 0) - c.opened);
    const open = cases.filter((c) => c.stage !== 'Closed');
    const fresh = open.filter((c) => !c.firstAction);
    const anon = cases.filter((c) => c.channel.startsWith('Anonymous'));
    const acted = cases.filter((c) => c.firstAction);
    const avgH = acted.length ? V.avg(acted, (c) => (c.firstAction - c.opened) / 3600e3) : 0;
    const sid = V.isGroup() ? V.activeSchoolId() : V.state.ui.school;
    const duty = V.kv('safeDuty', {});
    const busBay = cases.filter((c) => /bus/i.test(c.where || '')).length;
    V.ai.strip(pg.ai, [
      fresh.length ? { tone: 'bad', text: `**${fresh.length} report${fresh.length > 1 ? 's are' : ' is'}** waiting for a first action${fresh.some((c) => c.severity === 'High') ? ' — one is marked high severity (4-hour standard)' : ''}. I can assign the committee lead and set a meeting within 24 hours.`, action: { label: 'Assign & convene', icon: 'shield', run: () => { fresh.forEach((c) => { c.stage = 'Under review'; c.firstAction = Date.now(); c.tl.push({ at: Date.now(), text: `Lead ${c.lead} assigned; committee meeting set for tomorrow` }); }); V.save(); V.log(`First action taken on ${fresh.length} safeguarding report(s) — leads assigned, committee convened`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${fresh.length} case${fresh.length > 1 ? 's' : ''} moved to review — leads notified`; } } } : null,
      busBay && !duty[sid] ? { tone: 'warn', text: `${busBay} report${busBay > 1 ? 's' : ''} this term mention the **bus bay** after dismissal. A duty teacher there from 2:40 to 3:10 pm usually stops this quickly.`, action: { label: 'Add bus-bay duty', icon: 'users', run: () => { duty[sid] = Date.now(); V.save(); V.log('Added a duty teacher at the bus bay, 2:40–3:10 pm (safeguarding pattern)', { module: 'wellbeing', schoolId: sid }); return 'Bus-bay duty added to the roster from Monday'; } } } : null,
      { tone: 'info', text: `The anonymous channel received **${anon.length} report${anon.length === 1 ? '' : 's'}** this term. A fresh QR poster in each washroom corridor and the bus bay keeps it visible.`, action: { label: 'Print QR posters', icon: 'printer', run: () => { printPoster(); V.log('Printed anonymous-reporting QR posters', { module: 'wellbeing' }); return 'Posters sent to the printer'; } } },
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${care.note(can ? 'Cases are handled by the <b>Anti-Bullying Committee</b> and the <b>Child Protection Committee</b> (POCSO Act, 2012) as CBSE requires. Names stay hidden until you reveal them, and every reveal is logged.' : `Safeguarding cases are restricted. As <b>${V.esc(V.role().label)}</b> you can see counts and stages only — if you have a concern, use <b>Report anonymously</b> or speak to the counsellor.`, 'lock')}
      ${V.ui.kpis([
        { label: 'Open cases', value: open.length, sub: `${fresh.length} awaiting first action`, icon: 'shield' },
        { label: 'High severity', value: open.filter((c) => c.severity === 'High').length, sub: 'child protection', icon: 'alert' },
        { label: 'Avg time to first action', value: `${avgH.toFixed(0)} h`, sub: 'standard 24 h · high 4 h', icon: 'clock' },
        { label: 'Anonymous reports', value: anon.length, sub: 'this term', icon: 'lock' },
        { label: 'Closed this term', value: cases.filter((c) => c.stage === 'Closed').length, icon: 'check-circle' },
      ])}
      <div class="grid g2 mt">
          ${V.ui.panel({ title: 'Anonymous reporting', sub: 'Students scan, type, send — no login, no name', body: `<div class="wb-qr">${V.ui.qr('vidyora-speakup-' + sid, 104)}<div><b style="font-size:15px;font-weight:620">Something not okay? Tell us.</b><p class="muted" style="font-size:13px;margin:4px 0 12px">कुछ ठीक नहीं लग रहा? बताइए — नाम ज़रूरी नहीं।</p><div class="row wrap gap-s">${V.ui.btn('Report now', { kind: 'brand', size: 'sm', icon: 'shield', act: 'wb-anon' })}${V.ui.btn('Print poster', { kind: 'soft', size: 'sm', icon: 'printer', act: 'wb-poster' })}</div><p class="care-mini mt-s">Read only by the counsellor and the principal · Childline 1098 on every poster</p></div></div><div class="care-h mt" style="margin-top:22px">Where reports point to · this term</div><div id="wb-where"></div>` })}
          ${V.ui.panel({ title: 'Committees', sub: V.isGroup() ? 'Next meetings by campus' : 'Members and next meeting', flush: true, body: committeesHtml() })}
      </div>
      <div class="mt">${V.ui.panel({ title: 'Cases', sub: 'Newest first · closed cases at the end', flush: true, body: '<div id="wb-sg"></div>' })}</div>`;
    V.ui.table(pg.body.querySelector('#wb-sg'), {
      rows: cases, pageSize: 8, searchKeys: ['ref', ...(can ? ['type'] : [])], search: 'Search reference…',
      filters: [{ key: 'stage', label: 'Any stage', options: STAGES }, { key: 'severity', label: 'Any severity', options: ['High', 'Medium', 'Low'] }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      columns: [
        { key: 'ref', label: 'Reference', render: (c) => `<b style="font-weight:600;white-space:nowrap" class="num">${V.esc(c.ref)}</b><div class="muted" style="font-size:12px">${V.fmt.date(c.opened, 'short')}${care.campus(c.schoolId)}</div>` },
        { key: 'type', label: 'Type', render: (c) => (can ? `<span class="ink2">${V.esc(c.type)}</span>` : care.lock()) },
        { key: 'channel', label: 'Channel', render: (c) => `<span class="ink2">${V.esc(c.channel)}</span>` },
        { key: 'severity', label: 'Severity', render: (c) => V.ui.badge(c.severity, SEV_TONE[c.severity]) },
        { key: 'stage', label: 'Stage', render: (c) => V.ui.badge(c.stage, c.stage === 'Closed' ? 'good' : c.stage === 'New' ? 'bad' : 'info') },
        { key: 'sla', label: 'First action', render: (c) => { const lim = c.severity === 'High' ? 4 : 24; if (c.firstAction) { const h = (c.firstAction - c.opened) / 3600e3; return `<span class="${h <= lim ? 'ink2' : ''}" style="${h > lim ? 'color:var(--bad)' : ''}">${h < 1 ? '< 1' : h.toFixed(0)} h</span>`; } const w = Math.max(0, (Date.now() - c.opened) / 3600e3); return V.ui.badge(`Waiting ${w.toFixed(0)} h`, w > lim ? 'bad' : 'warn', { dot: false }); } },
      ],
      onRow: (c) => openCaseDrawer(c),
      empty: 'No safeguarding cases in this scope',
    });
    const wc = {}; cases.forEach((c) => { const w = /bus/i.test(c.where || '') ? 'Bus bay' : /washroom/i.test(c.where || '') ? 'Washroom corridor' : /whatsapp|online/i.test(c.where || '') ? 'Online / class group' : c.where || 'Not stated'; wc[w] = (wc[w] || 0) + 1; });
    V.chart.hbar(pg.body.querySelector('#wb-where'), { items: Object.entries(wc).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v], i) => ({ label: k, value: v, display: String(v), color: k === 'Bus bay' ? 'var(--s4)' : V.chart.color(i + 1) })) });
    V.bind(D.root, { 'wb-anon': () => anonForm(), 'wb-poster': () => { printPoster(); V.log('Printed anonymous-reporting QR poster', { module: 'wellbeing' }); }, 'wb-convene': (el) => { const [sid2, kind] = el.dataset.id.split('|'); const cm = committee(sid2)[kind]; V.db.add('events', { schoolId: sid2, date: V.iso(care.workday(V.addDays(V.today, 1))), time: '14:45', title: kind === 'abc' ? 'Anti-Bullying Committee meeting' : 'Child Protection Committee meeting', type: 'Meeting', venue: 'Principal’s office' }); V.log(`Convened the ${kind === 'abc' ? 'Anti-Bullying' : 'Child Protection'} Committee for tomorrow, 2:45 pm`, { module: 'wellbeing', schoolId: sid2 }); V.notify({ title: `${kind === 'abc' ? 'Anti-Bullying' : 'Child Protection'} Committee convened`, text: `Tomorrow 2:45 pm · ${cm.members.length} members invited`, tone: 'info', icon: 'calendar', schoolId: sid2, href: 'calendar' }); V.toast(`Meeting set for tomorrow 2:45 pm — ${cm.members.length} members invited`, { tone: 'good' }); } });
  }
  function committeesHtml() {
    if (V.isGroup()) return `<div class="list">${V.schools().map((sc) => { const c = committee(sc.id); const n = V.db.where('safeguardCases', (x) => x.schoolId === sc.id && x.stage !== 'Closed').length; return `<div class="li"><span class="ico">${V.icon('users', 16)}</span><div class="t"><b>${V.esc(sc.short)}</b><small>Anti-bullying ${V.fmt.date(c.abc.next, 'short')} · Child protection ${V.fmt.date(c.cpc.next, 'short')}</small></div>${V.ui.badge(`${n} open`, n ? 'warn' : 'good')}</div>`; }).join('')}</div>`;
    const sid = V.state.ui.school; const c = committee(sid);
    return `<div class="list">${[['abc', 'Anti-Bullying Committee', c.abc], ['cpc', 'Child Protection Committee', c.cpc]].map(([k, l, x]) => `<div class="li" style="align-items:flex-start"><span class="ico ${k === 'cpc' ? 'bad' : 'info'}">${V.icon('shield', 16)}</span><div class="t"><b>${l}</b><small>Next: ${V.fmt.date(x.next, 'day')} · ${x.members.length} members</small><small style="white-space:normal;margin-top:4px">${x.members.map(([n, r]) => `${V.esc(n)} <span style="opacity:.7">(${V.esc(r)})</span>`).join(' · ')}</small></div>${V.ui.btn('Convene', { kind: 'soft', size: 'xs', icon: 'calendar', act: 'wb-convene', id: `${sid}|${k}` })}</div>`).join('')}</div>`;
  }
  function printPoster() {
    const sid = V.isGroup() ? V.activeSchoolId() : V.state.ui.school; const sc = V.schoolOf(sid);
    V.ui.print('Speak up poster', `<div style="text-align:center;padding:40px 20px"><div style="font-size:13px;color:#777">${V.esc(sc.name)}, ${V.esc(sc.campus)}</div><h1 style="font-size:44px;margin:24px 0 8px;font-weight:700">Something not okay?<br>Tell us.</h1><p style="font-size:20px;color:#444">कुछ ठीक नहीं लग रहा? बताइए — नाम ज़रूरी नहीं।</p><div style="margin:30px auto;display:inline-block">${V.ui.qr('vidyora-speakup-' + sid, 220)}</div><p style="font-size:16px">Scan · type what happened · send. No name needed.</p><p style="font-size:13px;color:#777;margin-top:16px">Read only by the school counsellor and the principal. If someone is in danger right now, tell any teacher or call Childline 1098.</p></div>`);
  }
  function openCaseDrawer(c) {
    if (!care.can('safeguard')) { V.log(`Restricted safeguarding case ${c.ref} — view blocked for role`, { module: 'wellbeing', schoolId: c.schoolId }); return V.toast('Restricted — only the principal can open safeguarding cases. The attempt was logged.', { tone: 'warn' }); }
    V.log(`Opened safeguarding case ${c.ref}`, { module: 'wellbeing', schoolId: c.schoolId });
    let revealed = false;
    const draw = (api) => {
      const inv = c.involved.map((id) => V.db.get('students', id)).filter(Boolean);
      api.el.querySelector('.wb-case').innerHTML = `
        <div class="row wrap gap-s" style="margin-bottom:14px">${V.ui.badge(c.severity + ' severity', SEV_TONE[c.severity])}${V.ui.badge(c.committee, 'info')}${V.ui.badge(c.channel, 'neutral')}</div>
        <h4 class="care-h">Stage</h4>${V.ui.seg(STAGES, c.stage, 'wb-stage')}
        <div class="grid g2 mt" style="gap:22px">${V.ui.kv([['Type', V.esc(c.type)], ['Where', V.esc(c.where || '—')], ['Lead', V.esc(c.lead)], ['Opened', V.fmt.dt(c.opened)]])}<div><b style="font-size:13px">People involved</b><div class="list mt-s">${inv.length ? inv.map((s) => `<div class="li care-li">${revealed ? V.ui.who(s.name, care.cls(s)) : care.mask(s)}</div>`).join('') : '<p class="muted" style="font-size:13px">Not identified yet — anonymous report</p>'}</div>${inv.length && !revealed ? V.ui.btn('Reveal names (logged)', { kind: 'ghost', size: 'xs', icon: 'eye', act: 'wb-reveal' }) : ''}</div></div>
        ${c.detail ? `<h4 class="care-h">What was reported</h4><div class="care-box">${V.esc(c.detail)}</div>` : ''}
        <h4 class="care-h">Timeline</h4>${V.ui.timeline(c.tl.map((x) => ({ time: V.fmt.dt(x.at), title: x.text })))}
        <h4 class="care-h"><span class="orb sm"></span>Note to parents<span class="right">${V.ui.btn('Draft', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'wb-pdraft' })}</span></h4><div class="care-box" id="wb-pd"><span class="muted">A calm, factual note — no blame, no other child’s name.</span></div>`;
    };
    V.ui.drawer({
      size: 'wide', title: V.esc(c.ref), sub: `${V.esc(c.committee)} · ${V.esc(V.schoolOf(c.schoolId).short)} · confidential`,
      head: `<span class="ico bad" style="width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:var(--bad-soft);color:var(--bad)">${V.icon('shield', 22)}</span>`,
      body: '<div class="wb-case"></div>',
      actions: [
        ...(c.committee.startsWith('Anti') ? [{ label: 'Escalate to CPC', kind: 'ghost', icon: 'alert', keepOpen: true, onClick: (api) => { c.committee = 'Child Protection Committee'; c.severity = 'High'; c.tl.push({ at: Date.now(), text: 'Escalated to the Child Protection Committee' }); V.save(); V.log(`Escalated ${c.ref} to the Child Protection Committee`, { module: 'wellbeing', schoolId: c.schoolId }); V.notify({ title: `${c.ref} escalated`, text: 'Now with the Child Protection Committee', tone: 'bad', icon: 'shield', schoolId: c.schoolId, href: 'wellbeing/safeguarding' }); V.toast('Escalated — designated safeguarding lead notified', { tone: 'warn' }); draw(api); V.refresh(); } }] : []),
        { label: 'Add note', kind: 'soft', icon: 'edit', keepOpen: true, onClick: (api) => care.form({ title: `Add to ${c.ref}`, voiceSample: 'met both students separately, both calm, agreed to sit apart in the bus for two weeks', fields: [{ key: 'text', label: 'What happened / what was agreed', type: 'textarea', required: true, aliases: ['note'] }], submitLabel: 'Add', onSubmit: (v) => { c.tl.push({ at: Date.now(), text: v.text }); if (!c.firstAction) c.firstAction = Date.now(); V.save(); V.log(`Note added to ${c.ref}`, { module: 'wellbeing', schoolId: c.schoolId }); V.toast('Note added to the case timeline', { tone: 'good' }); draw(api); } }, (t) => ({ text: t.charAt(0).toUpperCase() + t.slice(1) })) },
        { label: c.stage === 'Closed' ? 'Reopen' : 'Close case', kind: 'primary', icon: c.stage === 'Closed' ? 'refresh' : 'check', onClick: () => { const to = c.stage === 'Closed' ? 'Under review' : 'Closed'; c.stage = to; c.tl.push({ at: Date.now(), text: to === 'Closed' ? 'Closed — support plan complete; check-in scheduled in three weeks' : 'Reopened for review' }); V.save(); V.log(`${to === 'Closed' ? 'Closed' : 'Reopened'} safeguarding case ${c.ref}`, { module: 'wellbeing', schoolId: c.schoolId }); V.toast(`${c.ref} ${to === 'Closed' ? 'closed' : 'reopened'}`, { tone: 'good' }); V.refresh(); } },
      ],
      onOpen: (api) => {
        V.bind(api.el, {
          'wb-stage': (el) => { const to = el.dataset.v; if (to === c.stage) return; c.stage = to; if (!c.firstAction) c.firstAction = Date.now(); c.tl.push({ at: Date.now(), text: `Moved to “${to}”` }); V.save(); V.log(`${c.ref} moved to ${to}`, { module: 'wellbeing', schoolId: c.schoolId }); V.toast(`${c.ref} → ${to}`, { tone: 'good' }); draw(api); V.refresh(); },
          'wb-reveal': () => { revealed = true; V.log(`Revealed identities in safeguarding case ${c.ref}`, { module: 'wellbeing', schoolId: c.schoolId }); V.toast('Names revealed — this access is in the audit log', { tone: 'warn' }); draw(api); },
          'wb-pdraft': async () => { const el = api.el.querySelector('#wb-pd'); el.innerHTML = care.shimmer; await V.ai.think(600, 1000); V.ai.typewrite(el, V.md(`Dear parent, we are writing to let you know about something your child was part of at school this week${c.where ? ` (${String(c.where).toLowerCase()})` : ''}. Your child is safe. Our counsellor has spoken with the children involved, calmly and separately, and we have agreed simple steps so that everyone feels comfortable at school. We would value a short conversation with you — please choose a time that suits you on the parent app. **We are not looking to blame anyone; we want every child to feel safe.** — ${c.lead}, on behalf of the ${c.committee}`)); },
        });
        draw(api);
      },
    });
  }

  /* ------------------------------------------------------------------ pulse */
  function moodAt(sid, g, sec, w) {
    const r = V.seeded(V.hash(`pulse|${sid}|${g}|${sec}|${w}`));
    const gi = V.gradeIndex(g);
    let v = 3.95 + r.gauss(0, 0.12) - (gi >= 13 ? 0.2 : gi >= 11 ? 0.08 : 0) + (gi <= 5 ? 0.12 : 0);
    const k = `${sid}|${g}|${sec}`;
    if (PULSE_DROPS[k] && w === 7) v -= PULSE_DROPS[k];
    if (sid === 'lko' && w >= 5) v += 0.1 * (w - 4);
    return V.clamp(v, 1.6, 4.85);
  }
  function pulseData() {
    const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
    const secs = sids.flatMap((sid) => V.sectionsOf(sid).map((x) => ({ sid, grade: x.grade, section: x.section, key: `${sid}|${x.grade}|${x.section}` })));
    const flags = [];
    secs.forEach((x) => { const now = moodAt(x.sid, x.grade, x.section, 7), prev = moodAt(x.sid, x.grade, x.section, 6); if (prev - now >= 0.5) flags.push({ key: x.key, sid: x.sid, cls: V.fmt.cls(x.grade, x.section), label: `${V.fmt.cls(x.grade, x.section)}${V.isGroup() ? ' (' + V.schoolOf(x.sid).short + ')' : ''}`, now, prev, d: prev - now, grade: x.grade }); });
    flags.sort((a, b) => b.d - a.d);
    return { sids, secs, flags };
  }
  function tabPulse(pg, D) {
    const P = D.pulse; const can = care.can('counsel');
    const ws = care.weekStart(); const wk = V.iso(ws);
    const weeks = Array.from({ length: 8 }, (_, i) => V.addDays(ws, -7 * (7 - i)));
    const cols = weeks.map((d, i) => (i === 7 ? 'This wk' : V.fmt.date(d, 'short')));
    const avgAt = (secs, w) => V.avg(secs, (x) => moodAt(x.sid, x.grade, x.section, w));
    const rowsDef = V.isGroup() ? [...V.schools().map((s) => ({ label: `${s.short} (all)`, secs: P.secs.filter((x) => x.sid === s.id) })), ...P.flags.slice(0, 5).map((f) => ({ label: f.label, secs: P.secs.filter((x) => x.key === f.key) }))] : V.school().grades.filter((g) => V.gradeIndex(g) >= 3).map((g) => ({ label: V.fmt.grade(g), secs: P.secs.filter((x) => x.grade === g) }));
    const rate = (x) => 0.78 + (V.hash(x.key + wk) % 18) / 100;
    const respRate = V.avg(P.secs, rate);
    const idx = avgAt(P.secs, 7), idxPrev = avgAt(P.secs, 6);
    const acts = V.kv('pulseActs', {});
    const talk = D.list.filter((s) => V.gradeIndex(s.grade) >= 6 && V.hash(s.id + 'talk' + wk) % 1000 < 4);
    const talkOpen = talk.filter((s) => !acts['talk|' + s.id]);
    const buckets = [0, 0, 0, 0, 0];
    P.secs.forEach((x) => { const m = moodAt(x.sid, x.grade, x.section, 7); const n = Math.round(24 * rate(x)); const w = [1, 2, 3, 4, 5].map((k) => Math.exp(-((k - m) ** 2) / 0.9)); const tot = V.sum(w); w.forEach((v, i) => { buckets[i] += (n * v) / tot; }); });
    const best = V.sortBy(rowsDef, (r) => -(avgAt(r.secs, 7) - avgAt(r.secs, 4)))[0];
    V.ai.strip(pg.ai, [
      P.flags.length ? { tone: 'warn', text: `**${P.flags[0].label}** dropped from ${P.flags[0].prev.toFixed(1)} to **${P.flags[0].now.toFixed(1)}** this week${['10', '12'].includes(P.flags[0].grade) ? ' — pre-boards start Monday' : P.flags[0].sid === 'ddn' ? ' — the first long weekend away from home for many boarders' : ''}. ${P.flags.length > 1 ? `${P.flags.length - 1} other class${P.flags.length > 2 ? 'es' : ''} also dipped by half a point or more.` : ''}`, action: { label: 'Book circle time for all', icon: 'users', run: () => `${bookCircles(P.flags)} circle-time sessions booked` } } : null,
      talkOpen.length ? { tone: 'info', text: `**${talkOpen.length} students** tapped “I’d like to talk to someone” this week. Each will get a private slot with a counsellor within 48 hours — the class teacher is not told why.`, action: { label: 'Assign counsellors', icon: 'heart', run: () => { talkOpen.forEach((s, i) => { const c = lightest(s.schoolId); V.db.add('counselSessions', { schoolId: s.schoolId, studentId: s.id, counsellorId: c ? c.id : null, date: V.iso(care.workday(V.addDays(V.today, 1 + (i % 2)))), time: ['10:10', '11:20', '12:05', '13:30'][i % 4], topic: 'General check-in', mode: 'In person', referral: 'Pulse check-in', level: 'High', status: 'Scheduled', followUp: null, at: Date.now() }); acts['talk|' + s.id] = { at: Date.now() }; }); V.save(); V.log(`${talkOpen.length} “want to talk” requests assigned to counsellors`, { module: 'wellbeing' }); setTimeout(V.refresh, 900); return `${talkOpen.length} private slots booked within 48 hours`; } } } : null,
      best ? { tone: 'good', text: `**${best.label}** has risen ${(avgAt(best.secs, 7) - avgAt(best.secs, 4)).toFixed(1)} points over three weeks${best.label.includes('Lucknow') || (V.school() && V.school().id === 'lko') ? ' since the buddy-bench pilot started' : ''}. Worth sharing what changed with the other ${V.isGroup() ? 'campuses' : 'classes'}.`, action: { label: 'Share the practice', icon: 'send', run: () => { V.log(`Shared wellbeing practice from ${best.label} with other ${V.isGroup() ? 'campuses' : 'classes'}`, { module: 'wellbeing' }); V.notify({ title: 'Wellbeing practice shared', text: `What worked in ${best.label} — shared with heads of wellbeing`, tone: 'good', icon: 'heart', href: 'wellbeing/pulse' }); return 'Shared with heads of wellbeing'; } } } : null,
    ].filter(Boolean));
    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Response rate', value: respRate, fmt: 'pct', sub: 'Friday check-in, classes 4+', icon: 'smile' },
        { label: 'Mood index', value: `${idx.toFixed(2)} / 5`, delta: `${(idx - idxPrev >= 0 ? '+' : '')}${(idx - idxPrev).toFixed(2)} vs last week`, tone: idx >= idxPrev ? 'good' : 'bad', icon: 'heart' },
        { label: 'Sudden drops', value: P.flags.length, sub: 'classes down 0.5+', icon: 'trending-down' },
        { label: '“Want to talk”', value: talk.length, sub: `${talkOpen.length} not yet assigned`, icon: 'message' },
        { label: 'Circle times booked', value: Object.keys(acts).filter((k) => !k.startsWith('talk|')).length, icon: 'users' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Weekly mood check-in', sub: `${V.isGroup() ? 'Campus averages and the classes that dipped' : 'Average by class'}, last 8 weeks · mood 1–5, hover for the score`, right: V.ui.btn('Send this week’s check-in', { kind: 'soft', size: 'sm', icon: 'send', act: 'wb-send' }), body: '<div id="wb-heatp" class="care-heat"></div>' })}
        ${V.ui.panel({ title: 'Mood this week', sub: `${V.fmt.num(V.sum(buckets))} responses`, body: '<div id="wb-moods"></div>' })}
      </div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Sudden drops', sub: 'Classes whose average fell by 0.5 or more since last week', flush: true, body: P.flags.length ? `<div class="list">${P.flags.map((f, i) => `<div class="li"><span class="ico warn">${V.icon('trending-down', 16)}</span><div class="t"><b>${V.esc(f.label)}</b><small>${f.prev.toFixed(1)} → ${f.now.toFixed(1)} · ${V.esc(['10', '12'].includes(f.grade) ? 'Comments mention pre-board pressure' : f.sid === 'ddn' ? 'Several boarders mention missing home' : PULSE_THEMES[(V.hash(f.key) + i) % PULSE_THEMES.length])}</small></div>${V.ui.badge('−' + f.d.toFixed(1), 'bad', { dot: false })}${acts[f.key] ? V.ui.badge('Circle booked', 'good') : V.ui.btn('Circle time', { kind: 'ai', size: 'xs', icon: 'users', act: 'wb-circle', id: f.key })}</div>`).join('')}</div>` : V.ui.empty('No sudden drops this week', 'check-circle') })}
        ${V.ui.panel({ title: '“I’d like to talk to someone”', sub: can ? 'Private requests from this week’s check-in' : 'Names are visible to counsellors and the principal only', flush: true, body: talk.length ? `<div class="list">${talk.slice(0, 8).map((s) => `<div class="li">${can ? V.ui.who(s.name, `${care.cls(s)}${care.campus(s.schoolId)}`) : care.mask(s)}<span class="right"></span>${acts['talk|' + s.id] ? V.ui.badge('Slot booked', 'good') : V.ui.btn('Assign', { kind: 'soft', size: 'xs', icon: 'heart', act: 'wb-talk', id: s.id })}</div>`).join('')}</div>` : V.ui.empty('No requests this week', 'smile') })}
      </div>`;
    V.chart.heat(pg.body.querySelector('#wb-heatp'), { rows: rowsDef.map((r) => r.label), cols, value: (ri, ci) => avgAt(rowsDef[ri].secs, ci), min: 3.1, max: 4.3, fmt: (v) => v.toFixed(2) + ' / 5' });
    V.chart.donut(pg.body.querySelector('#wb-moods'), { items: [['Great', 'var(--s3)'], ['Good', 'var(--s1)'], ['Okay', 'var(--s4)'], ['Low', 'var(--s2)'], ['Struggling', 'var(--s8)']].map(([l, c], i) => ({ label: l, value: Math.round(buckets[4 - i]), color: c })), size: 140, thickness: 18, center: { value: idx.toFixed(1), label: 'of 5' } });
    V.bind(D.root, {
      'wb-circle': (el) => { const f = P.flags.find((x) => x.key === el.dataset.id); if (!f) return; const n = bookCircles([f]); V.toast(n ? `Circle time booked for **${f.label}** — counsellor + class teacher, 25 minutes` : 'Already booked', { tone: 'good' }); },
      'wb-talk': (el) => { const s = V.db.get('students', el.dataset.id); if (!s) return; const c = lightest(s.schoolId); V.db.add('counselSessions', { schoolId: s.schoolId, studentId: s.id, counsellorId: c ? c.id : null, date: V.iso(care.workday(V.addDays(V.today, 1))), time: '11:20', topic: 'General check-in', mode: 'In person', referral: 'Pulse check-in', level: 'High', status: 'Scheduled', followUp: null, at: Date.now() }); acts['talk|' + s.id] = { at: Date.now() }; V.save(); V.log('“Want to talk” request assigned to a counsellor (identity sealed)', { module: 'wellbeing', schoolId: s.schoolId }); V.toast(`Private slot booked with ${c ? c.name : 'the counsellor'} tomorrow, 11:20`, { tone: 'good' }); V.refresh(); },
      'wb-send': () => { V.kvSet('pulseSent', Date.now()); V.log(`Weekly mood check-in sent to ${V.fmt.num(P.secs.length)} classes (student app; teacher-led for classes below 4)`, { module: 'wellbeing' }); V.toast(`Check-in sent to ${P.secs.length} classes — results by 4 pm`, { tone: 'good' }); },
    });
  }

  /* ================================================================== intents */
  const scopeName = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  V.ai.intent({ id: 'wellbeing-why', priority: 69,
    match: (t) => { if (!/\bwhy\b/.test(t) || !/\b(risk|flagged|flag|early warning|struggling|watch ?list)\b/.test(t)) return null; const hits = care.resolve(t.replace(/\b(why|is|risk|at|flagged|flag|early|warning|struggling|watch|list|high)\b/g, ' ')); return hits.length ? { s: hits[0] } : null; },
    run: ({ s }) => {
      const M = maps(); const fs = factorsOf(s, M);
      const top = fs.filter((f) => f.k !== 'counsel').slice(0, 2);
      return {
        text: `**${s.name}** (${care.cls(s)}, ${V.schoolOf(s.schoolId).short}) scores **${s.risk}** — ${V.riskLabel(s.risk).toLowerCase()} risk. ${top.length ? `Mainly ${top.map((f) => `${f.label.toLowerCase()} (${f.detail})`).join(' and ')}.` : 'Several small signals together.'} ${M.cases.get(s.id) ? `Owner: ${M.cases.get(s.id).ownerName}, status ${M.cases.get(s.id).status.toLowerCase()}.` : 'No owner yet.'}`,
        hi: `**${s.name}** का जोखिम स्कोर **${s.risk}** है — मुख्य कारण: ${top.length ? top.map((f) => ({ att: 'उपस्थिति में गिरावट', marks: 'अंकों में गिरावट', level: 'कम अंक', fee: 'फीस का दबाव', beh: 'व्यवहार', health: 'बार-बार डिस्पेंसरी जाना' }[f.k] || f.label)).join(' और ') : 'कई छोटे संकेत'}।`,
        actions: [{ label: 'Open early-warning case', icon: 'heart', run: () => V.openRisk(s.id) }, { label: 'Schedule counselling', icon: 'calendar', run: () => V.scheduleCounselling({ student: s, referral: 'Early-warning model' }) }],
      };
    } });
  V.ai.intent({ id: 'wellbeing-counsel', priority: 71,
    match: (t) => (/\b(counsell?ing|counsell?or|counsel)\b|काउंसलिंग|परामर्श/.test(t) ? true : null),
    run: (_, t) => {
      if (/\b(schedule|book|set up|arrange|fix)\b/.test(t)) {
        const s = care.resolve(t)[0];
        return { text: s ? `Opening a counselling booking for **${s.name}** (${care.cls(s)}) with the counsellor who has the lightest week.` : 'Opening the counselling booking form — say the student’s name and class.', hi: 'काउंसलिंग सत्र बुक करने का फ़ॉर्म खोल रहा हूँ।', actions: [{ label: 'Open booking form', icon: 'calendar', run: () => V.scheduleCounselling(s ? { student: s } : {}) }] };
      }
      const all = V.db.scope('counselSessions'); const td = V.sortBy(all.filter((c) => c.date === V.iso(V.today)), (c) => c.time);
      const can = care.can('counsel');
      return {
        text: `**${td.length} counselling session${td.length === 1 ? '' : 's'}** today ${scopeName()}, ${td.filter((c) => c.status === 'Scheduled').length} still to come. ${all.filter((c) => c.followUp && c.followUp >= V.iso(V.today)).length} follow-ups are pending this term.${can ? '' : ' Names and concerns are hidden for your role.'}`,
        hi: `आज **${td.length} काउंसलिंग सत्र** हैं।`,
        list: td.slice(0, 6).map((c) => { const s = c.studentId && V.db.get('students', c.studentId); const co = V.db.get('staff', c.counsellorId); return { title: c.group ? `Circle time · ${c.group}` : can && s ? `${s.name} · ${care.cls(s)}` : `Student ${s ? V.initials(s.name) : ''} (restricted)`, sub: `${c.time} · ${co ? co.name : ''} · ${c.status}`, icon: 'heart', tone: c.status === 'Completed' ? 'good' : 'info' }; }),
        actions: [{ label: 'Open counselling', go: 'wellbeing/counselling' }, { label: 'Schedule a session', icon: 'calendar', run: () => V.scheduleCounselling() }],
      };
    } });
  V.ai.intent({ id: 'wellbeing-pulse', priority: 62,
    match: (t) => (/\b(mood|pulse|wellbeing check|how are (the )?(students|kids|children) feeling|happiness index)\b|मूड/.test(t) ? true : null),
    run: () => {
      const P = pulseData(); const idx = V.avg(P.secs, (x) => moodAt(x.sid, x.grade, x.section, 7));
      return { text: `This week’s mood index ${scopeName()} is **${idx.toFixed(2)} / 5**. ${P.flags.length ? `**${P.flags.length} class${P.flags.length > 1 ? 'es' : ''}** dropped sharply — biggest: ${P.flags.slice(0, 3).map((f) => `${f.label} (${f.prev.toFixed(1)} → ${f.now.toFixed(1)})`).join(', ')}.` : 'No sudden drops.'}`, hi: `इस हफ़्ते का मूड इंडेक्स **${idx.toFixed(2)} / 5** है। ${P.flags.length} कक्षाओं में अचानक गिरावट दिखी।`, list: P.flags.slice(0, 5).map((f) => ({ title: f.label, sub: `${f.prev.toFixed(1)} → ${f.now.toFixed(1)}`, icon: 'trending-down', tone: 'warn' })), actions: [{ label: 'Open pulse', go: 'wellbeing/pulse' }, ...(P.flags.length ? [{ label: 'Book circle time', icon: 'users', run: () => { const n = bookCircles(P.flags); V.toast(`${n} circle-time sessions booked`, { tone: 'good' }); } }] : [])] };
    } });
  V.ai.intent({ id: 'wellbeing-houses', priority: 61,
    match: (t) => (/\b(house points?|leading house|which house|merits?|demerits?|house standings?)\b/.test(t) ? true : null),
    run: () => {
      const hp = V.kv('housePoints', {}); const rows = V.db.scope('behaviourLog'); const sids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
      const h = V.sortBy(V.HOUSES.map((x) => ({ h: x, v: V.sum(sids, (sid) => ((hp[sid] || {})[x] || 0)) + V.sum(rows.filter((b) => b.house === x), (b) => b.points) })), (x) => -x.v);
      return { text: `**${h[0].h}** leads the house table ${scopeName()} with **${V.fmt.num(h[0].v)}** points, ahead of ${h.slice(1).map((x) => `${x.h} (${V.fmt.num(x.v)})`).join(', ')}.`, hi: `**${h[0].h}** हाउस **${V.fmt.num(h[0].v)}** अंकों के साथ सबसे आगे है।`, actions: [{ label: 'Open behaviour', go: 'wellbeing/behaviour' }, { label: 'Record a merit', icon: 'award', run: () => V.recordBehaviour() }] };
    } });

  /* ================================================================== register */
  (V.live = V.live || []).push(() => {
    const owned = new Set(V.db.all('ewsCases').filter((c) => c.status !== 'Closed').map((c) => c.studentId));
    const s = V.sortBy(V.db.where('students', (x) => x.status === 'Active' && x.risk >= 62 && V.gradeIndex(x.grade) >= 3 && !owned.has(x.id)), () => Math.random())[0];
    if (!s || Math.random() < 0.5) return null;
    return { title: `Early warning: ${s.name} needs a check-in`, text: `${care.cls(s)} · attendance ${s.att}% · score ${s.risk} — no owner yet`, tone: 'warn', icon: 'heart', schoolId: s.schoolId, href: 'wellbeing' };
  });
  V.register({
    id: 'wellbeing', title: 'Wellbeing', group: 'students', icon: 'heart', order: 4,
    aliases: ['wellbeing', 'well-being', 'early warning', 'counselling', 'counseling', 'counsellor', 'behaviour', 'house points', 'safeguarding', 'anti-bullying', 'bullying', 'pulse', 'mood', 'sen', 'iep', 'inclusion', 'at risk'],
    badge: () => { const owned = new Set(V.db.all('ewsCases').filter((c) => c.status !== 'Closed').map((c) => c.studentId)); const n = V.db.scope('students', (s) => s.status === 'Active' && s.risk >= 60 && V.gradeIndex(s.grade) >= 3 && !owned.has(s.id)).length; return n || null; },
    seed, render,
    search: (q) => {
      const out = V.db.scope('students', (s) => s.status === 'Active' && s.risk >= 35 && s.name.toLowerCase().includes(q)).slice(0, 4).map((s) => ({ title: s.name, sub: `Early warning · score ${s.risk} · ${care.cls(s)}`, icon: 'heart', run: () => { V.go('wellbeing'); setTimeout(() => V.openRisk(s.id), 120); } }));
      if (care.can('safeguard')) V.db.scope('safeguardCases', (c) => c.ref.toLowerCase().includes(q)).slice(0, 3).forEach((c) => out.push({ title: c.ref, sub: `Safeguarding · ${c.stage}`, icon: 'shield', run: () => { V.go('wellbeing/safeguarding'); setTimeout(() => openCaseDrawer(c), 120); } }));
      return out;
    },
    quick: [
      { label: 'Schedule counselling session', icon: 'calendar', run: () => V.scheduleCounselling() },
      { label: 'Record merit or demerit', icon: 'award', run: () => V.recordBehaviour() },
      { label: 'Report a concern anonymously', icon: 'shield', run: () => anonForm() },
    ],
  });
})();

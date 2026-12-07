/* Automations — trigger → condition → action rules that run on live school data.
   Rules tab (toggle, visual flow, edit, dry-run on live data, execute), natural-language builder with voice,
   and a run history with outcomes, errors and retries. Exposes V.automationMatch(ruleOrKind) → matched records. */
(function () {
  'use strict';
  const V = window.V;
  /** Demo clock: V.today with the current time of day, so new records agree with seeded data and V.fmt.rel. */
  const nowMs = () => V.nowAt().getTime();
  const M = 'automations';
  const B = (l, o) => V.ui.btn(l, o);

  /* ------------------------------------------------------------ rule kinds
     Each kind knows its trigger, the conditions (parameterised by p), default actions and how to match live data. */
  const K = {
    abs3: { area: 'Attendance', icon: 'check-circle', trig: 'Student marked absent', sched: 'Daily at 10:30', p: 3, unit: 'days in a row', name: (p) => `${p} consecutive absences → call parent`, conds: (p) => [`Absent ${p} school days in a row`, 'No approved leave on record'], acts: ['IVR call to parent in their language', 'Counsellor follow-up task', 'Inform class teacher'], owner: 'Counsellor', mins: 12, month: 22, per: [5, 14] },
    fee15: { area: 'Fees', icon: 'wallet', trig: 'Fee instalment overdue', sched: 'Daily at 09:00', p: 15, unit: 'days overdue', name: (p) => `Fee overdue ${p} days → WhatsApp + late fee`, conds: (p) => [`Overdue ${p} days or more`, 'No concession or payment plan'], acts: ['WhatsApp reminder with UPI link', 'Apply late fee of ₹500', 'Copy to accounts desk'], owner: 'Accountant', mins: 6, month: 22, per: [9, 28] },
    busdelay: { area: 'Transport', icon: 'bus', trig: 'Bus GPS running late', sched: 'Live (GPS)', p: 10, unit: 'minutes late', name: (p) => `Bus delayed > ${p} min → alert remaining stops`, conds: (p) => [`More than ${p} minutes behind schedule`, 'Stops not yet reached'], acts: ['SMS + app push to parents at remaining stops', 'Alert transport manager'], owner: 'Transport Manager', mins: 3, month: 38, per: [1, 3] },
    overspeed: { area: 'Transport', icon: 'gauge', trig: 'GPS speed reading', sched: 'Live (GPS)', p: 35, unit: 'km/h', name: (p) => `Speed above ${p} km/h → warn driver`, conds: (p) => [`Speed over ${p} km/h`, 'Students on board or inside a school zone'], acts: ['Voice alert to driver', 'Alert transport manager', 'Log in driver record'], owner: 'Transport Manager', mins: 5, month: 14, per: [1, 2] },
    visitor2h: { area: 'Security', icon: 'door', trig: 'Visitor checked in at gate', sched: 'Every 15 minutes', p: 2, unit: 'hours on campus', name: (p) => `Visitor on campus > ${p} h → alert guard`, conds: (p) => [`Still on campus after ${p} hours`, 'No escort extension by host'], acts: ['Alert gate guard', 'Ping host staff member'], owner: 'Security Supervisor', mins: 4, month: 26, per: [1, 3] },
    docexp: { area: 'Compliance', icon: 'file', trig: 'Certificate or bus paper nearing expiry', sched: 'Daily at 08:00', p: 30, unit: 'days to expiry', name: (p) => `Document expires in ${p} days → notify estate manager`, conds: (p) => [`Expires within ${p} days`, 'No renewal uploaded yet'], acts: ['Notify estate manager', 'Create renewal task', 'E-mail principal at 7 days'], owner: 'Estate Manager', mins: 20, month: 22, per: [1, 3] },
    marks15: { area: 'Academics', icon: 'trending-down', trig: 'Assessment marks published', sched: 'On marks upload', p: 15, unit: '% drop', name: (p) => `Marks drop > ${p}% → schedule parent meeting`, conds: (p) => [`Score fell more than ${p}% from last term`, 'Not already on a support plan'], acts: ['Book parent–teacher meeting', 'Remedial plan task for subject teacher'], owner: 'Coordinator', mins: 15, month: 3, per: [12, 30] },
    lowstock: { area: 'Inventory', icon: 'package', trig: 'Stock level changes', sched: 'Hourly', p: 0, unit: '', name: () => 'Stock below reorder level → draft PO', conds: () => ['Quantity at or below reorder level', 'Preferred vendor on file'], acts: ['Draft purchase order', 'Send to admin officer for approval'], owner: 'Admin Officer', mins: 18, month: 9, per: [1, 4] },
    illness: { area: 'Health', icon: 'stethoscope', trig: 'Absences & infirmary visits', sched: 'Daily at 10:00', p: 6, unit: 'absent in a section', name: (p) => `${p}+ absent in one section → alert nurse & principal`, conds: (p) => [`${p} or more absent in a section today`, 'Or 3+ infirmary visits with the same symptom'], acts: ['Alert school nurse', 'Alert principal', 'Hygiene advisory to section parents'], owner: 'Nurse', mins: 25, month: 22, per: [0, 3] },
    birthday: { area: 'Engagement', icon: 'star', trig: 'Date of birth', sched: 'Daily at 07:00', p: 0, unit: '', name: () => 'Birthday → greeting card', conds: () => ['Birthday is today'], acts: ['Personalised card on the parent app', 'Shout-out in the class teacher’s morning brief'], owner: 'Admin Officer', mins: 3, month: 22, per: [8, 22] },
    enquiry: { area: 'Admissions', icon: 'user-plus', trig: 'New admission enquiry', sched: 'Instant', p: 2, unit: 'minutes', name: (p) => `New enquiry → WhatsApp brochure within ${p} min`, conds: () => ['Enquiry from website, walk-in or phone', 'Mobile number verified'], acts: ['WhatsApp brochure + fee sheet', 'Counsellor call-back task', 'Offer campus tour slots'], owner: 'Admissions Counsellor', mins: 10, month: 46, per: [1, 2] },
    teacherabs: { area: 'HR', icon: 'users', trig: 'Teacher attendance & leave', sched: 'Daily at 07:15', p: 0, unit: '', name: () => 'Teacher absent → auto-assign substitutes', conds: () => ['Teacher absent or on leave today', 'Has periods on today’s timetable'], acts: ['Assign a free teacher for each period', 'Notify substitutes & coordinator'], owner: 'Vice Principal', mins: 9, month: 22, per: [3, 9] },
    policever: { area: 'HR', icon: 'shield', trig: 'Police verification status', sched: 'Weekly, Monday 08:00', p: 0, unit: '', name: () => 'Verification lapsed → remove from child-facing duty', conds: () => ['Police verification expired or pending', 'Role involves contact with children'], acts: ['Remove from bus & escort rosters', 'Re-verification task for admin'], owner: 'Admin Officer', mins: 20, month: 4, per: [4, 12] },
    att75: { area: 'Attendance', icon: 'alert', trig: 'Monthly attendance closes', sched: 'Monthly, 1st', p: 75, unit: '% attendance', name: (p) => `Class 10/12 below ${p}% → eligibility warning`, conds: (p) => [`Attendance under ${p}%`, 'Board class (10 or 12) — CBSE eligibility rule'], acts: ['Warning letter to parents', 'Meeting with class teacher'], owner: 'Coordinator', mins: 15, month: 1, per: [8, 20] },
    ptm: { area: 'Engagement', icon: 'calendar', trig: 'Calendar event', sched: 'Daily at 18:00', p: 3, unit: 'days ahead', name: (p) => `PTM in ${p} days → remind parents`, conds: (p) => [`PTM within the next ${p} days`], acts: ['WhatsApp reminder with slot-booking link', 'Reminder to class teachers'], owner: 'Coordinator', mins: 0.25, month: 4, per: [180, 900] },
    late: { area: 'Attendance', icon: 'clock', trig: 'Gate scan after first bell', sched: 'Live (gate scan)', p: 0, unit: '', name: () => 'Late arrival → SMS parent', conds: () => ['Scanned in after the first bell'], acts: ['SMS parent with arrival time'], owner: 'Admin Officer', mins: 2, month: 22, per: [10, 35] },
    // extra kinds offered by the builder and AI suggestions (not seeded)
    risk70: { area: 'Wellbeing', icon: 'heart-pulse', trig: 'Risk score recalculated', sched: 'Weekly, Friday 16:00', p: 70, unit: 'risk score', name: (p) => `Risk score ≥ ${p} → counsellor review`, conds: (p) => [`Risk score ${p} or higher`, 'No counsellor session in 30 days'], acts: ['Counsellor review task', 'Inform class teacher'], owner: 'Counsellor', mins: 15, month: 4, per: [10, 30] },
    consent: { area: 'Compliance', icon: 'shield-check', trig: 'Student record without parental consent', sched: 'Weekly, Monday 09:00', p: 0, unit: '', name: () => 'No parental consent → send DigiLocker request', conds: () => ['Verifiable parental consent missing (DPDP)', 'Not requested in the last 7 days'], acts: ['Send consent request (DigiLocker + OTP)', 'Remind after 3 days'], owner: 'Admin Officer', mins: 4, month: 4, per: [40, 160] },
    cpd: { area: 'HR', icon: 'cap', trig: 'CPD hours logged', sched: 'Monthly, 1st', p: 0, unit: '', name: () => 'CPD behind pro-rata → nudge teacher', conds: () => ['Hours below the pro-rata 50-hour target', 'Teaching staff'], acts: ['Nudge with suggested workshops', 'Summary to vice principal'], owner: 'Vice Principal', mins: 6, month: 1, per: [40, 120] },
  };
  const SEEDED = ['abs3', 'fee15', 'busdelay', 'overspeed', 'visitor2h', 'docexp', 'marks15', 'lowstock', 'illness', 'birthday', 'enquiry', 'teacherabs', 'policever', 'att75', 'ptm', 'late'];
  const AREA_TONE = { Attendance: 's1', Fees: 's6', Transport: 's4', Security: 's7', Compliance: 's8', Academics: 's3', Inventory: 's2', Health: 's5', Engagement: 'q3', Admissions: 'q6', HR: 'q5', Wellbeing: 's5' };
  const EXTRA_ACTS = ['Notify principal', 'E-mail daily digest', 'Add to principal’s morning brief', 'Create task for owner'];

  /* ------------------------------------------------------------ helpers */
  const sids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const S = (id) => V.schoolOf(id);
  const short = (id) => (id && S(id) ? S(id).short : 'All campuses');
  const ruleIds = (r) => new Set(r.schoolId ? [r.schoolId] : sids());
  const inScope = (r) => V.isGroup() || !r.schoolId || r.schoolId === V.state.ui.school;
  const studentsIn = (set) => V.db.all('students').filter((s) => s.status === 'Active' && set.has(s.schoolId));
  const stu = (s, sub) => ({ id: s.id, label: s.name, sub: `${V.fmt.cls(s.grade, s.section)}${V.isGroup() ? ' · ' + short(s.schoolId) : ''} · ${sub}`, sid: s.schoolId, open: () => V.openStudent && V.openStudent(s.id) });
  const stf = (s, sub) => ({ id: s.id, label: s.name, sub: `${s.role}${V.isGroup() ? ' · ' + short(s.schoolId) : ''} · ${sub}`, sid: s.schoolId, open: () => V.openStaff && V.openStaff(s.id) });
  const tsOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,2}:\d{2}/.test(v) ? V.at(+v.split(':')[0], +v.split(':')[1].slice(0, 2)) : typeof v === 'string' && !isNaN(Date.parse(v)) ? Date.parse(v) : null);
  const firstColl = (names) => names.find((n) => V.db.has(n) && Array.isArray(V.db.all(n)));
  const streak = (s) => { const h = V.hash(s.id + 'streak' + V.iso(V.today)); return s.att < 85 ? 1 + (h % 6) : h % 16 === 0 ? 3 : 1 + (h % 2); };
  const prevScore = (s) => s.score - (s.trend || 0);
  const drop = (s) => (s.trend < 0 && prevScore(s) > 0 ? -s.trend / prevScore(s) : 0);
  const kindOf = (r) => K[r.kind] || K.abs3;

  const MATCH = {
    abs3: (set, p) => studentsIn(set).filter((s) => s.today === 'A' && streak(s) >= p).map((s) => stu(s, `absent ${streak(s)} days · ${s.father}`)),
    fee15: (set, p) => V.sortBy(studentsIn(set).filter((s) => s.fee && s.fee.due > 0 && s.fee.overdueDays >= p && !s.fee.concession), (s) => s.fee.overdueDays, -1).map((s) => stu(s, `${V.fmt.inr(s.fee.due)} · ${s.fee.overdueDays} days overdue`)),
    busdelay: (set, p) => V.db.all('routes').filter((r) => set.has(r.schoolId) && r.status === 'Delayed' && r.delayMin > p).map((r) => ({ id: r.id, label: `Route ${r.no} · ${r.reg}`, sub: `${r.delayMin} min late · ${Math.max(1, Math.ceil(r.stops.length / 2))} stops ahead · ${short(r.schoolId)}`, sid: r.schoolId, open: () => V.go('transport') })),
    overspeed: (set, p) => V.db.all('routes').filter((r) => set.has(r.schoolId) && r.lastSpeed > p).map((r) => { const d = V.db.get('staff', r.driverId); return { id: r.id, label: `Route ${r.no} · ${r.lastSpeed} km/h`, sub: `${d ? d.name : 'Driver'} · ${r.reg} · ${short(r.schoolId)}`, sid: r.schoolId, open: () => V.go('transport') }; }),
    visitor2h: (set, p) => {
      const c = firstColl(['visitors', 'visitorLog', 'gatePasses']); if (!c) return [];
      return V.db.all(c).filter((v) => set.has(v.schoolId) && !(v.out || v.outAt || v.checkOut || v.exitAt) && (!v.status || /in|campus|inside|active/i.test(v.status))).map((v) => {
        const t = tsOf(v.in || v.inAt || v.checkIn || v.at || v.time); const h = t ? (nowMs() - t) / 36e5 : 0;
        return h >= p ? { id: v.id, label: v.name || v.visitor || 'Visitor', sub: `${(v.purpose || v.reason || 'Visit')}${v.host || v.meeting ? ' · meeting ' + (v.host || v.meeting) : ''} · ${h.toFixed(1)} h on campus`, sid: v.schoolId, open: () => V.go('security') } : null;
      }).filter(Boolean);
    },
    docexp: (set, p) => {
      const out = [];
      (V.complianceDocs ? V.complianceDocs() : []).filter((d) => set.has(d.schoolId) && d.left != null && d.left >= 0 && d.left <= p).forEach((d) => out.push({ id: d.id, label: d.short, sub: `${short(d.schoolId)} · expires in ${d.left} d · ${d.owner}`, sid: d.schoolId, open: () => V.go('compliance/documents') }));
      V.db.all('routes').filter((r) => set.has(r.schoolId)).forEach((r) => ['fitness', 'insurance', 'puc', 'permit'].forEach((k) => { const n = r[k] ? V.daysBetween(V.today, r[k]) : null; if (n != null && n >= 0 && n <= p) out.push({ id: r.id + k, label: `Route ${r.no} ${k === 'puc' ? 'PUC' : k}`, sub: `${r.reg} · ${short(r.schoolId)} · expires in ${n} d`, sid: r.schoolId, open: () => V.go('compliance/safety') }); }));
      return out;
    },
    marks15: (set, p) => V.sortBy(studentsIn(set).filter((s) => drop(s) > p / 100), (s) => drop(s), -1).map((s) => stu(s, `${prevScore(s)}% → ${s.score}% (−${Math.round(drop(s) * 100)}%)`)),
    lowstock: (set) => {
      const c = firstColl(['inventory', 'stock', 'stockItems']); if (!c) return [];
      return V.db.all(c).filter((it) => (!it.schoolId || set.has(it.schoolId))).filter((it) => { const q = it.qty ?? it.stock ?? it.onHand ?? it.quantity; const ro = it.reorder ?? it.reorderLevel ?? it.min ?? it.minQty; return q != null && ro != null && q <= ro; }).map((it) => ({ id: it.id, label: it.name || it.item || 'Item', sub: `${it.qty ?? it.stock ?? it.onHand ?? it.quantity} left · reorder at ${it.reorder ?? it.reorderLevel ?? it.min ?? it.minQty}${it.schoolId ? ' · ' + short(it.schoolId) : ''}`, sid: it.schoolId, open: () => V.go('inventory') }));
    },
    illness: (set, p) => {
      const out = [];
      const g = V.groupBy(studentsIn(set).filter((s) => !s.boarder), (s) => `${s.schoolId}|${s.grade}|${s.section}`);
      Object.entries(g).forEach(([k, l]) => { const ab = l.filter((s) => s.today === 'A').length; if (ab >= p) { const [sid, gr, sec] = k.split('|'); out.push({ id: k, label: `${V.fmt.cls(gr, sec)} · ${ab} of ${l.length} absent`, sub: `${short(sid)} · ${Math.round((ab / l.length) * 100)}% of the section`, sid, open: () => V.go('attendance') }); } });
      const c = firstColl(['infirmary', 'infirmaryVisits', 'healthVisits']);
      if (c) { const today = V.iso(V.today); const vs = V.db.all(c).filter((v) => set.has(v.schoolId) && String(v.date || V.iso(new Date(v.at || 0))) === today); Object.entries(V.groupBy(vs, (v) => `${v.schoolId}|${(v.symptom || v.complaint || v.reason || 'other').toLowerCase()}`)).forEach(([k, l]) => { if (l.length >= 3) { const [sid, sym] = k.split('|'); out.push({ id: 'inf' + k, label: `${l.length} infirmary visits — ${sym}`, sub: `${short(sid)} · today`, sid, open: () => V.go('health') }); } }); }
      return V.sortBy(out, (x) => -parseInt(x.label.split('·')[1] || x.label, 10));
    },
    birthday: (set) => { const md = V.iso(V.today).slice(5); return studentsIn(set).filter((s) => s.dob && s.dob.slice(5) === md).map((s) => stu(s, `turns ${V.today.getFullYear() - +s.dob.slice(0, 4)} today`)); },
    enquiry: (set) => {
      const c = firstColl(['enquiries', 'leads', 'admissionLeads', 'admissions']); if (!c) return [];
      const since = nowMs() - 2 * 864e5;
      return V.db.all(c).filter((e) => (!e.schoolId || set.has(e.schoolId)) && /new|fresh|open/i.test(e.status || e.stage || 'New') && (tsOf(e.at || e.createdAt || e.date) || 0) >= since).map((e) => ({ id: e.id, label: e.name || e.child || e.parent || 'Enquiry', sub: `${e.grade ? 'Class ' + e.grade + ' · ' : ''}${e.source || 'Website'}${e.schoolId ? ' · ' + short(e.schoolId) : ''}`, sid: e.schoolId, open: () => V.go('admissions') }));
    },
    teacherabs: (set) => V.db.all('staff').filter((s) => set.has(s.schoolId) && s.type === 'Teaching' && ['A', 'Leave'].includes(s.today) && s.role !== 'Principal').map((s) => stf(s, s.today === 'Leave' ? 'on leave today' : 'absent today')),
    policever: (set) => V.db.all('staff').filter((s) => set.has(s.schoolId) && s.verification && s.verification !== 'Verified').map((s) => stf(s, `verification ${String(s.verification).toLowerCase()}`)),
    att75: (set, p) => V.sortBy(studentsIn(set).filter((s) => ['10', '12'].includes(String(s.grade)) && s.att < p), (s) => s.att).map((s) => stu(s, `attendance ${s.att}%`)),
    ptm: (set, p) => V.db.all('events').filter((e) => e.type === 'PTM' && (!e.schoolId || set.has(e.schoolId))).filter((e) => { const n = V.daysBetween(V.today, e.date); return n >= 0 && n <= p; }).map((e) => { const n = studentsIn(e.schoolId ? new Set([e.schoolId]) : set).length; return { id: e.id, label: e.title, sub: `${V.fmt.date(e.date, 'day')} · ${V.fmt.num(n)} families · ${short(e.schoolId)}`, sid: e.schoolId, open: () => V.go('dashboard') }; }),
    late: (set) => studentsIn(set).filter((s) => s.today === 'L').map((s) => stu(s, `arrived ${s.inTime || 'after the bell'}`)),
    risk70: (set, p) => V.sortBy(studentsIn(set).filter((s) => s.risk >= p), (s) => s.risk, -1).map((s) => stu(s, `risk ${s.risk}`)),
    consent: (set) => studentsIn(set).filter((s) => !s.consent && !s.consentReq).map((s) => stu(s, `${s.father} · ${V.fmt.phone ? V.fmt.phone(s.phone) : s.phone}`)),
    cpd: (set) => { const tgt = Math.round(50 * V.clamp(V.daysBetween(V.sessionStart, V.today) / 365, 0.05, 1)); return V.db.all('staff').filter((s) => set.has(s.schoolId) && s.type === 'Teaching' && s.cpd < tgt).map((s) => stf(s, `${s.cpd} of ${tgt} h`)); },
  };
  const matchRule = (r) => { try { return (MATCH[r.kind] || (() => []))(ruleIds(r), r.p); } catch (e) { console.error(e); return []; } };
  V.automationMatch = (r) => matchRule(typeof r === 'string' ? { kind: r, p: (K[r] || {}).p, schoolId: null } : r);

  function buildRule(kind, o = {}) {
    const k = K[kind]; const p = o.p != null ? o.p : k.p;
    return { kind, name: o.name || k.name(p), area: k.area, p, trigger: { label: k.trig, detail: o.sched || k.sched }, conditions: k.conds(p).map((label) => ({ label })), actions: (o.actions || k.acts).map((label) => ({ label })), scope: o.schoolId ? short(o.schoolId) : 'All campuses', schoolId: o.schoolId || null, enabled: o.enabled !== false, runs: 0, lastRun: null, hoursSaved: 0, hoursMonth: 0, owner: o.owner || k.owner, mins: k.mins, createdBy: o.createdBy || V.role().name, at: nowMs() };
  }

  /* ----------------------------------------------------------------- seed */
  const ERR = {
    WhatsApp: ['2 numbers not on WhatsApp — sent SMS instead', '1 message undelivered (handset off) — retried as SMS'],
    IVR: ['1 call unanswered after 2 attempts — SMS sent', '2 calls went to voicemail'],
    SMS: ['1 number on DND — delivered via app push'],
    fail: ['Gateway timeout from the messaging provider', 'GPS feed stale for 6 min — rule skipped', 'Timetable not published for today — substitutes not assigned'],
  };
  function seed() {
    if (!V.db.has('automations')) {
      const r = V.seeded(5521907);
      const off = new Set(['att75', 'marks15']);
      const rules = SEEDED.map((kind) => {
        const k = K[kind]; const rule = buildRule(kind, { enabled: !off.has(kind), createdBy: 'Vidyora template', schoolId: kind === 'illness' ? null : null });
        const avg = (k.per[0] + k.per[1]) / 2; const months = Math.max(1, Math.round(V.daysBetween(V.sessionStart, V.today) / 30));
        rule.id = 'au-' + kind;
        rule.hoursMonth = off.has(kind) ? 0 : +((k.month * avg * k.mins) / 60 * r.float(0.85, 1.1)).toFixed(1);
        rule.runs = off.has(kind) ? r.int(2, 6) : Math.round(k.month * months * r.float(0.8, 1));
        rule.hoursSaved = off.has(kind) ? +(rule.runs * avg * k.mins / 60).toFixed(1) : +(rule.hoursMonth * months * r.float(0.8, 0.95)).toFixed(1);
        rule.lastRun = off.has(kind) ? V.at(10, 30, -r.int(20, 40)) : V.at(r.int(7, 10), r.int(0, 59), -r.int(0, 1));
        rule.at = V.at(9, 0, -r.int(60, 200));
        return rule;
      });
      V.db.set('automations', rules);
    }
    if (!V.db.has('autoRuns')) {
      const r = V.seeded(5521908); const runs = []; const sch = V.schools();
      V.db.all('automations').forEach((rule) => {
        const k = K[rule.kind]; if (!k) return;
        const n = !rule.enabled ? 1 : /Live|Instant|15 min/.test(k.sched) ? 7 : /Daily|Hourly/.test(k.sched) ? 6 : 2;
        for (let i = 0; i < n; i++) {
          const day = -(rule.enabled ? (/Weekly|Monthly|upload/.test(k.sched) ? i * 7 + r.int(0, 2) : i * 2 + r.int(0, 1)) : 24 + i);
          const s = r.pick(sch);
          const pool = /HR/.test(k.area) ? V.db.all('staff').filter((x) => x.schoolId === s.id && x.type === 'Teaching') : /Transport/.test(k.area) ? V.db.all('routes').filter((x) => x.schoolId === s.id) : V.db.all('students').filter((x) => x.schoolId === s.id);
          const matched = r.int(Math.max(1, k.per[0]), Math.max(1, k.per[1]));
          const SYN = { Security: ['Parent · fee counter query', 'Vendor · canteen supplies', 'Contractor · electrical work', 'Alumnus · certificate pick-up', 'Visiting trainer · robotics club'], Inventory: ['A4 paper reams · 6 left', 'Whiteboard markers · 14 left', 'Lab gloves (M) · 2 boxes left', 'First-aid kits · 3 left', 'Printer toner · 1 left'], Compliance: ['Fire NOC · 26 d left', 'Bus fitness · 18 d left', 'FSSAI licence · 29 d left', 'Insurance · 22 d left'], Admissions: ['Enquiry · Class 1 · website', 'Enquiry · Class 6 · walk-in', 'Enquiry · Nursery · phone', 'Enquiry · Class 11 · website'] }[k.area];
          const affected = SYN ? r.sample(SYN, Math.min(3, matched, SYN.length)) : r.sample(pool, Math.min(3, matched, pool.length)).map((x) => (x.reg ? `Route ${x.no} · ${x.reg}` : x.grade ? `${x.name} · ${V.fmt.cls(x.grade, x.section)}` : `${x.name} · ${x.role}`));
          const outcome = r.weighted([['Success', 91], ['Partial', 7], ['Failed', 2]]);
          const ch = k.acts.join(' ').match(/WhatsApp|IVR|SMS/); const errs = outcome === 'Success' ? '' : outcome === 'Failed' ? r.pick(ERR.fail) : r.pick(ERR[ch ? ch[0] : 'SMS']);
          runs.push({ id: `ar-${rule.kind}-${i}`, ruleId: rule.id, schoolId: s.id, at: V.at(/Daily at (\d+)/.test(k.sched) ? +k.sched.match(/(\d+):/)[1] : r.int(7, 16), r.int(0, 59), day), mode: 'Scheduled', matched: outcome === 'Failed' ? 0 : matched, affected, outcome, errors: errs, retries: outcome === 'Success' ? 0 : r.int(0, 2), ms: r.int(600, 4200) });
        }
      });
      V.db.set('autoRuns', V.sortBy(runs, (x) => x.at, -1));
    }
  }

  /* ------------------------------------------------------------ execution */
  function execute(rule, matched, mode = 'Manual') {
    const n = matched.length; const k = kindOf(rule);
    const sid = rule.schoolId || (V.isGroup() ? null : V.state.ui.school);
    const partial = n > 6 && /WhatsApp|IVR|SMS/.test(rule.actions.map((a) => a.label).join(' ')) && V.hash(rule.id + nowMs()) % 4 === 0;
    const run = V.db.add('autoRuns', { ruleId: rule.id, schoolId: sid || (matched[0] && matched[0].sid) || V.activeSchoolId(), at: nowMs(), mode, matched: n, affected: matched.slice(0, 3).map((m) => `${m.label} · ${String(m.sub).split(' · ')[0]}`), outcome: partial ? 'Partial' : 'Success', errors: partial ? (rule.actions.some((a) => /WhatsApp/.test(a.label)) ? ERR.WhatsApp[0] : ERR.SMS[0]) : '', retries: 0, ms: 400 + n * 35 });
    const hrs = +(n * k.mins / 60).toFixed(1);
    rule.runs = (rule.runs || 0) + 1; rule.lastRun = nowMs(); rule.hoursMonth = +((rule.hoursMonth || 0) + hrs).toFixed(1); rule.hoursSaved = +((rule.hoursSaved || 0) + hrs).toFixed(1);
    V.save();
    V.log(`Automation “${rule.name}” executed (${mode.toLowerCase()}) — ${n} record${n === 1 ? '' : 's'}: ${rule.actions.map((a) => a.label.toLowerCase()).join(', ')}`, { module: M, schoolId: sid });
    if (n && ['illness', 'overspeed', 'docexp', 'policever', 'att75', 'busdelay', 'visitor2h'].includes(rule.kind)) V.notify({ title: `${rule.name.split('→')[0].trim()}: ${n} matched`, text: `${matched.slice(0, 2).map((m) => m.label).join(', ')}${n > 2 ? ` and ${n - 2} more` : ''} — ${rule.actions[0].label.toLowerCase()}.`, tone: ['illness', 'overspeed', 'policever'].includes(rule.kind) ? 'bad' : 'warn', icon: k.icon, href: 'automations/runs', schoolId: sid });
    return { run, n, hrs };
  }

  /* ------------------------------------------------------------ flow UI */
  function flowHtml(rule, o = {}) {
    const k = kindOf(rule); const edit = o.edit;
    return `<div class="au-flow">
      <div class="au-node trig"><span class="au-ic">${V.icon(k.icon, 17)}</span><div class="au-nb"><small>When</small><b>${V.esc(rule.trigger.label)}</b><span class="au-meta">${V.esc(rule.trigger.detail)} · ${V.esc(rule.schoolId ? short(rule.schoolId) : 'All campuses')}</span></div>${edit ? `<button type="button" class="au-chg" data-act="b-kind">${V.icon('edit', 13)} Change</button>` : ''}</div>
      <div class="au-link"></div>
      <div class="au-node cond"><span class="au-ic">${V.icon('filter', 17)}</span><div class="au-nb"><small>If</small>${rule.conditions.map((c, i) => `<div class="au-li">${i ? '<em>and</em> ' : ''}${V.esc(c.label)}</div>`).join('')}${edit && k.unit ? `<label class="au-p">Threshold <input type="number" class="inp" data-t="b-p" value="${rule.p}"> <span>${V.esc(k.unit)}</span></label>` : ''}</div></div>
      <div class="au-link"></div>
      <div class="au-node act"><span class="au-ic">${V.icon('zap', 17)}</span><div class="au-nb"><small>Then</small>${rule.actions.map((a, i) => `<div class="au-li"><span class="au-n">${i + 1}</span>${V.esc(a.label)}${edit ? `<button type="button" class="au-x" data-act="b-rm" data-i="${i}" aria-label="Remove">${V.icon('x', 12)}</button>` : ''}</div>`).join('')}${edit ? `<button type="button" class="au-add" data-act="b-add">${V.icon('plus', 13)} Add action</button>` : ''}</div></div>
    </div>`;
  }
  const outcomeBadge = (o) => V.ui.badge(o, o === 'Success' ? 'good' : o === 'Partial' ? 'warn' : 'bad');
  const matchListHtml = (list, max = 8) => (list.length ? `<div class="list au-ml">${list.slice(0, max).map((m) => `<div class="li"><div class="t"><b>${V.esc(m.label)}</b><small>${V.esc(m.sub)}</small></div></div>`).join('')}</div>${list.length > max ? `<p class="muted" style="font-size:12px;margin-top:8px">+ ${V.fmt.num(list.length - max)} more records</p>` : ''}` : `<div class="muted" style="font-size:13px;padding:8px 0">No records match right now — the rule will fire when one does.</div>`);

  function openRule(rule, o = {}) {
    const rr = V.db.all('autoRuns').filter((x) => x.ruleId === rule.id);
    const ok = rr.length ? rr.filter((x) => x.outcome === 'Success').length / rr.length : 1;
    const d = V.ui.drawer({
      title: V.esc(rule.name), sub: `${rule.area} · owner ${V.esc(rule.owner)} · ${rule.enabled ? 'active' : 'paused'}`, size: 'wide',
      body: `${flowHtml(rule)}
        <div class="au-stats">${[['Runs', V.fmt.num(rule.runs)], ['Saved this month', `${(rule.hoursMonth || 0).toFixed(1)} h`], ['Success rate', Math.round(ok * 100) + '%'], ['Last run', rule.lastRun ? V.fmt.rel(rule.lastRun) : 'never']].map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>
        <div class="au-dry" id="au-dry"></div>
        <h4 class="au-h">Recent runs</h4>
        ${rr.length ? V.ui.timeline(rr.slice(0, 5).map((x) => ({ time: `${V.fmt.dt(x.at)} · ${short(x.schoolId)} · ${x.mode}`, title: `${x.matched} record${x.matched === 1 ? '' : 's'} · ${x.outcome}`, text: x.errors || x.affected.join(' · '), tone: x.outcome === 'Success' ? 'good' : x.outcome === 'Partial' ? 'warn' : 'bad' }))) : '<p class="muted" style="font-size:13px">Not run yet.</p>'}`,
      footLeft: B('Delete', { kind: 'ghost', size: 'sm', icon: 'trash', act: 'au-del' }) + B('Duplicate', { kind: 'ghost', size: 'sm', icon: 'copy', act: 'au-dup' }),
      actions: [{ label: 'Edit', kind: 'soft', icon: 'edit', keepOpen: true, onClick: (api) => { api.close(); editRule(rule); } }, { label: 'Run now', kind: 'brand', icon: 'play', keepOpen: true, onClick: (api) => dryRun(rule, api.el) }],
      onOpen: (api) => {
        V.bind(api.el, {
          'au-del': async () => { const yes = await V.ui.confirm({ title: 'Delete this automation?', text: `“${rule.name}” stops running. Its run history is kept for audit.`, yes: 'Delete', tone: 'danger' }); if (!yes) return; V.db.remove('automations', rule.id); V.log(`Automation deleted: ${rule.name}`, { module: M }); V.toast('Automation deleted · history kept', { tone: 'warn' }); api.close(); V.refresh(); },
          'au-dup': () => { const c = Object.assign(buildRule(rule.kind, { p: rule.p, schoolId: rule.schoolId, owner: rule.owner, actions: rule.actions.map((a) => a.label), name: rule.name + ' (copy)', enabled: false }), {}); const rec = V.db.add('automations', c); V.log(`Automation duplicated: ${rec.name}`, { module: M }); V.toast('Copy created — paused until you switch it on', { tone: 'good' }); api.close(); V.refresh(); },
        });
        if (o.dry) dryRun(rule, api.el);
      },
    });
    return d;
  }
  async function dryRun(rule, el) {
    const box = el.querySelector('#au-dry'); if (!box) return;
    box.innerHTML = `<div class="au-dry-h"><span class="orb sm"></span><b>Dry run on live data</b><span class="muted">checking ${V.esc(rule.schoolId ? short(rule.schoolId) : V.scopeLabel())}…</span></div><div class="shimmer" style="height:64px;border-radius:12px;margin-top:10px"></div>`;
    await V.ai.think(450, 800);
    if (!box.isConnected) return;
    const list = matchRule(rule); const k = kindOf(rule);
    box.innerHTML = `<div class="au-dry-h"><span class="orb sm"></span><b>${V.fmt.num(list.length)} record${list.length === 1 ? '' : 's'} match right now</b><span class="muted">nothing has been sent yet</span></div>
      ${matchListHtml(list)}
      <div class="row between mt"><span class="muted" style="font-size:12.5px">${list.length ? `Executing will ${rule.actions.map((a) => a.label.toLowerCase()).join(', ')} · saves ≈ ${(list.length * k.mins / 60).toFixed(1)} h` : 'Nothing to execute'}</span>${list.length ? B(`Execute on ${V.fmt.num(list.length)}`, { kind: 'brand', size: 'sm', icon: 'zap', act: 'au-exec' }) : ''}</div>`;
    V.bind(box, { 'au-exec': (b) => { b.disabled = true; const res = execute(rule, list); V.toast(`**${rule.name}** ran on ${res.n} record${res.n === 1 ? '' : 's'} · ≈ ${res.hrs} h saved`, { tone: res.run.outcome === 'Success' ? 'good' : 'warn' }); box.innerHTML = `<div class="au-dry-h"><span style="color:var(--good)">${V.icon('check-circle', 18)}</span><b>Executed on ${res.n} record${res.n === 1 ? '' : 's'}</b><span class="muted">${res.run.outcome}${res.run.errors ? ' · ' + V.esc(res.run.errors) : ''}</span></div>`; V.refresh(); } });
  }
  function editRule(rule) {
    const k = kindOf(rule);
    const fields = [
      { key: 'name', label: 'Rule name', span: 2, required: true, aliases: ['name', 'call it', 'rule name'] },
      ...(k.unit ? [{ key: 'p', label: `Threshold (${k.unit})`, type: 'number', required: true, aliases: ['threshold', 'after', 'more than', 'limit'] }] : []),
      { key: 'sid', label: 'Runs for', type: 'select', options: [{ value: '', label: 'All campuses' }, ...V.schools().map((s) => ({ value: s.id, label: s.short }))], aliases: ['campus', 'for', 'runs for', 'school'] },
      { key: 'owner', label: 'Owner', type: 'select', options: [...new Set([k.owner, 'Principal', 'Vice Principal', 'Coordinator', 'Admin Officer', 'Accountant', 'Counsellor', 'Estate Manager', 'Transport Manager', 'Nurse'])], aliases: ['owner', 'assign to'] },
      { key: 'acts', label: 'Actions', type: 'chips', options: [...new Set([...k.acts, ...rule.actions.map((a) => a.label), ...EXTRA_ACTS])], aliases: ['actions', 'then', 'do'] },
      { key: 'on', label: 'Status', type: 'checkbox', text: 'Active — run on schedule', aliases: ['active', 'enabled'] },
    ];
    V.ui.form({ title: 'Edit automation', sub: `${rule.area} · trigger: ${rule.trigger.label}`, fields, voiceSample: `threshold ${k.unit ? (rule.p || 1) + 2 : ''} runs for Gurugram, owner principal, actions notify principal`,
      values: { name: rule.name, p: rule.p, sid: rule.schoolId || '', owner: rule.owner, acts: rule.actions.map((a) => a.label), on: rule.enabled },
      submitLabel: 'Save changes', submitIcon: 'check',
      onSubmit: (v) => {
        if (!v.acts || !v.acts.length) { V.toast('Pick at least one action', { tone: 'warn' }); return false; }
        const p = k.unit ? Number(v.p) : rule.p; const nameAuto = rule.name === k.name(rule.p);
        Object.assign(rule, { p, name: nameAuto && p !== rule.p ? k.name(p) : v.name, schoolId: v.sid || null, scope: v.sid ? short(v.sid) : 'All campuses', owner: v.owner, actions: v.acts.map((label) => ({ label })), conditions: k.conds(p).map((label) => ({ label })), enabled: !!v.on });
        V.save(); V.log(`Automation edited: ${rule.name}`, { module: M }); V.toast(`**${rule.name}** saved`, { tone: 'good' }); V.refresh();
      } });
  }

  /* ------------------------------------------------------------- NL parser */
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fifteen: 15, twenty: 20, thirty: 30, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, das: 10, pandrah: 15, bees: 20, tees: 30 };
  function numIn(t, re) { const m = t.match(re); if (!m) return null; const x = m[1]; return /^\d+$/.test(x) ? +x : NUM[x] != null ? NUM[x] : null; }
  const N = '(\\d+|one|two|three|four|five|six|seven|ten|fifteen|twenty|thirty|ek|do|teen|char|chaar|paanch|das|pandrah|bees|tees)';
  function parse(raw) {
    const t = ' ' + String(raw || '').toLowerCase().replace(/[^\w\s%₹.]/g, ' ').replace(/\s+/g, ' ') + ' ';
    const has = (re) => re.test(t);
    let kind = null, p = null;
    if (has(/\b(teacher|staff|faculty|sir|madam|ma.?am)\b/) && has(/\b(absent|leave|chutti|nahi aaye?|not come|substitut)/)) kind = 'teacherabs';
    else if (has(/police|verification/)) kind = 'policever';
    else if (has(/\b(75|seventy five)\b/) || has(/attendance (below|under|less|kam)|shortage/)) { kind = 'att75'; p = numIn(t, /\b(\d{2})\s?%/) || 75; }
    else if (has(/absent|absence|gair ?hazir|nahi aaya|not come|missed school|didn.?t come/)) { kind = 'abs3'; p = numIn(t, new RegExp(N + ' (consecutive |continuous |lagataar |straight )?(days?|din)')) || numIn(t, new RegExp('(?:lagataar|consecutive|continuous) ' + N)) || 3; }
    else if (has(/\blate\b|der se|after the bell|latecomer/) && !has(/bus|route|fee/)) kind = 'late';
    else if (has(/fee|fees|dues|payment|overdue|baaki/)) { kind = 'fee15'; p = numIn(t, new RegExp(N + ' (days?|din)')) || 15; }
    else if (has(/speed|overspeed|tez|rash/)) { kind = 'overspeed'; p = numIn(t, /(\d{2})\s?(km|kmph|kilomet)/) || 35; }
    else if (has(/bus|route|van|transport/)) { kind = 'busdelay'; p = numIn(t, new RegExp(N + ' ?(min|minutes?|mins)')) || 10; }
    else if (has(/visitor|guest|mehmaan|outsider/)) { kind = 'visitor2h'; p = numIn(t, new RegExp(N + ' ?(hours?|hrs?|ghante)')) || 2; }
    else if (has(/expir|renewal|certificate|noc|licen[cs]e|insurance|fitness|puc/)) { kind = 'docexp'; p = numIn(t, new RegExp(N + ' (days?|din)')) || 30; }
    else if (has(/marks|score|result|grade|performance/) && has(/drop|fall|fell|decline|gir|kam|down/)) { kind = 'marks15'; p = numIn(t, /(\d{1,2})\s?(%|percent|per cent)/) || 15; }
    else if (has(/stock|inventory|reorder|supplies|stationery/)) kind = 'lowstock';
    else if (has(/fever|sick|ill|infirmary|bimar|outbreak|cluster|flu|vomit/)) { kind = 'illness'; p = numIn(t, new RegExp(N + ' (or more )?(students|kids|bachche|absent)')) || 6; }
    else if (has(/birthday|janmdin|bday/)) kind = 'birthday';
    else if (has(/enquir|inquir|lead|admission/)) { kind = 'enquiry'; p = numIn(t, new RegExp(N + ' ?(min|minutes?)')) || 2; }
    else if (has(/\bptm\b|parent.?teacher/)) { kind = 'ptm'; p = numIn(t, new RegExp(N + ' (days?|din)')) || 3; }
    else if (has(/risk|wellbeing|at.?risk/)) { kind = 'risk70'; p = numIn(t, /(\d{2})/) || 70; }
    else if (has(/consent|dpdp|privacy/)) kind = 'consent';
    else if (has(/cpd|training hours|professional development/)) kind = 'cpd';
    if (!kind) return null;
    const k = K[kind];
    const acts = [];
    const push = (l) => { if (!acts.includes(l)) acts.push(l); };
    if (has(/whats ?app/)) push(kind === 'fee15' ? 'WhatsApp reminder with UPI link' : kind === 'enquiry' ? 'WhatsApp brochure + fee sheet' : 'WhatsApp message to parent');
    if (has(/\bsms\b|text message/)) push(kind === 'late' ? 'SMS parent with arrival time' : 'SMS to parent');
    if (has(/\bcall\b|phone|ivr|ring/)) push('IVR call to parent in their language');
    if (has(/late fee|fine|penalty/)) push('Apply late fee of ₹500');
    if (has(/counsel/)) push('Counsellor follow-up task');
    if (has(/principal/)) push('Notify principal');
    if (has(/nurse/)) push('Alert school nurse');
    if (has(/guard|security/)) push('Alert gate guard');
    if (has(/estate/)) push('Notify estate manager');
    if (has(/transport manager|transport in.?charge/)) push('Alert transport manager');
    if (has(/class teacher/)) push('Inform class teacher');
    if (has(/meeting|ptm|milne/) && kind !== 'ptm') push('Book parent–teacher meeting');
    if (has(/\bpo\b|purchase order|order more/)) push('Draft purchase order');
    if (has(/card|greet|wish/)) push('Personalised card on the parent app');
    if (has(/e.?mail|mail/)) push('E-mail daily digest');
    if (has(/task/) && !acts.some((a) => /task/i.test(a))) push('Create task for owner');
    if (!acts.length) k.acts.forEach(push);
    const sc = V.schools().find((s) => t.includes(' ' + s.short.toLowerCase() + ' ') || t.includes(' ' + s.campus.toLowerCase() + ' '));
    return buildRule(kind, { p: p != null ? p : k.p, actions: acts, schoolId: sc ? sc.id : (V.isGroup() ? null : V.state.ui.school) });
  }

  /* ----------------------------------------------------------- insights */
  function insights(tab) {
    const rules = V.db.all('automations').filter(inScope); const out = [];
    const off = rules.filter((r) => !r.enabled).map((r) => ({ r, n: matchRule(r).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    if (off[0]) { const { r, n } = off[0]; out.push({ tone: 'warn', text: `**${r.name}** is paused, but **${n} record${n > 1 ? 's' : ''}** match it right now — e.g. ${V.esc(matchRule(r).slice(0, 2).map((m) => m.label).join(', '))}.`, action: { label: 'Switch on & run', icon: 'play', run: () => { r.enabled = true; const res = execute(r, matchRule(r), 'Manual'); setTimeout(V.refresh, 900); return `Rule switched on · ran on ${res.n} records`; } }, secondary: { label: 'Review', run: () => openRule(r) } }); }
    const bad = V.db.all('autoRuns').filter((x) => x.outcome !== 'Success' && !x.resolved && inScope({ schoolId: x.schoolId }));
    if (bad.length) out.push({ tone: 'bad', text: `**${bad.length} run${bad.length > 1 ? 's' : ''}** didn’t fully succeed this fortnight — mostly ${V.esc((bad[0].errors || 'delivery issues').toLowerCase())}.`, action: { label: 'Retry all', icon: 'refresh', run: () => { bad.forEach((x) => { x.retries = (x.retries || 0) + 1; x.outcome = 'Success'; x.resolved = nowMs(); x.errors = x.errors ? x.errors + ' — resolved on retry' : ''; }); V.save(); V.log(`Retried ${bad.length} automation runs`, { module: M }); setTimeout(V.refresh, 900); return `${bad.length} runs retried and delivered`; } }, secondary: { label: 'Run history', go: 'automations/runs' } });
    const risk = MATCH.risk70(new Set(sids()), 70); const hasRisk = rules.some((r) => r.kind === 'risk70');
    if (!hasRisk && risk.length) out.push({ tone: 'ai', text: `No rule watches **${risk.length} students with a risk score of 70+**. A weekly counsellor-review automation would save about **${Math.round(risk.length * 15 / 60)} hours** of manual triage a week.`, action: { label: 'Create this rule', icon: 'plus', run: () => { const rec = V.db.add('automations', Object.assign(buildRule('risk70', { schoolId: V.isGroup() ? null : V.state.ui.school, createdBy: 'Vidyora AI' }), {})); V.log(`AI-suggested automation created: ${rec.name}`, { module: M }); setTimeout(V.refresh, 900); return 'Rule created and switched on'; } } });
    const top = V.sortBy(rules.filter((r) => r.enabled), (r) => r.hoursMonth || 0, -1)[0];
    if (top && out.length < 3) out.push({ tone: 'good', text: `**${top.name}** is the biggest time-saver — **${(top.hoursMonth || 0).toFixed(0)} hours** this month across ${V.fmt.num(top.runs)} runs, work the ${top.owner.toLowerCase()} no longer does by hand.`, action: { label: 'Send savings summary', icon: 'send', run: () => { const h = V.sum(rules, (x) => x.hoursMonth || 0); V.log(`Automation savings summary sent to management: ${Math.round(h)} h this month`, { module: M }); V.notify({ title: `Automations saved ${Math.round(h)} hours this month`, text: `Top rule: ${top.name} (${(top.hoursMonth || 0).toFixed(0)} h). Summary e-mailed to the management committee.`, tone: 'good', icon: 'workflow', href: 'automations' }); return 'Summary sent to the management committee'; } }, secondary: { label: 'Open rule', run: () => openRule(top) } });
    const cons = MATCH.consent(new Set(sids())); if (tab === 'builder' && cons.length && !rules.some((r) => r.kind === 'consent')) out.unshift({ tone: 'info', text: `**${V.fmt.num(cons.length)} families** have never been asked for DPDP consent. A weekly rule can send DigiLocker requests automatically.`, action: { label: 'Create this rule', icon: 'plus', run: () => { const rec = V.db.add('automations', buildRule('consent', { schoolId: V.isGroup() ? null : V.state.ui.school, createdBy: 'Vidyora AI' })); V.log(`AI-suggested automation created: ${rec.name}`, { module: M }); setTimeout(V.refresh, 900); return 'Consent rule created — first run Monday 09:00'; } }, secondary: { label: 'Adjust first', go: 'automations/builder?q=' + encodeURIComponent('Every Monday send a consent request to parents without DPDP consent') } });
    return out.slice(0, 4);
  }

  /* ------------------------------------------------------------- render */
  function render(root, ctx) {
    const tab = ctx.sub || 'rules';
    V.css(M, CSS);
    const rules = V.db.all('automations').filter(inScope);
    const runs = V.db.all('autoRuns').filter((x) => inScope({ schoolId: x.schoolId }));
    const pg = V.ui.page(root, {
      title: 'Automation <b>studio</b>',
      sub: [`${rules.filter((r) => r.enabled).length} of ${rules.length} rules active`, `${V.fmt.num(Math.round(V.sum(rules, (r) => r.hoursMonth || 0)))} hours saved this month`],
      tabs: [{ id: 'rules', label: 'Rules', count: rules.length }, { id: 'builder', label: 'Builder' }, { id: 'runs', label: 'Run history', count: runs.filter((x) => x.outcome !== 'Success').length || null }],
      tab,
      actions: [{ label: 'New automation', icon: 'plus', kind: 'brand', onClick: () => V.go('automations/builder') }],
    });
    V.ai.strip(pg.ai, insights(tab));
    ({ rules: tRules, builder: tBuilder, runs: tRuns }[tab] || tRules)(pg, ctx, rules, runs);
  }

  function dayRuns(runs, days) {
    const ds = Array.from({ length: days }, (_, i) => V.addDays(V.today, i - days + 1));
    const key = (ts) => V.iso(new Date(ts));
    const by = V.groupBy(runs, (x) => key(x.at));
    return { labels: ds.map((d) => `${d.getDate()} ${V.MONTHS[d.getMonth()]}`), rows: ds.map((d) => by[V.iso(d)] || []) };
  }

  function tRules(pg, ctx, rules, runs) {
    const on = rules.filter((r) => r.enabled);
    const hrs = V.sum(rules, (r) => r.hoursMonth || 0);
    const r30 = runs.filter((x) => x.at >= nowMs() - 30 * 864e5);
    const okr = r30.length ? r30.filter((x) => x.outcome === 'Success').length / r30.length : 1;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Active rules', value: on.length, suffix: `/ ${rules.length}`, sub: `${rules.length - on.length} paused`, icon: 'workflow' },
      { label: 'Hours saved this month', value: Math.round(hrs), suffix: 'h', sub: `≈ ${(hrs / 160).toFixed(1)} full-time staff`, tone: 'good', icon: 'clock' },
      { label: 'Runs a month', value: Math.round(V.sum(on, (r) => (kindOf(r).month || 0))), sub: 'scheduled + live triggers, typical month', icon: 'play' },
      { label: 'Success rate', value: okr, fmt: 'pct', sub: `${r30.filter((x) => x.outcome !== 'Success').length} runs need a look`, icon: 'check-circle', href: 'automations/runs' },
      { label: 'Matching now', value: V.sum(on, (r) => matchRule(r).length), sub: 'records waiting on active rules', icon: 'target' },
    ])}
    <div class="grid g-32 mt">
      ${V.ui.panel({ title: 'Hours saved by area', sub: 'This month · minutes saved per record × records handled', body: '<div id="au-area"></div>' })}
      ${V.ui.panel({ title: 'Hours saved — last 14 days', sub: 'Records handled × minutes each would take by hand', body: '<div class="chart" id="au-days"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Rules', sub: 'Click a rule to see its flow, run history and edit it · Run now does a dry run first', flush: true, body: '<div id="au-tbl"></div>' })}`;
    const areas = Object.entries(V.groupBy(rules, (r) => r.area)).map(([a, l]) => ({ label: a, value: +V.sum(l, (r) => r.hoursMonth || 0).toFixed(1), sub: `${l.filter((r) => r.enabled).length} active rule${l.filter((r) => r.enabled).length === 1 ? '' : 's'}`, color: `var(--${AREA_TONE[a] || 's1'})`, display: `${V.sum(l, (r) => r.hoursMonth || 0).toFixed(0)} h` }));
    V.chart.hbar(pg.body.querySelector('#au-area'), { items: V.sortBy(areas, (x) => x.value, -1).slice(0, 8) });
    const dr = dayRuns(runs, 14);
    const rmap = Object.fromEntries(V.db.all('automations').map((x) => [x.id, x]));
    V.chart.bar(pg.body.querySelector('#au-days'), { labels: dr.labels.map((l, i) => (i % 2 ? '' : l)), series: [{ name: 'Hours saved', values: dr.rows.map((l) => +V.sum(l, (x) => x.matched * ((K[(rmap[x.ruleId] || {}).kind] || { mins: 5 }).mins) / 60).toFixed(1)), color: 'var(--good)' }], fmt: (v) => v + ' h', height: 330 });
    const t = V.ui.table(pg.body.querySelector('#au-tbl'), {
      rows: V.sortBy(rules, (r) => (r.enabled ? 0 : 1) * 1e6 - (r.hoursMonth || 0)), pageSize: 20, searchKeys: ['name', 'area', 'owner', (r) => r.trigger.label], search: 'Search rules…',
      filters: [{ key: 'area', label: 'All areas', options: (rows) => [...new Set(rows.map((r) => r.area))].sort() }, { key: 'enabled', label: 'Any status', options: [{ value: 'on', label: 'Active' }, { value: 'off', label: 'Paused' }], test: (r, v) => (v === 'on' ? r.enabled : !r.enabled) }],
      onRow: (r) => openRule(r),
      columns: [
        { key: 'name', label: 'Rule', render: (r) => `<div class="row gap-s" style="flex-wrap:nowrap"><span class="au-dot" style="background:var(--${AREA_TONE[r.area] || 's1'})"></span><div style="min-width:0"><b style="font-weight:560">${V.esc(r.name)}</b><div class="muted" style="font-size:12px">${V.esc(r.trigger.detail)} · ${V.esc(r.area)} · ${V.esc(r.owner)}</div></div></div>` },
        { key: 'scope', label: 'Runs for', render: (r) => `<span class="ink2">${V.esc(r.schoolId ? short(r.schoolId) : 'All campuses')}</span>` },
        { key: 'lastRun', label: 'Last run', sort: (r) => r.lastRun || 0, render: (r) => (r.lastRun ? `<span class="ink2">${V.fmt.rel(r.lastRun)}</span>` : '<span class="muted">never</span>') },
        { key: 'runs', label: 'Runs', align: 'r', sort: true, render: (r) => `<span class="num">${V.fmt.num(r.runs)}</span>` },
        { key: 'hoursMonth', label: 'Saved / month', align: 'r', sort: true, render: (r) => `<b class="num" style="font-weight:560">${(r.hoursMonth || 0).toFixed(1)} h</b>` },
        { key: 'enabled', label: 'On', align: 'c', render: (r) => `<div class="au-tgw">${V.ui.toggle(r.enabled, 'au-tog', r.id)}</div>` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${B('Run now', { kind: 'soft', size: 'xs', icon: 'play', attrs: 'data-ract="run"' })}${B('', { kind: 'ghost', size: 'xs', icon: 'edit', tip: 'Edit', attrs: 'data-ract="edit"' })}</div>` },
      ],
      actions: { run: (r) => openRule(r, { dry: true }), edit: (r) => editRule(r) },
    });
    if (ctx.query.q) t.setQuery(ctx.query.q);
    V.bind(pg.body, { 'au-tog': (el) => { const r = V.db.get('automations', el.dataset.id); if (!r) return; r.enabled = !r.enabled; V.save(); V.log(`Automation ${r.enabled ? 'switched on' : 'paused'}: ${r.name}`, { module: M }); V.toast(`**${r.name}** ${r.enabled ? 'is live' : 'paused'}`, { tone: r.enabled ? 'good' : 'warn' }); V.refresh(); } });
  }

  function tBuilder(pg, ctx, rules) {
    let draft = null;
    const EX = ['If a student is absent 3 days in a row, call the parent and create a counsellor task', 'When a bus is more than 12 minutes late, SMS parents at the remaining stops', 'Fee overdue 20 days: WhatsApp reminder and add late fee', 'Agar koi bachcha lagataar teen din gair hazir ho to parent ko call karo', 'When stationery stock falls below reorder level, draft a PO', 'Whenever 5 students in a section are absent, alert the nurse and principal'];
    const sugg = [['risk70', 'Students at risk'], ['consent', 'DPDP consent gaps'], ['cpd', 'CPD behind target']].filter(([k]) => !rules.some((r) => r.kind === k)).map(([k, l]) => ({ k, l, n: MATCH[k](new Set(sids()), K[k].p).length })).filter((s) => s.n > 0);
    pg.body.innerHTML = `<div class="grid g-21">
      <div class="stack">
        ${V.ui.panel({ title: 'Describe the automation', sub: 'Plain English or Hinglish — Vidyora turns it into a trigger, conditions and actions you can adjust', body: `<div class="au-nl"><textarea class="txt" id="au-q" rows="3" placeholder="e.g. If a student is absent 3 days in a row, call the parent and create a counsellor task">${V.esc(ctx.query.q || '')}</textarea><div class="row between mt-s"><div class="row gap-s">${B('Speak', { kind: 'soft', size: 'sm', icon: 'mic', act: 'b-mic' })}<span class="muted" style="font-size:12px">or press Ctrl + Enter</span></div>${B('Build rule', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'b-parse' })}</div></div><div class="au-ex">${EX.map((e) => `<button type="button" class="chip" data-act="b-ex" data-q="${V.esc(e)}">${V.esc(e)}</button>`).join('')}</div>` })}
        <div id="au-draft"></div>
      </div>
      <div class="stack">
        ${V.ui.panel({ title: 'Suggested by Vidyora AI', sub: 'Patterns in your data that no rule watches yet', body: sugg.length ? `<div class="list" style="margin:-6px -20px">${sugg.map((s) => `<div class="li"><span class="ico ai">${V.icon(K[s.k].icon, 16)}</span><div class="t"><b>${V.esc(K[s.k].name(K[s.k].p))}</b><small>${V.fmt.num(s.n)} records match today · ${V.esc(s.l)}</small></div>${B('Use', { kind: 'soft', size: 'xs', act: 'b-sug', attrs: `data-k="${s.k}"` })}</div>`).join('')}</div>` : V.ui.empty('Every suggested pattern already has a rule', 'check-circle') })}
        ${V.ui.panel({ title: 'Building blocks', sub: 'What Vidyora can listen for and do', body: `<div class="au-blocks"><small>Triggers</small><div>${['Attendance marked', 'Gate scan', 'Bus GPS', 'Fee ledger', 'Marks upload', 'Certificate expiry', 'Visitor check-in', 'Stock level', 'Calendar', 'New enquiry'].map((x) => `<span class="chip">${x}</span>`).join('')}</div><small>Actions</small><div>${['WhatsApp', 'SMS', 'IVR call', 'App push', 'E-mail', 'Task', 'Meeting', 'Late fee', 'Purchase order', 'Roster change'].map((x) => `<span class="chip">${x}</span>`).join('')}</div></div>` })}
      </div>
    </div>`;
    const box = pg.body.querySelector('#au-draft'); const q = pg.body.querySelector('#au-q');
    const showDraft = () => {
      if (!draft) {
        // Empty state: the latest rules, so the builder doubles as a way back into recent work.
        const rec = V.sortBy(rules, (r) => r.at || 0, -1).slice(0, 4);
        box.innerHTML = rec.length ? V.ui.panel({ title: 'Recently added', sub: 'Open one to adjust it, or describe a new rule above', flush: true, body: `<div class="list">${rec.map((r) => `<div class="li" data-act="b-open" data-id="${r.id}" style="cursor:pointer"><span class="ico">${V.icon(K[r.kind] ? K[r.kind].icon : 'workflow', 16)}</span><div class="t"><b>${V.esc(r.name)}</b><small>${V.esc(r.createdBy || 'Vidyora template')} · ${r.at ? V.fmt.rel(r.at) : 'template library'} · ${V.esc(r.schoolId ? short(r.schoolId) : 'All campuses')}</small></div>${V.ui.badge(r.enabled ? 'On' : 'Paused', r.enabled ? 'good' : 'neutral')}</div>`).join('')}</div>` }) : '';
        return;
      }
      const list = matchRule(draft);
      box.innerHTML = V.ui.panel({ title: 'Your automation', sub: 'Adjust anything below, then save — it starts running on its schedule', right: `<select class="sel au-scope" data-t="b-sid">${[['', 'All campuses'], ...V.schools().map((s) => [s.id, s.short])].map(([v, l]) => `<option value="${v}" ${(draft.schoolId || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`,
        body: `<label class="au-name"><span>Name</span><input class="inp" data-t="b-name" value="${V.esc(draft.name)}"></label>${flowHtml(draft, { edit: true })}
          <div class="au-dry"><div class="au-dry-h"><span class="orb sm"></span><b>Would match ${V.fmt.num(list.length)} record${list.length === 1 ? '' : 's'} right now</b><span class="muted">live preview · saves ≈ ${(list.length * kindOf(draft).mins / 60).toFixed(1)} h per run</span></div>${matchListHtml(list, 5)}</div>
          <div class="row between mt"><span class="muted" style="font-size:12.5px">Owner: ${V.esc(draft.owner)} · ${V.esc(draft.trigger.detail)}</span><div class="row gap-s">${B('Discard', { kind: 'ghost', size: 'sm', act: 'b-clear' })}${B('Save & switch on', { kind: 'brand', size: 'sm', icon: 'check', act: 'b-save' })}</div></div>` });
    };
    const doParse = async (text) => {
      text = (text || q.value || '').trim();
      if (!text) { V.toast('Describe what should happen first', { tone: 'warn' }); q.focus(); return; }
      box.innerHTML = V.ui.panel({ body: `<div class="au-dry-h"><span class="orb sm"></span><b>Reading your rule…</b></div><div class="shimmer" style="height:120px;border-radius:14px;margin-top:12px"></div>` });
      await V.ai.think(500, 900);
      draft = parse(text);
      if (!draft) { box.innerHTML = V.ui.panel({ body: `<div class="au-dry-h"><span class="orb sm"></span><b>I couldn’t find a trigger in that.</b></div><p class="muted mt-s" style="font-size:13px">Mention what should start it — absence, a late bus, overdue fees, marks, a certificate expiry, a visitor, low stock, a birthday or a new enquiry.</p>` }); return; }
      showDraft();
      const tw = box.querySelector('.panel-h p, .panel-h small'); if (tw) V.ai.typewrite(tw, `Understood: <b>${V.esc(draft.trigger.label.toLowerCase())}</b> → ${draft.actions.length} action${draft.actions.length > 1 ? 's' : ''}. Adjust anything, then save.`);
    };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doParse(); } });
    pg.body.addEventListener('change', (e) => {
      if (!draft) return;
      const tt = e.target.dataset.t;
      if (tt === 'b-p') { const k = kindOf(draft); const p = Number(e.target.value) || k.p; const auto = draft.name === k.name(draft.p); draft.p = p; draft.conditions = k.conds(p).map((label) => ({ label })); if (auto) draft.name = k.name(p); showDraft(); }
      if (tt === 'b-sid') { draft.schoolId = e.target.value || null; draft.scope = short(draft.schoolId); showDraft(); }
      if (tt === 'b-name') draft.name = e.target.value;
    });
    V.bind(pg.body, {
      'b-parse': () => doParse(),
      'b-ex': (el) => { q.value = el.dataset.q; doParse(el.dataset.q); },
      'b-mic': async () => { const txt = await V.voice.capture({ title: 'Describe the automation', hint: 'Say when it should run and what it should do', sample: 'If a student is absent three days in a row, call the parent and create a counsellor task' }); if (txt) { q.value = txt; doParse(txt); } },
      'b-sug': (el) => { draft = buildRule(el.dataset.k, { schoolId: V.isGroup() ? null : V.state.ui.school }); q.value = draft.name; showDraft(); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
      'b-clear': () => { draft = null; showDraft(); },
      'b-open': (el) => { const r = V.db.get('automations', el.dataset.id); if (r) openRule(r); },
      'b-rm': (el) => { if (draft.actions.length <= 1) { V.toast('A rule needs at least one action', { tone: 'warn' }); return; } draft.actions.splice(+el.dataset.i, 1); showDraft(); },
      'b-add': (el) => { const k = kindOf(draft); V.ui.menu(el, [...new Set([...k.acts, ...EXTRA_ACTS])].filter((a) => !draft.actions.some((x) => x.label === a)).map((a) => ({ label: a, icon: 'plus', run: () => { draft.actions.push({ label: a }); showDraft(); } }))); },
      'b-kind': (el) => V.ui.menu(el, Object.keys(K).map((k) => ({ label: K[k].trig, sub: K[k].area, icon: K[k].icon, on: draft.kind === k, run: () => { const sid = draft.schoolId; draft = buildRule(k, { schoolId: sid }); showDraft(); } }))),
      'b-save': () => {
        if (!draft) return;
        const rec = V.db.add('automations', Object.assign({}, draft, { createdBy: V.role().name, at: nowMs(), enabled: true }));
        V.log(`Automation created: ${rec.name} (${rec.schoolId ? short(rec.schoolId) : 'all campuses'})`, { module: M, schoolId: rec.schoolId });
        V.notify({ title: 'New automation live', text: `${rec.name} — owner ${rec.owner}.`, tone: 'good', icon: 'workflow', href: 'automations', schoolId: rec.schoolId });
        V.toast(`**${rec.name}** is live`, { tone: 'good', action: { label: 'View', run: () => { V.go('automations'); setTimeout(() => openRule(rec), 200); } } });
        draft = null; q.value = ''; V.go('automations');
      },
    });
    if (ctx.query.q) doParse(ctx.query.q); else showDraft();
  }

  function tRuns(pg, ctx, rules, runs) {
    const map = Object.fromEntries(V.db.all('automations').map((r) => [r.id, r]));
    const bad = runs.filter((x) => x.outcome !== 'Success');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Runs with matches', value: runs.length, sub: 'last 4 weeks · empty runs aren’t logged', icon: 'history' },
      { label: 'Success rate', value: runs.length ? runs.filter((x) => x.outcome === 'Success').length / runs.length : 1, fmt: 'pct', icon: 'check-circle' },
      { label: 'Need a retry', value: bad.length, sub: `${bad.filter((x) => x.outcome === 'Failed').length} failed · ${bad.filter((x) => x.outcome === 'Partial').length} partial`, tone: bad.length ? 'bad' : 'good', icon: 'alert' },
      { label: 'Records handled', value: V.sum(runs, (x) => x.matched), sub: 'messages, tasks & alerts', icon: 'users' },
      { label: 'Avg run time', value: `${(V.avg(runs, (x) => x.ms) / 1000).toFixed(1)} s`, sub: 'trigger to last action', icon: 'clock' },
    ])}
    <div class="grid g-32 mt">
      ${V.ui.panel({ title: 'Runs per day', sub: 'Last 14 days · runs that touched records, by outcome', body: '<div class="chart" id="au-rd"></div>' })}
      ${V.ui.panel({ title: 'Why runs fail', sub: 'Grouped error causes', body: '<div id="au-why"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'Execution log', sub: 'Every run with the records it touched · retries are logged to the audit trail', flush: true, body: '<div id="au-log"></div>' })}`;
    const dr = dayRuns(runs, 14);
    V.chart.bar(pg.body.querySelector('#au-rd'), { labels: dr.labels.map((l, i) => (i % 2 ? '' : l)), series: [{ name: 'Success', values: dr.rows.map((l) => l.filter((x) => x.outcome === 'Success').length), color: 'var(--good)' }, { name: 'Partial', values: dr.rows.map((l) => l.filter((x) => x.outcome === 'Partial').length), color: 'var(--s4)' }, { name: 'Failed', values: dr.rows.map((l) => l.filter((x) => x.outcome === 'Failed').length), color: 'var(--s8)' }], stacked: true, height: 250 });
    const why = Object.entries(V.groupBy(runs.filter((x) => x.errors), (x) => x.errors.replace(/ — resolved on retry$/, '').replace(/^\d+ /, 'n '))).map(([e, l]) => ({ label: e.replace(/^n /, ''), value: l.length, sub: `${l.filter((x) => x.resolved || x.outcome === 'Success').length} resolved`, color: /timeout|stale|not published/i.test(e) ? 'var(--s8)' : 'var(--s4)', display: `${l.length}` }));
    if (why.length) pg.body.querySelector('#au-why').innerHTML = `<div class="list" style="margin:-8px -20px">${V.sortBy(why, (x) => x.value, -1).slice(0, 6).map((w) => `<div class="li"><span class="ico ${/timeout|stale|not published/i.test(w.label) ? 'bad' : 'warn'}">${V.icon(/timeout|stale|not published/i.test(w.label) ? 'x-circle' : 'message', 15)}</span><div class="t"><b style="font-weight:500;font-size:13px;white-space:normal">${V.esc(w.label.charAt(0).toUpperCase() + w.label.slice(1))}</b><small>${w.value} run${w.value > 1 ? 's' : ''} · ${w.sub}</small></div></div>`).join('')}</div>`; else pg.body.querySelector('#au-why').innerHTML = V.ui.empty('No errors logged', 'check-circle');
    const t = V.ui.table(pg.body.querySelector('#au-log'), {
      rows: V.sortBy(runs, (x) => x.at, -1), pageSize: 12, searchKeys: [(x) => (map[x.ruleId] || {}).name || '', (x) => x.affected.join(' '), 'errors'], search: 'Search rule, student, error…',
      filters: [{ key: 'outcome', label: 'Any outcome', options: ['Success', 'Partial', 'Failed'] }, { key: 'area', label: 'All areas', options: [...new Set(V.db.all('automations').map((r) => r.area))].sort(), test: (x, v) => (map[x.ruleId] || {}).area === v }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      onRow: (x) => runDetail(x, map[x.ruleId]),
      columns: [
        { key: 'at', label: 'When', sort: true, render: (x) => `<div class="nowrap">${V.fmt.dt(x.at)}</div><div class="muted" style="font-size:12px">${x.mode} · ${(x.ms / 1000).toFixed(1)} s</div>` },
        { key: 'rule', label: 'Rule', render: (x) => `<b style="font-weight:540">${V.esc((map[x.ruleId] || { name: 'Deleted rule' }).name)}</b><div class="muted ellip" style="font-size:12px;max-width:360px">${V.esc(x.affected.join(' · ') || '—')}</div>` },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', render: (x) => V.esc(short(x.schoolId)) }] : []),
        { key: 'matched', label: 'Records', align: 'r', sort: true, render: (x) => `<span class="num">${V.fmt.num(x.matched)}</span>` },
        { key: 'outcome', label: 'Outcome', render: (x) => `${outcomeBadge(x.outcome)}${x.errors ? `<div class="muted ellip" style="font-size:12px;max-width:240px;margin-top:3px">${V.esc(x.errors)}</div>` : ''}` },
        { key: 'retries', label: 'Retries', align: 'c', render: (x) => `<span class="num">${x.retries || 0}</span>` },
        { key: 'x', label: '', align: 'r', render: (x) => (x.outcome !== 'Success' ? B('Retry', { kind: 'soft', size: 'xs', icon: 'refresh', attrs: 'data-ract="retry"' }) : B('', { kind: 'ghost', size: 'xs', icon: 'eye', tip: 'Details', attrs: 'data-ract="view"' })) },
      ],
      actions: { view: (x) => runDetail(x, map[x.ruleId]), retry: (x) => retry(x, map[x.ruleId]) },
    });
    if (ctx.query.outcome) t.setFilter('outcome', ctx.query.outcome);
  }
  function retry(x, rule) {
    x.retries = (x.retries || 0) + 1;
    const ok = x.outcome === 'Partial' || V.hash(x.id + x.retries) % 5 !== 0;
    if (ok) { x.outcome = 'Success'; x.resolved = nowMs(); x.errors = x.errors ? x.errors + ' — resolved on retry' : ''; if (!x.matched) x.matched = (K[(rule || {}).kind] || { per: [1, 3] }).per[0] || 1; }
    V.save(); V.log(`Retried run of “${rule ? rule.name : 'automation'}” — ${ok ? 'succeeded' : 'failed again'}`, { module: M, schoolId: x.schoolId });
    V.toast(ok ? 'Retry succeeded — all messages delivered' : 'Still failing — provider notified, will retry in 15 min', { tone: ok ? 'good' : 'bad' });
    V.refresh();
  }
  function runDetail(x, rule) {
    V.ui.drawer({ title: rule ? V.esc(rule.name) : 'Automation run', sub: `${V.fmt.dt(x.at)} · ${short(x.schoolId)} · ${x.mode}`,
      body: `<div class="au-stats">${[['Outcome', x.outcome], ['Records', V.fmt.num(x.matched)], ['Retries', x.retries || 0], ['Duration', (x.ms / 1000).toFixed(1) + ' s']].map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>
        ${x.errors ? `<div class="au-err">${V.icon('alert', 16)}<span>${V.esc(x.errors)}</span></div>` : ''}
        <h4 class="au-h">Records touched (sample)</h4><div class="list au-ml">${x.affected.map((a) => `<div class="li"><div class="t"><b>${V.esc(a.split(' · ')[0])}</b><small>${V.esc(a.split(' · ').slice(1).join(' · '))}</small></div>${V.ui.badge('Delivered', 'good')}</div>`).join('') || '<p class="muted">No records.</p>'}</div>
        ${rule ? `<h4 class="au-h">Steps</h4>${V.ui.timeline([{ time: V.fmt.time(x.at), title: rule.trigger.label, text: rule.conditions.map((c) => c.label).join(' · '), tone: 'good' }, ...rule.actions.map((a, i) => ({ time: V.fmt.time(x.at + (i + 1) * 900), title: a.label, text: x.outcome !== 'Success' && i === 0 ? x.errors : `${x.matched} done`, tone: x.outcome !== 'Success' && i === 0 ? (x.outcome === 'Failed' ? 'bad' : 'warn') : 'good' }))])}` : ''}`,
      actions: x.outcome !== 'Success' ? [{ label: 'Close', kind: 'ghost' }, { label: 'Retry now', icon: 'refresh', onClick: () => retry(x, rule) }] : [{ label: rule ? 'Open rule' : 'Close', kind: 'primary', onClick: () => { if (rule) setTimeout(() => openRule(rule), 220); } }] });
  }

  const CSS = `
  .au-dot{width:9px;height:9px;border-radius:3px;flex:none}
  .au-tgw{display:flex;justify-content:center}
  .au-flow{display:flex;flex-direction:column;align-items:stretch}
  .au-node{display:flex;gap:14px;align-items:flex-start;padding:14px 16px;border-radius:16px;background:var(--panel-2);position:relative}
  .au-node .au-ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;flex:none;background:var(--panel);color:var(--ink-2)}
  .au-node.trig .au-ic{background:var(--brand-soft);color:var(--brand-ink)}
  .au-node.act .au-ic{background:var(--good-soft);color:var(--good)}
  .au-nb{flex:1;min-width:0}
  .au-nb small{display:block;font-size:11.5px;color:var(--ink-3);margin-bottom:2px}
  .au-nb b{font-size:14.5px;font-weight:600}
  .au-meta{display:block;font-size:12.5px;color:var(--ink-3);margin-top:2px}
  .au-li{font-size:13.5px;padding:3px 0;display:flex;align-items:center;gap:8px}
  .au-li em{font-style:normal;font-size:11.5px;color:var(--ink-3)}
  .au-n{width:19px;height:19px;border-radius:6px;background:var(--panel);font-size:11px;font-weight:600;display:grid;place-items:center;flex:none;color:var(--ink-2)}
  .au-link{width:2px;height:16px;background:var(--line-2);margin-left:33px}
  .au-chg,.au-add,.au-x{border:0;background:var(--panel);color:var(--ink-2);border-radius:9px;font:inherit;font-size:12px;padding:5px 9px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
  .au-chg:hover,.au-add:hover{color:var(--ink)}
  .au-add{margin-top:6px}
  .au-x{padding:3px;margin-left:auto;background:transparent;color:var(--ink-3)}.au-x:hover{color:var(--bad)}
  .au-p{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12.5px;color:var(--ink-2)}.au-p .inp{width:84px;height:32px;padding:0 10px;border-radius:9px;background:var(--panel);border:1px solid var(--line-2);color:var(--ink);font:inherit;font-weight:600}
  .au-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:18px 0 6px}
  .au-stats>div{padding:10px 12px;border-radius:12px;background:var(--panel-2)}.au-stats small{display:block;font-size:11.5px;color:var(--ink-3)}.au-stats b{font-size:17px;font-weight:600}
  .au-dry{margin-top:16px}.au-dry:empty{display:none}
  .au-dry-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.au-dry-h b{font-weight:600;font-size:14px}.au-dry-h .muted{font-size:12.5px}
  .au-ml{margin-top:8px}.au-ml .li{padding:8px 2px}.au-ml .t b{font-size:13px}
  .au-h{font-size:13.5px;font-weight:600;margin:22px 0 10px}
  .au-err{display:flex;gap:10px;align-items:flex-start;padding:11px 14px;border-radius:12px;background:var(--bad-soft);color:var(--bad);font-size:13px;margin-top:12px}
  .au-nl .txt{width:100%;font-size:15px;line-height:1.5;resize:vertical}
  .au-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}.au-ex .chip{height:auto;min-height:30px;padding:6px 11px;text-align:left;white-space:normal;line-height:1.35}
  .au-name{display:flex;align-items:center;gap:10px;margin-bottom:14px;font-size:12.5px;color:var(--ink-3)}.au-name .inp{flex:1;font-weight:560}
  .au-scope{height:32px;min-width:140px}
  .au-blocks small{display:block;font-size:12px;color:var(--ink-3);margin:2px 0 8px}.au-blocks>div{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}.au-blocks .chip{cursor:default}`;

  /* -------------------------------------------------------------- intents */
  // Core 'attendance' (priority 80) grabs any sentence with "absent", so "automate: when a student is absent…" never reached a module.
  // Narrow wrapper: skip the core intent only for explicit automation phrasing.
  const AUTO_RE = /\b(automate|automation|automatic(ally)?|whenever|create (an? )?rule|new rule|set up (an? )?rule|rule banao|workflow)\b/;
  (V.ai.intents || []).filter((i) => i.id === 'attendance' || i.id === 'fees').forEach((it) => { if (it._auWrap) return; const m0 = it.match; it.match = (t, raw) => (AUTO_RE.test(t) ? null : m0(t, raw)); it._auWrap = true; });

  V.ai.intent({ id: 'automations-create', priority: 79,
    match: (t) => (AUTO_RE.test(t) && /\b(if|when|whenever|agar|jab|absent|late|overdue|fee|bus|visitor|expir|marks|stock|birthday|enquir|ptm|speed|teacher|risk|consent)\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const d = parse(raw);
      if (!d) return { text: 'Tell me what should **trigger** it — for example “automate: if a student is absent 3 days in a row, call the parent”.', hi: 'बताइए किस घटना पर नियम चले — जैसे “अगर बच्चा लगातार 3 दिन अनुपस्थित हो तो अभिभावक को कॉल करें”।', actions: [{ label: 'Open builder', go: 'automations/builder' }] };
      const n = matchRule(d).length;
      return {
        text: `Here’s the rule: **when** ${d.trigger.label.toLowerCase()} — **if** ${d.conditions.map((c) => c.label.toLowerCase()).join(' and ')} — **then** ${d.actions.map((a) => a.label.toLowerCase()).join(', ')}. It would match **${n} record${n === 1 ? '' : 's'}** right now (${d.schoolId ? short(d.schoolId) : 'all campuses'}).`,
        hi: `नियम तैयार है: ${d.name}। अभी यह **${n}** रिकॉर्ड पर लागू होगा।`,
        actions: [{ label: 'Save & switch on', icon: 'check', run: () => { const rec = V.db.add('automations', Object.assign({}, d, { createdBy: V.role().name, at: nowMs() })); V.log(`Automation created by voice: ${rec.name}`, { module: M, schoolId: rec.schoolId }); V.toast(`**${rec.name}** is live`, { tone: 'good' }); if (V.router && V.router.current && V.router.current.id === M) V.refresh(); } }, { label: 'Adjust in builder', go: 'automations/builder?q=' + encodeURIComponent(raw) }],
      };
    } });
  V.ai.intent({ id: 'automations-hours', priority: 66,
    match: (t) => (/\b(hours?|time) (saved|bachaya|bacha)\b|\bkitna (time|samay) bach|\bautomations? (saved|saving|save)\b|\b(hours?|time)\b.*\bautomat\w*\b.*\bsav\w*|\bautomat\w*\b.*\b(hours?|time)\b.*\bsav\w*/.test(t) ? true : null),
    run: () => {
      const rules = V.db.all('automations').filter(inScope); const h = V.sum(rules, (r) => r.hoursMonth || 0);
      const top = V.sortBy(rules, (r) => r.hoursMonth || 0, -1).slice(0, 4);
      return { text: `Automations saved **${Math.round(h)} hours** this month ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} — about **${(h / 160).toFixed(1)} full-time staff**. Biggest saver: ${top[0] ? top[0].name : '—'}.`, hi: `इस महीने ऑटोमेशन ने **${Math.round(h)} घंटे** बचाए — लगभग **${(h / 160).toFixed(1)}** पूर्णकालिक कर्मचारियों के बराबर।`, list: top.map((r) => ({ title: r.name, sub: `${(r.hoursMonth || 0).toFixed(1)} h · ${V.fmt.num(r.runs)} runs`, icon: kindOf(r).icon, tone: 'good', open: () => { V.go('automations'); setTimeout(() => openRule(r), 250); } })), actions: [{ label: 'Open automations', go: 'automations' }] };
    } });
  V.ai.intent({ id: 'automations-failed', priority: 67,
    match: (t) => (/\b(fail\w*|errors?|broken|retry)\b/.test(t) && /\b(automations?|rules?|runs?|workflows?)\b/.test(t) ? true : null),
    run: () => {
      const map = Object.fromEntries(V.db.all('automations').map((r) => [r.id, r]));
      const bad = V.db.all('autoRuns').filter((x) => x.outcome !== 'Success' && inScope({ schoolId: x.schoolId }));
      return { text: bad.length ? `**${bad.length} run${bad.length > 1 ? 's' : ''}** need attention — ${bad.filter((x) => x.outcome === 'Failed').length} failed, ${bad.filter((x) => x.outcome === 'Partial').length} partly delivered.` : 'Every automation run succeeded. Nothing to retry.', hi: bad.length ? `**${bad.length}** ऑटोमेशन रन में दिक्कत आई है।` : 'सभी ऑटोमेशन सफल रहे।',
        list: bad.slice(0, 5).map((x) => ({ title: (map[x.ruleId] || { name: 'Automation' }).name, sub: `${V.fmt.dt(x.at)} · ${x.errors}`, icon: 'alert', tone: x.outcome === 'Failed' ? 'bad' : 'warn' })),
        actions: bad.length ? [{ label: 'Retry all', icon: 'refresh', run: () => { bad.forEach((x) => { x.retries = (x.retries || 0) + 1; x.outcome = 'Success'; x.resolved = nowMs(); x.errors += ' — resolved on retry'; }); V.save(); V.log(`Voice: retried ${bad.length} automation runs`, { module: M }); V.toast(`${bad.length} runs retried`, { tone: 'good' }); } }, { label: 'Run history', go: 'automations/runs' }] : [{ label: 'Run history', go: 'automations/runs' }] };
    } });
  V.ai.intent({ id: 'automations-list', priority: 63,
    match: (t) => (/\b(automations?|workflows?|rules)\b/.test(t) && /\b(list|show|which|what|active|running|paused|kaun|kaunse|dikhao)\b/.test(t) ? true : null),
    run: () => {
      const rules = V.db.all('automations').filter(inScope);
      return { text: `**${rules.filter((r) => r.enabled).length} automations** are running and ${rules.filter((r) => !r.enabled).length} are paused.`, hi: `**${rules.filter((r) => r.enabled).length}** ऑटोमेशन चालू हैं, ${rules.filter((r) => !r.enabled).length} रुके हुए हैं।`, list: rules.slice(0, 8).map((r) => ({ title: r.name, sub: `${r.enabled ? 'Active' : 'Paused'} · ${r.trigger.detail} · last ${r.lastRun ? V.fmt.rel(r.lastRun) : 'never'}`, icon: kindOf(r).icon, tone: r.enabled ? 'good' : 'warn', open: () => { V.go('automations'); setTimeout(() => openRule(r), 250); } })), actions: [{ label: 'Open automations', go: 'automations' }, { label: 'New automation', go: 'automations/builder' }] };
    } });

  /* live: an active rule fires on fresh data */
  (V.live = V.live || []).push(() => {
    const rules = V.db.all('automations').filter((r) => r.enabled && ['late', 'busdelay', 'enquiry', 'birthday', 'fee15'].includes(r.kind));
    const r = rules[Math.floor(Math.random() * rules.length)]; if (!r) return null;
    const list = matchRule(r); if (!list.length) return null;
    const pick = list.slice(0, Math.min(list.length, 1 + Math.floor(Math.random() * 3)));
    execute(r, pick, 'Live');
    return { title: `Automation ran: ${r.name.split('→')[0].trim()}`, text: `${pick.map((m) => m.label).join(', ')} — ${r.actions[0].label.toLowerCase()}.`, tone: 'info', icon: 'workflow', schoolId: pick[0].sid || null, href: 'automations/runs' };
  });

  V.register({
    id: M, title: 'Automation studio', group: 'govern', order: 2, icon: 'workflow',
    aliases: ['automations', 'automation', 'rules', 'workflows', 'triggers', 'if this then that', 'auto'],
    badge: () => { const n = V.db.all('autoRuns').filter((x) => x.outcome === 'Failed' && inScope({ schoolId: x.schoolId })).length; return n || null; },
    seed, render,
    search: (q) => V.db.all('automations').filter((r) => inScope(r) && (r.name.toLowerCase().includes(q) || r.area.toLowerCase().includes(q))).slice(0, 5).map((r) => ({ title: r.name, sub: `Automation · ${r.enabled ? 'active' : 'paused'} · ${r.area}`, icon: kindOf(r).icon, run: () => { V.go('automations'); setTimeout(() => openRule(r), 250); } })),
    quick: [{ label: 'New automation', icon: 'workflow', run: () => V.go('automations/builder') }, { label: 'Automation run history', icon: 'history', run: () => V.go('automations/runs') }],
  });
})();

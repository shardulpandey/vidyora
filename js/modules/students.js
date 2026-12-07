/* Students (SIS) — directory, analytics, ID compliance; shared helpers:
   V.openStudent(id), V.collectFee(studentId, onDone), V.printReceipt(payment), V.studentForm(student?) */
(function () {
  'use strict';
  const V = window.V;
  const TODAY = { P: ['Present', 'good'], A: ['Absent', 'bad'], L: ['Late', 'warn'] };

  /* ------------------------------------------------------------ helpers */
  const age = (dob) => { const d = V.parseISO(dob); let a = V.today.getFullYear() - d.getFullYear(); if (V.today < new Date(V.today.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
  const STREAM_SUBJ = {
    'Science (PCM)': ['English', 'Physics', 'Chemistry', 'Mathematics', 'Computer Science', 'Physical Education'],
    'Science (PCB)': ['English', 'Physics', 'Chemistry', 'Biology', 'Psychology', 'Physical Education'],
    Commerce: ['English', 'Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'Physical Education'],
    Humanities: ['English', 'History', 'Political Science', 'Economics', 'Psychology', 'Physical Education'],
  };
  V.streamSubjects = (s) => (s && s.stream && STREAM_SUBJ[s.stream]) || null;
  const subjMarks = (s) => { const r = V.seeded(V.hash(s.id)); return (V.streamSubjects(s) || V.subjectsFor(s.grade).slice(0, 7)).map((sub) => ({ sub, v: Math.round(V.clamp(s.score + r.gauss(0, 8), 25, 100)) })); };
  V.cbseGrade = (v) => (v >= 91 ? 'A1' : v >= 81 ? 'A2' : v >= 71 ? 'B1' : v >= 61 ? 'B2' : v >= 51 ? 'C1' : v >= 41 ? 'C2' : v >= 33 ? 'D' : 'E');
  V.studentMarks = subjMarks;
  V.hpcOf = (s) => { const r = V.seeded(V.hash(s.id + 'hpc')); const b = s.score; return { Cognitive: V.clamp(b + r.gauss(0, 6), 30, 100), 'Socio-emotional': V.clamp(70 + r.gauss(0, 12) - (s.risk > 60 ? 15 : 0), 30, 100), Physical: V.clamp(72 + r.gauss(0, 12), 30, 100), Creativity: V.clamp(68 + r.gauss(0, 14), 30, 100), Communication: V.clamp(b * 0.6 + 30 + r.gauss(0, 8), 30, 100), 'Life skills': V.clamp(70 + r.gauss(0, 10), 30, 100) }; };
  const feeBadge = (s) => (s.fee.annual === 0 ? V.ui.badge('RTE — nil', 'info') : s.fee.due === 0 ? V.ui.badge('Paid', 'good') : V.ui.badge(`${V.fmt.inrc(s.fee.due)} due`, s.fee.overdueDays > 60 ? 'bad' : 'warn'));
  const transportOf = (s) => (s.boarder ? 'Boarder' : s.route ? `Bus · Route ${V.db.get('routes', s.route) ? V.db.get('routes', s.route).no : ''}` : 'Self');

  /* ---------------------------------------------------- fee collection */
  V.printReceipt = (p) => {
    const st = V.db.get('students', p.studentId); const sc = V.schoolOf(p.schoolId);
    V.ui.print(`Receipt ${p.receipt}`, `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:14px">
        <div><h2 style="font-size:20px">${V.esc(sc.name)}</h2><div style="color:#555">${V.esc(sc.campus)}, ${V.esc(sc.city)} · CBSE Affiliation ${sc.affiliation}</div></div>
        <div style="text-align:right"><b style="font-size:16px">FEE RECEIPT</b><div>${V.esc(p.receipt)}</div><div>${V.fmt.dt(p.at)}</div></div></div>
      <table style="margin-top:16px"><tr><th>Student</th><td>${V.esc(p.name)} (${V.esc(st ? st.admNo : '')})</td><th>Class</th><td>${V.esc(p.cls)}</td></tr><tr><th>Parent</th><td>${V.esc(st ? st.father : '')}</td><th>Mode</th><td>${V.esc(p.mode)}${p.ref ? ' · ' + V.esc(p.ref) : ''}</td></tr></table>
      <table style="margin-top:16px"><tr><th>Particulars</th><th style="text-align:right">Amount</th></tr><tr><td>${V.esc(p.head)}</td><td style="text-align:right">${V.fmt.inr(p.amount)}</td></tr><tr><td><b>Total received</b></td><td style="text-align:right"><b>${V.fmt.inr(p.amount)}</b></td></tr></table>
      <p style="margin-top:16px;color:#555">Balance outstanding after this payment: <b>${st ? V.fmt.inr(st.fee.due) : '—'}</b>. This is a computer-generated receipt and needs no signature.</p>
      <div style="margin-top:20px">${V.ui.qr(p.receipt, 88)}<div style="font-size:11px;color:#777">Scan to verify on the parent app</div></div>`);
  };
  V.collectFee = (studentId, onDone) => {
    const s = V.db.get('students', studentId); if (!s) return;
    const inst = Math.round(s.fee.annual / 4);
    V.ui.form({
      title: 'Collect fee', sub: `${s.name} · ${V.fmt.cls(s.grade, s.section)} · ${s.admNo} · outstanding ${V.fmt.inr(s.fee.due)}`, size: 'lg', voiceSample: 'amount 45000 by UPI reference 4471 2290',
      fields: [
        { key: 'head', label: 'Fee head', type: 'select', options: ['Q3 instalment (Oct–Dec)', 'Q4 instalment (Jan–Mar)', 'Transport fee', 'Late fine', 'Annual charges', 'Exam fee'], value: s.fee.due > 0 ? 'Q3 instalment (Oct–Dec)' : 'Q4 instalment (Jan–Mar)', required: true, aliases: ['head', 'for'] },
        { key: 'amount', label: 'Amount (₹)', type: 'number', value: s.fee.due > 0 ? Math.min(s.fee.due, inst) : inst, required: true, aliases: ['amount', 'rupees', 'paid'] },
        { key: 'mode', label: 'Payment mode', type: 'select', options: ['UPI', 'Cash', 'Cheque', 'Card', 'Net banking', 'Demand draft'], value: 'UPI', required: true, aliases: ['mode', 'by', 'via', 'through'] },
        { key: 'ref', label: 'Reference / cheque no.', placeholder: 'UTR, cheque or card ref', aliases: ['reference', 'utr', 'cheque number', 'ref'] },
        { key: 'date', label: 'Date', type: 'date', value: V.iso(V.today) },
        { key: 'notify', label: 'Send receipt', type: 'checkbox', value: true, text: 'WhatsApp + e-mail receipt to parent' },
      ],
      submitLabel: 'Collect & generate receipt', submitIcon: 'receipt',
      onSubmit: (v) => {
        const amt = Math.round(+v.amount || 0); if (amt <= 0) { V.toast('Enter a valid amount', { tone: 'warn' }); return false; }
        const sc = V.schoolOf(s.schoolId);
        s.fee.paid += amt; s.fee.due = Math.max(0, s.fee.due - amt); if (!s.fee.due) s.fee.overdueDays = 0; s.fee.lastPaid = v.date || V.iso(V.today);
        const at = V.parseISO(v.date || V.iso(V.today)); const n = new Date(); at.setHours(n.getHours(), n.getMinutes());
        const p = V.db.add('payments', { schoolId: s.schoolId, studentId: s.id, name: s.name, cls: V.fmt.cls(s.grade, s.section), amount: amt, mode: v.mode, ref: v.ref, at: at.getTime(), head: v.head, receipt: `${sc.code}/R/${String(V.today.getFullYear()).slice(2)}/${Math.floor(10000 + Math.random() * 89999)}`, channel: ['Cash', 'Cheque', 'Demand draft'].includes(v.mode) ? 'Counter' : 'Online' });
        V.log(`Collected ${V.fmt.inr(amt)} from ${s.name} (${p.receipt})`, { module: 'fees', schoolId: s.schoolId });
        V.toast(`${V.fmt.inr(amt)} received · receipt **${p.receipt}**${v.notify ? ' sent to parent' : ''}`, { tone: 'good', action: { label: 'Print', run: () => V.printReceipt(p) } });
        onDone && onDone(p);
      },
    });
  };

  /* ---------------------------------------------------------- add / edit */
  V.studentForm = (s, onDone, o = {}) => {
    let pre = o.prefill || null; if (s && !s.id) { pre = Object.assign({}, s, pre); s = null; }
    const sid = s ? s.schoolId : (pre && pre.schoolId) || V.activeSchoolId(); const sc = V.schoolOf(sid);
    const routes = V.db.where('routes', (r) => r.schoolId === sid);
    V.ui.form({
      title: s ? `Edit ${s.name}` : 'New student admission', sub: s ? `${s.admNo} · ${sc.name}, ${sc.campus}` : `${sc.name}, ${sc.campus} — APAAR & PEN are generated via UDISE+ after save`,
      voiceSample: 'student name Ishaan Kapoor, male, class 4 section B, date of birth 12 March 2017, father Rohit Kapoor, mother Neha Kapoor, phone 9876543210, area Sector 22, bus yes',
      values: s ? Object.assign({}, s, { bus: !!s.route }) : Object.assign({ section: 'A', gender: '', category: 'General', consent: true }, pre || {}),
      fields: [
        { type: 'section', key: 's1', label: 'Student' },
        { key: 'name', label: 'Full name', required: true, aliases: ['student name', 'name', 'child', 'student'] },
        { key: 'gender', label: 'Gender', type: 'select', options: [{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }], required: true, aliases: ['gender'] },
        { key: 'grade', label: 'Class', type: 'select', options: sc.grades.map((g) => ({ value: g, label: V.fmt.grade(g) })), required: true, aliases: ['class', 'grade'] },
        { key: 'section', label: 'Section', type: 'select', options: 'ABCDE'.slice(0, sc.sections).split(''), required: true, aliases: ['section'] },
        { key: 'dob', label: 'Date of birth', type: 'date', required: true, aliases: ['date of birth', 'dob', 'born on', 'birthday'] },
        { key: 'blood', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'], aliases: ['blood group', 'blood'] },
        { key: 'category', label: 'Category', type: 'select', options: ['General', 'OBC', 'SC', 'ST', 'EWS'], aliases: ['category'] },
        { key: 'allergies', label: 'Allergies / medical', placeholder: 'None', aliases: ['allergy', 'allergies', 'medical'] },
        { type: 'section', key: 's2', label: 'Parents & contact' },
        { key: 'father', label: "Father's name", required: true, aliases: ['father', 'father name', 'dad'] },
        { key: 'mother', label: "Mother's name", aliases: ['mother', 'mother name', 'mom'] },
        { key: 'phone', label: 'Mobile', type: 'tel', required: true, aliases: ['phone', 'mobile', 'number', 'contact'] },
        { key: 'email', label: 'E-mail', type: 'email', aliases: ['email', 'e-mail', 'mail'] },
        { key: 'area', label: 'Locality', type: 'select', options: sc.areas, aliases: ['area', 'locality', 'lives in', 'address'] },
        { key: 'bus', label: 'School transport', type: 'checkbox', text: 'Needs bus', aliases: ['bus', 'transport'] },
        { key: 'consent', label: 'DPDP consent', type: 'checkbox', text: 'Verifiable parental consent captured', aliases: ['consent'] },
      ],
      submitLabel: s ? 'Save changes' : 'Admit student',
      onSubmit: (v) => {
        const route = v.bus ? (routes.find((r) => r.stops.some((x) => x.name === v.area)) || routes[0]) : null;
        if (s) {
          V.db.update('students', s.id, { name: v.name, first: v.name.split(' ')[0], gender: v.gender, grade: v.grade, section: v.section, dob: v.dob, blood: v.blood, category: v.category, allergies: v.allergies, father: v.father, mother: v.mother, phone: v.phone, email: v.email, area: v.area, route: route ? route.id : null, stop: route ? v.area : null, consent: v.consent });
          V.log(`Updated profile of ${v.name}`, { module: 'students', schoolId: sid }); V.toast('Profile updated', { tone: 'good' });
        } else {
          const all = V.db.where('students', (x) => x.schoolId === sid);
          const seq = all.length + 1;
          const roll = V.studentsOf(sid, v.grade, v.section).length + 1;
          const fee = Math.round(({ 'Pre-primary': 145000, Primary: 158000, Middle: 172000, Secondary: 188000, 'Senior Secondary': 208000 })[V.gradeBand(v.grade)] * (sc.feeMul || 1) / 500) * 500 + (route ? 38000 : 0);
          const rec = V.db.add('students', {
            id: `st-${sid}-n${Date.now().toString(36)}`, schoolId: sid, admNo: `${sc.code}/${V.today.getFullYear()}/${String(seq).padStart(4, '0')}`, name: v.name, first: v.name.split(' ')[0], gender: v.gender, dob: v.dob, grade: v.grade, section: v.section, roll,
            stream: null, house: V.HOUSES[seq % 4], father: v.father, mother: v.mother, phone: v.phone, email: v.email, address: `${v.area || ''}, ${sc.city}`, area: v.area, route: route ? route.id : null, stop: route ? v.area : null, boarder: false,
            blood: v.blood || '', allergies: v.allergies || '', category: v.category || 'General', rte: v.category === 'EWS', aadhaar: 'XXXX XXXX ' + String(Math.floor(1000 + Math.random() * 8999)), apaar: '', pen: '', consent: !!v.consent, admitted: V.iso(V.today), status: 'Active',
            att: 100, score: 70, trend: 0, risk: 8, today: 'P', inTime: '07:45', fee: { annual: fee, paid: 0, due: Math.round(fee * 0.75), overdueDays: 0, concession: null, lastPaid: null },
          });
          V.log(`Admitted ${rec.name} to ${V.fmt.cls(rec.grade, rec.section)} (${rec.admNo})`, { module: 'students', schoolId: sid });
          V.toast(`**${rec.name}** admitted to ${V.fmt.cls(rec.grade, rec.section)} · roll ${roll} · ${route ? 'bus route ' + route.no + ' assigned' : 'no transport'}`, { tone: 'good', action: { label: 'Open', run: () => V.openStudent(rec.id) } });
        }
        onDone ? onDone() : V.refresh();
      },
    });
  };

  /* ---------------------------------------------------------- ID card / TC */
  V.printIdCards = (list) => {
    V.ui.print('ID cards', `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">${list.slice(0, 30).map((s) => { const sc = V.schoolOf(s.schoolId); return `
      <div style="border:1px solid #ddd;border-radius:14px;overflow:hidden;page-break-inside:avoid">
        <div style="background:${sc.color};color:#fff;padding:10px 12px"><b style="font-size:12px">${V.esc(sc.name)}</b><div style="font-size:10px;opacity:.85">${V.esc(sc.campus)}, ${V.esc(sc.city)}</div></div>
        <div style="padding:12px;display:flex;gap:10px"><div style="width:64px;height:76px;border-radius:8px;background:#eee;display:grid;place-items:center;font-weight:700;color:#999">${V.esc(V.initials(s.name))}</div>
        <div style="font-size:11px;line-height:1.5"><b style="font-size:13px">${V.esc(s.name)}</b><br>${V.fmt.cls(s.grade, s.section)} · Roll ${s.roll}<br>Adm. ${V.esc(s.admNo)}<br>APAAR ${s.apaar ? V.esc(s.apaar.replace(/(\d{4})(?=\d)/g, '$1 ')) : 'pending'}<br>Blood ${V.esc(s.blood)} · ${V.esc(s.house)} House<br>${V.fmt.phone(s.phone)}</div></div>
        <div style="padding:0 12px 12px;display:flex;justify-content:space-between;align-items:flex-end"><span style="font-size:10px;color:#777">${s.route ? 'Bus route ' + (V.db.get('routes', s.route) || {}).no : s.boarder ? 'Boarder' : 'Self transport'}</span>${V.ui.qr(s.id, 54)}</div>
      </div>`; }).join('')}</div>`);
  };
  const issueTC = async (s) => {
    if (!(await V.ui.confirm({ title: `Issue transfer certificate to ${s.name}?`, text: 'Checks: library ✓ · labs ✓ · fees ' + (s.fee.due ? `✗ ${V.fmt.inr(s.fee.due)} due` : '✓') + '. The student will be marked as left and their APAAR record updated for portability.', yes: 'Issue TC' }))) return false;
    V.db.update('students', s.id, { status: 'TC issued', tcDate: V.iso(V.today) });
    V.log(`Issued TC to ${s.name} (${s.admNo})`, { module: 'students', schoolId: s.schoolId });
    const sc = V.schoolOf(s.schoolId);
    V.toast(`TC issued to **${s.name}**`, { tone: 'good', action: { label: 'Print TC', run: () => V.ui.print('Transfer Certificate', `<h2 style="text-align:center">${V.esc(sc.name)}, ${V.esc(sc.campus)}</h2><p style="text-align:center">Affiliated to CBSE · No. ${sc.affiliation} · UDISE ${sc.udise}</p><h3 style="text-align:center;margin:18px 0">TRANSFER CERTIFICATE</h3><table>${[['Name of pupil', s.name], ['Admission no.', s.admNo], ['APAAR ID', s.apaar || 'Not generated'], ['PEN', s.pen], ["Father's name", s.father], ["Mother's name", s.mother], ['Date of birth', V.fmt.date(s.dob)], ['Category', s.category], ['Class last studied', V.fmt.cls(s.grade, s.section)], ['Date of admission', V.fmt.date(s.admitted)], ['Attendance (session)', s.att + '%'], ['Conduct', 'Good'], ['Date of issue', V.fmt.date(V.today)], ['Reason', 'Parent request — relocation']].map(([k, v]) => `<tr><th style="width:40%">${k}</th><td>${V.esc(v)}</td></tr>`).join('')}</table><p style="margin-top:40px;display:flex;justify-content:space-between"><span>Class teacher</span><span>Checked by</span><span>Principal</span></p>`) } });
    return true;
  };

  /* ------------------------------------------------------- profile drawer */
  V.openStudent = (id, tab = 'overview') => {
    const s = V.db.get('students', id); if (!s) return V.toast('Student not found', { tone: 'warn' });
    const sc = V.schoolOf(s.schoolId); const rt = s.route ? V.db.get('routes', s.route) : null; const ct = V.classTeacher(s.schoolId, s.grade, s.section);
    const head = `<div style="display:flex;gap:14px;align-items:center;margin-right:6px">${V.ui.avatar(s.name, { size: 58 })}</div>`;
    const tabs = [['overview', 'Overview'], ['academics', 'Academics & HPC'], ['attendance', 'Attendance'], ['fees', 'Fees'], ['ai', 'AI insights']];
    const d = V.ui.drawer({
      size: 'wide', head,
      title: `${V.esc(s.name)} ${s.status !== 'Active' ? V.ui.badge(s.status, 'neutral') : ''}`,
      sub: `${V.fmt.cls(s.grade, s.section)} · Roll ${s.roll} · ${s.admNo} · ${V.esc(sc.short)}`,
      body: `<div class="row wrap gap-s" style="margin-bottom:14px">${V.ui.badge(s.house + ' House', 'brand')}${V.ui.badge(transportOf(s), 'info')}${s.rte ? V.ui.badge('RTE / EWS', 'info') : ''}${s.stream ? V.ui.badge(s.stream, 'neutral') : ''}${V.ui.badge(TODAY[s.today][0] + ' today', TODAY[s.today][1])}${V.ui.badge('Risk ' + V.riskLabel(s.risk), V.riskTone(s.risk))}${s.consent ? '' : V.ui.badge('DPDP consent missing', 'warn')}</div>
        <nav class="tabs" style="margin-bottom:16px">${tabs.map(([k, l]) => `<button type="button" class="tab ${k === tab ? 'on' : ''}" data-act="stab" data-v="${k}">${l}</button>`).join('')}</nav><div class="stab-body"></div>`,
      actions: [{ label: 'Issue TC', kind: 'ghost', icon: 'file', keepOpen: true, onClick: async (api) => { if (await issueTC(s)) { api.close(); V.refresh(); } } }, { label: 'ID card', kind: 'soft', icon: 'id', keepOpen: true, onClick: () => V.printIdCards([s]) }, { label: 'Edit', kind: 'soft', icon: 'edit', onClick: () => V.studentForm(s) }, { label: 'Message parent', kind: 'primary', icon: 'message', keepOpen: true, onClick: () => messageParent(s) }],
      onOpen: (api) => {
        const body = api.el.querySelector('.stab-body');
        const show = (k) => {
          V.$$('.tab', api.el).forEach((t) => t.classList.toggle('on', t.dataset.v === k));
          if (k === 'overview') body.innerHTML = `<div class="grid g2" style="gap:24px">${V.ui.kv([['Date of birth', `${V.fmt.date(s.dob)} (${age(s.dob)} yrs)`], ['Gender', s.gender === 'M' ? 'Male' : 'Female'], ['Blood group', s.blood], ['Allergies', s.allergies || 'None recorded'], ['Category', s.category], ['Admitted', V.fmt.date(s.admitted)], ['Class teacher', ct ? V.esc(ct.name) : '—'], ['APAAR ID', s.apaar ? V.esc(s.apaar.replace(/(\d{4})(?=\d)/g, '$1 ')) : V.ui.badge('Pending', 'warn')], ['PEN (UDISE+)', V.esc(s.pen || '—')], ['Aadhaar', V.esc(s.aadhaar)]])}${V.ui.kv([['Father', V.esc(s.father)], ['Mother', V.esc(s.mother)], ['Mobile', V.fmt.phone(s.phone)], ['E-mail', V.esc(s.email)], ['Address', V.esc(s.address)], ['Transport', rt ? `Route ${rt.no} · ${V.esc(s.stop)} stop · ${V.esc(rt.reg)}` : V.esc(transportOf(s))], ['Today', `${TODAY[s.today][0]}${s.inTime ? ' · in at ' + s.inTime : ''}`], ['Authorised pick-up', `${V.esc(s.father.split(' ')[0])}, ${V.esc(s.mother.split(' ')[0])} (photo verified)`], ['DPDP consent', s.consent ? V.ui.badge('Verified', 'good') : V.ui.badge('Not captured', 'warn')]])}</div>`;
          if (k === 'academics') { const m = subjMarks(s); const h = V.hpcOf(s); body.innerHTML = `<div class="grid g2"><div><h4 style="font-size:13px;margin-bottom:10px">Term 1 — subject performance</h4><div id="sm"></div><p class="muted mt" style="font-size:12.5px">Average ${s.score}% · ${s.trend >= 0 ? '+' : ''}${s.trend} vs last term · CBSE grade ${V.cbseGrade(s.score)}</p></div><div><h4 style="font-size:13px;margin-bottom:4px">Holistic Progress Card (NEP 2020)</h4><p class="muted" style="font-size:12px">Teacher, self & peer assessment blended</p><div id="hpc"></div></div></div>`; V.chart.hbar(body.querySelector('#sm'), { items: m.map((x) => ({ label: x.sub, value: x.v, display: `${x.v} · ${V.cbseGrade(x.v)}`, color: x.v < 50 ? 'var(--s8)' : 'var(--s1)' })), max: 100 }); V.chart.radar(body.querySelector('#hpc'), { axes: Object.keys(h), series: [{ name: s.first, values: Object.values(h) }], size: 270 }); }
          if (k === 'attendance') { const r = V.seeded(V.hash(s.id + 'att')); const months = ['Apr', 'May', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const cols = Array.from({ length: 22 }, (_, i) => String(i + 1)); body.innerHTML = `<div class="row" style="gap:20px;margin-bottom:18px">${V.chart.ring(s.att / 100, { size: 84, stroke: 8, label: s.att + '%', fs: 16 })}<div><b style="font-size:15px">${s.att}% this session</b><p class="muted">${Math.round((100 - s.att) * 1.9)} days missed · CBSE requires 75% to sit board exams</p></div></div><div id="ah"></div><p class="muted mt-s" style="font-size:12px">Each cell is a school day; darker = present, light = absent/late.</p>`; V.chart.heat(body.querySelector('#ah'), { rows: months, cols, value: () => (r.chance(s.att / 100) ? 1 : r.chance(0.3) ? 0.45 : 0.02), max: 1, fmt: (v) => (v > 0.9 ? 'Present' : v > 0.3 ? 'Late' : 'Absent'), colLabelEvery: 5 }); }
          if (k === 'fees') { const pays = V.db.where('payments', (p) => p.studentId === s.id); body.innerHTML = `<div class="kpis" style="box-shadow:none;background:var(--panel-2)">${[['Annual (net)', V.fmt.inr(s.fee.annual)], ['Paid', V.fmt.inr(s.fee.paid)], ['Outstanding', V.fmt.inr(s.fee.due)]].map(([l, v]) => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v" style="font-size:22px">${v}</div></div>`).join('')}</div><div class="row mt between"><span class="muted">${s.fee.concession ? 'Concession: ' + V.esc(s.fee.concession) : 'No concession'}${s.fee.overdueDays ? ' · ' + s.fee.overdueDays + ' days overdue' : ''}</span>${s.fee.annual ? V.ui.btn('Collect fee', { kind: 'brand', size: 'sm', icon: 'rupee', act: 'collect' }) : ''}</div><h4 style="font-size:13px;margin:18px 0 6px">Instalments</h4><table class="tbl"><tbody>${['Q1 · Apr–Jun', 'Q2 · Jul–Sep', 'Q3 · Oct–Dec', 'Q4 · Jan–Mar'].map((q, i) => { const paidQ = Math.round(s.fee.paid / (s.fee.annual / 4 || 1)); const st2 = !s.fee.annual ? ['Waived (RTE)', 'info'] : i < paidQ ? ['Paid', 'good'] : i < 3 ? ['Overdue', 'bad'] : ['Due 10 Jan', 'neutral']; return `<tr><td>${q}</td><td class="r num">${V.fmt.inr(s.fee.annual / 4)}</td><td class="r">${V.ui.badge(st2[0], st2[1])}</td></tr>`; }).join('')}</tbody></table><h4 style="font-size:13px;margin:18px 0 6px">Receipts</h4>${pays.length ? `<table class="tbl"><tbody>${pays.map((p) => `<tr><td>${V.fmt.dt(p.at)}</td><td>${V.esc(p.receipt)}</td><td>${V.esc(p.mode)}</td><td class="r num">${V.fmt.inr(p.amount)}</td><td class="w0">${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', act: 'rcpt', id: p.id, tip: 'Print receipt' })}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No receipts in the last 70 days.</p>'}`; }
          if (k === 'ai') {
            const factors = [['Attendance', s.att < 85 ? 'bad' : s.att < 90 ? 'warn' : 'good', `${s.att}% (school avg 91.5%)`], ['Score trend', s.trend < -4 ? 'bad' : s.trend < 0 ? 'warn' : 'good', `${s.trend >= 0 ? '+' : ''}${s.trend} points this term`], ['Academic level', s.score < 55 ? 'bad' : s.score < 65 ? 'warn' : 'good', `${s.score}% average`], ['Fee stress', s.fee.overdueDays > 60 ? 'bad' : s.fee.overdueDays > 0 ? 'warn' : 'good', s.fee.overdueDays ? `${s.fee.overdueDays} days overdue` : 'None'], ['Wellbeing check-in', s.risk > 60 ? 'warn' : 'good', s.risk > 60 ? 'Mood dip reported 2 weeks ago' : 'Positive']];
            body.innerHTML = `<div class="row" style="gap:18px;margin-bottom:16px">${V.chart.ring(s.risk / 100, { size: 84, stroke: 8, label: String(s.risk), fs: 18, color: `var(--${V.riskTone(s.risk) === 'warn' ? 's4' : V.riskTone(s.risk)})` })}<div><b style="font-size:15px">${V.riskLabel(s.risk)} risk</b><p class="muted">Early-warning model · explains every factor · human review required</p></div></div>
              <div class="list" style="margin:0 -4px">${factors.map(([k2, t, v]) => `<div class="li" style="padding:9px 4px"><span class="ico ${t}">${V.icon(t === 'good' ? 'check' : 'alert', 15)}</span><div class="t"><b>${k2}</b><small>${V.esc(v)}</small></div></div>`).join('')}</div>
              <div class="panel tint mt" style="padding:16px"><div class="row"><span class="orb sm"></span><b style="font-size:13px">Suggested next steps</b></div><ol style="margin:10px 0 0 18px;padding:0;color:var(--ink-2);font-size:13px;line-height:1.7">${s.risk >= 60 ? '<li>Counsellor check-in this week (auto-scheduled slot: Thu 11:20)</li><li>Remedial maths group — 3 sessions</li><li>Call parent; offer instalment plan for pending fee</li>' : s.risk >= 35 ? '<li>Class teacher to monitor attendance for 2 weeks</li><li>Share practice worksheets for weak subjects</li>' : '<li>No action needed — consider for peer-mentor programme</li>'}</ol></div>
              <div class="mt"><div class="row between"><b style="font-size:13px">Parent update (AI draft)</b>${V.ui.btn('Generate', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'draft' })}</div><div class="ai-text mt-s" id="pdraft" style="font-size:13.5px;background:var(--panel-2);border-radius:14px;padding:14px;min-height:60px;color:var(--ink-3)">Click generate to draft a personalised update in English or Hindi.</div></div>`;
          }
        };
        V.bind(api.el, {
          stab: (b) => show(b.dataset.v),
          collect: () => V.collectFee(s.id, () => show('fees')),
          rcpt: (b) => V.printReceipt(V.db.get('payments', b.dataset.id)),
          draft: async () => {
            const el = api.el.querySelector('#pdraft'); el.style.color = ''; el.innerHTML = '<div class="shimmer" style="width:90%"></div><div class="shimmer mt-s" style="width:70%"></div>';
            await V.ai.think(600, 1000);
            const m = subjMarks(s); const best = V.sortBy(m, (x) => x.v, -1)[0], weak = V.sortBy(m, (x) => x.v)[0];
            const txt = V.state.ui.lang === 'hi' ? `नमस्ते ${s.father.split(' ')[0]} जी, ${s.first} की इस टर्म की प्रगति: **${best.sub}** में बहुत अच्छा प्रदर्शन (${best.v}%), जबकि **${weak.sub}** (${weak.v}%) में थोड़े अभ्यास की ज़रूरत है। उपस्थिति ${s.att}% है। कृपया शुक्रवार की PTM में मिलें। — ${ct ? ct.name : 'कक्षा अध्यापक'}`
              : `Dear ${s.father.split(' ')[0]} ji, a quick update on ${s.first}: excellent work in **${best.sub}** (${best.v}%) this term, and **${weak.sub}** (${weak.v}%) needs a little extra practice — I’ve shared worksheets on the app. Attendance is ${s.att}%${s.att < 88 ? ', which we’d love to see above 90%' : ''}. Looking forward to meeting you at Friday’s PTM. — ${ct ? ct.name : 'Class teacher'}`;
            await V.ai.typewrite(el, V.md(txt));
            el.insertAdjacentHTML('afterend', `<div class="row gap-s mt-s" id="pd-acts">${V.ui.btn('Send on WhatsApp', { kind: 'primary', size: 'sm', icon: 'send', act: 'pd-send' })}${V.ui.btn(V.state.ui.lang === 'hi' ? 'English version' : 'हिन्दी में', { kind: 'soft', size: 'sm', icon: 'globe', act: 'pd-lang' })}</div>`);
          },
          'pd-send': (b) => { V.log(`Sent AI-drafted progress update to ${s.father}`, { module: 'communication', schoolId: s.schoolId }); V.toast(`Sent to ${s.father} on WhatsApp`, { tone: 'good' }); b.closest('#pd-acts').remove(); },
          'pd-lang': (b) => { V.setLang(V.state.ui.lang === 'hi' ? 'en' : 'hi'); b.closest('#pd-acts').remove(); api.el.querySelector('[data-act="draft"]').click(); },
        });
        show(tab);
      },
    });
    return d;
  };
  function messageParent(s) {
    V.ui.form({ title: `Message ${s.father}`, sub: `Parent of ${s.name} · ${V.fmt.phone(s.phone)}`, voiceSample: 'channel WhatsApp message please collect the science project kit tomorrow',
      fields: [{ key: 'channel', label: 'Channel', type: 'select', options: ['WhatsApp', 'SMS', 'App notification', 'E-mail'], value: 'WhatsApp', aliases: ['channel', 'via'] }, { key: 'lang', label: 'Language', type: 'select', options: ['English', 'Hindi'], value: V.state.ui.lang === 'hi' ? 'Hindi' : 'English', aliases: ['language'] }, { key: 'msg', label: 'Message', type: 'textarea', required: true, aliases: ['message', 'say', 'text'], placeholder: 'Type or speak the message…' }],
      submitLabel: 'Send', submitIcon: 'send',
      onSubmit: (v) => { V.log(`${v.channel} message sent to ${s.father} (${s.name})`, { module: 'communication', schoolId: s.schoolId }); V.toast(`${v.channel} sent to ${s.father}`, { tone: 'good' }); } });
  }

  /* -------------------------------------------------------------- render */
  function render(root, ctx) {
    const tab = ctx.sub || 'directory';
    const all = V.db.scope('students');
    const list = all.filter((s) => s.status === 'Active');
    const missingApaar = list.filter((s) => !s.apaar && V.gradeIndex(s.grade) >= 3);
    const noConsent = list.filter((s) => !s.consent);
    const pg = V.ui.page(root, {
      title: 'Student <b>records</b>', sub: [`${V.fmt.num(list.length)} enrolled`, `${V.fmt.num(list.filter((s) => s.boarder).length)} boarders`],
      tabs: [{ id: 'directory', label: 'Directory', count: V.fmt.num(list.length) }, { id: 'insights', label: 'Insights' }, { id: 'ids', label: 'APAAR & consent', count: missingApaar.length + noConsent.length }, { id: 'left', label: 'Alumni / TC', count: all.length - list.length || null }],
      tab,
      actions: [{ label: 'Import CSV', icon: 'upload', kind: 'ghost', onClick: () => V.toast('Bulk import: map columns → AI validates 1,240 rows → 6 duplicates flagged (demo)', { tone: 'ai' }) }, { label: 'Export', icon: 'download', kind: 'soft', onClick: () => exportCsv(list) }, { label: 'New admission', icon: 'user-plus', onClick: () => V.studentForm() }],
    });

    V.ai.strip(pg.ai, [
      { tone: 'warn', text: `**${missingApaar.length} students** still don’t have an APAAR ID — CBSE won’t accept them in the LOC for board classes. ${missingApaar.filter((s) => V.gradeIndex(s.grade) >= 11).length} are in classes 9–12.`, action: { label: 'Request consent & generate', icon: 'send', run: () => { V.log(`APAAR consent requests sent to ${missingApaar.length} parents via DigiLocker link`, { module: 'students' }); return `Consent links sent to ${missingApaar.length} parents — IDs auto-generate via UDISE+ as they approve`; } }, secondary: { label: 'View list', go: 'students/ids' } },
      { tone: 'info', text: `**${noConsent.length} families** haven’t given verifiable parental consent under the DPDP Rules. I can send a one-tap consent request with a child-friendly notice.`, action: { label: 'Send consent requests', icon: 'shield-check', run: () => { V.log(`DPDP consent requests sent to ${noConsent.length} families`, { module: 'students' }); return `Consent requests sent to ${noConsent.length} families`; } } },
      { tone: 'good', text: `**${list.filter((s) => s.risk < 20 && s.score > 85).length} high performers** with excellent attendance could be invited to the peer-mentor programme next term.`, action: { label: 'Shortlist mentors', icon: 'award', run: () => 'Mentor shortlist shared with coordinators' } },
    ]);

    if (tab === 'directory') {
      pg.body.innerHTML = `<section class="panel" id="tbl"></section>`;
      const t = V.ui.table(pg.body.querySelector('#tbl'), {
        rows: list, pageSize: 12, search: 'Search name, admission no., parent, phone…', searchKeys: ['name', 'admNo', 'father', 'mother', 'phone', 'apaar'], selectable: true,
        initialSort: null,
        filters: [
          ...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []),
          { key: 'grade', label: 'All classes', options: V.GRADES.filter((g) => list.some((s) => s.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) },
          { key: 'section', label: 'Section', options: ['A', 'B', 'C'] },
          { key: 'house', label: 'House', options: V.HOUSES },
          { key: 'feeSt', label: 'Fee status', options: ['Paid', 'Due', 'Overdue 60+', 'RTE'], test: (r, v) => (v === 'Paid' ? r.fee.due === 0 && r.fee.annual > 0 : v === 'Due' ? r.fee.due > 0 : v === 'RTE' ? r.fee.annual === 0 : r.fee.overdueDays > 60) },
          { key: 'riskSt', label: 'Risk', options: ['High', 'Watch', 'Low'], test: (r, v) => V.riskLabel(r.risk) === v },
          { key: 'tr', label: 'Transport', options: ['Bus', 'Self', 'Boarder'], test: (r, v) => transportOf(r).startsWith(v) },
        ],
        columns: [
          { key: 'name', label: 'Student', sort: true, render: (s) => V.ui.who(s.name, `${s.admNo}${V.isGroup() ? ' · ' + V.schoolOf(s.schoolId).short : ''}`) },
          { key: 'grade', label: 'Class', sort: (s) => V.gradeIndex(s.grade) * 10 + 'ABCDE'.indexOf(s.section), render: (s) => `<b style="font-weight:560">${V.fmt.cls(s.grade, s.section)}</b><div class="muted" style="font-size:12px">Roll ${s.roll}</div>` },
          { key: 'house', label: 'House', render: (s) => `<span class="ink2">${s.house}</span>` },
          { key: 'father', label: 'Parent', render: (s) => `<div>${V.esc(s.father)}</div><div class="muted" style="font-size:12px">${V.fmt.phone(s.phone)}</div>` },
          { key: 'att', label: 'Attendance', sort: true, render: (s) => `<div class="row gap-s">${V.ui.progress(s.att / 100, { tone: s.att < 85 ? 'bad' : s.att < 90 ? 'warn' : 'good', w: 56 })}<span class="num">${s.att}%</span></div>` },
          { key: 'fee', label: 'Fees', sort: (s) => s.fee.due, render: feeBadge },
          { key: 'risk', label: 'AI risk', sort: true, render: (s) => V.ui.badge(`${V.riskLabel(s.risk)} · ${s.risk}`, V.riskTone(s.risk)) },
          { key: 'today', label: 'Today', align: 'c', render: (s) => `<span data-tip="${TODAY[s.today][0]}${s.inTime ? ' · ' + s.inTime : ''}">${V.ui.badge(s.today, TODAY[s.today][1], { dot: false })}</span>` },
        ],
        onRow: (s) => V.openStudent(s.id),
        bulk: [
          { label: 'Message parents', icon: 'send', run: (rows) => { V.log(`Bulk message sent to ${rows.length} parents`, { module: 'communication' }); V.toast(`Message queued to ${rows.length} parents`, { tone: 'good' }); } },
          { label: 'ID cards', icon: 'id', run: (rows) => V.printIdCards(rows) },
          { label: 'Export', icon: 'download', run: (rows) => exportCsv(rows) },
        ],
      });
      if (ctx.query.q) t.setQuery(ctx.query.q);
      if (ctx.query.risk) t.setFilter('riskSt', ctx.query.risk);
    }

    if (tab === 'insights') {
      const byG = V.groupBy(list, (s) => s.grade);
      pg.body.innerHTML = `
        ${V.ui.kpis([{ label: 'Enrolled', value: list.length, sub: `${list.filter((s) => s.gender === 'F').length} girls` }, { label: 'New this session', value: list.filter((s) => s.admitted >= V.iso(V.sessionStart)).length, sub: 'admissions' }, { label: 'RTE / EWS seats', value: list.filter((s) => s.rte).length, sub: 'govt. reimbursed' }, { label: 'APAAR coverage', value: 1 - missingApaar.length / (list.filter((s) => V.gradeIndex(s.grade) >= 3).length || 1), fmt: 'pct' }, { label: 'Avg attendance', value: V.avg(list, (s) => s.att) / 100, fmt: (x) => (x * 100).toFixed(1) + '%' }])}
        <div class="grid g-21 mt">${V.ui.panel({ title: 'Strength by class', sub: 'Boys and girls, stacked', body: '<div class="chart" id="c1"></div>' })}${V.ui.panel({ title: 'Category mix', body: '<div id="c2"></div>' })}</div>
        <div class="grid g3 mt">${V.ui.panel({ title: 'House strength', body: '<div id="c3"></div>' })}${V.ui.panel({ title: 'Transport mode', body: '<div id="c4"></div>' })}${V.ui.panel({ title: 'Risk distribution', sub: 'AI early-warning score bands', body: '<div id="c5"></div>' })}</div>`;
      const grades = V.GRADES.filter((g) => byG[g]);
      V.chart.bar(pg.body.querySelector('#c1'), { labels: grades.map((g) => (g.length > 3 ? g.slice(0, 3) : g)), stacked: true, series: [{ name: 'Boys', values: grades.map((g) => byG[g].filter((s) => s.gender === 'M').length) }, { name: 'Girls', values: grades.map((g) => byG[g].filter((s) => s.gender === 'F').length) }], height: 250 });
      const cat = V.countBy(list, (s) => s.category);
      V.chart.donut(pg.body.querySelector('#c2'), { items: ['General', 'OBC', 'SC', 'ST', 'EWS'].map((k) => ({ label: k, value: cat[k] || 0 })), center: { value: V.fmt.num(list.length), label: 'students' }, size: 160 });
      const hs = V.countBy(list, (s) => s.house);
      V.chart.hbar(pg.body.querySelector('#c3'), { items: V.HOUSES.map((h, i) => ({ label: h, value: hs[h] || 0, color: V.chart.color(i) })) });
      const tr = V.countBy(list, (s) => transportOf(s).split(' ')[0]);
      V.chart.donut(pg.body.querySelector('#c4'), { items: Object.entries(tr).map(([k, v]) => ({ label: k, value: v })), size: 130, thickness: 16 });
      V.chart.hbar(pg.body.querySelector('#c5'), { items: [['Low (0–34)', list.filter((s) => s.risk < 35).length, 'var(--good)'], ['Watch (35–59)', list.filter((s) => s.risk >= 35 && s.risk < 60).length, 'var(--s4)'], ['High (60+)', list.filter((s) => s.risk >= 60).length, 'var(--bad)']].map(([l, v, c]) => ({ label: l, value: v, color: c })) });
    }

    if (tab === 'ids') {
      const rows = list.filter((s) => (!s.apaar && V.gradeIndex(s.grade) >= 3) || !s.consent);
      pg.body.innerHTML = `<div class="grid g3" style="margin-bottom:16px">
        ${V.ui.panel({ title: 'APAAR ID coverage', sub: 'One Nation One Student ID · generated through UDISE+', body: `<div class="row" style="gap:16px">${V.chart.ring(1 - missingApaar.length / (list.length || 1), { size: 76, stroke: 8, label: Math.round((1 - missingApaar.length / (list.length || 1)) * 100) + '%' })}<div><b>${V.fmt.num(missingApaar.length)} pending</b><p class="muted">Board classes prioritised</p></div></div>` })}
        ${V.ui.panel({ title: 'DPDP parental consent', sub: 'Verifiable consent for processing child data', body: `<div class="row" style="gap:16px">${V.chart.ring(1 - noConsent.length / (list.length || 1), { size: 76, stroke: 8, label: Math.round((1 - noConsent.length / (list.length || 1)) * 100) + '%' })}<div><b>${V.fmt.num(noConsent.length)} missing</b><p class="muted">Rules in force by mid-2027</p></div></div>` })}
        ${V.ui.panel({ title: 'UDISE+ PEN', sub: 'Permanent Education Number', body: `<div class="row" style="gap:16px">${V.chart.ring(1, { size: 76, stroke: 8, label: '100%' })}<div><b>All synced</b><p class="muted">Last sync 2 days ago</p></div></div>` })}
      </div><section class="panel" id="tbl2"></section>`;
      V.ui.table(pg.body.querySelector('#tbl2'), {
        rows, pageSize: 10, searchKeys: ['name', 'admNo', 'father'], selectable: true,
        filters: [{ key: 'issue', label: 'All issues', options: ['APAAR missing', 'Consent missing'], test: (r, v) => (v === 'APAAR missing' ? !r.apaar : !r.consent) }],
        columns: [
          { key: 'name', label: 'Student', render: (s) => V.ui.who(s.name, `${V.fmt.cls(s.grade, s.section)} · ${s.admNo}`) },
          { key: 'father', label: 'Parent', render: (s) => `${V.esc(s.father)}<div class="muted" style="font-size:12px">${V.fmt.phone(s.phone)}</div>` },
          { key: 'apaar', label: 'APAAR', render: (s) => (s.apaar ? V.ui.badge('Generated', 'good') : V.gradeIndex(s.grade) < 3 ? V.ui.badge('Not required', 'neutral') : V.ui.badge('Missing', 'warn')) },
          { key: 'consent', label: 'DPDP consent', render: (s) => (s.consent ? V.ui.badge('Verified', 'good') : V.ui.badge('Missing', 'warn')) },
          { key: 'x', label: '', align: 'r', render: () => V.ui.btn('Fix now', { kind: 'soft', size: 'xs', icon: 'sparkles', attrs: 'data-ract="fix"' }) },
        ],
        actions: { fix: (s, el, api) => { if (!s.apaar && V.gradeIndex(s.grade) >= 3) s.apaar = String(Math.floor(1e11 + Math.random() * 9e11)); s.consent = true; V.save(); V.log(`Resolved APAAR/consent for ${s.name}`, { module: 'students', schoolId: s.schoolId }); V.toast(`${s.name}: APAAR generated & consent recorded (parent approved via DigiLocker)`, { tone: 'good' }); api.setRows(list.filter((x) => (!x.apaar && V.gradeIndex(x.grade) >= 3) || !x.consent)); } },
        bulk: [{ label: 'Send DigiLocker consent links', icon: 'send', run: (rs) => { V.log(`Sent ${rs.length} DigiLocker consent links`, { module: 'students' }); V.toast(`${rs.length} consent links sent`, { tone: 'good' }); } }],
        onRow: (s) => V.openStudent(s.id),
      });
    }

    if (tab === 'left') {
      const left = all.filter((s) => s.status !== 'Active');
      pg.body.innerHTML = `<section class="panel" id="tbl3"></section>`;
      V.ui.table(pg.body.querySelector('#tbl3'), { rows: left, searchKeys: ['name', 'admNo'], empty: 'No TCs issued this session', columns: [{ key: 'name', label: 'Student', render: (s) => V.ui.who(s.name, s.admNo) }, { key: 'grade', label: 'Last class', render: (s) => V.fmt.cls(s.grade, s.section) }, { key: 'status', label: 'Status', render: (s) => V.ui.badge(s.status, 'neutral') }, { key: 'tcDate', label: 'Date', render: (s) => V.fmt.date(s.tcDate) }], onRow: (s) => V.openStudent(s.id) });
    }
  }

  function exportCsv(rows) {
    const cols = ['admNo', 'name', 'gender', 'dob', 'grade', 'section', 'roll', 'house', 'father', 'mother', 'phone', 'email', 'category', 'apaar', 'att', 'score'];
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `students-${V.iso(V.today)}.csv`; a.click();
    V.toast(`Exported ${rows.length} students`, { tone: 'good' });
  }

  V.register({
    id: 'students', title: 'Students', group: 'students', icon: 'users', order: 2, aliases: ['student', 'pupils', 'sis', 'directory', 'children'],
    render,
    quick: [{ label: 'New admission', icon: 'user-plus', run: () => V.studentForm() }],
  });
})();

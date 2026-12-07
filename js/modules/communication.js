/* Vidyora — Communication: compose (audience builder + AI writer), circulars, parent inbox (AI triage), analytics, emergency broadcast. */
(function () {
  'use strict';
  const V = window.V;
  const MOD = 'communication';

  /* ------------------------------------------------------------ constants */
  const CHANNELS = ['WhatsApp', 'SMS', 'Email', 'App push', 'IVR'];
  const CH_ICON = { WhatsApp: 'message', SMS: 'phone', Email: 'mail', 'App push': 'bell', IVR: 'volume' };
  // delivered / read / clicked rates per channel (IVR: answered / listened)
  const RATE = { WhatsApp: [0.97, 0.84, 0.31], SMS: [0.94, 0, 0.09], Email: [0.91, 0.42, 0.12], 'App push': [0.88, 0.61, 0.22], IVR: [0.72, 0.58, 0] };
  const COST = { WhatsApp: 0.13, SMS: 0.15, Email: 0.03, 'App push': 0, IVR: 0.55 };
  const SENDER = 'ARNYAS';
  const DLT = [
    { id: '1107169820443317921', name: 'General notice', topic: 'general' },
    { id: '1107169820451186034', name: 'Fee reminder', topic: 'fee' },
    { id: '1107169820462209358', name: 'Holiday / closure', topic: 'holiday' },
    { id: '1107169820470032917', name: 'PTM invitation', topic: 'ptm' },
    { id: '1107169820488851240', name: 'Emergency alert', topic: 'emergency' },
    { id: '1107169820493317702', name: 'Exam schedule', topic: 'exam' },
  ];
  const STAFF_GROUPS = [
    { id: 'teaching', label: 'All teachers', test: (s) => s.type === 'Teaching' },
    { id: 'ct', label: 'Class teachers', test: (s) => !!s.classTeacherOf },
    { id: 'nonteaching', label: 'Non-teaching', test: (s) => s.type === 'Non-teaching' },
    { id: 'transport', label: 'Drivers & attendants', test: (s) => s.role === 'Driver' || s.role === 'Bus Attendant' },
    { id: 'admin', label: 'Office & admin', test: (s) => ['Admin Officer', 'Accountant', 'Counsellor', 'Coordinator', 'IT Administrator'].includes(s.role) },
  ];
  const CATS = ['Fees', 'Transport', 'Academics', 'Attendance', 'Admissions', 'Health', 'Complaint', 'Other'];
  const SLA_H = { High: 4, Medium: 24, Low: 48 };

  const scopeIds = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const short = (id) => (id ? V.schoolName(id, true) : 'All campuses');
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const sum = (arr, fn) => arr.reduce((s, x) => s + (fn ? fn(x) : x), 0);
  const isHi = (t) => /[ऀ-ॿ]/.test(t || '');
  function segments(text) {
    const t = String(text || ''); const uni = isHi(t) || /[^\x00-\x7F₹]/.test(t.replace(/[–—’‘“”]/g, ''));
    const n = t.length; const one = uni ? 70 : 160; const multi = uni ? 67 : 153;
    return { n, uni, segs: n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / multi), max: one };
  }
  function costOf(channels, count, text) {
    const sg = segments(text).segs || 1; const out = {};
    channels.forEach((c) => { out[c] = Math.round(count * COST[c] * (c === 'SMS' ? sg : 1) * 100) / 100; });
    return out;
  }
  function makeStats(channels, count, r) {
    const st = {};
    channels.forEach((c) => {
      const [d, rd, ck] = RATE[c]; const j = () => (r ? r.float(-0.03, 0.03) : (Math.random() - 0.5) * 0.06);
      const del = Math.round(count * V.clamp(d + j(), 0.5, 1)); const read = Math.round(del * V.clamp(rd + (rd ? j() : 0), 0, 1)); const clk = Math.round(read ? read * V.clamp(ck / Math.max(rd, 0.01) + j(), 0, 1) : del * ck);
      st[c] = { sent: count, delivered: del, read, clicked: clk };
    });
    return st;
  }
  /** Live view of a message's numbers: delivery ramps over seconds, reads over ~90 minutes. */
  function liveStats(m) {
    const age = (Date.now() - m.at) / 1000;
    if (m.status === 'Scheduled' && m.at > Date.now()) return { status: 'Scheduled', st: Object.fromEntries(m.channels.map((c) => [c, { sent: 0, delivered: 0, read: 0, clicked: 0 }])) };
    const fd = V.clamp(age / 8, 0, 1); const fr = V.clamp(age / 5400, 0, 1);
    const st = {}; m.channels.forEach((c) => { const s = (m.stats || {})[c] || { sent: m.count, delivered: 0, read: 0, clicked: 0 }; st[c] = { sent: s.sent, delivered: Math.round(s.delivered * fd), read: Math.round(s.read * Math.min(fd, 0.25 + 0.75 * fr)), clicked: Math.round(s.clicked * Math.min(fd, 0.2 + 0.8 * fr)) }; });
    return { status: fd < 1 ? 'Sending' : 'Delivered', st };
  }
  const totals = (st) => { const v = Object.values(st); return { sent: sum(v, (x) => x.sent), delivered: sum(v, (x) => x.delivered), read: sum(v, (x) => x.read), clicked: sum(v, (x) => x.clicked) }; };

  /* ------------------------------------------------------- public sender */
  /**
   * V.sendMessage({audience:{label}|string, channels:[...], text, count, schoolId, title, kind, lang, at}) → message record.
   * Logs into `messages` with simulated per-channel delivery; other modules call this for their outgoing messages.
   */
  V.sendMessage = (o) => {
    o = o || {};
    const channels = (o.channels && o.channels.length ? o.channels : ['WhatsApp']).filter((c) => CHANNELS.includes(c));
    const count = Math.max(1, Math.round(o.count || 1));
    const text = String(o.text || '').slice(0, 600);
    const at = o.at && o.at > Date.now() + 60000 ? o.at : Date.now();
    const sid = o.schoolId !== undefined ? o.schoolId : (V.isGroup() ? null : V.state.ui.school);
    const m = V.db.add('messages', {
      schoolId: sid, title: o.title || text.split(/[.!?\n]/)[0].slice(0, 60) || 'Message', text,
      audience: { label: typeof o.audience === 'string' ? o.audience : ((o.audience && o.audience.label) || `${count} recipients`) },
      channels, count, at, by: o.by || V.role().name, status: at > Date.now() ? 'Scheduled' : 'Delivered',
      stats: makeStats(channels, count), cost: sum(Object.values(costOf(channels, count, text))), lang: o.lang || (isHi(text) ? 'hi' : 'en'), kind: o.kind || 'Campaign',
      dlt: channels.includes('SMS') ? (o.dlt || pickDlt(text).id) : null,
    });
    if (!o.quiet) V.log(`${m.kind === 'Automation' ? 'Automated message' : 'Message'} “${m.title}” ${m.status === 'Scheduled' ? 'scheduled' : 'sent'} to ${m.audience.label} via ${channels.join(', ')}`, { module: MOD, schoolId: sid });
    return m;
  };
  function pickDlt(text) {
    const t = String(text || '').toLowerCase();
    return DLT.find((d) => (d.topic === 'fee' && /fee|dues|payment/.test(t)) || (d.topic === 'holiday' && /holiday|closed|closure|leave early/.test(t)) || (d.topic === 'ptm' && /ptm|parent.teacher/.test(t)) || (d.topic === 'emergency' && /urgent|emergency|breakdown|immediately/.test(t)) || (d.topic === 'exam' && /exam|test|date ?sheet/.test(t))) || DLT[0];
  }

  /* ---------------------------------------------------------- audiences */
  const activeStudents = (sids) => V.db.all('students').filter((s) => s.status === 'Active' && sids.includes(s.schoolId));
  const families = (list) => new Set(list.map((s) => s.phone)).size;
  const isDefaulter = (s) => s.fee && s.fee.due > 0 && s.fee.overdueDays > 0;
  /** "Classes 6–8" for consecutive classes, else "Class 3, Class 5"; Hindi variant with hi=true. */
  function gradesLabel(gs, hi) {
    if (!gs || !gs.length) return hi ? 'सभी कक्षाओं' : 'all classes';
    const ix = gs.map((g) => V.GRADES.indexOf(g)).sort((x, y) => x - y); const run = ix.every((v, i) => !i || v === ix[i - 1] + 1);
    const nm = (g) => (hi ? (/^\d/.test(g) ? 'कक्षा ' + g : g) : V.fmt.grade(g));
    if (gs.length >= 3 && run) { const a = V.GRADES[ix[0]]; const b = V.GRADES[ix[ix.length - 1]]; return hi ? `${/^\d/.test(a) ? 'कक्षा ' + a : a}–${b}` : `${/^\d/.test(a) ? 'Classes ' + a : a}–${b}`; }
    return gs.length > 4 ? (hi ? `${gs.length} कक्षाओं` : `${gs.length} classes`) : gs.map(nm).join(', ');
  }
  function resolveAudience(a) {
    const sids = a.schools && a.schools.length ? a.schools : scopeIds();
    if (a.type === 'staff') {
      const groups = STAFF_GROUPS.filter((g) => (a.staff || []).includes(g.id));
      const list = V.db.all('staff').filter((s) => sids.includes(s.schoolId) && (!groups.length || groups.some((g) => g.test(s))));
      return { n: list.length, students: 0, list, label: `${groups.length ? groups.map((g) => g.label).join(' + ') : 'All staff'}${sids.length > 1 ? '' : ' · ' + short(sids[0])}` };
    }
    let list = activeStudents(sids);
    if (a.grades && a.grades.length) list = list.filter((s) => a.grades.includes(s.grade));
    if (a.sections && a.sections.length) list = list.filter((s) => a.sections.includes(s.section));
    if (a.houses && a.houses.length) list = list.filter((s) => a.houses.includes(s.house));
    if (a.routes && a.routes.length) list = list.filter((s) => a.routes.includes(s.route));
    if (a.defaulters) list = list.filter(isDefaulter);
    if (a.boarders) list = list.filter((s) => s.boarder);
    const bits = [];
    bits.push(a.grades && a.grades.length ? gradesLabel(a.grades) : 'All classes');
    if (a.sections && a.sections.length) bits.push('section ' + a.sections.join('/'));
    if (a.houses && a.houses.length) bits.push(a.houses.join('/') + ' house');
    if (a.routes && a.routes.length) bits.push(a.routes.length === 1 ? 'Route ' + ((V.db.get('routes', a.routes[0]) || {}).no || '') : a.routes.length + ' bus routes');
    if (a.defaulters) bits.push('fee defaulters');
    if (a.boarders) bits.push('boarders');
    return { n: families(list), students: list.length, list, label: `Parents · ${bits.join(' · ')}${sids.length > 1 ? (sids.length === V.schools().length ? ' · all campuses' : ' · ' + sids.map(short).join(', ')) : ' · ' + short(sids[0])}` };
  }

  /* --------------------------------------------------------- AI writer */
  const TONES = ['Warm', 'Formal', 'Urgent', 'Brief'];
  const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
  const dEn = (iso) => { const d = V.parseISO(iso); return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]}, ${d.getDate()} ${V.MONTHS[d.getMonth()]}`; };
  const dHi = (iso) => { const d = V.parseISO(iso); return `${HI_DAYS[d.getDay()]}, ${d.getDate()} ${HI_MONTHS[d.getMonth()]}`; };
  const TOPICS = [
    { id: 'staffmeet', re: /staff meeting|teachers'? meeting|faculty meeting|स्टाफ़? (मीटिंग|बैठक)/, en: (c) => `the staff meeting is on ${dEn(c.date)}${c.time ? ' at ' + c.time : ''}${c.place ? ' in the ' + c.place : ''}. Agenda: half-yearly results and the PTM plan. Please be on time.`, hi: (c) => `स्टाफ़ बैठक ${dHi(c.date)} को ${c.timeHi ? c.timeHi + ' ' : ''}${c.place ? c.place + ' में ' : ''}होगी। विषय: अर्धवार्षिक परिणाम और PTM की तैयारी। कृपया समय पर पहुँचें।` },
    { id: 'winter', re: /winter break|winter vacation|winter holidays?|vacation|शीतकालीन|सर्दियों की छुट्टी/, en: (c) => `the school will remain closed for winter break from ${dEn(c.date)} to ${dEn(c.date2)}. Classes resume on ${dEn(c.date3)}. Holiday homework is on the Vidyora app, and the school office stays open from 9 am to 1 pm on weekdays.`, hi: (c) => `शीतकालीन अवकाश के लिए स्कूल ${dHi(c.date)} से ${dHi(c.date2)} तक बंद रहेगा। कक्षाएँ ${dHi(c.date3)} से फिर शुरू होंगी। छुट्टियों का होमवर्क Vidyora ऐप पर है, और स्कूल कार्यालय कार्य दिवसों में सुबह 9 से दोपहर 1 बजे तक खुला रहेगा।` },
    { id: 'ptm', re: /ptm|parent.?teacher|meeting with (the )?teachers|पीटीएम|अभिभावक.शिक्षक/, en: (c) => `the Parent-Teacher Meeting for ${c.who} is on ${dEn(c.date)}, ${c.time || '9:00 am to 12:30 pm'}. Please meet the class teacher to discuss ${c.kid}'s half-yearly progress; report cards will be shared in person.`, hi: (c) => `${c.whoHi} की अभिभावक-शिक्षक बैठक ${dHi(c.date)} को ${c.timeHi || 'सुबह 9 बजे से दोपहर 12:30 बजे तक'} होगी। कृपया कक्षा अध्यापक से मिलकर बच्चे की अर्धवार्षिक प्रगति पर बात करें; रिपोर्ट कार्ड वहीं दिए जाएँगे।` },
    { id: 'holiday', re: /holiday|closed|closure|shut|no school|rain|leave early|early dispersal|छुट्टी|अवकाश|बंद रहेगा/, en: (c) => `school will remain closed on ${dEn(c.date)}${c.reason ? ' due to ' + c.reason : ''}. Classes resume on the next working day; online homework will be shared on the app.`, hi: (c) => `${dHi(c.date)} को${c.reasonHi ? ' ' + c.reasonHi + ' के कारण' : ''} स्कूल बंद रहेगा। अगले कार्य दिवस से कक्षाएँ सामान्य रूप से चलेंगी; होमवर्क ऐप पर भेजा जाएगा।` },
    { id: 'fee', re: /fee|dues|instal|payment|pending amount|फ़ीस|फीस/, en: (c) => `the ${c.quarter} fee instalment is due by ${dEn(c.date)}. You can pay in under a minute on the Vidyora app (UPI, cards, net banking) or at the school counter. Please ignore this if already paid.`, hi: (c) => `${c.quarterHi} की फ़ीस की किस्त ${dHi(c.date)} तक जमा करनी है। आप Vidyora ऐप पर UPI, कार्ड या नेट बैंकिंग से एक मिनट में भुगतान कर सकते हैं, या स्कूल काउंटर पर जमा करें। यदि भुगतान हो चुका है तो कृपया इस संदेश को अनदेखा करें।` },
    { id: 'exam', re: /exam|test|date ?sheet|assessment|unit test|परीक्षा/, en: (c) => `the half-yearly examinations for ${c.who} begin on ${dEn(c.date)}. The date sheet and syllabus are on the app. Children should reach by 7:45 am with their admit cards.`, hi: (c) => `${c.whoHi} की अर्धवार्षिक परीक्षाएँ ${dHi(c.date)} से शुरू होंगी। डेटशीट और सिलेबस ऐप पर उपलब्ध हैं। बच्चे प्रवेश पत्र के साथ सुबह 7:45 बजे तक स्कूल पहुँचें।` },
    { id: 'uniform', re: /uniform|winter wear|blazer|sweater/, en: (c) => `winter uniform (blazer, grey trousers/skirt with tights and the school muffler) is compulsory from ${dEn(c.date)}. Uniforms are available at the school store, 8 am to 2 pm.`, hi: (c) => `${dHi(c.date)} से सर्दियों की यूनिफ़ॉर्म (ब्लेज़र, ग्रे पैंट/स्कर्ट और स्कूल मफ़लर) अनिवार्य होगी। यूनिफ़ॉर्म स्कूल स्टोर पर सुबह 8 से दोपहर 2 बजे तक मिलती है।` },
    { id: 'trip', re: /trip|excursion|picnic|visit to|outing/, en: (c) => `${c.who} will go on an educational trip on ${dEn(c.date)}. Please give consent on the app by ${dEn(V.iso(V.addDays(V.parseISO(c.date), -3)))}. Children should carry a water bottle and a packed lunch.`, hi: (c) => `${c.whoHi} ${dHi(c.date)} को शैक्षिक भ्रमण पर जाएँगे। कृपया ऐप पर अपनी सहमति दें। बच्चे पानी की बोतल और टिफ़िन साथ लाएँ।` },
    { id: 'event', re: /sports day|annual day|function|celebration|event|fest|exhibition|competition|खेल दिवस|वार्षिक (समारोह|उत्सव)|समारोह/, en: (c) => `you are warmly invited to our ${c.eventName || 'Annual Day'} on ${dEn(c.date)} at ${c.time || '10:00 am'} in the school auditorium. Please carry the invitation pass shared on the app.`, hi: (c) => `${dHi(c.date)} को ${c.timeHi || 'सुबह 10 बजे'} स्कूल सभागार में होने वाले ${c.eventNameHi || 'वार्षिक समारोह'} में आप सादर आमंत्रित हैं। कृपया ऐप पर भेजा गया पास साथ लाएँ।` },
    { id: 'transport', re: /bus|transport|route|van|pickup|drop/, en: (c) => `bus timings change from ${dEn(c.date)} as per the winter schedule — morning pick-up will be 10 minutes later at every stop. Live bus tracking is on the app.`, hi: (c) => `${dHi(c.date)} से सर्दियों के समय के अनुसार बस का समय बदलेगा — सुबह हर स्टॉप पर बस 10 मिनट देर से आएगी। बस की लाइव लोकेशन ऐप पर देखें।` },
    { id: 'health', re: /health|vaccin|check.?up|dental|eye camp|medical/, en: (c) => `a free health check-up camp (dental, eye and BMI) will be held on ${dEn(c.date)} for ${c.who}. Reports will be shared on the app within a week.`, hi: (c) => `${dHi(c.date)} को ${c.whoHi} के लिए निःशुल्क स्वास्थ्य जाँच शिविर (दाँत, आँख और BMI) लगेगा। रिपोर्ट एक सप्ताह में ऐप पर भेजी जाएगी।` },
  ];
  function wrap(tone, body, lang, sc, staff) {
    const name = sc ? `${sc.name}, ${sc.campus}` : 'Aranya Education Society';
    if (staff) {
      const capS = body.charAt(0).toUpperCase() + body.slice(1);
      if (lang === 'hi') return tone === 'Brief' ? `${capS} — ${sc ? sc.short : 'Aranya'}` : tone === 'Urgent' ? `ज़रूरी: ${body} — ${name}` : `प्रिय साथियों,\n${tone === 'Formal' ? 'सूचित किया जाता है कि ' : ''}${body}\nधन्यवाद,\nप्रधानाचार्य, ${name}`;
      return tone === 'Brief' ? `${capS} — ${sc ? sc.short : 'Aranya'}` : tone === 'Urgent' ? `IMPORTANT: ${capS} — ${name}` : `Dear Colleagues,\n${tone === 'Formal' ? 'This is to inform you that ' + body : 'A quick note: ' + body}\nThank you,\nPrincipal, ${name}`;
    }
    if (lang === 'hi') {
      if (tone === 'Brief') return body.charAt(0).toUpperCase() + body.slice(1) + ` — ${sc ? sc.short : 'Aranya'}`;
      if (tone === 'Urgent') return `ज़रूरी सूचना: ${body} — ${name}`;
      if (tone === 'Formal') return `आदरणीय अभिभावक,\nआपको सूचित किया जाता है कि ${body}\nधन्यवाद,\nप्रधानाचार्य, ${name}`;
      return `प्रिय अभिभावक,\n${body}\nसादर,\n${name}`;
    }
    const cap = body.charAt(0).toUpperCase() + body.slice(1);
    if (tone === 'Brief') return `${cap} — ${sc ? sc.short : 'Aranya'}`;
    if (tone === 'Urgent') return `IMPORTANT: ${cap} — ${name}`;
    if (tone === 'Formal') return `Dear Parent/Guardian,\nThis is to inform you that ${body}\nRegards,\nPrincipal, ${name}`;
    return `Dear Parents,\nWe'd like to let you know that ${body}\nWarm regards,\n${name}`;
  }
  /** AI writer: one-line intent → {en, hi, topic}. */
  function writeMessage(intent, tone, aud, sid) {
    const raw = String(intent || '').trim().replace(/^(सभी\s+)?(अभिभावकों|पेरेंट्स|माता-पिता|स्टाफ़?)\s+को\s+(संदेश\s+|मैसेज\s+|सूचना\s+)?(भेजो|भेजें|भेज दो|बताओ|बता दो|बताएँ)\s*(कि\s+)?/, '');
    const t = raw.toLowerCase(); const tn = V.ai.norm(raw); const sc = sid ? V.schoolOf(sid) : null;
    const staff = !!(aud && aud.type === 'staff');
    const topic = TOPICS.find((x) => x.re.test(t) || x.re.test(tn));
    const nextWork = (n) => { let d = V.addDays(V.today, n); if (d.getDay() === 0) d = V.addDays(d, 1); return V.iso(d); };
    const pd = V.ai.parseDate(t) || V.ai.parseDate(tn) || (/आज/.test(t) ? V.iso(V.today) : /परसों/.test(t) ? nextWork(2) : /(^|\s)कल(\s|$)/.test(t) ? nextWork(1) : null);
    const date = pd || V.iso(V.addDays(V.today, topic && topic.id === 'fee' ? 6 : topic && topic.id === 'staffmeet' ? 0 : 3));
    const tm = V.ai.parseTime((t.match(/\b(?:at|from)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/) || t.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/) || [])[1] || '');
    const MI = (m) => V.MONTHS.findIndex((x) => x.toLowerCase() === m.slice(0, 3).toLowerCase());
    const rgx = t.match(/(\d{1,2})\s*([a-z]{3,9})\s*(?:to|till|until|-|–)\s*(\d{1,2})\s*([a-z]{3,9})/);
    const yr = V.today.getFullYear(); let wd1 = V.iso(new Date(yr, 11, 24)); let wd2 = V.iso(new Date(yr + 1, 0, 1));
    if (rgx && MI(rgx[2]) >= 0 && MI(rgx[4]) >= 0) { const m1 = MI(rgx[2]); const m2 = MI(rgx[4]); wd1 = V.iso(new Date(m1 < V.today.getMonth() - 2 ? yr + 1 : yr, m1, +rgx[1])); wd2 = V.iso(new Date(m2 < m1 ? yr + 1 : V.parseISO(wd1).getFullYear(), m2, +rgx[3])); }
    let wd3 = V.addDays(V.parseISO(wd2), 1); if (wd3.getDay() === 0) wd3 = V.addDays(wd3, 1);
    const pl = t.match(/\bin the ([a-z ]*?(room|auditorium|library|hall|lab))\b/);
    const grades = aud && aud.grades && aud.grades.length ? aud.grades : null;
    const who = gradesLabel(grades); const whoHi = gradesLabel(grades, true);
    const rs = t.match(/due to ([a-z ]+?)(?:\.|,|$)/); const reason = rs ? rs[1].trim() : /rain/.test(t) ? 'heavy rain' : /pollution|aqi|smog|grap/.test(t) ? 'severe air quality' : '';
    const reasonHi = /rain/.test(reason) ? 'भारी बारिश' : /air|pollution|aqi|smog/.test(reason) ? 'ख़राब वायु गुणवत्ता' : reason ? reason : '';
    const timeStr = tm ? V.fmt.time(V.parseISO(date).setHours(+tm.slice(0, 2), +tm.slice(3), 0, 0)) : null;
    const q = V.today.getMonth() >= 9 ? 'Q4 (Jan–Mar)' : 'Q3 (Oct–Dec)';
    const ev = t.match(/(sports day|annual day|science exhibition|founders'? day|christmas carnival|book fair)/) || (/खेल दिवस/.test(t) ? [0, 'sports day'] : /वार्षिक/.test(t) ? [0, 'annual day'] : null);
    const c = { date: topic && topic.id === 'winter' ? wd1 : date, date2: wd2, date3: V.iso(wd3), place: pl ? pl[1].replace(/\bav\b/, 'AV') : null, time: timeStr, timeHi: tm ? HI_TIME(tm) : null, who, whoHi, kid: 'your child', reason, reasonHi, quarter: q, quarterHi: q.startsWith('Q4') ? 'चौथी तिमाही (जनवरी–मार्च)' : 'तीसरी तिमाही (अक्टूबर–दिसंबर)', eventName: ev ? ev[1].replace(/\b[a-z]/g, (x) => x.toUpperCase()) : null, eventNameHi: ev ? ({ 'sports day': 'खेल दिवस', 'annual day': 'वार्षिक समारोह' }[ev[1]] || ev[1]) : null };
    if (topic) return { topic: topic.id, date: c.date, en: wrap(tone, topic.en(c), 'en', sc, staff), hi: wrap(tone, topic.hi(c), 'hi', sc, staff) };
    const clean = raw.replace(/^(all\s+)?(class teachers|teachers|staff)\s+/i, '').replace(/^(tell|inform|remind|let)\s+(all\s+)?(the\s+)?(parents|families|staff|everyone)\s+(that|about|to)?\s*/i, '').replace(/^(send|write)\s+(a\s+)?(message|note|sms|whatsapp)\s+(to\s+\S+\s+)?(saying|that|about)?\s*/i, '');
    const body = clean ? clean.replace(/\.?$/, '.') : 'there is an update from the school. Please check the app for details.';
    if (isHi(body)) return { topic: 'general', date, en: wrap(tone, 'there is an update from the school. Please check the Vidyora app for details.', 'en', sc, staff), hi: wrap(tone, body.replace(/\.$/, '।'), 'hi', sc, staff) };
    return { topic: 'general', date, en: wrap(tone, body.charAt(0).toLowerCase() + body.slice(1), 'en', sc, staff), hi: wrap(tone, `विद्यालय की ओर से सूचना: “${body}”`, 'hi', sc, staff) };
  }
  const PHRASES = [[/\btomorrow\b/gi, 'कल'], [/\btoday\b/gi, 'आज'], [/\bschool\b/gi, 'स्कूल'], [/\bparents?\b/gi, 'अभिभावक'], [/\bchildren\b|\bstudents\b/gi, 'बच्चे'], [/\bwill be\b/gi, 'होगा'], [/\bclosed\b/gi, 'बंद'], [/\bholiday\b/gi, 'छुट्टी'], [/\bplease\b/gi, 'कृपया'], [/\bthank you\b/gi, 'धन्यवाद'], [/\bbus\b/gi, 'बस'], [/\blate\b/gi, 'देर से'], [/\bfee\b/gi, 'फ़ीस'], [/\bmeeting\b/gi, 'बैठक'], [/\bexam(s|ination)?\b/gi, 'परीक्षा'], [/\bclass\b/gi, 'कक्षा'], [/\band\b/gi, 'और'], [/\bat\b/gi, 'पर'], [/\bon\b/gi, 'को'], [/\bthe\b|\ba\b|\ban\b/gi, '']];
  function translateHi(text, tone, aud, sid) {
    const body = String(text || '').replace(/^(dear (parents|parent\/guardian|colleagues),?\s*)/i, '').replace(/\n?(warm regards|regards|thank you),?[\s\S]*$/i, '').trim();
    const w = writeMessage(body, tone || 'Warm', aud, sid);
    if (w.topic !== 'general') return w.hi;
    let t = body; PHRASES.forEach(([re, v]) => { t = t.replace(re, v); });
    const sc = sid ? V.schoolOf(sid) : null; const words = body.split(/\s+/).length; const left = t.split(/\s+/).filter((x) => /^[a-z]{3,}$/i.test(x)).length;
    return left / Math.max(words, 1) < 0.25 ? wrap(tone || 'Warm', t.replace(/\s{2,}/g, ' ').trim(), 'hi', sc, aud && aud.type === 'staff') : wrap(tone || 'Warm', `विद्यालय की ओर से सूचना: “${body.replace(/\s*\n+\s*/g, ' ')}”`, 'hi', sc, aud && aud.type === 'staff');
  }

  /* ---------------------------------------------------------------- seeds */
  const SEED_MSGS = [
    ['Q3 fee reminder', 'Dear Parents, the Q3 instalment (Oct–Dec) is due by 10 Dec. Pay in a minute on the Vidyora app or at the school counter. Please ignore if already paid.', 'Campaign', ['WhatsApp', 'SMS'], 'def'],
    ['PTM this Saturday', 'Dear Parents, the Parent-Teacher Meeting for Classes 1–8 is on Saturday, 9:00 am to 12:30 pm. Report cards will be shared in person.', 'Campaign', ['WhatsApp', 'App push', 'Email'], 'parents'],
    ['Winter uniform from 1 Dec', 'Winter uniform is compulsory from 1 December. Blazers and mufflers are available at the school store, 8 am to 2 pm.', 'Circular', ['App push', 'Email'], 'parents'],
    ['Annual Sports Day', 'You are warmly invited to the Annual Sports Day on Saturday at 9:30 am on the main field. Please carry the pass shared on the app.', 'Campaign', ['WhatsApp', 'Email', 'App push'], 'parents'],
    ['Staff meeting · 2:30 pm', 'Staff meeting in the AV room at 2:30 pm today. Agenda: half-yearly results analysis and PTM plan.', 'Campaign', ['WhatsApp', 'App push'], 'staff'],
    ['Half-yearly date sheet', 'The half-yearly examination date sheet and syllabus for Classes 6–12 are now on the app. Exams begin on 14 December.', 'Circular', ['App push', 'Email', 'WhatsApp'], 'parents'],
    ['Health check-up camp', 'A free dental and eye check-up camp will be held this Thursday for Classes 1–5. Reports will be shared on the app.', 'Campaign', ['App push', 'WhatsApp'], 'parents'],
    ['Bus running late', 'Your child’s bus is running about 15 minutes late due to traffic. Live location is on the app.', 'Alert', ['WhatsApp', 'SMS', 'App push'], 'route'],
    ['GRAP Stage III — outdoor activities suspended', 'Due to severe air quality (GRAP Stage III), all outdoor activities are suspended until further notice. Classes continue; children should carry masks.', 'Emergency', ['WhatsApp', 'SMS', 'App push', 'IVR'], 'parents'],
  ];
  function seedMessages() {
    const r = V.seeded(52011); const out = [];
    V.schools().forEach((sc) => {
      const kids = activeStudents([sc.id]); const fam = families(kids); const staffN = V.db.where('staff', (s) => s.schoolId === sc.id).length; const def = families(kids.filter(isDefaulter));
      const routes = V.db.where('routes', (x) => x.schoolId === sc.id);
      for (let d = 1; d <= 30; d++) { const n = r.int(18, 52); const at = V.at(9, r.int(5, 40), -d); if (V.parseISO(V.iso(at)).getDay() === 0) continue; out.push({ id: `msg-${sc.id}-abs${d}`, schoolId: sc.id, title: 'Absence alerts', text: 'Your ward was marked absent today. Reply to this message if this is unexpected, or apply for leave on the app.', audience: { label: `Parents of ${n} absent students` }, channels: ['WhatsApp', 'SMS'], count: n, at, by: 'Automation', status: 'Delivered', stats: makeStats(['WhatsApp', 'SMS'], n, r), cost: 0, lang: 'en', kind: 'Automation', dlt: DLT[0].id }); }
      SEED_MSGS.forEach((t, i) => {
        if (t[0].startsWith('GRAP') && !['dwk', 'ggn', 'nda'].includes(sc.id)) return;
        if (!r.chance(0.8)) return;
        const count = t[4] === 'staff' ? staffN : t[4] === 'def' ? Math.max(def, 20) : t[4] === 'route' ? (routes.length ? r.pick(routes).students || 38 : 38) : fam;
        const at = V.at(r.int(8, 19), r.pick([0, 15, 30, 45]), -r.int(2, 44));
        const label = t[4] === 'staff' ? `All staff · ${sc.short}` : t[4] === 'def' ? `Parents · fee defaulters · ${sc.short}` : t[4] === 'route' ? `Parents · Route ${routes.length ? r.pick(routes).no : 7} · ${sc.short}` : `Parents · all classes · ${sc.short}`;
        const m = { id: `msg-${sc.id}-${String(i + 1).padStart(2, '0')}`, schoolId: sc.id, title: t[0], text: t[1], audience: { label }, channels: t[3], count, at, by: r.pick([sc.principal, 'Admissions office', 'Accounts office']), status: 'Delivered', stats: makeStats(t[3], count, r), lang: 'en', kind: t[2], dlt: t[3].includes('SMS') ? pickDlt(t[1]).id : null };
        m.cost = sum(Object.values(costOf(t[3], count, t[1]))); out.push(m);
      });
      [['rain', -118, 0.8], ['early', -57, 0.5], ['bus', -19, 0.7]].forEach(([tid, off, p]) => {
        if (!r.chance(p) || (tid === 'rain' && sc.id === 'lko')) return;
        const t = EMG.find((x) => x.id === tid); const rt = routes.length ? r.pick(routes) : null; if (tid === 'bus' && !rt) return;
        const d = V.addDays(V.today, off); if (d.getDay() === 0) return;
        const o = { sc: `${sc.name}, ${sc.campus}`, day: dEn(V.iso(V.addDays(d, 1))), dayHi: dHi(V.iso(V.addDays(d, 1))), time: '12:30', reason: REASONS[1][0], reasonHi: REASONS[1][1], no: rt ? rt.no : '', stop: rt ? (rt.stops[2] || rt.stops[0]).name : '' };
        Object.assign(o, dayPh(V.addDays(d, 1), d));
        const count = tid === 'bus' ? r.int(24, 46) : fam; const ch = t.ch;
        const text = `${t.en(o)}\n\n${t.hi(o)}`;
        out.push({ id: `msg-${sc.id}-em-${tid}`, schoolId: sc.id, title: tid === 'bus' ? `${t.title} · Route ${rt.no}` : t.title, text, audience: { label: tid === 'bus' ? `Parents · Route ${rt.no} · ${sc.short}` : `All parents and staff · ${sc.short}` }, channels: ch, count, at: V.at(tid === 'early' ? 10 : tid === 'bus' ? 7 : 18, r.int(5, 50), off), by: sc.principal, status: 'Delivered', stats: makeStats(ch, count, r), cost: sum(Object.values(costOf(ch, count, text))), lang: 'both', kind: 'Emergency', dlt: ch.includes('SMS') ? DLT.find((x) => x.topic === 'emergency').id : null });
      });
      out.forEach((m) => { if (m.kind === 'Automation') m.cost = sum(Object.values(costOf(m.channels, m.count, m.text))); });
    });
    const all = families(activeStudents(V.schools().map((s) => s.id)));
    [['Season’s greetings from the Chairman', 'Dear Parents, as we close the term, thank you for your partnership. Wishing your family a joyful winter break. — Chairman, Aranya Education Society', ['Email', 'App push'], -9], ['Group-wide survey: school transport', 'Help us improve school transport — a 2-minute survey is on the app. Your feedback goes straight to the transport committee.', ['WhatsApp', 'App push'], -16]].forEach((g, i) => {
      out.push({ id: `msg-grp-${i + 1}`, schoolId: null, title: g[0], text: g[1], audience: { label: 'Parents · all campuses' }, channels: g[2], count: all, at: V.at(18, 30, g[3]), by: 'Group office', status: 'Delivered', stats: makeStats(g[2], all, r), cost: sum(Object.values(costOf(g[2], all, g[1]))), lang: 'en', kind: 'Campaign', dlt: null });
    });
    const prior = V.db.has('messages') ? V.db.all('messages').filter((m) => !out.some((o) => o.id === m.id)) : [];
    V.db.set('messages', V.sortBy(out.concat(prior), (m) => -m.at));
  }

  const Q = [
    ['Fees', 'High', 'Negative', 'I paid the Q3 fee on 2 Dec by UPI but the app still shows it pending and I got a late-fine message. Please check urgently.', 'en'],
    ['Fees', 'Medium', 'Neutral', 'Can we pay the remaining fee in two parts this quarter? Salary is delayed this month.', 'en'],
    ['Transport', 'High', 'Negative', 'Bus aaj phir 25 minute late aayi, bacche dhoop mein khade rahe. Ye roz ho raha hai.', 'hinglish'],
    ['Transport', 'Medium', 'Neutral', 'We are shifting to {area} next month. Can {first} be moved to a bus that stops there?', 'en'],
    ['Academics', 'Medium', 'Neutral', 'Could you share the syllabus for the half-yearly maths exam? The copy in the diary is torn.', 'en'],
    ['Academics', 'Low', 'Positive', 'Thank you to the class teacher for the extra help with reading. {first} is much more confident now.', 'en'],
    ['Attendance', 'Medium', 'Neutral', '{first} has fever, please mark leave for today and tomorrow. Medical certificate will follow.', 'en'],
    ['Attendance', 'Low', 'Neutral', 'कल परिवार में शादी है, {first} की एक दिन की छुट्टी मंज़ूर कर दें।', 'hi'],
    ['Health', 'High', 'Negative', '{first} came home with a swollen eye after the games period and nobody informed us. What happened?', 'en'],
    ['Complaint', 'High', 'Negative', 'My child is being teased by older students on the bus every day. I want this stopped immediately.', 'en'],
    ['Complaint', 'Medium', 'Negative', 'Canteen ka khana bahut oily hai, kai baar shikayat kar chuke hain.', 'hinglish'],
    ['Admissions', 'Medium', 'Positive', 'My younger daughter needs admission in Nursery next year. Is there sibling priority?', 'en'],
    ['Other', 'Low', 'Neutral', 'Lost a blue water bottle with a name sticker on Monday. Is it in lost and found?', 'en'],
    ['Fees', 'Low', 'Neutral', 'Please send the fee receipts for the last two quarters for income-tax (80C) purposes.', 'en'],
    ['Academics', 'High', 'Negative', 'Report card mein maths ke marks galat chadhe hain — answer sheet mein 38 hai, report mein 28.', 'hinglish'],
    ['Transport', 'Low', 'Positive', 'The new bus attendant is very caring with the little ones. Thank you!', 'en'],
  ];
  /** Class teacher record for a student — core helper if another module defines it, else the seeded classTeachers map. */
  function classTeacherOf(s) {
    if (!s || !s.grade) return null;
    if (typeof V.classTeacher === 'function') { const c = V.classTeacher(s.schoolId, s.grade, s.section); if (c && c.name) return c; }
    const id = (V.state.kv.classTeachers || {})[`${s.schoolId}|${s.grade}|${s.section}`];
    return id ? V.db.get('staff', id) : null;
  }
  function ownerFor(cat, s) {
    const st = V.db.where('staff', (x) => x.schoolId === s.schoolId);
    const byRole = (...roles) => st.find((x) => roles.includes(x.role));
    let o = null;
    if (cat === 'Fees') o = byRole('Accountant');
    else if (cat === 'Transport') o = byRole('Estate Manager', 'Admin Officer');
    else if (cat === 'Health') o = byRole('Nurse');
    else if (cat === 'Complaint') o = byRole('Counsellor', 'Vice Principal');
    else if (cat === 'Admissions' || cat === 'Other') o = byRole('Admin Officer');
    else { const ct = classTeacherOf(s); o = ct && ct.name ? ct : byRole('Coordinator'); }
    return (o && o.name) || 'Front office';
  }
  function seedInbox() {
    const r = V.seeded(52127); const out = [];
    V.schools().forEach((sc) => {
      const kids = activeStudents([sc.id]); const n = r.int(9, 12);
      for (let i = 0; i < n; i++) {
        const s = r.pick(kids); const q = r.pick(Q);
        const st = r.weighted([['Open', 45], ['Assigned', 25], ['Resolved', 30]]);
        const hrs = st === 'Resolved' ? r.int(20, 160) : st === 'Assigned' ? r.int(2, 30) : r.int(0, 9);
        const at = V.nowAt().getTime() - hrs * 36e5 - r.int(0, 50) * 6e4;
        const rec = { id: `inq-${sc.id}-${String(i + 1).padStart(2, '0')}`, schoolId: sc.id, studentId: s.id, student: s.name, cls: V.fmt.cls(s.grade, s.section), parent: q[4] === 'en' && r.chance(0.5) ? s.mother : s.father, phone: s.phone, channel: r.weighted([['WhatsApp', 60], ['App', 28], ['Email', 12]]), text: q[3].replace(/\{first\}/g, s.first).replace(/\{area\}/g, r.pick(sc.areas)), lang: q[4], at, category: q[0], urgency: q[1], sentiment: q[2], conf: r.int(78, 97), status: st, assignee: st === 'Open' ? null : ownerFor(q[0], s), reply: null };
        if (st === 'Resolved') { rec.reply = suggestReply(rec, rec.lang === 'en' ? 'en' : 'hi'); rec.resolvedAt = at + r.int(1, 20) * 36e5; rec.csat = r.pick([5, 5, 5, 4, 4, 3]); }
        out.push(rec);
      }
    });
    V.db.set('inbox', V.sortBy(out, (x) => -x.at));
  }
  const abbr = (sc) => (sc ? sc.name.split(' ').map((w) => w[0]).join('') + '/' + sc.code : 'AES');
  const CIRC = [
    ['Winter uniform from 1 December', 'Winter uniform is compulsory from 1 December. The school store is open 8 am – 2 pm on all working days; blazers can also be ordered on the app.', 24],
    ['Half-yearly examination date sheet', 'The half-yearly examinations for Classes 6–12 begin on 14 December. The date sheet, syllabus and seating plan are attached. Students must carry admit cards.', 15],
    ['Parent-Teacher Meeting — 12 December', 'The PTM for all classes is on Saturday, 12 December, 9:00 am – 12:30 pm. Slots are allotted by roll number on the app to avoid crowding.', 6],
    ['Annual Sports Day — invitation and consent', 'Our Annual Sports Day is on 19 December. Parents of participants must give consent on the app; house colours and passes will be sent home.', 3],
    ['Revised winter school timings', 'From 1 December, school timings are 8:30 am – 2:30 pm. Bus pick-up times move 15 minutes later; updated stop times are on the app.', 10],
    ['Educational trip — National Science Centre', 'Classes 6–8 visit the National Science Centre on 17 December. Consent and ₹450 per child are due on the app by 12 December.', 2],
  ];
  function seedCirculars() {
    const r = V.seeded(52233); const out = [];
    V.schools().forEach((sc) => {
      const fam = families(activeStudents([sc.id])); let no = r.int(34, 46);
      CIRC.forEach((c, i) => {
        if (sc.id === 'lko' && /date sheet|Science Centre/.test(c[0])) return;
        if (sc.id === 'ddn' && /Science Centre/.test(c[0])) return;
        const age = c[2] + r.int(-1, 1); const f = V.clamp(0.42 + (1 - Math.exp(-age / 5)) * 0.53 + r.float(-0.06, 0.04), 0.2, 0.98);
        out.push({ id: `cir-${sc.id}-${i + 1}`, schoolId: sc.id, no: `${abbr(sc)}/${V.session.replace('–', '-')}/${String(no++).padStart(3, '0')}`, title: c[0], body: c[1], audience: 'All parents', date: V.iso(V.addDays(V.today, -age)), by: sc.principal, total: fam, ack: Math.round(fam * f), needAck: true, reminded: 0 });
      });
    });
    const all = families(activeStudents(V.schools().map((s) => s.id)));
    out.push({ id: 'cir-grp-1', schoolId: null, no: `AES/${V.session.replace('–', '-')}/012`, title: 'DPDP Act — updated privacy notice for parents', body: 'Aranya Education Society has updated how we collect and use student data under the Digital Personal Data Protection Act. Please review and acknowledge the notice on the app.', audience: 'All parents · all campuses', date: V.iso(V.addDays(V.today, -12)), by: 'Group office', total: all, ack: Math.round(all * 0.71), needAck: true, reminded: 1 });
    V.db.set('circulars', V.sortBy(out, (c) => c.date, -1));
  }

  /* ------------------------------------------------- triage + replies */
  function triage(text) {
    const t = String(text || '').toLowerCase();
    const cat = /fee|paid|payment|receipt|fine|instal|80c/.test(t) ? 'Fees' : /bus|driver|route|attendant|van|pick.?up|drop/.test(t) ? 'Transport' : /fever|sick|injur|swollen|hurt|doctor|medicine|nurse/.test(t) ? 'Health' : /leave|absent|chhutti|छुट्टी|attendance/.test(t) ? 'Attendance' : /marks|exam|syllabus|homework|teacher|report card|result/.test(t) ? 'Academics' : /admission|nursery|sibling|seat/.test(t) ? 'Admissions' : /teas|bully|complain|shikayat|rude|unsafe|canteen/.test(t) ? 'Complaint' : 'Other';
    const neg = /not|nobody|never|again|phir|galat|wrong|urgent|immediately|late|bully|teas|swollen|shikayat|worst|angry/.test(t);
    const pos = /thank|great|caring|confident|appreciate|dhanyavad|धन्यवाद/.test(t);
    const urgency = /urgent|immediately|swollen|injur|bully|teas|unsafe|galat|wrong/.test(t) ? 'High' : neg ? 'Medium' : 'Low';
    return { category: cat, urgency, sentiment: neg ? 'Negative' : pos ? 'Positive' : 'Neutral', conf: 80 + (V.hash(t) % 17) };
  }
  function suggestReply(q, lang) {
    const p = String(q.parent || '').replace(/^(mr|mrs|ms|dr)\.?\s+/i, '').split(' ')[0]; const k = String(q.student || '').split(' ')[0];
    const hi = lang === 'hi';
    const R = {
      Fees: hi ? `नमस्ते ${p} जी, असुविधा के लिए खेद है। हमने आपका भुगतान जाँच लिया है — रसीद आज ही ऐप पर अपडेट हो जाएगी और लेट फ़ाइन हटा दिया गया है।` : `Hello ${p}, sorry for the trouble. We have traced your payment — the receipt will reflect on the app today and the late fine has been waived.`,
      Transport: hi ? `नमस्ते ${p} जी, देरी के लिए क्षमा करें। ट्रांसपोर्ट टीम ने रूट की जाँच की है और कल से बस 10 मिनट पहले निकलेगी। आप ऐप पर बस की लाइव लोकेशन देख सकते हैं।` : `Hello ${p}, we're sorry about this. The transport team has reviewed the route; from tomorrow the bus leaves 10 minutes earlier, and you can track it live on the app.`,
      Academics: hi ? `नमस्ते ${p} जी, आपका संदेश कक्षा अध्यापक को भेज दिया गया है। ${k} की उत्तर पुस्तिका दोबारा जाँची जाएगी और दो कार्य दिवसों में आपको जवाब मिलेगा।` : `Hello ${p}, thank you for writing. The class teacher has been looped in and will get back to you within two working days with the details for ${k}.`,
      Attendance: hi ? `नमस्ते ${p} जी, ${k} की छुट्टी दर्ज कर ली गई है। जल्दी स्वस्थ होने की शुभकामनाएँ।` : `Hello ${p}, ${k}'s leave has been recorded. Wishing a speedy recovery.`,
      Health: hi ? `नमस्ते ${p} जी, हमें खेद है कि आपको सूचना नहीं मिली। स्कूल नर्स ने रिकॉर्ड देखा है और वे आज आपको कॉल करेंगी। आगे से ऐसी किसी भी घटना पर तुरंत सूचना दी जाएगी।` : `Hello ${p}, we're sorry you weren't informed. The school nurse has checked the infirmary log and will call you today; any incident will now be notified immediately.`,
      Complaint: hi ? `नमस्ते ${p} जी, आपकी चिंता हमारे लिए बहुत ज़रूरी है। स्कूल काउंसलर आज ही इस मामले को देखेंगी और कल तक आपसे बात करेंगी।` : `Hello ${p}, thank you for telling us — this matters. Our counsellor is looking into it today and will speak with you by tomorrow.`,
      Admissions: hi ? `नमस्ते ${p} जी, हाँ — भाई-बहन को प्राथमिकता और 10% फ़ीस छूट मिलती है। एडमिशन टीम आपको आज कॉल करेगी।` : `Hello ${p}, yes — siblings get priority and a 10% tuition concession. Our admissions team will call you today to take it forward.`,
      Other: hi ? `नमस्ते ${p} जी, हम इसे देख रहे हैं और जल्द ही आपको अपडेट देंगे।` : `Hello ${p}, thanks for reaching out — we're on it and will update you shortly.`,
    };
    return R[q.category] || R.Other;
  }
  const slaLeft = (q) => (q.status === 'Resolved' ? null : Math.round(((q.at + SLA_H[q.urgency] * 36e5) - Math.min(Date.now(), Math.max(V.nowAt().getTime(), q.at))) / 6e4));

  /* ---------------------------------------------------------------- page */
  const TABS = [{ id: 'compose', label: 'Compose' }, { id: 'circulars', label: 'Circulars' }, { id: 'inbox', label: 'Parent inbox' }, { id: 'analytics', label: 'Analytics' }, { id: 'emergency', label: 'Emergency' }];
  function render(root, ctx) {
    const tab = TABS.some((t) => t.id === ctx.sub) ? ctx.sub : 'compose';
    const open = V.db.scope('inbox', (q) => q.status !== 'Resolved').length;
    const pendAck = V.db.scope('circulars', (c) => c.needAck && c.ack < c.total * 0.9).length;
    const pg = V.ui.page(root, {
      title: 'Parent <b>communication</b>', sub: ['WhatsApp · SMS · e-mail · app · voice calls', `sender ID ${SENDER}`],
      tabs: TABS.map((t) => Object.assign({}, t, { count: t.id === 'inbox' ? open || null : t.id === 'circulars' ? pendAck || null : null })), tab,
      actions: [{ label: 'Emergency', icon: 'siren', kind: 'soft', onClick: () => V.go('communication/emergency') }, { label: 'New message', icon: 'send', onClick: () => { V.go('communication/compose'); setTimeout(() => { const i = document.querySelector('#cm-intent'); if (i) i.focus(); }, 120); } }],
    });
    ({ compose: tabCompose, circulars: tabCirculars, inbox: tabInbox, analytics: tabAnalytics, emergency: tabEmergency })[tab](pg, ctx);
  }

  /* -------------------------------------------------------------- compose */
  const cs = { type: 'parents', schools: [], grades: [], sections: [], houses: [], routes: [], defaulters: false, boarders: false, staff: [], channels: ['WhatsApp', 'App push'], intent: '', tone: 'Warm', lang: 'en', en: '', hi: '', topic: null, when: 'now', date: '', time: '19:30', dlt: '' };
  V.composeMessage = (o) => { Object.assign(cs, { grades: [], sections: [], houses: [], routes: [], defaulters: false, boarders: false, staff: [], type: 'parents' }, o || {}); V.go('communication/compose'); };
  const bestTime = () => '19:30';
  function composeText() { return cs.lang === 'hi' ? cs.hi : cs.lang === 'both' ? [cs.en, cs.hi].filter(Boolean).join('\n\n') : cs.en; }
  function tabCompose(pg) {
    const sids = scopeIds(); const t = V.iso(V.today);
    const kids = activeStudents(sids); const def = kids.filter(isDefaulter);
    const lastFee = V.db.scope('messages', (m) => /fee/i.test(m.title)).sort((a, b) => b.at - a.at)[0];
    const recent = V.db.scope('messages', (m) => m.at > Date.now() - 7 * 864e5 && m.channels.includes('WhatsApp'));
    const bounced = sum(recent, (m) => { const s = (m.stats || {}).WhatsApp; return s ? s.sent - s.delivered : 0; });
    const ins = [];
    if (def.length) ins.push({ tone: 'warn', text: `**${families(def)} families** owe **${V.fmt.inrc(sum(def, (s) => s.fee.due))}**${lastFee ? `; the last fee reminder went ${Math.max(1, Math.round((Date.now() - lastFee.at) / 864e5))} days ago` : ''}. A polite WhatsApp + SMS reminder recovers about a third within a week.`, action: { label: 'Draft fee reminder', icon: 'sparkles', run: async () => { Object.assign(cs, { type: 'parents', grades: [], sections: [], houses: [], routes: [], defaulters: true, channels: ['WhatsApp', 'SMS'], intent: 'Fee reminder for the pending instalment', tone: 'Warm' }); const w = writeMessage(cs.intent, cs.tone, cs, V.isGroup() ? null : V.state.ui.school); cs.en = w.en; cs.hi = w.hi; cs.topic = w.topic; V.log('AI drafted a fee reminder for defaulter families', { module: MOD }); setTimeout(V.refresh, 300); return 'Draft ready — audience set to fee defaulters'; } } });
    ins.push({ tone: 'info', text: `Parents read messages most between **7 and 8:30 pm** (88% opened within an hour) versus 61% at 11 am. Schedule non-urgent sends for the evening.`, action: { label: 'Use best time', icon: 'clock', run: async () => { cs.when = 'best'; V.log('Compose schedule set to AI best time (7:30 pm)', { module: MOD }); setTimeout(V.refresh, 300); return 'Next send scheduled for 7:30 pm'; } } });
    if (bounced > 10) ins.push({ tone: 'bad', text: `**${bounced} WhatsApp messages** bounced in the last 7 days — numbers changed or not on WhatsApp. Vidyora can fall back to SMS for them automatically.`, action: { label: 'Turn on SMS fallback', icon: 'refresh', run: async () => { V.kvSet('commFallback', { on: true, at: Date.now() }); V.log('Enabled automatic SMS fallback for undelivered WhatsApp messages', { module: MOD }); return 'SMS fallback on for undelivered WhatsApp'; } } });
    if (V.kv('commFallback', null)) ins.pop();
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `<div class="grid g-21 cm-compose"><div class="stack" id="cm-left"></div><div id="cm-right"></div></div><div class="mt" id="cm-hist"></div>`;
    const left = pg.body.querySelector('#cm-left'); const right = pg.body.querySelector('#cm-right');
    const readEd = () => { const e = left.querySelector('#cm-ed-en'); const h = left.querySelector('#cm-ed-hi'); if (e) cs.en = e.innerText.trim(); if (h) cs.hi = h.innerText.trim(); const i = left.querySelector('#cm-intent'); if (i) cs.intent = i.value; };
    const chips = (opts, sel, act) => opts.map((o) => { const v = o.v ?? o; const l = o.l ?? o; return `<button type="button" class="chip ${sel.includes(v) ? 'on' : ''}" data-act="${act}" data-v="${V.esc(v)}">${V.esc(l)}</button>`; }).join('');
    function drawLeft() {
      const grades = V.GRADES.filter((g) => kids.some((s) => s.grade === g));
      const routes = V.isGroup() ? [] : V.db.where('routes', (r) => r.schoolId === V.state.ui.school);
      const anyBoard = sids.some((id) => (V.schoolOf(id) || {}).boarding);
      left.innerHTML = `${V.ui.panel({ title: 'Audience', sub: 'Built from live student and staff records', right: V.ui.seg([{ id: 'parents', label: 'Parents' }, { id: 'staff', label: 'Staff' }], cs.type, 'c-type'), body: `
        ${V.isGroup() ? `<div class="cm-row"><span class="cm-l">Campuses</span><div class="wrap gap-s">${chips(V.schools().map((s) => ({ v: s.id, l: s.short })), cs.schools.length ? cs.schools : V.schools().map((s) => s.id), 'c-school')}</div></div>` : ''}
        ${cs.type === 'parents' ? `
          <div class="cm-row"><span class="cm-l">Classes</span><div class="wrap gap-s">${chips(grades.map((g) => ({ v: g, l: g === 'Nursery' ? 'Nur' : g })), cs.grades, 'c-grade')}</div></div>
          <div class="cm-row"><span class="cm-l">Sections</span><div class="wrap gap-s">${chips([...new Set(kids.map((s) => s.section))].sort(), cs.sections, 'c-sec')}</div></div>
          <div class="cm-row"><span class="cm-l">Houses</span><div class="wrap gap-s">${chips(V.HOUSES, cs.houses, 'c-house')}</div></div>
          ${routes.length ? `<div class="cm-row"><span class="cm-l">Bus routes</span><div class="wrap gap-s">${chips(routes.map((r) => ({ v: r.id, l: 'Route ' + r.no })), cs.routes, 'c-route')}</div></div>` : ''}
          <div class="cm-row"><span class="cm-l">Only</span><label class="row gap-s cm-tg">${V.ui.toggle(cs.defaulters, 'c-def')}<span>Fee defaulters</span></label>${anyBoard ? `<label class="row gap-s cm-tg">${V.ui.toggle(cs.boarders, 'c-board')}<span>Boarders</span></label>` : ''}${V.ui.btn('Clear filters', { kind: 'ghost', size: 'xs', act: 'c-clear' })}</div>`
        : `<div class="cm-row"><span class="cm-l">Groups</span><div class="wrap gap-s">${chips(STAFF_GROUPS.map((g) => ({ v: g.id, l: g.label })), cs.staff, 'c-staff')}</div></div>`}
        <div class="cm-count" id="cm-count"></div>` })}
        ${V.ui.panel({ title: 'Message', sub: 'Describe it in a line — Vidyora AI writes it in English and Hindi', body: `
          <div class="cm-ai"><span class="orb sm"></span><input class="inp" id="cm-intent" placeholder="e.g. PTM for classes 6 to 8 on Saturday 12 December at 9 am" value="${V.esc(cs.intent)}">${V.ui.seg(TONES, cs.tone, 'c-tone')}${V.ui.btn('Write', { kind: 'ai', icon: 'sparkles', act: 'c-write' })}</div>
          <div class="row between mt"><div class="row gap-s">${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिंदी' }, { id: 'both', label: 'Both' }], cs.lang, 'c-lang')}${cs.en && !cs.hi ? V.ui.btn('Translate to Hindi', { kind: 'ghost', size: 'sm', icon: 'globe', act: 'c-tr' }) : ''}</div><div class="cm-meta" id="cm-meta"></div></div>
          ${cs.lang !== 'hi' ? `<div class="cm-ed mt-s" id="cm-ed-en" contenteditable="true" data-ph="Write your message, or let AI draft it from the line above">${V.esc(cs.en)}</div>` : ''}
          ${cs.lang !== 'en' ? `<div class="cm-ed mt-s" id="cm-ed-hi" lang="hi" contenteditable="true" data-ph="हिंदी संदेश">${V.esc(cs.hi)}</div>` : ''}
          <div class="cm-row mt"><span class="cm-l">Channels</span><div class="wrap gap-s">${CHANNELS.map((c) => `<button type="button" class="chip ${cs.channels.includes(c) ? 'on' : ''}" data-act="c-ch" data-v="${c}">${V.icon(CH_ICON[c], 14)}${c}</button>`).join('')}</div></div>
          ${cs.channels.includes('SMS') ? `<div class="cm-row"><span class="cm-l">DLT template</span><select class="sel" id="cm-dlt" style="max-width:340px">${DLT.map((d) => `<option value="${d.id}" ${(cs.dlt || pickDlt(composeText()).id) === d.id ? 'selected' : ''}>${d.name} · ${d.id}</option>`).join('')}</select><span class="muted" style="font-size:12px">Sender ${SENDER} · TRAI-registered</span></div>` : ''}
          <div class="cm-row"><span class="cm-l">When</span>${V.ui.seg([{ id: 'now', label: 'Send now' }, { id: 'best', label: 'Best time · 7:30 pm' }, { id: 'later', label: 'Pick a time' }], cs.when, 'c-when')}${cs.when === 'later' ? `<input class="inp inp-sm" type="date" id="cm-date" value="${cs.date || V.iso(V.addDays(V.today, 1))}" style="width:150px"><input class="inp inp-sm" type="time" id="cm-time" value="${cs.time}" style="width:110px">` : ''}</div>` })}`;
      left.querySelector('#cm-intent').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); acts['c-write'](); } });
      left.querySelectorAll('.cm-ed').forEach((ed) => ed.addEventListener('input', () => { readEd(); drawRight(); drawMeta(); }));
      const dl = left.querySelector('#cm-dlt'); if (dl) dl.addEventListener('change', () => { cs.dlt = dl.value; });
      drawMeta(); drawCount();
    }
    function drawMeta() {
      const m = left.querySelector('#cm-meta'); if (!m) return; const sg = segments(composeText());
      m.innerHTML = `${V.fmt.num(sg.n)} chars${cs.channels.includes('SMS') ? ` · <b>${sg.segs}</b> SMS segment${sg.segs === 1 ? '' : 's'}${sg.uni ? ' (Unicode, 70 per part)' : ''}` : ''}`;
    }
    function drawCount() {
      const a = resolveAudience(Object.assign({}, cs, { schools: cs.schools.length ? cs.schools : sids }));
      const c = left.querySelector('#cm-count');
      if (c) c.innerHTML = `<div class="big-num" data-n="${a.n}">${V.fmt.num(a.n)}</div><div><b>${cs.type === 'staff' ? 'staff members' : 'families'}</b><small>${cs.type === 'staff' ? V.esc(a.label) : `${V.fmt.num(a.students)} students · ${V.esc(a.label)}`}</small></div>`;
      return a;
    }
    function drawRight() {
      const a = resolveAudience(Object.assign({}, cs, { schools: cs.schools.length ? cs.schools : sids }));
      const text = composeText(); const cost = costOf(cs.channels, a.n, text); const total = sum(Object.values(cost));
      const sc = V.isGroup() ? null : V.school();
      right.innerHTML = V.ui.panel({ title: 'Preview', sub: `${cs.channels.join(' · ') || 'Pick a channel'}`, body: `
        <div class="cm-phone"><div class="cm-wa-h"><span class="av" style="--h:14;--sz:28px">${sc ? V.esc(sc.code.slice(0, 2)) : 'AE'}</span><div><b>${V.esc(sc ? sc.name : 'Aranya Education Society')}</b><small>Verified business</small></div></div>
          <div class="cm-bub">${text ? V.esc(text).replace(/\n/g, '<br>') : '<span class="muted">Your message appears here.</span>'}<time>${cs.when === 'now' ? V.fmt.time(Date.now()) : cs.when === 'best' ? '7:30 pm' : (cs.time || '')}</time></div></div>
        <table class="tbl cm-cost mt"><tbody>${cs.channels.map((c) => `<tr><td><span class="cm-ci">${V.icon(CH_ICON[c], 14)}${c}</span></td><td class="r muted">${V.fmt.num(a.n)} × ${COST[c] ? '₹' + COST[c].toFixed(2) + (c === 'SMS' ? ' × ' + (segments(text).segs || 1) : '') : 'free'}</td><td class="r num">${V.fmt.inr(cost[c])}</td></tr>`).join('')}<tr><td><b>Estimated cost</b></td><td></td><td class="r num"><b>${V.fmt.inr(total)}</b></td></tr></tbody></table>
        <div class="mt">${V.ui.btn(cs.when === 'now' ? `Send to ${V.fmt.num(a.n)} ${cs.type === 'staff' ? 'staff' : 'families'}` : `Schedule for ${cs.when === 'best' ? '7:30 pm' : V.fmt.date(cs.date || V.iso(V.addDays(V.today, 1)), 'short') + ', ' + cs.time}`, { kind: 'primary', icon: cs.when === 'now' ? 'send' : 'clock', act: 'c-send', cls: 'cm-send' })}</div>
        <p class="muted mt-s" style="font-size:12px">Delivery receipts update live below. Undelivered WhatsApp ${V.kv('commFallback', null) ? 'falls back to SMS automatically' : 'can fall back to SMS (off)'}.</p>` });
    }
    const toggleIn = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); };
    const redraw = () => { readEd(); drawLeft(); drawRight(); };
    const acts = {
      'c-type': (el) => { cs.type = el.dataset.v; redraw(); },
      'c-school': (el) => { if (!cs.schools.length) cs.schools = V.schools().map((s) => s.id); toggleIn(cs.schools, el.dataset.v); if (!cs.schools.length) cs.schools = [el.dataset.v]; redraw(); },
      'c-grade': (el) => { toggleIn(cs.grades, el.dataset.v); cs.grades.sort((a, b) => V.gradeIndex(a) - V.gradeIndex(b)); redraw(); },
      'c-sec': (el) => { toggleIn(cs.sections, el.dataset.v); redraw(); },
      'c-house': (el) => { toggleIn(cs.houses, el.dataset.v); redraw(); },
      'c-route': (el) => { toggleIn(cs.routes, el.dataset.v); redraw(); },
      'c-staff': (el) => { toggleIn(cs.staff, el.dataset.v); redraw(); },
      'c-def': () => { cs.defaulters = !cs.defaulters; redraw(); },
      'c-board': () => { cs.boarders = !cs.boarders; redraw(); },
      'c-clear': () => { Object.assign(cs, { grades: [], sections: [], houses: [], routes: [], defaulters: false, boarders: false }); redraw(); },
      'c-ch': (el) => { toggleIn(cs.channels, el.dataset.v); redraw(); },
      'c-tone': (el) => { cs.tone = el.dataset.v; readEd(); if (cs.intent) acts['c-write'](); else redraw(); },
      'c-lang': (el) => { readEd(); cs.lang = el.dataset.v; if (cs.lang !== 'en' && !cs.hi && cs.en) cs.hi = translateHi(cs.en, cs.tone, cs, V.isGroup() ? (cs.schools.length === 1 ? cs.schools[0] : null) : V.state.ui.school); drawLeft(); drawRight(); },
      'c-when': (el) => { readEd(); cs.when = el.dataset.v; drawLeft(); drawRight(); },
      'c-tr': async () => { readEd(); const host = left.querySelector('#cm-ed-en'); if (host) host.insertAdjacentHTML('afterend', '<div class="cm-ed mt-s"><span class="dots"><i></i><i></i><i></i></span></div>'); await V.ai.think(380, 640); cs.hi = translateHi(cs.en, cs.tone, cs, V.isGroup() ? (cs.schools.length === 1 ? cs.schools[0] : null) : V.state.ui.school); V.log('AI translated the draft to Hindi', { module: MOD }); cs.lang = 'both'; drawLeft(); drawRight(); V.toast('AI translated to Hindi — review before sending', { tone: 'ai' }); },
      'c-write': async () => {
        readEd(); if (!cs.intent.trim()) { V.toast('Describe the message in a line first', { tone: 'warn' }); left.querySelector('#cm-intent').focus(); return; }
        const pa = audFromText(V.ai.norm(cs.intent)); let autoAud = '';
        if (pa.type === 'staff' && cs.type !== 'staff') { cs.type = 'staff'; cs.staff = pa.staff; autoAud = 'staff'; }
        else if (pa.type === 'parents' && pa.grades.length && !cs.grades.length) { cs.type = 'parents'; cs.grades = pa.grades; cs.sections = pa.sections; autoAud = pa.grades.length > 3 ? `Classes ${pa.grades[0]}–${pa.grades[pa.grades.length - 1]}` : pa.grades.map(V.fmt.grade).join(', '); }
        if (autoAud) V.toast(`AI set the audience to **${autoAud}** from your line`, { tone: 'ai' });
        const w = writeMessage(cs.intent, cs.tone, cs, V.isGroup() ? (cs.schools.length === 1 ? cs.schools[0] : null) : V.state.ui.school);
        cs.en = ''; cs.hi = ''; cs.topic = w.topic;
        drawLeft(); drawRight();
        const targets = [['en', left.querySelector('#cm-ed-en')], ['hi', left.querySelector('#cm-ed-hi')]].filter((x) => x[1]);
        targets.forEach(([, el]) => { el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; });
        await V.ai.think(420, 760);
        for (const [k, el] of targets) { if (!el.isConnected) return; await V.ai.typewrite(el, V.esc(w[k]).replace(/\n/g, '<br>')); }
        cs.en = w.en; cs.hi = w.hi; if (cs.channels.includes('SMS')) cs.dlt = pickDlt(w.en).id;
        drawLeft(); drawRight();
        V.log(`AI drafted “${cs.intent.slice(0, 60)}” (${cs.tone.toLowerCase()} tone)`, { module: MOD });
      },
      'c-send': async () => {
        readEd(); const d = left.querySelector('#cm-date'); const tm = left.querySelector('#cm-time'); if (d) cs.date = d.value; if (tm) cs.time = tm.value;
        const a = resolveAudience(Object.assign({}, cs, { schools: cs.schools.length ? cs.schools : sids }));
        const text = composeText();
        if (!text) { V.toast('Write the message first — or let AI draft it', { tone: 'warn' }); return; }
        if (!cs.channels.length) { V.toast('Pick at least one channel', { tone: 'warn' }); return; }
        if (!a.n) { V.toast('No one matches this audience', { tone: 'warn' }); return; }
        const cost = sum(Object.values(costOf(cs.channels, a.n, text)));
        const sg = segments(text);
        const ok = await V.ui.confirm({ title: cs.when === 'now' ? `Send to ${V.fmt.num(a.n)} ${cs.type === 'staff' ? 'staff' : 'families'}?` : 'Schedule this message?', text: `${a.label} · ${cs.channels.join(', ')} · est. ${V.fmt.inr(cost)}${cs.channels.includes('SMS') && sg.segs > 2 ? ` · SMS is ${sg.segs} parts` : ''}`, yes: cs.when === 'now' ? 'Send now' : 'Schedule' });
        if (!ok) return;
        let at = Date.now();
        if (cs.when === 'best') { const b = V.at(19, 30); at = b > Date.now() ? b : V.at(19, 30, 1); }
        if (cs.when === 'later') { const p = V.parseISO(cs.date || V.iso(V.addDays(V.today, 1))); const [h, mi] = (cs.time || '19:30').split(':').map(Number); p.setHours(h, mi); at = p.getTime(); }
        const sid = sids.length === 1 ? sids[0] : (cs.schools.length === 1 ? cs.schools[0] : null);
        const m = V.sendMessage({ audience: { label: a.label }, channels: cs.channels.slice(), text, count: a.n, schoolId: sid, title: (cs.intent || text).split(/[.\n]/)[0].replace(/^(dear parents,?|प्रिय अभिभावक,?)\s*/i, '').slice(0, 60), kind: 'Campaign', lang: cs.lang, at, dlt: cs.dlt });
        if (a.n >= 500 || m.status === 'Scheduled') V.notify({ title: m.status === 'Scheduled' ? 'Message scheduled' : 'Broadcast sent', text: `${m.title} · ${V.fmt.num(a.n)} recipients · ${cs.channels.join(', ')}`, tone: 'info', icon: 'megaphone', href: 'communication', schoolId: sid });
        V.toast(m.status === 'Scheduled' ? `Scheduled for **${V.fmt.dt(m.at)}** · ${V.fmt.num(a.n)} recipients` : `Sending to **${V.fmt.num(a.n)}** ${cs.type === 'staff' ? 'staff' : 'families'} · delivery receipts below`, { tone: 'good' });
        Object.assign(cs, { intent: '', en: '', hi: '', topic: null, when: 'now' });
        V.refresh();
      },
    };
    V.bind(pg.body, acts);
    drawLeft(); drawRight();
    drawHistory(pg.body.querySelector('#cm-hist'));
  }

  function drawHistory(host) {
    const rows = () => V.sortBy(V.db.scope('messages'), (m) => -m.at);
    host.innerHTML = V.ui.panel({ title: 'Sent and scheduled', sub: 'Live delivery receipts from every channel', body: '<div id="cm-ht"></div>' });
    const api = V.ui.table(host.querySelector('#cm-ht'), {
      rows: rows(), pageSize: 8, searchKeys: ['title', 'text', (m) => m.audience.label], search: 'Search messages…',
      filters: [{ key: 'kind', label: 'Type', options: ['Campaign', 'Circular', 'Alert', 'Emergency', 'Automation'] }, { key: 'ch', label: 'Channel', options: CHANNELS, test: (m, v) => m.channels.includes(v) }],
      columns: [
        { key: 'title', label: 'Message', sort: true, render: (m) => `<b class="ellip" style="display:block;max-width:340px">${V.esc(m.title)}</b><small class="muted ellip" style="display:block;max-width:340px">${V.esc(m.audience.label)}</small>` },
        { key: 'channels', label: 'Channels', render: (m) => `<span class="cm-chs">${m.channels.map((c) => `<span data-tip="${c}">${V.icon(CH_ICON[c], 14)}</span>`).join('')}</span>` },
        { key: 'count', label: 'Recipients', sort: true, align: 'r', render: (m) => V.fmt.num(m.count) },
        { key: 'del', label: 'Delivered', align: 'r', render: (m) => { const L = liveStats(m); const T = totals(L.st); return L.status === 'Scheduled' ? '—' : `${pct(T.delivered, T.sent)}%`; } },
        { key: 'read', label: 'Read', align: 'r', render: (m) => { const L = liveStats(m); const T = totals(L.st); const rd = m.channels.filter((c) => c !== 'SMS'); return L.status === 'Scheduled' || !rd.length ? '—' : `${pct(T.read, sum(rd, (c) => L.st[c].delivered))}%`; } },
        { key: 'status', label: 'Status', render: (m) => { const L = liveStats(m); return L.status === 'Sending' ? `<span class="cm-sending">${V.ui.badge('Sending', 'info')}</span>` : V.ui.badge(L.status, L.status === 'Scheduled' ? 'warn' : 'good'); } },
        { key: 'at', label: 'When', sort: true, render: (m) => `<span class="ink2 cm-nw" style="white-space:nowrap">${V.fmt.rel(m.at) === 'just now' ? 'just now' : m.at > Date.now() ? 'at ' + V.fmt.dt(m.at) : V.fmt.dt(m.at)}</span>` },
      ],
      onRow: (m) => openMessage(m.id),
      initialSort: { key: 'at', dir: -1 },
    });
    const live = V.db.scope('messages', (m) => Date.now() - m.at < 9000 && m.at <= Date.now());
    if (live.length) { let n = 0; const tick = setInterval(() => { if (!host.isConnected || ++n > 12) { clearInterval(tick); return; } api.setRows(rows()); }, 900); }
  }
  function openMessage(id) {
    const m = V.db.get('messages', id); if (!m) return;
    const L = liveStats(m);
    const body = `<div class="cm-funnels">${m.channels.map((c) => { const s = L.st[c]; const lab = c === 'IVR' ? ['Called', 'Answered', 'Listened', '—'] : ['Sent', 'Delivered', c === 'SMS' ? 'Read (not tracked)' : 'Read', 'Clicked']; return `<div class="cm-fn"><b>${V.icon(CH_ICON[c], 15)} ${c}</b>${[s.sent, s.delivered, s.read, s.clicked].map((v, i) => (lab[i] === '—' ? '' : `<div class="hb"><div class="l">${lab[i]}</div><div class="tr"><i style="width:${pct(v, s.sent)}%;background:${V.chart.color(i)}"></i></div><div class="v">${c === 'SMS' && i === 2 ? '—' : V.fmt.num(v)}</div></div>`)).join('')}</div>`; }).join('')}</div>
      <div class="cm-text mt">${V.esc(m.text).replace(/\n/g, '<br>')}</div>
      ${V.ui.kv([['Audience', V.esc(m.audience.label)], ['Sent by', V.esc(m.by)], ['When', V.fmt.dt(m.at)], ['Cost', V.fmt.inr(m.cost || 0)], m.dlt ? ['DLT template', `${m.dlt} · sender ${SENDER}`] : null, ['Campus', V.esc(short(m.schoolId))]])}`;
    const unread = sum(m.channels.filter((c) => c !== 'SMS' && c !== 'IVR'), (c) => L.st[c].delivered - L.st[c].read);
    V.ui.drawer({ title: V.esc(m.title), sub: `${m.kind} · ${V.fmt.num(m.count)} recipients`, body,
      actions: [
        { label: 'Edit as new', kind: 'ghost', icon: 'copy', onClick: () => { Object.assign(cs, { en: m.lang === 'hi' ? '' : m.text, hi: m.lang === 'hi' ? m.text : '', lang: m.lang === 'hi' ? 'hi' : 'en', channels: m.channels.slice(), intent: '' }); V.go('communication/compose'); V.toast('Loaded into compose', { tone: 'good' }); } },
        unread > 0 && L.status !== 'Scheduled' ? { label: `SMS the ${V.fmt.num(unread)} who haven't read`, icon: 'send', onClick: () => { const r = V.sendMessage({ audience: { label: `Unread · ${m.title}` }, channels: ['SMS'], text: m.text.slice(0, 300), count: unread, schoolId: m.schoolId, title: `${m.title} (SMS follow-up)`, kind: m.kind }); V.toast(`SMS follow-up sent to **${V.fmt.num(r.count)}**`, { tone: 'good' }); V.refresh(); } } : null,
      ].filter(Boolean) });
  }

  /* ------------------------------------------------------------ circulars */
  function remindCircular(c) {
    const left = c.total - c.ack; if (left <= 0) return 0;
    V.sendMessage({ audience: { label: `Unacknowledged · ${c.no}` }, channels: ['WhatsApp', 'App push'], text: `Reminder: please read and acknowledge circular ${c.no} “${c.title}” on the Vidyora app.`, count: left, schoolId: c.schoolId, title: `Reminder · ${c.title}`, kind: 'Circular', quiet: true });
    c.reminded = (c.reminded || 0) + 1; c.ack = Math.min(c.total, c.ack + Math.round(left * 0.22)); V.save();
    V.log(`Reminder for circular ${c.no} sent to ${left} unacknowledged families`, { module: MOD, schoolId: c.schoolId });
    return left;
  }
  function circularDoc(c) {
    const sc = c.schoolId ? V.schoolOf(c.schoolId) : null;
    return `<div class="doc cm-doc"><div class="cm-doc-h"><div><b>${V.esc(sc ? sc.name : 'Aranya Education Society')}</b><small>${V.esc(sc ? `${sc.campus}, ${sc.city} · CBSE Affiliation ${sc.affiliation}` : 'Group office · New Delhi')}</small></div><div class="r"><small>${V.esc(c.no)}</small><small>${V.fmt.date(c.date, 'long')}</small></div></div>
      <h3>CIRCULAR — ${V.esc(c.title)}</h3><p>Dear Parents,</p><p>${V.esc(c.body)}</p>${c.needAck ? '<p>Please acknowledge this circular on the Vidyora app.</p>' : ''}<p style="margin-top:26px">${V.esc(c.by)}<br><small>${sc ? 'Principal' : 'Chairman’s office'}</small></p></div>`;
  }
  function newCircular(pre) {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    const f = V.ui.form({
      title: 'New circular', sub: `${sc.name}, ${sc.campus} · numbered automatically`, size: 'lg',
      voiceSample: 'circular titled winter break from 24 December to 1 January for all parents, acknowledgement required',
      values: Object.assign({ audience: 'All parents', needAck: true, date: V.iso(V.today) }, pre || {}),
      fields: [
        { key: 'title', label: 'Title', required: true, span: 2, aliases: ['circular titled', 'title', 'subject', 'about'] },
        { key: 'audience', label: 'Audience', type: 'select', options: ['All parents', 'Parents · Nursery–UKG', 'Parents · Classes 1–5', 'Parents · Classes 6–8', 'Parents · Classes 9–12', 'All staff'], aliases: ['for', 'audience', 'to'] },
        { key: 'date', label: 'Date', type: 'date', aliases: ['date', 'dated'] },
        { key: 'body', label: 'Body', type: 'textarea', rows: 5, required: true, aliases: ['body', 'text', 'details', 'saying'] },
        { key: 'needAck', label: 'Acknowledgement', type: 'checkbox', text: 'Parents must acknowledge on the app', aliases: ['acknowledgement', 'acknowledge'] },
      ],
      submitLabel: 'Publish circular', submitIcon: 'megaphone',
      onOpen: (m) => {
        const w = m.el.querySelector('[data-f="body"] label'); if (w) w.insertAdjacentHTML('beforeend', ` <button type="button" class="cm-link cm-aidraft" data-act="cir-ai">${V.icon('sparkles', 13)} Draft with AI</button>`);
        V.bind(m.el, { 'cir-ai': async () => { const t = m.el.querySelector('[name="title"]').value.trim(); if (!t) { V.toast('Add a title first', { tone: 'warn' }); return; } const ta = m.el.querySelector('[name="body"]'); ta.value = 'Drafting…'; await V.ai.think(400, 700); const g = writeMessage(t, 'Formal', null, sid).en.split('\n').slice(1, -2).join(' ').replace(/^This is to inform you that /, ''); ta.value = g.charAt(0).toUpperCase() + g.slice(1); ta.classList.add('ai-filled'); V.toast('AI drafted the body — edit as needed', { tone: 'ai' }); } });
      },
      onSubmit: (v) => {
        const kids = activeStudents([sid]); const total = v.audience === 'All staff' ? V.db.where('staff', (s) => s.schoolId === sid).length : families(kids.filter((s) => { const gi = V.gradeIndex(s.grade); return v.audience === 'All parents' || (/Nursery/.test(v.audience) && gi < 3) || (/1–5/.test(v.audience) && gi >= 3 && gi < 8) || (/6–8/.test(v.audience) && gi >= 8 && gi < 11) || (/9–12/.test(v.audience) && gi >= 11); }));
        const mx = V.db.where('circulars', (c) => c.schoolId === sid).reduce((n, c) => Math.max(n, +(c.no.split('/').pop())), 0);
        const c = V.db.add('circulars', { schoolId: sid, no: `${abbr(sc)}/${V.session.replace('–', '-')}/${String(mx + 1).padStart(3, '0')}`, title: v.title, body: v.body, audience: v.audience, date: v.date || V.iso(V.today), by: sc.principal, total, ack: 0, needAck: !!v.needAck, reminded: 0 });
        V.sendMessage({ audience: { label: `${v.audience} · ${sc.short}` }, channels: ['App push', 'Email', 'WhatsApp'], text: `Circular ${c.no}: ${c.title}. Read it on the Vidyora app${c.needAck ? ' and tap Acknowledge' : ''}.`, count: total, schoolId: sid, title: `Circular · ${c.title}`, kind: 'Circular', quiet: true });
        V.log(`Published circular ${c.no} “${c.title}” to ${total} recipients`, { module: MOD, schoolId: sid });
        V.toast(`Circular **${c.no}** published to ${V.fmt.num(total)} ${v.audience === 'All staff' ? 'staff' : 'families'}`, { tone: 'good', action: { label: 'Preview', run: () => previewCircular(c.id) } });
        V.refresh();
      },
    });
    return f;
  }
  function previewCircular(id) {
    const c = V.db.get('circulars', id); if (!c) return;
    V.ui.modal({ title: V.esc(c.no), sub: `${c.ack} of ${c.total} acknowledged (${pct(c.ack, c.total)}%)`, size: 'lg', body: circularDoc(c), actions: [
      { label: 'Print', kind: 'ghost', icon: 'printer', onClick: () => { V.ui.print(c.no, circularDoc(c)); V.log(`Printed circular ${c.no}`, { module: MOD, schoolId: c.schoolId }); } },
      c.total > c.ack ? { label: `Remind ${V.fmt.num(c.total - c.ack)} unacknowledged`, icon: 'bell', onClick: () => { const n = remindCircular(c); V.toast(`Reminder sent to **${V.fmt.num(n)}** families`, { tone: 'good' }); V.refresh(); } } : { label: 'Close' },
    ] });
  }
  function tabCirculars(pg) {
    const list = V.sortBy(V.db.scope('circulars'), (c) => c.date, -1);
    const lag = V.sortBy(list.filter((c) => c.needAck && V.daysBetween(V.parseISO(c.date), V.today) >= 3 && c.ack / c.total < 0.8), (c) => c.ack / c.total)[0];
    const ins = [];
    if (lag) ins.push({ tone: 'warn', text: `**${(lag.title)}** (${(lag.no)}) is only **${pct(lag.ack, lag.total)}% acknowledged** after ${V.daysBetween(V.parseISO(lag.date), V.today)} days — ${V.fmt.num(lag.total - lag.ack)} families haven't opened it.`, action: { label: 'Remind unacknowledged', icon: 'bell', run: async () => { const n = remindCircular(lag); setTimeout(V.refresh, 400); return `Reminder sent to ${V.fmt.num(n)} families`; } } });
    const avg = list.length ? Math.round(sum(list, (c) => c.ack / c.total) / list.length * 100) : 0;
    ins.push({ tone: 'info', text: `Circulars sent with a **WhatsApp nudge** reach 90% acknowledgement about 2 days sooner than app-only ones. Average acknowledgement this term is **${avg}%**.` });
    V.ai.strip(pg.ai, ins);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Circulars this term', value: list.length, icon: 'file', sub: `${list.filter((c) => V.daysBetween(V.parseISO(c.date), V.today) <= 7).length} in the last 7 days` },
      { label: 'Average acknowledgement', value: avg, suffix: '%', icon: 'check-circle', sub: 'of families reached' },
      { label: 'Awaiting acknowledgement', value: sum(list, (c) => c.total - c.ack), icon: 'clock', sub: 'families, all circulars', tone: 'warn' },
    ])}
    <div class="grid g-21 mt"><div class="panel"><div class="panel-b" id="cm-ct"></div></div>${V.ui.panel({ title: 'Acknowledgement', sub: 'Latest circulars', body: '<div id="cm-ack"></div>' })}</div>`;
    V.ui.table(pg.body.querySelector('#cm-ct'), {
      rows: list, pageSize: 10, searchKeys: ['title', 'no', 'body'], search: 'Search circulars…', initialSort: { key: 'date', dir: -1 },
      toolbarRight: V.ui.btn('New circular', { kind: 'primary', size: 'sm', icon: 'plus', act: 'cir-new' }),
      columns: [
        { key: 'no', label: 'No.', sort: true, render: (c) => `<span class="num ink2" style="white-space:nowrap">${V.esc(c.no.split('/').slice(-1)[0])}</span>` },
        { key: 'title', label: 'Circular', sort: true, render: (c) => `<b>${V.esc(c.title)}</b><br><small class="muted">${V.esc(c.audience)}${V.isGroup() ? ' · ' + V.esc(short(c.schoolId)) : ''}</small>` },
        { key: 'date', label: 'Date', sort: true, render: (c) => `<span style="white-space:nowrap">${V.fmt.date(c.date, 'short')}</span>` },
        { key: 'ack', label: 'Acknowledged', sort: (c) => c.ack / c.total, render: (c) => `<div class="row gap-s" style="min-width:150px">${V.ui.progress(c.ack / c.total, { tone: c.ack / c.total >= 0.85 ? 'good' : c.ack / c.total >= 0.6 ? 'warn' : 'bad' })}<span class="num" style="min-width:38px;text-align:right">${pct(c.ack, c.total)}%</span></div>` },
        { key: 'x', label: '', w0: true, render: (c) => `<div class="row gap-s" style="justify-content:flex-end">${c.total > c.ack ? V.ui.btn('Remind', { kind: 'soft', size: 'xs', icon: 'bell', attrs: 'data-ract="remind"' }) : ''}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', attrs: 'data-ract="print"', tip: 'Print' })}</div>` },
      ],
      onRow: (c) => previewCircular(c.id),
      actions: { remind: (c) => { const n = remindCircular(c); V.toast(`Reminder for **${(c.no)}** sent to ${V.fmt.num(n)} families`, { tone: 'good' }); V.refresh(); }, print: (c) => { V.ui.print(c.no, circularDoc(c)); V.log(`Printed circular ${c.no}`, { module: MOD, schoolId: c.schoolId }); V.toast('Sent to printer', { tone: 'good' }); } },
    });
    V.chart.hbar(pg.body.querySelector('#cm-ack'), { items: list.slice(0, 7).map((c) => ({ label: c.title, sub: `${c.no.split('/').pop()} · ${V.fmt.date(c.date, 'short')}${V.isGroup() ? ' · ' + short(c.schoolId) : ''}`, value: Math.round((c.ack / c.total) * 100), color: c.ack / c.total >= 0.85 ? 'var(--good)' : c.ack / c.total >= 0.6 ? 'var(--s4)' : 'var(--bad)', display: pct(c.ack, c.total) + '%' })), max: 100 });
    V.bind(pg.body, { 'cir-new': () => newCircular() });
  }

  /* ---------------------------------------------------------------- inbox */
  let inboxSel = null; let inboxFilter = 'Open';
  function assignTo(q, name) { q.assignee = name; if (q.status === 'Open') q.status = 'Assigned'; V.save(); V.emit('db', { name: 'inbox' }); V.log(`Parent query from ${q.parent} assigned to ${name}`, { module: MOD, schoolId: q.schoolId }); }
  function resolveQ(q, reply) { q.reply = reply; q.status = 'Resolved'; q.resolvedAt = Date.now(); q.assignee = q.assignee || V.role().name; V.save(); V.emit('db', { name: 'inbox' }); V.log(`Replied to ${q.parent} (${q.category}) and resolved`, { module: MOD, schoolId: q.schoolId }); }
  function tabInbox(pg) {
    const all = V.sortBy(V.db.scope('inbox'), (q) => -q.at);
    const open = all.filter((q) => q.status !== 'Resolved');
    const urgent = open.filter((q) => q.urgency === 'High');
    const breached = open.filter((q) => slaLeft(q) < 0);
    const res = all.filter((q) => q.status === 'Resolved');
    const frt = res.length ? sum(res, (q) => (q.resolvedAt - q.at) / 36e5) / res.length : 0;
    const csat = res.filter((q) => q.csat); const cs5 = csat.length ? sum(csat, (q) => q.csat) / csat.length : 0;
    const byCat = {}; open.forEach((q) => { byCat[q.category] = (byCat[q.category] || []).concat(q); });
    const cluster = Object.entries(byCat).sort((a, b) => b[1].length - a[1].length)[0];
    const ins = [];
    const unowned = open.filter((q) => q.status === 'Open');
    if (unowned.length) ins.push({ tone: breached.length ? 'bad' : 'warn', text: `**${unowned.length} ${unowned.length === 1 ? 'query has' : 'queries have'}** no owner${breached.length ? `; **${breached.length}** already past SLA` : ''}. AI can route each to the right person (accounts, transport, class teacher, nurse) and send the parent a holding reply.`, action: { label: 'Route & acknowledge', icon: 'workflow', run: async () => { unowned.forEach((q) => { const s = V.db.get('students', q.studentId) || { schoolId: q.schoolId }; assignTo(q, ownerFor(q.category, s)); }); V.sendMessage({ audience: { label: `${unowned.length} ${unowned.length === 1 ? 'parent' : 'parents'} (holding reply)` }, channels: ['WhatsApp'], text: 'Thank you for your message. It has been passed to the right person at school, who will get back to you shortly.', count: unowned.length, title: 'Inbox · holding replies', kind: 'Automation', quiet: true }); V.log(`AI routed ${unowned.length} parent queries and sent holding replies`, { module: MOD }); setTimeout(V.refresh, 400); return `${unowned.length} queries routed · parents acknowledged`; } } });
    if (cluster && cluster[1].length >= 3) ins.push({ tone: 'info', text: `**${cluster[1].length} open queries are about ${cluster[0].toLowerCase()}**. One clear update usually closes most of them.`, action: { label: 'Draft one update', icon: 'sparkles', run: async () => { V.composeMessage({ intent: `Update for parents about ${cluster[0].toLowerCase()} queries`, channels: ['WhatsApp', 'App push'] }); return 'Draft opened in Compose'; } } });
    V.ai.strip(pg.ai, ins);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Open queries', value: open.length, icon: 'inbox', sub: `${urgent.length} high urgency` },
      { label: 'Past SLA', value: breached.length, icon: 'clock', tone: breached.length ? 'bad' : 'good', sub: 'High 4 h · Medium 24 h · Low 48 h' },
      { label: 'Avg resolution', value: frt ? frt.toFixed(1) : '—', suffix: frt ? 'h' : '', icon: 'activity', sub: 'last 7 days' },
      { label: 'Parent satisfaction', value: cs5 ? cs5.toFixed(1) : '—', suffix: cs5 ? '/ 5' : '', icon: 'smile', sub: `${csat.length} ratings` },
    ])}<div class="cm-inbox mt"><div class="panel cm-ilist"><div class="panel-h"><div>${V.ui.seg([{ id: 'Open', label: `Open · ${open.length}` }, { id: 'Unassigned', label: `Unassigned · ${open.filter((q) => q.status === 'Open').length}` }, { id: 'Resolved', label: 'Resolved' }, { id: 'All', label: 'All' }], inboxFilter, 'ib-f')}</div></div><div class="list" id="ib-list"></div></div><div class="panel" id="ib-detail"></div></div>`;
    const listEl = pg.body.querySelector('#ib-list'); const det = pg.body.querySelector('#ib-detail');
    const shown = () => all.filter((q) => inboxFilter === 'All' || (inboxFilter === 'Open' ? q.status !== 'Resolved' : inboxFilter === 'Unassigned' ? q.status === 'Open' : q.status === inboxFilter));
    function drawList() {
      const rows = shown();
      if (!rows.find((q) => q.id === inboxSel)) inboxSel = rows[0] ? rows[0].id : null;
      listEl.innerHTML = rows.length ? rows.map((q) => { const l = slaLeft(q); return `<div class="li clk ${q.id === inboxSel ? 'cm-on' : ''}" data-act="ib-sel" data-id="${q.id}"><span class="ico ${q.urgency === 'High' ? 'bad' : q.urgency === 'Medium' ? 'warn' : ''}">${V.icon(CH_ICON[q.channel === 'App' ? 'App push' : q.channel] || 'message', 16)}</span><div class="t"><b>${V.esc(q.parent)} <span class="muted" style="font-weight:450">· ${V.esc(q.cls)}${V.isGroup() ? ' · ' + V.esc(short(q.schoolId)) : ''}</span></b><small class="ellip">${V.esc(q.text)}</small></div><div class="cm-im"><small>${V.fmt.rel(q.at)}</small>${q.status === 'Resolved' ? V.ui.badge('Resolved', 'good', { dot: false }) : l < 0 ? `<small class="cm-late">SLA −${Math.ceil(-l / 60)} h</small>` : V.ui.badge(q.category, 'neutral', { dot: false })}</div></div>`; }).join('') : V.ui.empty(`No ${inboxFilter.toLowerCase()} queries`, 'inbox');
      drawDetail();
    }
    let rlang = 'en';
    function drawDetail() {
      const q = V.db.get('inbox', inboxSel);
      if (!q) { det.innerHTML = `<div class="panel-b">${V.ui.empty('Select a query', 'inbox')}</div>`; return; }
      rlang = q.lang === 'en' ? 'en' : 'hi';
      const l = slaLeft(q);
      det.innerHTML = `<div class="panel-h"><div>${V.ui.who(q.parent, `Parent of ${q.student} · ${q.cls} · ${q.channel}`)}</div><div class="row gap-s">${V.ui.btn('Student', { kind: 'ghost', size: 'sm', icon: 'user', act: 'ib-stu' })}${q.status !== 'Resolved' ? V.ui.btn(q.assignee ? `Assigned · ${q.assignee.replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/, '').split(' ')[0]}` : 'Assign', { kind: 'line', size: 'sm', icon: 'users', act: 'ib-assign' }) : ''}</div></div>
        <div class="panel-b">
          <div class="cm-qbub">${V.esc(q.text)}<time>${V.fmt.dt(q.at)}</time></div>
          <div class="cm-tri mt"><span class="orb sm"></span><span class="muted">AI triage</span>${V.ui.badge(q.category, 'info', { dot: false })}${V.ui.badge(q.urgency + ' urgency', q.urgency === 'High' ? 'bad' : q.urgency === 'Medium' ? 'warn' : 'neutral')}${V.ui.badge(q.sentiment, q.sentiment === 'Negative' ? 'bad' : q.sentiment === 'Positive' ? 'good' : 'neutral', { dot: false })}<span class="muted" style="font-size:12px">${q.conf}% confident</span>${q.status !== 'Resolved' ? `<span class="muted" style="font-size:12px;margin-left:auto">${l < 0 ? `<b class="cm-late">SLA breached ${Math.ceil(-l / 60)} h ago</b>` : `SLA ${l < 60 ? l + ' min' : Math.round(l / 60) + ' h'} left`}</span>` : ''}</div>
          ${q.status === 'Resolved' ? `<div class="cm-rbub mt">${V.esc(q.reply || '')}<time>Replied ${V.fmt.dt(q.resolvedAt)}${q.csat ? ' · rated ' + q.csat + '/5' : ''}</time></div>` : `
          <div class="row between mt"><b style="font-size:13px">Suggested reply</b>${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिंदी' }], rlang, 'ib-lang')}</div>
          <div class="cm-ed mt-s" id="ib-reply" contenteditable="true"></div>
          <div class="row between mt"><span class="muted" style="font-size:12px">Edit before sending · goes out on ${q.channel === 'App' ? 'the app' : q.channel}</span><div class="row gap-s">${V.ui.btn('Rewrite', { kind: 'ghost', size: 'sm', icon: 'refresh', act: 'ib-rew' })}${V.ui.btn('Send & resolve', { kind: 'primary', size: 'sm', icon: 'send', act: 'ib-send' })}</div></div>`}
        </div>`;
      if (q.status !== 'Resolved') typeReply(q);
    }
    async function typeReply(q) { const el = det.querySelector('#ib-reply'); if (!el) return; el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; await V.ai.think(260, 520); if (!el.isConnected) return; await V.ai.typewrite(el, V.esc(suggestReply(q, rlang))); }
    V.bind(pg.body, {
      'ib-f': (el) => { inboxFilter = el.dataset.v; V.refresh(); },
      'ib-sel': (el) => { inboxSel = el.dataset.id; drawList(); },
      'ib-lang': (el) => { const q = V.db.get('inbox', inboxSel); rlang = el.dataset.v; det.querySelectorAll('[data-act="ib-lang"]').forEach((b) => b.classList.toggle('on', b.dataset.v === rlang)); typeReply(q); },
      'ib-rew': () => typeReply(V.db.get('inbox', inboxSel)),
      'ib-stu': () => { const q = V.db.get('inbox', inboxSel); if (q && V.openStudent) V.openStudent(q.studentId); },
      'ib-assign': (el) => { const q = V.db.get('inbox', inboxSel); const st = V.db.where('staff', (s) => s.schoolId === q.schoolId && ['Accountant', 'Admin Officer', 'Counsellor', 'Nurse', 'Coordinator', 'Vice Principal', 'Estate Manager'].includes(s.role)).slice(0, 9); const s0 = V.db.get('students', q.studentId); const ct = classTeacherOf(s0); const sug = ownerFor(q.category, s0 || { schoolId: q.schoolId }); V.ui.menu(el, [{ header: `AI suggests ${sug}` }].concat((ct && ct.name ? [{ label: ct.name, sub: 'Class teacher', icon: 'user', run: () => { assignTo(q, ct.name); V.toast(`Assigned to **${ct.name}**`, { tone: 'good' }); drawList(); } }] : [])).concat(st.map((s) => ({ label: s.name, sub: s.role, icon: 'user', on: s.name === q.assignee, run: () => { assignTo(q, s.name); V.toast(`Assigned to **${s.name}**`, { tone: 'good' }); drawList(); } }))), { alignRight: true }); },
      'ib-send': () => { const q = V.db.get('inbox', inboxSel); const el = det.querySelector('#ib-reply'); const txt = el ? el.innerText.trim() : ''; if (!txt) { V.toast('The reply is empty', { tone: 'warn' }); return; } resolveQ(q, txt); V.toast(`Reply sent to **${(q.parent)}** · query resolved`, { tone: 'good' }); const nxt = shown().find((x) => x.status !== 'Resolved' && x.id !== q.id); inboxSel = nxt ? nxt.id : inboxSel; V.refresh(); },
    });
    drawList();
  }

  /* ------------------------------------------------------------ analytics */
  const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
  const H_LAB = HOURS.map((h) => (h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`));
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  /** % of parents who open a message within an hour, by weekday × send hour (modelled from read receipts). */
  function readHeat(key) {
    const r = V.seeded(V.hash('heat-' + key));
    const base = { 7: 47, 8: 52, 9: 37, 10: 31, 11: 28, 12: 27, 13: 32, 14: 34, 15: 40, 16: 46, 17: 55, 18: 64, 19: 81, 20: 76, 21: 57 };
    return DAYS.map((d, di) => HOURS.map((h) => Math.round(V.clamp(base[h] + (di === 5 ? (h < 12 ? 9 : 4) : 0) + (di === 0 && h < 10 ? -6 : 0) + r.float(-4, 4), 12, 94))));
  }
  /** App adoption per campus (shared with the Family app module through kv `paAdoption`). */
  const ADOPT = { dwk: [0.81, 0.64], ggn: [0.77, 0.6], nda: [0.71, 0.52], ddn: [0.86, 0.7], lko: [0.66, 0.47] };
  V.appAdoption = () => V.kv('paAdoption', () => {
    const out = {};
    V.schools().forEach((sc) => { const fam = families(activeStudents([sc.id])); const a = ADOPT[sc.id] || [0.7, 0.5]; out[sc.id] = { families: fam, installed: Math.round(fam * a[0]), weekly: Math.round(fam * a[1]), invited: 0 }; });
    return out;
  });
  /** Mark n families without the app at a campus as invited (the Family app module refines this per family). */
  V.appInvite = V.appInvite || ((sid, n) => { const a = V.appAdoption()[sid]; if (!a) return 0; const k = Math.max(0, Math.min(n, a.families - a.installed - a.invited)); a.invited += k; V.save(); return k; });
  function chStats(msgs) {
    const by = {}; CHANNELS.forEach((c) => { by[c] = { sent: 0, delivered: 0, read: 0, clicked: 0, cost: 0, n: 0 }; });
    msgs.forEach((m) => { const L = liveStats(m); const cc = costOf(m.channels, m.count, m.text); m.channels.forEach((c) => { const s = L.st[c]; const b = by[c]; b.sent += s.sent; b.delivered += s.delivered; b.read += s.read; b.clicked += s.clicked; b.cost += cc[c] || 0; b.n++; }); });
    return by;
  }
  function tabAnalytics(pg) {
    const now = Date.now(); const from = now - 30 * 864e5;
    const msgs = V.db.scope('messages', (m) => m.at <= now && m.at >= from);
    const by = chStats(msgs);
    const sent = sum(CHANNELS, (c) => by[c].sent); const del = sum(CHANNELS, (c) => by[c].delivered);
    const RD = ['WhatsApp', 'Email', 'App push', 'IVR'];
    const rdDel = sum(RD, (c) => by[c].delivered); const reads = sum(RD, (c) => by[c].read);
    const spend = sum(CHANNELS, (c) => by[c].cost);
    const heatKey = V.isGroup() ? 'grp' : V.state.ui.school; const heat = readHeat(heatKey);
    const FULLD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let best = { v: 0 }; heat.forEach((row, ri) => row.forEach((v, ci) => { if (v > best.v) best = { v, d: FULLD[ri], h: EN_TIME(`${HOURS[ci]}:00`) }; }));
    const sids = scopeIds(); const ad = V.appAdoption();
    const fam = sum(sids, (id) => (ad[id] || {}).families || 0); const inst = sum(sids, (id) => (ad[id] || {}).installed || 0);
    const noApp = fam - inst;
    const midday = msgs.filter((m) => m.kind === 'Campaign' && new Date(m.at).getHours() >= 10 && new Date(m.at).getHours() < 15);
    const camp = msgs.filter((m) => m.kind === 'Campaign');
    const pol = V.kv('commPolicy', null);
    const ins = [];
    if (by.SMS.cost > 0 && !(pol && pol.smsFallback)) {
      const save = Math.round(by.SMS.cost * 0.7);
      ins.push({ tone: 'warn', text: `SMS is **${pct(by.SMS.cost, spend)}% of messaging spend** (${V.fmt.inr(by.SMS.cost)} in 30 days) but gives no read receipts. Sending routine notices on WhatsApp + app first, with SMS only for undelivered numbers, saves about **${V.fmt.inr(save)} a month**.`, action: { label: 'Make SMS fallback-only', icon: 'refresh', run: async () => { V.kvSet('commPolicy', { smsFallback: true, at: Date.now(), save }); V.kvSet('commFallback', { on: true, at: Date.now() }); cs.channels = cs.channels.filter((c) => c !== 'SMS'); V.log(`SMS set to fallback-only for routine messages (est. saving ${V.fmt.inr(save)}/month)`, { module: MOD }); setTimeout(V.refresh, 400); return `SMS is now fallback-only · ~${V.fmt.inr(save)}/month saved`; } } });
    } else if (pol && pol.smsFallback) ins.push({ tone: 'good', text: `SMS has been **fallback-only since ${V.fmt.date(pol.at, 'short')}** — routine notices go on WhatsApp and the app first. Projected saving **${V.fmt.inr(pol.save || 0)} a month**.` });
    if (noApp > 0) {
      const inv = sum(sids, (id) => (ad[id] || {}).invited || 0);
      ins.push({ tone: 'info', text: `**${V.fmt.num(noApp)} families (${pct(noApp, fam)}%)** don't have the Vidyora app yet, so app-push notices and circular acknowledgements miss them.${inv ? ` ${V.fmt.num(inv)} were invited already.` : ' A WhatsApp invite with a one-tap link converts about 40% within a week.'}`, action: inv >= noApp ? null : { label: 'Send app invite', icon: 'send', run: async () => { sids.forEach((id) => { const a = ad[id]; if (!a) return; const n = a.families - a.installed - a.invited; if (n <= 0) return; V.sendMessage({ audience: { label: `Families without the app · ${short(id)}` }, channels: ['WhatsApp'], text: 'Dear Parent, get attendance, homework, bus location and fee receipts for your child on the Vidyora app. Install with one tap: vidyora.app/aranya', count: n, schoolId: id, title: 'Install the Vidyora app', kind: 'Campaign', quiet: true }); V.appInvite(id, n); }); V.log(`App invite sent on WhatsApp to ${V.fmt.num(noApp)} families without the app`, { module: MOD }); setTimeout(V.refresh, 400); return `Invite sent to ${V.fmt.num(noApp)} families`; } } });
    }
    if (camp.length) ins.push({ tone: 'info', text: `Best slot is **${best.d} ${best.h}** — ${best.v}% open within an hour. **${midday.length} of ${camp.length} campaigns** this month went out between 10 am and 3 pm, when only about 30% open within the hour.`, action: V.kv('commBestDefault', null) ? null : { label: 'Default to best time', icon: 'clock', run: async () => { V.kvSet('commBestDefault', { at: Date.now() }); cs.when = 'best'; V.log('Compose now defaults to the AI best send time (7:30 pm)', { module: MOD }); return 'New campaigns default to 7:30 pm'; } } });
    V.ai.strip(pg.ai, ins.slice(0, 3));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Messages sent', value: msgs.length, icon: 'send', sub: `${V.fmt.num(sum(msgs, (m) => m.count))} recipients · 30 days` },
      { label: 'Delivered', value: pct(del, sent), suffix: '%', icon: 'check-circle', sub: `${V.fmt.num(sent - del)} undelivered` },
      { label: 'Opened', value: pct(reads, rdDel), suffix: '%', icon: 'eye', sub: 'WhatsApp, app, e-mail, IVR' },
      { label: 'Spend', value: Math.round(spend), fmt: 'inr', icon: 'rupee', sub: `${reads ? '₹' + (spend / reads).toFixed(2) : '—'} per message opened` },
    ])}
    <div class="grid g-21 mt">${V.ui.panel({ title: 'Channel performance', sub: 'Share of messages delivered, opened and clicked · last 30 days', body: '<div class="chart" id="cm-chb"></div><p class="muted" style="font-size:12px;margin:6px 0 0">SMS has no read receipts. IVR “opened” means the call was answered.</p>' })}
      ${V.ui.panel({ title: 'Spend by channel', sub: `${V.fmt.inr(spend)} in 30 days`, body: '<div class="chart cm-dn" id="cm-dn"></div>' })}</div>
    <div class="grid g-21 mt">${V.ui.panel({ title: 'Best time to send', sub: '% of parents who open within an hour, by day and send time', right: V.ui.btn('Schedule next at best time', { kind: 'soft', size: 'sm', icon: 'clock', act: 'an-best' }), body: '<div id="cm-heat"></div>' })}
      ${V.ui.panel({ title: 'Volume', sub: 'Recipients per week, by message type', body: '<div class="chart" id="cm-vol"></div>' })}</div>
    <div class="mt" id="cm-an-t"></div>`;
    V.chart.bar(pg.body.querySelector('#cm-chb'), { labels: CHANNELS, series: [
      { name: 'Delivered', values: CHANNELS.map((c) => pct(by[c].delivered, by[c].sent)), color: 'var(--s1)' },
      { name: 'Opened', values: CHANNELS.map((c) => (c === 'SMS' ? 0 : pct(by[c].read, by[c].delivered))), color: 'var(--s3)' },
      { name: 'Clicked', values: CHANNELS.map((c) => pct(by[c].clicked, by[c].delivered)), color: 'var(--s4)' },
    ], max: 100, fmt: (v) => Math.round(v) + '%', height: 230 });
    V.chart.donut(pg.body.querySelector('#cm-dn'), { items: CHANNELS.filter((c) => by[c].cost > 0).map((c, i) => ({ label: c, value: Math.round(by[c].cost), color: `var(--s${[1, 2, 3, 7, 4][i]})` })), center: { value: V.fmt.inrc(spend), label: '30 days' }, fmt: 'inr', size: 128, thickness: 16 });
    V.chart.heat(pg.body.querySelector('#cm-heat'), { rows: DAYS, cols: H_LAB, value: (ri, ci) => heat[ri][ci], min: 20, max: 90, fmt: (v) => v + '% open within 1 h' });
    const wk0 = V.addDays(V.today, -((V.today.getDay() + 6) % 7)); const weeks = Array.from({ length: 6 }, (_, i) => V.addDays(wk0, (i - 5) * 7));
    const KINDS = ['Campaign', 'Circular', 'Alert', 'Emergency', 'Automation'];
    const recent = V.db.scope('messages', (m) => m.at <= now);
    const inWk = (m, w) => { const d = V.parseISO(V.iso(m.at)); return d >= w && d < V.addDays(w, 7); };
    while (weeks.length > 3 && !recent.some((m) => inWk(m, weeks[0]))) weeks.shift();
    V.chart.bar(pg.body.querySelector('#cm-vol'), { labels: weeks.map((w) => `${w.getDate()} ${V.MONTHS[w.getMonth()]}`), stacked: true, height: 230, series: KINDS.map((k, i) => ({ name: k, color: `var(--s${[1, 3, 4, 8, 7][i]})`, values: weeks.map((w) => sum(recent.filter((m) => m.kind === k && inWk(m, w)), (m) => m.count)) })) });
    const host = pg.body.querySelector('#cm-an-t');
    if (V.isGroup()) {
      const rows = V.schools().map((sc) => { const ms = msgs.filter((m) => m.schoolId === sc.id); const b = chStats(ms); const sn = sum(CHANNELS, (c) => b[c].sent); const dl = sum(CHANNELS, (c) => b[c].delivered); const rdl = sum(RD, (c) => b[c].delivered); const rr = sum(RD, (c) => b[c].read); const sp = sum(CHANNELS, (c) => b[c].cost); const a = ad[sc.id] || {}; return { sc, n: ms.length, rec: sum(ms, (m) => m.count), dl: pct(dl, sn), rd: pct(rr, rdl), sp, per: a.families ? sp / a.families : 0, app: pct(a.installed, a.families) }; });
      const top = V.sortBy(rows, (r) => -r.rd)[0];
      host.innerHTML = V.ui.panel({ title: 'Campus comparison', sub: `${V.esc(top.sc.short)} has the best open rate (${top.rd}%)`, flush: true, body: `<div class="twrap"><table class="tbl"><thead><tr><th>Campus</th><th class="r">Messages</th><th class="r">Recipients</th><th class="r">Delivered</th><th class="r">Opened</th><th class="r">App installed</th><th class="r">Spend</th><th class="r">Per family</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${V.esc(r.sc.short)}</b> <small class="muted">${V.esc(r.sc.city)}</small></td><td class="r num">${r.n}</td><td class="r num">${V.fmt.num(r.rec)}</td><td class="r num">${r.dl}%</td><td class="r num"><b>${r.rd}%</b></td><td class="r"><div class="row gap-s" style="justify-content:flex-end">${V.ui.progress(r.app / 100, { w: 60, tone: r.app >= 75 ? 'good' : 'warn' })}<span class="num">${r.app}%</span></div></td><td class="r num">${V.fmt.inr(Math.round(r.sp))}</td><td class="r num">₹${r.per.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>` });
    } else {
      const top = V.sortBy(msgs.filter((m) => m.channels.some((c) => RD.includes(c)) && m.kind !== 'Automation'), (m) => { const L = liveStats(m); const d = sum(m.channels.filter((c) => RD.includes(c)), (c) => L.st[c].delivered); return -(d ? sum(m.channels.filter((c) => RD.includes(c)), (c) => L.st[c].read) / d : 0); }).slice(0, 6);
      host.innerHTML = V.ui.panel({ title: 'Top messages by open rate', sub: 'Last 30 days', flush: true, body: `<div class="list">${top.map((m) => { const L = liveStats(m); const ch = m.channels.filter((c) => RD.includes(c)); const d = sum(ch, (c) => L.st[c].delivered); const rr = sum(ch, (c) => L.st[c].read); return `<div class="li clk" data-act="an-open" data-id="${m.id}"><span class="ico">${V.icon(CH_ICON[m.channels[0]], 16)}</span><div class="t"><b>${V.esc(m.title)}</b><small>${V.esc(m.audience.label)} · ${V.fmt.date(m.at, 'short')} · ${m.channels.join(', ')}</small></div><div style="width:140px">${V.ui.progress(rr / (d || 1), { tone: 'good' })}</div><b class="num" style="width:44px;text-align:right">${pct(rr, d)}%</b></div>`; }).join('') || V.ui.empty('No messages in the last 30 days', 'send')}</div>` });
    }
    V.bind(pg.body, {
      'an-best': () => { cs.when = 'best'; V.log('Next campaign scheduled for the AI best time (7:30 pm)', { module: MOD }); V.go('communication/compose'); V.toast('Compose is set to send at **7:30 pm**', { tone: 'good' }); },
      'an-open': (el) => openMessage(el.dataset.id),
    });
  }

  /* ------------------------------------------------------------ emergency */
  const HI_TIME = (t) => { const [h, m] = t.split(':').map(Number); const p = h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : 'शाम'; return `${p} ${h > 12 ? h - 12 : h}${m ? ':' + String(m).padStart(2, '0') : ''} बजे`; };
  const EN_TIME = (t) => { const [h, m] = t.split(':').map(Number); return `${h > 12 ? h - 12 : h}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
  const EMG = [
    { id: 'rain', title: 'Rain holiday', icon: 'droplet', desc: 'School closed next working day', ch: ['WhatsApp', 'SMS', 'App push', 'IVR'],
      en: (o) => `Dear Parents, due to heavy rain and waterlogging, ${o.sc} will remain closed ${o.on}. Online assignments will be shared on the app. Please stay safe.`,
      hi: (o) => `प्रिय अभिभावक, भारी बारिश और जलभराव के कारण ${o.sc} ${o.onHi} बंद रहेगा। ऑनलाइन असाइनमेंट ऐप पर भेजे जाएँगे। कृपया सुरक्षित रहें।` },
    { id: 'early', title: 'Early closure', icon: 'clock', desc: 'Close early today · buses leave early', ch: ['WhatsApp', 'SMS', 'App push'], time: '12:30',
      en: (o) => `Dear Parents, school will close early today at ${EN_TIME(o.time)} because of ${o.reason}. Buses will leave at ${EN_TIME(o.time)}; please collect day scholars from the main gate.`,
      hi: (o) => `प्रिय अभिभावक, ${o.reasonHi} के कारण आज स्कूल ${HI_TIME(o.time)} जल्दी बंद होगा। बसें ${HI_TIME(o.time)} निकलेंगी; डे-स्कॉलर बच्चों को मुख्य गेट से ले जाएँ।` },
    { id: 'bus', title: 'Bus breakdown', icon: 'bus', desc: 'One route · replacement on the way', ch: ['WhatsApp', 'SMS', 'App push', 'IVR'], route: true,
      en: (o) => `Dear Parents, the Route ${o.no} bus has broken down near ${o.stop}. All children are safe with the attendant. A replacement bus is on the way; expect a delay of about 30 minutes. Track it live on the app.`,
      hi: (o) => `प्रिय अभिभावक, रूट ${o.no} की बस ${o.stop} के पास ख़राब हो गई है। सभी बच्चे अटेंडेंट के साथ सुरक्षित हैं। दूसरी बस रास्ते में है; लगभग 30 मिनट की देरी होगी। ऐप पर लाइव लोकेशन देखें।` },
    { id: 'grap', title: 'Air quality · GRAP', icon: 'leaf', desc: 'Delhi NCR · Nursery–5 online', ch: ['WhatsApp', 'SMS', 'App push', 'IVR'], ncr: true,
      en: (o) => `Dear Parents, with GRAP Stage IV in force across Delhi NCR, classes Nursery to 5 at ${o.sc} will be held online from ${o.from} until further notice. Classes 6 and above continue on campus with all outdoor activities suspended. Please send children with masks.`,
      hi: (o) => `प्रिय अभिभावक, दिल्ली-एनसीआर में GRAP स्टेज IV लागू होने के कारण ${o.sc} में ${o.fromHi} से नर्सरी से कक्षा 5 तक की कक्षाएँ अगले आदेश तक ऑनलाइन होंगी। कक्षा 6 और उससे ऊपर की कक्षाएँ स्कूल में चलेंगी, पर बाहरी गतिविधियाँ बंद रहेंगी। कृपया बच्चों को मास्क पहनाकर भेजें।` },
    { id: 'cold', title: 'Cold wave timings', icon: 'thermo', desc: 'Late start · buses 45 min later', ch: ['WhatsApp', 'App push', 'SMS'],
      en: (o) => `Dear Parents, because of the cold wave, school timings change from ${o.from}: classes begin at 9:00 am and buses will run 45 minutes later than usual. Children may wear warm jackets over the uniform.`,
      hi: (o) => `प्रिय अभिभावक, शीतलहर के कारण ${o.fromHi} से स्कूल का समय बदल रहा है: कक्षाएँ सुबह 9 बजे शुरू होंगी और बसें सामान्य से 45 मिनट देर से चलेंगी। बच्चे यूनिफ़ॉर्म के ऊपर गर्म जैकेट पहन सकते हैं।` },
    { id: 'exam', title: 'Exam postponed', icon: 'calendar', desc: 'Next paper moved · new date sheet', ch: ['WhatsApp', 'App push', 'Email'],
      en: (o) => `Dear Parents, the examination scheduled for ${o.at} has been postponed. The revised date sheet will be shared on the app by this evening. Classes will run as per the regular timetable.`,
      hi: (o) => `प्रिय अभिभावक, ${o.atHi} होने वाली परीक्षा स्थगित कर दी गई है। संशोधित डेट शीट आज शाम तक ऐप पर भेज दी जाएगी। कक्षाएँ सामान्य समय सारिणी के अनुसार चलेंगी।` },
  ];
  const NCR = ['dwk', 'ggn', 'nda'];
  const REASONS = [['a sudden thunderstorm warning', 'आँधी-तूफ़ान की चेतावनी'], ['a power and water outage', 'बिजली और पानी की आपूर्ति बंद होने'], ['a local law-and-order advisory', 'स्थानीय प्रशासन की एडवाइज़री'], ['dense smog', 'घने स्मॉग']];
  const tmrw = () => V.addDays(V.today, V.today.getDay() === 6 ? 2 : 1);
  /** Phrases for the next working day relative to `from` (default: today). */
  function dayPh(d, from) {
    const f = from || V.today; const isT = V.daysBetween(f, d) === 1; const de = dEn(V.iso(d)); const dh = dHi(V.iso(d));
    return { on: isT ? `tomorrow, ${de}` : `on ${de}`, onHi: isT ? `कल, ${dh},` : `${dh} को`, from: isT ? `tomorrow, ${de}` : de, fromHi: isT ? `कल (${dh})` : dh, at: isT ? `tomorrow, ${de}` : de, atHi: isT ? `कल, ${dh} को` : `${dh} को` };
  }
  const emgSchools = (t) => scopeIds().filter((id) => !t.ncr || NCR.includes(id));
  function routeFamilies(rt) { return families(V.db.where('students', (s) => s.status === 'Active' && s.route === rt.id)); }
  function openEmergency(id, pre) {
    const t = EMG.find((x) => x.id === id); if (!t) return;
    const ids = emgSchools(t);
    if (!ids.length) { V.toast('GRAP alerts apply to the Delhi NCR campuses only (Dwarka, Gurugram, Noida)', { tone: 'warn' }); return; }
    const routes = t.route ? V.db.all('routes').filter((r) => ids.includes(r.schoolId)) : [];
    const st = { sids: ids.slice(), channels: t.ch.slice(), staff: !t.route, route: t.route ? ((pre && pre.route) || (routes.find((r) => r.status === 'Breakdown') || routes[0] || {}).id) : null, time: t.time || '12:30', reason: 0 };
    const d = tmrw(); const day = dEn(V.iso(d)); const dayHi = dHi(V.iso(d));
    const opts = (sid) => { const sc = V.schoolOf(sid); const rt = st.route ? V.db.get('routes', st.route) : null; const stop = rt ? (rt.stops[Math.min(2, rt.stops.length - 1)] || {}).name : ''; return Object.assign({ sc: st.sids.length > 1 ? 'the school' : `${sc.name}, ${sc.campus}`, day, dayHi, time: st.time, reason: REASONS[st.reason][0], reasonHi: REASONS[st.reason][1], no: rt ? rt.no : '', stop }, dayPh(d)); };
    const reach = () => {
      if (t.route) { const rt = V.db.get('routes', st.route); return { fam: rt ? routeFamilies(rt) : 0, staff: 0, label: rt ? `Parents on Route ${rt.no} · ${short(rt.schoolId)}` : '' }; }
      const fam = sum(st.sids, (sid) => families(activeStudents([sid]))); const stf = st.staff ? V.db.all('staff').filter((s) => st.sids.includes(s.schoolId)).length : 0;
      return { fam, staff: stf, label: `All parents${st.staff ? ' and staff' : ''} · ${st.sids.length > 1 ? st.sids.length + ' campuses' : short(st.sids[0])}` };
    };
    const body = `<div class="cm-emg-m">
      <div class="cm-tri"><span class="orb sm"></span><span class="muted">Drafted by Vidyora AI for ${V.esc(st.sids.length > 1 ? st.sids.length + ' campuses' : V.schoolName(st.sids[0], true))} · English and Hindi · edit before sending</span></div>
      ${V.isGroup() && !t.route ? `<div class="cm-row"><span class="cm-l">Campuses</span><div class="wrap" id="em-sc">${ids.map((sid) => `<button type="button" class="chip on" data-act="em-sc" data-v="${sid}">${V.esc(short(sid))}</button>`).join('')}</div></div>` : ''}
      ${t.route ? `<div class="cm-row"><span class="cm-l">Route</span><select class="sel" id="em-rt" style="max-width:360px">${routes.map((r) => `<option value="${r.id}" ${r.id === st.route ? 'selected' : ''}>${V.isGroup() ? V.esc(short(r.schoolId)) + ' · ' : ''}${V.esc(r.name)}${r.status !== 'On time' ? ' · ' + r.status : ''}</option>`).join('')}</select></div>` : ''}
      ${t.id === 'early' ? `<div class="cm-row"><span class="cm-l">Closing at</span><input class="inp inp-sm" type="time" id="em-time" value="${st.time}" style="width:120px"><span class="cm-l" style="margin-left:14px">Reason</span><select class="sel" id="em-rs" style="max-width:260px">${REASONS.map((r, i) => `<option value="${i}">${V.esc(r[0])}</option>`).join('')}</select></div>` : ''}
      <div class="cm-row"><span class="cm-l">Channels</span><div class="wrap">${CHANNELS.map((c) => `<button type="button" class="chip ${st.channels.includes(c) ? 'on' : ''}" data-act="em-ch" data-v="${c}">${V.icon(CH_ICON[c], 14)}${c}</button>`).join('')}</div></div>
      ${t.route ? '' : `<div class="cm-row"><span class="cm-l">Also</span><label class="row gap-s cm-tg">${V.ui.toggle(st.staff, 'em-staff')}<span>Alert all staff</span></label></div>`}
      <div class="grid g2 mt-s"><div class="f"><label>English</label><textarea class="txt" id="em-en" rows="5"></textarea></div><div class="f"><label>हिंदी</label><textarea class="txt" id="em-hi" lang="hi" rows="5"></textarea></div></div>
      <div class="cm-reach" id="em-reach"></div></div>`;
    let edited = false;
    const m = V.ui.modal({ head: `<span class="cm-et-i">${V.icon(t.icon, 20)}</span>`, title: V.esc(t.title), sub: 'Emergency broadcast · goes out immediately on every selected channel', size: 'lg', body,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Send alert now', kind: 'danger', icon: 'siren', keepOpen: true, onClick: (api) => { send(api); } }],
      onOpen: (api) => {
        const el = api.el;
        const fill = () => { if (edited) return; const o = opts(st.sids[0]); el.querySelector('#em-en').value = t.en(o); el.querySelector('#em-hi').value = t.hi(o); };
        const drawReach = () => { const r = reach(); const tot = r.fam + r.staff; const cost = sum(Object.values(costOf(st.channels, tot, el.querySelector('#em-en').value + '\n\n' + el.querySelector('#em-hi').value))); el.querySelector('#em-reach').innerHTML = `<b class="num">${V.fmt.num(r.fam)}</b> families${r.staff ? ` + <b class="num">${V.fmt.num(r.staff)}</b> staff` : ''} · ${V.esc(st.channels.join(', ') || 'no channel')} · est. ${V.fmt.inr(cost)}${st.channels.includes('IVR') ? ' · IVR calls in Hindi' : ''}`; const b = el.querySelector('[data-act="ma-1"] span'); if (b) b.textContent = `Send to ${V.fmt.num(tot)} now`; };
        el.querySelectorAll('textarea').forEach((x) => x.addEventListener('input', () => { edited = true; drawReach(); }));
        const rt = el.querySelector('#em-rt'); if (rt) rt.addEventListener('change', () => { st.route = rt.value; fill(); drawReach(); });
        const tm = el.querySelector('#em-time'); if (tm) tm.addEventListener('change', () => { st.time = tm.value || '12:30'; fill(); drawReach(); });
        const rs = el.querySelector('#em-rs'); if (rs) rs.addEventListener('change', () => { st.reason = +rs.value; fill(); drawReach(); });
        V.bind(el, {
          'em-sc': (b) => { const v = b.dataset.v; const i = st.sids.indexOf(v); if (i >= 0 && st.sids.length > 1) st.sids.splice(i, 1); else if (i < 0) st.sids.push(v); b.classList.toggle('on', st.sids.includes(v)); fill(); drawReach(); },
          'em-ch': (b) => { const v = b.dataset.v; const i = st.channels.indexOf(v); if (i >= 0) st.channels.splice(i, 1); else st.channels.push(v); b.classList.toggle('on', st.channels.includes(v)); drawReach(); },
          'em-staff': (b) => { st.staff = !st.staff; b.classList.toggle('on', st.staff); drawReach(); },
        });
        fill(); drawReach();
      } });
    function send(api) {
      const el = api.el; const en = el.querySelector('#em-en').value.trim(); const hi = el.querySelector('#em-hi').value.trim();
      if (!en && !hi) { V.toast('The message is empty', { tone: 'warn' }); return; }
      if (!st.channels.length) { V.toast('Pick at least one channel', { tone: 'warn' }); return; }
      const text = [en, hi].filter(Boolean).join('\n\n'); const sent = [];
      if (t.route) { const rt = V.db.get('routes', st.route); const n = rt ? routeFamilies(rt) : 0; if (!n) { V.toast('No families on this route', { tone: 'warn' }); return; } sent.push(V.sendMessage({ audience: { label: `Parents · Route ${rt.no} · ${short(rt.schoolId)}` }, channels: st.channels.slice(), text, count: n, schoolId: rt.schoolId, title: `${t.title} · Route ${rt.no}`, kind: 'Emergency', lang: 'both', quiet: true })); }
      else st.sids.forEach((sid) => { const n = families(activeStudents([sid])) + (st.staff ? V.db.where('staff', (s) => s.schoolId === sid).length : 0); sent.push(V.sendMessage({ audience: { label: `All parents${st.staff ? ' and staff' : ''} · ${short(sid)}` }, channels: st.channels.slice(), text, count: n, schoolId: sid, title: t.title, kind: 'Emergency', lang: 'both', quiet: true })); });
      const tot = sum(sent, (x) => x.count);
      const staged = V.kv('commStaged', {}); delete staged[t.id]; V.save();
      V.log(`EMERGENCY: “${t.title}” sent to ${V.fmt.num(tot)} recipients at ${sent.map((x) => short(x.schoolId)).join(', ')} via ${st.channels.join(', ')}`, { module: MOD, schoolId: sent.length === 1 ? sent[0].schoolId : null });
      V.notify({ title: `Emergency alert sent · ${t.title}`, text: `${V.fmt.num(tot)} recipients · ${st.channels.join(', ')}`, tone: 'bad', icon: 'siren', href: 'communication/emergency', schoolId: sent.length === 1 ? sent[0].schoolId : null });
      // live tracker replaces the form
      el.querySelector('.m-b').innerHTML = `<div class="cm-track"><div class="row gap-s"><span class="live-dot"></span><b>Broadcasting to ${V.fmt.num(tot)} recipients</b><span class="muted" id="em-el">0 s</span></div><div class="cm-trk mt" id="em-trk"></div><p class="muted mt" style="font-size:12.5px" id="em-done">Delivery receipts are arriving…</p></div>`;
      const f = el.querySelector('.m-f'); if (f) f.innerHTML = `<div class="left"></div>${V.ui.btn('View in history', { kind: 'ghost', icon: 'history', act: 'em-hist' })}${V.ui.btn('Done', { kind: 'primary', act: 'close' })}`;
      V.bind(el, { 'em-hist': () => { api.close(); V.go('communication/compose'); setTimeout(() => { const h = document.querySelector('#cm-hist'); if (h) h.scrollIntoView({ behavior: 'smooth' }); }, 300); } });
      const t0 = Date.now();
      const draw = () => {
        const trk = el.querySelector('#em-trk'); if (!trk || !trk.isConnected) return false;
        const agg = {}; st.channels.forEach((c) => { agg[c] = { sent: 0, delivered: 0, read: 0 }; });
        sent.forEach((mm) => { const L = liveStats(V.db.get('messages', mm.id) || mm); st.channels.forEach((c) => { agg[c].sent += L.st[c].sent; agg[c].delivered += L.st[c].delivered; agg[c].read += L.st[c].read; }); });
        trk.innerHTML = st.channels.map((c) => `<div class="hb"><div class="l"><span class="cm-ci">${V.icon(CH_ICON[c], 14)}${c}</span><small>${c === 'IVR' ? 'calls answered' : c === 'SMS' ? 'delivered' : `delivered · ${V.fmt.num(agg[c].read)} opened`}</small></div><div class="tr"><i style="width:${pct(agg[c].delivered, agg[c].sent)}%;background:var(--${c === 'IVR' ? 's7' : c === 'SMS' ? 's4' : 's1'});animation:none"></i></div><div class="v num">${V.fmt.num(agg[c].delivered)} / ${V.fmt.num(agg[c].sent)}</div></div>`).join('');
        const sec = Math.round((Date.now() - t0) / 1000); const elS = el.querySelector('#em-el'); if (elS) elS.textContent = sec + ' s';
        const all = sum(Object.values(agg), (x) => x.delivered); const max = sum(Object.values(agg), (x) => x.sent);
        if (sec >= 9) { const done = el.querySelector('#em-done'); if (done) done.innerHTML = `<b style="color:var(--good)">Done in ${Math.min(sec, 9)} s.</b> ${pct(all, max)}% of messages delivered; undelivered numbers ${V.kv('commFallback', null) ? 'were retried by SMS' : 'are listed in history'}. Principal${sent.length > 1 ? 's' : ''} and transport desk notified.`; const ld = el.querySelector('.live-dot'); if (ld) ld.style.display = 'none'; return false; }
        return true;
      };
      draw(); const tick = setInterval(() => { if (!draw()) clearInterval(tick); }, 500);
      V.refresh();
    }
    return m;
  }
  function tabEmergency(pg) {
    const sids = scopeIds(); const staged = V.kv('commStaged', {});
    const ems = V.sortBy(V.db.scope('messages', (m) => m.kind === 'Emergency'), (m) => -m.at);
    const lastOf = (tid) => { const tt = EMG.find((x) => x.id === tid); return ems.find((m) => m.title.startsWith(tt.title)); };
    const ncr = sids.filter((id) => NCR.includes(id));
    const early = V.db.all('routes').filter((r) => sids.includes(r.schoolId) && r.stops[0] && r.stops[0].time < '07:00');
    const fog = V.kv('commFog', null); const drill = V.kv('commDrill', null);
    const lastDrill = drill ? drill.at : V.at(10, 0, -41);
    const ins = [];
    if (ncr.length && !staged.grap) ins.push({ tone: 'bad', text: `Air quality in Delhi NCR is forecast at **AQI 412 (severe)** tomorrow. If GRAP Stage IV is invoked, Nursery–5 at ${ncr.map(short).join(', ')} must move online — the bilingual alert can be staged now.`, action: { label: 'Stage GRAP alert', icon: 'leaf', run: async () => { const s = V.kv('commStaged', {}); s.grap = Date.now(); V.save(); V.log(`GRAP Stage IV alert staged for ${ncr.map(short).join(', ')} (AQI forecast 412)`, { module: MOD }); setTimeout(V.refresh, 400); return 'GRAP alert staged — one tap to send'; } } });
    if (early.length && !(fog && fog.date === V.iso(V.today))) ins.push({ tone: 'warn', text: `Dense fog is forecast for **6–9 am tomorrow**. **${early.length} routes** pick up before 7 am${V.isGroup() ? '' : ` (Routes ${early.slice(0, 6).map((r) => r.no).join(', ')})`}. Starting them 30 minutes later is safer — parents on those routes would be told tonight.`, action: { label: 'Delay pickups by 30 min', icon: 'bus', run: async () => { const by = {}; early.forEach((r) => { by[r.schoolId] = (by[r.schoolId] || []).concat(r); }); let n = 0; Object.entries(by).forEach(([sid, rs]) => { const fam = sum(rs, routeFamilies); n += fam; V.sendMessage({ audience: { label: `Parents · ${rs.length} early routes · ${short(sid)}` }, channels: ['WhatsApp', 'App push'], text: 'Dear Parents, because of dense fog tomorrow morning, school buses on your route will pick up 30 minutes later than usual. School timings are unchanged. / घने कोहरे के कारण कल सुबह आपके रूट की बस सामान्य से 30 मिनट देर से आएगी।', count: Math.max(fam, 1), schoolId: sid, title: 'Fog · pickups 30 min later', kind: 'Alert', lang: 'both', quiet: true }); }); V.kvSet('commFog', { date: V.iso(V.today), routes: early.length, n }); V.log(`Fog plan: ${early.length} early routes delayed 30 min; ${V.fmt.num(n)} families told`, { module: MOD }); setTimeout(V.refresh, 400); return `${early.length} routes delayed · ${V.fmt.num(n)} families told`; } } });
    const dd = V.daysBetween(V.parseISO(V.iso(lastDrill)), V.today);
    if (dd > 30) ins.push({ tone: 'info', text: `The emergency broadcast was last tested **${dd} days ago**. A monthly test to staff checks every channel, including IVR, before you need it.`, action: { label: 'Run a test to staff', icon: 'siren', run: async () => { let n = 0; sids.forEach((sid) => { const c = V.db.where('staff', (s) => s.schoolId === sid).length; n += c; V.sendMessage({ audience: { label: `All staff · ${short(sid)} (test)` }, channels: ['WhatsApp', 'SMS', 'IVR'], text: 'TEST: This is a test of the Vidyora emergency broadcast. No action is needed.', count: c, schoolId: sid, title: 'Test · emergency broadcast', kind: 'Emergency', quiet: true }); }); V.kvSet('commDrill', { at: Date.now(), n }); V.log(`Emergency broadcast test sent to ${n} staff`, { module: MOD }); setTimeout(V.refresh, 400); return `Test sent to ${n} staff on 3 channels`; } } });
    else ins.push({ tone: 'good', text: `Emergency broadcast tested **${dd === 0 ? 'today' : dd + ' days ago'}** — WhatsApp, SMS and IVR all confirmed.` });
    V.ai.strip(pg.ai, ins);
    const ad = V.appAdoption(); const fam = sum(sids, (id) => families(activeStudents([id])));
    const order = EMG.slice().sort((a, b) => (staged[b.id] ? 1 : 0) - (staged[a.id] ? 1 : 0));
    pg.body.innerHTML = `<div class="cm-emg">${order.map((t) => { const ok = emgSchools(t).length; const l = lastOf(t.id); return `<button type="button" class="cm-et ${staged[t.id] ? 'staged' : ''} ${ok ? '' : 'off'}" data-act="em-open" data-v="${t.id}"><span class="cm-et-i">${V.icon(t.icon, 20)}</span><b>${V.esc(t.title)}</b><small>${V.esc(t.desc)}</small><span class="cm-et-f">${staged[t.id] ? '<em>Staged · ready</em>' : ok ? (l ? `Last sent ${V.fmt.rel(l.at)}` : 'Not used this term') : 'NCR campuses only'}${V.icon('arrow-right', 14)}</span></button>`; }).join('')}</div>
      <div class="grid g-21 mt">${V.ui.panel({ title: 'Recent emergency messages', sub: `${ems.length} this term`, flush: true, body: `<div class="list">${ems.slice(0, 7).map((m) => { const L = liveStats(m); const T = totals(L.st); return `<div class="li clk" data-act="em-msg" data-id="${m.id}"><span class="ico bad">${V.icon('siren', 16)}</span><div class="t"><b>${V.esc(m.title)}</b><small>${V.esc(m.audience.label)} · ${m.channels.join(', ')}</small></div><div class="cm-im"><small>${V.fmt.dt(m.at)}</small><small class="num">${pct(T.delivered, T.sent)}% delivered</small></div></div>`; }).join('') || V.ui.empty('No emergency messages this term', 'siren')}</div>` })}
      ${V.ui.panel({ title: 'Reach readiness', sub: `${V.fmt.num(fam)} families in scope`, body: `<div class="hbars">${[
        ['WhatsApp reachable', 0.93, 'var(--s1)'], ['App installed', sum(sids, (id) => (ad[id] || {}).installed || 0) / (sum(sids, (id) => (ad[id] || {}).families || 0) || 1), 'var(--s3)'], ['SMS (DLT) valid number', 0.99, 'var(--s4)'], ['IVR in Hindi', 1, 'var(--s7)'],
      ].map(([l, f, c]) => `<div class="hb"><div class="l">${l}</div><div class="tr"><i style="width:${Math.round(f * 100)}%;background:${c}"></i></div><div class="v num">${Math.round(f * 100)}%</div></div>`).join('')}</div><p class="muted mt" style="font-size:12.5px">Last broadcast test ${dd === 0 ? 'today' : dd + ' days ago'}. Every alert also goes to the principal and the transport desk.</p>` })}</div>`;
    V.bind(pg.body, { 'em-open': (el) => openEmergency(el.dataset.v), 'em-msg': (el) => openMessage(el.dataset.id) });
  }

  /* -------------------------------------------------------------- intents */
  const nHi = (n) => V.fmt.num(n);
  function audFromText(t) {
    const a = { type: 'parents', grades: [], sections: [], houses: [], routes: [], defaulters: false, boarders: false, staff: [], schools: [] };
    if (/\b(all staff|staff|teachers|faculty|employees)\b/.test(t) && !/\b(parents?|families)\b/.test(t)) { a.type = 'staff'; if (/\bclass teachers\b/.test(t)) a.staff = ['ct']; else if (/\bteachers\b/.test(t)) a.staff = ['teaching']; else if (/\bdrivers?\b/.test(t)) a.staff = ['transport']; return a; }
    const rg = t.match(/\bclass(?:es)?\s+(\d{1,2})\s*(?:to|-|–|and|till|se)\s*(\d{1,2})\b/);
    if (rg) { for (let g = +rg[1]; g <= Math.min(12, +rg[2]); g++) a.grades.push(String(g)); }
    else { const c = V.ai.parseClass(t); if (c && c.grade) { a.grades = [c.grade]; if (c.section) a.sections = [c.section]; } }
    ['nursery', 'lkg', 'ukg'].forEach((g) => { const G = g === 'nursery' ? 'Nursery' : g.toUpperCase(); if (new RegExp('\\b' + g + '\\b').test(t) && !a.grades.includes(G)) a.grades.unshift(G); });
    V.HOUSES.forEach((h) => { if (new RegExp('\\b' + h.toLowerCase() + ' house\\b').test(t)) a.houses.push(h); });
    if (/\bboarders?\b/.test(t)) a.boarders = true;
    return a;
  }
  const EMG_RE = [['rain', /\b(rain|rains|barish|waterlog\w*|flood\w*)\b/], ['grap', /\b(grap|aqi|air quality|smog|pollution)\b/], ['cold', /\b(cold wave|dense fog|fog|shitlahar)\b/], ['early', /\b(early closure|close early|closing early|half day|early dispersal|early chhutti)\b/], ['exam', /\b(exams?|paper|test)\b.*\b(postpone\w*|cancel\w*|reschedul\w*)\b|\b(postpone\w*|cancel\w*) (the )?(exams?|paper|test)\b/], ['bus', /\bbus\b.*\b(broke|breakdown|broken down)\b/]];
  V.ai.intent({ id: 'communication-emergency', priority: 77,
    match: (t) => {
      const alerty = /\b(emergency|alert|holiday|closed|closure|shut|declare|announce|notify|inform|tell|send|message|parents|postpone\w*|chhutti|chutti|band)\b/.test(t);
      if (!alerty) return null;
      const hit = EMG_RE.find(([, re]) => re.test(t));
      if (!hit && !/\bemergency (alert|message|broadcast|sms)\b|\bsend (an )?emergency\b/.test(t)) return null;
      return { id: hit ? hit[0] : null };
    },
    run: (a) => {
      if (!a.id) return { text: 'Which emergency? Each template is drafted in English and Hindi and goes out on WhatsApp, SMS, app and voice call once you confirm.', hi: 'कौन-सी आपात सूचना भेजनी है? हर टेम्पलेट अंग्रेज़ी और हिंदी में तैयार है और आपकी पुष्टि के बाद WhatsApp, SMS, ऐप और कॉल से जाएगा।',
        list: EMG.map((t) => ({ title: t.title, sub: t.desc, icon: t.icon })), actions: [{ label: 'Open emergency templates', icon: 'siren', go: 'communication/emergency' }] };
      const t = EMG.find((x) => x.id === a.id); const ids = emgSchools(t);
      if (!ids.length) return { text: `The **${t.title}** alert applies to the Delhi NCR campuses only. Switch to Dwarka, Gurugram or Noida, or the group view.`, hi: `**${t.title}** सूचना केवल दिल्ली-एनसीआर कैंपस (द्वारका, गुरुग्राम, नोएडा) के लिए है।` };
      const fam = t.route ? null : sum(ids, (id) => families(activeStudents([id])));
      setTimeout(() => { V.go('communication/emergency'); setTimeout(() => openEmergency(t.id), 260); }, 80);
      return { text: `Opening the **${t.title}** alert — drafted in English and Hindi${fam ? ` for **${V.fmt.num(fam)} families**` : ''}. Review it and tap Send; nothing goes out until you confirm.`,
        hi: `**${t.title}** की सूचना खोल रही हूँ — अंग्रेज़ी और हिंदी में तैयार है${fam ? `, ${nHi(fam)} परिवारों के लिए` : ''}। जाँचकर “Send” दबाएँ; आपकी पुष्टि के बिना कुछ नहीं जाएगा।`,
        actions: [{ label: 'Review and send', icon: 'siren', run: () => { V.go('communication/emergency'); setTimeout(() => openEmergency(t.id), 260); } }] };
    } });
  V.ai.intent({ id: 'communication-send', priority: 77,
    match: (t, raw) => {
      const verb = /\b(send|broadcast|message|whatsapp|sms|notify|inform|tell|announce|text|remind)\b/.test(t) || /भेज|बता दो|सूचित/.test(raw || '');
      const who = /\b(parents?|families|everyone|all staff|staff|teachers|class(es)? \d+|nursery|lkg|ukg|boarders)\b/.test(t) || /अभिभावक|पेरेंट्स|माता-पिता/.test(raw || '');
      if (!verb || !who) return null;
      if (/\b(fee|fees|dues|defaulters?|instal+ments?)\b/.test(t)) return null;
      if (EMG_RE.some(([, re]) => re.test(t))) return null;
      return { raw: String(raw || t) };
    },
    run: (a, t) => {
      const aud = audFromText(t);
      const intent = a.raw.replace(/^\s*(please\s+)?(send|broadcast|whatsapp|sms|text|notify|inform|tell|announce|remind)\s+(a\s+|an\s+)?(message|whatsapp|sms|note|reminder)?\s*(to\s+)?/i, '').trim();
      const sid = V.isGroup() ? null : V.state.ui.school;
      const w = writeMessage(intent, 'Warm', aud, sid);
      const res = resolveAudience(Object.assign({}, aud, { schools: scopeIds() }));
      const ch = ['WhatsApp', 'App push'];
      const who = aud.type === 'staff' ? 'staff' : 'families';
      const flat = (s) => s.replace(/\s*\n+\s*/g, ' ').trim();
      return {
        text: `Drafted for **${res.label}** (${V.fmt.num(res.n)} ${who}), WhatsApp + app: “${flat(w.en)}”`,
        hi: `**${res.label}** (${nHi(res.n)} ${aud.type === 'staff' ? 'कर्मचारी' : 'परिवार'}) के लिए संदेश तैयार है: “${flat(w.hi)}”`,
        actions: [
          { label: `Send now to ${V.fmt.num(res.n)}`, icon: 'send', run: () => { const m = V.sendMessage({ audience: { label: res.label }, channels: ch, text: `${w.en}\n\n${w.hi}`, count: res.n, schoolId: sid, title: flat(intent || w.en).split(/[.,]/)[0].slice(0, 60), kind: 'Campaign', lang: 'both' }); if (res.n >= 500) V.notify({ title: 'Broadcast sent', text: `${m.title} · ${V.fmt.num(res.n)} recipients`, tone: 'info', icon: 'megaphone', href: 'communication', schoolId: sid }); V.toast(`Sent to **${V.fmt.num(res.n)}** ${who} on WhatsApp and the app`, { tone: 'good' }); if (V.router.current && V.router.current.id === MOD) V.refresh(); } },
          { label: 'Edit in Compose', icon: 'edit', run: () => { Object.assign(cs, aud, { intent, en: w.en, hi: w.hi, lang: 'both', channels: ch.slice(), when: 'now' }); V.go('communication/compose'); } },
        ],
      };
    } });
  V.ai.intent({ id: 'communication-inbox', priority: 75,
    match: (t) => (/\b(parent (queries|query|complaints?|messages?|grievances?)|inbox|complaints?|grievances?|shikayat\w*|unanswered|unreplied|sla breach\w*)\b/.test(t) && !/\b(library|hostel|mess|canteen menu)\b/.test(t) ? {} : null),
    run: () => {
      const open = V.db.scope('inbox', (q) => q.status !== 'Resolved'); const high = open.filter((q) => q.urgency === 'High'); const br = open.filter((q) => slaLeft(q) < 0); const un = open.filter((q) => q.status === 'Open');
      const cats = Object.entries(V.countBy(open, (q) => q.category)).sort((x, y) => y[1] - x[1]);
      return { text: `**${open.length} open parent queries** ${V.isGroup() ? 'across the group' : 'at ' + V.school().short} — ${high.length} high urgency, **${br.length} past SLA**, ${un.length} without an owner.${cats.length && cats[0][1] >= 2 ? ` Most are about ${cats[0][0].toLowerCase()} (${cats[0][1]}).` : ''}`,
        hi: `${V.isGroup() ? 'पूरे ग्रुप में' : V.school().short + ' में'} अभिभावकों के ${nHi(open.length)} सवाल खुले हैं — ${nHi(high.length)} ज़रूरी, ${nHi(br.length)} की समय-सीमा निकल चुकी है और ${nHi(un.length)} किसी को सौंपे नहीं गए।`,
        list: V.sortBy(open, (q) => (q.urgency === 'High' ? 0 : 1) * 1e13 + q.at).slice(0, 5).map((q) => ({ title: `${q.parent} · ${q.category}`, sub: `${q.text.slice(0, 70)}${q.text.length > 70 ? '…' : ''}`, icon: 'message', tone: q.urgency === 'High' ? 'bad' : 'warn' })),
        actions: [{ label: 'Open inbox', icon: 'inbox', go: 'communication/inbox' }, un.length ? { label: `Route ${un.length} & acknowledge`, icon: 'workflow', run: () => { un.forEach((q) => assignTo(q, ownerFor(q.category, V.db.get('students', q.studentId) || { schoolId: q.schoolId }))); V.log(`AI routed ${un.length} parent queries from the assistant`, { module: MOD }); V.toast(`${un.length} queries routed to owners`, { tone: 'good' }); if (V.router.current && V.router.current.id === MOD) V.refresh(); } } : null].filter(Boolean) };
    } });
  V.ai.intent({ id: 'communication-circular', priority: 73,
    match: (t) => (/\bcirculars?\b|\bnotice to (all )?parents\b/.test(t) ? {} : null),
    run: (_, t, raw) => {
      if (/\b(new|create|issue|draft|write|publish|make|banao)\b/.test(t)) {
        const m = String(raw || t).match(/\b(?:about|on|regarding|titled|for)\s+(.+)$/i); const title = m ? m[1].replace(/[.?!]+$/, '').trim() : '';
        setTimeout(() => newCircular(title ? { title: title.charAt(0).toUpperCase() + title.slice(1) } : {}), 60);
        return { text: `Opening a new circular${title ? ` — “${title}”` : ''}. It gets the next number automatically; AI can draft the body.`, hi: `नया सर्कुलर खोल रही हूँ${title ? ` — “${title}”` : ''}। नंबर अपने-आप लगेगा, और AI इसका मसौदा लिख सकता है।` };
      }
      const list = V.db.scope('circulars', (c) => c.needAck); const wait = sum(list, (c) => c.total - c.ack);
      const low = V.sortBy(list.filter((c) => c.ack < c.total && V.daysBetween(V.parseISO(c.date), V.today) >= 2), (c) => c.ack / c.total)[0];
      return { text: `**${list.length} circulars** need acknowledgement; **${V.fmt.num(wait)} families** haven't acknowledged yet.${low ? ` Lowest: ${low.title} (${low.no}) at **${pct(low.ack, low.total)}%**.` : ''}`,
        hi: `${nHi(list.length)} सर्कुलर पर पावती चाहिए; ${nHi(wait)} परिवारों ने अभी तक पावती नहीं दी है।${low ? ` सबसे कम: ${low.title} — ${pct(low.ack, low.total)}%।` : ''}`,
        list: V.sortBy(list.filter((c) => V.daysBetween(V.parseISO(c.date), V.today) >= 2), (c) => c.ack / c.total).slice(0, 5).map((c) => ({ title: c.title, sub: `${c.no} · ${pct(c.ack, c.total)}% acknowledged`, icon: 'file', tone: c.ack / c.total < 0.7 ? 'warn' : 'good' })),
        actions: [{ label: 'Open circulars', icon: 'file', go: 'communication/circulars' }, low ? { label: `Remind ${V.fmt.num(low.total - low.ack)} on “${low.title.slice(0, 24)}${low.title.length > 24 ? '…' : ''}”`, icon: 'bell', run: () => { const n = remindCircular(low); V.toast(`Reminder sent to **${V.fmt.num(n)}** families`, { tone: 'good' }); if (V.router.current && V.router.current.id === MOD) V.refresh(); } } : null].filter(Boolean) };
    } });

  /* ---------------------------------------------------------- live events */
  (V.live = V.live || []).push(() => {
    if (!V.db.has('inbox') || Math.random() < 0.45) return null;
    const pool = V.isGroup() ? V.schools() : [V.school()]; const sc = pool[Math.floor(Math.random() * pool.length)];
    const kids = activeStudents([sc.id]); if (!kids.length) return null;
    const r = V.seeded(Date.now() % 1e9); const s = r.pick(kids); const q = r.pick(Q);
    const text = q[3].replace(/\{first\}/g, s.first).replace(/\{area\}/g, r.pick(sc.areas));
    const tr = triage(text);
    const rec = V.db.add('inbox', { schoolId: sc.id, studentId: s.id, student: s.name, cls: V.fmt.cls(s.grade, s.section), parent: r.chance(0.5) ? s.mother : s.father, phone: s.phone, channel: r.weighted([['WhatsApp', 60], ['App', 30], ['Email', 10]]), text, lang: q[4], at: Date.now(), category: q[0], urgency: q[1], sentiment: q[2], conf: tr.conf || r.int(80, 96), status: 'Open', assignee: null, reply: null });
    return { title: `Parent query · ${rec.category}`, text: `${rec.parent} (${rec.cls}) · ${rec.urgency} urgency · “${text.slice(0, 64)}${text.length > 64 ? '…' : ''}”`, tone: rec.urgency === 'High' ? 'warn' : 'info', icon: 'message', schoolId: sc.id, href: 'communication/inbox' };
  });

  /* ------------------------------------------------------------- register */
  V.register({
    id: MOD, title: 'Communication', group: 'engage', order: 1, icon: 'megaphone',
    aliases: ['communication', 'messages', 'messaging', 'broadcast', 'whatsapp', 'sms', 'circular', 'circulars', 'notices', 'parent inbox', 'parent queries', 'emergency alert', 'sandesh', 'suchna'],
    badge: () => { if (!V.db.has('inbox')) return null; const n = V.db.scope('inbox', (q) => q.status !== 'Resolved').length; return n || null; },
    seed() {
      if (!V.db.has('messages') || !V.db.get('messages', 'msg-grp-1')) seedMessages();
      if (!V.db.has('inbox')) seedInbox();
      if (!V.db.has('circulars')) seedCirculars();
    },
    render,
    search(q) {
      const s = String(q || '').toLowerCase().trim(); if (s.length < 3) return [];
      const c = V.db.scope('circulars', (x) => x.title.toLowerCase().includes(s) || x.no.toLowerCase().includes(s)).slice(0, 3).map((x) => ({ title: x.title, sub: `Circular ${x.no} · ${pct(x.ack, x.total)}% acknowledged`, icon: 'file', run: () => { V.go('communication/circulars'); setTimeout(() => previewCircular(x.id), 150); } }));
      const m = V.db.scope('messages', (x) => x.title.toLowerCase().includes(s)).slice(0, 3).map((x) => ({ title: x.title, sub: `Message · ${x.audience.label} · ${V.fmt.date(x.at, 'short')}`, icon: 'send', run: () => { V.go('communication/compose'); setTimeout(() => openMessage(x.id), 150); } }));
      const iq = V.db.scope('inbox', (x) => x.parent.toLowerCase().includes(s) || x.student.toLowerCase().includes(s)).slice(0, 3).map((x) => ({ title: `${x.parent} · ${x.category}`, sub: `Parent query · ${x.status} · ${x.cls}`, icon: 'message', run: () => { inboxSel = x.id; inboxFilter = x.status === 'Resolved' ? 'Resolved' : 'All'; V.go('communication/inbox'); } }));
      return c.concat(m, iq);
    },
    quick: [
      { label: 'Message parents', icon: 'send', run: () => V.go('communication/compose') },
      { label: 'Emergency alert', icon: 'siren', run: () => V.go('communication/emergency') },
      { label: 'New circular', icon: 'file', run: () => newCircular() },
      { label: 'Parent inbox', icon: 'inbox', run: () => V.go('communication/inbox') },
    ],
  });

  V.css('communication', `
.cm-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 7px 0; }
.cm-row > .wrap, .cm-emg-m .wrap { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; min-width: 0; }
.cm-l { width: 86px; flex: none; font-size: 12px; font-weight: 560; color: var(--ink-3); align-self: flex-start; line-height: 30px; }
.cm-ci { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
.cm-ci svg { opacity: .7; }
.cm-row .chip { height: 30px; padding: 0 11px; }
.cm-row .chip svg { opacity: .8; }
.cm-tg { cursor: pointer; font-size: 12.5px; color: var(--ink-2); margin-right: 10px; }
.cm-count { display: flex; align-items: flex-end; gap: 14px; margin-top: 12px; padding-top: 14px; border-top: 1px solid var(--line); }
.cm-count .big-num { font-size: 44px; font-weight: 300; }
.cm-count b { display: block; font-weight: 600; font-size: 14px; }
.cm-count small { display: block; color: var(--ink-3); font-size: 12px; margin-top: 2px; }
.cm-ai { display: flex; align-items: center; gap: 8px; background: var(--panel-2); border-radius: 14px; padding: 6px 6px 6px 12px; }
.cm-ai .inp { flex: 1; min-width: 0; background: transparent; box-shadow: none; border: 0; padding-left: 4px; }
.cm-ai .inp:focus { box-shadow: none; }
.cm-ai .seg { background: var(--panel); }
@media (max-width: 760px) { .cm-ai { flex-wrap: wrap; padding: 8px; } .cm-ai .inp { flex-basis: 100%; } }
.cm-meta { font-size: 12px; color: var(--ink-3); white-space: nowrap; }
.cm-meta b { color: var(--ink); font-weight: 600; }
.cm-ed { min-height: 92px; max-height: 260px; overflow: auto; padding: 12px 14px; border-radius: 12px; background: var(--panel-2); font-size: 13.5px; line-height: 1.55; white-space: pre-wrap; outline: none; transition: box-shadow .15s; }
.cm-ed:focus { box-shadow: 0 0 0 2px var(--brand-soft), inset 0 0 0 1px var(--brand); }
.cm-ed:empty::before { content: attr(data-ph); color: var(--ink-4); }
.cm-ed[lang="hi"] { font-size: 14px; line-height: 1.7; }
.cm-phone { background: var(--panel-2); border-radius: 18px; padding: 12px; }
.cm-wa-h { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 1px solid var(--line); }
.cm-wa-h b { display: block; font-size: 13px; font-weight: 600; }
.cm-wa-h small { display: block; font-size: 11px; color: var(--good); }
.cm-bub { position: relative; background: var(--panel); border-radius: 4px 14px 14px 14px; padding: 10px 12px 20px; font-size: 13px; line-height: 1.5; max-width: 94%; box-shadow: 0 1px 2px rgba(0,0,0,.06); max-height: 340px; overflow: auto; }
.cm-bub time { position: absolute; right: 10px; bottom: 5px; font-size: 10.5px; color: var(--ink-3); }
.cm-cost td { padding: 7px 4px; font-size: 12.5px; }
.cm-send { width: 100%; justify-content: center; height: 44px; font-size: 14px; }
.cm-chs { display: inline-flex; gap: 6px; color: var(--ink-3); }
.cm-sending .badge { animation: cmPulse 1.2s ease-in-out infinite; }
@keyframes cmPulse { 50% { opacity: .45; } }
.cm-funnels { display: grid; gap: 18px; }
.cm-fn > b { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.cm-fn .hb { grid-template-columns: 130px 1fr 64px; }
.cm-text { background: var(--panel-2); border-radius: 12px; padding: 12px 14px; font-size: 13px; line-height: 1.55; margin-bottom: 14px; }
.cm-link { font-size: 12px; font-weight: 560; color: var(--brand-ink); margin-left: 8px; display: inline-flex; align-items: center; gap: 4px; }
.cm-link:hover { text-decoration: underline; }
.cm-late { color: var(--bad) !important; font-weight: 560; }
.cm-nw { white-space: nowrap; }
.cm-doc-h { display: flex; justify-content: space-between; gap: 16px; padding-bottom: 14px; margin-bottom: 16px; border-bottom: 2px solid #111; }
.cm-doc-h b { display: block; font-size: 16px; font-weight: 680; }
.cm-doc-h small { display: block; color: #555; font-size: 12px; margin-top: 2px; }
.cm-doc-h .r { text-align: right; }
.cm-doc h3 { margin-bottom: 14px; }
.cm-doc p { line-height: 1.6; margin: 0 0 10px; }
.cm-inbox { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 16px; align-items: start; }
.cm-ilist .list { max-height: 640px; overflow: auto; }
.cm-ilist .li { padding: 11px 16px; }
.cm-ilist .li.cm-on { background: var(--panel-2); box-shadow: inset 3px 0 0 var(--brand); }
.cm-im { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex: none; }
.cm-im small { font-size: 11.5px; color: var(--ink-3); white-space: nowrap; }
.cm-qbub, .cm-rbub { position: relative; border-radius: 4px 16px 16px 16px; padding: 12px 14px 24px; font-size: 13.5px; line-height: 1.55; background: var(--panel-2); max-width: 92%; }
.cm-rbub { margin-left: auto; border-radius: 16px 4px 16px 16px; background: var(--good-soft); }
.cm-qbub time, .cm-rbub time { position: absolute; right: 12px; bottom: 6px; font-size: 11px; color: var(--ink-3); }
.cm-tri { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; }
.cm-emg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.cm-et { text-align: left; background: var(--panel); border-radius: var(--r-lg); padding: 18px 18px 14px; display: flex; flex-direction: column; gap: 4px; transition: transform .15s, box-shadow .15s; min-height: 150px; }
.cm-et:hover { transform: translateY(-2px); box-shadow: var(--shadow-2); }
.cm-et b { font-size: 16px; font-weight: 640; letter-spacing: -.01em; margin-top: 10px; }
.cm-et small { color: var(--ink-3); font-size: 12.5px; }
.cm-et-i { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--bad-soft); color: var(--bad); }
.cm-et-f { margin-top: auto; padding-top: 12px; display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--ink-3); }
.cm-et-f em { font-style: normal; font-weight: 600; color: var(--bad); }
.cm-et.staged { box-shadow: inset 0 0 0 2px var(--bad); }
.cm-et.off { opacity: .5; }
.cm-emg-m .txt { min-height: 116px; line-height: 1.5; }
.cm-emg-m > .cm-tri { margin-bottom: 8px; }
.cm-row:has(> .sel) > .cm-l, .cm-row:has(> .inp) > .cm-l { line-height: 40px; }
.modal:has(.cm-emg-m) .m-h { align-items: center; gap: 14px; }
.modal:has(.cm-emg-m) .m-f .btn-danger, .modal:has(.cm-track) .m-f .btn-danger { background: var(--bad); color: #fff; }
.modal:has(.cm-emg-m) .m-f .btn-danger:hover { filter: brightness(1.06); }
.cm-reach { margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: var(--bad-soft); color: var(--ink); font-size: 13px; }
.cm-reach b { font-weight: 650; }
.cm-track { padding: 6px 2px; }
.cm-trk .hb { grid-template-columns: 170px 1fr 110px; }
.cm-trk .hb .tr i { transition: width .45s var(--ease-out); }
.cm-aidraft { margin-left: 8px; }
.cm-dn .donut-wrap { flex-direction: column; align-items: stretch; gap: 16px; }
.cm-dn .donut-wrap > svg { align-self: center; }
@media (max-width: 1180px) { .cm-inbox { grid-template-columns: 1fr; } .cm-emg { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) { .cm-emg { grid-template-columns: 1fr; } .cm-l { width: 100%; } }
`);
})();

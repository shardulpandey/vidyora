/* Feedback & voice — parent NPS and satisfaction by theme, AI comment clusters and "what to fix first";
   survey builder with AI-suggested questions; grievance desk with an escalation ladder and SLA clock;
   anonymous student voice with a suggestion box; staff engagement (eNPS).
   Exposes V.npsOf(schoolId|null) → {nps, pro, pas, det, n, prev, trend} and V.grievancesOpen(). */
(function () {
  'use strict';
  const V = window.V;
  /** Demo clock: V.today with the current time of day, so new records agree with seeded data and V.fmt.rel. */
  const nowMs = () => V.nowAt().getTime();
  const M = 'feedback';
  const B = (l, o) => V.ui.btn(l, o);
  const S = (id) => V.schoolOf(id);
  const short = (id) => (S(id) ? S(id).short : 'All campuses');
  const sids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const inScope = (r) => V.isGroup() || r.schoolId == null || r.schoolId === V.state.ui.school;
  const act = (ids) => { const set = new Set(ids); return V.db.all('students').filter((s) => s.status === 'Active' && set.has(s.schoolId)); };
  const staffIn = (ids) => { const set = new Set(ids); return V.db.all('staff').filter((s) => set.has(s.schoolId)); };
  const pc = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
  const nowT = () => V.nowAt().getTime();
  const chairman = () => (V.roles.find((r) => r.id === 'chairman') || { name: 'Chairman' }).name;
  if (!V.icons.flag) V.icons.flag = '<path d="M4 22V4M4 4h12l-2 4 2 4H4"/>';

  /* ------------------------------------------------------ campus profiles */
  const THEMES = [['academics', 'Academics'], ['teachers', 'Teachers'], ['transport', 'Transport'], ['food', 'Food'], ['safety', 'Safety'], ['communication', 'Communication'], ['value', 'Value for fees']];
  const TL = Object.fromEntries(THEMES);
  /** How strongly each theme moves a family's NPS answer (driver analysis on last term's responses). */
  const IMPORT = { communication: 0.82, teachers: 0.78, academics: 0.74, safety: 0.7, value: 0.66, transport: 0.55, food: 0.4 };
  const REACH = { transport: 0.62, food: 0.7 };
  const OWNER = { transport: 'Transport manager', food: 'Admin officer (canteen)', communication: 'Vice Principal', teachers: 'Principal', academics: 'Academic coordinator', safety: 'Safety & security lead', value: 'Finance head' };
  const FIX = { transport: 'Re-time the two slowest evening routes and turn on 10-minute delay alerts in the parent app', food: 'Rotate a 4-week menu with the canteen vendor and publish it on the app every Friday', communication: 'One weekly digest instead of ad-hoc WhatsApp messages; circulars at least 5 days ahead, in English and Hindi', teachers: 'Freeze class-teacher changes mid-term and introduce a 48-hour diary-reply standard', academics: 'Cap homework at 60 minutes for Classes 6–8 and publish a test calendar a month ahead', safety: 'Stagger dispersal by wing and add two marshals at the main gate from 1:20 pm', value: 'Send every family a one-page note on where this year’s fee increase is going' };
  const PROF = {
    dwk: { nps: [38, 40, 37, 41, 43, 44], rate: 0.66, th: { academics: 4.3, teachers: 4.2, transport: 3.3, food: 3.8, safety: 4.4, communication: 4.0, value: 3.9 }, pv: { transport: 3.6 }, enps: [14, 18], dr: { workload: 3.1, growth: 3.9, leadership: 3.8, recognition: 3.4, pay: 3.3, wellbeing: 3.6, tools: 3.5 } },
    ggn: { nps: [36, 39, 42, 40, 42, 41], rate: 0.61, th: { academics: 4.2, teachers: 4.1, transport: 3.9, food: 3.9, safety: 4.3, communication: 3.6, value: 3.3 }, pv: { value: 3.7 }, enps: [15, 12], dr: { workload: 3.0, growth: 3.6, leadership: 3.6, recognition: 3.3, pay: 3.2, wellbeing: 3.5, tools: 3.7 } },
    nda: { nps: [45, 47, 50, 49, 51, 52], rate: 0.72, th: { academics: 4.4, teachers: 4.4, transport: 4.0, food: 3.6, safety: 4.5, communication: 4.2, value: 4.0 }, pv: { food: 3.3 }, enps: [27, 31], dr: { workload: 3.4, growth: 4.1, leadership: 4.2, recognition: 3.9, pay: 3.4, wellbeing: 3.9, tools: 3.8 } },
    ddn: { nps: [49, 46, 44, 47, 46, 47], rate: 0.69, th: { academics: 4.2, teachers: 4.3, transport: 4.1, food: 3.9, safety: 4.6, communication: 3.5, value: 3.8 }, pv: { communication: 3.7 }, enps: [22, 24], dr: { workload: 2.9, growth: 3.8, leadership: 3.9, recognition: 3.6, pay: 3.5, wellbeing: 3.2, tools: 3.6 } },
    lko: { nps: [39, 37, 35, 33, 30, 31], rate: 0.58, th: { academics: 4.0, teachers: 3.5, transport: 3.6, food: 4.0, safety: 4.2, communication: 3.3, value: 3.7 }, pv: { teachers: 3.9 }, enps: [11, 4], dr: { workload: 3.2, growth: 3.4, leadership: 3.0, recognition: 3.0, pay: 3.1, wellbeing: 3.4, tools: 3.3 } },
  };
  function prof(id) {
    if (PROF[id]) return PROF[id];
    const r = V.seeded(V.hash('fbp|' + id)); const b = r.int(32, 48);
    return (PROF[id] = { nps: [0, 1, 2, 3, 4, 5].map((i) => b + r.int(-3, 3) + i), rate: 0.64, th: Object.fromEntries(THEMES.map(([k]) => [k, +r.float(3.4, 4.4).toFixed(1)])), pv: {}, enps: [r.int(5, 25), r.int(5, 25)], dr: { workload: 3.2, growth: 3.7, leadership: 3.6, recognition: 3.4, pay: 3.3, wellbeing: 3.5, tools: 3.5 } });
  }
  const prevTheme = (id, k) => { const p = prof(id); if (p.pv[k] != null) return p.pv[k]; const r = V.seeded(V.hash(`fbpv|${id}|${k}`)); return +(p.th[k] + r.float(-0.15, 0.15)).toFixed(1); };
  const MONTHS6 = () => [5, 4, 3, 2, 1, 0].map((b) => V.MONTHS[(V.today.getMonth() - b + 12) % 12]);
  let famMemo = null;
  const fam = (id) => { if (!famMemo) { famMemo = {}; V.db.all('students').filter((s) => s.status === 'Active').forEach((s) => { famMemo[s.schoolId] = (famMemo[s.schoolId] || 0) + 1; }); Object.keys(famMemo).forEach((k) => { famMemo[k] = Math.round(famMemo[k] * 0.86); }); } return famMemo[id] || 0; };
  const mix = (nps) => { const det = 0.12 + (60 - nps) / 300; const pro = (nps / 100) + det; return { pro, det, pas: Math.max(0, 1 - pro - det) }; };

  function npsOf(id) {
    if (!id || id === 'all') {
      const xs = V.schools().map((s) => npsOf(s.id)); const n = V.sum(xs, (x) => x.n) || 1; const w = (f) => V.sum(xs, (x) => x[f] * x.n) / n;
      return { nps: Math.round(w('nps')), pro: w('pro'), pas: w('pas'), det: w('det'), n, prev: Math.round(w('prev')), trend: MONTHS6().map((m, i) => ({ m, v: Math.round(V.sum(xs, (x) => x.trend[i].v * x.n) / n) })) };
    }
    const p = prof(id); const nps = p.nps[5]; const n = Math.round(fam(id) * p.rate);
    return Object.assign({ nps, n, prev: p.nps[4], trend: MONTHS6().map((m, i) => ({ m, v: p.nps[i] })) }, mix(nps));
  }
  V.npsOf = npsOf;
  /** Themes behind negative parent comments for the given campuses, most frequent first → [{ key, label, n, share }]. */
  V.detractorThemes = (ids) => {
    const set = new Set(ids); const neg = V.db.all('fbComments').filter((c) => c.role === 'Parent' && set.has(c.schoolId) && !POS.has(c.text));
    return V.sortBy(THEMES.map(([key, label]) => { const n = neg.filter((c) => c.theme === key).length; return { key, label, n, share: neg.length ? n / neg.length : 0 }; }).filter((x) => x.n), (x) => x.n, -1);
  };
  const themeOf = (id, k) => prof(id).th[k];
  const themeScope = (k, ids) => { const w = ids.map((id) => fam(id) || 1); return V.sum(ids.map((id, i) => themeOf(id, k) * w[i])) / V.sum(w); };
  const themePrev = (k, ids) => { const w = ids.map((id) => fam(id) || 1); return V.sum(ids.map((id, i) => prevTheme(id, k) * w[i])) / V.sum(w); };

  /** Ranked list of what to fix first: gap to 4.4/5 × NPS importance × share of families it touches. */
  function fixFirst(ids) {
    const out = [];
    ids.forEach((id) => THEMES.forEach(([k, l]) => { const sc = themeOf(id, k); const gap = Math.max(0, 4.4 - sc); if (!gap) return; out.push({ id, k, l, sc, d: sc - prevTheme(id, k), imp: gap * IMPORT[k] * (REACH[k] || 1) * (ids.length > 1 ? Math.sqrt(fam(id) || 1) / 25 : 1), lift: Math.max(1, Math.round(gap * IMPORT[k] * (REACH[k] || 1) * 9)) }); }));
    return V.sortBy(out, (x) => x.imp, -1);
  }

  /* -------------------------------------------------------------- comments */
  const TPL = {
    academics: { neg: ['Too much homework in Class 7 — my son is up till 10 pm most nights.', 'Weekly tests feel rushed; there is little time to revise before them.', 'Remedial maths classes were promised in July but have not started.', 'Projects ke liye har hafte market se cheezein khareedni padti hain.'], pos: ['The science club and olympiad coaching have made my daughter love the subject.', 'Board preparation is well planned — mock papers came back with clear feedback.', 'The reading programme in primary is excellent; she finishes a book a week now.'] },
    teachers: { neg: ['Our class teacher changed twice this term and the children are unsettled.', 'Some teachers do not reply to diary notes for days.', 'The English teacher has been on leave for weeks; substitute periods are mostly free.', 'Teacher badalne se bachche ka interest kam ho gaya hai.'], pos: ['The class teacher calls personally when something is off — we feel heard.', 'Teachers are approachable at PTMs and give specific advice.', 'Ma’am noticed my son was struggling and arranged extra help without us asking.'] },
    transport: { neg: ['The evening bus reaches 35–40 minutes late most days this month.', 'Our bus stop was moved without any notice to parents.', 'No attendant on the afternoon trip twice last week.', 'Bus roz late aati hai, bachcha paanch baje ke baad ghar pahunchta hai.'], pos: ['Live bus tracking on the app is a big relief.', 'The driver and attendant are courteous and careful with the little ones.'] },
    food: { neg: ['Canteen food is oily and the menu repeats every week.', 'Portions run out for senior classes in the second break.', 'Khana thanda milta hai aur menu mein variety nahi hai.'], pos: ['The new millet menu is a welcome change — my child actually eats lunch now.', 'Fruit days and the no-junk-food policy are appreciated.'] },
    safety: { neg: ['The gate gets very crowded at dispersal; younger children get pushed around.', 'Visitors seem to walk in without much checking on PTM days.', 'Chhutti ke time gate par bahut bheed hoti hai.'], pos: ['We feel the children are safe — ID cards, CCTV and pick-up passes are well enforced.', 'The infirmary called us within minutes when my daughter fell ill.'] },
    communication: { neg: ['Circulars come the night before — very hard for working parents to plan.', 'Too many WhatsApp messages from different staff; the important ones get lost.', 'The PTM date was shared only a day before.', 'Circular sirf English mein aata hai, Hindi mein bhi bhejiye.'], pos: ['Parent app updates are timely and clear.', 'The weekly class newsletter is lovely — we know what is being taught.'] },
    value: { neg: ['Fees went up 10% with no explanation of what changed.', 'Too many extra charges — activity, annual day, trips — on top of tuition.', 'Fees badh gayi par facilities wahi hain.'], pos: ['Good value compared to other schools nearby, given the facilities.', 'The instalment option and online payment made it easier for us.'] },
  };
  const STAFF_TPL = {
    workload: { neg: ['Too many registers and portal entries on top of teaching.', 'Substitution periods eat into almost every free period.'], pos: ['The new substitution rota is fairer than last year.'] },
    growth: { neg: ['CPD sessions are scheduled on Saturdays with no comp-off.'], pos: ['The CPD workshops this year were genuinely useful in class.'] },
    leadership: { neg: ['Decisions change without explanation; we hear about them on WhatsApp.'], pos: ['Leadership is accessible and fair about leave.'] },
    recognition: { neg: ['Appreciation is rare; only problems get noticed.'], pos: ['The monthly shout-out in the staff meeting means a lot.'] },
    pay: { neg: ['Increments were lower than what was discussed at appraisal.'], pos: ['Salaries always come on time — that matters.'] },
    wellbeing: { neg: ['Boarding duty plus full teaching load is exhausting.', 'No quiet space to sit and plan.'], pos: ['The counsellor’s sessions for staff were a thoughtful touch.'] },
    tools: { neg: ['The marks portal logs out every few minutes.'], pos: ['Vidyora’s auto-attendance saves me ten minutes every morning.'] },
  };
  const HEAD = {
    transport: { neg: 'Late evening buses and unannounced changes', pos: 'Bus tracking and crew appreciated' }, food: { neg: 'Canteen food oily and repetitive', pos: 'Healthier menu noticed' },
    communication: { neg: 'Last-minute circulars and message overload', pos: 'Parent app updates are timely' }, teachers: { neg: 'Teacher changes and slow diary replies', pos: 'Teachers are approachable' },
    academics: { neg: 'Homework load and rushed tests', pos: 'Strong clubs, reading and board preparation' }, safety: { neg: 'Crowding and checks at the gate', pos: 'Children feel safe' },
    value: { neg: 'Fee increase and extra charges not explained', pos: 'Good value for the fees' },
  };
  const POS = new Set([...Object.values(TPL), ...Object.values(STAFF_TPL)].flatMap((x) => x.pos));
  const pol = (c) => (POS.has(c.text) ? 'pos' : 'neg');
  const DRIVERS = [['workload', 'Workload'], ['growth', 'Growth & CPD'], ['leadership', 'Leadership'], ['recognition', 'Recognition'], ['pay', 'Pay & benefits'], ['wellbeing', 'Wellbeing'], ['tools', 'Tools & admin']];
  const DL = Object.fromEntries(DRIVERS);

  /* ------------------------------------------------------------ grievances */
  const LEVELS = [['Class teacher', 48], ['Coordinator', 72], ['Principal', 120], ['Management', 168]];
  const CATS = ['Transport', 'Fees', 'Academics', 'Food', 'Facilities', 'Staff behaviour', 'Communication', 'Bullying', 'Safety'];
  const GT = [
    ['Transport', 'High', 'Evening bus late all week', 'Route {route} reached our stop 35–40 minutes late on four days this week. The children are tired and hungry by the time they get home.'],
    ['Transport', 'Medium', 'Pick-up point moved without notice', 'The morning pick-up point for Route {route} was shifted two lanes away without informing parents.'],
    ['Transport', 'High', 'No attendant on the afternoon trip', 'There was no lady attendant on the afternoon trip of Route {route} on Tuesday and Thursday.'],
    ['Fees', 'Medium', 'Late fee charged despite on-time payment', 'Paid the Q3 instalment by UPI on the due date, but the portal shows a late fee of ₹500.'],
    ['Fees', 'Low', 'Sibling concession missing', 'The sibling concession was not applied in the Q3 invoice for my younger child.'],
    ['Fees', 'Low', 'Fee receipt not received', 'The UPI payment went through but no receipt has come on the app or by e-mail.'],
    ['Academics', 'Medium', 'Periodic test marks not shared', 'The Science periodic test was three weeks ago; marks and answer sheets are still not shared with {cls}.'],
    ['Academics', 'Medium', 'Homework load too heavy', 'Homework in {cls} takes over three hours most evenings, plus project work every weekend.'],
    ['Academics', 'Low', 'Remedial maths classes not started', 'Remedial maths classes were announced in July but have not started for {cls}.'],
    ['Food', 'Medium', 'Canteen food too oily', 'My child has had an upset stomach twice after canteen lunch; the food is very oily.'],
    ['Food', 'Low', 'No Jain meal option on Tuesdays', 'The Jain meal option is missing from the Tuesday menu.'],
    ['Facilities', 'Medium', 'Washrooms not cleaned through the day', 'The second-floor washrooms are not cleaned after the first break; children avoid using them.'],
    ['Facilities', 'Low', 'Water cooler not working', 'The water cooler near {cls} has not worked for a week.'],
    ['Staff behaviour', 'High', 'Teacher spoke harshly to my child', 'My daughter says a teacher shouted at her in front of the class over a missing notebook. She is now anxious about going to school.'],
    ['Staff behaviour', 'Low', 'Front office not answering calls', 'Calls to the front office go unanswered or are transferred repeatedly.'],
    ['Communication', 'Medium', 'PTM date shared a day before', 'The PTM date was shared only a day before; both of us work and could not attend.'],
    ['Communication', 'Low', 'Circulars only in English', 'Please send circulars in Hindi as well — grandparents handle school matters for us.'],
    ['Bullying', 'High', 'Child teased repeatedly by classmates', 'My son is being teased and his things hidden by a group of classmates for two weeks.'],
    ['Safety', 'High', 'Child-safety concern (restricted)', 'Details are restricted to the POCSO committee.'],
    ['Facilities', 'Low', 'Noisy classroom fan', 'The ceiling fan in {cls} makes a loud noise and distracts the children.'],
  ];
  const RES = {
    Transport: 'Pull GPS logs for the route for the last 10 days, confirm the late trips, and agree a revised evening departure with the transport manager. Share the new timing with all parents on the route and turn on delay alerts.',
    Fees: 'Check the payment gateway settlement for the date; if paid on time, reverse the late fee and re-issue the receipt. Apply any missing concession in the next invoice and confirm in writing.',
    Academics: 'Ask the subject teacher for a date by which marks will be shared, and have the coordinator review homework time for the section with the class teacher this week.',
    Food: 'Share the complaint with the canteen vendor, inspect the kitchen this week and adjust the menu. Ask the infirmary whether other students reported similar symptoms.',
    Facilities: 'Raise a facilities ticket with a 48-hour fix target and add the location to the housekeeping checklist for each break.',
    'Staff behaviour': 'Coordinator to meet the teacher and hear both sides within two days; offer the parent a meeting with the principal. Record the outcome; repeat incidents go to the principal.',
    Communication: 'Acknowledge the miss, confirm the next date at least five days ahead, and switch the parent to bilingual circulars in the app.',
    Bullying: 'Refer to the anti-bullying committee today. Counsellor to meet the child separately; class teacher to watch the group closely. Meet both sets of parents separately within the week.',
    Safety: 'Restricted. Handled by the POCSO committee under the school’s child-protection policy; only the committee sees details. Statutory reporting timelines apply.',
  };
  const REPLY = {
    en: {
      Transport: 'Dear {parent}, thank you for flagging the delays on Route {route}. We have checked the bus GPS logs and confirmed the late arrivals. From Monday the evening trip will leave 10 minutes earlier, and you will get an app alert if the bus is running more than 10 minutes late. Ticket {no} stays open until you confirm the timing has improved. — {owner}',
      Fees: 'Dear {parent}, we have checked your payment against the bank settlement and it was received on time. The late fee has been reversed and a fresh receipt is on its way to the app. Sorry for the trouble. Ticket {no}. — {owner}',
      Academics: 'Dear {parent}, thank you for raising this. {student}’s class teacher and the coordinator are reviewing it this week, and we will share an update by Friday. Ticket {no}. — {owner}',
      Food: 'Dear {parent}, we are sorry {student} was unwell. We have shared your feedback with the canteen vendor and are inspecting the kitchen this week. We will update you on the changes. Ticket {no}. — {owner}',
      Facilities: 'Dear {parent}, thank you for letting us know. A maintenance request has been raised with a 48-hour target, and we will confirm once it is fixed. Ticket {no}. — {owner}',
      'Staff behaviour': 'Dear {parent}, thank you for telling us — we take this seriously. The coordinator will speak with the teacher, and we would like to meet you this week at a time that suits you. Ticket {no}. — {owner}',
      Communication: 'Dear {parent}, you are right — the notice was too short. Future circulars will reach you at least five days ahead, in English and Hindi. Ticket {no}. — {owner}',
      Bullying: 'Dear {parent}, thank you for trusting us with this. Our anti-bullying committee has been informed and the school counsellor will meet {student} tomorrow. We would like to meet you this week. Ticket {no}. — {owner}',
      Safety: 'Dear {parent}, your concern has been received by the school’s child-protection committee, who will contact you directly today. Ticket {no}. — {owner}',
    },
    hi: {
      Transport: 'आदरणीय {parent}, रूट {route} की देरी बताने के लिए धन्यवाद। हमने बस के GPS रिकॉर्ड जाँचे हैं और देरी सही पाई गई। सोमवार से शाम की बस 10 मिनट पहले निकलेगी, और 10 मिनट से अधिक देरी पर ऐप पर सूचना मिलेगी। टिकट {no}। — {owner}',
      Fees: 'आदरणीय {parent}, आपका भुगतान समय पर प्राप्त हुआ था। विलंब शुल्क हटा दिया गया है और नई रसीद ऐप पर भेजी जा रही है। असुविधा के लिए खेद है। टिकट {no}। — {owner}',
      Academics: 'आदरणीय {parent}, यह बताने के लिए धन्यवाद। {student} के कक्षा शिक्षक और समन्वयक इस सप्ताह इसकी समीक्षा कर रहे हैं; शुक्रवार तक आपको जानकारी देंगे। टिकट {no}। — {owner}',
      Food: 'आदरणीय {parent}, {student} की तबीयत खराब होने का हमें खेद है। कैंटीन को आपकी बात बता दी गई है और इस सप्ताह रसोई का निरीक्षण होगा। टिकट {no}। — {owner}',
      Facilities: 'आदरणीय {parent}, बताने के लिए धन्यवाद। मरम्मत का अनुरोध 48 घंटे के लक्ष्य के साथ दर्ज कर दिया गया है। टिकट {no}। — {owner}',
      'Staff behaviour': 'आदरणीय {parent}, बताने के लिए धन्यवाद — हम इसे गंभीरता से ले रहे हैं। समन्वयक शिक्षक से बात करेंगे, और हम इस सप्ताह आपसे मिलना चाहेंगे। टिकट {no}। — {owner}',
      Communication: 'आदरणीय {parent}, आप सही हैं — सूचना देर से मिली। आगे से परिपत्र कम से कम पाँच दिन पहले, हिंदी और अंग्रेज़ी दोनों में मिलेंगे। टिकट {no}। — {owner}',
      Bullying: 'आदरणीय {parent}, हम पर भरोसा करने के लिए धन्यवाद। एंटी-बुलिंग समिति को सूचित कर दिया गया है और काउंसलर कल {student} से मिलेंगी। टिकट {no}। — {owner}',
      Safety: 'आदरणीय {parent}, आपकी चिंता विद्यालय की बाल-सुरक्षा समिति तक पहुँच गई है, जो आज ही आपसे सीधे संपर्क करेगी। टिकट {no}। — {owner}',
    },
  };
  const ACTIVE = (g) => g.status === 'Open' || g.status === 'In progress';
  const slaLeft = (g) => (g.levelAt + LEVELS[g.level][1] * 3600e3 - nowT()) / 3600e3;
  const fmtH = (h) => (h >= 48 ? `${Math.round(h / 24)}d` : `${Math.max(1, Math.round(h))}h`);
  const canSeeSensitive = () => ['chairman', 'principal'].includes(V.role().id);
  function ownerFor(sid, level, studentId) {
    if (level === 0) { const s = V.db.get('students', studentId); const ct = s && V.kv('classTeachers', {})[`${sid}|${s.grade}|${s.section}`]; const t = ct && V.db.get('staff', ct); return t ? t.name : 'Class teacher'; }
    if (level === 1) { const s = V.db.get('students', studentId); const gi = s ? V.gradeIndex(s.grade) : 5; const w = gi <= 7 ? 'Primary' : gi <= 10 ? 'Middle' : 'Senior'; const all = V.db.all('staff').filter((x) => x.schoolId === sid && x.role === 'Coordinator'); const c = all.find((x) => x.dept === `${w} wing`) || all[0]; return c ? c.name : 'Wing coordinator'; }
    if (level === 2) return S(sid) ? S(sid).principal : 'Principal';
    return chairman();
  }
  const fill = (t, g) => { const s = V.db.get('students', g.studentId); return String(t).replace(/\{parent\}/g, g.raisedBy).replace(/\{student\}/g, s ? s.name.split(' ')[0] : 'your child').replace(/\{no\}/g, g.no).replace(/\{owner\}/g, `${g.owner}, ${short(g.schoolId)}`).replace(/\{route\}/g, g.route || '—').replace(/\{cls\}/g, g.cls || 'the class'); };

  /* ---------------------------------------------------------- student voice */
  const STMT = [['listen', 'My teachers listen to me', 78, 'Teachers listen'], ['safe', 'I feel safe at school and on the bus', 86, 'Feel safe'], ['homework', 'Homework is manageable most weeks', 58, 'Homework is manageable'], ['friend', 'I have someone I can talk to at school', 81, 'Someone to talk to'], ['food', 'The canteen food is good', 54, 'Canteen food is good'], ['interest', 'Most of my classes are interesting', 69, 'Classes are interesting']];
  const STADJ = { dwk: { safe: -7 }, lko: { listen: -9, interest: -4 }, nda: { food: 11, listen: 4 }, ddn: { friend: -6, homework: 5 }, ggn: { homework: -6 } };
  const agreeOf = (id, k) => { const st = STMT.find((x) => x[0] === k); const r = V.seeded(V.hash(`fbv|${id}|${k}`)); return V.clamp(st[2] + ((STADJ[id] || {})[k] || 0) + r.int(-3, 3), 20, 97); };
  const voiceN = (id) => act([id]).filter((s) => V.gradeIndex(s.grade) >= (S(id) && S(id).grades.length <= 8 ? 6 : 8)).length;
  const agreeScope = (k, ids) => { const w = ids.map((id) => voiceN(id) || 1); return V.sum(ids.map((id, i) => agreeOf(id, k) * w[i])) / V.sum(w); };
  const voiceIndex = (ids) => V.avg(STMT, ([k]) => agreeScope(k, ids));
  const QBANK = [...STMT.map(([k, t]) => ({ k, t })), { k: 'bus', t: 'My bus ride is comfortable and on time' }, { k: 'clubs', t: 'There are enough clubs and activities for me' }, { k: 'help', t: 'I know whom to go to if something is wrong' }];

  /* ------------------------------------------------------------------ staff */
  const driverOf = (id, k) => prof(id).dr[k];
  const enpsOf = (id) => { if (!id) { const xs = V.schools().map((s) => ({ s: s.id, n: staffIn([s.id]).length })); const n = V.sum(xs, (x) => x.n) || 1; return { enps: Math.round(V.sum(xs, (x) => prof(x.s).enps[1] * x.n) / n), prev: Math.round(V.sum(xs, (x) => prof(x.s).enps[0] * x.n) / n), n }; } return { enps: prof(id).enps[1], prev: prof(id).enps[0], n: staffIn([id]).length }; };
  const enpsScope = (ids) => (ids.length > 1 ? enpsOf(null) : enpsOf(ids[0]));

  /* ---------------------------------------------------------------- surveys */
  const AUD = [
    { id: 'parents', label: 'All parents', kind: 'Parent', n: (ids) => V.sum(ids, fam) },
    { id: 'transport', label: 'Parents of bus users', kind: 'Parent', n: (ids) => Math.round(act(ids).filter((s) => s.route).length * 0.9) },
    { id: 'newfam', label: 'New families this session', kind: 'Parent', n: (ids) => Math.round(act(ids).filter((s) => s.admitted && s.admitted >= V.iso(V.sessionStart)).length * 0.92) },
    { id: 'boarders', label: 'Parents of boarders', kind: 'Parent', n: (ids) => act(ids).filter((s) => s.boarder).length },
    { id: 'students', label: 'Students, Class 6–12', kind: 'Student', n: (ids) => act(ids).filter((s) => V.gradeIndex(s.grade) >= 8).length },
    { id: 'staff', label: 'All staff', kind: 'Staff', n: (ids) => staffIn(ids).length },
    { id: 'teachers', label: 'Teachers only', kind: 'Staff', n: (ids) => staffIn(ids).filter((s) => s.type === 'Teaching').length },
  ];
  const AUDM = Object.fromEntries(AUD.map((a) => [a.id, a]));
  const LANGS = ['English', 'Hindi', 'Punjabi', 'Urdu', 'Bengali'];
  const QTYPES = [['nps', 'NPS (0–10)'], ['rating', 'Rating (1–5)'], ['mcq', 'Multiple choice'], ['text', 'Open text']];
  const QTL = Object.fromEntries(QTYPES);
  const SUGG = [
    [/transport|bus|route|driver/, [['nps', 'How likely are you to recommend the school bus service to another parent?'], ['rating', 'How punctual has your child’s bus been this month?', 'transport'], ['rating', 'How safe do you feel your child is on the bus?', 'safety'], ['mcq', 'What would help most?', null, 'Live delay alerts, Earlier evening departure, Attendant on every trip, Stop closer to home'], ['text', 'Anything else about your child’s bus?', 'transport']]],
    [/food|canteen|lunch|menu|meal/, [['rating', 'How would you rate the taste of canteen food?', 'food'], ['rating', 'Is the portion size enough for you?', 'food'], ['mcq', 'Which would you like more of?', null, 'Millets and salads, Regional dishes, Fruit, Jain options'], ['text', 'One change you would make to the menu', 'food']]],
    [/staff|teacher|engagement|enps|workload/, [['nps', 'How likely are you to recommend Aranya as a place to work?'], ['rating', 'My workload is manageable in a normal week'], ['rating', 'I get useful feedback and chances to grow'], ['rating', 'I feel recognised for good work'], ['text', 'What one thing would make your week better?']]],
    [/ptm|parent.?teacher|meeting/, [['rating', 'How useful was your PTM conversation?', 'teachers'], ['rating', 'Was the time slot convenient?', 'communication'], ['mcq', 'Preferred PTM format', null, 'In person, Video call, Either'], ['text', 'What should we change for the next PTM?', 'communication']]],
    [/board|hostel|residential|boarding/, [['rating', 'How settled does your child seem in the boarding house?', 'safety'], ['rating', 'How well do house parents keep you informed?', 'communication'], ['rating', 'How is the food in the dining hall?', 'food'], ['text', 'Anything we should know about your child’s boarding life?']]],
    [/new|onboard|admission|join/, [['rating', 'How smooth was the admission process?', 'communication'], ['rating', 'How well has your child settled in the first term?', 'teachers'], ['mcq', 'What did you find hardest?', null, 'Fee portal, Uniform and books, Bus allocation, Knowing whom to contact'], ['text', 'What would have helped in the first month?']]],
    [/communicat|circular|app|whatsapp|message/, [['rating', 'How easy is it to find important school information?', 'communication'], ['mcq', 'Preferred channel for circulars', null, 'Parent app, WhatsApp, SMS, E-mail'], ['mcq', 'Preferred language', null, 'English, Hindi, Both'], ['text', 'What do we over- or under-communicate?', 'communication']]],
    [/.*/, [['nps', 'How likely are you to recommend the school to a friend or relative?'], ...THEMES.slice(0, 4).map(([k, l]) => ['rating', `How satisfied are you with ${l.toLowerCase()}?`, k]), ['text', 'What is one thing we should improve?']]],
  ];
  const suggestFor = (txt) => (SUGG.find(([re]) => re.test(String(txt || '').toLowerCase())) || SUGG[SUGG.length - 1])[1].map(([type, t, th, opts]) => ({ type, t, th: th || null, opts: opts || null }));

  /* ------------------------------------------------------------------ seed */
  function seed() {
    const studs = V.db.all('students').filter((s) => s.status === 'Active'); const byC = V.groupBy(studs, (s) => s.schoolId);
    const routeNo = (s) => { const r = s && s.route ? V.db.get('routes', s.route) : null; return r ? r.no : null; };
    if (!V.db.has('fbComments')) {
      const out = []; let n = 0;
      V.schools().forEach((sc) => {
        const r = V.seeded(V.hash('fbc|' + sc.id)); const L = byC[sc.id] || [];
        for (let i = 0; i < 17; i++) {
          const ws = THEMES.map(([k]) => Math.max(0.15, 4.6 - themeOf(sc.id, k)));
          const pickNeg = r.chance(0.55); let acc = r.float(0, V.sum(pickNeg ? ws : ws.map((w) => 1.6 - Math.min(1.4, w)))); let k = THEMES[0][0];
          for (const [tk] of THEMES) { const w = pickNeg ? Math.max(0.15, 4.6 - themeOf(sc.id, tk)) : 1.6 - Math.min(1.4, Math.max(0.15, 4.6 - themeOf(sc.id, tk))); acc -= w; if (acc <= 0) { k = tk; break; } }
          const sent = pickNeg ? (r.chance(0.2) ? 'neu' : 'neg') : 'pos'; const bank = TPL[k][sent === 'pos' ? 'pos' : 'neg'];
          const st = L.length ? r.pick(L) : null;
          out.push({ id: `fbc-${++n}`, schoolId: sc.id, role: 'Parent', theme: k, sentiment: sent, score: sent === 'neg' ? r.int(0, 6) : sent === 'neu' ? r.int(7, 8) : r.int(9, 10), text: r.pick(bank), who: st ? `Parent · Class ${V.fmt.cls(st.grade, st.section)}` : 'Parent', at: V.at(r.int(8, 21), r.int(0, 59), -r.int(1, 40)), surveyId: r.chance(0.6) ? 'sv-1' : 'sv-5' });
        }
        for (let i = 0; i < 5; i++) {
          const [k] = r.pick(DRIVERS); const neg = driverOf(sc.id, k) < 3.6 ? r.chance(0.75) : r.chance(0.3); const bank = STAFF_TPL[k][neg ? 'neg' : 'pos'];
          out.push({ id: `fbc-${++n}`, schoolId: sc.id, role: 'Staff', theme: k, sentiment: neg ? 'neg' : 'pos', score: neg ? r.int(2, 6) : r.int(9, 10), text: r.pick(bank), who: 'Staff · anonymous', at: V.at(r.int(14, 20), r.int(0, 59), -r.int(66, 80)), surveyId: 'sv-4' });
        }
      });
      V.db.set('fbComments', out);
    }
    if (!V.db.has('surveys')) {
      const all = V.schools().map((s) => s.id);
      const mk = (id, title, aud, schoolId, status, d0, d1, rate, langs, anonymous, qsrc) => { const ids = schoolId ? [schoolId] : all; const sent = AUDM[aud].n(ids); return { id, title, kind: AUDM[aud].kind, audience: aud, schoolId, status, launched: d0 == null ? null : V.at(9, 0, d0), closes: V.at(18, 0, d1), langs, anonymous, sent, responses: Math.round(sent * rate), questions: suggestFor(qsrc), channel: AUDM[aud].kind === 'Staff' ? 'E-mail + staff app' : AUDM[aud].kind === 'Student' ? 'Student app (school devices)' : 'Parent app + WhatsApp', by: 'Dr. Sunita Rao' }; };
      V.db.set('surveys', [
        mk('sv-1', 'Term 1 parent satisfaction survey', 'parents', null, 'Closed', -62, -48, 0.66, ['English', 'Hindi'], false, 'general'),
        mk('sv-2', 'Transport experience — November', 'transport', null, 'Live', -5, 2, 0.48, ['English', 'Hindi'], false, 'transport'),
        mk('sv-3', 'Canteen & food quality', 'students', null, 'Live', -3, 4, 0.39, ['English', 'Hindi'], true, 'food'),
        mk('sv-4', 'Annual staff engagement 2026', 'staff', null, 'Closed', -80, -66, 0.84, ['English', 'Hindi'], true, 'staff engagement'),
        mk('sv-5', 'November PTM feedback', 'parents', null, 'Closed', -20, -13, 0.52, ['English', 'Hindi'], false, 'ptm'),
        mk('sv-6', 'New-family check-in', 'newfam', null, 'Draft', null, 10, 0, ['English', 'Hindi'], false, 'new families onboarding'),
        mk('sv-7', 'Boarding life — parents', 'boarders', 'ddn', 'Scheduled', 3, 12, 0, ['English', 'Hindi'], false, 'boarding'),
        mk('sv-8', 'How should we talk to you?', 'parents', 'lko', 'Live', -2, 5, 0.31, ['English', 'Hindi', 'Urdu'], false, 'communication'),
      ]);
    }
    if (!V.db.has('grievances')) {
      const ACT = [[0, 'dwk', 0, 30], [0, 'dwk', 1, 80], [2, 'ggn', 0, 52], [3, 'ggn', 1, 30], [6, 'nda', 0, 20], [7, 'dwk', 0, 44], [9, 'lko', 0, 12], [11, 'lko', 1, 66], [13, 'lko', 2, 40], [15, 'lko', 0, 60], [17, 'ddn', 2, 100], [18, 'nda', 2, 20], [4, 'nda', 0, 6], [12, 'ggn', 1, 10], [14, 'dwk', 3, 24], [16, 'lko', 3, 90]];
      const DONE = [[1, 'nda', -21], [5, 'dwk', -18], [8, 'ggn', -15], [10, 'ddn', -12], [19, 'dwk', -9], [3, 'lko', -7], [0, 'ggn', -5], [15, 'ddn', -4], [12, 'nda', -3], [9, 'dwk', -2]];
      const CH = ['Parent app', 'WhatsApp', 'Phone', 'Walk-in', 'E-mail'];
      const valid = V.schools().map((s) => s.id);
      const rows = [];
      const base = (tix, sid, r) => {
        const t = GT[tix]; const L = (byC[sid] || []).filter((s) => t[0] !== 'Transport' || s.route); const st = L.length ? r.pick(L) : (byC[sid] || [])[0];
        const cls = st ? V.fmt.cls(st.grade, st.section) : '';
        return { schoolId: sid, category: t[0], priority: t[1], title: t[2], detail: t[3].replace(/\{route\}/g, routeNo(st) || '4').replace(/\{cls\}/g, cls ? 'Class ' + cls : 'the class'), raisedBy: st ? (r.chance(0.5) ? st.father : st.mother) : 'Parent', studentId: st ? st.id : null, cls, route: routeNo(st), channel: r.pick(CH), sensitive: t[0] === 'Safety' || t[0] === 'Bullying', csat: null };
      };
      ACT.forEach(([tix, sid, lvl, hrs], i) => {
        if (!valid.includes(sid)) return; const r = V.seeded(V.hash(`grv|a|${i}`)); const g = base(tix, sid, r);
        const levelAt = nowT() - hrs * 3600e3; let at = levelAt; for (let l = lvl - 1; l >= 0; l--) at -= LEVELS[l][1] * 3600e3 * r.float(0.6, 1.05);
        if (g.sensitive && lvl >= 2) at = levelAt - r.int(1, 3) * 3600e3;
        const history = [{ at, by: 'Vidyora AI', text: `Raised by ${g.raisedBy} via ${g.channel}; auto-acknowledged and routed to ${g.sensitive ? (g.category === 'Safety' ? 'the POCSO committee (restricted)' : 'the anti-bullying committee and principal') : 'the class teacher'}` }];
        for (let l = 1; l <= lvl; l++) if (!(g.sensitive && l < 2)) history.push({ at: l === lvl ? levelAt : at + LEVELS[l - 1][1] * 3600e3, by: 'Vidyora AI', text: `Escalated to ${LEVELS[l][0].toLowerCase()} (${ownerFor(sid, l, g.studentId)}) — ${LEVELS[l - 1][1]}h SLA passed` });
        if (hrs > 18 && !g.sensitive) history.push({ at: levelAt + Math.min(hrs - 2, 18) * 3600e3, by: ownerFor(sid, lvl, g.studentId), text: 'Called the parent; looking into it' });
        rows.push(Object.assign(g, { at, level: lvl, levelAt, owner: ownerFor(sid, lvl, g.studentId), status: hrs > 16 || lvl > 0 ? 'In progress' : 'Open', history, resolvedAt: null }));
      });
      DONE.forEach(([tix, sid, d], i) => {
        if (!valid.includes(sid)) return; const r = V.seeded(V.hash(`grv|d|${i}`)); const g = base(tix, sid, r);
        const at = V.at(r.int(8, 18), r.int(0, 59), d); const lvl = r.chance(0.3) ? 1 : 0; const resolvedAt = at + r.int(14, 90) * 3600e3; const levelAt = lvl ? at + LEVELS[0][1] * 3600e3 : at;
        const csat = i === 9 ? null : r.pick([3, 4, 4, 5, 5, 5]);
        const history = [{ at, by: 'Vidyora AI', text: `Raised by ${g.raisedBy} via ${g.channel}; auto-acknowledged and routed to the class teacher` }];
        if (lvl) history.push({ at: levelAt, by: 'Vidyora AI', text: `Escalated to coordinator (${ownerFor(sid, 1, g.studentId)}) — 48h SLA passed` });
        history.push({ at: resolvedAt, by: ownerFor(sid, lvl, g.studentId), text: `Resolved — ${RES[g.category].split('.')[0].toLowerCase()}` });
        history.push({ at: resolvedAt + 600e3, by: 'Vidyora AI', text: csat ? `Closure message sent; parent rated the resolution ${csat}/5` : 'Closure message sent with a one-tap rating request' });
        rows.push(Object.assign(g, { at, level: lvl, levelAt, owner: ownerFor(sid, lvl, g.studentId), status: 'Resolved', history, resolvedAt, csat }));
      });
      V.sortBy(rows, (g) => g.at).forEach((g, i) => { g.id = 'grv-' + (1001 + i); g.no = 'GRV-' + (1001 + i); });
      V.db.set('grievances', V.sortBy(rows, (g) => g.at, -1));
    }
    if (!('fbActions' in V.state.kv)) V.kvSet('fbActions', [
      { id: 'fba-s1', key: 'all|staff|tools', kind: 'staff', theme: 'tools', label: 'Tools & admin (staff), all campuses', schoolId: null, owner: 'IT lead', plan: 'Fix marks-portal time-outs and drop the duplicate paper attendance register', at: V.at(11, 0, -60), due: V.at(17, 0, 10), status: 'In progress' },
      { id: 'fba-s2', key: 'nda|staff|recognition', kind: 'staff', theme: 'recognition', label: 'Recognition (staff) at Noida', schoolId: 'nda', owner: 'Principal', plan: 'Monthly shout-out in the staff meeting and a written note from the principal', at: V.at(11, 0, -58), due: V.at(17, 0, -20), status: 'Done', done: V.at(16, 0, -24) },
    ]);
    if (!V.db.has('fbIdeas')) {
      const IDEAS = [['Water refill stations on every floor', 'Facilities', 214, 'Under review', 'dwk'], ['A quiet reading corner in the library at lunch', 'Facilities', 168, 'Planned', 'nda'], ['Fewer tests in the week before term exams', 'Academics', 151, 'New', 'ggn'], ['Inter-house chess and e-sports league', 'Activities', 133, 'New', 'dwk'], ['Healthy snack counter with fruit and sprouts', 'Food', 129, 'Planned', 'ggn'], ['Seniors mentoring juniors in maths', 'Academics', 117, 'Done', 'nda'], ['Shaded seating near the basketball court', 'Facilities', 98, 'Under review', 'ddn'], ['A student newsletter run by Classes 9–11', 'Activities', 87, 'Done', 'ddn'], ['Sports shoes allowed all week', 'Uniform', 81, 'New', 'ggn'], ['Lockers for senior classes', 'Facilities', 76, 'Under review', 'dwk'], ['More coding club slots', 'Activities', 64, 'Planned', 'nda'], ['A clearer homework calendar on the app', 'Academics', 59, 'New', 'ddn'], ['Music room open in free periods', 'Activities', 44, 'New', 'dwk'], ['Bus seats allocated by stop, not by class', 'Transport', 38, 'New', 'ggn'], ['Recycling bins in every classroom', 'Environment', 33, 'Done', 'lko'], ['A buddy bench for new students', 'Wellbeing', 27, 'Planned', 'lko']];
      const valid = V.schools().map((s) => s.id);
      V.db.set('fbIdeas', IDEAS.filter((x) => valid.includes(x[4])).map(([text, theme, votes, status, sid], i) => ({ id: 'idea-' + (i + 1), schoolId: sid, text, theme, votes, status, at: V.at(12, 0, -(i * 3 + 4)), band: sid === 'lko' ? 'Classes 4–5' : ['Middle school', 'Secondary', 'Senior'][i % 3], reply: status === 'Done' ? 'Done — thank you for the idea!' : status === 'Planned' ? 'Planned for next term.' : null })));
    }
  }

  /* --------------------------------------------------------- shared views */
  const heatBg = (v, lo, hi) => { const t = V.clamp((v - lo) / (hi - lo), 0, 1); return t >= 0.5 ? `color-mix(in srgb, var(--good) ${Math.round((t - 0.5) * 2 * 42 + 8)}%, transparent)` : `color-mix(in srgb, var(--bad) ${Math.round((0.5 - t) * 2 * 42 + 8)}%, transparent)`; };
  const npsTone = (n) => (n >= 45 ? 'good' : n >= 30 ? 'warn' : 'bad');
  const actions = () => V.kv('fbActions', []);
  const actionFor = (key) => actions().find((a) => a.key === key);
  function addAction(o) {
    if (actionFor(o.key)) return actionFor(o.key);
    const a = Object.assign({ id: 'fba-' + Date.now().toString(36), at: nowMs(), due: V.at(17, 0, 14), status: 'In progress' }, o);
    V.kvSet('fbActions', [a, ...actions()]);
    V.log(`Action plan created: ${a.label} — owner ${a.owner}${a.schoolId ? ` (${short(a.schoolId)})` : ''}`, { module: M, schoolId: a.schoolId || null });
    V.notify({ title: `New action plan · ${a.label}`, text: `Assigned to ${a.owner}${a.schoolId ? ` at ${short(a.schoolId)}` : ''}, due ${V.fmt.date(a.due, 'short')}.`, tone: 'info', icon: 'target', href: 'feedback', schoolId: a.schoolId || null });
    return a;
  }
  const fixAction = (x) => addAction({ key: `${x.id}|${x.k}`, kind: 'parent', theme: x.k, label: `${x.l} at ${short(x.id)}`, schoolId: x.id, owner: OWNER[x.k], plan: FIX[x.k] });

  function escalate(g, why) {
    if (g.level >= 3) return false;
    g.level += 1; g.levelAt = nowT(); g.owner = ownerFor(g.schoolId, g.level, g.studentId); g.status = 'In progress';
    g.history.push({ at: nowMs(), by: V.role().name, text: `Escalated to ${LEVELS[g.level][0].toLowerCase()} (${g.owner})${why ? ' — ' + why : ''}` });
    V.save(); V.log(`Grievance ${g.no} escalated to ${LEVELS[g.level][0].toLowerCase()} (${g.owner})`, { module: M, schoolId: g.schoolId });
    V.notify({ title: `${g.no} escalated to you`, text: `${g.title} · ${short(g.schoolId)} · SLA ${LEVELS[g.level][1]}h`, tone: 'warn', icon: 'alert', href: 'feedback/grievances', schoolId: g.schoolId });
    return true;
  }
  V.grievancesOpen = () => V.db.scope('grievances', (g) => ACTIVE(g));

  /* --------------------------------------------------------------- AI strip */
  function insights(tab) {
    const ids = sids(); const out = [];
    const gv = V.db.scope('grievances', (g) => ACTIVE(g)); const breach = gv.filter((g) => slaLeft(g) < 8 && g.level < 3);
    const ff = fixFirst(ids).filter((x) => !actionFor(`${x.id}|${x.k}`))[0];
    const live = V.db.all('surveys').filter((s) => s.status === 'Live' && inScope(s) && s.sent);
    const lowSv = V.sortBy(live, (s) => s.responses / s.sent)[0];
    const negOf = (x) => { const c = V.db.scope('fbComments', (m) => m.role === 'Parent' && m.sentiment === 'neg'); return c.length ? c.filter((m) => m.theme === x.k && (ids.length === 1 || m.schoolId === x.id)).length / c.filter((m) => ids.length === 1 || m.schoolId === x.id).length : 0; };
    const iFix = ff && { tone: 'warn', text: `**${ff.l}** at **${short(ff.id)}** is the biggest drag on parent NPS — ${ff.sc.toFixed(1)}/5${ff.d < -0.05 ? ` (down ${Math.abs(ff.d).toFixed(1)} on last term)` : ''}, behind ${pc(negOf(ff))} of negative comments there. Fixing it is worth about **+${ff.lift} NPS**.`, action: { label: 'Create action plan', icon: 'target', run: () => { fixAction(ff); setTimeout(V.refresh, 900); return `Plan assigned to ${OWNER[ff.k]} at ${short(ff.id)}`; } }, secondary: { label: 'See comments', run: () => clusterDrawer(ff.k, 'neg', ff.id) } };
    const iBreach = breach.length && { tone: 'bad', text: `**${breach.length} grievance${breach.length > 1 ? 's' : ''}** ${breach.length > 1 ? 'have' : 'has'} breached or will breach SLA within 8 hours — ${breach.slice(0, 2).map((g) => `${g.no} (${g.category.toLowerCase()}, ${short(g.schoolId)})`).join(', ')}${breach.length > 2 ? '…' : ''}.`, action: { label: `Escalate ${breach.length > 1 ? 'all ' + breach.length : 'it'}`, icon: 'arrow-up', run: () => { breach.forEach((g) => escalate(g, 'SLA at risk')); setTimeout(V.refresh, 900); return `${breach.length} escalated one level up`; } }, secondary: { label: 'Review', go: 'feedback/grievances' } };
    const iRemind = lowSv && lowSv.responses / lowSv.sent < 0.55 && { tone: 'info', text: `**${lowSv.title}** is at ${pc(lowSv.responses / lowSv.sent)} response and closes on ${V.fmt.date(lowSv.closes, 'short')}. A reminder to ${V.fmt.num(lowSv.sent - lowSv.responses)} non-respondents usually lifts it by 12–15 points.`, action: { label: 'Send reminder', icon: 'send', run: () => { remind(lowSv); setTimeout(V.refresh, 900); return 'Reminder sent in ' + lowSv.langs.join(' & '); } }, secondary: { label: 'Open survey', run: () => surveyDrawer(lowSv) } };
    if (tab === 'grievances') {
      if (iBreach) out.push(iBreach);
      const tr = gv.filter((g) => g.category === 'Transport'); const byS = V.groupBy(tr, (g) => g.schoolId); const top = Object.entries(byS).sort((a, b) => b[1].length - a[1].length)[0];
      if (top && top[1].length >= 2 && !actionFor(`${top[0]}|transport`)) out.push({ tone: 'warn', text: `**${top[1].length} open transport grievances at ${short(top[0])}** point to the same evening routes — one root-cause fix beats ${top[1].length} separate replies.`, action: { label: 'Merge into one action', icon: 'target', run: () => { addAction({ key: `${top[0]}|transport`, kind: 'parent', theme: 'transport', label: `Transport at ${short(top[0])}`, schoolId: top[0], owner: OWNER.transport, plan: FIX.transport, tickets: top[1].map((g) => g.no) }); top[1].forEach((g) => g.history.push({ at: nowMs(), by: V.role().name, text: 'Linked to the transport action plan' })); V.save(); setTimeout(V.refresh, 900); return 'Linked to one transport action plan'; } }, secondary: { label: 'Live transport', go: 'transport' } });
      const await_ = V.db.scope('grievances', (g) => g.status === 'Resolved' && !g.csat && !g.ratingNudged);
      if (await_.length) out.push({ tone: 'info', text: `**${await_.length} resolved grievance${await_.length > 1 ? 's' : ''}** still ${await_.length > 1 ? 'have' : 'has'} no rating from the parent. Ratings show whether the loop really closed.`, action: { label: 'Nudge for rating', icon: 'send', run: () => { await_.forEach((g) => { g.ratingNudged = true; g.history.push({ at: nowMs(), by: 'Vidyora AI', text: 'Rating reminder sent on WhatsApp' }); }); V.save(); V.log(`Rating reminders sent for ${await_.length} resolved grievances`, { module: M }); return 'Rating reminder sent'; } } });
    } else if (tab === 'surveys') {
      if (iRemind) out.push(iRemind);
      const draft = V.db.all('surveys').find((s) => s.status === 'Draft' && inScope(s));
      if (draft) out.push({ tone: 'ai', text: `**${draft.title}** is drafted with ${draft.questions.length} questions and would reach ${V.fmt.num(draft.sent)} ${AUDM[draft.audience].kind === 'Parent' ? 'families' : 'people'}. Launch now to catch them before winter break.`, action: { label: 'Launch survey', icon: 'send', run: () => { launch(draft); setTimeout(V.refresh, 900); return `Launched to ${V.fmt.num(draft.sent)}`; } }, secondary: { label: 'Edit first', run: () => builder(draft) } });
      const done = live.find((s) => s.responses >= 300 && s.id !== (lowSv && lowSv.id));
      if (done) out.push({ tone: 'good', text: `**${done.title}** already has ${V.fmt.num(done.responses)} responses — enough for ±5% accuracy. Close it and share results while they are fresh.`, action: { label: 'Close & share results', icon: 'check', run: () => { closeSurvey(done, true); setTimeout(V.refresh, 900); return 'Results shared'; } } });
    } else if (tab === 'student-voice') {
      const idea = V.sortBy(V.db.scope('fbIdeas', (x) => x.status === 'New' || x.status === 'Under review'), (x) => x.votes, -1)[0];
      if (idea) out.push({ tone: 'ai', text: `“**${idea.text}**” is the top student idea with ${idea.votes} votes${V.isGroup() ? ` (${short(idea.schoolId)})` : ''}. Telling students it is planned is the fastest trust win.`, action: { label: 'Mark planned & tell students', icon: 'check', run: () => { setIdea(idea, 'Planned', 'Planned for next term — thank you!'); setTimeout(V.refresh, 900); return 'Students notified on the student app'; } } });
      const lo = V.sortBy(STMT.map(([k, t]) => ({ k, t, a: agreeScope(k, ids) })), (x) => x.a)[0];
      out.push({ tone: 'warn', text: `Only **${Math.round(lo.a)}%** of students agree “${lo.t.toLowerCase()}” — the lowest of six statements ${V.isGroup() ? 'across the group' : 'here'}.`, action: { label: 'Share with principals', icon: 'send', run: () => { V.log(`Student voice finding shared with principals: “${lo.t}” at ${Math.round(lo.a)}% agree`, { module: M }); V.notify({ title: 'Student voice finding', text: `“${lo.t}” — ${Math.round(lo.a)}% agree. Discuss at the next leadership meeting.`, tone: 'info', icon: 'users', href: 'feedback/student-voice' }); return 'Shared with principals'; } } });
    } else if (tab === 'staff') {
      const dr = V.sortBy(ids.flatMap((id) => DRIVERS.map(([k, l]) => ({ id, k, l, v: driverOf(id, k) }))), (x) => x.v)[0];
      if (dr && !actionFor(`${dr.id}|staff|${dr.k}`)) out.push({ tone: 'warn', text: `**${dr.l}** at **${short(dr.id)}** scores ${dr.v.toFixed(1)}/5 — the lowest staff driver${V.isGroup() ? ' in the group' : ''}. eNPS there is ${enpsOf(dr.id).enps > 0 ? '+' : ''}${enpsOf(dr.id).enps}.`, action: { label: 'Create action plan', icon: 'target', run: () => { addAction({ key: `${dr.id}|staff|${dr.k}`, kind: 'staff', theme: dr.k, label: `${dr.l} (staff) at ${short(dr.id)}`, schoolId: dr.id, owner: dr.k === 'pay' ? 'HR head' : 'Principal', plan: dr.k === 'workload' ? 'Cut duplicate registers, cap substitutions at 4 a week per teacher' : dr.k === 'leadership' ? 'Monthly open-door hour with the principal; explain decisions in the staff meeting' : 'Monthly recognition in the staff meeting and a written note from the principal' }); setTimeout(V.refresh, 900); return 'Staff action plan created'; } } });
      out.push({ tone: 'ai', text: `Staff are more likely to answer the next survey if they see what changed. A one-page “you said, we did” note is ready from ${V.db.scope('fbComments', (c) => c.role === 'Staff').length} anonymous comments.`, action: { label: 'Send “you said, we did”', icon: 'send', run: () => { V.log('“You said, we did” note sent to all staff', { module: M }); V.notify({ title: '“You said, we did” sent to staff', text: 'Summary of the engagement survey and the actions agreed.', tone: 'good', icon: 'users', href: 'feedback/staff' }); return 'Sent to all staff'; } } });
    } else {
      if (iFix) out.push(iFix);
      if (iBreach) out.push(iBreach);
      if (iRemind) out.push(iRemind);
    }
    return out.filter(Boolean).slice(0, 3);
  }

  /* ---------------------------------------------------------------- render */
  function render(root, ctx) {
    const tab = ctx.sub || 'overview';
    V.css(M, CSS);
    const ids = sids(); const np = npsOf(V.isGroup() ? null : ids[0]);
    const gv = V.db.scope('grievances', (g) => ACTIVE(g));
    const pg = V.ui.page(root, {
      title: 'Feedback & <b>voice</b>',
      sub: [`Parent NPS ${np.nps}`, `${gv.length} open grievance${gv.length === 1 ? '' : 's'}`, `${V.db.all('surveys').filter((s) => s.status === 'Live' && inScope(s)).length} live surveys`],
      tabs: [{ id: 'overview', label: 'Overview' }, { id: 'surveys', label: 'Surveys' }, { id: 'grievances', label: 'Grievances', count: gv.length || null }, { id: 'student-voice', label: 'Student voice' }, { id: 'staff', label: 'Staff' }],
      tab,
      actions: [{ label: 'Log grievance', icon: 'flag', kind: 'soft', onClick: () => grievanceForm() }, { label: 'New survey', icon: 'plus', kind: 'brand', onClick: () => builder() }],
    });
    V.ai.strip(pg.ai, insights(tab));
    ({ overview: tOverview, surveys: tSurveys, grievances: tGrv, 'student-voice': tVoice, staff: tStaff }[tab] || tOverview)(pg, ctx);
  }

  function tOverview(pg) {
    const ids = sids(); const grp = ids.length > 1; const np = npsOf(grp ? null : ids[0]); const all = V.schools().map((s) => s.id);
    const gv = V.db.scope('grievances', (g) => ACTIVE(g)); const br = gv.filter((g) => slaLeft(g) < 0);
    const sat = V.avg(THEMES, ([k]) => themeScope(k, ids)); const satP = V.avg(THEMES, ([k]) => themePrev(k, ids));
    const en = enpsScope(ids);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Parent NPS', value: np.nps, delta: `${np.nps - np.prev >= 0 ? '+' : ''}${np.nps - np.prev}`, tone: np.nps >= np.prev ? 'good' : 'bad', sub: 'vs last month', icon: 'smile' },
      { label: 'Responses', value: np.n, sub: `${pc(np.n / (V.sum(ids, fam) || 1))} of families · last 30 days`, icon: 'message' },
      { label: 'Satisfaction', value: sat.toFixed(1), suffix: '/ 5', delta: Math.abs(sat - satP) < 0.05 ? null : `${sat - satP > 0 ? '+' : '−'}${Math.abs(sat - satP).toFixed(1)}`, tone: Math.abs(sat - satP) < 0.05 ? undefined : sat > satP ? 'good' : 'bad', sub: Math.abs(sat - satP) < 0.05 ? 'flat vs last term · 7 themes' : 'vs last term · 7 themes', icon: 'star' },
      { label: 'Open grievances', value: gv.length, sub: br.length ? `${br.length} past SLA` : 'all within SLA', icon: 'flag', href: 'feedback/grievances' },
      { label: 'Student voice', value: Math.round(voiceIndex(ids)), suffix: '% agree', sub: 'six statements, anonymous', icon: 'users', href: 'feedback/student-voice' },
      { label: 'Staff eNPS', value: `${en.enps > 0 ? '+' : ''}${en.enps}`, sub: `${en.enps - en.prev >= 0 ? 'up' : 'down'} ${Math.abs(en.enps - en.prev)} on last year`, icon: 'heart', href: 'feedback/staff' },
    ])}
    <div class="grid g-21 mt">
      ${V.ui.panel({ title: grp ? 'Parent NPS by campus' : 'Parent NPS', sub: 'Promoters (9–10) minus detractors (0–6) · last 30 days', body: `<div id="fb-nps"></div>` })}
      ${V.ui.panel({ title: 'NPS trend', sub: grp ? 'Six months · each campus' : `Six months · ${short(ids[0])} vs group`, body: '<div class="chart" id="fb-trend"></div>' })}
    </div>
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'Satisfaction by theme', sub: grp ? 'Average rating out of 5 · latest parent survey' : 'Average rating out of 5 · change vs last term', flush: grp, body: '<div id="fb-th"></div>' })}
      ${V.ui.panel({ title: 'What to fix first', sub: 'Ranked by gap × how much it moves NPS × families affected', right: '<span class="badge b-ai"><i></i>AI</span>', flush: true, body: '<div id="fb-fix"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'What parents are saying', sub: `AI themes from ${V.fmt.num(V.db.scope('fbComments', (c) => c.role === 'Parent').length)} open-text comments · English, Hindi and Hinglish`, flush: true, body: '<div id="fb-cl" class="fb-cl"></div>' })}`;

    const npsEl = pg.body.querySelector('#fb-nps');
    if (grp) {
      const rows = V.sortBy(all.map((id) => Object.assign({ id }, npsOf(id))), (x) => x.nps, -1);
      npsEl.innerHTML = `<div class="fb-npl"><span><i style="background:var(--s8)"></i>Detractors</span><span><i style="background:var(--line-2)"></i>Passives</span><span><i style="background:var(--good)"></i>Promoters</span></div>${rows.map((x) => `<div class="fb-npr clk" data-act="fb-sw" data-id="${x.id}"><div class="l"><b>${V.esc(short(x.id))}</b><small>${V.fmt.num(x.n)} responses</small></div><div class="fb-stk"><i style="width:${(x.det * 100).toFixed(1)}%;background:var(--s8)" data-tip="Detractors ${pc(x.det)}"></i><i style="width:${(x.pas * 100).toFixed(1)}%;background:var(--line-2)" data-tip="Passives ${pc(x.pas)}"></i><i style="width:${(x.pro * 100).toFixed(1)}%;background:var(--good)" data-tip="Promoters ${pc(x.pro)}"></i></div><div class="v"><b class="num">${x.nps}</b><small class="${x.nps >= x.prev ? 'up' : 'dn'}">${x.nps >= x.prev ? '+' : '−'}${Math.abs(x.nps - x.prev)}</small></div></div>`).join('')}`;
    } else {
      V.chart.donut(npsEl, { items: [{ label: 'Promoters', value: Math.round(np.n * np.pro), color: 'var(--good)' }, { label: 'Passives', value: Math.round(np.n * np.pas), color: 'var(--line-2)' }, { label: 'Detractors', value: Math.round(np.n * np.det), color: 'var(--s8)' }], center: { value: String(np.nps), label: 'NPS' }, fmt: 'num', size: 176 });
    }
    const tr = npsOf(null).trend;
    V.chart.line(pg.body.querySelector('#fb-trend'), grp ? { labels: tr.map((x) => x.m), series: all.map((id) => ({ name: short(id), values: npsOf(id).trend.map((x) => x.v), color: S(id).color })), min: 20, max: 60, height: 250 } : { labels: tr.map((x) => x.m), series: [{ name: short(ids[0]), values: np.trend.map((x) => x.v), color: 'var(--brand)' }, { name: 'Group', values: tr.map((x) => x.v), color: 'var(--ink-3)' }], min: 20, max: 60, height: 250 });

    const th = pg.body.querySelector('#fb-th');
    if (grp) {
      th.innerHTML = `<div class="twrap"><table class="tbl fb-hm"><thead><tr><th>Theme</th>${all.map((id) => `<th class="c">${V.esc(S(id).code)}</th>`).join('')}<th class="c">Group</th></tr></thead><tbody>${THEMES.map(([k, l]) => `<tr><td><b style="font-weight:540">${l}</b></td>${all.map((id) => { const v = themeOf(id, k); const d = v - prevTheme(id, k); return `<td class="c"><span class="fb-cell" style="background:${heatBg(v, 3.2, 4.5)}" data-tip="${V.esc(`${short(id)} · ${l}: ${v.toFixed(1)} (${d >= 0 ? '+' : ''}${d.toFixed(1)} vs last term)`)}">${v.toFixed(1)}</span></td>`; }).join('')}<td class="c"><b class="num">${themeScope(k, all).toFixed(1)}</b></td></tr>`).join('')}</tbody></table></div>`;
    } else {
      V.chart.hbar(th, { items: V.sortBy(THEMES.map(([k, l]) => ({ k, l, v: themeOf(ids[0], k), d: themeOf(ids[0], k) - prevTheme(ids[0], k) })), (x) => x.v).map((x) => ({ label: x.l, sub: `${x.d >= 0 ? '+' : '−'}${Math.abs(x.d).toFixed(1)} vs last term`, value: x.v, display: x.v.toFixed(1), color: x.v >= 4.2 ? 'var(--good)' : x.v >= 3.8 ? 'var(--s4)' : 'var(--s8)' })), max: 5 });
    }
    drawFix(pg.body.querySelector('#fb-fix'), ids);
    drawClusters(pg.body.querySelector('#fb-cl'), ids);
    V.bind(pg.body, {
      'fb-sw': (el) => V.setSchool(el.dataset.id),
      'fx-go': (el) => { const x = fixFirst(ids).find((y) => `${y.id}|${y.k}` === el.dataset.k); if (!x) return; fixAction(x); V.toast(`Action plan for **${x.l}** assigned to ${OWNER[x.k]}`, { tone: 'good' }); V.refresh(); },
      'fx-view': (el) => { const a = actionFor(el.dataset.k); if (a) planDrawer(a); },
      'cl-open': (el) => clusterDrawer(el.dataset.t, el.dataset.s, ids.length > 1 ? null : ids[0]),
    });
  }
  function drawFix(el, ids) {
    const full = fixFirst(ids); const seen = new Set(); const list = full.filter((x) => !seen.has(x.k) && seen.add(x.k)).slice(0, 4);
    list.forEach((x) => { x.also = full.slice(0, 12).filter((y) => y.k === x.k && y.id !== x.id && y.sc < 3.8).map((y) => short(y.id)); });
    el.innerHTML = `<div class="list">${list.map((x, i) => { const key = `${x.id}|${x.k}`; const a = actionFor(key); return `<div class="li fb-fx"><span class="fb-rk ${i === 0 ? 'one' : ''}">${i + 1}</span><div class="t"><b>${V.esc(x.l)}${ids.length > 1 ? ` <span class="muted" style="font-weight:450">· ${V.esc(short(x.id))}</span>` : ''}</b><small>${x.sc.toFixed(1)}/5${Math.abs(x.d) >= 0.05 ? ` · ${x.d > 0 ? '+' : '−'}${Math.abs(x.d).toFixed(1)} vs last term` : ''} · worth about +${x.lift} NPS${x.also && x.also.length ? ` · also weak at ${V.esc(x.also.join(', '))}` : ''}</small><small class="fb-plan">${V.esc(FIX[x.k])}</small></div>${a ? `<button type="button" class="badge b-good fb-ab" data-act="fx-view" data-k="${key}"><i></i>Plan · ${V.esc(a.owner)}</button>` : B('Create plan', { kind: 'soft', size: 'xs', icon: 'target', act: 'fx-go', attrs: `data-k="${key}"` })}</div>`; }).join('')}</div>`;
  }
  function clusters(ids, role = 'Parent') {
    const set = new Set(ids); const cm = V.db.all('fbComments').filter((c) => c.role === role && set.has(c.schoolId));
    const g = V.groupBy(cm, (c) => `${c.theme}|${pol(c)}`);
    return { total: cm.length, list: V.sortBy(Object.entries(g).map(([k, l]) => { const [t, s] = k.split('|'); return { t, s, l, n: l.length }; }), (x) => x.n, -1) };
  }
  function drawClusters(el, ids) {
    const { total, list } = clusters(ids); const neg = list.filter((x) => x.s === 'neg').slice(0, 4); const pos = list.filter((x) => x.s === 'pos').slice(0, 2);
    el.innerHTML = [...neg, ...pos].map((x) => { const seen = new Set(); const qs = V.sortBy(x.l, (c) => c.at, -1).filter((c) => !seen.has(c.text) && seen.add(c.text)).slice(0, 2); return `<div class="fb-cr clk" data-act="cl-open" data-t="${x.t}" data-s="${x.s}"><div class="fb-ch"><span class="fb-dot ${x.s}"></span><b>${V.esc(HEAD[x.t][x.s])}</b>${V.ui.badge(TL[x.t], x.s === 'neg' ? 'bad' : 'good', { dot: false })}</div><div class="fb-cm">${x.n} comment${x.n > 1 ? 's' : ''} · ${pc(x.n / (total || 1))} of all comments</div>${qs.map((c) => `<p class="fb-q">“${V.esc(c.text)}”<small>${V.esc(c.who)}${ids.length > 1 ? ' · ' + V.esc(short(c.schoolId)) : ''}</small></p>`).join('')}</div>`; }).join('') || V.ui.empty('No comments yet', 'message');
  }
  function clusterDrawer(theme, sent, sid) {
    const ids = sid ? [sid] : sids(); const set = new Set(ids);
    const list = V.sortBy(V.db.all('fbComments').filter((c) => c.role === 'Parent' && c.theme === theme && set.has(c.schoolId) && pol(c) === sent), (c) => c.at, -1);
    const x = fixFirst(ids).find((y) => y.k === theme) || { id: ids[0], k: theme, l: TL[theme], sc: themeScope(theme, ids), d: 0, lift: 2 };
    V.ui.drawer({ title: HEAD[theme][sent], sub: `${TL[theme]} · ${list.length} comment${list.length === 1 ? '' : 's'} · ${sid ? short(sid) : V.isGroup() ? 'all campuses' : short(ids[0])}`,
      body: `${sent === 'neg' ? `<div class="ai-box fb-sug"><div class="row gap-s"><span class="orb sm"></span><b>Suggested fix</b></div><p id="fb-sg"></p></div>` : ''}<div class="list fb-cmt">${list.map((c) => `<div class="li"><span class="fb-dot ${pol(c)}"></span><div class="t"><b style="font-weight:450;white-space:normal">“${V.esc(c.text)}”</b><small>${V.esc(c.who)} · ${V.esc(short(c.schoolId))} · scored ${c.score}/10 · ${V.fmt.rel(c.at)}</small></div></div>`).join('')}</div>`,
      actions: sent === 'neg' ? [{ label: 'Export', kind: 'ghost', icon: 'download', keepOpen: true, onClick: () => { csv(`${theme}-comments`, ['Campus', 'Who', 'Score', 'Comment'], list.map((c) => [short(c.schoolId), c.who, c.score, c.text])); } }, { label: actionFor(`${x.id}|${theme}`) ? 'Plan exists' : 'Create action plan', icon: 'target', onClick: () => { fixAction(x); V.toast(`Action plan assigned to ${OWNER[theme]}`, { tone: 'good' }); V.refresh(); } }] : [{ label: 'Share with staff', icon: 'send', onClick: () => { V.log(`Shared ${list.length} positive comments on ${TL[theme].toLowerCase()} with staff`, { module: M }); V.toast('Shared with staff — good news travels', { tone: 'good' }); } }],
      onOpen: (api) => { const p = api.el.querySelector('#fb-sg'); if (p) V.ai.typewrite(p, V.md(`**${FIX[theme]}.** Owner: ${OWNER[theme]}. Expected lift: about +${x.lift} NPS within a term if parents see the change.`)); },
    });
  }
  function planDrawer(a) {
    V.ui.drawer({ title: a.label, sub: `Action plan · owner ${a.owner} · due ${V.fmt.date(a.due, 'short')}`, body: `<div class="ai-box"><b>Plan</b><p>${V.esc(a.plan || '')}</p></div>${a.tickets ? `<p class="muted mt">Linked tickets: ${a.tickets.map(V.esc).join(', ')}</p>` : ''}<div class="mt">${V.ui.timeline([{ time: V.fmt.dt(a.at), title: 'Plan created', text: `Assigned to ${a.owner}` }, ...(a.done ? [{ time: V.fmt.dt(a.done), title: 'Marked done', tone: 'good' }] : [])])}</div>`,
      actions: a.status === 'Done' ? [] : [{ label: 'Remind owner', kind: 'soft', icon: 'send', onClick: () => { V.log(`Reminder sent to ${a.owner} about “${a.label}”`, { module: M, schoolId: a.schoolId }); V.toast(`Reminder sent to ${a.owner}`, { tone: 'info' }); } }, { label: 'Mark done', icon: 'check', onClick: () => { const l = actions(); const x = l.find((y) => y.id === a.id); if (x) { x.status = 'Done'; x.done = nowMs(); } V.kvSet('fbActions', l); V.log(`Action plan done: ${a.label}`, { module: M, schoolId: a.schoolId }); V.toast('Marked done — tell parents what changed', { tone: 'good' }); V.refresh(); } }] });
  }
  function csv(name, head, rows) {
    const txt = [head, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = `${name}-${V.iso(V.today)}.csv`; a.click();
    V.log(`Exported ${name} (${rows.length} rows)`, { module: M }); V.toast(`CSV downloaded — ${rows.length} rows`, { tone: 'good' });
  }

  /* --------------------------------------------------------------- surveys */
  function remind(s) { const gain = Math.round((s.sent - s.responses) * 0.24); s.responses += gain; s.reminded = (s.reminded || 0) + 1; V.save(); V.log(`Survey reminder sent: ${s.title} → ${V.fmt.num(s.sent - s.responses + gain)} non-respondents (${s.langs.join(', ')})`, { module: M, schoolId: s.schoolId }); }
  function launch(s) { s.status = 'Live'; s.launched = nowMs(); s.closes = V.at(18, 0, 7); s.sent = AUDM[s.audience].n(s.schoolId ? [s.schoolId] : V.schools().map((x) => x.id)); s.responses = Math.round(s.sent * 0.08); V.save(); V.log(`Survey launched: ${s.title} → ${V.fmt.num(s.sent)} (${AUDM[s.audience].label}, ${s.langs.join(' & ')})`, { module: M, schoolId: s.schoolId }); V.notify({ title: `Survey live · ${s.title}`, text: `Sent to ${V.fmt.num(s.sent)} via ${s.channel}. Closes ${V.fmt.date(s.closes, 'short')}.`, tone: 'good', icon: 'send', href: 'feedback/surveys', schoolId: s.schoolId }); }
  function closeSurvey(s, share) { s.status = 'Closed'; s.closes = nowMs(); V.save(); V.log(`Survey closed${share ? ' and results shared' : ''}: ${s.title} (${V.fmt.num(s.responses)} responses)`, { module: M, schoolId: s.schoolId }); if (share) V.notify({ title: `Results shared · ${s.title}`, text: `${V.fmt.num(s.responses)} responses · summary sent to ${AUDM[s.audience].label.toLowerCase()}.`, tone: 'good', icon: 'chart', href: 'feedback/surveys', schoolId: s.schoolId }); }
  const svTone = { Live: 'good', Closed: 'neutral', Draft: 'warn', Scheduled: 'info' };
  function tSurveys(pg) {
    const rows = V.db.all('surveys').filter(inScope); const live = rows.filter((s) => s.status === 'Live'); const withR = rows.filter((s) => s.sent && s.responses);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Live surveys', value: live.length, sub: `${rows.filter((s) => s.status === 'Scheduled' || s.status === 'Draft').length} drafted or scheduled`, icon: 'send' },
      { label: 'Average response', value: V.sum(withR, (s) => s.responses) / (V.sum(withR, (s) => s.sent) || 1), fmt: 'pct', sub: 'across surveys this term', icon: 'message' },
      { label: 'Responses this term', value: V.sum(rows, (s) => s.responses), sub: 'parents, students and staff', icon: 'users' },
      { label: 'Languages', value: new Set(rows.flatMap((s) => s.langs)).size, sub: [...new Set(rows.flatMap((s) => s.langs))].join(', '), icon: 'globe' },
    ])}
    ${V.ui.panel({ cls: 'mt', title: 'Surveys', sub: 'Click a survey for results', right: B('New survey', { kind: 'brand', size: 'sm', icon: 'plus', act: 'sv-new' }), flush: true, body: '<div id="fb-sv"></div>' })}`;
    V.ui.table(pg.body.querySelector('#fb-sv'), {
      rows: V.sortBy(rows, (s) => ({ Live: 0, Scheduled: 1, Draft: 2, Closed: 3 }[s.status] * 1e13 - (s.launched || s.closes)), 1), pageSize: 10, searchKeys: ['title'], search: 'Search surveys…',
      filters: [{ key: 'status', label: 'Any status', options: ['Live', 'Scheduled', 'Draft', 'Closed'] }, { key: 'kind', label: 'Any audience', options: ['Parent', 'Student', 'Staff'] }],
      onRow: (s) => (s.status === 'Draft' ? builder(s) : surveyDrawer(s)),
      columns: [
        { key: 'title', label: 'Survey', render: (s) => `<b style="font-weight:560">${V.esc(s.title)}</b><div class="muted" style="font-size:12px">${s.questions.length} questions · ${V.esc(s.langs.join(', '))}${s.anonymous ? ' · anonymous' : ''}</div>` },
        { key: 'audience', label: 'Audience', render: (s) => `${V.esc(AUDM[s.audience].label)}<div class="muted" style="font-size:12px">${V.esc(s.schoolId ? short(s.schoolId) : 'All campuses')} · ${V.fmt.num(s.sent)}</div>` },
        { key: 'status', label: 'Status', render: (s) => V.ui.badge(s.status, svTone[s.status]) },
        { key: 'rate', label: 'Response', sort: (s) => (s.sent ? s.responses / s.sent : 0), render: (s) => (s.responses ? `<div class="fb-rr">${V.ui.progress(s.responses / s.sent, { tone: s.responses / s.sent >= 0.55 ? 'good' : s.responses / s.sent >= 0.4 ? 'warn' : 'bad', w: 90 })}<span class="num">${pc(s.responses / s.sent)}</span></div><div class="muted" style="font-size:12px">${V.fmt.num(s.responses)} answered</div>` : '<span class="muted">—</span>') },
        { key: 'closes', label: 'Closes', sort: (s) => s.closes, render: (s) => `<span class="ink2">${s.status === 'Draft' ? 'not launched' : s.status === 'Scheduled' ? 'opens ' + V.fmt.date(s.launched, 'short') : V.fmt.date(s.closes, 'short')}</span>` },
        { key: 'x', label: '', align: 'r', render: (s) => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${s.status === 'Live' ? B('Remind', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="remind"' }) + B('Close', { kind: 'ghost', size: 'xs', attrs: 'data-ract="close"' }) : s.status === 'Draft' || s.status === 'Scheduled' ? B('Launch now', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="launch"' }) : B('Results', { kind: 'ghost', size: 'xs', icon: 'chart', attrs: 'data-ract="view"' })}</div>` },
      ],
      actions: {
        remind: (s) => { remind(s); V.toast(`Reminder sent for **${s.title}**`, { tone: 'good' }); V.refresh(); },
        close: async (s) => { if (!(await V.ui.confirm({ title: `Close “${s.title}”?`, text: `${V.fmt.num(s.responses)} of ${V.fmt.num(s.sent)} have answered. Late answers will not be counted.`, yes: 'Close survey' }))) return; closeSurvey(s); V.toast('Survey closed', { tone: 'info' }); V.refresh(); },
        launch: (s) => { launch(s); V.toast(`**${s.title}** is live — sent to ${V.fmt.num(s.sent)}`, { tone: 'good' }); V.refresh(); },
        view: (s) => surveyDrawer(s),
      },
    });
    V.bind(pg.body, { 'sv-new': () => builder() });
  }
  /** Deterministic result summary for a question. */
  function qResult(s, q, i) {
    const r = V.seeded(V.hash(`svq|${s.id}|${i}`)); const ids = s.schoolId ? [s.schoolId] : V.schools().map((x) => x.id);
    if (q.type === 'nps') { const n = s.kind === 'Staff' ? enpsScope(ids) : npsOf(s.schoolId); const v = s.kind === 'Staff' ? n.enps : n.nps; const m = mix(v); return { v, m }; }
    if (q.type === 'rating') { const mean = q.th ? themeScope(q.th, ids) : r.float(3.4, 4.3); const d = [1, 2, 3, 4, 5].map((k) => Math.exp(-Math.pow(k - mean, 2) / 1.1)); const t = V.sum(d); return { mean, dist: d.map((x) => x / t) }; }
    if (q.type === 'mcq') { const opts = String(q.opts || 'Yes, No').split(',').map((x) => x.trim()).filter(Boolean); const w = opts.map(() => r.float(0.5, 2)); const t = V.sum(w); return { opts: V.sortBy(opts.map((o, k) => ({ o, p: w[k] / t })), (x) => x.p, -1) }; }
    const pool = V.db.all('fbComments').filter((c) => (q.th ? c.theme === q.th : true) && (s.kind === 'Staff' ? c.role === 'Staff' : c.role === 'Parent') && ids.includes(c.schoolId)); return { quotes: r.sample(pool, Math.min(3, pool.length)) };
  }
  function surveyDrawer(s) {
    const rate = s.sent ? s.responses / s.sent : 0;
    const body = `<div class="fb-svh"><div>${V.chart.ring(rate, { size: 86, stroke: 9, label: pc(rate), color: rate >= 0.55 ? 'var(--good)' : rate >= 0.4 ? 'var(--s4)' : 'var(--s8)' })}</div><div><b>${V.fmt.num(s.responses)} of ${V.fmt.num(s.sent)}</b> responded<div class="muted">${V.esc(AUDM[s.audience].label)} · ${V.esc(s.schoolId ? short(s.schoolId) : 'all campuses')} · ${V.esc(s.channel)}</div><div class="muted">${s.launched ? `Opened ${V.fmt.date(s.launched, 'short')} · ` : ''}${s.status === 'Live' ? 'closes' : 'closed'} ${V.fmt.date(s.closes, 'short')}${s.anonymous ? ' · anonymous' : ''}</div></div></div>
      ${s.responses ? s.questions.map((q, i) => { const x = qResult(s, q, i); return `<div class="fb-qr"><div class="fb-qh"><span class="muted">Q${i + 1} · ${QTL[q.type]}</span><b>${V.esc(q.t)}</b></div>${q.type === 'nps' ? `<div class="fb-npr"><div class="fb-stk"><i style="width:${(x.m.det * 100).toFixed(1)}%;background:var(--s8)"></i><i style="width:${(x.m.pas * 100).toFixed(1)}%;background:var(--line-2)"></i><i style="width:${(x.m.pro * 100).toFixed(1)}%;background:var(--good)"></i></div><div class="v"><b class="num">${x.v > 0 ? '+' : ''}${x.v}</b></div></div>` : q.type === 'rating' ? `<div class="fb-dist">${x.dist.map((p, k) => `<div><i style="height:${Math.max(3, p * 120)}px;background:${k <= 1 ? 'var(--s8)' : k === 2 ? 'var(--line-2)' : 'var(--good)'}"></i><small>${k + 1}</small></div>`).join('')}<b class="num">${x.mean.toFixed(1)}<small> / 5</small></b></div>` : q.type === 'mcq' ? x.opts.map((o) => `<div class="fb-mc"><span>${V.esc(o.o)}</span>${V.ui.progress(o.p, { w: 140 })}<b class="num">${pc(o.p)}</b></div>`).join('') : x.quotes.map((c) => `<p class="fb-q">“${V.esc(c.text)}”<small>${V.esc(c.who)}</small></p>`).join('') || '<p class="muted">No text answers yet</p>'}</div>`; }).join('') : `<div class="mt">${V.ui.empty(s.status === 'Draft' ? 'Not launched yet' : 'No responses yet', 'message')}</div>`}`;
    const acts = [];
    if (s.responses) acts.push({ label: 'Export CSV', kind: 'ghost', icon: 'download', keepOpen: true, onClick: () => csv(s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), ['Question', 'Type', 'Result'], s.questions.map((q, i) => { const x = qResult(s, q, i); return [q.t, QTL[q.type], q.type === 'nps' ? x.v : q.type === 'rating' ? x.mean.toFixed(2) : q.type === 'mcq' ? x.opts.map((o) => `${o.o} ${pc(o.p)}`).join('; ') : x.quotes.map((c) => c.text).join(' | ')]; })) });
    if (s.status === 'Live') acts.push({ label: 'Send reminder', kind: 'soft', icon: 'send', onClick: () => { remind(s); V.toast('Reminder sent', { tone: 'good' }); V.refresh(); } });
    if (s.status === 'Closed' && !s.shared) acts.push({ label: 'Share results', icon: 'send', onClick: () => { s.shared = true; V.save(); V.log(`Survey results shared: ${s.title}`, { module: M, schoolId: s.schoolId }); V.toast(`Results summary sent to ${AUDM[s.audience].label.toLowerCase()}`, { tone: 'good' }); } });
    if (s.status === 'Draft' || s.status === 'Scheduled') acts.push({ label: 'Launch now', icon: 'send', onClick: () => { launch(s); V.toast(`**${s.title}** is live`, { tone: 'good' }); V.refresh(); } });
    V.ui.drawer({ title: s.title, sub: `${s.kind} survey · ${s.questions.length} questions · ${s.langs.join(', ')}`, body, size: 'wide', actions: acts });
  }

  function builder(edit) {
    const ids = V.schools().map((x) => x.id);
    const st = edit ? { title: edit.title, audience: edit.audience, schoolId: edit.schoolId || '', langs: [...edit.langs], anonymous: edit.anonymous, days: 7, qs: edit.questions.map((q) => Object.assign({}, q)) } : { title: '', audience: 'parents', schoolId: V.isGroup() ? '' : V.state.ui.school, langs: ['English', 'Hindi'], anonymous: false, days: 7, qs: [] };
    const reach = () => AUDM[st.audience].n(st.schoolId ? [st.schoolId] : ids);
    const qRow = (q, i) => `<div class="fb-bq" data-i="${i}"><span class="fb-bn">${i + 1}</span><select class="sel" data-q="type">${QTYPES.map(([v, l]) => `<option value="${v}" ${q.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="fb-bt"><input class="inp" data-q="t" value="${V.esc(q.t)}" placeholder="Question text">${q.type === 'mcq' ? `<input class="inp" data-q="opts" value="${V.esc(q.opts || '')}" placeholder="Options, comma separated">` : ''}</div>${B('', { kind: 'ghost', size: 'xs', icon: 'x', act: 'bq-rm', tip: 'Remove', attrs: `data-i="${i}"` })}</div>`;
    const api = V.ui.modal({
      title: edit ? `Edit “${edit.title}”` : 'New survey', sub: 'Describe what you want to learn — Vidyora AI drafts the questions', size: 'lg',
      body: `<div class="voice-fill"><span class="orb md"></span><div class="t"><b>Describe it by voice</b><span class="vf-note">Try: “Survey parents of bus users about evening delays, in Hindi and English”</span></div>${B('Speak', { kind: 'brand', size: 'sm', icon: 'mic', act: 'bd-mic' })}</div>
        <div class="fgrid">
          <div class="f span2"><label>Title <em>*</em></label><input class="inp" id="bd-title" value="${V.esc(st.title)}" placeholder="e.g. Transport experience — December"></div>
          <div class="f"><label>Audience</label><select class="sel" id="bd-aud">${AUD.map((a) => `<option value="${a.id}" ${a.id === st.audience ? 'selected' : ''}>${V.esc(a.label)}</option>`).join('')}</select></div>
          <div class="f"><label>Campus</label><select class="sel" id="bd-sch"><option value="">All campuses</option>${V.schools().map((x) => `<option value="${x.id}" ${x.id === st.schoolId ? 'selected' : ''}>${V.esc(x.short)}</option>`).join('')}</select></div>
          <div class="f span2"><label>Languages</label><div class="f-chips" id="bd-lang">${LANGS.map((l) => `<button type="button" class="chip ${st.langs.includes(l) ? 'on' : ''}" data-act="bd-lang" data-l="${l}">${l}</button>`).join('')}</div></div>
          <div class="f"><label>Open for</label><select class="sel" id="bd-days">${[3, 7, 14].map((d) => `<option value="${d}" ${d === st.days ? 'selected' : ''}>${d} days</option>`).join('')}</select></div>
          <div class="f"><label>Responses</label><label class="row" style="height:40px;cursor:pointer" data-act="bd-anon"><span class="toggle ${st.anonymous ? 'on' : ''}" id="bd-anon"></span><span class="ink2">Anonymous</span></label></div>
        </div>
        <div class="fb-bh"><b>Questions</b><span class="muted" id="bd-cnt"></span><span class="grow"></span>${B('Suggest with AI', { kind: 'ai', size: 'sm', icon: 'sparkles', act: 'bd-ai' })}${B('Add question', { kind: 'soft', size: 'sm', icon: 'plus', act: 'bd-add' })}</div>
        <div id="bd-qs"></div>
        <p class="muted fb-reach" id="bd-reach"></p>`,
      actions: [{ label: 'Save draft', kind: 'ghost', keepOpen: true, onClick: (m) => save(m, false) }, { label: 'Launch survey', kind: 'primary', icon: 'send', keepOpen: true, onClick: (m) => save(m, true) }],
      onOpen: (m) => {
        const $ = (s) => m.el.querySelector(s);
        const sync = () => { st.title = $('#bd-title').value.trim(); st.audience = $('#bd-aud').value; st.schoolId = $('#bd-sch').value; st.days = +$('#bd-days').value; m.el.querySelectorAll('.fb-bq').forEach((row) => { const q = st.qs[+row.dataset.i]; if (!q) return; q.type = row.querySelector('[data-q="type"]').value; q.t = row.querySelector('[data-q="t"]').value; const o = row.querySelector('[data-q="opts"]'); if (o) q.opts = o.value; }); };
        const draw = () => { $('#bd-qs').innerHTML = st.qs.length ? st.qs.map(qRow).join('') : `<div class="fb-bempty">No questions yet — <b>Suggest with AI</b> drafts them from the title and audience.</div>`; $('#bd-cnt').textContent = st.qs.length ? `${st.qs.length} · about ${Math.max(1, Math.round(st.qs.length * 0.4))} min to answer` : ''; drawReach(); };
        const drawReach = () => { $('#bd-reach').innerHTML = `Goes to about <b>${V.fmt.num(reach())}</b> ${AUDM[st.audience].kind === 'Parent' ? 'families' : AUDM[st.audience].kind === 'Student' ? 'students' : 'staff'} in ${st.langs.join(' and ') || 'English'} via ${AUDM[st.audience].kind === 'Staff' ? 'e-mail and the staff app' : AUDM[st.audience].kind === 'Student' ? 'the student app on school devices' : 'the parent app and WhatsApp'}.`; };
        const suggest = async (src) => { sync(); const b = $('[data-act="bd-ai"]'); b.classList.add('busy'); await V.ai.think(450, 800); if (!m.el.isConnected) return; const add = suggestFor(`${src || ''} ${st.title} ${st.audience === 'staff' || st.audience === 'teachers' ? 'staff' : ''} ${st.audience === 'boarders' ? 'boarding' : ''} ${st.audience === 'transport' ? 'transport' : ''} ${st.audience === 'newfam' ? 'new' : ''}`); for (const q of add) { if (!m.el.isConnected) return; if (st.qs.some((x) => x.t === q.t)) continue; st.qs.push(q); draw(); await V.sleep(140); } b.classList.remove('busy'); V.toast(`AI drafted ${add.length} questions — edit anything`, { tone: 'ai' }); };
        V.bind(m.el, {
          'bd-add': () => { sync(); st.qs.push({ type: 'rating', t: '', th: null, opts: null }); draw(); const last = m.el.querySelector('.fb-bq:last-child [data-q="t"]'); if (last) last.focus(); },
          'bq-rm': (el) => { sync(); st.qs.splice(+el.dataset.i, 1); draw(); },
          'bd-ai': () => suggest(),
          'bd-lang': (el) => { el.classList.toggle('on'); st.langs = [...m.el.querySelectorAll('#bd-lang .chip.on')].map((x) => x.dataset.l); drawReach(); },
          'bd-anon': () => { st.anonymous = !st.anonymous; $('#bd-anon').classList.toggle('on', st.anonymous); },
          'bd-mic': async () => {
            const t = await V.voice.capture({ title: 'Describe the survey', hint: 'Who should answer, about what, in which languages', sample: 'Survey parents of bus users about evening delays in Hindi and English' }); if (!t) return;
            const low = t.toLowerCase();
            const aud = /staff|teacher/.test(low) ? (/teacher/.test(low) ? 'teachers' : 'staff') : /student|bachch|children|kids/.test(low) && !/parent/.test(low) ? 'students' : /bus|transport/.test(low) ? 'transport' : /board|hostel/.test(low) ? 'boarders' : /new (famil|parent|admission)/.test(low) ? 'newfam' : 'parents';
            $('#bd-aud').value = aud; const cs = V.schools().find((x) => low.includes(x.short.toLowerCase())); if (cs) $('#bd-sch').value = cs.id;
            const topic = (low.match(/about ([a-z ]+?)(?: in | for | by |$)/) || [])[1];
            if (!$('#bd-title').value) $('#bd-title').value = topic ? `${topic.charAt(0).toUpperCase() + topic.slice(1)} — ${V.MONTHS[V.today.getMonth()]} survey` : `${AUDM[aud].label} survey — ${V.MONTHS[V.today.getMonth()]}`;
            LANGS.forEach((l) => { const on = low.includes(l.toLowerCase()) || (l === 'Hindi' && /hindi|हिंदी/.test(low)); const c = m.el.querySelector(`#bd-lang [data-l="${l}"]`); if (c && on) c.classList.add('on'); });
            st.langs = [...m.el.querySelectorAll('#bd-lang .chip.on')].map((x) => x.dataset.l);
            if (/anonym|naam nahi|without name/.test(low)) { st.anonymous = true; $('#bd-anon').classList.add('on'); }
            suggest(t);
          },
        });
        ['#bd-aud', '#bd-sch'].forEach((s) => $(s).addEventListener('change', () => { sync(); drawReach(); }));
        m.el.addEventListener('input', (e) => { if (e.target.closest('.fb-bq')) sync(); });
        m.el.addEventListener('change', (e) => { if (e.target.matches('[data-q="type"]')) { sync(); draw(); } });
        draw();
        if (!edit) setTimeout(() => { const t = $('#bd-title'); if (t) t.focus(); }, 60);
      },
    });
    function save(m, go) {
      const $ = (s) => m.el.querySelector(s);
      st.title = $('#bd-title').value.trim(); st.audience = $('#bd-aud').value; st.schoolId = $('#bd-sch').value; st.days = +$('#bd-days').value;
      m.el.querySelectorAll('.fb-bq').forEach((row) => { const q = st.qs[+row.dataset.i]; if (!q) return; q.type = row.querySelector('[data-q="type"]').value; q.t = row.querySelector('[data-q="t"]').value.trim(); const o = row.querySelector('[data-q="opts"]'); if (o) q.opts = o.value; });
      const qs = st.qs.filter((q) => q.t);
      if (!st.title) { $('#bd-title').closest('.f').classList.add('err'); V.toast('Give the survey a title', { tone: 'warn' }); return false; }
      if (go && !qs.length) { V.toast('Add at least one question — or let AI suggest some', { tone: 'warn' }); return false; }
      const a = AUDM[st.audience]; const rec = edit || V.db.add('surveys', { kind: a.kind, status: 'Draft', launched: null, sent: 0, responses: 0, by: V.role().name });
      Object.assign(rec, { title: st.title, audience: st.audience, kind: a.kind, schoolId: st.schoolId || null, langs: st.langs.length ? st.langs : ['English'], anonymous: st.anonymous, questions: qs, channel: a.kind === 'Staff' ? 'E-mail + staff app' : a.kind === 'Student' ? 'Student app (school devices)' : 'Parent app + WhatsApp', sent: a.n(st.schoolId ? [st.schoolId] : ids), closes: V.at(18, 0, st.days) });
      if (go) { launch(rec); rec.closes = V.at(18, 0, st.days); V.save(); V.toast(`**${rec.title}** is live — sent to ${V.fmt.num(rec.sent)}`, { tone: 'good' }); }
      else { V.save(); V.log(`Survey draft saved: ${rec.title}`, { module: M, schoolId: rec.schoolId }); V.toast('Draft saved', { tone: 'info' }); }
      m.close(); if (V.router.current && V.router.current.id === M) V.refresh();
      return false;
    }
    return api;
  }

  /* ------------------------------------------------------------ grievances */
  const lvBadge = (g) => V.ui.badge(LEVELS[g.level][0], ['neutral', 'info', 'warn', 'bad'][g.level], { dot: false });
  const slaCell = (g) => { if (!ACTIVE(g)) { const met = g.resolvedAt - g.levelAt <= LEVELS[g.level][1] * 3600e3; return `<span class="${met ? 'good-t' : 'muted'}">${met ? 'SLA met' : 'Closed after SLA'}</span><div class="muted" style="font-size:12px">resolved ${V.fmt.rel(g.resolvedAt)}</div>`; } const h = slaLeft(g); return `<span class="fb-sla ${h < 0 ? 'bad' : h < 8 ? 'warn' : ''}">${h < 0 ? `Breached ${fmtH(-h)}` : `${fmtH(h)} left`}</span><div class="muted" style="font-size:12px">of ${LEVELS[g.level][1]}h at this level</div>`; };
  const stTone = { Open: 'info', 'In progress': 'warn', Resolved: 'good' };
  function tGrv(pg, ctx) {
    const all = V.db.scope('grievances', () => true); const live = all.filter(ACTIVE); const done = all.filter((g) => !ACTIVE(g));
    const lvF = ctx.query.level != null && ctx.query.level !== '' ? +ctx.query.level : null;
    const avgRes = V.avg(done, (g) => (g.resolvedAt - g.at) / 864e5); const rated = done.filter((g) => g.csat);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Open', value: live.length, sub: `${live.filter((g) => g.status === 'Open').length} not yet picked up`, icon: 'flag' },
      { label: 'Past SLA', value: live.filter((g) => slaLeft(g) < 0).length, sub: `${live.filter((g) => slaLeft(g) >= 0 && slaLeft(g) < 8).length} more within 8 hours`, icon: 'clock' },
      { label: 'Average resolution', value: avgRes.toFixed(1), suffix: 'days', sub: `${done.length} resolved in 30 days`, icon: 'check-circle' },
      { label: 'Closure rating', value: V.avg(rated, (g) => g.csat).toFixed(1), suffix: '/ 5', sub: `${rated.length} of ${done.length} rated by parents`, icon: 'star' },
    ])}
    ${V.ui.panel({ cls: 'mt', title: 'Escalation ladder', sub: 'Unresolved grievances move up automatically when the SLA at a level runs out · safety and bullying start at principal', body: `<div class="fb-lad">${LEVELS.map(([l, h], i) => { const at = live.filter((g) => g.level === i); const br = at.filter((g) => slaLeft(g) < 0).length; return `<button type="button" class="fb-st ${lvF === i ? 'on' : ''}" data-act="lv" data-l="${i}"><span class="n">${i + 1}</span><div><b>${l}</b><small>SLA ${h}h</small></div><div class="c"><b class="num">${at.length}</b><small class="${br ? 'bad-t' : 'muted'}">${br ? `${br} breached` : 'on time'}</small></div></button>`; }).join(`<span class="fb-arr">${V.icon('chevron-right', 16)}</span>`)}</div>` })}
    ${V.ui.panel({ cls: 'mt', title: lvF != null ? `Grievances at ${LEVELS[lvF][0].toLowerCase()} level` : 'All grievances', sub: lvF != null ? 'Filtered from the ladder' : 'Newest first · click to open', right: (lvF != null ? B('Show all', { kind: 'ghost', size: 'sm', icon: 'x', act: 'lv-clear' }) : '') + B('Log grievance', { kind: 'brand', size: 'sm', icon: 'plus', act: 'gv-new' }), flush: true, body: '<div id="fb-gv"></div>' })}
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'By category', sub: 'Last 30 days · open and resolved', body: '<div id="fb-gc"></div>' })}
      ${V.ui.panel({ title: 'Loop closed', sub: 'Recently resolved, with the parent’s rating', flush: true, body: `<div class="list">${V.sortBy(done, (g) => g.resolvedAt, -1).slice(0, 5).map((g) => `<div class="li clk" data-act="gv-open" data-id="${g.id}"><span class="ico ${g.csat >= 4 ? 'good' : g.csat ? 'warn' : ''}">${V.icon(g.csat ? 'star' : 'clock', 15)}</span><div class="t"><b>${V.esc(g.no)} · ${V.esc(g.title)}</b><small>${V.esc(short(g.schoolId))} · resolved in ${fmtH((g.resolvedAt - g.at) / 3600e3)} by ${V.esc(g.owner)}</small></div><span class="${g.csat ? 'num' : 'muted'}" style="font-size:13px">${g.csat ? `${g.csat}/5` : 'awaiting'}</span></div>`).join('')}</div>` })}
    </div>`;
    const rows = lvF != null ? live.filter((g) => g.level === lvF) : all;
    V.ui.table(pg.body.querySelector('#fb-gv'), {
      rows: V.sortBy(rows, (g) => (ACTIVE(g) ? 1e13 : 0) + g.at, -1), pageSize: 10, searchKeys: ['no', 'title', 'raisedBy', 'category'], search: 'Search ticket, parent or issue…',
      filters: [{ key: 'category', label: 'Any category', options: CATS }, { key: 'st', label: 'Open & resolved', options: [{ value: 'open', label: 'Open only' }, { value: 'breach', label: 'Past SLA' }, { value: 'done', label: 'Resolved' }], test: (g, v) => (v === 'open' ? ACTIVE(g) : v === 'done' ? !ACTIVE(g) : ACTIVE(g) && slaLeft(g) < 0) }, ...(V.isGroup() ? [{ key: 'schoolId', label: 'Any campus', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : [])],
      onRow: (g) => grvDrawer(g),
      columns: [
        { key: 'no', label: 'Ticket', sort: (g) => g.at, render: (g) => `<b style="font-weight:560">${V.esc(g.title)}</b><div class="muted" style="font-size:12px">${V.esc(g.no)} · ${V.esc(g.category)}${g.priority === 'High' ? ' · <span class="bad-t">high priority</span>' : ''} · ${V.fmt.rel(g.at)}</div>` },
        ...(V.isGroup() ? [{ key: 'schoolId', label: 'Campus', render: (g) => V.esc(short(g.schoolId)) }] : []),
        { key: 'raisedBy', label: 'Raised by', render: (g) => (g.category === 'Safety' && !canSeeSensitive() ? `<span class="badge b-bad"><i></i>Restricted</span>` : V.ui.who(g.raisedBy, `${g.cls ? 'Class ' + g.cls + ' · ' : ''}${g.channel}`)) },
        { key: 'level', label: 'With', sort: (g) => g.level, render: (g) => `${lvBadge(g)}<div class="muted" style="font-size:12px;margin-top:3px">${V.esc(g.owner)}</div>` },
        { key: 'sla', label: 'SLA', sort: (g) => (ACTIVE(g) ? slaLeft(g) : 1e6), render: slaCell },
        { key: 'status', label: 'Status', render: (g) => V.ui.badge(g.status, stTone[g.status]) },
        { key: 'x', label: '', align: 'r', render: (g) => (ACTIVE(g) && g.level < 3 ? B('Escalate', { kind: 'ghost', size: 'xs', icon: 'arrow-up', attrs: 'data-ract="esc"' }) : '') },
      ],
      actions: { esc: (g) => { if (escalate(g, 'escalated manually')) { V.toast(`**${g.no}** escalated to ${LEVELS[g.level][0].toLowerCase()}`, { tone: 'warn' }); V.refresh(); } } },
    });
    const cc = V.countBy ? V.countBy(all, (g) => g.category) : Object.fromEntries(Object.entries(V.groupBy(all, (g) => g.category)).map(([k, l]) => [k, l.length]));
    V.chart.hbar(pg.body.querySelector('#fb-gc'), { items: V.sortBy(Object.entries(cc), (x) => x[1], -1).map(([k, v]) => ({ label: k, sub: `${all.filter((g) => g.category === k && ACTIVE(g)).length} open`, value: v, display: String(v), color: k === 'Safety' || k === 'Bullying' ? 'var(--s8)' : 'var(--s1)' })) });
    V.bind(pg.body, { lv: (el) => V.go(`feedback/grievances?level=${lvF === +el.dataset.l ? '' : el.dataset.l}`), 'lv-clear': () => V.go('feedback/grievances'), 'gv-new': () => grievanceForm(), 'gv-open': (el) => { const g = V.db.get('grievances', el.dataset.id); if (g) grvDrawer(g); } });
  }
  function grvDrawer(g) {
    const restricted = g.category === 'Safety' && !canSeeSensitive();
    const s = V.db.get('students', g.studentId);
    let lang = 'en';
    const ladder = `<div class="fb-mini">${LEVELS.map(([l], i) => `<div class="${i < g.level ? 'past' : i === g.level ? 'cur' : ''}"><i></i><small>${l}</small></div>`).join('')}</div>`;
    const body = `${ladder}
      <div class="fb-gd"><div><small class="muted">Raised by</small>${restricted ? '<span class="badge b-bad"><i></i>Restricted</span>' : V.ui.who(g.raisedBy, `${s ? `Parent of ${s.name} · Class ${g.cls}` : 'Parent'} · ${g.channel}`)}</div><div><small class="muted">Now with</small><b>${V.esc(g.owner)}</b><div class="muted" style="font-size:12px">${LEVELS[g.level][0]} · ${ACTIVE(g) ? (slaLeft(g) < 0 ? `<span class="bad-t">SLA breached ${fmtH(-slaLeft(g))} ago</span>` : `${fmtH(slaLeft(g))} left on SLA`) : `resolved ${V.fmt.rel(g.resolvedAt)}`}</div></div></div>
      <div class="fb-det">${restricted ? `<span class="badge b-bad"><i></i>Restricted</span> Details are visible only to the POCSO committee and the principal.` : V.esc(g.detail)}</div>
      ${ACTIVE(g) ? `<div class="ai-box fb-sug"><div class="row gap-s"><span class="orb sm"></span><b>Suggested resolution</b></div><p id="gd-res"></p></div>
      ${restricted ? '' : `<div class="fb-rp"><div class="row" style="justify-content:space-between;margin-bottom:8px"><b>Reply to parent</b>${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिन्दी' }], 'en', 'gd-lang')}</div><textarea class="txt" id="gd-reply" rows="6"></textarea></div>`}` : ''}
      <h4 class="fb-h4">History</h4>${V.ui.timeline(V.sortBy(g.history, (h) => h.at, -1).map((h) => ({ time: V.fmt.dt(h.at), title: h.by, text: h.text })))}`;
    const actsL = ACTIVE(g) ? [
      ...(g.level < 3 ? [{ label: 'Escalate', kind: 'ghost', icon: 'arrow-up', onClick: () => { escalate(g, 'escalated from the ticket'); V.toast(`**${g.no}** escalated to ${LEVELS[g.level][0].toLowerCase()}`, { tone: 'warn' }); V.refresh(); } }] : []),
      ...(restricted ? [] : [{ label: 'Send reply', kind: 'soft', icon: 'send', onClick: (api) => { const tx = api.el.querySelector('#gd-reply'); g.history.push({ at: nowMs(), by: V.role().name, text: `Replied to parent on ${g.channel === 'E-mail' ? 'e-mail' : 'WhatsApp'} (${lang === 'hi' ? 'Hindi' : 'English'}): “${(tx ? tx.value : '').slice(0, 90)}…”` }); g.status = 'In progress'; V.save(); V.log(`Replied to ${g.raisedBy} on ${g.no}`, { module: M, schoolId: g.schoolId }); V.toast(`Reply sent to ${g.raisedBy}`, { tone: 'good' }); V.refresh(); } }]),
      { label: 'Resolve & close loop', icon: 'check', onClick: () => { g.status = 'Resolved'; g.resolvedAt = nowMs(); g.history.push({ at: nowMs(), by: V.role().name, text: `Resolved — ${RES[g.category].split('.')[0].toLowerCase()}` }, { at: nowMs() + 1000, by: 'Vidyora AI', text: 'Closure message sent with a one-tap rating request' }); V.save(); V.log(`Grievance ${g.no} resolved and closure message sent to ${g.raisedBy}`, { module: M, schoolId: g.schoolId }); V.notify({ title: `${g.no} resolved`, text: `${g.title} · ${short(g.schoolId)} · rating requested from parent`, tone: 'good', icon: 'check', href: 'feedback/grievances', schoolId: g.schoolId }); V.toast(`**${g.no}** resolved — rating requested`, { tone: 'good' }); V.refresh(); } },
    ] : [{ label: 'Reopen', kind: 'ghost', icon: 'refresh', onClick: () => { g.status = 'In progress'; g.resolvedAt = null; g.levelAt = nowT(); g.history.push({ at: nowMs(), by: V.role().name, text: 'Reopened' }); V.save(); V.log(`Grievance ${g.no} reopened`, { module: M, schoolId: g.schoolId }); V.toast(`**${g.no}** reopened`, { tone: 'warn' }); V.refresh(); } }];
    V.ui.drawer({ title: `${g.no} · ${g.title}`, sub: `${g.category} · ${short(g.schoolId)} · ${g.priority} priority · raised ${V.fmt.rel(g.at)}`, body, size: 'wide', actions: actsL,
      onOpen: (api) => {
        const res = api.el.querySelector('#gd-res'); const rp = api.el.querySelector('#gd-reply');
        const writeReply = async () => { if (!rp) return; rp.value = ''; const txt = fill(REPLY[lang][g.category] || REPLY.en[g.category], g); for (let i = 0; i <= txt.length; i += 6) { if (!rp.isConnected) return; rp.value = txt.slice(0, i); await V.sleep(10); } rp.value = txt; };
        (async () => { if (res) { await V.ai.think(300, 600); if (!res.isConnected) return; await V.ai.typewrite(res, V.esc(RES[g.category])); } writeReply(); })();
        V.bind(api.el, { 'gd-lang': (el) => { lang = el.dataset.v; api.el.querySelectorAll('[data-act="gd-lang"]').forEach((b) => b.classList.toggle('on', b === el)); writeReply(); } });
      } });
  }
  function grievanceForm(pre = {}) {
    const sch = V.activeSchoolId();
    V.ui.form({ title: 'Log a grievance', sub: 'From a call, walk-in or message — Vidyora routes it to the right person with an SLA', voiceSample: 'Parent Rakesh Sharma of class 7B called, bus route 9 late every evening, high priority, via phone',
      fields: [
        { key: 'raisedBy', label: 'Parent name', required: true, aliases: ['parent', 'parent name', 'father', 'mother', 'abhibhavak', 'naam', 'from'] },
        { key: 'cls', label: 'Class', placeholder: 'e.g. 7B', aliases: ['class', 'kaksha', 'of class'] },
        { key: 'schoolId', label: 'Campus', type: 'select', options: V.schools().map((s) => ({ value: s.id, label: s.short })), value: sch, required: true, aliases: ['campus', 'school', 'branch'] },
        { key: 'category', label: 'Category', type: 'select', options: CATS, aliases: ['category', 'about', 'type', 'baare mein'], hint: 'Leave blank — AI picks it from the details' },
        { key: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'], value: 'Medium', aliases: ['priority', 'urgent', 'zaroori'] },
        { key: 'channel', label: 'Received via', type: 'select', options: ['Phone', 'Walk-in', 'WhatsApp', 'E-mail', 'Parent app'], value: 'Phone', aliases: ['via', 'channel', 'se aaya', 'received'] },
        { key: 'detail', label: 'What happened', type: 'textarea', required: true, value: pre.detail || '', aliases: ['details', 'problem', 'issue', 'shikayat', 'complaint', 'kya hua', 'called'] },
      ],
      submitLabel: 'Log & route', submitIcon: 'send',
      onSubmit: (v) => {
        const low = (v.detail || '').toLowerCase();
        const cat = v.category || (/bus|route|driver|attendant|pick.?up|drop|van/.test(low) ? 'Transport' : /fee|receipt|concession|invoice|paid|payment/.test(low) ? 'Fees' : /bully|teas|tease|hit|ragging|chidh/.test(low) ? 'Bullying' : /touch|unsafe|abuse|pocso|harass/.test(low) ? 'Safety' : /food|canteen|lunch|khana|menu/.test(low) ? 'Food' : /marks|homework|test|exam|syllabus|class work|padhai/.test(low) ? 'Academics' : /shout|rude|scold|daanta|behav/.test(low) ? 'Staff behaviour' : /circular|ptm|informed|message|notice/.test(low) ? 'Communication' : 'Facilities');
        const m = String(v.cls || '').toUpperCase().replace(/\s|CLASS/g, '').match(/^(\d{1,2}|NURSERY|LKG|UKG)-?([A-D])?$/);
        const st = m ? V.db.all('students').find((x) => x.schoolId === v.schoolId && x.grade.toUpperCase() === m[1] && (!m[2] || x.section === m[2]) && (x.father === v.raisedBy || x.mother === v.raisedBy)) || V.db.all('students').find((x) => x.schoolId === v.schoolId && x.grade.toUpperCase() === m[1] && (!m[2] || x.section === m[2])) : null;
        const sens = cat === 'Safety' || cat === 'Bullying'; const lvl = sens ? 2 : 0;
        const n = V.db.all('grievances').length + 1001; const now = nowMs();
        const g = V.db.add('grievances', { no: `GRV-${n}`, schoolId: v.schoolId, category: cat, priority: sens ? 'High' : v.priority || 'Medium', title: (v.detail || '').split(/[.,;]/)[0].slice(0, 60) || cat, detail: v.detail, raisedBy: v.raisedBy, studentId: st ? st.id : null, cls: m ? `${m[1]}${m[2] || ''}` : '', route: st && st.route && V.db.get('routes', st.route) ? V.db.get('routes', st.route).no : null, channel: v.channel || 'Phone', sensitive: sens, csat: null, at: now, level: lvl, levelAt: nowT(), owner: ownerFor(v.schoolId, lvl, st ? st.id : null), status: 'Open', resolvedAt: null, history: [{ at: now, by: V.role().name, text: `Logged from ${(v.channel || 'phone').toLowerCase()}; ${v.category ? '' : `AI categorised as ${cat.toLowerCase()}; `}routed to ${sens ? (cat === 'Safety' ? 'the POCSO committee and principal' : 'the anti-bullying committee and principal') : 'the class teacher'}` }] });
        V.db.remove('grievances', g.id); V.db.set('grievances', [g, ...V.db.all('grievances')]);
        V.log(`Grievance ${g.no} logged (${cat}) for ${g.raisedBy} — routed to ${g.owner}`, { module: M, schoolId: g.schoolId });
        V.notify({ title: `New grievance ${g.no} · ${cat}`, text: `${g.title} · ${short(g.schoolId)} · SLA ${LEVELS[lvl][1]}h`, tone: sens ? 'bad' : 'info', icon: 'flag', href: 'feedback/grievances', schoolId: g.schoolId });
        V.toast(`**${g.no}** logged and routed to ${g.owner}`, { tone: 'good' });
        if (V.router.current && V.router.current.id === M) V.refresh();
      } });
  }

  /* --------------------------------------------------------- student voice */
  function setIdea(x, status, reply) { x.status = status; if (reply) x.reply = reply; x.repliedAt = nowMs(); V.save(); V.log(`Student idea “${x.text}” → ${status}${reply ? ' (reply posted)' : ''}`, { module: M, schoolId: x.schoolId }); }
  function tVoice(pg) {
    const ids = sids(); const vq = V.kv('fbVoiceQ', { k: 'homework', week: 49, sent: V.at(9, 0, -2) });
    const stmt = STMT.find((x) => x[0] === vq.k) || QBANK.find((x) => x.k === vq.k) || STMT[2]; const qText = stmt.t || stmt[1];
    const agree = STMT.some((x) => x[0] === vq.k) ? agreeScope(vq.k, ids) : 62; const nV = V.sum(ids, voiceN); const resp = Math.round(nV * 0.71);
    const d = [agree * 0.42, agree * 0.58, (100 - agree) * 0.42, (100 - agree) * 0.38, (100 - agree) * 0.2];
    const bands = (ids.length === 1 && ids[0] === 'lko') ? [['Classes 4–5', agree]] : [['Middle (6–8)', agree + 6], ['Secondary (9–10)', agree - 9], ['Senior (11–12)', agree - 2]];
    const ideas = V.db.scope('fbIdeas', () => true);
    pg.body.innerHTML = `<div class="grid g-21">
      ${V.ui.panel({ title: 'This week’s question', sub: `Week ${vq.week} · sent ${V.fmt.rel(vq.sent)} · ${V.fmt.num(resp)} of ${V.fmt.num(nV)} students answered · anonymous`, right: B('Ask next week’s question', { kind: 'soft', size: 'sm', icon: 'plus', act: 'vq-new' }), body: `<div class="fb-vq"><div class="fb-vq-l"><p class="fb-vq-q">“${V.esc(qText)}”</p><div class="fb-vq-big"><b class="num">${Math.round(agree)}%</b><span>agree</span></div><div class="fb-lik">${['Strongly agree', 'Agree', 'Neutral', 'Disagree', 'Strongly disagree'].map((l, i) => `<i style="width:${d[i].toFixed(1)}%;background:${['var(--good)', 'color-mix(in srgb, var(--good) 55%, transparent)', 'var(--line-2)', 'color-mix(in srgb, var(--s8) 55%, transparent)', 'var(--s8)'][i]}" data-tip="${l} · ${Math.round(d[i])}%"></i>`).join('')}</div><div class="fb-likl"><span>Strongly agree</span><span>Strongly disagree</span></div></div><div class="fb-vq-r">${bands.map(([l, v]) => `<div class="fb-mc"><span>${l}</span>${V.ui.progress(V.clamp(v, 0, 100) / 100, { tone: v >= 65 ? 'good' : v >= 50 ? 'warn' : 'bad', w: 140 })}<b class="num">${Math.round(V.clamp(v, 0, 100))}%</b></div>`).join('')}<p class="muted" style="font-size:12px;margin-top:10px">Results show only for groups of 10 or more. No names or roll numbers are collected. Mood check-ins live in Wellbeing.</p></div></div>` })}
      ${V.ui.panel({ title: 'Student voice index', sub: `% who agree · ${V.isGroup() ? 'all campuses' : short(ids[0])}`, body: '<div id="fb-vi"></div>' })}
    </div>
    <div class="grid g-21 mt">
      ${V.ui.panel({ title: 'Suggestion box', sub: `${ideas.length} ideas from students · sorted by votes`, right: V.ui.seg([{ id: 'all', label: 'All' }, { id: 'open', label: 'Open' }, { id: 'Planned', label: 'Planned' }, { id: 'Done', label: 'Done' }], 'all', 'id-f'), flush: true, body: '<div id="fb-ideas"></div>' })}
      ${V.ui.panel({ title: 'Index trend', sub: 'Last 8 weeks', body: '<div class="chart" id="fb-vt"></div>' })}
    </div>`;
    V.chart.hbar(pg.body.querySelector('#fb-vi'), { items: V.sortBy(STMT.map(([k, t, , sl]) => ({ k, t: sl, a: agreeScope(k, ids) })), (x) => x.a).map((x) => ({ label: x.t, value: x.a, display: `${Math.round(x.a)}%`, color: x.a >= 75 ? 'var(--good)' : x.a >= 60 ? 'var(--s4)' : 'var(--s8)' })), max: 100 });
    const wk = Array.from({ length: 8 }, (_, i) => `Wk ${vq.week - 7 + i}`);
    const tser = (V.isGroup() ? V.schools().map((s) => s.id) : ids).map((id) => { const base = voiceIndex([id]); const r = V.seeded(V.hash('fbvt|' + id)); return { name: short(id), values: wk.map((_, i) => +(base - (7 - i) * r.float(-0.25, 0.55) + r.float(-1.5, 1.5)).toFixed(1)), color: S(id).color }; });
    V.chart.line(pg.body.querySelector('#fb-vt'), { labels: wk.map((w, i) => (i < wk.length - 1 && i >= wk.length - 3 ? '' : w)), series: tser, min: 60, max: 80, fmt: (v) => Math.round(v) + '%', height: 240 });
    let filt = 'all'; let more = false;
    const drawIdeas = () => {
      const l0 = V.sortBy(ideas.filter((x) => filt === 'all' || (filt === 'open' ? x.status === 'New' || x.status === 'Under review' : x.status === filt)), (x) => x.votes, -1); const l = more ? l0 : l0.slice(0, 7);
      pg.body.querySelector('#fb-ideas').innerHTML = l.length ? `<div class="list">${l.map((x) => `<div class="li fb-idea"><div class="fb-vote"><b class="num">${x.votes}</b><small>votes</small></div><div class="t"><b style="white-space:normal">${V.esc(x.text)}</b><small>${V.esc(x.theme)} · ${V.esc(x.band)}${V.isGroup() ? ' · ' + V.esc(short(x.schoolId)) : ''} · ${V.fmt.rel(x.at)}${x.reply ? ` · <span class="ink2">Reply: ${V.esc(x.reply)}</span>` : ''}</small></div>${V.ui.badge(x.status, { New: 'neutral', 'Under review': 'warn', Planned: 'info', Done: 'good' }[x.status], { dot: false })}${x.status !== 'Done' ? B(x.status === 'New' ? 'Review' : x.status === 'Under review' ? 'Plan it' : 'Mark done', { kind: 'ghost', size: 'xs', act: 'id-next', id: x.id }) : ''}${B('', { kind: 'ghost', size: 'xs', icon: 'message', act: 'id-reply', id: x.id, tip: 'Reply to students' })}</div>`).join('')}</div>${l0.length > 7 ? `<div class="fb-more">${B(more ? 'Show fewer' : `Show all ${l0.length}`, { kind: 'ghost', size: 'sm', act: 'id-more' })}</div>` : ''}` : V.ui.empty('Nothing here', 'inbox');
    };
    drawIdeas();
    V.bind(pg.body, {
      'id-more': () => { more = !more; drawIdeas(); },
      'id-f': (el) => { filt = el.dataset.v; pg.body.querySelectorAll('[data-act="id-f"]').forEach((b) => b.classList.toggle('on', b === el)); drawIdeas(); },
      'id-next': (el) => { const x = V.db.get('fbIdeas', el.dataset.id); if (!x) return; const nx = { New: 'Under review', 'Under review': 'Planned', Planned: 'Done' }[x.status]; setIdea(x, nx, nx === 'Done' ? 'Done — thank you for the idea!' : nx === 'Planned' ? 'Planned for next term.' : null); V.toast(`“${x.text}” → **${nx}**${nx !== 'Under review' ? ' · students notified' : ''}`, { tone: 'good' }); drawIdeas(); },
      'id-reply': (el) => { const x = V.db.get('fbIdeas', el.dataset.id); if (!x) return; V.ui.form({ title: 'Reply to students', sub: `“${x.text}” · ${x.votes} votes`, voiceSample: 'Reply: we are fitting two water coolers on each floor by January, status planned', fields: [{ key: 'reply', label: 'Reply', type: 'textarea', required: true, value: x.reply || '', aliases: ['reply', 'jawab', 'say', 'message'] }, { key: 'status', label: 'Status', type: 'select', options: ['New', 'Under review', 'Planned', 'Done'], value: x.status, aliases: ['status', 'mark as'] }], submitLabel: 'Post reply', submitIcon: 'send', onSubmit: (v) => { setIdea(x, v.status, v.reply); V.toast('Reply posted on the student app', { tone: 'good' }); drawIdeas(); } }); },
      'vq-new': () => V.ui.form({ title: 'Ask next week’s question', sub: 'Anonymous · agree/disagree scale · goes out Monday 9:00 am', voiceSample: 'Ask: I know whom to go to if something is wrong, for classes 6 to 12',
        fields: [{ key: 'k', label: 'From the question bank', type: 'select', options: QBANK.map((q) => ({ value: q.k, label: q.t })), aliases: ['bank', 'question'] }, { key: 'custom', label: 'Or write your own', placeholder: 'e.g. I enjoy coming to school', span: 2, aliases: ['ask', 'own', 'custom', 'poochho'] }, { key: 'bands', label: 'Who answers', type: 'chips', options: ['Classes 4–5 (teacher-led)', 'Middle (6–8)', 'Secondary (9–10)', 'Senior (11–12)'], value: ['Middle (6–8)', 'Secondary (9–10)', 'Senior (11–12)'], aliases: ['for', 'who', 'classes'] }],
        submitLabel: 'Schedule', submitIcon: 'calendar',
        onSubmit: (v) => { const k = v.custom ? 'custom' : v.k || 'help'; const t = v.custom || (QBANK.find((q) => q.k === k) || {}).t; V.kvSet('fbVoiceNext', { k, t, bands: v.bands, at: V.at(9, 0, (8 - V.today.getDay()) % 7 || 7) }); V.log(`Student voice question scheduled for Monday: “${t}”`, { module: M }); V.toast(`Scheduled for Monday 9:00 am — “${t}”`, { tone: 'good' }); } }),
    });
  }

  /* ------------------------------------------------------------------ staff */
  function tStaff(pg) {
    const ids = sids(); const all = V.schools().map((s) => s.id); const en = enpsScope(ids);
    const sv = V.db.all('surveys').find((s) => s.id === 'sv-4'); const di = V.avg(DRIVERS, ([k]) => V.avg(ids, (id) => driverOf(id, k)));
    const low = V.sortBy(DRIVERS.map(([k, l]) => ({ k, l, v: V.avg(ids, (id) => driverOf(id, k)) })), (x) => x.v)[0];
    const sa = actions().filter((a) => a.kind === 'staff' && (V.isGroup() || !a.schoolId || a.schoolId === ids[0]));
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Staff eNPS', value: `${en.enps > 0 ? '+' : ''}${en.enps}`, delta: `${en.enps - en.prev >= 0 ? '+' : ''}${en.enps - en.prev}`, tone: en.enps >= en.prev ? 'good' : 'bad', sub: 'vs last year', icon: 'heart' },
      // sv-4 is the group-wide annual survey: in a campus view, show that campus's share of the staff who answered.
      (() => { const rate = sv && sv.sent ? sv.responses / sv.sent : 0.84; const set = new Set(ids); const n = V.db.all('staff').filter((s) => set.has(s.schoolId)).length; return { label: 'Response rate', value: rate, fmt: 'pct', sub: `${V.fmt.num(Math.round(n * rate))} of ${V.fmt.num(n)} staff · anonymous`, icon: 'message' }; })(),
      { label: 'Engagement index', value: di / 5, fmt: 'pct', sub: 'seven drivers, average', icon: 'zap' },
      { label: 'Lowest driver', value: low.l, sub: `${low.v.toFixed(1)} / 5`, icon: 'alert' },
    ])}
    <div class="grid g2 mt">
      ${V.ui.panel({ title: V.isGroup() ? 'eNPS by campus' : 'eNPS', sub: '“How likely are you to recommend Aranya as a place to work?”', body: '<div class="chart" id="fb-en"></div>' })}
      ${V.ui.panel({ title: 'Engagement drivers', sub: 'Average agreement out of 5', flush: V.isGroup(), body: `<div id="fb-dr"></div>` })}
    </div>
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'What staff said', sub: 'Anonymous comments from the engagement survey', flush: true, body: `<div class="list">${(() => { const seen = new Set(); const u = V.db.scope('fbComments', (c) => c.role === 'Staff').filter((c) => !seen.has(c.text) && seen.add(c.text)); return [...u.filter((c) => pol(c) === 'neg').slice(0, 5), ...u.filter((c) => pol(c) === 'pos').slice(0, 2)]; })().map((c) => `<div class="li"><span class="fb-dot ${pol(c)}"></span><div class="t"><b style="font-weight:450;white-space:normal">“${V.esc(c.text)}”</b><small>${V.esc(DL[c.theme])}${V.isGroup() ? ' · ' + V.esc(short(c.schoolId)) : ''}</small></div></div>`).join('')}</div>` })}
      ${V.ui.panel({ title: 'Actions agreed', sub: 'From survey results · owners and due dates', right: B('Launch staff pulse', { kind: 'soft', size: 'sm', icon: 'send', act: 'st-pulse' }), flush: true, body: sa.length ? `<div class="list">${sa.map((a) => `<div class="li clk" data-act="st-plan" data-id="${a.id}"><span class="ico ${a.status === 'Done' ? 'good' : 'warn'}">${V.icon(a.status === 'Done' ? 'check' : 'target', 15)}</span><div class="t"><b>${V.esc(a.label)}</b><small>${V.esc(a.plan || '')} · ${V.esc(a.owner)} · due ${V.fmt.date(a.due, 'short')}</small></div>${V.ui.badge(a.status, a.status === 'Done' ? 'good' : 'warn', { dot: false })}</div>`).join('')}</div>` : `<div style="padding:8px 20px 18px">${V.ui.empty('No actions yet — create one from the AI suggestion above', 'target')}</div>` })}
    </div>`;
    const en5 = (V.isGroup() ? all : ids).map((id) => ({ id, v: enpsOf(id).enps, p: enpsOf(id).prev }));
    V.chart.bar(pg.body.querySelector('#fb-en'), { labels: en5.map((x) => short(x.id)), series: [{ name: 'Last year', values: en5.map((x) => x.p), color: 'var(--q2)' }, { name: 'This year', values: en5.map((x) => x.v), colors: en5.map((x) => (x.v >= 20 ? 'var(--good)' : x.v >= 10 ? 'var(--s4)' : 'var(--s8)')) }], fmt: (v) => (v > 0 ? '+' : '') + Math.round(v), max: 40, height: 250 });
    const dr = pg.body.querySelector('#fb-dr');
    if (V.isGroup()) dr.innerHTML = `<div class="twrap"><table class="tbl fb-hm"><thead><tr><th>Driver</th>${all.map((id) => `<th class="c">${V.esc(S(id).code)}</th>`).join('')}</tr></thead><tbody>${DRIVERS.map(([k, l]) => `<tr><td><b style="font-weight:540">${l}</b></td>${all.map((id) => `<td class="c"><span class="fb-cell" style="background:${heatBg(driverOf(id, k), 2.9, 4.2)}" data-tip="${V.esc(`${short(id)} · ${l}: ${driverOf(id, k).toFixed(1)} / 5`)}">${driverOf(id, k).toFixed(1)}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    else V.chart.hbar(dr, { items: V.sortBy(DRIVERS.map(([k, l]) => ({ l, v: driverOf(ids[0], k) })), (x) => x.v).map((x) => ({ label: x.l, value: x.v, display: x.v.toFixed(1), color: x.v >= 3.8 ? 'var(--good)' : x.v >= 3.3 ? 'var(--s4)' : 'var(--s8)' })), max: 5 });
    V.bind(pg.body, {
      'st-plan': (el) => { const a = actions().find((x) => x.id === el.dataset.id); if (a) planDrawer(a); },
      'st-pulse': () => { const ex = V.db.all('surveys').find((s) => s.kind === 'Staff' && s.status === 'Live' && inScope(s)); if (ex) { V.toast(`A staff pulse is already live — “${ex.title}”`, { tone: 'info' }); surveyDrawer(ex); return; } const s = V.db.add('surveys', { title: `Staff pulse — ${V.MONTHS[V.today.getMonth()]}`, kind: 'Staff', audience: 'staff', schoolId: V.isGroup() ? null : ids[0], status: 'Draft', launched: null, closes: V.at(18, 0, 7), langs: ['English', 'Hindi'], anonymous: true, sent: 0, responses: 0, questions: suggestFor('staff').slice(0, 4), channel: 'E-mail + staff app', by: V.role().name }); launch(s); V.toast(`Staff pulse live — sent to ${V.fmt.num(s.sent)} staff`, { tone: 'good' }); V.refresh(); },
    });
  }

  const CSS = `
  .fb-npl{display:flex;gap:16px;font-size:12px;color:var(--ink-3);margin-bottom:10px}.fb-npl span{display:inline-flex;align-items:center;gap:6px}.fb-npl i{width:9px;height:9px;border-radius:2px;display:inline-block}
  .fb-npr{display:grid;grid-template-columns:120px 1fr 64px;gap:14px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}.fb-npr:last-child{border-bottom:0}
  .fb-npr .l b{display:block;font-weight:560;font-size:13.5px}.fb-npr .l small{color:var(--ink-3);font-size:12px}
  .fb-npr .v{text-align:right}.fb-npr .v b{font-size:20px;font-weight:650;display:block;line-height:1.1}.fb-npr .v small{font-size:11.5px;font-weight:600}.fb-npr .v .up{color:var(--good)}.fb-npr .v .dn{color:var(--bad)}
  .fb-npr.clk{cursor:pointer;border-radius:10px}.fb-npr.clk:hover .l b{color:var(--brand)}
  .fb-stk{display:flex;height:14px;border-radius:7px;overflow:hidden;gap:2px}.fb-stk i{display:block;height:100%}
  .fb-hm td,.fb-hm th{padding-top:7px;padding-bottom:7px}.fb-hm th.c,.fb-hm td.c{text-align:center}
  .fb-cell{display:inline-block;min-width:44px;padding:5px 0;border-radius:8px;font-weight:600;font-size:13px;font-variant-numeric:tabular-nums}
  .fb-fx .t small{white-space:normal;line-height:1.45}.fb-fx{align-items:flex-start}.fb-fx .btn,.fb-fx .fb-ab{flex:none;margin-top:2px}
  .fb-rk{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--panel-2);font-weight:600;font-size:12.5px;flex:none}.fb-rk.one{background:var(--brand);color:#fff}
  .fb-ab{border:0;cursor:pointer;font:inherit}
  .fb-cl{display:grid;grid-template-columns:1fr 1fr}
  .fb-cr{padding:16px 20px;border-bottom:1px solid var(--line);cursor:pointer}.fb-cr:nth-child(odd){border-right:1px solid var(--line)}.fb-cr:hover{background:var(--panel-2)}
  .fb-ch{display:flex;align-items:center;gap:8px;margin-bottom:2px}.fb-cm{font-size:12px;color:var(--ink-3);margin:0 0 8px 16px}.fb-ch b{font-weight:600;font-size:14px}.fb-ch .muted{font-size:12px}.fb-ch .badge{margin-left:auto}
  .fb-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--line-2)}.fb-dot.neg{background:var(--s8)}.fb-dot.pos{background:var(--good)}.li .fb-dot{margin-top:7px}
  .fb-q{margin:6px 0 0;font-size:13px;line-height:1.5;color:var(--ink-2)}.fb-q small{display:block;color:var(--ink-3);font-size:11.5px;margin-top:2px}
  .fb-cmt .li{align-items:flex-start}.fb-sug{margin-bottom:16px}.fb-sug p{margin:8px 0 0;font-size:13.5px;line-height:1.55}
  .fb-svh{display:flex;gap:18px;align-items:center;padding-bottom:16px;border-bottom:1px solid var(--line);margin-bottom:6px;font-size:13.5px}.fb-svh .muted{font-size:12.5px;margin-top:2px}
  .fb-qr{padding:14px 0;border-bottom:1px solid var(--line)}.fb-qh{display:flex;flex-direction:column;gap:2px;margin-bottom:10px}.fb-qh .muted{font-size:11.5px}.fb-qh b{font-weight:560;font-size:14px}
  .fb-dist{display:flex;align-items:flex-end;gap:8px;height:150px}.fb-dist>div{display:flex;flex-direction:column;align-items:center;gap:4px;width:36px}.fb-dist i{display:block;width:100%;border-radius:6px 6px 2px 2px}.fb-dist small{font-size:11px;color:var(--ink-3)}.fb-dist>b{margin-left:14px;font-size:24px;font-weight:650;align-self:center}.fb-dist>b small{font-size:12px;color:var(--ink-3);font-weight:450}
  .fb-mc{display:grid;grid-template-columns:minmax(0,1fr) auto 48px;gap:12px;align-items:center;padding:5px 0;font-size:13px}.fb-mc b{text-align:right;font-weight:600}
  .fb-rr{display:flex;align-items:center;gap:8px}.fb-rr .num{font-size:12.5px;font-weight:600}
  .fb-bh{display:flex;align-items:center;gap:10px;margin:18px 0 10px}.fb-bh b{font-size:14px}.fb-bh .muted{font-size:12px}
  .fb-bq{display:grid;grid-template-columns:24px 168px minmax(0,1fr) auto;gap:10px;align-items:start;padding:8px 0;border-top:1px solid var(--line)}
  .fb-bn{width:24px;height:24px;border-radius:7px;background:var(--panel-2);display:grid;place-items:center;font-size:12px;font-weight:600;margin-top:8px}
  .fb-bt{display:flex;flex-direction:column;gap:6px}.fb-bempty{padding:16px;border-radius:12px;background:var(--panel-2);color:var(--ink-3);font-size:13px}.fb-bempty b{color:var(--ink-2)}
  .fb-reach{font-size:12.5px;margin:14px 0 0}
  .fb-lad{display:flex;align-items:stretch;gap:6px}.fb-arr{display:grid;place-items:center;color:var(--ink-3)}
  .fb-st{flex:1;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:var(--panel-2);border:1px solid transparent;text-align:left;cursor:pointer;font:inherit;color:inherit}
  .fb-st:hover{border-color:var(--line-2)}.fb-st.on{border-color:var(--brand);background:var(--panel)}
  .fb-st .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--panel);border:1px solid var(--line-2);font-size:12px;font-weight:600;flex:none}
  .fb-st b{display:block;font-size:13.5px;font-weight:600}.fb-st small{font-size:11.5px;color:var(--ink-3)}.fb-st .c{margin-left:auto;text-align:right}.fb-st .c b{font-size:20px;font-weight:650}
  .bad-t{color:var(--bad)!important}.good-t{color:var(--good)}
  .fb-sla{font-weight:600;font-size:13px}.fb-sla.bad{color:var(--bad)}.fb-sla.warn{color:var(--warn)}
  .fb-mini{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:18px}.fb-mini div{display:flex;flex-direction:column;gap:6px}.fb-mini i{height:5px;border-radius:3px;background:var(--line)}.fb-mini .past i{background:var(--ink-3)}.fb-mini .cur i{background:var(--brand)}.fb-mini small{font-size:11.5px;color:var(--ink-3)}.fb-mini .cur small{color:var(--ink);font-weight:600}
  .fb-gd{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:14px}.fb-gd small.muted{display:block;font-size:11.5px;margin-bottom:6px}
  .fb-det{padding:14px 16px;border-radius:12px;background:var(--panel-2);font-size:13.5px;line-height:1.55;margin-bottom:16px}
  .fb-rp{margin-bottom:18px}.fb-rp textarea{width:100%;font-size:13px;line-height:1.5}
  .fb-h4{font-size:13px;font-weight:600;margin:4px 0 10px}
  .fb-vq{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:28px;align-items:center}
  .fb-vq-q{font-size:17px;font-weight:560;letter-spacing:-.01em;margin:0 0 12px;line-height:1.35}
  .fb-vq-big{display:flex;align-items:baseline;gap:8px;margin-bottom:12px}.fb-vq-big b{font-size:44px;font-weight:650;letter-spacing:-.03em;line-height:1}.fb-vq-big span{color:var(--ink-3)}
  .fb-lik{display:flex;height:16px;border-radius:8px;overflow:hidden;gap:2px}.fb-lik i{display:block;height:100%}.fb-likl{display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-3);margin-top:6px}
  .fb-idea{align-items:center}.fb-vote{width:50px;flex:none;text-align:center;padding:6px 0;border-radius:10px;background:var(--panel-2)}.fb-vote b{display:block;font-size:15px;font-weight:650;line-height:1.1}.fb-vote small{font-size:10.5px;color:var(--ink-3)}
  .fb-idea .t small{white-space:normal}
  .fb-plan{display:block;margin-top:3px;color:var(--ink-2)!important}
  .fb-more{padding:10px 20px 14px;display:flex;justify-content:center}
  @media (max-width:1100px){.fb-cl,.fb-vq,.fb-gd{grid-template-columns:1fr}.fb-cr:nth-child(odd){border-right:0}.fb-lad{flex-direction:column}.fb-arr{display:none}}`;

  /* ---------------------------------------------------------------- intents */
  V.ai.intent({ id: 'feedback-nps', priority: 74,
    match: (t) => (/\b(nps|net promoter|parent satisfaction|parents? (are )?(happy|satisfied|unhappy)|how satisfied|satisfaction score|santusht)\b|संतुष्ट/.test(t) && !/\bstaff|enps|employee\b/.test(t) ? true : null),
    run: () => {
      const g = V.isGroup(); const np = npsOf(g ? null : V.state.ui.school); const rows = V.sortBy(V.schools().map((s) => Object.assign({ s }, npsOf(s.id))), (x) => x.nps, -1); const ff = fixFirst(sids())[0];
      return { text: `Parent NPS ${g ? 'across the group' : 'at ' + short(V.state.ui.school)} is **${np.nps}** (${np.nps - np.prev >= 0 ? '+' : ''}${np.nps - np.prev} vs last month) from ${V.fmt.num(np.n)} responses — ${pc(np.pro)} promoters, ${pc(np.det)} detractors.${ff ? ` The biggest drag is **${ff.l.toLowerCase()}**${g ? ` at ${short(ff.id)}` : ''} (${ff.sc.toFixed(1)}/5).` : ''}`,
        hi: `अभिभावक NPS **${np.nps}** है (${V.fmt.num(np.n)} जवाब)। ${ff ? `सबसे बड़ी शिकायत: ${ff.l}${g ? ` (${short(ff.id)})` : ''}।` : ''}`,
        list: g ? rows.map((x) => ({ title: `${x.s.short} · NPS ${x.nps}`, sub: `${pc(x.pro)} promoters · ${pc(x.det)} detractors · ${V.fmt.num(x.n)} responses`, icon: 'smile', tone: npsTone(x.nps) })) : null,
        actions: [{ label: 'Open feedback', icon: 'smile', go: 'feedback' }, ...(ff && !actionFor(`${ff.id}|${ff.k}`) ? [{ label: `Plan for ${ff.l.toLowerCase()}`, icon: 'target', run: () => { fixAction(ff); V.toast(`Action plan assigned to ${OWNER[ff.k]}`, { tone: 'good' }); } }] : [])] };
    } });
  V.ai.intent({ id: 'feedback-grievance', priority: 77,
    match: (t) => (/\b(grievances?|grievance redressal|escalat\w* (the |a |this )?(grievance|complaint|issue)s?|(log|raise|register|file|lodge|record) (a |an |new |the )?(formal )?(complaint|grievance|shikayat)|(complaint|grievance|shikayat) darj\w*|parent issues?)\b|शिकायत दर्ज/.test(t) ? true : null),
    run: (_, t, raw) => {
      if (/\b(log|raise|register|record|lodge|darj|likho|file)\b|दर्ज/.test(t)) return { text: 'Opening a new grievance — tell me what happened and I’ll categorise and route it with an SLA.', hi: 'नई शिकायत दर्ज करें — मैं श्रेणी चुनकर सही व्यक्ति को भेज दूँगा।', actions: [{ label: 'Log grievance', icon: 'flag', run: () => grievanceForm({ detail: String(raw || '').replace(/^.*?(complaint|grievance|shikayat)\s*(about|ki|:)?\s*/i, '') }) }] };
      const live = V.db.scope('grievances', (g) => ACTIVE(g)); const br = V.sortBy(live.filter((g) => slaLeft(g) < 8), (g) => slaLeft(g));
      return { text: `**${live.length} open grievance${live.length === 1 ? '' : 's'}** ${V.isGroup() ? 'across the group' : 'at ' + short(V.state.ui.school)}; **${live.filter((g) => slaLeft(g) < 0).length}** past SLA and ${live.filter((g) => slaLeft(g) >= 0 && slaLeft(g) < 8).length} due within 8 hours. Most common: ${Object.entries(V.groupBy(live, (g) => g.category)).sort((a, b) => b[1].length - a[1].length).slice(0, 2).map(([k, l]) => `${k.toLowerCase()} (${l.length})`).join(', ')}.`,
        hi: `**${live.length}** शिकायतें खुली हैं, जिनमें ${live.filter((g) => slaLeft(g) < 0).length} की समय-सीमा निकल चुकी है।`,
        list: br.slice(0, 5).map((g) => ({ title: `${g.no} · ${g.title}`, sub: `${short(g.schoolId)} · with ${g.owner} · ${slaLeft(g) < 0 ? `breached ${fmtH(-slaLeft(g))}` : `${fmtH(slaLeft(g))} left`}`, icon: 'flag', tone: slaLeft(g) < 0 ? 'bad' : 'warn' })),
        actions: [...(br.length ? [{ label: `Escalate ${br.length} at risk`, icon: 'arrow-up', run: () => { br.forEach((g) => escalate(g, 'SLA at risk')); V.toast(`${br.length} escalated`, { tone: 'warn' }); } }] : []), { label: 'Open grievances', icon: 'flag', go: 'feedback/grievances' }] };
    } });
  V.ai.intent({ id: 'feedback-fix', priority: 65,
    match: (t) => (/\b(fix first|what should we (fix|improve)|biggest (complaint|issue|problem)s?|top (complaints|issues)|what (are|do) parents (complain|say|saying|unhappy)|parents unhappy about|kya (theek|sudhaar) kare\w*)\b/.test(t) ? true : null),
    run: () => { const ff = fixFirst(sids()).slice(0, 3); return { text: `Fix these first: ${ff.map((x, i) => `**${i + 1}. ${x.l}**${V.isGroup() ? ` at ${short(x.id)}` : ''} (${x.sc.toFixed(1)}/5, worth about +${x.lift} NPS)`).join('; ')}.`, hi: `पहले इन्हें सुधारें: ${ff.map((x) => `${x.l}${V.isGroup() ? ` (${short(x.id)})` : ''}`).join(', ')}।`, list: ff.map((x) => ({ title: `${x.l}${V.isGroup() ? ' · ' + short(x.id) : ''}`, sub: FIX[x.k], icon: 'target' })), actions: [{ label: 'Create all three plans', icon: 'target', run: () => { ff.forEach(fixAction); V.toast('3 action plans created', { tone: 'good' }); } }, { label: 'Open feedback', go: 'feedback' }] }; } });
  V.ai.intent({ id: 'feedback-survey', priority: 78,
    match: (t) => ((/\b(survey|questionnaire|feedback form|poll)\b|सर्वे/.test(t) && !/\b(udise|census|aishe|land|site|building|structural)\b/.test(t)) ? true : null),
    run: (_, t, raw) => {
      const low = String(raw || t).toLowerCase();
      if (/\b(results?|responses?|response rate|status|how (is|are|did)|remind\w*|close)\b/.test(low) && !/\b(create|draft|make|launch|new|start|bana\w*)\b/.test(low)) {
        const live = V.db.all('surveys').filter((s) => s.status === 'Live' && inScope(s)); const low2 = live.filter((s) => s.sent && s.responses / s.sent < 0.5);
        return { text: live.length ? `**${live.length} survey${live.length === 1 ? ' is' : 's are'} live**: ${live.slice(0, 3).map((s) => `${s.title} at ${s.sent ? Math.round((s.responses / s.sent) * 100) : 0}% response`).join('; ')}.${low2.length ? ` ${low2.length} ${low2.length === 1 ? 'is' : 'are'} under 50% — a reminder usually adds about a quarter of the rest.` : ''}` : 'No survey is live right now.',
          hi: `${live.length} सर्वे चल रहे हैं।`,
          actions: [...(low2.length ? [{ label: `Remind ${low2.length} low-response`, icon: 'bell', run: () => { low2.forEach(remind); V.toast(`Reminders sent for ${low2.length} survey${low2.length === 1 ? '' : 's'}`, { tone: 'good' }); } }] : []), { label: 'Open surveys', icon: 'clipboard-check', go: 'feedback/surveys' }] };
      }
      const aud =/staff|teacher/.test(low) ? 'staff' : /student|bachch/.test(low) && !/parent/.test(low) ? 'students' : /bus|transport/.test(low) ? 'transport' : /board|hostel/.test(low) ? 'boarders' : 'parents';
      const topic = (low.match(/about ([a-z ]+?)(?: in | for | by | to |$)/) || low.match(/(transport|bus|food|canteen|ptm|communication|boarding|homework)/) || [])[1];
      const title = topic ? `${topic.charAt(0).toUpperCase() + topic.slice(1)} — ${V.MONTHS[V.today.getMonth()]} survey` : `${AUDM[aud].label} survey — ${V.MONTHS[V.today.getMonth()]}`;
      const qs = suggestFor(`${topic || ''} ${aud === 'staff' ? 'staff' : ''} ${aud === 'transport' ? 'transport' : ''}`); const ids = V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school];
      const n = AUDM[aud].n(ids);
      return { text: `Drafted **${title}** for ${AUDM[aud].label.toLowerCase()} (${V.fmt.num(n)}) with ${qs.length} questions: ${qs.slice(0, 3).map((q) => `“${q.t}”`).join(' ')}…`, hi: `“${title}” का ड्राफ़्ट तैयार है — ${qs.length} प्रश्न, ${V.fmt.num(n)} लोगों तक।`,
        actions: [{ label: 'Launch now', icon: 'send', run: () => { const s = V.db.add('surveys', { title, kind: AUDM[aud].kind, audience: aud, schoolId: V.isGroup() ? null : V.state.ui.school, status: 'Draft', launched: null, closes: V.at(18, 0, 7), langs: /hindi|हिंदी/.test(low) || aud !== 'staff' ? ['English', 'Hindi'] : ['English'], anonymous: aud === 'students' || aud === 'staff', sent: 0, responses: 0, questions: qs, channel: AUDM[aud].kind === 'Staff' ? 'E-mail + staff app' : AUDM[aud].kind === 'Student' ? 'Student app (school devices)' : 'Parent app + WhatsApp', by: V.role().name }); launch(s); V.toast(`**${s.title}** is live`, { tone: 'good' }); } }, { label: 'Edit in builder', icon: 'edit', run: () => { const s = V.db.add('surveys', { title, kind: AUDM[aud].kind, audience: aud, schoolId: V.isGroup() ? null : V.state.ui.school, status: 'Draft', launched: null, closes: V.at(18, 0, 7), langs: ['English', 'Hindi'], anonymous: aud === 'students' || aud === 'staff', sent: n, responses: 0, questions: qs, channel: 'Parent app + WhatsApp', by: V.role().name }); V.go('feedback/surveys'); setTimeout(() => builder(s), 250); } }] };
    } });

  V.register({
    id: M, title: 'Feedback & voice', group: 'engage', order: 2, icon: 'smile',
    aliases: ['feedback', 'nps', 'survey', 'surveys', 'grievance', 'grievances', 'complaints', 'shikayat', 'student voice', 'suggestion box', 'enps', 'satisfaction', 'parent satisfaction'],
    badge: () => { const n = V.db.has('grievances') ? V.db.scope('grievances', (g) => ACTIVE(g) && slaLeft(g) < 0).length : 0; return n || null; },
    seed, render,
    search: (q) => [
      ...V.db.scope('grievances', (g) => `${g.no} ${g.title} ${g.raisedBy}`.toLowerCase().includes(q)).slice(0, 4).map((g) => ({ title: `${g.no} · ${g.title}`, sub: `Grievance · ${short(g.schoolId)} · ${g.status}`, icon: 'flag', run: () => { V.go('feedback/grievances'); setTimeout(() => grvDrawer(g), 250); } })),
      ...V.db.all('surveys').filter((s) => inScope(s) && s.title.toLowerCase().includes(q)).slice(0, 3).map((s) => ({ title: s.title, sub: `Survey · ${s.status}`, icon: 'message', run: () => { V.go('feedback/surveys'); setTimeout(() => surveyDrawer(s), 250); } })),
    ],
    quick: [{ label: 'Log a grievance', icon: 'flag', run: () => grievanceForm() }, { label: 'New survey', icon: 'plus', run: () => builder() }],
  });
})();

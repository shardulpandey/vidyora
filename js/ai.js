/* =========================================================================
   Vidyora AI layer (simulated, runs fully offline on the dummy data)
   - V.ai.intent(def)       register a natural-language intent
   - V.ai.ask(text)          → response {text, hi, list, actions, go}
   - V.ai.strip(el, items)   contextual insight strip at the top of a page
   - V.ai.extract(text, fields) voice/typed sentence → form values
   - V.ai.brief()            daily brief
   - V.ai.open()/send()      copilot panel
   - V.voice.open()          voice command overlay (Web Speech API + fallback)
   - V.voice.capture(cfg)    voice capture for forms → Promise<string>
   ========================================================================= */
(function () {
  'use strict';
  const V = window.V;
  const AI = (V.ai = {});

  /* ---------------------------------------------------------- language */
  const HI_MAP = [
    ['कक्षा', 'class'], ['क्लास', 'class'], ['फीस', 'fee'], ['शुल्क', 'fee'], ['बकाया', 'pending fee'], ['बस', 'bus'], ['उपस्थिति', 'attendance'], ['हाजिरी', 'attendance'],
    ['अनुपस्थित', 'absent'], ['गैरहाजिर', 'absent'], ['ग़ैरहाज़िर', 'absent'], ['विद्यार्थियों', 'students'], ['विद्यार्थी', 'student'], ['छात्रों', 'students'], ['छात्र', 'student'], ['बच्चे', 'students'],
    ['दिखाओ', 'show'], ['दिखाइए', 'show'], ['दिखाएं', 'show'], ['बताओ', 'show'], ['बताइए', 'show'], ['खोलो', 'open'], ['कितने', 'how many'], ['कितनी', 'how many'], ['आज', 'today'],
    ['सारांश', 'summary'], ['रिपोर्ट', 'report'], ['शिक्षकों', 'teachers'], ['शिक्षक', 'teacher'], ['अध्यापक', 'teacher'], ['छुट्टी', 'leave'], ['हॉस्टल', 'hostel'], ['छात्रावास', 'hostel'],
    ['आगंतुक', 'visitor'], ['कहाँ', 'where'], ['कहां', 'where'], ['मार्क', 'mark'], ['रोल', 'roll'], ['नंबर', 'number'], ['और', 'and'], ['में', ' in '], ['देर', 'late'], ['मंज़ूरी', 'approvals'], ['मंजूरी', 'approvals'],
  ];
  const NUMW = { thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
  AI.isHindi = (raw) => /[ऀ-ॿ]/.test(raw || '') || V.state.ui.lang === 'hi';
  AI.norm = (raw) => {
    let t = ' ' + String(raw || '').toLowerCase() + ' ';
    t = t.replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d));
    HI_MAP.forEach(([k, v]) => { t = t.split(k).join(' ' + v + ' '); });
    t = t.replace(/[“”"'’!?;:,.()]/g, ' ').replace(/\bstd\b|\bstandard\b|\bgrade\b|\bkaksha\b/g, 'class');
    t = t.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/g, (_, a, b) => String(NUMW[a] + NUMW[b]));
    t = t.replace(/\b(thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (w) => NUMW[w]);
    t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\b/g, (w) => NUMW[w]);
    return t.replace(/\s+/g, ' ').trim();
  };
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
  /** "class 8 b", "8b", "viii-b", "ukg a", "8th section c" → {grade, section, raw} */
  AI.parseClass = (t) => {
    t = ' ' + t + ' ';
    let m = t.match(/\b(nursery|lkg|ukg)\s*-?\s*(?:section\s*)?([a-e])?\b/);
    if (m) return { grade: m[1] === 'nursery' ? 'Nursery' : m[1].toUpperCase(), section: m[2] ? m[2].toUpperCase() : null, raw: m[0] };
    m = t.match(/\bclass\s*(\d{1,2}|xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)(?:st|nd|rd|th)?\s*-?\s*(?:section\s*)?([a-e])?\b/);
    if (!m) m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*-?\s*(?:section\s*)?([a-e])\b(?!\w)/);
    if (!m) return null;
    const g = ROMAN[m[1]] || parseInt(m[1], 10);
    if (!(g >= 1 && g <= 12)) return null;
    return { grade: String(g), section: m[2] ? m[2].toUpperCase() : null, raw: m[0] };
  };
  AI.findStudents = (t, limit = 5) => {
    const toks = t.split(' ').filter((w) => w.length > 2);
    if (!toks.length) return [];
    const scored = [];
    V.db.scope('students', (s) => s.status === 'Active').forEach((s) => {
      const nm = s.name.toLowerCase().split(' ');
      let sc = 0; toks.forEach((w) => { if (nm[0] === w) sc += 2; else if (nm.includes(w)) sc += 1; });
      if (sc >= 2) scored.push([s, sc]);
    });
    return scored.sort((a, b) => b[1] - a[1]).slice(0, limit).map((x) => x[0]);
  };
  AI.findStaff = (t, limit = 5) => {
    const toks = t.split(' ').filter((w) => w.length > 2 && !['mrs', 'mr', 'ms', 'dr', 'teacher', 'sir', 'madam', 'maam'].includes(w));
    const scored = [];
    V.db.scope('staff').forEach((s) => {
      const nm = s.name.toLowerCase().replace(/^(dr|mr|mrs|ms|col)\.?\s+(\(retd\.\)\s+)?/, '').split(' ');
      let sc = 0; toks.forEach((w) => { if (nm.includes(w)) sc += 1; });
      if (sc >= (toks.length > 1 ? 2 : 1)) scored.push([s, sc]);
    });
    return scored.sort((a, b) => b[1] - a[1]).slice(0, limit).map((x) => x[0]);
  };
  AI.think = (min = 380, max = 820) => V.sleep(min + Math.random() * (max - min));
  AI.plain = (md) => String(md || '').replace(/\*\*/g, '').replace(/<[^>]+>/g, '');

  /* ------------------------------------------------------------ intents */
  AI.intents = [];
  /** def: { id, priority, match(t, raw)→args|null|false, run(args, t, raw)→response } */
  AI.intent = (def) => { AI.intents.push(Object.assign({ priority: 50 }, def)); AI.intents.sort((a, b) => b.priority - a.priority); };

  AI.ask = (raw) => {
    const t = AI.norm(raw);
    const hi = AI.isHindi(raw);
    for (const it of AI.intents) {
      let args;
      try { args = it.match(t, raw); } catch (e) { args = null; }
      if (args) {
        try { const res = it.run(args === true ? {} : args, t, raw) || {}; res.intent = it.id; res.lang = hi && res.hi ? 'hi' : 'en'; return res; }
        catch (e) { console.error(e); return { text: `I hit a snag running that (${e.message}).`, intent: it.id }; }
      }
    }
    return {
      intent: 'fallback',
      text: `I couldn’t map “${raw}” to anything yet. Try asking about **attendance**, **fees**, **buses**, **approvals**, a **student’s name**, or say “open hostel”.`,
      hi: `मैं “${raw}” समझ नहीं पाया। आप **उपस्थिति**, **फीस**, **बस**, या किसी **छात्र का नाम** पूछ सकते हैं।`,
      actions: [{ label: 'What can you do?', ask: 'help' }],
    };
  };

  const scopeName = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  const activeStudents = () => V.db.scope('students', (s) => s.status === 'Active');

  AI.intent({ id: 'help', priority: 95, match: (t) => /\b(help|what can you do|commands|how to use|capabilities)\b/.test(t),
    run: () => ({
      text: 'I can read and act on everything in Vidyora. Try:\n• “**Brief me** on today”\n• “**Who is absent** in 8B?”\n• “**Mark roll 3 and 7 absent** in 6A”\n• “**Fee defaulters** over 60 days”\n• “**Where is bus 4?**”\n• “**Show Aarav Sharma**”\n• “**Teachers on leave** today”\n• “**Open hostel**” / “Switch to **Noida**”\nI also understand Hindi — “आज की उपस्थिति दिखाओ”.',
      hi: 'मैं आपकी मदद कर सकता हूँ: “आज का **सारांश**”, “8B में **कौन अनुपस्थित** है”, “**फीस बकाया**”, “**बस 4 कहाँ** है”, या किसी छात्र का नाम बोलिए।',
    }) });

  AI.intent({ id: 'brief', priority: 90, match: (t) => /\b(brief|summary|summari[sz]e|good morning|morning report|how is (the )?school|what'?s happening|today'?s update|daily report|status update|overview of today)\b/.test(t),
    run: () => { const b = AI.brief(); return { text: b.text, hi: b.hi, actions: [{ label: 'Open command center', go: 'dashboard' }] }; } });

  AI.intent({ id: 'theme', priority: 88, match: (t) => { const m = t.match(/\b(dark|light|night|day)\s+(mode|theme)\b/); return m ? { mode: /dark|night/.test(m[1]) ? 'dark' : 'light' } : null; },
    run: (a) => { V.setTheme(a.mode); return { text: `Switched to **${a.mode} mode**.`, hi: `**${a.mode === 'dark' ? 'डार्क' : 'लाइट'} मोड** चालू कर दिया।` }; } });

  AI.intent({ id: 'school', priority: 87,
    match: (t) => {
      if (/\b(all schools|group view|whole group|entire group|all campuses)\b/.test(t)) return { id: 'all' };
      if (!/\b(switch|change|go|move|show)\b/.test(t)) return null;
      const s = V.schools().find((x) => t.includes(x.short.toLowerCase()) || t.includes(x.city.toLowerCase()) || (x.id === 'ggn' && t.includes('gurgaon')));
      return s ? { id: s.id } : null;
    },
    run: (a) => { V.setSchool(a.id); const nm = a.id === 'all' ? 'the group view (all 5 schools)' : `${V.schoolName(a.id)}`; return { text: `Switched to **${nm}**.`, hi: `**${a.id === 'all' ? 'सभी स्कूल' : V.schoolOf(a.id).short}** पर स्विच कर दिया।` }; } });

  AI.intent({ id: 'mark-attendance', priority: 86,
    match: (t) => (/\bmark\b/.test(t) && /\b(absent|present|late)\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = AI.parseClass(t);
      if (!cls || !cls.section) return { text: 'Which class should I mark? Say it like “mark roll 3 and 7 absent in **6A**”.', hi: 'कौन सी कक्षा? जैसे “**6A** में रोल 3 और 7 अनुपस्थित मार्क करो”।' };
      const status = /\babsent\b/.test(t) ? 'A' : /\blate\b/.test(t) ? 'L' : 'P';
      const sid = V.activeSchoolId();
      const list = V.studentsOf(sid, cls.grade, cls.section);
      if (!list.length) return { text: `I couldn’t find ${V.fmt.cls(cls.grade, cls.section)} at ${V.schoolName(sid, true)}.` };
      const rest = (' ' + t + ' ').replace(' ' + cls.raw.trim() + ' ', ' ');
      const all = /\b(everyone|everybody|all|whole class|entire class)\b/.test(rest);
      const nums = all ? list.map((s) => s.roll) : (rest.match(/\b\d{1,2}\b/g) || []).map(Number).filter((n) => n >= 1 && n <= list.length);
      if (!nums.length) return { text: `Tell me the roll numbers — e.g. “mark roll 3 and 7 ${status === 'A' ? 'absent' : 'present'} in ${V.fmt.cls(cls.grade, cls.section)}”.` };
      const hit = list.filter((s) => nums.includes(s.roll));
      hit.forEach((s) => V.db.update('students', s.id, { today: status, inTime: status === 'P' ? '07:50' : status === 'L' ? V.fmt.time(V.now()).replace(/ (am|pm)/, '') : null }));
      const word = { A: 'absent', P: 'present', L: 'late' }[status];
      V.log(`Voice: marked ${hit.length} student(s) ${word} in ${V.fmt.cls(cls.grade, cls.section)}`, { module: 'attendance', schoolId: sid });
      const names = hit.slice(0, 6).map((s) => `${s.roll} (${s.first})`).join(', ');
      return {
        text: `Done — marked roll **${names}${hit.length > 6 ? ` +${hit.length - 6} more` : ''}** as **${word}** in ${V.fmt.cls(cls.grade, cls.section)}, ${V.schoolName(sid, true)}.${status === 'A' ? ' Parents will be notified automatically at 9:15 am.' : ''}`,
        hi: `${V.fmt.cls(cls.grade, cls.section)} में रोल **${hit.map((s) => s.roll).join(', ')}** को **${{ A: 'अनुपस्थित', P: 'उपस्थित', L: 'देर से' }[status]}** मार्क कर दिया।`,
        actions: status === 'A' ? [{ label: 'Notify parents now', icon: 'send', run: () => { V.log(`Absence SMS sent to ${hit.length} parent(s) in ${V.fmt.cls(cls.grade, cls.section)}`, { module: 'attendance' }); V.toast(`SMS + app alert sent to ${hit.length} parent${hit.length > 1 ? 's' : ''}`, { tone: 'good' }); } }, { label: 'Open register', go: `attendance?class=${cls.grade}-${cls.section}` }] : [{ label: 'Open register', go: `attendance?class=${cls.grade}-${cls.section}` }],
      };
    } });

  AI.intent({ id: 'attendance', priority: 80,
    match: (t) => (/\b(attendance|absent|absentees|present today|who is not in|not in school|bunk|missing today|late comers|latecomers)\b/.test(t) && !/\b(hostel|boarders?|roll ?call|dorm|staff|teachers?|employees?)\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = AI.parseClass(t);
      if (cls) {
        const sid = V.activeSchoolId();
        const list = V.studentsOf(sid, cls.grade, cls.section);
        const a = V.attSummary(list);
        const abs = list.filter((s) => s.today === 'A');
        const label = cls.section ? V.fmt.cls(cls.grade, cls.section) : V.fmt.grade(cls.grade);
        return {
          text: `**${label}** at ${V.schoolName(sid, true)}: **${Math.round(a.rate * 100)}%** present today — ${a.p} present, ${a.l} late, **${a.a} absent**.${abs.length ? ' Absent: ' + abs.slice(0, 8).map((s) => s.name).join(', ') + (abs.length > 8 ? '…' : '') + '.' : ''}`,
          hi: `**${label}** में आज **${Math.round(a.rate * 100)}%** उपस्थिति है — ${a.a} छात्र अनुपस्थित हैं।`,
          list: abs.slice(0, 6).map((s) => ({ title: s.name, sub: `Roll ${s.roll} · att. ${s.att}% YTD · ${s.father}`, icon: 'user', open: s.id })),
          actions: [{ label: 'Notify their parents', icon: 'send', run: () => { V.log(`Absence alerts sent for ${abs.length} students of ${label}`, { module: 'attendance' }); V.toast(`Alerts sent to ${abs.length} parents of ${label}`, { tone: 'good' }); } }, { label: 'Open register', go: cls.section ? `attendance?class=${cls.grade}-${cls.section}` : 'attendance' }],
        };
      }
      const list = activeStudents(); const a = V.attSummary(list);
      const bySec = V.groupBy(list, (s) => `${s.schoolId}|${s.grade}|${s.section}`);
      const worst = Object.entries(bySec).map(([k, l]) => ({ k, rate: V.attSummary(l).rate, n: l.length })).filter((x) => x.n > 8).sort((x, y) => x.rate - y.rate).slice(0, 3);
      const wl = worst.map((w) => { const [sid, g, s] = w.k.split('|'); return `${V.fmt.cls(g, s)}${V.isGroup() ? ` (${V.schoolOf(sid).short})` : ''} ${Math.round(w.rate * 100)}%`; }).join(', ');
      return {
        text: `Today **${Math.round(a.rate * 100)}%** of ${V.fmt.num(a.total)} students are in ${scopeName()} — **${V.fmt.num(a.a)} absent** and ${a.l} late. Lowest sections: ${wl}.`,
        hi: `आज ${V.fmt.num(a.total)} में से **${Math.round(a.rate * 100)}%** छात्र उपस्थित हैं — **${V.fmt.num(a.a)} अनुपस्थित** और ${a.l} देर से आए।`,
        actions: [{ label: 'Open attendance', go: 'attendance' }, { label: 'Notify all absentees’ parents', icon: 'send', run: () => { V.log(`Absence alerts sent to ${a.a} parents`, { module: 'attendance' }); V.toast(`Alerts sent to ${V.fmt.num(a.a)} parents`, { tone: 'good' }); } }],
      };
    } });

  AI.intent({ id: 'fees', priority: 78,
    match: (t) => (/\b(fee|fees|dues|defaulters?|collections?|collected|outstanding|pending payments?|revenue)\b/.test(t) && (/\bfees?\b/.test(t) || !/\b(salary|salaries|payroll|payslips?|staff|teachers?|employees?|pf|esi|tds|loans?|advances?|vendors?|suppliers?)\b/.test(t)) ? true : null),
    run: (_, t) => {
      const list = activeStudents(); const f = V.feeSummary(list);
      const pays = V.db.scope('payments'); const todayAmt = V.sum(pays.filter((p) => V.iso(p.at) === V.iso(V.today)), (p) => p.amount);
      const remind = { label: 'Send reminders to all defaulters', icon: 'send', run: () => { V.log(`Fee reminders (WhatsApp + SMS) sent to ${f.defaulters} families`, { module: 'fees' }); V.notify({ title: `Fee reminders sent to ${f.defaulters} families`, text: 'Personalised with due amount & payment link.', tone: 'good', icon: 'send', href: 'fees' }); V.toast(`Reminders sent to ${V.fmt.num(f.defaulters)} families with UPI payment links`, { tone: 'good' }); } };
      if (/\btoday\b/.test(t)) return { text: `**${V.fmt.inr(todayAmt)}** collected today ${scopeName()} across ${pays.filter((p) => V.iso(p.at) === V.iso(V.today)).length} payments.`, hi: `आज **${V.fmt.inr(todayAmt)}** फीस जमा हुई।`, actions: [{ label: 'Open fees', go: 'fees' }] };
      if (/\bdefaulter|overdue|pending|outstanding|dues\b/.test(t)) {
        const top = V.sortBy(list.filter((s) => s.fee.due > 0), (s) => s.fee.overdueDays * 1e7 + s.fee.due, -1).slice(0, 6);
        return {
          text: `**${V.fmt.num(f.defaulters)} families** owe **${V.fmt.inrc(f.due)}** ${scopeName()}; **${f.overdue60}** are overdue by more than 60 days. The AI model expects ~62% to pay within 7 days of a personalised reminder.`,
          hi: `**${V.fmt.num(f.defaulters)} परिवारों** पर **${V.fmt.inrc(f.due)}** फीस बकाया है; ${f.overdue60} पर 60 दिन से ज़्यादा।`,
          list: top.map((s) => ({ title: `${s.name} · ${V.fmt.cls(s.grade, s.section)}`, sub: `${V.fmt.inr(s.fee.due)} · ${s.fee.overdueDays} days overdue`, icon: 'rupee', tone: s.fee.overdueDays > 60 ? 'bad' : 'warn', open: s.id })),
          actions: [remind, { label: 'Open defaulters', go: 'fees/defaulters' }],
        };
      }
      return {
        text: `Session ${V.session}: **${V.fmt.inrc(f.paid)}** collected of **${V.fmt.inrc(f.annual)}** annual demand (**${Math.round((f.paid / (f.annual || 1)) * 100)}%**). Outstanding **${V.fmt.inrc(f.due)}** from ${V.fmt.num(f.defaulters)} families. Today so far: **${V.fmt.inr(todayAmt)}**.`,
        hi: `इस सत्र में **${V.fmt.inrc(f.paid)}** फीस जमा हुई है, **${V.fmt.inrc(f.due)}** बकाया है।`,
        actions: [{ label: 'Open fees', go: 'fees' }, remind],
      };
    } });

  AI.intent({ id: 'count', priority: 74,
    match: (t) => (/\b(how many (students|kids|children|boys|girls)|strength|enrol+ment|total students|number of students)\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = AI.parseClass(t);
      let list = activeStudents();
      if (cls) list = list.filter((s) => s.grade === cls.grade && (!cls.section || s.section === cls.section) && (V.isGroup() || s.schoolId === V.state.ui.school));
      const boys = list.filter((s) => s.gender === 'M').length;
      const label = cls ? (cls.section ? V.fmt.cls(cls.grade, cls.section) : V.fmt.grade(cls.grade)) : `students ${scopeName()}`;
      return { text: `**${V.fmt.num(list.length)}** ${cls ? 'students in ' + label : label} — ${V.fmt.num(boys)} boys and ${V.fmt.num(list.length - boys)} girls.${!cls ? ` ${list.filter((s) => s.boarder).length ? V.fmt.num(list.filter((s) => s.boarder).length) + ' are boarders. ' : ''}${V.fmt.num(list.filter((s) => s.rte).length)} admitted under RTE (EWS).` : ''}`, hi: `**${V.fmt.num(list.length)}** छात्र — ${boys} लड़के और ${list.length - boys} लड़कियाँ।`, actions: [{ label: 'Open students', go: 'students' }] };
    } });

  AI.intent({ id: 'staff-leave', priority: 72,
    match: (t) => (/\b(teachers?|staff|faculty)\b/.test(t) && /\b(absent|leave|not in|missing|off|present)\b/.test(t)) || /\bwho is on leave\b/.test(t) ? true : null,
    run: () => {
      const st = V.db.scope('staff'); const off = st.filter((s) => s.today === 'Leave' || s.today === 'A'); const teach = off.filter((s) => s.type === 'Teaching');
      return {
        text: `**${off.length} staff** are away ${scopeName()} today (${teach.length} teaching). ${teach.length ? `Their periods can be auto-covered — I found free, subject-matched substitutes for most of them.` : ''}`,
        hi: `आज **${off.length} कर्मचारी** छुट्टी पर हैं, जिनमें ${teach.length} शिक्षक हैं।`,
        list: off.slice(0, 7).map((s) => ({ title: s.name, sub: `${s.role}${s.subject ? ' · ' + s.subject : ''} · ${s.today === 'A' ? 'Absent (unplanned)' : 'On leave'}${V.isGroup() ? ' · ' + V.schoolOf(s.schoolId).short : ''}`, icon: 'user', tone: s.today === 'A' ? 'bad' : 'warn' })),
        actions: [{ label: 'Arrange substitutes', icon: 'sparkles', go: 'timetable/substitution' }, { label: 'Open HR', go: 'hr' }],
      };
    } });

  AI.intent({ id: 'bus', priority: 70,
    match: (t) => (/\b(bus|buses|route|routes|transport|van|driver)\b/.test(t) ? true : null),
    run: (_, t) => {
      const rts = V.db.scope('routes');
      const m = t.match(/\b(?:bus|route|number|no)\s*(\d{1,2})\b/);
      if (m) {
        const sid = V.activeSchoolId(); const r = V.db.find('routes', (x) => x.schoolId === sid && x.no === +m[1]);
        if (!r) return { text: `There’s no route ${m[1]} at ${V.schoolName(sid, true)}.` };
        const drv = V.db.get('staff', r.driverId);
        return {
          text: `**Route ${r.no}** (${r.reg}) is **${r.status.toLowerCase()}**${r.delayMin ? ` by ${r.delayMin} min` : ''}. ${r.students} students on board list · driver ${drv ? drv.name : '—'} · GPS ${r.gps ? 'live' : 'offline'}, last speed ${r.lastSpeed} km/h (limit ${r.speedLimit}). Stops: ${r.stops.map((s) => s.name).join(' → ')}.`,
          hi: `**रूट ${r.no}** की बस ${r.status === 'On time' ? 'समय पर' : r.delayMin + ' मिनट देरी से'} है। ${r.students} छात्र इस बस में हैं।`,
          actions: [{ label: 'Track on map', icon: 'pin', go: `transport?route=${r.id}` }, { label: 'Call driver', icon: 'phone', run: () => V.toast(`Calling ${drv ? drv.name : 'driver'} via masked number…`, { tone: 'info' }) }],
        };
      }
      const late = rts.filter((r) => r.status !== 'On time');
      return {
        text: `**${rts.length} buses** ${scopeName()} carrying ${V.fmt.num(V.sum(rts, (r) => r.students))} students. **${late.length}** need attention${late.length ? ': ' + late.slice(0, 4).map((r) => `Route ${r.no}${V.isGroup() ? ' (' + V.schoolOf(r.schoolId).short + ')' : ''} ${r.status === 'Breakdown' ? 'breakdown' : r.delayMin + ' min late'}`).join(', ') : ''}.`,
        hi: `**${rts.length} बसें** चल रही हैं, ${late.length} में देरी है।`,
        actions: [{ label: 'Open live transport', icon: 'bus', go: 'transport' }],
      };
    } });

  AI.intent({ id: 'risk', priority: 68,
    match: (t) => (/\b(at[- ]?risk|dropout|struggling|weak students|early warning|need(s)? help|falling behind)\b/.test(t) ? true : null),
    run: () => {
      const top = V.sortBy(activeStudents().filter((s) => s.risk >= 60), (s) => s.risk, -1);
      return {
        text: `The early-warning model flags **${top.length} students** ${scopeName()} as high-risk, based on attendance drift, assessment trend and fee stress. Top cases below — each already has a suggested intervention.`,
        hi: `**${top.length} छात्र** उच्च जोखिम में हैं (उपस्थिति, अंक और फीस के आधार पर)।`,
        list: top.slice(0, 6).map((s) => ({ title: `${s.name} · ${V.fmt.cls(s.grade, s.section)}`, sub: `Risk ${s.risk} · att. ${s.att}% · score ${s.score}% (${s.trend >= 0 ? '+' : ''}${s.trend})`, icon: 'heart', tone: 'bad', open: s.id })),
        actions: [{ label: 'Open wellbeing', go: 'wellbeing' }],
      };
    } });

  AI.intent({ id: 'approvals', priority: 66,
    match: (t) => (/\b(approvals?|pending requests|sign ?off|to approve|awaiting)\b/.test(t) ? true : null),
    run: () => {
      const p = V.db.scope('approvals', (a) => a.status === 'Pending');
      const by = V.countBy(p, (a) => a.type);
      return {
        text: `You have **${p.length} pending approvals**: ${Object.entries(by).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 && !k.endsWith('s') ? 's' : ''}`).join(', ')}.`,
        hi: `आपके पास **${p.length} मंज़ूरियाँ** लंबित हैं।`,
        list: p.slice(0, 6).map((a) => ({ title: a.title, sub: `${a.type}${a.amount ? ' · ' + V.fmt.inr(a.amount) : ''}`, icon: 'inbox' })),
        actions: [{ label: 'Review on dashboard', go: 'dashboard' }],
      };
    } });

  AI.intent({ id: 'events', priority: 64,
    match: (t) => (/\b(events?|schedule|calendar|agenda|what'?s on|ptm|happening this week)\b/.test(t) ? true : null),
    run: (_, t) => {
      const wk = /\bweek\b/.test(t);
      const evs = V.sortBy(V.db.scope('events', (e) => { const d = V.daysBetween(V.today, e.date); return d >= 0 && d <= (wk ? 7 : 0); }), (e) => e.date + e.time);
      return { text: evs.length ? `${wk ? 'This week' : 'Today'} ${scopeName()}: ${evs.length} item${evs.length > 1 ? 's' : ''}.` : `Nothing scheduled ${wk ? 'this week' : 'today'}.`, hi: `${wk ? 'इस हफ़्ते' : 'आज'} ${evs.length} कार्यक्रम हैं।`, list: evs.slice(0, 7).map((e) => ({ title: e.title, sub: `${V.fmt.date(e.date, 'day')} · ${e.time} · ${e.venue}${V.isGroup() && e.schoolId ? ' · ' + V.schoolOf(e.schoolId).short : ''}`, icon: 'calendar' })), actions: [{ label: 'Open calendar', go: 'calendar' }] };
    } });

  AI.intent({ id: 'student', priority: 40,
    match: (t) => { const hits = AI.findStudents(t.replace(/\b(show|find|open|who is|search|details|profile|about|student|of|me|the)\b/g, ' ').replace(/\s+/g, ' ')); return hits.length ? { hits } : null; },
    run: (a) => {
      const s = a.hits[0];
      if (a.hits.length > 1 && a.hits[1].name === s.name) {
        return { text: `I found **${a.hits.length} students** named ${s.name}. Which one?`, list: a.hits.map((x) => ({ title: x.name, sub: `${V.fmt.cls(x.grade, x.section)} · ${V.schoolOf(x.schoolId).short} · ${x.admNo}`, icon: 'user', open: x.id })) };
      }
      return {
        text: `**${s.name}** — ${V.fmt.cls(s.grade, s.section)}, roll ${s.roll}, ${V.schoolOf(s.schoolId).short}. Attendance **${s.att}%**, average score **${s.score}%** (${s.trend >= 0 ? '+' : ''}${s.trend} this term), fee ${s.fee.due ? `**${V.fmt.inr(s.fee.due)} due**` : 'fully paid'}, risk ${V.riskLabel(s.risk).toLowerCase()} (${s.risk}). Today: ${{ P: 'present', A: 'absent', L: 'arrived late' }[s.today]}.`,
        hi: `**${s.name}** — ${V.fmt.cls(s.grade, s.section)}। उपस्थिति ${s.att}%, औसत अंक ${s.score}%।`,
        actions: [{ label: 'Open profile', icon: 'user', open: s.id }],
        open: s.id,
      };
    } });

  AI.intent({ id: 'navigate', priority: 30,
    match: (t) => {
      const verb = /\b(open|show|go to|goto|take me to|navigate to|launch|view)\b/.test(t);
      const mods = Object.values(V.modules).filter((m) => V.canSee(m));
      let best = null, bestLen = 0;
      mods.forEach((m) => { [m.title, ...m.aliases].forEach((w) => { const k = w.toLowerCase(); if (k.length > 2 && new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t) && k.length > bestLen) { best = m; bestLen = k.length; } }); });
      if (!best) return null;
      if (!verb && t.split(' ').length > 4) return null;
      return { mod: best };
    },
    run: (a) => ({ text: `Opening **${a.mod.title}**.`, hi: `**${a.mod.title}** खोल रहा हूँ।`, go: a.mod.id }) });

  /* -------------------------------------------------------------- brief */
  AI.brief = () => {
    const list = activeStudents(); const a = V.attSummary(list); const f = V.feeSummary(list);
    const staff = V.db.scope('staff'); const off = staff.filter((s) => s.today === 'Leave' || s.today === 'A');
    const appr = V.db.scope('approvals', (x) => x.status === 'Pending').length;
    const rts = V.db.scope('routes'); const late = rts.filter((r) => r.status !== 'On time');
    const risk = list.filter((s) => s.risk >= 60).length;
    const pays = V.db.scope('payments', (p) => V.iso(p.at) === V.iso(V.today));
    const evToday = V.db.scope('events', (e) => e.date === V.iso(V.today));
    const exam = evToday.find((e) => e.type === 'Exam');
    let groupLine = '';
    if (V.isGroup()) {
      const per = V.schools().map((s) => ({ s, r: V.attSummary(list.filter((x) => x.schoolId === s.id)).rate })).sort((x, y) => x.r - y.r);
      groupLine = ` ${per[0].s.short} is lowest at ${Math.round(per[0].r * 100)}%; ${per[per.length - 1].s.short} leads at ${Math.round(per[per.length - 1].r * 100)}%.`;
    }
    const text = `**${Math.round(a.rate * 100)}%** of ${V.fmt.num(a.total)} students are in ${V.isGroup() ? 'school across the group' : 'school'} today — ${V.fmt.num(a.a)} absent, ${a.l} late.${groupLine} ${off.length} staff are away; ${off.filter((s) => s.type === 'Teaching').length ? 'substitutions are drafted and waiting for your nod' : 'no classes are uncovered'}. ` +
      `Fees: **${Math.round((f.paid / (f.annual || 1)) * 100)}%** of the annual demand is in, **${V.fmt.inrc(f.due)}** outstanding from ${V.fmt.num(f.defaulters)} families${pays.length ? `, and ${V.fmt.inrc(V.sum(pays, (p) => p.amount))} has come in today` : ''}. ` +
      `${late.length ? `${late.length} bus${late.length > 1 ? 'es are' : ' is'} running late — parents have been auto-notified. ` : 'All buses are on schedule. '}` +
      `The early-warning model flags **${risk} students** for follow-up${exam ? `, and pre-boards are on (${exam.title.replace('Pre-board I — ', '')})` : ''}. You have **${appr} approvals** waiting.`;
    const hi = `आज **${Math.round(a.rate * 100)}%** छात्र उपस्थित हैं — ${V.fmt.num(a.a)} अनुपस्थित और ${a.l} देर से आए। ${off.length} कर्मचारी छुट्टी पर हैं। अब तक सालाना फीस का **${Math.round((f.paid / (f.annual || 1)) * 100)}%** जमा हो चुका है, **${V.fmt.inrc(f.due)}** बकाया है। ${late.length} बसें देरी से चल रही हैं। **${risk} छात्रों** पर ध्यान देने की ज़रूरत है, और आपकी **${appr} मंज़ूरियाँ** लंबित हैं।`;
    return { text, hi };
  };

  /* ------------------------------------------------------ insight strip */
  /**
   * V.ai.strip(el, items, {title}) — items: [{ tone:'warn'|'bad'|'good'|'info', text:'**md**', action:{label, icon, run:async()→string|void}, secondary:{label, go|run} }]
   */
  AI.strip = (el, items, o = {}) => {
    if (!el || !items || !items.length) return;
    el.innerHTML = `<div class="ai-strip"><div class="ai-strip-h"><span class="orb sm"></span>${V.esc(o.title || V.aiName() + ' AI')} <span>· ${V.esc(o.sub || 'noticed ' + items.length + ' thing' + (items.length > 1 ? 's' : '') + ' worth your attention')}</span></div>
      <div class="ai-items">${items.map((it, i) => `<div class="ai-item ${it.tone || ''}" style="--i:${i}" data-i="${i}"><div class="t"><span class="tdot"></span><p>${V.md(it.text)}</p></div>${it.action || it.secondary ? `<div class="acts">${it.action ? V.ui.btn(it.action.label, { kind: 'ai', size: 'xs', icon: it.action.icon || 'sparkles', act: 'ai-run', id: i }) : ''}${it.secondary ? V.ui.btn(it.secondary.label, { kind: 'ghost', size: 'xs', act: 'ai-sec', id: i }) : ''}</div>` : ''}</div>`).join('')}</div></div>`;
    V.bind(el, {
      'ai-run': async (b) => {
        const it = items[+b.dataset.id]; const card = b.closest('.ai-item');
        b.classList.add('busy'); b.innerHTML = `${V.icon('refresh', 14)}<span>Working…</span>`;
        await AI.think(500, 900);
        let msg; try { msg = await it.action.run(); } catch (e) { console.error(e); }
        card.classList.add('done'); b.outerHTML = V.ui.badge('Done', 'good');
        if (msg !== false) V.toast(msg || `${it.action.label} — done`, { tone: 'ai' });
      },
      'ai-sec': (b) => { const it = items[+b.dataset.id]; if (it.secondary.go) V.go(it.secondary.go); else it.secondary.run && it.secondary.run(); },
    });
  };

  /** Progressive "streaming" reveal of an HTML string. */
  AI.typewrite = (el, html) => new Promise((res) => {
    const segs = String(html).split(/(<[^>]+>)/).filter(Boolean);
    const total = segs.reduce((n, s) => n + (s[0] === '<' ? 0 : s.length), 0);
    let shown = 0; el.classList.add('caret');
    const inc = Math.max(2, Math.round(total / 70));
    const step = () => {
      shown += inc; let out = '', left = shown;
      for (const s of segs) { if (s[0] === '<') { out += s; continue; } if (left <= 0) break; out += s.slice(0, left); left -= s.length; }
      el.innerHTML = out;
      if (shown < total) setTimeout(step, 18); else { el.innerHTML = html; el.classList.remove('caret'); res(); }
    };
    step();
  });

  /* ------------------------------------------------- voice → form fields */
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  AI.parseDate = (s) => {
    s = (s || '').toLowerCase();
    if (/\b(day after tomorrow|parson|parso)\b/.test(s)) return V.iso(V.addDays(V.today, 2));
    if (/\b(kal|kaal)\b/.test(s) && !/\b(beeta|beete|pichhle|gaya|gayi|tha|thi|the)\b/.test(s)) return V.iso(V.addDays(V.today, 1));
    if (/\baaj\b/.test(s)) return V.iso(V.today);
    if (/\btomorrow\b/.test(s)) return V.iso(V.addDays(V.today, 1));
    if (/\btoday\b/.test(s)) return V.iso(V.today);
    if (/\byesterday\b/.test(s)) return V.iso(V.addDays(V.today, -1));
    const wd = s.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (wd) { const target = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(wd[2]); let d = V.addDays(V.today, 1); while (d.getDay() !== target) d = V.addDays(d, 1); return V.iso(d); }
    let m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})(?:\s+(\d{4}))?/);
    let day, mon, yr;
    if (m && MONTHS.some((x) => x.startsWith(m[2].slice(0, 3)))) { day = +m[1]; mon = MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3))); yr = m[3] ? +m[3] : null; }
    else { m = s.match(/\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/); if (m && MONTHS.some((x) => x.startsWith(m[1].slice(0, 3)))) { mon = MONTHS.findIndex((x) => x.startsWith(m[1].slice(0, 3))); day = +m[2]; yr = m[3] ? +m[3] : null; } }
    if (day == null) { m = s.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/); if (m) { day = +m[1]; mon = +m[2] - 1; yr = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null; } }
    if (day == null) { m = s.match(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2})(?:st|nd|rd|th)\b/); if (m) { day = +(m[1] || m[2]); let d = new Date(V.today.getFullYear(), V.today.getMonth(), day); if (d < V.today) d = new Date(V.today.getFullYear(), V.today.getMonth() + 1, day); if (day >= 1 && day <= 31) return V.iso(d); } }
    if (day == null || mon < 0) return null;
    if (!yr) { yr = V.today.getFullYear(); if (new Date(yr, mon, day) < V.addDays(V.today, -60)) yr++; }
    return V.iso(new Date(yr, mon, day));
  };
  AI.parseTime = (s) => {
    const m = (s || '').toLowerCase().match(/\b(\d{1,2})(?:[:.\s](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
    if (!m) return null; let h = +m[1]; const mm = m[2] ? +m[2] : 0; const ap = m[3] ? m[3][0] : null;
    if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0; if (!ap && h < 7) h += 12;
    if (h > 23 || mm > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };
  AI.parseAmount = (s) => {
    s = (s || '').toLowerCase().replace(/,/g, '');
    let m = s.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|l)\b/); if (m) return Math.round(+m[1] * 1e5);
    m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand)\b/); if (m) return Math.round(+m[1] * 1e3);
    m = s.match(/(\d+(?:\.\d+)?)\s*(crore|cr)\b/); if (m) return Math.round(+m[1] * 1e7);
    m = s.match(/\d+(?:\.\d+)?/); return m ? +m[0] : null;
  };
  const optVal = (o) => (o && typeof o === 'object' ? o.value : o);
  const optLab = (o) => (o && typeof o === 'object' ? o.label : o);
  const matchOption = (f, txt) => {
    const low = ' ' + (txt || '').toLowerCase() + ' ';
    if (/grade|class/.test(f.key)) {
      const c = AI.parseClass(AI.norm(txt));
      if (c) { const o = (f.options || []).find((x) => String(optVal(x)).toLowerCase() === c.grade.toLowerCase() || String(optLab(x)).toLowerCase() === V.fmt.grade(c.grade).toLowerCase()); if (o) return optVal(o); }
    }
    let best = null, bl = 0;
    (f.options || []).forEach((o) => { const lab = String(optLab(o)).toLowerCase(); const val = String(optVal(o)).toLowerCase();
      [lab, val].forEach((w) => { if (w.length >= 2 && (low.includes(' ' + w + ' ') || (w.length > 3 && low.includes(w))) && w.length > bl) { best = optVal(o); bl = w.length; } }); });
    if (best == null) {
      const toks = low.split(/\s+/).filter((w) => w.length >= 3);
      const hits = (f.options || []).filter((o) => { const lab = String(optLab(o)).toLowerCase(); return toks.some((w) => lab.split(/[\s/()-]+/).some((p) => p.length >= 3 && (p.startsWith(w) || w.startsWith(p)))); });
      if (hits.length === 1) best = optVal(hits[0]);
    }
    return best;
  };
  AI.extract = (raw, fields) => {
    const text = ' ' + String(raw || '').replace(/\s+/g, ' ').trim() + ' ';
    const low = text.toLowerCase();
    const out = {};
    const hits = [];
    fields.forEach((f) => {
      if (f.type === 'section') return;
      const words = [f.label, ...(f.aliases || [])].map((w) => String(w).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()).filter((w) => w.length > 1);
      words.forEach((w) => { let i = low.indexOf(' ' + w + ' '); while (i >= 0) { hits.push({ f, start: i + 1, end: i + 1 + w.length }); i = low.indexOf(' ' + w + ' ', i + 1); } });
    });
    hits.sort((a, b) => a.start - b.start || b.end - a.end);
    const clean = hits.filter((h, i) => !hits.some((o, j) => j !== i && o.start <= h.start && o.end >= h.end && (o.end - o.start) > (h.end - h.start)));
    const used = new Set();
    clean.forEach((h, i) => {
      if (used.has(h.f.key)) return;
      const next = clean.slice(i + 1).find((x) => x.start >= h.end && x.f.key !== h.f.key);
      let val = text.slice(h.end, next ? next.start : undefined);
      val = val.replace(/^\s*(is|are|was|will be|should be|=|:|-|–|of|as|to|for|named|called)\b\s*/i, '').replace(/^\s*(is|are|of)\s+/i, '');
      val = val.replace(/[\s,.;]+(and|also|then|plus)?[\s,.;]*$/i, '').trim();
      const f = h.f; let v = null;
      if (f.type === 'select') v = matchOption(f, val) ?? null;
      else if (f.type === 'number') v = AI.parseAmount(val);
      else if (f.type === 'tel') { const d = val.replace(/\D/g, ''); v = d.length >= 10 ? d.slice(-10) : null; }
      else if (f.type === 'email') { const e = val.replace(/\s+at\s+(the\s+rate\s+)?/i, '@').replace(/\s+dot\s+/gi, '.').replace(/\s+/g, '').match(/[\w.+-]+@[\w-]+\.[\w.]+/); v = e ? e[0].toLowerCase() : null; }
      else if (f.type === 'date') v = AI.parseDate(val);
      else if (f.type === 'time') v = AI.parseTime(val);
      else if (f.type === 'checkbox') v = /\b(yes|true|required|needed|on|haan|ha)\b/i.test(val) ? true : /\b(no|false|not|off)\b/i.test(val) ? false : null;
      else if (f.type === 'chips') { v = (f.options || []).filter((o) => val.toLowerCase().includes(String(o).toLowerCase())); if (!v.length) v = null; }
      else { let s = f.type === 'textarea' ? val : val.split(/[,;]| and | with /i)[0]; s = s.trim(); if (s) v = /name|father|mother|guardian|parent|person|driver|visitor|host|teacher|author/i.test(f.key + ' ' + (f.label || '')) && f.type !== 'textarea' ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : s.charAt(0).toUpperCase() + s.slice(1); }
      if (v != null && v !== '') { out[f.key] = v; used.add(f.key); }
    });
    // heuristics for fields that were not named explicitly
    fields.forEach((f) => {
      if (out[f.key] != null || f.type === 'section') return;
      if (f.type === 'tel') { const m = text.replace(/(\d)[\s-](?=\d)/g, '$1').match(/\b(?:\+?91)?([6-9]\d{9})\b/); if (m && !Object.values(out).includes(m[1])) out[f.key] = m[1]; }
      else if (f.type === 'email') { const m = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (m) out[f.key] = m[0].toLowerCase(); }
      else if (f.type === 'select') { const v = matchOption(f, text); if (v != null && ((f.options || []).length < 40)) { const lab = String(v); if (lab.length >= 3 || /grade|class/.test(f.key)) out[f.key] = v; } }
      else if (f.type === 'date' && /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}\/\d{1,2})\b/i.test(text)) { const d = AI.parseDate(text); if (d && !Object.values(out).includes(d)) out[f.key] = d; }
      else if (f.type === 'time' && /\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(text)) { const tm = AI.parseTime(text.match(/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i)[0]); if (tm) out[f.key] = tm; }
      else if (f.type === 'chips') { const v = (f.options || []).filter((o) => low.includes(String(o).toLowerCase())); if (v.length) out[f.key] = v; }
    });
    return out;
  };

  /* ============================================================ COPILOT */
  const cp = { el: null, msgs: [] };
  AI.mountCopilot = () => {
    const el = document.createElement('aside');
    el.className = 'copilot'; el.id = 'copilot';
    el.innerHTML = `
      <div class="cp-h"><span class="orb md"></span><div class="grow"><b>${V.esc(V.aiName())} AI</b><small>Answers from your live school data · English & हिन्दी</small></div>${V.ui.btn('', { kind: 'ghost', size: 'sm', icon: 'x', act: 'cp-close', tip: 'Close' })}</div>
      <div class="cp-msgs"></div>
      <div class="cp-sugg"></div>
      <div class="cp-in"><textarea rows="1" placeholder="Ask anything — “who is absent in 8B?”"></textarea>${V.ui.btn('', { kind: 'soft', size: 'sm', icon: 'mic', act: 'cp-mic', tip: 'Speak' })}${V.ui.btn('', { kind: 'primary', size: 'sm', icon: 'send', act: 'cp-send', tip: 'Send' })}</div>`;
    document.body.appendChild(el);
    cp.el = el;
    const ta = el.querySelector('textarea');
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const v = ta.value.trim(); if (v) { ta.value = ''; AI.send(v); } } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
    V.bind(el, {
      'cp-close': () => AI.close(),
      'cp-send': () => { const v = ta.value.trim(); if (v) { ta.value = ''; AI.send(v); } },
      'cp-mic': () => V.voice.open(),
      'cp-sug': (b) => AI.send(b.dataset.q),
      'cp-act': (b) => runAction(cp.acts[+b.dataset.i]),
      'cp-open': (b) => V.openRecord(b.dataset.id),
    });
    cp.acts = [];
    drawSuggestions();
    if (!cp.msgs.length) addAI({ text: `Hi ${V.role().name.split(' ').slice(1, 2).join('') || 'there'} — I’m connected to attendance, fees, transport, HR, hostel, security and every other module. Ask a question or give an instruction; I can also **act** (mark attendance, send reminders, approve requests).`, hi: '' }, false);
  };
  const SUGG = ['Brief me on today', 'Who is absent in 8B?', 'Fee defaulters', 'Where is bus 4?', 'Teachers on leave', 'At-risk students', 'Pending approvals', 'आज की उपस्थिति दिखाओ'];
  function drawSuggestions() { cp.el.querySelector('.cp-sugg').innerHTML = SUGG.map((q) => `<button type="button" class="chip" data-act="cp-sug" data-q="${V.esc(q)}">${V.esc(q)}</button>`).join(''); }
  function runAction(a) {
    if (!a) return;
    if (a.go) { V.go(a.go); if (innerWidth < 1400) AI.close(); }
    else if (a.open) V.openRecord(a.open, a.kind);
    else if (a.ask) AI.send(a.ask);
    else if (a.run) a.run();
  }
  AI.runAction = runAction;
  function respHtml(res, lang) {
    const txt = lang === 'hi' && res.hi ? res.hi : res.text;
    let h = `<div class="ai-body">${V.md(txt).replace(/\n/g, '<br>')}</div>`;
    if (res.list && res.list.length) h += `<div class="mini">${res.list.map((l) => `<div class="li ${l.open ? 'clk' : ''}" ${l.open ? `data-act="cp-open" data-id="${l.open}"` : ''}><span class="ico ${l.tone || ''}">${V.icon(l.icon || 'dot', 16)}</span><div class="t"><b>${V.esc(l.title)}</b><small>${V.esc(l.sub || '')}</small></div></div>`).join('')}</div>`;
    return h;
  }
  function actsHtml(res) {
    if (!res.actions || !res.actions.length) return '';
    return `<div class="acts">${res.actions.map((a) => { cp.acts.push(a); return V.ui.btn(a.label, { kind: a.run ? 'ai' : 'soft', size: 'xs', icon: a.icon || (a.go ? 'arrow-right' : a.open ? 'user' : 'sparkles'), act: 'cp-act', attrs: `data-i="${cp.acts.length - 1}"` }); }).join('')}</div>`;
  }
  function addAI(res, animate = true) {
    const box = cp.el.querySelector('.cp-msgs');
    const m = document.createElement('div'); m.className = 'msg ai';
    const lang = res.lang || 'en';
    m.innerHTML = `<span class="orb sm" style="margin-top:4px"></span><div class="bub"><div class="txt"></div>${res.intent && res.intent !== 'fallback' ? `<div class="src">${V.icon('sparkles', 11)}Answered from live data · ${V.esc(V.scopeLabel())}</div>` : ''}</div>`;
    box.appendChild(m);
    const txt = m.querySelector('.txt');
    const html = respHtml(res, lang);
    const finish = () => { txt.insertAdjacentHTML('afterend', actsHtml(res)); box.scrollTop = box.scrollHeight; };
    if (animate) AI.typewrite(txt, html).then(finish); else { txt.innerHTML = html; finish(); }
    box.scrollTop = box.scrollHeight;
    cp.msgs.push({ role: 'ai', res });
  }
  AI.send = async (text) => {
    if (!cp.el) AI.mountCopilot();
    AI.open();
    const box = cp.el.querySelector('.cp-msgs');
    const u = document.createElement('div'); u.className = 'msg me'; u.textContent = text; box.appendChild(u);
    cp.msgs.push({ role: 'me', text });
    const th = document.createElement('div'); th.className = 'msg ai'; th.innerHTML = '<span class="orb sm" style="margin-top:4px"></span><div class="bub"><span class="dots"><i></i><i></i><i></i></span></div>'; box.appendChild(th);
    box.scrollTop = box.scrollHeight;
    await AI.think();
    th.remove();
    const res = AI.ask(text);
    addAI(res);
    if (res.go) setTimeout(() => V.go(res.go), 500);
    return res;
  };
  AI.open = (q) => { if (!cp.el) AI.mountCopilot(); cp.el.classList.add('open'); if (q) AI.send(q); else setTimeout(() => cp.el.querySelector('textarea').focus(), 300); };
  AI.close = () => cp.el && cp.el.classList.remove('open');
  AI.toggle = () => (cp.el && cp.el.classList.contains('open') ? AI.close() : AI.open());

  /* ============================================================== VOICE */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voice = (V.voice = { supported: !!SR, speaking: false });
  voice.lang = () => (V.state.ui.lang === 'hi' ? 'hi-IN' : 'en-IN');
  voice.speak = (text, lang) => {
    if (!window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(AI.plain(text).replace(/₹/g, ' rupees ').replace(/ L\b/g, ' lakh').replace(/ Cr\b/g, ' crore'));
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; u.rate = 1.03; u.pitch = 1;
      const vs = speechSynthesis.getVoices(); const pick = vs.find((x) => x.lang === u.lang) || vs.find((x) => x.lang.startsWith(u.lang.slice(0, 2)));
      if (pick) u.voice = pick;
      speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  };
  voice.stop = () => { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* ignore */ } };

  function meter(onLevel) {
    let stream, ctx, raf, stopped = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return () => {};
    navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
      if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const loop = () => { an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4)); raf = requestAnimationFrame(loop); };
      loop();
    }).catch(() => {});
    return () => { stopped = true; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close().catch(() => {}); onLevel(0); };
  }

  const EXAMPLES = {
    en: ['Brief me on today', 'Who is absent in 8B?', 'Mark roll 3 and 7 absent in 6A', 'Fee defaulters', 'Where is bus 4?', 'Teachers on leave today', 'Show Aarav Sharma', 'Open hostel'],
    hi: ['आज का सारांश बताओ', 'आज की उपस्थिति दिखाओ', 'फीस बकाया दिखाओ', 'बस 4 कहाँ है', 'शिक्षक छुट्टी पर'],
  };

  /** mode 'command' runs the intent; mode 'capture' resolves with the transcript. */
  function overlay(mode, cfg = {}) {
    return new Promise((resolve) => {
      voice.stop();
      const el = document.createElement('div'); el.className = 'voice';
      const lang = () => V.state.ui.lang;
      el.innerHTML = `
        <button type="button" class="voice-x" data-act="x" aria-label="Close">${V.icon('x', 20)}</button>
        <div class="voice-in">
          <div class="voice-lang"><button type="button" data-act="lang" data-v="en" class="${lang() === 'en' ? 'on' : ''}">English</button><button type="button" data-act="lang" data-v="hi" class="${lang() === 'hi' ? 'on' : ''}">हिन्दी</button></div>
          <div class="orb-wrap" data-act="orb" style="cursor:pointer"><span class="orb-ring"></span><span class="orb-ring"></span><span class="orb-ring"></span><div class="orb"></div></div>
          <div class="voice-state"><i></i><span class="vs">Starting…</span></div>
          <div class="voice-tx">${mode === 'capture' ? V.esc(cfg.hint || 'Say the details') : 'Ask anything about your school'}</div>
          <div class="voice-ans hide"></div>
          <div class="voice-ex">${(mode === 'capture' ? (cfg.sample ? [cfg.sample] : []) : EXAMPLES[lang()] || EXAMPLES.en).map((q) => `<button type="button" data-act="ex" data-q="${V.esc(q)}">${mode === 'capture' ? 'Use example: ' : ''}${V.esc(q)}</button>`).join('')}</div>
          <form class="voice-type"><input placeholder="${mode === 'capture' ? 'Or type the sentence here…' : 'Or type your question…'}"><button class="btn btn-brand btn-lg" type="submit">${V.icon('arrow-right', 18)}</button></form>
          <div class="voice-note">${voice.supported ? 'Tap the orb to talk again · Esc to close' : 'Live voice capture needs Chrome or Edge with microphone access. You can type, or tap an example to simulate speech.'}</div>
        </div>`;
      document.body.appendChild(el);
      const orb = el.querySelector('.orb'), vs = el.querySelector('.vs'), tx = el.querySelector('.voice-tx'), ans = el.querySelector('.voice-ans'), dot = el.querySelector('.voice-state i');
      let rec = null, stopMeter = () => {}, closed = false, lastAns = null;
      const setLvl = (l) => orb.style.setProperty('--lvl', l.toFixed(3));
      const state = (s, live) => { vs.textContent = s; dot.style.display = live ? '' : 'none'; };
      const close = (val) => { if (closed) return; closed = true; try { rec && rec.abort(); } catch (e) { /* ignore */ } stopMeter(); voice.stop(); el.remove(); document.removeEventListener('keydown', onKey, true); resolve(val); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
      document.addEventListener('keydown', onKey, true);

      const handle = async (text) => {
        try { rec && rec.abort(); } catch (e) { /* ignore */ }
        stopMeter();
        tx.innerHTML = `“${V.esc(text)}”`;
        if (mode === 'capture') { state('Got it — filling the form', false); await V.sleep(550); close(text); return; }
        state('Thinking…', false);
        ans.classList.add('hide');
        await AI.think(350, 700);
        const res = AI.ask(text); lastAns = res;
        const l = res.lang || 'en';
        cp.acts = cp.acts || [];
        ans.innerHTML = `<div class="ai-body"></div>`;
        ans.classList.remove('hide');
        const acts = (res.actions || []).slice(0, 3);
        await AI.typewrite(ans.querySelector('.ai-body'), V.md(l === 'hi' && res.hi ? res.hi : res.text).replace(/\n/g, '<br>'));
        if (res.list && res.list.length) ans.insertAdjacentHTML('beforeend', `<div style="margin-top:10px;display:flex;flex-direction:column;gap:6px">${res.list.slice(0, 4).map((x) => `<div style="display:flex;gap:10px;align-items:center;font-size:13px">${V.icon(x.icon || 'dot', 15)}<b style="font-weight:560">${V.esc(x.title)}</b><span style="opacity:.6">${V.esc(x.sub || '')}</span></div>`).join('')}</div>`);
        if (acts.length) ans.insertAdjacentHTML('beforeend', `<div class="acts">${acts.map((a, i) => V.ui.btn(a.label, { kind: 'soft', size: 'sm', icon: a.icon || 'arrow-right', act: 'va', attrs: `data-i="${i}"` })).join('')}</div>`);
        voice.speak(l === 'hi' && res.hi ? res.hi : res.text, l);
        state(voice.supported ? 'Tap the orb to ask again' : 'Ask another question', false);
        if (res.go) setTimeout(() => V.go(res.go), 400);
        if (res.open) setTimeout(() => { close(null); V.openRecord(res.open, res.kind); }, 1600);
      };

      const listen = () => {
        if (!voice.supported) { state('Voice capture unavailable here — type or tap an example', false); return; }
        try {
          rec = new SR(); rec.lang = voice.lang(); rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
          let finalTxt = '';
          rec.onstart = () => { state('Listening…', true); stopMeter = meter(setLvl); };
          rec.onresult = (e) => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalTxt += r[0].transcript; else interim += r[0].transcript; } tx.innerHTML = `${V.esc(finalTxt)}<span class="interim">${V.esc(interim)}</span>`; };
          rec.onerror = (e) => { stopMeter(); const msg = { 'not-allowed': 'Microphone permission was blocked — allow it in the address bar, or type below', 'no-speech': 'I didn’t catch that — tap the orb and try again', network: 'The speech service isn’t reachable from this browser — type or tap an example', 'audio-capture': 'No microphone found — type or tap an example' }[e.error] || 'Voice capture stopped — tap the orb to retry'; state(msg, false); };
          rec.onend = () => { stopMeter(); if (finalTxt.trim() && !closed) handle(finalTxt.trim()); else if (vs.textContent === 'Listening…') state('Tap the orb to talk', false); };
          rec.start();
        } catch (e) { state('Voice capture unavailable — type or tap an example', false); }
      };

      V.bind(el, {
        x: () => close(null),
        orb: () => { voice.stop(); ans.classList.add('hide'); tx.textContent = 'Listening…'; listen(); },
        lang: (b) => { V.setLang(b.dataset.v); V.$$('.voice-lang button', el).forEach((x) => x.classList.toggle('on', x === b)); if (mode === 'command') el.querySelector('.voice-ex').innerHTML = (EXAMPLES[b.dataset.v] || EXAMPLES.en).map((q) => `<button type="button" data-act="ex" data-q="${V.esc(q)}">${V.esc(q)}</button>`).join(''); },
        ex: async (b) => { try { rec && rec.abort(); } catch (e) { /* ignore */ } stopMeter(); const q = b.dataset.q; tx.textContent = ''; state('Listening… (simulated)', true); for (let i = 1; i <= q.length; i += 2) { tx.textContent = q.slice(0, i); setLvl(0.3 + Math.random() * 0.5); await V.sleep(28); } setLvl(0); handle(q); },
        va: (b) => { const a = lastAns && lastAns.actions[+b.dataset.i]; if (!a) return; if (a.go || a.open) close(null); runAction(a); },
      });
      el.querySelector('.voice-type').addEventListener('submit', (e) => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (v) { e.target.querySelector('input').value = ''; handle(v); } });
      if (voice.supported) setTimeout(listen, 250); else state('Voice capture unavailable here — type or tap an example', false);
    });
  }
  voice.open = () => overlay('command');
  voice.capture = (cfg) => overlay('capture', cfg);
})();

/* Shared by the copilot, voice and palette: open whatever record an answer points at. */
V.openRecord = (id, kind) => {
  if (!id) return;
  if (kind === 'staff' || (!kind && V.db.get('staff', id))) { if (V.openStaff) return V.openStaff(id); return V.go('hr'); }
  if (V.openStudent) V.openStudent(id);
};
/** The assistant's display name (Settings → AI can rename it). */
V.aiName = () => { const n = ((((V.state || {}).kv || {}).settings || {}).ai || {}).name; return (n && String(n).trim()) || 'Vidyora'; };

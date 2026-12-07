/* Library — catalogue (DDC, racks, ISBN scan), circulation desk (issue / return / renew, ₹2/day fines), overdue
   automation, member reading history and streaks, e-library, and reading insights with AI recommendations.
   Collections: books, bookLoans, eResources. kv: libAuto (automation rules), libPurchase (purchase list).
   Member statistics (books read this year, streaks) are derived from seeded hashes; only real loans persist. */
(function () {
  'use strict';
  const V = window.V;
  const M = 'library';
  const FINE = 2, LOAN_DAYS = 14, MAX_RENEW = 2, LOST_DAYS = 45;
  const LIMIT = { student: 2, staff: 5 };

  /* ----------------------------------------------------------- catalogue data */
  const PUBS = [['Kesari Leaf Press', '93214'], ['Tarang Books', '90418'], ['Banyan Shelf Publishers', '95127'], ['Ankur Children’s Books', '92306'], ['Lotus Quill Press', '94582'], ['Shabd Sagar Prakashan', '91753'], ['Indus Primer House', '96630'], ['Monsoon Page Publishers', '97045']];
  // [title, author, language, DDC, genre, min level, max level, public-domain classic?]
  const CAT = [
    ['The Jungle Book', 'Rudyard Kipling', 'English', '823.8', 'Classics', 3, 5, 1], ['Treasure Island', 'Robert Louis Stevenson', 'English', '823.8', 'Classics', 4, 5, 1],
    ['Alice’s Adventures in Wonderland', 'Lewis Carroll', 'English', '823.8', 'Classics', 3, 4, 1], ['Gulliver’s Travels', 'Jonathan Swift', 'English', '823.5', 'Classics', 4, 6, 1],
    ['Little Women', 'Louisa May Alcott', 'English', '813.4', 'Classics', 4, 6, 1], ['Black Beauty', 'Anna Sewell', 'English', '823.8', 'Classics', 3, 4, 1],
    ['The Secret Garden', 'Frances Hodgson Burnett', 'English', '823.912', 'Classics', 3, 5, 1], ['Heidi', 'Johanna Spyri', 'English', '833.8', 'Classics', 3, 4, 1],
    ['Oliver Twist', 'Charles Dickens', 'English', '823.8', 'Classics', 5, 6, 1], ['Around the World in Eighty Days', 'Jules Verne', 'English', '843.8', 'Classics', 4, 5, 1],
    ['The Adventures of Tom Sawyer', 'Mark Twain', 'English', '813.4', 'Classics', 4, 5, 1], ['The Wind in the Willows', 'Kenneth Grahame', 'English', '823.912', 'Classics', 3, 4, 1],
    ['Aesop’s Fables', 'Aesop', 'English', '398.2', 'Folk tales', 2, 3, 1], ['The Panchatantra', 'Vishnu Sharma', 'English', '398.2', 'Folk tales', 2, 4, 1],
    ['Jataka Tales', 'Traditional', 'English', '398.2', 'Folk tales', 2, 3, 1], ['Gitanjali', 'Rabindranath Tagore', 'English', '891.441', 'Poetry', 5, 6, 1],
    ['Kabuliwala and Other Stories', 'Rabindranath Tagore', 'English', '891.443', 'Classics', 4, 6, 1], ['The Story of My Experiments with Truth', 'M. K. Gandhi', 'English', '954.035', 'Biography', 5, 6, 1],
    ['A Christmas Carol', 'Charles Dickens', 'English', '823.8', 'Classics', 4, 5, 1], ['The Call of the Wild', 'Jack London', 'English', '813.52', 'Classics', 4, 5, 1],
    ['Pride and Prejudice', 'Jane Austen', 'English', '823.7', 'Classics', 6, 6, 1], ['The Time Machine', 'H. G. Wells', 'English', '823.912', 'Classics', 5, 6, 1],
    ['Anne of Green Gables', 'L. M. Montgomery', 'English', '813.52', 'Classics', 4, 5, 1], ['Robinson Crusoe', 'Daniel Defoe', 'English', '823.5', 'Classics', 4, 5, 1],
    ['The Discovery of India', 'Jawaharlal Nehru', 'English', '954', 'History', 6, 6, 1],
    ['गोदान', 'प्रेमचंद', 'Hindi', '891.433', 'Hindi literature', 5, 6, 1], ['निर्मला', 'प्रेमचंद', 'Hindi', '891.433', 'Hindi literature', 5, 6, 1],
    ['ईदगाह और अन्य कहानियाँ', 'प्रेमचंद', 'Hindi', '891.433', 'Hindi literature', 3, 5, 1], ['मानसरोवर — भाग 1', 'प्रेमचंद', 'Hindi', '891.433', 'Hindi literature', 4, 6, 1],
    ['पंचतंत्र की कहानियाँ', 'विष्णु शर्मा', 'Hindi', '398.2', 'Folk tales', 2, 4, 1], ['चंद्रकांता', 'देवकीनंदन खत्री', 'Hindi', '891.433', 'Hindi literature', 5, 6, 1],
    ['भारत-भारती', 'मैथिलीशरण गुप्त', 'Hindi', '891.431', 'Poetry', 5, 6, 1], ['कामायनी', 'जयशंकर प्रसाद', 'Hindi', '891.431', 'Poetry', 6, 6, 1],
    ['अभिज्ञानशाकुन्तलम्', 'कालिदास', 'Sanskrit', '891.22', 'Sanskrit', 5, 6, 1], ['हितोपदेश', 'नारायण पण्डित', 'Sanskrit', '891.23', 'Sanskrit', 4, 6, 1], ['मेघदूतम्', 'कालिदास', 'Sanskrit', '891.21', 'Sanskrit', 6, 6, 1],
    ['The Monsoon Mystery', 'Meera Sundaram', 'English', '823.92', 'Fiction', 3, 4], ['The Clockmaker of Chandni Chowk', 'Arjun Mehra', 'English', '823.92', 'Fiction', 4, 5],
    ['Stars over Spiti', 'Kavya Negi', 'English', '823.92', 'Fiction', 4, 5], ['Robo Raju', 'Nikhil Bhat', 'English', '823.92', 'Fiction', 2, 3],
    ['Diya’s Science Diary', 'Ananya Rao', 'English', '500', 'Science', 3, 4], ['Whispers in the Sundarbans', 'Ritwik Sen', 'English', '823.92', 'Fiction', 4, 5],
    ['The Kite That Flew to Kashi', 'Sunaina Kapoor', 'English', '823.92', 'Fiction', 3, 4], ['Numbers Everywhere', 'Prakash Iyer', 'English', '510', 'Mathematics', 3, 4],
    ['My First Atlas of India', 'Banyan Shelf editorial team', 'English', '912.54', 'Geography', 2, 4], ['The Young Coder’s Handbook', 'Rohan Desai', 'English', '005.13', 'Computers', 4, 5],
    ['Rivers of India', 'Lata Venkatesh', 'English', '551.48', 'Geography', 4, 5], ['Tales from the Thar', 'Mahesh Rathore', 'English', '398.2095', 'Folk tales', 3, 5],
    ['The Brave Girl of Bastar', 'Shalini Mandavi', 'English', '823.92', 'Fiction', 3, 4], ['Quantum Quest: Physics for Curious Minds', 'Vikram Sethi', 'English', '530', 'Science', 5, 6],
    ['The Chemistry Kitchen', 'Farah Qureshi', 'English', '540', 'Science', 4, 5], ['Life in a Drop of Pond Water', 'Meenal Joshi', 'English', '579', 'Science', 4, 5],
    ['Freedom’s Footsteps: India 1857–1947', 'Aditya Bhardwaj', 'English', '954.03', 'History', 5, 6], ['Money Matters for Teens', 'Neha Agrawal', 'English', '332.024', 'Commerce', 5, 6],
    ['Mind Over Marks: Study Skills that Work', 'Radhika Menon', 'English', '371.3', 'Self-help', 5, 6], ['Olympiad Mathematics Primer', 'S. Raghunathan', 'English', '510.76', 'Mathematics', 4, 5],
    ['Board Exam Science Practice — Class 10', 'Kesari Leaf editorial board', 'English', '507.6', 'Science', 5, 5], ['गणित की दुनिया', 'सुरेश त्रिपाठी', 'Hindi', '510', 'Mathematics', 3, 4],
    ['चाँद पर चिंटू', 'रचना श्रीवास्तव', 'Hindi', '891.433', 'Hindi literature', 2, 3], ['नन्ही चिड़िया का घर', 'कमला दीक्षित', 'Hindi', '891.433', 'Picture books', 1, 2],
    ['विज्ञान के चमत्कार', 'अनिल वर्मा', 'Hindi', '500', 'Science', 4, 5], ['Moti the Elephant', 'Priya Nair', 'English', '823.92', 'Picture books', 1, 2],
    ['Chintu Counts to Ten', 'Asha Menon', 'English', '513.2', 'Picture books', 1, 1], ['Grandma’s Spice Box', 'Lalitha Krishnan', 'English', '823.92', 'Picture books', 1, 2],
    ['The Little Mango Tree', 'Sanjay Pillai', 'English', '823.92', 'Picture books', 1, 2], ['ABC of Indian Animals', 'Ankur editorial team', 'English', '590.954', 'Picture books', 1, 1],
    ['Concise English–Hindi Dictionary', 'Shabd Sagar editorial board', 'English', '491.433', 'Reference', 4, 6], ['Encyclopaedia of Indian Science and Inventions', 'Indus Primer editorial board', 'English', '509.54', 'Reference', 4, 6],
    ['Accountancy Made Simple — Class 11', 'Rakesh Bansal', 'English', '657', 'Commerce', 6, 6], ['Python for School Projects', 'Ishita Kulkarni', 'English', '005.133', 'Computers', 5, 6],
    ['The Human Body Explained', 'Sameer Khanna', 'English', '612', 'Science', 4, 6], ['Great Indian Scientists', 'Usha Ramaswamy', 'English', '509.22', 'Biography', 4, 5],
    ['Hockey Heroes of India', 'Manpreet Gill', 'English', '796.355', 'Sports', 4, 5], ['Rangoli and Folk Art Patterns', 'Gauri Deshmukh', 'English', '745.0954', 'Arts', 3, 5],
    ['बाल कवितावली', 'कमला दीक्षित (संकलन)', 'Hindi', '891.431', 'Poetry', 2, 3], ['Ganga: A River’s Journey', 'Lata Venkatesh', 'English', '551.48', 'Geography', 3, 4],
  ];
  const GENRES = ['Classics', 'Fiction', 'Folk tales', 'Picture books', 'Hindi literature', 'Poetry', 'Sanskrit', 'Science', 'Mathematics', 'History', 'Geography', 'Biography', 'Computers', 'Commerce', 'Self-help', 'Reference', 'Sports', 'Arts'];
  const LEVELS = { 1: 'L1 · Pre-primary', 2: 'L2 · Classes 1–2', 3: 'L3 · Classes 3–5', 4: 'L4 · Classes 6–8', 5: 'L5 · Classes 9–10', 6: 'L6 · Classes 11–12' };
  const levelOf = (g) => { const i = V.gradeIndex(g); return i < 3 ? 1 : i < 5 ? 2 : i < 8 ? 3 : i < 11 ? 4 : i < 13 ? 5 : 6; };
  const DDC = [['000', 'Computers & general works'], ['100', 'Philosophy & psychology'], ['200', 'Religion'], ['300', 'Social sciences'], ['400', 'Language'], ['500', 'Science & mathematics'], ['600', 'Technology & health'], ['700', 'Arts & sports'], ['800', 'Literature'], ['900', 'History & geography']];
  const ddcClass = (d) => { const h = String(d).slice(0, 1) + '00'; return (DDC.find((x) => x[0] === h) || DDC[0]); };
  const rackFor = (b) => (b.genre === 'Picture books' ? 'J1' : /^891\.[24]/.test(b.ddc) ? 'R7' : { '0': 'R1', '1': 'R1', '2': 'R1', '3': 'R2', '4': 'R2', '5': 'R3', '6': 'R4', '7': 'R4', '8': 'R5', '9': 'R8' }[b.ddc[0]] || 'R6');
  const isbn13 = (pub, n) => { const d = ('97881' + pub + String(n).padStart(2, '0')).split('').map(Number); const s = d.reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0); const c = (10 - (s % 10)) % 10; const raw = d.join('') + c; return `${raw.slice(0, 3)}-${raw.slice(3, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 12)}-${raw.slice(12)}`; };
  const PRICE = { 'Picture books': [120, 260], Reference: [480, 950], Commerce: [320, 560], Computers: [340, 620], Science: [240, 520], Classics: [150, 340] };

  /* ------------------------------------------------------------------- seed */
  function seed() {
    if (!V.db.has('books')) {
      const r = V.seeded(91301); const out = [];
      V.schools().forEach((sc) => {
        const junior = !sc.grades.includes('12'); const maxL = Math.max(...sc.grades.map(levelOf)); const minL = Math.min(...sc.grades.map(levelOf));
        const pool = CAT.map((c, i) => [c, i]).filter(([c]) => c[5] <= maxL && c[6] >= minL);
        const pick = junior ? pool : r.sample(pool, Math.min(pool.length, sc.id === 'ddn' ? 58 : 56));
        pick.forEach(([c, ci], k) => {
          const [title, author, lang, ddc, genre, lmin, lmax, pd] = c; const pub = pd || r.chance(0.5) ? r.pick(PUBS) : PUBS[V.hash(author) % PUBS.length];
          const pop = genre === 'Reference' ? 0.4 : lmin <= 4 && lmax >= 3 ? 1.4 : 1; const copies = genre === 'Reference' ? r.int(1, 2) : Math.max(2, Math.round(r.int(2, 5) * pop));
          const pr = PRICE[genre] || [180, 420];
          const b = { id: `bk-${sc.id}-${String(k + 1).padStart(3, '0')}`, schoolId: sc.id, acc: `${sc.code}/L/${String(10000 + ci * 37 + k * 3 + r.int(0, 2)).padStart(5, '0')}`, isbn: isbn13(pub[1], ci), title, author, pub: pub[0], ed: pd ? r.pick(['Reprint 2021', 'Reprint 2023', '2nd', '3rd']) : r.pick(['1st', '1st', '2nd']), year: pd ? r.int(2014, 2024) : r.int(2016, 2025), lang, ddc, genre, lmin, lmax, copies, avail: copies, price: Math.round(r.int(pr[0], pr[1]) / 5) * 5, src: r.chance(0.16) ? 'Donation' : 'Purchase', cond: r.weighted([['New', 14], ['Good', 58], ['Fair', 21], ['Poor', 7]]), added: V.iso(V.addDays(V.today, -r.int(20, 2200))), issues: Math.round(r.int(4, 46) * pop * (genre === 'Reference' ? 0.3 : 1)) };
          b.rack = `${rackFor(b)}-S${1 + (V.hash(title) % 5)}`; out.push(b);
        });
      });
      V.db.set('books', out);
    }
    if (!V.db.has('bookLoans')) {
      const r = V.seeded(91302); const out = []; const books = V.db.all('books');
      V.schools().forEach((sc) => {
        const studs = V.db.where('students', (s) => s.schoolId === sc.id && s.status === 'Active' && V.gradeIndex(s.grade) >= 3);
        const staff = V.db.where('staff', (s) => s.schoolId === sc.id && s.type === 'Teaching' && s.role !== 'Principal');
        const bks = books.filter((b) => b.schoolId === sc.id && b.genre !== 'Reference');
        const used = new Set();
        const loanFor = (member, mtype, issuedOff, returnedOff) => {
          const lv = mtype === 'student' ? levelOf(member.grade) : 6;
          const fit = bks.filter((b) => b.avail > 0 && b.lmin <= lv && b.lmax >= lv - 1); const b = fit.length ? r.pick(fit) : bks.find((x) => x.avail > 0); if (!b) return;
          const issued = V.addDays(V.today, issuedOff); const due = V.addDays(issued, LOAN_DAYS);
          const rec = { id: `ln-${sc.id}-${out.length + 1}`, schoolId: sc.id, bookId: b.id, memberId: member.id, mtype, issued: V.iso(issued), due: V.iso(due), returned: null, renewals: 0, fine: 0, finePaid: false, reminders: 0, lost: false };
          if (returnedOff != null) { const ret = V.addDays(V.today, Math.min(0, returnedOff)); rec.returned = V.iso(ret); const late = Math.max(0, V.daysBetween(due, ret)); rec.fine = late * FINE; rec.toLedger = rec.fine > 0 && r.chance(0.3); rec.finePaid = rec.fine > 0 && !rec.toLedger; }
          else { b.avail -= 1; const od = V.daysBetween(due, V.today); if (od > 0) { rec.reminders = Math.min(4, Math.floor(od / 3)); rec.remindedAt = V.at(7, 30, -(od % 3)); } }
          out.push(rec);
        };
        const pickStu = () => { let s; let g = 0; do { s = r.pick(studs); } while (used.has(s.id) && g++ < 20); used.add(s.id); return s; };
        const junior = sc.id === 'lko';
        for (let i = 0; i < 18; i++) loanFor(pickStu(), 'student', -r.int(1, 13));          // on time
        for (let i = 0; i < 2; i++) loanFor(pickStu(), 'student', 0);                        // issued today
        for (let i = 0; i < (junior ? 4 : 5); i++) loanFor(pickStu(), 'student', -r.int(15, 34)); // overdue 1–20 days
        if (sc.id === 'dwk' || sc.id === 'ggn') loanFor(pickStu(), 'student', -r.int(60, 64));   // 46–50 days: lost candidate
        loanFor(pickStu(), 'student', -LOAN_DAYS + 1); loanFor(pickStu(), 'student', -LOAN_DAYS + 2); // due tomorrow / in 2 days
        r.sample(staff, 4).forEach((s) => loanFor(s, 'staff', -r.int(2, 13)));
        for (let i = 0; i < 2; i++) { const off = -r.int(9, 20); loanFor(pickStu(), 'student', off, 0); }   // returned today
        for (let i = 0; i < 22; i++) { const off = -r.int(16, 75); loanFor(r.pick(studs), 'student', off, off + r.int(5, 19)); }
      });
      out.forEach((l) => { if (l.returned && V.daysBetween(l.returned, V.today) < 0) l.returned = V.iso(V.today); });
      V.db.set('bookLoans', out);
      V.save();
    }
    if (!V.db.has('eResources')) {
      const r = V.seeded(91303);
      const E = [
        ['NCERT e-textbooks, Classes 1–12', 'E-book', 'English + Hindi', 1, 6, 'Open access', 'NCERT'], ['Public-domain classics shelf (120 titles)', 'E-book', 'English', 3, 6, 'Open access', 'Open library collection'],
        ['Premchand ki kahaniyan — digital edition', 'E-book', 'Hindi', 3, 6, 'Open access', 'Open library collection'], ['Curious Owl Science Monthly', 'Periodical', 'English', 3, 5, 'Subscription', 'Tarang Books'],
        ['Jugnu — children’s magazine', 'Periodical', 'Hindi', 2, 3, 'Subscription', 'Shabd Sagar Prakashan'], ['The Daily Sapling — student e-paper', 'E-paper', 'English', 4, 6, 'Subscription', 'Banyan Shelf Publishers'],
        ['Pratiyogita Path — current affairs', 'Periodical', 'Hindi', 5, 6, 'Subscription', 'Kesari Leaf Press'], ['Math Circle Digest', 'Periodical', 'English', 4, 6, 'Subscription', 'Indus Primer House'],
        ['CodeCraft Junior — coding projects', 'Periodical', 'English', 4, 5, 'Subscription', 'Lotus Quill Press'], ['History Hunters', 'Periodical', 'English', 4, 5, 'Subscription', 'Monsoon Page Publishers'],
        ['Eco Warrior Quarterly', 'Periodical', 'English', 3, 5, 'Subscription', 'Tarang Books'], ['Shabd Lahar — Hindi literary monthly', 'Periodical', 'Hindi', 5, 6, 'Subscription', 'Shabd Sagar Prakashan'],
        ['Stories for little ears — audio collection', 'Audiobook', 'English + Hindi', 1, 3, 'Subscription', 'Ankur Children’s Books'], ['Panchatantra audio tales', 'Audiobook', 'Hindi', 2, 3, 'Open access', 'Open library collection'],
        ['Board exam question bank (X, XII)', 'Database', 'English', 5, 6, 'Subscription', 'Kesari Leaf Press'], ['Indian biographies database', 'Database', 'English', 4, 6, 'Subscription', 'Indus Primer House'],
        ['Science simulations library', 'Database', 'English', 4, 6, 'Subscription', 'Lotus Quill Press'], ['Gitanjali — annotated e-book', 'E-book', 'English', 5, 6, 'Open access', 'Open library collection'],
        ['Field & Track Juniors — sports monthly', 'Periodical', 'English', 3, 6, 'Subscription', 'Monsoon Page Publishers'], ['Spoken English practice — audio course', 'Audiobook', 'English', 4, 6, 'Subscription', 'Banyan Shelf Publishers'],
        ['Sanskrit subhashitani — e-book', 'E-book', 'Sanskrit', 4, 6, 'Open access', 'Open library collection'], ['Atlas of India — interactive', 'Database', 'English', 3, 6, 'Subscription', 'Banyan Shelf Publishers'],
        ['Career guide for senior secondary', 'E-book', 'English', 5, 6, 'Subscription', 'Kesari Leaf Press'], ['Picture-book reader app (levelled)', 'E-book', 'English', 1, 2, 'Subscription', 'Ankur Children’s Books'],
      ];
      V.db.set('eResources', E.map((e, i) => ({ id: `er-${i + 1}`, schoolId: null, title: e[0], kind: e[1], lang: e[2], lmin: e[3], lmax: e[4], licence: e[5], pub: e[6], reads: e[5] === 'Open access' ? r.int(180, 1900) : r.int(60, 1400), cost: e[5] === 'Subscription' ? Math.round(r.int(2400, 18000) / 100) * 100 : 0, renew: e[5] === 'Subscription' ? V.iso(V.addDays(V.today, r.int(-6, 300))) : null, lists: [] })));
    }
  }
  const autoRules = () => V.kv('libAuto', () => [
    { id: 'due', rule: 'Remind 2 days before the due date', channel: 'App + SMS to parent', on: true, last: V.at(7, 30, 0), effect: 'Sent 14 reminders' },
    { id: 'od', rule: 'Overdue nudge every 3 days with fine so far', channel: 'App + SMS to parent, copy to class teacher', on: true, last: V.at(7, 30, 0), effect: 'Nudged 9 members' },
    { id: 'fee', rule: 'Move unpaid fines above ₹50 to the fee ledger after 30 days', channel: 'Fees module', on: true, last: V.at(18, 0, -3), effect: 'Moved ₹180 for 3 students' },
    { id: 'lost', rule: `Mark as lost after ${LOST_DAYS} days overdue and bill the replacement cost`, channel: 'Fees module + parent notice', on: false, last: V.at(18, 0, -7), effect: 'Flagged 2 books (approval needed)' },
    { id: 'hold', rule: 'When a reserved title is returned, notify the next member in the queue', channel: 'App notification', on: true, last: V.at(13, 10, -1), effect: 'Notified 3 members' },
  ]);

  /* ---------------------------------------------------------------- helpers */
  const short = (id) => (V.schoolOf(id) || {}).short || '';
  const bookOf = (id) => V.db.get('books', id);
  const memberOf = (l) => (l.mtype === 'staff' ? V.db.get('staff', l.memberId) : V.db.get('students', l.memberId));
  const memberLabel = (m, mtype) => (!m ? 'Former member' : mtype === 'staff' ? `${m.role}${m.subject ? ' · ' + m.subject : ''}` : `${V.fmt.cls(m.grade, m.section)} · ${m.admNo || ''}`);
  const todayIso = () => V.iso(V.today);
  const overdueDays = (l) => (l.returned ? 0 : Math.max(0, V.daysBetween(l.due, V.today)));
  const fineOf = (l) => (l.returned ? l.fine : overdueDays(l) * FINE);
  const active = () => V.db.scope('bookLoans').filter((l) => !l.returned && !l.lost);
  const overdueLoans = () => active().filter((l) => overdueDays(l) > 0);
  const loanRow = (l) => { const b = bookOf(l.bookId) || {}; const m = memberOf(l); return Object.assign({}, l, { _b: b, _m: m, title: b.title || '—', name: m ? m.name : 'Former member', cls: m && l.mtype === 'student' ? V.fmt.cls(m.grade, m.section) : l.mtype === 'staff' ? 'Staff' : '', od: overdueDays(l), fineNow: fineOf(l) }); };
  const statusOf = (l) => (l.returned ? 'Returned' : l.lost ? 'Lost' : overdueDays(l) > 0 ? 'Overdue' : V.daysBetween(V.today, l.due) <= 2 ? 'Due soon' : 'On loan');
  const STATUS_TONE = { Returned: 'neutral', Lost: 'bad', Overdue: 'bad', 'Due soon': 'warn', 'On loan': 'info' };
  const levelBadge = (lv) => V.ui.badge('L' + lv, ['', 'info', 'info', 'brand', 'good', 'warn', 'ink'][lv] || 'neutral');
  const levelSpan = (b) => (b.lmin === b.lmax ? 'L' + b.lmin : `L${b.lmin}–${b.lmax}`);

  /* derived member stats */
  const statCache = new Map();
  function readerStats(s) {
    const k = s.id; if (statCache.has(k)) return statCache.get(k);
    const r = V.seeded(V.hash('rd|' + s.id)); const gi = V.gradeIndex(s.grade); const lv = levelOf(s.grade);
    const base = gi < 3 ? 3 : 4 + (s.score - 50) / 7 + (lv === 3 || lv === 4 ? 3 : 0) - (lv === 6 ? 3 : 0);
    const reads = Math.max(0, Math.round(r.gauss(base, 3.6)));
    const streak = reads >= 12 && r.chance(0.5) ? r.int(3, 12) : reads >= 7 && r.chance(0.4) ? r.int(1, 5) : reads >= 3 && r.chance(0.15) ? 1 : 0;
    const fav = r.pick(lv <= 2 ? ['Picture books', 'Folk tales', 'Fiction'] : lv === 3 ? ['Fiction', 'Folk tales', 'Classics', 'Science'] : ['Fiction', 'Classics', 'Science', 'History', 'Biography', 'Hindi literature', 'Mathematics']);
    const last = reads ? V.iso(V.addDays(V.today, -r.int(0, reads > 8 ? 12 : 60))) : null;
    const st = { reads, streak, fav, last, lv };
    statCache.set(k, st); return st;
  }
  const readsBoost = () => V.countBy(V.db.scope('bookLoans').filter((l) => l.mtype === 'student'), (l) => l.memberId);

  /* ----------------------------------------------------------------- actions */
  function issueBook(member, mtype, book, opt = {}) {
    if (!member || !book) return null;
    if (book.avail <= 0) { V.toast(`All ${book.copies} copies of “${book.title}” are out — next return ${nextReturn(book)}`, { tone: 'warn' }); return null; }
    const mine = active().filter((l) => l.memberId === member.id);
    if (mine.length >= LIMIT[mtype]) { V.toast(`${member.name} already has ${mine.length} books — limit is ${LIMIT[mtype]}`, { tone: 'warn' }); return null; }
    const od = mine.filter((l) => overdueDays(l) > 0);
    if (od.length && !opt.force) { V.toast(`${member.name} has an overdue book (${(bookOf(od[0].bookId) || {}).title}) — return it first`, { tone: 'warn' }); return null; }
    const due = V.addDays(V.today, LOAN_DAYS);
    const rec = V.db.add('bookLoans', { schoolId: book.schoolId, bookId: book.id, memberId: member.id, mtype, issued: todayIso(), due: V.iso(due), returned: null, renewals: 0, fine: 0, finePaid: false, reminders: 0, lost: false });
    book.avail -= 1; book.issues += 1; V.save();
    V.log(`Issued “${book.title}” (${book.acc}) to ${member.name}${mtype === 'student' ? ' — ' + V.fmt.cls(member.grade, member.section) : ''}, due ${V.fmt.date(due, 'short')}`, { module: M, schoolId: book.schoolId });
    V.toast(`Issued **${book.title}** to **${member.name}** · due ${V.fmt.date(due, 'day')}`, { tone: 'good' });
    return rec;
  }
  function returnLoan(l, opt = {}) {
    const rec = V.db.get('bookLoans', l.id); if (!rec || rec.returned) return;
    const fine = fineOf(rec); const b = bookOf(rec.bookId); const m = memberOf(rec);
    rec.returned = todayIso(); rec.fine = fine; rec.finePaid = fine > 0 && !opt.ledger; rec.toLedger = !!opt.ledger && fine > 0;
    if (b) b.avail = Math.min(b.copies, b.avail + 1);
    if (fine > 0 && rec.finePaid && rec.mtype === 'student' && m) addFinePayment(m, fine, b);
    V.save();
    V.log(`Returned “${b ? b.title : rec.bookId}” from ${m ? m.name : 'member'}${fine ? ` — fine ₹${fine} ${rec.finePaid ? 'collected' : 'added to fee ledger'}` : ''}`, { module: M, schoolId: rec.schoolId });
    V.toast(fine ? `Returned · fine **₹${fine}** ${rec.finePaid ? 'collected — receipt generated' : 'added to the fee ledger'}` : `Returned on time — thank you, ${m ? m.first || m.name.split(' ')[1] || m.name : ''}`, { tone: 'good' });
    const hold = autoRules().find((x) => x.id === 'hold');
    if (b && hold && hold.on && b.issues > 30 && b.avail === 1) V.toast(`“${b.title}” has a waiting list — next member notified automatically`, { tone: 'ai' });
  }
  function renewLoan(l) {
    const rec = V.db.get('bookLoans', l.id); if (!rec || rec.returned) return false;
    if (rec.renewals >= MAX_RENEW) { V.toast(`Already renewed ${MAX_RENEW} times — please return the book`, { tone: 'warn' }); return false; }
    if (overdueDays(rec) > 0) { V.toast(`Overdue by ${overdueDays(rec)} days — collect the ₹${fineOf(rec)} fine before renewing`, { tone: 'warn' }); return false; }
    rec.renewals += 1; rec.due = V.iso(V.addDays(V.parseISO(rec.due) > V.today ? V.parseISO(rec.due) : V.today, LOAN_DAYS)); V.save();
    const b = bookOf(rec.bookId); const m = memberOf(rec);
    V.log(`Renewed “${b ? b.title : ''}” for ${m ? m.name : 'member'} until ${V.fmt.date(rec.due, 'short')} (${rec.renewals}/${MAX_RENEW})`, { module: M, schoolId: rec.schoolId });
    V.toast(`Renewed until **${V.fmt.date(rec.due, 'day')}** · renewal ${rec.renewals} of ${MAX_RENEW}`, { tone: 'good' });
    return true;
  }
  function addFinePayment(st, amount, b) {
    const sc = V.schoolOf(st.schoolId);
    V.db.add('payments', { schoolId: st.schoolId, studentId: st.id, name: st.name, cls: V.fmt.cls(st.grade, st.section), amount, mode: 'Cash', at: Date.now(), head: 'Library fine', receipt: `${sc.code}/LIB/${String(V.today.getFullYear()).slice(2)}/${String(Date.now()).slice(-5)}`, channel: 'Counter', note: b ? `Late return — ${b.title}` : 'Library fine' });
  }
  function remindLoans(list, how = 'App + SMS') {
    list.forEach((l) => { const rec = V.db.get('bookLoans', l.id); if (rec) { rec.reminders = (rec.reminders || 0) + 1; rec.remindedAt = Date.now(); } }); V.save();
    V.log(`Library reminders sent for ${list.length} book${list.length === 1 ? '' : 's'} (${how})`, { module: M });
  }
  function markLost(l) {
    const rec = V.db.get('bookLoans', l.id); if (!rec) return; const b = bookOf(rec.bookId); const m = memberOf(rec);
    rec.lost = true; rec.fine = (b ? b.price : 300) + fineOf(rec); rec.toLedger = true;
    if (b) { b.copies = Math.max(0, b.copies - 1); }
    V.save();
    V.log(`Marked “${b ? b.title : ''}” as lost — ₹${rec.fine} (replacement + fine) billed to ${m ? m.name : 'member'}`, { module: M, schoolId: rec.schoolId });
    V.toast(`Marked lost · **₹${rec.fine}** billed to the fee ledger and a notice sent to the parent`, { tone: 'warn' });
  }
  const nextReturn = (b, f = 'day') => { const l = V.sortBy(active().filter((x) => x.bookId === b.id), (x) => x.due)[0]; return l ? V.fmt.date(l.due, f) : 'soon'; };
  const recommendFor = (s, n = 3) => {
    const st = readerStats(s); const mine = new Set(V.db.where('bookLoans', (l) => l.memberId === s.id).map((l) => l.bookId));
    const pool = V.db.where('books', (b) => b.schoolId === s.schoolId && b.lmin <= st.lv && b.lmax >= st.lv && !mine.has(b.id) && b.genre !== 'Reference');
    return V.sortBy(pool, (b) => -((b.genre === st.fav ? 30 : 0) + (b.avail > 0 ? 12 : 0) + b.issues / 3 + (V.hash(s.id + b.id) % 7))).slice(0, n);
  };
  const why = (s, b) => { const st = readerStats(s); return b.genre === st.fav ? `Loves ${st.fav.toLowerCase()} · ${b.issues} readers liked it` : b.lang === 'Hindi' ? 'Builds Hindi reading at the right level' : `Right level (${levelSpan(b)}) · popular with ${V.fmt.grade(s.grade)}`; };

  // 4 even ticks on a 1-2-2.5-5 ladder (core niceMax jumps 2.5→5 and can leave half the chart empty)
  const axisMax = (m) => { const raw = Math.max(1, m * 1.05) / 4; const p = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw) * 4; };

  /* -------------------------------------------------------------------- CSS */
  V.css(M, `
    .lib-desk{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .lib-slot{border:1.5px dashed var(--line);border-radius:16px;padding:14px;min-height:150px;display:flex;flex-direction:column;gap:10px}
    .lib-slot h4{font-size:12.5px;font-weight:600;color:var(--ink-3);margin:0;display:flex;align-items:center;gap:6px}
    .lib-card{display:flex;gap:12px;align-items:flex-start;background:var(--panel-2);border-radius:12px;padding:12px;animation:rise .3s var(--ease-out) both}
    .lib-card b{font-weight:600;display:block;font-size:14px}
    .lib-card small{color:var(--ink-3);font-size:12px;display:block;margin-top:2px}
    .lib-cover{width:38px;height:52px;border-radius:5px;flex:none;display:grid;place-items:center;color:#fff;font-size:15px;font-weight:650;box-shadow:inset 4px 0 0 rgba(0,0,0,.14)}
    .lib-go{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line);flex-wrap:wrap}
    .lib-go .muted{font-size:13px}
    .lib-rec{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
    .lib-rec{gap:0}
    .lib-rec .lib-card{background:none;border-radius:0;border-left:1px solid var(--line);padding:4px 16px}
    .lib-rec .lib-card:nth-child(3n+1){border-left:0;padding-left:0}
    .lib-rec .lib-card:nth-child(n+4){border-top:1px solid var(--line);padding-top:14px;margin-top:10px}
    .lib-autos{display:grid;grid-template-columns:1fr 1fr;column-gap:32px}
    @media(max-width:900px){.lib-autos{grid-template-columns:1fr}}
    .lib-auto{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
    .lib-auto:first-child{border-top:0}
    .lib-auto b{font-size:13.5px;font-weight:580;display:block}
    .lib-auto small{color:var(--ink-3);font-size:12px}
    .lib-label{display:inline-grid;grid-template-columns:auto auto;gap:4px 14px;border:1px solid #111;border-radius:6px;padding:10px 14px;margin:6px;font-size:12px}
    @media (max-width:1100px){.lib-desk,.lib-rec{grid-template-columns:1fr}}
  `);
  const cover = (b, sz) => `<span class="lib-cover" style="background:hsl(${V.hash(b.title) % 360} 46% 46%)${sz ? `;width:${sz}px;height:${Math.round(sz * 1.36)}px` : ''}">${V.esc((b.title.replace(/^(The|A) /, '')[0] || '?').toUpperCase())}</span>`;

  /* ================================================================== RENDER */
  function render(root, ctx) {
    statCache.clear();
    const tab = ctx.sub || 'catalogue';
    const books = V.db.scope('books'); const act = active(); const od = act.filter((l) => overdueDays(l) > 0);
    const pg = V.ui.page(root, {
      title: 'School <b>library</b>',
      sub: [`${V.fmt.num(books.length)} titles · ${V.fmt.num(V.sum(books, (b) => b.copies))} copies`, `${act.length} on loan`, od.length ? `${od.length} overdue` : null],
      tabs: [{ id: 'catalogue', label: 'Catalogue' }, { id: 'circulation', label: 'Issue & return', count: act.filter((l) => l.issued === todayIso()).length || null }, { id: 'overdue', label: 'Overdue & fines', count: od.length || null }, { id: 'members', label: 'Members' }, { id: 'elibrary', label: 'E-library' }, { id: 'insights', label: 'Reading insights' }],
      tab,
      actions: [
        { label: 'Add a book', icon: 'plus', kind: 'ghost', onClick: () => bookForm() },
        { label: 'Return a book', icon: 'download', kind: 'soft', onClick: () => V.go('library/circulation?scan=return') },
        { label: 'Issue a book', icon: 'book-open', onClick: () => quickIssue() },
      ],
    });
    ({ catalogue: tabCatalogue, circulation: tabCirculation, overdue: tabOverdue, members: tabMembers, elibrary: tabElib, insights: tabInsights }[tab] || tabCatalogue)(pg, ctx, { books, act, od });
  }

  /* -------------------------------------------------------------- catalogue */
  function tabCatalogue(pg, ctx, { books, act }) {
    const demand = V.sortBy(books.filter((b) => b.avail === 0 && b.issues >= 18 && b.genre !== 'Reference'), (b) => -b.issues);
    const weed = books.filter((b) => b.cond === 'Poor' && b.issues < 14 && !b.weed);
    const studs = V.db.scope('students', (s) => s.status === 'Active');
    const perLevel = (lv) => ({ titles: V.sum(books.filter((b) => b.lmin <= lv && b.lmax >= lv), (b) => b.copies), readers: studs.filter((s) => levelOf(s.grade) === lv).length });
    const gaps = [2, 3, 4, 5, 6].map((lv) => Object.assign({ lv }, perLevel(lv))).filter((x) => x.readers > 0);
    const totT = V.sum(gaps, (x) => x.titles) || 1, totR = V.sum(gaps, (x) => x.readers) || 1;
    gaps.forEach((x) => { x.tShare = x.titles / totT; x.rShare = x.readers / totR; x.ratio = x.tShare / x.rShare; });
    const gap = V.sortBy(gaps.filter((x) => x.ratio < 0.85), (x) => x.ratio)[0];
    const purchase = V.kv('libPurchase', []);
    const items = [];
    if (demand.length) { const cost = V.sum(demand.slice(0, 6), (b) => b.price * 2); items.push({ tone: 'warn', text: `**${demand.length} popular titles** have every copy out (${demand.slice(0, 3).map((b) => `“${b.title}”`).join(', ')}). Two more copies each of the top 6 would cost about **${V.fmt.inr(cost)}** and clear the waiting lists.`, action: { label: 'Add to purchase list', icon: 'plus', run: () => { const list = V.kv('libPurchase', []); demand.slice(0, 6).forEach((b) => list.push({ title: b.title, author: b.author, qty: 2, price: b.price, schoolId: b.schoolId, why: 'All copies on loan' })); V.save(); V.log(`Library purchase list: +${Math.min(6, demand.length)} titles (₹${cost}) for high demand`, { module: M }); V.notify({ title: `Library purchase request — ${V.fmt.inr(cost)}`, text: `${Math.min(6, demand.length)} high-demand titles, 2 copies each. Awaiting principal approval.`, tone: 'info', icon: 'library', href: 'library' }); setTimeout(V.refresh, 400); return `Purchase request for ${V.fmt.inr(cost)} sent for approval`; } } }); }
    if (gap) items.push({ tone: 'info', text: `Reading level **${LEVELS[gap.lv]}** is **${Math.round(gap.rShare * 100)}% of readers** but only **${Math.round(gap.tShare * 100)}% of the copies** that suit them (${V.fmt.num(gap.titles)} copies for ${V.fmt.num(gap.readers)} students) — the thinnest shelf ${V.isGroup() ? 'across the group' : 'in this library'}.`, action: { label: 'Draft a purchase list', icon: 'sparkles', run: () => { const have = new Set(books.map((b) => b.title)); const picks = CAT.filter((c) => c[5] <= gap.lv && c[6] >= gap.lv && !have.has(c[0])).slice(0, 6); const fallback = picks.length ? picks : CAT.filter((c) => c[5] <= gap.lv && c[6] >= gap.lv).slice(0, 6); const list = V.kv('libPurchase', []); fallback.forEach((c) => list.push({ title: c[0], author: c[1], qty: 5, price: (PRICE[c[4]] || [180, 420])[1], schoolId: V.activeSchoolId(), why: `Level ${gap.lv} gap` })); V.save(); V.log(`AI drafted purchase list for reading level ${gap.lv} (${fallback.length} titles × 5 copies)`, { module: M }); setTimeout(V.refresh, 400); return `${fallback.length} titles × 5 copies added to the purchase list`; } } });
    if (weed.length) items.push({ tone: 'neutral', text: `**${weed.length} copies** are in poor condition and rarely issued. Weeding them frees shelf space and keeps the catalogue honest for the annual stock check.`, action: { label: 'Mark for weeding', icon: 'trash', run: () => { weed.forEach((b) => { b.weed = true; }); V.save(); V.log(`Marked ${weed.length} poor-condition copies for weeding`, { module: M }); setTimeout(V.refresh, 400); return `${weed.length} copies marked for weeding — list ready for the stock check`; } } });
    V.ai.strip(pg.ai, items.slice(0, 3));

    const copies = V.sum(books, (b) => b.copies); const newT = books.filter((b) => V.daysBetween(b.added, V.today) <= 120).length;
    const studentsN = studs.length || 1;
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Titles', value: books.length, sub: `${V.fmt.num(copies)} copies · ${books.filter((b) => b.lang !== 'English').length} in Hindi / Sanskrit`, icon: 'library' },
      { label: 'On loan now', value: act.length, sub: `${Math.round((act.length / (copies || 1)) * 100)}% of the collection`, icon: 'book-open', href: 'library/circulation' },
      { label: 'On the shelf now', value: V.sum(books, (b) => b.avail), sub: `${books.filter((b) => b.avail === 0).length} titles with every copy out`, icon: 'target' },
      { label: 'Issues this session', value: V.sum(books, (b) => b.issues), sub: `${V.fmt.num(Math.round(V.sum(books, (b) => b.issues) / studentsN * 10) / 10)} per student`, icon: 'trending-up' },
      { label: 'Added this term', value: newT, sub: `${purchase.length} on the purchase list`, icon: 'plus' },
    ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'Collection by subject class', sub: 'Dewey Decimal classes · copies', body: '<div id="lib-c1"></div>' })}
        ${V.ui.panel({ title: 'Languages', sub: 'Copies by language', body: '<div id="lib-c2"></div>' })}
      </div>
      <section class="panel mt" id="lib-cat"></section>`;
    const byDdc = V.groupBy(books, (b) => ddcClass(b.ddc)[0]);
    V.chart.hbar(pg.body.querySelector('#lib-c1'), { items: DDC.filter((d) => byDdc[d[0]]).map((d, i) => ({ label: `${d[0]} · ${d[1]}`, value: V.sum(byDdc[d[0]], (b) => b.copies), color: V.chart.color(i) })) });
    const byLang = V.groupBy(books, (b) => b.lang);
    V.chart.donut(pg.body.querySelector('#lib-c2'), { items: ['English', 'Hindi', 'Sanskrit'].filter((l) => byLang[l]).map((l) => ({ label: l, value: V.sum(byLang[l], (b) => b.copies) })), size: 140, thickness: 16, center: { value: V.fmt.num(copies), label: 'copies' } });

    const api = V.ui.table(pg.body.querySelector('#lib-cat'), {
      rows: V.sortBy(books, (b) => b.title), pageSize: 12, search: 'Search title, author, ISBN or accession no.…', searchKeys: ['title', 'author', 'isbn', 'acc', 'pub'], selectable: true,
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'genre', label: 'All genres', options: GENRES.filter((g) => books.some((b) => b.genre === g)) }, { key: 'lang', label: 'All languages', options: ['English', 'Hindi', 'Sanskrit'] }, { key: 'ddc', label: 'All DDC classes', options: DDC.map((d) => ({ value: d[0], label: `${d[0]} · ${d[1]}` })), test: (b, v) => ddcClass(b.ddc)[0] === v }, { key: 'av', label: 'Any availability', options: ['Available', 'All copies out', 'Poor condition', 'Marked for weeding'], test: (b, v) => (v === 'Available' ? b.avail > 0 : v === 'All copies out' ? b.avail === 0 : v === 'Poor condition' ? b.cond === 'Poor' : !!b.weed) }],
      columns: [
        { key: 'title', label: 'Title', sort: true, render: (b) => `<div class="row gap-s">${cover(b)}<div style="min-width:0;max-width:300px"><b style="font-weight:560" class="ellip" title="${V.esc(b.title)}">${V.esc(b.title)}</b><div class="muted ellip" style="font-size:12px">${V.esc(b.author)} · ${V.esc(b.pub)}, ${b.year}</div></div></div>` },
        { key: 'acc', label: 'Accession · DDC', render: (b) => `<span class="num" style="font-size:12.5px">${V.esc(b.acc)}</span><div class="muted" style="font-size:12px">DDC ${V.esc(b.ddc)} · ${V.esc(b.rack)}${V.isGroup() ? ' · ' + V.esc(short(b.schoolId)) : ''}</div>` },
        { key: 'genre', label: 'Genre', render: (b) => `${V.esc(b.genre)}<div class="muted" style="font-size:12px">${V.esc(b.lang)} · ${levelSpan(b)}</div>` },
        { key: 'avail', label: 'Available', sort: (b) => b.avail / (b.copies || 1), render: (b) => `<span class="num" style="font-weight:600;color:var(--${b.avail === 0 ? 'bad' : 'ink'})">${b.avail}</span><span class="muted num"> / ${b.copies}</span>${b.avail === 0 && b.copies ? `<div class="muted" style="font-size:11.5px">back ${V.esc(nextReturn(b, 'short'))}</div>` : ''}` },
        { key: 'issues', label: 'Issues', align: 'r', sort: true, render: (b) => `<span class="num">${b.issues}</span>` },
        { key: 'cond', label: 'Condition', render: (b) => (b.weed ? V.ui.badge('Weeding', 'neutral') : V.ui.badge(b.cond, { New: 'good', Good: 'info', Fair: 'warn', Poor: 'bad' }[b.cond])) },
        { key: 'x', label: '', align: 'r', render: (b) => `<div class="row gap-s" style="justify-content:flex-end">${b.avail > 0 ? V.ui.btn('Issue', { kind: 'soft', size: 'xs', icon: 'book-open', attrs: 'data-ract="issue"' }) : V.ui.btn('Reserve', { kind: 'ghost', size: 'xs', icon: 'bell', attrs: 'data-ract="hold"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'edit', tip: 'Edit', attrs: 'data-ract="edit"' })}</div>` },
      ],
      actions: {
        issue: (b) => { desk.book = b.id; desk.mode = 'issue'; V.go('library/circulation'); },
        hold: (b) => { b.holds = (b.holds || 0) + 1; V.save(); V.log(`Reservation placed on “${b.title}” (queue ${b.holds})`, { module: M, schoolId: b.schoolId }); V.toast(`Reserved — position ${b.holds} in the queue. Member is notified when a copy returns.`, { tone: 'good' }); },
        edit: (b, el, a) => bookForm(b, () => a.refresh()),
      },
      bulk: [{ label: 'Print spine labels', icon: 'printer', run: (rows) => printLabels(rows) }, { label: 'Mark for weeding', icon: 'trash', run: (rows, a) => { rows.forEach((b) => { b.weed = true; }); V.save(); V.log(`Marked ${rows.length} titles for weeding`, { module: M }); V.toast(`${rows.length} titles marked for weeding`, { tone: 'good' }); a.clearSel(); } }],
      onRow: (b) => bookDrawer(b),
    });
    if (ctx.query.q) api.setQuery(ctx.query.q);
  }
  function printLabels(rows) {
    V.ui.print('Spine labels', `<h2 style="font-size:16px">Spine and pocket labels · ${rows.length}</h2>${rows.map((b) => `<span class="lib-label"><b>${V.esc(b.ddc)}</b><span>${V.esc(b.rack)}</span><span>${V.esc(b.acc)}</span><span>${V.esc(b.author.split(' ').slice(-1)[0].slice(0, 3).toUpperCase())}</span><span style="grid-column:1/-1;max-width:220px">${V.esc(b.title)}</span></span>`).join('')}`, '.lib-label{display:inline-grid;grid-template-columns:auto auto;gap:4px 14px;border:1px solid #111;border-radius:6px;padding:10px 14px;margin:6px;font-size:12px}');
    V.log(`Printed ${rows.length} spine labels`, { module: M });
  }
  function bookDrawer(b) {
    const loans = V.sortBy(V.db.where('bookLoans', (l) => l.bookId === b.id), (l) => l.issued, -1);
    V.ui.drawer({
      title: V.esc(b.title), sub: `${b.author} · ${b.pub}, ${b.ed} edition ${b.year}`, head: cover(b, 42),
      body: `<div class="grid g2" style="gap:24px">${V.ui.kv([['Accession no.', V.esc(b.acc)], ['ISBN', V.esc(b.isbn)], ['DDC class', `${V.esc(b.ddc)} · ${V.esc(ddcClass(b.ddc)[1])}`], ['Rack / shelf', V.esc(b.rack)], ['Language', V.esc(b.lang)], ['Reading level', V.esc(b.lmin === b.lmax ? LEVELS[b.lmin] : `${levelSpan(b)} · ${LEVELS[b.lmin].split(' · ')[1]} to ${LEVELS[b.lmax].split(' · ')[1]}`)]])}${V.ui.kv([['Copies', `${b.avail} available of ${b.copies}`], ['Price', V.fmt.inr(b.price)], ['Source', V.esc(b.src)], ['Condition', V.esc(b.weed ? 'Marked for weeding' : b.cond)], ['Added', V.fmt.date(b.added)], ['Lifetime issues', String(b.issues)]])}</div>
        <h4 style="font-size:13px;margin:22px 0 8px">Circulation history</h4>
        ${loans.length ? `<div class="list" style="margin:0 -24px">${loans.slice(0, 12).map((l) => { const m = memberOf(l); const s = statusOf(l); return `<div class="li" style="padding:8px 24px">${V.ui.avatar(m ? m.name : '?', { size: 28 })}<div class="t"><b style="font-size:13px">${V.esc(m ? m.name : 'Former member')}</b><small>${V.esc(memberLabel(m, l.mtype))} · ${V.fmt.date(l.issued, 'short')} → ${l.returned ? V.fmt.date(l.returned, 'short') : 'due ' + V.fmt.date(l.due, 'short')}</small></div>${fineOf(l) ? `<span class="num" style="font-size:12.5px">₹${fineOf(l)}</span>` : ''}${V.ui.badge(s, STATUS_TONE[s])}</div>`; }).join('')}</div>` : V.ui.empty('Not issued yet', 'book')}`,
      actions: [
        { label: 'Spine label', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => printLabels([b]) },
        { label: 'Edit', kind: 'soft', icon: 'edit', onClick: () => setTimeout(() => bookForm(b), 220) },
        b.avail > 0 ? { label: 'Issue this book', kind: 'primary', icon: 'book-open', onClick: () => { desk.book = b.id; desk.mode = 'issue'; V.go('library/circulation'); } } : { label: 'Reserve', kind: 'primary', icon: 'bell', onClick: () => { b.holds = (b.holds || 0) + 1; V.save(); V.log(`Reservation placed on “${b.title}”`, { module: M, schoolId: b.schoolId }); V.toast('Reserved — member notified when a copy returns', { tone: 'good' }); } },
      ],
    });
  }
  function bookForm(b, onDone) {
    const sid = b ? b.schoolId : V.activeSchoolId(); const sc = V.schoolOf(sid);
    const fields = [
      { key: 'title', label: 'Title', required: true, span: 2, aliases: ['title', 'add', 'book', 'kitab', 'pustak'] },
      { key: 'author', label: 'Author', required: true, aliases: ['by', 'author', 'writer', 'lekhak'] },
      { key: 'isbn', label: 'ISBN', aliases: ['isbn'], placeholder: '978-81-…' },
      { key: 'pub', label: 'Publisher', type: 'select', options: [...PUBS.map((p) => p[0]), 'Other'], aliases: ['publisher', 'published by', 'prakashak'] },
      { key: 'year', label: 'Year', type: 'number', aliases: ['year', 'published in'] },
      { key: 'lang', label: 'Language', type: 'select', options: ['English', 'Hindi', 'Sanskrit'], required: true, aliases: ['language', 'bhasha'] },
      { key: 'genre', label: 'Genre / subject', type: 'select', options: GENRES, required: true, aliases: ['genre', 'subject', 'category'] },
      { key: 'ddc', label: 'DDC class no.', aliases: ['ddc', 'dewey', 'class number'], placeholder: 'e.g. 823.8' },
      { key: 'rack', label: 'Rack / shelf', aliases: ['rack', 'shelf', 'almirah'], placeholder: 'e.g. R5-S2' },
      { key: 'copies', label: 'Copies', type: 'number', required: true, aliases: ['copies', 'copy', 'quantity', 'number of copies'] },
      { key: 'price', label: 'Price per copy (₹)', type: 'number', aliases: ['price', 'cost', 'rupees', 'daam'] },
      { key: 'src', label: 'Source', type: 'select', options: ['Purchase', 'Donation'], aliases: ['source', 'received as'] },
      { key: 'cond', label: 'Condition', type: 'select', options: ['New', 'Good', 'Fair', 'Poor'], aliases: ['condition', 'halat'] },
    ];
    V.ui.form({
      title: b ? 'Edit book' : 'Add a book to the catalogue', sub: b ? `${b.acc} · ${sc.short}` : `${sc.name}, ${sc.campus} · scan the barcode to auto-fill from the ISBN`, size: 'lg', fields,
      voiceSample: 'Add Treasure Island by Robert Louis Stevenson, language English, genre classics, copies 3, rack R5-S2, price 250, source donation',
      values: b ? { title: b.title, author: b.author, isbn: b.isbn, pub: b.pub, year: b.year, lang: b.lang, genre: b.genre, ddc: b.ddc, rack: b.rack, copies: b.copies, price: b.price, src: b.src, cond: b.cond } : { lang: 'English', copies: 1, src: 'Purchase', cond: 'New', year: V.today.getFullYear() },
      submitLabel: b ? 'Save changes' : 'Add to catalogue', submitIcon: 'check',
      onOpen: (m) => {
        if (b) return;
        const f = m.el.querySelector('[data-f="isbn"]'); if (!f) return;
        f.insertAdjacentHTML('beforeend', `<div style="margin-top:6px">${V.ui.btn('Scan ISBN barcode', { kind: 'ai', size: 'xs', icon: 'scan', act: 'lib-scan' })}</div>`);
        V.bind(m.el, { 'lib-scan': async (btn) => {
          btn.disabled = true; btn.innerHTML = `${V.icon('scan', 14)}<span>Scanning…</span>`;
          await V.ai.think(700, 1100);
          const have = new Set(V.db.where('books', (x) => x.schoolId === sid).map((x) => x.title));
          const cands = CAT.map((c, i) => [c, i]).filter(([c]) => !have.has(c[0])); const [c, ci] = cands.length ? cands[Math.floor(Math.random() * cands.length)] : [CAT[0], 0];
          const pub = PUBS[V.hash(c[1]) % PUBS.length];
          const vals = { isbn: isbn13(pub[1], ci), title: c[0], author: c[1], pub: pub[0], year: 2022 + (V.hash(c[0]) % 4), lang: c[2], genre: c[4], ddc: c[3], rack: `${rackFor({ genre: c[4], ddc: c[3] })}-S${1 + (V.hash(c[0]) % 5)}`, price: Math.round(((PRICE[c[4]] || [180, 420])[0] + 80) / 5) * 5 };
          Object.keys(vals).forEach((k, i) => setTimeout(() => V.ui.setField(m.el, fields.find((x) => x.key === k), vals[k], true), i * 90));
          btn.disabled = false; btn.innerHTML = `${V.icon('check', 14)}<span>Found · ${V.esc(vals.isbn)}</span>`;
          V.toast(`ISBN matched — **${c[0]}**, ${c[1]}. DDC ${c[3]} and shelf suggested by AI.`, { tone: 'ai' });
        } });
      },
      onSubmit: (v) => {
        const copies = Math.max(1, +v.copies || 1); const lv = { Classics: [4, 5], 'Picture books': [1, 2], 'Folk tales': [2, 4], Reference: [4, 6] }[v.genre] || [4, 6];
        if (b) {
          const diff = copies - b.copies; Object.assign(b, { title: v.title, author: v.author, isbn: v.isbn, pub: v.pub || b.pub, year: +v.year || b.year, lang: v.lang, genre: v.genre, ddc: v.ddc || b.ddc, rack: v.rack || b.rack, copies, avail: Math.max(0, b.avail + diff), price: +v.price || b.price, src: v.src || b.src, cond: v.cond || b.cond }); V.save();
          V.log(`Edited catalogue record ${b.acc} — ${b.title}`, { module: M, schoolId: b.schoolId }); V.toast('Catalogue record updated', { tone: 'good' }); onDone ? onDone() : V.refresh(); return;
        }
        const n = V.db.where('books', (x) => x.schoolId === sid).length + 1; const ddc = v.ddc || (CAT.find((c) => c[0] === v.title) || [])[3] || (v.lang === 'Hindi' ? '891.433' : '823.92');
        const rec = V.db.add('books', { schoolId: sid, acc: `${sc.code}/L/${String(13000 + n * 7).padStart(5, '0')}`, isbn: v.isbn || '', title: v.title, author: v.author, pub: v.pub || 'Other', ed: '1st', year: +v.year || V.today.getFullYear(), lang: v.lang, ddc, genre: v.genre, lmin: lv[0], lmax: lv[1], copies, avail: copies, price: +v.price || 250, src: v.src || 'Purchase', cond: v.cond || 'New', added: todayIso(), issues: 0, rack: v.rack || `${rackFor({ genre: v.genre, ddc })}-S1` });
        V.log(`Added “${rec.title}” (${copies} ${copies === 1 ? 'copy' : 'copies'}) to the catalogue — ${rec.acc}`, { module: M, schoolId: sid });
        V.toast(`Added **${rec.title}** · ${rec.acc} · shelve at ${rec.rack}`, { tone: 'good', action: { label: 'Print label', run: () => printLabels([rec]) } });
        onDone ? onDone() : V.refresh();
      },
    });
  }

  /* -------------------------------------------------------- circulation desk */
  const desk = { member: null, mtype: 'student', book: null, mode: 'issue', loan: null };
  function quickIssue() {
    V.ui.form({
      title: 'Issue a book', sub: `Due back in ${LOAN_DAYS} days · fine ₹${FINE}/day after that`, voiceSample: 'Issue The Jungle Book to Aarav Sharma',
      fields: [{ key: 'book', label: 'Book title or accession no.', required: true, span: 2, aliases: ['issue', 'book', 'kitab'] }, { key: 'member', label: 'Student or staff name', required: true, span: 2, aliases: ['to', 'student', 'member', 'for'] }],
      submitLabel: 'Find & issue', submitIcon: 'book-open',
      onSubmit: (v) => {
        const b = findBook(v.book); const m = findMember(v.member, b && b.schoolId);
        if (!b) { V.toast(`No book matching “${v.book}” in the catalogue`, { tone: 'warn' }); return false; }
        if (!m) { V.toast(`No member matching “${v.member}”`, { tone: 'warn' }); return false; }
        const rec = issueBook(m.rec, m.mtype, b); if (!rec) return false;
        V.refresh();
      },
    });
  }
  const normT = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  function findBook(q, sid) {
    const t = normT(q); if (!t) return null;
    const pool = V.db.scope('books').filter((b) => !sid || b.schoolId === sid);
    const exact = pool.find((b) => b.acc.toLowerCase() === String(q).toLowerCase().trim() || b.isbn.replace(/-/g, '') === String(q).replace(/\D/g, ''));
    if (exact) return exact;
    const words = t.split(' ').filter((w) => w.length > 2 && !['the', 'and', 'book', 'books', 'issue', 'available', 'copy', 'copies'].includes(w));
    let best = null, bs = 0;
    pool.forEach((b) => { const bt = normT(b.title); let sc = t.includes(bt) ? 10 : 0; words.forEach((w) => { if (bt.split(' ').includes(w)) sc += 2; else if (bt.includes(w)) sc += 1; }); sc += b.avail > 0 ? 0.5 : 0; if (b.schoolId === V.activeSchoolId()) sc += 0.3; if (sc > bs) { bs = sc; best = b; } });
    return bs >= 2 ? best : null;
  }
  function findMember(q, sid) {
    const t = normT(q); if (!t) return null;
    const byAdm = V.db.scope('students').find((s) => s.admNo && s.admNo.toLowerCase() === String(q).toLowerCase().trim()); if (byAdm) return { rec: byAdm, mtype: 'student' };
    const toks = t.split(' ').filter((w) => w.length > 1);
    let best = null, bs = 0;
    V.db.scope('students', (s) => s.status === 'Active' && (!sid || s.schoolId === sid)).forEach((s) => { const nm = s.name.toLowerCase().split(' '); let sc = 0; toks.forEach((w) => { if (nm[0] === w) sc += 2; else if (nm.includes(w)) sc += 1; }); if (sc > bs) { bs = sc; best = { rec: s, mtype: 'student' }; } });
    V.db.scope('staff', (s) => s.type === 'Teaching' && (!sid || s.schoolId === sid)).forEach((s) => { const nm = s.name.toLowerCase().replace(/^(dr|mr|mrs|ms)\.?\s+/, '').split(' '); let sc = 0; toks.forEach((w) => { if (nm[0] === w) sc += 2; else if (nm.includes(w)) sc += 1; }); if (sc > bs) { bs = sc; best = { rec: s, mtype: 'staff' }; } });
    return bs >= 2 ? best : null;
  }

  function tabCirculation(pg, ctx, { act }) {
    const sid = V.activeSchoolId(); const today = todayIso();
    if (ctx.query.scan === 'return') desk.mode = 'return';
    const all = V.db.scope('bookLoans');
    const issuedToday = all.filter((l) => l.issued === today); const retToday = all.filter((l) => l.returned === today);
    const dueSoon = act.filter((l) => { const d = V.daysBetween(V.today, l.due); return d >= 0 && d <= 2; });
    const atLimit = Object.entries(V.countBy(act.filter((l) => l.mtype === 'student'), (l) => l.memberId)).filter(([, n]) => n >= LIMIT.student).length;
    const auto = autoRules();
    V.ai.strip(pg.ai, [
      dueSoon.length && { tone: 'info', text: `**${dueSoon.length} books** are due back in the next two days. A friendly reminder now usually brings 80% of them back on time and avoids fines.`, action: { label: 'Send due-date reminders', icon: 'bell', run: () => { remindLoans(dueSoon, 'due-date reminder'); const r = auto.find((x) => x.id === 'due'); if (r) { r.last = Date.now(); r.effect = `Sent ${dueSoon.length} reminders`; } V.save(); setTimeout(V.refresh, 400); return `Reminders sent to ${dueSoon.length} members and parents`; } } },
      { tone: 'good', text: `Today’s desk: **${issuedToday.length} issued**, **${retToday.length} returned**. ${atLimit ? `${atLimit} student${atLimit === 1 ? ' is' : 's are'} at the 2-book limit.` : 'No student is at the borrowing limit.'} Peak hours are 12:40–13:20 (lunch) and 15:10–15:40.`, action: { label: 'Open library for zero period', icon: 'clock', run: () => { V.log('Library zero-period opening (07:20–07:50) scheduled from Monday', { module: M }); return 'Zero-period opening (07:20–07:50) scheduled from Monday'; } } },
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Issued today', value: issuedToday.length, sub: `to ${new Set(issuedToday.map((l) => l.memberId)).size} member${new Set(issuedToday.map((l) => l.memberId)).size === 1 ? '' : 's'}`, icon: 'book-open' },
      { label: 'Returned today', value: retToday.length, sub: `${V.fmt.inr(V.sum(retToday, (l) => (l.finePaid ? l.fine : 0)))} fines collected`, icon: 'download' },
      { label: 'On loan', value: act.length, sub: `${act.filter((l) => l.mtype === 'staff').length} with staff`, icon: 'library' },
      { label: 'Due in 2 days', value: dueSoon.length, sub: 'auto-reminded the day before', icon: 'clock' },
      { label: 'Overdue', value: act.filter((l) => overdueDays(l) > 0).length, sub: `${V.fmt.inr(V.sum(act.filter((l) => overdueDays(l) > 0), (l) => fineOf(l)))} in fines so far`, tone: 'bad', icon: 'alert', href: 'library/overdue' },
    ])}
      <div class="grid g-21 mt">
        <section class="panel"><div class="panel-h"><div><h3>Issue &amp; return desk</h3><p>Scan the ID card and the book barcode, or type a name / accession number</p></div>${V.ui.seg([{ id: 'issue', label: 'Issue' }, { id: 'return', label: 'Return / renew' }], desk.mode, 'lib-mode')}</div><div class="panel-b" id="lib-desk"></div></section>
        ${V.ui.panel({ title: 'Daily circulation', sub: 'Issues and returns · last 14 school days', body: '<div class="chart" id="lib-cc"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Books on loan</h3><p>All active loans · fines accrue at ₹${FINE} per day after the due date</p></div></div><div id="lib-loans"></div></section>`;
    // chart
    const days = []; for (let d = V.today, k = 0; days.length < 14 && k < 30; k++, d = V.addDays(V.today, -k)) { if (d.getDay() !== 0) days.unshift(V.iso(d)); }
    const scs = V.isGroup() ? V.schools() : [V.school()];
    const iss = days.map((d) => V.sum(scs, (s) => { const r = V.seeded(V.hash(`circ|${s.id}|${d}`)); return s.id === 'lko' ? r.int(2, 6) : r.int(3, 9); }) + all.filter((l) => l.issued === d).length);
    const ret = days.map((d, i) => Math.max(0, Math.round(iss[i] * (0.78 + (V.hash('ret' + d) % 30) / 100))) + all.filter((l) => l.returned === d).length);
    V.chart.bar(pg.body.querySelector('#lib-cc'), { labels: days.map((d) => V.fmt.date(d, 'short')), series: [{ name: 'Issued', values: iss, color: 'var(--s1)' }, { name: 'Returned', values: ret, color: 'var(--s3)' }], height: 240, max: Math.ceil((Math.max(...iss, ...ret, 4) * 1.15) / 4) * 4 });

    const deskEl = pg.body.querySelector('#lib-desk');
    const drawDesk = () => {
      const m = desk.member ? (desk.mtype === 'staff' ? V.db.get('staff', desk.member) : V.db.get('students', desk.member)) : null;
      const b = desk.book ? bookOf(desk.book) : null;
      if (desk.mode === 'return') {
        const l = desk.loan ? V.db.get('bookLoans', desk.loan) : null; const lb = l ? bookOf(l.bookId) : null; const lm = l ? memberOf(l) : null;
        deskEl.innerHTML = `<div class="lib-slot"><h4>${V.icon('scan', 14)}Returned book</h4>${l && !l.returned ? `<div class="lib-card">${cover(lb)}<div style="min-width:0"><b>${V.esc(lb.title)}</b><small>${V.esc(lb.acc)} · issued to ${V.esc(lm ? lm.name : 'member')} (${V.esc(memberLabel(lm, l.mtype))})</small><small>Issued ${V.fmt.date(l.issued, 'short')} · due ${V.fmt.date(l.due, 'short')} · renewed ${l.renewals}/${MAX_RENEW}</small></div></div>
            <div class="lib-go"><span class="muted">${overdueDays(l) ? `<b style="color:var(--bad)">${overdueDays(l)} days late · fine ₹${fineOf(l)}</b>` : 'On time · no fine'}</span><div class="row gap-s">${V.ui.btn('Renew', { kind: 'ghost', icon: 'refresh', act: 'lib-renew' })}${fineOf(l) && l.mtype === 'student' ? V.ui.btn('Return · fine to fee ledger', { kind: 'soft', icon: 'receipt', act: 'lib-ret-ledger' }) : ''}${V.ui.btn(fineOf(l) ? `Return & collect ₹${fineOf(l)}` : 'Return', { kind: 'primary', icon: 'check', act: 'lib-ret' })}</div></div>`
          : `<div class="row gap-s"><input class="inp" id="lib-rq" placeholder="Accession no., ISBN or title"><span>${V.ui.btn('Find', { kind: 'soft', act: 'lib-rfind' })}</span></div>${V.ui.btn('Scan returned book', { kind: 'brand', icon: 'scan', act: 'lib-rscan' })}<span class="muted" style="font-size:12.5px">Fines are calculated automatically at ₹${FINE} per day after the due date.</span>`}</div>`;
        return;
      }
      const mine = m ? active().filter((x) => x.memberId === m.id) : [];
      deskEl.innerHTML = `<div class="lib-desk">
        <div class="lib-slot"><h4>${V.icon('id', 14)}Member</h4>${m ? `<div class="lib-card">${V.ui.avatar(m.name, { size: 38 })}<div style="min-width:0"><b>${V.esc(m.name)}</b><small>${V.esc(memberLabel(m, desk.mtype))}</small><small>${mine.length}/${LIMIT[desk.mtype]} books on loan${mine.some((x) => overdueDays(x) > 0) ? ' · <span style="color:var(--bad)">has an overdue book</span>' : ''}</small></div></div>${V.ui.btn('Change member', { kind: 'ghost', size: 'xs', icon: 'refresh', act: 'lib-mclear' })}`
          : `<div class="row gap-s"><input class="inp" id="lib-mq" placeholder="Name or admission no."><span>${V.ui.btn('Find', { kind: 'soft', act: 'lib-mfind' })}</span></div>${V.ui.btn('Scan ID card', { kind: 'brand', icon: 'id', act: 'lib-mscan' })}`}</div>
        <div class="lib-slot"><h4>${V.icon('book', 14)}Book</h4>${b ? `<div class="lib-card">${cover(b)}<div style="min-width:0"><b>${V.esc(b.title)}</b><small>${V.esc(b.author)} · ${V.esc(b.acc)}</small><small>${b.avail} of ${b.copies} available · ${V.esc(b.rack)} · ${levelSpan(b)}</small></div></div>${V.ui.btn('Change book', { kind: 'ghost', size: 'xs', icon: 'refresh', act: 'lib-bclear' })}`
          : `<div class="row gap-s"><input class="inp" id="lib-bq" placeholder="Accession no., ISBN or title"><span>${V.ui.btn('Find', { kind: 'soft', act: 'lib-bfind' })}</span></div>${V.ui.btn('Scan book barcode', { kind: 'brand', icon: 'scan', act: 'lib-bscan' })}`}</div></div>
        ${m && desk.mtype === 'student' && !b ? `<div class="mt"><span class="muted" style="font-size:12.5px">${V.icon('sparkles', 13)} Suggested for ${V.esc(m.first || m.name)} (${LEVELS[readerStats(m).lv]}):</span><div class="row wrap gap-s mt-s">${recommendFor(m, 3).map((x) => `<button type="button" class="chip" data-act="lib-pick" data-id="${x.id}">${V.esc(x.title)}${x.avail ? '' : ' · out'}</button>`).join('')}</div></div>` : ''}
        <div class="lib-go"><span class="muted">${m && b ? `Due back <b>${V.fmt.date(V.addDays(V.today, LOAN_DAYS), 'day')}</b> · ${LOAN_DAYS} days` : 'Scan both to issue'}</span>${V.ui.btn('Issue book', { kind: 'primary', icon: 'check', act: 'lib-issue', attrs: m && b && b.avail > 0 ? '' : 'disabled' })}</div>`;
    };
    drawDesk();
    const loansApi = V.ui.table(pg.body.querySelector('#lib-loans'), {
      rows: V.sortBy(act.map(loanRow), (l) => l.due), pageSize: 10, search: 'Search member, class or title…', searchKeys: ['name', 'title', 'cls', (l) => (l._b || {}).acc],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'st', label: 'Any status', options: ['Overdue', 'Due soon', 'On loan'], test: (l, v) => statusOf(l) === v }, { key: 'mtype', label: 'Students & staff', options: [{ value: 'student', label: 'Students' }, { value: 'staff', label: 'Staff' }] }],
      columns: [
        { key: 'name', label: 'Member', sort: true, render: (l) => V.ui.who(l.name, l.cls + (V.isGroup() ? ' · ' + short(l.schoolId) : '')) },
        { key: 'title', label: 'Book', sort: true, render: (l) => `<div style="max-width:280px"><b style="font-weight:540" class="ellip">${V.esc(l.title)}</b><div class="muted" style="font-size:12px">${V.esc((l._b || {}).acc || '')}</div></div>` },
        { key: 'issued', label: 'Issued', sort: true, render: (l) => `<span class="muted">${V.fmt.date(l.issued, 'short')}</span>` },
        { key: 'due', label: 'Due', sort: true, render: (l) => `${V.fmt.date(l.due, 'short')}${l.renewals ? `<div class="muted" style="font-size:12px">renewed ×${l.renewals}</div>` : ''}` },
        { key: 'st', label: 'Status', render: (l) => `${V.ui.badge(statusOf(l), STATUS_TONE[statusOf(l)])}${l.od ? `<div class="muted" style="font-size:12px;margin-top:2px">${l.od}d · ₹${l.fineNow}</div>` : ''}` },
        { key: 'x', label: '', align: 'r', render: (l) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Return', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="ret"' })}${!l.od && l.renewals < MAX_RENEW ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Renew 14 days', attrs: 'data-ract="renew"' }) : ''}</div>` },
      ],
      actions: {
        ret: (l, el, api) => { returnLoan(l); api.setRows(V.sortBy(active().map(loanRow), (x) => x.due)); },
        renew: (l, el, api) => { if (renewLoan(l)) api.setRows(V.sortBy(active().map(loanRow), (x) => x.due)); },
      },
      onRow: (l) => { desk.mode = 'return'; desk.loan = l.id; V.refresh(); },
    });
    const refreshAll = () => V.refresh();
    V.bind(pg.body, {
      'lib-mode': (b) => { desk.mode = b.dataset.v; V.$$('[data-act="lib-mode"]', pg.body).forEach((x) => x.classList.toggle('on', x === b)); drawDesk(); },
      'lib-mscan': async (btn) => { btn.disabled = true; await V.ai.think(400, 700); const busy = new Set(active().filter((l) => overdueDays(l) > 0).map((l) => l.memberId)); const pool = V.db.where('students', (s) => s.schoolId === sid && s.status === 'Active' && V.gradeIndex(s.grade) >= 5 && !busy.has(s.id)); const s = pool[Math.floor(Math.random() * pool.length)]; desk.member = s.id; desk.mtype = 'student'; V.toast(`ID card read — **${s.name}**, ${V.fmt.cls(s.grade, s.section)}`, { tone: 'good', ms: 1800 }); drawDesk(); },
      'lib-mfind': () => { const q = (deskEl.querySelector('#lib-mq') || {}).value; const m = findMember(q, sid); if (!m) return V.toast(`No member matching “${q || ''}” at ${short(sid)}`, { tone: 'warn' }); desk.member = m.rec.id; desk.mtype = m.mtype; drawDesk(); },
      'lib-mclear': () => { desk.member = null; drawDesk(); },
      'lib-bscan': async (btn) => { btn.disabled = true; await V.ai.think(400, 700); const m = desk.member && desk.mtype === 'student' ? V.db.get('students', desk.member) : null; const pool = V.db.where('books', (b) => b.schoolId === sid && b.avail > 0 && b.genre !== 'Reference' && (!m || (b.lmin <= levelOf(m.grade) && b.lmax >= levelOf(m.grade)))); const b = pool[Math.floor(Math.random() * pool.length)] || V.db.find('books', (x) => x.schoolId === sid && x.avail > 0); if (!b) return V.toast('No copies available to scan', { tone: 'warn' }); desk.book = b.id; V.toast(`Barcode read — **${b.title}** (${b.acc})`, { tone: 'good', ms: 1800 }); drawDesk(); },
      'lib-bfind': () => { const q = (deskEl.querySelector('#lib-bq') || {}).value; const b = findBook(q, sid); if (!b) return V.toast(`No book matching “${q || ''}” at ${short(sid)}`, { tone: 'warn' }); desk.book = b.id; drawDesk(); },
      'lib-bclear': () => { desk.book = null; drawDesk(); },
      'lib-pick': (el) => { desk.book = el.dataset.id; drawDesk(); },
      'lib-issue': () => { const m = desk.mtype === 'staff' ? V.db.get('staff', desk.member) : V.db.get('students', desk.member); const b = bookOf(desk.book); if (issueBook(m, desk.mtype, b)) { desk.member = null; desk.book = null; refreshAll(); } },
      'lib-rscan': async (btn) => { btn.disabled = true; await V.ai.think(400, 700); const pool = active().filter((l) => l.schoolId === sid); const l = V.sortBy(pool, (x) => -overdueDays(x) + Math.random() * 6)[0]; if (!l) return V.toast('No books on loan at this campus', { tone: 'warn' }); desk.loan = l.id; drawDesk(); },
      'lib-rfind': () => { const q = (deskEl.querySelector('#lib-rq') || {}).value; const b = findBook(q, sid); const l = b && active().find((x) => x.bookId === b.id); if (!l) return V.toast(b ? `“${b.title}” has no copy on loan` : `No book matching “${q || ''}”`, { tone: 'warn' }); desk.loan = l.id; drawDesk(); },
      'lib-ret': () => { const l = V.db.get('bookLoans', desk.loan); if (!l) return; returnLoan(l); desk.loan = null; refreshAll(); },
      'lib-ret-ledger': () => { const l = V.db.get('bookLoans', desk.loan); if (!l) return; returnLoan(l, { ledger: true }); desk.loan = null; refreshAll(); },
      'lib-renew': () => { const l = V.db.get('bookLoans', desk.loan); if (l && renewLoan(l)) { desk.loan = null; refreshAll(); } },
    });
    deskEl.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const id = e.target.id; const map = { 'lib-mq': 'lib-mfind', 'lib-bq': 'lib-bfind', 'lib-rq': 'lib-rfind' }; if (map[id]) { const b = deskEl.querySelector(`[data-act="${map[id]}"]`); if (b) b.click(); } });
    void loansApi;
  }

  /* ---------------------------------------------------------------- overdue */
  function tabOverdue(pg, ctx, { act }) {
    const rows = V.sortBy(act.filter((l) => overdueDays(l) > 0).map(loanRow), (l) => -l.od);
    const lostC = rows.filter((l) => l.od >= LOST_DAYS);
    const all = V.db.scope('bookLoans'); const monthStart = V.iso(new Date(V.today.getFullYear(), V.today.getMonth(), 1));
    const collected = V.sum(all.filter((l) => l.returned && l.returned >= monthStart && l.finePaid), (l) => l.fine);
    const ledger = V.sum(all.filter((l) => l.toLedger), (l) => l.fine);
    const byCls = V.sortBy(Object.entries(V.countBy(rows.filter((l) => l.mtype === 'student'), (l) => l.cls + (V.isGroup() ? ' · ' + short(l.schoolId) : ''))), (x) => -x[1]);
    const auto = autoRules();
    const items = [];
    if (rows.length) items.push({ tone: 'warn', text: `**${rows.length} books** are overdue with **${V.fmt.inr(V.sum(rows, (l) => l.fineNow))}** in fines accruing. ${rows.filter((l) => !l.remindedAt || Date.now() - l.remindedAt > 3 * 864e5).length} haven’t had a reminder in 3 days.`, action: { label: 'Remind all now', icon: 'bell', run: () => { remindLoans(rows, 'overdue nudge'); const r = auto.find((x) => x.id === 'od'); if (r) { r.last = Date.now(); r.effect = `Nudged ${rows.length} members`; } V.save(); setTimeout(V.refresh, 400); return `Overdue reminders sent to ${rows.length} members and parents`; } } });
    if (lostC.length) items.push({ tone: 'bad', text: `**${lostC.length} book${lostC.length > 1 ? 's have' : ' has'}** been out for more than ${LOST_DAYS} days: ${lostC.slice(0, 3).map((l) => `“${l.title}” (${l.name})`).join(', ')}${lostC.length > 3 ? ` and ${lostC.length - 3} more` : ''}. Policy is to bill the replacement cost.`, action: { label: 'Mark lost & bill', icon: 'receipt', run: () => { lostC.forEach((l) => markLost(l)); setTimeout(V.refresh, 400); return `${lostC.length} marked lost — replacement cost billed`; } } });
    if (byCls[0] && byCls[0][1] >= 2) items.push({ tone: 'info', text: `**${byCls[0][0]}** has the most overdue books (${byCls[0][1]}). A word from the class teacher at assembly usually works better than another SMS.`, action: { label: 'Alert class teacher', icon: 'message', run: () => { V.log(`Class teacher alerted about ${byCls[0][1]} overdue library books in ${byCls[0][0]}`, { module: M }); return 'Class teacher alerted with the list'; } } });
    V.ai.strip(pg.ai, items);

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Overdue books', value: rows.length, tone: 'bad', sub: `${rows.filter((l) => l.mtype === 'staff').length} with staff`, icon: 'alert' },
      { label: 'Fines accruing', value: V.sum(rows, (l) => l.fineNow), fmt: 'inr', sub: `₹${FINE}/day per book`, icon: 'rupee' },
      { label: 'Collected this month', value: collected, fmt: 'inr', sub: 'at the desk', icon: 'wallet' },
      { label: 'Sent to fee ledger', value: ledger, fmt: 'inr', sub: 'unpaid fines + lost books', icon: 'receipt' },
      { label: `Out ${LOST_DAYS}+ days`, value: lostC.length, sub: 'lost-book candidates', icon: 'x-circle' },
    ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: 'How late', sub: 'Overdue books by days past due', body: '<div class="chart" id="lib-o1"></div>' })}
        ${V.ui.panel({ title: 'Most overdue classes', sub: 'Overdue books by class', body: '<div id="lib-o2"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Overdue books</h3><p>Most overdue first · select rows to remind or collect in bulk · fines at ₹${FINE}/day</p></div></div><div id="lib-od"></div></section>
      <section class="panel mt"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>Automations</h3><p>Rules the library runs on its own · toggle a rule or run it now</p></div></div><div class="panel-b lib-autos" id="lib-auto"></div></section>`;
    const buckets = [['1–3 days', 1, 3], ['4–7 days', 4, 7], ['8–14 days', 8, 14], ['15–30 days', 15, 30], ['31–44 days', 31, 44], [`${LOST_DAYS}+ days`, LOST_DAYS, 999]];
    V.chart.bar(pg.body.querySelector('#lib-o1'), { labels: buckets.map((b) => b[0]), series: [{ name: 'Books', values: buckets.map((b) => rows.filter((l) => l.od >= b[1] && l.od <= b[2]).length), colors: buckets.map((b, i) => (i >= 4 ? 'var(--s8)' : i >= 2 ? 'var(--s4)' : 'var(--s1)')) }], height: 230 });
    const o2 = pg.body.querySelector('#lib-o2');
    if (byCls.length) V.chart.hbar(o2, { items: byCls.slice(0, 6).map(([k, n], i) => ({ label: k, value: n, color: i === 0 ? 'var(--s8)' : 'var(--s4)', display: n + (n === 1 ? ' book' : ' books') })) });
    else o2.innerHTML = V.ui.empty('No class has an overdue book', 'check');
    const drawAuto = () => { pg.body.querySelector('#lib-auto').innerHTML = auto.map((r) => `<div class="lib-auto">${V.ui.toggle(r.on, 'lib-at', r.id)}<div><b>${V.esc(r.rule)}</b><small>${V.esc(r.channel)} · last run ${V.fmt.rel(r.last)} · ${V.esc(r.effect)}</small></div>${V.ui.btn('Run now', { kind: 'ghost', size: 'xs', icon: 'play', act: 'lib-run', id: r.id })}</div>`).join(''); };
    drawAuto();
    const api = V.ui.table(pg.body.querySelector('#lib-od'), {
      rows, pageSize: 10, selectable: true, search: 'Search member, class or title…', searchKeys: ['name', 'title', 'cls'], empty: 'Nothing overdue — every book is back on time',
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'cls', label: 'All classes' }, { key: 'bk', label: 'Any lateness', options: buckets.map((b) => b[0]), test: (l, v) => { const b = buckets.find((x) => x[0] === v); return l.od >= b[1] && l.od <= b[2]; } }],
      columns: [
        { key: 'name', label: 'Member', sort: true, render: (l) => V.ui.who(l.name, l.cls + (V.isGroup() ? ' · ' + short(l.schoolId) : '')) },
        { key: 'title', label: 'Book', render: (l) => `<div style="max-width:260px"><b style="font-weight:540" class="ellip">${V.esc(l.title)}</b><div class="muted" style="font-size:12px">${V.esc((l._b || {}).acc || '')} · due ${V.fmt.date(l.due, 'short')}</div></div>` },
        { key: 'od', label: 'Late by', sort: true, render: (l) => `<b class="num" style="color:var(--${l.od >= 15 ? 'bad' : 'warn'})">${l.od} days</b>` },
        { key: 'fineNow', label: 'Fine', align: 'r', sort: true, render: (l) => `<span class="num" style="font-weight:600">₹${l.fineNow}</span>` },
        { key: 'reminders', label: 'Reminders', render: (l) => `<span class="num">${l.reminders || 0}</span><span class="muted" style="font-size:12px"> sent${l.remindedAt ? ' · last ' + V.fmt.rel(l.remindedAt) : ''}</span>` },
        { key: 'x', label: '', align: 'r', render: (l) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Collect & return', { kind: 'soft', size: 'xs', icon: 'check', attrs: 'data-ract="ret"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'bell', tip: 'Remind member and parent', attrs: 'data-ract="rem"' })}${l.od >= 30 ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x-circle', tip: 'Mark lost and bill', attrs: 'data-ract="lost"' }) : ''}</div>` },
      ],
      actions: {
        ret: (l) => { returnLoan(l); V.refresh(); },
        rem: (l, el, a) => { remindLoans([l]); V.toast(`Reminder sent to ${l.name}${l.mtype === 'student' ? ' and parent' : ''} — fine so far ₹${l.fineNow}`, { tone: 'good' }); Object.assign(l, V.db.get('bookLoans', l.id)); a.refresh(); },
        lost: async (l) => { if (!(await V.ui.confirm({ title: 'Mark this book as lost?', text: `“${l.title}” · ${l.name}. ₹${((l._b || {}).price || 300) + l.fineNow} (replacement + fine) goes to the fee ledger and the parent is notified.`, yes: 'Mark lost & bill', tone: 'danger' }))) return; markLost(l); V.refresh(); },
      },
      bulk: [{ label: 'Remind', icon: 'bell', run: (sel, a) => { remindLoans(sel); V.toast(`Reminders sent for ${sel.length} books`, { tone: 'good' }); a.clearSel(); V.refresh(); } }, { label: 'Fines to fee ledger', icon: 'receipt', run: (sel) => { const st = sel.filter((l) => l.mtype === 'student'); st.forEach((l) => returnLoan(l, { ledger: true })); V.log(`${st.length} overdue fines moved to the fee ledger`, { module: M }); V.refresh(); } }],
    });
    void api;
    V.bind(pg.body, {
      'lib-at': (el) => { const r = auto.find((x) => x.id === el.dataset.id); if (!r) return; r.on = !r.on; V.save(); el.classList.toggle('on', r.on); V.log(`Library automation ${r.on ? 'enabled' : 'paused'}: ${r.rule}`, { module: M }); V.toast(`${r.on ? 'Enabled' : 'Paused'} — ${r.rule}`, { tone: r.on ? 'good' : 'warn' }); },
      'lib-run': async (el) => {
        const r = auto.find((x) => x.id === el.dataset.id); if (!r) return; el.disabled = true;
        await V.ai.think(500, 900);
        let eff = '';
        if (r.id === 'due') { const l = active().filter((x) => { const d = V.daysBetween(V.today, x.due); return d >= 0 && d <= 2; }); remindLoans(l, 'due-date reminder'); eff = `Sent ${l.length} reminders`; }
        if (r.id === 'od') { remindLoans(rows, 'overdue nudge'); eff = `Nudged ${rows.length} members`; }
        if (r.id === 'fee') { const l = rows.filter((x) => x.mtype === 'student' && x.od >= 30 && x.fineNow > 50); l.forEach((x) => { const rec = V.db.get('bookLoans', x.id); rec.toLedger = true; rec.fine = x.fineNow; }); eff = l.length ? `Moved ${V.fmt.inr(V.sum(l, (x) => x.fineNow))} for ${l.length} students` : 'Nothing to move today'; }
        if (r.id === 'lost') { lostC.forEach((x) => markLost(x)); eff = lostC.length ? `Marked ${lostC.length} lost and billed` : 'No book past 45 days'; }
        if (r.id === 'hold') { const h = V.db.scope('books').filter((b) => b.holds && b.avail > 0); h.forEach((b) => { b.holds -= 1; }); eff = h.length ? `Notified ${h.length} members` : 'No reserved title returned yet'; }
        r.last = Date.now(); r.effect = eff; V.save();
        V.log(`Ran library automation “${r.rule}” — ${eff}`, { module: M });
        V.toast(`${eff}`, { tone: 'ai' }); V.refresh();
      },
    });
  }

  /* ---------------------------------------------------------------- members */
  let memberView = 'students';
  function tabMembers(pg, ctx) {
    const studs = V.db.scope('students', (s) => s.status === 'Active' && V.gradeIndex(s.grade) >= 3);
    const loans = V.db.scope('bookLoans'); const act = active(); const boost = readsBoost();
    const rows = studs.map((s) => { const st = readerStats(s); return { id: s.id, s, name: s.name, cls: V.fmt.cls(s.grade, s.section), grade: s.grade, schoolId: s.schoolId, house: s.house, lv: st.lv, reads: st.reads + (boost[s.id] || 0), streak: st.streak, fav: st.fav, last: st.last, onLoan: act.filter((l) => l.memberId === s.id).length }; });
    const inactive = rows.filter((r) => r.reads <= 1);
    const byClass = V.sortBy(Object.entries(V.groupBy(rows, (r) => `${r.schoolId}|${r.grade}|${r.s.section}`)).map(([k, l]) => ({ k, l, idle: l.filter((r) => r.reads <= 1).length / l.length })), (x) => -x.idle)[0];
    const streakers = rows.filter((r) => r.streak >= 8);
    const ch = V.kv('libChallenges', []);
    const items = [];
    if (byClass && byClass.idle > 0.2) { const [sid, g, sec] = byClass.k.split('|'); items.push({ tone: 'warn', text: `**${Math.round(byClass.idle * 100)}%** of ${V.fmt.cls(g, sec)}${V.isGroup() ? ' (' + short(sid) + ')' : ''} haven’t borrowed a book this session — the lowest in ${V.isGroup() ? 'the group' : 'school'}. A 4-week class reading challenge with levelled picks usually doubles borrowing.`, action: { label: `Start a challenge for ${g}${sec}`, icon: 'trophy', run: () => { ch.push({ schoolId: sid, grade: g, section: sec, start: todayIso(), weeks: 4, goal: 4 }); V.kvSet('libChallenges', ch); V.log(`4-week reading challenge started for ${V.fmt.cls(g, sec)} with AI-levelled book lists`, { module: M, schoolId: sid }); return `Challenge launched — personalised book lists sent to ${byClass.l.length} students`; } } }); }
    if (streakers.length) items.push({ tone: 'good', text: `**${streakers.length} students** have read every week for 8+ weeks. Recognising them at assembly keeps the streaks going.`, action: { label: 'Send reading certificates', icon: 'award', run: () => { V.log(`Reading-streak certificates sent to ${streakers.length} students`, { module: M }); return `${streakers.length} certificates sent to the student app`; } } });
    V.ai.strip(pg.ai, items);

    const staff = V.db.scope('staff', (s) => s.type === 'Teaching');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Student members', value: rows.length, sub: 'Class 1 onwards', icon: 'users' },
      { label: 'Active readers', value: rows.filter((r) => r.reads >= 2).length / (rows.length || 1), fmt: 'pct', sub: '2+ books this session', icon: 'book-open' },
      { label: 'Books per reader', value: V.avg(rows.filter((r) => r.reads), (r) => r.reads), fmt: 'dec', sub: 'this session', icon: 'trending-up' },
      { label: 'On a streak', value: rows.filter((r) => r.streak >= 3).length, sub: '3+ weeks in a row', icon: 'flame' },
      { label: 'Not borrowed yet', value: inactive.length, tone: 'bad', sub: 'this session', icon: 'user' },
    ])}
      <section class="panel mt"><div class="panel-h"><div><h3>Members</h3><p>Borrowing history, reading level and streaks</p></div>${V.ui.seg([{ id: 'students', label: `Students · ${V.fmt.num(rows.length)}` }, { id: 'staff', label: `Staff · ${staff.length}` }], memberView, 'lib-mv')}</div><div id="lib-mt"></div></section>`;
    const el = pg.body.querySelector('#lib-mt');
    if (memberView === 'staff') {
      const srows = staff.map((s) => { const r = V.seeded(V.hash('sr' + s.id)); return { id: s.id, s, name: s.name, role: s.role, subject: s.subject || s.dept, schoolId: s.schoolId, reads: r.int(0, 9) + loans.filter((l) => l.memberId === s.id).length, onLoan: act.filter((l) => l.memberId === s.id).length }; });
      V.ui.table(el, { rows: V.sortBy(srows, (r) => -r.reads), pageSize: 10, search: 'Search staff…', searchKeys: ['name', 'subject', 'role'],
        filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'role', label: 'All roles' }],
        columns: [{ key: 'name', label: 'Staff member', sort: true, render: (r) => V.ui.who(r.name, `${r.role}${r.subject ? ' · ' + r.subject : ''}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`) }, { key: 'reads', label: 'Borrowed this session', align: 'r', sort: true, render: (r) => `<span class="num">${r.reads}</span>` }, { key: 'onLoan', label: 'On loan', align: 'r', render: (r) => `<span class="num">${r.onLoan}/${LIMIT.staff}</span>` }, { key: 'x', label: '', align: 'r', render: () => V.ui.btn('Issue a book', { kind: 'soft', size: 'xs', icon: 'book-open', attrs: 'data-ract="iss"' }) }],
        actions: { iss: (r) => { desk.member = r.id; desk.mtype = 'staff'; desk.book = null; desk.mode = 'issue'; V.go('library/circulation'); } },
      });
    } else {
      V.ui.table(el, {
        rows: V.sortBy(rows, (r) => -r.reads), pageSize: 12, search: 'Search student, class or admission no.…', searchKeys: ['name', 'cls', (r) => r.s.admNo],
        filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'grade', label: 'All classes', options: V.GRADES.filter((g) => rows.some((r) => r.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) }, { key: 'house', label: 'All houses', options: V.HOUSES }, { key: 'lv', label: 'All levels', options: [1, 2, 3, 4, 5, 6].map((l) => ({ value: String(l), label: LEVELS[l] })) }, { key: 'act', label: 'Any activity', options: ['On a streak', 'Not borrowed yet', 'Has a book now'], test: (r, v) => (v === 'On a streak' ? r.streak >= 3 : v === 'Not borrowed yet' ? r.reads <= 1 : r.onLoan > 0) }],
        columns: [
          { key: 'name', label: 'Student', sort: true, render: (r) => V.ui.who(r.name, `${r.cls}${V.isGroup() ? ' · ' + short(r.schoolId) : ''}`) },
          { key: 'house', label: 'House', render: (r) => `<span class="ink2">${V.esc(r.house)}</span>` },
          { key: 'lv', label: 'Level', sort: true, render: (r) => levelBadge(r.lv) },
          { key: 'reads', label: 'Books this session', sort: true, render: (r) => `<div class="row gap-s">${V.ui.progress(Math.min(1, r.reads / 20), { w: 60, tone: r.reads <= 1 ? 'bad' : '' })}<span class="num">${r.reads}</span></div>` },
          { key: 'streak', label: 'Streak', sort: true, render: (r) => (r.streak ? `<span class="row gap-s" style="gap:4px">${V.icon('flame', 14)}<span class="num">${r.streak} wk</span></span>` : '<span class="muted">—</span>') },
          { key: 'fav', label: 'Likes', render: (r) => `<span class="muted">${V.esc(r.fav)}</span>` },
          { key: 'last', label: 'Last visit', sort: true, render: (r) => `<span class="muted">${r.last ? V.fmt.date(r.last, 'short') : 'Never'}</span>` },
          { key: 'x', label: '', align: 'r', render: (r) => V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'book-open', tip: 'Issue a book', attrs: 'data-ract="iss"' }) },
        ],
        actions: { iss: (r) => { desk.member = r.id; desk.mtype = 'student'; desk.book = null; desk.mode = 'issue'; V.go('library/circulation'); } },
        onRow: (r) => memberDrawer(r.s),
      });
    }
    V.bind(pg.body, { 'lib-mv': (b) => { memberView = b.dataset.v; V.refresh(); } });
  }
  function memberDrawer(s) {
    const st = readerStats(s); const loans = V.sortBy(V.db.where('bookLoans', (l) => l.memberId === s.id), (l) => l.issued, -1);
    const pool = V.db.where('books', (b) => b.schoolId === s.schoolId && b.lmin <= st.lv && b.lmax >= st.lv && b.genre !== 'Reference');
    const past = V.sortBy(pool, (b) => V.hash(s.id + b.title)).slice(0, Math.min(6, st.reads)).map((b, i) => ({ b, when: V.addDays(V.today, -(18 + i * 17 + (V.hash(b.id + s.id) % 9))) }));
    const recs = recommendFor(s, 3);
    V.ui.drawer({
      size: 'wide', title: V.esc(s.name), sub: `${V.fmt.cls(s.grade, s.section)} · ${s.admNo} · ${s.house} house · ${LEVELS[st.lv]}`, head: V.ui.avatar(s.name, { size: 42 }),
      body: `<div class="kpis" style="box-shadow:none;background:var(--panel-2)">${[['Books this session', String(st.reads + loans.length)], ['Reading streak', st.streak ? st.streak + ' weeks' : '—'], ['Favourite genre', st.fav], ['On loan now', String(loans.filter((l) => !l.returned).length)]].map(([l, v]) => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v" style="font-size:20px">${V.esc(v)}</div></div>`).join('')}</div>
        <h4 style="font-size:13px;margin:22px 0 10px" class="row gap-s"><span class="orb sm"></span>Recommended next</h4>
        <div class="lib-rec">${recs.map((b) => `<div class="lib-card">${cover(b)}<div style="min-width:0"><b class="ellip">${V.esc(b.title)}</b><small>${V.esc(b.author)}</small><small>${V.esc(why(s, b))}</small><div style="margin-top:6px">${b.avail ? V.ui.btn('Issue', { kind: 'soft', size: 'xs', icon: 'book-open', act: 'md-iss', id: b.id }) : V.ui.btn('Reserve', { kind: 'ghost', size: 'xs', icon: 'bell', act: 'md-hold', id: b.id })}</div></div></div>`).join('') || V.ui.empty('No levelled titles available', 'book')}</div>
        <h4 style="font-size:13px;margin:22px 0 8px">Borrowing history</h4>
        <div class="list" style="margin:0 -24px">${[...loans.map((l) => ({ b: bookOf(l.bookId), when: V.parseISO(l.issued), l })), ...past].slice(0, 10).map((x) => `<div class="li" style="padding:8px 24px">${cover(x.b, 26)}<div class="t"><b style="font-size:13px">${V.esc(x.b.title)}</b><small>${V.esc(x.b.author)} · ${V.esc(x.b.genre)}</small></div><span class="muted" style="font-size:12px">${V.fmt.date(x.when, 'short')}</span>${x.l ? V.ui.badge(statusOf(x.l), STATUS_TONE[statusOf(x.l)]) : V.ui.badge('Returned', 'neutral')}</div>`).join('') || V.ui.empty('No books borrowed yet this session', 'book')}</div>`,
      actions: [{ label: 'Open student profile', kind: 'ghost', icon: 'user', onClick: () => setTimeout(() => V.openStudent(s.id), 220) }, { label: 'Issue a book', kind: 'primary', icon: 'book-open', onClick: () => { desk.member = s.id; desk.mtype = 'student'; desk.book = null; desk.mode = 'issue'; V.go('library/circulation'); } }],
      onOpen: (api) => V.bind(api.el, {
        'md-iss': (b) => { const bk = bookOf(b.dataset.id); if (issueBook(s, 'student', bk)) { b.outerHTML = V.ui.badge('Issued', 'good'); } },
        'md-hold': (b) => { const bk = bookOf(b.dataset.id); bk.holds = (bk.holds || 0) + 1; V.save(); V.log(`Reserved “${bk.title}” for ${s.name}`, { module: M, schoolId: s.schoolId }); V.toast(`Reserved for ${s.first || s.name}`, { tone: 'good' }); b.outerHTML = V.ui.badge('Reserved', 'info'); },
      }),
    });
  }

  /* --------------------------------------------------------------- e-library */
  function tabElib(pg) {
    const er = V.db.scope('eResources'); const subs = er.filter((e) => e.licence === 'Subscription');
    const soon = V.sortBy(subs.filter((e) => V.daysBetween(V.today, e.renew) <= 60), (e) => e.renew);
    const lowUse = V.sortBy(subs.filter((e) => e.reads < 220 && e.cost >= 6000), (e) => e.reads / e.cost)[0];
    const items = [];
    if (soon.length) items.push({ tone: soon.some((e) => V.daysBetween(V.today, e.renew) < 0) ? 'bad' : 'warn', text: `**${soon.length} subscription${soon.length > 1 ? 's' : ''}** ${soon.some((e) => V.daysBetween(V.today, e.renew) < 0) ? 'have lapsed or ' : ''}renew within 60 days (${V.fmt.inr(V.sum(soon, (e) => e.cost))}): ${soon.slice(0, 3).map((e) => `${e.title.split(' —')[0]} (${V.fmt.date(e.renew, 'short')})`).join(', ')}.`, action: { label: 'Renew the well-used ones', icon: 'refresh', run: () => { const keep = soon.filter((e) => e.reads >= 220); keep.forEach((e) => { e.renew = V.iso(V.addDays(V.parseISO(e.renew) > V.today ? V.parseISO(e.renew) : V.today, 365)); }); V.save(); V.log(`Renewed ${keep.length} e-subscriptions (${V.fmt.inr(V.sum(keep, (e) => e.cost))})`, { module: M }); setTimeout(V.refresh, 400); return `${keep.length} renewed for a year — ${soon.length - keep.length} left for review`; } } });
    if (lowUse) items.push({ tone: 'info', text: `**${lowUse.title}** costs ${V.fmt.inr(lowUse.cost)} a year but has only ${lowUse.reads} reads (${V.fmt.inr(Math.round(lowUse.cost / Math.max(1, lowUse.reads)))} per read). Promoting it in the matching classes for a month before renewal is worth trying.`, action: { label: 'Add to class reading lists', icon: 'send', run: () => { lowUse.lists.push({ at: todayIso(), classes: `Level ${lowUse.lmin}–${lowUse.lmax}` }); lowUse.reads += 40; V.save(); V.log(`Promoted “${lowUse.title}” on class reading lists`, { module: M }); setTimeout(V.refresh, 400); return 'Added to reading lists for matching classes'; } } });
    V.ai.strip(pg.ai, items);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'E-resources', value: er.length, sub: `${er.filter((e) => e.licence === 'Open access').length} open access`, icon: 'globe' },
      { label: 'Reads this session', value: V.sum(er, (e) => e.reads), icon: 'eye' },
      { label: 'Subscriptions', value: subs.length, sub: `${V.fmt.inr(V.sum(subs, (e) => e.cost))} a year`, icon: 'wallet' },
      { label: 'Renewals in 60 days', value: soon.length, sub: V.fmt.inr(V.sum(soon, (e) => e.cost)), icon: 'calendar' },
    ])}
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'Reads by format', body: '<div id="lib-e1"></div>' })}
        ${V.ui.panel({ title: 'Most read', sub: 'This session', body: '<div id="lib-e2"></div>' })}
      </div>
      <section class="panel mt" id="lib-et"></section>`;
    const byK = V.groupBy(er, (e) => e.kind);
    V.chart.donut(pg.body.querySelector('#lib-e1'), { items: Object.keys(byK).map((k) => ({ label: k, value: V.sum(byK[k], (e) => e.reads) })), size: 140, thickness: 16 });
    V.chart.hbar(pg.body.querySelector('#lib-e2'), { items: V.sortBy(er, (e) => -e.reads).slice(0, 6).map((e, i) => ({ label: e.title, sub: `${e.kind} · ${e.lang}`, value: e.reads, color: V.chart.color(i) })) });
    V.ui.table(pg.body.querySelector('#lib-et'), {
      rows: V.sortBy(er, (e) => -e.reads), pageSize: 10, search: 'Search e-books and periodicals…', searchKeys: ['title', 'pub', 'kind', 'lang'],
      filters: [{ key: 'kind', label: 'All formats' }, { key: 'lang', label: 'All languages' }, { key: 'licence', label: 'Any licence' }],
      columns: [
        { key: 'title', label: 'Resource', sort: true, render: (e) => `<div style="max-width:340px"><b style="font-weight:560" class="ellip">${V.esc(e.title)}</b><div class="muted" style="font-size:12px">${V.esc(e.pub)} · ${V.esc(e.lang)} · L${e.lmin}–${e.lmax}</div></div>` },
        { key: 'kind', label: 'Format' },
        { key: 'licence', label: 'Licence', render: (e) => `${V.ui.badge(e.licence, e.licence === 'Open access' ? 'good' : 'info')}${e.renew ? `<div class="muted" style="font-size:12px;margin-top:2px;color:var(--${V.daysBetween(V.today, e.renew) < 0 ? 'bad' : V.daysBetween(V.today, e.renew) <= 60 ? 'warn' : 'ink-3'})">${V.daysBetween(V.today, e.renew) < 0 ? 'Lapsed' : 'Renews'} ${V.fmt.date(e.renew, 'short')} · ${V.fmt.inr(e.cost)}</div>` : ''}` },
        { key: 'reads', label: 'Reads', align: 'r', sort: true, render: (e) => `<span class="num">${V.fmt.num(e.reads)}</span>` },
        { key: 'x', label: '', align: 'r', render: (e) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Reading list', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="list"' })}${e.renew ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'refresh', tip: 'Renew for a year', attrs: 'data-ract="renew"' }) : ''}</div>` },
      ],
      actions: {
        list: (e) => assignList(e),
        renew: (e, el, a) => { e.renew = V.iso(V.addDays(V.parseISO(e.renew) > V.today ? V.parseISO(e.renew) : V.today, 365)); V.save(); V.log(`Renewed e-subscription “${e.title}” until ${V.fmt.date(e.renew)} (${V.fmt.inr(e.cost)})`, { module: M }); V.toast(`Renewed until ${V.fmt.date(e.renew, 'short')}`, { tone: 'good' }); a.refresh(); },
      },
      onRow: (e) => V.ui.modal({ title: V.esc(e.title), sub: `${e.kind} · ${e.pub} · ${e.lang}`, body: `${V.ui.kv([['Format', V.esc(e.kind)], ['Reading level', `L${e.lmin}–L${e.lmax}`], ['Licence', V.esc(e.licence) + (e.renew ? ` · renews ${V.fmt.date(e.renew)} · ${V.fmt.inr(e.cost)}/year` : '')], ['Reads this session', V.fmt.num(e.reads)], ['Access', 'Student app and library kiosks · single sign-on with the school ID']])}${e.lists.length ? `<p class="muted mt" style="font-size:13px">On reading lists: ${e.lists.map((x) => V.esc(x.classes)).join(', ')}</p>` : ''}`, actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Add to reading list', kind: 'primary', icon: 'send', onClick: () => setTimeout(() => assignList(e), 220) }] }),
    });
  }
  function assignList(e) {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    const grades = sc.grades.filter((g) => { const lv = levelOf(g); return lv >= e.lmin && lv <= e.lmax; });
    V.ui.form({
      title: 'Add to a reading list', sub: `${e.title} → ${sc.short}`, voiceSample: 'class 7 all sections for 3 weeks',
      values: { grade: grades[0] || sc.grades[0], weeks: '2' },
      fields: [{ key: 'grade', label: 'Class', type: 'select', options: (grades.length ? grades : sc.grades).map((g) => ({ value: g, label: V.fmt.grade(g) })), required: true, aliases: ['class', 'for class'] }, { key: 'weeks', label: 'Duration', type: 'select', options: [{ value: '1', label: '1 week' }, { value: '2', label: '2 weeks' }, { value: '3', label: '3 weeks' }, { value: '4', label: '4 weeks' }], aliases: ['for', 'duration'] }, { key: 'note', label: 'Note to students', type: 'textarea', aliases: ['note', 'message'] }],
      submitLabel: 'Add to list', submitIcon: 'send',
      onSubmit: (v) => { e.lists.push({ at: todayIso(), classes: V.fmt.grade(v.grade) + ' · ' + sc.short, weeks: +v.weeks }); V.save(); const n = V.studentsOf(sid, v.grade).length; V.log(`“${e.title}” added to the ${V.fmt.grade(v.grade)} reading list for ${v.weeks} weeks`, { module: M, schoolId: sid }); V.toast(`Added for ${V.fmt.grade(v.grade)} — ${n} students see it on the app`, { tone: 'good' }); },
    });
  }

  /* --------------------------------------------------------------- insights */
  let recStudent = null;
  function tabInsights(pg) {
    const books = V.db.scope('books'); const boost = readsBoost();
    const studs = V.db.scope('students', (s) => s.status === 'Active' && V.gradeIndex(s.grade) >= 3);
    const ranked = V.sortBy(studs.map((s) => ({ s, st: readerStats(s), reads: readerStats(s).reads + (boost[s.id] || 0) })), (x) => -x.reads);
    const top = ranked.slice(0, 8);
    const houses = V.HOUSES.map((h) => ({ h, v: V.sum(ranked.filter((x) => x.s.house === h), (x) => x.reads) }));
    const lead = V.sortBy(houses, (x) => -x.v)[0];
    const bands = [['Primary (1–5)', [2, 3]], ['Middle (6–8)', [4]], ['Secondary (9–10)', [5]], ['Senior (11–12)', [6]]].filter(([, lv]) => studs.some((s) => lv.includes(levelOf(s.grade))));
    const genres = ['Fiction', 'Classics', 'Folk tales', 'Science', 'Hindi literature', 'History'];
    const mix = bands.map(([, lv]) => { const bk = books.filter((b) => lv.some((l) => b.lmin <= l && b.lmax >= l)); return genres.map((g) => V.sum(bk.filter((b) => b.genre === g), (b) => b.issues)); });
    const hindiShare = V.sum(books.filter((b) => b.lang !== 'English'), (b) => b.issues) / (V.sum(books, (b) => b.issues) || 1);
    V.ai.strip(pg.ai, [
      { tone: 'good', text: `**${lead.h} house** leads the reading challenge with **${V.fmt.num(lead.v)} books**. Top reader: **${top[0].s.name}** (${V.fmt.cls(top[0].s.grade, top[0].s.section)}${V.isGroup() ? ', ' + short(top[0].s.schoolId) : ''}) with ${top[0].reads} books.`, action: { label: `Award 25 points to ${lead.h}`, icon: 'award', run: () => { if (V.awardHousePoints) V.awardHousePoints({ schoolId: V.isGroup() ? null : V.state.ui.school, house: lead.h, points: 25, reason: 'Reading challenge — most books read', by: 'Library' }); else V.log(`Reading challenge: 25 house points to ${lead.h}`, { module: M }); return `25 points to ${lead.h} — house table updated`; } }, secondary: { label: 'House table', go: 'calendar/houses' } },
      { tone: hindiShare < 0.2 ? 'warn' : 'info', text: `Hindi and Sanskrit titles make up **${Math.round(hindiShare * 100)}%** of issues. ${hindiShare < 0.2 ? 'That is low against the three-language goal — a Premchand week with read-aloud sessions tends to lift Hindi borrowing by a third.' : 'Healthy balance across languages.'}`, action: { label: 'Plan a Premchand week', icon: 'calendar', run: () => { V.db.add('events', { schoolId: V.isGroup() ? null : V.state.ui.school, date: V.iso(V.addDays(V.today, 9)), time: '12:40', title: 'Premchand reading week — read-aloud in the library', type: 'Event', venue: 'Library', src: 'library' }); V.log('Premchand reading week added to the calendar', { module: M }); return 'Added to the calendar for next week'; } }, secondary: { label: 'Calendar', go: 'calendar' } },
    ]);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Books read this session', value: V.sum(ranked, (x) => x.reads), sub: `by ${V.fmt.num(ranked.filter((x) => x.reads).length)} readers`, icon: 'book-open' },
      { label: 'Average per reader', value: V.avg(ranked.filter((x) => x.reads), (x) => x.reads), fmt: 'dec', sub: 'books per active reader', icon: 'trending-up' },
      { label: 'Leading house', value: lead.h, sub: `${V.fmt.num(lead.v)} books`, icon: 'trophy' },
      { label: 'Hindi & Sanskrit share', value: hindiShare, fmt: 'pct', sub: 'of issues', icon: 'globe' },
    ])}
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'Most read titles', sub: 'Lifetime issues', body: '<div id="lib-i1"></div>' })}
        ${V.ui.panel({ title: 'Genre mix by stage', sub: 'Issues of levelled titles, by genre', body: '<div class="chart" id="lib-i2"></div>' })}
      </div>
      <div class="grid g-12 mt">
        <section class="panel"><div class="panel-h"><div><h3>Reading challenge</h3><p>Top readers this session · house totals</p></div></div><div class="panel-b"><div id="lib-i3"></div></div><div id="lib-lb"></div></section>
        <section class="panel"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>AI recommendations</h3><p>Matched to reading level, favourite genre and what is on the shelf</p></div></div><div class="panel-b" id="lib-ai"></div></section>
      </div>`;
    const byTitle = Object.values(V.groupBy(books, (b) => b.title)).map((l) => ({ b: l[0], n: l.length, v: V.sum(l, (x) => x.issues) }));
    V.chart.hbar(pg.body.querySelector('#lib-i1'), { items: V.sortBy(byTitle, (x) => -x.v).slice(0, 8).map((x, i) => ({ label: x.b.title, sub: `${x.b.author}${V.isGroup() ? ` · ${x.n} campus${x.n === 1 ? '' : 'es'}` : ''}`, value: x.v, color: V.chart.color(i) })) });
    V.chart.bar(pg.body.querySelector('#lib-i2'), { labels: bands.map((b) => b[0]), series: genres.map((g, gi) => ({ name: g, values: mix.map((m) => m[gi]), color: V.chart.color(gi) })), stacked: true, height: 260, max: axisMax(Math.max(...mix.map((m) => V.sum(m, (x) => x)))) });
    V.chart.hbar(pg.body.querySelector('#lib-i3'), { items: V.sortBy(houses, (x) => -x.v).map((x, i) => ({ label: x.h, value: x.v, color: V.chart.color(i) })) });
    pg.body.querySelector('#lib-lb').innerHTML = `<div class="list" style="padding-bottom:8px">${top.map((x, i) => `<div class="li clk" data-act="lib-stu" data-id="${x.s.id}"><span class="num muted" style="width:18px">${i + 1}</span>${V.ui.avatar(x.s.name, { size: 30 })}<div class="t"><b>${V.esc(x.s.name)}</b><small>${V.esc(V.fmt.cls(x.s.grade, x.s.section))}${V.isGroup() ? ' · ' + V.esc(short(x.s.schoolId)) : ''} · ${V.esc(x.s.house)}${x.st.streak ? ` · ${x.st.streak}-week streak` : ''}</small></div><b class="num">${x.reads}</b></div>`).join('')}</div>`;
    const aiEl = pg.body.querySelector('#lib-ai');
    const pickable = V.sortBy(ranked.filter((x) => V.gradeIndex(x.s.grade) >= 5), (x) => V.hash('rp' + x.s.id)).slice(0, 30);
    if (!recStudent || !pickable.some((x) => x.s.id === recStudent)) recStudent = (pickable.find((x) => x.reads <= 3) || pickable[0] || {}).s && (pickable.find((x) => x.reads <= 3) || pickable[0]).s.id;
    const drawRec = async (animate) => {
      const s = V.db.get('students', recStudent); if (!s) { aiEl.innerHTML = V.ui.empty('No students', 'users'); return; }
      const st = readerStats(s); const recs = recommendFor(s, 6);
      aiEl.innerHTML = `<div class="row wrap gap-s" style="margin-bottom:14px"><select class="sel" data-lr="1" style="width:auto;min-width:240px">${V.sortBy(pickable, (x) => x.s.name).map((x) => `<option value="${x.s.id}" ${x.s.id === recStudent ? 'selected' : ''}>${V.esc(x.s.name)} · ${V.fmt.cls(x.s.grade, x.s.section)}</option>`).join('')}</select><span class="muted" style="font-size:12.5px">${LEVELS[st.lv]} · likes ${V.esc(st.fav.toLowerCase())} · ${st.reads ? `${st.reads} book${st.reads === 1 ? '' : 's'} so far` : 'no books yet'}</span></div><div class="ai-text" id="lib-ai-t"></div><div class="lib-rec mt" id="lib-ai-r"></div>`;
      const t = aiEl.querySelector('#lib-ai-t');
      const msg = `<p>${V.md(st.reads <= 3 ? `**${s.first || s.name}** ${st.reads ? `has borrowed only ${st.reads} book${st.reads === 1 ? '' : 's'}` : 'hasn’t borrowed a book yet'} this session. Start with short, high-interest ${st.fav.toLowerCase()} at ${LEVELS[st.lv].split(' · ')[0]} to build the habit, then stretch.` : `**${s.first || s.name}** reads steadily (${st.reads} books${st.streak ? `, ${st.streak}-week streak` : ''}). Mix one favourite-genre pick with one stretch title to widen range.`)}</p>`;
      if (animate) { t.innerHTML = '<div class="shimmer" style="width:80%"></div>'; await V.ai.think(400, 700); await V.ai.typewrite(t, msg); } else t.innerHTML = msg;
      aiEl.querySelector('#lib-ai-r').innerHTML = recs.map((b) => `<div class="lib-card">${cover(b)}<div style="min-width:0"><b class="ellip">${V.esc(b.title)}</b><small>${V.esc(b.author)} · ${levelSpan(b)}</small><small>${V.esc(why(s, b))}</small><div style="margin-top:6px">${b.avail ? V.ui.btn('Reserve & notify', { kind: 'soft', size: 'xs', icon: 'bell', act: 'lib-rsv', id: b.id }) : V.ui.badge('All copies out', 'warn')}</div></div></div>`).join('') || V.ui.empty('No levelled titles on the shelf', 'book');
    };
    drawRec(false);
    aiEl.addEventListener('change', (e) => { if (e.target.dataset.lr) { recStudent = e.target.value; drawRec(true); } });
    V.bind(pg.body, {
      'lib-stu': (el) => memberDrawer(V.db.get('students', el.dataset.id)),
      'lib-rsv': (el) => { const b = bookOf(el.dataset.id); const s = V.db.get('students', recStudent); b.holds = (b.holds || 0) + 1; V.save(); V.log(`AI pick “${b.title}” reserved for ${s.name}; student notified on the app`, { module: M, schoolId: s.schoolId }); V.toast(`Reserved for ${s.first || s.name} — notified on the student app`, { tone: 'good' }); el.outerHTML = V.ui.badge('Reserved', 'good'); },
    });
  }

  /* ---------------------------------------------------------------- intents */
  V.ai.intent({ id: 'library-overdue', priority: 79,
    match: (t) => (/\b(overdue|late|not returned|pending)\b.*\b(books?|library)\b|\blibrary\b.*\b(overdue|fines?|dues?)\b|\bbooks?\b.*\boverdue\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = V.ai.parseClass(t); let rows = overdueLoans().map(loanRow);
      if (cls) rows = rows.filter((l) => l.mtype === 'student' && l._m && l._m.grade === cls.grade && (!cls.section || l._m.section === cls.section));
      rows = V.sortBy(rows, (l) => -l.od);
      const label = cls ? (cls.section ? V.fmt.cls(cls.grade, cls.section) : V.fmt.grade(cls.grade)) : (V.isGroup() ? 'across the group' : 'at ' + V.school().short);
      const fine = V.sum(rows, (l) => l.fineNow);
      return {
        text: rows.length ? `**${rows.length} overdue book${rows.length > 1 ? 's' : ''}** ${cls ? 'in ' : ''}**${label}**, with **₹${fine}** in fines so far. Longest: “${rows[0].title}” with ${rows[0].name}, ${rows[0].od} days late.` : `No overdue library books ${cls ? 'in ' : ''}${label}. Everything is back on time.`,
        hi: rows.length ? `${label} में **${rows.length}** किताबें देर से लौट रही हैं, कुल जुर्माना **₹${fine}**।` : `${label} में कोई किताब बकाया नहीं है।`,
        list: rows.slice(0, 6).map((l) => ({ title: `${l.name} · ${l.title}`, sub: `${l.cls}${V.isGroup() ? ' · ' + short(l.schoolId) : ''} · ${l.od} days late · ₹${l.fineNow}`, icon: 'library', tone: l.od >= 15 ? 'bad' : 'warn' })),
        actions: rows.length ? [{ label: 'Remind all of them', icon: 'bell', run: () => { remindLoans(rows, 'voice command'); V.toast(`Reminders sent for ${rows.length} books`, { tone: 'good' }); } }, { label: 'Open overdue list', go: 'library/overdue' }] : [{ label: 'Open library', go: 'library' }],
      };
    } });
  V.ai.intent({ id: 'library-issue', priority: 77,
    match: (t) => { const m = t.match(/\b(?:issue|lend|give)\s+(.+?)\s+(?:to|for)\s+(.+)$/); return m && !/\b(certificate|tc|bonafide|leave|notice|uniform|id card|points?|marks|merit|house|fees?|discount|concession|slot|time)\b/.test(m[1] + ' ' + m[2]) ? { book: m[1], who: m[2] } : null; },
    run: (a) => {
      const studs = V.ai.findStudents(a.who, 3); const mem = studs.length ? { rec: studs[0], mtype: 'student' } : findMember(a.who);
      const b = findBook(a.book, mem && mem.rec.schoolId) || findBook(a.book);
      if (!b) return { text: `I couldn’t find a book matching “${a.book}” in the catalogue.`, hi: `“${a.book}” नाम की किताब कैटलॉग में नहीं मिली।`, actions: [{ label: 'Search catalogue', go: `library/catalogue?q=${encodeURIComponent(a.book)}` }] };
      if (!mem) return { text: `Found **${b.title}** (${b.avail} of ${b.copies} available), but no member matching “${a.who}”.`, hi: `**${b.title}** मिली, पर “${a.who}” नाम का सदस्य नहीं मिला।`, actions: [{ label: 'Open issue desk', run: () => { desk.book = b.id; desk.mode = 'issue'; V.go('library/circulation'); } }] };
      const m = mem.rec; const due = V.addDays(V.today, LOAN_DAYS);
      return {
        text: b.avail > 0 ? `Ready to issue **${b.title}** (${b.acc}, ${b.rack}) to **${m.name}**${mem.mtype === 'student' ? ', ' + V.fmt.cls(m.grade, m.section) : ''}. Due back **${V.fmt.date(due, 'day')}**; fine ₹${FINE}/day after that.` : `All ${b.copies} copies of **${b.title}** are out — next one is due back ${nextReturn(b)}. I can reserve it for ${m.name}.`,
        hi: b.avail > 0 ? `**${b.title}** को **${m.name}** के नाम जारी करने के लिए तैयार। वापसी की तारीख **${V.fmt.date(due, 'day')}**।` : `**${b.title}** की सभी प्रतियाँ बाहर हैं। ${m.name} के लिए आरक्षित कर सकता हूँ।`,
        actions: b.avail > 0 ? [{ label: 'Issue now', icon: 'check', run: () => { if (issueBook(m, mem.mtype, b)) { if (V.router.current && V.router.current.id === M) V.refresh(); } } }, { label: 'Open issue desk', run: () => { desk.member = m.id; desk.mtype = mem.mtype; desk.book = b.id; desk.mode = 'issue'; V.go('library/circulation'); } }] : [{ label: 'Reserve', icon: 'bell', run: () => { b.holds = (b.holds || 0) + 1; V.save(); V.log(`Reserved “${b.title}” for ${m.name} (voice)`, { module: M, schoolId: b.schoolId }); V.toast(`Reserved for ${m.name}`, { tone: 'good' }); } }],
      };
    } });
  V.ai.intent({ id: 'library-available', priority: 70,
    match: (t) => { let m = t.match(/\b(?:is|are|do we have|have we got)\s+(.+?)\s+(?:available|in the library|in stock|on the shelf|uplabdh)\b/); if (!m) m = t.match(/\bavailab(?:le|ility) of\s+(.+)$/); if (!m) m = t.match(/\b(?:find|search)\s+(?:the\s+)?(?:book|books)\s+(.+)$/); if (!m) return null; const q = m[1].replace(/\b(the book|book|books|copies of|a copy of|any)\b/g, ' ').trim(); if (q.length <= 2) return null; if (!/\b(books?|library|cop(y|ies)|kitab|pustak|novel|title)\b/.test(t) && !findBook(q)) return null; return { q }; },
    run: (a) => {
      const b = findBook(a.q);
      if (!b) return { text: `“${a.q}” isn’t in the catalogue ${V.isGroup() ? 'at any campus' : 'here'}. I can add it to the purchase list.`, hi: `“${a.q}” कैटलॉग में नहीं है।`, actions: [{ label: 'Add to purchase list', icon: 'plus', run: () => { V.kv('libPurchase', []).push({ title: V.cap(a.q), qty: 2, schoolId: V.activeSchoolId(), why: 'Requested by voice' }); V.save(); V.log(`“${a.q}” added to the library purchase list`, { module: M }); V.toast('Added to the purchase list', { tone: 'good' }); } }] };
      const same = V.db.scope('books').filter((x) => x.title === b.title);
      return {
        text: `**${b.title}** by ${b.author}: ${same.map((x) => `${V.isGroup() ? short(x.schoolId) + ' — ' : ''}**${x.avail} of ${x.copies}** available (${x.rack})${x.avail ? '' : ', next back ' + nextReturn(x)}`).join('; ')}.`,
        hi: `**${b.title}**: ${same.map((x) => `${V.isGroup() ? short(x.schoolId) + ' — ' : ''}${x.copies} में से ${x.avail} उपलब्ध`).join('; ')}।`,
        list: same.map((x) => ({ title: `${short(x.schoolId)} · ${x.acc}`, sub: `${x.avail}/${x.copies} available · ${x.rack} · ${x.issues} issues`, icon: 'book', tone: x.avail ? 'good' : 'warn' })),
        actions: [{ label: b.avail ? 'Issue a copy' : 'Reserve', icon: b.avail ? 'book-open' : 'bell', run: () => { if (b.avail) { desk.book = b.id; desk.mode = 'issue'; V.go('library/circulation'); } else { b.holds = (b.holds || 0) + 1; V.save(); V.log(`Reserved “${b.title}” (voice)`, { module: M, schoolId: b.schoolId }); V.toast('Reserved — you’ll be notified when a copy returns', { tone: 'good' }); } } }, { label: 'Open book', run: () => bookDrawer(b) }],
      };
    } });

  /* --------------------------------------------------------------- register */
  V.register({
    id: M, title: 'Library', group: 'academics', icon: 'library', order: 13,
    aliases: ['library', 'books', 'book issue', 'issue book', 'return book', 'overdue books', 'library fine', 'catalogue', 'e-library', 'reading', 'pustakalaya', 'kitab'],
    badge: () => { const n = overdueLoans().length; return n ? { n, dim: true } : null; },
    seed, render,
    search: (q) => {
      const out = [];
      V.db.scope('books', (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.acc.toLowerCase() === q).slice(0, 4).forEach((b) => out.push({ title: b.title, sub: `${b.author} · ${b.avail}/${b.copies} available${V.isGroup() ? ' · ' + short(b.schoolId) : ''}`, icon: 'library', run: () => bookDrawer(b) }));
      return out;
    },
    quick: [
      { label: 'Issue a book', icon: 'book-open', run: () => quickIssue() },
      { label: 'Add a book to the library', icon: 'library', run: () => bookForm() },
      { label: 'Overdue library books', icon: 'alert', run: () => V.go('library/overdue') },
    ],
  });
})();

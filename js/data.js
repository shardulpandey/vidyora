/* =========================================================================
   Vidyora seed data — deterministic dummy data for a 5-school group.
   Core entities: schools, students, staff, routes (transport), fee ledger,
   approvals, events, notifications, audit, attendance trends.
   Modules seed their own extra collections in def.seed().
   All names, IDs and schools are fictional.
   ========================================================================= */
(function () {
  'use strict';
  const V = window.V;

  const N = (V.names = {
    boys: ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan', 'Shaurya', 'Atharv', 'Advik', 'Pranav', 'Advait', 'Dhruv', 'Kabir', 'Ritvik', 'Aarush', 'Darsh', 'Veer', 'Rudra', 'Arnav', 'Yuvraj', 'Rohan', 'Kartik', 'Aryan', 'Laksh', 'Parth', 'Siddharth', 'Manan', 'Neel', 'Om', 'Rehan', 'Samarth', 'Tanmay', 'Utkarsh', 'Yash', 'Zayan', 'Harsh', 'Ansh', 'Dev', 'Hridaan', 'Agastya', 'Ved', 'Abeer', 'Kunal', 'Nikhil', 'Rishabh', 'Aniket'],
    girls: ['Saanvi', 'Aanya', 'Aadhya', 'Aaradhya', 'Ananya', 'Pari', 'Anika', 'Navya', 'Diya', 'Myra', 'Sara', 'Ira', 'Ahana', 'Kiara', 'Avni', 'Riya', 'Prisha', 'Anvi', 'Siya', 'Meera', 'Tara', 'Isha', 'Kavya', 'Shanaya', 'Vanya', 'Mahira', 'Inaya', 'Aditi', 'Shreya', 'Trisha', 'Zoya', 'Naina', 'Nitya', 'Pihu', 'Mishka', 'Amaira', 'Jiya', 'Khushi', 'Mehak', 'Ritika', 'Sanya', 'Tanvi', 'Vedika', 'Yashvi', 'Anushka', 'Gauri', 'Harini', 'Ishita', 'Aarohi', 'Charvi'],
    surnames: ['Sharma', 'Verma', 'Gupta', 'Singh', 'Agarwal', 'Mehta', 'Kapoor', 'Malhotra', 'Chopra', 'Bansal', 'Jain', 'Arora', 'Khanna', 'Bhatia', 'Saxena', 'Srivastava', 'Mishra', 'Tiwari', 'Yadav', 'Chauhan', 'Rathore', 'Reddy', 'Iyer', 'Nair', 'Menon', 'Rao', 'Pillai', 'Das', 'Banerjee', 'Mukherjee', 'Chatterjee', 'Sen', 'Bose', 'Ghosh', 'Patel', 'Shah', 'Desai', 'Joshi', 'Kulkarni', 'Deshpande', 'Naidu', 'Gill', 'Sandhu', 'Dhillon', 'Ahmed', 'Khan', 'Siddiqui', 'Qureshi', "D'Souza", 'Fernandes', 'Thomas', 'Negi', 'Rawat', 'Bisht', 'Thakur', 'Goel', 'Mittal', 'Garg', 'Sethi', 'Tandon', 'Bhardwaj', 'Dubey', 'Shukla', 'Tripathi'],
    men: ['Rajesh', 'Sanjay', 'Amit', 'Vikas', 'Rahul', 'Manoj', 'Sunil', 'Anil', 'Deepak', 'Ashok', 'Vivek', 'Nitin', 'Rakesh', 'Ajay', 'Pankaj', 'Sandeep', 'Gaurav', 'Harish', 'Mohit', 'Naveen', 'Prakash', 'Ravi', 'Suresh', 'Tarun', 'Varun', 'Imran', 'Farhan', 'Joseph', 'Kiran', 'Arvind', 'Alok', 'Saurabh', 'Abhishek', 'Vinod', 'Girish'],
    women: ['Priya', 'Neha', 'Pooja', 'Anjali', 'Sunita', 'Kavita', 'Rekha', 'Shalini', 'Swati', 'Ritu', 'Meenakshi', 'Deepa', 'Nidhi', 'Sonia', 'Preeti', 'Divya', 'Jyoti', 'Rashmi', 'Megha', 'Farah', 'Sana', 'Mary', 'Lakshmi', 'Geeta', 'Archana', 'Bhavna', 'Monika', 'Pallavi', 'Rachna', 'Smita', 'Aparna', 'Vandana', 'Seema', 'Usha', 'Radhika'],
  });
  V.HOUSES = ['Agni', 'Prithvi', 'Vayu', 'Jal'];
  V.GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  V.gradeIndex = (g) => V.GRADES.indexOf(String(g));
  V.gradeBand = (g) => { const i = V.gradeIndex(g); return i < 3 ? 'Pre-primary' : i < 8 ? 'Primary' : i < 11 ? 'Middle' : i < 13 ? 'Secondary' : 'Senior Secondary'; };
  V.STREAMS = ['Science (PCM)', 'Science (PCB)', 'Commerce', 'Humanities'];

  const SCHOOLS = [
    { id: 'dwk', code: 'DWK', short: 'Dwarka', name: 'Aranya Public School', campus: 'Dwarka', city: 'New Delhi', state: 'Delhi', type: 'Day', grades: V.GRADES, sections: 3, size: [24, 33], est: 1998, affiliation: '2730418', udise: '07060112104', principal: 'Dr. Sunita Rao', acres: 9.5, color: '#f04e23', feeMul: 1, buses: 10,
      areas: ['Sector 6', 'Sector 10', 'Sector 12', 'Sector 22', 'Palam', 'Uttam Nagar', 'Janakpuri', 'Vikaspuri', 'Dwarka Mor', 'Bindapur', 'Sector 23', 'Matiala', 'Kakrola', 'Mahavir Enclave', 'Sector 19'], reg: 'DL 1PC' },
    { id: 'ggn', code: 'GGN', short: 'Gurugram', name: 'Aranya Public School', campus: 'Sector 45', city: 'Gurugram', state: 'Haryana', type: 'Day', grades: V.GRADES, sections: 3, size: [21, 29], est: 2006, affiliation: '531275', udise: '06180305211', principal: 'Mr. Arvind Bhalla', acres: 7.2, color: '#257de0', feeMul: 1.12, buses: 9,
      areas: ['Sector 45', 'Sector 46', 'Sector 51', 'Sushant Lok', 'DLF Phase 1', 'DLF Phase 4', 'Sohna Road', 'Golf Course Road', 'South City 1', 'Nirvana Country', 'Sector 56', 'Malibu Towne', 'Sector 31', 'Ardee City'], reg: 'HR 55AB' },
    { id: 'nda', code: 'NDA', short: 'Noida', name: 'Aranya Public School', campus: 'Sector 62', city: 'Noida', state: 'Uttar Pradesh', type: 'Day', grades: V.GRADES, sections: 3, size: [18, 25], est: 2009, affiliation: '2131766', udise: '09100709420', principal: 'Mrs. Meenakshi Iyer', acres: 6.0, color: '#00a37a', feeMul: 0.95, buses: 8,
      areas: ['Sector 62', 'Sector 50', 'Sector 51', 'Sector 61', 'Indirapuram', 'Vaishali', 'Sector 76', 'Sector 78', 'Sector 71', 'Crossings Republik', 'Sector 119', 'Sector 137', 'Sector 18'], reg: 'UP 16BT' },
    { id: 'ddn', code: 'DDN', short: 'Dehradun', name: 'Aranya International Residential School', campus: 'Rajpur Road', city: 'Dehradun', state: 'Uttarakhand', type: 'Day + Boarding', grades: ['4', '5', '6', '7', '8', '9', '10', '11', '12'], sections: 3, size: [20, 27], est: 1994, affiliation: '3530092', udise: '05050402306', principal: 'Col. (Retd.) Vikram Rawat', acres: 42, color: '#6a4ce2', feeMul: 0.9, buses: 4, boarding: true,
      areas: ['Rajpur Road', 'Jakhan', 'Sahastradhara Road', 'Ballupur', 'Prem Nagar', 'Clement Town', 'Vasant Vihar', 'Mussoorie Road', 'Kaulagarh'], reg: 'UK 07PA' },
    { id: 'lko', code: 'LKO', short: 'Lucknow', name: 'Aranya Junior School', campus: 'Gomti Nagar', city: 'Lucknow', state: 'Uttar Pradesh', type: 'Day', grades: ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5'], sections: 2, size: [24, 30], est: 2015, affiliation: '2132904', udise: '09270801115', principal: 'Ms. Farah Siddiqui', acres: 3.1, color: '#f2a600', feeMul: 0.55, buses: 6,
      areas: ['Gomti Nagar', 'Indira Nagar', 'Aliganj', 'Hazratganj', 'Mahanagar', 'Alambagh', 'Jankipuram', 'Vikas Nagar', 'Ashiyana', 'Rajajipuram'], reg: 'UP 32KN' },
  ];

  // Annual composite fee (tuition + annual + development) by grade band, Delhi baseline.
  const BASE_FEE = { 'Pre-primary': 145000, Primary: 158000, Middle: 172000, Secondary: 188000, 'Senior Secondary': 208000 };
  const SUBJECTS = {
    pre: ['English', 'Hindi', 'Numeracy', 'EVS', 'Art & Craft', 'Music & Movement'],
    primary: ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'Art', 'Music', 'Physical Education'],
    middle: ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Sanskrit', 'Computer', 'Art', 'Physical Education'],
    secondary: ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Information Technology', 'Physical Education'],
    senior: ['English', 'Physics', 'Chemistry', 'Mathematics', 'Biology', 'Accountancy', 'Business Studies', 'Economics', 'History', 'Political Science', 'Psychology', 'Computer Science', 'Physical Education'],
  };
  V.subjectsFor = (g) => { const i = V.gradeIndex(g); return i < 3 ? SUBJECTS.pre : i < 8 ? SUBJECTS.primary : i < 11 ? SUBJECTS.middle : i < 13 ? SUBJECTS.secondary : SUBJECTS.senior; };

  V.seedCore = function seedCore() {
    const r = V.seeded(20261207);
    const today = V.today;
    const schools = SCHOOLS.map((s) => Object.assign({}, s, { grades: s.grades.slice(), areas: s.areas.slice() }));
    V.db.set('schools', schools);

    /* ------------------------------------------------------------- staff */
    const staff = [];
    const person = (g) => `${r.pick(g === 'F' ? N.women : N.men)} ${r.pick(N.surnames)}`;
    const title = (g, name, dr) => `${dr ? 'Dr.' : g === 'F' ? r.pick(['Ms.', 'Mrs.', 'Mrs.']) : 'Mr.'} ${name}`;
    const teachSubjects = ['English', 'Hindi', 'Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'Social Science', 'History', 'Geography', 'Economics', 'Accountancy', 'Business Studies', 'Computer Science', 'Sanskrit', 'Political Science', 'Psychology', 'Art', 'Music', 'Physical Education', 'EVS', 'French'];
    const verif = () => r.weighted([['Verified', 86], ['Pending', 9], ['Expired', 5]]);
    const mkStaff = (s, o) => {
      const g = o.gender || r.weighted([['F', o.fRatio ?? 0.62], ['M', 1 - (o.fRatio ?? 0.62)]]);
      const nm = o.name || title(g, person(g), o.dr);
      const seq = staff.filter((x) => x.schoolId === s.id).length + 1;
      const joined = V.iso(new Date(today.getFullYear() - r.int(o.minYrs ?? 0, o.maxYrs ?? 18), r.int(0, 11), r.int(1, 28)));
      const mul = s.id === 'lko' || s.id === 'ddn' ? 0.82 : s.id === 'ggn' ? 1.06 : 1;
      const rec = {
        id: `sf-${s.id}-${String(seq).padStart(3, '0')}`, schoolId: s.id, empId: `${s.code}-${o.type === 'Teaching' ? 'T' : 'S'}-${1000 + seq}`,
        name: nm, gender: g, type: o.type, role: o.role, dept: o.dept || o.subject || o.role, subject: o.subject || null,
        classTeacherOf: null, phone: '9' + r.digits(9), email: nm.replace(/^(Dr|Mr|Mrs|Ms|Col)\.?\s+(\(Retd\.\)\s+)?/i, '').toLowerCase().replace(/[^a-z]+/g, '.') + '@aranya.example.com',
        joined, qualification: o.qual || '—', salary: Math.round((o.salary ? r.int(o.salary[0], o.salary[1]) : 30000) * mul / 100) * 100,
        today: r.weighted([['P', 92], ['Leave', 5], ['A', 1.5], ['OD', 1.5]]), leave: { cl: r.int(1, 8), el: r.int(4, 22), sl: r.int(2, 10) },
        cpd: o.type === 'Teaching' ? r.int(8, 52) : 0, verification: verif(), rating: +(r.float(3.4, 4.9)).toFixed(1), agency: o.agency || null,
      };
      staff.push(rec);
      return rec;
    };
    schools.forEach((s) => {
      mkStaff(s, { type: 'Teaching', role: 'Principal', name: s.principal, gender: /Ms\.|Mrs\./.test(s.principal) || s.principal.startsWith('Dr. Sunita') ? 'F' : 'M', dept: 'Leadership', salary: [210000, 240000], qual: 'Ph.D., M.Ed.', minYrs: 6, maxYrs: 20 });
      mkStaff(s, { type: 'Teaching', role: 'Vice Principal', dept: 'Leadership', salary: [140000, 165000], qual: 'M.A., M.Ed.', minYrs: 5 });
      const studentsEst = s.grades.length * s.sections * ((s.size[0] + s.size[1]) / 2);
      const nTeachers = Math.round(studentsEst / 17);
      for (let i = 0; i < nTeachers; i++) {
        const lvl = r.weighted(s.grades.length > 8 ? [['PRT', 32], ['TGT', 40], ['PGT', 22], ['NTT', 6]] : [['PRT', 70], ['NTT', 30]]);
        const subj = lvl === 'NTT' ? 'Pre-primary' : lvl === 'PRT' ? r.pick(['English', 'Hindi', 'Mathematics', 'EVS', 'Computer Science', 'Art', 'Music', 'Physical Education']) : r.pick(teachSubjects);
        mkStaff(s, { type: 'Teaching', role: lvl, subject: subj, dept: subj, salary: { NTT: [36000, 48000], PRT: [42000, 62000], TGT: [55000, 82000], PGT: [72000, 112000] }[lvl], qual: { NTT: 'NTT, B.A.', PRT: 'B.Ed., B.A.', TGT: 'B.Ed., M.A.', PGT: 'M.Sc., B.Ed.' }[lvl], dr: lvl === 'PGT' && r.chance(0.08) });
      }
      ['Primary', 'Middle', 'Senior'].slice(0, s.grades.length > 8 ? 3 : 1).forEach((w) => mkStaff(s, { type: 'Teaching', role: 'Coordinator', dept: `${w} wing`, salary: [95000, 128000], qual: 'M.A., M.Ed.', minYrs: 6 }));
      const support = [
        ['Accountant', 2, [42000, 65000], 'B.Com, CA-Inter', 'Accounts', 0.4], ['Admin Officer', 3, [30000, 42000], 'B.A.', 'Front office', 0.6], ['Counsellor', s.id === 'lko' ? 1 : 2, [52000, 72000], 'M.A. Psychology', 'Wellbeing', 0.85],
        ['Nurse', s.boarding ? 3 : 1, [30000, 40000], 'GNM', 'Infirmary', 0.95], ['Librarian', 1, [35000, 48000], 'M.Lib.', 'Library', 0.6], ['Lab Assistant', s.grades.length > 8 ? 3 : 1, [22000, 30000], 'B.Sc.', 'Labs', 0.4],
        ['IT Administrator', 1, [45000, 60000], 'B.Tech', 'IT', 0.15], ['Special Educator', 1, [45000, 58000], 'B.Ed. (Special Ed.)', 'Inclusion', 0.9], ['Estate Manager', 1, [50000, 65000], 'Dip. Civil', 'Estate', 0.05],
        ['Electrician', 2, [20000, 26000], 'ITI', 'Estate', 0], ['Housekeeping', Math.round(studentsEst / 90), [13500, 16500], '—', 'Housekeeping', 0.55], ['Security Guard', s.boarding ? 10 : 7, [16500, 20500], 'Ex-servicemen / agency', 'Security', 0.12],
        ['Driver', s.buses, [22000, 28500], 'HMV licence', 'Transport', 0], ['Bus Attendant', s.buses, [14500, 17500], '—', 'Transport', 1],
      ];
      if (s.boarding) support.push(['Warden', 6, [38000, 52000], 'B.A., Dip. Child Care', 'Hostel', 0.5], ['Mess Staff', 8, [15000, 21000], 'Dip. Catering', 'Mess', 0.3]);
      support.forEach(([role, n, sal, qual, dept, fr]) => { for (let i = 0; i < n; i++) mkStaff(s, { type: 'Non-teaching', role, dept, salary: sal, qual, fRatio: fr, agency: role === 'Security Guard' ? 'Sentinel Facility Services' : role === 'Housekeeping' ? 'CleanCampus Pvt Ltd' : null }); });
    });

    /* -------------------------------------------------- transport routes */
    const routes = [];
    schools.forEach((s) => {
      const drivers = staff.filter((x) => x.schoolId === s.id && x.role === 'Driver');
      const atts = staff.filter((x) => x.schoolId === s.id && x.role === 'Bus Attendant');
      for (let i = 0; i < s.buses; i++) {
        const stops = r.sample(s.areas, r.int(5, 7));
        let t = 6 * 60 + 35 + r.int(0, 20);
        const stopObjs = stops.map((nm) => { const o = { name: nm, time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }; t += r.int(6, 11); return o; });
        const exp = (lo, hi) => V.iso(V.addDays(today, r.int(lo, hi)));
        routes.push({
          id: `${s.id}-r${i + 1}`, schoolId: s.id, no: i + 1, name: `Route ${i + 1} · ${stops[0]} – ${stops[stops.length - 1]}`,
          reg: `${s.reg} ${r.int(1000, 9899)}`, ...((_, cap) => ({ model: cap >= 48 ? 'Full-size school bus' : cap >= 35 ? 'Mid-size school bus' : 'Minibus', capacity: cap }))(r.pick([0, 1, 2, 3]), r.pick([52, 41, 50, 26])),
          driverId: drivers[i] && drivers[i].id, attendantId: atts[i] && atts[i].id, stops: stopObjs, arrive: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`,
          gps: true, cctv: r.chance(0.9), panic: true, speedLimit: 40, lastSpeed: r.int(0, 38), kmpl: +(r.float(4.8, 7.2)).toFixed(1),
          status: r.weighted([['On time', 80], ['Delayed', 14], ['Breakdown', 1]]), delayMin: 0, students: 0,
          fitness: exp(-6, 300), permit: exp(20, 340), insurance: exp(-3, 280), puc: exp(-10, 120), lastService: V.iso(V.addDays(today, -r.int(5, 95))),
        });
        const rt = routes[routes.length - 1]; if (rt.status === 'Delayed') rt.delayMin = r.int(6, 22);
      }
    });
    V.db.set('routes', routes);

    /* ---------------------------------------------------------- students */
    const students = [];
    const classTeachers = {};
    schools.forEach((s) => {
      const teachers = staff.filter((x) => x.schoolId === s.id && ['PRT', 'TGT', 'PGT', 'NTT'].includes(x.role));
      let tIdx = 0, seq = 0;
      const sRoutes = routes.filter((x) => x.schoolId === s.id);
      s.grades.forEach((g) => {
        const gi = V.gradeIndex(g);
        for (let si = 0; si < s.sections; si++) {
          const sec = 'ABCDE'[si];
          const ct = teachers[tIdx++ % teachers.length];
          ct.classTeacherOf = V.fmt.cls(g, sec);
          classTeachers[`${s.id}|${g}|${sec}`] = ct.id;
          const n = r.int(s.size[0], s.size[1]);
          const kids = [];
          for (let k = 0; k < n; k++) {
            const gender = r.chance(0.52) ? 'M' : 'F';
            const sur = r.pick(N.surnames);
            kids.push({ gender, first: r.pick(gender === 'M' ? N.boys : N.girls), sur });
          }
          kids.sort((a, b) => (a.first + a.sur).localeCompare(b.first + b.sur));
          kids.forEach((kd, k) => {
            seq++;
            const age = gi + 3; // Nursery ≈ 3
            const dob = new Date(today.getFullYear() - age - (today.getMonth() < 3 ? 1 : 0), r.int(0, 11), r.int(1, 28));
            const boarder = !!s.boarding && gi >= V.gradeIndex('4') && r.chance(0.62);
            const usesBus = !boarder && r.chance(0.58);
            const route = usesBus ? r.pick(sRoutes) : null;
            const area = route ? r.pick(route.stops).name : r.pick(s.areas);
            const rte = !boarder && gi <= V.gradeIndex('8') && r.chance(0.07);
            const staffWard = !rte && r.chance(0.025);
            const sibling = !rte && !staffWard && r.chance(0.09);
            const category = rte ? 'EWS' : r.weighted([['General', 62], ['OBC', 24], ['SC', 9], ['ST', 3], ['EWS', 2]]);
            // academic signals
            const ability = V.clamp(r.gauss(74, 12), 32, 99);
            const att = +V.clamp(r.gauss(91.5, 5), 62, 100).toFixed(1);
            const trend = Math.round(r.gauss(0, 5));
            // fees
            let annual = Math.round(BASE_FEE[V.gradeBand(g)] * s.feeMul / 500) * 500;
            if (route) annual += Math.round((34000 + r.int(0, 14) * 1000) * (s.feeMul > 0.8 ? 1 : 0.7));
            if (boarder) annual += 320000;
            const concession = rte ? 'RTE (100%)' : staffWard ? 'Staff ward (50%)' : sibling ? 'Sibling (10%)' : null;
            const net = rte ? 0 : Math.round(annual * (staffWard ? 0.5 : sibling ? 0.9 : 1));
            const quarters = rte ? 4 : r.weighted([[4, 9], [3, 72], [2, 15], [1, 4]]);
            const paid = Math.round((net * quarters) / 4);
            const due = Math.max(0, Math.round((net * 3) / 4) - paid); // due as of Q3
            const overdueDays = due > 0 ? Math.max(1, V.daysBetween(new Date(today.getFullYear(), quarters <= 1 ? 6 : 9, 15), today)) : 0;
            const lastPaid = paid ? V.iso(V.addDays(today, -r.int(quarters >= 3 ? 20 : 60, quarters >= 3 ? 75 : 160))) : null;
            const risk = Math.round(V.clamp((93 - att) * 3.2 + Math.max(0, 62 - ability) * 1.4 + Math.max(0, -trend) * 2.2 + (overdueDays > 60 ? 8 : 0) + r.int(0, 12), 1, 98));
            const today_ = boarder ? r.weighted([['P', 97], ['A', 3]]) : r.weighted([['P', att - 2], ['A', 100 - att + 1], ['L', 3]]);
            const fatherFirst = r.pick(N.men), motherFirst = r.pick(N.women);
            students.push({
              id: `st-${s.id}-${String(seq).padStart(4, '0')}`, schoolId: s.id, admNo: `${s.code}/${today.getFullYear() - r.int(0, Math.min(gi, 9))}/${String(seq).padStart(4, '0')}`,
              name: `${kd.first} ${kd.sur}`, first: kd.first, gender: kd.gender, dob: V.iso(dob), grade: g, section: sec, roll: k + 1,
              stream: gi >= 13 ? ((p) => (sec === 'B' ? 'Commerce' : sec === 'C' ? 'Humanities' : /^Science/.test(p) ? p : 'Science (PCM)'))(r.pick(V.STREAMS)) : null, house: V.HOUSES[(seq + si) % 4],
              father: `${fatherFirst} ${kd.sur}`, mother: `${motherFirst} ${kd.sur}`, phone: r.pick(['98', '99', '97', '96', '88', '87', '70', '81']) + r.digits(8),
              email: `${fatherFirst.toLowerCase()}.${kd.sur.toLowerCase().replace(/[^a-z]/g, '')}${r.int(1, 99)}@example.com`,
              address: `${r.int(1, 480)}, ${area}, ${s.city}`, area, route: route ? route.id : null, stop: route ? area : null, boarder,
              blood: r.weighted([['B+', 32], ['O+', 30], ['A+', 21], ['AB+', 8], ['O-', 3], ['B-', 3], ['A-', 2], ['AB-', 1]]),
              allergies: r.weighted([['', 86], ['Peanuts', 4], ['Dust', 4], ['Lactose', 3], ['Penicillin', 1.5], ['Asthma', 1.5]]),
              category, rte, aadhaar: 'XXXX XXXX ' + r.digits(4), apaar: gi >= 3 && r.chance(gi >= 11 ? 0.94 : 0.8) ? r.digits(12) : '', pen: r.digits(11),
              consent: r.chance(0.86), admitted: V.iso(new Date(today.getFullYear() - r.int(0, Math.min(gi, 9)), 3, r.int(1, 15))), status: 'Active',
              att, score: Math.round(ability), trend, risk, today: today_, inTime: today_ === 'L' ? `08:${String(r.int(5, 35)).padStart(2, '0')}` : today_ === 'P' ? `07:${r.int(30, 55)}` : null,
              fee: { annual: net, paid, due, overdueDays, concession, lastPaid },
            });
          });
        }
      });
    });
    routes.forEach((rt) => { rt.students = students.filter((st) => st.route === rt.id).length; });
    V.db.set('students', students);
    V.db.set('staff', staff);
    V.kvSet('classTeachers', classTeachers);

    /* ------------------------------------------------- fee ledger & trend */
    const modes = [['UPI', 46], ['Net banking', 22], ['Card', 12], ['Cheque', 8], ['Cash', 5], ['Auto-debit', 7]];
    const payments = [];
    schools.forEach((s) => {
      const ss = students.filter((x) => x.schoolId === s.id && x.fee.lastPaid);
      ss.forEach((st) => {
        if (V.daysBetween(st.fee.lastPaid, today) > 70) return;
        const mode = r.weighted(modes);
        const at = V.parseISO(st.fee.lastPaid); at.setHours(r.int(8, 20), r.int(0, 59));
        payments.push({ id: `pay-${st.id}`, schoolId: s.id, studentId: st.id, name: st.name, cls: V.fmt.cls(st.grade, st.section), amount: Math.round(st.fee.annual / 4), mode, at: at.getTime(), head: 'Q3 instalment (Oct–Dec)', receipt: `${s.code}/R/${String(today.getFullYear()).slice(2)}/${r.int(10000, 99999)}`, channel: ['UPI', 'Net banking', 'Card', 'Auto-debit'].includes(mode) ? 'Online' : 'Counter' });
      });
      // a few payments today for liveliness
      r.sample(students.filter((x) => x.schoolId === s.id && x.fee.due > 0), 3).forEach((st, i) => {
        const at = V.at(8 + i * 2, r.int(0, 59));
        const amt = Math.round(st.fee.annual / 4);
        st.fee.paid += amt; st.fee.due = Math.max(0, st.fee.due - amt); if (!st.fee.due) st.fee.overdueDays = 0; st.fee.lastPaid = V.iso(today);
        payments.push({ id: `pay-t-${st.id}`, schoolId: s.id, studentId: st.id, name: st.name, cls: V.fmt.cls(st.grade, st.section), amount: amt, mode: 'UPI', at, head: 'Q3 instalment (Oct–Dec)', receipt: `${s.code}/R/${String(today.getFullYear()).slice(2)}/${r.int(10000, 99999)}`, channel: 'Online' });
      });
    });
    payments.sort((a, b) => b.at - a.at);
    V.db.set('payments', payments);

    // monthly collections for the session (Apr → current month)
    const feeMonthly = {};
    const months = [];
    for (let d = new Date(V.sessionStart); d <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(new Date(d));
    schools.forEach((s) => {
      const annual = V.sum(students.filter((x) => x.schoolId === s.id), (x) => x.fee.annual);
      feeMonthly[s.id] = months.map((m) => {
        const q = [3, 6, 9, 0].includes(m.getMonth());
        const expected = q ? annual / 4 : 0;
        const isCur = m.getMonth() === today.getMonth() && m.getFullYear() === today.getFullYear();
        const collected = isCur ? annual * 0.012 * (today.getDate() / 30) + annual * 0.006 : q ? annual / 4 * r.float(0.84, 0.9) : annual * r.float(0.022, 0.045);
        return { m: V.MONTHS[m.getMonth()], expected: Math.round(expected), collected: Math.round(collected) };
      });
      const ledger = V.sum(students.filter((x) => x.schoolId === s.id), (x) => x.fee.paid); const got = V.sum(feeMonthly[s.id], (x) => x.collected);
      if (got > 0 && ledger > 0) feeMonthly[s.id].forEach((x) => { x.collected = Math.round(x.collected * (ledger / got)); });
    });
    V.kvSet('feeMonthly', feeMonthly);

    /* ------------------------------------------------ attendance trends */
    const attTrend = {};
    schools.forEach((s) => {
      const pts = []; let d = V.today, n = 0;
      while (pts.length < 30 && n < 60) { if (d.getDay() !== 0) pts.unshift({ d: V.iso(d), v: +(V.clamp(r.gauss(s.boarding ? 96 : 91.5, 1.6) - (d.getDay() === 6 ? 2.5 : 0), 80, 99.5)).toFixed(1) }); d = V.addDays(d, -1); n++; }
      const ss = students.filter((x) => x.schoolId === s.id);
      pts[pts.length - 1].v = +((ss.filter((x) => x.today !== 'A').length / ss.length) * 100).toFixed(1);
      attTrend[s.id] = pts;
    });
    V.kvSet('attTrend', attTrend);

    /* --------------------------------------------------------- approvals */
    const approvals = [];
    schools.forEach((s) => {
      const st = staff.filter((x) => x.schoolId === s.id);
      const ss = students.filter((x) => x.schoolId === s.id);
      const add = (o) => approvals.push(Object.assign({ id: `apv-${s.id}-${approvals.length + 1}`, schoolId: s.id, status: 'Pending', at: V.nowAt().getTime() - r.int(1, 40) * 3600e3 }, o));
      r.sample(st.filter((x) => x.type === 'Teaching'), 3).forEach((t) => { const from = V.addDays(today, r.int(1, 9)); const days = r.int(1, 3); const lt = r.pick(['Casual', 'Earned', 'Medical']); const why = r.pick({ Casual: ['Family function', 'Personal work', 'Bank & property work', 'Sibling wedding', 'Child’s PTM'], Earned: ['Family trip', 'Sibling wedding', 'Moving house', 'Family function', 'Hometown visit'], Medical: ['Fever', 'Medical appointment', 'Dental procedure', 'Viral infection', 'Post-surgery rest'] }[lt]); add({ type: 'Leave', module: 'hr', ltype: lt, title: `${t.name} · ${lt} leave`, detail: `${V.fmt.date(from, 'short')} → ${V.fmt.date(V.addDays(from, days - 1), 'short')} (${days} day${days > 1 ? 's' : ''}) · ${why}`, by: t.name, ref: t.id, days }); });
      add({ type: 'Purchase order', module: 'inventory', title: r.pick(['Chemistry lab consumables', 'Smart-board replacement (2 units)', 'Sports kit — football & athletics', 'Library — 140 new titles', 'CCTV hard disks (4 TB × 6)', 'Diesel genset AMC renewal']), detail: `Vendor: ${r.pick(['Scientific Traders', 'EduTech Solutions', 'Sportsline India', 'BookWorld Distributors', 'SecureVision Systems', 'PowerGen Services'])} · 3 quotes compared`, amount: r.int(26, 240) * 1000, by: 'Estate / Purchase', ref: null });
      r.sample(ss.filter((x) => x.fee.due > 0), 1).forEach((x) => add({ type: 'Fee concession', module: 'fees', title: `${x.name} · ${V.fmt.cls(x.grade, x.section)} · 25% hardship concession`, detail: `Father’s job loss (letter attached). Outstanding ${V.fmt.inr(x.fee.due)}.`, amount: Math.round(x.fee.annual * 0.25), by: 'Accounts desk', ref: x.id }));
      r.sample(ss, 1).forEach((x) => add({ type: 'TC request', module: 'students', title: `${x.name} · ${V.fmt.cls(x.grade, x.section)} · Transfer certificate`, detail: 'Family relocating to Bengaluru. No dues pending in library & labs.', by: x.father, ref: x.id }));
      add({ type: 'Expense claim', module: 'accounts', title: `${r.pick(st).name} · ${r.pick(['Inter-school MUN travel', 'Science olympiad registration', 'Field trip — museum tickets'])}`, detail: 'Bills uploaded · within budget head', amount: r.int(3, 28) * 1000, by: 'Coordinator', ref: null });
      if (s.boarding) {
        r.sample(ss.filter((x) => x.boarder), 3).forEach((x) => add({ type: 'Hostel outpass', module: 'hostel', title: `${x.name} · ${V.fmt.cls(x.grade, x.section)} · Weekend outpass`, detail: `With ${x.father} (father) · ${V.fmt.date(V.addDays(today, 5), 'short')} 10:00 → ${V.fmt.date(V.addDays(today, 6), 'short')} 18:00 · parent OTP verified`, by: x.father, ref: x.id }));
      }
    });
    V.db.set('approvals', approvals);

    /* ------------------------------------------------------------ events */
    const events = [];
    const ev = (s, dOff, time, title, type, venue) => events.push({ id: `ev-${events.length + 1}`, schoolId: s ? s.id : null, date: V.iso(V.addDays(today, dOff)), time, title, type, venue });
    schools.forEach((s) => {
      const senior = s.grades.includes('12');
      ev(s, 0, '08:00', 'Morning assembly — Road Safety Week', 'Event', 'Main ground');
      ev(s, 0, '11:30', 'Academic council meeting', 'Meeting', 'Conference room');
      if (senior) ev(s, 0, '09:00', 'Pre-board I — Physics (XII), Mathematics (X)', 'Exam', 'Exam hall');
      ev(s, 1, '14:30', 'Inter-house debate finals', 'Event', 'Auditorium');
      ev(s, 2, '09:00', 'Parent–Teacher Meeting (Classes ' + (senior ? '6–8' : '1–3') + ')', 'PTM', 'Classrooms');
      ev(s, 4, '10:00', 'Fire & earthquake evacuation drill', 'Safety', 'All blocks');
      ev(s, 6, '17:00', 'Annual Day rehearsal', 'Event', 'Auditorium');
      if (senior) ev(s, 9, '09:00', 'Pre-board I — Chemistry (XII), Science (X)', 'Exam', 'Exam hall');
      ev(s, 12, '09:30', 'Science & innovation exhibition', 'Event', 'Atrium');
      ev(s, 19, '—', 'Winter break begins', 'Holiday', '—');
      if (senior) ev(s, 33, '09:00', 'CBSE practical exams begin (XII)', 'Exam', 'Labs');
    });
    ev(null, 3, '16:00', 'Group principals’ review (virtual)', 'Meeting', 'Video call');
    ev(null, 9, '10:00', 'Board of governors — budget review', 'Meeting', 'Head office, New Delhi');
    V.db.set('events', events);

    /* --------------------------------------------------- notifications */
    const N0 = V.nowAt().getTime();
    V.db.set('notifications', [
      { id: 'n1', at: N0 - 6 * 60e3, title: 'Route 4 bus running 14 min late', text: 'Traffic near Dwarka Mor. AI suggested an alternate via Sector 12; parents notified.', tone: 'warn', icon: 'bus', schoolId: 'dwk', href: 'transport', read: false },
      { id: 'n2', at: N0 - 22 * 60e3, title: '₹4.6 L collected online this morning', text: '31 payments via UPI & net banking reconciled automatically.', tone: 'good', icon: 'rupee', href: 'fees', read: false },
      { id: 'n3', at: N0 - 55 * 60e3, title: 'Unrecognised visitor flagged at Gate 2', text: 'Face not in visitor log — guard verified and issued a pass.', tone: 'bad', icon: 'shield', schoolId: 'ggn', href: 'security', read: false },
      { id: 'n4', at: N0 - 2 * 3600e3, title: '7 students crossed the chronic-absence threshold', text: 'Counsellors assigned automatically. Review in Wellbeing.', tone: 'warn', icon: 'heart', href: 'wellbeing', read: true },
      { id: 'n5', at: N0 - 5 * 3600e3, title: 'Fire NOC renewal due in 21 days', text: 'Noida campus — document checklist prepared by AI.', tone: 'info', icon: 'scale', schoolId: 'nda', href: 'compliance', read: true },
    ]);
    V.db.set('audit', [
      { id: 'a1', at: N0 - 12 * 60e3, text: 'Auto-sent absence SMS to 41 parents (8:45 am rule)', module: 'automations', user: 'Vidyora AI', role: 'Automation', schoolId: null },
      { id: 'a2', at: N0 - 40 * 60e3, text: 'Approved leave for Mrs. Rekha Saxena (1 day)', module: 'hr', user: 'Dr. Sunita Rao', role: 'Principal', schoolId: 'dwk' },
      { id: 'a3', at: N0 - 95 * 60e3, text: 'Generated substitution plan — 6 periods covered', module: 'timetable', user: 'Vidyora AI', role: 'Automation', schoolId: 'dwk' },
      { id: 'a4', at: N0 - 3 * 3600e3, text: 'Exported UDISE+ enrolment data (Section 4)', module: 'compliance', user: 'Mr. Vikas Jain', role: 'Accounts Head', schoolId: null },
    ]);
  };

  /* ---------------------------------------------- shared derived helpers */
  /** Sections of a school as [{grade, section, label, students}] */
  V.sectionsOf = (schoolId) => {
    const s = V.schoolOf(schoolId); if (!s) return [];
    const out = [];
    s.grades.forEach((g) => { for (let i = 0; i < s.sections; i++) out.push({ grade: g, section: 'ABCDE'[i], label: V.fmt.cls(g, 'ABCDE'[i]) }); });
    return out;
  };
  let sIdx = null, sIdxSrc = null, sIdxLen = -1;
  if (V.on) V.on('db:students', () => { sIdx = null; });
  V.studentsOf = (schoolId, grade, section) => {
    const all = V.db.all('students');
    if (!sIdx || sIdxSrc !== all || sIdxLen !== all.length) {
      sIdx = new Map(); sIdxSrc = all; sIdxLen = all.length;
      all.forEach((x) => { if (x.status !== 'Active') return; [x.schoolId, `${x.schoolId}|${x.grade}`, `${x.schoolId}|${x.grade}|${x.section}`].forEach((k) => { let l = sIdx.get(k); if (!l) sIdx.set(k, (l = [])); l.push(x); }); });
    }
    const key = grade == null ? schoolId : section == null ? `${schoolId}|${grade}` : `${schoolId}|${grade}|${section}`;
    if (grade == null && section != null) return (sIdx.get(schoolId) || []).filter((x) => x.section === section && x.status === 'Active');
    return (sIdx.get(key) || []).filter((x) => x.status === 'Active');
  };
  V.classTeacher = (schoolId, grade, section) => V.db.get('staff', (V.kv('classTeachers', {}) || {})[`${schoolId}|${grade}|${section}`]);
  V.attSummary = (list) => { const p = list.filter((x) => x.today === 'P').length, l = list.filter((x) => x.today === 'L').length, a = list.filter((x) => x.today === 'A').length; return { p, l, a, total: list.length, rate: list.length ? (p + l) / list.length : 0 }; };
  V.feeSummary = (list) => ({ annual: V.sum(list, (x) => x.fee.annual), paid: V.sum(list, (x) => x.fee.paid), due: V.sum(list, (x) => x.fee.due), defaulters: list.filter((x) => x.fee.due > 0).length, overdue60: list.filter((x) => x.fee.overdueDays > 60).length });
  V.riskTone = (risk) => (risk >= 60 ? 'bad' : risk >= 35 ? 'warn' : 'good');
  V.riskLabel = (risk) => (risk >= 60 ? 'High' : risk >= 35 ? 'Watch' : 'Low');
})();

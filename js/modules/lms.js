/* Teaching & learning (LMS) — syllabus coverage vs plan, AI lesson plans (5E, NCERT-aligned), homework with
   AI checking + AI-text/plagiarism scan, live classes & recordings, content library + AI worksheet maker, AI doubt tutor.
   Large grids (coverage, class homework, per-student submissions) are derived on the fly from seeded hashes;
   only edits/overrides persist (kv lmsCov, lmsHwOv) plus small collections.
   Shared helper: V.homeworkFor(student|id) → [{id, subject, title, due, status, type, maxMarks, score}] */
(function () {
  'use strict';
  const V = window.V;
  const M = 'lms';

  /* ------------------------------------------------------------ syllabus */
  const CH = {
    'Numeracy|pre': ['Numbers 1–10', 'Numbers 11–20', 'Shapes and Colours', 'Big and Small', 'Sorting and Matching', 'Patterns', 'Counting Objects'],
    'English|pre': ['Phonics — Letter Sounds a–m', 'Phonics — Letter Sounds n–z', 'Rhymes and Songs', 'Sight Words', 'Picture Reading', 'Show and Tell'],
    'Hindi|pre': ['स्वर — अ से अः', 'व्यंजन — क से ज्ञ', 'बाल कविताएँ', 'चित्र पठन', 'मात्राएँ — आ, इ, ई'],
    'EVS|pre': ['My Body', 'My Family', 'Fruits and Vegetables', 'Animals Around Us', 'Seasons', 'Good Habits', 'Community Helpers'],
    'Mathematics|1': ['Numbers 1–20', 'Shapes Around Us', 'Addition up to 20', 'Subtraction up to 20', 'Numbers up to 100', 'Long and Short', 'Heavy and Light', 'Days and Time', 'Money', 'Patterns', 'Data Handling'],
    'Mathematics|2': ['Numbers up to 999', 'Addition with Carrying', 'Subtraction with Borrowing', 'Shapes and Lines', 'Measuring Length', 'Weight and Capacity', 'Multiplication Tables', 'Time and Calendar', 'Money', 'Patterns', 'Data Handling'],
    'Mathematics|3': ['Numbers up to 9999', 'Addition and Subtraction', 'Multiplication', 'Division', 'Fractions — Halves and Quarters', 'Shapes and Designs', 'Measurement', 'Time', 'Money', 'Patterns', 'Data Handling'],
    'Mathematics|4': ['Large Numbers', 'Multiplication and Division', 'Factors and Multiples', 'Fractions', 'Decimals', 'Angles', 'Perimeter and Area', 'Measurement', 'Time', 'Money', 'Data Handling', 'Patterns and Symmetry'],
    'Mathematics|5': ['Numbers up to Crores', 'Operations on Large Numbers', 'Factors, Multiples, HCF and LCM', 'Fractions', 'Decimals', 'Percentage', 'Angles and Triangles', 'Perimeter, Area and Volume', 'Time and Temperature', 'Data Handling', 'Symmetry and Patterns'],
    'English|prim': ['Picture Stories', 'Phonics and Spelling Patterns', 'Naming Words', 'Action Words', 'Describing Words', 'Poem Recitation', 'Story Writing', 'Sentence Making', 'Listening Comprehension', 'Letter Writing'],
    'Hindi|prim': ['वर्णमाला और मात्राएँ', 'कविता — बारिश', 'संज्ञा', 'सर्वनाम', 'क्रिया', 'विशेषण', 'कहानी लेखन', 'पत्र लेखन', 'अपठित गद्यांश', 'मुहावरे'],
    'EVS|prim': ['My Family and Me', 'Food We Eat', 'Water — Our Lifeline', 'Plants Around Us', 'Animals and Their Homes', 'Our Body and Health', 'Houses and Shelter', 'Travel and Transport', 'Our Neighbourhood', 'Weather and Seasons', 'Saving the Environment'],
    'Computer|prim': ['Parts of a Computer', 'Mouse and Keyboard Skills', 'Drawing with a Paint App', 'Typing Practice', 'Block-based Coding', 'Internet Safety', 'Word Processing Basics', 'Coding Puzzles'],
    'Mathematics|6': ['Patterns in Mathematics', 'Lines and Angles', 'Number Play', 'Data Handling and Presentation', 'Prime Time', 'Perimeter and Area', 'Fractions', 'Playing with Constructions', 'Symmetry', 'The Other Side of Zero'],
    'Mathematics|7': ['Integers', 'Fractions and Decimals', 'Data Handling', 'Simple Equations', 'Lines and Angles', 'The Triangle and its Properties', 'Comparing Quantities', 'Rational Numbers', 'Perimeter and Area', 'Algebraic Expressions', 'Exponents and Powers', 'Symmetry', 'Visualising Solid Shapes'],
    'Mathematics|8': ['Rational Numbers', 'Linear Equations in One Variable', 'Understanding Quadrilaterals', 'Data Handling', 'Squares and Square Roots', 'Cubes and Cube Roots', 'Comparing Quantities', 'Algebraic Expressions and Identities', 'Mensuration', 'Exponents and Powers', 'Direct and Inverse Proportions', 'Factorisation', 'Introduction to Graphs'],
    'Science|6': ['The Wonderful World of Science', 'Diversity in the Living World', 'Mindful Eating: A Path to a Healthy Body', 'Exploring Magnets', 'Measurement of Length and Motion', 'Materials Around Us', 'Temperature and its Measurement', 'A Journey through States of Water', 'Methods of Separation in Everyday Life', 'Living Creatures: Exploring their Characteristics', 'Nature’s Treasures', 'Beyond Earth'],
    'Science|7': ['Nutrition in Plants', 'Nutrition in Animals', 'Heat', 'Acids, Bases and Salts', 'Physical and Chemical Changes', 'Respiration in Organisms', 'Transportation in Animals and Plants', 'Reproduction in Plants', 'Motion and Time', 'Electric Current and its Effects', 'Light', 'Forests: Our Lifeline', 'Wastewater Story'],
    'Science|8': ['Crop Production and Management', 'Microorganisms: Friend and Foe', 'Coal and Petroleum', 'Combustion and Flame', 'Conservation of Plants and Animals', 'Reproduction in Animals', 'Reaching the Age of Adolescence', 'Force and Pressure', 'Friction', 'Sound', 'Chemical Effects of Electric Current', 'Some Natural Phenomena', 'Light'],
    'Social Science|6': ['Locating Places on the Earth', 'Oceans and Continents', 'Landforms and Life', 'Timeline and Sources of History', 'India, That Is Bharat', 'The Beginnings of Indian Civilisation', 'India’s Cultural Roots', 'Unity in Diversity', 'Family and Community', 'Grassroots Democracy', 'The Value of Work', 'Economic Activities Around Us'],
    'Social Science|7': ['Tracing Changes Through a Thousand Years', 'New Kings and Kingdoms', 'The Delhi Sultans', 'The Mughal Empire', 'Environment', 'Inside Our Earth', 'Air', 'Water', 'On Equality', 'Role of the Government in Health', 'How the State Government Works', 'Markets Around Us'],
    'Social Science|8': ['How, When and Where', 'From Trade to Territory', 'Ruling the Countryside', 'Colonialism and the City', 'Resources', 'Land, Soil, Water and Natural Vegetation', 'Agriculture', 'Industries', 'The Indian Constitution', 'Understanding Secularism', 'Parliament and the Making of Laws', 'Judiciary'],
    'English|mid': ['Short Story — Reading for Meaning', 'Poetry Appreciation', 'Grammar — Tenses', 'Grammar — Active and Passive Voice', 'Reported Speech', 'Notice Writing', 'Formal Letter', 'Diary Entry', 'Debate Writing', 'Supplementary Reader'],
    'Hindi|mid': ['कविता — वह चिड़िया जो', 'कहानी — बचपन', 'व्याकरण — संधि', 'व्याकरण — समास', 'पत्र लेखन', 'निबंध लेखन', 'अनुच्छेद लेखन', 'मुहावरे और लोकोक्तियाँ', 'अपठित गद्यांश'],
    'Sanskrit|mid': ['शब्द परिचय', 'वर्ण विचार', 'धातु रूप — लट् लकार', 'संख्या', 'सुभाषितानि', 'कारक परिचय', 'अव्यय', 'अनुवाद'],
    'Computer|mid': ['Computer Systems and Memory', 'Spreadsheets — Formulas', 'Presentations', 'Block Coding — Loops', 'Introduction to Python', 'Internet and Cyber Safety', 'HTML Basics', 'AI — Data and Patterns'],
    'Mathematics|9': ['Number Systems', 'Polynomials', 'Coordinate Geometry', 'Linear Equations in Two Variables', 'Introduction to Euclid’s Geometry', 'Lines and Angles', 'Triangles', 'Quadrilaterals', 'Circles', 'Heron’s Formula', 'Surface Areas and Volumes', 'Statistics'],
    'Mathematics|10': ['Real Numbers', 'Polynomials', 'Pair of Linear Equations in Two Variables', 'Quadratic Equations', 'Arithmetic Progressions', 'Triangles', 'Coordinate Geometry', 'Introduction to Trigonometry', 'Some Applications of Trigonometry', 'Circles', 'Areas Related to Circles', 'Surface Areas and Volumes', 'Statistics', 'Probability'],
    'Science|9': ['Matter in Our Surroundings', 'Is Matter Around Us Pure?', 'Atoms and Molecules', 'Structure of the Atom', 'The Fundamental Unit of Life', 'Tissues', 'Motion', 'Force and Laws of Motion', 'Gravitation', 'Work and Energy', 'Sound', 'Improvement in Food Resources'],
    'Science|10': ['Chemical Reactions and Equations', 'Acids, Bases and Salts', 'Metals and Non-metals', 'Carbon and its Compounds', 'Life Processes', 'Control and Coordination', 'How do Organisms Reproduce?', 'Heredity', 'Light – Reflection and Refraction', 'The Human Eye and the Colourful World', 'Electricity', 'Magnetic Effects of Electric Current', 'Our Environment'],
    'Social Science|9': ['The French Revolution', 'Socialism in Europe and the Russian Revolution', 'Nazism and the Rise of Hitler', 'India — Size and Location', 'Physical Features of India', 'Drainage', 'Climate', 'What is Democracy?', 'Constitutional Design', 'Electoral Politics', 'The Story of Village Palampur', 'People as Resource', 'Poverty as a Challenge', 'Food Security in India'],
    'Social Science|10': ['The Rise of Nationalism in Europe', 'Nationalism in India', 'The Making of a Global World', 'Print Culture and the Modern World', 'Resources and Development', 'Water Resources', 'Agriculture', 'Minerals and Energy Resources', 'Manufacturing Industries', 'Power Sharing', 'Federalism', 'Political Parties', 'Development', 'Sectors of the Indian Economy', 'Money and Credit', 'Globalisation and the Indian Economy'],
    'English|9': ['The Fun They Had', 'The Sound of Music', 'The Little Girl', 'A Truly Beautiful Mind', 'The Snake and the Mirror', 'My Childhood', 'Reach for the Top', 'Kathmandu', 'If I Were You', 'Grammar and Writing Skills'],
    'English|10': ['A Letter to God', 'Nelson Mandela: Long Walk to Freedom', 'Two Stories about Flying', 'From the Diary of Anne Frank', 'Glimpses of India', 'Mijbil the Otter', 'Madam Rides the Bus', 'The Sermon at Benares', 'The Proposal', 'Grammar and Writing Skills'],
    'Hindi|9': ['दो बैलों की कथा', 'ल्हासा की ओर', 'उपभोक्तावाद की संस्कृति', 'साँवले सपनों की याद', 'प्रेमचंद के फटे जूते', 'मेरे बचपन के दिन', 'साखियाँ एवं सबद', 'व्याकरण — उपसर्ग-प्रत्यय', 'लेखन — पत्र एवं निबंध'],
    'Hindi|10': ['सूरदास के पद', 'राम-लक्ष्मण-परशुराम संवाद', 'नेताजी का चश्मा', 'बालगोबिन भगत', 'लखनवी अंदाज़', 'एक कहानी यह भी', 'नौबतखाने में इबादत', 'संस्कृति', 'व्याकरण — वाच्य एवं पद-परिचय', 'लेखन — पत्र एवं विज्ञापन'],
    'Information Technology|sec': ['Communication Skills', 'Self-Management Skills', 'ICT Skills', 'Entrepreneurial Skills', 'Green Skills', 'Digital Documentation (Advanced)', 'Electronic Spreadsheet (Advanced)', 'Database Management System', 'Web Applications and Security'],
    'English|11': ['The Portrait of a Lady', 'We’re Not Afraid to Die', 'Discovering Tut: the Saga Continues', 'The Ailing Planet', 'The Adventure', 'Silk Road', 'Snapshots — The Summer of the Beautiful White Horse', 'Writing — Notices and Posters', 'Writing — Speech and Debate'],
    'English|12': ['The Last Lesson', 'Lost Spring', 'Deep Water', 'The Rattrap', 'Indigo', 'Poets and Pancakes', 'The Interview', 'Going Places', 'Vistas — The Third Level', 'Writing — Formal Letters and Reports'],
    'Physics|11': ['Units and Measurements', 'Motion in a Straight Line', 'Motion in a Plane', 'Laws of Motion', 'Work, Energy and Power', 'System of Particles and Rotational Motion', 'Gravitation', 'Mechanical Properties of Solids', 'Mechanical Properties of Fluids', 'Thermal Properties of Matter', 'Thermodynamics', 'Kinetic Theory', 'Oscillations', 'Waves'],
    'Physics|12': ['Electric Charges and Fields', 'Electrostatic Potential and Capacitance', 'Current Electricity', 'Moving Charges and Magnetism', 'Magnetism and Matter', 'Electromagnetic Induction', 'Alternating Current', 'Electromagnetic Waves', 'Ray Optics and Optical Instruments', 'Wave Optics', 'Dual Nature of Radiation and Matter', 'Atoms', 'Nuclei', 'Semiconductor Electronics'],
    'Chemistry|11': ['Some Basic Concepts of Chemistry', 'Structure of Atom', 'Classification of Elements and Periodicity', 'Chemical Bonding and Molecular Structure', 'Thermodynamics', 'Equilibrium', 'Redox Reactions', 'Organic Chemistry: Basic Principles and Techniques', 'Hydrocarbons'],
    'Chemistry|12': ['Solutions', 'Electrochemistry', 'Chemical Kinetics', 'The d- and f-Block Elements', 'Coordination Compounds', 'Haloalkanes and Haloarenes', 'Alcohols, Phenols and Ethers', 'Aldehydes, Ketones and Carboxylic Acids', 'Amines', 'Biomolecules'],
    'Mathematics|11': ['Sets', 'Relations and Functions', 'Trigonometric Functions', 'Complex Numbers and Quadratic Equations', 'Linear Inequalities', 'Permutations and Combinations', 'Binomial Theorem', 'Sequences and Series', 'Straight Lines', 'Conic Sections', 'Introduction to Three Dimensional Geometry', 'Limits and Derivatives', 'Statistics', 'Probability'],
    'Mathematics|12': ['Relations and Functions', 'Inverse Trigonometric Functions', 'Matrices', 'Determinants', 'Continuity and Differentiability', 'Application of Derivatives', 'Integrals', 'Application of Integrals', 'Differential Equations', 'Vector Algebra', 'Three Dimensional Geometry', 'Linear Programming', 'Probability'],
    'Biology|11': ['The Living World', 'Biological Classification', 'Plant Kingdom', 'Animal Kingdom', 'Morphology of Flowering Plants', 'Anatomy of Flowering Plants', 'Structural Organisation in Animals', 'Cell: The Unit of Life', 'Biomolecules', 'Cell Cycle and Cell Division', 'Photosynthesis in Higher Plants', 'Respiration in Plants', 'Plant Growth and Development', 'Breathing and Exchange of Gases', 'Body Fluids and Circulation', 'Excretory Products and their Elimination', 'Locomotion and Movement', 'Neural Control and Coordination', 'Chemical Coordination and Integration'],
    'Biology|12': ['Sexual Reproduction in Flowering Plants', 'Human Reproduction', 'Reproductive Health', 'Principles of Inheritance and Variation', 'Molecular Basis of Inheritance', 'Evolution', 'Human Health and Disease', 'Microbes in Human Welfare', 'Biotechnology: Principles and Processes', 'Biotechnology and its Applications', 'Organisms and Populations', 'Ecosystem', 'Biodiversity and Conservation'],
    'Accountancy|11': ['Introduction to Accounting', 'Theory Base of Accounting', 'Recording of Transactions — I', 'Recording of Transactions — II', 'Bank Reconciliation Statement', 'Trial Balance and Rectification of Errors', 'Depreciation, Provisions and Reserves', 'Financial Statements — I', 'Financial Statements — II'],
    'Accountancy|12': ['Partnership: Basic Concepts', 'Admission of a Partner', 'Retirement and Death of a Partner', 'Dissolution of a Partnership Firm', 'Accounting for Share Capital', 'Issue and Redemption of Debentures', 'Financial Statements of a Company', 'Analysis of Financial Statements', 'Accounting Ratios', 'Cash Flow Statement'],
    'Business Studies|11': ['Nature and Purpose of Business', 'Forms of Business Organisation', 'Private, Public and Global Enterprises', 'Business Services', 'Emerging Modes of Business', 'Social Responsibility of Business', 'Sources of Business Finance', 'Small Business', 'Internal Trade', 'International Business'],
    'Business Studies|12': ['Nature and Significance of Management', 'Principles of Management', 'Business Environment', 'Planning', 'Organising', 'Staffing', 'Directing', 'Controlling', 'Financial Management', 'Financial Markets', 'Marketing', 'Consumer Protection'],
    'Economics|11': ['Introduction to Statistics', 'Collection of Data', 'Organisation of Data', 'Presentation of Data', 'Measures of Central Tendency', 'Correlation', 'Index Numbers', 'Introduction to Microeconomics', 'Theory of Consumer Behaviour', 'Production and Costs', 'Perfect Competition', 'Market Equilibrium'],
    'Economics|12': ['National Income Accounting', 'Money and Banking', 'Determination of Income and Employment', 'Government Budget and the Economy', 'Open Economy Macroeconomics', 'Indian Economy 1950–1990', 'Liberalisation, Privatisation and Globalisation', 'Human Capital Formation', 'Rural Development', 'Employment', 'Environment and Sustainable Development', 'Comparative Development Experiences'],
    'History|11': ['Writing and City Life', 'An Empire Across Three Continents', 'Nomadic Empires', 'The Three Orders', 'Changing Cultural Traditions', 'Displacing Indigenous Peoples', 'Paths to Modernisation'],
    'History|12': ['Bricks, Beads and Bones', 'Kings, Farmers and Towns', 'Kinship, Caste and Class', 'Thinkers, Beliefs and Buildings', 'Through the Eyes of Travellers', 'Bhakti–Sufi Traditions', 'An Imperial Capital: Vijayanagara', 'Peasants, Zamindars and the State', 'Colonialism and the Countryside', 'Rebels and the Raj', 'Mahatma Gandhi and the Nationalist Movement', 'Framing the Constitution'],
    'Political Science|11': ['Constitution: Why and How?', 'Rights in the Indian Constitution', 'Election and Representation', 'Executive', 'Legislature', 'Judiciary', 'Federalism', 'Local Governments', 'Political Theory: An Introduction', 'Freedom', 'Equality', 'Social Justice'],
    'Political Science|12': ['The End of Bipolarity', 'New Centres of Power', 'Contemporary South Asia', 'International Organisations', 'Security in the Contemporary World', 'Environment and Natural Resources', 'Globalisation', 'Challenges of Nation Building', 'Era of One-party Dominance', 'Politics of Planned Development', 'India’s External Relations', 'Recent Developments in Indian Politics'],
    'Psychology|11': ['What is Psychology?', 'Methods of Enquiry in Psychology', 'Human Development', 'Sensory, Attentional and Perceptual Processes', 'Learning', 'Human Memory', 'Thinking', 'Motivation and Emotion'],
    'Psychology|12': ['Variations in Psychological Attributes', 'Self and Personality', 'Meeting Life Challenges', 'Psychological Disorders', 'Therapeutic Approaches', 'Attitude and Social Cognition', 'Social Influence and Group Processes'],
    'Computer Science|11': ['Computer Systems and Organisation', 'Introduction to Problem Solving', 'Getting Started with Python', 'Flow of Control', 'Functions', 'Strings', 'Lists', 'Tuples and Dictionaries', 'Societal Impacts'],
    'Computer Science|12': ['Exception Handling in Python', 'File Handling in Python', 'Stack', 'Queue', 'Sorting', 'Searching', 'Understanding Data', 'Database Concepts', 'Structured Query Language (SQL)', 'Computer Networks', 'Data Communication', 'Security Aspects'],
  };
  const NON_ACAD = /^(Art|Music|Physical Education|Art & Craft|Music & Movement)$/;
  const bandKey = (g) => { const i = V.gradeIndex(g); return i < 3 ? 'pre' : i < 8 ? 'prim' : i < 11 ? 'mid' : i < 13 ? 'sec' : 'sen'; };
  const chaptersFor = (g, sub) => CH[`${sub}|${g}`] || CH[`${sub}|${bandKey(g)}`] || [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${sub} — Unit ${n}`);
  const acadSubjects = (g) => V.subjectsFor(g).filter((s) => !NON_ACAD.test(s));
  const family = (s) => (/Computer|Information/.test(s) ? 'cs' : /Math|Numeracy/.test(s) ? 'math' : /Science|Physics|Chemistry|Biology|EVS/.test(s) && !/Social|Political/.test(s) ? 'sci' : /English/.test(s) ? 'eng' : /Hindi|Sanskrit/.test(s) ? 'hin' : /Account|Business/.test(s) ? 'com' : /Social|History|Political|Geography|Economics|Psychology/.test(s) ? 'ss' : 'gen');
  const SUBJ_WORDS = [[/\b(maths?|mathematics|ganit)\b/, 'Mathematics'], [/\bsocial (science|studies)\b|\bsst\b/, 'Social Science'], [/\bcomputer science\b/, 'Computer Science'], [/\bphysics\b/, 'Physics'], [/\bchemistry\b/, 'Chemistry'], [/\bbiology\b|\bbio\b/, 'Biology'], [/\bscience\b|\bvigyan\b/, 'Science'], [/\benglish\b/, 'English'], [/\bhindi\b/, 'Hindi'], [/\bsanskrit\b/, 'Sanskrit'], [/\bhistory\b/, 'History'], [/\beconomics\b/, 'Economics'], [/\baccount(s|ancy)\b/, 'Accountancy'], [/\bbusiness studies\b/, 'Business Studies'], [/\bpolitical science\b/, 'Political Science'], [/\bpsychology\b/, 'Psychology'], [/\bevs\b|\benvironment(al)? studies\b/, 'EVS'], [/\b(computers?|it)\b/, 'Computer']];
  const subjectIn = (t, g) => { const hit = SUBJ_WORDS.find(([re]) => re.test(t)); if (!hit) return null; const subs = g ? acadSubjects(g) : null; let s = hit[1]; if (subs && !subs.includes(s)) { if (s === 'Computer') s = subs.find((x) => /Computer|Information/.test(x)) || s; if (s === 'Science' && !subs.includes('Science')) s = subs.includes('Physics') ? 'Physics' : 'EVS'; } return subs && !subs.includes(s) ? subs[0] : s; };
  const normW = (s) => String(s).toLowerCase().replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** Best chapter for free text (voice / chat): exact phrase, else word overlap. */
  const chapterIn = (text, g, sub) => {
    const t = ' ' + normW(text) + ' '; const chs = chaptersFor(g, sub);
    const exact = chs.find((c) => t.includes(' ' + normW(c) + ' ')); if (exact) return exact;
    const words = t.split(' ').filter((w) => w.length > 3);
    let best = null, bs = 0;
    chs.forEach((c) => { const cw = normW(c).split(' '); const sc = words.filter((w) => cw.includes(w) || cw.some((x) => x.length > 4 && (x.startsWith(w) || w.startsWith(x)))).length; if (sc > bs) { best = c; bs = sc; } });
    return best;
  };

  /* coverage vs plan: planned fraction from instructional days elapsed; board classes finish by mid-December */
  const sy = V.sessionStart.getFullYear();
  const SUMMER = [new Date(sy, 4, 20), new Date(sy, 5, 30)];
  const tdays = (a, b) => { let n = 0; for (let d = new Date(a); d <= b; d = V.addDays(d, 1)) { if (d.getDay() === 0 || (d >= SUMMER[0] && d <= SUMMER[1])) continue; n++; } return n; };
  const PLANNED = {};
  const plannedFrac = (g) => { const board = g === '10' || g === '12'; const k = board ? 'b' : 'n'; if (PLANNED[k] == null) { const end = board ? new Date(sy, 11, 12) : new Date(sy + 1, 1, 20); PLANNED[k] = V.clamp(tdays(V.sessionStart, V.today) / tdays(V.sessionStart, end), 0, 1); } return PLANNED[k]; };
  const SOFF = { dwk: 0, ggn: 0.012, nda: -0.018, ddn: 0.02, lko: 0.005 };
  const covOv = () => V.kv('lmsCov', {});
  function coverageOf(sid, g, sub) {
    const key = `${sid}|${g}|${sub}`; const chs = chaptersFor(g, sub); const N = chs.length;
    const r = V.seeded(V.hash('cov|' + key)); const planned = plannedFrac(g); const ov = covOv()[key] || {};
    let done = V.clamp((planned + r.gauss(-0.006, 0.045) + (SOFF[sid] || 0)) * N, 0.4, N);
    if (ov.done != null) done = Math.min(N, ov.done);
    const pct = done / N, gap = pct - planned;
    const status = gap <= -0.14 ? 'Critical' : gap <= -0.07 ? 'Behind' : gap >= 0.05 ? 'Ahead' : 'On track';
    return { id: 'cov-' + key, key, sid, schoolId: sid, grade: g, subject: sub, chs, N, done, pct, planned, gap, status, next: chs[Math.min(N - 1, Math.floor(done))], catchup: ov.catchup || null };
  }
  const covRows = (schools) => { const rows = []; schools.forEach((sc) => sc.grades.forEach((g) => acadSubjects(g).forEach((sub) => rows.push(coverageOf(sc.id, g, sub))))); return rows; };
  const scopeSchools = () => (V.isGroup() ? V.schools() : [V.school()]);
  const short = (id) => (V.schoolOf(id) || {}).short || '';
  const STATUS_TONE = { Critical: 'bad', Behind: 'warn', 'On track': 'good', Ahead: 'info' };

  /* subject teacher lookup (per render) */
  let TIDX = null;
  const teacherIdx = () => {
    if (TIDX && TIDX.n === V.db.all('staff').length) return TIDX;
    const m = {}; V.db.all('staff').forEach((s) => { if (s.type !== 'Teaching' || !s.subject) return; (m[s.schoolId + '|' + s.subject] = m[s.schoolId + '|' + s.subject] || []).push(s); });
    TIDX = { n: V.db.all('staff').length, m }; return TIDX;
  };
  const TSUB = { Numeracy: 'Pre-primary', Computer: 'Computer Science', 'Information Technology': 'Computer Science', 'Social Science': 'Social Science' };
  function teacherFor(sid, g, sub) {
    const m = teacherIdx().m; const gi = V.gradeIndex(g);
    let list = gi < 3 ? m[sid + '|Pre-primary'] : m[sid + '|' + (TSUB[sub] || sub)];
    if ((!list || !list.length) && family(sub) === 'sci') list = m[sid + '|Science'] || m[sid + '|Physics'] || m[sid + '|Biology'];
    if (!list || !list.length) { const ct = V.classTeacher(sid, g, 'A'); return ct || null; }
    const pref = list.filter((t) => (gi >= 13 ? t.role === 'PGT' : gi >= 8 ? t.role === 'TGT' || t.role === 'PGT' : t.role === 'PRT' || t.role === 'NTT'));
    const L = pref.length ? pref : list; return L[V.hash(`${g}|${sub}`) % L.length];
  }

  /* --------------------------------------------------- lesson-plan engine */
  const HOOKS = {
    'Electricity': { engage: 'Light two torches, one with a fresh cell and one with a weak cell. Ask: why is one bulb dimmer if the wires are the same?', explore: 'Groups build a circuit with 1, 2 and 3 cells, a nichrome wire, ammeter and voltmeter, and tabulate V and I for each.', explain: 'Plot V against I from class data; derive Ohm’s law (V = IR) and how resistance depends on length, area and material (ρ).', elaborate: 'Work out the monthly bill of a 1,500 W geyser used 30 minutes a day at ₹8 per unit; compare series and parallel wiring at home.', mis: 'Students think current is “used up” by a bulb — show equal ammeter readings before and after the bulb.', lab: 'Cells, nichrome wire, ammeter, voltmeter, rheostat, plug key' },
    'Chemical Reactions and Equations': { engage: 'Burn a cleaned magnesium ribbon with tongs (safety goggles on). Ask: is the white ash a new substance?', explore: 'Stations: lead nitrate + potassium iodide, zinc + dilute sulphuric acid, iron nails in copper sulphate. Groups record colour, gas and temperature changes.', explain: 'Classify the observed changes as combination, decomposition, displacement and double displacement; balance each equation by the hit-and-trial method.', elaborate: 'Link to everyday life: rusting of the school gate, rancid chips and why packets are flushed with nitrogen.', mis: 'Changing subscripts to balance an equation — show why H₂O₂ is not water.', lab: 'Magnesium ribbon, lead nitrate, KI, zinc granules, iron nails, CuSO₄, test tubes, goggles' },
    'Light – Reflection and Refraction': { engage: 'Show a pencil dipped in a glass of water and a coin that “reappears” when water is poured in.', explore: 'Optics bench: locate the image of a candle for a concave mirror at 5 object positions and tabulate u, v and nature.', explain: 'New Cartesian sign convention; mirror formula 1/v + 1/u = 1/f, lens formula and magnification with worked examples.', elaborate: 'Why rear-view mirrors are convex and torches use concave reflectors; estimate the power of a reading-glass lens.', mis: 'Sign errors with u and f — insist on drawing the ray diagram before substituting.', lab: 'Concave mirror, convex lens, candle, screen, metre scale, glass slab' },
    'Life Processes': { engage: 'Ask students to hold their breath for 20 seconds, then count breaths per minute after 20 jumping jacks.', explore: 'Starch test on a variegated leaf kept in sunlight; observe a stomata peel under the microscope.', explain: 'Build the flow chart of nutrition, respiration, transportation and excretion; compare aerobic and anaerobic respiration.', elaborate: 'Case study: why athletes get muscle cramps; diet chart for a hostel mess with balanced nutrition.', mis: 'Breathing and respiration are the same — separate the physical and cellular processes.', lab: 'Variegated leaf, iodine, alcohol, microscope, slides' },
    'Acids, Bases and Salts': { engage: 'Hand out turmeric paper and a few drops of soap solution and lemon juice — what changes colour and why?', explore: 'Groups test 8 household samples with litmus, phenolphthalein and universal indicator and arrange them on a pH line.', explain: 'Properties of acids and bases, neutralisation, the pH scale and important salts (baking soda, washing soda, bleaching powder, plaster of Paris).', elaborate: 'Antacids, tooth decay below pH 5.5 and soil testing for a farmer near the city.', mis: 'All salts are neutral — test sodium carbonate solution to show otherwise.', lab: 'Litmus, phenolphthalein, universal indicator, household samples, test tubes' },
    'Quadratic Equations': { engage: 'A rectangular school garden has area 528 m² and its length is 2 m more than twice its breadth. Can we find its size?', explore: 'Pairs try guess-and-check, then factorisation; compare methods on chart paper.', explain: 'Standard form, splitting the middle term, the quadratic formula and the discriminant for nature of roots.', elaborate: 'Word problems on speed–time, age and area; one HOTS question on equal roots.', mis: 'Dividing both sides by x and losing a root — show x² = 3x.', lab: 'Graph paper, algebra tiles, mini-whiteboards' },
    'Arithmetic Progressions': { engage: 'Your pocket money rises by ₹20 every month starting at ₹150. How much will you get in month 12? In total?', explore: 'Groups list sequences from real life (taxi fare, savings, seats in rows) and decide which are APs.', explain: 'Common difference, nth term aₙ = a + (n − 1)d, and sum Sₙ = n/2[2a + (n − 1)d] derived Gauss-style.', elaborate: 'Seats in an auditorium, instalments of a loan, and the number of logs in a pile.', mis: 'Using n instead of (n − 1) in the nth-term formula.', lab: 'Number cards, chart paper' },
    'Introduction to Trigonometry': { engage: 'How can we find the height of the school flagpole without climbing it?', explore: 'Groups measure shadows and angles with a paper clinometer on the ground and record ratios of sides.', explain: 'Define sin, cos and tan for an acute angle; values at 0°, 30°, 45°, 60°, 90° and the identity sin²θ + cos²θ = 1.', elaborate: 'Evaluate expressions and prove two identities; link to “Some Applications of Trigonometry”.', mis: 'sin A × θ treated as multiplication — stress that sin A is a ratio for angle A.', lab: 'Clinometer (protractor, straw, thread), measuring tape' },
    'Probability': { engage: 'Is it fair to decide the toss with a coin? Students predict, then toss 20 times each.', explore: 'Pool class data for coins and dice; compare experimental and theoretical probability.', explain: 'Equally likely outcomes, P(E) = favourable/total, complementary events, 0 ≤ P(E) ≤ 1.', elaborate: 'Cards, dice and lucky-draw problems; discuss why “at least one” uses the complement.', mis: 'Believing a head is “due” after three tails (gambler’s fallacy).', lab: 'Coins, dice, a deck of cards' },
    'Friction': { engage: 'Slide a notebook on the desk, on a sheet of sandpaper and on a soapy surface — which goes farthest?', explore: 'Measure the force needed to pull a brick on different surfaces with a spring balance.', explain: 'Static, sliding and rolling friction; factors affecting friction; why friction is a necessary evil.', elaborate: 'Treaded tyres, ball bearings, gymnasts’ powder and shoe soles for a school sports day.', mis: 'Friction acts only on moving objects — show static friction on a tilted book.', lab: 'Spring balance, brick, sandpaper, marbles, soap solution' },
    'Force and Pressure': { engage: 'Push a drawing pin into a board with the flat end and with the pointed end — which is easier and why?', explore: 'Stand on sand on one foot and on two feet; compare footprints and relate to area.', explain: 'Force as a push or pull, contact and non-contact forces, pressure = force/area, liquid and atmospheric pressure.', elaborate: 'Why school bags have wide straps, why dams are thicker at the bottom, how a suction hook works.', mis: 'Larger force always means larger pressure — area matters.', lab: 'Drawing pins, sand tray, plastic bottle with holes' },
    'Nationalism in India': { engage: 'Show a photograph of the Dandi March and ask what made thousands walk 240 miles for salt.', explore: 'Source pack: Gandhiji’s letter to the Viceroy, a peasant’s account and a newspaper report — groups note perspectives.', explain: 'Timeline: Rowlatt Act, Jallianwala Bagh, Non-Cooperation, Chauri Chaura, Civil Disobedience; how different groups saw swaraj.', elaborate: 'Map work: mark Champaran, Kheda, Ahmedabad, Dandi, Amritsar and Chauri Chaura on an outline map.', mis: 'All Indians joined the movement for the same reasons — compare peasants, business groups and women.', lab: 'Outline map of India, source pack, timeline strip' },
    'Fractions': { engage: 'Share 3 rotis equally among 4 friends — how much does each get?', explore: 'Fraction strips and paper folding to compare 2/3 and 3/4 and find equivalent fractions.', explain: 'Equivalent fractions, comparing using LCM, addition and subtraction of unlike fractions.', elaborate: 'Recipe scaling for a class picnic and sharing a pizza bill.', mis: 'Adding numerators and denominators (1/2 + 1/3 = 2/5).', lab: 'Fraction strips, paper circles, coloured pencils' },
    'Motion': { engage: 'Time a toy car over 1 m, 2 m and 3 m on the corridor. Is it moving uniformly?', explore: 'Groups plot distance–time graphs from stopwatch data and compare slopes.', explain: 'Distance vs displacement, speed, velocity, acceleration and the three equations of motion from the v–t graph.', elaborate: 'Braking distance of a school bus at 40 km/h — why the speed limit near schools matters.', mis: 'Zero velocity means zero acceleration — use a ball thrown upward.', lab: 'Toy car, stopwatch, measuring tape, graph paper' },
  };
  const famHook = (fam, C) => ({
    sci: { engage: `Open with a 60-second demonstration or photograph linked to “${C}” and ask: what do you notice, what do you wonder?`, explore: `Groups of four carry out a quick hands-on task on ${C} with simple materials and record observations in a table.`, explain: `Build the key concepts and vocabulary of ${C} from the group findings; one-line definitions and a labelled diagram on the board.`, elaborate: `Apply the idea to a real situation in the city: pairs solve two competency-based questions in CBSE pattern.`, mis: `Students memorise definitions in ${C} without linking them to observations — ask “how do you know?” after every answer.`, lab: 'Chapter lab kit, worksheet, mini-whiteboards' },
    math: { engage: `Pose a real-life puzzle that needs ${C} (a shopping bill, a cricket score or a park layout) and let students guess first.`, explore: 'Pairs attempt the puzzle with manipulatives or graph paper and share at least two different methods.', explain: `Formalise the method of ${C}; solve two NCERT examples with think-aloud reasoning.`, elaborate: 'Graded practice: 3 foundation, 3 standard and 1 HOTS problem; early finishers frame their own question.', mis: 'Skipped steps and sign errors — insist on one step per line.', lab: 'Graph paper, geometry box, manipulatives, mini-whiteboards' },
    eng: { engage: `Show an image or a one-minute audio clip connected to “${C}” and ask students to predict what it is about.`, explore: 'Reading circles with roles: summariser, word-finder, questioner and connector.', explain: 'Discuss theme, character and the writer’s craft; note 8 new words with meanings in context.', elaborate: `Hot-seat a character from “${C}” or write a quick diary entry from their point of view.`, mis: 'Students retell the plot instead of the theme — model the difference with one example.', lab: 'NCERT reader, word wall, audio clip, role cards' },
    hin: { engage: `“${C}” से जुड़ा एक चित्र या प्रश्न दिखाकर विद्यार्थियों से अनुमान लगवाएँ।`, explore: 'आदर्श वाचन, फिर समूह में मौन वाचन; कठिन शब्दों की सूची बनवाएँ।', explain: 'पाठ का भाव, भाषा-शैली और मुख्य संदेश स्पष्ट करें; शब्दार्थ बोर्ड पर लिखें।', elaborate: 'पाठ के किसी प्रसंग पर संवाद-लेखन या अभिनय करवाएँ।', mis: 'विद्यार्थी केवल कहानी दोहराते हैं — “लेखक क्या कहना चाहता है?” पर ध्यान दिलाएँ।', lab: 'पाठ्यपुस्तक, शब्द-कार्ड, ऑडियो वाचन' },
    ss: { engage: `Show a map, photograph or short primary source linked to “${C}” and ask: what does this tell us?`, explore: 'Groups analyse a source pack (map, quote, data table) with guiding questions.', explain: `Build a cause → event → consequence chart for ${C}; key dates and terms noted.`, elaborate: 'Debate or a “then vs now” comparison connecting the chapter to present-day India.', mis: 'Memorising dates without cause and effect — use a timeline with “because” arrows.', lab: 'Atlas, outline maps, source pack, timeline strip' },
    com: { engage: `Start with a business news item or a neighbourhood shop example related to “${C}”.`, explore: 'Pairs record five transactions of a sample firm on a format sheet.', explain: `Formalise the rules and format of ${C} with one fully solved illustration.`, elaborate: 'Case study of a family business in the city; apply the concept and present findings.', mis: 'Debit–credit confusion — use the golden-rules chart.', lab: 'Format sheets, case-study handout' },
    cs: { engage: `Run a two-minute live demo of a program on “${C}” and ask students to predict the output.`, explore: 'Pairs modify the program on lab systems and log what changes.', explain: `Explain the syntax and logic of ${C}; trace the code with a dry-run table.`, elaborate: 'Mini-challenge: a program for a school use-case (marks, attendance or library).', mis: 'Indentation and off-by-one errors in loops — show and fix them live.', lab: 'Computer lab, Python IDE, projector' },
    csj: { engage: `Show a short screen recording or a real device linked to “${C}” and ask: what is happening here?`, explore: 'Pairs try it on lab systems with a picture card of steps; one drives, one checks.', explain: `Name the parts and steps of ${C} in simple words; children repeat and point.`, elaborate: 'Mini-task: make something small and show a partner (a drawing, a typed line or a block program).', mis: 'Clicking too fast and not saving — model slow, careful steps and the Save button.', lab: 'Computer lab, picture step cards, projector' },
  })[fam] || famHook('sci', C);
  const OBJ = {
    sci: (C) => [`Explain the core idea of ${C} using an everyday example`, 'Design and carry out a simple investigation and record observations', 'Apply the concept to competency-based questions (CBSE pattern)', `Identify and correct a common misconception about ${C}`],
    math: (C) => [`Recall the prerequisites needed for ${C}`, 'Develop the method or formula through guided discovery', 'Solve problems of graded difficulty, including one real-life application', 'Explain reasoning step by step with correct notation'],
    eng: (C) => [`Read “${C}” with fluency and identify the central idea`, 'Infer character traits and the writer’s message with textual evidence', 'Use 6–8 new words from the text in original sentences', 'Write a 100–120 word response to a thought-provoking prompt'],
    hin: (C) => [`पाठ “${C}” का भावपूर्ण वाचन और मुख्य भाव की पहचान`, 'नए शब्दों के अर्थ समझकर वाक्यों में प्रयोग', 'पाठ से जुड़े प्रश्नों के उत्तर तर्क सहित लिखना', 'पाठ के संदेश को अपने जीवन से जोड़ना'],
    ss: (C) => [`Locate and describe the key places, people and events in ${C}`, 'Analyse causes and consequences using a primary source', 'Compare perspectives and present an evidence-based argument', `Connect ${C} to constitutional values and present-day India`],
    com: (C) => [`Explain the concept and purpose of ${C}`, 'Record transactions in the correct format', 'Apply the rules to a short case study', 'Interpret the result for a business decision'],
    csj: (C) => [`Name the parts or tools used in ${C}`, 'Follow 3–4 picture steps on the computer without help', 'Make a small piece of work and save it correctly', 'Practise one safe and healthy computer habit'],
    cs: (C) => [`Explain the key constructs of ${C}`, 'Trace a given program and predict its output', 'Write and debug a short program independently', 'Relate the concept to a real school use-case'],
  };
  const ART = { sci: 'Art-integrated: groups make a labelled infographic for the class science wall.', math: 'Art-integrated: rangoli and kolam patterns to show symmetry and number patterns.', eng: 'Art-integrated: comic-strip retelling of a key scene.', hin: 'कला-समेकित: पाठ के किसी दृश्य का चित्रांकन।', ss: 'Art-integrated: a folk-art style timeline (Madhubani borders) of key events.', com: 'Art-integrated: design a logo and poster for the case-study business.', cs: 'Art-integrated: pixel-art program that draws the school crest.', csj: 'Art-integrated: draw your school bus in the paint app and label its parts.' };

  /* --------------------------------------------------- question banks */
  const AR = ['Both A and R are true, and R is the correct explanation of A', 'Both A and R are true, but R is not the correct explanation of A', 'A is true, but R is false', 'A is false, but R is true'];
  const Q = (t, q, a, o) => ({ t, q, a, o });
  const QB = {
    'Chemical Reactions and Equations': () => [
      Q('MCQ', 'Which of the following is a decomposition reaction?', 'CaCO₃ → CaO + CO₂', ['2H₂ + O₂ → 2H₂O', 'CaCO₃ → CaO + CO₂', 'Zn + CuSO₄ → ZnSO₄ + Cu', 'NaOH + HCl → NaCl + H₂O']),
      Q('MCQ', 'When a magnesium ribbon burns in air, the white powder formed is:', 'Magnesium oxide', ['Magnesium hydroxide', 'Magnesium oxide', 'Magnesium carbonate', 'Magnesium nitrate']),
      Q('Fill in the blanks', 'A reaction in which a more reactive metal displaces a less reactive metal from its salt solution is called a ______ reaction.', 'displacement'),
      Q('Fill in the blanks', 'The slow eating away of iron by moist air is called ______.', 'rusting (corrosion)'),
      Q('Short answer', 'Balance the equation: Fe + H₂O → Fe₃O₄ + H₂', '3Fe + 4H₂O → Fe₃O₄ + 4H₂'),
      Q('Short answer', 'Why are packets of potato chips flushed with nitrogen gas?', 'Nitrogen replaces oxygen and prevents oxidation of fats and oils (rancidity).'),
      Q('Assertion–Reason', 'Assertion (A): Silver chloride turns grey when kept in sunlight. Reason (R): Silver chloride decomposes into silver and chlorine in the presence of light.', AR[0], AR),
      Q('Case-based', 'A student places clean iron nails in blue copper sulphate solution for 20 minutes. (i) What colour change is seen in the solution? (ii) What forms on the nails? (iii) Write the balanced equation and name the type of reaction.', '(i) Blue to pale green (ii) A reddish-brown coating of copper (iii) Fe + CuSO₄ → FeSO₄ + Cu; displacement'),
      Q('Long answer', 'Explain oxidation and reduction using CuO + H₂ → Cu + H₂O. Identify the substance oxidised, the substance reduced, the oxidising agent and the reducing agent.', 'H₂ is oxidised (gains oxygen) and CuO is reduced (loses oxygen); CuO is the oxidising agent and H₂ the reducing agent.'),
    ],
    'Electricity': (r) => { const a = r.pick([2, 3, 4, 5, 6]), b = r.pick([4, 6, 8, 10, 12]), v = r.pick([6, 9, 12, 24]), P = r.pick([1000, 1500, 2000]), h = r.pick([1, 2, 3]); const kwh = (P / 1000) * h * 30; return [
      Q('Short answer', `Resistors of ${a} Ω and ${b} Ω are connected in series to a ${v} V battery. Find the current in the circuit.`, `I = V / (R₁ + R₂) = ${v} / ${a + b} = ${+(v / (a + b)).toFixed(2)} A`),
      Q('Short answer', `Find the equivalent resistance of ${a} Ω and ${b} Ω connected in parallel.`, `Rp = (${a} × ${b}) / (${a} + ${b}) = ${+((a * b) / (a + b)).toFixed(2)} Ω`),
      Q('MCQ', 'The SI unit of resistivity is:', 'Ω m', ['Ω', 'Ω m', 'Ω/m', 'V/A']),
      Q('MCQ', 'If the length of a wire is doubled (same material and thickness), its resistance:', 'doubles', ['halves', 'doubles', 'becomes four times', 'stays the same']),
      Q('Fill in the blanks', '1 kWh = ______ joules.', '3.6 × 10⁶'),
      Q('Short answer', `A ${V.fmt.num(P)} W heater runs for ${h} hour${h > 1 ? 's' : ''} a day. Find the energy used in 30 days and its cost at ₹8 per unit.`, `E = ${P / 1000} kW × ${h} h × 30 = ${kwh} kWh; cost = ₹${V.fmt.num(kwh * 8)}`),
      Q('Assertion–Reason', 'Assertion (A): Alloys such as nichrome are used in heating elements. Reason (R): Alloys have high resistivity and do not oxidise readily at high temperatures.', AR[0], AR),
      Q('Case-based', `A ${V.fmt.num(P)} W iron and a 100 W bulb are connected in parallel to 220 V mains. (i) Find the current drawn by the iron. (ii) Why are appliances connected in parallel at home? (iii) Which fuse rating suits the iron?`, `(i) I = P/V = ${(P / 220).toFixed(1)} A (ii) Each gets the full 220 V and can be switched independently (iii) ${P / 220 > 5 ? '10 A' : '5 A'}`),
      Q('Long answer', 'State Ohm’s law. Describe an experiment to verify it, with a labelled circuit diagram and a V–I graph.', 'V ∝ I at constant temperature; cell, key, ammeter and resistor in series with a voltmeter across the resistor and a rheostat; straight-line V–I graph through the origin.'),
    ]; },
    'Light – Reflection and Refraction': (r) => { const f = r.pick([10, 12, 15, 20]); const u = f + r.pick([5, 10, 15, 20]); const v = +((u * f) / (u - f)).toFixed(1); return [
      Q('Short answer', `An object is placed ${u} cm in front of a concave mirror of focal length ${f} cm. Find the position and nature of the image.`, `1/v + 1/u = 1/f with u = −${u}, f = −${f} gives v = −${v} cm: real, inverted, ${v > u ? 'magnified' : 'diminished'}, ${v} cm in front of the mirror`),
      Q('MCQ', 'The refractive index of glass is 1.5. The speed of light in glass is:', '2 × 10⁸ m/s', ['1.5 × 10⁸ m/s', '2 × 10⁸ m/s', '3 × 10⁸ m/s', '4.5 × 10⁸ m/s']),
      Q('MCQ', 'Which mirror is used as a rear-view mirror in vehicles?', 'Convex', ['Concave', 'Convex', 'Plane', 'Cylindrical']),
      Q('Fill in the blanks', 'The power of a convex lens of focal length 50 cm is ______.', '+2 D'),
      Q('Assertion–Reason', 'Assertion (A): A pencil partly dipped in water appears bent at the surface. Reason (R): Light changes direction when it passes from one medium to another.', AR[0], AR),
      Q('Case-based', 'A dentist uses a concave mirror to examine a patient’s teeth. (i) Where should the tooth be placed? (ii) What is the nature of the image? (iii) Give one more use of concave mirrors.', '(i) Between the pole and the focus (ii) Virtual, erect and magnified (iii) Shaving mirrors, torch reflectors or headlights'),
      Q('Long answer', 'Draw ray diagrams for image formation by a convex lens when the object is (i) beyond 2F₁ and (ii) between F₁ and the optical centre. State the nature of the image in each case.', '(i) Between F₂ and 2F₂: real, inverted, diminished (ii) Same side as the object: virtual, erect, magnified'),
    ]; },
    'Life Processes': () => [
      Q('MCQ', 'The site of photosynthesis in a plant cell is the:', 'Chloroplast', ['Mitochondrion', 'Chloroplast', 'Ribosome', 'Nucleus']),
      Q('MCQ', 'In humans, the exchange of gases takes place in the:', 'Alveoli', ['Trachea', 'Bronchi', 'Alveoli', 'Larynx']),
      Q('Fill in the blanks', 'The functional unit of the kidney is the ______.', 'nephron'),
      Q('Short answer', 'Why is diffusion insufficient to meet the oxygen needs of multicellular organisms like humans?', 'Diffusion is too slow over large distances; cells deep in the body would not get enough oxygen in time.'),
      Q('Short answer', 'What is the role of saliva in the digestion of food?', 'Salivary amylase breaks down starch into simple sugar; saliva also moistens food for swallowing.'),
      Q('Assertion–Reason', 'Assertion (A): Arteries have thick, elastic walls. Reason (R): Blood in arteries flows under high pressure.', AR[0], AR),
      Q('Case-based', 'A potted plant was kept in the dark for 3 days; one leaf was partly covered with black paper and the plant was placed in sunlight. (i) Why was it kept in the dark? (ii) Which part turns blue-black with iodine? (iii) What does the experiment show?', '(i) To destarch the leaves (ii) The uncovered part (iii) Light is necessary for photosynthesis'),
      Q('Long answer', 'Describe double circulation in humans. Why is it necessary?', 'Blood passes through the heart twice per cycle (pulmonary and systemic); it keeps oxygenated and deoxygenated blood separate for efficient oxygen supply.'),
    ],
    'Acids, Bases and Salts': () => [
      Q('MCQ', 'A solution turns red litmus blue. Its pH is likely to be:', '10', ['1', '4', '7', '10']),
      Q('MCQ', 'The chemical name of baking soda is:', 'Sodium hydrogencarbonate', ['Sodium carbonate', 'Sodium hydrogencarbonate', 'Sodium chloride', 'Calcium oxychloride']),
      Q('Fill in the blanks', 'The pH of a neutral solution is ______.', '7'),
      Q('Short answer', 'Write the equation for the reaction of zinc with dilute hydrochloric acid. How will you test the gas evolved?', 'Zn + 2HCl → ZnCl₂ + H₂; a burning splinter brought near the gas goes out with a pop sound.'),
      Q('Short answer', 'What is plaster of Paris? Write its chemical formula and one use.', 'Calcium sulphate hemihydrate, CaSO₄·½H₂O; used for plaster casts and statues.'),
      Q('Assertion–Reason', 'Assertion (A): Tooth decay starts when the pH in the mouth falls below 5.5. Reason (R): Tooth enamel is corroded by acids.', AR[0], AR),
      Q('Case-based', 'A student with acidity is advised an antacid. (i) Which type of substance is an antacid? (ii) Name one common antacid. (iii) What reaction takes place in the stomach?', '(i) A mild base (ii) Milk of magnesia, Mg(OH)₂ (iii) Neutralisation of excess HCl'),
    ],
    'Quadratic Equations': (r) => { const p = r.int(2, 9), s = r.int(1, 8), a = r.pick([1, 2, 3]), b = r.int(2, 9), c = r.int(1, 9), D = b * b - 4 * a * c, d = r.pick([3, 4, 5, 6]), w = r.int(8, 16); return [
      Q('Short answer', `Find the roots of x² − ${p + s}x + ${p * s} = 0 by factorisation.`, `(x − ${p})(x − ${s}) = 0, so x = ${p} or ${s}`),
      Q('Short answer', `Find the discriminant of ${a === 1 ? '' : a}x² + ${b}x + ${c} = 0 and state the nature of its roots.`, `D = ${b}² − 4(${a})(${c}) = ${D}; ${D > 0 ? 'two distinct real roots' : D === 0 ? 'two equal real roots' : 'no real roots'}`),
      Q('MCQ', 'Which of the following is a quadratic equation?', '2x² − 3x + 5 = 0', ['x³ − x² = 4', '(x + 1)² = x² + 3', '2x² − 3x + 5 = 0', '3x − 7 = 0']),
      Q('Fill in the blanks', 'If the discriminant of a quadratic equation is zero, its roots are ______.', 'real and equal'),
      Q('Assertion–Reason', 'Assertion (A): x² + 4 = 0 has no real roots. Reason (R): Its discriminant is negative.', AR[0], AR),
      Q('Case-based', `The length of a rectangular school garden is ${d} m more than its breadth and its area is ${w * (w + d)} m². (i) Form the quadratic equation. (ii) Find the dimensions. (iii) Find the cost of fencing it at ₹120 per metre.`, `(i) x(x + ${d}) = ${w * (w + d)} (ii) breadth ${w} m, length ${w + d} m (iii) perimeter ${2 * (2 * w + d)} m, cost ₹${V.fmt.num(2 * (2 * w + d) * 120)}`),
      Q('Long answer', 'A train travels 360 km at a uniform speed. Had the speed been 5 km/h more, it would have taken 1 hour less. Find the speed of the train.', '360/x − 360/(x + 5) = 1 gives x² + 5x − 1800 = 0, so x = 40 km/h'),
    ]; },
    'Arithmetic Progressions': (r) => { const a = r.int(2, 9), d = r.int(2, 7), n = r.int(12, 30), w = r.pick([50, 100]), inc = r.pick([10, 20, 25]), k = r.int(10, 20); return [
      Q('Short answer', `Find the ${n}th term of the AP ${a}, ${a + d}, ${a + 2 * d}, …`, `aₙ = ${a} + ${n - 1} × ${d} = ${a + (n - 1) * d}`),
      Q('Short answer', `Find the sum of the first ${n} terms of the AP ${a}, ${a + d}, ${a + 2 * d}, …`, `Sₙ = n/2 [2a + (n − 1)d] = ${V.fmt.num((n / 2) * (2 * a + (n - 1) * d))}`),
      Q('MCQ', 'The common difference of the AP 3, 1, −1, −3, … is:', '−2', ['2', '−2', '1', '−1']),
      Q('Fill in the blanks', 'The nth term of an AP with first term a and common difference d is ______.', 'a + (n − 1)d'),
      Q('Assertion–Reason', 'Assertion (A): 5, 9, 13, 17, … is an AP. Reason (R): The difference between consecutive terms is constant.', AR[0], AR),
      Q('Case-based', `Meera saves ₹${w} in the first week and increases her saving by ₹${inc} every week. (i) How much does she save in week ${k}? (ii) What are her total savings after ${k} weeks? (iii) In which week does her saving first exceed ₹${w + inc * (k + 5)}?`, `(i) ₹${w + (k - 1) * inc} (ii) ₹${V.fmt.num((k / 2) * (2 * w + (k - 1) * inc))} (iii) Week ${k + 7}`),
    ]; },
    'Introduction to Trigonometry': (r) => { const t = r.pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]); return [
      Q('Short answer', `If sin A = ${t[0]}/${t[2]}, find cos A and tan A.`, `cos A = ${t[1]}/${t[2]}, tan A = ${t[0]}/${t[1]}`),
      Q('MCQ', 'The value of sin 30° + cos 60° is:', '1', ['0', '1', '√3', '1/2']),
      Q('Fill in the blanks', 'sin²θ + cos²θ = ______', '1'),
      Q('Short answer', 'Evaluate: 2 tan²45° + cos²30° − sin²60°', '2 + 3/4 − 3/4 = 2'),
      Q('Assertion–Reason', 'Assertion (A): tan 45° = 1. Reason (R): sin 45° = cos 45°.', AR[0], AR),
      Q('Long answer', 'Prove that (1 + tan²A) / (1 + cot²A) = tan²A.', 'sec²A / cosec²A = sin²A / cos²A = tan²A'),
    ]; },
    'Probability': (r) => { const red = r.int(3, 8), blue = r.int(2, 7); return [
      Q('Short answer', 'A die is thrown once. Find the probability of getting (i) a prime number (ii) a number greater than 4.', '(i) 3/6 = 1/2 (ii) 2/6 = 1/3'),
      Q('Short answer', `A bag has ${red} red and ${blue} blue balls. One ball is drawn at random. Find the probability that it is red.`, `${red}/${red + blue}`),
      Q('MCQ', 'Which of the following cannot be the probability of an event?', '−1.5', ['0.7', '2/3', '−1.5', '15%']),
      Q('Fill in the blanks', 'The sum of the probabilities of all elementary events of an experiment is ______.', '1'),
      Q('Case-based', 'One card is drawn from a well-shuffled deck of 52 cards. Find the probability of getting (i) a king (ii) a red face card (iii) a spade.', '(i) 1/13 (ii) 3/26 (iii) 1/4'),
      Q('Assertion–Reason', 'Assertion (A): The probability of a head when a fair coin is tossed is 1/2. Reason (R): Both outcomes are equally likely.', AR[0], AR),
    ]; },
    'Real Numbers': (r) => { const g = r.pick([4, 6, 12, 18]); const [m1, m2] = r.sample([5, 7, 11, 13], 2); const p = r.pick([2, 3, 5]); return [
      Q('Short answer', `Find the HCF and LCM of ${g * m1} and ${g * m2} by prime factorisation, and verify that HCF × LCM = product of the numbers.`, `HCF = ${g}, LCM = ${g * m1 * m2}; ${g} × ${g * m1 * m2} = ${V.fmt.num(g * m1 * g * m2)}`),
      Q('Short answer', `Prove that √${p} is irrational.`, `Assume √${p} = a/b in lowest terms; then ${p} divides a and b both — a contradiction.`),
      Q('MCQ', 'For any two positive integers, HCF × LCM equals:', 'their product', ['their sum', 'their product', 'their difference', 'their quotient']),
      Q('Fill in the blanks', 'Every composite number can be expressed as a product of ______, and this factorisation is unique.', 'primes'),
      Q('Assertion–Reason', 'Assertion (A): 6ⁿ can never end with the digit 0. Reason (R): The prime factorisation of 6ⁿ does not contain 5.', AR[0], AR),
    ]; },
    'Pair of Linear Equations in Two Variables': (r) => { const x = r.int(1, 6), y = r.int(1, 6), a1 = r.int(1, 4), b1 = r.int(1, 4), a2 = r.int(1, 4), b2 = r.int(1, 3); return [
      Q('Short answer', `Solve by elimination: ${a1}x + ${b1}y = ${a1 * x + b1 * y} and ${a2}x − ${b2}y = ${a2 * x - b2 * y}`, `x = ${x}, y = ${y}`),
      Q('MCQ', 'The pair x + 2y = 5 and 2x + 4y = 10 has:', 'infinitely many solutions', ['a unique solution', 'no solution', 'infinitely many solutions', 'exactly two solutions']),
      Q('Case-based', `2 pencils and 3 erasers cost ₹${2 * (x + 4) + 3 * y}, and 3 pencils and 2 erasers cost ₹${3 * (x + 4) + 2 * y}. (i) Form the equations. (ii) Find the cost of one pencil and one eraser.`, `(i) 2p + 3e = ${2 * (x + 4) + 3 * y}, 3p + 2e = ${3 * (x + 4) + 2 * y} (ii) pencil ₹${x + 4}, eraser ₹${y}`),
      Q('Fill in the blanks', 'If a₁/a₂ ≠ b₁/b₂, the pair of linear equations has ______ solution.', 'a unique'),
    ]; },
    'Friction': () => [
      Q('MCQ', 'Friction always acts:', 'opposite to the direction of motion', ['in the direction of motion', 'opposite to the direction of motion', 'perpendicular to the surface', 'only on moving objects']),
      Q('Fill in the blanks', 'Sliding friction is ______ than static friction.', 'slightly less'),
      Q('Short answer', 'Why do gymnasts apply a fine powder on their hands?', 'To absorb sweat and increase friction for a better grip.'),
      Q('Short answer', 'Give two methods of reducing friction.', 'Lubricants (oil, grease) and ball bearings; also polishing surfaces.'),
      Q('Assertion–Reason', 'Assertion (A): Tyres are treaded. Reason (R): Treads increase friction and give a better grip on the road.', AR[0], AR),
      Q('Long answer', 'Friction is called a necessary evil. Explain with two examples of each.', 'Necessary: walking, writing, braking. Evil: wear and tear, heat in machines, energy loss.'),
    ],
    'Force and Pressure': (r) => { const F = r.pick([200, 300, 600, 900]), A = r.pick([0.5, 1.5, 2, 3]); return [
      Q('Short answer', `A force of ${F} N acts on an area of ${A} m². Find the pressure.`, `P = F/A = ${+(F / A).toFixed(1)} Pa`),
      Q('MCQ', 'School bags have wide straps to:', 'reduce pressure on the shoulders', ['look attractive', 'increase pressure on the shoulders', 'reduce pressure on the shoulders', 'increase the weight']),
      Q('Fill in the blanks', 'The SI unit of pressure is the ______.', 'pascal (Pa)'),
      Q('Assertion–Reason', 'Assertion (A): A sharp knife cuts better than a blunt one. Reason (R): The same force on a smaller area produces greater pressure.', AR[0], AR),
    ]; },
    'Motion': (r) => { const a = r.pick([2, 3, 4]), t = r.pick([5, 8, 10]); return [
      Q('Short answer', `A car starts from rest and accelerates uniformly at ${a} m/s² for ${t} s. Find its final velocity and the distance covered.`, `v = at = ${a * t} m/s; s = ½at² = ${0.5 * a * t * t} m`),
      Q('MCQ', 'The slope of a distance–time graph gives:', 'speed', ['acceleration', 'speed', 'displacement', 'force']),
      Q('Fill in the blanks', 'The area under a velocity–time graph gives ______.', 'displacement'),
      Q('Assertion–Reason', 'Assertion (A): A body moving in a circle at constant speed is accelerated. Reason (R): Its direction of motion changes continuously.', AR[0], AR),
    ]; },
    'Nationalism in India': () => [
      Q('MCQ', 'Gandhiji called off the Non-Cooperation Movement after the:', 'Chauri Chaura incident', ['Jallianwala Bagh massacre', 'Chauri Chaura incident', 'Dandi March', 'arrival of the Simon Commission']),
      Q('Fill in the blanks', 'The Dandi March began in the year ______.', '1930'),
      Q('Short answer', 'Why did Gandhiji choose salt as a symbol to unite the nation?', 'Salt was consumed by rich and poor alike; the tax on it was the most oppressive face of British rule.'),
      Q('Case-based', 'Read about the Civil Disobedience Movement. (i) Name two groups that joined it. (ii) Why did Dalit leaders keep away initially? (iii) Why did business groups lose enthusiasm after 1931?', '(i) Rich peasants and business classes (ii) They wanted separate electorates and social reform first (iii) Failure of the Round Table Conference and fear of unrest'),
      Q('Long answer', 'Explain three ways in which the sense of collective belonging developed during the national movement.', 'Images like Bharat Mata, folklore revival, the national flag and reinterpretation of history.'),
    ],
  };
  const GENERIC_Q = {
    sci: (C) => [Q('Short answer', `List three key terms from “${C}” and explain each in one line with an example from daily life.`, 'Answers vary — check for correct terms and relevant examples.'), Q('Short answer', `Draw a neat, labelled diagram related to “${C}” and write two observations.`, 'Diagram with at least 4 correct labels.'), Q('Case-based', `During a class project on “${C}”, students recorded observations for five days. (i) What would you measure? (ii) What could go wrong? (iii) How would you present the results?`, 'Variables, sources of error, table/graph.'), Q('Long answer', `Explain the main idea of “${C}”. How would you demonstrate it in the school lab with simple materials?`, 'Concept + apparatus + steps + expected observation.')],
    math: (C) => [Q('Short answer', `Frame a word problem from daily life that uses “${C}” and solve it.`, 'Any correctly framed and solved problem.'), Q('Short answer', `Write the key formula or rule used in “${C}” and solve one example with steps.`, 'Correct rule and working.'), Q('Long answer', `Solve a HOTS problem on “${C}” from the NCERT exemplar and explain each step.`, 'Complete reasoning.')],
    eng: (C) => [Q('Short answer', 'Change into passive voice: The gardener waters the plants every morning.', 'The plants are watered by the gardener every morning.'), Q('Short answer', 'Report the sentence: She said, “I am going to the library.”', 'She said that she was going to the library.'), Q('Fill in the blanks', 'By the time we reached the hall, the play ______ (start).', 'had started'), Q('MCQ', 'Choose the correctly punctuated sentence:', 'Rohan, my cousin, lives in Pune.', ['Rohan my cousin, lives in Pune.', 'Rohan, my cousin, lives in Pune.', 'Rohan, my cousin lives, in Pune.', 'Rohan my cousin lives in Pune,']), Q('Short answer', `In “${C}”, what does the central character learn by the end? Answer in 40–50 words.`, 'Theme-based answer with a reference to the text.'), Q('Long answer', `Write a diary entry (120–150 words) as a character from “${C}”, reflecting on a key moment.`, 'Format, content and expression.')],
    hin: (C) => [Q('Short answer', `पाठ “${C}” का मुख्य भाव 40–50 शब्दों में लिखिए।`, 'पाठ के केंद्रीय भाव पर आधारित उत्तर।'), Q('Short answer', 'संधि-विच्छेद कीजिए: विद्यालय, सूर्योदय, महेश', 'विद्या + आलय, सूर्य + उदय, महा + ईश'), Q('MCQ', '“पुस्तकालय” का सही संधि-विच्छेद है:', 'पुस्तक + आलय', ['पुस्तक + आलय', 'पुस्त + कालय', 'पुस्तका + लय', 'पुस् + तकालय']), Q('Short answer', 'मुहावरों का अर्थ लिखकर वाक्य में प्रयोग कीजिए: नौ दो ग्यारह होना, आँखों का तारा', 'भाग जाना; बहुत प्यारा'), Q('Long answer', 'विद्यालय में आयोजित विज्ञान प्रदर्शनी का वर्णन करते हुए अपने मित्र को पत्र लिखिए।', 'पत्र का प्रारूप, विषय-वस्तु और भाषा।')],
    ss: (C) => [Q('Short answer', `Explain two causes and two consequences discussed in “${C}”.`, 'Two valid causes and consequences.'), Q('Short answer', `On an outline map of India, mark and label three places associated with “${C}”.`, 'Correct locations.'), Q('Case-based', `Read a source from “${C}” given by your teacher. (i) Who wrote it? (ii) What point of view does it show? (iii) Is it reliable? Why?`, 'Source analysis.'), Q('Long answer', `How is “${C}” relevant to India today? Give three arguments.`, 'Three well-supported arguments.')],
    com: (C) => [Q('Short answer', `Explain the meaning and two features of “${C}”.`, 'Definition + features.'), Q('Short answer', 'Pass journal entries: (i) Started business with cash ₹2,00,000 (ii) Bought goods on credit from Mehra Traders ₹45,000.', '(i) Cash A/c Dr to Capital A/c (ii) Purchases A/c Dr to Mehra Traders.'), Q('Case-based', `A family-run sweet shop in the city wants to grow. Apply “${C}” to suggest two steps.`, 'Application-based answer.')],
    // primary computer classes: no Python — parts, safety, typing, block coding
    csj: (C) => [Q('MCQ', 'Which part of the computer is used to type letters and numbers?', 'Keyboard', ['Monitor', 'Keyboard', 'Speaker', 'CPU']), Q('MCQ', 'Which of these is safe to share online?', 'Your favourite colour', ['Your home address', 'Your password', 'Your favourite colour', 'Your phone number']), Q('Fill in the blanks', 'The ______ is called the brain of the computer.', 'CPU'), Q('Fill in the blanks', 'We use the ______ key to leave a space between two words.', 'Spacebar'), Q('Short answer', 'Write the steps to draw a house in a paint app using shapes and the fill tool.', 'Open app → rectangle and triangle → fill colours → save.'), Q('Short answer', `Arrange the blocks so the sprite walks 10 steps, turns right and says “Hello”. Write the order for “${C}”.`, 'move 10 steps → turn right → say Hello.'), Q('Short answer', 'Write two good habits for using the computer lab.', 'Clean hands, sit straight, shut down properly, no food.')],
    cs: (C) => [Q('Short answer', 'Predict the output: for i in range(1, 10, 3): print(i, end=" ")', '1 4 7'), Q('MCQ', 'Which of these is a mutable data type in Python?', 'list', ['tuple', 'string', 'list', 'int']), Q('Short answer', 'Write a Python program that reads 10 marks and prints the average and the highest.', 'Loop + sum/len + max().'), Q('Long answer', `Explain “${C}” with a program for a school use-case (library, marks or attendance).`, 'Correct program with explanation.')],
  };
  const MARKS = { MCQ: 1, 'Fill in the blanks': 1, 'Assertion–Reason': 1, 'Short answer': 3, 'Case-based': 4, 'Long answer': 5 };
  const QTYPES = ['MCQ', 'Fill in the blanks', 'Short answer', 'Long answer', 'Case-based', 'Assertion–Reason'];
  function questionsFor(g, sub, ch, seed, n, types, diff) {
    const fam = family(sub); const out = []; const seen = new Set();
    for (let round = 0; round < 3 && out.length < 40; round++) {
      const r = V.seeded(seed + round * 7919);
      const bank = QB[ch] ? QB[ch](r) : []; const gen = !QB[ch] || round === 2 ? (GENERIC_Q[fam === 'cs' && (CH['Computer|prim'] || []).includes(ch) ? 'csj' : fam] || GENERIC_Q.sci)(ch) : [];
      [...bank, ...gen].forEach((q) => { if (!seen.has(q.q)) { seen.add(q.q); out.push(q); } });
    }
    let pool = types && types.length ? out.filter((q) => types.includes(q.t)) : out;
    if (pool.length < (n || 0)) pool = pool.concat(out.filter((q) => !pool.includes(q)));
    const order = diff === 'Foundation' ? QTYPES : diff === 'Challenge' ? ['Case-based', 'Assertion–Reason', 'Long answer', 'Short answer', 'MCQ', 'Fill in the blanks'] : ['MCQ', 'Short answer', 'Case-based', 'Assertion–Reason', 'Fill in the blanks', 'Long answer'];
    const r = V.seeded(seed + 31);
    const picked = V.sortBy(pool, (q) => order.indexOf(q.t) * 10 + r.next() * 9).slice(0, n || 10);
    return V.sortBy(picked, (q) => QTYPES.indexOf(q.t));
  }

  /* ----------------------------------------------------------- AI tutor KB */
  const KB = [
    { re: /quadratic|discriminant|roots? of|x\s*(\^|²)\s*2?/, topic: 'Quadratic equations — roots', sub: 'Mathematics',
      en: ['Write the equation as **ax² + bx + c = 0** and note a, b and c. For x² − 5x + 6 = 0: a = 1, b = −5, c = 6.', 'Find the discriminant **D = b² − 4ac** = 25 − 24 = **1**. D > 0, so there are two different real roots.', 'Use **x = (−b ± √D) / 2a** = (5 ± 1) / 2.', 'So **x = 3 or x = 2**. Put them back: 9 − 15 + 6 = 0, so it checks out.'],
      hi: ['समीकरण को **ax² + bx + c = 0** के रूप में लिखें। x² − 5x + 6 = 0 में a = 1, b = −5, c = 6 है।', 'विविक्तकर **D = b² − 4ac** = 25 − 24 = **1** निकालें। D > 0 है, इसलिए दो अलग-अलग वास्तविक मूल होंगे।', 'सूत्र **x = (−b ± √D) / 2a** लगाएँ = (5 ± 1) / 2।', 'इसलिए **x = 3 या x = 2**। वापस रखकर जाँचें: 9 − 15 + 6 = 0, उत्तर सही है।'],
      check: ['Your turn: what is the nature of the roots of 2x² + 3x + 5 = 0?', 'अब आप बताइए: 2x² + 3x + 5 = 0 के मूलों की प्रकृति क्या है?'], ref: 'NCERT Class 10 Mathematics · Ch 4 Quadratic Equations' },
    { re: /\bohm|resistan|current|voltage|resistor|series|parallel|circuit/, topic: 'Ohm’s law & resistors', sub: 'Science',
      en: ['Ohm’s law: the current through a conductor is proportional to the voltage across it, **V = I × R** (at constant temperature).', 'Example: a 12 V battery across a 4 Ω resistor gives **I = V / R = 12 / 4 = 3 A**.', 'In **series** resistances add: 4 Ω + 6 Ω = 10 Ω. In **parallel**, 1/Rp = 1/4 + 1/6, so Rp = **2.4 Ω**.', 'Tip: an ammeter goes in series; a voltmeter goes across (parallel to) the component.'],
      hi: ['ओम का नियम: किसी चालक में धारा उसके सिरों के विभवांतर के समानुपाती होती है, **V = I × R** (स्थिर ताप पर)।', 'उदाहरण: 12 V की बैटरी और 4 Ω का प्रतिरोधक हो तो **I = V / R = 12 / 4 = 3 A**।', '**श्रेणीक्रम** में प्रतिरोध जुड़ते हैं: 4 Ω + 6 Ω = 10 Ω। **पार्श्वक्रम** में 1/Rp = 1/4 + 1/6, इसलिए Rp = **2.4 Ω**।', 'ध्यान रखें: एमीटर श्रेणीक्रम में और वोल्टमीटर पार्श्वक्रम में लगता है।'],
      check: ['Your turn: find the current when 3 Ω and 6 Ω in parallel are connected to a 6 V cell.', 'अब आप: 3 Ω और 6 Ω पार्श्वक्रम में 6 V सेल से जुड़े हों तो धारा कितनी होगी?'], ref: 'NCERT Class 10 Science · Ch 11 Electricity' },
    { re: /photosynth|chlorophyll|stomata/, topic: 'Photosynthesis', sub: 'Science',
      en: ['Photosynthesis is how green plants make food: **6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂**, using sunlight and chlorophyll.', 'Light energy is absorbed by **chlorophyll** in the chloroplasts.', 'Water splits into hydrogen and oxygen; the **oxygen is released** through the stomata.', 'Carbon dioxide is reduced to **glucose**, stored as starch — that is why a leaf turns blue-black with iodine.'],
      hi: ['प्रकाश संश्लेषण वह प्रक्रिया है जिससे हरे पौधे भोजन बनाते हैं: **6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂**, सूर्य के प्रकाश और क्लोरोफिल की उपस्थिति में।', 'क्लोरोप्लास्ट में मौजूद **क्लोरोफिल** प्रकाश ऊर्जा को सोखता है।', 'पानी हाइड्रोजन और ऑक्सीजन में टूटता है; **ऑक्सीजन** रंध्रों से बाहर निकलती है।', 'कार्बन डाइऑक्साइड से **ग्लूकोज़** बनता है जो मंड (स्टार्च) के रूप में जमा होता है — इसलिए आयोडीन डालने पर पत्ती नीली-काली हो जाती है।'],
      check: ['Your turn: why is a plant kept in the dark before a starch test?', 'अब आप: स्टार्च परीक्षण से पहले पौधे को अँधेरे में क्यों रखते हैं?'], ref: 'NCERT Class 10 Science · Ch 5 Life Processes' },
    { re: /balanc|chemical equation/, topic: 'Balancing chemical equations', sub: 'Science',
      en: ['Write the skeletal equation: Fe + H₂O → Fe₃O₄ + H₂.', 'Start with the compound with the most atoms, Fe₃O₄. It has **4 O**, so put **4** before H₂O.', 'Now there are 8 H on the left, so put **4** before H₂. There are 3 Fe on the right, so put **3** before Fe.', 'Balanced: **3Fe + 4H₂O → Fe₃O₄ + 4H₂**. Count every atom on both sides to confirm — never change subscripts.'],
      hi: ['पहले कंकाली समीकरण लिखें: Fe + H₂O → Fe₃O₄ + H₂।', 'सबसे अधिक परमाणुओं वाले यौगिक Fe₃O₄ से शुरू करें। इसमें **4 O** हैं, इसलिए H₂O से पहले **4** लगाएँ।', 'अब बाईं ओर 8 H हैं, इसलिए H₂ से पहले **4** लगाएँ। दाईं ओर 3 Fe हैं, इसलिए Fe से पहले **3** लगाएँ।', 'संतुलित समीकरण: **3Fe + 4H₂O → Fe₃O₄ + 4H₂**। दोनों ओर परमाणु गिनकर जाँचें — सूत्र के अंक (subscript) कभी न बदलें।'],
      check: ['Your turn: balance Na + H₂O → NaOH + H₂.', 'अब आप: Na + H₂O → NaOH + H₂ को संतुलित कीजिए।'], ref: 'NCERT Class 10 Science · Ch 1 Chemical Reactions and Equations' },
    { re: /\b(sin|cos|tan|cosec|sec|cot)\b|trigonometr/, topic: 'Trigonometric ratios', sub: 'Mathematics',
      en: ['In a right triangle, for angle A: **sin A = opposite/hypotenuse**, **cos A = adjacent/hypotenuse**, **tan A = opposite/adjacent**.', 'If sin A = 3/5, take opposite = 3 and hypotenuse = 5.', 'By Pythagoras, adjacent = √(25 − 9) = **4**.', 'So **cos A = 4/5** and **tan A = 3/4**. Quick check: tan A = sin A ÷ cos A.'],
      hi: ['समकोण त्रिभुज में कोण A के लिए: **sin A = लंब/कर्ण**, **cos A = आधार/कर्ण**, **tan A = लंब/आधार**।', 'यदि sin A = 3/5 है, तो लंब = 3 और कर्ण = 5 मानें।', 'पाइथागोरस से आधार = √(25 − 9) = **4**।', 'इसलिए **cos A = 4/5** और **tan A = 3/4**। जाँच: tan A = sin A ÷ cos A।'],
      check: ['Your turn: if tan A = 5/12, find sin A.', 'अब आप: यदि tan A = 5/12 हो तो sin A ज्ञात कीजिए।'], ref: 'NCERT Class 10 Mathematics · Ch 8 Introduction to Trigonometry' },
    { re: /pythagor|hypotenuse|right[- ]angled/, topic: 'Pythagoras theorem', sub: 'Mathematics',
      en: ['In a right-angled triangle, **hypotenuse² = base² + perpendicular²**.', 'Example: a ladder reaches 12 m up a wall and its foot is 5 m from the wall.', 'Ladder² = 12² + 5² = 144 + 25 = **169**.', 'So the ladder is **√169 = 13 m** long.'],
      hi: ['समकोण त्रिभुज में **कर्ण² = आधार² + लंब²**।', 'उदाहरण: एक सीढ़ी दीवार पर 12 m ऊँचाई तक पहुँचती है और उसका पाया दीवार से 5 m दूर है।', 'सीढ़ी² = 12² + 5² = 144 + 25 = **169**।', 'इसलिए सीढ़ी की लंबाई **√169 = 13 m** है।'],
      check: ['Your turn: is a triangle with sides 7, 24 and 25 right-angled?', 'अब आप: क्या 7, 24 और 25 भुजाओं वाला त्रिभुज समकोण है?'], ref: 'NCERT Class 10 Mathematics · Ch 6 Triangles' },
    { re: /refraction|lens|mirror|focal|image formation/, topic: 'Lens & mirror formula', sub: 'Science',
      en: ['Use the lens formula **1/v − 1/u = 1/f** with the New Cartesian sign convention (measure from the optical centre; left of the lens is negative).', 'Example: object 30 cm in front of a convex lens with f = +20 cm, so u = −30 and f = +20.', '1/v = 1/20 + 1/(−30) = 1/60, so **v = +60 cm**.', 'Positive v means a **real, inverted** image on the other side; magnification m = v/u = **−2** (twice the size).'],
      hi: ['लेंस सूत्र **1/v − 1/u = 1/f** का प्रयोग नई कार्तीय चिह्न परिपाटी के साथ करें (प्रकाशिक केंद्र से मापें; बाईं ओर ऋणात्मक)।', 'उदाहरण: उत्तल लेंस (f = +20 cm) के सामने 30 cm पर वस्तु, अर्थात u = −30।', '1/v = 1/20 + 1/(−30) = 1/60, इसलिए **v = +60 cm**।', 'v धनात्मक है, इसलिए प्रतिबिंब **वास्तविक और उल्टा** है; आवर्धन m = v/u = **−2** (दोगुना बड़ा)।'],
      check: ['Your turn: where is the image if the object is at 2F of a convex lens?', 'अब आप: यदि वस्तु उत्तल लेंस के 2F पर हो तो प्रतिबिंब कहाँ बनेगा?'], ref: 'NCERT Class 10 Science · Ch 9 Light – Reflection and Refraction' },
    { re: /arithmetic progression|\bap\b|nth term|common difference/, topic: 'Arithmetic progressions', sub: 'Mathematics',
      en: ['An AP has a constant difference **d** between terms; the nth term is **aₙ = a + (n − 1)d**.', 'For 3, 8, 13, …: a = 3 and d = 8 − 3 = 5.', 'The 20th term is a₂₀ = 3 + 19 × 5 = **98**.', 'Sum of the first n terms: **Sₙ = n/2 [2a + (n − 1)d]**, so S₂₀ = 10 × (6 + 95) = **1,010**.'],
      hi: ['समांतर श्रेढ़ी में पदों का अंतर **d** स्थिर रहता है; n-वाँ पद **aₙ = a + (n − 1)d** होता है।', '3, 8, 13, … में a = 3 और d = 8 − 3 = 5।', '20वाँ पद a₂₀ = 3 + 19 × 5 = **98**।', 'पहले n पदों का योग **Sₙ = n/2 [2a + (n − 1)d]**, इसलिए S₂₀ = 10 × (6 + 95) = **1,010**।'],
      check: ['Your turn: which term of 7, 13, 19, … is 205?', 'अब आप: 7, 13, 19, … का कौन-सा पद 205 है?'], ref: 'NCERT Class 10 Mathematics · Ch 5 Arithmetic Progressions' },
    { re: /probabilit|\bdice?\b|\bcoin\b|cards?\b/, topic: 'Probability basics', sub: 'Mathematics',
      en: ['Probability = **favourable outcomes ÷ total outcomes**, when all outcomes are equally likely.', 'A die has 6 outcomes: 1, 2, 3, 4, 5, 6.', 'The primes among them are 2, 3 and 5 — **3 favourable** outcomes.', 'P(prime) = 3/6 = **1/2**. A probability always lies between 0 and 1.'],
      hi: ['प्रायिकता = **अनुकूल परिणाम ÷ कुल परिणाम**, जब सभी परिणाम समसंभावी हों।', 'पासे के 6 परिणाम हैं: 1, 2, 3, 4, 5, 6।', 'इनमें अभाज्य संख्याएँ 2, 3 और 5 हैं — **3 अनुकूल** परिणाम।', 'P(अभाज्य) = 3/6 = **1/2**। प्रायिकता हमेशा 0 और 1 के बीच होती है।'],
      check: ['Your turn: what is the probability of getting a sum of 7 with two dice?', 'अब आप: दो पासों को फेंकने पर योग 7 आने की प्रायिकता क्या है?'], ref: 'NCERT Class 10 Mathematics · Ch 14 Probability' },
    { re: /passive|active voice/, topic: 'Active and passive voice', sub: 'English',
      en: ['In the **active voice** the subject does the action: “Riya wrote the letter.”', 'For the **passive**, move the object to the front: “The letter …”', 'Use **be + past participle** in the same tense: wrote (past) → **was written**.', 'Add “by + doer” only if it matters: **“The letter was written by Riya.”**'],
      hi: ['**कर्तृवाच्य (active)** में कर्ता क्रिया करता है: “Riya wrote the letter.”', '**कर्मवाच्य (passive)** के लिए कर्म को आगे लाएँ: “The letter …”', 'उसी काल में **be + past participle** लगाएँ: wrote → **was written**।', 'ज़रूरत हो तो “by + कर्ता” जोड़ें: **“The letter was written by Riya.”**'],
      check: ['Your turn: make it passive — “The students are planting trees.”', 'अब आप: “The students are planting trees.” को passive में बदलिए।'], ref: 'CBSE English grammar · Active and passive voice' },
    { re: /french revolution|bastille|estates?\b/, topic: 'French Revolution — causes', sub: 'Social Science',
      en: ['Group the causes as **social, economic and political**.', 'Social: society had three **estates**, and the third estate (peasants, workers, the middle class) paid almost all the taxes.', 'Economic: wars had emptied the treasury, bread prices rose and Louis XVI tried to **raise taxes** in 1789.', 'Political: ideas of **liberty and equality** (Rousseau, Montesquieu) led the third estate to form the National Assembly; the **Bastille fell on 14 July 1789**.'],
      hi: ['कारणों को **सामाजिक, आर्थिक और राजनीतिक** समूहों में बाँटें।', 'सामाजिक: समाज तीन **एस्टेट** में बँटा था और तीसरे एस्टेट (किसान, मज़दूर, मध्यम वर्ग) पर लगभग सारे कर थे।', 'आर्थिक: युद्धों से ख़ज़ाना खाली था, रोटी महँगी हुई और 1789 में लुई सोलहवें ने **कर बढ़ाने** की कोशिश की।', 'राजनीतिक: **स्वतंत्रता और समानता** के विचारों (रूसो, मॉन्टेस्क्यू) से तीसरे एस्टेट ने नेशनल असेंबली बनाई; **14 जुलाई 1789** को बास्तील का पतन हुआ।'],
      check: ['Your turn: what was the role of the middle class in the revolution?', 'अब आप: क्रांति में मध्यम वर्ग की क्या भूमिका थी?'], ref: 'NCERT Class 9 History · Ch 1 The French Revolution' },
    { re: /fraction|denominator|numerator/, topic: 'Adding fractions', sub: 'Mathematics',
      en: ['To add fractions with different denominators, first make the denominators equal using the **LCM**.', 'Example: 2/3 + 3/4. The LCM of 3 and 4 is **12**.', '2/3 = 8/12 and 3/4 = 9/12.', 'Add the numerators: 8/12 + 9/12 = **17/12 = 1 5/12**.'],
      hi: ['अलग हर वाली भिन्नों को जोड़ने के लिए पहले **LCM** से हर बराबर करें।', 'उदाहरण: 2/3 + 3/4। 3 और 4 का LCM **12** है।', '2/3 = 8/12 और 3/4 = 9/12।', 'अंश जोड़ें: 8/12 + 9/12 = **17/12 = 1 5/12**।'],
      check: ['Your turn: 5/6 − 1/4 = ?', 'अब आप: 5/6 − 1/4 = ?'], ref: 'NCERT Mathematics · Fractions' },
    { re: /newton|inertia|momentum|\bforce\b|acceleration/, topic: 'Newton’s laws of motion', sub: 'Science',
      en: ['Newton’s **second law**: force = mass × acceleration, **F = m × a**.', 'A 1,200 kg car goes from 0 to 20 m/s in 10 s, so a = 20/10 = **2 m/s²**.', 'Force needed: F = 1,200 × 2 = **2,400 N**.', 'First law (inertia): no net force means no change in motion. Third law: every action has an equal and opposite reaction.'],
      hi: ['न्यूटन का **दूसरा नियम**: बल = द्रव्यमान × त्वरण, **F = m × a**।', '1,200 kg की कार 10 s में 0 से 20 m/s पर पहुँचती है, तो a = 20/10 = **2 m/s²**।', 'आवश्यक बल: F = 1,200 × 2 = **2,400 N**।', 'पहला नियम (जड़त्व): कुल बल शून्य हो तो गति नहीं बदलती। तीसरा नियम: हर क्रिया की बराबर और विपरीत प्रतिक्रिया होती है।'],
      check: ['Your turn: why do we fall forward when a moving bus stops suddenly?', 'अब आप: चलती बस अचानक रुकने पर हम आगे क्यों गिरते हैं?'], ref: 'NCERT Class 9 Science · Ch 8 Force and Laws of Motion' },
    { re: /mitochondri|organelle|powerhouse|nucleus|\bcell\b/, topic: 'Cell organelles', sub: 'Science',
      en: ['The cell is the basic unit of life; organelles are its departments.', '**Mitochondria** release energy from food during respiration and store it as **ATP** — the “powerhouse of the cell”.', 'The **nucleus** holds DNA and controls the cell; **ribosomes** make proteins; **chloroplasts** (plants only) carry out photosynthesis.', 'Plant cells also have a cell wall and a large vacuole; animal cells do not.'],
      hi: ['कोशिका जीवन की मूल इकाई है; कोशिकांग इसके अलग-अलग विभाग हैं।', '**माइटोकॉन्ड्रिया** श्वसन में भोजन से ऊर्जा मुक्त करके **ATP** के रूप में संचित करते हैं — इसलिए इन्हें “कोशिका का बिजलीघर” कहते हैं।', '**केंद्रक** में DNA होता है और यह कोशिका को नियंत्रित करता है; **राइबोसोम** प्रोटीन बनाते हैं; **क्लोरोप्लास्ट** (केवल पौधों में) प्रकाश संश्लेषण करते हैं।', 'पादप कोशिका में कोशिका भित्ति और बड़ी रिक्तिका होती है; जंतु कोशिका में नहीं।'],
      check: ['Your turn: why are mitochondria called semi-autonomous?', 'अब आप: माइटोकॉन्ड्रिया को अर्ध-स्वायत्त क्यों कहते हैं?'], ref: 'NCERT Class 9 Science · Ch 5 The Fundamental Unit of Life' },
    { re: /interest|percent|profit|loss|discount/, topic: 'Simple interest & percentage', sub: 'Mathematics',
      en: ['**Simple interest = P × R × T / 100** — principal, rate per year, time in years.', 'Example: ₹12,000 at 8% a year for 3 years.', 'SI = 12,000 × 8 × 3 / 100 = **₹2,880**.', 'Amount = P + SI = **₹14,880**.'],
      hi: ['**साधारण ब्याज = P × R × T / 100** — मूलधन, वार्षिक दर, वर्षों में समय।', 'उदाहरण: ₹12,000, 8% वार्षिक दर पर 3 वर्ष के लिए।', 'ब्याज = 12,000 × 8 × 3 / 100 = **₹2,880**।', 'मिश्रधन = मूलधन + ब्याज = **₹14,880**।'],
      check: ['Your turn: in how many years will ₹5,000 earn ₹1,200 at 6%?', 'अब आप: ₹5,000 पर 6% दर से ₹1,200 ब्याज कितने वर्षों में मिलेगा?'], ref: 'NCERT Mathematics · Comparing Quantities' },
  ];
  const SUGG = { Mathematics: ['How do I find the roots of a quadratic equation?', 'If sin A = 3/5, how do I find tan A?', 'How do I find the 20th term of an AP?', 'What is the probability of getting a prime on a die?'], Science: ['How do resistors in parallel work?', 'Explain photosynthesis step by step', 'How do I balance Fe + H₂O → Fe₃O₄ + H₂?', 'How do I use the lens formula?'], English: ['How do I change active voice to passive?'], 'Social Science': ['What were the causes of the French Revolution?'] };

  /* ------------------------------------------------------------- homework */
  const OBJECTIVE = ['Worksheet', 'Practice set', 'MCQ quiz'];
  const TYPES_BY = { math: ['Practice set', 'Worksheet', 'MCQ quiz'], sci: ['Worksheet', 'Lab record', 'MCQ quiz', 'Project'], eng: ['Essay / writing', 'Reading log', 'Worksheet'], hin: ['Essay / writing', 'Worksheet'], ss: ['Project', 'Worksheet', 'MCQ quiz'], com: ['Practice set', 'Worksheet'], cs: ['Practice set', 'Project'], gen: ['Worksheet'] };
  const MAXM = { Worksheet: 20, 'Practice set': 20, 'MCQ quiz': 10, Project: 25, 'Essay / writing': 10, 'Lab record': 15, 'Reading log': 5 };
  const ESSAY = { eng: ['Letter to the editor on plastic-free campuses', 'Diary entry — my first day at a new school', 'Article — screen time and teenagers', 'Story completion — “The door creaked open…”'], hin: ['निबंध — मेरा प्रिय त्योहार', 'पत्र — विद्यालय में पुस्तकालय की माँग', 'अनुच्छेद — जल संरक्षण'] };
  const typesFor = (g, subject, ch) => { const fam = family(subject); const gi = V.gradeIndex(g); if (subject === 'Sanskrit') return ['Worksheet']; let t = (TYPES_BY[fam] || TYPES_BY.gen).slice(); if (gi < 8) { t = t.filter((x) => x !== 'Lab record'); if (fam === 'cs') t = ['Worksheet', 'MCQ quiz']; } if (ch && /Grammar|Writing|Notice|Letter|Diary|Debate|Tenses|Voice|Speech|लेखन|व्याकरण/.test(ch)) t = t.filter((x) => x !== 'Reading log'); return t.length ? t : ['Worksheet']; };
  const hwTitle = (type, ch, fam, r) => ({ Worksheet: `Worksheet — ${ch}`, 'Practice set': `Practice set — ${ch}`, 'MCQ quiz': `Quick quiz — ${ch}`, 'Lab record': `Lab record — ${ch}`, 'Reading log': `Reading log — ${ch}`, Project: fam === 'cs' ? `Project — ${r.pick(['library tracker', 'marks analyser', 'quiz game'])} in Python` : fam === 'ss' ? `Project — ${ch} (poster + 2-min talk)` : `Project — working model on ${ch}`, 'Essay / writing': fam === 'hin' ? r.pick(ESSAY.hin) : `Writing — ${r.pick(ESSAY.eng)}` })[type];
  const hwOv = () => V.kv('lmsHwOv', {});
  const dayKey = () => V.iso(V.today).replace(/-/g, '').slice(2);
  function sectionHw(sid, g, sec, total) {
    if (V.gradeIndex(g) < 5 || !total) return [];
    const key = `${sid}|${g}|${sec}`; const r = V.seeded(V.hash('hw|' + key + '|' + dayKey())); const subs = acadSubjects(g);
    const n = 2 + (r.chance(0.45) ? 1 : 0); const used = new Set(); const out = []; const ovs = hwOv();
    for (let k = 0; k < n; k++) {
      let subject = r.pick(subs); let guard = 0; while (used.has(subject) && guard++ < 8) subject = r.pick(subs); used.add(subject);
      const fam = family(subject); const cov = coverageOf(sid, g, subject); const ch = cov.chs[Math.max(0, Math.floor(cov.done) - (k % 2))];
      const type = r.pick(typesFor(g, subject, ch));
      let off = r.int(-4, 6); let due = V.addDays(V.today, off); if (due.getDay() === 0) { due = V.addDays(due, 1); off++; }
      const rate = off < 0 ? V.clamp(r.gauss(0.87, 0.07), 0.55, 1) : off === 0 ? V.clamp(r.gauss(0.72, 0.1), 0.4, 0.95) : V.clamp(0.62 - off * 0.08 + r.gauss(0, 0.08), 0.05, 0.85);
      const id = `hw-${sid}-${g}${sec}-${k}-${dayKey()}`; const ov = ovs[id] || {};
      const objective = OBJECTIVE.includes(type);
      const submitted = Math.min(total, Math.round(total * rate) + (ov.extra || 0));
      const ck0 = off < 0 ? (objective ? (r.chance(0.5) ? submitted : 0) : Math.round(submitted * r.float(0.3, 1))) : 0;
      const t = teacherFor(sid, g, subject);
      out.push({ id, schoolId: sid, grade: g, section: sec, subject, chapter: ch, type, title: hwTitle(type, ch, fam, r), assigned: V.iso(V.addDays(due, -r.int(3, 7))), due: V.iso(due), max: MAXM[type], total, submitted, checked: Math.min(submitted, ov.checked != null ? ov.checked : ck0), objective, flaggedN: objective ? 0 : Math.max(1, Math.round(submitted * r.float(0.03, 0.12))), scanned: objective || (ov.scanned != null ? ov.scanned : r.chance(0.4)), attach: r.chance(0.55), teacher: t ? t.name : 'Subject teacher', remindedAt: ov.remindedAt || null, derived: true });
    }
    return out;
  }
  const classSizes = () => V.countBy(V.db.all('students'), (s) => (s.status === 'Active' ? `${s.schoolId}|${s.grade}|${s.section}` : '_'));
  function allHomework(sizes) {
    sizes = sizes || classSizes(); const out = [];
    scopeSchools().forEach((sc) => V.sectionsOf(sc.id).forEach((x) => out.push(...sectionHw(sc.id, x.grade, x.section, sizes[`${sc.id}|${x.grade}|${x.section}`]))));
    V.db.scope('homework').forEach((h) => out.unshift(Object.assign({}, h, { total: sizes[`${h.schoolId}|${h.grade}|${h.section}`] || h.total, derived: false })));
    return out;
  }
  function patchHw(h, p) {
    if (h.derived) { const o = hwOv(); const cur = o[h.id] || {}; if (p.add) cur.extra = (cur.extra || 0) + p.add; if (p.checked != null) cur.checked = p.checked; if (p.scanned != null) cur.scanned = p.scanned; if (p.remindedAt) cur.remindedAt = p.remindedAt; o[h.id] = cur; V.save(); }
    else { const rec = V.db.get('homework', h.id); if (!rec) return; if (p.add) rec.submitted = Math.min(h.total, (rec.submitted || 0) + p.add); if (p.checked != null) rec.checked = p.checked; if (p.scanned != null) rec.scanned = p.scanned; if (p.remindedAt) rec.remindedAt = p.remindedAt; V.save(); }
  }
  function hwStudents(h) {
    const list = V.studentsOf(h.schoolId, h.grade, h.section); const pastDue = h.due < V.iso(V.today);
    const ranked = V.sortBy(list, (s) => (V.hash(h.id + s.id) % 1000) / 1000 + s.risk / 160);
    const subs = ranked.slice(0, h.submitted);
    const flagged = new Set(h.objective || !h.scanned ? [] : V.sortBy(subs, (s) => V.hash('f' + h.id + s.id)).slice(0, h.flaggedN).map((s) => s.id));
    return V.sortBy(ranked.map((s, i) => {
      const r = V.seeded(V.hash(h.id + '|' + s.id)); const sub = i < h.submitted; const late = sub && r.chance(0.12) && h.due <= V.iso(V.today);
      const score = sub && i < h.checked ? Math.round(V.clamp((s.score / 100) * h.max + r.gauss(0, h.max * 0.09), h.max * 0.2, h.max)) : null;
      const f = flagged.has(s.id) ? { kind: r.pick(['Likely AI-generated text', 'High similarity with web sources', 'Matches a classmate’s submission']), sim: r.int(41, 86) } : null;
      return { s, status: sub ? (late ? 'Submitted late' : 'Submitted') : pastDue ? 'Missing' : 'Pending', score, flag: f };
    }), (x) => x.s.roll);
  }
  const HW_TONE = { Submitted: 'good', 'Submitted late': 'warn', Pending: 'neutral', Missing: 'bad' };
  V.homeworkFor = (st) => {
    if (typeof st === 'string') st = V.db.get('students', st);
    if (!st) return [];
    const total = V.studentsOf(st.schoolId, st.grade, st.section).length;
    const list = [...V.db.where('homework', (h) => h.schoolId === st.schoolId && h.grade === st.grade && h.section === st.section).map((h) => Object.assign({}, h, { total, derived: false })), ...sectionHw(st.schoolId, st.grade, st.section, total)];
    return V.sortBy(list, (h) => h.due, -1).map((h) => { const me = hwStudents(h).find((x) => x.s.id === st.id) || { status: 'Pending', score: null }; return { id: h.id, subject: h.subject, title: h.title, due: h.due, type: h.type, maxMarks: h.max, score: me.score, status: me.score != null ? `Checked · ${me.score}/${h.max}` : me.status }; });
  };

  /* ---------------------------------------------------------------- seed */
  function seed() {
    const sizes = classSizes();
    if (!V.db.has('lessonPlans')) {
      const r = V.seeded(81201); const out = []; const ST = ['Approved', 'Approved', 'Submitted', 'Draft'];
      V.schools().forEach((sc) => { for (let i = 0; i < 4; i++) { const g = r.pick(sc.grades.filter((x) => V.gradeIndex(x) >= 3)); const sub = r.pick(acadSubjects(g)); const cov = coverageOf(sc.id, g, sub); const t = teacherFor(sc.id, g, sub); out.push({ id: `lp-${sc.id}-${i + 1}`, schoolId: sc.id, grade: g, section: 'ABC'[i % sc.sections], subject: sub, chapter: cov.next, dur: r.pick([40, 40, 35, 80]), by: t ? t.name : 'Subject teacher', at: V.at(r.int(8, 17), r.int(0, 59), -r.int(0, 9)), status: ST[i], ai: r.chance(0.7) }); } });
      V.db.set('lessonPlans', out);
    }
    if (!V.db.has('homework')) {
      const r = V.seeded(81202); const out = [];
      V.schools().forEach((sc) => { const g = r.pick(sc.grades.filter((x) => V.gradeIndex(x) >= 6)); const sec = 'ABC'[r.int(0, sc.sections - 1)]; const sub = r.pick(acadSubjects(g)); const fam = family(sub); const cov = coverageOf(sc.id, g, sub); const type = r.pick(typesFor(g, sub, cov.next)); const total = sizes[`${sc.id}|${g}|${sec}`] || 25; const t = teacherFor(sc.id, g, sub);
        out.push({ id: `hwc-${sc.id}-1`, schoolId: sc.id, grade: g, section: sec, subject: sub, chapter: cov.next, type, title: hwTitle(type, cov.next, fam, r), assigned: V.iso(V.today), due: V.iso(V.addDays(V.today, 3)), max: MAXM[type], total, submitted: Math.round(total * 0.18), checked: 0, objective: OBJECTIVE.includes(type), flaggedN: OBJECTIVE.includes(type) ? 0 : 2, scanned: OBJECTIVE.includes(type), attach: true, teacher: t ? t.name : 'Subject teacher', notes: 'Attempt all questions in the notebook; upload a clear photo.', remindedAt: null }); });
      V.db.set('homework', out);
    }
    if (!V.db.has('liveClasses')) {
      const r = V.seeded(81203); const out = []; const KINDS = ['Remedial', 'Doubt clearing', 'Enrichment', 'Make-up class'];
      const now = V.nowAt(); const nowMin = now.getHours() * 60 + now.getMinutes();
      V.schools().forEach((sc) => {
        const gs = sc.grades.filter((x) => V.gradeIndex(x) >= 5);
        const mk = (off, time, dur, extra) => { const g = r.pick(gs); const sub = r.pick(acadSubjects(g)); const cov = coverageOf(sc.id, g, sub); const t = teacherFor(sc.id, g, sub); const sec = r.chance(0.3) ? 'All' : 'ABC'[r.int(0, sc.sections - 1)]; const total = sec === 'All' ? V.studentsOf(sc.id, g).length : sizes[`${sc.id}|${g}|${sec}`] || 25; const kind = g === '10' || g === '12' ? r.pick(['Board revision', 'Doubt clearing']) : r.pick(KINDS); const rec = { id: `lc-${sc.id}-${out.length + 1}`, schoolId: sc.id, grade: g, section: sec, subject: sub, topic: cov.chs[Math.max(0, Math.floor(cov.done) - (off < 0 ? 1 : 0))], kind, teacherId: t ? t.id : null, date: V.iso(V.addDays(V.today, off)), time, dur, total, joined: off < 0 ? Math.round(total * V.clamp(r.gauss(0.8, 0.09), 0.45, 1)) : 0, rec: off < 0 ? { mins: dur - r.int(2, 6), views: r.int(8, 60), watch: r.int(48, 92) } : null, link: `live.aranya.example/${sc.code.toLowerCase()}-${r.digits(4)}` }; Object.assign(rec, extra || {}); out.push(rec); };
        for (let i = 1; i <= 5; i++) mk(-i - (i > 3 ? 1 : 0), r.pick(['16:00', '16:30', '17:00', '18:00']), r.pick([40, 45, 60]));
        const liveStart = Math.max(7 * 60, nowMin - r.int(4, 38)); mk(0, `${String(Math.floor(liveStart / 60)).padStart(2, '0')}:${String(liveStart % 60).padStart(2, '0')}`, 60, { joined: 0 });
        mk(0, nowMin < 17 * 60 ? '17:30' : '20:00', 45); mk(1, '16:30', 45); mk(2, '10:00', 60); mk(r.int(3, 5), '17:00', 40);
      });
      V.db.set('liveClasses', out);
    }
    if (!V.db.has('lmsContent')) {
      const r = V.seeded(81204); const out = []; const KIND = [['Video', 30], ['Notes', 22], ['Worksheet', 22], ['Simulation', 10], ['Presentation', 16]];
      const SIMS = { Electricity: 'Ohm’s law virtual lab', 'Light – Reflection and Refraction': 'Ray-optics bench simulation', Motion: 'Distance–time graph simulator', 'Acids, Bases and Salts': 'Virtual pH and titration lab', Fractions: 'Fraction wall explorer', 'Introduction to Trigonometry': 'Unit-circle and ratios explorer', 'Current Electricity': 'Kirchhoff’s laws circuit builder', 'Oscillations': 'Simple pendulum lab' };
      const pool = []; ['6', '7', '8', '9', '10', '11', '12', '3', '4', '5'].forEach((g) => acadSubjects(g).forEach((s) => pool.push([g, s])));
      for (let i = 0; i < 56; i++) {
        const [g, sub] = r.pick(pool); const chs = chaptersFor(g, sub); const ch = r.pick(chs.slice(0, Math.ceil(chs.length * 0.8))); let kind = r.weighted(KIND); if (kind === 'Simulation' && !SIMS[ch]) kind = 'Video';
        const len = kind === 'Video' ? r.int(5, 14) : kind === 'Notes' ? r.int(4, 12) : kind === 'Worksheet' ? r.pick([10, 15, 20]) : kind === 'Presentation' ? r.int(14, 28) : r.int(10, 20);
        const title = kind === 'Simulation' ? SIMS[ch] : kind === 'Video' ? `${ch} — ${len}-minute explainer` : kind === 'Notes' ? `${ch} — revision notes` : kind === 'Worksheet' ? `${ch} — practice worksheet` : `${ch} — teaching deck`;
        out.push({ id: `ct-${i + 1}`, schoolId: null, grade: g, subject: sub, chapter: ch, title, kind, len, views: r.int(40, 1900), rating: +r.float(3.9, 4.9).toFixed(1), src: r.weighted([['Academic cell', 50], ['NCERT / DIKSHA', 30], ['Vidyora AI', 20]]), by: 'Group academic cell', added: V.iso(V.addDays(V.today, -r.int(3, 200))) });
      }
      V.schools().forEach((sc, si) => { for (let i = 0; i < 3; i++) { const g = r.pick(sc.grades.filter((x) => V.gradeIndex(x) >= 3)); const sub = r.pick(acadSubjects(g)); const ch = r.pick(chaptersFor(g, sub)); const t = teacherFor(sc.id, g, sub); out.push({ id: `ct-${sc.id}-${i + 1}`, schoolId: sc.id, grade: g, subject: sub, chapter: ch, title: `${ch} — ${['class notes', 'worked examples', 'mind map'][i]}`, kind: i === 2 ? 'Presentation' : 'Notes', len: r.int(3, 9), views: r.int(20, 260), rating: +r.float(4, 4.9).toFixed(1), src: 'Teacher-made', by: t ? t.name : 'Teacher', added: V.iso(V.addDays(V.today, -r.int(1, 60 + si))) }); } });
      V.db.set('lmsContent', out);
    }
    if (!V.db.has('tutorDoubts')) {
      const r = V.seeded(81205); const out = [];
      V.schools().forEach((sc) => {
        const gs = sc.grades.filter((x) => V.gradeIndex(x) >= 6);
        r.sample(KB, 7).forEach((k, i) => { const g = sc.id === 'lko' ? r.pick(['3', '4', '5']) : k.topic === 'Adding fractions' ? r.pick(['6', '7']) : k.sub === 'Mathematics' || k.sub === 'Science' ? r.pick(['9', '10', '10']) : r.pick(gs); out.push({ id: `td-${sc.id}-${i + 1}`, schoolId: sc.id, grade: g, subject: k.sub === 'Science' && V.gradeIndex(g) >= 13 ? 'Physics' : k.sub, topic: k.topic, n: r.int(6, 42), open: r.int(0, 5), last: Date.now() - r.int(5, 2800) * 60e3 }); });
      });
      V.db.set('tutorDoubts', out);
    }
  }

  /* ------------------------------------------------------------- CSS */
  V.css(M, `
    .lms-cov{position:relative;height:8px;border-radius:6px;background:var(--panel-3);width:92px;flex:none}
    .lms-nw{white-space:nowrap}
    .lms-cov>i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:var(--s1);animation:progIn .9s var(--ease-out) both;transform-origin:left}
    .lms-cov>i.bad{background:var(--bad)}.lms-cov>i.warn{background:#f2a600}.lms-cov>i.good{background:var(--good)}
    .lms-cov>em{position:absolute;top:-4px;bottom:-4px;width:2px;border-radius:2px;background:var(--ink);opacity:.55}
    .lms-gen .seg{width:100%}.lms-gen .seg button{flex:1}
    .lms-doc-h{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--line)}
    .lms-doc-h b{font-size:18px;font-weight:640;letter-spacing:-.015em;display:block}
    .lms-doc-h span{color:var(--ink-3);font-size:13px}
    .lms-doc h4{font-size:13px;font-weight:640;margin:18px 0 7px;color:var(--ink)}
    .lms-doc ol,.lms-doc ul{margin:0;padding-left:18px;color:var(--ink-2);font-size:13.5px;line-height:1.65}
    .lms-doc li+li{margin-top:3px}
    .lms-doc p{color:var(--ink-2);font-size:13.5px;line-height:1.6}
    .lms-doc li b,.lms-doc p b{color:var(--ink);font-weight:600}
    .lms-flow{display:grid;grid-template-columns:auto auto 1fr;gap:9px 14px;font-size:13.5px;align-items:baseline;color:var(--ink-2)}
    .lms-flow b{font-weight:620;color:var(--ink)}
    .lms-flow .m{color:var(--ink-3);font-variant-numeric:tabular-nums;white-space:nowrap}
    .lms-out .ai-text{min-height:80px}
    .lms-ws-h{display:grid;grid-template-columns:1fr auto;gap:6px 18px;padding-bottom:12px;border-bottom:1px solid var(--line);font-size:13px;color:var(--ink-2)}
    .lms-ws-h b{font-size:16px;font-weight:640;color:var(--ink)}
    .lms-ws h5{font-size:12.5px;font-weight:620;color:var(--ink-3);margin:18px 0 4px}
    .lms-q{display:grid;grid-template-columns:26px 1fr auto;gap:4px 8px;padding:7px 0;font-size:13.5px;color:var(--ink);line-height:1.5}
    .lms-q .n{font-weight:640}.lms-q .mk{color:var(--ink-3);font-size:12px;white-space:nowrap}
    .lms-opts{grid-column:2;display:grid;grid-template-columns:1fr 1fr;gap:2px 18px;color:var(--ink-2)}
    .lms-key{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line-2);font-size:13px;color:var(--ink-2)}
    .lms-key li{margin:3px 0}
    .lms-chat{height:420px;overflow-y:auto;display:flex;flex-direction:column;gap:14px;padding:4px 2px 8px}
    .lms-m{max-width:88%;font-size:13.5px;line-height:1.6;animation:rise .35s var(--ease-out) both}
    .lms-m.me{align-self:flex-end;background:var(--ink);color:var(--panel);padding:10px 14px;border-radius:16px 16px 4px 16px}
    .lms-m.ai{align-self:flex-start;display:flex;gap:10px;align-items:flex-start}
    .lms-m.ai .bub{background:var(--panel-2);padding:12px 14px;border-radius:4px 16px 16px 16px;color:var(--ink-2);min-width:0}
    .lms-m.ai .bub b{color:var(--ink);font-weight:600}
    .lms-steps{margin:8px 0 0;padding:0;list-style:none;counter-reset:st}
    .lms-steps li{counter-increment:st;position:relative;padding-left:30px;margin:9px 0}
    .lms-steps li::before{content:counter(st);position:absolute;left:0;top:1px;width:21px;height:21px;border-radius:50%;background:var(--panel);font-size:11px;font-weight:650;display:grid;place-items:center;color:var(--ink)}
    .lms-ref{font-size:12px;color:var(--ink-3);margin-top:8px;display:flex;align-items:center;gap:6px}
    .lms-in{display:flex;gap:8px;align-items:center;background:var(--panel-2);border-radius:16px;padding:6px 6px 6px 14px;margin-top:12px}
    .lms-in input{flex:1;border:0;background:none;outline:none;font-size:14px;height:36px;min-width:0}
    .lms-sugg{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    .lms-sugg .chip{height:30px;font-size:12px}
    .lms-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px}
    .lms-tile{background:var(--panel-2);border-radius:14px;padding:12px 8px;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;text-align:center;color:var(--ink-2)}
    .lms-tile.off{opacity:.45}
    .lms-kind{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:10px;background:var(--panel-2);color:var(--ink-2);flex:none}
  `);

  /* ------------------------------------------------------------ helpers */
  const clsLabel = (g, sec) => (sec && sec !== 'All' ? V.fmt.cls(g, sec) : V.fmt.grade(g) + (sec === 'All' ? ' (all sections)' : ''));
  const dueLabel = (d) => { const n = V.daysBetween(V.today, d); return n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n > 1 ? `In ${n} days` : `${-n} day${n === -1 ? '' : 's'} ago`; };
  const pctTone = (p) => (p < 0.7 ? 'bad' : p < 0.85 ? 'warn' : 'good');
  const gradesInScope = () => { const s = new Set(); scopeSchools().forEach((sc) => sc.grades.forEach((g) => s.add(g))); return V.GRADES.filter((g) => s.has(g)); };
  const KIND_ICON = { Video: 'play', Notes: 'file', Worksheet: 'clipboard-check', Simulation: 'flask', Presentation: 'layers' };
  const isLive = (l) => { if (l.ended) return false; if (l.started) return true; if (l.date !== V.iso(V.today)) return false; const [h, m] = l.time.split(':').map(Number); const now = V.nowAt(); const n = now.getHours() * 60 + now.getMinutes(); return n >= h * 60 + m && n < h * 60 + m + l.dur; };
  const liveStatus = (l) => (l.ended ? 'Completed' : isLive(l) ? 'Live' : l.date < V.iso(V.today) || (l.date === V.iso(V.today) && (() => { const [h, m] = l.time.split(':').map(Number); const now = V.nowAt(); return now.getHours() * 60 + now.getMinutes() >= h * 60 + m + l.dur; })()) ? 'Completed' : 'Scheduled');
  const tname = (id) => { const s = id && V.db.get('staff', id); return s ? s.name : 'Teacher'; };

  /* lesson plan → html */
  function makePlan(inp) {
    const { grade: g, subject: sub, chapter: C } = inp; const dur = +inp.dur || 40; const fam = family(sub) === 'cs' && V.gradeIndex(g) < 8 ? 'csj' : family(sub);
    const chs = chaptersFor(g, sub); const idx = Math.max(0, chs.indexOf(C)) + 1;
    const hk = HOOKS[C] || famHook(fam, C); const obj = (OBJ[fam] || OBJ.sci)(C);
    const split = [0.1, 0.2, 0.3, 0.25, 0.15].map((f) => Math.max(3, Math.round(f * dur))); split[3] += dur - V.sum(split);
    const flow = [['Engage', hk.engage], ['Explore', hk.explore], ['Explain', hk.explain], ['Elaborate', hk.elaborate], ['Evaluate', fam === 'hin' ? 'निकास-पर्ची: तीन छोटे प्रश्न; उत्तरों के आधार पर अगले दिन समूह बदलें।' : 'Exit ticket: three quick questions on mini-whiteboards; regroup tomorrow based on responses.']];
    const qs = questionsFor(g, sub, C, V.hash(`lp|${g}|${sub}|${C}`), 4, ['MCQ', 'Short answer', 'Fill in the blanks', 'Assertion–Reason'], 'Standard').slice(0, 3);
    const cbe = questionsFor(g, sub, C, V.hash(`lpc|${C}`), 2, ['Case-based', 'Assertion–Reason'], 'Challenge')[0];
    const title = `${V.fmt.grade(g)} · ${sub} · ${C}`;
    const html = `<div class="lms-doc-h"><div><b>${V.esc(C)}</b><span>${V.esc(V.fmt.grade(g))} · ${V.esc(sub)} · Chapter ${idx} of ${chs.length} · ${dur} minutes${dur >= 70 ? ' (double period)' : ''}</span></div><div class="row wrap gap-s">${V.ui.badge('NCERT-aligned', 'info')}${V.ui.badge('5E model', 'neutral')}${V.ui.badge('NEP 2020 · competency-based', 'brand')}</div></div>
      <div class="grid g2" style="gap:28px">
        <div>
          <h4>Learning objectives</h4><ol>${obj.map((o) => `<li>${V.esc(o)}</li>`).join('')}</ol>
          <h4>Lesson flow</h4><div class="lms-flow">${flow.map(([p, t], i) => `<b>${p}</b><span class="m">${split[i]} min</span><span>${V.esc(t)}</span>`).join('')}</div>
          <h4>Likely misconception</h4><p>${V.esc(hk.mis)}</p>
        </div>
        <div>
          <h4>Activity</h4><p>${V.esc(hk.explore)} <b>Materials:</b> ${V.esc(hk.lab)}.</p>
          <h4>Assessment</h4><ul>${qs.map((q) => `<li>${V.esc(q.q)}${q.t === 'MCQ' && q.o ? ` <span class="muted">(${q.o.map(V.esc).join(' / ')})</span>` : ''}</li>`).join('')}${cbe ? `<li><b>Competency question:</b> ${V.esc(cbe.q.length > 210 ? cbe.q.slice(0, 207) + '…' : cbe.q)}</li>` : ''}<li><b>Success criteria:</b> ${fam === 'hin' ? 'कम से कम 80% विद्यार्थी निकास-पर्ची के 2 प्रश्न सही करें।' : 'at least 80% of students answer two of three exit questions correctly.'}</li></ul>
          <h4>Differentiation</h4><ul><li><b>Support:</b> ${fam === 'hin' ? 'चित्र-आधारित शब्द-कार्ड, साथी-सहायता और सरल प्रश्न।' : 'worked example on a cue card, visual organiser and a peer buddy; CWSN learners get large-print sheets and 10 extra minutes.'}</li><li><b>Core:</b> ${fam === 'hin' ? 'पाठ्यपुस्तक के प्रश्न 1–4।' : `NCERT in-text questions and exercise ${idx}.1 Q1–4.`}</li><li><b>Stretch:</b> ${fam === 'math' ? 'one HOTS problem from the NCERT exemplar plus an olympiad-style puzzle.' : fam === 'sci' ? 'design a variation of the experiment and predict the result before testing.' : fam === 'hin' ? 'पाठ पर आधारित एक रचनात्मक लेखन।' : 'a short evidence-based argument using one extra source.'}</li></ul>
          <h4>Homework</h4><ul><li>${fam === 'hin' ? `पाठ “${V.esc(C)}” के प्रश्न-अभ्यास 1–5 लिखें।` : `NCERT exercise ${idx}.${1 + (V.hash(C) % 2)}: Q1–${4 + (V.hash(C) % 4)}.`}</li><li>${fam === 'sci' ? `Find one example of ${V.esc(C.toLowerCase())} at home and explain it in 5 lines with a sketch.` : fam === 'math' ? 'Make one word problem from your own life and solve it.' : fam === 'hin' ? 'पाठ के संदेश पर 60–80 शब्दों का अनुच्छेद।' : 'Write a 100-word reflection connecting the lesson to something you saw this week.'}</li></ul>
          <h4>Resources</h4><ul><li>NCERT textbook — Chapter ${idx}${fam === 'sci' || fam === 'math' ? ' and the NCERT exemplar' : ''}</li><li>Vidyora content library: explainer video, revision notes${HOOKS[C] && fam === 'sci' ? ' and a virtual lab' : ''}</li><li>${V.esc(ART[fam] || ART.sci)}</li></ul>
        </div>
      </div>`;
    return { title, html };
  }
  const PRINT_CSS = '.lms-doc-h{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:10px}.lms-doc-h b{font-size:18px;display:block}.lms-doc-h span{color:#555}.badge{display:none}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px}h4{margin:14px 0 6px;font-size:13px}ol,ul{margin:0;padding-left:18px;line-height:1.6}.lms-flow{display:grid;grid-template-columns:auto auto 1fr;gap:6px 12px}.lms-flow .m{color:#666}.lms-ws-h{display:grid;grid-template-columns:1fr auto;gap:4px 14px;border-bottom:2px solid #111;padding-bottom:10px}.lms-ws-h b{font-size:16px}h5{font-size:12px;color:#555;margin:14px 0 4px}.lms-q{display:grid;grid-template-columns:24px 1fr auto;gap:2px 8px;padding:6px 0}.lms-opts{grid-column:2;display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;color:#333}.lms-q .mk{color:#777;font-size:11px}.lms-key{page-break-before:always}';

  function worksheetHtml(ws, withKey) {
    const groups = V.groupBy(ws.qs, (q) => q.t); let n = 0; const total = V.sum(ws.qs, (q) => MARKS[q.t]);
    const sc = V.schoolOf(V.activeSchoolId());
    const body = QTYPES.filter((t) => groups[t]).map((t) => `<h5>${t === 'Assertion–Reason' ? 'Assertion–Reason (choose the correct option)' : t} · ${MARKS[t]} mark${MARKS[t] > 1 ? 's' : ''} each</h5>${groups[t].map((q) => `<div class="lms-q"><span class="n">${++n}.</span><span>${V.esc(q.q)}</span><span class="mk">[${MARKS[q.t]}]</span>${q.o && q.t === 'MCQ' ? `<div class="lms-opts">${q.o.map((o, i) => `<span>(${'abcd'[i]}) ${V.esc(o)}</span>`).join('')}</div>` : ''}</div>`).join('')}`).join('');
    let k = 0;
    const key = `<div class="lms-key"><b>Answer key</b><ol>${QTYPES.filter((t) => groups[t]).flatMap((t) => groups[t]).map((q) => `<li value="${++k}">${V.esc(q.t === 'Assertion–Reason' ? '(a) ' + q.a : q.a)}</li>`).join('')}</ol></div>`;
    return `<div class="lms-ws"><div class="lms-ws-h"><b>${V.esc(ws.chapter)} — worksheet</b><span>${V.esc(sc.name)}, ${V.esc(sc.campus)}</span><span>${V.esc(V.fmt.grade(ws.grade))} · ${V.esc(ws.subject)} · ${V.esc(ws.diff)} level · ${ws.qs.length} questions</span><span>Max. marks ${total} · Time ${Math.max(20, Math.round(total * 1.5 / 5) * 5)} min</span><span>Name ____________________ Roll no. ______</span><span>Date ___________</span></div>${body}${withKey ? key : ''}</div>`;
  }

  function tutorAnswer(q, subject, lang, st) {
    const t = q.toLowerCase(); const k = KB.find((x) => x.re.test(t));
    if (k) return { topic: k.topic, steps: lang === 'hi' ? k.hi : k.en, check: k.check[lang === 'hi' ? 1 : 0], ref: k.ref, sub: k.sub };
    const g = st ? st.grade : '9'; const cov = st ? coverageOf(st.schoolId, g, acadSubjects(g).includes(subject) ? subject : acadSubjects(g)[0]) : null; const ch = cov ? cov.next : subject; const tch = st ? teacherFor(st.schoolId, g, subject) : null;
    return { topic: `General — ${subject}`, sub: subject, ref: `NCERT ${V.fmt.grade(g)} ${subject} · ${ch}`,
      steps: lang === 'hi' ? ['पहले प्रश्न में **क्या दिया है** और **क्या पूछा है**, उसे रेखांकित करें।', `यह प्रश्न **${ch}** (${subject}) से जुड़ा लगता है। हल करने से पहले उस अध्याय की मुख्य परिभाषा या सूत्र दोहराएँ।`, 'एक-एक चरण में हल करें, हर चरण पर इकाई लिखें और देखें कि उत्तर तर्कसंगत है या नहीं।', `मैंने यह प्रश्न आपके शिक्षक **${tch ? tch.name : 'विषय शिक्षक'}** के डैशबोर्ड पर भी भेज दिया है ताकि कक्षा में इसे दोबारा समझाया जा सके।`]
        : ['Let’s break it down. First underline what is **given** and what is **asked**.', `This looks like it comes from **${ch}** (${subject}). Recall the key definition or formula from that chapter before solving.`, 'Work one step at a time, write units at every step, and check whether the answer is reasonable.', `I’ve also added this doubt to **${tch ? tch.name : 'your teacher'}**’s dashboard so it can be revisited in class if you’re still unsure.`],
      check: lang === 'hi' ? 'क्या आप अपना हल लिखकर भेजना चाहेंगे? मैं हर चरण जाँच दूँगा।' : 'Want to type your working? I’ll check each step.' };
  }

  /* ------------------------------------------------------------- forms */
  const gradeOpts = (sid) => (sid ? V.schoolOf(sid).grades : gradesInScope()).map((g) => ({ value: g, label: V.fmt.grade(g) }));
  const allSubjects = () => { const s = new Set(); gradesInScope().forEach((g) => acadSubjects(g).forEach((x) => s.add(x))); return [...s]; };
  function planForm(onDone) {
    V.ui.form({
      title: 'Generate a lesson plan', sub: 'NCERT-aligned · 5E model · CBSE competency-based assessment', voiceSample: 'Lesson plan for class 10 science on electricity for 40 minutes',
      values: { grade: gen.grade, subject: gen.subject, chapter: gen.chapter, dur: String(gen.dur) },
      fields: [
        { key: 'grade', label: 'Class', type: 'select', options: gradeOpts(), required: true, aliases: ['class', 'for class'] },
        { key: 'subject', label: 'Subject', type: 'select', options: allSubjects(), required: true, aliases: ['subject', 'vishay'] },
        { key: 'chapter', label: 'Chapter or topic', required: true, span: 2, aliases: ['chapter', 'topic', 'on', 'paath'], placeholder: 'e.g. Electricity' },
        { key: 'dur', label: 'Duration', type: 'select', options: [{ value: '35', label: '35 minutes' }, { value: '40', label: '40 minutes' }, { value: '45', label: '45 minutes' }, { value: '80', label: '80 minutes (double period)' }], value: '40', aliases: ['duration', 'period'] },
      ],
      submitLabel: 'Generate plan', submitIcon: 'sparkles',
      onSubmit: (v) => {
        const subs = acadSubjects(v.grade); const subject = subs.includes(v.subject) ? v.subject : subs[0];
        const chapter = chapterIn(v.chapter, v.grade, subject) || chaptersFor(v.grade, subject)[0];
        Object.assign(gen, { grade: v.grade, subject, chapter, dur: +v.dur || 40 });
        if (chapter.toLowerCase() !== String(v.chapter).toLowerCase()) V.toast(`Matched “${v.chapter}” to NCERT chapter **${chapter}**`, { tone: 'ai' });
        onDone && onDone();
      },
    });
  }
  function hwForm(pre, onDone) {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    V.ui.form({
      title: 'New assignment', sub: `${sc.name}, ${sc.campus} · students and parents are notified on the app`, voiceSample: 'class 8 section B science worksheet on friction due Friday, max marks 20, with attachment yes',
      values: Object.assign({ section: 'A', type: 'Worksheet', due: V.iso(V.addDays(V.today, 3)), max: 20, attach: true }, pre || {}),
      fields: [
        { key: 'grade', label: 'Class', type: 'select', options: sc.grades.filter((g) => V.gradeIndex(g) >= 3).map((g) => ({ value: g, label: V.fmt.grade(g) })), required: true, aliases: ['class', 'for class'] },
        { key: 'section', label: 'Section', type: 'select', options: 'ABCDE'.slice(0, sc.sections).split('').map((x) => ({ value: x, label: 'Section ' + x })), required: true, aliases: ['section'] },
        { key: 'subject', label: 'Subject', type: 'select', options: allSubjects(), required: true, aliases: ['subject'] },
        { key: 'type', label: 'Type', type: 'select', options: Object.keys(MAXM), required: true, aliases: ['type'] },
        { key: 'title', label: 'Title / topic', required: true, span: 2, aliases: ['title', 'topic', 'on'], placeholder: 'e.g. Friction — practice worksheet' },
        { key: 'due', label: 'Due date', type: 'date', required: true, aliases: ['due', 'due on', 'deadline', 'by'] },
        { key: 'max', label: 'Max marks', type: 'number', aliases: ['max marks', 'marks', 'out of'] },
        { key: 'attach', label: 'Attachment', type: 'checkbox', text: 'Worksheet PDF attached', aliases: ['attachment', 'with attachment', 'attach'] },
        { key: 'notes', label: 'Instructions', type: 'textarea', aliases: ['instructions', 'note'], placeholder: 'What students should do' },
      ],
      submitLabel: 'Assign', submitIcon: 'send',
      onSubmit: (v) => {
        const subs = acadSubjects(v.grade); const subject = subs.includes(v.subject) ? v.subject : subs[0]; const ch = chapterIn(v.title, v.grade, subject);
        const title = v.title.split(' ').length <= 3 && !/—/.test(v.title) ? `${v.type} — ${ch || V.cap(v.title)}` : v.title;
        const total = V.studentsOf(sid, v.grade, v.section).length; const t = teacherFor(sid, v.grade, subject);
        const rec = V.db.add('homework', { schoolId: sid, grade: v.grade, section: v.section, subject, chapter: ch || v.title, type: v.type, title, assigned: V.iso(V.today), due: v.due, max: +v.max || MAXM[v.type] || 20, total, submitted: 0, checked: 0, objective: OBJECTIVE.includes(v.type), flaggedN: OBJECTIVE.includes(v.type) ? 0 : Math.max(1, Math.round(total * 0.06)), scanned: OBJECTIVE.includes(v.type), attach: !!v.attach, teacher: t ? t.name : V.role().name, notes: v.notes, remindedAt: null });
        V.log(`Assigned “${rec.title}” to ${V.fmt.cls(v.grade, v.section)} (due ${V.fmt.date(v.due, 'short')})`, { module: M, schoolId: sid });
        V.toast(`Assigned to **${V.fmt.cls(v.grade, v.section)}** — ${total} students and parents notified`, { tone: 'good' });
        onDone ? onDone(rec) : V.refresh();
      },
    });
  }
  function liveForm() {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    V.ui.form({
      title: 'Schedule a live class', sub: `${sc.name}, ${sc.campus} · link sent to students and parents · attendance captured from join logs`, voiceSample: 'Doubt clearing for class 12 section A physics on current electricity, Saturday at 10 am for 60 minutes',
      values: { section: 'A', kind: 'Doubt clearing', date: V.iso(V.addDays(V.today, 1)), time: '16:30', dur: 45 },
      fields: [
        { key: 'kind', label: 'Session type', type: 'select', options: ['Remedial', 'Doubt clearing', 'Enrichment', 'Make-up class', 'Board revision'], required: true, aliases: ['type', 'session'] },
        { key: 'grade', label: 'Class', type: 'select', options: sc.grades.filter((g) => V.gradeIndex(g) >= 3).map((g) => ({ value: g, label: V.fmt.grade(g) })), required: true, aliases: ['class', 'for class'] },
        { key: 'section', label: 'Section', type: 'select', options: [...'ABCDE'.slice(0, sc.sections).split('').map((x) => ({ value: x, label: 'Section ' + x })), { value: 'All', label: 'All sections' }], aliases: ['section'] },
        { key: 'subject', label: 'Subject', type: 'select', options: allSubjects(), required: true, aliases: ['subject'] },
        { key: 'topic', label: 'Topic', span: 2, aliases: ['topic', 'on', 'chapter'], placeholder: 'Chapter or topic' },
        { key: 'date', label: 'Date', type: 'date', required: true, aliases: ['date', 'day'] },
        { key: 'time', label: 'Start time', type: 'time', required: true, aliases: ['at', 'time', 'starting'] },
        { key: 'dur', label: 'Duration (min)', type: 'number', aliases: ['for', 'duration', 'minutes'] },
      ],
      submitLabel: 'Schedule & send link', submitIcon: 'video',
      onSubmit: (v) => {
        const subs = acadSubjects(v.grade); const subject = subs.includes(v.subject) ? v.subject : subs[0]; const t = teacherFor(sid, v.grade, subject);
        const total = v.section === 'All' ? V.studentsOf(sid, v.grade).length : V.studentsOf(sid, v.grade, v.section).length;
        const rec = V.db.add('liveClasses', { schoolId: sid, grade: v.grade, section: v.section || 'A', subject, topic: chapterIn(v.topic || '', v.grade, subject) || v.topic || coverageOf(sid, v.grade, subject).next, kind: v.kind, teacherId: t ? t.id : null, date: v.date, time: v.time, dur: +v.dur || 45, total, joined: 0, rec: null, link: `live.aranya.example/${sc.code.toLowerCase()}-${String(Date.now()).slice(-4)}` });
        V.log(`Scheduled live ${v.kind.toLowerCase()} — ${subject}, ${clsLabel(v.grade, rec.section)} on ${V.fmt.date(v.date, 'short')} ${v.time}`, { module: M, schoolId: sid });
        V.toast(`Live class scheduled — link sent to ${total} students and parents`, { tone: 'good' }); V.refresh();
      },
    });
  }
  function worksheetForm(onDone) {
    V.ui.form({
      title: 'Make a worksheet', sub: 'CBSE question types · printable with answer key', voiceSample: 'Class 8 science worksheet on friction with 10 questions at standard level',
      values: { grade: ws.grade, subject: ws.subject, chapter: ws.chapter, diff: ws.diff, n: String(ws.n) },
      fields: [
        { key: 'grade', label: 'Class', type: 'select', options: gradeOpts(), required: true, aliases: ['class', 'for class'] },
        { key: 'subject', label: 'Subject', type: 'select', options: allSubjects(), required: true, aliases: ['subject'] },
        { key: 'chapter', label: 'Chapter or topic', required: true, span: 2, aliases: ['chapter', 'topic', 'on'] },
        { key: 'diff', label: 'Difficulty', type: 'select', options: ['Foundation', 'Standard', 'Challenge'], aliases: ['difficulty', 'level'] },
        { key: 'n', label: 'Questions', type: 'select', options: [5, 10, 15, 20].map((x) => ({ value: String(x), label: `${x} questions` })), aliases: ['number of questions'] },
      ],
      submitLabel: 'Make worksheet', submitIcon: 'sparkles',
      onSubmit: (v) => { const subs = acadSubjects(v.grade); const subject = subs.includes(v.subject) ? v.subject : subs[0]; Object.assign(ws, { grade: v.grade, subject, chapter: chapterIn(v.chapter, v.grade, subject) || chaptersFor(v.grade, subject)[0], diff: v.diff || 'Standard', n: +v.n || 10 }); onDone && onDone(); },
    });
  }

  /* ------------------------------------------------------------- state */
  const gen = { grade: '10', subject: 'Science', chapter: 'Electricity', dur: 40 };
  const ws = { grade: '10', subject: 'Science', chapter: 'Electricity', diff: 'Standard', n: 10, types: ['MCQ', 'Short answer', 'Case-based', 'Assertion–Reason'], last: null };
  const tutor = { sid: null, subject: 'Mathematics', lang: null, chat: [] };
  const fitGen = (o) => { const gs = gradesInScope(); if (!gs.includes(o.grade)) { o.grade = gs.includes('5') ? '5' : gs[gs.length - 1]; } const subs = acadSubjects(o.grade); if (!subs.includes(o.subject)) o.subject = subs.includes('Mathematics') ? 'Mathematics' : subs[0]; if (!chaptersFor(o.grade, o.subject).includes(o.chapter)) o.chapter = chaptersFor(o.grade, o.subject)[0]; };

  /* ============================================================ RENDER */
  function render(root, ctx) {
    const tab = ctx.sub || 'plans';
    TIDX = null;
    const sizes = classSizes();
    const cov = covRows(scopeSchools());
    const behind = cov.filter((c) => c.status === 'Behind' || c.status === 'Critical');
    const hw = allHomework(sizes);
    const awaiting = hw.filter((h) => h.objective && h.checked < h.submitted && h.due <= V.iso(V.today));
    const lives = V.db.scope('liveClasses').filter(isLive);
    const pg = V.ui.page(root, {
      title: 'Teaching &amp; <b>learning</b>',
      sub: [`${behind.length} class–subjects behind plan`, `${V.fmt.num(hw.filter((h) => h.due >= V.iso(V.today)).length)} assignments open`, lives.length ? `${lives.length} live now` : null],
      tabs: [{ id: 'plans', label: 'Lesson plans & syllabus', count: behind.length || null }, { id: 'homework', label: 'Homework', count: awaiting.length || null }, { id: 'live', label: 'Live classes', count: lives.length || null }, { id: 'content', label: 'Content library' }, { id: 'tutor', label: 'AI tutor' }],
      tab,
      actions: [
        { label: 'Make a worksheet', icon: 'clipboard-check', kind: 'ghost', onClick: () => worksheetForm(() => V.go('lms/content?ws=1')) },
        { label: 'New assignment', icon: 'plus', kind: 'soft', onClick: () => hwForm() },
        { label: 'Generate lesson plan', icon: 'sparkles', onClick: () => planForm(() => V.go(`lms/plans?go=1&t=${Date.now() % 1e5}`)) },
      ],
    });
    const ctxObj = { pg, ctx, cov, behind, hw, awaiting, sizes };
    ({ plans: tabPlans, homework: tabHomework, live: tabLive, content: tabContent, tutor: tabTutor }[tab] || tabPlans)(ctxObj);
  }

  /* ---------------------------------------------------------- plans tab */
  function tabPlans({ pg, ctx, cov, behind }) {
    const q = ctx.query;
    if (q.class || q.subject || q.chapter) Object.assign(gen, { grade: q.class || gen.grade, subject: q.subject || gen.subject, chapter: q.chapter || gen.chapter });
    else if (!q.go) { const top = V.sortBy(behind, (c) => c.gap)[0]; if (top) Object.assign(gen, { grade: top.grade, subject: top.subject, chapter: top.next }); }
    fitGen(gen);
    const board = cov.filter((c) => c.grade === '10' || c.grade === '12');
    const avg = V.avg(cov, (c) => c.pct), avgP = V.avg(cov, (c) => c.planned);
    const plans = V.sortBy(V.db.scope('lessonPlans'), (p) => -p.at);
    const pending = plans.filter((p) => p.status === 'Submitted');
    const crit = V.sortBy(cov.filter((c) => c.status === 'Critical' && !c.catchup), (c) => c.gap);
    const items = [];
    if (behind.filter((c) => !c.catchup).length) items.push({ tone: crit.length ? 'bad' : 'warn', text: `**${behind.filter((c) => !c.catchup).length} class–subjects** are behind the syllabus plan. Worst: ${crit.slice(0, 3).map((c) => `**${V.fmt.grade(c.grade)} ${c.subject}**${V.isGroup() ? ' (' + short(c.sid) + ')' : ''} ${Math.round(c.gap * 100)} pts`).join(', ') || 'none critical'}. I can add 2 extra periods a week from free and games slots, and merge revision with the next chapter.`, action: { label: 'Schedule catch-up plans', icon: 'sparkles', run: () => { const o = covOv(); const list = behind.filter((c) => !c.catchup); list.forEach((c) => { o[c.key] = Object.assign(o[c.key] || {}, { catchup: { at: Date.now(), periods: c.status === 'Critical' ? 3 : 2 } }); }); V.save(); V.log(`AI catch-up plans scheduled for ${list.length} class–subjects (2–3 extra periods/week)`, { module: M }); V.notify({ title: `Catch-up plans scheduled for ${list.length} class–subjects`, text: 'Teachers notified; extra periods added to next week’s timetable draft.', tone: 'info', icon: 'book-open', href: 'lms/plans' }); setTimeout(V.refresh, 400); return `Catch-up plans live for ${list.length} class–subjects — teachers notified`; } }, secondary: { label: 'Show behind only', run: () => { const api = pg.body._covApi; if (api) { api.setFilter('status', 'Behind or critical'); pg.body.querySelector('#lms-cov').scrollIntoView({ behavior: 'smooth', block: 'start' }); } } } });
    items.push({ tone: board.filter((c) => c.status === 'On track' || c.status === 'Ahead').length / (board.length || 1) > 0.85 ? 'good' : 'warn', text: board.length ? `Board classes (X and XII) are **${Math.round((board.filter((c) => c.status === 'On track' || c.status === 'Ahead').length / board.length) * 100)}% on track** for syllabus completion by 12 December, leaving ${Math.max(0, Math.round(V.daysBetween(V.today, new Date(sy + 1, 1, 14)) / 7))} weeks for pre-boards and revision before CBSE boards.` : `No board classes in this campus — junior wing syllabus is **${Math.round(avg * 100)}% covered** against ${Math.round(avgP * 100)}% planned.`, action: { label: 'Draft revision calendar', icon: 'calendar', run: () => { V.log('AI drafted board revision calendar (unit-wise, 3 cycles)', { module: M }); return 'Revision calendar drafted — 3 cycles, shared with coordinators'; } } });
    if (pending.length) items.push({ tone: 'info', text: `**${pending.length} lesson plan${pending.length > 1 ? 's' : ''}** awaiting HOD approval. All are NCERT-aligned and include competency-based questions; ${pending.filter((p) => p.ai).length} were drafted with AI.`, action: { label: 'Approve all', icon: 'check', run: () => { pending.forEach((p) => { p.status = 'Approved'; }); V.save(); V.log(`Approved ${pending.length} lesson plans`, { module: M }); setTimeout(V.refresh, 400); return `${pending.length} lesson plans approved — teachers notified`; } } });
    V.ai.strip(pg.ai, items);

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Syllabus covered', value: avg, fmt: 'pct', sub: `plan ${Math.round(avgP * 100)}% by today`, delta: `${avg - avgP >= 0 ? '+' : ''}${Math.round((avg - avgP) * 100)} pts`, tone: avg - avgP >= 0 ? 'good' : 'bad', icon: 'book-open' },
        { label: 'Behind schedule', value: behind.length, sub: `${cov.filter((c) => c.status === 'Critical').length} critical · ${cov.filter((c) => c.catchup).length} with catch-up`, icon: 'alert' },
        { label: 'Board classes on track', value: board.length ? board.filter((c) => c.status === 'On track' || c.status === 'Ahead').length / board.length : 1, fmt: 'pct', sub: 'X and XII, all subjects', icon: 'target' },
        { label: 'Lesson plans this week', value: plans.filter((p) => Date.now() - p.at < 7 * 864e5).length, sub: `${plans.filter((p) => Date.now() - p.at < 7 * 864e5 && p.ai).length} drafted with AI`, icon: 'sparkles' },
        { label: 'Awaiting approval', value: pending.length, sub: 'HOD / coordinator', icon: 'inbox' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: V.isGroup() ? 'Syllabus coverage by campus' : 'Syllabus coverage by class', sub: 'Chapters completed vs planned by today (instructional days, summer break excluded)', body: '<div class="chart" id="lms-c1"></div>' })}
        ${V.ui.panel({ id: 'lms-genp', title: '<span class="row gap-s"><span class="orb sm"></span>AI lesson-plan generator</span>', sub: 'Pre-filled with the next chapter of the class furthest behind', body: '<div id="lms-gen"></div>' })}
      </div>
      <section class="panel mt lms-out ${q.go ? '' : 'hide'}" id="lms-out"><div class="panel-h"><div><h3 id="lms-out-t">Lesson plan</h3><p id="lms-out-s">Generated from live syllabus data</p></div><div class="row gap-s" id="lms-out-a"></div></div><div class="panel-b"><div class="ai-text" id="lms-out-b"></div></div></section>
      <section class="panel mt" id="lms-cov"><div class="panel-h"><div><h3>Coverage tracker</h3><p>Every class × subject · marker shows where the plan says you should be today</p></div></div><div id="lms-covt"></div></section>
      <section class="panel mt"><div class="panel-h"><div><h3>Lesson plans</h3><p>Saved by teachers · approve, open or print</p></div></div><div id="lms-plans"></div></section>`;

    // chart
    const c1 = pg.body.querySelector('#lms-c1');
    if (V.isGroup()) { const by = V.schools().map((s) => { const l = cov.filter((c) => c.sid === s.id); return { s, a: V.avg(l, (c) => c.pct) * 100, p: V.avg(l, (c) => c.planned) * 100 }; }); V.chart.bar(c1, { labels: by.map((x) => x.s.short), series: [{ name: 'Covered', values: by.map((x) => +x.a.toFixed(1)), colors: by.map((x) => (x.a - x.p < -5 ? 'var(--s8)' : 'var(--s1)')) }, { name: 'Planned by today', values: by.map((x) => +x.p.toFixed(1)), color: 'var(--q2)' }], fmt: (v) => Math.round(v) + '%', max: 100, height: 250 }); }
    else { const sc = V.school(); const by = sc.grades.map((g) => { const l = cov.filter((c) => c.grade === g); return { g, a: V.avg(l, (c) => c.pct) * 100, p: V.avg(l, (c) => c.planned) * 100 }; }); V.chart.bar(c1, { labels: by.map((x) => (x.g.length > 3 ? x.g.slice(0, 3) : x.g)), series: [{ name: 'Covered', values: by.map((x) => +x.a.toFixed(1)), colors: by.map((x) => (x.a - x.p < -5 ? 'var(--s8)' : 'var(--s1)')) }, { name: 'Planned by today', values: by.map((x) => +x.p.toFixed(1)), color: 'var(--q2)' }], fmt: (v) => Math.round(v) + '%', max: 100, height: 250 }); }

    // generator
    const genEl = pg.body.querySelector('#lms-gen');
    const drawGen = () => {
      const subs = acadSubjects(gen.grade); const chs = chaptersFor(gen.grade, gen.subject);
      genEl.innerHTML = `<div class="fgrid lms-gen">
        <div class="f"><label>Class</label><select class="sel" data-ch="grade">${gradesInScope().map((g) => `<option value="${g}" ${g === gen.grade ? 'selected' : ''}>${V.esc(V.fmt.grade(g))}</option>`).join('')}</select></div>
        <div class="f"><label>Subject</label><select class="sel" data-ch="subject">${subs.map((s) => `<option ${s === gen.subject ? 'selected' : ''}>${V.esc(s)}</option>`).join('')}</select></div>
        <div class="f span2"><label>Chapter</label><select class="sel" data-ch="chapter">${chs.map((c, i) => `<option value="${V.esc(c)}" ${c === gen.chapter ? 'selected' : ''}>${i + 1}. ${V.esc(c)}</option>`).join('')}</select></div>
        <div class="f span2"><label>Duration</label>${V.ui.seg([35, 40, 45, 80].map((d) => ({ id: String(d), label: d === 80 ? '80 min · double' : d + ' min' })), String(gen.dur), 'lp-dur')}</div></div>
        <div class="row mt">${V.ui.btn('Generate plan', { kind: 'brand', icon: 'sparkles', act: 'lp-gen' })}${V.ui.btn('Speak instead', { kind: 'soft', icon: 'mic', act: 'lp-voice' })}</div>`;
    };
    drawGen();
    genEl.addEventListener('change', (e) => { const k = e.target.dataset.ch; if (!k) return; gen[k] = e.target.value; if (k === 'grade') { gen.subject = acadSubjects(gen.grade).includes(gen.subject) ? gen.subject : acadSubjects(gen.grade)[0]; gen.chapter = coverageOf(V.activeSchoolId(), gen.grade, gen.subject).next || chaptersFor(gen.grade, gen.subject)[0]; } if (k === 'subject') gen.chapter = chaptersFor(gen.grade, gen.subject)[Math.floor(coverageOf(V.activeSchoolId(), gen.grade, gen.subject).done) % chaptersFor(gen.grade, gen.subject).length]; fitGen(gen); drawGen(); });

    const out = pg.body.querySelector('#lms-out');
    let lastPlan = null;
    const runPlan = async () => {
      out.classList.remove('hide');
      const b = out.querySelector('#lms-out-b'); const acts = out.querySelector('#lms-out-a');
      acts.innerHTML = ''; out.querySelector('#lms-out-t').textContent = `Lesson plan — ${gen.chapter}`; out.querySelector('#lms-out-s').textContent = `${V.fmt.grade(gen.grade)} · ${gen.subject} · ${gen.dur} min · drafting from NCERT chapter structure and your class’s coverage`;
      b.innerHTML = '<div class="shimmer" style="width:70%"></div><div class="shimmer mt-s" style="width:92%"></div><div class="shimmer mt-s" style="width:84%"></div><div class="shimmer mt-s" style="width:60%"></div>';
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      await V.ai.think(700, 1100);
      const p = makePlan(gen); lastPlan = Object.assign({}, gen, p);
      b.classList.add('lms-doc');
      await V.ai.typewrite(b, p.html);
      acts.innerHTML = `${V.ui.btn('Print', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'lp-print' })}${V.ui.btn('Regenerate', { kind: 'soft', size: 'sm', icon: 'refresh', act: 'lp-gen' })}${V.ui.btn('Save plan', { kind: 'primary', size: 'sm', icon: 'check', act: 'lp-save' })}`;
      V.log(`AI lesson plan generated — ${p.title}`, { module: M });
    };
    if (q.go) setTimeout(runPlan, 250);

    // coverage table
    const covApi = V.ui.table(pg.body.querySelector('#lms-covt'), {
      rows: cov, pageSize: 10, search: 'Search subject, class or teacher…', searchKeys: ['subject', (r) => V.fmt.grade(r.grade), (r) => { const t = teacherFor(r.sid, r.grade, r.subject); return t ? t.name : ''; }, 'next'], initialSort: { key: 'gap', dir: 1 },
      filters: [...(V.isGroup() ? [{ key: 'sid', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'grade', label: 'All classes', options: gradesInScope().map((g) => ({ value: g, label: V.fmt.grade(g) })) }, { key: 'subject', label: 'All subjects', options: [...new Set(cov.map((c) => c.subject))].sort() }, { key: 'status', label: 'Any status', options: ['Behind or critical', 'Critical', 'Behind', 'On track', 'Ahead'], test: (r, v) => (v === 'Behind or critical' ? r.status === 'Behind' || r.status === 'Critical' : r.status === v) }],
      columns: [
        { key: 'grade', label: 'Class', sort: (r) => V.gradeIndex(r.grade), render: (r) => `<b style="font-weight:560">${V.esc(V.fmt.grade(r.grade))}</b>${V.isGroup() ? `<div class="muted" style="font-size:12px">${V.esc(short(r.sid))}</div>` : ''}` },
        { key: 'subject', label: 'Subject', sort: true },
        { key: 't', label: 'Teacher', render: (r) => { const t = teacherFor(r.sid, r.grade, r.subject); return t ? `<span class="lms-nw" style="font-weight:520">${V.esc(t.name)}</span><div class="muted" style="font-size:12px">${V.esc(t.role)}</div>` : '<span class="muted">Unassigned</span>'; } },
        { key: 'pct', label: 'Coverage', sort: true, render: (r) => `<div class="row gap-s"><div class="lms-cov"><i class="${STATUS_TONE[r.status] === 'info' ? '' : STATUS_TONE[r.status]}" style="width:${r.pct * 100}%"></i><em style="left:${r.planned * 100}%"></em></div><span class="num" style="font-size:12.5px">${Math.round(r.pct * 100)}%</span></div>` },
        { key: 'done', label: 'Chapters', render: (r) => `<span class="num">${Math.floor(r.done)}/${r.N}</span><div class="muted ellip" style="font-size:12px;max-width:180px">${r.done >= r.N ? 'Completed · revision' : 'Now: ' + V.esc(r.next)}</div>` },
        { key: 'gap', label: 'vs plan', sort: true, align: 'r', render: (r) => `<span class="num" style="font-weight:600;color:var(--${r.gap < -0.07 ? 'bad' : r.gap < 0 ? 'ink-2' : 'good'})">${r.gap >= 0 ? '+' : '−'}${Math.abs(Math.round(r.gap * 100))} pts</span>` },
        { key: 'status', label: 'Status', render: (r) => `${V.ui.badge(r.status, STATUS_TONE[r.status])}${r.catchup ? `<div class="muted" style="font-size:11.5px;margin-top:3px">Catch-up · +${r.catchup.periods}/wk</div>` : ''}` },
        { key: 'x', label: '', align: 'r', render: (r) => `<div class="row gap-s" style="justify-content:flex-end">${(r.status === 'Behind' || r.status === 'Critical') && !r.catchup ? V.ui.btn('Catch-up', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="catch"' }) : ''}${r.done < r.N ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'check', tip: 'Mark current chapter complete', attrs: 'data-ract="done"' }) : ''}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'book-open', tip: 'Plan the next lesson', attrs: 'data-ract="plan"' })}</div>` },
      ],
      actions: {
        catch: (r, el, api) => { const o = covOv(); o[r.key] = Object.assign(o[r.key] || {}, { catchup: { at: Date.now(), periods: r.status === 'Critical' ? 3 : 2 } }); V.save(); const t = teacherFor(r.sid, r.grade, r.subject); const weeks = Math.max(2, Math.ceil((-r.gap * r.N) / 0.6)); V.log(`Catch-up plan for ${V.fmt.grade(r.grade)} ${r.subject}: +${o[r.key].catchup.periods} periods/week for ${weeks} weeks`, { module: M, schoolId: r.sid }); V.toast(`Catch-up for **${V.fmt.grade(r.grade)} ${r.subject}** — +${o[r.key].catchup.periods} periods/week, gap closes in ~${weeks} weeks. ${t ? t.name + ' notified.' : ''}`, { tone: 'ai' }); Object.assign(r, coverageOf(r.sid, r.grade, r.subject)); api.refresh(); },
        done: (r, el, api) => { const o = covOv(); const n = Math.min(r.N, Math.floor(r.done) + 1); o[r.key] = Object.assign(o[r.key] || {}, { done: n }); V.save(); V.log(`Marked “${r.next}” complete — ${V.fmt.grade(r.grade)} ${r.subject} (${n}/${r.N})`, { module: M, schoolId: r.sid }); V.toast(`**${r.next}** marked complete · ${n} of ${r.N} chapters`, { tone: 'good' }); Object.assign(r, coverageOf(r.sid, r.grade, r.subject)); api.refresh(); },
        plan: (r) => { Object.assign(gen, { grade: r.grade, subject: r.subject, chapter: r.next }); fitGen(gen); drawGen(); runPlan(); },
      },
      onRow: (r) => { Object.assign(gen, { grade: r.grade, subject: r.subject, chapter: r.next }); fitGen(gen); drawGen(); pg.body.querySelector('#lms-genp').scrollIntoView({ behavior: 'smooth', block: 'center' }); },
    });
    pg.body._covApi = covApi;
    if (q.status) covApi.setFilter('status', q.status);

    // saved plans
    const plApi = V.ui.table(pg.body.querySelector('#lms-plans'), {
      rows: plans, pageSize: 6, searchKeys: ['chapter', 'subject', 'by'], search: 'Search plans…', empty: 'No lesson plans saved yet',
      filters: [{ key: 'status', label: 'Any status', options: ['Draft', 'Submitted', 'Approved'] }],
      columns: [
        { key: 'chapter', label: 'Lesson', render: (p) => `<div class="row gap-s"><span class="lms-kind">${V.icon(p.ai ? 'sparkles' : 'file', 15)}</span><div style="min-width:0"><b style="font-weight:560" class="ellip">${V.esc(p.chapter)}</b><div class="muted" style="font-size:12px">${V.esc(V.fmt.cls(p.grade, p.section))} · ${V.esc(p.subject)} · ${p.dur} min${V.isGroup() ? ' · ' + V.esc(short(p.schoolId)) : ''}</div></div></div>` },
        { key: 'by', label: 'Teacher', render: (p) => V.ui.who(p.by, p.ai ? 'AI draft, teacher-edited' : 'Written by teacher') },
        { key: 'at', label: 'Saved', sort: true, render: (p) => `<span class="muted">${V.fmt.rel(p.at)}</span>` },
        { key: 'status', label: 'Status', render: (p) => V.ui.badge(p.status, p.status === 'Approved' ? 'good' : p.status === 'Submitted' ? 'warn' : 'neutral') },
        { key: 'x', label: '', align: 'r', render: (p) => `<div class="row gap-s" style="justify-content:flex-end">${p.status !== 'Approved' ? V.ui.btn('Approve', { kind: 'good', size: 'xs', icon: 'check', attrs: 'data-ract="ok"' }) : ''}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'printer', tip: 'Print', attrs: 'data-ract="print"' })}</div>` },
      ],
      actions: {
        ok: (p, el, api) => { p.status = 'Approved'; V.save(); V.log(`Approved lesson plan — ${p.chapter} (${V.fmt.cls(p.grade, p.section)} ${p.subject}) by ${p.by}`, { module: M, schoolId: p.schoolId }); V.toast(`Plan approved — ${p.by} notified`, { tone: 'good' }); api.setRows(V.sortBy(V.db.scope('lessonPlans'), (x) => -x.at)); },
        print: (p) => { const d = makePlan({ grade: p.grade, subject: p.subject, chapter: p.chapter, dur: p.dur }); V.ui.print(d.title, `<div class="lms-doc">${d.html}</div><p style="margin-top:24px;color:#666">Prepared by ${V.esc(p.by)} · ${V.esc(p.status)} · ${V.fmt.date(p.at)}</p>`, PRINT_CSS); },
      },
      onRow: (p) => planDrawer(p, () => plApi.setRows(V.sortBy(V.db.scope('lessonPlans'), (x) => -x.at))),
    });

    V.bind(pg.body, {
      'lp-dur': (b) => { gen.dur = +b.dataset.v; V.$$('[data-act="lp-dur"]', genEl).forEach((x) => x.classList.toggle('on', x === b)); },
      'lp-gen': () => runPlan(),
      'lp-voice': () => planForm(() => { drawGen(); runPlan(); }),
      'lp-print': () => { if (!lastPlan) return; V.ui.print(lastPlan.title, `<div class="lms-doc">${lastPlan.html}</div>`, PRINT_CSS); V.log(`Printed lesson plan — ${lastPlan.title}`, { module: M }); },
      'lp-save': (b) => {
        if (!lastPlan) return; const sid = V.activeSchoolId(); const t = teacherFor(sid, lastPlan.grade, lastPlan.subject);
        V.db.add('lessonPlans', { schoolId: sid, grade: lastPlan.grade, section: 'A', subject: lastPlan.subject, chapter: lastPlan.chapter, dur: lastPlan.dur, by: V.role().id === 'teacher' ? V.role().name : t ? t.name : V.role().name, at: Date.now(), status: 'Submitted', ai: true });
        V.log(`Saved AI lesson plan — ${lastPlan.title} (sent for HOD approval)`, { module: M, schoolId: sid });
        V.toast(`Plan saved and sent to the HOD for approval`, { tone: 'good' }); b.outerHTML = V.ui.badge('Saved', 'good');
        plApi.setRows(V.sortBy(V.db.scope('lessonPlans'), (x) => -x.at));
      },
    });
  }
  function planDrawer(p, onChange) {
    const d = makePlan({ grade: p.grade, subject: p.subject, chapter: p.chapter, dur: p.dur });
    V.ui.drawer({
      size: 'wide', title: V.esc(p.chapter), sub: `${V.fmt.cls(p.grade, p.section)} · ${p.subject} · ${p.dur} min · ${p.by} · ${p.status}`,
      body: `<div class="lms-doc">${d.html}</div>`,
      actions: [{ label: 'Print', kind: 'ghost', icon: 'printer', keepOpen: true, onClick: () => V.ui.print(d.title, `<div class="lms-doc">${d.html}</div>`, PRINT_CSS) }, ...(p.status !== 'Approved' ? [{ label: 'Approve', kind: 'primary', icon: 'check', onClick: () => { p.status = 'Approved'; V.save(); V.log(`Approved lesson plan — ${p.chapter}`, { module: M, schoolId: p.schoolId }); V.toast('Plan approved', { tone: 'good' }); onChange && onChange(); } }] : [{ label: 'Close', kind: 'soft' }])],
    });
  }

  /* -------------------------------------------------------- homework tab */
  function tabHomework({ pg, ctx, hw, awaiting }) {
    const today = V.iso(V.today);
    const past = hw.filter((h) => h.due < today);
    const missing = V.sum(past, (h) => h.total - h.submitted);
    const rate = V.sum(past, (h) => h.submitted) / (V.sum(past, (h) => h.total) || 1);
    const flagged = hw.filter((h) => !h.objective && h.scanned);
    const unscanned = hw.filter((h) => !h.objective && !h.scanned && h.submitted > 0);
    const low = V.sortBy(past.filter((h) => h.total > 8 && !h.remindedAt), (h) => h.submitted / h.total)[0];
    const items = [];
    if (awaiting.length) items.push({ tone: 'warn', text: `**${awaiting.length} objective assignments** (${V.fmt.num(V.sum(awaiting, (h) => h.submitted - h.checked))} submissions) are waiting to be checked. AI can mark worksheets, practice sets and quizzes against the answer key in seconds and flag weak concepts per student.`, action: { label: 'Auto-check all', icon: 'sparkles', run: () => { awaiting.forEach((h) => patchHw(h, { checked: h.submitted })); V.log(`AI auto-checked ${awaiting.length} objective assignments (${V.sum(awaiting, (h) => h.submitted - h.checked)} submissions)`, { module: M }); setTimeout(V.refresh, 400); return `${awaiting.length} assignments checked — marks pushed to the gradebook`; } } });
    if (low) { const miss = hwStudents(low).filter((x) => x.status === 'Missing'); const risky = miss.filter((x) => x.s.risk >= 60).length; items.push({ tone: 'bad', text: `**${V.fmt.cls(low.grade, low.section)} ${low.subject}**${V.isGroup() ? ' (' + short(low.schoolId) + ')' : ''} — “${low.title}” has only **${Math.round((low.submitted / low.total) * 100)}%** submitted. ${miss.length} students missing${risky ? `, ${risky} of them already on the early-warning list` : ''}.`, action: { label: 'Remind + alert class teacher', icon: 'bell', run: () => { patchHw(low, { remindedAt: Date.now() }); V.log(`Homework reminder sent to ${miss.length} students of ${V.fmt.cls(low.grade, low.section)} and their parents; class teacher alerted`, { module: M, schoolId: low.schoolId }); setTimeout(V.refresh, 400); return `Reminders sent to ${miss.length} students and parents`; } }, secondary: { label: 'Open', run: () => hwDrawer(low) } }); }
    if (unscanned.length) items.push({ tone: 'info', text: `**${unscanned.length} essays and projects** haven’t been scanned for AI-generated text or plagiarism yet. Last week’s scans flagged ${V.sum(flagged, (h) => h.flaggedN)} submissions for a teacher conversation.`, action: { label: 'Scan all now', icon: 'shield-check', run: () => { unscanned.forEach((h) => patchHw(h, { scanned: true })); const n = V.sum(unscanned, (h) => h.flaggedN); V.log(`AI-text & plagiarism scan run on ${unscanned.length} assignments — ${n} submissions flagged`, { module: M }); V.notify({ title: `${n} submissions flagged for academic integrity`, text: `Scan of ${unscanned.length} essays/projects. Teachers to review before marking.`, tone: 'warn', icon: 'shield', href: 'lms/homework' }); setTimeout(V.refresh, 400); return `${n} submissions flagged across ${unscanned.length} assignments`; } } });
    V.ai.strip(pg.ai, items.slice(0, 4));

    pg.body.innerHTML = `
      ${V.ui.kpis([
        { label: 'Open assignments', value: hw.filter((h) => h.due >= today).length, sub: `${hw.filter((h) => h.due === today).length} due today`, icon: 'clipboard-check' },
        { label: 'Submission rate', value: rate, fmt: 'pct', sub: 'past-due work, last 5 days', icon: 'check-circle' },
        { label: 'Awaiting checking', value: V.sum(hw, (h) => Math.max(0, h.submitted - h.checked)), sub: `${awaiting.length} objective sets AI-ready`, icon: 'inbox' },
        { label: 'Missing submissions', value: missing, sub: 'after due date', tone: 'bad', icon: 'alert' },
        { label: 'Integrity flags', value: V.sum(flagged, (h) => h.flaggedN), sub: 'AI-text / plagiarism', icon: 'shield' },
      ])}
      <div class="grid g-21 mt">
        ${V.ui.panel({ title: V.isGroup() ? 'Submission rate by campus' : 'Submission rate by class', sub: 'Past-due assignments · red below 80%', body: '<div class="chart" id="lms-h1"></div>' })}
        ${V.ui.panel({ title: 'Assignment mix', sub: 'Open and recent, by type', body: '<div id="lms-h2"></div>' })}
      </div>
      <section class="panel mt" id="lms-hwt"></section>`;
    const by = V.isGroup() ? V.schools().map((s) => ({ l: s.short, list: past.filter((h) => h.schoolId === s.id) })) : V.school().grades.filter((g) => V.gradeIndex(g) >= 3).map((g) => ({ l: g, list: past.filter((h) => h.grade === g) }));
    const vals = by.map((x) => +((V.sum(x.list, (h) => h.submitted) / (V.sum(x.list, (h) => h.total) || 1)) * 100).toFixed(1));
    V.chart.bar(pg.body.querySelector('#lms-h1'), { labels: by.map((x) => x.l), series: [{ name: 'Submitted', values: vals, colors: vals.map((v) => (v < 80 ? 'var(--s8)' : 'var(--s1)')) }], fmt: (v) => Math.round(v) + '%', max: 100, height: 230 });
    const mix = V.countBy(hw, (h) => h.type);
    V.chart.hbar(pg.body.querySelector('#lms-h2'), { items: V.sortBy(Object.keys(MAXM).filter((k) => mix[k]), (k) => -mix[k]).map((k, i) => ({ label: k, sub: OBJECTIVE.includes(k) ? 'AI-checkable' : 'teacher-marked · integrity scan', value: mix[k], color: V.chart.color(i) })) });

    const api = V.ui.table(pg.body.querySelector('#lms-hwt'), {
      rows: V.sortBy(hw, (h) => (h.derived ? 1 : 0) * 1e9 + Math.abs(V.daysBetween(V.today, h.due))), pageSize: 10, selectable: true,
      search: 'Search title, subject or teacher…', searchKeys: ['title', 'subject', 'teacher', (h) => V.fmt.cls(h.grade, h.section)],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'grade', label: 'All classes', options: gradesInScope().filter((g) => V.gradeIndex(g) >= 3).map((g) => ({ value: g, label: V.fmt.grade(g) })) }, { key: 'subject', label: 'All subjects', options: [...new Set(hw.map((h) => h.subject))].sort() }, { key: 'st', label: 'Any state', options: ['Due today', 'Open', 'Past due', 'Needs checking', 'Low submission'], test: (h, v) => (v === 'Due today' ? h.due === today : v === 'Open' ? h.due >= today : v === 'Past due' ? h.due < today : v === 'Needs checking' ? h.checked < h.submitted && h.due <= today : h.submitted / h.total < 0.8 && h.due <= today) }],
      columns: [
        { key: 'title', label: 'Assignment', render: (h) => `<div style="min-width:0;max-width:330px"><b style="font-weight:560" class="ellip" title="${V.esc(h.title)}">${V.esc(h.title)}</b><div class="muted" style="font-size:12px">${V.esc(h.subject)} · ${V.esc(h.type)} · ${h.max} marks${h.attach ? ' · PDF' : ''}</div></div>` },
        { key: 'grade', label: 'Class', sort: (h) => V.gradeIndex(h.grade) * 10 + 'ABCDE'.indexOf(h.section), render: (h) => `<b style="font-weight:560">${V.fmt.cls(h.grade, h.section)}</b>${V.isGroup() ? `<div class="muted" style="font-size:12px">${V.esc(short(h.schoolId))}</div>` : ''}` },
        { key: 'due', label: 'Due', sort: true, render: (h) => `<span style="font-weight:520">${V.fmt.date(h.due, 'short')}</span><div class="muted" style="font-size:12px;color:var(--${h.due === today ? 'warn' : 'ink-3'})">${dueLabel(h.due)}</div>` },
        { key: 'sub', label: 'Submitted', sort: (h) => h.submitted / h.total, render: (h) => `<div class="row gap-s">${V.ui.progress(h.submitted / (h.total || 1), { tone: h.due <= today ? pctTone(h.submitted / (h.total || 1)) : '', w: 64 })}<span class="num" style="font-size:12.5px">${h.submitted}/${h.total}</span></div>${h.remindedAt ? `<div class="muted" style="font-size:11.5px;margin-top:2px">Reminded ${V.fmt.rel(h.remindedAt)}</div>` : ''}` },
        { key: 'chk', label: 'Checking', render: (h) => (h.objective ? (h.submitted && h.checked >= h.submitted ? V.ui.badge('AI-checked', 'good') : h.submitted ? V.ui.btn('AI check', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="check"' }) : '<span class="muted">—</span>') : `<span class="num" style="font-size:12.5px">${h.checked}/${h.submitted} marked</span><div style="margin-top:3px">${h.scanned ? (h.flaggedN ? V.ui.badge(`${h.flaggedN} flagged`, 'warn') : V.ui.badge('Clean', 'good')) : h.submitted ? V.ui.btn('Scan', { kind: 'ghost', size: 'xs', icon: 'shield-check', attrs: 'data-ract="scan"' }) : ''}</div>`) },
        { key: 'x', label: '', align: 'r', render: (h) => (h.total - h.submitted > 0 ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'bell', tip: `Remind ${h.total - h.submitted} non-submitters`, attrs: 'data-ract="remind"' }) : V.ui.badge('All in', 'good')) },
      ],
      actions: { check: (h) => aiCheck(h), scan: (h) => aiScan(h), remind: (h) => remind(h) },
      bulk: [{ label: 'AI-check', icon: 'sparkles', run: (rows) => { const obj = rows.filter((h) => h.objective && h.checked < h.submitted); obj.forEach((h) => patchHw(h, { checked: h.submitted })); V.log(`AI auto-checked ${obj.length} assignments (bulk)`, { module: M }); V.toast(`${obj.length} objective assignments checked`, { tone: 'ai' }); V.refresh(); } }, { label: 'Remind', icon: 'bell', run: (rows) => { const n = V.sum(rows, (h) => h.total - h.submitted); rows.forEach((h) => patchHw(h, { remindedAt: Date.now() })); V.log(`Homework reminders sent for ${rows.length} assignments (${n} students)`, { module: M }); V.toast(`Reminders sent to ${n} students and parents`, { tone: 'good' }); V.refresh(); } }],
      onRow: (h) => hwDrawer(h),
    });
    if (ctx.query.st) api.setFilter('st', ctx.query.st);
  }
  async function aiCheck(h, after) {
    V.toast(`Checking ${h.submitted - h.checked} submissions of “${h.title}”…`, { tone: 'ai', ms: 1400 });
    await V.ai.think(900, 1300);
    patchHw(h, { checked: h.submitted }); h.checked = h.submitted;
    const rows = hwStudents(h).filter((x) => x.score != null); const avg = V.avg(rows, (x) => x.score); const weak = rows.filter((x) => x.score < h.max * 0.5).length;
    V.log(`AI checked “${h.title}” (${V.fmt.cls(h.grade, h.section)}) — avg ${avg.toFixed(1)}/${h.max}`, { module: M, schoolId: h.schoolId });
    V.toast(`Checked **${rows.length}** · class average **${avg.toFixed(1)}/${h.max}**${weak ? ` · ${weak} below 50% — remedial worksheet suggested` : ''}`, { tone: 'good', action: weak ? { label: 'Make remedial', run: () => { Object.assign(ws, { grade: h.grade, subject: h.subject, chapter: chaptersFor(h.grade, h.subject).includes(h.chapter) ? h.chapter : ws.chapter, diff: 'Foundation', n: 10 }); V.go('lms/content?ws=1'); } } : null });
    after ? after() : V.refresh();
  }
  async function aiScan(h, after) {
    V.toast('Scanning for AI-generated text and plagiarism…', { tone: 'ai', ms: 1400 });
    await V.ai.think(900, 1400);
    patchHw(h, { scanned: true }); h.scanned = true;
    V.log(`Integrity scan on “${h.title}” (${V.fmt.cls(h.grade, h.section)}) — ${h.flaggedN} flagged`, { module: M, schoolId: h.schoolId });
    V.toast(`Scan done — **${h.flaggedN}** of ${h.submitted} submissions flagged for review`, { tone: h.flaggedN ? 'warn' : 'good', action: { label: 'Review', run: () => hwDrawer(h) } });
    after ? after() : V.refresh();
  }
  function remind(h, after) {
    const miss = h.total - h.submitted; if (miss <= 0) return V.toast('Everyone has submitted', { tone: 'good' });
    patchHw(h, { remindedAt: Date.now() });
    V.log(`Reminder sent to ${miss} non-submitters of “${h.title}” (${V.fmt.cls(h.grade, h.section)}) and their parents`, { module: M, schoolId: h.schoolId });
    V.toast(`Reminder sent to **${miss}** students and their parents (app + SMS)`, { tone: 'good' });
    const id = h.id;
    setTimeout(() => { const cur = allHomework().find((x) => x.id === id); if (!cur) return; const add = Math.max(1, Math.round((cur.total - cur.submitted) * 0.35)); patchHw(cur, { add }); V.log(`${add} submissions received after reminder — ${cur.title}`, { module: M, schoolId: cur.schoolId }); if (V.router.current && V.router.current.id === M && V.router.sub === 'homework') { V.toast(`**${add} more** submitted after the reminder — ${V.fmt.cls(cur.grade, cur.section)}`, { tone: 'good' }); V.refresh(); } }, 6000);
    after ? after() : V.refresh();
  }
  function hwDrawer(h) {
    const draw = (api) => {
      const cur = allHomework().find((x) => x.id === h.id) || h; const rows = hwStudents(cur); const scored = rows.filter((x) => x.score != null);
      api.body.innerHTML = `<div class="kpis" style="box-shadow:none;background:var(--panel-2)">${[['Submitted', `${cur.submitted}/${cur.total}`], ['On time', String(rows.filter((x) => x.status === 'Submitted').length)], ['Checked', String(cur.checked)], ['Average', scored.length ? `${V.avg(scored, (x) => x.score).toFixed(1)}/${cur.max}` : '—']].map(([l, v]) => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v" style="font-size:22px">${v}</div></div>`).join('')}</div>
        <div class="grid g2 mt" style="gap:24px">${V.ui.kv([['Subject', V.esc(cur.subject)], ['Chapter', V.esc(cur.chapter || '—')], ['Type', V.esc(cur.type)], ['Teacher', V.esc(cur.teacher)]])}${V.ui.kv([['Assigned', V.fmt.date(cur.assigned)], ['Due', `${V.fmt.date(cur.due)} · ${dueLabel(cur.due)}`], ['Max marks', String(cur.max)], ['Attachment', cur.attach ? 'Worksheet PDF' : 'None']])}</div>
        <div class="row between mt"><b style="font-size:13px">Students</b><span class="muted" style="font-size:12px">${cur.objective ? 'Auto-marked against the answer key' : cur.scanned ? 'Integrity scan complete' : 'Not scanned yet'}</span></div>
        <div class="list mt-s" style="margin:0 -24px">${rows.map((x) => `<div class="li clk" data-act="hw-stu" data-id="${x.s.id}" style="padding:8px 24px"><span class="muted num" style="width:22px;font-size:12px">${x.s.roll}</span>${V.ui.avatar(x.s.name, { size: 28 })}<div class="t"><b style="font-size:13px">${V.esc(x.s.name)}</b>${x.flag ? `<small style="color:var(--warn)">${V.esc(x.flag.kind)} · ${x.flag.sim}% match</small>` : ''}</div>${x.score != null ? `<span class="num" style="font-weight:600;font-size:13px">${x.score}/${cur.max}</span>` : ''}${V.ui.badge(x.status, HW_TONE[x.status])}</div>`).join('')}</div>`;
    };
    V.ui.drawer({
      title: V.esc(h.title), sub: `${V.fmt.cls(h.grade, h.section)}${V.isGroup() ? ' · ' + short(h.schoolId) : ''} · ${h.subject} · due ${V.fmt.date(h.due, 'day')}`,
      body: '',
      actions: [
        { label: 'Export to gradebook', kind: 'ghost', icon: 'download', keepOpen: true, onClick: () => { V.log(`Exported marks of “${h.title}” to the gradebook`, { module: M, schoolId: h.schoolId }); V.toast('Marks exported to the exams gradebook', { tone: 'good' }); } },
        { label: 'Remind non-submitters', kind: 'soft', icon: 'bell', keepOpen: true, onClick: (api) => remind(allHomework().find((x) => x.id === h.id) || h, () => draw(api)) },
        h.objective ? { label: 'AI check now', kind: 'primary', icon: 'sparkles', keepOpen: true, onClick: (api) => aiCheck(allHomework().find((x) => x.id === h.id) || h, () => draw(api)) } : { label: 'Scan for AI text', kind: 'primary', icon: 'shield-check', keepOpen: true, onClick: (api) => aiScan(allHomework().find((x) => x.id === h.id) || h, () => draw(api)) },
      ],
      onOpen: (api) => { draw(api); V.bind(api.el, { 'hw-stu': (b) => V.openStudent(b.dataset.id) }); },
    });
  }

  /* ------------------------------------------------------------- live tab */
  function tabLive({ pg }) {
    const all = V.db.scope('liveClasses'); const today = V.iso(V.today);
    const done = V.sortBy(all.filter((l) => liveStatus(l) === 'Completed'), (l) => l.date + l.time, -1);
    const up = V.sortBy(all.filter((l) => liveStatus(l) !== 'Completed'), (l) => (isLive(l) ? '0' : '1') + l.date + l.time);
    const recs = done.filter((l) => l.rec);
    const att = V.sum(done, (l) => l.joined) / (V.sum(done, (l) => l.total) || 1);
    const worst = V.sortBy(done.filter((l) => l.total > 5), (l) => l.joined / l.total)[0];
    const lowWatch = V.sortBy(recs, (l) => l.rec.watch)[0];
    const items = [];
    if (worst) items.push({ tone: 'warn', text: `**${worst.subject} ${clsLabel(worst.grade, worst.section)}**${V.isGroup() ? ' (' + short(worst.schoolId) + ')' : ''} had only **${Math.round((worst.joined / worst.total) * 100)}%** online attendance on ${V.fmt.date(worst.date, 'day')}. ${worst.total - worst.joined} students missed “${worst.topic}”.`, action: { label: 'Send recording to absentees', icon: 'send', run: () => { worst.sentTo = worst.total - worst.joined; V.save(); V.log(`Recording of “${worst.topic}” sent to ${worst.total - worst.joined} absentees`, { module: M, schoolId: worst.schoolId }); return `Recording + 3 practice questions sent to ${worst.total - worst.joined} students`; } } });
    if (lowWatch) items.push({ tone: 'info', text: `Viewers drop off after **${Math.round(lowWatch.rec.mins * lowWatch.rec.watch / 100)} minutes** in the “${lowWatch.topic}” recording (${lowWatch.rec.watch}% average watch). AI can cut it into 4 chapter clips with a summary and quiz.`, action: { label: 'Create chapter clips', icon: 'sparkles', run: () => { lowWatch.rec.clips = 4; lowWatch.rec.watch = Math.min(96, lowWatch.rec.watch + 9); V.save(); V.log(`AI split recording “${lowWatch.topic}” into 4 clips with summary and quiz`, { module: M, schoolId: lowWatch.schoolId }); setTimeout(V.refresh, 400); return '4 clips + summary + 5-question quiz published'; } } });
    items.push({ tone: 'good', text: `Online attendance is **${Math.round(att * 100)}%** across ${done.length} recent sessions; join logs sync to the attendance register automatically when a session ends.`, action: { label: 'Sync now', icon: 'refresh', run: () => { V.log(`Synced online attendance of ${done.length} sessions to the register`, { module: M }); return `${done.length} sessions synced to attendance`; } } });
    V.ai.strip(pg.ai, items);

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Live now', value: all.filter(isLive).length, sub: all.filter(isLive).map((l) => `${l.subject} ${clsLabel(l.grade, l.section)}`).slice(0, 1).join('') || 'no session running', icon: 'radio' },
      { label: 'Scheduled', value: up.filter((l) => !isLive(l)).length, sub: `${up.filter((l) => l.date === today && !isLive(l)).length} later today`, icon: 'calendar' },
      { label: 'Online attendance', value: att, fmt: 'pct', sub: 'recent sessions', icon: 'users' },
      { label: 'Recordings', value: recs.length, sub: `${V.fmt.num(V.sum(recs, (l) => l.rec.views))} views`, icon: 'video' },
      { label: 'Watch hours', value: Math.round(V.sum(recs, (l) => (l.rec.views * l.rec.mins * l.rec.watch) / 100 / 60)), sub: 'this week', icon: 'clock' },
    ])}
      <div class="grid g-21 mt">
        <section class="panel"><div class="panel-h"><div><h3>Schedule</h3><p>Live now, today and upcoming</p></div>${V.ui.btn('Schedule a session', { kind: 'soft', size: 'sm', icon: 'plus', act: 'lv-new' })}</div><div id="lms-up"></div></section>
        ${V.ui.panel({ title: V.isGroup() ? 'Online attendance by campus' : 'Online attendance by session', sub: 'Joined ÷ invited', body: '<div id="lms-la"></div>' })}
      </div>
      <section class="panel mt"><div class="panel-h"><div><h3>Recordings library</h3><p>Auto-recorded · AI summaries and chapter clips</p></div></div><div id="lms-rec"></div></section>`;
    const laEl = pg.body.querySelector('#lms-la');
    if (V.isGroup()) V.chart.hbar(laEl, { items: V.schools().map((s, i) => { const l = done.filter((x) => x.schoolId === s.id); const v = V.sum(l, (x) => x.joined) / (V.sum(l, (x) => x.total) || 1); return { label: s.short, sub: `${l.length} sessions`, value: Math.round(v * 100), display: Math.round(v * 100) + '%', color: v < 0.75 ? 'var(--s8)' : V.chart.color(i) }; }), max: 100 });
    else V.chart.hbar(laEl, { items: done.slice(0, 6).map((l) => ({ label: `${l.subject} · ${clsLabel(l.grade, l.section).replace('Class ', '')}`, sub: V.fmt.date(l.date, 'day'), value: Math.round((l.joined / l.total) * 100), display: `${l.joined}/${l.total}`, color: l.joined / l.total < 0.75 ? 'var(--s8)' : 'var(--s1)' })), max: 100 });
    V.ui.table(pg.body.querySelector('#lms-up'), {
      rows: up, pageSize: 6, toolbar: false, empty: 'Nothing scheduled',
      columns: [
        { key: 'subject', label: 'Session', render: (l) => `<div style="min-width:0"><b style="font-weight:560">${V.esc(l.subject)} · ${V.esc(l.kind)}</b><div class="muted ellip" style="font-size:12px;max-width:260px">${V.esc(clsLabel(l.grade, l.section))}${V.isGroup() ? ' · ' + V.esc(short(l.schoolId)) : ''} · ${V.esc(l.topic)}</div></div>` },
        { key: 'teacherId', label: 'Teacher', render: (l) => `<span class="ink2 lms-nw">${V.esc(tname(l.teacherId))}</span>` },
        { key: 'date', label: 'When', render: (l) => `<span class="lms-nw">${l.date === today ? 'Today' : V.fmt.date(l.date, 'day')}</span><div class="muted lms-nw" style="font-size:12px">${l.time} · ${l.dur}m</div>` },
        { key: 'st', label: 'Status', render: (l) => (isLive(l) ? `<span class="row gap-s">${V.ui.badge('Live', 'bad')}<span class="muted num" style="font-size:12px">${l.joined || Math.round(l.total * 0.7)} in</span></span>` : V.ui.badge('Scheduled', 'neutral')) },
        { key: 'x', label: '', align: 'r', render: (l) => `<div class="row gap-s" style="justify-content:flex-end">${isLive(l) ? V.ui.btn('Join', { kind: 'brand', size: 'xs', icon: 'video', attrs: 'data-ract="join"' }) : V.ui.btn('Start', { kind: 'soft', size: 'xs', icon: 'play', attrs: 'data-ract="start"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'copy', tip: 'Copy join link', attrs: 'data-ract="copy"' })}${!isLive(l) ? V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'x', tip: 'Cancel session', attrs: 'data-ract="cancel"' }) : ''}</div>` },
      ],
      actions: {
        join: (l) => classroom(l),
        start: (l) => { l.started = true; l.date = today; const n = V.nowAt(); l.time = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; V.save(); V.log(`Started live ${l.subject} session for ${clsLabel(l.grade, l.section)}`, { module: M, schoolId: l.schoolId }); V.toast(`Session started — ${l.total} students notified to join`, { tone: 'good' }); V.refresh(); classroom(l); },
        copy: (l) => { try { const pr = navigator.clipboard && navigator.clipboard.writeText('https://' + l.link); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* clipboard blocked */ } V.log(`Copied join link for ${l.subject} ${clsLabel(l.grade, l.section)}`, { module: M, schoolId: l.schoolId }); V.toast(`Link copied — ${l.link}`, { tone: 'good' }); },
        cancel: async (l) => { if (!(await V.ui.confirm({ title: 'Cancel this live session?', text: `${l.subject} · ${clsLabel(l.grade, l.section)} · ${V.fmt.date(l.date, 'day')} ${l.time}. Students and parents get a cancellation notice.`, yes: 'Cancel session', tone: 'danger' }))) return; V.db.remove('liveClasses', l.id); V.log(`Cancelled live ${l.subject} session (${clsLabel(l.grade, l.section)}, ${V.fmt.date(l.date, 'short')})`, { module: M, schoolId: l.schoolId }); V.toast('Session cancelled — notice sent', { tone: 'warn' }); V.refresh(); },
      },
      onRow: (l) => (isLive(l) ? classroom(l) : null),
    });
    V.ui.table(pg.body.querySelector('#lms-rec'), {
      rows: recs, pageSize: 6, search: 'Search recordings…', searchKeys: ['subject', 'topic', (l) => tname(l.teacherId)],
      filters: [...(V.isGroup() ? [{ key: 'schoolId', label: 'All campuses', options: V.schools().map((s) => ({ value: s.id, label: s.short })) }] : []), { key: 'subject', label: 'All subjects' }],
      columns: [
        { key: 'topic', label: 'Recording', render: (l) => `<div class="row gap-s"><span class="lms-kind">${V.icon('play', 14)}</span><div style="min-width:0"><b style="font-weight:560" class="ellip">${V.esc(l.topic)}</b><div class="muted" style="font-size:12px">${V.esc(l.subject)} · ${V.esc(clsLabel(l.grade, l.section))}${V.isGroup() ? ' · ' + V.esc(short(l.schoolId)) : ''}</div></div></div>` },
        { key: 'teacherId', label: 'Teacher', render: (l) => `<span class="ink2">${V.esc(tname(l.teacherId))}</span>` },
        { key: 'date', label: 'Recorded', sort: true, render: (l) => `${V.fmt.date(l.date, 'short')}<div class="muted" style="font-size:12px">${l.rec.mins} min${l.rec.clips ? ' · ' + l.rec.clips + ' clips' : ''}</div>` },
        { key: 'att', label: 'Attended', sort: (l) => l.joined / l.total, render: (l) => `<div class="row gap-s">${V.ui.progress(l.joined / l.total, { tone: pctTone(l.joined / l.total), w: 54 })}<span class="num" style="font-size:12.5px">${l.joined}/${l.total}</span></div>` },
        { key: 'views', label: 'Views', align: 'r', sort: (l) => l.rec.views, render: (l) => `<span class="num">${l.rec.views}</span><div class="muted" style="font-size:12px">${l.rec.watch}% watched</div>` },
        { key: 'x', label: '', align: 'r', render: (l) => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('AI summary', { kind: 'ai', size: 'xs', icon: 'sparkles', attrs: 'data-ract="sum"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'send', tip: l.sentTo ? `Sent to ${l.sentTo} absentees` : 'Send to absentees', attrs: 'data-ract="send"' })}</div>` },
      ],
      actions: {
        sum: (l) => recSummary(l),
        send: (l) => { const n = l.total - l.joined; l.sentTo = n; V.save(); V.log(`Recording “${l.topic}” shared with ${n} absentees`, { module: M, schoolId: l.schoolId }); V.toast(`Shared with ${n} students who missed it`, { tone: 'good' }); },
      },
      onRow: (l) => recSummary(l),
    });
    V.bind(pg.body, { 'lv-new': () => liveForm() });
  }
  function classroom(l) {
    const studs = (l.section === 'All' ? V.studentsOf(l.schoolId, l.grade) : V.studentsOf(l.schoolId, l.grade, l.section));
    const joinedN = l.joined || Math.round(studs.length * 0.78);
    const inSet = new Set(V.sortBy(studs, (s) => V.hash(l.id + s.id) % 997 + s.risk * 3).slice(0, joinedN).map((s) => s.id));
    V.ui.modal({
      size: 'xl', title: `${V.esc(l.subject)} · ${V.esc(l.kind)} <span class="badge b-bad" style="margin-left:6px"><i></i>Live</span>`, sub: `${clsLabel(l.grade, l.section)} · ${l.topic} · ${tname(l.teacherId)} · ${l.link}`,
      body: `<div class="row between" style="margin-bottom:12px"><span class="muted">${inSet.size} of ${studs.length} joined · join log captured for online attendance</span>${V.ui.badge(`${studs.length - inSet.size} not joined`, 'warn')}</div><div class="lms-tiles">${V.sortBy(studs, (s) => (inSet.has(s.id) ? 0 : 1)).map((s) => `<div class="lms-tile ${inSet.has(s.id) ? '' : 'off'}">${V.ui.avatar(s.name, { size: 36 })}<span class="ellip" style="max-width:84px">${V.esc(s.first)}</span></div>`).join('')}</div>`,
      actions: [
        { label: 'Nudge absentees', kind: 'ghost', icon: 'bell', keepOpen: true, onClick: () => { V.log(`Live-class join nudge sent to ${studs.length - inSet.size} students`, { module: M, schoolId: l.schoolId }); V.toast(`Nudge sent to ${studs.length - inSet.size} students and parents`, { tone: 'good' }); } },
        { label: 'End & save recording', kind: 'primary', icon: 'stop', onClick: () => { l.ended = true; l.joined = inSet.size; l.rec = { mins: l.dur - 3, views: 0, watch: 0 }; V.save(); V.log(`Ended live session ${l.subject} ${clsLabel(l.grade, l.section)} — ${inSet.size}/${studs.length} attended, recording saved`, { module: M, schoolId: l.schoolId }); V.toast(`Session ended — attendance ${inSet.size}/${studs.length} synced, recording processing`, { tone: 'good' }); V.refresh(); } },
      ],
    });
  }
  function recSummary(l) {
    V.ui.modal({
      size: 'lg', title: `AI summary — ${V.esc(l.topic)}`, sub: `${l.subject} · ${clsLabel(l.grade, l.section)} · ${l.rec.mins} min · ${tname(l.teacherId)}`,
      body: '<div class="ai-text" id="lms-sum"><div class="shimmer" style="width:80%"></div><div class="shimmer mt-s" style="width:90%"></div><div class="shimmer mt-s" style="width:65%"></div></div>',
      actions: [{ label: 'Share with class', kind: 'primary', icon: 'send', onClick: () => { V.log(`AI summary of “${l.topic}” shared with ${clsLabel(l.grade, l.section)}`, { module: M, schoolId: l.schoolId }); V.toast('Summary and clips shared on the student app', { tone: 'good' }); } }],
      onOpen: async (api) => {
        await V.ai.think(600, 1000);
        const mins = l.rec.mins; const cuts = [0, Math.round(mins * 0.18), Math.round(mins * 0.45), Math.round(mins * 0.72)];
        const ts = (m) => `${String(Math.floor(m)).padStart(2, '0')}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}`;
        const qs = questionsFor(l.grade, l.subject, l.topic, V.hash('rs' + l.id), 3, ['MCQ', 'Short answer', 'Fill in the blanks'], 'Standard');
        const el = api.el.querySelector('#lms-sum'); if (!el) return;
        await V.ai.typewrite(el, `<p>${V.md(`In this ${l.kind.toLowerCase()} session, ${tname(l.teacherId)} covered **${l.topic}** for ${clsLabel(l.grade, l.section)}. ${l.joined} of ${l.total} students attended; ${Math.round(l.rec.watch)}% of the recording is watched on average.`)}</p><h4 style="font-size:13px;margin:14px 0 6px">Chapters</h4><div class="lms-flow">${['Recap and warm-up questions', `Core concept — ${l.topic}`, 'Worked examples and student doubts', 'Practice and exit questions'].map((t, i) => `<b>${ts(cuts[i])}</b><span></span><span>${V.esc(t)}</span>`).join('')}</div><h4 style="font-size:13px;margin:14px 0 6px">Quick check for viewers</h4><ol style="margin:0;padding-left:18px;color:var(--ink-2);font-size:13.5px;line-height:1.65">${qs.map((q) => `<li>${V.esc(q.q)}</li>`).join('')}</ol>`);
      },
    });
  }

  /* ---------------------------------------------------------- content tab */
  function tabContent({ pg, ctx, cov }) {
    const items = V.db.scope('lmsContent');
    fitGen(ws);
    const behindNoContent = V.sortBy(cov.filter((c) => (c.status === 'Behind' || c.status === 'Critical') && !items.some((x) => x.grade === c.grade && x.subject === c.subject && x.chapter === c.next)), (c) => c.gap).slice(0, 5);
    const top = V.sortBy(items, (x) => -x.views * (x.rating >= 4.4 ? 1 : 0.5))[0];
    const strip = [];
    if (behindNoContent.length) strip.push({ tone: 'warn', text: `**${behindNoContent.length} behind-schedule chapters** have no digital content yet: ${behindNoContent.slice(0, 3).map((c) => `${V.fmt.grade(c.grade).replace('Class ', '')} ${c.subject} — ${c.next}`).join('; ')}. Short explainers help students catch up at home.`, action: { label: 'Generate explainers + notes', icon: 'sparkles', run: () => { behindNoContent.forEach((c) => { V.db.add('lmsContent', { schoolId: null, grade: c.grade, subject: c.subject, chapter: c.next, title: `${c.next} — 6-minute explainer`, kind: 'Video', len: 6, views: 0, rating: 0, src: 'Vidyora AI', by: 'Vidyora AI (teacher review pending)', added: V.iso(V.today) }); V.db.add('lmsContent', { schoolId: null, grade: c.grade, subject: c.subject, chapter: c.next, title: `${c.next} — revision notes`, kind: 'Notes', len: 4, views: 0, rating: 0, src: 'Vidyora AI', by: 'Vidyora AI (teacher review pending)', added: V.iso(V.today) }); }); V.log(`AI generated explainers and notes for ${behindNoContent.length} behind-schedule chapters`, { module: M }); setTimeout(V.refresh, 400); return `${behindNoContent.length * 2} items drafted — sent to subject teachers for review`; } } });
    if (top) strip.push({ tone: 'good', text: `Most used this term: **${top.title}** (${V.fmt.num(top.views)} views, rated ${top.rating}). Content from the academic cell is reused across all ${V.schools().length} campuses.`, action: { label: 'Feature on student app', icon: 'star', run: () => { top.featured = true; V.save(); V.log(`Featured “${top.title}” on the student app`, { module: M }); return 'Featured on the student app home screen'; } } });
    V.ai.strip(pg.ai, strip);
    const kinds = V.countBy(items, (x) => x.kind);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Content items', value: items.length, sub: `${items.filter((x) => !x.schoolId).length} shared group-wide`, icon: 'layers' },
      { label: 'Videos', value: kinds.Video || 0, sub: `${V.sum(items.filter((x) => x.kind === 'Video'), (x) => x.len)} minutes`, icon: 'play' },
      { label: 'Worksheets', value: kinds.Worksheet || 0, sub: `${items.filter((x) => x.src === 'Vidyora AI').length} AI-made`, icon: 'clipboard-check' },
      { label: 'Views this term', value: V.sum(items, (x) => x.views), icon: 'eye' },
      { label: 'Average rating', value: V.avg(items.filter((x) => x.rating), (x) => x.rating), fmt: 'dec', sub: 'by students', icon: 'star' },
    ])}
      <div class="grid g-12 mt">
        ${V.ui.panel({ title: 'Library mix', sub: 'By content type', body: '<div id="lms-k1"></div><div class="mt" id="lms-k2"></div>' })}
        ${V.ui.panel({ id: 'lms-wsp', title: '<span class="row gap-s"><span class="orb sm"></span>Make a worksheet</span>', sub: 'CBSE question types · answer key · printable', body: '<div id="lms-wsf"></div><div id="lms-wso" class="mt hide"><div class="row between" style="margin-bottom:10px"><span class="muted" id="lms-wsn"></span><div class="row gap-s" id="lms-wsa"></div></div><div id="lms-wsb"></div></div>' })}
      </div>
      <section class="panel mt" id="lms-ct"></section>`;
    V.chart.donut(pg.body.querySelector('#lms-k1'), { items: ['Video', 'Notes', 'Worksheet', 'Simulation', 'Presentation'].map((k) => ({ label: k, value: kinds[k] || 0 })), size: 130, thickness: 16 });
    const bySub = V.countBy(items, (x) => x.subject);
    V.chart.hbar(pg.body.querySelector('#lms-k2'), { items: V.sortBy(Object.entries(bySub), (x) => -x[1]).slice(0, 6).map(([k, v], i) => ({ label: k, value: v, color: V.chart.color(i) })) });

    const wf = pg.body.querySelector('#lms-wsf');
    const drawWs = () => {
      const subs = acadSubjects(ws.grade); const chs = chaptersFor(ws.grade, ws.subject);
      wf.innerHTML = `<div class="fgrid"><div class="f"><label>Class</label><select class="sel" data-wc="grade">${gradesInScope().map((g) => `<option value="${g}" ${g === ws.grade ? 'selected' : ''}>${V.esc(V.fmt.grade(g))}</option>`).join('')}</select></div><div class="f"><label>Subject</label><select class="sel" data-wc="subject">${subs.map((s) => `<option ${s === ws.subject ? 'selected' : ''}>${V.esc(s)}</option>`).join('')}</select></div><div class="f span2"><label>Chapter</label><select class="sel" data-wc="chapter">${chs.map((c, i) => `<option value="${V.esc(c)}" ${c === ws.chapter ? 'selected' : ''}>${i + 1}. ${V.esc(c)}${QB[c] ? ' · question bank' : ''}</option>`).join('')}</select></div>
        <div class="f"><label>Difficulty</label>${V.ui.seg(['Foundation', 'Standard', 'Challenge'], ws.diff, 'ws-diff')}</div><div class="f"><label>Questions</label>${V.ui.seg(['5', '10', '15', '20'], String(ws.n), 'ws-n')}</div>
        <div class="f span2"><label>Question types</label><div class="f-chips">${QTYPES.map((t) => `<button type="button" class="chip ${ws.types.includes(t) ? 'on' : ''}" data-act="ws-type" data-v="${V.esc(t)}">${V.esc(t)}</button>`).join('')}</div></div></div>
        <div class="row mt">${V.ui.btn('Make worksheet', { kind: 'brand', icon: 'sparkles', act: 'ws-go' })}${V.ui.btn('Speak instead', { kind: 'soft', icon: 'mic', act: 'ws-voice' })}</div>`;
    };
    drawWs();
    wf.addEventListener('change', (e) => { const k = e.target.dataset.wc; if (!k) return; ws[k] = e.target.value; if (k !== 'chapter') { ws.subject = acadSubjects(ws.grade).includes(ws.subject) ? ws.subject : acadSubjects(ws.grade)[0]; ws.chapter = chaptersFor(ws.grade, ws.subject)[0]; } fitGen(ws); drawWs(); });
    const wo = pg.body.querySelector('#lms-wso');
    const runWs = async () => {
      wo.classList.remove('hide'); const b = wo.querySelector('#lms-wsb'); wo.querySelector('#lms-wsa').innerHTML = '';
      wo.querySelector('#lms-wsn').textContent = `Drafting ${ws.n} questions…`;
      b.innerHTML = '<div class="shimmer" style="width:85%"></div><div class="shimmer mt-s" style="width:70%"></div><div class="shimmer mt-s" style="width:90%"></div>';
      await V.ai.think(700, 1100);
      const qs = questionsFor(ws.grade, ws.subject, ws.chapter, V.hash(`ws|${ws.grade}|${ws.subject}|${ws.chapter}|${ws.diff}|${Date.now() % 97}`), ws.n, ws.types, ws.diff);
      ws.last = { grade: ws.grade, subject: ws.subject, chapter: ws.chapter, diff: ws.diff, qs };
      await V.ai.typewrite(b, worksheetHtml(ws.last, false));
      wo.querySelector('#lms-wsn').textContent = `${qs.length} questions · ${V.sum(qs, (q) => MARKS[q.t])} marks${QB[ws.chapter] ? ' · from the chapter question bank' : ' · competency templates'}`;
      wo.querySelector('#lms-wsa').innerHTML = `${V.ui.btn('Answer key', { kind: 'ghost', size: 'sm', icon: 'eye', act: 'ws-key' })}${V.ui.btn('Print', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'ws-print' })}${V.ui.btn('Save to library', { kind: 'soft', size: 'sm', icon: 'download', act: 'ws-save' })}${V.ui.btn('Assign', { kind: 'primary', size: 'sm', icon: 'send', act: 'ws-assign' })}`;
      V.log(`AI worksheet generated — ${V.fmt.grade(ws.grade)} ${ws.subject}, ${ws.chapter} (${qs.length} Qs, ${ws.diff})`, { module: M });
    };
    if (ctx.query.ws) setTimeout(() => { pg.body.querySelector('#lms-wsp').scrollIntoView({ behavior: 'smooth', block: 'start' }); runWs(); }, 250);

    const api = V.ui.table(pg.body.querySelector('#lms-ct'), {
      rows: V.sortBy(items, (x) => x.added, -1), pageSize: 10, search: 'Search title or chapter…', searchKeys: ['title', 'chapter', 'subject', 'by'],
      filters: [{ key: 'grade', label: 'All classes', options: V.GRADES.filter((g) => items.some((x) => x.grade === g)).map((g) => ({ value: g, label: V.fmt.grade(g) })) }, { key: 'subject', label: 'All subjects' }, { key: 'kind', label: 'All types', options: ['Video', 'Notes', 'Worksheet', 'Simulation', 'Presentation'] }, { key: 'src', label: 'Any source' }],
      columns: [
        { key: 'title', label: 'Content', render: (x) => `<div class="row gap-s"><span class="lms-kind">${V.icon(KIND_ICON[x.kind] || 'file', 15)}</span><div style="min-width:0;max-width:360px"><b style="font-weight:560" class="ellip" title="${V.esc(x.title)}">${V.esc(x.title)}</b><div class="muted" style="font-size:12px">${V.esc(V.fmt.grade(x.grade))} · ${V.esc(x.subject)}${x.featured ? ' · featured' : ''}</div></div></div>` },
        { key: 'kind', label: 'Type', render: (x) => `${V.esc(x.kind)}<div class="muted" style="font-size:12px">${x.kind === 'Video' || x.kind === 'Simulation' ? x.len + ' min' : x.kind === 'Worksheet' ? x.len + ' questions' : x.len + (x.kind === 'Presentation' ? ' slides' : ' pages')}</div>` },
        { key: 'src', label: 'Source', render: (x) => V.ui.badge(x.src, x.src === 'Vidyora AI' ? 'ai' : x.src === 'Teacher-made' ? 'brand' : x.src === 'NCERT / DIKSHA' ? 'info' : 'neutral') },
        { key: 'views', label: 'Views', align: 'r', sort: true, render: (x) => `<span class="num">${V.fmt.num(x.views)}</span>` },
        { key: 'rating', label: 'Rating', align: 'r', sort: true, render: (x) => (x.rating ? `<span class="num">${x.rating.toFixed(1)}</span>` : '<span class="muted">New</span>') },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end">${V.ui.btn('Assign', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="assign"' })}${V.ui.btn('', { kind: 'ghost', size: 'xs', icon: 'eye', tip: 'Preview', attrs: 'data-ract="prev"' })}</div>` },
      ],
      actions: { assign: (x) => assignContent(x), prev: (x) => previewContent(x) },
      onRow: (x) => previewContent(x),
    });

    V.bind(pg.body, {
      'ws-diff': (b) => { ws.diff = b.dataset.v; V.$$('[data-act="ws-diff"]', wf).forEach((x) => x.classList.toggle('on', x === b)); },
      'ws-n': (b) => { ws.n = +b.dataset.v; V.$$('[data-act="ws-n"]', wf).forEach((x) => x.classList.toggle('on', x === b)); },
      'ws-type': (b) => { const t = b.dataset.v; ws.types = ws.types.includes(t) ? ws.types.filter((x) => x !== t) : [...ws.types, t]; if (!ws.types.length) ws.types = [t]; b.classList.toggle('on', ws.types.includes(t)); },
      'ws-go': () => runWs(),
      'ws-voice': () => worksheetForm(() => { drawWs(); runWs(); }),
      'ws-key': (b) => { if (!ws.last) return; const on = !b.classList.contains('on'); b.classList.toggle('on', on); wo.querySelector('#lms-wsb').innerHTML = worksheetHtml(ws.last, on); },
      'ws-print': () => { if (!ws.last) return; V.ui.print(`Worksheet — ${ws.last.chapter}`, worksheetHtml(ws.last, true), PRINT_CSS); V.log(`Printed worksheet — ${ws.last.chapter}`, { module: M }); },
      'ws-save': (b) => { if (!ws.last) return; V.db.add('lmsContent', { schoolId: V.isGroup() ? null : V.state.ui.school, grade: ws.last.grade, subject: ws.last.subject, chapter: ws.last.chapter, title: `${ws.last.chapter} — ${ws.last.diff.toLowerCase()} worksheet`, kind: 'Worksheet', len: ws.last.qs.length, views: 0, rating: 0, src: 'Vidyora AI', by: V.role().name, added: V.iso(V.today) }); V.log(`Saved AI worksheet to the library — ${ws.last.chapter}`, { module: M }); V.toast('Saved to the content library', { tone: 'good' }); b.outerHTML = V.ui.badge('Saved', 'good'); api.setRows(V.sortBy(V.db.scope('lmsContent'), (x) => x.added, -1)); },
      'ws-assign': () => { if (!ws.last) return; hwForm({ grade: ws.last.grade, subject: ws.last.subject, type: 'Worksheet', title: `Worksheet — ${ws.last.chapter}`, max: V.sum(ws.last.qs, (q) => MARKS[q.t]), attach: true, notes: `${ws.last.qs.length} questions (${ws.last.diff}). Answer key held by the teacher.` }, () => V.go('lms/homework')); },
    });
  }
  function previewContent(x) {
    const qs = x.kind === 'Worksheet' ? questionsFor(x.grade, x.subject, x.chapter, V.hash(x.id), Math.min(8, x.len), null, 'Standard') : [];
    V.ui.modal({
      size: 'lg', title: V.esc(x.title), sub: `${V.fmt.grade(x.grade)} · ${x.subject} · ${x.kind} · ${x.src} · added ${V.fmt.date(x.added)}`,
      body: x.kind === 'Worksheet' ? worksheetHtml({ grade: x.grade, subject: x.subject, chapter: x.chapter, diff: 'Standard', qs }, false)
        : `<div class="row" style="gap:18px;align-items:flex-start"><span class="lms-kind" style="width:56px;height:56px;border-radius:16px">${V.icon(KIND_ICON[x.kind] || 'file', 24)}</span><div class="grow">${V.ui.kv([['Chapter', V.esc(x.chapter)], ['Length', x.kind === 'Video' || x.kind === 'Simulation' ? `${x.len} minutes` : `${x.len} ${x.kind === 'Presentation' ? 'slides' : 'pages'}`], ['Created by', V.esc(x.by)], ['Views', V.fmt.num(x.views)], ['Rating', x.rating ? x.rating.toFixed(1) + ' / 5' : 'Not rated yet']])}<p class="muted mt" style="font-size:13px">${V.esc(x.kind === 'Simulation' ? 'Interactive lab — students change variables and record observations; teacher sees each student’s attempts.' : x.kind === 'Video' ? 'Captioned in English and Hindi · auto-generated chapter markers and a 5-question check at the end.' : 'Mobile-friendly · downloadable for offline reading.')}</p></div></div>`,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Assign to a class', kind: 'primary', icon: 'send', onClick: () => assignContent(x) }],
    });
  }
  function assignContent(x) {
    const sid = V.activeSchoolId(); const sc = V.schoolOf(sid);
    if (!sc.grades.includes(x.grade)) return V.toast(`${sc.short} has no ${V.fmt.grade(x.grade)} — switch campus to assign this`, { tone: 'warn' });
    V.ui.form({
      title: 'Assign content', sub: `${x.title} → ${V.fmt.grade(x.grade)}, ${sc.short}`, voiceSample: 'section B due Monday',
      values: { section: 'A', due: V.iso(V.addDays(V.today, 2)) },
      fields: [{ key: 'section', label: 'Section', type: 'select', options: [...'ABCDE'.slice(0, sc.sections).split('').map((s) => ({ value: s, label: 'Section ' + s })), { value: 'All', label: 'All sections' }], required: true, aliases: ['section'] }, { key: 'due', label: 'Complete by', type: 'date', required: true, aliases: ['due', 'by', 'complete by'] }, { key: 'note', label: 'Note to students', type: 'textarea', aliases: ['note', 'message'] }],
      submitLabel: 'Assign', submitIcon: 'send',
      onSubmit: (v) => {
        const secs = v.section === 'All' ? 'ABCDE'.slice(0, sc.sections).split('') : [v.section]; const type = x.kind === 'Worksheet' ? 'Worksheet' : 'Reading log';
        secs.forEach((sec) => { const total = V.studentsOf(sid, x.grade, sec).length; V.db.add('homework', { schoolId: sid, grade: x.grade, section: sec, subject: x.subject, chapter: x.chapter, type, title: x.kind === 'Worksheet' ? x.title : `${x.kind === 'Video' ? 'Watch' : 'Read'} — ${x.title}`, assigned: V.iso(V.today), due: v.due, max: MAXM[type], total, submitted: 0, checked: 0, objective: OBJECTIVE.includes(type), flaggedN: 0, scanned: true, attach: true, teacher: V.role().name, notes: v.note, remindedAt: null }); });
        x.views += 1; V.save();
        V.log(`Assigned “${x.title}” to ${secs.map((s) => V.fmt.cls(x.grade, s)).join(', ')}`, { module: M, schoolId: sid });
        V.toast(`Assigned to ${secs.map((s) => V.fmt.cls(x.grade, s)).join(', ')} — appears in Homework`, { tone: 'good', action: { label: 'View', run: () => V.go('lms/homework') } });
      },
    });
  }

  /* ------------------------------------------------------------ tutor tab */
  function tabTutor({ pg }) {
    const doubts = V.db.scope('tutorDoubts'); const lang = tutor.lang || V.state.ui.lang;
    const pool = V.db.scope('students', (s) => s.status === 'Active' && V.gradeIndex(s.grade) >= 9);
    const studs = V.sortBy(V.sortBy(pool.length ? pool : V.db.scope('students', (s) => s.status === 'Active'), (s) => V.hash('tu' + s.id)).slice(0, 24), (s) => s.name);
    if (!tutor.sid || !studs.some((s) => s.id === tutor.sid)) { tutor.sid = studs[0] && studs[0].id; tutor.chat = []; }
    const st = V.db.get('students', tutor.sid); const subs = st ? acadSubjects(st.grade) : ['Mathematics'];
    if (!subs.includes(tutor.subject)) tutor.subject = subs.includes('Mathematics') ? 'Mathematics' : subs[0];
    const topD = V.sortBy(Object.values(V.groupBy(doubts, (d) => d.topic)).map((l) => ({ topic: l[0].topic, sub: l[0].subject, n: V.sum(l, (d) => d.n), open: V.sum(l, (d) => d.open), list: l })), (x) => -x.n);
    const t0 = topD[0];
    V.ai.strip(pg.ai, [
      t0 && { tone: 'warn', text: `Top doubt this week: **${t0.topic}** — ${t0.n} questions from ${t0.list.map((d) => V.fmt.grade(d.grade) + (V.isGroup() ? ' (' + short(d.schoolId) + ')' : '')).slice(0, 3).join(', ')}. When this many students ask the same thing, a 10-minute re-teach in class usually clears it.`, action: { label: 'Plan a re-teach', icon: 'book-open', run: () => { const d = t0.list[0]; const subj = acadSubjects(d.grade).includes(d.subject) ? d.subject : acadSubjects(d.grade)[0]; const ch = chapterIn(t0.topic, d.grade, subj) || coverageOf(d.schoolId, d.grade, subj).next; V.log(`Re-teach planned for “${t0.topic}” (${V.fmt.grade(d.grade)})`, { module: M, schoolId: d.schoolId }); setTimeout(() => V.go(`lms/plans?class=${d.grade}&subject=${encodeURIComponent(subj)}&chapter=${encodeURIComponent(ch)}&go=1`), 700); return 'Opening a 10-minute re-teach plan'; } } },
      { tone: 'info', text: `**${V.sum(doubts, (d) => d.open)} doubts** were escalated to teachers because students marked the AI answer “still confused”. Average teacher response time is 3 h 40 min.`, action: { label: 'Nudge teachers', icon: 'bell', run: () => { doubts.forEach((d) => { d.open = Math.max(0, d.open - 1); }); V.save(); V.log('Nudged teachers on escalated AI-tutor doubts', { module: M }); setTimeout(V.refresh, 400); return 'Teachers nudged on the app'; } } },
    ].filter(Boolean));

    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Doubts this week', value: V.sum(doubts, (d) => d.n), sub: `${doubts.length} topics`, icon: 'message' },
      { label: 'Resolved by AI', value: 1 - V.sum(doubts, (d) => d.open) / (V.sum(doubts, (d) => d.n) || 1), fmt: 'pct', sub: 'student marked helpful', icon: 'check-circle' },
      { label: 'Escalated to teachers', value: V.sum(doubts, (d) => d.open), sub: 'still confused', icon: 'users' },
      { label: 'Median response', value: '3.8 s', sub: 'step-by-step, EN + हिं', icon: 'zap' },
    ])}
      <div class="grid g-21 mt">
        <section class="panel"><div class="panel-h"><div><h3 class="row gap-s"><span class="orb sm"></span>AI doubt tutor</h3><p>What a student sees in the app · Socratic, step by step · never just the answer</p></div><div class="row gap-s">${V.ui.seg([{ id: 'en', label: 'English' }, { id: 'hi', label: 'हिन्दी' }], lang, 'tu-lang')}</div></div>
          <div class="panel-b"><div class="row wrap gap-s" style="margin-bottom:12px"><select class="sel" data-tu="sid" style="width:auto;min-width:230px">${studs.map((s) => `<option value="${s.id}" ${s.id === tutor.sid ? 'selected' : ''}>${V.esc(s.name)} · ${V.fmt.cls(s.grade, s.section)}${V.isGroup() ? ' · ' + V.esc(short(s.schoolId)) : ''}</option>`).join('')}</select><select class="sel" data-tu="subject" style="width:auto;min-width:170px">${subs.map((s) => `<option ${s === tutor.subject ? 'selected' : ''}>${V.esc(s)}</option>`).join('')}</select>${st ? `<span class="muted" style="font-size:12.5px">Avg ${st.score}% · ${V.riskLabel(st.risk).toLowerCase()} risk</span>` : ''}</div>
          <div class="lms-chat" id="lms-chat"></div>
          <div class="lms-sugg" id="lms-sugg">${(SUGG[family(tutor.subject) === 'math' ? 'Mathematics' : family(tutor.subject) === 'sci' ? 'Science' : tutor.subject] || SUGG.Mathematics).map((q) => `<button type="button" class="chip" data-act="tu-sug" data-q="${V.esc(q)}">${V.esc(q)}</button>`).join('')}</div>
          <div class="lms-in"><input id="lms-q" placeholder="${lang === 'hi' ? 'अपना प्रश्न लिखें…' : 'Type a doubt, e.g. how do resistors in parallel work?'}">${V.ui.btn('', { kind: 'soft', size: 'sm', icon: 'mic', act: 'tu-mic', tip: 'Ask by voice' })}${V.ui.btn('Ask', { kind: 'primary', size: 'sm', icon: 'send', act: 'tu-ask' })}</div></div></section>
        <section class="panel"><div class="panel-h"><div><h3>Trending doubts</h3><p>Teacher view · ${V.isGroup() ? 'all campuses' : 'this campus'} · this week</p></div></div><div class="panel-b"><div id="lms-td"></div></div><div id="lms-tdl"></div></section>
      </div>`;
    V.chart.hbar(pg.body.querySelector('#lms-td'), { items: topD.slice(0, 6).map((x, i) => ({ label: x.topic, value: x.n, color: V.chart.color(i), display: `${x.n}${x.open ? ' · ' + x.open + ' open' : ''}` })) });
    pg.body.querySelector('#lms-tdl').innerHTML = `<div class="list" style="padding-bottom:8px">${topD.slice(0, 4).map((x, i) => `<div class="li"><span class="ico ${x.open > 3 ? 'warn' : ''}">${V.icon('message', 16)}</span><div class="t"><b class="ellip">${V.esc(x.topic)}</b><small>${V.esc(x.sub)} · ${x.n} asked · ${x.open} escalated</small></div>${V.ui.btn('Explainer', { kind: 'ai', size: 'xs', icon: 'sparkles', act: 'tu-exp', id: i })}</div>`).join('')}</div>`;

    const chat = pg.body.querySelector('#lms-chat'); const input = pg.body.querySelector('#lms-q');
    const addMe = (t) => { chat.insertAdjacentHTML('beforeend', `<div class="lms-m me">${V.esc(t)}</div>`); chat.scrollTop = chat.scrollHeight; };
    const addAi = (html, after) => { const m = document.createElement('div'); m.className = 'lms-m ai'; m.innerHTML = '<span class="orb sm" style="margin-top:4px"></span><div class="bub"></div>'; chat.appendChild(m); const b = m.querySelector('.bub'); chat.scrollTop = chat.scrollHeight; return V.ai.typewrite(b, html).then(() => { if (after) b.insertAdjacentHTML('beforeend', after); chat.scrollTop = chat.scrollHeight; }); };
    const greet = () => { const s = V.db.get('students', tutor.sid); const l = tutor.lang || V.state.ui.lang; chat.innerHTML = ''; tutor.chat.forEach((m) => { if (m.me) chat.insertAdjacentHTML('beforeend', `<div class="lms-m me">${V.esc(m.me)}</div>`); else chat.insertAdjacentHTML('beforeend', `<div class="lms-m ai"><span class="orb sm" style="margin-top:4px"></span><div class="bub">${m.html}</div></div>`); }); if (!tutor.chat.length) chat.insertAdjacentHTML('beforeend', `<div class="lms-m ai"><span class="orb sm" style="margin-top:4px"></span><div class="bub">${V.md(l === 'hi' ? `नमस्ते ${s ? s.first : ''}! ${tutor.subject} में कोई भी प्रश्न पूछिए — मैं हल चरण-दर-चरण समझाऊँगा, सीधे उत्तर नहीं दूँगा।` : `Hi ${s ? s.first : ''}! Ask me anything in **${tutor.subject}** — I’ll walk you through it step by step rather than just giving the answer.`)}</div></div>`); chat.scrollTop = chat.scrollHeight; };
    greet();
    const ask = async (q) => {
      q = String(q || '').trim(); if (!q) return; input.value = ''; addMe(q); tutor.chat.push({ me: q });
      const l = tutor.lang || V.state.ui.lang; const s = V.db.get('students', tutor.sid);
      const dots = document.createElement('div'); dots.className = 'lms-m ai'; dots.innerHTML = '<span class="orb sm" style="margin-top:4px"></span><div class="bub"><span class="dots"><i></i><i></i><i></i></span></div>'; chat.appendChild(dots); chat.scrollTop = chat.scrollHeight;
      await V.ai.think(600, 1000); dots.remove();
      const a = tutorAnswer(q, tutor.subject, l, s);
      const html = `${V.md(l === 'hi' ? 'चलिए, इसे चरणों में समझते हैं:' : 'Let’s work through it:')}<ol class="lms-steps">${a.steps.map((x) => `<li>${V.md(x)}</li>`).join('')}</ol><div style="margin-top:6px">${V.md(a.check)}</div><div class="lms-ref">${V.icon('book', 12)}${V.esc(a.ref)}</div>`;
      tutor.chat.push({ html });
      await addAi(html, `<div class="row gap-s mt-s" data-tu-acts>${V.ui.btn(l === 'hi' ? 'समझ गया' : 'Got it', { kind: 'good', size: 'xs', icon: 'thumb', act: 'tu-ok' })}${V.ui.btn(l === 'hi' ? 'अभी भी उलझन' : 'Still confused', { kind: 'ghost', size: 'xs', icon: 'users', act: 'tu-esc' })}${V.ui.btn(l === 'hi' ? '3 अभ्यास प्रश्न' : 'Practice 3 similar', { kind: 'soft', size: 'xs', icon: 'clipboard-check', act: 'tu-prac' })}</div>`);
      const sid = s ? s.schoolId : V.activeSchoolId();
      const d = V.db.find('tutorDoubts', (x) => x.schoolId === sid && x.topic === a.topic);
      if (d) { d.n += 1; d.last = Date.now(); V.save(); } else V.db.add('tutorDoubts', { schoolId: sid, grade: s ? s.grade : '9', subject: a.sub || tutor.subject, topic: a.topic, n: 1, open: 0, last: Date.now() });
      tutor.lastTopic = a.topic;
      V.log(`AI tutor answered ${s ? s.name : 'a student'} on “${a.topic}”`, { module: M, schoolId: sid });
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });
    pg.body.addEventListener('change', (e) => { const k = e.target.dataset.tu; if (!k) return; tutor[k] = e.target.value; if (k === 'sid') tutor.chat = []; V.refresh(); });
    V.bind(pg.body, {
      'tu-lang': (b) => { tutor.lang = b.dataset.v; V.refresh(); },
      'tu-sug': (b) => ask(b.dataset.q),
      'tu-ask': () => ask(input.value),
      'tu-mic': async () => { const t = await V.voice.capture({ title: 'Ask a doubt', hint: 'Say your question', sample: (tutor.lang || V.state.ui.lang) === 'hi' ? 'द्विघात समीकरण के मूल कैसे निकालते हैं? quadratic' : 'How do I find the roots of a quadratic equation?' }); if (t) ask(t); },
      'tu-ok': (b) => { const box = b.closest('[data-tu-acts]'); if (box) box.outerHTML = V.ui.badge('Marked helpful', 'good'); V.log(`Student marked AI tutor answer helpful (${tutor.lastTopic || 'doubt'})`, { module: M }); V.toast('Thanks — logged as resolved', { tone: 'good' }); },
      'tu-esc': (b) => { const s = V.db.get('students', tutor.sid); const d = V.db.find('tutorDoubts', (x) => x.topic === tutor.lastTopic && (!s || x.schoolId === s.schoolId)); if (d) { d.open += 1; V.save(); } const t = s ? teacherFor(s.schoolId, s.grade, tutor.subject) : null; const box = b.closest('[data-tu-acts]'); if (box) box.outerHTML = V.ui.badge(`Sent to ${t ? t.name : 'teacher'}`, 'info'); V.log(`Doubt escalated to ${t ? t.name : 'subject teacher'} — ${tutor.lastTopic}`, { module: M, schoolId: s && s.schoolId }); V.notify({ title: `Doubt escalated: ${tutor.lastTopic || tutor.subject}`, text: `${s ? s.name + ' (' + V.fmt.cls(s.grade, s.section) + ')' : 'A student'} is still confused after the AI explanation.`, tone: 'info', icon: 'message', schoolId: s && s.schoolId, href: 'lms/tutor' }); V.toast(`Escalated to ${t ? t.name : 'the subject teacher'} with the full chat`, { tone: 'good' }); },
      'tu-prac': async (b) => { const s = V.db.get('students', tutor.sid); const g = s ? s.grade : '10'; const cov = s ? coverageOf(s.schoolId, g, tutor.subject) : null; const ch = KB.find((k) => k.topic === tutor.lastTopic) ? (chapterIn(tutor.lastTopic, g, tutor.subject) || (cov && cov.next)) : cov && cov.next; const qs = questionsFor(g, tutor.subject, ch || chaptersFor(g, tutor.subject)[0], V.hash('pr' + Date.now()), 3, ['MCQ', 'Short answer', 'Fill in the blanks'], 'Foundation'); const box = b.closest('[data-tu-acts]'); if (box) box.remove(); await addAi(`${V.md(`Three quick ones on **${ch || tutor.subject}**:`)}<ol class="lms-steps">${qs.map((q) => `<li>${V.esc(q.q)}${q.o ? `<div class="muted" style="font-size:12.5px">${q.o.map((o, i) => `(${'abcd'[i]}) ${V.esc(o)}`).join('&nbsp;&nbsp; ')}</div>` : ''}</li>`).join('')}</ol>`); V.log(`AI tutor set 3 practice questions — ${ch || tutor.subject}`, { module: M }); },
      'tu-exp': (b) => { const x = topD[+b.dataset.id]; if (!x) return; const d = x.list[0]; V.db.add('lmsContent', { schoolId: null, grade: d.grade, subject: d.subject, chapter: x.topic, title: `${x.topic} — 5-minute explainer`, kind: 'Video', len: 5, views: 0, rating: 0, src: 'Vidyora AI', by: 'Vidyora AI (teacher review pending)', added: V.iso(V.today) }); V.log(`AI explainer drafted for trending doubt “${x.topic}”`, { module: M }); V.toast(`Explainer for **${x.topic}** drafted — in the content library for teacher review`, { tone: 'ai', action: { label: 'Open library', run: () => V.go('lms/content') } }); b.outerHTML = V.ui.badge('Drafted', 'good'); },
    });
  }

  /* ------------------------------------------------------------- intents */
  const scopeTxt = () => (V.isGroup() ? 'across the group' : `at ${V.school().short}`);
  V.ai.intent({ id: 'lms-homework', priority: 75, match: (t) => (/\b(homework|assignments?|home work)\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = V.ai.parseClass(t); let hw = allHomework();
      if (cls) hw = hw.filter((h) => h.grade === cls.grade && (!cls.section || h.section === cls.section) && (V.isGroup() ? h.schoolId === V.activeSchoolId() : true));
      const today = V.iso(V.today); const past = hw.filter((h) => h.due < today); const miss = V.sum(past, (h) => h.total - h.submitted); const rate = V.sum(past, (h) => h.submitted) / (V.sum(past, (h) => h.total) || 1);
      const await_ = hw.filter((h) => h.objective && h.checked < h.submitted && h.due <= today);
      const label = cls ? (cls.section ? V.fmt.cls(cls.grade, cls.section) : V.fmt.grade(cls.grade)) : scopeTxt();
      const worst = V.sortBy(past, (h) => h.submitted / h.total).slice(0, 5);
      return {
        text: `Homework ${cls ? 'for **' + label + '**' : label}: **${hw.filter((h) => h.due >= today).length} open** assignments, **${Math.round(rate * 100)}%** submitted on past-due work (${V.fmt.num(miss)} missing). **${await_.length}** objective sets are ready for AI checking.`,
        hi: `${cls ? label + ' का ' : ''}होमवर्क: **${hw.filter((h) => h.due >= today).length}** खुले असाइनमेंट, पिछले काम में **${Math.round(rate * 100)}%** जमा हुआ (${V.fmt.num(miss)} बाकी)। **${await_.length}** असाइनमेंट AI जाँच के लिए तैयार हैं।`,
        list: worst.map((h) => ({ title: `${V.fmt.cls(h.grade, h.section)} · ${h.title}`, sub: `${h.submitted}/${h.total} submitted · due ${V.fmt.date(h.due, 'short')}${V.isGroup() ? ' · ' + short(h.schoolId) : ''}`, icon: 'clipboard-check', tone: h.submitted / h.total < 0.8 ? 'bad' : 'warn' })),
        actions: [{ label: 'Remind all non-submitters', icon: 'bell', run: () => { past.forEach((h) => patchHw(h, { remindedAt: Date.now() })); V.log(`Voice: homework reminders sent to ${miss} students (${label})`, { module: M }); V.toast(`Reminders sent to ${V.fmt.num(miss)} students and parents`, { tone: 'good' }); } }, { label: 'Auto-check with AI', icon: 'sparkles', run: () => { await_.forEach((h) => patchHw(h, { checked: h.submitted })); V.log(`Voice: AI auto-checked ${await_.length} assignments`, { module: M }); V.toast(`${await_.length} assignments checked by AI`, { tone: 'ai' }); } }, { label: 'Open homework', go: 'lms/homework' }],
      };
    } });
  V.ai.intent({ id: 'lms-syllabus', priority: 73, match: (t) => (/\b(syllabus|portion|curriculum coverage|behind schedule|chapters? (completed|covered|done|left)|syllabus coverage)\b/.test(t) ? true : null),
    run: (_, t) => {
      const cls = V.ai.parseClass(t); let rows = covRows(scopeSchools()); const sub = subjectIn(t, cls && cls.grade);
      if (cls) rows = rows.filter((c) => c.grade === cls.grade); if (sub) rows = rows.filter((c) => c.subject === sub);
      const behind = V.sortBy(rows.filter((c) => c.status === 'Behind' || c.status === 'Critical'), (c) => c.gap);
      const avg = V.avg(rows, (c) => c.pct), plan = V.avg(rows, (c) => c.planned);
      return {
        text: `Syllabus ${cls ? 'for **' + V.fmt.grade(cls.grade) + '**' : ''}${sub ? ' ' + sub : ''} ${scopeTxt()}: **${Math.round(avg * 100)}%** covered against **${Math.round(plan * 100)}%** planned by today. **${behind.length}** class–subjects are behind${behind.length ? ' — worst: ' + behind.slice(0, 3).map((c) => `${V.fmt.grade(c.grade)} ${c.subject}${V.isGroup() ? ' (' + short(c.sid) + ')' : ''} ${Math.round(c.gap * 100)} pts`).join(', ') : ''}.`,
        hi: `पाठ्यक्रम: **${Math.round(avg * 100)}%** पूरा, योजना के अनुसार **${Math.round(plan * 100)}%** होना चाहिए था। **${behind.length}** कक्षा–विषय पीछे चल रहे हैं।`,
        list: behind.slice(0, 5).map((c) => ({ title: `${V.fmt.grade(c.grade)} · ${c.subject}${V.isGroup() ? ' · ' + short(c.sid) : ''}`, sub: `${Math.floor(c.done)}/${c.N} chapters · now ${c.next} · ${Math.round(c.gap * 100)} pts vs plan`, icon: 'book-open', tone: c.status === 'Critical' ? 'bad' : 'warn' })),
        actions: [{ label: 'Schedule catch-up plans', icon: 'sparkles', run: () => { const o = covOv(); behind.forEach((c) => { o[c.key] = Object.assign(o[c.key] || {}, { catchup: { at: Date.now(), periods: c.status === 'Critical' ? 3 : 2 } }); }); V.save(); V.log(`Voice: catch-up plans scheduled for ${behind.length} class–subjects`, { module: M }); V.toast(`Catch-up plans scheduled for ${behind.length} class–subjects`, { tone: 'ai' }); } }, { label: 'Open coverage tracker', go: 'lms/plans' }],
      };
    } });
  V.ai.intent({ id: 'lms-lesson-plan', priority: 72, match: (t) => (/\blesson plans?\b|\bplan (a|the|my|next)? ?(lesson|class|period)\b|\bpath yojana\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const cls = V.ai.parseClass(t); const g = cls && gradesInScope().includes(cls.grade) ? cls.grade : gen.grade; const sub = subjectIn(t, g) || (acadSubjects(g).includes(gen.subject) ? gen.subject : acadSubjects(g)[0]);
      const ch = chapterIn(raw || t, g, sub) || coverageOf(V.activeSchoolId(), g, sub).next; const dur = /\b(80|double)\b/.test(t) ? 80 : /\b35\b/.test(t) ? 35 : /\b45\b/.test(t) ? 45 : 40;
      Object.assign(gen, { grade: g, subject: sub, chapter: ch, dur });
      const p = makePlan(gen); const obj = (OBJ[family(sub)] || OBJ.sci)(ch);
      return { text: `Drafting a **${dur}-minute** NCERT-aligned plan for **${V.fmt.grade(g)} ${sub} — ${ch}** using the 5E model. Objectives: ${obj.slice(0, 2).map((o) => o.toLowerCase()).join('; ')}. Opening it now so you can edit, save or print.`, hi: `**${V.fmt.grade(g)} ${sub} — ${ch}** के लिए ${dur} मिनट की पाठ-योजना (5E मॉडल) तैयार कर रहा हूँ।`, go: `lms/plans?class=${g}&subject=${encodeURIComponent(sub)}&chapter=${encodeURIComponent(ch)}&go=1`, actions: [{ label: 'Print plan', icon: 'printer', run: () => V.ui.print(p.title, `<div class="lms-doc">${p.html}</div>`, PRINT_CSS) }] };
    } });
  V.ai.intent({ id: 'lms-worksheet', priority: 71, match: (t) => (/\bworksheets?\b|\bpractice questions\b|\bquestion paper\b|\bprashn ?patra\b/.test(t) ? true : null),
    run: (_, t, raw) => {
      const cls = V.ai.parseClass(t); const g = cls && gradesInScope().includes(cls.grade) ? cls.grade : ws.grade; const sub = subjectIn(t, g) || (acadSubjects(g).includes(ws.subject) ? ws.subject : acadSubjects(g)[0]);
      const ch = chapterIn(raw || t, g, sub) || coverageOf(V.activeSchoolId(), g, sub).next; const n = +((t.match(/\b(5|10|15|20)\s*(questions|qs|sawal)\b/) || [])[1] || 10); const diff = /\b(easy|foundation|basic)\b/.test(t) ? 'Foundation' : /\b(hard|challenge|hots|difficult)\b/.test(t) ? 'Challenge' : 'Standard';
      Object.assign(ws, { grade: g, subject: sub, chapter: ch, n, diff });
      return { text: `Making a **${n}-question ${diff.toLowerCase()}** worksheet for **${V.fmt.grade(g)} ${sub} — ${ch}** with CBSE question types and an answer key.`, hi: `**${V.fmt.grade(g)} ${sub} — ${ch}** के लिए ${n} प्रश्नों की वर्कशीट बना रहा हूँ।`, go: 'lms/content?ws=1' };
    } });

  /* ------------------------------------------------------------ register */
  V.register({
    id: M, title: 'Teaching & learning', group: 'academics', icon: 'book-open', order: 12,
    aliases: ['lms', 'learning', 'teaching', 'lesson plan', 'lesson plans', 'homework', 'assignments', 'syllabus', 'worksheet', 'online classes', 'live class', 'ai tutor', 'doubts', 'e-learning'],
    badge: () => { const n = covRows(scopeSchools()).filter((c) => c.status === 'Critical' && !c.catchup).length; return n || null; },
    seed, render,
    search: (q) => {
      const out = [];
      V.db.scope('lessonPlans', (p) => p.chapter.toLowerCase().includes(q)).slice(0, 2).forEach((p) => out.push({ title: `Lesson plan — ${p.chapter}`, sub: `${V.fmt.cls(p.grade, p.section)} · ${p.subject} · ${p.status}`, icon: 'book-open', run: () => planDrawer(p) }));
      V.db.scope('lmsContent', (x) => x.title.toLowerCase().includes(q)).slice(0, 2).forEach((x) => out.push({ title: x.title, sub: `${x.kind} · ${V.fmt.grade(x.grade)} ${x.subject}`, icon: KIND_ICON[x.kind] || 'file', run: () => { V.go('lms/content'); setTimeout(() => previewContent(x), 120); } }));
      const g = gradesInScope(); let hit = null; g.some((gr) => acadSubjects(gr).some((s) => { const c = chaptersFor(gr, s).find((x) => x.toLowerCase().includes(q)); if (c) { hit = { gr, s, c }; return true; } return false; }));
      if (hit && q.length > 3) out.push({ title: `Generate lesson plan — ${hit.c}`, sub: `${V.fmt.grade(hit.gr)} · ${hit.s} · AI`, icon: 'sparkles', run: () => V.go(`lms/plans?class=${hit.gr}&subject=${encodeURIComponent(hit.s)}&chapter=${encodeURIComponent(hit.c)}&go=1`) });
      return out;
    },
    quick: [
      { label: 'Generate lesson plan', icon: 'sparkles', run: () => planForm(() => V.go(`lms/plans?go=1&t=${Date.now() % 1e5}`)) },
      { label: 'New homework assignment', icon: 'clipboard-check', run: () => hwForm() },
      { label: 'Make a worksheet', icon: 'file', run: () => worksheetForm(() => V.go('lms/content?ws=1')) },
    ],
  });
})();

# Vidyora — module authoring guide

Vidyora is a static HTML prototype of a multi-school management system for top Indian CBSE K-12 groups
(multi-campus groups with thousands of students). Everything runs in the browser on deterministic dummy data; there is no backend.
"AI" is simulated with rules, templates and the live data — but it must *feel* real and every action must work.

Fictional group: **Aranya Education Society**, 5 campuses — `dwk` Dwarka (Delhi), `ggn` Gurugram, `nda` Noida,
`ddn` Dehradun (residential, day + boarding, classes 4–12), `lko` Lucknow (junior, Nursery–5).

## Files
- `index.html` loads `js/core.js` → `js/data.js` → `js/ai.js` → `js/modules/*.js` → `js/app.js` (boot). Classic scripts, no build step, no imports. Every module file is an IIFE that calls `V.register(...)`.
- `css/app.css` is the design system. Read it before styling — reuse its classes.
- Exemplars to copy patterns from: `js/modules/students.js`, `js/modules/dashboard.js`.

## Registering a module
```js
(function () {
  'use strict';
  const V = window.V;
  V.register({
    id: 'fees', title: 'Fees & collections', group: 'finance', icon: 'wallet', order: 1,
    aliases: ['fee', 'fees', 'dues', 'payments'],          // words the AI/palette map to this module
    badge: () => n || null,                                  // optional sidebar count
    seed() { if (!V.db.has('feeHeads')) V.db.set('feeHeads', makeHeads()); },  // idempotent, deterministic
    render(root, ctx) { /* ctx.sub = 2nd path segment, ctx.query = ?a=b */ },
    search(q) { return [{ title, sub, icon, run() {} }]; },  // command palette provider (optional)
    quick: [{ label: 'Collect fee', icon: 'rupee', run() {} }],// palette quick actions (optional)
  });
})();
```
Groups: `overview, students, academics, residential, people, finance, campus, engage, govern`.
Routes: `#/<id>/<sub>?k=v`. Use `V.go('fees/defaulters')`. Tabs map to `ctx.sub`.

## State & data
- `V.db.all(name)`, `V.db.scope(name, filterFn)` (respects the school switcher — **always use scope for display**),
  `V.db.get(name,id)`, `V.db.where`, `V.db.find`, `V.db.add(name, rec)` (unshifts, assigns id), `V.db.update(name, id, patch)`, `V.db.remove`, `V.db.set`, `V.db.has`.
- Mutating nested objects directly is fine if you call `V.save()` afterwards.
- `V.kv(name, init)` / `V.kvSet(name, val)` for aggregates.
- Every record that belongs to a campus carries `schoolId`. Group-wide records omit it.
- When creating a record while in group view use `V.activeSchoolId()`.
- State is persisted (gzip) in localStorage — keep seeded collections modest (a few hundred records per collection across the group at most; avoid storing big text blobs).
- Seeds must be deterministic: `const r = V.seeded(12345)` → `r.int(a,b)`, `r.pick(arr)`, `r.chance(p)`, `r.float`, `r.gauss`, `r.sample(arr,n)`, `r.weighted([[v,w],…])`, `r.digits(n)`.
- Name pools: `V.names.boys/girls/surnames/men/women`. Dates: `V.today`, `V.iso(d)`, `V.addDays(d,n)`, `V.parseISO`, `V.daysBetween(a,b)`, `V.at(hh,mm,dayOffset)` (timestamp), `V.session`, `V.sessionStart`.

### Core collections (seeded by data.js — read them, extend fields if needed, don't regenerate)
- `schools` — `{id, code, short, name, campus, city, type, grades[], sections, boarding?, principal, color, areas[], affiliation, udise}`
- `students` (~4,450) — `{id, schoolId, admNo, name, first, gender:'M'|'F', dob, grade:'Nursery'|'LKG'|'UKG'|'1'..'12', section:'A'..'C', roll, stream, house, father, mother, phone, email, address, area, route, stop, boarder, blood, allergies, category, rte, apaar, pen, consent, admitted, status:'Active'|'TC issued', att (YTD %), score (avg %), trend, risk (0-100), today:'P'|'A'|'L', inTime, fee:{annual, paid, due, overdueDays, concession, lastPaid}}`
- `staff` (~540) — `{id, schoolId, empId, name, gender, type:'Teaching'|'Non-teaching', role (Principal, Vice Principal, PGT, TGT, PRT, NTT, Coordinator, Accountant, Admin Officer, Counsellor, Nurse, Librarian, Lab Assistant, IT Administrator, Special Educator, Estate Manager, Electrician, Housekeeping, Security Guard, Driver, Bus Attendant, Warden, Mess Staff), dept, subject, classTeacherOf, phone, email, joined, qualification, salary (monthly gross), today:'P'|'A'|'Leave'|'OD', leave:{cl,el,sl}, cpd (hours, CBSE target 50), verification:'Verified'|'Pending'|'Expired', rating, agency}`
- `routes` — buses: `{id, schoolId, no, name, reg, model, capacity, driverId, attendantId, stops:[{name,time}], arrive, gps, cctv, panic, speedLimit, lastSpeed, kmpl, status:'On time'|'Delayed'|'Breakdown', delayMin, students, fitness, permit, insurance, puc, lastService}`
- `payments` — `{id, schoolId, studentId, name, cls, amount, mode, at, head, receipt, channel}`
- `approvals` — `{id, schoolId, type:'Leave'|'Purchase order'|'Fee concession'|'TC request'|'Expense claim'|'Hostel outpass', module, title, detail, amount?, by, ref, status:'Pending'|'Approved'|'Rejected', at}` → decide with `V.decideApproval(id, 'Approved'|'Rejected')` (keeps the dashboard queue in sync).
- `events` — `{id, schoolId|null, date, time, title, type:'Event'|'Exam'|'PTM'|'Meeting'|'Holiday'|'Safety'|'Sports', venue}`
- `notifications`, `audit`; kv: `feeMonthly`, `attTrend`, `classTeachers`.

### Shared helpers
`V.sectionsOf(schoolId)`, `V.studentsOf(schoolId, grade?, section?)`, `V.classTeacher(schoolId, grade, section)`, `V.attSummary(list)`, `V.feeSummary(list)`, `V.subjectsFor(grade)`, `V.gradeIndex(g)`, `V.gradeBand(g)`, `V.GRADES`, `V.HOUSES`, `V.riskTone/riskLabel`, `V.cbseGrade(pct)`, `V.studentMarks(student)`, `V.hpcOf(student)`.
Cross-module: `V.openStudent(id, tab?)`, `V.openStaff(id)` (HR defines it), `V.collectFee(studentId, onDone)`, `V.printReceipt(payment)`, `V.studentForm(student?)`, `V.printIdCards(list)`, `V.decideApproval(id, decision)`.
Audit & alerts: `V.log(text, {module, schoolId})` for every meaningful action, `V.notify({title, text, tone, icon, href, schoolId})` for events worth the bell, `V.toast(text, {tone:'good'|'warn'|'bad'|'ai', action:{label, run}})` for immediate feedback (`**bold**` allowed).

## UI kit (`V.ui`) — returns HTML strings unless noted
- `V.ui.page(root, {title, sub:[…], tabs:[{id,label,count}], tab, actions:[{label, icon, kind, onClick}]})` → `{ai, body}` elements. Title uses weight contrast: `'Live <b>transport</b>'` (first part light, key word bold). The scope label (school/group) is prepended to `sub` automatically.
- `V.bind(el, {actName(el, event){}})` — delegated `data-act` click handlers. Use `data-id` for ids.
- `V.ui.btn(label, {kind:'primary'|'soft'|'ghost'|'brand'|'ai'|'good'|'danger'|'line', size:'sm'|'xs'|'lg', icon, act, id, tip, attrs})`
- `V.ui.badge(text, tone)` tones: neutral, good, warn, bad, info, brand, ai, ink. `V.ui.avatar(name,{size})`, `V.ui.who(name, sub)`, `V.ui.progress(v,{max,tone,w})`, `V.ui.kv([[k,v]])`, `V.ui.seg(opts, value, act)`, `V.ui.timeline(items)`, `V.ui.toggle(on, act, id)`, `V.ui.empty(text, icon)`, `V.ui.qr(text,size)`.
- `V.ui.panel({title, sub, right, body, flush, cls})` — borderless surface. `V.ui.kpis([{label, value(number), fmt:'num'|'inr'|'inrc'|'pct'|fn, sub, delta, tone, spark:[…], href, icon}])` — open KPI ribbon with count-up.
- `V.ui.table(el, {rows, columns:[{key,label,render(r),sort,align:'r'|'c',w0}], searchKeys, search, filters:[{key,label,options,test}], pageSize, onRow, selectable, bulk:[{label,icon,run(rows)}], actions:{name(row, el, api)}, toolbarRight, empty})` → api `{setRows, refresh, selected, setQuery, setFilter}`. Row buttons: put `data-ract="name"` on an element in a cell.
- `V.ui.modal({title, sub, body, size:'sm'|'lg'|'xl', actions:[{label, kind, icon, onClick(api)→false keeps open, keepOpen}], onOpen(api)})`, `V.ui.drawer({...same, size:'wide'})`, `await V.ui.confirm({title, text, yes, tone:'danger'})`, `V.ui.menu(anchorEl, items)`.
- `V.ui.form({title, sub, fields, values, submitLabel, submitIcon, voiceSample, onSubmit(values, api)})` — fields `{key, label, type:'text'|'tel'|'email'|'number'|'date'|'time'|'select'|'textarea'|'checkbox'|'chips'|'section', options, required, placeholder, span:2, hint, value, aliases:[spoken words]}`. **Every form gets a "Fill by voice" bar**: give a realistic `voiceSample` sentence and `aliases` on fields so `V.ai.extract` maps speech to fields.
- `V.ui.kanban(el, {columns:[{id,label}], items, colOf(i), card(i)→html, onMove(i, col), onOpen(i)})`.
- `V.ui.print(title, html)` — printable documents (receipts, passes, report cards).
- `V.css(id, cssText)` — inject module-specific CSS once. Prefix your classes with the module id.

## Charts (`V.chart`) — validated categorical palette, hover tooltips built in
`V.chart.bar(el, {labels, series:[{name, values, color, colors[]}], stacked, fmt, height, max})`, `V.chart.line(el, {labels, series, fmt, min, max, area, height})`, `V.chart.donut(el, {items:[{label,value,color}], center:{value,label}, size, fmt})`, `V.chart.hbar(el, {items:[{label, sub, value, color, display}], fmt, max})`, `V.chart.heat(el, {rows, cols, value(ri,ci), max, fmt})`, `V.chart.radar(el, {axes, series, max, size})`; strings: `V.chart.spark(values,{color})`, `V.chart.ring(frac,{size,stroke,label,color})`. Colours: `V.chart.color(i)` / `var(--s1..s8)`; status colours `var(--good|--warn|--bad)`. One axis per chart; ≥2 series get a legend automatically.

## AI (`V.ai`) and voice (`V.voice`)
- `V.ai.strip(pg.ai, [{tone:'warn'|'bad'|'good'|'info', text:'**md**', action:{label, icon, run: async () => 'toast text'}, secondary:{label, go|run}}])` — 2–4 *specific, data-driven* insights at the top of each page; the action must really change state (and `V.log`).
- `V.ai.intent({id, priority (55–79), match(t, raw) → args|null, run(args, t) → {text, hi, list:[{title, sub, icon, tone, open: studentId}], actions:[{label, icon, go|run|open}], go}})` — `t` is normalised lower-case text (Hindi keywords are mapped to English). Register intents for your module's data so voice/chat can answer and act. Keep regexes specific so they don't steal core intents (attendance, fees, bus, staff leave, approvals, events, risk, student lookup).
- `V.ai.typewrite(el, html)` streaming reveal, `V.ai.think(min,max)` latency, `V.ai.parseDate/parseTime/parseAmount/parseClass`, `V.ai.extract(text, fields)`.
- `V.voice.speak(text, lang)`, `V.voice.open()`, `await V.voice.capture({title, hint, sample})` → transcript.
- `(V.live = V.live || []).push(() => notificationObj|null)` — optional simulated real-time event generator (one random generator fires every ~30–60 s; return `{title, text, tone, icon, schoolId, href}` or null). Modules load before app.js, hence the `||`.

## Testing (headless, isolated — use this, not the shared browser pane)
The dev server runs at http://localhost:5173 (no-cache). Don't stop it.
```
node _dev/smoke.cjs fees fees/defaulters "transport?route=dwk-r1" --click --shot=C:/path/to/scratch
```
Each run uses a fresh browser profile, prints errors per route, `--click` presses every visible control in the view and reports any exception, `--shot` saves PNGs of the viewport (add `--tall` to capture the whole scrolling view) (Read them to check the design), `--dark`, `--mobile` and `--school=ddn` switch context. Run `node --check js/modules/<file>.js` after every edit.

## Design rules (the client rejects "AI-template" UI)
- Use the existing classes: `.panel`, `.grid .g2/.g3/.g4/.g-21/.g-12/.g-32`, `.row`, `.stack`, `.list .li`, `.tbl`, `.kv`, `.chip`, `.badge`, `.btn`, `.big-num`, `.muted`. Borderless surfaces on the warm canvas, weight-contrast type, no emoji, no serif, no uppercase mono eyebrows, no boxed card around everything, no gradient blobs except the AI orb.
- Use real motion sparingly: the kit already animates rows, bars, count-ups and AI text.
- Indian context: ₹ via `V.fmt.inr / inrc` (lakh/crore), `V.fmt.date`, CBSE terminology, realistic Indian names, vendors and places. All names fictional.
- Every visible button must do something observable (state change + toast + audit log). No dead links.
- Works in light and dark (`[data-theme="dark"]`) — use CSS variables (`--panel`, `--panel-2`, `--ink`, `--ink-2`, `--ink-3`, `--line`, `--brand`, `--good`, …), never hard-coded greys.
- Escape user/data strings with `V.esc()` (or `V.md()` for `**bold**` copy).
- `V.md()` escapes its input. AI strips, intent replies and toasts already run text through `V.md`, so pass them raw text: escaping first double-escapes (`D'Souza` → `D&#39;Souza`).

## Core helpers added during integration
- **Demo clock:** use `V.now()` (ms) or `V.nowAt()` (Date) for anything stored or shown, never `Date.now()`. On a real Sunday `V.today` is Saturday, and `Date.now()` would put records a day ahead. `V.nextWorkingDay(d)` skips Sundays.
- **Records:** `V.openRecord(id, kind)` opens a staff drawer (`kind: 'staff'`, or any id found in `staff`) or a student profile. An intent result `{ open, kind }` uses it.
- **Assistant name:** `V.aiName()` (Settings → AI can rename the assistant).
- **Events:** `V.bind(root, map)` also handles `<select data-change="name">` and `<input data-input="name">`, calling `map[name](el, event)`.
- **Kanban:** `ui.kanban(el, { limit: 6, ... })` shows the first N cards per column with a "+N more" expander.
- **Student form:** `V.studentForm({ name, grade, ... }, onDone)` with a record that has no `id`, or `V.studentForm(null, onDone, { prefill })`, opens a *new* admission pre-filled.
- **Students:** `V.studentsOf(schoolId, grade?, section?)` is indexed, so call it freely. `V.streamSubjects(s)` gives the subjects for a Class 11–12 stream.
- **Charts:** they add `.chart` themselves. Axis maxima land on round steps over 3–5 ticks, and `radar` sizes itself to its container.
- **Reads:** `V.db.all(n)` never creates a collection; `V.db.add` / `V.db.set` do.

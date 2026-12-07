/* Reports & board view — ask any question in plain language and get a chart, table and narrative from live data;
   a library of one-click reports, the chairman's campus radar & league table, scheduled reports and a printable monthly pack.
   Exposes V.reportAsk(question) → result | null and V.boardMetrics(schoolId) → {academics, attendance, fees, satisfaction, compliance, safety}. */
(function () {
  'use strict';
  const V = window.V;
  /** Demo clock: V.today with the current time of day, so new records agree with seeded data and V.fmt.rel. */
  const nowMs = () => V.nowAt().getTime();
  const M = 'reports';
  const B = (l, o) => V.ui.btn(l, o);

  /* ------------------------------------------------------------ helpers */
  const sids = () => (V.isGroup() ? V.schools().map((s) => s.id) : [V.state.ui.school]);
  const S = (id) => V.schoolOf(id);
  const short = (id) => (S(id) ? S(id).short : 'Group');
  const act = (ids) => { const set = new Set(ids); return V.db.all('students').filter((s) => s.status === 'Active' && set.has(s.schoolId)); };
  const staffIn = (ids) => { const set = new Set(ids); return V.db.all('staff').filter((s) => set.has(s.schoolId)); };
  const pc = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
  /** Group view groups by campus unless the question asks for classes ("attendance by class"), then by grade across the group. */
  let byGrade = false;
  const grp = (ids, list, fn) => {
    if (ids.length > 1 && !byGrade) return V.schools().filter((s) => ids.includes(s.id)).map((s) => [s.short, list.filter((x) => x.schoolId === s.id), s.id]);
    if (fn) return V.sortBy(Object.entries(V.groupBy(list, fn)), (e) => e[1].length, -1).map(([k, l]) => [k, l, k]);
    return V.GRADES.filter((g) => ids.some((id) => S(id).grades.includes(g))).map((g) => [g.length > 3 ? g.slice(0, 3) : g, list.filter((x) => x.grade === g), g]);
  };
  const by = (ids) => (ids.length > 1 && !byGrade ? 'campus' : 'class');
  const byCol = (ids) => (by(ids) === 'campus' ? 'Campus' : 'Class');
  /** Narrative name for a group label: '7' → 'Class 7', 'Nur' → 'Nursery'. */
  const nm = (x) => (/^\d+$/.test(x) ? 'Class ' + x : x === 'Nur' ? 'Nursery' : x);
  /** Percent bars of 91% vs 93% are unreadable from 0, and core bars have no `min`: start the axis at a multiple of 20 under the data
      (so four ticks stay whole numbers) by shifting the values; the formatter adds the floor back for ticks and tooltips. */
  const pctBars = (cfg) => { const lo = Math.max(0, Math.floor((Math.min(...cfg.series.flatMap((x) => x.values)) - 3) / 20) * 20); return Object.assign(cfg, { series: cfg.series.map((x) => Object.assign({}, x, { values: x.values.map((v) => Math.max(0, +(v - lo).toFixed(1))) })), max: 100 - lo, fmt: (v) => `${+(v + lo).toFixed(1)}%` }); };
  const scopeTxt = (ids) => (ids.length > 1 ? 'across the group' : `at ${short(ids[0])}`);
  const best = (rows, f, dir = -1) => V.sortBy(rows, f, dir)[0];
  const isTeacher = (s) => s.type === 'Teaching' && !['Principal'].includes(s.role);
  const taken = (s) => Math.max(0, 12 - (s.leave ? s.leave.cl : 12)) + Math.max(0, 10 - (s.leave ? s.leave.sl : 10));
  /** Axis max that splits into 4 round ticks (₹6 Cr steps rather than ₹6.25 Cr). */
  const nice4 = (v) => { const st = (v * 1.04) / 4; if (st <= 0) return 4; const p = Math.pow(10, Math.floor(Math.log10(st))); return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= st) * p * 4; };
  const stackMax = (series) => nice4(Math.max(...series[0].values.map((_, i) => V.sum(series, (s) => s.values[i] || 0))));
  /** 5-day trailing average so five campus lines read as trends, not noise. */
  const smooth = (vals, k = 5) => vals.map((_, i) => +V.avg(vals.slice(Math.max(0, i - k + 1), i + 1)).toFixed(1));
  /** Board measures all sit between 50 and 100, so the radar plots that band (grid rings = 62.5 / 75 / 87.5 / 100) and keeps true values in tooltips. */
  const RLO = 50;
  const band = (v) => V.clamp(((v - RLO) / (100 - RLO)) * 100, 0, 100);
  function radar(el, axes, series, size) {
    V.chart.radar(el, { axes, series: series.map((x) => Object.assign({}, x, { values: x.values.map(band) })), max: 100, size });
    const svg = el.querySelector('svg'); if (!svg) return;
    let k = 0; svg.querySelectorAll('circle[data-tip]').forEach((c) => { const si = Math.floor(k / axes.length), ai = k % axes.length; k++; const x = series[si]; if (x) c.setAttribute('data-tip', `${x.name} · ${axes[ai]}: ${x.values[ai].toFixed(1)}`); });
  }
  /** Core line chart always prints the last x label as well as every Nth one, so the two collide; leave the two before the last blank. */
  const dayLabels = (pts) => pts.map((p, i) => (i < pts.length - 1 && i >= pts.length - 3 ? '' : V.fmt.date(p.d, 'short')));
  const cpdTarget = () => Math.round(50 * V.clamp(V.daysBetween(V.sessionStart, V.today) / 365, 0.05, 1));

  /* --------------------------------------------------- question types
     Each: re (classifier, checked in order), title, area, ex (example question), run(ids) → result */
  const Q = [
    { key: 'feeTrend', area: 'Finance', title: 'Monthly fee collections', ex: 'Show monthly fee collection this session', re: /\b(fee|fees|collection|collected)\b.*\b(trend|month|monthly|quarter|quarterly|session)\b|\b(trend|monthly|quarterly)\b.*\b(fee|fees|collection)\b/,
      run: (ids) => {
        const fm = V.kv('feeMonthly', {}); const months = (fm[ids[0]] || []).map((m) => m.m);
        const col = months.map((_, i) => V.sum(ids, (id) => ((fm[id] || [])[i] || {}).collected || 0)); const exp = months.map((_, i) => V.sum(ids, (id) => ((fm[id] || [])[i] || {}).expected || 0));
        const qi = months.map((m, i) => (exp[i] ? i : -1)).filter((i) => i >= 0); const rate = qi.map((i) => col[i] / exp[i]);
        const peak = col.indexOf(Math.max(...col));
        return { title: `Monthly fee collections — ${V.session}`, sub: `${ids.length > 1 ? 'All campuses' : short(ids[0])} · instalments fall due in Apr, Jul, Oct and Jan`,
          chart: { type: 'bar', cfg: { labels: months, series: [{ name: 'Collected', values: col, color: 'var(--good)' }, { name: 'Billed (instalment months)', values: exp, color: 'var(--q2)' }], fmt: 'inrc', max: nice4(Math.max(...col, ...exp)), height: 260 } },
          cols: [['Month', (r) => r.m], ['Billed', (r) => (r.e ? V.fmt.inrc(r.e) : '—'), 'r'], ['Collected', (r) => V.fmt.inrc(r.c), 'r'], ['Collection rate', (r) => (r.e ? pc(r.c / r.e) : '—'), 'r']],
          rows: months.map((m, i) => ({ m, e: exp[i], c: col[i] })),
          lines: [`Receipts ${scopeTxt(ids)} peaked in **${months[peak]}** at ${V.fmt.inrc(col[peak])}${exp[peak] ? ', an instalment month' : ''}.`, rate.length ? `On average **${pc(V.avg(rate))}** of each instalment is paid within its month; the rest trickles in over the following weeks.` : 'No instalment month has closed yet this session.', `Between instalments, ${V.fmt.inrc(V.avg(col.filter((_, i) => !exp[i])))} a month arrives from late payers — the reminder automation is doing that work.`] };
      } },
    { key: 'modes', area: 'Finance', title: 'Payment modes', ex: 'How are parents paying — UPI, cash or cheque?', re: /\b(payment modes?|modes? of payment|upi|cash|cheque|net ?banking|card payments?|how (are|do) parents pay)\b/,
      run: (ids) => {
        const set = new Set(ids); const p = V.db.all('payments').filter((x) => set.has(x.schoolId));
        const g = V.sortBy(Object.entries(V.groupBy(p, (x) => x.mode)).map(([m, l]) => ({ m, n: l.length, a: V.sum(l, (x) => x.amount) })), (x) => x.a, -1);
        const tot = V.sum(g, (x) => x.a) || 1; const online = V.sum(g.filter((x) => !['Cash', 'Cheque', 'DD'].includes(x.m)), (x) => x.a) / tot;
        return { title: 'Fee payments by mode', sub: `${V.fmt.num(p.length)} payments this quarter · ${ids.length > 1 ? 'all campuses' : short(ids[0])}`,
          chart: { type: 'donut', cfg: { items: g.map((x, i) => ({ label: x.m, value: x.a, color: V.chart.color(i) })), center: { value: pc(online), label: 'online' }, fmt: 'inrc', size: 170 } },
          cols: [['Mode', (r) => r.m], ['Payments', (r) => V.fmt.num(r.n), 'r'], ['Amount', (r) => V.fmt.inrc(r.a), 'r'], ['Share', (r) => pc(r.a / tot), 'r']], rows: g,
          lines: [`**${pc(online)}** of fee value now arrives online; **${g[0] ? g[0].m : '—'}** is the most used mode by value.`, `${V.fmt.num(V.sum(g.filter((x) => ['Cash', 'Cheque', 'DD'].includes(x.m)), (x) => x.n))} counter payments still need manual reconciliation.`, 'Auto-reconciliation is on for UPI and net banking — receipts reach parents within a minute.'] };
      } },
    { key: 'defaulters', area: 'Finance', title: 'Defaulter ageing', ex: 'Fee defaulters by ageing bucket', re: /\b(defaulters?|ageing|aging|overdue|outstanding by|dues by|how old are the dues)\b/,
      run: (ids) => {
        const l = act(ids).filter((s) => s.fee.due > 0 && s.fee.overdueDays > 0);
        const bk = [['1–30 days', 1, 30], ['31–60 days', 31, 60], ['61–90 days', 61, 90], ['90+ days', 91, 9999]].map(([n, a, b]) => { const x = l.filter((s) => s.fee.overdueDays >= a && s.fee.overdueDays <= b); return { n, c: x.length, a: V.sum(x, (s) => s.fee.due) }; });
        const tot = V.sum(bk, (x) => x.a) || 1;
        return { title: 'Fee defaulters by ageing', sub: `${V.fmt.num(l.length)} families with overdue fees · ${ids.length > 1 ? 'all campuses' : short(ids[0])}`,
          chart: { type: 'bar', cfg: { labels: bk.map((x) => x.n), series: [{ name: 'Outstanding', values: bk.map((x) => x.a), colors: ['var(--q3)', 'var(--s4)', 'var(--s2)', 'var(--s8)'] }], fmt: 'inrc', max: nice4(Math.max(...bk.map((x) => x.a))), height: 250 } },
          cols: [['Ageing', (r) => r.n], ['Families', (r) => V.fmt.num(r.c), 'r'], ['Outstanding', (r) => V.fmt.inrc(r.a), 'r'], ['Share', (r) => pc(r.a / tot), 'r']], rows: bk,
          lines: [`**${V.fmt.inrc(tot)}** is overdue from ${V.fmt.num(l.length)} families ${scopeTxt(ids)}.`, `**${pc((bk[2].a + bk[3].a) / tot)}** of it is older than 60 days — ${V.fmt.num(bk[2].c + bk[3].c)} families who need a personal call, not another reminder.`, `The 1–30 day bucket (${V.fmt.inrc(bk[0].a)}) usually clears itself after the second WhatsApp nudge.`] };
      } },
    { key: 'rte', area: 'Finance', title: 'RTE 12(1)(c) seats', ex: 'Are we meeting the 25% RTE quota?', re: /\b(rte|12 ?\(?1\)?\(?c\)?|ews|economically weaker|disadvantaged group|25 ?% (quota|seats))\b/,
      run: (ids) => {
        // 12(1)(c) applies at the entry class — pre-primary or Class 1. A campus that starts at Class 4 has no entry-level quota.
        const rows = ids.map((id) => { const s = S(id); const l = act([id]); const entry = s.grades[0]; const e = l.filter((x) => x.grade === entry); const r = e.filter((x) => x.rte).length; return { c: s.short, entry, n: e.length, r, share: e.length ? r / e.length : 0, all: l.filter((x) => x.rte).length, na: V.gradeIndex(entry) > V.gradeIndex('1') }; });
        const ap = rows.filter((r) => !r.na), na = rows.filter((r) => r.na), shortOf = ap.filter((r) => r.share < 0.25), low = V.sortBy(ap, (r) => r.share)[0];
        const cls = (g) => (/^\d+$/.test(g) ? 'Class ' + g : g);
        return { title: 'RTE Section 12(1)(c) admissions', sub: '25% of entry-class seats (pre-primary or Class 1) reserved for EWS / disadvantaged-group children, reimbursed by the State',
          chart: { type: 'bar', cfg: { labels: rows.map((r) => r.c), series: [{ name: 'RTE share of entry class', values: rows.map((r) => (r.na ? 0 : +(r.share * 100).toFixed(1))), colors: rows.map((r) => (r.share >= 0.25 ? 'var(--good)' : r.share >= 0.2 ? 'var(--s4)' : 'var(--s8)')) }], fmt: (v) => Math.round(v) + '%', max: 40, height: 250 } },
          cols: [['Campus', (r) => r.c], ['Entry class', (r) => cls(r.entry), ''], ['Entry seats filled', (r) => r.n, 'r'], ['RTE admitted', (r) => (r.na ? '—' : r.r), 'r'], ['Share', (r) => (r.na ? 'Not applicable' : pc(r.share)), 'r'], ['RTE students, all classes', (r) => r.all, 'r']], rows,
          lines: [
            !ap.length ? `${rows[0].c} admits from ${cls(rows[0].entry)}, so the Section 12(1)(c) entry-class quota does not apply.` : ids.length > 1 ? `**${ap.length - shortOf.length} of ${ap.length}** campuses with a pre-primary or Class 1 entry meet the 25% reservation.` : `**${pc(ap[0].share)}** of ${cls(ap[0].entry)} seats at ${ap[0].c} went to RTE admissions, against the 25% reservation.`,
            shortOf.length ? `${ids.length > 1 ? `**${low.c}** is lowest at ${pc(low.share)} — about` : 'About'} ${Math.max(0, Math.ceil(0.25 * low.n) - low.r)} more ${cls(low.entry)} seats should go to the State lottery list in the next admission round.` : ap.length ? `Every ${ids.length > 1 ? 'applicable campus' : 'entry class'} is at or above the reservation.` : 'There is no entry-class reservation to report; RTE-entitled students study free to the end of Class 8.',
            `${V.fmt.num(V.sum(rows, (r) => r.all))} RTE students are enrolled ${scopeTxt(ids)}; the State reimburses per child each year.${na.length && ap.length ? ` ${na.map((r) => r.c).join(', ')} admit${na.length === 1 ? 's' : ''} from ${cls(na[0].entry)}, outside the entry-class quota.` : ''}`] };
      } },
    { key: 'fee', area: 'Finance', title: 'Fee collection by campus', ex: 'Fee collection by campus', re: /\b(fee|fees|collection|collected|dues|revenue)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, k: l.length, paid: V.sum(l, (s) => s.fee.paid), due: V.sum(l, (s) => s.fee.due) })).filter((r) => r.k);
        g.forEach((r) => { r.rate = r.paid / ((r.paid + r.due) || 1); });
        const tp = V.sum(g, (r) => r.paid), td = V.sum(g, (r) => r.due); const hi = best(g, (r) => r.rate), lo = best(g, (r) => r.rate, 1);
        return { title: `Fee collection by ${by(ids)}`, sub: `Session ${V.session} · billed to date vs collected`,
          chart: { type: 'bar', cfg: { labels: g.map((r) => r.n), series: [{ name: 'Collected', values: g.map((r) => r.paid), color: 'var(--good)' }, { name: 'Outstanding', values: g.map((r) => r.due), color: 'var(--s8)' }], stacked: true, fmt: 'inrc', max: nice4(Math.max(...g.map((r) => r.paid + r.due))), height: 260 } },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => V.fmt.num(r.k), 'r'], ['Collected', (r) => V.fmt.inrc(r.paid), 'r'], ['Outstanding', (r) => V.fmt.inrc(r.due), 'r'], ['Collection rate', (r) => pc(r.rate, 1), 'r']], rows: g,
          lines: [`**${V.fmt.inrc(tp)}** collected ${scopeTxt(ids)} — a **${pc(tp / ((tp + td) || 1), 1)}** collection rate, with ${V.fmt.inrc(td)} outstanding.`, `**${nm(hi.n)}** leads at ${pc(hi.rate, 1)}; **${nm(lo.n)}** trails at ${pc(lo.rate, 1)}.`, `Closing ${nm(lo.n)}’s gap to the ${ids.length > 1 ? 'group' : 'school'} average would bring in about ${V.fmt.inrc(Math.max(0, (tp / ((tp + td) || 1) - lo.rate) * (lo.paid + lo.due)))}.`] };
      } },
    { key: 'attTrend', area: 'Attendance', title: 'Attendance trend (30 days)', ex: 'Attendance trend over the last month', re: /\b(attendance|present|absence)\b.*\b(trend|daily|last (30|thirty) days|last month|over time|week)\b|\b(trend)\b.*\battendance\b/,
      run: (ids) => {
        const at = V.kv('attTrend', {}); const pts = at[ids[0]] || []; const labels = dayLabels(pts);
        const series = ids.map((id, i) => ({ name: short(id), values: ids.length > 1 ? smooth((at[id] || []).map((p) => p.v)) : (at[id] || []).map((p) => p.v), color: S(id).color || V.chart.color(i) }));
        const avgs = ids.map((id) => ({ id, a: V.avg(at[id] || [], (p) => p.v), last: ((at[id] || []).slice(-1)[0] || {}).v || 0, sat: V.avg((at[id] || []).filter((p) => V.parseISO(p.d).getDay() === 6), (p) => p.v) }));
        const lo = best(avgs, (x) => x.a, 1);
        return { title: 'Attendance — last 30 school days', sub: `${ids.length > 1 ? 'Each campus · 5-day rolling average' : short(ids[0])} · % of students present`,
          chart: { type: 'line', cfg: { labels, series, fmt: (v) => v + '%', min: 80, max: 100, height: 260 } },
          cols: [['Campus', (r) => short(r.id)], ['30-day average', (r) => r.a.toFixed(1) + '%', 'r'], ['Today', (r) => r.last.toFixed(1) + '%', 'r'], ['Saturdays', (r) => (r.sat ? r.sat.toFixed(1) + '%' : '—'), 'r']], rows: avgs,
          lines: [`Average attendance ${scopeTxt(ids)} is **${V.avg(avgs, (x) => x.a).toFixed(1)}%** over 30 school days.`, `${ids.length > 1 ? `**${short(lo.id)}** is lowest at ${lo.a.toFixed(1)}%. ` : ''}Saturdays run about **${Math.max(0, V.avg(avgs, (x) => x.a - (x.sat || x.a))).toFixed(1)} points** below weekdays.`, `Today: ${avgs.map((x) => `${short(x.id)} ${x.last.toFixed(1)}%`).join(' · ')}.`] };
      } },
    { key: 'attClass', area: 'Attendance', title: 'Attendance by class', ex: 'Attendance by class', re: /\b(attendance|present|absent(ees)?)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, k: l.length, a: V.avg(l, (s) => s.att), t: l.length ? l.filter((s) => s.today !== 'A').length / l.length : 0, low: l.filter((s) => s.att < 75).length })).filter((r) => r.k);
        const lo = best(g, (r) => r.a, 1);
        return { title: `Attendance by ${by(ids)}`, sub: 'Session average and today', chart: { type: 'bar', cfg: pctBars({ labels: g.map((r) => r.n), series: [{ name: 'Session average', values: g.map((r) => +r.a.toFixed(1)), color: 'var(--s1)' }, { name: 'Today', values: g.map((r) => +(r.t * 100).toFixed(1)), color: 'var(--q2)' }], height: 260 }) },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => V.fmt.num(r.k), 'r'], ['Session average', (r) => r.a.toFixed(1) + '%', 'r'], ['Present today', (r) => pc(r.t, 1), 'r'], ['Below 75%', (r) => r.low, 'r']], rows: g,
          lines: [`Session attendance ${scopeTxt(ids)} averages **${V.avg(g, (r) => r.a).toFixed(1)}%**; **${pc(V.sum(g, (r) => r.t * r.k) / (V.sum(g, (r) => r.k) || 1), 1)}** are in today.`, `**${nm(lo.n)}** is lowest at ${lo.a.toFixed(1)}%.`, (() => { const low = V.sum(g, (r) => r.low); const board = ids.some((id) => S(id).grades.includes('10')); return low ? `**${V.fmt.num(low)} student${low === 1 ? ' is' : 's are'} below 75%**${board ? ' — the CBSE minimum for board-exam eligibility in Classes 10 and 12.' : ', the CBSE minimum attendance.'}` : `No student is below the 75% CBSE minimum${board ? ' for board-exam eligibility' : ''}.`; })()] };
      } },
    { key: 'leave', area: 'People', title: 'Teachers with most leave', ex: 'Which teachers have taken the most leave?', re: /\b(leave|leaves|chutti|absent)\b.*\b(teachers?|staff|faculty)\b|\b(teachers?|staff|faculty)\b.*\b(leave|leaves|chutti)\b/,
      run: (ids) => {
        const l = V.sortBy(staffIn(ids).filter(isTeacher), taken, -1).slice(0, 12);
        return { title: 'Teachers with the most leave this session', sub: 'Casual + sick leave taken (from balances)', chart: { type: 'hbar', cfg: { items: l.slice(0, 8).map((s) => ({ label: s.name, sub: `${s.subject || s.role} · ${short(s.schoolId)}`, value: taken(s), display: `${taken(s)} d`, color: taken(s) >= 15 ? 'var(--s8)' : 'var(--s1)' })) } },
          cols: [['Teacher', (r) => r.name], ['Campus', (r) => short(r.schoolId)], ['Role', (r) => `${r.role}${r.subject ? ' · ' + r.subject : ''}`], ['CL taken', (r) => Math.max(0, 12 - r.leave.cl), 'r'], ['SL taken', (r) => Math.max(0, 10 - r.leave.sl), 'r'], ['Total', (r) => taken(r), 'r']], rows: l,
          lines: [`**${l[0] ? l[0].name : '—'}** has taken the most leave — ${l[0] ? taken(l[0]) : 0} days of casual and sick leave this session.`, `${staffIn(ids).filter(isTeacher).filter((s) => taken(s) >= 15).length} of ${staffIn(ids).filter(isTeacher).length} teachers are at 15+ days; the average is ${V.avg(staffIn(ids).filter(isTeacher), taken).toFixed(1)} days.`, 'Patterns (Mondays, days next to holidays) are worth a quiet conversation before appraisal, not a policy change.'] };
      } },
    { key: 'transport', area: 'Transport', title: 'Bus occupancy', ex: 'Bus occupancy by route', re: /\b(bus|buses|transport|routes?|occupancy|utili[sz]ation|seats?)\b/,
      run: (ids) => {
        // Buses run two dismissal trips (junior and senior wings), as in Live transport — load is the busier trip.
        const SPLIT = { dwk: '6', ggn: '6', nda: '6', ddn: '9', lko: '1' };
        const cnt = V.groupBy(act(ids).filter((s) => s.route), (s) => s.route); const set = new Set(ids);
        const r = V.db.all('routes').filter((x) => set.has(x.schoolId)).map((x) => { const rs = cnt[x.id] || []; const sen = rs.filter((s) => V.gradeIndex(s.grade) >= V.gradeIndex(SPLIT[x.schoolId] || '6')).length; const peak = Math.max(sen, rs.length - sen); return { x, n: rs.length, peak, o: peak / x.capacity }; });
        const sorted = V.sortBy(r, (y) => y.o, -1); const over = sorted.filter((y) => y.o > 1); const under = r.filter((y) => y.o < 0.5);
        return { title: 'Bus occupancy by route', sub: `${r.length} buses · busiest of two dismissal trips vs seats`, chart: { type: 'hbar', cfg: { items: sorted.slice(0, 10).map((y) => ({ label: `Route ${y.x.no} · ${short(y.x.schoolId)}`, sub: `${y.x.capacity} seats · ${y.n} riders`, value: Math.min(y.o, 1.3) * 100, display: pc(y.o), color: y.o > 1 ? 'var(--s8)' : y.o > 0.85 ? 'var(--s4)' : 'var(--good)' })), max: 130 } },
          cols: [['Route', (r2) => `Route ${r2.x.no} · ${r2.x.reg}`], ['Campus', (r2) => short(r2.x.schoolId)], ['Seats', (r2) => r2.x.capacity, 'r'], ['Riders', (r2) => r2.n, 'r'], ['Busiest trip', (r2) => r2.peak, 'r'], ['Occupancy', (r2) => pc(r2.o), 'r']], rows: sorted,
          lines: [`Average occupancy on the busiest trip is **${pc(V.avg(r, (y) => y.o))}** across ${r.length} buses ${scopeTxt(ids)}.`, over.length ? `**${over.length} bus${over.length > 1 ? 'es are' : ' is'} over capacity** — ${over.slice(0, 2).map((y) => `Route ${y.x.no} (${short(y.x.schoolId)}) at ${pc(y.o)}`).join(', ')}. Live transport can lease larger buses for these.` : 'No bus is over capacity on either trip.', under.length ? `${under.length} buses run under half full — merging two of them would save one vehicle’s running cost.` : 'Every bus is at least half full on its busier trip.'] };
      } },
    { key: 'risk', area: 'Academics', title: 'At-risk students by grade', ex: 'At-risk students by grade', re: /\b(at.?risk|risk|struggling|vulnerable|drop.?out)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, k: l.length, hi: l.filter((s) => s.risk >= 60).length, w: l.filter((s) => s.risk >= 35 && s.risk < 60).length })).filter((r) => r.k);
        const top = best(g, (r) => r.hi / (r.k || 1));
        return { title: `At-risk students by ${by(ids)}`, sub: 'Risk blends attendance, marks trend and fee stress · High ≥ 60, Watch 35–59', chart: { type: 'bar', cfg: { labels: g.map((r) => r.n), series: [{ name: 'High risk', values: g.map((r) => r.hi), color: 'var(--s8)' }, { name: 'Watch', values: g.map((r) => r.w), color: 'var(--s4)' }], stacked: true, height: 260 } },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => V.fmt.num(r.k), 'r'], ['High risk', (r) => r.hi, 'r'], ['Watch', (r) => r.w, 'r'], ['High-risk share', (r) => pc(r.hi / (r.k || 1), 1), 'r']], rows: g,
          lines: [`**${V.fmt.num(V.sum(g, (r) => r.hi))} students** are high-risk ${scopeTxt(ids)}, with ${V.fmt.num(V.sum(g, (r) => r.w))} more on watch.`, `**${nm(top.n)}** has the highest concentration at ${pc(top.hi / (top.k || 1), 1)}.`, 'Most high-risk cases combine sub-85% attendance with a falling marks trend — counsellor time is best spent there first.'] };
      } },
    { key: 'academics', area: 'Academics', title: 'Average scores', ex: 'Average marks by grade', re: /\b(marks?|scores?|academics?|academic performance|results?|grades? distribution|performance)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, k: l.length, a: V.avg(l, (s) => s.score), up: l.filter((s) => s.trend > 0).length / (l.length || 1), a1: l.filter((s) => s.score >= 91).length })).filter((r) => r.k);
        const hi = best(g, (r) => r.a), lo = best(g, (r) => r.a, 1);
        return { title: `Average scores by ${by(ids)}`, sub: 'Latest term assessment · % marks', chart: { type: 'bar', cfg: pctBars({ labels: g.map((r) => r.n), series: [{ name: 'Average score', values: g.map((r) => +r.a.toFixed(1)), colors: g.map((r) => V.chart.seq((r.a - 50) / 40)) }], height: 260 }) },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => V.fmt.num(r.k), 'r'], ['Average', (r) => r.a.toFixed(1) + '%', 'r'], ['A1 (91+)', (r) => r.a1, 'r'], ['Improving', (r) => pc(r.up), 'r']], rows: g,
          lines: [`The average score ${scopeTxt(ids)} is **${V.avg(g, (r) => r.a).toFixed(1)}%**.`, `**${nm(hi.n)}** leads at ${hi.a.toFixed(1)}%; **${nm(lo.n)}** is lowest at ${lo.a.toFixed(1)}%.`, `${pc(V.avg(g, (r) => r.up))} of students improved on last term; ${V.fmt.num(V.sum(g, (r) => r.a1))} are in the A1 band.`] };
      } },
    { key: 'gender', area: 'Enrolment', title: 'Enrolment by gender', ex: 'Boys and girls by class', re: /\b(gender|boys?|girls?|male|female|sex ratio)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, b: l.filter((s) => s.gender === 'M').length, gi: l.filter((s) => s.gender === 'F').length })).filter((r) => r.b + r.gi);
        const tb = V.sum(g, (r) => r.b), tg = V.sum(g, (r) => r.gi); const lo = best(g, (r) => r.gi / (r.b + r.gi), 1);
        return { title: `Enrolment by gender and ${by(ids)}`, sub: `${V.fmt.num(tb + tg)} students`, chart: { type: 'bar', cfg: { labels: g.map((r) => r.n), series: [{ name: 'Girls', values: g.map((r) => r.gi), color: 'var(--s5)' }, { name: 'Boys', values: g.map((r) => r.b), color: 'var(--s1)' }], stacked: true, height: 260 } },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Girls', (r) => r.gi, 'r'], ['Boys', (r) => r.b, 'r'], ['Girls share', (r) => pc(r.gi / (r.b + r.gi), 1), 'r']], rows: g,
          lines: [`Girls are **${pc(tg / (tb + tg), 1)}** of enrolment ${scopeTxt(ids)} (${V.fmt.num(tg)} girls, ${V.fmt.num(tb)} boys).`, `The lowest share is in **${nm(lo.n)}** at ${pc(lo.gi / (lo.b + lo.gi), 1)}.`, 'Balanced sections help house activities and sports teams — worth watching in admissions offers.'] };
      } },
    { key: 'ratio', area: 'People', title: 'Student–teacher ratio', ex: 'Student teacher ratio by campus', re: /\b(ratio|ptr|teachers? per|students? per teacher|student.?teacher)\b/,
      run: (ids) => {
        const rows = ids.map((id) => { const l = act([id]).length; const t = staffIn([id]).filter(isTeacher).length; const secs = S(id).grades.length * S(id).sections; return { id, l, t, r: l / (t || 1), ts: t / secs }; });
        const hi = best(rows, (r) => r.r);
        return { title: 'Student–teacher ratio', sub: 'Active students per teaching staff member', chart: { type: 'bar', cfg: { labels: rows.map((r) => short(r.id)), series: [{ name: 'Students per teacher', values: rows.map((r) => +r.r.toFixed(1)), colors: rows.map((r) => (r.r > 30 ? 'var(--s8)' : r.r > 25 ? 'var(--s4)' : 'var(--good)')) }], height: 250 } },
          cols: [['Campus', (r) => short(r.id)], ['Students', (r) => V.fmt.num(r.l), 'r'], ['Teachers', (r) => r.t, 'r'], ['Ratio', (r) => `${r.r.toFixed(1)} : 1`, 'r'], ['Teachers per section', (r) => r.ts.toFixed(2), 'r']], rows,
          lines: [`The ratio ${scopeTxt(ids)} is **${(V.sum(rows, (r) => r.l) / (V.sum(rows, (r) => r.t) || 1)).toFixed(1)} : 1**, comfortably inside the 30 : 1 norm.`, ids.length > 1 ? `**${short(hi.id)}** is highest at ${hi.r.toFixed(1)} : 1.` : `${rows[0].t} teachers serve ${V.fmt.num(rows[0].l)} students across ${S(ids[0]).grades.length * S(ids[0]).sections} sections.`, ids.length > 1 ? `Teachers per section ranges ${Math.min(...rows.map((r) => r.ts)).toFixed(2)}–${Math.max(...rows.map((r) => r.ts)).toFixed(2)} against the CBSE norm of 1.5.` : `That is ${rows[0].ts.toFixed(2)} teachers per section against the CBSE norm of 1.5.`] };
      } },
    { key: 'cpd', area: 'People', title: 'CPD hours', ex: 'Teacher CPD hours by campus', re: /\b(cpd|training hours|professional development|teacher training)\b/,
      run: (ids) => {
        const tgt = cpdTarget(); const rows = grp(ids, staffIn(ids).filter(isTeacher), (s) => s.dept || s.subject || s.role).filter((r) => r[1].length).map(([n, l]) => ({ n, k: l.length, a: V.avg(l, (s) => s.cpd), ok: l.filter((s) => s.cpd >= tgt).length / l.length }));
        return { title: `Teacher CPD hours by ${by(ids) === 'campus' ? 'campus' : 'department'}`, sub: `CBSE requires 50 hours a year · pro-rata target today ${tgt} h`, chart: { type: 'bar', cfg: { labels: rows.map((r) => r.n), series: [{ name: 'Average hours', values: rows.map((r) => +r.a.toFixed(1)), colors: rows.map((r) => (r.a >= tgt ? 'var(--good)' : r.a >= tgt * 0.8 ? 'var(--s4)' : 'var(--s8)')) }], max: 50, height: 250 } },
          cols: [[by(ids) === 'campus' ? 'Campus' : 'Department', (r) => r.n], ['Teachers', (r) => r.k, 'r'], ['Average hours', (r) => r.a.toFixed(1), 'r'], ['On track', (r) => pc(r.ok), 'r']], rows,
          lines: [`Teachers average **${V.avg(staffIn(ids).filter(isTeacher), (s) => s.cpd).toFixed(1)} CPD hours** so far against a pro-rata target of ${tgt}.`, `${pc(V.avg(rows, (r) => r.ok))} are on track for the 50-hour annual requirement.`, 'Two in-house 5-hour workshops before March would bring most of the rest over the line.'] };
      } },
    { key: 'apaar', area: 'Compliance', title: 'APAAR coverage', ex: 'APAAR ID coverage by campus', re: /\b(apaar|udise|one nation one student)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids).filter((s) => V.gradeIndex(s.grade) >= 3)).map(([n, l]) => ({ n, k: l.length, d: l.filter((s) => s.apaar).length, c: l.filter((s) => !s.apaar && s.consent).length })).filter((r) => r.k);
        return { title: `APAAR ID coverage by ${by(ids)}`, sub: 'Class 1 and above · generated via UDISE+', chart: { type: 'bar', cfg: { labels: g.map((r) => r.n), series: [{ name: 'Generated', values: g.map((r) => r.d), color: 'var(--good)' }, { name: 'Ready (consent on file)', values: g.map((r) => r.c), color: 'var(--s1)' }, { name: 'Needs consent', values: g.map((r) => r.k - r.d - r.c), color: 'var(--s8)' }], stacked: true, height: 260 } },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => r.k, 'r'], ['APAAR generated', (r) => r.d, 'r'], ['Coverage', (r) => pc(r.d / r.k, 1), 'r'], ['Ready to generate', (r) => r.c, 'r']], rows: g,
          lines: [`APAAR coverage is **${pc(V.sum(g, (r) => r.d) / (V.sum(g, (r) => r.k) || 1), 1)}** ${scopeTxt(ids)}.`, `${V.fmt.num(V.sum(g, (r) => r.c))} IDs can be generated today — parental consent is already on file.`, 'The rest need consent first; the DPDP consent drive covers both in one parent action.'] };
      } },
    { key: 'nps', area: 'Engagement', title: 'Parent NPS', ex: 'Parent NPS by campus', re: /\b(nps|net promoter|satisfaction|promoters?|detractors?|parents? (happy|satisfied))\b/,
      run: (ids) => {
        if (!V.npsOf) return null;
        const rows = ids.map((id) => Object.assign({ id }, V.npsOf(id)));
        return { title: 'Parent NPS by campus', sub: 'Promoters minus detractors · latest survey', chart: { type: 'bar', cfg: { labels: rows.map((r) => short(r.id)), series: [{ name: 'NPS', values: rows.map((r) => r.nps), colors: rows.map((r) => (r.nps >= 50 ? 'var(--good)' : r.nps >= 30 ? 'var(--s4)' : 'var(--s8)')) }], min: 0, max: 100, height: 250 } },
          cols: [['Campus', (r) => short(r.id)], ['NPS', (r) => r.nps, 'r'], ['Promoters', (r) => pc(r.pro || 0), 'r'], ['Detractors', (r) => pc(r.det || 0), 'r'], ['Responses', (r) => V.fmt.num(r.n || 0), 'r']], rows,
          lines: (() => {
            const all = V.npsOf(ids.length > 1 ? null : ids[0]); const hi = best(rows, (r) => r.nps), lo = best(rows, (r) => r.nps, 1); const th = V.detractorThemes ? V.detractorThemes(ids).slice(0, 2) : [];
            return [`Parent NPS ${scopeTxt(ids)} is **${all.nps}**, ${all.nps >= all.prev ? 'up' : 'down'} from ${all.prev} last month.`,
              ids.length > 1 ? `**${short(hi.id)}** leads at ${hi.nps}; **${short(lo.id)}** trails at ${lo.nps}.` : `${pc(all.pro || 0)} of parents are promoters and ${pc(all.det || 0)} detractors, from ${V.fmt.num(all.n || 0)} responses.`,
              th.length ? `${th.map((x) => x.label).join(' and ')} account for **${pc(V.sum(th, (x) => x.share))}** of detractor comments — Feedback & voice has the themes and quotes.` : 'Detractor comments show no dominant theme this month.'];
          })() };
      } },
    { key: 'enrol', area: 'Enrolment', title: 'Enrolment', ex: 'Student strength by campus', re: /\b(enrol+ment|strength|headcount|how many students|number of students|students? by)\b/,
      run: (ids) => {
        const g = grp(ids, act(ids)).map(([n, l]) => ({ n, k: l.length, nw: l.filter((s) => s.admitted && s.admitted >= V.iso(V.sessionStart)).length, bd: l.filter((s) => s.boarder).length })).filter((r) => r.k);
        return { title: `Enrolment by ${by(ids)}`, sub: `${V.fmt.num(V.sum(g, (r) => r.k))} active students`, chart: { type: 'bar', cfg: { labels: g.map((r) => r.n), series: [{ name: 'Continuing', values: g.map((r) => r.k - r.nw), color: 'var(--s1)' }, { name: 'New this session', values: g.map((r) => r.nw), color: 'var(--q2)' }], stacked: true, height: 260 } },
          cols: [[byCol(ids), (r) => (r.n === 'Nur' ? 'Nursery' : r.n)], ['Students', (r) => V.fmt.num(r.k), 'r'], ['New this session', (r) => r.nw, 'r'], ['Boarders', (r) => r.bd, 'r']], rows: g,
          lines: [`**${V.fmt.num(V.sum(g, (r) => r.k))} students** are enrolled ${scopeTxt(ids)}; ${V.fmt.num(V.sum(g, (r) => r.nw))} joined this session.`, `The largest ${by(ids)} is **${nm(best(g, (r) => r.k).n)}** with ${V.fmt.num(best(g, (r) => r.k).k)}.`, V.sum(g, (r) => r.bd) ? `${V.fmt.num(V.sum(g, (r) => r.bd))} are boarders.` : 'All students are day scholars.'] };
      } },
  ];
  const QMAP = Object.fromEntries(Q.map((q) => [q.key, q]));
  function classify(t) { t = String(t || '').toLowerCase(); return Q.find((q) => q.re.test(t)) || null; }
  function ask(q) {
    const tq = classify(q); if (!tq) return null;
    const ids = sids(); const cs = V.schools().find((s) => new RegExp('\\b' + s.short.toLowerCase() + '\\b').test(String(q).toLowerCase()));
    const lq = String(q).toLowerCase(); byGrade = /\b(by|per|each|every|across) (class|classes|grade|grades|standard)\b|\b(class|grade)[- ]?wise\b/.test(lq);
    let res = null; try { res = tq.run(cs && V.isGroup() && !/campus|compare|all/.test(lq) ? [cs.id] : ids); } catch (e) { console.error(e); return null; } finally { byGrade = false; }
    if (!res) return null;
    return Object.assign(res, { key: tq.key, area: tq.area, q });
  }
  V.reportAsk = ask;

  /* ------------------------------------------------------------- board */
  const AXES = [['academics', 'Academics'], ['attendance', 'Attendance'], ['fees', 'Fee collection'], ['satisfaction', 'Satisfaction'], ['compliance', 'Compliance'], ['safety', 'Safety']];
  function boardMetrics(id) {
    const l = act([id]); const paid = V.sum(l, (s) => s.fee.paid), due = V.sum(l, (s) => s.fee.due);
    const cs = V.complianceScore ? V.complianceScore(id) : null;
    const nps = V.npsOf ? V.npsOf(id).nps : 30 + (V.hash(id + 'nps') % 30);
    return { academics: V.avg(l, (s) => s.score), attendance: V.avg(l, (s) => s.att), fees: (paid / ((paid + due) || 1)) * 100, satisfaction: (nps + 100) / 2, compliance: cs ? cs.score : 85, safety: cs ? ((cs.parts.safety + cs.parts.transport) / 2) * 100 : 88, nps };
  }
  V.boardMetrics = boardMetrics;
  const composite = (m) => V.avg(AXES, ([k]) => m[k]);

  /* -------------------------------------------------------------- seed */
  function seed() {
    if (!V.db.has('reportPins')) V.db.set('reportPins', [['Fee collection by campus', 'fee'], ['Attendance trend over the last month', 'attTrend'], ['At-risk students by grade', 'risk']].map(([q, key], i) => ({ id: 'rpin-' + (i + 1), q, key, title: QMAP[key].title, at: V.at(9, 0, -(i * 9 + 3)), by: 'Dr. Sunita Rao' })));
    if (!V.db.has('reportSchedules')) {
      V.db.set('reportSchedules', [
        ['Daily attendance snapshot', 'attClass', 'Principals (5) · Chairman', 'Daily', '08:30', 'WhatsApp summary', true, 6],
        ['Weekly fee collection', 'fee', 'Chairman · Finance head · Accountants (5)', 'Weekly · Monday', '08:00', 'PDF', true, 8],
        ['Chairman’s monthly pack', 'pack', 'Trustees (7) · Chairman', 'Monthly · 1st', '09:00', 'PDF', true, 1],
        ['At-risk students', 'risk', 'Counsellors (6) · Principals (5)', 'Weekly · Friday', '16:00', 'Excel', true, 6],
        ['Bus occupancy', 'transport', 'Transport managers (5)', 'Monthly · 1st', '07:30', 'Excel', true, 1],
        ['Defaulter ageing', 'defaulters', 'Accountants (5) · Finance head', 'Weekly · Wednesday', '10:00', 'Excel', false, 0],
      ].map(([name, key, to, freq, time, fmt, on, sent], i) => { const t = timing(freq, time); return { id: 'rs-' + (i + 1), name, key, to, freq, time, fmt, enabled: on, lastSent: on ? t.last : null, next: t.next, scope: null, sent: on ? sent * (freq === 'Daily' ? 15 : freq.startsWith('Weekly') ? 3 : 1) : 0 }; }));
    }
  }
  /** Last and next send times for a frequency label, relative to today. */
  const DOW = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
  function timing(freq, time) {
    const [h, m] = String(time || '08:00').split(':').map(Number); const td = V.today;
    if (freq === 'Daily') return { last: V.at(h, m, 0), next: V.at(h, m, 1) };
    if (freq.startsWith('Weekly')) { const dw = DOW[freq.split('·')[1].trim()] ?? 1; const back = (td.getDay() - dw + 7) % 7; return { last: V.at(h, m, -back), next: V.at(h, m, 7 - back) }; }
    const back = td.getDate() - 1; const nx = new Date(td.getFullYear(), td.getMonth() + 1, 1); return { last: V.at(h, m, -back), next: V.at(h, m, V.daysBetween(td, nx)) };
  }

  /* ------------------------------------------------------------ export */
  function csv(res) {
    const lines = [res.cols.map((c) => `"${c[0]}"`).join(','), ...res.rows.map((r) => res.cols.map((c) => `"${String(c[1](r) ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines], { type: 'text/csv' })); a.download = `${res.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}-${V.iso(V.today)}.csv`; a.click();
    V.log(`Exported report “${res.title}” (CSV, ${res.rows.length} rows)`, { module: M });
    V.toast(`CSV downloaded — ${res.rows.length} rows`, { tone: 'good' });
  }
  function svgOf(type, cfg, w = 640) {
    const d = document.createElement('div'); d.className = 'chart'; d.style.cssText = `position:absolute;left:-10000px;top:0;width:${w}px`;
    document.body.appendChild(d); try { V.chart[type](d, Object.assign({}, cfg)); } catch (e) { console.error(e); }
    const h = d.innerHTML; d.remove(); return h;
  }
  const PRINT_CSS = `:root{--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--s5:#ee7fac;--s6:#008a17;--s7:#6a4ce2;--s8:#ec4647;--q1:#cce3fd;--q2:#9dc8f7;--q3:#6aabf1;--q4:#338ced;--q5:#2370cd;--q6:#1757ac;--q7:#0e3d7e;--good:#0a8f4f;--warn:#b77600;--bad:#d6303f;--ink:#141414;--ink-2:#444;--ink-3:#777;--line:#ebe7e1;--line-2:#d9d4cc;--panel:#fff;--panel-2:#f5f2ed;--brand:#f04e23;--font:"Mona Sans",Inter,system-ui,sans-serif}
  @page{size:A4;margin:16mm}body{margin:0}.chart{position:relative;width:100%}.chart svg{display:block;overflow:visible;max-width:100%}.ax{font-size:10px;fill:#777}.gl{stroke:#eee}.bl{stroke:#ddd}.ln{fill:none;stroke-width:2;stroke-dasharray:none!important;stroke-dashoffset:0!important}.area{opacity:.12}.xh,.mk,.hit{display:none}.bar,.arc{animation:none!important}
  .legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px;color:#444;margin-bottom:6px}.legend span{display:inline-flex;align-items:center;gap:5px}.legend i{width:9px;height:9px;border-radius:2px;display:inline-block}
  .donut-wrap{display:flex;align-items:center;gap:18px}.donut-leg{display:flex;flex-direction:column;gap:6px;font-size:12px}.donut-leg .r{display:flex;gap:8px;align-items:center}.donut-leg i{width:9px;height:9px;border-radius:2px;display:inline-block}
  .hbars{display:flex;flex-direction:column;gap:8px}.hb{display:grid;grid-template-columns:170px 1fr 60px;gap:10px;align-items:center;font-size:12px}.hb .l small{display:block;color:#888;font-size:10.5px}.hb .tr{height:8px;background:#f1eee9;border-radius:4px;overflow:hidden}.hb .tr i{display:block;height:100%;border-radius:4px}.hb .v{text-align:right;font-weight:600}
  .rp-h1{font-size:24px;font-weight:700;letter-spacing:-.02em;margin:0 0 4px}.rp-sub{color:#777;margin:0 0 18px}.rp-lines{margin:14px 0 18px;padding:0;list-style:none}.rp-lines li{margin:0 0 6px;padding-left:14px;position:relative;line-height:1.5}.rp-lines li:before{content:"";position:absolute;left:0;top:8px;width:6px;height:6px;border-radius:50%;background:#f04e23}
  .pk-cover{height:250mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always}.pk-cover .org{font-size:13px;color:#777}.pk-cover h1{font-size:44px;font-weight:300;letter-spacing:-.03em;line-height:1.05;margin:0}.pk-cover h1 b{font-weight:700}.pk-cover .meta{font-size:13px;color:#555;line-height:1.7}.pk-bar{height:6px;width:80px;background:#f04e23;border-radius:3px;margin-bottom:24px}
  .pk-sec{page-break-inside:avoid;margin:0 0 26px}.pk-sec h2{font-size:17px;font-weight:650;margin:0 0 4px}.pk-sec p.s{color:#777;margin:0 0 12px;font-size:12px}.pk-k{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0 0 24px}.pk-k div{background:#f5f2ed;border-radius:10px;padding:12px 14px}.pk-k small{display:block;color:#777;font-size:11px}.pk-k b{font-size:22px;font-weight:650}.pk-k em{display:block;font-style:normal;font-size:11px;color:#555}.pk-n{line-height:1.65;font-size:13px;color:#222}.pk-two{display:grid;grid-template-columns:1fr 1fr;gap:18px}`;
  function printRes(res) {
    const chart = svgOf(res.chart.type, res.chart.cfg, 660);
    V.ui.print(res.title, `<div class="rp-h1">${V.esc(res.title)}</div><p class="rp-sub">${V.esc(res.sub)} · ${V.esc(V.scopeLabel())} · ${V.fmt.date(V.today, 'long')}</p><div class="chart">${chart}</div><ul class="rp-lines">${res.lines.map((l) => `<li>${V.md(l)}</li>`).join('')}</ul><table><thead><tr>${res.cols.map((c) => `<th${c[2] === 'r' ? ' style="text-align:right"' : ''}>${V.esc(c[0])}</th>`).join('')}</tr></thead><tbody>${res.rows.map((r) => `<tr>${res.cols.map((c) => `<td${c[2] === 'r' ? ' style="text-align:right"' : ''}>${V.esc(c[1](r))}</td>`).join('')}</tr>`).join('')}</tbody></table><p style="color:#999;font-size:11px;margin-top:18px">Generated by Vidyora from live records · Aranya Education Society</p>`, PRINT_CSS);
    V.log(`Printed report “${res.title}”`, { module: M });
  }

  /* -------------------------------------------------------- AI strip */
  function insights(tab) {
    const out = []; const ids = V.schools().map((s) => s.id);
    const ms = ids.map((id) => ({ id, m: boardMetrics(id) })); const avg = (k) => V.avg(ms, (x) => x.m[k]);
    const worst = V.sortBy(ms.map((x) => ({ id: x.id, k: AXES.map(([k, l]) => ({ k, l, d: x.m[k] - avg(k) })).sort((a, b) => a.d - b.d)[0] })), (x) => x.k.d)[0];
    if (worst) out.push({ tone: 'warn', text: `**${short(worst.id)}** is furthest below the group on **${worst.k.l.toLowerCase()}** — ${Math.abs(worst.k.d).toFixed(1)} points under the group average.`, action: { label: 'Add to next board agenda', icon: 'check', run: () => { V.db.add('events', { schoolId: null, date: V.iso(V.addDays(V.today, 10)), time: '11:00', title: `Board review: ${short(worst.id)} ${worst.k.l.toLowerCase()}`, type: 'Meeting', venue: 'Society office' }); V.log(`Board agenda item added: ${short(worst.id)} ${worst.k.l.toLowerCase()}`, { module: M, schoolId: null }); return `Added to the board meeting on ${V.fmt.date(V.addDays(V.today, 10), 'day')}`; } }, secondary: { label: 'Board view', go: 'reports/board' } });
    const sch = V.db.all('reportSchedules'); const due = sch.filter((s) => s.enabled && s.next <= V.at(23, 59));
    const pack = sch.find((s) => s.key === 'pack');
    if (tab !== 'pack') out.push({ tone: 'ai', text: `The **${V.MONTHS[(V.today.getMonth() + 11) % 12]} chairman’s pack** is ready to assemble — 8 KPIs, 4 charts and a written summary from live data.${pack && pack.lastSent ? ` Last pack went out ${V.fmt.rel(pack.lastSent)}.` : ''}`, action: { label: 'Send pack to trustees', icon: 'send', run: () => { if (pack) { pack.lastSent = nowMs(); pack.sent = (pack.sent || 0) + 1; V.save(); } V.log('Chairman’s monthly pack sent to trustees (PDF)', { module: M, schoolId: null }); V.notify({ title: 'Monthly pack sent to trustees', text: 'PDF with KPIs, campus radar and narrative e-mailed to 7 trustees.', tone: 'good', icon: 'chart', href: 'reports/pack' }); return 'Pack e-mailed to 7 trustees'; } }, secondary: { label: 'Preview', go: 'reports/pack' } });
    if (due.length) out.push({ tone: 'info', text: `**${due.length} scheduled report${due.length > 1 ? 's' : ''}** go out today — ${due.map((s) => s.name).join(', ')}.`, action: { label: 'Send them now', icon: 'send', run: () => { due.forEach((s) => { s.lastSent = nowMs(); s.sent = (s.sent || 0) + 1; }); V.save(); V.log(`Sent ${due.length} scheduled reports early`, { module: M }); setTimeout(V.refresh, 900); return `${due.length} reports delivered`; } }, secondary: { label: 'Schedules', go: 'reports/scheduled' } });
    const fees = ms.map((x) => x.m.fees); const lo = ms[fees.indexOf(Math.min(...fees))];
    if (out.length < 3 && lo) out.push({ tone: 'info', text: `Fee collection is lowest at **${short(lo.id)}** (${lo.m.fees.toFixed(1)}%). Ask “fee collection by class at ${short(lo.id)}” to see where.`, action: { label: 'Run it', icon: 'chart', run: () => { V.go('reports?q=' + encodeURIComponent('Fee collection by class at ' + short(lo.id))); return false; } } });
    return out.slice(0, 3);
  }

  /* ------------------------------------------------------------ render */
  function render(root, ctx) {
    const tab = ctx.sub || 'ask';
    V.css(M, CSS);
    const pg = V.ui.page(root, {
      title: 'Reports & <b>insights</b>',
      sub: [`${Q.filter((q) => q.key !== 'nps' || V.npsOf).length} report types`, `${V.db.all('reportSchedules').filter((s) => s.enabled).length} scheduled`],
      tabs: [{ id: 'ask', label: 'Ask' }, { id: 'library', label: 'Library' }, { id: 'board', label: 'Board view' }, { id: 'scheduled', label: 'Scheduled', count: V.db.all('reportSchedules').filter((s) => s.enabled).length }, { id: 'pack', label: 'Chairman’s pack' }],
      tab,
      actions: [{ label: 'Chairman’s pack', icon: 'printer', kind: 'soft', onClick: () => V.go('reports/pack') }, { label: 'Schedule a report', icon: 'calendar', kind: 'brand', onClick: () => scheduleForm() }],
    });
    V.ai.strip(pg.ai, insights(tab));
    ({ ask: tAsk, library: tLib, board: tBoard, scheduled: tSched, pack: tPack }[tab] || tAsk)(pg, ctx);
  }

  const EXAMPLES = ['Fee collection by campus', 'Attendance trend over the last month', 'At-risk students by grade', 'Which teachers have taken the most leave?', 'Bus occupancy by route', 'Fee defaulters by ageing bucket', 'Boys and girls by class', 'Are we meeting the 25% RTE quota?', 'How are parents paying — UPI, cash or cheque?', 'Teacher CPD hours by campus', 'Student teacher ratio by campus', 'Show monthly fee collection this session'];
  function tAsk(pg, ctx) {
    const pins = V.db.all('reportPins'); const hist = V.kv('reportHistory', []);
    pg.body.innerHTML = `<section class="panel rp-ask"><div class="panel-b"><div class="rp-inrow"><span class="orb md"></span><input class="inp rp-q" id="rp-q" placeholder="Ask about fees, attendance, transport, staff, risk… e.g. “fee collection by campus”" value="${V.esc(ctx.query.q || '')}" autocomplete="off">${B('', { kind: 'soft', icon: 'mic', act: 'rp-mic', tip: 'Ask by voice' })}${B('Ask', { kind: 'brand', icon: 'sparkles', act: 'rp-go' })}</div>
      <div class="rp-ex">${EXAMPLES.map((e) => `<button type="button" class="chip" data-act="rp-ex" data-q="${V.esc(e)}">${V.esc(e)}</button>`).join('')}</div></div></section>
      <div id="rp-res" class="mt"></div>
      <div class="grid g2 mt">
        ${V.ui.panel({ title: 'My reports', sub: 'Pinned questions re-run on live data every time you open them', flush: true, body: pins.length ? `<div class="list">${pins.map((p) => `<div class="li clk" data-act="rp-pin" data-id="${p.id}"><span class="ico info">${V.icon('chart', 16)}</span><div class="t"><b>${V.esc(p.title)}</b><small>“${V.esc(p.q)}” · pinned ${V.fmt.rel(p.at)}</small></div>${B('', { kind: 'ghost', size: 'xs', icon: 'x', act: 'rp-unpin', id: p.id, tip: 'Unpin' })}</div>`).join('')}</div>` : V.ui.empty('Pin any answer to keep it here', 'chart') })}
        ${V.ui.panel({ title: 'Recently asked', sub: 'Across your sessions', flush: true, body: hist.length ? `<div class="list">${hist.slice(0, 6).map((h) => `<div class="li clk" data-act="rp-ex" data-q="${V.esc(h.q)}"><span class="ico">${V.icon('history', 16)}</span><div class="t"><b>${V.esc(h.q)}</b><small>${V.fmt.rel(h.at)}</small></div></div>`).join('')}</div>` : `<div class="list">${EXAMPLES.slice(6, 10).map((e) => `<div class="li clk" data-act="rp-ex" data-q="${V.esc(e)}"><span class="ico ai">${V.icon('sparkles', 16)}</span><div class="t"><b>${V.esc(e)}</b><small>Suggested</small></div></div>`).join('')}</div>` })}
      </div>`;
    const inp = pg.body.querySelector('#rp-q'); const out = pg.body.querySelector('#rp-res');
    const run = async (q) => {
      q = (q || inp.value || '').trim(); if (!q) { inp.focus(); return; }
      inp.value = q;
      out.innerHTML = V.ui.panel({ body: `<div class="row gap-s"><span class="orb sm"></span><b style="font-weight:560">Reading live records…</b></div><div class="shimmer" style="height:240px;border-radius:14px;margin-top:14px"></div>` });
      await V.ai.think(450, 850);
      if (!out.isConnected) return;
      const res = ask(q);
      const h = V.kv('reportHistory', []); V.kvSet('reportHistory', [{ q, at: nowMs() }, ...h.filter((x) => x.q.toLowerCase() !== q.toLowerCase())].slice(0, 8));
      if (!res) { out.innerHTML = V.ui.panel({ title: 'I can’t build that one yet', sub: `“${V.esc(q)}” didn’t map to a report. These are close:`, body: `<div class="rp-ex">${EXAMPLES.map((e) => `<button type="button" class="chip" data-act="rp-ex" data-q="${V.esc(e)}">${V.esc(e)}</button>`).join('')}</div>` }); return; }
      showRes(out, res);
    };
    V.bind(pg.body, {
      'rp-go': () => run(),
      'rp-ex': (el) => run(el.dataset.q),
      'rp-mic': async () => { const t = await V.voice.capture({ title: 'Ask for a report', hint: 'e.g. “attendance by class at Noida” or “fee defaulters by ageing”', sample: 'Fee collection by campus this session' }); if (t) run(t); },
      'rp-pin': (el) => { const p = V.db.get('reportPins', el.dataset.id); if (p) run(p.q); },
      'rp-unpin': (el, e) => { e && e.stopPropagation(); const p = V.db.get('reportPins', el.dataset.id); V.db.remove('reportPins', el.dataset.id); V.log(`Unpinned report: ${p ? p.title : ''}`, { module: M }); V.toast('Removed from My reports', { tone: 'warn' }); V.refresh(); },
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    if (ctx.query.q) run(ctx.query.q);
  }
  function showRes(out, res) {
    out.innerHTML = V.ui.panel({ title: V.esc(res.title), sub: `${V.esc(res.sub)} · ${V.esc(V.scopeLabel())}`, right: B('Pin', { kind: 'ghost', size: 'sm', icon: 'pin', act: 'r-pin' }) + B('CSV', { kind: 'ghost', size: 'sm', icon: 'download', act: 'r-csv' }) + B('Print', { kind: 'ghost', size: 'sm', icon: 'printer', act: 'r-print' }) + B('Schedule', { kind: 'soft', size: 'sm', icon: 'calendar', act: 'r-sched' }),
      body: `<div class="rp-res"><div class="chart rp-ch" id="rp-ch"></div><div class="rp-nar"><div class="row gap-s" style="margin-bottom:10px"><span class="orb sm"></span><b style="font-size:13px;font-weight:600">What this says</b></div><ul class="rp-lines" id="rp-lines"></ul></div></div><div id="rp-tb" class="rp-tb"></div>` });
    const ch = out.querySelector('#rp-ch');
    if (res.chart.type === 'hbar' || res.chart.type === 'donut') ch.classList.remove('chart');
    V.chart[res.chart.type](ch, Object.assign({}, res.chart.cfg));
    V.ui.table(out.querySelector('#rp-tb'), { rows: res.rows, toolbar: false, pageSize: 12, columns: res.cols.map((c, i) => ({ key: 'c' + i, label: c[0], align: c[2] || '', render: (r) => (i === 0 ? `<b style="font-weight:560">${V.esc(c[1](r))}</b>` : `<span class="${c[2] === 'r' ? 'num' : ''}">${V.esc(c[1](r))}</span>`) })) });
    const ul = out.querySelector('#rp-lines');
    (async () => { for (const l of res.lines) { if (!ul.isConnected) return; const li = document.createElement('li'); ul.appendChild(li); await V.ai.typewrite(li, V.md(l)); } })();
    V.bind(out, {
      'r-pin': () => { if (V.db.all('reportPins').some((p) => p.key === res.key && p.q.toLowerCase() === res.q.toLowerCase())) { V.toast('Already in My reports', { tone: 'info' }); return; } V.db.add('reportPins', { q: res.q, key: res.key, title: res.title, at: nowMs(), by: V.role().name }); V.log(`Pinned report: ${res.title}`, { module: M }); V.toast(`**${res.title}** pinned to My reports`, { tone: 'good' }); },
      'r-csv': () => csv(res),
      'r-print': () => printRes(res),
      'r-sched': () => scheduleForm({ key: res.key, name: res.title }),
    });
  }

  const LIB = [['Finance & compliance', 'Fees, dues, RTE and APAAR', ['fee', 'feeTrend', 'defaulters', 'modes', 'rte', 'apaar']], ['Students', 'Attendance, learning and enrolment', ['attTrend', 'attClass', 'academics', 'risk', 'enrol', 'gender']], ['People, transport & parents', 'Staffing, buses and satisfaction', ['ratio', 'leave', 'cpd', 'transport', 'nps', 'pack']]];
  const LICON = { fee: 'wallet', feeTrend: 'chart', defaulters: 'alert', modes: 'wallet', rte: 'scale', apaar: 'id', attTrend: 'chart', attClass: 'check-circle', academics: 'cap', risk: 'heart', enrol: 'users', gender: 'users', ratio: 'users', leave: 'calendar', cpd: 'cap', transport: 'bus', nps: 'smile', pack: 'printer' };
  const DESC = { fee: 'Collected vs outstanding, by campus or class', feeTrend: 'Month-by-month collections against instalments', defaulters: 'Overdue amounts in 30-day buckets', modes: 'UPI, cards, net banking, cash and cheques', rte: '25% EWS/DG seats at entry level, per campus', attTrend: 'Daily attendance for 30 school days', attClass: 'Session average, today, and students under 75%', academics: 'Average latest-term scores and A1 counts', risk: 'High-risk and watch-list students', ratio: 'Students per teacher and teachers per section', leave: 'Teachers with the most casual and sick leave', cpd: 'Hours logged vs the CBSE 50-hour requirement', transport: 'Riders vs seats on every bus', enrol: 'Active students and new admissions', gender: 'Girls and boys by campus or class', apaar: 'APAAR IDs generated and ready', nps: 'Parent Net Promoter Score by campus', pack: 'Cover, KPIs, radar and narrative — print-ready' };
  function tLib(pg) {
    const ok = (k) => k !== 'nps' || V.npsOf;
    pg.body.innerHTML = `<div class="grid g3">${LIB.map(([area, sub, keys]) => V.ui.panel({ title: area, sub: `${sub} · ${keys.filter(ok).length} reports`, flush: true, body: `<div class="list">${keys.filter(ok).map((k) => `<div class="li clk" data-act="lib" data-k="${k}"><span class="ico info">${V.icon(V.icons[LICON[k]] ? LICON[k] : 'chart', 16)}</span><div class="t"><b>${V.esc(k === 'pack' ? 'Chairman’s monthly pack' : QMAP[k].title)}</b><small>${V.esc(DESC[k])}</small></div><span class="muted">${V.icon('chevron-right', 16)}</span></div>`).join('')}</div>` })).join('')}</div>`;
    V.bind(pg.body, { lib: (el) => { const k = el.dataset.k; if (k === 'pack') { V.go('reports/pack'); return; } V.log(`Opened library report: ${QMAP[k].title}`, { module: M }); V.go('reports?q=' + encodeURIComponent(QMAP[k].ex)); } });
  }

  function tBoard(pg, ctx) {
    const ids = V.schools().map((s) => s.id);
    const ms = ids.map((id) => ({ id, s: S(id), m: boardMetrics(id) })); ms.forEach((x) => { x.c = composite(x.m); });
    const g = Object.fromEntries(AXES.map(([k]) => [k, V.avg(ms, (x) => x.m[k])]));
    const sel = ctx.query.c || (V.isGroup() ? V.sortBy(ms, (x) => x.c)[0].id : V.state.ui.school);
    const cur = ms.find((x) => x.id === sel) || ms[0];
    const league = V.sortBy(ms, (x) => x.c, -1);
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Group composite', value: Math.round(V.avg(ms, (x) => x.c)), suffix: '/ 100', sub: 'average of six board measures', icon: 'target' },
      { label: 'Top campus', value: league[0].s.short, sub: `composite ${league[0].c.toFixed(1)}`, icon: 'trophy' },
      { label: 'Needs support', value: league[league.length - 1].s.short, sub: `composite ${league[league.length - 1].c.toFixed(1)}`, tone: 'bad', icon: 'alert' },
      { label: 'Fee collection', value: g.fees / 100, fmt: 'pct', sub: 'group, session to date', icon: 'wallet' },
      { label: 'Attendance', value: g.attendance / 100, fmt: 'pct', sub: 'group session average', icon: 'check-circle' },
    ])}
    <div class="grid g-21 mt">
      ${V.ui.panel({ title: `${cur.s.short} vs the group`, sub: 'Six board measures · radar scaled 50–100', right: V.ui.seg(ms.map((x) => ({ id: x.id, label: x.s.short })), cur.id, 'bd-c'), body: '<div class="rp-radar"><div id="rp-rad" class="rp-radw"></div><div id="rp-gap"></div></div>' })}
      ${V.ui.panel({ title: 'Board summary', sub: 'Written by Vidyora AI from the numbers on this page', right: B('Rewrite', { kind: 'ghost', size: 'sm', icon: 'refresh', act: 'bd-re' }), body: '<div class="ai-text rp-sum" id="rp-sum"></div>' })}
    </div>
    ${V.ui.panel({ cls: 'mt', title: 'League table', sub: 'Ranked on the composite · click a campus to switch into it', flush: true, body: `<div class="twrap"><table class="tbl rp-lg"><thead><tr><th class="w0">#</th><th>Campus</th>${AXES.map(([, l]) => `<th class="r">${l}</th>`).join('')}<th class="r">Composite</th></tr></thead><tbody>${league.map((x, i) => `<tr class="clk" data-act="bd-sw" data-id="${x.id}"><td class="w0"><span class="rp-rank ${i === 0 ? 'one' : ''}">${i + 1}</span></td><td><div class="who"><span class="rp-sq" style="background:${x.s.color}">${x.s.code}</span><div><b>${V.esc(x.s.short)}</b><small>${V.esc(x.s.principal)}</small></div></div></td>${AXES.map(([k]) => { const d = x.m[k] - g[k]; return `<td class="r"><span class="num">${x.m[k].toFixed(1)}</span><small class="rp-d ${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</small></td>`; }).join('')}<td class="r"><b class="num" style="font-size:15px">${x.c.toFixed(1)}</b></td></tr>`).join('')}</tbody></table></div>` })}
    <div class="grid g2 mt">
      ${V.ui.panel({ title: 'Attendance trend', sub: 'Last 30 school days · 5-day rolling average', body: '<div class="chart" id="rp-t1"></div>' })}
      ${V.ui.panel({ title: 'Fee collections by month', sub: `Session ${V.session}, all campuses`, body: '<div class="chart" id="rp-t2"></div>' })}
    </div>`;
    radar(pg.body.querySelector('#rp-rad'), AXES.map(([, l]) => l), [{ name: cur.s.short, values: AXES.map(([k]) => cur.m[k]), color: 'var(--brand)' }, { name: 'Group average', values: AXES.map(([k]) => g[k]), color: 'var(--ink-3)' }], 320);
    pg.body.querySelector('#rp-gap').innerHTML = `<div class="rp-gh"><span>Measure</span><span>${V.esc(cur.s.short)}</span><span>vs group</span></div>${AXES.map(([k, l]) => { const d = cur.m[k] - g[k]; return `<div class="rp-gp"><span>${l}</span><b class="num">${cur.m[k].toFixed(1)}</b><small class="rp-d ${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</small></div>`; }).join('')}`;
    const at = V.kv('attTrend', {}); const pts = at[ids[0]] || [];
    V.chart.line(pg.body.querySelector('#rp-t1'), { labels: dayLabels(pts), series: ids.map((id) => ({ name: short(id), values: smooth((at[id] || []).map((p) => p.v)), color: S(id).color })), min: 84, max: 96, fmt: (v) => v + '%', height: 230 });
    const fm = V.kv('feeMonthly', {}); const mo = (fm[ids[0]] || []).map((m) => m.m);
    const fser = ids.map((id) => ({ name: short(id), values: (fm[id] || []).map((m) => m.collected), color: S(id).color }));
    V.chart.bar(pg.body.querySelector('#rp-t2'), { labels: mo, series: fser, stacked: true, fmt: 'inrc', max: stackMax(fser), height: 230 });
    const writeSum = async () => {
      const el = pg.body.querySelector('#rp-sum'); if (!el) return;
      el.innerHTML = '<div class="shimmer" style="height:150px;border-radius:12px"></div>'; await V.ai.think(400, 700); if (!el.isConnected) return; el.innerHTML = '';
      const lo = league[league.length - 1]; const wk = (x) => AXES.map(([k, l]) => ({ l, d: x.m[k] - g[k] })).sort((a, b) => a.d - b.d)[0];
      const strong = (x) => AXES.map(([k, l]) => ({ l, d: x.m[k] - g[k] })).sort((a, b) => b.d - a.d)[0];
      await V.ai.typewrite(el, V.md(`**${league[0].s.short}** leads the group on a composite of ${league[0].c.toFixed(1)}, strongest on ${strong(league[0]).l.toLowerCase()}. **${lo.s.short}** is last at ${lo.c.toFixed(1)}, held back by ${wk(lo).l.toLowerCase()} (${Math.abs(wk(lo).d).toFixed(1)} below the group).\n\nGroup attendance is ${g.attendance.toFixed(1)}% and fee collection ${g.fees.toFixed(1)}% of billed. ${cur.s.short} is ${cur.c >= V.avg(ms, (x) => x.c) ? 'above' : 'below'} the group composite; its biggest gap is ${wk(cur).l.toLowerCase()}.\n\nSuggested board ask: a 60-day plan from ${lo.s.short}’s principal on ${wk(lo).l.toLowerCase()}, reviewed at the next meeting.`).replace(/\n\n/g, '<br><br>'));
    };
    writeSum();
    V.bind(pg.body, { 'bd-c': (el) => V.go('reports/board?c=' + el.dataset.v), 'bd-sw': (el) => V.setSchool(el.dataset.id), 'bd-re': () => { V.log('Board summary regenerated', { module: M }); writeSum(); } });
  }

  function scheduleForm(pre = {}, rec = null) {
    const opts = [...Q.filter((q) => q.key !== 'nps' || V.npsOf).map((q) => ({ value: q.key, label: q.title })), { value: 'pack', label: 'Chairman’s monthly pack' }];
    const fields = [
      { key: 'name', label: 'Name', required: true, span: 2, aliases: ['name', 'call it', 'report name'] },
      { key: 'key', label: 'Report', type: 'select', options: opts, required: true, aliases: ['report', 'send the', 'schedule the'] },
      { key: 'freq', label: 'Frequency', type: 'select', options: ['Daily', 'Weekly · Monday', 'Weekly · Friday', 'Monthly · 1st'], required: true, aliases: ['frequency', 'every', 'how often'] },
      { key: 'time', label: 'Time', type: 'time', value: '08:00', aliases: ['at', 'time'] },
      { key: 'fmt', label: 'Format', type: 'select', options: ['PDF', 'Excel', 'WhatsApp summary'], value: 'PDF', aliases: ['format', 'as'] },
      { key: 'to', label: 'Recipients', span: 2, required: true, aliases: ['to', 'recipients', 'send to'], hint: 'Roles or names — e.g. Chairman, Principals (5), Finance head' },
    ];
    V.ui.form({ title: rec ? 'Edit scheduled report' : 'Schedule a report', sub: 'Delivered with live numbers at the time it is sent', fields, voiceSample: 'Weekly fee collection report every Monday at 8 am as PDF to the Chairman and all principals',
      values: rec ? { name: rec.name, key: rec.key, freq: rec.freq, time: rec.time, fmt: rec.fmt, to: rec.to } : { name: pre.name || '', key: pre.key || 'fee', freq: 'Weekly · Monday', to: 'Chairman · Principals (5)' },
      submitLabel: rec ? 'Save' : 'Schedule', submitIcon: 'calendar',
      onOpen: (m) => { const sel = m.el.querySelector('[name="key"]'); const nm = m.el.querySelector('[name="name"]'); if (sel && nm) sel.addEventListener('change', () => { if (!nm.value || opts.some((o) => o.label === nm.value)) nm.value = (opts.find((o) => o.value === sel.value) || {}).label || ''; }); },
      onSubmit: (v) => {
                if (rec) { Object.assign(rec, { name: v.name, key: v.key, freq: v.freq, time: v.time || '08:00', fmt: v.fmt, to: v.to, next: timing(v.freq, v.time || '08:00').next }); V.save(); V.log(`Scheduled report updated: ${rec.name}`, { module: M }); V.toast(`**${rec.name}** updated`, { tone: 'good' }); }
        else { const r = V.db.add('reportSchedules', { name: v.name, key: v.key, freq: v.freq, time: v.time || '08:00', fmt: v.fmt, to: v.to, enabled: true, lastSent: null, next: timing(v.freq, v.time || '08:00').next, scope: V.isGroup() ? null : V.state.ui.school, sent: 0 }); V.log(`Report scheduled: ${r.name} (${r.freq}, ${r.fmt}) → ${r.to}`, { module: M }); V.toast(`**${r.name}** scheduled · first send ${V.fmt.date(r.next, 'day')}`, { tone: 'good' }); }
        if (V.router && V.router.current && V.router.current.id === M) V.refresh();
      } });
  }
  function tSched(pg) {
    const rows = V.db.all('reportSchedules');
    pg.body.innerHTML = `${V.ui.kpis([
      { label: 'Active schedules', value: rows.filter((r) => r.enabled).length, suffix: `/ ${rows.length}`, icon: 'calendar' },
      { label: 'Reports sent', value: V.sum(rows, (r) => r.sent || 0), sub: 'this session', icon: 'send' },
      (() => { const n = V.sortBy(rows.filter((r) => r.enabled && r.next > V.nowAt().getTime()), (r) => r.next)[0]; return { label: 'Next delivery', value: n ? V.fmt.time(n.next) : '—', suffix: n ? (V.daysBetween(V.today, new Date(n.next)) <= 1 ? 'tomorrow' : V.fmt.date(n.next, 'short')) : '', sub: n ? n.name : 'nothing scheduled', icon: 'clock' }; })(),
      { label: 'Hours saved / month', value: Math.round(rows.filter((r) => r.enabled).length * 3.5), suffix: 'h', sub: 'vs compiling by hand', icon: 'zap' },
    ])}
    ${V.ui.panel({ cls: 'mt', title: 'Scheduled reports', sub: 'Each one is generated from live records at send time', right: B('Add schedule', { kind: 'brand', size: 'sm', icon: 'plus', act: 'sc-add' }), flush: true, body: '<div id="rp-sc"></div>' })}`;
    V.ui.table(pg.body.querySelector('#rp-sc'), {
      rows, pageSize: 12, searchKeys: ['name', 'to'], search: 'Search schedules…',
      filters: [{ key: 'fmt', label: 'Any format', options: ['PDF', 'Excel', 'WhatsApp summary'] }],
      columns: [
        { key: 'name', label: 'Report', render: (r) => `<b style="font-weight:560">${V.esc(r.name)}</b><div class="muted" style="font-size:12px">${V.esc(r.key === 'pack' ? 'Chairman’s monthly pack' : (QMAP[r.key] || { title: '' }).title)}</div>` },
        { key: 'to', label: 'Recipients', render: (r) => `<span class="ink2">${V.esc(r.to)}</span>` },
        { key: 'freq', label: 'When', render: (r) => `<span style="white-space:nowrap">${V.esc(r.freq)}</span><div class="muted" style="font-size:12px">at ${V.esc(r.time)}</div>` },
        { key: 'fmt', label: 'Format', render: (r) => V.ui.badge(r.fmt, r.fmt === 'PDF' ? 'info' : r.fmt === 'Excel' ? 'good' : 'brand', { dot: false }) },
        { key: 'lastSent', label: 'Last sent', sort: (r) => r.lastSent || 0, render: (r) => (r.lastSent ? `<span class="ink2">${V.fmt.rel(r.lastSent)}</span>` : '<span class="muted">never</span>') },
        { key: 'enabled', label: 'On', align: 'c', render: (r) => `<div class="rp-tgw">${V.ui.toggle(r.enabled, 'sc-tog', r.id)}</div>` },
        { key: 'x', label: '', align: 'r', render: () => `<div class="row gap-s" style="justify-content:flex-end;flex-wrap:nowrap">${B('Send now', { kind: 'soft', size: 'xs', icon: 'send', attrs: 'data-ract="send"' })}${B('', { kind: 'ghost', size: 'xs', icon: 'edit', tip: 'Edit', attrs: 'data-ract="edit"' })}</div>` },
      ],
      actions: {
        send: (r) => { r.lastSent = nowMs(); r.sent = (r.sent || 0) + 1; V.save(); V.log(`Report sent now: ${r.name} (${r.fmt}) → ${r.to}`, { module: M }); if (r.key === 'pack') V.notify({ title: 'Chairman’s pack sent', text: `${r.fmt} delivered to ${r.to}.`, tone: 'good', icon: 'chart', href: 'reports/pack' }); V.toast(`**${r.name}** sent to ${r.to}`, { tone: 'good' }); V.refresh(); },
        edit: (r) => scheduleForm({}, r),
      },
    });
    V.bind(pg.body, { 'sc-add': () => scheduleForm(), 'sc-tog': (el) => { const r = V.db.get('reportSchedules', el.dataset.id); if (!r) return; r.enabled = !r.enabled; V.save(); V.log(`Scheduled report ${r.enabled ? 'resumed' : 'paused'}: ${r.name}`, { module: M }); V.toast(`**${r.name}** ${r.enabled ? 'resumed' : 'paused'}`, { tone: r.enabled ? 'good' : 'warn' }); V.refresh(); } });
  }

  /* ------------------------------------------------------- monthly pack */
  function packData() {
    const ids = V.schools().map((s) => s.id); const l = act(ids); const st = staffIn(ids);
    const ms = ids.map((id) => ({ id, m: boardMetrics(id) })); ms.forEach((x) => { x.c = composite(x.m); });
    const paid = V.sum(l, (s) => s.fee.paid), due = V.sum(l, (s) => s.fee.due);
    const autoH = V.db.has('automations') ? V.sum(V.db.all('automations'), (r) => r.hoursMonth || 0) : 0;
    const month = V.MONTHS[(V.today.getMonth() + 11) % 12];
    const league = V.sortBy(ms, (x) => x.c, -1);
    return { ids, l, st, ms, paid, due, autoH, month, league,
      kpis: [['Students', V.fmt.num(l.length), `${V.schools().length} campuses`], ['Attendance', V.avg(l, (s) => s.att).toFixed(1) + '%', 'session average'], ['Fee collection', pc(paid / ((paid + due) || 1), 1), `${V.fmt.inrc(due)} outstanding`], ['High-risk students', V.fmt.num(l.filter((s) => s.risk >= 60).length), 'with counsellor plans'], ['Compliance readiness', `${Math.round(V.avg(ms, (x) => x.m.compliance))}/100`, 'inspection score'], ['Parent NPS', Math.round(V.avg(ms, (x) => x.m.nps)), 'latest survey'], ['Staff', V.fmt.num(st.length), `${st.filter((s) => s.type === 'Teaching').length} teaching`], ['Hours automated', Math.round(autoH) + ' h', 'this month']] };
  }
  function packNarr(d) {
    const lo = d.league[d.league.length - 1]; const g = Object.fromEntries(AXES.map(([k]) => [k, V.avg(d.ms, (x) => x.m[k])]));
    return [`The group closed ${d.month} with **${V.fmt.num(d.l.length)} students** across five campuses. Attendance held at ${g.attendance.toFixed(1)}% and **${pc(d.paid / ((d.paid + d.due) || 1), 1)}** of fees billed to date have been collected.`,
      `**${S(d.league[0].id).short}** leads the league table (${d.league[0].c.toFixed(1)}). **${S(lo.id).short}** trails at ${lo.c.toFixed(1)}; its weakest measure is ${AXES.map(([k, l]) => ({ l, d: lo.m[k] - g[k] })).sort((a, b) => a.d - b.d)[0].l.toLowerCase()}.`,
      `Compliance readiness averages ${Math.round(g.compliance)}/100. Open items are tracked with owners in the compliance radar; the DPDP consent drive and APAAR generation continue.`,
      `Automations handled about **${Math.round(d.autoH)} hours** of routine work this month — reminders, substitutions, alerts and renewals — the equivalent of ${(d.autoH / 160).toFixed(1)} full-time staff.`];
  }
  function tPack(pg) {
    const d = packData(); const narr = packNarr(d);
    pg.body.innerHTML = `<div class="grid g-21">
      <div class="doc rp-pack">
        <div class="rp-cov"><div class="pk-bar"></div><small>Aranya Education Society · Chairman’s monthly pack</small><h2>${d.month} <b>${V.today.getFullYear()}</b></h2><p class="muted">Prepared ${V.fmt.date(V.today, 'long')} by Vidyora from live records · five campuses</p></div>
        <div class="rp-pk">${d.kpis.map(([l, v, s]) => `<div><small>${l}</small><b>${v}</b><em>${s}</em></div>`).join('')}</div>
        <h3 class="rp-h3">Summary</h3><div class="rp-narr" id="pk-narr">${narr.map((p) => `<p>${V.md(p)}</p>`).join('')}</div>
        <h3 class="rp-h3">Campus league</h3><div class="pk-two"><div id="pk-rad" class="rp-radw"></div><div id="pk-lg"></div></div>
        <h3 class="rp-h3">Fee collection by campus</h3><div class="chart" id="pk-fee"></div>
        <h3 class="rp-h3">Attendance — last 30 school days <small>5-day rolling average</small></h3><div class="chart" id="pk-att"></div>
      </div>
      <div class="stack">
        ${V.ui.panel({ title: 'Pack contents', sub: 'Assembled from live data each time', body: `<div class="list" style="margin:-6px -20px">${[['Cover & 8 KPIs', 'grid'], ['AI-written summary', 'sparkles'], ['Campus radar & league', 'target'], ['Fee collection chart', 'wallet'], ['Attendance trend', 'check-circle']].map(([t, i]) => `<div class="li"><span class="ico info">${V.icon(i, 15)}</span><div class="t"><b style="font-size:13px">${t}</b></div><span style="color:var(--good)">${V.icon('check', 16)}</span></div>`).join('')}</div>` })}
        ${V.ui.panel({ title: 'Deliver', body: `<div class="stack" style="gap:10px">${B('Print / save as PDF', { kind: 'brand', icon: 'printer', act: 'pk-print' })}${B('Rewrite summary', { kind: 'ai', icon: 'sparkles', act: 'pk-re' })}${B('E-mail to trustees', { kind: 'soft', icon: 'send', act: 'pk-send' })}</div><p class="muted mt" style="font-size:12px">Trustees receive it on the 1st at 09:00 automatically — see Scheduled.</p>` })}
      </div>
    </div>`;
    const gA = Object.fromEntries(AXES.map(([k]) => [k, V.avg(d.ms, (x) => x.m[k])])); const top = d.league[0], bot = d.league[d.league.length - 1];
    const radSeries = [{ name: `${S(top.id).short} (1st)`, values: AXES.map(([k]) => top.m[k]), color: 'var(--good)' }, { name: `${S(bot.id).short} (${d.league.length}th)`, values: AXES.map(([k]) => bot.m[k]), color: 'var(--brand)' }, { name: 'Group average', values: AXES.map(([k]) => gA[k]), color: 'var(--ink-3)' }];
    const radCfg = { axes: AXES.map(([, l]) => l), series: radSeries.map((x) => Object.assign({}, x, { values: x.values.map(band) })), max: 100, size: 290 };
    radar(pg.body.querySelector('#pk-rad'), radCfg.axes, radSeries, 290);
    const lgHtml = `<table class="tbl"><thead><tr><th>#</th><th>Campus</th><th class="r">Composite</th></tr></thead><tbody>${d.league.map((x, i) => `<tr><td>${i + 1}</td><td><span class="rp-dot" style="background:${S(x.id).color}"></span>${V.esc(S(x.id).short)}</td><td class="r num"><b>${x.c.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>`;
    pg.body.querySelector('#pk-lg').innerHTML = lgHtml;
    const feeRes = QMAP.fee.run(d.ids); const attRes = QMAP.attTrend.run(d.ids);
    V.chart.bar(pg.body.querySelector('#pk-fee'), Object.assign({}, feeRes.chart.cfg, { height: 220 }));
    V.chart.line(pg.body.querySelector('#pk-att'), Object.assign({}, attRes.chart.cfg, { min: 84, max: 96, height: 220 }));
    V.bind(pg.body, {
      'pk-print': () => {
        const html = `<div class="pk-cover"><div><div class="pk-bar"></div><div class="org">Aranya Education Society</div></div><div><h1>Chairman’s<br><b>monthly pack</b></h1><p class="meta" style="margin-top:18px">${d.month} ${V.today.getFullYear()} · five campuses<br>Prepared ${V.fmt.date(V.today, 'long')} from live records</p></div><div class="meta">Confidential — for trustees of the Society</div></div>
          <div class="pk-sec"><h2>At a glance</h2><p class="s">Session ${V.session}, to date</p><div class="pk-k">${d.kpis.map(([l, v, s]) => `<div><small>${l}</small><b>${v}</b><em>${s}</em></div>`).join('')}</div></div>
          <div class="pk-sec"><h2>Summary</h2><div class="pk-n">${narr.map((p) => `<p>${V.md(p)}</p>`).join('')}</div></div>
          <div class="pk-sec"><h2>Campus league</h2><p class="s">Composite of academics, attendance, fee collection, satisfaction, compliance and safety · radar scaled 50–100</p><div class="pk-two"><div class="chart" style="padding:0 64px">${svgOf('radar', radCfg, 290)}</div><div>${lgHtml}</div></div></div>
          <div class="pk-sec"><h2>Fee collection by campus</h2><div class="chart">${svgOf('bar', Object.assign({}, feeRes.chart.cfg, { height: 220 }), 660)}</div></div>
          <div class="pk-sec"><h2>Attendance — last 30 school days</h2><div class="chart">${svgOf('line', Object.assign({}, attRes.chart.cfg, { min: 84, max: 96, height: 220 }), 660)}</div></div>`;
        V.ui.print(`Chairman's pack — ${d.month} ${V.today.getFullYear()}`, html, PRINT_CSS);
        V.log(`Chairman’s monthly pack printed (${d.month})`, { module: M, schoolId: null });
      },
      'pk-re': async (b) => { b.classList.add('busy'); const el = pg.body.querySelector('#pk-narr'); el.innerHTML = '<div class="shimmer" style="height:140px;border-radius:12px"></div>'; await V.ai.think(500, 900); if (!el.isConnected) return; el.innerHTML = ''; for (const p of packNarr(packData())) { const x = document.createElement('p'); el.appendChild(x); await V.ai.typewrite(x, V.md(p)); } b.classList.remove('busy'); V.log('Chairman’s pack summary regenerated', { module: M }); },
      'pk-send': () => { const s = V.db.all('reportSchedules').find((x) => x.key === 'pack'); if (s) { s.lastSent = nowMs(); s.sent = (s.sent || 0) + 1; V.save(); } V.log('Chairman’s monthly pack e-mailed to trustees', { module: M, schoolId: null }); V.notify({ title: 'Monthly pack sent to trustees', text: `${d.month} pack (PDF) e-mailed to 7 trustees.`, tone: 'good', icon: 'chart', href: 'reports/pack' }); V.toast('Pack e-mailed to 7 trustees', { tone: 'good' }); },
    });
  }

  const CSS = `
  .rp-ask .panel-b{padding:18px 20px}
  .rp-inrow{display:flex;align-items:center;gap:12px}
  .rp-q{flex:1;height:48px;font-size:16px;padding:0 16px;border-radius:14px}
  .rp-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
  .rp-res{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:28px;align-items:start}
  .rp-nar{padding:16px 18px;border-radius:16px;background:var(--panel-2)}
  .rp-lines{list-style:none;margin:0;padding:0}
  .rp-lines li{position:relative;padding-left:16px;margin-bottom:10px;font-size:13.5px;line-height:1.55;color:var(--ink-2)}
  .rp-lines li::before{content:"";position:absolute;left:0;top:8px;width:6px;height:6px;border-radius:50%;background:var(--brand)}
  .rp-lines li b{color:var(--ink);font-weight:600}
  .rp-tb{margin:20px -20px -18px}
  .rp-radar{display:grid;grid-template-columns:auto minmax(0,1fr);gap:20px;align-items:center}
  .rp-radw{padding:0 60px}.rp-radw .gl{stroke:var(--line-2)}.rp-radw .ax{fill:var(--ink-2);font-size:12px}.rp-radw .legend{justify-content:center;margin:0 -60px 4px}
  .rp-gh{display:grid;grid-template-columns:1fr auto 52px;gap:10px;font-size:11.5px;color:var(--ink-3);padding-bottom:6px;border-bottom:1px solid var(--line)}.rp-gh span:not(:first-child){text-align:right}
  .rp-h3 small{font-size:12px;font-weight:450;color:var(--ink-3);margin-left:8px}
  .rp-gp{display:grid;grid-template-columns:1fr auto 52px;gap:10px;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}
  .rp-gp span{color:var(--ink-2)}.rp-gp b{font-weight:600}
  .rp-d{font-size:11.5px;font-weight:600;text-align:right;display:block}.rp-d.up{color:var(--good)}.rp-d.dn{color:var(--bad)}
  .rp-lg td small.rp-d{margin-top:1px}
  .rp-rank{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--panel-2);font-weight:600;font-size:12.5px}.rp-rank.one{background:var(--brand);color:#fff}
  .rp-sq{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:10.5px;font-weight:650;flex:none}
  .rp-sum{font-size:14px;line-height:1.65;color:var(--ink-2)}.rp-sum b{color:var(--ink)}
  .rp-tgw{display:flex;justify-content:center}
  .rp-pack{padding:36px 40px}
  .rp-cov{padding-bottom:22px;margin-bottom:22px;border-bottom:1px solid var(--line)}.rp-cov small{font-size:12px;color:var(--ink-3)}.rp-cov h2{font-size:38px;font-weight:300;letter-spacing:-.03em;margin:6px 0 4px}.rp-cov h2 b{font-weight:700}
  .pk-bar{height:5px;width:64px;background:var(--brand);border-radius:3px;margin-bottom:16px}
  .rp-pk{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .rp-pk>div{padding:12px 14px;border-radius:12px;background:var(--panel-2)}.rp-pk small{display:block;font-size:11.5px;color:var(--ink-3)}.rp-pk b{display:block;font-size:20px;font-weight:650;margin:2px 0}.rp-pk em{font-style:normal;font-size:11.5px;color:var(--ink-3)}
  .rp-h3{font-size:15px;font-weight:620;margin:26px 0 10px}
  .rp-narr p{font-size:13.5px;line-height:1.65;color:var(--ink-2);margin:0 0 10px}.rp-narr b{color:var(--ink)}
  .pk-two{display:grid;grid-template-columns:auto 1fr;gap:24px;align-items:center}
  .rp-dot{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:8px;vertical-align:middle}
  @media (max-width:1280px){.rp-radar{grid-template-columns:1fr}}
  @media (max-width:1100px){.rp-res,.pk-two{grid-template-columns:1fr}}`;

  /* ------------------------------------------------------------ intents */
  // Core 'attendance' (80) answers any sentence containing "attendance"/"absent"; let explicit report requests through.
  const REP_RE = /\b(report|chart|graph|plot|breakdown|by (class|grade|campus|school|month|route|gender)|trend over|compare|comparison)\b/;
  (V.ai.intents || []).filter((i) => i.id === 'attendance').forEach((it) => { if (it._rpWrap) return; const m0 = it.match; it.match = (t, raw) => (REP_RE.test(t) && classify(t) ? null : m0(t, raw)); it._rpWrap = true; });

  V.ai.intent({ id: 'reports-ask', priority: 79,
    match: (t) => (REP_RE.test(t) && classify(t) ? true : null),
    run: (_, t, raw) => {
      const res = ask(raw); if (!res) return { text: 'I couldn’t build that report. Try “fee collection by campus” or “attendance by class”.', hi: 'यह रिपोर्ट नहीं बन पाई। “फीस संग्रह कैंपस अनुसार” आज़माएँ।', actions: [{ label: 'Open reports', go: 'reports' }] };
      return { text: res.lines.join(' '), hi: `${res.title} तैयार है — ${res.rows.length} पंक्तियाँ। पूरा चार्ट रिपोर्ट्स में देखें।`, list: res.rows.slice(0, 5).map((r) => ({ title: String(res.cols[0][1](r)), sub: res.cols.slice(1, 4).map((c) => `${c[0]}: ${c[1](r)}`).join(' · '), icon: 'chart' })), actions: [{ label: 'Open as report', icon: 'chart', go: 'reports?q=' + encodeURIComponent(raw) }, { label: 'Pin to My reports', icon: 'pin', run: () => { V.db.add('reportPins', { q: raw, key: res.key, title: res.title, at: nowMs(), by: V.role().name }); V.log(`Pinned report by voice: ${res.title}`, { module: M }); V.toast('Pinned to My reports', { tone: 'good' }); } }] };
    } });
  V.ai.intent({ id: 'reports-pack', priority: 72,
    match: (t) => (/\b(chairman'?s? pack|monthly pack|board pack|management pack|trustees? pack|monthly report for (the )?(chairman|board|trustees))\b/.test(t) ? true : null),
    run: () => { const d = packData(); return { text: packNarr(d).slice(0, 2).join(' '), hi: `${d.month} का चेयरमैन पैक तैयार है — ${V.fmt.num(d.l.length)} छात्र, उपस्थिति और फीस संग्रह के साथ।`, actions: [{ label: 'Open the pack', icon: 'printer', go: 'reports/pack' }, { label: 'E-mail to trustees', icon: 'send', run: () => { const s = V.db.all('reportSchedules').find((x) => x.key === 'pack'); if (s) { s.lastSent = nowMs(); s.sent = (s.sent || 0) + 1; V.save(); } V.log('Chairman’s pack e-mailed to trustees (voice)', { module: M, schoolId: null }); V.toast('Pack e-mailed to 7 trustees', { tone: 'good' }); } }] }; } });
  V.ai.intent({ id: 'reports-league', priority: 71,
    match: (t) => (/\b(league table|rank(ing|ed)? (of |the )?(campuses|schools)|best (campus|school)|top (campus|school)|weakest (campus|school)|which (campus|school) is (the )?(best|top|lowest|worst|weakest)|compare (the )?(campuses|schools)|campus comparison)\b/.test(t) ? true : null),
    run: () => { const L = V.sortBy(V.schools().map((s) => ({ s, c: composite(boardMetrics(s.id)) })), (x) => x.c, -1); return { text: `**${L[0].s.short}** tops the league on ${L[0].c.toFixed(1)}; **${L[L.length - 1].s.short}** is last on ${L[L.length - 1].c.toFixed(1)}. The composite blends academics, attendance, fee collection, satisfaction, compliance and safety.`, hi: `लीग तालिका में **${L[0].s.short}** सबसे ऊपर और **${L[L.length - 1].s.short}** सबसे नीचे है।`, list: L.map((x, i) => ({ title: `${i + 1}. ${x.s.short}`, sub: `Composite ${x.c.toFixed(1)} · ${x.s.principal}`, icon: 'trophy', tone: i === 0 ? 'good' : i === L.length - 1 ? 'bad' : '' })), actions: [{ label: 'Board view', icon: 'target', go: 'reports/board' }] }; } });

  V.register({
    id: M, title: 'Reports & insights', group: 'overview', order: 3, icon: 'chart',
    aliases: ['reports', 'report', 'analytics', 'insights', 'mis', 'board', 'league table', 'chairman pack', 'charts'],
    badge: () => null,
    seed, render,
    search: (q) => Q.filter((x) => x.title.toLowerCase().includes(q) || x.area.toLowerCase().includes(q)).slice(0, 5).map((x) => ({ title: x.title, sub: `Report · ${x.area}`, icon: 'chart', run: () => V.go('reports?q=' + encodeURIComponent(x.ex)) })),
    quick: [{ label: 'Ask for a report', icon: 'chart', run: () => V.go('reports') }, { label: 'Chairman’s monthly pack', icon: 'printer', run: () => V.go('reports/pack') }],
  });
})();

// Ticket governance engine: turns sheet rows into tickets, then into every number, table,
// conclusion and suggestion the dashboard shows. Pure functions, no DOM.
// Classic script: sets globalThis.TG, and module.exports in Node (for tests).
(function (root) {
  'use strict';

  // Output language for every sentence below: 'zh' (default) or 'en'.
  let LANG = 'zh';
  const T = (zh, en) => (LANG === 'en' ? en : zh);
  function setLang(l) { LANG = l === 'en' ? 'en' : 'zh'; }

  /** Header aliases for the 11 template fields (first match wins). */
  const FIELDS = {
    id: ['单号', '工单单号', '工单号', 'id', 'ID', 'Ticket ID', 'Ticket'],
    reporter: ['报障人信息', '报障人', '报障部门', 'reporter', 'Reported by'],
    created: ['工单创建时间', '创建时间', '报障时间', 'createTime', 'Created', 'Created at', 'Create time'],
    desc: ['问题描述', '描述', '现象', 'Description', 'Summary'],
    product: ['产品类型', '产品', 'product'],
    category: ['问题分类', '分类', '问题类型', 'category', 'Type'],
    method: ['问题处理办法', '处理办法', '处理方式', 'method', 'Resolution', 'Fix'],
    bugId: ['内部单号/Bug单号', '内部单号/bug单号', 'Bug单号', '内部单号', 'bug', 'Bug ID', 'Internal ID / Bug ID'],
    done: ['完成时间', '处理完成时间', 'doneTime', 'Resolved', 'Resolved at', 'Done'],
    closed: ['结单时间', 'closeTime', 'Closed', 'Closed at'],
    handler: ['处理人', '负责人', 'handler', 'Assignee', 'Owner'],
    hours: ['处理时长(h)', '处理时长', '时长(h)', 'Hours', 'Duration (h)'],
  };
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase();

  /** Excel serial day number or text → local Date (null if unreadable). */
  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    const s = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (n < 20000 || n > 80000) return null; // not a plausible 1954–2119 date serial
      const u = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 86400000));
      return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
    }
    const m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T]+(\d{1,2})[:：](\d{1,2})(?:[:：](\d{1,2}))?)?/.exec(s);
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      return isNaN(d) ? null : d;
    }
    return null;
  }

  /** Map header cells to field keys. @returns {Record<string, number>} */
  function mapHeader(header) {
    const h = header.map(norm);
    const out = {};
    for (const [key, names] of Object.entries(FIELDS)) {
      const i = h.findIndex((c) => names.some((n) => norm(n) === c));
      if (i >= 0) out[key] = i;
    }
    return out;
  }

  /**
   * Pick the sheet that looks like a ticket list (most known headers in its first 5 rows).
   * @param {{name: string, rows: string[][]}[]} sheets
   */
  function pickSheet(sheets) {
    let best = null;
    for (const sh of sheets) {
      for (let r = 0; r < Math.min(5, sh.rows.length); r++) {
        const map = mapHeader(sh.rows[r] || []);
        const score = Object.keys(map).length;
        if (!best || score > best.score) best = { sheet: sh, headerRow: r, map, score };
      }
    }
    return best;
  }

  /**
   * Sheets → tickets plus problems found while reading.
   * @param {{name: string, rows: string[][]}[]} sheets
   */
  function readTickets(sheets) {
    const pick = pickSheet(sheets);
    const problems = [];
    if (!pick || pick.score < 3 || pick.map.created == null) {
      return { tickets: [], problems: [T('没找到工单表：第一行需要有「单号 / 工单创建时间 / 问题分类」等表头', 'No ticket sheet found: the first row needs headers such as Ticket ID / Created / Category')], sheet: pick?.sheet.name || '' };
    }
    const { map } = pick;
    const cell = (row, key) => (map[key] == null ? '' : String(row[map[key]] ?? '').trim());
    const tickets = [];
    let noDate = 0, noDone = 0, badOrder = 0;
    for (const row of pick.sheet.rows.slice(pick.headerRow + 1)) {
      if (!row || row.every((c) => !String(c || '').trim())) continue;
      const created = parseDate(cell(row, 'created'));
      const done = parseDate(cell(row, 'done')) || parseDate(cell(row, 'closed'));
      if (!created) { noDate++; continue; }
      let hours = done ? (done - created) / 3600000 : null;
      if (hours != null && hours < 0) { badOrder++; hours = null; }
      if (hours == null && cell(row, 'hours') && !isNaN(Number(cell(row, 'hours')))) hours = Number(cell(row, 'hours'));
      if (hours == null) noDone++;
      tickets.push({
        id: cell(row, 'id'), reporter: cell(row, 'reporter'), created, done,
        desc: cell(row, 'desc'), product: cell(row, 'product') || T('未填产品', 'No product'), category: cell(row, 'category') || T('未分类', 'Uncategorised'),
        method: cell(row, 'method') || T('未记录', 'Not recorded'), bugId: cell(row, 'bugId'), handler: cell(row, 'handler') || T('未分配', 'Unassigned'), hours,
      });
    }
    if (noDate) problems.push(T(`${noDate} 行没有可识别的创建时间，已跳过`, `${noDate} rows have no readable created time and were skipped`));
    if (noDone) problems.push(T(`${noDone} 单没有完成时间，不计入时长和 SLA`, `${noDone} tickets have no resolved time and are left out of durations and SLA`));
    if (badOrder) problems.push(T(`${badOrder} 单完成时间早于创建时间，时长按空处理`, `${badOrder} tickets were resolved before they were created; duration left empty`));
    for (const k of ['category', 'method', 'handler', 'product']) if (map[k] == null) problems.push(T(`没找到「${FIELDS[k][0]}」列`, `Column "${{ category: 'Category', method: 'Resolution', handler: 'Assignee', product: 'Product' }[k]}" not found`));
    return { tickets, problems, sheet: pick.sheet.name };
  }

  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ym = (d) => ymd(d).slice(0, 7);
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const BUG_WORDS = /bug|转研发|研发|缺陷|修复|escalat|\bdev\b|r&d|defect/i;
  const SELF_WORDS = /重置|重启|清缓存|重新登录|自助|reset|restart|clear cache|re-?login|self-service/i;
  // Bug / R&D tickets are recognised by the handling method; the ID column also holds internal ticket numbers
  const isBug = (t) => BUG_WORDS.test(t.method);
  const groupBy = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

  /** Filter tickets by month ('all' or 'YYYY-MM'), product, handler. */
  function filter(tickets, f = {}) {
    return tickets.filter((t) => (!f.month || f.month === 'all' || ym(t.created) === f.month)
      && (!f.product || f.product === 'all' || t.product === f.product)
      && (!f.handler || f.handler === 'all' || t.handler === f.handler));
  }

  /**
   * Every number the dashboard shows.
   * @param {any[]} tickets @param {{ sla?: number, all?: any[] }} [opt] all = unfiltered tickets, for month-on-month
   */
  function compute(tickets, opt = {}) {
    const SLA = opt.sla || 24;
    const total = tickets.length;
    const timed = tickets.filter((t) => t.hours != null);
    const over = timed.filter((t) => t.hours > SLA);
    const handlers = groupBy(tickets, (t) => t.handler);
    const days = groupBy(tickets, (t) => ymd(t.created));
    const dates = tickets.map((t) => t.created.getTime());
    const first = total ? new Date(Math.min(...dates)) : null;
    const last = total ? new Date(Math.max(...dates)) : null;
    const spanDays = total ? Math.max(1, Math.round((new Date(ymd(last)) - new Date(ymd(first))) / 86400000) + 1) : 0;
    const workDays = Math.max(1, Math.round(spanDays * 5 / 7));
    const peak = [...days.entries()].sort((a, b) => b[1].length - a[1].length)[0];

    // month-on-month: last month in the data vs the month before (needs both in the data)
    const byMonth = [...groupBy(opt.all || tickets, (t) => ym(t.created)).entries()].map(([m, a]) => ({ month: m, n: a.length })).sort((a, b) => a.month.localeCompare(b.month));
    let mom = null;
    if (byMonth.length >= 2) { const c = byMonth[byMonth.length - 1], p = byMonth[byMonth.length - 2]; mom = { cur: c.month, prev: p.month, change: pct(c.n - p.n, p.n) }; }

    const BUCKETS = [[T('≤4h 快速', '≤4h fast'), 0, 4], [T('4-12h 标准', '4-12h normal'), 4, 12], [T(`12-${SLA}h 临界`, `12-${SLA}h borderline`), 12, SLA], [T(`>${SLA}h 超时`, `>${SLA}h over SLA`), SLA, Infinity]];
    const buckets = BUCKETS.map(([name, lo, hi]) => {
      const a = timed.filter((t) => t.hours > lo && t.hours <= hi || (lo === 0 && t.hours === 0));
      return { name, n: a.length, pct: pct(a.length, timed.length), avg: avg(a.map((t) => t.hours)), over: hi === Infinity };
    });

    const describe = (a) => {
      const tm = a.filter((t) => t.hours != null);
      const ov = tm.filter((t) => t.hours > SLA);
      const prods = [...groupBy(a, (t) => t.product).entries()].sort((x, y) => y[1].length - x[1].length);
      const meth = [...groupBy(a, (t) => t.method).entries()].sort((x, y) => y[1].length - x[1].length);
      return {
        n: a.length, pct: pct(a.length, total), avg: avg(tm.map((t) => t.hours)), over: ov.length, overRate: pct(ov.length, tm.length),
        inSla: pct(tm.length - ov.length, tm.length), bug: a.filter(isBug).length, self: a.filter((t) => SELF_WORDS.test(t.method)).length,
        products: prods.slice(0, 2).map(([p, x]) => ({ name: p, n: x.length })), topMethod: meth[0] ? { name: meth[0][0], n: meth[0][1].length } : null,
        handlers: new Set(a.map((t) => t.handler)).size,
      };
    };
    const cats = [...groupBy(tickets, (t) => t.category).entries()].map(([name, a]) => ({ name, ...describe(a) })).sort((a, b) => b.n - a.n || b.over - a.over);
    const methods = [...groupBy(tickets, (t) => t.method).entries()].map(([name, a]) => ({ name, ...describe(a) })).sort((a, b) => b.avg - a.avg);
    const products = [...groupBy(tickets, (t) => t.product).entries()].map(([name, a]) => ({ name, ...describe(a) })).sort((a, b) => b.n - a.n);
    const people = [...handlers.entries()].map(([name, a]) => ({ name, ...describe(a) })).sort((a, b) => b.n - a.n);
    const loads = people.map((p) => p.n);
    const cv = avg(loads) ? Math.sqrt(avg(loads.map((x) => (x - avg(loads)) ** 2))) / avg(loads) : 0;

    // what the over-SLA tickets have in common
    const overCombos = [...groupBy(over, (t) => `${t.category}|${isBug(t) ? T('研发/Bug', 'R&D/Bug') : t.method}`).entries()]
      .map(([k, a]) => ({ category: k.split('|')[0], method: k.split('|')[1], n: a.length })).sort((a, b) => b.n - a.n);
    const overBug = over.filter(isBug).length;
    const bugTickets = tickets.filter(isBug);
    const bugLinked = bugTickets.filter((t) => t.bugId).length;
    const self = tickets.filter((t) => SELF_WORDS.test(t.method));
    const top3 = cats.slice(0, 3).reduce((a, c) => a + c.n, 0);

    return {
      sla: SLA, total, timedN: timed.length, over: over.length, overRate: pct(over.length, timed.length), slaRate: pct(timed.length - over.length, timed.length),
      mttr: avg(timed.map((t) => t.hours)), medianHours: median(timed.map((t) => t.hours)), overMedian: median(over.map((t) => t.hours)),
      first, last, spanDays, workDays, perDay: total / spanDays, peak: peak ? { day: peak[0], n: peak[1].length } : null,
      handlerN: handlers.size, perCapita: handlers.size ? total / handlers.size : 0, perPersonDay: handlers.size ? total / handlers.size / workDays : 0, cv,
      byMonth, mom, buckets, cats, methods, products, people, top3, top3Pct: pct(top3, total),
      overCombos, overBug, overBugPct: pct(overBug, over.length),
      bugN: bugTickets.length, bugLinkRate: pct(bugLinked, bugTickets.length),
      selfN: self.length, selfPct: pct(self.length, total), selfInSla: pct(self.filter((t) => t.hours != null && t.hours <= SLA).length, self.filter((t) => t.hours != null).length),
    };
  }

  const f1 = (x) => (Math.round(x * 10) / 10).toString();
  const f0 = (x) => String(Math.round(x));

  /** One-line conclusion for each analysis card. */
  function insights(s) {
    if (!s.total) { const no = T('没有数据。', 'No data.'); return { duration: no, type: no, method: no }; }
    const fast = s.buckets[0], slow = s.buckets[3];
    const ratio = fast.avg && slow.avg ? slow.avg / fast.avg : 0;
    const combo = s.overCombos[0];
    const duration = slow.n
      ? T(`超时 ${slow.n} 单（${f1(slow.pct)}%），平均 ${f1(slow.avg)}h${ratio >= 2 ? `，是快速单的 ${f0(ratio)} 倍` : ''}。${combo && combo.n >= 2 ? `最多的是「${combo.category} × ${combo.method}」${combo.n} 单。` : ''}${s.overBugPct >= 50 ? '超时主要卡在研发 / Bug 环节，不是一线人手问题。' : ''}`,
        `${slow.n} tickets over SLA (${f1(slow.pct)}%), ${f1(slow.avg)}h on average${ratio >= 2 ? `, ${f0(ratio)}× the fast ones` : ''}. ${combo && combo.n >= 2 ? `Most common: "${combo.category} × ${combo.method}" (${combo.n}). ` : ''}${s.overBugPct >= 50 ? 'Delays mostly wait on R&D / bug fixes, not on first-line staff.' : ''}`.trim())
      : T(`全部在 ${s.sla}h 内完成，平均 ${f1(s.mttr)}h。`, `All resolved within ${s.sla}h, ${f1(s.mttr)}h on average.`);
    const t2 = s.cats.slice(0, 2);
    const type = s.cats.length >= 3
      ? T(`前 3 类占 ${f0(s.top3Pct)}%${s.top3Pct >= 60 ? '，问题很集中' : ''}。解决「${t2.map((c) => c.name).join('」「')}」两类最多能减少 ${f0(t2.reduce((a, c) => a + c.pct, 0))}% 的工单${t2[0].products[0] ? `，第一类主要在 ${t2[0].products[0].name}` : ''}。`,
        `The top 3 categories make up ${f0(s.top3Pct)}%${s.top3Pct >= 60 ? ', so problems are concentrated' : ''}. Fixing "${t2.map((c) => c.name).join('" and "')}" could remove up to ${f0(t2.reduce((a, c) => a + c.pct, 0))}% of tickets${t2[0].products[0] ? `; the first is mostly in ${t2[0].products[0].name}` : ''}.`)
      : T(`只有 ${s.cats.length} 个分类，建议把分类再拆细一些，才能看出规律。`, `Only ${s.cats.length} categories; split them further to see patterns.`);
    const fastM = s.methods.filter((m) => m.n >= 2).slice().sort((a, b) => a.avg - b.avg)[0];
    const slowM = s.methods.filter((m) => m.n >= 2)[0];
    const method = fastM && slowM && fastM !== slowM
      ? T(`「${fastM.name}」平均 ${f1(fastM.avg)}h 就能解决，适合做成一线自助；「${slowM.name}」平均 ${f1(slowM.avg)}h、超时 ${f0(slowM.overRate)}%，需要固定流程（SOP）。`,
        `"${fastM.name}" takes ${f1(fastM.avg)}h on average, a good fit for self-service; "${slowM.name}" takes ${f1(slowM.avg)}h with ${f0(slowM.overRate)}% over SLA and needs a fixed procedure (SOP).`)
      : T('处理办法太少或太分散，建议统一成几种固定选项再统计。', 'Too few or too scattered resolutions; standardise them into a few fixed options first.');
    return { duration, type, method };
  }

  /**
   * Improvement cards ranked P0/P1/P2 by frequency × delay × difficulty.
   * Score = share of tickets × (1 + over-SLA rate) × (1 + Bug share).
   */
  function priorities(s, max = 4) {
    if (!s.total) return [];
    const scored = s.cats.map((c) => ({ c, score: (c.pct / 100) * (1 + c.overRate / 100) * (1 + (c.n ? c.bug / c.n : 0)) }))
      .sort((a, b) => b.score - a.score).slice(0, max);
    return scored.map(({ c }, i) => {
      const bugHeavy = c.n && c.bug / c.n >= 0.5;
      const selfHeavy = c.n && c.self / c.n >= 0.5;
      const level = i === 0 || c.overRate >= 40 ? 'P0' : c.pct >= 15 || c.overRate >= 20 ? 'P1' : 'P2';
      const why = [T(`占 ${f1(c.pct)}%`, `${f1(c.pct)}% of tickets`), c.over ? T(`超时 ${c.over} 单（${f0(c.overRate)}%）`, `${c.over} over SLA (${f0(c.overRate)}%)`) : T(`全部在 ${s.sla}h 内`, `all within ${s.sla}h`), T(`平均 ${f1(c.avg)}h`, `${f1(c.avg)}h on average`)];
      if (c.products[0]) why.push(T(`集中在 ${c.products.map((p) => p.name).join(' / ')}`, `mostly ${c.products.map((p) => p.name).join(' / ')}`));
      const action = bugHeavy ? T('和研发建立 Bug 联动：工单必须关联 Bug 单号，超时自动升级，先给临时方案', 'Link up with R&D: every ticket carries its bug ID, overdue ones escalate automatically, give a workaround first')
        : selfHeavy ? T(`「${c.topMethod.name}」可以做成自助或一键处理，把单子拦在一线之前`, `Turn "${c.topMethod.name}" into self-service or a one-click fix so these never reach first line`)
        : c.overRate >= 30 ? T('整理处理步骤成 SOP，超过 12 小时没进展就升级', 'Write the steps into an SOP; escalate after 12 hours without progress')
        : T('把常见处理方法写进知识库，新人按步骤处理', 'Put the usual fixes in the knowledge base so newcomers can follow them');
      const owner = bugHeavy ? T('运维 + 研发', 'Ops + R&D') : selfHeavy ? T('一线运维 / 自助平台', 'First line / self-service') : T('运维组长', 'Ops lead');
      const target = c.over ? T(`超时率 ${f0(c.overRate)}% → ${f0(c.overRate / 2)}%`, `Over-SLA ${f0(c.overRate)}% → ${f0(c.overRate / 2)}%`) : T(`该类单量下月 -30%（${c.n} → ${Math.round(c.n * 0.7)}）`, `-30% next month (${c.n} → ${Math.round(c.n * 0.7)})`);
      return { level, title: T(`${c.name} · ${c.n} 单`, `${c.name} · ${c.n} tickets`), why: why.join(T('，', ', ')), action, owner, target };
    });
  }

  /** Expected effect if the cards above are done. Each line shows how it was estimated. */
  function goals(s) {
    if (!s.total) return [];
    const out = [];
    if (s.over) {
      const cut = s.overBug ? s.overBug * 0.5 : s.over * 0.3;
      out.push({ label: T('超时率', 'Over-SLA rate'), from: `${f0(s.overRate)}%`, to: `${f0(pct(s.over - cut, s.timedN))}%`, how: s.overBug ? T(`研发 / Bug 类超时（${s.overBug} 单）减半`, `R&D / bug delays (${s.overBug}) cut in half`) : T('超时单减少 30%', '30% fewer overdue tickets') });
    }
    if (s.selfN && s.handlerN) {
      const left = s.total - s.selfN * 0.6;
      out.push({ label: T('人均单量', 'Tickets per person'), from: f1(s.perCapita), to: f1(left / s.handlerN), how: T(`重置 / 重启类（${s.selfN} 单）六成改为自助`, `60% of reset / restart tickets (${s.selfN}) become self-service`) });
    }
    const top = s.cats[0];
    if (top) out.push({ label: T(`「${top.name}」占比`, `Share of "${top.name}"`), from: `${f0(top.pct)}%`, to: `${f0(pct(top.n * 0.6, s.total - top.n * 0.4))}%`, how: T('该类单量减少 40%', '40% fewer of these tickets') });
    return out;
  }

  /** Extra suggestions, each shown only when the data supports it. */
  function suggestions(s) {
    if (!s.total) return [];
    const out = [];
    if (s.selfN) out.push({ title: T('前置自助，直接减少工单', 'Self-service first, fewer tickets'), text: T(`${f0(s.selfPct)}% 的工单是「重置 / 重启」这类简单操作，${f0(s.selfInSla)}% 都在 SLA 内完成。做成自助入口或一键诊断，可以直接减少这部分单量。`, `${f0(s.selfPct)}% of tickets are simple resets / restarts, ${f0(s.selfInSla)}% of them within SLA. A self-service page or one-click check removes them directly.`) });
    if (s.bugN) out.push({ title: T('工单和 Bug 双向关联', 'Link tickets and bugs both ways'), text: T(`涉及研发的 ${s.bugN} 单里，${s.bugLinkRate < 80 ? `只有 ${f0(s.bugLinkRate)}% 填了 Bug 单号，建议改成必填；` : `${f0(s.bugLinkRate)}% 填了 Bug 单号；`}超时自动升级，临时方案写进知识库。`, `Of the ${s.bugN} tickets involving R&D, ${s.bugLinkRate < 80 ? `only ${f0(s.bugLinkRate)}% have a bug ID; make it required. ` : `${f0(s.bugLinkRate)}% have a bug ID. `}Escalate overdue ones automatically and put workarounds in the knowledge base.`) });
    const hot = s.products[0];
    if (hot && s.cats[0]) out.push({ title: T('产品 × 分类交叉预警', 'Product × category early warning'), text: T(`「${hot.name}」有 ${hot.n} 单（${f0(hot.pct)}%）。每月看一次「产品 × 分类」交叉表，同一格连续两个月偏高就提前巡检。`, `"${hot.name}" has ${hot.n} tickets (${f0(hot.pct)}%). Check the product × category table monthly; if a cell stays high two months running, inspect it early.`) });
    if (s.people.length >= 2) {
      const top = s.people[0];
      out.push({ title: s.cv >= 0.3 ? T('工作量不均，需要分流', 'Uneven workload, spread it out') : T('工作量基本均衡', 'Workload is fairly even'), text: T(`${top.name} 处理了 ${top.n} 单（${f0(top.pct)}%），离散系数 ${f1(s.cv)}${s.cv >= 0.3 ? '，建议按分类轮值或自动分派' : '，保持现有分派方式'}。`, `${top.name} handled ${top.n} tickets (${f0(top.pct)}%), coefficient of variation ${f1(s.cv)}${s.cv >= 0.3 ? '; rotate by category or assign automatically' : '; keep the current assignment'}.`) });
    }
    if (s.peak && s.peak.n >= Math.max(3, s.perDay * 2)) out.push({ title: T('峰值日提前准备', 'Prepare for peak days'), text: T(`${s.peak.day} 一天来了 ${s.peak.n} 单，是日均的 ${f1(s.peak.n / s.perDay)} 倍。查一下当天是否有变更或故障，以后同类变更提前通知用户。`, `${s.peak.day} had ${s.peak.n} tickets, ${f1(s.peak.n / s.perDay)}× the daily average. Check for a change or outage that day and warn users before similar changes.`) });
    return out.slice(0, 4);
  }

  /** Rows for the exported summary workbook. */
  function exportSheets(s, tickets) {
    const r1 = (x) => Math.round(x * 10) / 10;
    return [
      { name: T('总览', 'Overview'), rows: [[T('指标', 'Metric'), T('数值', 'Value')], [T('工单总量', 'Tickets'), String(s.total)], [T('处理人数', 'Handlers'), String(s.handlerN)], [T('人均单量', 'Tickets per person'), String(r1(s.perCapita))],
        [T(`SLA 达成率（${s.sla}h）`, `SLA met (${s.sla}h)`), `${r1(s.slaRate)}%`], [T('超时单', 'Over SLA'), String(s.over)], [T('平均处理时长 MTTR(h)', 'MTTR (h)'), String(r1(s.mttr))], [T('前 3 类占比', 'Top 3 categories'), `${r1(s.top3Pct)}%`]] },
      { name: T('问题分类', 'Categories'), rows: [[T('分类', 'Category'), T('单量', 'Tickets'), T('占比%', 'Share %'), T('平均时长h', 'Avg hours'), T('超时单', 'Over SLA'), T('超时率%', 'Over SLA %'), T('主要产品', 'Main products')], ...s.cats.map((c) => [c.name, String(c.n), String(r1(c.pct)), String(r1(c.avg)), String(c.over), String(r1(c.overRate)), c.products.map((p) => p.name).join(' / ')])] },
      { name: T('处理办法', 'Resolutions'), rows: [[T('办法', 'Resolution'), T('单量', 'Tickets'), T('平均时长h', 'Avg hours'), T('SLA 内完成%', 'Within SLA %')], ...s.methods.map((m) => [m.name, String(m.n), String(r1(m.avg)), String(r1(m.inSla))])] },
      { name: T('改进建议', 'Actions'), rows: [[T('级别', 'Level'), T('问题', 'Issue'), T('原因', 'Why'), T('建议动作', 'Action'), T('负责', 'Owner'), T('验收目标', 'Target')], ...priorities(s).map((p) => [p.level, p.title, p.why, p.action, p.owner, p.target])] },
      { name: T('超时工单', 'Over SLA'), rows: [[T('单号', 'Ticket ID'), T('创建时间', 'Created'), T('产品', 'Product'), T('分类', 'Category'), T('处理办法', 'Resolution'), T('Bug单号', 'Bug ID'), T('处理人', 'Assignee'), T('时长h', 'Hours')], ...tickets.filter((t) => t.hours != null && t.hours > s.sla).sort((a, b) => b.hours - a.hours).map((t) => [t.id, ymd(t.created), t.product, t.category, t.method, t.bugId, t.handler, String(r1(t.hours))])] },
    ];
  }

  const api = { setLang, FIELDS, parseDate, mapHeader, pickSheet, readTickets, filter, compute, insights, priorities, goals, suggestions, exportSheets, ym, ymd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TG = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// Run: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const X = require('../dashboard/xlsx-lite.js');
const TG = require('../dashboard/engine.js');

const root = path.join(__dirname, '..');
const sheet = (rows) => [{ name: 'S', rows }];
const HEAD = ['单号', '工单创建时间', '产品类型', '问题分类', '问题处理办法', 'Bug单号', '完成时间', '处理人'];
const row = (id, created, hours, cat, method, handler, product = 'P', bug = '') => {
  const c = new Date(created);
  const d = new Date(c.getTime() + hours * 3600000);
  const s = (x) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()} ${x.getHours()}:${x.getMinutes()}`;
  return [id, s(c), product, cat, method, bug, s(d), handler];
};

test('sample file: 30 tickets read from the ticket sheet, not the summary sheets', async () => {
  const r = TG.readTickets(await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30.xlsx'))));
  assert.equal(r.sheet, '原始工单清单');
  assert.equal(r.tickets.length, 30);
  assert.deepEqual(r.problems, []);
  const s = TG.compute(r.tickets);
  assert.equal(s.total, 30);
  assert.equal(s.handlerN, 4);
  assert.equal(s.over, 5);
  assert.equal(Math.round(s.slaRate * 10) / 10, 83.3);
  assert.equal(s.cats[0].name, '性能卡顿');
});

test('embedded sample.js matches the xlsx', async () => {
  global.TG_SAMPLE = undefined;
  require('../dashboard/sample.js');
  const a = TG.readTickets(global.TG_SAMPLE.sheets).tickets;
  const b = TG.readTickets(await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30.xlsx')))).tickets;
  assert.deepEqual(a.map((t) => [t.id, t.hours]), b.map((t) => [t.id, t.hours]));
});

test('Excel serial dates become local times', () => {
  const d = TG.parseDate('46235.5');
  assert.equal(TG.ymd(d), '2026-08-01');
  assert.equal(d.getHours(), 12);
  assert.equal(TG.parseDate('2026/8/5 9:30').getMinutes(), 30);
  assert.equal(TG.parseDate('2026年8月5日').getDate(), 5);
  assert.equal(TG.parseDate('not a date'), null);
  assert.equal(TG.parseDate('12'), null);
});

test('everything follows the data: other categories give other cards', () => {
  const rows = [HEAD];
  for (let i = 0; i < 20; i++) rows.push(row('T' + i, `2026-11-${String(1 + i).padStart(2, "0")}T09:00`, i % 4 === 0 ? 50 : 3, i % 2 ? '存储故障' : '权限申请', i % 4 === 0 ? '转研发' : '重启服务', ['甲', '乙'][i % 2]));
  const s = TG.compute(TG.readTickets(sheet(rows)).tickets);
  assert.equal(s.total, 20);
  assert.equal(s.over, 5);
  const text = JSON.stringify([TG.insights(s), TG.priorities(s), TG.goals(s), TG.suggestions(s)]);
  assert.match(text, /存储故障|权限申请/);
  assert.doesNotMatch(text, /性能卡顿|登录认证|ECS|VDI/);
  assert.equal(TG.priorities(s)[0].level, 'P0');
});

test('missing and bad dates are reported, not counted', () => {
  const rows = [HEAD, row('A', '2026-11-01T09:00', 2, 'x', 'y', 'h'), ['B', '', 'P', 'x', 'y', '', '', 'h'], ['C', '2026-11-02 09:00', 'P', 'x', 'y', '', '', 'h'], ['D', '2026-11-03 09:00', 'P', 'x', 'y', '', '2026-11-02 09:00', 'h']];
  const r = TG.readTickets(sheet(rows));
  assert.equal(r.tickets.length, 3);
  assert.equal(r.problems.length, 3);
  const s = TG.compute(r.tickets);
  assert.equal(s.timedN, 1);
});

test('a sheet without ticket headers is refused with a clear message', () => {
  const r = TG.readTickets(sheet([['姓名', '年龄'], ['a', '1']]));
  assert.equal(r.tickets.length, 0);
  assert.match(r.problems[0], /没找到工单表/);
});

test('filters and month-on-month', () => {
  const rows = [HEAD];
  for (let i = 0; i < 10; i++) rows.push(row('O' + i, `2026-10-${10 + i}T09:00`, 2, 'a', 'm', 'x', i % 2 ? 'P1' : 'P2'));
  for (let i = 0; i < 15; i++) rows.push(row('N' + i, `2026-11-${10 + i}T09:00`, 2, 'a', 'm', 'x', 'P1'));
  const t = TG.readTickets(sheet(rows)).tickets;
  const nov = TG.filter(t, { month: '2026-11' });
  assert.equal(nov.length, 15);
  assert.equal(TG.filter(t, { product: 'P2' }).length, 5);
  const s = TG.compute(nov, { all: t });
  assert.equal(Math.round(s.mom.change), 50);
  assert.equal(TG.compute(t.slice(0, 3)).mom, null);
});

test('SLA threshold changes the timeout count', () => {
  const rows = [HEAD, row('A', '2026-11-01T09:00', 10, 'x', 'y', 'h'), row('B', '2026-11-01T09:00', 30, 'x', 'y', 'h')];
  const t = TG.readTickets(sheet(rows)).tickets;
  assert.equal(TG.compute(t, { sla: 8 }).over, 2);
  assert.equal(TG.compute(t, { sla: 24 }).over, 1);
  assert.equal(TG.compute(t, { sla: 48 }).over, 0);
});

test('empty data does not crash', () => {
  const s = TG.compute([]);
  assert.equal(s.total, 0);
  assert.deepEqual(TG.priorities(s), []);
  assert.deepEqual(TG.suggestions(s), []);
});

test('exported summary workbook can be read back', async () => {
  const r = TG.readTickets(await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30.xlsx'))));
  const s = TG.compute(r.tickets);
  const back = await X.readXlsx(X.writeXlsx(TG.exportSheets(s, r.tickets)));
  assert.deepEqual(back.map((b) => b.name), ['总览', '问题分类', '处理办法', '改进建议', '超时工单']);
  assert.equal(back[4].rows.length, 1 + s.over);
});

test('page has no interview notes or private paths', () => {
  const html = fs.readFileSync(path.join(root, 'dashboard/index.html'), 'utf8');
  assert.doesNotMatch(html, /面试|逐字稿|\/output\/|cdn\.|alert\(/);
});

test('English: same sample in English gives the same numbers, English text and sheet names', async () => {
  global.TG_SAMPLE_EN = undefined;
  delete require.cache[require.resolve('../dashboard/sample.js')];
  require('../dashboard/sample.js');
  TG.setLang('en');
  try {
    const r = TG.readTickets(global.TG_SAMPLE_EN.sheets);
    assert.equal(r.tickets.length, 30);
    const s = TG.compute(r.tickets);
    assert.equal(s.over, 5);
    assert.equal(Math.round(s.slaRate * 10) / 10, 83.3);
    assert.equal(s.cats[0].name, 'Slow performance');
    const zh = TG.compute(TG.readTickets(global.TG_SAMPLE.sheets).tickets);
    assert.equal(s.bugN, zh.bugN);
    assert.equal(s.selfN, zh.selfN);
    const text = JSON.stringify([TG.insights(s), TG.priorities(s), TG.goals(s), TG.suggestions(s)]);
    assert.doesNotMatch(text, /[一-鿿]/);
    assert.deepEqual(TG.exportSheets(s, r.tickets).map((x) => x.name), ['Overview', 'Categories', 'Resolutions', 'Actions', 'Over SLA']);
    const back = TG.readTickets(await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30_en.xlsx'))));
    assert.equal(back.tickets.length, 30);
    assert.match(TG.readTickets(sheet([['a', 'b']])).problems[0], /No ticket sheet/);
  } finally { TG.setLang('zh'); }
});

test('page: every data-en element has text, and the language button exists', () => {
  const html = fs.readFileSync(path.join(root, 'dashboard/index.html'), 'utf8');
  assert.match(html, /id="langBtn"/);
  for (const m of html.matchAll(/data-en="([^"]*)"/g)) assert.ok(m[1].trim() && !/[一-鿿]/.test(m[1]), 'bad data-en: ' + m[1]);
});

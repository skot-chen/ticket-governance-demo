// Rebuild dashboard/sample.js from data/sample_30.xlsx, plus the English copies:
// TG_SAMPLE_EN (same 30 tickets, English headers and values), data/sample_30_en.xlsx and template/ticket_template_en.xlsx.
// Run: npm run sample
const X = require('../dashboard/xlsx-lite.js');
const fs = require('fs');
const path = require('path');

const HEAD_EN = ['Ticket ID', 'Reported by', 'Created', 'Description', 'Product', 'Category', 'Resolution', 'Internal ID / Bug ID', 'Resolved', 'Closed', 'Assignee', 'Hours', 'Over SLA (24h)'];
const EN = {
  '张三-市场部': 'Zhang - Marketing', '李四-财务部': 'Li - Finance', '钱七-客服部': 'Qian - Support', '王五-研发部': 'Wang - R&D', '赵六-运营部': 'Zhao - Operations',
  '桌面操作延迟高，打开应用缓慢': 'Desktop lags, apps open slowly', '重启后桌面文件丢失': 'Desktop files lost after restart',
  'VPN 间歇性断开，重连后短暂恢复': 'VPN drops now and then, works briefly after reconnect', '策略模板下发失败，权限异常': 'Policy template push failed, wrong permissions',
  '账单与实际使用量不符': 'Bill does not match actual usage', '客户端提示认证失败，无法登录桌面': 'Client says authentication failed, cannot log in to desktop',
  '云主机ECS': 'ECS server', '云桌面VDI': 'VDI desktop', '云存储OSS': 'OSS storage', '网络VPN': 'VPN', '数据库RDS': 'RDS database',
  '性能卡顿': 'Slow performance', '数据丢失': 'Data loss', '网络中断': 'Network outage', '配置错误': 'Misconfiguration', '计费账单': 'Billing', '登录认证': 'Login / auth',
  '转研发处理': 'Escalate to dev', '重置密码': 'Reset password', '重启服务': 'Restart service', '修复Bug': 'Bug fix', '扩容资源': 'Scale up resources', '提供workaround': 'Workaround',
  '陈工': 'Chen', '吴工': 'Wu', '刘工': 'Liu', '周工': 'Zhou', '否': 'No', '是': 'Yes',
};

(async () => {
  const root = path.join(__dirname, '..');
  const sh = await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30.xlsx')));
  const t = sh[0];
  const missing = new Set();
  const enRows = [HEAD_EN, ...t.rows.slice(1).map((r) => r.map((c) => {
    if (!/[一-鿿]/.test(c)) return c;
    if (!EN[c]) missing.add(c);
    return EN[c] || c;
  }))];
  if (missing.size) throw new Error('No English for: ' + [...missing].join(', '));
  const en = { name: 'Tickets', rows: enRows };
  fs.writeFileSync(path.join(root, 'dashboard/sample.js'),
    `// 30 made-up tickets from data/sample_30.xlsx (sheet "${t.name}"), embedded so the page works offline and from file://.\n// TG_SAMPLE_EN is the same data in English. Regenerate: npm run sample\n`
    + `globalThis.TG_SAMPLE = ${JSON.stringify({ name: 'sample_30.xlsx', sheets: [t] })};\n`
    + `globalThis.TG_SAMPLE_EN = ${JSON.stringify({ name: 'sample_30_en.xlsx', sheets: [en] })};\n`);
  fs.writeFileSync(path.join(root, 'data/sample_30_en.xlsx'), X.writeXlsx([en]));
  fs.writeFileSync(path.join(root, 'template/ticket_template_en.xlsx'), X.writeXlsx([{ name: 'Tickets', rows: [HEAD_EN.slice(0, 11), ...enRows.slice(1, 4).map((r) => r.slice(0, 11))] }]));
  console.log('dashboard/sample.js, data/sample_30_en.xlsx, template/ticket_template_en.xlsx written');
})();

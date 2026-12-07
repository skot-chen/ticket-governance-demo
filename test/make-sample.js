// Rebuild dashboard/sample.js from data/sample_30.xlsx.
const X = require('../dashboard/xlsx-lite.js');
const fs = require('fs');
const path = require('path');
(async () => {
  const root = path.join(__dirname, '..');
  const sh = await X.readXlsx(fs.readFileSync(path.join(root, 'data/sample_30.xlsx')));
  const t = sh[0];
  fs.writeFileSync(path.join(root, 'dashboard/sample.js'),
    `// 30 made-up tickets from data/sample_30.xlsx (sheet "${t.name}"), embedded so the page works offline and from file://.\n// Regenerate: node test/make-sample.js\nglobalThis.TG_SAMPLE = ${JSON.stringify({ name: 'sample_30.xlsx', sheets: [t] })};\n`);
  console.log('dashboard/sample.js written');
})();

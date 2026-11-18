const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const checks = [
  ['one workstation wrapper', (html.match(/class="soc-workstation"/g) || []).length === 1],
  ['one SOC shell', (html.match(/class="soc-shell"/g) || []).length === 1],
  ['scenario engine is nested in the console tab', /id="console-scenario"[\s\S]{0,180}id="attack-engine"/.test(html)],
  ['scenario tab exists', /data-console="scenario"/.test(html)],
  ['no standalone attack-engine section', !/<section[^>]+id="attack-engine"/.test(html)],
  ['workbench heading is not a second dashboard', !/<h2>Investigation workbench<\/h2>/.test(html)]
];
for (const [name, ok] of checks) {
  if (!ok) { console.error('FAIL:', name); process.exitCode = 1; }
  else console.log('PASS:', name);
}

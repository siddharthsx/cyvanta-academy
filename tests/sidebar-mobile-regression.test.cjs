const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const css = html.match(/<style id="cyvanta-sidebar-mobile-regression-fix">([\s\S]*?)<\/style>/)?.[1] || '';
const checks = [
  ['mobile breakpoint overrides collapsed main-area margin', /@media\s*\(max-width:\s*820px\)[\s\S]*?\.app-shell\.lesson-dashboard-collapsed\s*>\s*\.main-area[\s\S]*?margin-left:\s*0\s*!important/.test(css)],
  ['mobile sidebar is off-canvas regardless of collapsed preference', /\.app-shell\.lesson-dashboard-collapsed\s*>\s*\.sidebar[\s\S]*?transform:\s*translateX\(-100%\)\s*!important/.test(css)],
  ['mobile open sidebar remains available', /\.app-shell\s*>\s*\.sidebar\.open[\s\S]*?transform:\s*translateX\(0\)\s*!important/.test(css)],
  ['main content fills viewport width', /\.app-shell\.lesson-dashboard-collapsed\s*>\s*\.main-area[\s\S]*?width:\s*100%\s*!important/.test(css)],
  ['module cards wrap on narrow screens', /#page-learning\s+\.module-card[\s\S]*?flex-wrap:\s*wrap/.test(css)]
];
for (const [name, ok] of checks) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + name);
  if (!ok) process.exitCode = 1;
}

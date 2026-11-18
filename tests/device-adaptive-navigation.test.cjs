const fs=require('fs');const h=fs.readFileSync('index.html','utf8');
const css=h.match(/<style id="cyvanta-desktop-mobile-experience-separation">([\s\S]*?)<\/style>/)?.[1]||'';
const js=h.match(/\(function\(\)\{\s*const sidebar=document\.getElementById\('sidebar'\);[\s\S]*?\}\)\(\);/)?.[0]||'';
const checks=[
 ['mobile drawer width is bounded by viewport',/width:min\(320px,86vw\)!important/.test(css)],
 ['mobile drawer ignores collapsed rail transform',/lesson-dashboard-collapsed>\.sidebar\.open[\s\S]*?transform:translateX\(0\)!important/.test(css)],
 ['mobile navigation labels are restored',/lesson-dashboard-collapsed \.sidebar \.nav-item[\s\S]*?font-size:13px!important/.test(css)],
 ['mobile backdrop exists and is wired',/id="mobile-nav-backdrop"/.test(h)&&/backdrop\.addEventListener\('click'/.test(js)],
 ['Escape closes drawer',/e\.key==='Escape'/.test(js)],
 ['navigation selection closes drawer',/item\.addEventListener\('click'/.test(js)],
 ['desktop rail remains breakpoint-separated',/@media\(min-width:821px\)/.test(css)]
];
for(const [n,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+n);if(!ok)process.exitCode=1}

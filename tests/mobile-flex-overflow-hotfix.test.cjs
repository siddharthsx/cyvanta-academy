const fs=require('fs');
const h=fs.readFileSync('index.html','utf8');
const css=h.match(/<style id="cyvanta-mobile-flex-overflow-hotfix">([\s\S]*?)<\/style>/)?.[1]||'';
const checks=[
 ['mobile module cards forced into a single row',/#page-learning \.module-list>\.module-card,[\s\S]*?flex-wrap:nowrap!important/.test(css)],
 ['module text gets flexible remaining width',/#page-learning \.module-list>\.module-card>\.module-meta,[\s\S]*?flex:1 1 0%!important/.test(css)],
 ['module text no longer breaks at every character',/overflow-wrap:normal!important[\s\S]*?word-break:normal!important/.test(css)],
 ['legacy module-side full-width padding is neutralised',/\.module-side\{[\s\S]*?padding-left:0!important/.test(css)],
 ['lesson rows also retain horizontal layout',/#page-learning \.lesson-body>\.lesson-item\{[\s\S]*?flex-wrap:nowrap!important/.test(css)],
 ['hotfix only applies to phone breakpoint',/@media\(max-width:600px\)/.test(css)]
];
for(const [name,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+name);if(!ok)process.exitCode=1}

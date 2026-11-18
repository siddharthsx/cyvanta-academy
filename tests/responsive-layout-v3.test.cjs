const fs=require('fs');
const h=fs.readFileSync('index.html','utf8');
const css=h.match(/<style id="cyvanta-responsive-design-system-v3">([\s\S]*?)<\/style>/)?.[1]||'';
const checks=[
 ['responsive design system is present',css.length>5000],
 ['desktop learning layout uses aligned module and purchase columns',/#page-learning \.learning-layout\{[\s\S]*?grid-template-columns:minmax\(0,1fr\) minmax\(285px,340px\)/.test(css)],
 ['desktop module cards remain single-row',/#page-learning \.module-list>\.module-card\{[\s\S]*?flex-flow:row nowrap/.test(css)],
 ['phone module cards remain single-row',/@media\(max-width:600px\)[\s\S]*?#page-learning \.module-list>\.module-card\{[\s\S]*?flex-flow:row nowrap/.test(css)],
 ['lesson rows have a stable class in rendered markup',/class="module-card unlocked lesson-item"[^>]*data-lesson-index/.test(h)],
 ['lesson rows keep the arrow from wrapping',/#page-learning \.lesson-body>\.lesson-item\{[\s\S]*?flex-flow:row nowrap/.test(css)],
 ['lesson panel uses available width',/#page-learning \.lesson-body\{[\s\S]*?max-width:none/.test(css)],
 ['mobile module list precedes pricing card',/@media\(max-width:600px\)[\s\S]*?#page-learning \.module-list\{order:0[\s\S]*?#page-learning \.premium-card\{position:static;order:1/.test(css)],
 ['tablet uses adaptive two-column module list',/@media\(max-width:820px\)[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(css)],
 ['reduced-motion preference is respected',/@media\(prefers-reduced-motion:reduce\)/.test(css)],
 ['visible keyboard focus is provided',/:focus-visible[\s\S]*?outline:2px solid/.test(css)]
];
for(const [n,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+n);if(!ok)process.exitCode=1}

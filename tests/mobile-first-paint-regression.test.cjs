const fs=require('fs');
const h=fs.readFileSync('index.html','utf8');
const headEnd=h.toLowerCase().indexOf('</head>');
const htmlEnd=h.toLowerCase().lastIndexOf('</html>');
const bodyEnd=h.toLowerCase().lastIndexOf('</body>');
const head=h.slice(0,headEnd);
const suffix=h.slice(htmlEnd+7).trim();
const guard=head.match(/<style id="cyvanta-mobile-first-paint-guard">([\s\S]*?)<\/style>/)?.[1]||'';
const checks=[
 ['all appended layout styles are loaded before the head closes',head.includes('cyvanta-responsive-design-system-v3')&&head.includes('cyvanta-mobile-flex-overflow-hotfix')],
 ['no stylesheet is left after the closing html element',suffix.length===0],
 ['mobile first-paint guard is in the document head',head.includes('cyvanta-mobile-first-paint-guard')],
 ['mobile main area has zero initial offset',/margin:0!important;padding:0!important;left:auto!important;right:auto!important;/.test(guard)],
 ['mobile main area transition cannot animate from desktop offset',/transition:none!important/.test(guard)],
 ['mobile shell width is bounded to viewport',/width:100%!important;max-width:100%!important;min-width:0!important/.test(guard)],
 ['viewport meta remains configured',/<meta name="viewport" content="width=device-width, initial-scale=1\.0"/i.test(head)]
];
for(const [n,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+n);if(!ok)process.exitCode=1}

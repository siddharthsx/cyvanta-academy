const fs=require('fs');const h=fs.readFileSync('index.html','utf8');
const checks=[
 ['Incident Lab is no longer a visible tab',!/data-console="scenario">[^<]*Incident Lab/.test(h)],
 ['student-facing tab is SOAR and Assessment',/data-console="scenario">[^<]*SOAR & Assessment/.test(h)],
 ['scenario difficulty is controlled from SOC monitoring toolbar',/lab-difficulty-control[\s\S]{0,180}id="scenario-level"/.test(h)],
 ['Generate new alert creates a scenario-backed queue record',/generateProceduralInvestigation\(\);[\s\S]{0,900}scenarioId:sc\.id/.test(h)],
 ['queue selection pivots to the linked scenario',/if\(alert&&Array\.isArray\(attackScenarios\)\)[\s\S]{0,800}activeScenario=index/.test(h)],
 ['monitoring panel hands off to investigation tools',/id="open-investigation-tools"/.test(h)],
 ['separate duplicate triage submit controls removed',!/id="submit-investigation"/.test(h)&&!/id="contain-alert"/.test(h)],
 ['network investigation console is present',/data-console="network"/.test(h)&&/id="console-network"/.test(h)],
 ['real console pivots reveal corresponding evidence',/sourceMap=\{siem:'SIEM',edr:'EDR',windows:'Windows',network:'Network'\}/.test(h)],
 ['SOAR response playbook is visible',/id="scenario-playbook-steps"/.test(h)&&/id="scenario-run-playbook"/.test(h)],
 ['assessment requires simulated playbook execution',/cyvantaPlaybookRunFor!==s\.id/.test(h)],
 ['playbook is explicitly a dry-run training simulation',/DRY RUN/.test(h)&&/not a live SOAR integration/.test(h)]
];
for(const [name,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+name);if(!ok)process.exitCode=1}

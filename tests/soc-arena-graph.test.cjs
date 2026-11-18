const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
const engine=require('../soc-arena-engine.js');
const block=html.match(/const cyvantaExpandedBlueprints = (\[.*?\]);\s*attackScenarios\.push\(\.\.\.cyvantaExpandedBlueprints\);/s);
assert.ok(block,'Expanded authored blueprint catalogue must exist in the app source');
const expanded=vm.runInNewContext(block[1]);
// Recover the eight original templates from the inline script's scenario array declaration.
const originals=html.match(/const attackScenarios = (\[.*?\n\]);\s*const scenarioSources/s);
assert.ok(originals,'Original incident blueprint catalogue must exist');
const base=vm.runInNewContext(originals[1]).concat(expanded);
assert.ok(base.length>=23,`Expected at least 23 authored blueprints; got ${base.length}`);
for(const level of ['BEGINNER','INTERMEDIATE','ADVANCED']){
 const a=engine.create(base,level,'replay-seed-001',[]),b=engine.create(base,level,'replay-seed-001',[]);
 assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),'same seed must replay identically');
 assert.equal(engine.validate(a).length,0);
 assert.ok(a.stages.length>=2);
 assert.ok(a.events.some(e=>e.source==='SIEM')&&a.events.some(e=>e.source==='EDR')&&a.events.some(e=>e.source==='Windows')&&a.events.some(e=>e.source==='Network'));
 assert.equal(new Set(a.events.map(e=>e.eventId)).size,a.events.length,'event IDs must be unique');
 assert.ok(a.events.every(e=>e.incidentId===a.incidentId&&e.correlationId===a.incidentId));
 assert.ok(a.objectives.every(o=>a.stages.some(s=>s.stageId===o.stageId)));
 if(level==='BEGINNER')assert.equal(a.events.filter(e=>e.benign).length,0);
 if(level==='INTERMEDIATE')assert.equal(a.events.filter(e=>e.benign).length,4);
 if(level==='ADVANCED')assert.equal(a.events.filter(e=>e.benign).length,10);
}
const corrupt=engine.create(base,'ADVANCED','bad-case',[]);corrupt.events[0].incidentId='wrong';assert.ok(engine.validate(corrupt).some(x=>x.includes('incident ID mismatch')));
const integration=fs.readFileSync(require('node:path').join(__dirname,'..','soc-arena-integration.js'),'utf8');
assert.match(integration,/generateComposedIncident/);assert.match(integration,/cyvanta_soc_arena_attempts/);
console.log(`PASS: ${base.length} authored blueprints; deterministic multi-stage composition; cross-console correlation; unique event IDs; L1/L2/L3 noise rules; graph integrity checks; cloud attempt persistence wiring.`);

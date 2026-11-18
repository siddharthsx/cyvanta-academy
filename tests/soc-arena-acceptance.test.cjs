'use strict';
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/const cyvantaExpandedBlueprints = (\[.*?\]);\s*attackScenarios\.push/s);
if (!match) throw new Error('Expanded attack blueprint catalogue missing');
const families = JSON.parse(match[1]);
const requiredSources = ['SIEM','EDR','Windows','Network'];
const ids = new Set();
for (const family of families) {
  if (ids.has(family.id)) throw new Error(`Duplicate family id: ${family.id}`);
  ids.add(family.id);
  if (!['BEGINNER','INTERMEDIATE','ADVANCED'].includes(family.difficulty)) throw new Error(`Invalid difficulty: ${family.id}`);
  if (!family.events || family.events.length < 5) throw new Error(`Insufficient telemetry: ${family.id}`);
  const sources = new Set(family.events.map(e => e.source));
  for (const source of requiredSources) if (!sources.has(source)) throw new Error(`${family.id} missing ${source} telemetry`);
  if (!family.objectives || family.objectives.length !== 5) throw new Error(`Expected five grading objectives: ${family.id}`);
  if (family.events.some(e => !e.detail || !e.title)) throw new Error(`Incomplete event: ${family.id}`);
}
for (const token of ['function makeProceduralScenario(template,level,seedOverride)', 'window.cyvantaReplayScenario', 'function generateProceduralInvestigation()', 'cyvanta-scenario-attempts:']) {
  if (!html.includes(token)) throw new Error(`Missing engine capability: ${token}`);
}
if (!html.includes('generatedIndexes.length>100')) throw new Error('Generated-case selector retention guard missing');
console.log(`PASS: ${families.length} expanded attack families, all four telemetry sources, five objectives per family, difficulty metadata and seeded replay hooks.`);

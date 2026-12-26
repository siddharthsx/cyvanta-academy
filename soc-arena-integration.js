/* Integration layer loaded after the academy's existing inline application scripts. */
(function(){
 'use strict';
 const engine=window.CyvantaAttackGraph;
 if(!engine)throw new Error('SOC Arena graph engine failed to load.');
 const $=id=>document.getElementById(id);
 const choose=a=>a[Math.floor(Math.random()*a.length)];
 function generateComposedIncident(){
  const level=$('scenario-level')?.value||'INTERMEDIATE';
  const base=attackScenarios.filter(s=>!s.generated&&!s.catalogOnly);
  const seed=`CYV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
  const graph=engine.create(base,level,seed,proceduralNoise);
  const first=base.find(t=>t.id===graph.stages[0].templateId);
  const sc={
   id:graph.incidentId,templateId:graph.templateId,templateIds:[graph.templateId],
   title:graph.title,
   difficulty:level,generated:true,seed:graph.seed,host:[...new Set(graph.stages.map(s=>s.host))].join(' → '),user:graph.stages[0].user,sourceIp:graph.events.find(e=>!e.benign)?.sourceIp,
   expected:graph.expected,response:graph.response,brief:`Investigate ${graph.title} as one coherent incident. MITRE ATT&CK: ${graph.mitre.mapping.map(x=>`${x.tactic} · ${x.techniqueId} ${x.technique}`).join(' | ')}. Validate the technique evidence across telemetry, distinguish malicious activity from background noise and choose a proportionate response. Detection analytic ${graph.mitre.ruleId}: ${graph.mitre.detectionRule}.`,  
   events:graph.events.map(e=>({...e,detail:`${e.detail}${e.benign?' [BACKGROUND / BASELINE]':''}`})),
   objectives:graph.objectives.map(o=>({...o,label:`${o.label} (${o.stageId})`})),
   explain:`ATT&CK mapping: ${graph.mitre.mapping.map(x=>`${x.tactic} — ${x.techniqueId} ${x.technique}`).join('; ')}. Detection logic: ${graph.mitre.detectionRule}. Recommended playbook: ${graph.mitre.playbook}. ${base.find(t=>t.id===graph.templateId)?.explain||''} All telemetry is fictional training data.`, 
   attackGraph:graph,mitre:graph.mitre
  };
  const errors=engine.validate(graph);if(errors.length)throw new Error(errors.join('; '));
  attackScenarios.push(sc);activeScenario=attackScenarios.length-1;
  const generatedIndexes=attackScenarios.map((x,i)=>x.generated?i:-1).filter(i=>i>=0);
  while(generatedIndexes.length>100){const idx=generatedIndexes.shift();attackScenarios.splice(idx,1);if(activeScenario>idx)activeScenario--;}
  activeScenario=attackScenarios.length-1;
  refreshScenarioPicker(activeScenario);scenarioPicker.value=String(activeScenario);renderScenario();
  $('scenario-level-help').textContent=`${graph.mitre.mapping.length} ATT&CK techniques · ${graph.mitre.mapping.map(x=>x.tactic).join(' → ')} · ${level} · ${graph.events.length} events`;
  window.dispatchEvent(new CustomEvent('cyvanta:soc-incident-generated',{detail:{incidentId:graph.incidentId,stages:graph.stages.length,events:graph.events.length,validation:'passed'}}));
  toast('ATT&CK-mapped incident generated.');
 }
 // Use the attack-graph composer for every new case. Existing hand-authored cases remain selectable.
 window.generateProceduralInvestigation=generateComposedIncident;
 $('scenario-new')?.addEventListener('click',e=>{e.stopImmediatePropagation();try{generateComposedIncident()}catch(err){console.error(err);toast('Incident generation failed validation. Please retry.')}},{capture:true});
 // Persist the submitted attempt to the signed-in learner's own Supabase row. Client score is explicitly untrusted.
 $('scenario-submit')?.addEventListener('click',async()=>{
  await new Promise(resolve=>setTimeout(resolve,0));
  const r=scenarioAttempt,s=attackScenarios[activeScenario];
  if(!r||!s||!cyvantaSupabase||!cyvantaUser?.id)return;
  const payload={user_id:cyvantaUser.id,incident_id:r.scenarioId,template_ids:s.templateIds||[r.templateId],seed:r.seed,difficulty:r.difficulty||'INTERMEDIATE',analyst_classification:r.classification,analyst_response:r.response,analyst_notes:r.notes,selected_evidence:r.selectedEvidence||[],inspected_consoles:r.consolesInspected||[],client_score:r.score,submitted_at:r.submittedAt};
  try{const {error}=await cyvantaSupabase.from('cyvanta_soc_arena_attempts').upsert(payload,{onConflict:'user_id,incident_id'});if(error)throw error;const rows=await scenarioStore();const local=rows.findIndex(x=>x.scenarioId===r.scenarioId);if(local>=0){rows[local].cloudSynced=true;saveScenarioStore(rows);}toast('Investigation synced to your learner account.');}
  catch(err){console.warn('SOC Arena cloud sync failed:',err.message);toast('Saved in this browser; cloud sync failed. Apply the SOC Arena migration and retry.');}
 });
 // Hydrate prior cloud attempts into local history on authenticated sessions.
 async function hydrate(){if(!cyvantaSupabase||!cyvantaUser?.id)return;try{const {data,error}=await cyvantaSupabase.from('cyvanta_soc_arena_attempts').select('incident_id,template_ids,seed,difficulty,analyst_classification,analyst_response,analyst_notes,selected_evidence,inspected_consoles,client_score,submitted_at').order('submitted_at',{ascending:false}).limit(200);if(error)throw error;const rows=scenarioStore(),seen=new Set(rows.map(x=>x.scenarioId));for(const x of data||[])if(!seen.has(x.incident_id))rows.push({scenarioId:x.incident_id,templateId:(x.template_ids||[]).join('+'),seed:x.seed,difficulty:x.difficulty,classification:x.analyst_classification,response:x.analyst_response,notes:x.analyst_notes,selectedEvidence:x.selected_evidence,consolesInspected:x.inspected_consoles,score:x.client_score,submittedAt:x.submitted_at,cloudSynced:true});saveScenarioStore(rows);if(typeof renderWorkbench==='function')renderWorkbench();}catch(e){console.warn('SOC Arena history hydration:',e.message)}}
 const authReady=setInterval(()=>{if(cyvantaSupabase&&cyvantaUser?.id){clearInterval(authReady);hydrate()}},500);setTimeout(()=>clearInterval(authReady),15000);
 window.CyvantaSOCQA={validate:engine.validate,version:engine.version,validateActive(){const s=attackScenarios[activeScenario];return s?.attackGraph?engine.validate(s.attackGraph):['Selected case is a single authored blueprint, not a composed graph.']}};
})();

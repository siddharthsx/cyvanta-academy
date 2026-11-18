/* Cyvanta SOC Arena attack-graph engine v1.0.0
 * Deterministic, composable synthetic incident generation. No production telemetry is sent.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CyvantaAttackGraph=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const SOURCES=['SIEM','EDR','Windows','Network'];
 const hash=s=>{let h=2166136261;for(let i=0;i<String(s).length;i++){h^=String(s).charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
 const rngFor=seed=>{let a=hash(seed);return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}};
 const pick=(r,a)=>a[Math.floor(r()*a.length)];
 const pad=n=>String(n).padStart(2,'0');
 const validTemplate=t=>t&&Array.isArray(t.events)&&Array.isArray(t.objectives)&&t.events.length>=4&&SOURCES.every(s=>t.events.some(e=>e.source===s));
 function create(templates,level,seed,noiseTemplates){
  if(!Array.isArray(templates)||templates.length<2)throw new Error('At least two validated incident blueprints are required.');
  const random=rngFor(seed),valid=templates.filter(validTemplate);if(valid.length<2)throw new Error('At least two blueprints must cover SIEM, EDR, Windows and Network.');
  const count=level==='BEGINNER'?2:level==='INTERMEDIATE'?2+Math.floor(random()*2):3;
  const chosen=[];while(chosen.length<count){const t=pick(random,valid);if(!chosen.includes(t))chosen.push(t)}
  const incidentId='CYV-GRAPH-'+hash(seed).toString(16).toUpperCase();
  const identities=['analyst.training','svc.buildagent','j.singh','m.fernandez','cloud.ops'];
  const assets=['FIN-WS-014','ENG-LT-022','APP-SRV-03','FILE-SRV-08','IDP-NODE-02','DB-NODE-04'];
  const ips=['192.0.2.41','198.51.100.27','203.0.113.63','192.0.2.88'];
  const user=pick(random,identities),sourceIp=pick(random,ips),hostA=pick(random,assets),hostB=pick(random,assets.filter(x=>x!==hostA));
  const stages=chosen.map((t,i)=>({stageId:`STAGE-${i+1}`,templateId:t.id,title:t.title,host:i===0?hostA:hostB,user,dependsOn:i?`STAGE-${i}`:null,classification:t.expected||'True Positive'}));
  let events=[],objectives=[];let tick=0;
  chosen.forEach((t,stageIndex)=>{
   const stage=stages[stageIndex];
   t.events.forEach((e,j)=>{
    const total=tick*4+j*2+Math.floor(random()*2),hh=8+Math.floor(total/60),mm=total%60,ss=Math.floor(random()*60);
    events.push({...e,time:`${pad(hh)}:${pad(mm)}:${pad(ss)}`,eventId:`${incidentId}-E${pad(events.length+1)}`,scenarioId:incidentId,incidentId,stageId:stage.stageId,host:stage.host,user:stage.user,sourceIp,correlationId:incidentId,source:e.source,detail:`[${stage.stageId} · ${stage.host} · ${stage.user}] ${e.detail}`});
   });
   t.objectives.forEach((o,j)=>objectives.push({...o,id:`${stage.stageId}-${o.id||j}`,stageId:stage.stageId,weight:Math.floor(50/Math.max(1,chosen.length)/t.objectives.length)}));
   tick+=t.events.length+2;
  });
  // The same benign events are attached to the incident graph, but never to its answer key.
  const noiseCount=level==='BEGINNER'?0:level==='INTERMEDIATE'?4:10;
  const benign=(noiseTemplates&&noiseTemplates.length)?noiseTemplates:[{source:'Windows',title:'Approved software inventory',detail:'A signed inventory agent reads installed application metadata.'},{source:'Network',title:'Routine DNS resolution',detail:'The endpoint resolves an approved internal service.'},{source:'EDR',title:'Known administrative utility',detail:'A signed administration tool runs from its managed installation path.'},{source:'SIEM',title:'Expected authentication activity',detail:'A user completes a normal authentication from a managed device.'}];
  for(let i=0;i<noiseCount&&benign.length;i++){
   const n=pick(random,benign),total=tick*4+i*3;
   events.push({...n,time:`${pad(8+Math.floor(total/60))}:${pad(total%60)}:${pad(Math.floor(random()*60))}`,eventId:`${incidentId}-N${pad(i+1)}`,scenarioId:incidentId,incidentId,stageId:'BACKGROUND',host:pick(random,assets),user:pick(random,identities),sourceIp:pick(random,ips),correlationId:incidentId,benign:true});
  }
  events.sort((a,b)=>a.time.localeCompare(b.time));
  const malicious=chosen.some(t=>t.expected==='True Positive');
  const response=chosen.length>2?'Isolate affected systems and disable compromised account':(chosen[0].response||'Preserve evidence and escalate for review');
  const graph={incidentId,seed:String(seed),difficulty:level,stages,edges:stages.filter(s=>s.dependsOn).map(s=>({from:s.dependsOn,to:s.stageId,type:'temporal-correlation'})),events,objectives,expected:malicious?'True Positive':'False Positive',response,createdAt:new Date(hash(seed)*1000).toISOString()};
  const errors=validate(graph);if(errors.length)throw new Error('Generated incident failed validation: '+errors.join('; '));
  return graph;
 }
 function validate(g){const e=[];if(!g||!g.incidentId)e.push('missing incident ID');if(!g||!Array.isArray(g.stages)||g.stages.length<2)e.push('requires at least two stages');if(!g||!Array.isArray(g.events)||!g.events.length)e.push('missing events');if(!g||!Array.isArray(g.objectives)||!g.objectives.length)e.push('missing answer rubric');const ids=new Set((g?.stages||[]).map(s=>s.stageId));for(const s of g?.stages||[])if(s.dependsOn&&!ids.has(s.dependsOn))e.push(`unresolved dependency ${s.dependsOn}`);for(const x of g?.events||[]){if(x.incidentId!==g.incidentId)e.push('event incident ID mismatch');if(!SOURCES.includes(x.source))e.push('unsupported telemetry source');if(!x.eventId)e.push('event missing stable ID');if(!x.host||!x.user)e.push('event missing identity/asset context')}for(const o of g?.objectives||[])if(!ids.has(o.stageId))e.push('rubric references unknown stage');return [...new Set(e)];}
 return {version:'1.0.0',sources:SOURCES,create,validate,hash};
});

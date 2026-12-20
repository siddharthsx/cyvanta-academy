const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=p=>fs.readFileSync(new URL(p,'file://'+__filename),'utf8');
const code=read('../assets/cyvanta-purchase-measurement.js');
const storage=new Map();
function setup({origin='https://cyvanta-academy.pages.dev',consent, shared=new Map(), fail=false}={}){
  if(consent)shared.set('cyvanta.optional-ad-measurement.v1',consent);
  const scripts=[];
  const window={location:{origin},localStorage:{getItem:k=>shared.get(k)??null,setItem:(k,v)=>shared.set(k,v)},
    document:{createElement:()=>({}),head:{appendChild:el=>{if(fail)throw Error('blocked'); scripts.push(el);}}}};
  vm.runInNewContext(code,{window});
  return {window,scripts, record: x=>window.CyvantaPurchaseMeasurement.record(x)};
}
const pid='1600382801846784';
const event='cyvanta-purchase-d00ce001-41c4-4699-a0bc-eee0000cab01';
const verified={verified:true,access_activated:true,marketing_purchase:{pixel_id:pid,event_id:event,amount_paise:49900,currency:'INR'}};
test('no Meta request unless explicitly allowed and live receipt qualifies',()=>{
 for(const consent of [undefined,'no']){const a=setup({consent});assert.equal(a.record(verified),false);assert.deepEqual(a.scripts,[]);}
 const b=setup({consent:'yes'});for(const input of [null,{verified:true,access_activated:true},{...verified,verified:false},{...verified,access_activated:false},
  {...verified,marketing_purchase:{...verified.marketing_purchase,currency:'USD'}},
  {...verified,marketing_purchase:{...verified.marketing_purchase,amount_paise:0}}]){
   assert.equal(b.record(input),false);
 }
 assert.deepEqual(b.scripts,[]);
});
test('sends a single verified 499 INR Purchase with no customer or payment fields',()=>{
 const a=setup({consent:'yes',shared:storage}); assert.equal(a.record({...verified,email:'test@example.invalid',payment_id:'should-not-leave'}),true);
 const q=JSON.parse(JSON.stringify(a.window.fbq.queue));assert.deepEqual(q,[['set','autoConfig',false,pid],['init',pid],['trackSingle',pid,'Purchase',{value:499,currency:'INR'},{eventID:event}]]);
 assert.equal(a.scripts.length,1);assert.equal(a.record(verified),false);
 assert.equal(setup({shared:storage}).record(verified),false);
});
test('non-production origin and unavailable script are fail-safe',()=>{
 const a=setup({consent:'yes',origin:'https://preview.example.invalid'});assert.equal(a.record(verified),false);assert.deepEqual(a.scripts,[]);
 assert.doesNotThrow(()=>{assert.equal(setup({consent:'yes',fail:true}).record(verified),false);});
});
test('checkout and recovery only invoke the hook after server verification; server gates to enabled live checkout',()=>{
 const html=read('../index.html'), server=read('../supabase/functions/verify-payment/index.ts');
 assert.equal((html.match(/const verifiedPurchase=await invokeCyvantaFunction\('verify-payment',response\);window\.CyvantaPurchaseMeasurement\?\.record\(verifiedPurchase\)/g)||[]).length,2);
 assert.ok(server.indexOf('const marketingPurchase')>server.indexOf('if (finalizeError || !result?.success)'));
 assert.match(server,/marketingEnabled && keyId\.startsWith\("rzp_live_"\)/);
 assert.match(server,/payment\.status !== "captured"/);
 assert.match(server,/amount_paise: order\.amount_paise/);
});

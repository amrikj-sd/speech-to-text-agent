// Single-page UI. Speech is transcribed in the browser (Web Speech API, Chrome/Edge); the server only ever sees text.
export const WEB_PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Speech to record</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--bg:#f4f6fb;--card:#fff;--ink:#172033;--mute:#6b7488;--line:#e3e7f0;--brand:#4f46e5;--brand2:#7c3aed;
--ok:#15803d;--okbg:#e7f6ec;--inf:#a16207;--infbg:#fdf3d7;--mis:#b42318;--misbg:#fdeceb}
@media(prefers-color-scheme:dark){:root{--bg:#0e1320;--card:#171e30;--ink:#e8ecf6;--mute:#93a0ba;--line:#273049;--brand:#818cf8;--brand2:#a78bfa;
--ok:#4ade80;--okbg:#12301f;--inf:#fbbf24;--infbg:#33290d;--mis:#f87171;--misbg:#3a1614}}
*{box-sizing:border-box}
body{margin:0;height:100vh;display:flex;flex-direction:column;overflow:hidden;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:linear-gradient(120deg,var(--brand),var(--brand2));color:#fff;padding:12px 24px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:none}
header h1{margin:0;font-size:18px;font-weight:650}header p{margin:2px 0 0;opacity:.85;font-size:13.5px}
.logo{width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.18);display:grid;place-items:center;font-size:18px}
#mode{margin-left:auto;font-size:12px;padding:4px 11px;border-radius:99px;background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.35)}
main{flex:1;min-height:0;width:100%;max-width:1280px;margin:0 auto;padding:14px 18px;display:grid;grid-template-columns:minmax(300px,420px) 1fr;gap:18px}
main>.card{min-height:0;overflow:auto}
#inp{display:flex;flex-direction:column}
#inp>*{flex:none}#inp>textarea{flex:1 1 auto}
details#more{margin-top:8px}details#more summary{cursor:pointer;color:var(--mute);font-size:13px}
#res{display:flex;flex-direction:column;overflow:hidden}
#body{flex:1;min-height:0;display:flex;flex-direction:column}
#body>*{flex:none}
#pane{flex:1 1 auto!important;min-height:0;overflow-y:auto;padding-right:4px}
@media(max-width:860px){#inp>textarea{min-height:160px}body{height:auto;overflow:auto;display:block}main{display:block;padding:12px}main>.card{margin-bottom:14px;overflow:visible}#res{display:block}#body{display:block}#pane{overflow:visible}}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;box-shadow:0 1px 2px rgba(20,30,60,.05)}
.card h2{margin:0 0 12px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);font-weight:650}
.seg{display:flex;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:3px;gap:3px;margin-bottom:14px}
.seg button{flex:1;border:0;background:none;color:var(--mute);padding:7px 4px;border-radius:8px;font:inherit;font-size:13.5px;cursor:pointer}
.seg button.on{background:var(--card);color:var(--brand);font-weight:600;box-shadow:0 1px 3px rgba(20,30,60,.15)}
.lbl{font-size:12.5px;color:var(--mute);margin:12px 0 6px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:99px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer;transition:.15s}
.chip:hover{border-color:var(--brand);color:var(--brand)}
.chip.clinic:before{content:"\1FA7A  "}.chip.talk:before{content:"\1F4AC  "}.chip.cargo:before{content:"\1F69A  "}
textarea{width:100%;flex:1;min-height:110px;margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font:inherit;resize:vertical}
textarea:focus{outline:2px solid var(--brand);outline-offset:-1px}
.row{display:flex;gap:8px;margin-top:10px}.row .btn{padding:9px 12px}
.btn{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:9px 15px;border-radius:10px;font:inherit;cursor:pointer}
.btn:hover{border-color:var(--brand)}.btn:disabled{opacity:.5;cursor:default}
.btn.primary{background:linear-gradient(120deg,var(--brand),var(--brand2));color:#fff;border:0;font-weight:600;flex:1}
.btn.rec{background:#dc2626;color:#fff;border:0;animation:pulse 1.2s infinite}
@keyframes pulse{50%{opacity:.7}}
.note{font-size:12px;color:var(--mute);margin-top:8px}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.tile{border-radius:10px;padding:6px 14px;display:flex;align-items:baseline;gap:8px}.tile b{font-size:20px;line-height:1.2}.tile span{font-size:13px}
.t-ok{background:var(--okbg);color:var(--ok)}.t-inf{background:var(--infbg);color:var(--inf)}.t-mis{background:var(--misbg);color:var(--mis)}
.banner{margin:10px 0 0;padding:8px 14px;border-radius:10px;font-size:14px}
.banner.ok{background:var(--okbg);color:var(--ok)}.banner.bad{background:var(--misbg);color:var(--mis)}
.bar{height:7px;background:var(--line);border-radius:9px;overflow:hidden;margin-top:10px}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--brand),var(--brand2));transition:width .4s}
.grp{margin-top:18px}.grp h3{margin:0 0 6px;font-size:13px;color:var(--brand)}
.f{display:grid;grid-template-columns:185px 1fr auto;gap:4px 12px;padding:9px 0;border-top:1px solid var(--line);align-items:start}
.f .k{color:var(--mute);font-size:13.5px}.f .v{font-weight:550;word-break:break-word}
.f .ev{grid-column:2/4;font-size:12.5px;color:var(--mute);font-style:italic}
.f.missing .v{color:var(--mis);font-weight:400;font-style:italic}
.pill{font-size:11.5px;padding:2px 9px;border-radius:99px;white-space:nowrap;font-weight:600}
.p-extracted{background:var(--okbg);color:var(--ok)}.p-inferred{background:var(--infbg);color:var(--inf)}.p-missing{background:var(--misbg);color:var(--mis)}
.req{color:var(--mis);margin-left:2px}
.empty{text-align:center;color:var(--mute);padding:60px 10px}.empty .big{font-size:42px}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--mute);margin-top:14px}
details{margin-top:18px}summary{cursor:pointer;color:var(--mute);font-size:13px}
pre{background:var(--bg);border:1px solid var(--line);padding:12px;border-radius:10px;overflow:auto;font-size:12.5px}
.spin{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.5);border-top-color:#fff;border-radius:50%;animation:s .7s linear infinite;vertical-align:-2px;margin-right:6px}
@keyframes s{to{transform:rotate(360deg)}}
@media(max-width:520px){.f{grid-template-columns:1fr auto}.f .k{grid-column:1/3}.f .ev{grid-column:1/3}}
.tabs{display:flex;gap:4px;margin:10px 0 0;border-bottom:1px solid var(--line)}
.tabs button{border:0;background:none;color:var(--mute);padding:8px 14px;font:inherit;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}
.tabs button.on{color:var(--brand);border-bottom-color:var(--brand);font-weight:600}
.jbar{display:flex;gap:8px;align-items:center;margin:14px 0 8px;flex-wrap:wrap}
.jbar .seg{margin:0;flex:0 0 auto}.jbar .seg button{padding:5px 12px;white-space:nowrap}
.jbar .sp{flex:1}
.btn.sm{padding:6px 12px;font-size:13px}
pre.json{margin:0;line-height:1.5}
.jk{color:#7c3aed}.js{color:#15803d}.jn{color:#b45309}.jb{color:#2563eb}
@media(prefers-color-scheme:dark){.jk{color:#c4b5fd}.js{color:#86efac}.jn{color:#fcd34d}.jb{color:#93c5fd}}
textarea{white-space:pre-wrap}
.f[data-path]{cursor:pointer}.f[data-path]:hover .k{color:var(--brand)}
.st{font-style:normal;font-weight:600;font-size:12px}.st-extracted{color:var(--ok)}.st-inferred{color:var(--inf)}.st-missing{color:var(--mis)}
.loc{font-style:normal;font-size:11.5px;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:0 6px;margin-left:6px;white-space:nowrap}
.turn{margin-top:14px;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.turn .th{display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;background:var(--bg);padding:8px 12px;font-size:12.5px;color:var(--mute)}
.turn .tx{padding:12px;white-space:pre-wrap;line-height:1.75;font-size:14.5px}
mark.m{border-radius:4px;padding:1px 3px;cursor:pointer;color:inherit}
mark.m-extracted{background:var(--okbg);box-shadow:inset 0 -2px 0 var(--ok)}
mark.m-inferred{background:var(--infbg);box-shadow:inset 0 -2px 0 var(--inf)}
mark.flash{outline:3px solid var(--brand);animation:fl 1.4s}
@keyframes fl{50%{background:var(--brand);color:#fff}}
.tr{font-size:12.5px;color:var(--mute);margin-top:8px;font-variant-numeric:tabular-nums}
</style></head><body>
<header><div class="logo">&#127908;</div><div><h1>Speech to structured record</h1><p>Dictate or type. Every field is marked Extracted, Inferred or Missing.</p></div><span id="mode">connecting&hellip;</span></header>
<main>
<section class="card" id="inp">
  <h2>Input</h2>
  <div class="seg" id="seg"><button data-v="auto" class="on">Auto-detect</button><button data-v="consultation">Consultation</button><button data-v="shipment">Shipment</button></div>
  <button class="btn primary" id="load" style="width:100%;margin-bottom:4px">&#127922; Load sample</button>
  <div class="note" id="loaded" style="margin:4px 0 0">One click fills the box with ready-made data. Click again for the next one.</div>
  <details id="more"><summary>Choose a specific example</summary>
  <div class="lbl">Doctor dictation</div><div class="chips" id="exc"></div>
  <div class="lbl">Doctor&ndash;patient conversation</div><div class="chips" id="ext"></div>
  <div class="lbl">Cargo booking</div><div class="chips" id="exs"></div>
  </details>
  <textarea id="text" placeholder="Speak or type here. For example: Patient Ravi Kumar, ID P10234, 45 year old male, fever for three days, BP 130 over 85..."></textarea>
  <div class="row"><button class="btn" id="mic">&#127908; Dictate</button><button class="btn primary" id="send">Extract</button><button class="btn" id="reset">New record</button></div>
  <div class="note" id="micnote">Keep adding speech to the same record to fill missing fields or correct values.</div>
</section>
<section class="card" id="res"><h2>Result</h2><div id="body"><div class="empty"><div class="big">&#128221;</div>Pick an example or dictate something,<br>then press Extract.</div></div></section>
</main>
<script>
const EXAMPLES=[{"label": "Dictation: complete note", "text": "Patient Anita Sharma, ID P 20456, 32 year old female, complains of headache for two weeks. BP 120 over 80. History of migraine. Mother is hypertensive. Started sumatriptan 50 mg once daily. Ordered MRI brain. Diagnosis tension headache. Follow up on 2026-12-28."}, {"label": "Dictation: missing patient ID", "text": "Patient Suresh Patel, 58 year old male, came with chest pain since two days. BP 150 over 95. Started aspirin 75 mg once daily."}, {"label": "Dictation: inferences + stop drug", "text": "Patient Meena Iyer, ID MI 7788, aged 67, she is a diabetic. Came with cough for one week. Continue metformin 500 mg twice daily. Stop ibuprofen. Get done chest x-ray and sputum culture. Review in two weeks."}, {"label": "Dictation: child, family history", "text": "Patient Rahul Verma, ID RV 3321, 8 year old male, complains of sore throat for three days. Father has asthma. Prescribed amoxicillin 250 mg thrice daily. Advised throat swab. Diagnosis tonsillitis. Come back next Friday."}, {"label": "Talk: fever and cough", "text": "Doctor: Good morning, what brings you in today?\nPatient: Good morning doctor. I'm Rajesh Nair, my patient ID is RN 4410. I'm 52 years old, male. I've had a fever and a bad cough for the last four days.\nDoctor: Any other health problems?\nPatient: I have diabetes and high blood pressure. My father also had diabetes.\nDoctor: Okay, let me check your blood pressure. It's 142 over 90. I'm going to start you on azithromycin 500 mg once daily and paracetamol 650 mg three times a day. Continue your metformin 500 mg twice daily. I'd like you to get a chest x-ray and a CBC done. I think this is a lower respiratory tract infection. Come back in one week."}, {"label": "Talk: headache", "text": "Doctor: Hello, please tell me your name and what the problem is.\nPatient: I'm Sunita Deshmukh, ID SD 3092, I'm 34, female. I've been getting severe headaches for about two weeks, mostly in the evenings.\nDoctor: Any past illness? Any family history?\nPatient: I had migraine in college. My mother also has migraine.\nDoctor: Your BP is 118 over 76, that's normal. I'll start sumatriptan 50 mg once daily when the headache begins. Please get an MRI brain done. This looks like a migraine. Let's follow up on 2027-01-12."}, {"label": "Talk: chest heaviness, no ID", "text": "Doctor: What seems to be the trouble?\nPatient: Doctor, I'm Imran Qureshi, 67 years old. My chest has felt heavy since yesterday morning.\nDoctor: Do you take any medicines?\nPatient: Yes, amlodipine 5 mg every morning and aspirin 75 mg once a day.\nDoctor: Alright. Your pressure is 158 over 96. Continue the amlodipine. Stop the aspirin for now. I'm ordering an ECG and a troponin test. Please come back tomorrow."}, {"label": "Cargo: complete booking", "text": "Hi this is Meera from Acme Traders, phone 98765 43210. Need to move 20 cartons of ceramic tiles, about 1.2 tonnes, from Pune 411001 to Hyderabad 500081, pickup day after tomorrow in a 32 ft container. Not hazardous. Want insurance."}, {"label": "Cargo: partial booking", "text": "This is Vikram from Sunrise Exports. Need to send 5 pallets of auto parts from Chennai 600001 to Bengaluru 560001. Weight 800 kg."}, {"label": "Cargo: hazardous chemicals", "text": "I am Priya Nair from ChemCorp Industries, call me on 9123456780, email priya@chemcorp.in. Shipping 10 drums of industrial solvent, 2 tonnes, from Vadodara 390001 to Mumbai 400001. It is hazardous. Pickup tomorrow, need a 20 ft truck. No insurance."}, {"label": "Cargo: minimal, no pincodes", "text": "Book a truck for 50 boxes of garments from Delhi to Jaipur, weight 300 kg, not hazardous, pickup on 2026-12-20."}];
const $=id=>document.getElementById(id);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let sid,schema='auto',listening=false,rec,LAST,TAB='fields',JMODE='structured';
const GROUPS={
 consultation:[['Patient',['patient_name','patient_id','age','sex']],['Visit',['chief_complaint','duration','vitals']],['History',['history','family_history']],['Medications',['medications']],['Plan',['investigations','diagnosis','follow_up_date']]],
 shipment:[['Customer',['customer_name','company','contact_phone','contact_email']],['Route',['origin_city','origin_pincode','destination_city','destination_pincode','pickup_date']],['Cargo',['commodity','package_type','package_count','weight_kg','dimensions','hazardous']],['Booking',['vehicle_type','insurance_required']]]};
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
function label(p){
 let m=p.match(/^(\w+)\[(\d+)\]\.(\w+)$/);if(m)return cap(m[1].replace(/ies$/,'y').replace(/s$/,''))+' '+(+m[2]+1)+' · '+cap(m[3].replace(/_/g,' '));
 m=p.match(/^(\w+)\[(\d+)\]$/);if(m)return cap(m[1].replace(/_/g,' '))+' '+(+m[2]+1);
 return cap(p.replace(/\./g,' · ').replace(/_/g,' ').replace(/\bid\b/i,'ID').replace('bp systolic','BP systolic').replace('bp diastolic','BP diastolic'));}
const val=v=>v===true?'Yes':v===false?'No':v;
const ICON={extracted:'Extracted',inferred:'Inferred',missing:'Missing'};
const MEANING={extracted:'Explicitly in source',inferred:'Something which has been derived or assumed',missing:'Not stated in the source and not derivable from it'};

document.querySelectorAll('#seg button').forEach(b=>b.onclick=()=>setSchema(b.dataset.v));
function setSchema(v){schema=v;document.querySelectorAll('#seg button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));}
const kind=e=>e.label.startsWith('Cargo')?'shipment':'consultation';
const cls=e=>e.label.startsWith('Talk')?'talk':e.label.startsWith('Cargo')?'cargo':'clinic';
const short=e=>e.label.replace(/^\w+: /,'');
function loadEx(e){$('text').value=e.text;$('text').focus();$('loaded').textContent='Loaded: '+e.label+'. Press Extract.';}
EXAMPLES.forEach(e=>{const b=document.createElement('button');
 b.className='chip '+cls(e);b.textContent=short(e);b.onclick=()=>loadEx(e);
 $(cls(e)==='talk'?'ext':cls(e)==='cargo'?'exs':'exc').appendChild(b);});
const pos={};
$('load').onclick=()=>{const pool=EXAMPLES.filter(e=>schema==='auto'||kind(e)===schema);
 pos[schema]=((pos[schema]??-1)+1)%pool.length;loadEx(pool[pos[schema]]);};

const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(!SR){$('mic').disabled=true;$('micnote').textContent='Dictation needs Chrome or Edge. You can still type.';}
else{rec=new SR();rec.continuous=true;rec.interimResults=false;rec.lang='en-IN';
 rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)$('text').value+=($('text').value?' ':'')+e.results[i][0].transcript.trim();};
 rec.onend=()=>{listening=false;$('mic').innerHTML='&#127908; Dictate';$('mic').classList.remove('rec');};
 $('mic').onclick=()=>{if(listening)rec.stop();else{rec.start();listening=true;$('mic').innerHTML='&#9209; Stop';$('mic').classList.add('rec');}};}

fetch('/status').then(r=>r.json()).then(s=>{$('mode').textContent=s.mode==='mock'?'Mock mode (rule-based)':s.mode==='gemini'?'Powered by Gemini':'Powered by Claude';}).catch(()=>{$('mode').textContent='offline';});

$('send').onclick=async()=>{
 const text=$('text').value.trim();if(!text)return;
 const b=$('send');b.disabled=true;b.innerHTML='<span class="spin"></span>Extracting';
 try{
  const r=await fetch('/extract',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,schema,sessionId:sid})});
  const d=await r.json();
  if(!r.ok){$('body').innerHTML='<div class="banner bad">'+esc(Array.isArray(d.message)?d.message.join(', '):d.message||'Something went wrong')+'</div>';return;}
  sid=d.sessionId;$('text').value='';if(d.schema)setSchema(d.schema);render(d);
 }catch(e){$('body').innerHTML='<div class="banner bad">Could not reach the server.</div>';}
 finally{b.disabled=false;b.textContent='Extract';}
};
$('reset').onclick=async()=>{if(sid)await fetch('/sessions/'+sid,{method:'DELETE'});sid=undefined;setSchema('auto');$('text').value='';
 $('body').innerHTML='<div class="empty"><div class="big">&#128221;</div>Pick an example or dictate something,<br>then press Extract.</div>';};

function render(d){
 const m=d.summary,req=d.fields.filter(f=>f.required),reqDone=req.filter(f=>f.status!=='missing').length;
 const pct=req.length?Math.round(100*reqDone/req.length):0;
 let h='<div class="tiles"><div class="tile t-ok"><b>'+m.extracted+'</b><span>Extracted</span></div><div class="tile t-inf"><b>'+m.inferred+'</b><span>Inferred</span></div><div class="tile t-mis"><b>'+m.missing+'</b><span>Missing</span></div></div>';
 h+='<div class="bar"><i style="width:'+pct+'%"></i></div><div class="note">Required fields: '+reqDone+' of '+req.length+' captured</div>';
 h+=d.complete?'<div class="banner ok"><b>All required fields captured.</b>'+(m.inferred?' Please confirm the '+m.inferred+' inferred value'+(m.inferred>1?'s':'')+'.':'')+'</div>'
  :'<div class="banner bad"><b>Still needed:</b> '+m.missingRequired.map(p=>esc(label(p))).join(', ')+'</div>';
 if(d.ambiguities&&d.ambiguities.length)h+='<div class="banner bad"><b>Unclear:</b> '+d.ambiguities.map(esc).join('; ')+'</div>';
 const groups=GROUPS[d.schema]||[];
 let f2='';
 for(const [name,keys] of groups){
  const fs=d.fields.filter(f=>keys.includes(f.path.split(/[.\[]/)[0]));if(!fs.length)continue;
  f2+='<div class="grp"><h3>'+name+'</h3>';
  for(const f of fs){
   f2+='<div class="f '+f.status+'"'+(f.source?' data-path="'+esc(f.path)+'" title="Show in source"':'')+'><div class="k">'+esc(label(f.path))+(f.required?'<span class="req">*</span>':'')+'</div>'
    +'<div class="v">'+(f.status==='missing'?'Not provided':esc(val(f.value)))+'</div><span class="pill p-'+f.status+'">'+ICON[f.status]+'</span>'
    +'<div class="ev"><span class="st st-'+f.status+'">'+ICON[f.status]+':</span> '+(f.meaning||MEANING[f.status])+(f.evidence?' &middot; &ldquo;'+esc(f.evidence)+'&rdquo;'+locTag(f,d):'')+'</div></div>';}
  f2+='</div>';}
 f2+='<div class="legend"><span><span class="pill p-extracted">Extracted</span> Explicitly in source</span><span><span class="pill p-inferred">Inferred</span> Something which has been derived or assumed</span><span><span class="pill p-missing">Missing</span> Not stated in the source and not derivable</span><span><span class="req">*</span> required</span></div>';
 h+='<div class="tabs"><button data-t="fields">Fields</button><button data-t="source">Source &amp; trace</button><button data-t="json">JSON</button></div><div id="pane"></div>';
 $('body').innerHTML=h;LAST={d,fieldsHtml:f2};
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{TAB=b.dataset.t;pane();});
 pane();
}
function locTag(f,d){if(!f.source)return '';const x=f.source;
 return '<span class="loc">'+(d.turns.length>1?'turn '+(x.turn+1)+' · ':'')+'chars '+x.start+'&ndash;'+x.end+'</span>';}
const tm=t=>new Date(t).toLocaleTimeString([],{hour12:false})+'.'+String(new Date(t).getMilliseconds()).padStart(3,'0');
function sourceHtml(){const d=LAST.d;let h='<div class="note" style="margin-top:14px">Highlights show where each value came from: <mark class="m m-extracted">extracted</mark> <mark class="m m-inferred">inferred, derived from these words</mark>. Hover for the field, click a field in the Fields tab to jump here.</div>';
 d.turns.forEach((txt,i)=>{
  const marks=d.fields.filter(f=>f.source&&f.source.turn===i&&f.value!==undefined);
  const cuts=new Set([0,txt.length]);marks.forEach(f=>{cuts.add(f.source.start);cuts.add(f.source.end);});
  const pts=[...cuts].sort((a,b)=>a-b);let body='';
  for(let k=0;k<pts.length-1;k++){const a=pts[k],b=pts[k+1],seg=txt.slice(a,b);
   const cov=marks.filter(f=>f.source.start<=a&&f.source.end>=b);
   if(!cov.length){body+=esc(seg);continue;}
   const st=cov.some(f=>f.status==='extracted')?'extracted':'inferred';
   body+='<mark class="m m-'+st+'" data-p="'+esc(cov.map(f=>f.path).join('|'))+'" title="'+esc(cov.map(f=>label(f.path)+' ['+f.status+']').join(', '))+'">'+esc(seg)+'</mark>';}
  const t=d.trace[i];
  h+='<div class="turn"><div class="th"><b>Turn '+(i+1)+' &middot; '+txt.length+' characters</b>'+(t?'<span>started '+tm(t.startedAt)+' &rarr; ended '+tm(t.endedAt)+' &middot; '+t.durationMs+' ms &middot; '+esc(t.engine)+'</span>':'')+'</div><div class="tx">'+body+'</div></div>';});
 const tot=d.trace.reduce((a,t)=>a+t.durationMs,0);
 h+='<div class="tr">'+d.trace.length+' turn'+(d.trace.length>1?'s':'')+' &middot; total processing '+tot+' ms &middot; offsets are 0-based character positions in each turn&rsquo;s text.</div>';
 return h;}
function showSource(path){TAB='source';pane();
 const ms=[...document.querySelectorAll('mark.m')].filter(m=>m.dataset.p.split('|').includes(path));
 ms.forEach(m=>{m.classList.add('flash');setTimeout(()=>m.classList.remove('flash'),1500);});
 if(ms[0])ms[0].scrollIntoView({behavior:'smooth',block:'center'});}
function jsonData(){const d=LAST.d;
 if(JMODE==='structured')return d.structured;
 if(JMODE==='record')return {schema:d.schema,complete:d.complete,record:d.record};
 const o={schema:d.schema,complete:d.complete,summary:d.summary,fields:{}};
 for(const f of d.fields)o.fields[f.path]=f.status==='missing'?{status:'missing',meaning:f.meaning,required:f.required}:{value:f.value,status:f.status,meaning:f.meaning,evidence:f.evidence,source:f.source?{turn:f.source.turn,start:f.source.start,end:f.source.end}:undefined,required:f.required};
 o.trace=d.trace;
 return o;}
function hl(j){return esc(j).replace(/(&quot;[^&]*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g,(m,str,colon,b,n)=>
 str?(colon?'<span class="jk">'+str+'</span>'+colon:'<span class="js">'+str+'</span>'):b?'<span class="jb">'+m+'</span>':'<span class="jn">'+m+'</span>');}
function pane(){
 if($('pane'))$('pane').scrollTop=0;
 document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===TAB));
 if(TAB==='fields'){$('pane').innerHTML=LAST.fieldsHtml;
  document.querySelectorAll('.f[data-path]').forEach(r=>r.onclick=()=>showSource(r.dataset.path));return;}
 if(TAB==='source'){$('pane').innerHTML=sourceHtml();return;}
 const txt=JSON.stringify(jsonData(),null,2);
 $('pane').innerHTML='<div class="jbar"><div class="seg"><button data-m="structured" class="'+(JMODE==='structured'?'on':'')+'">Structured</button><button data-m="record" class="'+(JMODE==='record'?'on':'')+'">Clean record</button><button data-m="states" class="'+(JMODE==='states'?'on':'')+'">Flat + states</button></div><span class="sp"></span>'
  +'<button class="btn sm" id="cp">Copy</button><button class="btn sm" id="dl">Download .json</button></div><pre class="json">'+hl(txt)+'</pre>';
 document.querySelectorAll('.jbar .seg button').forEach(b=>b.onclick=()=>{JMODE=b.dataset.m;pane();});
 $('cp').onclick=async()=>{try{await navigator.clipboard.writeText(txt);$('cp').textContent='Copied';}catch(e){$('cp').textContent='Copy failed';}setTimeout(()=>{if($('cp'))$('cp').textContent='Copy';},1400);};
 $('dl').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=(LAST.d.schema||'record')+(JMODE==='structured'?'-structured':JMODE==='states'?'-with-states':'')+'.json';a.click();URL.revokeObjectURL(a.href);};
}

</script></body></html>`;

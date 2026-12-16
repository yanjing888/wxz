import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {Lab} from '../gamma/src/lab-state.js';
import {restartAttempt,hasEntryAcknowledgement} from '../gamma/src/session-lifecycle.js';
import {Browser,sleep} from './helpers/browser.mjs';
import {enterLaboratory,prepareExperiment} from './helpers/entry.mjs';
const sample=new Lab('gamma');
sample.acknowledgeEntry({kind:'gamma',revision:'admission-r3-no-door',minimumReadSeconds:10});
for(const action of ['wear-suit','wear-visor','wear-gloves','dose-start','cabinet-open','take-cs','cabinet-close'])sample.act(action);
assert.throws(()=>sample.endSession(),/登记/);
sample.act('dose-read');
assert.throws(()=>sample.endSession(),/登记/);
sample.act('dose-record',0);
sample.endSession();const attempt=sample.s.attemptId;
for(const action of ['start','power','clear','roi','record','feature','cover'])assert.throws(()=>sample.act(action),/重新开始/);
assert.throws(()=>sample.change('gloves',true),/重新开始/);assert.throws(()=>sample.resumeSession(),/重新开始/);
const mem=new Map(),store={setItem:(k,v)=>mem.set(k,v)};
const next=restartAttempt(store,'lab',sample.s,()=>new Lab('gamma').s);
assert.notEqual(next.attemptId,attempt);assert.equal(JSON.parse(mem.get('lab-attempt-'+attempt)).sessionEnded,true);assert.equal(hasEntryAcknowledgement(next),false);
assert.throws(()=>restartAttempt({setItem(){throw Error('quota');}},'lab',sample.s,()=>{throw Error('must not create');}),/quota/);
const base=process.env.LAB_URL||new URL('../',import.meta.url).href.replace(/\/$/,''),b=await Browser.launch(),results=[];
async function ready(p){for(let i=0;i<180;i++){if(await p.eval(()=>!!window.physicsLab?.entrance))return;await sleep(100);}throw Error('load timeout '+p.consoleErrors.join('\n'));}
async function click(p,selector){const pt=await p.eval(s=>{const r=document.querySelector(s).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);for(const type of ['mouseMoved','mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...pt,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});await sleep(150);}
async function checkWorkspace(p){
  assert.ok(await p.eval(()=>{
    const bar=document.querySelector('.window-taskbar').getBoundingClientRect();
    return bar.height<=40&&document.querySelector('#part-hint').textContent.includes('旋转')&&
      ['#part-hint','#window-tasks','#message','#save-state','.station-guide'].every(selector=>{
        const r=document.querySelector(selector).getBoundingClientRect();
        return r.width>0&&r.top>=bar.top&&r.bottom<=bar.bottom;
      });
  }),'idle guidance, tasks, status and camera shortcuts share one line');
  await p.eval(()=>physicsLab.open('setup'));
  await sleep(220);
  for(const edge of ['top','bottom']){
    const {x,y,end}=await p.eval(edge=>{
      const r=physicsLab.windows.windows.get('setup').bar.getBoundingClientRect();
      return {x:r.x+54,y:r.y+15,end:edge==='top'?1:innerHeight-1};
    },edge);
    for(const [type,py,buttons] of [['mouseMoved',y,0],['mousePressed',y,1],['mouseMoved',end,1],['mouseReleased',end,0]]){
      await p.send('Input.dispatchMouseEvent',{type,x,y:py,button:'left',buttons,clickCount:1});
    }
    assert.ok(await p.eval(edge=>{
      const el=physicsLab.windows.windows.get('setup').el,r=el.getBoundingClientRect();
      const y=edge==='top'?12:innerHeight-12;
      return Math.abs(r[edge]-(edge==='top'?0:innerHeight))<=1&&el.contains(document.elementFromPoint(r.x+54,y));
    },edge),'dragged window must cover the '+edge+' toolbar and receive pointer events');
  }
  await p.eval(()=>physicsLab.windows.close('setup'));
}
async function registerDose(p){
  await click(p,'#clock-stop');
  assert.equal(await p.eval(()=>physicsLab.windows.isOpen('dose')),true,'end first opens the dose log');
  await click(p,'#dose-read');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.endedAt),null,'an early click cannot freeze the meter');
  assert.match(await p.eval(()=>document.querySelector('#dose-instruction.dose-warning').textContent),/高压归零/);
  assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),false);
  await click(p,'#dose-setup');
  assert.equal(await p.eval(()=>physicsLab.lab.s.hv),0);
  await click(p,'#dose-setup');
  assert.equal(await p.eval(()=>physicsLab.lab.s.power),false);
  if(await p.eval(()=>physicsLab.lab.s.kind==='relativity')){
    await p.eval(()=>{physicsLab.windows.close('dose');physicsLab.lab.act('pump');});
    await click(p,'#clock-stop');
    assert.match(await p.eval(()=>document.querySelector('#message').textContent),/关闭仿真泵/);
    await click(p,'#dose-read');
    assert.equal(await p.eval(()=>physicsLab.lab.s.dose.endedAt),null);
    assert.equal(await p.eval(()=>document.activeElement.textContent),'关闭仿真泵');
    await click(p,'#dose-setup');
    assert.equal(await p.eval(()=>physicsLab.lab.s.pump),false);
  }
  assert.equal(await p.eval(()=>document.querySelector('#dose-setup').hidden),true);
  await click(p,'#dose-power');
  await click(p,'#dose-read');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.endedAt),null,'must power the meter on before reading');
  assert.equal(await p.eval(()=>document.activeElement.id),'dose-power');
  await click(p,'#dose-power');
  await click(p,'#dose-read');
  const value=await p.eval(()=>document.querySelector('#dose-total').textContent);
  assert.equal(Number(value),await p.eval(()=>physicsLab.lab.s.dose.endUSv));
  assert.ok(Number(value)>0);
  await click(p,'#dose-power');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.powered),false);
  assert.equal(await p.eval(()=>document.querySelector('#dose-total').textContent),value,'the final reading survives power-off');
  assert.equal(await p.eval(()=>document.querySelector('#dose-input').value),'','user must transcribe the reading');
  await click(p,'#dose-save');
  assert.equal(await p.eval(()=>document.querySelector('#dose-input').getAttribute('aria-invalid')),'true');
  await p.send('Input.insertText',{text:'0.00'});
  await click(p,'#dose-save');
  assert.equal(await p.eval(()=>document.querySelector('#dose-input').getAttribute('aria-invalid')),'true');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.recordedUSv),null);
  assert.equal(await p.eval(()=>document.querySelector('#dose-finish').hidden),true);
  await p.eval(()=>{const input=document.querySelector('#dose-input');input.value='';input.focus();});
  await p.send('Input.insertText',{text:value});
  await click(p,'#dose-save');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.recordedUSv),Number(value));
  assert.equal(await p.eval(()=>document.querySelector('#dose-finish').hidden),false);
  await click(p,'#dose-finish');
  assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),true,'the dose log opens confirmation');
  assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false,'opening confirmation does not end attempt');
  assert.ok(await p.eval(number=>document.querySelector('#end-confirm-description').textContent.includes(number+' μSv'),value));
  await click(p,'#cancel-end-session');
  assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),false);
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose.recordedUSv),Number(value),'cancel preserves registration');
  await p.eval(()=>physicsLab.windows.closeAll());
}
try{
 for(const kind of ['gamma','relativity']){
  const p=await b.newPage({width:1440,height:960}),url=`${base}/${kind}/index.html`;
  await p.goto(url+'?experiment='+(kind==='gamma'?'relativity':'gamma'));await ready(p);
  assert.equal(await p.eval(()=>physicsLab.lab.s.kind),kind,'folder fixes experiment identity');
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),false);assert.equal(await p.eval(()=>document.getElementById('enter-laboratory').disabled),true);
  const id=await p.eval(()=>physicsLab.lab.s.attemptId);await enterLaboratory(p);
  await checkWorkspace(p);
  await prepareExperiment(p);
  await p.eval(()=>{const field=document.querySelector('#discussion');field.value='刷新前的讨论记录';field.dispatchEvent(new Event('input'));});
  const started=await p.eval(()=>physicsLab.lab.s.dose?.startedAt);
  await p.eval(()=>physicsLab.windows.closeAll());
  await p.goto(url);await ready(p);
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),true,'refresh continues acknowledged attempt');
  assert.equal(await p.eval(()=>physicsLab.lab.s.attemptId),id);
  assert.equal(await p.eval(()=>physicsLab.lab.s.discussion),'刷新前的讨论记录');
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose?.startedAt),started,'refresh continues the same meter');
  assert.equal(await p.eval(()=>document.querySelectorAll('[data-station][data-done="true"]').length),3,'refresh keeps all preparation actions');
  if(kind==='relativity')assert.equal(await p.eval(()=>physicsLab.lab.s.cover),false,'refresh preserves open lid');
  await p.eval(()=>{const l=physicsLab.lab;if(l.s.kind==='relativity')l.act('check-safety');l.act('power');l.change('hv',300);l.change('speed',120);l.change('duration',30);for(let i=0;i<10;i++)l.tick(1);});
  if(kind==='relativity'){
    const blocked=()=>p.eval(()=>{
      const l=physicsLab.lab,x=l.s.x;
      try{l.change('x',16);}catch(e){return [e.severity,e.destination,l.s.x===x];}
      return null;
    });
    assert.deepEqual(await blocked(),['critical','source',true]);
    await p.eval(()=>{const l=physicsLab.lab;l.act('place-source');l.act('cover');});
    assert.deepEqual(await blocked(),['critical','cover',true]);
    await p.eval(()=>{const l=physicsLab.lab;l.act('cover');l.change('x',16.06);});
    assert.equal(await p.eval(()=>physicsLab.lab.s.x),16.05);
  }else await p.eval(()=>physicsLab.lab.act('place-source'));
  await p.eval(()=>{const l=physicsLab.lab;l.act('start');l.tick(1);if(l.s.kind==='gamma')l.act('record');});
  assert.ok(await p.eval(()=>physicsLab.lab.s.counts.some(v=>v>0)),'acquisition produced a spectrum before shutdown');
  await click(p,'#clock-stop');
  assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),false,'cannot end with source in the slot');
  assert.equal(await p.eval(()=>document.querySelector('.operation-notice').dataset.severity),'critical');
  await click(p,'.operation-notice .notice-resolve');
  await sleep(950);
  const position=await p.eval(()=>physicsLab.scene.projected('source-slot'));
  for(const type of ['mouseMoved','mousePressed','mouseReleased']){
   await p.send('Input.dispatchMouseEvent',{type,...position,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
  }
  assert.equal(await p.eval(()=>physicsLab.lab.s.sourceOpen),false);
  assert.ok(await p.eval(()=>physicsLab.lab.s.counts.some(v=>v>0)),'taking out the source keeps the spectrum');
  await click(p,'[data-station="bench"]');
  await sleep(850);
  await registerDose(p);
  if(kind==='relativity'){
    await p.eval(()=>physicsLab.open('record'));
    await sleep(240);
    await click(p,'#submit-record');
    assert.match(await p.eval(()=>document.querySelector('#end-confirm-description').textContent),/未保存任何测量记录/);
  }else await click(p,'#clock-stop');
  assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),true);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false,'opening confirmation does not end attempt');
  await p.screenshot({path:b.outputDir+`${kind}-end-confirm-1440.png`,format:'png'});
  for(const width of [768,390]){await p.setViewport({width,height:844});await sleep(200);assert.equal(await p.eval(()=>{const r=document.querySelector('.session-confirmation').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);await p.screenshot({path:b.outputDir+`${kind}-end-confirm-${width}.png`,format:'png'});}
  await p.setViewport({width:1440,height:960});await click(p,'#cancel-end-session');assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false);
  await click(p,'#clock-stop');await p.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await sleep(100);assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),false);
  await click(p,'#clock-stop');await click(p,'#confirm-end-session');
  const ended=await p.eval(()=>JSON.parse(JSON.stringify(physicsLab.lab.s)));assert.equal(ended.sessionEnded,true);assert.equal(ended.running,false);assert.equal(ended.records.length,kind==='gamma'?1:0);
  assert.equal(ended.dose.powered,false,'powered-off meter stays off when the attempt ends');
  if(kind==='gamma')assert.ok(ended.records[0].counts.some(v=>v>0),'saved spectrum survives instrument shutdown');
  assert.equal(ended.dose.recordedUSv,ended.dose.endUSv);
  await sleep(600);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionSeconds),ended.sessionSeconds);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);
  await p.goto(`${base}/index.html`);await p.goto(url);await ready(p);
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),true);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),true);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);assert.deepEqual(await p.eval(()=>physicsLab.lab.s.records),ended.records);assert.equal(await p.eval(()=>document.getElementById('resume-session')),null);
  assert.deepEqual(await p.eval(()=>physicsLab.lab.s.dose),ended.dose);
  await click(p,'#restart-session');await sleep(1800);await ready(p);
  const fresh=await p.eval(()=>({id:physicsLab.lab.s.attemptId,records:physicsLab.lab.s.records.length,inside:physicsLab.entrance.inside,disabled:document.getElementById('enter-laboratory').disabled,ended:physicsLab.lab.s.sessionEnded}));
  assert.notEqual(fresh.id,id);assert.equal(fresh.records,0);assert.equal(fresh.inside,false);assert.equal(fresh.disabled,true);assert.equal(fresh.ended,false);
  const archive=await p.eval(({kind,id})=>JSON.parse(localStorage.getItem(`wuxiaozhi-lab-${kind}-20261208-attempt-${id}`)),{kind,id});assert.deepEqual(archive.records,ended.records);assert.equal(archive.sessionEnded,true);
  assert.deepEqual(archive.dose,ended.dose);
  assert.equal(await p.eval(()=>physicsLab.lab.s.dose),null);
  assert.deepEqual(await p.eval(()=>physicsLab.lab.s.ppe),{suit:false,visor:false,gloves:false});
  assert.deepEqual(p.consoleErrors,[]);results.push({kind,refreshContinues:true,confirmedEnd:true,newAttemptRequiresAdmission:true,recordsBackedUp:true});await p.close();console.log('PASS lifecycle:',kind);
 }
 const manifest=JSON.parse(readFileSync(new URL('../experiments.json',import.meta.url),'utf8'));for(const exp of manifest.experiments){assert.ok(existsSync(new URL('../'+exp.entry,import.meta.url)));assert.ok(existsSync(new URL('../'+exp.manifest,import.meta.url)));}
 writeFileSync(b.outputDir+'session-lifecycle.json',JSON.stringify(results,null,2));console.log('PASS independent entries, real admission countdown, refresh, confirmation/cancel, end/restart/archive, responsive dialogs.');
}finally{await b.close();}

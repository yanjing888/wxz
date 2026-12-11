import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {Lab} from '../src/lab-state.js';
import {restartAttempt,hasEntryAcknowledgement} from '../src/session-lifecycle.js';
import {Browser,sleep} from './helpers/browser.mjs';
import {enterLaboratory} from './helpers/entry.mjs';
const sample=new Lab('gamma');sample.change('gloves',true);sample.endSession();const attempt=sample.s.attemptId;
for(const action of ['start','power','clear','roi','record','feature','cover'])assert.throws(()=>sample.act(action),/重新开始/);
assert.throws(()=>sample.change('gloves',true),/重新开始/);assert.throws(()=>sample.resumeSession(),/重新开始/);
const mem=new Map(),store={setItem:(k,v)=>mem.set(k,v)};
const next=restartAttempt(store,'lab',sample.s,()=>new Lab('gamma').s);
assert.notEqual(next.attemptId,attempt);assert.equal(JSON.parse(mem.get('lab-attempt-'+attempt)).sessionEnded,true);assert.equal(hasEntryAcknowledgement(next),false);
assert.throws(()=>restartAttempt({setItem(){throw Error('quota');}},'lab',sample.s,()=>{throw Error('must not create');}),/quota/);
const base=process.env.LAB_URL||new URL('../',import.meta.url).href.replace(/\/$/,''),b=await Browser.launch(),results=[];
async function ready(p){for(let i=0;i<180;i++){if(await p.eval(()=>!!window.physicsLab?.entrance))return;await sleep(100);}throw Error('load timeout '+p.consoleErrors.join('\n'));}
async function click(p,selector){const pt=await p.eval(s=>{const r=document.querySelector(s).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);for(const type of ['mouseMoved','mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...pt,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});await sleep(150);}
try{
 for(const kind of ['gamma','relativity']){
  const p=await b.newPage({width:1440,height:960}),url=`${base}/${kind}/index.html`;
  await p.goto(url+'?experiment='+(kind==='gamma'?'relativity':'gamma'));await ready(p);
  assert.equal(await p.eval(()=>physicsLab.lab.s.kind),kind,'folder fixes experiment identity');
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),false);assert.equal(await p.eval(()=>document.getElementById('enter-laboratory').disabled),true);
  const id=await p.eval(()=>physicsLab.lab.s.attemptId);await enterLaboratory(p);
  await p.eval(()=>{physicsLab.lab.change('discussion','刷新前的讨论记录');physicsLab.windows.closeAll();});
  await p.goto(url);await ready(p);
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),true,'refresh continues acknowledged attempt');
  assert.equal(await p.eval(()=>physicsLab.lab.s.attemptId),id);assert.equal(await p.eval(()=>physicsLab.lab.s.discussion),'刷新前的讨论记录');
  await p.eval(()=>{const l=physicsLab.lab;if(l.s.kind==='gamma')l.change('gloves',true);else l.act('check-safety');l.act('power');l.change('hv',300);l.change('speed',120);l.change('duration',30);for(let i=0;i<10;i++)l.tick(1);if(l.s.kind==='relativity')l.act('source');l.act('start');l.tick(1);if(l.s.kind==='gamma')l.act('record');});
  await click(p,'#clock-stop');assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),true);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false,'opening confirmation does not end attempt');
  await p.screenshot({path:`verification/${kind}-end-confirm-1440.png`,format:'png'});
  for(const width of [768,390]){await p.setViewport({width,height:844});await sleep(200);assert.equal(await p.eval(()=>{const r=document.querySelector('.session-confirmation').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);await p.screenshot({path:`verification/${kind}-end-confirm-${width}.png`,format:'png'});}
  await p.setViewport({width:1440,height:960});await click(p,'#cancel-end-session');assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false);
  await click(p,'#clock-stop');await p.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await sleep(100);assert.equal(await p.eval(()=>document.querySelector('.session-confirmation').open),false);
  await click(p,'#clock-stop');await click(p,'#confirm-end-session');
  const ended=await p.eval(()=>JSON.parse(JSON.stringify(physicsLab.lab.s)));assert.equal(ended.sessionEnded,true);assert.equal(ended.running,false);assert.equal(ended.records.length,kind==='gamma'?1:0);assert.ok(ended.counts.some(v=>v>0));
  await sleep(600);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionSeconds),ended.sessionSeconds);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);
  await p.goto(`${base}/index.html`);await p.goto(url);await ready(p);
  assert.equal(await p.eval(()=>physicsLab.entrance.inside),true);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),true);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);assert.deepEqual(await p.eval(()=>physicsLab.lab.s.records),ended.records);assert.equal(await p.eval(()=>document.getElementById('resume-session')),null);
  await click(p,'#restart-session');await sleep(1800);await ready(p);
  const fresh=await p.eval(()=>({id:physicsLab.lab.s.attemptId,records:physicsLab.lab.s.records.length,inside:physicsLab.entrance.inside,disabled:document.getElementById('enter-laboratory').disabled,ended:physicsLab.lab.s.sessionEnded}));
  assert.notEqual(fresh.id,id);assert.equal(fresh.records,0);assert.equal(fresh.inside,false);assert.equal(fresh.disabled,true);assert.equal(fresh.ended,false);
  const archive=await p.eval(({kind,id})=>JSON.parse(localStorage.getItem(`wuxiaozhi-lab-${kind}-20261208-attempt-${id}`)),{kind,id});assert.deepEqual(archive.records,ended.records);assert.equal(archive.sessionEnded,true);
  assert.deepEqual(p.consoleErrors,[]);results.push({kind,refreshContinues:true,confirmedEnd:true,newAttemptRequiresAdmission:true,recordsBackedUp:true});await p.close();console.log('PASS lifecycle:',kind);
 }
 const manifest=JSON.parse(readFileSync(new URL('../experiments.json',import.meta.url),'utf8'));for(const exp of manifest.experiments){assert.ok(existsSync(new URL('../'+exp.entry,import.meta.url)));assert.ok(existsSync(new URL('../'+exp.manifest,import.meta.url)));}
 writeFileSync('verification/session-lifecycle.json',JSON.stringify(results,null,2));console.log('PASS independent entries, real admission countdown, refresh, confirmation/cancel, end/restart/archive, responsive dialogs.');
}finally{await b.close();}

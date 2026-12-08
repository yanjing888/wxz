import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Lab} from '../src/lab-state.js';
import {Browser,sleep} from './helpers/browser.mjs';
const sample=new Lab('gamma');sample.act('power');sample.change('hv',300);sample.tick(1);const warm=sample.s.warm,attempt=sample.s.attemptId;
sample.endSession();assert.equal(sample.s.sessionEnded,true);assert.equal(sample.s.finished,false);sample.endSession();assert.equal(sample.s.events.filter(e=>e.action==='session-ended').length,1);sample.tick(1);assert.equal(sample.s.warm,warm);
for(const action of ['start','power','clear','source','add'])assert.throws(()=>sample.act(action),/继续实验/);assert.throws(()=>sample.change('hv',0),/继续实验/);sample.change('discussion','结束后填写讨论');
const restored=new Lab('gamma',JSON.parse(JSON.stringify(sample.s)));assert.equal(restored.s.sessionEnded,true);restored.resumeSession();assert.equal(restored.s.sessionEnded,false);assert.equal(restored.s.attemptId,attempt);assert.equal(restored.s.discussion,'结束后填写讨论');restored.change('hv',250);
const b=await Browser.launch(),results=[],out=fileURLToPath(new URL('../verification/',import.meta.url)),base=process.env.LAB_URL||'http://127.0.0.1:8767';
async function wait(p,fn){for(let i=0;i<100;i++){if(await p.eval(fn))return;await sleep(200);}throw Error('Timed out: '+p.consoleErrors.join('\n'));}
async function click(p,selector){const pt=await p.eval(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);for(const type of ['mouseMoved','mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...pt,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});await sleep(230);}
try{
 for(const kind of ['gamma','relativity']){
  const p=await b.newPage({width:1440,height:960});await p.goto(base+'/lab.html?experiment='+kind);await wait(p,()=>!!window.physicsLab);
  // Generate real spectra from the model, compressing only the teaching wait.
  await p.eval(()=>{const l=physicsLab.lab;l.act('power');l.change('hv',300);l.change('gloves',true);l.change('speed',120);l.change('duration',30);l.act('source');for(let i=0;i<10;i++)l.tick(1);l.act('start');l.tick(1);if(l.s.kind==='gamma')l.act('record');l.act('clear');l.change('duration',300);l.act('start');});
  if(kind==='relativity'){await p.eval(()=>document.getElementById('end-session').closest('details').open=true);await click(p,'#end-session');}else await click(p,'#clock-stop');
  const ended=await p.eval(()=>({seconds:physicsLab.lab.s.sessionSeconds,elapsed:physicsLab.lab.s.elapsed,counts:physicsLab.lab.s.counts,records:physicsLab.lab.s.records,at:physicsLab.lab.s.sessionEndedAt,attempt:physicsLab.lab.s.attemptId}));
  assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded&&!physicsLab.lab.s.running),true);assert.equal(await p.eval(()=>document.getElementById('run-state').textContent),'本次操作已结束');assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);
  await sleep(650);assert.deepEqual(await p.eval(()=>({seconds:physicsLab.lab.s.sessionSeconds,elapsed:physicsLab.lab.s.elapsed,counts:physicsLab.lab.s.counts})),{seconds:ended.seconds,elapsed:ended.elapsed,counts:ended.counts},'clock and raw acquisition freeze after ending');
  assert.equal(await p.eval(()=>document.querySelector('[data-action=start]').disabled),true);assert.ok(await p.eval(()=>{try{physicsLab.lab.act('start');return false;}catch(e){return e.message.includes('继续实验');}}));
  assert.equal(await p.eval(()=>physicsLab.exportResult().state.sessionEnded),true);await p.screenshot({path:out+kind+'-session-ended.png',format:'png'});
  await p.goto(base+'/lab.html?experiment='+kind);await wait(p,()=>!!window.physicsLab);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),true);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('session-end')),true);assert.deepEqual(await p.eval(()=>physicsLab.lab.s.records),ended.records);
  await click(p,'#resume-session');assert.equal(await p.eval(()=>physicsLab.lab.s.sessionEnded),false);assert.equal(await p.eval(()=>physicsLab.lab.s.running),false);assert.equal(await p.eval(()=>physicsLab.lab.s.attemptId),ended.attempt);await sleep(450);assert.ok(await p.eval(()=>physicsLab.lab.s.sessionSeconds)>ended.seconds);assert.deepEqual(await p.eval(()=>physicsLab.lab.s.counts),ended.counts,'resuming does not clear or silently restart acquisition');
  await p.eval(()=>{physicsLab.open('monitor');document.querySelector('[data-action=start]').click();});await sleep(250);assert.ok(await p.eval(()=>physicsLab.lab.s.elapsed)>ended.elapsed);
  await p.eval(()=>document.getElementById('clock-stop').click());await click(p,'[data-window=session-end] a[href="index.html"]');await wait(p,()=>location.pathname.endsWith('/index.html'));
  assert.deepEqual(p.consoleErrors,[]);results.push({kind,passed:true,checks:['clock/menu end buttons','visible ended summary','stopped acquisition/time','retained spectra and records','ended after reload','explicit resume without clearing','return to directory']});await p.close();
 }
 writeFileSync(out+'end-session.json',JSON.stringify({testedAt:new Date().toISOString(),results},null,2));console.log('PASS: end operation stops and persists, summary is visible, measurements survive reload/resume, and return to directory works.');
}finally{await b.close();}

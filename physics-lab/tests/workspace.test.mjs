import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const base=process.env.LAB_URL||'http://127.0.0.1:8767',out=fileURLToPath(new URL('../verification/',import.meta.url));
const browser=await Browser.launch(),results=[];
async function wait(p,fn){for(let i=0;i<100;i++){if(await p.eval(fn))return;await sleep(150);}throw Error('Workspace load timed out: '+p.consoleErrors.join('\n'));}
async function mouse(p,type,x,y){await p.send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});}
async function click(p,pt){await mouse(p,'mouseMoved',pt.x,pt.y);await mouse(p,'mousePressed',pt.x,pt.y);await mouse(p,'mouseReleased',pt.x,pt.y);await sleep(260);}
async function drag(p,a,b){await mouse(p,'mousePressed',a.x,a.y);for(let i=1;i<=12;i++)await mouse(p,'mouseMoved',a.x+(b.x-a.x)*i/12,a.y+(b.y-a.y)*i/12);await mouse(p,'mouseReleased',b.x,b.y);await sleep(260);}
async function button(p,selector){return p.eval(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);}
try{
 for(const kind of ['gamma','relativity']){
  const p=await browser.newPage({width:1440,height:960});await p.goto(base+'/lab.html?experiment='+kind);await wait(p,()=>!!window.physicsLab);
  await p.eval(()=>{physicsLab.windows.closeAll();window.originalLabCanvas=physicsLab.scene.renderer.domElement;physicsLab.lab.change('discussion','工作区布局检查');});
  assert.equal(await p.eval(()=>physicsLab.workspace.entry.bar.getBoundingClientRect().height),0,'expanded scene has no redundant title row');
  assert.ok(await p.eval(()=>{const a=document.getElementById('viewport').getBoundingClientRect(),b=document.querySelector('.application-title').getBoundingClientRect();return a.left===0&&a.right===innerWidth&&a.top===b.bottom;}),'expanded canvas meets toolbar and viewport edges');
  await p.screenshot({path:out+kind+'-compact-workspace.png',format:'png'});
  await p.eval(()=>{for(const id of ['instruments','tips','steps'])physicsLab.open(id);});assert.equal(await p.eval(()=>['instruments','tips','steps'].every(id=>physicsLab.windows.isOpen(id))),true,'three auxiliary windows can stay open together');
  await p.screenshot({path:out+kind+'-three-independent-panels.png',format:'png'});
  await p.eval(()=>physicsLab.open('record'));assert.ok(await p.eval(()=>{const hint=document.getElementById('part-hint'),r=hint.getBoundingClientRect(),layer=document.getElementById('window-layer').getBoundingClientRect();return r.top>=layer.bottom&&document.elementFromPoint(r.left+10,r.top+8)?.closest('#part-hint')===hint;}),'global operation hint remains visible outside all popup bounds');
  await p.eval(()=>physicsLab.windows.closeAll());
  await click(p,await button(p,'[data-layout=floating]'));assert.equal(await p.eval(()=>physicsLab.workspace.mode),'floating');
  const before=await p.eval(()=>{const w=physicsLab.workspace.entry;const r=w.bar.getBoundingClientRect();return{x:r.x+90,y:r.y+20,left:w.el.offsetLeft,top:w.el.offsetTop,width:w.el.offsetWidth};});assert.ok(before.width<1100);
  await drag(p,before,{x:before.x+95,y:before.y+35});assert.equal(await p.eval(()=>physicsLab.workspace.entry.el.offsetLeft),before.left+95);
  const corner=await button(p,'[data-window=scene] .resize-grip'),size=await p.eval(()=>physicsLab.workspace.entry.el.offsetWidth);await drag(p,corner,{x:corner.x-85,y:corner.y-50});assert.equal(await p.eval(()=>physicsLab.workspace.entry.el.offsetWidth),size-85);
  await click(p,await button(p,'[data-layout=compare]'));
  const rects=await p.eval(()=>{const a=physicsLab.workspace.entry.el.getBoundingClientRect(),b=physicsLab.windows.windows.get('record').el.getBoundingClientRect();return{sceneRight:a.right,recordLeft:b.left,sceneWidth:a.width,recordWidth:b.width};});assert.ok(rects.sceneRight+5<=rects.recordLeft,'scene and record do not overlap');
  assert.equal(await p.eval(()=>physicsLab.scene.renderer.domElement===window.originalLabCanvas),true,'same renderer survives reparenting and layout changes');
  assert.equal(await p.eval(()=>physicsLab.lab.s.discussion),'工作区布局检查');
  await p.eval(()=>physicsLab.scene.view('panel'));await sleep(650);
  if(kind==='gamma'){
   await click(p,await p.eval(()=>physicsLab.scene.projected('power')));assert.equal(await p.eval(()=>physicsLab.lab.s.power),true,'model is operable beside record window');
   const dial=await p.eval(()=>physicsLab.scene.projected('hv'));await drag(p,dial,{x:dial.x+50,y:dial.y-75});assert.ok(await p.eval(()=>physicsLab.lab.s.hv>0));
   // Compress only the teaching wait; generate a real model spectrum rather than fake record rows.
   await p.eval(()=>{const l=physicsLab.lab;l.change('gloves',true);l.change('speed',120);l.change('duration',10);l.act('source');for(let i=0;i<11;i++)l.tick(1);l.act('start');l.tick(1);document.getElementById('record-current').click();});
   assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),1);assert.ok((await p.eval(()=>document.getElementById('record-table').textContent)).includes('10.00'));
   assert.ok(await p.eval(()=>{const e=document.getElementById('record-table');return e.scrollWidth<=e.clientWidth+1;}),'current measurement values fit in side-by-side record pane');
  }else{
   const x=await p.eval(()=>physicsLab.lab.s.x),probe=await p.eval(()=>physicsLab.scene.projected('probe'));await drag(p,probe,{x:probe.x-30,y:probe.y});assert.notEqual(await p.eval(()=>physicsLab.lab.s.x),x,'probe operates while record remains visible');
   assert.equal(await p.eval(()=>physicsLab.windows.isOpen('record')),true);
  }
  await p.screenshot({path:out+kind+'-scene-and-record.png',format:'png'});
  const attempt=await p.eval(()=>physicsLab.lab.s.attemptId),count=await p.eval(()=>physicsLab.lab.s.records.length);
  await click(p,await button(p,'[data-window=scene] .window-minimize'));assert.equal(await p.eval(()=>physicsLab.windows.isOpen('scene')),false);
  await click(p,await button(p,'[data-task=scene]'));assert.equal(await p.eval(()=>physicsLab.windows.isOpen('scene')),true);
  await click(p,await button(p,'[data-layout=expanded]'));assert.equal(await p.eval(()=>physicsLab.workspace.mode),'expanded');assert.equal(await p.eval(()=>physicsLab.lab.s.attemptId),attempt);assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),count);
  assert.ok(await p.eval(()=>Number.isFinite(physicsLab.scene.camera.aspect)&&physicsLab.scene.camera.aspect>0));
  await p.setViewport({width:390,height:900});await sleep(350);await click(p,await button(p,'[data-layout=compare]'));const mobile=await p.eval(()=>{const a=physicsLab.workspace.entry.el.getBoundingClientRect(),b=physicsLab.windows.windows.get('record').el.getBoundingClientRect();return{bottom:a.bottom,top:b.top,right:Math.max(a.right,b.right),overflow:document.documentElement.scrollWidth>innerWidth};});assert.ok(mobile.bottom<=mobile.top,'phone uses stacked scene and records');assert.ok(mobile.right<=390);assert.equal(mobile.overflow,false);await p.screenshot({path:out+kind+'-workspace-mobile.png',format:'png'});
  assert.deepEqual(p.consoleErrors,[]);results.push({kind,passed:true,checks:['scene titlebar drag','scene corner resize','direct instrument operation beside records','same canvas and saved state','minimize/restore scene','desktop split/mobile stack','finite camera aspect']});await p.close();
 }
 const p=await browser.newPage({width:1200,height:900,reducedMotion:true});await p.goto(base+'/lab.html?experiment=gamma');await wait(p,()=>!!window.physicsLab);await p.eval(()=>physicsLab.workspace.float());assert.equal(await p.eval(()=>document.getAnimations().filter(a=>a.playState==='running').length),0,'reduced motion is respected');await p.close();
 writeFileSync(out+'workspace.json',JSON.stringify({testedAt:new Date().toISOString(),results},null,2));console.log('PASS: resizable/draggable 3D viewport, simultaneous instrument/record operation, preserved renderer and measurements, mobile layout, and reduced motion.');
}finally{await browser.close();}

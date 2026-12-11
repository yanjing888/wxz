import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const out=fileURLToPath(new URL('../verification/',import.meta.url));mkdirSync(out,{recursive:true});
const base=process.env.LAB_URL||'http://127.0.0.1:8767';
const browser=await Browser.launch();const report=[];
const trace=(...args)=>{if(process.env.LAB_TEST_TRACE)console.log(...args);};
async function wait(page,fn){for(let i=0;i<100;i++){if(await page.eval(fn))return;await sleep(200);}throw Error('Timed out waiting for scene: '+page.consoleErrors.join('\n'));}
async function mouse(p,type,x,y){await p.send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});}
async function drag(p,a,b){await mouse(p,'mouseMoved',a.x,a.y);await mouse(p,'mousePressed',a.x,a.y);for(let i=1;i<=10;i++)await mouse(p,'mouseMoved',a.x+(b.x-a.x)*i/10,a.y+(b.y-a.y)*i/10);await mouse(p,'mouseReleased',b.x,b.y);await sleep(180);}
async function click(p,point){await mouse(p,'mouseMoved',point.x,point.y);await mouse(p,'mousePressed',point.x,point.y);await mouse(p,'mouseReleased',point.x,point.y);await sleep(220);}
try{
 for(const kind of ['gamma','relativity']){
  trace('Experiment',kind);
  const p=await browser.newPage({width:1440,height:960});await p.goto(`${base}/lab.html?experiment=${kind}`);await wait(p,()=>!!window.physicsLab);await sleep(600);
  assert.equal(await p.eval(()=>document.querySelectorAll('dialog,[aria-modal="true"]').length),0);
  await p.screenshot({path:out+kind+'-laboratory.png',format:'png'});
  await click(p,await p.eval(()=>physicsLab.scene.projected('scope')));
  assert.equal(await p.eval(()=>physicsLab.windows.isOpen('monitor')),true,'model screen opens acquisition software');
  await p.eval(()=>physicsLab.windows.closeAll());
  for(const id of ['monitor','record','scale','analysis','help','setup','conditions','import','lecture','instruments','tips','steps']){
   trace('Window',id);
   if(id==='scale'&&kind==='gamma')continue;
   const before=await p.eval(id=>{physicsLab.open(id);const w=physicsLab.windows.windows.get(id);physicsLab.windows.setRect(w.el,{left:220,top:90,width:540,height:360});const r=w.bar.getBoundingClientRect();return{x:r.x+100,y:r.y+12,left:w.el.offsetLeft,top:w.el.offsetTop};},id);
   await drag(p,before,{x:before.x+96,y:before.y+46});
   const after=await p.eval(id=>{const w=physicsLab.windows.windows.get(id);return {left:w.el.offsetLeft,top:w.el.offsetTop};},id);
   assert.ok(Math.abs(after.left-before.left-96)<3,`${id} header drags horizontally`);assert.ok(Math.abs(after.top-before.top-46)<3,`${id} header drags vertically`);
   await p.eval(id=>{physicsLab.windows.close(id);physicsLab.open(id);},id);
   assert.deepEqual(await p.eval(id=>{const w=physicsLab.windows.windows.get(id);return{left:w.el.offsetLeft,top:w.el.offsetTop};},id),after,'reopen preserves position');
   const controlPoint=cls=>p.eval(({id,cls})=>{const r=physicsLab.windows.windows.get(id).el.querySelector(cls).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},{id,cls});
   await click(p,await controlPoint('.window-compact'));
   assert.equal(await p.eval(id=>physicsLab.windows.windows.get(id).el.offsetWidth,id),360,'compact button shrinks window');
   await click(p,await controlPoint('.window-compact'));
   assert.equal(await p.eval(id=>physicsLab.windows.windows.get(id).el.offsetWidth,id),540,'compact restores previous size');
   const corner=await controlPoint('.resize-grip');await drag(p,corner,{x:corner.x+40,y:corner.y+20});
   assert.equal(await p.eval(id=>physicsLab.windows.windows.get(id).el.offsetWidth,id),580,'resize grip changes window width');
   assert.equal(await p.eval(id=>physicsLab.windows.windows.get(id).el.offsetHeight,id),380,'resize grip changes window height');
   await click(p,await controlPoint('.window-minimize'));
   assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),false,'minimize releases window rectangle');
   await click(p,await p.eval(id=>{const target=physicsLab.windows.windows.get(id).task;const r=target.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},id));
   assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),true,'taskbar restores minimized window');
   await click(p,await p.eval(id=>{const r=physicsLab.windows.windows.get(id).el.querySelector('.window-close').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},id));
   assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),false,'close button hides window');
  }
  await p.eval(()=>{physicsLab.open('record');physicsLab.windows.setRect(physicsLab.windows.windows.get('record').el,{left:760,top:25,width:550,height:420});physicsLab.open('monitor');physicsLab.windows.setRect(physicsLab.windows.windows.get('monitor').el,{left:20,top:30,width:740,height:560});});
  assert.equal(await p.eval(()=>+physicsLab.windows.windows.get('monitor').el.style.zIndex>+physicsLab.windows.windows.get('record').el.style.zIndex),true);
  await click(p,await p.eval(()=>{const r=physicsLab.windows.windows.get('record').bar.getBoundingClientRect();return{x:r.left+150,y:r.top+12};}));
  assert.equal(await p.eval(()=>+physicsLab.windows.windows.get('record').el.style.zIndex>+physicsLab.windows.windows.get('monitor').el.style.zIndex),true);
  await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('panel');});await sleep(700);
  if(kind==='gamma'){
   trace('Gamma instrument / acquisition workflow');
   await click(p,await p.eval(()=>physicsLab.scene.projected('power')));
   assert.equal(await p.eval(()=>physicsLab.lab.s.power),true);
   const dial=await p.eval(()=>physicsLab.scene.projected('hv'));await drag(p,dial,{x:dial.x+120,y:dial.y-180});
   assert.ok(await p.eval(()=>physicsLab.lab.s.hv>100),'physical knob changes voltage');
   const voltage=await p.eval(()=>physicsLab.lab.s.hv);
   await p.eval(()=>{physicsLab.open('record');physicsLab.windows.setRect(physicsLab.windows.windows.get('record').el,{left:0,top:0,width:1200,height:630});});
   await click(p,await p.eval(()=>{const r=physicsLab.windows.windows.get('record').el.querySelector('.window-minimize').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};}));
   const dial2=await p.eval(()=>physicsLab.scene.projected('hv'));await drag(p,dial2,{x:dial2.x+20,y:dial2.y-20});assert.ok(await p.eval(()=>physicsLab.lab.s.hv)>voltage,'minimized record no longer blocks instrument underneath');
   await p.eval(()=>physicsLab.open('monitor'));await p.eval(()=>{document.getElementById('roi-lo').value=145;document.getElementById('roi-lo').dispatchEvent(new Event('input'));document.getElementById('roi-hi').value=175;document.getElementById('roi-hi').dispatchEvent(new Event('input'));});await sleep(350);
   assert.equal(await p.eval(()=>document.getElementById('roi-lo').value),'145','ROI draft survives live refresh');
   await p.eval(()=>document.getElementById('apply-roi').click());assert.deepEqual(await p.eval(()=>physicsLab.lab.s.roi),[145,175]);
   await p.eval(()=>{physicsLab.open('setup');for(const [id,value]of [['speed','120'],['duration','30']]){const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change'));}document.getElementById('gloves').checked=true;document.getElementById('gloves').dispatchEvent(new Event('change'));document.getElementById('source-toggle').click();});
   await wait(p,()=>physicsLab.lab.s.warm>=1200);await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('monitor');document.querySelector('#window-layer [data-action="start"]').click();physicsLab.windows.close('monitor');});
   await wait(p,()=>!physicsLab.lab.s.running&&physicsLab.lab.s.elapsed>=30);await p.eval(()=>{physicsLab.open('record');document.getElementById('record-current').click();});
   assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),1,'acquisition survives closing monitor and is recordable');
   await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('samples');});await sleep(700);
   await click(p,await p.eval(()=>physicsLab.scene.projected('tweezers_0')));
   assert.equal(await p.eval(()=>physicsLab.scene.manipulation().selectedTool),'tweezers_0');
   await drag(p,await p.eval(()=>physicsLab.scene.projected('plate_Al_00')),await p.eval(()=>physicsLab.scene.projectWorld(physicsLab.scene.tray.clone().setY(.25))));
   assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),1,'physical tweezers place sample on tray');
   assert.equal(await p.eval(()=>physicsLab.scene.manipulation().held),null);
   await p.eval(()=>physicsLab.lab.act('thickness',{material:'Al',index:0,value:9.54}));
   await p.eval(()=>{physicsLab.open('monitor');document.querySelector('#window-layer [data-action="start"]').click();});await wait(p,()=>!physicsLab.lab.s.running&&physicsLab.lab.s.elapsed>=30);
   await p.eval(()=>{physicsLab.open('record');document.getElementById('record-current').click();});assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),2);
   assert.ok(await p.eval(()=>physicsLab.lab.s.records[1].rate<physicsLab.lab.s.records[0].rate),'sample attenuates measured peak');
   await p.eval(()=>{physicsLab.scene.home();physicsLab.open('monitor');physicsLab.windows.setRect(physicsLab.windows.windows.get('monitor').el,{left:15,top:30,width:710,height:590});physicsLab.open('record');physicsLab.windows.setRect(physicsLab.windows.windows.get('record').el,{left:745,top:85,width:660,height:570});});await sleep(650);
   await p.screenshot({path:out+'gamma-acquisition-record.png',format:'png'});
   await p.eval(()=>physicsLab.windows.closeAll());
   await p.goto(`${base}/lab.html?experiment=gamma`);await wait(p,()=>!!window.physicsLab);assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),2,'reload recovers raw measurements');
  }else{
   trace('Relativity instrument workflow');
   const probeStart=await p.eval(()=>physicsLab.scene.projected('probe'));await mouse(p,'mousePressed',probeStart.x,probeStart.y);
   await p.eval(()=>physicsLab.scene.renderer.domElement.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1})));
   const cameraBefore=await p.eval(()=>physicsLab.scene.camera.position.toArray());await drag(p,{x:40,y:200},{x:110,y:230});assert.notDeepEqual(await p.eval(()=>physicsLab.scene.camera.position.toArray()),cameraBefore,'cancelled instrument gesture restores camera controls');
   await p.eval(()=>physicsLab.scene.view('panel'));await sleep(700);
   const x=await p.eval(()=>physicsLab.lab.s.x);const probe=await p.eval(()=>physicsLab.scene.projected('probe'));
   await drag(p,probe,{x:probe.x-65,y:probe.y});assert.notEqual(await p.eval(()=>physicsLab.lab.s.x),x,'probe moves on model');
   await p.eval(()=>physicsLab.open('scale'));assert.ok((await p.eval(()=>physicsLab.windows.windows.get('scale').body.textContent)).includes(String(await p.eval(()=>physicsLab.lab.s.x))));
   await p.eval(()=>{physicsLab.windows.setRect(physicsLab.windows.windows.get('scale').el,{left:900,top:0,width:460,height:200});physicsLab.open('record');physicsLab.windows.setRect(physicsLab.windows.windows.get('record').el,{left:850,top:240,width:500,height:350});});
   const x2=await p.eval(()=>physicsLab.lab.s.x),point=await p.eval(()=>physicsLab.scene.projected('probe'));await drag(p,point,{x:point.x+25,y:point.y});
   assert.notEqual(await p.eval(()=>physicsLab.lab.s.x),x2,'nonmodal windows allow ongoing model manipulation');
  }
  await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.home();physicsLab.open('record');physicsLab.windows.setRect(physicsLab.windows.windows.get('record').el,{left:610,top:100,width:750,height:500});});await sleep(700);
  await p.screenshot({path:out+kind+'-record-window.png',format:'png'});
  for(const width of [768,390]){await p.setViewport({width,height:900});await sleep(300);const r=await p.eval(()=>{const e=physicsLab.windows.windows.get('record').bar.getBoundingClientRect();return{left:e.left,right:e.right,top:e.top,overflow:document.documentElement.scrollWidth>innerWidth};});assert.equal(r.overflow,false);assert.ok(r.left>=0&&r.right<=width+1&&r.top>=0);await p.screenshot({path:out+kind+'-'+width+'.png',format:'png'});}
  assert.deepEqual(p.consoleErrors,[]);report.push({experiment:kind,passed:true,checks:['real model screen','all window titlebar drags','floating instruments/tips/steps','compact and restore','minimize and taskbar restore','close/reopen layout','ordinary stacking','model manipulation','live readout','responsive bounds','no runtime exceptions']});await p.close();
 }
 writeFileSync(out+'browser.json',JSON.stringify({testedAt:new Date().toISOString(),base,results:report},null,2));console.log('PASS: browser window movement, stacking, closure, live readouts and direct 3D manipulation for both experiments.');
}finally{await browser.close();}

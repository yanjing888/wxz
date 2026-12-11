import {enterLaboratory} from './helpers/entry.mjs';
import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
import {THICKNESS} from '../src/physics.js';
const b=await Browser.launch();try{const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);await enterLaboratory(p);
const click=async a=>{for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...a,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});};
const set=async(id,value)=>p.eval(({id,value})=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));},{id,value});
const next=()=>p.eval(()=>document.getElementById('gamma-next-action').click());
const roi=async(lo,hi)=>{await set('roi-lo',lo);await set('roi-hi',hi);await p.eval(()=>document.getElementById('apply-roi').click());};
const acquire=async()=>{await next();assert.equal(await p.eval(()=>physicsLab.lab.s.running),true);await p.eval(()=>physicsLab.lab.tick(1));assert.equal(await p.eval(()=>physicsLab.lab.s.running),false);await roi(140,180);};
await next();await sleep(650);await click(await p.eval(()=>physicsLab.scene.projected('gloves')));assert.equal(await p.eval(()=>physicsLab.lab.s.gloves),true);
await next();await sleep(650);await click(await p.eval(()=>physicsLab.scene.projected('power')));assert.equal(await p.eval(()=>physicsLab.lab.s.power),true);
await next();await set('hv',600);await set('speed',120);await set('duration',120);await p.eval(()=>{for(let i=0;i<10;i++)physicsLab.lab.tick(1);});
await next();await sleep(650);await click(await p.eval(()=>physicsLab.scene.projected('computer')));assert.equal(await p.eval(()=>physicsLab.lab.s.computerOn),true);
assert.equal(await p.eval(()=>document.getElementById('source-toggle').hidden),true);assert.equal(await p.eval(()=>physicsLab.lab.ready().length),0);await acquire();
for(const [feature,lo,hi]of [['photopeak',140,180],['compton',105,122],['xray',7,23],['backscatter',35,65]]){await roi(lo,hi);await p.eval(f=>document.querySelector(`[data-feature=${f}]`).click(),feature);await p.eval(()=>document.getElementById('read-feature').click());}
assert.equal(await p.eval(()=>Object.keys(physicsLab.lab.s.features).length),4);await roi(140,180);await next();assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),1);
for(const material of ['Al','Cu','Pb']){
 if(material!=='Al'){await p.eval(()=>physicsLab.open('setup'));await set('gamma-material',material);await acquire();await next();}
 await next();await sleep(650);if(!await p.eval(()=>physicsLab.scene.manipulation().selectedTool))await click(await p.eval(()=>physicsLab.scene.projected('tweezers_0')));
 for(let i=0;i<THICKNESS[material].length;i++){
  const role=`plate_${material}_${String(i).padStart(2,'0')}`;await click(await p.eval(r=>physicsLab.scene.projected(r),role));assert.equal(await p.eval(()=>physicsLab.scene.manipulation().held?.role),role);
  const dest=await p.eval(()=>{const s=physicsLab.scene,t=s.tray.clone();t.y+=physicsLab.lab.s.plates.reduce((a,p)=>a+p.thickness*.001,0);return s.projectWorld(t);});await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',...dest});await click(dest);await sleep(250);assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),i+1);
  await next();assert.equal(await p.eval(()=>physicsLab.windows.isOpen('thickness')),true);await set('thickness-input',THICKNESS[material][i]);await p.eval(()=>document.getElementById('register-thickness').click());
  await acquire();const before=await p.eval(()=>physicsLab.lab.s.records.length);await p.eval(()=>document.getElementById('monitor-save').click());assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),before+1);
  await next();await sleep(650);
 }
 for(let i=THICKNESS[material].length-1;i>=0;i--){const role=`plate_${material}_${String(i).padStart(2,'0')}`;await click(await p.eval(r=>physicsLab.scene.projected(r),role));const dest=await p.eval(r=>physicsLab.scene.projectWorld(physicsLab.scene.rest.get(r).position.clone()),role);await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',...dest});await click(dest);await sleep(250);assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),i);}
 console.log('PASS full guided measurement:',material);
}
assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),27);await next();assert.equal(await p.eval(()=>physicsLab.windows.isOpen('analysis')),true);assert.equal(await p.eval(()=>Object.keys(physicsLab.lab.fits()).length),3);await p.screenshot({path:'verification/gamma-guided-complete-curves.png',format:'png'});
await next();await set('hv',0);await next();assert.equal(await p.eval(()=>physicsLab.lab.s.power),false);await next();await set('discussion','自动化验收输入：讨论统计误差、厚度和几何偏差；不是学生实验报告或教学成效。');assert.equal(await p.eval(()=>physicsLab.lab.checklist().filter(c=>!c.optional).every(c=>c.done)),true);
assert.deepEqual(p.consoleErrors,[]);console.log('PASS complete gamma UI workflow, actual 24 plate transfers plus 3 baselines, 4 features, three fits and safe shutdown; simulated clock accelerated through test API');await p.close();}finally{await b.close();}

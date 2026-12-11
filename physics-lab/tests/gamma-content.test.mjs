import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Lab} from '../src/lab-state.js';
import {Browser,sleep} from './helpers/browser.mjs';
const l=new Lab('gamma');assert.throws(()=>l.act('source'),/手套/);assert.equal(l.s.sourceOpen,false);assert.throws(()=>l.change('tweezers',true),/手套/);assert.throws(()=>l.act('thickness',{material:'Cu',index:0,value:3.14}),/手套/);
l.change('gloves',true);l.act('power');l.change('hv',600);l.act('source');assert.throws(()=>l.change('gloves',false),/手套已摘下/);assert.equal(l.s.glovesRemovedLock,false);l.change('gloves',true);l.act('source');
assert.throws(()=>l.act('start'),/预热/);l.change('speed',120);for(let i=0;i<10;i++)l.tick(1);
l.change('duration',120);l.act('start');l.tick(1);l.act('record');l.change('tweezers',true);l.act('add');l.act('start');l.tick(1);
const counts=JSON.stringify(l.s.counts);assert.throws(()=>l.act('record'),/尚未登记Al第1片/);assert.equal(JSON.stringify(l.s.counts),counts);
assert.throws(()=>l.act('thickness',{material:'Al',index:0,value:1}),/不一致/);l.act('thickness',{material:'Al',index:0,value:9.54});
l.change('smooth',false);assert.throws(()=>l.act('record'),/平滑/);assert.throws(()=>l.act('feature','photopeak'),/平滑/);
l.change('smooth',true);assert.equal(JSON.stringify(l.s.counts),counts);l.act('record');assert.equal(l.s.records[1].thicknessReadings[0].value,9.54);
// Old saved sessions cannot bypass protection just because the source flag was already true.
const old=structuredClone(l.s);old.gloves=false;old.thicknessReadings=undefined;delete old.thicknessReadings;
const recovered=new Lab('gamma',old);assert.throws(()=>recovered.act('remove'),/手套/);assert.throws(()=>recovered.act('start'),/手套/);assert.equal(recovered.s.records.length,2);for(const action of ['record','feature','resolution','calpoint','background'])assert.throws(()=>recovered.act(action,'photopeak'),/手套/);assert.equal(recovered.s.records.length,2);const bg=new Lab('gamma');bg.change('gloves',true);bg.change('source','BG');assert.throws(()=>bg.change('gloves',false),/手套已摘下/);assert.throws(()=>bg.act('start'),/手套/);
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
async function click(p,selector){const a=await p.eval(selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...a,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});await sleep(100);}
try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');
 for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(200);assert.ok(await p.eval(()=>!!window.physicsLab));assert.equal(await p.eval(()=>document.querySelectorAll('[data-window=lecture],#tip-source,iframe.embedded-lecture').length),0);assert.equal(await p.eval(async()=> (await fetch('assets/manuals/gamma.pdf')).status),404);
 assert.equal(await p.eval(()=>document.querySelectorAll('.gamma-measurements tbody tr[data-material]').length),0);
 await p.eval(()=>{physicsLab.open('setup');document.getElementById('source-toggle').click();});
 assert.equal(await p.eval(()=>physicsLab.lab.s.sourceOpen),false);
 assert.ok(await p.eval(()=>!document.querySelector('.operation-notice').hidden&&document.querySelector('.operation-notice p').textContent.includes('手套')));
 const rect=await p.eval(()=>{const r=document.querySelector('.operation-notice section').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};});assert.ok(Math.abs(rect.x-720)<2&&Math.abs(rect.y-480)<2);
 await p.screenshot({path:out+'gamma-central-prerequisite.png',format:'png'});await click(p,'.notice-dismiss');
 await p.eval(()=>{const l=physicsLab.lab;l.change('gloves',true);l.act('power');l.change('hv',600);l.change('speed',120);l.change('duration',120);l.act('source');for(let i=0;i<10;i++)l.tick(1);l.act('start');l.tick(1);l.act('record');l.change('tweezers',true);l.act('add');l.act('start');l.tick(1);physicsLab.open('record');document.getElementById('record-current').click();});
 assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),1);assert.ok((await p.eval(()=>document.querySelector('.operation-notice p').textContent)).includes('尚未登记'));
 const spectrum=await p.eval(()=>physicsLab.lab.s.counts);
 await click(p,'.notice-resolve');assert.equal(await p.eval(()=>physicsLab.windows.isOpen('thickness')),true);
 assert.ok((await p.eval(()=>document.getElementById('sample-thickness-label').textContent)).includes('9.54'));
 await p.eval(()=>{document.getElementById('thickness-input').value='9.54';});await click(p,'#register-thickness');
 assert.deepEqual(await p.eval(()=>physicsLab.lab.s.counts),spectrum);
 await p.eval(()=>{physicsLab.open('record');document.getElementById('record-current').click();});
 assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),2);
 const cells=await p.eval(()=>[...document.querySelectorAll('.gamma-measurements tbody tr[data-material]:last-child td')].map(x=>x.textContent));assert.deepEqual([cells[0],cells[1],cells[3],cells[4]],['Al','1','9.54','9.54']);
 const heads=await p.eval(()=>[...document.querySelectorAll('.gamma-measurements th')].map(x=>x.textContent));assert.equal(heads.length,5);assert.ok(heads.includes('材料类别'));
 await p.eval(()=>{physicsLab.workspace.compare();physicsLab.open('thickness');physicsLab.windows.setRect(physicsLab.windows.windows.get('thickness').el,{left:20,top:20,width:510,height:330});});await sleep(650);
 await p.screenshot({path:out+'gamma-content-records.png',format:'png'});
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('detector');});await sleep(650);
 const probe=await p.eval(()=>physicsLab.scene.projected('inspect_probe'));for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...probe,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});await sleep(150);
 assert.equal(await p.eval(()=>physicsLab.windows.isOpen('probe-info')),true,'clicking the physical probe explains the fixed geometry');
 assert.deepEqual(p.consoleErrors,[]);await p.close();
 writeFileSync(out+'gamma-content.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,checks:['gloves/source/removal guards','warm-up gate','smoothing gate without changing raw counts','required per-plate registration','central nonmodal prerequisite notice','PDF row table with material column','preserved spectra and historical records','fixed probe inspection']},null,2));
 console.log('PASS: gamma section V operation guards, central notice, thickness registration, PDF rows and fixed probe.');
}finally{await b.close();}

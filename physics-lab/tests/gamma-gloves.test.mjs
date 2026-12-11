import assert from 'node:assert/strict';
import {Lab} from '../src/lab-state.js';
import {Browser,sleep} from './helpers/browser.mjs';
const l=new Lab('gamma');assert.throws(()=>l.act('source'),/手套/);l.change('gloves',true);l.act('power');l.change('hv',600);l.change('speed',120);for(let i=0;i<10;i++)l.tick(1);l.act('source');l.change('duration',300);l.act('start');l.tick(1);
const counts=[...l.s.counts];assert.throws(()=>l.change('gloves',false),/手套已摘下/);assert.equal(l.s.running,false);assert.equal(l.s.sourceOpen,false);assert.equal(l.s.glovesRemovedLock,false);assert.deepEqual(l.s.counts,counts);
assert.throws(()=>l.change('speed',60),/未佩戴防护手套/);assert.throws(()=>l.act('computer'),/未佩戴防护手套/);
for(const action of ['start','source','add','remove','record','roi','thickness'].filter(a=>a!=='roi'))assert.throws(()=>l.act(action),/手套/);
const restored=new Lab('gamma',structuredClone(l.s));assert.equal(restored.s.glovesRemovedLock,false);restored.change('gloves',true);assert.throws(()=>restored.record(),/重新采集/);
const b=await Browser.launch();try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
 assert.equal(await p.eval(()=>!!document.getElementById('glove-status-toggle')),false);
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.focus('gloves');});await sleep(650);
 const clickGloves=async()=>{const a=await p.eval(()=>physicsLab.scene.projected('gloves'));await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',...a,button:'left',buttons:0,clickCount:1});await sleep(200);};
 await clickGloves();assert.equal(await p.eval(()=>physicsLab.lab.s.gloves),true);assert.ok((await p.eval(()=>getComputedStyle(physicsLab.scene.renderer.domElement).cursor)).includes('glove-cursor.svg'));
 await p.send('Input.dispatchMouseEvent',{type:'mousePressed',x:700,y:650,button:'right',buttons:2,clickCount:1});await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:700,y:650,button:'right',buttons:0,clickCount:1});await sleep(100);
 assert.equal(await p.eval(()=>document.querySelector('.glove-context-menu').hidden),false);await p.screenshot({path:'verification/gamma-gloves-context-menu.png',format:'png'});
 await p.eval(()=>document.querySelector('.glove-context-menu button').click());assert.equal(await p.eval(()=>physicsLab.lab.s.gloves),false);assert.equal(await p.eval(()=>document.querySelector('.notice-dismiss').hidden),false);
 await p.eval(()=>document.querySelector('.notice-dismiss').click());assert.equal(await p.eval(()=>document.querySelector('.operation-notice').hidden),true);
 await p.eval(()=>physicsLab.open('monitor'));assert.equal(await p.eval(()=>physicsLab.windows.isOpen('monitor')),true);
 await p.eval(()=>document.querySelector('[data-action=start]').click());assert.equal(await p.eval(()=>physicsLab.lab.s.running),false);assert.ok((await p.eval(()=>document.querySelector('.operation-notice p').textContent)).includes('手套'));
 await p.eval(()=>document.querySelector('.notice-resolve').click());assert.equal(await p.eval(()=>physicsLab.lab.s.gloves),false);await sleep(650);await clickGloves();assert.equal(await p.eval(()=>physicsLab.lab.s.gloves),true);assert.deepEqual(p.consoleErrors,[]);await p.close();
 console.log('PASS: contextual removal, dismissible warning, normal viewing permitted, protected operations blocked, rewear requires model click');
}finally{await b.close();}

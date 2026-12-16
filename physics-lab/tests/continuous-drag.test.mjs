import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
const browser=await Browser.launch();
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
try{
 for(const kind of ['relativity','gamma']){
  const p=await browser.newPage({width:1440,height:960});
  await p.goto('http://127.0.0.1:8767/lab.html?experiment='+kind);
  for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
  await p.eval(()=>physicsLab.windows.closeAll());
  const start=await p.eval(()=>{const r=physicsLab.scene.renderer.domElement.getBoundingClientRect();return {x:r.left+40,y:r.top+80};});
  await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...start,button:'left',buttons:1,clickCount:1});
  const poses=[];
  for(let i=1;i<=5;i++){
   await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:start.x+i*14,y:start.y+i*4,buttons:1});
   // Cross multiple state/render ticks while the same mouse press remains active.
   await sleep(160);poses.push(await p.eval(()=>physicsLab.scene.camera.position.toArray()));
  }
  await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:start.x+70,y:start.y+20,button:'left',buttons:0,clickCount:1});
  for(let i=1;i<poses.length;i++)assert.ok(distance(poses[i-1],poses[i])>.002,kind+' must keep moving during a held drag');
  if(kind==='relativity'){
   await p.eval(()=>{physicsLab.scene.view('panel');});await sleep(650);
   const probe=await p.eval(()=>physicsLab.scene.projected('probe'));
   await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...probe,button:'left',buttons:1,clickCount:1});
   const initialX=await p.eval(()=>physicsLab.lab.s.x);const xs=[];
   for(let i=1;i<=4;i++){await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:probe.x-i*10,y:probe.y,buttons:1});await sleep(160);xs.push(await p.eval(()=>physicsLab.lab.s.x));}
   await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:probe.x-40,y:probe.y,button:'left',buttons:0,clickCount:1});
   assert.ok(xs.every(x=>x===initialX),'red detector must not be a drag handle');
   await p.eval(()=>physicsLab.open('scale'));
   assert.equal(await p.eval(()=>document.getElementById('rail-position')),null);
   assert.equal(await p.eval(()=>document.getElementById('menu-scale')),null);
   assert.ok(Math.abs(await p.eval(()=>physicsLab.scene.pointerReading())-initialX)<1e-4,'read-only ruler must match detector');
   await p.eval(()=>physicsLab.windows.closeAll());
   await p.eval(()=>{try{physicsLab.lab.act('cover');}catch{}});await sleep(200);
   const locked=await p.eval(()=>physicsLab.scene.camera.position.toArray());
   await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...start,button:'left',buttons:1,clickCount:1});
   await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:start.x+60,y:start.y+20,buttons:1});await sleep(200);
   await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:start.x+60,y:start.y+20,button:'left',buttons:0,clickCount:1});
   assert.ok(distance(locked,await p.eval(()=>physicsLab.scene.camera.position.toArray()))>.002,'open cover must allow observation drag');
   const beforeZoom=await p.eval(()=>physicsLab.scene.camera.position.toArray());
   await p.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:start.x,y:start.y,deltaX:0,deltaY:100});await sleep(200);
   assert.ok(distance(beforeZoom,await p.eval(()=>physicsLab.scene.camera.position.toArray()))>.002,'open cover must allow zoom');
   const state=await p.eval(()=>{const l=physicsLab.lab,x=l.s.x;let blocked=false;try{l.change('x',25);}catch{blocked=true;}return {blocked,x,after:l.s.x,cover:l.s.cover};});
   assert.equal(state.blocked,true);assert.equal(state.after,state.x);assert.equal(state.cover,false);
   await p.eval(()=>physicsLab.scene.view('bench'));await sleep(650);
   assert.equal(await p.eval(()=>document.querySelector('[data-view=bench]').disabled),false);
  }
  assert.deepEqual(p.consoleErrors,[]);await p.close();console.log('PASS continuous held drag:',kind);
 }
}finally{await browser.close();}

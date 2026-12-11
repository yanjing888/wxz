import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const out=fileURLToPath(new URL('../verification/',import.meta.url));
import {Browser,sleep} from './helpers/browser.mjs';
const b=await Browser.launch(),checks=[];
try{const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<120&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('top');});await sleep(650);
const anchor=await p.eval(()=>physicsLab.scene.projected('material_sheet'));checks.push({stage:'top',point:anchor});assert.ok(anchor.y>60&&anchor.y<898);
for(let i=0;i<50;i++){await p.send('Input.dispatchMouseEvent',{type:'mouseWheel',...anchor,deltaX:0,deltaY:-90});await sleep(60);const state=await p.eval(()=>({point:physicsLab.scene.projected('material_sheet'),camera:physicsLab.scene.camera.position.toArray(),popup:physicsLab.windows.isOpen('material-sheet')}));checks.push({stage:i,...state});assert.equal(state.popup,false);assert.ok(Math.hypot(state.point.x-anchor.x,state.point.y-anchor.y)<10,'cursor surface must remain visible under pointer while zooming');assert.ok(state.camera[1]>0,'camera must stay above the desk while viewing paper');}
await p.screenshot({path:out+'paper-wheel-close.png',format:'png'});
await p.eval(()=>physicsLab.scene.view('material-sheet'));await sleep(650);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('material-sheet')),false);const point=await p.eval(()=>physicsLab.scene.projected('material_sheet'));assert.ok(Math.abs(point.x-720)<2);await p.screenshot({path:out+'paper-straight-close.png',format:'png'});assert.deepEqual(p.consoleErrors,[]);
writeFileSync(out+'paper-navigation.json',JSON.stringify({passed:true,checks},null,2));console.log('PASS: paper stays under cursor through 50 wheel zooms; camera above desk; paper view centered without popup.');await p.close();}finally{await b.close();}


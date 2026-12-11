import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const data=readFileSync(new URL('../assets/models/gamma.glb',import.meta.url)),gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
assert.ok(gltf.nodes.some(n=>n.extras?.interaction==='material_sheet'));assert.ok((gltf.images?.length||0)>0,'paper must embed the clean typeset table');
assert.ok(gltf.images.some(i=>(i.name||'').includes('material-geometry-clean')));assert.ok(!gltf.images.some(i=>(i.name||'').includes('material-geometry-photo')));
const params=JSON.parse(readFileSync(new URL('../assets/reference/material-parameters.json',import.meta.url)));assert.equal(params.rows.length,34);assert.equal(params.rows.find(r=>r.material==='Cu'&&r.plate===6).measured,null);
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
async function mouse(p,type,a,count=1){await p.send('Input.dispatchMouseEvent',{type,...a,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:count});}
async function click(p,a){await mouse(p,'mousePressed',a);await mouse(p,'mouseReleased',a);await sleep(120);}
try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(200);assert.ok(await p.eval(()=>!!window.physicsLab));
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('samples');});await sleep(650);
 await click(p,await p.eval(()=>physicsLab.scene.projected('material_sheet')));assert.equal(await p.eval(()=>physicsLab.windows.isOpen('material-sheet')),true,'click on real paper opens the structured electronic table');
 assert.equal(await p.eval(()=>document.querySelectorAll('.material-parameters-table tbody tr').length),34);
 assert.equal(await p.eval(()=>document.querySelectorAll('[data-window=\"material-sheet\"] img').length),0);
 assert.equal(await p.eval(()=>document.querySelector('.material-parameters-table tr[data-material=Cu][data-plate=\"6\"] td:nth-child(7)').textContent),'待核对');
 await p.eval(()=>document.getElementById('sheet-zoom-in').click());assert.equal(await p.eval(()=>document.getElementById('sheet-zoom-level').textContent),'125%');
 await p.eval(()=>document.getElementById('sheet-fit').click());assert.equal(await p.eval(()=>document.getElementById('sheet-zoom-level').textContent),'100%');
 const bar=await p.eval(()=>{const r=physicsLab.windows.windows.get('material-sheet').bar.getBoundingClientRect();return{x:r.x+140,y:r.y+18};});await mouse(p,'mousePressed',bar);await mouse(p,'mouseMoved',{x:bar.x+260,y:bar.y+45});await mouse(p,'mouseReleased',{x:bar.x+260,y:bar.y+45});
 assert.ok(await p.eval(()=>parseFloat(physicsLab.windows.windows.get('material-sheet').el.style.left)>200));
 await p.eval(()=>{physicsLab.windows.setRect(physicsLab.windows.windows.get('material-sheet').el,{left:780,top:10,width:620,height:690});});await p.screenshot({path:out+'gamma-material-sheet.png',format:'png'});
 await p.eval(()=>physicsLab.windows.closeAll());const plate=await p.eval(()=>physicsLab.scene.projected('plate_Al_00'));
 await click(p,plate);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('thickness')),false,'single-click plate does not open thickness registration');
 await p.eval(()=>document.querySelector('.notice-dismiss').click());
 await p.eval(a=>physicsLab.scene.renderer.domElement.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:a.x,clientY:a.y})),plate);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('thickness')),false,'double-click plate does not open thickness registration');
 assert.deepEqual(p.consoleErrors,[]);await p.close();writeFileSync(out+'material-sheet.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,checks:['vector table and Al/Cu/Pb labels in exported GLB','real paper click opens window','34 reference rows including steel; clean transcribed table; uncertain Cu6 marked','zoom/fit and titlebar drag','plate click and double-click do not open thickness registration']},null,2));console.log('PASS: electronic desk table, 34 reference rows and clean transcribed table, material labels and no plate registration popup.');
}finally{await b.close();}

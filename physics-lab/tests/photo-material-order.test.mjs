import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const meta=JSON.parse(readFileSync(new URL('../assets/models/gamma.json',import.meta.url)));assert.deepEqual(meta.materialOrder,['Fe','Al','Pb','Cu']);
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
async function mouse(p,type,a){await p.send('Input.dispatchMouseEvent',{type,...a,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});}
async function click(p,a){await mouse(p,'mousePressed',a);await mouse(p,'mouseReleased',a);await sleep(150);}
async function drag(p,a,z){await mouse(p,'mousePressed',a);for(let i=1;i<=15;i++)await mouse(p,'mouseMoved',{x:a.x+(z.x-a.x)*i/15,y:a.y+(z.y-a.y)*i/15});await mouse(p,'mouseReleased',z);await sleep(180);}
try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(200);assert.ok(await p.eval(()=>!!window.physicsLab));
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('samples');physicsLab.lab.change('gloves',true);});await sleep(650);
 const positions=await p.eval(()=>Object.fromEntries(['Fe','Al','Pb','Cu'].map(m=>[m,physicsLab.scene.rest.get(`plate_${m}_00`).position.x])));assert.ok(positions.Fe<positions.Al&&positions.Al<positions.Pb&&positions.Pb<positions.Cu);
 await click(p,await p.eval(()=>physicsLab.scene.projected('tweezers_0')));
 for(const material of ['Cu','Pb']){
  const role=`plate_${material}_00`;
  await drag(p,await p.eval(role=>physicsLab.scene.projected(role),role),await p.eval(()=>physicsLab.scene.projectWorld(physicsLab.scene.tray.clone())));
  assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),1);assert.equal(await p.eval(()=>physicsLab.lab.s.plates[0].material),material);
  await drag(p,await p.eval(role=>physicsLab.scene.projected(role),role),await p.eval(role=>physicsLab.scene.projectWorld(physicsLab.scene.rest.get(role).position.clone()),role));
  assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),0);assert.equal(await p.eval(()=>physicsLab.scene.manipulation().held),null);
 }
 await p.screenshot({path:out+'gamma-material-order.png',format:'png'});assert.deepEqual(p.consoleErrors,[]);await p.close();
 writeFileSync(out+'photo-material-order.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,order:['Al','Pb','Cu'],positions,checks:['source/GLB order','real Cu placement and return','real Pb placement and return','material identity retained']},null,2));console.log('PASS: photographic Al/Pb/Cu order and actual Cu/Pb tweezer placement/return.');
}finally{await b.close();}

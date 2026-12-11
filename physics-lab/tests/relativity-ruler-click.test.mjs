import {enterLaboratory} from './helpers/entry.mjs';
import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
const b=await Browser.launch();
try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);await enterLaboratory(p);
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('panel');});await sleep(700);
 const points=await p.eval(async()=>{const T=await import('three'),s=physicsLab.scene,plate=s.roles.get('scale').find(o=>o.name.includes('标尺银灰'));if(!plate)throw Error('Missing ruler backing hit target');const box=new T.Box3().setFromObject(plate);return [.14,.33,.58,.82].map(t=>s.projectWorld(new T.Vector3(box.min.x+(box.max.x-box.min.x)*t,(box.min.y+box.max.y)/2,box.max.z+.00001)));});
 const x=await p.eval(()=>physicsLab.lab.s.x);
 for(const a of points){await p.eval(()=>physicsLab.windows.closeAll());await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',...a,button:'left',buttons:0,clickCount:1});await sleep(200);assert.equal(await p.eval(()=>physicsLab.windows.isOpen('scale')),true,'blank ruler backing must open reading');assert.equal(await p.eval(()=>physicsLab.lab.s.x),x);}
 assert.equal(await p.eval(()=>!!document.getElementById('rail-position')),false);assert.equal(await p.eval(()=>!!document.getElementById('menu-scale')),false);assert.deepEqual(p.consoleErrors,[]);console.log('PASS ruler surface clicks open read-only readings at four positions');await p.close();
}finally{await b.close();}

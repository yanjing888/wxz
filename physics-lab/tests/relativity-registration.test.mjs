import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Lab} from '../src/lab-state.js';
import {Browser,sleep} from './helpers/browser.mjs';
const meta=JSON.parse(readFileSync(new URL('../assets/models/relativity.json',import.meta.url)));
const hash=createHash('sha256').update(readFileSync(new URL('../assets/models/relativity.glb',import.meta.url))).digest('hex').slice(0,16);
assert.equal(meta.assetRevision,hash);assert.equal(meta.mountAlignment.revision,'R9');
assert.deepEqual(meta.mountAlignment.leftBlockRangeCm,[0,7.5]);assert.deepEqual(meta.mountAlignment.rightBlockRangeCm,[39.5,47]);
const old=new Lab('relativity').s;old.x=42;old.counts[100]=17;old.records=[{x:42,ch:100}];old.snapshot={x:42};
const restored=new Lab('relativity',old);assert.equal(restored.s.x,35.5);assert.deepEqual(restored.s.records,old.records);assert.deepEqual(restored.s.counts,old.counts);assert.deepEqual(restored.s.snapshot,old.snapshot);assert.equal(restored.s.spectrumSafetyValid,false);
const browser=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
try{
 const p=await browser.newPage({width:1500,height:1000});await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');
 for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
 const loaded=await p.eval(()=>performance.getEntriesByType('resource').map(r=>r.name).find(n=>n.includes('relativity.glb')));
 assert.ok(loaded.endsWith('?v='+hash));
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.lab.change('x',30);});await sleep(200);
 const capture=await p.eval(async()=>{const {OrthographicCamera}=await import('./vendor/three.module.js'),s=physicsLab.scene,aspect=s.renderer.domElement.width/s.renderer.domElement.height,w=.68,h=w/aspect,cam=new OrthographicCamera(-w/2,w/2,h/2,-h/2,.01,10);cam.position.set(-.46,.60,1.15);cam.lookAt(-.46,.115,-.055);cam.updateMatrixWorld();s.renderer.render(s.scene,cam);return s.renderer.domElement.toDataURL('image/png').split(',')[1];});
 writeFileSync(out+'relativity-r9-registration.png',Buffer.from(capture,'base64'));
 assert.deepEqual(p.consoleErrors,[]);await p.close();
 writeFileSync(out+'relativity-registration-browser.json',JSON.stringify({passed:true,assetRevision:hash,loaded,oldMeasurementsPreserved:true,geometryProof:meta.registration},null,2));
 console.log('PASS: browser loaded exact R9 asset hash, ruler intervals checked; out-of-range saved pose restored without deleting spectrum or measurements.');
}finally{await browser.close();}

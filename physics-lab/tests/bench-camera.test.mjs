import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Browser,sleep} from './helpers/browser.mjs';
import {enterLaboratory} from './helpers/entry.mjs';
const b=await Browser.launch(),report={};try{for(const kind of ['gamma','relativity']){
 const proof=JSON.parse(readFileSync(`verification/${kind}-compact-bay.json`,'utf8'));assert.equal(proof.benchAndApparatusUnchanged,true);assert.ok(proof.roomWidthM<5.1&&proof.roomDepthM<3.6);
 const p=await b.newPage({width:1440,height:960});await p.goto(`http://127.0.0.1:8767/lab.html?experiment=${kind}`);for(let i=0;i<150&&!await p.eval(()=>!!window.physicsLab?.scene);i++)await sleep(100);await enterLaboratory(p);
 await p.eval(()=>physicsLab.windows.closeAll());await p.screenshot({path:`verification/${kind}-bench-default.png`,format:'png'});
 const role=kind==='gamma'?'hv':'computer';await p.eval(role=>physicsLab.scene.focus(role),role);await sleep(650);
 const wheel=async(deltaY)=>{const pt=await p.eval(r=>physicsLab.scene.projected(r),role);await p.send('Input.dispatchMouseEvent',{type:'mouseWheel',...pt,deltaX:0,deltaY});await sleep(18);};
 const poses=[];for(let i=0;i<75;i++){await wheel(-120);if(i%10===0)poses.push(await p.eval(()=>physicsLab.scene.camera.position.toArray()));}
 const clearance=await p.eval(async r=>{const T=await import('three'),s=physicsLab.scene,box=new T.Box3();for(const m of s.roles.get(r))box.expandByObject(m);return box.distanceToPoint(s.camera.position);},role);
 assert.ok(clearance<.02,'must pass old 3.5cm orbit stop and reach detail view');
 assert.ok(await p.eval(()=>physicsLab.scene.camera.position.toArray().every(Number.isFinite)));
 await p.screenshot({path:`verification/${kind}-wheel-detail.png`,format:'png'});
 const close=await p.eval(()=>physicsLab.scene.camera.position.toArray());for(let i=0;i<16;i++)await wheel(120);
 const away=await p.eval(()=>physicsLab.scene.camera.position.toArray());assert.ok(Math.hypot(...close.map((v,i)=>away[i]-v))>.2,'wheel out must retreat from close view');
 assert.deepEqual(p.consoleErrors,[]);report[kind]={clearanceMeters:clearance,poses,wheelOutRetreat:Math.hypot(...close.map((v,i)=>away[i]-v)),benchPreserved:true};await p.close();console.log('PASS compact room, close default view, continuous cursor dolly/detail and reverse:',kind,clearance);
}writeFileSync('verification/bench-camera.json',JSON.stringify(report,null,2));}finally{await b.close();}

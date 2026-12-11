import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const browser=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
try{
 const p=await browser.newPage({width:1500,height:1000});
 await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');
 for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
 assert.ok(await p.eval(()=>!!window.physicsLab));
 await p.eval(()=>physicsLab.windows.closeAll());
 const results=[];
 for(const x of [35,16,22,35.5,35]){
  await p.eval(x=>{physicsLab.lab.change('x',x);},x);await sleep(150);
  const r=await p.eval(()=>{
   const cable=physicsLab.scene.scene.getObjectByName('probe-signal-cable'),g=cable.geometry,a=g.attributes.position,n=g.parameters.radialSegments+1;
   function ring(k){const v=[0,0,0];for(let i=0;i<n-1;i++){v[0]+=a.getX(k*n+i)/(n-1);v[1]+=a.getY(k*n+i)/(n-1);v[2]+=a.getZ(k*n+i)/(n-1);}return v;}
   return {x:physicsLab.lab.s.x,pointer:physicsLab.scene.pointerReading(),start:ring(0),end:ring(g.parameters.tubularSegments),minHeight:Math.min(...Array.from({length:a.count},(_,i)=>a.getY(i))),cables:physicsLab.scene.scene.children.filter(o=>o.name==='probe-signal-cable').length};
  });
  const expected=[-.695+x*.01,.137,.158];
  assert.ok(r.start.every((v,i)=>Math.abs(v-expected[i])<1e-5),'cable must meet physical tail socket');
  assert.ok(r.end.every((v,i)=>Math.abs(v-[-.414,.037,.117][i])<1e-5),'termination remains inside existing base slot');
  assert.ok(r.minHeight>.030,'cable stays above table, terminating through base slot');
  assert.equal(r.cables,1);assert.ok(Math.abs(r.pointer-x)<1e-4);results.push(r);
  if([16,35.5].includes(x)){await p.eval(()=>physicsLab.scene.view('panel'));await sleep(650);await p.screenshot({path:out+`relativity-cable-${x}.png`,format:'png'});}
 }
 await p.eval(()=>physicsLab.scene.view('top'));await sleep(650);await p.screenshot({path:out+'relativity-r7-top.png',format:'png'});
 assert.deepEqual(p.consoleErrors,[]);await p.close();
 writeFileSync(out+'relativity-cable.json',JSON.stringify({passed:true,results},null,2));
 console.log('PASS: cable meets probe socket and fixed base entry throughout bidirectional travel, one continuous mesh above base, ruler reading synchronized.');
}finally{await browser.close();}

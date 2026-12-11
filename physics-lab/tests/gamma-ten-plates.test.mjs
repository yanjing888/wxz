import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
import {THICKNESS} from '../src/physics.js';
for(const [m,n]of Object.entries({Fe:10,Al:7,Pb:7,Cu:10}))assert.equal(THICKNESS[m].length,n);
const b=await Browser.launch();try{const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('samples');physicsLab.lab.change('gloves',true);});await sleep(700);
const mouse=async(type,a)=>p.send('Input.dispatchMouseEvent',{type,...a,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
const click=async a=>{await mouse('mousePressed',a);await mouse('mouseReleased',a);};
const drag=async(a,z,shot=false)=>{await mouse('mousePressed',a);for(let i=1;i<=6;i++)await mouse('mouseMoved',{x:a.x+(z.x-a.x)*i/6,y:a.y+(z.y-a.y)*i/6});if(shot){await sleep(100);await p.screenshot({path:'verification/gamma-tray-drop-target.png',format:'png'});}await mouse('mouseReleased',z);await sleep(250);};
await click(await p.eval(()=>physicsLab.scene.projected('tweezers_0')));
for(const m of ['Fe','Al','Pb','Cu']){
 for(let i=0;i<THICKNESS[m].length;i++){const role=`plate_${m}_${String(i).padStart(2,'0')}`;await drag(await p.eval(r=>physicsLab.scene.projected(r),role),await p.eval(()=>{const s=physicsLab.scene,t=s.tray.clone();t.y+=physicsLab.lab.s.plates.reduce((a,p)=>a+p.thickness*.001,0);return s.projectWorld(t);}),m==='Al'&&i===0);if(await p.eval(()=>physicsLab.lab.s.plates.length)!==i+1)console.log(await p.eval(role=>({held:physicsLab.scene.manipulation(),hint:document.getElementById('part-hint').textContent,notice:document.querySelector('.operation-notice p').textContent,rolePoint:physicsLab.scene.projected(role),toolPoint:physicsLab.scene.projected('tweezers_0')}),role));assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),i+1,`place ${role} by dropping on visible tray`);assert.equal(await p.eval(()=>physicsLab.scene.manipulation().held),null);}
 for(let i=THICKNESS[m].length-1;i>=0;i--){const role=`plate_${m}_${String(i).padStart(2,'0')}`;await drag(await p.eval(r=>physicsLab.scene.projected(r),role),await p.eval(r=>physicsLab.scene.projectWorld(physicsLab.scene.rest.get(r).position.clone()),role));assert.equal(await p.eval(()=>physicsLab.lab.s.plates.length),i);}
 console.log('PASS all inventory drags and returns:',m);
}
assert.deepEqual(p.consoleErrors,[]);await p.close();}finally{await b.close();}

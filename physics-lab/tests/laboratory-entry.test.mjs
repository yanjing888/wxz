import assert from 'node:assert/strict';
import {referenceRoom} from './helpers/reference-room.mjs';
import {Browser,sleep} from './helpers/browser.mjs';
const b=await Browser.launch();try{
for(const kind of ['gamma','relativity']){
 const p=await b.newPage({width:1440,height:960});await p.goto(`http://127.0.0.1:8767/lab.html?experiment=${kind}`);
 for(let i=0;i<160&&!await p.eval(()=>!!window.physicsLab?.entrance);i++)await sleep(100);
 assert.equal(await p.eval(()=>physicsLab.entrance.state),'rules','precautions open automatically');
 assert.equal(await p.eval(()=>document.querySelectorAll('.admission-dialog input,.admission-dialog select,.admission-dialog textarea').length),0,'reading layout has no form fields');
 assert.equal(await p.eval(()=>document.getElementById('open-laboratory-door')),null);
 assert.equal(await p.eval(()=>[...physicsLab.scene.roles.keys()].some(k=>k.startsWith('lab_door')||k==='lab_entry_frame')),false,'door and front facade removed from export');
 const start=Date.now(),before=await p.eval(()=>physicsLab.lab.s.sessionSeconds);
 await sleep(600);assert.equal(await p.eval(()=>physicsLab.lab.s.sessionSeconds),before);
 await p.screenshot({path:b.outputDir+`${kind}-admission.png`,format:'png'});
 await p.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await p.eval(()=>document.getElementById('enter-laboratory').click());assert.equal(await p.eval(()=>physicsLab.entrance.inside),false);
 assert.equal(await p.eval(()=>document.getElementById('enter-laboratory').disabled),true);
 for(let i=0;i<90&&await p.eval(()=>document.getElementById('enter-laboratory').disabled);i++)await sleep(200);
 assert.ok(Date.now()-start>9000,'real 10 second countdown tested');
 await p.eval(()=>document.getElementById('enter-laboratory').click());assert.equal(await p.eval(()=>physicsLab.entrance.inside),true);await sleep(650);
 assert.equal(await p.eval(()=>document.querySelector('.menubar').inert),false);
 await p.eval(()=>physicsLab.windows.closeAll());await p.screenshot({path:b.outputDir+`${kind}-formula-room-overview.png`,format:'png'});
 await p.eval(()=>physicsLab.scene.camera.position.set(-2.7,1.7,4.4));await sleep(250);await p.screenshot({path:b.outputDir+`${kind}-formula-room-wide.png`,format:'png'});
 await p.eval(()=>physicsLab.scene.home());await sleep(650);const board=await p.eval(()=>physicsLab.scene.projected('lecture_board'));for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,...board,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});await sleep(650);await p.screenshot({path:b.outputDir+`${kind}-formula-board-close.png`,format:'png'});
 const {room,nodes,formulaSource}=referenceRoom(kind);
 assert.equal(room.entryDoor,false);
 assert.ok(nodes.some(n=>n.name.startsWith('lecture_board_WEB_ROOM7_Chalk')));
 assert.ok(formulaSource.includes(kind==='gamma'?'ln(I/I':'pc'));
 if(kind==='gamma'){await p.eval(()=>physicsLab.open('monitor'));await p.eval(()=>document.querySelector('[data-action=start]').click());assert.equal(await p.eval(()=>document.querySelector('.operation-notice').dataset.severity),'critical');}
 assert.deepEqual(p.consoleErrors,[]);await p.close();console.log('PASS automatic admission/10 seconds/no door/formula room:',kind);
}
const p=await b.newPage({width:390,height:844});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<160&&!await p.eval(()=>!!window.physicsLab?.entrance);i++)await sleep(100);await p.screenshot({path:b.outputDir+'admission-390.png',format:'png'});
assert.equal(await p.eval(()=>{const r=document.querySelector('.admission-dialog').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}),true);await p.close();console.log('PASS mobile reading layout and instrument protection retained');
}finally{await b.close();}

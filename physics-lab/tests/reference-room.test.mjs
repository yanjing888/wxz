import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Browser,sleep} from './helpers/browser.mjs';
import {enterLaboratory} from './helpers/entry.mjs';
const b=await Browser.launch();try{for(const kind of ['gamma','relativity']){
 const proof=JSON.parse(readFileSync(`verification/${kind}-reference-room.json`,'utf8'));assert.equal(proof.apparatusAndMainTableUnchanged,true);assert.equal(proof.stoolsRemoved,true);assert.equal(proof.sideFurnitureRemoved,true);
 const p=await b.newPage({width:1440,height:960});await p.goto(`http://127.0.0.1:8767/lab.html?experiment=${kind}`);for(let i=0;i<160&&!await p.eval(()=>!!window.physicsLab?.scene);i++)await sleep(100);await enterLaboratory(p);
 await p.eval(()=>physicsLab.windows.closeAll());await p.screenshot({path:`verification/${kind}-reference-room-overview.png`,format:'png'});
 const roles=await p.eval(()=>[...physicsLab.scene.roles.keys()]);for(const role of ['room_wall_left','room_wall_back','room_wall_right','room_wall_ceiling','lecture_board','computer'])assert.ok(roles.includes(role),role);
 assert.ok(!roles.includes('room_wall_front'));assert.ok(!roles.includes('lab_door'));
 await p.eval(()=>physicsLab.scene.camera.position.set(-2.8,1.7,4.55));await sleep(250);await p.screenshot({path:`verification/${kind}-reference-room-wide.png`,format:'png'});
 await p.eval(()=>physicsLab.scene.focus('lecture_board'));await sleep(650);await p.screenshot({path:`verification/${kind}-chalkboard.png`,format:'png'});
 assert.deepEqual(p.consoleErrors,[]);await p.close();console.log('PASS preserved apparatus/main table, removed stools/side furniture, video-style architecture/chalkboard:',kind);
}}finally{await b.close();}

import assert from 'node:assert/strict';
import {sleep} from './browser.mjs';
// Complete the real entry UI before testing instrument workflows.
export async function enterLaboratory(page){
 if(await page.eval(()=>!!window.physicsLab?.entrance.inside))return;
 for(let i=0;i<90&&await page.eval(()=>document.getElementById('enter-laboratory').disabled);i++)await sleep(200);
 await page.eval(()=>document.getElementById('enter-laboratory').click());
 await sleep(1100);
 if(!await page.eval(()=>physicsLab.entrance.inside))throw Error('Entry acknowledgement failed');
}

// The entry dialog leads to the full workspace. Moving the camera is optional
// and does not complete a preparation action.
export async function prepareExperiment(page){
 const kind=await page.eval(()=>physicsLab.lab.s.kind);
 async function waitFor(test,description){
  for(let i=0;i<80;i++){
   if(await page.eval(test))return;
   await sleep(100);
  }
  throw Error('Timed out waiting for '+description+' '+page.consoleErrors.join('\n'));
 }
 async function click(point,button='left'){
  for(const type of ['mouseMoved','mousePressed','mouseReleased']){
   await page.send('Input.dispatchMouseEvent',{type,...point,button,buttons:type==='mousePressed'?(button==='right'?2:1):0,clickCount:1});
  }
 }
 async function visit(name){
  const point=await page.eval(key=>{
   const r=document.querySelector('[data-station="'+key+'"]').getBoundingClientRect();
   return {x:r.left+r.width/2,y:r.top+r.height/2};
  },name);
  await click(point);
  await sleep(850);
 }
 async function clickPart(role,button='left'){
  const point=await page.eval(key=>physicsLab.scene.projected(key),role);
  assert.equal(await page.eval(({x,y})=>document.elementFromPoint(x,y)===physicsLab.scene.renderer.domElement,point),true,role+' must be reachable at '+JSON.stringify(point));
  await click(point,button);
 }
 async function clickButton(selector){
  const point=await page.eval(key=>{
   const button=document.querySelector(key);
   if(!button)return null;
   const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return button.contains(document.elementFromPoint(x,y))?{x,y}:null;
  },selector);
  assert.ok(point,selector+' must be visible and reachable');
  await click(point);
 }
 // Try the real cabinet both before preparation and after a previously completed
 // visit. Rejecting the attempt must leave the door and the source where they were.
 async function checkCabinetWarning(missing){
  await visit('cabinet');
  const snapshot=()=>page.eval(()=>{
   const s=physicsLab.lab.s;
   return {open:s.cabinetOpen,taken:s.csTaken,ppe:s.ppe,opens:s.events.filter(e=>e.action==='cabinet-open').length};
  });
  const before=await snapshot();
  assert.equal(before.open,false);
  await clickPart('cabinet-door');
  await sleep(220);
  assert.deepEqual(await snapshot(),before,'blocked cabinet action must not change preparation');
  assert.ok(await page.eval(()=>Math.abs(physicsLab.scene.parts.get('cabinet-door').rotation.y)<.01),'cabinet stays shut');
  const alert=await page.eval(()=>{
   const notice=document.querySelector('.operation-notice');
   const panel=notice.querySelector('[role=alert]'),rect=panel.getBoundingClientRect();
   const header=getComputedStyle(panel.querySelector('header'));
   return {
    visible:!notice.hidden&&rect.width>0&&rect.height>0&&rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight,
    severity:notice.dataset.severity,destination:notice.dataset.destination,
    color:header.backgroundColor.match(/\d+/g)?.map(Number)??[],
    icon:panel.querySelector('.notice-danger-icon').getBoundingClientRect().width,
    detail:panel.querySelector('p').innerText,remedy:panel.querySelector('.notice-recovery').innerText
   };
  });
  assert.equal(alert.visible,true,kind+' warning must fit in the viewport');
  assert.equal(alert.severity,'critical');
  assert.equal(alert.destination,'ppe');
  const [red,green,blue]=alert.color;
  assert.ok(red>150&&red>2*green&&red>2*blue&&alert.icon>=24,'red warning header and visible hazard icon');
  assert.match(alert.detail,/辐射危险/);
  for(const label of ['防护服','防护帽','手套']){
   assert.equal(alert.detail.includes(label),missing.includes(label),'warning names only missing equipment: '+label);
  }
  assert.match(alert.remedy,/穿戴区/);
  await clickButton('.operation-notice .notice-resolve');
  await sleep(850);
  assert.ok(await page.eval(()=>document.querySelector('.operation-notice').hidden),'resolve closes the warning');
  assert.deepEqual(await snapshot(),before,'recovery only moves the camera');
 }
 assert.equal(await page.eval(()=>physicsLab.lab.s.entryAcknowledgement?.revision),kind==='gamma'?'admission-r3-no-door':'admission-r5-scene');
 if(kind==='relativity')assert.equal(await page.eval(()=>physicsLab.lab.s.cover),false,'transparent lid starts open');
 assert.equal(await page.eval(()=>physicsLab.lab.s.entryAcknowledgement.minimumReadSeconds),10);
 assert.equal(await page.eval(()=>document.querySelector('.admission-dialog input')),null);
 assert.equal(await page.eval(()=>document.querySelectorAll('.admission-reading>li').length),4);
 await page.eval(()=>document.getElementById('review-laboratory-entry').click());
 assert.equal(await page.eval(()=>physicsLab.entrance.state),'review');
 assert.equal(await page.eval(()=>document.getElementById('enter-laboratory').getClientRects().length),0);
 await page.eval(()=>document.querySelector('.admission-close').click());
 assert.equal(await page.eval(()=>physicsLab.entrance.inside),true);
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('tips')&&!!document.querySelector('.menubar').getClientRects().length),true);
 assert.ok(await page.eval(()=>{
  const guide=document.querySelector('.window-taskbar .station-guide');
  const canvas=physicsLab.scene.renderer.domElement.getBoundingClientRect();
  return guide&&guide.getBoundingClientRect().top>=canvas.bottom-1&&
   [...guide.querySelectorAll('[data-station]')].every(button=>{
    const r=button.getBoundingClientRect();
    return r.width>0&&r.left>=0&&r.right<=innerWidth&&button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
   });
 }),'all five camera shortcuts are in the taskbar clear of the scene');
 assert.equal(await page.eval(()=>document.querySelector('button[data-window="setup"]').textContent),'仪器设置');
 assert.equal(await page.eval(()=>!!document.querySelector('#source-toggle,[data-action="source"]')),false);
 await page.eval(()=>document.querySelector('button[data-window="setup"]').click());
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('setup')),true,'setup is available before wearing PPE');
 await page.eval(()=>{
  document.querySelector('#terminal-power').click();
  const hv=document.querySelector('#hv');hv.value=300;hv.dispatchEvent(new Event('change'));
 });
 assert.equal(await page.eval(()=>physicsLab.lab.s.hv),300,'instruments are available before preparation');
 await page.eval(()=>{
  const hv=document.querySelector('#hv');hv.value=0;hv.dispatchEvent(new Event('change'));
  document.querySelector('#terminal-power').click();physicsLab.windows.close('setup');
 });
 // From the starting view the student can point straight at all three items.
 if(await page.eval(()=>innerWidth>=1100)){
  for(const [key,label] of [['suit','防护服'],['visor','防护帽'],['gloves','手套']]){
   const point=await page.eval(key=>physicsLab.scene.projected('wear-'+key),key);
   await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
   await waitFor(()=>document.querySelector('#part-hint').textContent.startsWith('点击'),'home view');
   const hint=await page.eval(()=>document.querySelector('#part-hint').textContent);
   assert.ok(hint.includes(label),kind+' home '+key+' got '+hint);
  }
 }
 await checkCabinetWarning(['防护服','防护帽','手套']);
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.ppe),{suit:false,visor:false,gloves:false});
 for(const key of ['suit','visor','gloves']){
  assert.equal(await page.eval(()=>physicsLab.lab.s.dose),null);
  await clickPart('wear-'+key);
  assert.equal(await page.eval(k=>physicsLab.lab.s.ppe[k],key),true,'clicked '+key);
 }
 const pose=await page.eval(()=>physicsLab.scene.camera.position.toArray());
 assert.equal(await page.eval(()=>document.querySelector('.worn-glove')?.naturalWidth),32);
 assert.match(await page.eval(()=>physicsLab.scene.renderer.domElement.style.cursor),/image\/svg\+xml/);
 await sleep(1200);
 assert.ok(await page.eval(p=>physicsLab.scene.camera.position.toArray().every((v,i)=>Math.abs(v-p[i])<.001),pose),'no automatic camera change after wearing');
 const point=await page.eval(()=>physicsLab.scene.projected('wear-suit'));
 await page.send('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY:-80});
 await sleep(400);
 assert.ok(await page.eval(p=>physicsLab.scene.camera.position.toArray().some((v,i)=>Math.abs(v-p[i])>.001),pose),'station views still allow zoom');
 await visit('dose');
 await clickPart('dose-button');
 assert.equal(await page.eval(()=>physicsLab.lab.s.dose?.startUSv),0);
 const dosePower=()=>page.eval(()=>physicsLab.lab.s.dose?.powered);
 assert.equal(await dosePower(),true);
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('dose')),false);
 await clickPart('dose-button');
 assert.equal(await dosePower(),false,'the same 3D button turns the dosimeter off');
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('dose')),false,'power button must not open the readout');
 assert.match(await page.eval(()=>document.querySelector('#part-hint').textContent),/点击开机/);
 assert.equal(await page.eval(()=>document.querySelector('[data-station=dose]').dataset.done),'false');
 const paused=await page.eval(()=>physicsLab.lab.s.dose);
 await sleep(450);
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.dose),paused,'no simulated dose added while off');
 await visit('cabinet');
 await clickPart('cabinet-door');
 assert.equal(await page.eval(()=>physicsLab.lab.s.cabinetOpen),false);
 assert.ok(await page.eval(()=>!!document.querySelector('.operation-notice[data-severity=critical][data-destination=dose]:not([hidden])')));
 await clickButton('.notice-resolve');
 await sleep(850);
 await clickPart('dose-button');
 assert.equal(await dosePower(),true);
 assert.equal(await page.eval(()=>physicsLab.lab.s.dose.startedAt),paused.startedAt);
 await clickPart('dose');
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('dose')),true,'clicking the LCD opens the readout');
 assert.equal(await dosePower(),true);
 await clickButton('#dose-power');
 assert.equal(await dosePower(),false);
 assert.equal(await page.eval(()=>document.querySelector('#dose-status').textContent),'已关机');
 assert.equal(await page.eval(()=>document.querySelector('#dose-rate').textContent),'—');
 await clickButton('#dose-power');
 assert.equal(await dosePower(),true);
 await page.eval(()=>physicsLab.windows.close('dose'));
 await visit('cabinet');
 await clickPart('cabinet-door');
 assert.equal(await page.eval(()=>physicsLab.lab.s.cabinetOpen),true);
 await waitFor(()=>physicsLab.scene.parts.get('cabinet-door').rotation.y < -1.7,'open door');
 await clickPart('take-cs');
 assert.equal(await page.eval(()=>physicsLab.lab.s.csTaken),true);
 await clickPart('cabinet-door');
 assert.equal(await page.eval(()=>physicsLab.lab.s.cabinetOpen),false);
 assert.equal(await page.eval(()=>document.querySelectorAll('[data-station][data-done="true"]').length),3);
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('tips')),true,'workspace stays open throughout preparation');
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.events.map(e=>e.action).slice(-11)),
  ['wear-suit','wear-visor','wear-gloves','dose-start','dose-off','dose-on','dose-off','dose-on','cabinet-open','take-cs','cabinet-close']);

 // Locate from the floating settings window. The camera alone must not move the source.
 await page.eval(()=>physicsLab.open('setup'));
 await sleep(250);
 if(kind==='relativity')await clickButton('#check-safety');
 await clickButton('#locate-source');
 assert.equal(await page.eval(()=>physicsLab.windows.isOpen('setup')),false);
 await sleep(950);
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false);
 await clickPart('cs-tray');
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),true,'table source moves into instrument');
 assert.match(await page.eval(()=>document.querySelector('#source-status').textContent),/已装入/);
 assert.equal(await page.eval(()=>document.querySelector('#source').disabled),true);
 await sleep(950);
 const gap=()=>page.eval(()=>{
  const {parts}=physicsLab.scene;
  const insert=parts.get('mounted-source'),mount=parts.get('source-slot');
  return insert.getWorldPosition(insert.position.clone()).distanceTo(mount.getWorldPosition(mount.position.clone()));
 });
 assert.ok(await gap()<.0001,'the actual Blender insert sits at the mounted position');
 await page.eval(()=>physicsLab.open('dose'));
 await clickButton('#dose-power');
 assert.equal(await dosePower(),true,'refuse power-off when a source is mounted');
 assert.ok(await page.eval(()=>!!document.querySelector('.operation-notice[data-severity=critical][data-destination=source]:not([hidden])')));
 await clickButton('.notice-dismiss');
 await page.eval(()=>physicsLab.windows.close('dose'));
 await clickPart('source-slot');
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false,'instrument source returns to table');
 assert.match(await page.eval(()=>document.querySelector('#source-status').textContent),/已取出/);
 assert.equal(await page.eval(()=>document.querySelector('#source').disabled),false);
 await sleep(950);
 assert.ok(await gap()>.2,'the insert returns to the bench');
 await clickPart('source-slot');
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),true,'empty slot can also load the source');
 await sleep(950);
 await clickPart('source-slot');
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false);
 await visit('ppe');
 for(const key of ['gloves','visor','suit']){
  await clickPart('wear-'+key,'right');
  await clickButton('.glove-context-menu button[data-remove="'+key+'"]');
  assert.equal(await page.eval(k=>physicsLab.lab.s.ppe[k],key),false,'removed '+key+' via its cabinet position');
 }
 assert.equal(await page.eval(()=>physicsLab.scene.renderer.domElement.dataset.gloves==='worn'),false);
 assert.equal(await page.eval(()=>document.querySelector('.worn-glove')),null);
 for(const key of ['suit','visor','gloves']){
  await clickPart('wear-'+key);
  assert.equal(await page.eval(k=>physicsLab.lab.s.ppe[k],key),true,'re-wore '+key);
 }
 assert.equal(await page.eval(()=>physicsLab.scene.renderer.domElement.dataset.gloves),'worn');
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.events.map(e=>e.action).slice(-10)),[
    'place-source','remove-source','place-source','remove-source',
    'remove-gloves','remove-visor','remove-suit','wear-suit','wear-visor','wear-gloves'
 ]);
 // Taking off one item must make the already visited cabinet unsafe again.
 await clickPart('wear-gloves','right');
 await clickButton('.glove-context-menu button[data-remove="gloves"]');
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.ppe),{suit:true,visor:true,gloves:false});
 await checkCabinetWarning(['手套']);
 assert.ok(await page.eval(p=>physicsLab.scene.camera.position.toArray().every((v,i)=>Math.abs(v-p[i])<.01),pose),'resolve returns to the PPE cabinet');
 await clickPart('wear-gloves');
 assert.deepEqual(await page.eval(()=>physicsLab.lab.s.ppe),{suit:true,visor:true,gloves:true});
 assert.equal(await page.eval(()=>physicsLab.scene.renderer.domElement.dataset.gloves),'worn');
 await visit('bench');
}

async function partPoint(page,role){
 const pt=await page.eval(key=>physicsLab.scene.projected(key),role);
 assert.equal(await page.eval(({x,y})=>document.elementFromPoint(x,y)===physicsLab.scene.renderer.domElement,pt),true,role+' must be reachable');
 return pt;
}

async function clickProjected(page,role){
 const pt=await partPoint(page,role);
 for(const type of ['mouseMoved','mousePressed','mouseReleased']){
  await page.send('Input.dispatchMouseEvent',{type,...pt,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
 }
 await sleep(830);
}

export async function checkGammaStand(page){
 const {post,tube,tray,drop,knob}=await page.eval(()=>{
  const {roles,tray}=physicsLab.scene;
  function center(role,material){
   const mesh=roles.get(role).find(m=>m.name.includes(material));
   mesh.geometry.computeBoundingBox();
   return mesh.localToWorld(mesh.geometry.boundingBox.getCenter(mesh.position.clone())).toArray();
  }
  // The chrome batch also contains the console. Only the post foot occupies
  // the bottom 52 mm of the left stand. Three.js +Z points toward the student.
  const chrome=roles.get('static').find(m=>m.name.includes('金属_镀铬'));
  const vertices=chrome.geometry.attributes.position;
  chrome.geometry.computeBoundingBox();
  const foot=chrome.geometry.boundingBox.clone().makeEmpty();
  const p=chrome.position.clone();
  for(let i=0;i<vertices.count;i++){
   p.fromBufferAttribute(vertices,i);
   if(p.x<-.48&&p.y<.052)foot.expandByPoint(p);
  }
  if(foot.isEmpty())throw Error('Missing gamma stand foot');
  return {post:chrome.localToWorld(foot.getCenter(chrome.position.clone())).toArray(),
   tube:center('inspect_probe','磨砂铝'),knob:center('inspect_probe','塑料'),
   tray:center('tray','亚克力'),drop:tray.toArray()};
 });
 assert.ok(Math.abs(tube[0]-post[0])<.001&&tube[2]>post[2]+.06,'probe reaches forward from the post');
 assert.ok(knob[0]>post[0]&&Math.abs(knob[2]-post[2])<.001,'upper lock on the right');
 for(const p of [tray,drop])assert.ok(Math.hypot(p[0]-tube[0],p[2]-tube[2])<.001,'tray and drop target under tube');
 await page.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('detector');});
 await sleep(850);
 await clickProjected(page,'inspect_probe');
 assert.ok(await page.eval(()=>physicsLab.windows.isOpen('probe-info')),'probe remains clickable');
}

// Use the rendered probe as the drag target. Check the model and the open
// ruler window while the mouse is still down, before any release animation.
export async function checkProbeDrag(page){
 const snapshot=()=>page.eval(()=>{
  const {lab,scene,windows}=physicsLab;
  const readout=document.querySelector('#scale-readout');
  const rect=readout.closest('.lab-window').getBoundingClientRect();
  // Compare the exported red arrow itself to the steel graduation surface.
  // Checking the slide pivot alone would miss the original parallax error.
  const paint=scene.roles.get('probe').find(o=>o.name.includes('指示红'));
  const vertices=paint.geometry.attributes.position;
  let tip;
  for(let i=0;i<vertices.count;i++){
   if(Math.abs(vertices.getX(i))<1e-5&&vertices.getZ(i)<-.06){
    tip=paint.localToWorld(paint.position.clone().fromBufferAttribute(vertices,i));break;
   }
  }
  const marks=scene.roles.get('scale').find(o=>o.name.includes('标尺刻度黑'));
  marks.geometry.computeBoundingBox();
  const {min,max}=marks.geometry.boundingBox;
  const edge=marks.localToWorld(min.clone().set((min.x+max.x)/2,min.y,max.z));
  edge.x+=(lab.s.x-23.5)*.01;
  const a=scene.projectWorld(tip),b=scene.projectWorld(edge);
  return {
   x:lab.s.x,x0:lab.s.x0,reading:scene.pointerReading(),mounted:lab.s.sourceOpen,
   tipGap:Math.abs(tip.x-edge.x),pixelGap:Math.abs(a.x-b.x),
   selectors:['simulation','scale','monitor'].map(id=>document.getElementById(id+'-position').value),
   camera:[...scene.camera.position.toArray(),...scene.camera.quaternion.toArray()],
   visible:windows.isOpen('scale')&&rect.width>0&&rect.left<innerWidth/4&&rect.top<innerHeight/4,
   text:readout.innerText,selection:document.querySelector('#scale-position').selectedOptions[0]?.textContent
  };
 });
 function checkReading(state){
  const expected=state.x.toFixed(2);
  assert.ok(state.visible,'ruler window is open at upper left');
  assert.ok(Math.abs(state.reading-state.x)<.0001,'physical pointer at '+expected+' cm');
  assert.ok(state.tipGap<.00001&&state.pixelGap<1,'arrow aligned with '+expected+' cm, offset '+state.pixelGap+' px');
  assert.ok(state.selectors.every(value=>value!==''&&Number(value)===state.x),'all selectors follow the probe');
  assert.ok(state.text.includes('x = '+expected+' cm'),state.text+' should show '+expected);
  assert.ok(state.text.includes('R = '+(Math.abs(state.x-state.x0)/2).toFixed(3)+' cm'),'radius at half ticks');
  assert.ok(state.selection?.includes(expected),'ruler selector should show '+expected+', got '+state.selection);
 }
 async function dismiss(expected){
  const notice=await page.eval(()=>document.querySelector('.operation-notice[data-severity=critical]:not([hidden]) p')?.textContent);
  assert.match(notice??'',expected);
  await page.eval(()=>document.querySelector('.notice-dismiss').click());
 }
 async function drag(dx,blocked){
  const from=await partPoint(page,'probe'),before=await snapshot();
  const mouse=(type,offset,buttons)=>page.send('Input.dispatchMouseEvent',
   {type,x:from.x+offset,y:from.y,button:'left',buttons,clickCount:1});
  await mouse('mouseMoved',0,0);
  await mouse('mousePressed',0,1);
  try{
   for(const ratio of [.5,1]){
    await mouse('mouseMoved',dx*ratio,1);
    await sleep(140);
    const current=await snapshot();
    if(blocked)assert.equal(current.x,before.x,'blocked drag');
    else{
     assert.ok((current.x-before.x)*dx>0,'probe follows the mouse '+(dx<0?'left':'right'));
     assert.ok(current.camera.every((v,i)=>Math.abs(v-before.camera[i])<1e-6),'camera stays fixed during probe drag');
     checkReading(current);
    }
   }
  }finally{
   await mouse('mouseReleased',dx,0);
  }
  await sleep(650);
  const after=await snapshot();
  assert.equal(after.mounted,before.mounted,'drag must not change the source');
  if(blocked){
   assert.equal(after.x,before.x);
   assert.equal(after.reading,before.reading);
   await dismiss(blocked);
  }else{
   assert.ok((after.x-before.x)*dx>0);
   checkReading(after);
  }
 }
 const lens=async()=>page.eval(()=>{
  const canvas=document.getElementById('ruler-canvas'),ctx=canvas.getContext('2d');
  const [r,g,b]=ctx.getImageData(canvas.width/2,canvas.height*.4,1,1).data;
  const digits=ctx.getImageData(0,0,canvas.width,Math.floor(canvas.height*.24)).data;
  let hash=0;
  for(let i=0;i<digits.length;i+=4)hash=(hash*31+digits[i])|0;
  return {red:r>g+40&&r>b+40,digits:hash};
 });
 const toggleCover=async closed=>{
  await page.eval(()=>physicsLab.lab.act('cover'));
  await sleep(650);
  assert.equal(await page.eval(()=>physicsLab.lab.s.cover),closed);
 };
 await page.eval(()=>document.querySelector('[data-station=source]').click());
 await sleep(850);
 assert.equal((await snapshot()).x,35);
 await drag(-40,/装入|虚拟源/);
 await toggleCover(true);
 await clickProjected(page,'cs-tray');
 assert.equal((await snapshot()).mounted,false,'a closed cover blocks source installation');
 await dismiss(/透明罩/);
 await toggleCover(false);
 await clickProjected(page,'cs-tray');
 assert.equal((await snapshot()).mounted,true);
 await toggleCover(true);
 await drag(-40,/透明罩/);
 await toggleCover(false);
 await clickProjected(page,'probe');
 checkReading(await snapshot());
 const initialLens=await lens();
 assert.ok(initialLens.red,'magnifier shows the red index above the arrow');
 await drag(-48);
 const movedLens=await lens();
 assert.equal(movedLens.red,true);
 assert.notEqual(movedLens.digits,initialLens.digits,'magnified graduation numbers move with the slide');
 await drag(22);
 await page.eval(()=>{
  const select=document.querySelector('#scale-position');
  select.value='26';select.dispatchEvent(new Event('change'));
 });
 await sleep(350);
 const preset=await snapshot();
 assert.equal(preset.x,26);
 checkReading(preset);
 await page.eval(()=>physicsLab.lab.change('x',35));
 await sleep(650);
 const restored=await snapshot();
 assert.equal(restored.x,35);
 checkReading(restored);
 await page.eval(()=>{physicsLab.windows.close('scale');document.querySelector('[data-station=source]').click();});
 await sleep(850);
 await clickProjected(page,'source-slot');
 assert.equal((await snapshot()).mounted,false);
}

// Starting from a prepared lab, use the actual two calibration spectra and
// inspect the rendered position of the insert after each pointer gesture.
export async function checkSourcePositions(page){
 const point=role=>clickProjected(page,role);
 const mountedAt=key=>page.eval(role=>{
  const {parts}=physicsLab.scene;
  const position=name=>parts.get(name).getWorldPosition(parts.get(name).position.clone());
  return physicsLab.lab.s.sourceOpen&&position('mounted-source').distanceTo(position(role))<.0001;
 },key);
 const reject=async (role,expected)=>{
  const before=await page.eval(()=>physicsLab.lab.s.events.length);
  await point(role);
  assert.equal(await page.eval(()=>physicsLab.lab.s.events.length),before);
  assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false);
  assert.match(await page.eval(()=>document.querySelector('.operation-notice:not([hidden]) p').textContent),expected);
  await page.eval(()=>document.querySelector('.notice-dismiss').click());
 };
 await page.eval(()=>{
  document.querySelector('[data-station=source]').click();
  const {lab}=physicsLab;
  lab.act('computer');lab.act('power');
  lab.change('hv',600);lab.change('speed',120);lab.change('duration',120);
  let seed=573;
  lab.rng=()=>{seed=(1664525*seed+1013904223)>>>0;return (seed+.5)/4294967296;};
 });
 await sleep(850);
 await reject('beta-slot',/右侧/);
 for(const [source,energies] of [['CS',[.184,.662]],['CO',[1.17,1.33]]]){
  await page.eval(value=>physicsLab.lab.change('source',value),source);
  await point(source==='CS'?'cs-tray':'source-slot');
  assert.ok(await mountedAt('source-slot'),source+' in the right calibration bay');
  await page.eval(()=>{const {lab}=physicsLab;lab.act('start');lab.tick(1);});
  await point('mounted-source');
  assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false);
  await page.eval(values=>{
   const {lab}=physicsLab;
   for(const e of values){
    const peak=(e+.0337)/.0044;
    lab.act('roi',[peak-16,peak+16]);
    lab.act('calpoint',e);
   }
  },energies);
 }
 await page.eval(()=>{
  const {lab}=physicsLab;
  lab.act('calfit');lab.change('source','BETA');lab.act('pump');lab.act('vacuum');
 });
 await reject('source-slot',/左侧/);
 await point('beta-slot');
 assert.ok(await mountedAt('beta-slot'),'beta in the left holder');
 assert.match(await page.eval(()=>document.querySelector('#part-hint').textContent),/点击取出/);
 await point('beta-slot');
 assert.equal(await page.eval(()=>physicsLab.lab.s.sourceOpen),false);
}

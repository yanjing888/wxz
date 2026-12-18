import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Check the GLBs actually shipped to students. Opening the root staging GLB
// alone would miss regressions in either of the independent packages.
const poses=[];
for(const kind of ['gamma','relativity']){
  const base=new URL('../'+kind+'/assets/models/'+kind,import.meta.url);
  const glb=readFileSync(new URL(base.href+'.glb'));
  const meta=JSON.parse(readFileSync(new URL(base.href+'.json')));
  assert.equal(meta.assetRevision,createHash('sha256').update(glb).digest('hex').slice(0,16));
  const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  const nodes=doc.nodes;
  const reachable=new Set();
  function walk(id){
    assert.ok(!reachable.has(id),'no cycles or repeated children');
    reachable.add(id);
    for(const child of nodes[id].children||[])walk(child);
  }
  for(const id of doc.scenes[doc.scene].nodes)walk(id);
  assert.equal(reachable.size,nodes.length);
  const station=name=>nodes.find(n=>n.extras?.station===name);
  const part=role=>{
    const matches=nodes.filter(n=>n.name==='PART_'+role&&n.extras?.interaction===role);
    assert.equal(matches.length,1,kind+' '+role);
    const rig=matches[0];
    assert.ok(rig.children.some(i=>nodes[i].mesh!=null),'missing modeled surface '+role);
    return rig;
  };
  const belongs=(parent,child)=>assert.ok(parent.children.includes(nodes.indexOf(child)));
  const locker=station('ppe'),cabinet=station('cabinet'),meter=station('dose');
  assert.equal(meta.roomEnvironment.preparation,'Blender V6');
  assert.ok(!nodes.some(n=>['入口墙垛','入口内墙','墙面开关座','开关面板','开关面板.001'].includes(n.name)),kind+' open front');
  assert.ok(nodes.some(n=>n.extras?.interaction==='room_wall_right')&&nodes.some(n=>n.extras?.interaction==='lecture_board'),kind+' retains the blackboard wall');
  assert.ok(Math.abs(locker.translation[0])<.65&&locker.translation[2]<-3,'in front of workbench');
  assert.deepEqual(locker.rotation||[0,0,0,1],[0,0,0,1],'facing the student');
  assert.ok(cabinet.translation[0]<-3&&cabinet.translation[2]<-3,'rear corner');
  assert.ok(Math.abs(meter.translation[0])<1&&Math.abs(meter.translation[2])<.5,'on the bench');
  for(const key of ['suit','visor','gloves']){
    for(const prefix of ['wear','bay','worn'])belongs(locker,part(prefix+'-'+key));
  }
  belongs(cabinet,part('take-cs'));
  belongs(part('take-cs'),part('mounted-source'));
  const mount=part('source-slot');
  assert.equal(station('source'),mount);
  const labels=nodes.map(n=>n.extras?.isotope).filter(Boolean).sort();
  assert.deepEqual(labels,kind==='gamma'?['CS']:['BETA','CO','CS','NA']);
  const [x,y,z]=mount.translation;
  if(kind==='gamma'){
    assert.ok(Math.abs(x-meta.plateCenter[0])<.001&&Math.abs(z+meta.plateCenter[1])<.001);
    assert.ok(y>.036&&y<meta.plateCenter[2],'below the absorber tray');
  }else{
    const beta=part('beta-slot');
    assert.equal(station('beta'),beta);
    assert.ok(x>.48&&x<.537&&y>.133&&y<.195&&z<-.04&&z>-.116,'right calibration bay');
    const [bx,by,bz]=beta.translation;
    const {zeroWorldX,worldPerCM}=meta.ruler;
    assert.ok(Math.abs((bx-zeroWorldX)/worldPerCM-8)<.001,'beta source aligned with the 8 cm reference');
    assert.ok(by>.13&&bz<-.057&&bz>-.117&&bx<x,'separate left beta slot');
  }
  assert.ok(part('cs-tray').translation[2]>.18);
  belongs(cabinet,part('cabinet-door'));
  belongs(meter,part('dose-button'));
  assert.ok(part('cabinet-door').extras.openDegrees<-90);
  assert.ok(!nodes.some(n=>n.name==='PART_gloves'),'no second pair on desktop');
  for(const display of ['paper','lcd']){
    const n=nodes.find(n=>n.extras?.display===display);
    belongs(meter,n);
    assert.ok(doc.meshes[n.mesh].primitives[0].attributes.TEXCOORD_0!=null);
  }
  if(kind==='relativity')belongs(part('cover'),nodes.find(n=>n.extras?.interaction==='cover-grip'));
  poses.push([cabinet,meter,part('wear-suit'),part('wear-visor'),part('wear-gloves')].map(n=>[n.translation,n.rotation]));
}
assert.deepEqual(poses[0],poses[1]);
console.log('PASS: shipped V6 model hierarchy, forward-facing return bays, source mounts, door hinge and meter UVs.');

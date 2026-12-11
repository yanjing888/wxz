import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Lab} from '../src/lab-state.js';
import {N,THICKNESS,regress,pcMeV,relEnergy,classicalEnergy,correctAl,correctPlastic,detectorEnergy,muMM,equivalentB,interpolate,analyseROI,response} from '../src/physics.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
let seed=945823;const rng=()=>{seed=(1664525*seed+1013904223)>>>0;return(seed+.5)/4294967296;};
function setup(kind){const lab=new Lab(kind);lab.rng=rng;if(kind==='gamma')lab.change('gloves',true);lab.act('power');if(kind==='relativity')lab.act('check-safety');lab.change('hv',600);lab.change('speed',120);return lab;}
function acquire(lab,duration=120){lab.change('duration',duration);lab.act('start');for(let i=0;i<Math.ceil(duration/120);i++)lab.tick(1);assert.equal(lab.s.running,false);near(lab.s.elapsed,duration);}
function roi(lab,center,width=18){lab.act('roi',[Math.round(center-width),Math.round(center+width)]);}
near(regress([0,1,2],[2,5,8]).b,3);near(pcMeV(.079,28,8),2.3683604182);
assert.ok(relEnergy(2)<classicalEnergy(2));near(correctPlastic(correctAl(detectorEnergy(1.5))),1.5);
assert.ok(muMM('Pb')>muMM('Cu')&&muMM('Cu')>muMM('Al'));
near(equivalentB(Array.from({length:33},(_,i)=>[Math.PI*i/32,.079])),.079);
near(interpolate([[14,.7],[16,.9],[18,1.1]],15),.8);assert.throws(()=>interpolate([[14,.7],[16,.9]],19));
const rel=setup('relativity');assert.throws(()=>rel.act('start'),/虚拟源/);rel.act('source');
acquire(rel);roi(rel,(.662+.0337)/.0044);rel.act('calpoint',.662);
roi(rel,(.184+.0337)/.0044,16);rel.act('calpoint',.184);
rel.act('source');rel.change('source','CO');rel.act('source');acquire(rel);
roi(rel,(1.170+.0337)/.0044,16);rel.act('calpoint',1.170);
roi(rel,(1.330+.0337)/.0044,16);rel.act('calpoint',1.330);rel.act('calfit');
near(rel.s.calibration.b,.0044,.00005);near(rel.s.calibration.a,-.0337,.005);
rel.act('source');rel.change('source','BETA');assert.throws(()=>rel.act('source'),/真空/);
rel.act('pump');rel.act('vacuum');rel.act('source');
for(const x of [16,17,19,21,23,24.5,26]){
  rel.change('x',x);acquire(rel);const center=(detectorEnergy(relEnergy(pcMeV(.079,x)),rel.s.correction)+.0337)/.0044;roi(rel,center,20);rel.act('record');
  const r=rel.s.records.at(-1);near(r.em,relEnergy(r.pc),.015);assert.ok(r.dEm>0);near(r.es,correctPlastic(r.em,rel.s.correction));assert.ok(r.dEs>0);
}
assert.equal(rel.s.records.length,7);assert.equal(rel.fits().length,4);
const snapshot=JSON.stringify(rel.s.records[0]);rel.change('x',25);assert.equal(JSON.stringify(rel.s.records[0]),snapshot);
rel.act('start');assert.throws(()=>rel.change('x',24),/停止/);assert.throws(()=>rel.act('pump'),/停止/);rel.act('stop');
rel.change('method','equivalent');assert.throws(()=>rel.act('record'),/采集|净峰|ROI/);
rel.importData({source:'automated test constant field (not instrument measurement)',fieldSamples:Array.from({length:33},(_,i)=>[Math.PI*i/32,.079])});
acquire(rel);roi(rel,(detectorEnergy(relEnergy(pcMeV(.079,25)),rel.s.correction)+.0337)/.0044,20);rel.act('record');assert.equal(rel.s.records.at(-1).method,'equivalent');
rel.change('x',24);acquire(rel);roi(rel,(detectorEnergy(relEnergy(pcMeV(.079,24)),rel.s.correction)+.0337)/.0044,20);assert.throws(()=>rel.act('record'),/不属于/);
rel.change('fine',1.1);assert.equal(rel.s.calibration,null);assert.equal(rel.s.calPoints.length,0);
const recovered=new Lab('relativity',JSON.parse(JSON.stringify(rel.s)));assert.equal(recovered.s.running,false);assert.equal(recovered.s.records.length,8);
assert.throws(()=>new Lab('gamma',{version:1,kind:'gamma',counts:[NaN]}));
const gamma=setup('gamma');gamma.change('gloves',true);gamma.act('source');assert.throws(()=>gamma.act('start'),/预热/);
for(let i=0;i<10;i++)gamma.tick(1);assert.ok(gamma.s.warm>=1200);
assert.throws(()=>gamma.act('add'),/镊子/);gamma.change('tweezers',true);
for(const material of ['Fe','Al','Cu','Pb']){
  gamma.change('material',material);
  for(let i=0;i<=THICKNESS[material].length;i++){
    if(i){gamma.act('thickness',{material,index:i-1,value:THICKNESS[material][i-1]});gamma.act('add');}acquire(gamma,240);roi(gamma,(.662+.0337)/.0044,20);gamma.act('record');
  }
  while(gamma.s.plates.length)gamma.act('remove');
}
assert.equal(gamma.s.records.length,38);
for(const [m,f]of Object.entries(gamma.fits()))near(-f.b,muMM(m),.002);
const raw=response({...gamma.cfg(),sourceOpen:true}).map(v=>v*100),before=analyseROI(raw,140,180,100,false),after=analyseROI(raw,140,180,100,true);near(before.net,after.net);
gamma.change('lower',180);const threshold=response({...gamma.cfg(),sourceOpen:true});assert.equal(threshold[158],0);
for(const kind of ['gamma','relativity']){
  const data=readFileSync(new URL(`../assets/models/${kind}.glb`,import.meta.url));
  const length=data.readUInt32LE(12),json=JSON.parse(data.subarray(20,20+length).toString());
  assert.equal(json.scenes.length,1);assert.ok(json.nodes.every(n=>n.extras?.interaction),'Every exported node must have semantic metadata, with no source scene duplicates');
  assert.ok(json.nodes.length<200);assert.ok(json.nodes.some(n=>n.extras.interaction==='scope'));assert.ok(json.nodes.some(n=>n.extras.interaction==='environment'));assert.ok(json.nodes.some(n=>n.name?.startsWith('PART_')));
}
console.log('PASS: physical relations, four-peak calibration, seven-position beta workflow, frozen snapshots, gain invalidation, imported field guards, all 38 gamma thickness measurements, attenuation fits, raw-area invariance, recovery, and separated GLB semantics.');

import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Lab} from '../src/lab-state.js';
import {REL_RAIL} from '../src/instrument-config.js';
import {AL_CORRECTION,PLASTIC_CORRECTION,CU_EXAMPLE_THICKNESS} from '../src/lecture-tables.js';
import {correctAl,correctPlastic,detectorEnergy,pcMeV,relEnergy,sum,THICKNESS} from '../src/physics.js';
import {Browser,sleep} from './helpers/browser.mjs';
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
for(const [ek,e0]of AL_CORRECTION)near(correctAl(ek,'table'),e0);
for(const [exit,incident]of PLASTIC_CORRECTION)near(correctPlastic(exit,'table'),incident);
assert.throws(()=>correctPlastic(.35,'table'),/不外推/);assert.throws(()=>correctAl(2,'table'),/不外推/);
for(const e of [.45,.7,1,1.4,1.65])near(correctPlastic(correctAl(detectorEnergy(e,'table'),'table'),'table'),e);
near(sum(THICKNESS.Cu),29.12);assert.deepEqual(THICKNESS.Cu,CU_EXAMPLE_THICKNESS);
const gm=JSON.parse(readFileSync(new URL('../assets/models/gamma.json',import.meta.url)));assert.deepEqual(gm.sampleThickness.Cu,CU_EXAMPLE_THICKNESS);
const rm=JSON.parse(readFileSync(new URL('../assets/models/relativity.json',import.meta.url)));for(const k of Object.keys(REL_RAIL).filter(k=>k!=='zeroWorldX'))near(rm.ruler[k],REL_RAIL[k]);
const railLab=new Lab('relativity');railLab.change('x',16);railLab.change('x',35.5);assert.throws(()=>railLab.change('x',15.95),/范围/);assert.throws(()=>railLab.change('x',35.55),/范围/);
railLab.importData({uniformLecture:true,source:'讲义均匀场算例',fieldSamples:Array.from({length:33},(_,i)=>[i*Math.PI/32,.079])});railLab.change('B',.080);assert.equal(railLab.s.fieldModel,'');assert.equal(railLab.s.fieldSamples.length,0);
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url)),results=[];
async function ready(p){for(let i=0;i<100;i++){if(await p.eval(()=>!!window.physicsLab))return;await sleep(200);}throw Error(p.consoleErrors.join('\n')||'Load timeout');}
async function mouse(p,type,point){await p.send('Input.dispatchMouseEvent',{type,...point,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});}

try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');await ready(p);await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('panel');});await sleep(650);
 assert.equal(await p.eval(()=>!!document.getElementById('rail-position')),false);
 await p.eval(()=>physicsLab.open('scale'));near(await p.eval(()=>physicsLab.scene.pointerReading()),await p.eval(()=>physicsLab.lab.s.x),1e-4);assert.ok((await p.eval(()=>document.getElementById('scale-readout').textContent)).includes('35.00'));
 await p.screenshot({path:out+'relativity-ruler-35.png',format:'png'});
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('bench');});await sleep(650);
 // Seven-position workflow, including both momentum methods from the same acquired spectrum.
 await p.eval(async()=>{const {detectorEnergy,relEnergy,pcMeV}=await import('./src/physics.js'),l=physicsLab.lab;l.act('check-safety');l.act('power');l.change('hv',600);l.change('speed',120);l.change('duration',240);l.act('source');const acquire=()=>{l.act('start');l.tick(1);l.tick(1);};const roi=(e,w=16)=>l.act('roi',[Math.round((e+.0337)/.0044-w),Math.round((e+.0337)/.0044+w)]);acquire();roi(.184);l.act('calpoint',.184);roi(.662,20);l.act('calpoint',.662);l.act('source');l.change('source','CO');l.act('source');acquire();roi(1.170);l.act('calpoint',1.170);roi(1.330);l.act('calpoint',1.330);l.act('calfit');l.act('source');l.change('source','BETA');l.act('pump');l.act('vacuum');l.act('source');document.getElementById('lecture-field').click();for(const x of [16,17.5,19,20.5,22,23.5,25]){l.change('x',x);acquire();roi(detectorEnergy(relEnergy(pcMeV(l.s.B,x,l.s.x0)),'table'),20);for(const method of ['average','equivalent']){l.change('method',method);l.act('record');}}physicsLab.open('record');});
 assert.equal(await p.eval(()=>physicsLab.lab.s.records.length),14);assert.equal(await p.eval(()=>physicsLab.lab.s.records.at(-1).fieldModel),'lecture-uniform');assert.equal(await p.eval(()=>physicsLab.lab.checklist()[2].done),true);
 const rows=await p.eval(()=>physicsLab.lab.s.records);for(const r of rows){assert.ok(Number.isFinite(r.ch));near(r.e0,correctAl(r.ek,'table'));near(r.em,correctPlastic(r.e0,'table'));near(r.es,correctPlastic(r.em,'table'));near(r.em,relEnergy(r.pc),.018);near(r.R,Math.abs(r.x-r.x0)/2);}
 assert.ok((await p.eval(()=>document.getElementById('record-table').textContent)).includes('Ch'));assert.ok((await p.eval(()=>document.getElementById('record-table').textContent)).includes('非实测'));
 await p.eval(()=>{physicsLab.workspace.compare();physicsLab.scene.view('panel');physicsLab.open('scale');physicsLab.windows.setRect(physicsLab.windows.windows.get('scale').el,{left:80,top:20,width:520,height:230});});await sleep(650);near(await p.eval(()=>physicsLab.scene.pointerReading()),25,1e-4);await p.screenshot({path:out+'relativity-lecture-records.png',format:'png'});assert.deepEqual(p.consoleErrors,[]);results.push('read-only ruler; seven-position processing through test-state API only (student movement unavailable); all 7x2 momentum records and table corrections');await p.close();
 const g=await b.newPage({width:1440,height:960});await g.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');await ready(g);
 await g.eval(()=>{const l=physicsLab.lab;if(l.s.kind==='relativity')l.act('check-safety');l.act('power');l.change('hv',600);l.change('gloves',true);l.change('speed',120);l.change('duration',300);l.act('source');for(let i=0;i<10;i++)l.tick(1);l.act('start');for(let i=0;i<3;i++)l.tick(1);for(const [e,w]of [[.184,16],[.662,20]]){const c=(e+.0337)/.0044;l.act('roi',[Math.round(c-w),Math.round(c+w)]);l.act('calpoint',e);}l.act('calfit');document.getElementById('save-resolution').click();l.change('material','Cu');l.act('clear');l.act('start');for(let i=0;i<3;i++)l.tick(1);l.act('record');l.change('tweezers',true);for(let i=0;i<10;i++){l.act('thickness',{material:'Cu',index:i,value:[3.14,2.90,3.00,2.84,2.90,2.90,2.96,2.80,2.88,2.80][i]});l.act('add');}l.act('start');for(let i=0;i<3;i++)l.tick(1);l.act('record');physicsLab.workspace.compare();});
 assert.equal(await g.eval(()=>physicsLab.lab.s.resolutionRecords.length),1);const resolution=await g.eval(()=>physicsLab.lab.s.resolutionRecords[0]);near(resolution.resolution,resolution.deltaEnergy/resolution.energy);assert.ok(resolution.resolution>.05&&resolution.resolution<.10);near(await g.eval(()=>physicsLab.lab.s.records.at(-1).thickness),29.12);assert.match(await g.eval(()=>document.getElementById('record-table').textContent),/ln\(I\s*\/\s*I₀\)/);near(await g.eval(()=>Number(document.querySelector('.gamma-measurements tbody tr[data-material]:last-child td:last-child').textContent)),29.12);assert.deepEqual(g.consoleErrors,[]);await g.screenshot({path:out+'gamma-lecture-records.png',format:'png'});results.push('gamma resolution; Cu 29.12mm; individual/cumulative thickness; net area/time/rate and normalized absorption data');await g.close();
 writeFileSync(out+'lecture-alignment.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,results,limits:['Uniform field example is explicitly not measured B distribution','Al/Be window and plastic table direction inconsistencies disclosed','Travel is model-derived, not a measured instrument limit']},null,2));console.log('PASS: lecture tables, read-only ruler, 7x2 beta processing API checks, gamma resolution and Cu thickness.');
}finally{await b.close();}

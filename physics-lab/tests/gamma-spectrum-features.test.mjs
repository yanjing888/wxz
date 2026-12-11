import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {response,analyseROI,muMM} from '../src/physics.js';
import {CS_ENERGY,CS_BACK,CS_EDGE,CS_FEATURES,featureRange,energyChannel} from '../src/gamma-spectrum.js';
import {Browser,sleep} from './helpers/browser.mjs';
assert.ok(Math.abs(CS_BACK-.18432)<.0001);assert.ok(Math.abs(CS_EDGE-.47734)<.0001);
const c={kind:'gamma',source:'CS',sourceOpen:true,gain:1,material:'Cu',thickness:0};
const counts=response(c),peak=analyseROI(counts,...featureRange('photopeak',c),1);
assert.ok(Math.abs(peak.centroid-energyChannel(CS_ENERGY,c))<.3);
assert.ok(Math.abs(peak.fwhm*.0044/CS_ENERGY-.07)<.002);
for(const m of ['Al','Cu','Pb']){
 const t=10,attenuated=response({...c,material:m,thickness:t});
 // Remove electronic/background rate before comparing attenuation.
 assert.ok(Math.abs((attenuated[158]-.015)/(counts[158]-.015)-Math.exp(-muMM(m)*t))<1e-10);
}
const at=e=>counts[Math.round(energyChannel(e,c))];
assert.ok(at(.46)>at(.30),'Compton continuum has physical energy dependence');
assert.ok(at(.50)<at(.46),'Compton high-energy edge falls after recoil endpoint');
const b=await Browser.launch();try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');
 for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('monitor');});await sleep(200);
 assert.deepEqual(await p.eval(()=>Array.from(document.getElementById('spectrum').getContext('2d').getImageData(370,80,1,1).data)),[255,255,255,255],'empty spectrum has no phantom ROI band');
 assert.equal(await p.eval(()=>document.querySelector('[data-feature=photopeak]').disabled),true);
 await p.screenshot({path:'verification/gamma-spectrum-empty.png',format:'png'});
 assert.ok(await p.eval(()=>{const c=document.getElementById('spectrum');return c.width>=Math.floor(c.getBoundingClientRect().width*2);}), 'chart uses at least 2x pixel backing for crisp rendering');
 assert.ok(await p.eval(()=>{const b=document.getElementById('monitor-save').getBoundingClientRect(),w=document.querySelector('.spectrum-window').getBoundingClientRect();return b.top>=w.top&&b.bottom<=w.bottom;}),'next action remains visible');
 // Test fixture accelerates preparation/acquisition; does not import fake spectra.
 await p.eval(()=>{const l=physicsLab.lab;l.change('gloves',true);l.act('power');l.change('hv',600);l.s.warm=1200;l.act('computer');l.change('speed',120);l.change('duration',120);l.act('start');l.tick(1);});
 const original=await p.eval(()=>JSON.stringify(physicsLab.lab.s.counts));const ranges=[];
 for(const key of Object.keys(CS_FEATURES)){
  await p.eval(k=>document.querySelector(`[data-feature=${k}]`).click(),key);
  assert.equal(await p.eval(()=>physicsLab.lab.s.activeFeature),key);
  ranges.push(await p.eval(()=>physicsLab.lab.s.roi));
  assert.equal(await p.eval(()=>JSON.stringify(physicsLab.lab.s.counts)),original,'locating cannot regenerate counts');
  await p.eval(()=>document.getElementById('read-feature').click());
  const measured=await p.eval(k=>physicsLab.lab.s.features[k],key);assert.ok(measured,key+' must be readable');
  assert.ok(Math.abs(measured.channel-energyChannel(CS_FEATURES[key].energy,c))<(key==='compton'?7:2),key+' measured location');
  assert.equal(await p.eval(()=>JSON.stringify(physicsLab.lab.s.counts)),original);
  await sleep(80);await p.screenshot({path:`verification/gamma-spectrum-${key}.png`,format:'png'});
 }
 assert.equal(new Set(ranges.map(JSON.stringify)).size,4,'four distinct feature selections');
 await p.eval(()=>document.querySelector('[data-feature=photopeak]').click());
 const measurements=await p.eval(()=>Object.fromEntries(Object.entries(physicsLab.lab.s.features).map(([k,v])=>[k,{channel:v.channel,range:v.range}])));
 assert.deepEqual(p.consoleErrors,[]);await p.close();
 for(const width of [768,390]){
  const small=await b.newPage({width,height:960});await small.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');
  for(let i=0;i<100&&!await small.eval(()=>!!window.physicsLab);i++)await sleep(150);
  await small.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('monitor');});await sleep(150);
  await small.screenshot({path:`verification/gamma-spectrum-${width}.png`,format:'png'});assert.deepEqual(small.consoleErrors,[]);await small.close();
 }
 writeFileSync('verification/gamma-spectrum-features.json',JSON.stringify({referenceKeV:{photopeak:CS_ENERGY*1000,compton:CS_EDGE*1000,backscatter:CS_BACK*1000,xray:32},measurements,checks:['empty ROI hidden','four distinct selections','counts unchanged by feature selection/read','physical peak width','Klein–Nishina continuum and edge','exponential material attenuation'],limitation:'Illustrative response with Poisson statistics, not a calibrated spectrum of this instrument.'},null,2));
 console.log('PASS physical Cs spectrum, material attenuation, empty chart, four feature selections/readouts without count mutation, desktop/tablet/mobile rendering');
}finally{await b.close();}

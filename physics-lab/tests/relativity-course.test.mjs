import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EXPERIMENTS,currentStep} from '../src/curriculum.js';
import {stepCompletion} from '../src/step-progress.js';
import {Lab} from '../src/lab-state.js';
import {Browser,sleep} from './helpers/browser.mjs';
assert.deepEqual(EXPERIMENTS.relativity.steps.slice(0,5).map(s=>s[0]),['闪烁计数器能量定标','β粒子的动能与动量测量','计算β粒子的动能','计算β粒子的动量','作图']);
const original=readFileSync('D:/yanjing/06 兰州大学 物理学院/相对论效应实验/相对论效应实验.pdf');
assert.equal(createHash('sha256').update(original).digest('hex'),createHash('sha256').update(readFileSync(new URL('../authoring/source-manuals/relativity.pdf',import.meta.url))).digest('hex'));
const l=new Lab('relativity');assert.deepEqual(stepCompletion(l),[false,false,false,false,false,false]);assert.equal(currentStep(l.s),0);
l.s.calibration={points:[.184,.662,1.170,1.330].map(energy=>({energy}))};assert.equal(currentStep(l.s),1);
// A viewed preview and four fitting points cannot stand in for seven positions or independent work.
l.s.records=[16,17,18,19].map(x=>({x,pc:x/10,em:x/20,config:{calibration:l.s.calibration},method:'average'}));l.s.analysisViewed=true;assert.equal(stepCompletion(l)[4],false);assert.equal(stepCompletion(l)[1],false);
l.s.counts[120]=33;l.change('independentPlotConfirmed',true);assert.equal(l.s.counts[120],33);assert.equal(l.s.independentPlotConfirmed,true);assert.equal(stepCompletion(l)[4],false);const restored=new Lab('relativity',JSON.parse(JSON.stringify(l.s)));assert.equal(restored.s.independentPlotConfirmed,true);assert.throws(()=>l.change('independentPlotConfirmed','yes'));
const b=await Browser.launch();try{
 for(const width of [1440,390]){const p=await b.newPage({width,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);
  await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('steps');document.querySelectorAll('#procedure-list li')[2].click();physicsLab.open('tips');document.getElementById('lecture-step-details').click();});await sleep(350);
  assert.equal(await p.eval(()=>physicsLab.windows.isOpen('help')),true);assert.match(await p.eval(()=>document.getElementById('help-content').textContent),/ΔCH=0.5/);assert.equal(await p.eval(()=>document.querySelectorAll('#relativity-lecture-guide section').length),6);assert.doesNotMatch(await p.eval(()=>document.getElementById('relativity-lecture-guide').textContent),/第\d+页|\bp\d|§\d|讲义对应/);
  assert.equal(await p.eval(()=>document.querySelectorAll('.lecture-discussion-prompts li').length),4);assert.equal(await p.eval(()=>document.getElementById('rail-position')),null);
  const pdf=await p.eval(async()=>{const r=await fetch('./assets/reference/relativity-lecture.pdf');return{status:r.status,header:(await r.text()).slice(0,4)};});assert.equal(pdf.status,404);assert.notEqual(pdf.header,'%PDF');assert.equal(await p.eval(()=>document.querySelector('#help-content a[href$=".pdf"]')),null);
  await p.screenshot({path:`verification/relativity-lecture-guide-${width}.png`,format:'png'});
  await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('reference-tables');});assert.equal(await p.eval(()=>getComputedStyle(document.getElementById('lecture-window-material')).display==='none'),false);
  const confirmed=await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('analysis');const e=document.getElementById('independent-plot'),expected=!e.checked;e.click();return expected;});assert.equal(await p.eval(()=>physicsLab.lab.s.independentPlotConfirmed),confirmed);assert.equal(await p.eval(()=>physicsLab.lab.checklist()[4].done),false);
  assert.deepEqual(p.consoleErrors,[]);await p.close();
 }console.log('PASS lecture order, source fidelity, independent plotting progress, caveats and desktop/mobile guidance');
}finally{await b.close();}

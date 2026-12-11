import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Lab} from '../src/lab-state.js';
import {stepCompletion} from '../src/step-progress.js';
import {Browser,sleep} from './helpers/browser.mjs';
function completeSpectrumStage(l){l.act('power');l.change('hv',600);l.change('gloves',true);l.change('speed',120);l.change('duration',120);l.act('source');for(let i=0;i<10;i++)l.tick(1);l.act('start');l.tick(1);for(const [feature,energy,width]of [['photopeak',.662,20],['compton',.478,8],['backscatter',.184,12],['xray',.032,8]]){const ch=(energy+.0337)/.0044;l.act('roi',[Math.max(0,Math.round(ch-width)),Math.round(ch+width)]);l.act('feature',feature);}}
const l=new Lab('gamma');assert.deepEqual(stepCompletion(l),[false,false,false,false,false,false]);completeSpectrumStage(l);assert.deepEqual(stepCompletion(l),[true,true,false,false,false,false]);
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
async function click(p,selector){const point=await p.eval(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},selector);await p.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});}
async function checkBottomEntries(p){for(const id of ['instruments','tips','steps']){await click(p,`[data-window="${id}"] .window-close`);assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),false);assert.ok(await p.eval(id=>{const b=document.querySelector(`[data-task="${id}"]`),r=b.getBoundingClientRect();return !b.hidden&&r.width>0&&r.bottom<=innerHeight;},id),'closed utility retains its bottom entry');await click(p,`[data-task="${id}"]`);assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),true);await click(p,`[data-task="${id}"]`);assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),false);await click(p,`[data-task="${id}"]`);assert.equal(await p.eval(id=>physicsLab.windows.isOpen(id),id),true);}}
async function ready(p){for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);assert.ok(await p.eval(()=>!!window.physicsLab));}
try{
 const p=await b.newPage({width:1440,height:960}),url='http://127.0.0.1:8767/lab.html?experiment=gamma';await p.goto(url);await ready(p);
 // Reproduce legacy saved steps at the top, then reload: default layout must recover one row.
 await p.eval(()=>{const w=physicsLab.windows;w.setRect(w.windows.get('steps').el,{left:800,top:0,width:330,height:226});w.save('steps');});await p.goto(url);await ready(p);
 await checkBottomEntries(p);
 const rects=await p.eval(()=>['instruments','tips','steps'].map(id=>{const r=physicsLab.windows.windows.get(id).el.getBoundingClientRect();return{x:r.x,top:r.top,bottom:r.bottom,right:r.right};}));
 assert.ok(rects.every(r=>Math.abs(r.top-rects[0].top)<1&&Math.abs(r.bottom-rects[0].bottom)<1));assert.ok(rects[0].right<rects[1].x&&rects[1].right<rects[2].x);
 assert.equal(await p.eval(()=>document.querySelector('.application-title').offsetHeight),60);
 assert.ok(await p.eval(()=>{const b=document.getElementById('fullscreen'),s=getComputedStyle(b);return b.offsetHeight>=32&&s.backgroundColor!=='rgba(0, 0, 0, 0)'&&!!b.querySelector('svg');}));
 await p.eval(()=>document.querySelectorAll('#procedure-list li')[4].click());assert.equal(await p.eval(()=>document.querySelectorAll('#procedure-list li.done').length),0,'viewing steps must not mark completion');
 await p.eval(completeSpectrumStage.toString()+';completeSpectrumStage(physicsLab.lab);');
 assert.equal(await p.eval(()=>document.querySelectorAll('#procedure-list li.done').length),2);
 assert.equal(await p.eval(()=>document.querySelector('#procedure-list li.current .step-state').textContent),'进行中');assert.ok(await p.eval(()=>document.querySelectorAll('#procedure-list li[data-state=pending]').length>0));
 assert.ok(await p.eval(()=>{const e=document.getElementById('procedure-list');return e.scrollHeight<=e.clientHeight+1;}),'six step rows fit in the default bottom panel');
 await p.screenshot({path:out+'workspace-polish-desktop.png',format:'png'});
 // CSS must theme both axes on nested scroll containers and retain missing data.
 await p.eval(()=>{physicsLab.open('material-sheet');physicsLab.windows.setRect(physicsLab.windows.windows.get('material-sheet').el,{left:650,top:12,width:620,height:510});});
 assert.equal(await p.eval(()=>getComputedStyle(document.getElementById('material-sheet-content')).scrollbarWidth),'thin');
 for(const width of [768,390]){await p.setViewport({width,height:900});await sleep(250);assert.equal(await p.eval(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:out+`workspace-polish-${width}.png`,format:'png'});}
 await p.setViewport({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=relativity');await ready(p);await checkBottomEntries(p);assert.deepEqual(p.consoleErrors,[]);await p.close();writeFileSync(out+'workspace-polish.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,checks:['legacy saved position resets to aligned bottom row','all six step rows visible','completion derives from acquired spectrum/actual actions','viewing does not complete steps','compact desktop toolbar and clear fullscreen button','shared scrollbars and responsive bounds']},null,2));console.log('PASS: bottom row, honest step states, toolbar, fullscreen affordance and scrollbar styling.');
}finally{await b.close();}

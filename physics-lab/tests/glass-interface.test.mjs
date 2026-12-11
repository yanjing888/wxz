import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const b=await Browser.launch(),out=fileURLToPath(new URL('../verification/',import.meta.url));
try{
 const p=await b.newPage({width:1440,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');
 for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(200);assert.ok(await p.eval(()=>!!window.physicsLab));
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('samples');physicsLab.open('material-sheet');physicsLab.windows.setRect(physicsLab.windows.windows.get('material-sheet').el,{left:750,top:12,width:660,height:710});});await sleep(650);
 assert.equal(await p.eval(()=>document.querySelectorAll('#material-sheet-content p').length),0);
 assert.equal(await p.eval(()=>document.querySelectorAll('.material-parameters-table tbody tr').length),24);
 assert.ok((await p.eval(()=>document.getElementById('material-sheet-content').textContent)).includes('待核对'));
 assert.match(await p.eval(()=>getComputedStyle(physicsLab.windows.windows.get('material-sheet').el).backdropFilter),/blur/);
 assert.equal(await p.eval(()=>document.querySelector('[data-window="material-sheet"] .software-toolbar strong')),null);
 await p.screenshot({path:out+'glass-materials-desktop.png',format:'png'});
 for(const width of [768,390]){
  await p.setViewport({width,height:900});await sleep(250);
  assert.equal(await p.eval(()=>document.documentElement.scrollWidth>innerWidth),false);
  const rect=await p.eval(()=>{const r=physicsLab.windows.windows.get('material-sheet').el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top};});assert.ok(rect.left>=0&&rect.right<=width+1&&rect.top>=0);
  await p.screenshot({path:out+`glass-materials-${width}.png`,format:'png'});
 }
 await p.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'},{name:'prefers-reduced-motion',value:'reduce'}]});
 if(await p.eval(()=>matchMedia('(prefers-reduced-transparency: reduce)').matches))assert.equal(await p.eval(()=>getComputedStyle(physicsLab.windows.windows.get('material-sheet').el).backdropFilter),'none');
 assert.equal(await p.eval(()=>getComputedStyle(document.querySelector('.operation-notice section')).animationName),'none');
 assert.deepEqual(p.consoleErrors,[]);await p.close();
 writeFileSync(out+'glass-interface.json',JSON.stringify({testedAt:new Date().toISOString(),passed:true,checks:['no explanatory paragraphs or duplicate table heading','24 source data rows and uncertainty preserved','glass surface rendered','desktop/tablet/mobile bounds','reduced transparency fallback','reduced motion respected']},null,2));console.log('PASS: concise glass windows, preserved data, three-width layouts and accessibility preferences.');
}finally{await b.close();}

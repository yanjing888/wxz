import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
const b=await Browser.launch();try{
 for(const width of [1440,768,390]){const p=await b.newPage({width,height:960});await p.goto('http://127.0.0.1:8767/lab.html?experiment=gamma');for(let i=0;i<100&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(150);await p.eval(width=>{physicsLab.windows.closeAll();physicsLab.open('material-sheet');const wm=physicsLab.windows;wm.setRect(wm.windows.get('material-sheet').el,{left:width>1000?200:8,top:18,width:950,height:600});},width);await sleep(250);
  assert.equal(await p.eval(()=>document.querySelectorAll('.material-parameters-table tbody tr').length),34);
  assert.deepEqual(await p.eval(()=>[...document.querySelectorAll('.material-parameters-table')].map(t=>t.querySelector('tbody tr').dataset.material)),['Fe','Al','Pb','Cu']);
  assert.equal(await p.eval(()=>document.querySelector('.material-parameters-table th').textContent),'钢块');
  await p.eval(()=>{document.getElementById('sheet-zoom-in').click();});assert.equal(await p.eval(()=>document.getElementById('sheet-zoom-level').textContent),'125%');await p.eval(()=>document.getElementById('sheet-fit').click());assert.equal(await p.eval(()=>document.getElementById('sheet-zoom-level').textContent),'100%');
  const box=await p.eval(()=>{const b=physicsLab.windows.windows.get('material-sheet').body;return{w:b.clientWidth,sw:b.scrollWidth};});assert.ok(box.sw<=box.w+1,'dialog body must not scroll sideways; table owns overflow');
  await p.screenshot({path:`verification/material-dialog-${width}.png`,format:'png'});assert.deepEqual(p.consoleErrors,[]);await p.close();
 }console.log('PASS original material grid, steel-first order, data retention, zoom and responsive overflow');
}finally{await b.close();}

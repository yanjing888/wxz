import assert from 'node:assert/strict';
import {Browser,sleep} from './helpers/browser.mjs';
import {enterLaboratory,prepareExperiment,checkGammaStand,checkProbeDrag,checkSourcePositions} from './helpers/entry.mjs';
const browser=await Browser.launch();
try{for(const kind of ['gamma','relativity']){
 const p=await browser.newPage({width:1440,height:960}),urls=[];
 await p.send('Network.enable');const off=browser.on(p.sessionId,'Network.requestWillBeSent',e=>urls.push(e.request.url));
 await p.goto(new URL(`../${kind}/index.html`,import.meta.url).href);
 for(let i=0;i<200&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(100);
 assert.equal(await p.eval(()=>window.physicsLab?.lab.s.kind),kind,'file entry and model load');
 assert.equal(await p.eval(()=>physicsLab.scene.roles.size>0),true);
 assert.equal(await p.eval(()=>document.getElementById('loading').hidden),true);
 await enterLaboratory(p);
 await prepareExperiment(p);
 if(kind==='gamma')await checkGammaStand(p);
 if(kind==='relativity'){
  await checkProbeDrag(p);
  await checkSourcePositions(p);
  console.log('PASS probe dragging, cover and source checks, live ruler, source placement');
 }
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.open('material-sheet');});
 assert.ok(await p.eval(()=>document.querySelectorAll('#material-sheet-content tbody tr').length)>0,'embedded parameters loaded');
 await p.eval(()=>{physicsLab.windows.closeAll();physicsLab.scene.view('bench');});await sleep(700);
 await p.screenshot({path:browser.outputDir+`${kind}-file-double-click.png`,format:'png'});
 const protocol=await p.eval(()=>location.protocol);assert.equal(protocol,'file:');assert.equal(urls.some(u=>/^https?:/.test(u)),false,'no web service required');
 assert.deepEqual(p.consoleErrors,[]);off();await p.close();console.log('PASS actual file:// entry, 10s admission, model, material table and zero HTTP requests:',kind);
}}finally{await browser.close();}

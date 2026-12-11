import {sleep} from './browser.mjs';
// Complete the real entry UI before testing instrument workflows.
export async function enterLaboratory(page){
 if(await page.eval(()=>!!window.physicsLab?.entrance.inside))return;
 for(let i=0;i<90&&await page.eval(()=>document.getElementById('enter-laboratory').disabled);i++)await sleep(200);
 await page.eval(()=>document.getElementById('enter-laboratory').click());
 await sleep(1100);
 if(!await page.eval(()=>physicsLab.entrance.inside))throw Error('Entry acknowledgement failed');
}

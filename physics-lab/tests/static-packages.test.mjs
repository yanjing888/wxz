import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,readdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser,sleep} from './helpers/browser.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.wasm':'application/wasm'};
// Serve only the chosen package under an unrelated host path, with no lab service or parent assets.
let kind='gamma';const server=createServer(async(req,res)=>{
 try{const path=new URL(req.url,'http://local').pathname,prefix='/copied-experiment/';if(!path.startsWith(prefix))throw Error('outside package');
 const packageRoot=resolve(root,kind),file=resolve(packageRoot,decodeURIComponent(path.slice(prefix.length)));
 if(!file.startsWith(packageRoot+sep))throw Error('outside package');const info=await stat(file);if(!info.isFile())throw Error('not a file');
 res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end('not found');}
});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/copied-experiment/`,b=await Browser.launch();
try{for(kind of ['gamma','relativity']){
 const p=await b.newPage(),requests=[];await p.send('Network.enable');const off=b.on(p.sessionId,'Network.requestWillBeSent',e=>requests.push(e.request.url));
 await p.goto(base+'index.html');for(let i=0;i<180&&!await p.eval(()=>!!window.physicsLab);i++)await sleep(100);
 assert.equal(await p.eval(()=>window.physicsLab?.lab.s.kind),kind);assert.equal(await p.eval(()=>physicsLab.entrance.state),'rules');
 assert.ok(await p.eval(()=>physicsLab.scene.roles.size)>0,'model loaded');
 const glbs=requests.filter(u=>u.includes('.glb'));assert.equal(glbs.length,1);assert.ok(glbs[0].includes('/'+kind+'.glb'));
 assert.deepEqual(requests.filter(u=>u.startsWith('http')&&!u.startsWith(base)),[],'no parent directory, extra server, or CDN dependency');
 assert.deepEqual((await readdir(resolve(root,kind,'assets/models'))).sort(),[`${kind}.glb`,`${kind}.json`]);
 assert.deepEqual(p.consoleErrors,[]);off();await p.close();console.log('PASS self-contained static package under copied path:',kind);
}}finally{await b.close();await new Promise(r=>server.close(r));}

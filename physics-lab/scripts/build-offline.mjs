import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../../platform/frontend/package.json',import.meta.url));
const {build}=require('esbuild');
await import('./build-optics.mjs');
for(const kind of ['gamma','relativity']){
 const root=new URL(`../${kind}/`,import.meta.url);
 const options={absWorkingDir:fileURLToPath(root),entryPoints:['src/experiment.js'],bundle:true,format:'esm',target:'es2022',write:false,alias:{three:fileURLToPath(new URL('vendor/three.module.js',root))}};
 const result=await build(options),code=result.outputFiles[0].text;
 await writeFile(new URL('src/offline-runtime.js',root),'// Generated from this experiment folder. Rebuild with npm run build:offline.\n(async()=>{\n'+code+'\n})().catch(error=>{console.error(error);const el=document.getElementById("loading");if(el)el.textContent="实验加载失败："+error.message;});\n');
 const decoders={};for(const name of ['draco_wasm_wrapper.js','draco_decoder.wasm'])decoders[name]=(await readFile(new URL('vendor/draco/'+name,root))).toString('base64');
 const data={kind,decoders,metadata:JSON.parse(await readFile(new URL(`assets/models/${kind}.json`,root),'utf8')),model:(await readFile(new URL(`assets/models/${kind}.glb`,root))).toString('base64'),materials:JSON.parse(await readFile(new URL('assets/reference/material-parameters.json',root),'utf8'))};
 await writeFile(new URL('assets/offline-resources.js',root),'// Generated local-file resources.\nglobalThis.__PHYSICS_LAB_OFFLINE__='+JSON.stringify(data)+';\n');
 console.log('Built offline double-click entry:',kind);
}

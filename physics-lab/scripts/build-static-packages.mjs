import {cp,mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),platform=new URL('../../platform/frontend/public/physics-lab/',import.meta.url),syncPlatform=process.argv.includes('--platform');
// The two folders are independent maintained sources. Never regenerate them from the old shared runtime.
for(const kind of ['gamma','relativity']){
 const local=new URL(`${kind}/`,root);
 for(const file of ['index.html','experiment.json','src/boot.js','src/experiment.js','src/offline-runtime.js','assets/offline-resources.js',`assets/models/${kind}.glb`,`assets/models/${kind}.json`])await access(new URL(file,local));
 const manifest=JSON.parse(await readFile(new URL('experiment.json',local),'utf8'));if(manifest.id!==kind)throw Error('实验编号不匹配：'+kind);
 if(syncPlatform){
  // The web build uses ES modules and GLB directly. Keep double-click bundles in the independent packages only.
  await mkdir(platform,{recursive:true});
  await cp(local,new URL(`${kind}/`,platform),{recursive:true,filter:path=>!/[\\/]offline-(runtime|resources)\.js$/.test(path)});
  // The author's local Blender path is only useful in the source package.
  const metadata = new URL(`${kind}/assets/models/${kind}.json`,platform);
  const content = await readFile(metadata,'utf8');
  await writeFile(metadata,content.replace(/^  "source": ".*",\r?\n/m,''));
 }
 console.log(`完整静态实验包：${fileURLToPath(local)}`);
}
if(syncPlatform){
 await cp(new URL('optics/',root),new URL('optics/',platform),{recursive:true,filter:path=>!/[\\/]offline-/.test(path)});
 for(const file of ['three.module.js','three.core.js','GLTFLoader.js','OrbitControls.js','utils/BufferGeometryUtils.js','LICENSE-three.txt']){
  await cp(new URL('vendor/'+file,root),new URL('vendor/'+file,platform));
 }
 for(const name of ['index.html','experiments.json','lab.css','theme.css'])await cp(new URL(name,root),new URL(name,platform));
 await mkdir(new URL('src/',platform),{recursive:true});
 for(const name of ['scrollbars.css','platform-bridge.js','platform-session.css'])await cp(new URL('src/'+name,root),new URL('src/'+name,platform));
 console.log(`已同步物小智静态目录：${fileURLToPath(platform)}`);
}

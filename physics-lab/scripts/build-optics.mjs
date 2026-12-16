import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require=createRequire(new URL('../../platform/frontend/package.json',import.meta.url))
const root=new URL('../optics/',import.meta.url)
const { build }=require('esbuild')
const result=await build({
  absWorkingDir:fileURLToPath(root),entryPoints:['app.js'],bundle:true,format:'iife',
  target:'es2022',write:false,minify:true,alias:{three:fileURLToPath(new URL('../vendor/three.module.js',root))}
})
await writeFile(new URL('offline-runtime.js',root),result.outputFiles[0].text)
for(const [name,mode] of [['NewtonRings_ALL','rings'],['NewtonRings_ALL2','wedge']]){
  const data=(await readFile(new URL(name+'.glb',root))).toString('base64')
  const room=(await readFile(new URL('lab-'+mode+'.glb',root))).toString('base64')
  await writeFile(new URL('offline-'+mode+'.js',root),'window.opticsRoom="'+room+'";window.opticsModel="'+data+'";\n')
}
console.log('已生成牛顿环和空气劈尖的双击练习包')

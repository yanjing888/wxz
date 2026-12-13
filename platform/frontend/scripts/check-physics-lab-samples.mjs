// Rebuild the backend contract samples using the same simulation modules as the browser.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const dir = new URL('../../backend/src/test/resources/physics-lab/', import.meta.url)
const generate = process.argv.includes('--update')
if (generate) mkdirSync(dir,{recursive:true})
const time = '2026-12-14T08:00:00.000Z'
let seed=945823
for (const kind of ['gamma','relativity']) {
  const {Lab}=await import('../public/physics-lab/'+kind+'/src/lab-state.js')
  const {THICKNESS,detectorEnergy,relEnergy,pcMeV}=await import('../public/physics-lab/'+kind+'/src/physics.js')
  const lab = new Lab(kind)
  lab.rng=()=>{seed=(1664525*seed+1013904223)>>>0;return(seed+.5)/4294967296}
  const s=lab.s
  s.attemptId='00000000-0000-4000-b000-000000000001'
  const save=name=>{
    const result=lab.result()
    result.state.records.forEach((row,i)=>{row.id='sample-'+i})
    const url=new URL(kind+'-'+name+'.json',dir)
    const sample=JSON.stringify(result,(k,v)=>typeof v==='string' && /^\d{4}-\d\d-\d\dT/.test(v)?time:v)+'\n'
    if(generate) writeFileSync(url,sample)
    else assert.deepEqual(JSON.parse(sample),JSON.parse(readFileSync(url,'utf8')),kind+' '+name+' contract')
  }
  const act=(...args)=>lab.act(...args), set=(...args)=>lab.change(...args)
  const collect=()=>{act('clear');set('duration',240);act('start');lab.tick(1);lab.tick(1)}
  const peak=(e,w=16)=>{const x=Math.round((e+.0337)/.0044);act('roi',[x-w,x+w])}
  lab.log('entry-rules-acknowledged',{minimumReadSeconds:15,kind,revision:'admission-r3-no-door'})
  if(kind==='gamma'){save('start');set('gloves',true)}
  act('power')
  if(kind==='relativity')act('check-safety')
  set('hv',600);set('speed',120)
  if(kind==='gamma'){
    for(let i=0;i<10;i++)lab.tick(1)
    collect()
    for(const feature of ['photopeak','compton','backscatter','xray']){
      act('locate-feature',feature);act('feature',feature)
    }
    set('tweezers',true)
    for(const material of ['Al','Cu','Pb']){
      set('material',material)
      for(let n=0;n<=THICKNESS[material].length;n++){
        if(n){act('thickness',{material,index:n-1,value:THICKNESS[material][n-1]});act('add')}
        collect();peak(.662,20);act('record')
      }
      while(s.plates.length)act('remove')
    }
  }else{
    act('source');collect()
    for(const e of [.662,.184]){peak(e);act('calpoint',e)}
    act('source');set('source','CO');act('source');collect()
    for(const e of [1.170,1.330]){peak(e);act('calpoint',e)}
    act('calfit');act('source');set('source','BETA');act('pump');act('vacuum');act('source')
    for(const x of [16,17,19,21,23,24.5,26]){
      set('x',x)
      lab.importData({source:'test fixture',uniformLecture:true,fieldSamples:Array.from({length:33},(_,i)=>[Math.PI*i/32,.079])})
      collect();peak(detectorEnergy(relEnergy(pcMeV(.079,x)),s.correction),20)
      for(const method of ['average','equivalent']){set('method',method);act('record')}
    }
    act('source');set('independentPlotConfirmed',true)
  }
  s.analysisViewed=true;lab.log('view-analysis');set('discussion','Automated test sample')
  set('hv',0);act('power');s.sessionSeconds=500;lab.endSession()
  assert.ok(lab.checklist().filter(x=>!x.optional).every(x=>x.done))
  save('pass')
}

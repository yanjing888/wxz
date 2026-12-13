// Local files use a classic-script bundle and embedded resources; web deployment keeps source modules.
(()=>{
 const fail=()=>{const loading=document.getElementById('loading');if(loading)loading.textContent='实验资源加载失败，请确认整个实验文件夹完整，再重新打开。';};
 const load=(src,module=false)=>new Promise((resolve,reject)=>{const s=document.createElement('script');if(module)s.type='module';s.src=src;s.onload=resolve;s.onerror=reject;document.body.append(s);});
 (async()=>{if(location.protocol==='file:'){await load('assets/offline-resources.js');await load('src/offline-runtime.js');}else{
  if(new URLSearchParams(location.search).get('embedded')==='1'){
   const {connect}=await import('../../src/platform-bridge.js');
   const experiment=document.querySelector('meta[name=physics-experiment]').content;
   window.wxzPhysicsLabChannel=await connect(experiment);
   document.getElementById('experiment-title').style.display='none';
  }
  await load('src/experiment.js',true);
 }})().catch(fail);
})();

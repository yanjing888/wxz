import assert from 'node:assert/strict';

const kit=['wear-suit','wear-visor','wear-gloves'];
const actions=[...kit,'dose-start','cabinet-open','take-cs','cabinet-close'];
let seed=573;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return (seed+.5)/4294967296;};

function expectDanger(lab,action,code,destination,text){
  const before=structuredClone(lab.s);
  assert.throws(()=>lab.act(action),error=>{
    assert.equal(error.severity,'critical',action);
    assert.equal(error.code,code,action);
    assert.equal(error.destination,destination,action);
    assert.match(error.message,/^安全警告：辐射危险！/);
    assert.match(error.message,text);
    return true;
  });
  assert.deepEqual(lab.s,before,'blocked '+action+' leaves the lab and evidence unchanged');
  assert.equal(lab.result().safety.scoreDeductionApplied,false);
}

for(const kind of ['gamma','relativity']){
  const gamma=kind==='gamma';
  const {Lab}=await import('../'+kind+'/src/lab-state.js');
  const {preparationStage,preparationDone,equipment}=await import('../'+kind+'/src/preparation.js');
  const {accumulatedDose,isDoseOn,doseRegistered,doseReadBlocker}=await import('../'+kind+'/src/dosimetry.js');
  const {stepCompletion}=await import('../'+kind+'/src/step-progress.js');
  const {EXPERIMENTS,currentStep}=await import('../'+kind+'/src/curriculum.js');
  const {gammaFlow}=await import('../'+kind+'/src/gamma-flow.js');
  const {THICKNESS,detectorEnergy,relEnergy,pcMeV}=await import('../'+kind+'/src/physics.js');
  const ack={kind,revision:gamma?'admission-r3-no-door':'admission-r5-scene',minimumReadSeconds:10};
  const previousAdmission=new Lab(kind);
  previousAdmission.acknowledgeEntry({...ack,minimumReadSeconds:15});
  assert.equal(new Lab(kind,structuredClone(previousAdmission.s)).s.entryAcknowledgement.minimumReadSeconds,15);
  const restore=lab=>new Lab(kind,JSON.parse(JSON.stringify(lab.s)));
  const blockedReading=(lab,reason)=>{
    const blocker=doseReadBlocker(lab.s);
    assert.match(blocker,reason);
    assert.throws(()=>lab.act('dose-read'),{message:blocker});
    assert.equal(lab.s.dose.endedAt,null);
  };
  for(const missing of kit){
    const partial=new Lab(kind);
    assert.throws(()=>partial.act(missing),/注意事项/);
    assert.throws(()=>partial.act('dose-start'),/注意事项/);
    assert.throws(()=>partial.acknowledgeEntry({...ack,minimumReadSeconds:9}),/注意事项/);
    partial.acknowledgeEntry(ack);
    partial.act('dose-start');
    for(const item of kit)if(item!==missing)partial.act(item);
    const absent=new RegExp('穿戴'+equipment[missing.slice(5)]+'，');
    expectDanger(partial,'cabinet-open','PPE_REQUIRED','ppe',absent);
    expectDanger(partial,'start','PPE_REQUIRED','ppe',absent);
    partial.act('power');
    partial.act('computer');
    assert.equal(partial.s.power,true);
    assert.equal(stepCompletion(partial)[0],false);
    partial.act(missing);
    partial.act('cabinet-open');
    expectDanger(partial,missing.replace('wear-','remove-'),'PPE_REMOVAL_BLOCKED','cabinet',/柜门/);
    partial.act('cabinet-close');
    partial.act(missing.replace('wear-','remove-'));
    expectDanger(partial,'cabinet-open','PPE_REQUIRED','ppe',absent);
    partial.act(missing);
    assert.equal(preparationStage(partial.s),'cabinet');
    assert.throws(()=>partial.endSession(),/柜/);
  }

  let lab=new Lab(kind);
  lab.acknowledgeEntry(ack);
  assert.equal(currentStep(lab),0);
  assert.ok(EXPERIMENTS[kind].steps[0][0].includes('取源'));
  assert.ok(EXPERIMENTS[kind].steps[0][1].includes('防护服'));
  lab.act('computer');
  if(!gamma)lab.act('check-safety');
  lab.act('power');
  lab.change('hv',600);
  lab.change('speed',120);
  lab.change('duration',120);
  if(gamma){
    assert.equal(gammaFlow(lab).action,'ppe');
    for(let i=0;i<10;i++)lab.tick(1);
    assert.equal(lab.s.warm,1200);
    assert.throws(()=>lab.change('tweezers',true),/手套/);
  }
  for(const action of ['cabinet-open','take-cs','place-source','start']){
    expectDanger(lab,action,'PPE_REQUIRED','ppe',/穿戴防护服、透明防护帽、防护手套/);
  }
  lab.change('source','BG');
  lab.act('start');
  expectDanger(lab,'cabinet-open','PPE_REQUIRED','ppe',/穿戴/);
  assert.equal(lab.s.running,true,'background measurement continues');
  lab.tick(1);lab.act('background');
  assert.equal(lab.s.events.find(e=>e.action==='start').source,'BG');

  // A power cycle is one monitoring history. Only the powered interval counts,
  // including when an unrelated background measurement spans both transitions.
  const meter=restore(lab);
  meter.act('clear');
  for(const item of kit)meter.act(item);
  assert.equal(isDoseOn(meter.s),false);
  assert.throws(()=>meter.act('dose-on'),/尚未/);
  meter.act('dose-start');
  assert.equal(meter.s.dose.powered,true);
  meter.tick(1);
  const started=structuredClone(meter.s.dose);
  assert.equal(accumulatedDose(started),.01);
  meter.act('dose-off');
  const off=restore(meter);
  assert.equal(preparationStage(off.s),'dose');
  assert.equal(isDoseOn(off.s),false);
  assert.throws(()=>off.act('dose-start'),/已有监测记录/);
  assert.throws(()=>off.act('dose-off'),/已关闭/);
  expectDanger(off,'cabinet-open','MONITORING_REQUIRED','dose',/开启剂量仪/);
  off.act('start');off.tick(.5);
  assert.equal(off.s.running,true);
  assert.deepEqual(off.s.dose,{...started,powered:false});
  off.act('dose-on');
  assert.deepEqual(off.s.dose,started);
  assert.throws(()=>off.act('dose-on'),/已开启/);
  off.tick(.5);
  assert.equal(off.s.elapsed,120);
  assert.equal(off.s.dose.elapsedSeconds,180);
  assert.deepEqual(off.s.events.map(e=>e.action).filter(a=>a.startsWith('dose-')),['dose-start','dose-off','dose-on']);
  const legacy=off.result().state;
  delete legacy.dose.powered;
  const oldMeter=new Lab(kind,legacy);
  assert.ok(isDoseOn(oldMeter.s));
  assert.deepEqual(oldMeter.result().state.dose,legacy.dose);
  oldMeter.act('dose-off');
  assert.equal(oldMeter.s.dose.powered,false);
  lab.change('source','CS');

  for(const action of actions){
    assert.equal(stepCompletion(lab)[0],false);
    assert.throws(()=>lab.act('place-source'),/穿戴|剂量仪|柜/);
    assert.throws(()=>lab.act('start'),/穿戴|剂量仪|柜/);
    if(action==='dose-start'){
      for(const attempt of ['cabinet-open','take-cs','place-source','start']){
        expectDanger(lab,attempt,'MONITORING_REQUIRED','dose',/开启剂量仪/);
      }
    }
    if(lab.s.cabinetOpen){
      expectDanger(lab,'dose-off','DOSE_POWER_OFF_BLOCKED','cabinet',/关好.*柜门/);
      for(const attempt of ['place-source','start']){
        expectDanger(lab,attempt,'SOURCE_CABINET_OPEN','cabinet',/柜门/);
      }
    }
    if(action==='cabinet-open')assert.throws(()=>lab.act('take-cs'),/柜门/);
    if(gamma)assert.equal(gammaFlow(lab).action,preparationStage(lab.s));
    lab.act(action);
    lab=restore(lab);
  }
  assert.ok(preparationDone(lab.s));
  assert.equal(currentStep(lab),1);
  assert.equal(stepCompletion(lab)[0],true);
  assert.deepEqual(lab.s.events.map(e=>e.action).slice(-actions.length),actions);
  assert.equal(lab.s.sourceOpen,false);
  assert.equal(lab.cfg().sourceOpen,false);
  // Both courses accept a genuinely read 0.00 but never a blank or a guessed zero.
  const early=restore(lab);
  if(gamma){
    early.change('tweezers',true);
    early.s.manipulating=true;
    blockedReading(early,/夹持/);
    early.s.manipulating=false;
    early.act('add');
    blockedReading(early,/吸收片全部放回/);
    early.act('remove');
  }else{
    early.act('pump');
    blockedReading(early,/仿真泵/);
    early.act('pump');
  }
  blockedReading(early,/高压归零/);
  early.change('hv',0);
  blockedReading(early,gamma?/关闭谱仪/:/关闭教学主机/);
  early.act('power');
  assert.equal(doseReadBlocker(early.s),'');
  assert.throws(()=>early.act('dose-record',0),/读取/);
  assert.throws(()=>early.endSession(),/登记/);
  early.act('dose-read');
  assert.equal(early.s.dose.endUSv,0);
  for(const invalid of [null,'',undefined,NaN,.01,.001]){
    assert.throws(()=>early.act('dose-record',invalid),/累计/);
    assert.equal(early.s.dose.recordedUSv,null);
  }
  assert.throws(()=>early.endSession(),/登记/);
  early.act('dose-record',0);
  early.endSession();
  assert.ok(doseRegistered(restore(early).s));
  assert.equal(early.s.finished,false,'registering a reading does not complete a course');
  lab.act('dose-off');
  assert.ok(preparationDone(lab.s)&&stepCompletion(lab)[0]);
  for(const attempt of ['cabinet-open','take-cs','place-source','remove-source','start']){
    expectDanger(lab,attempt,'MONITORING_REQUIRED','dose',/开启剂量仪/);
  }
  lab.act('dose-on');
  assert.throws(()=>lab.act('source'),/未知操作/);
  assert.throws(()=>lab.act('start'),/装入/);
  assert.throws(()=>lab.act('remove-source'),/没有/);
  if(gamma)assert.equal(gammaFlow(lab).action,'source-position');
  lab.change('source','BG');
  assert.throws(()=>lab.act('place-source'),/本底/);
  lab.change('source','CS');
  for(const item of kit){
    lab.act(item.replace('wear-','remove-'));
    assert.ok(preparationDone(lab.s));
    assert.equal(stepCompletion(lab)[0],true);
    lab=restore(lab);
    for(const attempt of ['cabinet-open','take-cs','place-source','remove-source','start']){
      expectDanger(lab,attempt,'PPE_REQUIRED','ppe',new RegExp('穿戴'+equipment[item.slice(5)]+'，'));
    }
    lab.act(item);
  }
  lab.act('place-source');
  lab=restore(lab);
  assert.equal(lab.s.sourceOpen,true);
  assert.equal(lab.s.events.at(-1).source,'CS');
  assert.equal(lab.cfg().sourceOpen,true);
  expectDanger(lab,'dose-off','DOSE_POWER_OFF_BLOCKED','source',/取出/);
  assert.throws(()=>lab.act('place-source'),/已装入/);
  assert.throws(()=>lab.change('source',gamma?'BG':'CO'),/取出/);
  assert.throws(()=>lab.endSession(),/取出/);
  for(const item of kit)expectDanger(lab,item.replace('wear-','remove-'),'PPE_REMOVAL_BLOCKED','source',/取出/);
  lab.change('hv',0);
  assert.throws(()=>lab.act('power'),/取出/);
  lab.change('hv',600);
  lab.rng=random;
  const acquire=()=>{lab.act('start');lab.tick(1);assert.equal(lab.s.elapsed,120);};
  const peak=(energy,r=16)=>{const ch=(energy+.0337)/.0044;lab.act('roi',[ch-r,ch+r]);};
  if(gamma){
    blockedReading(lab,/取出虚拟源/);
    lab.act('start');
    blockedReading(lab,/停止采集/);
    expectDanger(lab,'dose-off','DOSE_POWER_OFF_BLOCKED','source',/取出/);
    assert.throws(()=>lab.change('gloves',false),/取出/);
    assert.throws(()=>lab.act('remove-source'),/停止/);
    assert.equal(lab.s.running,true);
    assert.equal(lab.s.ppe.gloves,true);
    lab.tick(1);
    const captured=structuredClone(lab.s.counts);
    lab.act('remove-source');
    lab.act('dose-off');
    lab.act('remove-gloves');
    assert.ok(!lab.s.gloves&&!lab.s.ppe.gloves);
    assert.deepEqual(lab.s.counts,captured);
    assert.equal(lab.s.snapshot.sourceOpen,true);
    assert.equal(gammaFlow(lab).action,'features');
    for(const key of ['photopeak','compton','backscatter','xray']){
      lab.act('locate-feature',key);lab.act('feature',key);
    }
    peak(.662,20);
    lab.act('record');
    assert.equal(lab.s.records[0].config.sourceOpen,true);
    lab.act('dose-on');
    lab.act('wear-gloves');
    lab.act('place-source');
    lab.change('tweezers',true);
    for(const material of ['Al','Cu','Pb']){
      lab.change('material',material);
      if(material!=='Al'){acquire();peak(.662,20);lab.act('record');}
      for(const [index,value] of THICKNESS[material].entries()){
        lab.act('thickness',{material,index,value});
        lab.act('add');acquire();peak(.662,20);lab.act('record');
      }
      while(lab.s.plates.length)lab.act('remove');
    }
    assert.equal(lab.s.records.length,27);
    assert.equal(gammaFlow(lab).action,'source-position');
    lab.act('remove-source');
  }else{
    for(const [source,energies] of [['CS',[.184,.662]],['CO',[1.17,1.33]]]){
      lab.change('source',source);
      if(source!=='CS')lab.act('place-source');
      acquire();
      lab.act('remove-source');
      assert.equal(lab.s.snapshot.source,source);
      for(const energy of energies){peak(energy);lab.act('calpoint',energy);}
    }
    lab.act('calfit');
    lab.change('source','BETA');
    lab.act('pump');lab.act('vacuum');
    lab.importData({source:'uniform test data',uniformLecture:true,fieldSamples:[[0,.079],[Math.PI/2,.079],[Math.PI,.079]]});
    lab.act('place-source');
    for(const x of [16,17,19,21,23,24.5,26]){
      lab.change('x',x);acquire();
      peak(detectorEnergy(relEnergy(pcMeV(.079,x)),'table'),20);
      for(const method of ['average','equivalent']){
        lab.change('method',method);lab.act('record');
      }
    }
    assert.equal(lab.s.records.length,14);
    // A manually selected half tick must feed the energy response, not the nearest preset.
    const manual=restore(lab),drag={};
    const logSize=manual.s.events.length;
    manual.rng=random;
    for(const position of [23.8,21.2,21.049])manual.change('x',position,drag);
    assert.equal(manual.s.events.length,logSize+1);
    assert.equal(manual.s.events.at(-1).value,21.05);
    manual.act('start');manual.tick(1);
    const channel=(detectorEnergy(relEnergy(pcMeV(.079,21.05)),'table')+.0337)/.0044;
    manual.act('roi',[channel-20,channel+20]);
    manual.act('record');
    const row=manual.s.records.at(-1);
    assert.equal(row.x,21.05);
    assert.equal(row.config.x,21.05);
    assert.ok(Math.abs(row.ch-channel)<1);
    assert.ok(Math.abs(row.R-6.525)<1e-9);
    assert.ok(Math.abs(row.pc-pcMeV(.079,21.05))<1e-9);
    manual.change('x',22.9);
    assert.deepEqual(manual.s.records.slice(0,14),lab.s.records);
    assert.equal(manual.s.records.at(-1).config.x,21.05);
    lab.act('remove-source');lab.act('pump');
    lab.change('independentPlotConfirmed',true);
  }
  const v6=structuredClone(lab.s);
  delete v6.sourceWorkflow;
  v6.events=v6.events.filter(e=>!['place-source','remove-source'].includes(e.action));
  v6.sourceOpen=true;
  const resumed=restore(new Lab(kind,v6));
  assert.equal(resumed.s.sourceOpen,false);
  assert.equal(resumed.s.sourceWorkflow,1);
  assert.equal(resumed.s.events.filter(e=>e.action==='source-workflow-upgraded').length,1);
  assert.deepEqual(resumed.s.records,v6.records);
  assert.ok(preparationDone(resumed.s));
  lab.s.analysisViewed=true;
  lab.log('view-analysis');
  lab.change('hv',0);lab.act('power');
  lab.act('remove-suit');
  lab.act('remove-gloves');
  if(gamma)assert.equal(gammaFlow(lab).action,'discussion');
  lab.change('discussion','test');
  assert.equal(lab.checklist().length,gamma?9:7);
  assert.equal(stepCompletion(lab).at(-1),false);
  assert.throws(()=>lab.act('finish'),/登记/);
  assert.throws(()=>lab.endSession(),/登记/);
  if(gamma){
    const archived=lab.result().state;
    archived.sessionEnded=true;
    archived.finished=true;
    const oldAttempt=new Lab(kind,archived);
    assert.deepEqual(oldAttempt.s.dose,archived.dose);
    assert.equal(oldAttempt.s.dose.recordedUSv,null);
    assert.ok(stepCompletion(oldAttempt).every(Boolean));
    assert.equal(doseRegistered(oldAttempt.s),false);
  }
  lab.act('dose-off');
  expectDanger(lab,'dose-read','MONITORING_REQUIRED','dose',/开启剂量仪/);
  lab.act('dose-on');
  lab.act('dose-read');
  lab.act('dose-off');
  lab=restore(lab);
  assert.throws(()=>lab.endSession(),/登记/);
  assert.throws(()=>lab.act('finish'),/登记/);
  lab.act('dose-record',lab.s.dose.endUSv);
  expectDanger(lab,'dose-resume','MONITORING_REQUIRED','dose',/开启剂量仪/);
  lab.act('dose-on');
  const registered=structuredClone(lab.s.dose);
  lab.tick(1);
  assert.deepEqual(lab.s.dose,registered);
  assert.ok(doseRegistered(lab.s));
  const completed=restore(lab);
  completed.act('wear-suit');
  completed.act('wear-gloves');
  for(const attempt of ['cabinet-open','place-source','start']){
    expectDanger(completed,attempt,'MONITORING_REQUIRED','dose',/恢复监测/);
  }
  completed.act('dose-resume');
  assert.equal(doseRegistered(completed.s),false);
  assert.equal(stepCompletion(completed).at(-1),false);
  assert.throws(()=>completed.endSession(),/登记/);
  assert.throws(()=>completed.act('finish'),/登记/);
  assert.throws(()=>completed.act('dose-record',registered.recordedUSv),/读取/);
  completed.tick(1);
  assert.equal(completed.s.dose.elapsedSeconds,registered.elapsedSeconds+completed.s.speed);
  completed.act('dose-read');
  assert.throws(()=>completed.endSession(),/登记/);
  completed.act('dose-record',completed.s.dose.endUSv);
  assert.ok(stepCompletion(completed).every(Boolean));
  completed.endSession();
  lab.act('remove-visor');
  lab=restore(lab);
  assert.deepEqual(lab.s.ppe,{suit:false,visor:false,gloves:false});
  assert.ok(preparationDone(lab.s));
  assert.ok(lab.s.events.filter(e=>e.action==='start'&&e.source!=='BG').every(e=>e.sourceOpen===true));
  assert.ok(stepCompletion(lab).every(Boolean));
  lab.act('finish');
  lab.act('wear-visor');
  lab.act('remove-visor');
  lab.act('dose-off');
  assert.equal(lab.s.finished,true);
  expectDanger(lab,'cabinet-open','PPE_REQUIRED','ppe',/穿戴/);
  lab.endSession();
  assert.equal(isDoseOn(restore(lab).s),false);
  assert.throws(()=>lab.act('dose-on'),/已结束/);
  assert.ok(stepCompletion(restore(lab)).every(Boolean));

  // Archived attempts stay readable. Unfinished old drafts keep the evidence without
  // claiming credit for a preparation step that did not exist when it was started.
  const old=structuredClone(lab.s);
  for(const key of ['ppe','doseWorkflow','sourceWorkflow','cabinetOpen','csTaken','dose'])delete old[key];
  old.events=old.events.filter(e=>!actions.includes(e.action)&&!e.action.startsWith('dose-'));
  const archived=new Lab(kind,old);
  for(const key of ['ppe','doseWorkflow','sourceWorkflow','cabinetOpen','csTaken','dose'])assert.equal(key in archived.s,false);
  old.sessionEnded=false;
  old.events.pop();
  delete old.entryAcknowledgement;
  const upgraded=new Lab(kind,old);
  assert.deepEqual(upgraded.s.records,old.records);
  assert.equal(upgraded.s.gloves,false);
  assert.equal(preparationStage(upgraded.s),'ppe');
  assert.equal(restore(upgraded).s.events.filter(e=>e.action==='preparation-upgraded').length,1);
}
console.log('PASS: both packaged courses, free bench and background, meter power cycles, retained dose and readings, targeted critical warnings without penalties, physical source placement, retained measurements and removable PPE, partial saves, legacy drafts, 27 gamma and 14 beta records, all lecture steps.');
await import('./preparation-model.test.mjs');

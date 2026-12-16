import {preparationDone} from './preparation.js';
export function stepCompletion(lab){
 const s=lab.s,checks=lab.checklist();
 if(s.kind==='gamma')return[
  checks[0].done,
  checks[1].done,
  s.records.some(r=>r.thickness===0)&&Object.keys(s.thicknessReadings||{}).length>0,
  checks.slice(3,6).every(c=>c.done),
  checks[6].done,
  checks.at(-1).done&&s.discussion.trim().length>0
 ];
 return[
  s.doseWorkflow===2 ? preparationDone(s)&&s.safetyChecked : checks[0].done,
  checks[0].done,
  new Set(s.records.map(r=>r.x)).size>=7,
  checks[1].done&&checks[2].done&&new Set(s.records.filter(r=>[r.ek,r.e0,r.em,r.es,r.dEk,r.dE0,r.dEm,r.dEs].every(Number.isFinite)).map(r=>r.x)).size>=7,
  checks[4].done,
  checks.at(-1).done&&checks[5].done
 ];
}

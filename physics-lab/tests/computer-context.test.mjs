import assert from 'node:assert/strict';
import {Lab} from '../src/lab-state.js';
import {spectrumContext} from '../src/charts.js';
import {response,sum} from '../src/physics.js';
for(const kind of ['gamma','relativity']){
 const l=new Lab(kind);assert.equal(l.s.computerOn,false);l.act('computer');assert.equal(l.s.computerOn,true);assert.equal(l.s.power,false);
 const before=structuredClone(l.s.counts);l.act('computer');assert.deepEqual(l.s.counts,before);
 assert.ok(spectrumContext(l.s).title.includes(kind==='gamma'?'γ射线吸收':'相对论效应'));
}
const cfg={gain:1,source:'CS',sourceOpen:true,kind:'gamma',material:'Al',thickness:0,lower:0,upper:511};
assert.ok(sum(response({...cfg,thickness:20}))<sum(response(cfg)));
assert.notDeepEqual(response({...cfg,thickness:20,material:'Pb'}),response({...cfg,thickness:20}));
const beta={...cfg,kind:'relativity',source:'BETA',B:.079,x0:8,slit:3.5,correction:'formula'};
const peak=a=>a.indexOf(Math.max(...a));assert.notEqual(peak(response({...beta,x:18})),peak(response({...beta,x:24})));
assert.ok(spectrumContext({...beta,x:24}).condition.includes('β选能'));
console.log('PASS: independent computer power, experiment-specific context, absorption attenuation, position-dependent beta peak');

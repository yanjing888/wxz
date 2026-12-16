import {stepCompletion} from './step-progress.js';
import {GAMMA_INSTRUCTIONS} from './gamma-flow.js';
import {RELATIVITY_STEPS,RELATIVITY_REQUIREMENTS} from './relativity-course.js';
export const EXPERIMENTS={
 gamma:{name:'γ射线吸收',purpose:'观察137Cs能谱，测量Al、Cu、Pb对γ射线的线性吸收系数。',steps:[
  ['防护、取源与预热'],['装源与读取γ能谱'],['登记片厚与无片基准'],
  ['测量三种材料吸收'],['整理数据与拟合'],['整理仪器与剂量登记']
 ]},
 relativity:{name:'相对论效应的实验验证',purpose:'观察和验证快速电子的相对论动量—动能关系，了解半圆聚焦磁谱仪，掌握闪烁谱仪与多道分析器，并进行误差分析、数据处理和独立绘图。',steps:RELATIVITY_STEPS}

};
EXPERIMENTS.gamma.requirements=[
 {page:27,reference:'讲义 p27、29 与仿真实验准备',record:'电源、教学高压、20 分钟预热、三件防护用品、剂量仪开机及开柜取源。',result:'预热完成，剂量仪监测中，已将虚拟源取至台面并关好柜门。'},
 {page:27,reference:'p2、19、27',record:'全能峰、康普顿边缘、X射线峰和反散射峰的道址；可选做p2能量分辨率。',result:'保存第五部分要求的四个谱特征。'},
 {page:22,reference:'p22、28、30',record:'无片基准I₀：净峰面积、采集时间和净计数率。',result:'得到同一采集条件下的无吸收片基准。'},
 {page:29,reference:'p28–30',record:'材料、片数、单片厚度、累计厚度、峰值/净峰面积、采集时间、I及ln(I/I₀)。',result:'Al、Cu、Pb分别得到随厚度变化的吸收测量表。'},
 {page:30,reference:'p22、30、31',record:'ln(I/I₀)–x拟合、斜率及线性吸收系数μ；统计误差与偏差原因。',result:'输出三种材料吸收曲线及μ（mm⁻¹），导出CSV自行绘图。'},
 {page:33,reference:'p29、31、33；p34只给思考题标题',record:'虚拟源取出和仪器整理状态、结束时间、结束累计剂量（μSv）、误差分析、教师布置的课后思考。',result:'保留记录并完成实验报告所需的数据与讨论。'}
];
EXPERIMENTS.gamma.requirements.forEach((r,i)=>r.operate=GAMMA_INSTRUCTIONS[i]);
EXPERIMENTS.relativity.requirements=RELATIVITY_REQUIREMENTS;
for(const course of Object.values(EXPERIMENTS))course.steps=course.steps.map(([title],i)=>[title,course.requirements[i].operate]);
export function currentStep(lab,completed=stepCompletion(lab)){
 const pending=completed.findIndex(done=>!done);
 return pending<0?completed.length-1:pending;
}
const drawings={
 dose:'<rect x="18" y="2" width="26" height="44" rx="6" fill="#ad3031"/><rect x="21" y="2" width="20" height="44" rx="4" fill="#232e37"/><path fill="#cfe9f8" d="M24 8h14v19H24z"/><path stroke="#1e579a" stroke-width="2" d="M24 8h14m-14 7h14m-14 7h14"/><circle cx="31" cy="35" r="3" fill="#df4937"/>',
 computer:'<path fill="#75828a" d="M9 3h42v26H9z"/><path fill="#25373d" d="M12 6h36v20H12z"/><path fill="#8b959a" d="M27 29h7v6h11v3H17v-3h10z"/><path fill="#aeb8bc" d="M6 39h49l5 7H1z"/>',
 mca:'<path fill="#d6d9cd" stroke="#8a9799" d="M7 12l9-8h39v31l-9 8H7z"/><path fill="#efefe0" stroke="#8a9799" d="M7 12h39v31H7z"/><path fill="#25383d" d="M11 17h14v8H11z"/><g fill="#303c40"><circle cx="15" cy="33" r="4"/><circle cx="29" cy="33" r="4"/><circle cx="32" cy="20" r="3"/><circle cx="40" cy="20" r="3"/></g><path fill="#b52425" d="M37 30h5v8h-5z"/>',
 probe:'<path stroke="#7c898e" stroke-width="3" d="M15 6v34M7 41h28"/><path fill="#c6c9bc" d="M22 9h13v23H22z"/><path stroke="#303e42" stroke-width="2" d="M16 11h22M26 9V4h7"/><path fill="none" stroke="#242f33" d="M34 4q20-8 17 26"/><path stroke="#8b9697" d="M16 32h24"/>',
 stage:'<path fill="#e5e3d5" stroke="#899595" d="M4 8h54v34H4z"/><path fill="#c9c9bb" stroke="#899595" d="M4 8l5-5h44l5 5v12H4z"/><path fill="#e3e8e7" stroke="#899595" d="M4 17h54v5H4z"/><path stroke="#657579" d="M9 18v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2"/><path stroke="#a0acaf" stroke-width="2" d="M8 33h46m-46 5h46"/><path fill="#c9c9bb" d="M5 27h9v11H5zm43 0h9v11h-9z"/><path fill="#a64132" d="M36 32h7v12h-7z"/><path fill="#d8dbd1" stroke="#87928e" d="M34 29h11v6H34z"/><path fill="#aeb6b6" d="M38 23l2-3 2 3v10h-4z"/>',
 relativityProbe:'<path stroke="#a5afb0" stroke-width="2" d="M3 31h53M3 37h53"/><path fill="#b83d30" stroke="#77362f" d="M24 24h13v16H24z"/><ellipse fill="#96382e" cx="30.5" cy="40" rx="6.5" ry="3"/><path fill="#dedfd4" stroke="#8e9996" d="M20 21h21v9H20z"/><path fill="#333e40" d="M26 10h9v13h-9z"/><path fill="#b9c3c4" stroke="#7d898b" d="M28 7l3-5 3 5v20h-6z"/><path fill="none" stroke="#303c40" d="M31 43q0 4 12 3t15-8"/>',
 pump:'<path fill="#343f45" d="M16 20h26v18H16z"/><ellipse fill="#28363d" cx="42" cy="29" rx="10" ry="12"/><path stroke="#758990" stroke-width="2" d="M36 19v20M40 18v22M44 19v20"/><path fill="#b8c2c3" d="M5 10h17v26H5z"/><path stroke="#34464f" stroke-width="3" fill="none" d="M8 13V5h23v8"/><path fill="#ad2828" d="M19 14h4v6h-4z"/>',
 samples:'<path fill="#dadbd3" stroke="#9fa9aa" d="M4 17h17v6H4zM4 25h17v6H4z"/><path fill="#c7a566" stroke="#a18a63" d="M25 17h17v6H25zM25 25h17v6H25z"/><path stroke="#7a878b" stroke-width="2" fill="none" d="M52 5l-5 36M52 5l6 36"/>'
};
export function instrumentSVG(name){return `<svg viewBox="0 0 62 48" aria-hidden="true">${drawings[name]}</svg>`;}

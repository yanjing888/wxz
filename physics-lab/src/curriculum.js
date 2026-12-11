import {GAMMA_CORE,materialComplete,GAMMA_INSTRUCTIONS} from './gamma-flow.js';
import {RELATIVITY_STEPS,RELATIVITY_REQUIREMENTS} from './relativity-course.js';
export const EXPERIMENTS={
 gamma:{name:'γ射线吸收',purpose:'观察137Cs能谱，测量Al、Cu、Pb对γ射线的线性吸收系数。',steps:[
  ['安全防护与预热','点击谱仪面板上的POWER开关，拖动HV ADJ旋钮启用教学高压。按讲义预热20分钟；可在“实验准备”窗口调整教学时间倍率。'],
  ['读取γ能谱曲线','点击电脑显示器，打开采集软件。在137Cs配置下采谱，辨认全能峰、康普顿边缘、反散射峰与X射线峰。'],
  ['登记片厚与无片基准','选择全能峰，范围应包含峰两侧的连续本底。记录无吸收片时的净峰计数率和采集时间。'],
  ['测量三种材料吸收','确认手套防护，点击桌上镊子。夹住片组顶片，拖到探头下的托盘放下；逐片累计，分别对Al、Cu、Pb测量。'],
  ['整理数据与拟合','在数据记录窗口检查材料、累计厚度、净峰计数率。作ln I—x图，用直线斜率求线性吸收系数。'],
  ['结束实验','用镊子把吸收片归回原片组，将高压降到零，再关闭仪器。保存记录并讨论误差。']
 ]},
 relativity:{name:'相对论效应的实验验证',purpose:'观察和验证快速电子的相对论动量—动能关系，了解半圆聚焦磁谱仪，掌握闪烁谱仪与多道分析器，并进行误差分析、数据处理和独立绘图。',steps:RELATIVITY_STEPS}

};
EXPERIMENTS.gamma.requirements=[
 {page:27,reference:'p27；p29防护',record:'电源、高压启用条件及20分钟预热状态。',result:'在预热完成后采集稳定能谱；实机工作高压按本实验室推荐值。',operate:'在模型上开启谱仪电源并拖动高压旋钮。按p27预热20分钟，教学时间倍率仅缩短等待；使用源前在实验准备中确认手套防护；未戴手套不能启用源、采集或取放吸收片，缺项会在页面中央提示。'},
 {page:27,reference:'p2、19、27',record:'全能峰、康普顿边缘、X射线峰和反散射峰的道址；可选做p2能量分辨率。',result:'保存第五部分要求的四个谱特征。',operate:'点击模型电脑显示器采集137Cs能谱，停止采集后勾选平滑显示；逐个选区并标记全能峰、康普顿边缘、X射线峰和反散射峰。读峰时未平滑会提示并阻止记录。p2预习分辨率可另做两点定标后计算，不阻断第五部分吸收测量。'},
 {page:22,reference:'p22、28、30',record:'无片基准I₀：净峰面积、采集时间和净计数率。',result:'得到同一采集条件下的无吸收片基准。',operate:'点击桌面材料参数纸查看原表；片厚登记从实验准备进入，选择材料及片号，核对教学样品标示厚度并逐片填写；真实实验应自行测厚。托盘清空时采谱，选完整全能峰及两侧连续本底，先记录无片基准（片数与厚度为0）。'},
 {page:29,reference:'p28–30',record:'材料、片数、单片厚度、累计厚度、峰值/净峰面积、采集时间、I及ln(I/I₀)。',result:'Al、Cu、Pb分别得到随厚度变化的吸收测量表。',operate:'停止采集后保持手套防护，首次点击拿起镊子即可连续取放。可点击夹起、移动到绿色圈后点击放下，也可按住拖放；未对准不能放下。空镊子跟随鼠标，Esc或点击空白桌面可归还。每增加一片重新采谱记录；若本次所用片厚未登记，中央提示将引导去登记，原始谱保留。换材料前归还全部金属片。Cu厚度按p30示例，Al/Pb各10片采用明确标注的教学代表值（照片原表各7片）；真实实验应逐片测厚。'},
 {page:30,reference:'p22、30、31',record:'ln(I/I₀)–x拟合、斜率及线性吸收系数μ；统计误差与偏差原因。',result:'输出三种材料吸收曲线及μ（mm⁻¹），导出CSV自行绘图。',operate:'打开数据处理检查三种材料曲线，μ为拟合斜率绝对值；采集时间不同时使用净计数率。讲义图是ln(I/I₀)，不是峰位对厚度。'},
 {page:33,reference:'p29、31、33；p34只给思考题标题',record:'仪器整理状态、误差分析、教师布置的课后思考。',result:'保留记录并完成实验报告所需的数据与讨论。',operate:'用镊子归还全部金属片，高压降零后关闭仪器，整理实验台。填写误差分析；此PDF没有列出具体课后题，不伪造题目。结束操作后可导出记录。'}
];
EXPERIMENTS.gamma.requirements.forEach((r,i)=>r.operate=GAMMA_INSTRUCTIONS[i]);
EXPERIMENTS.relativity.requirements=RELATIVITY_REQUIREMENTS;
for(const course of Object.values(EXPERIMENTS))course.steps=course.steps.map(([title],i)=>[title,course.requirements[i].operate]);
export function currentStep(s){
 if(s.kind==='gamma'&&s.records.length&&s.hv===0&&!s.power)return s.analysisViewed?5:4;
 if(s.kind==='gamma'&&(!s.power||s.hv<=0))return 0;
 if(s.kind==='gamma'){
  if(s.warm<1200||!s.gloves)return 0;if(Object.keys(s.features).length<4)return 1;
  if(!s.records.length)return 2;if(!GAMMA_CORE.every(m=>materialComplete(s,m)))return 3;if(!s.analysisViewed||s.plates.length)return 4;return 5;
 }
 if(!s.calibration&&!s.records.some(r=>r.config?.calibration))return 0;
 if(new Set(s.records.map(r=>r.x)).size<7)return 1;
 if(s.records.some(r=>![r.ek,r.e0,r.em,r.es].every(Number.isFinite)))return 2;
 if(['average','equivalent'].some(method=>new Set(s.records.filter(r=>r.method===method).map(r=>r.x)).size<7))return 3;
 if(!s.analysisViewed||!s.independentPlotConfirmed)return 4;return 5;
}
const drawings={
 computer:'<path fill="#75828a" d="M9 3h42v26H9z"/><path fill="#25373d" d="M12 6h36v20H12z"/><path fill="#8b959a" d="M27 29h7v6h11v3H17v-3h10z"/><path fill="#aeb8bc" d="M6 39h49l5 7H1z"/>',
 mca:'<path fill="#d6d9cd" stroke="#8a9799" d="M7 12l9-8h39v31l-9 8H7z"/><path fill="#efefe0" stroke="#8a9799" d="M7 12h39v31H7z"/><path fill="#25383d" d="M11 17h14v8H11z"/><g fill="#303c40"><circle cx="15" cy="33" r="4"/><circle cx="29" cy="33" r="4"/><circle cx="32" cy="20" r="3"/><circle cx="40" cy="20" r="3"/></g><path fill="#b52425" d="M37 30h5v8h-5z"/>',
 probe:'<path stroke="#7c898e" stroke-width="3" d="M15 6v34M7 41h28"/><path fill="#c6c9bc" d="M22 9h13v23H22z"/><path stroke="#303e42" stroke-width="2" d="M16 11h22M26 9V4h7"/><path fill="none" stroke="#242f33" d="M34 4q20-8 17 26"/><path stroke="#8b9697" d="M16 32h24"/>',
 stage:'<path fill="#e5e3d5" stroke="#899595" d="M4 8h54v34H4z"/><path fill="#c9c9bb" stroke="#899595" d="M4 8l5-5h44l5 5v12H4z"/><path fill="#e3e8e7" stroke="#899595" d="M4 17h54v5H4z"/><path stroke="#657579" d="M9 18v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2m5-2v3m5-3v2"/><path stroke="#a0acaf" stroke-width="2" d="M8 33h46m-46 5h46"/><path fill="#c9c9bb" d="M5 27h9v11H5zm43 0h9v11h-9z"/><path fill="#a64132" d="M36 32h7v12h-7z"/><path fill="#d8dbd1" stroke="#87928e" d="M34 29h11v6H34z"/><path fill="#aeb6b6" d="M38 23l2-3 2 3v10h-4z"/>',
 relativityProbe:'<path stroke="#a5afb0" stroke-width="2" d="M3 31h53M3 37h53"/><path fill="#b83d30" stroke="#77362f" d="M24 24h13v16H24z"/><ellipse fill="#96382e" cx="30.5" cy="40" rx="6.5" ry="3"/><path fill="#dedfd4" stroke="#8e9996" d="M20 21h21v9H20z"/><path fill="#333e40" d="M26 10h9v13h-9z"/><path fill="#b9c3c4" stroke="#7d898b" d="M28 7l3-5 3 5v20h-6z"/><path fill="none" stroke="#303c40" d="M31 43q0 4 12 3t15-8"/>',
 pump:'<path fill="#343f45" d="M16 20h26v18H16z"/><ellipse fill="#28363d" cx="42" cy="29" rx="10" ry="12"/><path stroke="#758990" stroke-width="2" d="M36 19v20M40 18v22M44 19v20"/><path fill="#b8c2c3" d="M5 10h17v26H5z"/><path stroke="#34464f" stroke-width="3" fill="none" d="M8 13V5h23v8"/><path fill="#ad2828" d="M19 14h4v6h-4z"/>',
 samples:'<path fill="#dadbd3" stroke="#9fa9aa" d="M4 17h17v6H4zM4 25h17v6H4z"/><path fill="#c7a566" stroke="#a18a63" d="M25 17h17v6H25zM25 25h17v6H25z"/><path stroke="#7a878b" stroke-width="2" fill="none" d="M52 5l-5 36M52 5l6 36"/>'
};
export function instrumentSVG(name){return `<svg viewBox="0 0 62 48" aria-hidden="true">${drawings[name]}</svg>`;}

export const EXPERIMENTS={
 gamma:{name:'γ射线吸收',purpose:'观察137Cs能谱，测量Al、Cu、Pb对γ射线的线性吸收系数。',steps:[
  ['开启仪器与预热','点击谱仪面板上的POWER开关，拖动HV ADJ旋钮启用教学高压。按讲义预热20分钟；可在“实验准备”窗口调整教学时间倍率。'],
  ['观察与辨认能谱','点击电脑显示器，打开采集软件。在137Cs配置下采谱，辨认全能峰、康普顿边缘、反散射峰与X射线峰。'],
  ['记录无片基准','选择全能峰，范围应包含峰两侧的连续本底。记录无吸收片时的净峰计数率和采集时间。'],
  ['逐片测量吸收','确认手套防护，点击桌上镊子。夹住片组顶片，拖到探头下的托盘放下；逐片累计，分别对Al、Cu、Pb测量。'],
  ['整理数据与拟合','在数据记录窗口检查材料、累计厚度、净峰计数率。作ln I—x图，用直线斜率求线性吸收系数。'],
  ['结束实验','用镊子把吸收片归回原片组，关闭虚拟源，将高压降到零，再关闭仪器。保存记录并讨论误差。']
 ]},
 relativity:{name:'相对论效应的实验验证',purpose:'使用半圆聚焦磁谱仪，测量电子的动量和动能，比较经典与相对论关系。',steps:[
  ['仪器准备','检查模型设备。主机面板资料不全，高压及放大条件在电脑的“实验准备”窗口中作为教学配置设置，实机操作遵循实验室规程。'],
  ['能量定标','依次采集137Cs与60Co能谱，分别选取0.184、0.662、1.170、1.330 MeV对应峰位，添加定标点，拟合E=a+bCH。'],
  ['准备β测量','关闭虚拟源，切换到β配置。操作模型泵开关，采用已说明的真空教学条件，确认透明罩就位。'],
  ['定位与采集','沿导轨左右拖动红色探测器。点击标尺打开读数窗口，在不同位置采集β谱，选峰并记录。至少取7个不同位置。'],
  ['数据处理','根据定标结果计算Ek，按讲义薄膜经验式计算E0、Em、Es。用平均磁场近似求动量，比较经典、相对论及三次拟合曲线。'],
  ['结束与讨论','关闭虚拟源，高压归零，关闭主机。填写误差来源、近似条件与改进建议。等效场及径迹法需要教师提供实际数据。']
 ]}
};
EXPERIMENTS.gamma.requirements=[
 {page:27,reference:'p27；p29防护',record:'电源、高压启用条件及20分钟预热状态。',result:'在预热完成后采集稳定能谱；实机工作高压按本实验室推荐值。',operate:'在模型上开启谱仪电源并拖动高压旋钮。按p27预热20分钟，教学时间倍率仅缩短等待；使用源前在实验准备中确认手套防护。'},
 {page:27,reference:'p2、19、27',record:'全能峰、康普顿边界、X射线峰和反散射峰的道址；全能峰FWHM、ΔE及ΔE/E。',result:'保存四个谱特征及能量分辨率。',operate:'采集137Cs能谱，平滑显示后手动选峰、标记道址。以Cs的0.184/0.662MeV完成两点定标，重新选全能峰，点击“计算并保存能量分辨率”；R=ΔE/E，ΔE=b·FWHM。'},
 {page:22,reference:'p22、28、30',record:'无片基准I₀：净峰面积、采集时间和净计数率。',result:'得到同一采集条件下的无吸收片基准。',operate:'托盘清空时采谱，选完整全能峰及两侧连续本底，先记录无片基准。保存原始512道计数。'},
 {page:29,reference:'p28–30',record:'材料、片数、单片厚度、累计厚度、峰值/净峰面积、采集时间、I及ln(I/I₀)。',result:'Al、Cu、Pb分别得到随厚度变化的吸收测量表。',operate:'停止采集后点击镊子，夹取下一片平放到托盘；每增加一片重新采谱记录。换材料前归还全部金属片。Cu厚度按p30示例，Al/Pb采用明确标注的照片代表值；真实实验应逐片测厚。'},
 {page:30,reference:'p22、30、31',record:'ln(I/I₀)–x拟合、斜率及线性吸收系数μ；统计误差与偏差原因。',result:'输出三种材料吸收曲线及μ（mm⁻¹），导出CSV自行绘图。',operate:'打开数据处理检查三种材料曲线，μ为拟合斜率绝对值；采集时间不同时使用净计数率。讲义图是ln(I/I₀)，不是峰位对厚度。'},
 {page:33,reference:'p29、31、33；p34只给思考题标题',record:'仪器整理状态、误差分析、教师布置的课后思考。',result:'保留记录并完成实验报告所需的数据与讨论。',operate:'用镊子归还全部金属片，关闭虚拟源，高压降零后关闭仪器，整理实验台。填写误差分析；此PDF没有列出具体课后题，不伪造题目。结束操作后可导出记录。'}
];
EXPERIMENTS.relativity.requirements=[
 {page:5,reference:'p5–6、8',record:'源坐标x₀、磁场B、狭缝3–4mm、主机与真空教学条件。',result:'确认几何基准与采集条件。',operate:'检查磁谱仪、探头和连接。照片未提供完整主机面板，电脑中的高压/增益是注明的教学配置；真空泵开关可操作，不捏造压力或阀门规程。'},
 {page:7,reference:'p6–8、15表1',record:'137Cs的0.184、0.662MeV与60Co的1.170、1.330MeV峰位Ch，拟合a、b。',result:'保存本次E=a+bCh定标及原始谱；表1道址为示例，不直接充作学生测量。',operate:'依次采集Cs、Co，平滑后各选完整单峰并添加能量点，拟合定标。工作高压按实验室推荐值；改变高压/增益后须重新定标。'},
 {page:8,reference:'p5、8、10',record:'B（T）、β源x₀（讲义算例8cm）、狭缝、薄膜修正方式。',result:'满足有罩、抽真空教学条件和定标要求后开始β测量。',operate:'关闭虚拟源后换β配置，操作泵开关并明确采用真空教学条件，罩体就位。表3是铝膜修正，表4是塑料膜修正；二者不是磁场分布表。'},
 {page:16,reference:'p8–10、15–16',record:'至少7组Ch、x、R、pc±Δpc、Ek±ΔEk、E₀±ΔE₀、Em±ΔEm、Es±ΔEs。',result:'模型指针、读数窗和测量表的x一致。',operate:'左右拖动探头，在有效β谱位置采集、选峰记录。机械行程约5–42cm，标尺0–47cm；建议定量位置15、16.5、18、19.5、21、22.5、24cm。行程不是谱测量/修正表的适用范围，表外不外推。峰顶计数应足够高，p15的±0.5道以单点约2000计数以上为条件。'},
 {page:14,reference:'p9–16；表3、表4；式4.11、4.12',record:'表格插值或公式修正、平均场/等效场动量、误差、经典/相对论与三次拟合。',result:'填满第16页数据项目，并导出数据按讲义自行绘图。',operate:'按表3由Ek得E₀，按表4入射/出射定义反查得到Em、Es；公式模式另行标记。平均场近似用p=eBR，R=|x−x₀|/2；等效场可显式选用p6均匀场理想算例（非实测），或导入教师沿轨迹B数据。每个位置用同一原始谱分别保存平均场与等效场处理；真实非均匀磁场仍待补资料，不伪造。'},
 {page:16,reference:'p16要求1–4；p17为选做',record:'理论偏差原因、改进方法、p与Δx近似的讨论。',result:'完成数据、图和误差讨论；选做项目与资料缺口分别列明。',operate:'绘出经典与相对论理论曲线及三次拟合经验曲线，分析偏差。关闭虚拟源、高压归零、关闭主机。p17空气输运/薄膜吸收等选做未作为已实现实机实验。'}
];
for(const course of Object.values(EXPERIMENTS))course.steps=course.steps.map(([title],i)=>[title,course.requirements[i].operate]);
export function currentStep(s){
 if(s.records.length&&s.hv===0&&!s.power)return s.analysisViewed?5:4;
 if(!s.power||s.hv<=0)return 0;
 if(s.kind==='gamma'){
  if(s.warm<1200)return 0;if(Object.keys(s.features).length<4||!s.resolutionRecords?.length)return 1;
  if(!s.records.length)return 2;if(s.records.length<27)return 3;if(s.sourceOpen||s.plates.length)return 4;return 5;
 }
 if(!s.calibration)return 1;if(s.source!=='BETA'||!s.vacuumAssumption)return 2;
 if(new Set(s.records.map(r=>r.x)).size<7)return 3;if(s.sourceOpen)return 4;return 5;
}
const drawings={
 computer:'<path fill="#75828a" d="M9 3h42v26H9z"/><path fill="#25373d" d="M12 6h36v20H12z"/><path fill="#8b959a" d="M27 29h7v6h11v3H17v-3h10z"/><path fill="#aeb8bc" d="M6 39h49l5 7H1z"/>',
 mca:'<path fill="#d6d9cd" stroke="#8a9799" d="M7 12l9-8h39v31l-9 8H7z"/><path fill="#efefe0" stroke="#8a9799" d="M7 12h39v31H7z"/><path fill="#25383d" d="M11 17h14v8H11z"/><g fill="#303c40"><circle cx="15" cy="33" r="4"/><circle cx="29" cy="33" r="4"/><circle cx="32" cy="20" r="3"/><circle cx="40" cy="20" r="3"/></g><path fill="#b52425" d="M37 30h5v8h-5z"/>',
 probe:'<path stroke="#7c898e" stroke-width="3" d="M15 6v34M7 41h28"/><path fill="#c6c9bc" d="M22 9h13v23H22z"/><path stroke="#303e42" stroke-width="2" d="M16 11h22M26 9V4h7"/><path fill="none" stroke="#242f33" d="M34 4q20-8 17 26"/><path stroke="#8b9697" d="M16 32h24"/>',
 stage:'<path fill="#c6c7b8" stroke="#778b91" d="M3 15l8-8h44v31H3z"/><path fill="#eff3e9" stroke="#a1bec2" fill-opacity=".4" d="M3 15h46v23H3z"/><path stroke="#8b9191" stroke-width="3" d="M10 26h34"/><path fill="#a34232" d="M24 21h10v13H24z"/><path stroke="#657980" d="M8 39h45"/>',
 pump:'<path fill="#343f45" d="M16 20h26v18H16z"/><ellipse fill="#28363d" cx="42" cy="29" rx="10" ry="12"/><path stroke="#758990" stroke-width="2" d="M36 19v20M40 18v22M44 19v20"/><path fill="#b8c2c3" d="M5 10h17v26H5z"/><path stroke="#34464f" stroke-width="3" fill="none" d="M8 13V5h23v8"/><path fill="#ad2828" d="M19 14h4v6h-4z"/>',
 samples:'<path fill="#dadbd3" stroke="#9fa9aa" d="M4 17h17v6H4zM4 25h17v6H4z"/><path fill="#c7a566" stroke="#a18a63" d="M25 17h17v6H25zM25 25h17v6H25z"/><path stroke="#7a878b" stroke-width="2" fill="none" d="M52 5l-5 36M52 5l6 36"/>'
};
export function instrumentSVG(name){return `<svg viewBox="0 0 62 48" aria-hidden="true">${drawings[name]}</svg>`;}

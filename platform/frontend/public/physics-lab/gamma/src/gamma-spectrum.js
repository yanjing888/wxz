// Cs-137 feature energies: Compton kinematics, m_e c^2 = 511 keV.
export const CS_ENERGY=.661657;
export const CS_BACK=CS_ENERGY/(1+2*CS_ENERGY/.511);
export const CS_EDGE=CS_ENERGY-CS_BACK;
export const CS_FEATURES={
 photopeak:{name:'全能峰',energy:CS_ENERGY,range:[.57,.75],description:'入射γ光子的能量在探测器中全部沉积。'},
 compton:{name:'康普顿边缘',energy:CS_EDGE,range:[.43,.525],description:'康普顿连续谱的高能端，是边缘而不是另一个峰。'},
 backscatter:{name:'反散射峰',energy:CS_BACK,range:[.12,.25],description:'在周围物体中发生大角度散射后进入探测器的光子形成此峰。'},
 xray:{name:'X射线峰',energy:.032,range:[.005,.065],description:'低能区约32 keV的Ba特征X射线峰。'}
};
export function energyChannel(e,c){return (e+.0337)/(.0044/(c.gain??c.coarse*c.fine/16));}
export function featureRange(key,c){const f=CS_FEATURES[key];if(!f)throw Error('未知谱特征');const range=f.range.map(e=>Math.max(0,Math.min(511,Math.round(energyChannel(e,c)))));if(range[1]-range[0]<6)throw Error('当前增益下该特征不在可读道址范围内，请调整增益并重新采集');return range;}

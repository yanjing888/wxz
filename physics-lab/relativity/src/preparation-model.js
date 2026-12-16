import {isDoseOn,sourcePosition} from './preparation.js';
import * as THREE from 'three';
import {accumulatedDose,RATE_USV_H} from './dosimetry.js';

// All geometry, pivots, labels and display UVs are part of the V6 Blender export.
export function bindPreparation(root,parts,kind){
  const stations={},displays={},isotopes=[];
  root.traverse(o=>{
    if(o.userData.station)stations[o.userData.station]=o;
    if(o.userData.isotope)isotopes.push(o);
    if(o.userData.display)displays[o.userData.display]=o;
    if(o.isMesh&&o.material.transparent&&o.userData.interaction==='wear-visor'){
      o.material.depthWrite=false;
      o.castShadow=false;
      o.renderOrder=3;
    }
  });
  // A hanger or a clip in front of an empty backboard belongs to the same bay.
  const bays=['suit','visor','gloves'].map(key=>parts.get('bay-'+key));
  for(const fixture of stations.ppe.children){
    if(!fixture.isMesh||fixture.userData.interaction!=='environment')continue;
    const {x,y}=fixture.position;
    for(const bay of bays){
      const lining=bay.children[0].geometry;
      if(!lining.boundingBox)lining.computeBoundingBox();
      const bounds=lining.boundingBox;
      if(x-bay.position.x>=bounds.min.x&&x-bay.position.x<=bounds.max.x&&
         y-bay.position.y>=bounds.min.y&&y-bay.position.y<=bounds.max.y){
        fixture.userData.interaction=bay.userData.interaction;
        break;
      }
    }
  }
  const door=parts.get('cabinet-door'),source=parts.get('take-cs'),tray=parts.get('cs-tray');
  const start=source.position.clone(),button=parts.get('dose-button'),buttonHeight=button.position.y;
  const angle=THREE.MathUtils.degToRad(door.userData.openDegrees);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const paint=displayPainter(displays);
  const slot=source.parent;
  // Keep the actual GLB source, including its markings, as it moves to the bench.
  const end=slot.worldToLocal(tray.localToWorld(new THREE.Vector3(0,.0135,0)));
  const orientation=slot.getWorldQuaternion(new THREE.Quaternion()).invert();
  const mid=start.clone().add(new THREE.Vector3(0,.025,.48));
  const insert=parts.get('mounted-source'),mount=parts.get('source-slot');
  const dock=insert.position.clone();
  // At the end of pickup the carrier faces the viewer and is level on the tray.
  const bench=slot.localToWorld(end.clone());
  const mounted=new THREE.Vector3(),approach=new THREE.Vector3();
  const beta=parts.get('beta-slot');
  // Lock the return path to the last installed position, even if the user
  // changes the isotope immediately after clicking to retrieve the source.
  function selectMount(s){
    const position=parts.get(sourcePosition(s).role);
    position.getWorldPosition(mounted).sub(bench);
    approach.copy(mounted).add(new THREE.Vector3(0,.041,.123));
  }
  const motion={position:0,from:0,to:0,start:null};
  let open,wasTaken,pickup=null,loaded;
  function transfer(t){
    motion.position=t;
    if(t<.62){
      const progress=t/.62;
      insert.position.lerpVectors(dock,approach,progress);
      if(beta)insert.position.y+=.054*Math.sin(Math.PI*progress);
    }
    else insert.position.lerpVectors(approach,mounted,(t-.62)/.38);
  }
  function place(t){
    if(t<.4)source.position.lerpVectors(start,mid,t/.4);
    else{
      const a=(t-.4)/.6;
      source.position.lerpVectors(mid,end,a);
      source.position.y+=.46*Math.sin(a*Math.PI);
    }
    source.quaternion.identity().slerp(orientation,t);
  }
  function update(s){
    for(const key of ['suit','visor','gloves']){
      const worn=!!s.ppe?.[key];
      parts.get('wear-'+key).visible=!worn;
      parts.get('worn-'+key).visible=worn;
    }
    const isotope=s.csTaken&&s.source!=='BG'?s.source:'CS';
    for(const tag of isotopes)tag.visible=tag.userData.isotope===isotope;
    if(open===undefined||reduced.matches)door.rotation.y=s.cabinetOpen?angle:0;
    open=!!s.cabinetOpen;
    if(wasTaken!==!!s.csTaken){
      pickup=wasTaken===false&&s.csTaken&&!reduced.matches?performance.now():null;
      wasTaken=!!s.csTaken;
      place(wasTaken&&pickup===null?1:0);
    }
    const installed=!!s.csTaken&&!!s.sourceOpen;
    if(loaded!==installed){
      if(installed){
        selectMount(s);
        if(motion.start!==null)transfer(0);
      }
      motion.from=motion.position;
      motion.to=Number(installed);
      motion.start=loaded===undefined||reduced.matches||!s.csTaken?null:performance.now();
      if(motion.start===null)transfer(motion.to);
      loaded=installed;
    }
    const powered=isDoseOn(s);
    button.position.y=buttonHeight-(powered ? .001 : 0);
    paint(s.dose,powered);
  }
  function animate(now){
    // An immediate close click must not swing the door through the moving prop.
    const clearingShelf=pickup!==null&&now-pickup<290;
    const target=open||clearingShelf?angle:0;
    if(Math.abs(door.rotation.y-target)>.001)door.rotation.y+=(target-door.rotation.y)*.23;
    else door.rotation.y=target;
    if(pickup!==null){
      const t=Math.min(1,(now-pickup)/720);
      place(t);
      if(t===1)pickup=null;
    }
    if(motion.start!==null){
      if(pickup!==null)motion.start=now;
      const t=Math.min(1,Math.max(0,(now-motion.start)/660));
      transfer(THREE.MathUtils.lerp(motion.from,motion.to,t*t*(3-2*t)));
      if(t===1)motion.start=null;
    }
  }
  // Keep the instrument above the floating utility windows.
  function frame(name,ratio,fov,host,fly){
    const station=stations[name],h=host.clientHeight,aspect=Math.max(.33,ratio);
    const top=Math.min(80,h*.19),bottom=Math.min(202,h*.32);
    const height=Math.max(.44,1-(top+bottom)/h);
    const v=Math.tan(fov*Math.PI/360)*2;
    const target=new THREE.Vector3(),offset=new THREE.Vector3();
    if(name==='source'){
      // Frame both the carrier and the mounted position above the floating panels.
      const gamma=kind==='gamma';
      const usable=Math.max(.39,1-(top+Math.min(245,h*.37))/h);
      const d=Math.max((gamma ? .343 : .47)/usable,(gamma ? .62 : .705)/aspect)/v;
      target.lerpVectors(mount.position,tray.position,.46);
      // The carrier is closer to the camera and needs extra clearance on portrait screens.
      if(!gamma)target.x-=.056*THREE.MathUtils.clamp((1-aspect)/.3,0,1);
      target.y+=gamma ? .01 : -.008;
      offset.set(gamma ? .18 : .045,gamma ? .55 : .39,1).normalize().multiplyScalar(d);
      const up=offset.clone().normalize().cross(new THREE.Vector3(0,1,0)).cross(offset).normalize();
      target.addScaledVector(up,-d*v*(bottom-top)/(2*h));
      fly(target.clone().add(offset),target);
      return;
    }
    if(name==='ppe'){
      // Stay between the workbench and the wardrobe, including on portrait displays.
      const span=Math.max(1.96/height,1.79/aspect),d=2.94;
      target.set(0,.91-span*(bottom-top)/(2*h),.15);
      offset.set(.03,.07,d);
      const lens=THREE.MathUtils.radToDeg(2*Math.atan(span/(2*d)));
      fly(station.localToWorld(target.clone().add(offset)),station.localToWorld(target),lens);
      return;
    }else if(name==='cabinet'){
      const d=Math.max(1.17/height,1.55/aspect)/v+.43;
      target.set(-.089,1.045,.26);
      offset.set(.18*d,.088*d,d);
    }else{
      const d=Math.max(.26/height,.34/aspect)/v;
      target.set(0,.024,0);
      offset.set(0,d,d*.19);
    }
    const shift=offset.length()*v*(bottom-top)/(2*h);
    if(name==='dose')target.z+=shift;
    else target.y-=shift;
    fly(station.localToWorld(target.clone().add(offset)),station.localToWorld(target));
  }
  function interaction(role){
    if(role?.startsWith('bay-')||role?.startsWith('worn-'))return 'wear-'+role.split('-')[1];
    if(role==='mounted-source'&&loaded)return role;
    if(role==='take-cs'||role==='mounted-source')return wasTaken?'cs-tray':'take-cs';
    return role;
  }
  return {update,animate,frame,interaction};
}

function displayPainter(displays){
  function display(name,w,h){
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=Math.round(768*h/w);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.flipY=false;
    displays[name].material=new THREE.MeshBasicMaterial({map,toneMapped:false});
    displays[name].castShadow=false;
    return {ctx:canvas.getContext('2d'),map};
  }
  const sheet=display('paper',.286,.2),screen=display('lcd',.049,.07);

  let last='';
  function update(dose,powered){
    const value=dose?accumulatedDose(dose).toFixed(2):'—';
    const key=[powered,value,dose?.startedAt,dose?.recordedUSv].join('/');
    if(key===last)return;
    last=key;
    const paper=sheet.ctx;
    paper.fillStyle='#f8faf8';paper.fillRect(0,0,768,540);
    paper.fillStyle='#143043';paper.font='bold 30px sans-serif';
    paper.fillText('实验操作辐射剂量记录表',71,78);
    paper.font='19px sans-serif';paper.fillText('教学仿真    /    累计剂量  μSv',43,121);
    paper.strokeStyle='#8296a4';paper.lineWidth=2;
    for(let i=0;i<8;i++)for(let j=0;j<3;j++)paper.strokeRect(40+140*j,150+42*i,140,42);
    for(const [i,label] of ['日期','开始值','结束值'].entries())paper.fillText(label,65+i*140,178);
    if(dose){
      paper.fillStyle='#15589c';
      paper.fillText(new Date(dose.startedAt).toLocaleDateString('zh-CN'),51,220);
      paper.fillText(dose.startUSv.toFixed(2),221,220);
      if(dose.recordedUSv!=null)paper.fillText(dose.recordedUSv.toFixed(2),361,220);
    }
    sheet.map.needsUpdate=true;
    const ctx=screen.ctx,dy=ctx.canvas.height/3;
    ctx.fillStyle=powered?'#def6ff':'#28343c';ctx.fillRect(0,0,768,ctx.canvas.height);
    if(!powered){
      ctx.fillStyle='#d4e1e7';ctx.textAlign='center';
      ctx.font='bold 116px sans-serif';ctx.fillText(dose?'已关机':'剂量仪',384,494);
      ctx.font='76px sans-serif';ctx.fillText('按红键开机',384,628);
    }else{
      ctx.textAlign='center';
      ['瞬时  μSv/h','平均  μSv/h','累计  μSv'].forEach((label,i)=>{
        ctx.fillStyle='#2259ab';ctx.fillRect(0,i*dy,768,100);
        ctx.fillStyle='white';ctx.font='66px sans-serif';ctx.fillText(label,384,i*dy+77);
        ctx.fillStyle='#072449';ctx.font='bold 226px monospace';
        ctx.fillText(i===2?value:RATE_USV_H.toFixed(2),384,i*dy+310);
      });
    }
    screen.map.needsUpdate=true;
  }
  return update;
}

import {isDoseOn,sourcePosition} from './preparation.js';
import {bindPpePointer} from './ppe-pointer.js';
import {bindPreparation} from './preparation-model.js';
import * as THREE from 'three';
import {REL_RAIL} from './instrument-config.js';
import {THICKNESS} from './physics.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {DRACOLoader} from '../vendor/DRACOLoader.js';

export async function createScene(host,kind,onPart,onMove,api){
  const scene=new THREE.Scene();scene.background=new THREE.Color('#e5ebef');scene.fog=new THREE.Fog('#e5ebef',3.6,13.5);
  const camera=new THREE.PerspectiveCamera(42,1,.004,30),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.appendChild(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.008;controls.zoomToCursor=true;controls.maxDistance=7;controls.maxPolarAngle=Math.PI*.53;
  scene.add(new THREE.HemisphereLight(0xfffcf5,0x778594,1.8));
  for(const[x,y,z,p]of [[-3,5,3,2],[3,3,1,1]]){const l=new THREE.DirectionalLight(0xffffff,p);l.position.set(x,y,z);if(x<0){l.castShadow=true;l.shadow.mapSize.set(2048,2048);Object.assign(l.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:14});l.shadow.radius=3;l.shadow.normalBias=.002;l.shadow.bias=-.0001;}scene.add(l);}
  const embedded=globalThis.__PHYSICS_LAB_OFFLINE__;
  const manager=new THREE.LoadingManager();
  if(embedded)manager.setURLModifier(url=>{const name=url.split('/').pop(),data=embedded.decoders?.[name];return data?'data:'+(name.endsWith('.wasm')?'application/wasm':'text/javascript')+';base64,'+data:url;});
  const draco=new DRACOLoader(manager).setDecoderPath('./vendor/draco/');
  const meta=embedded?.metadata||await fetch(`./assets/models/${kind}.json`,{cache:'no-store'}).then(r=>r.json());
  const loader=new GLTFLoader().setDRACOLoader(draco);
  const gltf=embedded?await loader.parseAsync(Uint8Array.from(atob(embedded.model),c=>c.charCodeAt(0)).buffer,''):await loader.loadAsync(`./assets/models/${kind}.glb${meta.assetRevision?'?v='+encodeURIComponent(meta.assetRevision):''}`);draco.dispose();
  const rail=meta.ruler||REL_RAIL;
  const root=gltf.scene;scene.add(root);root.updateMatrixWorld(true);
  const roles=new Map(),parts=new Map(),rest=new Map(),initialBoxes=new Map();
  root.traverse(o=>{if(kind==='relativity'&&o.isMesh&&o.userData.interaction==='static'&&o.name.includes('标尺银灰'))o.userData.interaction='scale';const role=o.userData.interaction;if(o.name.startsWith('PART_')){parts.set(role,o);rest.set(role,{position:o.position.clone(),quaternion:o.quaternion.clone()});}if(o.isMesh){if(!roles.has(role))roles.set(role,[]);roles.get(role).push(o);o.material.side=role?.startsWith('room_wall_')?THREE.FrontSide:THREE.DoubleSide;o.receiveShadow=true;if(role==='room_wall_ceiling'){o.material.emissive.set(0xb6bfbe);o.material.emissiveIntensity=.65;}if(o.material.name.includes('ROOM7_LightPanel')){o.material.emissive.set(0xebf1ee);o.material.emissiveIntensity=.85;}if(role?.startsWith('lab_door')&&o.material.transparent){o.material.depthWrite=false;o.renderOrder=2;}o.castShadow=role!=='lecture_board'&&role!=='cover'&&!role?.startsWith('room_wall_')&&(role!=='environment'||o.material.name.includes('桌架'));if(role==='cover'){o.material.transparent=true;o.material.depthWrite=false;o.renderOrder=5;}}});
  const preparation=bindPreparation(root,parts,kind);
  const screenCanvas=document.createElement('canvas');screenCanvas.width=1024;screenCanvas.height=560;const screenTexture=new THREE.CanvasTexture(screenCanvas);screenTexture.colorSpace=THREE.SRGBColorSpace;
  const[a,b]=meta.screen,screen=new THREE.Mesh(new THREE.PlaneGeometry((b[0]-a[0])*.96,(b[2]-a[2])*.94),new THREE.MeshBasicMaterial({map:screenTexture,toneMapped:false}));screen.position.set((a[0]+b[0])/2,(a[2]+b[2])/2,-a[1]+.0012);screen.userData.interaction='scope';scene.add(screen);
  const computerButton=parts.get('computer')||roles.get('computer')?.[0];
  if(!computerButton)throw Error('模型缺少电脑主机电源部件，请重新导出模型');
  const computerRest=computerButton.position.clone();let computerLast=null,computerPressTime=-Infinity,screenBrightness=0;
  const hvMesh=roles.get('hv_display')?.[0];let hvTexture=null,hvCanvas=null,hvPanel=null;
  if(hvMesh){const box=new THREE.Box3().setFromObject(hvMesh),sz=box.getSize(new THREE.Vector3()),c=box.getCenter(new THREE.Vector3());hvCanvas=document.createElement('canvas');hvCanvas.width=420;hvCanvas.height=180;hvTexture=new THREE.CanvasTexture(hvCanvas);hvTexture.colorSpace=THREE.SRGBColorSpace;hvPanel=new THREE.Mesh(new THREE.PlaneGeometry(sz.x*.95,sz.y*.90),new THREE.MeshBasicMaterial({map:hvTexture,toneMapped:false}));hvPanel.position.set(c.x,c.y,box.max.z+.0002);hvPanel.userData.interaction='hv';scene.add(hvPanel);}
  for(const[role,part]of parts){const box=new THREE.Box3().setFromObject(part);initialBoxes.set(role,box.clone());if(role.startsWith('tweezers_')||['power','pump','hv','gain','lower','upper','computer','gloves','dose-button'].includes(role)){const local=box.clone().applyMatrix4(part.matrixWorld.clone().invert()).expandByScalar(role.startsWith('tweezers_')||role==='computer'||role==='dose-button'?.006:.002),sz=local.getSize(new THREE.Vector3());const proxy=new THREE.Mesh(new THREE.BoxGeometry(sz.x,sz.y,sz.z),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false}));proxy.position.copy(local.getCenter(new THREE.Vector3()));proxy.userData.interaction=role;part.add(proxy);}}
  // Only the visible grip is a cover hit target; glass passes picks through.
  let coverHandle=null;
  if(kind==='relativity'&&parts.has('cover')){
    const cover=parts.get('cover');
    // The GLB exports the raised hinge and its attached handle.
    if(cover.userData.initiallyOpen)rest.get('cover').quaternion.identity();
    cover.quaternion.copy(rest.get('cover').quaternion);

    for(const panel of roles.get('cover')){
      const edge=panel.material.name.includes('厚边');
      panel.material.color.set(edge?0x6b99a6:0xb0d6e1);
      panel.material.opacity=edge ? .65 : .105;
    }
    coverHandle=roles.get('cover-grip')?.[0];
    if(!coverHandle)throw Error('缺少透明罩把手，请重新导出模型。');
    cover.quaternion.copy(coverPose(api.get().cover));
  }
  function coverPose(closed){
    const rotation=rest.get('cover').quaternion.clone();
    if(!closed)rotation.multiply(new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1,0,0),THREE.MathUtils.degToRad(meta.rigs.cover.openAngleDegrees)));
    return rotation;
  }
  let screw=null;if(roles.has('screw')){const box=new THREE.Box3();for(const o of roles.get('screw'))box.expandByObject(o);screw=new THREE.Group();screw.position.copy(box.getCenter(new THREE.Vector3()));scene.add(screw);for(const o of roles.get('screw'))screw.attach(o);}
  let selectedTool=null,held=null,press=null,cameraTween=null,entryLocked=false,entryTimer=null;
  const pointer=bindPpePointer(renderer.domElement,{
    pick,get:api.get,onPart,locked:()=>entryLocked||!!held,
    cancel:()=>{press=null;controls.enabled=!entryLocked;}
  });

  const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.29);
  const tray=kind==='gamma'?new THREE.Vector3(meta.plateCenter[0],meta.plateCenter[2],-meta.plateCenter[1]):null;
  const dropOutline=tray?new THREE.Mesh(new THREE.RingGeometry(.058,.062,64),new THREE.MeshBasicMaterial({color:0x167a7d,side:THREE.DoubleSide,transparent:true,opacity:.75,depthWrite:false})):null;
  if(dropOutline){dropOutline.name='sample-drop-ring';dropOutline.rotation.x=-Math.PI/2;dropOutline.position.copy(tray).add(new THREE.Vector3(0,.006,0));dropOutline.visible=false;scene.add(dropOutline);}
  const hintElement=document.querySelector('#part-hint');
  const hint=text=>{
    const help=text||(matchMedia('(pointer:coarse)').matches?'拖动旋转 · 双指缩放':'拖动旋转 · 滚轮缩放 · Shift + 拖动平移');
    if(hintElement.textContent!==help)hintElement.textContent=hintElement.title=help;
  };
  hint('');
  renderer.domElement.addEventListener('pointerleave',()=>{if(!press&&!held)hint('');});
  const safe=fn=>{try{return fn();}catch(e){api.notice(e.message,e.severity,e.destination);return false;}};
  const normalFov=42;
  function fly(position,target,fov=normalFov){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      cameraTween=null;
      camera.position.copy(position);
      controls.target.copy(target);
      camera.fov=fov;
      camera.updateProjectionMatrix();
      controls.update();
      return;
    }
    cameraTween={from:camera.position.clone(),to:position,targetFrom:controls.target.clone(),
      targetTo:target,fovFrom:camera.fov,fov,time:performance.now()};
  }
  function roomOverview(){
    // Match Blender camera 07, fitting both cabinets in a landscape viewport.
    const fov=Math.min(98,THREE.MathUtils.radToDeg(2*Math.atan(.71/camera.aspect)));
    fly(new THREE.Vector3(-.11,1.13,3.11),new THREE.Vector3(-.035,-.14,-.72),fov);
  }
  function overviewPosition(){
    // Keep the full bench visible in narrower embedded viewports.
    const distance=Math.min(3.75,Math.max(2.32,.5+1.54/camera.aspect));
    return new THREE.Vector3(.02,.18+.272*distance,distance);
  }
  let station=null;
  function visitStation(name){
    if(held||selectedTool)cancelCarry();
    hint('');
    if(!name)return home();
    station=name;
    preparation.frame(name,camera.aspect,normalFov,host,fly);
  }
  controls.addEventListener('start',()=>{if(!entryLocked){station=null;cameraTween=null;}});
  function home(){station=null;fly(overviewPosition(),new THREE.Vector3(-.03,.18,0));}
  function showEntrance(){entryLocked=true;cancelCarry();controls.enabled=false;home();}
  function enterLaboratory(){entryLocked=false;controls.enabled=true;home();}
  function center(role){
    if(role==='dose')return roles.get('dose').find(o=>o.userData.display==='lcd').getWorldPosition(new THREE.Vector3());
    if(role==='source-slot'||role==='beta-slot'){
      const local=kind==='relativity'?new THREE.Vector3(0,-.028,.035):new THREE.Vector3(0,-.014,0);
      return parts.get(role).localToWorld(local);
    }
    if(role==='cs-tray'&&api.get().csTaken)return parts.get('take-cs').localToWorld(new THREE.Vector3(0,.047,0));
    if(role==='wear-gloves'){
      const palm=parts.get(role).children.find(o=>o.name.includes('薄壁掌指'));
      if(palm)return new THREE.Box3().setFromObject(palm).getCenter(new THREE.Vector3());
    }
    if(role==='cover'&&coverHandle)return coverHandle.getWorldPosition(new THREE.Vector3());if(role==='inspect_probe'){const bodies=(roles.get(role)||[]).map(o=>new THREE.Box3().setFromObject(o)).sort((a,b)=>b.getSize(new THREE.Vector3()).y-a.getSize(new THREE.Vector3()).y);if(bodies.length){const p=bodies[0].getCenter(new THREE.Vector3());p.y=bodies[0].min.y+(bodies[0].max.y-bodies[0].min.y)*.2;return p;}}const object=parts.get(role);if(object)return new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());const box=new THREE.Box3();for(const o of roles.get(role)||[])box.expandByObject(o);return box.getCenter(new THREE.Vector3());}
  function focus(role){
    if(role==='gloves'||role?.startsWith('wear-'))return visitStation('ppe');
    if(['dose','dose-sheet','dose-button'].includes(role))return visitStation('dose');
    if(['source-slot','beta-slot','mounted-source','cs-tray'].includes(role))return visitStation('source');
    if(['cabinet-door','take-cs'].includes(role))return visitStation('cabinet');
    station=null;
    if(!parts.has(role)&&!roles.has(role))return;
    const c=center(role);
    if(kind==='relativity'&&(role==='probe'||role==='scale')){
      station=role;
      // Look straight across the pointer centreline so the reading stays aligned.
      const target=new THREE.Vector3(parts.get('probe').position.x,.20,-.055);
      const distance = role === 'scale' ? .27 : .48;
      // Reserve the upper portion of a portrait screen for the magnifier.
      if(host.clientWidth<=600&&host.clientHeight>host.clientWidth){
        target.addScaledVector(new THREE.Vector3(0,.62,-1).normalize(),distance*.10);
      }
      fly(target.clone().add(new THREE.Vector3(0,distance,distance*.62)),target);
      return;
    }
    if(role==='lecture_board'){const d=Math.max(2.4,1.6/Math.max(.35,camera.aspect));fly(c.clone().add(new THREE.Vector3(-d,.04,.05)),c);return;}if(role==='material_sheet'){const distance=Math.max(.33,.16/Math.max(.35,camera.aspect));fly(c.clone().add(new THREE.Vector3(0,distance,.015)),c);return;}const panel=['hv','gain','power','lower','upper'].includes(role),d=role==='computer'?.32:panel?.27:role.startsWith('plate')||role.startsWith('tweezers')?.44:.70;fly(c.clone().add(new THREE.Vector3(0,panel?.035:d*.6,panel?d:d*.85)),c);}
  function view(name){
    if(['ppe','dose','cabinet','source'].includes(name))return visitStation(name);
    station=null;
    if(name==='overview'){station='overview';roomOverview();}else if(name==='spectrometer')fly(new THREE.Vector3(.40,.88,1.14),new THREE.Vector3(.32,.305,-.04));else if(name==='pump')focus('pump');else if(name==='probe')focus('probe');else if(name==='material-sheet')focus('material_sheet');else if(name==='top')fly(new THREE.Vector3(-.12,1.3,.08),new THREE.Vector3(-.12,.02,0));else if(name==='bench'){if(kind==='relativity')fly(new THREE.Vector3(0,.85,1.95),new THREE.Vector3(0,.15,0));else fly(new THREE.Vector3(-.08,.68,1.55),new THREE.Vector3(-.12,.15,0));}else if(name==='panel'){if(kind==='gamma'){const c=center('hv').lerp(center('lower'),.5);fly(c.clone().add(new THREE.Vector3(0,.07,.52)),c);}else focus('probe');}else if(name==='samples')fly(new THREE.Vector3(-.565,.62,.54),new THREE.Vector3(-.565,.065,.11));else if(name==='detector')focus('inspect_probe');else if(name==='rear'){if(kind==='relativity'){const c=center('probe');fly(c.clone().add(new THREE.Vector3(0,.3,-.85)),c);}else fly(new THREE.Vector3(-.48,.43,-.75),new THREE.Vector3(-.43,.12,.10));}}
  function resize(){if(host.clientWidth<1||host.clientHeight<1)return;renderer.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();if(station==='overview')roomOverview();else if(station==='probe'||station==='scale')focus(station);else if(station)visitStation(station);}
  const observer=new ResizeObserver(resize);observer.observe(host);resize();camera.position.copy(overviewPosition());controls.target.set(-.03,.18,0);controls.update();
  function ray(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(mouse,camera);}
  // Translate along the cursor ray, independently of the old orbit pivot.
  // Keep a small physical surface clearance instead of stopping at min orbit radius.
  renderer.domElement.addEventListener('wheel',e=>{
    e.preventDefault();e.stopImmediatePropagation();
    if(entryLocked||!controls.enabled||held||press||e.deltaY===0)return;
    cameraTween=null;station=null;ray(e);root.updateMatrixWorld(true);
    const hit=raycaster.intersectObjects([root,screen,computerButton,...(hvPanel?[hvPanel]:[])],true).find(h=>visible(h.object)&&h.object.isMesh&&h.object.material?.colorWrite!==false&&(h.object.material?.opacity??1)>=.45&&roleOf(h.object)!=='cover');
    const forward=camera.getWorldDirection(new THREE.Vector3()),distance=camera.position.distanceTo(controls.target);
    const pixels=Math.min(600,Math.abs(e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?renderer.domElement.clientHeight:1)),fraction=1-Math.exp(-pixels*.0012);
    let step;
    if(e.deltaY<0){
      const depth=hit?hit.point.clone().sub(camera.position).dot(forward):distance;
      controls.target.copy(camera.position).addScaledVector(forward,Math.max(.08,depth));
      step=Math.max(.0015,(hit?.distance??Math.max(distance,.3))*fraction);
      if(hit)step=Math.min(step,Math.max(0,hit.distance-.006));
    }else step=-Math.min(.6,Math.max(distance,.3)*fraction);
    const next=camera.position.clone().addScaledVector(raycaster.ray.direction,step),center=new THREE.Vector3(0,.1,0),offset=next.clone().sub(center);
    if(offset.length()>7)next.copy(center).add(offset.setLength(7));
    const delta=next.sub(camera.position);camera.position.add(delta);controls.target.add(delta);controls.update();
  },{capture:true,passive:false});
  function roleOf(o){let role=o.userData.interaction;while(!role&&o.parent){o=o.parent;role=o.userData.interaction;}if(role==='cover-grip')return 'cover';if(role?.startsWith('room_wall_'))return 'environment';if(role?.startsWith('tweezer_'))role='tweezers_'+role.split('_')[1];return preparation.interaction(role);}
  function visible(o){while(o){if(!o.visible)return false;o=o.parent;}return true;}
  function pick(e){ray(e);root.updateMatrixWorld(true);for(const hit of raycaster.intersectObjects([root,screen,computerButton,...(hvPanel?[hvPanel]:[]),...(screw?[screw]:[])],true)){if(!visible(hit.object))continue;const role=roleOf(hit.object);if(role==='keyboard')continue;if(role==='cover'&&kind==='relativity'&&hit.object!==coverHandle)continue;if(selectedTool&&role===selectedTool)continue;if(role&&role!=='static'&&role!=='environment')return {role,point:hit.point};return null;}return null;}
  function pointerPoint(e,height=.25){ray(e);plane.constant=-height;return raycaster.ray.intersectPlane(plane,new THREE.Vector3());}
  function projectWorld(v){const p=v.clone().project(camera),r=renderer.domElement.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};}
  const motions=new Map();
  function motion(object,to,duration=220,arc=.018){motions.set(object,{from:object.position.clone(),to:to.clone(),start:performance.now(),duration,arc});}
  function releaseTool(){if(!selectedTool)return;const role=selectedTool,tool=parts.get(role);tool.userData.followTarget=null;motion(tool,rest.get(role).position,300,.025);const id=role.split('_')[1];for(let i=0;i<2;i++){const arm=parts.get(`tweezer_${id}_arm_${i}`);if(arm)arm.userData.gripTarget=rest.get(`tweezer_${id}_arm_${i}`).quaternion.clone();}selectedTool=null;api.get().tweezers=false;}
  function moveTool(p,closed=false){const tool=parts.get(selectedTool);if(!tool)return;const tipOffset=initialBoxes.get(selectedTool).max.z-rest.get(selectedTool).position.z;motions.delete(tool);tool.userData.followTarget=new THREE.Vector3(p.x,p.y+.008,p.z-tipOffset);const id=selectedTool.split('_')[1];for(let i=0;i<2;i++){const name=`tweezer_${id}_arm_${i}`,arm=parts.get(name);if(arm)arm.userData.gripTarget=rest.get(name).quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),closed?(i===0?.018:-.018):(i===0?-.055:.055)));}}
  function cancelCarry(){if(held){parts.get(held.role).position.copy(held.original);held=null;api.get().manipulating=false;}releaseTool();selectedTool=null;if(dropOutline)dropOutline.visible=false;api.notify?.();}
  function carryTarget(){if(!held)return null;const target=held.installed?rest.get(held.role).position.clone():tray.clone();if(!held.installed)target.y+=api.get().plates.reduce((sum,p)=>sum+p.thickness*.001,0);return target;}
  function carryPoint(e){const target=carryTarget();return target?pointerPoint(e,target.y):null;}
  function moveCarry(e){const target=carryTarget(),p=carryPoint(e);if(!p){if(dropOutline)dropOutline.visible=false;return;}const ready=Math.hypot(p.x-target.x,p.z-target.z)<=.085;const destination=p.clone().add(new THREE.Vector3(0,.025,0));parts.get(held.role).userData.carryTarget=destination;moveTool(destination,true);if(dropOutline){dropOutline.position.copy(target).add(new THREE.Vector3(0,.003,0));dropOutline.visible=ready;dropOutline.material.color.set(0x32d18a);}hint(ready?(held.installed?'已对准原片组：松开鼠标归还，无需按键':'已对准托盘：松开鼠标放置，无需按键'):(held.installed?'拖回绿色原片组轮廓内松开；Esc取消':'拖到探头下方的绿色托盘轮廓内松开；Esc取消'));}
  function beginPlate(role,e){const s=api.get();if(s.running)throw Error('先停止采集，再取放样品');if(!s.gloves)throw Error('先在穿戴区点击防护手套');if(!selectedTool)throw Error('先点击桌上的镊子拿起工具，再夹取吸收片');const[,material,n]=role.split('_'),index=Number(n),installed=s.plates.some(p=>p.material===material&&p.index===index);if(installed&&index!==s.plates.length-1)throw Error('只能夹取托盘最上面的吸收片');if(!installed&&(s.plates.length&&s.material!==material||index!==(s.material===material?s.plates.length:0)))throw Error('请夹取对应片组下一片；换材料前先清空托盘');const part=parts.get(role);held={role,material,index,installed,original:part.position.clone()};s.manipulating=true;moveCarry(e);}
  function drop(e){if(!held)return;const p=carryPoint(e),target=carryTarget();if(!p)return;if(Math.hypot(p.x-target.x,p.z-target.z)>.085){hint('尚未对准：吸收片仍在镊子中。继续按住拖到目标轮廓，变绿后松开；Esc取消。');return;}const action=held.installed?'remove':'add',material=held.material,plate=parts.get(held.role),from=plate.position.clone();parts.get(held.role).position.copy(held.original);api.get().manipulating=false;try{api.act(action,material);const seated=target.clone();if(action==='add')seated.y+=api.get().plates.at(-1).thickness*.0005;plate.position.copy(from);motion(plate,seated,220,.006);held=null;if(dropOutline)dropOutline.visible=false;moveTool(p,false);hint(action==='add'?`已成功放置第${api.get().plates.length}片${material}吸收片，可重新采谱。`:'吸收片已归回原片组。');api.notify?.();}catch(e){api.get().manipulating=true;api.notice(e.message,e.severity,e.destination);}}
  function beginRail(e,hit,s){
    lock(e);
    // Use the rail parallel passing through the exact point grabbed. The distance
    // in pixels per cm varies with the camera, zoom and depth of the grab.
    const endpoint=x=>hit.point.clone().add(new THREE.Vector3((x-s.x)*rail.worldPerCM,0,0));
    Object.assign(press,{type:'rail',min:endpoint(rail.min),max:endpoint(rail.max),drag:{}});
  }
  function moveRail(){
    if(!press.moved||press.blocked)return;
    const at=new THREE.Vector3();
    // pick() has already updated the camera ray for this pointer event.
    raycaster.ray.distanceSqToSegment(press.min,press.max,undefined,at);
    const x=THREE.MathUtils.clamp(rail.min+(at.x-press.min.x)/rail.worldPerCM,rail.min,rail.max);
    press.blocked=!safe(()=>{
      onMove(x,press.drag);
      hint('探测器位置 x = '+api.get().x.toFixed(2)+' cm · 松开鼠标定位');
      return true;
    });
  }
  function lock(e){controls.enabled=false;cameraTween=null;renderer.domElement.setPointerCapture(e.pointerId);}
  renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0)return;if(entryLocked){const hit=pick(e);e.preventDefault();e.stopImmediatePropagation();if(hit?.role?.startsWith('lab_door'))onPart('lab_door');return;}if(e.shiftKey&&!held){press=null;controls.enabled=!entryLocked;return;}const hit=pick(e);press={x:e.clientX,y:e.clientY,hit,moved:false};if(held){lock(e);press.type='carry';press.wasCarrying=true;return;}if(!hit)return;const s=api.get(),role=hit.role;if(kind==='gamma'&&!s.gloves&&(role.startsWith('tweezers_')||role.startsWith('plate_'))){press=null;safe(()=>api.requireGloves());return;}if(s.sessionEnded&&!['dose','dose-sheet','scope','keyboard','scale','screw','gauge','material_sheet','inspect_probe','gloves','lecture_board'].includes(role)){press=null;api.notice('本次实验已结束。请在结束窗口中点击“重新开始实验”后操作仪器。');return;}if(['hv','gain','upper','lower'].includes(role)){if(s.running){api.notice('先停止采集，再调节旋钮');return;}lock(e);press.type='dial';press.key=role==='gain'?'fine':role;press.base=s[press.key];}else if(role==='probe'&&kind==='relativity'){beginRail(e,hit,s);}else if(role==='cover'){lock(e);press.type='cover';}else if(role.startsWith('plate_')){lock(e);safe(()=>{beginPlate(role,e);press.type='carry';});}},true);
  function showPartHint(role){
    const s=api.get();
    if(role==='mounted-source'&&!s.sourceOpen)role=sourcePosition(s).role;
    if(role==='dose-button')hint(s.sessionEnded?'实验已结束':isDoseOn(s)?'剂量仪电源 · 点击关机':'剂量仪电源 · 点击开机');
    else if(role?.startsWith('wear-')&&s.ppe?.[role.slice(5)])hint('已穿戴 · 右键或长按这个柜格可放回');
    else if(role==='source-slot'||role==='beta-slot'){
      const name=kind==='gamma'?'探头下方源位':role==='beta-slot'?'左侧 β 源位':'右侧 γ 定标器';
      if(kind==='relativity'&&s.cover&&s.source!=='BG')return hint(name+' · 请先打开透明罩');
      hint(name+(s.source==='BG'?' · 本底无需装源':role!==sourcePosition(s).role?' · 当前核素应使用'+sourcePosition(s).label:s.sourceOpen?' · 点击取出':' · 点击装入'));
    }
    else if(role==='probe'&&s.cover)hint('点击查看标尺 · 打开透明罩后可调位');
    else if(role==='cs-tray'&&s.sourceOpen)hint('虚拟源已装入 · 点击仪器源位取出');
    else hint(partLabel(role)||'');
  }
  renderer.domElement.addEventListener('pointermove',e=>{const hit=pick(e);pointer.move(hit,!!held);if(press){const delta=(e.clientX-press.x)-(e.clientY-press.y);press.moved||=Math.hypot(e.clientX-press.x,e.clientY-press.y)>4;if(press.type==='dial')safe(()=>{const scale={hv:1.25,fine:.005,upper:1.3,lower:1.3}[press.key],range={hv:[0,1000],fine:[1,3],upper:[api.get().lower+1,511],lower:[0,api.get().upper-1]}[press.key];let value=Math.max(range[0],Math.min(range[1],press.base+delta*scale*(e.shiftKey?.1:1)));value=press.key==='fine'?Math.round(value*100)/100:Math.round(value);api.set(press.key,value);hint(`${partLabel(press.hit.role)}：${value}${press.key==='hv'?' V':''}`);});else if(press.type==='rail')moveRail();else if(press.type==='carry'&&held){moveCarry(e);}}else if(held)moveCarry(e);else if(selectedTool){if(hit?.role?.startsWith('plate_')){const c=center(hit.role);moveTool(c.clone().add(new THREE.Vector3(0,.018,0)),false);}else{const p=pointerPoint(e,.065);if(p)moveTool(p,false);}hint('镊子已拿起：点击或拖动吸收片；放片后可直接继续。Esc或点击空白桌面归还。');}else{
      showPartHint(hit?.role);
    }});
  renderer.domElement.addEventListener('pointerup',e=>{if(!press)return;try{
    if(press.type==='rail'&&press.moved&&!press.blocked){
      hint('探测器位置 x = '+api.get().x.toFixed(2)+' cm · 点击查看标尺');
    }else if(press.type==='carry'&&held&&(press.moved||press.wasCarrying))drop(e);else if(press.type==='cover'&&press.moved)safe(()=>api.act('cover'));else if(!press.hit&&!press.moved&&selectedTool&&!held){cancelCarry();hint('镊子已放回原位。');}else if(press.hit&&!press.moved){const role=press.hit.role;if(role.startsWith('tweezers_'))safe(()=>{if(api.get().running)throw Error('先停止采集');releaseTool();selectedTool=role;api.set('tweezers',true);motion(parts.get(role),rest.get(role).position.clone().add(new THREE.Vector3(0,.025,0)),180,.008);const id=role.split('_')[1];for(let i=0;i<2;i++){const arm=parts.get(`tweezer_${id}_arm_${i}`);if(arm)arm.userData.gripTarget=rest.get(`tweezer_${id}_arm_${i}`).quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),i===0?-.055:.055));}hint('镊子已拿起：可连续取放。Esc或点击空白桌面归还。');});else if(['power','pump'].includes(role))safe(()=>{if(kind==='relativity'&&role==='power')onPart('power_terminal');else api.act(role);});else if(!['hv','gain','upper','lower','probe'].includes(role)){
      onPart(role);
      if(role.startsWith('wear-')||['dose-button','cs-tray','source-slot','beta-slot','mounted-source'].includes(role))showPartHint(role);
    }else if(role==='probe')onPart('scale');}}finally{press=null;controls.enabled=!entryLocked;}});
  renderer.domElement.addEventListener('pointercancel',()=>{press=null;controls.enabled=!entryLocked;cancelCarry();});renderer.domElement.addEventListener('lostpointercapture',()=>{press=null;controls.enabled=!entryLocked;});window.addEventListener('blur',()=>{press=null;controls.enabled=!entryLocked;cancelCarry();});renderer.domElement.addEventListener('dblclick',e=>{if(entryLocked)return;const hit=pick(e);if(hit){focus(hit.role);if(kind==='gamma'&&['inspect_probe','material_sheet'].includes(hit.role))onPart(hit.role);}});window.addEventListener('keydown',e=>{if(e.key==='Escape'){press=null;controls.enabled=!entryLocked;cancelCarry();}});
  let cable=null,lastX=null;
  function update(s,paint,paintScreen=true){
    preparation.update(s);
    pointer.update(s);
    if(!s.gloves&&selectedTool&&!held)releaseTool();
    if(kind==='relativity')controls.enabled=!entryLocked&&!['dial','rail','cover','carry'].includes(press?.type);
    const dx=(s.x-rail.reference)*rail.worldPerCM;
    if(parts.has('probe')){
      const x=rail.zeroWorldX+s.x*rail.worldPerCM;
      parts.get('probe').position.x=x;
      if(lastX!==null&&s.x!==lastX&&press?.type!=='rail')hint('探测器位置 x = '+s.x.toFixed(2)+' cm · 点击查看标尺');
      // Follow a preset in the dedicated ruler view. A mouse drag keeps its
      // own camera fixed and manual orbit/zoom leaves the dedicated view.
      if(s.x!==lastX&&press?.type!=='rail'&&(station==='probe'||station==='scale')){
        if(cameraTween)cameraTween.to.x=cameraTween.targetTo.x=x;
        else camera.position.x=controls.target.x=x;
      }
    }
    if(screw)screw.rotation.x=-dx/.003*Math.PI*2;if(parts.has('cover')){const cover=parts.get('cover');cover.position.copy(rest.get('cover').position);cover.userData.targetQuaternion=coverPose(s.cover);}for(const role of ['hv','gain','upper','lower'])if(parts.has(role)){const v=role==='gain'?(s.fine-1)/2:s[role]/(role==='hv'?1000:511),angle=v*Math.PI*20;parts.get(role).quaternion.copy(rest.get(role).quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-angle));}for(const role of ['power','pump'])if(parts.has(role))parts.get(role).userData.targetQuaternion=new THREE.Quaternion().copy(rest.get(role).quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),s[role]?.20:-.20));
    if(kind==='gamma')for(const[role,part]of parts)if(role.startsWith('plate_')&&held?.role!==role&&!motions.has(part)){const[,m,n]=role.split('_'),index=Number(n),i=s.plates.findIndex(p=>p.material===m&&p.index===index),original=meta.sampleThickness?.[m]?.[index]??({Al:9.54,Cu:2.875,Pb:1.68}[m]);const actual=i<0?THICKNESS[m][index]:s.plates[i].thickness;part.scale.y=actual/original;if(i<0){part.position.copy(rest.get(role).position);const base=Math.min(...[...parts.keys()].filter(k=>k.startsWith('plate_'+m+'_')).map(k=>{const j=Number(k.split('_')[2]);return rest.get(k).position.y-(meta.sampleThickness?.[m]?.[j]??({Al:9.54,Cu:2.875,Pb:1.68}[m]))*.0005;}));part.position.y=base+THICKNESS[m].slice(index+1).reduce((a,b)=>a+b,0)*.001+actual*.0005;}else{const height=s.plates.slice(0,i).reduce((t,p)=>t+p.thickness*.001,0);part.position.set(tray.x,tray.y+height+actual*.0005,tray.z);}}
    if(computerLast!==s.computerOn){if(computerLast!==null)computerPressTime=performance.now();computerLast=s.computerOn;}if(hvCanvas&&paintScreen){const ctx=hvCanvas.getContext('2d');ctx.fillStyle='#111c1b';ctx.fillRect(0,0,420,180);ctx.fillStyle='#e2c68c';ctx.font='90px monospace';ctx.textAlign='right';ctx.fillText(s.power?String(s.hv).padStart(3,'0'):'',380,126);hvTexture.needsUpdate=true;}if(paintScreen){paint(screenCanvas,true);screenTexture.needsUpdate=true;}
    if(kind==='relativity'&&s.x!==lastX&&parts.has('probe')){
      // Anchor to the signal socket, not the bounding-box centre of the slide.
      const spec=meta.mountAlignment?.cable||{probeLocal:[0,.137,.158],fixedWorld:[-.414,.037,.117],radius:.0015},probe=parts.get('probe');
      probe.updateWorldMatrix(true,false);
      const start=probe.localToWorld(new THREE.Vector3(...spec.probeLocal)),end=new THREE.Vector3(...spec.fixedWorld);
      const curve=new THREE.CatmullRomCurve3([start,start.clone().add(new THREE.Vector3(0,-.025,.032)),new THREE.Vector3(start.x-.012,.064,.207),new THREE.Vector3(end.x+.010,.047,.190),end],false,'centripetal');
      const geometry=new THREE.TubeGeometry(curve,72,spec.radius,8,false);
      if(!cable){cable=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({color:0x202626}));cable.name='probe-signal-cable';scene.add(cable);}else{cable.geometry.dispose();cable.geometry=geometry;}
      lastX=s.x;
    }}
  // The enlarged ruler is a second view of the same GLB, including its real
  // ticks and moving index. The narrow depth range excludes the outer lid.
  const lens=new THREE.OrthographicCamera(-.0475,.0475,.0175,-.0175,.45,.56);
  const viewport=new THREE.Vector4();
  let rulerCanvas=null,rulerX=null;
  function requestRuler(canvas){rulerCanvas=canvas;}
  function paintRuler(){
    const canvas=rulerCanvas;
    rulerCanvas=null;
    if(!canvas||!parts.has('probe'))return;
    const x=parts.get('probe').position.x;
    if(x===rulerX)return;
    renderer.getViewport(viewport);
    const width=Math.floor(Math.min(viewport.z,viewport.w*canvas.width/canvas.height,canvas.width/renderer.getPixelRatio()));
    if(width<1)return;
    const height=Math.round(width*canvas.height/canvas.width);
    lens.position.set(x,.209+.425,-.085+.263);
    lens.lookAt(x,.209,-.085);
    // Copy the detail before the normal render so the main camera never moves.
    const shadows=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      renderer.setViewport(0,0,width,height);
      renderer.render(scene,lens);
      const dpr=renderer.getPixelRatio(),w=Math.round(width*dpr),h=Math.round(height*dpr);
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(renderer.domElement,0,renderer.domElement.height-h,w,h,0,0,canvas.width,canvas.height);
      rulerX=x;
    }finally{
      renderer.setViewport(viewport);
      renderer.shadowMap.autoUpdate=shadows;
    }
  }
  let frame;function animate(){if(held){const plate=parts.get(held.role);if(plate.userData.carryTarget)plate.position.lerp(plate.userData.carryTarget,.32);}const now=performance.now();preparation.animate(now);for(const [object,m]of motions){const t=Math.min(1,(now-m.start)/m.duration),q=t*t*(3-2*t);object.position.lerpVectors(m.from,m.to,q);object.position.y+=Math.sin(t*Math.PI)*m.arc;if(t===1)motions.delete(object);}for(const [role,object]of parts){if(role.startsWith('tweezers_')&&object.userData.followTarget)object.position.lerp(object.userData.followTarget,.32);if(role.startsWith('tweezer_')&&object.userData.gripTarget)object.quaternion.slerp(object.userData.gripTarget,.3);}screenBrightness+=( (api.get().computerOn?1:0)-screenBrightness)*.16;screen.material.color.setScalar(screenBrightness);const pressAge=(performance.now()-computerPressTime)/260;computerButton.position.copy(computerRest);if(pressAge<1)computerButton.position.z-=Math.sin(pressAge*Math.PI)*.002;frame=requestAnimationFrame(animate);if(cameraTween){const t=Math.min(1,(performance.now()-cameraTween.time)/550),q=t*t*(3-2*t);if(cameraTween.fovFrom!==cameraTween.fov){
    camera.fov=THREE.MathUtils.lerp(cameraTween.fovFrom,cameraTween.fov,q);
    camera.updateProjectionMatrix();
  }
  camera.position.lerpVectors(cameraTween.from,cameraTween.to,q);controls.target.lerpVectors(cameraTween.targetFrom,cameraTween.targetTo,q);if(t===1)cameraTween=null;}for(const role of ['power','pump','cover','lab_door','lab_door_right']){const p=parts.get(role);if(p?.userData.targetQuaternion)p.quaternion.slerp(p.userData.targetQuaternion,.2);}controls.update();if(rulerCanvas)paintRuler();renderer.render(scene,camera);}animate();
  return {scene,camera,renderer,roles,parts,requestRuler,visitStation,screenCanvas,rail,update,home,view,focus,showEntrance,enterLaboratory,pointerReading:()=>parts.has('probe')?Number(((parts.get('probe').position.x-rail.zeroWorldX)/rail.worldPerCM).toFixed(2)):null,projected:role=>projectWorld(center(role)),projectWorld,tray,rest,manipulation:()=>({selectedTool,held:held?{role:held.role,installed:held.installed}:null}),cancelCarry,dispose(){pointer.dispose();clearTimeout(entryTimer);cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.dispose();}};
}
export function partLabel(role){if(role?.startsWith('plate_'))return '吸收片：用镊子夹持并拖放；只能操作下一片或托盘最上片';if(role?.startsWith('tweezers_'))return '镊子：点击拿起后连续取放；Esc或点击空白桌面归还';if(role?.startsWith('link_'))return '接线口：点击查看连接，断电后操作';return {'wear-suit':'点击穿上防护服','wear-visor':'点击戴上透明防护帽','wear-gloves':'点击戴上手套','cabinet-door':'点击开合虚拟源柜','take-cs':'点击取出虚拟 ¹³⁷Cs 源','cs-tray':'点击台面源装入仪器','source-slot':'点击源位装入虚拟源','mounted-source':'点击取出虚拟源',lecture_board:'实验公式黑板：点击放大查看',lab_door:'实验室门：点击阅读入室注意事项',material_sheet:'材料参数纸：点击打开清晰参数表，可放大查看',inspect_probe:'闪烁探头：点击检查固定与连接；测量时保持几何位置不变',inspect_tray:'托盘：吸收片须用镊子平放，保持与探头的固定几何',hv:'高压旋钮：按住向上或向右拖动，Shift细调',gain:'增益旋钮：按住拖动，Shift细调',upper:'上阈值旋钮：按住拖动（教学道址门）',lower:'下阈值旋钮：按住拖动（教学道址门）',power:'仪器电源翘板：点击操作',pump:'真空泵翘板开关：点击操作',probe:'探测器滑台 · 左右拖动调位，点击查看标尺',scale:'标尺：点击查看实时读数',screw:'丝杆：随滑台联动；点击查看刻度',computer:'电脑主机电源：点击开关机',scope:'电脑显示器：开机后点击打开曲线窗口',keyboard:'采集电脑键盘','dose-sheet':'辐射剂量记录表','dose-button':'剂量仪电源',dose:'点击查看剂量读数 · 红色电源键可开关机',cover:'透明罩把手 · 点击或拖动开合，取放源和移动探测器前先开罩',gauge:'样品记录表：点击查看记录',tray:'样品托盘：将镊子夹持的片拖到这里'}[role]||'';}

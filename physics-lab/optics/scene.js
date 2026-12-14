import * as T from 'three'
import { OrbitControls } from '../vendor/OrbitControls.js'
import { GLTFLoader } from '../vendor/GLTFLoader.js'
import {pitch,radius,wavelength} from './course.js'

export async function createScene(host,w,parts,onPick,{operate,enabled,continuous,inspect,putDown,notify,refresh}) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(33,1,.001,6)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  host.append(renderer.domElement)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.minDistance=.025
  controls.maxDistance=2.12
  controls.maxPolarAngle=Math.PI*.49
  scene.add(new T.HemisphereLight(0xfffaf2,0x9faebb,1.32))
  const key=new T.DirectionalLight(0xfff3dc,2.05)
  key.position.set(-.19,.63,-.15)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-.38,right:.38,top:.38,bottom:-.38,near:.01,far:2})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.00011
  key.shadow.bias=-.000045
  key.shadow.radius=3
  const fill=new T.DirectionalLight(0xd1e5ff,1.18)
  fill.position.set(.32,.23,.2)
  scene.add(key,fill)
  scene.background=new T.Color(0xe7eff4)
  scene.fog=new T.FogExp2(0xe1e9ed,.168)
  const lamp=new T.PointLight(0xffb126,0,.185)
  lamp.position.set(-.12,.06,0)
  scene.add(lamp)
  // OrbitControls keeps the requested framing. Move the actual eye inside
  // the room rather than switching off entire walls or occupied benches.
  const eyeCamera=camera.clone()
  const interior=new T.Box3(new T.Vector3(-1.27,-.39,-1.29),new T.Vector3(1.27,1,1.18))
  const panBounds=new T.Box3(new T.Vector3(-1.19,-.29,-1.18),new T.Vector3(1.19,.9,1.08))
  const sightline=new T.Ray(),limit=new T.Vector3()
  function render(){
    camera.updateMatrixWorld() // OrbitControls also uses the orbit basis for panning.
    eyeCamera.copy(camera)
    const eye=eyeCamera.position,target=controls.target
    if(!interior.containsPoint(eye)){
      const distance=eye.distanceTo(target)
      sightline.origin.copy(target)
      sightline.direction.subVectors(eye,target).normalize()
      if(sightline.intersectBox(interior,limit)){
        eye.copy(limit)
        eyeCamera.zoom=Math.max(.3,eye.distanceTo(target)/distance)
        eyeCamera.updateProjectionMatrix()
      }
    }
    // Raise a low orbit gradually before reaching the second row of microscopes.
    const lift=T.MathUtils.smoothstep(eye.z,.48,.71)
    if(lift>0 && eye.y<.36*eye.z+.055){
      eye.y=T.MathUtils.lerp(eye.y,.36*eye.z+.055,lift)
      eyeCamera.lookAt(target)
    }
    renderer.render(scene,eyeCamera)
  }
  controls.addEventListener('change',()=>{
    // Keep a panned target within the lab, leaving space for the near plane.
    panBounds.clampPoint(controls.target,limit)
    camera.position.add(limit.sub(controls.target))
    controls.target.add(limit)
    render()
  })
  const loader=new GLTFLoader()
  async function asset(name,data) {
    if(location.protocol!=='file:')return loader.loadAsync(name)
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),v=>v.charCodeAt(0))
    return loader.parseAsync(bytes.buffer,'')
  }
  const [glb,room]=await Promise.all([
    asset(w?'NewtonRings_ALL2.glb':'NewtonRings_ALL.glb',window.opticsModel),
    asset(w?'lab-wedge.glb':'lab-rings.glb',window.opticsRoom)
  ])
  delete window.opticsModel
  delete window.opticsRoom
  room.scene.traverse(o=>{if(o.isMesh)o.receiveShadow=true})
  scene.add(room.scene)
  const stations=room.scene.getObjectByName('后排牛顿环')?.children.filter(o=>o.name.startsWith('牛顿环工位_'))??[]
  const tabletop=room.scene.getObjectByName('近景实验桌_001')
  if(tabletop)tabletop.castShadow=true
  // Capture the working room once. Luminous panels give brushed metal and
  // coated glass distinct reflections even when the camera moves close.
  const envTarget=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType})
  const probe=new T.CubeCamera(.012,4,envTarget)
  probe.position.set(-.066,.083,-.04)
  const cards=new T.Group()
  for(const [x,y,z,width,height,energy] of [
    [-.45,.38,-.26,.28,.65,3.1],[.31,.26,-.5,.24,.7,2.4],
    [.05,.52,.16,.54,.16,4.3],[.17,.55,.38,.52,.11,3.3],[-.39,.17,.43,.06,.34,2.7]
  ]){
    const card=new T.Mesh(new T.PlaneGeometry(width,height),
      new T.MeshBasicMaterial({color:new T.Color(energy,energy,energy*1.05)}))
    card.position.set(x,y,z)
    card.lookAt(probe.position)
    cards.add(card)
  }
  scene.add(cards)
  probe.update(renderer,scene)
  scene.remove(cards)
  for(const o of cards.children){o.geometry.dispose();o.material.dispose()}
  const pmrem=new T.PMREMGenerator(renderer)
  const studio=pmrem.fromCubemap(envTarget.texture)
  pmrem.dispose()
  envTarget.dispose()

  // The Blender scene is open on the viewer's side. Continue just the
  // plaster, wainscot and trim there, with no door or second blackboard.
  for(const name of ['黑板墙_151','黑板墙_152','黑板墙_153']){
    const wall=room.scene.getObjectByName(name)?.clone()
    if(!wall)continue
    wall.name='入口侧墙面_'+name.slice(-3)
    wall.position.z*=-1
    room.scene.add(wall)
  }

  // Soft contact at the fixed feet complements the directional shadow map.
  if(tabletop){
    const surface=tabletop.material=tabletop.material.clone()
    surface.color.set(0x43494c)
    Object.assign(surface,{envMap:studio.texture,envMapIntensity:.62,roughness:.58,metalness:.24})
  }
  function contact(round){
    const bitmap=document.createElement('canvas')
    bitmap.width=bitmap.height=256
    const c=bitmap.getContext('2d')
    c.fillStyle='black'
    for(const [blur,alpha] of [[22,.46],[6,.57]]){
      c.filter='blur('+blur+'px)'
      c.globalAlpha=alpha
      c.beginPath()
      if(round)c.arc(128,128,82,0,2*Math.PI)
      else c.roundRect(46,46,164,164,14)
      c.fill()
    }
    return new T.MeshBasicMaterial({map:new T.CanvasTexture(bitmap),transparent:true,depthWrite:false})
  }
  const flat=contact(false),disc=contact(true)
  for(const station of [scene,...stations]){
    for(const [cx,cz,dx,dz,mat] of [[.006,0,.108,.068,flat],[-.146,0,.06,.06,disc],[-.216,-.005,.065,.064,flat]]){
      const shadow=new T.Mesh(new T.PlaneGeometry(dx*1.56,dz*1.56),mat)
      shadow.rotation.x=-Math.PI/2
      shadow.position.set(cx,-.00042-station.position.y,cz)
      station.add(shadow)
    }
  }
  const windowLight=new T.PointLight(0xe1efff,.116,.8)
  windowLight.position.set(.256,.274,-.066)
  scene.add(windowLight)

  const model=glb.scene
  scene.add(model)
  model.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=o.receiveShadow=true
    o.material=o.material.clone()
    const m=o.material
    m.envMap=studio.texture
    m.envMapIntensity=.67
    m.metalness=Math.min(.72,m.metalness)
    if(m.roughnessMap){
      m.roughnessMap=null
      m.roughness=/Buttom1|Light_1|Pow_1/.test(o.name)?.5:.32
    }
    if(/SplitterGlass|Glass[12]$|Fringe_Glass|SampleLens/.test(o.name)){
      const splitter=o.name.endsWith('SplitterGlass')
      const plate=o.name.includes('Fringe_Glass')||o.name.endsWith('SampleLens')
      Object.assign(m,{transparent:true,depthWrite:false,opacity:splitter?.58:plate?.55:.29,
        metalness:splitter?.42:.18,roughness:splitter?.09:.17,metalnessMap:null,map:null,
        envMapIntensity:splitter?1.1:.66,side:T.FrontSide})
      m.color.set(splitter?0x38869d:plate?0x537276:0x799592)
      o.castShadow=false
      o.renderOrder=splitter?4:plate?3:1
    }
    if(/SplitterRim|PanelBolt|Sleeve|DiopterRim/.test(o.name)){m.metalness=.84;m.roughness=.21}
    if(o.name.endsWith('Pow_Switch')){m.roughness=.2;m.metalness=.08}
    if(o.name.endsWith('MTK_1000')){m.roughness=.29;m.envMapIntensity=.94}
    o.userData.original=o.material.emissive.clone()
  })
  const get=id=>model.getObjectByName(id==='Fringe'?id:'NewtonRings_'+id)
  const objects=parts.map(([id])=>get(id))
  const sample=objects[2], stage=get('P2'), tube=get('P3')
  const bound=o=>new T.Box3().setFromObject(o,true)
  const vec=(...v)=>new T.Vector3(...v)
  // Pivots are expressed in the parent assembly's axes. Preserve the imported
  // quaternions, meshes, vertex buffers and scales, including the tilted eyepiece.
  const X=vec(1,0,0), Y=vec(0,1,0), Z=vec(0,0,1)
  function bearing(object,axis,center){
    const parent=object.parent
    const pivot=new T.Group()
    pivot.name=object.name+'_bearing'
    pivot.position.copy(center || object.geometry.boundingBox.getCenter(vec()).applyQuaternion(object.quaternion).add(object.position))
    object.position.sub(pivot.position)
    parent.add(pivot)
    pivot.add(object)
    const rest=pivot.position.clone()
    return (angle,slide=0)=>{
      pivot.quaternion.setFromAxisAngle(axis,angle)
      pivot.position.copy(rest).addScaledVector(axis,slide)
    }
  }
  // Independent GLB axes. The screw stays on the fixed frame. Its carriage
  // carries the focusing pinion and the vertically translating optical tube.
  const wheel=get('DrumAxis'),fine=get('FocusAxis'),base=get('Mirror')
  const mirror=get('P3_ObjectiveLen_Mi2'),eye=get('P4_Eyepiece2')
  const eyeOrigin=eye.position.clone(),eyeAxis=vec(1,1,0).normalize()
  const rotateMirror=bearing(mirror,Z,vec(-.02189,.06153,0))
  const bottom=get('BottomAxis'),reticle=get('ReticleRing')
  const power=get('SwitchPivot')
  let powerState,rockerFrame
  function rock(on){
    if(on===powerState)return
    const end=on?.24:-.24,from=power.rotation.x,start=performance.now()
    cancelAnimationFrame(rockerFrame)
    function animate(t){
      const u=Math.min(1,(t-start)/125)
      power.rotation.x=from+(end-from)*u*u*(3-2*u)
      render()
      if(u<1)rockerFrame=requestAnimationFrame(animate)
    }
    if(powerState==null||matchMedia('(prefers-reduced-motion: reduce)').matches)power.rotation.x=end
    else rockerFrame=requestAnimationFrame(animate)
    powerState=on
  }
  if(w)get('MTK_1000').visible=false
  const wedgeScrews=w?[1,2,4,5].map(i=>bearing(model.getObjectByName('polySurface'+i),Y)):[]
  const specimen=new T.Group()
  specimen.name='SampleHolder'
  specimen.position.copy(bound(sample).getCenter(vec()))
  specimen.position.y=0
  const parked=specimen.position.clone()
  sample.position.sub(parked)
  sample.parent.add(specimen)
  specimen.add(sample)
  const seat=vec(-.02189,.03655,0)
  const table=new T.Plane(Y,0)
  let carrying=false
  function place(){
    if(carrying)return
    specimen.position.copy(state.mounted?seat:parked)
    specimen.rotation.y=state.mounted&&w?state.align*Math.PI/180:0
    if(state.mounted){
      const dx=state.offsetX,dy=w?state.offsetY:state.align
      specimen.position.x+=(w?dx:-dy)*.001
      specimen.position.z+=(w?dy:dx)*.001
    }else if(state.parking){
      specimen.position.x=state.parking.x
      specimen.position.z=state.parking.z
    }
  }
  function screen(point){
    const r=renderer.domElement.getBoundingClientRect(),p=point.clone().project(eyeCamera)
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2}
  }
  function pointerRay(e){
    const r=renderer.domElement.getBoundingClientRect()
    ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},eyeCamera)
  }
  function lift(){
    if(!enabled('mounted')||carrying)return
    carrying=true
    refresh()
    host.style.cursor='grabbing'
    specimen.position.y+=.011
    notify(state.mounted?'在前方空桌面放下样品，Esc 取消。':'移到物镜下方的载物台放下，Esc 取消。')
    render()
  }
  function destination(e){
    const p=screen(seat),edge=screen(seat.clone().add(vec(.02,0,0)))
    const r=Math.max(26,Math.hypot(edge.x-p.x,edge.y-p.y)*1.34)
    if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<r)return {mounted:true}
    pointerRay(e)
    const v=ray.ray.intersectPlane(table,vec())
    if(v&&v.x>-.34&&v.x<.195&&v.z<-.061&&v.z>-.19)return {mounted:false,parking:{x:v.x,z:v.z}}
    return null
  }
  function follow(e){
    renderer.shadowMap.needsUpdate=true
    const dest=destination(e)
    if(dest?.mounted)specimen.position.copy(seat).addScaledVector(Y,.004)
    else if(dest)specimen.position.set(dest.parking.x,.012,dest.parking.z)
    else{
      pointerRay(e)
      const path=new T.Plane().setFromNormalAndCoplanarPoint(eyeCamera.getWorldDirection(vec()),seat)
      const v=ray.ray.intersectPlane(path,vec())
      if(v)specimen.position.copy(v.clamp(vec(-.32,.012,-.19),vec(.19,.18,.19)))
    }
    render()
  }
  function cancelCarry(){
    if(!carrying)return
    carrying=false
    renderer.shadowMap.needsUpdate=true
    refresh()
    host.style.cursor=''
    place()
    render()
    notify('')
  }
  function drop(e){
    const dest=destination(e)
    cancelCarry()
    if(dest)putDown(dest)
    else notify('放置位置不合适，样品已回到原处。')
  }
  window.addEventListener('keydown',e=>{if(e.key==='Escape')cancelCarry()})
  window.addEventListener('blur',cancelCarry)

  let selected=-1,state
  function view(i=-1){
    selected=i
    const room=i===-3,top=i===-2,full=i<0
    camera.fov=room?36:33
    camera.updateProjectionMatrix()
    const expanded=host.closest('[data-mode]')?.dataset.mode==='expanded'
    const W=host.clientWidth,H=host.clientHeight
    const reserve=expanded?Number(host.dataset.reserve||0):0
    const usable=Math.max(H-reserve,165)
    const narrow=W/usable<1.22
    const detail=i===-4
    const target=full?(detail?vec(.008,.09,0):room?vec(.01,.185,.23):vec(-.074,.064,.006)):bound(objects[i]).getCenter(vec())
    const direction=top?vec(0,1,-.001):i===1?vec(-.25,.35,-1):i===0?vec(.9,.25,-.65):i===3?vec(-.5,-.05,-1):room?vec(-.048,.195,-1):vec(detail?-.40:-.165,detail?.24:.225,-1)
    let distance=full?(room?1.38:top?.68:detail?.346:.506):Math.max(.063,bound(objects[i]).getSize(vec()).length()*1.52)
    if(room)distance=Math.max(distance,3.36*usable/W)
    if(detail&&state?.step===3)direction.set(-.59,.16,-1)
    if(i===3){direction.set(-.96,-.25,-1);distance=.072}
    if(i===4){direction.set(.26,.4,-1);distance=.105}
    if(i===1){
      target.copy(bound(get('Pow_1')).getCenter(vec()))
      direction.set(-.24,.18,-1)
      distance=.142
    }
    if(i===6)distance=.19
    if(i===5||i===7){direction.set(-.32,.19,-1);distance=.118}
    if(i===2&&w&&state?.mounted)direction.set(-.82,1.65,-.46)
    if(detail&&state?.step===4)direction.set(-.8,.32,-1)
    if(narrow)distance*=Math.min(1.8,1.19*usable/W)
    distance*=H/usable
    controls.target.copy(target)
    camera.position.copy(direction.normalize().multiplyScalar(distance).add(target))
    camera.clearViewOffset()
    if(expanded)camera.setViewOffset(W,H,0,reserve/2,W,H)
    if((detail||!full)&&expanded&&W>=840){
      if(state?.step===4){
        const drum=document.querySelector('[data-window=drum]')
        const available=Math.max(120,parseFloat(drum.style.top))
        const centerX=10+parseFloat(drum.style.width)/2
        const aim=detail?vec(-.001,.084,-.013):target
        controls.target.copy(aim)
        const span=detail?.237:Math.max(.077,bound(objects[i]).getSize(vec()).length()*1.72)
        camera.position.copy(aim).add(direction.normalize().multiplyScalar(span*H/available))
        camera.setViewOffset(W,H,W/2-centerX,H/2-available/2,W,H)
      }else if(detail||[2,3].includes(state?.step))camera.setViewOffset(W,H,W*.16,reserve/2,W,H)
    }
    controls.update()
    render()
  }
  const resize=new ResizeObserver(()=>{
    if(!host.clientHeight)return
    renderer.setSize(host.clientWidth,host.clientHeight,false)
    camera.aspect=host.clientWidth/host.clientHeight
    camera.updateProjectionMatrix()
    view(selected)
  })
  resize.observe(host)
  const ray=new T.Raycaster()
  function hit(e){
    pointerRay(e)
    for(const {object:o} of ray.intersectObject(model,true)){
      if(!o.visible)continue
      const n=o.name
      if(o.parent===wheel)return {action:'drum',part:7}
      if(o.parent===fine)return {action:'focus',part:5}
      if(o.parent===reticle)return {action:'crossAngle',part:4}
      if(o.parent===eye||/Ocular|Adapter|Eyepiece/.test(n))return {action:'sight',part:4}
      if(o===sample||o.parent===sample||n.includes('Fringe')||n.startsWith('polySurface')){
        return {action:'mounted',part:2,screw:w&&n.startsWith('polySurface')}
      }
      if(o.parent===power||n.includes('_Switch'))return {action:'power',part:1}
      if(n.includes('Pow'))return {part:1}
      if(n.startsWith('NewtonRings_Light'))return {part:0}
      if(n.includes('ObjectiveLen_Mi')||o.parent===mirror)return {action:'mirror',part:3}
      if(n.includes('ObjectiveLen')||n.includes('_P2_1'))return {part:6}
      if(o.parent===bottom)return {action:'folded',part:6}
      if(n.includes('Glass1')&&state?.step!==6)continue
      if(n.includes('Buttom')||n.includes('Glass1'))return {action:'clean',part:6}
      if(n.includes('P1_'))return {part:6}
      return {}
    }
    return {}
  }
  let drag=null
  host.addEventListener('pointerdown',e=>{
    // A Shift drag belongs to OrbitControls even over an instrument part.
    if(e.button!==0||e.shiftKey||drag||!state)return
    if(carrying){
      e.stopPropagation();e.preventDefault()
      drop(e)
      return
    }
    const {action,part,screw}=hit(e)
    if(state.step===0&&part!=null)onPick(part,true)
    if(!action)return
    if(action==='sight'||action==='crossAngle')inspect('optic')
    if(action==='mounted'&&state.step===4){inspect('position');return}
    if(!enabled(action))return
    drag={action,screw,id:e.pointerId,x:e.clientX,y:e.clientY,last:0,moved:false}
    e.stopPropagation();e.preventDefault()
    host.setPointerCapture(e.pointerId)
    host.style.cursor='grabbing'
  },true)
  host.addEventListener('pointermove',e=>{
    if(carrying){follow(e);return}
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=drag.y-e.clientY
    if(drag.action==='mounted'&&Math.hypot(dx,dy)>4){
      if(drag.screw&&state.mounted&&state.step!==6)drag.action='align'
      else {lift();follow(e);return}
    }
    const k=drag.action
    if(!continuous.has(k)&&k!=='folded')return
    const pixels=k==='folded'?3:k==='drum'?4:7
    const ticks=Math.trunc((Math.abs(dy)>=Math.abs(dx)?dy:dx)/pixels)
    if(ticks!==drag.last){
      drag.moved=true
      operate(k,(ticks-drag.last)*(k==='drum'&&e.shiftKey?10:1))
      drag.last=ticks
    }
  })
  function release(){drag=null;host.style.cursor=carrying?'grabbing':''}
  host.addEventListener('pointerup',e=>{
    const d=drag
    if(!d||d.id!==e.pointerId)return
    release()
    if(carrying)return drop(e)
    if(d.action==='mounted'){
      if(state.mounted&&state.step!==6)inspect('position')
      else lift()
      return
    }
    if(!d.moved&&!['sight','crossAngle'].includes(d.action))
      operate(d.action,d.action==='folded'?null:e.shiftKey?-1:1)
  })
  host.addEventListener('pointercancel',()=>{release();cancelCarry()})
  host.addEventListener('lostpointercapture',()=>{if(drag){release();cancelCarry()}})

  host.addEventListener('wheel',e=>{
    if(carrying){e.preventDefault();e.stopPropagation();return}
    const item=hit(e),action=item.screw&&state?.mounted?'align':item.action
    if((!continuous.has(action)&&action!=="folded")||!enabled(action)||!e.deltaY)return
    e.preventDefault()
    e.stopPropagation()
    operate(action,-Math.sign(e.deltaY)*(action==='drum'&&e.shiftKey?10:1))
  },{passive:false,capture:true})
  // A second, orthographic view into the same scene. The near plane sits in
  // the gap above the clamps, so the microscope never obscures the specimen.
  const pad=document.querySelector('#sample-pad'),ctx=pad.getContext('2d',{alpha:false})
  const closeup=new T.OrthographicCamera(-1,1,1,-1,.001,.052)
  closeup.up.copy(w?vec(0,0,-1):X)
  closeup.position.copy(seat).addScaledVector(Y,.0101)
  closeup.lookAt(seat)
  const pickRay=new T.Raycaster()
  function grabSample(e){
    const r=pad.getBoundingClientRect()
    pickRay.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},closeup)
    if(!pickRay.intersectObject(sample,true).length)return null
    return 1000*(closeup.right-closeup.left)/r.width
  }
  function showStage(){
    if(!state?.mounted||carrying||!host.clientWidth||!pad.clientWidth||!pad.clientHeight)return
    const r=renderer.getPixelRatio(),a=pad.clientWidth/pad.clientHeight
    const h=Math.floor(Math.min(pad.clientHeight,host.clientHeight,host.clientWidth/a))
    if(!h)return
    const width=Math.floor(a*h)
    const size=Math.max(.0185,(w?.012:.017)/a)
    Object.assign(closeup,{top:size,bottom:-size,left:-size*a,right:size*a})
    closeup.updateProjectionMatrix()
    renderer.setViewport(0,0,width,h)
    renderer.setScissor(0,0,width,h)
    renderer.setScissorTest(true)
    renderer.render(scene,closeup)
    const W=Math.floor(width*r),H=Math.floor(h*r)
    if(pad.width!==W||pad.height!==H){pad.width=W;pad.height=H}
    ctx.drawImage(renderer.domElement,0,renderer.domElement.height-H,W,H,0,0,W,H)
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,host.clientWidth,host.clientHeight)
  }
  new ResizeObserver(()=>{if(pad.clientWidth)refresh()}).observe(pad)

  let currentStep=-1
  return {view,grabSample,lift,cancelCarry,isCarrying:()=>carrying,update(s){
    state=s
    renderer.shadowMap.needsUpdate=true
    if(currentStep!==s.step)cancelCarry()
    place()
    const mm=s.x-(w?14:25)
    // One turn per millimetre, a hundred graduations per turn.
    wheel.rotation.z=mm*Math.PI*2
    stage.position.z=mm*.001
    fine.rotation.z=(s.focus-8)*.6
    tube.position.y=(s.focus-8)*.00055
    eye.quaternion.setFromAxisAngle(eyeAxis,s.sight*.24)
    eye.position.copy(eyeOrigin).addScaledVector(eyeAxis,s.sight*.00016)
    rotateMirror(s.mirror*Math.PI/180)
    bottom.rotation.z=(s.baseTilt??(s.folded?0:36))*Math.PI/180
    reticle.quaternion.setFromAxisAngle(eyeAxis,s.crossAngle*Math.PI/180)
    rock(s.power)
    for(const [i,rotate] of wedgeScrews.entries())rotate((i%2?1:-1)*s.align*.3)
    lamp.intensity=s.power?.012:0
    get('Light_glass1').material.emissive.set(s.power?0xffab18:0)
    get('Light_glass2').material.emissive.set(s.power?0xffda59:0)
    get('Light_filament').material.emissive.set(s.power?0xffb500:0)
    get('Pow_Switch').material.emissive.set(s.power?0xb01c08:0)
    get('SwitchBand').material.emissive.set(s.power?0xf74c17:0)
    get('SplitterGlass').material.emissive.set(s.power?0x392506:0)
    if(currentStep!==s.step){
      currentStep=s.step
      view([3,4].includes(s.step)?-4:-1)
    }else{
      showStage()
      render()
    }
  }}
}


// Reflected-light intensity with one phase reversal. Coordinates are in mm.
export function field(canvas,s,w,positioning=false){
  const ctx=canvas.getContext('2d'), N=canvas.width
  const frame=ctx.createImageData(N,N), data=frame.data
  const sharp=Math.exp(-.16*(s.focus-12)**2)
  const flux=s.power&&s.mounted?Math.exp(-((s.mirror-45)**2)/40):0
  const scale=(w?(positioning?9.7:2.8):s.step===4?1.55:4.2)/N
  // The tilted bottom mirror admits ambient stray light, reducing fringe contrast.
  const stray=Math.sin((s.baseTilt??(s.folded?0:36))*Math.PI/180)**2
  const tilt=Math.tan(s.align*Math.PI/180)
  const offX=s.offsetX||0,offY=w?s.offsetY||0:s.align
  const gradient=Math.abs(s.mirror-45)*.034
  for(let j=0,p=0;j<N;j++)for(let i=0;i<N;i++,p+=4){
    const x=(i-N/2)*scale-offX,y=(j-N/2)*scale-offY
    const d=s.x+y+x*tilt
    const order=w?(d-5)/pitch:((x+s.x-25)**2+y*y)/(radius*wavelength)
    const outside=w&&(d<5||d>23||Math.abs(x-y*tilt)>4.2)
    const profile=outside?.07:.52-(.48-.70*stray)*sharp*Math.cos(order*2*Math.PI)
    const light=.46*stray+flux*Math.max(.3,1-gradient*(1+Math.sign(s.mirror-45)*(j*2/N-1)))*profile
    data[p]=12+light*240
    data[p+1]=17+light*175
    data[p+2]=19+light*33
    data[p+3]=255
  }
  ctx.putImageData(frame,0,0)
  ctx.save()
  ctx.translate(N/2,N/2)
  ctx.rotate((s.crossAngle||0)*Math.PI/180)
  ctx.translate(-N/2,-N/2)
  ctx.filter=`blur(${Math.abs(s.sight)*1.35}px)`
  ctx.beginPath()
  ctx.moveTo(N/2,0);ctx.lineTo(N/2,N);ctx.moveTo(0,N/2);ctx.lineTo(N,N/2)
  ctx.strokeStyle='#9affee';ctx.lineWidth=1.8;ctx.stroke()
  ctx.restore()
}

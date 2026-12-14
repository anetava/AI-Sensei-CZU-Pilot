import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function createTable(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
 renderer.setSize(1248,800,false)
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.16
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-4.68,4.68,3,-3,.1,60)
 const env=new RoomEnvironment()
 const pmrem=new T.PMREMGenerator(renderer)
 const hdr=pmrem.fromScene(env,.04)
 scene.environment=hdr.texture
 scene.environmentIntensity=.58
 pmrem.dispose();env.dispose()
 const sun=new T.DirectionalLight('#fff1dd',2.45)
 sun.position.set(-5,9,-3)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:.1,far:28})
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.bias=-.00015
 sun.shadow.normalBias=.004
 sun.shadow.radius=4
 scene.add(sun,new T.HemisphereLight('#fffafe','#e2bdb2',.58))
 const mat=(color,roughness=.4,metalness=0,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra})
 function mesh(parent,g,m,x=0,y=0,z=0){
  const obj=new T.Mesh(g,m)
  obj.position.set(x,y,z);obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);return obj
 }
 function lathe(parent,coords,m,x=0,y=0,z=0){
  return mesh(parent,new T.LatheGeometry(coords.map(([a,b])=>new T.Vector2(a,b)),96),m,x,y,z)
 }
 function ring(parent,radius,y,m,tube=.016){
 const obj=mesh(parent,new T.TorusGeometry(radius,tube,10,112),m,0,y,0)
 obj.rotation.x=Math.PI/2
 return obj
 }
 const plate=mat('#fff9ec',.22),gold=mat('#cba464',.21,.86),silver=mat('#dededb',.16,.95)
 const cloth=mat('#76233b',.93)
 const texCanvas=document.createElement('canvas')
 texCanvas.width=texCanvas.height=128
 const ctx=texCanvas.getContext('2d')
 ctx.fillStyle='#cec4b5';ctx.fillRect(0,0,128,128)
 for(let i=0;i<128;i+=2){
 ctx.fillStyle='rgba(75,48,31,.1)';ctx.fillRect(i,0,1,128)
 ctx.fillStyle='rgba(255,249,230,.16)';ctx.fillRect(0,i,128,1)
 }
 const linen=new T.CanvasTexture(texCanvas)
 linen.colorSpace=T.SRGBColorSpace
 linen.wrapS=linen.wrapT=T.RepeatWrapping;linen.repeat.set(10,10)
 const floor=mesh(scene,new T.PlaneGeometry(24,24),mat('white',.98,0,{map:linen}))
 floor.rotation.x=-Math.PI/2;floor.castShadow=false
 const dish=new T.Group();scene.add(dish);dish.position.set(-.42,0,.27)
 lathe(dish,[[0,.03],[1.13,.03],[1.4,.11],[1.7,.22],[1.87,.265],[1.89,.3],[1.88,.32],[1.6,.295],[1.37,.213],[1.25,.126],[1.1,.105],[0,.105]],plate)
 ring(dish,1.85,.32,gold,.013);ring(dish,1.59,.295,gold,.007)
 const fold=new T.Group();dish.add(fold);fold.rotation.y=-.17
 for(let i=0;i<3;i++)mesh(fold,new RoundedBoxGeometry(.95,.11,2.52,4,.055),cloth,i*.04,.238+i*.09,0)
 const loop=mesh(fold,new T.CylinderGeometry(.56,.56,.27,64,1,true),gold,.03,.337,0)
 loop.rotation.x=Math.PI/2;loop.scale.z=.38;loop.material.side=T.DoubleSide
 const items=Array.from({length:4},()=>{const group=new T.Group();scene.add(group);return group})
 const [fork,knife,spoon,glass]=items
 for(const obj of [fork,knife,spoon]){
 const handle=lathe(obj,[[0,0],[.09,0],[.119,.05],[.107,.22],[.06,1.34],[.083,1.71],[0,1.73]],silver,0,.098,1.39)
 handle.rotation.x=-Math.PI/2;handle.scale.z=.55
 }
 mesh(fork,new RoundedBoxGeometry(.365,.09,.43,4,.043),silver,0,.104,-.46)
 for(let i=-1.5;i<2;i++)mesh(fork,new RoundedBoxGeometry(.058,.063,.71,3,.028),silver,i*.1,.125,-.97).rotation.x=.075
 const blade=new T.Shape()
 blade.moveTo(-.18,0);blade.lineTo(.11,0);blade.lineTo(.11,1.33);blade.quadraticCurveTo(-.13,1.31,-.18,.88);blade.lineTo(-.18,0)
 const bladeMesh=mesh(knife,new T.ExtrudeGeometry(blade,{depth:.014,bevelThickness:.018,bevelSize:.02,bevelSegments:3}),silver,0,.097,-.22)
 bladeMesh.rotation.x=-Math.PI/2
 lathe(spoon,[[0,.025],[.12,.032],[.23,.076],[.31,.178],[.3,.19],[.224,.102],[.12,.054],[0,.047]],silver,0,.008,-.79).scale.z=1.68
 const crystal=mat('#d7edf0',.09,.35,{transparent:true,opacity:.37,side:T.DoubleSide,depthWrite:false})
 lathe(glass,[[0,.01],[.4,.01],[.41,.03],[.36,.06],[.09,.084],[.034,.16],[.036,.86],[.1,.9],[.35,.96],[.49,1.15],[.5,1.4],[.412,1.78]],crystal)
 ring(glass,.413,1.78,silver,.01)
 ring(glass,.4,.036,silver,.009)
 const water=mat('#aacbd2',.1,.08,{transparent:true,opacity:.44})
 mesh(glass,new T.CylinderGeometry(.474,.33,.23,64),water,0,1.097,0)
 glass.scale.setScalar(.91)
 const positions=[[-2.97,.28],[2.07,.28],[3.22,.28],[2.06,-1.89]]
 return {
 draw(angle,layout){
  camera.position.set(0,Math.sin(angle)*16,Math.cos(angle)*16);camera.lookAt(0,0,0);camera.updateMatrixWorld()
  items.forEach((g,i)=>{const slot=layout.indexOf(i);g.visible=slot!==-1;if(g.visible)g.position.set(positions[slot][0],0,positions[slot][1])})
  renderer.render(scene,camera)
  return positions.map(([x,z])=>{const p=new T.Vector3(x,0,z).project(camera);return [(p.x+1)*50,(1-p.y)*50]})
 },
 dispose(){scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});linen.dispose();hdr.dispose();sun.shadow.dispose();renderer.dispose()}
 }
}

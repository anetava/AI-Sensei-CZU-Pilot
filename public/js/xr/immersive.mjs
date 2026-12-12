import {bounds,hotspotIds} from './scene.mjs';

const boardScale=.14;
const boardPoint=([x,y,z])=>[(x-4)*boardScale,z*boardScale-.43,(y-3)*boardScale-1.03];
const panel={left:-.57,right:.57,bottom:-.025,top:.47,z:-1.55};
const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const modes=['immersive-vr','immersive-ar'];

export async function supportedImmersiveModes() {
  if(!globalThis.isSecureContext || !globalThis.navigator?.xr || !globalThis.XRWebGLLayer)return [];
  const found=await Promise.all(modes.map(async mode=>{
    try{return await navigator.xr.isSessionSupported(mode)?mode:null;}catch{return null;}
  }));
  return found.filter(Boolean);
}

function intersectBox(origin,dir,min,max) {
  let enter=0,exit=Infinity;
  for(let i=0;i<3;i++){
    if(Math.abs(dir[i])<1e-8){if(origin[i]<min[i] || origin[i]>max[i])return Infinity;continue;}
    const a=(min[i]-origin[i])/dir[i],b=(max[i]-origin[i])/dir[i];
    enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
    if(exit<enter)return Infinity;
  }
  return enter;
}

// Rays are already expressed in the anchored tabletop's reference system.
export function immersiveTarget(origin,dir,items) {
  let distance=Infinity,id='';
  for(const [i,it] of items.entries()){
    const [x0,y0,x1,y1]=bounds(it),min=boardPoint([x0,y0,0]),max=boardPoint([x1,y1,it.height]);
    const d=intersectBox(origin,dir,min,max);
    if(d<distance){distance=d;id=hotspotIds[i];}
  }
  if(Math.abs(dir[2])>1e-8){
    const t=(panel.z-origin[2])/dir[2],x=origin[0]+t*dir[0],y=origin[1]+t*dir[1];
    if(t>0 && t<distance && x>=panel.left && x<=panel.right && y>=panel.bottom && y<panel.bottom+.11) {
      id=x<(panel.left+panel.right)/2?'check':'exit';
    }
  }
  return id;
}
function anchorAt(pose) {
  const values=pose.transform.matrix, yaw=Math.atan2(values[8],values[10]),c=Math.cos(yaw),s=Math.sin(yaw);
  const x=values[12],y=values[13],z=values[14];
  return {c,s,x,y,z,matrix:new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,x,y,z,1])};
}
function localRay(transform,a) {
  const m=transform.matrix, x=m[12]-a.x,y=m[13]-a.y,z=m[14]-a.z;
  return {origin:[a.c*x-a.s*z,y,a.s*x+a.c*z],
    direction:[a.c*(-m[8])+a.s*m[10],-m[9],a.s*(-m[8])-a.c*m[10]]};
}

function program(gl,vertex,fragment) {
  const program=gl.createProgram();
  try{
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error('Grafický ovladač nepřeložil výukovou scénu.');}
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Zařízení nepřipravilo vykreslování XR.');
    return program;
  }catch(error){gl.deleteProgram(program);throw error;}
}
const transform='uniform mat4 uProj,uView,uModel; attribute vec3 position;';
const project='gl_Position=uProj*uView*uModel*vec4(position,1.0);';
function glView(gl) {
  const programs=[],buffers=[],textures=[];
  const recordingCanvas=document.createElement('canvas');
  recordingCanvas.width=1024;recordingCanvas.height=448;
  const text=recordingCanvas.getContext('2d');
  if(!text)throw Error('Zařízení nedokázalo zobrazit pokyny v XR.');
  const cleanup=()=>{for(const t of textures)gl.deleteTexture(t);for(const b of buffers)gl.deleteBuffer(b);for(const p of programs)gl.deleteProgram(p);};
  try{
    function prepare(v,fragment,extra,size) {
      const p=program(gl,transform+v,fragment);
      programs.push(p);
      const buffer=gl.createBuffer();buffers.push(buffer);
      return {p,buffer,extra:gl.getAttribLocation(p,extra),position:gl.getAttribLocation(p,'position'),size,
        proj:gl.getUniformLocation(p,'uProj'),view:gl.getUniformLocation(p,'uView'),model:gl.getUniformLocation(p,'uModel')};
    }
    const solid=prepare('attribute vec3 color;varying vec3 v;void main(){v=color;'+project+'}',
      'precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.0);}','color',3);
    const label=prepare('attribute vec2 uv;varying vec2 v;void main(){v=uv;'+project+'}',
      'precision mediump float;uniform sampler2D tex;varying vec2 v;void main(){gl_FragColor=texture2D(tex,v);}','uv',2);
    const {left:l,right:r,bottom:b,top:t,z}=panel;
    gl.bindBuffer(gl.ARRAY_BUFFER,label.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([l,b,z,0,1,r,b,z,1,1,r,t,z,1,0,l,b,z,0,1,r,t,z,1,0,l,t,z,0,0]),gl.STATIC_DRAW);
    const texture=gl.createTexture();textures.push(texture);gl.bindTexture(gl.TEXTURE_2D,texture);
    for(const parameter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,parameter,gl.LINEAR);
    for(const parameter of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,parameter,gl.CLAMP_TO_EDGE);
    let lastMesh,lastText='',count=0;
    function writeLines(value,y,font,color,maxLines) {
      text.fillStyle=color;text.font=font;text.textBaseline='top';
      const lines=[];let current='';
      for(const token of String(value).trim().split(/\s+/)){
        const proposed=current?current+' '+token:token;
        if(current && text.measureText(proposed).width>955){lines.push(current);current=token;}else current=proposed;
      }
      if(current)lines.push(current);
      for(const [i,line] of lines.slice(0,maxLines).entries())text.fillText(line,34,y+33*i,955);
      return y+Math.min(lines.length,maxLines)*33;
    }
    function sync(state,hover) {
      if(lastMesh!==state.mesh){
        lastMesh=state.mesh;
        const data=[];
        for(const face of state.mesh){
          const color=rgb(face.color);
          for(let i=2;i<face.points.length;i++)for(const p of [face.points[0],face.points[i-1],face.points[i]])data.push(...boardPoint(p),...color);
        }
        count=data.length/6;
        gl.bindBuffer(gl.ARRAY_BUFFER,solid.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
      }
      const signature=[state.title,state.instruction,state.feedback,state.action,hover].join('\n');
      if(lastText===signature)return;
      lastText=signature;
      text.fillStyle='#221735';text.fillRect(0,0,1024,448);
      writeLines(state.title,22,'bold 34px system-ui','#fff',1);
      const end=writeLines(state.instruction,73,'27px system-ui','#fff',3);
      writeLines(state.feedback,end+15,'23px system-ui','#e0cafc',3);
      const item=state.items[hotspotIds.indexOf(hover)];
      if(item)writeLines(item.name,304,'bold 23px system-ui','#a7efd7',1);
      text.fillStyle=hover==='check'?'#7651a5':'#523481';text.fillRect(0,349,509,99);
      text.fillStyle=hover==='exit'?'#426456':'#263e3a';text.fillRect(513,349,511,99);
      writeLines(state.action,382,'bold 25px system-ui','#fff',1);
      text.fillStyle='#fff';text.fillText('Vrátit se k formuláři',544,382,440);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,recordingCanvas);
    }
    function render(v,model) {
      for(const [obj,n] of [[solid,count],[label,6]]){
        gl.useProgram(obj.p);gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
        gl.uniformMatrix4fv(obj.proj,false,v.projectionMatrix);
        gl.uniformMatrix4fv(obj.view,false,v.transform.inverse.matrix);
        gl.uniformMatrix4fv(obj.model,false,model);
        const stride=(3+obj.size)*4;
        gl.enableVertexAttribArray(obj.position);gl.enableVertexAttribArray(obj.extra);
        gl.vertexAttribPointer(obj.position,3,gl.FLOAT,false,stride,0);
        gl.vertexAttribPointer(obj.extra,obj.size,gl.FLOAT,false,stride,12);
        if(obj===label)gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.drawArrays(gl.TRIANGLES,0,n);
        gl.disableVertexAttribArray(obj.position);gl.disableVertexAttribArray(obj.extra);
      }
    }
    return {sync,render,cleanup};
  }catch(error){cleanup();throw error;}
}

export async function openImmersive(mode,{state,select,verify,onEnd,isCurrent=()=>true}) {
  if(!modes.includes(mode) || !navigator.xr || !globalThis.XRWebGLLayer)throw Error('Tento prohlížeč režim XR neposkytuje.');
  // requestSession must run in the user's activation, before any asynchronous asset loading.
  const session=await navigator.xr.requestSession(mode);
  let display,anchor,ended=false,closing=false;
  const finish=()=>{if(!ended){ended=true;display?.cleanup();onEnd?.();}};
  const close=()=>{if(!closing && !ended){closing=true;session.end().catch(finish);}};
  session.addEventListener('end',finish,{once:true});
  try {
    if(!isCurrent())throw Error('Scéna už není otevřená.');
    const surface=document.createElement('canvas');
    const gl=surface.getContext('webgl',{xrCompatible:true,alpha:true,antialias:true});
    if(!gl)throw Error('V tomto zařízení se nepodařilo otevřít WebGL.');
    if(gl.makeXRCompatible)await gl.makeXRCompatible();
    const layer=new XRWebGLLayer(session,gl);
    session.updateRenderState({baseLayer:layer});
    const space=await session.requestReferenceSpace('local');
    if(!isCurrent() || ended)throw Error('Scéna už není otevřená.');
    display=glView(gl);
    surface.addEventListener('webglcontextlost',event=>{event.preventDefault();close();},{once:true});
    const target=(frame,source)=>{
      const pose=source && frame.getPose(source.targetRaySpace,space);
      if(!pose || !anchor)return '';
      const ray=localRay(pose.transform,anchor);
      return immersiveTarget(ray.origin,ray.direction,state().items);
    };
    session.addEventListener('select',e=>{
      const hit=target(e.frame,e.inputSource);
      if(hit==='exit')close();
      else if(hit==='check')verify();
      else if(hit)select(hit);
    });
    function tick(_time,frame) {
      if(ended || closing || !isCurrent()){close();return;}
      session.requestAnimationFrame(tick);
      const pose=frame.getViewerPose(space);
      if(!pose)return;
      if(!anchor)anchor=anchorAt(pose);
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
      if(mode==='immersive-ar')gl.clearColor(0,0,0,0);else gl.clearColor(.115,.087,.16,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      let hovered='';
      for(const source of session.inputSources){hovered=target(frame,source);if(hovered)break;}
      display.sync(state(),hovered);
      for(const view of pose.views){
        const vp=layer.getViewport(view);
        gl.viewport(vp.x,vp.y,vp.width,vp.height);display.render(view,anchor.matrix);
      }
    }
    session.requestAnimationFrame(tick);
    return {close};
  }catch(error){close();throw error;}
}

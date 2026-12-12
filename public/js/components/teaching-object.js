import {LitElement,html,css,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {geometryFor,rotatePoint,shade} from '../shared/teaching-geometry.mjs';

async function startXR(mesh, mode, onEnd) {
  const session=await navigator.xr.requestSession(mode);
  try{
    const canvas=document.createElement('canvas'), gl=canvas.getContext('webgl',{xrCompatible:true,alpha:true});
    if(!gl || !window.XRWebGLLayer) throw Error();
    await gl.makeXRCompatible();
    const layer=new XRWebGLLayer(session,gl);
    session.updateRenderState({baseLayer:layer});
    const space=await session.requestReferenceSpace('local');
    const program=gl.createProgram();
    function shader(type,src){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error();
      gl.attachShader(program,s);
    }
    shader(gl.VERTEX_SHADER,'attribute vec3 p;attribute float light;uniform mat4 projection;uniform mat4 view;varying float l;void main(){l=light;gl_Position=projection*view*vec4(p*0.25+vec3(0.,0.,-1.0),1.);}');
    shader(gl.FRAGMENT_SHADER,'precision mediump float;varying float l;void main(){gl_FragColor=vec4((0.55+0.38*l)*vec3(.84,.49,.48),1.);}');
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error();
    gl.useProgram(program);
    const data=[];
    for(let i=0;i<mesh.f.length;i+=3){
      const p=mesh.f.slice(i,i+3).map(index=>mesh.v.slice(index*3,index*3+3));
      const light=shade(...p);p.forEach(vertex=>data.push(...vertex,light));
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'p'), brightness=gl.getAttribLocation(program,'light');
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,16,0);gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(brightness,1,gl.FLOAT,false,16,12);gl.enableVertexAttribArray(brightness);
    const pLoc=gl.getUniformLocation(program,'projection'), vLoc=gl.getUniformLocation(program,'view');
    gl.enable(gl.DEPTH_TEST);
    const frame=(time,frame)=>{
      session.requestAnimationFrame(frameLoop);
      const pose=frame.getViewerPose(space);if(!pose)return;
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
      gl.clearColor(0,0,0,mode==='immersive-ar'?0:1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(const view of pose.views){
        const {x,y,width,height}=layer.getViewport(view);gl.viewport(x,y,width,height);
        gl.uniformMatrix4fv(pLoc,false,view.projectionMatrix);gl.uniformMatrix4fv(vLoc,false,view.transform.inverse.matrix);
        gl.drawArrays(gl.TRIANGLES,0,data.length/4);
      }
    };
    const frameLoop=frame;session.addEventListener('end',onEnd,{once:true});session.requestAnimationFrame(frameLoop);
    return session;
  }catch(error){await session.end();throw error;}
}

class TeachingObject extends LitElement {
  static properties={block:{attribute:false},locale:{},yaw:{state:true},pitch:{state:true},zoom:{state:true},mode:{state:true},error:{state:true}};
  static styles=css`
    :host{display:block;color:inherit}canvas{width:100%;height:clamp(16rem,34vw,30rem);display:block;touch-action:none;cursor:grab;background:var(--object-stage,#e7e2db);border-radius:4px}
    canvas:active{cursor:grabbing}.tools{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;margin-top:.7rem}.tools button{background:transparent;color:inherit;border:1px solid currentColor;border-radius:4px;min-height:38px;padding:.3rem .7rem;font:inherit;cursor:pointer}.tools label{display:flex;align-items:center;gap:.5rem}input{width:6rem;accent-color:#933f54}
    :focus-visible{outline:3px solid #b47783;outline-offset:3px}
  `;
  constructor(){super();this.locale='cs';this.yaw=.58;this.pitch=.36;this.zoom=1;this.error='';}
  w(cs,en){return this.locale==='en'?en:cs;}
  connectedCallback(){super.connectedCallback();this.watch=new ResizeObserver(()=>this.paint());this.watch.observe(this);
    if(navigator.xr)Promise.all(['immersive-ar','immersive-vr'].map(async m=>[m,await navigator.xr.isSessionSupported(m).catch(()=>false)])).then(m=>{if(this.isConnected)this.mode=m.find(x=>x[1])?.[0];});}
  disconnectedCallback(){this.watch?.disconnect();this.session?.end().catch(()=>{});super.disconnectedCallback();}
  updated(){this.paint();}
  paint(){
    const c=this.renderRoot?.querySelector('canvas'),ctx=c?.getContext('2d');if(!ctx||!this.block)return;
    const rect=c.getBoundingClientRect();if(!rect.width || !rect.height)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    c.width=Math.round(rect.width*dpr);c.height=Math.round(rect.height*dpr);
    const width=c.width,height=c.height;ctx.clearRect(0,0,width,height);
    const mesh=geometryFor(this.block),points=[];
    for(let i=0;i<mesh.v.length;i+=3)points.push(rotatePoint(...mesh.v.slice(i,i+3),this.yaw,this.pitch));
    const scale=Math.min(width,height)*.28*this.zoom;
    const project=p=>[width/2+p[0]*scale*4/(4-p[2]),height/2-p[1]*scale*4/(4-p[2])];
    const faces=[];for(let i=0;i<mesh.f.length;i+=3){const p=mesh.f.slice(i,i+3).map(v=>points[v]);faces.push({p,z:p.reduce((s,v)=>s+v[2],0)});}
    for(const {p} of faces.sort((a,b)=>a.z-b.z)){
      const tri=p.map(project);ctx.beginPath();ctx.moveTo(...tri[0]);ctx.lineTo(...tri[1]);ctx.lineTo(...tri[2]);ctx.closePath();
      ctx.fillStyle='hsl(344 32% '+(32+31*shade(...p))+'%)';ctx.fill();ctx.strokeStyle='rgba(76,35,47,.34)';ctx.lineWidth=dpr*.7;ctx.stroke();
    }
  }
  move(dx,dy){this.yaw+=dx;this.pitch=Math.max(-1.5,Math.min(1.5,this.pitch+dy));}
  async openXR(){
    this.error='';
    try{if(this.session)await this.session.end();else{this.session=await startXR(geometryFor(this.block),this.mode,()=>{this.session=null;this.requestUpdate();});this.requestUpdate();}}
    catch{this.error=this.w('Zařízení prostorové zobrazení neotevřelo. Model můžete dále otáčet na obrazovce.','The device could not open immersive view. You can still rotate the model here.');}
  }
  render(){const title=this.block?.title||this.w('Výukový model','Teaching model');return html`
    <canvas role="img" aria-label=${title} tabindex="0"
      @keydown=${e=>{const delta={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,.16],ArrowDown:[0,-.16]}[e.key];if(delta){e.preventDefault();this.move(...delta);}}}
      @pointerdown=${e=>{this.drag=[e.clientX,e.clientY];e.currentTarget.setPointerCapture(e.pointerId);}}
      @pointermove=${e=>{if(!this.drag)return;this.move((e.clientX-this.drag[0])*.012,(e.clientY-this.drag[1])*.012);this.drag=[e.clientX,e.clientY];}}
      @pointerup=${()=>this.drag=null} @pointercancel=${()=>this.drag=null} @lostpointercapture=${()=>this.drag=null}></canvas>
    <div class="tools"><button type="button" @click=${()=>this.move(-.35,0)}>${this.w('Otočit vlevo','Rotate left')}</button>
      <button type="button" @click=${()=>this.move(.35,0)}>${this.w('Otočit vpravo','Rotate right')}</button>
      <label>${this.w('Přiblížení','Zoom')}<input type="range" min=".65" max="1.45" step=".05" .value=${String(this.zoom)} @input=${e=>this.zoom=Number(e.target.value)}></label>
      ${this.mode?html`<button type="button" @click=${this.openXR}>${this.session?this.w('Ukončit XR','Exit XR'):this.w('Otevřít v prostoru','Open immersive view')}</button>`:nothing}</div>
    ${this.error?html`<p role="status">${this.error}</p>`:nothing}`;}
}
customElements.define('teaching-object',TeachingObject);

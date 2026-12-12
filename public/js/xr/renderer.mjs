import {bounds,hotspotIds} from './scene.mjs';

const palettes = {
  wood:['#eab986','#9e6852','#c18d65'], oak:['#ecd5b0','#9c7855','#c6a575'],
  steel:['#a5cec7','#527f7c','#6e9990'], dark:['#55526a','#353344','#49465b'],
  lilac:['#cdbbea','#85759e','#ad94cd'], linen:['#f5ece8','#b9acba','#d4c7cc'],
  clay:['#e8a889','#93584f','#bf7760'], blue:['#92afda','#4b628f','#6884ad'],
};
function ring(x,y,r,z,sides=20) {
  return Array.from({length:sides},(_,i)=>{const a=i*2*Math.PI/sides;return [x+r*Math.cos(a),y+r*Math.sin(a),z];});
}
function quad(x0,y0,x1,y1,z) { return [[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]; }
function stripe([ax,ay],[bx,by],width,z) {
  const d=Math.hypot(bx-ax,by-ay), ox=(by-ay)*width/(2*d), oy=(ax-bx)*width/(2*d);
  return [[ax+ox,ay+oy,z],[bx+ox,by+oy,z],[bx-ox,by-oy,z],[ax-ox,ay-oy,z]];
}

// The ordinary canvas, headset and hit targets use the same object bounds and procedurally built surfaces.
export function roomMesh(items,routes,planOnly=false) {
  const faces=[];
  let layer=0,object=-1;
  const face=(points,color)=>faces.push({points,color,layer,object});
  function box(x,y,w,d,z,h,palette) {
    const x0=x-w/2,x1=x+w/2,y0=y-d/2,y1=y+d/2,hi=z+h;
    face([[x0,y0,z],[x0,y1,z],[x0,y1,hi],[x0,y0,hi]],palette[1]);
    face([[x1,y0,z],[x1,y0,hi],[x1,y1,hi],[x1,y1,z]],palette[1]);
    face([[x0,y0,z],[x0,y0,hi],[x1,y0,hi],[x1,y0,z]],palette[2]);
    face([[x0,y1,z],[x1,y1,z],[x1,y1,hi],[x0,y1,hi]],palette[2]);
    face(quad(x0,y0,x1,y1,hi),palette[0]);
  }
  box(4,3,8.06,6.06,-.15,.15,['#f9f7f1','#b5adc5','#ccbed9']);
  layer=1;
  for(let x=1;x<8;x++)face(stripe([x,0],[x,6],.012,.003),'#e2dbdc');
  for(let y=1;y<6;y++)face(stripe([0,y],[8,y],.012,.003),'#e2dbdc');
  for(const route of routes) {
    layer=2;
    const points=route.points, last=points.length-1;
    for(let i=1;i<=last;i++)face(stripe(points[i-1],points[i],route.radius*2,.006),route.wash);
    for(const [x,y] of points)face(ring(x,y,route.radius,.006),route.wash);
    layer=3;
    for(let i=1;i<=last;i++) {
      const [x,y]=points[i-1],[x1,y1]=points[i],len=Math.hypot(x1-x,y1-y),dx=(x1-x)/len,dy=(y1-y)/len;
      if (route.dashed) {
        for(let t=0;t<len;t+=.25) {
          const end=Math.min(t+.15,len);
          face(stripe([x+t*dx,y+t*dy],[x+end*dx,y+end*dy],.04,.012),route.color);
        }
      } else face(stripe(points[i-1],points[i],.045,.012),route.color);
      if (i===last)face([[x1,y1,.016],[x1-dx*.29-dy*.15,y1-dy*.29+dx*.15,.016],[x1-dx*.29+dy*.15,y1-dy*.29-dx*.15,.016]],route.color);
    }
    const [sx,sy]=points[0];
    face(ring(sx,sy,.12,.016),route.color);
    face(ring(sx,sy,.065,.018),'#ffffff');
  }
  if(planOnly) {
    layer=5;
    for(const [i,it] of items.entries()) {
      object=i;
      const [x0,y0,x1,y1]=bounds(it);
      face(quad(x0,y0,x1,y1,.05),[palettes.wood[0],palettes.steel[0],palettes.lilac[0]][i]);
    }
    return faces;
  }
  for(const [i,it] of items.entries()) {
    const {x,y,width:w,depth:d,kind}=it;
    const [x0,y0,x1,y1]=bounds(it);
    object=-1;layer=4;
    face(quad(x0+.06,y0+.05,x1+.06,y1+.05,.020),'#c9c4cb');
    layer=5;object=i;
    if(kind.startsWith('table')) {
      const surface=kind==='table-prep'?palettes.steel:palettes.wood;
      for(const dx of [-1,1])for(const dy of [-1,1])box(x+dx*w*.40,y+dy*d*.37,.09,.09,0,.68,surface);
      box(x,y,w,d,.67,.11,surface);
      if(kind==='table-dining') {
        for(const dx of [-.38,.38]){face(ring(x+dx,y,.206,.789), '#fbfaf2');face(ring(x+dx,y,.15,.793),'#dedad2');}
      } else if(kind==='table-reception') {
        box(x+.03,y+.02,.25,.19,.78,.045,palettes.dark);
        box(x+.03,y+.02,.08,.08,.825,.105,palettes.dark);
        box(x+.03,y+.04,.60,.075,.91,.26,palettes.dark);
        face([[x-.23,y+.079, .945],[x+.29,y+.079,.945],[x+.29,y+.079,1.14],[x-.23,y+.079,1.14]],'#abd8e2');
        box(x-.46,y-.11,.28,.20,.78,.014,palettes.linen);
      } else {
        for(const dx of [-.3,.28]) {
          const lo=ring(x+dx,y,.12,.784),hi=ring(x+dx,y,.208,.925);
          for(let j=0;j<hi.length;j++)face([lo[j],lo[(j+1)%hi.length],hi[(j+1)%hi.length],hi[j]], j%5===0?'#99afbd':'#b2c3ca');
          face(hi,'#dde9ea');face(ring(x+dx,y,.163,.927),'#9eafb8');
        }
      }
    } else if(kind.startsWith('cart')) {
      for(const dx of [-1,1])for(const dy of [-1,1]) {
        box(x+dx*w*.38,y+dy*d*.35,.105,.105,.025,.11,palettes.dark);
        const h=kind==='cart-luggage'?.93:.55;
        box(x+dx*w*.39,y+dy*d*.35,.038,.038,.16,h,palettes.steel);
      }
      box(x,y,w,d,.14,.08,palettes.steel);
      if(kind==='cart-luggage'){
        box(x-.13,y,.29,.45,.22,.35,palettes.clay);box(x+.13,y+.05,.18,.38,.22,.46,palettes.blue);
        box(x,y-d*.35,w*.83,.055,1.075,.045,palettes.steel);
      } else {
        box(x,y,w,d,.63,.065,palettes.steel);
        box(x,y+d*.35,w*.82,.045,.73,.07,palettes.dark);
        if(kind==='cart-supply'){
          box(x-.17,y,.25,.38,.695,.18,palettes.blue);box(x+.13,y,.22,.34,.695,.16,palettes.linen);
        }
      }
    } else {
      box(x,y,w,d,0,.74,palettes.lilac);
      box(x,y,w+.025,d+.035,.74,.1,palettes.oak);
      if(kind==='station-storage'){
        box(x+.53,y,.36,d,.84,.19,palettes.clay);box(x+.20,y,.24,d,.84,.26,palettes.blue);
      }
      if(kind==='station-kitchen')box(x+.35,y,.55,d,.84,.055,palettes.steel);
    }
  }
  return faces;
}
function inside(x,y,points) {
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}

export function paintRoom(canvas,items,routes,camera,{labels=false,highlight='',mesh}={}) {
  const size=canvas.getBoundingClientRect();
  if(!size.width || !size.height)return;
  const width=Math.round(size.width),height=Math.round(size.height),ratio=camera.top?1:Math.min(globalThis.devicePixelRatio || 1,2);
  if(canvas.width!==Math.round(width*ratio))canvas.width=Math.round(width*ratio);
  if(canvas.height!==Math.round(height*ratio))canvas.height=Math.round(height*ratio);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,width,height);
  const angle=camera.angle*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle);
  const elevation=camera.top?Math.PI/2:.64,ce=Math.cos(elevation),se=Math.sin(elevation);
  const flat=([x,y,z=0])=>[(x-4)*c-(y-3)*s,((x-4)*s+(y-3)*c)*se-z*ce];
  const depth=([x,y,z])=>(x*s+y*c)*ce+z*se;
  const projected=[-.1,8.1].flatMap(x=>[-.1,6.1].flatMap(y=>[-.15,1.2].map(z=>flat([x,y,z]))));
  const xs=projected.map(p=>p[0]),ys=projected.map(p=>p[1]),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const scale=Math.min((width-28)/(right-left),(height-24)/(bottom-top))*camera.zoom/100;
  const project=p=>{const [u,v]=flat(p);return [width/2+(u-(right+left)/2)*scale,height/2+(v-(bottom+top)/2)*scale];};
  const surfaces=camera.top?roomMesh(items,routes,true):(mesh || roomMesh(items,routes));
  const faces=surfaces.map(f=>({...f,depth:f.points.reduce((n,p)=>n+depth(p),0)/f.points.length,
    screen:f.points.map(project)})).sort((a,b)=>a.layer-b.layer || a.depth-b.depth);
  const targets=[];
  ctx.lineWidth=.55;
  ctx.lineJoin='round';
  for(const f of faces) {
    ctx.beginPath();
    for(const [i,[x,y]] of f.screen.entries()) {if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
    ctx.closePath();ctx.fillStyle=f.color;ctx.fill();
    if(f.object>=0){ctx.strokeStyle='#48395748';ctx.stroke();targets.push({id:hotspotIds[f.object],points:f.screen});}
  }
  if(labels)for(const [i,it] of items.entries()) {
    const id=hotspotIds[i],[cx,cy]=project([it.x,it.y,it.height+.23]),r=11;
    ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);
    ctx.fillStyle=id===highlight?'#51251f':'#432471';ctx.fill();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=1.5;ctx.stroke();
    ctx.font='bold 12px system-ui,sans-serif';ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(String(i+1),cx,cy);
    targets.push({id,points:[[cx-r,cy-r],[cx+r,cy-r],[cx+r,cy+r],[cx-r,cy+r]]});
  }
  return (x,y)=>targets.findLast(target=>inside(x,y,target.points))?.id;
}

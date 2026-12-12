const meshes={
  cuboid:{v:[-1,-.55,-.7,1,-.55,-.7,1,.55,-.7,-1,.55,-.7,-1,-.55,.7,1,-.55,.7,1,.55,.7,-1,.55,.7],f:[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,3,2,6,3,6,7,0,3,7,0,7,4,1,5,6,1,6,2]},
  pyramid:{v:[-1,-.68,-1,1,-.68,-1,1,-.68,1,-1,-.68,1,0,1,0],f:[0,1,2,0,2,3,0,4,1,1,4,2,2,4,3,3,4,0]}
};
function cylinder(){
  const v=[0,-.8,0,0,.8,0],f=[];
  for(let i=0;i<24;i++){const a=i*Math.PI/12;v.push(Math.cos(a),-.8,Math.sin(a),Math.cos(a),.8,Math.sin(a));}
  for(let i=0;i<24;i++){const a=2+2*i,b=2+2*((i+1)%24);f.push(0,b,a,1,a+1,b+1,a,b,b+1,a,b+1,a+1);}
  return {v,f};
}
meshes.cylinder=cylinder();
export function validMesh(mesh){
  return !!mesh && Array.isArray(mesh.v) && Array.isArray(mesh.f) && mesh.v.length>=9 && mesh.v.length<=1200 && mesh.v.length%3===0 &&
    mesh.f.length>=3 && mesh.f.length<=2400 && mesh.f.length%3===0 &&
    mesh.v.every(n=>Number.isFinite(n) && Math.abs(n)<=2) && mesh.f.every(i=>Number.isInteger(i) && i>=0 && i<mesh.v.length/3);
}
export function geometryFor(block){return validMesh(block?.mesh)?block.mesh:meshes[block?.shape]||meshes.cuboid;}
/** Parse only OBJ coordinates and faces. Ignore materials, external libraries and texture paths. */
export function parseTeachingObj(text){
  if(typeof text!=='string' || text.length>120000) throw Error('OBJ_SIZE');
  const v=[],f=[];
  for(const raw of text.split(/\r?\n/)){
    const parts=raw.split('#')[0].trim().split(/\s+/);
    if(parts[0]==='v'){
      const point=parts.slice(1,4).map(Number);
      if(point.length!==3||!point.every(Number.isFinite)||point.some(n=>Math.abs(n)>1e8)||v.length>=1200)throw Error('OBJ_VERTEX');
      v.push(...point);
    }else if(parts[0]==='f'){
      if(parts.length<4||parts.length>34)throw Error('OBJ_FACE');
      const vertices=parts.slice(1).map(token=>{
        const i=Number(token.split('/')[0]);
        if(!Number.isInteger(i)||i===0)throw Error('OBJ_FACE');
        const index=i<0?v.length/3+i:i-1;
        if(index<0||index>=v.length/3)throw Error('OBJ_FACE');
        return index;
      });
      for(let i=1;i<vertices.length-1;i++){f.push(vertices[0],vertices[i],vertices[i+1]);if(f.length>2400)throw Error('OBJ_SIZE');}
    }
  }
  if(v.length<9||f.length<3)throw Error('OBJ_EMPTY');
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  v.forEach((value,i)=>{const axis=i%3;min[axis]=Math.min(min[axis],value);max[axis]=Math.max(max[axis],value);});
  const span=Math.max(...max.map((n,i)=>n-min[i]));
  if(!span)throw Error('OBJ_EMPTY');
  const mesh={v:v.map((n,i)=>(n-(max[i%3]+min[i%3])/2)*2/span),f};
  if(!validMesh(mesh))throw Error('OBJ_INVALID');
  return mesh;
}
export function rotatePoint(x,y,z,yaw,pitch){
  const u=x*Math.cos(yaw)+z*Math.sin(yaw), w=-x*Math.sin(yaw)+z*Math.cos(yaw);
  return [u,y*Math.cos(pitch)-w*Math.sin(pitch),y*Math.sin(pitch)+w*Math.cos(pitch)];
}
export function shade(a,b,c){
  const u=b.map((value,i)=>value-a[i]),v=c.map((value,i)=>value-a[i]);
  const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
  return Math.abs((.3*x+.82*y+.45*z)/(Math.hypot(x,y,z)||1));
}

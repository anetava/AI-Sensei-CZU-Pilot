import bpy as b, math as m,sys
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.samples=16
s.cycles.max_bounces=4
s.cycles.use_denoising=False
s.render.resolution_x=2100
s.render.resolution_y=875
s.render.film_transparent=True
s.world=b.data.worlds.new("Softbox")
s.world.color=(1.2,1.1,1.05)
s.view_settings.view_transform="AgX"
s.view_settings.look="AgX - Medium High Contrast"
def point(obj,target):
 obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(0,-24,11))
s.camera=b.context.object
point(s.camera,(0,0,1.5))
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=14
def light(pos,power,size):
 b.ops.object.light_add(type='AREA',location=pos)
 l=b.context.object
 l.data.energy=power
 l.data.shape='DISK'
 l.data.size=size
 point(l,(0,0,0))
light((-4,-5,9),1300,5)
light((4,4,8),900,4)
def mat(name,c):
 a=b.data.materials.new(name)
 a.diffuse_color=(*c,1)
 return a
cream=mat('Ivory',(.91,.83,.72))
red=mat('Merlot',(.12,.008,.024))
rose=mat('Rose',(.61,.28,.25))
for i in range(60):
 t=i/59
 vs=[]
 fs=[]
 W=8
 for j in range(141):
  u=j/140
  x=-6.7+16*u
  for k in range(W+1):
   v=k/W
   xx=x+v*1.35+t*(2*u-1)*1.5
   y=-3+v*5+2.7*t+.6*m.cos(u*6)
   z=-1.96+1.85*t+ (1.7+1.8*t)*m.exp(-((u-.24+.08*t+.035*v)/.19)**2)+(2.4+3.1*t)*m.exp(-((u-.98+.22*t-.04*v)/.225)**2)+.55*v
   vs.append((xx,y,z))
   n=len(vs)-1
   if k*j:fs.append((n-W-2,n-1,n,n-W-1))
 mesh=b.data.meshes.new('Paper')
 mesh.from_pydata(vs,[],fs)
 obj=b.data.objects.new('Sheet',mesh)
 s.collection.objects.link(obj)
 mesh.materials.append(red if i<17 or 33<=i<40 or i in [51,54] else rose if i<22 or i==49 else cream)
 for f in mesh.polygons:f.use_smooth=True
 obj.modifiers.new('Thickness','SOLIDIFY').thickness=.021
s.render.filepath=sys.argv[-1]
b.ops.render.render(write_still=True)

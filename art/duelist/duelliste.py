"""Requiem • Duelliste, étape 1. Blender 4.3 en mode arrière-plan, avec Pillow et numpy.
blender -b -t 8 -P art/duelist/duelliste.py -- production
La garde est une pose statique. Le fichier source n'est lu que pour l'armature.
"""
import bpy, math, sys, os, struct, json, tempfile
from pathlib import Path
from math import sin,cos,pi,exp,sqrt,tau
from mathutils import Vector as V, Matrix as M, Quaternion as Q
import numpy as np
from PIL import Image,ImageDraw
D=Path(__file__).resolve().parent
proof='production' not in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.name="Requiem · Garde"
S.render.engine='CYCLES'
S.cycles.samples=10 if proof else 80
S.cycles.adaptive_threshold=.026
S.cycles.adaptive_min_samples=6 if proof else 18
bpy.context.preferences.filepaths.save_version=0
S.cycles.max_bounces=3
S.cycles.sample_clamp_indirect=2.0
S.view_settings.exposure=-.68
S.cycles.use_denoising=False
S.render.resolution_percentage=100
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGB'
S.render.film_transparent=False
work=tempfile.TemporaryDirectory()
# Cartons de broderie. L'or, l'acier et la soie disposent de réponses PBR séparées.
atlas={'train':(5,5,638,570),'relic':(647,5,852,570),'scap':(862,5,1018,570),
       'hood':(5,582,498,785),'cape':(5,796,498,1018),'sleeve':(510,582,754,830),
       'cuff':(765,582,1018,830),'waist':(510,840,830,1018)}
swatches={'coq':('99132a',.67,0),'rouge':('680c21',.65,0),'wine':('380d21',.63,0),
'ink':('110e1b',.65,0),'onyx':('251d2d',.48,.21),'boot':('38222d',.45,.12),
'iron':('393144',.35,.67),'glove':('271922',.55,.09),'mask':('fff3dc',.32,.03),
'gold':('e8aa53',.31,.84),'light':('ffdc90',.23,.77),'brass':('a05b2d',.39,.8),
'red':('e21a32',.21,.34),'blade':('b9bacb',.25,.84),'edge':('ffefda',.23,.66),
'lash':('0c0510',.7,0),'pants':('35182b',.65,0),'mouth':('632331',.56,0),
'silk':('be2337',.56,0),'lining':('46071c',.62,0),'glint':('fff5cc',.23,.38)}
for i,k in enumerate(swatches):
 x=842+36*(i%5); y=842+36*(i//5);atlas[k]=(x+8,y+8,x+24,y+24)
g='edb95f';gg='ffe5a0'; bronze='a05a2a'; muted='924529';black='210f20';violet='39162a';wine='650d24'
def paint():
 K=3
 im=Image.new('RGB',(1024*K,)*2,'#241326')
 pbr=Image.new('RGB',im.size,(255,162,0))
 dc=ImageDraw.Draw(im);dm=ImageDraw.Draw(pbr)
 for k,(a,b,c,d) in atlas.items():
  if k in swatches:
   col,r,m=swatches[k]
   bb=((a-8)*K,(b-8)*K,(c+8)*K,(d+8)*K)
   dc.rectangle(bb,'#'+col);dm.rectangle(bb,(255,int(r*255),int(m*255)))
   continue
  w=c-a;h=d-b
  def draw(pts,col,width=None):
   pts=[(round((a+x)*K),round((b+y)*K)) for x,y in pts]
   f=(255,90,184) if col in (g,gg,bronze,muted) else (255,166,0)
   for dr,t in [(dc,'#'+col),(dm,f)]:
    if width:dr.line(pts,fill=t,width=round(K*width),joint='curve')
    else:dr.polygon(pts,fill=t)
  def box(x,y,X,Y,col):draw([(x,y),(X,y),(X,Y),(x,Y)],col)
  def diamond(x,y,r,l,col):draw([(x,y-l),(x+r,y),(x,y+l),(x-r,y)],col)
  def leaf(x,y,X,Y,r,col):
   L=math.hypot(X-x,Y-y);dx=(Y-y)*r/L;dy=(x-X)*r/L
   draw([(x+(X-x)*i/10+u*dx*sin(i*pi/10),y+(Y-y)*i/10+u*dy*sin(i*pi/10)) for u in (-1,1) for i in (range(11) if u==1 else range(10,-1,-1))],col)
  def arch(x,y,r,l,col,th=1.5):
   for j in [-1,1]:
    draw([(x+j*r*sin(i*pi/20)**1.5,y-l*cos(i*pi/20)) for i in range(21)],col,th)
  def line(pts,col=g,th=1.5):draw(pts,col,th)
  def trim(y,sg,n,wide):
   box(-3,y-2*sg,w+3,y+sg*wide,black)
   for p,t,cl in [(0,3.8,g),(3,1,bronze),(wide-4,1.3,bronze),(wide,2.4,g),(wide+4,.9,g)]:
    line([(-3,y+p*sg),(w+3,y+p*sg)],cl,t)
   for i in range(n):
    x=w*(i+.5)/n;z=y+.5*sg*wide
    diamond(x,z,w/n*.14,wide*.32,g);diamond(x,z,w/n*.068,wide*.18,black)
    for u in [-1,1]:
     line([(x+u*w*.16/n,z),(x+u*w*.32/n,z-sg*wide*.22),(x+u*w*.5/n,z)],bronze,1.2)
     diamond(x+u*w*.34/n,z+sg*2,1.7,2.6,gg)
  red='94102a' if k not in ('cape','sleeve','relic','scap') else '70112a'
  if k in ('cuff','relic','waist'):red='2b1729'
  box(-4,-4,w+4,h+4,red)
  for j in range(12):
   for i in range(12):
    x=(i+.5+.5*(j%2))*56;y=38+j*76
    if y+40>h or x+25>w or x<25:continue
    pale={'94102a':'af1e31','70112a':'892039','2b1729':'442139'}[red]
    arch(x,y,18,37,pale,1)
    for u in (-1,1):
     leaf(x,y+21,x+u*10,y-5,2.4,pale)
    diamond(x,y-5,3.5,17,pale)
  if k in ('train','cape','sleeve','hood'):
   trim(h,-1,{'train':24,'cape':20,'sleeve':12,'hood':26}[k],31 if k=='train' else 17)
   n={'train':12,'cape':10,'sleeve':6,'hood':13}[k];r=w/n/2
   for i in range(n):
    x=(i+.5)*w/n; z=h-(43 if k=='train' else 26);l={'train':111,'cape':46,'sleeve':39,'hood':23}[k]*(.83+.17*(-1)**i)
    for u in (-1,1):
     line([(x+u*r*sin(j*pi/24)**1.4,z-l*cos(j*pi/24)) for j in range(13)],bronze,1.4)
     leaf(x+u*3,z,x+u*r*.52,z-l*.4,2,g)
    diamond(x,z-l*.34,2.6,l*.27,g);diamond(x,z-l-6,1.9,3.7,gg)
    if k=='train':
     arch(x,z-l-45,7,23,muted,1.4); diamond(x,z-l-45,2,12,g)
   if k=='hood':
    # Liserés cousus de part et d'autre de la couture de la capuche.
    for X in [0,w/2,w]:
     for side in (-1,1):
      if X+side*6<0 or X+side*6>w:continue
      line([(X+side*2,2),(X+side*3,h-19)],bronze,1.8)
      for i in [1,2,3,4]:
       Y=32*i
       leaf(X+side*4,Y,X+side*(4+2*i),Y+17,1.35,g)
    for X in [w*.25,w*.75]:
     arch(X,97,17,50,bronze,2);diamond(X,96,7,30,g);diamond(X,96,4,22,red)
     diamond(X,96,1.8,11,gg)
   if k=='train':
    for u in (-1,1):
     x=0 if u==1 else w
     box(x-2*u,-2,x+10*u,h-33,black)
     for off in (2,10,14):line([(x+u*off,0),(x+u*off,h-32)],g,1.6)
     for j in range(18):diamond(x+u*6,16+j*29,1.8,6,g)
  if k in ('scap','relic','cuff','waist'):
   x=w/2
   for u in (-1,1):
    for off,t,cl in [(1,5,g),(8,1.4,bronze),(12,1,g)]:
     line([(x+u*(x-off),-3),(x+u*(x-off),h+3)],cl,t)
   if k in ('waist','cuff'):
    trim(0,1,12,17);trim(h,-1,12,17)
    for j in range(8):
     X=(j+.5)*w/8
     arch(X,h*.5,w/17,h*.38,bronze,1.7)
     diamond(X,h*.5,4,h*.24,g)
     diamond(X,h*.5,2,h*.14,red)
   else:
    # La lame dressée dans une flamme, emblème historique de la Duelliste.
    Y=h*.49
    for u in (-1,1):
     line([(x+u*(x-13),0),(x+u*(x-13),90),(x,Y-180),(x+u*(x-13),Y-48),(x+u*(x-13),Y+58),(x,h-86),(x+u*(x-13),h-48)],bronze,2)
     for i in range(6):
      t=(i+1)/7
      leaf(x+u*x*.35,Y+74-t*76,x+u*x*.77,Y+109-t*143,2.4,g)
    arch(x,Y,x*.63,169,g,2);arch(x,Y,x*.56,150,bronze,1.5)
    for t in range(16):
     A=t*tau/16
     line([(x+x*.43*sin(A),Y+85*cos(A)),(x+x*.53*sin(A),Y+113*cos(A))],muted,1.5)
    for u in [-1,1]:
     pts=[(.03,-151),(.03,-113),(.32,-40),(.36,-63),(.45,-9),(.44,25),(.30,62),(.1,78),(.32,33),(.33,3),(.25,-17),(.26,7),(.16,-16),(.18,-50)]
     draw([(x+u*x*q,Y+z) for q,z in pts],g)
    draw([(x,Y-92),(x+8,Y+21),(x,Y+35),(x-8,Y+21)],gg)
    line([(x,Y+21),(x,Y+78)],g,5)
    line([(x-26,Y+36),(x,Y+29),(x+26,Y+36)],gg,4)
    diamond(x,Y+77,6,11,gg)
    for z in [Y-191,Y+190,h-42]:diamond(x,z,6,18,g)
    trim(h,-1,6,20)
 # Patine et trame des velours, avec marges indépendantes pour les mipmaps.
 im=im.resize((1024,)*2,Image.Resampling.LANCZOS);pbr=pbr.resize(im.size,Image.Resampling.LANCZOS)
 ar=np.array(im).astype(float);pr=np.array(pbr)
 rng=np.random.default_rng(16)
 for k,(a,b,c,d) in atlas.items():
  if k in swatches:continue
  y,x=np.mgrid[0:d-b+1,0:c-a+1]
  fac=1+.026*np.cos((x+y)*3.1)+.022*rng.normal(size=x.shape)+.024*np.sin(.07*x+.025*y)
  if k in ('train','cape','sleeve'):
   fac*=.92-.125*np.cos(tau*{'train':10,'cape':6,'sleeve':6}[k]*x/(c-a)+y*.003)+.075*y/(d-b)
  ar[b:d+1,a:c+1]*=fac[:,:,None]
  for arr in [ar,pr]:arr[b-3:d+4,a-3:c+4]=np.pad(arr[b:d+1,a:c+1],((3,3),(3,3),(0,0)),mode='edge')
 im=Image.fromarray(np.uint8(np.clip(ar,0,255)));pbr=Image.fromarray(pr)
 mat=bpy.data.materials.new('Velours · ivoire · or bruni')
 mat.use_nodes=True;nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
 for pic,fn,y in [(im,'Brocart.jpg',390),(pbr,'Or.png',-90)]:
  path=os.path.join(work.name,fn);pic.save(path,quality=92,subsampling=0,optimize=True)
  tex=nt.nodes.new('ShaderNodeTexImage');tex.location=(-680,y);tex.image=bpy.data.images.load(path);tex.image.pack();tex.image.filepath='//'+fn
  if y>0:nt.links.new(tex.outputs[0],bs.inputs['Base Color'])
  else:
   tex.image.colorspace_settings.name='Non-Color'
   sp=nt.nodes.new('ShaderNodeSeparateColor');sp.location=(-340,-70)
   nt.links.new(tex.outputs[0],sp.inputs[0]);nt.links.new(sp.outputs[1],bs.inputs['Roughness']);nt.links.new(sp.outputs[2],bs.inputs['Metallic'])
 return mat
mat=paint()


# Repères en mètres d'atelier, puis conversion aux unités du jeu.
scale=1.44
def unit(u):return V(u).normalized()
def axes(y,z):
 y=unit(y);x=unit(y.cross(V(z)));return x,y,x.cross(y)
def basis(p,x,y,z):return M.Translation(V(p)*scale)@M((x,y,z)).transposed().to_4x4()
def aim(p,q,guide=(0,1,0)):return basis(p,*axes(V(q)-V(p),guide))
def readglb(f):
 b=f.read_bytes();return json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
src=readglb(D.parent.parent/'public/assets/duelist.glb')
arm=bpy.data.armatures.new('Rig');rig=bpy.data.objects.new('Rig',arm);S.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def walk(idx,parent,world):
 n=src['nodes'][idx];name=n['name'];q=n.get('rotation',[0,0,0,1])
 A=world@M.Translation(n.get('translation',(0,0,0)))@Q([q[3],*q[:3]]).to_matrix().to_4x4()
 b=arm.edit_bones.new(name);b.head=(0,0,0);b.tail=(0,.08,0)
 b.parent=parent;b.matrix=A
 if n.get('children'):b.length=max(.05,(V(src['nodes'][n['children'][0]].get('translation',[0,0,0]))).length)
 for i in n.get('children',[]):walk(i,b,A)
walk(src['skins'][0]['joints'][0],None,M.Rotation(pi/2,4,'X'))
bpy.ops.object.mode_set(mode='OBJECT')
arm.display_type='STICK';rig.show_in_front=False
P=rig.pose.bones
def pose(name,T):
 b=P[name];b.matrix=T;bpy.context.view_layer.update()
for nm,pos,ang in [('hips',(0,.015,.86),.14),('spine',(0,.009,1.025),.20),('chest',(0,-.015,1.278),.29),('head',(0,-.045,1.53),-.065)]:
 T=M.Translation(V(pos)*scale)@M.Rotation(ang,4,'Z')@M.Rotation(pi/2,4,'X')
 if nm=='head':T=T@M.Scale(.8,4)
 pose(nm,T)
legs={}; arms={}
# Garde à droite, genou avant fléchi et pied d'appui ouvert.
for s,key in [(-1,'.r'),(1,'.l')]:
 A=V((s*.098,.015+s*.026,.895))
 B=V((-.192,-.248,.52) if s<0 else (.254,.08,.485))
 C=V((-.234,-.204,.102) if s<0 else (.33,.271,.102))
 yaw=-.16 if s<0 else .84
 R=M.Rotation(yaw,3,'Z')
 legs[s]=A,B,C,R
 pose('upperleg'+key,aim(A,B,(0,1,0)));pose('lowerleg'+key,aim(B,C,(0,1,0)))
 T=C+R@V((0,-.145,-.057))
 pose('foot'+key,aim(C,T,(0,0,-1)));pose('toes'+key,aim(T,T+R@V((0,-.07,0)),(0,0,1)))
 a=V((s*.175,-.012+.06*s,1.426))
 b=V((-.331,-.114,1.176) if s<0 else (.325,.195,1.193))
 c=V((-.366,-.401,1.225) if s<0 else (.52,.263,1.389))
 arms[s]=a,b,c
 pose('upperarm'+key,aim(a,b,(-s,0,0)));pose('lowerarm'+key,aim(b,c,(0,0,1)))
 pose('wrist'+key,aim(c,c+(c-b),(0,0,1)))
 if s<0:
  grip=V((-.373,-.49,1.255));axis=unit((-.425,-.729,.56))
  # L'axe +Y du point d'attache suit la lame, comme dans weapons.ts.
  X=-axis;Z=unit(X.cross(V((0,-1,-.35))));Y=Z.cross(X)
  pose('hand.r',basis(grip-Y*(.09613/scale)+Z*(.0575/scale),X,Y,Z))
  grip=P['handslot.r'].matrix.translation/scale
 else:pose('hand.l',aim(c+(c-b).normalized()*.038,c+(c-b),(0,-1,0)))
rig.hide_set(True)
deform={p.name:p.matrix@p.bone.matrix_local.inverted() for p in P}
def mix(k,j,t):return {k:1-t,j:t} if 0<t<1 else (k if t<=0 else j)
def clamp(t):return min(1,max(0,t))
class Skin:
 def __init__(self):
  self.v=[];self.w=[];self.faces=[];self.tex=[];self.smooth=[]
 def point(self,p,w):
  self.v.append(V(p));self.w.append({w:1} if type(w)==str else w);return len(self.v)-1
 def face(self,inds,coords,k,reverse=False,smooth=True):
  a,b,c,d=atlas[k];u=[((a+x*(c-a)+.5)/1024,1-(b+y*(d-b)+.5)/1024) for x,y in coords]
  if reverse:inds=inds[::-1];u=u[::-1]
  self.faces.append(inds);self.tex.extend(u);self.smooth.append(smooth)
 def count(self):return sum(len(i)-2 for i in self.faces)
 def make(self,name,weapon=False):
  mesh=bpy.data.meshes.new(name)
  ob=bpy.data.objects.new(name,mesh);S.collection.objects.link(ob)
  verts=[];groups={}
  for i,(v,w) in enumerate(zip(self.v,self.w)):
   if weapon:verts.append(P['handslot.r'].matrix.inverted()@(v*scale));continue
   T=None
   for k,f in w.items():
    T=deform[k]*f if T==None else T+deform[k]*f
    groups.setdefault(k,[]).append((i,f))
   verts.append(T.inverted()@(v*scale))
  mesh.from_pydata(verts,[],self.faces);mesh.materials.append(mat)
  uv=mesh.uv_layers.new(name='Orfèvrerie')
  uv.data.foreach_set("uv",np.array(self.tex,dtype=np.float32).ravel())
  mesh.polygons.foreach_set('use_smooth',self.smooth);mesh.update()
  if weapon:
   ob.parent=rig;ob.parent_type='BONE';ob.parent_bone='handslot.r'
   ob.matrix_parent_inverse=M.Translation((0,-P['handslot.r'].bone.length,0))
  else:
   ob.parent=rig
   for g,pairs in groups.items():
    group=ob.vertex_groups.new(name=g)
    for i,f in pairs:group.add([i],f,'REPLACE')
   m=ob.modifiers.new('Armature','ARMATURE');m.object=rig
  return ob
body=Skin();geo=body;W='chest'
def grid(rows,k,closed=True,rev=False,caps=False,weights=None,smooth=True,uv=None):
 L=len(rows);N=len(rows[0]);n=N if closed else N-1;ids=[]
 for j,row in enumerate(rows):
  ids.append([geo.point(p,weights(j,i) if weights else W) for i,p in enumerate(row)])
 for j in range(L-1):
  kk=k if type(k)==str else k[j]
  for i in range(n):
   loc=[(j,i),(j,i+1),(j+1,i+1),(j+1,i)]
   geo.face([ids[b][a%N] for b,a in loc],[uv(a/n,b/(L-1)) if uv else (a/n,1-b/(L-1)) for b,a in loc],kk,rev,smooth)
 if caps:
  for j,flip in [(0,True),(-1,False)]:
   geo.face(ids[j],[(.5+.45*sin(i*tau/N),.5+.45*cos(i*tau/N)) for i in range(N)],k if type(k)==str else ('ink' if k[j] in ['cuff','waist','sleeve'] else k[j]),flip!=rev,False)
 return rows
def rings(data,n,k,transform=lambda p:p,fold=0,caps=True,weights=None,phase=0,smooth=True):
 rr=[]
 for j,(z,x,y,*off) in enumerate(data):
  cx,cy=off or (0,0);row=[]
  for i in range(n):
   a=i*tau/n+phase;r=1+fold*sin(6*a+.67*j)
   row.append(transform(V((cx+x*r*sin(a),cy-y*r*cos(a),z))))
  rr.append(row)
 return grid(rr,k,caps=caps,weights=weights,smooth=smooth)
def pipe(points,r,k='gold',n=6,caps=True,smooth=True,hint=None):
 pts=list(map(V,points));rr=[]
 for j,p in enumerate(pts):
  f=unit(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)])
  if j==0:x=f.orthogonal().normalized() if hint==None else V(hint)
  y=unit(f.cross(x));x=y.cross(f)
  rad=r[j] if type(r)==list else r
  rx,ry=rad if type(rad)==tuple else (rad,rad)
  rr.append([p+x*(cos(tau*i/n)*rx)+y*(sin(tau*i/n)*ry) for i in range(n)])
 return grid(rr,k,caps=caps,smooth=smooth)
def gem(p,r,k='gold',n=8,flat=False):
 x,y,z=p;a,b,c=r
 return rings([(z-c,.12*a,.12*b,x,y),(z-.33*c,.95*a,.95*b,x,y),(z+.21*c,a,b,x,y),(z+c,.12*a,.12*b,x,y)],n,k,smooth=not flat)
def band(p,q,r,mat='gold',n=10):
 pipe([V(p),V(q)],r,mat,n,False)
def report(text):print('TRIS',text,geo.count(),flush=True)
# Jambes habillées, genouillères et bottes à talon.
for s,key in [(-1,'.r'),(1,'.l')]:
 A,B,C,R=legs[s];U='upperleg'+key;L='lowerleg'+key;F='foot'+key
 W=U
 def leg(t):
  return B.lerp(A,t-1) if t>=1 else C.lerp(B,t)
 def sock(rows,tex,n=12):
  rings([(leg(t).z,r,r*d,leg(t).x,leg(t).y) for t,r,d in rows],n,tex,weights=lambda j,i:mix(L,U,clamp((rows[j][0]-.88)*4)))
 sock([(.70,.069,.94),(.91,.065,1),(1,.066,1.12),(1.15,.079,1.08),(1.45,.088,1.07),(1.75,.086,1.06),(2.09,.073,1.01)],'pants')
 W=L
 sock([(-.1,.053,.97),(.05,.046,1),(.14,.047,1.1),(.3,.051,1.1),(.53,.07,1.08),(.67,.074,1.09),(.84,.068,1.04),(.995,.072,1.12)],'boot')
 for t,r in [(.09,.051),(.76,.077),(.84,.076),(1.11,.083)]:
  sock([(t-.042,r,1.1),(t-.016,r+.002,1.09),(t,r+.002,1.1)],['iron','gold'],10)
 def shoe(p):return V((C.x,C.y,0))+R@p
 W=F
 rings([(.018,.056,.141,0,-.073),(.041,.059,.145,0,-.073),(.065,.057,.142,0,-.073),(.079,.056,.116,0,-.05),(.121,.048,.063,0,-.006),(.161,.049,.054,0,-.006)],14,['ink','boot','boot','boot','boot'],shoe)
 rings([(0,.039,.037,0,.022),(.028,.044,.043,0,.022)],8,'ink',shoe)
 rings([(.002,.052,.084,0,-.132),(.02,.056,.088,0,-.132),(.027,.057,.089,0,-.132)],10,['ink','brass'],shoe)
 rings([(.028,.053,.062,0,-.163),(.052,.052,.065,0,-.163),(.074,.042,.044,0,-.158)],10,['brass','iron'],shoe)
 W=L
 def knee(p):return B+M.Rotation(s*.24,3,'Z')@p
 rings([(-.115,.008,.01,0,-.07),(-.035,.059,.032,0,-.064),(.024,.068,.035,0,-.066),(.057,.049,.022,0,-.062),(.092,.007,.006,0,-.054)],8,['iron','iron','brass','gold'],knee,smooth=False)
 gem(knee(V((0,-.1,.002))),(.018,.008,.045),'light',4,True)
 # Arête du canon de botte.
 pipe([shoe(V((0,-.062,.149))),leg(.48)+V((s*.011,-.077,0)),leg(.74)+V((s*.013,-.082,0)),knee(V((0,-.083,-.059)))],[.002,.007,.006,.003],'brass',4)
W='hips'
rings([(.818,.143,.087),(.87,.157,.109),(.939,.155,.112),(.993,.137,.1)],18,'pants')
report('bottes')
# Bustier et corselet
def torso(p):return M.Rotation(.25,3,'Z')@p+V((0,-.01,0))
rows=[(.924,.149,.112),(.984,.163,.113),(1.073,.139,.103),(1.151,.147,.108),(1.222,.166,.126),(1.285,.186,.144,0,-.014),(1.335,.193,.15,0,-.018),(1.385,.201,.123),(1.428,.202,.096),(1.451,.156,.085),(1.492,.075,.069),(1.585,.067,.067)]
rings(rows,24,'rouge',torso,weights=lambda j,i:mix('spine','chest',clamp((j-2)/3)) if j>1 else 'hips')
W='spine'
rings([(.977,.184,.131),(1.055,.15,.116),(1.115,.15,.114),(1.177,.163,.119),(1.213,.173,.131)],20,'waist',torso,phase=pi)
W='hips'
rings([(.958,.206,.169),(.968,.205,.168),(1.018,.183,.143),(1.048,.164,.125),(1.055,.16,.122)],24,['brass','boot','ink','gold'],torso)
for i in range(-4,5):
 a=.29*i+.12
 gem((.184*sin(a),-.01-.145*cos(a),1.019),(.009,.009,.011),'gold',5,True)
gem((.024,-.17,1.012),(.053,.018,.062),'gold',8,True)
gem((.024,-.187,1.012),(.031,.01,.042),'red',6,True)
# Deux ourlets en biais, ouverture plus haute au-dessus du genou avant.
def skirt(u,t,inner=False):
 a=u*2-1;f=abs(a);j=pi+(pi-(.27+.68*t))*a
 phase=10*pi*a+.5*sin(6*t+7*u)
 r=(.161+.347*t**1.15+.03*sin(pi*t)**2+.017*clamp(t/.15))*(1+(.044+.065*t)*cos(phase)+.022*cos(17*pi*a-3*t))* ( .914 if inner else 1)
 depth=.119+.015*clamp(t/.16)+.346*t**1.22+.049*sin(t*pi)**2
 h=.995-t*(.815-.197*f**4-.101*f**1.5-.108*a+.027*sin(5*pi*u)+(.024 if inner else 0))
 x=sin(j)*r+.045*t*t+.043*t*sin(3*t)
 y=-.004-cos(j)*depth*(1+.11*cos(phase))+.137*t*t+.078*t**4+.051*exp(-((t-.21)/.2)**2)*(1 if a<0 else .38)*sin(f*pi)**2
 fade=clamp((f-.43)/.57)
 fade=fade**2*(3-2*fade)
 if a>0:
  x=x*(1-fade)+(-.053-.211*t-.043*sin(t*pi))*fade
  y=y*(1-fade)+fade*(-.157-.21*t-.043*sin(t*pi)+.013*sin(9*t))
  y-=.089*t*sin(fade*pi)
  x-=.058*t*sin(fade*pi)
 else:
  x=x*(1-fade)+(.055+.295*t+.044*sin(pi*t))*fade
  y=y*(1-fade)+fade*(-.146+.217*t**1.45-.026*sin(t*pi))
  y+=.043*t*sin(fade*pi)
 if inner:
  y-=.032*t*(1-fade)
  x*=1-.087*t*fade
 return V((x,y,h))
for inner,n,l in [(True,36,7),(False,52,10)]:
 grid([[skirt(i/n,1-j/l,inner) for i in range(n+1)] for j in range(l+1)],'wine' if inner else 'train',False)
# Scapulaire sur la traîne et pan avant décalé.
def panel(points,k):
 out=[]
 for j,(x,y,z,w,lean) in enumerate(points):
  row=[]
  for i in range(9):
   t=i/4-1;h=z+abs(t)**1.55*.076*(1-j/(len(points)-1))**4
   row.append(V((x+t*w,y+lean*t+(.013*t*t-.006*cos(t*2*pi))*(1 if k=='scap' else -1),h)))
  out.append(row)
 grid(out,k,False,k=='relic')
panel([(.021,.791,.072,.077,.009),(.042,.76,.176,.11,.008),(.064,.644,.301,.127,.008),(.07,.548,.423,.127,.004),(.064,.445,.56,.117,.002),(.042,.367,.683,.113,.008),(.023,.284,.791,.099,.005),(.012,.199,.901,.092,.004),(0,.132,.985,.082,.001)],'relic')
panel([(.147,-.082,.404,.052,.03),(.125,-.094,.504,.069,.021),(.09,-.139,.61,.077,.024),(.068,-.161,.718,.078,.02),(.048,-.174,.817,.076,.02),(.036,-.185,.906,.068,.015),(.025,-.183,.986,.054,.012)],'scap')
report('jupe')


# Manches bouffantes froncées et canons ajustés.
for s,key in [(-1,'.r'),(1,'.l')]:
 a,b,c=arms[s]
 W='upperarm'+key
 shaft=unit(b-a)
 x,y,z=axes(shaft,(0,1,0));tr=lambda p:a+x*p.x-z*p.y+shaft*p.z
 length=(b-a).length
 rings([(-.063,.052,.054),(-.003,.097,.097),(.072,.102,.101),(.147,.096,.091),(.22,.094,.1),(length-.04,.085,.078),(length-.021,.068,.07),(length+.024,.06,.061)],16,'sleeve',tr,.08,True,phase=pi)
 rings([(length-.034,.077,.079),(length-.021,.081,.079),(length+.005,.066,.07),(length+.012,.066,.066)],12,['gold','iron','brass'],tr)
 W='lowerarm'+key
 shaft=unit(c-b);x,y,z=axes(shaft,(0,0,1));L=(b-c).length;tr=lambda p:b+x*p.x-z*p.y+shaft*p.z
 rings([(-.035,.051,.05),(.027,.064,.061),(.084,.062,.059),(L-.037,.042,.042),(L+.025,.039,.037)],12,'glove',tr)
 rings([(.039,.068,.067),(.076,.07,.07),(.13,.063,.064),(L-.06,.049,.048),(L-.005,.046,.048)],12,'cuff',tr,phase=pi/2)
 for t,r in [(.058,.071),(L-.032,.05)]:
  pipe([b+shaft*(t-.006),b+shaft*(t+.006)],r,'gold',10,False)
 W='hand'+key
 if s==1:
  # Une main en équilibre, doigts écartés aux phalanges recourbées.
  f=unit((.755,-.36,.55));v=-unit(f.cross(V((0,-1,.1))));normal=unit(f.cross(v))
  def palm(u,t,d):return c+v*u+f*t+normal*d
  pipe([palm(0,t,0) for t in [-.016,.031,.072,.097]],[(.034,.029),(.043,.027),(.046,.024),(.038,.018)],'glove',8,hint=v)
  for i,L in enumerate([.067,.088,.096,.086]):
   u=(i-1.5)*.021;w=(i-1.4)*.014
   pts=[palm(u+w*j,.081+L*j*(1-.12*j*j),.002+j*j*(.078-.015*i)) for j in [0,.45,.81,1]]
   pipe(pts,[.012,.011,.009,.005],'glove',6)
   if i in (0,2):band(pts[0].lerp(pts[1],.54),pts[0].lerp(pts[1],.75),.012,'gold',6)
  pipe([palm(.027,.028,.003),palm(.05,.042,.014),palm(.066,.065,.028),palm(.069,.085,.042)],[.019,.016,.012,.007],'glove',6)
 else:
  f=axis;back=unit(f.cross(V((0,-1,0))));across=back.cross(f)
  def palm(u,t,d):return grip+f*u+across*t+back*d
  pipe([c-(c-b).normalized()*.022,palm(0,-.038,-.023),palm(0,-.009,-.035),palm(0,.019,-.029)],[(.036,.031),(.043,.023),(.049,.021),(.046,.019)],'glove',8,hint=f)
  for i in range(4):
   u=(i-1.5)*.022
   ps=[palm(u,t,d) for t,d in [(.012,-.036),(.031,-.018),(.033,.011),(.011,.028),(-.006,.024)]]
   pipe(ps,[.014,.013,.012,.011,.008],'glove',6)
   band(ps[1],ps[1].lerp(ps[2],.32),.013,'brass',6)
  pipe([palm(.023,-.043,-.021),palm(.043,-.026,.007),palm(.039,-.012,.035),palm(.019,.011,.042)],[.021,.019,.016,.009],'glove',7)
report('gants')
# Pèlerine en pointe et col plissé.
W='chest'
def cape(u,t):
 a=tau*(u-.5);r=(.106+.213*sin(t*pi/2))*(1+.045*cos(8*a+.7*t))
 return torso(V((r*sin(a),-(.108+.106*t)*cos(a)*(1+.045*cos(8*a+.7*t)),1.55-.193*t-.136*t**3*abs(cos(a))**4+.038*t*sin(a)-.013*t*sin(6*a))))
grid([[cape(i/32,1-j/7) for i in range(32)] for j in range(8)],'cape')
for h,r,d,tilt,col in [(1.485,.157,.149,-.041,'wine'),(1.514,.148,.154,.037,'rouge'),(1.538,.14,.136,-.031,'coq')]:
 grid([[torso(V(((r+e)*sin(a),-(d+e)*cos(a),h+z+tilt*sin(a)-.035*cos(a)))) for a in [i*tau/20 for i in range(20)]] for e,z in [(-.015,-.037),(.009,-.014),(0,.014)]],col)
# Camée pectoral en forme de losange
def brooch(p,r):
 x,y,z=p
 gem(p,(r,.018,r*1.17),'gold',8,True)
 gem((x,y-.014,z),(r*.73,.013,r*.87),'ink',8,True)
 gem((x,y-.027,z),(r*.45,.013,r*.72),'red',6,True)
brooch((.033,-.2,1.399),.047)
pipe([(.033,-.213,1.365),(.034,-.234,1.29)],[.005,.002],'light',5)
gem((.034,-.234,1.286),(.012,.009,.032),'light',5,True)
# Une seule épaulière, lames d'armure superposées.
W='upperarm.l'
for j in range(3):
 p=V((.207+.032*j,.072+.027*j,1.445-.056*j))
 rr=[]
 for t,r in [(0,1),(.12,1),(.47,.86),(1,.42)]:
  row=[]
  for i in range(12):
   a=tau*i/12
   row.append(p+V((.124*r*sin(a)-t*.044,-.139*r*cos(a),.101*t+.061*max(0,sin(a))**3*(1-t)-.009*cos(a))))
  rr.append(row)
 grid(rr,['gold','iron','iron'],caps=True,smooth=False)
report('mantelet')
# Capuche à ogive. Des anneaux progressent de l'arrière de la tête au bord replié.
W='head'
def hood(a,t):
 r=sin(t*pi*.73)**.65 if t>0 else .015
 x=.155*r*sin(a)*(1+.055*sin(5*a+3*t))
 z=1.665+.181*r*cos(a)-.028*(1-t)+.063*max(cos(a),0)**12*t**3
 y=.196-.39*t-.075*t**4*max(cos(a),0)**2-.032*t*max(-cos(a),0)+.017*cos(3*a)*t
 if cos(a)<0:
  x*=1-.14*cos(a)
  z+=.036*cos(a)**3
 return V((x,y,z))
H=32
hr=[[hood(i*tau/H,t) for i in range(H)] for t in [.00005,.09,.19,.31,.47,.61,.72,.82,.91,.973,1]]
# Le sens de parcours est choisi pour les normales extérieures.
grid(hr,'hood',True,True,uv=lambda u,v:(u,v))
def inset(p,r,d):return V((p.x*r,p.y+d,1.657+(p.z-1.657)*r))
rim=[hr[-1]]+[[inset(p,r,d) for p in hr[-1]] for r,d in [(.954,-.004),(.912,.003),(.88,.026),(.94,.094),(.64,.167),(.002,.199)]]
grid(rim,['gold','wine','lining','ink','ink','ink'],True,True)
# Masque d'ivoire sculpté, nez, lèvres, orbites et paupières closes.
def bell(x,y,s,t):return exp(-(x/s)**2-(y/t)**2)
def veil(u,v):
 a=pi*.52*u
 w=.091*max(.0003,1-v*v)**.43*(1+.22*min(v+.075,0))
 x=sin(a)*w;z=1.655+.128*v
 xx=abs(x)
 d=.089*max(.0003,1-v*v)**.35*cos(a)
 d+=.017*bell(x,v-.015,.011,.33)+.019*bell(x,v+.126,.013,.095)+.006*bell(xx-.013,v+.155,.008,.055)
 d+=.006*bell(xx-.036,v-.284,.026,.13)-.009*bell(xx-.035,v-.116,.023,.12)+.006*bell(xx-.037,v-.087,.018,.064)
 d+=.005*bell(xx-.054,v+.04,.025,.18)+.012*bell(x,v+.406,.029,.145)+.009*bell(x,v+.68,.024,.15)
 return V((x,-.135-d-.012*max(-v,0),z))
vs=[-.996,-.92,-.82,-.7,-.59,-.507,-.45,-.395,-.34,-.25,-.186,-.144,-.103,-.057,0,.056,.104,.169,.24,.31,.421,.56,.707,.841,.946,.997]
us=[-1,-.85,-.71,-.61,-.51,-.43,-.36,-.3,-.24,-.19,-.144,-.103,-.067,-.033,0,.033,.067,.103,.144,.19,.24,.3,.36,.43,.51,.61,.71,.85,1]
grid([[veil(u,v) for u in us] for v in vs],'mask',False)
def trace(uv,ws,k):
 rr=[]
 for j in (-1,1):
  rr.append([veil(u,v+w*j)+V((0,-.002,0)) for (u,v),w in zip(uv,ws)])
 grid(rr,k,False,uv[0][0]>uv[-1][0])
for s in [-1,1]:
 trace([(s*(.112+.412*i/14),.049+.062*(i/7-1)**2+.049*(i/14)**4) for i in range(15)],[.003+.025*sin(i*pi/14)**.64 for i in range(15)],'lash')
 trace([(s*(.178+.27*i/10),.178+.04*sin(i*pi/10)) for i in range(11)],[.006*sin(pi*i/10)+.001 for i in range(11)],'brass')
 trace([(s*(.024+.42*i/10),.365+.32*(i/10)**.84) for i in range(11)],[.005+.012*sin(i*pi/10) for i in range(11)],'gold')
 pt=veil(s*.343,-.006);gem(pt,(.004,.003,.012),'gold',4,True)
trace([(i*.024,-.407-.035*(i/7)**2) for i in range(-7,8)],[.002+.014*cos(i*pi/14) for i in range(-7,8)],'mouth')
gem(veil(0,.532),(.011,.006,.029),'gold',4,True)
gem(veil(0,.53)+V((0,-.005,0)),(.006,.003,.016),'red',4,True)
report('masque')
# Rapière indépendante, au point de préhension du jeu.
geo=weapon=Skin()
O=grip;Y=axis;X=unit(Y.cross(V((0,-1,0))));Z=X.cross(Y)
def sword(x,y,z=0):return O+x*X+y*Y+z*Z
pipe([sword(0,t) for t in [-.18,-.147,-.129,.091,.11,.129]],[.004,.027,.014,.017,.031,.018],['gold','brass','boot','gold','brass'],8)
for t in [-.105,-.069,.069,.083]:
 band(sword(0,t),sword(0,t+.006),.018,'gold',8)
for s in [-1,1]:
 rr=[]
 for t,w,d in [(.114,.022,.009),(.182,.026,.009),(.246,.02,.008),(1.014,.011,.004),(1.183,.0004,.0005)]:
  rr.append([sword(w*u,t,s*d*f) for u,f in [(-1,0),(-.72,.5),(0,1),(.72,.5),(1,0)]])
 for j,k in enumerate(['edge','blade','blade','edge']):
  grid([row[j:j+2] for row in rr],k,False,s<0,smooth=False)
 ps=[sword(s*.16*sin(t*1.4),.114-.086*(1-cos(t*1.6))) for t in [i/9 for i in range(10)]]
 pipe(ps,[.015-.011*i/9 for i in range(10)],'gold',6)
 gem(ps[-1],(.008,.009,.011),'light',5,True)
pipe([sword(.125*sin(t*pi),.097-.233*t,-.027*sin(pi*t)) for t in [i/11 for i in range(12)]],.006,'gold',5)
gem(sword(0,.119,.021),(.016,.01,.018),'red',6,True)
report('arme')
print('TOTAL',body.count()+weapon.count(),flush=True)


character=body.make('Duelliste')
sword_obj=weapon.make('Rapière',True)
bpy.context.view_layer.update()
for ob in [character,sword_obj]:
 ob.select_set(True)
 bpy.context.view_layer.objects.active=ob
rig.hide_set(False);rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(D/'duelliste.glb'),export_format='GLB',use_selection=True,export_animations=False,export_rest_position_armature=False,export_current_frame=True,export_image_format='AUTO',export_yup=True)
out=readglb(D/'duelliste.glb')
print('GLB', (D/'duelliste.glb').stat().st_size, len(out['skins'][0]['joints']),out.get('animations'),out['images'])
rig.hide_set(True)
for ob in [character,sword_obj]:ob.select_set(False)
bpy.context.view_layer.objects.active=character
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  space=area.spaces.active;space.overlay.show_overlays=False
  space.shading.type='MATERIAL';space.region_3d.view_distance=4.4
  space.region_3d.view_location=(0,0,1.3);space.region_3d.view_rotation=Q((1,0,0),pi/2)
  space.region_3d.view_perspective='ORTHO'
S.world=bpy.data.worlds.new('Studio');S.world.use_nodes=True
S.world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.22,.28,1)
S.world.node_tree.nodes.get('Background').inputs[1].default_value=.6
bpy.ops.wm.save_as_mainfile(filepath=str(D/'duelliste.blend'),compress=True)
# Studio éphémère, hors des deux livrables.
def look(ob,p):ob.rotation_euler=(V(p)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(name,pt,color,watts,size,target=(0,0,1.4)):
 l=bpy.data.lights.new(name,'AREA');l.energy=watts;l.color=color;l.shape='DISK';l.size=size
 obj=bpy.data.objects.new(name,l);S.collection.objects.link(obj);obj.location=pt;look(obj,target)
light('Ambre',(-3,-4,4.4),(1,.81,.65),342,3.3)
light('Vitrail',(2.8,1.9,3.7),(.65,.73,1),370,2.4)
light('Bougies',(-2.2,2.4,2.65),(1,.59,.32),191,1.8)
light('Réflecteur',(2,-3.3,1.9),(.84,.9,1),115,2.7)
light('Lame',(-2.2,-1.7,.74),(.74,.82,1),62,1.7,(0,0,.7))
light('Zénith',(0,.2,5.1),(1,.87,.71),110,2.5)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.002))
back=bpy.context.object
m=bpy.data.materials.new('Ardoise');m.use_nodes=True
p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(.039,.036,.049,1);p.inputs['Roughness'].default_value=.84
# Fond de studio dégradé, le sol demeure éclairé sous les bottes.
nt=m.node_tree
nodes=nt.nodes
def node(typ):return nodes.new(typ)
def plug(a,b):nt.links.new(a,b)
position=node('ShaderNodeNewGeometry')
distance=node('ShaderNodeVectorMath');distance.operation='LENGTH'
plug(position.outputs['Position'],distance.inputs[0])
fade=node('ShaderNodeMapRange');fade.interpolation_type='SMOOTHERSTEP'
fade.inputs['From Min'].default_value=1.15;fade.inputs['From Max'].default_value=5.1
plug(distance.outputs['Value'],fade.inputs[0])
screen=node('ShaderNodeTexCoord');halo=node('ShaderNodeVectorMath');halo.operation='DISTANCE'
halo.inputs[1].default_value=(.51,.476,0)
plug(screen.outputs['Window'],halo.inputs[0])
ramp=node('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color=(.092,.078,.099,1)
ramp.color_ramp.elements[1].position=.72
ramp.color_ramp.elements[1].color=(.011,.011,.021,1)
plug(halo.outputs['Value'],ramp.inputs[0])
em=node('ShaderNodeEmission');plug(ramp.outputs[0],em.inputs[0])
mixshader=node('ShaderNodeMixShader')
plug(fade.outputs[0],mixshader.inputs[0]);plug(p.outputs[0],mixshader.inputs[1]);plug(em.outputs[0],mixshader.inputs[2])
plug(mixshader.outputs[0],nodes.get('Material Output').inputs[0])
back.data.materials.append(m)
cam=bpy.data.cameras.new('Portrait');cam.type='ORTHO';c=bpy.data.objects.new('Portrait',cam);S.collection.objects.link(c);S.camera=c
for name,ang,tx,ty,sz in [('face',0,-.128,0,3.17),('dos',pi,-.128,0,3.17),('profil',-pi/2,0,-.389,3.82)]:
 center=V((tx,ty,1.421));c.location=center+V((sin(ang)*12,-cos(ang)*12,.51));look(c,center)
 cam.ortho_scale=sz
 n=850 if proof else 1680
 S.render.resolution_y=n;S.render.resolution_x=round(n*(.818 if name!='profil' else 1.18))
 S.render.filepath=str(D/(name+'.png'))
 bpy.ops.render.render(write_still=True)

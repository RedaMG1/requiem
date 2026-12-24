"""Requiem | Taille. Blender 4.3, numpy et scipy.
blender -b -t 8 -P art/duelist/taille.py -- production
La géométrie et les 41 joints viennent du GLB. Le fichier Blender source
fournit les groupes de sommets éditables et les repères de repos d'origine.
"""
import bpy
import sys, json, struct, os, math
from pathlib import Path
from mathutils import Matrix, Vector, Quaternion
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.interpolate import PchipInterpolator
from math import sin,cos,pi,radians
D=Path(__file__).parent.resolve()
work=Path(os.environ.get('TAILLE_FRAMES',str(D/'poses')))
work.mkdir(parents=True,exist_ok=True)
final='production' in sys.argv
F=30
end=2.05
coups=(.56,.80,1.24)
times=sorted(set([round(i/F,10) for i in range(62)]+[.49,.56,1.03,1.24,1.54,1.96,end]))
samples=[0,.10,.40,.56,.60,.80,.97,1.15,1.24,1.40,1.75,2.05]
if 'audit' in sys.argv:samples=times
if 'back' in sys.argv:samples=[0,.10,.21,.4,.49,.533,.56,.60,.67,.73,.80,.85,.96,1.11,1.24,1.40,1.75,1.96]
def unpack(path):
 b=path.read_bytes()
 n=struct.unpack_from('<I',b,12)[0]
 return json.loads(b[20:20+n]),bytearray(b[28+n:])
doc,blob=unpack(D/'duelliste.glb')
nodes=doc['nodes']
byname={n['name']:n for n in nodes}
ids={n['name']:i for i,n in enumerate(nodes)}
def arr(v):return np.array(v,dtype='float64')
def unit(v):return v/np.linalg.norm(v)
def R(axis,a):return Rotation.from_euler(axis,a,degrees=True).as_matrix()
def X(a):return R('x',a)
def Y(a):return R('y',a)
def Z(a):return R('z',a)
def align(a,b):
 u,v=unit(a),unit(b);c=np.cross(u,v)
 k=arr([[0,-c[2],c[1]],[c[2],0,-c[0]],[-c[1],c[0],0]])
 return np.eye(3)+k+(k@k)/(1+np.dot(u,v))
def track(keys):
 k=arr(keys);return PchipInterpolator(k[:,0],k[:,1:],axis=0)
def polar(v):return np.degrees([np.arctan2(v[0],-v[1]),np.arcsin(unit(v)[2])])
def frame(az,el):return Z(az)@X(-el)
def ray(az,el):return frame(az,el)@arr([0,-1,0])
def smooth(t):
 t=np.clip(t,0,1);return t*t*(3-2*t)
scale=1.44
bind={};center={};parent={};off={}
def visit(idx,par):
 node=nodes[idx];name=node['name']
 parent[name]=par
 off[name]=arr(node.get('translation',[0,0,0]))/scale
 rot=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()
 bind[name]=(X(90) if par is None else bind[par])@rot
 center[name]=center[par]+bind[par]@off[name] if par else np.zeros(3)
 for i in node.get('children',[]):visit(i,name)
visit(ids['root'],None)
hips0=center['hips'];baseYaw=math.degrees(.14)
# Appuis, transfert latéral et abaissement. Aucun trajet de scène, même pendant le bond.
# temps, décalage latéral, déplacement sagittal local, flexion, torsion, bascule.
pelvis=track([
 (0,0,0,0,0,0),(.05,.009,.018,-.042,-2,2),(.10,.038,.045,-.153,-9,10),
 (.17,.018,-.002,-.066,-14,5),(.235,-.024,-.027,-.022,1,1),
 (.30,-.032,-.022,-.079,13,6),(.37,.017,.007,-.021,-6,2),
 (.435,.029,.012,-.067,-18,5),(.49,.008,-.012,-.087,-3,6),
 (.535,-.022,-.044,-.08,11,6),(.56,-.047,-.069,-.101,17,7),
 (.63,-.054,-.082,-.143,23,10),(.69,-.023,-.05,-.13,18,9),
 (.745,.004,-.027,-.114,7,8),(.80,.048,-.025,-.091,-9,6),
 (.849,.037,-.016,-.126,-14,9),(.90,.015,0,-.038,-7,4),
 (.97,0,0,0,4,0),(1.03,0,0,0,8,0),(1.12,-.008,.012,0,-6,0),
 (1.17,-.014,.003,-.014,0,2),(1.21,-.022,-.037,-.062,8,5),
 (1.24,-.047,-.088,-.156,10,11),(1.292,-.051,-.108,-.209,13,14),
 (1.425,-.051,-.108,-.209,13,14),(1.49,-.034,-.087,-.183,10,13),
 (1.54,-.007,-.041,-.197,6,14),(1.62,.016,.028,-.065,0,5),
 (1.70,.022,.043,0,-5,0),(1.80,.018,.03,0,-4,0),
 (1.88,.008,.01,-.016,6,2),(1.96,.002,.009,-.092,4,6),
 (2.01,-.004,.003,-.029,1,2),(end,0,0,0,0,0)])
# Torse en espace monde, suivi du regard indépendant.
# temps, lacet de poitrine relatif à la garde, flexion, inclinaison, tête (lacet, flexion).
trunk=track([
 (0,0,0,0,0,0),(.06,-3,3,2,-1,1),(.1,-17,13,5,-4,5),
 (.18,-38,30,3,-4,7),(.26,-13,28,0,0,6),(.32,-2,26,-4,4,6),
 (.41,-35,26,-7,0,5),(.46,-48,19,-9,-5,0),(.49,-40,9,-12,-6,-5),
 (.526,-14,7,-10,-2,-3),(.56,19,17,-4,3,2),
 (.61,44,28,7,6,8),(.67,45,24,7,8,6),(.72,38,17,4,6,1),
 (.767,26,13,0,3,-2),(.80,4,12,-5,-2,1),(.857,-38,17,-8,-6,4),
 (.91,-47,8,-9,-7,0),(.98,-28,-5,-6,0,-5),(1.03,-19,-10,-3,6,-6),
 (1.11,-25,-14,2,2,-9),(1.17,-14,-9,0,-2,-6),
 (1.212,6,6,-5,0,-1),(1.24,18,31,-6,3,11),
 (1.303,21,49,-6,5,24),(1.435,21,49,-6,5,24),
 (1.49,18,43,-5,4,15),(1.54,11,37,-4,2,9),
 (1.63,-3,9,-2,-2,1),(1.72,-17,-14,3,-3,-5),
 (1.79,-13,-10,5,-2,-3),(1.89,6,3,1,1,2),(1.965,5,12,1,1,5),(end,0,0,0,0,0)])
# Cibles des chevilles en repère du personnage. Entre les appuis, double phase de course.
# temps / x y z et pointe de botte, pied droit puis gauche
foot0=list(center['foot.r'])+[0]+list(center['foot.l'])+[0]
feet=track([
 (0,*foot0),(.1,*foot0),
 (.155,-.205,-.054,.103,0, .247,.345,.216,37),
 (.214,-.161,.273,.165,21, .171,-.046,.394,42),
 (.265,-.168,.42,.297,53, .181,-.338,.108,0),
 (.306,-.164,.314,.446,67, .168,-.168,.102,0),
 (.36,-.166,-.05,.34,31, .178,.157,.111,3),
 (.421,-.196,-.353,.15,4, .195,.418,.191,25),
 (.49,-.23,-.388,.102,0, .245,.36,.158,18),
 (.56,-.23,-.388,.102,0, .245,.36,.15,15),
 (.635,-.23,-.388,.102,0, .245,.36,.117,4),
 (.725,-.23,-.388,.102,0, .245,.36,.115,4),
 (.802,-.23,-.388,.102,0, .245,.36,.109,2),
 (.847,-.23,-.388,.102,0, .245,.36,.109,2),
 (.9,-.215,-.255,.16,17, .216,.318,.212,37),
 (.961,-.162,-.106,.446,47, .175,.31,.567,65),
 (1.03,-.138,-.036,.505,56, .124,.312,.591,65),
 (1.111,-.165,-.13,.442,33, .157,.387,.482,59),
 (1.17,-.186,-.246,.307,11, .206,.434,.312,41),
 (1.24,-.24,-.428,.102,0, .255,.391,.145,13),
 (1.30,-.24,-.428,.102,0, .255,.391,.123,6),
 (1.438,-.24,-.428,.102,0, .255,.391,.123,6),
 (1.54,-.24,-.428,.102,0, .255,.391,.126,7),
 (1.64,-.201,-.294,.213,18, .23,.318,.376,51),
 (1.744,-.178,-.216,.424,34, .18,.26,.568,63),
 (1.815,-.195,-.205,.359,27, .196,.32,.467,52),
 (1.892,-.226,-.229,.223,12, .266,.298,.186,25),
 (1.96,*foot0),(end,*foot0)])
# Bras droit. Angles azimut/élévation du bras, de l'avant-bras et du fil de la rapière.
# La main est entraînée par la lame. Le coude mène et le poignet finit l'arc.
u0=polar(bind['upperarm.r'][:,1]);f0=polar(bind['lowerarm.r'][:,1]);b0=polar(bind['handslot.r'][:,1])
guard=[*u0,*f0,*b0,0]
swing=track([
 (0,*guard),(.062,-84,-56,-19,7,-49,29,0),
 (.10,-99,-49,-39,-9,-62,13,-4),
 (.177,-141,-30,-112,-38,-150,-17,-16),
 (.25,-136,-28,-104,-41,-154,-22,-22),
 (.32,-119,-38,-91,-35,-146,-20,-24),
 (.396,-143,-19,-115,-19,-157,-7,-18),
 (.45,-132,2,-101,14,-154,12,-16),
 (.49,-87,23,-75,56,-127,53,-6),
 (.513,-49,32,-53,59,-82,69,2),
 (.536,-16,33,-22,40,-34,34,6),
 (.56,6,12,6,12,5,-12,9),
 (.592,29,-14,35,-17,53,-32,19),
 (.632,40,-27,64,-18,92,-35,39),
 (.67,41,-29,72,-8,104,-21,51),
 (.723,36,-20,78,10,108,0,66),
 (.761,27,-8,53,5,75,1,69),
 (.78,17,-3,32,1,45,0,68),
 (.80,6,0,6,0,5,0,65),
 (.827,-29,0,-32,1,-54,0,58),
 (.864,-69,-9,-81,7,-113,8,42),
 (.904,-95,-19,-98,29,-135,23,25),
 (.967,-89,-15,-40,48,-53,51,5),
 (1.03,-50,17,-20,74,-32,102,-9),
 (1.096,-27,48,-11,94,-8,135,-6),
 (1.152,-22,58,-6,103,-6,148,0),
 (1.18,-16,55,-3,92,-4,138,4),
 (1.21,-5,33,1,54,-1,86,7),
 (1.24,5,-4,5,-4,7,0,8),
 (1.272,1,-33,-3,-36,-8,-27,6),
 (1.303,-9,-41,-14,-38,-19,-25,3),
 (1.436,-9,-41,-14,-38,-19,-25,3),
 (1.49,-15,-46,-22,-30,-25,-21,0),
 (1.54,-21,-48,-21,-21,-31,-16,-7),
 (1.61,-41,-45,-16,3,-23,14,-11),
 (1.688,-59,-31,-11,34,-5,62,-7),
 (1.765,-61,-29,-6,39,-7,72,0),
 (1.852,-59,-42,-1,32,-9,63,3),
 (1.926,-57,-54,-3,9,-19,39,4),
 (1.972,-62,-58,-3,4,-25,24,1),
 (end,*guard)])
# Main libre en contrepoids, coude replié lors du tour.
left0=[*polar(bind['upperarm.l'][:,1]),*polar(bind['lowerarm.l'][:,1])]
free=track([
 (0,*left0),(.1,86,-57,29,-11),(.19,35,-43,3,32),
 (.29,68,-58,22,-4),(.38,49,-46,10,21),(.466,18,-34,-2,17),
 (.56,139,-40,112,-6),(.636,156,-24,133,2),(.69,145,-31,117,6),
 (.74,115,-32,87,14),(.80,113,-32,72,30),(.86,60,-30,18,25),
 (.94,48,-49,-18,38),(1.03,65,-56,2,52),(1.13,83,-44,23,34),
 (1.195,102,-32,51,17),(1.24,145,-14,132,9),(1.30,163,6,146,25),
 (1.438,163,6,146,25),(1.54,148,-5,127,11),(1.645,87,-42,54,24),
 (1.727,55,-53,4,28),(1.82,80,-49,29,18),(1.96,136,-38,107,23),(end,*left0)])


def solve(t,adjustment=None):
 rot={};pt={}
 def put(k,target):
  rot[k]=target
  j=parent[k];pt[k]=pt[j]+rot[j]@off[k]
 dx,dy,dz,yaw,tip=pelvis(t)
 pt['hips']=hips0+arr([dx,dy,dz]);rot['hips']=Z(yaw)@X(tip)@bind['hips']
 # Chaîne rachidienne. La poitrine suit le bassin, le regard reste orienté vers la cible.
 turn,lean,side,gaze,nod=trunk(t)
 put('spine',X(.54*lean)@Y(.45*side)@Z(yaw*.43+turn*.57)@bind['spine'])
 put('chest',X(lean)@Y(side)@Z(turn)@bind['chest'])
 put('head',X(nod)@Z(gaze)@Y(.23*side)@bind['head'])
 for i,s in enumerate(['.r','.l']):
  th='upperleg'+s;shin='lowerleg'+s;boot='foot'+s
  L=np.linalg.norm(off[shin]);l=np.linalg.norm(off[boot])
  A=pt['hips']+rot['hips']@off[th];x,y,z,ang=feet(t)[4*i:4*i+4]
  # Distance minimale au sol de la semelle et du bout métallique de la botte.
  pitch=radians(ang)
  clearance=max(.102*cos(pitch)+.216*sin(pitch),.10*cos(pitch)+.22*sin(pitch),.074*cos(pitch)+.225*sin(pitch))
  if .49<=t<=.847 or 1.24<=t<=1.54:z=clearance
  C=arr([x,y,max(clearance,z)])
  d=unit(C-A);r=min(L+l-1e-6,np.linalg.norm(C-A))
  dep=(r*r+L*L-l*l)/(2*r)
  D0=unit(center[boot]-center[th])
  p0=center[shin]-center[th]
  pole=unit(p0-D0*np.dot(D0,p0))
  active=smooth(t/.115)*smooth((end-t)/.10)
  sidepole=arr([.32 if i else -.19,-1.,0])
  pole=(1-active)*pole+active*sidepole
  B=A+dep*d+sqrtpos(L*L-dep*dep)*unit(pole-np.dot(pole,d)*d)
  C=A+r*d
  put(th,align(bind[th][:,1],B-A)@bind[th])
  put(shin,align(bind[shin][:,1],C-B)@bind[shin])
  put(boot,Z(.84*180/pi if i else -.16*180/pi)@X(ang)@Z(-.84*180/pi if i else .16*180/pi)@bind[boot])
 ua,ue,fa,fe,ba,be,roll=swing(t)
 ba+=adjustment if adjustment is not None else sum(delta*smooth(1-abs(t-tc)/.055) for tc,delta in zip(coups,offsets))
 for k,az,el,init in [('upperarm.r',ua,ue,u0),('lowerarm.r',fa,fe,f0)]:
  turnmat=frame(az,el)@frame(*init).T
  put(k,turnmat@bind[k])
 # Faire pivoter le gant complet autour du poignet maintient la prise de la poignée.
 dr=frame(ba,be)@Y(roll)@frame(*b0).T
 for name in ['wrist.r','hand.r','handslot.r']:put(name,dr@bind[name])
 ua,ue,fa,fe=free(t)
 for k,az,el,init in [('upperarm.l',ua,ue,left0[:2]),('lowerarm.l',fa,fe,left0[2:])]:
  put(k,frame(az,el)@frame(*init).T@bind[k])
 put('wrist.l',rot['lowerarm.l']@bind['lowerarm.l'].T@bind['wrist.l'])
 put('hand.l',rot['wrist.l']@bind['wrist.l'].T@bind['hand.l'])
 if t in (0,end):
  for k in rot:
   rot[k]=bind[k];pt[k]=center[k]
 return rot,pt
def sqrtpos(x):return np.sqrt(max(x,0))
keys=['hips','spine','chest','head']+[k+s for s in ('.r','.l') for k in ('upperleg','lowerleg','foot','upperarm','lowerarm')]+['wrist.r']
def local(rot,k):
 return (bind['root'] if k=='hips' else rot[parent[k]]).T@rot[k]
def continuity(q):
 for i in range(1,len(q)):
  if q[i]@q[i-1]<0:q[i]*=-1
 return q
def add(data,ty):
 data=np.ascontiguousarray(data,dtype='<f4')
 i=len(doc['bufferViews']);idx=len(doc['accessors'])
 doc['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=data.nbytes))
 blob.extend(data.tobytes())
 acc=dict(bufferView=i,componentType=5126,count=len(times),type=ty)
 if ty=='SCALAR':acc.update(min=[0],max=[float(data[-1])])
 doc['accessors'].append(acc)
 return idx
# Centrer le tranchant utile (à 80 % de la lame) sur l'axe du boss au contact.
from scipy.optimize import brentq
offsets=[]
for tc in coups:
 def miss(a):
  r,p=solve(tc,a)
  return (p['handslot.r']+r['handslot.r'][:,1]*.95)[0]
 offsets.append(brentq(miss,-10,10))
motion=[solve(t) for t in times]
def export():
 # Conserver tous les octets du modèle, ajouter une seule action échantillonnée.
 assert 'animations' not in doc
 a={'name':'Taille','samplers':[],'channels':[],'extras':{'fps':30,'impacts':list(coups),'duration':end}}
 doc['animations']=[a];src=add(times,'SCALAR')
 for k in keys+['hips']:
  i=len(a['channels']);ispos=i==len(keys)
  if ispos:
   v=arr([bind['root'].T@p['hips']*scale for r,p in motion])
   j=add(v,'VEC3')
  else:
   v=continuity(Rotation.from_matrix(arr([local(r,k) for r,p in motion])).as_quat())
   j=add(v,'VEC4')
  a['samplers'].append(dict(input=src,output=j,interpolation='LINEAR'))
  a['channels'].append(dict(sampler=i,target=dict(node=ids[k],path='translation' if ispos else 'rotation')))
 doc['buffers'][0]['byteLength']=len(blob)
 meta=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf-8')
 meta+=b' '*(-len(meta)%4)
 (D/'animations.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,12+16+len(meta)+len(blob),len(meta),0x4e4f534a)+meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
def inspect():
 for t,(r,p) in zip(times,motion):
  h=p['handslot.r'];tip=h+r['handslot.r'][:,1]*1.183
  b1=r['upperarm.r'][:,1];b2=r['lowerarm.r'][:,1]
  bend=math.degrees(np.arccos(np.clip(b1@b2,-1,1)))
  print('POSE %5.3f  tip %+5.2f %+5.2f %+5.2f | main %+5.2f %+5.2f %+5.2f | elbow %4.1f | ankle %.3f %.3f'%(t,*tip,*h,bend,p['foot.r'][2],p['foot.l'][2]),flush=True)
inspect()
if 'metrics' in sys.argv:sys.exit(0)
export()
bpy.ops.wm.open_mainfile(filepath=str(D/'duelliste.blend'))
bpy.context.preferences.filepaths.save_version=0
S=bpy.context.scene
S.name='Requiem · Taille'
S.render.fps=30;S.render.fps_base=1;S.frame_start=0;S.frame_end=62
rig=bpy.data.objects['Rig'];P=rig.pose.bones
rig.hide_set(False);rig.animation_data_clear()
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
for k in keys:
 assert np.max(np.abs(arr(P[k].matrix.translation)/scale-center[k]))<1e-5
P['hips'].rotation_mode='QUATERNION'
# Convertir de l'espace des parents du GLB vers les repères de repos natifs de Blender.
for k in keys:
 b=P[k];b.rotation_mode='QUATERNION'
 ref=arr(b.bone.matrix_local.to_3x3())
 rel=ref.T@arr(b.parent.bone.matrix_local.to_3x3())
 q=continuity(Rotation.from_matrix(arr([rel@local(r,k) for r,p in motion])).as_quat())
 for t,qu,(_,p) in zip(times,q,motion):
  b.rotation_quaternion=(qu[3],*qu[:3])
  b.keyframe_insert(data_path='rotation_quaternion',frame=F*t,group=k)
  if k=='hips':
   b.location=ref.T@(p[k]*scale-arr(b.bone.head_local))
   b.keyframe_insert(data_path='location',frame=F*t,group=k)
act=rig.animation_data.action;act.name='Taille'
for channel in act.fcurves:
 for key in channel.keyframe_points:key.interpolation='LINEAR'
act['duree_s']=end;act['impacts_s']=list(coups)
act.use_frame_range=True;act.frame_start=0.;act.frame_end=61.5
S.timeline_markers.clear()
for f,n in [(0,'Garde'),(3,'Course'),(17,'I · 0,56 s'),(24,'II · 0,80 s'),(27,'Pirouette'),(37,'III · 1,24 s'),(46,'Recul'),(62,'Garde · 2,05 s')]:S.timeline_markers.new(n,frame=f)
def seek(t):
 f=t*F;S.frame_set(int(f),subframe=f-int(f));bpy.context.view_layer.update()
for t,(r,p) in zip(times,motion):
 seek(t)
 for k in list(keys)+['handslot.r']:
  err=np.linalg.norm(arr(P[k].matrix.translation)/scale-p[k])
  assert err<.00005,(t,k,err)
seek(0)
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  v=area.spaces.active;v.overlay.show_overlays=False;v.shading.type='MATERIAL'
  v.region_3d.view_distance=6.9;v.region_3d.view_location=(0,-.37,1.66)
  v.region_3d.view_rotation=Vector((1,.19,-.045)).to_track_quat('-Z','Y')
  v.region_3d.view_perspective='ORTHO'
bpy.data.texts.new('taille.py').write(Path(__file__).read_text(encoding='utf-8'))
bpy.data.texts.new('Taille · Repères').write('''REQUIEM   /   DUELLISTE
Taille   •   2,05 s   •   30 i/s   •   animation sur place

  0,00 s       0       Garde du modèle
  0,56 s      16,8     Entaille descendante
  0,80 s      24       Retour horizontal
  1,24 s      37,2     Frappe plongeante
  2,05 s      61,5     Retour en garde

Les marqueurs de la timeline sont arrondis à l’image entière la plus proche.
Les clés des courbes et du GLB conservent les temps exacts.
La lecture Blender se termine à 62, la dernière clé est à 61,5.
Le jeu gère la translation, l’altitude et la rotation globale du personnage.
Pour régénérer les fichiers, extraire taille.py à côté de duelliste.glb et
duelliste.blend dans art/duelist, puis suivre la commande en début du script.
''')
bpy.ops.wm.save_as_mainfile(filepath=str(D/'animations.blend'),compress=True)


# Rendu de contrôle orthographique. Aucun changement de maillage, de pose ou de hauteur de saut.
if 'no_render' in sys.argv:sys.exit(0)
S.render.engine='CYCLES';S.cycles.samples=48 if final else 5
S.cycles.max_bounces=3;S.cycles.use_denoising=False;S.cycles.use_adaptive_sampling=True
S.cycles.adaptive_threshold=.033;S.cycles.adaptive_min_samples=12 if final else 3
S.render.resolution_percentage=100
S.render.resolution_x=1024 if final else 440
S.render.resolution_y=800 if final else 344
S.render.film_transparent=True
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
S.view_settings.exposure=-.25
S.world.node_tree.nodes.get('Background').inputs[0].default_value=(.34,.3,.38,1)
S.world.node_tree.nodes.get('Background').inputs[1].default_value=.67
def look(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(name,pt,color,watts,size,target=(0,0,1.4)):
 l=bpy.data.lights.new(name,'AREA');l.energy=watts;l.color=color;l.shape='DISK';l.size=size
 obj=bpy.data.objects.new(name,l);S.collection.objects.link(obj);obj.location=pt;look(obj,target)
light('Ambre',(-3,-4,4.4),(1,.81,.65),390,3.3)
light('Vitrail',(2.8,1.9,3.7),(.65,.73,1),470,2.4)
light('Bougies',(-2.2,2.4,2.65),(1,.59,.32),180,1.8)
light('Réflecteur',(2,-3.3,1.9),(.84,.9,1),135,2.7)
light('Lame',(-2.2,-1.7,.74),(.74,.82,1),66,1.7,(0,0,.7))
light('Zénith',(0,.2,5.1),(1,.87,.71),122,2.5)
cam=bpy.data.cameras.new('Profil');cam.type='ORTHO';c=bpy.data.objects.new('Profil',cam);S.collection.objects.link(c);S.camera=c
for i,t in enumerate(samples):
 seek(t)
 graph=bpy.context.evaluated_depsgraph_get()
 objects=[bpy.data.objects[n].evaluated_get(graph) for n in ('Duelliste','Rapière')]
 coords=[]
 for ob in objects:
  zz=np.empty(len(ob.data.vertices)*3,dtype=np.float32);ob.data.vertices.foreach_get('co',zz)
  coords.append(zz.reshape((-1,3))@arr(ob.matrix_world.to_3x3()).T+arr(ob.matrix_world.translation))
 xyz=np.vstack(coords)
 lo=xyz.min(axis=0);hi=xyz.max(axis=0)
 print('BOUNDS',i,t,lo,hi,flush=True)
 mid=(lo+hi)/2
 ratio=S.render.resolution_x/S.render.resolution_y
 cam.ortho_scale=max((hi[1]-lo[1])*1.085,(hi[2]-min(0,lo[2]))*1.1*ratio,4.35)
 center=Vector((0,mid[1],cam.ortho_scale/ratio*.455+min(0,lo[2])))
 c.location=center+Vector((-12,0,0));look(c,center)
 if 'back' in sys.argv:
  cam.ortho_scale=5.8
  center=Vector((0,-.23,1.89));c.location=center+Vector((-7,9,1.4));look(c,center)
 S.render.filepath=str(work/('pose-%02d.png'%i))
 bpy.ops.render.render(write_still=True)

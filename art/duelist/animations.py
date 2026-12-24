"""Requiem | Sept gestes. Blender 4.3, numpy et scipy.
blender -b -t 8 -P art/duelist/animations.py -- production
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
work=Path(os.environ.get('REQUIEM_FRAMES',str(D/'poses')))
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



# Chaque ligne décrit une pose intermédiaire. Les cinq pistes sont interpolées
# indépendamment pour décaler le départ du bassin, de l'épaule et de l'arme.
base=(pelvis,trunk,feet,swing,free)
clips={'Taille':(end,coups,times,samples,base)}
stand=[0]*5
def register(name,duration,hits,poses,events,H,T,Ft,B,L):
 def make(rows,rest):
  if not rows or rows[0][0]>0:rows=[(0,*rest)]+rows
  if rows[-1][0]<duration:rows=rows+[(duration,*rest)]
  return track(rows)
 ts=sorted(set([round(i/F,10) for i in range(math.floor(duration*F)+1)]+[duration,*hits,*events]))
 curves=[make(k,v) for k,v in zip([H,T,Ft,B,L],[stand,stand,foot0,guard,left0])]
 clips[name]=(duration,hits,ts,poses,curves)

# Garde : cycle respiratoire sans à-coup, les pieds ne quittent pas leurs appuis.
def idle(t):
 a=2*pi*t/2.4
 breath=(1-cos(a))/2; weight=sin(a)*.5*(1-cos(a))
 H=[.044*weight,.009*breath,-.038*breath+ .008*weight,2.4*weight,2*breath]
 T=[-2.6*weight,1.65*breath,-2*weight,1.7*weight,-1.3*breath]
 B=arr(guard)+arr([1.5*weight,-1.4*breath,1.3*weight,1.7*breath,-1.6*weight,.6*breath,1.2*weight])
 L=arr(left0)+arr([3*weight,-3*breath,2*weight,-4.5*breath])
 return [H,T,foot0,B,L]
clips['Garde']=(2.4,[],[round(i/F,10) for i in range(73)],[0,.3,.6,.87,1.2,1.53,1.9,2.4],
 [lambda t,i=i:idle(t)[i] for i in range(5)])
# L'estoc se prépare bas et reste à sa profondeur maximale entre les deux temps.
crouch=(.047,.063,-.193,-19,14)
reach=(-.043,-.104,-.158,14,11)
wind=(-40,19,6,-5,2)
line=(29,33,-7,4,0)
load=(-138,-38,3,-24,5,3,-24)
point=(4,0,4,0,5,0,-12)
retreat=(-.196,-.148,.102,0, .292,.348,.102,0)
wide=(-.217,-.485,.102,0,.225,.422,.165,20)
register('Estocade',2.25,[1.02,1.44],[0,.16,.30,.72,.92,1.02,1.28,1.44,1.54,1.70,1.93,2.25],[.30,.72,.73,1.28,1.70,2.16],[
 (.086,-.021,-.021,-.043,4,3),(.19,.035,.057,-.052,-12,4),(.30,*crouch),(.72,*crouch),
 (.78,.042,.044,-.206,-20,14),(.87,.014,-.01,-.109,-4,8),(.946,-.015,-.069,-.12,9,9),
 (1.02,*reach),(1.28,*reach),(1.343,-.046,-.091,-.169,19,12),(1.416,-.009,-.028,-.106,9,7),
 (1.48,.032,.024,-.078,-16,5),(1.58,.037,.04,-.131,-20,10),(1.70,.015,.003,-.164,-9,12),
 (1.8,.009,.045,-.012,0,1),(1.94,.014,.017,0,2,0),(2.09,0,0,-.013,5,1),(2.16,-.006,-.01,-.086,5,6)],[
 (.088,6,6,-2,2,0),(.205,-30,4,5,-2,0),(.30,*wind),(.72,*wind),(.81,-45,22,6,-5,1),
 (.905,-20,26,2,-2,-2),(.972,10,30,-5,3,1),(1.02,*line),(1.28,*line),
 (1.36,38,33,-6,5,4),(1.44,11,14,4,4,0),(1.51,-48,5,9,-7,2),(1.604,-58,11,8,-9,4),
 (1.70,-34,18,4,-3,3),(1.855,-14,-13,-5,-4,-1),(1.99,1,-7,-3,-1,1),(2.16,9,12,2,0,3)],[
 (.076,-.234,-.204,.102,0,.304,.31,.169,15),(.16,-.234,-.204,.102,0,.29,.357,.102,0),
 (.225,-.205,-.116,.174,12,.29,.357,.102,0),(.3,*retreat),(.72,*retreat),
 (.847,-.196,-.18,.19,7,.292,.348,.102,0),(.933,-.204,-.372,.182,0,.26,.38,.163,16),
 (1.02,*wide),(1.28,*wide),(1.411,-.216,-.403,.102,0,.244,.347,.128,7),
 (1.514,-.199,-.292,.102,0,.281,.33,.111,2),(1.7,-.199,-.292,.102,0,.281,.33,.111,2),
 (1.829,-.156,-.263,.283,13,.19,.318,.43,48),(1.95,-.162,-.216,.49,34,.194,.283,.55,62),
 (2.064,-.225,-.199,.295,21,.264,.337,.269,32),(2.16,*foot0)],[
 (.117,-87,-57,-25,-7,-46,5,-8),(.21,-127,-45,-16,-14,-16,-5,-16),
 (.30,*load),(.72,*load),(.808,-147,-34,7,-25,7,5,-24),
 (.91,-111,-51,9,-7,4,1,-20),(.966,-69,-38,12,8,4,2,-15),
 (1.02,*point),(1.28,*point),(1.36,25,-5,34,-8,44,-9,13),(1.397,28,-7,36,-4,53,-7,26),
 (1.44,7,3,7,3,5,3,36),(1.482,-66,10,-70,18,-77,23,29),(1.533,-118,20,-133,41,-142,43,12),
 (1.63,-140,-3,-135,12,-154,21,-4),(1.7,-125,-21,-106,-6,-137,4,-6),
 (1.808,-81,-36,-46,25,-60,47,-7),(1.93,-59,-34,-10,42,-5,68,-7),
 (2.086,-63,-51,-4,12,-17,48,1),(2.17,-74,-61,-6,2,-34,20,1)],[
 (.16,62,-34,21,17),(.3,32,-27,9,17),(.72,32,-27,9,17),(.86,40,-23,14,15),
 (.965,132,-12,116,7),(1.02,167,-5,155,8),(1.28,167,-5,155,8),
 (1.4,152,-26,133,2),(1.52,70,-31,10,19),(1.67,41,-46,9,39),(1.86,92,-42,46,16),
 (2.04,133,-44,124,39),(2.16,149,-32,128,40)])
# Parade : croisement immédiat, choc dans le poignet puis fléchissement des genoux.
register('Parade',.42,[0],[0,.033333,.066667,.10,.17,.23,.30,.42],[.17,.23],[
 (0,-.02,-.022,-.072,2,4),(.05,-.021,-.015,-.073,2,4),(.106,.02,.04,-.129,-9,9),
 (.164,.043,.071,-.182,-14,13),(.209,.024,.051,-.156,-8,11),(.273,-.018,-.04,-.073,10,5),
 (.34,-.012,-.032,-.041,8,3)],[
 (0,10,12,-5,3,0),(.036,9,11,-5,2,-1),(.088,-5,-2,4,-3,-6),(.14,-18,-9,8,-6,-5),
 (.186,-16,-4,6,-4,-1),(.261,19,16,-6,3,3),(.32,15,12,-6,4,1)],
 [],[
 (0,-17,-24,6,36,64,28,58),(.035,-24,-27,12,44,70,23,68),(.082,-42,-37,17,56,74,20,75),
 (.142,-53,-44,18,62,70,21,71),(.19,-38,-41,18,59,63,29,53),(.248,0,-10,10,23,50,37,29),
 (.279,7,6,10,19,39,42,19),(.329,-17,2,2,23,10,54,10),(.389,-56,-46,-6,14,-23,40,2)],[
 (0,70,-48,11,52),(.095,62,-48,9,57),(.154,49,-57,0,62),(.263,132,-35,117,6),
 (.326,150,-30,126,19)])
register('Esquive',.48,[],[0,.05,.10,.14,.20,.27,.37,.48],[.05,.14,.27,.37],[
 (.037,-.01,-.022,-.021,2,2),(.09,.041,.067,-.084,-12,6),
 (.144,.061,.125,-.126,-21,9),(.194,.061,.127,-.138,-21,10),(.27,.042,.076,-.109,-14,8),
 (.371,.007,.012,-.041,5,3),(.42,-.004,0,-.021,3,2)],[
 (.033,3,5,-2,1,1),(.086,-14,-13,4,-2,-7),(.147,-37,-41,11,-6,-21),
 (.20,-39,-38,9,-4,-17),(.275,-23,-17,6,-3,-8),(.366,5,4,-1,3,1),(.42,6,6,-2,2,3)],
 [(.05,*foot0),(.15,-.226,-.202,.102,0,.33,.271,.102,0),(.23,-.226,-.202,.102,0,.33,.271,.102,0)],[
 (.05,-72,-54,-6,11,-23,32,1),(.092,-47,-38,10,4,1,14,6),(.15,-32,-17,19,0,24,7,17),
 (.198,-42,-23,23,4,32,18,24),(.282,-60,-49,14,25,14,46,16),(.367,-65,-55,-2,25,-13,58,4),
 (.417,-70,-57,-5,12,-24,38,1)],[
 (.05,127,-46,103,34),(.114,104,-34,46,25),(.17,42,-25,11,49),(.255,52,-39,19,35),
 (.378,130,-43,91,36)])


# Contre : sortie de parade, passage bas, deux remontées puis recul.
register('Contre',1.45,[.43,.69],[0,.12,.25,.40,.43,.51,.61,.69,.78,.96,1.15,1.45],[.36,.96,1.37],[
 (.09,.047,.018,-.141,-13,10),(.182,.054,-.02,-.242,-21,17),(.282,-.016,-.05,-.247,-8,17),
 (.36,-.043,-.092,-.234,8,17),(.43,-.058,-.094,-.161,18,11),
 (.50,-.05,-.067,-.116,21,8),(.576,.008,-.03,-.176,13,13),(.621,.025,-.03,-.192,2,14),
 (.69,-.011,-.072,-.054,12,4),(.77,-.022,-.051,0,16,1),(.874,-.018,-.047,-.045,11,3),
 (.96,-.007,-.032,-.137,6,9),(1.095,.019,.016,0,-6,0),(1.226,.013,.024,0,-4,0),(1.37,.003,.008,-.086,4,6)],[
 (.088,-24,24,5,-4,5),(.185,-50,38,7,-9,10),(.26,-57,46,9,-9,11),
 (.358,-30,42,-5,-5,2),(.43,18,24,-11,2,-3),(.50,39,9,-9,7,-5),(.586,24,19,-3,4,0),
 (.63,1,25,2,0,1),(.69,16,12,-5,3,-7),(.765,27,-11,-6,4,-18),(.86,24,-8,-6,3,-11),
 (.96,10,12,-1,0,1),(1.095,-10,-14,2,-3,-5),(1.254,-3,-4,1,-1,0),(1.37,8,9,-3,1,4)],[
 (.078,*foot0),(.163,-.166,-.077,.144,12,.288,.313,.102,0),
 (.255,-.196,-.266,.203,21,.21,.258,.115,4),(.36,-.253,-.428,.102,0,.226,.398,.165,19),
 (.517,-.253,-.428,.102,0,.226,.398,.155,16),(.616,-.253,-.428,.102,0,.226,.398,.137,10),
 (.69,-.233,-.331,.122,6,.193,.342,.191,31),(.788,-.208,-.201,.179,25,.158,.307,.324,47),
 (.96,-.229,-.299,.102,0,.241,.287,.119,5),(1.104,-.158,-.188,.407,37,.136,.284,.54,62),
 (1.209,-.17,-.182,.417,39,.154,.31,.473,61),(1.37,*foot0)],[
 (.088,-106,-45,-52,-12,-81,-6,2),(.172,-124,-30,-112,-26,-135,-18,-9),
 (.258,-141,-19,-124,-19,-148,-14,-13),(.334,-96,-39,-92,-25,-111,-24,-6),
 (.394,-33,-35,-42,-23,-58,-22,5),(.43,7,-6,7,-6,7,-1,14),
 (.474,34,13,39,25,56,36,26),(.512,32,14,54,22,82,43,38),
 (.567,19,-14,56,3,95,11,49),(.613,8,-39,36,-26,69,-22,48),
 (.653,-2,-23,18,-20,42,-35,31),(.69,6,16,6,16,6,14,14),
 (.731,0,58,-4,65,-10,79,6),(.773,-12,69,-4,88,-6,115,2),(.873,-12,69,-4,88,-6,115,2),
 (.96,-31,33,-11,65,-7,84,1),(1.1,-58,-17,-7,39,-4,55,-4),
 (1.23,-73,-39,-12,23,-12,46,-7),(1.371,-72,-58,-8,6,-28,23,-4)],[
 (.12,64,-51,23,29),(.25,38,-27,1,24),(.354,87,-21,38,18),(.43,134,-24,110,20),
 (.53,151,-43,139,-7),(.631,108,-41,84,16),(.69,142,-34,129,1),(.765,159,-21,144,-11),
 (.877,159,-21,144,-11),(.96,129,-46,112,-4),(1.143,55,-39,9,38),(1.374,123,-46,102,29)])
# Danse : taille oblique, revers, balayage tournant et plongée depuis la suspension.
register('Danse',3.3,[.9,1.3,1.7,2.35],[0,.42,.81,.9,1.08,1.30,1.54,1.70,2.11,2.35,2.51,3.3],
 [.81,1.17,1.54,1.90,2.11,2.51,2.78,3.17],[
 (.112,.034,.04,-.125,-14,9),(.24,-.02,-.015,-.03,4,2),(.338,.012,-.02,-.078,11,6),
 (.468,.03,.01,-.029,-12,2),(.56,-.01,-.012,-.068,7,5),(.67,.01,-.013,-.024,-5,2),
 (.781,.04,.021,-.085,-18,6),(.846,0,-.013,-.048,-2,4),(.9,-.045,-.06,-.103,15,7),
 (.987,-.05,-.063,-.152,23,11),(1.09,-.017,-.027,-.058,17,4),(1.18,.029,-.024,-.092,16,7),
 (1.26,.051,-.032,-.149,-3,11),(1.3,.048,-.043,-.143,-11,10),
 (1.395,.009,-.023,-.106,-18,7),(1.503,-.017,.002,-.046,-8,3),(1.587,-.025,-.002,-.075,-17,5),
 (1.665,-.038,-.051,-.111,8,8),(1.70,-.027,-.07,-.089,17,6),(1.776,.039,-.012,-.08,24,6),
 (1.9,.04,.016,-.17,6,12),(1.993,.017,.007,-.019,-7,1),(2.106,0,0,0,-13,0),
 (2.226,-.007,.014,0,-6,0),(2.30,-.025,-.018,-.052,7,4),(2.35,-.054,-.117,-.194,15,13),
 (2.401,-.057,-.122,-.217,17,15),(2.535,-.057,-.122,-.217,17,15),
 (2.652,-.021,-.055,-.133,9,9),(2.78,.008,-.003,-.146,-6,11),
 (2.926,.025,.02,0,-11,0),(3.043,.005,.024,0,-1,0),(3.17,-.013,.003,-.108,6,8)],[
 (.145,-24,19,3,-4,3),(.279,3,22,0,2,6),(.413,-25,27,-6,-2,4),(.568,6,19,2,5,4),
 (.7,-37,17,-8,-5,0),(.795,-52,3,-14,-7,-7),(.849,-33,2,-12,-5,-6),
 (.9,16,14,-4,2,3),(.982,43,32,11,7,9),(1.096,38,20,9,7,6),(1.205,47,14,7,8,3),
 (1.267,27,15,4,4,3),(1.30,-3,18,-1,-1,4),(1.376,-47,13,-8,-7,3),
 (1.48,-55,0,-5,-8,0),(1.561,-41,-3,-2,-3,0),(1.625,-51,9,-8,-3,4),
 (1.70,17,8,-10,2,-4),(1.786,46,6,7,8,-3),(1.9,26,22,7,3,2),
 (2.016,-9,0,-7,-2,-6),(2.133,-37,-16,-6,-5,-12),(2.239,-36,-17,0,-3,-9),
 (2.3,-4,3,-5,2,-2),(2.35,23,39,-7,5,17),(2.41,26,53,-7,6,25),
 (2.54,26,53,-7,6,25),(2.685,16,32,-2,3,7),(2.78,0,21,1,-1,4),
 (2.955,-18,-10,5,-5,-3),(3.07,-4,-1,2,-1,2),(3.17,8,13,-1,1,4)],[
 (.1,*foot0),(.214,-.154,.288,.187,28,.164,-.1,.36,36),(.301,-.145,.346,.402,58,.161,-.311,.102,0),
 (.402,-.16,-.145,.312,26,.17,.178,.116,4),(.494,-.19,-.314,.102,0,.146,.33,.417,57),
 (.585,-.156,.136,.102,0,.165,-.078,.364,27),(.661,-.156,.26,.374,42,.161,-.276,.102,0),
 (.75,-.186,-.228,.191,13,.209,.106,.102,0),(.83,-.247,-.368,.102,0,.257,.324,.156,16),
 (.96,-.247,-.368,.102,0,.257,.324,.146,13),
 (1.072,-.187,-.232,.119,5,.22,.186,.244,23),(1.179,-.166,-.024,.185,20,.219,-.251,.102,0),
 (1.3,-.245,.264,.141,11,.219,-.374,.102,0),(1.38,-.228,.301,.145,13,.219,-.374,.102,0),
 (1.497,-.133,.118,.374,47,.144,-.132,.124,7),(1.582,-.151,-.228,.247,20,.141,.02,.126,7),
 (1.70,-.265,-.35,.102,0,.204,.31,.155,18),(1.84,-.265,-.35,.102,0,.204,.31,.154,16),
 (1.9,-.235,-.254,.102,0,.248,.291,.102,0),(2.027,-.151,-.104,.391,39,.16,.287,.477,57),
 (2.127,-.122,-.025,.537,55,.141,.297,.602,65),(2.223,-.147,-.157,.421,34,.146,.352,.509,59),
 (2.299,-.219,-.338,.263,12,.192,.421,.277,37),
 (2.35,-.264,-.459,.102,0,.237,.451,.16,18),(2.54,-.264,-.459,.102,0,.237,.451,.16,18),
 (2.78,-.234,-.312,.102,0,.247,.337,.123,7),(2.975,-.172,-.192,.393,37,.16,.29,.514,61),
 (3.085,-.214,-.215,.267,21,.172,.34,.326,34),(3.17,*foot0)],[
 (.146,-114,-37,-83,-24,-127,-11,-8),(.267,-111,-37,-74,-19,-125,-14,-10),
 (.404,-143,-26,-117,-21,-158,-7,-14),(.551,-115,-29,-72,-13,-133,-4,-9),
 (.696,-132,-3,-118,23,-159,27,-10),(.806,-76,35,-48,68,-68,113,-15),
 (.86,-37,42,-29,52,-46,72,-11),(.9,6,11,6,11,6,-8,1),
 (.938,32,-21,46,-19,66,-28,17),(.987,36,-38,58,-13,94,-22,38),
 (1.106,21,-24,33,23,67,22,61),(1.193,32,-7,67,17,114,11,78),
 (1.257,29,-4,49,6,77,2,73),(1.30,8,-3,8,-3,7,0,67),
 (1.34,-41,-6,-58,7,-84,3,62),(1.405,-99,-16,-113,23,-147,18,43),
 (1.501,-66,-30,-18,48,-47,69,32),(1.558,-71,-38,-14,39,-28,68,31),
 (1.631,-98,-29,-84,-11,-121,-14,35),(1.666,-27,-12,-44,0,-65,-10,47),
 (1.7,7,14,7,14,6,12,61),(1.742,37,18,59,24,87,19,63),
 (1.81,28,2,66,34,94,37,41),(1.90,9,-26,34,42,45,58,25),
 (2.009,-36,15,-26,67,-18,91,9),(2.116,-32,45,-8,96,-7,132,1),
 (2.218,-22,63,-7,109,-6,154,-6),(2.265,-18,61,-5,104,-4,147,-5),
 (2.314,-6,37,0,60,-2,92,-1),(2.35,6,-8,6,-8,6,-4,6),
 (2.389,4,-33,7,-30,12,-23,7),(2.415,7,-39,14,-35,22,-23,9),(2.54,7,-39,14,-35,22,-23,9),
 (2.648,-13,-49,12,-19,36,-14,12),(2.78,-46,-46,-13,2,1,18,1),
 (2.934,-61,-30,-21,31,-23,60,-6),(3.068,-58,-38,-9,20,-21,61,1),
 (3.179,-69,-60,-5,3,-29,24,3)],[
 (.185,32,-35,6,27),(.31,75,-47,36,29),(.44,38,-39,2,28),(.567,91,-47,59,8),
 (.756,42,-43,16,20),(.85,72,-35,28,10),(.9,146,-34,119,4),(.985,167,-26,131,18),
 (1.12,137,-39,112,3),(1.265,122,-28,94,17),(1.38,50,-39,12,17),
 (1.506,24,-44,-13,39),(1.61,38,-37,13,24),(1.7,133,-16,116,22),
 (1.79,149,-28,135,-6),(1.922,115,-47,63,18),(2.11,45,-47,0,38),
 (2.257,81,-41,29,30),(2.35,161,-8,142,24),(2.414,159,1,134,41),(2.55,159,1,134,41),
 (2.782,109,-44,87,1),(2.96,63,-49,13,34),(3.17,139,-32,118,27)])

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
  if name=='Taille' and (.49<=t<=.847 or 1.24<=t<=1.54):z=clearance
  C=arr([x,y,max(clearance,z)])
  d=unit(C-A);r=min(L+l-1e-6,np.linalg.norm(C-A))
  dep=(r*r+L*L-l*l)/(2*r)
  D0=unit(center[boot]-center[th])
  p0=center[shin]-center[th]
  pole=unit(p0-D0*np.dot(D0,p0))
  active=smooth(t/.115)*smooth((end-t)/.10) if name!='Garde' else 0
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
 for joint in ['wrist.r','hand.r','handslot.r']:put(joint,dr@bind[joint])
 ua,ue,fa,fe=free(t)
 for k,az,el,init in [('upperarm.l',ua,ue,left0[:2]),('lowerarm.l',fa,fe,left0[2:])]:
  put(k,frame(az,el)@frame(*init).T@bind[k])
 put('wrist.l',rot['lowerarm.l']@bind['lowerarm.l'].T@bind['wrist.l'])
 put('hand.l',rot['wrist.l']@bind['wrist.l'].T@bind['hand.l'])
 if t==end or (t==0 and name!='Parade'):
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
def export():
 # Conserver tous les octets du modèle, ajouter les actions sans toucher au maillage.
 a={'name':name,'samplers':[],'channels':[],'extras':{'fps':30,'impacts':list(coups),'duration':end}}
 doc["animations"].append(a);src=add(times,'SCALAR')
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
def write_glb():
 doc['buffers'][0]['byteLength']=len(blob)
 meta=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf-8')
 meta+=b' '*(-len(meta)%4)
 (D/'animations.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,12+16+len(meta)+len(blob),len(meta),0x4e4f534a)+meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
bpy.ops.wm.open_mainfile(filepath=str(D/'duelliste.blend'))
bpy.context.preferences.filepaths.save_version=0
S=bpy.context.scene
S.name='Requiem · Duelliste'
S.render.fps=30;S.render.fps_base=1;S.frame_start=0;S.frame_end=99
rig=bpy.data.objects['Rig'];P=rig.pose.bones
rig.hide_set(False);rig.animation_data_clear()
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
for k in keys:
 assert np.max(np.abs(arr(P[k].matrix.translation)/scale-center[k]))<1e-5
def seek(t):
 f=t*F;S.frame_set(int(f),subframe=f-int(f));bpy.context.view_layer.update()

from scipy.optimize import brentq
doc["animations"]=[]
order=['Garde','Taille','Estocade','Danse','Contre','Parade','Esquive']
for name in order:
 end,coups,times,samples,(pelvis,trunk,feet,swing,free)=clips[name]
 offsets=[]
 for tc in coups:
  if name=='Parade':
   offsets.append(0.)
   continue
  def miss(a):
   r,p=solve(tc,a)
   return (p['handslot.r']+r['handslot.r'][:,1]*.95)[0]
  if name=='Taille':delta=brentq(miss,-10,10)
  else:delta=brentq(miss,-24,24)
  offsets.append(delta)
 motion=[solve(t) for t in times]
 if name=='Estocade':
  motion=[motion[times.index(1.02)] if 1.02<t<=1.28 else x for t,x in zip(times,motion)]
 print('CLIP',name,end,len(times),offsets,flush=True)
 tips=[(p['handslot.r']+r['handslot.r'][:,1]*1.183)[2] for r,p in motion]
 print('LOW',name,min(tips),times[np.argmin(tips)],flush=True)
 for tc in coups:
  j=times.index(tc)
  for t,(r,p) in list(zip(times,motion))[max(0,j-1):j+2]:
   print('CONTACT',name,t,np.round(p['handslot.r']+r['handslot.r'][:,1]*.95,4),flush=True)
 export()
 rig.animation_data_create()
 act=bpy.data.actions.new(name)
 act.use_fake_user=True
 rig.animation_data.action=act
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
 for channel in act.fcurves:
  for key in channel.keyframe_points:key.interpolation='LINEAR'
 act['duree_s']=end;act['impacts_s']=list(coups) if coups else 'aucun'
 act.use_frame_range=True;act.frame_start=0.;act.frame_end=end*F

 act.use_cyclic=(name=='Garde')
 for j,tc in enumerate(coups):
  act.pose_markers.new('Impact %s · %.2f s'%(j+1,tc)).frame=round(tc*F)
 for t,(r,p) in zip(times,motion):
  seek(t)
  for k in list(keys)+['handslot.r']:
   err=np.linalg.norm(arr(P[k].matrix.translation)/scale-p[k])
   assert err<.00005,(t,k,err)

write_glb()
S.timeline_markers.clear()
def select_action(label):
 rig.animation_data.action=bpy.data.actions[label]
 S.frame_end=math.ceil(clips[label][0]*F)
 seek(0)
select_action("Danse")
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  v=area.spaces.active;v.overlay.show_overlays=False;v.shading.type='MATERIAL'
  v.region_3d.view_distance=6.9;v.region_3d.view_location=(0,-.37,1.66)
  v.region_3d.view_rotation=Vector((1,.19,-.045)).to_track_quat('-Z','Y')
  v.region_3d.view_perspective='ORTHO'

bpy.data.texts.new('animations.py').write(Path(__file__).read_text(encoding='utf-8'))
bpy.data.texts.new('Repères').write('''REQUIEM   /   DUELLISTE
Sept actions indépendantes. Pour changer de geste, sélectionner Rig et ouvrir
l’éditeur d’actions. Chaque action commence à 0. La durée de la scène est
celle de Danse. Ajuster la plage de lecture à la durée du geste choisi.
Les marqueurs sont arrondis à l’image entière, les courbes conservent les temps exacts.
Le moteur gère le trajet, les bonds et les tours complets. La garde ferme chaque action.
Pour régénérer les fichiers, extraire animations.py dans art/duelist à côté de
duelliste.glb et duelliste.blend.
''' + chr(10).join('%s    %.2f s    %g images    %s'%(n,clips[n][0],clips[n][0]*F,', '.join('%.2f s'%t for t in clips[n][1])) for n in order))
bpy.ops.wm.save_as_mainfile(filepath=str(D/'animations.blend'),compress=True)
# Rendu de contrôle orthographique. Aucun changement de maillage, de pose ou de hauteur de saut.
if 'no_render' in sys.argv:sys.exit(0)
S.render.engine='CYCLES';S.cycles.samples=32 if final else 5
S.cycles.max_bounces=3;S.cycles.use_denoising=False;S.cycles.use_adaptive_sampling=True
S.cycles.adaptive_threshold=.033;S.cycles.adaptive_min_samples=12 if final else 3
S.render.resolution_percentage=100
S.render.resolution_x=880 if final else 440
S.render.resolution_y=688 if final else 344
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

for name in order:
 if name=='Taille':continue
 if 'only' in sys.argv and name not in sys.argv:continue
 select_action(name)
 samples=clips[name][3]
 if 'audit' in sys.argv:samples=clips[name][2]
 (work/name).mkdir(exist_ok=True)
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
  S.render.filepath=str(work/name/('pose-%02d.png'%i))
  bpy.ops.render.render(write_still=True)

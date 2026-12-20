import math, sys, os, numpy as np, trimesh
from manifold3d import Manifold, CrossSection
SEG=160
def C(h,r1,r2=-1.0,seg=SEG,center=False): return Manifold.cylinder(h,r1,r2,seg,center)
DRIVE=float(sys.argv[1]) if len(sys.argv)>1 else 9.525
OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/cad/out4'
POLE=25.5; RB=POLE/2; RBORE=25.2/2; R=40.0; H=14.0
socks=[(19,25.8),(10,16.9),(17,23.8),(8,16.9),(14,19.9),(12,18.0)]
GAP=2.0
rc=[RB+1.2+od/2 for _,od in socks]
def need(i,j):
    d=(socks[i][1]+socks[j][1])/2+GAP; r1,r2=rc[i],rc[j]
    return math.acos((r1*r1+r2*r2-d*d)/(2*r1*r2))
n=len(socks); needs=[need(i,(i+1)%n) for i in range(n)]; slack=(2*math.pi-sum(needs))/n
ang=[0.0]
for i in range(n-1): ang.append(ang[-1]+needs[i]+slack)
best=None
for i in range(n):
    off=math.pi/2-(ang[i]+(needs[i]+slack)/2); a2=[(a+off)%(2*math.pi) for a in ang]
    def clear(t): return min(abs(((a-t+math.pi)%(2*math.pi))-math.pi)*rc[k]-socks[k][1]/2 for k,a in enumerate(a2))
    c=min(clear(math.pi/2),clear(3*math.pi/2))
    if best is None or c>best[0]: best=(c,a2)
ang=best[1]
# --- disc body: revolved profile with chamfers / soft edges
prof=[(RB,1.0),(RB+1.0,0),(R-2.0,0),(R,2.0),(R,H-3.0),(R-1.2,H-0.9),(R-3.0,H),(RB+1.2,H),(RB,H-1.2)]
# round the big top edge with extra points (arc from (R,H-3) to (R-3,H))
arc=[(R-3+3*math.cos(t),H-3+3*math.sin(t)) for t in np.linspace(0,math.pi/2,9)]
prof=[(RBORE,1.0),(RBORE+1.0,0),(R-2.0,0),(R,2.0)]+arc+[(RBORE+1.2,H),(RBORE,H-1.2)]
disc=Manifold.revolve(CrossSection([[list(p) for p in prof]]),SEG)
# --- socket seats: shallow recess (0.8) with chamfered edge + drain notch toward rim
for (s,od),r,a in zip(socks,rc,ang):
    x,y=r*math.cos(a),r*math.sin(a)
    seat=C(0.8,od/2+0.6).translate([0,0,H-0.8])+C(0.6,od/2+0.6,od/2+1.2).translate([0,0,H-0.6+0.0001])
    disc=disc-seat.translate([x,y,0.0001])
# --- underside lightening pockets between bolts (hidden, saves filament)
for k in range(6):
    t=k/6*2*math.pi+math.pi/6
    if abs(math.sin(t))>0.9: continue
    p=C(H-5,6.5).translate([27*math.cos(t),27*math.sin(t),-0.01])
    disc=disc-p
# --- pegs: chamfered square, tapered lead-in, base fillet ring, detent bumps
def peg(d):
    w=d-0.2; h=12
    sq=CrossSection.square([w,w],True)
    body=Manifold.extrude(sq,h-2.5)
    # chamfer vertical edges: intersect with rotated square
    oct_=Manifold.extrude(CrossSection.square([w*1.25,w*1.25],True).rotate(45),h+5)
    body=body^oct_
    tip=Manifold.extrude(sq,2.5,0,0,[0.62,0.62]).translate([0,0,h-2.5])^oct_
    base=C(1.2,w*0.78,w*0.62,64)
    bump=Manifold.sphere(1.1,32).scale([0.45,1,1])
    b2=bump.translate([w/2,0,h*0.45])+bump.translate([-w/2,0,h*0.45])
    return body+tip+base+b2
for (s,od),r,a in zip(socks,rc,ang):
    disc=disc+peg(DRIVE).rotate([0,0,math.degrees(a)]).translate([r*math.cos(a),r*math.sin(a),H-0.81])
# --- size numbers engraved on rim (7-seg)
SEGS={'0':'abcdef','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgedc','7':'abc','8':'abcdefg','9':'abcdfg'}
W,HH,T=3.4,5.2,0.9
def boxes(ch):
    o=[]
    for q in SEGS[ch]:
        o.append({'a':(0,HH/2-T/2,W,T),'g':(0,0,W,T),'d':(0,-HH/2+T/2,W,T),'b':(W/2-T/2,HH/4,T,HH/2),'c':(W/2-T/2,-HH/4,T,HH/2),'f':(-W/2+T/2,HH/4,T,HH/2),'e':(-W/2+T/2,-HH/4,T,HH/2)}[q])
    return o
for (s,od),r,a in zip(socks,rc,ang):
    txt=str(s); tot=len(txt)*W+(len(txt)-1)*1.2
    for k,ch in enumerate(txt):
        u0=-tot/2+W/2+k*(W+1.2)
        for (u,v,w,h) in boxes(ch):
            th=a+(u0+u)/R
            disc=disc-Manifold.cube([1.6,w,h],True).rotate([0,0,math.degrees(th)]).translate([R*math.cos(th),R*math.sin(th),6.2+v])
# --- integrated clamp: 2x M4, head pocket + chamfer, nut slot from bottom
BZ=5.0
cut=Manifold()
for ys in (1,-1):
    y=ys*33.0
    cut=cut+C(60,2.2,-1.0,48,True).rotate([0,90,0]).translate([0,y,BZ])
    cut=cut+C(30,4.2,-1.0,48).rotate([0,90,0]).translate([12,y,BZ])
    cut=cut+Manifold.cube([3.6,7.4,BZ+4.2]).translate([-12.8,y-3.7,-1])
disc=disc-cut
disc=disc-Manifold.cube([1.6,120,60],True).translate([0,0,10])
half=Manifold.cube([200,200,200]).translate([0,-100,-50])
A=disc^half; B=disc-half
os.makedirs(OUT,exist_ok=True)
for nme,m in (('disc_half_A',A),('disc_half_B',B)):
    me=m.to_mesh(); tm=trimesh.Trimesh(np.array(me.vert_properties)[:,:3],np.array(me.tri_verts)); tm.export(f'{OUT}/{nme}.stl'); print(nme,round(tm.volume/1000,1),tm.is_watertight)

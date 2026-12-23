"""Run blender -b --factory-startup --python art/settlement.py from project root."""
import bpy, bmesh, math, random, os
from math import sin,cos,pi
from mathutils import Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(1370)
wood=0x5e3a27
shade=0x281e19
ivory=0xe6cf9e
brick=0xad6843
glaze=0x217472

def part(points,faces,color):
    start=len(verts)
    verts.extend(points)
    for face in faces:
        polys.append([i+start for i in face])
        paints.append(color)

def block(x,y,z,w,d,h,col,angle=0):
    v=[(x+a*w/2,y+b*d/2*cos(angle)-c*h/2*sin(angle),z+b*d/2*sin(angle)+c*h/2*cos(angle))
       for c in (-1,1) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    part(v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],col)

def vessel(x,y,z,profile,color,n=12):
    v=[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z+h) for r,h in profile for i in range(n)]
    faces=[(j+i,j+(i+1)%n,j+(i+1)%n+n,j+i+n) for j in range(0,len(v)-n,n) for i in range(n)]
    part(v,faces,color)

def bake(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],polys)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    for f,col in zip(bm.faces,paints): f.material_index=palette.index(col)
    edges=[e for e in bm.edges if e.calc_length()>.13 and e.is_manifold and e.calc_face_angle(0)>1.2]
    bmesh.ops.bevel(bm,geom=edges,offset=.012,segments=2,affect='EDGES',clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    colors=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    for f in mesh.polygons:
        c=palette[f.material_index]
        gain=rng.uniform(.93,1.04)
        for i in f.loop_indices:
            x,y,z=mesh.vertices[mesh.loops[i].vertex_index].co
            light=gain*(.72+.28*min(1,z*2))*(.96+.04*sin(68*x+43*y+z*98))
            colors.data[i].color_srgb=tuple(min(1,light*((c>>shift)&255)/255) for shift in (16,8,0))+(1,)
        f.material_index=0
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj

palette=[wood,shade,ivory,brick,glaze,0xc4986d,0xc68058,0xd7b68a,0x90412e,0x846448,0x917453]
for k in range(3):
    verts,polys,paints=[],[],[]
    wall=palette[5+k]
    # The portal faces negative Y (positive Z after glTF conversion).
    block(0,0,.012,1.58,1.48,.024,0x917453)
    def wing(x,y,w,d,h):
        block(x,y,h/2,w,d,h,wall)
        block(x,y,h-.05,w+.04,d+.045,.045,wood)
        block(x,y,h,w+.058,d+.065,.068,0x846448)
        for s in [-1,1]:
            block(x+s*(w-.045)/2,y,h+.068,.06,d,.105,wall)
        for i in range(int(w/.14)):
            block(x-w/2+.065+i*.14,y-d/2-.035,h-.065,.044,.116,.048,wood)
        for j in [-1,1]:
            a=x+j*w*.24
            block(a,y-d/2-.006,h*.55,.157,.018,.22,shade)
            for offset in [-1,0,1]:
                block(a+offset*.05,y-d/2-.02,h*.55,.014,.025,.22,wood)
            block(a,y-d/2-.036,h*.55-.114,.19,.085,.03,wood)
    wing(0,.448,1.5,.55,[.91,1.1,.79][k])
    side=1 if k==1 else -1
    wing(.535*side,-.16,.43,.69,.66)
    for s in [-1,1]:
        block(.72*s,-.24,.215,.07,.95,.43,wall)
        block(.5*s,-.68,.22,.5,.085,.44,wall)
        block(.5*s,-.68,.445,.51,.1,.036,brick)
        block(.251*s,-.68,.345,.115,.16,.69,wall)
        block(.251*s,-.77,.346,.042,.026,.64,glaze)
    # Radial voussoirs around the recessed entrance.
    for i in range(17):
        arc=[]
        for y in [-.77,-.60]:
            for a,r in [(i,.19),(i,.277),(i+1,.277),(i+1,.19)]:
                t=pi*a/17
                arc.append((cos(t)*r,y,.445+r*sin(t)))
        part(arc,[(0,1,2,3),(7,6,5,4),(1,0,4,5),(3,2,6,7),(2,1,5,6),(0,3,7,4)],ivory if i%2 else brick)
    block(0,-.68,.735,.64,.20,.076,wall)
    block(0,-.786,.733,.6,.018,.041,glaze)
    for i in range(11):
        block((i-5)*.052,-.799,.734,.019,.012,.02,ivory)
    for x in [-.25,.25]:
        block(x,-.37,.31,.033,.033,.62,wood)
    for i in range(12):
        block((i-5.5)*.055,-.095,.676,.055,.61,.018,ivory if i%3 else (0x90412e if k else glaze),.245)
    if k==1:
        vessel(-.475,-.21,0,[(.24,0),(.235,.325),(.26,.35),(.076,.5),(.074,.54)],ivory,24)
        vessel(-.475,-.21,0,[(.245,.24),(.244,.29)],0x90412e,24)
    else:
        vessel(-side*.49,-.29,0,[(.16,0),(.18,.12),(.112,.25),(.09,.26),(.075,.21)],brick)
        vessel(-side*.49,-.29,0,[(.078,.218),(.001,.218)],shade)
    for i in range(3):
        vessel(.36+ i*.12,.43,[.94,1.14,.83][k],[(.038,0),(.057,.062),(.03,.11),(.035,.128)],glaze if i==1 else brick)
    if k==2:
        vessel(-.29,.43,.8,[(.26,0),(.26,.11),(.235,.18),(.18,.245),(.09,.293),(.001,.32)],wall,20)
    obj=bake('Courtyard'+str(k))
    obj.location.x=k*2
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('.city-data/Orda.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/orda-courts.glb'),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)

"""Procedural speedway bike for Tornado Racing Moto.
Each sellable part is its own named object (German names) so the website can
target it later. Coordinates: X = forward, Y = left, Z = up, metres.
"""
import bpy, bmesh, math, os, sys
from math import sin, cos, pi, radians, atan2, acos
from mathutils import Vector, Matrix

OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
I4 = Matrix.Identity(4)
Y = Vector((0, 1, 0))

# ---------------------------------------------------------------- materials
def mat(name, color, metallic=0.0, rough=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    m.diffuse_color = (*color, 1)
    return m

FRAME   = mat("Rahmen_Lack",   (0.55, 0.015, 0.02), 0.2, 0.28, coat=0.6)
CHROME  = mat("Chrom",         (0.92, 0.92, 0.92), 1.0, 0.08)
ALU     = mat("Alu",           (0.78, 0.78, 0.80), 1.0, 0.32)
CAST    = mat("Alu_Guss",      (0.62, 0.62, 0.64), 1.0, 0.55)
RUBBER  = mat("Gummi",         (0.018, 0.018, 0.018), 0.0, 0.85)
BLACK   = mat("Schwarz",       (0.03, 0.03, 0.03), 0.0, 0.45)
WHITE   = mat("Weiss",         (0.85, 0.85, 0.84), 0.0, 0.45, coat=0.1)
STEEL   = mat("Stahl_dunkel",  (0.20, 0.20, 0.21), 1.0, 0.4)
GOLD    = mat("Eloxal_Gold",   (0.80, 0.56, 0.18), 1.0, 0.3)
SEAT    = mat("Sitzbezug",     (0.04, 0.04, 0.045), 0.0, 0.7)
TITAN   = mat("Titan",         (0.52, 0.53, 0.58), 1.0, 0.25)
BRONZE  = mat("Bronze_Ampco",  (0.72, 0.47, 0.22), 1.0, 0.35)
COPPER  = mat("Kupfer",        (0.88, 0.45, 0.25), 1.0, 0.3)
NIKASIL = mat("Nikasil",       (0.80, 0.80, 0.82), 1.0, 0.12)
CERAMIC = mat("Keramik",       (0.95, 0.94, 0.90), 0.0, 0.2)
FRICT   = mat("Reibbelag",     (0.42, 0.24, 0.10), 0.0, 0.8)
CROWN   = mat("Kolbenboden_Beschichtung", (0.16, 0.16, 0.18), 0.4, 0.5)
VALVE   = mat("Ventilstahl_nitriert", (0.36, 0.34, 0.33), 1.0, 0.28)
SPRING  = mat("Federstahl",    (0.85, 0.86, 0.88), 1.0, 0.2)
POLISH  = mat("Stahl_poliert", (0.88, 0.88, 0.89), 1.0, 0.1)
RED     = mat("Lack_Rot",      (0.62, 0.02, 0.025), 0.0, 0.42, coat=0.15)
INK     = mat("Dekor_Schwarz", (0.02, 0.02, 0.02), 0.0, 0.6)
try:
    FONT = bpy.data.fonts.load("/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf")
except Exception:
    FONT = None
# modern speedway frames are bare / chrome-like, bodywork carries the colour
FRAME = mat("Rahmen_Silber", (0.70, 0.71, 0.73), 1.0, 0.22)

# ---------------------------------------------------------------- helpers
def align_z(d):
    return Vector((0, 0, 1)).rotation_difference(Vector(d).normalized()).to_matrix().to_4x4()

def basis(z_axis, x_hint):
    z = Vector(z_axis).normalized()
    x = Vector(x_hint); x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_4x4()

class Part:
    def __init__(s, name, label):
        s.name, s.label = name, label
        s.bm = bmesh.new(); s.mats = []
        s.lay = s.bm.faces.layers.int.new('done')

    def _begin(s):
        return None

    def _fresh(s):
        lay = s.bm.faces.layers.int.get('done') or s.bm.faces.layers.int.new('done')
        s.lay = lay
        return [f for f in s.bm.faces if f[lay] == 0]

    def _end(s, n0, m, smooth, flat_axes=None, flat_dot=0.999):
        if m not in s.mats: s.mats.append(m)
        idx = s.mats.index(m)
        fresh = s._fresh()
        for f in fresh:
            f[s.lay] = 1
            f.material_index = idx
            f.smooth = smooth
            if flat_axes:
                f.normal_update()
                if max(abs(f.normal.dot(a)) for a in flat_axes) > flat_dot:
                    f.smooth = False

    def cyl(s, p1, p2, r, m, seg=24, r2=None, smooth=True):
        p1, p2 = Vector(p1), Vector(p2); d = p2 - p1
        n0 = s._begin()
        M = Matrix.Translation((p1 + p2) / 2) @ align_z(d)
        bmesh.ops.create_cone(s.bm, cap_ends=True, cap_tris=False, segments=seg,
                              radius1=r, radius2=r if r2 is None else r2,
                              depth=d.length, matrix=M)
        s._end(n0, m, smooth, flat_axes=[d.normalized()], flat_dot=0.98)

    def box(s, center, size, m, rot=None, bevel=0.0, seg=3):
        R = rot if rot is not None else I4
        n0 = s._begin()
        M = Matrix.Translation(Vector(center)) @ R @ Matrix.Diagonal((*size, 1))
        res = bmesh.ops.create_cube(s.bm, size=1.0, matrix=M)
        if bevel > 0:
            vs = res['verts']
            es = list({e for v in vs for e in v.link_edges})
            bmesh.ops.bevel(s.bm, geom=vs + es, offset=bevel, segments=seg,
                            profile=0.5, affect='EDGES')
        axes = [R.col[i].xyz.normalized() for i in range(3)]
        s._end(n0, m, bevel > 0, flat_axes=axes)

    def ellipsoid(s, center, radii, m, rot=None, u=40, v=20):
        R = rot if rot is not None else I4
        n0 = s._begin()
        M = Matrix.Translation(Vector(center)) @ R @ Matrix.Diagonal((*radii, 1))
        bmesh.ops.create_uvsphere(s.bm, u_segments=u, v_segments=v, radius=1.0, matrix=M)
        s._end(n0, m, True)

    def torus(s, center, axis, R, r, m, nu=72, nv=16, axial=1.0):
        n0 = s._begin()
        M = Matrix.Translation(Vector(center)) @ align_z(axis)
        rings = []
        for i in range(nu):
            th = 2 * pi * i / nu; ring = []
            for j in range(nv):
                ph = 2 * pi * j / nv
                p = Vector(((R + r * cos(ph)) * cos(th), (R + r * cos(ph)) * sin(th), r * sin(ph) * axial))
                ring.append(s.bm.verts.new(M @ p))
            rings.append(ring)
        for i in range(nu):
            for j in range(nv):
                s.bm.faces.new((rings[i][j], rings[(i + 1) % nu][j],
                                rings[(i + 1) % nu][(j + 1) % nv], rings[i][(j + 1) % nv]))
        s._end(n0, m, True)

    def tube(s, points, r, m, smooth_curve=True, res=14, bres=4):
        cd = bpy.data.curves.new('tmp', 'CURVE'); cd.dimensions = '3D'
        cd.bevel_depth = r; cd.bevel_resolution = bres; cd.use_fill_caps = True
        cd.resolution_u = res
        if smooth_curve:
            sp = cd.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
            for bp, p in zip(sp.bezier_points, points):
                bp.co = p; bp.handle_left_type = 'AUTO'; bp.handle_right_type = 'AUTO'
        else:
            sp = cd.splines.new('POLY'); sp.points.add(len(points) - 1)
            for pt, p in zip(sp.points, points):
                pt.co = (*p, 1.0)
        ob = bpy.data.objects.new('tmp', cd); col.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        n0 = s._begin(); s.bm.from_mesh(me); s._end(n0, m, True)
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cd); bpy.data.meshes.remove(me)

    def arc_shell(s, c, r, width, thick, a0, a1, m, n=56):
        """Curved strip (mudguard) around axis Y through c, angles in XZ from +X."""
        c = Vector(c); n0 = s._begin(); rings = []
        for i in range(n + 1):
            a = radians(a0 + (a1 - a0) * i / n)
            rd = Vector((cos(a), 0, sin(a)))
            ring = [s.bm.verts.new(c + rd * rr + Y * yy) for rr, yy in
                    ((r + thick, -width / 2), (r + thick, width / 2), (r, width / 2), (r, -width / 2))]
            rings.append(ring)
        for i in range(n):
            for k in range(4):
                s.bm.faces.new((rings[i][k], rings[i][(k + 1) % 4],
                                rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
        s.bm.faces.new(rings[0][::-1]); s.bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(s.bm, faces=s._fresh())
        s._end(n0, m, True, flat_axes=[Y], flat_dot=0.99)

    def lathe(s, c, axis, prof, m, seg=48):
        """Revolve closed (r, z) profile around axis through c."""
        ax = Vector(axis).normalized()
        M = Matrix.Translation(Vector(c)) @ align_z(ax)
        n0 = s._begin(); rings = []
        for i in range(seg):
            th = 2 * pi * i / seg
            rings.append([s.bm.verts.new(M @ Vector((max(r, 1e-4) * cos(th), max(r, 1e-4) * sin(th), z)))
                          for r, z in prof])
        n = len(prof)
        for i in range(seg):
            a, b = rings[i], rings[(i + 1) % seg]
            for j in range(n):
                s.bm.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
        bmesh.ops.recalc_face_normals(s.bm, faces=s._fresh())
        s._end(n0, m, True, flat_axes=[ax], flat_dot=0.995)

    def ring(s, c, axis, r_in, r_out, length, m, seg=48):
        h = length / 2
        s.lathe(c, axis, [(r_in, -h), (r_out, -h), (r_out, h), (r_in, h)], m, seg)

    def prism_y(s, pts, y0, y1, m):
        """Extrude closed convex (x, z) outline between y0 and y1."""
        n0 = s._begin()
        a = [s.bm.verts.new((x, y0, z)) for x, z in pts]
        b = [s.bm.verts.new((x, y1, z)) for x, z in pts]
        n = len(pts)
        for i in range(n):
            s.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        s.bm.faces.new(a); s.bm.faces.new(b[::-1])
        bmesh.ops.recalc_face_normals(s.bm, faces=s._fresh())
        s._end(n0, m, True, flat_axes=[Y], flat_dot=0.99)

    def bar(s, p1, p2, w, h, m, up=(0, 0, 1), bevel=0.0015):
        p1, p2 = Vector(p1), Vector(p2); d = p2 - p1
        s.box((p1 + p2) / 2, (h, w, d.length), m, rot=basis(d, up), bevel=bevel, seg=1)

    def helix(s, p0, p1, R, wire, turns, m, n=None):
        p0, p1 = Vector(p0), Vector(p1); ax = (p1 - p0).normalized()
        B = basis(ax, Vector((1, 0, 0)) if abs(ax.x) < 0.9 else Vector((0, 1, 0)))
        n = n or int(turns * 24)
        pts = [p0.lerp(p1, i / n) + (B.col[0].xyz * cos(2 * pi * turns * i / n) +
                                      B.col[1].xyz * sin(2 * pi * turns * i / n)) * R for i in range(n + 1)]
        s.tube(pts, wire, m, smooth_curve=False, bres=2)

    def panel(s, pts, y0, y1, m, bevel=0.02, seg=3):
        """Side-view outline (x, z) extruded across Y with rounded edges."""
        n0 = s._begin()
        a = [s.bm.verts.new((x, y0, z)) for x, z in pts]
        b = [s.bm.verts.new((x, y1, z)) for x, z in pts]
        n = len(pts)
        for i in range(n):
            s.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        s.bm.faces.new(a); s.bm.faces.new(b[::-1])
        nf = s._fresh()
        bmesh.ops.recalc_face_normals(s.bm, faces=nf)
        if bevel > 0:
            es = list({e for f in nf for e in f.edges}); vs = list({v for f in nf for v in f.verts})
            bmesh.ops.bevel(s.bm, geom=vs + es, offset=bevel, segments=seg, profile=0.5,
                            affect='EDGES', clamp_overlap=True)
        s._end(n0, m, True, flat_axes=[Y], flat_dot=0.995)

    def text(s, body, origin, xdir, updir, size, m, depth=0.0012):
        cd = bpy.data.curves.new('txt', 'FONT'); cd.body = body; cd.size = size
        cd.extrude = depth; cd.align_x = 'CENTER'; cd.align_y = 'CENTER'
        if FONT: cd.font = FONT
        ob = bpy.data.objects.new('txt', cd); col.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        x = Vector(xdir).normalized(); u = Vector(updir).normalized(); nz = x.cross(u).normalized()
        u = nz.cross(x)
        M = Matrix.Translation(Vector(origin)) @ Matrix((x, u, nz)).transposed().to_4x4()
        me.transform(M)
        n0 = s._begin(); s.bm.from_mesh(me); s._end(n0, m, False)
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cd); bpy.data.meshes.remove(me)

    def build(s):
        lay = s.bm.faces.layers.int.get('done')
        if lay is not None: s.bm.faces.layers.int.remove(lay)
        me = bpy.data.meshes.new(s.name); s.bm.to_mesh(me); s.bm.free()
        for m in s.mats: me.materials.append(m)
        ctr = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
        me.transform(Matrix.Translation(-ctr))
        ob = bpy.data.objects.new(s.name, me); ob.location = ctr
        ob["label"] = s.label
        ob["group"] = s.group
        col.objects.link(ob)
        return ob

PARTS = {}
def part(key, label, group="fahrwerk"):
    PARTS[key] = Part(key, label); PARTS[key].group = group; return PARTS[key]

# ---------------------------------------------------------------- geometry refs
RA = Vector((0, 0, 0.33))                     # rear axle
rake = radians(24)
a_up = Vector((-sin(rake), 0, cos(rake)))      # steering axis, upward
n_fw = Vector((cos(rake), 0, sin(rake)))       # perpendicular, forward
H0 = Vector((1.20, 0, 0.80)); H1 = H0 + a_up * 0.17
leg_off = n_fw * 0.045
FRONT_Z = 0.362
LINK = Vector((0.075, 0, -0.045))
d_leg = (H0.z + leg_off.z - (FRONT_Z - LINK.z)) / cos(rake)
LB = H0 + leg_off - a_up * d_leg              # fork leg bottom (link pivot)
LT = H1 + leg_off + a_up * 0.05               # fork leg top
FA = LB + LINK                                # front axle
S = Vector((0.36, 0, 0.76))                   # top-tube rear node
ROT_RAKE = Matrix.Rotation(-rake, 4, 'Y')

# ---------------------------------------------------------------- wheels + tyres
def knobby(p, c, tire_R, tire_r, n):
    c = Vector(c)
    for k in range(n):
        th = 2 * pi * k / n
        rd = Vector((cos(th), 0, sin(th))); tg = Vector((-sin(th), 0, cos(th)))
        phis = [0.0] if k % 2 == 0 else [-0.72, 0.72]
        for ph in phis:
            nrm = (rd * cos(ph) + Y * sin(ph)).normalized()
            pos = c + rd * (tire_R + tire_r * cos(ph)) + Y * (tire_r * sin(ph)) + nrm * 0.003
            p.box(pos, (0.024, 0.024, 0.014), RUBBER, rot=basis(nrm, tg), bevel=0.002, seg=1)

def wheel(rim, tyre, c, rim_r, tire_R, tire_r, hub_w, knobs):
    c = Vector(c)
    tyre.torus(c, Y, tire_R, tire_r, RUBBER, nu=110, nv=20, axial=1.05)
    knobby(tyre, c, tire_R, tire_r, knobs)
    rim.torus(c, Y, rim_r, 0.013, ALU, nu=96, nv=12, axial=1.4)
    rim.cyl(c - Y * hub_w / 2, c + Y * hub_w / 2, 0.038, ALU, seg=32)
    for sgn in (-1, 1):
        fc = c + Y * sgn * (hub_w / 2 - 0.012)
        rim.cyl(fc - Y * 0.004, fc + Y * 0.004, 0.056, ALU, seg=32)
    rim.cyl(c - Y * (hub_w / 2 + 0.04), c + Y * (hub_w / 2 + 0.04), 0.011, CHROME, seg=16)
    ns = 36
    for i in range(ns):
        sgn = 1 if i % 2 else -1
        a = 2 * pi * i / ns
        b = a + (0.38 if (i // 2) % 2 else -0.38)
        hp = c + Y * sgn * (hub_w / 2 - 0.012) + Vector((cos(a), 0, sin(a))) * 0.05
        rp = c + Y * sgn * 0.006 + Vector((cos(b), 0, sin(b))) * (rim_r - 0.01)
        rim.cyl(hp, rp, 0.0019, CHROME, seg=6)

# rear: 19" rim, front: 23" rim
wheel(part("hinterrad", "Hinterrad (Felge & Nabe)"), part("reifen_hinten", "Hinterreifen"),
      RA, 0.2415, 0.287, 0.043, 0.13, 64)
wheel(part("vorderrad", "Vorderrad (Felge & Nabe)"), part("reifen_vorne", "Vorderreifen"),
      FA, 0.292, 0.327, 0.035, 0.11, 72)

# ---------------------------------------------------------------- sprockets & chains
def sprocket(p, c, r, teeth, thick, m):
    c = Vector(c)
    p.cyl(c - Y * thick / 2, c + Y * thick / 2, r - 0.005, m, seg=64)
    p.cyl(c - Y * thick, c + Y * thick, r * 0.32, m, seg=32)
    for k in range(teeth):
        th = 2 * pi * k / teeth
        rd = Vector((cos(th), 0, sin(th))); tg = Vector((-sin(th), 0, cos(th)))
        p.box(c + rd * (r - 0.001), (0.0055, thick, 0.009), m, rot=basis(rd, tg))
    # lightening holes as darker bosses
    if r > 0.08:
        for k in range(6):
            th = 2 * pi * k / 6
            hc = c + Vector((cos(th), 0, sin(th))) * r * 0.6
            p.cyl(hc - Y * (thick / 2 + 0.0005), hc + Y * (thick / 2 + 0.0005), r * 0.16, STEEL, seg=20)

def chain(p, c1, r1, c2, r2, y, m, pitch=0.0127, wide=0.013, narrow=0.009, h=0.0075, pin=0.0022):
    A = Vector((c1[0], c1[1])); B = Vector((c2[0], c2[1]))
    dv = B - A; dist = dv.length; phi = atan2(dv.y, dv.x)
    beta = acos((r1 - r2) / dist)
    pts = []
    def arc(cc, rr, t0, t1, n):
        for i in range(n):
            t = t0 + (t1 - t0) * i / n
            pts.append(cc + Vector((cos(t), sin(t))) * rr)
    arc(A, r1, phi + beta, phi - beta + 2 * pi, 200)
    pa = A + Vector((cos(phi - beta), sin(phi - beta))) * r1
    pb = B + Vector((cos(phi - beta), sin(phi - beta))) * r2
    for i in range(100): pts.append(pa.lerp(pb, i / 100))
    arc(B, r2, phi - beta, phi + beta, 120)
    pa = B + Vector((cos(phi + beta), sin(phi + beta))) * r2
    pb = A + Vector((cos(phi + beta), sin(phi + beta))) * r1
    for i in range(100): pts.append(pa.lerp(pb, i / 100))
    pts.append(pts[0])
    cum = [0.0]
    for i in range(1, len(pts)): cum.append(cum[-1] + (pts[i] - pts[i - 1]).length)
    L = cum[-1]; n = round(L / pitch); step = L / n
    j = 0
    for k in range(n):
        s_ = k * step
        while cum[j + 1] < s_: j += 1
        t = (s_ - cum[j]) / (cum[j + 1] - cum[j])
        q = pts[j].lerp(pts[j + 1], t)
        tg = (pts[j + 1] - pts[j]).normalized()
        pos = Vector((q.x, y, q.y)); tg3 = Vector((tg.x, 0, tg.y))
        nrm = tg3.cross(Y)
        w = wide if k % 2 else narrow
        p.box(pos, (step * 0.98, w, h), m, rot=basis(nrm, tg3), bevel=h * 0.2, seg=1)
        p.cyl(pos - Y * wide * 0.58, pos + Y * wide * 0.58, pin, CHROME, seg=8)

ENG = Vector((0.74, 0, 0.33))          # crank centre
CX = ENG.x                             # cylinder axis x
CLU = Vector((0.50, 0, 0.36))          # countershaft / clutch centre
Y_PRIM, Y_REAR = 0.14, 0.105
Y_TC = 0.062                           # timing chain plane (left side)
STROKE_R, ROD_L, CRANK_DEG = 0.039, 0.13, 35
CP = ENG + Vector((STROKE_R * sin(radians(CRANK_DEG)), 0, STROKE_R * cos(radians(CRANK_DEG))))
PIN = Vector((CX, 0, CP.z + math.sqrt(ROD_L ** 2 - (CP.x - CX) ** 2)))
DECK = ENG.z + STROKE_R + ROD_L + 0.026 + 0.002   # top of cylinder
CAM = Vector((CX, 0, 0.660))

# ================================================================ DRIVETRAIN (chassis side)
prim = part("primaerkette", "Primärkette", "antrieb")
sprocket(prim, (ENG.x, Y_PRIM, ENG.z), 0.034, 15, 0.007, STEEL)
prim.cyl((ENG.x, 0.06, ENG.z), (ENG.x, Y_PRIM + 0.01, ENG.z), 0.014, STEEL)
chain(prim, (ENG.x, ENG.z), 0.034, (CLU.x, CLU.z), 0.074, Y_PRIM, STEEL)

ritzel = part("ritzel", "Ritzel", "antrieb")
sprocket(ritzel, (CLU.x, Y_REAR, CLU.z), 0.040, 16, 0.007, GOLD)
kr = part("kettenrad", "Kettenrad", "antrieb")
sprocket(kr, (RA.x, Y_REAR, RA.z), 0.115, 58, 0.006, GOLD)
kette = part("kette", "Antriebskette", "antrieb")
chain(kette, (CLU.x, CLU.z), 0.040, (RA.x, RA.z), 0.115, Y_REAR, STEEL)

# ---------------------------------------------------------------- clutch (basket open, plates inside)
k = part("kupplung", "Kupplung (Korb & Druckplatte)", "anbau")
k.cyl((CLU.x, 0.08, CLU.z), (CLU.x, 0.215, CLU.z), 0.016, STEEL)
sprocket(k, (CLU.x, Y_PRIM, CLU.z), 0.074, 32, 0.007, STEEL)
k.cyl((CLU.x, 0.147, CLU.z), (CLU.x, 0.151, CLU.z), 0.086, ALU, seg=64)
k.ring((CLU.x, 0.171, CLU.z), Y, 0.0825, 0.0865, 0.040, ALU, seg=64)
for i in range(24):  # basket fingers
    th = 2 * pi * i / 24
    rd = Vector((cos(th), 0, sin(th)))
    k.box(Vector((CLU.x, 0.171, CLU.z)) + rd * 0.087, (0.006, 0.036, 0.003), STEEL,
          rot=basis(rd, Vector((-sin(th), 0, cos(th)))))
k.cyl((CLU.x, 0.192, CLU.z), (CLU.x, 0.199, CLU.z), 0.064, CAST, seg=48)
for i in range(6):
    th = 2 * pi * i / 6 + 0.3
    bc = Vector((CLU.x, 0, CLU.z)) + Vector((cos(th), 0, sin(th))) * 0.042
    k.cyl((bc.x, 0.197, bc.z), (bc.x, 0.213, bc.z), 0.0085, CHROME, seg=12)
k.cyl((CLU.x, 0.199, CLU.z), (CLU.x, 0.211, CLU.z), 0.02, CHROME, seg=24)

ks = part("kupplungsscheiben", "Kupplungsscheiben", "innen")
for i in range(11):
    yy = 0.155 + i * 0.0033
    if i % 2 == 0:
        ks.ring((CLU.x, yy, CLU.z), Y, 0.035, 0.080, 0.0022, FRICT, seg=64)
    else:
        ks.ring((CLU.x, yy, CLU.z), Y, 0.030, 0.074, 0.0012, POLISH, seg=64)

# ================================================================ ENGINE HOUSING (ghosted in viewer)
kg = part("kurbelgehaeuse", "Kurbelgehäuse", "gehaeuse")
kg.box(ENG, (0.30, 0.13, 0.22), CAST, bevel=0.04, seg=4)
kg.cyl((ENG.x, 0.065, ENG.z), (ENG.x, 0.082, ENG.z), 0.095, CAST, seg=48)   # primary-side cover
kg.cyl((ENG.x, 0.082, ENG.z), (ENG.x, 0.086, ENG.z), 0.075, ALU, seg=48)
for i in range(8):
    th = 2 * pi * i / 8
    sc = ENG + Vector((cos(th), 0, sin(th))) * 0.086
    kg.cyl((sc.x, 0.082, sc.z), (sc.x, 0.088, sc.z), 0.005, CHROME, seg=8)
kg.box((0.60, -0.07, 0.40), (0.07, 0.03, 0.06), CAST, bevel=0.01)              # oil pump boss
kg.box((CX, Y_TC + 0.004, 0.43), (0.10, 0.02, 0.04), CAST, bevel=0.006)          # chain tunnel base

zd = part("zuendungsdeckel", "Zündungsdeckel", "gehaeuse")
zd.lathe((ENG.x, -0.065, ENG.z), -Y, [(0.0, 0.0), (0.078, 0.0), (0.078, 0.016), (0.07, 0.024),
                                       (0.03, 0.028), (0.0, 0.028)], CAST, seg=64)
for i in range(6):
    th = 2 * pi * i / 6 + 0.25
    sc = ENG + Vector((cos(th), 0, sin(th))) * 0.07
    zd.cyl((sc.x, -0.077, sc.z), (sc.x, -0.085, sc.z), 0.0045, CHROME, seg=8)
zd.cyl((ENG.x, -0.091, ENG.z), (ENG.x, -0.095, ENG.z), 0.022, ALU, seg=32)

od = part("oeldeckel", "Öldeckel", "gehaeuse")
od.cyl((0.63, -0.03, 0.438), (0.63, -0.03, 0.452), 0.019, ALU, seg=32)
od.box((0.63, -0.03, 0.458), (0.032, 0.008, 0.012), ALU, bevel=0.003, seg=2)

zy = part("zylinder", "Zylinder (Nikasil)", "gehaeuse")
zy.ring((CX, 0, (0.4415 + DECK) / 2), Vector((0, 0, 1)), 0.045, 0.054, DECK - 0.4415, ALU, seg=64)
zy.ring((CX, 0, 0.4455), Vector((0, 0, 1)), 0.045, 0.07, 0.008, ALU, seg=64)
nf = 6
for i in range(nf):
    z = 0.456 + i * (DECK - 0.462) / (nf - 1)
    zy.ring((CX, 0, z), Vector((0, 0, 1)), 0.053, 0.090, 0.0045, ALU, seg=64)
zy.box((CX, Y_TC + 0.006, (0.4415 + DECK) / 2), (0.09, 0.024, DECK - 0.4415), ALU, bevel=0.008)
zy.ring((CX, 0, (0.4415 + DECK) / 2), Vector((0, 0, 1)), 0.0447, 0.0451, DECK - 0.4425, NIKASIL, seg=64)

zk = part("zylinderkopf", "Zylinderkopf", "gehaeuse")
zk.box((CX, 0, (DECK + 0.632) / 2), (0.15, 0.145, 0.632 - DECK), ALU, bevel=0.012)
for i in range(5):
    z = DECK + 0.016 + i * 0.019
    zk.box((CX, 0, z), (0.20, 0.185, 0.0048), ALU, bevel=0.0015, seg=1)
zk.box((CX, Y_TC + 0.008, (DECK + 0.632) / 2), (0.095, 0.028, 0.632 - DECK), ALU, bevel=0.008)
zk.cyl((CX - 0.075, 0, 0.585), (CX - 0.098, 0, 0.592), 0.027, ALU, seg=32)     # inlet port
zk.cyl((CX + 0.072, 0, 0.585), (CX + 0.092, 0, 0.583), 0.027, ALU, seg=32)     # exhaust port
zk.cyl((CX, -0.07, 0.585), (CX, -0.082, 0.592), 0.014, ALU, seg=24)            # plug boss

vd = part("ventildeckel", "Ventildeckel", "gehaeuse")
vd.box((CX, 0, 0.668), (0.16, 0.135, 0.074), CAST, bevel=0.016, seg=4)
vd.cyl((CX, 0.055, CAM.z), (CX, 0.082, CAM.z), 0.047, CAST, seg=48)
for i in range(4):
    vd.box((CX - 0.045 + i * 0.03, 0, 0.709), (0.005, 0.11, 0.012), CAST, bevel=0.0015, seg=1)
for sx in (-0.065, 0.065):
    for sy in (-0.055, 0.055):
        vd.cyl((CX + sx, sy, 0.700), (CX + sx, sy, 0.708), 0.0055, CHROME, seg=10)

# ================================================================ BOTTOM END (internals)
kw = part("kurbelwangen", "Kurbelwangen (Kurbelwelle)", "innen")
for sgn in (-1, 1):
    kw.lathe(ENG + Y * sgn * 0.024, Y, [(0.0, -0.01), (0.071, -0.01), (0.073, -0.007), (0.073, 0.007),
                                          (0.071, 0.01), (0.0, 0.01)], POLISH, seg=72)
    # counterweight relief opposite crank pin
    cw = ENG - (CP - ENG).normalized() * 0.045 + Y * sgn * (0.024 + 0.0105)
    kw.cyl(cw - Y * 0.001, cw + Y * 0.001, 0.016, STEEL, seg=32)
kw.cyl(ENG - Y * 0.092, ENG + Y * 0.065, 0.0135, POLISH, seg=32)

hz = part("hubzapfen", "Hubzapfen", "innen")
hz.cyl(CP - Y * 0.036, CP + Y * 0.036, 0.0158, POLISH, seg=32)

la = part("lager", "Lager (Pleuel- & Hauptlager)", "innen")
la.ring(CP, Y, 0.0158, 0.0195, 0.017, mat("Silber", (0.94, 0.94, 0.95), 1.0, 0.15), seg=48)
for sgn in (-1, 1):
    c = ENG + Y * sgn * 0.046
    la.ring(c, Y, 0.0135, 0.019, 0.012, POLISH, seg=48)
    la.ring(c, Y, 0.024, 0.031, 0.013, POLISH, seg=48)
    for i in range(10):   # balls
        th = 2 * pi * i / 10
        la.ellipsoid(c + Vector((cos(th), 0, sin(th))) * 0.0215, (0.0042,) * 3, STEEL, u=12, v=8)

pl = part("pleuel", "Pleuel (H-Schaft)", "innen")
ru = (PIN - CP).normalized()
pl.ring(CP, Y, 0.0196, 0.031, 0.018, POLISH, seg=48)
pl.ring(PIN, Y, 0.0101, 0.0165, 0.017, POLISH, seg=40)
a0 = CP + ru * 0.027; a1 = PIN - ru * 0.014
B = basis(ru, Vector((1, 0, 0)))
side = B.col[0].xyz
for sgn in (-1, 1):   # H-beam flanges
    pl.bar(a0 + side * sgn * 0.0105, a1 + side * sgn * 0.0075, 0.017, 0.004, POLISH, up=side)
pl.bar(a0, a1, 0.004, 0.018, POLISH, up=side)   # web
for sgn in (-1, 1):   # big-end bolts
    bp = CP + side * sgn * 0.026 + ru * 0.004
    pl.cyl(bp - ru * 0.03, bp + ru * 0.012, 0.0042, STEEL, seg=12)

ko = part("kolben", "Kolben (CP / Wössner)", "innen")
ko.lathe(PIN, Vector((0, 0, 1)), [(0.0, -0.007), (0.040, -0.007), (0.040, -0.040), (0.0448, -0.040),
                                    (0.0448, 0.024), (0.044, 0.026), (0.0, 0.026)], ALU, seg=64)
ko.lathe(PIN, Vector((0, 0, 1)), [(0.0, 0.0255), (0.0438, 0.0255), (0.0425, 0.0275), (0.03, 0.0305),
                                    (0.0, 0.0318)], CROWN, seg=64)
for zz in (0.0195, 0.0155, 0.011):
    ko.ring(PIN + Vector((0, 0, zz)), Vector((0, 0, 1)), 0.0438, 0.0451, 0.0014, STEEL, seg=64)
for sgn in (-1, 1):   # pin bosses
    ko.cyl(PIN + Y * sgn * 0.024, PIN + Y * sgn * 0.040, 0.016, ALU, seg=32)

kb = part("kolbenbolzen", "Kolbenbolzen (Titan)", "innen")
kb.ring(PIN, Y, 0.0055, 0.0099, 0.074, TITAN, seg=40)
for sgn in (-1, 1):
    kb.torus(PIN + Y * sgn * 0.0385, Y, 0.0098, 0.001, STEEL, nu=32, nv=6)

zdi = part("zylinderdichtung", "Zylinderdichtung", "innen")
zdi.ring((CX, 0, 0.4407), Vector((0, 0, 1)), 0.0462, 0.071, 0.0016, COPPER, seg=64)

# ================================================================ TOP END (internals)
VA = radians(12)                        # valve inclination
VL = 0.098                              # valve length
valves = []                             # (key, base point, axis, head radius)
for sgn in (-1, 1):
    valves.append(("ein", Vector((CX - 0.018, sgn * 0.0185, DECK + 0.002)), Vector((-sin(VA), 0, cos(VA))), 0.0175))
    valves.append(("aus", Vector((CX + 0.020, sgn * 0.0165, DECK + 0.002)), Vector((sin(VA), 0, cos(VA))), 0.015))

ev = part("einlassventile", "Einlassventile", "innen")
av = part("auslassventile", "Auslassventile", "innen")
vf = part("ventilfedern", "Ventilfedern", "innen")
ft = part("federteller", "Federteller", "innen")
vk = part("ventilkeile", "Ventilkeile", "innen")
fu = part("federunterlegscheiben", "Federunterlegscheiben", "innen")
vfu = part("ventilfuehrungen", "Ventilführungen", "innen")
vsd = part("ventilschaftdichtungen", "Ventilschaftdichtungen", "innen")
vsr = part("ventilsitzringe", "Ventilsitzringe", "innen")
SEAL = mat("Dichtung_Gruen", (0.10, 0.35, 0.15), 0.0, 0.5)
tips = {}
for key, b, ax, R in valves:
    p = ev if key == "ein" else av
    p.lathe(b, ax, [(0.0, 0.0), (R, 0.0), (R, 0.0015), (R * 0.92, 0.0035), (0.0075, 0.010),
                    (0.0034, 0.020), (0.0025, 0.030), (0.0025, VL - 0.003), (0.0022, VL), (0.0, VL)], VALVE, seg=40)
    vsr.ring(b + ax * 0.0015, ax, R - 0.0035, R + 0.0025, 0.004, BRONZE, seg=40)
    vfu.ring(b + ax * 0.048, ax, 0.00255, 0.0055, 0.04, BRONZE, seg=24)
    vsd.lathe(b + ax * 0.068, ax, [(0.0026, 0.0), (0.0068, 0.0), (0.0068, 0.004), (0.004, 0.008),
                                    (0.0026, 0.008)], SEAL, seg=24)
    fu.ring(b + ax * 0.0675, ax, 0.0058, 0.0142, 0.0012, STEEL, seg=40)
    vf.helix(b + ax * 0.068, b + ax * 0.0885, 0.0118, 0.0017, 5.5, SPRING)
    vf.helix(b + ax * 0.068, b + ax * 0.0880, 0.0085, 0.0012, 6.5, SPRING)
    ft.lathe(b + ax * 0.0885, ax, [(0.0045, 0.0), (0.0138, 0.0), (0.0138, 0.0018), (0.0095, 0.0045),
                                    (0.0045, 0.0045)], TITAN, seg=40)
    vk.lathe(b + ax * 0.0885, ax, [(0.0025, 0.0), (0.0040, 0.0), (0.0047, 0.0058), (0.0025, 0.0058)], STEEL, seg=20)
    tips.setdefault(key, []).append(b + ax * VL)

# ---- camshaft (SOHC, chain driven from the left)
nw = part("nockenwelle", "Nockenwelle", "innen")
nw.cyl((CX, -0.046, CAM.z), (CX, Y_TC + 0.006, CAM.z), 0.0095, POLISH, seg=32)
for yy in (-0.034, 0.036):
    nw.cyl((CX, yy - 0.007, CAM.z), (CX, yy + 0.007, CAM.z), 0.0145, POLISH, seg=40)
def lobe(phi0):
    pts = []
    for i in range(72):
        ph = 2 * pi * i / 72
        r = 0.016 + 0.0085 * max(0.0, cos(ph - phi0)) ** 3
        pts.append((CX + r * cos(ph), CAM.z + r * sin(ph)))
    return pts
nw.prism_y(lobe(radians(-150)), 0.0045, 0.0165, POLISH)    # intake lobe
nw.prism_y(lobe(radians(40)), -0.0165, -0.0045, POLISH)    # exhaust lobe

# ---- timing chain + sprockets
sk = part("steuerkette", "Steuerkette (verstärkt)", "innen")
sprocket(sk, (CX, Y_TC, ENG.z), 0.0175, 16, 0.005, STEEL)
sprocket(sk, (CX, Y_TC, CAM.z), 0.035, 32, 0.005, STEEL)
chain(sk, (CX, ENG.z), 0.0175, (CX, CAM.z), 0.035, Y_TC, STEEL, pitch=0.008, wide=0.0085,
      narrow=0.006, h=0.005, pin=0.0014)
sk.bar((CX + 0.04, Y_TC, 0.42), (CX + 0.038, Y_TC, 0.62), 0.009, 0.006, BLACK)   # chain guide
sk.bar((CX - 0.04, Y_TC, 0.42), (CX - 0.036, Y_TC, 0.62), 0.009, 0.006, BLACK)

# ---- rockers (finger followers, valve train kit)
kh_ = part("ventiltrieb", "Ventiltrieb (Kipphebel)", "innen")
for key, xp, slip_y in (("ein", CX - 0.068, 0.0105), ("aus", CX + 0.068, -0.0105)):
    sgn_x = -1 if key == "ein" else 1
    kh_.cyl((xp, -0.032, 0.634), (xp, 0.032, 0.634), 0.0055, STEEL, seg=16)      # rocker shaft
    tp = tips[key]
    xc = sum(t.x for t in tp) / 2
    for t in tp:
        kh_.bar((xp, t.y, 0.634), (t.x, t.y, 0.633), 0.008, 0.008, POLISH)
        kh_.cyl((t.x, t.y, t.z + 0.0005), (t.x, t.y, t.z + 0.012), 0.0028, STEEL, seg=10)  # adjuster
        kh_.cyl((t.x, t.y, t.z + 0.009), (t.x, t.y, t.z + 0.013), 0.0045, STEEL, seg=6)
    kh_.bar((xc, tp[0].y, 0.633), (xc, tp[1].y, 0.633), 0.01, 0.009, POLISH, up=(1, 0, 0))
    kh_.bar((xc, 0.0, 0.634), (CX - sgn_x * 0.004, slip_y, 0.640), 0.011, 0.008, POLISH)
    kh_.box((CX - sgn_x * 0.004, slip_y, 0.6405), (0.013, 0.011, 0.0045), STEEL, bevel=0.001, seg=1)

zk_ = part("zuendkerze", "Zündkerze (NGK)", "innen")
pd = Vector((0, -0.8, 0.6)).normalized()
p0 = Vector((CX, -0.006, DECK + 0.004))
zk_.cyl(p0, p0 + pd * 0.02, 0.006, POLISH, seg=24)
zk_.cyl(p0 + pd * 0.02, p0 + pd * 0.033, 0.0095, POLISH, seg=6, smooth=False)
zk_.cyl(p0 + pd * 0.033, p0 + pd * 0.064, 0.0052, CERAMIC, seg=24)
zk_.cyl(p0 + pd * 0.064, p0 + pd * 0.071, 0.0028, POLISH, seg=16)
PLUG_END = p0 + pd * 0.071

# ================================================================ IGNITION (PVL)
zu = part("zuendung", "Zündung (PVL)", "anbau")
zu.cyl((ENG.x, -0.068, ENG.z), (ENG.x, -0.08, ENG.z), 0.038, STEEL, seg=48)       # rotor
for i in range(6):
    th = 2 * pi * i / 6
    zu.box(ENG + Vector((cos(th), 0, sin(th))) * 0.0395 - Y * 0.074, (0.012, 0.011, 0.004), BLACK,
           rot=basis(Vector((cos(th), 0, sin(th))), Vector((-sin(th), 0, cos(th)))))
zu.ring(ENG - Y * 0.074, Y, 0.043, 0.062, 0.012, BLACK, seg=48)                    # stator
for i in range(12):
    th = 2 * pi * i / 12
    zu.box(ENG + Vector((cos(th), 0, sin(th))) * 0.052 - Y * 0.074, (0.009, 0.016, 0.01), COPPER,
           rot=basis(Vector((cos(th), 0, sin(th))), Vector((-sin(th), 0, cos(th)))), bevel=0.002, seg=1)
zu.box((1.08, 0, 0.60), (0.045, 0.075, 0.085), BLACK, rot=Matrix.Rotation(radians(-20), 4, 'Y'), bevel=0.008)  # CDI box
zu.cyl((0.90, -0.02, 0.84), (0.97, -0.02, 0.855), 0.019, BLACK, seg=24)            # coil
zu.tube([(0.90, -0.02, 0.84), (0.86, -0.07, 0.78), (0.80, -0.11, 0.66), PLUG_END + pd * 0.03], 0.0035, BLACK)
zu.cyl(PLUG_END - pd * 0.004, PLUG_END + pd * 0.035, 0.0085, BLACK, seg=24)        # plug cap
zu.tube([ENG - Y * 0.08 + Vector((0.05, 0, 0.03)), (0.92, -0.06, 0.45), (1.03, -0.03, 0.55), (1.07, 0, 0.58)],
        0.003, BLACK)

# ================================================================ CARBURETTOR + AIR FILTER
IN0 = Vector((CX - 0.098, 0, 0.592)); CDIR = Vector((-cos(radians(14)), 0, sin(radians(14))))
va = part("vergaser", "Vergaser (BLIXT)", "anbau")
va.cyl(IN0, IN0 + CDIR * 0.012, 0.03, BLACK, seg=32)                                # rubber
va.cyl(IN0 + CDIR * 0.012, IN0 + CDIR * 0.095, 0.023, ALU, seg=32)
mid = IN0 + CDIR * 0.05
va.cyl(mid - Vector((0, 0, 0.055)), mid - Vector((0, 0, 0.02)), 0.021, ALU, seg=32)  # float bowl
va.cyl(mid + Vector((0, 0, 0.015)), mid + Vector((0, 0, 0.05)), 0.019, ALU, seg=28)  # slide body
va.cyl(mid + Vector((0, 0, 0.05)), mid + Vector((0, 0, 0.058)), 0.014, CHROME, seg=20)
va.tube([mid + Vector((0, 0, 0.058)), mid + Vector((0.02, 0, 0.13)), (0.84, 0.03, 0.95), (1.05, 0.15, 1.05)], 0.003, BLACK)
va.cyl(mid + Vector((0, -0.022, 0)), mid + Vector((0, -0.042, 0)), 0.007, CHROME, seg=12)
lf_s = IN0 + CDIR * 0.095
lf = part("luftfilter", "Luftfilter", "anbau")
lf.cyl(lf_s, lf_s + CDIR * 0.01, 0.04, CHROME, seg=32)
lf.cyl(lf_s + CDIR * 0.01, lf_s + CDIR * 0.095, 0.046, BLACK, seg=40, r2=0.058)
for i in range(7):
    t = i / 6
    pc = lf_s + CDIR * (0.013 + t * 0.078)
    lf.cyl(pc, pc + CDIR * 0.004, 0.048 + t * 0.012, STEEL, seg=40)
lf.cyl(lf_s + CDIR * 0.095, lf_s + CDIR * 0.1, 0.059, CHROME, seg=40)

# ================================================================ EXHAUST
EX0 = Vector((CX + 0.092, 0, 0.583))
HJ = Vector((0.62, 0.168, 0.172))       # header / silencer joint
akr = part("auspuffkruemmer", "Auspuffkrümmer", "anbau")
akr.tube([EX0, (0.92, 0.025, 0.578), (1.00, 0.10, 0.52), (1.035, 0.15, 0.38), (0.97, 0.168, 0.235),
          (0.82, 0.168, 0.178), HJ], 0.022, CHROME, res=24, bres=5)
akr.cyl(EX0 - Vector((0.004, 0, 0)), EX0 + Vector((0.012, 0, 0)), 0.03, CHROME, seg=32)   # flange
au = part("auspuff", "Schalldämpfer / Endrohr", "anbau")
S0 = Vector((0.36, 0.172, 0.178)); S1 = Vector((-0.16, 0.172, 0.215))
au.tube([HJ, (0.48, 0.17, 0.172), S0], 0.022, CHROME, res=16, bres=5)
au.torus(HJ, Vector((-1, 0, 0)), 0.023, 0.004, STEEL, nu=32, nv=8)
au.cyl(S0, S1, 0.044, BLACK, seg=40)
au.cyl(S0 - (S1 - S0).normalized() * 0.03, S0, 0.044, CHROME, seg=40, r2=0.044)
au.cyl(S1, S1 + (S1 - S0).normalized() * 0.012, 0.04, CHROME, seg=40)
au.cyl(S1, S1 + (S1 - S0).normalized() * 0.06, 0.015, CHROME, seg=20)
for t in (0.2, 0.8):
    au.torus(S0.lerp(S1, t), (S1 - S0).normalized(), 0.045, 0.0035, CHROME, nu=40, nv=8)
au.text("TORNADO", S0.lerp(S1, 0.5) + Vector((0, 0.0445, 0)), (-1, 0, -0.07), (0, 0, 1), 0.03, WHITE)
au.bar((0.10, 0.12, 0.33), S0.lerp(S1, 0.55) + Vector((0, -0.03, 0.03)), 0.012, 0.006, STEEL)   # bracket

# ---------------------------------------------------------------- frame
ra = part("rahmen", "Rahmen", "fahrwerk")
ra.cyl(H0 - a_up * 0.03, H1 + a_up * 0.025, 0.026, FRAME, seg=32)       # steering head
ra.tube([H1 - a_up * 0.02, (0.80, 0, 0.865), S], 0.015, FRAME)            # top tube
for sgn in (-1, 1):
    ra.tube([H0 + a_up * 0.02, (1.14, sgn * 0.045, 0.66), (1.02, sgn * 0.065, 0.34),
             (0.93, sgn * 0.065, 0.20), (0.56, sgn * 0.065, 0.20), (0.46, sgn * 0.065, 0.30),
             (0.41, sgn * 0.05, 0.55), (0.37, sgn * 0.02, 0.745), S], 0.0135, FRAME, res=20)
    ra.tube([(0.47, sgn * 0.065, 0.31), (0.25, sgn * 0.08, 0.322), (0.0, sgn * 0.085, 0.33)], 0.012, FRAME, smooth_curve=False)
    ra.tube([(0.40, sgn * 0.05, 0.66), (0.20, sgn * 0.07, 0.50), (0.0, sgn * 0.085, 0.33)], 0.011, FRAME, smooth_curve=False)
    ra.tube([(0.37, sgn * 0.025, 0.755), (0.20, sgn * 0.05, 0.75), (0.02, sgn * 0.05, 0.745)], 0.009, FRAME, smooth_curve=False)
    ra.box((0.0, sgn * 0.085, 0.33), (0.075, 0.008, 0.045), FRAME, bevel=0.008)   # rear dropouts
    ra.box((0.95, sgn * 0.066, 0.27), (0.10, 0.006, 0.06), STEEL, bevel=0.01)     # engine plates
    ra.box((0.54, sgn * 0.066, 0.27), (0.09, 0.006, 0.07), STEEL, bevel=0.01)
ra.box((CX, 0, 0.787), (0.05, 0.012, 0.16), STEEL, bevel=0.008)                   # head steady
ra.cyl((0.02, -0.05, 0.745), (0.02, 0.05, 0.745), 0.009, FRAME)                   # seat rail cross
ra.cyl((0.2, -0.07, 0.50), (0.2, 0.07, 0.50), 0.009, FRAME)

# ---------------------------------------------------------------- fork (leading link)
ga = part("gabel", "Vorderradgabel (Leading Link)")
for sgn in (-1, 1):
    off = Y * sgn * 0.08
    ga.cyl(LB + off, LT + off, 0.017, CHROME, seg=24)
    ga.cyl(LB + off - a_up * 0.01, LB + off + a_up * 0.06, 0.02, FRAME, seg=24)
    ga.cyl(LB + off + Y * sgn * 0.0, FA + off, 0.011, FRAME, seg=16)              # link arm
    # spring unit from link end up to leg
    s0 = FA + off + Vector((-0.01, 0, 0.012)); s1 = LB + off + a_up * 0.17 + n_fw * 0.025
    ga.cyl(s0, s1, 0.008, CHROME, seg=12)
    ax = (s1 - s0).normalized(); M = basis(ax, Vector((1, 0, 0)))
    pts = []
    for i in range(120):
        t = i / 119; th = t * 2 * pi * 9
        pts.append(s0.lerp(s1, 0.15 + 0.7 * t) + (M.col[0].xyz * cos(th) + M.col[1].xyz * sin(th)) * 0.016)
    ga.tube(pts, 0.0032, BLACK, smooth_curve=False, bres=2)
ga.box(H0 + leg_off * 0.5 - a_up * 0.01, (0.075, 0.20, 0.022), CHROME, rot=ROT_RAKE, bevel=0.008)
ga.box(H1 + leg_off * 0.5 + a_up * 0.03, (0.075, 0.20, 0.02), CHROME, rot=ROT_RAKE, bevel=0.008)

# ---------------------------------------------------------------- handlebar
le = part("lenker", "Lenker")
Bc = H1 + a_up * 0.065
bar = [Bc + Vector((-0.17, 0.40, 0.18)), Bc + Vector((-0.07, 0.24, 0.135)), Bc + Vector((0, 0.08, 0.03)),
       Bc + Vector((0, -0.08, 0.03)), Bc + Vector((-0.07, -0.24, 0.135)), Bc + Vector((-0.17, -0.40, 0.18))]
le.tube(bar, 0.011, CHROME, res=24)
for sgn in (-1, 1):
    le.box(Bc + Vector((0, sgn * 0.04, 0.0)), (0.045, 0.03, 0.045), ALU, rot=ROT_RAKE, bevel=0.006)
    e = bar[0] if sgn > 0 else bar[-1]
    m_ = bar[1] if sgn > 0 else bar[-2]
    dvec = (e - m_).normalized()
    le.cyl(e - dvec * 0.12, e + dvec * 0.004, 0.0165, BLACK, seg=24)
    le.box(e - dvec * 0.135, (0.03, 0.03, 0.03), ALU, bevel=0.005)
    lever_end = e - dvec * 0.02 + Vector((0.09, 0, -0.01))
    le.tube([e - dvec * 0.135 + Vector((0.01, 0, 0)), e - dvec * 0.07 + Vector((0.07, 0, -0.005)), lever_end], 0.0055, ALU)
le.cyl(Bc + Vector((0.01, 0.02, 0.05)), Bc + Vector((0.01, -0.02, 0.05)), 0.012, ALU)   # bar clamp top

# ---------------------------------------------------------------- bodywork (tank / fairing)
ta = part("tank", "Tank / Verkleidung", "fahrwerk")
FAIR = [(1.135, 0.995), (1.17, 0.85), (1.155, 0.70), (1.10, 0.675), (0.98, 0.725), (0.70, 0.752),
        (0.47, 0.765), (0.42, 0.80), (0.415, 0.835), (0.70, 0.905), (0.95, 0.962)]
ta.panel(FAIR, -0.10, 0.10, RED, bevel=0.03, seg=4)
STRIPE = [(1.16, 0.80), (1.155, 0.70), (1.10, 0.675), (0.98, 0.725), (0.70, 0.752), (0.47, 0.765),
          (0.43, 0.785), (0.70, 0.80), (0.98, 0.79)]
for sgn in (-1, 1):
    yy = sgn * 0.1022
    ta.panel(STRIPE, yy - 0.0006, yy + 0.0006, WHITE, bevel=0.0)
    xd = (-1, 0, 0) if sgn > 0 else (1, 0, 0)
    ta.text("TORNADO", (0.79, sgn * 0.1035, 0.862), xd, (0, 0, 1), 0.072, INK)
    ta.text("RACING MOTO", (0.79, sgn * 0.1035, 0.818), xd, (0, 0, 1), 0.028, WHITE)
ta.cyl((0.95, 0, 0.96), (0.95, 0, 0.985), 0.024, CHROME, seg=28)          # filler cap
ta.tube([(0.84, 0, 0.75), (0.75, 0.02, 0.70), (0.66, 0.01, 0.668)], 0.0045, BLACK)

# front number plate
np_ = part("startnummer", "Startnummern", "fahrwerk")
PLC = H0 + a_up * 0.11 + n_fw * 0.10
np_.box(PLC, (0.012, 0.20, 0.16), WHITE, rot=ROT_RAKE, bevel=0.03, seg=4)
np_.text("1", PLC + n_fw * 0.0066, (0, 1, 0), a_up, 0.12, INK)

# ---------------------------------------------------------------- rear mudguard / tail, seat, front guard
kh = part("kotfluegel_hinten", "Kotflügel hinten / Heck", "fahrwerk")
kh.arc_shell(RA, 0.41, 0.15, 0.004, 30, 178, BLACK)
TAIL = [(0.06, 0.745), (-0.06, 0.79), (-0.26, 0.905), (-0.335, 0.915), (-0.33, 0.87), (-0.12, 0.74), (0.0, 0.705)]
kh.panel(TAIL, -0.075, 0.075, RED, bevel=0.02, seg=3)
SHALE = [(0.33, 0.735), (0.04, 0.735), (-0.01, 0.64), (0.05, 0.50), (0.17, 0.43), (0.30, 0.44), (0.36, 0.56)]
kh.panel(SHALE, 0.128, 0.134, WHITE, bevel=0.003, seg=1)
kh.text("1", (0.19, 0.1352, 0.59), (-1, 0, 0), (0, 0, 1), 0.17, INK)
for p_ in ((0.30, 0.70), (0.06, 0.70), (0.25, 0.47)):
    kh.cyl((p_[0], 0.09, p_[1]), (p_[0], 0.128, p_[1]), 0.004, CHROME, seg=8)    # stays

kv = part("kotfluegel_vorne", "Kotflügel vorne", "fahrwerk")
kv.arc_shell(FA, 0.395, 0.085, 0.003, 35, 128, RED)
for sgn in (-1, 1):
    kv.cyl(FA + Vector((0.12, sgn * 0.045, 0.37)), FA + Vector((0.0, sgn * 0.08, 0.0)), 0.004, CHROME, seg=8)

si = part("sitz", "Sitzbank", "fahrwerk")
SEATO = [(0.43, 0.80), (0.40, 0.84), (0.20, 0.835), (0.05, 0.83), (-0.06, 0.815), (-0.04, 0.775),
         (0.10, 0.775), (0.40, 0.772)]
si.panel(SEATO, -0.075, 0.075, SEAT, bevel=0.022, seg=4)
si.box((0.18, 0, 0.766), (0.44, 0.12, 0.012), BLACK, bevel=0.003, seg=1)

fr = part("fussrasten", "Fußraste (rechts)", "fahrwerk")
fr.cyl((0.62, -0.075, 0.235), (0.62, -0.255, 0.245), 0.011, CHROME, seg=16)
for i in range(6):
    fr.torus((0.62, -(0.16 + i * 0.016), 0.24), Y, 0.012, 0.0022, STEEL, nu=20, nv=6)
fr.box((0.62, -0.068, 0.225), (0.05, 0.012, 0.045), STEEL, bevel=0.006)

# ---------------------------------------------------------------- build objects
bike = [p.build() for p in PARTS.values()]
print("PARTS:", len(bike))
tot = 0
for o in bike:
    nt = sum(len(p.vertices) - 2 for p in o.data.polygons); tot += nt
    print(f"  {o.name:20s} {o['label']:45s} tris~{nt}")
print("TOTAL tris~", tot)

# ---------------------------------------------------------------- export GLB (bike only)
for o in bpy.data.objects: o.select_set(o in bike)
bpy.context.view_layer.objects.active = bike[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "speedway_bike.glb"), export_format='GLB',
                          use_selection=True, export_extras=True, export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "speedway_bike.blend"))

# ---------------------------------------------------------------- render scene
if "--render" in sys.argv:
    fm = mat("Boden", (0.55, 0.55, 0.56), 0, 0.9)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0.8, 0, 0))
    bpy.context.object.data.materials.append(fm)
    w = bpy.data.worlds.new("W"); scene.world = w
    try: w.use_nodes = True
    except Exception: pass
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.82, 0.85, 0.9, 1); bg.inputs[1].default_value = 0.55
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", 'SUN'))
    sun.data.energy = 3.2; sun.data.angle = radians(8)
    sun.rotation_euler = (radians(40), radians(15), radians(-35)); col.objects.link(sun)
    key = bpy.data.objects.new("Key", bpy.data.lights.new("Key", 'AREA'))
    key.data.energy = 450; key.data.size = 3; key.location = (2.2, -2.5, 2.8)
    col.objects.link(key)
    fill = bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", 'AREA'))
    fill.data.energy = 300; fill.data.size = 3; fill.location = (0.4, 3.0, 2.2)
    col.objects.link(fill)
    tgt = bpy.data.objects.new("Tgt", None); tgt.location = (0.78, 0, 0.5); col.objects.link(tgt)
    key.constraints.new('TRACK_TO').target = tgt
    fill.constraints.new('TRACK_TO').target = tgt
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); col.objects.link(cam)
    cam.data.lens = 50; scene.camera = cam
    c = cam.constraints.new('TRACK_TO'); c.target = tgt
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'
    scene.cycles.samples = int(os.environ.get("SAMPLES", 48)); scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1400, 820
    which = os.environ.get("RENDERS", "bike,engine").split(",")
    def shoot(nm, loc, target, lens=50):
        cam.location = loc; tgt.location = target; cam.data.lens = lens
        scene.render.filepath = os.path.join(OUT, f"render_{nm}.png")
        bpy.ops.render.render(write_still=True); print("rendered", nm)
    if "bike" in which:
        shoot("rechts_vorne", (2.6, -2.9, 1.15), (0.78, 0, 0.5))
        shoot("links_hinten", (-0.9, 3.0, 1.2), (0.78, 0, 0.5))
        shoot("seite_links", (0.62, 4.2, 0.62), (0.62, 0, 0.52))
    if "engine" in which:
        show = {"vergaser", "luftfilter", "auspuffkruemmer"}
        for o in bike:
            vis = (o["group"] == "innen" and o.name != "kupplungsscheiben") or o.name in show
            o.hide_render = not vis
        zu_ob = bpy.data.objects["zuendung"]; zu_ob.hide_render = False
        shoot("motor_innen_links", (1.25, 0.95, 0.78), (0.74, 0, 0.48), lens=55)
        shoot("motor_innen_rechts", (0.30, -1.0, 0.85), (0.74, 0, 0.50), lens=55)
        shoot("zylinderkopf_detail", (0.98, -0.42, 0.86), (0.74, 0, 0.60), lens=70)
        for o in bike: o.hide_render = False

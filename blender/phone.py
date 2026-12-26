"""Filme do site: o iPhone que recebe as cinco ferramentas da AutomateFlow e mostra a conversa.

  blender -b --factory-startup -P blender/phone.py -- frames 0-523 OUT_DIR [px] [samples]
  blender -b --factory-startup -P blender/phone.py -- camera ARQUIVO.json
  blender -b --factory-startup -P blender/phone.py -- night ARQUIVO.png
  blender -b --factory-startup -P blender/phone.py -- save ARQUIVO.blend

Depois: blender/encode.sh gera os webp de public/story.
A tela é um furo (holdout): o site encaixa HTML de verdade ali, usando a matriz
de projeção exportada por "camera" (src/data/film.json).
Eixos: frente do aparelho = -Y, topo = +Z. 1 unidade = 5 cm.
"""
import bpy, json, math, os, random, sys
from math import pi, sin, cos, radians as rad
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="io_curve_svg")
S = bpy.context.scene
COL = S.collection
LAST = 523
random.seed(7)


# ---------- materiais ----------
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def mat(name, color, rough=.4, metal=0., coat=0., trans=0., emit=0., ior=1.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    i = p.inputs
    i["Base Color"].default_value = lin(color)
    i["Roughness"].default_value = rough
    i["Metallic"].default_value = metal
    i["Coat Weight"].default_value = coat
    i["Coat Roughness"].default_value = .06
    i["Transmission Weight"].default_value = trans
    i["IOR"].default_value = ior
    if emit:
        i["Emission Color"].default_value = lin(color)
        i["Emission Strength"].default_value = emit
    m["p"] = p.name
    return m


# ---------- geometria ----------
def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    COL.objects.link(o)
    o.parent, o.location = parent, loc
    return o


def loft(name, rings, m, parent=None, loc=(0, 0, 0), closed=False, sharp=35):
    """rings: [(pts[(x,z)], y)], todos com o mesmo nº de pontos."""
    n = len(rings[0][0])
    v = [(x, y, z) for pts, y in rings for x, z in pts]
    f = []
    k = len(rings)
    for r in range(k if closed else k - 1):
        a, b = r * n, ((r + 1) % k) * n
        for i in range(n):
            j = (i + 1) % n
            f.append((a + i, a + j, b + j, b + i))
    if not closed:
        f += [tuple(range(n))[::-1], tuple(range((k - 1) * n, k * n))]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=rad(sharp))
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    o.parent, o.location = parent, loc
    return o


def inset(pts, d):
    n, out = len(pts), []
    for i in range(n):
        a, b = Vector(pts[i - 1]), Vector(pts[(i + 1) % n])
        t = (b - a).normalized()
        out.append((pts[i][0] - t.y * d, pts[i][1] + t.x * d))  # contorno anti-horário
    return out


def prism(name, pts, y0, y1, bev, m, parent=None, loc=(0, 0, 0), seg=6):
    r = []
    for i in range(seg + 1):
        a = pi / 2 * i / seg
        r.append((inset(pts, bev * (1 - sin(a))), y0 + bev * (1 - cos(a))))
    for i in range(seg + 1):
        a = pi / 2 * i / seg
        r.append((inset(pts, bev * (1 - cos(a))), y1 - bev * (1 - sin(a))))
    return loft(name, r, m, parent, loc)


def circle(r, n=96, cx=0, cz=0):
    return [(cx + r * cos(2 * pi * i / n), cz + r * sin(2 * pi * i / n)) for i in range(n)]


def rrect(w, h, r, k=14, cx=0, cz=0):
    p = []
    for q, (sx, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(k + 1):
            a = pi / 2 * (q + i / k)
            p.append((cx + sx * (w / 2 - r) + r * cos(a), cz + sz * (h / 2 - r) + r * sin(a)))
    return p


def polyround(corners, step=.02):
    """polígono [(x,z,raio)] -> contorno com cantos arredondados"""
    out, n = [], len(corners)
    for i in range(n):
        p = Vector(corners[i][:2]); r = corners[i][2]
        a = (Vector(corners[i - 1][:2]) - p).normalized()
        b = (Vector(corners[(i + 1) % n][:2]) - p).normalized()
        half = a.angle(b) / 2
        t = r / math.tan(half)
        c = p + (a + b).normalized() * (r / sin(half))
        s, e_ = p + a * t - c, p + b * t - c
        ang = s.angle_signed(e_)
        k = 12
        a0 = math.atan2(s.y, s.x)
        for q in range(k + 1):
            w = a0 - ang * q / k
            out.append((c.x + r * cos(w), c.y + r * sin(w)))
    return out


def bubble(s=1., tip=.075, n=220):
    """balão do logo: círculo + rabicho embaixo à esquerda (anti-horário)"""
    a1, a2 = rad(219.4), rad(244.4)         # onde o rabicho encontra o círculo
    j1, j2, t = Vector((cos(a1), sin(a1))), Vector((cos(a2), sin(a2))), Vector((-.996, -1.169))
    u, w = (j1 - t).normalized(), (j2 - t).normalized()
    half = u.angle(w) / 2
    c = t + (u + w).normalized() * (tip / sin(half))
    d = tip / math.tan(half)
    p = [(cos(a2 + (2 * pi - (a2 - a1)) * i / n), sin(a2 + (2 * pi - (a2 - a1)) * i / n)) for i in range(n + 1)]
    s0, s1 = t + u * d, t + w * d
    for i in range(1, 12): p.append(tuple(j1.lerp(s0, i / 12)))
    v0, v1 = s0 - c, s1 - c
    A0, A1 = math.atan2(v0.y, v0.x), math.atan2(v1.y, v1.x)
    if A1 < A0: A1 += 2 * pi
    for i in range(15):
        a = A0 + (A1 - A0) * i / 14
        p.append((c.x + tip * cos(a), c.y + tip * sin(a)))
    for i in range(1, 12): p.append(tuple(s1.lerp(j2, i / 12)))
    return [(x * s, z * s) for x, z in p]


def tube(name, pts, r, m, parent):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", r, 3
    for line in pts:
        sp = cu.splines.new("POLY")
        sp.points.add(len(line) - 1)
        for q, c in zip(sp.points, line): q.co = (*c, 1)
    cu.materials.append(m)
    o = bpy.data.objects.new(name, cu)
    COL.objects.link(o)
    o.parent = parent
    return o


def box(name, w, h, d, m, parent, loc, bev=.008, r=.012, rot=0):
    o = prism(name, rrect(w, h, r, 3), -d, 0, bev, m, parent, loc, 2)
    o.rotation_euler.y = rot
    return o



def center(objs):
    """o importador deixa o desenho fora do meio: centraliza pelo contorno real, não pela caixa do SVG"""
    bpy.context.view_layer.update()
    c = [o.matrix_basis @ Vector(b) for o in objs for b in o.bound_box]
    dx, dz = ((min(v[i] for v in c) + max(v[i] for v in c)) / 2 for i in (0, 2))
    for o in objs: o.location.x -= dx; o.location.z -= dz


def icon(name, m, parent, size, y, r=.045, loc=(0, 0)):
    """ícone do lucide (blender/icons) em relevo"""
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=os.path.join(HERE, "icons", name + ".svg"))
    k = size / (24 * .0254 / 72)  # o importador usa 72 dpi, em metros
    e_ = empty("ico_" + name, parent, (loc[0], y, loc[1]))
    new = set(bpy.data.objects) - before - {e_}
    for o in new:
        d = o.data
        d.transform(Matrix.Translation(o.location)); o.location = (0, 0, 0)
        d.dimensions, d.fill_mode, d.resolution_u = "3D", "FULL", 10
        d.bevel_depth, d.bevel_resolution = r / k, 4
        d.use_fill_caps = True
        d.materials.clear(); d.materials.append(m)
        for c in o.users_collection: c.objects.unlink(o)
        COL.objects.link(o)
        o.parent, o.scale, o.rotation_euler = e_, (k,) * 3, (pi / 2, 0, 0)
        o.location = (0, 0, 0)
    center(new)
    return e_


def glyph(name, m, parent, size, y, bev=.004):
    """logo de marca preenchido (blender/icons)"""
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=os.path.join(HERE, "icons", name + ".svg"))
    k = size / (24 * .0254 / 72)
    new = set(bpy.data.objects) - before
    for o in new:
        d = o.data
        d.dimensions, d.fill_mode, d.resolution_u = "2D", "BOTH", 12
        d.extrude, d.bevel_depth, d.bevel_resolution = .012 / k, bev / k, 2
        d.materials.clear(); d.materials.append(m)
        for c in o.users_collection: c.objects.unlink(o)
        COL.objects.link(o)
        o.parent, o.scale, o.rotation_euler = parent, (k,) * 3, (pi / 2, 0, 0)
        o.location = (0, y, 0)
    center(new)


FRAME = mat("frame", "5A45B8", .3, .92, .25)
INNER = mat("inner", "33246B", .5, .4)
PIT = mat("pit", "030205", .7)
GLASS = mat("glass", "050309", .08, 0, 1)
LENS = mat("lens", "0A0718", .04, 0, 1)
CERAMIC = mat("ceramic", "F4F2FA", .24, 0, .8)
VIOLET = mat("violet", "6E42F5", .28, .15, .7)
LILAC = mat("lilac", "B9A6FF", .3, 0, .6)
DEEP = mat("deep", "2A1470", .3, .1, .7)
INK = mat("ink", "120B26", .3, 0, .7)
GOLD = mat("gold", "E8B45A", .25, 1)
PAPER = mat("paper", "F7F6FB", .6)
LINE = mat("line", "B9B3CC", .6)
TRAY = mat("tray", "E9E7F1", .4, 0, .3)
GROOVE = mat("groove", "D3CFE0", .6)
GREEN = mat("won", "1FC45C", .34, .1, .6)
HOLE = bpy.data.materials.new("hole")
HOLE.use_nodes = True
nt = HOLE.node_tree
out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
nt.links.new(nt.nodes.new("ShaderNodeHoldout").outputs[0], out.inputs["Surface"])


def grad(name, a, b, h):
    """gradiente vertical (capas dos posts)"""
    m = mat(name, a, .3, 0, .6)
    t = m.node_tree
    tc, sx, mr, rp = (t.nodes.new("ShaderNode" + n) for n in ("TexCoord", "SeparateXYZ", "MapRange", "ValToRGB"))
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -h / 2, h / 2
    t.links.new(tc.outputs["Object"], sx.inputs[0]); t.links.new(sx.outputs["Z"], mr.inputs["Value"])
    t.links.new(mr.outputs[0], rp.inputs[0])
    rp.color_ramp.elements[0].color, rp.color_ramp.elements[1].color = lin(b), lin(a)
    t.links.new(rp.outputs[0], t.nodes[m["p"]].inputs["Base Color"])
    return m


# ---------- iPhone ----------
SW, SH = 440, 956                       # tela em pontos: o HTML usa a mesma medida
U = 1.482 / SW                          # unidades por ponto
PW, PH, PR = 1.56, SH * U + .078, .3
FY, BY, FLOOR = -.0675, .0875, .052     # frente do chassi, costas, fundo da cavidade
dev = empty("dev")
P = rrect(PW, PH, PR)
rings = [(inset(P, .045 * (1 - sin(pi / 2 * i / 6))), BY - .045 * (1 - cos(pi / 2 * i / 6))) for i in range(7)]
rings += [(P, FY + .012), (inset(P, .012), FY), (inset(P, .04), FY), (inset(P, .04), FLOOR)]
ch = loft("chassis", rings, FRAME, dev)
ch.data.materials.append(INNER)
n = len(P)
for i, p in enumerate(ch.data.polygons):
    if n * 9 <= i < n * 10 or i == len(ch.data.polygons) - 1: p.material_index = 1
for x, z, h in ((-1, 1.02, .16), (-1, .72, .27), (-1, .38, .27), (1, .56, .44)):  # botões
    prism("key", rrect(.05, h, .02, 4, x * (PW / 2 + .001), z), -.03, .05, .015, FRAME, dev, seg=2)
prism("plateau", rrect(PW - .12, .62, .22, cz=PH / 2 - .38), BY - .01, BY + .05, .03, FRAME, dev)
for x, z in ((.5, 1.42), (.5, 1.1), (.2, 1.26)):
    prism("ring", circle(.145, 64, x, z), BY + .03, BY + .085, .015, FRAME, dev)
    prism("lens", circle(.115, 64, x, z), BY + .06, BY + .088, .006, LENS, dev)
prism("logo", bubble(.2, .08), BY - .01, BY + .008, .004, LILAC, dev)

lid = empty("lid", dev, (0, FY, 0))
prism("glass", inset(P, .013), -.026, 0, .012, GLASS, lid)
hole = prism("hole", rrect(SW * U, SH * U, 77 * U, 14), -.0268, -.0262, .0001, HOLE, lid, seg=1)
isl = SH * U / 2 - 30.5 * U
prism("island", rrect(126 * U, 37 * U, 18 * U, cz=isl), -.0278, -.0266, .0002, PIT, lid, seg=1)
prism("cam", circle(6.5 * U, 32, 42 * U, isl), -.0284, -.0274, .0002, LENS, lid, seg=1)
screen = empty("screen", lid, (0, -.0268, 0))

# os cinco módulos e o lugar de cada um na tela
T = .1
BAYS = {  # nome: (centro x, z, largura, altura, material, material do ícone)
    "content": (-.37, 1.06, .7, .98, VIOLET, CERAMIC),
    "automations": (.37, 1.06, .7, .98, LILAC, DEEP),
    "funnels": (0, 0, 1.44, 1.02, CERAMIC, VIOLET),
    "support": (-.37, -1.06, .7, .98, DEEP, CERAMIC),
    "mcp": (.37, -1.06, .7, .98, INK, LILAC),
}
tiles = {}
for k, (x, z, w, h, m, mi) in BAYS.items():
    e_ = empty("tile_" + k, dev, (x, 0, z))
    prism("t", rrect(w, h, .2), -T / 2, T / 2, .035, m, e_)
    icon(k, mi, e_, .42, -T / 2 - .006, .017)
    tiles[k] = e_

# redes sociais: cada logo entra na tela e vira um módulo
IG = grad("ig", "7A3BE0", "FF9A3D", .7)
rp = next(q for q in IG.node_tree.nodes if q.type == "VALTORGB").color_ramp
rp.elements.new(.5).color = lin("E8306E")
YT, TT, WA = mat("yt", "FF0A2E", .28, 0, .7), mat("tt", "0C0A12", .28, 0, .8), mat("wa", "1FC45C", .28, 0, .7)
nets = {}
for k, m in (("youtube", YT), ("instagram", IG), ("tiktok", TT), ("whatsapp", WA)):
    e_ = empty("net_" + k)
    prism("t", rrect(.72, .72, .18, 12), -.075, .075, .045, m, e_, seg=8)
    if k == "tiktok":  # o deslocamento ciano/vermelho da marca
        for d, c in ((-.013, "25F4EE"), (.013, "FE2C55")):
            g = empty("off", e_, (d, 0, -d)); glyph(k, mat("tt" + c, c, .4), g, .4, -.072)
    glyph(k, CERAMIC, e_, .4, -.084)
    # o bloco fica de lado na abertura: compensa a profundidade do logo para ele parecer no meio
    for o in e_.children:
        if not o.name.startswith("t") or o.type != "MESH": o.location.x += -.022 if k in ("youtube", "instagram") else .02
    nets[k] = e_

# agentes que plugam na AutomateFlow por MCP: bloco branco, logo na cor da marca
def spectrum(name):
    """azul -> violeta em diagonal, como o logo do Gemini"""
    m = mat(name, "4285F4", .3, 0, .5)
    t = m.node_tree
    tc, mp, rp = (t.nodes.new("ShaderNode" + n) for n in ("TexCoord", "SeparateXYZ", "ValToRGB"))
    t.links.new(tc.outputs["Generated"], mp.inputs[0]); t.links.new(mp.outputs["X"], rp.inputs[0])
    rp.color_ramp.elements[0].color, rp.color_ramp.elements[1].color = lin("2F7BF6"), lin("9B72F2")
    t.links.new(rp.outputs[0], t.nodes[m["p"]].inputs["Base Color"])
    return m


AGENTS = [  # nome, material, posição ao lado do aparelho
    ("claude", mat("claude", "D97757", .35, 0, .4), (-1.4, -.3, 1.12)), ("chatgpt", INK, (1.4, -.3, 1.0)),
    ("gemini", spectrum("gemini"), (-1.5, -.42, .06)), ("grokbot", INK, (1.5, -.42, -.06)),
    ("hermes", INK, (-1.4, -.3, -1.0)), ("openclaw", mat("openclaw", "F0383B", .35, 0, .4), (1.4, -.3, -1.12)),
]
CABLE = mat("cable", "8F6BFF", .3, .1, .6, emit=.35)
SPARK = mat("spark", "FFFFFF", .3, emit=9)
agents = []
for k, m, p in AGENTS:
    e_ = empty("agent_" + k, dev)
    prism("t", rrect(.62, .62, .16, 12), -.07, .07, .04, CERAMIC, e_, seg=8)
    glyph(k, m, e_, .38, -.08, 0 if k == "hermes" else .003)  # o traço fino do Hermes não aguenta chanfro
    # cabo: sai de baixo do bloco, faz uma barriga e entra na lateral do aparelho
    side = 1 if p[0] > 0 else -1
    a, d = Vector((p[0] - side * .06, .02, p[2] - .27)), Vector((side * (PW / 2 - .02), .01, p[2] * .62 - .2))
    b, c = a + Vector((-side * .02, .1, -.42)), d + Vector((side * .5, .06, -.12))
    line = [((1 - t) ** 3) * a + 3 * ((1 - t) ** 2) * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for t in (i / 40 for i in range(41))]
    cable = tube("cable", [line], .021, CABLE, dev)
    cable.data.use_fill_caps = True
    plug = prism("plug", circle(.05, 32), -.07, .03, .012, CERAMIC, dev, d, 3)
    plug.rotation_euler.z = -side * pi / 2
    sparks = [prism("spark", circle(.034, 24), -.034, .034, .03, SPARK, dev, seg=5) for _ in range(3)]
    agents.append((e_, p, side, line, cable, plug, sparks))

# ---------- objetos de cada capítulo ----------
posts = []
for i, (a, b, g) in enumerate((("8E5BFF", "3B17B0", "play"), ("FFB067", "E0356F", "images"), ("67C7FF", "5A3BF0", "play"), ("C9B8FF", "6E42F5", "play"))):
    e_ = empty(f"post{i}")
    m = grad(f"post{i}", a, b, 1.06)
    if g == "images":  # carrossel: três lâminas
        prism("p", rrect(.66, .86, .09, 8, .1, .05), .07, .11, .015, m, e_, seg=3)
        prism("p", rrect(.66, .86, .09, 8, .05, .025), .02, .06, .015, m, e_, seg=3)
        prism("p", rrect(.66, .86, .09, 8), -.03, .01, .015, m, e_, seg=3)
        icon(g, CERAMIC, e_, .26, -.034, .012)
    else:
        prism("p", rrect(.64, 1.06, .1, 8), -.03, .03, .015, m, e_, seg=3)
        icon(g, CERAMIC, e_, .22, -.034, .016, (.02, 0))
    posts.append(e_)

says = []  # comentários (o texto entra em HTML)
for i, (w, h, m) in enumerate(((.98, .4, CERAMIC), (.86, .36, LILAC), (1.02, .42, VIOLET), (.86, .36, CERAMIC))):
    e_ = empty(f"say{i}")
    prism("c", rrect(w, h, h * .46, 10), -.05, .05, .035, m, e_)
    s = 1 if i % 2 else -1
    x = s * w * .28
    prism("t", polyround([(a, b, .02) for a, b in ((x - .08, -h / 2 + .05), (x + s * .07, -h / 2 - .11), (x + .08, -h / 2 + .05))][::1 if s < 0 else 1]), -.04, .04, .012, m, e_, seg=2)
    says.append(e_)


def contact(name, m, tag):
    """cartão de lead: avatar e linhas"""
    e_ = empty(name)
    prism("c", rrect(1.0, .5, .1, 8), -.03, .03, .015, m, e_, seg=3)
    prism("av", circle(.13, 40, -.31, 0), -.045, -.02, .008, tag, e_, seg=2)
    icon("user", CERAMIC, e_, .14, -.048, .007, (-.31, 0))
    for z, w in ((.1, .46), (.0, .36), (-.1, .42)):
        prism("b", rrect(w, .036, .016, 4, -.1 + w / 2, z), -.034, -.028, .001, LINE, e_, seg=1)
    return e_


leads = [contact(f"lead{i}", CERAMIC, t) for i, t in enumerate((VIOLET, DEEP, VIOLET))]

docs = []
for i in range(5):
    e_ = empty(f"doc{i}")
    prism("page", rrect(.72, .94, .04, 5), -.008, .008, .003, PAPER, e_, seg=1)
    def bar(x, z, w, h, m=LINE): prism("bar", rrect(w, h, min(w, h) * .45, 4, x, z), -.012, -.007, .0006, m, e_, seg=1)
    bar(-.14, .35, .3, .05, VIOLET)
    if i % 2:
        for k, h in enumerate((.16, .28, .22, .36)): bar(-.21 + k * .14, -.06 + h / 2, .09, h, VIOLET if k == 3 else LINE)
        for k in range(3): bar(0, -.2 - k * .07, .56, .024)
    else:
        for k in range(8): bar(-.05 if k % 4 == 3 else 0, .23 - k * .08, .46 if k % 4 == 3 else .56, .024)
    docs.append(e_)

# CRM: piso com três colunas, cartões e o gráfico de barras
tray = empty("tray")
prism("base", rrect(4.1, 2.9, .2), -.02, .12, .04, TRAY, tray)
CX = [-1.27, 0, 1.27]
for x in CX: prism("lane", rrect(1.14, 1.5, .12, cx=x, cz=-.55), -.028, 0, .004, GROOVE, tray, seg=1)
toks = []
for i in range(6):
    e_ = empty(f"tok{i}", tray)
    kinds = ((VIOLET, "v"), (GREEN, "g")) if i == 0 else (((GREEN, "g"),) if i == 5 else ((VIOLET if i % 2 else DEEP, "v"),))
    for m, nm in kinds: prism(nm, rrect(.96, .34, .08, 6), -.12, -.03, .02, m, e_, seg=3)
    prism("e", circle(.08, 32, -.32, 0), -.132, -.118, .004, CERAMIC, e_, seg=2)
    for z, w in ((.05, .42), (-.05, .28)): prism("e", rrect(w, .04, .018, 4, -.15 + w / 2, z), -.128, -.118, .002, CERAMIC, e_, seg=1)
    toks.append(e_)
bars = []
for i, h in enumerate((.5, .8, .7, 1.15, 1.6)):
    o = prism("chart", rrect(.26, .26, .07, 6), -h, 0, .03, GREEN if i == 4 else (VIOLET if i % 2 else LILAC), tray, (.62 + i * .32, -.02, .72), seg=4)
    bars.append(o)

# ---------- luz, câmera, chão ----------
def area(name, loc, size, energy, color="FFFFFF", target=(0, 0, 0), sy=None):
    l = bpy.data.lights.new(name, "AREA")
    l.shape, l.size, l.size_y = "RECTANGLE", size, sy or size
    l.energy, l.color = energy, lin(color)[:3]
    o = bpy.data.objects.new(name, l)
    COL.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


key = area("key", (-2.5, -4.6, 8.4), 6, 900)
fill = area("fill", (7, -5, 2), 4, 260, "E9E4FF")
face = area("face", (-2.5, -9, 3), 4, 420)
strip = area("strip", (4.5, 2.5, 5), 1.2, 420, sy=6)
edge = area("edge", (-5.5, .5, 1.5), .8, 300, sy=6)
rimv = area("rim_violet", (-4.5, 3.5, 2.5), 2.5, 0, "7A4DFF")
rimb = area("rim_blue", (5, 3, 1), 2, 0, "4FA8FF")
moon = area("moon", (1.5, -5, 6), 3, 0, "DCCFFF")
glow = area("glow", (0, -.1, 0), 1.3, 0, "CDBBFF", (0, -2, 0), sy=2.8)  # a tela ilumina o que está na frente dela
glow.parent = lid
W = bpy.data.worlds.new("w"); S.world = W
W.use_nodes = True
bg = next(n for n in W.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = lin("F2F0FA")

bpy.ops.mesh.primitive_plane_add(size=30)
floor = bpy.context.object
floor.is_shadow_catcher = True
nf = bpy.data.collections.new("sem_chao")  # só a luz principal projeta sombra no chão
nf.objects.link(floor)
nf.collection_objects[0].light_linking.link_state = "EXCLUDE"
for l in (fill, strip, edge, face): l.light_linking.receiver_collection = nf

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
COL.objects.link(cam); S.camera = cam
cam.data.lens = 85
aim = empty("aim")
tc = cam.constraints.new("TRACK_TO")
tc.target, tc.track_axis, tc.up_axis = aim, "TRACK_NEGATIVE_Z", "UP_Y"


# ---------- animação ----------
OFF = 0  # a cena do MCP (quadros 186-297) entrou no meio: do engajamento em diante tudo anda SHIFT quadros
SHIFT = 83


def late(f): return f + SHIFT if f >= 215 else f


def K(o, f, loc=None, rot=None, s=None):
    f += OFF
    if loc is not None: o.location = loc; o.keyframe_insert("location", frame=f)
    if rot is not None: o.rotation_euler = [rad(a) for a in rot]; o.keyframe_insert("rotation_euler", frame=f)
    if s is not None: o.scale = (s,) * 3; o.keyframe_insert("scale", frame=f)


def KV(sock, f, v, attr="default_value"):
    setattr(sock, attr, v); sock.keyframe_insert(attr, frame=f)


def fly(o, *steps):
    """steps: (quadro, posição, rotação, escala); fora do intervalo o objeto some"""
    K(o, steps[0][0] - 1, s=1e-6)
    for f, p, r, s in steps: K(o, f, p, r, s)


# quadros-chave: os mesmos de CHAPTERS em src/components/Story.tsx
# herói 30 | montagem 75-114 | conteúdo 160-185 | mcp 213-268 | e, somando SHIFT:
# engajamento 215-250 | lead 280-310 | atendimento (noite) 340-375 | venda 410-440
FRONT = {0: ((0, .4, .2), (6, 0, 150)), 30: ((0, 0, 0), (5, 0, -24)), 75: ((0, 0, 0), (4, 0, -12)), 125: ((0, 0, 0), (4, 0, -9)),
         160: ((0, 0, 0), (4, 0, 22)), 185: ((0, 0, 0), (3, 0, 15)), 215: ((0, 0, 0), (4, 0, -20)), 250: ((0, 0, 0), (2, 0, -9)),
         280: ((0, 0, 0), (4, 0, 19)), 310: ((0, 0, 0), (2, 0, 9)), 340: ((0, 0, 0), (4, 0, -20)), 375: ((0, 0, 0), (2, 0, -10)),
         410: ((-.95, .55, .12), (0, 0, 17)), 440: ((-.95, .55, .12), (0, 0, 9))}
for f, (p, r) in FRONT.items(): K(dev, late(f), p, r)
K(dev, 213, (0, 0, 0), (4, 0, -15)); K(dev, 268, (0, 0, 0), (2, 0, 11))

HOVER = {"youtube": ((-1.3, -.9, -.62), (8, 6, 20)), "instagram": ((-1.28, -.4, 1.02), (6, -8, 26)),
         "tiktok": ((1.34, -.7, 1.0), (6, 9, -22)), "whatsapp": ((1.36, -.9, -.45), (6, -8, -22))}
for i, ((k, e_), (hp, hr)) in enumerate(zip(nets.items(), HOVER.values())):
    x, z, *_ = list(BAYS.values())[i]
    x, z = x * .9, z * .86 - .12
    d = 72 + i * 7
    fly(e_, (0, tuple(a * 2.3 for a in hp), (50, 40 * (-1) ** i, 100), 1), (22 + i * 2, hp, hr, 1), (34, hp, hr, 1),
        (d - 8, (hp[0] * .9, hp[1] - .1, hp[2] + .06), (hr[0], 0, hr[2] * .6), 1.05),
        (d + 4, (x, -.75, z), (0, 0, 90), .6), (d + 7, (x, -.5, z), (0, 0, 180), 1e-6))
for i, (k, e_) in enumerate(tiles.items()):
    x, z, *_ = BAYS[k]
    fx, fz = x * .9, z * .86 - .12
    d = 72 + i * 7
    fly(e_, (d + 3, (fx, -.5, fz), (0, 0, -170), 1e-6), (d + 9, (fx, -.55, fz), (0, 0, -40), .8), (d + 14, (fx, -.16, fz), (0, 0, 0), .86),
        (118, (fx, -.16, fz), (0, 0, 0), .86), (130, (fx, 0, fz), (0, 0, 0), .86), (140, (x, 0, z), (0, 0, 0), 1))

# conteúdo: os posts entram na tela
PP = [(-1.26, -.4, 1.0), (1.24, -.5, .95), (-1.2, -.9, -.55), (1.2, -.7, -.75)]
for i, (e_, p) in enumerate(zip(posts, PP)):
    sgn = 1 if p[0] < 0 else -1
    r = (6, -6 * sgn, 22 * sgn)
    fly(e_, (134 + i * 2, (p[0] * 2.4, -2.6, p[2] * 1.6), (20, 30 * sgn, 70 * sgn), .8), (156 + i, p, r, 1))
    d = 163 + i * 6
    K(e_, d, p, r, 1); K(e_, d + 7, (p[0] * .35, -.7, .5 - i * .3), (0, 0, 14), .5); K(e_, d + 11, (0, -.02, .5 - i * .3), (0, 0, 18), 1e-6)

# mcp: os agentes chegam, plugam e mandam pedidos pelos cabos
for i, (e_, p, side, line, cable, plug, sparks) in enumerate(agents):
    t = 188 + i * 3
    fly(e_, (t, (p[0] * 2.3, -2.4, p[2] * 1.7), (40, -50 * side, -160 * side), .7), (t + 17, p, (3, 5 * side, -12 * side), 1),
        (240, (p[0], p[1], p[2] + .05), (-2, 2 * side, -4 * side), 1), (264 + i, p, (2, 4 * side, -9 * side), 1),
        (274 + i, (p[0] * .45, -.7, p[2] * .4), (0, 0, 20 * side), .5), (280 + i, (0, -.02, 0), (0, 0, 40 * side), 1e-6))
    on = 212 + i * 2
    for f, v in ((on, 0), (on + 9, 1), (261 + i, 1), (267 + i, 0)): KV(cable.data, f, v, "bevel_factor_end")
    fly(cable, (on, None, None, 1), (267 + i, None, None, 1), (268 + i, None, None, 1e-6))
    fly(plug, (on + 7, None, None, 1e-6), (on + 10, None, None, 1), (260 + i, None, None, 1), (263 + i, None, None, 1e-6))
    for n_, o in enumerate(sparks):
        f0 = on + 11 + n_ * 11 + (i * 5) % 7
        fly(o, (f0, line[0], None, 1e-6), (f0 + 2, line[8], None, 1), (f0 + 8, line[34], None, 1), (f0 + 10, line[40], None, 1e-6))

OFF = SHIFT
# engajamento: comentários chegam e entram
CP = [(-1.12, -.6, 1.12), (1.14, -.7, .72), (-1.1, -.9, -.2), (1.14, -.7, -.85)]
for i, (e_, p) in enumerate(zip(says, CP)):
    sgn = 1 if p[0] < 0 else -1
    r = (4, -4 * sgn, 14 * sgn)
    fly(e_, (190 + i * 4, (p[0] * 2, -1.8, p[2] - 1.2), (0, 20 * sgn, 50 * sgn), .5), (208 + i * 3, p, r, 1))
    d = 221 + i * 4
    K(e_, d, p, r, 1); K(e_, d + 7, (p[0] * .4, -.6, p[2] * .5), (0, 0, -8), .5); K(e_, d + 11, (0, -.02, 0), (0, 0, -10), 1e-6)

# lead: o cadastro sai da tela como cartão
LP = [(1.1, -.75, .72), (1.16, -.7, -.05), (1.06, -.65, -.8)]
for i, (e_, p) in enumerate(zip(leads, LP)):
    d = 287 + i * 6
    fly(e_, (d, (.1, -.02, -.3), (0, 0, 12), .2), (d + 5, (p[0] * .55, -.9, p[2] * .5), (4, 0, -6), .8), (d + 11, p, (5, 4, -14), 1), (314, p, (5, 4, -14), 1), (330, (p[0] * 1.8, -1.4, p[2] * 1.5), (20, 30, -50), 1e-6))

# atendimento: a base de conhecimento entra no agente
DP = [(-1.2, -.4, 1.1), (-1.26, -.7, .06), (1.24, -.5, .9), (-1.18, -.6, -.98), (1.26, -.8, -.3)]
for i, (e_, p) in enumerate(zip(docs, DP)):
    sgn = 1 if p[0] < 0 else -1
    r = (6, -7 * sgn, 24 * sgn)
    fly(e_, (318 + i * 2, (p[0] * 2.2, -1.6, p[2] * 1.7), (30, 40 * sgn, 60 * sgn), .7), (338 + i, p, r, 1))
    d = 350 + i * 3
    K(e_, d, p, r, 1); K(e_, d + 7, (p[0] * .4, -.6, p[2] * .4), (0, 0, -8), .5); K(e_, d + 11, (0, -.02, 0), (0, 0, -12), 1e-6)

# venda
K(tray, 376, (0, 1, -9), (-90, 0, 0)); K(tray, 384, (0, 0, -5), (-90, 0, 0)); K(tray, 408, (0, 0, -1.72), (-90, 0, 0)); K(tray, 440, (0, 0, -1.72), (-90, 0, 0))
Z = [.0, -.48, -.96]
path = [((1, 0), (2, 1)), ((0, 0), (1, 0)), ((0, 1), (0, 0)), ((1, 1), (1, 1)), ((0, 2), (0, 1)), ((2, 0), (2, 0))]
for i, (e_, (a, b)) in enumerate(zip(toks, path)):
    A, B = (Vector((CX[c], 0, Z[r])) for c, r in (a, b))
    t = 392 + i * 2
    K(e_, t, A + Vector((0, -2.6, 0)), (0, 0, 0), 1e-6); K(e_, t + 4, s=1); K(e_, t + 12, A)
    d = 414 + i * 3
    K(e_, d, A); K(e_, d + 6, (A + B) / 2 + Vector((0, -.4 if a != b else 0, 0))); K(e_, d + 12, B)
for o, hid in ((next(c for c in toks[0].children if c.name.startswith("v")), 0), (next(c for c in toks[0].children if c.name.startswith("g")), 1)):
    for f, h in ((0, hid), (421 + OFF, 1 - hid)): o.hide_render = bool(h); o.keyframe_insert("hide_render", frame=f)
for i, o in enumerate(bars):
    for f, v in ((410 + i * 3, .03), (424 + i * 3, 1)): o.scale = (1, v, 1); o.keyframe_insert("scale", frame=f + OFF)

OFF = 0
# câmera
for f, d, h, ax, az in ((0, 11, 1.2, 0, 0), (30, 10.6, .5, 0, 0), (75, 10.6, .6, 0, 0), (125, 10.6, .6, 0, 0), (160, 9.7, .5, 0, 0), (185, 9.1, .4, 0, 0),
                        (215, 9.7, .5, 0, 0), (250, 8.9, .3, 0, 0), (280, 9.5, .5, 0, 0), (310, 9.1, .3, 0, 0), (340, 9.7, .4, 0, 0), (375, 8.9, .2, 0, 0),
                        (410, 12.4, 4.6, 0, -.25), (440, 11.9, 4.4, 0, -.25)):
    K(cam, late(f), (0, -d, h)); K(aim, late(f), (ax, 0, az))
K(cam, 213, (0, -10.6, .5)); K(cam, 268, (0, -9.9, .3)); K(aim, 213, (0, 0, 0)); K(aim, 268, (0, 0, 0))
for f, z in ((0, -1.78), (30, -1.78), (50, -14)): K(floor, f, (0, 0, z))

# luz: estúdio -> noite -> estúdio
DAY = {face: 420, key: 560, fill: 170, strip: 520, edge: 260, rimv: 0, rimb: 0, moon: 0, glow: 0}
NIGHT = {face: 0, key: 8, fill: 8, strip: 60, edge: 40, rimv: 1100, rimb: 700, moon: 420, glow: 26}
for t, day in ((0, 1), (308, 1), (338, 0), (378, 0), (404, 1)):
    for l in DAY: KV(l.data, late(t), float((DAY if day else NIGHT)[l]), "energy")
    KV(bg.inputs[1], late(t), .36 if day else .02)

# ---------- câmera e âncoras para o HTML ----------
MARKS = {}
def mark(name, parent, loc, lo, hi): empty("@" + name, parent, loc); MARKS[name] = (lo, hi)


for k, (x, z, w, h, *_) in BAYS.items(): mark(k, tiles[k], (0, -.06, -.36), 74, 136)
for i, e_ in enumerate(says): mark(f"say{i}", e_, (0, -.06, 0), 190 + SHIFT, 244 + SHIFT)
for i, x in enumerate(CX): mark(f"col{i}", tray, (x, -.03, -1.38), 384 + SHIFT, LAST)
for e_, *_ in agents: mark(e_.name, e_, (0, -.06, .41), 200, 270)


def projection(f):
    """matriz 4x4 (colunas, para matrix3d) que leva ponto da tela + altura -> canvas 0..1"""
    S.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    pr = cam.evaluated_get(dg).calc_matrix_camera(dg, x=1, y=1)
    m = pr @ cam.evaluated_get(dg).matrix_world.inverted() @ screen.evaluated_get(dg).matrix_world
    pt = Matrix(((U, 0, 0, -SW * U / 2), (0, 0, -U, 0), (0, -U, 0, SH * U / 2), (0, 0, 0, 1)))
    m = m @ pt
    ndc = Matrix(((.5, 0, 0, .5), (0, -.5, 0, .5), (0, 0, 1, 0), (0, 0, 0, 1)))
    m = ndc @ m
    k = (m @ Vector((SW / 2, SH / 2, 0, 1))).w
    return [[m[r][c] / k for c in range(4)] for r in (0, 1, 3)]


def camera(path):
    out = {"m": [], "a": {n: {"f": lo, "p": []} for n, (lo, hi) in MARKS.items()}}
    for f in range(LAST + 1):
        m = projection(f)
        out["m"].append([float(f"{m[r][c]:.5g}") for c in range(4) for r in range(3)])
        for n, (lo, hi) in MARKS.items():
            if lo <= f <= hi:
                v = world_to_camera_view(S, cam, bpy.data.objects["@" + n].matrix_world.translation)
                out["a"][n]["p"].append([round(v.x, 4), round(1 - v.y, 4)])
    json.dump(out, open(path, "w"), separators=(",", ":"))


# ---------- render ----------
S.frame_start, S.frame_end = 0, LAST
R = S.render
R.engine = "CYCLES"
R.film_transparent = True
R.image_settings.file_format, R.image_settings.color_mode = "PNG", "RGBA"
R.use_persistent_data = True
S.view_settings.view_transform = "Khronos PBR Neutral"
C = S.cycles
C.use_denoising, C.denoiser = True, "OPENIMAGEDENOISE"
C.use_adaptive_sampling, C.adaptive_threshold = True, .03
C.max_bounces, C.transparent_max_bounces = 6, 6
C.caustics_reflective = C.caustics_refractive = False
C.seed = 3
pr = bpy.context.preferences.addons["cycles"].preferences
try:
    if os.environ.get("CPU"): raise TypeError  # CPU=1 deixa a GPU livre
    pr.compute_device_type = "METAL"; pr.get_devices()
    for d in pr.devices: d.use = d.type == "METAL"
    C.device = "GPU"
    C.denoising_use_gpu = True
except TypeError:
    pass


def size(px, sm):
    R.resolution_x = R.resolution_y = px
    R.resolution_percentage = 100
    C.samples = sm


if ARGS[0] == "frames":
    r, out = ARGS[1], ARGS[2]
    size(int(ARGS[3]) if len(ARGS) > 3 else 1280, int(ARGS[4]) if len(ARGS) > 4 else 64)
    fs = []
    for p in r.split(","):
        lo, _, hi = p.partition("-")
        fs += range(int(lo), int(hi or lo) + 1)
    for f in fs:
        fp = os.path.join(out, f"{f:04d}.png")
        if os.path.exists(fp): continue
        S.frame_set(f)
        R.filepath = fp
        bpy.ops.render.render(write_still=True)
elif ARGS[0] == "night":  # still do fechamento: herói à noite, com o logo aceso na tela
    size(int(ARGS[2]) if len(ARGS) > 2 else 1280, 96)
    S.frame_set(30)
    for l, e in NIGHT.items(): l.data.animation_data_clear(); l.data.energy = e
    W.node_tree.animation_data_clear(); bg.inputs[1].default_value = .02
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value, em.inputs[1].default_value = lin("4A22D0"), .8
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    lit = mat("lit", "FFFFFF", .4, emit=1.6)
    prism("logo", bubble(.36, .08), -.05, -.03, .006, lit, lid)
    prism("head", rrect(.42, .28, .1), -.056, -.048, .003, VIOLET, lid)
    for x in (-.08, .08): prism("eye", circle(.035, 32, x), -.062, -.054, .002, lit, lid)
    R.filepath = os.path.abspath(ARGS[1])
    bpy.ops.render.render(write_still=True)
elif ARGS[0] == "camera":
    size(1000, 1)  # a projeção depende do aspecto
    camera(ARGS[1])
elif ARGS[0] == "save":
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(ARGS[1]))

"""ฉากหลังของหอเชิดชูเกียรติ (Hall of Fame) — ผนังโค้ง เสา ธง คบเพลิง หน้าต่างกระจกสี
และหัวบอสติดผนัง ส่งออกเป็น public/models/hall/HallBackdrop.glb

พิกัดเป็นพิกัดเกมตรง ๆ (Blender x = เกม x, Blender y = -เกม z, Blender z = ความสูง)
glTF exporter แปลง Z-up เป็น Y-up ให้เอง โมเดลจึงวางที่ [0,0,0] ในเกมได้เลย

ผนังที่ใช้คือผนังเหนือ (เกม z = -8) ผนังเดียว เพราะ ISO_OFFSET มองมาจาก
ทิศตะวันออกเฉียงใต้ ผนังสูงฝั่งใต้หรือตะวันออกจะบังตัวละคร

ตำแหน่งเสา (PILLAR_XS) และขนาดฐานเสาต้องตรงกับ BACKDROP_COLLIDERS ใน
src/hall/hallLayout.ts — เสาวางคั่นระหว่างช่องจัดแสดง (x = ±2.5, ±7.5, ±12.5)
ให้ป้ายแต่ละอันได้ซุ้มโค้งของตัวเอง

รันใน Blender ที่เปิดอยู่ (หรือ blender -b -P build_hall_backdrop.py)
"""
import bpy, bmesh, math, os

REPO = os.environ.get(
    "PYDUNGEON_REPO",
    r"C:\Users\Admin\Downloads\Python-Dungeon-Rise-of-the-Conqueror-main",
)
OUT = os.path.join(REPO, "public", "models", "hall", "HallBackdrop.glb")

WALL_Y = 7.9          # หน้าผนัง (เกม z = -7.9) อยู่ในกล่องผนังชั้นหนังสือของ Ground พอดี
HALF_W = 17.15
WALL_H = 9.6
PILLAR_XS = [-15, -10, -5, 0, 5, 10, 15]
PILLAR_W = 0.9        # ตัวเสา
BASE_W = 1.2          # ฐานเสา = collider ในเกม
PILLAR_H = 7.0

if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

NAME = "HallBackdrop_Game"
old = bpy.data.collections.get(NAME)
if old:
    for o in list(old.all_objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(old)
col = bpy.data.collections.new(NAME)
bpy.context.scene.collection.children.link(col)
bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[NAME]


def mat(name, color, metal=0.0, rough=0.7, emit=None, strength=0.0):
    m = bpy.data.materials.get("HB_" + name) or bpy.data.materials.new("HB_" + name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        k = "Emission Color" if "Emission Color" in b.inputs else "Emission"
        b.inputs[k].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m


M = dict(
    stone=mat("Stone", (0.32, 0.27, 0.22), rough=0.9),
    stoneD=mat("StoneDark", (0.18, 0.15, 0.12), rough=0.9),
    gold=mat("Gold", (1.0, 0.72, 0.25), metal=1, rough=0.3),
    steel=mat("Steel", (0.7, 0.72, 0.75), metal=1, rough=0.3),
    wood=mat("Wood", (0.28, 0.13, 0.06), rough=0.6),
    red=mat("BannerRed", (0.45, 0.06, 0.04), rough=1),
    teal=mat("BannerTeal", (0.06, 0.25, 0.25), rough=1),
    win=mat("Window", (1, 0.8, 0.5), emit=(1.0, 0.72, 0.42), strength=2.5),
    flame=mat("Flame", (1, 0.5, 0.1), emit=(1, 0.45, 0.08), strength=5),
    bone=mat("Bone", (0.75, 0.68, 0.55), rough=0.8),
    bull=mat("BullHead", (0.35, 0.12, 0.08), rough=0.8),
)


def fin(o, name, m):
    o.name = name
    o.data.materials.append(m)
    return o


def box(name, loc, size, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    return fin(o, name, m)


def cone(name, loc, r1, r2, d, m, v=12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r2, depth=d, location=loc, rotation=rot)
    o = bpy.context.object
    bpy.ops.object.shade_smooth()
    return fin(o, name, m)


def sph(name, loc, r, m, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=16, ring_count=8)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.shade_smooth()
    return fin(o, name, m)


def arch(name, loc, R, t, m):
    # ครึ่งโดนัทตั้งในระนาบ XZ แนบผนัง
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=t, major_segments=24, minor_segments=6,
                                     location=loc, rotation=(math.radians(90), 0, 0))
    o = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                           plane_co=(0, 0, 0), plane_no=(0, -1, 0), clear_outer=True)
    bm.to_mesh(o.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    return fin(o, name, m)


# ผนังหลัง — ส่วนล่าง 1.6 หน่วยถูกผนังชั้นหนังสือของเกมบังอยู่แล้ว
box("BackWall", (0, WALL_Y + 0.35, WALL_H / 2), (HALF_W * 2, 0.7, WALL_H), M["stone"])
box("WallCornice", (0, WALL_Y - 0.1, WALL_H - 0.2), (HALF_W * 2, 0.3, 0.4), M["stoneD"])

face = WALL_Y - PILLAR_W / 2
for i, x in enumerate(PILLAR_XS):
    box(f"Pillar_{x}", (x, face, PILLAR_H / 2), (PILLAR_W, PILLAR_W, PILLAR_H), M["stone"])
    box(f"PillarBase_{x}", (x, WALL_Y - BASE_W / 2, 0.25), (BASE_W, BASE_W, 0.5), M["stoneD"])
    box(f"PillarCap_{x}", (x, WALL_Y - BASE_W / 2, PILLAR_H), (BASE_W, BASE_W, 0.4), M["stoneD"])
    # คบเพลิง
    ty = WALL_Y - PILLAR_W - 0.15
    cone(f"TorchStick_{x}", (x, ty, 3.1), 0.05, 0.05, 0.5, M["wood"], v=6)
    cone(f"TorchCup_{x}", (x, ty, 3.4), 0.13, 0.08, 0.18, M["steel"])
    cone(f"Flame_{x}", (x, ty, 3.68), 0.1, 0.0, 0.38, M["flame"])
    # ธง แดงสลับเขียวหัวเป็ด
    m = M["red"] if i % 2 == 0 else M["teal"]
    by = WALL_Y - PILLAR_W - 0.05
    box(f"Banner_{x}", (x, by, 5.6), (0.75, 0.04, 1.8), m)
    box(f"BannerTip_{x}", (x, by, 4.7), (0.53, 0.04, 0.53), m, rot=(0, math.radians(45), 0))
    box(f"BannerRod_{x}", (x, by, 6.55), (0.95, 0.07, 0.07), M["gold"])

# ซุ้มโค้งเหนือทุกช่อง
for a, b in zip(PILLAR_XS[:-1], PILLAR_XS[1:]):
    cx = (a + b) / 2
    R = (b - a) / 2 - PILLAR_W / 2
    arch(f"Arch_{cx}", (cx, WALL_Y - 0.15, PILLAR_H + 0.2), R, 0.22, M["stoneD"])

# หน้าต่างกระจกสีสองบานในซุ้มกลาง (เหนือป้ายที่ x = ±2.5)
for x in (-2.5, 2.5):
    box(f"Window_{x}", (x, WALL_Y - 0.02, 4.9), (1.1, 0.06, 2.4), M["win"])
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.55, depth=0.06,
                                        location=(x, WALL_Y - 0.02, 6.1), rotation=(math.radians(90), 0, 0))
    fin(bpy.context.object, f"WindowTop_{x}", M["win"])
    box(f"WindowMullion_{x}", (x, WALL_Y - 0.06, 5.1), (0.06, 0.04, 2.8), M["stoneD"])
    box(f"WindowSill_{x}", (x, WALL_Y - 0.1, 3.65), (1.4, 0.2, 0.12), M["stoneD"])

# หัวบอสติดผนัง เหนือป้ายที่ x = ±7.5
for x, m, horn in ((-7.5, M["bull"], 0.55), (7.5, M["bone"], 0.7)):
    box(f"BossPlaque_{x}", (x, WALL_Y - 0.04, 4.6), (0.9, 0.06, 0.9), M["wood"], rot=(0, math.radians(45), 0))
    sph(f"BossHead_{x}", (x, WALL_Y - 0.4, 4.6), 0.38, m, scale=(0.9, 0.85, 1.05))
    for sx in (-1, 1):
        cone(f"BossHorn_{x}_{sx}", (x + sx * 0.42, WALL_Y - 0.4, 4.95), 0.09, 0.0, horn, M["bone"], v=8,
             rot=(0, math.radians(-sx * 45), 0))

# ดาบไขว้กับโล่ เหนือป้ายที่ x = ±12.5
for x in (-12.5, 12.5):
    for sx in (-1, 1):
        box(f"WallSword_{x}_{sx}", (x, WALL_Y - 0.08, 4.7), (0.1, 0.04, 2.0), M["steel"],
            rot=(0, math.radians(sx * 35), 0))
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.5, depth=0.08,
                                        location=(x, WALL_Y - 0.16, 4.6), rotation=(math.radians(90), 0, 0))
    o = fin(bpy.context.object, f"WallShield_{x}", M["gold"])
    o.scale = (1, 1.25, 1)

# ---- export ----
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
for o in col.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_lights=False,
                          export_cameras=False)
result = {"out": OUT, "objects": len(col.objects), "bytes": os.path.getsize(OUT)}
print(result)

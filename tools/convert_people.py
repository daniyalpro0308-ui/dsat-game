"""Turns Microsoft Rocketbox avatars (MIT licence) into small GLB files wrapped in JavaScript, one file per person.
Runs on GitHub Actions: python tools/convert_people.py"""
import base64, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import bpy, numpy as np
from PIL import Image

BASE = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/'
W = ['Adults/Female_Adult_%02d' % i for i in (1, 3, 4, 5, 6, 7, 8, 15, 17)] + ['Professions/Business_Female_01', 'Adults/Female_Party_02']
M = ['Adults/Male_Adult_%02d' % i for i in (4, 6, 9, 10, 12, 15, 17, 20)] + ['Professions/Business_Male_05', 'Professions/Delivery_Male_01']
JOBS = [('f%02d' % i, p, None) for i, p in enumerate(W)] + [('m%02d' % i, p, None) for i, p in enumerate(M)]
JOBS += [('cop0', 'Professions/Police_Male_07', None), ('cop1', 'Professions/Police_Male_04', None), ('cop2', 'Professions/Security_Female_01', None),
         ('inm0', 'Professions/Medical_Male_01', 'orange'), ('inf0', 'Professions/Medical_Female_01', 'orange')]
paths = os.popen('gh api "repos/microsoft/Microsoft-Rocketbox/git/trees/HEAD?recursive=1" --jq ".tree[].path"').read().split('\n')

BONES = {'Pelvis': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine1', 'Spine2': 'Spine2', 'Neck': 'Neck', 'Head': 'Head'}
for s, n in (('L', 'Left'), ('R', 'Right')):
    for a, b in (('Clavicle', 'Shoulder'), ('UpperArm', 'Arm'), ('Forearm', 'ForeArm'), ('Hand', 'Hand'), ('Thigh', 'UpLeg'), ('Calf', 'Leg'), ('Foot', 'Foot'), ('Toe0', 'ToeBase')):
        BONES[s + ' ' + a] = n + b

def fetch(rel):
    out = 'dl/' + os.path.basename(rel)
    os.makedirs('dl', exist_ok=True)
    if not os.path.exists(out): urllib.request.urlretrieve(BASE + rel, out)
    return out

def texture(src, size, name, tint, alpha):
    im = Image.open(src).convert('RGBA' if alpha else 'RGB').resize((size, size), Image.LANCZOS)
    if tint:  # white work clothes become a prison uniform, skin keeps its colour
        a = np.asarray(im).astype(float); rgb = a[..., :3]; mx, mn = rgb.max(-1), rgb.min(-1)
        k = np.clip((0.2 - (mx - mn) / np.maximum(mx, 1)) / 0.08, 0, 1) * np.clip((mx - 70) / 50, 0, 1)
        o = mx[..., None] / 255 * np.array([245, 112, 28.]); a[..., :3] = rgb * (1 - k[..., None]) + o * k[..., None]
        im = Image.fromarray(a.clip(0, 255).astype('uint8'), im.mode)
    p = os.path.abspath('dl/' + name + ('.png' if alpha else '.jpg')); im.save(p, quality=86); return p

def run(key, rel, tint):
    name = rel.split('/')[1]
    fbx = fetch(f'{rel}/Export/{name}.fbx')
    tgas = [p[len('Assets/Avatars/'):] for p in paths if p.startswith(f'Assets/Avatars/{rel}/Textures/') and p.endswith('_color.tga')]
    with ThreadPoolExecutor(4) as ex: files = list(ex.map(fetch, tgas))
    pick = lambda part: next((f for f in files if part in os.path.basename(f).lower()), None)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx, use_anim=False)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    print(key, name, [(o.name, len(o.data.polygons), [m.name for m in o.data.materials]) for o in meshes], [os.path.basename(f) for f in files], flush=True)
    if len(meshes) > 1:  # several levels of detail in one file: keep the best one below 9000 faces
        meshes.sort(key=lambda o: len(o.data.polygons)); keep = [o for o in meshes if len(o.data.polygons) < 9000][-1:] or meshes[:1]
        for o in meshes:
            if o not in keep: bpy.data.objects.remove(o)
        meshes = keep
    for b in arm.data.bones:
        n = re.sub(r'^Bip\d+ ?', '', b.name)
        if n in BONES: b.name = BONES[n]
    for o in meshes:
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > 6000:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 6000 / n; bpy.context.view_layer.objects.active = o; o.modifiers.move(len(o.modifiers) - 1, 0); bpy.ops.object.modifier_apply(modifier='d')
        for i, mt in enumerate(o.data.materials):
            low = mt.name.lower(); part = next((p for p in ('opacity', 'head', 'equipment', 'pistol', 'hat') if p in low), 'body')
            src = pick(part) or pick('body')
            mt = bpy.data.materials.new(part); o.data.materials[i] = mt; mt.use_nodes = True
            nt = mt.node_tree; bsdf = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(texture(src, 512 if part in ('body', 'head') else 256, f'{key}_{part}', tint if part == 'body' else None, part == 'opacity'))
            nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.75; bsdf.inputs['Metallic'].default_value = 0
            if part == 'opacity': nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    bpy.ops.export_scene.gltf(filepath='dl/out.glb', export_format='GLB', export_animations=False, export_skins=True, export_morph=False, export_image_format='AUTO', export_tangents=False)
    data = open('dl/out.glb', 'rb').read(); os.makedirs('lib/rb', exist_ok=True)
    open(f'lib/rb/{key}.js', 'w').write(f"(window.RB=window.RB||{{}})['{key}']='{base64.b64encode(data).decode()}';\n")
    print('  ok', key, len(data) // 1024, 'KB', flush=True)

bad = 0
for j in JOBS:
    try: run(*j)
    except Exception as e: bad += 1; print('  FAILED', j[0], repr(e), flush=True)
open('lib/rb/LICENSE.txt', 'w').write('People: Microsoft Rocketbox Avatar Library, https://github.com/microsoft/Microsoft-Rocketbox\n\n' + urllib.request.urlopen('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/LICENSE.md').read().decode())
sys.stdout.flush(); os._exit(1 if bad > 3 else 0)  # skips a crash in Blender's shutdown

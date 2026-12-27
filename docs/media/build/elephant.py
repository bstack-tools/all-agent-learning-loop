"""The ALLephant: a clay elephant that ties a knot in its trunk to remember a lesson.

Models it from simple shapes and renders each pose on a see-through background.

Usage: python3.11 elephant.py OUT_FOLDER [POSE ...]      (needs `pip install bpy`, Blender as a Python package)
"""
import math
import sys
from pathlib import Path

import bpy  # first: it brings the other two
import bmesh
from mathutils import Vector

GREY, EAR, TRUNK, HAIR, NAIL, BLACK = '#A7A3A8', '#F0A58E', '#B5B1B6', '#5B5660', '#FFFBF4', '#1D1A22'
HEIGHT = 1000  # pixels; the picture is 1.3 times as wide

# lids: 0 is wide open, 1 is nearly shut, None is a happy closed eye (left eye first)
# brows: (inner, middle, outer) height above the eye; look: where the pupils point
POSES = {
    'oops': dict(trunk='droop', lids=(.0, .0), brows=((.62, .56, .42), (.62, .56, .42)), look=(.05, -.03), mouth='oops'),
    'learn': dict(trunk='loop', lids=(.18, .18), brows=((.44, .5, .46), (.44, .5, .46)), look=(-.05, -.1), mouth='small'),
    'kept': dict(trunk='knot', lids=(None, None), brows=((.5, .58, .5), (.5, .58, .5)), look=(0, 0), mouth='grin'),
    'smug': dict(trunk='knot', lids=(.35, .12), brows=((.42, .48, .37), (.42, .51, .54)), look=(-.06, -.03), mouth='smirk'),
}


def rgb(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c], 1)


def clay(colour, rough=.55, bump=.35, glow=.12):
    """Modelling clay: light that sinks in a little, soft dents, and finger ridges in patches."""
    m = bpy.data.materials.new('clay')
    m.use_nodes = True
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    skin = nodes['Principled BSDF']
    for name, value in {'Roughness': rough, 'Subsurface Weight': glow, 'Subsurface Radius': (.3, .15, .1),
                        'Subsurface Scale': .3, 'Coat Weight': .12, 'Coat Roughness': .4}.items():
        skin.inputs[name].default_value = value

    def node(kind, **inputs):
        n = nodes.new('ShaderNode' + kind)
        for name, value in inputs.items():
            n.inputs[name.replace('_', ' ')].default_value = value
        return n

    where = node('TexCoord')
    dents, patches = node('TexNoise', Scale=2.6, Detail=3), node('TexNoise', Scale=1.7)
    ridges = node('TexWave', Scale=9, Distortion=9, Detail=1, Detail_Scale=.7)
    ridges.wave_type = 'RINGS'
    for n in (dents, patches, ridges):
        link(where.outputs['Object'], n.inputs['Vector'])
    edge = node('ValToRGB')
    edge.color_ramp.elements[0].position, edge.color_ramp.elements[1].position = .52, .62
    link(patches.outputs['Fac'], edge.inputs[0])
    prints, faint, height = node('Math'), node('Math'), node('Math')
    prints.operation = faint.operation = 'MULTIPLY'
    faint.inputs[1].default_value = .07
    link(edge.outputs[0], prints.inputs[0])
    link(ridges.outputs['Fac'], prints.inputs[1])
    link(prints.outputs[0], faint.inputs[0])
    link(dents.outputs['Fac'], height.inputs[0])
    link(faint.outputs[0], height.inputs[1])
    push = node('Bump', Strength=bump, Distance=.16)
    link(height.outputs[0], push.inputs['Height'])
    link(push.outputs[0], skin.inputs['Normal'])
    mix = node('Mix')
    mix.data_type = 'RGBA'
    base = rgb(colour)
    mix.inputs[6].default_value, mix.inputs[7].default_value = base, (base[0] * .8, base[1] * .78, base[2] * .8, 1)
    link(dents.outputs['Fac'], mix.inputs[0])
    link(mix.outputs[2], skin.inputs['Base Color'])
    return m


def ball(at, radius, material, scale=(1, 1, 1), turn=(0, 0, 0), lumpy=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=radius, location=at, rotation=turn)
    o = bpy.context.object
    o.scale = scale
    o.data.materials.append(material)
    for face in o.data.polygons:
        face.use_smooth = True
    if lumpy:
        bumps = bpy.data.textures.new('lumps', 'CLOUDS')
        bumps.noise_scale = .7
        d = o.modifiers.new('lumps', 'DISPLACE')
        d.texture, d.strength, d.texture_coords = bumps, lumpy, 'GLOBAL'
    return o


def roll(points, radii, material):
    """A rolled piece of clay that follows the points."""
    c = bpy.data.curves.new('roll', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u = '3D', 1, 10, 12
    s = c.splines.new('NURBS')
    s.points.add(len(points) - 1)
    s.use_endpoint_u, s.order_u = True, 4
    for p, at, r in zip(s.points, points, radii):
        p.co, p.radius = (*at, 1), r
    c.materials.append(material)
    bpy.context.collection.objects.link(bpy.data.objects.new('roll', c))
    ball(points[0], radii[0], material)
    ball(points[-1], radii[-1], material)


def trunk(kind):
    points, radii = [(0, -.7, 2.35)], [.33]
    if kind == 'droop':
        points += [(-.02, -1.12, 2.42), (-.04, -1.42, 2.2), (-.02, -1.52, 1.7), (.02, -1.52, 1.2), (.12, -1.6, .82), (.38, -1.68, .68), (.62, -1.7, .84)]
        radii += [.33, .31, .27, .235, .205, .18, .17]
    elif kind == 'loop':
        points += [(-.1, -1.08, 2.42), (-.28, -1.36, 2.28)]
        radii += [.33, .3]
        for i in range(31):  # once round, moving towards the viewer
            a, k = math.radians(168 + 385 * i / 30), i / 30
            points.append((.02 + .47 * math.cos(a), -1.42 - .5 * k, 1.36 + .47 * math.sin(a)))
            radii.append(.25 - .07 * k)
        points += [(.72, -1.95, 1.72), (.95, -1.95, 1.95)]
        radii += [.17, .18]
    else:  # a true overhand knot
        points += [(-.16, -1.05, 2.42), (-.42, -1.35, 2.42)]
        radii += [.33, .29]
        for i in range(61):
            t = -2.02 + 4.12 * i / 60
            x, y, z = t ** 3 - 3 * t, t ** 4 - 4 * t * t, t ** 5 / 5 - 2 * t
            points.append((-.12 + x * .2295, -1.62 + z * .25, 1.62 + y * .204))
            radii.append(.225 - .07 * i / 60)
        x, y, z = points[-1]
        points += [(x + .2, y - .02, z + .25), (x + .45, y - .05, z + .32)]
        radii += [.15, .17]
    return points, radii


MOUTHS = {
    'smirk': [(.27, -1.0, 2.06), (.42, -1.0, 2.0), (.6, -.93, 2.07), (.7, -.84, 2.2)],
    'grin': [(.24, -1.0, 2.08), (.36, -1.03, 1.95), (.56, -.97, 1.96), (.72, -.84, 2.14)],
    'small': [(.36, -1.0, 2.05), (.46, -.99, 2.02), (.56, -.95, 2.05)],
    'oops': [(.34, -1.0, 1.93), (.44, -.99, 2.02), (.55, -.95, 1.98), (.66, -.89, 1.9)],
}


def elephant(pose):
    grey, ear, hair, nail, black = clay(GREY), clay(EAR), clay(HAIR), clay(NAIL, .4, .1), clay(BLACK, .25, .05, 0)
    ball((0, .25, 1), 1, grey, (1.02, .9, 1), lumpy=.05)
    for side in (-1, 1):
        ball((.55 * side, -.55, .3), .36, grey, (1, 1.25, .86), lumpy=.04)
        for i in (-1, 0, 1):
            ball((.55 * side + .16 * i, -1 + .03 * abs(i), .2), .085, nail, (1, .5, .9))
        flop = .18 if side < 0 else -.3
        ball((1.3 * side, .2, 2.45), .86, grey, (.92, .2, 1.05), (0, flop, -.28 * side), .06)
        ball((1.32 * side, .06, 2.42), .62, ear, (.9, .16, 1.02), (0, flop, -.28 * side), .05)
    ball((0, -.05, 2.42), 1.02, grey, (1.05, .95, .95), lumpy=.05)
    for a in (-.4, 0, .4):
        roll([(a * .2, -.05, 3.3), (a * .5, -.1, 3.55), (a * 1.1, -.12, 3.72)], [.07, .06, .035], hair)

    for side, lid, brow in zip((-1, 1), pose['lids'], pose['brows']):
        x, y, z = .42 * side, -.88, 2.66
        if lid is None:
            roll([(x - .2, y - .1, z - .06), (x - .1, y - .2, z + .1), (x + .1, y - .2, z + .1), (x + .2, y - .1, z - .06)], [.045, .05, .05, .045], black)
        else:
            dx, dz = pose['look']
            ball((x, y, z), .25, nail)
            ball((x + dx, y - .2, z + dz), .125, black)
            ball((x + dx + .04, y - .315, z + dz + .06), .035, nail)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=.275, location=(x, y, z), rotation=(-.55 + lid * 1.6, .12 * side, 0))
            cap = bpy.context.object
            mesh = bmesh.new()
            mesh.from_mesh(cap.data)
            bmesh.ops.delete(mesh, geom=[v for v in mesh.verts if v.co.z < .06], context='VERTS')
            mesh.to_mesh(cap.data)
            mesh.free()
            cap.data.materials.append(grey)
            for face in cap.data.polygons:
                face.use_smooth = True
            cap.modifiers.new('thick', 'SOLIDIFY').thickness = .05
        inner, middle, outer = brow
        roll([(x - .2 * side, y - .05, z + inner), (x, y - .1, z + middle), (x + .2 * side, y - .05, z + outer)], [.045, .06, .045], hair)
        ball((.74 * side, -.72, 2.25), .17, ear, (1, .35, .7), (0, 0, .6 * side))
    mouth = MOUTHS[pose['mouth']]
    roll(mouth, [.03] + [.042] * (len(mouth) - 2) + [.03], black)
    roll(*trunk(pose['trunk']), clay(TRUNK))


def aim(o, at, target):
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(target) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def render(name, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    devices = bpy.context.preferences.addons['cycles'].preferences
    if sys.platform == 'darwin':
        devices.compute_device_type = 'METAL'
        devices.get_devices()
        s.cycles.device = 'GPU'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = 48, True, 6
    s.render.resolution_x, s.render.resolution_y = int(HEIGHT * 1.3), HEIGHT
    s.render.film_transparent, s.render.image_settings.color_mode = True, 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('world')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .62

    bpy.ops.mesh.primitive_plane_add(size=60)
    bpy.context.object.is_shadow_catcher = True
    for at, target, size, power, colour in (((-6.5, -7, 9), (0, 0, 1.5), 4, 760, '#FFF6EA'), ((5.5, -5, 4), (0, 0, 1.5), 5, 200, '#FFFFFF'),
                                            ((.5, 4, 7), (0, 0, 2.4), 2.5, 420, '#FFFFFF')):
        light = bpy.data.lights.new('light', 'AREA')
        light.size, light.energy, light.color = size, power, rgb(colour)[:3]
        aim(bpy.data.objects.new('light', light), at, target)
    elephant(POSES[name])
    lens = bpy.data.cameras.new('camera')
    lens.lens = 111 / 1.3
    s.camera = bpy.data.objects.new('camera', lens)
    aim(s.camera, (-.5, -15.5, 3.2), (-.02, 0, 1.86))
    s.render.filepath = str(Path(out).resolve() / f'{name}.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    for pose in sys.argv[2:] or POSES:
        render(pose, sys.argv[1])

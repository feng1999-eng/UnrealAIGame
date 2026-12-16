"""Shared stage space (metres, +Y up, +Z downrange) and shot timings."""
from math import sin, cos, pi

FPS, DURATION = 30, 12
RELEASE, HIT = 5.48, 6.94
TARGET = (0., 1.52, 18.)
CORE = (-.265, 2.83, .04)
SHOULDER = (-.207, 1.447, .022)
ELBOW = (-.284, 1.79, .05)
SUPPORT = (.177, 1.367, -.063)
HIPS = (0., .975, 0.)


def smooth(a, b, t):
    u = min(1., max(0., (t-a)/(b-a)))
    return u*u*(3-2*u)


def mix(a, b, s):
    return tuple(x+(y-x)*s for x,y in zip(a,b))


def angles(t):
    draw = smooth(4.18, 5.03, t) - smooth(5.03, 5.48, t)
    swing = smooth(5.02, 5.72, t) - smooth(10.43, 11.91, t)
    recover = smooth(5.73, 6.72, t) - smooth(10.43, 11.91, t)
    bend = smooth(5.02, 5.32, t) - smooth(5.32, 5.68, t)
    return (-.21*draw+.47*swing-.34*recover, -.39*draw+.38*swing-.24*recover,
            -.61*draw+1.79*swing-.14*recover, -.47*draw-.44*bend+.12*swing,
            -.72*draw+1.32*swing-.77*recover)


def rotate_x(p, center, a):
    x, y, z = (v-o for v,o in zip(p,center))
    return (p[0], center[1]+y*cos(a)-z*sin(a), center[2]+y*sin(a)+z*cos(a))


def hand(t):
    lean, twist, shoulder, elbow, _ = angles(t)
    p = rotate_x(rotate_x(CORE, ELBOW, elbow), SHOULDER, shoulder)
    x,y,z = rotate_x(p,HIPS,lean)
    return (x*cos(twist)+z*sin(twist), y, z*cos(twist)-x*sin(twist))


def projectile(t):
    if t <= RELEASE:
        return hand(t)
    if t >= HIT:
        return TARGET
    u = (t-RELEASE)/(HIT-RELEASE)
    x,y,z = mix(hand(RELEASE), TARGET, u*(.8+.2*u))
    return (x-.45*sin(u*pi), y+.61*sin(u*pi), z)


def shot(t):
    """One continuous follow shot; no jump across the line of action."""
    a = smooth(3.2, 5.22, t)
    camera = (-7.32*sin(a*1.48)+.12, 1.055+.29*a, 6.96*cos(a*1.48)+.82*a)
    aim = mix((-.19,1.765,0.), (0.,1.59,.52), a)
    if t > 5.1:
        q = projectile(t)
        lock = smooth(5.10,5.87,t)
        aim = mix(aim, (q[0],q[1]-.08,q[2]+.7), lock)
        camera = mix(camera, (-6.68,1.33,q[2]-2.86), lock)
    if t > 6.27:
        dolly = smooth(6.38,7.52,t)
        orbit = smooth(7.18,11.74,t)
        wide = (-16.75*cos(.67*orbit), 3.33+orbit*4.6, 7.85-7.62*orbit)
        camera = mix(camera, wide, dolly)
        aim = mix(aim,(0.,2.95,18.),dolly)
        shake = smooth(6.92,6.99,t)*(1.-smooth(7.,7.64,t))
        camera = (camera[0]+.138*shake*sin(t*59.),camera[1]+.109*shake*cos(t*72.),camera[2])
    if t >= 10.23:
        come_back = smooth(10.23,12.,t)
        camera = mix((-1.83,1.15,4.92),(.12,1.055,6.96),come_back)
        aim = mix((.0,1.07,.15),(-.19,1.765,0.),come_back)
    return camera, aim


def region(x, y, z):
    """Classify each disconnected piece in bind space before Blender adds UVs."""
    if y > 2.05 or (x < -.182 and y > 1.36):
        return 3 if y >= 1.75 else 2
    if x > .155 and z > -.11 and .80 < y < 1.39:
        return 4
    if y > 1.0:
        return 1
    return 0


def group_ids(data):
    # Lofted pieces have independent, contiguous index ranges. One weight
    # per piece keeps buttons, mask and fingers rigid during the throw.
    indices, pos = data["indices"], data["pos"]
    result = []
    start, end = 0, -1
    for i in range(0,len(indices),3):
        end = max(end,*indices[i:i+3])
        if i+3 == len(indices) or min(indices[i+3:i+6])>end:
            count = end-start+1
            center = [sum(pos[start*3+j:(end+1)*3:3])/count for j in range(3)]
            result.extend([region(*center)]*count)
            start = end+1
    assert len(result) == len(pos)//3
    return result

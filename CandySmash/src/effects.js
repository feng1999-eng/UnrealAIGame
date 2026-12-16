import * as T from 'three'
import {
  V,
  TAU,
  clamp,
  smooth,
  tint,
  pulse,
  random,
  transparent,
  simpleVertex,
  mesh,
  light,
  grid,
  sparkles
} from './graphics.js'
import { lollipop, bonbon } from './sweets.js'

const DROP = 1.68
export const HIT = 2.1
export const LOOP = 4.8
export const stages = [
  { start: 0, pose: 1.34 },
  { start: DROP, pose: HIT - 0.055 },
  { start: HIT, pose: HIT + 0.16 },
  { start: HIT + 0.92, pose: HIT + 1.58 }
]
const pink = 0xff188c,
  peach = 0xff5954,
  blue = 0x40baff,
  gold = 0xffb518,
  purple = 0xcd37ff
const colors = [pink, gold, blue, peach, purple]
const twinkles = colors.map(tint)
const sin = Math.sin,
  cos = Math.cos
const s = smooth
const out = (t) => 1 - (1 - clamp(t)) ** 3

const brush = `
  float hash(float x){ return fract(sin(x*12.341)*4337.231); }
  float noise(float x){
    float i = floor(x), f = fract(x);
    return mix(hash(i),hash(i+1.),f*f*(3.-2.*f));
  }
  vec3 enamel(vec3 dye, float v, float u, float speed){
    float t = v + .075*sin(6.*u+speed*.39);
    float stroke = noise(t*7. + .51*noise(u*9.-speed*.53));
    vec3 c = mix(dye * vec3(.64,.36,.73),dye,smoothstep(.03,.45,t));
    c = mix(c,vec3(1.,.98,.88),.44*smoothstep(.31,.88,t));
    c += .17*stroke + .13*smoothstep(.75,.82,stroke);
    c += vec3(.32,.36,.38)*(1.-smoothstep(.008,.038,abs(t-.78)));
    c += vec3(.15,.14,.19)*(1.-smoothstep(0.,.022,abs(t-.21)));
    return c;
  }
`

// The centerline and cross-section are both in world space. The shader cuts
// a serrated tip inside this strip, leaving room for a soft rim of light.
function ribbon(scene, hex, order, steps = 84) {
  const geo = grid(steps, 1)
  const uniforms = { dye: { value: tint(hex) }, alpha: { value: 1 }, clock: { value: 0 } }
  const obj = mesh(
    scene,
    geo,
    new T.ShaderMaterial({
      ...transparent,
      uniforms,
      vertexShader: simpleVertex,
      fragmentShader: `
      varying vec2 st;
      uniform vec3 dye;
      uniform float alpha, clock;
      ${brush}
      void main(){
        float u = st.x, v = st.y*2.-.5;
        float flow = u*13.-clock*2.;
        v += .03*sin(flow) + (noise(flow)-.5)*.044;
        float core = min(v,1.-v);
        float rip = noise(6.*v+sin(u*8.)*.25);
        float barb = 1.-smoothstep(.0,.14,abs(v-.27+.09*sin(6.*u)));
        float a = smoothstep(-.035,.028, core);
        a *= smoothstep(-.006,.013,u-(.28*barb+.08*rip)*pow(1.-u,2.));
        a *= 1.-smoothstep(.973,1.,u);
        float aura = max(0., 1.-abs(v-.5));
        vec3 c = enamel(dye,v,u,clock*3.);
        c += vec3(.88,.77,.54)*(.43*pow(u,5.)+.45*(1.-smoothstep(0.,.05,core)));
        gl_FragColor = vec4(mix(dye,c,a),alpha*max(a,.57*aura*aura*smoothstep(0.,.23,u)));
      }`
    }),
    order
  )
  obj.frustumCulled = false
  const pos = geo.attributes.position
  const p = V(),
    axis = V()
  return (time, alpha, sample) => {
    obj.visible = alpha > 0.002
    if (!obj.visible) return
    uniforms.alpha.value = clamp(alpha)
    uniforms.clock.value = time
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const w = sample(u, p, axis)
      pos.setXYZ(2 * i, p.x - w * axis.x, p.y - w * axis.y, p.z - w * axis.z)
      pos.setXYZ(2 * i + 1, p.x + w * axis.x, p.y + w * axis.y, p.z + w * axis.z)
    }
    pos.needsUpdate = true
  }
}

function pinwheel(scene) {
  const uniforms = { time: { value: 0 }, power: { value: 0 } }
  const disc = mesh(
    scene,
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      ...transparent,
      uniforms,
      vertexShader: simpleVertex,
      fragmentShader: `
      varying vec2 st;
      uniform float time, power;
      ${brush}
      void main(){
        vec2 p = st*2.-1.;
        float r = length(p);
        float theta = atan(p.y,p.x)+3.55*pow(r,.82) - time;
        float k = theta * .95492966;
        float i = mod(floor(k),6.), v = fract(k);
        float wave = sin(theta*3.-r*8.+time);
        float tip = .683+.251*v+.033*wave + .046*noise(8.*v);
        float a = 1.-smoothstep(tip-.035,tip+.006,r);
        float edge = min(v,1.-v);
        a *= smoothstep(-.05,.018+max(0.,r-.58)*.42,edge);
        vec3 dye = vec3(1.,.067,.49);
        if(i==1. || i==4.) dye = vec3(1.,.71,.055);
        if(i==3.) dye = vec3(.19,.68,1.);
        if(i==5.) dye = vec3(.85,.13,.75);
        vec3 c = enamel(dye,v,r,-time);
        c *= .65+.35*smoothstep(.0,.22,edge);
        c += vec3(.26,.32,.32)*(1.-smoothstep(.013,.07,abs(v-.14)));
        c += vec3(.32,.19,.13)*(1.-smoothstep(.0,.8,r));
        c += .26*(1.-smoothstep(.008,.04,abs(r-tip+.08)));
        float haze = 1.-smoothstep(.45,.94,r);
        gl_FragColor = vec4(mix(vec3(.88,.09,.28),c,a),power*max(.91*haze,a));
      }`
    }),
    3
  )
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.052
  return (t, power, r) => {
    disc.visible = power > 0.002
    disc.scale.setScalar(r)
    uniforms.time.value = t
    uniforms.power.value = power
  }
}

function eddies(scene, sparks) {
  const disk = pinwheel(scene)
  const rings = Array.from({ length: 17 }, (_, i) => {
    const color = [gold, pink, pink, blue, gold, pink, peach, purple, pink][i % 9]
    return { color: tint(color), draw: ribbon(scene, color, 4 + (i % 3), 54) }
  })
  return (t, charge, afterglow, gather) => {
    const age = t - HIT
    const spin = 3.1 * age + 2.6 * out(age / 1.1)
    const size = (0.55 + 0.45 * out((age - 0.22) / 0.65)) * (1 - 0.45 * s(t, LOOP - 0.57, LOOP - 0.02))
    disk(spin, afterglow, size * 4.28)
    rings.forEach(({ color, draw }, i) => {
      const flat = i < 9
      const k = flat ? i : i - 9
      const fine = k >= 5
      const lift = flat ? 0 : 0.47 + (k % 5) * 0.87
      const flash = flat ? pulse(age, 0.01, 0.09, 0.25, 0.86) * 0.38 : 0
      const power = Math.max(charge, flat ? afterglow : afterglow * 0.48, flash)
      const phase =
        TAU * k * 0.417 + (t * 2.85 + s(t, 0, 1.65) * 1.7) * (flat ? 1 : 0.85) + (age > 0 ? spin * 0.61 : 0)
      const span = (flat ? 2.23 : 3.83) * (1 + 0.33 * sin(k * 5.66))
      const radius =
        (flat ? 3.74 + 0.56 * sin(1.4 * k) : 3.91 - lift * 0.49) *
        (age > 0 ? 1.08 * size + 0.18 * flash : 0.68 + 0.37 * charge)
      draw(t, power * (fine ? 0.88 : 0.97), (u, p, across) => {
        const a = phase + (u - 1) * span
        const tear = flat && !fine && u > 0.52 && u < 0.79 ? (u - 0.52) * 1.42 : 0
        const r = radius + (flat ? 0.4 : 0.87) * (1 - u) + 0.14 * sin(4 * a + k) + 0.47 * tear
        const y = flat
          ? 0.11 + 0.085 * sin(3 * a + k) + 0.17 * u * u
          : lift + (u - 0.37) * 1.49 + 0.24 * sin(k + 4 * u)
        p.set(r * cos(a), y, -r * sin(a))
        if (gather > 0) p.lerp(peak, gather * (0.56 + 0.44 * u))
        if (flat) across.set(cos(a), 0.14 + 0.22 * sin(a * 2), -sin(a))
        else across.set(0.5 * cos(a), 0.84, -0.5 * sin(a))
        if (u === 1)
          sparks.add(p.x, p.y + 0.03, p.z, 0.32, 0.21, 0.15, color, power * (0.82 + 0.32 * sin(t * 17 + k)))
        return (
          tear +
          (fine ? 0.048 : flat ? 0.64 : 0.35) *
            (flat ? 0.78 + flash * 0.48 : 0.88) *
            Math.pow(sin(Math.PI * u), 0.66) *
            (0.66 + 0.48 * u + 0.18 * sin(12 * u + k)) *
            (fine ? 1 : power)
        )
      })
    })
  }
}

// The center of the hammer rises above the grip, settles briefly, then
// accelerates down. All ribbons sample this same arc, including when paused.
const LANDING_Y = 1.17
const peak = V(1.28, 5.43, -1.06)
function dropPoint(f, p) {
  return p.set(
    peak.x * (1 - f) + 1.12 * sin(Math.PI * f),
    peak.y - (peak.y - LANDING_Y) * f,
    peak.z + (0.16 - peak.z) * f + 0.54 * sin(Math.PI * f)
  )
}

function poseHammer(root, head, t, f) {
  const age = t - HIT
  const lift = s(t, 0.09, 1.44)
  const raise = s(age, 0.34, 1.08)
  const scale = s(t, 0, 0.24) * (1 - s(age, 0.43, 1.03))
  const squash = pulse(age, 0, 0.04, 0.075, 0.21)
  const pos = root.position
  dropPoint(f, pos)
  if (t < DROP) {
    pos.x -= 0.96 * (1 - lift) - 0.9 * sin(Math.PI * lift)
    pos.y -= (peak.y - 1.78) * (1 - lift)
    pos.z += 2.13 * (1 - lift)
  }
  pos.y += 1.82 * raise - 0.13 * squash
  pos.x += 1.27 * raise
  pos.z -= 0.68 * raise
  root.visible = scale > 0.001
  root.scale.set(1 + 0.062 * squash, 1 - 0.112 * squash, 1 + 0.062 * squash).multiplyScalar(scale)
  const tilt = -0.54 + 0.33 * lift - 0.24 * f
  const grip = 0.42 + 2.04 * lift - 2.34 * f + 0.48 * raise
  root.rotation.set(tilt, 0, grip, 'ZXY')
  head.rotation.z = -2.86 * lift - 1.58 * f - 2.2 * raise
  return scale
}

function descent(scene, sparks) {
  // Colour, offset across the stroke, width, relative length.
  const bands = [
    [pink, 0, 2.16, 1],
    [blue, 0.59, 0.81, 0.95],
    [gold, -0.08, 0.88, 1],
    [pink, -0.77, 0.45, 0.92],
    [pink, 1.07, 0.52, 0.84],
    [0xfff0b4, 0.27, 0.07, 0.96],
    [0xff68c4, -1.13, 0.096, 0.9],
    [blue, 1.42, 0.16, 0.72],
    [gold, 1.16, 0.083, 0.78],
    [pink, 1.53, 0.096, 0.86],
    [gold, -1.35, 0.056, 0.76],
    [0xffcfed, 0.7, 0.038, 0.95]
  ].map(([color, offset, width, length], i) => ({
    draw: ribbon(scene, color, 4 + Math.min(i, 5)),
    offset,
    width,
    length
  }))
  const glow = Array.from({ length: 4 }, () => light(scene, pink, 1.86, false, 2))
  return (t, f) => {
    const tail = s(t, HIT, HIT + 0.115)
    const power = s(f, 0, 0.2) * (1 - tail)
    bands.forEach(({ draw, offset, width, length }, i) => {
      draw(t, power, (u, p, across) => {
        const k = f * (1 - length * (1 - u) * (1 - tail))
        dropPoint(k, p)
        across.set(peak.y - LANDING_Y, -peak.x + Math.PI * 1.12 * cos(Math.PI * k), 0).normalize()
        p.addScaledVector(across, (offset + 0.15 * sin(9 * u + i)) * (1.18 - 0.72 * u ** 3))
        p.y += (1 - u) * (0.2 + 0.7 * sin(i * 4.2) ** 2) * f
        p.z -= 0.76 * s(u, 0.61, 1)
        if (u < 0.92 && (Math.round(u * 84) + i) % 31 === 0 && i > 3)
          sparks.add(p.x, p.y, p.z, 0.23, 0.31, u, twinkles[i % 3], power * 0.88)
        return width * sin(Math.PI * u * 0.96) ** 0.76 * (0.57 + 0.62 * u + 0.16 * cos(11 * u + i))
      })
    })
    glow.forEach((m, i) => {
      dropPoint(f * (1 - 0.27 * i * (1 - tail)), m.position)
      m.setPower(0.69 * power)
    })
  }
}

// Jagged tapered cuts, with a shorter incandescent line in each fissure.
function fissures(scene, rng) {
  const pos = [],
    uv = [],
    index = []
  function cut(x, z, a, len, w, branch) {
    const n = branch ? 4 : 12
    let previous
    for (let j = 0; j <= n; j++) {
      const r = (1 - j / n) * w
      const h = rng() * 0.016
      const next = pos.length / 3
      pos.push(x - sin(a) * r, 0.025 + h, z + cos(a) * r, x + sin(a) * r, 0.025 + h, z - cos(a) * r)
      uv.push(0, j / n, 1, j / n)
      if (j) {
        index.push(previous, previous + 1, next, previous + 1, next + 1, next)
        if (!branch && j < n - 1 && rng() > 0.55) {
          cut(x, z, a + (rng() > 0.5 ? 1 : -1) * (0.41 + rng()), len * (0.1 + 0.21 * rng()), r * 0.48, true)
        }
      }
      previous = next
      const b = a + (rng() - 0.5) * 1.32
      x += (len / n) * cos(b)
      z += (len / n) * sin(b)
    }
  }
  for (let i = 0; i < 21; i++)
    cut(0, 0, (TAU * (i + 0.45 * rng())) / 21, 4.3 + rng() * 2.11, 0.138 + 0.113 * rng(), false)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const uniforms = { age: { value: 0 } }
  const cracks = mesh(
    scene,
    geo,
    new T.ShaderMaterial({
      ...transparent,
      uniforms,
      vertexShader: simpleVertex,
      fragmentShader: `
      varying vec2 st;
      uniform float age;
      void main(){
        float v = abs(st.x-.5)*2.;
        float fire = 1.-smoothstep(.31,1.24,age+.36*st.y);
        vec3 c = mix(vec3(.12,.018,.092),vec3(.88,.21,.31),smoothstep(.7,.94,v));
        c += vec3(1.2,.27,.12)*(1.-smoothstep(.03,.22,v))*fire;
        gl_FragColor = vec4(c,1.-smoothstep(.57,1.18,age));
      }`
    }),
    1
  )
  return (age) => {
    cracks.visible = age > 0 && age < 1.18
    cracks.scale.setScalar(out(age / 0.15))
    uniforms.age.value = age
  }
}

// The contact flare stays anchored to the floor even when the hammer lifts.
function contact(scene) {
  const uniforms = { t: { value: 0 }, intensity: { value: 0 } }
  const obj = mesh(
    scene,
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      ...transparent,
      uniforms,
      vertexShader: simpleVertex,
      fragmentShader: `
      varying vec2 st;
      uniform float t, intensity;
      ${brush}
      void main(){
        vec2 p = st*2.-1.;
        float r = length(p), a = atan(p.y,p.x);
        float u = 30.*(a/6.2831853+.5);
        float blade = max(0.,1.-abs(fract(u)-.5)*2.);
        float tip = .47 + .36*blade*blade*(.64+.36*sin(t*13.+floor(u)*4.7));
        float hot = 1.-smoothstep(tip-.13,tip+.004,r);
        float shards = 1.-smoothstep(.69,.72,r-.19*blade*noise(floor(u)));
        float rim = 1.-smoothstep(.011,.059,abs(r-.57-.05*sin(a*3.+4.*t)));
        float core = 1.-smoothstep(.13,.57,r);
        vec3 col = mix(vec3(1.,.11,.16),vec3(1.,.64,.04),hot);
        col += vec3(.31,.42,.68)*(core+.61*hot+.47*rim);
        float opacity = .76*hot+.28*shards+.89*rim+.55*core;
        gl_FragColor = vec4(col,clamp(opacity,0.,1.)*intensity);
      }`
    }),
    5
  )
  obj.rotation.x = -Math.PI / 2
  obj.position.set(0, 0.068, 0.16)
  return (age, fire) => {
    obj.scale.setScalar(3.39 * out(age / 0.17))
    obj.visible = fire > 0.002
    uniforms.t.value = age
    uniforms.intensity.value = fire
  }
}

function burst(scene, sparks, rng) {
  const flash = contact(scene)
  const cracks = fissures(scene, rng)
  const shock = light(scene, 0xff3878, 6.2, true, 0)
  const core = light(scene, 0xffa322, 3.8, false, 10)
  const white = light(scene, 0xffef98, 2.16, false, 11)
  core.position.set(0, 0.38, 0.6)
  white.position.set(0, 0.073, 0.68)
  const ring = Array.from({ length: 12 }, (_, i) => ribbon(scene, [pink, 0xfff886, gold, pink][i % 4], 6, 44))
  const rays = Array.from({ length: 46 }, (_, i) => {
    const a = i * 2.399
    const rear = sin(a) < 0
    const tall = i < 16
    const color = [gold, pink, 0xffe343, peach, blue, pink, 0xffb620][i % 7]
    const h = rear ? (tall ? 3.25 + rng() * 2.46 : 0.67 + rng() * 2.69) : 0.3 + rng() * 1.48
    const r = (tall ? 2.9 : 1.5) + rng() * 2.9
    const tip = V(cos(a) * r, h, sin(a) * r * 0.83)
    const axis = V(-sin(a), 0.26, cos(a)).normalize()
    const width = (tall ? 1.54 + rng() * 1.43 : 0.41 + rng() * 0.67) * (rear ? 1 : 0.63)
    return {
      tip,
      axis,
      width,
      color: tint(color),
      draw: ribbon(scene, color, 6, 80),
      inner: i < 22 && i % 3 !== 1 ? ribbon(scene, 0xffdf4b, 7, 65) : null
    }
  })
  // Chunks of paving separate on impact, bounce once, and settle into the dust.
  const stones = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
    66
  )
  stones.frustumCulled = false
  scene.add(stones)
  const transform = new T.Object3D()
  const rubble = Array.from({ length: stones.count }, (_, i) => {
    const a = i * 2.399,
      d = 0.96 + rng() * 1.63
    stones.setColorAt(i, new T.Color([0xc63473, 0x793f53, 0xcf7783, 0xd66499][i % 4]))
    return { x: cos(a), z: sin(a), d, r: 0.045 + rng() ** 2 * 0.272, speed: rng() * 5.6 + 1.5 }
  })
  return (age) => {
    cracks(age)
    const fire = pulse(age, 0, 0.035, 0.22, 0.67)
    flash(age, fire)
    const boom = out(age / 0.22)
    shock.setPower(0.76 * fire)
    core.setPower(0.81 * fire)
    white.setPower(age < 0 ? 0 : 0.53 * fire + 1.64 * (1 - s(age, 0.054, 0.16)))
    ring.forEach((draw, i) => {
      const f = clamp(age / (i % 2 ? 0.45 : 0.58))
      const p = i * 2.399 + f
      const r = (3.9 + (i % 4) * 0.61) * out(f)
      draw(age, pulse(f, 0, 0.12, 0.42, 1), (u, q, v) => {
        const a = p + u * 1.94
        const d = r + 0.13 * sin(7 * u + i)
        q.set(cos(a) * d, 0.14 + 0.23 * sin(u * 3.14), sin(a) * d)
        v.set(cos(a), 0.29, sin(a))
        return (0.49 + 0.25 * cos(i)) * (1 - f * 0.83) * sin(Math.PI * u)
      })
    })
    rays.forEach(({ tip, axis, width, color, draw, inner }, i) => {
      const size = boom * (0.96 + 0.16 * s(age, 0.18, 0.54))
      const power = fire
      const spike = (u, p, v) => {
        const f = 1 - u
        v.copy(axis)
        p.copy(tip).multiplyScalar(size * (0.04 + f))
        p.y += 0.09
        const notch = u > 0.41 && u < 0.62 ? 0.1 : 0
        p.addScaledVector(v, width * size * (notch * 0.41 + 0.06 * sin(3 * f)))
        return width * size * (0.002 + u * 0.95 - notch) * (1 - s(age, 0.16, 0.68))
      }
      draw(age, power, spike)
      if (inner) inner(age, power, (u, p, v) => 0.33 * spike(0.22 + u * 0.78, p, v))
      if (i % 3 === 0) {
        sparks.add(tip.x * size, tip.y * size, tip.z * size, 0.35, 0.33, i, color, power)
      }
    })
    stones.visible = age > 0 && age < 1.01
    if (stones.visible) {
      rubble.forEach(({ x, z, d, r, speed }, i) => {
        const reach = d + speed * 0.45 * (1 - Math.exp(-age * 5))
        const t = age - speed / 11
        const lift = t < 0 ? age * (speed - 11 * age) : Math.max(0, t * (speed * 0.31 - 11 * t))
        transform.position.set(reach * x, r * 0.36 + lift, reach * z)
        transform.scale.set(r, r * 0.64, r * 1.48).multiplyScalar(1 - s(age, 0.54, 1.01))
        transform.rotation.set(i + lift * 2, x, age * speed)
        transform.updateMatrix()
        stones.setMatrixAt(i, transform.matrix)
      })
      stones.instanceMatrix.needsUpdate = true
    }
  }
}

function confetti(scene, sparks, rng) {
  const candy = Array.from({ length: 25 }, (_, i) => {
    const color = [gold, pink, blue, pink, gold, pink, 0xff6828, purple, blue][i % 9]
    const obj = bonbon(scene, [0, 2, 1, 0, 0, 1, 2, 1, 0][i % 9], color)
    const glow = light(scene, color, 1, false, 3)
    const shadow = light(scene, 0, 0.76, true, 0)
    const scale = (0.158 + rng() * 0.125) * (i > 12 ? 0.69 : 1)
    const a = i * 2.399
    return {
      obj,
      glow,
      shadow,
      scale,
      color: tint(color),
      a,
      r: 3.41 + rng() * 1.41,
      v: 3.38 + rng() * 4.46,
      tilt: rng() - 0.5
    }
  })
  const bits = Array.from({ length: 255 }, (_, i) => ({
    k: rng(),
    a: TAU * rng(),
    v: 2.35 + rng() * 9.3,
    r: 0.63 + rng() * 5.5,
    h: rng() * 5.83,
    c: twinkles[i % 5],
    w: rng() ** 4 * 0.43 + 0.041
  }))
  const pathPoint = V()
  return (t, f, charge, afterglow, gather) => {
    const age = t - HIT
    const smash = pulse(age, 0, 0.105, 0.61, 1.19)
    const falling = s(f, 0, 0.19) * (1 - s(f, 0.83, 1))
    candy.forEach(({ obj, glow, shadow, scale, color, a, r, v, tilt }, i) => {
      const orbit = i < 8 ? Math.max(charge, afterglow) : 0
      const alpha = Math.max(orbit, smash)
      obj.visible = glow.visible = shadow.visible = alpha > 0.002
      if (!obj.visible) return
      const p = obj.position
      const phase = a + 1.75 * t + 0.4 * sin(t * 3 + a) + 0.28
      const height = 0.54 + ((i * 1.93) % 4.28)
      const d = r * (age > 0 ? 1.04 : 1.18 - height * 0.138)
      p.set(d * cos(phase), height + 0.23 * sin(4 * t + i), -d * sin(phase))
      if (age > 0) p.y *= 0.68
      else p.lerp(peak, gather * 0.91)
      if (smash > 0) {
        const b = age - v / 9.8
        const y = b < 0 ? (v - 9.8 * age) * age : Math.max(0, b * (v * 0.42 - 9.8 * b))
        const dist = r * (0.08 + 1.02 * out(age / 0.29))
        pathPoint.set(dist * cos(a), scale + y, dist * sin(a))
        p.lerp(pathPoint, 1 - s(age, 0.61, 1.19))
      }
      p.y = Math.max(0.24, p.y)
      const radius = scale * alpha * (1 + smash * 0.35)
      obj.scale.setScalar(radius)
      obj.rotation.set(
        -0.44 + tilt * 0.66 + smash * sin(age * 7 + i),
        sin(phase) * 0.63,
        tilt * 1.38 + 0.35 * sin(t * 2 + a) + age * smash * 6
      )
      glow.position.copy(p)
      glow.scale.setScalar(radius * 3.1)
      glow.setPower(alpha * 0.66)
      shadow.position.set(p.x, 0.018, p.z)
      shadow.setPower((alpha * 0.48) / (1 + p.y))
      sparks.add(
        p.x - radius * 0.5,
        p.y + radius * 0.64,
        p.z + radius * 0.72,
        radius * 1.6,
        radius * 1.3,
        tilt,
        color,
        alpha * (0.6 + 0.52 * sin(a + 12 * t))
      )
    })
    bits.forEach(({ k, a, v, r, h, c, w }, i) => {
      const glint = 0.28 + 0.72 * sin(t * v + a) ** 4
      if (i < 50) {
        const u = (k + 0.14 * t) % 1
        sparks.add(
          9 * cos(a),
          u * 6.5,
          6 * sin(a),
          w * 0.56,
          w * 0.64,
          a,
          c,
          0.46 * glint * sin(Math.PI * u) * pulse(t, 0, 0.25, LOOP - 0.3, LOOP)
        )
      }
      if (i < 160 && (charge > 0 || afterglow > 0)) {
        const u = (k + 0.41 * t) % 1
        const phi = a + t * 2.68
        const d = charge > 0 ? r * 0.85 * (1 - 0.36 * u) : r * 0.84
        const y = charge > 0 ? u * h : 0.15 + u * h * 0.49
        pathPoint.set(d * cos(phi), y, -d * sin(phi)).lerp(peak, gather)
        sparks.add(
          pathPoint.x,
          pathPoint.y,
          pathPoint.z,
          w,
          w * (1 + k),
          0.3 * sin(phi),
          c,
          glint * sin(Math.PI * u) * Math.max(charge, afterglow)
        )
      }
      if (i < 100 && falling > 0) {
        dropPoint(f * (1 - k), pathPoint)
        pathPoint.x += (r - 3.5) * 0.66
        pathPoint.y += 0.23 * (h - 2.9)
        pathPoint.z += 0.82 * cos(a)
        sparks.add(pathPoint.x, pathPoint.y, pathPoint.z, w, w * (1.6 + 3 * f), -0.34, c, falling * glint)
      }
      if (age > 0 && age < 1.17) {
        const y = (v - 9.4 * age) * age
        const d = r * (0.28 + out(age / 0.57))
        const light = pulse(age, 0, 0.043, 0.39, 1.17) * s(y, 0, 0.14)
        const angle = Math.atan2(y - d * sin(a) * 0.54, d * cos(a))
        const tail = i % 3 === 1 ? 1 : 1.1 + 6 * (1 - s(age, 0.09, 0.42))
        sparks.add(d * cos(a), y + 0.21, d * sin(a), w * tail, w * 0.71, angle, c, light * (glint + 0.21))
      }
    })
  }
}

// Faceted sugar splinters are one instanced draw, with short arcs during
// charge and longer ballistic flights on impact.
function splinters(scene, rng) {
  const shape = new T.OctahedronGeometry(1)
  const count = 72
  const shards = new T.InstancedMesh(
    shape,
    new T.MeshStandardMaterial({
      flatShading: true,
      roughness: 0.23,
      metalness: 0.11,
      emissive: 0x451021
    }),
    count
  )
  shards.frustumCulled = false
  scene.add(shards)
  const candyColors = [0xff1584, 0xff3daf, 0xffcc27, 0xff177c, 0x5adfff, 0xff6784]
  const paths = Array.from({ length: count }, (_, i) => {
    shards.setColorAt(i, new T.Color(candyColors[i % 6]))
    return { a: i * 2.399, k: rng(), r: 2.45 + 2.71 * rng(), size: 0.052 + 0.104 * rng(), v: 2.8 + 7 * rng() }
  })
  const pivot = new T.Object3D()
  return (t, charge, afterglow) => {
    const age = t - HIT
    const fire = pulse(age, 0, 0.079, 0.51, 0.78)
    const orbit = Math.max(charge, afterglow)
    shards.visible = orbit + fire > 0.001
    if (!shards.visible) return
    const flying = age > 0 && age < 0.78
    shards.count = flying ? count : 23
    for (let i = 0; i < shards.count; i++) {
      const { a, k, r, size, v } = paths[i]
      const f = (k + t * 0.83) % 1
      const angle = flying ? a : a + t * 2.8 + k
      const d = flying ? r * out(age / 0.36) : (3.7 + k * 0.93) * (0.84 + 0.16 * orbit)
      const lift = age * (v - 9.4 * age)
      const y = flying ? Math.max(0, lift) : 0.85 * sin(Math.PI * f)
      const spin = flying ? age * v : f * 3.1
      const strength = flying ? fire : orbit * 0.81 * sin(Math.PI * f) * (age < 0 ? 1 : s(age, 0.78, 1.07))
      const radius = size * strength
      pivot.position.set(d * cos(angle), y + 0.052, d * sin(angle))
      pivot.scale.set(radius * (1.73 + 1.3 * k), radius * 0.64, radius)
      pivot.rotation.set(k * 4 + spin, -angle, spin, 'YXZ')
      pivot.updateMatrix()
      shards.setMatrixAt(i, pivot.matrix)
    }
    shards.instanceMatrix.needsUpdate = true
  }
}

export function makeSpell(scene) {
  const rng = random(391)
  const sparks = sparkles(scene, 660)
  const { root, head } = lollipop(scene)
  const updateEddies = eddies(scene, sparks)
  const updateDrop = descent(scene, sparks)
  const updateBurst = burst(scene, sparks, rng)
  const updateCandy = confetti(scene, sparks, rng)
  const updateChips = splinters(scene, rng)
  const shadow = light(scene, 0, 2.32, true, 0)
  const glimmer = light(scene, 0xff8d25, 2.51, false, 2)
  const pool = light(scene, 0xff286c, 5.81, true, 1)
  const sun = new T.DirectionalLight(0xffe9cd, 2.1)
  sun.position.set(-4, 7, 2)
  scene.add(sun, new T.HemisphereLight(0xffe2e2, 0xff2776, 1.77))
  return (t) => {
    const age = t - HIT
    const f = clamp((t - DROP) / (HIT - DROP)) ** 1.95
    const charge = pulse(t, 0.045, 1.04, DROP - 0.12, DROP + 0.17)
    const gather = t < HIT ? s(t, DROP - 0.3, DROP + 0.14) : 0
    const afterglow = pulse(age, 0.4, 1.07, LOOP - HIT - 0.6, LOOP - HIT - 0.04)
    const scale = poseHammer(root, head, t, f)
    const pos = root.position
    shadow.position.set(pos.x, 0.013, pos.z)
    shadow.setPower((scale * 0.91) / (0.73 + pos.y * 0.35))
    glimmer.position.copy(pos)
    glimmer.setPower((0.52 + charge * (0.36 + gather * 1.12)) * scale)
    pool.setPower(afterglow * 1.25)
    updateEddies(t, charge, afterglow, gather)
    updateDrop(t, f)
    updateBurst(age)
    updateCandy(t, f, charge, afterglow, gather)
    updateChips(t, charge * (1 - gather), afterglow)
    sparks.flush()
  }
}

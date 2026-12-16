import * as T from 'three'
import { V, TAU, tint, group, mesh, grid } from './graphics.js'

const gold = 0xffb21b,
  rose = 0xff2378,
  violet = 0xb038eb
const glazeCache = new Map()

// Paint the highlights in view space. A broad bounce from the ground and
// narrow secondary reflections keep the coloured sugar readable in motion.
function glaze(hex, detail = 0) {
  const key = hex + ':' + detail
  if (glazeCache.has(key)) return glazeCache.get(key)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { dye: { value: tint(hex) }, detail: { value: detail } },
    vertexShader: `
      varying vec3 n, eye;
      varying vec2 st;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal;
        eye = -mv.xyz;
        st = uv;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      varying vec2 st;
      uniform vec3 dye;
      uniform float detail;
      void main() {
        vec3 N = normalize(n), V = normalize(eye);
        if(dot(N,V)<0.) N = -N;
        vec3 R = reflect(-V,N);
        float edge = pow(1.-max(0.,dot(N,V)), 2.7);
        float key = dot(N,normalize(vec3(-.53,.8,.38)));
        float gloss = max(0.,dot(R,normalize(vec3(-.55,.65,.66))));
        vec3 base = dye;
        float occlusion = 1.;
        if(detail == 1.){
          float v = st.y;
          occlusion = .56+.44*smoothstep(0.,.21,min(v,1.-v));
          base = mix(base,vec3(1.,.91,.84),.32*(1.-smoothstep(.019,.042,abs(v-.27))));
          base += .12*exp(-80.*pow(abs(v-.36),2.));
        }
        if(detail == 2.){
          float a = fract(st.x*3.+st.y*1.65);
          base = mix(base,vec3(1.,.99,.83),smoothstep(.67,.695,a)-smoothstep(.965,.99,a));
        }
        if(detail == 3.){
          float a = fract(st.x*3.+st.y*3.);
          base = mix(vec3(1.,.32,.12),base,smoothstep(.01,.19,a));
        }
        if(detail == 4.){
          float v = min(st.y,1.-st.y);
          base = mix(vec3(1.,.58,.28),base,smoothstep(.028,.047,v));
        }
        vec3 shade = base * vec3(.59,.29,.57) + vec3(.09,.012,.056);
        vec3 c = mix(shade,base,smoothstep(-.76,.53,key));
        c = mix(c, vec3(1.,.96,.9), .25*smoothstep(.4,1.,key));
        c += vec3(.5,.19,.07)*max(0.,-N.y-.14);
        c += vec3(.19,.43,.78)*max(0.,N.x-.37);
        c += .21*pow(gloss,7.) + .91*pow(gloss,84.);
        c += vec3(.65,.66,.87)*pow(max(0.,dot(R,normalize(vec3(.56,.14,.74)))),85.);
        c += vec3(1.,.84,.55)*.54*pow(max(0.,dot(R,normalize(vec3(.72,.8,-.5)))),16.);
        c += vec3(1.,.79,.75)*edge*.45;
        c *= occlusion;
        gl_FragColor = vec4(c,1.);
      }`
  })
  glazeCache.set(key, mat)
  return mat
}

function puff(parent, r, y, color, material = 0) {
  const ball = mesh(parent, new T.SphereGeometry(r, 32, 20), glaze(color, material))
  ball.position.y = y
  return ball
}

let starGeometry
export function star(parent, color = gold) {
  if (!starGeometry) {
    const s = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (TAU * i) / 10,
        r = i % 2 ? 0.47 : 0.84
      const x = -Math.sin(a) * r,
        y = Math.cos(a) * r
      if (!i) s.moveTo(x, y)
      else s.lineTo(x, y)
    }
    s.closePath()
    starGeometry = new T.ExtrudeGeometry(s, {
      depth: 0.18,
      bevelSize: 0.135,
      bevelThickness: 0.21,
      bevelSegments: 4
    })
    starGeometry.translate(0, 0, -0.09)
  }
  return mesh(parent, starGeometry, glaze(color))
}

function bow(parent) {
  const knot = group(parent)
  knot.position.set(0, 1.13, 0.42)
  for (const side of [-1, 1]) {
    const loop = grid(40, 20, (u, v) => {
      const a = Math.PI * u
      const w = (0.11 + 0.21 * Math.sin(a)) * (2 * v - 1)
      const x = Math.sin(a) * 0.83
      return V(
        side * (x - w * 0.3),
        0.32 * x + w,
        0.26 * Math.sin(2 * a) + 0.052 * Math.cos(4 * v * Math.PI) + 0.1 * x
      )
    })
    mesh(knot, loop, glaze(violet, 4))
    const tail = grid(24, 16, (u, v) => {
      const x = u * (1 - 0.23 * (1 - Math.abs(2 * v - 1)))
      return V(
        side * (0.16 + 0.66 * x + (v - 0.5) * 0.24),
        0.02 - 0.4 * x + (v - 0.5) * (0.22 + 0.19 * u),
        0.055 + 0.13 * Math.sin(5.7 * u) + 0.04 * Math.sin(6 * v)
      )
    })
    mesh(knot, tail, glaze(0x9824c9, 4))
  }
  puff(knot, 0.22, 0, 0xf150fa).scale.x = 1.14
  const gem = star(knot)
  gem.position.z = 0.19
  gem.scale.setScalar(0.175)
}

function handle(parent) {
  const shaft = mesh(parent, new T.CylinderGeometry(0.074, 0.108, 3.04, 24), glaze(gold, 3))
  shaft.position.y = 2.56
  for (const [y, r, height, color] of [
    [1.18, 0.19, 0.24, gold],
    [1.33, 0.185, 0.07, 0xffeb87],
    [1.42, 0.139, 0.07, rose],
    [1.5, 0.117, 0.06, gold],
    [3.31, 0.12, 0.11, gold],
    [3.66, 0.09, 0.64, 0xb72a88],
    [3.98, 0.12, 0.09, gold],
    [4.08, 0.14, 0.11, 0xffec6e]
  ]) {
    const part = puff(parent, r, y, color)
    part.scale.y = height / (2 * r) + 0.25
  }
  const pommel = star(parent)
  pommel.position.y = 4.22
  pommel.scale.setScalar(0.22)
}

// Each strand runs continuously from the front pole over the shoulder to
// the back pole. Separate normals along the seams give a real rolled edge.
export function lollipop(parent) {
  const root = group(parent)
  const head = group(root)
  const palette = [
    0xff2376, 0xff9e12, 0xffed9a, 0xff4797, 0x62cbff, 0xffefba, 0xff3166, 0xffbb22, 0xfffae5, 0xff59ac
  ]
  const strand = grid(96, 16, (u, v) => {
    const a = u * Math.PI
    const bump = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.64)
    const r = Math.sin(a)
    const twist = (TAU * v) / palette.length - 1.56 * a
    const radius = r * (1.115 + 0.145 * bump)
    return V(
      radius * Math.cos(twist),
      radius * Math.sin(twist),
      Math.cos(a) * (0.49 + 0.255 * Math.sqrt(r) * bump)
    )
  })
  palette.forEach((c, i) => {
    mesh(head, strand, glaze(c, 1)).rotation.z = (TAU * i) / palette.length
  })
  handle(root)
  bow(root)
  return { root, head }
}

let swirl
export function bonbon(parent, type, color) {
  if (type === 0) return star(parent, color)
  if (type === 1) return puff(parent, 1, 0, color, 2)
  const candy = group(parent)
  puff(candy, 1, 0, color).scale.z = 0.41
  if (!swirl) {
    const path = Array.from({ length: 90 }, (_, i) => {
      const r = (0.91 * i) / 89,
        a = r * 14.8
      return V(r * Math.cos(a), r * Math.sin(a), 0.39 * Math.sqrt(1 - r * r))
    })
    swirl = new T.TubeGeometry(new T.CatmullRomCurve3(path), 90, 0.096, 8)
  }
  mesh(candy, swirl, glaze(0xfff4d4))
  const stick = mesh(candy, new T.CylinderGeometry(0.088, 0.08, 1.64, 10), glaze(0xffdc91))
  stick.position.y = -1.68
  return candy
}

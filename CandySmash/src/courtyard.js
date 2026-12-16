import * as T from 'three'
import { mesh, group, tint, random } from './graphics.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const grain = `
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
    p3 += dot(p3, p3.yzx + 19.19);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p) {
    vec2 q = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),
               mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
  }
`

function pavement(parent) {
  const mat = new T.ShaderMaterial({
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      ${grain}
      void main() {
        vec2 a = p + vec2(.35,1.43);
        float fog = noise(a*.62) * .54 + noise(a*2.3)*.33 + noise(a*8.4)*.13;
        float grit = noise(a*35.);
        vec2 tiles = (a + (fog-.5)*.04 + (grit-.5)*.009) / 3.45;
        vec2 uv = fract(tiles);
        vec2 d = min(uv,1.-uv);
        float joint = min(d.x,d.y);
        float shade = hash(floor(tiles));
        vec3 col = mix(vec3(.51,.31,.33), vec3(.71,.48,.47), .39 + .64*(fog-.5) + .24*shade);
        col += (grit-.5)*.035 + (hash(floor(p*143.))-.5)*.024;
        col *= .825+.175*smoothstep(.001,.005,joint);
        col += .055*(1.-smoothstep(.004,.011,joint))*step(.004,joint)*step(.5,max(uv.x,uv.y));
        float dist = min(11.38-abs(p.x),10.38-abs(p.y));
        col *= .46+.54*smoothstep(-.1,1.33,dist);
        col *= .7+.3*smoothstep(.1,3.,dist);
        float light = smoothstep(-.5,.35,sin(.93*p.x+.32*p.y+2.) + .6);
        col += vec3(1.,.64,.34)*light*(.08+.07*fog);
        col *= 1.-.41*smoothstep(4.5,13.,length(p));
        col += vec3(.075,.03,.12)*smoothstep(4.,12.,length(p));
        gl_FragColor = vec4(col,1.);
      }`
  })
  mesh(parent, new T.PlaneGeometry(160, 160), mat).rotation.x = -Math.PI / 2
}

// Paint and merge the static architecture once, including the brass insets.
function walls(parent) {
  const shapes = []
  const rng = random(121)
  function block(x, y, z, w, h, d, color, bevel = 0.035, angle = 0) {
    const geo = new RoundedBoxGeometry(w, h, d, 1, bevel)
    const c = tint(color)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    geo.rotateZ(angle)
    geo.translate(x, y, z)
    shapes.push(geo)
  }
  block(0, 14, -7.92, 60, 28, 0.5, 0xa65d45)
  block(0, 7.3, -7.39, 60, 0.67, 0.82, 0x6b3127)
  block(0, 6.97, -7.25, 60, 0.09, 0.7, 0xe0964b)
  block(0, 0.31, -7.67, 60, 0.62, 0.62, 0x7b3a29, 0.09)
  block(0, 0.6, -7.49, 60, 0.1, 0.5, 0xd28342)
  block(0, 0.75, -7.51, 60, 0.18, 0.5, 0x9d5434)
  for (let i = -7; i < 8; i++) {
    const x = 3.68 * i
    block(x, 14, -7.65, 3.61, 27, 0.16, rng() > 0.5 ? 0xd29a78 : 0xe7b183)
    block(x, 2.22, -7.53, 3.32, 2.36, 0.1, 0xb47558)
    block(x, 2.22, -7.47, 3.2, 2.24, 0.1, 0xe8b887)
    block(x, 2.15, -7.4, 0.53, 0.53, 0.1, 0xbd7655, 0.03, Math.PI * 0.25)
    block(x, 2.15, -7.32, 0.36, 0.36, 0.1, 0xffce6d, 0.03, Math.PI * 0.25)
    block(x, 3.65, -7.43, 3.65, 0.19, 0.32, 0x8c503c)
    block(x + 1.84, 14, -7.43, 0.38, 28, 0.63, 0x874429, 0.052)
    block(x + 1.84, 14, -7.11, 0.19, 28, 0.06, 0xad6235)
    block(x + 1.84, 0.54, -7.34, 0.62, 1.08, 0.76, 0x6c362c, 0.08)
    block(x + 1.84, 1.07, -7.34, 0.68, 0.12, 0.8, 0xffba63)
    block(x + 1.84, 0.17, -7.34, 0.75, 0.28, 0.84, 0x905135)
  }
  const geometry = mergeGeometries(shapes)
  shapes.forEach((s) => s.dispose())
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `
      varying vec3 c, wp;
      void main() {
        wp = (modelMatrix * vec4(position,1.)).xyz;
        vec3 n = mat3(modelMatrix) * normal;
        c = color * (.8+.24*dot(n,normalize(vec3(.32,.88,.43))));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp,1.);
        if (dot(cameraPosition.xz, modelMatrix[2].xz) < -3.) gl_Position = vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec3 c, wp;
      ${grain}
      void main() {
        float a = noise(wp.xz*3.+wp.y*.63);
        float b = noise(wp.xz*31.+wp.y*2.);
        float sun = smoothstep(-.3, .69, cos(wp.x*.93-wp.z*.35+wp.y*.72));
        vec3 paint = c * (.59 + .15*a + .068*b + .28*sun);
        paint *= .61+.39*smoothstep(0.,1.,wp.y);
        paint = mix(paint,vec3(.22,.11,.24),.06+.5*smoothstep(10.,19.,length(wp))+.32*smoothstep(4.,12.,wp.y));
        gl_FragColor = vec4(paint,1.);
      }`
  })
  for (let i = 0; i < 4; i++) {
    const wall = mesh(parent, geometry, mat)
    wall.rotation.y = (i * Math.PI) / 2
    wall.translateZ(i % 2 ? -4 : -3)
  }
}

export function courtyard(scene) {
  scene.background = new T.Color(0x432535)
  const root = group(scene)
  root.rotation.y = 0.79
  pavement(root)
  walls(root)
  const overlay = mesh(
    scene,
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 v;
      void main() {
        v = position.xy;
        gl_Position = vec4(v, 0., 1.);
      }`,
      fragmentShader: `
      varying vec2 v;
      void main() {
        gl_FragColor = vec4(.088,.022,.132,.56*smoothstep(.52,1.48,length(v)));
      }`
    }),
    30
  )
  overlay.frustumCulled = false
}

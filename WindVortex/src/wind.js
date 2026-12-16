import * as THREE from 'three'
import { grid, mesh, noise, randomStream, TAU } from './geometry.js'

const clock = 'uniform float time, charge, spread, burst;'
const additive = {
  transparent: true,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  depthWrite: false,
  forceSinglePass: true
}

// Radiance is local to the spell, so the dark edges of the figure stay crisp.
function halo(parent, uniforms, radius, color, falloff, order) {
  const material = new THREE.ShaderMaterial({
    ...additive, uniforms,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv * 2. - 1.;
        vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
        p.xy += st * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      ${clock}
      varying vec2 st;
      void main() {
        float r = max(0., 1.-length(st));
        gl_FragColor = vec4(${color}, pow(r, ${falloff.toFixed(1)})*(1.+burst*.55));
      }`
  })
  const glow = mesh(parent, new THREE.PlaneGeometry(2, 2), material, order)
  glow.scale.setScalar(radius)
}

function sphere(parent, uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 local;
      varying float facing;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        local = normal;
        facing = dot(normalize(normalMatrix * normal), -normalize(p.xyz));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      ${clock}
      ${noise}
      varying vec3 local;
      varying float facing;
      void main() {
        vec3 p = normalize(local);
        float n = clamp(facing,0.,1.);
        p.xy *= rot(time*1.8 + n*3.);
        float eddy = fbm(p*3.1+vec3(0.,time*.7,0.));
        p.zy *= rot(eddy*2. + time*.65);
        float twist = fbm(p*6.5+time*.38);
        float mist = smoothstep(.22,.83,eddy*.43+twist*.57);
        float filaments = abs(sin(16.*twist+8.*eddy+time*1.3));
        vec3 col = mix(vec3(.005,.12,.39),vec3(.015,.83,1.05),mist);
        col += vec3(.08,.36,.38)*pow(filaments, 12.)*mist;
        col += vec3(.15,.75,.7)*pow(1.-n,2.);
        col += vec3(.21,.59,.61)*pow(n,6.);
        col += vec3(.67,.77,.56)*pow(n,24.);
        col += vec3(.49,.82,.94)*pow(n,72.);
        gl_FragColor = vec4(col + burst*vec3(.29,.35,.27),1.);
      }`
  })
  mesh(parent, new THREE.SphereGeometry(0.45, 80, 60), material)
  halo(parent, uniforms, 0.83, 'vec3(.01,.57,.74)', 1.9, 1)
  halo(parent, uniforms, 1.58, 'vec3(.0,.31,.41)', 2.8, 1)
  halo(parent, uniforms, 3.3, 'vec3(.0,.17,.29)', 3.6, 0)
}

// All four blades have a convex cross section, a hooked tip and a slight twist.
function blades(parent, uniforms) {
  const geo = grid(96, 28, 4, (u, v, k) => {
    const a = k * Math.PI / 2, phi = TAU * v
    const x = 0.19 + 2.075 * u
    const taper = Math.pow(1 - u, 0.76)
    const side = Math.cos(phi)
    const width = (0.332 + 0.069 * Math.sin(Math.PI * u)) * taper
    const z = 0.38 * Math.sin(Math.PI * u) - 0.16 * (1 - u) + side * width
    const y = (0.085 * Math.sin(phi) + 0.16 * side * (u - 0.27)) * taper
    return [x * Math.cos(a) - z * Math.sin(a), y, z * Math.cos(a) + x * Math.sin(a)]
  })
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute float strip;
      varying vec3 st;
      varying vec3 view, origin;
      varying float edge;
      void main() {
        st = vec3(uv.x,cos(6.2831853 * uv.y),strip);
        vec4 p = modelViewMatrix * vec4(position,1.);
        view = p.xyz;
        origin = modelViewMatrix[3].xyz;
        edge = dot(normalize(normalMatrix*normal), -normalize(p.xyz));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      ${clock}
      ${noise}
      varying vec3 st;
      varying vec3 view, origin;
      varying float edge;
      void main() {
        float u = st.x, v = st.y;
        float t = time * 1.75;
        float w = v + .2*sin(u*7. + v*2. - t*2.+st.z) + .1*cos(19.*u-t*4.+st.z);
        float veil = fbm(vec3(u*3.-t, w*3.2, .32*t+st.z));
        float grain = noise3(vec3(u*12.-2.*t, (w+.67*veil)*29.,st.z+t));
        float lines = smoothstep(.65,.96,grain)*smoothstep(.25,.64,veil);
        float smoke = smoothstep(.31,.83,veil) + lines*.49;
        float rim = pow(abs(v),6.) + .21*pow(max(1.-abs(edge),0.),3.);
        float ridge = pow(max(0.,1.-abs(v-.7-.16*sin(u*5.+t))),30.);
        float hot = smoothstep(.57,1.,u) + .36*exp(-u*5.);
        vec3 col = mix(vec3(.21,.51,.8),vec3(.98,1.,1.),.17+smoke*.65+hot*.49);
        col += vec3(.46,.4,.39) * (rim + ridge*.39);
        col += vec3(.02,.27,.25)*(1.-smoothstep(.12,.39,u));
        float alpha = .2 + .42*smoke + rim*.68 + hot*.4 + ridge*.18;
        // Fade only the part projected across the core, even when seen edge-on.
        float clearance = length(cross(normalize(view),origin));
        alpha *= smoothstep(.29,.61,clearance) * smoothstep(.02,.5,spread);
        gl_FragColor = vec4(col+burst*.3, clamp(alpha,0.,1.));
      }`
  })
  mesh(parent, geo, mat, 2)
}

// View-facing strips follow 3D paths. Width is in world units and is tapered
// along the path, with a narrow filament and soft light in the same pass.
const paths = {
  threads: `
    float a = id*2.4 + time*(2.+s.x*4.) + u*(.72+3.3*s.y);
    float r = .458 + .04*s.z + .014*sin(a*4.+id) + .012*sin(time*4.+id);
    vec3 p = vec3(cos(a),sin(a),.12*sin(a*3.+id))*r;
    p.xz *= rot(id*3.78+time*(s.w-.5)*2.);
    p.yz *= rot(id*1.74+time*1.3);
    return p;`,
  corona: `
    float a = id*5.3 + time*(3.+s.x*1.3) + u*(1.1+3.2*s.y);
    float r = .48 + s.z*.14 - .055*u;
    vec3 p = vec3(cos(a)*r,sin(a)*r,.04*sin(6.*a+id));
    p.yz *= rot(id*1.74+time*.6);
    p.xz *= rot(id+time);
    return p;`,
  wake: `
    float a = id*1.5707963 + (1.-u)*(.6+s.x*1.36);
    float r = 2.265 - .48*(1.-u)*(1.-u) + .085*(s.y-.5);
    return vec3(cos(a)*r, (1.-u)*.14*(s.z-.5), sin(a)*r);`,
  air: `
    float a = id*2.4-time*(1.65+s.w*1.8)+u*(.44+s.x*2.15);
    float r = 1.28 + s.y*1.2 - u*.15;
    float h = (.06+.34*s.z)*sin(a+id+time*.96) + .105*(s.w-.5);
    return vec3(cos(a)*r, h, sin(a)*r);`,
  column: `
    float a = id*2.4-time*(1.5+s.w*2.5)+u*(.4+s.x*1.7);
    float h = fract(s.z+time*.25);
    fade = sin(h*3.14159);
    float r = .68 + .74*s.y + .45*h;
    return vec3(cos(a)*r, .18+2.25*h+u*.44, sin(a)*r);`,
  ground: `
    float a = id*2.4-time*(1.25+s.w*1.9)+u*(.64+s.x*1.76);
    float h = fract(s.z+time*.55);
    fade = sin(h*3.14159);
    float r = .68 + s.y*1.37 + h*.95 - u*.32;
    return vec3(cos(a)*r, .03+h*h*(.32+.68*s.x)+sin(a*2.+time)*.13+u*.09, sin(a)*r);`
}

function ribbons(parent, uniforms, kind, count, width, intensity, tint) {
  const random = randomStream(553)
  const geo = grid(80, 1, count)
  const seeds = []
  const n = geo.attributes.position.count / count
  for (let i = 0; i < count; i++) {
    const tuple = [random(), random(), random(), random()]
    for (let j = 0; j < n; j++) seeds.push(...tuple)
  }
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4))
  const mat = new THREE.ShaderMaterial({
    ...additive,
    uniforms: { ...uniforms, width: { value: width }, intensity: { value: intensity },
      tint: { value: new THREE.Vector3(...tint) } },
    vertexShader: `
      ${clock}
      attribute vec4 seed;
      attribute float strip;
      uniform float width;
      varying vec2 st;
      varying float power;
      float fade = 1.;
      mat2 rot(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
      vec3 path(float id, vec4 s, float u) {
        ${paths[kind]}
      }
      void main() {
        st = vec2(uv.x,uv.y*2.-1.);
        vec3 p = path(strip, seed, st.x);
        vec3 tangent = path(strip, seed, st.x+.001) - p;
        vec4 view = modelViewMatrix*vec4(p,1.);
        vec3 side = normalize(cross(view.xyz, mat3(modelViewMatrix)*tangent));
        float taper = max(.0,sin(st.x*3.1415926));
        float w = width*(.34+.88*seed.x*seed.x)*sqrt(taper);
        view.xyz += side * st.y * w * length(modelViewMatrix[0].xyz);
        power = fade * taper * (.42+.66*seed.y);
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader: `
      ${clock}
      uniform float intensity;
      uniform vec3 tint;
      varying vec2 st;
      varying float power;
      void main() {
        float r = abs(st.y);
        float k = .28*pow(max(1.-r,0.),1.68) + .76*exp(-r*r*28.);
        float energy = ${kind === 'threads' || kind === 'corona' ? 'charge' : 'spread'};
        gl_FragColor = vec4(tint, intensity*k*power*energy*(1.+burst*.7));
      }`
  })
  const object = mesh(parent, geo, mat, 4)
  object.frustumCulled = false
}

// Wide, torn gusts around the high-speed edges and the dust near the feet.
function gusts(parent, uniforms, ground) {
  const mat = new THREE.ShaderMaterial({
    ...additive, uniforms, defines: ground ? { GROUND: 1 } : {},
    vertexShader: `
      ${clock}
      attribute float strip;
      varying vec3 st;
      varying float fade;
      void main() {
        float i = strip;
        vec3 s = fract(vec3(i+1.)*vec3(.327,.713,.4371));
        float u = uv.x, v = 2.*uv.y-1.;
        st = vec3(u,v,i);
        float angle = i*2.4 + u*(.51+1.02*s.y);
        #ifdef GROUND
          float life = fract(s.z+time*.44);
          fade = sin(life*3.14);
          angle -= time*(.85+s.x);
          float radius = 1.04+s.y+life-u*.42+v*.08;
          float y = .045 + (.35+s.x*.48)*life*life + .16*cos(angle*2.+i+time)+v*.138;
        #else
          float life = fract(s.z+time*.79);
          fade = sin(life*3.14);
          angle -= time*(2.4+s.x);
          float radius = 1.26 + s.y*.75 + .4*life - u*.24 + v*.126;
          float y = .31*sin(angle+i+time)*s.x + v*.075;
        #endif
        vec3 p = vec3(cos(angle)*radius,y,sin(angle)*radius);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      ${clock}
      ${noise}
      varying vec3 st;
      varying float fade;
      void main() {
        float u = st.x, v = st.y;
        float f = noise3(vec3(u*6.+time*2.,v*2.,st.z+time*.43));
        float k = noise3(vec3(u*18.+time*4.,v*9.+f*4.,st.z));
        float strength = sin(u*3.14159)*max(0.,1.-abs(v+.33*(f-.5)));
        float opacity = smoothstep(.38,.78, f*.59+k*.41)*strength;
        gl_FragColor = vec4(.64,.82,1.,opacity*fade*spread*.73);
      }`
  })
  const object = mesh(parent, grid(40,2,ground ? 24 : 17),mat,3)
  object.frustumCulled = false
}

function sparks(scene, uniforms) {
  const geo = new THREE.BufferGeometry()
  const random = randomStream(234)
  const data = Float32Array.from({length: 1800}, () => random())
  geo.setAttribute('position',new THREE.BufferAttribute(data,3))
  const mat = new THREE.ShaderMaterial({
    ...additive, uniforms,
    vertexShader: `
      ${clock}
      uniform vec3 core;
      varying vec4 tint;
      void main() {
        vec3 s = position;
        float q = fract(time*(.21+.38*s.y) + s.z);
        float a = s.x*6.283 - time*(1.+s.y);
        float r = .74 + 3.8*s.y;
        vec3 p = vec3(cos(a)*r, q*(3.5+s.x), sin(a)*r);
        float k = sin(q*3.14159);
        tint = vec4(mix(vec3(1.,.46,.12),vec3(.49,.89,1.),step(.33,s.x)),k*.87*spread);
        if (s.y < .33) {
          float radius = .29 + q*q*(1.+s.y*4.);
          a *= 2.;
          p = core + vec3(cos(a)*radius,(s.z-.5)*.96,sin(a)*radius)*charge;
          tint = vec4(.39,.97,1.,k*charge);
        }
        vec4 view = viewMatrix*vec4(p,1.);
        gl_PointSize = clamp((10.+s.x*s.x*26.)/max(.1,-view.z),1.,12.);
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float r = dot(p,p);
        gl_FragColor = vec4(tint.rgb,tint.a*(exp(-3.*r)*.27+exp(-13.*r)));
      }`
  })
  const swarm = new THREE.Points(geo,mat)
  swarm.frustumCulled = false
  swarm.renderOrder = 5
  scene.add(swarm)
}

export function makeWind(scene, uniforms) {
  const ball = new THREE.Group(), disc = new THREE.Group(), rotor = new THREE.Group()
  scene.add(ball, disc)
  disc.add(rotor)
  sphere(ball, uniforms)
  blades(rotor, uniforms)
  ribbons(ball, uniforms, 'threads', 70, 0.023, 1.51, [0.86, 1, 1])
  ribbons(ball, uniforms, 'corona', 29, 0.018, 1.2, [0.32, 0.9, 1])
  ribbons(rotor, uniforms, 'wake', 12, 0.033, 0.8, [0.7, 0.87, 1])
  ribbons(disc, uniforms, 'air', 25, 0.03, 0.72, [0.65, 0.84, 1])
  ribbons(scene, uniforms, 'column', 15, 0.023, 0.38, [0.48, 0.77, 1])
  ribbons(scene, uniforms, 'ground', 40, 0.055, 0.51, [0.68, 0.82, 1])
  gusts(scene, uniforms, true)
  gusts(disc, uniforms, false)
  sparks(scene, uniforms)

  return time => {
    const { core, charge, spread, burst } = uniforms
    ball.position.copy(core.value)
    disc.position.copy(core.value)
    ball.scale.setScalar(0.015 + charge.value * (0.985 + 0.02 * Math.sin(8 * time) + 0.07 * burst.value))
    disc.visible = spread.value > 0.001
    const span = uniforms.span.value
    disc.scale.setScalar((0.12 + 0.88 * spread.value + 0.07 * burst.value) * span)
    disc.rotation.set(0.032 - (1-span)*.38 + 0.022 * Math.sin(time * 2), 0, Math.sin(time * 1.55) * 0.045)
    rotor.rotation.y = time * 3.65 + 0.17 * Math.sin(time * 2.1)
  }
}

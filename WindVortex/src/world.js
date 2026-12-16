import * as THREE from 'three'
import { grid, mesh, noise, randomStream, TAU } from './geometry.js'

function sky(scene, uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition+position,1.);
      }`,
    fragmentShader: `
      ${noise}
      varying vec3 ray;
      uniform float time;
      void main() {
        vec3 d = normalize(ray);
        float h = max(.0,d.y);
        float haze = exp(-6.2*h);
        vec3 col = mix(vec3(.008,.025,.07),vec3(.28,.59,.69),haze);
        vec3 p = d*vec3(4.,8.,4.);
        p.xz *= rot(.19*sin(p.y*.6));
        p.x -= time*.028;
        float n = fbm(p+vec3(0.,0.,2.));
        p.y += n*1.5;
        float mist = fbm(p*vec3(1.35,3.4,1.35)+2.*n);
        float clouds = smoothstep(.38,.76,n*.67+mist*.33);
        col *= 1.-clouds*.52;
        float cirrus = noise3(p*vec3(11.,42.,9.)+6.4*mist);
        col += vec3(.081,.178,.25)*smoothstep(.43,.76,mist)*(1.-clouds)*(.7+.55*cirrus);
        col += vec3(.01,.045,.067)*n;
        col *= .32+.68*smoothstep(-.56,-.05,d.y);
        col += (hash(vec3(gl_FragCoord.xy,0.))-.5)*.017;
        gl_FragColor = vec4(col,1.);
      }`
  })
  mesh(scene, new THREE.SphereGeometry(105, 48, 24), material, -20)
}

function ridges(scene) {
  const random = randomStream(2026)
  for (let layer = 0; layer < 3; layer++) {
    const R = [69, 48, 36][layer]
    const peaks = Array.from({ length: 44 }, () => random())
    const heights = []
    for (let i = 0; i < 704; i++) {
      const angle = i / 704 * TAU, ix = Math.floor(i / 16)
      const wave = (1 - Math.cos(i % 16 / 16 * Math.PI)) * 0.5
      const ridge = THREE.MathUtils.lerp(peaks[ix], peaks[(ix + 1) % peaks.length], wave)
      const valley = 0.3 + 0.7 * THREE.MathUtils.smoothstep(Math.abs(Math.sin(angle)), 0.04, 0.48)
      const height = (ridge * 0.13 + 0.063 + Math.sin(angle * 35) * 0.026 +
        0.016 * Math.sin(angle * 93) + 0.022 * random()) * valley
      heights.push(R * (height - layer * 0.051))
    }
    const geo = grid(2112, 7, 1, (u, v) => {
      const i = u*704, a = u*TAU
      const h = THREE.MathUtils.lerp(heights[Math.floor(i)%704],heights[Math.ceil(i)%704],i%1)
      const r = R * (.71 + v*.29 + .034*Math.sin(a*73 + v*3) + .012*Math.cos(190*a+v*15))
      const y = h + R*(.01*random() + .004*Math.cos(a*414) - (1-v)*.5)
      return [Math.sin(a)*r, y, -Math.cos(a)*r]
    })
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { layer: { value: layer } },
      vertexShader: `
        varying vec3 p;
        void main() {
          p = position;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        ${noise}
        varying vec3 p;
        uniform float layer;
        void main() {
          vec3 n = normalize(cross(dFdx(p),dFdy(p)));
          float light = smoothstep(.22,.9,dot(n,vec3(-.88,.42,.1)));
          float h = p.y / length(p.xz);
          float bands = fbm(p*vec3(.2,.9,.2));
          float detail = fbm(p*vec3(1.9,1.1,1.9)+2.*bands);
          float fog = smoothstep(-.1,.125,.112-h-.048*layer+.123*(bands-.5));
          vec3 col = mix(vec3(.017,.042,.08),vec3(.116,.256,.333),1.-layer*.5);
          col += vec3(.078,.135,.15)*light*detail*detail;
          col *= .76+.43*detail;
          col = mix(col,vec3(.23,.46,.56)-layer*.056,fog*.82);
          col += vec3(.058,.12,.14)*smoothstep(.48,.74,bands)*fog;
          col *= smoothstep(-.43,-.08,h)*.81+.19;
          gl_FragColor = vec4(col,1.);
        }`
    })
    mesh(scene, geo, mat, -10 + layer)
  }
}

// Clip a small neighbourhood into irregular rock slabs with bevels and cracks.
function cell(x, z, sites) {
  let poly = [[-1,-1],[1,-1],[1,1],[-1,1]]
  for (const [a, b] of sites) {
    const dx = a - x, dz = b - z, d = (dx*dx + dz*dz) / 2
    if (!d || d > 1.35) continue
    const out = []
    let prev = poly[poly.length - 1], last = prev[0]*dx + prev[1]*dz - d
    for (const p of poly) {
      const side = p[0]*dx + p[1]*dz - d
      if ((last > 0) !== (side > 0)) {
        const t = last / (last - side)
        out.push([prev[0]+(p[0]-prev[0])*t,prev[1]+(p[1]-prev[1])*t])
      }
      if (side <= 0) out.push(p)
      prev = p
      last = side
    }
    poly = out
  }
  return poly
}

function cliff(scene, uniforms) {
  const random = randomStream(97), sites = [], positions = [], tones = []
  for (let a = -14; a <= 14; a++) {
    for (let b = -14; b <= 14; b++) {
      const x = (a + 0.88 * random()) * 0.445, z = (b + 0.88 * random()) * 0.445
      if (Math.hypot(x, z) < 6.2) sites.push([x,z])
    }
  }
  function face(a, b, c, k) {
    positions.push(...a,...b,...c)
    tones.push(k,k,k)
  }
  for (const [x,z] of sites) {
    const poly = cell(x,z,sites), r = Math.hypot(x,z)
    const rim = THREE.MathUtils.smoothstep(r, 0.88, 3.8)
    const y = -0.014 + (random()-.45) * (.026 + rim*.4) - rim*.17 - Math.max(r-4,0)*.73
    const dx = (random()-.5) * (.12+rim), dz = (random()-.5) * (.14+rim)
    const top = [], bevel = [], base = []
    for (const [u,v] of poly) {
      const h = y + u*dx + v*dz
      top.push([x+u*.88,h,z+v*.88])
      bevel.push([x+u*.99,h-.01-random()*.05,z+v*.99])
      base.push([x+u,-2.7-random()*1.6,z+v])
    }
    const tone = 0.62 + random() * 0.62
    for (let i=0; i<poly.length; i++) {
      const j = (i+1)%poly.length
      face([x,y+.006,z],top[j],top[i],tone)
      face(top[i],top[j],bevel[j],tone)
      face(top[i],bevel[j],bevel[i],tone*.84)
      face(bevel[i],bevel[j],base[j],tone*.55)
      face(bevel[i],base[j],base[i],tone*.55)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('tone', new THREE.Float32BufferAttribute(tones,1))
  geo.computeVertexNormals()
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: `
      attribute float tone;
      varying float shade;
      varying vec3 p, n;
      void main() {
        shade = tone;
        n = normal;
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      ${noise}
      uniform vec3 core;
      uniform float charge, burst;
      varying float shade;
      varying vec3 p,n;
      void main() {
        float d = length(p.xz);
        float light = max(0.,dot(normalize(core-p),n));
        float grain = fbm(p*vec3(9.,11.,18.));
        vec3 col = vec3(.025,.043,.081);
        col += vec3(.12,.146,.165)*max(0.,dot(n,vec3(-.64,.43,-.51)));
        col += vec3(.14,.32,.38)*light*(.18+charge+burst)/(1.6+d*d*.84);
        col *= (.54+grain*.93)*shade*(1.-smoothstep(3.1,6.2,d)*.74);
        float shadow = exp(-dot(p.xz,p.xz)*3.) + exp(-length(p.xz-vec2(.61,-.13))*9.)
          + exp(-length(p.xz-vec2(-.62,.23))*9.);
        col *= 1.-clamp(shadow*.97,0.,.91);
        gl_FragColor = vec4(col,1.);
      }`
  })
  mesh(scene,geo,mat)
}

function fragments(scene, uniforms) {
  const random = randomStream(71)
  const leaf = grid(9, 2, 1, (u,v) => [2*u-1,Math.sin(Math.PI*u)*(.3-.22*Math.abs(v-.5)),(v-.5)*.95*Math.sin(Math.PI*u)])
  const rock = new THREE.DodecahedronGeometry(1, 0)
  const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissive: 0x723509 }), 30)
  const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ flatShading: true }), 175)
  const light = new THREE.DirectionalLight(0xc3efff, 2.2)
  light.position.set(-3,5,-1)
  scene.add(rocks, leaves, light, new THREE.HemisphereLight(0x95e6ff, 0x333f64, 1))
  const dummy = new THREE.Object3D()
  const parts = []
  for (const obj of [leaves, rocks]) {
    obj.frustumCulled = false
    const isLeaf = obj === leaves
    for (let i = 0; i < obj.count; i++) {
      const fixed = !isLeaf && i > 52
      const a = random()*TAU, r = .95 + random()*2.5
      const col = isLeaf ? [0xff781a,0xffc83b,0xa4ac2a,0xfc9026] : [0x314155,0x18293d,0x556170]
      obj.setColorAt(i,new THREE.Color(col[Math.floor(random()*col.length)]))
      if (fixed) {
        const size = .035+Math.pow(random(),2)*.28
        dummy.position.set(Math.cos(a)*r,-.065,Math.sin(a)*r)
        dummy.scale.set(size*1.35, size*.6,size)
        dummy.rotation.set(random(), a,random()-.5)
        dummy.updateMatrix()
        obj.setMatrixAt(i,dummy.matrix)
      } else {
        parts.push({ obj, i, a, r, speed: .52 + random()*.68,
          h: isLeaf ? 2.62 : .25 + random()*1.06, size: isLeaf ? .03+random()*.047 : .008+random()**2*.047 })
      }
    }
  }
  return time => {
    const power = uniforms.spread.value
    for (const {obj,i,a,r,speed,h,size} of parts) {
      const phase = (time*speed*.37 + a) % 1
      const angle = a - time*speed
      const radius = r*.75 + phase*.9
      const lift = Math.sin(phase*Math.PI)
      // The near side of the vortex sweeps low, leaving the hand and face visible.
      const x = Math.cos(angle)*radius, z = Math.sin(angle)*radius
      const low = THREE.MathUtils.smoothstep(z,.05,1.1)*(1-THREE.MathUtils.smoothstep(Math.abs(x),.42,1.35))
      dummy.position.set(x, h*lift*power*(1-.84*low), z)
      dummy.rotation.set(angle*3, time*speed*3, a+time*3)
      const s = size * power * Math.min(1, lift*5)
      dummy.scale.set(s,.53*s,.72*s)
      dummy.updateMatrix()
      obj.setMatrixAt(i,dummy.matrix)
    }
    leaves.instanceMatrix.needsUpdate = rocks.instanceMatrix.needsUpdate = true
  }
}

function dust(scene,uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time, spread;
      attribute float strip;
      varying vec3 st;
      varying float life, density;
      void main() {
        vec3 seed = fract((strip+1.)*vec3(.712,.419,.85));
        life = fract(seed.y+time*(.39+.28*seed.x));
        float angle = strip*2.4-time*.46-life*.67;
        float radius = 1.12 + seed.z*.75 + life*1.29;
        float lift = life*life*(.16+.52*seed.x);
        vec3 p = vec3(cos(angle)*radius,lift-.027,sin(angle)*radius);
        vec4 view = viewMatrix*vec4(p,1.);
        st = vec3(uv*2.-1.,strip);
        view.xy += st.xy*vec2(.79,.44)*(.36+.8*life)*(.62+seed.y);
        float back = smoothstep(-1.3,.5,-dot(normalize(cameraPosition.xz),p.xz));
        density = spread*(.18+.65*back)*sin(3.14159*life);
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader: `
      ${noise}
      varying vec3 st;
      varying float life, density;
      void main() {
        vec2 p = st.xy;
        p.x += p.y*.25;
        float n = fbm(vec3(p*vec2(2.4,2.)+vec2(life*2.6,-life),st.z+life*.85));
        float smoke = 1.-length(p) + (n-.56)*1.23;
        float alpha = smoothstep(.17,.64,smoke);
        vec3 col = mix(vec3(.23,.34,.47),vec3(.81,.92,1.), clamp(.24+.6*st.y+.58*n,0.,1.));
        gl_FragColor = vec4(col,alpha*density*.58);
      }`
  })
  const clouds = mesh(scene,grid(1,1,56),mat,-2)
  clouds.frustumCulled = false
}

export function makeWorld(scene, uniforms) {
  sky(scene, uniforms)
  ridges(scene)
  cliff(scene, uniforms)
  dust(scene, uniforms)
  return fragments(scene, uniforms)
}

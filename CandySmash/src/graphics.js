import * as T from 'three'

export const TAU = 2 * Math.PI
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const tint = (hex) => new T.Color(hex).convertLinearToSRGB()
export const mix = T.MathUtils.lerp
export const smooth = T.MathUtils.smoothstep
export const clamp = (x) => Math.min(1, Math.max(0, x))
export const pulse = (t, a, b, c, d) => smooth(t, a, b) * (1 - smooth(t, c, d))

export function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function group(parent) {
  const obj = new T.Group()
  parent.add(obj)
  return obj
}

export function mesh(parent, geometry, material, order = 0) {
  const obj = new T.Mesh(geometry, material)
  obj.renderOrder = order
  parent.add(obj)
  return obj
}

// Shared topology for curved candy surfaces and animated trails.
export function grid(nx, ny, point) {
  const positions = new Float32Array((nx + 1) * (ny + 1) * 3)
  const uv = [],
    index = []
  let i = 0
  for (let x = 0; x <= nx; x++) {
    for (let y = 0; y <= ny; y++, i++) {
      uv.push(x / nx, y / ny)
      if (point) point(x / nx, y / ny).toArray(positions, i * 3)
      if (x && y) index.push(i - ny - 2, i - 1, i, i, i - ny - 1, i - ny - 2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  if (point) geo.computeVertexNormals()
  else geo.attributes.position.setUsage(T.DynamicDrawUsage)
  return geo
}

export const transparent = {
  transparent: true,
  depthWrite: false,
  forceSinglePass: true,
  side: T.DoubleSide
}

export const simpleVertex = `
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

// Soft discs use screen blending so the hot core keeps its hue on bright paving.
export function light(parent, color, radius, flat = false, order = 1) {
  const shadow = color === 0
  const material = new T.ShaderMaterial({
    ...transparent,
    blending: shadow ? T.NormalBlending : T.CustomBlending,
    blendSrc: T.OneMinusDstColorFactor,
    blendDst: T.OneFactor,
    uniforms: { color: { value: tint(color) }, power: { value: 1 } },
    vertexShader: flat
      ? simpleVertex
      : `
      varying vec2 st;
      void main() {
        st = uv;
        vec4 p = modelViewMatrix[3];
        vec2 delta = position.xy * vec2(length(modelViewMatrix[0].xyz), length(modelViewMatrix[1].xyz));
        p.xy += delta;
        // Fold the lower edge onto the paving along the eye ray.
        float h = modelMatrix[3].y + viewMatrix[1].y * delta.y;
        if(h<.038) p.xyz *= (cameraPosition.y-.038)/(cameraPosition.y-h);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform vec3 color;
      uniform float power;
      void main() {
        vec2 p = st * 2. - 1.;
        float f = max(0., 1. - dot(p,p));
        float a = f*f*f*power;
        gl_FragColor = ${shadow ? 'vec4(.095,.019,.115,a)' : 'vec4(color*a,0.)'};
      }`
  })
  const disc = mesh(parent, new T.PlaneGeometry(2, 2, 1, flat ? 1 : 12), material, order)
  if (flat) {
    disc.rotation.x = -Math.PI * 0.5
    disc.position.y = 0.016
  }
  disc.scale.setScalar(radius)
  disc.setPower = (value) => {
    disc.visible = value > 0.001
    material.uniforms.power.value = value
  }
  return disc
}

// A single batch of camera-facing quads. Each particle has a coloured halo,
// a white-hot center and four independently rotatable diffraction rays.
export function sparkles(parent, maxCount) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2))
  const attr = (key, size) => {
    const buffer = new T.InstancedBufferAttribute(new Float32Array(size * maxCount), size)
    geo.setAttribute(key, buffer.setUsage(T.DynamicDrawUsage))
    return buffer
  }
  const pos = attr('center', 3),
    colors = attr('tint', 3),
    data = attr('params', 4)
  const mat = new T.ShaderMaterial({
    ...transparent,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 center, tint;
      attribute vec4 params;
      varying vec4 shine;
      varying vec2 p;
      void main(){
        shine = vec4(tint, params.w);
        vec4 mv = modelViewMatrix * vec4(center,1.);
        p = position.xy;
        float c = cos(params.z), s = sin(params.z);
        vec2 offset = mat2(c,s,-s,c) * (params.xy*p);
        mv.xy += offset;
        float height = center.y + viewMatrix[1].y*offset.y;
        if(height<.042) mv.xyz *= (cameraPosition.y-.042)/(cameraPosition.y-height);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec4 shine;
      varying vec2 p;
      void main(){
        vec2 q = abs(p);
        float star = max(0., 1. - max(q.x,q.y) - 21.*q.x*q.y);
        float halo = pow(max(0.,1.-length(q)), 4.);
        gl_FragColor = vec4(shine.rgb*(star*star*1.85 + halo*.48) + vec3(star*star*star*.83), shine.a);
      }`
  })
  mesh(parent, geo, mat, 15).frustumCulled = false
  let count = 0
  return {
    add(x, y, z, w, h, angle, color, strength) {
      if (strength <= 0.005 || w <= 0 || count >= maxCount) return
      pos.setXYZ(count, x, y, z)
      colors.setXYZ(count, color.r, color.g, color.b)
      data.setXYZW(count++, w, h, angle, strength)
    },
    flush() {
      geo.instanceCount = count
      pos.needsUpdate = colors.needsUpdate = data.needsUpdate = true
      count = 0
    }
  }
}

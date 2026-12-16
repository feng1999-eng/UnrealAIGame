import * as THREE from 'three'

export const TAU = 2 * Math.PI
export const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const palm = V(-0.265, 2.21, 0.04)
export const center = palm.clone().add(V(0, 0.62, 0))

export function randomStream(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

export function mesh(parent, geometry, material, order = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.renderOrder = order
  parent.add(object)
  return object
}

// Multiple independent strips in one draw. The shader can also generate
// positions from (u, v, strip) when no CPU surface is supplied.
export function grid(columns, rows, count = 1, sample) {
  const positions = [], uv = [], strips = [], indices = []
  for (let strip = 0; strip < count; strip++) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const u = i / columns, v = j / rows
        const a = uv.length / 2, b = a + columns + 1
        if (sample) positions.push(...sample(u, v, strip))
        uv.push(u, v)
        strips.push(strip)
        if (i < columns && j < rows) indices.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('strip', new THREE.Float32BufferAttribute(strips, 1))
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(
    sample ? positions : new Float32Array(strips.length * 3), 3))
  if (sample) geometry.computeVertexNormals()
  return geometry
}

export const noise = `
  float hash(vec3 p) {
    p = fract(p * vec3(.1031,.1030,.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    vec2 k = vec2(0.,1.);
    return mix(
      mix(mix(hash(i), hash(i+k.yxx),f.x), mix(hash(i+k.xyx),hash(i+k.yyx),f.x),f.y),
      mix(mix(hash(i+k.xxy),hash(i+k.yxy),f.x), mix(hash(i+k.xyy),hash(i+1.),f.x),f.y),
      f.z);
  }
  float fbm(vec3 p) {
    return .54*noise3(p) + .27*noise3(p*2.17+3.) +
           .13*noise3(p*4.5+1.) + .06*noise3(p*9.1+9.);
  }
  mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c,s,-s,c);
  }
`

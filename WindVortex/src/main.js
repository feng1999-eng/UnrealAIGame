import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { V, center, palm, TAU } from './geometry.js'
import { makeWind } from './wind.js'
import { makeWorld } from './world.js'
import { makeHero } from './hero.js'

const canvas = document.querySelector('canvas')
const select = id => document.getElementById(id)
const uiViews = [...document.querySelectorAll('.views button')]
const smooth = THREE.MathUtils.smoothstep
const mix = THREE.MathUtils.lerp
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(32, 1, 0.025, 160)
const controls = new OrbitControls(camera, canvas)
controls.enablePan = false
controls.enableDamping = true
controls.dampingFactor = 0.1
controls.minDistance = 1.35
controls.minPolarAngle = 0.001
controls.rotateSpeed = 0.6
controls.zoomSpeed = 0.8

const uniforms = {
  time: { value: 0 },
  charge: { value: 1 },
  spread: { value: 1 },
  span: { value: 1 },
  burst: { value: 0 },
  core: { value: center.clone() }
}
let renderer, updateWind, updateWorld
let view = 0, flight, paused = false, rate = 1, time = 0, age = 4
let needsDraw = true

function preset(index) {
  const aspect = camera.aspect
  // Match both the clearance above the hand and the full blade span.
  const span = uniforms.span.value
  const full = Math.max(7, 8.7 * span / aspect)
  const top = Math.max(8.65, 8.65 * span / aspect)
  const close = Math.max(3.45, 3 / aspect)
  return [
    [V(-0.19, 1.765, 0), new THREE.Spherical(full, Math.PI / 2 + Math.asin((.71+.66*smooth(full,7,11)) / full), 0.045)],
    [V(center.x, 2.61, center.z), new THREE.Spherical(close, 1.265, -0.52)],
    [center.clone(), new THREE.Spherical(top, 0.001, 0)]
  ][index]
}

function switchView(index, instant = false) {
  view = index
  uiViews.forEach((el, i) => el.setAttribute('aria-pressed', i === index))
  const [target, end] = preset(index)
  const start = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
  end.theta += TAU * Math.round((start.theta - end.theta) / TAU)
  flight = { start, end, from: controls.target.clone(), target, progress: instant ? 1 : 0 }
  // Clear residual orbit inertia before moving between cameras.
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = true
  if (instant) animateCamera(0)
}

function animateCamera(dt) {
  if (flight) {
    needsDraw = true
    const { start, end, from, target } = flight
    flight.progress += dt / 0.78
    const t = smooth(flight.progress, 0, 1)
    controls.target.lerpVectors(from, target, t)
    camera.position.setFromSphericalCoords(mix(start.radius, end.radius, t),
      mix(start.phi, end.phi, t), mix(start.theta, end.theta, t)).add(controls.target)
    if (t === 1) flight = null
  }
  controls.maxPolarAngle = Math.acos(-Math.min(0.94, (controls.target.y - 0.14) / controls.getDistance()))
  controls.update()
  if (camera.position.y < 0.1) camera.position.y = 0.1
}

function resize() {
  needsDraw = true
  const w = innerWidth, h = innerHeight
  camera.aspect = w / h
  uniforms.span.value = mix(.735,1,smooth(camera.aspect,.48,1.1))
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h))))
  renderer.setSize(w, h, false)
  controls.maxDistance = Math.max(17, preset(0)[1].radius * 1.4)
  switchView(view, true)
}

function setPaused(value) {
  paused = value
  select('play').classList.toggle('alt', value)
  const action = value ? '播放' : '暂停'
  select('play').setAttribute('aria-label', action)
  select('play').title = action + ' (空格)'
}

function bindUI() {
  controls.addEventListener('change', () => { needsDraw = true })
  canvas.addEventListener('webglcontextrestored', () => { needsDraw = true })
  controls.addEventListener('start', () => { flight = null })
  uiViews.forEach((button, i) => button.onclick = () => switchView(i))
  select('play').onclick = () => setPaused(!paused)
  select('replay').onclick = () => {
    age = 0
    setPaused(false)
  }
  select('speed').onclick = () => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1
    select('speed').textContent = rate + '×'
  }
  if (!document.fullscreenEnabled) select('fullscreen').style.display = 'none'
  select('fullscreen').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen()
  }
  document.onfullscreenchange = () => {
    const active = !!document.fullscreenElement
    const action = active ? '退出全屏' : '全屏'
    select('fullscreen').classList.toggle('alt', active)
    select('fullscreen').setAttribute('aria-label', action)
    select('fullscreen').title = action + ' (F)'
  }
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.code === 'Space') {
      event.preventDefault()
      setPaused(!paused)
    }
    if (event.code === 'KeyR') select('replay').click()
    if (event.code === 'KeyH') document.body.classList.toggle('clean')
    if (event.code === 'KeyF' && document.fullscreenEnabled) select('fullscreen').click()
    if (/^[123]$/.test(event.key)) switchView(Number(event.key) - 1)
  })
  window.addEventListener('resize', resize)
}

let previous = 0
function frame(now) {
  const dt = Math.min((now - previous) / 1000, 0.08)
  previous = now
  animateCamera(dt)
  if (paused && !needsDraw) return
  needsDraw = false
  const elapsed = paused ? 0 : dt * rate
  time += elapsed
  age += elapsed
  const charge = smooth(age, 0, 1.32)
  const spread = smooth(age, 0.94, 2.16)
  uniforms.time.value = time
  uniforms.charge.value = charge
  uniforms.spread.value = spread
  uniforms.burst.value = Math.exp(-Math.pow((age - 2.02) / 0.19, 2))
  uniforms.core.value.lerpVectors(palm, center, 0.16 + charge * 0.84)
  uniforms.core.value.y += Math.sin(time * 3.6) * 0.01 * charge
  updateWind(time)
  updateWorld(time)
  renderer.render(scene, camera)
}

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  updateWorld = makeWorld(scene, uniforms)
  makeHero(scene, uniforms)
  updateWind = makeWind(scene, uniforms)
  resize()
  bindUI()
  renderer.setAnimationLoop(frame)
} catch (error) {
  console.error(error)
  const message = document.querySelector('output')
  message.hidden = false
  message.textContent = '无法初始化 3D 场景，请在支持 WebGL 2 的浏览器中开启硬件加速后刷新。'
}

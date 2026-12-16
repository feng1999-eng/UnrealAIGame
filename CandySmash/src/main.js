import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { courtyard } from './courtyard.js'
import { makeSpell, HIT, LOOP, stages } from './effects.js'

const $ = (selector) => document.querySelector(selector)
const canvas = $('canvas')
const slider = $('input')
const buttons = [...document.querySelectorAll('#phases button')]
const params = new URLSearchParams(location.search)
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(31, 1, 0.08, 125)
const orbit = new OrbitControls(camera, canvas)
orbit.enablePan = false
orbit.enableDamping = true
orbit.dampingFactor = 0.14
orbit.minPolarAngle = 0.008
orbit.maxPolarAngle = 1.42
orbit.rotateSpeed = 0.66
orbit.zoomSpeed = 0.86

let renderer,
  spell,
  paused,
  dirty = true,
  speed = 1,
  previous = 0,
  phase = -1
let time = T.MathUtils.clamp(Number(params.get('t')) || 0, 0, LOOP - 0.001)
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const clean = () => document.body.classList.toggle('clean')
const distance = () =>
  Math.max(21.9 + 2 * T.MathUtils.clamp((580 - innerHeight) / 250, 0, 1), 22.7 / camera.aspect)
let baseDistance = distance()
function home() {
  orbit.enableDamping = false
  orbit.update()
  orbit.enableDamping = true
  orbit.target.set(0, 1.69, 0)
  camera.position.setFromSphericalCoords(distance(), 0.98, 0).add(orbit.target)
  orbit.update()
  dirty = true
}

function resize() {
  const ratio = orbit.getDistance() / baseDistance
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  baseDistance = distance()
  orbit.minDistance = 5
  orbit.maxDistance = distance() * 1.6
  camera.position
    .sub(orbit.target)
    .setLength(baseDistance * ratio)
    .add(orbit.target)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3250000 / (w * h))))
  renderer.setSize(w, h, false)
  dirty = true
}

function pause(value) {
  paused = value
  const button = $('#play')
  button.classList.toggle('alt', paused)
  const name = paused ? '播放' : '暂停'
  button.setAttribute('aria-label', name)
  button.title = name + ' (空格)'
}

function seek(t, freeze = true) {
  time = t
  pause(freeze)
  dirty = true
}

function ui() {
  slider.max = LOOP * 1000 - 1
  slider.oninput = () => seek(slider.valueAsNumber / 1000)
  buttons.forEach((el, i) => (el.onclick = () => seek(stages[i].pose)))
  $('#replay').onclick = () => seek(0, false)
  $('#play').onclick = () => pause(!paused)
  $('#speed').onclick = () => {
    speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1
    $('#speed').textContent = speed + '×'
  }
  $('#home').onclick = home
  $('#hide').onclick = clean
  if (!document.fullscreenEnabled) $('#full').style.display = 'none'
  $('#full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () => {
    const el = $('#full'),
      full = !!document.fullscreenElement
    el.classList.toggle('alt', full)
    el.title = (full ? '退出全屏' : '全屏') + ' (F)'
    el.setAttribute('aria-label', full ? '退出全屏' : '全屏')
  }
  let start
  canvas.addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY]
  })
  canvas.addEventListener('pointerup', (e) => {
    if (
      start &&
      Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 4 &&
      document.body.classList.contains('clean')
    )
      clean()
  })
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.code === 'Space') {
      e.preventDefault()
      pause(!paused)
    }
    if (e.code === 'KeyH') clean()
    if (e.code === 'KeyR') seek(0, false)
    if (e.code === 'KeyF' && document.fullscreenEnabled) $('#full').click()
    if (e.code === 'Digit0') home()
    if (/^[1-4]$/.test(e.key)) buttons[Number(e.key) - 1].click()
  })
  orbit.addEventListener('change', () => {
    dirty = true
  })
  canvas.addEventListener('webglcontextrestored', () => {
    dirty = true
  })
  window.addEventListener('resize', resize)
  if (params.has('clean')) clean()
  if (!params.has('t') && still) time = stages[0].pose
  pause(params.has('t') || still)
}

function frame(now) {
  const dt = previous ? Math.min(0.07, (now - previous) * 0.001) : 0
  previous = now
  orbit.update()
  if (paused && !dirty) return
  if (!paused) time = (time + speed * dt) % LOOP
  const index = stages.findLastIndex((p) => time >= p.start)
  if (index !== phase) {
    phase = index
    buttons.forEach((el, i) => el.classList.toggle('active', i === phase))
    $('h1 span').textContent = buttons[phase].textContent
  }
  slider.value = Math.round(time * 1000)
  slider.style.setProperty('--p', (100 * time) / LOOP + '%')
  spell(time)
  // Temporary camera recoil is applied after the orbit update. It cannot
  // accumulate when the user scrubs across the impact frame.
  const age = time - HIT
  const shake = age > 0 && !still ? Math.exp(-age * 8) : 0
  const dx = 0.14 * Math.sin(age * 84) * shake,
    dy = 0.26 * Math.sin(age * 62) * shake
  camera.position.x += dx
  camera.position.y += dy
  renderer.render(scene, camera)
  camera.position.x -= dx
  camera.position.y -= dy
  dirty = false
}

try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  courtyard(scene)
  spell = makeSpell(scene)
  resize()
  home()
  ui()
  renderer.setAnimationLoop(frame)
} catch (err) {
  console.error(err)
  $('output').hidden = false
}

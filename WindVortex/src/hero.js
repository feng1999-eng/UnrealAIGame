import * as THREE from 'three'
import { grid, mesh, randomStream, TAU, V } from './geometry.js'

const ink = 0x101322, shadow = 0x191e32, navy = 0x26334c, blue = 0x2d4963
const steel = 0x697e91, silver = 0xc4d7df, gold = 0xfeb14a, jade = 0x41f5ff
const scarf = 0xed4c16, lining = 0x972417, skin = 0xf7b088
const up = V(0,1,0), front = V(0,0,1)

// Bake the small curved pieces into a single indexed mesh, including cloth
// weights. Positions are in the same space as the animated spell.
function sculpt() {
  const pos = [], norm = [], color = [], weight = [], edge = [], index = []
  function add(geo, tint, flutter = 0) {
    const base = pos.length / 3
    const { position, normal, uv } = geo.attributes
    const rgb = new THREE.Color(tint).convertLinearToSRGB().toArray()
    for (let i = 0; i < position.count; i++) {
      pos.push(position.getX(i),position.getY(i),position.getZ(i))
      norm.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      color.push(...rgb)
      weight.push(flutter * uv.getX(i))
      edge.push(flutter ? uv.getY(i) : -1)
    }
    for (const i of geo.index.array) index.push(i+base)
  }

  function oval(p, radii, tint, angles = [0,0,0]) {
    const geo = new THREE.SphereGeometry(1,20,14)
    geo.scale(...radii)
    geo.rotateZ(angles[2]).rotateX(angles[0]).rotateY(angles[1]).translate(...p)
    add(geo,tint)
  }

  // Cross sections are [x,y,z,half width,half depth] along a centreline.
  function loft(rows,tint,folds = 0,axis = front) {
    const path = rows.map(row => V(...row))
    const last = rows.length-1
    const basis = path.map((p,i) => {
      const tangent = path[Math.min(last,i+1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      const right = tangent.clone().cross(axis).normalize()
      return [right, right.clone().cross(tangent)]
    })
    const geo = grid(24,last,1,(u,v) => {
      const i = Math.round(v*last), row = rows[i], a = -u*TAU
      const [right, forward] = basis[i]
      const k = 1 + folds * (Math.cos(6*a + 4*v) + .57*Math.sin(11*a - 7*v))
      return path[i].clone().addScaledVector(right,Math.cos(a)*row[3]*k)
        .addScaledVector(forward, Math.sin(a)*(row[4] ?? row[3])*k).toArray()
    })
    const n = geo.attributes.normal
    for (let i=0; i<=last; i++) {
      const j = i*25
      const m = V().fromBufferAttribute(n,j).add(V().fromBufferAttribute(n,j+24)).normalize()
      n.setXYZ(j,...m.toArray())
      n.setXYZ(j+24,...m.toArray())
    }
    add(geo,tint)
  }

  function stroke(points, radius, tint) {
    const path = new THREE.CatmullRomCurve3(points.map(p=>V(...p)))
    add(new THREE.TubeGeometry(path,points.length*3,radius,7,false),tint)
  }

  function finish() {
    const result = new THREE.BufferGeometry()
    result.setIndex(index)
    for (const [key, data, size] of [['position',pos,3],['normal',norm,3],['albedo',color,3],['flutter',weight,1],['edge',edge,1]]) {
      result.setAttribute(key,new THREE.Float32BufferAttribute(data,size))
    }
    return result
  }
  return { add, oval, loft, stroke, finish }
}

function legs({loft,oval,stroke}) {
  for (const side of [-1,1]) {
    const near = side < 0
    const hip = V(side*.095,.889,-side*.045)
    const knee = near ? V(-.396,.514,.266) : V(.356,.463,-.146)
    const foot = near ? V(-.616,.096,.224) : V(.607,.096,-.166)
    const along = (a,b,rows) => rows.map(([t,...size]) => [...a.clone().lerp(b,t).toArray(),...size])
    loft(along(knee,hip,[
      [-.12,.012],[-.073,.079,.08],[0,.122,.115],[.08,.127],[.13,.114],
      [.2,.132],[.38,.14],[.63,.147],[.84,.135],[1,.117],[1.15,.032]
    ]),navy,.043)
    oval(knee.toArray(),[.106,.102,.105],navy)
    loft(along(foot,knee,[
      [0,.056],[.12,.065],[.27,.072],[.6,.085],[.78,.097],[.91,.093],[1,.078]
    ]),shadow,.025)
    for (const t of [.14,.24,.34,.44,.54,.64]) {
      const r = .067+.033*t
      loft(along(foot,knee,[[t-.05,r],[t-.025,r+.004],[t+.044,r+.004]]),t===.54?steel:blue)
    }
    for (const t of [.69,.84]) {
      loft(along(foot,knee,[[t-.07,.097],[t-.04,.104],[t+.05,.101]]),ink)
    }
    const shin = foot.clone().lerp(knee,.84)
    oval([shin.x,.422+(near?.039:0),shin.z+.083],[.079,.081,.036],blue,[0,0,-side*.43])
    stroke([[foot.x,.134,foot.z+.061],[shin.x,.405,shin.z+.117],[knee.x,knee.y,knee.z+.109]],.006,steel)
    for (const t of near ? [.46,.59] : [.21]) {
      loft(along(knee,hip,[[t-.05,.148],[t-.03,.153],[t+.045,.153],[t+.051,.147]]),near?steel:shadow,.012)
    }
    const toe = foot.clone().add(V(side*.132,-.045,.145))
    const heel = foot.clone().add(V(-side*.041,-.042,-.045))
    for (const bottom of [true,false]) {
      const rows = along(heel,toe,[[0,.042,.045],[.18,.081,.083],[.48,.079,.057],[.84,.089,.049],[1,.067,.034],[1.06,.001,.001]])
      rows.forEach(row => {
        if (bottom) { row[1]=.018; row[4]=.019 }
        else row[1] = .04+row[4]*.68
      })
      loft(rows,bottom?ink:shadow,0,up)
    }
    loft(along(foot,knee,[[-.086,.063],[.004,.085],[.115,.083],[.132,.07]]),ink)
    loft(along(foot,knee,[[.047,.086],[.076,.086]]),scarf)
  }
}

function coat({loft,oval,stroke,add}) {
  loft([[0,.736,0,.122,.099],[0,.832,0,.21,.137],[0,.951,0,.17,.127],[0,1.046,0,.153,.105]],navy,.046)
  loft([[.007,.918,0,.156,.113],[.002,1.026,0,.161,.116],[-.008,1.074,0,.186,.125],
    [-.012,1.102,0,.165,.115],[-.021,1.226,-.009,.188,.133],[-.026,1.334,-.02,.221,.138],
    [-.033,1.398,-.025,.223,.128],[-.032,1.444,-.026,.153,.101],[-.02,1.485,-.03,.083,.075]],blue,.033)
  // Overlapping panels of the sleeveless coat.
  for (const s of [-1,1]) {
    const path = [[s*.109-.027,1.434,.07],[s*.062-.018,1.324,.125],[-.014,1.235,.135],
      [-s*.071,1.135,.113],[-s*.125,1.017,.089]]
    stroke(path,.023,shadow)
    stroke(path.map(([x,y,z])=>[x+s*.021,y,z+.01]),.0055,gold)
    stroke([[s*.061-.019,1.428,-.12],[s*.155,1.31,-.119],[s*.137,1.132,-.069],[s*.15,1.002,-.054]],.009,steel)
  }
  oval([-.012,1.312,.149],[.035,.035,.012],ink)
  oval([-.012,1.312,.159],[.024,.024,.008],gold)
  oval([-.012,1.312,.166],[.016,.016,.006],jade)
  // A stitched circular wind motif on the back.
  for (let i=0; i<3; i++) {
    const plume = Array.from({length:13}, (_,j)=>{
      const angle = TAU*i/3 + j*.19, r = .015 + .064*j/12
      return [-.026+r*Math.cos(angle),1.274+r*Math.sin(angle),-.157+.24*r]
    })
    stroke(plume,.005,gold)
  }
  loft([[0,.881,0,.207,.148],[.005,.917,0,.203,.153],[.009,.95,0,.197,.141],
    [.005,.968,0,.199,.147],[0,1.006,0,.181,.137],[0,1.021,0,.188,.131]],scarf,.02)
  loft([[.003,.92,0,.207,.154],[.006,.956,0,.201,.149]],ink)
  oval([.051,.936,.152],[.042,.036,.012],gold)
  oval([.051,.936,.164],[.026,.022,.007],ink)
  // Split tails, wider at the hem.
  for (const s of [-1,1]) {
    const tail = (u,v) => {
      const k = (v-.5)*(.23+.12*u)
      return [s*(.105+.53*u+.06*Math.sin(4*u)+k*.66),.946-u*.49+.108*u*u+k*.44,
        -.082-.18*u+.073*Math.sin(8*u+v)-k*.5]
    }
    add(grid(32,8,1,tail),s<0?lining:shadow,.67)
  }
  loft([[-.014,1.417,-.021,.095],[-.006,1.56,-.038,.071]],skin)
}

function arms({loft,oval,stroke}) {
  const right = V(-.207,1.447,.022), elbow = V(-.284,1.79,.05), wrist = V(-.265,2.142,.04)
  const left = V(.177,1.367,-.063), joint = V(.445,1.155,-.074), off = V(.689,.984,.018)
  for (const [a,b,c] of [[right,elbow,wrist],[left,joint,off]]) {
    oval(a.toArray(),[.11,.11,.108],navy)
    const rows = (p,q,profile) => profile.map(([t,r]) => [...p.clone().lerp(q,t).toArray(),r])
    loft(rows(a,b,[[-.15,.06],[.04,.11],[.26,.106],[.43,.083],[.67,.078],[.88,.072],[1,.06]]),shadow,.035)
    loft(rows(a,b,[[-.08,.096],[.06,.118],[.23,.121],[.41,.101],[.44,.087]]),navy,.019)
    loft(rows(a,b,[[.29,.12],[.33,.116]]),gold)
    loft(rows(a,b,[[.35,.114],[.414,.106]]),ink)
    oval(b.toArray(),[.073,.073,.073],shadow)
    loft(rows(b,c,[[-.05,.065],[.14,.083],[.38,.077],[.68,.061],[1,.044]]),ink,.025)
    for (let i = 0; i < 6; i++) {
      const t = .205+.112*i, r = .097-.048*t
      loft(rows(b,c,[[t-.045,r],[t,r+.003],[t+.069,r-.003]]),i%2?steel:0x90a5b4)
    }
    loft(rows(b,c,[[.76,.064],[.8,.066],[.965,.058],[1.07,.047]]),shadow)
    loft(rows(b,c,[[.845,.066],[.893,.064]]),scarf)
    const line = [.14,.51,.797].map(t => b.clone().lerp(c,t).add(V(0,0,.102-t*.041)).toArray())
    stroke(line,.013,ink)
    stroke(line.map(([x,y,z])=>[x,y,z+.012]),.0038,jade)
  }
  // Open right hand. Fingers curl up around the lower hemisphere.
  oval([-.265,2.181,.04],[.067,.043,.061],shadow)
  oval([-.265,2.199,.04],[.071,.03,.066],skin)
  for (let i=0; i<5; i++) {
    const a = [-2.92,-2.23,-1.63,-1.04,.34][i]
    const length = [.116,.14,.149,.14,.119][i]
    const joints = [[.31,2.199,.019],[.56,2.213,.017],[.84,2.249,.013],[1,2.282,.01],[1.005,2.289,.002]]
    loft(joints.map(([t,y,r]) => [-.265+length*t*Math.cos(a),y-Math.abs(i-2)*.009,.04+length*t*Math.sin(a),r]), skin,0,V(0,.98,.2))
  }
  oval([.73,.96,.046],[.088,.048,.051],shadow,[-.2,-.4,-.44])
  for (let i=0; i<5; i++) {
    const x = [.739,.777,.784,.787,.778][i], y = .925+i*.008
    const z = .105-.023*i, dx = [.021,.074,.106,.094,.076][i], dy = [.071,.071,.047,.03,.006][i]
    loft([[x,y,z,.015],[x+dx*.46,y-dy*.34,z+.018,.014],
      [x+dx*.86,y-dy*.68,z+.024,.011],[x+dx,y-dy,z+.023,.008],[x+dx,y-dy-.007,z+.023,.002]],skin)
  }
}

function head({loft,oval,stroke,add}) {
  const angles = [-.24,-.23,-.07]
  const pivot = V(.009,1.638,-.038)
  const rotation = new THREE.Euler(...angles,'YXZ')
  const point = ([x,y,z,...size]) => [...V(x,y,z).applyEuler(rotation).add(pivot).toArray(),...size]
  const face = (rows,tint) => loft(rows.map(point),tint)
  face([[0,-.151,.044,.035,.036],[0,-.116,.027,.086,.081],[0,-.033,0,.126,.125],
    [0,.052,-.004,.131,.127],[0,.112,-.01,.103,.095],[0,.153,-.012,.015,.021]],skin)
  for (const s of [-1,1]) {
    oval(point([s*.121,-.026,-.012]),[.02,.037,.019],skin,angles)
    oval(point([s*.128,-.048,.002]),[.01,.011,.01],gold)
    const eye = (x,y,z,radii,tint,roll=0) =>
      oval(point([s*x,y,z]),radii,tint,[angles[0],angles[1]+s*.36,angles[2]+s*roll])
    eye(.054,.007,.113,[.041,.015,.009],ink,.22)
    eye(.054,.004,.116,[.036,.011,.009],0xffecd6,.22)
    eye(.047,.005,.126,[.012,.013,.005],gold)
    eye(.047,.005,.13,[.006,.011,.004],ink)
    eye(.043,.01,.134,[.003,.003,.002],silver)
    stroke([[s*.014,.017,.13],[s*.057,.034,.116],[s*.094,.042,.088]].map(point),.005,shadow)
  }
  face([[0,-.155,.028,.061,.056],[0,-.114,.012,.102,.117],
    [0,-.066,.009,.128,.136],[0,-.028,.01,.13,.135]],ink)
  stroke([[-.113,-.026,.075],[-.049,-.03,.132],[0,-.012,.146],[.049,-.03,.132],[.113,-.026,.075]].map(point),.007,navy)
  stroke([[0,-.115,.128],[0,-.075,.146],[0,-.018,.147]].map(point),.004,blue)

  // Layered, swept silver locks. Each lock narrows to a single point.
  const rand = randomStream(34)
  oval(point([0,.079,-.031]),[.149,.132,.154],steel,angles)
  for (let k=0; k<3; k++) {
    const count = [17,13,10][k]
    for (let i=0; i<count; i++) {
      const a = TAU*(i/count+k*.037), x = Math.cos(a), z = Math.sin(a)
      const bang = z>.58 && k===0
      const r = [.135,.119,.079][k]
      const y = [.088,.148,.195][k]
      const h = (bang ? .048+rand()*.045 : -.084+.085*rand()) + .142*k
      const tip = bang ? [x*r-.049,h,.157] : [x*r*1.37+.078+k*.04,h,z*r*1.37-.09]
      const tone = k===0 && !bang ? [steel,0x91acbf] : [silver,0xe6edee,0xadc6d6]
      face([[x*r*.44,y,-.049+z*r*.4,.054,.061],[x*r*.9,y+.002,-.029+z*r,.057,.052],
        [(x*r+tip[0])*.5,(y+h)*.5+.026,(z*r+tip[2])*.54-.012,.035,.033],
        [...tip,.001,.001]],tone[i%tone.length])
    }
  }
  // Thick collar and two separate, freely twisting scarf ends.
  loft([[-.018,1.4,-.018,.156,.144],[-.029,1.441,-.011,.175,.167],
    [-.022,1.488,-.011,.154,.151],[-.013,1.523,-.009,.163,.148],
    [-.004,1.541,-.009,.133,.119]],scarf,.024)
  stroke([[-.171,1.506,.024],[-.072,1.477,.132],[.022,1.463,.152],[.114,1.477,.097],[.14,1.511,-.006]],.01,lining)
  for (const end of [0,1]) {
    const ribbon = (u,v) => {
      const a = (v-.5)*(.146-end*.052)*(1-.33*u)
      const x = .038+u*(1.14-end*.23)
      const y = 1.491+(.22-end*.155)*u+.077*Math.sin(7*u+end)*u
      const twist = Math.sin(u*8+end)*1.35
      return [x-u**8*(1-Math.abs(v*2-1))*.086, y+a*Math.cos(twist), -.117-.17*u+a*Math.sin(twist)]
    }
    add(grid(64,10,1,ribbon),end?lining:scarf,1)
  }
}

const toonVertex = `
  attribute vec3 albedo;
  attribute float flutter, edge;
  varying float hem;
  uniform float time, spread;
  varying vec3 tint, world, direction;
  void main() {
    vec3 p = position;
    float f = flutter*flutter;
    float a = p.x*10.-time*6.5+p.y*4.;
    float gust = .38+.62*spread;
    p.y += f*(.13*sin(a)+.051*cos(a*1.3+time*2.))*gust - f*(1.-spread)*.39;
    p.z += f*(.16*sin(a*.57+time*2.)-.09)*gust;
    float lean = smoothstep(.85,1.48,p.y)*(1.-smoothstep(1.63,2.14,p.y));
    p.x += lean*.007*sin(time*2.);
    p.y += lean*.006*cos(time*2.6);
    #ifdef OUTLINE
      p += normal*.0036;
    #endif
    tint = albedo;
    hem = edge;
    direction = normal;
    world = p;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

const toonFragment = `
  varying vec3 tint, world, direction;
  varying float hem;
  uniform vec3 core;
  uniform float charge, burst;
  void main() {
    vec3 n = normalize(direction);
    vec3 eye = normalize(cameraPosition-world);
    vec3 ray = normalize(core-world);
    float power = (charge+burst*.22)*max(0.,dot(n,ray));
    float key = dot(n,normalize(vec3(-.51,.73,.62)));
    float side = smoothstep(.06,.13,key);
    float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
    vec3 shade = mix(vec3(.45,.54,.71),vec3(.97,.99,1.),side);
    shade += .18*smoothstep(.68,.73,key);
    float stitch = abs(abs(hem-.5)-.41);
    vec3 fabric = mix(tint,vec3(1.,.68,.28),1.-smoothstep(.011,.039,stitch));
    vec3 c = fabric*shade;
    c += vec3(.02,.2,.27)*pow(power,3.)*(.79-.55*tint.g);
    c += vec3(.24,.63,.81)*rim*power;
    c += vec3(.015,.15,.25)*exp(-3.*max(.0,distance(world,core)-.52))*charge;
    c += vec3(.19,.36,.52)*smoothstep(.47,.53,dot(n,vec3(.66,.33,-.66)))*rim;
    gl_FragColor = vec4(c,1.);
  }
`

export function makeHero(scene,uniforms) {
  const actor = sculpt()
  legs(actor)
  coat(actor)
  arms(actor)
  head(actor)
  const geometry = actor.finish()
  mesh(scene, geometry, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, vertexShader: toonVertex, fragmentShader: toonFragment
  }))
  mesh(scene, geometry, new THREE.ShaderMaterial({
    defines: { OUTLINE: 1 }, uniforms, side: THREE.BackSide, vertexShader: toonVertex,
    fragmentShader: 'void main(){gl_FragColor=vec4(.019,.028,.061,1.);}'
  }))
}

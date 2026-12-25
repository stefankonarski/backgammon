/// <reference types="@webgpu/types" />
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const scene = new THREE.Scene()
const angle = 30 * Math.PI/180
const halfHeight = 403*Math.cos(angle)
const camera = new THREE.OrthographicCamera(-500,500,halfHeight,-halfHeight,1,3000)
camera.position.set(500,403-1200*Math.sin(angle),1200*Math.cos(angle))
camera.lookAt(500,403,0)

const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true})
const key = new THREE.DirectionalLight(0xffeed9,2.1)
key.position.set(-6,4,7)
const rim = new THREE.DirectionalLight(0xffe6cd,1.3)
rim.position.set(4,4,1)
scene.add(key,rim,new THREE.HemisphereLight(0xfff8ef,0x84634f,1.6))
const pieces = new THREE.Group()
scene.add(pieces)

const profile = [
  [0,0],[27,0],[29,1],[30,3],[30,9],[29.6,11],[28,12.6],[26,13.3],
  [23,13.5],[22.3,13.2],[21.5,12.1],[20.7,12.1],[20,12.9],[18,13],[0,13]
]
const checker = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)),64)
checker.rotateX(Math.PI/2)
const ivory = new THREE.MeshPhongMaterial({color:0xf9dfad,specular:0xffeacc,shininess:95})
const ebony = new THREE.MeshPhongMaterial({color:0x161618,specular:0x858585,shininess:95})
const plane = new THREE.PlaneGeometry(1,1)

function paintedTexture(paint: (ctx: CanvasRenderingContext2D) => void) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 128
  paint(tile.getContext('2d')!)
  const texture = new THREE.CanvasTexture(tile)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const shadow = new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,map:paintedTexture(ctx => {
  const fade = ctx.createRadialGradient(64,64,0,64,64,64)
  fade.addColorStop(0,'#090400ef')
  fade.addColorStop(.63,'#090400aa')
  fade.addColorStop(1,'#09040000')
  ctx.fillStyle = fade
  ctx.fillRect(0,0,128,128)
})})

const die = new RoundedBoxGeometry(39,39,39,3,5)
const faces = new Map<number,THREE.MeshPhongMaterial>()
function face(value: number) {
  const cached = faces.get(value)
  if (cached) return cached
  const map = paintedTexture(ctx => {
    ctx.fillStyle = value < 0 ? '#282527' : '#ffebc5'
    ctx.fillRect(0,0,128,128)
    ctx.fillStyle = value < 0 ? '#fff7de' : '#1f120a'
    for (const dot of ['', '4', '08', '048', '0268', '02468', '023568'][Math.abs(value)]) {
      const n = Number(dot)
      ctx.beginPath()
      ctx.arc(28+n%3*36,28+Math.floor(n/3)*36,10,0,2*Math.PI)
      ctx.fill()
    }
  })
  const material = new THREE.MeshPhongMaterial({map,shininess:48})
  faces.set(value,material)
  return material
}

type Stone = {x:number,y:number,black:boolean,raised:boolean}
function layout(board: HTMLElement) {
  const stones: Stone[] = []
  for (const row of board.querySelectorAll('.row')) {
    const top = row.classList.contains('top')
    const homeLeft = row.classList.contains('home-left')
    row.querySelectorAll('button').forEach((point,column) => {
      const slot = homeLeft ? 13-column : column
      const center = 20 + (slot+.5+(slot === 6 ? .025 : slot > 6 ? .05 : 0))*68.4
      const x = homeLeft ? 1000-center : center
      const chips = point.querySelectorAll('.chip')
      chips.forEach((chip,i) => {
        const distance = 67+i*62
        stones.push({x,y:top ? 806-distance : distance,black:chip.classList.contains('black'),
          raised:point.classList.contains('selected') && i === chips.length-1})
      })
    })
  }
  return stones
}

function cast(size: number) {
  const shade = new THREE.Mesh(plane,shadow)
  shade.scale.set(size,size,1)
  pieces.add(shade)
  return shade
}

let previous: Stone[] = []
let active: HTMLElement | undefined
let lastRoll = ''
let frame = 0

renderer.domElement.addEventListener('webglcontextlost',() => {
  cancelAnimationFrame(frame)
  active?.classList.remove('rendered')
})
renderer.domElement.addEventListener('webglcontextrestored',() => {
  const host = active?.querySelector<HTMLElement>('board-scene')
  if (active && host?.isConnected) draw(active,host)
})

export function draw(board: HTMLElement,host: HTMLElement) {
  cancelAnimationFrame(frame)
  if (renderer.getContext().isContextLost()) return
  if (active !== board) {
    active?.classList.remove('rendered')
    previous = []
    active = board
  }
  const style = getComputedStyle(board)
  ebony.color.set(style.getPropertyValue('--dark-stone').trim() || '#161618')
  ivory.color.set(style.getPropertyValue('--pale-stone').trim() || '#f9dfad')
  const gold = document.body.dataset.design === 'gold'
  ebony.specular.set(gold ? 0x739eff : 0x858585)
  rim.color.set(gold ? 0x669aff : 0xffe6cd)
  const width = Math.min(1800,Math.ceil(board.clientWidth*2))
  if (renderer.domElement.width !== width) renderer.setSize(width,Math.round(width*.806),false)
  host.append(renderer.domElement)
  board.classList.add('rendered')
  pieces.clear()
  const stones = layout(board)
  const same = (a: Stone,b: Stone) => a.x === b.x && a.y === b.y && a.black === b.black
  const removed = previous.filter(old => !stones.some(s => same(old,s)))
  const animate = board.id === 'board' && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const tweens: ((t:number) => void)[] = []
  for (const stone of stones) {
    const mesh = new THREE.Mesh(checker,stone.black ? ebony : ivory)
    pieces.add(mesh)
    const shade = cast(91)
    const {x,y,raised} = stone
    function place(px:number,py:number,h:number) {
      mesh.position.set(px,py,h)
      shade.position.set(px+4+h*.22,py-5-h*.28,0)
    }
    const start = removed.find(s => s.black === stone.black)
    if (animate && removed.length <= 2 && start && !previous.some(s => same(stone,s))) {
      tweens.push(t => place(start.x+(x-start.x)*t,start.y+(y-start.y)*t,42*Math.sin(t*Math.PI)))
    } else place(x,y,raised ? 24 : 0)
  }
  previous = stones

  const roll = host.dataset.roll
  const key = host.dataset.turn + ':' + roll
  if (roll) roll.split(',').map(Number).forEach((value,i) => {
    const sign = Math.sign(value)
    const side = Math.abs(value) === 1 || Math.abs(value) === 6 ? 2 : 1
    const front = [3,4].includes(Math.abs(value)) ? 5 : 3
    const materials = [side,7-side,7-front,front,Math.abs(value),7-Math.abs(value)].map(n => face(n*sign))
    const mesh = new THREE.Mesh(die,materials)
    pieces.add(mesh)
    const shade = cast(76)
    const homeLeft = board.querySelector('.home-left')
    const x = (homeLeft ? 249 : 674)+i*77, y = 400-i*12
    function tumble(t:number) {
      const lift = 24*Math.abs(Math.sin(t*Math.PI*2))*(1-t)
      mesh.position.set(x-115*(1-t),y,20+lift)
      mesh.rotation.set((1-t)*Math.PI*2,(1-t)*Math.PI*2,i ? -.2 : .14)
      shade.position.set(mesh.position.x+7,y-9,0)
    }
    if (animate && key !== lastRoll) tweens.push(tumble)
    else tumble(1)
  })
  lastRoll = key
  const start = performance.now()
  function paint(now: number) {
    const t = Math.min(1,Math.max(0,(now-start)/280))
    for (const tween of tweens) tween(t*(2-t))
    renderer.render(scene,camera)
    if (tweens.length && t < 1 && host.isConnected) frame = requestAnimationFrame(paint)
  }
  paint(start)
}

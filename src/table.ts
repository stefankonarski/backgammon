// The same plane is used by the wooden inlays, the 3D camera and the HTML hit targets.
const surface = document.createElement('canvas')
surface.width = 2000
surface.height = 1612
const ctx = surface.getContext('2d')!
ctx.scale(2,2)

function gradient(x: number,y: number,width: number,height: number,colors: string[]) {
  const fill = ctx.createLinearGradient(x,y,x+width,y+height)
  colors.forEach((color,i) => fill.addColorStop(i/(colors.length-1),color))
  return fill
}

const finishes = {
  walnut: {
    felt:['#225337','#103923','#092817'], rail:['#df9f65','#78391f','#4b2111','#814127','#411d10','#271108'],
    pale:['#d2a066','#f1d2a0','#d3a56c'], dark:['#692514','#a34124','#702918']
  },
  olive: {
    felt:['#008e81','#006b62','#00453c'], rail:['#ffce87','#bc722d','#834011','#d89043','#9b4a1a','#602705'],
    pale:['#e7c994','#fff8db','#efdfbf','#fffce7','#dbbb8a'], dark:['#884414','#c77c36','#8a3c11']
  },
  gold: {
    felt:['#006074','#003641','#002530'], rail:['#d6a960','#292523','#0c0b0b','#212126','#151418','#b68640'],
    pale:['#875329','#e1b068','#ffdfa0','#d59e53','#a46c34'], dark:['#05132d','#0c2043','#030c20']
  },
  leather: {
    felt:['#f3d9b2','#dfc39c','#c89c70'], rail:['#df995d','#903d1a','#642813','#8d4023','#54220f','#34160a'],
    pale:['#132318','#2c3923','#112014'], dark:['#51120c','#832b1c','#531711']
  }
}
type Finish = keyof typeof finishes

function stitching(path: Path2D) {
  ctx.save()
  ctx.strokeStyle = '#35150699'
  ctx.lineWidth = 3
  ctx.stroke(path)
  ctx.strokeStyle = '#ffe1a9'
  ctx.setLineDash([4,3])
  ctx.lineWidth = 1.3
  ctx.stroke(path)
  ctx.restore()
}

function mosaic(length:number,depth:number,vertical:boolean) {
  const size = Math.min(13,depth*.43)
  ctx.fillStyle = '#532e1a'
  ctx.fillRect(0,(depth-size)/2,length,size)
  // Leave the numbered areas clear on the two horizontal rails.
  const spacing = vertical ? size*2 : 68.4
  for (let x=vertical ? 0 : 20; x<length; x+=spacing) {
    ctx.save()
    ctx.translate(!vertical && x>450 ? x+3.4 : x,depth/2)
    for (let i=0;i<8;i++) {
      ctx.rotate(Math.PI/4)
      ctx.fillStyle = i%2 ? '#f5e7cc' : '#c48b51'
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(-size*.13,size*.24)
      ctx.lineTo(0,size*.52)
      ctx.lineTo(size*.13,size*.24)
      ctx.fill()
    }
    ctx.restore()
  }
}

function rail(design:Finish,x:number,y:number,w:number,h:number,vertical = false) {
  ctx.save()
  ctx.translate(x,y)
  if (vertical) {
    ctx.translate(w,0)
    ctx.rotate(Math.PI/2)
  }
  const length = vertical ? h : w
  const depth = vertical ? w : h
  ctx.fillStyle = gradient(0,0,0,depth,finishes[design].rail)
  ctx.fillRect(0,0,length,depth)
  ctx.beginPath()
  ctx.rect(0,0,length,depth)
  ctx.clip()
  const lines = design === 'leather' ? 0 : depth*5
  for (let i=0;i<lines;i++) {
    const v = Math.random()*depth
    ctx.globalAlpha = design === 'gold' ? .14 : 1
    ctx.strokeStyle = Math.random() < .6 ? '#20070144' : '#ffc57130'
    ctx.lineWidth = Math.random()*1.3
    ctx.beginPath()
    ctx.moveTo(0,v)
    ctx.bezierCurveTo(length*.4,v+Math.sin(v/4)*9,length*.68,v-9*Math.cos(v/7),length,v+Math.random()*5)
    ctx.stroke()
  }
  if (design === 'olive') mosaic(length,depth,vertical)
  if (design === 'leather') {
    const path = new Path2D()
    for (const edge of [4,depth-4]) {
      path.moveTo(0,edge)
      path.lineTo(length,edge)
    }
    stitching(path)
  }
  ctx.restore()
}

function makeSurface(design:Finish) {
  const palette = finishes[design]
  ctx.fillStyle = gradient(0,0,900,806,palette.felt)
  ctx.fillRect(0,0,1000,806)
  for (const top of [true,false]) {
    const y = top ? 35 : 771
    for (let i=0;i<12;i++) {
      const x = 20 + (i + (i<6 ? 0 : 1.05))*68.4
      const light = (i%2 === 0) === top
      ctx.fillStyle = gradient(x,y,68,0,light ? palette.pale : palette.dark)
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+68.4,y)
      ctx.lineTo(x+34.2,y+(top ? 308 : -308))
      ctx.closePath()
      ctx.fill()
      if (design === 'gold') {
        ctx.lineWidth = 1.4
        ctx.strokeStyle = '#eabe72'
        ctx.stroke()
      }
      if (design === 'leather') {
        const seam = new Path2D()
        seam.moveTo(x+4,y)
        seam.lineTo(x+34.2,y+(top ? 276 : -276))
        seam.lineTo(x+64.4,y)
        stitching(seam)
        continue
      }
      ctx.save()
      ctx.clip()
      if (design === 'olive') {
        for (let n=0;n<150;n++) {
          ctx.fillStyle = light ? '#ffffff42' : '#42100020'
          ctx.beginPath()
          ctx.ellipse(x+Math.random()*68,y+(top ? 1 : -1)*Math.random()*308,7,3,Math.random()*3,0,Math.PI*2)
          ctx.fill()
        }
      }
      for (let j=0;j<90;j++) {
        const u = x+Math.random()*68
        ctx.strokeStyle = Math.random() < .5 ? '#35110615' : '#fff1be1c'
        ctx.lineWidth = Math.random()*1.8
        ctx.beginPath()
        ctx.moveTo(u,y)
        ctx.quadraticCurveTo(u+6,y+(top ? 130 : -130),u-3,y+(top ? 308 : -308))
        ctx.stroke()
      }
      ctx.restore()
    }
  }
  for (const x of [20,502]) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x,35,410,736)
    ctx.clip()
    ctx.lineWidth = 36
    ctx.shadowColor = '#100a04'
    ctx.shadowBlur = 33
    ctx.strokeRect(x-18,17,446,772)
    ctx.restore()
  }
  rail(design,0,0,1000,35)
  rail(design,0,771,1000,35)
  rail(design,0,0,20,806,true)
  rail(design,912,0,88,806,true)
  rail(design,430,0,72,806,true)
  for (const y of [2,766]) {
    ctx.fillStyle = gradient(445,y,42,0,['#8b5319','#ffd684','#c28335','#ffe6a1','#9d6224'])
    ctx.fillRect(445,y,42,38)
    ctx.fillStyle = '#3e220d'
    ctx.fillRect(465,y,2,38)
    for (const x of [455,477]) for (const offset of [8,30]) {
      ctx.beginPath()
      ctx.arc(x,y+offset,2.4,0,2*Math.PI)
      ctx.fill()
    }
  }
  const pixels = ctx.getImageData(0,0,surface.width,surface.height)
  for (let i=0;i<pixels.data.length;i+=4) {
    const grain = (Math.random() + Math.random()-1)*31
    for (let c=0;c<3;c++) pixels.data[i+c] += grain
  }
  ctx.putImageData(pixels,0,0)
}

const textures = new Map<Finish,string>()
function applySurface() {
  const design = document.body.dataset.design as Finish
  const texture = textures.get(design)
  if (texture) {
    document.body.style.setProperty('--table',texture)
    return
  }
  makeSurface(design)
  surface.toBlob(blob => {
    if (!blob || textures.has(design)) return
    const url = 'url(' + URL.createObjectURL(blob) + ')'
    textures.set(design,url)
    if (document.body.dataset.design === design) document.body.style.setProperty('--table',url)
  },'image/jpeg',.94)
}

applySurface()
new MutationObserver(() => {
  applySurface()
  update()
}).observe(document.body,{attributes:true,attributeFilter:['data-design']})

const graphics = import('./scene.js').catch(() => undefined)
let frame = 0

function update() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    const board = document.querySelector<HTMLElement>('dialog[open] .board') ?? document.querySelector<HTMLElement>('#board')!
    const host = board.querySelector<HTMLElement>('board-scene')
    if (!host || !document.body.classList.contains('depth')) return
    try {
      const scene = await graphics
      if (host.isConnected && scene) scene.draw(board,host)
    } catch {
      // The perspective and sculpted CSS pieces remain usable without WebGL.
      board.classList.remove('rendered')
    }
  })
}

customElements.define('board-scene',class extends HTMLElement {
  connectedCallback() { update() }
  disconnectedCallback() { update() }
})
window.addEventListener('resize',update)
new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['class']})
new MutationObserver(update).observe(document.querySelector('dialog')!,{attributes:true,attributeFilter:['open']})

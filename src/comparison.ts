import { boardView, button } from './board.js'
import { human, off, moved, type Step, type Game, type Choice } from './game.js'
import { comparison, grade, explanation, type Evaluation } from './analysis.js'
import { player, type Decision } from './archive.js'
import { stepLabel } from './playback.js'
import { locale, t } from './i18n.js'

export const decimal = (n: number) => n.toLocaleString(locale, {minimumFractionDigits:2, maximumFractionDigits:3})
export const signed = (n: number) => (n >= 0.0005 ? '+' : '') + decimal(Math.abs(n)<0.0005 ? 0 : n)
export const labels = {wait:t('Weiterspielen'),offer:t('Verdoppeln'),take:t('Annehmen'),pass:t('Ablehnen')}

export function notation(choice: Choice) {
  return Array.isArray(choice) ? choice.map(stepLabel).join(' ') : labels[choice]
}

// The SVG shares the board's coordinate system, including the CSS 3D transform.
export function arrows(game: Game, steps: Step[], recommended: boolean) {
  const color = recommended ? '#007845' : '#175aca'
  const sign = recommended ? 1 : -1
  const side = game.turn
  const point = (index:number,from:boolean) => {
    const edge = index === 0 || index === 25
    const top = edge ? (side === human) === from : index > 12
    const col = top ? index - 13 : 12 - index
    const slot = edge ? (from ? 6 : 13) : col + Number(col>=6)
    const x = 20 + (slot + .5)*68.4
    return {x:game.color === 'black' ? 1000-x : x, y:(top ? 145 : 655)}
  }
  let board = game.board
  return steps.map(({from,to,die},i) => {
    const a=point(from,true), b=point(to,false)
    const hit = to !== off(side) && board[to] === -side
    board = moved(board,side,[{from,to,die}])
    const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy)
    const ux=dx/length, uy=dy/length
    const repeats=steps.slice(0,i).filter(step=>step.from===from && step.to===to).length
    // Stack repeated doubles along parallel tracks, inside the board edges.
    const lane=sign*(26+repeats*31)
    const sx=a.x-uy*lane, sy=a.y+ux*lane
    const ex=b.x-uy*lane, ey=b.y+ux*lane
    const fraction = repeats%2 && length>120 ? .65 : .38
    const x=sx+dx*fraction, y=sy+dy*fraction
    const path='M'+sx+' '+sy+' L'+ex+' '+ey
    return `<g class="${recommended ? 'recommended' : 'played'}" fill="${color}">
      <path d="${path}" stroke="white" stroke-width="16"/>
      <path d="${path}" stroke="${color}" stroke-width="10" ${recommended ? '' : 'stroke-dasharray="20 8"'}/>
      <path transform="translate(${ex} ${ey}) rotate(${Math.atan2(dy,dx)*180/Math.PI})" d="M8 0L-21 -18L-21 18Z" stroke="white" stroke-width="3"/>
      <circle cx="${x}" cy="${y}" r="22" stroke="white" stroke-width="4"/>
      <text x="${x}" y="${y+11}" fill="white" font-size="32" font-weight="800" text-anchor="middle">${i+1}</text>
      ${hit ? `<text x="${ex}" y="${ey+(ey<400?-32:56)}" stroke="white" stroke-width="6" paint-order="stroke" font-size="45" text-anchor="middle">✕</text>` : ''}
    </g>`
  }).join('')
}

export function comparisonPanel(game: Game, d: Decision, result: Evaluation, title: string, choice?: Choice) {
  const {played,best,loss,options,close}=comparison(d,result,choice)
  const moves = Array.isArray(played.choice)
  const variants = [played,best,...options.filter(o=>o!==played && o!==best).slice(0,3)]
  const cards = variants.slice(0,2).map((o,i) => {
    const text = `<strong>${i ? t('Empfehlung') : title}</strong><b>${decimal(o.mwc)} %</b><span>${notation(o.choice)}</span>`
    return moves ? button('path-'+i,text) : '<div>'+text+'</div>'
  }).join('')
  const controls = moves ? `<div class="tools paths">${button('source',t('Start'))}${button('both',t('Beide'))}
    ${button('backstep','−')}${button('step','+')}</div><small class="step-info"></small>` : ''
  const alternatives = moves && variants.length>2 ? '<details><summary>'+t('Alternativen')+'</summary>'+
    variants.slice(2).map((o,i)=>button('path-'+(i+2),notation(o.choice)+' · '+decimal(o.mwc)+' %','item')).join('')+'</details>' : ''
  const html = `<small>${t('Geschätzte Matchgewinnchance')} · ${player(game,d.by)}</small>
    <div class="choices">${cards}</div>${controls}
    <p><b>${grade(loss)} · ${decimal(loss)} ${t('PP')} ${t('Verlust')}</b>${close?' · '+t('Knappe Bewertung'):''}</p>
    <p>${explanation(d,result,choice)}</p>${alternatives}`
  function connect(article:HTMLElement) {
    if (!moves) return
    const board=article.querySelector<HTMLElement>('.board')!
    const get=(name:string)=>article.querySelector<HTMLButtonElement>('[data-action="'+name+'"]')!
    const back=get('backstep'), step=get('step')
    back.setAttribute('aria-label',t('Voriger Teilzug'))
    step.setAttribute('aria-label',t('Nächster Teilzug'))
    const paths = variants.map(o=>o.choice as Step[])
    let variant = -1, count = 0
    function draw(index:number,n:number) {
      variant=index
      count=n
      const path=paths[index] || []
      const steps=path.slice(0,n)
      const overlay=index===-1 ? arrows(game,paths[0],false)+arrows(game,paths[1],true) : arrows(game,steps,index===1)
      board.innerHTML=boardView(game,undefined,steps,false).html +
        '<svg class="paths-overlay" viewBox="0 0 1000 800" preserveAspectRatio="none" aria-hidden="true">'+overlay+'</svg>'
      back.disabled=n===0
      step.disabled=index>=0 && n===path.length
      article.querySelector<HTMLElement>('.step-info')!.textContent=index<0 ?
        (index===-1 ? t('Gestrichelt gespielt · durchgezogen empfohlen') : t('Ausgangsstellung')) :
        n+'/'+path.length + (n ? ' · '+stepLabel(path[n-1])+' · ⚄ '+path[n-1].die : '')
      for (const [i,name] of ['source','both',...paths.map((_,j)=>'path-'+j)].entries()) {
        get(name).setAttribute('aria-pressed',String(i===index+2))
      }
    }
    get('source').onclick=()=>draw(-2,0)
    get('both').onclick=()=>draw(-1,0)
    paths.forEach((path,i)=>{get('path-'+i).onclick=()=>draw(i,path.length)})
    back.onclick=()=>draw(variant,count-1)
    step.onclick=()=>draw(Math.max(0,variant),count+1)
    draw(-1,0)
  }
  return {html,connect}
}

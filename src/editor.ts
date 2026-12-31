import { boardView, button } from './board.js'
import { type Game, type Position, type Side, bar, canDouble, cpu, human, isMatchLength,
  legalTurns, matchLengths, newGame, other, remaining, type MatchLength } from './game.js'
import { t } from './i18n.js'
import { positionOf } from './playback.js'

export function invalidPosition(p: Position) {
  if (p.board.length!==26 || !p.board.every(Number.isInteger) || p.board[0]>0 || p.board[25]<0 ||
      [remaining(p.board,human),remaining(p.board,cpu)].some(n=>n<1 || n>15))
    return t('Pro Seite müssen 1 bis 15 Steine im Spiel sein. Prüfe auch die Bar.')
  if (!isMatchLength(p.target) || [p.score[1],p.score[-1]].some(n=>!Number.isInteger(n) || n<0 || n>=p.target))
    return t('Beide Punktzahlen müssen unter dem Matchziel liegen.')
  if (![human,cpu].includes(p.turn) || ![0,2].includes(p.dice.length) || p.dice.some(n=>!Number.isInteger(n)||n<1||n>6))
    return t('Wähle beide Würfel oder lasse beide frei.')
  if (![1,2,4,8,16].includes(p.cube) || ![0,human,cpu].includes(p.owner) || (p.cube===1)!==(p.owner===0) ||
      (p.owner && p.score[other(p.owner)]+p.cube/2>=p.target))
    return t('Prüfe Cube und Besitz. Nur ein einfacher Cube ist neutral. Die letzte Verdopplung muss möglich sein.')
  if (p.crawford && (p.cube!==1 || p.target===1 ||
      [p.score[1],p.score[-1]].filter(n=>n===p.target-1).length!==1))
    return t('Bei Crawford fehlt genau einer Seite ein Punkt und der Cube steht auf 1.')
  if (p.board[0] && p.board[25] && p.board.slice(1,7).every(n=>n>=2) && p.board.slice(19,25).every(n=>n<=-2))
    return t('Beide Seiten sind auf der Bar dauerhaft blockiert.')
  if (!p.dice.length && !canDouble({...newGame(p.target),...p,stage:'before'}))
    return t('Verdoppeln ist hier nicht möglich. Gib einen Wurf ein.')
  if (p.dice.length && !legalTurns(p)[0].length) return t('Kein legaler Zug. Du musst aussetzen.')
}

// The practice board always takes the active player's perspective.
export function studyGame(source:Game): Game {
  const pos = positionOf(source)
  let black = source.color==='black'
  if (pos.turn===cpu) {
    pos.board=pos.board.slice().reverse().map(n=>-n)
    pos.score={1:pos.score[-1],'-1':pos.score[1]}
    pos.owner=pos.owner===0 ? 0 : pos.owner===human ? cpu : human
    pos.turn=human
    black=!black
  }
  return {...newGame(pos.target),...pos,color:black?'black':'white',stage:pos.dice.length?'moving':'before'}
}

export function editorGame(source?:Game) {
  const g = newGame(5)
  if (source) {
    Object.assign(g,structuredClone(positionOf(source)))
    g.target ||= 5
    g.color = source.color
  } else g.dice=[6,4]
  return g
}

function select(name:string,label:string,values:readonly number[],value:number,display:(n:number)=>string=String) {
  return `<label>${label}<select name="${name}">${values.map(n=>
    '<option value="'+n+'" '+(n===value?'selected':'')+'>'+display(n)+'</option>').join('')}</select></label>`
}

export function editorForm(g:Game) {
  const side=(n:number)=>n===0?'neutral':(n===human)===(g.color!=='black')?t('Weiß'):t('Schwarz')
  const die=(n:number)=>n ? String(n) : '–'
  const score=(n:Side)=>`<label>${t('Spielstand')} · ${side(n)}<input name="score${n}" type="number" min="0" max="14" value="${g.score[n]}"></label>`
  return `<div class="board"></div>
    <div class="tools paint">${button('white',t('Weiß')+' +')}${button('black',t('Schwarz')+' +')}${button('remove',t('Ausspielen')+' −')}</div>
    <p class="stock"></p><small>${t('Tippe auf ein Feld oder die Bar. Ausspielen legt einen Stein ins Fach. Mit + setzt du ihn wieder ein.')}</small>
    <div class="editor-fields">
    ${select('turn',t('Am Zug'),[1,-1],g.turn,side)}
    ${select('die1',t('Würfel 1'),[0,1,2,3,4,5,6],g.dice[0]||0,die)}
    ${select('die2',t('Würfel 2'),[0,1,2,3,4,5,6],g.dice[1]||0,die)}
    ${select('target',t('Matchlänge'),matchLengths,g.target)}${score(human)}${score(cpu)}
    ${select('cube','Cube',[1,2,4,8,16],g.cube)}
    ${select('owner',t('Besitz'),[0,1,-1],g.owner,side)}
    <label>Crawford<input name="crawford" type="checkbox" ${g.crawford?'checked':''}></label></div>
    <small>${t('Ohne Wurf wird die Verdopplung geprüft. Geübt wird aus Sicht der Seite am Zug.')}</small>
    <p role="alert"></p>${button('evaluate',t('Stellung analysieren'),'primary')}
    <div class="tools">${button('reset',t('Zurücksetzen'))}${button('clear',t('Brett leeren'))}</div>${button('leave',t('Zurück'))}`
}

export function connectEditor(article:HTMLElement,game:Game,analyze:()=>void) {
  const board=article.querySelector<HTMLElement>('.board')!
  const alert=article.querySelector<HTMLElement>('[role=alert]')!
  const value=(n:string)=>article.querySelector<HTMLInputElement>('[name="'+n+'"]')!.valueAsNumber
  const option=(n:string)=>Number(article.querySelector<HTMLSelectElement>('[name="'+n+'"]')!.value)
  const control=(name:string)=>article.querySelector<HTMLButtonElement>('[data-action="'+name+'"]')!
  const white=game.color==='black'?cpu:human
  let tool:Side|0=0
  function redraw() {
    alert.textContent=''
    game.stage=game.dice.length ? 'moving' : 'before'
    board.innerHTML=boardView(game,undefined,[],false).html
    article.querySelector('.stock')!.textContent=t('Ausgespielt')+' · '+t('Weiß')+' '+(15-remaining(game.board,white))+
      ' · '+t('Schwarz')+' '+(15-remaining(game.board,white===human?cpu:human))
    for (const point of board.querySelectorAll<HTMLButtonElement>('.point,.bar')) {
      point.disabled=false
      point.onclick=event=>{
        event.stopPropagation()
        const n=Number(point.dataset.point)
        const i=n===-1?0:n
        if (!tool) game.board[i]-=Math.sign(game.board[i])
        else if (game.board[i]*tool<0 || ((i===0||i===25) && bar(tool)!==i))
          return void (alert.textContent=t('Dieses Feld gehört der anderen Seite.'))
        else if (remaining(game.board,tool)>=15)
          return void (alert.textContent=t('Spiele zuerst einen Stein dieser Farbe aus.'))
        else game.board[i]+=tool
        redraw()
      }
    }
  }
  function choose(action:string) {
    tool=action==='remove'?0:action==='white'?white:white===human?cpu:human
    for (const n of ['remove','white','black']) control(n).setAttribute('aria-pressed',String(n===action))
  }
  for (const n of ['remove','white','black']) control(n).onclick=()=>choose(n)
  choose('remove')
  control('clear').onclick=()=>{game.board.fill(0);choose('white');redraw()}
  function read() {
    game.turn=option('turn') as Side
    game.target=option('target') as MatchLength
    game.score={1:value('score1'),'-1':value('score-1')}
    game.cube=option('cube')
    game.owner=option('owner') as Side|0
    game.crawford=article.querySelector<HTMLInputElement>('[name=crawford]')!.checked
    game.dice=[option('die1'),option('die2')].filter(Boolean)
  }
  article.querySelector<HTMLElement>('.editor-fields')!.onchange=event=>{
    event.stopPropagation()
    read()
    redraw()
  }
  control('evaluate').onclick=()=>{
    read()
    const warning=invalidPosition(game)
    if (warning) alert.textContent=warning
    else analyze()
  }
  redraw()
}

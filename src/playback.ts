import { replay, player } from './archive.js'
import { moved, type Game, type Position, type Step, type Side } from './game.js'
import { boardView, button, history } from './board.js'
import { t } from './i18n.js'

export type Frame = Position & Pick<Game,'stage'|'result'> & { count:number, label:string, rolled?:boolean }
export type Roll = { index:number, position:Position, opening:boolean, steps?:Step[] }

export function positionOf({board,turn,dice,score,cube,owner,target,crawford}: Position): Position {
  return {board,turn,dice,score:{...score},cube,owner,target,crawford}
}

export function stepLabel({from,to}: Step) {
  return (from === 0 || from === 25 ? 'Bar' : from) + '/' + (to === 0 || to === 25 ? t('Aus') : to)
}

// The archive validator replays the actual game rules. Board arrays are
// replaced on commit, while the score mutates and needs its own snapshot.
export function timeline(game: Game) {
  const frames: Frame[] = []
  const rolls: Roll[] = []
  const name = (side: Side) => player(game,side)
  let opening = false
  replay(game,false,(state,from) => {
    const next = {...positionOf(state),stage:state.stage,result:state.result,count:state.events.length}
    const previous = frames.at(-1)
    if (!previous) {
      frames.push({...next,label:t('Ausgangsstellung')})
      return
    }
    const event = game.events[from]
    let label: string
    let rolled = false
    if ('dice' in event || event.action === 'wait') {
      rolled = true
      opening = event.action === 'opening'
      for (let i=from; i<next.count-1; i++) {
        const skipped = game.events[i]
        frames.push({...previous,count:i+1,dice:'dice' in skipped ? skipped.dice : [],
          label:'dice' in skipped ? t('Gleichstand') + ' · ' + skipped.dice.join('–') : name(previous.turn) + ' · ' + t('Weitergespielt')})
      }
      label = name(next.turn) + ' · ' + (opening ? t('Eröffnungswurf') : t('Wurf')) + ' ' + next.dice.join('–')
    } else if (event.action === 'move') {
      rolls.push({index:from,opening,position:positionOf(previous),steps:event.steps})
      let board = previous.board
      for (const step of event.steps) {
        const hit = board[step.to] === -event.by && step.to !== 0 && step.to !== 25
        board = moved(board,event.by,[step])
        frames.push({...previous,board,rolled:false,label:name(event.by) + ' · ' + stepLabel(step) + (hit ? ' ✕ ' + t('Treffer') : '')})
      }
      label = event.steps.length ? name(next.turn) + ' · ' + t('am Zug') : name(event.by) + ' · ' + t('ausgesetzt')
    } else if (event.action === 'resign') {
      if (event.accepted && previous.dice.length) rolls.push({index:from,opening,position:positionOf(previous)})
      label = name(event.by) + ' · ' + t('Aufgabe') + ' ×' + event.level + ' · ' + (event.accepted ? t('Angenommen') : t('Abgelehnt'))
    } else {
      label = name(event.by) + ' · ' + (event.action === 'offer' ? t('Angebot auf') + ' ' + next.cube * 2 :
        event.action === 'take' ? t('Angenommen') : t('Abgelehnt'))
    }
    const result = next.result
    if (result) label += ' · ' + name(result.winner) + ' ' + t('gewonnen') + ' · ' + t(result.reason) + ' +' + result.points
    frames.push({...next,label,rolled})
  })
  return {frames,rolls}
}

export function frameGame(game: Game, frame: Frame): Game {
  return {...game,...frame,events:game.events.slice(0,frame.count),steps:[]}
}

export function playback(game: Game, frames: Frame[], start: number, match: boolean) {
  const end = frames.length-1
  const actions = [button('first','⇤'),button('prior','«'),button('prev','←'),button('play','▶'),
    button('next','→'),button('following','»'),button('last','⇥')]
  return button('detail','‹ ' + t('Partien')) +
    '<p class="frame-status" role="status"></p><div class="board"></div><small class="frame-score"></small>' +
    '<input class="seek" type="range" min="0" max="' + end + '" value="' + start + '" aria-label="' + t('Wiedergabe') + '">' +
    '<div class="transport">' + actions.join('') + '</div>' +
    '<small>' + t('← → Teilzug · « » Wurf') + '</small>' +
    '<div class="tools">' + button('copy',t('Stellung bearbeiten')) + (match ? button('luck',t('Würfelglück')) : '') + '</div>' +
    '<details><summary>' + t('Partieverlauf') + '</summary>' + history(game) + '</details>'
}

export function connectPlayback(article: HTMLElement, game: Game, frames: Frame[], onFrame: (index:number)=>void) {
  const seek = article.querySelector<HTMLInputElement>('.seek')!
  const controls = article.querySelectorAll<HTMLButtonElement>('.transport button')
  const labels = [t('Anfang'),t('Voriger Wurf'),t('Zurück'),t('Abspielen'),t('Weiter'),t('Nächster Wurf'),t('Ende')]
  const play = controls[3]
  const end = frames.length-1
  let timer: number | undefined
  function stop() {
    window.clearInterval(timer)
    timer = undefined
    play.textContent = '▶'
    play.setAttribute('aria-label',labels[3])
    play.title=labels[3]
  }
  function draw(index:number) {
    if (!seek.isConnected) return stop()
    seek.value = String(index)
    const frame = frames[index]
    const g = frameGame(game,frame)
    onFrame(index)
    article.querySelector('.board')!.innerHTML = boardView(g,undefined,[],false).html
    article.querySelector('.frame-status')!.textContent = index + '/' + end + ' · ' + frame.label
    const cube = g.crawford ? 'Crawford' : '×' + g.cube + (g.owner ? ' ' + player(g,g.owner) : '')
    article.querySelector('.frame-score')!.textContent = player(g,1) + ' ' + g.score[1] + ' – ' + g.score[-1] + ' ' +
      player(g,-1) + ' · ' + cube + (g.dice.length ? ' · ⚄ ' + g.dice.join('–') : '')
    controls.forEach((button,i)=>{button.disabled = (i<3 && index===0) || (i>3 && index===end)})
    if (index === end) stop()
  }
  controls.forEach((button,i) => {
    button.setAttribute('aria-label',labels[i])
    button.title = labels[i]
    button.onclick = () => {
      const wasPlaying = timer !== undefined
      stop()
      const index = Number(seek.value)
      if (i===1 || i===5) {
        const direction = i===1 ? -1 : 1
        let target = index + direction
        while (target>0 && target<end && !frames[target].rolled) target+=direction
        return draw(target)
      }
      if (i !== 3) return draw(i===0 ? 0 : i===6 ? end : index+(i===2 ? -1 : 1))
      if (wasPlaying) return
      if (index === end) draw(0)
      play.textContent = 'Ⅱ'
      play.setAttribute('aria-label',t('Pause'))
      play.title=t('Pause')
      timer = window.setInterval(()=>draw(Number(seek.value)+1),950)
    }
  })
  seek.oninput = () => { stop(); draw(Number(seek.value)) }
  draw(Number(seek.value))
  return stop
}

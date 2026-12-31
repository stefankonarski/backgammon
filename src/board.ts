import { t } from './i18n.js'
import { type Game, type Side, type Step, cpu, human, pips, remaining, moved, relative, continuations, defaultOpponent, strengths } from './game.js'
import { player as playerName } from './archive.js'
import { rounds } from './tournament.js'

function isBlack(game: Game, side: Side) {
  return side === (game.color === 'black' ? human : cpu)
}

function chip(game: Game, side: Side, count = 0) {
  return `<span class="chip ${isBlack(game,side) ? 'black' : 'ivory'}">${count || ''}</span>`
}
function stack(game: Game, side: Side, count: number) {
  return Array.from({length: Math.min(count, 5)}, (_, i) => chip(game,side, i === 4 && count > 5 ? count : 0)).join('')
}
export function options(game: Game, selected?: number): Step[][] {
  if (game.stage !== 'moving' || game.turn !== human) return []
  const paths = continuations(game)
  const offset = game.steps.length
  const singles = paths.filter(path => path[offset]).map(path => [path[offset]])
  if (selected === undefined) return singles

  if (game.dice[0] === game.dice[1]) {
    const chains = new Map<number,Step[]>()
    for (const path of paths) {
      if (path[offset]?.from !== selected) continue
      for (let i=offset+1; i<path.length && path[i].from === path[i-1].to; i++) {
        const to = path[i].to
        if (!chains.has(to)) chains.set(to,path.slice(offset,i+1))
      }
    }
    return singles.concat([...chains.values()])
  }

  // Keep only consecutive steps with the same checker from a legal full turn.
  const pairs: Step[][] = []
  for (const path of paths) {
    const first = path[offset], second = path[offset+1]
    if (first?.from !== selected || !second || second.from !== first.to) continue
    if (!pairs.some(pair => pair[0].die === first.die)) pairs.push([first,second])
  }
  if (!pairs.length) return singles
  const target = pairs[0][1].to
  // Bearing off may already be available with a single die.
  if (singles.some(([step]) => step.from === selected && step.to === target)) return singles
  if (pairs.length > 1) {
    // Different intermediate hits must be chosen explicitly.
    const result = pairs.map(pair => moved(game.board, human, [...game.steps,...pair]))
    if (result[0].some((count,i) => count !== result[1][i])) return singles
  }
  return singles.concat(pairs)
}

function darkDie(game: Game,index: number) {
  let i = game.events.length - 1
  while (game.events[i]?.action === 'resign') i--
  const opening = game.stage === 'opening' || game.events[i]?.action === 'opening'
  return isBlack(game,opening ? (index === 0 ? human : cpu) : game.turn)
}

export function boardView(game: Game, selected?: number, steps = game.steps, interactive = true) {
  const homeLeft = game.color === 'black'
  const nameOf = (side: Side) => playerName(game, side)
  const board = moved(game.board, game.turn, steps)
  const choices = interactive ? options(game,selected) : []
  const last = game.events.at(-1)
  function point(index: number, label: string, content: string, style: string) {
    const start = choices.some(([step]) => step.from === index)
    const end = choices.find(move => move[0].from === selected && move.at(-1)!.to === index)
    const combined = end && end.length > 1
    const count = end && game.dice[0] === game.dice[1] ? end.length : 0
    if (count) label += ', ' + count + '×' + game.dice[0]
    else if (combined) label += ', ' + t('beide Würfel')
    const recent = last?.action === 'move' && last.by === cpu && last.steps.some(step => step.to === index)
    const state = selected === index ? 'selected' : end ? (combined ? 'destination combined' : 'destination') : recent ? 'recent' : ''
    return `<button data-point="${index}" class="${style} ${state}" aria-label="${label}"
      ${start ? 'data-source' : ''} ${count ? `data-count="${count}"` : ''} ${start || end ? '' : 'disabled'}>${content}</button>`
  }
  function row(side: Side) {
    const points = Array.from({length: 12}, (_, i) => {
      const n = relative(12 - i, side)
      const owner = board[n] > 0 ? human : cpu
      const count = Math.abs(board[n])
      return point(n, t('Feld') + ' ' + n + (count ? ', ' + nameOf(owner) + ' ' + count : ''),
        `<small>${n}</small>` + stack(game,owner, count), 'point ' + (n % 2 ? 'rust' : 'sand'))
    })
    points.splice(6, 0, point(side === human ? 25 : -1, 'Bar ' + nameOf(side),
      stack(game,side, Math.abs(board[side === human ? 25 : 0])), 'bar'))
    const borne = 15 - remaining(board, side)
    const tray = point(side === human ? 0 : -2, t('Ausgespielt') + ' ' + nameOf(side) + ' ' + borne,
      `<small>${borne}</small>` + '<i></i>'.repeat(borne), isBlack(game,side) ? 'tray' : 'tray light')
    points.push(tray)
    if (homeLeft) points.reverse()
    return `<div class="row ${side === human ? 'bottom' : 'top'}${homeLeft ? ' home-left' : ''}">${points.join('')}</div>`
  }
  const owner = game.owner === 0 ? 'neutral' : nameOf(game.owner)
  const roll = game.dice.map((value,i) => darkDie(game,i) ? -value : value)
  const html = row(cpu) + row(human) +
    `<board-scene data-roll="${roll.join(',')}" data-turn="${game.events.length}" aria-hidden="true"></board-scene>` +
    `<span class="cube owner${game.owner}" aria-label="${t('Verdopplungswürfel')} ${owner}">${game.crawford ? '–' : game.cube}</span>`
  function player(side: Side) {
    const active = game.stage !== 'opening' && (game.stage === 'offered' ? game.turn !== side : game.turn === side)
    return `<div class="player ${active ? 'active' : ''}">${chip(game,side)}<div>${nameOf(side)}
      <small>${pips(board, side)} Pips${side === cpu ? ' · ' + strengths[game.opponent?.strength ?? defaultOpponent.strength] : ''}</small></div><b>${game.score[side]}</b></div>`
  }
  const part = game.crawford ? 'Crawford' : t('Partie') + ' ' + game.number
  const heading = game.tournament
    ? button('bracket', `<strong>${rounds[game.tournament.round].name} ›</strong>
        <span>${game.target} ${t('Punkte')} · ${part}</span>`, 'match')
    : `<div class="match"><strong>${game.target ? matchTitle(game.target) : t('Freies Spiel')}</strong><span>${part}</span></div>`
  return {html, scores:heading + player(cpu) + player(human)}
}

export function matchTitle(target: number) {
  return target === 1 ? t('1-Punkt-Match') : target + t('-Punkte-Match')
}

export function button(action: string, text: string, style = '') {
  return `<button class="${style}" data-action="${action}">${text}</button>`
}

export function dice(game: Game, preferredDie: number) {
  const values = game.dice.length ? game.dice : [5, 3]
  const doubles = values[0] === values[1]
  const left = doubles ? 4 - game.steps.length : 2 - game.steps.length
  const pips = ['', '5', '37', '357', '1379', '13579', '134679']
  const faces = values.map((value, i) => {
    const dark = darkDie(game,i)
    const used = doubles ? !left : game.steps.some(step => step.die === value)
    const dots = [...pips[value]].map(n => `<i style="grid-area:${Math.ceil(+n/3)}/${(+n-1)%3+1}"></i>`).join('')
    const canChoose = !doubles && !game.steps.length && game.turn === human && game.stage === 'moving'
    return `<button class="die ${dark ? 'dark' : ''} ${used ? 'used' : ''} ${canChoose && preferredDie === value ? 'chosen' : ''}"
      aria-label="${dark ? t('Schwarzer Würfel') : t('Weißer Würfel')} ${value}" data-die="${value}" ${canChoose ? '' : 'disabled'}>${dots}</button>`
  })
  return `<div class="dice">${faces.join('')}${doubles ? '<strong>× ' + left + '</strong>' : ''}</div>`
}

export function tap(game: Game, index: number, preferredDie: number, selected?: number) {
  const choices = options(game,selected)
  const destinations = choices.filter(move => move[0].from === selected && move.at(-1)!.to === index)
  if (destinations.length) {
    const move = destinations.find(([step]) => step.die === preferredDie) ?? destinations[0]
    game.steps.push(...move)
    return undefined
  } else if (choices.some(([step]) => step.from === index)) {
    selected = selected === index ? undefined : index
  }
  return selected
}

export function history(game: Game) {
  const entries = game.events.map(event => {
    if ('dice' in event) return event.dice.join(' · ')
    const player = playerName(game, event.by)
    if (event.action === 'resign') return player + ' · ' + t('Aufgabe') + ' ×' + event.level +
      ' · ' + (event.accepted ? t('Angenommen') : t('Abgelehnt'))
    if ('steps' in event) {
      const moves = event.steps.map(({from,to}) => (from === 25 || from === 0 ? 'Bar' : from) + '/' +
        (to === 25 || to === 0 ? t('Aus') : to))
      return player + ' · ' + (moves.join(' ') || t('ausgesetzt'))
    }
    return player + ' · ' + ({take:t('Angenommen'), pass:t('Abgelehnt'), offer:t('Verdoppelt'), wait:t('Weitergespielt')})[event.action]
  })
  return entries.length ? '<ol reversed>' + entries.reverse().map(text => '<li>' + text + '</li>').join('') + '</ol>' : t('Noch keine Züge.')
}

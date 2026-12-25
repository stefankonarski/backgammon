import { t } from './i18n.js'
import type { Tournament } from './tournament.js'

export type Side = 1 | -1
export const human = 1, cpu = -1
export type Step = { from: number, to: number, die: number }
export type Board = number[]
export type Score = Record<Side, number>
export const characters = {
  balanced: { name: 'Mika', style: t('Ausgewogen'), description: t('Spielt den am besten bewerteten Zug.') },
  aggressive: { name: 'Juna', style: t('Offensiv'), description: t('Schlägt gern und spielt auf Gammon.') },
  defensive: { name: 'Theo', style: t('Defensiv'), description: t('Deckt einzelne Steine und baut Anker.') }
}
export const strengths = { easy: t('Leicht'), medium: t('Mittel'), hard: t('Stark') }
export type Opponent = { style: keyof typeof characters, strength: keyof typeof strengths }
export const defaultOpponent: Opponent = { style: 'balanced', strength: 'medium' }

export function isOpponent(value: unknown): value is Opponent {
  return !!value && typeof value === 'object'
    && 'style' in value && typeof value.style === 'string' && Object.hasOwn(characters, value.style)
    && 'strength' in value && typeof value.strength === 'string' && Object.hasOwn(strengths, value.strength)
}

export const matchLengths = [1,3,5,7,9,11,15] as const
export type MatchLength = typeof matchLengths[number]
export const isMatchLength = (n: number): n is MatchLength => matchLengths.some(length => length === n)

export type Position = {
  opponent?: Opponent
  board: Board
  turn: Side
  dice: number[]
  target: 0 | MatchLength
  score: Score
  cube: number
  owner: Side | 0
  crawford: boolean
}
export type Choice = Step[] | 'offer' | 'wait' | 'take' | 'pass'
type Result = { winner: Side, points: number, reason: 'Einfach' | 'Gammon' | 'Backgammon' | 'Abgelehnt' }
type Event =
  | { action: 'opening' | 'roll', dice: number[] }
  | { action: 'offer' | 'take' | 'pass' | 'wait', by: Side }
  | { action: 'resign', by: Side, level: number, accepted: boolean }
  | { action: 'move', by: Side, steps: Step[] }
export type Game = Position & {
  color?: 'white' | 'black'
  trainer?: boolean
  first?: Record<number, Choice>
  tournament?: Tournament
  finishedAt?: number
  opponent: Opponent
  version: 1
  id: string
  match: string
  number: number
  initialScore: Score
  stage: 'opening' | 'before' | 'offered' | 'accepted' | 'moving' | 'finished'
  steps: Step[]
  events: Event[]
  result?: Result
}
export const other = (side: Side): Side => side === human ? cpu : human
export const bar = (side: Side) => side === human ? 25 : 0
export const off = (side: Side) => bar(other(side))
export const relative = (point: number, side: Side) => side === human ? point : 25 - point

export function newGame(target: Position['target'], previous?: Game, opponent = defaultOpponent): Game {
  const board = Array(26).fill(0)
  for (const [point, count] of [[24, 2], [13, 5], [8, 3], [6, 5]]) {
    board[point] = count
    board[25 - point] = -count
  }
  const score = previous ? { ...previous.score } : { 1: 0, '-1': 0 }
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
  const crawford = !!previous && target > 0 && Math.max(...Object.values(score)) === target - 1
    && Math.max(...Object.values(previous.initialScore)) < target - 1
  return {
    version: 1, id, match: previous?.match ?? id, number: (previous?.number ?? 0) + 1,
    opponent: { ...(previous?.opponent ?? opponent) },
    ...(previous?.color && {color:previous.color}),
    tournament: previous?.tournament, ...(previous?.trainer ? {trainer:true} : {}),
    target, initialScore: { ...score }, score, board, turn: human, stage: 'opening',
    cube: 1, owner: 0, dice: [], steps: [], crawford, events: []
  }
}

export function remaining(board: Board, side: Side) {
  return board.reduce((sum, count) => sum + Math.max(0, count * side), 0)
}
export function pips(board: Board, side: Side) {
  return board.reduce((sum, count, i) => sum + Math.max(0, count * side) * relative(i, side), 0)
}

function singleSteps(board: Board, side: Side, die: number): Step[] {
  const steps: Step[] = []
  let furthest = 0
  for (let distance = 25; distance > 0; distance--) {
    const from = relative(distance, side)
    if (board[from] * side <= 0) continue
    furthest ||= distance
    const to = relative(Math.max(0, distance - die), side)
    if (distance > die ? board[to] * side >= -1 :
        furthest <= 6 && (distance === die || distance === furthest)) {
      steps.push({ from, to, die })
    }
    if (distance === 25) break
  }
  return steps
}

export function moved(board: Board, side: Side, steps: Step[]) {
  const copy = [...board]
  for (const { from, to } of steps) {
    copy[from] -= side
    if (to === off(side)) continue
    if (copy[to] === -side) {
      copy[bar(other(side))] -= side
      copy[to] = 0
    }
    copy[to] += side
  }
  return copy
}

// Enumerate both orders first. Only complete legal sequences may guide a tap.
export function legalTurns({board, turn, dice}: Position): Step[][] {
  if (dice.length !== 2) return []
  const orders = dice[0] === dice[1] ? [Array(4).fill(dice[0])] : [dice, [...dice].reverse()]
  const paths: Step[][] = []
  function search(state: Board, order: number[], path: Step[]) {
    const options = path.length < order.length ? singleSteps(state, turn, order[path.length]) : []
    if (!options.length) paths.push(path)
    for (const step of options) search(moved(state, turn, [step]), order, [...path, step])
  }
  for (const order of orders) search(board, order, [])
  const length = paths.reduce((max, path) => Math.max(max, path.length), 0)
  const highest = length === 1 ? Math.max(...paths.map(path => path[0]?.die ?? 0)) : 0
  return paths.filter(path => path.length === length && (!highest || path[0].die === highest))
}

export function continuations(game: Game) {
  return legalTurns(game).filter(path => game.steps.every((step, index) =>
    path[index]?.from === step.from && path[index].to === step.to && path[index].die === step.die))
}

// Play a unique outcome or the common prefix leading up to a real choice.
export function playForced(game: Game) {
  if (game.turn !== human || game.stage !== 'moving') return
  const paths = continuations(game)
  const first = paths[0]
  if (!first?.[game.steps.length]) return
  const outcome = moved(game.board,human,first).join()
  if (paths.every(path => moved(game.board,human,path).join() === outcome)) {
    game.steps.push(...first.slice(game.steps.length))
    return
  }
  for (let i=game.steps.length; i<first.length; i++) {
    const step = first[i]
    if (!paths.every(path => path[i].from === step.from && path[i].to === step.to && path[i].die === step.die)) break
    game.steps.push(step)
  }
}

export function canDouble(game: Game) {
  return game.stage === 'before' && !game.crawford && (!game.owner || game.owner === game.turn)
    && (!game.target || game.score[game.turn] + game.cube < game.target)
}

export function offer(game: Game) {
  if (!canDouble(game)) throw new Error('Verdoppeln nicht möglich')
  game.events.push({ action: 'offer', by: game.turn })
  game.stage = 'offered'
}

function finish(game: Game, multiplier: number) {
  const points = multiplier * game.cube || game.cube
  const reason = (['Abgelehnt', 'Einfach', 'Gammon', 'Backgammon'] as const)[multiplier]
  game.score[game.turn] += points
  game.result = { winner: game.turn, points, reason }
  game.stage = 'finished'
}

export function respond(game: Game, take: boolean) {
  if (game.stage !== 'offered') throw new Error('Kein Angebot')
  const by = other(game.turn)
  game.events.push({ action: take ? 'take' : 'pass', by })
  if (!take) return finish(game, 0)
  game.owner = by
  game.cube *= 2
  game.stage = 'accepted'
}

export function resignationLimit(game: Game) {
  if (game.turn !== human || !['before','moving','accepted'].includes(game.stage) ||
      game.steps.length || game.first?.[game.events.length]) return 0
  if (remaining(game.board,human) < 15) return 1
  return game.board.slice(19).some(n => n > 0) ? 3 : 2
}

// Take the full current stake, or any offer that wins the match.
export function resign(game: Game, level: number) {
  const max = resignationLimit(game)
  if (!Number.isInteger(level) || level < 1 || level > max) throw new Error('Ungültige Aufgabe')
  const accepted = level === max || (game.target > 0 && game.score[cpu] + level*game.cube >= game.target)
  game.events.push({action:'resign', by:human, level, accepted})
  if (accepted) {
    game.turn = cpu
    game.dice = []
    finish(game,level)
  }
  return accepted
}

function die() {
  let n: number
  do { n = crypto.getRandomValues(new Uint8Array(1))[0] } while (n >= 252)
  return 1 + n % 6
}

export function roll(game: Game, draw = die) {
  const opening = game.stage === 'opening'
  if (!opening && game.stage !== 'before' && game.stage !== 'accepted') throw new Error('Ungültiger Wurf')
  if (canDouble(game)) game.events.push({ action: 'wait', by: game.turn })
  do {
    game.dice = [draw(), draw()]
    game.events.push({ action: opening ? 'opening' : 'roll', dice: game.dice })
  } while (opening && game.dice[0] === game.dice[1])
  if (opening) game.turn = game.dice[0] > game.dice[1] ? human : cpu
  game.stage = 'moving'
}

export function commit(game: Game) {
  const complete = continuations(game).some(path => path.length === game.steps.length)
  if (game.stage !== 'moving' || !complete) throw new Error('Ungültiger Zug')
  game.board = moved(game.board, game.turn, game.steps)
  game.events.push({ action: 'move', by: game.turn, steps: game.steps })
  game.steps = []
  game.dice = []
  if (!remaining(game.board, game.turn)) {
    const loser = other(game.turn)
    const trapped = game.board.some((count, i) => count * loser > 0 && relative(i, loser) >= 19)
    return finish(game, remaining(game.board, loser) < 15 ? 1 : trapped ? 3 : 2)
  }
  game.turn = other(game.turn)
  game.stage = 'before'
}

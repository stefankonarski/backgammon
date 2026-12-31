import { t } from './i18n.js'
import {
  type Game, type Position, type Side, type Choice, legalTurns, canDouble, characters, commit, cpu, defaultOpponent,
  human, isMatchLength, resign, isOpponent, newGame, offer, other, respond, roll
} from './game.js'
import { bracket, entrants, rounds } from './tournament.js'

export const storageKey = 'backgammon.v1'
export type { Choice } from './game.js'
export type Decision = { position: Position, by: Side, played: Choice, index: number }

export function player(game: Game, side: Side) {
  if (side === human) return t('Du')
  const cup = game.tournament
  return cup ? entrants[bracket(cup)[cup.round][0].pair[1]!].name : characters[game.opponent?.style ?? defaultOpponent.style].name
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('Ungültiges Partieprotokoll')
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  return Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([key, value]) => Object.hasOwn(b, key) && same(value, (b as Record<string, unknown>)[key]))
}

function validId(id: string) {
  return typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
}

export function matchWinner(g: Game) {
  return g.target && g.result && g.score[g.result.winner] >= g.target ? g.result.winner : undefined
}

function validateCup(g: Game) {
  const cup = g.tournament!
  const {draw, scores, round} = cup
  check(validId(cup.id) && Number.isInteger(round) && rounds[round]?.target === g.target)
  check(Array.isArray(draw) && draw.length === 8 && draw[0] === 0 && entrants.every((_, i) => draw.includes(i)))
  check(Array.isArray(scores) && scores.length === 7)
  const tree = bracket(cup)
  for (const {score, pair, target} of tree.flat()) {
    if (score === null) continue
    check(pair.every(id => id !== undefined) && Array.isArray(score) && score.length === 2 &&
      score.every(n => Number.isSafeInteger(n) && n >= 0) && Math.min(...score) < target && Math.max(...score) >= target)
  }
  const current = tree[round][0]
  check(current.pair[0] === 0 && current.pair[1] && entrants[current.pair[1]].style === g.opponent.style)
  check(same(current.score, matchWinner(g) ? [g.score[human], g.score[cpu]] : null))
  check(round !== 0 || cup.id === g.match)
}

// Reuse the game's own state transitions. roll() consumes opening ties and
// emits the implicit wait event, so compare the entire generated event span.
export function replay(saved: Game, collect = true, observe?: (state: Game, from: number) => void) {
  check(saved.finishedAt === undefined || (Number.isSafeInteger(saved.finishedAt) && saved.finishedAt > 0 && saved.finishedAt <= 8640000000000000))
  check(saved.version === 1 && validId(saved.id) && validId(saved.match) && (saved.target === 0 || isMatchLength(saved.target)))
  check(Number.isSafeInteger(saved.number) && saved.number >= 1 && (saved.number === 1) === (saved.id === saved.match))
  check(saved.color === undefined || saved.color === 'white' || saved.color === 'black')
  check(saved.opponent === undefined || isOpponent(saved.opponent))
  check(Array.isArray(saved.events) && saved.stage === 'finished' && typeof saved.crawford === 'boolean')
  const state = newGame(saved.target)
  const {initialScore, target} = saved
  for (const side of [human, cpu] as const) {
    const n = initialScore[side]
    check(Number.isSafeInteger(n) && n >= 0 && (!target || n < target))
    state.score[side] = n
  }
  check((saved.number === 1) === (initialScore[1] + initialScore[-1] === 0))
  check(!saved.crawford || (target && Math.max(initialScore[1], initialScore[-1]) === target - 1))
  state.crawford = saved.crawford
  if (saved.first !== undefined) check(saved.first && typeof saved.first === 'object' && !Array.isArray(saved.first))
  observe?.(state,-1)
  let verified = 0
  const decisions: Decision[] = []
  function add(played: Choice, by: Side, index: number) {
    const first = saved.first?.[index]
    if (first !== undefined) {
      verified++
      check(by === human)
      if (Array.isArray(played)) check(legalTurns(state).some(path => same(path, first)))
      else if (by === state.turn) check(first === 'offer' || first === 'wait')
      else check(first === 'take' || first === 'pass')
    }
    if (!collect) return
    const {board, turn, dice, cube, owner, crawford, score} = state
    decisions.push({played, by, index, position: {board, turn, dice, cube, owner, crawford, target, score: {...score}}})
  }
  while (state.events.length < saved.events.length) {
    const i = state.events.length
    const event = saved.events[i]
    switch (event.action) {
      case 'opening': case 'wait': case 'roll': {
        if (canDouble(state)) add('wait', state.turn, i)
        let d = 0
        roll(state, () => {
          const next = saved.events[state.events.length]
          check('dice' in next && Array.isArray(next.dice))
          const value = next.dice[d++ % 2]
          check(Number.isInteger(value) && value >= 1 && value <= 6)
          return value
        })
        break
      }
      case 'resign':
        resign(state,event.level)
        break
      case 'move':
        check(Array.isArray(event.steps) && event.steps.length <= 4 && event.steps.every(step =>
          Number.isInteger(step.die) && Number.isInteger(step.from) && Number.isInteger(step.to)))
        if (event.steps.length) add(event.steps, state.turn, i)
        state.steps = event.steps
        commit(state)
        break
      case 'offer':
        add('offer', state.turn, i)
        offer(state)
        break
      case 'take': case 'pass':
        add(event.action, other(state.turn), i)
        respond(state, event.action === 'take')
        break
      default: throw new Error('Unbekannte Aktion')
    }
    for (let j = i; j < state.events.length; j++) check(same(state.events[j], saved.events[j]))
    observe?.(state,i)
  }
  check(verified === Object.keys(saved.first ?? {}).length)
  check(state.result)
  for (const key of ['board','score','turn','cube','owner','dice','steps','result'] as const) check(same(state[key], saved[key]))
  if (saved.tournament !== undefined) validateCup(saved)
  return decisions
}

export function exportArchive(games: Game[]) {
  return JSON.stringify({format:'backgammon.archive', version:1, games})
}

export function byMatch(games: Game[]) {
  const matches = new Map<string, Game[]>()
  for (const g of games) {
    if (!matches.has(g.match)) matches.set(g.match, [])
    matches.get(g.match)!.push(g)
  }
  for (const group of matches.values()) group.sort((a,b) => a.number - b.number)
  return matches
}

export function additions(json: string, previous: Game[]) {
  const data = JSON.parse(json)
  check(data.format === 'backgammon.archive' && data.version === 1 && Array.isArray(data.games))
  const known = new Map(previous.map(g => [g.id, g]))
  const fresh: Game[] = []
  for (const game of data.games as Game[]) {
    replay(game, false)
    game.opponent ??= {...defaultOpponent}
    const existing = known.get(game.id)
    if (existing) {
      check(existing.number === game.number && existing.match === game.match && same(existing.events, game.events) && same(existing.score, game.score)
        && existing.target === game.target && same(existing.opponent, game.opponent)
        && existing.tournament?.id === game.tournament?.id && same(existing.tournament?.draw, game.tournament?.draw)
        && existing.tournament?.round === game.tournament?.round && existing.crawford === game.crawford)
      continue
    }
    fresh.push(game)
    known.set(game.id, game)
  }
  const cups = new Map<string, Game>()
  for (const g of known.values()) {
    if (!g.tournament) continue
    const earlier = cups.get(g.tournament.id)
    if (earlier) check(same(earlier.tournament!.draw, g.tournament.draw) && earlier.opponent.strength === g.opponent.strength)
    cups.set(g.tournament.id, g)
  }
  for (const group of byMatch([...known.values()]).values()) {
    for (let i = 1; i < group.length; i++) {
      const prev = group[i-1], g = group[i]
      check(prev.number < g.number && !matchWinner(prev) && prev.target === g.target && same(prev.opponent, g.opponent)
        && prev.tournament?.id === g.tournament?.id && prev.tournament?.round === g.tournament?.round)
      if (prev.number + 1 === g.number) {
        check(same(prev.score, g.initialScore) && newGame(g.target, prev).crawford === g.crawford)
      }
    }
  }
  return fresh
}

export function statistics(input: Game[]) {
  const games = [...new Map(input.map(g => [g.id,g])).values()]
  const matches = new Map<string,Side>(), cups = new Map<string,Side>()
  const cubes = {1:{offer:0,take:0,pass:0}, '-1':{offer:0,take:0,pass:0}}
  for (const game of games) {
    const winner = matchWinner(game)
    if (winner) {
      matches.set(game.match, winner)
      if (game.tournament && (winner === cpu || game.tournament.round === 2)) cups.set(game.tournament.id, winner)
    }
    for (const e of game.events) {
      if (e.action === 'offer' || e.action === 'take' || e.action === 'pass') cubes[e.by][e.action]++
    }
  }
  function record(winners: Side[]) {
    const wins = winners.filter(side => side === human).length
    return {wins, losses:winners.length - wins}
  }
  return {games:record(games.map(g => g.result!.winner)), matches:record([...matches.values()]), cups:record([...cups.values()]), cubes}
}

import { outcomes, rollValues, type LuckReport } from './luck.js'
import type { Evaluation, Report } from './analysis.js'
import { execFile } from 'node:child_process'
import {
  bar, defaultOpponent, legalTurns, moved, other, relative,
  type Board, type Opponent, type Position, type Side, type Step
} from './game.js'

// GNU Position ID encodes each stack in unary, starting with the opponent.
function positionId({board, turn}: Position) {
  const bytes = Buffer.alloc(10)
  let bit = 0
  for (const side of [other(turn), turn]) {
    for (let distance = 1; distance <= 25; distance++) {
      const count = board[relative(distance, side)] * side
      for (let n = 0; n < count; n++, bit++) bytes[bit >> 3] |= 1 << (bit % 8)
      bit++
    }
  }
  return bytes.toString('base64').slice(0, 14)
}

// Normalize the player on roll to player 1. Evaluate an offer from the
// offerer's perspective, so both double and response use the same equities.
export function gnubgId(position: Position) {
  const { turn, owner, cube, dice, score, target, crawford } = position
  const match = Buffer.alloc(9)
  const [big = 0, small = 0] = [...dice].sort((a, b) => b - a)
  match[0] = Math.log2(cube) | ((owner === 0 ? 3 : owner === turn ? 1 : 0) << 4)
    | 64 | (crawford ? 128 : 0)
  match.writeUInt32LE(1 | 8 | (big << 7) | (small << 10) | (target << 13), 1)
  if (target) {
    match[4] = score[other(turn)] << 4
    match[6] = score[turn] << 3
  }
  match[8] = 4 // Jacoby off
  return positionId(position) + ':' + match.toString('base64')
}

function runEngine(commands: string[], signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const process = execFile('/usr/games/gnubg', ['-tqr'], {signal, timeout: 12000, maxBuffer: 8 * 1024 * 1024}, (error, stdout) => {
      if (error) return reject(error)
      resolve(stdout)
    })
    process.stdin?.on('error', reject)
    process.stdin?.end([...commands, ''].join('\n'))
  })
}

export async function simulateMatch(target: 5 | 7, seed: number, signal?: AbortSignal) {
  const result = await runEngine([
    'set display off',
    'set player both gnubg',
    'set player both chequerplay evaluation plies 0',
    'set player both cubedecision evaluation plies 0',
    'set seed ' + seed,
    'new match ' + target,
    'show score'
  ],signal)
  const score = result.trim().match(/The score .*is: \S+ (\d+), \S+ (\d+) \(match to \d+ points[^)]*\)$/)
  if (!score || Math.max(+score[1], +score[2]) < target) throw new Error('Incomplete GNU match')
  return { score: [Number(score[1]), Number(score[2])] }
}

async function evaluate(position: Position, signal?: AbortSignal): Promise<string> {
  const id = gnubgId(position)
  const {style, strength} = position.opponent ?? defaultOpponent
  const plies = { easy: 0, medium: 1, hard: 2 }[strength]
  const alternatives = position.dice.length && style !== 'balanced' ? 8 : 1
  const stdout = await runEngine([
    'set player both human',
    'set gnubgid ' + id,
    'set evaluation chequerplay evaluation plies ' + plies,
    'set evaluation chequerplay evaluation deterministic on',
    'set evaluation chequerplay evaluation noise ' + (strength === 'easy' && position.dice.length ? '0.01' : '0'),
    'set evaluation cubedecision evaluation plies 2',
    'hint ' + alternatives
  ],signal)
  const result = stdout.split('Setting GNUbg ID ' + id)[1]
  if (!result) throw new Error('Position rejected')
  return result
}

// GNU groups repeated moves and may omit intermediate points (13/3(2)).
// Compare the resulting board with complete legal sequences, including hits.
function destination(position: Position, notation: string) {
  const board = [...position.board]
  const side: Side = position.turn
  for (const move of notation.trim().split(/\s+/)) {
    const repeat = Number(move.match(/\((\d+)\)$/)?.[1] ?? 1)
    const points = move.replace(/\(\d+\)$/, '').split('/')
    const from = relative(points[0] === 'bar' ? 25 : Number(points[0]), side)
    board[from] -= repeat * side
    for (const point of points.slice(1)) {
      if (point.includes('*')) {
        board[relative(parseInt(point), side)] = 0
        board[relative(0, side)] -= side
      }
    }
    const last = points.at(-1)!
    if (last !== 'off') board[relative(parseInt(last), side)] += repeat * side
  }
  return board
}

function preference(style: Opponent['style'], board: Board, side: Side, gammon: number) {
  if (style === 'aggressive') {
    // Prioritize hits, then the engine's chance of winning a gammon.
    return Math.abs(board[bar(other(side))]) * 2 + gammon
  }
  if (style === 'defensive') {
    let blots = 0, anchors = 0
    for (let distance = 1; distance <= 24; distance++) {
      const count = board[relative(distance, side)] * side
      if (count === 1) blots++
      if (distance >= 19 && count >= 2) anchors++
    }
    // At most six anchors, so covering a blot always takes priority.
    return anchors - 7 * blots
  }
  return 0
}

function chooseMove(position: Position, paths: Step[][], result: string) {
  const {style} = position.opponent ?? defaultOpponent
  const hints = /^\s*(\d+)\.\s+Cube(?:ful|less)\s+\S+\s+(.+?)\s+(Eq\.|MWC):\s+([+-]?\d+\.\d+).*$/gm
  let bestEquity: number | undefined
  let bestPreference = -Infinity
  let selected: Step[] | undefined
  for (const hint of result.matchAll(hints)) {
    const [, rank, notation, metric, equity] = hint
    if (rank === '1') bestEquity = Number(equity)
    // The style threshold is in equity units, not match win percentages.
    if (bestEquity === undefined || (metric === 'MWC' && rank !== '1')) break
    if (Math.round((bestEquity - Number(equity)) * 1000) > 35) break
    const board = destination(position, notation)
    const gammon = result.slice(hint.index + hint[0].length).match(/^\s*\d+\.\d+\s+(\d+\.\d+)/)?.[1]
    const score = preference(style, board, position.turn, Number(gammon ?? 0))
    if (score <= bestPreference) continue
    const steps = paths.find(path => moved(position.board, position.turn, path).every((n, i) => n === board[i]))
    if (steps) {
      selected = steps
      bestPreference = score
    }
  }
  if (!selected) throw new Error('Missing legal engine move: ' + result.slice(-500))
  return selected
}

export async function decide(position: Position, signal?: AbortSignal) {
  if (position.dice.length) {
    const paths = legalTurns(position)
    if (paths.length === 1 || paths[0].length === 0) return { steps: paths[0] }
    return { steps: chooseMove(position, paths, await evaluate(position,signal)) }
  }
  const result = await evaluate(position,signal)
  const action = result.match(/Proper cube action: (.+?), (take|pass|beaver)/i)
  if (!action) throw new Error('Missing cube decision: ' + result.slice(-500))
  return { double: /^(optional )?(re)?double$/i.test(action[1]), take: action[2] !== 'pass' }
}

// GNU can print a rounded zero as -0.000% for both moves and cube actions.
function matchChance(value: string) {
  const chance = Number(value)
  if (!Number.isFinite(chance) || chance < 0 || chance > 100) throw new Error('Invalid MWC: ' + value)
  return chance === 0 ? 0 : chance
}

const analysisSettings = {format: 1, movePlies: 0, cubePlies: 2}

function engineName(stdout: string) {
  const name = stdout.match(/^GNU Backgammon [\d.]+/m)?.[0]
  if (!name) throw new Error('Missing engine version')
  return name
}

export async function analysisConfig() {
  return {...analysisSettings, engine:engineName(await runEngine(['show version']))}
}

export async function analyze(positions: Position[], signal?: AbortSignal, depth: 0|1|2|3 = 0): Promise<Report> {
  const movePlies = depth === 3 ? 0 : depth
  const cubePlies = depth === 3 ? 3 : analysisSettings.cubePlies
  // By default GNU only deepens a shortlist. Evaluate every legal outcome
  // at the requested depth, including the move actually played.
  const filters = Array.from({length:movePlies},(_,i) => 'set evaluation movefilter ' + movePlies + ' ' + i + ' -1 0 0')
  const stdout = await runEngine([
    'set player both human', 'set output mwc on', 'set output digits 4',
    'set evaluation chequerplay evaluation plies ' + movePlies,
    'set evaluation cubedecision evaluation plies ' + cubePlies,
    ...filters,
    ...positions.flatMap(p => ['set gnubgid ' + gnubgId(p), 'hint 10000'])
  ],signal)
  const engine = engineName(stdout)
  const parts = stdout.split('Setting GNUbg ID ').slice(1)
  if (!engine || parts.length !== positions.length) throw new Error('Incomplete analysis')
  const results = positions.map((p, i): Evaluation => {
    const text = parts[i]
    if (!text.startsWith(gnubgId(p))) throw new Error('Wrong analysis position')
    if (!p.dice.length) {
      const equity = (label: string) => {
        const match = text.match(new RegExp('^\\s*\\d+\\.\\s+' + label + '\\s+([+-]?\\d+\\.\\d+)%', 'mi'))
        if (!match) throw new Error('Missing cube equity: ' + label)
        return matchChance(match[1])
      }
      return {wait:equity('No double'), take:equity('Double, take'), pass:equity('Double, pass')}
    }
    const paths = new Map(legalTurns(p).map(steps => [moved(p.board, p.turn, steps).join(), steps]))
    const moves = []
    for (const hint of text.matchAll(/^\s*\d+\.\s+Cube(?:ful|less)\s+\S+\s+(.+?)\s+MWC:\s+([+-]?\d+\.\d+)%/gm)) {
      const key = destination(p, hint[1]).join()
      const steps = paths.get(key)
      if (!steps) throw new Error('Unknown move ' + hint[1])
      moves.push({steps, mwc:matchChance(hint[2])})
      paths.delete(key)
    }
    if (paths.size) throw new Error('Missing move evaluations for ' + gnubgId(p))
    return {moves}
  })
  return {engine, ...analysisSettings, movePlies, cubePlies, results}
}

// A blocked roll leaves the board unchanged with the opponent on roll.
// GNU reports no hint in this case. Evaluate that position once instead.
export async function rollLuck(p: Position, opening: boolean, signal?: AbortSignal): Promise<LuckReport> {
  const cases = outcomes(p.turn,opening)
  const commands = ['set player both human','set output mwc on','set output digits 4',
    'set evaluation chequerplay evaluation plies 0','set evaluation cubedecision evaluation plies 0']
  const ids = new Map<string,boolean>()
  const keys = cases.map(({turn,dice}) => {
    const position = {...p,turn,dice}
    const blocked = !legalTurns(position)[0].length
    const id = gnubgId(blocked ? {...p,turn:other(turn),dice:[]} : position)
    ids.set(id,blocked)
    return id
  })
  for (const [id,blocked] of ids) commands.push('set gnubgid ' + id,blocked ? 'eval' : 'hint 1')
  const stdout = await runEngine(commands,signal)
  const parts = stdout.split('Setting GNUbg ID ').slice(1)
  const values = new Map<string,number>()
  for (const [i,[id,blocked]] of [...ids].entries()) {
    const part = parts[i]
    if (!part?.startsWith(id)) throw new Error('Missing roll position')
    const match = blocked ? part.match(/^\s*static:.*?%\s+([+-]?[\d.]+)%/m) :
      part.match(/^\s*1\.\s+Cube(?:ful|less).*?MWC:\s+([+-]?[\d.]+)%/m)
    if (!match) throw new Error('Missing roll chance')
    const chance = matchChance(match[1])
    values.set(id,blocked ? 100 - chance : chance)
  }
  return {...analysisSettings,cubePlies:0,engine:engineName(stdout),...rollValues(p,cases,keys.map(id => values.get(id)!))}
}

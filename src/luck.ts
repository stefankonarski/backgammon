import { other, type Position, type Side } from './game.js'
import type { AnalysisConfig } from './analysis.js'

export type Outcome = { dice: number[], turn: Side, weight: number }
export type Luck = { expected: number, actual: number, luck: number }
export type LuckReport = AnalysisConfig & Luck

// On an opening tie both players reroll. Each player starts in 15 of
// the 30 decisive outcomes. Otherwise the player on roll stays the same.
export function outcomes(turn: Side, opening: boolean) {
  const cases: Outcome[] = []
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= a; b++) {
      if (opening && a === b) continue
      cases.push({dice:[a,b],turn,weight:opening || a === b ? 1 : 2})
      if (opening) cases.push({dice:[a,b],turn:other(turn),weight:1})
    }
  }
  return cases
}

export function rollValues(p: Position, cases: Outcome[], chances: number[]): Luck {
  const [a,b] = p.dice
  let sum = 0, count = 0, actual: number | undefined
  for (const [i,{turn,dice,weight}] of cases.entries()) {
    const value = chances[i]
    if (!(value >= 0 && value <= 100)) throw new Error('Invalid roll evaluation')
    sum += weight * (turn === p.turn ? value : 100 - value)
    count += weight
    if (turn === p.turn && dice[0] === Math.max(a,b) && dice[1] === Math.min(a,b)) actual = value
  }
  if (actual === undefined) throw new Error('Missing roll')
  const expected = sum/count
  return {expected,actual,luck:actual-expected}
}

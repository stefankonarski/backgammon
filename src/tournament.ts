import { t } from './i18n.js'
import { characters, cpu, human, newGame, type Game, type Opponent } from './game.js'

export const entrants = [
  { name: t('Du'), style: 'balanced' },
  { name: characters.balanced.name, style: 'balanced' },
  { name: characters.aggressive.name, style: 'aggressive' },
  { name: characters.defensive.name, style: 'defensive' },
  { name: 'Lina', style: 'balanced' },
  { name: 'Emil', style: 'aggressive' },
  { name: 'Nora', style: 'defensive' },
  { name: 'Sam', style: 'balanced' }
] as const

// The human always occupies the top branch of the draw.
export const rounds = [
  { name: t('Viertelfinale'), target: 5, start: 0 },
  { name: t('Halbfinale'), target: 5, start: 4 },
  { name: t('Finale'), target: 7, start: 6 }
] as const

export type MatchScore = [number, number]
export type Tournament = {
  id: string
  draw: number[]
  scores: (MatchScore | null)[]
  round: number
}

export function startTournament(strength: Opponent['strength']): Game {
  const draw = entrants.map((_, index) => index)
  for (let i = draw.length - 1; i > 1; i--) {
    const j = 1 + Math.floor(Math.random() * i)
    ;[draw[i], draw[j]] = [draw[j], draw[i]]
  }
  const game = newGame(5, undefined, { style: entrants[draw[1]].style, strength })
  game.tournament = { id: game.id, draw, scores: Array(7).fill(null), round: 0 }
  return game
}

export function bracket(tournament: Tournament) {
  let players: (number | undefined)[] = tournament.draw
  return rounds.map(round => {
    const pairs = Array.from({length: players.length / 2}, (_, i) => {
      const index = round.start + i
      const score = tournament.scores[index]
      const pair = players.slice(i * 2, i * 2 + 2)
      const winner = score ? pair[score[0] > score[1] ? 0 : 1] : undefined
      return { index, pair, winner, score, target: round.target }
    })
    players = pairs.map(match => match.winner)
    return pairs
  })
}

export function recordResult(game: Game) {
  const tournament = game.tournament
  if (!tournament || !game.result || game.score[game.result.winner] < game.target) return
  const index = rounds[tournament.round].start
  tournament.scores[index] ??= [game.score[human], game.score[cpu]]
}

export function nextRound(game: Game): Game | undefined {
  const tournament = game.tournament
  if (!tournament || game.score[human] < game.target) return
  const round = tournament.round + 1
  const rival = bracket(tournament)[round]?.[0].pair[1]
  if (!rival) return
  const next = newGame(rounds[round].target, undefined, {
    style: entrants[rival].style, strength: game.opponent.strength
  })
  if (game.color) next.color = game.color
  next.tournament = { ...tournament, round }
  return next
}

export function pendingMatch(tournament: Tournament) {
  const match = bracket(tournament).flat().find(({pair, score}) =>
    !score && pair.every(id => id !== undefined && id !== 0))
  if (!match) return
  // Repeat the same dice sequence when a background request is interrupted.
  const seed = parseInt(tournament.id.slice(0, 7), 16) * 7 + match.index + 1
  return { index: match.index, seed, target: match.target }
}

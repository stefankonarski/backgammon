import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canDouble, commit, cpu, human, legalTurns, newGame, offer, respond, roll, type Game, type Side
} from '../src/game.js'
import { bracket, entrants, nextRound, pendingMatch, recordResult, startTournament } from '../src/tournament.js'
import { decide, simulateMatch } from '../src/engine.js'

function finishMatch(game: Game, winner: Side) {
  game.score[winner] = game.target - 2
  game.stage = 'before'
  game.turn = winner
  offer(game)
  respond(game, true)
  game.board.fill(0)
  game.board[winner === human ? 1 : 24] = winner
  game.board[winner === human ? 24 : 1] = -winner
  roll(game, () => 1)
  game.steps = legalTurns(game)[0]
  commit(game)
  recordResult(game)
}

test('draw, interruption, advancement and a seven-point final', () => {
  let game = startTournament('hard')
  const cup = game.tournament!
  assert.equal(new Set(cup.draw).size, 8)
  assert.equal(cup.draw[0], 0)
  assert.equal(game.opponent.style, entrants[cup.draw[1]].style)
  assert.equal(nextRound(game), undefined)
  game.stage = 'before'
  offer(game)
  respond(game, false)
  recordResult(game)
  assert.equal(cup.scores[0], null)
  game = newGame(5, game)
  assert.equal(game.score[human], 1)
  assert.equal(game.number, 2)
  assert.deepEqual(game.tournament, cup)
  finishMatch(game, human)
  assert.equal(nextRound(game), undefined)
  game = JSON.parse(JSON.stringify(game))
  const resumed = game.tournament!
  assert.deepEqual(pendingMatch(resumed), pendingMatch(cup))
  for (const index of [1, 2, 3, 5]) {
    assert.equal(pendingMatch(resumed)?.index, index)
    resumed.scores[index] = [3, 5]
  }
  assert.equal(pendingMatch(resumed), undefined)
  const semi = nextRound(game)!
  assert.equal(semi.target, 5)
  assert.equal(semi.opponent.style, entrants[cup.draw[3]].style)
  assert.notEqual(semi.match, game.match)
  assert.equal(semi.score[human], 0)
  assert.equal(semi.number, 1)
  finishMatch(semi, human)
  const final = nextRound(semi)!
  assert.equal(final.target, 7)
  assert.equal(final.tournament?.id, cup.id)
  assert.equal(final.opponent.strength, 'hard')
  assert.deepEqual(bracket(final.tournament!)[2][0].pair, [0, cup.draw[7]])
  finishMatch(final, human)
  recordResult(final)
  assert.equal(bracket(final.tournament!)[2][0].winner, 0)
  assert.equal(nextRound(final), undefined)
})

test('elimination lets the other six matches finish exactly once', () => {
  const game = startTournament('medium')
  const cup = game.tournament!
  finishMatch(game, cpu)
  assert.equal(nextRound(game), undefined)
  for (let i = 1; i < 7; i++) {
    const match = pendingMatch(cup)!
    assert.equal(match.index, i)
    assert.equal(match.target, i === 6 ? 7 : 5)
    cup.scores[i] = [match.target, 0]
  }
  assert.equal(pendingMatch(cup), undefined)
  assert.equal(bracket(cup)[2][0].winner, cup.draw[1])
})

test('GNU plays a seeded background match through post-Crawford and evaluates a final', async () => {
  const match = await simulateMatch(5, 5)
  assert.ok(Math.max(...match.score) >= 5)
  assert.deepEqual(await simulateMatch(5, 5), match)
  const game = newGame(7)
  game.score[cpu] = 6
  game.stage = 'before'
  const crawford = newGame(7, game)
  assert.equal(crawford.crawford, true)
  crawford.stage = 'before'
  assert.equal(canDouble(crawford), false)
  crawford.dice = [4, 3]
  assert.ok((await decide(crawford)).steps?.length)
})

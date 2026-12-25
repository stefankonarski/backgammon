import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canDouble, commit, legalTurns, moved, newGame, offer, pips, respond, roll,
  characters, strengths, isOpponent, type Opponent
} from '../src/game.js'
import {decide, gnubgId} from '../src/engine.js'

test('opening ties, orientation, compulsory higher die, bar priority and hits', () => {
  const g = newGame(5)
  assert.equal(pips(g.board, 1), 167)
  assert.equal(gnubgId(g), '4HPwATDgc/ABMA:cAmgAAAAAAAE')
  const sequence = [4, 4, 3, 5]
  roll(g, () => sequence.shift()!)
  assert.equal(g.turn, -1)
  assert.equal(g.events.length, 2)
  assert.equal(canDouble(g), false)
  g.board.fill(0)
  g.board[0] = -1
  g.board[5] = 1
  g.board[8] = 2
  const path = [{from: 0, to: 5, die: 5}]
  assert.deepEqual(legalTurns(g), [path])
  assert.equal(moved(g.board, -1, path)[25], 1)
  g.board[3] = 2
  assert.deepEqual(legalTurns(g), [path])
  g.board[5] = 2
  assert.ok(legalTurns(g).every(steps => !steps.length))
})

test('must use both dice when possible and all four on doubles', () => {
  const game = newGame(0)
  game.board.fill(0)
  game.board[7] = 1
  game.board[5] = -2
  game.dice = [2, 1]
  assert.deepEqual(legalTurns(game), [[{from:7,to:6,die:1}, {from:6,to:4,die:2}]])
  game.dice = [1, 1]
  game.board[5] = 0
  assert.equal(legalTurns(game)[0].length, 4)
})

test('oversized bear-off and all three victory types', () => {
  for (const [losers, trapped, points] of [[14, 0, 1], [15, 0, 2], [15, 1, 3]]) {
    const g = newGame(0)
    g.board.fill(0)
    g.board[3] = 1
    g.board[1] = 1
    g.board[18] = -losers + trapped
    g.board[0] = -trapped
    g.stage = 'moving'
    g.dice = [6, 5]
    assert.ok(legalTurns(g).every(path => path[0].from === 3))
    g.steps = legalTurns(g)[0]
    commit(g)
    assert.equal(g.result?.points, points)
  }
})

test('take, redouble, pass at old value, Crawford once, dead cube', () => {
  const game = newGame(5)
  game.stage = 'before'
  offer(game)
  respond(game, true)
  assert.equal(game.owner, -1)
  assert.equal(game.cube, 2)
  game.stage = 'before'
  assert.equal(canDouble(game), false)
  game.turn = -1
  offer(game)
  respond(game, false)
  assert.equal(game.score[-1], 2)
  game.score[-1] = 4
  const crawford = newGame(5, game)
  crawford.stage = 'before'
  assert.equal(canDouble(crawford), false)
  crawford.score[1]++
  const post = newGame(5, crawford)
  post.stage = 'before'
  assert.ok(canDouble(post))
  post.turn = -1
  assert.equal(canDouble(post), false)
})

test('GNU Backgammon chooses legal moves, waits, doubles, takes, passes and redoubles', async () => {
  const g = newGame(5)
  assert.deepEqual(await decide(g), {double:false, take:true})
  g.dice = [6, 1]
  assert.equal(gnubgId(g), '4HPwATDgc/ABMA:cAmnAAAAAAAE')
  const move = await decide(g)
  assert.ok(move.steps)
  assert.equal(moved(g.board, 1, move.steps)[7], 2)
  g.dice = []
  g.board.fill(0)
  g.board[5] = 5
  g.board[20] = -5
  assert.deepEqual(await decide(g), {double:true, take:true})
  g.board[20] = -8
  assert.deepEqual(await decide(g), {double:true, take:false})
  g.cube = 2
  g.owner = 1
  assert.deepEqual(await decide(g), {double:true, take:false})
})

test('all profiles use the same opening, dice rules and match settings', () => {
  assert.equal(isOpponent({style: 'unknown', strength: 'medium'}), false)
  assert.equal(isOpponent({style: 'balanced', strength: 'constructor'}), false)
  const reference = newGame(5)
  reference.dice = [2, 6]
  for (const style of Object.keys(characters)) {
    for (const strength of Object.keys(strengths)) {
      const opponent = {style, strength}
      assert.ok(isOpponent(opponent))
      const game = newGame(5, undefined, opponent)
      const dice = [1, 1, 2, 6]
      roll(game, () => dice.shift()!)
      assert.deepEqual(game.dice, reference.dice)
      assert.equal(game.turn, -1)
      assert.deepEqual(legalTurns(game), legalTurns({...reference, turn: -1}))
      assert.deepEqual(newGame(5, game).opponent, opponent)
    }
  }
})

test('styles choose different close alternatives and respect clear engine leads', async () => {
  const game = newGame(5)
  game.turn = -1
  async function after(style: Opponent['style']) {
    const {steps} = await decide({...game, opponent: {style, strength: 'medium'}})
    assert.ok(steps)
    return moved(game.board, game.turn, steps)
  }
  game.dice = [6, 1]
  assert.equal((await after('defensive'))[18], -2)
  assert.equal((await after('aggressive'))[18], -2)
  game.board = [0,-1,-1,2,0,2,3,2,0,0,0,0,-4,4,0,0,0,-4,0,-5,0,0,0,0,2,0]
  game.dice = [2, 6]
  assert.equal((await after('balanced'))[14], -1)
  assert.equal((await after('aggressive'))[20], -1)
  assert.equal((await after('defensive'))[10], -1)
  game.board = [0,3,0,2,0,3,3,1,0,0,0,0,-2,2,0,0,-2,-3,0,-5,-3,1,0,0,0,0]
  game.dice = [3, 4]
  assert.equal((await after('aggressive'))[25], 1)
  assert.equal((await after('defensive'))[23], -2)
})

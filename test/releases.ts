import test from 'node:test'
import assert from 'node:assert/strict'
import { boardView, options, tap } from '../src/board.js'
import { analyze, gnubgId } from '../src/engine.js'
import { additions, exportArchive, replay } from '../src/archive.js'
import { startTournament, recordResult } from '../src/tournament.js'
import {
  canDouble, commit, cpu, human, legalTurns, matchLengths, newGame, offer, playForced,
  resign, resignationLimit, respond, roll
} from '../src/game.js'

test('doubles show all legal chain lengths and stop at a blocked intermediate point', () => {
  const g = newGame(5)
  g.board.fill(0)
  g.board[11] = 1
  g.stage = 'moving'
  g.dice = [2,2]
  assert.deepEqual(options(g,11).map(m => m.length),[1,2,3,4])
  assert.match(boardView(g,11).html,/data-point="3"[^>]*data-count="4"/)
  tap(g,9,0,11)
  assert.deepEqual(options(g,9).map(m => m.length),[1,2,3])
  tap(g,3,0,9)
  assert.deepEqual(g.steps.map(s => s.to),[9,7,5,3])
  g.steps = []
  g.board[5] = -2
  assert.deepEqual(options(g,11).map(m => m.length),[1,2])
  tap(g,3,0,11)
  assert.equal(g.steps.length,0)
})

test('automatic steps stop before a choice or different hits and never commit', () => {
  const g = newGame(5)
  g.stage = 'moving'
  g.dice = [6,4]
  playForced(g)
  assert.equal(g.steps.length,0)
  g.board.fill(0)
  g.board[24] = 1
  g.board[18] = -1
  playForced(g)
  assert.equal(g.steps.length,0)
  g.board[18] = 0
  playForced(g)
  assert.equal(g.steps.length,2)
  assert.equal(g.stage,'moving')
  g.steps = []
  g.board.fill(0)
  g.board[25] = 1
  g.board[10] = 1
  g.board[19] = -2
  playForced(g)
  assert.deepEqual(g.steps,[{from:25,to:21,die:4}])
})

test('all match lengths give valid GNU IDs and playable analysis, including one point', async () => {
  const games = matchLengths.map(target => {
    const g = newGame(target)
    g.stage = 'before'
    assert.equal(canDouble(g),target !== 1)
    g.score[human] = g.score[cpu] = target-1
    g.dice = [6,4]
    const id = Buffer.from(gnubgId(g).split(':')[1],'base64')
    assert.equal(id.readUInt32LE(1) >>> 13 & 32767,target)
    assert.equal(id[4] >> 4,target-1)
    assert.equal(id[6] >> 3,target-1)
    return g
  })
  const {results} = await analyze(games)
  assert.equal(results.length,games.length)
  assert.ok(results.every(r => 'moves' in r && r.moves.length > 0))
})

test('declined and accepted resignations replay with the cube and round-trip for every match length', () => {
  for (const target of matchLengths) {
    const g = newGame(target)
    const dice = [6,4]
    roll(g,()=>dice.shift()!)
    if (target > 1) {
      assert.equal(resign(g,1),false)
      assert.match(boardView(g).html,/data-roll="6,-4"/)
      assert.deepEqual(g.dice,[6,4])
      assert.equal(g.turn,human)
      assert.equal(g.stage,'moving')
    }
    assert.ok(resign(g,target === 1 ? 1 : 3))
    assert.throws(()=>resign(g,1))
    assert.equal(additions(exportArchive([g]),[]).length,1)
  }
  const g = newGame(15)
  const dice = [1,6,3,2]
  roll(g,()=>dice.shift()!)
  g.steps = legalTurns(g)[0]
  commit(g)
  offer(g)
  respond(g,true)
  assert.ok(resign(g,3))
  assert.equal(g.score[cpu],6)
  assert.doesNotThrow(()=>replay(g))
  g.score[cpu]++
  assert.throws(()=>replay(g))
})

test('resignation limits, Crawford transition and tournament elimination', () => {
  const g = newGame(11)
  g.stage = 'before'
  g.board[24] = 0
  g.board[10] = 2
  assert.equal(resignationLimit(g),2)
  assert.throws(()=>resign(g,3))
  g.board[10]--
  assert.equal(resignationLimit(g),1)
  g.score[cpu] = 9
  resign(g,1)
  const next = newGame(11,g)
  assert.equal(next.crawford,true)
  next.score[human]++
  assert.equal(newGame(11,next).crawford,false)
  const cup = startTournament('medium')
  cup.stage = 'before'
  cup.score[cpu] = 4
  assert.ok(resign(cup,1))
  recordResult(cup)
  assert.deepEqual(cup.tournament!.scores[0],[0,5])
})

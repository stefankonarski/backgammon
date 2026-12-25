import test from 'node:test'
import assert from 'node:assert/strict'
import { comparison, hitRolls } from '../src/analysis.js'
import { cpu, human, legalTurns, newGame, moved, roll } from '../src/game.js'
import { corrected, highlights, metrics, opportunities, type Entry } from '../src/training.js'

test('hit rolls count unordered pairs twice, doubles once and require legal bar entry', () => {
  const p = newGame(5)
  p.board.fill(0)
  p.board[6] = 1
  p.board[5] = -1
  assert.equal(hitRolls(p),11)
  p.board[25] = 1
  for (let i=19;i<=24;i++) p.board[i] = -2
  assert.equal(hitRolls(p),0)
  p.board[24] = 0
  assert.equal(hitRolls(p),1)
})

test('first decision counts once across corrections and repeated analyses, including responses', () => {
  const game = newGame(5)
  game.events.push({action:'offer',by:human},{action:'take',by:cpu})
  game.first = {0:'wait'}
  const result = {wait:50,take:53,pass:56}
  const entry: Entry = {game,result,decision:{position:game,index:0,by:human,played:'offer'},loss:0}
  const reply: Entry = {game,result,decision:{position:{...game,turn:cpu},index:3,by:human,played:'pass'},loss:3}
  const rows = opportunities([entry,entry,reply])
  assert.equal(rows.length,2)
  assert.equal(rows[0].loss,3)
  assert.ok(corrected(rows[0]))
  assert.equal(metrics(rows).mean,3)
  assert.equal(highlights([entry,reply]).length,2)
  assert.equal(metrics([{...entry,loss:0.499}]).errors.length,0)
  assert.equal(metrics([{...entry,loss:0.5}]).errors.length,1)
})

test('alternate move order is equivalent and forced outcomes are excluded', () => {
  const game = newGame(5)
  const dice = [6,1]
  roll(game,() => dice.shift()!)
  const paths = legalTurns(game)
  const steps = paths.find(path => path[0].from === 13 && path[1].from === 8)!
  const reverse = [...steps].reverse()
  assert.deepEqual(moved(game.board,human,steps),moved(game.board,human,reverse))
  const result = {moves:[{steps,mwc:52}]}
  const decision: Entry['decision'] = {position:game,index:1,by:human,played:reverse}
  assert.equal(comparison(decision,result).loss,0)
  assert.deepEqual(opportunities([{game,decision,result,loss:0}]),[])
})

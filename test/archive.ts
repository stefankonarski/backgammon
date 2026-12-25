import test from 'node:test'
import assert from 'node:assert/strict'
import { commit, cpu, human, legalTurns, newGame, offer, respond, roll, type Game } from '../src/game.js'
import { additions, exportArchive, player, replay, statistics, type Decision } from '../src/archive.js'
import { comparison, explanation } from '../src/analysis.js'
import { analyze } from '../src/engine.js'
import { recordResult, startTournament } from '../src/tournament.js'

function move(g: Game, ...dice: number[]) {
  roll(g, () => dice.shift()!)
  g.steps = legalTurns(g)[0]
  commit(g)
}

function fourPoints(g: Game) {
  move(g, 3,3,6,1)
  offer(g)
  respond(g,true)
  move(g,4,2)
  offer(g)
  respond(g,true)
  move(g,3,1)
  offer(g)
  respond(g,false)
  return g
}

test('replay of phase 1 games restores ties, both offers and responses, redoubles and score', () => {
  const g = fourPoints(newGame(5))
  const legacy = JSON.parse(JSON.stringify(g))
  delete legacy.opponent
  const decisions = replay(legacy)
  assert.deepEqual(decisions.map(d => Array.isArray(d.played) ? d.position.dice : d.played),
    [[6,1], 'offer','take',[4,2], 'offer','take',[3,1], 'offer','pass'])
  const last = decisions.at(-1)!
  assert.equal(last.by, human)
  assert.equal(last.position.turn, cpu)
  assert.equal(last.position.owner, cpu)
  assert.equal(last.position.cube,4)
  assert.equal(last.position.score[cpu],0)
  assert.equal(g.score[cpu],4)
  assert.deepEqual(additions(exportArchive([legacy]),[]),[JSON.parse(JSON.stringify(g))])
})

test('Crawford game, match and eliminated tournament count once across imports', () => {
  const first = fourPoints(startTournament('hard'))
  const second = newGame(5,structuredClone(first))
  let seed = 11
  const die = () => (seed = seed * 16807 % 2147483647) % 6 + 1
  for (let turn=0; !second.result && turn<500; turn++) {
    roll(second,die)
    second.steps = legalTurns(second)[0]
    commit(second)
  }
  assert.equal(second.result?.winner,cpu)
  recordResult(second)
  const decisions = replay(second)
  assert.ok(decisions.length && decisions.every(d => d.position.crawford && d.position.score[cpu] === 4 && Array.isArray(d.played)))
  assert.equal(player(first,cpu),player(second,cpu))
  const games = [first,second]
  assert.deepEqual(additions(exportArchive([...games,first]),[]),games)
  assert.deepEqual(additions(exportArchive(games),games),[])
  const stats = statistics([...games,...games])
  assert.deepEqual(stats.games,{wins:0,losses:2})
  assert.deepEqual(stats.matches,{wins:0,losses:1})
  assert.deepEqual(stats.cups,{wins:0,losses:1})
  assert.deepEqual(stats.cubes[human],{offer:1,take:1,pass:1})
  assert.deepEqual(stats.cubes[cpu],{offer:2,take:1,pass:0})
  assert.deepEqual(statistics([fourPoints(newGame(0))]).matches,{wins:0,losses:0})
})

test('reject invalid schemas, events, conflicting IDs and inconsistent final states before merging', () => {
  const original = fourPoints(newGame(5))
  const before = JSON.stringify(original)
  for (const change of [
    (g:Game) => {g.version = 2 as 1},
    (g:Game) => {g.events.splice(1,1)},
    (g:Game) => {const e=g.events[2]; if ('steps' in e) e.steps[0].to = 99},
    (g:Game) => {g.result!.points++},
    (g:Game) => {g.board[0]++},
    (g:Game) => {g.opponent.style = 'defensive'}
  ]) {
    const bad = structuredClone(original)
    change(bad)
    assert.throws(() => additions(exportArchive([fourPoints(newGame(5)),bad]),[original]))
  }
  assert.throws(() => additions('{"version":2,"games":[]}',[original]))
  assert.equal(JSON.stringify(original), before)
})

test('offer uses optimal response, take and pass reverse perspective, small gaps marked', () => {
  const d: Decision = {position:newGame(5), by:human, played:'wait', index:0}
  const result = {wait:51,take:59,pass:54}
  assert.equal(comparison(d,result).loss,3)
  assert.match(explanation(d,result),/verpasst/)
  assert.match(explanation(d,{...result,take:50},'offer'),/früh/)
  assert.equal(comparison(d,{...result,take:51.1}).close,true)
  d.by = cpu
  d.played = 'take'
  assert.equal(comparison(d,result).loss,5)
  assert.equal(comparison(d,result).best.mwc,46)
  assert.match(explanation(d,result),/Annahme/)
  assert.match(explanation(d,{...result,take:51},'pass'),/Ablehnung/)
})

test('GNU batch covers every legal outcome, including an alternative entered in an exercise', async () => {
  const g = newGame(5)
  move(g,6,1)
  move(g,2,4)
  offer(g)
  respond(g,false)
  const original = JSON.stringify(g)
  const decisions = replay(g)
  assert.equal(decisions[1].played,'wait')
  const report = await analyze(decisions.map(d => d.position))
  assert.match(report.engine,/GNU Backgammon \d/)
  assert.equal(report.cubePlies,2)
  assert.equal(report.movePlies,0)
  for (const [i,d] of decisions.entries()) {
    const result = report.results[i]
    const {loss, best} = comparison(d,result)
    assert.ok(loss >= 0 && best.mwc <= 100)
    if (!Array.isArray(d.played)) continue
    for (const path of legalTurns(d.position)) {
      const exercise = comparison(d,result,path)
      assert.ok(exercise.loss >= 0)
    }
  }
  assert.equal(comparison(decisions[0],report.results[0]).options.length,10)
  assert.equal(JSON.stringify(g),original)
})

test('GNU rounded negative zero preserves every move in a match analysis batch', async () => {
  const race = newGame(5)
  race.board.fill(0)
  Object.assign(race.board, {1:3, 2:2, 3:2, 4:4, 5:1, 22:-2, 23:-1})
  race.score = {1:3, '-1':3}
  race.cube = 2
  race.owner = cpu
  race.dice = [5,4]

  const entry = newGame(5)
  entry.board.fill(0)
  Object.assign(entry.board, {2:2, 3:2, 4:4, 5:3, 6:2, 9:1, 23:-1, 24:-3, 25:1})
  entry.score[cpu] = 1
  entry.cube = 2
  entry.owner = human
  entry.dice = [4,3]

  const {results} = await analyze([race,entry])
  assert.equal(results.length,2)
  for (const [i,result] of results.entries()) {
    assert.ok('moves' in result)
    assert.equal(result.moves.length, i === 0 ? 2 : 8)
    assert.equal(result.moves.at(-1)!.mwc, 0)
    const position = [race,entry][i]
    for (const played of legalTurns(position)) {
      const {loss} = comparison({position,played,by:human,index:0},result)
      assert.ok(Number.isFinite(loss) && loss >= 0)
    }
  }
})

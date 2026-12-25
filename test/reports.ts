import test from 'node:test'
import assert from 'node:assert/strict'
import type { Decision } from '../src/archive.js'
import { newGame, human } from '../src/game.js'
import { evaluateBatches, EngineError, failureMessage, matches, type SavedReport } from '../src/reports.js'

const config = {format:1, engine:'GNU Backgammon 1.07.001', movePlies:0, cubePlies:2}
const result = {wait:54,take:50,pass:70}

test('resume 19 decisions after a failed request at 16, invalidate stale report metadata', async () => {
  const game = newGame(5)
  const decisions: Decision[] = Array.from({length:19},(_,index) => ({
    index, position:game, by:human, played:'wait'
  }))
  const sizes: number[] = []
  let saved: SavedReport | undefined
  const run = () => evaluateBatches(game,decisions,config,saved,async (_,data) => {
    const size = (data as unknown[]).length
    sizes.push(size)
    if (sizes.length === 3) throw new EngineError(503)
    return {...config,results:Array(size).fill(result)}
  },async report => { saved = structuredClone(report) },()=>{})
  await assert.rejects(run,EngineError)
  assert.equal(saved!.results.length,16)
  const resumed = await run()
  assert.deepEqual(sizes,[8,8,3,3])
  assert.deepEqual(await run(),resumed)
  assert.equal(sizes.length,4)
  saved = undefined
  assert.deepEqual(await run(),resumed)
  for (const change of [{engine:'Other'},{movePlies:1},{cubePlies:3},{format:2}]) {
    assert.equal(matches(resumed,game,{...config,...change}),false)
  }
  game.initialScore[human]++
  assert.equal(matches(resumed,game,config),false)
  assert.equal(matches({...resumed,record:undefined} as unknown as SavedReport,game,config),false)
})

test('reject mixed engine versions, missing decisions and invalid scores before saving', async () => {
  const game = newGame(5)
  const decision: Decision = {position:game,index:0,by:human,played:'wait'}
  for (const batch of [{engine:'other'},{results:[]},{results:[{...result,wait:101}]}]) {
    await assert.rejects(evaluateBatches(game,[decision],config,undefined,
      async()=>({...config,results:[result],...batch}),async()=>assert.fail(),()=>{}),EngineError)
  }
})

test('analysis failures distinguish transport, timeout, overload, invalid records, engine and storage', () => {
  const errors = [new TypeError(), new DOMException('','AbortError'), new EngineError(503),
    new EngineError(400), new EngineError(502), new DOMException('','QuotaExceededError')]
  assert.equal(new Set(errors.map(failureMessage)).size,errors.length)
  assert.equal(failureMessage(errors[1]),failureMessage(new EngineError(504)))
  assert.equal(failureMessage(errors[3]),failureMessage(new Error('Invalid game')))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { EngineQueue, Overloaded } from '../src/queue.js'

test('bounded concurrency, two simulations, priority and fairness', async () => {
  const queue = new EngineQueue()
  const order: string[] = []
  const signal = new AbortController().signal
  let active = 0, simulations = 0
  function add(kind:'simulation'|'decision'|'analysis') {
    return queue.run(kind,signal,async () => {
      order.push(kind)
      assert.ok(++active <= 4)
      if (kind === 'simulation') assert.ok(++simulations <= 2)
      await new Promise(resolve => setImmediate(resolve))
      active--
      if (kind === 'simulation') simulations--
    })
  }
  await Promise.all([add('simulation'),add('simulation'),add('analysis'),add('analysis'),
    add('analysis'),add('simulation'),...Array.from({length:6},()=>add('decision'))])
  assert.deepEqual(order.slice(4,8),['decision','decision','decision','analysis'])
  assert.equal(simulations,0)
})

test('queue saturation, cancellation, timeout and worker failure release capacity', async () => {
  const q = new EngineQueue(5,30)
  const signal = new AbortController().signal
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const workers = Array.from({length:4},()=>q.run('analysis',signal,()=>gate))
  const controller = new AbortController()
  const cancelled = q.run('analysis',controller.signal,async()=>assert.fail())
  await assert.rejects(q.run('analysis',signal,async()=>assert.fail()),Overloaded)
  controller.abort()
  await assert.rejects(cancelled,{name:'AbortError'})
  await assert.rejects(q.run('analysis',signal,async()=>assert.fail()),Overloaded)
  release()
  await Promise.all(workers)
  await assert.rejects(q.run('decision',signal,async()=>{throw new Error('test')}))
  assert.equal(await q.run('decision',signal,async()=>42),42)
})

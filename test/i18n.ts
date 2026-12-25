import test from 'node:test'
import assert from 'node:assert/strict'

test('English renders moves and practice without translating the archive protocol', async () => {
  // Node isolates test files. Simulate an English browser before importing UI modules.
  Object.defineProperty(globalThis, 'document', {value:{}, configurable:true})
  Object.defineProperty(globalThis, 'localStorage', {value:{getItem:() => 'en'}, configurable:true})
  Object.defineProperty(globalThis, 'navigator', {value:{language:'de-DE'}, configurable:true})
  const {newGame,roll,commit,legalTurns,offer,respond} = await import('../src/game.js')
  const {boardView, history} = await import('../src/board.js')
  const {replay} = await import('../src/archive.js')
  const {explanation} = await import('../src/analysis.js')
  const game = newGame(5)
  const dice = [6,4]
  roll(game, () => dice.shift()!)
  const view = boardView(game,24)
  assert.match(view.scores,/5-point match/)
  assert.match(view.html,/Point 14, both dice/)
  game.steps = legalTurns(game)[0]
  commit(game)
  offer(game)
  respond(game,false)
  assert.equal(game.result?.reason,'Abgelehnt')
  assert.match(history(game),/Passed/)
  assert.match(explanation(replay(game).at(-1)!,{wait:50,take:40,pass:70}),/Incorrect pass/)
})

test('language uses the saved choice, then the browser, with English as fallback', async () => {
  const {languageFor} = await import('../src/i18n.js')
  assert.equal(languageFor(null, 'de-AT'), 'de')
  assert.equal(languageFor('en', 'de-DE'), 'en')
  assert.equal(languageFor('de', 'en-US'), 'de')
  assert.equal(languageFor('invalid', 'de'), 'de')
  assert.equal(languageFor(null, 'fr'), 'en')
})

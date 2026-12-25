import test from 'node:test'
import assert from 'node:assert/strict'
import { boardView, tap } from '../src/board.js'
import { newGame } from '../src/game.js'

test('the chosen color places the start, home board and trays on the same edge', () => {
  const game = newGame(5)
  const top = [13,14,15,16,17,18,-1,19,20,21,22,23,24,-2]
  const bottom = [12,11,10,9,8,7,25,6,5,4,3,2,1,0]
  for (const color of [undefined, 'white', 'black'] as const) {
    game.color = color
    const {html} = boardView(game)
    const points = Array.from(html.matchAll(/data-point="(-?\d+)"/g), match => Number(match[1]))
    assert.deepEqual(points, color === 'black' ? [...top].reverse().concat([...bottom].reverse()) : top.concat(bottom))
  }
})

test('black moves from 24 and bears off through the left tray using the original point numbers', () => {
  const game = newGame(0)
  game.color = 'black'
  game.stage = 'moving'
  game.dice = [3,1]
  tap(game, 21, 3, tap(game, 24, 3))
  assert.deepEqual(game.steps, [{from:24,to:21,die:3}])
  game.steps = []
  game.board.fill(0)
  game.board[1] = 2
  tap(game, 0, 1, tap(game, 1, 1))
  assert.deepEqual(game.steps, [{from:1,to:0,die:1}])
})

function opening() {
  const game = newGame(5)
  game.color = 'white'
  game.stage = 'moving'
  game.dice = [6,4]
  return game
}

test('6 and 4 offer 20, 18 and a distinct combined 14 from 24 in either order', () => {
  for (const die of [6,4]) {
    const game = opening()
    const selected = tap(game,24,die)
    const {html} = boardView(game,selected)
    assert.match(html, /data-point="20" class="point sand destination"/)
    assert.match(html, /data-point="18" class="point sand destination"/)
    assert.match(html, /data-point="14" class="point sand destination combined" aria-label="Feld 14, beide Würfel"/)
    assert.doesNotMatch(boardView(game,selected,[],false).html, /combined/)
    tap(game,14,die,selected)
    assert.deepEqual(game.steps, [
      {from:24,to:24-die,die},
      {from:24-die,to:14,die:10-die}
    ])
    game.steps.pop()
    assert.doesNotMatch(boardView(game,24-die).html, /combined/)
  }
})

test('intermediate hits require an explicit choice, blocked routes cannot be skipped', () => {
  const game = opening()
  for (const [a,b] of [[-1,0],[-1,-1],[-2,-2]]) {
    game.board[19] = -5-a-b
    game.board[18] = a
    game.board[20] = b
    assert.doesNotMatch(boardView(game,24).html, /combined/)
    tap(game,14,6,24)
    assert.equal(game.steps.length,0)
  }
  game.board[19] = -2
  game.board[20] = -1
  tap(game,14,6,24)
  assert.deepEqual(game.steps, [{from:24,to:20,die:4},{from:20,to:14,die:6}])
})

test('a direct bear-off stays a single step and doubles allow two consecutive steps', () => {
  const game = opening()
  game.board.fill(0)
  game.board[6] = 2
  tap(game,0,4,6)
  assert.deepEqual(game.steps,[{from:6,to:0,die:6}])
  game.steps = []
  game.dice = [2,2]
  tap(game,2,0,6)
  assert.deepEqual(game.steps,[{from:6,to:4,die:2},{from:4,to:2,die:2}])
})

import { createServer, type IncomingMessage } from 'node:http'
import { readFile } from 'node:fs/promises'
import { analyze, decide, simulateMatch } from './engine.js'
import { isOpponent, remaining, type Position } from './game.js'

const files = new Map<string, readonly string[]>([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css']],
  ['/dm-license.txt', ['public/dm-license.txt', 'text/plain']],
  ['/three-license.txt', ['public/three-license.txt', 'text/plain']],
  ...['three.core.min','three.module.min','RoundedBoxGeometry'].map(name =>
    ['/' + name + '.js', ['public/' + name + '.js', 'text/javascript']] as const),
  ...['i18n','table','scene','client','game','tournament','archive','analysis','library','review','board','training'].map(name =>
    ['/' + name + '.js', ['dist/src/' + name + '.js', 'text/javascript']] as const),
  ['/dm.woff2', ['public/dm.woff2', 'font/woff2']]
])

async function readPositions(request: IncomingMessage, batch: boolean): Promise<Position[] | undefined> {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (body.length > (batch ? 8192 : 1024)) return
  }
  const input = JSON.parse(body)
  const positions = batch ? input : [input]
  if (!Array.isArray(positions) || !positions.length || positions.length > 8) return
  if (positions.every(p => valid(p) && (!batch || p.target))) return positions
}
function valid(pos: Position) {
  if (pos.opponent !== undefined && !isOpponent(pos.opponent)) return
  const {board, turn, dice, target, score, cube, owner, crawford} = pos
  if (!Array.isArray(board) || board.length !== 26 || !board.every(Number.isInteger)
      || board[0] > 0 || board[25] < 0 || ![1, -1].includes(turn)
      || !Array.isArray(dice) || ![0, 2].includes(dice.length)
      || !dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6)
      || ![0, 5, 7].includes(target) || typeof crawford !== 'boolean'
      || !Number.isInteger(cube) || cube < 1 || !Number.isInteger(Math.log2(cube))
      || ![0, -1, 1].includes(owner) || (cube === 1) !== (owner === 0)) return
  for (const side of [1, -1] as const) {
    if (remaining(board, side) < 1 || remaining(board, side) > 15
        || !Number.isInteger(score[side]) || score[side] < 0 || (target && score[side] >= target)) return
  }
  return true
}

let active = 0
let simulations = 0
createServer(async (req, res) => {
  const file = files.get(req.url ?? '')
  res.setHeader('Cache-Control', 'no-store')
  if (file && req.method === 'GET') {
    try {
      const data = await readFile(file[0])
      res.writeHead(200, {'Content-Type': file[1]}).end(data)
    } catch { res.writeHead(500).end() }
    return
  }
  const match = req.url?.match(/^\/simulation\/(5|7)\/([1-9]\d{0,9})$/)
  const batch = req.url === '/analysis'
  if ((!match && !batch && req.url !== '/decision') || req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
    res.writeHead(404).end()
    return
  }
  const positions = match ? undefined : await readPositions(req, batch).catch(() => undefined)
  if (match ? Number(match[2]) > 2147483647 : !positions) return void res.writeHead(400).end()
  if (active >= 4 || (match && simulations >= 2)) return void res.writeHead(503).end()
  active++
  if (match) simulations++
  try {
    const answer = match ? await simulateMatch(match[1] === '5' ? 5 : 7, Number(match[2]))
      : batch ? await analyze(positions!) : await decide(positions![0])
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify(answer))
  } catch (error) {
    console.error(error)
    res.writeHead(502).end()
  } finally {
    active--
    if (match) simulations--
  }
}).listen(8080)

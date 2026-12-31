import test from 'node:test'
import assert from 'node:assert/strict'
import { commit, cpu, human, legalTurns, moved, newGame, offer, respond, roll, resign, type Game } from '../src/game.js'
import { replay, type Decision } from '../src/archive.js'
import { comparison, grade } from '../src/analysis.js'
import { frameGame, timeline } from '../src/playback.js'
import { arrows } from '../src/comparison.js'
import { outcomes, rollValues } from '../src/luck.js'
import { analyze, rollLuck } from '../src/engine.js'
import { editorGame, invalidPosition, studyGame } from '../src/editor.js'
import { changes } from '../src/study.js'

function move(g:Game, ...dice:number[]) {
  roll(g,()=>dice.shift()!)
  g.steps=legalTurns(g)[0]
  commit(g)
}

test('replay shows ties, wait, individual steps, double, take, pass and exact final state without mutation',()=>{
  const game=newGame(7)
  move(game,2,2,6,4)
  move(game,1,3)
  offer(game)
  respond(game,true)
  move(game,2,2)
  offer(game)
  respond(game,false)
  const legacy=JSON.parse(JSON.stringify(game))
  delete legacy.opponent
  const original=JSON.stringify(legacy)
  const {frames,rolls}=timeline(legacy)
  assert.equal(rolls.length,3)
  assert.equal(rolls[0].opening,true)
  assert.deepEqual(frames[1].dice,[2,2])
  assert.equal(frames[2].stage,'moving')
  assert.deepEqual(frames[3].board,moved(frames[2].board,human,rolls[0].steps!.slice(0,1)))
  assert.ok(frames.some(f=>f.label.includes('Weitergespielt')))
  assert.ok(frames.some(f=>f.stage==='offered'&&f.cube===1))
  assert.ok(frames.some(f=>f.stage==='accepted'&&f.cube===2&&f.owner===cpu))
  const last=frameGame(game,frames.at(-1)!)
  for (const key of ['board','score','result','turn','cube','stage','events'] as const) assert.deepEqual(last[key],game[key])
  assert.deepEqual(frames[0].score,game.initialScore)
  assert.equal(JSON.stringify(legacy),original)
  const g=newGame(3)
  const dice=[4,2]
  roll(g,()=>dice.shift()!)
  resign(g,3)
  assert.deepEqual(timeline(g).frames.at(-1)?.result,g.result)
  assert.equal(timeline(g).rolls.length,1)
})

test('replay handles blocked rolls, hits, re-entry and bearing off in a complete one-point game',()=>{
  const g=newGame(1)
  let seed=341
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  for(let n=0;!g.result && n<300;n++){
    roll(g,()=>Math.floor(random()*6)+1)
    const paths=legalTurns(g)
    g.steps=paths[Math.floor(paths.length*random())]
    commit(g)
  }
  const {frames,rolls}=timeline(g)
  for(const action of ['ausgesetzt','Treffer','Bar/','/Aus']) assert.ok(frames.some(f=>f.label.includes(action)),action)
  const moves=replay(g).filter(d=>d.position.dice.length)
  assert.deepEqual(rolls.filter(r=>r.steps?.length).map(r=>r.position),moves.map(d=>d.position))
  assert.deepEqual(frames.at(-1)?.board,g.board)
})

test('overlapping paths, bar hits and trays are mirrored for both orientations',()=>{
  const g=newGame(5)
  g.board.fill(0)
  g.board[25]=1
  g.board[19]=-1
  const steps=[{from:25,to:19,die:6}]
  for(const color of ['white','black'] as const){
    g.color=color
    const before=JSON.stringify(g)
    const a=arrows(g,steps,false), b=arrows(g,steps,true)
    assert.match(a,/stroke-dasharray/)
    assert.doesNotMatch(b,/stroke-dasharray/)
    assert.match(a,/✕/)
    const tray=arrows(g,[{from:1,to:0,die:1}],true)
    const x=Number(tray.match(/translate\(([\d.]+)/)![1])
    assert.equal(x<500,color==='black')
    assert.equal(JSON.stringify(g),before)
  }
})

test('loss cutoffs and tied cube decisions use rounded values from the responder’s perspective',()=>{
  assert.deepEqual([0,0.499,0.5,1.999,2,4.999,5].map(grade),
    ['Optimal','Gut','Ungenau','Ungenau','Fehler','Fehler','Schwerer Fehler'])
  const d:Decision={index:0,position:newGame(5),played:'take',by:cpu}
  const tied=comparison(d,{wait:40,take:49,pass:49})
  assert.equal(tied.loss,0)
  assert.ok(tied.close)
  assert.equal(comparison(d,{wait:40,take:49.4999,pass:49}).loss,0.5)
  assert.equal(comparison(d,{wait:40,take:51,pass:49}).best.choice,'pass')
})

test('a deeper 6–4 search changes the recommendation and preserves the quick result',async()=>{
  const position=newGame(5)
  position.dice=[6,4]
  const played=legalTurns(position).find(path=>path[0].from===24 && path[1].to===14)!
  const d:Decision={index:0,position,played,by:human}
  const quick=await analyze([position])
  const initial=JSON.stringify(quick)
  const deep=await analyze([position],undefined,2)
  assert.equal(deep.movePlies,2)
  assert.equal(comparison(d,deep.results[0]).options.length,14)
  assert.match(changes(d,quick.results[0],deep),/Neue Empfehlung/)
  assert.equal(JSON.stringify(quick),initial)
  const cube=await analyze([newGame(5)],undefined,3)
  assert.equal(cube.cubePlies,3)
  assert.ok('take' in cube.results[0])
  const controller=new AbortController()
  controller.abort()
  await assert.rejects(analyze([position],controller.signal,2),{name:'AbortError'})
})

test('luck counts doubles once, other rolls twice, and reverses the opposing opening outcomes',()=>{
  const p=newGame(5)
  p.dice=[1,1]
  const cases=outcomes(human,false)
  assert.equal(cases.length,21)
  assert.equal(cases.reduce((sum,c)=>sum+c.weight,0),36)
  const values=cases.map(({dice:[a,b]})=>a===b ? 90 : 30)
  assert.deepEqual(rollValues(p,cases,values),{actual:90,expected:40,luck:50})
  const opening=outcomes(cpu,true)
  assert.equal(opening.length,30)
  p.turn=cpu
  p.dice=[1,5]
  assert.deepEqual(rollValues(p,opening,opening.map(()=>60)),{actual:60,expected:50,luck:10})
})

test('GNU luck matches optimal play and handles a completely closed home board',async()=>{
  const p=newGame(5)
  p.dice=[6,4]
  const value=await rollLuck(p,true)
  assert.equal(value.expected,50)
  const result=(await analyze([p])).results[0]
  assert.ok('moves' in result && value.actual===result.moves[0].mwc)
  p.board.fill(0)
  p.board[25]=1
  p.board.fill(-2,19,25)
  p.dice=[2,2]
  const blocked=await rollLuck(p,false)
  assert.ok(Math.abs(blocked.luck)<0.00001)
  assert.ok(blocked.actual>=0 && blocked.actual<=100)
})

test('editor checks score, dice, cube, bar and Crawford and mirrors a copy for practice',()=>{
  const g=editorGame()
  assert.equal(invalidPosition(g),undefined)
  for(const patch of [{score:{1:5,'-1':2}},{dice:[4]},{cube:2},{owner:-1 as const},{crawford:true},
    {board:Array(26).fill(0)},{board:[1,...g.board.slice(1)]}]) assert.ok(invalidPosition({...g,...patch}))
  g.turn=cpu
  g.score[human]=4
  g.crawford=true
  g.board[1]++
  g.board[0]--
  assert.equal(invalidPosition(g),undefined)
  const prior=structuredClone(g)
  const practice=studyGame(g)
  assert.equal(practice.color,'black')
  assert.equal(practice.score[cpu],4)
  assert.equal(practice.board[25],1)
  assert.deepEqual(g,prior)
  const copy=editorGame(g)
  copy.board.fill(0)
  assert.deepEqual(g,prior)
})

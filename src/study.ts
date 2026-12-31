import { type AnalysisConfig, type Report, comparison, type Evaluation } from './analysis.js'
import { type Decision, player } from './archive.js'
import { button } from './board.js'
import { decimal, signed, notation } from './comparison.js'
import { type Game, type Position, type Side, type Choice, human, cpu, moved } from './game.js'
import { t } from './i18n.js'
import { readStudy, saveStudy } from './library.js'
import type { LuckReport } from './luck.js'
import { positionOf, type Roll } from './playback.js'
import { compatible, EngineError } from './reports.js'
import type { Entry } from './training.js'

export type Depth = 0|1|2|3

async function request<T extends AnalysisConfig>(path:string, position:Position, config:AnalysisConfig, signal:AbortSignal,
                                                valid:(data:T)=>boolean): Promise<T> {
  const pos = positionOf(position)
  const key = JSON.stringify([path,config,pos])
  const existing = await readStudy<T>(key)
  signal.throwIfAborted()
  if (existing && compatible(existing,config) && valid(existing)) return existing
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal.addEventListener('abort',cancel,{once:true})
  const timer = setTimeout(cancel,16000)
  try {
    const response = await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(path==='/analysis' ? [pos] : pos),signal:controller.signal})
    if (!response.ok) throw new EngineError(response.status)
    const data:T = await response.json()
    if (!compatible(data,config) || !valid(data)) throw new EngineError(502)
    signal.throwIfAborted()
    await saveStudy(key,data)
    return data
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
  }
}

export function study(position:Position, config:AnalysisConfig, depth:Depth, signal:AbortSignal) {
  const settings = {...config,movePlies:depth===3 ? 0 : depth,cubePlies:depth===3 ? 3 : config.cubePlies}
  return request<Report>(depth ? '/analysis/depth/'+depth : '/analysis',position,settings,signal,
    r => r.results?.length===1 && (position.dice.length ? 'moves' in r.results[0] && !!r.results[0].moves.length : 'wait' in r.results[0]))
}

export function depthControls(position: Position) {
  const depths = position.dice.length ? [1,2] : [3]
  return '<small>'+t('Suchtiefe in Halbzügen')+'</small><div class="tools depths">' + depths.map(n=>button('deep-'+n,t('Tiefenanalyse')+' · '+n)).join('') + '</div>'
}

export function changes(d: Decision, base:Evaluation, deep:Report, choice?:Choice) {
  const before = comparison(d,base,choice)
  const after = comparison(d,deep.results[0],choice)
  const key = (c:Choice) => Array.isArray(c) ? moved(d.position.board,d.position.turn,c).join() : c
  const changed = key(before.best.choice)!==key(after.best.choice)
  return `<div class="change"><strong>${changed ? t('Neue Empfehlung') : t('Empfehlung unverändert')}</strong>
    <p>${notation(before.best.choice)} → ${notation(after.best.choice)}</p>
    <small>${deep.engine} · ${t('Halbzüge')} ${d.position.dice.length ? deep.movePlies : deep.cubePlies}</small>
    <p>${t('Gewinnchance der Wahl')} · ${decimal(before.played.mwc)} % → ${decimal(after.played.mwc)} %
    (${signed(after.played.mwc-before.played.mwc)} ${t('PP')})<br>
    ${t('Verlust')} · ${decimal(before.loss)} → ${decimal(after.loss)} ${t('PP')}</p></div>`
}

export async function rollStudies(rolls:Roll[],config:AnalysisConfig,signal:AbortSignal,progress:(done:number)=>void) {
  const results = new Map<number,LuckReport>()
  for (const roll of rolls) {
    signal.throwIfAborted()
    const value = await request<LuckReport>(roll.opening ? '/analysis/opening' : '/analysis/luck',
      roll.position,{...config,cubePlies:0},signal,r=>[r.actual,r.expected].every(n=>Number.isFinite(n)&&n>=0&&n<=100) && r.luck===r.actual-r.expected)
    results.set(roll.index,value)
    progress(results.size)
  }
  return results
}

export function luckTable(game:Game, rolls:Roll[], data:Map<number,LuckReport>, decisions:Entry[]) {
  const totals = {1:{luck:0,loss:0},'-1':{luck:0,loss:0}}
  const rows:{index:number,by:Side,name:string,loss:number,roll?:LuckReport}[] = []
  const losses = new Map(decisions.map(e=>[e.decision.index,e.loss]))
  for (const {index,position,opening,steps} of rolls) {
    const by = position.turn
    const roll = data.get(index)!
    const name = (opening ? t('Eröffnungswurf')+' ' : '') + position.dice.join('–') + (!steps ? ' · '+t('Aufgabe') : !steps.length ? ' · '+t('ausgesetzt') : '')
    rows.push({index,by,name,loss:losses.get(index)??0,roll})
    totals[by].luck+=roll.luck
  }
  for (const {decision:{index,by,played},loss} of decisions) {
    totals[by].loss+=loss
    if (!Array.isArray(played)) rows.push({index,by,name:notation(played),loss})
  }
  const header = '<table class="luck"><thead><tr><th>'+t('Partie')+' '+game.number+'</th><th>'+t('Glück')+'</th><th>'+t('Verlust')+'</th></tr></thead><tbody>'
  const summary = ([human,cpu] as const).map(by=>'<tr><th>'+player(game,by)+'</th><td>'+signed(totals[by].luck)+'</td><td>'+decimal(totals[by].loss)+'</td></tr>').join('')
  const detail = rows.sort((a,b)=>a.index-b.index).map(({index,by,name,loss,roll})=>
    `<tr><td>${index+1} · ${player(game,by)}<br>${name}
    ${roll ? '<small>'+decimal(roll.expected)+' % → '+decimal(roll.actual)+' %</small>':''}</td>
    <td>${roll?signed(roll.luck):'–'}</td><td>${decimal(loss)}</td></tr>`).join('')
  return '<p>'+t('Summen in Prozentpunkten aus Sicht der handelnden Person. Glück vergleicht den optimalen Wurfwert mit dem Mittel aller 36 Würfe. Beim Start zählen die 30 Würfe ohne Gleichstand.')+
    '</p>'+header+summary+'</tbody></table><small>'+t('Erwartung → Wurfwert bei bestem Zug. Der Verlust misst die eigene Entscheidung. Die Summen sind Schätzungen und keine Gewinnwahrscheinlichkeiten.')+'</small>'+
    header+detail+'</tbody></table>'
}

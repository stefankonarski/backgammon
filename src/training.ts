import { t } from './i18n.js'
import { human, moved, relative, type Game } from './game.js'
import { thresholds, comparison, type Evaluation } from './analysis.js'
import type { Decision } from './archive.js'

export type Entry = { game: Game, decision: Decision, result: Evaluation, loss: number }
export const topics = ['Risiko', 'Stellungsspiel', 'Verdopplungen', 'Endspiel'] as const
export type Topic = typeof topics[number]
export const hints: Record<Topic,string> = {
  Risiko: t('Welche einzelnen Steine kann dein Gegner im nächsten Wurf schlagen?'),
  Stellungsspiel: t('Welche Punkte kannst du sichern oder zu einer Blockade verbinden?'),
  Verdopplungen: t('Vergleiche den Einsatz bei Ablehnung und Annahme mit dem Matchstand.'),
  Endspiel: t('Wie viele Steine kannst du ausspielen? Prüfe auch die Verteilung für den nächsten Wurf.')
}

export function topic({position:p, by}: Decision): Topic {
  if (!p.dice.length) return 'Verdopplungen'
  let last = 0, nearestOpponent = 25
  p.board.forEach((count,i) => {
    const distance = relative(i,by)
    if (count * by > 0) last = Math.max(last,distance)
    if (count * by < 0) nearestOpponent = Math.min(nearestOpponent,distance)
  })
  if (last <= 6 || last < nearestOpponent) return 'Endspiel'
  return p.board.some((count,i) => count === by && relative(i,by) > nearestOpponent) ? 'Risiko' : 'Stellungsspiel'
}

export function firstAttempt(entry: Entry): Entry {
  const {game,decision,result} = entry
  const played = game.first?.[decision.index]
  if (played === undefined) return entry
  const original = {...decision,played}
  return {...entry,decision:original,loss:comparison(original,result).loss}
}

export function opportunities(entries: Entry[]) {
  const seen = new Set<string>()
  return entries.filter(({decision,game,result}) => {
    const key = game.id + ':' + decision.index
    if (decision.by !== human || seen.has(key) || ('moves' in result && result.moves.length < 2)) return false
    seen.add(key)
    return true
  }).map(firstAttempt)
}

export function highlights(entries: Entry[]) {
  const sorted = opportunities(entries).filter(e => e.loss >= thresholds.inaccuracy).sort((a,b) => b.loss - a.loss)
  const selected = new Set<Entry>()
  const patterns = new Set<string>()
  for (const e of sorted) {
    const {played} = e.decision
    const pattern = Array.isArray(played) ? topic(e.decision) : played
    if (!patterns.has(pattern)) selected.add(e)
    patterns.add(pattern)
  }
  return [...new Set([...selected,...sorted])].slice(0,3)
}

export function metrics(entries: Entry[]) {
  const errors = entries.filter(e => e.loss >= thresholds.inaccuracy)
  const count = entries.length
  const mean = count ? entries.reduce((sum,e) => sum + e.loss,0) / count : 0
  return {count,errors,mean}
}

export function corrected(entry: Entry) {
  const {game,decision:d} = entry
  const event = game.events[d.index]
  if (game.first?.[d.index] === undefined) return false
  if (event.action !== 'move') return event.action !== d.played
  const {board, turn} = d.position
  return Array.isArray(d.played) && moved(board,turn,event.steps).join() !== moved(board,turn,d.played).join()
}

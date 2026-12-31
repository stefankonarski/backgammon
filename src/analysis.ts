import { t } from './i18n.js'
import { legalTurns, off, other, type Position, moved, type Step } from './game.js'
import type { Choice, Decision } from './archive.js'

export type Evaluation = { moves: {steps: Step[], mwc: number}[] } | { wait: number, take: number, pass: number }
export type AnalysisConfig = { format: number, engine: string, movePlies: number, cubePlies: number }
export type Report = AnalysisConfig & { results: Evaluation[] }
export type Option = { choice: Choice, mwc: number }

export const thresholds = {inaccuracy:0.5, mistake:2, blunder:5}
export function grade(loss: number) {
  if (loss >= thresholds.blunder) return t('Schwerer Fehler')
  if (loss >= thresholds.mistake) return t('Fehler')
  if (loss >= thresholds.inaccuracy) return t('Ungenau')
  return loss > 0 ? t('Gut') : t('Optimal')
}

export function comparison(d: Decision, result: Evaluation, choice = d.played) {
  const options: Option[] = []
  let played: Option | undefined
  if ('moves' in result && Array.isArray(choice)) {
    const {board, turn} = d.position
    const actual = moved(board, turn, choice).join()
    for (const {steps, mwc} of result.moves) {
      const match = moved(board, turn, steps).join() === actual
      const option = {choice: match ? choice : steps, mwc}
      if (match) played = option
      options.push(option)
    }
  } else if (!('moves' in result)) {
    // MWC is reported for the player on roll. The responder minimizes it.
    if (d.by === d.position.turn) {
      options.push({choice:'wait', mwc:result.wait}, {choice:'offer', mwc:Math.min(result.take, result.pass)})
    } else {
      options.push({choice:'take', mwc:100 - result.take}, {choice:'pass', mwc:100 - result.pass})
    }
    played = options.find(o => o.choice === choice)
  }
  if (!played) throw new Error('Bewertung fehlt')
  options.sort((a,b) => b.mwc - a.mwc)
  const best = options[0]
  const loss = Math.round((best.mwc - played.mwc) * 1000) / 1000
  const gap = options[1] ? best.mwc - options[1].mwc : Infinity
  return {played, best, options, loss, close: (loss || gap) < thresholds.inaccuracy}
}

export function explanation(d: Decision, result: Evaluation, choice = d.played) {
  const {loss, best} = comparison(d, result, choice)
  if (Array.isArray(choice) && Array.isArray(best.choice)) return loss ? moveExplanation(d.position,choice,best.choice) : t('Bestbewerteter Zug.')
  if ('moves' in result) throw new Error('Zug fehlt')
  const value = d.position.cube
  const stake = value + (value === 1 ? ' ' + t('Punkt') : ' ' + t('Punkte'))
  const response = result.take <= result.pass ? t('Annahme') : t('Ablehnung')
  if (best.choice === 'offer') return (loss ? t('Verdopplung verpasst (Missed Double).') + ' ' : '') +
    t('Selbst bei optimaler Antwort (') + response + t(') lohnt es sich, jetzt auf') + ' ' + value * 2 + ' ' + t('zu erhöhen.')
  if (best.choice === 'wait') {
    if (result.wait > result.pass) return t('Zu gut zum Verdoppeln. Bei Ablehnung bekommst du nur') + ' ' + stake + '. ' + t('Weiterspielen bietet mehr Gewinnchance.')
    return (loss ? t('Zu früh verdoppelt.') + ' ' : '') + t('Bei Annahme spielt ihr um') + ' ' + value * 2 +
      ' ' + t('und die Gegenseite erhält den Würfel. Warten ist günstiger.')
  }
  if (best.choice === 'pass') return (loss ? t('Fehlerhafte Annahme.') + ' ' : '') +
    t('Begrenze den Verlust auf') + ' ' + stake + '. ' + t('Das Risiko beim doppelten Einsatz ist zu hoch.')
  return (loss ? t('Fehlerhafte Ablehnung.') + ' ' : '') + t('Die Chance auf einen Sieg bei doppeltem Einsatz ist mehr wert, als jetzt') + ' ' + stake + ' ' + t('abzugeben.')
}

export function hitRolls(position: Position) {
  const {board,turn} = position
  if (!board.slice(1,25).includes(-turn)) return 0
  let hits = 0
  for (let a = 1; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      const paths = legalTurns({...position,dice:[a,b]})
      if (paths.some(path => path.some(step => step.to !== off(turn) && board[step.to] === -turn))) {
        hits += a === b ? 1 : 2
      }
    }
  }
  return hits
}

function features(p: Position, steps: Step[]) {
  const board = moved(p.board,p.turn,steps)
  let points = 0, run = 0, longest = 0
  for (const count of board.slice(1,25)) {
    if (count * p.turn >= 2) {
      points++
      longest = Math.max(longest,++run)
    } else run = 0
  }
  const hits = hitRolls({...p,board,turn:other(p.turn)})
  return {hits,points,longest,out:steps.filter(s => s.to === off(p.turn)).length}
}

function moveExplanation(p: Position, choice: Step[], best: Step[]) {
  const a = features(p,choice), b = features(p,best)
  const facts: string[] = []
  if (a.hits !== b.hits) facts.push(t('Gegnerische Trefferwürfe') + ' ' + a.hits + '/36 ' + t('gegenüber') + ' ' + b.hits + '/36')
  if (a.points !== b.points) facts.push(t('Gesicherte Punkte') + ' ' + a.points + ' ' + t('gegenüber') + ' ' + b.points)
  if (a.longest !== b.longest) facts.push(t('Längste Blockade') + ' ' + a.longest + ' ' + t('gegenüber') + ' ' + b.longest)
  if (a.out !== b.out) facts.push(t('Ausgespielte Steine') + ' ' + a.out + ' ' + t('gegenüber') + ' ' + b.out)
  if (!facts.length) return t('Gleiche Trefferzahl, Punktzahl, Blockadelänge und Anzahl ausgespielter Steine. Vergleiche die Verteilung für den nächsten Wurf.')
  const tip = a.hits !== b.hits ? t('Prüfe, welche Treffer du für einen Positionsvorteil zulässt.') :
    a.out !== b.out ? t('Beachte beim Ausspielen auch die Lücken im Heimfeld.') :
    t('Prüfe, welche benachbarten Punkte du sichern kannst.')
  return t('Gewählt gegenüber Empfehlung') + ' · ' + facts.join('. ') + '. ' + tip
}

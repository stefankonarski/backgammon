import { enableDrag } from './drag.js'
import { EngineError, failureMessage } from './reports.js'
import { t, english, englishHelp, initLanguage, locale } from './i18n.js'
import { storageKey as key, player, type Decision } from './archive.js'
import { storeGame } from './library.js'
import { boardView, button, dice, history, options, tap, matchTitle } from './board.js'
import { thresholds, comparison, type Report } from './analysis.js'
import { hints, highlights, topic } from './training.js'
import { analyzeGame, labels, notation, openArchive } from './review.js'
import {
  type Game, type Side, type Step, cpu, human, newGame,
  offer, respond, roll, commit, canDouble, continuations,
  isMatchLength, matchLengths, playForced, resign, resignationLimit, characters, defaultOpponent, isOpponent, strengths
} from './game.js'
import {
  bracket, entrants, nextRound, pendingMatch, recordResult, rounds, startTournament, type Tournament
} from './tournament.js'

initLanguage()

const element = (selector: string) => document.querySelector<HTMLElement>(selector)!
const dialog = document.querySelector('dialog')!
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

function storageWarning() {
  element('#warning').textContent = t('Speichern fehlgeschlagen. Lass diese Seite geöffnet, damit dein Spiel erhalten bleibt.')
}
function load(): Game {
  try {
    const saved = localStorage.getItem(key)
    if (saved) {
      const state: Game = JSON.parse(saved)
      if (!isOpponent(state.opponent)) state.opponent = { ...defaultOpponent }
      return state
    }
  } catch { storageWarning() }
  return newGame(5)
}

const designKey = 'backgammon.design'
const picker = document.querySelector<HTMLSelectElement>('.finish select')!
function chooseDesign(value: string) {
  picker.value = value
  if (!picker.value) picker.selectedIndex = 0
  document.body.dataset.design = picker.value
  document.querySelectorAll<HTMLSelectElement>('.finish select').forEach(item => item.value = picker.value)
}
try { chooseDesign(localStorage.getItem(designKey) || 'walnut') } catch { chooseDesign('walnut') }
document.addEventListener('change', event => {
  const input = event.target
  if (!(input instanceof HTMLSelectElement) || !input.closest('.finish')) return
  chooseDesign(input.value)
  try { localStorage.setItem(designKey,input.value) } catch { /* Session only */ }
})

const viewKey = 'backgammon.view'
function perspective(enabled: boolean) {
  document.body.classList.toggle('depth',enabled)
  document.querySelectorAll('.view-switch').forEach(button => button.setAttribute('aria-pressed',String(enabled)))
  if (enabled) void import('./table.js').catch(() => {
    perspective(false)
    element('#warning').textContent = t('3D-Ansicht konnte nicht geladen werden. Bitte lade die Seite neu.')
  })
}
try { perspective(localStorage.getItem(viewKey) === '3D') } catch { perspective(false) }

document.addEventListener('click', event => {
  if (!(event.target as Element).closest('.view-switch')) return
  const enabled = !document.body.classList.contains('depth')
  perspective(enabled)
  try { localStorage.setItem(viewKey,enabled ? '3D' : '2D') } catch { /* Session only */ }
},true)

let game = load()
const nameOf = (side: Side) => player(game, side)
const times = {trainer: [] as number[], moves: [] as number[], cubes: [] as number[]}

function timings() {
  function median(values: number[]) {
    if (!values.length) return t('noch keine Messung')
    const sorted = [...values].sort((a,b) => a - b)
    const mid = Math.floor(values.length / 2)
    return Math.round((sorted[mid] + sorted[Math.floor((values.length-1)/2)]) / 2) + ' ms (' + values.length + ')'
  }
  return `<h3>${t('Antwortzeiten')}</h3><p>${t('Median seit dem Laden dieser Seite, inklusive Netzwerk und ohne Animationen.')}</p>
    <p>${t('Steinzüge')} · ${median(times.moves)}<br>${t('Würfelentscheidungen')} · ${median(times.cubes)}<br>${t('Live-Trainer')} · ${median(times.trainer)}</p>`
}
let previewAt: number | undefined
let previewTimer: number | undefined
let speed = 1
let autoPlay = false
try {
  const saved = Number(localStorage.getItem('backgammon.speed'))
  if ([0.5,1,2].includes(saved)) speed = saved
  autoPlay = localStorage.getItem('backgammon.forced') === 'true'
} catch { storageWarning() }

function preferences() {
  const speeds = [[2,t('Langsam')],[1,'Normal'],[0.5,t('Schnell')]] as const
  return `<details class="preferences"><summary>${t('Einstellungen')}</summary>
    <label class="preference">${t('Tempo der Computerzüge')}
      <select name="speed">${speeds.map(([value,name]) =>
        `<option value="${value}" ${value === speed ? 'selected' : ''}>${name}</option>`).join('')}</select>
    </label>
    <label class="trainer"><input type="checkbox" name="forced" ${autoPlay ? 'checked' : ''}>${t('Eindeutige Züge automatisch ziehen')}</label>
  </details>`
}

dialog.addEventListener('change', event => {
  const input = event.target as HTMLInputElement
  if (input.name === 'target') {
    element('[data-action=match]').textContent = matchTitle(Number(input.value))
  }
  try {
    if (input.name === 'speed') {
      speed = Number(input.value)
      localStorage.setItem('backgammon.speed',String(speed))
    } else if (input.name === 'forced') {
      autoPlay = input.checked
      localStorage.setItem('backgammon.forced',String(autoPlay))
    }
  } catch { storageWarning() }
})

let selected: number | undefined
let failed = ''
let busy = false
let lastSaved = ''
let preferredDie = 0
let simulating = false
let simulationFailed = false

type Action = 'commit' | 'roll' | 'offer' | 'take' | 'pass'
type Check = {state: Game, action: Action, hint?: string, solution?: string, preview?: Step[], revealed?: boolean}
let check: Check | undefined
let reviewed: Game | undefined
let recapLabel = t('Nachbesprechung')

function prepareReview(state: Game) {
  if (state === reviewed || !state.target || !state.result) return
  reviewed = state
  recapLabel = t('Analyse läuft …')
  void analyzeGame(state,post).then(rows => {
    if (game !== state) return
    const count = highlights(rows).length
    recapLabel = count ? t('Nachbesprechung') + ' (' + count + ')' : t('Keine Fehler ≥ 0,5 PP')
    drawControls()
  }).catch(() => {
    if (game !== state) return
    recapLabel = t('Analyse wiederholen')
    drawControls()
  })
}

function save() {
  recordResult(game)
  if (game.result) game.finishedAt ??= Date.now()
  const json = JSON.stringify(game)
  try {
    localStorage.setItem(key, json)
    lastSaved = json
  } catch { storageWarning() }
  if (game.result) {
    const id = game.id
    void storeGame(game).catch(() => {
      try { localStorage.setItem(key + '.' + id, json) } catch { storageWarning() }
    })
  }
}

window.addEventListener('storage', event => {
  if (event.key === key && event.newValue && event.newValue !== lastSaved) {
    check = undefined
    stopPreview()
    game = load()
    selected = undefined
    failed = ''
    simulationFailed = false
    dialog.close()
    render()
    void automate()
  }
})

function stopPreview() {
  window.clearTimeout(previewTimer)
  previewAt = undefined
}
function preview(index: number) {
  stopPreview()
  selected = undefined
  previewAt = index
  drawBoard(game.steps.slice(0,index))
  drawControls()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && index < game.steps.length) {
    previewTimer = window.setTimeout(() => preview(index+1),750)
  }
}

function drawBoard(steps = game.steps) {
  const view = boardView(game, selected, check?.revealed ? check.preview ?? steps : steps,previewAt === undefined && !check)
  element('#board').innerHTML = view.html
  element('#scores').innerHTML = view.scores
}

function drawControls() {
  const {stage, turn, result, cube, target, score} = game
  const mine = turn === human
  const rival = nameOf(cpu)
  let title = '', detail = '', actions = '', visual = ''
  if (previewAt !== undefined) {
    const step = game.steps[previewAt-1]
    title = t('Vorschau') + ' · ' + previewAt + '/' + game.steps.length
    detail = step ? notation([step]) + ' · ' + '⚀⚁⚂⚃⚄⚅'[step.die-1] : t('Ausgangsstellung')
    visual = dice({...game,steps:game.steps.slice(0,previewAt)},0)
    if (previewAt < game.steps.length) actions = button('step',t('Weiter'))
    actions += button('stop',t('Beenden'),'primary')
  } else if (check) {
    title = t('Live-Trainer')
    detail = check.revealed ? check.solution! : check.hint || t('Prüfe Entscheidung …')
    if (check.hint) {
      actions = button('again',t('Noch einmal versuchen'),'primary')
      if (check.solution) actions += button('reveal',check.revealed ? t('Meine Wahl') : t('Zug zeigen'))
      actions += button('proceed',t('So spielen'))
    }
  } else if (result) {
    const won = target && score[turn] >= target
    title = (won ? 'Match ' : t('Partie') + ' ') + (mine ? t('gewonnen') : t('verloren'))
    detail = t(result.reason) + ' · ' + result.points + (result.points === 1 ? ' ' + t('Punkt') : ' ' + t('Punkte'))
    actions = won ? button('new', t('Neues Spiel'), 'primary') : button('next', t('Nächste Partie'), 'primary')
    if (won && game.tournament) {
      const { round } = game.tournament
      const next = rounds[round + 1]
      title = mine ? (next ? next.name + ' ' + t('erreicht') : t('Turnier gewonnen')) : t('Ausgeschieden')
      detail = rounds[round].name + ' · ' + score[human] + ' : ' + score[cpu] + ' ' + t('gegen') + ' ' + rival
      actions = button('bracket', t('Turnierbaum'), 'primary')
      if (!mine || !next) actions += button('new', t('Neues Spiel'))
    }
    if (target) actions += button('recap',recapLabel)
  } else if (failed) {
    title = rival
    detail = failed
    actions = button('retry', t('Erneut versuchen'), 'primary')
  } else if (stage === 'opening') {
    visual = dice(game, preferredDie)
    title = t('Eröffnungswurf')
    detail = (game.color === 'black' ? t('Du spielst Schwarz.') : t('Du spielst Weiß.')) + ' ' + t('Die höhere Zahl beginnt.')
    actions = button('roll', t('Würfeln'), 'primary')
  } else if (stage === 'offered') {
    title = mine ? t('Du verdoppelst') : rival + ' ' + t('verdoppelt')
    detail = mine ? rival + ' ' + t('überlegt …') : t('Bei Ablehnung verlierst du') + ' ' + cube + (cube === 1 ? ' ' + t('Punkt') + '.' : ' ' + t('Punkte') + '.')
    visual = `<div class="offer">${cube} → ${cube * 2}</div>`
    if (!mine) actions = button('take', t('Annehmen'), 'primary') + button('pass', t('Ablehnen'))
  } else if (!mine) {
    title = rival + ' ' + t('am Zug')
    detail = stage === 'accepted' ? t('Du hast angenommen.') : stage === 'moving' && !continuations(game)[0].length ? t('Kein Zug möglich.') : rival + ' ' + t('überlegt …')
    if (stage === 'moving') visual = dice(game, preferredDie)
  } else if (stage === 'moving') {
    visual = dice(game, preferredDie)
    title = t('Du bist am Zug')
    const ready = !options(game).length
    detail = ready ? game.steps.length ? t('Zug vollständig.') : t('Kein Zug möglich.') :
      selected ? t('Tippe auf ein markiertes Ziel.') : game.board[25] > 0 ? t('Setze von der Bar ein.') : t('Wähle einen Stein.')
    if (ready) actions = button('commit', game.steps.length ? t('Zug bestätigen') : t('Weiter'), 'primary')
    if (game.steps.length) actions += button('undo', '↶ ' + t('Zurücknehmen')) + button('preview',t('Vorschau'))
  } else {
    title = t('Du bist am Zug')
    detail = stage === 'accepted' ? rival + ' ' + t('hat angenommen.') : canDouble(game) ? t('Würfeln oder verdoppeln?') :
      game.crawford ? t('Crawford-Partie') : t('Zeit zu würfeln.')
    actions = button('roll', t('Würfeln'), 'primary')
    if (canDouble(game)) actions += button('offer', t('Verdoppeln auf') + ' ' + cube * 2)
  }
  const surrender = !check && !failed && previewAt === undefined && resignationLimit(game)
    ? button('resign',t('Aufgabe anbieten'),'resign') : ''
  element('#controls').innerHTML = `<div class="prompt"><h2>${title}</h2><p>${detail}</p>${surrender}</div>${visual}<div class="actions">${actions}</div>`
}

function render() {
  prepareReview(game)
  drawBoard()
  drawControls()
  updateBracket()
}

function updateBracket() {
  if (game.tournament && dialog.open && dialog.classList.contains('tree')) {
    element('article').innerHTML = tournamentView(game.tournament)
  }
  void simulateOthers()
}
function changed(allowForced = false) {
  stopPreview()
  if (autoPlay && allowForced) playForced(game)
  selected = undefined
  preferredDie = 0
  save()
  render()
  void automate()
}

function automatic() {
  if (game.result || game.stage === 'opening') return false
  return game.stage === 'offered' ? game.turn === human : game.turn === cpu
}

async function post(path: string, data?: unknown, timeoutMs = 15000) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(path, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(data), signal: controller.signal
    })
    if (!response.ok) throw new EngineError(response.status)
    return await response.json()
  } finally { clearTimeout(timeout) }
}

async function decision(state: Game) {
  const {board, turn, dice, target, score, cube, owner, crawford, opponent} = state
  const start = performance.now()
  const answer = await post('/decision', {board, turn, dice, target, score, cube, owner, crawford, opponent})
  const samples = dice.length ? times.moves : times.cubes
  samples.push(performance.now() - start)
  return answer
}

async function simulateOthers() {
  const tournament = game.tournament
  if (!tournament || simulating || simulationFailed) return
  const match = pendingMatch(tournament)
  if (!match) return
  simulating = true
  try {
    const {score} = await post('/simulation/' + match.target + '/' + match.seed)
    if (game.tournament === tournament) {
      tournament.scores[match.index] = score
      save()
    }
  } catch {
    if (game.tournament === tournament) simulationFailed = true
  } finally {
    simulating = false
    updateBracket()
  }
}

async function automate() {
  if (busy || failed || !automatic()) return
  busy = true
  const state = game
  try {
    const moving = state.stage === 'moving'
    const [answer] = await Promise.all([
      moving || canDouble(state) || state.stage === 'offered' ? decision(state) : null,
      delay((moving ? 900 : 520)*speed)
    ])
    if (game !== state) return
    if (moving) {
      // Background matches may save while a move is being animated.
      const preview: Step[] = []
      for (const step of answer.steps as Step[]) {
        if (state !== game) return
        preview.push(step)
        drawBoard(preview)
        await delay(310*speed)
      }
      if (state !== game) return
      state.steps = preview
      commit(state)
    } else if (state.stage === 'offered') respond(state, answer.take)
    else if (answer?.double) offer(state)
    else roll(state)
    save()
  } catch (error) {
    if (game === state) {
      game.steps = []
      failed = failureMessage(error)
    }
  } finally {
    busy = false
    render()
    void automate()
  }
}

function tournamentView(tournament: Tournament) {
  const tree = bracket(tournament)
  const current = tree[tournament.round][0]
  const champion = tree[2][0].winner
  const next = tree[tournament.round + 1]?.[0].pair[1]
  let summary = t('Du spielst gegen') + ' ' + nameOf(cpu) + ' · ' + characters[game.opponent.style].style
  let action = button('close', game.events.length ? t('Weiterspielen') : t('Zum') + ' ' + rounds[tournament.round].name, 'primary')
  if (champion !== undefined) {
    summary = champion === 0 ? t('Du hast das Turnier gewonnen!') : entrants[champion].name + ' ' + t('gewinnt das Turnier.')
    action = button('new', t('Neues Spiel'), 'primary')
  } else if (current.winner === 0) {
    summary = next ? t('Als Nächstes gegen') + ' ' + entrants[next].name : t('Dein nächster Gegner wird ermittelt.')
    action = next ? button('advance', t('Zum') + ' ' + rounds[tournament.round + 1].name, 'primary') : ''
  } else if (current.score) {
    summary = t('Du bist im') + ' ' + rounds[tournament.round].name + (english ? '.' : ' ausgeschieden.')
    action = ''
  }
  const columns = tree.map((pairs, round) => {
    const matches = pairs.map(({pair, index, score, winner}) => {
      const active = !score && index === current.index
      const lines = pair.map((id, i) => {
        const name = id === undefined ? t('Offen') : entrants[id].name
        const points = score?.[i] ?? (active ? game.score[i === 0 ? human : cpu] : '–')
        const state = id === undefined ? 'open' : id === winner ? 'winner' : ''
        return `<div class="${state}"><span>${name}</span><b>${points}</b></div>`
      })
      return `<div class="pair ${active ? 'playing' : ''}">${lines.join('')}</div>`
    })
    return `<section><h3>${rounds[round].name} <span>· ${rounds[round].target} ${t('Punkte')}</span></h3>
      <div class="pairs">${matches.join('')}</div></section>`
  })
  const progress = simulationFailed ? button('simulate', t('Weitere Matches erneut berechnen')) :
    pendingMatch(tournament) ? '<small>' + t('Weitere Matches laufen …') + '</small>' : ''
  return `<h2>${t('Turnierbaum')}</h2><p>${summary}</p><div class="bracket">${columns.join('')}</div>${progress}${action}`
}

function newGameForm() {
  const rivals = Object.entries(characters).map(([id, character]) =>
    `<label><input type="radio" name="style" value="${id}" ${game.opponent.style === id ? 'checked' : ''}>
      <span><strong>${character.name}</strong> · ${character.style}<small>${character.description}</small></span></label>`
  ).join('')
  const levels = Object.entries(strengths).map(([id, text]) =>
    `<label><input type="radio" name="strength" value="${id}" ${game.opponent.strength === id ? 'checked' : ''}>${text}</label>`
  ).join('')
  const running = game.tournament && !game.tournament.scores[6]
  const warning = running ? t('Der Start beendet das laufende Turnier.') :
    game.events.length && !game.result ? t('Der Start beendet die laufende Partie.') : ''
  const target = game.target || 5
  return `<h2>${t('Neues Spiel')}</h2>
    <div class="modes">
      <button data-action="single" aria-pressed="true">${t('Einzelspiel')}</button>
      <button data-action="cup" aria-pressed="false">${t('K.-o.-Turnier')}</button>
    </div>
    <fieldset class="single"><legend>${t('Gegner')}</legend>${rivals}</fieldset>
    <p class="cup">${t('Du spielst gegen sieben Computergegner. Viertel- und Halbfinale gehen bis 5 Punkte, das Finale bis 7. Tippe auf die Runde über dem Spielstand, um den Turnierbaum zu öffnen.')}</p>
    <fieldset class="colors"><legend>${t('Deine Steine')}</legend>
      <label><input type="radio" name="color" value="white" ${game.color !== 'black' ? 'checked' : ''}><span class="chip ivory"></span>${t('Weiß')}</label>
      <label><input type="radio" name="color" value="black" ${game.color === 'black' ? 'checked' : ''}><span class="chip black"></span>${t('Schwarz')}</label>
    </fieldset>
    <fieldset class="levels"><legend>${t('Spielstärke')}</legend>${levels}</fieldset>
    <label class="trainer"><input type="checkbox" name="trainer" ${game.trainer ? 'checked' : ''}> ${t('Live-Trainer für Punkte-Matches')}</label>
    <label class="single preference">${t('Matchlänge')}
      <select name="target">${matchLengths.map(n => `<option value="${n}" ${n===target ? 'selected' : ''}>${n} ${n===1 ? t('Punkt') : t('Punkte')}</option>`).join('')}</select>
    </label>
    ${preferences()}
    ${warning ? '<p>' + warning + '</p>' : ''}
    ${button('match', matchTitle(target), 'single primary')}${button('free', t('Freies Spiel'), 'single')}
    ${button('start-cup', t('Turnier auslosen'), 'cup primary')}`
}

function show(action: string) {
  dialog.classList.toggle('tree', action === 'bracket')
  dialog.classList.remove('cup-mode')
  const edge = game.color === 'black' ? t('links') : t('rechts')
  const content = {
    bracket: action === 'bracket' && game.tournament ? tournamentView(game.tournament) : '',
    new: newGameForm(),
    resign: '<h2>' + t('Aufgabe anbieten') + '</h2><p>' + t('Der Computer nimmt an, wenn du die höchste mögliche Punktzahl anbietest oder er damit das Match gewinnt.') +
      '</p><p>' + t('Verlust bei Annahme') + '</p>' +
      (['Einfach','Gammon','Backgammon'] as const).slice(0,resignationLimit(game)).map((reason,i) => {
        const points = (i+1)*game.cube
        return button('resign-' + (i+1), t(reason) + ' · ' + points + ' ' + (points===1 ? t('Punkt') : t('Punkte')))
      }).join('') + button('close',t('Abbrechen')),
    history: '<h2>' + t('Partieverlauf') + '</h2>' + button('archive', t('Archiv & Statistik')) + history(game),
    help: (english ? englishHelp(game.color === 'black',edge) : `<h2>Spielhilfe</h2>
      <p>Mit „3D“ wechselst du jederzeit zwischen Draufsicht und räumlichem Brett. Unter dem 3D-Brett wählst du das Design.</p>
      <p>Du spielst ${game.color === 'black' ? 'Schwarz' : 'Weiß'} von Feld 24 oben ${edge} bis Feld 1 unten ${edge}. Beim Eröffnungswurf gehört dir der linke Würfel in deiner Farbe. Die höhere Zahl beginnt mit beiden Würfeln. Bei Gleichstand wird neu gewürfelt.</p>
      <p>Tippe auf einen Stein und dann auf ein markiertes Ziel. Ein türkisfarbenes Plus zeigt ein Ziel für zwei Teilzüge mit demselben Stein. Es erscheint nur, wenn das Ergebnis eindeutig ist. Bei mehreren möglichen Würfeln für dasselbe Ziel kannst du vorher auf den gewünschten Würfel tippen. Bei Pasch hast du vier Teilzüge.</p>
      <p>Ein einzelner gegnerischer Stein wird geschlagen. Setze eigene geschlagene Steine zuerst von der Mitte aus ein. Sobald alle in deinem Heimfeld (1–6) sind, kannst du sie unten ${edge} ausspielen.</p>
      <p>Die Pips zählen die verbleibenden Schritte. Der Würfel in der Mitte zeigt den Punktwert. Wer eine Verdopplung annimmt, darf als Nächstes verdoppeln. Wer ablehnt, verliert den bisherigen Wert.</p>
      <p>Gammon zählt doppelt, Backgammon dreifach. Im Match ist Verdoppeln für eine Partie gesperrt, sobald erstmals jemand nur noch einen Punkt braucht (Crawford).</p>`) + preferences() + '<p>' + t('Bei Pasch zeigt die Zahl am Ziel die Anzahl der Teilzüge.') + '</p>' + timings()
  }
  element('article').innerHTML = content[action as keyof typeof content]
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function play(action: Action) {
  check = undefined
  switch (action) {
    case 'roll': roll(game); break
    case 'offer': offer(game); break
    case 'take': case 'pass': respond(game,action === 'take'); break
    case 'commit': commit(game); break
  }
  changed(action === 'roll')
}

async function coach(action: Action) {
  if (!game.trainer || !game.target || (action === 'roll' && !canDouble(game)) ||
      (action === 'commit' && !game.steps.length)) return play(action)
  const {board, turn, dice, target, score, cube, owner, crawford} = game
  const position = {board, turn, dice, target, score, cube, owner, crawford}
  const played = action === 'commit' ? game.steps : action === 'roll' ? 'wait' : action
  const decision: Decision = {position,by:human,played,index:game.events.length}
  const request: Check = {state:game,action}
  check = request
  drawControls()
  const start = performance.now()
  try {
    const report: Report = await post('/analysis',[position],5000)
    if (check !== request || game !== request.state) return
    times.trainer.push(performance.now()-start)
    const {loss,best} = comparison(decision,report.results[0])
    if (loss < thresholds.mistake) return play(action)
    game.first ??= {}
    game.first[decision.index] ??= Array.isArray(played) ? [...played] : played
    save()
    request.hint = Array.isArray(played) ? hints[topic(decision)] :
      t('Bei Ablehnung geht es um') + ' ' + cube + (cube === 1 ? ' ' + t('Punkt') : ' ' + t('Punkte')) +
      ', ' + t('bei Annahme um') + ' ' + cube*2 + '. ' + t('Wie viele Punkte fehlen beiden zum Matchgewinn?')
    const choice = best.choice
    if (Array.isArray(choice)) request.preview = choice
    request.solution = (Array.isArray(choice) ? notation(choice) : labels[choice]) +
      ' · +' + loss.toLocaleString(locale) + ' ' + t('Prozentpunkte Matchgewinnchance')
  } catch (error) {
    if (check !== request || game !== request.state) return
    request.hint = failureMessage(error)
  }
  render()
}

enableDrag(element('#board'), from => {
  selected = from
  drawBoard()
}, (from,to) => {
  if (to === undefined || selected !== from) {
    selected = undefined
    return render()
  }
  tap(game,to,preferredDie,from)
  changed(true)
})

document.addEventListener('click', event => {
  const button = (event.target as Element).closest('button')
  if (!button || button.disabled) return
  const {point, action, die} = button.dataset
  if (previewAt !== undefined) {
    if (action === 'step') return preview(previewAt+1)
    if (point !== undefined || die) return
    stopPreview()
    render()
    if (action === 'stop') return
  }
  if (action?.startsWith('resign-')) {
    const accepted = resign(game,Number(action.slice(7)))
    dialog.close()
    changed()
    if (!accepted) element('.prompt p').textContent = t('Aufgabe abgelehnt. Du bist weiter am Zug.')
    return
  }
  if (check && !dialog.open && button.closest('main') && action !== 'history' && action !== 'bracket') {
    if (!check.hint) return
    if (action === 'proceed') return play(check.action)
    if (action === 'reveal') {
      check.revealed = !check.revealed
      return render()
    }
    if (action === 'again') {
      check = undefined
      game.steps = []
      return changed()
    }
    return
  }
  if (action === 'recap') return openArchive(dialog,post,game)
  if (point !== undefined) {
    const count = game.steps.length
    selected = tap(game, Number(point), preferredDie, selected)
    return count === game.steps.length ? render() : changed(true)
  }
  if (action === 'archive') return openArchive(dialog, post)
  if (die) {
    preferredDie = Number(die)
    return render()
  }
  switch (action) {
    case 'help': case 'resign': case 'new': case 'history': case 'bracket': return show(action)
    case 'close': return dialog.close()
    case 'single': case 'cup':
      dialog.classList.toggle('cup-mode', action === 'cup')
      dialog.querySelectorAll<HTMLButtonElement>('.modes button').forEach(item =>
        item.setAttribute('aria-pressed', String(item.dataset.action === action)))
      return
    case 'simulate':
      simulationFailed = false
      return render()
    case 'advance': {
      const next = nextRound(game)
      if (!next) return
      check = undefined
      next.trainer = game.trainer
      game = next
      dialog.close()
      break
    }
    case 'start-cup': case 'match': case 'free': {
      const opponent = {
        style: dialog.querySelector<HTMLInputElement>('input[name=style]:checked')?.value,
        strength: dialog.querySelector<HTMLInputElement>('input[name=strength]:checked')?.value
      }
      const target = Number(dialog.querySelector<HTMLSelectElement>('select[name=target]')?.value)
      if (!isOpponent(opponent) || !isMatchLength(target)) return
      simulationFailed = false
      check = undefined
      game = action === 'start-cup' ? startTournament(opponent.strength) :
        newGame(action === 'match' ? target : 0, undefined, opponent)
      game.color = dialog.querySelector<HTMLInputElement>('input[name=color]:checked')?.value === 'black' ? 'black' : 'white'
      game.trainer = !!game.target && !!dialog.querySelector<HTMLInputElement>('input[name=trainer]')?.checked
      dialog.close()
      break
    }
    case 'next': game = newGame(game.target, game); break
    case 'roll': case 'offer': case 'take': case 'pass': case 'commit': return void coach(action)
    case 'preview': return preview(0)
    case 'undo': game.steps.pop(); break
    case 'retry': break
    default: return
  }
  failed = ''
  changed()
  if (action === 'start-cup') show('bracket')
})

changed()

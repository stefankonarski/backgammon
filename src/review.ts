import { t, locale } from './i18n.js'
import { cpu, human, type Game } from './game.js'
import { bracket, entrants, rounds } from './tournament.js'
import { byMatch, exportArchive, matchWinner, player, replay, statistics, type Choice, type Decision } from './archive.js'
import { allGames, cache, cached, importArchive } from './library.js'
import { enableDrag } from './drag.js'
import { boardView, button, dice, history, options, tap } from './board.js'
import { comparison, explanation, type Report, type AnalysisConfig } from './analysis.js'
import { corrected, highlights, hints, metrics, opportunities, topic, topics, type Entry } from './training.js'
import { currentConfig, evaluateBatches, failureMessage, matches, recordOf, type Post } from './reports.js'

const pending = new Map<string,{task:Promise<Entry[]>, listeners:Set<(n:number)=>void>, done:number}>()

export async function analyzeGame(game: Game, post: Post, progress = (_done: number) => {}, settings?: AnalysisConfig) {
  const config = settings ?? await currentConfig()
  const key = game.id + recordOf(game) + JSON.stringify(config)
  const running = pending.get(key)
  if (running) {
    running.listeners.add(progress)
    progress(running.done)
    return running.task
  }
  const listeners = new Set([progress])
  async function evaluate() {
    const decisions = replay(game)
    const report = await evaluateBatches(game,decisions,config,await cached(game.id),post,
      report => cache(game.id,report),done => {
        pending.get(key)!.done = done
        listeners.forEach(listener => listener(done))
      })
    return makeEntries(game,decisions,report)
  }
  const task = evaluate().finally(() => pending.delete(key))
  pending.set(key,{task,listeners,done:0})
  return task
}

function makeEntries(game: Game, decisions: Decision[], report?: Report) {
  if (!report) return []
  return decisions.map((decision,i) => {
    const result = report.results[i]
    return {game,decision,result,loss:comparison(decision,result).loss}
  })
}

function practiceKey(e: Entry) {
  return 'training.' + e.game.id + '.' + e.decision.index
}

function attempts(e: Entry): {count:number, last:number, missed:boolean} {
  try {
    return JSON.parse(localStorage.getItem(practiceKey(e)) || 'null') || {count:0,last:0,missed:false}
  } catch { return {count:0,last:0,missed:false} }
}

const target = (g: Game) => g.target ? g.target + ' ' + (g.target === 1 ? t('Punkt') : t('Punkte')) : t('Frei')
const score = (g: Game) => g.score[human] + ' : ' + g.score[cpu]
const decimal = (n: number) => n.toLocaleString(locale, {minimumFractionDigits:2, maximumFractionDigits:3})
export const labels = {wait:t('Weiterspielen'), offer:t('Verdoppeln'), take:t('Annehmen'), pass:t('Ablehnen')}

export function notation(choice: Choice) {
  if (!Array.isArray(choice)) return labels[choice]
  return choice.map(({from,to}) => (from === 0 || from === 25 ? 'Bar' : from) + '/' +
    (to === 0 || to === 25 ? t('Aus') : to)).join(' ')
}

function summary(games: Game[]) {
  const {games:results, matches, cups, cubes} = statistics(games)
  const record = (r: typeof results) => r.wins + ' / ' + r.losses
  function group(key: (g: Game) => string) {
    return [...new Set(games.map(key))].sort().map(name => {
      const stats = statistics(games.filter(g => key(g) === name))
      return `<tr><td>${name}</td><td>${record(stats.games)}</td><td>${record(stats.matches)}</td></tr>`
    }).join('')
  }
  return `<small>${t('Siege / Niederlagen')}</small><div class="totals">
    <div>${t('Partien')}<b>${record(results)}</b></div><div>Matches<b>${record(matches)}</b></div><div>${t('Turniere')}<b>${record(cups)}</b></div></div>
    <details><summary>${t('Statistik nach Gegner und Länge')}</summary>
      <table><thead><tr><th>${t('Gegner')}</th><th>${t('Partien')}</th><th>Matches</th></tr></thead>
      <tbody>${group(g => player(g,cpu))}</tbody><tbody><tr><th>${t('Matchlänge')}</th><th>${t('Partien')}</th><th>Matches</th></tr>${group(target)}</tbody></table>
      <table><tr><th>${t('Verdopplungen')}</th><th>${t('Du')}</th><th>${t('Gegner')}</th></tr>
      <tr><td>${t('Angeboten')}</td><td>${cubes[1].offer}</td><td>${cubes[-1].offer}</td></tr>
      <tr><td>${t('Angenommen')}</td><td>${cubes[1].take}</td><td>${cubes[-1].take}</td></tr>
      <tr><td>${t('Abgelehnt')}</td><td>${cubes[1].pass}</td><td>${cubes[-1].pass}</td></tr></table>
    </details>`
}

function download(games: Game[]) {
  const url = URL.createObjectURL(new Blob([exportArchive(games)], {type:'application/json'}))
  const link = document.createElement('a')
  link.download = 'backgammon-' + new Date().toISOString().slice(0,10) + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export function openArchive(dialog: HTMLDialogElement, post: Post, finished?: Game) {
  const article = dialog.querySelector('article')!
  let games: Game[] = [], groups: Game[][] = [], group: Game[] = []
  let entries: Entry[] = [], current: Entry, practice: Game
  let selected: number | undefined, preferred = 0, mine = true
  let parameters = ''
  let mode: 'match' | 'profile' | 'recap' = finished ? 'recap' : 'match'
  let analyzed = 0
  let generation = 0
  dialog.classList.add('review')
  if (!dialog.open) dialog.showModal()
  dialog.addEventListener('close', () => {
    generation++
    article.onclick = null
    dialog.classList.remove('review')
  }, {once:true})

  function render(title: string, html: string, keepScroll = false) {
    const toggle = html.includes('class="board"') ?
      '<button class="view-switch" aria-label="' + t('3D-Ansicht') + '" aria-pressed="' + document.body.classList.contains('depth') + '">3D</button>' : ''
    article.innerHTML = '<h2>' + toggle + title + '</h2>' + html
    const board = article.querySelector('.board')
    if (board) {
      const picker = document.querySelector('.table-area .finish')!.cloneNode(true) as HTMLLabelElement
      picker.querySelector('select')!.value = document.body.dataset.design!
      const tilt = document.createElement('div')
      tilt.className = 'tilt'
      board.replaceWith(tilt,picker)
      tilt.append(board)
    }
    if (!keepScroll) dialog.scrollTop = 0
  }

  async function home(message = '') {
    const id = ++generation
    render(t('Archiv'), '<p>' + t('Lade Partien …') + '</p>')
    try {
      games = await allGames()
      if (id !== generation) return
      groups = [...byMatch(games).values()].sort((a,b) => (b.at(-1)!.finishedAt ?? 0) - (a.at(-1)!.finishedAt ?? 0))
      const list = groups.map((group,i) => {
        const g = group.at(-1)!
        const date = g.finishedAt ? new Date(g.finishedAt).toLocaleDateString(locale) : t('Ohne Datum')
        const cup = g.tournament ? rounds[g.tournament.round].name + ' · ' : ''
        const status = matchWinner(g) ? (matchWinner(g) === human ? t('Gewonnen') : t('Verloren')) : group.length + (group.length === 1 ? ' ' + t('Partie') : ' ' + t('Partien'))
        return button('group-' + i, `<span>${player(g,cpu)} · ${target(g)}<small>${cup}${date}</small></span><span>${score(g)}<small>${status}</small></span>`, 'item')
      }).join('')
      render(t('Archiv & Statistik'), summary(games) + button('profile',t('Mein Spielstil & Fortschritt'),'primary') +
        '<div class="tools">' + button('export',t('Exportieren')) + button('import',t('Importieren')) + '</div>' +
        '<input type="file" accept=".json,application/json" hidden><p role="status">' + message + '</p>' +
        (list || '<p>' + t('Hier erscheinen deine abgeschlossenen Partien.') + '</p>'))
      const input = article.querySelector('input')!
      input.onchange = async () => {
        const file = input.files?.[0]
        if (!file) return
        try {
          const count = await importArchive(await file.text())
          if (id === generation) await home(count + (count === 1 ? ' ' + t('neue Partie.') : ' ' + t('neue Partien.')))
        } catch {
          if (id === generation) await home(t('Import fehlgeschlagen. Das Archiv blieb unverändert. Prüfe Datei und Speicherplatz.'))
        }
      }
    } catch {
      if (id === generation) render(t('Archiv'), '<p>' + t('Archiv konnte nicht geladen werden. Prüfe den Browserspeicher.') + '</p>')
    }
  }

  function detail() {
    generation++
    const last = group.at(-1)!
    const winner = matchWinner(last)
    const tournament = last.tournament
    const champion = tournament && bracket(tournament)[2][0].winner
    const championName = champion === undefined ? '' : ' · ' + t('Turniersieger') + ' ' + entrants[champion].name
    const status = tournament && winner ? (winner === cpu ? ' · ' + t('Ausgeschieden') : tournament.round === 2 ? ' · ' + t('Turniersieg') : ' · ' + t('Weitergekommen')) : ''
    const list = group.map((g,i) => {
      const r = g.result!
      return button('game-' + i, `<span>${t('Partie')} ${g.number} · ${player(g,r.winner)}<small>${t(r.reason)} · ${r.points} ${t('P.')}</small></span>${score(g)} ›`, 'item')
    }).join('')
    render(player(last,cpu) + ' · ' + target(last), button('home','‹ ' + t('Archiv')) +
      `<p>${tournament ? rounds[tournament.round].name : t('Spielstand')} · ${score(last)}${status}${championName}</p>` +
      (last.target ? button('analyze', winner ? t('Match analysieren') : t('Partien analysieren'),'primary') + button('practice',t('Fehler üben')) : '') + list)
  }

  async function analyze(train = false) {
    const id = ++generation
    entries = []
    let number = 0, completed = 0, total = 0
    const progress = (done: number,total: number) => render(t('Matchanalyse'),
      `<p role="status">${done} ${t('von')} ${total} ${t('Entscheidungen')}</p><progress value="${done}" max="${total}"></progress>` + button('detail',t('Zurück')))
    try {
      for (const game of group) {
        number = game.number
        total += replay(game).length
      }
      progress(0,total)
      const config = await currentConfig()
      if (id !== generation) return
      for (const game of group) {
        number = game.number
        const rows = await analyzeGame(game,post,done => {
          completed = entries.length + done
          if (id === generation) progress(completed,total)
        },config)
        if (id !== generation) return
        entries.push(...rows)
      }
      if (mode === 'recap') {
        entries = highlights(entries)
        return recap()
      }
      parameters = config.engine + ' · ' + t('Suchtiefe in Halbzügen') + ' · ' +
        t('Züge') + ' ' + config.movePlies + ' · ' + t('Würfel') + ' ' + config.cubePlies
      entries.sort((a,b) => b.loss - a.loss)
      mine = true
      if (train) {
        const mistakes = entries.filter(e => e.decision.by === human && e.loss >= 0.5)
        if (!mistakes.length) return render(t('Übung'), '<p>' + t('Keine eigenen Fehler gefunden.') + '</p>' + button('detail','‹ ' + t('Partien')))
        const pick = mistakes[Math.floor(Math.random()*mistakes.length)]
        return start(entries.indexOf(pick),true)
      }
      ranking()
    } catch (error) {
      if (id === generation) render(t('Matchanalyse'),
        `<p>${t('Partie')} ${number} · ${completed}/${total} ${t('Entscheidungen')}</p><p role="alert">${failureMessage(error)}</p>` +
        button(train ? 'practice' : 'analyze',completed ? t('Fortsetzen') : t('Erneut versuchen')) +
        button('export',t('Exportieren')) + button('detail',t('Zurück')))
    }
  }

  function lesson(e: Entry) {
    const d = e.decision
    const i = entries.indexOf(e)
    const title = t(topic(d)) + (d.position.dice.length ? ' · ' + d.position.dice.join('–') : '')
    const date = e.game.finishedAt ? new Date(e.game.finishedAt).toLocaleDateString(locale) + ' · ' : ''
    return '<div class="tools">' + button('try-' + i,
      '<span>' + title + '<small>' + date + t('Nr.') + ' ' + (d.index+1) + ' · ' + decimal(e.loss) + ' ' + t('PP') + '</small></span>' + t('Üben'),'item') +
      button('view-' + i,t('Vergleich'),'train') + '</div>'
  }

  function recap() {
    render(t('Nachbesprechung'), '<p>' + t('Deine ersten Entscheidungen · Verlust an Matchgewinnchance in Prozentpunkten (PP)') + '</p>' +
      (entries.map(lesson).join('') || '<p>' + t('Keine eigene Fehlentscheidung ab 0,5 PP.') + '</p>') + button('detail',t('Zur Partie')))
  }

  async function profile() {
    const id = ++generation
    mode = 'profile'
    render(t('Spielstil & Fortschritt'),'<p>' + t('Lade Analysen …') + '</p>')
    const rows: Entry[] = []
    analyzed = 0
    try {
      const config = await currentConfig()
      for (const g of games.filter(g => g.target).sort((a,b) => (a.finishedAt || 0) - (b.finishedAt || 0))) {
        const report = await cached(g.id)
        if (id !== generation) return
        if (!report || !matches(report,g,config)) continue
        const decisions = replay(g)
        if (decisions.length !== report.results.length) continue
        rows.push(...makeEntries(g,decisions,report))
        analyzed++
      }
      entries = opportunities(rows)
      showProfile()
    } catch (error) {
      if (id === generation) render(t('Profil nicht verfügbar'),
        '<p role="alert">' + failureMessage(error) + '</p>' + button('profile',t('Erneut versuchen')) + button('home','‹ ' + t('Archiv')))
    }
  }

  function showProfile() {
    const sections = topics.map((name,i) => {
      const rows = entries.filter(e => topic(e.decision) === name)
      const {count,errors,mean} = metrics(rows)
      if (!count) return ''
      const dated = rows.filter(e => e.game.finishedAt)
      const size = Math.min(20,Math.floor(dated.length/2))
      const trend = size >= 5 ? '<small>' + t('Je') + ' ' + size + ' ' + t('Entscheidungen · zuvor') + ' ' +
        decimal(metrics(dated.slice(-2*size,-size)).mean) + ' ' + t('PP') + ' · ' + t('zuletzt') + ' ' + decimal(metrics(dated.slice(-size)).mean) + ' ' + t('PP') + '</small>' : ''
      errors.sort((a,b) => b.loss - a.loss)
      return '<h3>' + t(name) + '</h3><p>' + errors.length + ' ' + t('von') + ' ' + count + ' ' + t('Fehler') + ' (' +
        Math.round(100*errors.length/count) + ' %) · Ø ' + decimal(mean) + ' ' + t('PP') + '</p>' + trend +
        (errors.length >= 3 ? '<p>' + hints[name] + '</p>' : '') +
        (errors.length ? button('focus-' + i,t(name) + ' ' + t('üben')) : '') +
        '<details><summary>' + t('Beispiele') + '</summary>' + (errors.length ? errors : rows).slice(0,5).map(lesson).join('') + '</details>'
    })
    const tries = entries.reduce((sum,e) => sum + attempts(e).count,0)
    render(t('Spielstil & Fortschritt'),button('home','‹ ' + t('Archiv')) +
      '<p>' + analyzed + ' ' + t('von') + ' ' + games.filter(g => g.target).length + ' ' + t('Punkte-Partien analysiert') + ' · ' +
      entries.length + ' ' + t('eigene Entscheidungen') + '</p><p>' + entries.filter(corrected).length + ' ' + t('nach Hinweis geändert') + ' · ' + tries + ' ' + t('Übungsversuche') + '</p>' +
      '<small>' + t('Erste Wahl ohne erzwungene Züge. Fehler ab 0,5 Prozentpunkten (PP) Verlust an Matchgewinnchance. Risiko umfasst Kontaktstellungen mit einem eigenen offenen Stein in gegnerischer Zugrichtung.') + '</small>' +
      (sections.join('') || '<p>' + t('Wähle im Archiv ein Punkte-Match und starte die Analyse.') + '</p>'))
  }

  function focus(index: number) {
    const now = Date.now()
    const due = entries.filter(e => topic(e.decision) === topics[index] && e.loss >= 0.5).map(e => {
      const {last,missed} = attempts(e)
      return {e,time:last ? last + (missed ? 1 : 7)*86400000 : now}
    })
    due.sort((a,b) => a.time - b.time || b.e.loss - a.e.loss)
    start(entries.indexOf(due[0].e),true)
  }

  function ranking() {
    if (mode === 'profile') return showProfile()
    if (mode === 'recap') return recap()
    const list = entries.map((entry,i) => {
      const {game,decision:d,loss} = entry
      if (mine && d.by !== human) return ''
      const kind = Array.isArray(d.played) ? t('Wurf') + ' ' + d.position.dice.join(' · ') : d.by === d.position.turn ? t('Verdoppeln?') : t('Annehmen?')
      const review = button('view-' + i, `<span>${kind}<small>${player(game,d.by)} · ${t('Partie')} ${game.number} · ${t('Nr.')} ${d.index+1}</small></span>${decimal(loss)} ${t('PP')}`, 'item')
      return '<div class="tools">' + review + (d.by === human ? button('try-' + i,t('Üben'),'train') : '') + '</div>'
    }).filter(Boolean)
    render(t('Matchanalyse'), button('detail','‹ ' + t('Partien')) +
      '<p>' + t('Geschätzter Verlust an Matchgewinnchance in Prozentpunkten (PP).') + '</p><small>' + parameters + '</small>' +
      button('filter',mine ? t('Beide Seiten zeigen') : t('Nur meine Entscheidungen')) +
      '<h3>' + t('Größte Verluste') + '</h3>' + (list.slice(0,3).join('') || '<p>' + t('Keine Entscheidungen.') + '</p>') +
      (list.length > 3 ? '<details><summary>' + t('Weitere Entscheidungen') + ' (' + (list.length-3) + ')</summary>' + list.slice(3).join('') + '</details>' : ''))
  }

  function start(index: number, train: boolean) {
    current = entries[index]
    const {game,decision:d} = current
    practice = {...game, ...d.position, steps:[], result:undefined, events:game.events.slice(0,d.index),
      stage:d.position.dice.length ? 'moving' : d.by === d.position.turn ? 'before' : 'offered'}
    selected = undefined
    preferred = 0
    if (train) exercise()
    else compare()
  }

  function context(interactive: boolean) {
    const d = current.decision
    const owner = practice.owner ? player(practice,practice.owner) : 'neutral'
    return `<p>${t('Partie')} ${practice.number} · ${t('Du')} ${score(practice)} ${player(practice,cpu)} · ${target(practice)}<br>
      ${practice.crawford ? 'Crawford' : t('Würfel') + ' ' + practice.cube + ' (' + owner + ')'} · ${player(practice,d.by)}${practice.dice.length ? ' · ' + t('Wurf') + ' ' + practice.dice.join(' ' + t('und') + ' ') : practice.stage === 'offered' ? ' · ' + t('Angebot auf') + ' ' + practice.cube * 2 : ' · ' + t('vor dem Wurf')}</p>
      <div class="board">${boardView(practice,selected,practice.steps,interactive).html}</div>`
  }

  function exercise(keep = false) {
    let actions = ''
    if (practice.stage === 'moving') {
      actions = dice(practice,preferred)
      if (!options(practice).length) actions += button('submit',t('Zug prüfen'),'primary')
      if (practice.steps.length) actions += button('undo',t('Zurücknehmen'))
      else actions += '<p>' + t('Wähle einen Stein und sein Ziel.') + '</p>'
    } else {
      const choices = practice.stage === 'offered' ? ['take','pass'] as const : ['offer','wait'] as const
      actions = choices.map(c => button(c,labels[c])).join('')
    }
    render(t('Übung'), context(true) + actions + button('reveal',t('Lösung zeigen')) + button('ranking','‹ ' + t('Zurück')),keep)
    const board = article.querySelector<HTMLElement>('.board')!
    enableDrag(board, from => {
      selected = from
      board.innerHTML = boardView(practice,from).html
    }, (from,to) => {
      if (!board.isConnected || !dialog.open) return
      selected = to === undefined ? undefined : tap(practice,to,preferred,from)
      if (practice.steps.length) preferred = 0
      exercise(true)
    })
  }

  function compare(choice?: Choice) {
    const {decision:d,result} = current
    const {best,played,options,loss,close} = comparison(d,result,choice)
    if (choice) {
      const record = {count:attempts(current).count+1,last:Date.now(),missed:loss >= 0.5}
      try { localStorage.setItem(practiceKey(current),JSON.stringify(record)) } catch { /* Practice still works without storage. */ }
    }
    const order = [played, ...options.filter(o => o !== played).slice(0,3)]
    practice.steps = []
    selected = undefined
    const lines = order.map((o,i) => {
      const original = mode !== 'match' && corrected(current) ? t('Erste Wahl') : t('Gespielt')
      const tag = i === 0 ? (choice ? t('Deine Lösung') : original) : 'Alternative'
      const line = `<span>${notation(o.choice)}<small>${tag}${o.mwc === best.mwc ? ' · ' + t('Beste Wahl') : ''}</small></span><b>${decimal(o.mwc)} %</b>`
      return Array.isArray(o.choice) ? button('preview-' + i,line,'item') : '<div class="item">' + line + '</div>'
    }).join('')
    const previous = choice ? button('reveal',mode === 'match' ? t('Gespielten Zug vergleichen') : t('Erste Wahl vergleichen')) : ''
    render(choice ? t('Deine Lösung') : t('Brettvergleich'), context(false) +
      (practice.dice.length ? button('preview-start',t('Ausgangsstellung')) : '') +
      `<p><b>${decimal(loss)} ${t('PP')} ${t('Verlust')}${close ? ' · ' + t('Knappe Bewertung') : ''}</b><br>${explanation(d,result,choice)}</p>` +
      '<small>' + t('Geschätzte Matchgewinnchance') + ' · ' + player(practice,d.by) + '</small>' + lines + previous +
      (d.by === human ? button('try-' + entries.indexOf(current),t('Erneut üben')) : '') + button('ranking','‹ ' + t('Zurück')))
    for (const item of article.querySelectorAll<HTMLButtonElement>('[data-action^="preview-"]')) {
      item.onclick = () => {
        const move = order[Number(item.dataset.action!.split('-')[1])]?.choice
        const board = article.querySelector('.board')!
        board.innerHTML = boardView(practice,undefined,Array.isArray(move) ? move : [],false).html
        board.scrollIntoView({block:'nearest'})
        article.querySelectorAll('[data-action^="preview-"]').forEach(el => el.setAttribute('aria-pressed',String(item === el)))
      }
    }
  }

  article.onclick = event => {
    event.stopPropagation()
    const control = (event.target as Element).closest('button')
    if (!control || control.disabled) return
    const {point, die, action} = control.dataset
    if (point !== undefined) {
      selected = tap(practice,Number(point),preferred,selected)
      if (practice.steps.length) preferred = 0
      return exercise(true)
    }
    if (die) {
      preferred = Number(die)
      return exercise(true)
    }
    if (!action) return
    const [name,index] = action.split('-')
    switch (name) {
      case 'profile': return void profile()
      case 'focus': return focus(+index)
      case 'reveal': return compare()
      case 'home': mode = 'match'; return void home()
      case 'import': return article.querySelector('input')!.click()
      case 'export': return download(games.length ? games : group)
      case 'group': group = groups[+index]; return detail()
      case 'detail': mode = 'match'; return detail()
      case 'game': {
        const g = group[+index]
        return render(t('Partie') + ' ' + g.number, button('detail','‹ ' + t('Partien')) + '<div class="board">' +
          boardView(g).html + '</div><p>' + t('Du') + ' ' + score(g) + ' ' + player(g,cpu) + '</p>' + history(g))
      }
      case 'practice': case 'analyze': return void analyze(name === 'practice')
      case 'filter': mine = !mine; return ranking()
      case 'ranking': return ranking()
      case 'view': case 'try': return start(+index,name === 'try')
      case 'undo': practice.steps.pop(); selected = undefined; return exercise(true)
      case 'submit': return compare(practice.steps)
      case 'take': case 'pass': case 'offer': case 'wait': return compare(name)
    }
  }
  if (finished) {
    group = [finished]
    void analyze()
  } else void home()
}

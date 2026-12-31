import { comparison, type AnalysisConfig, type Report } from './analysis.js'
import type { Decision } from './archive.js'
import type { Game } from './game.js'
import { t } from './i18n.js'

export type SavedReport = Report & { record: string }
export type Post = (path: string, data: unknown) => Promise<Report>

export class EngineError extends Error {
  constructor(readonly status: number) { super('Engine ' + status) }
}

export function failureMessage(error: unknown) {
  if (error instanceof EngineError) {
    switch (error.status) {
      case 400: return t('Ungültige Stellung. Prüfe das Partieprotokoll.')
      case 503: return t('Server ausgelastet. Bitte kurz warten.')
      case 504: return t('Zeitlimit überschritten. Bitte erneut versuchen.')
      default: return t('Die Engine konnte die Stellung nicht auswerten.')
    }
  }
  if (error instanceof DOMException) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return t('Zeitlimit überschritten. Bitte erneut versuchen.')
    return t('Speichern fehlgeschlagen. Sichere dein Archiv und prüfe den Browserspeicher.')
  }
  if (error instanceof TypeError) return t('Verbindung unterbrochen')
  return t('Ungültige Stellung. Prüfe das Partieprotokoll.')
}

export async function currentConfig(): Promise<AnalysisConfig> {
  const response = await fetch('/analysis/config',{signal:AbortSignal.timeout(5000)})
  if (!response.ok) throw new EngineError(response.status)
  return response.json()
}

// Include every input affecting the replay. A tournament can change after the game ends.
export function recordOf(game: Game) {
  return JSON.stringify([game.version,game.target,game.initialScore,game.crawford,game.events])
}

export function compatible(a: AnalysisConfig,b: AnalysisConfig) {
  return a.engine === b.engine && a.format === b.format &&
    a.movePlies === b.movePlies && a.cubePlies === b.cubePlies
}

export function matches(report: SavedReport, game: Game, config: AnalysisConfig) {
  return compatible(report,config) && report.record === recordOf(game)
}

export async function evaluateBatches(
  game: Game, decisions: Decision[], config: AnalysisConfig, saved: SavedReport | undefined,
  post: Post, persist: (report: SavedReport) => Promise<void>, progress: (done: number) => void
) {
  const report: SavedReport = {...config,record:recordOf(game),results:[]}
  if (saved && matches(saved,game,config) && saved.results.length <= decisions.length) {
    report.results = [...saved.results]
  }
  progress(report.results.length)
  while (report.results.length < decisions.length) {
    const start = report.results.length
    const next = decisions.slice(start,start+8)
    const batch = await post('/analysis',next.map(d => d.position))
    if (!compatible(config,batch) || batch.results?.length !== next.length) throw new EngineError(502)
    for (const [i,d] of next.entries()) {
      try {
        const {options} = comparison(d,batch.results[i])
        if (options.some(o => !Number.isFinite(o.mwc) || o.mwc < 0 || o.mwc > 100)) throw new Error()
      } catch { throw new EngineError(502) }
    }
    report.results.push(...batch.results)
    await persist(report)
    progress(report.results.length)
  }
  return report
}

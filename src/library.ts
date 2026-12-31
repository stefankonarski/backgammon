import { defaultOpponent, type Game } from './game.js'
import { additions, storageKey } from './archive.js'
import type { SavedReport } from './reports.js'

let connection: Promise<IDBDatabase> | undefined
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('backgammon', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('games', {keyPath:'id'})
      request.result.createObjectStore('reports')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transaction<T>(name: string, mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, mode)
    tx.onabort = () => reject(tx.error)
    try {
      const result = work(tx.objectStore(name))
      tx.oncomplete = () => resolve(result())
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

export async function storeGame(game: Game) {
  const snapshot = structuredClone(game)
  return transaction('games','readwrite', store => {
    store.put(snapshot)
    return () => undefined
  })
}

export async function allGames() {
  const games = await transaction('games','readonly', store => {
    const request = store.getAll()
    return () => request.result as Game[]
  })
  // Read old v1 entries in place. Never overwrite the active game on import.
  const ids = new Set(games.map(game => game.id))
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!
    if (!key.startsWith(storageKey + '.')) continue
    const saved: Game = JSON.parse(localStorage.getItem(key)!)
    if (!saved.result || ids.has(saved.id)) continue
    saved.opponent ??= {...defaultOpponent}
    games.push(saved)
    ids.add(saved.id)
  }
  return games
}

export async function importArchive(json: string) {
  const fresh = additions(json, await allGames())
  const active = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Game | null
  if (active && !active.result && fresh.some(g => g.id === active.id || (g.match === active.match && g.number >= active.number))) throw new Error('Partie läuft bereits')
  return transaction('games','readwrite', store => {
    for (const game of fresh) store.add(game)
    return () => fresh.length
  })
}

export function cached(id: string) {
  return transaction('reports','readonly', store => {
    const request = store.get(id)
    return () => request.result as SavedReport | undefined
  })
}
export function cache(id: string, report: SavedReport) {
  return transaction('reports','readwrite', store => {
    store.put(report, id)
    return () => undefined
  })
}

// Separate namespace from archived game IDs. No schema migration is required.
export function readStudy<T>(key: string) {
  return transaction('reports','readonly',store => {
    const request = store.get('study.' + key)
    return () => request.result as T | undefined
  })
}

export function saveStudy<T>(key: string, value: T) {
  return transaction('reports','readwrite',store => {
    store.put(value,'study.' + key)
    return () => undefined
  })
}

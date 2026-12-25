type Kind = 'decision' | 'analysis' | 'simulation'
type Job = { kind: Kind, start: () => void }

export class Overloaded extends Error {}

export class EngineQueue {
  private active = 0
  private simulations = 0
  private priorityStarts = 0
  private waiting: Job[] = []

  constructor(private readonly capacity = 24, private readonly waitMs = 2500) {}

  run<T>(kind: Kind, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    return new Promise((resolve,reject) => {
      signal.throwIfAborted()
      // Keep space for interactive requests even during a burst of simulations.
      if (this.waiting.length >= this.capacity - (kind === 'decision' ? 0 : 4)) {
        throw new Overloaded()
      }
      const remove = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort',cancel)
        this.waiting.splice(this.waiting.indexOf(job),1)
      }
      const cancel = () => {
        remove()
        reject(signal.aborted ? signal.reason : new Overloaded())
      }
      const timer = setTimeout(cancel,this.waitMs)
      const job = {kind,start: () => {
        remove()
        this.active++
        if (kind === 'simulation') this.simulations++
        Promise.resolve().then(work).then(resolve,reject).finally(() => {
          this.active--
          if (kind === 'simulation') this.simulations--
          this.drain()
        })
      }}
      signal.addEventListener('abort',cancel,{once:true})
      this.waiting.push(job)
      this.drain()
    })
  }

  private drain() {
    while (this.active < 4) {
      const interactive = this.waiting.find(j => j.kind === 'decision')
      const background = this.waiting.find(j => j.kind === 'analysis' ||
        (j.kind === 'simulation' && this.simulations < 2))
      const next = interactive && (!background || this.priorityStarts < 3) ? interactive : background
      if (!next) return
      this.priorityStarts = next === interactive && background ? this.priorityStarts + 1 : 0
      next.start()
    }
  }
}

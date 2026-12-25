// Wait for intentional movement so taps and keyboard activation use normal clicks.
export function enableDrag(board: HTMLElement, highlight: (from: number) => void,
                           finish: (from: number, to?: number) => void) {
  board.addEventListener('pointerdown', event => {
    const source = (event.target as Element).closest<HTMLElement>('[data-source]')
    if (!source || !event.isPrimary || event.button !== 0) return
    const chip = source.querySelector<HTMLElement>('.chip:last-child')
    if (!chip) return
    const from = Number(source.dataset.point)
    const listeners = new AbortController()
    const {signal} = listeners
    let ghost: HTMLElement | undefined
    const end = (up?: PointerEvent) => {
      if (up && up.pointerId !== event.pointerId) return
      listeners.abort()
      if (!ghost) return
      ghost.remove()
      const target = up && document.elementFromPoint(up.clientX,up.clientY)?.closest<HTMLElement>('.destination')
      finish(from,target && board.contains(target) ? Number(target.dataset.point) : undefined)
    }
    const cancel = () => end()
    window.addEventListener('pointermove', move => {
      if (move.pointerId !== event.pointerId) return
      if (!ghost) {
        if (Math.hypot(move.clientX-event.clientX,move.clientY-event.clientY) < 7) return
        if (!source.isConnected) return cancel()
        // Capture on the board, which survives the redraw. The ensuing click
        // belongs to the board itself, never a second point button.
        board.setPointerCapture(event.pointerId)
        const size = chip.getBoundingClientRect().width
        ghost = chip.cloneNode(true) as HTMLElement
        ghost.classList.add('dragged')
        ghost.style.width = size + 'px'
        ;(board.closest('dialog') ?? document.body).append(ghost)
        highlight(from)
      }
      ghost.style.left = move.clientX + 'px'
      ghost.style.top = move.clientY + 'px'
    },{signal})
    window.addEventListener('pointerup',end,{signal})
    window.addEventListener('pointercancel',cancel,{signal})
    board.addEventListener('lostpointercapture',cancel,{signal})
    window.addEventListener('blur',cancel,{signal})
    board.closest('dialog')?.addEventListener('close',cancel,{signal})
  })
}

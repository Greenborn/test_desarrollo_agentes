import { getCurrentInstance, onBeforeUnmount } from 'vue'

// Arrastre de separadores con Pointer Events (mouse, dedo y lápiz). Devuelve el manejador para
// @pointerdown. onStart puede devolver false para cancelar; onEnd se ejecuta al soltar, también
// si el navegador cancela el puntero.
export function useDragResize({ onStart, onMove, onEnd, cursor }) {
  let stop = null

  function onPointerDown(e) {
    if (e.button !== 0 || stop) return
    if (onStart && onStart(e) === false) return
    e.preventDefault()

    const { pointerId } = e
    try {
      e.currentTarget.setPointerCapture(pointerId)
    } catch (err) {
      // El puntero ya no está activo: el arrastre sigue con los listeners de window.
      console.log('[useDragResize] No se pudo capturar el puntero:', err)
    }

    function move(ev) {
      if (ev.pointerId === pointerId) onMove(ev)
    }
    function end(ev) {
      if (ev.pointerId === pointerId) stop()
    }

    stop = () => {
      stop = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      if (onEnd) onEnd()
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    document.body.style.cursor = cursor
    document.body.style.userSelect = 'none'
  }

  // Si el componente se desmonta durante el arrastre (p. ej. se cierra el modal), se limpia.
  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      if (stop) stop()
    })
  }

  return onPointerDown
}

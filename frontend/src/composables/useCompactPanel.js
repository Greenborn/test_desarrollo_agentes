import { ref, computed, watch, onUnmounted } from 'vue'
import { useViewport } from './useViewport.js'

// Margen entre la activación y la desactivación, para evitar parpadeos al redimensionar.
const HYSTERESIS_PX = 20

// Modo de una sola sección según el ancho del contenedor (no del viewport). En móvil siempre activo.
export function useCompactPanel(threshold) {
  const { isMobile } = useViewport()
  const panelRef = ref(null)
  const isNarrow = ref(false)

  const observer = new ResizeObserver((entries) => {
    const width = entries[entries.length - 1].contentRect.width
    // Ancho 0: la pestaña está oculta; se conserva el modo anterior.
    if (width === 0) return
    isNarrow.value = isNarrow.value ? width < threshold + HYSTERESIS_PX : width < threshold
  })

  watch(panelRef, (el) => {
    observer.disconnect()
    if (el) observer.observe(el)
  }, { flush: 'post' })

  onUnmounted(() => observer.disconnect())

  const isCompact = computed(() => isMobile.value || isNarrow.value)
  return { panelRef, isCompact }
}

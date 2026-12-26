import { onMounted, onUnmounted } from 'vue'

// Hace desplazable la barra de pestañas de vue-greenborn-panels: rueda vertical convertida en
// scroll horizontal, pestaña activa siempre visible y degradado lateral si hay más contenido.
export function useTabBarScroll(rootRef) {
  let bar = null
  let resizeObserver = null
  let mutationObserver = null

  function updateFade() {
    const max = bar.scrollWidth - bar.clientWidth
    bar.classList.toggle('gp-fade-left', bar.scrollLeft > 1)
    bar.classList.toggle('gp-fade-right', bar.scrollLeft < max - 1)
  }

  // Equivale a scrollIntoView({ inline: 'nearest' }), pero sin desplazar los contenedores
  // ancestros (p. ej. un panel colapsado).
  function revealActive() {
    const active = bar.querySelector('.gp-tab-btn.active')
    if (active && bar.clientWidth > 0) {
      const barRect = bar.getBoundingClientRect()
      const tabRect = active.getBoundingClientRect()
      if (tabRect.left < barRect.left) bar.scrollLeft -= barRect.left - tabRect.left
      else if (tabRect.right > barRect.right) bar.scrollLeft += tabRect.right - barRect.right
    }
    updateFade()
  }

  function onWheel(e) {
    if (bar.scrollWidth <= bar.clientWidth) return
    // El trackpad ya desplaza en horizontal de forma nativa.
    if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
    e.preventDefault()
    bar.scrollLeft += e.deltaY
  }

  onMounted(() => {
    bar = rootRef.value?.querySelector('.gp-tab-bar')
    if (!bar) {
      console.error('useTabBarScroll: barra de pestañas no encontrada')
      return
    }
    bar.addEventListener('wheel', onWheel, { passive: false })
    bar.addEventListener('scroll', updateFade, { passive: true })
    resizeObserver = new ResizeObserver(revealActive)
    resizeObserver.observe(bar)
    mutationObserver = new MutationObserver((records) => {
      // Las clases del propio degradado no deben volver a disparar el desplazamiento.
      if (records.some(r => r.type === 'childList' || r.target !== bar)) revealActive()
    })
    mutationObserver.observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
    revealActive()
  })

  onUnmounted(() => {
    if (!bar) return
    bar.removeEventListener('wheel', onWheel)
    bar.removeEventListener('scroll', updateFade)
    resizeObserver?.disconnect()
    mutationObserver?.disconnect()
  })
}

<template>
  <transition name="slide-down">
    <div v-if="visible" class="global-command-bar" ref="barEl" @mouseleave="onMouseLeave" @mouseenter="cancelHide">
      <div class="container-fluid px-3 py-1">
        <CommandInput />
      </div>
    </div>
  </transition>
</template>

<script>
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useUiStore } from '../../stores/ui.js'
import CommandInput from '../chat/CommandInput.vue'
import { useViewport } from '../../composables/useViewport.js'

const HOVER_DELAY_MS = 250

export default {
  components: { CommandInput },
  setup() {
    const ui = useUiStore()
    const { commandBarVisible: visible } = storeToRefs(ui)
    const barEl = ref(null)
    const inputFocused = ref(false)
    const { isCoarsePointer } = useViewport()
    let hideTimer = null
    let hoverTimer = null
    // Apertura por hover con un campo o una terminal activos: no se le quita el foco.
    let keepFocus = false

    function cancelHover() {
      if (hoverTimer) {
        clearTimeout(hoverTimer)
        hoverTimer = null
      }
    }

    function isTypingElsewhere() {
      const el = document.activeElement
      if (!el) return false
      return el.matches('input, textarea, select, [contenteditable="true"]') || el.closest('.xterm') !== null
    }

    function cancelHide() {
      if (hideTimer) {
        clearTimeout(hideTimer)
        hideTimer = null
      }
    }

    function focusInput() {
      nextTick(() => {
        const input = barEl.value?.querySelector('input')
        if (input) input.focus()
      })
    }

    function show() {
      cancelHover()
      keepFocus = false
      visible.value = true
      cancelHide()
      focusInput()
    }

    function showFromHover() {
      hoverTimer = null
      keepFocus = isTypingElsewhere()
      visible.value = true
    }

    watch(visible, (val) => {
      if (val) {
        cancelHide()
        if (!keepFocus) focusInput()
        keepFocus = false
      } else {
        // Al quitarse el campo del DOM puede no llegar el focusout.
        inputFocused.value = false
      }
    })

    function hide() {
      if (inputFocused.value) return
      cancelHide()
      visible.value = false
    }

    function onMouseMove(e) {
      // En táctil un toque genera mousemove: la barra se abre solo con el botón «Comandos».
      if (isCoarsePointer.value) return
      if (e.clientY > 15 || visible.value) {
        cancelHover()
        return
      }
      if (!hoverTimer) hoverTimer = setTimeout(showFromHover, HOVER_DELAY_MS)
    }

    function onMouseLeave() {
      cancelHide()
      hideTimer = setTimeout(hide, 500)
    }

    function onDocumentClick(e) {
      // El botón «Comandos» de la topbar abre la barra: su clic no debe cerrarla.
      if (e.target.closest('[data-command-bar-toggle]')) return
      // composedPath conserva el origen aunque el elemento pulsado ya se haya quitado del DOM.
      if (visible.value && barEl.value && !e.composedPath().includes(barEl.value)) {
        hide()
      }
    }

    function onKeydown(e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        // Dentro de una terminal xterm, Ctrl+K pertenece al shell.
        if (e.target.closest?.('.xterm')) return
        e.preventDefault()
        show()
        return
      }
      if (e.key === 'Escape' && visible.value) {
        visible.value = false
        const input = barEl.value?.querySelector('input')
        if (input) input.blur()
      }
    }

    function onGlobalFocusIn(e) {
      const input = barEl.value?.querySelector('input')
      if (input && e.target === input) {
        inputFocused.value = true
      }
    }

    function onGlobalFocusOut(e) {
      const input = barEl.value?.querySelector('input')
      if (input && e.target === input) {
        inputFocused.value = false
        // Si el mouse no está sobre la barra, programar ocultamiento
        if (visible.value) {
          cancelHide()
          hideTimer = setTimeout(hide, 500)
        }
      }
    }

    onMounted(() => {
      document.addEventListener('mousemove', onMouseMove)
      // Al salir de la ventana (p. ej. hacia las pestañas del navegador) no se abre.
      document.documentElement.addEventListener('mouseleave', cancelHover)
      document.addEventListener('click', onDocumentClick)
      document.addEventListener('keydown', onKeydown)
      document.addEventListener('focusin', onGlobalFocusIn)
      document.addEventListener('focusout', onGlobalFocusOut)
    })

    onUnmounted(() => {
      document.removeEventListener('mousemove', onMouseMove)
      document.documentElement.removeEventListener('mouseleave', cancelHover)
      cancelHover()
      document.removeEventListener('click', onDocumentClick)
      document.removeEventListener('keydown', onKeydown)
      document.removeEventListener('focusin', onGlobalFocusIn)
      document.removeEventListener('focusout', onGlobalFocusOut)
      if (hideTimer) clearTimeout(hideTimer)
      visible.value = false
    })

    return { visible, barEl, onMouseLeave, cancelHide }
  },
}
</script>

<style scoped>
.global-command-bar {
  background: #1a2744;
  border-bottom: 1px solid #374151;
  /* Capa bajo la topbar: no desplaza el contenido. Sobre los paneles móviles, bajo los menús. */
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1038;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.4);
}
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.2s ease;
  overflow: hidden;
}
.slide-down-enter-from,
.slide-down-leave-to {
  max-height: 0;
  opacity: 0;
  padding-top: 0;
  padding-bottom: 0;
}
.slide-down-enter-to,
.slide-down-leave-from {
  max-height: 120px;
  opacity: 1;
}
</style>

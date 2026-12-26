<template>
  <div v-show="!ui.mobilePanel" class="fab-wrapper" :class="{ 'fab-wrapper-sheet': isMobile && open }">
    <Transition name="fab-bubble">
      <div v-if="open" class="fab-bubble" :class="{ 'fab-sheet': isMobile }" :style="sheetStyle">
        <div class="fab-bubble-header d-flex justify-content-between align-items-center px-3 py-2">
          <span class="small fw-semibold" style="color: #e0e0e0;">Chat DeepSeek</span>
          <button class="btn btn-sm p-0 border-0" style="color: #9ca3af; line-height: 1;" @click="close" title="Cerrar">&times;</button>
        </div>
        <div class="fab-bubble-body px-3 py-2">
          <div class="position-relative">
            <textarea
              ref="textareaRef"
              v-model="text"
              class="form-control bg-dark text-light border-secondary font-monospace"
              rows="4"
              :placeholder="isCoarsePointer ? 'Escribe tu mensaje...' : 'Escribe tu mensaje... (Enter para enviar)'"
              @keydown="onFabTextareaKeydown"
              @input="onFabTextareaInput"
              @click="onFabTextareaInput"
              @blur="onFabTextareaBlur"
            ></textarea>
            <VariableAutocomplete
              :show="fabAC.show"
              :items="fabAC.filteredVariables"
              :selected-index="fabAC.selectedIndex"
              @select="selectFabVariable"
              @update:selected-index="fabAC.selectedIndex = $event"
            />
          </div>
        </div>
        <div class="fab-bubble-footer d-flex justify-content-end gap-2 px-3 py-2">
          <button class="btn btn-sm btn-outline-secondary" @click="close">Cancelar</button>
          <button class="btn btn-sm btn-argentina" :disabled="!text.trim()" @click="send">Enviar</button>
        </div>
      </div>
    </Transition>
    <button
      v-show="!(isMobile && open)"
      class="fab-btn"
      :class="{ active: open }"
      @click="toggle"
      :title="open ? 'Cerrar chat' : 'Abrir chat DeepSeek'"
    >
      <span v-if="!open">💬</span>
      <span v-else>&times;</span>
    </button>
  </div>
</template>

<script>
import { ref, watch, nextTick, onUnmounted, reactive } from 'vue'
import { useViewport } from '../../composables/useViewport.js'
import { useMustacheAutocomplete } from '../../composables/useMustacheAutocomplete.js'
import { useChatStore } from '../../stores/chat.js'
import { useUiStore } from '../../stores/ui.js'
import { useProjectVariablesStore } from '../../stores/projectVariables.js'
import VariableAutocomplete from './VariableAutocomplete.vue'

const DRAFT_KEY = 'ds_fab_draft'

export default {
  components: { VariableAutocomplete },
  props: {
    activeSessionId: { type: [String, Number], default: null },
  },
  emits: ['send'],
  setup(props, { emit }) {
    const open = ref(false)
    const text = ref('')
    const textareaRef = ref(null)
    const chatStore = useChatStore()
    const ui = useUiStore()
    const projectVarStore = useProjectVariablesStore()
    const fabAC = reactive(useMustacheAutocomplete())
    const { isMobile, isCoarsePointer } = useViewport()

    // iOS no achica el viewport con el teclado abierto: la hoja se desplaza según visualViewport.
    const sheetStyle = ref({})
    let viewportListening = false

    function updateSheetPosition() {
      const vv = window.visualViewport
      const offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      sheetStyle.value = { bottom: offset + 'px', maxHeight: vv.height + 'px' }
    }

    function stopViewportListeners() {
      if (!viewportListening) return
      window.visualViewport.removeEventListener('resize', updateSheetPosition)
      window.visualViewport.removeEventListener('scroll', updateSheetPosition)
      viewportListening = false
      sheetStyle.value = {}
    }

    watch(() => open.value && isMobile.value, (active) => {
      if (!active) {
        stopViewportListeners()
        return
      }
      if (!window.visualViewport) {
        console.log('[DeepSeekChatFab] visualViewport no disponible: la hoja queda al pie')
        return
      }
      window.visualViewport.addEventListener('resize', updateSheetPosition)
      window.visualViewport.addEventListener('scroll', updateSheetPosition)
      viewportListening = true
      updateSheetPosition()
    })

    function draftKey() {
      return props.activeSessionId ? DRAFT_KEY + '_' + props.activeSessionId : DRAFT_KEY
    }

    function loadDraft() {
      try {
        const saved = localStorage.getItem(draftKey())
        if (saved) text.value = saved
      } catch (e) {
        console.error('Error loading draft:', e.message)
      }
    }

    function saveDraft() {
      try {
        if (text.value) {
          localStorage.setItem(draftKey(), text.value)
        } else {
          localStorage.removeItem(draftKey())
        }
      } catch (e) {
        console.error('Error saving draft:', e.message)
      }
    }

    function clearDraft() {
      try {
        localStorage.removeItem(draftKey())
      } catch (e) {
        console.error('Error clearing draft:', e.message)
      }
    }

    function onInput() {
      saveDraft()
    }

    function toggle() {
      open.value = !open.value
      if (open.value) {
        loadDraft()
        nextTick(() => {
          textareaRef.value?.focus()
          textareaRef.value?.setSelectionRange(text.value.length, text.value.length)
        })
      }
    }

    function send() {
      const raw = text.value.trim()
      if (!raw) return
      clearDraft()
      text.value = ''
      open.value = false
      emit('send', raw)
    }

    function close() {
      open.value = false
    }

    function onKeydown(e) {
      if (e.key === 'Escape' && open.value) {
        close()
      }
    }

    async function onFabTextareaInput() {
      saveDraft()
      await nextTick()
      const ta = textareaRef.value
      if (!ta) { fabAC.close(); return }
      const sid = props.activeSessionId
      if (!sid) { fabAC.close(); return }
      const session = chatStore.sessions.find(s => Number(s.id) === Number(sid))
      const pid = session?.proyecto_id
      if (!pid) { fabAC.close(); return }
      if (!projectVarStore.variablesByProject[pid]) {
        await projectVarStore.loadVariables(pid)
      }
      fabAC.update(text.value, ta.selectionStart, projectVarStore.variablesByProject[pid] || [])
    }

    function onFabTextareaKeydown(e) {
      if (fabAC.show) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          const key = fabAC.getSelectedKey()
          if (key) selectFabVariable(key)
          return
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); fabAC.navigate('down'); return }
        if (e.key === 'ArrowUp') { e.preventDefault(); fabAC.navigate('up'); return }
        if (e.key === 'Escape') { e.preventDefault(); fabAC.close(); return }
        if (e.key === 'Tab') {
          e.preventDefault()
          const key = fabAC.getSelectedKey()
          if (key) selectFabVariable(key)
          return
        }
        return
      }
      // En táctil Enter inserta un salto de línea: solo envía el botón.
      if (isCoarsePointer.value) return
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        send()
      }
    }

    function onFabTextareaBlur() {
      setTimeout(() => { fabAC.close() }, 200)
    }

    function selectFabVariable(key) {
      const newText = fabAC.insert(key)
      if (newText !== null) {
        text.value = newText
        nextTick(() => {
          const ta = textareaRef.value
          if (ta) {
            const pos = fabAC.beforeOpen.length + key.length + 4
            ta.focus()
            ta.setSelectionRange(pos, pos)
          }
        })
      }
    }

    watch(() => props.activeSessionId, () => {
      if (open.value) {
        loadDraft()
      }
    })

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', onKeydown)
    }
    onUnmounted(() => {
      stopViewportListeners()
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', onKeydown)
      }
    })

    return {
      isMobile, isCoarsePointer, sheetStyle, ui, open, text, textareaRef, fabAC, toggle, send, close, onInput, onFabTextareaInput, onFabTextareaKeydown, onFabTextareaBlur, selectFabVariable }
  },
}
</script>

<style scoped>
/* Ocupa el área del chat (sin capturar eventos) para que la burbuja se ajuste a ella. */
.fab-wrapper {
  position: absolute;
  top: 8px;
  right: 24px;
  bottom: 24px;
  left: 24px;
  z-index: 1050;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: flex-end;
  pointer-events: none;
}
.fab-btn,
.fab-bubble {
  pointer-events: auto;
}

.fab-btn {
  flex-shrink: 0;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 1px solid #75AADB;
  background: #1a2744;
  color: #75AADB;
  font-size: 1.4rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
  transition: background 0.15s, transform 0.15s;
}

.fab-btn:hover {
  background: #1a2a4e;
  transform: scale(1.05);
}

.fab-btn.active {
  background: #2a3a5e;
}

.fab-bubble {
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin-bottom: 8px;
  width: 360px;
  max-width: 100%;
  background: #16213e;
  border: 1px solid #374151;
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

/* Móvil: hoja a todo el ancho al pie, sobre la barra flotante de sesiones. */
.fab-wrapper-sheet {
  z-index: 1055;
}
.fab-bubble.fab-sheet {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  width: auto;
  max-width: none;
  border-radius: 12px 12px 0 0;
  padding-bottom: env(safe-area-inset-bottom);
}
.fab-sheet .fab-bubble-header,
.fab-sheet .fab-bubble-footer {
  flex-shrink: 0;
}
.fab-sheet .fab-bubble-header .btn {
  min-width: 44px;
  min-height: 44px;
  font-size: 1.5rem;
}
.fab-sheet .fab-bubble-body {
  min-height: 0;
  overflow-y: auto;
}
.fab-sheet .fab-bubble-footer .btn {
  min-height: 44px;
  padding-right: 20px;
  padding-left: 20px;
}

.fab-bubble-header,
.fab-bubble-footer {
  flex-shrink: 0;
}
.fab-bubble-body {
  min-height: 0;
  overflow-y: auto;
}
.fab-bubble-header {
  border-bottom: 1px solid #374151;
}

.fab-bubble-body textarea {
  resize: none;
  font-size: 0.85rem;
}

.fab-bubble-footer {
  border-top: 1px solid #374151;
}

.fab-bubble-enter-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.fab-bubble-leave-active {
  transition: opacity 0.1s ease, transform 0.1s ease;
}

.fab-bubble-enter-from,
.fab-bubble-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

</style>

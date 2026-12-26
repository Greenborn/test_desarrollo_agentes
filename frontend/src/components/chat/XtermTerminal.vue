<template>
  <div class="xterm-wrapper" ref="wrapperRef" :class="{ 'xterm-fullscreen': fullscreen, 'xterm-mobile': isMobile }" @contextmenu.prevent="onContextMenu">
    <div class="xterm-toolbar">
      <span class="toolbar-title">{{ label }}</span>
      <div class="toolbar-actions">
        <button class="toolbar-btn" @click="toggleFullscreen" :title="fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'">
          {{ fullscreen ? '⛶' : '⛶' }}
        </button>
        <button class="toolbar-btn" @click="disconnect" title="Cerrar terminal">✕</button>
      </div>
    </div>
    <div ref="containerRef" class="xterm-container" @contextmenu.prevent="onContextMenu"></div>
    <!-- pointerdown.prevent: la terminal no pierde el foco, así el teclado en pantalla sigue abierto. -->
    <div v-if="isMobile" class="xterm-keys" @contextmenu.prevent.stop>
      <button v-for="k in MOBILE_KEYS" :key="k.label" type="button" class="toolbar-btn" :aria-label="k.name" @pointerdown.prevent @click="sendKey(k)">{{ k.label }}</button>
    </div>
    <div v-if="ctxMenu.show" ref="menuRef" class="xterm-ctx-menu" :style="{ top: ctxMenu.y + 'px', left: ctxMenu.x + 'px' }" @click.stop>
      <button class="xterm-ctx-btn" @click="copySelection" :disabled="!hasSelection">📋 Copiar</button>
    </div>
  </div>
</template>

<script>
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { useChatStore } from '../../stores/chat.js'
import { useViewport } from '../../composables/useViewport.js'
import { adjustContextMenuPositionRelative } from '../../utils/contextMenu.js'

// Teclas que un teclado en pantalla no ofrece. `appSeq` es la variante con el cursor en modo aplicación.
const MOBILE_KEYS = [
  { label: 'Esc', name: 'Escape', seq: '\x1b' },
  { label: 'Tab', name: 'Tabulador', seq: '\t' },
  { label: 'Ctrl+C', name: 'Interrumpir', seq: '\x03' },
  { label: '←', name: 'Flecha izquierda', seq: '\x1b[D', appSeq: '\x1bOD' },
  { label: '↑', name: 'Flecha arriba', seq: '\x1b[A', appSeq: '\x1bOA' },
  { label: '↓', name: 'Flecha abajo', seq: '\x1b[B', appSeq: '\x1bOB' },
  { label: '→', name: 'Flecha derecha', seq: '\x1b[C', appSeq: '\x1bOC' },
]

const PROCESOS_API = '/api/procesos'
const WS_PORT = import.meta.env.VITE_PROCESOS_CONSOLA_PORT || '3575'
const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
const TERMINAL_WS_HOST = `${WS_PROTOCOL}//${window.location.hostname}:${WS_PORT}`
const RECONNECT_BASE_DELAY = parseInt(import.meta.env.VITE_TERMINAL_RECONNECT_BASE_DELAY || '2000', 10)
const RECONNECT_MAX_DELAY = parseInt(import.meta.env.VITE_TERMINAL_RECONNECT_MAX_DELAY || '30000', 10)

export default {
  props: {
    label: { type: String, default: 'terminal' },
    cwd: { type: String, default: '' },
    initCommand: { type: String, default: '' },
    sessionId: { type: [String, Number], default: null },
    terminalId: { type: String, default: null },
  },
  emits: ['close', 'terminal-ready', 'exit'],
  setup(props, { emit }) {
    const chat = useChatStore()
    const { isMobile } = useViewport()
    const containerRef = ref(null)
    const wrapperRef = ref(null)
    const fullscreen = ref(false)
    const ctxMenu = ref({ show: false, x: 0, y: 0 })
    const menuRef = ref(null)
    const hasSelection = ref(false)
    let terminal = null
    let fitAddon = null
    let ws = null
    let resizeObserver = null
    let fsResizeObserver = null
    let currentTerminalId = props.terminalId
    let closingIntentionally = false
    let accumulatedOutput = ''
    let ctxCloseHandler = null
    let reconnectAttempts = 0
    let reconnectTimer = null
    let isReconnecting = false
    let reconnectNoticeShown = false

    function fitTerminal() {
      if (!fitAddon || !terminal) return
      try {
        fitAddon.fit()
        if (ws && ws.readyState === WebSocket.OPEN) {
          const dims = { cols: terminal.cols, rows: terminal.rows }
          ws.send(JSON.stringify({ type: 'resize', ...dims }))
        }
      } catch (err) {
        console.log('[xterm] fit error:', err.message)
      }
    }

    async function createTerminalViaApi() {
      try {
        const res = await fetch(`${PROCESOS_API}/terminal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            chatSessionId: props.sessionId,
            cwd: props.cwd || undefined,
            cmd: props.initCommand || undefined,
          }),
        })
        if (!res.ok) {
          console.log('[xterm] Error al crear terminal:', res.status, await res.text())
          return null
        }
        const data = await res.json()
        currentTerminalId = data.terminalId
        return data.terminalId
      } catch (err) {
        console.log('[xterm] Error en petición REST:', err.message)
        return null
      }
    }

    async function closeTerminalViaApi(terminalId) {
      if (!terminalId) return
      try {
        await fetch(`${PROCESOS_API}/terminal/${terminalId}`, {
          method: 'DELETE',
          credentials: 'include',
        })
      } catch (err) {
        console.log('[xterm] Error al cerrar terminal vía API:', err.message)
      }
    }

    function cancelReconnect() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      reconnectAttempts = 0
      isReconnecting = false
      reconnectNoticeShown = false
    }

    function scheduleReconnect() {
      if (closingIntentionally) return

      isReconnecting = true
      reconnectAttempts++
      const delay = Math.min(RECONNECT_BASE_DELAY * Math.pow(1.5, reconnectAttempts - 1), RECONNECT_MAX_DELAY)
      const jitter = delay * (0.5 + Math.random() * 0.5)

      // Mostrar el aviso de reconexión solo una vez por corte (no en cada reintento),
      // para no inundar la terminal mientras el backoff intenta reconectar.
      if (!reconnectNoticeShown && terminal) {
        terminal.write(`\r\n\x1b[38;5;214m[reconectando... (intento ${reconnectAttempts})]\x1b[0m\r\n`)
        reconnectNoticeShown = true
      }

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        connectWebSocket(currentTerminalId)
      }, jitter)
    }

    function connectWebSocket(terminalId) {
      if (!terminalId) return
      if (ws) {
        try { ws.close() } catch (err) { console.log('[xterm] Error al cerrar WS (esperado si ya está cerrado):', err.message); }
        ws = null
      }

      currentTerminalId = terminalId
      const wsUrl = `${TERMINAL_WS_HOST}?terminalId=${terminalId}`
      ws = new WebSocket(wsUrl)

      ws.onopen = () => {
        console.log('[xterm] terminal WebSocket conectado')
        if (isReconnecting && reconnectNoticeShown && terminal) {
          terminal.write(`\r\n\x1b[38;5;245m[reconectado exitosamente]\x1b[0m\r\n`)
        }
        cancelReconnect()
        terminal.focus()
        fitTerminal()
      }

      ws.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        if (msg.type === 'data' && terminal) {
          if (props.sessionId) {
            chat.flashLed(props.sessionId)
            chat.touchActivity(props.sessionId)
          }
          accumulatedOutput += msg.data
          terminal.write(msg.data)
        } else if ((msg.type === 'exit' && msg.closed) || (msg.type === 'error' && msg.message === 'terminal no encontrado')) {
          // Cerrada desde otro lado (p. ej. el SGI): quitarla sin reportar su salida.
          if (closingIntentionally) return
          closingIntentionally = true
          cancelReconnect()
          disconnect()
        } else if (msg.type === 'exit' && terminal) {
          terminal.write(`\r\n\x1b[38;5;245m[proceso terminado: código ${msg.code}]\x1b[0m\r\n`)
          cancelReconnect()
          emit('exit', { code: msg.code, output: msg.output || accumulatedOutput, terminalId: currentTerminalId })
          closingIntentionally = true
          setTimeout(() => disconnect(), 1500)
        } else if (msg.type === 'created' && terminal && isReconnecting && reconnectNoticeShown) {
          terminal.write(`\r\n\x1b[38;5;245m[reconectado exitosamente]\x1b[0m\r\n`)
        }
      }

      ws.onclose = () => {
        console.log('[xterm] terminal WebSocket desconectado')
        ws = null
        if (!closingIntentionally) {
          scheduleReconnect()
        }
      }

      ws.onerror = (err) => {
        console.log('[xterm] terminal WebSocket error:', err.message || 'desconocido')
      }
    }

    function sendKey(key) {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        console.log('[xterm] tecla descartada: WebSocket no conectado')
        return
      }
      const useApp = key.appSeq && terminal && terminal.modes.applicationCursorKeysMode
      ws.send(JSON.stringify({ type: 'input', data: useApp ? key.appSeq : key.seq }))
    }

    // En móvil la pantalla completa sigue al viewport visible, que el teclado en pantalla reduce.
    function applyVisibleViewport() {
      const el = wrapperRef.value
      const vv = window.visualViewport
      if (!el || !vv) return
      el.style.top = vv.offsetTop + 'px'
      el.style.left = vv.offsetLeft + 'px'
      el.style.width = vv.width + 'px'
      el.style.height = vv.height + 'px'
    }

    function onVisualViewportChange(event) {
      if (!isMobile.value) return
      const el = wrapperRef.value
      if (!el) return
      if (fullscreen.value) {
        applyVisibleViewport()
      } else if (event.type === 'resize' && el.contains(document.activeElement)) {
        el.scrollIntoView({ block: 'end' })
      }
      fitTerminal()
      if (terminal && el.contains(document.activeElement)) terminal.scrollToBottom()
    }

    function enterFullscreen() {
      const el = wrapperRef.value
      if (!el) return
      if (isMobile.value) {
        el.style.position = 'fixed'
        el.style.zIndex = 1055
        el.style.margin = '0'
        el.style.borderRadius = '0'
        applyVisibleViewport()
        return
      }
      const chatRoot = el.closest('.d-flex.flex-column.h-100')
      if (!chatRoot) return
      const rect = chatRoot.getBoundingClientRect()
      el.style.position = 'fixed'
      el.style.top = rect.top + 'px'
      el.style.left = rect.left + 'px'
      el.style.width = rect.width + 'px'
      el.style.height = rect.height + 'px'
      el.style.zIndex = 1050
      el.style.margin = '0'
      el.style.borderRadius = '0'
      fsResizeObserver = new ResizeObserver(() => {
        if (!fullscreen.value) return
        const r = chatRoot.getBoundingClientRect()
        el.style.top = r.top + 'px'
        el.style.left = r.left + 'px'
        el.style.width = r.width + 'px'
        el.style.height = r.height + 'px'
        fitTerminal()
      })
      fsResizeObserver.observe(chatRoot)
    }

    function exitFullscreen() {
      const el = wrapperRef.value
      if (!el) return
      el.style.position = ''
      el.style.top = ''
      el.style.left = ''
      el.style.width = ''
      el.style.height = ''
      el.style.zIndex = ''
      el.style.margin = ''
      el.style.borderRadius = ''
      if (fsResizeObserver) {
        fsResizeObserver.disconnect()
        fsResizeObserver = null
      }
    }

    function toggleFullscreen() {
      fullscreen.value = !fullscreen.value
      if (fullscreen.value) {
        enterFullscreen()
      } else {
        exitFullscreen()
      }
      nextTick(() => fitTerminal())
    }

    // Al rotar entre móvil y desktop la pantalla completa se recalcula con las reglas del nuevo modo.
    watch(isMobile, () => {
      if (!fullscreen.value) {
        nextTick(() => fitTerminal())
        return
      }
      exitFullscreen()
      enterFullscreen()
      nextTick(() => fitTerminal())
    })

    async function disconnect() {
      closingIntentionally = true
      cancelReconnect()
      await closeTerminalViaApi(currentTerminalId)
      if (ws) {
        try { ws.close() } catch (err) { console.log('[xterm] Error al cerrar WS en disconnect:', err.message); }
        ws = null
      }
      emit('close', currentTerminalId)
    }

    async function findOrCreateTerminal() {
      if (currentTerminalId && ws) return currentTerminalId

      if (currentTerminalId) {
        return currentTerminalId
      }

      // Solo reusar terminales existentes si hay un initCommand (npm, opencode, etc.)
      // Las terminales interactivas sin comando (/terminal) siempre crean una nueva
      if (props.initCommand) {
        try {
          const listRes = await fetch(`${PROCESOS_API}/terminal?chatSessionId=${props.sessionId}`, {
            credentials: 'include',
          })
          if (listRes.ok) {
            const list = await listRes.json()
            if (list.length > 0) {
              // Las instancias de opencode siempre crean un terminal nuevo (storage aislado
              // vía XDG_DATA_HOME) y nunca deben reutilizarse para evitar que se solapen.
              const isOpenCode = props.initCommand.includes('opencode')
              const existing = isOpenCode
                ? null
                : (list.find((t) => t.status === 'active' && t.cmd === props.initCommand)
                  || list.find((t) => t.cmd === props.initCommand))
              if (existing) {
                currentTerminalId = existing.terminalId
                return currentTerminalId
              }
            }
          }
        } catch (err) {
          console.log('[xterm] Error al buscar terminales:', err.message)
        }
      }

      const tid = await createTerminalViaApi()
      if (tid) currentTerminalId = tid
      return tid
    }

    function onContextMenu(e) {
      if (!terminal) return
      hasSelection.value = !!terminal.getSelection()
      const rect = wrapperRef.value?.getBoundingClientRect()
      if (rect) {
        ctxMenu.value = {
          show: true,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        }
        nextTick(() => {
          if (menuRef.value && wrapperRef.value) {
            const pr = wrapperRef.value.getBoundingClientRect()
            const adjusted = adjustContextMenuPositionRelative(menuRef.value, ctxMenu.value.x, ctxMenu.value.y, pr)
            ctxMenu.value.x = adjusted.x
            ctxMenu.value.y = adjusted.y
          }
        })
      } else {
        ctxMenu.value = { show: true, x: e.clientX, y: e.clientY }
      }
      if (ctxCloseHandler) document.removeEventListener('click', ctxCloseHandler)
      ctxCloseHandler = () => { ctxMenu.value.show = false }
      setTimeout(() => document.addEventListener('click', ctxCloseHandler), 0)
    }

    function copySelection() {
      if (!terminal) return
      const text = terminal.getSelection()
      if (!text) return
      navigator.clipboard.writeText(text).catch(err => {
        console.log('[xterm] Error al copiar:', err.message)
      })
      ctxMenu.value.show = false
    }

    onMounted(async () => {
      terminal = new Terminal({
        cursorBlink: true,
        cursorStyle: 'bar',
        fontSize: 13,
        fontFamily: "'Cascadia Code', 'Fira Code', 'JetBrains Mono', 'Consolas', monospace",
        lineHeight: 1.4,
        allowTransparency: true,
        convertEol: true,
        scrollback: 10000,
        theme: {
          background: '#0d1117',
          foreground: '#e6edf3',
          cursor: '#3fb950',
          cursorAccent: '#0d1117',
          selectionBackground: '#264f78',
          black: '#484f58',
          red: '#ff7b72',
          green: '#3fb950',
          yellow: '#d29922',
          blue: '#58a6ff',
          magenta: '#bc8cff',
          cyan: '#39c5cf',
          white: '#e6edf3',
          brightBlack: '#6e7681',
          brightRed: '#ffa198',
          brightGreen: '#56d364',
          brightYellow: '#e3b341',
          brightBlue: '#79c0ff',
          brightMagenta: '#d2a8ff',
          brightCyan: '#56d4dd',
          brightWhite: '#ffffff',
        },
      })

      fitAddon = new FitAddon()
      terminal.loadAddon(fitAddon)
      terminal.open(containerRef.value)

      terminal.onData((data) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'input', data }))
        }
      })

      terminal.onResize(({ cols, rows }) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols, rows }))
        }
      })

      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onVisualViewportChange)
        window.visualViewport.addEventListener('scroll', onVisualViewportChange)
      }

      await nextTick()
      fitTerminal()

      resizeObserver = new ResizeObserver(() => fitTerminal())
      if (wrapperRef.value) {
        resizeObserver.observe(wrapperRef.value)
      }

      const sessionIdAtMount = props.sessionId
      const tid = await findOrCreateTerminal()
      if (tid) {
        connectWebSocket(tid)
        emit('terminal-ready', { terminalId: tid, sessionId: sessionIdAtMount })
      }
    })

    onUnmounted(() => {
      closingIntentionally = true
      cancelReconnect()
      if (ctxCloseHandler) {
        document.removeEventListener('click', ctxCloseHandler)
        ctxCloseHandler = null
      }
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', onVisualViewportChange)
        window.visualViewport.removeEventListener('scroll', onVisualViewportChange)
      }
      if (resizeObserver) {
        resizeObserver.disconnect()
      }
      if (fsResizeObserver) {
        fsResizeObserver.disconnect()
      }
      if (ws) {
        try { ws.close() } catch (err) { console.log('[xterm] Error al cerrar WS en unmount:', err.message); }
        ws = null
      }
      if (terminal) {
        terminal.dispose()
        terminal = null
      }
    })

    return { isMobile, MOBILE_KEYS, sendKey, containerRef, wrapperRef, fullscreen, ctxMenu, menuRef, hasSelection, toggleFullscreen, disconnect, onContextMenu, copySelection }
  },
}
</script>

<style scoped>
.xterm-wrapper {
  position: relative;
  border: 1px solid #30363d;
  border-radius: 8px;
  overflow: hidden;
  margin: 8px 0;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
}

.xterm-toolbar {
  background: #161b22;
  border-bottom: 1px solid #30363d;
  display: flex;
  align-items: center;
  padding: 4px 10px;
  gap: 8px;
}

.toolbar-title {
  color: #8b949e;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: var(--fs-xs);
  flex: 1;
}

.toolbar-actions {
  display: flex;
  gap: 4px;
}

.toolbar-btn {
  background: none;
  border: 1px solid #30363d;
  border-radius: 4px;
  color: #8b949e;
  cursor: pointer;
  font-size: 0.8rem;
  line-height: 1;
  padding: 2px 6px;
}

.toolbar-btn:hover {
  background: #21262d;
  border-color: #58a6ff;
  color: #e6edf3;
}

.xterm-container {
  height: clamp(240px, 45vh, 560px);
  padding: 0;
  background: #0d1117;
}

.xterm-wrapper.xterm-fullscreen {
  position: fixed;
  z-index: 1050;
  margin: 0 !important;
  border-radius: 0;
}
.xterm-wrapper.xterm-fullscreen .xterm-container {
  flex: 1;
  height: 100%;
  min-height: 0;
}

.xterm-wrapper.xterm-mobile {
  flex-shrink: 0;
}
.xterm-wrapper.xterm-mobile:not(.xterm-fullscreen) .xterm-container {
  height: 50vh;
  height: 50dvh;
}
.xterm-wrapper.xterm-mobile.xterm-fullscreen {
  padding-top: env(safe-area-inset-top);
}
.xterm-keys {
  display: flex;
  flex-shrink: 0;
  gap: 4px;
  padding: 4px;
  overflow-x: auto;
  background: #161b22;
  border-top: 1px solid #30363d;
}
.xterm-keys .toolbar-btn {
  flex: 1 0 auto;
}

.xterm-container :deep(.xterm) {
  height: 100%;
  padding: 0 8px;
}

.xterm-ctx-menu {
  position: absolute;
  z-index: 1100;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 6px;
  padding: 4px;
  box-shadow: 0 8px 24px rgba(0,0,0,0.5);
  min-width: 120px;
}
.xterm-ctx-btn {
  display: block;
  width: 100%;
  background: none;
  border: none;
  color: #e6edf3;
  font-size: var(--fs-xs);
  padding: 6px 12px;
  cursor: pointer;
  text-align: left;
  border-radius: 4px;
  white-space: nowrap;
}
.xterm-ctx-btn:hover:not(:disabled) {
  background: #1f6feb;
  color: #fff;
}
.xterm-ctx-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>

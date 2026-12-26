<template>
  <nav class="navbar navbar-dark px-2 gap-1 app-topbar" :class="{ 'app-topbar-mobile': isMobile }" style="background: #1a2744; min-height: 48px;">
    <button
      v-if="isMobile && user"
      type="button"
      class="btn btn-dark flex-shrink-0 topbar-touch"
      aria-label="Conversaciones"
      @click="ui.toggleSidebar()"
    >💬</button>
    <span v-if="isMobile" class="topbar-title text-truncate text-light" :title="mobileTitle">{{ mobileTitle }}</span>
    <a v-if="!isMobile" class="navbar-brand mb-0 h1 text-decoration-none topbar-brand" href="#" :title="workspaceNames" @click.prevent="openWorkspaceSwitcher">
      <span v-for="(ws, i) in selectedWorkspaces" :key="ws.id" class="d-inline-flex align-items-center">
        <span v-if="i > 0" class="mx-1 text-muted" style="font-size: var(--fs-xs);">▸</span>
        <span class="badge" :style="{ ...workspaceBadgeStyle(ws), fontSize: '0.7rem' }">{{ ws.name }}</span>
      </span>
      <span v-if="selectedWorkspaces.length === 0" class="text-muted small">Agent Orchestrator</span>
    </a>
    <LayoutControls v-if="!isMobile" />
    <button
      v-if="user"
      type="button"
      class="btn btn-sm btn-outline-secondary text-light flex-shrink-0"
      :class="{ 'topbar-touch': isMobile }"
      data-command-bar-toggle
      title="Barra de comandos (Ctrl+K)"
      aria-label="Comandos"
      @click="openCommandBar"
    >{{ isMobile ? '/_' : 'Comandos' }}</button>
    <RamIndicator v-if="user && !isMobile" />
    <TicketInfoBar v-if="user" :class="isMobile ? 'flex-shrink-0' : 'flex-grow-1 topbar-ticket'" />
    <div class="dropdown flex-shrink-0" v-if="user && !isMobile" ref="userMenuDropdown">
      <button class="btn btn-dark dropdown-toggle" data-bs-toggle="dropdown" type="button">
        {{ user.username }}
      </button>
      <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark">
        <li><a class="dropdown-item" href="#" @click.prevent="openSettings">Configuración</a></li>
        <li><hr class="dropdown-divider" /></li>
        <li><a class="dropdown-item" href="#" @click.prevent="logout">Cerrar sesión</a></li>
      </ul>
    </div>
    <div class="dropdown flex-shrink-0" v-if="user && isMobile">
      <button class="btn btn-dark topbar-touch" data-bs-toggle="dropdown" type="button" aria-label="Menú general">☰</button>
      <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark topbar-menu">
        <li><h6 class="dropdown-header text-truncate">{{ user.username }}</h6></li>
        <li><button type="button" class="dropdown-item" @click="ui.toggleRightPanel()">Panel derecho</button></li>
        <li><button type="button" class="dropdown-item" @click="ui.togglePanel()">Panel inferior</button></li>
        <li><button type="button" class="dropdown-item text-truncate" @click="openWorkspaceSwitcher">Espacios de trabajo: {{ workspaceNames }}</button></li>
        <li class="px-3 py-2"><RamIndicator /></li>
        <li><hr class="dropdown-divider" /></li>
        <li><button type="button" class="dropdown-item" @click="openSettings">Configuración</button></li>
        <li><button type="button" class="dropdown-item" @click="logout">Cerrar sesión</button></li>
      </ul>
    </div>
  </nav>
</template>

<script>
import { computed, onMounted, nextTick, ref, watch } from 'vue'
import { Dropdown } from 'bootstrap'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '../../stores/auth.js'
import { useRouter } from 'vue-router'
import { useCommandStore } from '../../stores/command.js'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { useOpencodeStore } from '../../stores/opencode.js'
import { useBrowserStore } from '../../stores/browser.js'
import { useCommandRegistry } from '../../composables/useCommandRegistry.js'
import { parseCommandArgs, getUsedFlags } from '../../composables/parseCommandArgs.js'
import { useChatStore } from '../../stores/chat.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { useUiStore } from '../../stores/ui.js'
import { useViewport } from '../../composables/useViewport.js'
import { contrastTextColor } from '../../utils/color.js'
import wsClient from '../../services/wsClient.js'
import TicketInfoBar from '../chat/TicketInfoBar.vue'
import LayoutControls from './LayoutControls.vue'
import RamIndicator from './RamIndicator.vue'
import HelpContent from '../help/HelpModal.vue'
import WorkspaceSwitcherModal from '../modals/WorkspaceSwitcherModal.vue'
import SettingsView from '../../views/SettingsView.vue'

export default {
  components: { TicketInfoBar, LayoutControls, RamIndicator },
  setup() {
    const auth = useAuthStore()
    const cmdStore = useCommandStore()
    const chatStore = useChatStore()
    const { mostrar_modal } = useModal()
    const ocStore = useOpencodeStore()
    const wsStore = useWorkspaceStore()
    const browserStore = useBrowserStore()
    const ui = useUiStore()
    const { user } = storeToRefs(auth)
    const { workspaces } = storeToRefs(wsStore)
    const { register } = useCommandRegistry()

    const userMenuDropdown = ref(null)
    const { isMobile } = useViewport()

    // Título corto de la topbar móvil: número de ticket o, si no hay, título de la sesión.
    const mobileTitle = computed(() => {
      const session = chatStore.sessions.find(s => Number(s.id) === Number(chatStore.activeSessionId))
      if (!session) return 'Sin conversación'
      if (session.id_ticket_redmine) return `#${session.id_ticket_redmine}`
      return session.title ? session.title : `Sesión #${session.id}`
    })

    const selectedWorkspaces = computed(() => {
      if (!auth.user || !workspaces.value.length) return []
      const ids = auth.getWorkspaceIds()
      return workspaces.value.filter(w => ids.includes(w.id))
    })

    const workspaceNames = computed(() => {
      if (!selectedWorkspaces.value.length) return 'Ninguno'
      return selectedWorkspaces.value.map(w => w.name).join(' ▸ ')
    })

    function workspaceBadgeStyle(ws) {
      const bg = ws.color || '#75AADB'
      return { backgroundColor: bg, color: contrastTextColor(bg) }
    }

    const router = useRouter()

    register({
      name: '/help',
      category: 'Sistema',
      description: 'Muestra esta ayuda general de comandos, organizada por categoría.',
      usage: '/help',
      async execute(args, { cmdStore }) {
        mostrar_modal(HelpContent, 'Ayuda', {})
      },
    })

    register({
      name: '/ls',
      category: 'Navegación',
      description: 'Lista el contenido del directorio actual o del especificado.',
      usage: '/ls [--dir=&lt;ruta&gt;]',
      autocomplete(args, cmdStore) {
        const dirArg = args.find(a => a.startsWith('--dir='))
        if (dirArg) {
          const prefix = dirArg.slice('--dir='.length) || '/'
          cmdStore.fetchAutocomplete(prefix, cmdStore.currentDir)
        } else {
          cmdStore.showAutocomplete(['--dir='])
        }
      },
      async execute(args, { cmdStore, chatStore, sessionId }) {
        const { params } = parseCommandArgs(args, { dir: { required: false } })
        const dir = params.dir || ''
        try {
          const res = await fetch('/api/command/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ command: `/ls ${dir}`.trimEnd(), sessionId }),
          })
          const data = await res.json()
          if (!data.success) {
            console.error('Error en /ls:', data.result)
            return data.result
          }
          return data.result
        } catch (err) {
          console.error('Error en /ls:', err)
        }
      },
    })

    register({
      name: '/history',
      category: 'Sistema',
      description: 'Muestra el historial de comandos ejecutados durante la sesión actual.',
      usage: '/history',
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /history: no hay sesión de chat activa')
          return
        }
        try {
          const res = await fetch('/api/command/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ command: '/history', sessionId }),
          })
          const data = await res.json()
          if (!data.success) {
            console.error('Error en /history:', data.result)
            return data.result
          }
          return data.result
        } catch (err) {
          console.error('Error en /history:', err)
        }
      },
    })

    register({
      name: '/dev_opencode_iniciar',
      category: 'Desarrollo',
      description: 'Abre opencode (CLI interactivo) en una terminal dentro del directorio del proyecto asociado a la sesión.',
      usage: '/dev_opencode_iniciar',
      autocomplete: null,
      async execute(args, { chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /dev_opencode_iniciar: no hay sesión de chat activa')
          return
        }

        const session = chatStore.sessions.find(s => Number(s.id) === Number(sessionId))
        const cwd = session?.cwd || ''
        if (!cwd) {
          return {
            role: 'opencode_control',
            controlData: {
              controlType: 'cd_selector',
              controlId: 'cd-' + Date.now(),
              currentDir: '/',
            },
          }
        }

        const instanceId = `oc-${sessionId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const initCommand =
          `SRC="$HOME/.local/share/opencode/auth.json";` +
          `D="$HOME/.local/share/opencode/instances/${instanceId}";` +
          `mkdir -p "$D/opencode";` +
          `[ -f "$SRC" ] && cp "$SRC" "$D/opencode/auth.json";` +
          `XDG_DATA_HOME="$D" opencode`

        chatStore.openTerminal({ cwd, initCommand, label: 'OpenCode', sessionId })

        return `✅ OpenCode iniciado en: ${cwd}`
      },
    })

    function navegadorFetch(comando, parametros, sessionId) {
      return fetch('/api/navegador/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comando, parametros, sessionId }),
      })
    }

    register({
      name: '/navegador_ir_url',
      category: 'Navegador',
      description: 'Navega a una URL en la sesión de navegador activa.',
      usage: '/navegador_ir_url --url=&lt;url&gt;',
      async autocomplete(args, cmdStore) {
        const usedFlags = getUsedFlags(args)
        const suggestions = ['--url='].filter(f => !usedFlags.includes(f))
        if (suggestions.length > 0) {
          cmdStore.showAutocomplete(suggestions)
        } else {
          cmdStore.hideAutocomplete()
        }
      },
      async execute(args, { cmdStore, chatStore, sessionId }) {
        const { params, errors } = parseCommandArgs(args, { url: { required: true } })
        if (errors.length > 0) {
          console.error('Error en /navegador_ir_url:', errors.join('. '))
          return
        }
        const url = params.url
        try {
          const res = await navegadorFetch('go_to_url', { id_session: browserStore.navegadorSessionId, url }, sessionId)
          const data = await res.json()
          if (data.error) {
            console.error('Error en /navegador_ir_url:', data.error)
            return `Error: ${data.error}`
          }
          if (data.id_session) browserStore.navegadorSessionId = data.id_session
          return `Navegando a: ${url}`
        } catch (err) {
          console.error('Error en /navegador_ir_url:', err)
        }
      },
    })

    register({
      name: '/navegador_configurar_headless',
      category: 'Navegador',
      description: 'Cambia el modo headless del navegador (0 = visible, 1 = headless). Si hay sesión activa, la reinicia.',
      usage: '/navegador_configurar_headless --mode=&lt;0|1&gt;',
      autocomplete(args, cmdStore) {
        const usedFlags = getUsedFlags(args)
        const modeInUse = usedFlags.includes('--mode=') || usedFlags.includes('--mode')
        if (modeInUse) {
          const modeArg = args.find(a => a.startsWith('--mode='))
          const val = modeArg ? modeArg.slice('--mode='.length) : ''
          if (val === '0' || val === '1') {
            cmdStore.hideAutocomplete()
          } else {
            const filtered = ['0', '1'].filter(v => v.startsWith(val))
            if (filtered.length > 0) {
              cmdStore.showAutocomplete(filtered.map(v => ({ display: v === '0' ? '0 (visible)' : '1 (headless)', value: `--mode=${v}` })))
            } else {
              cmdStore.hideAutocomplete()
            }
          }
        } else {
          cmdStore.showAutocomplete(['--mode='])
        }
      },
      async execute(args, { cmdStore, chatStore, sessionId }) {
        const { params, errors } = parseCommandArgs(args, { mode: { required: true } })
        if (errors.length > 0) {
          console.error('Error en /navegador_configurar_headless:', errors.join('. '))
          return
        }
        const val = params.mode
        if (val !== '0' && val !== '1') {
          console.error('Error en /navegador_configurar_headless: use --mode=0 (visible) o --mode=1 (headless)')
          return
        }
        try {
          const res = await navegadorFetch('set_headless', { headless: val }, sessionId)
          const data = await res.json()
          if (data.error) {
            console.error('Error en /navegador_configurar_headless:', data.error)
            return `Error: ${data.error}`
          }
          if (data.id_session) browserStore.navegadorSessionId = data.id_session
          return `Headless ${val === '1' ? 'activado' : 'desactivado'}`
        } catch (err) {
          console.error('Error en /navegador_configurar_headless:', err)
        }
      },
    })

    register({
      name: '/navegador_finalizar',
      category: 'Navegador',
      description: 'Finaliza la sesión de navegador activa. Si no hay sesión iniciada, muestra error.',
      usage: '/navegador_finalizar',
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!browserStore.navegadorSessionId) {
          console.error('Error en /navegador_finalizar: no hay sesión de navegador activa')
          return 'Error: No hay sesión de navegador activa. Usá /navegador_iniciar primero.'
        }
        try {
          const res = await fetch('/api/navegador/finish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ id_session: browserStore.navegadorSessionId, sessionId }),
          })
          const data = await res.json()
          if (data.error) {
            console.error('Error en /navegador_finalizar:', data.error)
            return `Error: ${data.error}`
          }
          browserStore.navegadorSessionId = null
          return 'Sesión de navegador finalizada.'
        } catch (err) {
          console.error('Error en /navegador_finalizar:', err)
        }
      },
    })

    register({
      name: '/dev_opencode_finalizar',
      category: 'Desarrollo',
      description: 'Finaliza la sesión OpenCode activa.',
      usage: '/dev_opencode_finalizar',
      async execute(args, { cmdStore, chatStore, sessionId }) {
        try {
          await fetch('/api/opencode/finish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ ocSessionId: ocStore.ocSessionId, sessionId }),
          })
        } catch (err) {
          console.error('Error en /dev_opencode_finalizar:', err)
        }
        ocStore.finish()

        try {
          const sessionRes = await fetch(`/api/proyecto/session/${chatStore.activeSessionId}`, { credentials: 'include' })
          const sessionData = await sessionRes.json()
          if (sessionData.proyectoId) {
            const auth = useAuthStore()
            const consoleVars = ['NAVEGADOR_CONSOLE_ERRORS', 'NAVEGADOR_CONSOLE_WARNS', 'NAVEGADOR_CONSOLE_LOGS', 'NAVEGADOR_NETWORK_ERRORS']
            for (const varKey of consoleVars) {
              try {
                await wsClient.send('proyectoVarActualizar', {
                  sessionToken: auth.getSessionToken(),
                  proyectoId: sessionData.proyectoId,
                  key: varKey,
                  value: '{}',
                })
              } catch (err) {
                console.error(`Error al limpiar ${varKey}:`, err.message)
              }
            }
          }
        } catch (err) {
          console.error('Error al limpiar variables de consola:', err.message)
        }

        return 'Sesión OpenCode finalizada.'
      },
    })

    register({
      name: '/chat_set_proyecto',
      category: 'Proyecto',
      description: 'Asigna un proyecto a la sesión actual. Sin --id muestra un selector de proyectos del workspace de la sesión.',
      usage: '/chat_set_proyecto [--id=&lt;id_proyecto&gt;]',
        async autocomplete(args, cmdStore) {
          const usedFlags = getUsedFlags(args)
          const idInUse = usedFlags.includes('--id=') || usedFlags.includes('--id')
          if (idInUse) {
            const idArg = args.find(a => a.startsWith('--id='))
            const val = idArg ? idArg.slice('--id='.length) : ''
            try {
              const res = await fetch('/api/proyecto', { credentials: 'include' })
              const data = await res.json()
              if (data.proyectos) {
                let filtered = data.proyectos
                const activeSession = chatStore.sessions.find(s => Number(s.id) === Number(chatStore.activeSessionId))
                const sessionWsId = activeSession?.workspace_id
                if (sessionWsId) {
                  filtered = filtered.filter(p => Number(p.workspace_id) === Number(sessionWsId))
                }
                const prefix = val.toLowerCase()
                filtered = filtered.filter(p => p.id.toLowerCase().includes(prefix))
                if (val && filtered.length === 1 && filtered[0].id === val) {
                  cmdStore.hideAutocomplete()
                } else {
                  cmdStore.showAutocomplete(filtered.map(p => ({ display: p.id, value: `--id=${p.id}` })))
                }
              }
            } catch (err) {
              console.error('Error en autocomplete de /chat_set_proyecto:', err)
            }
          } else {
            cmdStore.showAutocomplete(['--id='])
          }
        },
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /chat_set_proyecto: no hay sesión de chat activa')
          return
        }
        const { params } = parseCommandArgs(args, { id: { required: false } })
        const proyectoId = params.id
        if (!proyectoId) {
          const session = chatStore.sessions.find(s => Number(s.id) === Number(sessionId))
          if (!session || !session.workspace_id) {
            return 'Error: La sesión no tiene un espacio de trabajo asignado. Seleccioná un workspace primero con el selector de la sesión o con /chat_set_workspace.'
          }
          try {
            const res = await fetch('/api/proyecto', { credentials: 'include' })
            const data = await res.json()
            let proyectos = data.proyectos || []
            proyectos = proyectos.filter(p => Number(p.workspace_id) === Number(session.workspace_id))
            if (proyectos.length === 0) {
              return 'No hay proyectos disponibles en este espacio de trabajo. Podés crear uno con /redmine_crear_proyecto o importarlos con /redmine_importar_proyectos.'
            }
            const options = proyectos.map(p => ({
              label: `${p.id} — ${p.descripcion || ''}`,
              value: p.id,
            }))
            chatStore.pushMessage({
              role: 'opencode_control',
              controlData: {
                controlId: 'chsetproj-' + Date.now(),
                controlType: 'select',
                stepType: 'chat_set_proyecto',
                question: 'Selecciona un proyecto:',
                options,
                placeholder: 'Selecciona proyecto...',
              },
              _key: 'ctrl-chsetproj-' + Date.now(),
            })
          } catch (err) {
            console.error('Error al obtener proyectos:', err)
            return 'Error al obtener proyectos.'
          }
          return
        }
        try {
          const res = await fetch('/api/proyecto/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ sessionId, proyectoId, cwd: cmdStore.currentDir || undefined }),
          })
          const data = await res.json()
          if (data.success) {
            if (data.workspaceIds) {
              wsStore.selectedIds = data.workspaceIds
              auth.setWorkspaceIds(data.workspaceIds)
            }
            await chatStore.loadSessions()
            return `Proyecto "${proyectoId}" seleccionado.`
          }
          return `Error: ${data.error}`
        } catch (err) {
          console.error('Error en /chat_set_proyecto:', err)
        }
      },
    })

    register({
      name: '/chat_get_proyecto',
      category: 'Proyecto',
      description: 'Muestra el ID del proyecto asignado a la sesión actual.',
      usage: '/chat_get_proyecto',
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /chat_get_proyecto: no hay sesión de chat activa')
          return
        }
        try {
          const res = await fetch(`/api/proyecto/session/${sessionId}`, { credentials: 'include' })
          const data = await res.json()
          return data.proyectoId ? `Proyecto actual: ${data.proyectoId}` : 'No hay proyecto asignado a esta sesión.'
        } catch (err) {
          console.error('Error en /chat_get_proyecto:', err)
        }
      },
    })

    register({
      name: '/chat_set_repositorio',
      category: 'Proyecto',
      description: 'Asigna una URL de repositorio GitHub al proyecto actual de la sesión.',
      usage: '/chat_set_repositorio --url=<url>',
      async autocomplete(args, cmdStore) {
        const usedFlags = getUsedFlags(args)
        const suggestions = ['--url='].filter(f => !usedFlags.includes(f))
        if (suggestions.length > 0) {
          cmdStore.showAutocomplete(suggestions)
        } else {
          cmdStore.hideAutocomplete()
        }
      },
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /chat_set_repositorio: no hay sesión de chat activa')
          return
        }
        const session = chatStore.sessions.find(s => s.id === sessionId)
        const proyectoId = session?.proyecto_id
        if (!proyectoId) {
          return 'No hay proyecto asignado a esta sesión. Use /chat_set_proyecto primero.'
        }
        const urlArg = args.find(a => a.startsWith('--url='))
        if (!urlArg) {
          return 'Uso: /chat_set_repositorio --url=<url>'
        }
        const url_github = urlArg.slice('--url='.length)
        if (!url_github) {
          return 'La URL no puede estar vacía.'
        }
        try {
          const res = await fetch('/api/proyecto/repositorio', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ proyectoId, url_github }),
          })
          const data = await res.json()
          if (data.success) {
            return `URL de repositorio configurada para "${proyectoId}": ${url_github}`
          }
          return `Error: ${data.error}`
        } catch (err) {
          console.error('Error en /chat_set_repositorio:', err)
        }
      },
    })

    register({
      name: '/chat_get_repositorio_url',
      category: 'Proyecto',
      description: 'Muestra la URL del repositorio configurada para el proyecto actual.',
      usage: '/chat_get_repositorio_url',
      async execute(args, { cmdStore, chatStore, sessionId }) {
        if (!sessionId) {
          console.error('Error en /chat_get_repositorio_url: no hay sesión de chat activa')
          return
        }
        const session = chatStore.sessions.find(s => s.id === sessionId)
        const proyectoId = session?.proyecto_id
        if (!proyectoId) {
          return 'No hay proyecto asignado a esta sesión. Use /chat_set_proyecto primero.'
        }
        try {
          const res = await fetch(`/api/proyecto/repositorio/${encodeURIComponent(proyectoId)}`, { credentials: 'include' })
          const data = await res.json()
          if (data.url_github) {
            return `URL del repositorio de "${proyectoId}": ${data.url_github}`
          }
          return `No hay URL de repositorio configurada para "${proyectoId}".`
        } catch (err) {
          console.error('Error en /chat_get_repositorio_url:', err)
        }
      },
    })

    function openCommandBar() {
      ui.commandBarVisible = true
    }

    function openSettings() {
      mostrar_modal(SettingsView, 'Configuración', {}, { size: 'full' })
    }

    function openWorkspaceSwitcher() {
      mostrar_modal(WorkspaceSwitcherModal, 'Espacios de Trabajo', {})
    }

    let dropdownInstance = null

    function initDropdown() {
      nextTick(() => {
        // En móvil no existe el menú de usuario: lo cubre el menú general (data-api de Bootstrap).
        if (isMobile.value) return
        const el = userMenuDropdown.value
        if (!el) {
          console.error('Topbar: dropdown container no encontrado')
          return
        }
        const toggleBtn = el.querySelector('[data-bs-toggle="dropdown"]')
        if (!toggleBtn) {
          console.error('Topbar: dropdown toggle no encontrado')
          return
        }
        if (dropdownInstance) dropdownInstance.dispose()
        try {
          dropdownInstance = new Dropdown(toggleBtn)
        } catch (err) {
          console.error('Topbar: error al crear Dropdown:', err)
        }
      })
    }

    onMounted(() => {
      cmdStore.loadLastDirectory()
      wsStore.loadWorkspaces()
      initDropdown()
      ui.loadLayoutPrefs()
    })
    watch(isMobile, initDropdown)

    function logout() {
      auth.logout()
      router.push('/')
    }

    return { user, ui, isMobile, mobileTitle, workspaceNames, logout, openCommandBar, openSettings, openWorkspaceSwitcher, selectedWorkspaces, workspaceBadgeStyle, userMenuDropdown }
  },
}
</script>

<style scoped>
nav.navbar::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: #75AADB;
  pointer-events: none;
}
</style>

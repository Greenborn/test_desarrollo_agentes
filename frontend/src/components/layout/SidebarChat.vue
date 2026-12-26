<template>
  <div v-if="isMobile && !sidebarHidden" class="mobile-backdrop mobile-backdrop-fixed" @click="closeMobilePanel"></div>
  <div
    ref="rootRef"
    class="sidebar-chat d-flex flex-column h-100 bg-dark"
    :class="isMobile
      ? { 'mobile-drawer': true, open: !sidebarHidden }
      : { collapsed: sidebarHidden, transitioning: sidebarTransitioning }"
    :style="sidebarStyle"
  >
    <TabBar
      :tabs="ctl.localTabs.value"
      :active="ctl.activeTab.value"
      @select="selectChatTab"
      @reorder="ctl.reorder"
    />
    <div v-if="tab === 'chats'" class="d-flex flex-column flex-grow-1" style="min-height: 0;">
    <div class="d-flex align-items-center gap-2 mb-2 flex-shrink-0">
      <button class="btn btn-sm flex-shrink-0 btn-argentina" @click="createSession" :disabled="creating" style="flex:1;">
        {{ creating ? 'Creando...' : '＋ Nuevo chat' }}
      </button>
      <label class="session-nav-toggle" title="Barra flotante de sesiones">
        <input type="checkbox" v-model="sessionNavEnabled" />
        <span class="toggle-slider"></span>
      </label>
    </div>
    <div class="overflow-y-auto flex-grow-1" style="min-height: 0;">
      <div class="list-group list-group-flush" style="min-height: 0;">
        <button
          v-for="s in filteredSessions"
          :key="s.id"
          class="list-group-item list-group-item-action py-2 px-2 small d-flex justify-content-between align-items-center"
          :class="[{ active: s.id === activeSessionId }, ticketPriorityClass(s.priority_id)]"
          :title="sessionTooltip(s)"
          @click="selectSession(s.id)"
          @contextmenu.prevent="onSessionContextMenu($event, s)"
        >
          <div class="session-icon" :style="sessionIconStyle(s)">
            <span v-if="pendingNotifications[s.id]" class="session-icon-notif" title="Novedades pendientes"></span>
            <a v-if="s.id_ticket_redmine"
               class="session-icon-ticket"
               :href="`${s.session_redmine_url || redmineUrl}/issues/${s.id_ticket_redmine}`"
               target="_blank" rel="noopener noreferrer"
               @click.stop
               title="Abrir ticket en Redmine">#{{ s.id_ticket_redmine }}</a>
            <span class="session-icon-led" :class="getSessionStatus(s.id)"></span>
            <span class="session-icon-tled" :class="{ active: chat._hasTerminal(s.id) }"></span>
          </div>
          <div class="d-flex flex-column flex-grow-1 min-width-0">
            <span class="text-truncate">{{ s.title }}</span>
            <span class="text-muted" style="font-size: var(--fs-xs); line-height: 1.2;">{{ formatDate(s.updated_at) }}</span>
          </div>
          <div class="d-flex flex-column gap-1">
            <span v-if="showWorkspaceBadges && workspaceMap[s.workspace_id]"
                  class="workspace-badge"
                  :style="workspaceBadgeStyle(workspaceMap[s.workspace_id])"
                  title="Espacio de trabajo">{{ workspaceMap[s.workspace_id].name }}</span>
            <span v-if="s.proyecto_id"
                  class="project-badge"
                  title="Proyecto">{{ s.proyecto_id }}</span>
          </div>
          <span
            class="archive-btn"
            @click.stop="archiveSession(s.id)"
            title="Archivar"
          >&#128451;</span>
          <span
            class="delete-btn"
            @click.stop="confirmarEliminarSesion(s)"
            title="Eliminar conversación"
          >&times;</span>
          <span
            class="row-menu-btn"
            role="button"
            aria-label="Acciones de la conversación"
            title="Acciones"
            @click.stop="onRowMenuClick($event, s)"
          >&#8942;</span>
        </button>
      </div>
    </div>
    </div>
    <div v-if="tab === 'archived'" class="d-flex flex-column flex-grow-1" style="min-height: 0;">
      <div class="overflow-y-auto flex-grow-1" style="min-height: 0;">
        <div class="list-group list-group-flush" style="min-height: 0;">
          <button
            v-for="s in filteredArchivedSessions"
            :key="s.id"
            class="list-group-item list-group-item-action py-2 px-2 small d-flex justify-content-between align-items-center"
            :class="[{ active: s.id === activeSessionId }, ticketPriorityClass(s.priority_id)]"
            :title="sessionTooltip(s)"
            @click="selectSession(s.id)"
            @contextmenu.prevent="onSessionContextMenu($event, s)"
          >
            <div class="session-icon" :style="sessionIconStyle(s)">
              <a v-if="s.id_ticket_redmine"
                 class="session-icon-ticket"
                 :href="`${s.session_redmine_url || redmineUrl}/issues/${s.id_ticket_redmine}`"
                 target="_blank" rel="noopener noreferrer"
                 @click.stop
                 title="Abrir ticket en Redmine">#{{ s.id_ticket_redmine }}</a>
              <span class="session-icon-led archived"></span>
              <span class="session-icon-tled" :class="{ active: chat._hasTerminal(s.id) }"></span>
            </div>
            <div class="d-flex flex-column flex-grow-1 min-width-0">
              <span class="text-truncate">{{ s.title }}</span>
              <span class="text-muted" style="font-size: var(--fs-xs); line-height: 1.2;">{{ formatDate(s.updated_at) }}</span>
            </div>
            <div class="d-flex flex-column gap-1">
              <span v-if="showWorkspaceBadges && workspaceMap[s.workspace_id]"
                    class="workspace-badge"
                    :style="workspaceBadgeStyle(workspaceMap[s.workspace_id])"
                    title="Espacio de trabajo">{{ workspaceMap[s.workspace_id].name }}</span>
              <span v-if="s.proyecto_id"
                    class="project-badge"
                    title="Proyecto">{{ s.proyecto_id }}</span>
            </div>
            <span
              class="unarchive-btn"
              @click.stop="unarchiveSession(s.id)"
              title="Desarchivar"
            >&#128194;</span>
            <span
              class="delete-btn"
              @click.stop="confirmarEliminarSesion(s)"
              title="Eliminar conversación"
            >&times;</span>
            <span
              class="row-menu-btn"
              role="button"
              aria-label="Acciones de la conversación"
              title="Acciones"
              @click.stop="onRowMenuClick($event, s)"
            >&#8942;</span>
          </button>
        </div>
      </div>
    </div>
    <ServiciosPanel v-if="tab === 'servicios'" class="flex-grow-1" style="min-height: 0;" />
    <component :is="activeRegistryChatComponent" v-if="activeRegistryChatComponent" class="flex-grow-1" style="min-height: 0;" />
    <div v-if="!isMobile && !isTablet" class="sidebar-resize-handle drag-handle drag-handle-col" @pointerdown="onResizeStart">
      <div class="sidebar-resize-handle-bar"></div>
    </div>
  </div>
  <!-- Barra de sesiones: se teletransporta a la última fila del dashboard para restar alto en vez de tapar. -->
  <Teleport defer to="#session-nav-slot">
  <div v-if="sessionNavEnabled && filteredSessions.length && !mobilePanel" class="session-nav-bar">
    <button
      v-for="s in filteredSessions"
      :key="s.id"
      class="session-nav-btn"
      :class="{ active: s.id === activeSessionId }"
      :title="s.title || `Sesión #${s.id}`"
      @click="selectSession(s.id)"
    >
      <div class="session-nav-icon" :style="navIconStyle(s)">
        <span v-if="s.id_ticket_redmine" class="session-nav-ticket">#{{ s.id_ticket_redmine }}</span>
<span class="session-nav-led" :class="getSessionStatus(s.id)"></span>
          <span class="session-nav-tled" :class="{ active: chat._hasTerminal(s.id) }"></span>
        </div>
    </button>
  </div>
  </Teleport>
    <div v-if="ctxMenu.show" class="context-menu-backdrop" @click="closeSessionCtxMenu" @contextmenu.prevent="closeSessionCtxMenu"></div>
    <div v-if="ctxMenu.show" ref="menuRef" class="context-menu" :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }" @click.stop>
    <div v-if="tab === 'chats'" class="context-menu-item" @click="archiveFromCtxMenu">&#128451; Archivar</div>
    <div v-if="tab === 'archived'" class="context-menu-item" @click="unarchiveFromCtxMenu">&#128194; Desarchivar</div>
    <div class="context-menu-item" @click="cloneFromCtxMenu">&#128203; Clonar sesión</div>
    <div class="context-menu-item" @click="copyPathFromCtxMenu">&#128279; Copiar path</div>
    <div class="context-menu-divider"></div>
    <div class="context-menu-item text-danger" @click="deleteFromCtxMenu">&times; Eliminar</div>
  </div>
</template>

<script>
import { computed, watch, ref, reactive, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { TabBar, useTabController } from '@greenborn/vue-greenborn-panels'
import { useChatStore } from '../../stores/chat.js'
import { useCommandStore } from '../../stores/command.js'
import { useUiStore } from '../../stores/ui.js'
import { useSettingsStore } from '../../stores/settings.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { contrastTextColor } from '../../utils/color.js'
import { copyToClipboard } from '../../utils/clipboard.js'
import ServiciosPanel from '../services/ServiciosPanel.vue'
import { useModuleRegistry } from '../../composables/useModuleRegistry.js'
import { useTabBarScroll } from '../../composables/useTabBarScroll.js'
import { useViewport } from '../../composables/useViewport.js'
import { adjustContextMenuPosition } from '../../utils/contextMenu.js'
import { useDragResize } from '../../composables/useDragResize.js'

export default {
  components: { ServiciosPanel, TabBar },
  setup() {
    const rootRef = ref(null)
    useTabBarScroll(rootRef)

    const chat = useChatStore()
    const cmd = useCommandStore()
    const ui = useUiStore()
    const settings = useSettingsStore()
    const ws = useWorkspaceStore()
    const { mostrar_alerta, mostrar_confirm } = useModal()
    const { sessions, archivedSessions, activeSessionId, creating, sessionStatus, pendingNotifications } = storeToRefs(chat)
    const { sidebarWidth, sidebarHidden, effectiveSidebarWidth, centralPanelHidden, sidebarWidthPct, rightPanelHidden, sidebarChatTabOrder, mobilePanel } = storeToRefs(ui)
    const { isMobile, isTablet } = useViewport()

    function closeMobilePanel() {
      mobilePanel.value = null
    }
    const { redmineUrl } = storeToRefs(settings)
    const { workspaces, selectedIds } = storeToRefs(ws)
    const { sidebarChatTabs } = useModuleRegistry()

    const builtInChatTabs = [
      { id: 'chats', label: 'Chats', priority: 10 },
      { id: 'servicios', label: 'Servicios', priority: 20 },
      { id: 'archived', label: 'Archivados', priority: 30 },
    ]

    function saveTabOrder(ids) {
      sidebarChatTabOrder.value = ids
      ui.saveLayoutPrefs()
    }

    function restoreTab() {
      const prefs = chat.getSessionPrefs(chat.activeSessionId)
      return prefs?.sidebarChatTab || 'chats'
    }

    const ctl = useTabController({
      slotTabs: sidebarChatTabs,
      builtinTabs: builtInChatTabs,
      savedOrder: sidebarChatTabOrder,
      persistOrder: saveTabOrder,
      initialTab: 'chats',
      restoreTab,
    })

    const tab = computed(() => ctl.activeTab.value)

    function selectChatTab(val) {
      ctl.select(val)
      chat.saveSessionTabPref(chat.activeSessionId, val)
      if (val === 'archived') {
        chat.loadArchivedSessions()
      }
    }

    watch([activeSessionId, () => chat.prefsRevision], () => {
      if (!activeSessionId.value) { ctl.activeTab.value = 'chats'; return }
      ctl.activeTab.value = restoreTab()
    })
    const activeRegistryChatComponent = computed(() => {
      if (!sidebarChatTabs) return null
      const found = sidebarChatTabs.find(t => t.id === tab.value)
      return found ? found.component : null
    })

    const sessionNavEnabled = ref(false)

    async function loadSessionNavPref() {
      try {
        const { settingGet } = await import('../../services/settingService.js')
        const data = await settingGet('session_nav_enabled')
        if (data.value !== null) sessionNavEnabled.value = data.value === 'true'
      } catch (err) {
        console.error('Error loading session nav pref:', err)
      }
    }
    loadSessionNavPref()

    watch(sessionNavEnabled, async (val) => {
      try {
        const { settingSet } = await import('../../services/settingService.js')
        await settingSet('session_nav_enabled', String(val))
      } catch (err) {
        console.error('Error saving session nav pref:', err)
      }
    })

    const ctxMenu = reactive({ show: false, x: 0, y: 0, session: null })
    const menuRef = ref(null)

    function onSessionContextMenu(e, session) {
      ctxMenu.show = true
      ctxMenu.x = e.clientX
      ctxMenu.y = e.clientY
      ctxMenu.session = session
      nextTick(() => {
        if (menuRef.value) {
          const adjusted = adjustContextMenuPosition(menuRef.value, ctxMenu.x, ctxMenu.y)
          ctxMenu.x = adjusted.x
          ctxMenu.y = adjusted.y
        }
      })
    }

    // Botón «⋮» (táctil): abre el mismo menú contextual junto al botón.
    function onRowMenuClick(e, session) {
      const rect = e.currentTarget.getBoundingClientRect()
      onSessionContextMenu({ clientX: rect.right, clientY: rect.bottom }, session)
    }

    function closeSessionCtxMenu() {
      ctxMenu.show = false
      ctxMenu.session = null
    }

    function archiveFromCtxMenu() {
      const session = ctxMenu.session
      closeSessionCtxMenu()
      if (session) chat.archiveSession(session.id)
    }

    function unarchiveFromCtxMenu() {
      const session = ctxMenu.session
      closeSessionCtxMenu()
      if (session) chat.unarchiveSession(session.id)
    }

    async function cloneFromCtxMenu() {
      const session = ctxMenu.session
      closeSessionCtxMenu()
      if (session) {
        const cloned = await chat.cloneSession(session.id)
        if (cloned) {
          chat.loadMessages(cloned.id)
        } else {
          mostrar_alerta('No se pudo clonar la sesión. Consulta la consola para más detalles.')
        }
      }
    }

    function confirmarEliminarSesion(session) {
      const nombre = session.title ? session.title : `Sesión #${session.id}`
      mostrar_confirm({
        title: 'Eliminar conversación',
        text: `Se eliminará "${nombre}".\n¿Continuar?`,
        texto_plano: true,
        severity_confirmar: 'danger',
        confirmar_accion: () => chat.deleteSession(session.id),
      })
    }

    function deleteFromCtxMenu() {
      const session = ctxMenu.session
      closeSessionCtxMenu()
      if (session) confirmarEliminarSesion(session)
    }

    function copyPathFromCtxMenu() {
      const session = ctxMenu.session
      closeSessionCtxMenu()
      if (!session) return
      const path = session.cwd || session.session_path || ''
      if (!path) {
        mostrar_alerta('La sesión no tiene un path asociado.')
        return
      }
      copyToClipboard(path).then(() => {
        mostrar_alerta(`Path copiado: ${path}`)
      }).catch((err) => {
        console.error('Error copiando path al portapapeles:', err)
        mostrar_alerta('No se pudo copiar el path.')
      })
    }

    const showWorkspaceBadges = computed(() => selectedIds.value.length > 1)
    const workspaceMap = computed(() => {
      const map = {}
      for (const w of workspaces.value) {
        map[w.id] = { name: w.name, color: w.color || '#75AADB' }
      }
      return map
    })

    function workspaceBadgeStyle(ws) {
      if (!ws || !ws.color) return {}
      return { backgroundColor: ws.color, color: contrastTextColor(ws.color) }
    }

    function sessionIconStyle(s) {
      const color = s.proyecto_color || '#374151'
      return { backgroundColor: color }
    }

    function navIconStyle(s) {
      const color = s.proyecto_color || '#374151'
      return { backgroundColor: color }
    }

    const sidebarTransitioning = ref(false)
    let transitionTimer = null

    const sidebarStyle = computed(() => {
      // En móvil el ancho lo define el cajón: se ignora el guardado.
      if (isMobile.value || sidebarHidden.value) return {}
      if (centralPanelHidden.value) {
        // En tablet el panel derecho es una capa: no ocupa ancho.
        if (rightPanelHidden.value || isTablet.value) {
          return { flex: '1 1 100%', minWidth: '5vw' }
        }
        return { flex: `0 0 ${sidebarWidthPct.value}%`, minWidth: '5vw' }
      }
      return { width: effectiveSidebarWidth.value + 'px', minWidth: effectiveSidebarWidth.value + 'px' }
    })

    const filteredSessions = computed(() => sessions.value)

    const filteredArchivedSessions = computed(() => archivedSessions.value)

    function formatDate(dateStr) {
      if (!dateStr) return ''
      const d = new Date(dateStr)
      return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
    }

    function sessionTooltip(s) {
      const lines = []
      if (s.proyecto_descripcion) {
        lines.push(`Proyecto: ${s.proyecto_descripcion}`)
      } else if (s.proyecto_id) {
        lines.push(`Proyecto: ${s.proyecto_id}`)
      }
      if (s.id_ticket_redmine) {
        lines.push(`Ticket: #${s.id_ticket_redmine}`)
      }
      if (s.cwd) {
        lines.push(`Directorio: ${s.cwd}`)
      }
      return lines.length ? lines.join('\n') : ''
    }

    function createSession() {
      chat.createSession()
    }

    function selectSession(id) {
      const s = chat.sessions.find((s) => s.id === id) || chat.archivedSessions.find((s) => s.id === id)
      if (s && s.cwd) cmd.currentDir = s.cwd
      chat.loadMessages(id)
      // También al volver a elegir la sesión activa.
      closeMobilePanel()
      ctl.activeTab.value = s?.prefs?.sidebarChatTab || 'chats'
    }

    function ticketPriorityClass(priorityId) {
      if (!priorityId) return ''
      if (priorityId <= 1) return 'ticket-priority-low'
      if (priorityId === 2) return 'ticket-priority-normal'
      if (priorityId === 3) return 'ticket-priority-high'
      if (priorityId >= 5) return 'ticket-priority-immediate'
      if (priorityId >= 4) return 'ticket-priority-urgent'
      return ''
    }

    function getSessionStatus(id) {
      if (chat.ledAlert?.[id]) return 'alert'
      if (chat.ledFlash?.[id]) return 'flash'
      return sessionStatus.value[id] || 'idle'
    }

    let resizeHandle
    const onResizeStart = useDragResize({
      cursor: 'col-resize',
      onStart(e) {
        // En móvil no se redimensiona: no debe alterarse el tamaño guardado.
        if (ui.mobilePanel) return false
        sidebarTransitioning.value = false
        resizeHandle = e.currentTarget
      },
      onMove(e) {
        if (ui.centralPanelCollapsed) {
          const container = resizeHandle.closest('.sidebar-chat')?.parentElement
          const containerWidth = container ? container.getBoundingClientRect().width : window.innerWidth
          const pct = (e.clientX / containerWidth) * 100
          ui.setSidebarWidthPct(pct)
        } else {
          const { min, max } = ui.sidebarLimits
          sidebarWidth.value = Math.max(min, Math.min(max, e.clientX))
        }
      },
      onEnd() {
        ui.saveLayoutPrefs()
      },
    })

    watch(sidebarHidden, () => {
      if (transitionTimer) clearTimeout(transitionTimer)
      sidebarTransitioning.value = true
      transitionTimer = setTimeout(() => {
        sidebarTransitioning.value = false
        transitionTimer = null
      }, 300)
    })

    function archiveSession(id) {
      chat.archiveSession(id)
    }

    function unarchiveSession(id) {
      chat.unarchiveSession(id)
    }

    return {
      rootRef,
      isMobile,
      isTablet,
      mobilePanel,
      closeMobilePanel,
      tab,
      selectChatTab,
      chat,
      filteredSessions,
      filteredArchivedSessions,
      activeSessionId,
      creating,
      pendingNotifications,
      sidebarHidden,
      sidebarTransitioning,
      sidebarStyle,
      sessionTooltip,
      formatDate,
      redmineUrl,
      showWorkspaceBadges,
      workspaceMap,
      getSessionStatus,
      createSession,
      selectSession,
      ticketPriorityClass,
      onResizeStart,
      workspaceBadgeStyle,
      sessionIconStyle,
      navIconStyle,
      archiveSession,
      unarchiveSession,
      ctxMenu,
      menuRef,
      onSessionContextMenu,
      onRowMenuClick,
      closeSessionCtxMenu,
      archiveFromCtxMenu,
      unarchiveFromCtxMenu,
      cloneFromCtxMenu,
      copyPathFromCtxMenu,
      deleteFromCtxMenu,
      confirmarEliminarSesion,
      sessionNavEnabled,
      ctl,
      activeRegistryChatComponent,
    }
  },
}
</script>

<style scoped>
.tab-bar {
  border-bottom: 1px solid #374151;
  overflow: hidden;
  white-space: nowrap;
}
.tab-btn {
  background: none;
  border: none;
  color: #9ca3af;
  font-size: var(--fs-xs);
  padding: 4px 10px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: color 0.15s, border-color 0.15s;
}
.tab-btn:hover {
  color: #cbd5e1;
}
.tab-btn.active {
  color: #75AADB;
  border-bottom-color: #75AADB;
}
.tab-btn.dragging {
  opacity: 0.4;
}
.tab-btn.drag-over {
  border-bottom-color: #75AADB;
}
.sidebar-chat {
  position: relative;
  padding: 8px;
  border-right: 1px solid #374151;

}
.sidebar-chat.transitioning {
  transition: width 0.25s ease, min-width 0.25s ease, padding 0.25s ease, border 0.25s ease;
}
.sidebar-chat.collapsed {
  width: 0 !important;
  min-width: 0 !important;
  padding: 0;
  border: none;
  overflow: hidden;
}
.sidebar-chat.mobile-drawer {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  width: min(85vw, 320px);
  z-index: 1035;
  padding-top: calc(8px + env(safe-area-inset-top));
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
  padding-left: calc(8px + env(safe-area-inset-left));
  background: #1a1a2e;
  transform: translateX(-100%);
  visibility: hidden;
  transition: transform 0.25s ease, visibility 0.25s;
}
.sidebar-chat.mobile-drawer.open {
  transform: none;
  visibility: visible;
}
.sidebar-resize-handle {
  position: absolute;
  top: 0;
  right: -6px;
  width: 12px;
  height: 100%;
  cursor: col-resize;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sidebar-resize-handle:hover {
  background: rgba(117, 170, 219, 0.08);
}
.sidebar-resize-handle-bar {
  width: 3px;
  height: 36px;
  background: #374151;
  border-radius: 2px;
  pointer-events: none;
  transition: background 0.15s;
}
.sidebar-resize-handle:hover .sidebar-resize-handle-bar {
  background: #75AADB;
}
.list-group-item {
  color: #e0e0e0;
  border-color: #374151;
  background-color: transparent;
}
.list-group-item:hover {
  background-color: #1a2744;
}
.list-group-item.active {
  border-color: #75AADB !important;
  border-width: 1.5px;
  color: #e0e0e0 !important;
  font-weight: 600;
}
.delete-btn {
  display: none;
  cursor: pointer;
  font-size: 1.2rem;
  line-height: 1;
  color: #e05a6b;
  padding: 0 4px;
  margin-left: 4px;
}
.list-group-item:hover .delete-btn {
  display: inline;
}
.archive-btn {
  display: none;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  color: #75AADB;
  padding: 0 4px;
  margin-left: 4px;
}
.list-group-item:hover .archive-btn {
  display: inline;
}
.unarchive-btn {
  display: none;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  color: #22c55e;
  padding: 0 4px;
  margin-left: 4px;
}
.list-group-item:hover .unarchive-btn {
  display: inline;
}
.session-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 2px;
  border-radius: 6px;
  flex-shrink: 0;
  margin-right: 8px;
  position: relative;
  gap: 1px;
}
.session-icon-led {
  display: block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1.5px solid #4b5563;
  background-color: #000;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}
.session-icon-led.idle {
  background-color: #000;
  border-color: #6b7280;
}
.session-icon-led.executing {
  background-color: #22c55e;
  border-color: #22c55e;
  box-shadow: 0 0 8px 1px #22c55e;
}
.session-icon-led.error {
  background-color: #ef4444;
  border-color: #ef4444;
  box-shadow: 0 0 8px 1px #ef4444;
}
.session-icon-led.flash {
  background-color: #22c55e;
  border-color: #22c55e;
  box-shadow: 0 0 8px 1px #22c55e;
}
.session-icon-led.alert {
  background-color: #eab308;
  border-color: #eab308;
  box-shadow: 0 0 8px 1px #eab308;
  animation: led-alert-blink 1s step-end infinite;
}
@keyframes led-alert-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
.session-icon-led.archived {
  background-color: #000;
  border-color: #4b5563;
  opacity: 0.6;
}
.session-icon-tled {
  display: block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1.5px solid #4b5563;
  background-color: #000;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}
.session-icon-tled.active {
  background-color: #00d4ff;
  border-color: #00d4ff;
  box-shadow: 0 0 10px 2px #00d4ff;
}
.session-icon-ticket {
  font-size: var(--fs-badge);
  font-weight: 700;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}
.session-icon-ticket:hover {
  filter: brightness(1.3);
  text-decoration: underline;
}
.session-icon-notif {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #75AADB;
  box-shadow: 0 0 6px #75AADB;
  animation: pulse-icon-dot 1.5s ease-in-out infinite;
}
@keyframes pulse-icon-dot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.8); }
}
.workspace-badge {
  display: inline-block;
  max-width: 72px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--fs-badge);
  font-weight: 600;
  border-radius: 3px;
  padding: 0 5px;
  margin-left: 4px;
  line-height: 1.5;
  flex-shrink: 0;
  white-space: nowrap;
}
.project-badge {
  display: inline-block;
  max-width: 72px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--fs-badge);
  font-weight: 600;
  border-radius: 3px;
  padding: 0 5px;
  margin-left: 4px;
  line-height: 1.5;
  flex-shrink: 0;
  white-space: nowrap;
  background-color: #2d3748;
  color: #a0aec0;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
}
.ticket-priority-low {
  border-left: 3px solid var(--priority-low-color, #6b7280) !important;
  background: color-mix(in srgb, var(--priority-low-color, #6b7280) 12%, transparent) !important;
}
.ticket-priority-normal {
  border-left: 3px solid var(--priority-normal-color, #3b82f6) !important;
  background: color-mix(in srgb, var(--priority-normal-color, #3b82f6) 12%, transparent) !important;
}
.ticket-priority-high {
  border-left: 3px solid var(--priority-high-color, #eab308) !important;
  background: color-mix(in srgb, var(--priority-high-color, #eab308) 12%, transparent) !important;
}
.ticket-priority-urgent {
  border-left: 3px solid var(--priority-urgent-color, #ef4444) !important;
  background: color-mix(in srgb, var(--priority-urgent-color, #ef4444) 12%, transparent) !important;
}
.ticket-priority-immediate {
  border-left: 3px solid var(--priority-immediate-color, #ef4444) !important;
  border-left-width: 4px !important;
  background: color-mix(in srgb, var(--priority-immediate-color, #ef4444) 18%, transparent) !important;
}

.session-nav-toggle {
  position: relative;
  display: inline-block;
  width: 32px;
  height: 18px;
  flex-shrink: 0;
  cursor: pointer;
}
.session-nav-toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}
.toggle-slider {
  position: absolute;
  inset: 0;
  background-color: #374151;
  border-radius: 9px;
  transition: background-color 0.2s;
}
.toggle-slider::before {
  content: '';
  position: absolute;
  width: 14px;
  height: 14px;
  left: 2px;
  top: 2px;
  background-color: #9ca3af;
  border-radius: 50%;
  transition: transform 0.2s, background-color 0.2s;
}
.session-nav-toggle input:checked + .toggle-slider {
  background-color: #75AADB;
}
.session-nav-toggle input:checked + .toggle-slider::before {
  transform: translateX(14px);
  background-color: #fff;
}

.session-nav-bar {
  display: flex;
  align-items: center;
  /* flex-start + márgenes automáticos: centra si entra y no deja elementos inaccesibles si desborda. */
  justify-content: flex-start;
  gap: 4px;
  padding: 6px 12px;
  background: rgba(17, 24, 39, 0.92);
  border-top: 1px solid #374151;
  overflow-x: auto;
  backdrop-filter: blur(6px);
}
.session-nav-btn {
  flex-shrink: 0;
  min-width: 36px;
  height: 36px;
  border-radius: 6px;
  border: 1px solid #374151;
  background: #1f2937;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s;
  padding: 0;
}
.session-nav-btn:first-child {
  margin-left: auto;
}
.session-nav-btn:last-child {
  margin-right: auto;
}
.session-nav-btn:hover {
  border-color: #75AADB;
}
.session-nav-btn.active {
  border-color: #75AADB;
}
.session-nav-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 28px;
  padding: 0 2px;
  border-radius: 4px;
  gap: 1px;
}
.session-nav-ticket {
  font-size: var(--fs-badge);
  font-weight: 700;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}
.session-nav-ticket:hover {
  filter: brightness(1.3);
  text-decoration: underline;
}
.session-nav-led {
  display: block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1.5px solid #4b5563;
  background-color: #000;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}
.session-nav-led.idle {
  background-color: #000;
  border-color: #6b7280;
}
.session-nav-led.executing {
  background-color: #22c55e;
  border-color: #22c55e;
  box-shadow: 0 0 6px 1px #22c55e;
}
.session-nav-led.error {
  background-color: #ef4444;
  border-color: #ef4444;
  box-shadow: 0 0 6px 1px #ef4444;
}
.session-nav-led.flash {
  background-color: #22c55e;
  border-color: #22c55e;
  box-shadow: 0 0 6px 1px #22c55e;
}
.session-nav-led.alert {
  background-color: #eab308;
  border-color: #eab308;
  box-shadow: 0 0 6px 1px #eab308;
  animation: led-alert-blink 1s step-end infinite;
}
.session-nav-led.archived {
  background-color: #000;
  border-color: #4b5563;
  opacity: 0.6;
}
.session-nav-tled {
  display: block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1.5px solid #4b5563;
  background-color: #000;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}
.session-nav-tled.active {
  background-color: #00d4ff;
  border-color: #00d4ff;
  box-shadow: 0 0 8px 2px #00d4ff;
}
.context-menu-backdrop {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  z-index: 1040;
}
.context-menu {
  position: fixed;
  z-index: 1050;
  background: #1a2744;
  border: 1px solid #75AADB;
  border-radius: 6px;
  padding: 4px 0;
  min-width: 180px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.4);
}
.context-menu-item {
  padding: 8px 16px;
  cursor: pointer;
  font-size: 0.875rem;
  color: #e0e0e0;
}
.context-menu-item:hover {
  background: #1a2a4e;
}
.context-menu-item.text-danger {
  color: #f87171;
}
.context-menu-item.text-danger:hover {
  background: rgba(248, 113, 113, 0.12);
}
.context-menu-divider {
  height: 1px;
  background: #374151;
  margin: 4px 0;
}
.row-menu-btn {
  display: none;
}
/* Táctil: no depende del hover, las acciones se abren con «⋮». */
@media (pointer: coarse) {
  .list-group-item .archive-btn,
  .list-group-item .unarchive-btn,
  .list-group-item .delete-btn {
    display: none;
  }
  .row-menu-btn {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    margin: -4px -4px -4px 4px;
    font-size: 1.3rem;
    color: #9ca3af;
    cursor: pointer;
  }
  .context-menu-item {
    display: flex;
    align-items: center;
    min-height: 44px;
  }
}
@media (pointer: coarse) {
  .session-nav-toggle {
    width: 44px;
    height: 44px;
  }
  /* El interruptor mantiene su tamaño visible, centrado en el área táctil. */
  .toggle-slider {
    inset: 13px 6px;
  }
  .session-nav-btn {
    min-width: 44px;
    height: 44px;
  }
}
@media (max-height: 500px) and (pointer: coarse) {
  .session-nav-bar {
    padding-top: 2px;
    padding-bottom: 2px;
  }
}
</style>

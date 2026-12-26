<template>
  <div class="d-flex flex-column app-viewport">
    <Topbar />
    <div ref="bodyRef" class="dashboard-body d-flex flex-column flex-grow-1">
    <GlobalCommandBar />
    <div class="d-flex flex-grow-1 overflow-hidden" style="height: 0; min-height: 0;">
      <SidebarChat />
      <div v-if="!centralPanelHidden" class="d-flex flex-column flex-grow-1 overflow-hidden" style="min-width: 0;">
        <TicketDetail v-if="selectedTicket" class="flex-grow-1" />
        <ProjectDetail v-else-if="selectedProject" class="flex-grow-1" />
        <ChatWindow v-else class="flex-grow-1" />
      </div>
      <SidebarRight />
    </div>
    <div v-if="isMobile && !panelHidden" class="mobile-backdrop" @click="ui.togglePanel()"></div>
    <div
      class="bottom-panel"
      :class="{ collapsed: panelHidden, transitioning: isTransitioning, 'mobile-sheet': isMobile }"
      :style="bottomPanelStyle"
    >
      <div v-if="isMobile" class="mobile-panel-header">
        <span>Panel inferior</span>
        <button type="button" class="mobile-panel-close" aria-label="Cerrar panel inferior" @click="ui.togglePanel()">&times;</button>
      </div>
      <div v-else class="panel-resize-handle drag-handle drag-handle-row" @pointerdown="startResize">
        <div class="panel-resize-handle-bar"></div>
      </div>
      <!-- En móvil no se monta mientras está cerrado: sus pestañas ya se desmontan al cambiar de una a otra. -->
      <DevInstancePanel v-if="!isMobile || !panelHidden" class="bottom-panel-content" />
    </div>
    </div>
    <div id="session-nav-slot" class="flex-shrink-0 min-w-0"></div>
  </div>
</template>

<script>
import { computed, onMounted, onUnmounted, watch, ref } from 'vue'
import { storeToRefs } from 'pinia'
import Topbar from '../components/layout/Topbar.vue'
import GlobalCommandBar from '../components/layout/GlobalCommandBar.vue'
import SidebarChat from '../components/layout/SidebarChat.vue'
import SidebarRight from '../components/layout/SidebarRight.vue'
import ChatWindow from '../components/chat/ChatWindow.vue'
import ProjectDetail from '../components/projects/ProjectDetail.vue'
import TicketDetail from '../components/tickets/TicketDetail.vue'
import DevInstancePanel from '../components/layout/DevInstancePanel.vue'
import { useAuthStore } from '../stores/auth.js'
import { useChatStore } from '../stores/chat.js'
import { useCommandStore } from '../stores/command.js'
import { useOpencodeStore } from '../stores/opencode.js'
import { useProjectStore } from '../stores/project.js'
import { useTicketStore } from '../stores/ticket.js'
import { useUiStore } from '../stores/ui.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useViewport } from '../composables/useViewport.js'
import { resetAllStores } from '../composables/useResetAllStores.js'
import { useDragResize } from '../composables/useDragResize.js'

export default {
  components: { Topbar, GlobalCommandBar, SidebarChat, SidebarRight, ChatWindow, ProjectDetail, TicketDetail, DevInstancePanel },
  setup() {
    const auth = useAuthStore()
    const chat = useChatStore()
    const cmd = useCommandStore()
    const projectStore = useProjectStore()
    const ticketStore = useTicketStore()
    const ui = useUiStore()
    const { panelHeight, panelHidden, effectivePanelHeight, centralPanelHidden, mobilePanel, dashboardBodyHeight } = storeToRefs(ui)
    const { selectedProject } = storeToRefs(projectStore)
    const { selectedTicket } = storeToRefs(ticketStore)

    const { isMobile } = useViewport()
    const bottomPanelStyle = computed(() => {
      // En móvil el alto de la hoja lo define el CSS.
      if (isMobile.value) return {}
      return { height: panelHidden.value ? '0' : effectivePanelHeight.value + 'px' }
    })

    const bodyRef = ref(null)
    const bodyObserver = new ResizeObserver((entries) => {
      dashboardBodyHeight.value = entries[0].contentRect.height
    })

    function onEscape(e) {
      if (e.key !== 'Escape' || !mobilePanel.value || e.defaultPrevented) return
      // Con un modal abierto o dentro de una terminal, Escape no pertenece al panel.
      if (document.querySelector('.gmm-overlay') || e.target.closest?.('.xterm')) return
      mobilePanel.value = null
    }

    // Elegir una sesión, un ticket o un proyecto cierra el panel móvil para mostrar el resultado.
    watch([() => chat.activeSessionId, selectedTicket, selectedProject], () => {
      mobilePanel.value = null
    })

    onMounted(() => {
      bodyObserver.observe(bodyRef.value)
      document.addEventListener('keydown', onEscape)
    })
    onUnmounted(() => {
      bodyObserver.disconnect()
      document.removeEventListener('keydown', onEscape)
    })

    const isTransitioning = ref(false)
    let transitionTimer = null

    const startResize = useDragResize({
      cursor: 'row-resize',
      onStart(e) {
        // En móvil no se redimensiona: no debe alterarse el tamaño guardado.
        if (isMobile.value) return false
        isTransitioning.value = false
      },
      onMove(e) {
        panelHeight.value = ui.clampPanelHeight(bodyRef.value.getBoundingClientRect().bottom - e.clientY)
      },
      onEnd() {
        ui.saveLayoutPrefs()
      },
    })

    const ocStore = useOpencodeStore()
    let mountedLoaded = false

    async function load() {
      if (auth.user) {
        await chat.loadSessions()
        projectStore.loadProjects()
        ticketStore.loadTickets()
        ocStore.restoreFromSession()
        const wsStore = useWorkspaceStore()
        await wsStore.loadWorkspaces()
      }
    }

    watch(() => JSON.stringify(auth.getWorkspaceIds()), async (newVal, oldVal) => {
      if (newVal && newVal !== oldVal && !chat.suppressWorkspaceReset) {
        await resetAllStores()
        chat.stopAllExecutions()
        load()
      }
    })

    let loadGuard = false
    watch(() => auth.user, async () => {
      if (loadGuard) return
      loadGuard = true
      await load()
      loadGuard = false
    })

    onMounted(async () => {
      if (!mountedLoaded) {
        mountedLoaded = true
        await load()
      }
    })

    // Cada sesión de chat tiene su propia configuración de paneles (pestañas
    // activas y estado desplegado/colapsado): al volver a una sesión anterior
    // se recarga desde api_memoria (con fallback a BD).
    watch(() => chat.activeSessionId, (id) => {
      ui.restoreSessionLayout(id)
    }, { immediate: true })

    watch(panelHidden, () => {
      if (transitionTimer) clearTimeout(transitionTimer)
      isTransitioning.value = true
      transitionTimer = setTimeout(() => {
        isTransitioning.value = false
        transitionTimer = null
      }, 300)
    })

    return { ui, isMobile, bodyRef, bottomPanelStyle, selectedProject, selectedTicket, panelHidden, centralPanelHidden, isTransitioning, startResize }
  },
}
</script>

<style scoped>
.dashboard-body {
  position: relative;
  height: 0;
  min-height: 0;
}
.bottom-panel.mobile-sheet {
  display: flex;
  flex-direction: column;
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: min(85dvh, 100%);
  z-index: 1035;
  /* Sin contain: los menús fixed internos deben posicionarse respecto del viewport. */
  contain: none;
}
/* Teléfono en horizontal: la hoja ocupa todo el alto bajo la topbar. */
@media (max-height: 500px) and (pointer: coarse) {
  .bottom-panel.mobile-sheet {
    height: 100%;
  }
}
.mobile-sheet .bottom-panel-content {
  flex: 1;
  height: auto !important;
  min-height: 0;
}
.bottom-panel {
  position: relative;
  overflow: hidden;
  background: #1a1a2e;
  border-top: 1px solid #374151;
  contain: layout style;
}
.bottom-panel.transitioning {
  transition: height 0.25s ease;
}
.bottom-panel.collapsed {
  height: 0 !important;
  border: none;
}
.panel-resize-handle {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 7px;
  cursor: row-resize;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
}
.panel-resize-handle:hover {
  background: rgba(117, 170, 219, 0.08);
}
.panel-resize-handle-bar {
  width: 36px;
  height: 3px;
  background: #374151;
  border-radius: 2px;
  pointer-events: none;
  transition: background 0.15s;
}
.panel-resize-handle:hover .panel-resize-handle-bar {
  background: #75AADB;
}
</style>

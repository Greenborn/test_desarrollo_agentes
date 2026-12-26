<template>
  <div v-if="isTablet && !rightPanelHidden" class="mobile-backdrop" @click="ui.toggleRightPanel()"></div>
  <div
    ref="rootRef"
    class="sidebar-right d-flex flex-column h-100 bg-dark"
    :class="isOverlay ? { 'mobile-overlay': true, 'tablet-overlay': isTablet, open: !rightPanelHidden } : { collapsed: rightPanelHidden }"
    :style="sidebarStyle"
  >
    <div v-if="isOverlay" class="mobile-panel-header">
      <span>Panel derecho</span>
      <button type="button" class="mobile-panel-close" aria-label="Cerrar panel derecho" @click="ui.toggleRightPanel()">&times;</button>
    </div>
    <TabPanel
      class="flex-grow-1"
      style="min-height: 0;"
      :tabs="ctl.localTabs.value"
      :active="ctl.activeTab.value"
      keep-alive
      :keep-alive-max="6"
      :keep-alive-exclude="['InterfazRemotaTab', 'SkillsTab']"
      @select="onSelect"
      @reorder="ctl.reorder"
    />
    <div v-if="!isOverlay" class="sidebar-right-resize-handle drag-handle drag-handle-col" @pointerdown="onResizeStart">
      <div class="sidebar-right-resize-handle-bar"></div>
    </div>
  </div>
</template>

<script>
import { watch, ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { TabPanel, useTabController } from '@greenborn/vue-greenborn-panels'
import { useUiStore } from '../../stores/ui.js'
import { useChatStore } from '../../stores/chat.js'
import { useActiveComponentsStore } from '../../stores/activeComponents.js'
import { useModuleRegistry } from '../../composables/useModuleRegistry.js'
import { useTabBarScroll } from '../../composables/useTabBarScroll.js'
import { useViewport } from '../../composables/useViewport.js'
import { useDragResize } from '../../composables/useDragResize.js'

export default {
  components: { TabPanel },
  setup() {
    const rootRef = ref(null)
    useTabBarScroll(rootRef)

    const ui = useUiStore()
    const { isTablet } = useViewport()
    const chat = useChatStore()
    const ac = useActiveComponentsStore()
    const { rightPanelOverlay: isOverlay, rightPanelHidden, rightPanelWidth, effectiveRightPanelWidth, centralPanelHidden, sidebarWidthPct, sidebarHidden, sidebarRightTabOrder } = storeToRefs(ui)
    const { activeSessionId, sessions } = storeToRefs(chat)
    const { sidebarRightTabs } = useModuleRegistry()

    function saveTabOrder(ids) {
      sidebarRightTabOrder.value = ids
      ui.saveLayoutPrefs()
    }

    function restoreTab() {
      const prefs = chat.getSessionPrefs(chat.activeSessionId)
      return prefs?.sidebarRightTab || 'comentarios'
    }

    const ctl = useTabController({
      slotTabs: sidebarRightTabs,
      builtinTabs: [],
      savedOrder: sidebarRightTabOrder,
      filterTab: (t) => ac.isActive('sidebarRight', t.id),
      watchFilter: [() => ac.activeConfig],
      persistOrder: saveTabOrder,
      initialTab: 'comentarios',
      restoreTab,
    })

    function onSelect(id) {
      ctl.select(id)
      if (chat.activeSessionId) chat.saveSessionPref(chat.activeSessionId, 'sidebarRightTab', id)
    }

    // Restaura la pestaña activa al cambiar de sesión y también cuando las
    // prefs de la sesión llegan refrescadas desde el backend.
    watch([() => chat.activeSessionId, () => chat.prefsRevision], () => {
      ctl.activeTab.value = restoreTab()
    })

    const activeSession = computed(() => {
      return sessions.value.find(s => s.id === activeSessionId.value) || null
    })

    const proyectoId = computed(() => activeSession.value?.proyecto_id || null)

    // Sólo forzar la pestaña "variables" cuando se asigna un proyecto a la
    // sesión actual. Si el proyecto cambió porque se cambió de sesión, hay que
    // respetar la pestaña guardada en las prefs de esa sesión.
    let proyectoWatchSessionId = activeSessionId.value
    watch(proyectoId, (newId) => {
      const sid = activeSessionId.value
      const mismaSesion = Number(sid) === Number(proyectoWatchSessionId)
      proyectoWatchSessionId = sid
      if (!mismaSesion) return
      if (newId) onSelect('variables')
    })

    const sidebarStyle = computed(() => {
      if (isOverlay.value || rightPanelHidden.value) return {}
      if (centralPanelHidden.value) {
        if (sidebarHidden.value) {
          return { flex: '1 1 100%', minWidth: '5vw' }
        }
        const rightPct = 100 - sidebarWidthPct.value
        return { flex: `0 0 ${rightPct}%`, minWidth: '5vw' }
      }
      return { width: effectiveRightPanelWidth.value + 'px', minWidth: effectiveRightPanelWidth.value + 'px' }
    })

    let resizeHandle
    const onResizeStart = useDragResize({
      cursor: 'col-resize',
      onStart(e) {
        // En móvil no se redimensiona: no debe alterarse el tamaño guardado.
        if (ui.mobilePanel) return false
        resizeHandle = e.currentTarget
      },
      onMove(e) {
        if (ui.centralPanelCollapsed) {
          const container = resizeHandle.closest('.sidebar-right')?.parentElement
          const containerWidth = container ? container.getBoundingClientRect().width : window.innerWidth
          const rightPct = ((containerWidth - e.clientX) / containerWidth) * 100
          ui.setSidebarWidthPct(100 - Math.max(5, Math.min(95, rightPct)))
        } else {
          const { min, max } = ui.rightPanelLimits
          rightPanelWidth.value = Math.max(min, Math.min(max, window.innerWidth - e.clientX))
        }
      },
      onEnd() {
        ui.saveLayoutPrefs()
      },
    })

    return {
      rootRef,
      ui,
      isTablet,
      isOverlay,
      rightPanelHidden,
      sidebarStyle,
      ctl,
      onSelect,
      onResizeStart,
    }
  },
}
</script>

<style scoped>
.sidebar-right {
  position: relative;
  padding: 8px;
  border-left: 1px solid #374151;
  background: #1a1a2e;
}
.sidebar-right.collapsed {
  width: 0 !important;
  min-width: 0 !important;
  padding: 0;
  border: none;
  overflow: hidden;
}
.sidebar-right.mobile-overlay {
  display: none !important;
  position: absolute;
  inset: 0;
  z-index: 1035;
  border: none;
}
.sidebar-right.mobile-overlay.open {
  display: flex !important;
}
.sidebar-right.mobile-overlay.tablet-overlay {
  left: auto;
  width: min(420px, 60vw);
  border-left: 1px solid #374151;
}
.sidebar-right-resize-handle {
  position: absolute;
  top: 0;
  left: -6px;
  width: 12px;
  height: 100%;
  cursor: col-resize;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sidebar-right-resize-handle:hover {
  background: rgba(117, 170, 219, 0.08);
}
.sidebar-right-resize-handle-bar {
  width: 3px;
  height: 36px;
  background: #374151;
  border-radius: 2px;
  pointer-events: none;
  transition: background 0.15s;
}
.sidebar-right-resize-handle:hover .sidebar-right-resize-handle-bar {
  background: #75AADB;
}
</style>

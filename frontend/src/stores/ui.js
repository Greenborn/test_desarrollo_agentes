import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { settingSet, settingGet } from '../services/settingService.js'
import { useViewport } from '../composables/useViewport.js'

// Desde este ancho se reserva un mínimo para el área central.
const DESKTOP_MIN_WIDTH = 992
const CENTRAL_MIN_WIDTH = 480
const SIDEBAR_MIN_WIDTH = 180
const SIDEBAR_MAX_WIDTH = 420
const RIGHT_PANEL_MIN_WIDTH = 260
// En tablet el lateral izquierdo se limita y el derecho se muestra como capa superpuesta.
const TABLET_SIDEBAR_MAX_WIDTH = 240
// Por debajo de DESKTOP_MIN_WIDTH los laterales se limitan como fracción del viewport.
const MIN_LATERAL_RATIO = 0.05
const MAX_LATERAL_RATIO = 0.5
const MAX_LATERALS_SUM_RATIO = 0.9
// Panel inferior: el máximo es una fracción del área disponible bajo la topbar.
const MAX_BOTTOM_RATIO = 0.6
const MIN_PANEL_HEIGHT = 120
const DEFAULT_PANEL_RATIO = 0.28
const DEFAULT_PANEL_MIN = 160
const DEFAULT_PANEL_MAX = 320

// Anchos iniciales de los laterales cuando no hay preferencia guardada.
const DEFAULT_LATERAL_WIDTHS = [
  { minViewport: 1800, left: 280, right: 480 },
  { minViewport: 1366, left: 240, right: 340 },
  { minViewport: 0, left: 220, right: 220 },
]

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const useUiStore = defineStore('ui', () => {
  const sidebarCollapsed = ref(false)
  // null = sin preferencia guardada (distinto de un 220 elegido por el usuario).
  const sidebarWidth = ref(null)
  const panelCollapsed = ref(false)
  // null = sin preferencia guardada: se usa un alto proporcional al viewport.
  const panelHeight = ref(null)
  // Alto del área bajo la topbar; lo mide DashboardView.
  const dashboardBodyHeight = ref(null)
  const rightPanelCollapsed = ref(true)
  // Defaults globales (settings del usuario) usados cuando la sesión de chat
  // activa todavía no tiene guardado el estado desplegado/colapsado.
  const defaultPanelCollapsed = ref(false)
  const defaultRightPanelCollapsed = ref(true)
  // Sesión cuya configuración de paneles está aplicada actualmente.
  const layoutSessionId = ref(null)
  const rightPanelWidth = ref(null)
  const recordingListWidth = ref(220)
  const centralPanelCollapsed = ref(false)
  const sidebarWidthPct = ref(50)

  const sidebarChatTab = ref('chats')
  const sidebarRightTab = ref('comentarios')
  const devPanelTab = ref('instancias')
  const sidebarChatTabOrder = ref(null)
  const sidebarRightTabOrder = ref(null)
  const devPanelTabOrder = ref(null)
  const ocMaximized = ref(false)
  const projectFilterEnabled = ref(true)
  const commandBarVisible = ref(false)

  // En móvil el panel abierto (uno por vez) vive solo en memoria y no altera lo guardado
  // para desktop. En tablet se usa igual, solo para la capa del panel derecho.
  const mobilePanel = ref(null) // null | 'chats' | 'right' | 'bottom'
  const { isMobile, isTablet, viewportWidth, viewportHeight } = useViewport()
  const rightPanelOverlay = computed(() => isMobile.value || isTablet.value)

  watch([isMobile, isTablet], () => {
    mobilePanel.value = null
  })

  function toggleMobilePanel(name) {
    mobilePanel.value = mobilePanel.value === name ? null : name
  }

  // Estado y tamaños efectivos: es lo que deben usar las vistas.
  const sidebarHidden = computed(() => isMobile.value ? mobilePanel.value !== 'chats' : sidebarCollapsed.value)
  const rightPanelHidden = computed(() => rightPanelOverlay.value ? mobilePanel.value !== 'right' : rightPanelCollapsed.value)
  const panelHidden = computed(() => isMobile.value ? mobilePanel.value !== 'bottom' : panelCollapsed.value)
  const centralPanelHidden = computed(() => isMobile.value ? false : centralPanelCollapsed.value)

  const defaultLateralWidths = computed(() => DEFAULT_LATERAL_WIDTHS.find(d => viewportWidth.value >= d.minViewport))
  const preferredSidebarWidth = computed(() => sidebarWidth.value === null ? defaultLateralWidths.value.left : sidebarWidth.value)
  const preferredRightPanelWidth = computed(() => rightPanelWidth.value === null ? defaultLateralWidths.value.right : rightPanelWidth.value)

  const isWideLayout = computed(() => viewportWidth.value >= DESKTOP_MIN_WIDTH)

  // Anchos efectivos de los laterales. No sobrescriben los valores guardados.
  const lateralWidths = computed(() => {
    if (!isWideLayout.value) {
      const max = viewportWidth.value * MAX_LATERAL_RATIO
      const left = Math.min(preferredSidebarWidth.value, isTablet.value ? TABLET_SIDEBAR_MAX_WIDTH : max)
      let right = Math.min(preferredRightPanelWidth.value, max)
      // Si ambos laterales no caben, se reduce primero el derecho.
      if (!isMobile.value && !sidebarHidden.value) {
        right = Math.min(right, viewportWidth.value * MAX_LATERALS_SUM_RATIO - left)
      }
      return { left, right }
    }
    const available = viewportWidth.value - CENTRAL_MIN_WIDTH
    let left = sidebarHidden.value ? 0 : clamp(preferredSidebarWidth.value, SIDEBAR_MIN_WIDTH, SIDEBAR_MAX_WIDTH)
    let right = rightPanelHidden.value ? 0 : Math.max(preferredRightPanelWidth.value, RIGHT_PANEL_MIN_WIDTH)
    if (left + right > available && right > 0) right = Math.max(RIGHT_PANEL_MIN_WIDTH, available - left)
    if (left + right > available && left > 0) left = Math.max(SIDEBAR_MIN_WIDTH, available - right)
    return { left, right }
  })
  const effectiveSidebarWidth = computed(() => lateralWidths.value.left)
  const effectiveRightPanelWidth = computed(() => lateralWidths.value.right)

  // Límites de arrastre de cada lateral.
  function lateralLimits(wideMin, wideMax, otherWidth) {
    const vw = viewportWidth.value
    if (isWideLayout.value) {
      return { min: wideMin, max: clamp(vw - CENTRAL_MIN_WIDTH - otherWidth, wideMin, wideMax) }
    }
    const min = vw * MIN_LATERAL_RATIO
    return { min, max: Math.max(min, Math.min(vw * MAX_LATERAL_RATIO, vw * MAX_LATERALS_SUM_RATIO - otherWidth)) }
  }
  const sidebarLimits = computed(() => {
    // Al ensanchar el izquierdo, el derecho puede ceder hasta su mínimo.
    let other = 0
    if (!rightPanelHidden.value) other = isWideLayout.value ? RIGHT_PANEL_MIN_WIDTH : effectiveRightPanelWidth.value
    return lateralLimits(SIDEBAR_MIN_WIDTH, SIDEBAR_MAX_WIDTH, other)
  })
  const rightPanelLimits = computed(() => lateralLimits(RIGHT_PANEL_MIN_WIDTH, Infinity, sidebarHidden.value ? 0 : effectiveSidebarWidth.value))

  const maxPanelHeight = computed(() => {
    const area = dashboardBodyHeight.value === null ? viewportHeight.value : dashboardBodyHeight.value
    return Math.max(MIN_PANEL_HEIGHT, area * MAX_BOTTOM_RATIO)
  })
  function clampPanelHeight(height) {
    return clamp(height, MIN_PANEL_HEIGHT, maxPanelHeight.value)
  }
  const effectivePanelHeight = computed(() => {
    if (panelHeight.value !== null) return clampPanelHeight(panelHeight.value)
    return clampPanelHeight(clamp(viewportHeight.value * DEFAULT_PANEL_RATIO, DEFAULT_PANEL_MIN, DEFAULT_PANEL_MAX))
  })

  function toggleSidebar() {
    if (isMobile.value) {
      toggleMobilePanel('chats')
      return
    }
    sidebarCollapsed.value = !sidebarCollapsed.value
    saveLayoutPrefs()
  }

  function togglePanel() {
    if (isMobile.value) {
      toggleMobilePanel('bottom')
      return
    }
    panelCollapsed.value = !panelCollapsed.value
    persistPanelState('panelCollapsed', panelCollapsed.value)
  }

  function toggleRightPanel() {
    if (rightPanelOverlay.value) {
      toggleMobilePanel('right')
      return
    }
    rightPanelCollapsed.value = !rightPanelCollapsed.value
    persistPanelState('rightPanelCollapsed', rightPanelCollapsed.value)
  }

  // El estado desplegado/colapsado del panel inferior y del panel derecho
  // pertenece a la sesión de chat activa (se guarda en sus prefs, persistidas
  // en BD y cacheadas en api_memoria). Sin sesión activa, el valor pasa a ser
  // el default global del usuario.
  async function persistPanelState(key, value) {
    try {
      const { useChatStore } = await import('./chat.js')
      const chat = useChatStore()
      if (chat.activeSessionId) {
        await chat.saveSessionPrefs(chat.activeSessionId, { [key]: value })
        return
      }
      if (key === 'panelCollapsed') defaultPanelCollapsed.value = value
      else defaultRightPanelCollapsed.value = value
      await saveLayoutPrefs()
    } catch (err) {
      console.error('Error al guardar estado de paneles de la sesión:', err)
    }
  }

  function applySessionPanelPrefs(prefs) {
    const p = prefs || {}
    panelCollapsed.value = typeof p.panelCollapsed === 'boolean' ? p.panelCollapsed : defaultPanelCollapsed.value
    rightPanelCollapsed.value = typeof p.rightPanelCollapsed === 'boolean' ? p.rightPanelCollapsed : defaultRightPanelCollapsed.value
  }

  let _layoutToken = 0

  // Restaura la configuración de paneles asociada a una sesión de chat:
  // primero con las prefs que ya están en memoria del front (instantáneo) y
  // luego con las del backend (api_memoria → BD), descartando respuestas
  // obsoletas si se cambió de sesión mientras tanto.
  async function restoreSessionLayout(sessionId) {
    const token = ++_layoutToken
    if (!sessionId) {
      layoutSessionId.value = null
      applySessionPanelPrefs(null)
      return
    }
    try {
      const { useChatStore } = await import('./chat.js')
      const chat = useChatStore()
      if (token !== _layoutToken) return
      layoutSessionId.value = sessionId
      applySessionPanelPrefs(chat.getSessionPrefs(sessionId))
      const prefs = await chat.fetchSessionPrefs(sessionId)
      if (token !== _layoutToken) return
      applySessionPanelPrefs(prefs)
    } catch (err) {
      console.error('Error al restaurar configuración de paneles de la sesión:', err)
    }
  }

  function toggleCentralPanel() {
    // El panel central no se oculta en móvil.
    if (isMobile.value) return
    console.log('[toggleCentralPanel] antes:', centralPanelCollapsed.value)
    centralPanelCollapsed.value = !centralPanelCollapsed.value
    console.log('[toggleCentralPanel] despues:', centralPanelCollapsed.value)
    saveLayoutPrefs()
  }

  function setRightPanelWidth(w) {
    rightPanelWidth.value = w
  }

  function setSidebarWidthPct(val) {
    sidebarWidthPct.value = Math.max(5, Math.min(95, val))
  }

  function setPanelHeight(h) {
    panelHeight.value = h
  }

  function toggleOcMaximized() {
    ocMaximized.value = !ocMaximized.value
    saveLayoutPrefs()
  }

  async function saveLayoutPrefs() {
    try {
      await Promise.all([
        settingSet('sidebar_collapsed', String(sidebarCollapsed.value)),
        ...(sidebarWidth.value === null ? [] : [settingSet('sidebar_width', String(sidebarWidth.value))]),
        settingSet('panel_collapsed', String(defaultPanelCollapsed.value)),
        ...(panelHeight.value === null ? [] : [settingSet('panel_height', String(panelHeight.value))]),
        settingSet('right_panel_collapsed', String(defaultRightPanelCollapsed.value)),
        ...(rightPanelWidth.value === null ? [] : [settingSet('right_panel_width', String(rightPanelWidth.value))]),
        settingSet('recording_list_width', String(recordingListWidth.value)),
        settingSet('central_panel_collapsed', String(centralPanelCollapsed.value)),
        settingSet('sidebar_width_pct', String(sidebarWidthPct.value)),
        settingSet('sidebar_chat_tab', sidebarChatTab.value),
        settingSet('sidebar_right_tab', sidebarRightTab.value),
        settingSet('dev_panel_tab', devPanelTab.value),
        settingSet('sidebar_chat_tab_order', JSON.stringify(sidebarChatTabOrder.value)),
        settingSet('sidebar_right_tab_order', JSON.stringify(sidebarRightTabOrder.value)),
        settingSet('dev_panel_tab_order', JSON.stringify(devPanelTabOrder.value)),
        settingSet('oc_maximized', String(ocMaximized.value)),
        settingSet('project_filter_enabled', String(projectFilterEnabled.value)),
      ])
    } catch (err) {
      console.error('Error saving layout preferences:', err)
    }
  }

  async function loadLayoutPrefs() {
    try {
      const [sidebarData, widthData, panelData, heightData, rightCollapsedData, rightWidthData, recordingListData, centralPanelData, sidebarWidthPctData, sidebarChatTabData, sidebarRightTabData, devPanelTabData, ocMaximizedData, projectFilterData] = await Promise.all([
        settingGet('sidebar_collapsed'),
        settingGet('sidebar_width'),
        settingGet('panel_collapsed'),
        settingGet('panel_height'),
        settingGet('right_panel_collapsed'),
        settingGet('right_panel_width'),
        settingGet('recording_list_width'),
        settingGet('central_panel_collapsed'),
        settingGet('sidebar_width_pct'),
        settingGet('sidebar_chat_tab'),
        settingGet('sidebar_right_tab'),
        settingGet('dev_panel_tab'),
        settingGet('oc_maximized'),
        settingGet('project_filter_enabled'),
      ])
      if (sidebarData.value !== null) {
        sidebarCollapsed.value = sidebarData.value === 'true'
      }
      if (widthData.value !== null) {
        const raw = parseFloat(widthData.value) || 220
        if (raw <= 95) {
          sidebarWidth.value = Math.max(window.innerWidth * 0.05, (raw / 100) * window.innerWidth)
        } else {
          sidebarWidth.value = Math.max(window.innerWidth * 0.05, raw)
        }
      }
      if (panelData.value !== null) {
        defaultPanelCollapsed.value = panelData.value === 'true'
      }
      if (heightData.value !== null) {
        const raw = parseFloat(heightData.value) || 250
        if (raw <= 95) {
          panelHeight.value = Math.max(60, (raw / 100) * window.innerHeight)
        } else {
          panelHeight.value = Math.max(60, raw)
        }
      }
      if (rightCollapsedData.value !== null) {
        defaultRightPanelCollapsed.value = rightCollapsedData.value === 'true'
      }
      if (rightWidthData.value !== null) {
        const raw = parseFloat(rightWidthData.value) || 220
        if (raw <= 95) {
          rightPanelWidth.value = Math.max(window.innerWidth * 0.05, (raw / 100) * window.innerWidth)
        } else {
          rightPanelWidth.value = Math.max(window.innerWidth * 0.05, raw)
        }
      }
      if (recordingListData.value !== null) {
        const raw = parseFloat(recordingListData.value) || 220
        if (raw <= 95) {
          recordingListWidth.value = Math.max(140, (raw / 100) * window.innerWidth)
        } else {
          recordingListWidth.value = Math.max(140, Math.min(400, raw))
        }
      }
      if (centralPanelData.value !== null) {
        centralPanelCollapsed.value = centralPanelData.value === 'true'
      }
      if (sidebarWidthPctData.value !== null) {
        const raw = parseFloat(sidebarWidthPctData.value) || 50
        sidebarWidthPct.value = Math.max(5, Math.min(95, raw))
      }
      if (sidebarChatTabData.value !== null) {
        sidebarChatTab.value = sidebarChatTabData.value
      }
      if (sidebarRightTabData.value !== null) {
        sidebarRightTab.value = sidebarRightTabData.value
      }
      if (devPanelTabData.value !== null) {
        devPanelTab.value = devPanelTabData.value
      }
      const sidebarChatTabOrderData = await settingGet('sidebar_chat_tab_order')
      if (sidebarChatTabOrderData.value !== null) {
        try { sidebarChatTabOrder.value = JSON.parse(sidebarChatTabOrderData.value) } catch (e) { console.error('Error parsing sidebar_chat_tab_order:', e) }
      }
      const sidebarRightTabOrderData = await settingGet('sidebar_right_tab_order')
      if (sidebarRightTabOrderData.value !== null) {
        try { sidebarRightTabOrder.value = JSON.parse(sidebarRightTabOrderData.value) } catch (e) { console.error('Error parsing sidebar_right_tab_order:', e) }
      }
      const devPanelTabOrderData = await settingGet('dev_panel_tab_order')
      if (devPanelTabOrderData.value !== null) {
        try { devPanelTabOrder.value = JSON.parse(devPanelTabOrderData.value) } catch (e) { console.error('Error parsing dev_panel_tab_order:', e) }
      }
      if (ocMaximizedData.value !== null) {
        ocMaximized.value = ocMaximizedData.value === 'true'
      }
      if (projectFilterData.value !== null) {
        projectFilterEnabled.value = projectFilterData.value === 'true'
      }
      // Los defaults globales recién cargados pueden llegar después de haber
      // restaurado la sesión activa: reaplicar para que las claves que la
      // sesión no tiene guardadas usen el default correcto.
      await reapplyPanelState()
    } catch (err) {
      console.error('Error loading layout preferences:', err)
    }
  }

  async function reapplyPanelState() {
    if (!layoutSessionId.value) {
      applySessionPanelPrefs(null)
      return
    }
    try {
      const { useChatStore } = await import('./chat.js')
      const chat = useChatStore()
      applySessionPanelPrefs(chat.getSessionPrefs(layoutSessionId.value))
    } catch (err) {
      console.error('Error al reaplicar estado de paneles:', err)
    }
  }

  watch(projectFilterEnabled, () => {
    saveLayoutPrefs()
  })

  function reset() {
    sidebarCollapsed.value = false
    sidebarWidth.value = null
    panelCollapsed.value = false
    panelHeight.value = null
    rightPanelCollapsed.value = true
    defaultPanelCollapsed.value = false
    defaultRightPanelCollapsed.value = true
    layoutSessionId.value = null
    rightPanelWidth.value = null
    recordingListWidth.value = 220
    centralPanelCollapsed.value = false
    sidebarWidthPct.value = 50
    sidebarChatTab.value = 'chats'
    sidebarRightTab.value = 'comentarios'
    devPanelTab.value = 'instancias'
    sidebarChatTabOrder.value = null
    sidebarRightTabOrder.value = null
    devPanelTabOrder.value = null
    ocMaximized.value = false
    projectFilterEnabled.value = true
    commandBarVisible.value = false
    mobilePanel.value = null
  }

  return { commandBarVisible, rightPanelOverlay, mobilePanel, sidebarHidden, rightPanelHidden, panelHidden, centralPanelHidden, sidebarLimits, rightPanelLimits, maxPanelHeight, clampPanelHeight, dashboardBodyHeight, effectiveSidebarWidth, effectiveRightPanelWidth, effectivePanelHeight, sidebarCollapsed, sidebarWidth, panelCollapsed, panelHeight, rightPanelCollapsed, defaultPanelCollapsed, defaultRightPanelCollapsed, layoutSessionId, restoreSessionLayout, applySessionPanelPrefs, rightPanelWidth, recordingListWidth, centralPanelCollapsed, sidebarWidthPct, sidebarChatTab, sidebarRightTab, devPanelTab, sidebarChatTabOrder, sidebarRightTabOrder, devPanelTabOrder, ocMaximized, projectFilterEnabled, toggleSidebar, togglePanel, toggleRightPanel, toggleCentralPanel, setPanelHeight, setRightPanelWidth, setSidebarWidthPct, toggleOcMaximized, saveLayoutPrefs, loadLayoutPrefs, reset }
})

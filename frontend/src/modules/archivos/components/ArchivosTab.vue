<template>
  <div ref="panelRef" class="archivos-container d-flex flex-grow-1 overflow-hidden" style="min-height: 0;">
    <!-- v-show: el árbol sigue montado y conserva scroll y carpetas abiertas. -->
    <div v-show="!showMobilePreview" class="archivos-tree-panel overflow-hidden" :class="isCompact ? 'flex-grow-1 min-width-0' : 'flex-shrink-0'" :style="isCompact ? null : { width: effectiveArchivosTreeWidth + 'px' }">
      <FileTreePanel :session-id="activeSessionId" @file-selected="onFileSelected" />
    </div>
    <div v-if="!isCompact" class="archivos-splitter drag-handle drag-handle-col" @pointerdown="onArchivosSplitStart"></div>
    <div class="archivos-preview flex-column flex-grow-1 overflow-hidden min-width-0 min-h-0" :class="!isCompact || showMobilePreview ? 'd-flex' : 'd-none'">
      <div v-if="showMobilePreview" class="archivos-back-bar flex-shrink-0 px-2 py-1">
        <button type="button" class="btn btn-sm btn-outline-argentina" @click="mobilePreviewOpen = false">← Volver</button>
      </div>
      <FilePreviewPanel class="flex-grow-1 overflow-hidden min-h-0" :file-path="selectedFilePath" />
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useChatStore } from '../../../stores/chat.js'
import { useUiStore } from '../../../stores/ui.js'
import { settingSet, settingGet } from '../../../services/settingService.js'
import FileTreePanel from '../../../components/files/FileTreePanel.vue'
import FilePreviewPanel from '../../../components/files/FilePreviewPanel.vue'
import { useDragResize } from '../../../composables/useDragResize.js'
import { useCompactPanel } from '../../../composables/useCompactPanel.js'

export default {
  components: { FileTreePanel, FilePreviewPanel },
  setup() {
    const chat = useChatStore()
    const { panelRef, isCompact } = useCompactPanel(420)
    const ui = useUiStore()
    const { activeSessionId } = storeToRefs(chat)
    const { centralPanelHidden, sidebarHidden } = storeToRefs(ui)

    const isFullWidth = computed(() => centralPanelHidden.value && sidebarHidden.value)

    const selectedFilePath = ref(null)
    const archivosTreeWidth = ref(140)
    const archivosTreeWidthFull = ref(260)
    const ARCHIVOS_TREE_WIDTH_KEY = 'archivos_tree_width'
    const ARCHIVOS_TREE_WIDTH_FULL_KEY = 'archivos_tree_width_full'
    const ARCHIVOS_TREE_MIN = 80

    const effectiveArchivosTreeWidth = computed(() => isFullWidth.value ? archivosTreeWidthFull.value : archivosTreeWidth.value)

    async function loadArchivosTreeWidth() {
      try {
        const [normal, full] = await Promise.all([
          settingGet(ARCHIVOS_TREE_WIDTH_KEY),
          settingGet(ARCHIVOS_TREE_WIDTH_FULL_KEY),
        ])
        if (normal.value) {
          archivosTreeWidth.value = Math.max(ARCHIVOS_TREE_MIN, parseInt(normal.value, 10) || 140)
        }
        if (full.value) {
          archivosTreeWidthFull.value = Math.max(ARCHIVOS_TREE_MIN, parseInt(full.value, 10) || 260)
        }
      } catch (err) {
        console.error('Error al cargar ancho del árbol de archivos:', err)
      }
    }

    async function saveArchivosTreeWidth() {
      try {
        await Promise.all([
          settingSet(ARCHIVOS_TREE_WIDTH_KEY, String(archivosTreeWidth.value)),
          settingSet(ARCHIVOS_TREE_WIDTH_FULL_KEY, String(archivosTreeWidthFull.value)),
        ])
      } catch (err) {
        console.error('Error al guardar ancho del árbol de archivos:', err)
      }
    }

    // En móvil se muestra el árbol o la vista previa, nunca los dos.
    const mobilePreviewOpen = ref(false)
    const showMobilePreview = computed(() => isCompact.value && mobilePreviewOpen.value)

    function onFileSelected(payload) {
      selectedFilePath.value = payload?.path ?? null
      mobilePreviewOpen.value = selectedFilePath.value !== null
    }

    watch(activeSessionId, () => {
      selectedFilePath.value = null
      mobilePreviewOpen.value = false
    })

    let startX, startWidth, startWidthFull, container
    const onArchivosSplitStart = useDragResize({
      cursor: 'col-resize',
      onStart(e) {
        startX = e.clientX
        startWidth = archivosTreeWidth.value
        startWidthFull = archivosTreeWidthFull.value
        container = e.target.closest('.archivos-container')
      },
      onMove(e) {
        const delta = e.clientX - startX
        const containerWidth = container ? container.getBoundingClientRect().width : 400
        const minWidth = 80
        const maxWidth = containerWidth - 80
        if (isFullWidth.value) {
          archivosTreeWidthFull.value = Math.max(minWidth, Math.min(maxWidth, startWidthFull + delta))
        } else {
          archivosTreeWidth.value = Math.max(minWidth, Math.min(maxWidth, startWidth + delta))
        }
      },
      onEnd() {
        saveArchivosTreeWidth()
      },
    })

    onMounted(() => {
      loadArchivosTreeWidth()
    })

    return {
      activeSessionId,
      panelRef,
      isCompact,
      mobilePreviewOpen,
      showMobilePreview,
      selectedFilePath,
      effectiveArchivosTreeWidth,
      onFileSelected,
      onArchivosSplitStart,
    }
  },
}
</script>

<style scoped>
.archivos-container {
  min-height: 0;
}
.archivos-tree-panel {
  min-width: 80px;
  height: 100%;
}
.archivos-back-bar {
  background: #1a1a2e;
  border-bottom: 1px solid #374151;
}
@media (max-width: 767.98px), (max-height: 500px) and (pointer: coarse) {
  .archivos-preview :deep(.file-preview-panel) {
    border-left: none;
  }
}
.archivos-splitter {
  width: 6px;
  cursor: col-resize;
  flex-shrink: 0;
  background: transparent;
  transition: background 0.15s;
  position: relative;
  z-index: 5;
}
.archivos-splitter:hover {
  background: rgba(117, 170, 219, 0.12);
}
</style>

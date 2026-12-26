<template>
  <div class="file-tree-panel d-flex flex-column h-100">
    <div v-if="!sessionId" class="text-muted p-2 small text-center" style="margin-top: 1rem;">
      Sin sesión de chat
    </div>
    <div v-else-if="loading" class="text-muted p-2 small text-center" style="margin-top: 1rem;">
      Cargando árbol de archivos...
    </div>
    <div v-else-if="error" class="p-2 small text-center" style="margin-top: 1rem;">
      <span class="text-danger">{{ error }}</span>
      <button class="btn btn-sm btn-outline-secondary ms-2 mt-1" @click="reloadTree">Reintentar</button>
    </div>
    <div v-else class="d-flex flex-column h-100">
      <div class="tree-header small text-muted px-2 py-1 flex-shrink-0 d-flex align-items-center">
        <span class="text-truncate" :title="tree.path">{{ tree.name }}</span>
        <button
          class="btn btn-sm btn-outline-secondary ms-auto border-0 py-0 tree-refresh-btn"
          title="Actualizar listado de archivos y directorios"
          :disabled="loading"
          @click="reloadTree"
        >⟳</button>
      </div>
      <div ref="scrollRef" class="tree-scroll overflow-y-auto flex-grow-1" style="min-height: 0;" @scroll="onScroll">
        <div class="tree-virtual-spacer" :style="{ height: topPad + 'px' }"></div>
        <div
          v-for="item in visibleItems"
          :key="item.node.path"
          class="tree-node d-flex align-items-center"
          :class="{
            'tree-directory': item.node.type === 'directory',
            'tree-selected': item.node.type === 'file' && selectedFile === item.node.path,
          }"
          :style="{ paddingLeft: (item.depth * 20) + 'px' }"
          :title="item.node.path"
          @click="item.node.type === 'directory' ? handleToggleDirectory(item.node.path) : handleFileClick(item.node.path, item.node.name)"
          @contextmenu.prevent="onContextMenu($event, item)"
        >
          <span v-if="item.node.type === 'directory'" class="tree-toggle flex-shrink-0">
            <span v-if="fileTreeStore.isLoadingChildren(sessionId, item.node.path)" class="tree-loading-spinner"></span>
            <span v-else>{{ handleIsExpanded(item.node.path) ? '▾' : '▸' }}</span>
          </span>
          <span v-else class="tree-toggle-placeholder flex-shrink-0"></span>
          <span class="tree-icon flex-shrink-0 d-flex align-items-center justify-content-center">
            <template v-if="item.node.type === 'directory'">{{ getFileIcon(item.node) }}</template>
            <template v-else-if="isImageFile(item.node.name)">
              <img v-if="imagePreviews[item.node.path]" :src="imagePreviews[item.node.path]" class="tree-image-thumb" alt="" />
              <span v-else class="tree-image-loading">{{ getFileIcon(item.node) }}</span>
            </template>
            <template v-else>{{ getFileIcon(item.node) }}</template>
          </span>
          <span class="tree-name text-truncate small flex-grow-1 min-width-0">{{ item.node.name }}</span>
          <button
            v-if="isMobile"
            type="button"
            class="tree-more-btn flex-shrink-0"
            :aria-label="'Acciones de ' + item.node.name"
            @click.stop="onContextMenu($event, item)"
          >⋮</button>
        </div>
        <div class="tree-virtual-spacer" :style="{ height: bottomPad + 'px' }"></div>
      </div>
    </div>

    <div v-if="ctxMenu.show" class="context-menu-backdrop" @click="closeCtxMenu" @contextmenu.prevent="closeCtxMenu"></div>
    <div v-if="ctxMenu.show" ref="menuRef" class="context-menu" :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }" @click.stop>
      <div class="context-menu-item" @click="copyRelativePath">📋 Copiar ruta relativa</div>
      <div class="context-menu-item" @click="copyFullPath">📋 Copiar ruta completa</div>
      <div class="context-menu-item" @click="copyComponentRef">📋 Copiar referencia</div>
      <div class="context-menu-item" @click="copyName">📋 Copiar nombre</div>
      <div v-if="ctxMenu.type === 'file'" class="context-menu-item" @click="copyFileContent">📋 Copiar contenido</div>
      <div class="context-menu-divider"></div>
      <div v-if="ctxMenu.type === 'directory'" class="context-menu-item" @click="openInExplorer">📂 Abrir carpeta</div>
      <div v-else class="context-menu-item" @click="openInExplorer">📂 Abrir carpeta contenedora</div>
      <div class="context-menu-item" @click="openRenameModal">✏️ Renombrar</div>
      <div class="context-menu-divider"></div>
      <div v-if="ctxMenu.type === 'directory'" class="context-menu-item text-danger" @click="confirmDeleteDirectory">🗑️ Eliminar directorio</div>
      <div v-else class="context-menu-item text-danger" @click="confirmDeleteFile">🗑️ Eliminar archivo</div>
    </div>
  </div>
</template>

<script>
import { computed, ref, reactive, watch, onBeforeUnmount, onMounted, nextTick } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { useFileTreeStore } from '../../stores/fileTree.js'
import { useComponentContextMenu } from '../../composables/useComponentContextMenu.js'
import { adjustContextMenuPosition } from '../../utils/contextMenu.js'
import FileEditorModal from './FileEditorModal.vue'
import RenameModal from './RenameModal.vue'
import CsvViewerModal from './CsvViewerModal.vue'
import ImageViewerModal from './ImageViewerModal.vue'
import { useViewport } from '../../composables/useViewport.js'

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'ico', 'webp', 'bmp'])

// El alto de fila debe coincidir con el CSS de .tree-node (44 px con puntero táctil).
const ROW_HEIGHT_FINE = 24
const ROW_HEIGHT_COARSE = 44
const VIRTUAL_BUFFER = 10

const FILE_ICONS = {
  js: '\u{1F4D1}',
  vue: '\u{1F4D1}',
  json: '\u{1F4CB}',
  md: '\u{1F4DD}',
  css: '\u{1F3A8}',
  scss: '\u{1F3A8}',
  html: '\u{1F310}',
  svg: '\u{1F5BC}',
  png: '\u{1F5BC}',
  jpg: '\u{1F5BC}',
  jpeg: '\u{1F5BC}',
  gif: '\u{1F5BC}',
  ico: '\u{1F5BC}',
  yml: '\u{2699}',
  yaml: '\u{2699}',
  cfg: '\u{2699}',
  conf: '\u{2699}',
  env: '\u{1F511}',
  gitignore: '\u{1F510}',
  lock: '\u{1F512}',
  sql: '\u{1F4BE}',
  xml: '\u{1F4C4}',
  csv: '\u{1F4CA}',
  txt: '\u{1F4C4}',
  log: '\u{1F4C4}',
}

export default {
  props: {
    sessionId: { type: [Number, String], default: null },
  },
  emits: ['file-selected'],
  setup(props, { emit }) {
    const { mostrar_modal, mostrar_alerta } = useModal()
    const fileTreeStore = useFileTreeStore()

    const selectedFile = ref(null)
    const ctxMenu = ref({ show: false, x: 0, y: 0, path: '', fullPath: '', type: '' })
    let clickTimer = null

    const tree = computed(() => props.sessionId ? fileTreeStore.getTree(props.sessionId) : null)
    const loading = computed(() => props.sessionId ? fileTreeStore.getLoading(props.sessionId) : false)
    const error = computed(() => props.sessionId ? fileTreeStore.getError(props.sessionId) : null)
    const flatTree = computed(() => props.sessionId ? fileTreeStore.getFlatTree(props.sessionId) : [])

    const scrollRef = ref(null)
    const scrollTop = ref(0)
    const viewportHeight = ref(0)
    const { isCoarsePointer, isMobile } = useViewport()
    const rowHeight = computed(() => (isCoarsePointer.value ? ROW_HEIGHT_COARSE : ROW_HEIGHT_FINE))
    const totalRows = computed(() => flatTree.value.length)
    const startIndex = computed(() => {
      const from = Math.floor(scrollTop.value / rowHeight.value) - VIRTUAL_BUFFER
      return Math.max(0, from)
    })
    const endIndex = computed(() => {
      const count = Math.ceil(viewportHeight.value / rowHeight.value) + VIRTUAL_BUFFER * 2
      return Math.min(totalRows.value, startIndex.value + count)
    })
    const visibleItems = computed(() => flatTree.value.slice(startIndex.value, endIndex.value))
    const topPad = computed(() => startIndex.value * rowHeight.value)
    const bottomPad = computed(() => (totalRows.value - endIndex.value) * rowHeight.value)

    function onScroll() {
      const el = scrollRef.value
      if (el) scrollTop.value = el.scrollTop
    }

    const imagePreviews = reactive({})
    const loadingImages = new Set()
    const IMAGE_PREVIEW_CONCURRENCY = 5
    let imagePreviewQueue = []
    let imagePreviewActive = 0

    async function _processImageQueue() {
      while (imagePreviewQueue.length > 0 && imagePreviewActive < IMAGE_PREVIEW_CONCURRENCY) {
        const path = imagePreviewQueue.shift()
        if (imagePreviews[path] || loadingImages.has(path)) continue
        imagePreviewActive++
        loadingImages.add(path)
        try {
          const res = await fetch(`/api/command/read-file-base64?path=${encodeURIComponent(path)}`, {
            credentials: 'include',
          })
          const data = await res.json()
          if (data.success) {
            imagePreviews[path] = `data:${data.mime};base64,${data.base64}`
          }
        } catch (err) {
          console.error('Error al cargar preview de imagen:', err.message)
        } finally {
          imagePreviewActive--
          loadingImages.delete(path)
          _processImageQueue()
        }
      }
    }

    function loadImagePreview(path) {
      if (imagePreviews[path] || loadingImages.has(path)) return
      imagePreviewQueue.push(path)
      _processImageQueue()
    }

    function handleSelectFile(path, name) {
      selectedFile.value = path
      emit('file-selected', { path, name })
    }

    function handleFileClick(path, name) {
      if (clickTimer) {
        clearTimeout(clickTimer)
        clickTimer = null
        openFile(path)
        return
      }
      clickTimer = setTimeout(() => {
        clickTimer = null
        handleSelectFile(path, name)
      }, 250)
    }

    function isEnvFile(name) {
      return /^\.env$|^\.env\.[a-zA-Z0-9_-]{1,8}$/.test(name)
    }

    function isImageFile(name) {
      const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : ''
      return IMAGE_EXTENSIONS.has(ext)
    }

    async function openFile(path) {
      const name = path.split('/').pop() || path
      selectedFile.value = path
      if (name.toLowerCase().endsWith('.csv')) {
        mostrar_modal(CsvViewerModal, `CSV: ${name}`, { filePath: path }, { size: 'full' })
      } else if (isImageFile(name)) {
        mostrar_modal(ImageViewerModal, `Imagen: ${name}`, { filePath: path }, { size: 'full' })
      } else {
        mostrar_modal(FileEditorModal, `Editar: ${name}`, { filePath: path, sessionId: props.sessionId }, { size: 'full' })
      }
    }

    function getFileIcon(node) {
      if (node.type === 'directory') return '\u{1F4C1}'
      const name = node.name.toLowerCase()
      if (name === '.env' || /^\.env\.[a-zA-Z0-9_-]{1,8}$/.test(name)) return '\u{1F511}'
      const ext = node.name.includes('.') ? node.name.split('.').pop().toLowerCase() : ''
      return FILE_ICONS[ext] || '\u{1F4C4}'
    }

    function reloadTree() {
      if (props.sessionId) fileTreeStore.fetchTree(props.sessionId)
    }

    async function handleToggleDirectory(path) {
      if (props.sessionId) await fileTreeStore.toggleDirectory(props.sessionId, path)
    }

    function handleIsExpanded(path) {
      return props.sessionId ? fileTreeStore.isExpanded(props.sessionId, path) : false
    }

    const menuRef = ref(null)

    function onContextMenu(event, item) {
      ctxMenu.value = {
        show: true,
        x: event.clientX,
        y: event.clientY,
        path: item.node.path,
        fullPath: item.node.path,
        type: item.node.type,
        // El botón «⋮» referencia a su fila, no a sí mismo.
        target: event.target.closest('.tree-more-btn') ? event.target.closest('.tree-node') : event.target,
      }
      nextTick(() => {
        if (menuRef.value) {
          const adjusted = adjustContextMenuPosition(menuRef.value, ctxMenu.value.x, ctxMenu.value.y)
          ctxMenu.value.x = adjusted.x
          ctxMenu.value.y = adjusted.y
        }
      })
    }

    function closeCtxMenu() {
      ctxMenu.value.show = false
    }

    function openRenameModal() {
      const filePath = ctxMenu.value.path
      const currentName = filePath.split('/').pop() || filePath
      closeCtxMenu()
      mostrar_modal(
        RenameModal,
        'Renombrar',
        { path: filePath, currentName, sessionId: props.sessionId }
      )
    }

    function copyRelativePath() {
      const rootPath = tree.value ? tree.value.path || '' : ''
      const relativePath = ctxMenu.value.path.startsWith(rootPath + '/')
        ? ctxMenu.value.path.slice(rootPath.length + 1)
        : ctxMenu.value.path
      navigator.clipboard.writeText(relativePath).catch(err => {
        console.error('Error al copiar ruta relativa:', err)
      })
      closeCtxMenu()
    }

    function copyFullPath() {
      navigator.clipboard.writeText(ctxMenu.value.fullPath).catch(err => {
        console.error('Error al copiar ruta completa:', err)
      })
      closeCtxMenu()
    }

    function confirmDeleteFile() {
      const filePath = ctxMenu.value.path
      const fileName = filePath.split('/').pop() || filePath
      const confirmed = confirm(`¿Eliminar archivo "${fileName}"?\n\nRuta: ${filePath}\n\nEsta acción no se puede deshacer.`)
      if (confirmed) {
        deleteFile(filePath)
      }
      closeCtxMenu()
    }

    function copyComponentRef() {
      const { buildComponentRef } = useComponentContextMenu()
      const ref = buildComponentRef(ctxMenu.value.target)
      if (ref) {
        navigator.clipboard.writeText(ref).catch(err => console.error('Error al copiar referencia:', err))
      }
      closeCtxMenu()
    }

    function copyName() {
      const name = ctxMenu.value.path.split('/').pop() || ctxMenu.value.path
      navigator.clipboard.writeText(name).catch(err => {
        console.error('Error al copiar nombre:', err)
      })
      closeCtxMenu()
    }

    async function copyFileContent() {
      const filePath = ctxMenu.value.path
      try {
        const res = await fetch(`/api/command/read-file?path=${encodeURIComponent(filePath)}`, {
          credentials: 'include',
        })
        const data = await res.json()
        if (data.success) {
          await navigator.clipboard.writeText(data.content)
        } else {
          mostrar_alerta(`Error al leer archivo: ${data.error}`)
        }
      } catch (err) {
        console.error('Error al copiar contenido del archivo:', err)
        mostrar_alerta(`Error al copiar contenido: ${err.message}`)
      }
      closeCtxMenu()
    }

    async function openInExplorer() {
      const targetPath = ctxMenu.value.path
      try {
        const res = await fetch('/api/command/open-in-explorer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ path: targetPath }),
        })
        const data = await res.json()
        if (!data.success) {
          console.error('Error al abrir en explorador:', data.error)
        }
      } catch (err) {
        console.error('Error al abrir en explorador:', err)
      }
      closeCtxMenu()
    }

    function confirmDeleteDirectory() {
      const dirPath = ctxMenu.value.path
      const dirName = dirPath.split('/').pop() || dirPath
      const confirmed = confirm(`¿Eliminar directorio "${dirName}" y todo su contenido?\n\nRuta: ${dirPath}\n\nEsta acción no se puede deshacer.`)
      if (confirmed) {
        deleteDirectory(dirPath)
      }
      closeCtxMenu()
    }

    async function deleteDirectory(dirPath) {
      try {
        const res = await fetch('/api/command/delete-directory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ path: dirPath }),
        })
        const data = await res.json()
        if (data.success) {
          if (props.sessionId) {
            selectedFile.value = null
            emit('file-selected', null)
            fileTreeStore.fetchTree(props.sessionId)
          }
        } else {
          mostrar_alerta(`Error al eliminar directorio: ${data.error}`)
        }
      } catch (err) {
        console.error('Error al eliminar directorio:', err)
        mostrar_alerta(`Error al eliminar directorio: ${err.message}`)
      }
    }

    async function deleteFile(filePath) {
      try {
        const res = await fetch('/api/command/delete-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ path: filePath }),
        })
        const data = await res.json()
        if (data.success) {
          if (props.sessionId) {
            selectedFile.value = null
            emit('file-selected', null)
            fileTreeStore.fetchTree(props.sessionId)
          }
        } else {
          mostrar_alerta(`Error al eliminar archivo: ${data.error}`)
        }
      } catch (err) {
        console.error('Error al eliminar archivo:', err)
        mostrar_alerta(`Error al eliminar archivo: ${err.message}`)
      }
    }

    const imagePreviewsQueued = new Set()

    function updateViewportHeight() {
      const el = scrollRef.value
      // Con el árbol oculto (v-show) el alto es 0: se conserva el último valor.
      if (!el || el.clientHeight === 0) return
      const wasHidden = el.dataset.wasHidden === 'true'
      delete el.dataset.wasHidden
      viewportHeight.value = el.clientHeight
      // El navegador puede perder el scroll de un elemento que estuvo oculto.
      if (wasHidden) el.scrollTop = scrollTop.value
    }

    watch(visibleItems, (items) => {
      if (!items) return
      for (const item of items) {
        if (item.node.type === 'file' && isImageFile(item.node.name)) {
          const p = item.node.path
          if (!imagePreviewsQueued.has(p)) {
            imagePreviewsQueued.add(p)
            loadImagePreview(p)
          }
        }
      }
    }, { immediate: true, deep: false })

    let resizeObserver = null

    function attachResizeObserver() {
      detachResizeObserver()
      const el = scrollRef.value
      if (!el) return
      resizeObserver = new ResizeObserver(() => {
        if (el.clientHeight === 0) el.dataset.wasHidden = 'true'
        updateViewportHeight()
      })
      resizeObserver.observe(el)
    }

    function detachResizeObserver() {
      if (resizeObserver) {
        resizeObserver.disconnect()
        resizeObserver = null
      }
    }

    onBeforeUnmount(() => {
      if (clickTimer) clearTimeout(clickTimer)
      detachResizeObserver()
    })

    watch(() => props.sessionId, (newId) => {
      scrollTop.value = 0
      if (newId) fileTreeStore.fetchTree(newId)
    }, { immediate: true })

    watch(() => loading.value, async () => {
      if (!loading.value) {
        await nextTick()
        updateViewportHeight()
        attachResizeObserver()
      }
    })

    onMounted(() => {
      updateViewportHeight()
      attachResizeObserver()
    })

    return {
      isMobile, tree, loading, error, flatTree, selectedFile, ctxMenu, fileTreeStore,
      imagePreviews, isImageFile,
      visibleItems, topPad, bottomPad, scrollRef, onScroll,
      getFileIcon, reloadTree, handleToggleDirectory, handleIsExpanded,
      handleSelectFile, handleFileClick, openFile,
      menuRef, onContextMenu, closeCtxMenu, copyRelativePath, copyFullPath, copyComponentRef, copyName, copyFileContent,
      openInExplorer, openRenameModal, confirmDeleteFile, confirmDeleteDirectory, deleteDirectory, deleteFile,
    }
  },
}
</script>

<style scoped>
.file-tree-panel {
  font-size: 0.75rem;
  color: #d1d5db;
  min-height: 0;
  overflow: hidden;
}
.tree-header {
  border-bottom: 1px solid #374151;
  white-space: nowrap;
  min-height: 26px;
}
.tree-refresh-btn {
  color: #9ca3af;
  font-size: 0.85rem;
  line-height: 1;
}
.tree-refresh-btn:hover:not(:disabled) {
  color: #e0e0e0;
}
.tree-node {
  cursor: default;
  height: 24px;
  line-height: 24px;
  white-space: nowrap;
  transition: background 0.1s;
  user-select: none;
}
.tree-more-btn {
  width: 44px;
  height: 100%;
  background: none;
  border: none;
  color: #9ca3af;
  font-size: 1rem;
}
.tree-virtual-spacer {
  width: 1px;
  flex-shrink: 0;
}
.tree-node:hover {
  background: rgba(117, 170, 219, 0.08);
}
.tree-node.tree-selected {
  background: rgba(117, 170, 219, 0.18);
}
.tree-node.tree-directory {
  cursor: pointer;
}
.tree-toggle,
.tree-toggle-placeholder {
  width: 14px;
  text-align: center;
  font-size: 0.65rem;
  color: #9ca3af;
  flex-shrink: 0;
}
.tree-icon {
  width: 18px;
  text-align: center;
  font-size: 0.8rem;
  margin-right: 4px;
}
.tree-name {
  color: #d1d5db;
}
.tree-image-thumb {
  width: 18px;
  height: 18px;
  object-fit: cover;
  border-radius: 2px;
}
.tree-image-loading {
  font-size: 0.8rem;
}
.context-menu-backdrop {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  z-index: 1040;
}
.context-menu {
  position: fixed;
  max-height: calc(100vh - 16px);
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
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
.tree-loading-spinner {
  display: inline-block;
  width: 10px;
  height: 10px;
  border: 2px solid #9ca3af;
  border-top-color: transparent;
  border-radius: 50%;
  animation: tree-spin 0.6s linear infinite;
}
@keyframes tree-spin {
  to { transform: rotate(360deg); }
}
@media (pointer: coarse) {
  .tree-node {
    height: 44px;
    line-height: 44px;
  }
}
</style>

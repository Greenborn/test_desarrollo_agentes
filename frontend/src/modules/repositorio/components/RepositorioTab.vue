<template>
  <div v-if="!activeSessionId" class="flex-grow-1 d-flex align-items-center justify-content-center text-muted small">
    Seleccione una conversación para ver su repositorio
  </div>
  <GitRepoView
    v-else
    :key="activeSessionId"
    class="flex-grow-1"
    :cargar="cargar"
    :directorio="directorio"
    :zoom="gitStore.gitZoom"
    mensaje-sin-repo="El directorio base de la sesión no contiene un repositorio Git"
    @update:zoom="gitStore.setGitZoom"
    @datos="guardarRamaActual"
  />
</template>

<script>
import { computed, onMounted } from 'vue'
import { GitRepoView } from '@greenborn/vue-greenborn-git-graph'
import { useChatStore } from '../../../stores/chat.js'
import { useGitStore } from '../../../stores/git.js'

async function postCommand(ruta, body) {
  const res = await fetch(`/api/command/${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  return res.json()
}

export default {
  components: { GitRepoView },
  setup() {
    const chatStore = useChatStore()
    const gitStore = useGitStore()
    const activeSessionId = computed(() => chatStore.activeSessionId)
    const directorio = computed(() => {
      const session = chatStore.sessions.find(s => s.id === activeSessionId.value)
      return session?.cwd ? session.cwd : ''
    })

    async function cargar({ maxCount }) {
      const sessionId = activeSessionId.value
      const verificacion = await postCommand('git-verify', { sessionId })
      if (!verificacion.isRepo) return { isRepo: false }
      const datos = await postCommand('git-log-structured', { sessionId, maxCount })
      if (!datos.success) throw new Error(datos.error)
      return { ...datos, isRepo: true, rootPath: verificacion.rootPath, sessionId }
    }

    function guardarRamaActual({ sessionId, branches }) {
      const actual = branches.find(b => b.isCurrent)
      gitStore.branchBySession[sessionId] = actual ? actual.name : null
    }

    onMounted(() => gitStore.loadZoom('git'))

    return { gitStore, activeSessionId, directorio, cargar, guardarRamaActual }
  },
}
</script>

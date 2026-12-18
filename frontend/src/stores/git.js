import { defineStore } from 'pinia'
import { ref } from 'vue'
import { settingSet, settingGet } from '../services/settingService.js'

const API = '/api'
const DEFAULT_LIMIT = 200
const LIMIT_STEP = 200

export const useGitStore = defineStore('git', () => {
  const isGitRepo = ref(false)
  const repoPath = ref('')
  const cwd = ref('')
  const branchBySession = ref({})
  const branches = ref([])
  const tags = ref([])
  const structuredCommits = ref([])
  const remotes = ref([])
  const totalCommits = ref(0)
  const commitLimit = ref(DEFAULT_LIMIT)
  const lastUpdated = ref(null)
  const gitZoom = ref(100)
  const chatZoom = ref(100)
  const loading = ref(false)
  const _repoRequestToken = ref(0)
  const _repoLoadingSession = ref(null)

  function getCurrentBranch(sessionId) {
    if (!sessionId) return null
    return branchBySession.value[sessionId] || null
  }

  // opts.force: relanza aunque haya una carga en curso (refresco manual).
  // opts.limit: cantidad de commits a pedir (por defecto la actual).
  async function fetchRepoData(sessionId, opts = {}) {
    if (opts.limit !== undefined) commitLimit.value = opts.limit
    if (!sessionId) {
      loading.value = false
      isGitRepo.value = false
      cwd.value = ''
      return
    }
    // Evita relanzar una carga ya en curso para la misma sesión.
    if (!opts.force && _repoLoadingSession.value && String(_repoLoadingSession.value) === String(sessionId) && loading.value) {
      return
    }
    _repoLoadingSession.value = sessionId
    const token = ++_repoRequestToken.value
    loading.value = true
    try {
      const verifyRes = await fetch(`${API}/command/git-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId }),
      })
      const verifyData = await verifyRes.json()
      if (token !== _repoRequestToken.value) return

      if (!verifyData.isRepo) {
        isGitRepo.value = false
        loading.value = false
        return
      }

      isGitRepo.value = true
      repoPath.value = verifyData.rootPath || ''

      const structRes = await fetch(`${API}/command/git-log-structured`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId, maxCount: commitLimit.value }),
      })
      const structData = await structRes.json()
      if (token !== _repoRequestToken.value) return

      if (structData.success) {
        structuredCommits.value = structData.commits
        remotes.value = structData.remotes || []
        totalCommits.value = structData.total || structData.commits.length
        lastUpdated.value = Date.now()
        branches.value = structData.branches || []
        const current = structData.branches.find(b => b.isCurrent)
        branchBySession.value[sessionId] = current ? current.name : null
        tags.value = structData.tags || []
      } else {
        console.error('Error al obtener el log del repositorio:', structData.error)
      }
    } catch (err) {
      if (token !== _repoRequestToken.value) return
      console.error('Error al obtener datos del repositorio:', err)
      isGitRepo.value = false
    } finally {
      if (token === _repoRequestToken.value) {
        loading.value = false
        _repoLoadingSession.value = null
      }
    }
  }

  function loadMoreCommits(sessionId) {
    return fetchRepoData(sessionId, { force: true, limit: commitLimit.value + LIMIT_STEP })
  }

  async function fetchGitBranch(sessionId) {
    if (!sessionId) {
      return
    }
    try {
      const verifyRes = await fetch(`${API}/command/git-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId }),
      })
      const verifyData = await verifyRes.json()
      if (!verifyData.isRepo) {
        branchBySession.value[sessionId] = 'Sin repo'
        return
      }
      const branchRes = await fetch(`${API}/command/git`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ command: 'rev-parse --abbrev-ref HEAD', sessionId }),
      })
      const branchData = await branchRes.json()
      if (branchData.success && branchData.stdout) {
        branchBySession.value[sessionId] = branchData.stdout.trim()
      } else {
        branchBySession.value[sessionId] = 'HEAD'
      }
    } catch (err) {
      console.error('Error al obtener rama actual:', err.message)
      branchBySession.value[sessionId] = 'Sin repo'
    }
  }

  async function runGitCommand(sessionId, command) {
    const res = await fetch(`${API}/command/git`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ command, sessionId }),
    })
    return res.json()
  }

  async function fetchBranches(sessionId) {
    try {
      const res = await fetch(`${API}/command/git-list-branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId }),
      })
      return res.json()
    } catch (err) {
      console.error('Error al listar ramas:', err.message)
      return { branches: [], current: null }
    }
  }

  async function loadZoom(type) {
    const key = type === 'chat' ? 'chat_zoom' : 'git_graph_zoom'
    try {
      const data = await settingGet(key)
      if (data.value !== null && data.value !== undefined) {
        const val = parseInt(data.value, 10) || 100
        if (type === 'chat') chatZoom.value = val
        else gitZoom.value = val
      }
    } catch (err) {
      console.error(`Error al cargar zoom (${key}):`, err)
    }
  }

  async function saveZoom(type, val) {
    const key = type === 'chat' ? 'chat_zoom' : 'git_graph_zoom'
    try {
      await settingSet(key, String(val))
    } catch (err) {
      console.error(`Error al guardar zoom (${key}):`, err)
    }
  }

  function zoomIn(type) {
    const current = type === 'chat' ? chatZoom.value : gitZoom.value
    const val = Math.min(200, current + 10)
    if (type === 'chat') chatZoom.value = val
    else gitZoom.value = val
    saveZoom(type, val)
  }

  function zoomOut(type) {
    const current = type === 'chat' ? chatZoom.value : gitZoom.value
    const val = Math.max(50, current - 10)
    if (type === 'chat') chatZoom.value = val
    else gitZoom.value = val
    saveZoom(type, val)
  }

  function resetZoom(type) {
    if (type === 'chat') chatZoom.value = 100
    else gitZoom.value = 100
    saveZoom(type, 100)
  }

  function setCwd(path) {
    cwd.value = path
  }

  function reset() {
    isGitRepo.value = false
    repoPath.value = ''
    cwd.value = ''
    branchBySession.value = {}
    branches.value = []
    tags.value = []
    structuredCommits.value = []
    remotes.value = []
    totalCommits.value = 0
    commitLimit.value = DEFAULT_LIMIT
    lastUpdated.value = null
    gitZoom.value = 100
    chatZoom.value = 100
    loading.value = false
  }

  return {
    isGitRepo, repoPath, cwd, branchBySession, branches, tags,
    structuredCommits, remotes, totalCommits, commitLimit, lastUpdated, gitZoom, chatZoom, loading,
    getCurrentBranch,
    fetchRepoData, loadMoreCommits, fetchGitBranch, runGitCommand, fetchBranches,
    loadZoom, saveZoom, zoomIn, zoomOut, resetZoom, setCwd, reset,
  }
})

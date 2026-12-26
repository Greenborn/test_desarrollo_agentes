import { defineStore } from 'pinia'
import { ref } from 'vue'
import { settingSet, settingGet } from '../services/settingService.js'

const API = '/api'

export const useGitStore = defineStore('git', () => {
  const branchBySession = ref({})
  const gitZoom = ref(100)
  const chatZoom = ref(100)

  function getCurrentBranch(sessionId) {
    if (!sessionId) return null
    return branchBySession.value[sessionId] || null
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

  function setGitZoom(val) {
    gitZoom.value = val
    saveZoom('git', val)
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

  function reset() {
    branchBySession.value = {}
    gitZoom.value = 100
    chatZoom.value = 100
  }

  return {
    branchBySession, gitZoom, chatZoom,
    getCurrentBranch,
    fetchGitBranch, runGitCommand, fetchBranches,
    loadZoom, saveZoom, setGitZoom, zoomIn, zoomOut, resetZoom, reset,
  }
})

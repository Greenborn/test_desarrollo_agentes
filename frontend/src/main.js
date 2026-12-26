import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap'
import '@greenborn/vue-greenborn-panels/style.css'
import '@greenborn/vue-greenborn-git-graph/style.css'
import '@greenborn/vue-table-editor/style.css'
import './assets/styles/app.css'

import { useAuthStore } from './stores/auth.js'
import { initModules } from './modules/index.js'

initModules()

import './composables/commands/iniciarNavegador.js'
import './composables/commands/nuevaFuncionalidad.js'
import './composables/commands/gastosAll.js'
import './composables/commands/gastosProyecto.js'
import './composables/commands/cd.js'
import './composables/commands/arbolDirectorios.js'
import './composables/commands/funcionalidadesListar.js'
import './composables/commands/redmineTest.js'
import './composables/commands/redmineProyectos.js'
import './composables/commands/redmineTickets.js'
import './composables/commands/redmineImportarTickets.js'
import './composables/commands/redmineImportarProyectos.js'
import './composables/commands/git.js'
import './composables/commands/chatSetTicket.js'
import './composables/commands/chatSetWorkspace.js'
import './composables/commands/chatGetTicket.js'
import './composables/commands/chatTicketEdit.js'
import './composables/commands/redmineCrearTicket.js'
import './composables/commands/redmineCrearProyecto.js'
import './composables/commands/repoCrearRama.js'
import './composables/commands/generarCommit.js'
import './composables/commands/despliegue.js'
import './composables/commands/despliegueCrearConfig.js'
import './composables/commands/extraerFormularios.js'
import './composables/commands/navegadorEventosIniciar.js'
import './composables/commands/navegadorEventosDetener.js'
import './composables/commands/resolucionesGetAll.js'
import './composables/commands/resolucionGetDefault.js'
import './composables/commands/resolucionSetDefault.js'
import './composables/commands/templates.js'
import './composables/commands/redmineComentariosListar.js'
import './composables/commands/redmineComentariosEnviar.js'
import './composables/commands/chatTicketComentar.js'
import './composables/commands/proyectoVarListar.js'
import './composables/commands/proyectoVarCrear.js'
import './composables/commands/proyectoVarActualizar.js'
import './composables/commands/proyectoVarEliminar.js'
import './composables/commands/proyectoColorSet.js'
import './composables/commands/ambientesListar.js'
import './composables/commands/ambientesMerge.js'
import './composables/commands/ambientesDiff.js'
import './composables/commands/ambientesDiffComentar.js'
import './composables/commands/navegadorGrabacionObtener.js'
import './composables/commands/navegadorGrabacionAcciones.js'
import './composables/commands/navegadorGrabacionListar.js'
import './composables/commands/navegadorGrabacionReproducir.js'
import './composables/commands/deteccionFuncionalidades.js'
import './composables/commands/comandosPersonalizados.js'
import './composables/commands/peticion.js'
import './composables/commands/archivosListar.js'
import './composables/commands/archivosEliminar.js'
import './composables/commands/navegadorCapturarPantalla.js'
import './composables/commands/capturasListar.js'
import './composables/commands/navegadorEvaluarSelector.js'
import './composables/commands/navegadorSimularEvento.js'
import './composables/commands/terminalToggle.js'
import './composables/commands/terminalCerrar.js'
import './composables/commands/limpiarSesion.js'
import './composables/commands/dbExport.js'
import './composables/commands/ambientesSkillsRegistrar.js'
import './composables/commands/opencodeSyncSkills.js'
import './composables/commands/chatSelectTicket.js'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)

let authStore = null

function getAuth() {
  if (!authStore) {
    try {
      authStore = useAuthStore()
    } catch (err) {
      // Pinia aún no disponible: se reintenta en la próxima llamada a fetch.
      console.log('[main] No se pudo obtener el store de auth:', err)
      return null
    }
  }
  return authStore
}

// El header X-Session-Token solo se envía a nuestro propio origen. Los servicios externos
// (p. ej. la API del SGI usada por el reporte contextual) no lo permiten en CORS.
function esMismoOrigen(url) {
  const urlStr = typeof url === 'string' ? url : url.url
  return new URL(urlStr, window.location.href).origin === window.location.origin
}

const originalFetch = window.fetch.bind(window)
window.fetch = async function (url, options = {}) {
  const auth = getAuth()
  if (auth) {
    if (auth.loading) {
      return originalFetch(url, options)
    }
    const token = auth.getSessionToken()
    if (token && esMismoOrigen(url)) {
      options = { ...options }
      options.headers = options.headers ? { ...options.headers } : {}
      options.headers['X-Session-Token'] = token
    }
  }
  const res = await originalFetch(url, options)
  if (res.status === 401 && auth) {
    const urlStr = (typeof url === 'string' ? url : url.url) || ''
    if (!urlStr.includes('/api/auth/') && auth.user) {
      auth.forceLogout()
      router.push('/')
    }
  }
  return res
}

app.mount('#app')

import { defineAsyncTab } from '../../utils/asyncTab.js'

export default {
  id: 'repositorio',
  name: 'Repositorio',
  tabs: {
    sidebarRight: [
      { id: 'repositorio', label: 'Repositorio', component: defineAsyncTab(() => import('./components/RepositorioTab.vue')), priority: 45 },
    ],
  },
}

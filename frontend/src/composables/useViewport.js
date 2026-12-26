import { ref } from 'vue'

// Estado del viewport compartido por toda la aplicación. Los listeners se registran una sola
// vez, al cargar el módulo, y viven lo mismo que la aplicación.
const MOBILE_QUERY = '(max-width: 767.98px), (max-height: 500px) and (pointer: coarse)'
const TABLET_QUERY = '(min-width: 768px) and (max-width: 991.98px)'
const COARSE_QUERY = '(pointer: coarse)'

const mobileMedia = window.matchMedia(MOBILE_QUERY)
const tabletMedia = window.matchMedia(TABLET_QUERY)
const coarseMedia = window.matchMedia(COARSE_QUERY)

const isMobile = ref(false)
const isTablet = ref(false)
const isCoarsePointer = ref(false)
const viewportWidth = ref(0)
const viewportHeight = ref(0)

function update() {
  isMobile.value = mobileMedia.matches
  // Un teléfono en horizontal cae en el rango de ancho de tablet: tiene prioridad móvil.
  isTablet.value = tabletMedia.matches && !mobileMedia.matches
  isCoarsePointer.value = coarseMedia.matches
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
}

update()
for (const media of [mobileMedia, tabletMedia, coarseMedia]) {
  media.addEventListener('change', update)
}
window.addEventListener('resize', update)

export function useViewport() {
  return { isMobile, isTablet, isCoarsePointer, viewportWidth, viewportHeight }
}

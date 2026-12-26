# Plan de mejoras visuales y de experiencia de uso

Mejoras de visualización y uso del frontend en **móvil** y en **desktop a 1366x768 y 1920x1080**, divididas en puntos atómicos para que un subagente los tome de a uno.

- **G-xx**: transversales (afectan a móvil y desktop).
- **M-xx**: móvil y tablet.
- **D-xx**: desktop.

---

## 1. Diagnóstico

El layout actual es exclusivamente de escritorio: en `frontend/src` no hay ninguna `@media` ni `matchMedia`, los redimensionadores solo escuchan `mousedown`/`mousemove` y varias acciones dependen de `:hover` o del clic derecho.

### Mediciones de referencia

Origen: réplica estática del marcado de cada componente, con el CSS real de Bootstrap, los paquetes `@greenborn/*` y los estilos del proyecto, en Chromium headless. **No** se midió la aplicación en ejecución ni un dispositivo físico; los valores pueden variar según los datos y las fuentes de emojis.

| Medición | 390x844 | 1366x768 | 1920x1080 |
|---|---|---|---|
| Alto de la topbar, con ticket y rama | 144 px | 144 px | 64 px |
| Alto de la topbar, sin ticket | 144 px | 106 px | 64 px |
| Borde derecho de los botones de la topbar, con ticket | 1284 px (fuera de pantalla) | 1342 px | 1806 px |
| Pestañas visibles del panel derecho a 220 px (valor inicial) | 2 de 10 | 2 de 10 | 2 de 10 |
| Pestañas visibles de `SidebarChat` a 220 px | 2 de 5 | 2 de 5 | 2 de 5 |
| Pestañas visibles del panel inferior | 4 de 7 | 7 de 7 | 7 de 7 |
| Contenido visible en un modal con 4024 px de texto | 717 px, sin scroll | 648 px, sin scroll | 935 px, sin scroll |

Otras medidas: los botones de la topbar miden 31 px de alto y los de `LayoutControls`, 24x20 px.

---

## 2. Reglas para quien ejecute cada punto

1. Tomar **un punto por vez**, respetando sus dependencias. No mezclar puntos en un mismo cambio.
2. Releer los archivos afectados antes de editar: las referencias de este plan pueden haberse desplazado.
3. Cumplir `AGENTS.md`: JavaScript puro, sin dependencias nuevas, sin `alert()`, sin `||` como fallback de parámetros y sin `catch` que no registre el error.
4. Modales y confirmaciones: `@greenborn/vue-greenborn-modal-manager`. Pestañas: `@greenborn/vue-greenborn-panels`.
5. **No editar `node_modules`.** Los paquetes `@greenborn/*` se ajustan desde el CSS del proyecto o con su configuración pública.
6. No iniciar, detener ni reiniciar servicios sin autorización del usuario. `npm run build` en `frontend/` sirve para validar la compilación.
7. Si el cambio es significativo, actualizar `docs/ESPECIFICACION_TECNICA.md`.
8. Un punto de móvil no debe alterar el desktop, y viceversa. Revisar siempre 390x844, 1366x768 y 1920x1080.

### Resoluciones y breakpoints

| Nombre | Condición | Resoluciones de prueba |
|---|---|---|
| Móvil | `(max-width: 767.98px)`, o `(max-height: 500px) and (pointer: coarse)` | 360x800, 390x844, 844x390 |
| Tablet | 768 a 991.98 px de ancho | 768x1024 |
| Desktop compacto | `(min-width: 992px) and (max-height: 800px)` | 1366x768 |
| Desktop amplio | `(min-width: 1800px)` | 1920x1080 |

La segunda condición de móvil es necesaria porque un teléfono en horizontal (844 px) supera los 768 px de ancho.

En un navegador maximizado, el alto útil a 1366x768 es menor que 768 px. Conviene probar también 1366x650.

---

## 3. Tabla resumen, en orden de ejecución sugerido

| Orden | ID | Título | Prioridad | Dependencias |
|---|---|---|---|---|
| 1 | G-01 | Hoja de estilos global y utilidades faltantes | Alta | — |
| 2 | G-02 | Composable `useViewport` | Alta | — |
| 3 | G-03 | Viewport dinámico y áreas seguras | Alta | — |
| 4 | G-04 | Estado de paneles independiente en móvil y acotado en desktop | Alta | G-02 |
| 5 | G-05 | Scroll en el cuerpo de los modales | Alta | G-01 |
| 6 | G-06 | Tema oscuro en los modales | Alta | G-01 |
| 7 | G-07 | Pestañas desplazables | Alta | G-01 |
| 8 | G-08 | Acceso explícito a la barra de comandos | Alta | — |
| 9 | G-09 | Confirmación al eliminar una conversación | Alta | — |
| 10 | G-10 | Doble escape en bloques de código | Alta | — |
| 11 | M-01 | `SidebarChat` como cajón lateral | Alta | G-02, G-03, G-04 |
| 12 | M-02 | `SidebarRight` a pantalla completa | Alta | G-02, G-04, G-07 |
| 13 | M-03 | Panel inferior como hoja | Alta | G-02, G-04, G-07 |
| 14 | M-04 | Topbar compacta en móvil | Alta | G-02 |
| 15 | M-05 | Acciones del ticket en un menú | Alta | M-04 |
| 16 | D-01 | Topbar de una sola fila a 1366 px | Alta | M-05 |
| 17 | D-02 | Alto del panel inferior acotado | Alta | G-04 |
| 18 | D-03 | Ancho mínimo garantizado para el chat | Alta | G-04 |
| 19 | M-06 | Acciones de sesión sin hover | Alta | G-09, M-01 |
| 20 | M-07 | Acciones de mensaje sin clic derecho | Alta | G-02 |
| 21 | M-08 | Compositor de DeepSeek en móvil | Alta | G-02, G-03 |
| 22 | M-09 | Barra de comandos usable en táctil | Alta | G-02, G-08 |
| 23 | M-10 | Evitar el zoom automático en iOS | Alta | G-01 |
| 24 | M-11 | Modales a pantalla completa | Alta | G-03, G-05 |
| 25 | G-11 | Tablas Markdown con scroll propio | Media | G-01 |
| 26 | G-12 | Redimensionadores con Pointer Events | Media | — |
| 27 | G-13 | Barra flotante de sesiones y botón de chat | Media | G-01 |
| 28 | G-14 | Colores centralizados y contraste | Media | G-01 |
| 29 | G-15 | Escala tipográfica del layout y el chat | Media | G-01 |
| 30 | M-12 | Áreas táctiles de 44 px | Media | G-01 |
| 31 | M-13 | Tablas como tarjetas | Media | M-02, M-03 |
| 32 | M-14 | Mensajes y formularios del chat | Media | G-01 |
| 33 | M-15 | Terminales en móvil | Media | G-02, G-03 |
| 34 | M-16 | Archivos: lista o vista previa | Media | M-02 |
| 35 | M-17 | Capturas: lista o vista previa | Media | M-02 |
| 36 | M-18 | Skills: una sección por vez | Media | M-02 |
| 37 | M-19 | Editor de archivos | Media | M-11 |
| 38 | M-20 | Detalle de captura | Media | M-11 |
| 39 | M-21 | Mejorar descripción con IA | Media | M-11 |
| 40 | M-22 | Detalle de ticket y proyecto | Media | — |
| 41 | M-23 | Configuración en móvil | Media | M-11 |
| 42 | M-27 | Teléfono en horizontal | Media | M-01, M-02, M-03, M-04 |
| 43 | M-28 | Tablet vertical | Media | M-01, M-02 |
| 44 | D-04 | Ancho inicial del panel derecho | Media | D-03, G-07 |
| 45 | D-05 | Ancho de lectura del chat a 1920 px | Media | G-01 |
| 46 | D-06 | Modales de trabajo a alto completo | Media | G-05 |
| 47 | D-07 | Densidad compacta a 1366x768 | Media | G-15 |
| 48 | D-08 | Alto de terminales según el espacio | Media | — |
| 49 | D-09 | Un solo scroll en Comandos | Media | — |
| 50 | D-10 | Pestañas multicolumna en paneles angostos | Media | M-16, M-17, M-18 |
| 51 | D-13 | Barra de comandos sin saltos de layout | Media | G-08 |
| 52 | G-16 | Escala tipográfica de módulos y herramientas | Baja | G-15 |
| 53 | G-17 | Íconos que no se muestran | Baja | — |
| 54 | G-18 | Etiquetas accesibles y foco visible | Baja | — |
| 55 | M-24 | Eventos del navegador | Baja | M-03 |
| 56 | M-25 | Logs de consola y de red | Baja | M-03 |
| 57 | M-26 | Repositorio en paneles angostos | Baja | M-02 |
| 58 | M-29 | Inicio de sesión | Baja | G-03 |
| 59 | D-11 | Detalle de ticket y proyecto a 1920 px | Baja | M-22 |
| 60 | D-12 | Configuración a 1920 px | Baja | — |
| 61 | D-14 | Restablecer paneles con doble clic | Baja | G-12 |
| 62 | D-15 | Ayuda y plantillas en modales más anchos | Baja | G-05 |
| 63 | D-16 | Maximizar el panel inferior | Baja | D-02 |

---

## 4. Puntos transversales (G)

### G-01 — Hoja de estilos global y utilidades faltantes

- **Problema observado:** no hay un archivo CSS propio del proyecto; los estilos globales están repartidos en bloques `<style>` sin `scoped`. Además, se usan las clases `min-width-0`, `min-w-0` y `min-h-0`, que no define Bootstrap ni el proyecto. Por eso `text-truncate` no recorta: en la réplica, un título largo en la lista de sesiones ocupó 424 px en un contenedor de 204 px.
- **Cambio propuesto:** crear `frontend/src/assets/styles/app.css` e importarlo en `main.js` después de los demás CSS. Definir ahí las tres utilidades (`min-width: 0` y `min-height: 0`) y mover las reglas `html, body` y `.blink` de `ChatWindow.vue`. Los puntos siguientes agregan sus reglas globales en este archivo.
- **Archivos afectados:** `frontend/src/assets/styles/app.css` (nuevo), `frontend/src/main.js`, `frontend/src/components/chat/ChatWindow.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** con el sidebar a 220 px, un título de 60 caracteres termina en puntos suspensivos y la fila no supera el ancho del contenedor.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-02 — Composable `useViewport`

- **Problema observado:** ningún componente puede saber si está en móvil, y mover paneles a cajones requiere lógica además de CSS.
- **Cambio propuesto:** crear `useViewport.js`, que exponga los refs compartidos `isMobile`, `isTablet` e `isCoarsePointer` a partir de `window.matchMedia`, con las condiciones de la sección 2. Registrar los listeners una sola vez para toda la aplicación.
- **Archivos afectados:** `frontend/src/composables/useViewport.js` (nuevo).
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** al cambiar el ancho de 1366 a 390 px, `isMobile` pasa a `true` sin recargar; a 844x390 con puntero táctil también es `true`.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-03 — Viewport dinámico y áreas seguras

- **Problema observado:** `DashboardView.vue` y `LoginView.vue` usan `vh-100`. En móvil, `100vh` incluye el espacio de la barra del navegador, así que el borde inferior puede quedar tapado. El meta viewport de `index.html` no define `viewport-fit` ni cómo reaccionar al teclado virtual.
- **Cambio propuesto:** definir en `app.css` (o en un `<style>` propio si G-01 no está hecho) la clase `.app-viewport` con `height: 100vh; height: 100dvh;` y usarla en lugar de `vh-100`. Agregar `viewport-fit=cover, interactive-widget=resizes-content` al meta viewport. Aplicar `env(safe-area-inset-*)` a la topbar y al borde inferior.
- **Archivos afectados:** `frontend/index.html`, `frontend/src/views/DashboardView.vue`, `frontend/src/views/LoginView.vue`, `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** en Android Chrome e iOS Safari, el borde inferior del dashboard se ve completo con la barra del navegador visible y la página no tiene scroll vertical. Safari no admite `interactive-widget`; ese caso se resuelve en M-08.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-04 — Estado de paneles independiente en móvil y acotado en desktop

- **Problema observado:** `stores/ui.js` guarda anchos en píxeles y estados de colapso en settings y en las prefs de cada sesión, sin distinguir el dispositivo. Colapsar un panel en el teléfono lo colapsa también en desktop. Además, `loadLayoutPrefs` solo aplica un mínimo: un ancho guardado a 1920 px se restaura igual a 1366 px.
- **Cambio propuesto:**
  1. Agregar al store `mobilePanel`, con los valores `null`, `'chats'`, `'right'` o `'bottom'`. Vive solo en memoria y permite un único panel abierto por vez.
  2. Con `isMobile` activo, los `toggle*` modifican solo `mobilePanel` y no llaman a `saveLayoutPrefs` ni a `persistPanelState`.
  3. En desktop, calcular tamaños **efectivos** acotados al viewport, sin sobrescribir el valor guardado. Recalcularlos al cambiar el tamaño de la ventana.
- **Archivos afectados:** `frontend/src/stores/ui.js`, `frontend/src/components/layout/LayoutControls.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** abrir y cerrar paneles a 390 px no genera peticiones de guardado de layout. Un ancho de 900 px guardado a 1920 px se ve acotado a 1366 px y vuelve a 900 px al regresar a 1920 px.
- **Dependencias:** G-02.
- **Prioridad:** Alta.

### G-05 — Scroll en el cuerpo de los modales

- **Problema observado:** el paquete de modales define `.gmm-content-wrapper { overflow: hidden }` y limita el diálogo a `92vh`. Los componentes sin scroll propio quedan cortados. Es el caso de `HelpModal.vue`, cuya lista de comandos es larga, y de `TemplateEditorModal.vue`, con un editor de al menos 400 px. En la réplica a 1366x768 se veían 648 px de 4024, sin forma de llegar al resto.
- **Cambio propuesto:** en `app.css`, aplicar `overflow-y: auto` a `.gmm-dialog .gmm-content-wrapper`, con especificidad suficiente para imponerse al paquete. Revisar que los modales con scroll interno (`FileEditorModal`, `GestionSyncModal`, `SettingsView`, `CsvViewerModal`) no muestren doble barra.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** a 1366x768 y 390x844 se puede llegar al último comando de la ayuda y a los botones del editor de plantillas. Ningún modal muestra dos barras verticales.
- **Dependencias:** G-01.
- **Prioridad:** Alta.

### G-06 — Tema oscuro en los modales

- **Problema observado:** la aplicación es oscura, pero `.gmm-dialog` tiene fondo blanco y nada en el proyecto lo redefine. Los textos `text-light` directamente sobre el diálogo quedan casi invisibles, con un contraste de 1,05:1. Ocurre en las etiquetas de `WorkspaceFormModal.vue`, el título de `VariableDetailModal.vue` y el encabezado de notas de `CapturaDetailModal.vue`.
- **Cambio propuesto:** redefinir en `app.css` los colores de `.gmm-dialog`, `.gmm-header`, `.gmm-footer`, los botones del encabezado y `.gmm-btn-secondary`, usando la paleta existente (`#1a1a2e`, `#1a2744`, `#374151`, `#e0e0e0`). Aclarar también `--gmm-alerta-color` para cada tipo de alerta.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** las etiquetas de «Nuevo espacio de trabajo» se leen con contraste de al menos 4,5:1. Alertas, confirmaciones y configuración se ven con fondo oscuro.
- **Dependencias:** G-01.
- **Prioridad:** Alta.

### G-07 — Pestañas desplazables

- **Problema observado:** `.gp-tab-bar` usa `overflow: hidden` y no ofrece menú de desborde. Con el panel derecho en su ancho inicial de 220 px se ven 2 de 10 pestañas, y las demás son inaccesibles sin ensanchar el panel.
- **Cambio propuesto:** en `app.css`, dar a `.gp-tab-bar` `overflow-x: auto` con barra fina, y a `.gp-tab-btn` `flex-shrink: 0`. En los tres paneles, desplazar la pestaña activa a la vista con `scrollIntoView({ block: 'nearest', inline: 'nearest' })` al cambiarla. Agregar un degradado lateral cuando haya más contenido.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/layout/SidebarRight.vue`, `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/layout/DevInstancePanel.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** con el panel derecho a 220 px se llega a las 10 pestañas con rueda, trackpad o dedo. Al restaurar una sesión, su pestaña activa queda visible. El reordenamiento con mouse sigue funcionando.
- **Dependencias:** G-01.
- **Prioridad:** Alta.

### G-08 — Acceso explícito a la barra de comandos

- **Problema observado:** `GlobalCommandBar.vue` solo aparece cuando el mouse se mueve dentro de los 15 px superiores (`onMouseMove`). En táctil no hay un acceso confiable y en desktop no existe ningún botón ni atajo que la dé a conocer.
- **Cambio propuesto:** agregar `commandBarVisible` al store `ui`, un botón «Comandos» en la topbar y el atajo `Ctrl+K` / `Cmd+K`. No interceptar el atajo si el foco está en una terminal xterm. El botón debe excluirse de `onDocumentClick`, que de otro modo cerraría la barra al abrirla.
- **Archivos afectados:** `frontend/src/components/layout/GlobalCommandBar.vue`, `frontend/src/components/layout/Topbar.vue`, `frontend/src/stores/ui.js`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** el botón y el atajo abren la barra con el foco en el campo; `Escape` la cierra. En un dispositivo táctil se puede ejecutar `/help`.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-09 — Confirmación al eliminar una conversación

- **Problema observado:** en `SidebarChat.vue`, el botón «×» y la opción «Eliminar» llaman directamente a `chat.deleteSession`, que envía el `DELETE` sin preguntar. El botón está junto al de archivar, por lo que un toque impreciso borra la conversación.
- **Cambio propuesto:** centralizar los tres usos en una función `confirmarEliminarSesion(session)` que use `mostrar_confirm()` con el título de la sesión y `texto_plano: true`. Verificar en el README del paquete la firma exacta y que la versión instalada admita esa opción.
- **Archivos afectados:** `frontend/src/components/layout/SidebarChat.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** ninguna de las tres vías borra sin confirmar. Al cancelar no se envía la petición.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-10 — Doble escape en bloques de código

- **Problema observado:** `parseMarkdown`, en `ChatFormatter.vue`, escapa todo el texto al comienzo y vuelve a aplicar `escapeHtml` al insertar cada bloque de código. Un `<div>` dentro de un bloque se muestra como `&lt;div&gt;`.
- **Cambio propuesto:** insertar `b.code` sin escaparlo por segunda vez, ya que proviene del texto escapado al inicio. Dejar un comentario que lo explique para que no se reintroduzca ni se elimine el primer escape.
- **Archivos afectados:** `frontend/src/components/chat/ChatFormatter.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** un bloque con `<div class="a">&</div>` se lee literalmente así. Un bloque con `<img src=x onerror=...>` se muestra como texto y no se ejecuta.
- **Dependencias:** ninguna.
- **Prioridad:** Alta.

### G-11 — Tablas Markdown con scroll propio

- **Problema observado:** `ChatFormatter.vue` genera tablas dentro de un contenedor con `overflow-x: hidden` y `word-break: break-word`. En la réplica, una tabla de 8 columnas en 300 px dejó celdas de 38 px de ancho y 185 px de alto, casi letra por letra.
- **Cambio propuesto:** envolver cada tabla en `<div class="md-table-wrap">` con `overflow-x: auto`. Dar a las celdas `min-width: 6rem` y `word-break: normal`, y a la tabla `width: max-content; min-width: 100%`. Las reglas van en `app.css` porque el contenido se inserta con `v-html`.
- **Archivos afectados:** `frontend/src/components/chat/ChatFormatter.vue`, `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** todas; crítico en móvil.
- **Criterio de aceptación:** a 390 px, una tabla de 8 columnas se desplaza dentro del mensaje sin mover la página y sin partir palabras cortas.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### G-12 — Redimensionadores con Pointer Events

- **Problema observado:** diez componentes repiten la lógica de arrastre con `mousedown`, `mousemove` y `mouseup`. No funcionan con dedo ni lápiz, tampoco en tablets o notebooks táctiles. Los separadores internos miden 6 px.
- **Cambio propuesto:** crear `useDragResize.js`, que reciba `{ onStart, onMove, onEnd, cursor }`, use `pointerdown` con `setPointerCapture` y contemple `pointercancel`. Migrar los componentes de a uno y aplicar `touch-action: none` a los separadores. Con `pointer: coarse`, ampliar el área activa a 24 px mediante un pseudoelemento.
- **Archivos afectados:** `frontend/src/composables/useDragResize.js` (nuevo), `frontend/src/views/DashboardView.vue`, `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/layout/SidebarRight.vue`, `frontend/src/components/dev-tools/BrowserEventPanel.vue`, `frontend/src/components/modals/CapturaDetailModal.vue`, `frontend/src/components/files/FileEditorModal.vue`, `frontend/src/components/chat-controls/DescripcionMejorarModal.vue`, `frontend/src/modules/archivos/components/ArchivosTab.vue`, `frontend/src/modules/capturas/components/CapturasTab.vue`, `frontend/src/modules/skills/components/SkillsTab.vue`.
- **Resolución objetivo:** tablet y desktop.
- **Criterio de aceptación:** todos los separadores funcionan con mouse y con dedo, conservan sus límites y guardan el tamaño al soltar.
- **Dependencias:** ninguna.
- **Prioridad:** Media.

### G-13 — Barra flotante de sesiones y botón de chat

- **Problema observado:** `.session-nav-bar` es `fixed` al pie y tapa cerca de 49 px del chat o del panel inferior. Combina `justify-content: center` con `overflow-x: auto`, lo que deja inaccesibles los primeros elementos cuando desborda: en la réplica a 390 px, 11 de 30 botones. Además, comparte `z-index: 1050` y esquina con el botón de `DeepSeekChatFab.vue`, que también se superpone al panel inferior.
- **Cambio propuesto:**
  1. Mover la barra de sesiones al flujo del dashboard, como última fila del contenedor, para que reste alto en vez de tapar.
  2. Reemplazar el centrado por `justify-content: flex-start` y márgenes automáticos en el primer y último botón.
  3. Ubicar el botón de chat con `position: absolute` dentro del área del chat, que debe ser `position: relative`.
- **Archivos afectados:** `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/chat/DeepSeekChatFab.vue`, `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** con 30 sesiones a 390 px se alcanzan la primera y la última. El botón de chat no tapa la barra ni el panel inferior, en ninguna resolución.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### G-14 — Colores centralizados y contraste

- **Problema observado:** los colores están escritos a mano en los componentes y `.btn-argentina` se redefine en varios archivos. El texto blanco sobre `#75AADB`, usado en esos botones y en los mensajes del usuario, tiene un contraste de 2,46:1. El gris `#6b7280` sobre `#1a1a2e` da 3,53:1. El mínimo recomendado para texto normal es 4,5:1.
- **Cambio propuesto:** definir variables `--app-*` en `app.css` para fondo, panel, borde, texto, texto secundario y acento. Unificar ahí `.btn-argentina` y `.btn-outline-argentina`, y borrar las copias. Usar texto `#0f172a` sobre el celeste (7,25:1) y `#9ca3af` como texto secundario (6,72:1).
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/chat/ChatMessage.vue` y los componentes que resulten de `grep -rln "btn-argentina {" frontend/src`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** existe una sola definición de cada botón. Los botones primarios, los mensajes del usuario y el texto secundario del layout alcanzan 4,5:1.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### G-15 — Escala tipográfica del layout y el chat

- **Problema observado:** hay más de 250 declaraciones de `font-size` entre 0,5 y 0,72 rem (8 a 11,5 px). En el layout, la fecha de cada sesión usa 0,6 rem, los distintivos 9 px y el número de ticket de la barra flotante, 7 px.
- **Cambio propuesto:** definir `--fs-xs: 0.75rem`, `--fs-sm: 0.8125rem` y `--fs-md: 0.875rem`. Reemplazar los tamaños menores a 0,75 rem en los componentes de layout y chat; las insignias pueden bajar hasta 0,6875 rem.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/layout/*.vue`, `frontend/src/components/chat/*.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** en esos directorios no quedan textos por debajo de 11 px. La lista de sesiones no se desborda a 220 px.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### G-16 — Escala tipográfica de módulos y herramientas

- **Problema observado:** los mismos tamaños de 8 a 11 px se repiten en estilos inline de los módulos y las herramientas de desarrollo, por ejemplo en `BrowserEventPanel.vue`, `NetworkLogPanel.vue`, `SkillsTab.vue` y `TerminalesTab.vue`.
- **Cambio propuesto:** aplicar las variables de G-15 y trasladar los estilos inline repetidos a clases. Hacer un directorio por vez.
- **Archivos afectados:** `frontend/src/components/dev-tools/*.vue`, `frontend/src/components/files/*.vue`, `frontend/src/components/modals/*.vue`, `frontend/src/components/chat-controls/*.vue`, `frontend/src/modules/*/components/*.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** una búsqueda de `font-size` menores a 0,6875 rem en esos directorios no devuelve resultados. A 1366x768 las barras de herramientas no agregan filas.
- **Dependencias:** G-15.
- **Prioridad:** Baja.

### G-17 — Íconos que no se muestran

- **Problema observado:** tres componentes usan clases `bi bi-*` de Bootstrap Icons, pero el paquete no está en `package.json` ni se importa. Los íconos quedan vacíos.
- **Cambio propuesto:** reemplazarlos por SVG inline o caracteres Unicode, como en el resto de la interfaz, sin agregar la dependencia.
- **Archivos afectados:** `frontend/src/modules/interfaz_remota/components/InterfazRemotaTab.vue`, `frontend/src/modules/comentarios/components/ComentariosTab.vue`, `frontend/src/modules/procesos_segundo_plano/components/SegundoPlanoTab.vue`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** `grep -rn "bi bi-" frontend/src` no devuelve resultados y cada acción conserva un ícono o texto visible.
- **Dependencias:** ninguna.
- **Prioridad:** Baja.

### G-18 — Etiquetas accesibles y foco visible

- **Problema observado:** los controles de `LayoutControls.vue` solo tienen `title`, y en inglés («Toggle sidebar»). La topbar usa emojis como única etiqueta, sin `aria-label`. En la lista de sesiones, archivar y eliminar son `<span>` con clic, inaccesibles por teclado.
- **Cambio propuesto:** agregar `aria-label` en español y `aria-pressed` donde corresponda. Convertir esos `<span>` en `<button>`; como hoy están dentro de otro `<button>`, la fila debe pasar a ser un contenedor con botones hermanos. Definir un `:focus-visible` común en `app.css` (o en cada componente si G-01 no está hecho).
- **Archivos afectados:** `frontend/src/components/layout/LayoutControls.vue`, `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/chat/TicketInfoBar.vue`, `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** todas.
- **Criterio de aceptación:** con `Tab` se recorren topbar y sesiones con foco visible, y se puede archivar una sesión solo con teclado.
- **Dependencias:** ninguna. Si M-06 está hecho, reutilizar su estructura.
- **Prioridad:** Baja.

---

## 5. Móvil y tablet (M)

### M-01 — `SidebarChat` como cajón lateral

- **Problema observado:** el sidebar inicia abierto con 220 px fijos y se ubica al lado del chat. A 390 px deja 170 px para la conversación.
- **Cambio propuesto:** con `isMobile`, mostrarlo como cajón `fixed` desde la izquierda, con `width: min(85vw, 320px)`, fondo oscurecido y cierre al tocar afuera, con `Escape` o al elegir una sesión. Controlarlo con `mobilePanel === 'chats'`. Ocultar el redimensionador e ignorar el ancho guardado en `sidebarStyle`.
- **Archivos afectados:** `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px el chat ocupa todo el ancho al entrar. Elegir una sesión la abre y cierra el cajón. No hay scroll horizontal.
- **Dependencias:** G-02, G-03, G-04.
- **Prioridad:** Alta.

### M-02 — `SidebarRight` a pantalla completa

- **Problema observado:** el panel derecho usa un ancho fijo en píxeles y comprime el chat. Sus pestañas incluyen tablas, árboles y editores que no son utilizables en 220 px.
- **Cambio propuesto:** con `isMobile`, mostrarlo como capa `fixed` a pantalla completa bajo la topbar, con encabezado y botón de cierre de 44 px. Controlarlo con `mobilePanel === 'right'`. Conservar `TabPanel` y su `keep-alive`.
- **Archivos afectados:** `frontend/src/components/layout/SidebarRight.vue`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px el panel ocupa todo el ancho y se llega a todas las pestañas. Al cerrarlo, el chat mantiene su posición de scroll.
- **Dependencias:** G-02, G-04, G-07.
- **Prioridad:** Alta.

### M-03 — Panel inferior como hoja

- **Problema observado:** `DashboardView.vue` inicia el panel inferior abierto con 250 px. A 390x844, junto con la topbar de 144 px, consume casi la mitad del alto. Solo se redimensiona con mouse.
- **Cambio propuesto:** con `isMobile`, dejarlo cerrado al entrar y abrirlo como hoja inferior de `min(85dvh, 100%)` controlada por `mobilePanel === 'bottom'`, con botón de cierre. No montar `DevInstancePanel` mientras esté cerrado, salvo que un proceso de sus pestañas dependa de ello; verificarlo antes.
- **Archivos afectados:** `frontend/src/views/DashboardView.vue`, `frontend/src/components/layout/DevInstancePanel.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390x844 el panel está cerrado al entrar, aunque en desktop esté abierto. Abierto, permite usar sus 7 pestañas y cerrarlo sin arrastrar.
- **Dependencias:** G-02, G-04, G-07.
- **Prioridad:** Alta.

### M-04 — Topbar compacta en móvil

- **Problema observado:** la topbar reúne espacio de trabajo, cuatro controles, RAM, barra del ticket y usuario. A 390 px mide 144 px de alto y se extiende hasta 1300 px de ancho. Como `body` tiene `overflow-x: hidden`, los botones que sobran no se pueden alcanzar.
- **Cambio propuesto:** con `isMobile`, mostrar una fila de hasta 56 px con: botón de chats, título corto (número de ticket o sesión), botón de comandos y menú general. En ese menú incluir panel derecho, panel inferior, espacios de trabajo, RAM, configuración y cierre de sesión. No mostrar el control del panel central, que no aplica en móvil. Usar los dropdowns de Bootstrap.
- **Archivos afectados:** `frontend/src/components/layout/Topbar.vue`, `frontend/src/components/layout/LayoutControls.vue`, `frontend/src/components/layout/RamIndicator.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px la topbar mide como máximo 56 px, sin contar el área segura, y todos sus elementos son visibles o están en el menú.
- **Dependencias:** G-02. El botón de comandos se agrega si G-08 ya está hecho.
- **Prioridad:** Alta.

### M-05 — Acciones del ticket en un menú

- **Problema observado:** `TicketInfoBar.vue` muestra hasta 12 botones de emoji y el zoom en un bloque que no se divide, de unos 596 px. En táctil no hay `title` que explique cada ícono, y el agente por defecto solo se elige con clic derecho.
- **Cambio propuesto:** describir las acciones en una lista `{ id, icono, etiqueta, ejecutar, visible, destacada }` y renderizarla de dos formas: botones para las destacadas y un dropdown «Más» con ícono y texto para el resto. En móvil, todas van al dropdown. Incluir allí el zoom y la elección del agente por defecto.
- **Archivos afectados:** `frontend/src/components/chat/TicketInfoBar.vue`, `frontend/src/components/layout/Topbar.vue`.
- **Resolución objetivo:** móvil; la estructura se reutiliza en D-01.
- **Criterio de aceptación:** a 390 px se ejecutan todas las acciones desde el menú, con texto visible. Se puede cambiar el agente sin clic derecho.
- **Dependencias:** M-04.
- **Prioridad:** Alta.

### M-06 — Acciones de sesión sin hover

- **Problema observado:** en `SidebarChat.vue`, archivar, desarchivar y eliminar aparecen solo con `:hover`, y clonar o copiar la ruta requieren clic derecho. En táctil el hover puede activarse al tocar la fila y mostrar «Eliminar» bajo el dedo. iOS Safari no emite `contextmenu` con pulsación larga.
- **Cambio propuesto:** con `pointer: coarse`, ocultar esos íconos y mostrar en cada fila un botón «⋮» de 44x44 px que abra el menú contextual existente, reutilizando `adjustContextMenuPosition`. En desktop se conserva el comportamiento actual.
- **Archivos afectados:** `frontend/src/components/layout/SidebarChat.vue`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** en iOS y Android se puede archivar, clonar, copiar la ruta y eliminar con «⋮». Tocar la fila solo abre la sesión.
- **Dependencias:** G-09, M-01.
- **Prioridad:** Alta.

### M-07 — Acciones de mensaje sin clic derecho

- **Problema observado:** copiar, ver como texto plano y eliminar un mensaje solo están en el menú contextual de `ChatMessage.vue`. Además, `useComponentContextMenu.js` cancela `contextmenu` en todo el documento, lo que en Android puede interferir con la pulsación larga para seleccionar texto.
- **Cambio propuesto:** con puntero táctil, agregar a cada mensaje un botón «⋮» discreto que abra `ContextMenuChat`. No llamar a `preventDefault()` en `contextmenu`, ni en el manejador global ni en `ChatMessage.vue`, cuando `isCoarsePointer` sea verdadero.
- **Archivos afectados:** `frontend/src/components/chat/ChatMessage.vue`, `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/composables/useComponentContextMenu.js`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** en un teléfono se copia un mensaje desde «⋮» y se selecciona parte del texto con pulsación larga. En desktop el clic derecho no cambia.
- **Dependencias:** G-02.
- **Prioridad:** Alta.

### M-08 — Compositor de DeepSeek en móvil

- **Problema observado:** `DeepSeekChatFab.vue` abre una burbuja `fixed` de 360 px sobre el botón. Con el teclado virtual puede quedar tapada. `Enter` siempre envía y los teclados móviles no ofrecen `Shift+Enter`, por lo que no se pueden escribir varias líneas.
- **Cambio propuesto:** con `isMobile`, mostrar el compositor como hoja a todo el ancho al pie, con botón «Enviar» de 44 px. Con `isCoarsePointer`, `Enter` inserta un salto de línea y solo el botón envía; ajustar el placeholder. En iOS, desplazar la hoja según `window.visualViewport` y quitar los listeners al desmontar.
- **Archivos afectados:** `frontend/src/components/chat/DeepSeekChatFab.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** en iOS y Android el campo y «Enviar» quedan visibles con el teclado abierto. Se puede enviar un mensaje de tres líneas. En desktop `Enter` sigue enviando.
- **Dependencias:** G-02, G-03.
- **Prioridad:** Alta.

### M-09 — Barra de comandos usable en táctil

- **Problema observado:** en `CommandInput.vue`, el autocompletado se abre solo con `Tab` y el historial se recorre con las flechas, teclas ausentes en los teclados móviles. El directorio actual se muestra completo y puede ocupar casi todo el campo. No hay botón para ejecutar.
- **Cambio propuesto:** con `isMobile` o `isCoarsePointer`: sugerir comandos al escribir `/`; mostrar solo la última carpeta del directorio, con un máximo del 35 % del ancho; agregar botones de historial y ejecutar. Usar opciones de 44 px y seleccionar con `click`. Agregar `autocapitalize="off"`, `autocorrect="off"`, `spellcheck="false"` y `enterkeyhint="go"`.
- **Archivos afectados:** `frontend/src/components/chat/CommandInput.vue`, `frontend/src/components/layout/GlobalCommandBar.vue`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** a 360 px, usando solo el teclado virtual, se escribe `/he`, se elige `/help` y se ejecuta. El campo conserva al menos 160 px con rutas largas.
- **Dependencias:** G-02, G-08.
- **Prioridad:** Alta.

### M-10 — Evitar el zoom automático en iOS

- **Problema observado:** iOS Safari amplía la página al enfocar campos con letra menor a 16 px. La mayoría usa `form-control-sm` (14 px) o tamaños inline de 0,65 a 0,85 rem.
- **Cambio propuesto:** en `app.css`, para `(pointer: coarse)`, aplicar `font-size: 16px !important` a `input`, `select` y `textarea`, excluyendo casillas, radios, rangos y `.xterm-helper-textarea`. Se justifica `!important` por los estilos inline. No limitar el zoom del usuario en el meta viewport.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** en iOS, enfocar los campos de login, comandos, filtro de tickets y configuración no cambia el zoom. El gesto de ampliar sigue disponible.
- **Dependencias:** G-01.
- **Prioridad:** Alta.

### M-11 — Modales a pantalla completa

- **Problema observado:** a 390 px, incluso los modales `full` miden 342 px por el margen del paquete. `GitAuthModal.vue` fija `min-width: 400px`, y `FileEditorModal`, `CsvViewerModal` e `ImageViewerModal` usan `80vh`, que en horizontal corta el pie del diálogo.
- **Cambio propuesto:** en móvil, dar a `.gmm-overlay` `padding: 0` y a `.gmm-dialog` ancho `100vw`, alto `100dvh`, sin radio y con `transform: none !important`. Exceptuar alertas y confirmaciones, que siguen centradas. Ocultar las zonas de redimensionado y ampliar «Cerrar» a 44 px. Reemplazar los `80vh` por `flex: 1; min-height: 0` en móvil y el mínimo de `GitAuthModal` por `min-width: min(400px, 100%)`.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/modals/GitAuthModal.vue`, `frontend/src/components/files/FileEditorModal.vue`, `frontend/src/components/files/CsvViewerModal.vue`, `frontend/src/components/files/ImageViewerModal.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360x800 y 844x390 cada modal ocupa la pantalla, no genera scroll horizontal y su pie es accesible. Un `mostrar_confirm` sigue viéndose como diálogo centrado.
- **Dependencias:** G-03, G-05.
- **Prioridad:** Alta.

### M-12 — Áreas táctiles de 44 px

- **Problema observado:** los botones `btn-sm` miden 31 px, las pestañas 28 px y los controles de layout 24x20 px. En los módulos abundan botones `py-0`, casillas de 12 a 14 px y filtros de 22 px.
- **Cambio propuesto:** en `app.css`, para `(pointer: coarse)`, aplicar `min-height: 44px` a `.btn`, `.gp-tab-btn`, `.filter-chip`, `.layout-btn`, `.toolbar-btn`, elementos de menú y filas de árbol; y `min-width: 44px` a los botones de solo ícono. Ampliar las casillas a 20 px y hacer que su etiqueta complete el área. `FileTreePanel.vue` virtualiza filas: ajustar también su constante de alto.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/files/FileTreePanel.vue`, `frontend/src/components/dev-tools/NetworkLogPanel.vue`, `frontend/src/components/dev-tools/ConsoleLogPanel.vue`.
- **Resolución objetivo:** móvil y tablet.
- **Criterio de aceptación:** en topbar, cajones, pestañas y chat, ningún control táctil mide menos de 44x44 px. El árbol de archivos se desplaza sin saltos.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### M-13 — Tablas como tarjetas

- **Problema observado:** tickets, proyectos, comentarios, variables, comandos y modelos usan `TableEditor` en modo tabla. La versión instalada (1.5.0) incluye `mobileListView`, que muestra cada fila como tarjeta, pero ningún componente lo activa. En `VariablesTab.vue` el detalle solo se abre con doble clic.
- **Cambio propuesto:** agregar `mobileListView: true` a cada configuración. Ajustar en `app.css` los colores de `.te-mobile-list` y `.te-mobile-card` si no siguen el tema. En Variables, agregar un botón de fila «Ver» con `BtnConfig`.
- **Archivos afectados:** `frontend/src/components/tickets/TicketPanel.vue`, `frontend/src/modules/proyectos/components/ProyectosTab.vue`, `frontend/src/modules/comentarios/components/ComentariosTab.vue`, `frontend/src/modules/variables/components/VariablesTab.vue`, `frontend/src/modules/comandos/components/ComandosTab.vue`, `frontend/src/modules/ollama/components/OllamaTab.vue`, `frontend/src/assets/styles/app.css`.
- **Resolución objetivo:** hasta 768 px, valor por defecto de `mobileBreakpoint`.
- **Criterio de aceptación:** a 390 px las seis pestañas muestran tarjetas sin scroll horizontal y con sus acciones. Se abre el detalle de una variable con un toque. A 1366 px siguen siendo tablas.
- **Dependencias:** M-02, M-03.
- **Prioridad:** Media.

### M-14 — Mensajes y formularios del chat

- **Problema observado:** los mensajes se limitan al 80 o 90 % del ancho y suman relleno de lista y burbuja. En `TicketCreateControl.vue` y `TicketEditControl.vue`, `.row-fields` ubica cinco campos en una fila sin salto, que a 390 px quedan de unos 50 px.
- **Cambio propuesto:** en móvil, reducir el relleno de `.messages-list` a 8 px y el de las burbujas a 10 px, y permitir hasta el 96 % del ancho. Pasar los `max-width` inline de `ChatMessage.vue` a clases. Aplicar `flex-wrap: wrap` a `.row-fields` con `flex: 1 1 140px` por campo. Ubicar los botones principales de los formularios a todo el ancho.
- **Archivos afectados:** `frontend/src/components/chat/ChatMessage.vue`, `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/components/tickets/TicketCreateControl.vue`, `frontend/src/components/tickets/TicketEditControl.vue`, `frontend/src/components/chat-controls/ChatOpencodeForm.vue`, `frontend/src/components/chat-controls/ChatGenerarCommitForm.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px cada campo del ticket mide al menos 130 px y ningún formulario del chat genera scroll horizontal.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### M-15 — Terminales en móvil

- **Problema observado:** `XtermTerminal.vue` usa 400 px de alto y letra de 13 px. No hay forma de enviar `Esc`, `Tab`, `Ctrl` o flechas desde un teclado móvil. `OpenCodeAgentTerminal.vue` exige al menos 400 px y no se encoge, por lo que desplaza la conversación.
- **Cambio propuesto:** con `isMobile`, usar `height: 50dvh` y agregar una barra de teclas (`Esc`, `Tab`, `Ctrl+C`, flechas) que envíe las secuencias por el WebSocket existente. En pantalla completa, ocupar todo el viewport visible y recalcular con `fitTerminal()` al abrir el teclado. En `OpenCodeAgentTerminal`, usar `min-height: 160px` y `max-height: 40dvh`.
- **Archivos afectados:** `frontend/src/components/chat/XtermTerminal.vue`, `frontend/src/components/chat/OpenCodeAgentTerminal.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** en un teléfono se interrumpe un proceso con `Ctrl+C` y se recorre el historial. Con el teclado abierto, la línea de entrada queda visible.
- **Dependencias:** G-02, G-03.
- **Prioridad:** Media.

### M-16 — Archivos: lista o vista previa

- **Problema observado:** `ArchivosTab.vue` siempre muestra árbol y vista previa lado a lado, con un árbol inicial de 140 px. Las acciones de cada archivo solo están en el menú contextual.
- **Cambio propuesto:** con `isMobile`, mostrar el árbol a todo el ancho y, al elegir un archivo, reemplazarlo por la vista previa con un botón «← Volver». Usar `v-show` en el árbol para conservar scroll y carpetas abiertas. Agregar «⋮» por fila para abrir el menú existente. Ignorar el ancho guardado en este modo.
- **Archivos afectados:** `frontend/src/modules/archivos/components/ArchivosTab.vue`, `frontend/src/components/files/FileTreePanel.vue`, `frontend/src/components/files/FilePreviewPanel.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px se abre un archivo, se vuelve y el árbol conserva su posición. Se puede renombrar un archivo sin clic derecho.
- **Dependencias:** M-02.
- **Prioridad:** Media.

### M-17 — Capturas: lista o vista previa

- **Problema observado:** `CapturasTab.vue` divide el ancho entre lista (160 px iniciales) y vista previa. Ver detalles, descargar y eliminar aparecen solo con hover.
- **Cambio propuesto:** aplicar el patrón de M-16. Con puntero táctil, mostrar siempre las acciones. En la vista previa móvil, ocultar la barra de herramientas deshabilitada.
- **Archivos afectados:** `frontend/src/modules/capturas/components/CapturasTab.vue`.
- **Resolución objetivo:** móvil; acciones visibles también en tablet.
- **Criterio de aceptación:** a 390 px la captura se ve a todo el ancho y se puede volver, descargar y eliminar sin hover.
- **Dependencias:** M-02.
- **Prioridad:** Media.

### M-18 — Skills: una sección por vez

- **Problema observado:** `SkillsTab.vue` muestra en una fila la lista (120 px), el editor (mínimo 120 px) y el agente (200 px iniciales). El mínimo no deja espacio útil para editar en un teléfono.
- **Cambio propuesto:** con `isMobile`, alternar entre «Lista», «Editor» y «Agente» con un grupo de botones de Bootstrap. Elegir un skill lleva al editor. Mantener las secciones montadas con `v-show` para no perder cambios ni la conversación con el agente.
- **Archivos afectados:** `frontend/src/modules/skills/components/SkillsTab.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px cada sección usa todo el ancho. Un texto sin guardar se conserva al alternar.
- **Dependencias:** M-02.
- **Prioridad:** Media.

### M-19 — Editor de archivos

- **Problema observado:** `FileEditorModal.vue` reserva 320 px iniciales para el chat de OpenCode, con un mínimo de 200 px. A 390 px el editor queda casi sin espacio.
- **Cambio propuesto:** con `isMobile`, mostrar solo el editor y agregar un conmutador «Editor / OpenCode» en el encabezado. Ocultar el separador, ignorar el ancho guardado y mantener ambos paneles montados.
- **Archivos afectados:** `frontend/src/components/files/FileEditorModal.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px el editor ocupa todo el ancho, «Guardar» es visible con el teclado abierto y alternar no pierde cambios.
- **Dependencias:** M-11.
- **Prioridad:** Media.

### M-20 — Detalle de captura

- **Problema observado:** `CapturaDetailModal.vue` exige 300 px para la imagen y 250 px para las notas, 550 px en total. Los datos de los controles detectados solo aparecen con `mouseenter`.
- **Cambio propuesto:** en móvil, apilar las columnas: imagen arriba, con hasta `45dvh`, y notas debajo. Sobrescribir los anchos inline y ocultar el separador. Con puntero táctil, mostrar los datos del control al tocarlo.
- **Archivos afectados:** `frontend/src/components/modals/CapturaDetailModal.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px se ve la imagen completa, se agrega una nota y se consultan los datos de un control, sin scroll horizontal.
- **Dependencias:** M-11.
- **Prioridad:** Media.

### M-21 — Mejorar descripción con IA

- **Problema observado:** `DescripcionMejorarModal.vue` usa tres columnas: OpenCode (260 px iniciales), entradas (mínimo 50 px) y respuesta (350 px iniciales). Las laterales suman 610 px.
- **Cambio propuesto:** con `isMobile`, mostrar una sección por vez con botones «Datos», «OpenCode» y «Respuesta», y pasar a «Respuesta» al generar. Mantener fijo el pie con «Aplicar cambios». Conservar el estado con `v-show`.
- **Archivos afectados:** `frontend/src/components/chat-controls/DescripcionMejorarModal.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px se completa el flujo objetivo, generación, revisión y aplicación sin scroll horizontal.
- **Dependencias:** M-11.
- **Prioridad:** Media.

### M-22 — Detalle de ticket y proyecto

- **Problema observado:** `TicketDetail.vue` y `ProjectDetail.vue` usan `col-4` y `col-6` sin breakpoints. A 390 px son tres columnas de unos 100 px. El contenedor suma `p-4`.
- **Cambio propuesto:** cambiar `col-4` por `col-6 col-md-4`, `col-6` por `col-12 col-sm-6` y `p-4` por `p-2 p-md-4`. Dejar fijo arriba el encabezado con «Volver al chat» y agregar `text-break` a los valores largos.
- **Archivos afectados:** `frontend/src/components/tickets/TicketDetail.vue`, `frontend/src/components/projects/ProjectDetail.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px ningún valor se superpone y «Volver al chat» se ve siempre. A 1366 px se mantienen las tres columnas.
- **Dependencias:** ninguna.
- **Prioridad:** Media.

### M-23 — Configuración en móvil

- **Problema observado:** `SettingsView.vue` ya apila sus tarjetas, pero varias filas tienen anchos fijos: colores (75 + 42 + 90 px y botón), modos de comentario (etiqueta de 120 px, selector y botón) y resoluciones (100 + 65 + 65 px). La cabecera ocupa varias filas.
- **Cambio propuesto:** en móvil, aplicar `flex-wrap` a esas filas y ubicar la etiqueta en una línea propia. Dejar el buscador fijo arriba y agrupar las acciones del espacio de trabajo en un dropdown.
- **Archivos afectados:** `frontend/src/views/SettingsView.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 360 px no hay controles cortados ni scroll horizontal, y la cabecera no supera dos filas.
- **Dependencias:** M-11.
- **Prioridad:** Media.

### M-24 — Eventos del navegador

- **Problema observado:** `BrowserEventPanel.vue` reserva entre 140 y 400 px para la lista de grabaciones. A 390 px, con los 220 px iniciales, quedan 170 px para los eventos.
- **Cambio propuesto:** con `isMobile`, reemplazar la lista por un selector desplegable de grabaciones, con las acciones de la grabación elegida en un menú. En el formulario de consulta, cambiar el mínimo de 220 px por `min(220px, 100%)`. Agregar «⋮» a cada evento.
- **Archivos afectados:** `frontend/src/components/dev-tools/BrowserEventPanel.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px los eventos ocupan todo el ancho y se puede elegir, renombrar y reproducir una grabación.
- **Dependencias:** M-03.
- **Prioridad:** Baja.

### M-25 — Logs de consola y de red

- **Problema observado:** cada fila de `NetworkLogPanel.vue` ubica método, estado, URL, tipo, tamaños y hora en una línea; en móvil casi no queda lugar para la URL. La barra de filtros de `ConsoleLogPanel.vue` no tiene salto de línea.
- **Cambio propuesto:** en móvil, dividir la fila de red en dos: método, estado y URL arriba; tipo, tamaño y hora abajo. Aplicar scroll horizontal a los filtros.
- **Archivos afectados:** `frontend/src/components/dev-tools/NetworkLogPanel.vue`, `frontend/src/components/dev-tools/ConsoleLogPanel.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 390 px la URL dispone de al menos 220 px y se accede a todos los filtros.
- **Dependencias:** M-03.
- **Prioridad:** Baja.

### M-26 — Repositorio en paneles angostos

- **Problema observado:** `GitGraph.vue` reserva 255 px para autor y fecha, y `RepoView.vue` suma 170 px al mostrar referencias. Tanto en móvil como en un panel derecho angosto casi no queda espacio para el mensaje del commit.
- **Cambio propuesto:** usar una container query sobre `.repo-view`: por debajo de 520 px, ocultar autor y fecha, que ya figuran en el detalle del commit, y mostrar las referencias como capa superpuesta. Ocultar también las celdas correspondientes del encabezado.
- **Archivos afectados:** `frontend/src/components/dev-tools/GitGraph.vue`, `frontend/src/components/dev-tools/RepoView.vue`.
- **Resolución objetivo:** móvil y desktop con panel de menos de 520 px.
- **Criterio de aceptación:** con 360 px de panel el mensaje dispone de al menos 200 px y el encabezado sigue alineado.
- **Dependencias:** M-02.
- **Prioridad:** Baja.

### M-27 — Teléfono en horizontal

- **Problema observado:** a 844x390 el ancho supera los 768 px, por lo que las reglas basadas solo en ancho no se aplican. La topbar actual de 144 px y el panel de 250 px superan los 390 px de alto.
- **Cambio propuesto:** verificar que las reglas CSS de M-01 a M-04 incluyan la condición de altura de la sección 2. En ese modo, limitar la topbar a 44 px, abrir el panel inferior a pantalla completa y reducir los rellenos verticales. Conservar el estado al rotar.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/views/DashboardView.vue`, `frontend/src/components/layout/Topbar.vue`.
- **Resolución objetivo:** 844x390 y 800x360.
- **Criterio de aceptación:** a 844x390 el chat dispone de al menos 300 px de alto. Rotar no cierra la sesión activa ni borra el texto en curso.
- **Dependencias:** M-01, M-02, M-03, M-04.
- **Prioridad:** Media.

### M-28 — Tablet vertical

- **Problema observado:** a 768 px, los dos paneles laterales de 220 px dejan 328 px para el chat.
- **Cambio propuesto:** con `isTablet`, mantener `SidebarChat` en línea con un máximo de 240 px y mostrar `SidebarRight` como capa superpuesta de `min(420px, 60vw)`, con fondo oscurecido. No guardar estos tamaños como preferencias de desktop.
- **Archivos afectados:** `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/layout/SidebarRight.vue`, `frontend/src/stores/ui.js`.
- **Resolución objetivo:** 768 a 991.98 px.
- **Criterio de aceptación:** a 768x1024 el chat mide al menos 500 px con el sidebar abierto, y abrir el panel derecho no lo comprime.
- **Dependencias:** M-01, M-02.
- **Prioridad:** Media.

### M-29 — Inicio de sesión

- **Problema observado:** la tarjeta de `LoginView.vue` mide 360 px fijos: a 360 px toca ambos bordes, y en pantallas menores desborda. El centrado vertical puede ocultar el botón con el teclado abierto.
- **Cambio propuesto:** usar `width: min(360px, 100%)` y relleno de 16 px en el contenedor. Permitir scroll vertical y usar `margin: auto` en la tarjeta. Agregar `autocapitalize="none"` al usuario y asociar cada etiqueta a su campo.
- **Archivos afectados:** `frontend/src/views/LoginView.vue`.
- **Resolución objetivo:** móvil.
- **Criterio de aceptación:** a 320 y 360 px hay márgenes a ambos lados y se llega al botón con el teclado abierto.
- **Dependencias:** G-03.
- **Prioridad:** Baja.

---

## 6. Desktop (D)

### D-01 — Topbar de una sola fila a 1366 px

- **Problema observado:** en la réplica a 1366 px, la topbar midió 106 px sin ticket y 144 px con ticket y rama: casi el 19 % del alto. A 1920 px mide 64 px. `TicketInfoBar` divide su contenido en filas y su bloque de botones no se achica.
- **Cambio propuesto:** aplicar `flex-nowrap` a la topbar y a `TicketInfoBar` desde 992 px. Permitir que asunto y rama se recorten, con `min-width: 0` y puntos suspensivos, y conservar el texto completo en `title`. Por debajo de 1600 px, dejar visibles solo 4 o 5 acciones destacadas y pasar las demás al menú «Más» de M-05. Desde 1600 px, mostrar todas.
- **Archivos afectados:** `frontend/src/components/chat/TicketInfoBar.vue`, `frontend/src/components/layout/Topbar.vue`.
- **Resolución objetivo:** 1366x768; sin pérdida de acciones a 1920x1080.
- **Criterio de aceptación:** a 1366 px la topbar mide como máximo 56 px con ticket, rama larga y dos espacios de trabajo. A 1920 px se ven todas las acciones en una fila.
- **Dependencias:** M-05.
- **Prioridad:** Alta.

### D-02 — Alto del panel inferior acotado

- **Problema observado:** el panel inferior inicia con 250 px. A 1366x768, con la topbar de 144 px, quedan unos 374 px para el chat, sin descontar el navegador. `startResize` solo limita el mínimo: se puede cubrir toda la pantalla, y un alto guardado a 1080 px se restaura igual a 768 px.
- **Cambio propuesto:** calcular el alto efectivo con mínimo de 120 px y máximo del 60 % del área disponible, usando el mecanismo de G-04. Definir el alto inicial, si no hay preferencia guardada, como el 28 % del viewport, entre 160 y 320 px. Aplicar los mismos límites durante el arrastre.
- **Archivos afectados:** `frontend/src/stores/ui.js`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** con un alto de 700 px guardado a 1080 px, a 1366x768 el chat conserva al menos el 40 % del área. No se puede arrastrar el panel hasta tapar la topbar.
- **Dependencias:** G-04.
- **Prioridad:** Alta.

### D-03 — Ancho mínimo garantizado para el chat

- **Problema observado:** los límites de arrastre permiten que cada lateral deje solo el 5 % del ancho (68 px a 1366). El contenedor central tiene `min-width: 0`, por lo que el chat puede volverse ilegible. Los anchos restaurados tampoco se comparan con el espacio disponible.
- **Cambio propuesto:** reservar 480 px para el área central mientras esté visible. Limitar `SidebarChat` entre 180 y 420 px y `SidebarRight` entre 260 px y el espacio restante. Si no alcanza, reducir primero el panel derecho y luego el izquierdo. Conservar los porcentajes actuales cuando el panel central está oculto.
- **Archivos afectados:** `frontend/src/stores/ui.js`, `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/layout/SidebarRight.vue`.
- **Resolución objetivo:** desde 992 px.
- **Criterio de aceptación:** a 1366 px, ningún arrastre ni preferencia guardada deja el chat por debajo de 480 px. Con el panel central oculto, los laterales ocupan todo el ancho.
- **Dependencias:** G-04.
- **Prioridad:** Alta.

### D-04 — Ancho inicial del panel derecho

- **Problema observado:** el panel derecho inicia con 220 px (204 útiles), insuficientes para su contenido: en Archivos, por ejemplo, quedan unos 58 px para la vista previa. A 1920 px sobra espacio sin usar.
- **Cambio propuesto:** sin preferencia guardada, usar 340 px a partir de 1366 y 480 px a partir de 1800. Definir el sidebar izquierdo en 240 y 280 px, respectivamente. Distinguir «sin preferencia» de un valor guardado de 220 para respetar la elección del usuario, y aplicar los mismos valores en `reset()`.
- **Archivos afectados:** `frontend/src/stores/ui.js`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** un usuario sin preferencias ve al menos 3 pestañas a 1366 px y 5 a 1920 px. Quien ya guardó un ancho no nota cambios.
- **Dependencias:** D-03, G-07.
- **Prioridad:** Media.

### D-05 — Ancho de lectura del chat a 1920 px

- **Problema observado:** las respuestas de OpenCode y los formularios usan `w-100`, y los demás mensajes hasta el 80 o 90 %. A 1920 px, con un solo sidebar de 220 px, una línea puede superar los 1600 px.
- **Cambio propuesto:** centrar los mensajes en una columna de hasta 1100 px. Permitir que tablas, bloques de código, JSON y terminales usen un ancho mayor, de hasta 1400 px. Aplicar los límites a cada mensaje, no a los espaciadores del scroll virtual.
- **Archivos afectados:** `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/components/chat/ChatMessage.vue`.
- **Resolución objetivo:** 1920x1080; sin cambios por debajo de 1100 px de área central.
- **Criterio de aceptación:** a 1920 px los párrafos no superan 1100 px. El scroll virtual sigue cargando mensajes anteriores sin saltos.
- **Dependencias:** G-01.
- **Prioridad:** Media.

### D-06 — Modales de trabajo a alto completo

- **Problema observado:** `size: 'full'` solo define el ancho. `DescripcionMejorarModal.vue`, `FuncionalidadWizard.vue` y `CapturaDetailModal.vue` usan `height: 100%` o `h-100` dentro de un diálogo de alto automático, así que ese porcentaje no tiene efecto y sus áreas de texto quedan en el tamaño mínimo aunque sobre pantalla.
- **Cambio propuesto:** abrir esos modales con `{ size: 'full', styles: { height: '92vh' } }`, opción documentada del paquete. En móvil prevalece la regla de M-11, que debe usar `!important` para el alto. Revisar que el contenido se estire hasta el pie.
- **Archivos afectados:** `frontend/src/components/chat-controls/DescripcionEditControl.vue`, `frontend/src/components/tickets/TicketCommentControl.vue`, `frontend/src/composables/commands/nuevaFuncionalidad.js`, `frontend/src/composables/useControlHandlers.js`, `frontend/src/modules/capturas/components/CapturasTab.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** en ambas resoluciones los tres modales usan cerca del 92 % del alto, el área principal crece y el pie queda visible.
- **Dependencias:** G-05.
- **Prioridad:** Media.

### D-07 — Densidad compacta a 1366x768

- **Problema observado:** los espacios son iguales en 768 y 1080 px de alto. Relleno de 16 px en mensajes y formularios, `p-4` en los detalles y separación `mb-3` entre mensajes reducen el contenido visible en la pantalla más baja.
- **Cambio propuesto:** definir en `app.css` las variables `--app-pad` y `--app-gap`, y reducirlas con `(min-width: 992px) and (max-height: 800px)`: relleno de mensajes de 10 px, separación de 8 px y detalles con 16 px. No reducir la tipografía por debajo de G-15.
- **Archivos afectados:** `frontend/src/assets/styles/app.css`, `frontend/src/components/chat/ChatMessage.vue`, `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/components/tickets/TicketDetail.vue`, `frontend/src/components/projects/ProjectDetail.vue`.
- **Resolución objetivo:** 1366x768.
- **Criterio de aceptación:** a 1366x768, una misma conversación de mensajes cortos muestra al menos un 15 % más de mensajes que antes. A 1920x1080 no cambia.
- **Dependencias:** G-15.
- **Prioridad:** Media.

### D-08 — Alto de terminales según el espacio

- **Problema observado:** `OpenCodeAgentTerminal.vue` tiene un mínimo de 400 px, no se encoge y se ubica fuera del área desplazable: a 1366x768 puede ocupar todo el espacio del chat. `XtermTerminal.vue` usa 400 px fijos, demasiado a 768 px y poco a 1080 px.
- **Cambio propuesto:** en el agente, usar `min-height: 160px; max-height: 45vh` y permitir que se encoja. En xterm, usar `height: clamp(240px, 45vh, 560px)` fuera de pantalla completa. El `ResizeObserver` existente ajusta filas y columnas.
- **Archivos afectados:** `frontend/src/components/chat/OpenCodeAgentTerminal.vue`, `frontend/src/components/chat/XtermTerminal.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** a 1366x768, con un agente abierto y el panel inferior cerrado, se ven a la vez el agente y al menos 150 px de mensajes. A 1920x1080 xterm supera los 400 px.
- **Dependencias:** ninguna.
- **Prioridad:** Media.

### D-09 — Un solo scroll en Comandos

- **Problema observado:** `ComandosTab.vue` apila hasta tres `TableEditor`, cada uno con su área desplazable, dentro de un contenedor con scroll. Las filas de comandos tienen cinco botones con texto, que desbordan el panel derecho.
- **Cambio propuesto:** dejar que cada tabla crezca según su contenido y que solo se desplace el contenedor de la pestaña. Convertir cada sección en un bloque plegable de Bootstrap con su cantidad. Reducir las acciones secundarias a ícono con `title`, y conservar «Ejecutar» y «Detener» con texto.
- **Archivos afectados:** `frontend/src/modules/comandos/components/ComandosTab.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** hay una sola barra vertical en la pestaña. Con el panel a 340 px se ven el nombre y «Ejecutar» sin scroll horizontal.
- **Dependencias:** ninguna.
- **Prioridad:** Media.

### D-10 — Pestañas multicolumna en paneles angostos

- **Problema observado:** Skills necesita al menos 366 px (lista 120, editor 120, separador 6 y agente 120); Archivos y Capturas suman lista y vista previa. Con el panel derecho angosto, el contenido se corta aunque la pantalla sea grande.
- **Cambio propuesto:** decidir el modo por el **ancho del panel**, no del viewport: observar el contenedor con `ResizeObserver` y usar el modo de una sección de M-16, M-17 y M-18 por debajo de 420 px (560 px en Skills). Incluir un margen de 20 px entre la activación y la desactivación para evitar parpadeos al redimensionar.
- **Archivos afectados:** `frontend/src/modules/skills/components/SkillsTab.vue`, `frontend/src/modules/archivos/components/ArchivosTab.vue`, `frontend/src/modules/capturas/components/CapturasTab.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080 con el panel derecho angosto.
- **Criterio de aceptación:** a 340 px de panel las tres pestañas son usables sin contenido cortado. A 700 px vuelven a mostrar columnas y conservan los cambios sin guardar.
- **Dependencias:** M-16, M-17, M-18.
- **Prioridad:** Media.

### D-11 — Detalle de ticket y proyecto a 1920 px

- **Problema observado:** ambos detalles apilan tarjetas a todo el ancho. A 1920 px los datos cortos quedan muy separados y la descripción forma líneas demasiado largas.
- **Cambio propuesto:** cuando el área central supere 1200 px, usar dos columnas: descripción y contenido extenso a la izquierda (hasta 900 px); estado, fechas y asignación a la derecha (360 px). Resolverlo con CSS Grid y container queries.
- **Archivos afectados:** `frontend/src/components/tickets/TicketDetail.vue`, `frontend/src/components/projects/ProjectDetail.vue`.
- **Resolución objetivo:** 1920x1080.
- **Criterio de aceptación:** a 1920 px con un sidebar, estado y descripción se ven a la vez sin desplazarse. A 1366 px se mantiene una columna.
- **Dependencias:** M-22.
- **Prioridad:** Baja.

### D-12 — Configuración a 1920 px

- **Problema observado:** `SettingsView.vue` usa tres columnas desde 992 px. Cada tarjeta toma el alto de la más alta de su fila, y las de prompts son mucho más largas: quedan grandes espacios vacíos y mucho desplazamiento.
- **Cambio propuesto:** agregar navegación lateral por secciones, con enlaces a cada tarjeta, y quitar `h-100`. Desde 1400 px, dar dos columnas a la tarjeta de prompts. Mantener fijos el buscador y el selector de espacio de trabajo.
- **Archivos afectados:** `frontend/src/views/SettingsView.vue`.
- **Resolución objetivo:** 1920x1080 y 1366x768.
- **Criterio de aceptación:** desde cualquier punto se llega a otra sección con un clic. Las tarjetas cortas no se estiran para igualar a la de prompts.
- **Dependencias:** ninguna.
- **Prioridad:** Baja.

### D-13 — Barra de comandos sin saltos de layout

- **Problema observado:** `GlobalCommandBar` ocupa lugar en el flujo: cada vez que el mouse pasa por los 15 px superiores, por ejemplo al ir a la topbar o a las pestañas del navegador, empuja la interfaz hacia abajo y toma el foco del campo en uso.
- **Cambio propuesto:** mostrarla como capa `absolute` bajo la topbar, sin desplazar contenido. Exigir 250 ms de permanencia para abrirla por hover y no quitar el foco si hay un campo o una terminal activos.
- **Archivos afectados:** `frontend/src/components/layout/GlobalCommandBar.vue`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** al abrir la barra el chat no cambia de alto. Cruzar el borde superior rápidamente no la abre, y escribir en una terminal no se interrumpe.
- **Dependencias:** G-08.
- **Prioridad:** Media.

### D-14 — Restablecer paneles con doble clic

- **Problema observado:** no hay forma de volver a los tamaños iniciales tras redimensionar un panel, y la barra del separador, de 3 px, se distingue poco del fondo.
- **Cambio propuesto:** al hacer doble clic en un separador del layout, restaurar el tamaño inicial de la resolución actual y guardarlo. Agregar `title="Arrastrar para redimensionar; doble clic para restablecer"` y permitir ajustar con flechas cuando tenga foco.
- **Archivos afectados:** `frontend/src/composables/useDragResize.js`, `frontend/src/components/layout/SidebarChat.vue`, `frontend/src/components/layout/SidebarRight.vue`, `frontend/src/views/DashboardView.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** el doble clic restaura cada panel y el valor persiste al recargar. Las flechas cambian el tamaño en pasos de 16 px.
- **Dependencias:** G-12.
- **Prioridad:** Baja.

### D-15 — Ayuda y plantillas en modales más anchos

- **Problema observado:** la ayuda y el editor de plantillas se abren sin `size`, por lo que usan 720 px también a 1920. La ayuda es una lista larga de una columna, sin buscador.
- **Cambio propuesto:** abrir ambos con `{ size: 'lg' }`. En la ayuda, agregar un buscador por nombre y descripción, y mostrar dos columnas desde 992 px. En plantillas, mostrar editor y vista previa lado a lado desde 992 px.
- **Archivos afectados:** `frontend/src/components/layout/Topbar.vue`, `frontend/src/components/chat/ChatWindow.vue`, `frontend/src/components/help/HelpModal.vue`, `frontend/src/composables/commands/templates.js`, `frontend/src/components/modals/TemplateEditorModal.vue`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** a 1366 px la ayuda muestra dos columnas y filtra al escribir. La vista previa de una plantilla se actualiza junto al editor.
- **Dependencias:** G-05.
- **Prioridad:** Baja.

### D-16 — Maximizar el panel inferior

- **Problema observado:** tablas de tickets y registros de red se consultan en un panel de unos 250 px. Para ampliarlo hay que arrastrarlo y luego volver a acomodarlo a mano.
- **Cambio propuesto:** agregar al panel un botón para alternar entre el alto normal y todo el espacio bajo la topbar, sin guardar el estado maximizado ni modificar el alto elegido. `Escape` lo restaura si el foco está dentro del panel y no en una terminal.
- **Archivos afectados:** `frontend/src/views/DashboardView.vue`, `frontend/src/components/layout/DevInstancePanel.vue`, `frontend/src/stores/ui.js`.
- **Resolución objetivo:** 1366x768 y 1920x1080.
- **Criterio de aceptación:** un clic maximiza y otro restaura exactamente el alto anterior. Al recargar, el panel aparece con su alto normal.
- **Dependencias:** D-02.
- **Prioridad:** Baja.

---

## 7. Verificación general

Al terminar cada grupo de prioridad, comprobar en 360x800, 390x844, 844x390, 768x1024, 1366x768 y 1920x1080:

- [ ] La página no tiene scroll horizontal ni vertical; solo se desplazan las áreas internas.
- [ ] Se pueden abrir y cerrar los tres paneles y llegar a todas sus pestañas.
- [ ] Se puede crear, abrir, archivar y eliminar una sesión.
- [ ] Se puede enviar un mensaje y ejecutar `/help`.
- [ ] Los modales muestran todo su contenido y su pie.
- [ ] Usar la aplicación en móvil no modifica el layout guardado de desktop.
- [ ] La consola no muestra errores nuevos.
- [ ] `npm run build` termina correctamente en `frontend/`.

Para comprobar el scroll horizontal en la consola del navegador (medir los contenedores es necesario porque `overflow-x: hidden` en `body` oculta los desbordes):

```js
[...document.querySelectorAll('nav, .messages-list, .sidebar-chat, .sidebar-right, .bottom-panel, .gmm-dialog')]
  .filter(el => el.scrollWidth > el.clientWidth + 1)
```

El resultado esperado es una lista vacía.

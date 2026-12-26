# Especificación Técnica — Agent Orchestrator

## 1. Visión del proyecto

Orquestador de agentes IA. En su fase inicial, ofrece un chat con un agente de programación basado en DeepSeek. En fases futuras permitirá orquestar agentes a través de la API de OpenCode.

## 2. Stack tecnológico

| Capa | Tecnología | Versión |
|---|---|---|
| Backend | Node.js + Express | 21+ / 4.21+ |
| Base de datos | SQLite | — |
| Query builder | Knex | 3+ |
| Driver BD | better-sqlite3 | 11+ |
| Frontend | Vue 3 + Vite | 3.5+ / 6+ |
| Estilos | Bootstrap | 5.3+ |
| Comunicación | HTTP REST + WebSocket (ws) | 8+ |
| Autenticación | api_memoria (sesiones en servicio centralizado in-memory vía WebSocket) | — |
| Chat IA | DeepSeek API (streaming) | — |
| Encriptación | crypto (AES-256-CBC) | nativo Node |
| **Prohibido** | TypeScript | — |

## 3. Arquitectura

```
[Cliente Vue SPA] ←→ Socket.IO ←→ [Express Server]
                                       │
                                  [Socket Handlers]
                                       │
                            ┌──────────┼──────────┐
                            │          │          │
                       [Auth]     [Chat]    [Settings]
                            │          │
                        [SQLite]  [DeepSeek API]
```

- Frontend SPA se comunica **exclusivamente** por Socket.IO (sin HTTP REST)
- Express sirve como base HTTP para montar Socket.IO y servir estáticos en producción
- Sesiones manejadas con cookies vía api_memoria (servicio centralizado in-memory key-value con TTL)
- `api_memoria` expone tanto HTTP REST como WebSocket en el mismo puerto. El backend se comunica **exclusivamente por WebSocket** a través de `memoriaClient.js` con reconexión automática.

## 4. Estructura del proyecto

```
/
├── AGENTS.md
├── docs/
│   └── ESPECIFICACION_TECNICA.md
├── .gitignore
├── backend/
│   ├── .env                     # Variables de entorno
│   ├── package.json
│   ├── knexfile.js              # Configuración Knex
│   ├── scripts/

│   ├── migrations/              # Migraciones Knex
│   │   ├── 001_create_users.js
│   │   ├── 002_create_chat_sessions.js
│   │   ├── 003_create_chat_messages.js
│   │   └── 004_create_settings.js
│   ├── seeds/
│   │   └── 001_admin_user.js    # Seed admin/admin
│   └── src/
│       ├── index.js             # Entrypoint Express + Socket.IO
│       ├── config/
│       │   └── db.js            # Instancia Knex
│       ├── socketHandlers/
│       │   ├── auth.js          # login, logout, me
│       │   ├── chat.js          # sesiones, mensajes, streaming
│       │   └── settings.js      # get/set API keys y prompt
│       ├── services/
│       │   ├── crypto.js        # Encriptación AES-256-CBC
│       │   └── deepseek.js      # Cliente DeepSeek API (streaming)
│       └── middlewares/
│           ├── memoriaSession.js  # Middleware de sesión vía api_memoria
│           └── sessionAuth.js   # (Eliminado — reemplazado por memoriaSession.js)
├── frontend/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js           # Proxy /socket.io → backend
│   └── src/
│       ├── main.js              # Entrypoint Vue + Bootstrap
│       ├── App.vue              # Componente raíz
│       ├── router/
│       │   └── index.js         # Rutas con guard de sesión
│       ├── stores/
│       │   ├── auth.js          # Pinia store de autenticación
│       │   ├── chat.js          # Pinia store de chat
│       │   └── settings.js      # Pinia store de configuración
│       ├── views/
│       │   ├── LoginView.vue    # Formulario login
│       │   ├── DashboardView.vue # Layout sidebar + chat
│       │   └── SettingsView.vue # API key + system prompt
│       ├── components/
│       │   ├── Topbar.vue       # Barra superior con dropdown
│       │   ├── SidebarChat.vue  # Lista de sesiones
│       │   ├── ChatWindow.vue   # Ventana de chat + input
│       │   └── ChatMessage.vue  # Burbuja con thinking + response
│       └── composables/
│           └── useSocket.js     # Singleton Socket.IO cliente
```

## 5. Base de datos

### Modelo relacional

```sql
-- Usuarios del sistema
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','user') DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sesiones de conversación
CREATE TABLE chat_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Mensajes individuales
CREATE TABLE chat_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  role ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  thinking TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

-- Configuración (API keys, prompts)
CREATE TABLE settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT NOT NULL,
  encrypted BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### Seed inicial

- Usuario `admin` con contraseña `admin` (hash bcrypt, rol admin)
- La tabla `settings` se llena desde la interfaz (sin valores por defecto)

## 6. Backend — Socket.IO

### Eventos

| Evento | Dirección | Descripción |
|---|---|---|
| `auth:me` | S → C | Estado de sesión actual (user o null) |
| `auth:login` | C → S | Iniciar sesión |
| `auth:login_res` | S → C | Resultado del login |
| `auth:logout` | C → S | Cerrar sesión |
| `chat:sessions` | C → S | Listar sesiones del usuario |
| `chat:sessions_res` | S → C | Lista de sesiones ordenadas por updated_at DESC |
| `chat:create` | C → S | Crear nueva sesión |
| `chat:create_res` | S → C | Sesión creada || `chat:load` | C → S | Cargar mensajes de una sesión |
| `chat:load_res` | S → C | Mensajes de la sesión |
| `chat:send` | C → S | Enviar mensaje a DeepSeek |
| `chat:chunk` | S → C | Fragmento de thinking o response (streaming) |
| `chat:done` | S → C | Streaming completado |
| `chat:delete` | C → S | Eliminar sesión |
| `chat:delete_res` | S → C | Confirmación de borrado |
| `settings:get` | C → S | Obtener configuración actual |
| `settings:get_res` | S → C | Keys (enmascaradas) y prompt |
| `settings:set` | C → S | Guardar key o prompt |
| `settings:set_res` | S → C | Confirmación |

### Servicio DeepSeek

- Usa la API de DeepSeek con streaming (`stream: true`)
- Lee `deepseek_key` desde `settings` (desencriptada en runtime)
- Lee `system_prompt` desde `settings`
- Emite chunks de tipo `thinking` (razonamiento interno) y `response` (respuesta visible)
- Guarda mensaje completo (incluyendo thinking) en BD al terminar el stream

### Encriptación

- API keys se encriptan con AES-256-CBC antes de guardar en `settings`
- Clave de encriptación desde `ENCRYPTION_KEY` en `.env` (64 caracteres hex = 32 bytes)
- Formato almacenado: `iv_hex:encrypted_hex`

## 7. Frontend — Vue 3

### Layout

```
+----------------------------------------------------------+
| Topbar: Logo                    [👤 admin ▼]             |
|                                    ┌─────────────┐       |
|                                    │ Configuración│      |
|                                    │ ─────────── │       |
|                                    │ Cerrar sesión│      |
|                                    └─────────────┘       |
+--------------------+--------------------------------------+
| SIDEBAR            |  CHAT WINDOW                        |
| [＋ Nuevo chat]    |                                      |
|                   |  ┌──────────────────────────────────┐ |
| ───────────       |  │ [Thinking colapsable]           │ |
| 📄 Hoy 15:30  ←  |  │ [Response streaming]            │ |
| 📄 Hoy 14:15      |  │                                  │ |
| 📄 12/06 09:00    |  └──────────────────────────────────┘ |
|                   |  ┌────────────────┐ ┌────────┐       |
|                   |  │ Escribe aquí...│ │ Enviar │       |
|                   |  └────────────────┘ └────────┘       |
+--------------------+--------------------------------------+
```

### Configuración de paneles por sesión de chat

Cada sesión de chat tiene asociada su propia configuración de la zona de paneles:

| Clave (`chat_sessions.prefs`) | Significado |
|---|---|
| `devPanelTab` | pestaña activa del panel inferior (`DevInstancePanel.vue`) |
| `sidebarRightTab` | pestaña activa del panel derecho (`SidebarRight.vue`) |
| `panelCollapsed` | panel inferior desplegado (`false`) o colapsado (`true`) |
| `rightPanelCollapsed` | panel derecho desplegado (`false`) o colapsado (`true`) |
| `sidebarChatTab` | pestaña activa del panel de chat (`SidebarChat.vue`) |
| `activeComponents` | pestañas habilitadas por panel para la sesión |

Flujo:

1. Al seleccionar una sesión, `DashboardView.vue` llama a `ui.restoreSessionLayout(sessionId)`, que aplica primero las prefs ya presentes en el store (sin parpadeo) y luego las del backend vía `chat.fetchSessionPrefs()` (`GET /api/chat/sessions/:id/prefs`). Las respuestas obsoletas se descartan con un token si se cambió de sesión mientras tanto.
2. Al refrescarse las prefs se incrementa `chat.prefsRevision`; los paneles observan `[activeSessionId, prefsRevision]` y vuelven a restaurar su pestaña activa.
3. Cambiar de pestaña o desplegar/colapsar un panel escribe en las prefs de la sesión activa (`chat.saveSessionPrefs`, agrupado en 250 ms, `PATCH /api/chat/sessions/:id/prefs`). Sin sesión activa el valor pasa a ser el default global del usuario (`settings`: `panel_collapsed`, `right_panel_collapsed`), que es el que se usa para las sesiones que aún no guardaron ese estado.
4. Persistencia y caché: la fuente de verdad es `chat_sessions.prefs` (SQLite) y la caché es `api_memoria` (namespace `session_prefs`, key `session_<id>`, TTL 24 h, valor `{ userId, prefs }`), con escritura *write-through* en cada guardado y lectura memoria-first (`backend/src/services/sessionPrefs.service.js`).

Los tamaños (`panelHeight`, `rightPanelWidth`, anchos del sidebar) siguen siendo globales del usuario, no por sesión.

### Adaptación al viewport

- `frontend/src/assets/styles/app.css` reúne los estilos globales propios (utilidades, `.app-viewport` con `100dvh` y áreas seguras, scroll y tema oscuro de modales, pestañas desplazables).
- `useViewport()` expone `isMobile` (`max-width: 767.98px`, o `max-height: 500px` con puntero táctil), `isTablet`, `isCoarsePointer` y el tamaño de la ventana.
- En móvil, `ui.mobilePanel` (`null`, `'chats'`, `'right'`, `'bottom'`) permite un panel abierto por vez y vive solo en memoria: no modifica ni guarda el layout de desktop.
- Las vistas usan el estado y los tamaños efectivos del store (`sidebarHidden`, `rightPanelHidden`, `panelHidden`, `centralPanelHidden`, `effectiveSidebarWidth`, `effectiveRightPanelWidth`, `effectivePanelHeight`). Ningún tamaño efectivo sobrescribe el valor guardado. Desde 992 px se reservan 480 px para el área central, el sidebar de chats queda entre 180 y 420 px y el panel derecho entre 260 px y el espacio restante (se reduce primero el derecho); por debajo de 992 px cada lateral se limita al 50 % del ancho (90 % entre ambos). El panel inferior va de 120 px al 60 % del área bajo la topbar; sin preferencia guardada mide el 28 % del viewport (entre 160 y 320 px).
- En móvil, los chats se abren como cajón lateral, el panel derecho a pantalla completa bajo la topbar y el panel inferior como hoja (`DevInstancePanel` solo se monta abierta). La topbar es una sola fila de 56 px con chats, título corto, comandos, acciones del ticket y menú general.
- Las acciones del ticket (`TicketInfoBar.vue`) se definen en una lista única: desde 1600 px son botones, entre 992 y 1599 px (y en tablet) quedan cinco destacadas más el menú «Más», y en móvil todas van al menú.
- `useTabBarScroll()` hace desplazables las barras de pestañas y mantiene visible la activa.
- La barra de comandos se abre con el botón «Comandos» de la topbar, `Ctrl+K` / `Cmd+K` (salvo dentro de una terminal) o llevando el mouse al borde superior (no con puntero táctil).
- Con puntero táctil, las acciones de cada conversación y de cada mensaje se abren con un botón «⋮»; la pulsación larga sobre un mensaje queda para seleccionar texto y el menú «Copiar referencia» del clic derecho global no se intercepta.
- En móvil o táctil, la barra de comandos sugiere comandos al escribir `/`, muestra solo la última carpeta y agrega botones de historial y ejecutar. En el compositor de DeepSeek, `Enter` inserta un salto de línea con puntero táctil; en móvil es una hoja al pie que sigue a `visualViewport`.
- Con puntero táctil los campos usan 16 px (evita el zoom de iOS). En móvil los modales ocupan toda la pantalla, salvo alertas y confirmaciones.
- Los separadores usan `useDragResize({ onStart, onMove, onEnd, cursor })` (Pointer Events: mouse, dedo y lápiz) con la clase `drag-handle`; con puntero táctil su área activa es de 24 px.
- La barra de sesiones es la última fila del dashboard (`Teleport` a `#session-nav-slot`) y el botón de chat DeepSeek se posiciona dentro del área del chat.
- Los colores `--app-*`, la escala `--fs-*` (mínimo 11 px) y los botones `.btn-argentina` / `.btn-outline-argentina` se definen solo en `app.css`.
- Con puntero táctil los controles miden al menos 44 px (el alto de fila virtualizada de `FileTreePanel` acompaña). En móvil las tablas de `TableEditor` se muestran como tarjetas (`mobileListView`).
- Móvil: las terminales usan `50dvh` con barra de teclas (`Esc`, `Tab`, `Ctrl+C`, flechas) y en pantalla completa siguen a `visualViewport`. Archivos y Capturas muestran lista o vista previa (botón «← Volver»); Skills, el editor de archivos, «Mejorar descripción» alternan una sección por vez sin desmontarlas; el detalle de captura apila imagen y notas; Configuración agrupa las acciones del espacio de trabajo en un menú.
- Teléfono en horizontal (`max-height: 500px` táctil): topbar de 44 px y panel inferior a todo el alto bajo ella.
- Tablet (768 a 991.98 px): `SidebarChat` en línea con máximo de 240 px y `SidebarRight` como capa de `min(420px, 60vw)` con fondo oscurecido (`ui.rightPanelOverlay`). Su apertura vive en `ui.mobilePanel` y no se guarda.
- Las tablas Markdown del chat tienen scroll horizontal propio (`.md-table-wrap`).

### Vistas

1. **Login** (`/`) — formulario usuario/contraseña, redirige a dashboard si hay sesión
2. **Dashboard** (`/dashboard`) — sidebar con historial de sesiones + ventana de chat
3. **Settings** (`/settings`) — formulario para API Key DeepSeek y system prompt del agente

### Configuración de nueva sesión

Al pulsar **"＋ Nuevo chat"** se crea la sesión y se muestra un panel de configuración (`NewSessionSetupControl.vue`) en la ventana de chat con los siguientes campos (obligatorios marcados con `*`):

1. **Espacio de trabajo `*`** — selector de workspace
2. **Proyecto `*`** — selector de proyectos del workspace (con opción "＋ Crear proyecto en Redmine")
3. **Ticket** (opcional) — selector de tickets del proyecto
4. **Directorio de trabajo `*`** — selector de directorios (`ChatCdSelector.vue`), reutiliza el mismo componente del comando `/cd`

El botón **Confirmar** se habilita solo cuando workspace, proyecto y directorio están seleccionados. Al confirmar, se asigna workspace/proyecto/ticket a la sesión y se aplica el directorio reutilizando el mecanismo `/cd` (`POST /api/command/execute` con `command: "/cd <ruta>"`).

### Stores (Pinia)

- **auth:** estado del usuario, login/logout, escucha `auth:me`
- **chat:** sesiones, mensajes, streaming (thinking + response), CRUD de sesiones
- **settings:** keys enmascaradas, prompt, guardado

### Router

- Guard de navegación: verifica `auth.user` antes de rutas protegidas
- Redirección automática a login si no hay sesión

### Reporte contextual (notas de desarrollo)

- Paquete `@greenborn/vue-greenborn-reporte-contextual` montado en `App.vue` (solo si `VITE_SGI_API_URL` y `VITE_SGI_PROYECTO_SLUG` están definidas).
- Disparo: **Alt + clic derecho** (menú "Reportar este elemento") o **tecla `d` mantenida + clic izquierdo**. El clic derecho sin Alt conserva el menú contextual de componentes (`useComponentContextMenu.js`), que ignora los eventos con Alt.
- Envío: el paquete consulta la apikey pública diaria en `GET {SGI}/api/public/notas-desarrollo/api-key` y luego hace `POST {SGI}/api/public/notas-desarrollo` con header `X-Api-Key`. Payload: `slug_proyecto`, `notas`, `localizacion_componente`, `url`, `version`, `navegador`, `ancho_viewport`, `alto_viewport`, `es_movil` y `captura_pantalla` (webp base64, opcional).
- El `slug_proyecto` debe existir en la tabla `proyectos` del SGI; si no, el SGI responde `El proyecto no existe`.

## 8. Configuración de entorno

### `backend/.env`

```
PORT=4000
SESSION_SECRET=cambiar_en_produccion
SERVICIO_MEMORIA_PORT=4101
MEMORIA_API_KEY=sk-mem-...

DB_HOST=localhost
DB_PORT=3306
DB_USER=agent_orchestrator
DB_PASSWORD=agent_orchestrator
DB_NAME=agent_orchestrator

ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef

PROCESOS_CONSOLA_API_KEY=sk-procesos-...
```

### `frontend/.env`

```
VITE_BACKEND_URL=http://localhost:4000
VITE_SGI_API_URL=
VITE_SGI_PROYECTO_SLUG=
VITE_REPORTE_VERSION=
```

Ver `frontend/.env.example`. `VITE_SGI_*` apuntan al SGI (reporte contextual).

## 9. Comandos de desarrollo

### Backend

```bash
cd backend
npm run migrate         # Ejecutar migraciones
npm run seed            # Seed admin/admin
npm run dev             # Servidor con --watch (puerto 4000)
npm run dev:all         # Inicia backend + frontend juntos (concurrently)
```

### Frontend

```bash
cd frontend
npm run dev             # Servidor Vite (puerto 5173)
npm run build           # Build producción
```

### Orden inicial obligatorio

```
sudo setup-db → migrate → seed → dev (backend) → dev (frontend)
```

O con un solo comando (desde `backend/`):

```
npm run dev:all
```

## 10. Convenciones

- **No TypeScript** — todo el código en JavaScript puro
- **No PrimeVue** — solo Bootstrap 5 como framework de estilos
- **Migraciones Knex** — no raw SQL ni otros ORM
- **Comunicación Socket.IO** — cero llamadas HTTP entre frontend y backend
- **API keys encriptadas** en BD, desencriptadas solo al usar
- **Streaming** — thinking y response se emiten chunk por chunk
- **Historial ordenado** por `updated_at DESC`, sesión activa resaltada

## 11. Fases futuras (no implementadas)

- Gestión de usuarios CRUD (pantalla `/users`)
- Integración con OpenCode API para orquestar agentes externos
- Historial de tareas de agentes
- Sidebar ampliada con secciones adicionales

## 12. Testing

(Pendiente de definir)

import express from 'express';
import {
  initInterfazRemotaLogin,
  stopInterfazRemotaWs,
  getInterfazRemotaStatus,
  setInterfazRemotaEnabled,
  enableInterfazRemota,
  reconnectInterfazRemota,
  getInterfazRemotaIoLog,
  subscribeIoEvents,
  emitIfConnected,
} from './socketClient.js';
import path from 'node:path';
import {
  listarAlmacenamiento,
  obtenerArchivoAlmacenamiento,
  crearCarpetaAlmacenamiento,
  moverAlmacenamiento,
  subirAlmacenamientoIniciar,
  subirAlmacenamientoChunk,
  subirAlmacenamientoFinalizar,
  subirAlmacenamientoCancelar,
} from './almacenamiento.js';
import {
  createRemoteTerminal,
  writeRemoteTerminal,
  resizeRemoteTerminal,
  closeRemoteTerminal,
  listRemoteTerminals,
} from './remoteTerminal.js';

const PORT = process.env.SERVICIO_INTERFAZ_REMOTA_PORT;
if (!PORT) {
  console.log('SERVICIO_INTERFAZ_REMOTA_PORT no está definido en .env');
  process.exit(1);
}

const API_KEY = process.env.INTERFAZ_REMOTA_API_KEY;
if (!API_KEY) {
  console.log('INTERFAZ_REMOTA_API_KEY no está definida en .env');
  process.exit(1);
}

function apiKeyAuth(req, res, next) {
  const token = req.headers['x-api-key'];
  if (!token || token !== API_KEY) {
    return res.status(401).json({ success: false, error: 'API key inválida' });
  }
  next();
}

const app = express();
app.use(express.json({ limit: '10mb' }));

app.get('/status', apiKeyAuth, (req, res) => {
  res.json(getInterfazRemotaStatus());
});

app.get('/events', apiKeyAuth, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: 3000\n\n`);
  res.write(`data: ${JSON.stringify({ type: 'snapshot', ioLog: getInterfazRemotaIoLog() })}\n\n`);

  const unsubscribe = subscribeIoEvents(res);
  req.on('close', () => {
    unsubscribe();
    try { res.end(); } catch (err) { /* ya cerrado */ }
  });
  req.on('error', () => unsubscribe());
});

app.post('/enable', apiKeyAuth, async (req, res) => {
  try {
    await enableInterfazRemota();
    res.json(getInterfazRemotaStatus());
  } catch (err) {
    console.log('[interfaz_remota] Error al habilitar conexión:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/disable', apiKeyAuth, (req, res) => {
  setInterfazRemotaEnabled(false);
  res.json(getInterfazRemotaStatus());
});

app.post('/reconnect', apiKeyAuth, async (req, res) => {
  try {
    await reconnectInterfazRemota();
    res.json(getInterfazRemotaStatus());
  } catch (err) {
    console.log('[interfaz_remota] Error al reconectar:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint que usa el backend principal para reenviar hacia la gestión interna los
// eventos de streaming (chat, opencode, componentes) cuyo estado vive en el backend.
app.post('/internal/relay', apiKeyAuth, (req, res) => {
  const { event, payload } = req.body || {};
  if (!event || typeof event !== 'string') {
    return res.status(400).json({ success: false, error: 'event requerido' });
  }
  const ok = emitIfConnected(event, payload);
  res.json({ success: ok, error: ok ? undefined : 'Socket no conectado a la gestión interna' });
});

// Rutas de prueba manual de terminales remotas (equivalentes a las que exponía el
// backend principal antes de que las terminales remotas se movieran a este servicio).
app.post('/test/terminal/create', apiKeyAuth, async (req, res) => {
  try {
    const result = await createRemoteTerminal(req.body || {});
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.log('[interfaz_remota] error en prueba de terminal create:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post('/test/terminal/input', apiKeyAuth, async (req, res) => {
  try {
    const result = await writeRemoteTerminal(req.body || {});
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.log('[interfaz_remota] error en prueba de terminal input:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post('/test/terminal/resize', apiKeyAuth, async (req, res) => {
  try {
    const result = await resizeRemoteTerminal(req.body || {});
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.log('[interfaz_remota] error en prueba de terminal resize:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post('/test/terminal/close', apiKeyAuth, async (req, res) => {
  try {
    const result = await closeRemoteTerminal(req.body || {});
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.log('[interfaz_remota] error en prueba de terminal close:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post('/test/terminal/list', apiKeyAuth, async (req, res) => {
  try {
    const result = await listRemoteTerminals(req.body || {});
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.log('[interfaz_remota] error en prueba de terminal list:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});


// --- Almacenamiento compartido por HTTP (sincronización de galería del panel unificado) ---
app.get('/almacenamiento/listar', apiKeyAuth, async (req, res) => {
  const result = await listarAlmacenamiento({
    dir: req.query.dir || '',
    depth: req.query.depth,
    showHidden: req.query.showHidden,
  });
  res.json(result);
});

app.get('/almacenamiento/archivo', apiKeyAuth, async (req, res) => {
  const info = await obtenerArchivoAlmacenamiento(req.query.ruta);
  if (!info) return res.status(404).json({ success: false, error: 'Archivo no encontrado' });
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(info.size));
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(info.path))}`);
  res.setHeader('X-Archivo-Mtime-Ms', String(info.mtimeMs));
  res.sendFile(info.path);
});

app.post('/almacenamiento/carpetas', apiKeyAuth, async (req, res) => {
  res.json(await crearCarpetaAlmacenamiento(req.body || {}));
});

app.patch('/almacenamiento/mover', apiKeyAuth, async (req, res) => {
  res.json(await moverAlmacenamiento(req.body || {}));
});

app.post('/almacenamiento/subir/iniciar', apiKeyAuth, async (req, res) => {
  res.json(await subirAlmacenamientoIniciar(req.body || {}));
});
app.post('/almacenamiento/subir/chunk', apiKeyAuth, async (req, res) => {
  res.json(await subirAlmacenamientoChunk(req.body || {}));
});
app.post('/almacenamiento/subir/finalizar', apiKeyAuth, async (req, res) => {
  res.json(await subirAlmacenamientoFinalizar(req.body || {}));
});
app.post('/almacenamiento/subir/cancelar', apiKeyAuth, async (req, res) => {
  res.json(await subirAlmacenamientoCancelar(req.body || {}));
});

const server = app.listen(PORT, (err) => {
  if (err) {
    console.log('Error al iniciar servicio interfaz_remota:', err.message);
    process.exit(1);
  }
  console.log(`Servicio interfaz_remota escuchando en el puerto ${PORT}`);
  initInterfazRemotaLogin();
});

process.on('uncaughtException', (err, origin) => {
  console.log('[interfaz_remota] UNCAUGHT EXCEPTION:', err.message, '\n', err.stack, '\norigin:', origin);
});

process.on('unhandledRejection', (reason) => {
  console.log('[interfaz_remota] UNHANDLED REJECTION:', reason instanceof Error ? reason.message : reason);
});

function shutdown() {
  stopInterfazRemotaWs();
  server.close();
}

process.on('exit', shutdown);
process.on('SIGTERM', () => { shutdown(); process.exit(0); });
process.on('SIGINT', () => { shutdown(); process.exit(0); });

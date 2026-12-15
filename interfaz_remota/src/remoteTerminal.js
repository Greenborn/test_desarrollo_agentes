import http from 'http';
import { WebSocket } from 'ws';

// Terminales remotas: cliente de `api_procesos_consola`, el mismo servicio que usa la UI
// local. Así cada terminal de una sesión de chat se ve y se controla desde ambos lados,
// sin importar dónde se haya abierto. Este proceso no crea PTYs propios: se conecta por
// WebSocket como un consumidor más y retransmite data/exit a la gestión interna.

const HOST = process.env.PROCESOS_CONSOLA_HOST || 'localhost';
const PORT = process.env.SERVICIO_PROCESOS_CONSOLA_PORT;
const API_KEY = process.env.PROCESOS_CONSOLA_API_KEY;
const OUTPUT_MAX = 50000;
const ATTACH_TIMEOUT_MS = 5000;

// terminalId -> { chatSessionId, ws, output, live, ready: Promise<boolean> }
const attached = new Map();
let emitter = null;

function emit(event, payload) {
  if (emitter) emitter(event, payload);
  else console.log('[remoteTerminal] evento sin emisor SGI:', event);
}

export function setRemoteTerminalEmitter(fn) {
  emitter = fn;
}

function api(method, path, body = null) {
  return new Promise((resolve, reject) => {
    if (!PORT || !API_KEY) {
      reject(new Error('SERVICIO_PROCESOS_CONSOLA_PORT y PROCESOS_CONSOLA_API_KEY son requeridos'));
      return;
    }
    const req = http.request({
      hostname: HOST,
      port: PORT,
      path,
      method,
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      timeout: ATTACH_TIMEOUT_MS,
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) reject(new Error(parsed.error ? parsed.error : `HTTP ${res.statusCode}`));
          else resolve(parsed);
        } catch (err) {
          reject(new Error(`Respuesta inválida de api_procesos_consola (HTTP ${res.statusCode}): ${err.message}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout de api_procesos_consola')));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Conecta (una sola vez) el WebSocket de una terminal. `ready` se resuelve al recibir
// `created`: lo anterior es la salida acumulada, que se guarda sin reemitirse.
function attach(terminalId, chatSessionId) {
  const existing = attached.get(terminalId);
  if (existing) return existing;

  const ws = new WebSocket(`ws://${HOST}:${PORT}/?terminalId=${encodeURIComponent(terminalId)}`);
  const record = { chatSessionId, ws, output: '', live: false, ready: null };
  attached.set(terminalId, record);

  record.ready = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ATTACH_TIMEOUT_MS);
    const done = (ok) => { clearTimeout(timer); resolve(ok); };

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch (err) {
        console.log('[remoteTerminal] mensaje WS inválido:', err.message);
        return;
      }
      if (msg.type === 'data') {
        record.output = (record.output + msg.data).slice(-OUTPUT_MAX);
        if (record.live) emit('interfaz-remota:terminal:data', { chatSessionId, terminalId, data: msg.data });
      } else if (msg.type === 'created') {
        record.live = true;
        done(true);
      } else if (msg.type === 'exit') {
        attached.delete(terminalId);
        emit('interfaz-remota:terminal:exit', {
          chatSessionId, terminalId, code: msg.code, signal: msg.signal, output: record.output,
        });
        done(false);
      } else if (msg.type === 'error') {
        console.log(`[remoteTerminal] error de la terminal ${terminalId}:`, msg.message);
        done(false);
      }
    });
    ws.on('error', (err) => {
      console.log(`[remoteTerminal] WS error terminal ${terminalId}:`, err.message);
      done(false);
    });
    ws.on('close', () => {
      // Si la terminal sigue viva, el próximo list/input vuelve a conectar.
      if (attached.get(terminalId) === record) attached.delete(terminalId);
      done(false);
    });
  });
  return record;
}

async function listService(chatSessionId) {
  return api('GET', `/api/terminal?chatSessionId=${encodeURIComponent(chatSessionId)}`);
}

export async function createRemoteTerminal({ chatSessionId, cwd = null, cmd = null } = {}) {
  if (!chatSessionId) return { success: false, error: 'chatSessionId requerido' };
  const body = { chatSessionId };
  if (cwd && typeof cwd === 'string') body.cwd = cwd;
  if (cmd && typeof cmd === 'string' && cmd.trim()) body.cmd = cmd.trim();

  const { terminalId } = await api('POST', '/api/terminal', body);
  // La shell arranca con la primera conexión WebSocket.
  if (!(await attach(terminalId, chatSessionId).ready)) {
    return { success: false, error: 'No se pudo iniciar la terminal' };
  }
  return { success: true, data: { terminalId } };
}

async function send(terminalId, chatSessionId, message) {
  let record = attached.get(terminalId);
  if (!record) {
    if (!chatSessionId) return { success: false, error: 'Terminal no conectada: chatSessionId requerido' };
    const terminals = await listService(chatSessionId);
    if (!terminals.some((t) => t.terminalId === terminalId)) return { success: false, error: 'Terminal no encontrada' };
    record = attach(terminalId, chatSessionId);
  }
  if (!(await record.ready) || record.ws.readyState !== WebSocket.OPEN) {
    return { success: false, error: 'Terminal sin conexión' };
  }
  record.ws.send(JSON.stringify(message));
  return { success: true };
}

export async function writeRemoteTerminal({ terminalId = null, chatSessionId = null, data = null } = {}) {
  if (!terminalId) return { success: false, error: 'terminalId requerido' };
  if (data === null || data === undefined) return { success: false, error: 'data requerido' };
  return send(terminalId, chatSessionId, { type: 'input', data });
}

export async function resizeRemoteTerminal({ terminalId = null, chatSessionId = null, cols = null, rows = null } = {}) {
  if (!terminalId) return { success: false, error: 'terminalId requerido' };
  const c = parseInt(cols, 10);
  const r = parseInt(rows, 10);
  if (!c || !r || c < 1 || r < 1) return { success: false, error: 'cols y rows deben ser enteros positivos' };
  return send(terminalId, chatSessionId, { type: 'resize', cols: c, rows: r });
}

export async function closeRemoteTerminal({ terminalId = null } = {}) {
  if (!terminalId) return { success: false, error: 'terminalId requerido' };
  await api('DELETE', `/api/terminal/${encodeURIComponent(terminalId)}`);
  return { success: true };
}

// Lista todas las terminales de la sesión (abiertas local o remotamente) y queda
// suscripto a ellas. `known` evita reenviar el historial de las que el SGI ya tiene.
export async function listRemoteTerminals({ chatSessionId = null, known = [] } = {}) {
  if (!chatSessionId) return { success: false, error: 'chatSessionId requerido' };
  const knownIds = new Set(Array.isArray(known) ? known : []);
  const terminals = await listService(chatSessionId);
  const list = await Promise.all(terminals.map(async (t) => {
    const record = attach(t.terminalId, chatSessionId);
    const item = {
      terminalId: t.terminalId,
      chatSessionId: t.chatSessionId,
      cwd: t.cwd,
      cmd: t.cmd,
      pid: t.pid,
      createdAt: t.createdAt,
    };
    if ((await record.ready) && !knownIds.has(t.terminalId)) item.output = record.output;
    return item;
  }));
  return { success: true, data: { terminals: list } };
}

// Solo se desconecta: las terminales son compartidas con la UI local y siguen vivas.
export function detachAllRemoteTerminals() {
  for (const record of attached.values()) record.ws.close();
  attached.clear();
}

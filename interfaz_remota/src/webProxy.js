import http from 'http';
import zlib from 'zlib';
import { promisify } from 'util';

// Proxy HTTP hacia proyectos levantados en localhost, usado por el "visor web" de la gestión
// interna. Cada petición del navegador remoto llega como un evento de socket y se responde
// en el ACK. No soporta WebSocket ni SSE (la respuesta se envía completa).

const gzip = promisify(zlib.gzip);

const TIMEOUT_MS = 40000;
const MAX_RESPUESTA_BYTES = 40 * 1024 * 1024;
// Por debajo del maxPayload del SGI (20 MB): superarlo cierra la conexión.
const MAX_ENVIO_BYTES = 12 * 1024 * 1024;
const MAX_VISORES = 50;
const METODOS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const HEADERS_PEDIDO_EXCLUIDOS = new Set(['host', 'cookie', 'origin', 'referer', 'accept-encoding', 'connection', 'content-length']);
const HEADERS_RESPUESTA_EXCLUIDOS = new Set(['set-cookie', 'content-length', 'content-encoding', 'transfer-encoding', 'connection', 'keep-alive']);
const COMPRIMIBLE = /^(text\/|application\/(javascript|json|xml|xhtml\+xml|wasm)|image\/svg)/i;

// El navegador no puede guardar las cookies de una respuesta generada por un Service Worker:
// se guardan acá, por visor. Como en el navegador, no se separan por puerto de localhost.
const frascos = new Map();

function frascoDe(visorId) {
  let frasco = frascos.get(visorId);
  if (!frasco) {
    frasco = new Map();
    frascos.set(visorId, frasco);
    if (frascos.size > MAX_VISORES) frascos.delete(frascos.keys().next().value);
  }
  return frasco;
}

function guardarCookies(frasco, setCookie = []) {
  for (const linea of setCookie) {
    const [par, ...atributos] = linea.split(';');
    const igual = par.indexOf('=');
    if (igual < 1) continue;
    const nombre = par.slice(0, igual).trim();
    const valor = par.slice(igual + 1).trim();
    const vencida = atributos.some((a) => {
      const [k, v] = a.trim().split('=');
      if (k.toLowerCase() === 'max-age') return Number(v) <= 0;
      if (k.toLowerCase() === 'expires') return Date.parse(v) <= Date.now();
      return false;
    });
    if (vencida || !valor) frasco.delete(nombre);
    else frasco.set(nombre, valor);
  }
}

function puertoValido(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
}

function pedirLocal({ puerto, metodo, ruta, headers, cuerpo }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: 'localhost', port: puerto, method: metodo, path: ruta, headers }, (res) => {
      if (String(res.headers['content-type']).startsWith('text/event-stream')) {
        res.destroy();
        reject(new Error('El visor web no soporta respuestas SSE (text/event-stream)'));
        return;
      }
      const partes = [];
      let total = 0;
      res.on('data', (parte) => {
        total += parte.length;
        if (total > MAX_RESPUESTA_BYTES) {
          res.destroy();
          reject(new Error('La respuesta supera el tamaño máximo permitido'));
          return;
        }
        partes.push(parte);
      });
      res.on('end', () => resolve({ res, cuerpo: Buffer.concat(partes) }));
      res.on('error', reject);
    });
    const temporizador = setTimeout(() => req.destroy(new Error(`localhost:${puerto} no respondió a tiempo`)), TIMEOUT_MS);
    req.on('close', () => clearTimeout(temporizador));
    req.on('error', reject);
    if (cuerpo) req.write(cuerpo);
    req.end();
  });
}

export async function proxyHttp({ visorId, puerto, puertoOrigen, metodo, ruta, headers, cuerpo } = {}) {
  const destino = puertoValido(puerto);
  const origen = puertoValido(puertoOrigen);
  if (!destino || !origen) return { success: false, error: 'puerto y puertoOrigen deben estar entre 1 y 65535' };
  if (!visorId || typeof visorId !== 'string') return { success: false, error: 'visorId requerido' };
  if (!METODOS.includes(metodo)) return { success: false, error: 'Método no permitido' };
  if (typeof ruta !== 'string' || !ruta.startsWith('/')) return { success: false, error: 'ruta inválida' };
  if (!Array.isArray(headers)) return { success: false, error: 'headers requerido' };

  const frasco = frascoDe(visorId);
  const enviados = {};
  for (const [nombre, valor] of headers) {
    const clave = String(nombre).toLowerCase();
    if (!HEADERS_PEDIDO_EXCLUIDOS.has(clave)) enviados[clave] = String(valor);
  }
  enviados['accept-encoding'] = 'identity';
  enviados.origin = `http://localhost:${origen}`;
  enviados.referer = `http://localhost:${origen}/`;
  if (frasco.size) enviados.cookie = [...frasco].map(([k, v]) => `${k}=${v}`).join('; ');
  const datos = cuerpo ? Buffer.from(cuerpo) : null;
  if (datos) enviados['content-length'] = datos.length;

  const { res, cuerpo: recibido } = await pedirLocal({ puerto: destino, metodo, ruta, headers: enviados, cuerpo: datos });
  guardarCookies(frasco, res.headers['set-cookie']);

  const comprimir = recibido.length > 1024 && COMPRIMIBLE.test(String(res.headers['content-type']));
  const salida = comprimir ? await gzip(recibido) : recibido;
  if (salida.length > MAX_ENVIO_BYTES) return { success: false, error: 'La respuesta supera el tamaño máximo permitido' };

  return {
    success: true,
    status: res.statusCode,
    headers: Object.entries(res.headers)
      .filter(([nombre]) => !HEADERS_RESPUESTA_EXCLUIDOS.has(nombre))
      .map(([nombre, valor]) => [nombre, Array.isArray(valor) ? valor.join(', ') : valor]),
    cuerpo: salida,
    gzip: comprimir,
  };
}

// Servidor de la tienda (Cloudflare Workers + D1): recibe pedidos y da servicio al panel de César.
import TIENDA from '../tarifas.js';

const ESTADOS = ['nuevo', 'confirmado', 'pagado', 'imprimiendo', 'enviado', 'cancelado'];
const MAX = 300_000, POR_HORA = 40, DIAS = 30;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const error = (t, status) => json({ error: t }, status);
const texto = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';

// Lee el cuerpo sin pasar del límite, diga lo que diga la cabecera
async function cuerpo(req) {
  if (!(req.headers.get('content-type') || '').startsWith('application/json') || !req.body) return null;
  const r = req.body.getReader(), P = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) { await r.cancel(); return null; } P.push(value); }
  const u = new Uint8Array(n); let o = 0; for (const p of P) { u.set(p, o); o += p.length; }
  try { const j = JSON.parse(new TextDecoder().decode(u)); return j && typeof j === 'object' ? j : null; } catch { return null; }
}

function validar(j) {
  const c = j.cliente || {}, d = j.diseno;
  const cliente = { nombre: texto(c.nombre, 80), telefono: texto(c.telefono, 20), correo: texto(c.correo, 120), direccion: texto(c.direccion, 160), cp: texto(c.cp, 5), ciudad: texto(c.ciudad, 80), provincia: texto(c.provincia, 60), notas: texto(c.notas, 600) };
  if (!cliente.nombre || !cliente.direccion || !cliente.ciudad || !cliente.provincia) return { mal: 'Faltan datos de envío.' };
  if (!/^\+?[\d\s-]{9,}$/.test(cliente.telefono)) return { mal: 'Revisa el teléfono.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.correo)) return { mal: 'Revisa el correo.' };
  if (!/^\d{5}$/.test(cliente.cp)) return { mal: 'Revisa el código postal.' };
  if (!/^[0-9a-f-]{36}$/i.test(j.clave || '')) return { mal: 'Pedido no válido.' };
  if (!d || !Array.isArray(d.S) || !d.S.length || d.S.length > 10 || d.S.some(q => !q || !Array.isArray(q.bins) || q.bins.length > 600)) return { mal: 'El diseño no es válido.' };
  const total = Number(j.total);
  return { cliente, diseno: { S: d.S, prueba: d.prueba ? 1 : 0 }, total: Number.isFinite(total) && total >= 0 && total < 1e5 ? Math.round(total * 100) / 100 : 0, tarifas: texto(j.tarifas, 40) };
}

// Aviso opcional por Telegram, sin datos personales del cliente
async function avisar(env, numero, total) {
  if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT) return;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT, text: `Pedido ${numero} recibido. Total estimado: ${total.toFixed(2).replace('.', ',')} €` }) });
    if (!r.ok) console.error('Aviso no enviado', r.status);
  } catch { console.error('Aviso no enviado'); }
}

async function nuevoPedido(req, env, ctx) {
  if (!TIENDA.abierta) return error('Ahora mismo no se aceptan pedidos.', 503);
  const j = await cuerpo(req); if (!j) return error('Pedido no válido.', 400);
  if (j.web) return error('Pedido no válido.', 400); // casilla trampa para robots
  const v = validar(j); if (v.mal) return error(v.mal, 400);
  const ya = await env.DB.prepare('SELECT numero FROM pedidos WHERE clave = ?').bind(j.clave).first();
  if (ya) return json({ numero: ya.numero });
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE creado > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')").first('n');
  if (n >= POR_HORA) return error('Hay muchos pedidos a la vez. Prueba dentro de un rato.', 429);
  const r = await env.DB.prepare('INSERT INTO pedidos (clave, creado, cliente, diseno, total, tarifas) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (clave) DO NOTHING RETURNING numero')
    .bind(j.clave, new Date().toISOString(), JSON.stringify(v.cliente), JSON.stringify(v.diseno), v.total, v.tarifas).first();
  if (!r) return json({ numero: await env.DB.prepare('SELECT numero FROM pedidos WHERE clave = ?').bind(j.clave).first('numero') });
  ctx.waitUntil(avisar(env, r.numero, v.total));
  return json({ numero: r.numero }, 201);
}

// Sesión del panel: cookie firmada con la clave
const enc = new TextEncoder();
const llave = clave => crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytes = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
async function entrar(req, env) {
  const j = await cuerpo(req), k = await llave(env.PANEL_CLAVE);
  const a = await crypto.subtle.sign('HMAC', k, enc.encode(texto(j && j.clave, 200)));
  if (!await crypto.subtle.verify('HMAC', k, a, enc.encode(env.PANEL_CLAVE))) { await new Promise(r => setTimeout(r, 800)); return error('Esa clave no es correcta.', 401); }
  const fin = String(Date.now() + DIAS * 864e5), f = hex(await crypto.subtle.sign('HMAC', k, enc.encode('panel|' + fin)));
  return json({ ok: 1 }, 200, { 'set-cookie': `panel=${fin}.${f}; Path=/api/panel; Max-Age=${DIAS * 86400}; HttpOnly; Secure; SameSite=Strict` });
}
async function dentro(req, env) {
  const m = /(?:^|;\s*)panel=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') || '');
  return !!m && +m[1] > Date.now() && crypto.subtle.verify('HMAC', await llave(env.PANEL_CLAVE), bytes(m[2]), enc.encode('panel|' + m[1]));
}

async function panel(req, env, ruta) {
  if (!env.PANEL_CLAVE || env.PANEL_CLAVE.length < 16) return error('Falta configurar PANEL_CLAVE con 16 caracteres o más.', 503);
  if (ruta === '/entrar' && req.method === 'POST') return entrar(req, env);
  if (!await dentro(req, env)) return error('Entra con tu clave.', 401);
  if (ruta === '/salir' && req.method === 'POST') return json({ ok: 1 }, 200, { 'set-cookie': 'panel=; Path=/api/panel; Max-Age=0; HttpOnly; Secure; SameSite=Strict' });
  if (ruta === '/pedidos' && req.method === 'GET') {
    const { results } = await env.DB.prepare("SELECT numero, creado, estado, total, importe, json_extract(cliente, '$.nombre') AS nombre FROM pedidos ORDER BY numero DESC LIMIT 300").all();
    return json({ pedidos: results });
  }
  const m = /^\/pedidos\/(\d+)$/.exec(ruta); if (!m) return error('No existe.', 404);
  const n = +m[1];
  if (req.method === 'GET') {
    const p = await env.DB.prepare('SELECT * FROM pedidos WHERE numero = ?').bind(n).first();
    return p ? json({ ...p, clave: undefined, cliente: JSON.parse(p.cliente), diseno: JSON.parse(p.diseno) }) : error('No existe ese pedido.', 404);
  }
  if (req.method === 'PATCH') {
    const j = await cuerpo(req); if (!j) return error('Cambio no válido.', 400);
    const importe = j.importe === '' || j.importe == null ? null : Number(j.importe);
    if (!ESTADOS.includes(j.estado) || (importe !== null && !(importe >= 0 && importe < 1e5))) return error('Cambio no válido.', 400);
    const r = await env.DB.prepare('UPDATE pedidos SET estado = ?, importe = ?, seguimiento = ?, notas = ? WHERE numero = ?').bind(j.estado, importe, texto(j.seguimiento, 120), texto(j.notas, 2000), n).run();
    return r.meta.changes ? json({ ok: 1 }) : error('No existe ese pedido.', 404);
  }
  if (req.method === 'DELETE') { await env.DB.prepare('DELETE FROM pedidos WHERE numero = ?').bind(n).run(); return json({ ok: 1 }); }
  return error('No existe.', 404);
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/api/pedidos') return req.method === 'POST' ? await nuevoPedido(req, env, ctx) : error('No existe.', 404);
      if (pathname.startsWith('/api/panel/')) return await panel(req, env, pathname.slice(10));
      if (pathname.startsWith('/api/')) return error('No existe.', 404);
      return env.ASSETS.fetch(req);
    } catch (e) { console.error(e && e.message); return error('Algo ha fallado. Prueba de nuevo en un momento.', 500); }
  }
};

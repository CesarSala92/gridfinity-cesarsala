const test = require('node:test'), assert = require('node:assert/strict');
const Geo = require('../geo.js'), P = require('../piezas.js'), T = require('../tarifas.js');

// Cada arista debe aparecer las mismas veces en los dos sentidos: malla cerrada
function abiertas(t) {
  const E = new Map(), k = i => [0, 1, 2].map(j => Math.round(t[i + j] * 1e4)).join();
  for (let i = 0; i < t.length; i += 9) { const v = [k(i), k(i + 3), k(i + 6)]; for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; if (a !== b) { const [q, s] = a < b ? [a + '|' + b, 1] : [b + '|' + a, -1]; E.set(q, (E.get(q) || 0) + s); } } }
  return [...E.values()].filter(Boolean).length;
}
const caja = { ...P.C0, w: 2, d: 2 }, minis = { ...P.W0, kind: 'minis', w: 4, d: 4 };
const PIEZAS = {
  'rejilla con relleno y enganches': () => Geo.plate(4, 5, [1, 1, 0, 16], [-1, 1, 1, -1]), 'caja': () => Geo.bin(caja), 'caja 1×1': () => Geo.bin({ ...caja, w: 1, d: 1 }),
  'caja con divisiones, etiqueta y rampa': () => Geo.bin({ ...caja, nx: 2, ny: 2, label: 1, scoop: 1 }), 'caja sin borde': () => Geo.bin({ ...caja, lip: 0 }), 'tapa': () => Geo.lid({ ...caja, lid: 1 }),
  'minis': () => Geo.bin(minis), 'minis con imán': () => Geo.bin({ ...minis, mag: 1 }), 'botes': () => Geo.bin({ ...minis, kind: 'botes', gap: 1.6, depth: 22 }), 'pilas': () => Geo.bin({ ...P.Q0, w: 3, ds: [25, 32, 40] }) };
for (const [n, m] of Object.entries(PIEZAS)) test(`malla cerrada: ${n}`, () => { const t = m(); assert.ok(t.length > 0 && t.every(Number.isFinite)); assert.equal(abiertas(t), 0); });

const diseno = bins => P.clean({ S: [{ n: 'Mesa', W: 296, D: 522, H: 86, bins }] });
const una = { kind: 'caja', n: 'Caja', x: 0, y: 0, w: 2, d: 2, c: T.colores[0][1] };

test('el peso de una pieza maciza coincide con su volumen', () => {
  const g = P.gramos(Geo.strip(20, 1)); assert.ok(Math.abs(g / T.ajustePeso - 20 * Geo.PLATE * T.densidad / 1000) < .01);
});
test('las rejillas cubren el cajón y caben en la impresora', () => {
  for (const [W, D] of [[296, 522], [296, 423], [600, 423], [43, 43], [1200, 1200]]) for (const link of [0, 1]) {
    const d = P.clean({ S: [{ W, D, link, bins: [] }] }).S[0], ps = P.plates(d);
    assert.equal(ps.reduce((a, p) => a + p.w * p.h, 0), P.nx(d) * P.ny(d));
    ps.forEach(p => { assert.ok(p.w * 42 + p.mg[0] + p.mg[1] + (p.lk[1] ? 2.6 : 0) <= T.cama); assert.ok(p.h * 42 + p.mg[3] + (p.lk[2] ? 2.6 : 0) <= T.cama); });
  }
});
test('el total es la suma de piezas, preparación, mínimo y envío', () => {
  const q = diseno([una]), r = P.presupuesto(q), suma = r.cajones[0].piezas.reduce((a, p) => a + p.q * p.precio, 0);
  assert.ok(Math.abs(suma - r.piezas) < .005); assert.ok(Math.abs(r.piezas + r.preparacion + r.ajuste + r.envio - r.total) < .005);
});
test('un pedido pequeño sube hasta el mínimo y uno vacío no cuesta nada', () => {
  const q = diseno([{ ...una, w: 1, d: 1 }]); q.S[0].rej = 0; const r = P.presupuesto(q);
  assert.ok(Math.abs(r.total - T.minimo - T.envios[0][1]) < .005); q.S[0].bins = []; assert.equal(P.presupuesto(q).total, 0);
});
test('el envío sube con el peso y queda por confirmar si pasa del último tramo', () => {
  const con = n => { const q = P.clean({ S: Array.from({ length: n }, () => ({ W: 296, D: 522, H: 86, bins: [{ ...una, w: 6, d: 12 }] })) }); return P.presupuesto(q); };
  const mucho = con(5); assert.ok(mucho.gramos > 2000); assert.equal(mucho.sinEnvio, true); assert.equal(mucho.envio, 0);
  assert.equal(P.presupuesto(diseno([una])).envio, T.envios[0][1]);
});
test('piezas iguales se agrupan y el color las separa', () => {
  const q = diseno([una, { ...una, x: 2 }, { ...una, x: 4, c: T.colores[4][1] }]); q.S[0].rej = 0;
  assert.deepEqual(P.parts(q.S[0]).map(p => [p.q, p.cn]), [[2, T.colores[0][0]], [1, T.colores[4][0]]]);
});
test('solo se admiten colores en stock', () => {
  assert.equal(diseno([{ ...una, c: '#123456' }]).S[0].bins[0].c, T.colorCaja);
});
test('el diseño recibido se limpia: tamaños, solapes y cama', () => {
  const q = P.clean({ S: [{ W: 1e9, D: 'x', bed: 9999, bins: [una, una, { ...una, x: 90 }, { kind: 'otro' }, null] }] });
  assert.equal(q.S[0].W, 1200); assert.equal(q.S[0].D, 522); assert.equal(q.S[0].bed, T.cama); assert.equal(q.S[0].bins.length, 1);
  assert.equal(P.clean(null), null); assert.equal(P.clean({ S: [] }), null);
});
test('el ZIP lleva una carpeta por color, sin nombres repetidos y con hoja de trabajo', () => {
  const q = P.clean({ S: [0, 1].map(() => ({ W: 296, D: 522, H: 86, bins: [una, { ...una, x: 2, c: T.colores[4][1], lid: 1 }] })), prueba: 1 }), F = P.archivos(q).map(f => f[0]);
  assert.equal(new Set(F).size, F.length); assert.ok(F.includes('HOJA-DE-TRABAJO.txt'));
  F.filter(f => f.endsWith('.stl')).forEach(f => assert.match(f, /^(naranja|negro)\/\d+x_/));
});
test('los ejemplos vienen llenos, sin avisos y con colores en stock', () => {
  const E = require('../ejemplos.js'), q = P.clean({ S: E }); assert.equal(E.length, 5);
  q.S.forEach((d, i) => {
    assert.equal(d.bins.length, E[i].bins.length, d.n); assert.equal(d.bins.reduce((a, b) => a + b.w * b.d, 0), P.nx(d) * P.ny(d), d.n);
    d.bins.forEach((b, j) => { assert.deepEqual(P.warns(b, d), [], b.n); assert.equal(b.c, E[i].bins[j].c); });
    assert.equal(P.presupuesto({ S: [d] }).sinEnvio, false, d.n);
  });
});

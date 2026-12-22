// Reglas del diseño, lista de piezas, precio y ZIP. Lo comparten la tienda, el panel y las pruebas.
(function (root) {
  const node = typeof module !== 'undefined';
  const Geo = node ? require('./geo.js') : root.Geo, C = node ? require('./tarifas.js') : root.TIENDA, G = Geo.G;
  const copy = o => JSON.parse(JSON.stringify(o)), uid = () => Math.random().toString(36).slice(2, 10);
  const fmt = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const euros = n => n.toFixed(2).replace('.', ',') + ' €';
  const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'pieza';

  const W0 = { dia: 25, gap: 4, depth: 3, obj: 45, mag: 0, magD: 5, magH: 2, lip: 0, l: 0 };
  const C0 = { kind: 'caja', u: 6, nx: 1, ny: 1, label: 0, scoop: 0, lip: 1, lid: 0, wall: 1.2, obj: 0, l: 0 };
  const Q0 = { kind: 'pilas', w: 1, d: 1, u: 6, ds: [25], gr: 3.5, lip: 0, lid: 0, obj: 0, l: 0 };
  const KINDS = ['caja', 'minis', 'botes', 'pilas'];

  // Solo valen los colores en stock; cualquier otro pasa al color por defecto
  const enStock = (c, z) => C.colores.some(p => p[1] === c) ? c : z;
  const color = b => enStock(b.c, C.colorCaja), colorRejilla = d => enStock(d.cr, C.colorRejilla);
  const nombreColor = c => (C.colores.find(p => p[1] === c) || ['Otro'])[0];

  const nx = d => Math.max(1, Math.floor((d.W - .6) / G)), ny = d => Math.max(1, Math.floor((d.D - .6) / G));
  const free = (d, x, y, w, h, l, not) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= nx(d) && y + h <= ny(d) &&
    !d.bins.some(b => b.l === l && b.id !== not && x < b.x + b.w && b.x < x + w && y < b.y + b.d && b.y < y + h);

  // Apilado: altura de apoyo y avisos
  function under(d, b) {
    if (!b.l) return { z: 0, w: [] };
    const s = d.bins.filter(p => p.l === b.l - 1 && p.x < b.x + b.w && b.x < p.x + p.w && p.y < b.y + b.d && b.y < p.y + p.d), w = [];
    const area = s.reduce((a, p) => a + (Math.min(p.x + p.w, b.x + b.w) - Math.max(p.x, b.x)) * (Math.min(p.y + p.d, b.y + b.d) - Math.max(p.y, b.y)), 0);
    const hs = s.map(p => under(d, p).z + Geo.height(p) + (p.lid ? 7 : 0)), z = Math.max(0, ...hs);
    if (area < b.w * b.d) w.push('Le falta apoyo debajo: queda en parte al aire.');
    else if (Math.max(...hs) - Math.min(...hs) > .1) w.push('Las cajas de debajo tienen alturas distintas.');
    if (s.some(p => !p.lip)) w.push(`Debajo hay una pieza no apilable (${s.find(p => !p.lip).n}).`);
    else if (s.some(p => !p.lid && !(b.x <= p.x && b.x + b.w >= p.x + p.w) && !(b.y <= p.y && b.y + b.d >= p.y + p.d))) w.push('Es más pequeña que la de debajo: activa la tapa-rejilla en esa caja.');
    return { z, w };
  }
  const topOf = (d, b) => { const t = Geo.total(b); return under(d, b).z + (Geo.isWell(b) ? Math.max(t, Geo.height(b) - b.depth + b.obj) : t); };
  function warns(b, d) {
    const w = under(d, b).w.slice(), m = Math.max(b.w, b.d) * G, t = topOf(d, b);
    if (m > d.bed) w.push(`Mide ${m} mm y no cabe en la impresora (${d.bed} mm).`);
    if (t > d.H - 1) w.push(`Llega a ${fmt(t)} mm y el cajón tiene ${fmt(d.H)} mm de alto.`);
    if (Geo.isWell(b) && !Geo.wells(b).length) w.push('El hueco no cabe en este tamaño.');
    if (!Geo.isWell(b) && Geo.cells(b).some(c => c[2] - c[0] < 6 || c[3] - c[1] < 6)) w.push('Las divisiones quedan demasiado estrechas.');
    return w;
  }

  const mar = d => ({ x: Math.max(0, d.W - d.gap - nx(d) * G), y: Math.max(0, d.D - d.gap - ny(d) * G) });
  // Reparte celdas en trozos que quepan en la cama contando el relleno de los extremos
  function split(n, a, z, bed, t = 0) {
    for (let k = 1; k <= n; k++) {
      const cap = Array.from({ length: k }, (_, i) => Math.max(1, Math.floor((bed - (i ? 0 : a) - (i < k - 1 ? t : z)) / G + 1e-6)));
      if (cap.reduce((s, c) => s + c, 0) < n) continue;
      const r = Array(k).fill(0);
      for (let q = 0; q < n; q++) { let j = -1; r.forEach((v, i) => { if (v < cap[i] && (j < 0 || v < r[j])) j = i; }); r[j]++; }
      return r;
    }
    return Array(n).fill(1);
  }
  function plates(d) {
    const m = mar(d), t = d.link ? Geo.TAB[2] : 0, A = split(nx(d), m.x / 2, m.x / 2, d.bed, t), Z = split(ny(d), m.y, 0, d.bed, t), r = [], K = {};
    let x = 0;
    A.forEach((w, i) => {
      let y = 0;
      Z.forEach((h, j) => {
        const mg = [i ? 0 : m.x / 2, i < A.length - 1 ? 0 : m.x / 2, 0, j ? 0 : m.y];
        const lk = d.link ? [i ? -1 : 0, i < A.length - 1 ? 1 : 0, j < Z.length - 1 ? 1 : 0, j ? -1 : 0] : [0, 0, 0, 0], k = [w, h, ...mg, ...lk].join();
        if (!K[k]) K[k] = String.fromCharCode(65 + Object.keys(K).length % 26);
        r.push({ x, y, w, h, mg, lk, c: K[k] }); y += h;
      });
      x += w;
    });
    return r;
  }

  const name = b => `${slug(b.n)}_${b.w}x${b.d}_${fmt(Geo.total({ ...b, lid: 0 })).replace(',', '.')}mm`;
  // Piezas de un cajón, con las iguales agrupadas. g: 0 rejilla, 1 caja, 2 tapa
  function parts(d) {
    const M = new Map(), cr = colorRejilla(d), put = (key, o) => { const q = M.get(key); q ? q.q++ : M.set(key, { ...o, q: 1, cn: nombreColor(o.c) }); };
    if (d.rej !== 0) plates(d).forEach(p => put('r' + p.c, {
      g: 0, t: 'rejilla', c: cr, f: `rejilla_${p.c}_${p.w}x${p.h}`, n: `Rejilla ${p.c}`, k: 'r' + [p.w, p.h, p.mg, p.lk], m: () => Geo.plate(p.w, p.h, p.mg, p.lk),
      s: `${p.w}×${p.h} celdas, ${fmt(p.w * G + p.mg[0] + p.mg[1])} × ${fmt(p.h * G + p.mg[3])} mm` }));
    d.bins.forEach(b => {
      const { id, x, y, obj, n, l, lid, c, ...g } = b, k = JSON.stringify(g);
      put(n + color(b) + k, { g: 1, t: b.kind, c: color(b), f: name(b), n, k, m: () => Geo.bin(b), w: warns(b, d).length,
        s: `${b.w}×${b.d} celdas, ${fmt(Geo.total({ ...b, lid: 0 }))} mm de alto${Geo.iconSpots(b).length ? ', con icono' : ''}` });
      if (lid) {
        const ic = Geo.lidSpot(b), kt = `t${b.w}x${b.d}${ic ? JSON.stringify([b.ic, b.is, b.it, b.im, b.iv]) : ''}`;
        put(kt + color(b), { g: 2, t: 'tapa', c: color(b), f: `tapa_${b.w}x${b.d}`, n: `Tapa-rejilla ${b.w}×${b.d}`, k: kt, s: ic ? 'Con icono grabado' : 'Encaja en el borde de la caja', m: () => Geo.lid(b) });
      }
    });
    return [...M.values()].sort((a, b) => a.g - b.g);
  }
  // Dos rejillas pequeñas que se enganchan y dos cajas que se apilan
  function prueba() {
    const c = C.colorRejilla, p = (f, n, q, t, m) => ({ g: 3, t, c, cn: nombreColor(c), f, n, q, m, k: 'prueba-' + f, s: 'Prueba de ajuste' });
    return [p('prueba_rejilla_saliente', 'Rejilla 1×2 con saliente', 1, 'rejilla', () => Geo.plate(1, 2, [0, 0, 0, 0], [0, 1, 0, 0])),
      p('prueba_rejilla_hueco', 'Rejilla 1×2 con hueco', 1, 'rejilla', () => Geo.plate(1, 2, [0, 0, 0, 0], [-1, 0, 0, 0])),
      p('prueba_caja_1x1', 'Caja 1×1 baja', 2, 'caja', () => Geo.bin({ ...C0, w: 1, d: 1, u: 2 }))];
  }

  // Peso estimado: una capa maciza bajo la superficie y el resto con relleno
  function gramos(t) {
    let v = 0, a = 0;
    for (let i = 0; i < t.length; i += 9) {
      const x = t[i], y = t[i + 1], z = t[i + 2], ux = t[i + 3] - x, uy = t[i + 4] - y, uz = t[i + 5] - z, wx = t[i + 6] - x, wy = t[i + 7] - y, wz = t[i + 8] - z;
      const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
      v += (x * cx + y * cy + z * cz) / 6; a += Math.hypot(cx, cy, cz) / 2;
    }
    const m = Math.min(v, a * C.pared);
    return (m + (v - m) * C.relleno) / 1000 * C.densidad;
  }
  const pesos = new Map();
  function medir(p) {
    if (!pesos.has(p.k)) { if (pesos.size > 800) pesos.clear(); pesos.set(p.k, gramos(p.m())); }
    const [f, gh] = C.calibrado[p.t], g = pesos.get(p.k) * f, h = g / gh + C.minutosPieza / 60;
    return { ...p, gramos: g, horas: h, precio: Math.round((g * C.euroGramo + h * C.euroHora) * 100) / 100 };
  }
  // Presupuesto de un diseño {S: cajones, prueba: 0|1}
  function presupuesto(q) {
    const cajones = q.S.map(d => ({ d, piezas: parts(d).map(medir) })), extra = q.prueba ? prueba().map(medir) : [];
    const todas = [...cajones.flatMap(c => c.piezas), ...extra], suma = f => todas.reduce((a, p) => a + p.q * f(p), 0);
    const cts = n => Math.round(n * 100) / 100, piezas = cts(suma(p => p.precio)), n = suma(() => 1);
    const peso = suma(p => p.gramos), tramo = C.envios.find(e => peso + C.embalaje <= e[0]), envio = n && tramo ? tramo[1] : 0;
    const base = n ? piezas + C.preparacion : 0, ajuste = n ? cts(Math.max(0, C.minimo - base)) : 0;
    return { cajones, extra, n, piezas, preparacion: n ? C.preparacion : 0, ajuste, envio, sinEnvio: n > 0 && !tramo,
      total: n ? cts(base + ajuste + envio) : 0, gramos: peso, horas: suma(p => p.horas), avisos: todas.reduce((a, p) => a + (p.w || 0), 0) };
  }
  const horas = h => h < 1 ? Math.round(h * 60) + ' min' : fmt(h) + ' h';

  // ZIP para imprimir: una carpeta por color y la cantidad delante de cada nombre
  function archivos(q, cabecera = []) {
    const P = presupuesto(q), F = [], used = {}, L = [...cabecera, ''], total = {};
    const add = (titulo, ps) => {
      if (!ps.length) return;
      L.push(titulo);
      ps.forEach(p => {
        let f = `${slug(p.cn)}/${p.q}x_${p.f}`; const k = used[f] = (used[f] || 0) + 1; if (k > 1) f += '_v' + k;
        F.push([f + '.stl', Geo.stl(p.m())]); total[p.cn] = (total[p.cn] || 0) + p.q * p.gramos;
        L.push(`  [ ] ${p.q} x ${f}.stl  ${p.n}, ${p.s} (${Math.round(p.gramos)} g, ${horas(p.horas)} cada una)`);
      });
      L.push('');
    };
    P.cajones.forEach(c => add(`${c.d.n} (${fmt(c.d.W)} x ${fmt(c.d.D)} x ${fmt(c.d.H)} mm)`, c.piezas));
    add('Prueba de ajuste', P.extra);
    L.push('Filamento estimado por color', ...Object.entries(total).map(([c, g]) => `  ${c}: ${Math.round(g)} g`), '', `Tiempo estimado: ${horas(P.horas)}`);
    F.push(['HOJA-DE-TRABAJO.txt', new TextEncoder().encode('\ufeff' + L.join('\r\n'))]);
    return F;
  }

  // Diseño recibido de fuera (archivo o pedido): se comprueba cada valor
  const NUM = { x: [0, 40], y: [0, 40], w: [1, 40], d: [1, 40], l: [0, 20], u: [2, 20], nx: [1, 12], ny: [1, 12], wall: [1.2, 3], dia: [8, 120], gap: [1.4, 40], depth: [1.5, 60], obj: [0, 200], magD: [2, 20], magH: [1, 6], gr: [1, 12], is: [6, 200], it: [1, 16], ih: [1, 144], mag: [0, 1], lip: [0, 1], lid: [0, 1], label: [0, 1], scoop: [0, 1], im: [0, 1], iv: [0, 1], ir: [0, 1], ia: [0, 1], il: [0, 1] };
  const INT = ['x', 'y', 'w', 'd', 'l', 'u', 'nx', 'ny', 'it', 'ih'], IK = ['ic', 'is', 'it', 'im', 'iv', 'ir', 'ia', 'ih', 'il'];
  const cn = (v, a, b, z) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : z; }, txt = (v, z) => typeof v === 'string' && v.trim() ? v.slice(0, 40) : z;
  function cleanBin(q) {
    if (!q || !KINDS.includes(q.kind)) return null;
    const base = q.kind === 'caja' ? C0 : q.kind === 'pilas' ? Q0 : W0, b = { ...copy(base), kind: q.kind, id: uid(), n: txt(q.n, 'Pieza'), x: 0, y: 0, w: 1, d: 1 };
    for (const k in NUM) if (q[k] != null) { let v = cn(q[k], ...NUM[k], b[k]); if (INT.includes(k)) v = Math.round(v); if (v != null) b[k] = v; }
    if (q.kind === 'pilas') { b.ds = (Array.isArray(q.ds) ? q.ds : []).slice(0, 40).map(v => cn(v, 10, 40, 25)); if (!b.ds.length) b.ds = [25]; b.lip = b.lid = 0; }
    b.c = enStock(q.c, C.colorCaja);
    const i = q.ic;
    if (C.iconos && i && Number.isInteger(i.w) && Number.isInteger(i.h) && i.w > 0 && i.h > 0 && i.w <= 96 && i.h <= 96 && typeof i.g === 'string' && i.g.length === i.w * i.h && /^[.0-9a-f]+$/.test(i.g)) { b.ic = { w: i.w, h: i.h, g: i.g }; b.is = b.is || 36; b.it = b.it || 8; } else IK.forEach(k => delete b[k]);
    return b;
  }
  function clean(j) {
    const S = (Array.isArray(j && j.S) ? j.S : []).slice(0, 40).map((q, i) => {
      q = q || {};
      const d = { id: uid(), n: txt(q.n, 'Cajón'), W: cn(q.W, 43, 1200, 296), D: cn(q.D, 43, 1200, 522), H: cn(q.H, 20, 400, 86), bed: C.cama, gap: cn(q.gap, 0, 10, 2), link: q.link === 0 ? 0 : 1, rej: q.rej === 0 ? 0 : 1, ped: q.ped ? 1 : 0, cr: enStock(q.cr, C.colorRejilla), ord: Date.now() + i, bins: [] };
      (Array.isArray(q.bins) ? q.bins : []).slice(0, 600).map(cleanBin).forEach(b => { if (b && free(d, b.x, b.y, b.w, b.d, b.l)) d.bins.push(b); });
      return d;
    });
    return S.length ? { S, T: (Array.isArray(j.T) ? j.T : []).slice(0, 200).map(cleanBin).filter(Boolean), prueba: j.prueba ? 1 : 0 } : null;
  }

  const api = { G, W0, C0, Q0, IK, copy, uid, fmt, euros, horas, slug, color, colorRejilla, nombreColor, enStock, nx, ny, free, under, topOf, warns, mar, plates, parts, prueba, gramos, medir, presupuesto, archivos, clean };
  if (node) module.exports = api; else root.Piezas = api;
})(typeof window !== 'undefined' ? window : globalThis);

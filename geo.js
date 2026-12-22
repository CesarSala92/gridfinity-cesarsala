// Motor de piezas Gridfinity. Medidas en mm. Cada pieza es una lista plana de triángulos.
(function (root) {
  const earcut = root.earcut || require('./earcut.js');
  const G = 42, TOL = 0.5, FOOT = 4.75, PLATE = 4.4, FLOOR = 5.95, WALL = 1.2;

  // Rectángulo redondeado en sentido antihorario, siempre con el mismo número de puntos
  function rr(x0, y0, x1, y1, r, n = 7) {
    r = Math.max(0.05, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
    const p = [];
    [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]].forEach(([cx, cy, a]) => {
      for (let i = 0; i <= n; i++) { const t = (a + 90 * i / n) * Math.PI / 180; p.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
    });
    return p;
  }
  function circle(cx, cy, r, n = 48) {
    return Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * (i + 0.37) / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  }
  function tri(o, a, b, c) { o.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
  // levels: [[puntos, z], ...] de abajo arriba
  function loft(o, levels, inside) {
    for (let k = 0; k < levels.length - 1; k++) {
      const [P, z] = levels[k], [Q, w] = levels[k + 1], n = P.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = [...P[i], z], b = [...P[j], z], c = [...Q[j], w], d = [...Q[i], w];
        if (inside) { tri(o, a, c, b); tri(o, a, d, c); } else { tri(o, a, b, c); tri(o, a, c, d); }
      }
    }
  }
  function cap(o, contour, holes, z, up) {
    const pts = contour.slice(), idx = [];
    holes.forEach(h => { idx.push(pts.length); h.forEach(p => pts.push(p)); });
    const t = earcut(pts.flat(), idx.length ? idx : null);
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]];
      const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const A = [...a, z], B = [...b, z], C = [...c, z];
      (s > 0) === up ? tri(o, A, B, C) : tri(o, A, C, B);
    }
  }

  // --- Iconos. b.ic = {w,h,g}: un carácter por píxel, '.' transparente o luminosidad 0-f ---
  const memo = new Map();
  // Contornos del dibujo en píxeles (y hacia arriba), centrados en 0. Tinta a la izquierda del recorrido.
  function icon(b) {
    if (!b.ic || !b.ic.g) return null;
    const { w, h, g } = b.ic, key = [w, h, b.it, b.im, b.iv, g].join();
    if (memo.has(key)) return memo.get(key);
    let on = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
      const c = g[(h - 1 - y) * w + x]; return (c !== '.' && (b.im ? true : parseInt(c, 16) < b.it)) !== !!b.iv; }));
    const at = (x, y) => !!(on[y] && on[y][x]);
    if (Math.max(w, h) > 64) on = on.map((l, y) => l.map((v, x) => { let n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) n += at(x + i, y + j); return n > 4; }));
    const E = new Map(), add = (x, y, dx, dy) => { const k = x + ',' + y; E.has(k) || E.set(k, []); E.get(k).push({ x, y, dx, dy }); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) {
      if (!at(x, y - 1)) add(x, y, 1, 0); if (!at(x + 1, y)) add(x + 1, y, 0, 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, -1, 0); if (!at(x - 1, y)) add(x, y + 1, 0, -1);
    }
    const dbl = new Set([...E].filter(e => e[1].length > 1).map(e => e[0])), loops = [];
    for (const list of E.values()) while (list.length) {
      const st = list[0]; let e = st; const p = [];
      do {
        const k0 = E.get(e.x + ',' + e.y); k0.splice(k0.indexOf(e), 1);
        const k = (e.x + e.dx) + ',' + (e.y + e.dy), c = E.get(k) || [];
        const n = c.find(q => q.dx === -e.dy && q.dy === e.dx) || c[0] || st;
        if (n.dx !== e.dx || n.dy !== e.dy) { // en los cruces en diagonal se separan las esquinas
          const f = dbl.has(k) ? 0.08 : 0; p.push([e.x + e.dx + f * (n.dx - e.dx), e.y + e.dy + f * (n.dy - e.dy)]);
        }
        e = n;
      } while (e !== st);
      loops.push(p);
    }
    let out = null;
    if (loops.length) {
      const xs = loops.flat().map(p => p[0]), ys = loops.flat().map(p => p[1]), X = xs.reduce((a, v) => Math.min(a, v), 1e9), X2 = xs.reduce((a, v) => Math.max(a, v), 0), Y = ys.reduce((a, v) => Math.min(a, v), 1e9), Y2 = ys.reduce((a, v) => Math.max(a, v), 0);
      const area = p => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2;
      const L = loops.map(p => ({ a: area(p), p: p.map(q => [q[0] - (X + X2) / 2, q[1] - (Y + Y2) / 2]) }));
      const inside = (q, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > q[1] !== P[j][1] > q[1] && q[0] < (P[j][0] - P[i][0]) * (q[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
      // cada contorno cuelga del más pequeño de signo contrario que lo contiene
      L.forEach(l => { const m = [(l.p[0][0] + l.p[1][0]) / 2, (l.p[0][1] + l.p[1][1]) / 2], d = [l.p[1][0] - l.p[0][0], l.p[1][1] - l.p[0][1]], n = Math.hypot(...d), q = [m[0] + d[1] / n * 0.01, m[1] - d[0] / n * 0.01], q2 = [m[0] - d[1] / n * 0.01, m[1] + d[0] / n * 0.01];
        l.up = L.filter(o => o.a > 0 !== l.a > 0 && Math.abs(o.a) > Math.abs(l.a) && inside(l.a > 0 ? q : q2, o.p)).sort((a, b) => Math.abs(a.a) - Math.abs(b.a))[0]; });
      out = { w: X2 - X, h: Y2 - Y, L };
    }
    if (memo.size > 60) memo.clear(); memo.set(key, out); return out;
  }
  // tapa plana tolerante a puntos alineados: triangula con una perturbación mínima y emite las coordenadas reales
  function capJ(o, contour, holes, z, down) {
    const pts = contour.slice(), idx = []; holes.forEach(h => { idx.push(pts.length); h.forEach(p => pts.push(p)); });
    const J = pts.map((p, i) => { const f = k => { const v = Math.sin(i * 12.9898 + k) * 43758.5453; return (v - Math.floor(v) - 0.5) * 4e-4; }; return [p[0] + f(1), p[1] + f(7)]; });
    const t = earcut(J.flat(), idx.length ? idx : null);
    for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], s = (J[b][0] - J[a][0]) * (J[c][1] - J[a][1]) - (J[b][1] - J[a][1]) * (J[c][0] - J[a][0]); tri(o, [...pts[a], z], ...((s > 0) !== !!down ? [[...pts[b], z], [...pts[c], z]] : [[...pts[c], z], [...pts[b], z]])); }
  }
  // Suelo con dibujo: dz negativo graba, positivo da relieve
  function floorIcon(o, contour, z, ic, cx, cy, k, dz) {
    const at = l => l.at, M = ic.L.map(l => ({ l, at: l.p.map(p => [cx + p[0] * k, cy + p[1] * k]) }));
    const kids = l => M.filter(m => m.l.up === l).map(at);
    capJ(o, contour, M.filter(m => m.l.a > 0 && !m.l.up).map(at), z);
    M.forEach(m => { capJ(o, m.at, kids(m.l), m.l.a > 0 ? z + dz : z); dz < 0 ? loft(o, [[m.at, z + dz], [m.at, z]], true) : loft(o, [[m.at, z], [m.at, z + dz]]); });
  }
  const IDEPTH = 0.6;
  const scoopR = (b, y0, y1) => b.scoop ? Math.max(0, Math.min(height(b) - FLOOR - (b.lip ? 2 : 0.5), 14, (y1 - y0) * 0.45)) : 0;
  // Dónde va el icono en cada hueco: [índice, centro x, centro y, mm por píxel]
  function iconSpots(b) {
    const ic = b.kind === 'caja' && icon(b); if (!ic) return [];
    const n = Math.min(b.ih || 1, b.nx * b.ny) - 1, one = (n % b.nx) * b.ny + b.ny - 1 - Math.floor(n / b.nx), r = [];
    cells(b).forEach(([x0, y0, x1, y1], i) => {
      if (!b.ia && i !== one) return;
      const R = scoopR(b, y0, y1), f = R > 1 ? y0 + R : y0, W = x1 - x0 - 2, D = y1 - f - 2, k = Math.min(b.is / Math.max(ic.w, ic.h), W / ic.w, D / ic.h);
      if (k * Math.max(ic.w, ic.h) >= 4) r.push([i, (x0 + x1) / 2, (f + y1) / 2, k]);
    });
    return r;
  }
  // En la tapa ocupa la celda central
  function lidSpot(b) {
    const ic = b.lid && b.il && icon(b); if (!ic) return null;
    const i = Math.floor((b.w - 1) / 2), j = Math.floor((b.d - 1) / 2);
    return { i, j, x: (i + 0.5) * G - 0.25, y: (j + 0.5) * G - 0.25, k: Math.min(b.is, 33) / Math.max(ic.w, ic.h) };
  }

  // Rejilla de nx por ny celdas
  // Enganche en cola de milano: medio ancho en la boca, medio ancho en la punta, largo, alto
  const TAB = [0.9, 1.7, 2.6, 2.4], SLOT = [1.05, 1.9, 2.8, 2.6];
  // mg: relleno macizo [izquierda, derecha, frente, fondo]
  // lk: enganches en esos mismos lados; 1 saliente, -1 hueco, 0 nada. Van en los cruces entre celdas.
  function plate(nx, ny, mg = [0, 0, 0, 0], lk = [0, 0, 0, 0]) {
    const o = [], X = nx * G, Y = ny * G, out = rr(-mg[0], -mg[2], X + mg[1], Y + mg[3], 0.8), top = [], bot = [];
    const lv = [[2.85, 0], [2.15, 0.7], [2.15, 2.5], [0.25, PLATE]];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const L = lv.map(([s, z]) => [rr(i * G + s, j * G + s, (i + 1) * G - s, (j + 1) * G - s, 4 - s), z]);
      loft(o, L, true); bot.push(L[0][0]); top.push(L[3][0]);
    }
    // cada lado en sentido antihorario: origen, dirección, número de celdas y normal hacia fuera
    const n = out.length / 4, side = [[lk[1], X, 0, 0, 1, ny, 1, 0], [lk[3], X, Y, -1, 0, nx, 0, 1], [lk[0], 0, Y, 0, -1, ny, -1, 0], [lk[2], 0, 0, 1, 0, nx, 0, -1]];
    const plain = [], cut = [], roofs = [];
    side.forEach(([k, x, y, dx, dy, c, u, v], q) => {
      const arc = out.slice(q * n, q * n + n); plain.push(...arc); cut.push(...arc);
      if (k) for (let m = 1; m < c; m++) {
        const at = (t, d) => [x + dx * (m * G + t) + u * d, y + dy * (m * G + t) + v * d];
        if (k < 0) {
          const [a, b, d] = SLOT, p = [at(-a, 0), at(-b, -d), at(b, -d), at(a, 0)];
          cut.push(...p); plain.push(p[0], p[3]); roofs.push([p[0], p[3], p[2], p[1]]);
        } else {
          const [a, b, d, h] = TAB, p = [at(-a, -1), at(-a, 0), at(-b, d), at(b, d), at(a, 0), at(a, -1)];
          loft(o, [[p, 0], [p, h]]); cap(o, p, [], 0, false); cap(o, p, [], h, true);
        }
      }
    });
    if (roofs.length) {
      const zs = SLOT[3]; loft(o, [[cut, 0], [cut, zs]]); loft(o, [[plain, zs], [plain, PLATE]]);
      roofs.forEach(p => cap(o, p, [], zs, false));
    } else loft(o, [[plain, 0], [plain, PLATE]]);
    capJ(o, cut, bot, 0, true); capJ(o, plain, top, PLATE);
    return o;
  }
  function strip(w, d) {
    const o = [], p = rr(0, 0, w, d, 1);
    loft(o, [[p, 0], [p, PLATE]]); cap(o, p, [], 0, false); cap(o, p, [], PLATE, true);
    return o;
  }

  const holeD = b => b.dia + (b.kind === 'botes' ? 1 : 0.8);
  // Mejor reparto de huecos redondos: cuadrícula o tresbolillo
  function wells(b) {
    const m = b.lip ? 3.3 : WALL, W = b.w * G - TOL - 2 * m, D = b.d * G - TOL - 2 * m, d = holeD(b), p = d + b.gap;
    if (d > W || d > D) return [];
    const n = L => Math.floor((L - d) / p + 1e-6) + 1;
    let best = [];
    const put = (pts) => {
      if (pts.length <= best.length) return;
      const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
      const ox = (b.w * G - TOL - Math.min(...xs) - Math.max(...xs)) / 2, oy = (b.d * G - TOL - Math.min(...ys) - Math.max(...ys)) / 2;
      best = pts.map(q => [q[0] + ox, q[1] + oy]);
    };
    const grid = [];
    const spread = (L, c) => c > 1 ? Math.min((L - d) / (c - 1), p + (L - d - (c - 1) * p) / c) : 0;
    const cx = n(W), cy = n(D), sx = spread(W, cx), sy = spread(D, cy);
    for (let i = 0; i < cx; i++) for (let j = 0; j < cy; j++) grid.push([i * sx, j * sy]);
    put(grid);
    [[W, D, 0], [D, W, 1]].forEach(([A, B, sw]) => {
      const h = p * Math.sqrt(3) / 2, rows = Math.floor((B - d) / h + 1e-6) + 1, a = n(A), odd = (a - 1) * p + p / 2 + d <= A + 1e-6 ? a : a - 1, q = [];
      for (let r = 0; r < rows; r++) for (let i = 0; i < (r % 2 ? odd : a); i++) { const u = i * p + (r % 2 ? p / 2 : 0), v = r * h; q.push(sw ? [v, u] : [u, v]); }
      put(q);
    });
    return best;
  }
  const isWell = b => b.kind === 'minis' || b.kind === 'botes';
  // Pilas de peanas: una columna por celda; ds son los diámetros a lo largo del lado mayor
  function piles(b) {
    if (b.kind !== 'pilas') return [];
    const r = [];
    for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) { const k = b.d > b.w ? b.d - 1 - j : i; r.push({ i, j, x: i * G + 20.75, y: j * G + 20.75, d: (b.ds[k] || b.ds[b.ds.length - 1]) + 0.8 }); }
    return r;
  }
  const perPile = b => Math.max(0, Math.floor((height(b) - FLOOR) / b.gr + 1e-6));
  function posts(o, b, H) {
    piles(b).forEach(({ i, j, x, y, d }) => {
      const R = d / 2, a = Math.min(7, R * 0.55), t0 = Math.asin(a / R), t1 = Math.PI / 2 - t0;
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy]) => {
        const ex = sx > 0 ? i === b.w - 1 : i === 0, ey = sy > 0 ? j === b.d - 1 : j === 0, hx = ex ? 20.73 : 21.3, hy = ey ? 20.73 : 21.3, c = ex && ey ? 3.75 : 0.3 - (sx < 0 ? 0.1 : 0) - (sy < 0 ? 0.05 : 0), p = [[hx, a]];
        for (let k = 0; k <= 7; k++) { const t = k / 7 * Math.PI / 2; p.push([hx - c + c * Math.cos(t), hy - c + c * Math.sin(t)]); }
        p.push([a, hy]);
        for (let k = 0; k <= 10; k++) { const t = t1 + (t0 - t1) * k / 10; p.push([R * Math.cos(t), R * Math.sin(t)]); }
        let q = p.map(([u, v]) => [x + sx * u, y + sy * v]); if (sx * sy < 0) q = q.reverse();
        loft(o, [[q, FLOOR - 0.5], [q, H]]); cap(o, q, [], FLOOR - 0.5, false); cap(o, q, [], H, true);
      });
    });
  }
  function floorZ(b) { return isWell(b) && b.mag ? 5.55 + b.magH + 0.2 : FLOOR; }
  function height(b) { // alto del cuerpo, sin labio de apilado
    if (!isWell(b)) return b.u * 7;
    const h = floorZ(b) + b.depth;
    return b.lip ? Math.ceil(h / 7 - 1e-6) * 7 : h;
  }
  const total = b => height(b) + (b.lid ? 7 : 0) + (b.lip ? 4.05 : 0);
  const wall = b => b.wall || WALL;
  // Huecos rectangulares de una caja: [x0,y0,x1,y1, borde exterior izq/abajo/der/arriba]
  function cells(b) {
    const W = b.w * G - TOL, D = b.d * G - TOL, t = wall(b), cw = (W - t * (b.nx + 1)) / b.nx, cd = (D - t * (b.ny + 1)) / b.ny, r = [];
    for (let i = 0; i < b.nx; i++) for (let j = 0; j < b.ny; j++) {
      const x = t + i * (cw + t), y = t + j * (cd + t);
      r.push([x, y, x + cw, y + cd, i === 0, j === 0, i === b.nx - 1, j === b.ny - 1]);
    }
    return r;
  }

  function feet(o, b) {
    // pies: un sólido por celda que entra 0,5 mm en el cuerpo
    for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) {
      const at = s => rr(i * G + s, j * G + s, i * G + 41.5 - s, j * G + 41.5 - s, 3.75 - s);
      const L = [[at(2.95), 0], [at(2.15), 0.8], [at(2.15), 2.6], [at(0.03), FOOT], [at(0.03), FOOT + 0.5]];
      loft(o, L); cap(o, L[0][0], [], 0, false); cap(o, L[4][0], [], FOOT + 0.5, true);
    }
  }
  function bin(b) {
    const o = [], W = b.w * G - TOL, D = b.d * G - TOL, H = height(b), fz = floorZ(b), out = rr(0, 0, W, D, 3.75), holes = [];
    feet(o, b);
    cap(o, out, [], FOOT, false);
    if (b.kind === 'pilas') { loft(o, [[out, FOOT], [out, FLOOR]]); cap(o, out, [], FLOOR, true); posts(o, b, H); return o; }
    if (isWell(b)) {
      const r = holeD(b) / 2;
      wells(b).forEach(([x, y]) => {
        const c = circle(x, y, r), t = circle(x, y, r + 0.5); // chaflán de entrada
        const z0 = H - b.depth;
        loft(o, [[c, z0], [c, H - 0.5], [t, H]], true); holes.push(t);
        if (b.mag && b.magD + 1 < 2 * r) {
          const m = circle(x, y, b.magD / 2 + 0.1, 24), zm = z0 - b.magH - 0.2;
          loft(o, [[m, zm], [m, z0]], true); cap(o, m, [], zm, true); cap(o, c, [m], z0, true);
        } else cap(o, c, [], z0, true);
      });
    } else {
      const spots = iconSpots(b);
      cells(b).forEach(([x0, y0, x1, y1, l, f, rt, bk], ci) => {
        const h = H - fz, R = scoopR(b, y0, y1), L = [];
        const at = (s, fr) => rr(x0 + (l ? s : 0), y0 + (f ? Math.max(s, fr) : fr), x1 - (rt ? s : 0), y1 - (bk ? s : 0), 2.55 - s);
        if (R > 1) for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; L.push([at(0, R * (1 - Math.sin(a))), fz + R * (1 - Math.cos(a))]); }
        else L.push([at(0, 0), fz]);
        if (b.lip) L.push([at(0, 0), H - 1.5], [at(1.5, 0), H]); else L.push([at(0, 0), H]);
        loft(o, L, true); holes.push(L[L.length - 1][0]);
        const sp = spots.find(q => q[0] === ci);
        if (sp) floorIcon(o, L[0][0], fz, icon(b), sp[1], sp[2], sp[3], b.ir ? IDEPTH : -IDEPTH); else cap(o, L[0][0], [], fz, true);
        // pestaña para etiqueta, a 45 grados para imprimir sin soportes
        const T = Math.min(12, (y1 - y0) * 0.4, h - 3);
        if (b.label && T > 4) {
          const zt = b.lip ? H - 1.6 : H - 0.01, q = t => rr(x0 - 0.08, y1 - t, x1 + 0.08, y1 + 0.08, 0.01, 1);
          const A = [[q(0.1), zt - 1 - T + 0.1], [q(T), zt - 1], [q(T), zt]];
          loft(o, A); cap(o, A[0][0], [], A[0][1], false); cap(o, A[2][0], [], zt, true);
        }
      });
    }
    if (b.lip) {
      const at = s => rr(s, s, W - s, D - s, 3.75 - s), I = [[at(2.6), H], [at(1.9), H + 0.7], [at(1.9), H + 2.5], [at(0.35), H + 4.05]];
      loft(o, [[out, FOOT], [out, H + 4.05]]); loft(o, I, true);
      cap(o, out, [I[3][0]], H + 4.05, true); cap(o, I[0][0], holes, H, true);
    } else { loft(o, [[out, FOOT], [out, H]]); cap(o, out, holes, H, true); }
    return o;
  }

  // Tapa que encaja en el borde de una caja y deja encima una rejilla completa
  function lid(b) {
    const o = [], W = b.w * G - TOL, D = b.d * G - TOL, out = rr(0, 0, W, D, 3.75), top = [];
    const sp = lidSpot(b);
    feet(o, b); cap(o, out, [], FOOT, false); loft(o, [[out, FOOT], [out, 11.05]]);
    for (let i = 0; i < b.w; i++) for (let j = 0; j < b.d; j++) {
      const at = s => rr(i * G - 0.25 + s, j * G - 0.25 + s, (i + 1) * G - 0.25 - s, (j + 1) * G - 0.25 - s, 4 - s);
      const L = [[at(2.85), 7], [at(2.15), 7.7], [at(2.15), 9.5], [at(0.6), 11.05]];
      loft(o, L, true); if (sp && sp.i === i && sp.j === j) floorIcon(o, L[0][0], 7, icon(b), sp.x, sp.y, sp.k, -IDEPTH); else cap(o, L[0][0], [], 7, true);
      top.push(L[3][0]);
    }
    cap(o, out, top, 11.05, true);
    return o;
  }

  function stl(t) {
    const n = t.length / 9, buf = new ArrayBuffer(84 + n * 50), v = new DataView(buf);
    v.setUint32(80, n, true);
    for (let i = 0, p = 84; i < n; i++, p += 50) {
      const q = t.slice(i * 9, i * 9 + 9), a = [q[3] - q[0], q[4] - q[1], q[5] - q[2]], b = [q[6] - q[0], q[7] - q[1], q[8] - q[2]];
      const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1;
      c.forEach((x, k) => v.setFloat32(p + 4 * k, x / l, true)); q.forEach((x, k) => v.setFloat32(p + 12 + 4 * k, x, true));
    }
    return new Uint8Array(buf);
  }
  // ZIP sin compresión
  function zip(files) {
    const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    files.forEach(([name, data]) => {
      const nm = enc.encode(name); let c = ~0; for (const x of data) c = T[(c ^ x) & 255] ^ (c >>> 8); c = ~c >>> 0;
      const head = (sig, extra) => {
        const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); h.setUint32(0, sig, true); const s = extra ? 2 : 0;
        if (extra) h.setUint16(4, 20, true);
        h.setUint16(4 + s, 20, true); h.setUint16(6 + s, 0x800, true); h.setUint16(12 + s, 0x5d96, true);
        h.setUint32(14 + s, c, true); h.setUint32(18 + s, data.length, true); h.setUint32(22 + s, data.length, true); h.setUint16(26 + s, nm.length, true);
        if (extra) h.setUint32(42, off, true);
        return new Uint8Array(h.buffer);
      };
      parts.push(head(0x04034b50), nm, data); dir.push(head(0x02014b50, 1), nm); off += 30 + nm.length + data.length;
    });
    const size = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }
  const api = { G, PLATE, TAB, rr, plate, strip, bin, lid, wall, piles, perPile, icon, iconSpots, lidSpot, wells, cells, holeD, floorZ, height, total, isWell, stl, zip };
  if (typeof module !== 'undefined') module.exports = api; else root.Geo = api;
})(typeof window !== 'undefined' ? window : globalThis);

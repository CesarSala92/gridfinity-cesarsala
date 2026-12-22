// Los cinco cajones de ejemplo con los que se abre la web, todos llenos.
(function (root) {
  const P = {
    C0: { kind: 'caja', u: 6, nx: 1, ny: 1, label: 0, scoop: 0, lip: 1, lid: 0, wall: 1.2, obj: 0, l: 0 },
    W0: { dia: 25, gap: 4, depth: 3, obj: 45, mag: 0, magD: 5, magH: 2, lip: 0, l: 0 },
    Q0: { kind: 'pilas', w: 1, d: 1, u: 6, ds: [25], gr: 3.5, lip: 0, lid: 0, obj: 0, l: 0 } };
  const N = '#ff7a1a', V = '#3fa34d', M = '#8a5a3b', B = '#f4f4f2', K = '#2b2f33';
  // nombre, columna, fila (desde el fondo), ancho, largo, color y lo que cambie respecto a una caja lisa
  const caja = (n, x, y, w, d, c, o) => ({ ...P.C0, n, x, y, w, d, c, ...o });
  const hueco = (kind, n, x, y, w, d, c, o) => ({ ...P.W0, kind, n, x, y, w, d, c, ...o });
  const bajo = { W: 296, D: 522, H: 86 }, alto = { W: 296, D: 522, H: 132 }, mini = { u: 4, scoop: 1 };
  const EJEMPLOS = [
    { n: 'Escritorio', ...bajo, bins: [
      caja('Bolígrafos', 0, 0, 4, 2, N, { ny: 2 }), caja('Clips y chinchetas', 4, 0, 3, 3, B, { nx: 3, ny: 3, ...mini }),
      caja('Tijeras y regla', 0, 2, 4, 1, K), caja('Cables', 4, 3, 3, 3, K),
      caja('Libretas', 0, 3, 4, 6, B, { u: 4 }), caja('Cinta y grapas', 4, 6, 3, 2, N, { nx: 2 }),
      caja('Notas adhesivas', 4, 8, 3, 2, B, { u: 4 }), caja('Cosas sueltas', 0, 9, 4, 3, K, { nx: 2 }), caja('Pilas y llaves', 4, 10, 3, 2, N, { nx: 3 })] },
    { n: 'Papelería', ...bajo, bins: [
      caja('Rotuladores', 0, 0, 2, 4, V, { nx: 2 }), caja('Lápices', 2, 0, 2, 4, B, { nx: 2 }), caja('Subrayadores', 4, 0, 3, 4, M, { nx: 3 }),
      caja('Cintas decoradas', 0, 4, 3, 3, B, { nx: 2, ny: 2 }), caja('Sellos', 3, 4, 2, 3, V, { ny: 3, ...mini }), caja('Pegamento', 5, 4, 2, 3, M),
      caja('Tarjetas y sobres', 0, 7, 4, 5, M, { u: 4 }), caja('Pegatinas', 4, 7, 3, 2, B, { u: 4 }), caja('Clips', 4, 9, 3, 3, V, { nx: 3, ny: 3, ...mini })] },
    { n: 'Tecnología', ...bajo, bins: [
      caja('Cargadores', 0, 0, 4, 3, K, { nx: 2 }), caja('Cables cortos', 4, 0, 3, 3, N, { nx: 3 }),
      caja('Cables largos', 0, 3, 3, 4, B), caja('Ratón', 3, 3, 2, 4, N), caja('Auriculares', 5, 3, 2, 4, K),
      caja('Adaptadores', 0, 7, 3, 3, N, { nx: 3, ny: 3, ...mini }), caja('Memorias USB', 3, 7, 4, 2, K, { nx: 4, u: 4 }), caja('Tarjetas SD', 3, 9, 4, 1, B, { nx: 4, ...mini }),
      caja('Batería externa', 0, 10, 4, 2, K, { nx: 2 }), caja('Limpieza', 4, 10, 3, 2, B)] },
    { n: 'Taller', ...bajo, bins: [
      caja('Destornilladores', 0, 0, 5, 2, V, { ny: 2 }), caja('Cinta métrica', 5, 0, 2, 2, B),
      caja('Alicates', 0, 2, 4, 3, K), caja('Tornillos', 4, 2, 3, 3, V, { nx: 3, ny: 3, ...mini }),
      caja('Tacos', 0, 5, 3, 3, B, { nx: 3, ny: 3, ...mini }), caja('Puntas y brocas', 3, 5, 4, 3, K, { nx: 4 }),
      caja('Llaves Allen', 0, 8, 2, 4, V, { nx: 2 }), caja('Bridas', 2, 8, 2, 4, B), caja('Pegamento', 4, 8, 3, 2, V, { nx: 2 }), caja('Ganchos e imanes', 4, 10, 3, 2, K, { nx: 3, ny: 2, ...mini })] },
    { n: 'Pinturas y minis', ...alto, bins: [
      hueco('minis', 'Minis 25', 0, 0, 4, 4, N), hueco('botes', 'Gotero 17 ml', 4, 0, 3, 4, M, { gap: 1.6, depth: 22, obj: 80 }),
      hueco('botes', 'Bote Citadel', 0, 4, 4, 4, B, { dia: 33, gap: 1.6, depth: 18 }), hueco('minis', 'Minis 32', 4, 4, 3, 4, N, { dia: 32 }),
      caja('Pinceles', 0, 8, 2, 4, M, { nx: 2 }), caja('Bits e imanes', 2, 8, 3, 2, B, { nx: 3, ny: 2, ...mini }), caja('Cúteres y limas', 2, 10, 3, 2, N),
      { ...P.Q0, n: 'Peanas 25 y 32', x: 5, y: 8, w: 2, d: 1, ds: [25, 32], c: B }, caja('Pegamentos', 5, 9, 2, 3, M)] }];
  if (typeof module !== 'undefined') module.exports = EJEMPLOS; else root.EJEMPLOS = EJEMPLOS;
})(typeof window !== 'undefined' ? window : globalThis);

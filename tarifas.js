// Ajustes de la tienda. Este es el único archivo que hay que tocar para cambiar precios, colores o plazos.
(function (root) {
  const TIENDA = {
    version: 'provisional-2',   // cámbiala cada vez que cambies un precio: se guarda con cada pedido
    provisional: true,          // true muestra el aviso «precios de prueba» en la web
    abierta: true,              // false deja diseñar, pero no enviar pedidos
    fabricante: '',             // nombre, dirección postal y contacto: obligatorio enseñarlo antes de abrir
    plazo: '',                  // por ejemplo '2 a 3 semanas'; vacío no se muestra

    // Precios en euros, con el margen ya incluido
    preparacion: 4,             // fijo por pedido
    euroGramo: 0.045,
    euroHora: 0.5,
    minimo: 15,                 // importe mínimo del pedido, sin envío
    envios: [[1000, 5.28], [2000, 5.74]], // hasta tantos gramos, tantos euros; si pesa más, el envío queda por confirmar
    embalaje: 100,              // gramos que se suman para elegir el tramo de envío
    iva: 'IVA incluido',        // texto junto al total

    // Cálculo del peso y del tiempo. Se ajusta comparando con el laminador
    densidad: 1.24,             // g/cm³, PLA
    pared: 0.8,                 // mm de plástico macizo bajo cada superficie
    relleno: 0.15,
    // Por tipo de pieza: corrección del peso y gramos impresos por hora. Sale de laminar los ejemplos
    // en PrusaSlicer (0,2 mm, 2 perímetros, 15 %); hay que confirmarlo con el laminador de la Centauri Carbon
    calibrado: { rejilla: [0.87, 30], caja: [0.72, 40], tapa: [0.73, 40], minis: [0.71, 37], botes: [0.96, 28], pilas: [0.79, 31] },
    minutosPieza: 0,            // tiempo extra por pieza, para calentar y cambiar de capa

    cama: 256,                  // mm, Elegoo Centauri Carbon
    iconos: false,              // true deja que el cliente suba dibujos para grabar
    colores: [['Naranja', '#ff7a1a'], ['Verde', '#3fa34d'], ['Marrón', '#8a5a3b'], ['Blanco', '#f4f4f2'], ['Negro', '#2b2f33']],
    colorCaja: '#f4f4f2',
    colorRejilla: '#2b2f33'
  };
  if (typeof module !== 'undefined') module.exports = TIENDA; else root.TIENDA = TIENDA;
})(typeof window !== 'undefined' ? window : globalThis);

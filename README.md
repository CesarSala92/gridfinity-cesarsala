# Gridfinity César Sala

Tienda web para diseñar cajones Gridfinity, ver el precio al momento y enviar el pedido. César lo revisa, cobra por Bizum, imprime y envía.

> Primera versión, en desarrollo. No está publicada. La web actual sigue en la rama `main`.
> GitHub Pages no admite tiendas: no fusiones esta rama en `main` hasta tener la web en su nuevo alojamiento.

## Cambiar precios, colores o plazos

Todo está en `tarifas.js`. Cambia también `version`, que se guarda con cada pedido. Con `abierta: false` se pausan los pedidos.

Antes de abrir: poner `provisional: false`, rellenar `fabricante` y `plazo`, y ajustar el peso y el tiempo con datos del laminador.

## Archivos

- `index.html`: tienda
- `panel.html`: panel de César, en `/panel`
- `tarifas.js`: precios, colores y cama de la impresora
- `piezas.js`: reglas del diseño, lista de piezas, precio y ZIP por color
- `ejemplos.js`: los cinco cajones con los que se abre la tienda
- `geo.js`: geometría de las piezas y exportación a STL y ZIP
- `servidor/`: recepción de pedidos (Cloudflare Workers y D1)
- `pruebas/`: pruebas automáticas
- `earcut.js`, `three.min.js`: librerías de terceros (ver `LICENCIAS-DE-TERCEROS.txt`)

## Probarla en el ordenador

Hace falta Node 22 o posterior.

```
npm install
npm test
echo 'PANEL_CLAVE="una-clave-de-16-letras-o-mas"' > .dev.vars
npm run base
npm run dev
```

La tienda queda en `http://localhost:8787` y el panel en `http://localhost:8787/panel`.

## Publicarla en Cloudflare

1. `npx wrangler login`
2. `npx wrangler d1 create gridfinity-pedidos` y copia el identificador en `wrangler.toml`.
3. `npx wrangler d1 execute gridfinity-pedidos --remote --file servidor/esquema.sql`
4. `npx wrangler secret put PANEL_CLAVE`, con una clave larga que no uses en otro sitio.
5. Opcional, para recibir un aviso por Telegram: `npx wrangler secret put TELEGRAM_TOKEN` y `TELEGRAM_CHAT`.
6. `npx wrangler deploy`

Los pedidos contienen datos personales: no los copies al repositorio y borra desde el panel los que ya no necesites.

## Derechos

© César Sala. Todos los derechos reservados sobre el código propio. Las librerías de terceros conservan su licencia.

Proyecto personal, sin relación con IKEA. Gridfinity es un sistema creado por Zack Freedman.

Creado por César Sala · [LinkedIn](https://www.linkedin.com/in/cesarsala)

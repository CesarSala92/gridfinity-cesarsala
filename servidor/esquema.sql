CREATE TABLE IF NOT EXISTS pedidos (
  numero INTEGER PRIMARY KEY AUTOINCREMENT,
  clave TEXT NOT NULL UNIQUE,              -- la genera el navegador; evita pedidos duplicados al reintentar
  creado TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'nuevo',
  cliente TEXT NOT NULL,                   -- JSON
  diseno TEXT NOT NULL,                    -- JSON
  total REAL NOT NULL,                     -- estimación que vio el cliente
  tarifas TEXT NOT NULL,
  importe REAL,                            -- importe final confirmado por César
  seguimiento TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS pedidos_creado ON pedidos (creado);

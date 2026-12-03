-- Esquema local (SQLite). En producción, Odoo sigue siendo la fuente operativa: esta base guarda la
-- cesta del visitante, la copia de pedidos y solicitudes del sitio, la cola de avisos y la traza de
-- sincronización. Los importes van en centavos (enteros).
CREATE TABLE products (
  sku TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('mazos','premium')),
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  odoo_id INTEGER,
  data TEXT NOT NULL,             -- JSON con la ficha (semilla verificada o lo que devuelva Odoo)
  source TEXT NOT NULL DEFAULT 'seed',  -- seed | odoo
  sort_index INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE carts (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE cart_lines (
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  sku TEXT NOT NULL REFERENCES products(sku),
  qty INTEGER NOT NULL CHECK (qty > 0 AND qty <= 999),
  added_at TEXT NOT NULL,
  PRIMARY KEY (cart_id, sku)
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  cart_id TEXT,
  env TEXT NOT NULL CHECK (env IN ('test','live')),
  status TEXT NOT NULL CHECK (status IN ('pending_payment','payment_failed','paid','cancelled')),
  lang TEXT NOT NULL,
  customer TEXT NOT NULL,         -- JSON: nombre, correo, teléfono
  shipping TEXT NOT NULL,         -- JSON: dirección de entrega
  lines TEXT NOT NULL,            -- JSON: sku, nombre, cantidad, precio unitario (centavos) al confirmar
  units INTEGER NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  shipping_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_provider TEXT NOT NULL,
  payment_session TEXT,
  payment_attempts INTEGER NOT NULL DEFAULT 0,
  access_hash TEXT NOT NULL,      -- SHA-256 del enlace privado del pedido (el enlace no se guarda)
  odoo_order_id INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'not_required',  -- not_required | pending | synced | failed
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE payment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_ref TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  received_at TEXT NOT NULL,
  UNIQUE (provider, event_id)
);

CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('wholesale','product','contact')),
  lang TEXT NOT NULL,
  sku TEXT,
  payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('registered','notified')),
  created_at TEXT NOT NULL,
  notified_at TEXT
);

CREATE TABLE outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,          -- email | odoo_lead
  request_ref TEXT,
  order_ref TEXT,
  to_addr TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  provider_id TEXT
);
CREATE INDEX outbox_pending ON outbox(status, next_attempt_at);

CREATE TABLE sync_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  system TEXT NOT NULL,           -- odoo | mail | payment
  operation TEXT NOT NULL,
  ref TEXT,
  ok INTEGER NOT NULL,
  detail TEXT
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

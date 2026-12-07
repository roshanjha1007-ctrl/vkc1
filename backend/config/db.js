const { Pool } = require('pg');
const fs = require('fs');

function getPoolConfig() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set.');

  const url = new URL(process.env.DATABASE_URL);
  const sslMode = (url.searchParams.get('sslmode') || '').toLowerCase();
  const caFile = process.env.DATABASE_SSL_CA_FILE || url.searchParams.get('sslrootcert');
  // node-postgres gives SSL query parameters precedence over the `ssl` object.
  // Parse and remove these here so a supplied CA is actually used for validation.
  url.searchParams.delete('sslmode');
  url.searchParams.delete('sslrootcert');

  let ssl;
  if (sslMode && sslMode !== 'disable') {
    // `prefer` permits an encrypted connection without authenticating a
    // self-signed server certificate when no CA is supplied. Prefer a CA
    // whenever available; other TLS modes always verify the server.
    ssl = { rejectUnauthorized: !(sslMode === 'prefer' && !caFile) };
    if (caFile) {
      try {
        ssl.ca = fs.readFileSync(caFile, 'utf8');
      } catch (err) {
        throw new Error(`Unable to read PostgreSQL CA certificate file (${caFile}): ${err.message}`);
      }
    }
  }

  return {
    connectionString: url.toString(),
    ...(ssl ? { ssl } : {}),
    max: 10,
    connectionTimeoutMillis: 10000,
  };
}

const pool = new Pool(getPoolConfig());

const schema = `
  CREATE TABLE IF NOT EXISTS app_users (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_uq ON app_users ((data->>'email'));

  CREATE TABLE IF NOT EXISTS app_products (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_products_sku_uq ON app_products ((data->>'sku'));
  CREATE UNIQUE INDEX IF NOT EXISTS app_products_slug_uq ON app_products ((data->>'slug'));

  CREATE TABLE IF NOT EXISTS app_reviews (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_reviews_product_user_uq
    ON app_reviews ((data->>'product'), (data->>'user'));

  CREATE TABLE IF NOT EXISTS app_orders (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_orders_number_uq ON app_orders ((data->>'orderNumber'));
  CREATE UNIQUE INDEX IF NOT EXISTS app_orders_invoice_uq ON app_orders ((data->>'invoiceNumber'));

  CREATE TABLE IF NOT EXISTS app_store_settings (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_store_settings_key_uq
    ON app_store_settings ((data->>'singletonKey'));

  CREATE TABLE IF NOT EXISTS app_legal_pages (
    id varchar(24) PRIMARY KEY,
    data jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS app_legal_pages_slug_uq
    ON app_legal_pages ((data->>'slug'));

  CREATE TABLE IF NOT EXISTS app_checkout_requests (
    buyer_id varchar(24) NOT NULL,
    idempotency_key varchar(128) NOT NULL,
    request_hash char(64) NOT NULL,
    status varchar(20) NOT NULL,
    order_id varchar(24),
    response_data jsonb,
    created_at timestamptz NOT NULL DEFAULT NOW(),
    updated_at timestamptz NOT NULL DEFAULT NOW(),
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (buyer_id, idempotency_key)
  );
  CREATE INDEX IF NOT EXISTS app_checkout_requests_expiry_idx ON app_checkout_requests (expires_at);

  CREATE TABLE IF NOT EXISTS app_webhook_events (
    id varchar(128) PRIMARY KEY,
    event_type varchar(100) NOT NULL,
    payload jsonb NOT NULL,
    status varchar(20) NOT NULL DEFAULT 'PENDING',
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT NOW(),
    last_error text NOT NULL DEFAULT '',
    received_at timestamptz NOT NULL DEFAULT NOW(),
    processed_at timestamptz,
    claimed_at timestamptz
  );
  CREATE INDEX IF NOT EXISTS app_webhook_events_retry_idx ON app_webhook_events (status, next_attempt_at);

  CREATE TABLE IF NOT EXISTS app_media (
    id varchar(24) PRIMARY KEY,
    mime_type varchar(50) NOT NULL,
    data bytea NOT NULL,
    created_by varchar(150),
    created_at timestamptz NOT NULL DEFAULT NOW()
  );
`;

async function connectDB() {
  try {
    const client = await pool.connect();
    try {
      await client.query(schema);
      if (process.env.NODE_ENV !== 'production') {
        console.log('[PostgreSQL] Connected and schema verified.');
      }
    } finally {
      client.release();
    }
  } catch (err) {
    if (['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(err.code)) {
      console.error('[PostgreSQL] TLS certificate verification failed.');
    } else {
      console.error('[PostgreSQL] Connection failed:', err.code || 'DB_CONNECT_ERROR');
    }
    throw err;
  }
}

module.exports = { pool, connectDB, getPoolConfig };

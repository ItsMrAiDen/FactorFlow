import { Pool, type PoolClient } from '@neondatabase/serverless';

export function getDatabaseUrl(): string | null {
  const url = (
    process.env.DATABASE_URL ??
    process.env.POSTGRES_URL ??
    process.env.POSTGRES_PRISMA_URL ??
    ''
  ).trim();
  return url || null;
}

let poolInstance: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function getPool(): Pool {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error('Database connection string (DATABASE_URL / POSTGRES_URL) is not configured.');
  }
  if (!poolInstance) {
    poolInstance = new Pool({ connectionString: url });
  }
  return poolInstance;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ff_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ff_password_resets (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ff_companies (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        department TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_sample BOOLEAN NOT NULL DEFAULT FALSE,
        PRIMARY KEY (user_id, id)
      );

      CREATE INDEX IF NOT EXISTS idx_ff_companies_user ON ff_companies (user_id);

      CREATE TABLE IF NOT EXISTS ff_factors (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        department TEXT NOT NULL,
        company_id TEXT NOT NULL,
        serial_number INTEGER NOT NULL,
        factor_number TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL,
        items TEXT NOT NULL DEFAULT '',
        direction TEXT NOT NULL,
        total_amount DOUBLE PRECISION NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        has_receipt BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_size_bytes INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_sample BOOLEAN NOT NULL DEFAULT FALSE,
        PRIMARY KEY (user_id, id)
      );

      CREATE INDEX IF NOT EXISTS idx_ff_factors_user ON ff_factors (user_id);

      CREATE TABLE IF NOT EXISTS ff_payments (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        department TEXT NOT NULL,
        company_id TEXT NOT NULL,
        factor_id TEXT NOT NULL,
        serial_number INTEGER,
        date_paid TEXT NOT NULL,
        amount DOUBLE PRECISION NOT NULL,
        method TEXT NOT NULL,
        reference TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_sample BOOLEAN NOT NULL DEFAULT FALSE,
        PRIMARY KEY (user_id, id)
      );

      CREATE INDEX IF NOT EXISTS idx_ff_payments_user ON ff_payments (user_id);

      ALTER TABLE ff_payments ADD COLUMN IF NOT EXISTS serial_number INTEGER;

      CREATE TABLE IF NOT EXISTS ff_receipts (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        department TEXT NOT NULL,
        data_url TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      );

      CREATE TABLE IF NOT EXISTS ff_suggestions (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      );

      CREATE INDEX IF NOT EXISTS idx_ff_suggestions_user ON ff_suggestions (user_id);

      CREATE TABLE IF NOT EXISTS ff_deleted_items (
        user_id TEXT NOT NULL REFERENCES ff_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        payload JSONB NOT NULL,
        deleted_at TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      );

      CREATE INDEX IF NOT EXISTS idx_ff_deleted_items_user ON ff_deleted_items (user_id);
    `);
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });
  return schemaReadyPromise;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

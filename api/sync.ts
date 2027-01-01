import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { PoolClient } from '@neondatabase/serverless';
import { ensureSchema, getDatabaseUrl, getPool, withTransaction } from './_lib/db.js';
import { parseJsonBody, pickMsg, readSessionFromRequest } from './_lib/auth.js';

interface CompanyRow {
  id: string;
  department: string;
  name: string;
  role: string;
  phone: string;
  notes: string;
  created_at: string;
  updated_at: string;
  is_sample: boolean;
}

interface FactorRow {
  id: string;
  department: string;
  company_id: string;
  serial_number: number;
  factor_number: string;
  date: string;
  items: string;
  direction: string;
  total_amount: number;
  notes: string;
  has_receipt: boolean;
  receipt_size_bytes: number | null;
  created_at: string;
  updated_at: string;
  is_sample: boolean;
}

interface PaymentRow {
  id: string;
  department: string;
  company_id: string;
  factor_id: string;
  serial_number: number | null;
  date_paid: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  created_at: string;
  updated_at: string;
  is_sample: boolean;
}

interface ReceiptRow {
  id: string;
  department: string;
  data_url: string;
  size_bytes: number;
  width: number;
  height: number;
  updated_at: string;
}

export type SyncOperation =
  | { type: 'save_company'; company: Record<string, unknown> }
  | {
      type: 'delete_company_cascade';
      companyId: string;
      factorIds: string[];
      paymentIds: string[];
    }
  | {
      type: 'save_factor';
      factor: Record<string, unknown>;
      receipt?: Record<string, unknown> | null;
      removeReceipt?: boolean;
    }
  | { type: 'delete_factor_cascade'; factorId: string; paymentIds: string[] }
  | { type: 'save_payment'; payment: Record<string, unknown> }
  | { type: 'delete_payment'; paymentId: string }
  | {
      type: 'bulk_put';
      companies: Record<string, unknown>[];
      factors: Record<string, unknown>[];
      payments: Record<string, unknown>[];
      receipts?: Record<string, unknown>[];
    }
  | {
      type: 'replace_all';
      companies: Record<string, unknown>[];
      factors: Record<string, unknown>[];
      payments: Record<string, unknown>[];
      receipts?: Record<string, unknown>[];
    }
  | {
      type: 'delete_sample';
      companyIds: string[];
      factorIds: string[];
      paymentIds: string[];
    };

async function upsertCompany(client: PoolClient, uid: string, c: Record<string, unknown>) {
  await client.query(
    `INSERT INTO ff_companies (user_id, id, department, name, role, phone, notes, created_at, updated_at, is_sample)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (user_id, id) DO UPDATE SET
       department = EXCLUDED.department,
       name = EXCLUDED.name,
       role = EXCLUDED.role,
       phone = EXCLUDED.phone,
       notes = EXCLUDED.notes,
       updated_at = EXCLUDED.updated_at,
       is_sample = EXCLUDED.is_sample`,
    [
      uid,
      String(c.id),
      String(c.department),
      String(c.name ?? ''),
      String(c.role ?? 'Other'),
      String(c.phone ?? ''),
      String(c.notes ?? ''),
      String(c.createdAt ?? new Date().toISOString()),
      String(c.updatedAt ?? new Date().toISOString()),
      Boolean(c.isSample),
    ]
  );
}

async function upsertFactor(client: PoolClient, uid: string, f: Record<string, unknown>) {
  const receiptSize =
    typeof f.receiptSizeBytes === 'number' && Number.isFinite(f.receiptSizeBytes)
      ? Math.round(f.receiptSizeBytes)
      : null;
  await client.query(
    `INSERT INTO ff_factors (
       user_id, id, department, company_id, serial_number, factor_number, date, items,
       direction, total_amount, notes, has_receipt, receipt_size_bytes, created_at, updated_at, is_sample
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     ON CONFLICT (user_id, id) DO UPDATE SET
       department = EXCLUDED.department,
       company_id = EXCLUDED.company_id,
       serial_number = EXCLUDED.serial_number,
       factor_number = EXCLUDED.factor_number,
       date = EXCLUDED.date,
       items = EXCLUDED.items,
       direction = EXCLUDED.direction,
       total_amount = EXCLUDED.total_amount,
       notes = EXCLUDED.notes,
       has_receipt = EXCLUDED.has_receipt,
       receipt_size_bytes = EXCLUDED.receipt_size_bytes,
       updated_at = EXCLUDED.updated_at,
       is_sample = EXCLUDED.is_sample`,
    [
      uid,
      String(f.id),
      String(f.department),
      String(f.companyId),
      Math.max(1, Math.round(Number(f.serialNumber) || 1)),
      String(f.factorNumber ?? ''),
      String(f.date ?? ''),
      String(f.items ?? ''),
      String(f.direction ?? 'we_owe'),
      Number(f.totalAmount) || 0,
      String(f.notes ?? ''),
      Boolean(f.hasReceipt),
      receiptSize,
      String(f.createdAt ?? new Date().toISOString()),
      String(f.updatedAt ?? new Date().toISOString()),
      Boolean(f.isSample),
    ]
  );
}

async function upsertPayment(client: PoolClient, uid: string, p: Record<string, unknown>) {
  const serialNumber =
    typeof p.serialNumber === 'number' && Number.isInteger(p.serialNumber) && p.serialNumber > 0
      ? p.serialNumber
      : null;
  await client.query(
    `INSERT INTO ff_payments (
       user_id, id, department, company_id, factor_id, serial_number, date_paid, amount,
       method, reference, notes, created_at, updated_at, is_sample
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (user_id, id) DO UPDATE SET
       department = EXCLUDED.department,
       company_id = EXCLUDED.company_id,
       factor_id = EXCLUDED.factor_id,
       serial_number = EXCLUDED.serial_number,
       date_paid = EXCLUDED.date_paid,
       amount = EXCLUDED.amount,
       method = EXCLUDED.method,
       reference = EXCLUDED.reference,
       notes = EXCLUDED.notes,
       updated_at = EXCLUDED.updated_at,
       is_sample = EXCLUDED.is_sample`,
    [
      uid,
      String(p.id),
      String(p.department),
      String(p.companyId),
      String(p.factorId),
      serialNumber,
      String(p.datePaid ?? ''),
      Number(p.amount) || 0,
      String(p.method ?? 'Cash'),
      String(p.reference ?? ''),
      String(p.notes ?? ''),
      String(p.createdAt ?? new Date().toISOString()),
      String(p.updatedAt ?? new Date().toISOString()),
      Boolean(p.isSample),
    ]
  );
}

async function upsertReceipt(client: PoolClient, uid: string, r: Record<string, unknown>) {
  await client.query(
    `INSERT INTO ff_receipts (user_id, id, department, data_url, size_bytes, width, height, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (user_id, id) DO UPDATE SET
       department = EXCLUDED.department,
       data_url = EXCLUDED.data_url,
       size_bytes = EXCLUDED.size_bytes,
       width = EXCLUDED.width,
       height = EXCLUDED.height,
       updated_at = EXCLUDED.updated_at`,
    [
      uid,
      String(r.id),
      String(r.department),
      String(r.dataUrl),
      Math.round(Number(r.sizeBytes) || 0),
      Math.round(Number(r.width) || 0),
      Math.round(Number(r.height) || 0),
      String(r.updatedAt ?? new Date().toISOString()),
    ]
  );
}

async function applyOperation(client: PoolClient, uid: string, op: SyncOperation) {
  switch (op.type) {
    case 'save_company':
      await upsertCompany(client, uid, op.company);
      break;
    case 'delete_company_cascade':
      await client.query('DELETE FROM ff_companies WHERE user_id = $1 AND id = $2', [
        uid,
        op.companyId,
      ]);
      if (op.factorIds.length > 0) {
        await client.query('DELETE FROM ff_factors WHERE user_id = $1 AND id = ANY($2::text[])', [
          uid,
          op.factorIds,
        ]);
        await client.query('DELETE FROM ff_receipts WHERE user_id = $1 AND id = ANY($2::text[])', [
          uid,
          op.factorIds,
        ]);
      }
      if (op.paymentIds.length > 0) {
        await client.query('DELETE FROM ff_payments WHERE user_id = $1 AND id = ANY($2::text[])', [
          uid,
          op.paymentIds,
        ]);
      }
      break;
    case 'save_factor':
      await upsertFactor(client, uid, op.factor);
      if (op.receipt) {
        await upsertReceipt(client, uid, op.receipt);
      } else if (op.removeReceipt) {
        await client.query('DELETE FROM ff_receipts WHERE user_id = $1 AND id = $2', [
          uid,
          String(op.factor.id),
        ]);
      }
      break;
    case 'delete_factor_cascade':
      await client.query('DELETE FROM ff_factors WHERE user_id = $1 AND id = $2', [
        uid,
        op.factorId,
      ]);
      await client.query('DELETE FROM ff_receipts WHERE user_id = $1 AND id = $2', [
        uid,
        op.factorId,
      ]);
      if (op.paymentIds.length > 0) {
        await client.query('DELETE FROM ff_payments WHERE user_id = $1 AND id = ANY($2::text[])', [
          uid,
          op.paymentIds,
        ]);
      }
      break;
    case 'save_payment':
      await upsertPayment(client, uid, op.payment);
      break;
    case 'delete_payment':
      await client.query('DELETE FROM ff_payments WHERE user_id = $1 AND id = $2', [
        uid,
        op.paymentId,
      ]);
      break;
    case 'bulk_put':
      for (const c of op.companies) await upsertCompany(client, uid, c);
      for (const f of op.factors) await upsertFactor(client, uid, f);
      for (const p of op.payments) await upsertPayment(client, uid, p);
      if (op.receipts) {
        for (const r of op.receipts) await upsertReceipt(client, uid, r);
      }
      break;
    case 'replace_all':
      await client.query('DELETE FROM ff_payments WHERE user_id = $1', [uid]);
      await client.query('DELETE FROM ff_factors WHERE user_id = $1', [uid]);
      await client.query('DELETE FROM ff_companies WHERE user_id = $1', [uid]);
      if (op.receipts) {
        await client.query('DELETE FROM ff_receipts WHERE user_id = $1', [uid]);
      }
      for (const c of op.companies) await upsertCompany(client, uid, c);
      for (const f of op.factors) await upsertFactor(client, uid, f);
      for (const p of op.payments) await upsertPayment(client, uid, p);
      if (op.receipts) {
        for (const r of op.receipts) await upsertReceipt(client, uid, r);
      }
      break;
    case 'delete_sample':
      if (op.companyIds.length > 0) {
        await client.query(
          'DELETE FROM ff_companies WHERE user_id = $1 AND id = ANY($2::text[])',
          [uid, op.companyIds]
        );
      }
      if (op.factorIds.length > 0) {
        await client.query(
          'DELETE FROM ff_factors WHERE user_id = $1 AND id = ANY($2::text[])',
          [uid, op.factorIds]
        );
        await client.query(
          'DELETE FROM ff_receipts WHERE user_id = $1 AND id = ANY($2::text[])',
          [uid, op.factorIds]
        );
      }
      if (op.paymentIds.length > 0) {
        await client.query(
          'DELETE FROM ff_payments WHERE user_id = $1 AND id = ANY($2::text[])',
          [uid, op.paymentIds]
        );
      }
      break;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (!getDatabaseUrl()) {
    res.status(503).json({
      error: pickMsg(req, 'پایگاه داده ابری پیکربندی نشده است.', 'Cloud database is not configured.'),
    });
    return;
  }

  const session = readSessionFromRequest(req);
  if (!session) {
    res.status(401).json({
      error: pickMsg(req, 'ابتدا باید وارد حساب کاربری خود شوید.', 'Please sign in first.'),
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (req.method === 'GET') {
      const includeReceipts = req.query.receipts === 'all';
      const [cRes, fRes, pRes, rRes] = await Promise.all([
        pool.query<CompanyRow>(
          'SELECT id, department, name, role, phone, notes, created_at, updated_at, is_sample FROM ff_companies WHERE user_id = $1',
          [session.uid]
        ),
        pool.query<FactorRow>(
          'SELECT id, department, company_id, serial_number, factor_number, date, items, direction, total_amount, notes, has_receipt, receipt_size_bytes, created_at, updated_at, is_sample FROM ff_factors WHERE user_id = $1',
          [session.uid]
        ),
        pool.query<PaymentRow>(
          'SELECT id, department, company_id, factor_id, date_paid, amount, method, reference, notes, created_at, updated_at, is_sample FROM ff_payments WHERE user_id = $1',
          [session.uid]
        ),
        includeReceipts
          ? pool.query<ReceiptRow>(
              'SELECT id, department, data_url, size_bytes, width, height, updated_at FROM ff_receipts WHERE user_id = $1',
              [session.uid]
            )
          : Promise.resolve(null),
      ]);

      res.status(200).json({
        companies: cRes.rows.map((r) => ({
          id: r.id,
          department: r.department,
          name: r.name,
          role: r.role,
          phone: r.phone,
          notes: r.notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          ...(r.is_sample ? { isSample: true } : {}),
        })),
        factors: fRes.rows.map((r) => ({
          id: r.id,
          department: r.department,
          companyId: r.company_id,
          serialNumber: r.serial_number,
          factorNumber: r.factor_number,
          date: r.date,
          items: r.items,
          direction: r.direction,
          totalAmount: Number(r.total_amount),
          notes: r.notes,
          hasReceipt: r.has_receipt,
          ...(r.receipt_size_bytes !== null ? { receiptSizeBytes: r.receipt_size_bytes } : {}),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          ...(r.is_sample ? { isSample: true } : {}),
        })),
        payments: pRes.rows.map((r) => ({
          id: r.id,
          department: r.department,
          companyId: r.company_id,
          factorId: r.factor_id,
          ...(r.serial_number !== null ? { serialNumber: r.serial_number } : {}),
          datePaid: r.date_paid,
          amount: Number(r.amount),
          method: r.method,
          reference: r.reference,
          notes: r.notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          ...(r.is_sample ? { isSample: true } : {}),
        })),
        ...(rRes
          ? {
              receipts: rRes.rows.map((r) => ({
                id: r.id,
                department: r.department,
                dataUrl: r.data_url,
                sizeBytes: r.size_bytes,
                width: r.width,
                height: r.height,
                updatedAt: r.updated_at,
              })),
            }
          : {}),
      });
      return;
    }

    if (req.method === 'POST') {
      const body = parseJsonBody<{ ops?: SyncOperation[] }>(req);
      const ops = Array.isArray(body.ops) ? body.ops : [];
      if (ops.length === 0) {
        res.status(200).json({ ok: true, applied: 0 });
        return;
      }

      await withTransaction(async (client) => {
        for (const op of ops) {
          await applyOperation(client, session.uid, op);
        }
      });

      res.status(200).json({ ok: true, applied: ops.length });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({
      error: pickMsg(req, 'همگام‌سازی با سرور ناموفق بود.', 'Server synchronization failed.'),
    });
  }
}

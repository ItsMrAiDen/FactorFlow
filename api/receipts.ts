import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getDatabaseUrl, getPool } from './_lib/db.js';
import { pickMsg, readSessionFromRequest } from './_lib/auth.js';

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

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const factorId = typeof req.query.factorId === 'string' ? req.query.factorId.trim() : '';
  if (!factorId) {
    res.status(400).json({
      error: pickMsg(req, 'شناسه فاکتور مشخص نشده است.', 'Factor ID is missing.'),
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query<{
      id: string;
      department: string;
      data_url: string;
      size_bytes: number;
      width: number;
      height: number;
      updated_at: string;
    }>(
      'SELECT id, department, data_url, size_bytes, width, height, updated_at FROM ff_receipts WHERE user_id = $1 AND id = $2 LIMIT 1',
      [session.uid, factorId]
    );
    const row = result.rows[0];
    if (!row) {
      res.status(404).json({
        error: pickMsg(req, 'عکس رسید پیدا نشد.', 'Receipt photo not found.'),
      });
      return;
    }
    res.status(200).json({
      receipt: {
        id: row.id,
        department: row.department,
        dataUrl: row.data_url,
        sizeBytes: row.size_bytes,
        width: row.width,
        height: row.height,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    console.error('Receipt load error:', err);
    res.status(500).json({
      error: pickMsg(req, 'بارگذاری عکس رسید ناموفق بود.', 'Failed to load receipt photo.'),
    });
  }
}

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getDatabaseUrl, getPool } from './_lib/db.js';
import { parseJsonBody, pickMsg, readSessionFromRequest } from './_lib/auth.js';

type ExtrasAction =
  | { kind: 'save_suggestion'; item: Record<string, unknown> }
  | { kind: 'delete_suggestion'; id: string }
  | { kind: 'save_deleted'; entry: Record<string, unknown> }
  | { kind: 'remove_deleted'; id: string }
  | { kind: 'clear_deleted' };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (!getDatabaseUrl()) {
    res.status(503).json({
      error: pickMsg(req, 'پایگاه‌داده ابری پیکربندی نشده است.', 'Cloud database is not configured.'),
    });
    return;
  }

  const session = readSessionFromRequest(req);
  if (!session) {
    res.status(401).json({
      error: pickMsg(
        req,
        'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.',
        'Session expired. Please sign in again.'
      ),
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (req.method === 'GET') {
      const [sRes, dRes] = await Promise.all([
        pool.query<{
          id: string;
          text: string;
          status: string;
          created_at: string;
          updated_at: string;
        }>(
          'SELECT id, text, status, created_at, updated_at FROM ff_suggestions WHERE user_id = $1 ORDER BY created_at DESC',
          [session.uid]
        ),
        pool.query<{ payload: Record<string, unknown> }>(
          'SELECT payload FROM ff_deleted_items WHERE user_id = $1 ORDER BY deleted_at DESC',
          [session.uid]
        ),
      ]);

      res.status(200).json({
        suggestions: sRes.rows.map((r) => ({
          id: r.id,
          text: r.text,
          status: r.status === 'done' ? 'done' : 'open',
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
        deletedItems: dRes.rows.map((r) => r.payload),
      });
      return;
    }

    if (req.method === 'POST') {
      const body = parseJsonBody<ExtrasAction>(req);
      if (body.kind === 'save_suggestion' && body.item) {
        const item = body.item;
        await pool.query(
          `INSERT INTO ff_suggestions (user_id, id, text, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (user_id, id) DO UPDATE SET
             text = EXCLUDED.text,
             status = EXCLUDED.status,
             updated_at = EXCLUDED.updated_at`,
          [
            session.uid,
            String(item.id),
            String(item.text ?? '').slice(0, 4000),
            item.status === 'done' ? 'done' : 'open',
            String(item.createdAt ?? new Date().toISOString()),
            String(item.updatedAt ?? new Date().toISOString()),
          ]
        );
        res.status(200).json({ ok: true });
        return;
      }

      if (body.kind === 'delete_suggestion' && body.id) {
        await pool.query('DELETE FROM ff_suggestions WHERE user_id = $1 AND id = $2', [
          session.uid,
          String(body.id),
        ]);
        res.status(200).json({ ok: true });
        return;
      }

      if (body.kind === 'save_deleted' && body.entry) {
        const entry = body.entry;
        await pool.query(
          `INSERT INTO ff_deleted_items (user_id, id, payload, deleted_at)
           VALUES ($1, $2, $3::jsonb, $4)
           ON CONFLICT (user_id, id) DO UPDATE SET
             payload = EXCLUDED.payload,
             deleted_at = EXCLUDED.deleted_at`,
          [
            session.uid,
            String(entry.id),
            JSON.stringify(entry),
            String(entry.deletedAt ?? new Date().toISOString()),
          ]
        );
        res.status(200).json({ ok: true });
        return;
      }

      if (body.kind === 'remove_deleted' && body.id) {
        await pool.query('DELETE FROM ff_deleted_items WHERE user_id = $1 AND id = $2', [
          session.uid,
          String(body.id),
        ]);
        res.status(200).json({ ok: true });
        return;
      }

      if (body.kind === 'clear_deleted') {
        await pool.query('DELETE FROM ff_deleted_items WHERE user_id = $1', [session.uid]);
        res.status(200).json({ ok: true });
        return;
      }

      res.status(400).json({ error: 'Invalid action.' });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Extras API error:', err);
    res.status(500).json({
      error: pickMsg(req, 'خطا در ذخیره‌سازی اطلاعات جانبی.', 'Failed to sync account extras.'),
    });
  }
}

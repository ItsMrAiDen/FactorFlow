import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabaseUrl } from './_lib/db.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const cloudEnabled = Boolean(getDatabaseUrl());
  const emailResetEnabled = Boolean((process.env.RESEND_API_KEY ?? '').trim());
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ cloudEnabled, emailResetEnabled });
}

import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getDatabaseUrl, getPool } from './_lib/db.js';
import {
  clearSessionCookie,
  hashPassword,
  parseJsonBody,
  readSessionFromRequest,
  setSessionCookie,
  sha256Hex,
  signSessionToken,
  verifyPassword,
} from './_lib/auth.js';

interface AuthBody {
  action?: string;
  email?: string;
  password?: string;
  displayName?: string;
  currentPassword?: string;
  newPassword?: string;
  token?: string;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendResetEmailViaResend(toEmail: string, resetUrl: string): Promise<void> {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('ارسال ایمیل بازیابی در این سرور فعال نشده است.');
  }
  const from = (process.env.RESEND_FROM ?? 'FactorFlow <onboarding@resend.dev>').trim();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject: 'FactorFlow — بازیابی رمز عبور',
      html: `<div dir="rtl" style="font-family:sans-serif;line-height:1.7">
        <h2>بازیابی رمز عبور FactorFlow</h2>
        <p>برای تنظیم رمز عبور جدید، روی لینک زیر کلیک کنید (این لینک تا ۱ ساعت معتبر است):</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;">تغییر رمز عبور</a></p>
        <p style="color:#64748b;font-size:12px;">اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.</p>
      </div>`,
    }),
  });
  if (!response.ok) {
    throw new Error('ارسال ایمیل بازیابی ناموفق بود.');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (!getDatabaseUrl()) {
    res.status(503).json({ error: 'پایگاه داده ابری پیکربندی نشده است.' });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (req.method === 'GET') {
      const session = readSessionFromRequest(req);
      if (!session) {
        res.status(401).json({ error: 'وارد حساب کاربری نشده‌اید.' });
        return;
      }
      const userRes = await pool.query<{ id: string; email: string; display_name: string }>(
        'SELECT id, email, display_name FROM ff_users WHERE id = $1 LIMIT 1',
        [session.uid]
      );
      const user = userRes.rows[0];
      if (!user) {
        clearSessionCookie(req, res);
        res.status(401).json({ error: 'حساب کاربری یافت نشد.' });
        return;
      }
      res.status(200).json({
        user: {
          uid: user.id,
          email: user.email,
          displayName: user.display_name,
        },
      });
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const body = parseJsonBody<AuthBody>(req);
    const action = (body.action ?? '').trim();

    if (action === 'logout') {
      clearSessionCookie(req, res);
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'register') {
      const email = (body.email ?? '').trim().toLowerCase();
      const password = body.password ?? '';
      const displayName = (body.displayName ?? '').trim().slice(0, 80);

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'فرمت ایمیل معتبر نیست.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
        return;
      }

      const existing = await pool.query<{ id: string }>(
        'SELECT id FROM ff_users WHERE email = $1 LIMIT 1',
        [email]
      );
      if (existing.rows.length > 0) {
        res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید.' });
        return;
      }

      const uid = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const passwordHash = hashPassword(password);
      await pool.query(
        'INSERT INTO ff_users (id, email, display_name, password_hash) VALUES ($1, $2, $3, $4)',
        [uid, email, displayName, passwordHash]
      );

      const user = { uid, email, displayName };
      const token = signSessionToken(user);
      setSessionCookie(req, res, token);
      res.status(201).json({ user });
      return;
    }

    if (action === 'login') {
      const email = (body.email ?? '').trim().toLowerCase();
      const password = body.password ?? '';
      if (!email || !password) {
        res.status(400).json({ error: 'ایمیل و رمز عبور را وارد کنید.' });
        return;
      }

      const userRes = await pool.query<{
        id: string;
        email: string;
        display_name: string;
        password_hash: string;
      }>('SELECT id, email, display_name, password_hash FROM ff_users WHERE email = $1 LIMIT 1', [
        email,
      ]);
      const row = userRes.rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(401).json({ error: 'ایمیل یا رمز عبور نادرست است.' });
        return;
      }

      const user = { uid: row.id, email: row.email, displayName: row.display_name };
      const token = signSessionToken(user);
      setSessionCookie(req, res, token);
      res.status(200).json({ user });
      return;
    }

    if (action === 'change_password') {
      const session = readSessionFromRequest(req);
      if (!session) {
        res.status(401).json({ error: 'ابتدا وارد حساب کاربری خود شوید.' });
        return;
      }
      const currentPassword = body.currentPassword ?? '';
      const newPassword = body.newPassword ?? '';
      if (!currentPassword) {
        res.status(400).json({ error: 'رمز عبور فعلی را وارد کنید.' });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
        return;
      }

      const userRes = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM ff_users WHERE id = $1 LIMIT 1',
        [session.uid]
      );
      const row = userRes.rows[0];
      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        res.status(401).json({ error: 'رمز عبور فعلی نادرست است.' });
        return;
      }

      await pool.query('UPDATE ff_users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        hashPassword(newPassword),
        session.uid,
      ]);
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'forgot_password') {
      if (!(process.env.RESEND_API_KEY ?? '').trim()) {
        res.status(400).json({
          error:
            'ارسال ایمیل بازیابی در این سرور فعال نشده است. در صورت فراموشی، برای تغییر رمز به مدیر سامانه پیام دهید یا کلید Resend را تنظیم کنید.',
        });
        return;
      }
      const email = (body.email ?? '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'فرمت ایمیل معتبر نیست.' });
        return;
      }

      const userRes = await pool.query<{ id: string }>(
        'SELECT id FROM ff_users WHERE email = $1 LIMIT 1',
        [email]
      );
      const user = userRes.rows[0];
      if (user) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = sha256Hex(rawToken);
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        await pool.query(
          'INSERT INTO ff_password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
          [tokenHash, user.id, expiresAt]
        );
        const proto = req.headers['x-forwarded-proto'] === 'http' ? 'http' : 'https';
        const host = req.headers.host ?? 'localhost';
        const resetUrl = `${proto}://${host}/?reset_token=${encodeURIComponent(rawToken)}`;
        await sendResetEmailViaResend(email, resetUrl);
      }

      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'reset_password') {
      const rawToken = (body.token ?? '').trim();
      const newPassword = body.newPassword ?? '';
      if (!rawToken) {
        res.status(400).json({ error: 'توکن بازیابی معتبر نیست.' });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
        return;
      }
      const tokenHash = sha256Hex(rawToken);
      const resetRes = await pool.query<{ user_id: string; expires_at: string }>(
        'SELECT user_id, expires_at FROM ff_password_resets WHERE token_hash = $1 LIMIT 1',
        [tokenHash]
      );
      const row = resetRes.rows[0];
      if (!row || new Date(row.expires_at).getTime() < Date.now()) {
        res.status(400).json({ error: 'لینک بازیابی منقضی شده یا نامعتبر است.' });
        return;
      }

      await pool.query('UPDATE ff_users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        hashPassword(newPassword),
        row.user_id,
      ]);
      await pool.query('DELETE FROM ff_password_resets WHERE user_id = $1', [row.user_id]);
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'عملیات نامعتبر است.' });
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'خطای داخلی سرور در احراز هویت.' });
  }
}

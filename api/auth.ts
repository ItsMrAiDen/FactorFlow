import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getDatabaseUrl, getPool } from './_lib/db.js';
import {
  clearSessionCookie,
  hashPassword,
  isEnglishRequest,
  parseJsonBody,
  pickMsg,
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

async function sendResetEmailViaResend(toEmail: string, resetUrl: string, isEn: boolean): Promise<void> {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error(
      isEn
        ? 'Password reset emails are not configured on this server.'
        : 'ارسال ایمیل بازیابی در این سرور فعال نشده است.'
    );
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
      subject: isEn ? 'FactorFlow — Password Reset' : 'FactorFlow — بازیابی رمز عبور',
      html: isEn
        ? `<div dir="ltr" style="font-family:sans-serif;line-height:1.7">
        <h2>FactorFlow Password Reset</h2>
        <p>Click the link below to set a new password (valid for 1 hour):</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;">Reset Password</a></p>
        <p style="color:#64748b;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
      </div>`
        : `<div dir="rtl" style="font-family:sans-serif;line-height:1.7">
        <h2>بازیابی رمز عبور FactorFlow</h2>
        <p>برای تنظیم رمز عبور جدید، روی لینک زیر کلیک کنید (این لینک تا ۱ ساعت معتبر است):</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;">تغییر رمز عبور</a></p>
        <p style="color:#64748b;font-size:12px;">اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.</p>
      </div>`,
    }),
  });
  if (!response.ok) {
    throw new Error(
      isEn ? 'Failed to send password reset email.' : 'ارسال ایمیل بازیابی ناموفق بود.'
    );
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (!getDatabaseUrl()) {
    res.status(503).json({
      error: pickMsg(
        req,
        'پایگاه داده ابری پیکربندی نشده است.',
        'Cloud database is not configured.'
      ),
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (req.method === 'GET') {
      const session = readSessionFromRequest(req);
      if (!session) {
        res.status(401).json({
          error: pickMsg(req, 'وارد حساب کاربری نشده‌اید.', 'You are not signed in.'),
        });
        return;
      }
      const userRes = await pool.query<{ id: string; email: string; display_name: string }>(
        'SELECT id, email, display_name FROM ff_users WHERE id = $1 LIMIT 1',
        [session.uid]
      );
      const user = userRes.rows[0];
      if (!user) {
        clearSessionCookie(req, res);
        res.status(401).json({
          error: pickMsg(req, 'حساب کاربری یافت نشد.', 'Account not found.'),
        });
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
        res.status(400).json({
          error: pickMsg(req, 'فرمت ایمیل معتبر نیست.', 'Invalid email address format.'),
        });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({
          error: pickMsg(
            req,
            'رمز عبور باید حداقل ۶ کاراکتر باشد.',
            'Password must be at least 6 characters.'
          ),
        });
        return;
      }

      const existing = await pool.query<{ id: string }>(
        'SELECT id FROM ff_users WHERE email = $1 LIMIT 1',
        [email]
      );
      if (existing.rows.length > 0) {
        res.status(409).json({
          error: pickMsg(
            req,
            'این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید.',
            'This email is already registered. Please sign in.'
          ),
        });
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
        res.status(400).json({
          error: pickMsg(req, 'ایمیل و رمز عبور را وارد کنید.', 'Enter both email and password.'),
        });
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
        res.status(401).json({
          error: pickMsg(req, 'ایمیل یا رمز عبور نادرست است.', 'Incorrect email or password.'),
        });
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
        res.status(401).json({
          error: pickMsg(req, 'ابتدا وارد حساب کاربری خود شوید.', 'Please sign in first.'),
        });
        return;
      }
      const currentPassword = body.currentPassword ?? '';
      const newPassword = body.newPassword ?? '';
      if (!currentPassword) {
        res.status(400).json({
          error: pickMsg(req, 'رمز عبور فعلی را وارد کنید.', 'Enter your current password.'),
        });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({
          error: pickMsg(
            req,
            'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.',
            'New password must be at least 6 characters.'
          ),
        });
        return;
      }

      const userRes = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM ff_users WHERE id = $1 LIMIT 1',
        [session.uid]
      );
      const row = userRes.rows[0];
      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        res.status(401).json({
          error: pickMsg(req, 'رمز عبور فعلی نادرست است.', 'Current password is incorrect.'),
        });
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
          error: pickMsg(
            req,
            'ارسال ایمیل بازیابی در این سرور فعال نشده است. در صورت فراموشی، برای تغییر رمز به مدیر سامانه پیام دهید یا کلید Resend را تنظیم کنید.',
            'Password reset email is not configured on this server. Contact the site administrator or add a Resend API key.'
          ),
        });
        return;
      }
      const email = (body.email ?? '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        res.status(400).json({
          error: pickMsg(req, 'فرمت ایمیل معتبر نیست.', 'Invalid email address format.'),
        });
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
        await sendResetEmailViaResend(email, resetUrl, isEnglishRequest(req));
      }

      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'reset_password') {
      const rawToken = (body.token ?? '').trim();
      const newPassword = body.newPassword ?? '';
      if (!rawToken) {
        res.status(400).json({
          error: pickMsg(req, 'توکن بازیابی معتبر نیست.', 'Invalid reset token.'),
        });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({
          error: pickMsg(
            req,
            'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.',
            'New password must be at least 6 characters.'
          ),
        });
        return;
      }
      const tokenHash = sha256Hex(rawToken);
      const resetRes = await pool.query<{ user_id: string; expires_at: string }>(
        'SELECT user_id, expires_at FROM ff_password_resets WHERE token_hash = $1 LIMIT 1',
        [tokenHash]
      );
      const row = resetRes.rows[0];
      if (!row || new Date(row.expires_at).getTime() < Date.now()) {
        res.status(400).json({
          error: pickMsg(
            req,
            'لینک بازیابی منقضی شده یا نامعتبر است.',
            'The reset link has expired or is invalid.'
          ),
        });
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

    res.status(400).json({
      error: pickMsg(req, 'عملیات نامعتبر است.', 'Invalid operation.'),
    });
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({
      error: pickMsg(req, 'خطای داخلی سرور در احراز هویت.', 'Internal authentication error.'),
    });
  }
}

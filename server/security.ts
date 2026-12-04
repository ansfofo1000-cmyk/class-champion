import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from './db.ts';

export type UserRole = 'student' | 'teacher' | 'admin';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  status: string;
  mustChangePassword: boolean;
  avatarSeed: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionTokenHash?: string;
    }
  }
}

const SESSION_COOKIE_NAME = 'cc_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecretHash(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(plain, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashSessionToken(rawToken: string): string {
  const secret = process.env.SESSION_SECRET || 'class_champions_session_salt';
  return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
}

export function createSession(userId: number, req: Request, res: Response): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(tokenHash, userId, expiresAt);

  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${rawToken}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];

  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return rawToken;
}

export function clearSession(req: Request, res: Response): void {
  const rawToken = extractToken(req);
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
  }
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function attachSessionUser(req: Request, _res: Response, next: NextFunction): void {
  const rawToken = extractToken(req);
  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.role,
        u.status,
        u.must_change_password,
        u.avatar_seed,
        s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        status: string;
        must_change_password: number;
        avatar_seed: string;
        expires_at: string;
      }
    | undefined;

  if (!row) {
    next();
    return;
  }

  if (new Date(row.expires_at) <= new Date()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    next();
    return;
  }

  req.sessionTokenHash = tokenHash;
  req.user = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    status: row.status,
    mustChangePassword: row.must_change_password === 1,
    avatarSeed: row.avatar_seed,
  };
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required', errorAr: 'يجب تسجيل الدخول أولاً' });
    return;
  }
  if (req.user.status === 'suspended' || req.user.status === 'archived' || req.user.status === 'rejected') {
    res.status(403).json({ error: 'Account is not active', errorAr: 'الحساب غير نشط حالياً' });
    return;
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required', errorAr: 'يجب تسجيل الدخول أولاً' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for your role', errorAr: 'غير مصرح لك بالوصول إلى هذه الصفحة' });
      return;
    }
    if (req.user.role === 'teacher' && req.user.status !== 'active') {
      res.status(403).json({
        error: 'Teacher account is pending administrator approval',
        errorAr: 'حساب المعلم قيد انتظار موافقة الإدارة',
      });
      return;
    }
    if (req.user.status !== 'active') {
      res.status(403).json({ error: 'Account is not active', errorAr: 'الحساب غير نشط حالياً' });
      return;
    }
    next();
  };
}

export function csrfAndOriginCheck(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  // If authenticated via Bearer token, CSRF cookie check isn't needed;
  // for cookie-authenticated mutations, verify Origin or X-Requested-With header.
  const hasCookie = Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
  if (!hasCookie) {
    next();
    return;
  }

  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest' || xRequestedWith === 'ClassChampions') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to rejection
    }
  }

  res.status(403).json({ error: 'CSRF validation failed', errorAr: 'فشل التحقق الأمني للطلب' });
}

export function verifyTeacherClassroomAccess(teacherId: number, classroomId: number): boolean {
  const row = db
    .prepare(`
      SELECT id FROM teacher_classroom_assignments
      WHERE teacher_id = ? AND classroom_id = ? AND status = 'active'
    `)
    .get(teacherId, classroomId);
  return Boolean(row);
}

export function getTeacherAssignedClassroomIds(teacherId: number): number[] {
  const rows = db
    .prepare(`
      SELECT classroom_id FROM teacher_classroom_assignments
      WHERE teacher_id = ? AND status = 'active'
    `)
    .all(teacherId) as { classroom_id: number }[];
  return rows.map((r) => r.classroom_id);
}

export function recordAuditLog(params: {
  actorId: number | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | number;
  classroomId?: number | null;
  reason?: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_role, action, target_type, target_id, classroom_id, reason, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.actorId,
    params.actorRole,
    params.action,
    params.targetType,
    String(params.targetId),
    params.classroomId ?? null,
    params.reason ?? '',
    JSON.stringify(params.details ?? {}),
  );
}

export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60, // generous enough for load tests & automated verification while still stopping brute-force floods
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please try again shortly.',
    errorAr: 'محاولات كثيرة جداً. يرجى المحاولة بعد قليل.',
  },
});

export const teacherCodeRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many teacher registration attempts. Please try again later.',
    errorAr: 'محاولات تسجيل كثيرة. يرجى المحاولة لاحقاً.',
  },
});

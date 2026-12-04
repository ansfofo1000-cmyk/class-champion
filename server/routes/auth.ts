import { Router } from 'express';
import { db, withTransaction } from '../db.ts';
import {
  authRateLimiter,
  clearSession,
  createSession,
  hashPassword,
  recordAuditLog,
  requireAuth,
  teacherCodeRateLimiter,
  timingSafeEqualString,
  verifySecretHash,
} from '../security.ts';
import { getRegistrationSettings } from '../services/gamificationService.ts';
import { isRegistrationOpen } from '../../src/shared/gamification.ts';

export const authRouter = Router();

function getUserPayload(userId: number) {
  const user = db
    .prepare(`
      SELECT id, full_name AS fullName, email, role, status, must_change_password AS mustChangePassword, avatar_seed AS avatarSeed, created_at AS createdAt
      FROM users WHERE id = ?
    `)
    .get(userId) as Record<string, unknown> | undefined;

  if (!user) return null;

  if (user.role === 'student') {
    const student = db
      .prepare(`
        SELECT sp.classroom_id AS classroomId, c.slug AS classroomSlug, c.name AS classroomName, c.name_ar AS classroomNameAr,
               sp.points, sp.coins, sp.level_key AS levelKey, sp.approved_position_id AS approvedPositionId, sp.approved_committee_id AS approvedCommitteeId
        FROM student_profiles sp
        JOIN classrooms c ON c.id = sp.classroom_id
        WHERE sp.user_id = ?
      `)
      .get(userId);
    return { ...user, mustChangePassword: Boolean(user.mustChangePassword), studentProfile: student ?? null };
  }

  if (user.role === 'teacher') {
    const teacher = db
      .prepare(`SELECT specialization, bio, can_create_classrooms AS canCreateClassrooms FROM teacher_profiles WHERE user_id = ?`)
      .get(userId);
    const assigned = db
      .prepare(`
        SELECT c.id, c.slug, c.name, c.name_ar AS nameAr
        FROM teacher_classroom_assignments tca
        JOIN classrooms c ON c.id = tca.classroom_id
        WHERE tca.teacher_id = ? AND tca.status = 'active' AND c.status = 'approved'
      `)
      .all(userId);
    return {
      ...user,
      mustChangePassword: Boolean(user.mustChangePassword),
      teacherProfile: teacher ?? null,
      assignedClassrooms: assigned,
    };
  }

  return { ...user, mustChangePassword: Boolean(user.mustChangePassword) };
}

authRouter.get('/admin-status', (_req, res) => {
  const adminCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as { count: number }
  ).count;
  const hasEnvAdminPassword = Boolean(process.env.INITIAL_ADMIN_PASSWORD?.trim());
  res.json({
    hasAdmin: adminCount > 0,
    needsSetup: adminCount === 0 && !hasEnvAdminPassword,
    envBootstrapEnabled: adminCount === 0 && hasEnvAdminPassword,
  });
});

authRouter.get('/registration-status', (_req, res) => {
  const settings = getRegistrationSettings();
  const status = isRegistrationOpen(settings);
  const classrooms = db
    .prepare(`SELECT id, slug, name, name_ar AS nameAr, capacity_target AS capacityTarget FROM classrooms WHERE status = 'approved' ORDER BY id ASC`)
    .all();
  const positions = db
    .prepare(`SELECT id, key, name_en AS nameEn, name_ar AS nameAr, description_en AS descriptionEn, description_ar AS descriptionAr, is_exclusive AS isExclusive FROM positions ORDER BY id ASC`)
    .all();
  const committees = db
    .prepare(`SELECT id, key, name_en AS nameEn, name_ar AS nameAr, description_en AS descriptionEn, description_ar AS descriptionAr FROM committees ORDER BY id ASC`)
    .all();
  const adminCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as { count: number }
  ).count;
  const hasEnvAdminPassword = Boolean(process.env.INITIAL_ADMIN_PASSWORD?.trim());

  res.json({
    ...status,
    needsAdminSetup: adminCount === 0 && !hasEnvAdminPassword,
    settings,
    classrooms,
    positions,
    committees,
  });
});

authRouter.post('/setup-admin', authRateLimiter, (req, res) => {
  const envPass = process.env.INITIAL_ADMIN_PASSWORD?.trim();
  if (envPass) {
    res.status(403).json({
      error: 'Administrator bootstrap is configured via environment variables',
      errorAr: 'تم إعداد تهيئة المشرف عبر متغيرات البيئة',
    });
    return;
  }

  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
    res.status(400).json({
      error: 'Valid full name, email, and password (8+ chars) are required',
      errorAr: 'يرجى إدخال الاسم الكامل والبريد الإلكتروني وكلمة مرور من 8 أحرف على الأقل',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match', errorAr: 'كلمتا المرور غير متطابقتين' });
    return;
  }

  try {
    const adminId = withTransaction(() => {
      const existingAdmin = (
        db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as { count: number }
      ).count;
      if (existingAdmin > 0) {
        throw Object.assign(new Error('Administrator already exists'), {
          statusCode: 403,
          errorAr: 'تم إعداد حساب المشرف مسبقاً',
        });
      }

      const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existingEmail) {
        throw Object.assign(new Error('Email already registered'), {
          statusCode: 409,
          errorAr: 'البريد الإلكتروني مستخدم بالفعل',
        });
      }

      const passwordHash = hashPassword(password);
      const insert = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, status, must_change_password, avatar_seed)
          VALUES (?, ?, ?, 'admin', 'active', 0, 'gold')
        `)
        .run(fullName, email, passwordHash);
      const id = Number(insert.lastInsertRowid);
      recordAuditLog({
        actorId: id,
        actorRole: 'admin',
        action: 'admin_first_run_setup',
        targetType: 'user',
        targetId: id,
        reason: 'Initial administrator setup',
      });
      return id;
    });

    const token = createSession(adminId, req, res);
    res.status(201).json({ user: getUserPayload(adminId), token });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

authRouter.post('/register-student', authRateLimiter, (req, res) => {
  const regSettings = getRegistrationSettings();
  const regCheck = isRegistrationOpen(regSettings);
  if (!regCheck.open) {
    res.status(403).json({
      error: 'Student registration is currently closed by administration',
      errorAr: 'التسجيل للطلاب مغلق حالياً من قبل الإدارة',
    });
    return;
  }

  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const classroomSlug = typeof req.body?.classroomSlug === 'string' ? req.body.classroomSlug.trim() : '';
  const positionKey = typeof req.body?.positionKey === 'string' ? req.body.positionKey.trim() : '';
  const committeeKey = typeof req.body?.committeeKey === 'string' ? req.body.committeeKey.trim() : '';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name is required', errorAr: 'الاسم الكامل مطلوب' });
    return;
  }
  if (!email || !email.includes('@') || email.length < 5) {
    res.status(400).json({ error: 'Valid email is required', errorAr: 'البريد الإلكتروني غير صالح' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({
      error: 'Password must be at least 6 characters',
      errorAr: 'كلمة المرور يجب أن لا تقل عن 6 أحرف',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match', errorAr: 'كلمتا المرور غير متطابقتين' });
    return;
  }

  try {
    const result = withTransaction(() => {
      const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existing) {
        throw Object.assign(new Error('An account with this email already exists'), {
          statusCode: 409,
          errorAr: 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل',
        });
      }

      const classroom = db
        .prepare(`SELECT id, slug FROM classrooms WHERE slug = ? AND status = 'approved'`)
        .get(classroomSlug) as { id: number; slug: string } | undefined;

      if (!classroom) {
        throw Object.assign(new Error('Please select a valid classroom'), {
          statusCode: 400,
          errorAr: 'يرجى اختيار فصل دراسي صحيح',
        });
      }

      let positionId: number | null = null;
      let committeeId: number | null = null;

      if (positionKey && positionKey !== 'none') {
        const pos = db
          .prepare(`SELECT id, key FROM positions WHERE key = ?`)
          .get(positionKey) as { id: number; key: string } | undefined;
        if (!pos) {
          throw Object.assign(new Error('Invalid position selected'), {
            statusCode: 400,
            errorAr: 'المنصب المختار غير صالح',
          });
        }
        positionId = pos.id;

        if (pos.key === 'reporter') {
          const comm = db
            .prepare(`SELECT id FROM committees WHERE key = ?`)
            .get(committeeKey) as { id: number } | undefined;
          if (!comm) {
            throw Object.assign(new Error('Please select a committee for Reporter position'), {
              statusCode: 400,
              errorAr: 'يرجى اختيار اللجنة عند التقديم لمنصب مقرر',
            });
          }
          committeeId = comm.id;
        }
      }

      const passwordHash = hashPassword(password);
      const userInsert = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, status, avatar_seed)
          VALUES (?, ?, ?, 'student', 'active', 'mint')
        `)
        .run(fullName, email, passwordHash);

      const userId = Number(userInsert.lastInsertRowid);

      db.prepare(`
        INSERT INTO student_profiles (user_id, classroom_id, points, coins, level_key, approved_position_id, approved_committee_id)
        VALUES (?, ?, 0, 0, 'beginner', NULL, NULL)
      `).run(userId, classroom.id);

      if (positionId !== null) {
        db.prepare(`
          INSERT INTO position_requests (student_id, classroom_id, position_id, committee_id, status)
          VALUES (?, ?, ?, ?, 'pending')
        `).run(userId, classroom.id, positionId, committeeId);
      }

      recordAuditLog({
        actorId: userId,
        actorRole: 'student',
        action: 'student_registered',
        targetType: 'user',
        targetId: userId,
        classroomId: classroom.id,
        details: { classroomSlug: classroom.slug, requestedPosition: positionKey || null },
      });

      return { userId, classroomSlug: classroom.slug };
    });

    const token = createSession(result.userId, req, res);
    res.status(201).json({
      user: getUserPayload(result.userId),
      token,
      redirectTo: `/classrooms/${result.classroomSlug}`,
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

authRouter.post('/register-teacher', teacherCodeRateLimiter, (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const specialization = typeof req.body?.specialization === 'string' ? req.body.specialization.trim() : '';
  const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

  if (fullName.length < 2 || !email.includes('@') || password.length < 6 || specialization.length < 2 || !accessCode) {
    res.status(400).json({
      error: 'All teacher registration fields including access code are required',
      errorAr: 'جميع حقول تسجيل المعلم بما فيها رمز الوصول مطلوبة',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match', errorAr: 'كلمتا المرور غير متطابقتين' });
    return;
  }

  try {
    const teacherId = withTransaction(() => {
      let codeValid = false;
      let matchedCodeId: number | null = null;

      // 1. Check environment variable TEACHER_REGISTRATION_CODE if set
      const envCode = process.env.TEACHER_REGISTRATION_CODE?.trim();
      if (envCode && timingSafeEqualString(accessCode, envCode)) {
        codeValid = true;
      }

      // 2. Check active hashed invitation codes in database
      if (!codeValid) {
        const codes = db
          .prepare(`
            SELECT id, code_hash, max_uses, uses_count, expires_at
            FROM teacher_invitation_codes
            WHERE is_active = 1
          `)
          .all() as Array<{
          id: number;
          code_hash: string;
          max_uses: number | null;
          uses_count: number;
          expires_at: string | null;
        }>;

        const now = new Date();
        for (const c of codes) {
          if (c.expires_at && new Date(c.expires_at) <= now) continue;
          if (c.max_uses !== null && c.uses_count >= c.max_uses) continue;
          if (verifySecretHash(accessCode, c.code_hash)) {
            codeValid = true;
            matchedCodeId = c.id;
            break;
          }
        }
      }

      if (!codeValid) {
        throw Object.assign(new Error('Invalid registration credentials or teacher code'), {
          statusCode: 403,
          errorAr: 'بيانات التسجيل أو رمز المعلم غير صحيحة',
        });
      }

      const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existing) {
        throw Object.assign(new Error('An account with this email already exists'), {
          statusCode: 409,
          errorAr: 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل',
        });
      }

      if (matchedCodeId !== null) {
        db.prepare(`UPDATE teacher_invitation_codes SET uses_count = uses_count + 1 WHERE id = ?`).run(matchedCodeId);
      }

      const passwordHash = hashPassword(password);
      const insert = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, status, avatar_seed)
          VALUES (?, ?, ?, 'teacher', 'pending', 'blue')
        `)
        .run(fullName, email, passwordHash);

      const userId = Number(insert.lastInsertRowid);
      db.prepare(`
        INSERT INTO teacher_profiles (user_id, specialization)
        VALUES (?, ?)
      `).run(userId, specialization);

      recordAuditLog({
        actorId: userId,
        actorRole: 'teacher',
        action: 'teacher_registered',
        targetType: 'user',
        targetId: userId,
        details: { specialization, invitationCodeId: matchedCodeId },
      });

      return userId;
    });

    const token = createSession(teacherId, req, res);
    res.status(201).json({
      user: getUserPayload(teacherId),
      token,
      pendingApproval: true,
      message: 'Teacher account created and awaiting administrator approval.',
      messageAr: 'تم إنشاء حساب المعلم وهو الآن بانتظار موافقة الإدارة.',
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

authRouter.post('/register-admin', teacherCodeRateLimiter, (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

  if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
    res.status(400).json({
      error: 'Valid full name, email, and password (8+ chars) are required',
      errorAr: 'يرجى إدخال الاسم الكامل والبريد الإلكتروني وكلمة مرور من 8 أحرف على الأقل',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match', errorAr: 'كلمتا المرور غير متطابقتين' });
    return;
  }

  try {
    const result = withTransaction(() => {
      const existingAdmins = (
        db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as { count: number }
      ).count;
      const envInitialAdminPass = Boolean(process.env.INITIAL_ADMIN_PASSWORD?.trim());
      const isFirstRunBootstrap = existingAdmins === 0 && !envInitialAdminPass;

      let matchedCodeId: number | null = null;
      if (!isFirstRunBootstrap) {
        let codeValid = false;
        const envAdminRegCode = process.env.ADMIN_REGISTRATION_CODE?.trim();
        if (envAdminRegCode && accessCode && timingSafeEqualString(accessCode, envAdminRegCode)) {
          codeValid = true;
        }

        if (!codeValid && accessCode) {
          const codes = db
            .prepare(`
              SELECT id, code_hash, max_uses, uses_count, expires_at
              FROM admin_invitation_codes
              WHERE is_active = 1
            `)
            .all() as Array<{
            id: number;
            code_hash: string;
            max_uses: number | null;
            uses_count: number;
            expires_at: string | null;
          }>;

          const now = new Date();
          for (const c of codes) {
            if (c.expires_at && new Date(c.expires_at) <= now) continue;
            if (c.max_uses !== null && c.uses_count >= c.max_uses) continue;
            if (verifySecretHash(accessCode, c.code_hash)) {
              codeValid = true;
              matchedCodeId = c.id;
              break;
            }
          }
        }

        if (!codeValid) {
          throw Object.assign(new Error('Invalid administrator invitation code'), {
            statusCode: 403,
            errorAr: 'رمز دعوة الإدارة غير صحيح أو منتهي الصلاحية',
          });
        }
      }

      const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existing) {
        throw Object.assign(new Error('An account with this email already exists'), {
          statusCode: 409,
          errorAr: 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل',
        });
      }

      if (matchedCodeId !== null) {
        db.prepare(`UPDATE admin_invitation_codes SET uses_count = uses_count + 1 WHERE id = ?`).run(matchedCodeId);
      }

      const passwordHash = hashPassword(password);
      const insert = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, status, must_change_password, avatar_seed)
          VALUES (?, ?, ?, 'admin', 'active', 0, 'gold')
        `)
        .run(fullName, email, passwordHash);

      const adminId = Number(insert.lastInsertRowid);
      recordAuditLog({
        actorId: adminId,
        actorRole: 'admin',
        action: isFirstRunBootstrap ? 'admin_first_run_setup' : 'admin_registered',
        targetType: 'user',
        targetId: adminId,
        reason: isFirstRunBootstrap ? 'Initial administrator setup via register page' : 'Registered with admin invite code',
        details: { invitationCodeId: matchedCodeId },
      });

      return { adminId };
    });

    const token = createSession(result.adminId, req, res);
    res.status(201).json({
      user: getUserPayload(result.adminId),
      token,
      redirectTo: '/classes',
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

authRouter.post('/login', authRateLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required', errorAr: 'البريد الإلكتروني وكلمة المرور مطلوبان' });
    return;
  }

  let userRow = db
    .prepare(`SELECT id, role, status, password_hash FROM users WHERE email = ?`)
    .get(email) as { id: number; role: string; status: string; password_hash: string } | undefined;

  // One-time INITIAL_ADMIN_PASSWORD bootstrap when env var is set and no admin exists yet
  const envAdminPass = process.env.INITIAL_ADMIN_PASSWORD?.trim();
  if (!userRow && envAdminPass) {
    const adminCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as { count: number }
    ).count;
    if (adminCount === 0 && timingSafeEqualString(password, envAdminPass)) {
      const createdId = withTransaction(() => {
        const resInsert = db
          .prepare(`
            INSERT INTO users (full_name, email, password_hash, role, status, must_change_password, avatar_seed)
            VALUES (?, ?, ?, 'admin', 'active', 1, 'gold')
          `)
          .run('School Administrator', email, hashPassword(password));
        return Number(resInsert.lastInsertRowid);
      });
      userRow = db
        .prepare(`SELECT id, role, status, password_hash FROM users WHERE id = ?`)
        .get(createdId) as { id: number; role: string; status: string; password_hash: string };
    }
  }

  if (!userRow || !verifySecretHash(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password', errorAr: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    return;
  }

  if (userRow.status === 'suspended' || userRow.status === 'archived') {
    res.status(403).json({ error: 'This account has been suspended', errorAr: 'تم إيقاف هذا الحساب من قبل الإدارة' });
    return;
  }

  if (userRow.status === 'rejected') {
    res.status(403).json({ error: 'This registration request was declined', errorAr: 'تم رفض طلب تسجيل هذا الحساب' });
    return;
  }

  const token = createSession(userRow.id, req, res);
  const payload = getUserPayload(userRow.id);
  res.json({ user: payload, token });
});

authRouter.post('/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: getUserPayload(req.user.id) });
});

authRouter.post('/change-password', requireAuth, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (newPassword.length < 8) {
    res.status(400).json({
      error: 'New password must be at least 8 characters',
      errorAr: 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف',
    });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match', errorAr: 'كلمتا المرور غير متطابقتين' });
    return;
  }

  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(req.user!.id) as { password_hash: string } | undefined;

  if (!row || !verifySecretHash(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect', errorAr: 'كلمة المرور الحالية غير صحيحة' });
    return;
  }

  db.prepare(`
    UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now')
    WHERE id = ?
  `).run(hashPassword(newPassword), req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: req.user!.role,
    action: 'password_changed',
    targetType: 'user',
    targetId: req.user!.id,
  });

  res.json({ ok: true, user: getUserPayload(req.user!.id) });
});

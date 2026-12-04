import crypto from 'node:crypto';
import { Router } from 'express';
import { db, withTransaction } from '../db.ts';
import { hashPassword, recordAuditLog, requireRole } from '../security.ts';
import {
  applyCoinsTransaction,
  applyPointsTransaction,
  computeRankedStudents,
  createNotification,
  getLevelThresholds,
  getPointsRules,
  getRegistrationSettings,
} from '../services/gamificationService.ts';

export const adminRouter = Router();

adminRouter.use(requireRole('admin'));

adminRouter.get('/dashboard', (_req, res) => {
  const studentsActive = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'student' AND status = 'active'`).get() as {
      count: number;
    }
  ).count;
  const studentsArchived = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'student' AND status IN ('suspended', 'archived')`).get() as {
      count: number;
    }
  ).count;
  const teachersPending = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'teacher' AND status = 'pending'`).get() as {
      count: number;
    }
  ).count;
  const teachersActive = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'teacher' AND status = 'active'`).get() as {
      count: number;
    }
  ).count;
  const classroomsCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM classrooms WHERE status = 'approved'`).get() as { count: number }
  ).count;
  const pendingClassrooms = (
    db.prepare(`SELECT COUNT(*) AS count FROM classrooms WHERE status = 'pending'`).get() as { count: number }
  ).count;
  const pointsTxCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM points_transactions`).get() as { count: number }
  ).count;
  const coinsTxCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM coins_transactions`).get() as { count: number }
  ).count;

  res.json({
    counts: {
      studentsActive,
      studentsArchived,
      teachersPending,
      teachersActive,
      classroomsCount,
      pendingClassrooms,
      pointsTxCount,
      coinsTxCount,
    },
    registrationSettings: getRegistrationSettings(),
    levels: getLevelThresholds(),
    pointsRules: getPointsRules(),
  });
});

adminRouter.get('/students', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let rows = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.email, u.status, u.created_at AS createdAt,
             sp.classroom_id AS classroomId, c.name AS classroomName, c.name_ar AS classroomNameAr, c.slug AS classroomSlug,
             sp.points, sp.coins, sp.level_key AS levelKey,
             p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
             cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN classrooms c ON c.id = sp.classroom_id
      LEFT JOIN positions p ON p.id = sp.approved_position_id
      LEFT JOIN committees cm ON cm.id = sp.approved_committee_id
      WHERE u.role = 'student'
      ORDER BY sp.points DESC, u.created_at DESC
    `)
    .all() as Array<Record<string, any>>;

  if (status) {
    rows = rows.filter((r) => r.status === status);
  }
  if (classroomId) {
    rows = rows.filter((r) => r.classroomId === classroomId);
  }
  if (search) {
    rows = rows.filter(
      (r) =>
        String(r.fullName).toLowerCase().includes(search) ||
        String(r.email).toLowerCase().includes(search),
    );
  }

  res.json({ students: rows });
});

adminRouter.post('/students/:id/status', (req, res) => {
  const studentId = Number(req.params.id);
  const newStatus = typeof req.body?.status === 'string' ? req.body.status : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!['active', 'suspended', 'archived'].includes(newStatus)) {
    res.status(400).json({ error: 'Invalid status', errorAr: 'الحالة غير صالحة' });
    return;
  }

  if ((newStatus === 'suspended' || newStatus === 'archived') && reason.length < 3) {
    res.status(400).json({
      error: 'An administrative reason is required when removing or suspending a student',
      errorAr: 'يجب كتابة سبب إداري واضح عند إيقاف أو أرشفة الطالب',
    });
    return;
  }

  const student = db
    .prepare(`SELECT u.id, u.full_name, sp.classroom_id FROM users u JOIN student_profiles sp ON sp.user_id = u.id WHERE u.id = ? AND u.role = 'student'`)
    .get(studentId) as { id: number; full_name: string; classroom_id: number } | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  withTransaction(() => {
    db.prepare(`UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(newStatus, studentId);
    if (newStatus !== 'active') {
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(studentId);
    }
    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: `student_status_${newStatus}`,
      targetType: 'student',
      targetId: studentId,
      classroomId: student.classroom_id,
      reason: reason || `Status set to ${newStatus}`,
      details: { studentName: student.full_name, newStatus },
    });
  });

  res.json({ ok: true });
});

adminRouter.post('/students/:id/classroom', (req, res) => {
  const studentId = Number(req.params.id);
  const classroomId = Number(req.body?.classroomId);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Administrative transfer';

  const classroom = db.prepare(`SELECT id, name FROM classrooms WHERE id = ? AND status = 'approved'`).get(classroomId) as
    | { id: number; name: string }
    | undefined;
  if (!classroom) {
    res.status(404).json({ error: 'Target classroom not found', errorAr: 'الفصل المستهدف غير موجود' });
    return;
  }

  const prev = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(studentId) as
    | { classroom_id: number }
    | undefined;
  if (!prev) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  withTransaction(() => {
    db.prepare(`
      UPDATE student_profiles
      SET classroom_id = ?, approved_position_id = NULL, approved_committee_id = NULL
      WHERE user_id = ?
    `).run(classroomId, studentId);

    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: 'student_classroom_changed',
      targetType: 'student',
      targetId: studentId,
      classroomId,
      reason,
      details: { previousClassroomId: prev.classroom_id, newClassroomId: classroomId },
    });
  });

  res.json({ ok: true });
});

adminRouter.get('/teachers', (_req, res) => {
  const teachers = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.email, u.status, u.created_at AS createdAt,
             tp.specialization, tp.can_create_classrooms AS canCreateClassrooms, tp.approved_at AS approvedAt
      FROM users u
      JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.role = 'teacher'
      ORDER BY CASE u.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, u.created_at DESC
    `)
    .all() as Array<Record<string, any>>;

  const enriched = teachers.map((t) => {
    const assignments = db
      .prepare(`
        SELECT tca.id, tca.classroom_id AS classroomId, tca.status, c.name AS classroomName, c.name_ar AS classroomNameAr, c.slug
        FROM teacher_classroom_assignments tca
        JOIN classrooms c ON c.id = tca.classroom_id
        WHERE tca.teacher_id = ?
        ORDER BY c.id ASC
      `)
      .all(t.id);
    return {
      ...t,
      canCreateClassrooms: Boolean(t.canCreateClassrooms),
      assignments,
    };
  });

  res.json({ teachers: enriched });
});

adminRouter.post('/teachers/:id/approve', (req, res) => {
  const teacherId = Number(req.params.id);
  const classroomIds = Array.isArray(req.body?.classroomIds)
    ? req.body.classroomIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isInteger(n) && n > 0)
    : [];

  const teacher = db.prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'teacher'`).get(teacherId) as
    | { id: number; full_name: string }
    | undefined;
  if (!teacher) {
    res.status(404).json({ error: 'Teacher not found', errorAr: 'المعلم غير موجود' });
    return;
  }

  withTransaction(() => {
    db.prepare(`UPDATE users SET status = 'active', updated_at = datetime('now') WHERE id = ?`).run(teacherId);
    db.prepare(`UPDATE teacher_profiles SET approved_by = ?, approved_at = datetime('now') WHERE user_id = ?`).run(
      req.user!.id,
      teacherId,
    );

    for (const cid of classroomIds) {
      db.prepare(`
        INSERT INTO teacher_classroom_assignments (teacher_id, classroom_id, status, assigned_by)
        VALUES (?, ?, 'active', ?)
        ON CONFLICT(teacher_id, classroom_id) DO UPDATE SET status = 'active', assigned_by = excluded.assigned_by
      `).run(teacherId, cid, req.user!.id);
    }

    createNotification({
      userId: teacherId,
      type: 'teacher_approved',
      titleEn: 'Teacher Account Approved',
      titleAr: 'تم اعتماد حساب المعلم',
      messageEn: 'Your teacher account is now active. You can access your assigned classrooms.',
      messageAr: 'تم تفعيل حسابك كمعلم. يمكنك الآن إدارة الفصول المسندة إليك.',
    });

    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: 'teacher_approved',
      targetType: 'teacher',
      targetId: teacherId,
      details: { classroomIds },
    });
  });

  res.json({ ok: true });
});

adminRouter.post('/teachers/:id/reject', (req, res) => {
  const teacherId = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  withTransaction(() => {
    db.prepare(`UPDATE users SET status = 'rejected', updated_at = datetime('now') WHERE id = ? AND role = 'teacher'`).run(
      teacherId,
    );
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(teacherId);
    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: 'teacher_rejected',
      targetType: 'teacher',
      targetId: teacherId,
      reason,
    });
  });

  res.json({ ok: true });
});

adminRouter.post('/teachers/:id/status', (req, res) => {
  const teacherId = Number(req.params.id);
  const newStatus = req.body?.status === 'active' ? 'active' : 'suspended';
  const canCreateClassrooms = req.body?.canCreateClassrooms;

  withTransaction(() => {
    db.prepare(`UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ? AND role = 'teacher'`).run(
      newStatus,
      teacherId,
    );
    if (typeof canCreateClassrooms === 'boolean') {
      db.prepare(`UPDATE teacher_profiles SET can_create_classrooms = ? WHERE user_id = ?`).run(
        canCreateClassrooms ? 1 : 0,
        teacherId,
      );
    }
    if (newStatus !== 'active') {
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(teacherId);
    }
    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: `teacher_status_${newStatus}`,
      targetType: 'teacher',
      targetId: teacherId,
    });
  });

  res.json({ ok: true });
});

adminRouter.post('/teachers/:id/classrooms', (req, res) => {
  const teacherId = Number(req.params.id);
  const classroomId = Number(req.body?.classroomId);
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';

  withTransaction(() => {
    db.prepare(`
      INSERT INTO teacher_classroom_assignments (teacher_id, classroom_id, status, assigned_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(teacher_id, classroom_id) DO UPDATE SET status = excluded.status, assigned_by = excluded.assigned_by
    `).run(teacherId, classroomId, status, req.user!.id);

    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: `teacher_classroom_${status}`,
      targetType: 'teacher',
      targetId: teacherId,
      classroomId,
    });
  });

  res.json({ ok: true });
});

adminRouter.delete('/teachers/:id/classrooms/:classroomId', (req, res) => {
  const teacherId = Number(req.params.id);
  const classroomId = Number(req.params.classroomId);

  db.prepare(`DELETE FROM teacher_classroom_assignments WHERE teacher_id = ? AND classroom_id = ?`).run(
    teacherId,
    classroomId,
  );

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'teacher_classroom_removed',
    targetType: 'teacher',
    targetId: teacherId,
    classroomId,
  });

  res.json({ ok: true });
});

adminRouter.get('/classrooms', (_req, res) => {
  const classrooms = db
    .prepare(`
      SELECT c.*, u.full_name AS createdByName,
             (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.classroom_id = c.id AND su.status = 'active') AS studentCount
      FROM classrooms c
      LEFT JOIN users u ON u.id = c.created_by
      ORDER BY c.id ASC
    `)
    .all();
  res.json({ classrooms });
});

adminRouter.post('/classrooms', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const nameAr = typeof req.body?.nameAr === 'string' ? req.body.nameAr.trim() : name;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const descriptionAr = typeof req.body?.descriptionAr === 'string' ? req.body.descriptionAr.trim() : description;
  const capacityTarget = Math.max(1, Math.min(500, Math.floor(Number(req.body?.capacityTarget) || 22)));
  const accentColor = typeof req.body?.accentColor === 'string' ? req.body.accentColor : '#65C9AE';
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (name.length < 2 || !slug) {
    res.status(400).json({ error: 'Valid classroom name is required', errorAr: 'اسم الفصل غير صالح' });
    return;
  }

  const dup = db.prepare(`SELECT id FROM classrooms WHERE slug = ? OR LOWER(name) = LOWER(?)`).get(slug, name);
  if (dup) {
    res.status(409).json({ error: 'Classroom already exists', errorAr: 'يوجد فصل بهذا الاسم مسبقاً' });
    return;
  }

  const insert = db
    .prepare(`
      INSERT INTO classrooms (slug, name, name_ar, description, description_ar, capacity_target, accent_color, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?)
    `)
    .run(slug, name, nameAr, description, descriptionAr, capacityTarget, accentColor, req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'classroom_created',
    targetType: 'classroom',
    targetId: Number(insert.lastInsertRowid),
    classroomId: Number(insert.lastInsertRowid),
    details: { name, slug },
  });

  res.status(201).json({ id: Number(insert.lastInsertRowid), slug });
});

adminRouter.put('/classrooms/:id', (req, res) => {
  const id = Number(req.params.id);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
  const nameAr = typeof req.body?.nameAr === 'string' ? req.body.nameAr.trim() : undefined;
  const capacityTarget = req.body?.capacityTarget ? Number(req.body.capacityTarget) : undefined;
  const status = typeof req.body?.status === 'string' ? req.body.status : undefined;

  const existing = db.prepare(`SELECT * FROM classrooms WHERE id = ?`).get(id) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
    return;
  }

  db.prepare(`
    UPDATE classrooms
    SET name = ?, name_ar = ?, capacity_target = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || existing.name,
    nameAr || existing.name_ar,
    capacityTarget || existing.capacity_target,
    status && ['approved', 'pending', 'archived'].includes(status) ? status : existing.status,
    id,
  );

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'classroom_updated',
    targetType: 'classroom',
    targetId: id,
    classroomId: id,
    details: { name, nameAr, status },
  });

  res.json({ ok: true });
});

adminRouter.put('/registration-settings', (req, res) => {
  const isOpen = Boolean(req.body?.isOpen);
  const startDate = typeof req.body?.startDate === 'string' && req.body.startDate ? req.body.startDate : null;
  const endDate = typeof req.body?.endDate === 'string' && req.body.endDate ? req.body.endDate : null;

  const value = { isOpen, startDate, endDate };
  db.prepare(`
    INSERT INTO system_settings (key, value_json, updated_by, updated_at)
    VALUES ('registration_settings', ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = datetime('now')
  `).run(JSON.stringify(value), req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'registration_settings_updated',
    targetType: 'system',
    targetId: 'registration_settings',
    details: value,
  });

  res.json({ ok: true, registrationSettings: value });
});

adminRouter.get('/invitation-codes', (_req, res) => {
  // Never return code_hash or plaintext codes
  const codes = db
    .prepare(`
      SELECT id, label, is_active AS isActive, max_uses AS maxUses, uses_count AS usesCount,
             expires_at AS expiresAt, created_at AS createdAt
      FROM teacher_invitation_codes
      ORDER BY created_at DESC
    `)
    .all();
  res.json({ codes });
});

adminRouter.post('/invitation-codes', (req, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : 'Faculty Invite';
  const customCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const maxUses = req.body?.maxUses ? Math.max(1, Math.floor(Number(req.body.maxUses))) : null;
  const expiresAt = typeof req.body?.expiresAt === 'string' && req.body.expiresAt ? req.body.expiresAt : null;

  const plainCode = customCode || `CC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  if (plainCode.length < 6) {
    res.status(400).json({ error: 'Invitation code must be at least 6 characters', errorAr: 'رمز الدعوة يجب أن يكون 6 أحرف على الأقل' });
    return;
  }

  const codeHash = hashPassword(plainCode);
  const insert = db
    .prepare(`
      INSERT INTO teacher_invitation_codes (code_hash, label, is_active, max_uses, expires_at, created_by)
      VALUES (?, ?, 1, ?, ?, ?)
    `)
    .run(codeHash, label, maxUses, expiresAt, req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'invitation_code_created',
    targetType: 'invitation_code',
    targetId: Number(insert.lastInsertRowid),
    details: { label, maxUses, expiresAt },
  });

  // Return plainCode ONCE upon creation so admin can copy and share it securely
  res.status(201).json({
    id: Number(insert.lastInsertRowid),
    plainCode,
    label,
    maxUses,
    expiresAt,
  });
});

adminRouter.patch('/invitation-codes/:id', (req, res) => {
  const id = Number(req.params.id);
  const isActive = req.body?.isActive ? 1 : 0;
  db.prepare(`UPDATE teacher_invitation_codes SET is_active = ? WHERE id = ?`).run(isActive, id);
  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: isActive ? 'invitation_code_activated' : 'invitation_code_deactivated',
    targetType: 'invitation_code',
    targetId: id,
  });
  res.json({ ok: true });
});

adminRouter.get('/admin-invitation-codes', (_req, res) => {
  const codes = db
    .prepare(`
      SELECT id, label, is_active AS isActive, max_uses AS maxUses, uses_count AS usesCount,
             expires_at AS expiresAt, created_at AS createdAt
      FROM admin_invitation_codes
      ORDER BY created_at DESC
    `)
    .all();
  res.json({ codes });
});

adminRouter.post('/admin-invitation-codes', (req, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : 'Admin Invite';
  const customCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const maxUses = req.body?.maxUses ? Math.max(1, Math.floor(Number(req.body.maxUses))) : 1;
  const expiresAt = typeof req.body?.expiresAt === 'string' && req.body.expiresAt ? req.body.expiresAt : null;

  const plainCode = customCode || `ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  if (plainCode.length < 8) {
    res.status(400).json({
      error: 'Admin invitation code must be at least 8 characters',
      errorAr: 'رمز دعوة الإدارة يجب أن يكون 8 أحرف على الأقل',
    });
    return;
  }

  const codeHash = hashPassword(plainCode);
  const insert = db
    .prepare(`
      INSERT INTO admin_invitation_codes (code_hash, label, is_active, max_uses, expires_at, created_by)
      VALUES (?, ?, 1, ?, ?, ?)
    `)
    .run(codeHash, label, maxUses, expiresAt, req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'admin_invitation_code_created',
    targetType: 'admin_invitation_code',
    targetId: Number(insert.lastInsertRowid),
    details: { label, maxUses, expiresAt },
  });

  res.status(201).json({
    id: Number(insert.lastInsertRowid),
    plainCode,
    label,
    maxUses,
    expiresAt,
  });
});

adminRouter.patch('/admin-invitation-codes/:id', (req, res) => {
  const id = Number(req.params.id);
  const isActive = req.body?.isActive ? 1 : 0;
  db.prepare(`UPDATE admin_invitation_codes SET is_active = ? WHERE id = ?`).run(isActive, id);
  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: isActive ? 'admin_invitation_code_activated' : 'admin_invitation_code_deactivated',
    targetType: 'admin_invitation_code',
    targetId: id,
  });
  res.json({ ok: true });
});

adminRouter.post('/transactions/adjust', (req, res) => {
  const currency = req.body?.currency === 'coins' ? 'coins' : 'points';
  const studentId = Number(req.body?.studentId);
  const direction = req.body?.direction === 'deduct' ? 'deduct' : 'add';
  const amount = Number(req.body?.amount);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';

  try {
    if (currency === 'coins') {
      const result = applyCoinsTransaction({
        studentId,
        amount,
        type: direction === 'deduct' ? 'deduct' : 'adjustment',
        reason: `[Admin Adjustment] ${reason}`,
        actorId: req.user!.id,
        actorRole: 'admin',
      });
      res.json(result);
    } else {
      const result = applyPointsTransaction({
        studentId,
        amount,
        type: direction === 'deduct' ? 'deduct' : 'adjustment',
        category: 'other',
        reason: `[Admin Adjustment] ${reason}`,
        actorId: req.user!.id,
        actorRole: 'admin',
      });
      res.json(result);
    }
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

adminRouter.get('/transactions', (req, res) => {
  const currency = req.query.currency === 'coins' ? 'coins' : 'points';
  if (currency === 'coins') {
    const items = db
      .prepare(`
        SELECT ct.*, su.full_name AS studentName, tu.full_name AS teacherName, c.name AS classroomName, c.name_ar AS classroomNameAr
        FROM coins_transactions ct
        JOIN users su ON su.id = ct.student_id
        JOIN users tu ON tu.id = ct.performed_by
        JOIN classrooms c ON c.id = ct.classroom_id
        ORDER BY ct.created_at DESC
        LIMIT 100
      `)
      .all();
    res.json({ items });
    return;
  }
  const items = db
    .prepare(`
      SELECT pt.*, su.full_name AS studentName, tu.full_name AS teacherName, c.name AS classroomName, c.name_ar AS classroomNameAr
      FROM points_transactions pt
      JOIN users su ON su.id = pt.student_id
      JOIN users tu ON tu.id = pt.performed_by
      JOIN classrooms c ON c.id = pt.classroom_id
      ORDER BY pt.created_at DESC
      LIMIT 100
    `)
    .all();
  res.json({ items });
});

adminRouter.post('/achievements/award', (req, res) => {
  const studentId = Number(req.body?.studentId);
  const achievementId = Number(req.body?.achievementId);
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  const ach = db.prepare(`SELECT * FROM achievements WHERE id = ?`).get(achievementId) as
    | { id: number; name_en: string; name_ar: string }
    | undefined;
  if (!ach) {
    res.status(404).json({ error: 'Achievement not found', errorAr: 'الإنجاز غير موجود' });
    return;
  }

  const inserted = db
    .prepare(`
      INSERT OR IGNORE INTO student_achievements (student_id, achievement_id, awarded_by, note)
      VALUES (?, ?, ?, ?)
    `)
    .run(studentId, achievementId, req.user!.id, note);

  const sp = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(studentId) as
    | { classroom_id: number }
    | undefined;

  if (inserted.changes > 0) {
    createNotification({
      userId: studentId,
      classroomId: sp?.classroom_id ?? null,
      type: 'achievement',
      titleEn: `Achievement Awarded: ${ach.name_en}`,
      titleAr: `وسام جديد: ${ach.name_ar}`,
      messageEn: note || `You were awarded "${ach.name_en}" by administration.`,
      messageAr: note || `تم منحك وسام "${ach.name_ar}" من الإدارة.`,
    });
    recordAuditLog({
      actorId: req.user!.id,
      actorRole: 'admin',
      action: 'achievement_manual_award',
      targetType: 'student',
      targetId: studentId,
      classroomId: sp?.classroom_id ?? null,
      reason: note,
      details: { achievementId, nameEn: ach.name_en },
    });
  }

  res.json({ ok: true, newlyAwarded: inserted.changes > 0 });
});

adminRouter.post('/achievements', (req, res) => {
  const nameEn = typeof req.body?.nameEn === 'string' ? req.body.nameEn.trim() : '';
  const nameAr = typeof req.body?.nameAr === 'string' ? req.body.nameAr.trim() : '';
  const descriptionEn = typeof req.body?.descriptionEn === 'string' ? req.body.descriptionEn.trim() : '';
  const descriptionAr = typeof req.body?.descriptionAr === 'string' ? req.body.descriptionAr.trim() : '';
  const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim() : 'award';
  const key = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (!nameEn || !nameAr) {
    res.status(400).json({ error: 'Arabic and English names are required', errorAr: 'الاسم بالعربية والإنجليزية مطلوب' });
    return;
  }

  const insert = db
    .prepare(`
      INSERT INTO achievements (key, name_en, name_ar, description_en, description_ar, icon, condition_type, condition_value, is_auto)
      VALUES (?, ?, ?, ?, ?, ?, 'manual', 0, 0)
    `)
    .run(key, nameEn, nameAr, descriptionEn || nameEn, descriptionAr || nameAr, icon);

  res.status(201).json({ id: Number(insert.lastInsertRowid), key });
});

adminRouter.put('/levels', (req, res) => {
  const levels = req.body?.levels;
  if (!Array.isArray(levels) || levels.length === 0) {
    res.status(400).json({ error: 'Invalid levels array', errorAr: 'بيانات المستويات غير صالحة' });
    return;
  }
  db.prepare(`
    INSERT INTO system_settings (key, value_json, updated_by, updated_at)
    VALUES ('level_thresholds', ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = datetime('now')
  `).run(JSON.stringify(levels), req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: 'admin',
    action: 'levels_updated',
    targetType: 'system',
    targetId: 'level_thresholds',
  });

  res.json({ ok: true });
});

adminRouter.get('/audit-logs', (req, res) => {
  const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
  const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';
  let logs = db
    .prepare(`
      SELECT al.*, u.full_name AS actorName, c.name AS classroomName
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_id
      LEFT JOIN classrooms c ON c.id = al.classroom_id
      ORDER BY al.created_at DESC
      LIMIT 150
    `)
    .all() as Array<Record<string, any>>;

  if (action) logs = logs.filter((l) => String(l.action).includes(action));
  if (role) logs = logs.filter((l) => l.actor_role === role);

  res.json({ logs });
});

adminRouter.get('/reports', (req, res) => {
  const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' && req.query.to ? `${req.query.to} 23:59:59` : '2999-12-31 23:59:59';

  const ranked = computeRankedStudents();
  const classrooms = db
    .prepare(`SELECT id, slug, name, name_ar AS nameAr, accent_color AS accentColor FROM classrooms WHERE status = 'approved' ORDER BY id ASC`)
    .all() as Array<{ id: number; slug: string; name: string; nameAr: string; accentColor: string }>;

  const classroomComparison = classrooms.map((c) => {
    const classStudents = ranked.filter((s) => s.classroomId === c.id);
    const periodPoints = (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM points_transactions WHERE classroom_id = ? AND created_at BETWEEN ? AND ?`)
        .get(c.id, from, to) as { total: number }
    ).total;
    const periodCoins = (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM coins_transactions WHERE classroom_id = ? AND created_at BETWEEN ? AND ?`)
        .get(c.id, from, to) as { total: number }
    ).total;
    return {
      ...c,
      students: classStudents.length,
      totalPoints: classStudents.reduce((s, x) => s + x.points, 0),
      totalCoins: classStudents.reduce((s, x) => s + x.coins, 0),
      periodPoints,
      periodCoins,
      achievements: classStudents.reduce((s, x) => s + x.achievementsCount, 0),
    };
  });

  const committeeStats = db
    .prepare(`
      SELECT cm.key, cm.name_en AS nameEn, cm.name_ar AS nameAr,
             COUNT(CASE WHEN u.status = 'active' THEN 1 END) AS membersCount,
             COALESCE(SUM(CASE WHEN u.status = 'active' THEN sp.points ELSE 0 END), 0) AS totalPoints
      FROM committees cm
      LEFT JOIN student_profiles sp ON sp.approved_committee_id = cm.id
      LEFT JOIN users u ON u.id = sp.user_id
      GROUP BY cm.id
      ORDER BY totalPoints DESC
    `)
    .all();

  const mostActiveStudents = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, c.name AS classroomName, c.name_ar AS classroomNameAr,
             COUNT(pt.id) AS transactionsCount, COALESCE(SUM(CASE WHEN pt.amount > 0 THEN pt.amount ELSE 0 END), 0) AS gainedPoints
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN classrooms c ON c.id = sp.classroom_id
      LEFT JOIN points_transactions pt ON pt.student_id = u.id AND pt.created_at BETWEEN ? AND ?
      WHERE u.role = 'student' AND u.status = 'active'
      GROUP BY u.id
      ORDER BY transactionsCount DESC, gainedPoints DESC
      LIMIT 10
    `)
    .all(from, to);

  const challengeStats = db
    .prepare(`
      SELECT ch.id, ch.title_en AS titleEn, ch.title_ar AS titleAr, ch.status,
             COUNT(cp.id) AS participantsCount,
             SUM(CASE WHEN cp.status = 'completed' THEN 1 ELSE 0 END) AS completedCount
      FROM challenges ch
      LEFT JOIN challenge_participations cp ON cp.challenge_id = ch.id
      GROUP BY ch.id
      ORDER BY ch.created_at DESC
    `)
    .all();

  res.json({
    classroomComparison,
    committeeStats,
    topPerformers: ranked.slice(0, 10),
    mostActiveStudents,
    challengeStats,
  });
});

adminRouter.get('/reports/export.csv', (_req, res) => {
  const ranked = computeRankedStudents();
  const header = ['Rank', 'Full Name', 'Classroom', 'Position', 'Committee', 'Level', 'Points', 'Coins', 'Achievements'];
  const lines = [header.join(',')];

  for (const s of ranked) {
    const row = [
      s.rank,
      `"${String(s.fullName).replace(/"/g, '""')}"`,
      `"${String(s.classroomName).replace(/"/g, '""')}"`,
      `"${String(s.positionNameEn || 'None').replace(/"/g, '""')}"`,
      `"${String(s.committeeNameEn || 'None').replace(/"/g, '""')}"`,
      `"${String(s.levelNameEn).replace(/"/g, '""')}"`,
      s.points,
      s.coins,
      s.achievementsCount,
    ];
    lines.push(row.join(','));
  }

  // UTF-8 BOM for proper Arabic character support in Microsoft Excel
  const csv = '\uFEFF' + lines.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="class-champions-report.csv"');
  res.send(csv);
});

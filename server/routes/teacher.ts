import { Router } from 'express';
import { db, withTransaction } from '../db.ts';
import {
  getTeacherAssignedClassroomIds,
  recordAuditLog,
  requireRole,
  verifyTeacherClassroomAccess,
} from '../security.ts';
import {
  applyCoinsTransaction,
  applyPointsTransaction,
  computeRankedStudents,
  createNotification,
} from '../services/gamificationService.ts';

export const teacherRouter = Router();

teacherRouter.use(requireRole('teacher', 'admin'));

function canAccessClassroom(userId: number, role: string, classroomId: number): boolean {
  if (role === 'admin') return true;
  return verifyTeacherClassroomAccess(userId, classroomId);
}

function getAuthorizedClassroomIds(userId: number, role: string): number[] {
  if (role === 'admin') {
    const rows = db.prepare(`SELECT id FROM classrooms WHERE status = 'approved'`).all() as { id: number }[];
    return rows.map((r) => r.id);
  }
  return getTeacherAssignedClassroomIds(userId);
}

teacherRouter.get('/dashboard', (req, res) => {
  const userId = req.user!.id;
  const role = req.user!.role;
  const classroomIds = getAuthorizedClassroomIds(userId, role);

  if (classroomIds.length === 0) {
    res.json({
      assignedClassrooms: [],
      studentsCount: 0,
      pendingPositionRequests: [],
      recentTransactions: [],
      recentActivities: [],
      challenges: [],
      canCreateClassrooms: false,
    });
    return;
  }

  const placeholders = classroomIds.map(() => '?').join(',');
  const assignedClassrooms = db
    .prepare(`
      SELECT c.id, c.slug, c.name, c.name_ar AS nameAr, c.capacity_target AS capacityTarget, c.accent_color AS accentColor,
             (SELECT COUNT(*) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS studentCount,
             (SELECT COALESCE(SUM(sp.points), 0) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS totalPoints,
             (SELECT COALESCE(SUM(sp.coins), 0) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS totalCoins
      FROM classrooms c
      WHERE c.id IN (${placeholders}) AND c.status = 'approved'
      ORDER BY c.id ASC
    `)
    .all(...classroomIds);

  const pendingPositionRequests = db
    .prepare(`
      SELECT pr.id, pr.student_id AS studentId, su.full_name AS studentName,
             pr.classroom_id AS classroomId, c.name AS classroomName, c.name_ar AS classroomNameAr,
             p.id AS positionId, p.key AS positionKey, p.name_en AS positionNameEn, p.name_ar AS positionNameAr, p.is_exclusive AS isExclusive,
             cm.id AS committeeId, cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr,
             pr.created_at AS createdAt
      FROM position_requests pr
      JOIN users su ON su.id = pr.student_id
      JOIN classrooms c ON c.id = pr.classroom_id
      JOIN positions p ON p.id = pr.position_id
      LEFT JOIN committees cm ON cm.id = pr.committee_id
      WHERE pr.classroom_id IN (${placeholders}) AND pr.status = 'pending' AND su.status = 'active'
      ORDER BY pr.created_at ASC
    `)
    .all(...classroomIds);

  const recentTransactions = db
    .prepare(`
      SELECT pt.id, pt.student_id AS studentId, su.full_name AS studentName,
             c.name AS classroomName, c.name_ar AS classroomNameAr,
             pt.amount, pt.type, pt.category, pt.reason, pt.previous_balance AS previousBalance, pt.new_balance AS newBalance,
             pt.created_at AS createdAt, tu.full_name AS teacherName
      FROM points_transactions pt
      JOIN users su ON su.id = pt.student_id
      JOIN users tu ON tu.id = pt.performed_by
      JOIN classrooms c ON c.id = pt.classroom_id
      WHERE pt.classroom_id IN (${placeholders})
      ORDER BY pt.created_at DESC
      LIMIT 20
    `)
    .all(...classroomIds);

  const recentActivities = db
    .prepare(`
      SELECT ca.id, ca.classroom_id AS classroomId, c.name AS classroomName, c.name_ar AS classroomNameAr,
             ca.title_en AS titleEn, ca.title_ar AS titleAr, ca.description_en AS descriptionEn, ca.description_ar AS descriptionAr,
             ca.activity_date AS activityDate
      FROM classroom_activities ca
      JOIN classrooms c ON c.id = ca.classroom_id
      WHERE ca.classroom_id IN (${placeholders})
      ORDER BY ca.created_at DESC
      LIMIT 15
    `)
    .all(...classroomIds);

  const challenges = db
    .prepare(`
      SELECT ch.id, ch.title_en AS titleEn, ch.title_ar AS titleAr, ch.description_en AS descriptionEn, ch.description_ar AS descriptionAr,
             ch.classroom_id AS classroomId, c.name AS classroomName, c.name_ar AS classroomNameAr,
             ch.reward_points AS rewardPoints, ch.reward_coins AS rewardCoins, ch.status, ch.start_date AS startDate, ch.end_date AS endDate
      FROM challenges ch
      LEFT JOIN classrooms c ON c.id = ch.classroom_id
      WHERE ${role === 'admin' ? `(ch.classroom_id IS NULL OR ch.classroom_id IN (${placeholders}))` : `ch.classroom_id IN (${placeholders})`}
      ORDER BY ch.created_at DESC
    `)
    .all(...classroomIds);

  const tp = db
    .prepare(`SELECT can_create_classrooms AS canCreateClassrooms FROM teacher_profiles WHERE user_id = ?`)
    .get(userId) as { canCreateClassrooms: number } | undefined;

  res.json({
    assignedClassrooms,
    pendingPositionRequests,
    recentTransactions,
    recentActivities,
    challenges,
    canCreateClassrooms: role === 'admin' || tp?.canCreateClassrooms === 1,
  });
});

teacherRouter.get('/students', (req, res) => {
  const userId = req.user!.id;
  const role = req.user!.role;
  const classroomIds = getAuthorizedClassroomIds(userId, role);

  if (classroomIds.length === 0) {
    res.json({ items: [], total: 0, page: 1, pageSize: 25 });
    return;
  }

  const filterClassroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
  if (filterClassroomId !== null && !classroomIds.includes(filterClassroomId)) {
    res.status(403).json({
      error: 'You are not authorized to view students in this classroom',
      errorAr: 'غير مصرح لك بالوصول إلى طلاب هذا الفصل',
    });
    return;
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));

  const targetIds = filterClassroomId !== null ? [filterClassroomId] : classroomIds;
  let all = targetIds.flatMap((cid) => computeRankedStudents(cid));

  if (search) {
    all = all.filter((s) => s.fullName.toLowerCase().includes(search));
  }

  all.sort((a, b) => b.points - a.points || a.fullName.localeCompare(b.fullName));

  res.json({
    total: all.length,
    page,
    pageSize,
    items: all.slice((page - 1) * pageSize, page * pageSize),
  });
});

teacherRouter.get('/students/:id', (req, res) => {
  const studentId = Number(req.params.id);
  const student = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.status, u.avatar_seed AS avatarSeed, u.created_at AS createdAt,
             sp.classroom_id AS classroomId, c.slug AS classroomSlug, c.name AS classroomName, c.name_ar AS classroomNameAr,
             sp.points, sp.coins, sp.level_key AS levelKey, sp.bio,
             p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
             cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN classrooms c ON c.id = sp.classroom_id
      LEFT JOIN positions p ON p.id = sp.approved_position_id
      LEFT JOIN committees cm ON cm.id = sp.approved_committee_id
      WHERE u.id = ? AND u.role = 'student'
    `)
    .get(studentId) as Record<string, any> | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  if (!canAccessClassroom(req.user!.id, req.user!.role, student.classroomId)) {
    res.status(403).json({
      error: 'You do not have permission to view this student classroom',
      errorAr: 'ليس لديك صلاحية للوصول إلى فصل هذا الطالب',
    });
    return;
  }

  const pointsHistory = db
    .prepare(`
      SELECT pt.id, pt.amount, pt.type, pt.category, pt.reason, pt.previous_balance AS previousBalance,
             pt.new_balance AS newBalance, pt.created_at AS createdAt, tu.full_name AS teacherName
      FROM points_transactions pt
      JOIN users tu ON tu.id = pt.performed_by
      WHERE pt.student_id = ?
      ORDER BY pt.created_at DESC
      LIMIT 40
    `)
    .all(studentId);

  const coinsHistory = db
    .prepare(`
      SELECT ct.id, ct.amount, ct.type, ct.reason, ct.previous_balance AS previousBalance,
             ct.new_balance AS newBalance, ct.created_at AS createdAt, tu.full_name AS teacherName
      FROM coins_transactions ct
      JOIN users tu ON tu.id = ct.performed_by
      WHERE ct.student_id = ?
      ORDER BY ct.created_at DESC
      LIMIT 40
    `)
    .all(studentId);

  const achievements = db
    .prepare(`
      SELECT a.key, a.name_en AS nameEn, a.name_ar AS nameAr, a.icon, sa.earned_at AS earnedAt
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      WHERE sa.student_id = ?
      ORDER BY sa.earned_at DESC
    `)
    .all(studentId);

  res.json({ student, pointsHistory, coinsHistory, achievements });
});

teacherRouter.post('/points', (req, res) => {
  const studentId = Number(req.body?.studentId);
  const amount = Number(req.body?.amount);
  const type = req.body?.type === 'deduct' ? 'deduct' : 'add';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'other';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const idempotencyKey =
    (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key']) ||
    (typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : null);

  const studentRow = db
    .prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`)
    .get(studentId) as { classroom_id: number } | undefined;

  if (!studentRow) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  if (!canAccessClassroom(req.user!.id, req.user!.role, studentRow.classroom_id)) {
    res.status(403).json({
      error: 'You are not assigned to manage this student classroom',
      errorAr: 'لست مخولاً بإدارة فصل هذا الطالب',
    });
    return;
  }

  try {
    const result = applyPointsTransaction({
      studentId,
      amount,
      type,
      category,
      reason,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      idempotencyKey,
    });
    res.json(result);
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

teacherRouter.post('/coins', (req, res) => {
  const studentId = Number(req.body?.studentId);
  const amount = Number(req.body?.amount);
  const type = req.body?.type === 'deduct' ? 'deduct' : 'award';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const idempotencyKey =
    (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key']) ||
    (typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : null);

  const studentRow = db
    .prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`)
    .get(studentId) as { classroom_id: number } | undefined;

  if (!studentRow) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  if (!canAccessClassroom(req.user!.id, req.user!.role, studentRow.classroom_id)) {
    res.status(403).json({
      error: 'You are not assigned to manage this student classroom',
      errorAr: 'لست مخولاً بإدارة فصل هذا الطالب',
    });
    return;
  }

  try {
    const result = applyCoinsTransaction({
      studentId,
      amount,
      type,
      reason,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      idempotencyKey,
    });
    res.json(result);
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

teacherRouter.post('/position-requests/:id/review', (req, res) => {
  const requestId = Number(req.params.id);
  const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
  const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';

  try {
    withTransaction(() => {
      const reqRow = db
        .prepare(`
          SELECT pr.*, p.name_en, p.name_ar, p.is_exclusive
          FROM position_requests pr
          JOIN positions p ON p.id = pr.position_id
          WHERE pr.id = ?
        `)
        .get(requestId) as
        | {
            id: number;
            student_id: number;
            classroom_id: number;
            position_id: number;
            committee_id: number | null;
            status: string;
            name_en: string;
            name_ar: string;
            is_exclusive: number;
          }
        | undefined;

      if (!reqRow || reqRow.status !== 'pending') {
        throw Object.assign(new Error('Pending position request not found'), {
          statusCode: 404,
          errorAr: 'طلب المنصب غير موجود أو تمت مراجعته مسبقاً',
        });
      }

      if (!canAccessClassroom(req.user!.id, req.user!.role, reqRow.classroom_id)) {
        throw Object.assign(new Error('Not authorized for this classroom'), {
          statusCode: 403,
          errorAr: 'غير مصرح لك بإدارة مناصب هذا الفصل',
        });
      }

      if (decision === 'approved') {
        if (reqRow.is_exclusive === 1) {
          // Enforce exclusive position per classroom: clear previous holder if replacing
          db.prepare(`
            UPDATE student_profiles
            SET approved_position_id = NULL, approved_committee_id = NULL
            WHERE classroom_id = ? AND approved_position_id = ? AND user_id != ?
          `).run(reqRow.classroom_id, reqRow.position_id, reqRow.student_id);
        }

        db.prepare(`
          UPDATE student_profiles
          SET approved_position_id = ?, approved_committee_id = ?
          WHERE user_id = ?
        `).run(reqRow.position_id, reqRow.committee_id, reqRow.student_id);
      }

      db.prepare(`
        UPDATE position_requests
        SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = datetime('now')
        WHERE id = ?
      `).run(decision, req.user!.id, reviewNote, requestId);

      createNotification({
        userId: reqRow.student_id,
        classroomId: reqRow.classroom_id,
        type: 'position_reviewed',
        titleEn: decision === 'approved' ? `Position Approved: ${reqRow.name_en}` : `Position Request Update`,
        titleAr: decision === 'approved' ? `تم اعتماد منصبك: ${reqRow.name_ar}` : `تحديث طلب المنصب`,
        messageEn:
          decision === 'approved'
            ? `You are now officially assigned as ${reqRow.name_en}.`
            : `Your request for ${reqRow.name_en} was not approved.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
        messageAr:
          decision === 'approved'
            ? `تم اعتماد تعيينك رسمياً في منصب ${reqRow.name_ar}.`
            : `لم يتم اعتماد طلبك لمنصب ${reqRow.name_ar}.${reviewNote ? ` ملاحظة: ${reviewNote}` : ''}`,
      });

      recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: `position_request_${decision}`,
        targetType: 'student',
        targetId: reqRow.student_id,
        classroomId: reqRow.classroom_id,
        reason: reviewNote,
        details: { positionId: reqRow.position_id, committeeId: reqRow.committee_id },
      });
    });

    res.json({ ok: true });
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

teacherRouter.post('/positions/assign', (req, res) => {
  const studentId = Number(req.body?.studentId);
  const positionKey = typeof req.body?.positionKey === 'string' ? req.body.positionKey.trim() : '';
  const committeeKey = typeof req.body?.committeeKey === 'string' ? req.body.committeeKey.trim() : '';

  const student = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(studentId) as
    | { classroom_id: number }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  if (!canAccessClassroom(req.user!.id, req.user!.role, student.classroom_id)) {
    res.status(403).json({ error: 'Unauthorized classroom', errorAr: 'غير مصرح لك بإدارة هذا الفصل' });
    return;
  }

  try {
    withTransaction(() => {
      if (!positionKey || positionKey === 'none') {
        db.prepare(`UPDATE student_profiles SET approved_position_id = NULL, approved_committee_id = NULL WHERE user_id = ?`).run(
          studentId,
        );
      } else {
        const pos = db.prepare(`SELECT id, key, name_en, name_ar, is_exclusive FROM positions WHERE key = ?`).get(positionKey) as
          | { id: number; key: string; name_en: string; name_ar: string; is_exclusive: number }
          | undefined;
        if (!pos) throw Object.assign(new Error('Invalid position'), { statusCode: 400, errorAr: 'المنصب غير صالح' });

        let commId: number | null = null;
        if (pos.key === 'reporter') {
          const comm = db.prepare(`SELECT id FROM committees WHERE key = ?`).get(committeeKey) as { id: number } | undefined;
          if (!comm) throw Object.assign(new Error('Committee required for Reporter'), { statusCode: 400, errorAr: 'اللجنة مطلوبة لمنصب مقرر' });
          commId = comm.id;
        }

        if (pos.is_exclusive === 1) {
          db.prepare(`
            UPDATE student_profiles
            SET approved_position_id = NULL, approved_committee_id = NULL
            WHERE classroom_id = ? AND approved_position_id = ? AND user_id != ?
          `).run(student.classroom_id, pos.id, studentId);
        }

        db.prepare(`UPDATE student_profiles SET approved_position_id = ?, approved_committee_id = ? WHERE user_id = ?`).run(
          pos.id,
          commId,
          studentId,
        );

        createNotification({
          userId: studentId,
          classroomId: student.classroom_id,
          type: 'position_assigned',
          titleEn: `New Classroom Position: ${pos.name_en}`,
          titleAr: `تعيين منصب صفي: ${pos.name_ar}`,
          messageEn: `You have been assigned to ${pos.name_en}.`,
          messageAr: `تم تعيينك في منصب ${pos.name_ar}.`,
        });
      }

      recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'position_assigned',
        targetType: 'student',
        targetId: studentId,
        classroomId: student.classroom_id,
        details: { positionKey, committeeKey },
      });
    });

    res.json({ ok: true });
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

teacherRouter.post('/activities', (req, res) => {
  const classroomId = Number(req.body?.classroomId);
  const titleEn = typeof req.body?.titleEn === 'string' ? req.body.titleEn.trim() : '';
  const titleAr = typeof req.body?.titleAr === 'string' ? req.body.titleAr.trim() : '';
  const descriptionEn = typeof req.body?.descriptionEn === 'string' ? req.body.descriptionEn.trim() : '';
  const descriptionAr = typeof req.body?.descriptionAr === 'string' ? req.body.descriptionAr.trim() : '';

  if (!canAccessClassroom(req.user!.id, req.user!.role, classroomId)) {
    res.status(403).json({ error: 'Unauthorized classroom', errorAr: 'غير مصرح لك بإدارة هذا الفصل' });
    return;
  }

  if (!titleEn && !titleAr) {
    res.status(400).json({ error: 'Activity title is required', errorAr: 'عنوان النشاط مطلوب' });
    return;
  }

  const finalEn = titleEn || titleAr;
  const finalAr = titleAr || titleEn;

  const insert = db
    .prepare(`
      INSERT INTO classroom_activities (classroom_id, title_en, title_ar, description_en, description_ar, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(classroomId, finalEn, finalAr, descriptionEn, descriptionAr, req.user!.id);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: req.user!.role,
    action: 'activity_created',
    targetType: 'classroom',
    targetId: classroomId,
    classroomId,
    details: { titleEn: finalEn, titleAr: finalAr },
  });

  res.status(201).json({ id: Number(insert.lastInsertRowid) });
});

teacherRouter.post('/challenges', (req, res) => {
  const classroomId = req.body?.classroomId ? Number(req.body.classroomId) : null;
  if (classroomId !== null && !canAccessClassroom(req.user!.id, req.user!.role, classroomId)) {
    res.status(403).json({ error: 'Unauthorized classroom', errorAr: 'غير مصرح لك بإدارة هذا الفصل' });
    return;
  }
  if (classroomId === null && req.user!.role !== 'admin') {
    res.status(403).json({
      error: 'Teachers must select an assigned classroom for challenges',
      errorAr: 'يجب على المعلم تحديد أحد الفصول المصرح له بها',
    });
    return;
  }

  const titleEn = typeof req.body?.titleEn === 'string' ? req.body.titleEn.trim() : '';
  const titleAr = typeof req.body?.titleAr === 'string' ? req.body.titleAr.trim() : '';
  const descriptionEn = typeof req.body?.descriptionEn === 'string' ? req.body.descriptionEn.trim() : '';
  const descriptionAr = typeof req.body?.descriptionAr === 'string' ? req.body.descriptionAr.trim() : '';
  const rewardPoints = Math.max(0, Math.min(500, Math.floor(Number(req.body?.rewardPoints) || 20)));
  const rewardCoins = Math.max(0, Math.min(500, Math.floor(Number(req.body?.rewardCoins) || 5)));
  const startDate = typeof req.body?.startDate === 'string' && req.body.startDate ? req.body.startDate : new Date().toISOString().slice(0, 10);
  const endDate = typeof req.body?.endDate === 'string' && req.body.endDate ? req.body.endDate : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  if (!titleEn && !titleAr) {
    res.status(400).json({ error: 'Challenge title is required', errorAr: 'عنوان التحدي مطلوب' });
    return;
  }

  const finalEn = titleEn || titleAr;
  const finalAr = titleAr || titleEn;

  const insert = db
    .prepare(`
      INSERT INTO challenges (title_en, title_ar, description_en, description_ar, classroom_id, reward_points, reward_coins, start_date, end_date, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
    `)
    .run(finalEn, finalAr, descriptionEn || finalEn, descriptionAr || finalAr, classroomId, rewardPoints, rewardCoins, startDate, endDate, req.user!.id);

  // Notify eligible students
  const students = (
    classroomId !== null
      ? db.prepare(`SELECT user_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = ? AND u.status = 'active'`).all(classroomId)
      : db.prepare(`SELECT user_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE u.status = 'active'`).all()
  ) as { user_id: number }[];

  for (const s of students) {
    createNotification({
      userId: s.user_id,
      classroomId,
      type: 'challenge_announced',
      titleEn: `New Challenge: ${finalEn}`,
      titleAr: `تحدي جديد: ${finalAr}`,
      messageEn: `Reward: +${rewardPoints} Points & +${rewardCoins} Coins`,
      messageAr: `المكافأة: +${rewardPoints} نقطة و +${rewardCoins} عملة`,
    });
  }

  res.status(201).json({ id: Number(insert.lastInsertRowid) });
});

teacherRouter.post('/challenges/:id/complete-student', (req, res) => {
  const challengeId = Number(req.params.id);
  const studentId = Number(req.body?.studentId);

  const student = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(studentId) as
    | { classroom_id: number }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }
  if (!canAccessClassroom(req.user!.id, req.user!.role, student.classroom_id)) {
    res.status(403).json({ error: 'Unauthorized classroom', errorAr: 'غير مصرح لك بإدارة هذا الفصل' });
    return;
  }

  const challenge = db.prepare(`SELECT * FROM challenges WHERE id = ?`).get(challengeId) as
    | { id: number; title_en: string; title_ar: string; classroom_id: number | null; reward_points: number; reward_coins: number; status: string }
    | undefined;
  if (!challenge || challenge.status !== 'active') {
    res.status(404).json({ error: 'Active challenge not found', errorAr: 'التحدي غير نشط' });
    return;
  }
  if (challenge.classroom_id !== null && challenge.classroom_id !== student.classroom_id) {
    res.status(403).json({ error: 'Student is not eligible for this classroom challenge', errorAr: 'الطالب غير مؤهل لهذا التحدي' });
    return;
  }

  try {
    // Atomic duplicate reward prevention
    const alreadyRewarded = db
      .prepare(`SELECT rewarded FROM challenge_participations WHERE challenge_id = ? AND student_id = ?`)
      .get(challengeId, studentId) as { rewarded: number } | undefined;

    if (alreadyRewarded?.rewarded === 1) {
      res.status(409).json({
        error: 'Challenge reward has already been processed for this student',
        errorAr: 'تم صرف مكافأة هذا التحدي لهذا الطالب مسبقاً',
      });
      return;
    }

    withTransaction(() => {
      db.prepare(`
        INSERT INTO challenge_participations (challenge_id, student_id, status, rewarded, completed_by, completed_at)
        VALUES (?, ?, 'completed', 1, ?, datetime('now'))
        ON CONFLICT(challenge_id, student_id) DO UPDATE SET
          status = 'completed',
          rewarded = 1,
          completed_by = excluded.completed_by,
          completed_at = datetime('now')
      `).run(challengeId, studentId, req.user!.id);
    });

    if (challenge.reward_points > 0) {
      applyPointsTransaction({
        studentId,
        amount: challenge.reward_points,
        type: 'challenge_reward',
        category: 'teamwork',
        reason: `Completed challenge: ${challenge.title_en}`,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        idempotencyKey: `challenge_pts_${challengeId}_${studentId}`,
      });
    }

    if (challenge.reward_coins > 0) {
      applyCoinsTransaction({
        studentId,
        amount: challenge.reward_coins,
        type: 'challenge_reward',
        reason: `Completed challenge: ${challenge.title_en}`,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        idempotencyKey: `challenge_coins_${challengeId}_${studentId}`,
      });
    }

    res.json({ ok: true });
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message, errorAr: err.errorAr || err.message });
  }
});

teacherRouter.post('/classrooms', (req, res) => {
  const userId = req.user!.id;
  const role = req.user!.role;
  const tp = db
    .prepare(`SELECT can_create_classrooms AS canCreateClassrooms FROM teacher_profiles WHERE user_id = ?`)
    .get(userId) as { canCreateClassrooms: number } | undefined;

  if (role !== 'admin' && tp?.canCreateClassrooms !== 1) {
    res.status(403).json({
      error: 'You do not have permission to create new classrooms. Request administrator authorization.',
      errorAr: 'ليس لديك صلاحية إنشاء فصول جديدة. يرجى طلب التفويض من الإدارة.',
    });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const nameAr = typeof req.body?.nameAr === 'string' ? req.body.nameAr.trim() : name;
  const capacityTarget = Math.max(1, Math.min(200, Math.floor(Number(req.body?.capacityTarget) || 22)));
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (name.length < 2 || !slug) {
    res.status(400).json({ error: 'Valid classroom name is required', errorAr: 'اسم الفصل مطلوب' });
    return;
  }

  const duplicate = db.prepare(`SELECT id FROM classrooms WHERE slug = ? OR LOWER(name) = LOWER(?)`).get(slug, name);
  if (duplicate) {
    res.status(409).json({ error: 'Classroom already exists', errorAr: 'يوجد فصل بهذا الاسم مسبقاً' });
    return;
  }

  // Admin-created classrooms are approved immediately; teacher-created classrooms require admin approval unless admin
  const initialStatus = role === 'admin' ? 'approved' : 'pending';

  const insert = withTransaction(() => {
    const resInsert = db
      .prepare(`
        INSERT INTO classrooms (slug, name, name_ar, capacity_target, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(slug, name, nameAr, capacityTarget, initialStatus, userId);
    const classroomId = Number(resInsert.lastInsertRowid);

    if (role === 'teacher') {
      db.prepare(`
        INSERT OR IGNORE INTO teacher_classroom_assignments (teacher_id, classroom_id, status, assigned_by)
        VALUES (?, ?, 'active', ?)
      `).run(userId, classroomId, userId);
    }

    recordAuditLog({
      actorId: userId,
      actorRole: role,
      action: 'classroom_created',
      targetType: 'classroom',
      targetId: classroomId,
      classroomId,
      details: { name, slug, status: initialStatus },
    });

    return classroomId;
  });

  res.status(201).json({ id: insert, slug, status: initialStatus });
});

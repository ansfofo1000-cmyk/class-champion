import { Router } from 'express';
import { db, withTransaction } from '../db.ts';
import { recordAuditLog, requireRole } from '../security.ts';
import {
  computeRankedStudents,
  createNotification,
  getLevelThresholds,
} from '../services/gamificationService.ts';
import { calculateLevelProgress } from '../../src/shared/gamification.ts';

export const studentRouter = Router();

studentRouter.use(requireRole('student'));

studentRouter.get('/dashboard', (req, res) => {
  const userId = req.user!.id;
  const profile = db
    .prepare(`
      SELECT
        u.id, u.full_name AS fullName, u.email, u.avatar_seed AS avatarSeed, u.created_at AS createdAt,
        sp.classroom_id AS classroomId, sp.points, sp.coins, sp.level_key AS levelKey, sp.bio, sp.joined_at AS joinedAt,
        c.slug AS classroomSlug, c.name AS classroomName, c.name_ar AS classroomNameAr, c.accent_color AS accentColor,
        p.key AS positionKey, p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
        cm.key AS committeeKey, cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
      FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN classrooms c ON c.id = sp.classroom_id
      LEFT JOIN positions p ON p.id = sp.approved_position_id
      LEFT JOIN committees cm ON cm.id = sp.approved_committee_id
      WHERE u.id = ?
    `)
    .get(userId) as Record<string, any> | undefined;

  if (!profile) {
    res.status(404).json({ error: 'Student profile not found', errorAr: 'ملف الطالب غير موجود' });
    return;
  }

  const levels = getLevelThresholds();
  const levelProgress = calculateLevelProgress(profile.points, levels);

  const classroomRanked = computeRankedStudents(profile.classroomId);
  const overallRanked = computeRankedStudents();
  const classroomRank = classroomRanked.find((s) => s.id === userId)?.rank ?? null;
  const overallRank = overallRanked.find((s) => s.id === userId)?.rank ?? null;

  const earnedAchievements = db
    .prepare(`
      SELECT a.id, a.key, a.name_en AS nameEn, a.name_ar AS nameAr, a.description_en AS descriptionEn, a.description_ar AS descriptionAr,
             a.icon, sa.earned_at AS earnedAt, sa.note, au.full_name AS awardedByName
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      LEFT JOIN users au ON au.id = sa.awarded_by
      WHERE sa.student_id = ?
      ORDER BY sa.earned_at DESC
    `)
    .all(userId);

  const pointsHistory = db
    .prepare(`
      SELECT pt.id, pt.amount, pt.type, pt.category, pt.reason, pt.previous_balance AS previousBalance,
             pt.new_balance AS newBalance, pt.created_at AS createdAt, tu.full_name AS teacherName
      FROM points_transactions pt
      JOIN users tu ON tu.id = pt.performed_by
      WHERE pt.student_id = ?
      ORDER BY pt.created_at DESC
      LIMIT 50
    `)
    .all(userId);

  const coinsHistory = db
    .prepare(`
      SELECT ct.id, ct.amount, ct.type, ct.reason, ct.previous_balance AS previousBalance,
             ct.new_balance AS newBalance, ct.created_at AS createdAt, tu.full_name AS teacherName
      FROM coins_transactions ct
      JOIN users tu ON tu.id = ct.performed_by
      WHERE ct.student_id = ?
      ORDER BY ct.created_at DESC
      LIMIT 50
    `)
    .all(userId);

  const positionRequests = db
    .prepare(`
      SELECT pr.id, pr.status, pr.review_note AS reviewNote, pr.created_at AS createdAt, pr.reviewed_at AS reviewedAt,
             p.key AS positionKey, p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
             cm.key AS committeeKey, cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
      FROM position_requests pr
      JOIN positions p ON p.id = pr.position_id
      LEFT JOIN committees cm ON cm.id = pr.committee_id
      WHERE pr.student_id = ?
      ORDER BY pr.created_at DESC
      LIMIT 10
    `)
    .all(userId);

  const challenges = db
    .prepare(`
      SELECT ch.id, ch.title_en AS titleEn, ch.title_ar AS titleAr, ch.description_en AS descriptionEn, ch.description_ar AS descriptionAr,
             ch.target_points AS targetPoints, ch.reward_points AS rewardPoints, ch.reward_coins AS rewardCoins,
             ch.start_date AS startDate, ch.end_date AS endDate, ch.status,
             cp.status AS participationStatus, cp.rewarded
      FROM challenges ch
      LEFT JOIN challenge_participations cp ON cp.challenge_id = ch.id AND cp.student_id = ?
      WHERE ch.status = 'active' AND ch.classroom_id = ?
      ORDER BY ch.created_at DESC
    `)
    .all(userId, profile.classroomId);

  const recentActivities = db
    .prepare(`
      SELECT ca.id, ca.title_en AS titleEn, ca.title_ar AS titleAr, ca.description_en AS descriptionEn, ca.description_ar AS descriptionAr,
             ca.activity_date AS activityDate, u.full_name AS authorName
      FROM classroom_activities ca
      LEFT JOIN users u ON u.id = ca.created_by
      WHERE ca.classroom_id = ?
      ORDER BY ca.created_at DESC
      LIMIT 10
    `)
    .all(profile.classroomId);

  const notifications = db
    .prepare(`
      SELECT id, classroom_id AS classroomId, type, title_en AS titleEn, title_ar AS titleAr, message_en AS messageEn, message_ar AS messageAr,
             is_read AS isRead, created_at AS createdAt
      FROM notifications
      WHERE user_id = ? AND (classroom_id IS NULL OR classroom_id = ?)
      ORDER BY created_at DESC
      LIMIT 40
    `)
    .all(userId, profile.classroomId);

  const unreadCount = (
    db
      .prepare(`SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0 AND (classroom_id IS NULL OR classroom_id = ?)`)
      .get(userId, profile.classroomId) as {
      count: number;
    }
  ).count;

  res.json({
    profile,
    levelProgress,
    classroomRank,
    classroomTotal: classroomRanked.length,
    overallRank,
    overallTotal: overallRanked.length,
    earnedAchievements,
    pointsHistory,
    coinsHistory,
    positionRequests,
    challenges,
    recentActivities,
    notifications,
    unreadCount,
  });
});

studentRouter.put('/profile', (req, res) => {
  const userId = req.user!.id;
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 280) : '';
  const avatarSeed = typeof req.body?.avatarSeed === 'string' ? req.body.avatarSeed.trim() : 'mint';
  const allowedSeeds = new Set(['mint', 'blue', 'gold', 'purple', 'rose', 'emerald']);
  const safeSeed = allowedSeeds.has(avatarSeed) ? avatarSeed : 'mint';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters', errorAr: 'الاسم الكامل يجب أن لا يقل عن حرفين' });
    return;
  }

  withTransaction(() => {
    db.prepare(`UPDATE users SET full_name = ?, avatar_seed = ?, updated_at = datetime('now') WHERE id = ?`).run(
      fullName,
      safeSeed,
      userId,
    );
    db.prepare(`UPDATE student_profiles SET bio = ? WHERE user_id = ?`).run(bio, userId);
    recordAuditLog({
      actorId: userId,
      actorRole: 'student',
      action: 'student_profile_updated',
      targetType: 'user',
      targetId: userId,
    });
  });

  res.json({ ok: true });
});

studentRouter.post('/position-request', (req, res) => {
  const userId = req.user!.id;
  const positionKey = typeof req.body?.positionKey === 'string' ? req.body.positionKey.trim() : '';
  const committeeKey = typeof req.body?.committeeKey === 'string' ? req.body.committeeKey.trim() : '';

  const sp = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(userId) as
    | { classroom_id: number }
    | undefined;
  if (!sp) {
    res.status(404).json({ error: 'Student profile not found', errorAr: 'ملف الطالب غير موجود' });
    return;
  }

  const pos = db.prepare(`SELECT id, key FROM positions WHERE key = ?`).get(positionKey) as
    | { id: number; key: string }
    | undefined;
  if (!pos) {
    res.status(400).json({ error: 'Invalid position', errorAr: 'المنصب غير صالح' });
    return;
  }

  let committeeId: number | null = null;
  if (pos.key === 'reporter') {
    const comm = db.prepare(`SELECT id FROM committees WHERE key = ?`).get(committeeKey) as
      | { id: number }
      | undefined;
    if (!comm) {
      res.status(400).json({ error: 'Please select a committee for Reporter', errorAr: 'يرجى اختيار اللجنة لمنصب المقرر' });
      return;
    }
    committeeId = comm.id;
  }

  const existingPending = db
    .prepare(`SELECT id FROM position_requests WHERE student_id = ? AND status = 'pending'`)
    .get(userId);
  if (existingPending) {
    res.status(409).json({
      error: 'You already have a pending position request',
      errorAr: 'لديك طلب منصب قيد المراجعة بالفعل',
    });
    return;
  }

  const insert = db
    .prepare(`
      INSERT INTO position_requests (student_id, classroom_id, position_id, committee_id, status)
      VALUES (?, ?, ?, ?, 'pending')
    `)
    .run(userId, sp.classroom_id, pos.id, committeeId);

  createNotification({
    userId,
    classroomId: sp.classroom_id,
    type: 'position_request',
    titleEn: 'Position Request Submitted',
    titleAr: 'تم إرسال طلب المنصب',
    messageEn: 'Your leadership position request is awaiting teacher or administrator approval.',
    messageAr: 'طلب الترشح للمنصب قيد مراجعة المعلم أو الإدارة.',
  });

  res.status(201).json({ id: Number(insert.lastInsertRowid), status: 'pending' });
});

studentRouter.post('/challenges/:id/join', (req, res) => {
  const userId = req.user!.id;
  const challengeId = Number(req.params.id);

  const sp = db.prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`).get(userId) as
    | { classroom_id: number }
    | undefined;
  if (!sp) {
    res.status(404).json({ error: 'Student not found', errorAr: 'الطالب غير موجود' });
    return;
  }

  const challenge = db
    .prepare(`SELECT id, classroom_id, status FROM challenges WHERE id = ?`)
    .get(challengeId) as { id: number; classroom_id: number | null; status: string } | undefined;

  if (!challenge || challenge.status !== 'active') {
    res.status(404).json({ error: 'Active challenge not found', errorAr: 'التحدي غير متاح حالياً' });
    return;
  }

  if (challenge.classroom_id !== null && challenge.classroom_id !== sp.classroom_id) {
    res.status(403).json({ error: 'This challenge is for another classroom', errorAr: 'هذا التحدي مخصص لفصل آخر' });
    return;
  }

  db.prepare(`
    INSERT OR IGNORE INTO challenge_participations (challenge_id, student_id, status)
    VALUES (?, ?, 'joined')
  `).run(challengeId, userId);

  res.json({ ok: true });
});

studentRouter.get('/notifications', (req, res) => {
  const notifications = db
    .prepare(`
      SELECT id, type, title_en AS titleEn, title_ar AS titleAr, message_en AS messageEn, message_ar AS messageAr,
             is_read AS isRead, created_at AS createdAt
      FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 60
    `)
    .all(req.user!.id);
  res.json({ notifications });
});

studentRouter.post('/notifications/:id/read', (req, res) => {
  const notifId = Number(req.params.id);
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(notifId, req.user!.id);
  res.json({ ok: true });
});

studentRouter.post('/notifications/read-all', (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  res.json({ ok: true });
});

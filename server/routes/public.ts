import { Router, type Request } from 'express';
import { db } from '../db.ts';
import {
  getTeacherAssignedClassroomIds,
  requireAuth,
  verifyTeacherClassroomAccess,
} from '../security.ts';
import {
  computeRankedStudents,
  getClassroomAnalytics,
  getLevelThresholds,
} from '../services/gamificationService.ts';
import { calculateLevelProgress } from '../../src/shared/gamification.ts';

export const publicRouter = Router();

function getStudentClassroomId(userId: number): number | null {
  const row = db
    .prepare(`SELECT classroom_id FROM student_profiles WHERE user_id = ?`)
    .get(userId) as { classroom_id: number } | undefined;
  return row ? row.classroom_id : null;
}

function assertClassroomPermission(
  req: Request,
  classroomId: number,
): { allowed: true } | { allowed: false; status: number; error: string; errorAr: string } {
  if (!req.user) {
    return {
      allowed: false,
      status: 401,
      error: 'Authentication required to view classroom dashboard',
      errorAr: 'يجب تسجيل الدخول أولاً لعرض لوحة الفصل',
    };
  }
  if (req.user.role === 'teacher' && req.user.status !== 'active') {
    return {
      allowed: false,
      status: 403,
      error: 'Teacher account is pending administrator approval',
      errorAr: 'حساب المعلم قيد انتظار موافقة الإدارة',
    };
  }
  if (req.user.status !== 'active') {
    return {
      allowed: false,
      status: 403,
      error: 'Account is not active',
      errorAr: 'الحساب غير نشط حالياً',
    };
  }
  if (req.user.role === 'admin') {
    return { allowed: true };
  }
  if (req.user.role === 'teacher') {
    if (verifyTeacherClassroomAccess(req.user.id, classroomId)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      status: 403,
      error: 'You are not assigned to access this classroom',
      errorAr: 'غير مصرح لك بالوصول إلى لوحة هذا الفصل',
    };
  }
  // Student: strictly enrolled classroom only
  const enrolledId = getStudentClassroomId(req.user.id);
  if (enrolledId === classroomId) {
    return { allowed: true };
  }
  return {
    allowed: false,
    status: 403,
    error: 'Students can only access their own enrolled classroom dashboard',
    errorAr: 'يمكنك فقط الدخول إلى لوحة الفصل المسجل به',
  };
}

publicRouter.get('/overview', (req, res) => {
  const classrooms = db
    .prepare(`
      SELECT id, slug, name, name_ar AS nameAr, description, description_ar AS descriptionAr,
             capacity_target AS capacityTarget, accent_color AS accentColor, crest_image AS crestImage
      FROM classrooms
      WHERE status = 'approved'
      ORDER BY id ASC
    `)
    .all() as Array<{
    id: number;
    slug: string;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    capacityTarget: number;
    accentColor: string;
    crestImage: string;
  }>;

  const rankedAll = computeRankedStudents();

  const user = req.user;
  const studentClassroomId = user?.role === 'student' ? getStudentClassroomId(user.id) : null;
  const teacherClassroomIds =
    user?.role === 'teacher' && user.status === 'active'
      ? new Set(getTeacherAssignedClassroomIds(user.id))
      : null;

  const classroomStats = classrooms.map((c) => {
    const studentsInClass = rankedAll.filter((s) => s.classroomId === c.id);
    const totalPoints = studentsInClass.reduce((sum, s) => sum + s.points, 0);
    const totalCoins = studentsInClass.reduce((sum, s) => sum + s.coins, 0);
    const totalAchievements = studentsInClass.reduce((sum, s) => sum + s.achievementsCount, 0);
    const studentCount = studentsInClass.length;
    const availableCapacity = Math.max(0, c.capacityTarget - studentCount);

    let canEnter = false;
    if (user && user.status === 'active') {
      if (user.role === 'admin') canEnter = true;
      else if (user.role === 'teacher') canEnter = teacherClassroomIds?.has(c.id) ?? false;
      else if (user.role === 'student') canEnter = studentClassroomId === c.id;
    }

    return {
      ...c,
      studentCount,
      availableCapacity,
      totalPoints,
      totalCoins,
      totalAchievements,
      canEnter,
    };
  });

  const totalStudents = rankedAll.length;
  const totalPoints = rankedAll.reduce((sum, s) => sum + s.points, 0);
  const totalCoins = rankedAll.reduce((sum, s) => sum + s.coins, 0);
  const totalAchievements = rankedAll.reduce((sum, s) => sum + s.achievementsCount, 0);
  const totalTeachers = (
    db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'teacher' AND status = 'active'`).get() as {
      count: number;
    }
  ).count;

  // Enforce strict class-based data isolation on student-level feeds & leaderboards
  let visibleRanked: typeof rankedAll = [];
  let visibleClassroomIds: number[] = [];

  if (user && user.status === 'active') {
    if (user.role === 'admin') {
      visibleRanked = rankedAll;
      visibleClassroomIds = classrooms.map((c) => c.id);
    } else if (user.role === 'teacher') {
      visibleClassroomIds = Array.from(teacherClassroomIds ?? []);
      visibleRanked = rankedAll.filter((s) => teacherClassroomIds?.has(s.classroomId));
    } else if (user.role === 'student' && studentClassroomId !== null) {
      visibleClassroomIds = [studentClassroomId];
      visibleRanked = computeRankedStudents(studentClassroomId);
    }
  }

  let recentActivities: unknown[] = [];
  let recentTransactions: unknown[] = [];
  if (visibleClassroomIds.length > 0) {
    const placeholders = visibleClassroomIds.map(() => '?').join(',');
    recentActivities = db
      .prepare(`
        SELECT ca.id, ca.classroom_id AS classroomId, c.slug AS classroomSlug, c.name AS classroomName, c.name_ar AS classroomNameAr,
               ca.title_en AS titleEn, ca.title_ar AS titleAr, ca.description_en AS descriptionEn, ca.description_ar AS descriptionAr,
               ca.activity_date AS activityDate, u.full_name AS authorName
        FROM classroom_activities ca
        JOIN classrooms c ON c.id = ca.classroom_id
        LEFT JOIN users u ON u.id = ca.created_by
        WHERE c.status = 'approved' AND ca.classroom_id IN (${placeholders})
        ORDER BY ca.created_at DESC
        LIMIT 10
      `)
      .all(...visibleClassroomIds);

    recentTransactions = db
      .prepare(`
        SELECT pt.id, pt.amount, pt.type, pt.category, pt.reason, pt.created_at AS createdAt,
               su.full_name AS studentName, c.name AS classroomName, c.name_ar AS classroomNameAr, c.slug AS classroomSlug
        FROM points_transactions pt
        JOIN users su ON su.id = pt.student_id
        JOIN classrooms c ON c.id = pt.classroom_id
        WHERE su.status = 'active' AND c.status = 'approved' AND pt.classroom_id IN (${placeholders})
        ORDER BY pt.created_at DESC
        LIMIT 10
      `)
      .all(...visibleClassroomIds);
  }

  res.json({
    totals: {
      totalStudents,
      totalPoints,
      totalCoins,
      totalAchievements,
      totalTeachers,
      totalClassrooms: classrooms.length,
    },
    classrooms: classroomStats,
    topThree: visibleRanked.slice(0, 3),
    topTen: visibleRanked.slice(0, 10),
    levels: getLevelThresholds(),
    recentActivities,
    recentTransactions,
  });
});

publicRouter.get('/classrooms', (_req, res) => {
  const classrooms = db
    .prepare(`
      SELECT c.id, c.slug, c.name, c.name_ar AS nameAr, c.description, c.description_ar AS descriptionAr,
             c.capacity_target AS capacityTarget, c.accent_color AS accentColor, c.crest_image AS crestImage,
             (SELECT COUNT(*) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS studentCount,
             (SELECT COALESCE(SUM(sp.points), 0) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS totalPoints,
             (SELECT COALESCE(SUM(sp.coins), 0) FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.classroom_id = c.id AND u.status = 'active') AS totalCoins
      FROM classrooms c
      WHERE c.status = 'approved'
      ORDER BY c.id ASC
    `)
    .all() as Array<Record<string, any>>;

  res.json({
    classrooms: classrooms.map((c) => ({
      ...c,
      availableCapacity: Math.max(0, Number(c.capacityTarget) - Number(c.studentCount)),
    })),
  });
});

publicRouter.get('/classrooms/:slug', requireAuth, (req, res) => {
  const classroom = db
    .prepare(`
      SELECT id, slug, name, name_ar AS nameAr, description, description_ar AS descriptionAr,
             capacity_target AS capacityTarget, accent_color AS accentColor, crest_image AS crestImage
      FROM classrooms
      WHERE slug = ? AND status = 'approved'
    `)
    .get(req.params.slug) as
    | {
        id: number;
        slug: string;
        name: string;
        nameAr: string;
        description: string;
        descriptionAr: string;
        capacityTarget: number;
        accentColor: string;
        crestImage: string;
      }
    | undefined;

  if (!classroom) {
    res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
    return;
  }

  const perm = assertClassroomPermission(req, classroom.id);
  if (!perm.allowed) {
    res.status(perm.status).json({ error: perm.error, errorAr: perm.errorAr });
    return;
  }

  const range = req.query.range === 'month' ? 'month' : 'week';

  // Strictly isolated to this classroom's active students only
  const ranked = computeRankedStudents(classroom.id);
  const totalPoints = ranked.reduce((sum, s) => sum + s.points, 0);
  const totalCoins = ranked.reduce((sum, s) => sum + s.coins, 0);
  const totalAchievements = ranked.reduce((sum, s) => sum + s.achievementsCount, 0);
  const availableCapacity = Math.max(0, classroom.capacityTarget - ranked.length);

  // Assigned active teachers strictly for this classroom
  const teachers = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.avatar_seed AS avatarSeed, tp.specialization, tp.bio
      FROM teacher_classroom_assignments tca
      JOIN users u ON u.id = tca.teacher_id
      JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE tca.classroom_id = ? AND tca.status = 'active' AND u.status = 'active'
      ORDER BY u.full_name ASC
    `)
    .all(classroom.id);

  const positions = db
    .prepare(`
      SELECT p.id, p.key, p.name_en AS nameEn, p.name_ar AS nameAr, p.description_en AS descriptionEn, p.description_ar AS descriptionAr,
             p.is_exclusive AS isExclusive, u.id AS studentId, u.full_name AS studentName, u.avatar_seed AS avatarSeed
      FROM positions p
      LEFT JOIN student_profiles sp ON sp.approved_position_id = p.id AND sp.classroom_id = ?
      LEFT JOIN users u ON u.id = sp.user_id AND u.status = 'active'
      ORDER BY p.id ASC
    `)
    .all(classroom.id);

  const rawCommittees = db
    .prepare(`
      SELECT cm.id, cm.key, cm.name_en AS nameEn, cm.name_ar AS nameAr, cm.description_en AS descriptionEn, cm.description_ar AS descriptionAr,
             cm.responsibilities_en AS responsibilitiesEn, cm.responsibilities_ar AS responsibilitiesAr
      FROM committees cm
      ORDER BY cm.id ASC
    `)
    .all() as Array<Record<string, any>>;

  const committeeMembers = db
    .prepare(`
      SELECT sp.approved_committee_id AS committeeId, u.id, u.full_name AS fullName, u.avatar_seed AS avatarSeed, sp.points, sp.coins
      FROM student_profiles sp
      JOIN users u ON u.id = sp.user_id
      WHERE sp.classroom_id = ? AND u.status = 'active' AND sp.approved_committee_id IS NOT NULL
      ORDER BY sp.points DESC, u.full_name ASC
    `)
    .all(classroom.id) as Array<{
    committeeId: number;
    id: number;
    fullName: string;
    avatarSeed: string;
    points: number;
    coins: number;
  }>;

  const committees = rawCommittees.map((cm) => {
    const members = committeeMembers.filter((m) => m.committeeId === cm.id);
    return {
      ...cm,
      memberCount: members.length,
      members,
    };
  });

  // Strict class-isolated challenges (no leaking other classes or unattached global challenges)
  const challenges = db
    .prepare(`
      SELECT ch.id, ch.title_en AS titleEn, ch.title_ar AS titleAr, ch.description_en AS descriptionEn, ch.description_ar AS descriptionAr,
             ch.target_points AS targetPoints, ch.reward_points AS rewardPoints, ch.reward_coins AS rewardCoins,
             ch.start_date AS startDate, ch.end_date AS endDate, ch.status,
             cp.status AS participationStatus, cp.rewarded,
             (SELECT COUNT(*) FROM challenge_participations cp2 JOIN student_profiles sp2 ON sp2.user_id = cp2.student_id WHERE cp2.challenge_id = ch.id AND sp2.classroom_id = ?) AS participantsCount,
             (SELECT COUNT(*) FROM challenge_participations cp3 JOIN student_profiles sp3 ON sp3.user_id = cp3.student_id WHERE cp3.challenge_id = ch.id AND sp3.classroom_id = ? AND cp3.status = 'completed') AS completedCount
      FROM challenges ch
      LEFT JOIN challenge_participations cp ON cp.challenge_id = ch.id AND cp.student_id = ?
      WHERE ch.classroom_id = ? AND ch.status = 'active'
      ORDER BY ch.created_at DESC
    `)
    .all(classroom.id, classroom.id, req.user!.id, classroom.id);

  const activities = db
    .prepare(`
      SELECT ca.id, ca.title_en AS titleEn, ca.title_ar AS titleAr, ca.description_en AS descriptionEn, ca.description_ar AS descriptionAr,
             ca.activity_date AS activityDate, u.full_name AS authorName
      FROM classroom_activities ca
      LEFT JOIN users u ON u.id = ca.created_by
      WHERE ca.classroom_id = ?
      ORDER BY ca.created_at DESC
      LIMIT 20
    `)
    .all(classroom.id);

  const levels = getLevelThresholds();
  const levelDistribution = levels.map((lvl) => ({
    key: lvl.key,
    nameEn: lvl.nameEn,
    nameAr: lvl.nameAr,
    color: lvl.color,
    count: ranked.filter((s) => s.levelKey === lvl.key).length,
  }));

  // Classroom-isolated achievement breakdown
  const achievementCatalog = db
    .prepare(`
      SELECT a.id, a.key, a.name_en AS nameEn, a.name_ar AS nameAr, a.description_en AS descriptionEn, a.description_ar AS descriptionAr,
             a.icon, a.condition_type AS conditionType, a.condition_value AS conditionValue, a.is_auto AS isAuto,
             (
               SELECT COUNT(*)
               FROM student_achievements sa
               JOIN student_profiles sp ON sp.user_id = sa.student_id
               JOIN users su ON su.id = sa.student_id
               WHERE sa.achievement_id = a.id AND sp.classroom_id = ? AND su.status = 'active'
             ) AS earnedCount
      FROM achievements a
      ORDER BY a.id ASC
    `)
    .all(classroom.id);

  const recentAchievements = db
    .prepare(`
      SELECT sa.id, a.key AS achievementKey, a.name_en AS nameEn, a.name_ar AS nameAr, a.icon,
             sa.earned_at AS earnedAt, sa.note, su.id AS studentId, su.full_name AS studentName
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      JOIN student_profiles sp ON sp.user_id = sa.student_id
      JOIN users su ON su.id = sa.student_id
      WHERE sp.classroom_id = ? AND su.status = 'active'
      ORDER BY sa.earned_at DESC
      LIMIT 15
    `)
    .all(classroom.id);

  const analytics = getClassroomAnalytics(classroom.id, range);

  const notifications = db
    .prepare(`
      SELECT id, classroom_id AS classroomId, type, title_en AS titleEn, title_ar AS titleAr,
             message_en AS messageEn, message_ar AS messageAr, is_read AS isRead, created_at AS createdAt
      FROM notifications
      WHERE user_id = ? AND (classroom_id = ? OR classroom_id IS NULL)
      ORDER BY created_at DESC
      LIMIT 40
    `)
    .all(req.user!.id, classroom.id);

  const unreadCount = (
    db
      .prepare(`
        SELECT COUNT(*) AS count FROM notifications
        WHERE user_id = ? AND is_read = 0 AND (classroom_id = ? OR classroom_id IS NULL)
      `)
      .get(req.user!.id, classroom.id) as { count: number }
  ).count;

  // Build studentSummary if viewer is a student in this classroom
  let studentSummary: Record<string, any> | null = null;
  if (req.user!.role === 'student') {
    const profile = db
      .prepare(`
        SELECT u.id, u.full_name AS fullName, u.email, u.avatar_seed AS avatarSeed,
               sp.points, sp.coins, sp.bio, sp.level_key AS levelKey,
               p.key AS positionKey, p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
               cm.key AS committeeKey, cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
        FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        LEFT JOIN positions p ON p.id = sp.approved_position_id
        LEFT JOIN committees cm ON cm.id = sp.approved_committee_id
        WHERE u.id = ? AND sp.classroom_id = ?
      `)
      .get(req.user!.id, classroom.id) as Record<string, any> | undefined;

    if (profile) {
      const overallRanked = computeRankedStudents();
      const classroomRank = ranked.find((s) => s.id === req.user!.id)?.rank ?? null;
      const overallRank = overallRanked.find((s) => s.id === req.user!.id)?.rank ?? null;
      const levelProgress = calculateLevelProgress(profile.points, levels);

      const myEarnedAchievements = db
        .prepare(`
          SELECT sa.achievement_id AS achievementId, a.key, a.name_en AS nameEn, a.name_ar AS nameAr,
                 a.description_en AS descriptionEn, a.description_ar AS descriptionAr,
                 a.icon, sa.earned_at AS earnedAt, sa.note
          FROM student_achievements sa
          JOIN achievements a ON a.id = sa.achievement_id
          WHERE sa.student_id = ?
          ORDER BY sa.earned_at DESC
        `)
        .all(req.user!.id);

      const pointsHistory = db
        .prepare(`
          SELECT pt.id, pt.amount, pt.type, pt.category, pt.reason, pt.previous_balance AS previousBalance,
                 pt.new_balance AS newBalance, pt.created_at AS createdAt, tu.full_name AS teacherName
          FROM points_transactions pt
          JOIN users tu ON tu.id = pt.performed_by
          WHERE pt.student_id = ? AND pt.classroom_id = ?
          ORDER BY pt.created_at DESC
          LIMIT 30
        `)
        .all(req.user!.id, classroom.id);

      const coinsHistory = db
        .prepare(`
          SELECT ct.id, ct.amount, ct.type, ct.reason, ct.previous_balance AS previousBalance,
                 ct.new_balance AS newBalance, ct.created_at AS createdAt, tu.full_name AS teacherName
          FROM coins_transactions ct
          JOIN users tu ON tu.id = ct.performed_by
          WHERE ct.student_id = ? AND ct.classroom_id = ?
          ORDER BY ct.created_at DESC
          LIMIT 30
        `)
        .all(req.user!.id, classroom.id);

      const positionRequests = db
        .prepare(`
          SELECT pr.id, pr.status, pr.review_note AS reviewNote, pr.created_at AS createdAt,
                 p.key AS positionKey, p.name_en AS positionNameEn, p.name_ar AS positionNameAr,
                 cm.key AS committeeKey, cm.name_en AS committeeNameEn, cm.name_ar AS committeeNameAr
          FROM position_requests pr
          JOIN positions p ON p.id = pr.position_id
          LEFT JOIN committees cm ON cm.id = pr.committee_id
          WHERE pr.student_id = ? AND pr.classroom_id = ?
          ORDER BY pr.created_at DESC
          LIMIT 10
        `)
        .all(req.user!.id, classroom.id);

      studentSummary = {
        profile,
        classroomRank,
        classroomTotal: ranked.length,
        overallRank,
        overallTotal: overallRanked.length,
        levelProgress,
        earnedAchievements: myEarnedAchievements,
        pointsHistory,
        coinsHistory,
        positionRequests,
      };
    }
  }

  res.json({
    classroom: {
      ...classroom,
      availableCapacity,
    },
    teachers,
    stats: {
      studentCount: ranked.length,
      availableCapacity,
      capacityTarget: classroom.capacityTarget,
      totalPoints,
      totalCoins,
      totalAchievements,
      engagementRate: analytics.engagementRate,
    },
    topThree: ranked.slice(0, 3),
    topTen: ranked.slice(0, 10),
    leaderboard: ranked,
    positions,
    committees,
    achievements: achievementCatalog,
    recentAchievements,
    challenges,
    activities,
    levelDistribution,
    analytics,
    notifications,
    unreadCount,
    studentSummary,
  });
});

publicRouter.get('/classrooms/:slug/reports', requireAuth, (req, res) => {
  const classroom = db
    .prepare(`SELECT id, slug, name, name_ar AS nameAr FROM classrooms WHERE slug = ? AND status = 'approved'`)
    .get(req.params.slug) as { id: number; slug: string; name: string; nameAr: string } | undefined;

  if (!classroom) {
    res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
    return;
  }

  const perm = assertClassroomPermission(req, classroom.id);
  if (!perm.allowed) {
    res.status(perm.status).json({ error: perm.error, errorAr: perm.errorAr });
    return;
  }

  const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' && req.query.to ? `${req.query.to} 23:59:59` : '2999-12-31 23:59:59';

  const ranked = computeRankedStudents(classroom.id);
  const periodPoints = (
    db
      .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM points_transactions WHERE classroom_id = ? AND created_at BETWEEN ? AND ?`)
      .get(classroom.id, from, to) as { total: number }
  ).total;
  const periodCoins = (
    db
      .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM coins_transactions WHERE classroom_id = ? AND created_at BETWEEN ? AND ?`)
      .get(classroom.id, from, to) as { total: number }
  ).total;

  const committeeStats = db
    .prepare(`
      SELECT cm.key, cm.name_en AS nameEn, cm.name_ar AS nameAr,
             COUNT(CASE WHEN u.status = 'active' AND sp.classroom_id = ? THEN 1 END) AS membersCount,
             COALESCE(SUM(CASE WHEN u.status = 'active' AND sp.classroom_id = ? THEN sp.points ELSE 0 END), 0) AS totalPoints
      FROM committees cm
      LEFT JOIN student_profiles sp ON sp.approved_committee_id = cm.id
      LEFT JOIN users u ON u.id = sp.user_id
      GROUP BY cm.id
      ORDER BY totalPoints DESC
    `)
    .all(classroom.id, classroom.id);

  const challengeStats = db
    .prepare(`
      SELECT ch.id, ch.title_en AS titleEn, ch.title_ar AS titleAr, ch.status,
             COUNT(cp.id) AS participantsCount,
             SUM(CASE WHEN cp.status = 'completed' THEN 1 ELSE 0 END) AS completedCount
      FROM challenges ch
      LEFT JOIN challenge_participations cp ON cp.challenge_id = ch.id
      WHERE ch.classroom_id = ?
      GROUP BY ch.id
      ORDER BY ch.created_at DESC
    `)
    .all(classroom.id);

  const analytics = getClassroomAnalytics(classroom.id, 'month');

  res.json({
    classroom,
    summary: {
      studentCount: ranked.length,
      totalPoints: ranked.reduce((s, x) => s + x.points, 0),
      totalCoins: ranked.reduce((s, x) => s + x.coins, 0),
      periodPoints,
      periodCoins,
      totalAchievements: ranked.reduce((s, x) => s + x.achievementsCount, 0),
      engagementRate: analytics.engagementRate,
    },
    topStudents: ranked.slice(0, 15),
    committeeStats,
    challengeStats,
    analytics,
  });
});

publicRouter.get('/classrooms/:slug/reports.csv', requireAuth, (req, res) => {
  const classroom = db
    .prepare(`SELECT id, slug, name FROM classrooms WHERE slug = ? AND status = 'approved'`)
    .get(req.params.slug) as { id: number; slug: string; name: string } | undefined;

  if (!classroom) {
    res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
    return;
  }

  const perm = assertClassroomPermission(req, classroom.id);
  if (!perm.allowed) {
    res.status(perm.status).json({ error: perm.error, errorAr: perm.errorAr });
    return;
  }

  const ranked = computeRankedStudents(classroom.id);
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

  const csv = '\uFEFF' + lines.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="class-champions-${classroom.slug}.csv"`);
  res.send(csv);
});

publicRouter.get('/leaderboard/overall', requireAuth, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const classroomSlug = typeof req.query.classroom === 'string' ? req.query.classroom.trim() : '';
  const positionFilter = typeof req.query.position === 'string' ? req.query.position.trim().toLowerCase() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));

  const user = req.user!;
  if (user.role === 'teacher' && user.status !== 'active') {
    res.status(403).json({
      error: 'Teacher account is pending administrator approval',
      errorAr: 'حساب المعلم قيد انتظار موافقة الإدارة',
    });
    return;
  }

  let allowedClassroomIds: number[] | null = null; // null = admin (all approved classrooms)
  if (user.role === 'student') {
    const cid = getStudentClassroomId(user.id);
    allowedClassroomIds = cid !== null ? [cid] : [];
  } else if (user.role === 'teacher') {
    allowedClassroomIds = getTeacherAssignedClassroomIds(user.id);
  }

  if (classroomSlug) {
    const cls = db
      .prepare(`SELECT id FROM classrooms WHERE slug = ? AND status = 'approved'`)
      .get(classroomSlug) as { id: number } | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
      return;
    }
    if (allowedClassroomIds !== null && !allowedClassroomIds.includes(cls.id)) {
      res.status(403).json({
        error: 'You do not have permission to view another classroom leaderboard',
        errorAr: 'غير مصرح لك بعرض ترتيب فصل آخر',
      });
      return;
    }
  }

  let ranked =
    allowedClassroomIds === null
      ? computeRankedStudents()
      : allowedClassroomIds.length === 1
        ? computeRankedStudents(allowedClassroomIds[0])
        : computeRankedStudents().filter((s) => allowedClassroomIds!.includes(s.classroomId));

  if (classroomSlug) {
    ranked = ranked.filter((s) => s.classroomSlug === classroomSlug);
  }
  if (positionFilter) {
    ranked = ranked.filter(
      (s) =>
        (s.positionNameEn ?? '').toLowerCase().includes(positionFilter) ||
        (s.positionNameAr ?? '').toLowerCase().includes(positionFilter),
    );
  }
  if (search) {
    ranked = ranked.filter((s) => s.fullName.toLowerCase().includes(search));
  }

  const total = ranked.length;
  const items = ranked.slice((page - 1) * pageSize, page * pageSize);

  res.json({
    total,
    page,
    pageSize,
    items,
  });
});

publicRouter.get('/leaderboard/classroom/:slug', requireAuth, (req, res) => {
  const classroom = db
    .prepare(`SELECT id FROM classrooms WHERE slug = ? AND status = 'approved'`)
    .get(req.params.slug) as { id: number } | undefined;

  if (!classroom) {
    res.status(404).json({ error: 'Classroom not found', errorAr: 'الفصل غير موجود' });
    return;
  }

  const perm = assertClassroomPermission(req, classroom.id);
  if (!perm.allowed) {
    res.status(perm.status).json({ error: perm.error, errorAr: perm.errorAr });
    return;
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const positionFilter = typeof req.query.position === 'string' ? req.query.position.trim().toLowerCase() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));

  let ranked = computeRankedStudents(classroom.id);
  if (positionFilter) {
    ranked = ranked.filter(
      (s) =>
        (s.positionNameEn ?? '').toLowerCase().includes(positionFilter) ||
        (s.positionNameAr ?? '').toLowerCase().includes(positionFilter),
    );
  }
  if (search) {
    ranked = ranked.filter((s) => s.fullName.toLowerCase().includes(search));
  }

  res.json({
    total: ranked.length,
    page,
    pageSize,
    items: ranked.slice((page - 1) * pageSize, page * pageSize),
  });
});

publicRouter.get('/teachers/directory', (_req, res) => {
  // Public directory: never expose emails, passwords, or private account details
  const teachers = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.avatar_seed AS avatarSeed, tp.specialization, tp.bio
      FROM users u
      JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.role = 'teacher' AND u.status = 'active'
      ORDER BY u.full_name ASC
    `)
    .all() as Array<{ id: number; fullName: string; avatarSeed: string; specialization: string; bio: string }>;

  const result = teachers.map((t) => {
    const classrooms = db
      .prepare(`
        SELECT c.id, c.slug, c.name, c.name_ar AS nameAr,
               (SELECT COUNT(*) FROM student_profiles sp JOIN users su ON su.id = sp.user_id WHERE sp.classroom_id = c.id AND su.status = 'active') AS studentCount
        FROM teacher_classroom_assignments tca
        JOIN classrooms c ON c.id = tca.classroom_id
        WHERE tca.teacher_id = ? AND tca.status = 'active' AND c.status = 'approved'
      `)
      .all(t.id) as Array<{ id: number; slug: string; name: string; nameAr: string; studentCount: number }>;

    const managedStudentsCount = classrooms.reduce((sum, c) => sum + c.studentCount, 0);
    const recentActivities = db
      .prepare(`
        SELECT id, title_en AS titleEn, title_ar AS titleAr, activity_date AS activityDate
        FROM classroom_activities
        WHERE created_by = ?
        ORDER BY created_at DESC
        LIMIT 5
      `)
      .all(t.id);

    return {
      ...t,
      classrooms,
      managedStudentsCount,
      recentActivities,
    };
  });

  res.json({ teachers: result });
});

publicRouter.get('/positions', (_req, res) => {
  const positions = db.prepare(`SELECT * FROM positions ORDER BY id ASC`).all();
  const committees = db.prepare(`SELECT * FROM committees ORDER BY id ASC`).all();
  res.json({ positions, committees });
});

publicRouter.get('/achievements', (_req, res) => {
  const achievements = db
    .prepare(`
      SELECT id, key, name_en AS nameEn, name_ar AS nameAr, description_en AS descriptionEn, description_ar AS descriptionAr,
             icon, condition_type AS conditionType, condition_value AS conditionValue, is_auto AS isAuto
      FROM achievements
      ORDER BY id ASC
    `)
    .all();
  res.json({ achievements });
});

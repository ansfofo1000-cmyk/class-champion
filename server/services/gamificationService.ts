import { db, withTransaction } from '../db.ts';
import {
  calculateLevelProgress,
  evaluateAutomaticAchievements,
  rankStudents,
  validateTransactionInput,
  DEFAULT_LEVELS,
  type LevelDefinition,
  type RegistrationSettings,
} from '../../src/shared/gamification.ts';
import { recordAuditLog } from '../security.ts';

export function getLevelThresholds(): LevelDefinition[] {
  const row = db
    .prepare(`SELECT value_json FROM system_settings WHERE key = 'level_thresholds'`)
    .get() as { value_json: string } | undefined;
  if (!row) return DEFAULT_LEVELS;
  try {
    const parsed = JSON.parse(row.value_json);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_LEVELS;
  } catch {
    return DEFAULT_LEVELS;
  }
}

export function getRegistrationSettings(): RegistrationSettings {
  const row = db
    .prepare(`SELECT value_json FROM system_settings WHERE key = 'registration_settings'`)
    .get() as { value_json: string } | undefined;
  if (!row) return { isOpen: true, startDate: null, endDate: null };
  try {
    return JSON.parse(row.value_json);
  } catch {
    return { isOpen: true, startDate: null, endDate: null };
  }
}

export function getPointsRules(): {
  allowNegativePoints: boolean;
  allowNegativeCoins: boolean;
  maxSingleTransaction: number;
} {
  const row = db
    .prepare(`SELECT value_json FROM system_settings WHERE key = 'points_rules'`)
    .get() as { value_json: string } | undefined;
  if (!row) {
    return { allowNegativePoints: false, allowNegativeCoins: false, maxSingleTransaction: 1000 };
  }
  try {
    return JSON.parse(row.value_json);
  } catch {
    return { allowNegativePoints: false, allowNegativeCoins: false, maxSingleTransaction: 1000 };
  }
}

export interface StudentLeaderboardRow {
  id: number;
  fullName: string;
  avatarSeed: string;
  classroomId: number;
  classroomSlug: string;
  classroomName: string;
  classroomNameAr: string;
  points: number;
  coins: number;
  levelKey: string;
  levelNameEn: string;
  levelNameAr: string;
  positionNameEn: string | null;
  positionNameAr: string | null;
  committeeNameEn: string | null;
  committeeNameAr: string | null;
  achievementsCount: number;
  rank: number;
}

export function computeRankedStudents(classroomId?: number): StudentLeaderboardRow[] {
  const levels = getLevelThresholds();
  const sql = `
    SELECT
      u.id,
      u.full_name AS fullName,
      u.avatar_seed AS avatarSeed,
      sp.classroom_id AS classroomId,
      c.slug AS classroomSlug,
      c.name AS classroomName,
      c.name_ar AS classroomNameAr,
      sp.points,
      sp.coins,
      sp.level_key AS levelKey,
      p.name_en AS positionNameEn,
      p.name_ar AS positionNameAr,
      cm.name_en AS committeeNameEn,
      cm.name_ar AS committeeNameAr,
      (SELECT COUNT(*) FROM student_achievements sa WHERE sa.student_id = u.id) AS achievementsCount
    FROM users u
    JOIN student_profiles sp ON sp.user_id = u.id
    JOIN classrooms c ON c.id = sp.classroom_id
    LEFT JOIN positions p ON p.id = sp.approved_position_id
    LEFT JOIN committees cm ON cm.id = sp.approved_committee_id
    WHERE u.role = 'student'
      AND u.status = 'active'
      AND c.status = 'approved'
      ${classroomId !== undefined ? 'AND sp.classroom_id = ?' : ''}
  `;

  const rows = (
    classroomId !== undefined
      ? db.prepare(sql).all(classroomId)
      : db.prepare(sql).all()
  ) as Array<Omit<StudentLeaderboardRow, 'levelNameEn' | 'levelNameAr' | 'rank'>>;

  const ranked = rankStudents(rows);
  return ranked.map((r) => {
    const lvl = calculateLevelProgress(r.points, levels).currentLevel;
    return {
      ...r,
      levelKey: lvl.key,
      levelNameEn: lvl.nameEn,
      levelNameAr: lvl.nameAr,
    };
  });
}

export function createNotification(params: {
  userId: number;
  classroomId?: number | null;
  type: string;
  titleEn: string;
  titleAr: string;
  messageEn: string;
  messageAr: string;
}): void {
  db.prepare(`
    INSERT INTO notifications (user_id, classroom_id, type, title_en, title_ar, message_en, message_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId,
    params.classroomId ?? null,
    params.type,
    params.titleEn,
    params.titleAr,
    params.messageEn,
    params.messageAr,
  );
}

function syncStudentLevelAndAchievements(studentId: number, classroomId: number, actorId: number): {
  newLevelKey: string;
  leveledUp: boolean;
  unlockedAchievements: Array<{ key: string; nameEn: string; nameAr: string }>;
} {
  const levels = getLevelThresholds();
  const profile = db
    .prepare(`SELECT points, level_key FROM student_profiles WHERE user_id = ?`)
    .get(studentId) as { points: number; level_key: string } | undefined;

  if (!profile) {
    return { newLevelKey: 'beginner', leveledUp: false, unlockedAchievements: [] };
  }

  const prevLevel = levels.find((l) => l.key === profile.level_key) ?? levels[0];
  const progress = calculateLevelProgress(profile.points, levels);
  const newLevel = progress.currentLevel;

  if (newLevel.key !== profile.level_key) {
    db.prepare(`UPDATE student_profiles SET level_key = ? WHERE user_id = ?`).run(
      newLevel.key,
      studentId,
    );
  }

  const leveledUp = newLevel.minPoints > prevLevel.minPoints;
  if (leveledUp) {
    createNotification({
      userId: studentId,
      classroomId,
      type: 'level_up',
      titleEn: `Level Up: ${newLevel.nameEn}!`,
      titleAr: `ترقية مستوى: ${newLevel.nameAr}!`,
      messageEn: `Congratulations! You reached ${newLevel.nameEn} with ${profile.points} points.`,
      messageAr: `تهانينا! وصلت إلى مستوى ${newLevel.nameAr} برصيد ${profile.points} نقطة.`,
    });
  }

  // Evaluate automatic achievements based on live ranks & counts
  const classroomRanked = computeRankedStudents(classroomId);
  const overallRanked = computeRankedStudents();
  const classroomRank = classroomRanked.find((s) => s.id === studentId)?.rank ?? null;
  const overallRank = overallRanked.find((s) => s.id === studentId)?.rank ?? null;

  const posCount = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM points_transactions WHERE student_id = ? AND amount > 0`)
      .get(studentId) as { c: number }
  ).c;

  const completedChallenges = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM challenge_participations WHERE student_id = ? AND status = 'completed'`)
      .get(studentId) as { c: number }
  ).c;

  const existingRows = db
    .prepare(`
      SELECT a.key
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      WHERE sa.student_id = ?
    `)
    .all(studentId) as { key: string }[];
  const existingKeys = new Set(existingRows.map((r) => r.key));

  const definitions = db
    .prepare(`
      SELECT id, key, name_en, name_ar, condition_type, condition_value
      FROM achievements
      WHERE is_auto = 1
    `)
    .all() as Array<{
    id: number;
    key: string;
    name_en: string;
    name_ar: string;
    condition_type: 'first_points' | 'min_points' | 'top_classroom_rank' | 'top_overall_rank' | 'completed_challenges' | 'manual';
    condition_value: number;
  }>;

  const unlockedKeys = evaluateAutomaticAchievements({
    points: profile.points,
    positiveTransactionsCount: posCount,
    classroomRank,
    overallRank,
    completedChallengesCount: completedChallenges,
    existingKeys,
    definitions: definitions.map((d) => ({
      key: d.key,
      conditionType: d.condition_type,
      conditionValue: d.condition_value,
    })),
  });

  const unlockedAchievements: Array<{ key: string; nameEn: string; nameAr: string }> = [];
  for (const key of unlockedKeys) {
    const def = definitions.find((d) => d.key === key);
    if (!def) continue;
    const res = db
      .prepare(`
        INSERT OR IGNORE INTO student_achievements (student_id, achievement_id, awarded_by, note)
        VALUES (?, ?, ?, ?)
      `)
      .run(studentId, def.id, actorId, 'Automatic achievement unlock');
    if (res.changes > 0) {
      unlockedAchievements.push({ key: def.key, nameEn: def.name_en, nameAr: def.name_ar });
      createNotification({
        userId: studentId,
        classroomId,
        type: 'achievement',
        titleEn: `Achievement Unlocked: ${def.name_en}`,
        titleAr: `إنجاز جديد: ${def.name_ar}`,
        messageEn: `You unlocked the "${def.name_en}" badge!`,
        messageAr: `حصلت على وسام "${def.name_ar}"!`,
      });
    }
  }

  return { newLevelKey: newLevel.key, leveledUp, unlockedAchievements };
}

export function applyPointsTransaction(params: {
  studentId: number;
  amount: number;
  type: 'add' | 'deduct' | 'adjustment' | 'challenge_reward';
  category: string;
  reason: string;
  actorId: number;
  actorRole: string;
  idempotencyKey?: string | null;
}) {
  return withTransaction(() => {
    if (params.idempotencyKey) {
      const existing = db
        .prepare(`SELECT * FROM points_transactions WHERE idempotency_key = ?`)
        .get(params.idempotencyKey) as Record<string, unknown> | undefined;
      if (existing) {
        return { duplicate: true, transaction: existing, leveledUp: false, unlockedAchievements: [] };
      }
    }

    const student = db
      .prepare(`
        SELECT u.id, u.full_name, u.status, sp.classroom_id, sp.points
        FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.id = ? AND u.role = 'student'
      `)
      .get(params.studentId) as
      | { id: number; full_name: string; status: string; classroom_id: number; points: number }
      | undefined;

    if (!student || student.status !== 'active') {
      throw Object.assign(new Error('Active student not found'), { statusCode: 404, errorAr: 'الطالب غير موجود أو غير نشط' });
    }

    const rules = getPointsRules();
    const validationType = params.type === 'deduct' ? 'deduct' : 'add';
    const check = validateTransactionInput({
      amount: params.amount,
      type: validationType,
      reason: params.reason,
      currentBalance: student.points,
      allowNegative: rules.allowNegativePoints,
      maxSingleAmount: rules.maxSingleTransaction,
    });

    if (!check.valid || check.newBalance === undefined || check.numericAmount === undefined) {
      const messages: Record<string, { en: string; ar: string }> = {
        INVALID_AMOUNT: { en: 'Amount must be a positive whole number', ar: 'يجب أن يكون العدد رقماً صحيحاً موجباً' },
        AMOUNT_TOO_LARGE: { en: 'Amount exceeds single transaction limit', ar: 'المبلغ يتجاوز الحد المسموح للعملية الواحدة' },
        REASON_REQUIRED: { en: 'A clear reason is required for every transaction', ar: 'يجب كتابة سبب واضح لكل عملية' },
        INSUFFICIENT_BALANCE: { en: 'Deduction would result in a negative balance', ar: 'لا يمكن أن يصبح رصيد النقاط سالباً' },
      };
      const msg = messages[check.errorCode ?? 'INVALID_AMOUNT'];
      throw Object.assign(new Error(msg.en), { statusCode: 400, errorAr: msg.ar });
    }

    const signedDelta = params.type === 'deduct' ? -check.numericAmount : check.numericAmount;
    const prevBalance = student.points;
    const newBalance = check.newBalance;

    db.prepare(`UPDATE student_profiles SET points = ? WHERE user_id = ?`).run(newBalance, student.id);

    const txRes = db
      .prepare(`
        INSERT INTO points_transactions (student_id, classroom_id, amount, type, category, reason, performed_by, previous_balance, new_balance, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        student.id,
        student.classroom_id,
        signedDelta,
        params.type,
        params.category || 'other',
        params.reason.trim(),
        params.actorId,
        prevBalance,
        newBalance,
        params.idempotencyKey ?? null,
      );

    createNotification({
      userId: student.id,
      classroomId: student.classroom_id,
      type: signedDelta >= 0 ? 'points_added' : 'points_deducted',
      titleEn: signedDelta >= 0 ? `+${signedDelta} Points Awarded` : `${signedDelta} Points Deducted`,
      titleAr: signedDelta >= 0 ? `تمت إضافة +${signedDelta} نقطة` : `تم خصم ${Math.abs(signedDelta)} نقطة`,
      messageEn: `Reason: ${params.reason.trim()} (Balance: ${newBalance})`,
      messageAr: `السبب: ${params.reason.trim()} (الرصيد الجديد: ${newBalance})`,
    });

    const sync = syncStudentLevelAndAchievements(student.id, student.classroom_id, params.actorId);

    recordAuditLog({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: `points_${params.type}`,
      targetType: 'student',
      targetId: student.id,
      classroomId: student.classroom_id,
      reason: params.reason.trim(),
      details: { amount: signedDelta, prevBalance, newBalance, category: params.category },
    });

    const transaction = db
      .prepare(`SELECT * FROM points_transactions WHERE id = ?`)
      .get(txRes.lastInsertRowid);

    return {
      duplicate: false,
      transaction,
      newBalance,
      ...sync,
    };
  });
}

export function applyCoinsTransaction(params: {
  studentId: number;
  amount: number;
  type: 'award' | 'deduct' | 'adjustment' | 'challenge_reward';
  reason: string;
  actorId: number;
  actorRole: string;
  idempotencyKey?: string | null;
}) {
  return withTransaction(() => {
    if (params.idempotencyKey) {
      const existing = db
        .prepare(`SELECT * FROM coins_transactions WHERE idempotency_key = ?`)
        .get(params.idempotencyKey) as Record<string, unknown> | undefined;
      if (existing) {
        return { duplicate: true, transaction: existing };
      }
    }

    const student = db
      .prepare(`
        SELECT u.id, u.status, sp.classroom_id, sp.coins
        FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.id = ? AND u.role = 'student'
      `)
      .get(params.studentId) as
      | { id: number; status: string; classroom_id: number; coins: number }
      | undefined;

    if (!student || student.status !== 'active') {
      throw Object.assign(new Error('Active student not found'), { statusCode: 404, errorAr: 'الطالب غير موجود أو غير نشط' });
    }

    const rules = getPointsRules();
    const check = validateTransactionInput({
      amount: params.amount,
      type: params.type === 'deduct' ? 'deduct' : 'award',
      reason: params.reason,
      currentBalance: student.coins,
      allowNegative: rules.allowNegativeCoins,
      maxSingleAmount: rules.maxSingleTransaction,
    });

    if (!check.valid || check.newBalance === undefined || check.numericAmount === undefined) {
      throw Object.assign(new Error('Invalid coins transaction'), {
        statusCode: 400,
        errorAr:
          check.errorCode === 'INSUFFICIENT_BALANCE'
            ? 'لا يمكن أن يصبح رصيد العملات سالباً'
            : check.errorCode === 'REASON_REQUIRED'
              ? 'يجب كتابة سبب للعملية'
              : 'المبلغ غير صالح',
      });
    }

    const signedDelta = params.type === 'deduct' ? -check.numericAmount : check.numericAmount;
    const prevBalance = student.coins;
    const newBalance = check.newBalance;

    db.prepare(`UPDATE student_profiles SET coins = ? WHERE user_id = ?`).run(newBalance, student.id);

    const txRes = db
      .prepare(`
        INSERT INTO coins_transactions (student_id, classroom_id, amount, type, reason, performed_by, previous_balance, new_balance, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        student.id,
        student.classroom_id,
        signedDelta,
        params.type,
        params.reason.trim(),
        params.actorId,
        prevBalance,
        newBalance,
        params.idempotencyKey ?? null,
      );

    createNotification({
      userId: student.id,
      classroomId: student.classroom_id,
      type: signedDelta >= 0 ? 'coins_awarded' : 'coins_deducted',
      titleEn: signedDelta >= 0 ? `+${signedDelta} Coins Awarded` : `${signedDelta} Coins Deducted`,
      titleAr: signedDelta >= 0 ? `تم منح +${signedDelta} عملة ذهبية` : `تم خصم ${Math.abs(signedDelta)} عملة`,
      messageEn: `Reason: ${params.reason.trim()} (Coins: ${newBalance})`,
      messageAr: `السبب: ${params.reason.trim()} (رصيد العملات: ${newBalance})`,
    });

    recordAuditLog({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: `coins_${params.type}`,
      targetType: 'student',
      targetId: student.id,
      classroomId: student.classroom_id,
      reason: params.reason.trim(),
      details: { amount: signedDelta, prevBalance, newBalance },
    });

    const transaction = db
      .prepare(`SELECT * FROM coins_transactions WHERE id = ?`)
      .get(txRes.lastInsertRowid);

    return { duplicate: false, transaction, newBalance };
  });
}

export function getClassroomAnalytics(classroomId: number, range: 'week' | 'month' = 'week') {
  const days = range === 'month' ? 30 : 7;

  // Strictly isolated category points breakdown for this classroom
  const catRows = db
    .prepare(`
      SELECT category, COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS total
      FROM points_transactions
      WHERE classroom_id = ?
      GROUP BY category
    `)
    .all(classroomId) as Array<{ category: string; total: number }>;

  let academicTotal = 0;
  let teamTotal = 0;
  let otherTotal = 0;
  for (const r of catRows) {
    if (['academic_excellence', 'leadership', 'discipline', 'classroom_discipline'].includes(r.category)) {
      academicTotal += r.total;
    } else if (['teamwork', 'competition', 'sports_participation'].includes(r.category)) {
      teamTotal += r.total;
    } else {
      otherTotal += r.total;
    }
  }
  const grand = academicTotal + teamTotal + otherTotal;
  const pct = (val: number) => (grand > 0 ? Math.round((val / grand) * 100) : 0);

  const categoryBreakdown = [
    {
      key: 'academic',
      labelEn: 'Academic & Leadership',
      labelAr: 'أنشطة دراسية وقيادية',
      color: '#8B83D9',
      value: academicTotal,
      percent: pct(academicTotal),
    },
    {
      key: 'teamwork',
      labelEn: 'Teamwork & Competitions',
      labelAr: 'أنشطة جماعية ورياضية',
      color: '#65C9AE',
      value: teamTotal,
      percent: pct(teamTotal),
    },
    {
      key: 'other',
      labelEn: 'Other Activities',
      labelAr: 'أنشطة أخرى',
      color: '#F2C66D',
      value: otherTotal,
      percent: grand > 0 ? Math.max(0, 100 - pct(academicTotal) - pct(teamTotal)) : 0,
    },
  ];

  // Engagement rate: percentage of active students in this classroom with points > 0
  const stuCounts = db
    .prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN sp.points > 0 THEN 1 ELSE 0 END) AS active
      FROM student_profiles sp
      JOIN users u ON u.id = sp.user_id
      WHERE sp.classroom_id = ? AND u.status = 'active'
    `)
    .get(classroomId) as { total: number; active: number };
  const engagementRate = stuCounts.total > 0 ? Math.round(((stuCounts.active || 0) / stuCounts.total) * 100) : 0;

  // Daily points progression strictly for this classroom
  const dailyRows = db
    .prepare(`
      SELECT substr(created_at, 1, 10) AS day, COALESCE(SUM(amount), 0) AS netPoints
      FROM points_transactions
      WHERE classroom_id = ? AND created_at >= date('now', ?)
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day ASC
    `)
    .all(classroomId, `-${days - 1} days`) as Array<{ day: string; netPoints: number }>;

  const baselineRow = db
    .prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM points_transactions
      WHERE classroom_id = ? AND created_at < date('now', ?)
    `)
    .get(classroomId, `-${days - 1} days`) as { total: number };

  const dayMap = new Map(dailyRows.map((d) => [d.day, d.netPoints]));
  const pointsProgression: Array<{ date: string; label: string; points: number; delta: number }> = [];
  let running = Math.max(0, baselineRow.total);

  const stepCount = range === 'month' ? 6 : 6;
  const stepDays = range === 'month' ? 5 : 1;
  for (let i = stepCount - 1; i >= 0; i--) {
    let bucketDelta = 0;
    const endOffset = i * stepDays;
    const startOffset = endOffset + stepDays - 1;
    for (let dOff = startOffset; dOff >= endOffset; dOff--) {
      const d = new Date(Date.now() - dOff * 86400000).toISOString().slice(0, 10);
      bucketDelta += dayMap.get(d) || 0;
    }
    running = Math.max(0, running + bucketDelta);
    const labelDate = new Date(Date.now() - endOffset * 86400000).toISOString().slice(5, 10);
    pointsProgression.push({
      date: labelDate,
      label: labelDate,
      points: running,
      delta: bucketDelta,
    });
  }

  // Unified class-isolated recent activities feed
  const ptFeed = db
    .prepare(`
      SELECT pt.id, 'points' AS kind, pt.amount, pt.reason, pt.created_at AS createdAt,
             su.full_name AS studentName, tu.full_name AS actorName
      FROM points_transactions pt
      JOIN users su ON su.id = pt.student_id
      JOIN users tu ON tu.id = pt.performed_by
      WHERE pt.classroom_id = ? AND su.status = 'active'
      ORDER BY pt.created_at DESC
      LIMIT 10
    `)
    .all(classroomId) as Array<Record<string, any>>;

  const coinFeed = db
    .prepare(`
      SELECT ct.id, 'coins' AS kind, ct.amount, ct.reason, ct.created_at AS createdAt,
             su.full_name AS studentName, tu.full_name AS actorName
      FROM coins_transactions ct
      JOIN users su ON su.id = ct.student_id
      JOIN users tu ON tu.id = ct.performed_by
      WHERE ct.classroom_id = ? AND su.status = 'active'
      ORDER BY ct.created_at DESC
      LIMIT 10
    `)
    .all(classroomId) as Array<Record<string, any>>;

  const achFeed = db
    .prepare(`
      SELECT sa.id, 'achievement' AS kind, a.name_en AS nameEn, a.name_ar AS nameAr,
             sa.earned_at AS createdAt, su.full_name AS studentName
      FROM student_achievements sa
      JOIN achievements a ON a.id = sa.achievement_id
      JOIN student_profiles sp ON sp.user_id = sa.student_id
      JOIN users su ON su.id = sa.student_id
      WHERE sp.classroom_id = ? AND su.status = 'active'
      ORDER BY sa.earned_at DESC
      LIMIT 10
    `)
    .all(classroomId) as Array<Record<string, any>>;

  const actFeed = db
    .prepare(`
      SELECT ca.id, 'activity' AS kind, ca.title_en AS titleEn, ca.title_ar AS titleAr,
             ca.description_en AS descriptionEn, ca.description_ar AS descriptionAr,
             ca.activity_date AS createdAt, u.full_name AS actorName
      FROM classroom_activities ca
      LEFT JOIN users u ON u.id = ca.created_by
      WHERE ca.classroom_id = ?
      ORDER BY ca.created_at DESC
      LIMIT 10
    `)
    .all(classroomId) as Array<Record<string, any>>;

  const recentFeed = [...ptFeed, ...coinFeed, ...achFeed, ...actFeed]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 15);

  return {
    categoryBreakdown,
    engagementRate,
    pointsProgression,
    recentFeed,
  };
}

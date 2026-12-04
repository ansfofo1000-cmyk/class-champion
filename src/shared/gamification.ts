export interface LevelDefinition {
  key: 'beginner' | 'active_student' | 'achiever' | 'champion' | 'legend';
  nameEn: string;
  nameAr: string;
  minPoints: number;
  maxPoints: number | null;
  icon: string;
  color: string;
}

export const DEFAULT_LEVELS: LevelDefinition[] = [
  {
    key: 'beginner',
    nameEn: 'Beginner',
    nameAr: 'مبتدئ',
    minPoints: 0,
    maxPoints: 49,
    icon: 'sprout',
    color: '#94A3B8',
  },
  {
    key: 'active_student',
    nameEn: 'Active Student',
    nameAr: 'طالب نشط',
    minPoints: 50,
    maxPoints: 99,
    icon: 'flame',
    color: '#65C9AE',
  },
  {
    key: 'achiever',
    nameEn: 'Achiever',
    nameAr: 'متفوق',
    minPoints: 100,
    maxPoints: 199,
    icon: 'award',
    color: '#8B83D9',
  },
  {
    key: 'champion',
    nameEn: 'Champion',
    nameAr: 'بطل',
    minPoints: 200,
    maxPoints: 349,
    icon: 'trophy',
    color: '#F2C66D',
  },
  {
    key: 'legend',
    nameEn: 'Legend',
    nameAr: 'أسطورة',
    minPoints: 350,
    maxPoints: null,
    icon: 'crown',
    color: '#F18B91',
  },
];

export interface LevelProgress {
  currentLevel: LevelDefinition;
  nextLevel: LevelDefinition | null;
  pointsToNext: number;
  progressPercent: number;
}

export function calculateLevelProgress(
  points: number,
  levels: LevelDefinition[] = DEFAULT_LEVELS,
): LevelProgress {
  const safePoints = Math.max(0, Math.floor(Number.isFinite(points) ? points : 0));
  const sorted = [...levels].sort((a, b) => a.minPoints - b.minPoints);

  let currentIndex = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (safePoints >= sorted[i].minPoints) {
      currentIndex = i;
    }
  }

  const currentLevel = sorted[currentIndex] ?? DEFAULT_LEVELS[0];
  const nextLevel = currentIndex + 1 < sorted.length ? sorted[currentIndex + 1] : null;

  if (!nextLevel) {
    return {
      currentLevel,
      nextLevel: null,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, nextLevel.minPoints - currentLevel.minPoints);
  const gainedInTier = Math.max(0, safePoints - currentLevel.minPoints);
  const progressPercent = Math.min(100, Math.round((gainedInTier / span) * 100));
  const pointsToNext = Math.max(0, nextLevel.minPoints - safePoints);

  return {
    currentLevel,
    nextLevel,
    pointsToNext,
    progressPercent,
  };
}

export interface RankableStudent {
  id: number;
  fullName: string;
  points: number;
  coins: number;
}

export type RankedStudent<T extends RankableStudent> = T & {
  rank: number;
};

/**
 * Standard competition ranking (1, 1, 3):
 * - Higher points = higher rank.
 * - Equal points = shared identical rank.
 * - Deterministic display order for ties (coins DESC, fullName ASC, id ASC).
 */
export function rankStudents<T extends RankableStudent>(students: T[]): RankedStudent<T>[] {
  const sorted = [...students].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.coins !== a.coins) return b.coins - a.coins;
    const nameCmp = a.fullName.localeCompare(b.fullName, 'en');
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });

  let currentRank = 1;
  return sorted.map((student, index) => {
    if (index > 0 && sorted[index - 1].points !== student.points) {
      currentRank = index + 1;
    }
    return {
      ...student,
      rank: currentRank,
    };
  });
}

export interface TransactionValidationInput {
  amount: unknown;
  type: 'add' | 'deduct' | 'award' | 'adjustment';
  reason: unknown;
  currentBalance: number;
  allowNegative?: boolean;
  maxSingleAmount?: number;
}

export interface TransactionValidationResult {
  valid: boolean;
  errorCode?:
    | 'INVALID_AMOUNT'
    | 'AMOUNT_TOO_LARGE'
    | 'REASON_REQUIRED'
    | 'INSUFFICIENT_BALANCE';
  numericAmount?: number;
  newBalance?: number;
}

export function validateTransactionInput(
  input: TransactionValidationInput,
): TransactionValidationResult {
  const numericAmount =
    typeof input.amount === 'number' ? input.amount : Number(input.amount);

  if (
    !Number.isFinite(numericAmount) ||
    !Number.isInteger(numericAmount) ||
    numericAmount <= 0
  ) {
    return { valid: false, errorCode: 'INVALID_AMOUNT' };
  }

  const maxLimit = input.maxSingleAmount ?? 1000;
  if (numericAmount > maxLimit) {
    return { valid: false, errorCode: 'AMOUNT_TOO_LARGE' };
  }

  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 2) {
    return { valid: false, errorCode: 'REASON_REQUIRED' };
  }

  const delta = input.type === 'deduct' ? -numericAmount : numericAmount;
  const newBalance = input.currentBalance + delta;

  if (!input.allowNegative && newBalance < 0) {
    return { valid: false, errorCode: 'INSUFFICIENT_BALANCE' };
  }

  return {
    valid: true,
    numericAmount,
    newBalance,
  };
}

export interface RegistrationSettings {
  isOpen: boolean;
  startDate: string | null;
  endDate: string | null;
}

export function isRegistrationOpen(
  settings: RegistrationSettings,
  now: Date = new Date(),
): { open: boolean; reasonCode?: 'MANUALLY_CLOSED' | 'NOT_STARTED' | 'EXPIRED' } {
  if (!settings.isOpen) {
    return { open: false, reasonCode: 'MANUALLY_CLOSED' };
  }
  if (settings.startDate) {
    const start = new Date(settings.startDate);
    if (!Number.isNaN(start.getTime()) && now < start) {
      return { open: false, reasonCode: 'NOT_STARTED' };
    }
  }
  if (settings.endDate) {
    const end = new Date(settings.endDate);
    if (!Number.isNaN(end.getTime()) && now > end) {
      return { open: false, reasonCode: 'EXPIRED' };
    }
  }
  return { open: true };
}

export interface AchievementConditionRule {
  key: string;
  conditionType:
    | 'first_points'
    | 'min_points'
    | 'top_classroom_rank'
    | 'top_overall_rank'
    | 'completed_challenges'
    | 'manual';
  conditionValue: number;
}

export function evaluateAutomaticAchievements(params: {
  points: number;
  positiveTransactionsCount: number;
  classroomRank: number | null;
  overallRank: number | null;
  completedChallengesCount: number;
  existingKeys: Set<string>;
  definitions: AchievementConditionRule[];
}): string[] {
  const newlyUnlocked: string[] = [];

  for (const def of params.definitions) {
    if (params.existingKeys.has(def.key) || def.conditionType === 'manual') {
      continue;
    }

    let earned = false;
    switch (def.conditionType) {
      case 'first_points':
        earned = params.positiveTransactionsCount >= def.conditionValue;
        break;
      case 'min_points':
        earned = params.points >= def.conditionValue;
        break;
      case 'top_classroom_rank':
        earned =
          params.points > 0 &&
          params.classroomRank !== null &&
          params.classroomRank <= def.conditionValue;
        break;
      case 'top_overall_rank':
        earned =
          params.points > 0 &&
          params.overallRank !== null &&
          params.overallRank <= def.conditionValue;
        break;
      case 'completed_challenges':
        earned = params.completedChallengesCount >= def.conditionValue;
        break;
    }

    if (earned) {
      newlyUnlocked.push(def.key);
    }
  }

  return newlyUnlocked;
}

export const POINT_CATEGORIES = [
  { key: 'academic_excellence', en: 'Academic Excellence', ar: 'التميز الدراسي' },
  { key: 'helping_others', en: 'Helping Others', ar: 'مساعدة الآخرين' },
  { key: 'sports_participation', en: 'Sports Participation', ar: 'المشاركة الرياضية' },
  { key: 'artistic_creativity', en: 'Artistic Creativity', ar: 'الإبداع الفني' },
  { key: 'classroom_discipline', en: 'Classroom Discipline', ar: 'الانضباط الصفي' },
  { key: 'teamwork', en: 'Teamwork', ar: 'العمل الجماعي' },
  { key: 'volunteering', en: 'Volunteering', ar: 'العمل التطوعي' },
  { key: 'other', en: 'Other', ar: 'أخرى' },
] as const;

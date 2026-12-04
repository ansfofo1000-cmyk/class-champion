import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLevelProgress,
  rankStudents,
  validateTransactionInput,
  isRegistrationOpen,
  evaluateAutomaticAchievements,
} from './gamification';

test('calculateLevelProgress computes levels and handles deductions', () => {
  const lvl0 = calculateLevelProgress(0);
  assert.equal(lvl0.currentLevel.key, 'beginner');
  assert.equal(lvl0.nextLevel?.key, 'active_student');
  assert.equal(lvl0.pointsToNext, 50);
  assert.equal(lvl0.progressPercent, 0);

  const lvl75 = calculateLevelProgress(75);
  assert.equal(lvl75.currentLevel.key, 'active_student');
  assert.equal(lvl75.nextLevel?.key, 'achiever');
  assert.equal(lvl75.pointsToNext, 25);
  assert.equal(lvl75.progressPercent, 50);

  const lvl420 = calculateLevelProgress(420);
  assert.equal(lvl420.currentLevel.key, 'legend');
  assert.equal(lvl420.nextLevel, null);
  assert.equal(lvl420.progressPercent, 100);

  // Deduction drops level cleanly
  const afterDeduction = calculateLevelProgress(45);
  assert.equal(afterDeduction.currentLevel.key, 'beginner');
});

test('rankStudents uses shared ranks for ties with deterministic ordering', () => {
  const ranked = rankStudents([
    { id: 3, fullName: 'Zaid', points: 100, coins: 10 },
    { id: 1, fullName: 'Ali', points: 150, coins: 5 },
    { id: 2, fullName: 'Omar', points: 100, coins: 20 },
    { id: 4, fullName: 'Bilal', points: 50, coins: 0 },
  ]);

  assert.deepEqual(
    ranked.map((r) => ({ id: r.id, rank: r.rank })),
    [
      { id: 1, rank: 1 },
      { id: 2, rank: 2 },
      { id: 3, rank: 2 },
      { id: 4, rank: 4 },
    ],
  );
});

test('validateTransactionInput enforces mandatory reasons, positive integers, and non-negative balance', () => {
  assert.equal(
    validateTransactionInput({
      amount: 0,
      type: 'add',
      reason: 'Great work',
      currentBalance: 10,
    }).errorCode,
    'INVALID_AMOUNT',
  );

  assert.equal(
    validateTransactionInput({
      amount: 10,
      type: 'add',
      reason: ' ',
      currentBalance: 10,
    }).errorCode,
    'REASON_REQUIRED',
  );

  assert.equal(
    validateTransactionInput({
      amount: 25,
      type: 'deduct',
      reason: 'Late submission',
      currentBalance: 10,
    }).errorCode,
    'INSUFFICIENT_BALANCE',
  );

  const ok = validateTransactionInput({
    amount: 15,
    type: 'add',
    reason: 'Teamwork award',
    currentBalance: 10,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.newBalance, 25);
});

test('isRegistrationOpen checks manual toggle and start/end windows', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  assert.equal(isRegistrationOpen({ isOpen: false, startDate: null, endDate: null }, now).open, false);
  assert.equal(
    isRegistrationOpen({ isOpen: true, startDate: '2026-12-05T00:00:00Z', endDate: null }, now).reasonCode,
    'NOT_STARTED',
  );
  assert.equal(
    isRegistrationOpen({ isOpen: true, startDate: null, endDate: '2026-12-01T00:00:00Z' }, now).reasonCode,
    'EXPIRED',
  );
  assert.equal(
    isRegistrationOpen({ isOpen: true, startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-10T00:00:00Z' }, now).open,
    true,
  );
});

test('evaluateAutomaticAchievements unlocks earned badges without duplicates', () => {
  const definitions = [
    { key: 'first_achievement', conditionType: 'first_points' as const, conditionValue: 1 },
    { key: 'active_student', conditionType: 'min_points' as const, conditionValue: 50 },
    { key: 'top_three', conditionType: 'top_classroom_rank' as const, conditionValue: 3 },
    { key: 'helping_hand', conditionType: 'manual' as const, conditionValue: 0 },
  ];

  const unlocked = evaluateAutomaticAchievements({
    points: 60,
    positiveTransactionsCount: 1,
    classroomRank: 2,
    overallRank: 5,
    completedChallengesCount: 0,
    existingKeys: new Set(['first_achievement']),
    definitions,
  });

  assert.deepEqual(unlocked, ['active_student', 'top_three']);
});

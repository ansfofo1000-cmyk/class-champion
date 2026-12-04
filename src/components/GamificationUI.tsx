import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Award, Coins, Crown, Medal, Search, Shield, Sparkles, Trophy, User } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { LevelProgress } from '../shared/gamification';

export function AnimatedCounter({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const end = value;
    if (start === end) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(end);
      return;
    }

    const duration = 350;
    const startTime = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className="tabular-nums font-mono">{display.toLocaleString()}</span>;
}

const AVATAR_COLORS: Record<string, string> = {
  mint: 'bg-[#65C9AE]/20 text-[#253653] dark:text-[#65C9AE] border-[#65C9AE]/50',
  blue: 'bg-[#344C70]/25 text-[#253653] dark:text-white border-[#344C70]',
  gold: 'bg-[#F2C66D]/20 text-[#253653] dark:text-[#F2C66D] border-[#F2C66D]/50',
  purple: 'bg-[#8B83D9]/20 text-[#253653] dark:text-[#8B83D9] border-[#8B83D9]/50',
  rose: 'bg-[#F18B91]/20 text-[#253653] dark:text-[#F18B91] border-[#F18B91]/50',
  emerald: 'bg-[#65C9AE]/20 text-[#253653] dark:text-[#65C9AE] border-[#65C9AE]/50',
};

export function AvatarBadge({
  name,
  seed = 'mint',
  size = 'md',
}: {
  name: string;
  seed?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const sizes = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-16 h-16 text-xl',
  };

  return (
    <div
      className={`rounded-full border-2 flex items-center justify-center font-extrabold shrink-0 shadow-sm ${sizes[size]} ${
        AVATAR_COLORS[seed] || AVATAR_COLORS.mint
      }`}
      aria-hidden="true"
    >
      {initials || <User className="w-4 h-4" />}
    </div>
  );
}

export interface LeaderboardStudent {
  id: number;
  fullName: string;
  avatarSeed: string;
  classroomSlug?: string;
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

export function PodiumTopThree({
  students,
  showClassroom = false,
}: {
  students: LeaderboardStudent[];
  showClassroom?: boolean;
}) {
  const { lang, t } = useApp();

  if (students.length === 0) {
    return (
      <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center">
        <Trophy className="w-10 h-10 mx-auto mb-3 text-[#F2C66D]" />
        <p className="font-bold text-[#1B2942] dark:text-white">{t.classrooms.emptyTitle}</p>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">{t.classrooms.emptyDesc}</p>
      </div>
    );
  }

  // Order visually like reference image: 2nd | 1st | 3rd (RTL swaps automatically via grid direction)
  const first = students[0];
  const second = students[1];
  const third = students[2];
  const slots = [
    second ? { student: second, place: 2 as const } : null,
    first ? { student: first, place: 1 as const } : null,
    third ? { student: third, place: 3 as const } : null,
  ].filter(Boolean) as Array<{ student: LeaderboardStudent; place: 1 | 2 | 3 }>;

  const placeConfig = {
    1: {
      ring: 'border-[#F2C66D] shadow-[0_0_24px_rgba(242,198,109,0.28)]',
      blockBg: 'bg-gradient-to-b from-[#F2C66D] via-[#E5B34F] to-[#B78831] text-[#1B2942]',
      badgeBg: 'bg-white text-[#1B2942]',
      pedestalHeight: 'pt-6 pb-5',
      avatarLift: 'md:-mt-4',
      crownColor: 'text-[#F2C66D]',
      icon: Crown,
    },
    2: {
      ring: 'border-slate-300/80 shadow-[0_0_18px_rgba(203,213,225,0.2)]',
      blockBg: 'bg-gradient-to-b from-[#344C70] to-[#253653] text-white border border-white/15',
      badgeBg: 'bg-slate-200 text-[#1B2942]',
      pedestalHeight: 'pt-5 pb-4',
      avatarLift: '',
      crownColor: 'text-slate-300',
      icon: Medal,
    },
    3: {
      ring: 'border-[#F18B91]/80 shadow-[0_0_18px_rgba(241,139,145,0.22)]',
      blockBg: 'bg-gradient-to-b from-[#F18B91] to-[#C8666D] text-white',
      badgeBg: 'bg-white text-[#1B2942]',
      pedestalHeight: 'pt-4 pb-4',
      avatarLift: '',
      crownColor: 'text-[#F18B91]',
      icon: Award,
    },
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end pt-3">
      {slots.map(({ student, place }) => {
        const cfg = placeConfig[place];
        const Icon = cfg.icon;
        const posLabel = lang === 'ar' ? student.positionNameAr : student.positionNameEn;
        const clsLabel = lang === 'ar' ? student.classroomNameAr : student.classroomName;

        return (
          <motion.div
            key={student.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: place === 1 ? 0.04 : place === 2 ? 0.1 : 0.16 }}
            className={`flex flex-col items-center ${cfg.avatarLift}`}
          >
            {/* Floating Crown & Avatar */}
            <div className="relative flex flex-col items-center -mb-4 z-10">
              <Icon className={`w-6 h-6 mb-1 ${cfg.crownColor} drop-shadow`} aria-hidden="true" />
              <div className={`rounded-full p-1 bg-[#253653] border-2 ${cfg.ring}`}>
                <AvatarBadge name={student.fullName} seed={student.avatarSeed} size="lg" />
              </div>
            </div>

            {/* Podium Block matching reference */}
            <div
              className={`w-full rounded-2xl ${cfg.blockBg} ${cfg.pedestalHeight} px-3 text-center shadow-lg transition-transform duration-200 hover:-translate-y-0.5`}
            >
              <div
                className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums font-mono shadow-xs ${cfg.badgeBg}`}
              >
                {student.rank}
              </div>

              <h3 className="mt-2 text-sm font-extrabold line-clamp-1">
                {student.fullName}
              </h3>

              {(showClassroom || posLabel) && (
                <p className={`text-[11px] mt-0.5 line-clamp-1 ${place === 1 ? 'text-[#1B2942]/80 font-semibold' : 'text-white/75'}`}>
                  {showClassroom ? clsLabel : ''}
                  {showClassroom && posLabel ? ' · ' : ''}
                  {posLabel || ''}
                </p>
              )}

              <div
                dir="ltr"
                className={`mt-2 text-xs font-bold tabular-nums font-mono ${
                  place === 1 ? 'text-[#1B2942]/90' : 'text-white/90'
                }`}
              >
                {student.points} pts · {student.coins} coins
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

export function LeaderboardTable({
  students,
  showClassroom = false,
  searchable = true,
  classroomOptions,
  selectedClassroom,
  onClassroomChange,
}: {
  students: LeaderboardStudent[];
  showClassroom?: boolean;
  searchable?: boolean;
  classroomOptions?: Array<{ slug: string; name: string; nameAr: string }>;
  selectedClassroom?: string;
  onClassroomChange?: (slug: string) => void;
}) {
  const { lang, t } = useApp();
  const [search, setSearch] = useState('');
  const [positionFilter, setPositionFilter] = useState('');

  const filtered = students.filter((s) => {
    const matchesSearch = !search.trim() || s.fullName.toLowerCase().includes(search.trim().toLowerCase());
    const matchesClassroom = !selectedClassroom || s.classroomSlug === selectedClassroom;
    const matchesPos =
      !positionFilter ||
      (s.positionNameEn || '').toLowerCase().includes(positionFilter.toLowerCase()) ||
      (s.positionNameAr || '').includes(positionFilter);
    return matchesSearch && matchesClassroom && matchesPos;
  });

  return (
    <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] overflow-hidden shadow-md">
      {searchable && (
        <div className="p-4 border-b border-[#253653]/10 dark:border-white/10 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.leaderboard.searchPlaceholder}
              aria-label={t.leaderboard.searchPlaceholder}
              className="w-full ps-9 pe-3 py-2 text-sm rounded-xl border border-[#253653]/15 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-[#1B2942] dark:text-white focus:outline-none focus:border-[#65C9AE]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {classroomOptions && onClassroomChange && (
              <select
                value={selectedClassroom || ''}
                onChange={(e) => onClassroomChange(e.target.value)}
                aria-label={t.leaderboard.classroom}
                className="px-3 py-2 text-sm rounded-xl border border-[#253653]/15 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-[#1B2942] dark:text-white"
              >
                <option value="">{t.leaderboard.allClassrooms}</option>
                {classroomOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {lang === 'ar' ? c.nameAr : c.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              aria-label={t.leaderboard.position}
              className="px-3 py-2 text-sm rounded-xl border border-[#253653]/15 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-[#1B2942] dark:text-white"
            >
              <option value="">{t.leaderboard.allPositions}</option>
              <option value="Class Monitor">{lang === 'ar' ? 'أمين الفصل' : 'Class Monitor'}</option>
              <option value="Assistant Monitor">{lang === 'ar' ? 'أمين مساعد' : 'Assistant Monitor'}</option>
              <option value="Reporter">{lang === 'ar' ? 'مقرر' : 'Reporter'}</option>
            </select>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-300">
          {students.length === 0 ? t.classrooms.emptyTitle : t.leaderboard.noResults}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#253653]/10 dark:border-white/10 text-xs font-bold text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-[#1B2942]/70">
                <th className="py-3 px-4 text-start w-16">{t.leaderboard.rank}</th>
                <th className="py-3 px-4 text-start">{t.leaderboard.student}</th>
                {showClassroom && <th className="py-3 px-4 text-start">{t.leaderboard.classroom}</th>}
                <th className="py-3 px-4 text-start hidden sm:table-cell">{t.leaderboard.position}</th>
                <th className="py-3 px-4 text-start hidden md:table-cell">{t.leaderboard.level}</th>
                <th className="py-3 px-4 text-end">{t.leaderboard.points}</th>
                <th className="py-3 px-4 text-end">{t.leaderboard.coins}</th>
                <th className="py-3 px-4 text-end hidden sm:table-cell">{t.leaderboard.badges}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#253653]/10 dark:divide-white/5">
              {filtered.map((student) => {
                const rankColor =
                  student.rank === 1
                    ? 'text-[#D69E2E] dark:text-[#F2C66D]'
                    : student.rank === 2
                      ? 'text-slate-500 dark:text-slate-300'
                      : student.rank === 3
                        ? 'text-[#D96870] dark:text-[#F18B91]'
                        : 'text-slate-600 dark:text-slate-400';

                const posName = lang === 'ar' ? student.positionNameAr : student.positionNameEn;
                const commName = lang === 'ar' ? student.committeeNameAr : student.committeeNameEn;

                return (
                  <tr
                    key={student.id}
                    className="hover:bg-slate-50 dark:hover:bg-[#344C70]/50 transition-colors"
                  >
                    <td className={`py-3 px-4 font-extrabold tabular-nums font-mono ${rankColor}`}>
                      #{student.rank}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <AvatarBadge name={student.fullName} seed={student.avatarSeed} size="sm" />
                        <span className="font-semibold text-[#1B2942] dark:text-white">
                          {student.fullName}
                        </span>
                      </div>
                    </td>
                    {showClassroom && (
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {lang === 'ar' ? student.classroomNameAr : student.classroomName}
                      </td>
                    )}
                    <td className="py-3 px-4 hidden sm:table-cell text-slate-600 dark:text-slate-300">
                      {posName ? (
                        <span>
                          {posName}
                          {commName ? ` · ${commName}` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell font-semibold text-[#8B83D9]">
                      {lang === 'ar' ? student.levelNameAr : student.levelNameEn}
                    </td>
                    <td className="py-3 px-4 text-end font-bold text-[#2E9E83] dark:text-[#65C9AE] tabular-nums font-mono">
                      {student.points}
                    </td>
                    <td className="py-3 px-4 text-end font-bold text-[#D69E2E] dark:text-[#F2C66D] tabular-nums font-mono">
                      {student.coins}
                    </td>
                    <td className="py-3 px-4 text-end hidden sm:table-cell font-bold text-[#8B83D9] tabular-nums font-mono">
                      {student.achievementsCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function LevelProgressCard({
  points,
  progress,
}: {
  points: number;
  progress: LevelProgress;
}) {
  const { lang, t } = useApp();
  const currentName = lang === 'ar' ? progress.currentLevel.nameAr : progress.currentLevel.nameEn;
  const nextName = progress.nextLevel
    ? lang === 'ar'
      ? progress.nextLevel.nameAr
      : progress.nextLevel.nameEn
    : null;

  return (
    <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#344C70] p-5 shadow-md">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#8B83D9]/20 flex items-center justify-center text-[#8B83D9]">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-300">{t.leaderboard.level}</div>
            <div className="text-lg font-extrabold text-[#1B2942] dark:text-white">{currentName}</div>
          </div>
        </div>
        <div className="text-end">
          <div className="text-xs text-slate-500 dark:text-slate-300">{t.leaderboard.points}</div>
          <div className="text-lg font-extrabold text-[#2E9E83] dark:text-[#65C9AE] tabular-nums font-mono">
            {points}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1B2942] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress.progressPercent}%` }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-[#8B83D9] to-[#65C9AE]"
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-300">
          <span className="tabular-nums font-mono">{progress.progressPercent}%</span>
          {nextName ? (
            <span>
              <strong className="tabular-nums font-mono text-[#1B2942] dark:text-white">
                {progress.pointsToNext}
              </strong>{' '}
              {t.student.pointsNeeded} · {t.student.nextLevel}: {nextName}
            </span>
          ) : (
            <span className="text-[#F2C66D] font-semibold">{t.student.maxLevel}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-2xl border border-[#253653]/15 dark:border-white/15 bg-white dark:bg-[#253653] p-6 shadow-2xl"
      >
        <div className="flex items-center gap-2.5">
          <Shield className={`w-5 h-5 ${danger ? 'text-[#F18B91]' : 'text-[#65C9AE]'}`} />
          <h3 className="text-lg font-bold text-[#1B2942] dark:text-white">{title}</h3>
        </div>
        {description && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{description}</p>
        )}
        {children && <div className="mt-3">{children}</div>}
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-semibold rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-bold rounded-xl cursor-pointer ${
              danger
                ? 'bg-[#F18B91] text-[#1B2942] hover:opacity-90'
                : 'bg-[#65C9AE] text-[#1B2942] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function CurrencyPair({ points, coins }: { points: number; coins: number }) {
  return (
    <div className="flex items-center gap-4 text-sm">
      <span className="inline-flex items-center gap-1 font-bold text-[#2E9E83] dark:text-[#65C9AE] tabular-nums font-mono">
        <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
        {points}
      </span>
      <span className="inline-flex items-center gap-1 font-bold text-[#D69E2E] dark:text-[#F2C66D] tabular-nums font-mono">
        <Coins className="w-3.5 h-3.5" aria-hidden="true" />
        {coins}
      </span>
    </div>
  );
}

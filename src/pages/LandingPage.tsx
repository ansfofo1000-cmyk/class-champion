import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Coins,
  Grid2x2,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../services/api';
import {
  AnimatedCounter,
  LeaderboardTable,
  PodiumTopThree,
  type LeaderboardStudent,
} from '../components/GamificationUI';

interface OverviewResponse {
  totals: {
    totalStudents: number;
    totalPoints: number;
    totalCoins: number;
    totalAchievements: number;
    totalTeachers: number;
    totalClassrooms: number;
  };
  classrooms: Array<{
    id: number;
    slug: string;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    capacityTarget: number;
    availableCapacity: number;
    accentColor: string;
    crestImage: string;
    studentCount: number;
    totalPoints: number;
    totalCoins: number;
    totalAchievements: number;
  }>;
  topThree: LeaderboardStudent[];
  topTen: LeaderboardStudent[];
}

const IDENTITY_FALLBACKS = ['#65C9AE', '#8B83D9', '#F2C66D', '#F18B91'];

export function LandingPage() {
  const { lang, t, user } = useApp();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<OverviewResponse>('/api/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id]);

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="lg:col-span-7 rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-6 sm:p-10 flex flex-col justify-between shadow-xl relative overflow-hidden"
        >
          <div className="absolute -top-24 -end-24 w-64 h-64 rounded-full bg-[#65C9AE]/10 blur-3xl pointer-events-none" />
          <div className="relative">
            <p className="text-xs font-extrabold tracking-wide text-[#2E9E83] dark:text-[#65C9AE]">
              {t.brand} · {t.brandSub}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#1B2942] dark:text-white leading-[1.2] text-balance">
              {t.hero.title}
            </h1>
            <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t.hero.subtitle}
            </p>
          </div>

          <div className="relative mt-8 flex flex-wrap items-center gap-3">
            <Link
              to={user ? '/classes' : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90 transition-opacity shadow-md"
            >
              <span>{user ? t.hero.ctaClasses : t.hero.ctaRegister}</span>
              <ArrowIcon className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to={user ? '/classes' : '/login'}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#344C70] text-sm font-bold text-[#1B2942] dark:text-white hover:opacity-90 transition-opacity"
            >
              <Grid2x2 className="w-4 h-4 text-[#F2C66D]" aria-hidden="true" />
              <span>{user ? t.nav.classes : t.nav.login}</span>
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="lg:col-span-5 rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-[#253653] overflow-hidden relative min-h-[260px] shadow-xl"
        >
          <img
            src="/src/assets/images/hero_champions_arena_1796411812847.jpg"
            alt={t.brand}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B2942]/90 via-[#253653]/30 to-transparent pointer-events-none" />
          <div className="absolute bottom-4 inset-x-5 flex items-center justify-between text-xs text-slate-200 font-semibold">
            <span>Wheeler 1 · Wheeler 2 · Wheeler 3</span>
            <span className="inline-flex items-center gap-1 text-[#F2C66D]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{t.brand}</span>
            </span>
          </div>
        </motion.div>
      </section>

      {/* Full-Width KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-300">
            <span>{t.stats.students}</span>
            <Users className="w-4 h-4 text-[#8B83D9]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#1B2942] dark:text-white">
            <AnimatedCounter value={data?.totals.totalStudents ?? 0} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-300">
            <span>{t.stats.points}</span>
            <Trophy className="w-4 h-4 text-[#65C9AE]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#2E9E83] dark:text-[#65C9AE]">
            <AnimatedCounter value={data?.totals.totalPoints ?? 0} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-300">
            <span>{t.stats.coins}</span>
            <Coins className="w-4 h-4 text-[#F2C66D]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#D69E2E] dark:text-[#F2C66D]">
            <AnimatedCounter value={data?.totals.totalCoins ?? 0} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-300">
            <span>{t.stats.achievements}</span>
            <Award className="w-4 h-4 text-[#F18B91]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#1B2942] dark:text-white">
            <AnimatedCounter value={data?.totals.totalAchievements ?? 0} />
          </div>
        </div>
      </section>

      {/* Independent Classrooms — Fully Clickable Cards (NO "فتح لوحة الفصل" buttons) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-[#1B2942] dark:text-white">
              {t.classrooms.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {t.classrooms.subtitle}
            </p>
          </div>
          <Link
            to="/classes"
            className="text-sm font-bold text-[#2E9E83] dark:text-[#65C9AE] hover:underline"
          >
            {t.nav.classes}
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-60 rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {data?.classrooms.map((cls, idx) => {
              const accent = cls.accentColor || IDENTITY_FALLBACKS[idx % IDENTITY_FALLBACKS.length];
              return (
                <motion.div
                  key={cls.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.06 }}
                >
                  <Link
                    to={`/classrooms/${cls.slug}`}
                    className="group block h-full rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] hover:dark:bg-[#344C70] overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1.5"
                  >
                    <div className="h-2 w-full" style={{ backgroundColor: accent }} />
                    <div className="p-6 flex flex-col justify-between space-y-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-4">
                            <div
                              className="w-14 h-14 rounded-2xl overflow-hidden bg-[#1B2942] border-2 shrink-0 flex items-center justify-center"
                              style={{ borderColor: accent }}
                            >
                              {cls.crestImage ? (
                                <img
                                  src={cls.crestImage}
                                  alt={cls.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Trophy className="w-6 h-6" style={{ color: accent }} />
                              )}
                            </div>
                            <div>
                              <h3 className="text-xl font-extrabold text-[#1B2942] dark:text-white group-hover:text-[#65C9AE] transition-colors">
                                {lang === 'ar' ? cls.nameAr : cls.name}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
                                {cls.studentCount} {t.classrooms.registered} · {t.stats.availableCapacity}:{' '}
                                {cls.availableCapacity}
                              </p>
                            </div>
                          </div>
                          <span
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1B2942] flex items-center justify-center text-slate-500 dark:text-slate-300 group-hover:bg-[#65C9AE] group-hover:text-[#1B2942] transition-colors shrink-0"
                            aria-hidden="true"
                          >
                            <ArrowIcon className="w-4 h-4" />
                          </span>
                        </div>

                        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                          {lang === 'ar' ? cls.descriptionAr : cls.description}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[#253653]/10 dark:border-white/10 grid grid-cols-3 gap-2 text-center">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-300">{t.leaderboard.points}</div>
                          <div className="text-base font-bold text-[#2E9E83] dark:text-[#65C9AE] tabular-nums font-mono">
                            {cls.totalPoints}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-300">{t.leaderboard.coins}</div>
                          <div className="text-base font-bold text-[#D69E2E] dark:text-[#F2C66D] tabular-nums font-mono">
                            {cls.totalCoins}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-300">{t.leaderboard.badges}</div>
                          <div className="text-base font-bold text-[#8B83D9] tabular-nums font-mono">
                            {cls.totalAchievements}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Scoped Top 3 & Leaderboard Preview (Only populated for authorized logged-in users) */}
      {user && (data?.topTen?.length ?? 0) > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold text-[#1B2942] dark:text-white">
              {t.classrooms.topThree}
            </h2>
            <Link
              to="/classes"
              className="text-sm font-bold text-[#2E9E83] dark:text-[#65C9AE] hover:underline"
            >
              {t.nav.classes}
            </Link>
          </div>

          <PodiumTopThree students={data?.topThree ?? []} showClassroom={user.role === 'admin'} />
          <LeaderboardTable
            students={data?.topTen ?? []}
            showClassroom={user.role === 'admin'}
            searchable={false}
          />
        </section>
      )}
    </div>
  );
}
